import { NextRequest, NextResponse } from "next/server";

/**
 * Sports schedules for the Sports mode, proxied from ESPN's public
 * scoreboard API (free, no key). Server-side so the client never
 * depends on third-party CORS, with a short memory cache to stay
 * polite. Returns normalized games; on any failure it answers with
 * source:"error" and an empty list — never fabricated games.
 */

export const dynamic = "force-dynamic";

const LEAGUES: Record<string, string> = {
  nba: "basketball/nba",
  nfl: "football/nfl",
  mlb: "baseball/mlb",
  nhl: "hockey/nhl",
};

const CACHE_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; data: unknown }>();

interface EspnTeam {
  homeAway?: string;
  team?: { displayName?: string; abbreviation?: string };
}
interface EspnEvent {
  id?: string;
  name?: string;
  date?: string;
  competitions?: {
    venue?: { fullName?: string; address?: { city?: string; state?: string } };
    competitors?: EspnTeam[];
  }[];
}

export async function GET(req: NextRequest) {
  const league = (req.nextUrl.searchParams.get("league") ?? "nba").toLowerCase();
  const date = req.nextUrl.searchParams.get("date") ?? "";
  const path = LEAGUES[league];
  if (!path || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "bad params" }, { status: 400 });
  }
  const key = `${league}|${date}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return NextResponse.json(hit.data);
  }
  try {
    const r = await fetch(
      `https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard?dates=${date.replace(/-/g, "")}`,
      { headers: { "User-Agent": "GoWildBoard/1.0 (personal fare board)" }, signal: AbortSignal.timeout(12000) },
    );
    if (!r.ok) throw new Error(`espn ${r.status}`);
    const j = (await r.json()) as { events?: EspnEvent[] };
    const games = (j.events ?? []).map((e) => {
      const comp = e.competitions?.[0] ?? {};
      const venue = comp.venue ?? {};
      return {
        id: e.id ?? "",
        name: e.name ?? "",
        startISO: e.date ?? "",
        venue: venue.fullName ?? "",
        city: venue.address?.city ?? "",
        state: venue.address?.state ?? "",
        teams: (comp.competitors ?? []).map((c) => ({
          home: c.homeAway === "home",
          name: c.team?.displayName ?? "",
          abbr: c.team?.abbreviation ?? "",
        })),
      };
    });
    const data = { league, date, games, source: "live", fetchedAt: new Date().toISOString() };
    cache.set(key, { at: Date.now(), data });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ league, date, games: [], source: "error" });
  }
}
