import { NextRequest, NextResponse } from "next/server";
import { fetchRouteCached } from "@/lib/frontier";
import { seedHasRoute, seedRoute, SEED_VERIFIED_AT } from "@/lib/seed";
import { isValidDateString, todayInChicago } from "@/lib/dates";
import { isKnownAirport } from "@/lib/airports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CODE = /^[A-Z]{3}$/;

export async function GET(req: NextRequest) {
  const origin = (req.nextUrl.searchParams.get("origin") ?? "").toUpperCase();
  const destination = (req.nextUrl.searchParams.get("destination") ?? "").toUpperCase();
  const date = req.nextUrl.searchParams.get("date") ?? "";
  if (!CODE.test(origin) || !CODE.test(destination) || !isValidDateString(date)) {
    return NextResponse.json(
      { error: "Expected ?origin=XXX&destination=YYY&date=YYYY-MM-DD" },
      { status: 400 },
    );
  }
  // QA Bug 7 remainders: unknown airport codes and past dates are clear
  // 400s, not empty 200s that look like "no flights that day".
  if (!isKnownAirport(origin) || !isKnownAirport(destination)) {
    const bad = !isKnownAirport(origin) ? origin : destination;
    return NextResponse.json({ error: `Unknown airport code: ${bad}` }, { status: 400 });
  }
  if (date < todayInChicago()) {
    return NextResponse.json(
      { error: `Date ${date} is in the past — pick today or a future date.` },
      { status: 400 },
    );
  }
  const fresh = req.nextUrl.searchParams.get("fresh") === "1";
  const adtRaw = Number(req.nextUrl.searchParams.get("adt") ?? "1");
  const adt = Number.isFinite(adtRaw) ? Math.min(9, Math.max(1, Math.trunc(adtRaw))) : 1;
  try {
    const result = await fetchRouteCached(origin, destination, date, { fresh, adt });
    const { live: _live, stale, ...rest } = result;
    void _live;
    return NextResponse.json({
      ...rest,
      source: stale ? "stale" : "live",
      note: stale
        ? "Frontier's live prices didn't load just now, so these are the most recent prices we did get — they may have changed since."
        : undefined,
      fetchedAt: new Date(result.fetchedAt).toISOString(),
    });
  } catch {
    // Frontier unreachable / bot-walled from this server.
    // Seed data is ADT=1 only — never serve it for a multi-passenger query.
    if (adt === 1 && seedHasRoute(origin, destination, date)) {
      // Verified seed fallback, honestly labelled (never treated as live).
      const seed = seedRoute(origin, destination, date);
      const { live: _live, stale: _stale, ...rest } = seed;
      void _live;
      void _stale;
      return NextResponse.json({
        ...rest,
        source: "seed",
        note: `We couldn't reach Frontier's live prices just now. Showing prices verified on ${SEED_VERIFIED_AT} — they may have changed.`,
        fetchedAt: new Date().toISOString(),
      });
    }
    // QA Bug 5: live failed and there is no seed — a distinct no-data state,
    // NOT "seed" with an empty list.
    return NextResponse.json({
      origin,
      destination,
      date,
      flights: [],
      source: "error",
      note: "We couldn't load live prices for this route right now. Try again in a bit.",
      fetchedAt: new Date().toISOString(),
    });
  }
}
