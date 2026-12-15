interface D1Result<T = unknown> {
  results?: T[];
  success: boolean;
  meta?: { changes?: number };
}

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

interface D1Binding {
  prepare(query: string): D1Statement;
  batch<T = unknown>(statements: D1Statement[]): Promise<D1Result<T>[]>;
}

interface Env {
  DB: D1Binding;
  ADMIN_PIN: string;
  SESSION_SECRET: string;
}

interface PageContext {
  request: Request;
  env: Env;
}

interface TrainLegPayload {
  id: string;
  kind: "outbound" | "return" | "transfer";
  fromStation: string;
  toStation: string;
  departureTime: string;
  arrivalTime: string;
  carrier: string;
  ticketUrl?: string;
  koleoUrl?: string;
  regularTicketPrice: number;
  bikeTicketPrice: number;
  notes: string;
}

interface TripPayload {
  id: string;
  slug: string;
  title: string;
  status: "pomysl" | "planowanie" | "zaklepane";
  category: "objazdowka" | "city-break";
  startDate: string | null;
  endDate: string | null;
  summary: string;
  coverUrl: string;
  origin: string;
  destination: string;
  distanceKm: number;
  elevationGainM: number;
  surfaceType: "Asfalt" | "Szuter" | "Mix";
  komootUrl: string;
  trainLegs: TrainLegPayload[];
  days: number;
  transport: string;
  quote: {
    consumption: number;
    fuelPrice: number;
    stayPerNight: number;
    tolls: number;
    foodPerPersonDay: number;
    activitiesPerPerson: number;
    bufferPercent: number;
    expenses?: ExpensePayload[];
  };
  details: Record<string, unknown>;
  gearItems?: Array<{ id?: string; name: string; category?: string }>;
}

type ExpenseCategory = "train" | "ferry" | "stay" | "food" | "other";

interface ExpensePayload {
  name: string;
  category: ExpenseCategory;
  amount: number;
  perPerson: boolean;
}

interface TripRow {
  id: string;
  slug: string;
  title: string;
  status: TripPayload["status"];
  category: TripPayload["category"];
  start_date: string | null;
  end_date: string | null;
  summary: string;
  cover_url: string;
  origin: string;
  destination: string;
  distance_km: number;
  elevation_gain_m: number;
  surface_type: TripPayload["surfaceType"];
  komoot_url: string;
  train_legs_json: string;
  days: number;
  transport: string;
  quote_json: string;
  trip_json: string;
}

interface GearRow {
  id: string;
  trip_id: string;
  name: string;
  category: string;
  claimed_by: string | null;
  is_packed: number;
}

const COOKIE_NAME = "na_szlaku_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const MAX_COMPARE_BYTES = 256;

const json = (body: unknown, status = 200, headers?: HeadersInit) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...Object.fromEntries(new Headers(headers)) },
});

const fail = (message: string, status: number) => json({ error: message }, status);

function categorizedExpenses(trip: Pick<TripPayload, "distanceKm" | "days" | "trainLegs" | "quote">): ExpensePayload[] {
  return [
    ...trip.trainLegs.flatMap((leg) => [
      { name: "Bilet pasażerski", category: "train" as const, amount: leg.regularTicketPrice, perPerson: true },
      { name: "Przewóz roweru", category: "other" as const, amount: leg.bikeTicketPrice, perPerson: true },
    ]),
    { name: "Dojazd", category: "other", amount: trip.distanceKm * trip.quote.consumption / 100 * trip.quote.fuelPrice, perPerson: false },
    { name: "Noclegi", category: "stay", amount: trip.quote.stayPerNight * Math.max(trip.days - 1, 1), perPerson: false },
    { name: "Promy i lokalny transport", category: "ferry", amount: trip.quote.tolls, perPerson: false },
    { name: "Jedzenie", category: "food", amount: trip.quote.foodPerPersonDay * trip.days, perPerson: true },
    { name: "Atrakcje", category: "other", amount: trip.quote.activitiesPerPerson, perPerson: true },
  ];
}

