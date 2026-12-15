import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, ChevronDown, ChevronUp, Compass, Eye, ImagePlus, LogOut,
  MapPin, Plus, Save, Search, Trash2, UploadCloud, X,
} from "lucide-react";
import { api, appPath, apiUrl } from "./api";
import { seedTrip } from "./seed";
import { detectTrainProvider } from "./trainProvider";
import { discountPercentFor, estimateTrip } from "./costs";
import { MapView } from "./MapView";
import type { DayPlan, RailDiscount, Stop, TrainLeg, Trip, TripCategory, TripStatus } from "./types";

const cityPresets: Array<Pick<Stop, "name" | "lat" | "lng">> = [
  { name: "Szczecin", lat: 53.4285, lng: 14.5528 },
  { name: "Świnoujście", lat: 53.9105, lng: 14.2471 },
  { name: "Ystad", lat: 55.4295, lng: 13.82 },
  { name: "Rønne (Bornholm)", lat: 55.1009, lng: 14.7066 },
  { name: "Kopenhaga", lat: 55.6761, lng: 12.5683 },
  { name: "Gdańsk", lat: 54.352, lng: 18.6466 },
  { name: "Berlin", lat: 52.52, lng: 13.405 },
  { name: "Praga", lat: 50.0755, lng: 14.4378 },
];

interface PlaceSuggestion {
  label: string;
  name: string;
  lat: number;
  lng: number;
}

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
  let scale = Math.min(1, 1440 / bitmap.width);
  let quality = 0.78;
  const maxBytes = 620 * 1024;
  try {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (!blob) throw new Error(`Nie udało się skompresować pliku ${file.name}.`);
      if (blob.size <= maxBytes) return blob;
      quality = Math.max(0.38, quality - 0.08);
      scale *= 0.82;
    }
  } finally {
    bitmap.close();
  }
  throw new Error(`Nie udało się zmniejszyć pliku ${file.name} poniżej 620 KB.`);
}

