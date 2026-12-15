import type { ExpenseCategory, ExpenseItem, RailDiscount, Trip } from "./types";

export interface CostEstimate {
  expenses: ExpenseItem[];
  originalTrain: number;
  discountedTrain: number;
  trainSavings: number;
  bikeTickets: number;
  fuel: number;
  stays: number;
  ferries: number;
  food: number;
  other: number;
  buffer: number;
  total: number;
  perPerson: number;
}

export function discountPercentFor(discount: RailDiscount, customPercent = 0): number {
  if (discount === "szkolna") return 37;
  if (discount === "studencka") return 51;
  if (discount === "custom") return Number.isFinite(customPercent) ? Math.min(100, Math.max(0, customPercent)) : 0;
  return 0;
}

export function tripExpenses(trip: Trip): ExpenseItem[] {
  const fuelAmount = trip.quote.consumption > 0 && trip.quote.fuelPrice > 0
    ? trip.distanceKm * trip.quote.consumption / 100 * trip.quote.fuelPrice
    : 0;
  return [
    ...trip.trainLegs.flatMap((leg) => [
      { name: "Bilet pasażerski", category: "train" as const, amount: leg.regularTicketPrice, perPerson: true },
      { name: "Przewóz roweru", category: "other" as const, amount: leg.bikeTicketPrice, perPerson: true },
    ]),
    ...(fuelAmount > 0 ? [{ name: "Dojazd", category: "other" as const, amount: fuelAmount, perPerson: false }] : []),
    { name: "Noclegi", category: "stay", amount: trip.quote.stayPerNight * Math.max(trip.days - 1, 1), perPerson: false },
    { name: "Promy i lokalny transport", category: "ferry", amount: trip.quote.tolls, perPerson: false },
    { name: "Jedzenie", category: "food", amount: trip.quote.foodPerPersonDay * trip.days, perPerson: true },
    { name: "Atrakcje", category: "other", amount: trip.quote.activitiesPerPerson, perPerson: true },
  ];
}

export function estimateTrip(trip: Trip, crew: number, discountPercent = 0): CostEstimate {
  const expenses = tripExpenses(trip);
  const amountFor = (category: ExpenseCategory) => expenses
    .filter((expense) => expense.category === category)
    .reduce((sum, expense) => sum + expense.amount * (expense.perPerson ? crew : 1), 0);

  const clampedDiscount = Number.isFinite(discountPercent) ? Math.min(100, Math.max(0, discountPercent)) : 0;
  const originalTrain = amountFor("train");
  const discountedTrain = originalTrain * (1 - clampedDiscount / 100);
  const trainSavings = originalTrain - discountedTrain;

  const bikeTickets = expenses
    .filter((expense) => expense.name === "Przewóz roweru")
    .reduce((sum, expense) => sum + expense.amount * crew, 0);
  const fuel = expenses.find((expense) => expense.name === "Dojazd")?.amount ?? 0;
  const stays = amountFor("stay");
  const ferries = amountFor("ferry");
  const food = amountFor("food");
  const other = expenses
    .filter((expense) => expense.category === "other" && expense.name !== "Dojazd" && expense.name !== "Przewóz roweru")
    .reduce((sum, expense) => sum + expense.amount * (expense.perPerson ? crew : 1), 0);

  const nonTrain = bikeTickets + fuel + stays + ferries + food + other;
  const fullPriceSubtotal = originalTrain + nonTrain;
  const buffer = fullPriceSubtotal * trip.quote.bufferPercent / 100;
  const total = discountedTrain + nonTrain + buffer;
  return {
    expenses,
    originalTrain,
    discountedTrain,
    trainSavings,
    bikeTickets,
    fuel,
    stays,
    ferries,
    food,
    other,
    buffer,
    total,
    perPerson: total / Math.max(crew, 1),
  };
}
