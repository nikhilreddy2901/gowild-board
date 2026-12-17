/**
 * Frontier public fare data layer.
 *
 * Source (verified live from the sandbox on 2026-12-16): Frontier's public
 * booking flow embeds a `FlightData` JSON blob in the results page:
 *   1. GET https://booking.flyfrontier.com/Flight/InternalSelect?o1=..&d1=..&dd1=YYYY-MM-DD&ADT=1&mon=true&promo=
 *      -> 302 redirect + session cookies
 *   2. GET https://booking.flyfrontier.com/Flight/Select with those cookies
 *      -> HTML page with `FlightData = '{&quot;...&quot;}'` embedded JSON.
 * The JSON carries per-flight `isGoWildFareEnabled`, `goWildFare`,
 * per-class seat strings (`goWildFareSeatsRemaining`,
 * `standardFareSeatsRemaining`, `discountDenFareSeatsRemaining` — "N Seat(s)
 * Left!" or null), `standardFare`, `discountDenFare`, and per-leg segments
 * (stations, flight numbers, formatted times/durations). The feed honours
 * the ADT passenger count: fares stay per-person, availability changes.
 * No login is needed. The site sits behind DataDome bot protection, so a
 * fetch can be blocked (challenge page with no FlightData) — callers must
 * treat that as "source unavailable" and fall back honestly.
 */

import { after } from "next/server";

// Cap the @vercel/blob SDK's retry storm (default is 10 retries with
// exponential backoff) — same guard as the stores; the shared fare cache
// below uses Blob, and this module can load before they do.
if (process.env.VERCEL_BLOB_RETRIES === undefined) {
  process.env.VERCEL_BLOB_RETRIES = "2";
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

/**
 * One observed fare set for a flight, from a single live fetch. A single
 * Frontier response carries each itinerary ONCE — the "same flight at
 * many prices" rows in other apps are accumulated observations over
 * repeated crawls. We do the same honestly: every live fetch banks its
 * fare set as a variant (see mergeFareVariants), so the board can show
 * every price a flight has actually been seen at, labelled by fetch.
 */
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
  cashSeats: string | null;
  discountDen: number | null;
  discountDenSeats: string | null;
  nextDayArrival: boolean;
  /** Per-leg segments from the raw FlightData legs (FlyGoWild FLIGHTS breakdown). */
  segments: FlightSegment[];
  /** Fare sets observed for this flight across live fetches, cheapest
   *  GoWild first. The flight's own fare fields always mirror the NEWEST
   *  fetch; variants are the accumulated history (current set included). */
  variants?: FareVariant[];
}

export interface RouteResult {
  origin: string;
  destination: string;
  date: string;
  flights: FlightFare[];
  live: boolean;
  /** Epoch ms when these flights were actually fetched from Frontier. */
  fetchedAt: number;
  /** True when this is previously-fetched live data served because a fresh fetch failed (or is still running). */
  stale: boolean;
  /** Passenger (ADT) count the fares were fetched for. Fares are per-person. */
  adt: number;
}

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function decodeFlightData(html: string): unknown | null {
  const m = html.match(/FlightData\s*=\s*'([\s\S]*?)';/);
  if (!m) return null;
  const unescaped = m[1]
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
  try {
    return JSON.parse(unescaped);
  } catch {
    return null;
  }
}

interface RawLeg {
  flightNumber?: number;
  carrierCode?: string;
  departureStation?: string;
  arrivalStation?: string;
  departureDate?: string;
  arrivalDate?: string;
  departureDateFormatted?: string;
  arrivalDateFormatted?: string;
  durationFormatted?: string;
}
interface RawFlight {
  legs?: RawLeg[];
  stopCount?: number;
  stopsText?: string;
  duration?: string;
  isGoWildFareEnabled?: boolean;
  goWildFare?: number;
  goWildFareSeatsRemaining?: string | null;
  standardFare?: number;
  standardFareSeatsRemaining?: string | null;
  discountDenFare?: number;
  discountDenFareSeatsRemaining?: string | null;
  isNextDayArrival?: boolean;
}

