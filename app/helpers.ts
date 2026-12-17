import { AIRPORTS, AIRPORT_DROPDOWN_ORDER, AIRPORT_REGION, expandPlace, metroOf } from "@/lib/airports";
import type { DataSource, FareClass, FlightFare, ScanEntry, TaggedFlight, ViewMode, WatchDraft } from "./types";

/** Search modes (tabs mirror the reference's Hunt modes; every tab
 *  here is a working mode, never decoration). */
export const VIEW_MODES: { key: ViewMode; label: string }[] = [
  { key: "oneway", label: "One-way" },
  { key: "daytripper", label: "DayTripper" },
  { key: "routefinder", label: "Route Finder" },
  { key: "calendar", label: "Calendar" },
  { key: "multicity", label: "Multi-City" },
  { key: "sports", label: "Sports" },
];

export const ALL_FARE_CLASSES: FareClass[] = ["standard", "den", "gowild"];

export const DEFAULT_WATCH: Pick<WatchDraft, "maxPrice" | "nonstopOnly" | "departAfter"> = {
  maxPrice: 50,
  nonstopOnly: true,
  departAfter: 510, // After 8:30 AM — his standing rule
};

/** Sentinel list code for an "Everywhere" selection in a multi-select
 *  place list. Exclusive: a list holding it holds nothing else. */
export const EVERYWHERE = "ALL";

/** Normalize a place argument (single code, comma-joined key, or list)
 *  into a deduped list of place codes. */
export function placeCodes(place: string | string[]): string[] {
  const raw = (Array.isArray(place) ? place : [place]).flatMap((s) => s.split(","));
  return [...new Set(raw.map((s) => s.trim()).filter(Boolean))];
}

/** Cache/display key for a place argument. */
export function placeKey(place: string | string[]): string {
  return placeCodes(place).join(",");
}

/** Resolve a place list to real airport codes: expandPlace per code,
 *  unioned and deduped. Everywhere expands to the full catalogue. */
export function resolvePlaces(place: string | string[]): string[] {
  const out: string[] = [];
  for (const code of placeCodes(place)) {
    const members = code === EVERYWHERE ? AIRPORT_DROPDOWN_ORDER : expandPlace(code);
    for (const m of members) if (!out.includes(m)) out.push(m);
  }
  return out;
}

/** Short label for a place list ("DFW", "CHI + ORD", "Everywhere"). */
export function placesLabel(place: string | string[]): string {
  const codes = placeCodes(place);
  if (codes.length === 0) return "";
  if (codes.includes(EVERYWHERE)) return "Everywhere";
  return codes
    .map((c) => metroOf(c)?.badge ?? c)
    .join(" + ");
}

/** City line for a place code (airport or metro) in pickers/buttons. */
export function placeCityLine(code: string): string {
  const m = metroOf(code);
  if (m) return `${m.name} — all airports`;
  return AIRPORTS[code] ?? code;
}

export function fmtDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function money(n: number | null): string {
  return n == null ? "—" : `$${n.toFixed(2)}`;
}

/** Whole dollars without cents ($50, not $50.00) — watch caps and chips agree. */
export function moneyWhole(n: number | null): string {
  if (n == null) return "—";
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

export function seatsInfo(raw: string | null): { text: string; low: boolean } | null {
  if (!raw) return null;
  const m = raw.match(/\d+/);
  if (m) {
    const n = parseInt(m[0], 10);
    return { text: `${n} seat${n === 1 ? "" : "s"} left`, low: n <= 3 };
  }
  return { text: raw, low: false };
}

/** Numeric seat count from a Frontier seats string ("2 Seats Left!"), or null. */
export function seatCount(raw: string | null): number | null {
  if (!raw) return null;
  const m = raw.match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
}

/** Minutes after midnight from an ISO string ("2026-12-18T06:01:00") or "6:01 AM". */
export function timeToMinutes(iso: string, formatted: string): number | null {
  if (iso && iso.includes("T")) {
    const t = iso.slice(11, 16);
    const [h, m] = t.split(":").map(Number);
    if (Number.isFinite(h) && Number.isFinite(m)) return h * 60 + m;
  }
  const m = formatted.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!m) return null;
  let h = parseInt(m[1], 10) % 12;
  if (/PM/i.test(m[3])) h += 12;
  return h * 60 + parseInt(m[2], 10);
}