export default function Admin() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [pin, setPin] = useState("");
  const [trip, setTrip] = useState<Trip>(blankTrip);
  const [adminTab, setAdminTab] = useState<"route" | "map" | "trains" | "costs" | "gear">("route");
  const [previewDiscount, setPreviewDiscount] = useState<RailDiscount>("szkolna");
  const [customPreviewDiscount, setCustomPreviewDiscount] = useState(0);
  const [isNew, setIsNew] = useState(true);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [placeQuery, setPlaceQuery] = useState("");
  const [placeResults, setPlaceResults] = useState<PlaceSuggestion[]>([]);
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [placeSearchError, setPlaceSearchError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadLock = useRef(false);

  const previewDiscountPercent = discountPercentFor(previewDiscount, customPreviewDiscount);
  const previewEstimate = estimateTrip(trip, 4, previewDiscountPercent);
  const formatPln = (val: number) =>
    new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 0 }).format(val);

  useEffect(() => {
    api.session().then((result) => setAuthenticated(result.authenticated)).catch((sessionError: Error) => {
      setAuthenticated(false);
      setError(sessionError.message);
    });
  }, []);
  useEffect(() => {
    if (authenticated) api.trips().then(setTrips).catch((loadError: Error) => setError(loadError.message));
  }, [authenticated]);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3500);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    const query = placeQuery.trim();
    if (query.length < 2) {
      setPlaceResults([]);
      setPlaceSearchError("");
      setSearchingPlace(false);
      return;
    }
    setPlaceResults([]);
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingPlace(true);
      setPlaceSearchError("");
      try {
        const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5`, { signal: controller.signal });
        if (!res.ok) throw new Error("Nie udało się wyszukać miejsc.");
        const data = await res.json() as {
          features?: Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: { name?: string; city?: string; country?: string; state?: string };
          }>;
        };
        const items: PlaceSuggestion[] = (data.features ?? [])
          .map((feature) => {
            const coords = feature.geometry?.coordinates;
            const props = feature.properties;
            if (!coords || !props?.name || !Number.isFinite(coords[0]) || !Number.isFinite(coords[1])
              || Math.abs(coords[0]) > 180 || Math.abs(coords[1]) > 90) return null;
            const extra = [props.city && props.city !== props.name ? props.city : null, props.state, props.country]
              .filter(Boolean)
              .join(", ");
            return {
              name: props.name,
              label: extra ? `${props.name} (${extra})` : props.name,
              lat: Number(coords[1].toFixed(5)),
              lng: Number(coords[0].toFixed(5)),
            };
          })
          .filter((item): item is PlaceSuggestion => item !== null);
        setPlaceResults(items);
      } catch {
        if (controller.signal.aborted) return;
        setPlaceResults([]);
        setPlaceSearchError("Nie udało się wyszukać miejsc. Sprawdź połączenie i spróbuj ponownie.");
      } finally {
        if (!controller.signal.aborted) setSearchingPlace(false);
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [placeQuery]);

  const update = (patch: Partial<Trip>) => setTrip((current) => {
    const next = { ...current, ...patch };
    if (patch.details?.itinerary) {
      next.details = {
        ...next.details,
        itinerary: patch.details.itinerary.map((day, index) => ({ ...day, day: index + 1 })),
      };
      next.days = Math.max(1, next.details.itinerary.length);
    }
    return next;
  });
  const updateQuote = (key: keyof Trip["quote"], value: number) => setTrip((current) => ({ ...current, quote: { ...current.quote, [key]: value } }));
  const updateStop = (index: number, patch: Partial<Stop>) => setTrip((current) => ({ ...current, details: { ...current.details, stops: current.details.stops.map((stop, i) => i === index ? { ...stop, ...patch } : stop) } }));
  const moveStop = (index: number, direction: -1 | 1) => setTrip((current) => {
    const stops = [...current.details.stops];
    const target = index + direction;
    if (target < 0 || target >= stops.length) return current;
    [stops[index], stops[target]] = [stops[target], stops[index]];
    return { ...current, details: { ...current.details, stops } };
  });
  const updateDay = (index: number, patch: Partial<DayPlan>) => setTrip((current) => ({ ...current, details: { ...current.details, itinerary: current.details.itinerary.map((day, i) => i === index ? { ...day, ...patch } : day) } }));
  const updateTrainLeg = (index: number, patch: Partial<TrainLeg>) => setTrip((current) => ({ ...current, trainLegs: current.trainLegs.map((leg, i) => i === index ? { ...leg, ...patch } : leg) }));
  const updateGearItem = (index: number, name: string) => setTrip((current) => ({ ...current, gearItems: (current.gearItems ?? []).map((item, i) => i === index ? { ...item, name } : item) }));

  const addStop = (stop: Stop) => {
    setTrip((current) => ({
      ...current,
      details: {
        ...current.details,
        stops: [...current.details.stops, stop],
      },
    }));
  };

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
  const save = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setError(""); setNotice("");
    const candidate = {
      ...trip,
      days: Math.max(1, trip.details.itinerary.length),
      slug: trip.slug || slugify(trip.title),
      details: {
        ...trip.details,
        itinerary: trip.details.itinerary.map((day, index) => ({ ...day, day: index + 1 })),
        route: trip.details.stops.map((stop) => stop.name).filter(Boolean),
      },
    };
    if (!candidate.title.trim() || !candidate.slug) { setError("Podaj tytuł wyjazdu w zakładce „1. Trasa i Dni”."); setAdminTab("route"); return; }
    if ((candidate.gearItems ?? []).some((item) => !item.name.trim())) { setError("Uzupełnij nazwę każdego elementu ekwipunku albo usuń pusty wiersz."); setAdminTab("gear"); return; }
    if (!candidate.coverUrl && candidate.details.gallery[0]) candidate.coverUrl = candidate.details.gallery[0];
    if (!candidate.coverUrl) candidate.coverUrl = "https://images.unsplash.com/photo-1507035895480-2b3156c31fc8?auto=format&fit=crop&w=1400&q=80";
    setSaving(true);
    try {
      const saved = await api.saveTrip(candidate, isNew);
      setTrip(saved);
      setIsNew(false);
      setTrips((current) => current.some((item) => item.id === saved.id)
        ? current.map((item) => item.id === saved.id ? saved : item)
        : [saved, ...current]);
      setNotice("Zapisano plan. Zmiany są już na stronie.");
      try {
        setTrips(await api.trips());
      } catch {
        setNotice("Plan został zapisany, ale lista planów nie odświeżyła się. Odśwież stronę, aby ją zaktualizować.");
      }
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "Nie udało się zapisać wyjazdu."); }
    finally { setSaving(false); }
  };

  const addImages = async (files: FileList | File[]) => {
    if (uploadLock.current) return;
    const valid = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (!valid.length) { setError("Wybierz pliki graficzne, aby dodać zdjęcia."); return; }
    uploadLock.current = true;
    setError(""); setNotice(""); setUploading(true);
    const uploaded: string[] = [];
    try {
      for (const file of valid) {
        const compressed = await compressImage(file);
        const formData = new FormData();
        formData.append("file", compressed, `${slugify(file.name.replace(/\.[^.]+$/, "")) || "zdjecie"}.webp`);
        const response = await fetch(apiUrl("/api/upload"), { method: "POST", credentials: "same-origin", body: formData });
        if (!response.ok) {
          const body = await response.json().catch(() => null) as { error?: string } | null;
          throw new Error(body?.error ?? `Nie udało się wysłać zdjęcia (${response.status}).`);
        }
        let result: unknown;
        try { result = await response.json(); } catch { throw new Error("Serwer nie zwrócił prawidłowego adresu przesłanego zdjęcia."); }
        if (!result || typeof result !== "object" || !("url" in result) || typeof result.url !== "string" || !/^\/(?:travel\/)?api\/images\/[a-zA-Z0-9-]+$/.test(result.url)) {
          throw new Error("Serwer zwrócił nieprawidłowy adres przesłanego zdjęcia.");
        }
        uploaded.push(result.url);
      }
      setTrip((current) => {
        const gallery = [...current.details.gallery, ...uploaded];
        return { ...current, details: { ...current.details, gallery }, coverUrl: current.coverUrl || uploaded[0] };
      });
      setNotice(`Dodano ${uploaded.length} ${uploaded.length === 1 ? "zdjęcie" : "zdjęcia"}. Kliknij „Zapisz plan”, aby je zachować.`);
    } catch (uploadError) {
      if (uploaded.length) {
        setTrip((current) => {
          const gallery = [...current.details.gallery, ...uploaded];
          return { ...current, details: { ...current.details, gallery }, coverUrl: current.coverUrl || uploaded[0] };
        });
        setNotice(`Dodano ${uploaded.length} ${uploaded.length === 1 ? "zdjęcie" : "zdjęcia"}. Zapisz plan, aby je zachować.`);
      }
      setError(uploadError instanceof Error ? uploadError.message : "Nie udało się dodać zdjęć.");
    }
    finally { uploadLock.current = false; setUploading(false); if (fileInput.current) fileInput.current.value = ""; }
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
  const loadTrip = (selected: Trip) => { const next = structuredClone(selected); next.days = Math.max(1, next.details.itinerary.length); next.details.itinerary = next.details.itinerary.map((day, index) => ({ ...day, day: index + 1 })); setTrip(next); setIsNew(false); setAdminTab("route"); setNotice(""); setError(""); window.scrollTo({ top: 0, behavior: "smooth" }); };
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
  if (!authenticated) return <main className="login-screen"><form className="login-card" onSubmit={(event) => void login(event)}><span className="login-mark"><Compass size={25} /></span><span className="eyebrow">PANEL ADMINISTRACYJNY</span><h1>Wprowadź PIN</h1><p>PIN jest weryfikowany po stronie serwera.</p>{error && <div className="admin-error" role="alert">{error}</div>}<input autoFocus className="login-input" type="password" inputMode="numeric" autoComplete="current-password" maxLength={64} value={pin} onChange={(event) => setPin(event.target.value)} placeholder="••••" aria-label="PIN administratora" /><button className="button button-primary" type="submit">Odblokuj panel <ArrowRight size={15} /></button><Link to="/" className="back-link"><ArrowLeft size={13} /> Wróć do wypraw</Link></form></main>;

  return <main className="page-wrap admin-workspace">
    <div className="admin-toolbar">
      <div className="admin-toolbar-copy">
        <span className="eyebrow">PANEL ADMINISTRACYJNY</span>
        <h1>{trip.title || "Nowa wyprawa"}</h1>
        <p>Edytuj w 5 prostych krokach i kliknij „Zapisz plan”.</p>
      </div>
      <div className="admin-toolbar-actions">
        <button className="button button-primary" type="button" disabled={saving || uploading} onClick={() => void save()}>
          <Save size={15} /> {saving ? "Zapisywanie…" : "Zapisz plan"}
        </button>
        <button className="button button-secondary" type="button" onClick={() => { if (isNew || !trip.slug) { setNotice("Najpierw kliknij „Zapisz plan”, aby otworzyć podgląd."); return; } window.open(appPath(`/wycieczka/${trip.slug}`), "_blank", "noopener,noreferrer"); }}>
          <Eye size={15} /> Podgląd
        </button>
        <button className="button button-secondary" type="button" onClick={newTrip}><Plus size={15} /> Nowy</button>
        <button className="icon-button" type="button" onClick={() => void logout()} aria-label="Wyloguj"><LogOut size={17} /></button>
      </div>
    </div>

    <div className="admin-split">
      <form className="admin-editor-pane" onSubmit={(event) => void save(event)}>
        <nav className="admin-tabs" aria-label="Sekcje edycji">
          <button type="button" aria-pressed={adminTab === "route"} className={adminTab === "route" ? "active" : ""} onClick={() => setAdminTab("route")}>1. Trasa i Dni</button>
          <button type="button" aria-pressed={adminTab === "map"} className={adminTab === "map" ? "active" : ""} onClick={() => setAdminTab("map")}>2. Mapa</button>
          <button type="button" aria-pressed={adminTab === "trains"} className={adminTab === "trains" ? "active" : ""} onClick={() => setAdminTab("trains")}>3. Pociągi</button>
          <button type="button" aria-pressed={adminTab === "costs"} className={adminTab === "costs" ? "active" : ""} onClick={() => setAdminTab("costs")}>4. Koszty i Zniżka PKP</button>
          <button type="button" aria-pressed={adminTab === "gear"} className={adminTab === "gear" ? "active" : ""} onClick={() => setAdminTab("gear")}>5. Zdjęcia i Ekwipunek</button>
        </nav>

        {error && <div className="admin-error" role="alert">{error}</div>}
        {notice && <div className="admin-toast" role="status">{notice}</div>}

        {adminTab === "route" && <>
          <section className="admin-section"><h2>Podstawowe informacje</h2><div className="admin-fields">
            <div className="field full"><label htmlFor="trip-title">Nazwa wyjazdu</label><input id="trip-title" value={trip.title} onChange={(event) => update({ title: event.target.value, slug: isNew ? slugify(event.target.value) : trip.slug })} placeholder="np. Bornholm na dwóch kołach" required /></div>
            <div className="field full"><label htmlFor="trip-summary">Krótki opis</label><textarea id="trip-summary" value={trip.summary} onChange={(event) => update({ summary: event.target.value })} placeholder="O czym marzymy? Co nas czeka po drodze?" /></div>
            <div className="field"><label htmlFor="trip-status">Status</label><select id="trip-status" value={trip.status} onChange={(event) => update({ status: event.target.value as TripStatus })}><option value="pomysl">Pomysł</option><option value="planowanie">W planowaniu</option><option value="zaklepane">Zaklepane</option></select></div>
            <div className="field"><label htmlFor="trip-category">Rodzaj wyjazdu</label><select id="trip-category" value={trip.category} onChange={(event) => update({ category: event.target.value as TripCategory })}><option value="objazdowka">Bikepacking</option><option value="city-break">Rower + pociąg</option></select></div>
            <div className="field"><label htmlFor="origin">Start</label><input id="origin" value={trip.origin} onChange={(event) => update({ origin: event.target.value })} placeholder="Szczecin" /></div>
            <div className="field"><label htmlFor="destination">Cel</label><input id="destination" value={trip.destination} onChange={(event) => update({ destination: event.target.value })} placeholder="Bornholm" /></div>
            <div className="field"><label htmlFor="start-date">Wyjazd</label><input id="start-date" type="date" value={trip.startDate ?? ""} onChange={(event) => update({ startDate: event.target.value || null })} /></div>
            <div className="field"><label htmlFor="end-date">Powrót</label><input id="end-date" type="date" value={trip.endDate ?? ""} onChange={(event) => update({ endDate: event.target.value || null })} /></div>
            <div className="field full"><label>Proponowane terminy do głosowania (oddziel znakiem |)</label><input value={trip.details.dates.join(" | ")} onChange={(event) => update({ details: { ...trip.details, dates: event.target.value.split("|").map((date) => date.trim()).filter(Boolean) } })} placeholder="15–20 maja | 5–10 czerwca" /></div>
            <div className="field"><label htmlFor="distance">Dystans rowerem (km)</label><input id="distance" type="number" min="0" value={trip.distanceKm} onChange={(event) => update({ distanceKm: Number(event.target.value) })} /></div>
            <div className="field"><label htmlFor="elevation">Przewyższenie (m)</label><input id="elevation" type="number" min="0" value={trip.elevationGainM} onChange={(event) => update({ elevationGainM: Number(event.target.value) })} /></div>
            <div className="field"><label htmlFor="surface">Nawierzchnia</label><select id="surface" value={trip.surfaceType} onChange={(event) => update({ surfaceType: event.target.value as Trip["surfaceType"] })}><option>Asfalt</option><option>Szuter</option><option>Mix</option></select></div>
            <div className="field"><label htmlFor="days">Liczba dni</label><input id="days" className="tabular" type="number" value={Math.max(1, trip.details.itinerary.length)} readOnly /><small className="field-hint">Wyliczana z planu dzień po dniu.</small></div>
            <div className="field full"><label htmlFor="komoot">Link do głównej trasy Komoot</label><input id="komoot" type="url" value={trip.komootUrl} onChange={(event) => update({ komootUrl: event.target.value })} placeholder="https://www.komoot.com/tour/…" /></div>
          </div></section>

          <section className="admin-section"><div className="admin-section-title"><strong>Plan dzień po dniu</strong><small>Etapy rowerowe i noclegi</small></div>
            {trip.details.itinerary.map((day, index) => <div className="admin-day-editor" key={`day-${index}`}>
              <div className="admin-row"><input aria-label={`Tytuł dnia ${index + 1}`} placeholder={`Dzień ${index + 1} — np. Świnoujście → Ystad → Rønne`} value={day.title} onChange={(event) => updateDay(index, { title: event.target.value, day: index + 1 })} /><input className="compact-input tabular" type="number" aria-label="Kilometry" placeholder="km" value={day.distanceKm || ""} onChange={(event) => updateDay(index, { distanceKm: Number(event.target.value) })} /><button type="button" className="small-button" aria-label="Usuń dzień" onClick={() => setTrip((current) => { const itinerary = current.details.itinerary.filter((_, i) => i !== index).map((item, i) => ({ ...item, day: i + 1 })); return { ...current, days: Math.max(1, itinerary.length), details: { ...current.details, itinerary } }; })}><Trash2 size={14} /></button></div>
              <div className="admin-fields"><div className="field"><label>Czas jazdy</label><input value={day.drive} onChange={(event) => updateDay(index, { drive: event.target.value })} placeholder="np. 3 godz. 20 min" /></div><div className="field"><label>Nazwa noclegu</label><input value={day.stay.name} onChange={(event) => updateDay(index, { stay: { ...day.stay, name: event.target.value } })} placeholder="Nazwa kempingu" /></div><div className="field full"><label>Opis dnia</label><textarea value={day.description} onChange={(event) => updateDay(index, { description: event.target.value })} placeholder="Co zobaczymy i gdzie się zatrzymamy?" /></div><div className="field"><label>Link do noclegu</label><input value={day.stay.url} onChange={(event) => updateDay(index, { stay: { ...day.stay, url: event.target.value } })} placeholder="https://" /></div><div className="field"><label>Cena noclegu (zł)</label><input type="number" min="0" value={day.stay.price} onChange={(event) => updateDay(index, { stay: { ...day.stay, price: Number(event.target.value) } })} /></div><div className="field full"><label>Komoot dla tego dnia</label><input type="url" value={day.komootUrl ?? ""} onChange={(event) => updateDay(index, { komootUrl: event.target.value })} placeholder="https://www.komoot.com/tour/…" /></div></div>
            </div>)}
            <button type="button" className="text-button" onClick={() => setTrip((current) => { const itinerary = [...current.details.itinerary, { day: current.details.itinerary.length + 1, title: "", distanceKm: 0, drive: "", description: "", stay: { name: "", url: "", price: 0, tags: [] } }]; return { ...current, days: itinerary.length, details: { ...current.details, itinerary } }; })}><Plus size={13} /> Dodaj dzień</button>
          </section>
        </>}

        {adminTab === "map" && <section className="admin-section">
          <div className="admin-section-title"><strong>Punkty na mapie</strong><small>Wyszukaj miejsce poniżej albo kliknij bezpośrednio na mapę, aby postawić pinezkę</small></div>

          <div className="place-search-box">
            <div className="place-search-input">
              <Search size={15} />
              <input
                value={placeQuery}
                onChange={(event) => setPlaceQuery(event.target.value)}
                placeholder="Wpisz miasto, stację lub miejsce (np. Świnoujście, Ystad, Gudhjem)…"
              />
              {placeQuery && <button type="button" className="small-button" onClick={() => { setPlaceQuery(""); setPlaceResults([]); }}><X size={13} /></button>}
            </div>
            {searchingPlace && <small className="provider-preview">Szukam miejsca na mapie…</small>}
            {placeSearchError && <small className="place-search-error" role="status">{placeSearchError}</small>}
            {placeResults.length > 0 && (
              <div className="place-suggestions">
                {placeResults.map((place, idx) => (
                  <button
                    key={`${place.label}-${idx}`}
                    type="button"
                    className="place-suggestion-item"
                    onClick={() => {
                      addStop({
                        name: place.name,
                        lat: place.lat,
                        lng: place.lng,
                        kind: trip.details.stops.length === 0 ? "start" : "stop",
                        description: "",
                      });
                      setPlaceQuery("");
                      setPlaceResults([]);
                      setNotice(`Dodano punkt: ${place.name}`);
                    }}
                  >
                    <MapPin size={14} />
                    <span>{place.label}</span>
                    <small>+ Dodaj</small>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="admin-fields admin-fields-spaced">
            <div className="field">
              <label htmlFor="city-preset">Szybki wybór miasta</label>
              <select id="city-preset" defaultValue="" onChange={(event) => {
                const selected = event.target.value;
                if (selected === "") return;
                const preset = cityPresets[Number(selected)];
                if (preset) addStop({ ...preset, kind: trip.details.stops.length === 0 ? "start" : "stop", description: "" });
                event.target.value = "";
              }}>
                <option value="">Wybierz z listy…</option>
                {cityPresets.map((city, index) => <option value={index} key={city.name}>{city.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Lub wklej link Google Maps</label>
              <input placeholder="https://maps.google.com/?q=53.91,14.24" onBlur={(event) => {
                const coords = parseCoordinates(event.target.value);
                if (coords) {
                  addStop({ name: `Punkt ${trip.details.stops.length + 1}`, lat: coords[0], lng: coords[1], kind: "stop", description: "" });
                  event.target.value = "";
                  setNotice("Odczytano współrzędne z linku.");
                }
              }} />
            </div>
          </div>

          <div className="admin-map-wrapper">
            <MapView
              stops={trip.details.stops}
              onMapClick={(lat, lng) => {
                const nextIndex = trip.details.stops.length + 1;
                addStop({
                  name: `Punkt ${nextIndex}`,
                  lat,
                  lng,
                  kind: nextIndex === 1 ? "start" : "stop",
                  description: "",
                });
                setNotice(`Dodano punkt ${nextIndex} (${lat}, ${lng})`);
              }}
            />
          </div>

          {trip.details.stops.map((stop, index) => (
            <div className="admin-day-editor" key={`stop-${index}`}>
              <div className="admin-row stop-editor-row">
                <input aria-label={`Nazwa punktu ${index + 1}`} placeholder="Nazwa miejsca" value={stop.name} onChange={(event) => updateStop(index, { name: event.target.value })} />
                <span className={`stop-kind-badge stop-kind-${stop.kind}`}>{stop.kind === "start" ? "Start" : stop.kind === "stay" ? "Nocleg" : "Przystanek"}</span>
                <select aria-label={`Rodzaj punktu ${index + 1}`} value={stop.kind} onChange={(event) => updateStop(index, { kind: event.target.value as Stop["kind"] })}>
                  <option value="start">Start</option>
                  <option value="stop">Przystanek</option>
                  <option value="stay">Nocleg</option>
                </select>
                <button className="small-button" type="button" aria-label="Przenieś punkt wyżej" title="Przenieś wyżej" disabled={index === 0} onClick={() => moveStop(index, -1)}><ChevronUp size={14} /></button>
                <button className="small-button" type="button" aria-label="Przenieś punkt niżej" title="Przenieś niżej" disabled={index === trip.details.stops.length - 1} onClick={() => moveStop(index, 1)}><ChevronDown size={14} /></button>
                <button className="small-button" type="button" aria-label="Usuń punkt" onClick={() => update({ details: { ...trip.details, stops: trip.details.stops.filter((_, i) => i !== index) } })}><Trash2 size={14} /></button>
              </div>
              <div className="admin-fields">
                <div className="field"><label>Opis na trasie</label><input placeholder="Co robimy na miejscu?" value={stop.description} onChange={(event) => updateStop(index, { description: event.target.value })} /></div>
                <div className="field"><label>Link Komoot (opcjonalnie)</label><input type="url" placeholder="https://www.komoot.com/…" value={stop.url ?? ""} onChange={(event) => updateStop(index, { url: event.target.value })} /></div>
              </div>
            </div>
          ))}
        </section>}

        {adminTab === "trains" && <section className="admin-section">
          <div className="admin-section-title"><strong>Pociągi i przejazdy</strong><small>Zniżka pasażerska na stronie nalicza się wyłącznie od „Biletu normalnego”</small></div>
          {trip.trainLegs.map((leg, index) => <div className="admin-day-editor" key={leg.id}>
            <div className="admin-row"><select aria-label="Rodzaj odcinka" value={leg.kind} onChange={(event) => updateTrainLeg(index, { kind: event.target.value as TrainLeg["kind"] })}><option value="outbound">Wyjazd</option><option value="transfer">Przesiadka</option><option value="return">Powrót</option></select><select aria-label="Przewoźnik" value={leg.carrier} onChange={(event) => updateTrainLeg(index, { carrier: event.target.value })}><option>PKP Intercity</option><option>POLREGIO</option><option>Koleje Regionalne</option></select><button type="button" className="small-button" aria-label="Usuń pociąg" onClick={() => update({ trainLegs: trip.trainLegs.filter((_, i) => i !== index) })}><Trash2 size={14} /></button></div>
            <div className="admin-fields"><div className="field"><label>Stacja początkowa</label><input value={leg.fromStation} onChange={(event) => updateTrainLeg(index, { fromStation: event.target.value })} placeholder="Szczecin Główny" /></div><div className="field"><label>Stacja końcowa</label><input value={leg.toStation} onChange={(event) => updateTrainLeg(index, { toStation: event.target.value })} placeholder="Świnoujście" /></div><div className="field"><label>Odjazd</label><input type="time" value={leg.departureTime} onChange={(event) => updateTrainLeg(index, { departureTime: event.target.value })} /></div><div className="field"><label>Przyjazd</label><input type="time" value={leg.arrivalTime} onChange={(event) => updateTrainLeg(index, { arrivalTime: event.target.value })} /></div><div className="field"><label>Bilet pasażera 100% (zł) — objęty zniżką</label><input type="number" min="0" value={leg.regularTicketPrice} onChange={(event) => updateTrainLeg(index, { regularTicketPrice: Number(event.target.value) })} /></div><div className="field"><label>Bilet rowerowy (zł) — bez zniżki</label><input type="number" min="0" value={leg.bikeTicketPrice} onChange={(event) => updateTrainLeg(index, { bikeTicketPrice: Number(event.target.value) })} /></div><div className="field full"><label>Link do Koleo / przewoźnika</label><input type="url" value={leg.ticketUrl ?? leg.koleoUrl ?? ""} onChange={(event) => updateTrainLeg(index, { ticketUrl: event.target.value, koleoUrl: undefined })} placeholder="https://koleo.pl/…" /><small className="provider-preview">Wykryto: {detectTrainProvider(leg.ticketUrl ?? leg.koleoUrl ?? "", leg.carrier).label}</small></div><div className="field full"><label>Uwagi do przejazdu</label><input value={leg.notes} onChange={(event) => updateTrainLeg(index, { notes: event.target.value })} placeholder="Wagon z hakami na rowery" /></div></div>
          </div>)}
          <button type="button" className="text-button" onClick={() => update({ trainLegs: [...trip.trainLegs, { id: crypto.randomUUID(), kind: "outbound", fromStation: "", toStation: "", departureTime: "", arrivalTime: "", carrier: "POLREGIO", regularTicketPrice: 0, bikeTicketPrice: 0, notes: "" }] })}><Plus size={13} /> Dodaj odcinek kolejowy</button>
        </section>}

        {adminTab === "costs" && <section className="admin-section">
          <div className="admin-section-title"><strong>Koszty i zniżka kolejowa</strong><small>Zniżka obejmuje wyłącznie bilety pasażerskie na pociąg</small></div>
          <span className="rail-discount-badge">Zniżka tylko na pociąg</span>
          <div className="discount-pills discount-pills-spaced">
            {([
              { id: "normalny", label: "Normalny (0%)" },
              { id: "szkolna", label: "Szkolna (-37%)" },
              { id: "studencka", label: "Studencka (-51%)" },
              { id: "custom", label: "Własna %" },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`pill-btn ${previewDiscount === opt.id ? "active" : ""}`}
                onClick={() => setPreviewDiscount(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {previewDiscount === "custom" && (
            <div className="field discount-custom-field">
              <label>Własna ulga na pociąg (%)</label>
              <input type="number" min="0" max="100" value={customPreviewDiscount} onChange={(event) => setCustomPreviewDiscount(Number(event.target.value))} />
            </div>
          )}
          <div className="discount-summary-box">
            <div><span>Bilety kolejowe (4 os.):</span> <strong>{formatPln(previewEstimate.originalTrain)} → {formatPln(previewEstimate.discountedTrain)}</strong></div>
            <div><span>Oszczędność na pociągach:</span> <strong>-{formatPln(previewEstimate.trainSavings)}</strong></div>
            <div><span>Pozostałe koszty (100% ceny):</span> <strong>{formatPln(previewEstimate.total - previewEstimate.discountedTrain - previewEstimate.buffer)}</strong></div>
          </div>
          <div className="admin-fields admin-fields-spaced">
            <div className="field"><label>Nocleg (zł / noc za grupę)</label><input type="number" min="0" value={trip.quote.stayPerNight} onChange={(event) => updateQuote("stayPerNight", Number(event.target.value))} /></div>
            <div className="field"><label>Promy i przeprawy (zł za grupę)</label><input type="number" min="0" value={trip.quote.tolls} onChange={(event) => updateQuote("tolls", Number(event.target.value))} /></div>
            <div className="field"><label>Jedzenie (zł / os. / dzień)</label><input type="number" min="0" value={trip.quote.foodPerPersonDay} onChange={(event) => updateQuote("foodPerPersonDay", Number(event.target.value))} /></div>
            <div className="field"><label>Atrakcje (zł / osobę)</label><input type="number" min="0" value={trip.quote.activitiesPerPerson} onChange={(event) => updateQuote("activitiesPerPerson", Number(event.target.value))} /></div>
            <div className="field"><label>Rezerwa na nieprzewidziane (%)</label><input type="number" min="0" max="100" value={trip.quote.bufferPercent} onChange={(event) => updateQuote("bufferPercent", Number(event.target.value))} /></div>
            <div className="field"><label>Spalanie auta (0 = tylko rower/pociąg)</label><input type="number" min="0" step="any" value={trip.quote.consumption} onChange={(event) => updateQuote("consumption", Number(event.target.value))} /></div>
          </div>
        </section>}

        {adminTab === "gear" && <>
          <section className="admin-section"><div className="admin-section-title"><strong>Zdjęcia i okładka</strong><small>Automatyczna kompresja do WebP · zapis bezpośrednio w bazie D1</small></div>
            <input ref={fileInput} hidden type="file" accept="image/*" multiple onChange={(event) => event.target.files && void addImages(event.target.files)} />
            <div className={`admin-drop ${dragging ? "dragging" : ""}`} role="button" tabIndex={0} aria-label="Wybierz lub upuść zdjęcia do galerii" onClick={() => fileInput.current?.click()} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); fileInput.current?.click(); } }} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void addImages(event.dataTransfer.files); }}>
              {uploading ? <><UploadCloud size={23} /><strong>Kompresujemy i zapisujemy zdjęcie w D1…</strong><small>Chwilka…</small></> : <><ImagePlus size={23} /><strong>Upuść zdjęcia albo kliknij, aby wybrać</strong><small>JPG, PNG, WebP · kliknij zdjęcie poniżej, aby ustawić jako okładkę</small></>}
            </div>
            {!!trip.details.gallery.length && <div className="admin-gallery">{trip.details.gallery.map((url, index) => <div className={`admin-photo ${trip.coverUrl === url ? "selected" : ""}`} key={`${url}-${index}`}><button type="button" title="Ustaw jako okładkę" onClick={() => update({ coverUrl: url })}><img src={url} alt={`Zdjęcie ${index + 1}`} />{trip.coverUrl === url && <span>OKŁADKA</span>}</button><div className="admin-photo-controls"><button type="button" aria-label="Przenieś wcześniej" disabled={!index} onClick={() => movePhoto(index, -1)}><ChevronUp size={12} /></button><button type="button" aria-label="Przenieś później" disabled={index === trip.details.gallery.length - 1} onClick={() => movePhoto(index, 1)}><ChevronDown size={12} /></button><button type="button" aria-label="Usuń zdjęcie" onClick={() => removePhoto(url)}><X size={12} /></button></div></div>)}</div>}
          </section>

          <section className="admin-section"><div className="admin-section-title"><strong>Wspólny ekwipunek</strong><small>Ekipa może przypisać sobie i odhaczyć każdy element</small></div>
            {(trip.gearItems ?? []).map((item, index) => <div className="admin-row" key={item.id}><input aria-label={`Element ekwipunku ${index + 1}`} value={item.name} onChange={(event) => updateGearItem(index, event.target.value)} placeholder="np. Namiot 2-osobowy, pompka, powerbank" /><button type="button" className="small-button" aria-label="Usuń element ekwipunku" onClick={() => update({ gearItems: (trip.gearItems ?? []).filter((_, i) => i !== index) })}><Trash2 size={14} /></button></div>)}
            <button type="button" className="text-button" onClick={() => update({ gearItems: [...(trip.gearItems ?? []), { id: crypto.randomUUID(), tripId: trip.id, name: "", category: "Ogólne", claimedBy: null, isPacked: false }] })}><Plus size={13} /> Dodaj element ekwipunku</button>
          </section>
        </>}
      </form>

      <aside className="admin-preview-pane">
        <div className="admin-preview-card">
          <img className="admin-preview-image" src={trip.coverUrl || "https://images.unsplash.com/photo-1507035895480-2b3156c31fc8?auto=format&fit=crop&w=800&q=75"} alt="Podgląd okładki" />
          <div className="admin-preview-copy">
            <span className="eyebrow">WYPRAWA ROWEROWA · PODGLĄD</span>
            <h2>{trip.title || "Nazwa wyprawy"}</h2>
            <p>{trip.summary || "Podsumowanie planu wyprawy."}</p>
            <div className="admin-preview-stats">
              <span><MapPin size={13} /> {trip.distanceKm.toLocaleString("pl-PL")} km</span>
              <span><Compass size={13} /> {trip.days} dni</span>
              <span>{formatPln(previewEstimate.perPerson)} / os.</span>
            </div>
            {!isNew && <button className="admin-delete-button" type="button" disabled={deleting} onClick={() => void deleteTrip()}><Trash2 size={14} /> {deleting ? "Usuwanie…" : "Usuń ten plan"}</button>}
          </div>
        </div>
        <div className="admin-saved-trips">
          <div className="admin-section-title"><strong>Zapisane plany</strong><small>{trips.length}</small></div>
          {trips.map((saved) => <button key={saved.id} className="admin-saved-trip" type="button" onClick={() => loadTrip(saved)}><span><strong>{saved.title}</strong><small>{saved.details.route.slice(0, 3).join(" → ") || `${saved.origin} → ${saved.destination}`}</small></span><ArrowRight size={14} /></button>)}
        </div>
      </aside>
    </div>
  </main>;
}
