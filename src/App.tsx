import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, BadgeCheck, Bike, CalendarDays, Check,
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Compass, Copy,
  ExternalLink, Fuel, Lightbulb, LockKeyhole, MapPin, Moon, Plus, Share2, Ship, Sparkles,
  Sun, Tent, ThumbsDown, ThumbsUp, TrainFront, Utensils, Users, X,
} from "lucide-react";
import { api, appPath } from "./api";
import { seedTrip, seedTrips } from "./seed";
import type { CrewComment, GearItem, RailDiscount, TrainLeg, Trip, TripStatus, VoteChoice } from "./types";
import { detectTrainProvider } from "./trainProvider";
import { MapView } from "./MapView";
import { discountPercentFor, estimateTrip } from "./costs";
import Admin from "./Admin";

const filters = [
  { label: "Wszystkie", value: "all" },
  { label: "Pomysł", value: "pomysl" },
  { label: "W planowaniu", value: "planowanie" },
  { label: "Zaklepane", value: "zaklepane" },
];

const statusNames: Record<TripStatus, string> = { pomysl: "Pomysł", planowanie: "W planowaniu", zaklepane: "Zaklepane" };
const statusIcons = { pomysl: Lightbulb, planowanie: CalendarDays, zaklepane: BadgeCheck };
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
        {previewMode && <div className="preview-notice" role="status"><span>Podgląd lokalny</span> API niedostępne — pokazujemy zapisany plan. {loadError}</div>}
        {!previewMode && loadError && <div className="inline-notice" role="status">{loadError}</div>}
        {shownTrips.length === 0 ? <div className="empty-state"><Compass size={26} /><h3>Brak wyjazdów</h3><p>W tej kategorii nie ma jeszcze planów.</p></div> : <div className="editorial-grid">{shownTrips.map((trip) => <TripCard key={trip.id} trip={trip} copied={copied === trip.id} onShare={() => void share(trip)} />)}</div>}
      </section>
    </main>
  );
}

function TripCard({ trip, copied, onShare }: { trip: Trip; copied: boolean; onShare: () => void }) {
  const estimateValue = estimateTrip(trip, 4).perPerson;
  const StatusIcon = statusIcons[trip.status];
  return (
    <article className="editorial-card">
      <Link to={`/wycieczka/${trip.slug}`} className="trip-cover">
        <img src={trip.coverUrl} alt={trip.title} loading="lazy" />
        <span className={`trip-status status-${trip.status}`}><StatusIcon size={13} />{statusNames[trip.status]}</span>
      </Link>
      <div className="editorial-card-body">
        <div className="trip-card-heading">
          <div className="trip-route-title"><span>{trip.origin || trip.details.route[0]}</span><ArrowRight size={17} /><span>{trip.destination || trip.details.route.at(-1)}</span></div>
          <span className="trip-date">{trip.startDate ? new Date(`${trip.startDate}T12:00:00`).toLocaleDateString("pl-PL", { day: "numeric", month: "short" }) : "Termin do ustalenia"}</span>
        </div>
        <Link to={`/wycieczka/${trip.slug}`} className="trip-title-link"><h2>{trip.title}</h2></Link>
        <p className="trip-summary">{trip.summary}</p>
        <div className="trip-telemetry">
          <div><span>Dystans</span><strong>{trip.distanceKm.toLocaleString("pl-PL")} <small>km</small></strong></div>
          <div><span>Przewyższenie</span><strong>{trip.elevationGainM.toLocaleString("pl-PL")} <small>m</small></strong></div>
          <div><span>Czas</span><strong>{trip.days} <small>dni</small></strong></div>
          <div><span>Szacunkowo / os.</span><strong>~{money(estimateValue)}</strong></div>
        </div>
        <div className="trip-action-row">
          <span className="surface-label">{trip.surfaceType} · {trip.voteCounts?.jadę ?? 0} jadą</span>
          <div className="trip-card-actions">
            <button className="share-button" onClick={onShare} aria-label="Udostępnij propozycję">{copied ? <Check size={15} /> : <Share2 size={15} />}<span>{copied ? "Skopiowano" : "Udostępnij"}</span></button>
            <Link to={`/wycieczka/${trip.slug}`} className="button button-primary trip-open-button">Otwórz <ArrowRight size={14} /></Link>
          </div>
        </div>
      </div>
    </article>
  );
}

