import { NextRequest, NextResponse } from "next/server";
import {
  fetchRouteCached,
  peekManyRoutes,
  scheduleBackgroundRevalidation,
  type FlightFare,
} from "@/lib/frontier";
import { SCAN_DESTINATIONS, cityOf, isKnownAirport } from "@/lib/airports";
import { seedHasRoute, seedRoute } from "@/lib/seed";
import { isValidDateString, todayInChicago } from "@/lib/dates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CODE = /^[A-Z]{3}$/;

// Instant-first (user requirement: near-instant loads/reloads, never wait
// on Frontier). The board answers from BANKED data — the shared
// per-route-per-day cache (memory + Blob) that every endpoint banks into —
// and schedules a background revalidation (after(), serial pacer, one
// attempt per route) for anything stale, seed-backed, or missing, so the
// NEXT load paints fresher data, still instantly. The only blocking case
// is a board with literally nothing banked and no seed: then a short,
// bounded serial pass fetches what it can (banking each success) and the
// remainder continues in the background for the client's re-poll.
//
// Live fetching itself stays exactly as gentle as QA round 2 made it:
// DataDome walls this server's egress IP on sustained fetch velocity, so
// all live work — foreground or background — goes through the serial
// pacer in lib/frontier with seconds of spacing and a single attempt.
const ROUTE_BUDGET_MS = 10000;
/** In the zero-data case, stop STARTING new blocking fetches after this. */
const BLOCKING_START_BUDGET_MS = 12000;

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

type DestOutcome = "live" | "stale" | "seed" | "pending";

function summarize(destination: string, flights: FlightFare[]): ScanEntry | null {
  if (!flights.length) return null;
  const gw = flights.filter((f) => f.goWild != null);
  const bestGw = gw.length
    ? gw.reduce((a, b) => ((a.goWild ?? Infinity) <= (b.goWild ?? Infinity) ? a : b))
    : null;
  const bestCash = flights.length
    ? flights.reduce((a, b) => ((a.cash ?? Infinity) <= (b.cash ?? Infinity) ? a : b))
    : null;
  const den = flights.filter((f) => f.discountDen != null);
  const bestDen = den.length
    ? den.reduce((a, b) => ((a.discountDen ?? Infinity) <= (b.discountDen ?? Infinity) ? a : b))
    : null;
  return {
    destination,
    city: cityOf(destination),
    flightCount: flights.length,
    nonstopCount: flights.filter((f) => f.stops === 0).length,
    bestGoWild: bestGw?.goWild ?? null,
    bestGoWildSeats: bestGw?.goWildSeats ?? null,
    bestGoWildDepartTime: bestGw?.departTime ?? null,
    bestGoWildNonstop: bestGw ? bestGw.stops === 0 : false,
    bestDen: bestDen?.discountDen ?? null,
    bestDenNonstop: bestDen ? bestDen.stops === 0 : false,
    bestCash: bestCash?.cash ?? null,
    bestCashNonstop: bestCash ? bestCash.stops === 0 : false,
  };
}

