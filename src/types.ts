export type TripStatus = "pomysl" | "planowanie" | "zaklepane";
export type TripCategory = "objazdowka" | "city-break";
export type VoteChoice = "jadę" | "może" | "odpada";
export type SurfaceType = "Asfalt" | "Szuter" | "Mix";
export type RailLegKind = "outbound" | "return" | "transfer";
export type RailDiscount = "normalny" | "szkolna" | "studencka" | "custom";
export type ExpenseCategory = "train" | "ferry" | "stay" | "food" | "other";

export interface ExpenseItem {
  name: string;
  category: ExpenseCategory;
  amount: number;
  perPerson: boolean;
}

export interface Quote {
  consumption: number;
  fuelPrice: number;
  stayPerNight: number;
  tolls: number;
  foodPerPersonDay: number;
  activitiesPerPerson: number;
  bufferPercent: number;
  expenses?: ExpenseItem[];
}

export interface Stop {
  name: string;
  lat: number;
  lng: number;
  kind: "start" | "stop" | "stay";
  description: string;
  url?: string;
}

export interface Stay {
  name: string;
  url: string;
  price: number;
  tags: string[];
}

export interface DayPlan {
  day: number;
  title: string;
  distanceKm: number;
  drive: string;
  description: string;
  komootUrl?: string;
  stay: Stay;
}

export interface TrainLeg {
  id: string;
  kind: RailLegKind;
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

export interface GearItem {
  id: string;
  tripId: string;
  name: string;
  category: string;
  claimedBy: string | null;
  isPacked: boolean;
}

export interface TripDetails {
  route: string[];
  stops: Stop[];
  dates: string[];
  dateVoteCounts?: Record<string, number>;
  gallery: string[];
  itinerary: DayPlan[];
}

export interface Trip {
  id: string;
  slug: string;
  title: string;
  status: TripStatus;
  category: TripCategory;
  startDate: string | null;
  endDate: string | null;
  summary: string;
  coverUrl: string;
  origin: string;
  destination: string;
  distanceKm: number;
  elevationGainM: number;
  surfaceType: SurfaceType;
  komootUrl: string;
  trainLegs: TrainLeg[];
  days: number;
  transport: string;
  quote: Quote;
  details: TripDetails;
  gearItems?: GearItem[];
  voteCounts?: Record<VoteChoice, number>;
}

export interface CrewComment {
  id: string;
  nickname: string;
  body: string;
  createdAt: string;
}
