import type { CrewComment, GearItem, Trip, VoteChoice } from "./types";

export function appBasePath(): string {
  const configuredBase = import.meta.env.BASE_URL;
  if (configuredBase !== "./" && configuredBase !== ".") {
    return new URL(configuredBase, window.location.origin).pathname.replace(/\/$/, "") || "/";
  }
  return window.location.pathname === "/travel" || window.location.pathname.startsWith("/travel/")
    ? "/travel"
    : "/";
}

export function appPath(path: string): string {
  const base = appBasePath();
  const prefix = base === "/" ? "" : base;
  return `${prefix}/${path.replace(/^\/+/, "")}`;
}

export function apiUrl(path: string): string {
  const base = appBasePath();
  const prefix = base === "/" ? "" : base;
  return new URL(`${prefix}/${path.replace(/^\/+/, "")}`, window.location.origin).toString();
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
    credentials: "same-origin",
  });
  if (!response.ok) {
    const body = response.headers.get("content-type")?.includes("application/json")
      ? await response.json().catch(() => null) as { error?: string } | null
      : null;
    throw new Error(body?.error ?? `Nie udało się wykonać żądania (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("Serwer nie zwrócił danych w oczekiwanym formacie.");
  }
  try {
    return await response.json() as T;
  } catch {
    throw new Error("Otrzymana odpowiedź serwera jest nieprawidłowa. Spróbuj ponownie później.");
  }
}

export const api = {
  trips: () => request<Trip[]>("/api/trips"),
  trip: (slug: string) => request<Trip>(`/api/trips/${encodeURIComponent(slug)}`),
  login: (pin: string) => request<{ ok: boolean }>("/api/auth/login", { method: "POST", body: JSON.stringify({ pin }) }),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  session: () => request<{ authenticated: boolean }>("/api/auth/session"),
  saveTrip: (trip: Trip, isNew: boolean) => request<Trip>(isNew ? "/api/trips" : `/api/trips/${encodeURIComponent(trip.slug)}`, {
    method: isNew ? "POST" : "PUT",
    body: JSON.stringify(trip),
  }),
  deleteTrip: (slug: string) => request<{ ok: boolean }>(`/api/trips/${encodeURIComponent(slug)}`, { method: "DELETE" }),
  vote: (tripId: string, nickname: string, choice: VoteChoice) => request<{ ok: boolean }>("/api/votes", {
    method: "POST",
    body: JSON.stringify({ tripId, nickname, choice }),
  }),
  memberVotes: (tripId: string, nickname: string) => request<{ choice: VoteChoice | null; dateOption: string | null }>(`/api/votes?tripId=${encodeURIComponent(tripId)}&nickname=${encodeURIComponent(nickname)}`),
  voteDate: (tripId: string, nickname: string, dateOption: string) => request<{ ok: boolean }>("/api/date-votes", {
    method: "POST",
    body: JSON.stringify({ tripId, nickname, dateOption }),
  }),
  comments: (tripId: string) => request<CrewComment[]>(`/api/comments?tripId=${encodeURIComponent(tripId)}`),
  addComment: (tripId: string, nickname: string, body: string) => request<CrewComment>("/api/comments", {
    method: "POST",
    body: JSON.stringify({ tripId, nickname, body }),
  }),
  deleteComment: (id: string) => request<void>(`/api/comments/${encodeURIComponent(id)}`, { method: "DELETE" }),
  gear: (tripId: string) => request<GearItem[]>(`/api/gear?tripId=${encodeURIComponent(tripId)}`),
  addGear: (tripId: string, name: string, category = "Ogólne") => request<GearItem>(`/api/trips/${encodeURIComponent(tripId)}/gear`, {
    method: "POST",
    body: JSON.stringify({ name, category }),
  }),
  patchGear: (id: string, body: { nickname: string; claim?: boolean; isPacked?: boolean }) => request<GearItem>(`/api/gear/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  }),
  claimGear: (id: string, nickname: string) => request<GearItem>(`/api/gear/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ nickname, claim: true }),
  }),
  packGear: (id: string, nickname: string, isPacked: boolean) => request<GearItem>(`/api/gear/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ nickname, isPacked }),
  }),
  deleteGear: (id: string) => request<{ ok: boolean }>(`/api/gear/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
