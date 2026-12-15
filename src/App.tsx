import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Bike, CalendarDays, Check, ChevronDown,
  ChevronLeft, ChevronRight, Clock3, Compass, Copy, ExternalLink, LockKeyhole, MapPin, Moon,
  Plus, Share2, Sun, TrainFront, Users, X,
} from "lucide-react";
import { api, appPath } from "./api";
import { seedTrip, seedTrips } from "./seed";
import type { CrewComment, GearItem, RailDiscount, TrainLeg, Trip, TripStatus, VoteChoice } from "./types";
import { detectTrainProvider } from "./trainProvider";
import { MapView } from "./MapView";
import { estimateTrip } from "./costs";
import Admin from "./Admin";

const filters = [
  { label: "Wszystkie", value: "all" },
  { label: "Pomysł", value: "pomysl" },
  { label: "W planowaniu", value: "planowanie" },
  { label: "Zaklepane", value: "zaklepane" },
];

const statusNames: Record<TripStatus, string> = { pomysl: "Pomysł", planowanie: "W planowaniu", zaklepane: "Zaklepane" };
const money = (value: number, currency: "PLN" | "EUR" = "PLN") =>
  new Intl.NumberFormat("pl-PL", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);

function useTheme() {
  const [dark, setDark] = useState(() => localStorage.getItem("na-szlaku-theme") === "dark");
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("na-szlaku-theme", dark ? "dark" : "light");
  }, [dark]);
  return { dark, toggle: () => setDark((value) => !value) };
}

function Header({ dark, toggle, filter, setFilter }: { dark: boolean; toggle: () => void; filter: string; setFilter: (filter: string) => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <header className="topbar">
      <div className="nav-shell">
        <Link to="/" className="brand" aria-label="Na szlaku — strona główna">
          <span className="brand-mark"><Bike size={17} strokeWidth={2.2} /></span>
          <span>na szlaku</span>
        </Link>
        <nav className="header-filters" aria-label="Filtruj wyjazdy">
          {filters.map((item) => <button key={item.value} className={filter === item.value ? "active" : ""} onClick={() => { setFilter(item.value); if (location.pathname !== "/") navigate("/"); }}>{item.label}</button>)}
        </nav>
        <div className="nav-actions">
          <button className="icon-button theme-toggle" onClick={toggle} aria-label={dark ? "Włącz jasny motyw" : "Włącz ciemny motyw"}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <Link to="/admin" className="lock-link" aria-label="Otwórz panel administratora"><LockKeyhole size={16} /></Link>
        </div>
      </div>
    </header>
  );
}

