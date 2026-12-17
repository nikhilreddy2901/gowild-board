"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MergedScan, RouteData } from "./types";
import type { HuntSnapshot } from "./useHunt";
import type { DayTripGroup, DayTripRunInfo } from "./useDayTrip";
import { fmtDate, placesLabel, type DayTripShape } from "./helpers";

/**
 * Hunt history (M8): every completed hunt (One-way board or route
 * hunt, DayTripper discovery) is logged locally so the History view
 * ("THE LOG") can show it and re-run it. Purely a client-side log —
 * localStorage only, entries pruned past 90 days, capped at 40.
 */

export interface HuntHistoryEntry {
  id: string;
  /** ISO timestamp of when the hunt finished. */
  at: string;
  mode: "oneway" | "daytripper";
  origins: string[];
  /** Place codes, or null = the Everywhere board. */
  destinations: string[] | null;
  date: string;
  adt: number;
  /** One-way scan window (± days); 0 for other modes. */
  window: number;
  /** DayTripper day shape (daytripper entries only). */
  shape?: DayTripShape;
  /** Total flight options the hunt surfaced (board: summed flight
   *  counts; route: flights returned; daytrip: pairings found). */
  optionsCount: number;
  /** Distinct destinations the hunt surfaced. */
  destCount: number;
  /** Display label, e.g. "266 results". */
  resultsLabel: string;
  /** One-line summary of the hunt for the log card. */
  summary: string;
}

const HISTORY_KEY = "gowild-board-history-v1";
const COUNTER_KEY = "gowild-board-hunts-v1";
const MAX_ENTRIES = 40;
const MAX_AGE_MS = 90 * 24 * 3600 * 1000;

const prune = (list: HuntHistoryEntry[]): HuntHistoryEntry[] => {
  const cutoff = Date.now() - MAX_AGE_MS;
  return list
    .filter((e) => Date.parse(e.at) >= cutoff)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, MAX_ENTRIES);
};

export function useHuntHistory() {
  const [entries, setEntries] = useState<HuntHistoryEntry[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as HuntHistoryEntry[];
        if (Array.isArray(parsed)) {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setEntries(prune(parsed));
        }
      }
    } catch {
      /* storage unavailable — the log just stays empty */
    }
  }, []);

  const record = useCallback((entry: HuntHistoryEntry) => {
    setEntries((prev) => {
      // Auto-refresh re-runs the current hunt snapshot (focus / pull-to-
      // refresh): collapse a re-run of the identical hunt within 10
      // minutes into the newest entry instead of flooding the log.
      const sig = (e: HuntHistoryEntry) =>
        [e.mode, e.origins.join(","), (e.destinations ?? []).join(","), e.date, e.adt].join("|");
      const rest =
        prev.length > 0 && sig(prev[0]) === sig(entry) && Date.now() - Date.parse(prev[0].at) < 10 * 60 * 1000
          ? prev.slice(1)
          : prev;
      const next = prune([entry, ...rest.filter((e) => e.id !== entry.id)]);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  return { entries, record };
}

/**
 * Per-day hunt counter (M8): a plain local tally of hunts executed
 * today, shown in Profile's usage rows. It is a count, not a quota —
 * nothing anywhere locks or limits hunts.
 */
export function useHuntCounter() {
  const [huntsToday, setHuntsToday] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(COUNTER_KEY);
      if (raw) {
        const s = JSON.parse(raw) as { day?: string; count?: number };
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (s.day === fmtDate(new Date()) && typeof s.count === "number") setHuntsToday(s.count);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const bump = useCallback(() => {
    const today = fmtDate(new Date());
    setHuntsToday((prev) => {
      let base = prev;
      try {
        const raw = localStorage.getItem(COUNTER_KEY);
        const s = raw ? (JSON.parse(raw) as { day?: string; count?: number }) : null;
        base = s && s.day === today && typeof s.count === "number" ? s.count : 0;
        localStorage.setItem(COUNTER_KEY, JSON.stringify({ day: today, count: base + 1 }));
      } catch {
        /* ignore */
      }
      return base + 1;
    });
  }, []);

  return { huntsToday, bump };
}

/** Build the log entry for a finished One-way hunt from its results. */
export function buildOneWayEntry(
  hunt: HuntSnapshot,
  scan: MergedScan | null,
  routeData: RouteData | null,
): HuntHistoryEntry {
  let optionsCount = 0;
  let destCount = 0;
  if (hunt.destinations) {
    const flights = routeData?.flights ?? [];
    optionsCount = flights.length;
    destCount = new Set(flights.map((f) => f.d)).size;
  } else {
    const list = scan?.entries ?? [];
    optionsCount = list.reduce((n, e) => n + e.flightCount, 0);
    destCount = list.length;
  }
  const routeLine = `${placesLabel(hunt.origins)} → ${
    hunt.destinations ? placesLabel(hunt.destinations) : "Everywhere"
  }`;
  return {
    id: `h${Date.now()}`,
    at: new Date().toISOString(),
    mode: "oneway",
    origins: hunt.origins,
    destinations: hunt.destinations,
    date: hunt.date,
    adt: hunt.adt,
    window: hunt.window,
    optionsCount,
    destCount,
    resultsLabel: `${optionsCount} result${optionsCount === 1 ? "" : "s"}`,
    summary: routeLine,
  };
}

/**
 * Recorder: when a hunt's running flag falls, log it once with the
 * results on screen at that moment. Lives here so page.tsx only wires
 * it up in one line.
 */
export function useHuntRecorder(args: {
  hunting: boolean;
  hunt: HuntSnapshot | null;
  scan: MergedScan | null;
  routeData: RouteData | null;
  dtRunning: boolean;
  dtInfo: DayTripRunInfo | null;
  dtGroups: DayTripGroup[];
  record: (e: HuntHistoryEntry) => void;
}) {
  const { hunting, hunt, scan, routeData, dtRunning, dtInfo, dtGroups, record } = args;
  const prevHunting = useRef(false);
  useEffect(() => {
    if (prevHunting.current && !hunting && hunt) record(buildOneWayEntry(hunt, scan, routeData));
    prevHunting.current = hunting;
  }, [hunting, hunt, scan, routeData, record]);
  const prevDt = useRef(false);
  useEffect(() => {
    if (prevDt.current && !dtRunning && dtInfo) record(buildDayTripEntry(dtInfo, dtGroups));
    prevDt.current = dtRunning;
  }, [dtRunning, dtInfo, dtGroups, record]);
}

/** Build the log entry for a finished DayTripper discovery run. */
export function buildDayTripEntry(
  info: DayTripRunInfo,
  groups: DayTripGroup[],
): HuntHistoryEntry {
  return {
    id: `h${Date.now()}`,
    at: new Date().toISOString(),
    mode: "daytripper",
    origins: info.origins,
    destinations: null,
    date: info.date,
    adt: info.adt,
    window: 0,
    shape: info.shape,
    optionsCount: info.totalPairs,
    destCount: groups.length,
    resultsLabel: `${info.totalPairs} pairing${info.totalPairs === 1 ? "" : "s"}`,
    summary: `${placesLabel(info.origins)} → Day trips`,
  };
}