/** "8:30 AM" from minutes after midnight (for filter window labels). */
export function fmtMinutes(mins: number): string {
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m).padStart(2, "0")} ${suffix}`;
}

/**
 * Dual-thumb time window slider, styled after the reference's FILTERS
 * sheet: orange track, white knobs with orange rings, mono value label.
 * Two overlapping range inputs (WebKit/Blink thumb hit-testing via
 * pointer-events) — the owner's phone is the target.
 */

export function durationMinutes(duration: string): number {
  // Frontier formats long itineraries as "1 day(s) 3 hrs 47 min" — the
  // day component MUST count, or >24h durations wrap modulo 24h
  // (24h30m rendered as "30m").
  const d = duration.match(/(\d+)\s*day/);
  const h = duration.match(/(\d+)\s*h/);
  const m = duration.match(/(\d+)\s*m/);
  if (!d && !h && !m) return Infinity;
  return (
    (d ? parseInt(d[1], 10) * 1440 : 0) +
    (h ? parseInt(h[1], 10) * 60 : 0) +
    (m ? parseInt(m[1], 10) : 0)
  );
}

export function prettyDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function bookingUrl(origin: string, destination: string, date: string, adt = 1): string {
  return `https://booking.flyfrontier.com/Flight/InternalSelect?o1=${origin}&d1=${destination}&dd1=${date}&ADT=${adt}&mon=true&promo=`;
}

/**
 * FlyGoWild seat label: the raw FlightData string carries an exact count
 * ("2 Seats Left!"); a null string means Frontier didn't cap the display —
 * FlyGoWild renders that as "Seats: 20+" (verified against their card for
 * F9 4064 + F9 3787, whose raw seat fields are all null).
 */
export function seatsText(raw: string | null | undefined): string {
  if (!raw) return "Seats: 20+";
  const n = seatCount(raw);
  return n != null ? `Seats: ${n}` : "Seats: 20+";
}

/** Green seat callout for Details timelines: the raw FlightData string
 *  ("1 Seat(s) Left!") normalized to caps ("1 SEAT LEFT!"). Null when the
 *  feed gave no seat string for the fare. */
export function seatCallout(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const n = seatCount(raw);
  if (n != null) return `${n} SEAT${n === 1 ? "" : "S"} LEFT!`;
  const t = raw.trim().toUpperCase();
  return t || null;
}

/** Map pins for a ROUTE search: one entry per actual destination
 *  airport, cheapest fare per class across that airport's flights. */
export function routeMapEntriesFrom(
  flights: TaggedFlight[],
): (ScanEntry & { origin: string })[] {
  const byDest = new Map<string, TaggedFlight[]>();
  for (const f of flights) {
    const arr = byDest.get(f.d);
    if (arr) arr.push(f);
    else byDest.set(f.d, [f]);
  }
  const min = (vals: (number | null)[]) => {
    const nums = vals.filter((v): v is number => v != null);
    return nums.length ? Math.min(...nums) : null;
  };
  return [...byDest.entries()].map(([dest, fs]) => ({
    origin: fs[0].o,
    destination: dest,
    city: AIRPORTS[dest] ?? dest,
    flightCount: fs.length,
    nonstopCount: fs.filter((x) => x.stops === 0).length,
    bestGoWild: min(fs.map((x) => x.goWild)),
    bestGoWildSeats: null,
    bestGoWildDepartTime: null,
    bestGoWildNonstop: fs.some((x) => x.goWild != null && x.stops === 0),
    bestDen: min(fs.map((x) => x.discountDen)),
    bestDenNonstop: fs.some((x) => x.discountDen != null && x.stops === 0),
    bestCash: min(fs.map((x) => x.cash)),
    bestCashNonstop: fs.some((x) => x.cash != null && x.stops === 0),
  }));
}

/** DayTripper pairings: a same-day return must leave at least 45
 *  minutes after the outbound lands. Ranked by combined GoWild. */