function TripPage() {
  const { slug = "" } = useParams();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [pageError, setPageError] = useState("");
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [summaryCopied, setSummaryCopied] = useState(false);
  const [summaryCopyError, setSummaryCopyError] = useState("");
  const [activeTab, setActiveTab] = useState<"plan" | "trains" | "costs" | "crew">("plan");
  const touchStartX = useRef<number | null>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    setTrip(slug === seedTrip.slug ? seedTrip : null);
    setPageError("");
    setPreviewMode(false);
    api.trip(slug).then((nextTrip) => {
      if (active) setTrip(nextTrip);
    }).catch((error: Error) => {
      if (!active) return;
      if (slug === seedTrip.slug) setPreviewMode(true);
      else setPageError(error.message);
    });
    return () => { active = false; };
  }, [slug]);

  useEffect(() => {
    if (lightbox === null) return;
    const previousFocus = document.activeElement;
    lightboxCloseRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightbox(null);
      if (event.key === "ArrowRight") setLightbox((value) => value === null ? null : (value + 1) % (trip?.details.gallery.length ?? 1));
      if (event.key === "ArrowLeft") setLightbox((value) => value === null ? null : (value - 1 + (trip?.details.gallery.length ?? 1)) % (trip?.details.gallery.length ?? 1));
      if (event.key === "Tab") {
        const buttons = Array.from(lightboxRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
        const first = buttons[0];
        const last = buttons.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (previousFocus instanceof HTMLElement && document.contains(previousFocus)) previousFocus.focus();
    };
  }, [lightbox, trip]);

  if (!trip) return <main className="page-wrap loading-page">{pageError ? <><h1>Nie znaleźliśmy tej podróży.</h1><p>{pageError}</p><Link className="text-link" to="/">Wróć do wyjazdów <ArrowRight size={15} /></Link></> : <div className="loading-mark"><Compass size={28} /><span>Układamy mapę...</span></div>}</main>;

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(`${trip.title}\n${trip.origin} → ${trip.destination}\n${trip.summary}\n${trip.distanceKm.toLocaleString("pl-PL")} km · ${trip.elevationGainM.toLocaleString("pl-PL")} m przewyższenia · ${trip.days} dni`);
      setSummaryCopied(true);
      setSummaryCopyError("");
      window.setTimeout(() => setSummaryCopied(false), 1800);
    } catch {
      setSummaryCopyError("Nie udało się skopiować podsumowania. Sprawdź uprawnienia przeglądarki.");
    }
  };

  const TripStatusIcon = statusIcons[trip.status];

  return (
    <main>
      <section className="detail-header page-wrap">
        <nav className="breadcrumbs" aria-label="Ścieżka nawigacji"><Link to="/">Wyprawy</Link><ChevronRight size={14} /><span>{trip.title}</span></nav>
        <div className="detail-intro">
          <div className="detail-intro-copy">
            <span className={`detail-status status-${trip.status}`}><TripStatusIcon size={14} />{statusNames[trip.status]}</span>
            <h1>{trip.origin} <span>→</span> {trip.destination}</h1>
            <p>{trip.summary}</p>
            <button className="summary-copy-button" type="button" onClick={() => void copySummary()}>{summaryCopied ? <Check size={14} /> : <Copy size={14} />}{summaryCopied ? "Skopiowano podsumowanie" : "Kopiuj podsumowanie"}</button>
            {summaryCopyError && <p className="summary-copy-error" role="status">{summaryCopyError}</p>}
          </div>
          <img className="detail-cover-thumb" src={trip.coverUrl} alt={trip.title} />
        </div>
        <div className="detail-metrics">
          <div className="metric-tile"><CalendarDays size={17} /><span><small>TERMIN</small><strong>{formatDates(trip)}</strong></span></div>
          <div className="metric-tile"><MapPin size={17} /><span><small>DYSTANS</small><strong className="tabular">{trip.distanceKm.toLocaleString("pl-PL")} km</strong></span></div>
          <div className="metric-tile"><ArrowDownRight size={17} /><span><small>PRZEWYŻSZENIE</small><strong className="tabular">{trip.elevationGainM.toLocaleString("pl-PL")} m ↑</strong></span></div>
          <div className="metric-tile"><Clock3 size={17} /><span><small>CZAS TRASY</small><strong>{trip.days} dni</strong></span></div>
          <div className="metric-tile"><TrainFront size={17} /><span><small>DOJAZD</small><strong>Pociąg + rower</strong></span></div>
        </div>
      </section>
      <nav className="detail-tabs page-wrap" aria-label="Sekcje wyprawy">
        <button aria-pressed={activeTab === "plan"} className={activeTab === "plan" ? "active" : ""} onClick={() => setActiveTab("plan")}>Plan i Mapa</button>
        <button aria-pressed={activeTab === "trains"} className={activeTab === "trains" ? "active" : ""} onClick={() => setActiveTab("trains")}>Pociągi ({trip.trainLegs.length})</button>
        <button aria-pressed={activeTab === "costs"} className={activeTab === "costs" ? "active" : ""} onClick={() => setActiveTab("costs")}>Koszty i Zniżka</button>
        <button aria-pressed={activeTab === "crew"} className={activeTab === "crew" ? "active" : ""} onClick={() => setActiveTab("crew")}>Ekipa i Ekwipunek</button>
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
              <SectionHeading eyebrow="ZDJĘCIA" title="Galeria" detail="Kliknij zdjęcie, aby powiększyć." />
              <div className={`photo-grid photo-count-${Math.min(trip.details.gallery.length, 3)}`}>
                {trip.details.gallery.map((photo, index) => <button key={photo} className={`photo-tile photo-${index}`} onClick={() => setLightbox(index)}><img src={photo} alt={`Inspiracja do podróży ${index + 1}`} loading="lazy" /><span><ArrowUpRight size={16} /></span></button>)}
              </div>
            </section>
          </>}

          {activeTab === "trains" && <section className="detail-section train-section">
            <SectionHeading eyebrow="DOJAZD Z ROWEREM" title="Pociągi i bilety" detail="Zniżka pasażera obejmuje wyłącznie bilet osobowy — przewóz roweru jest w 100% ceny." />
            <TrainPasses legs={trip.trainLegs} />
          </section>}

          {activeTab === "costs" && <section className="detail-section quote-section">
            <SectionHeading eyebrow="POLICZMY TO RAZEM" title="Wycena wyjazdu" detail="Zniżka obejmuje wyłącznie bilety pasażerskie na pociąg." />
            <QuoteCard trip={trip} />
          </section>}

          {activeTab === "crew" && <CrewZone trip={trip} />}
        </div>

        <aside className="detail-aside">
          <div className="aside-sticky-card">
            <span className="eyebrow">PODSUMOWANIE</span>
            <h3>{trip.origin}<br />→ {trip.destination}</h3>
            <div className="aside-route">{trip.details.route.map((place, i) => <span key={`${place}-${i}`}><i className={i === 0 || i === trip.details.route.length - 1 ? "route-dot route-dot-blue" : "route-dot"} />{place}</span>)}</div>
            <div className="aside-total"><span>szacunek (100% bez zniżek) / os.</span><strong>{money(estimateTrip(trip, 4, 0).perPerson)}</strong></div>
            <button type="button" className="button button-primary button-full" onClick={() => setActiveTab("costs")}>Przelicz ze zniżką PKP <ArrowRight size={15} /></button>
          </div>
        </aside>
      </div>
      {lightbox !== null && <div ref={lightboxRef} className="lightbox" role="dialog" aria-modal="true" aria-label="Galeria zdjęć" onClick={() => setLightbox(null)}><button ref={lightboxCloseRef} className="lightbox-close icon-button" onClick={() => setLightbox(null)} aria-label="Zamknij"><X /></button><button className="lightbox-arrow lightbox-prev icon-button" aria-label="Poprzednie zdjęcie" onClick={(event) => { event.stopPropagation(); setLightbox((lightbox - 1 + trip.details.gallery.length) % trip.details.gallery.length); }}><ChevronLeft /></button><img src={trip.details.gallery[lightbox]} alt={`Zdjęcie ${lightbox + 1}`} onClick={(event) => event.stopPropagation()} onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={(event) => { const endX = event.changedTouches[0]?.clientX; if (touchStartX.current !== null && endX !== undefined && Math.abs(endX - touchStartX.current) > 48) setLightbox((lightbox + (endX < touchStartX.current ? 1 : -1) + trip.details.gallery.length) % trip.details.gallery.length); touchStartX.current = null; }} /><button className="lightbox-arrow lightbox-next icon-button" aria-label="Następne zdjęcie" onClick={(event) => { event.stopPropagation(); setLightbox((lightbox + 1) % trip.details.gallery.length); }}><ChevronRight /></button><span className="lightbox-count">{lightbox + 1} / {trip.details.gallery.length}</span></div>}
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
        <div className="train-pass-foot"><span>Bilet pasażera {money(leg.regularTicketPrice)} (podlega zniżce) <i /> Rower {money(leg.bikeTicketPrice)} (bez zniżki)</span>{provider.href && <a href={provider.href} target="_blank" rel="noreferrer">{provider.actionLabel} <ExternalLink size={12} /></a>}</div>
        {leg.notes && <p>{leg.notes}</p>}
      </>;
    })()}
  </article>)}</div>;
}

