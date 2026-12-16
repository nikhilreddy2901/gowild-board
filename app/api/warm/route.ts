import { NextRequest, NextResponse } from "next/server";
import { fetchRouteCached, peekRouteCache } from "@/lib/frontier";
import { SCAN_DESTINATIONS } from "@/lib/airports";
import { todayInChicago } from "@/lib/dates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Pre-warm crawler — FlyGoWild is fast because it serves a pre-crawled
 * database; this endpoint is how our bank gets pre-filled instead of
 * filling only on demand. Invoked by Vercel Cron (see vercel.json,
 * every 10 minutes) or manually with the secret header. Each run works
 * a bounded slice of the priority queue and banks results into the
 * shared fare cache (farecache/) via the exact same code paths the app
 * serves from — warmed data is real fetched data with real timestamps,
 * and the honest live/stale labels are untouched.
 *
 * PACING IS LAW: every fetch goes through fetchRouteCached → the
 * serial pacer in lib/frontier.ts, single-attempt, pacer-spaced. If
 * fetches start failing (DataDome wall heating up), the run backs off
 * and stops early instead of pushing through.
 *
 * Auth (any one): `x-warm-secret` matching WARM_SECRET (falling back
 * to NOTIFY_SECRET), `Authorization: Bearer <CRON_SECRET>` (Vercel
 * Cron's documented scheme when CRON_SECRET is set in the project), or
 * Vercel Cron's own `x-vercel-cron` invocation header. Secret values
 * are never logged or returned.
 */

const OWNER_ORIGINS = ["DFW", "ORD", "MDW"];
const HUB_ORIGINS = ["DEN", "ATL", "MCO", "LAS", "PHX"];
/** Skip routes banked fresher than this — with the 10-min cadence the
 *  priority bank stays minutes-old instead of hours-old. */
const SKIP_FRESH_MS = 5 * 60 * 1000;
const MAX_FETCHES_PER_RUN = 16;
const RUN_DEADLINE_MS = 42000;
const MAX_CONSECUTIVE_FAILURES = 3;
const STATE_KEY = "warmstate/state.json";
const BLOB_TIMEOUT_MS = 5000;

interface WarmItem {
  origin: string;
  destination: string;
  date: string;
}

interface WarmState {
  cursor: number;
  lastRunAt?: string;
  lastSummary?: Record<string, unknown>;
}

function addDays(base: string, n: number): string {
  const d = new Date(`${base}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * The priority queue, in warming order:
 *  A) owner origins (DFW/ORD/MDW) → all their destinations, today..+2
 *     (the GoWild day-before window — where the value lives)
 *  B) owner origins, +3..+7 days
 *  C) hub origins (DEN/ATL/MCO/LAS/PHX) → all destinations, today..+2
 *  D) hub origins +3..+7, then every origin +8..+14
 * Tier A is walked every run (fresh items skip cheaply via peek);
 * tiers B–D rotate via a persisted cursor so later slices get covered.
 */
function buildQueue(today: string): { tierA: WarmItem[]; rest: WarmItem[] } {
  const seen = new Set<string>();
  const push = (arr: WarmItem[], origin: string, offsets: number[]) => {
    for (const off of offsets) {
      const date = addDays(today, off);
      for (const destination of SCAN_DESTINATIONS[origin] ?? []) {
        const key = `${origin}|${destination}|${date}`;
        if (seen.has(key)) continue;
        seen.add(key);
        arr.push({ origin, destination, date });
      }
    }
  };
  const tierA: WarmItem[] = [];
  const rest: WarmItem[] = [];
  for (const o of OWNER_ORIGINS) push(tierA, o, [0, 1, 2]);
  for (const o of OWNER_ORIGINS) push(rest, o, [3, 4, 5, 6, 7]);
  for (const o of HUB_ORIGINS) push(rest, o, [0, 1, 2]);
  for (const o of HUB_ORIGINS) push(rest, o, [3, 4, 5, 6, 7]);
  for (const o of [...OWNER_ORIGINS, ...HUB_ORIGINS]) push(rest, o, [8, 9, 10, 11, 12, 13, 14]);
  return { tierA, rest };
}

function blobEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

async function readState(): Promise<WarmState> {
  if (!blobEnabled()) return { cursor: 0 };
  try {
    const { list } = await import("@vercel/blob");
    const { blobs } = await list({
      prefix: "warmstate/",
      abortSignal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
    });
    const b = blobs.find((x) => x.pathname === STATE_KEY);
    if (!b) return { cursor: 0 };
    const res = await fetch(b.url, {
      cache: "no-store",
      signal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
    });
    if (!res.ok) return { cursor: 0 };
    const s = (await res.json()) as WarmState;
    return { ...s, cursor: Number.isFinite(s?.cursor) ? s.cursor : 0 };
  } catch {
    return { cursor: 0 };
  }
}

async function writeState(state: WarmState): Promise<void> {
  if (!blobEnabled()) return;
  try {
    const { put } = await import("@vercel/blob");
    await put(STATE_KEY, JSON.stringify(state), {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      abortSignal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
    });
  } catch {
    /* state is an optimization — losing it only restarts rotation */
  }
}

function authorized(req: NextRequest): "ok" | "unconfigured" | "denied" {
  const warmSecret = process.env.WARM_SECRET || process.env.NOTIFY_SECRET;
  const cronSecret = process.env.CRON_SECRET;
  if (!warmSecret && !cronSecret) return "unconfigured";
  const x = req.headers.get("x-warm-secret");
  if (warmSecret && x && x === warmSecret) return "ok";
  const auth = req.headers.get("authorization");
  if (cronSecret && auth === `Bearer ${cronSecret}`) return "ok";
  // Vercel Cron invocation marker (used when CRON_SECRET isn't set in
  // the project; setting CRON_SECRET hardens this to the Bearer scheme).
  if (req.headers.get("x-vercel-cron") != null) return "ok";
  return "denied";
}

async function runWarm() {
  const startedAt = Date.now();
  const today = todayInChicago();
  const { tierA, rest } = buildQueue(today);
  const state = await readState();
  const startCursor = rest.length ? state.cursor % rest.length : 0;
  const rotated = rest.slice(startCursor).concat(rest.slice(0, startCursor));
  const queue = [...tierA, ...rotated];

  let processed = 0;
  let skippedFresh = 0;
  let warmed = 0;
  let failed = 0;
  let consecutiveFailures = 0;
  let aborted = false;
  let restConsumed = 0; // items of `rotated` fully processed (for cursor)

  for (let i = 0; i < queue.length; i++) {
    if (Date.now() - startedAt > RUN_DEADLINE_MS || warmed + failed >= MAX_FETCHES_PER_RUN) break;
    const item = queue[i];
    const inRest = i >= tierA.length;
    processed++;
    const peek = await peekRouteCache(item.origin, item.destination, item.date);
    if (peek && peek.ageMs < SKIP_FRESH_MS) {
      skippedFresh++;
      if (inRest) restConsumed++;
      continue;
    }
    try {
      const result = await fetchRouteCached(item.origin, item.destination, item.date, {
        fresh: true,
        attempts: 1,
        budgetMs: 15000,
        paceGapMs: 3000,
      });
      if (result.stale) {
        // Forced fetch failed and we fell back to old data — count it
        // as a failure for backoff purposes.
        failed++;
        consecutiveFailures++;
      } else {
        warmed++;
        consecutiveFailures = 0;
      }
    } catch {
      failed++;
      consecutiveFailures++;
    }
    if (inRest) restConsumed++;
    if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      aborted = true;
      break;
    }
  }

  const nextCursor = rest.length ? (startCursor + restConsumed) % rest.length : 0;
  const summary = {
    ok: true,
    ranAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    queueSize: queue.length,
    tierASize: tierA.length,
    processed,
    skippedFresh,
    warmed,
    failed,
    aborted,
    nextCursor,
  };
  await writeState({ cursor: nextCursor, lastRunAt: summary.ranAt, lastSummary: summary });
  return summary;
}

async function handle(req: NextRequest) {
  const auth = authorized(req);
  if (auth === "unconfigured") {
    return NextResponse.json(
      { error: "Warmer not configured (no WARM_SECRET / NOTIFY_SECRET / CRON_SECRET in env)." },
      { status: 503 },
    );
  }
  if (auth === "denied") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const summary = await runWarm();
  return NextResponse.json(summary);
}

export async function GET(req: NextRequest) {
  return handle(req);
}

export async function POST(req: NextRequest) {
  return handle(req);
}
