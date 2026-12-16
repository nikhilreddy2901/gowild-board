import { NextRequest, NextResponse } from "next/server";
import {
  peekManyRoutes,
  scheduleBackgroundRevalidation,
  type FlightFare,
} from "@/lib/frontier";
import { seedHasRoute, seedRoute } from "@/lib/seed";
import { todayInChicago } from "@/lib/dates";
import { isKnownAirport } from "@/lib/airports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CODE = /^[A-Z]{3}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

// Instant-first (user requirement: near-instant loads/reloads, never wait
// on Frontier). The month is assembled from BANKED days — the shared
// per-route-per-day cache (memory + Blob) that every endpoint banks into —
// and returned immediately: fetched days render with their prices, stale
// days render flagged "stale", never-fetched days come back "pending".
// Anything stale, seed-backed, or pending is filled in behind the
// response via scheduleBackgroundRevalidation() (after(), serial pacer,
// one attempt per day), so the client's re-poll — and every later load —
// paints more of the month, still instantly. The response is never held
// hostage to a month of live fetches.
//
// Live fetching itself stays exactly as gentle as QA round 2 made it:
// DataDome walls this server's egress IP on sustained fetch velocity, so
// all live work goes through the serial pacer in lib/frontier with
// seconds of spacing and a single attempt per day per pass.

export interface CalendarDay {
  date: string;
  /** Cheapest GoWild total that day, or null when none is offered. */
  bestGoWild: number | null;
  bestGoWildSeats: string | null;
  flightCount: number;
  /**
   * ok = fresh banked live flights; stale = banked live flights past the
   * fresh window (real prices, may have changed); seed = verified fallback
   * data; pending = never fetched — background fill is running;
   * past = day already gone.
   */
  status: "ok" | "stale" | "seed" | "pending" | "past";
}

type DayOutcome = "live" | "stale" | "seed" | "pending";

function daysInMonth(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out: string[] = [];
  for (let d = 1; d <= count; d++) {
    out.push(`${month}-${String(d).padStart(2, "0")}`);
  }
  return out;
}

function fillFromFlights(day: CalendarDay, flights: FlightFare[]): void {
  const gw = flights.filter((f) => f.goWild != null);
  const best = gw.length
    ? gw.reduce((a, b) => ((a.goWild ?? Infinity) <= (b.goWild ?? Infinity) ? a : b))
    : null;
  day.bestGoWild = best?.goWild ?? null;
  day.bestGoWildSeats = best?.goWildSeats ?? null;
  day.flightCount = flights.length;
}

export async function GET(req: NextRequest) {
  const origin = (req.nextUrl.searchParams.get("origin") ?? "").toUpperCase();
  const destination = (req.nextUrl.searchParams.get("destination") ?? "").toUpperCase();
  const month = req.nextUrl.searchParams.get("month") ?? "";
  const fresh = req.nextUrl.searchParams.get("fresh") === "1";
  const adtRaw = Number(req.nextUrl.searchParams.get("adt") ?? "1");
  const adt = Number.isFinite(adtRaw) ? Math.min(6, Math.max(1, Math.trunc(adtRaw))) : 1;
  if (!CODE.test(origin) || !CODE.test(destination) || !MONTH.test(month)) {
    return NextResponse.json(
      { error: "Expected ?origin=XXX&destination=YYY&month=YYYY-MM" },
      { status: 400 },
    );
  }
  if (!isKnownAirport(origin) || !isKnownAirport(destination)) {
    const bad = !isKnownAirport(origin) ? origin : destination;
    return NextResponse.json({ error: `Unknown airport code: ${bad}` }, { status: 400 });
  }

  const today = todayInChicago();
  const allDays = daysInMonth(month);
  const days: CalendarDay[] = allDays.map((date) => ({
    date,
    bestGoWild: null,
    bestGoWildSeats: null,
    flightCount: 0,
    status: date < today ? "past" : "pending",
  }));
  const byDate = new Map(days.map((d) => [d.date, d]));
  const fetchDays = allDays.filter((d) => d >= today);

  // Assemble the month from banked days only — no live fetching here.
  const banked = await peekManyRoutes(
    fetchDays.map((date) => ({ origin, destination, date, adt })),
  );
  const outcomes = new Map<string, DayOutcome>();
  const revalidateList: { origin: string; destination: string; date: string; adt?: number }[] = [];
  fetchDays.forEach((date, i) => {
    const day = byDate.get(date)!;
    const b = banked[i];
    if (b) {
      fillFromFlights(day, b.result.flights);
      day.status = b.fresh ? "ok" : "stale";
      outcomes.set(date, b.fresh ? "live" : "stale");
      if (b.stale) revalidateList.push({ origin, destination, date, adt });
    } else if (adt === 1 && seedHasRoute(origin, destination, date)) {
      fillFromFlights(day, seedRoute(origin, destination, date).flights);
      day.status = "seed";
      outcomes.set(date, "seed");
      revalidateList.push({ origin, destination, date, adt });
    } else {
      day.status = "pending";
      outcomes.set(date, "pending");
      revalidateList.push({ origin, destination, date, adt });
    }
  });

  // Background-fill everything not fresh — or, on an explicit fresh
  // request, every day in the month. Never blocks this response.
  const bgItems = fresh
    ? fetchDays.map((date) => ({ origin, destination, date, adt }))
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
  for (const date of fetchDays) {
    const o = outcomes.get(date);
    if (o === "live") liveCount++;
    else if (o === "stale") staleCount++;
    else if (o === "seed") seedCount++;
    else pendingCount++;
  }

  const source =
    fetchDays.length === 0 || (pendingCount === 0 && staleCount === 0 && seedCount === 0)
      ? "live"
      : liveCount === 0 && staleCount === 0 && pendingCount === 0
        ? "seed"
        : liveCount === 0 && seedCount === 0 && pendingCount === 0
          ? "stale"
          : "mixed";

  return NextResponse.json({
    origin,
    destination,
    month,
    source,
    days,
    refreshing,
    pendingCount,
    fetchedAt: new Date().toISOString(),
  });
}
