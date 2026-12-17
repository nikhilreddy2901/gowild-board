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
  bestDen: number | null;
  bestDenNonstop: boolean;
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

export interface FlightSegment {
  from: string;
  to: string;
  flightNumber: string;
  departTime: string;
  arriveTime: string;
  departISO: string;
  arriveISO: string;
  duration: string;
}

/** One fare set observed for a flight in a single live fetch (mirror of
 *  lib/frontier's FareVariant). Variants accumulate across fetches: a
 *  single Frontier response carries each itinerary once, so the "same
 *  flight at many prices" rows are the history of observed fare sets. */
export interface FareVariant {
  goWild: number | null;
  goWildSeats: string | null;
  discountDen: number | null;
  cash: number | null;
  /** Epoch ms of the live fetch that observed this fare set. */
  fetchedAt: number;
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
  /** Per-class seat strings from FlightData ("N Seat(s) Left!" or null).
   *  Optional: banked data fetched before they were wired may lack them. */
  cashSeats?: string | null;
  discountDen: number | null;
  discountDenSeats?: string | null;
  nextDayArrival: boolean;
  /** Per-leg segments. Optional for the same legacy-bank reason. */
  segments?: FlightSegment[];
  /** Fare sets observed across live fetches (see FareVariant). The
   *  flight's own fare fields always mirror the newest fetch. */
  variants?: FareVariant[];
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
  /** Flight-alert extension (see lib/watchStore) — absent on classic traps. */
  scope?: "flight" | "route";
  flightNumbers?: string;
  fareTypes?: FareClass[];
  anyPrice?: boolean;
  travelers?: number;
  expiresAt?: string;
}

/** What the "Trap this fare" dialog hands back on Set trap: a
 *  single-flight price-drop trap on ONE fare class. The class is the
 *  EFFECTIVE trapped class (the dialog falls back to the cheapest
 *  available class when the clicked class has no price). Expiry is
 *  fixed by the caller: departure day 01:00 origin-local. */
export interface FlightAlertDraft {
  fareClass: FareClass;
  /** Alert threshold in USD (the stepper value, $1–$999). */
  maxPrice: number;
  travelers: number;
  /** The "Watch price" checkbox — a trap only exists while it's on. */
  watchPrice: boolean;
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
