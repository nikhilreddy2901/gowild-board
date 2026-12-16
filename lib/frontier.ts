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
//   2. Vercel Blob, one JSON doc per route+day at `farecache/<O>-<D>-<date>.json`
//      — shared across instances, so any day fetched once by ANY endpoint is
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

const BLOB_CACHE_PREFIX = "farecache/";
const BLOB_TIMEOUT_MS = 8000;

function blobEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

interface FareCacheDoc {
  fetchedAt: number;
  flights: FlightFare[];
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
  try {
    const { head } = await import("@vercel/blob");
    const meta = await head(`${BLOB_CACHE_PREFIX}${key}.json`, {
      abortSignal: AbortSignal.timeout(timeoutMs),
    }).catch(() => null);
    if (!meta) return null;
    const res = await fetch(meta.url, {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const doc = (await res.json()) as FareCacheDoc;
    if (typeof doc?.fetchedAt !== "number" || !Array.isArray(doc.flights)) return null;
    return {
      at: doc.fetchedAt,
      result: {
        origin,
        destination,
        date,
        flights: doc.flights,
        live: true,
        fetchedAt: doc.fetchedAt,
        stale: false,
        adt,
      },
    };
  } catch {
    return null;
  }
}

function persistBlobCache(result: RouteResult): void {
  if (!blobEnabled()) return;
  const key = routeKey(result.origin, result.destination, result.date, result.adt ?? 1);
  const write = async () => {
    try {
      const { put } = await import("@vercel/blob");
      const doc: FareCacheDoc = { fetchedAt: result.fetchedAt, flights: result.flights };
      await put(`${BLOB_CACHE_PREFIX}${key}.json`, JSON.stringify(doc), {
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
    .then((result) => {
      cache.set(key, { at: result.fetchedAt, result });
      persistBlobCache(result);
      return result;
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

  if (!opts?.fresh && entry) {
    if (age < FRESH_MS) return entry.result;
    if (age < STALE_MS) {
      // Stale-while-revalidate: hand back the last live data immediately and
      // refresh behind the scenes so the board rarely shows empty.
      if (opts?.revalidate !== false) {
        void fetchDeduped(origin, destination, date, opts).catch(() => {
          /* background refresh is best-effort */
        });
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
  return { result: entry.result, ageMs, fresh: ageMs < FRESH_MS, stale: ageMs >= FRESH_MS };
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