export function buildDayCombos(
  outFlights: TaggedFlight[],
  backFlights: TaggedFlight[],
  passes: (f: FlightFare) => boolean,
): { out: TaggedFlight; back: TaggedFlight; ground: number; gwTotal: number | null; total: number }[] {
  const outs = outFlights.filter(passes);
  const backs = backFlights.filter(passes);
  const combos: { out: TaggedFlight; back: TaggedFlight; ground: number; gwTotal: number | null; total: number }[] = [];
  for (const o of outs) {
    if (o.nextDayArrival) continue;
    const arr = timeToMinutes(o.arriveISO, o.arriveTime);
    if (arr == null) continue;
    for (const b of backs) {
      const dep = timeToMinutes(b.departISO, b.departTime);
      if (dep == null || dep < arr + 45) continue;
      const gwTotal = o.goWild != null && b.goWild != null ? o.goWild + b.goWild : null;
      const total =
        (o.goWild ?? o.discountDen ?? o.cash ?? Infinity) +
        (b.goWild ?? b.discountDen ?? b.cash ?? Infinity);
      combos.push({ out: o, back: b, ground: dep - arr, gwTotal, total });
    }
  }
  combos.sort(
    (a, b) =>
      (a.gwTotal == null ? 1 : 0) - (b.gwTotal == null ? 1 : 0) ||
      (a.gwTotal ?? a.total) - (b.gwTotal ?? b.total),
  );
  return combos.slice(0, 8);
}

export interface DayCombo {
  out: TaggedFlight;
  back: TaggedFlight;
  ground: number;
  gwTotal: number | null;
  total: number;
}

/** Add N days to a YYYY-MM-DD date string (local-noon anchored). */
export function addDays(dateStr: string, n: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + n);
  return fmtDate(d);
}