function QuoteCard({ trip }: { trip: Trip }) {
  const [crew, setCrew] = useState(4);
  const [discount, setDiscount] = useState<RailDiscount>("szkolna");
  const [customDiscount, setCustomDiscount] = useState(0);
  const [currency, setCurrency] = useState<"PLN" | "EUR">("PLN");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");

  const percent = discountPercentFor(discount, customDiscount);
  const calculated = useMemo(() => estimateTrip(trip, crew, percent), [trip, crew, percent]);
  const conversion = currency === "EUR" ? 0.23 : 1;
  const value = (amount: number) => money(amount * conversion, currency);

  const copyQuote = async () => {
    const text = `WYCENA: ${trip.title}\n${crew} osób · ${trip.days} dni · ${trip.distanceKm.toLocaleString("pl-PL")} km\nBilety kolejowe przed zniżką: ${value(calculated.originalTrain)}\nBilety kolejowe po zniżce -${percent}%: ${value(calculated.discountedTrain)}\nPozostałe koszty (100% ceny): ${value(calculated.total - calculated.discountedTrain - calculated.buffer)}\nRezerwa ${trip.quote.bufferPercent}%: ${value(calculated.buffer)}\nRazem: ${value(calculated.total)}\nNa osobę: ${value(calculated.perPerson)}`;
    try { await navigator.clipboard.writeText(text); setCopied(true); setCopyError(""); window.setTimeout(() => setCopied(false), 1800); }
    catch { setCopied(false); setCopyError("Nie udało się skopiować wyceny. Sprawdź uprawnienia przeglądarki."); }
  };

  const rows = [
    {
      title: percent > 0
        ? `Bilety kolejowe (pasażerowie): ${value(calculated.originalTrain)} → ${value(calculated.discountedTrain)}`
        : "Bilety kolejowe (pasażerowie)",
      note: percent > 0 ? `Zastosowano zniżkę -${percent}% tylko na pociąg (oszczędzasz ${value(calculated.trainSavings)})` : "Cena 100% bez ulgi",
      amount: calculated.discountedTrain,
      icon: <TrainFront size={16} />,
    },
    { title: "Przewóz roweru w pociągu", note: "100% ceny — ulga nie obejmuje roweru", amount: calculated.bikeTickets, icon: <Bike size={16} /> },
    ...(calculated.fuel > 0 ? [{ title: "Dojazd samochodem", note: "100% ceny — bez zniżki", amount: calculated.fuel, icon: <Fuel size={16} /> }] : []),
    { title: "Noclegi", note: `${Math.max(trip.days - 1, 1)} nocy · 100% ceny (bez zniżki)`, amount: calculated.stays, icon: <Tent size={16} /> },
    { title: "Promy i lokalny transport", note: "100% ceny — bez zniżki", amount: calculated.ferries, icon: <Ship size={16} /> },
    { title: "Jedzenie i atrakcje", note: `${crew} osób · ${trip.days} dni · 100% ceny`, amount: calculated.food + calculated.other, icon: <Utensils size={16} /> },
    { title: `Zapas ${trip.quote.bufferPercent}%`, note: "Na niespodzianki po drodze", amount: calculated.buffer, icon: <Sparkles size={16} /> },
  ];

  return <div className="quote-card">
    <div className="quote-top">
      <div>
        <span className="eyebrow">WYCENA WYJAZDU</span>
        <div className="currency-toggle">
          <button className={currency === "PLN" ? "active" : ""} onClick={() => setCurrency("PLN")}>PLN</button>
          <button className={currency === "EUR" ? "active" : ""} onClick={() => setCurrency("EUR")}>EUR</button>
        </div>
      </div>
      <div className="quote-total"><span>ORIENTACYJNIE / OS.</span><strong>{value(calculated.perPerson)}</strong></div>
    </div>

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
          className={`pill-btn ${discount === opt.id ? "active" : ""}`}
          onClick={() => setDiscount(opt.id)}
        >
          {opt.label}
        </button>
      ))}
    </div>
    {discount === "custom" && (
      <div className="discount-control discount-custom-control">
        <label htmlFor="rail-discount">Własna ulga na bilet kolejowy (%)</label>
        <input id="rail-discount" aria-label="Własna ulga procentowa" type="number" min="0" max="100" value={customDiscount} onChange={(event) => setCustomDiscount(Number(event.target.value))} />
      </div>
    )}

    <div className="crew-slider"><div className="slider-title"><span><Users size={15} /> Wielkość ekipy</span><strong>{crew} {crew === 1 ? "osoba" : "osoby"}</strong></div><input aria-label="Liczba uczestników" type="range" min="2" max="8" value={crew} onChange={(event) => setCrew(Number(event.target.value))} /><div className="slider-scale"><span>2 osoby</span><span>8 osób</span></div></div>
    <div className="quote-rows">{rows.map((row) => <div className="quote-row" key={row.title}><span className="quote-icon">{row.icon}</span><span className="quote-row-name"><strong>{row.title}</strong><small>{row.note}</small></span><strong className="quote-row-amount">{value(row.amount)}</strong></div>)}</div>
    <div className="quote-grand-total"><span>Łącznie dla ekipy <small>{crew} osób</small></span><strong>{value(calculated.total)}</strong></div>
    <div className="quote-footer"><span>Szacunek w EUR przy stałym kursie 1 EUR = 4,35 PLN.</span><button className="text-button" onClick={() => void copyQuote()}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Skopiowano" : "Kopiuj wycenę"}</button></div>
    {copyError && <p className="copy-error" role="status">{copyError}</p>}
  </div>;
}

