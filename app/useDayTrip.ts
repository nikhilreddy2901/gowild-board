"use client";

import { useCallback, useRef, useState } from "react";
import type { DataSource, FlightFare, MergedScan, RouteData } from "./types";
import { addDays, buildDayTripCombos, resolvePlaces, type DayCombo, type DayTripShape } from "./helpers";

export interface DayTripGroup {
  dest: string;
  city: string;
  combos: DayCombo[];
  /** Headline combined total: cheapest GoWild pair when one exists. */
  headline: number;
  gwHeadline: boolean;
  source: DataSource;
}

export interface DayTripRunInfo {
  origins: string[];
  date: string;
  returnDate: string;
  shape: DayTripShape;
  adt: number;
  source: DataSource;
  /** The board scan said fares are still being banked in the background. */
  refreshing: boolean;
  totalPairs: number;
}

interface DayTripIO {
  fetchScanMerged: (oPlace: string | string[], d: string, fresh?: boolean, adt?: number) => Promise<MergedScan>;
  fetchRoutePlace: (oPlace: string | string[], dPlace: string | string[], date: string, fresh?: boolean, adt?: number) => Promise<RouteData>;
}

const mergeSource = (kinds: Set<string>, fallback: DataSource): DataSource =>
  kinds.size === 0 ? fallback : kinds.size === 1 ? (kinds.values().next().value as DataSource) : "mixed";

/**
 * DayTripper discovery engine: from ONE origin, take the destination
 * set from the board scan for the Depart date (banked first), then —
 * SERIALLY, one destination at a time, through the existing route
 * loader (banked data first, server pacer underneath) — pull each
 * candidate's outbound + return fares and keep the destinations where
 * at least one pair fits the day shape. Groups stream in as they
 * qualify; nothing here adds a parallel or live-burst fetch path.
 */
export function useDayTripDiscovery(io: DayTripIO) {
  const { fetchScanMerged, fetchRoutePlace } = io;
  const [groups, setGroups] = useState<DayTripGroup[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<DayTripRunInfo | null>(null);
  const tokenRef = useRef(0);

  const stop = useCallback(() => {
    tokenRef.current++;
    setRunning(false);
    setProgress(null);
  }, []);

  const run = useCallback(
    async (
      origins: string[],
      date: string,
      shape: DayTripShape,
      adt: number,
      passes: (f: FlightFare) => boolean,
      fresh = false,
    ) => {
      const token = ++tokenRef.current;
      const returnDate = shape.returnMode === "next" ? addDays(date, 1) : date;
      setRunning(true);
      setError(null);
      setGroups([]);
      setInfo(null);
      setProgress(null);
      const kinds = new Set<string>();
      let totalPairs = 0;
      try {
        const scan = await fetchScanMerged(origins, date, fresh, adt);
        if (tokenRef.current !== token) return;
        kinds.add(scan.source);
        // Candidate destinations, in board order, deduped across the
        // origin airports; never the origin airports themselves.
        const own = new Set(resolvePlaces(origins));
        const seen = new Set<string>();
        const candidates: { dest: string; city: string }[] = [];
        for (const e of scan.entries) {
          if (own.has(e.destination) || seen.has(e.destination)) continue;
          seen.add(e.destination);
          candidates.push({ dest: e.destination, city: e.city });
        }
        setInfo({
          origins, date, returnDate, shape, adt,
          source: scan.source, refreshing: Boolean(scan.refreshing), totalPairs: 0,
        });
        setProgress({ done: 0, total: candidates.length });
        for (const c of candidates) {
          if (tokenRef.current !== token) return;
          try {
            const out = await fetchRoutePlace(origins, c.dest, date, fresh, adt);
            if (tokenRef.current !== token) return;
            const back = await fetchRoutePlace(c.dest, origins, returnDate, fresh, adt);
            if (tokenRef.current !== token) return;
            kinds.add(out.source);
            kinds.add(back.source);
            const combos = buildDayTripCombos(out.flights, back.flights, passes, shape, date);
            if (combos.length > 0) {
              totalPairs += combos.length;
              const gw = combos.find((x) => x.gwTotal != null);
              const group: DayTripGroup = {
                dest: c.dest,
                city: c.city,
                combos,
                headline: gw ? gw.gwTotal! : combos[0].total,
                gwHeadline: gw != null,
                source: mergeSource(new Set([out.source, back.source]), out.source),
              };
              setGroups((prev) =>
                [...prev, group].sort(
                  (a, b) =>
                    (a.gwHeadline ? 0 : 1) - (b.gwHeadline ? 0 : 1) || a.headline - b.headline,
                ),
              );
            }
          } catch {
            /* an unbanked/unloadable candidate simply doesn't qualify yet */
          }
          if (tokenRef.current === token) {
            setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
            setInfo((prev) =>
              prev ? { ...prev, source: mergeSource(kinds, prev.source), totalPairs } : prev,
            );
          }
        }
      } catch {
        if (tokenRef.current === token) {
          setError("Couldn't load the board for that day — check your connection and try again.");
        }
      } finally {
        if (tokenRef.current === token) {
          setRunning(false);
          setProgress(null);
        }
      }
    },
    [fetchScanMerged, fetchRoutePlace],
  );

  return { groups, running, progress, error, info, run, stop };
}
