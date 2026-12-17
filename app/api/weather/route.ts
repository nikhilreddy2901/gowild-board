import { NextRequest, NextResponse } from "next/server";
import { AIRPORT_COORDS, isKnownAirport } from "@/lib/airports";

/**
 * Destination weather for the board's weather chips, proxied from
 * Open-Meteo (free, no key). GET ?codes=ATL,BWI,...&date=YYYY-MM-DD
 * answers { source, date, days: { CODE: { hi, lo } } } with hi/lo in
 * whole °F for that date at each airport, or nulls when Open-Meteo
 * has no forecast for it (date outside its ~16-day range, unknown
 * code, or any upstream failure). Temperatures are NEVER invented:
 * a code we cannot verify comes back null and the client renders
 * no chip for it.
 */

export const dynamic = "force-dynamic";

const MAX_CODES = 120;
const CACHE_MS = 3 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; data: unknown }>();

export interface WeatherDay {
  hi: number | null;
  lo: number | null;
}

interface OpenMeteoLocation {
  daily?: {
    time?: string[];
    temperature_2m_max?: (number | null)[];
    temperature_2m_min?: (number | null)[];
  };
}

function nullDays(codes: string[]): Record<string, WeatherDay> {
  return Object.fromEntries(codes.map((c) => [c, { hi: null, lo: null }]));
}

function json(data: unknown) {
  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, max-age=10800, s-maxage=10800" },
  });
}

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") ?? "";
  const raw = req.nextUrl.searchParams.get("codes") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "bad params" }, { status: 400 });
  }
  // Validate against the catalogue, dedupe, cap the batch.
  const codes = [...new Set(raw.split(",").map((c) => c.trim().toUpperCase()))]
    .filter((c) => isKnownAirport(c) && AIRPORT_COORDS[c])
    .slice(0, MAX_CODES);
  if (codes.length === 0) {
    return json({ source: "open-meteo", date, days: {} });
  }

  const key = `${date}|${[...codes].sort().join(",")}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return json(hit.data);
  }

  try {
    // ONE upstream call for the whole batch: comma-separated
    // latitude/longitude lists return one result per location, in
    // request order. timezone=auto gives each location its own tz,
    // so "that date" is the airport's local day.
    const lats = codes.map((c) => AIRPORT_COORDS[c][0]).join(",");
    const lngs = codes.map((c) => AIRPORT_COORDS[c][1]).join(",");
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}` +
      `&daily=temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit` +
      `&timezone=auto&forecast_days=16`;
    const r = await fetch(url, {
      headers: { "User-Agent": "GoWildBoard/1.0 (personal fare board)" },
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw new Error(`open-meteo ${r.status}`);
    const j = (await r.json()) as OpenMeteoLocation | OpenMeteoLocation[];
    const locations = Array.isArray(j) ? j : [j];
    const days: Record<string, WeatherDay> = {};
    codes.forEach((code, i) => {
      const daily = locations[i]?.daily;
      const idx = daily?.time?.indexOf(date) ?? -1;
      const hi = idx >= 0 ? daily?.temperature_2m_max?.[idx] : null;
      const lo = idx >= 0 ? daily?.temperature_2m_min?.[idx] : null;
      days[code] = {
        hi: typeof hi === "number" && Number.isFinite(hi) ? Math.round(hi) : null,
        lo: typeof lo === "number" && Number.isFinite(lo) ? Math.round(lo) : null,
      };
    });
    const data = { source: "open-meteo", date, days };
    cache.set(key, { at: Date.now(), data });
    return json(data);
  } catch {
    return json({ source: "error", date, days: nullDays(codes) });
  }
}