function mapFlights(data: unknown): FlightFare[] {
  const journeys = (data as { journeys?: { flights?: RawFlight[] }[] }).journeys ?? [];
  const out: FlightFare[] = [];
  for (const j of journeys) {
    for (const f of j.flights ?? []) {
      const legs = f.legs ?? [];
      if (!legs.length) continue;
      const first = legs[0];
      const last = legs[legs.length - 1];
      out.push({
        flightNumbers: legs
          .map((l) => `${l.carrierCode ?? "F9"} ${l.flightNumber ?? ""}`.trim())
          .join(" + "),
        departISO: first.departureDate ?? "",
        arriveISO: last.arrivalDate ?? "",
        departTime: first.departureDateFormatted ?? "",
        arriveTime: last.arrivalDateFormatted ?? "",
        stops: f.stopCount ?? legs.length - 1,
        stopsText: f.stopsText ?? "",
        duration: f.duration ?? "",
        goWild:
          f.isGoWildFareEnabled && typeof f.goWildFare === "number" && f.goWildFare > 0
            ? f.goWildFare
            : null,
        goWildSeats: f.goWildFareSeatsRemaining ?? null,
        cash: typeof f.standardFare === "number" && f.standardFare > 0 ? f.standardFare : null,
        cashSeats: f.standardFareSeatsRemaining ?? null,
        discountDen:
          typeof f.discountDenFare === "number" && f.discountDenFare > 0
            ? f.discountDenFare
            : null,
        discountDenSeats: f.discountDenFareSeatsRemaining ?? null,
        nextDayArrival: Boolean(f.isNextDayArrival),
        segments: legs.map((l) => ({
          from: l.departureStation ?? "",
          to: l.arrivalStation ?? "",
          flightNumber: `${l.carrierCode ?? "F9"} ${l.flightNumber ?? ""}`.trim(),
          departTime: l.departureDateFormatted ?? "",
          arriveTime: l.arrivalDateFormatted ?? "",
          departISO: l.departureDate ?? "",
          arriveISO: l.arrivalDate ?? "",
          duration: l.durationFormatted ?? "",
        })),
      });
    }
  }
  return out;
}

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal, cache: "no-store" });
  } finally {
    clearTimeout(t);
  }
}

const HOP_TIMEOUT_MS = 9000;
const OVERALL_BUDGET_MS = 25000;

/** Fetch one route's flights from Frontier's public booking pages. Throws on block/failure. */
export async function fetchRouteLive(
  origin: string,
  destination: string,
  date: string,
  deadlineAt?: number,
  adt = 1,
): Promise<RouteResult> {
  const startedAt = Date.now();
  const deadline = deadlineAt ?? startedAt + OVERALL_BUDGET_MS;
  const hopTimeout = () => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error("Frontier fetch exceeded its time budget");
    return Math.min(HOP_TIMEOUT_MS, remaining);
  };
  const selectUrl = `https://booking.flyfrontier.com/Flight/InternalSelect?o1=${origin}&d1=${destination}&dd1=${date}&ADT=${adt}&mon=true&promo=`;
  // One consistent, browser-like header set for every hop (QA Bug 2).
  const headers: Record<string, string> = {
    "User-Agent": UA,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Upgrade-Insecure-Requests": "1",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Sec-Fetch-User": "?1",
  };

  // Step 1: kick off the search session (usually a 302 with cookies).
  const step1 = await fetchWithTimeout(
    selectUrl,
    { headers, redirect: "manual" },
    hopTimeout(),
  );
  const cookieJar = new Map<string, string>();
  const collect = (res: Response) => {
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) cookieJar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  };
  collect(step1);
  if (step1.status === 200) {
    const data = decodeFlightData(await step1.text());
    if (data) {
      return {
        origin,
        destination,
        date,
        flights: mapFlights(data),
        live: true,
        fetchedAt: Date.now(),
        stale: false,
        adt,
      };
    }
  }

  // Step 2: follow to the results page with the session cookies, up to 3 hops.
  let url = "https://booking.flyfrontier.com/Flight/Select";
  for (let hop = 0; hop < 3; hop++) {
    const cookie = [...cookieJar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await fetchWithTimeout(
      url,
      {
        headers: { ...headers, Cookie: cookie, Referer: selectUrl, "Sec-Fetch-Site": "same-origin" },
        redirect: "manual",
      },
      hopTimeout(),
    );
    collect(res);
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) break;
      url = loc.startsWith("http") ? loc : `https://booking.flyfrontier.com${loc}`;
      continue;
    }
    if (res.status !== 200) {
      throw new Error(`Frontier results page returned HTTP ${res.status}`);
    }
    const data = decodeFlightData(await res.text());
    if (!data) {
      throw new Error("Frontier results page had no FlightData (likely bot-wall challenge)");
    }
    return {
      origin,
      destination,
      date,
      flights: mapFlights(data),
      live: true,
      fetchedAt: Date.now(),
      stale: false,
      adt,
    };
  }
  throw new Error("Frontier redirect chain did not reach a results page");
}