export async function GET(req: NextRequest) {
  const origin = (req.nextUrl.searchParams.get("origin") ?? "DFW").toUpperCase();
  const date = req.nextUrl.searchParams.get("date") ?? "";
  if (!CODE.test(origin) || !isValidDateString(date)) {
    return NextResponse.json({ error: "Expected ?origin=XXX&date=YYYY-MM-DD" }, { status: 400 });
  }
  // QA Bug 7 remainders: unknown airport codes and past dates are clear
  // 400s, not empty 200s.
  if (!isKnownAirport(origin)) {
    return NextResponse.json({ error: `Unknown airport code: ${origin}` }, { status: 400 });
  }
  if (date < todayInChicago()) {
    return NextResponse.json(
      { error: `Date ${date} is in the past — pick today or a future date.` },
      { status: 400 },
    );
  }
  const fresh = req.nextUrl.searchParams.get("fresh") === "1";
  const adtRaw = Number(req.nextUrl.searchParams.get("adt") ?? "1");
  const adt = Number.isFinite(adtRaw) ? Math.min(6, Math.max(1, Math.trunc(adtRaw))) : 1;
  const destinations = SCAN_DESTINATIONS[origin] ?? [];

  // 1) Assemble the board from whatever is banked right now.
  const banked = await peekManyRoutes(
    destinations.map((d) => ({ origin, destination: d, date, adt })),
  );
  const entries: ScanEntry[] = [];
  const outcomes = new Map<string, DestOutcome>();
  const revalidateList: { origin: string; destination: string; date: string; adt?: number }[] = [];
  let bankedCount = 0;
  destinations.forEach((dest, i) => {
    const b = banked[i];
    if (b) {
      bankedCount++;
      const entry = summarize(dest, b.result.flights);
      if (entry) entries.push(entry);
      outcomes.set(dest, b.fresh ? "live" : "stale");
      if (b.stale) revalidateList.push({ origin, destination: dest, date, adt });
    } else if (adt === 1 && seedHasRoute(origin, dest, date)) {
      // Seed data is ADT=1 only.
      const entry = summarize(dest, seedRoute(origin, dest, date).flights);
      if (entry) entries.push(entry);
      outcomes.set(dest, "seed");
      revalidateList.push({ origin, destination: dest, date, adt });
    } else {
      outcomes.set(dest, "pending");
      revalidateList.push({ origin, destination: dest, date, adt });
    }
  });

  // 2) True zero-data case only: nothing banked, no seed entries. Block
  // briefly on a bounded serial pass, banking each success, and return
  // whatever banked — the rest continues in the background (step 3) and
  // the client's re-poll picks it up.
  if (bankedCount === 0 && entries.length === 0 && destinations.length > 0) {
    const startedAt = Date.now();
    for (const dest of destinations) {
      const elapsed = Date.now() - startedAt;
      if (elapsed > BLOCKING_START_BUDGET_MS) break;
      try {
        const result = await fetchRouteCached(origin, dest, date, {
          budgetMs: Math.min(ROUTE_BUDGET_MS, BLOCKING_START_BUDGET_MS + ROUTE_BUDGET_MS - elapsed),
          attempts: 1,
          paceGapMs: 3000,
          revalidate: false,
          adt,
        });
        const entry = summarize(dest, result.flights);
        if (entry) entries.push(entry);
        outcomes.set(dest, result.stale ? "stale" : "live");
      } catch {
        /* stays "pending" — the background pass below takes it */
      }
    }
  }

  // 3) Background revalidation for anything not fresh — or, on an explicit
  // fresh request, for everything. Never blocks this response.
  const bgItems = fresh
    ? destinations.map((d) => ({ origin, destination: d, date, adt }))
    : revalidateList;
  let refreshing = false;
  if (bgItems.length > 0) {
    scheduleBackgroundRevalidation(bgItems);
    refreshing = true;
  }

  let liveCount = 0;
  let staleCount = 0;
  let seedCount = 0;
  let pendingCount = 0;
  for (const dest of destinations) {
    const o = outcomes.get(dest);
    if (o === "live") liveCount++;
    else if (o === "stale") staleCount++;
    else if (o === "seed") seedCount++;
    else pendingCount++;
  }

  entries.sort((a, b) => {
    if (a.bestGoWild != null && b.bestGoWild != null) return a.bestGoWild - b.bestGoWild;
    if (a.bestGoWild != null) return -1;
    if (b.bestGoWild != null) return 1;
    return (a.bestCash ?? Infinity) - (b.bestCash ?? Infinity);
  });

  const source =
    destinations.length === 0
      ? "live"
      : pendingCount > 0 && liveCount === 0 && staleCount === 0 && seedCount === 0
        ? // Nothing banked yet; first fill is running in the background.
          // The client renders this as a loading state (refreshing=true),
          // not as a dead end.
          "error"
        : pendingCount === 0 && staleCount === 0 && seedCount === 0
          ? "live"
          : liveCount === 0 && staleCount === 0 && pendingCount === 0
            ? "seed"
            : liveCount === 0 && seedCount === 0 && pendingCount === 0
              ? "stale"
              : "mixed";

  // Plain-language notes only — never raw HTTP/dev text (UX P1-8).
  const note =
    source === "live"
      ? undefined
      : refreshing && entries.length === 0
        ? "Sweeping Frontier's board right now — fares start landing in a few seconds."
        : source === "error"
          ? "We couldn't reach Frontier's live prices just now, so the board is empty. Pull to refresh to try again."
          : source === "stale"
            ? "Frontier's live prices didn't load just now, so these are the most recent prices we did get — they may have changed since."
            : "Live prices didn't load for some cities, so a few prices below are older and may have changed.";

  return NextResponse.json({
    origin,
    date,
    adt,
    source,
    note,
    entries,
    refreshing,
    pendingCount,
    fetchedAt: new Date().toISOString(),
  });
}