function CrewZone({ trip }: { trip: Trip }) {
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
  const [counts, setCounts] = useState(trip.voteCounts ?? { "jadę": 0, "może": 0, "odpada": 0 });
  const [dateCounts, setDateCounts] = useState(trip.details.dateVoteCounts ?? {});
  const [pendingActions, setPendingActions] = useState<Set<string>>(new Set());
  const tripIdRef = useRef(trip.id);
  const pendingRef = useRef(new Set<string>());

  useLayoutEffect(() => {
    tripIdRef.current = trip.id;
  }, [trip.id]);

  useEffect(() => {
    let active = true;
    tripIdRef.current = trip.id;
    pendingRef.current = new Set();
    setPendingActions(new Set());
    setChoice(null);
    setDateChoice("");
    setComments([]);
    setGear(trip.gearItems ?? []);
    setApiUnavailable(false);
    setMessage("");
    setCounts(trip.voteCounts ?? { "jadę": 0, "może": 0, "odpada": 0 });
    setDateCounts(trip.details.dateVoteCounts ?? {});
    api.comments(trip.id).then((result) => {
      if (active) setComments(result);
    }).catch(() => {
      if (active) setApiUnavailable(true);
    });
    api.gear(trip.id).then((result) => {
      if (active) setGear(result);
    }).catch(() => {
      if (active) {
        setGear(trip.gearItems ?? []);
        setApiUnavailable(true);
      }
    });
    return () => { active = false; };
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

  const beginAction = (key: string) => {
    if (pendingRef.current.has(key)) return false;
    const next = new Set(pendingRef.current);
    next.add(key);
    pendingRef.current = next;
    setPendingActions(next);
    return true;
  };
  const endAction = (key: string) => {
    const next = new Set(pendingRef.current);
    next.delete(key);
    pendingRef.current = next;
    setPendingActions(next);
  };

  const saveName = () => {
    const next = inputName.trim();
    if (!next) { setMessage("Wpisz imię lub ksywkę, żeby dołączyć."); return; }
    setNickname(next);
    localStorage.setItem("na-szlaku-nickname", next);
    setMessage("");
  };
  const castVote = async (next: VoteChoice) => {
    if (!nickname) { setMessage("Najpierw wpisz imię lub ksywkę."); return; }
    const action = `vote:${trip.id}`;
    if (!beginAction(action)) return;
    try {
      await api.vote(trip.id, nickname, next);
      if (tripIdRef.current !== trip.id) return;
      setCounts((current) => ({ ...current, ...(choice && choice !== next ? { [choice]: Math.max(0, current[choice] - 1) } : {}), [next]: current[next] + (choice === next ? 0 : 1) }));
      setChoice(next);
      setMessage("Twój głos jest zapisany — dzięki!");
    }
    catch (error) { if (tripIdRef.current === trip.id) setMessage(error instanceof Error ? error.message : "Nie udało się zapisać głosu."); }
    finally { endAction(action); }
  };
  const castDateVote = async (date: string) => {
    if (!nickname) { setMessage("Najpierw wpisz imię lub ksywkę."); return; }
    const action = `date:${trip.id}`;
    if (!beginAction(action)) return;
    try {
      await api.voteDate(trip.id, nickname, date);
      if (tripIdRef.current !== trip.id) return;
      setDateCounts((current) => ({ ...current, ...(dateChoice && dateChoice !== date ? { [dateChoice]: Math.max(0, (current[dateChoice] ?? 0) - 1) } : {}), [date]: (current[date] ?? 0) + (dateChoice === date ? 0 : 1) }));
      setDateChoice(date);
      setMessage("Zapisaliśmy Twój termin.");
    }
    catch (error) { if (tripIdRef.current === trip.id) setMessage(error instanceof Error ? error.message : "Nie udało się zapisać terminu."); }
    finally { endAction(action); }
  };
  const claimItem = async (item: GearItem) => {
    if (!nickname) { setMessage("Zapisz najpierw swoją ksywkę, żeby wziąć ekwipunek."); return; }
    const action = `gear:${trip.id}:${item.id}`;
    if (!beginAction(action)) return;
    try {
      const updated = await api.claimGear(item.id, nickname);
      if (tripIdRef.current !== trip.id) return;
      setGear((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
      setMessage(`Dopisaliśmy Cię do: ${item.name}.`);
    } catch (error) { if (tripIdRef.current === trip.id) setMessage(error instanceof Error ? error.message : "Nie udało się przypisać ekwipunku."); }
    finally { endAction(action); }
  };
  const packItem = async (item: GearItem) => {
    if (!nickname || item.claimedBy !== nickname) { setMessage("Najpierw weź ten element na siebie."); return; }
    const action = `gear:${trip.id}:${item.id}`;
    if (!beginAction(action)) return;
    try {
      const updated = await api.packGear(item.id, nickname, !item.isPacked);
      if (tripIdRef.current !== trip.id) return;
      setGear((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
    } catch (error) { if (tripIdRef.current === trip.id) setMessage(error instanceof Error ? error.message : "Nie udało się zaktualizować ekwipunku."); }
    finally { endAction(action); }
  };
  const addGearItem = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = gearDraft.trim();
    if (!name) return;
    try {
      const created = await api.addGear(trip.id, name);
      if (tripIdRef.current !== trip.id) return;
      setGear((current) => current.some((item) => item.id === created.id) ? current.map((item) => item.id === created.id ? created : item) : [...current, created]);
      setGearDraft("");
      setMessage("");
    } catch (error) { if (tripIdRef.current === trip.id) setMessage(error instanceof Error ? error.message : "Nie udało się dodać elementu ekwipunku."); }
  };
  const postComment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!nickname) { setMessage("Najpierw wpisz imię lub ksywkę."); return; }
    if (!draft.trim()) return;
    try {
      const created = await api.addComment(trip.id, nickname, draft.trim());
      if (tripIdRef.current !== trip.id) return;
      setComments((current) => [...current, created]);
      setDraft("");
      setMessage("");
    } catch (error) { if (tripIdRef.current === trip.id) setMessage(error instanceof Error ? error.message : "Nie udało się dodać komentarza."); }
  };

  return <section className="detail-section crew-zone" id="ekipa">
    <div className="crew-zone-heading"><div><span className="eyebrow">NASZA STREFA</span><h2>Ekipa i ekwipunek<span className="brand-period">.</span></h2><p>Bez zakładania kont — wpisz ksywkę, zagłosuj i podzielcie się sprzętem.</p></div></div>
    {apiUnavailable && <div className="inline-notice">Głosy i komentarze pojawią się po połączeniu z bazą D1.</div>}
    <div className="nickname-row"><label htmlFor="nickname">Twoje imię lub ksywka</label><div><input id="nickname" value={inputName} onChange={(event) => setInputName(event.target.value)} placeholder="np. Oskar" maxLength={40} /><button className="button button-dark" onClick={saveName}>{nickname ? "Zapisano" : "Dołącz"} <ArrowRight size={14} /></button></div></div>
    <div className="crew-grid">
      <div className="crew-poll"><div className="poll-title"><span className="eyebrow">GŁOS EKIPY</span><strong>Kto jedzie?</strong></div><div className="vote-options">
        {([{ value: "jadę", Icon: ThumbsUp, label: "Jadę" }, { value: "może", Icon: CircleHelp, label: "Może" }, { value: "odpada", Icon: ThumbsDown, label: "Odpada" }] as const).map(({ value, Icon, label }) => <button key={value} aria-pressed={choice === value} className={`vote-option ${choice === value ? "vote-active" : ""}`} disabled={pendingActions.has(`vote:${trip.id}`)} onClick={() => void castVote(value)}><Icon size={17} /><strong>{label}</strong><small>{counts[value] ?? 0} głosów</small></button>)}
      </div>
      <div className="poll-progress"><span style={{ width: `${Math.max(counts["jadę"] / Math.max(Object.values(counts).reduce((a, b) => a + b, 0), 1) * 100, 8)}%` }} /></div><p className="poll-footnote">{counts["jadę"] ?? 0} osób już jest na tak</p></div>
      {trip.details.dates.length > 0 && <div className="date-poll"><div className="poll-title"><span className="eyebrow">ZAKREŚL W KALENDARZU</span><strong>Kiedy pasuje?</strong></div>{trip.details.dates.map((date) => <button aria-pressed={dateChoice === date} className={`date-option ${dateChoice === date ? "date-active" : ""}`} disabled={pendingActions.has(`date:${trip.id}`)} key={date} onClick={() => void castDateVote(date)}><CalendarDays size={15} /><span>{date}</span><small>{dateCounts[date] ?? 0} głosów</small><span className="date-check">{dateChoice === date ? <Check size={14} /> : ""}</span></button>)}<p className="poll-footnote">Wskaż termin, który najbardziej Ci pasuje.</p></div>}
    </div>
    <div className="gear-list">
      <div className="comments-head"><div><span className="eyebrow">WSPÓLNY EKWIPUNEK</span><h3>Co zabieramy?</h3></div><span className="comment-count">{gear.filter((item) => item.isPacked).length}/{gear.length} spakowane</span></div>
      <div className="gear-progress"><span style={{ width: `${gear.length ? gear.filter((item) => item.isPacked).length / gear.length * 100 : 0}%` }} /></div>
      <form className="gear-add-form" onSubmit={(event) => void addGearItem(event)}><input aria-label="Dodaj rzecz do listy" value={gearDraft} onChange={(event) => setGearDraft(event.target.value)} placeholder="Dodaj rzecz do listy..." maxLength={120} /><button type="submit" className="text-button" disabled={!gearDraft.trim()}><Plus size={14} /> Dodaj</button></form>
      {gear.length === 0 ? <p className="empty-inline">Lista jest pusta — dodaj pierwszy wspólny element.</p> : gear.map((item) => <div className={`gear-item ${item.isPacked ? "is-packed" : ""}`} key={item.id}>
        <span className="gear-check">{item.isPacked ? <Check size={15} /> : <Bike size={15} />}</span>
        <strong>{item.name}</strong>
        {item.claimedBy ? <span className="gear-claim">{item.claimedBy}</span> : <button className="gear-action" disabled={pendingActions.has(`gear:${trip.id}:${item.id}`)} onClick={() => void claimItem(item)}>Biorę to</button>}
        {item.claimedBy === nickname && <button className="gear-pack-button" disabled={pendingActions.has(`gear:${trip.id}:${item.id}`)} onClick={() => void packItem(item)}>{item.isPacked ? "Spakowane" : "Oznacz jako spakowane"}</button>}
      </div>)}
    </div>
    {message && <p className="form-message" role="status">{message}</p>}
    <div className="comments-area"><div className="comments-head"><div><span className="eyebrow">POMYSŁY I PODPOWIEDZI</span><h3>Notatki ekipy</h3></div><span className="comment-count">{comments.length} notatek</span></div><form onSubmit={(event) => void postComment(event)} className="comment-form"><input aria-label="Dodaj sugestię" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Znalazłem świetny kemping nad jeziorem…" maxLength={1200} /><button type="submit" className="icon-button" aria-label="Wyślij sugestię"><ArrowRight size={17} /></button></form>{comments.length > 0 && <div className="comment-list">{comments.map((comment) => <article className="comment-item" key={comment.id}><span className="comment-avatar">{comment.nickname.slice(0, 1).toUpperCase()}</span><div><strong>{comment.nickname}</strong><small>{new Date(comment.createdAt).toLocaleDateString("pl-PL")}</small><p>{comment.body}</p></div></article>)}</div>}</div>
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