// --- Shared per-route-per-day fare cache with stale-while-revalidate ---
// Frontier/DataDome throttles this server's egress unevenly (QA Bug 2), so a
// previously-fetched live result is far better than an empty board: serve it
// (flagged stale) while a refresh runs in the background, and keep it as the
// fallback when a blocking fetch fails outright.
//
// Two layers, ONE cache for every endpoint (/api/fares, /api/calendar,
// /api/scan, the watch poller):
//   1. In-memory (per server instance) — fastest, but Vercel spins up
//      separate instances for concurrent aggregate calls, so it cannot be
//      the only layer: a calendar run used to land on a cold instance and
//      re-hammer Frontier for all 31 days at once (the Bug 2 blocker).
//   2. Vercel Blob, one consolidated JSON doc per origin+date at
//      `farecache2/<O>-<date>.json` (see the Blob layer below) — shared
//      across instances, so any day fetched once by ANY endpoint is
//      reused by all of them until it ages out, and repeated calendar/scan
//      runs get progressively more reliable instead of re-hammering Frontier.
const cache = new Map<string, { at: number; result: RouteResult }>();
const inflight = new Map<string, Promise<RouteResult>>();
const FRESH_MS = 4 * 60 * 1000;
const STALE_MS = 6 * 60 * 60 * 1000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// --- Global pacer for live Frontier fetches ---
// QA round 2 pinpointed the Bug 2 pattern, and round-2 verification measured
// it precisely: isolated fetches succeed in ~2s, two concurrent fetches
// succeed, but a calendar run's first ~3 live fetches succeed and every
// fetch after that fails — DataDome walls the egress IP on sustained
// velocity, and failing fetches amplify the traffic (multi-hop chains plus
// retries), keeping the wall hot for the rest of the run. So:
//   - every live fetch starts through this gate (serialized, jittered gap,
//     per server instance; cache hits never touch it);
//   - aggregate callers pass a much larger gap and a single attempt, and
//     rely on the shared cache (below) to bank each success permanently —
//     repeated runs accumulate real data instead of re-hammering Frontier.
let paceNextStart = 0;
const PACE_MIN_GAP_MS = 450;
const PACE_JITTER_MS = 550;

async function paceGate(extraMinGapMs = 0): Promise<void> {
  const now = Date.now();
  const start = Math.max(now, paceNextStart);
  paceNextStart =
    start + Math.max(PACE_MIN_GAP_MS, extraMinGapMs) + Math.random() * PACE_JITTER_MS;
  const wait = start - now;
  if (wait > 0) await sleep(wait);
}

interface LiveFetchOpts {
  budgetMs?: number;
  /** Extra minimum spacing between live-fetch starts (aggregate endpoints pass seconds). */
  paceGapMs?: number;
  /** Live attempts before giving up. Aggregates pass 1 — their route-level retry pass is the retry. */
  attempts?: number;
  /** Passenger count (ADT). Cache keys separate ADT>1 from the ADT=1 bank. */
  adt?: number;
}

/**
 * Bank entries written before the M2 parser wired per-leg segments lack
 * `segments` at runtime (the lib type marks it required; old banked JSON
 * predates it). Serving one as-is breaks the card anatomy — no per-leg
 * FLIGHTS breakdown, and the centre label cannot name the connection.
 * Fix round 2 (Dec 16 evening): a legacy entry is never served to a
 * blocking caller at all — fetchRouteCached heals it inline with a
 * deduped live fetch and only falls back to the legacy copy when that
 * fetch fails. The earlier stale-while-revalidate handling could not
 * heal the bank in practice: the fire-and-forget revalidation was not
 * registered with after(), so Vercel froze it when the response ended
 * (verified live: ORD→DFW 2026-12-17 stayed segment-less for hours
 * while a single blocking fresh fetch healed it instantly).
 */