function constantTimeEqual(left: string, right: string): boolean {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  if (a.length > MAX_COMPARE_BYTES || b.length > MAX_COMPARE_BYTES) return false;
  let difference = a.length ^ b.length;
  for (let index = 0; index < MAX_COMPARE_BYTES; index += 1) {
    difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }
  return difference === 0;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function signature(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return toBase64Url(new Uint8Array(signed));
}

function cookieValue(request: Request): string | null {
  const cookieHeader = request.headers.get("Cookie") ?? "";
  const item = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`));
  return item ? item.slice(COOKIE_NAME.length + 1) : null;
}

async function validSession(request: Request, secret: string): Promise<boolean> {
  if (!secret) return false;
  const token = cookieValue(request);
  if (!token) return false;
  const [expiresText, suppliedSignature, ...rest] = token.split(".");
  if (!expiresText || !suppliedSignature || rest.length) return false;
  const expires = Number(expiresText);
  if (!Number.isSafeInteger(expires) || expires <= Math.floor(Date.now() / 1000)) return false;
  const expected = await signature(expiresText, secret);
  return constantTimeEqual(suppliedSignature, expected);
}

async function requireAdmin(request: Request, env: Env): Promise<Response | null> {
  if (!await validSession(request, env.SESSION_SECRET)) return fail("Wymagane jest zalogowanie do panelu.", 401);
  return null;
}

async function ensureImagesTable(env: Env): Promise<void> {
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS images (key TEXT PRIMARY KEY, content_type TEXT NOT NULL, data_base64 TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
  ).run();
}

function validImageBytes(contentType: string, bytes: Uint8Array): boolean {
  if (contentType === "image/webp") {
    return bytes.length >= 12
      && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF"
      && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
  }
  if (contentType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (contentType === "image/png") {
    return bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte);
  }
  return false;
}

function parseTrip(row: TripRow): TripPayload & { voteCounts?: Record<string, number> } {
  const contents = JSON.parse(row.trip_json) as Record<string, unknown> & { details?: Record<string, unknown> };
  const details = contents.details ?? contents;
  const trainLegs = JSON.parse(row.train_legs_json) as TrainLegPayload[];
  const quote = JSON.parse(row.quote_json) as TripPayload["quote"];
  const itinerary = isRecord(details) && Array.isArray(details.itinerary) ? details.itinerary : [];
  const days = Math.max(1, itinerary.length);
  const expenses = categorizedExpenses({ distanceKm: row.distance_km, days, trainLegs, quote });
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    status: row.status,
    category: row.category,
    startDate: row.start_date,
    endDate: row.end_date,
    summary: row.summary,
    coverUrl: row.cover_url,
    origin: row.origin,
    destination: row.destination,
    distanceKm: row.distance_km,
    elevationGainM: row.elevation_gain_m,
    surfaceType: row.surface_type,
    komootUrl: row.komoot_url,
    trainLegs,
    days,
    transport: row.transport,
    quote: { ...quote, expenses },
    details,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return isRecord(body) ? body : null;
  } catch {
    return null;
  }
}

function isValidDate(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

function isSafeWebUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (!value) return true;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function isValidDetails(value: unknown): value is Record<string, unknown> & { itinerary: unknown[] } {
  if (!isRecord(value)) return false;
  const { route, stops, dates, gallery, itinerary } = value;
  return Array.isArray(route) && route.length <= 300
    && route.every((place) => typeof place === "string" && place.length <= 160)
    && Array.isArray(stops) && stops.length <= 250 && stops.every((stop) => {
      if (!isRecord(stop)) return false;
      return typeof stop.name === "string" && stop.name.length <= 160
        && typeof stop.lat === "number" && Number.isFinite(stop.lat) && Math.abs(stop.lat) <= 90
        && typeof stop.lng === "number" && Number.isFinite(stop.lng) && Math.abs(stop.lng) <= 180
        && ["start", "stop", "stay"].includes(String(stop.kind))
        && typeof stop.description === "string" && stop.description.length <= 1000
        && (stop.url === undefined || (isSafeWebUrl(stop.url) && stop.url.length <= 2000));
    })
    && Array.isArray(dates) && dates.length <= 40
    && dates.every((date) => typeof date === "string" && date.trim().length > 0 && date.length <= 100)
    && new Set(dates).size === dates.length
    && Array.isArray(gallery) && gallery.length <= 80
    && gallery.every((image) => isSafeWebUrl(image) && image.length <= 2000)
    && Array.isArray(itinerary) && itinerary.length <= 365 && itinerary.every((day, index) => {
      if (!isRecord(day) || !isRecord(day.stay)) return false;
      const stay = day.stay;
      return day.day === index + 1
        && typeof day.title === "string" && day.title.length <= 200
        && typeof day.distanceKm === "number" && Number.isFinite(day.distanceKm) && day.distanceKm >= 0
        && typeof day.drive === "string" && day.drive.length <= 100
        && typeof day.description === "string" && day.description.length <= 1500
        && (day.komootUrl === undefined || (isSafeWebUrl(day.komootUrl) && day.komootUrl.length <= 2000))
        && typeof stay.name === "string" && stay.name.length <= 160
        && isSafeWebUrl(stay.url) && stay.url.length <= 2000
        && typeof stay.price === "number" && Number.isFinite(stay.price) && stay.price >= 0
        && Array.isArray(stay.tags) && stay.tags.length <= 30
        && stay.tags.every((tag) => typeof tag === "string" && tag.length <= 80);
    });
}

function validTrip(value: unknown): value is TripPayload {
  if (!isRecord(value)) return false;
  const trip = value as Partial<TripPayload>;
  const details = isValidDetails(trip.details) ? trip.details : null;
  const quoteValue: unknown = trip.quote;
  const quote = isRecord(quoteValue) ? quoteValue : null;
  const quoteLimits: Record<string, number> = {
    consumption: 100,
    fuelPrice: 1_000,
    stayPerNight: 100_000,
    tolls: 1_000_000,
    foodPerPersonDay: 100_000,
    activitiesPerPerson: 100_000,
    bufferPercent: 100,
  };
  return typeof trip.id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(trip.id)
    && typeof trip.slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trip.slug) && trip.slug.length <= 120
    && typeof trip.title === "string" && trip.title.trim().length > 0 && trip.title.length <= 160
    && ["pomysl", "planowanie", "zaklepane"].includes(trip.status ?? "")
    && ["objazdowka", "city-break"].includes(trip.category ?? "")
    && typeof trip.summary === "string" && trip.summary.length <= 1500
    && isSafeWebUrl(trip.coverUrl) && trip.coverUrl.length <= 2000
    && isValidDate(trip.startDate) && isValidDate(trip.endDate)
    && typeof trip.origin === "string" && trip.origin.length <= 120
    && typeof trip.destination === "string" && trip.destination.length <= 120
    && Number.isSafeInteger(trip.distanceKm) && (trip.distanceKm ?? -1) >= 0 && (trip.distanceKm ?? 100_001) <= 100_000
    && Number.isSafeInteger(trip.elevationGainM) && (trip.elevationGainM ?? -1) >= 0 && (trip.elevationGainM ?? 1_000_001) <= 1_000_000
    && ["Asfalt", "Szuter", "Mix"].includes(trip.surfaceType ?? "")
    && isSafeWebUrl(trip.komootUrl) && trip.komootUrl.length <= 2000
    && Array.isArray(trip.trainLegs) && trip.trainLegs.length <= 60 && trip.trainLegs.every(isValidTrainLeg)
    && new Set(trip.trainLegs.map((leg) => leg.id)).size === trip.trainLegs.length
    && Number.isInteger(trip.days) && (trip.days ?? 0) > 0 && (trip.days ?? 999) <= 365
    && typeof trip.transport === "string" && trip.transport.length <= 80
    && !!quote
    && Object.entries(quoteLimits).every(([key, limit]) => typeof quote[key] === "number" && Number.isFinite(quote[key]) && Number(quote[key]) >= 0 && Number(quote[key]) <= limit)
    && (quote.expenses === undefined || (Array.isArray(quote.expenses) && quote.expenses.length <= 500 && quote.expenses.every(isValidExpense)))
    && !!details && trip.days === Math.max(1, details.itinerary.length)
    && (trip.startDate === null || trip.endDate === null || trip.startDate <= trip.endDate)
    && (trip.gearItems === undefined || (Array.isArray(trip.gearItems) && trip.gearItems.every((item) => !!item && typeof item.name === "string" && item.name.trim().length > 0 && item.name.length <= 120 && (item.category === undefined || (typeof item.category === "string" && item.category.length <= 60)))));
}

function isValidExpense(value: unknown): value is ExpensePayload {
  if (!value || typeof value !== "object") return false;
  const expense = value as Partial<ExpensePayload>;
  return typeof expense.name === "string" && expense.name.length > 0 && expense.name.length <= 160
    && ["train", "ferry", "stay", "food", "other"].includes(expense.category ?? "")
    && typeof expense.amount === "number" && Number.isFinite(expense.amount) && expense.amount >= 0
    && typeof expense.perPerson === "boolean";
}

function isValidTrainLeg(value: unknown): value is TrainLegPayload {
  if (!value || typeof value !== "object") return false;
  const leg = value as Partial<TrainLegPayload>;
  return typeof leg.id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(leg.id)
    && ["outbound", "return", "transfer"].includes(leg.kind ?? "")
    && typeof leg.fromStation === "string" && leg.fromStation.length <= 160
    && typeof leg.toStation === "string" && leg.toStation.length <= 160
    && typeof leg.departureTime === "string" && leg.departureTime.length <= 20
    && typeof leg.arrivalTime === "string" && leg.arrivalTime.length <= 20
    && typeof leg.carrier === "string" && leg.carrier.trim().length > 0 && leg.carrier.length <= 100
    && (leg.ticketUrl === undefined || (isSafeWebUrl(leg.ticketUrl) && leg.ticketUrl.length <= 2000))
    && (leg.koleoUrl === undefined || (isSafeWebUrl(leg.koleoUrl) && leg.koleoUrl.length <= 2000))
    && typeof leg.regularTicketPrice === "number" && Number.isFinite(leg.regularTicketPrice) && leg.regularTicketPrice >= 0
    && typeof leg.bikeTicketPrice === "number" && Number.isFinite(leg.bikeTicketPrice) && leg.bikeTicketPrice >= 0
    && typeof leg.notes === "string" && leg.notes.length <= 1000;
}

function normalizedTrip(value: TripPayload) {
  const details = value.details;
  const expenses = categorizedExpenses(value);
  return {
    id: value.id,
    slug: value.slug,
    title: value.title.trim(),
    status: value.status,
    category: value.category,
    startDate: typeof value.startDate === "string" ? value.startDate : null,
    endDate: typeof value.endDate === "string" ? value.endDate : null,
    summary: value.summary.trim(),
    coverUrl: value.coverUrl.trim(),
    origin: value.origin.trim(),
    destination: value.destination.trim(),
    distanceKm: value.distanceKm,
    elevationGainM: value.elevationGainM,
    surfaceType: value.surfaceType,
    komootUrl: value.komootUrl.trim(),
    trainLegs: value.trainLegs,
    days: value.days,
    transport: value.transport.trim(),
    quote: { ...value.quote, expenses },
    details,
  };
}

async function tripResponse(env: Env, row: TripRow): Promise<Response> {
  const trip = parseTrip(row);
  const [votes, dateVotes, gearResult] = await Promise.all([
    env.DB.prepare("SELECT choice, COUNT(*) AS count FROM votes WHERE trip_id = ? GROUP BY choice").bind(row.id).all<{ choice: string; count: number }>(),
    env.DB.prepare("SELECT date_option, COUNT(*) AS count FROM date_votes WHERE trip_id = ? GROUP BY date_option").bind(row.id).all<{ date_option: string; count: number }>(),
    env.DB.prepare("SELECT id, trip_id, name, category, claimed_by, is_packed FROM gear_items WHERE trip_id = ? ORDER BY created_at, name").bind(row.id).all<GearRow>(),
  ]);
  const voteCounts: Record<string, number> = { "jadę": 0, "może": 0, "odpada": 0 };
  for (const vote of votes.results ?? []) voteCounts[vote.choice] = vote.count;
  const dateVoteCounts: Record<string, number> = {};
  for (const vote of dateVotes.results ?? []) dateVoteCounts[vote.date_option] = vote.count;
  const gearItems = (gearResult.results ?? []).map((item) => ({
    id: item.id,
    tripId: item.trip_id,
    name: item.name,
    category: item.category,
    claimedBy: item.claimed_by,
    isPacked: item.is_packed === 1,
  }));
  return json({ ...trip, details: { ...trip.details, dateVoteCounts }, voteCounts, gearItems });
}

async function allTrips(env: Env): Promise<Response> {
  const result = await env.DB.prepare("SELECT id, slug, title, status, category, start_date, end_date, summary, cover_url, origin, destination, distance_km, elevation_gain_m, surface_type, komoot_url, train_legs_json, days, transport, quote_json, trip_json FROM trips ORDER BY CASE status WHEN 'planowanie' THEN 0 WHEN 'zaklepane' THEN 1 ELSE 2 END, created_at DESC").all<TripRow>();
  const trips = await Promise.all((result.results ?? []).map(async (row) => {
    const response = await tripResponse(env, row);
    return response.json();
  }));
  return json(trips);
}

async function syncGear(env: Env, tripId: string, items?: Array<{ name: string; category?: string }>): Promise<void> {
  if (!items) return;
  const desiredItems = [...new Map(items.map((item) => [item.name.trim(), { name: item.name.trim(), category: item.category?.trim() || "Ogólne" }])).values()];
  const existing = await env.DB.prepare("SELECT id, name, category FROM gear_items WHERE trip_id = ?").bind(tripId).all<{ id: string; name: string; category: string }>();
  const current = existing.results ?? [];
  const desired = new Set(desiredItems.map((item) => item.name));
  for (const item of current) {
    if (!desired.has(item.name)) await env.DB.prepare("DELETE FROM gear_items WHERE id = ?").bind(item.id).run();
  }
  const currentByName = new Map(current.map((item) => [item.name, item]));
  for (const item of desiredItems) {
    const stored = currentByName.get(item.name);
    if (stored) {
      if (stored.category !== item.category) await env.DB.prepare("UPDATE gear_items SET category = ? WHERE id = ?").bind(item.category, stored.id).run();
    } else {
      await env.DB.prepare("INSERT INTO gear_items (id, trip_id, name, category) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), tripId, item.name, item.category).run();
    }
  }
}

async function syncTrainLegsAndCampsites(env: Env, tripId: string, trip: TripPayload): Promise<void> {
  const statements: D1Statement[] = [
    env.DB.prepare("DELETE FROM train_legs WHERE trip_id = ?").bind(tripId),
    ...trip.trainLegs.map((leg, index) => env.DB.prepare(
      "INSERT INTO train_legs (id, trip_id, kind, from_station, to_station, departure_time, arrival_time, carrier, ticket_url, regular_ticket_price, bike_ticket_price, notes, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(leg.id, tripId, leg.kind, leg.fromStation, leg.toStation, leg.departureTime, leg.arrivalTime, leg.carrier, leg.ticketUrl ?? leg.koleoUrl ?? "", leg.regularTicketPrice, leg.bikeTicketPrice, leg.notes, index)),
    env.DB.prepare("DELETE FROM campsites WHERE trip_id = ?").bind(tripId),
  ];
  const itineraryValue = trip.details.itinerary;
  const itinerary = Array.isArray(itineraryValue) ? itineraryValue : [];
  for (let index = 0; index < itinerary.length; index += 1) {
    const rawDay = itinerary[index];
    if (!rawDay || typeof rawDay !== "object") continue;
    const day = rawDay as { day?: unknown; stay?: unknown };
    if (!day.stay || typeof day.stay !== "object") continue;
    const stay = day.stay as { name?: unknown; url?: unknown; price?: unknown; tags?: unknown };
    if (typeof stay.name !== "string" || !stay.name.trim()) continue;
    const dayNumber = index + 1;
    const price = typeof stay.price === "number" && Number.isFinite(stay.price) && stay.price >= 0 ? stay.price : 0;
    const url = typeof stay.url === "string" ? stay.url.slice(0, 2000) : "";
    const tags = Array.isArray(stay.tags) ? stay.tags.filter((tag): tag is string => typeof tag === "string") : [];
    statements.push(env.DB.prepare(
      "INSERT INTO campsites (id, trip_id, day_number, name, url, price, tags_json) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).bind(`camp-${tripId}-${dayNumber}`, tripId, dayNumber, stay.name.trim().slice(0, 160), url, price, JSON.stringify(tags)));
  }
  await env.DB.batch(statements);
}

function formatGearItem(item: GearRow) {
  return {
    id: item.id,
    tripId: item.trip_id,
    name: item.name,
    category: item.category,
    claimedBy: item.claimed_by,
    isPacked: item.is_packed === 1,
  };
}

async function updateGearItem(
  env: Env,
  id: string,
  nickname: string,
  update: { claim?: boolean; isPacked?: boolean },
): Promise<Response> {
  const item = await env.DB.prepare("SELECT id, trip_id, name, category, claimed_by, is_packed FROM gear_items WHERE id = ?").bind(id).first<GearRow>();
  if (!item) return fail("Nie znaleźliśmy tego elementu ekwipunku.", 404);
  if (update.claim === true) {
    if (item.claimed_by && item.claimed_by !== nickname) return fail("Ten element ma już swoją osobę.", 409);
    const result = await env.DB.prepare("UPDATE gear_items SET claimed_by = ? WHERE id = ? AND (claimed_by IS NULL OR claimed_by = ?)").bind(nickname, id, nickname).run();
    if (result.meta?.changes === 0) return fail("Ten element ma już swoją osobę.", 409);
  }
  if (update.claim === false) {
    if (item.claimed_by !== nickname) return fail("Tylko osoba, która wzięła ten element, może go oddać.", 409);
    const result = await env.DB.prepare("UPDATE gear_items SET claimed_by = NULL, is_packed = 0 WHERE id = ? AND claimed_by = ?").bind(id, nickname).run();
    if (result.meta?.changes === 0) return fail("Ten element ma już inną osobę.", 409);
  }
  if (update.isPacked !== undefined) {
    const current = await env.DB.prepare("SELECT claimed_by FROM gear_items WHERE id = ?").bind(id).first<{ claimed_by: string | null }>();
    if (current?.claimed_by !== nickname) return fail("Najpierw weź ten element na siebie.", 409);
    const result = await env.DB.prepare("UPDATE gear_items SET is_packed = ? WHERE id = ? AND claimed_by = ?").bind(update.isPacked ? 1 : 0, id, nickname).run();
    if (result.meta?.changes === 0) return fail("Nie udało się zmienić statusu ekwipunku.", 409);
  }
  const updated = await env.DB.prepare("SELECT id, trip_id, name, category, claimed_by, is_packed FROM gear_items WHERE id = ?").bind(id).first<GearRow>();
  if (!updated) return fail("Nie udało się odczytać zaktualizowanego ekwipunku.", 500);
  return json(formatGearItem(updated));
}

async function storeTrip(env: Env, trip: TripPayload, oldSlug?: string): Promise<Response> {
  const value = normalizedTrip(trip);
  const serialized = JSON.stringify({ details: value.details, trainLegs: value.trainLegs });
  if (oldSlug) {
    const result = await env.DB.prepare(
      "UPDATE trips SET slug = ?, title = ?, status = ?, category = ?, start_date = ?, end_date = ?, summary = ?, cover_url = ?, origin = ?, destination = ?, distance_km = ?, elevation_gain_m = ?, surface_type = ?, komoot_url = ?, train_legs_json = ?, days = ?, transport = ?, quote_json = ?, trip_json = ?, updated_at = CURRENT_TIMESTAMP WHERE slug = ?",
    ).bind(value.slug, value.title, value.status, value.category, value.startDate, value.endDate, value.summary, value.coverUrl, value.origin, value.destination, value.distanceKm, value.elevationGainM, value.surfaceType, value.komootUrl, JSON.stringify(value.trainLegs), value.days, value.transport, JSON.stringify(value.quote), serialized, oldSlug).run();
    if (!result.meta?.changes) return fail("Nie znaleźliśmy wyjazdu do edycji.", 404);
  } else {
    await env.DB.prepare(
      "INSERT INTO trips (id, slug, title, status, category, start_date, end_date, summary, cover_url, origin, destination, distance_km, elevation_gain_m, surface_type, komoot_url, train_legs_json, days, transport, quote_json, trip_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(value.id, value.slug, value.title, value.status, value.category, value.startDate, value.endDate, value.summary, value.coverUrl, value.origin, value.destination, value.distanceKm, value.elevationGainM, value.surfaceType, value.komootUrl, JSON.stringify(value.trainLegs), value.days, value.transport, JSON.stringify(value.quote), serialized).run();
  }
  const saved = await env.DB.prepare("SELECT id, slug, title, status, category, start_date, end_date, summary, cover_url, origin, destination, distance_km, elevation_gain_m, surface_type, komoot_url, train_legs_json, days, transport, quote_json, trip_json FROM trips WHERE slug = ?").bind(value.slug).first<TripRow>();
  if (!saved) return fail("Nie udało się odczytać zapisanego wyjazdu.", 500);
  await syncTrainLegsAndCampsites(env, saved.id, trip);
  await syncGear(env, saved.id, trip.gearItems);
  return tripResponse(env, saved);
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const rawPath = url.pathname.replace(/\/+$/, "") || "/";
  const path = rawPath.startsWith("/travel/") ? rawPath.slice("/travel".length) : rawPath;
  const method = request.method.toUpperCase();

  if (path === "/api/auth/login" && method === "POST") {
    if (!env.ADMIN_PIN) return fail("Brak sekretu ADMIN_PIN w środowisku Pages Functions.", 503);
    if (!env.SESSION_SECRET || new TextEncoder().encode(env.SESSION_SECRET).length < 24) return fail("Brak poprawnie skonfigurowanego SESSION_SECRET w środowisku Pages Functions.", 503);
    const body = await readJsonObject(request);
    if (!body) return fail("Treść żądania musi być poprawnym obiektem JSON.", 400);
    if (typeof body.pin !== "string" || body.pin.length > MAX_COMPARE_BYTES || !constantTimeEqual(body.pin, env.ADMIN_PIN)) return fail("PIN jest nieprawidłowy.", 401);
    const expires = String(Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS);
    const signed = await signature(expires, env.SESSION_SECRET);
    const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
    return json({ ok: true }, 200, { "Set-Cookie": `${COOKIE_NAME}=${expires}.${signed}; HttpOnly; SameSite=Strict${secure}; Path=/; Max-Age=${SESSION_TTL_SECONDS}` });
  }
  if (path === "/api/auth/logout" && method === "POST") {
    const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
    return json({ ok: true }, 200, { "Set-Cookie": `${COOKIE_NAME}=; HttpOnly; SameSite=Strict${secure}; Path=/; Max-Age=0` });
  }
  if (path === "/api/auth/session" && method === "GET") {
    return json({ authenticated: await validSession(request, env.SESSION_SECRET) });
  }

  const imageMatch = path.match(/^\/api\/images\/(.+)$/);
  if (imageMatch && method === "GET") {
    let key: string;
    try { key = decodeURIComponent(imageMatch[1]); } catch { return fail("Nieprawidłowy adres obrazu.", 400); }
    if (!/^[a-zA-Z0-9._/-]{1,300}$/.test(key) || key.includes("..") || key.startsWith("/")) return fail("Nieprawidłowy klucz obrazu.", 400);
    await ensureImagesTable(env);
    const row = await env.DB.prepare("SELECT content_type, data_base64 FROM images WHERE key = ?").bind(key).first<{ content_type: string; data_base64: string }>();
    if (!row) return fail("Nie znaleźliśmy tego obrazu.", 404);
    if (!["image/webp", "image/jpeg", "image/png"].includes(row.content_type) || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(row.data_base64)) {
      return fail("Zapisany obraz jest uszkodzony.", 500);
    }
    let decoded: string;
    try { decoded = atob(row.data_base64); } catch { return fail("Zapisany obraz jest uszkodzony.", 500); }
    const bytes = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
    if (!validImageBytes(row.content_type, bytes)) return fail("Zapisany obraz jest uszkodzony.", 500);
    return new Response(bytes, { headers: {
      "Content-Type": row.content_type,
      "Cache-Control": "public, max-age=31536000",
      "X-Content-Type-Options": "nosniff",
    } });
  }

  if (path === "/api/upload" && method === "POST") {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const maxImageBytes = 720 * 1024;
    const mediaType = (request.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
    const requestLimit = mediaType === "application/json" ? 1024 * 1024 : maxImageBytes + 64 * 1024;
    const contentLength = Number(request.headers.get("Content-Length"));
    if (Number.isFinite(contentLength) && contentLength > requestLimit) return fail("Przesyłane żądanie przekracza dozwolony rozmiar.", 413);
    let imageType: string;
    let imageBytes: Uint8Array;
    if (mediaType === "multipart/form-data") {
      let form: FormData;
      try { form = await request.formData(); } catch { return fail("Nie udało się odczytać przesłanego pliku.", 400); }
      const files = form.getAll("file");
      if (files.length !== 1) return fail("Prześlij dokładnie jeden plik graficzny.", 400);
      const file = files[0];
      if (!(file instanceof File)) return fail("W formularzu brakuje pliku.", 400);
      if (file.size === 0 || file.size > maxImageBytes) return fail("Zdjęcie musi mieć od 1 do 720 KB.", 413);
      imageType = file.type;
      imageBytes = new Uint8Array(await file.arrayBuffer());
    } else if (mediaType === "application/json") {
      const body = await readJsonObject(request);
      if (!body) return fail("Treść żądania musi zawierać dane jednego obrazu.", 400);
      if (Object.keys(body).some((key) => key !== "contentType" && key !== "dataBase64")) return fail("Żądanie obrazu zawiera nieznane pola.", 400);
      if (typeof body.contentType !== "string" || typeof body.dataBase64 !== "string") return fail("JSON musi zawierać contentType i dataBase64.", 400);
      if (!["image/webp", "image/jpeg", "image/png"].includes(body.contentType)) return fail("Dozwolone są obrazy WebP, JPEG i PNG.", 415);
      imageType = body.contentType;
      const encoded = body.dataBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
      if (encoded.length > 980 * 1024) return fail("Zdjęcie po kompresji przekracza limit D1 (720 KB).", 413);
      if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) return fail("Dane obrazu nie są poprawnym kodowaniem Base64.", 400);
      try { imageBytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0)); } catch { return fail("Nie udało się odczytać danych obrazu.", 400); }
    } else {
      return fail("Prześlij obraz jako FormData albo JSON.", 415);
    }
    if (imageBytes.length === 0 || imageBytes.length > maxImageBytes) {
      return fail(`Zdjęcie ma ${Math.round(imageBytes.length / 1024)} KB (limit bazy D1 to 720 KB).`, 413);
    }
    if (!validImageBytes(imageType, imageBytes)) return fail("Zawartość pliku nie odpowiada formatowi obrazu.", 415);
    await ensureImagesTable(env);
    const key = crypto.randomUUID();
    let binary = "";
    for (let offset = 0; offset < imageBytes.length; offset += 0x4000) {
      binary += String.fromCharCode(...imageBytes.subarray(offset, offset + 0x4000));
    }
    await env.DB.prepare("INSERT INTO images (key, content_type, data_base64) VALUES (?, ?, ?)").bind(key, imageType, btoa(binary)).run();
    const apiPrefix = rawPath.startsWith("/travel/api/") ? "/travel/api" : "/api";
    return json({ url: `${apiPrefix}/images/${key}` }, 201);
  }

  if (path === "/api/trips" && method === "GET") return allTrips(env);
  if (path === "/api/trips" && (method === "POST" || method === "PUT" || method === "DELETE")) {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    if (method === "DELETE") return fail("Wskaż slug wyjazdu w adresie.", 400);
    let body: unknown;
    try { body = await request.json(); } catch { return fail("Treść żądania musi być poprawnym JSON-em.", 400); }
    if (!validTrip(body)) return fail("Dane wyjazdu są niekompletne lub nieprawidłowe.", 400);
    return storeTrip(env, body);
  }

  const tripGearMatch = path.match(/^\/api\/trips\/([a-zA-Z0-9_-]+)\/gear$/);
  if (tripGearMatch && method === "POST") {
    const body = await readJsonObject(request);
    if (!body) return fail("Treść żądania musi być poprawnym obiektem JSON.", 400);
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120) return fail("Nazwa elementu musi mieć od 1 do 120 znaków.", 400);
    if (body.category !== undefined && (typeof body.category !== "string" || body.category.trim().length > 60)) return fail("Kategoria może mieć najwyżej 60 znaków.", 400);
    const trip = await env.DB.prepare("SELECT id FROM trips WHERE id = ?").bind(tripGearMatch[1]).first<{ id: string }>();
    if (!trip) return fail("Nie znaleźliśmy wyjazdu dla tego ekwipunku.", 404);
    const id = crypto.randomUUID();
    const category = typeof body.category === "string" && body.category.trim() ? body.category.trim() : "Ogólne";
    await env.DB.prepare(
      "INSERT INTO gear_items (id, trip_id, name, category) VALUES (?, ?, ?, ?) ON CONFLICT(trip_id, name) DO UPDATE SET category = excluded.category",
    ).bind(id, trip.id, body.name.trim(), category).run();
    const item = await env.DB.prepare("SELECT id, trip_id, name, category, claimed_by, is_packed FROM gear_items WHERE trip_id = ? AND name = ?").bind(trip.id, body.name.trim()).first<GearRow>();
    return item ? json(formatGearItem(item), 201) : fail("Nie udało się dodać elementu ekwipunku.", 500);
  }

  const tripMatch = path.match(/^\/api\/trips\/([a-z0-9-]+)$/);
  if (tripMatch && method === "GET") {
    const row = await env.DB.prepare("SELECT id, slug, title, status, category, start_date, end_date, summary, cover_url, origin, destination, distance_km, elevation_gain_m, surface_type, komoot_url, train_legs_json, days, transport, quote_json, trip_json FROM trips WHERE slug = ?").bind(tripMatch[1]).first<TripRow>();
    return row ? tripResponse(env, row) : fail("Nie znaleźliśmy tej podróży.", 404);
  }
  if (tripMatch && (method === "PUT" || method === "DELETE")) {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    if (method === "DELETE") {
      const result = await env.DB.prepare("DELETE FROM trips WHERE slug = ?").bind(tripMatch[1]).run();
      return result.meta?.changes ? json({ ok: true }) : fail("Nie znaleźliśmy wyjazdu do usunięcia.", 404);
    }
    let body: unknown;
    try { body = await request.json(); } catch { return fail("Treść żądania musi być poprawnym JSON-em.", 400); }
    if (!validTrip(body)) return fail("Dane wyjazdu są niekompletne lub nieprawidłowe.", 400);
    return storeTrip(env, body, tripMatch[1]);
  }

  if (path === "/api/votes" && method === "POST") {
    const body = await readJsonObject(request);
    if (!body) return fail("Treść żądania musi być poprawnym obiektem JSON.", 400);
    if (typeof body.tripId !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(body.tripId) || typeof body.nickname !== "string" || body.nickname.trim().length < 1 || body.nickname.length > 40 || !["jadę", "może", "odpada"].includes(String(body.choice))) return fail("Podaj ksywkę i prawidłowy głos.", 400);
    const trip = await env.DB.prepare("SELECT id FROM trips WHERE id = ?").bind(body.tripId).first<{ id: string }>();
    if (!trip) return fail("Nie znaleźliśmy tego wyjazdu.", 404);
    await env.DB.prepare("INSERT INTO votes (id, trip_id, nickname, choice) VALUES (?, ?, ?, ?) ON CONFLICT(trip_id, nickname) DO UPDATE SET choice = excluded.choice, updated_at = CURRENT_TIMESTAMP").bind(crypto.randomUUID(), body.tripId, body.nickname.trim(), body.choice).run();
    return json({ ok: true });
  }
  if (path === "/api/votes" && method === "GET") {
    const tripId = url.searchParams.get("tripId");
    const nickname = url.searchParams.get("nickname")?.trim();
    if (!tripId || !nickname || nickname.length > 40) return fail("Podaj wyjazd i ksywkę, aby odczytać swój głos.", 400);
    const [vote, dateVote] = await Promise.all([
      env.DB.prepare("SELECT choice FROM votes WHERE trip_id = ? AND nickname = ?").bind(tripId, nickname).first<{ choice: string }>(),
      env.DB.prepare("SELECT date_option FROM date_votes WHERE trip_id = ? AND nickname = ?").bind(tripId, nickname).first<{ date_option: string }>(),
    ]);
    const allowedChoices = ["jadę", "może", "odpada"];
    return json({
      choice: vote && allowedChoices.includes(vote.choice) ? vote.choice : null,
      dateOption: dateVote?.date_option ?? null,
    });
  }

  if (path === "/api/date-votes" && method === "POST") {
    const body = await readJsonObject(request);
    if (!body) return fail("Treść żądania musi być poprawnym obiektem JSON.", 400);
    if (typeof body.tripId !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(body.tripId) || typeof body.nickname !== "string" || body.nickname.trim().length < 1 || body.nickname.length > 40 || typeof body.dateOption !== "string" || body.dateOption.trim().length < 1 || body.dateOption.length > 100) return fail("Podaj ksywkę i jeden z dostępnych terminów.", 400);
    const trip = await env.DB.prepare("SELECT trip_json FROM trips WHERE id = ?").bind(body.tripId).first<{ trip_json: string }>();
    if (!trip) return fail("Nie znaleźliśmy tego wyjazdu.", 404);
    const contents = JSON.parse(trip.trip_json) as Record<string, unknown> & { details?: Record<string, unknown> };
    const dates = (contents.details ?? contents).dates;
    if (!Array.isArray(dates) || !dates.includes(body.dateOption)) return fail("Ten termin nie jest dostępny do głosowania.", 400);
    await env.DB.prepare("INSERT INTO date_votes (id, trip_id, nickname, date_option) VALUES (?, ?, ?, ?) ON CONFLICT(trip_id, nickname) DO UPDATE SET date_option = excluded.date_option, updated_at = CURRENT_TIMESTAMP").bind(crypto.randomUUID(), body.tripId, body.nickname.trim(), body.dateOption).run();
    return json({ ok: true });
  }

  if (path === "/api/gear" && method === "GET") {
    const tripId = url.searchParams.get("tripId");
    if (!tripId) return fail("Wskaż wyjazd, którego ekwipunek chcesz zobaczyć.", 400);
    const result = await env.DB.prepare("SELECT id, trip_id, name, category, claimed_by, is_packed FROM gear_items WHERE trip_id = ? ORDER BY created_at, name").bind(tripId).all<GearRow>();
    return json((result.results ?? []).map(formatGearItem));
  }
  const gearMatch = path.match(/^\/api\/gear\/([a-zA-Z0-9-]+)$/);
  if (gearMatch && method === "PATCH") {
    const body = await readJsonObject(request);
    if (!body) return fail("Treść żądania musi być poprawnym obiektem JSON.", 400);
    if (typeof body.nickname !== "string" || !body.nickname.trim() || body.nickname.length > 40) return fail("Podaj swoją ksywkę, aby zmienić status ekwipunku.", 400);
    if ((body.claim !== undefined && typeof body.claim !== "boolean") || (body.isPacked !== undefined && typeof body.isPacked !== "boolean")) return fail("Nieprawidłowa zmiana statusu ekwipunku.", 400);
    if (body.claim === undefined && body.isPacked === undefined) return fail("Wskaż, czy chcesz wziąć element, czy zmienić status spakowania.", 400);
    if (body.claim === false && body.isPacked !== undefined) return fail("Oddanie elementu i zmiana spakowania wymagają osobnych działań.", 400);
    return updateGearItem(env, gearMatch[1], body.nickname.trim(), {
      ...(typeof body.claim === "boolean" ? { claim: body.claim } : {}),
      ...(typeof body.isPacked === "boolean" ? { isPacked: body.isPacked } : {}),
    });
  }
  if (gearMatch && method === "DELETE") {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const result = await env.DB.prepare("DELETE FROM gear_items WHERE id = ?").bind(gearMatch[1]).run();
    return result.meta?.changes ? json({ ok: true }) : fail("Nie znaleźliśmy tego elementu ekwipunku.", 404);
  }
  const legacyGearMatch = path.match(/^\/api\/gear\/([a-zA-Z0-9-]+)\/(claim|packed)$/);
  if (legacyGearMatch && method === "POST") {
    const body = await readJsonObject(request);
    if (!body) return fail("Treść żądania musi być poprawnym obiektem JSON.", 400);
    if (typeof body.nickname !== "string" || !body.nickname.trim() || body.nickname.length > 40) return fail("Podaj swoją ksywkę, aby zmienić status ekwipunku.", 400);
    const current = await env.DB.prepare("SELECT claimed_by, is_packed FROM gear_items WHERE id = ?").bind(legacyGearMatch[1]).first<{ claimed_by: string | null; is_packed: number }>();
    if (!current) return fail("Nie znaleźliśmy tego elementu ekwipunku.", 404);
    const nickname = body.nickname.trim();
    return legacyGearMatch[2] === "claim"
      ? updateGearItem(env, legacyGearMatch[1], nickname, { claim: current.claimed_by === nickname ? false : true })
      : updateGearItem(env, legacyGearMatch[1], nickname, { isPacked: current.is_packed !== 1 });
  }

  if (path === "/api/comments" && method === "GET") {
    const tripId = url.searchParams.get("tripId");
    if (!tripId) return fail("Wskaż wyjazd, którego komentarze chcesz zobaczyć.", 400);
    const result = await env.DB.prepare("SELECT id, nickname, body, created_at AS createdAt FROM comments WHERE trip_id = ? ORDER BY created_at ASC LIMIT 100").bind(tripId).all<{ id: string; nickname: string; body: string; createdAt: string }>();
    return json(result.results ?? []);
  }
  if (path === "/api/comments" && method === "POST") {
    const body = await readJsonObject(request);
    if (!body) return fail("Treść żądania musi być poprawnym obiektem JSON.", 400);
    if (typeof body.tripId !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(body.tripId) || typeof body.nickname !== "string" || body.nickname.trim().length < 1 || body.nickname.length > 40 || typeof body.body !== "string" || body.body.trim().length < 1 || body.body.length > 1200) return fail("Komentarz musi mieć od 1 do 1200 znaków i zawierać ksywkę.", 400);
    const trip = await env.DB.prepare("SELECT id FROM trips WHERE id = ?").bind(body.tripId).first<{ id: string }>();
    if (!trip) return fail("Nie znaleźliśmy tego wyjazdu.", 404);
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    await env.DB.prepare("INSERT INTO comments (id, trip_id, nickname, body) VALUES (?, ?, ?, ?)").bind(id, body.tripId, body.nickname.trim(), body.body.trim()).run();
    return json({ id, nickname: body.nickname.trim(), body: body.body.trim(), createdAt }, 201);
  }
  const commentMatch = path.match(/^\/api\/comments\/([a-zA-Z0-9-]+)$/);
  if (commentMatch && method === "DELETE") {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const result = await env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(commentMatch[1]).run();
    return result.meta?.changes ? json({ ok: true }) : fail("Nie znaleźliśmy komentarza.", 404);
  }

  return fail("Nie ma takiej ścieżki API.", 404);
}

export async function onRequest({ request, env }: PageContext): Promise<Response> {
  try {
    return await handle(request, env);
  } catch (error) {
    console.error("Pages API request failed", error);
    return fail("Wystąpił błąd serwera. Spróbuj ponownie później.", 500);
  }
}
