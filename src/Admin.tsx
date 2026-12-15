import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, ChevronDown, ChevronUp, Compass, ImagePlus, LogOut,
  MapPin, Plus, Save, Trash2, UploadCloud, X, Eye,
} from "lucide-react";
import { api, appPath, apiUrl } from "./api";
import { seedTrip } from "./seed";
import { detectTrainProvider } from "./trainProvider";
import { estimateTrip } from "./costs";
import { MapView } from "./MapView";
import type { DayPlan, RailDiscount, Stop, TrainLeg, Trip, TripCategory, TripStatus } from "./types";

const cityPresets: Array<Pick<Stop, "name" | "lat" | "lng">> = [
  { name: "Warszawa", lat: 52.2297, lng: 21.0122 },
  { name: "Kraków", lat: 50.0647, lng: 19.945 },
  { name: "Gdańsk", lat: 54.352, lng: 18.6466 },
  { name: "Wrocław", lat: 51.1079, lng: 17.0385 },
  { name: "Berlin", lat: 52.52, lng: 13.405 },
  { name: "Praga", lat: 50.0755, lng: 14.4378 },
  { name: "Wiedeń", lat: 48.2082, lng: 16.3738 },
];

function blankTrip(): Trip {
  return {
    ...structuredClone(seedTrip),
    id: crypto.randomUUID(),
    slug: "",
    title: "",
    summary: "",
    coverUrl: "",
    status: "pomysl",
    category: "objazdowka",
    startDate: null,
    endDate: null,
    distanceKm: 0,
    origin: "",
    destination: "",
    elevationGainM: 0,
    surfaceType: "Mix",
    komootUrl: "",
    trainLegs: [],
    gearItems: [],
    days: 1,
    quote: { consumption: 0, fuelPrice: 0, stayPerNight: 58, tolls: 0, foodPerPersonDay: 42, activitiesPerPerson: 35, bufferPercent: 8 },
    details: { route: [], stops: [], dates: [], gallery: [], itinerary: [] },
  };
}

function slugify(value: string) {
  return value.toLocaleLowerCase("pl-PL").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function parseCoordinates(value: string): [number, number] | null {
  let decoded: string;
  try { decoded = decodeURIComponent(value); } catch { decoded = value; }
  const patterns = [
    /@(-?\d{1,3}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /[?&](?:q|query|ll)=(-?\d{1,3}\.\d+),\s*(-?\d{1,3}\.\d+)/i,
    /(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/,
  ];
  for (const pattern of patterns) {
    const match = decoded.match(pattern);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return [lat, lng];
    }
  }
  return null;
}

async function compressImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Nie udało się przygotować obrazu w przeglądarce.");
  let scale = Math.min(1, 1920 / bitmap.width);
  let quality = 0.82;
  try {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (!blob) throw new Error(`Nie udało się skompresować pliku ${file.name}.`);
      if (blob.size <= 2 * 1024 * 1024) return blob;
      quality = Math.max(0.42, quality - 0.08);
      scale *= 0.82;
    }
  } finally {
    bitmap.close();
  }
  throw new Error(`Nie udało się zmniejszyć pliku ${file.name} poniżej 2 MB.`);
}