function App() {
  const { dark, toggle } = useTheme();
  const [filter, setFilter] = useState("all");
  return (
    <>
      <Header dark={dark} toggle={toggle} filter={filter} setFilter={setFilter} />
      <Routes>
        <Route path="/" element={<Home filter={filter} />} />
        <Route path="/wycieczka/:slug" element={<TripPage />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}

function Home({ filter }: { filter: string }) {
  const [trips, setTrips] = useState<Trip[]>(seedTrips);
  const [previewMode, setPreviewMode] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    api.trips().then(setTrips).catch((error: Error) => {
      setPreviewMode(true);
      setLoadError(error.message);
    });
  }, []);

  const shownTrips = trips.filter((trip) => filter === "all" || trip.status === filter);
  const share = async (trip: Trip) => {
    const text = `${trip.title}\n${trip.origin} → ${trip.destination}\n${trip.distanceKm.toLocaleString("pl-PL")} km · ${trip.elevationGainM.toLocaleString("pl-PL")} m ↑ · ${trip.days} dni · ok. ${money(estimateTrip(trip, 4).perPerson)} / os.\n\n${window.location.origin}${appPath(`/wycieczka/${trip.slug}`)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(trip.id);
      window.setTimeout(() => setCopied(null), 2200);
    } catch {
      setLoadError("Nie udało się skopiować podsumowania. Sprawdź uprawnienia przeglądarki.");
    }
  };

  return (
    <main className="feed-page page-wrap">
      <section className="feed-section" id="wyjazdy">
        <div className="feed-heading"><div><span className="eyebrow">ROWEREM · POCIĄGIEM</span><h1>Wyprawy</h1></div><span className="trip-count">{trips.length} {trips.length === 1 ? "plan" : "plany"}</span></div>
        {previewMode && <div className="preview-notice"><span>Podgląd lokalny</span> API niedostępne — pokazujemy zapisany plan. {loadError}</div>}
        {shownTrips.length === 0 ? <div className="empty-state"><Compass size={26} /><h3>Brak wyjazdów</h3><p>W tej kategorii nie ma jeszcze planów.</p></div> : <div className="trip-grid">{shownTrips.map((trip) => <TripCard key={trip.id} trip={trip} copied={copied === trip.id} onShare={() => void share(trip)} />)}</div>}
      </section>
    </main>
  );
}

function TripCard({ trip, copied, onShare }: { trip: Trip; copied: boolean; onShare: () => void }) {
  const estimateValue = estimateTrip(trip, 4).perPerson;
  return (
    <article className="trip-card">
      <Link to={`/wycieczka/${trip.slug}`} className="trip-card-image">
        <img src={trip.coverUrl} alt={trip.title} loading="lazy" />
        <div className="photo-topline"><span className={`status-badge status-${trip.status}`}>{statusNames[trip.status]}</span><span>BIKEPACKING · TRAIN</span></div>
        <div className="ticket-route">
          <span><small>START</small><strong>{trip.origin || trip.details.route[0]}</strong></span>
          <ArrowRight size={18} />
          <span><small>CEL</small><strong>{trip.destination || trip.details.route.at(-1)}</strong></span>
        </div>
      </Link>
      <div className="trip-card-content">
        <div className="ticket-title-line"><Link to={`/wycieczka/${trip.slug}`}><h2>{trip.title}</h2></Link><span className="ticket-date">{trip.startDate ? new Date(`${trip.startDate}T12:00:00`).toLocaleDateString("pl-PL", { day: "numeric", month: "short" }) : "TERMIN DO USTALENIA"}</span></div>
        <p className="trip-summary">{trip.summary}</p>
        <div className="route-progress" aria-label="Pociąg, prom i trasa rowerowa"><TrainFront size={15} /><span /><Bike size={17} /><span /><MapPin size={14} /></div>
        <div className="telemetry-row">
          <span><strong>{trip.distanceKm.toLocaleString("pl-PL")}</strong> km</span>
          <span><strong>{trip.elevationGainM.toLocaleString("pl-PL")}</strong> m ↑</span>
          <span><strong>{trip.days}</strong> dni</span>
          <span><strong>~{money(estimateValue).replace(/\s/g, "\u00a0")}</strong>/os.</span>
        </div>
        <div className="ticket-perforation"><span /></div>
        <div className="trip-card-bottom">
          <span className="surface-label">{trip.surfaceType} · {trip.voteCounts?.jadę ?? 0} jadą</span>
          <button className="share-button" onClick={onShare} aria-label="Udostępnij propozycję">{copied ? <Check size={15} /> : <Share2 size={15} />}<span>{copied ? "Skopiowano" : "Udostępnij"}</span></button>
        </div>
      </div>
    </article>
  );
}

function TripPage() {
  const { slug = "" } = useParams();
  const [trip, setTrip] = useState<Trip | null>(slug === seedTrip.slug ? seedTrip : null);
  const [previewMode, setPreviewMode] = useState(false);
  const [pageError, setPageError] = useState("");
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"plan" | "costs" | "gear">("plan");
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    api.trip(slug).then(setTrip).catch((error: Error) => {
      if (slug === seedTrip.slug) setPreviewMode(true);
      else setPageError(error.message);
    });
  }, [slug]);

  useEffect(() => {
    if (lightbox === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightbox(null);
      if (event.key === "ArrowRight") setLightbox((value) => value === null ? null : (value + 1) % (trip?.details.gallery.length ?? 1));
      if (event.key === "ArrowLeft") setLightbox((value) => value === null ? null : (value - 1 + (trip?.details.gallery.length ?? 1)) % (trip?.details.gallery.length ?? 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox, trip]);

  if (!trip) return <main className="page-wrap loading-page">{pageError ? <><h1>Nie znaleźliśmy tej podróży.</h1><p>{pageError}</p><Link className="text-link" to="/">Wróć do wyjazdów <ArrowRight size={15} /></Link></> : <div className="loading-mark"><Compass size={28} /><span>Układamy mapę...</span></div>}</main>;

  return (
    <main>
      <section className="detail-hero">
        <img src={trip.coverUrl} alt={trip.title} />
        <div className="detail-hero-overlay" />
        <div className="detail-hero-content page-wrap">
          <Link to="/" className="back-link"><ArrowLeft size={15} /> Wszystkie wyjazdy</Link>
          <div className="detail-title-lockup"><span className="eyebrow light-eyebrow">{trip.title.toUpperCase()} · {trip.surfaceType.toUpperCase()} · {statusNames[trip.status].toUpperCase()}</span><h1>{trip.origin} → {trip.destination}</h1><p>{trip.summary}</p></div>
          <div className="detail-glass">
            <div><CalendarDays size={17} /><span><small>TERMIN</small><strong>{formatDates(trip)}</strong></span></div>
            <div><MapPin size={17} /><span><small>DYSTANS</small><strong className="tabular">{trip.distanceKm.toLocaleString("pl-PL")} km</strong></span></div>
            <div><ArrowDownRight size={17} /><span><small>PRZEWYŻSZENIE</small><strong className="tabular">{trip.elevationGainM.toLocaleString("pl-PL")} m ↑</strong></span></div>
            <div><Clock3 size={17} /><span><small>CZAS</small><strong>{trip.days} dni</strong></span></div>
            <div><TrainFront size={17} /><span><small>DOJAZD</small><strong>Pociąg + rower</strong></span></div>
          </div>
        </div>
      </section>
      <nav className="detail-tabs page-wrap" aria-label="Sekcje wyprawy">
        <button className={activeTab === "plan" ? "active" : ""} onClick={() => setActiveTab("plan")}>Plan i Mapa</button>
        <button className={activeTab === "costs" ? "active" : ""} onClick={() => setActiveTab("costs")}>Koszty</button>
        <button className={activeTab === "gear" ? "active" : ""} onClick={() => setActiveTab("gear")}>Ekwipunek</button>
      </nav>
      <div className="page-wrap detail-layout">
        <div className="detail-main">
          {previewMode && <div className="preview-notice"><span>Podgląd lokalny</span> Komentarze i głosy wymagają połączenia z API.</div>}
          {activeTab === "plan" && <>
          <section className="detail-section" id="trasa">
            <SectionHeading eyebrow="CAŁA TRASA, JEDNA MAPA" title="Trasa rowerowa" detail="Punkty trasy i noclegi na jednej mapie." />
            <KomootRouteCard trip={trip} />
            <MapView stops={trip.details.stops} />
            <div className="stop-list">
              {trip.details.stops.map((stop, index) => {
                const google = `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lng}`;
                const apple = `https://maps.apple.com/?ll=${stop.lat},${stop.lng}&q=${encodeURIComponent(stop.name)}`;
                return <article className="stop-row" key={`${stop.name}-${index}`}><span className={`stop-number stop-${stop.kind}`}>{String(index + 1).padStart(2, "0")}</span><div className="stop-copy"><h3>{stop.name}</h3><p>{stop.description}</p></div><div className="stop-links">{stop.url && <a href={stop.url} target="_blank" rel="noreferrer">Komoot <ExternalLink size={12} /></a>}<a href={google} target="_blank" rel="noreferrer">Google Maps <ExternalLink size={12} /></a><a href={apple} target="_blank" rel="noreferrer">Apple Maps <ArrowUpRight size={12} /></a></div></article>;
              })}
            </div>
          </section>

          <section className="detail-section train-section">
            <SectionHeading eyebrow="DOJAZD Z ROWEREM" title="Pociągi i ulgi" detail="Bilet rowerowy liczony jest osobno i pozostaje bez ulgi." />
            <TrainPasses legs={trip.trainLegs} />
          </section>

          <section className="detail-section itinerary-section">
            <SectionHeading eyebrow="PO DRODZE" title="Dzień po dniu" detail="Dystans, czas jazdy, nocleg i link do dziennej trasy." />
            <div className="itinerary-list">
              {trip.details.itinerary.map((day) => <details className="day-card" key={day.day} open={day.day === 1}>
                <summary><span className="day-index">DZIEŃ {String(day.day).padStart(2, "0")}</span><strong>{day.title}</strong><span className="day-distance"><MapPin size={13} /> {day.distanceKm} km</span><ChevronDown size={17} className="day-chevron" /></summary>
                <div className="day-content"><div className="day-stats"><span><Clock3 size={14} /> czas w trasie: {day.drive}</span><span><ArrowDownRight size={14} /> {day.distanceKm} km</span></div><p>{day.description}</p>{day.komootUrl && <a className="day-komoot-link" href={day.komootUrl} target="_blank" rel="noreferrer"><Bike size={15} /> Otwórz dzienny odcinek w Komoot <ExternalLink size={13} /></a>}<div className="stay-card"><span className="stay-icon"><MapPin size={17} /></span><div className="stay-copy"><span className="eyebrow">NOCLEG PO DRODZE</span><strong>{day.stay.name}</strong><div className="stay-tags">{day.stay.tags.map((tag) => <span key={tag}>{tag}</span>)}</div></div><div className="stay-price"><strong>{money(day.stay.price)}</strong><small>/ noc</small><a href={day.stay.url} target="_blank" rel="noreferrer">Zobacz miejsce <ArrowUpRight size={12} /></a></div></div></div>
              </details>)}
            </div>
          </section>

          <section className="detail-section gallery-section">
            <SectionHeading eyebrow="ZDJĘCIA" title="Galeria" detail="Miejsca i odcinki na trasie." />
            <div className={`photo-grid photo-count-${Math.min(trip.details.gallery.length, 3)}`}>
              {trip.details.gallery.map((photo, index) => <button key={photo} className={`photo-tile photo-${index}`} onClick={() => setLightbox(index)}><img src={photo} alt={`Inspiracja do podróży ${index + 1}`} loading="lazy" /><span><ArrowUpRight size={16} /></span></button>)}
            </div>
          </section>
          </>}
          {activeTab === "costs" && <section className="detail-section quote-section">
            <SectionHeading eyebrow="POLICZMY TO RAZEM" title="Wycena wyjazdu" detail="Zniżka obejmuje wyłącznie bilety pasażerskie na pociąg." />
            <QuoteCard trip={trip} />
          </section>}
          {activeTab === "gear" && <CrewZone trip={trip} gearOnly />}
        </div>
        <aside className="detail-aside">
          <div className="aside-sticky-card"><span className="eyebrow">PODSUMOWANIE</span><h3>{trip.origin}<br />→ {trip.destination}</h3><div className="aside-route">{trip.details.route.map((place, i) => <span key={`${place}-${i}`}><i className={i === 0 || i === trip.details.route.length - 1 ? "route-dot route-dot-blue" : "route-dot"} />{place}</span>)}</div><div className="aside-total"><span>szacunek / osoba</span><strong>{money(estimateTrip(trip, 4).perPerson)}</strong></div><button type="button" className="button button-primary button-full" onClick={() => setActiveTab("gear")}>Ekwipunek <ArrowRight size={15} /></button></div>
        </aside>
      </div>
      {lightbox !== null && <div className="lightbox" role="dialog" aria-modal="true" aria-label="Galeria zdjęć" onClick={() => setLightbox(null)}><button className="lightbox-close icon-button" onClick={() => setLightbox(null)} aria-label="Zamknij"><X /></button><button className="lightbox-arrow lightbox-prev icon-button" aria-label="Poprzednie zdjęcie" onClick={(event) => { event.stopPropagation(); setLightbox((lightbox - 1 + trip.details.gallery.length) % trip.details.gallery.length); }}><ChevronLeft /></button><img src={trip.details.gallery[lightbox]} alt={`Zdjęcie ${lightbox + 1}`} onClick={(event) => event.stopPropagation()} onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={(event) => { const endX = event.changedTouches[0]?.clientX; if (touchStartX.current !== null && endX !== undefined && Math.abs(endX - touchStartX.current) > 48) setLightbox((lightbox + (endX < touchStartX.current ? 1 : -1) + trip.details.gallery.length) % trip.details.gallery.length); touchStartX.current = null; }} /><button className="lightbox-arrow lightbox-next icon-button" aria-label="Następne zdjęcie" onClick={(event) => { event.stopPropagation(); setLightbox((lightbox + 1) % trip.details.gallery.length); }}><ChevronRight /></button><span className="lightbox-count">{lightbox + 1} / {trip.details.gallery.length}</span></div>}
    </main>
  );
}

