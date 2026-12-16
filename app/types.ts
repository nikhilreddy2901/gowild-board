/* Types (mirror the API responses) — shared by page, helpers, components. */

export interface ScanEntry {
  destination: string;
  city: string;
  flightCount: number;
  nonstopCount: number;
  bestGoWild: number | null;
  bestGoWildSeats: string | null;
  bestGoWildDepartTime: string | null;
  bestGoWildNonstop: boolean;
  bestCash: number | null;
  bestCashNonstop: boolean;
}

export type DataSource = "live" | "stale" | "seed" | "mixed" | "error";


export interface ScanResponse {
  origin: string;
  date: string;
  source: DataSource;
  note?: string;
  entries: ScanEntry[];
  /** True when the server is revalidating stale/missing routes in the background. */
  refreshing?: boolean;
  pendingCount?: number;
  fetchedAt: string;
}

export interface FlightFare {
  flightNumbers: string;
  departISO: string;
  arriveISO: string;
  departTime: string;
  arriveTime: string;
  stops: number;
  stopsText: string;
  duration: string;
  goWild: number | null;
  goWildSeats: string | null;
  cash: number | null;
  discountDen: number | null;
  nextDayArrival: boolean;
}

export interface FaresResponse {
  flights: FlightFare[];
  source: "live" | "stale" | "seed" | "error";
  note?: string;
  fetchedAt?: string;
}

export interface CalendarDay {
  date: string;
  bestGoWild: number | null;
  bestGoWildSeats: string | null;
  flightCount: number;
  status: "ok" | "stale" | "seed" | "pending" | "past";
}

export interface CalendarResponse {
  origin: string;
  destination: string;
  month: string;
  source: string;
  days: CalendarDay[];
  /** True when the server is background-filling stale/pending days. */
  refreshing?: boolean;
  pendingCount?: number;
  fetchedAt: string;
}

export interface Watch {
  id: string;
  origin: string;
  destination: string;
  /** Metro extension: origin/destination hold the primary member airport;
   *  these hold the metro code when the trap covers a whole city. */
  originMetro?: string;
  destinationMetro?: string;
  date: string;
  maxPrice: number;
  nonstopOnly: boolean;
  departAfter: number | null;
  createdAt: string;
}

/** A flight merged from a (possibly metro) fan-out, tagged with its
 *  ACTUAL origin/destination airports — ORD vs MDW always visible. */
export interface TaggedFlight extends FlightFare {
  o: string;
  d: string;
}

/** Merged route view across every airport pair a place selection covers. */
export interface RouteData {
  flights: TaggedFlight[];
  source: DataSource;
  note?: string;
  fetchedAt?: string;
}

/** Merged board across every origin airport a place selection covers. */
export interface MergedScan {
  origin: string;
  date: string;
  source: DataSource;
  note?: string;
  entries: (ScanEntry & { origin: string })[];
  refreshing?: boolean;
  pendingCount?: number;
  fetchedAt: string;
}


export type WatchStatus =
  | { kind: "checking" }
  | { kind: "watching"; checkedAt: string; unverified?: boolean }
  | { kind: "hit"; checkedAt: string; price: number; seats: string | null }
  | { kind: "past" }
  | { kind: "error"; checkedAt: string };

export interface WatchDraft {
  origin: string;
  destination: string;
  date: string;
  maxPrice: number;
  nonstopOnly: boolean;
  departAfter: number | null;
}

export type PushState =
  | "checking"
  | "browser"
  | "ready"
  | "subscribed"
  | "denied"
  | "unsupported"
  | "busy";

export type ViewMode = "oneway" | "daytripper" | "routefinder" | "calendar" | "multicity" | "sports";
export type FareClass = "standard" | "den" | "gowild";

/** One leg of a Multi-City chain. */
export interface McLeg {
  origin: string;
  destination: string;
  date: string;
}

/** A game from /api/games (ESPN scoreboard, normalized). */
export interface GameInfo {
  id: string;
  name: string;
  startISO: string;
  venue: string;
  city: string;
  state: string;
  teams: { home: boolean; name: string; abbr: string }[];
}