export default function Admin() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [pin, setPin] = useState("");
  const [trip, setTrip] = useState<Trip>(blankTrip);
  const [adminTab, setAdminTab] = useState<"route" | "map" | "costs" | "gear">("route");
  const [previewDiscount, setPreviewDiscount] = useState<RailDiscount>("normalny");
  const [customPreviewDiscount, setCustomPreviewDiscount] = useState(0);
  const [isNew, setIsNew] = useState(true);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const previewDiscountPercent = previewDiscount === "szkolna" ? 37 : previewDiscount === "studencka" ? 51 : previewDiscount === "custom" ? Math.min(100, Math.max(0, customPreviewDiscount)) : 0;
  const estimatedPerPerson = estimateTrip(trip, 4, previewDiscountPercent).perPerson;
  const previewPrice = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 0 }).format(estimatedPerPerson);

  useEffect(() => {
    api.session().then((result) => setAuthenticated(result.authenticated)).catch(() => setAuthenticated(false));
  }, []);
  useEffect(() => {
    if (authenticated) api.trips().then(setTrips).catch((loadError: Error) => setError(loadError.message));
  }, [authenticated]);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const update = (patch: Partial<Trip>) => setTrip((current) => ({ ...current, ...patch }));
  const updateQuote = (key: keyof Trip["quote"], value: number) => setTrip((current) => ({ ...current, quote: { ...current.quote, [key]: value } }));
  const updateStop = (index: number, patch: Partial<Stop>) => setTrip((current) => ({ ...current, details: { ...current.details, stops: current.details.stops.map((stop, i) => i === index ? { ...stop, ...patch } : stop) } }));
  const updateDay = (index: number, patch: Partial<DayPlan>) => setTrip((current) => ({ ...current, details: { ...current.details, itinerary: current.details.itinerary.map((day, i) => i === index ? { ...day, ...patch } : day) } }));
  const updateTrainLeg = (index: number, patch: Partial<TrainLeg>) => setTrip((current) => ({ ...current, trainLegs: current.trainLegs.map((leg, i) => i === index ? { ...leg, ...patch } : leg) }));
  const updateGearItem = (index: number, name: string) => setTrip((current) => ({ ...current, gearItems: (current.gearItems ?? []).map((item, i) => i === index ? { ...item, name } : item) }));

  const login = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    try { await api.login(pin); setAuthenticated(true); setPin(""); }
    catch (loginError) { setError(loginError instanceof Error ? loginError.message : "Nie udało się zalogować."); }
  };
  const logout = async () => {
    try { await api.logout(); setAuthenticated(false); }
    catch (logoutError) { setError(logoutError instanceof Error ? logoutError.message : "Nie udało się wylogować."); }
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(""); setNotice("");
    const candidate = { ...trip, slug: trip.slug || slugify(trip.title), details: { ...trip.details, route: trip.details.stops.map((stop) => stop.name) } };
    if (!candidate.title.trim() || !candidate.slug) { setError("Podaj tytuł wyjazdu."); return; }
    if ((candidate.gearItems ?? []).some((item) => !item.name.trim())) { setError("Uzupełnij nazwę każdego elementu ekwipunku albo usuń pusty wiersz."); return; }
    if (!candidate.coverUrl && candidate.details.gallery[0]) candidate.coverUrl = candidate.details.gallery[0];
    if (!candidate.coverUrl) { setError("Dodaj co najmniej jedno zdjęcie i wybierz okładkę."); return; }
    setSaving(true);
    try {
      const saved = await api.saveTrip(candidate, isNew);
      setTrip(saved); setIsNew(false); setNotice("Zapisano plan. Jest już widoczny dla ekipy.");
      const updatedTrips = await api.trips();
      setTrips(updatedTrips);
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "Nie udało się zapisać wyjazdu."); }
    finally { setSaving(false); }
  };
  const addImages = async (files: FileList | File[]) => {
    const valid = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (!valid.length) { setError("Wybierz pliki graficzne, aby dodać zdjęcia."); return; }
    setError(""); setNotice(""); setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of valid) {
        const compressed = await compressImage(file);
        const formData = new FormData();
        formData.append("file", compressed, `${slugify(file.name.replace(/\.[^.]+$/, "")) || "zdjecie"}.webp`);
        const response = await fetch(apiUrl("/api/upload"), { method: "POST", credentials: "same-origin", body: formData });
        if (!response.ok) {
          const body = await response.json().catch(() => null) as { error?: string } | null;
          throw new Error(body?.error ?? `Nie udało się wysłać zdjęcia (${response.status}).`);
        }
        const result = await response.json() as { url: string };
        uploaded.push(result.url);
      }
      setTrip((current) => {
        const gallery = [...current.details.gallery, ...uploaded];
        return { ...current, details: { ...current.details, gallery }, coverUrl: current.coverUrl || uploaded[0] };
      });
      setNotice(`Dodano ${uploaded.length} ${uploaded.length === 1 ? "zdjęcie" : "zdjęcia"}.`);
    } catch (uploadError) { setError(uploadError instanceof Error ? uploadError.message : "Nie udało się dodać zdjęć."); }
    finally { setUploading(false); if (fileInput.current) fileInput.current.value = ""; }
  };
  const removePhoto = (url: string) => {
    setTrip((current) => {
      const gallery = current.details.gallery.filter((photo) => photo !== url);
      return { ...current, coverUrl: current.coverUrl === url ? (gallery[0] ?? "") : current.coverUrl, details: { ...current.details, gallery } };
    });
  };
  const movePhoto = (index: number, direction: -1 | 1) => {
    setTrip((current) => {
      const gallery = [...current.details.gallery];
      const target = index + direction;
      if (target < 0 || target >= gallery.length) return current;
      [gallery[index], gallery[target]] = [gallery[target], gallery[index]];
      return { ...current, details: { ...current.details, gallery } };
    });
  };
  const loadTrip = (selected: Trip) => { setTrip(structuredClone(selected)); setIsNew(false); setAdminTab("route"); setNotice(""); setError(""); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const newTrip = () => { setTrip(blankTrip()); setIsNew(true); setAdminTab("route"); setNotice(""); setError(""); };
  const deleteTrip = async () => {
    if (isNew || !window.confirm(`Usunąć plan „${trip.title}” wraz z jego zawartością?`)) return;
    setDeleting(true); setError(""); setNotice("");
    try {
      await api.deleteTrip(trip.slug);
      setTrips((current) => current.filter((saved) => saved.id !== trip.id));
      setTrip(blankTrip());
      setIsNew(true);
      setNotice("Usunięto plan.");
    } catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : "Nie udało się usunąć planu."); }
    finally { setDeleting(false); }
  };

  if (authenticated === null) return <main className="login-screen"><div className="loading-mark"><Compass size={27} /> Sprawdzamy dostęp...</div></main>;
  if (!authenticated) return <main className="login-screen"><form className="login-card" onSubmit={(event) => void login(event)}><span className="login-mark"><Compass size={25} /></span><span className="eyebrow">PANEL ADMINISTRACYJNY</span><h1>Wprowadź PIN</h1><p>PIN jest weryfikowany po stronie serwera.</p>{error && <div className="admin-error" role="alert">{error}</div>}<input autoFocus className="login-input" type="password" inputMode="numeric" autoComplete="current-password" maxLength={64} value={pin} onChange={(event) => setPin(event.target.value)} placeholder="••••••" aria-label="PIN administratora" /><button className="button button-primary" type="submit">Odblokuj panel <ArrowRight size={15} /></button><Link to="/" className="back-link"><ArrowLeft size={13} /> Wróć do wypraw</Link></form></main>;

  return <main className="page-wrap admin-page">
    <div className="admin-header"><div><span className="eyebrow">PANEL ADMINISTRACYJNY</span><h1>Plany wypraw</h1><p>Trasy rowerowe, pociągi, koszty i wspólny ekwipunek.</p></div><div className="admin-header-actions"><button className="button button-primary" type="button" onClick={() => { if (isNew || !trip.slug) { setNotice("Zapisz plan, aby otworzyć jego stronę."); return; } window.open(appPath(`/wycieczka/${trip.slug}`), "_blank", "noopener,noreferrer"); }}><Eye size={15} /> Podgląd strony</button><button className="button button-secondary" onClick={newTrip}><Plus size={15} /> Nowy plan</button><button className="icon-button" onClick={() => void logout()} aria-label="Wyloguj"><LogOut size={17} /></button></div></div>
    <div className="admin-layout">
      <form className="admin-form" onSubmit={(event) => void save(event)}>
        <div className="admin-section-title"><strong>{isNew ? "Nowa propozycja" : "Edytuj wyjazd"}</strong><small>Wszystkie pola zapisujemy w prywatnej bazie D1.</small></div>
        <nav className="admin-tabs" aria-label="Sekcje edycji">
          <button type="button" className={adminTab === "route" ? "active" : ""} onClick={() => setAdminTab("route")}>1. Trasa i Etapy</button>
          <button type="button" className={adminTab === "map" ? "active" : ""} onClick={() => setAdminTab("map")}>2. Punkty na Mapie</button>
          <button type="button" className={adminTab === "costs" ? "active" : ""} onClick={() => setAdminTab("costs")}>3. Koszty i Zniżka PKP</button>
          <button type="button" className={adminTab === "gear" ? "active" : ""} onClick={() => setAdminTab("gear")}>4. Zdjęcia i Ekwipunek</button>
        </nav>
        {error && <div className="admin-error" role="alert">{error}</div>}{notice && <div className="admin-toast" role="status">{notice}</div>}
        <section className="admin-section" hidden={adminTab !== "route"}><h2>Trasa i termin</h2><div className="admin-fields">
          <div className="field full"><label htmlFor="trip-title">Nazwa wyjazdu</label><input id="trip-title" value={trip.title} onChange={(event) => update({ title: event.target.value, slug: isNew ? slugify(event.target.value) : trip.slug })} placeholder="np. Bornholm na dwóch kołach" required={adminTab === "route"} /></div>
          <div className="field full"><label htmlFor="trip-slug">Adres strony</label><input id="trip-slug" value={trip.slug} onChange={(event) => update({ slug: slugify(event.target.value) })} placeholder="alpy-i-polnocne-wlochy" /></div>
          <div className="field full"><label htmlFor="trip-summary">Krótki opis</label><textarea id="trip-summary" value={trip.summary} onChange={(event) => update({ summary: event.target.value })} placeholder="O czym marzymy? Co nas czeka po drodze?" /></div>
          <div className="field"><label htmlFor="trip-status">Status</label><select id="trip-status" value={trip.status} onChange={(event) => update({ status: event.target.value as TripStatus })}><option value="pomysl">Pomysł</option><option value="planowanie">W planowaniu</option><option value="zaklepane">Zaklepane</option></select></div>
          <div className="field"><label htmlFor="trip-category">Rodzaj wyjazdu</label><select id="trip-category" value={trip.category} onChange={(event) => update({ category: event.target.value as TripCategory })}><option value="objazdowka">Bikepacking</option><option value="city-break">Rower + pociąg</option></select></div>
          <div className="field"><label htmlFor="start-date">Wyjazd</label><input id="start-date" type="date" value={trip.startDate ?? ""} onChange={(event) => update({ startDate: event.target.value || null })} /></div>
          <div className="field"><label htmlFor="end-date">Powrót</label><input id="end-date" type="date" value={trip.endDate ?? ""} onChange={(event) => update({ endDate: event.target.value || null })} /></div>
          <div className="field full"><label>Proponowane terminy</label><input value={trip.details.dates.join(" | ")} onChange={(event) => update({ details: { ...trip.details, dates: event.target.value.split("|").map((date) => date.trim()).filter(Boolean) } })} placeholder="4–15 lipca | 11–22 lipca" /></div>
          <div className="field"><label htmlFor="origin">Start</label><input id="origin" value={trip.origin} onChange={(event) => update({ origin: event.target.value })} placeholder="Szczecin" /></div>
          <div className="field"><label htmlFor="destination">Cel</label><input id="destination" value={trip.destination} onChange={(event) => update({ destination: event.target.value })} placeholder="Bornholm" /></div>
          <div className="field"><label htmlFor="distance">Dystans rowerem (km)</label><input id="distance" type="number" min="0" value={trip.distanceKm} onChange={(event) => update({ distanceKm: Number(event.target.value) })} /></div>
          <div className="field"><label htmlFor="elevation">Przewyższenie (m)</label><input id="elevation" type="number" min="0" value={trip.elevationGainM} onChange={(event) => update({ elevationGainM: Number(event.target.value) })} /></div>
          <div className="field"><label htmlFor="surface">Nawierzchnia</label><select id="surface" value={trip.surfaceType} onChange={(event) => update({ surfaceType: event.target.value as Trip["surfaceType"] })}><option>Asfalt</option><option>Szuter</option><option>Mix</option></select></div>
          <div className="field"><label htmlFor="days">Liczba dni</label><input id="days" type="number" min="1" value={trip.days} onChange={(event) => update({ days: Number(event.target.value) })} /></div>
          <div className="field full"><label htmlFor="komoot">Link do trasy Komoot</label><input id="komoot" type="url" value={trip.komootUrl} onChange={(event) => update({ komootUrl: event.target.value })} placeholder="https://www.komoot.com/tour/…" /></div>
          <div className="field full"><label htmlFor="transport">Transport dodatkowy</label><input id="transport" value={trip.transport} onChange={(event) => update({ transport: event.target.value })} placeholder="Rower + pociąg" /></div>
        </div></section>

        <section className="admin-section" hidden={adminTab !== "route"}><div className="admin-section-title"><strong>Pociągi i bilety</strong><small>Ulga pasażera nie obejmuje biletu rowerowego</small></div>
          {trip.trainLegs.map((leg, index) => <div className="admin-day-editor" key={leg.id}>
            <div className="admin-row"><select aria-label="Rodzaj odcinka" value={leg.kind} onChange={(event) => updateTrainLeg(index, { kind: event.target.value as TrainLeg["kind"] })}><option value="outbound">Wyjazd</option><option value="transfer">Przesiadka</option><option value="return">Powrót</option></select><select aria-label="Przewoźnik" value={leg.carrier} onChange={(event) => updateTrainLeg(index, { carrier: event.target.value })}><option>PKP Intercity</option><option>POLREGIO</option><option>Koleje Regionalne</option></select><button type="button" className="small-button" aria-label="Usuń pociąg" onClick={() => update({ trainLegs: trip.trainLegs.filter((_, i) => i !== index) })}><Trash2 size={14} /></button></div>
            <div className="admin-fields"><div className="field"><label>Stacja początkowa</label><input value={leg.fromStation} onChange={(event) => updateTrainLeg(index, { fromStation: event.target.value })} /></div><div className="field"><label>Stacja końcowa</label><input value={leg.toStation} onChange={(event) => updateTrainLeg(index, { toStation: event.target.value })} /></div><div className="field"><label>Odjazd</label><input type="time" value={leg.departureTime} onChange={(event) => updateTrainLeg(index, { departureTime: event.target.value })} /></div><div className="field"><label>Przyjazd</label><input type="time" value={leg.arrivalTime} onChange={(event) => updateTrainLeg(index, { arrivalTime: event.target.value })} /></div><div className="field"><label>Bilet normalny (zł)</label><input type="number" min="0" value={leg.regularTicketPrice} onChange={(event) => updateTrainLeg(index, { regularTicketPrice: Number(event.target.value) })} /></div><div className="field"><label>Bilet rowerowy (zł)</label><input type="number" min="0" value={leg.bikeTicketPrice} onChange={(event) => updateTrainLeg(index, { bikeTicketPrice: Number(event.target.value) })} /></div><div className="field full"><label>Link do biletu / przewoźnika</label><input type="url" value={leg.ticketUrl ?? leg.koleoUrl ?? ""} onChange={(event) => updateTrainLeg(index, { ticketUrl: event.target.value, koleoUrl: undefined })} placeholder="https://…" /><small className="provider-preview">Wykryto: {detectTrainProvider(leg.ticketUrl ?? leg.koleoUrl ?? "", leg.carrier).label}</small></div><div className="field full"><label>Uwagi do przejazdu</label><input value={leg.notes} onChange={(event) => updateTrainLeg(index, { notes: event.target.value })} placeholder="Wagon z hakami na rowery" /></div></div>
          </div>)}
          <button type="button" className="text-button" onClick={() => update({ trainLegs: [...trip.trainLegs, { id: crypto.randomUUID(), kind: "transfer", fromStation: "", toStation: "", departureTime: "", arrivalTime: "", carrier: "PKP Intercity", regularTicketPrice: 0, bikeTicketPrice: 0, notes: "" }] })}><Plus size={13} /> Dodaj odcinek kolejowy</button>
        </section>

        <section className="admin-section" hidden={adminTab !== "map"}><div className="admin-section-title"><strong>Punkty trasy</strong><small>Współrzędne, punkty presetowe i linki do Komoot</small></div>
          <div className="field"><label htmlFor="city-preset">Dodaj miasto z listy</label><select id="city-preset" defaultValue="" onChange={(event) => { const selected = event.target.value; if (selected === "") return; const preset = cityPresets[Number(selected)]; if (preset) update({ details: { ...trip.details, stops: [...trip.details.stops, { ...preset, kind: "stop", description: "" }] } }); event.target.value = ""; }}><option value="">Wybierz miasto…</option>{cityPresets.map((city, index) => <option value={index} key={city.name}>{city.name}</option>)}</select></div>
          {trip.details.stops.map((stop, index) => <div className="admin-row" key={`stop-${index}`}><input aria-label={`Nazwa przystanku ${index + 1}`} placeholder="Miejsce" value={stop.name} onChange={(event) => updateStop(index, { name: event.target.value })} /><input className="compact-input" aria-label={`Szerokość geograficzna ${index + 1}`} placeholder="Lat" type="number" step="any" value={stop.lat || ""} onChange={(event) => updateStop(index, { lat: Number(event.target.value) })} /><input className="compact-input" aria-label={`Długość geograficzna ${index + 1}`} placeholder="Lng" type="number" step="any" value={stop.lng || ""} onChange={(event) => updateStop(index, { lng: Number(event.target.value) })} /><select aria-label={`Rodzaj przystanku ${index + 1}`} value={stop.kind} onChange={(event) => updateStop(index, { kind: event.target.value as Stop["kind"] })}><option value="start">Start</option><option value="stop">Przystanek</option><option value="stay">Nocleg</option></select><button className="small-button" type="button" aria-label="Usuń przystanek" onClick={() => update({ details: { ...trip.details, stops: trip.details.stops.filter((_, i) => i !== index) } })}><Trash2 size={14} /></button></div>)}
          <div className="admin-row"><input aria-label="Link do Google Maps" placeholder="Wklej link Google Maps, aby odczytać współrzędne…" onBlur={(event) => { const coordinates = parseCoordinates(event.target.value); if (coordinates) { const last = trip.details.stops.length - 1; if (last >= 0) updateStop(last, { lat: coordinates[0], lng: coordinates[1] }); event.target.value = ""; } }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} /><MapPin size={15} color="var(--accent)" /></div>
          <button type="button" className="text-button" onClick={() => update({ details: { ...trip.details, stops: [...trip.details.stops, { name: "", lat: 0, lng: 0, kind: "stop", description: "" }] } })}><Plus size={13} /> Dodaj przystanek</button>
          {trip.details.stops.map((stop, index) => <div className="admin-fields stop-extra-fields" key={`description-${index}`}><div className="field"><label>Opis: {stop.name || `Punkt ${index + 1}`}</label><input aria-label={`Opis przystanku ${index + 1}`} placeholder="Co robimy na miejscu?" value={stop.description} onChange={(event) => updateStop(index, { description: event.target.value })} /></div><div className="field"><label>Link Komoot</label><input aria-label={`Link Komoot ${index + 1}`} type="url" placeholder="https://www.komoot.com/…" value={stop.url ?? ""} onChange={(event) => updateStop(index, { url: event.target.value })} /></div></div>)}
          <MapView stops={trip.details.stops} />
        </section>

        <section className="admin-section" hidden={adminTab !== "route"}><div className="admin-section-title"><strong>Dzień po dniu</strong><small>Trasa, czas jazdy i nocleg</small></div>
          {trip.details.itinerary.map((day, index) => <div className="admin-day-editor" key={`day-${index}`}>
            <div className="admin-row"><input aria-label={`Tytuł dnia ${index + 1}`} placeholder={`Dzień ${index + 1} — trasa`} value={day.title} onChange={(event) => updateDay(index, { title: event.target.value, day: index + 1 })} /><input className="compact-input" type="number" aria-label="Kilometry" placeholder="km" value={day.distanceKm || ""} onChange={(event) => updateDay(index, { distanceKm: Number(event.target.value) })} /><button type="button" className="small-button" aria-label="Usuń dzień" onClick={() => update({ details: { ...trip.details, itinerary: trip.details.itinerary.filter((_, i) => i !== index).map((item, i) => ({ ...item, day: i + 1 })) } })}><Trash2 size={14} /></button></div>
            <div className="admin-fields"><div className="field"><label>Czas jazdy</label><input value={day.drive} onChange={(event) => updateDay(index, { drive: event.target.value })} placeholder="np. 3 godz. 20 min" /></div><div className="field"><label>Nazwa noclegu</label><input value={day.stay.name} onChange={(event) => updateDay(index, { stay: { ...day.stay, name: event.target.value } })} placeholder="Nazwa campingu" /></div><div className="field full"><label>Opis dnia</label><textarea value={day.description} onChange={(event) => updateDay(index, { description: event.target.value })} placeholder="Co zobaczymy i gdzie się zatrzymamy?" /></div><div className="field"><label>Link do noclegu</label><input value={day.stay.url} onChange={(event) => updateDay(index, { stay: { ...day.stay, url: event.target.value } })} placeholder="https://" /></div><div className="field"><label>Cena / noc</label><input type="number" min="0" value={day.stay.price} onChange={(event) => updateDay(index, { stay: { ...day.stay, price: Number(event.target.value) } })} /></div><div className="field full"><label>Komoot dla tego dnia</label><input type="url" value={day.komootUrl ?? ""} onChange={(event) => updateDay(index, { komootUrl: event.target.value })} placeholder="https://www.komoot.com/tour/…" /></div><div className="field full"><label>Udogodnienia (oddziel przecinkami)</label><input value={day.stay.tags.join(", ")} onChange={(event) => updateDay(index, { stay: { ...day.stay, tags: event.target.value.split(",").map((tag) => tag.trim()).filter(Boolean) } })} placeholder="Prąd, Prysznice, Nad jeziorem" /></div></div>
          </div>)}
          <button type="button" className="text-button" onClick={() => update({ details: { ...trip.details, itinerary: [...trip.details.itinerary, { day: trip.details.itinerary.length + 1, title: "", distanceKm: 0, drive: "", description: "", stay: { name: "", url: "", price: 0, tags: [] } }] } })}><Plus size={13} /> Dodaj dzień</button>
        </section>

        <section className="admin-section" hidden={adminTab !== "gear"}><div className="admin-section-title"><strong>Wspólny ekwipunek</strong><small>Ekipa może przypisać sobie i odhaczyć każdy element</small></div>
          {(trip.gearItems ?? []).map((item, index) => <div className="admin-row" key={item.id}><input aria-label={`Element ekwipunku ${index + 1}`} value={item.name} onChange={(event) => updateGearItem(index, event.target.value)} placeholder="np. Namiot 2-osobowy" /><button type="button" className="small-button" aria-label="Usuń element ekwipunku" onClick={() => update({ gearItems: (trip.gearItems ?? []).filter((_, i) => i !== index) })}><Trash2 size={14} /></button></div>)}
          <button type="button" className="text-button" onClick={() => update({ gearItems: [...(trip.gearItems ?? []), { id: crypto.randomUUID(), tripId: trip.id, name: "", category: "Ogólne", claimedBy: null, isPacked: false }] })}><Plus size={13} /> Dodaj element ekwipunku</button>
        </section>

        <section className="admin-section" hidden={adminTab !== "costs"}><div className="admin-section-title"><strong>Koszty i wycena</strong><small>Kwoty w PLN · ulga tylko na bilet pasażera</small></div><div className="admin-fields">
          <div className="field"><label>Ulga do podglądu ceny</label><select value={previewDiscount} onChange={(event) => setPreviewDiscount(event.target.value as RailDiscount)}><option value="normalny">Normalny (0%)</option><option value="szkolna">Ulga szkolna (37%)</option><option value="studencka">Ulga studencka (51%)</option><option value="custom">Własna ulga (%)</option></select></div>
          {previewDiscount === "custom" && <div className="field"><label>Własna ulga (%)</label><input type="number" min="0" max="100" value={customPreviewDiscount} onChange={(event) => setCustomPreviewDiscount(Number(event.target.value))} /></div>}
          <div className="field"><label>Spalanie (l / 100 km)</label><input type="number" min="0" step="any" value={trip.quote.consumption} onChange={(event) => updateQuote("consumption", Number(event.target.value))} /></div>
          <div className="field"><label>Cena paliwa (zł / l)</label><input type="number" min="0" step="any" value={trip.quote.fuelPrice} onChange={(event) => updateQuote("fuelPrice", Number(event.target.value))} /></div>
          <div className="field"><label>Nocleg (zł / noc)</label><input type="number" min="0" value={trip.quote.stayPerNight} onChange={(event) => updateQuote("stayPerNight", Number(event.target.value))} /></div>
          <div className="field"><label>Promy i przeprawy (zł)</label><input type="number" min="0" value={trip.quote.tolls} onChange={(event) => updateQuote("tolls", Number(event.target.value))} /></div>
          <div className="field"><label>Jedzenie (zł / os. / dzień)</label><input type="number" min="0" value={trip.quote.foodPerPersonDay} onChange={(event) => updateQuote("foodPerPersonDay", Number(event.target.value))} /></div>
          <div className="field"><label>Atrakcje (zł / osobę)</label><input type="number" min="0" value={trip.quote.activitiesPerPerson} onChange={(event) => updateQuote("activitiesPerPerson", Number(event.target.value))} /></div>
          <div className="field"><label>Rezerwa (%)</label><input type="number" min="0" max="100" value={trip.quote.bufferPercent} onChange={(event) => updateQuote("bufferPercent", Number(event.target.value))} /></div>
        </div></section>

        <section className="admin-section" hidden={adminTab !== "gear"}><div className="admin-section-title"><strong>Zdjęcia i okładka</strong><small>Konwertowane do WebP · maks. 1920 px · 2 MB na zdjęcie</small></div>
          <input ref={fileInput} hidden type="file" accept="image/*" multiple onChange={(event) => event.target.files && void addImages(event.target.files)} />
          <div className={`admin-drop ${dragging ? "dragging" : ""}`} onClick={() => fileInput.current?.click()} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void addImages(event.dataTransfer.files); }}>
            {uploading ? <><UploadCloud size={23} /><strong>Optymalizujemy i wysyłamy zdjęcia…</strong><small>Nie zamykaj tej strony.</small></> : <><ImagePlus size={23} /><strong>Upuść zdjęcia albo kliknij, aby wybrać</strong><small>JPG, PNG i WebP · automatyczna kompresja do WebP</small></>}
          </div>
          {!!trip.details.gallery.length && <div className="admin-gallery">{trip.details.gallery.map((url, index) => <div className={`admin-photo ${trip.coverUrl === url ? "selected" : ""}`} key={`${url}-${index}`}><button type="button" title="Ustaw jako okładkę" onClick={() => update({ coverUrl: url })}><img src={url} alt={`Zdjęcie ${index + 1}`} />{trip.coverUrl === url && <span>OKŁADKA</span>}</button><div className="admin-photo-controls"><button type="button" aria-label="Przenieś wcześniej" disabled={!index} onClick={() => movePhoto(index, -1)}><ChevronUp size={12} /></button><button type="button" aria-label="Przenieś później" disabled={index === trip.details.gallery.length - 1} onClick={() => movePhoto(index, 1)}><ChevronDown size={12} /></button><button type="button" aria-label="Usuń zdjęcie" onClick={() => removePhoto(url)}><X size={12} /></button></div></div>)}</div>}
        </section>
        <div className="admin-submit-row"><p>Zapisany plan będzie dostępny na liście wypraw.</p><button className="button button-primary" type="submit" disabled={saving || uploading}>{saving ? "Zapisujemy…" : <><Save size={14} /> Zapisz plan</>}</button></div>
      </form>

      <aside className="admin-preview"><img className="admin-preview-image" src={trip.coverUrl || "https://images.unsplash.com/photo-1507035895480-2b3156c31fc8?auto=format&fit=crop&w=800&q=75"} alt="Podgląd okładki" /><span className="eyebrow">BIKEPACKING · PODGLĄD</span><h3>{trip.title || "Nazwa wyprawy"}</h3><p>{trip.summary || "Podsumowanie planu wyprawy."}</p><div className="admin-preview-stats"><span><MapPin size={12} /> {trip.distanceKm.toLocaleString("pl-PL")} km</span><span><Compass size={12} /> {trip.days} dni</span><span>{previewPrice} / os.</span></div>{!isNew && <button className="admin-delete-button" type="button" disabled={deleting} onClick={() => void deleteTrip()}><Trash2 size={14} /> {deleting ? "Usuwanie…" : "Usuń ten plan"}</button>}<div className="admin-section-title" style={{ margin: "17px 4px 8px" }}><strong>Zapisane plany</strong><small>{trips.length}</small></div>{trips.map((saved) => <button key={saved.id} className="admin-saved-trip" type="button" onClick={() => loadTrip(saved)}><span><strong>{saved.title}</strong><small>{saved.details.route.slice(0, 3).join(" → ")}</small></span><ArrowRight size={14} /></button>)}</aside>
    </div>
  </main>;
}