function isLegacyBankEntry(result: RouteResult): boolean {
  return result.flights.length > 0 && result.flights.some((f) => f.segments === undefined);
}

/** Cache key for a route+day. ADT=1 keeps the legacy key so the existing bank stays valid. */
function routeKey(origin: string, destination: string, date: string, adt = 1): string {
  return adt > 1
    ? `${origin}-${destination}-${date}-a${adt}`
    : `${origin}-${destination}-${date}`;
}

/**
 * One live fetch, retried once with backoff by default (QA Bug 2).
 * Attempts share one deadline (the caller's budget) and each attempt passes
 * through the pacer, so a retry never becomes a burst either.
 */
async function fetchLiveWithRetry(
  origin: string,
  destination: string,
  date: string,
  opts?: LiveFetchOpts,
): Promise<RouteResult> {
  const budgetMs = opts?.budgetMs ?? OVERALL_BUDGET_MS;
  const attempts = opts?.attempts ?? 2;
  const adt = opts?.adt ?? 1;
  const deadline = Date.now() + budgetMs;
  await paceGate(opts?.paceGapMs);
  try {
    return await fetchRouteLive(origin, destination, date, deadline, adt);
  } catch (firstErr) {
    if (attempts <= 1 || Date.now() + 1500 >= deadline) throw firstErr;
    await sleep(800);
    await paceGate(opts?.paceGapMs);
    try {
      return await fetchRouteLive(origin, destination, date, deadline, adt);
    } catch {
      throw firstErr;
    }
  }
}

// --- Blob layer of the shared fare cache (best-effort; memory still works without it) ---
//
// Blob budget (Dec 16, 2026): the account hit 75% of the free tier's
// 10,000 Simple Requests/month, and the old layout spent them worst —
// one doc per route+day at `farecache/<O>-<D>-<date>.json`, so a cold
// scan paid a head()+GET for EVERY destination. The bank now lives in
// ONE consolidated doc per origin+date+ADT at
// `farecache2/<O>-<date>.json` (ADT>1: `...-a<adt>.json`), shaped
// `{ routes: { <DEST>: { fetchedAt, flights } } }`: a single head+GET
// on a memory miss fills every destination for that origin+date, and
// the doc is then held in this instance's memory, so the common write
// is a single put with no preceding read. Legacy `farecache/` docs are
// a read-only fallback (consulted only when the consolidated doc lacks
// that destination) and are never written again.

const BLOB_CACHE_PREFIX = "farecache/";
const BLOB_CACHE2_PREFIX = "farecache2/";
const BLOB_TIMEOUT_MS = 8000;

function blobEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

interface FareCacheDoc {
  fetchedAt: number;
  flights: FlightFare[];
}

interface ConsolCacheDoc {
  routes: Record<string, FareCacheDoc>;
}

/** Consolidated-doc key: one doc per origin+date (+ADT when >1). */
function consolKey(origin: string, date: string, adt = 1): string {
  return adt > 1 ? `${origin}-${date}-a${adt}` : `${origin}-${date}`;
}

const consolDocs = new Map<string, ConsolCacheDoc>();
const consolInflight = new Map<string, Promise<ConsolCacheDoc | null>>();

function entryToRouteResult(
  origin: string,
  destination: string,
  date: string,
  adt: number,
  entry: FareCacheDoc,
): { at: number; result: RouteResult } {
  return {
    at: entry.fetchedAt,
    result: {
      origin,
      destination,
      date,
      flights: entry.flights,
      live: true,
      fetchedAt: entry.fetchedAt,
      stale: false,
      adt,
    },
  };
}

/**
 * Load the consolidated doc for an origin+date+ADT into memory (one
 * head+GET, deduped across concurrent callers), filling the per-route
 * memory cache for every destination it carries. Returns the held doc
 * (possibly empty, when none exists yet), or null when Blob is off or
 * the read genuinely failed — in the null case the doc is NOT cached,
 * so a later write still reads before it writes (never blind-overwrite
 * a doc this instance hasn't read).
 */