function SectionHeading({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) {
  return <div className="section-heading detail-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><p>{detail}</p></div>;
}

function KomootRouteCard({ trip }: { trip: Trip }) {
  return <article className="komoot-card">
    <div className="komoot-mark"><Bike size={21} /></div>
    <div className="komoot-copy"><span>KOMOOT · TRASA GŁÓWNA</span><strong>{trip.distanceKm} km <i /> {trip.elevationGainM.toLocaleString("pl-PL")} m przewyższenia <i /> {trip.surfaceType}</strong></div>
    {trip.komootUrl && <a className="komoot-button" href={trip.komootUrl} target="_blank" rel="noreferrer">Otwórz trasę w Komoot <ArrowUpRight size={15} /></a>}
  </article>;
}

function TrainPasses({ legs }: { legs: TrainLeg[] }) {
  const labels = { outbound: "WYJAZD", return: "POWRÓT", transfer: "PRZESIADKA" };
  if (!legs.length) return <p className="empty-inline">Odcinki kolejowe nie zostały jeszcze dodane.</p>;
  return <div className="train-pass-list">{legs.map((leg) => <article className="train-pass" key={leg.id}>
    {(() => {
      const provider = detectTrainProvider(leg.ticketUrl ?? leg.koleoUrl ?? "", leg.carrier);
      return <>
        <div className="train-pass-head"><span>{labels[leg.kind]}</span><span>{provider.label}</span></div>
    <div className="train-pass-route"><div><small>ODJAZD · {leg.departureTime}</small><strong>{leg.fromStation}</strong></div><div className="train-pass-line"><TrainFront size={17} /><span /></div><div><small>PRZYJAZD · {leg.arrivalTime}</small><strong>{leg.toStation}</strong></div></div>
    <div className="train-pass-foot"><span>Bilet {money(leg.regularTicketPrice)} <i /> Rower {money(leg.bikeTicketPrice)}</span>{provider.href && <a href={provider.href} target="_blank" rel="noreferrer">{provider.actionLabel} <ExternalLink size={12} /></a>}</div>
    {leg.notes && <p>{leg.notes}</p>}
      </>;
    })()}
  </article>)}</div>;
}

function discountRate(discount: RailDiscount, customPercent: number) {
  if (discount === "szkolna") return 37;
  if (discount === "studencka") return 51;
  if (discount === "custom") return Math.min(100, Math.max(0, customPercent));
  return 0;
}

function QuoteCard({ trip }: { trip: Trip }) {
  const [crew, setCrew] = useState(4);
  const [discount, setDiscount] = useState<RailDiscount>("normalny");
  const [customDiscount, setCustomDiscount] = useState(0);
  const [currency, setCurrency] = useState<"PLN" | "EUR">("PLN");
  const [copied, setCopied] = useState(false);
  const percent = discountRate(discount, customDiscount);
  const calculated = useMemo(() => estimateTrip(trip, crew, percent), [trip, crew, percent]);
  const conversion = currency === "EUR" ? 0.23 : 1;
  const value = (amount: number) => money(amount * conversion, currency);
  const copyQuote = async () => {
    const text = `WYCENA: ${trip.title}\n${crew} osób · ${trip.days} dni · ${trip.distanceKm.toLocaleString("pl-PL")} km\nPociąg przed zniżką: ${value(calculated.originalTrain)}\nPociąg po zniżce ${percent}%: ${value(calculated.discountedTrain)}\nPozostałe koszty bez zniżki: ${value(calculated.total - calculated.discountedTrain - calculated.buffer)}\nRezerwa ${trip.quote.bufferPercent}%: ${value(calculated.buffer)}\nRazem: ${value(calculated.total)}\nNa osobę: ${value(calculated.perPerson)}`;
    try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { setCopied(false); }
  };
  const rows = [
    { title: `Bilety kolejowe: ${value(calculated.originalTrain)} → ${value(calculated.discountedTrain)}`, note: `Cena po zniżce ${percent}%`, amount: calculated.discountedTrain, icon: "↗" },
    { title: "Przewóz roweru", note: "Bez zniżki", amount: calculated.bikeTickets, icon: "🚲" },
    { title: "Dojazd", note: "Lokalny transport i przejazdy na trasie", amount: calculated.fuel, icon: "↗" },
    { title: "Noclegi", note: `${Math.max(trip.days - 1, 1)} nocy · camping i nocleg tranzytowy`, amount: calculated.stays, icon: "⌂" },
    { title: "Promy i lokalny transport", note: "Bez zniżki", amount: calculated.ferries, icon: "⌁" },
    { title: "Jedzenie i atrakcje", note: `${crew} osób · ${trip.days} dni`, amount: calculated.food + calculated.other, icon: "✳" },
    { title: `Zapas ${trip.quote.bufferPercent}%`, note: "Na małe niespodzianki po drodze", amount: calculated.buffer, icon: "＋" },
  ];
  return <div className="quote-card">
    <div className="quote-top"><div><span className="eyebrow">WYCENA WYJAZDU</span><div className="currency-toggle"><button className={currency === "PLN" ? "active" : ""} onClick={() => setCurrency("PLN")}>PLN</button><button className={currency === "EUR" ? "active" : ""} onClick={() => setCurrency("EUR")}>EUR</button></div></div><div className="quote-total"><span>ORIENTACYJNIE / OS.</span><strong>{value(calculated.perPerson)}<small>+</small></strong></div></div>
    <span className="rail-discount-badge">Zniżka tylko na pociąg</span>
    <div className="discount-control"><label htmlFor="rail-discount">Ulga na bilet</label><select id="rail-discount" value={discount} onChange={(event) => setDiscount(event.target.value as RailDiscount)}><option value="normalny">Normalny (0%)</option><option value="szkolna">Ulga szkolna (37%)</option><option value="studencka">Ulga studencka (51%)</option><option value="custom">Własna ulga (%)</option></select>{discount === "custom" && <input aria-label="Własna ulga procentowa" type="number" min="0" max="100" value={customDiscount} onChange={(event) => setCustomDiscount(Number(event.target.value))} />}</div>
    <div className="crew-slider"><div className="slider-title"><span><Users size={15} /> Wielkość ekipy</span><strong>{crew} {crew === 1 ? "osoba" : "osoby"}</strong></div><input aria-label="Liczba uczestników" type="range" min="2" max="8" value={crew} onChange={(event) => setCrew(Number(event.target.value))} /><div className="slider-scale"><span>2 osoby</span><span>8 osób</span></div></div>
    <div className="quote-rows">{rows.map((row) => <div className="quote-row" key={row.title}><span className="quote-icon">{row.icon}</span><span className="quote-row-name"><strong>{row.title}</strong><small>{row.note}</small></span><strong className="quote-row-amount">{value(row.amount)}</strong></div>)}</div>
    <div className="quote-grand-total"><span>Łącznie dla ekipy <small>{crew} osób</small></span><strong>{value(calculated.total)}</strong></div>
    <div className="quote-footer"><span>Szacunek w EUR przy stałym kursie 1 EUR = 4,35 PLN.</span><button className="text-button" onClick={() => void copyQuote()}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Skopiowano" : "Kopiuj wycenę"}</button></div>
  </div>;
}

function CrewZone({ trip, gearOnly = false }: { trip: Trip; gearOnly?: boolean }) {
  const [nickname, setNickname] = useState(() => localStorage.getItem("na-szlaku-nickname") ?? "");
  const [inputName, setInputName] = useState(nickname);
  const [choice, setChoice] = useState<VoteChoice | null>(null);
  const [dateChoice, setDateChoice] = useState("");
  const [comments, setComments] = useState<CrewComment[]>([]);
  const [gear, setGear] = useState<GearItem[]>(trip.gearItems ?? []);
  const [gearDraft, setGearDraft] = useState("");
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState("");
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [counts, setCounts] = useState(trip.voteCounts ?? { "jadę": 4, "może": 2, "odpada": 1 });
  const [dateCounts, setDateCounts] = useState(trip.details.dateVoteCounts ?? {});

  useEffect(() => {
    api.comments(trip.id).then(setComments).catch(() => setApiUnavailable(true));
    api.gear(trip.id).then(setGear).catch(() => setGear(trip.gearItems ?? []));
  }, [trip.id]);
  useEffect(() => {
    if (!nickname) return;
    let active = true;
    api.memberVotes(trip.id, nickname).then((votes) => {
      if (!active) return;
      setChoice(votes.choice);
      setDateChoice(votes.dateOption ?? "");
    }).catch((error: Error) => {
      if (active) setMessage(error.message);
    });
    return () => { active = false; };
  }, [trip.id, nickname]);
  useEffect(() => setCounts(trip.voteCounts ?? { "jadę": 4, "może": 2, "odpada": 1 }), [trip.voteCounts]);
  useEffect(() => setDateCounts(trip.details.dateVoteCounts ?? {}), [trip.details.dateVoteCounts]);
  const saveName = () => {
    const next = inputName.trim();
    if (!next) { setMessage("Wpisz imię lub ksywkę, żeby dołączyć do głosowania."); return; }
    setNickname(next);
    localStorage.setItem("na-szlaku-nickname", next);
    setMessage("");
  };
  const castVote = async (next: VoteChoice) => {
    if (!nickname) { setMessage("Najpierw wpisz imię lub ksywkę."); return; }
    try {
      await api.vote(trip.id, nickname, next);
      setCounts((current) => ({ ...current, ...(choice && choice !== next ? { [choice]: Math.max(0, current[choice] - 1) } : {}), [next]: current[next] + (choice === next ? 0 : 1) }));
      setChoice(next);
      setMessage("Twój głos jest zapisany — dzięki!");
    }
    catch (error) { setMessage(error instanceof Error ? error.message : "Nie udało się zapisać głosu."); }
  };
  const castDateVote = async (date: string) => {
    if (!nickname) { setMessage("Najpierw wpisz imię lub ksywkę."); return; }
    try {
      await api.voteDate(trip.id, nickname, date);
      setDateCounts((current) => ({ ...current, ...(dateChoice && dateChoice !== date ? { [dateChoice]: Math.max(0, (current[dateChoice] ?? 0) - 1) } : {}), [date]: (current[date] ?? 0) + (dateChoice === date ? 0 : 1) }));
      setDateChoice(date);
      setMessage("Zapisaliśmy Twój termin.");
    }
    catch (error) { setMessage(error instanceof Error ? error.message : "Nie udało się zapisać terminu."); }
  };
  const claimItem = async (item: GearItem) => {
    if (!nickname) { setMessage("Zapisz najpierw swoją ksywkę, żeby wziąć ekwipunek."); return; }
    try {
      const updated = await api.claimGear(item.id, nickname);
      setGear((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
      setMessage(`Dopisaliśmy Cię do: ${item.name}.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Nie udało się przypisać ekwipunku."); }
  };
  const packItem = async (item: GearItem) => {
    if (!nickname || item.claimedBy !== nickname) { setMessage("Najpierw weź ten element na siebie."); return; }
    try {
      const updated = await api.packGear(item.id, nickname, !item.isPacked);
      setGear((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
    } catch (error) { setMessage(error instanceof Error ? error.message : "Nie udało się zaktualizować ekwipunku."); }
  };
  const addGearItem = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = gearDraft.trim();
    if (!name) return;
    try {
      const created = await api.addGear(trip.id, name);
      setGear((current) => current.some((item) => item.id === created.id) ? current.map((item) => item.id === created.id ? created : item) : [...current, created]);
      setGearDraft("");
      setMessage("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Nie udało się dodać elementu ekwipunku."); }
  };
  const postComment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!nickname) { setMessage("Najpierw wpisz imię lub ksywkę."); return; }
    if (!draft.trim()) return;
    try {
      const created = await api.addComment(trip.id, nickname, draft.trim());
      setComments((current) => [...current, created]);
      setDraft("");
      setMessage("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Nie udało się dodać komentarza."); }
  };

  if (gearOnly) return <section className="detail-section crew-zone" id="ekipa">
    <div className="crew-zone-heading"><div><span className="eyebrow">WSPÓLNA LISTA</span><h2>Ekwipunek<span className="brand-period">.</span></h2><p>Przypisz sobie rzeczy i oznacz je jako spakowane.</p></div></div>
    <div className="nickname-row"><label htmlFor="nickname">Twoje imię lub ksywka</label><div><input id="nickname" value={inputName} onChange={(event) => setInputName(event.target.value)} placeholder="np. Oskar" maxLength={40} /><button className="button button-dark" onClick={saveName}>{nickname ? "Zapisano" : "Dołącz"} <ArrowRight size={14} /></button></div></div>
    <div className="gear-list">
      <div className="comments-head"><div><span className="eyebrow">WSPÓLNY EKWIPUNEK</span><h3>Co zabieramy?</h3></div><span className="comment-count">{gear.filter((item) => item.isPacked).length}/{gear.length} spakowane</span></div>
      <div className="gear-progress"><span style={{ width: `${gear.length ? gear.filter((item) => item.isPacked).length / gear.length * 100 : 0}%` }} /></div>
      <form className="gear-add-form" onSubmit={(event) => void addGearItem(event)}><input aria-label="Dodaj rzecz do listy" value={gearDraft} onChange={(event) => setGearDraft(event.target.value)} placeholder="Dodaj rzecz do listy..." maxLength={120} /><button type="submit" className="text-button" disabled={!gearDraft.trim()}><Plus size={14} /> Dodaj</button></form>
      {gear.length === 0 ? <p className="empty-inline">Lista jest pusta — dodaj pierwszy wspólny element.</p> : gear.map((item) => <div className={`gear-item ${item.isPacked ? "is-packed" : ""}`} key={item.id}>
        <span className="gear-check">{item.isPacked ? <Check size={15} /> : <Bike size={15} />}</span>
        <strong>{item.name}</strong>
        {item.claimedBy ? <span className="gear-claim">{item.claimedBy}</span> : <button className="gear-action" onClick={() => void claimItem(item)}>Biorę to</button>}
        {item.claimedBy === nickname && <button className="gear-pack-button" onClick={() => void packItem(item)}>{item.isPacked ? "Spakowane" : "Oznacz jako spakowane"}</button>}
      </div>)}
    </div>
    {message && <p className="form-message" role="status">{message}</p>}
  </section>;

  return <section className="detail-section crew-zone" id="ekipa">
    <div className="crew-zone-heading"><div><span className="eyebrow">NASZA MAŁA STREFA</span><h2>Strefa ekipy<span className="brand-period">.</span></h2><p>Bez kont i haseł. Wystarczy ksywka — resztę ogarniemy razem.</p></div><div className="crew-avatar-stack"><i>O</i><i>M</i><i>K</i><i>+4</i></div></div>
    {apiUnavailable && <div className="inline-notice">Głosy i komentarze pojawią się, gdy połączysz aplikację z bazą D1.</div>}
    <div className="nickname-row"><label htmlFor="nickname">Twoje imię lub ksywka</label><div><input id="nickname" value={inputName} onChange={(event) => setInputName(event.target.value)} placeholder="np. Oskar" maxLength={40} /><button className="button button-dark" onClick={saveName}>{nickname ? "Zapisano" : "Dołącz"} <ArrowRight size={14} /></button></div></div>
    <div className="crew-grid">
      <div className="crew-poll"><div className="poll-title"><span className="eyebrow">GŁOS EKIPY</span><strong>Kto jedzie?</strong></div><div className="vote-options">
        {([{ value: "jadę", emoji: "🔥", label: "Jadę" }, { value: "może", emoji: "🤔", label: "Może" }, { value: "odpada", emoji: "❌", label: "Odpada" }] as const).map((vote) => <button key={vote.value} className={`vote-option ${choice === vote.value ? "vote-active" : ""}`} onClick={() => void castVote(vote.value)}><span>{vote.emoji}</span><strong>{vote.label}</strong><small>{counts[vote.value] ?? 0} głosów</small></button>)}
      </div>
      <div className="poll-progress"><span style={{ width: `${Math.max(counts["jadę"] / Math.max(Object.values(counts).reduce((a, b) => a + b, 0), 1) * 100, 8)}%` }} /></div><p className="poll-footnote">{counts["jadę"] ?? 0} osób już jest na tak</p></div>
      <div className="date-poll"><div className="poll-title"><span className="eyebrow">ZAKREŚL W KALENDARZU</span><strong>Kiedy pasuje?</strong></div>{trip.details.dates.map((date) => <button className={`date-option ${dateChoice === date ? "date-active" : ""}`} key={date} onClick={() => void castDateVote(date)}><CalendarDays size={15} /><span>{date}</span><small>{dateCounts[date] ?? 0} głosów</small><span className="date-check">{dateChoice === date ? <Check size={14} /> : ""}</span></button>)}<p className="poll-footnote">Wskaż termin, który najbardziej Ci pasuje.</p></div>
    </div>
    <div className="gear-list">
      <div className="comments-head"><div><span className="eyebrow">WSPÓLNY EKWIPUNEK</span><h3>Co zabieramy?</h3></div><span className="comment-count">{gear.filter((item) => item.isPacked).length}/{gear.length} spakowane</span></div>
      <form className="gear-add-form" onSubmit={(event) => void addGearItem(event)}><input aria-label="Dodaj rzecz do listy" value={gearDraft} onChange={(event) => setGearDraft(event.target.value)} placeholder="Dodaj rzecz do listy..." maxLength={120} /><button type="submit" className="text-button" disabled={!gearDraft.trim()}><Plus size={14} /> Dodaj</button></form>
      {gear.length === 0 ? <p className="empty-inline">Lista jest pusta — dodaj pierwszy wspólny element.</p> : gear.map((item) => <div className={`gear-item ${item.isPacked ? "is-packed" : ""}`} key={item.id}>
        <span className="gear-check">{item.isPacked ? <Check size={15} /> : <Bike size={15} />}</span>
        <strong>{item.name}</strong>
        {item.claimedBy ? <span className="gear-claim">{item.claimedBy}</span> : <button className="gear-action" onClick={() => void claimItem(item)}>Biorę to</button>}
        {item.claimedBy === nickname && <button className="gear-pack-button" onClick={() => void packItem(item)}>{item.isPacked ? "Spakowane" : "Oznacz jako spakowane"}</button>}
      </div>)}
    </div>
    {message && <p className="form-message" role="status">{message}</p>}
    <div className="comments-area"><div className="comments-head"><div><span className="eyebrow">POMYSŁY I PODPOWIEDZI</span><h3>Co dopisujemy do planu?</h3></div><span className="comment-count">{comments.length} notatek</span></div><form onSubmit={(event) => void postComment(event)} className="comment-form"><input aria-label="Dodaj sugestię" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Znalazłem świetny camping nad jeziorem…" maxLength={1200} /><button type="submit" className="icon-button" aria-label="Wyślij sugestię"><ArrowRight size={17} /></button></form>{comments.length > 0 && <div className="comment-list">{comments.map((comment) => <article className="comment-item" key={comment.id}><span className="comment-avatar">{comment.nickname.slice(0, 1).toUpperCase()}</span><div><strong>{comment.nickname}</strong><small>{new Date(comment.createdAt).toLocaleDateString("pl-PL")}</small><p>{comment.body}</p></div></article>)}</div>}</div>
  </section>;
}

function formatDates(trip: Trip) {
  if (!trip.startDate || !trip.endDate) return "Termin do ustalenia";
  const start = new Date(`${trip.startDate}T12:00:00`);
  const end = new Date(`${trip.endDate}T12:00:00`);
  return `${start.toLocaleDateString("pl-PL", { day: "numeric", month: "short" })} — ${end.toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" })}`;
}

function NotFound() {
  const navigate = useNavigate();
  return <main className="page-wrap not-found"><div className="not-found-icon"><Compass size={32} /></div><span className="eyebrow">404 · BRAK STRONY</span><h1>Nie znaleziono<br />tej strony.</h1><button className="button button-primary" onClick={() => navigate("/")}>Wróć do wypraw <ArrowRight size={15} /></button></main>;
}

export default App;
