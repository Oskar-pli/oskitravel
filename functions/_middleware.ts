interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

interface D1Binding {
  prepare(query: string): D1Statement;
}

interface Env {
  DB: D1Binding;
}

interface HtmlElement {
  setInnerContent(value: string): void;
  setAttribute(name: string, value: string): void;
}

interface Rewriter {
  on(selector: string, handlers: { element(element: HtmlElement): void }): Rewriter;
  transform(response: Response): Response;
}

declare const HTMLRewriter: { new(): Rewriter };

interface TripRow {
  title: string;
  summary: string;
  cover_url: string;
  origin: string;
  destination: string;
  distance_km: number;
  start_date: string | null;
  end_date: string | null;
  days: number;
  quote_json: string;
  train_legs_json: string;
  trip_json: string;
}

interface MiddlewareContext {
  request: Request;
  env: Env;
  next(): Promise<Response>;
}

function formatDateRange(startDate: string | null, endDate: string | null): string {
  if (!startDate || !endDate) return "Termin do ustalenia";
  const start = new Date(`${startDate}T12:00:00`);
  const end = new Date(`${endDate}T12:00:00`);
  return `${start.toLocaleDateString("pl-PL", { day: "numeric", month: "short" })}–${end.toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" })}`;
}

function costPerPerson(row: TripRow): number {
  const quote = JSON.parse(row.quote_json) as {
    consumption?: number;
    fuelPrice?: number;
    stayPerNight?: number;
    tolls?: number;
    foodPerPersonDay?: number;
    activitiesPerPerson?: number;
    bufferPercent?: number;
  };
  const legs = JSON.parse(row.train_legs_json) as Array<{ regularTicketPrice?: number; bikeTicketPrice?: number }>;
  const contents = JSON.parse(row.trip_json) as { details?: { itinerary?: unknown[] } };
  const days = Math.max(1, contents.details?.itinerary?.length ?? row.days);
  const stays = Math.max(days - 1, 1) * (quote.stayPerNight ?? 0);
  const railPerPerson = legs.reduce((total, leg) => total + (leg.regularTicketPrice ?? 0) + (leg.bikeTicketPrice ?? 0), 0);
  const fuel = row.distance_km * (quote.consumption ?? 0) / 100 * (quote.fuelPrice ?? 0);
  const shared = fuel + stays + (quote.tolls ?? 0);
  const perPerson = quote.foodPerPersonDay ?? 0;
  const subtotal = shared + (railPerPerson + perPerson * days + (quote.activitiesPerPerson ?? 0)) * 4;
  return Math.round((subtotal * (1 + (quote.bufferPercent ?? 0) / 100)) / 4);
}

function absoluteCoverUrl(coverUrl: string, requestUrl: URL): string {
  const image = new URL(coverUrl, requestUrl.origin);
  if (requestUrl.pathname.startsWith("/travel/") && image.pathname.startsWith("/api/images/")) {
    image.pathname = `/travel${image.pathname}`;
  }
  return image.toString();
}

export async function onRequest({ request, env, next }: MiddlewareContext): Promise<Response> {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/(?:travel\/)?wycieczka\/([a-z0-9-]+)\/?$/);
  if (!match) return next();

  const row = await env.DB.prepare(
    "SELECT title, summary, cover_url, origin, destination, distance_km, start_date, end_date, days, quote_json, train_legs_json, trip_json FROM trips WHERE slug = ?",
  ).bind(match[1]).first<TripRow>();
  const response = await next();
  if (!row || !response.headers.get("content-type")?.includes("text/html")) return response;

  const route = [row.origin, row.destination].filter(Boolean).join(" → ");
  const trip = JSON.parse(row.trip_json) as { details?: { stops?: Array<{ name?: string }> } };
  const highlights = trip.details?.stops?.slice(1, 4).map((stop) => stop.name).filter(Boolean).join(" · ");
  const description = `${row.summary} Trasa: ${route}. ${formatDateRange(row.start_date, row.end_date)}.${highlights ? ` Po drodze: ${highlights}.` : ""}`;
  const title = `${row.title} — ${row.distance_km} km • ok. ${costPerPerson(row)} zł/os.`;
  const image = absoluteCoverUrl(row.cover_url, url);
  return new HTMLRewriter()
    .on("title", { element: (element) => element.setInnerContent(title) })
    .on("meta[name='description']", { element: (element) => element.setAttribute("content", description) })
    .on("meta[property='og:title']", { element: (element) => element.setAttribute("content", title) })
    .on("meta[property='og:description']", { element: (element) => element.setAttribute("content", description) })
    .on("meta[property='og:image']", { element: (element) => element.setAttribute("content", image) })
    .on("meta[name='twitter:card']", { element: (element) => element.setAttribute("content", "summary_large_image") })
    .transform(response);
}