async function loadConsolDoc(
  origin: string,
  date: string,
  adt: number,
  timeoutMs: number,
): Promise<ConsolCacheDoc | null> {
  if (!blobEnabled()) return null;
  const ck = consolKey(origin, date, adt);
  const held = consolDocs.get(ck);
  if (held) return held;
  const pending = consolInflight.get(ck);
  if (pending) return pending;
  const p = (async (): Promise<ConsolCacheDoc | null> => {
    try {
      const { head } = await import("@vercel/blob");
      const meta = await head(`${BLOB_CACHE2_PREFIX}${ck}.json`, {
        abortSignal: AbortSignal.timeout(timeoutMs),
      }).catch(() => null);
      const doc: ConsolCacheDoc = { routes: {} };
      if (meta) {
        const res = await fetch(meta.url, {
          cache: "no-store",
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) return null; // doc exists but unread — do not cache a guess
        const raw = (await res.json()) as ConsolCacheDoc;
        if (!raw || typeof raw !== "object" || typeof raw.routes !== "object" || !raw.routes) {
          return null;
        }
        for (const [dest, entry] of Object.entries(raw.routes)) {
          if (entry && typeof entry.fetchedAt === "number" && Array.isArray(entry.flights)) {
            doc.routes[dest] = entry;
          }
        }
      }
      consolDocs.set(ck, doc);
      for (const [dest, entry] of Object.entries(doc.routes)) {
        const rk = routeKey(origin, dest, date, adt);
        if (!cache.has(rk)) cache.set(rk, entryToRouteResult(origin, dest, date, adt, entry));
      }
      return doc;
    } catch {
      return null;
    } finally {
      consolInflight.delete(ck);
    }
  })();
  consolInflight.set(ck, p);
  return p;
}

/**
 * Legacy misses are PERMANENT: nothing writes `farecache/` anymore, so
 * a route+day with no legacy doc today will never have one. Remember
 * misses for the instance's lifetime, or every scan/calendar peek for
 * an unbanked destination would re-pay a head() forever. (Legacy hits
 * land in the per-route memory cache, so they need no such guard.)
 */
const legacyMisses = new Set<string>();

/** Legacy per-route doc read — read-only fallback, never written. */
async function readLegacyBlobCache(
  key: string,
  origin: string,
  destination: string,
  date: string,
  timeoutMs: number,
  adt: number,
): Promise<{ at: number; result: RouteResult } | null> {
  if (!blobEnabled()) return null;
  if (legacyMisses.has(key)) return null;
  try {
    const { head } = await import("@vercel/blob");
    const meta = await head(`${BLOB_CACHE_PREFIX}${key}.json`, {
      abortSignal: AbortSignal.timeout(timeoutMs),
    }).catch(() => null);
    if (!meta) {
      legacyMisses.add(key);
      return null;
    }
    const res = await fetch(meta.url, {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const doc = (await res.json()) as FareCacheDoc;
    if (typeof doc?.fetchedAt !== "number" || !Array.isArray(doc.flights)) return null;
    return entryToRouteResult(origin, destination, date, adt, doc);
  } catch {
    return null;
  }
}

async function readBlobCache(
  key: string,
  origin: string,
  destination: string,
  date: string,
  timeoutMs: number = BLOB_TIMEOUT_MS,
  adt = 1,
): Promise<{ at: number; result: RouteResult } | null> {
  if (!blobEnabled()) return null;
  // Consolidated doc first: one load fills every destination for the
  // origin+date; only a destination it lacks falls through to legacy.
  const doc = await loadConsolDoc(origin, date, adt, timeoutMs);
  const entry = doc?.routes[destination];
  if (entry) return entryToRouteResult(origin, destination, date, adt, entry);
  return readLegacyBlobCache(key, origin, destination, date, timeoutMs, adt);
}

/**
 * Serialized flights payload for the skip-unchanged comparison, with
 * fare-variant `fetchedAt` stamps stripped: a re-fetch that observes
 * the identical fare sets (only the observation timestamps moved) is
 * not a change worth a Blob put.
 */
function flightsFingerprint(flights: FlightFare[]): string {
  return JSON.stringify(flights, (k, v) => (k === "fetchedAt" ? undefined : v));
}

function persistBlobCache(result: RouteResult): void {
  if (!blobEnabled()) return;
  const adt = result.adt ?? 1;
  const ck = consolKey(result.origin, result.date, adt);
  const write = async () => {
    try {
      // Merge into the consolidated doc. When this instance already
      // holds the doc (the common case — it loaded it to serve reads,
      // or banked an earlier route into it) this is a pure memory hit
      // and the write below is a single put with no preceding read.
      // Otherwise loadConsolDoc does the one head+GET first; a failed
      // load aborts the write rather than blind-overwriting a doc this
      // instance has never read.
      const doc = await loadConsolDoc(result.origin, result.date, adt, BLOB_TIMEOUT_MS);
      if (!doc) return;
      const existing = doc.routes[result.destination];
      if (existing && flightsFingerprint(existing.flights) === flightsFingerprint(result.flights)) {
        // Skip-unchanged: the banked payload already says exactly
        // this, so the put would buy nothing. Effect on fetchedAt
        // semantics: the route's banked fetchedAt stays at the last
        // fetch whose payload actually CHANGED (plus variant-churn
        // fetches). That keeps the honesty labels truthful — they can
        // only ever UNDER-claim freshness (an entry whose identical
        // payload was re-observed ages on schedule and revalidates
        // sooner), never present data as fresher than the fetch that
        // produced the payload being served.
        return;
      }
      doc.routes[result.destination] = { fetchedAt: result.fetchedAt, flights: result.flights };
      const { put } = await import("@vercel/blob");
      await put(`${BLOB_CACHE2_PREFIX}${ck}.json`, JSON.stringify(doc), {
        access: "public",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
        abortSignal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
      });
    } catch {
      /* cache persistence is best-effort */
    }
  };
  try {
    // Run after the response so the write never adds latency to a fare call;
    // fall back to fire-and-forget outside a request context.
    after(() => {
      void write();
    });
  } catch {
    void write();
  }
}

// --- Fare-variant accumulation ---
// Every fresh live result is merged with the previously banked entry for
// the same route+day before banking, so each flight accumulates the fare
// sets it has been OBSERVED at (its variants). The flight list and each
// flight's own fare fields always come from the NEWEST fetch — a flight
// that vanished from the schedule drops out, variants and all.

const MAX_VARIANTS = 12;

/** A flight's current fare fields as a variant, or null when the fetch
 *  carried no fares at all for it (nothing worth remembering). */
function variantOf(f: FlightFare, fetchedAt: number): FareVariant | null {
  if (f.goWild == null && f.discountDen == null && f.cash == null) return null;
  return {
    goWild: f.goWild,
    goWildSeats: f.goWildSeats,
    discountDen: f.discountDen,
    cash: f.cash,
    fetchedAt,
  };
}

function mergeVariants(
  oldFlight: FlightFare | undefined,
  oldFetchedAt: number,
  newFlight: FlightFare,
  newFetchedAt: number,
): FareVariant[] {
  // Union of the old flight's accumulated variants, the old flight's own
  // current fares (banked before variants existed, or the set its
  // variants were built from), and the new flight's current fares —
  // deduped by the fare triple, keeping the newest observation (and its
  // seat string) for each distinct price set.
  const byPrice = new Map<string, FareVariant>();
  const add = (v: FareVariant | null) => {
    if (!v) return;
    const k = `${v.goWild}|${v.discountDen}|${v.cash}`;
    const prev = byPrice.get(k);
    if (!prev || v.fetchedAt >= prev.fetchedAt) byPrice.set(k, v);
  };
  if (oldFlight) {
    for (const v of oldFlight.variants ?? []) add(v);
    add(variantOf(oldFlight, oldFetchedAt));
  }
  add(variantOf(newFlight, newFetchedAt));
  return [...byPrice.values()]
    .sort(
      (a, b) =>
        (a.goWild ?? Infinity) - (b.goWild ?? Infinity) ||
        b.fetchedAt - a.fetchedAt ||
        (a.cash ?? Infinity) - (b.cash ?? Infinity),
    )
    .slice(0, MAX_VARIANTS);
}

/** Merge a fresh live result with the previously banked entry (if any):
 *  flights are keyed by flight numbers + departure instant; only flights
 *  in the NEW result survive, each carrying its accumulated variants. */
function mergeFareVariants(oldResult: RouteResult | null, newResult: RouteResult): RouteResult {
  const oldByKey = new Map(
    (oldResult?.flights ?? []).map((f) => [`${f.flightNumbers}|${f.departISO}`, f] as const),
  );
  const flights = newResult.flights.map((f) => {
    const variants = mergeVariants(
      oldByKey.get(`${f.flightNumbers}|${f.departISO}`),
      oldResult?.fetchedAt ?? newResult.fetchedAt,
      f,
      newResult.fetchedAt,
    );
    return variants.length ? { ...f, variants } : f;
  });
  return { ...newResult, flights };
}

function fetchDeduped(
  origin: string,
  destination: string,
  date: string,
  opts?: LiveFetchOpts,
): Promise<RouteResult> {
  const key = routeKey(origin, destination, date, opts?.adt ?? 1);
  const existing = inflight.get(key);
  if (existing) return existing;
  const p = fetchLiveWithRetry(origin, destination, date, opts)
    .then(async (result) => {
      // Merge against the freshest known banked entry: the in-memory one
      // (fetchRouteCached already resolved a Blob entry into memory when
      // it consulted the bank), else — e.g. a background revalidation on
      // a cold instance — the Blob doc itself, whose flights already
      // carry previously merged variants forward.
      let old = cache.get(key)?.result ?? null;
      if (!old) {
        const shared = await readBlobCache(
          key,
          origin,
          destination,
          date,
          PEEK_BLOB_TIMEOUT_MS,
          opts?.adt ?? 1,
        );
        old = shared?.result ?? null;
      }
      const merged = mergeFareVariants(old, result);
      cache.set(key, { at: merged.fetchedAt, result: merged });
      persistBlobCache(merged);
      return merged;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, p);
  return p;
}

export interface CachedFetchOpts extends LiveFetchOpts {
  fresh?: boolean;
  /**
   * When false, a stale entry is served as-is without firing a background
   * revalidation fetch. Aggregate endpoints pass false: a scan touching
   * dozens of stale days must not fan out dozens of background fetches and
   * re-heat the DataDome wall it is trying to stay under.
   */
  revalidate?: boolean;
}

export async function fetchRouteCached(
  origin: string,
  destination: string,
  date: string,
  opts?: CachedFetchOpts,
): Promise<RouteResult> {
  const adt = opts?.adt ?? 1;
  const key = routeKey(origin, destination, date, adt);
  let entry = cache.get(key);

  if (!entry && !opts?.fresh) {
    // Memory miss: consult the shared Blob layer before touching Frontier,
    // so a day any endpoint already fetched is never re-fetched live.
    const shared = await readBlobCache(key, origin, destination, date, BLOB_TIMEOUT_MS, adt);
    if (shared) {
      cache.set(key, shared);
      entry = shared;
    }
  }
  const age = entry ? Date.now() - entry.at : Infinity;
  const legacy = entry ? isLegacyBankEntry(entry.result) : false;

  if (!opts?.fresh && entry && legacy) {
    // Legacy (pre-segments) bank entry: heal it INLINE. Serving it —
    // even flagged stale — hands the client a payload whose flight
    // cards cannot render their per-leg breakdown, and the background
    // revalidation that was supposed to replace it gets frozen by the
    // runtime once the response ends. A blocking deduped fetch costs
    // one cold-fetch latency, exactly once per legacy route+day: the
    // healed copy banks over it and it is never legacy again. Only a
    // failed fetch falls back to the legacy copy (flagged stale).
    try {
      return await fetchDeduped(origin, destination, date, opts);
    } catch {
      return { ...entry.result, stale: true };
    }
  }

  if (!opts?.fresh && entry) {
    if (age < FRESH_MS) return entry.result;
    if (age < STALE_MS) {
      // Stale-while-revalidate: hand back the last live data immediately and
      // refresh behind the scenes so the board rarely shows empty. The
      // refresh is registered with after() so the runtime keeps it alive
      // past the response; a bare fire-and-forget promise gets frozen.
      if (opts?.revalidate !== false) {
        const refresh = () => {
          void fetchDeduped(origin, destination, date, opts).catch(() => {
            /* background refresh is best-effort */
          });
        };
        try {
          after(refresh);
        } catch {
          refresh();
        }
      }
      return { ...entry.result, stale: true };
    }
  }

  try {
    return await fetchDeduped(origin, destination, date, opts);
  } catch (err) {
    // Blocking fetch failed: fall back to any cached live data, flagged stale.
    if (entry) return { ...entry.result, stale: true };
    throw err;
  }
}

// --- Instant-first reads + background revalidation ---
// The aggregate endpoints (/api/scan, /api/calendar) must never hold a
// response hostage to live Frontier fetches: the user waits seconds-to-a-
// minute otherwise (the round-2 pacer makes live fetches deliberately
// slow). Instead they read whatever is BANKED — memory first, then the
// shared Blob layer, any age — answer immediately, and let
// scheduleBackgroundRevalidation() refresh the stale/missing pieces behind
// the response (via after(), through the same serial pacer). The next load
// then paints fresher data, still instantly.

export interface BankedRoute {
  result: RouteResult;
  /** Age of the banked data in ms. */
  ageMs: number;
  /** True while the entry is inside the fresh window. */
  fresh: boolean;
  /** True once the entry is past the fresh window (served, but aging). */
  stale: boolean;
}

const PEEK_BLOB_TIMEOUT_MS = 3000;

/** Read one route+day from the bank (memory, then Blob) WITHOUT fetching live. */
export async function peekRouteCache(
  origin: string,
  destination: string,
  date: string,
  adt = 1,
): Promise<BankedRoute | null> {
  const key = routeKey(origin, destination, date, adt);
  let entry = cache.get(key);
  if (!entry) {
    const shared = await readBlobCache(key, origin, destination, date, PEEK_BLOB_TIMEOUT_MS, adt);
    if (shared) {
      cache.set(key, shared);
      entry = shared;
    }
  }
  if (!entry) return null;
  const ageMs = Math.max(0, Date.now() - entry.at);
  const legacy = isLegacyBankEntry(entry.result);
  return {
    result: entry.result,
    ageMs,
    fresh: ageMs < FRESH_MS && !legacy,
    stale: ageMs >= FRESH_MS || legacy,
  };
}

/**
 * Batch version of peekRouteCache. Blob reads are NOT Frontier fetches, so
 * they may run with bounded concurrency — the serial pacer governs live
 * Frontier traffic only.
 */
export async function peekManyRoutes(
  items: { origin: string; destination: string; date: string; adt?: number }[],
): Promise<(BankedRoute | null)[]> {
  const out: (BankedRoute | null)[] = new Array(items.length).fill(null);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      const it = items[i];
      out[i] = await peekRouteCache(it.origin, it.destination, it.date, it.adt ?? 1);
    }
  }
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(8, items.length)) }, () => worker()),
  );
  return out;
}