/** Whole days between two YYYY-MM-DD strings (b − a). */
function dayDiff(a: string, b: string): number {
  const ms = Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`);
  return Math.round(ms / 86400000);
}

export interface DayTripShape {
  returnMode: "same" | "next";
  /** Leave window as whole hours [startHour, endHour] inclusive, or null = any time. */
  leave: [number, number] | null;
  /** Back-by hour (0–23, origin-local), or null = any time. */
  backBy: number | null;
}

/**
 * DayTripper DISCOVERY pairings for one candidate destination.
 * Flight ISO strings carry airport-local wall times, so the Leave
 * window and Back-by clock are read straight off the ISO wall clock
 * (outbound departure = origin-local; return arrival = home-local,
 * since the return lands back at the origin). Ground time uses the
 * real instants, so next-day returns pair correctly.
 * Back-by semantics: an early-morning hour (before noon) means that
 * night — 2 AM is 26:00 on the trip's timeline (their "+1d"); for
 * Next-day returns the whole deadline shifts one day later.
 * Pairs are capped at the best 6 by combined price.
 */
export function buildDayTripCombos(
  outFlights: TaggedFlight[],
  backFlights: TaggedFlight[],
  passes: (f: FlightFare) => boolean,
  shape: DayTripShape,
  departDate: string,
): DayCombo[] {
  const combos: DayCombo[] = [];
  const deadline =
    shape.backBy == null
      ? null
      : shape.backBy * 60 +
        (shape.backBy < 12 ? 1440 : 0) +
        (shape.returnMode === "next" ? 1440 : 0);
  for (const o of outFlights.filter(passes)) {
    if (o.departISO.slice(0, 10) !== departDate) continue;
    if (shape.leave) {
      const dep = timeToMinutes(o.departISO, o.departTime);
      if (dep == null) continue;
      const hour = Math.floor(dep / 60);
      if (hour < shape.leave[0] || hour > shape.leave[1]) continue;
    }
    const outLand = Date.parse(o.arriveISO);
    if (!Number.isFinite(outLand)) continue;
    for (const b of backFlights.filter(passes)) {
      const backDep = Date.parse(b.departISO);
      if (!Number.isFinite(backDep)) continue;
      const ground = Math.round((backDep - outLand) / 60000);
      if (ground < 45) continue;
      if (deadline != null) {
        const arrMins = timeToMinutes(b.arriveISO, b.arriveTime);
        if (arrMins == null) continue;
        const elapsed = dayDiff(departDate, b.arriveISO.slice(0, 10)) * 1440 + arrMins;
        if (elapsed > deadline) continue;
      }
      const gwTotal = o.goWild != null && b.goWild != null ? o.goWild + b.goWild : null;
      const total =
        (o.goWild ?? o.discountDen ?? o.cash ?? Infinity) +
        (b.goWild ?? b.discountDen ?? b.cash ?? Infinity);
      combos.push({ out: o, back: b, ground, gwTotal, total });
    }
  }
  combos.sort(
    (a, b) =>
      (a.gwTotal == null ? 1 : 0) - (b.gwTotal == null ? 1 : 0) ||
      (a.gwTotal ?? a.total) - (b.gwTotal ?? b.total),
  );
  return combos.slice(0, 6);
}

/** "2 hrs 3 min" / "2h 3m" / "45 min" → "2h 3m" / "45m" (their compact style). */
export function shortDuration(duration: string): string {
  const mins = durationMinutes(duration);
  if (!Number.isFinite(mins)) return duration;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Layover length between an arrival ISO and the next departure ISO. */
export function layoverText(arriveISO: string, departISO: string): string {
  const a = Date.parse(arriveISO);
  const b = Date.parse(departISO);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return "";
  const mins = Math.round((b - a) / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

export function sourceShort(s: DataSource | undefined | null): string {
  switch (s) {
    case "live":
      return "Live";
    case "stale":
    case "seed":
      return "Last verified";
    case "mixed":
      return "Partial";
    case "error":
      return "No data";
    default:
      return "…";
  }
}

/** Dropdown airport list in the curated dropdown order (alphabetical
 *  by city, with the spec's DFW-before-DAL / SJC-before-SJO /
 *  DCA-before-IAD exceptions baked into AIRPORT_DROPDOWN_ORDER). */
export const AIRPORT_LIST = AIRPORT_DROPDOWN_ORDER.filter((code) => AIRPORTS[code]).map(
  (code) => ({ code, city: AIRPORTS[code], region: AIRPORT_REGION[code] ?? "" }),
);

export function price(n: number): string {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

export function longDate(dateStr: string): string {
  return new Date(`${dateStr}T12:00:00`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function arriveLabel(f: FlightFare): string {
  const d = new Date(f.arriveISO);
  if (Number.isNaN(d.getTime())) return "";
  return `Arrives ${d.toLocaleDateString("en-US", { month: "long", day: "numeric" })}`;
}

/** Sentence-case stops clause for the card's depart/arrive sentence. */

export function stopsSentence(f: FlightFare): string {
  const t = (f.stopsText || "").trim();
  if (t) return /nonstop/i.test(t) ? "Nonstop." : `${t}.`;
  return f.stops === 0 ? "Nonstop." : `${f.stops} stop${f.stops === 1 ? "" : "s"}.`;
}

/* ---------------- Sports helpers ---------------- */

/** Venue city (lowercased) → candidate places (airport or metro codes)
 *  for game-day flight searches. Stadium suburbs map to their metro. */
const CITY_PLACES: Record<string, string[]> = {
  chicago: ["CHI"], dallas: ["DFX"], "fort worth": ["DFX"], arlington: ["DFX"],
  "new york": ["NYC"], "east rutherford": ["NYC"], brooklyn: ["NYC"],
  "los angeles": ["LAA"], inglewood: ["LAA"],
  "san francisco": ["BAY"], "santa clara": ["BAY"], oakland: ["BAY"], "san jose": ["BAY"],
  miami: ["SFL"], "miami gardens": ["SFL"], "fort lauderdale": ["SFL"],
  washington: ["WAS"], landover: ["WAS"], baltimore: ["WAS"],
  houston: ["HTX"], atlanta: ["ATL"], denver: ["DEN"], phoenix: ["PHX"], glendale: ["PHX"],
  "las vegas": ["LAS"], paradise: ["LAS"], orlando: ["MCO"], boston: ["BOS"], foxborough: ["BOS"],
  seattle: ["SEA"], detroit: ["DTW"], minneapolis: ["MSP"], philadelphia: ["PHL"],
  pittsburgh: ["PIT"], cleveland: ["CLE"], cincinnati: ["CVG"], indianapolis: ["IND"],
  "kansas city": ["MCI"], "st. louis": ["STL"], nashville: ["BNA"], charlotte: ["CLT"],
  tampa: ["TPA"], jacksonville: ["JAX"], "new orleans": ["MSY"], "salt lake city": ["SLC"],
  portland: ["PDX"], sacramento: ["SMF"], "san diego": ["SAN"], "san antonio": ["SAT"],
  austin: ["AUS"], columbus: ["CMH"], milwaukee: ["MKE"], buffalo: ["BUF"], "orchard park": ["BUF"],
  "oklahoma city": ["OKC"], memphis: ["MEM"], "raleigh": ["RDU"], durham: ["RDU"],
  hartford: ["BDL"], providence: ["PVD"], norfolk: ["ORF"], richmond: ["RIC"],
  "grand rapids": ["GRR"], "des moines": ["DSM"], wichita: ["ICT"], tulsa: ["TUL"],
  omaha: ["OMA"], "el paso": ["ELP"], tucson: ["TUS"], albuquerque: ["ABQ"], reno: ["RNO"],
  "colorado springs": ["COS"], charleston: ["CHS"], savannah: ["SAV"], "myrtle beach": ["MYR"],
  "fort myers": ["RSW"], "west palm beach": ["PBI"], syracuse: ["SYR"], "little rock": ["LIT"],
  fayetteville: ["XNA"],
};

export function gamePlaces(city: string): string[] {
  return CITY_PLACES[city.trim().toLowerCase()] ?? [];
}

const EASTERN = "America/New_York";
const CENTRAL = "America/Chicago";
const MOUNTAIN = "America/Denver";
const PACIFIC = "America/Los_Angeles";
const PLACE_TZ: Record<string, string> = {
  NYC: EASTERN, WAS: EASTERN, SFL: EASTERN, ATL: EASTERN, BOS: EASTERN, PHL: EASTERN,
  PIT: EASTERN, CLE: EASTERN, CVG: EASTERN, IND: EASTERN, CLT: EASTERN, TPA: EASTERN,
  JAX: EASTERN, ORF: EASTERN, RIC: EASTERN, PVD: EASTERN, BDL: EASTERN, BUF: EASTERN,
  RSW: EASTERN, PBI: EASTERN, CHS: EASTERN, SAV: EASTERN, MYR: EASTERN, SYR: EASTERN,
  DTW: EASTERN, GRR: EASTERN, RDU: EASTERN, MIA: EASTERN, MCO: EASTERN, FLL: EASTERN,
  CHI: CENTRAL, DFX: CENTRAL, HTX: CENTRAL, MSP: CENTRAL, MCI: CENTRAL, STL: CENTRAL,
  BNA: CENTRAL, MEM: CENTRAL, OKC: CENTRAL, TUL: CENTRAL, ICT: CENTRAL, DSM: CENTRAL,
  OMA: CENTRAL, LIT: CENTRAL, SAT: CENTRAL, AUS: CENTRAL, MSY: CENTRAL, XNA: CENTRAL,
  MKE: CENTRAL, DFW: CENTRAL, DAL: CENTRAL, ORD: CENTRAL, MDW: CENTRAL, IAH: CENTRAL, HOU: CENTRAL,
  DEN: MOUNTAIN, SLC: MOUNTAIN, COS: MOUNTAIN, ABQ: MOUNTAIN, ELP: MOUNTAIN,
  PHX: "America/Phoenix", TUS: "America/Phoenix",
  LAA: PACIFIC, BAY: PACIFIC, SEA: PACIFIC, PDX: PACIFIC, SAN: PACIFIC, SMF: PACIFIC,
  RNO: PACIFIC, LAS: PACIFIC, LAX: PACIFIC, ONT: PACIFIC, SNA: PACIFIC, SFO: PACIFIC,
  OAK: PACIFIC, SJC: PACIFIC,
};

/** IANA timezone for an airport/metro code (defaults to Central). */
export function tzForPlace(code: string): string {
  return PLACE_TZ[code] ?? CENTRAL;
}

/** Local date (YYYY-MM-DD) + minutes-after-midnight of an instant in a timezone. */
/**
 * The UTC instant (ISO string) of a local wall-clock time on a date in a
 * timezone — e.g. ("2026-12-17", "01:00", "America/Chicago"). Two-pass
 * offset correction; exact outside DST-transition hours.
 */
export function zonedISOForLocal(dateStr: string, hhmm: string, tz: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const target = Date.UTC(
    Number(dateStr.slice(0, 4)),
    Number(dateStr.slice(5, 7)) - 1,
    Number(dateStr.slice(8, 10)),
    h,
    m,
  );
  let guess = target;
  for (let i = 0; i < 2; i++) {
    const z = zonedDateMinutes(new Date(guess).toISOString(), tz);
    if (!z) break;
    const rendered =
      Date.UTC(
        Number(z.date.slice(0, 4)),
        Number(z.date.slice(5, 7)) - 1,
        Number(z.date.slice(8, 10)),
      ) +
      z.minutes * 60000;
    guess += target - rendered;
  }
  return new Date(guess).toISOString();
}

export function zonedDateMinutes(iso: string, tz: string): { date: string; minutes: number } | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  const hour = parseInt(get("hour"), 10) % 24;
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: hour * 60 + parseInt(get("minute"), 10),
  };
}
