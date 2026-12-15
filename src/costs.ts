import type { ExpenseCategory, ExpenseItem, Trip } from "./types";

export interface CostEstimate {
  expenses: ExpenseItem[];
  originalTrain: number;
  discountedTrain: number;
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

export function tripExpenses(trip: Trip): ExpenseItem[] {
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

export function estimateTrip(trip: Trip, crew: number, discountPercent = 0): CostEstimate {
  const expenses = tripExpenses(trip);
  const amountFor = (category: ExpenseCategory) => expenses
    .filter((expense) => expense.category === category)
    .reduce((sum, expense) => sum + expense.amount * (expense.perPerson ? crew : 1), 0);
  const originalTrain = amountFor("train");
  const discountedTrain = originalTrain * (1 - Math.min(100, Math.max(0, discountPercent)) / 100);
  const bikeTickets = expenses.filter((expense) => expense.name === "Przewóz roweru")
    .reduce((sum, expense) => sum + expense.amount * crew, 0);
  const fuel = expenses.find((expense) => expense.name === "Dojazd")?.amount ?? 0;
  const stays = amountFor("stay");
  const ferries = amountFor("ferry");
  const food = amountFor("food");
  const other = expenses.filter((expense) => expense.category === "other" && expense.name !== "Dojazd" && expense.name !== "Przewóz roweru")
    .reduce((sum, expense) => sum + expense.amount * (expense.perPerson ? crew : 1), 0);
  const totalBeforeBuffer = discountedTrain + bikeTickets + fuel + stays + ferries + food + other;
  const buffer = totalBeforeBuffer * trip.quote.bufferPercent / 100;
  const total = totalBeforeBuffer + buffer;
  return { expenses, originalTrain, discountedTrain, bikeTickets, fuel, stays, ferries, food, other, buffer, total, perPerson: total / crew };
}