const backgroundQueued = new Set<string>();

/**
 * Refresh the given route+days from Frontier AFTER the current response has
 * been sent. Serial, single-attempt, pacer-spaced (aggregate settings), and
 * deduped against both in-flight fetches and other queued background work,
 * so it can never turn into the parallel burst that trips DataDome.
 * Successes bank into the shared cache (memory + Blob) for the next load.
 */
export function scheduleBackgroundRevalidation(
  items: { origin: string; destination: string; date: string; adt?: number }[],
): void {
  const todo: { origin: string; destination: string; date: string; adt?: number }[] = [];
  for (const it of items) {
    const key = routeKey(it.origin, it.destination, it.date, it.adt ?? 1);
    if (backgroundQueued.has(key) || inflight.has(key)) continue;
    backgroundQueued.add(key);
    todo.push(it);
  }
  if (!todo.length) return;
  const run = async () => {
    for (const it of todo) {
      const key = routeKey(it.origin, it.destination, it.date, it.adt ?? 1);
      try {
        await fetchDeduped(it.origin, it.destination, it.date, {
          attempts: 1,
          paceGapMs: 3000,
          budgetMs: 20000,
          adt: it.adt ?? 1,
        });
      } catch {
        /* background refresh is best-effort */
      } finally {
        backgroundQueued.delete(key);
      }
    }
  };
  try {
    // Run after the response so revalidation never adds latency to it;
    // fall back to fire-and-forget outside a request context.
    after(() => {
      void run();
    });
  } catch {
    void run();
  }
}
