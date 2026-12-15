import type { GearItem, Trip } from "./types";

const gear: GearItem[] = [
  { id: "gear-tent", tripId: "alpy-2026", name: "Namiot 2-osobowy", category: "Nocleg", claimedBy: null, isPacked: false },
  { id: "gear-stove", tripId: "alpy-2026", name: "Kuchenka gazowa + kartusz", category: "Kuchnia", claimedBy: null, isPacked: false },
  { id: "gear-tools", tripId: "alpy-2026", name: "Multitool + spinka łańcucha", category: "Narzędzia", claimedBy: null, isPacked: false },
  { id: "gear-first-aid", tripId: "alpy-2026", name: "Apteczka", category: "Bezpieczeństwo", claimedBy: null, isPacked: false },
  { id: "gear-powerbank", tripId: "alpy-2026", name: "Powerbank 20k mAh", category: "Elektronika", claimedBy: null, isPacked: false },
];

export const seedTrip: Trip = {
  id: "alpy-2026",
  slug: "szczecin-bornholm-rowerem",
  title: "Bornholm na dwóch kołach",
  status: "planowanie",
  category: "objazdowka",
  startDate: "2027-06-17",
  endDate: "2027-06-21",
  summary: "Pociągiem nad Bałtyk, promem na wyspę i cztery dni spokojnej jazdy między klifami, portami i noclegami pod namiotem.",
  coverUrl: "https://images.unsplash.com/photo-1507035895480-2b3156c31fc8?auto=format&fit=crop&w=1800&q=85",
  origin: "Szczecin",
  destination: "Bornholm",
  distanceKm: 340,
  elevationGainM: 910,
  surfaceType: "Mix",
  komootUrl: "https://www.komoot.com/discover/Bornholm",
  trainLegs: [
    { id: "train-outbound", kind: "outbound", fromStation: "Szczecin Główny", toStation: "Kołobrzeg", departureTime: "06:42", arrivalTime: "09:24", carrier: "PKP Intercity", koleoUrl: "https://koleo.pl/", regularTicketPrice: 65, bikeTicketPrice: 14, notes: "Miejsce na rower rezerwowane osobno. Godziny przykładowe — sprawdź rozkład." },
    { id: "train-return", kind: "return", fromStation: "Kołobrzeg", toStation: "Szczecin Główny", departureTime: "18:20", arrivalTime: "21:05", carrier: "POLREGIO", koleoUrl: "https://koleo.pl/", regularTicketPrice: 52, bikeTicketPrice: 14, notes: "Zostawiamy zapas na prom i dojazd do stacji." },
  ],
  days: 4,
  transport: "Rower + pociąg",
  quote: { consumption: 0, fuelPrice: 0, stayPerNight: 58, tolls: 160, foodPerPersonDay: 42, activitiesPerPerson: 35, bufferPercent: 8 },
  gearItems: gear,
  details: {
    route: ["Szczecin", "Kołobrzeg", "Nexø", "Svaneke", "Rønne", "Kołobrzeg", "Szczecin"],
    stops: [
      { name: "Szczecin Główny", lat: 53.4212, lng: 14.5476, kind: "start", description: "Zbiórka na peronie. Rower przypięty, sakwy sprawdzone." },
      { name: "Kołobrzeg", lat: 54.1759, lng: 15.5833, kind: "stop", description: "Przesiadka na prom i ostatnie zakupy przed wyspą." },
      { name: "Nexø", lat: 55.0606, lng: 15.1306, kind: "stay", description: "Portowy początek pętli i pierwszy nocleg na wyspie." },
      { name: "Svaneke", lat: 55.1331, lng: 15.1451, kind: "stop", description: "Kolorowy port, wędzarnia i spokojny wieczór nad wodą." },
      { name: "Rønne", lat: 55.1006, lng: 14.7066, kind: "stay", description: "Ostatni nocleg przed rejsem powrotnym." },
    ],
    dates: ["17–21 czerwca 2027", "24–28 czerwca 2027", "Termin do ustalenia"],
    gallery: [
      "https://images.unsplash.com/photo-1507035895480-2b3156c31fc8?auto=format&fit=crop&w=1400&q=80",
      "https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=1400&q=80",
      "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1400&q=80",
    ],
    itinerary: [
      { day: 1, title: "Szczecin → Kołobrzeg → Nexø", distanceKm: 35, drive: "2 godz. 30 min na rowerze", description: "Pociąg do Kołobrzegu, prom na Bornholm i spokojny rozjazd do kempingu w okolicy Nexø.", komootUrl: "https://www.komoot.com/discover/Bornholm", stay: { name: "Nocleg w okolicy Nexø", url: "https://visitbornholm.com/en/accommodation/camping", price: 58, tags: ["Prąd", "Prysznice", "Blisko portu"] } },
      { day: 2, title: "Nexø → Svaneke → Gudhjem", distanceKm: 72, drive: "4 godz. 15 min na rowerze", description: "Wschodnie wybrzeże, małe porty i przerwa na wędzoną rybę w Svaneke.", komootUrl: "https://www.komoot.com/discover/Bornholm", stay: { name: "Kemping przy Gudhjem", url: "https://visitbornholm.com/en/accommodation/camping", price: 58, tags: ["Prąd", "Prysznice", "Widok na morze"] } },
      { day: 3, title: "Gudhjem → Hammershus → Allinge", distanceKm: 88, drive: "5 godz. 10 min na rowerze", description: "Najbardziej pofałdowany odcinek. Klify północnego Bornholmu i ruiny Hammershus.", komootUrl: "https://www.komoot.com/discover/Bornholm", stay: { name: "Kemping w Allinge", url: "https://visitbornholm.com/en/accommodation/camping", price: 58, tags: ["Prąd", "Prysznice", "Miejsce na rower"] } },
      { day: 4, title: "Allinge → Rønne → Kołobrzeg", distanceKm: 145, drive: "7 godz. 30 min na rowerze", description: "Południowym brzegiem do Rønne. Rejs powrotny i pociąg wieczorem — zostawiamy zapas na przesiadkę.", komootUrl: "https://www.komoot.com/discover/Bornholm", stay: { name: "Powrót do domu", url: "https://koleo.pl/", price: 0, tags: ["Prom", "Pociąg", "Sprawdź rozkład"] } },
    ],
  },
};

export const seedTrips = [seedTrip];
