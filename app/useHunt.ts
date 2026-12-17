"use client";

import { useCallback, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type {
  DataSource, FaresResponse, MergedScan, RouteData, ScanEntry, ScanResponse, TaggedFlight,
} from "./types";
import { EVERYWHERE, fmtDate, placeKey, resolvePlaces } from "./helpers";
import type { ScanWindow } from "./components";

export interface HuntSnapshot {
  /** Origin place codes (airports / metros / [EVERYWHERE]). */
  origins: string[];
  /** Destination place codes, or null = Everywhere (the board). */
  destinations: string[] | null;
  date: string;
  window: ScanWindow;
  adt: number;
}

/** The destination list a hunt runs against: an empty list or one
 *  holding Everywhere means the Anywhere board (null). */
export function huntDestinations(destinations: string[]): string[] | null {
  return destinations.length === 0 || destinations.includes(EVERYWHERE) ? null : destinations;
}

type HuntForm = {
  origins: string[];
  destinations: string[] | null;
  date: string;
  window: ScanWindow;
  adt: number;
};

export interface HuntExtraGroup {
  date: string;
  scan?: MergedScan | null;
  route?: RouteData | null;
}

interface HuntIO {
  fetchScanForAirport: (o: string, d: string, adt?: number, fresh?: boolean) => Promise<ScanResponse>;
  fetchScanMerged: (oPlace: string | string[], d: string, fresh?: boolean, adt?: number) => Promise<MergedScan>;
  fetchRoute: (o: string, dst: string, d: string, fresh?: boolean, adt?: number) => Promise<FaresResponse>;
  fetchRoutePlace: (oPlace: string | string[], dPlace: string | string[], date: string, fresh?: boolean, adt?: number) => Promise<RouteData>;
  setScan: Dispatch<SetStateAction<MergedScan | null>>;
  setScanError: Dispatch<SetStateAction<string | null>>;
  setRouteData: Dispatch<SetStateAction<RouteData | null>>;
  setRouteError: Dispatch<SetStateAction<string | null>>;
  setRouteLoading: Dispatch<SetStateAction<boolean>>;
  setCalMonth: Dispatch<SetStateAction<string>>;
  setExpanded: Dispatch<SetStateAction<string | null>>;
  lastLoadAt: MutableRefObject<number>;
}

/**
 * Hunt engine: the One-way Hunt snapshot + progressive serial loading
 * with progress + window extras + stop. Extracted from page.tsx (deploy
 * CLI per-file argument cap); behaviour unchanged.
 */
export function useHuntEngine(io: HuntIO) {
  const [hunt, setHunt] = useState<HuntSnapshot | null>(null);
  const [huntExtra, setHuntExtra] = useState<HuntExtraGroup[]>([]);
  const [hunting, setHunting] = useState(false);
  const [scanProgress, setScanProgress] = useState<{ done: number; total: number } | null>(null);
  const huntTokenRef = useRef(0);
  const {
    fetchScanForAirport, fetchScanMerged, fetchRoute, fetchRoutePlace,
    setScan, setScanError, setRouteData, setRouteError, setRouteLoading,
    setCalMonth, setExpanded, lastLoadAt,
  } = io;

  /** Dates a window hunt covers besides the picked day (past days cut). */
  const huntExtraDates = (h: { date: string; window: ScanWindow }): string[] => {
    if (h.window === 0) return [];
    const today = fmtDate(new Date());
    const base = new Date(`${h.date}T12:00:00`);
    const dates: string[] = [];
    for (let off = -h.window; off <= h.window; off++) {
      if (off === 0) continue;
      const d = new Date(base);
      d.setDate(d.getDate() + off);
      const ds = fmtDate(d);
      if (ds >= today) dates.push(ds);
    }
    return dates.sort();
  };

  /** Window hunts: load the ±N neighbouring dates SERIALLY (pacer law)
   *  and stream each finished date group into state. */
  const loadHuntExtras = useCallback(
    async (
      h: HuntForm,
      fresh = false,
      token?: number,
      onUnit?: () => void,
    ) => {
      const dates = huntExtraDates(h);
      if (dates.length === 0) {
        setHuntExtra([]);
        return;
      }
      const myToken = token ?? ++huntTokenRef.current;
      setHuntExtra(dates.map((d) => ({ date: d, scan: null, route: null })));
      for (const d of dates) {
        if (huntTokenRef.current !== myToken) return; // stopped / superseded
        try {
          if (h.destinations) {
            const route = await fetchRoutePlace(h.origins, h.destinations, d, fresh, h.adt);
            if (huntTokenRef.current !== myToken) return;
            setHuntExtra((prev) => prev.map((g) => (g.date === d ? { ...g, route } : g)));
          } else {
            const scan = await fetchScanMerged(h.origins, d, fresh, h.adt);
            if (huntTokenRef.current !== myToken) return;
            setHuntExtra((prev) => prev.map((g) => (g.date === d ? { ...g, scan } : g)));
          }
        } catch {
          /* that date group stays empty — rendered as no data, not an error */
        }
        onUnit?.();
      }
    },
    [fetchRoutePlace, fetchScanMerged],
  );

  /**
   * Execute a Hunt: snapshot + PROGRESSIVE serial loading with a live
   * progress count (FlyGoWild's scanning UX). Board hunts stream in per
   * origin airport; route hunts per airport pair; window extras per
   * date. Stoppable via stopHunt (token bump) — partial results stay.
   */
  const executeHunt = useCallback(
    async (
      h: HuntForm,
      fresh = false,
    ) => {
      const token = ++huntTokenRef.current;
      setHunt(h);
      setCalMonth(h.date.slice(0, 7));
      setExpanded(null);
      setHuntExtra([]);
      // Multi-select fan-out: each side's list resolves to airports
      // (expandPlace per code, unioned, deduped; Everywhere = the full
      // catalogue). Board hunts merge across all origin airports; route
      // hunts merge all origin × destination pairs, serially.
      const members = resolvePlaces(h.origins);
      const pairs = h.destinations
        ? members.flatMap((o) => resolvePlaces(h.destinations!).map((d) => ({ o, d })))
        : [];
      const extraDates = huntExtraDates(h);
      const total =
        (h.destinations ? pairs.length : members.length) +
        extraDates.length * (h.destinations ? pairs.length : members.length);
      let done = 0;
      const bump = () => {
        done++;
        if (huntTokenRef.current === token) setScanProgress({ done, total });
      };
      setScanProgress({ done: 0, total });
      setHunting(true);
      try {
        if (!h.destinations) {
          setScan(null);
          setScanError(null);
          const entries: (ScanEntry & { origin: string })[] = [];
          const kinds = new Set<string>();
          let refreshing = false;
          let pendingCount = 0;
          let note: string | undefined;
          for (const o of members) {
            if (huntTokenRef.current !== token) return;
            try {
              const data = await fetchScanForAirport(o, h.date, h.adt, fresh);
              for (const e of data.entries) entries.push({ ...e, origin: o });
              refreshing = refreshing || Boolean(data.refreshing);
              pendingCount += data.pendingCount ?? 0;
              kinds.add(data.source);
              if (!note && data.note) note = data.note;
            } catch {
              kinds.add("error");
            }
            if (huntTokenRef.current !== token) return;
            const source: DataSource =
              entries.length === 0 && refreshing
                ? "error"
                : kinds.size === 1
                  ? (kinds.values().next().value as DataSource)
                  : "mixed";
            setScan({
              origin: placeKey(h.origins),
              date: h.date,
              source,
              note,
              entries: [...entries],
              refreshing,
              pendingCount,
              fetchedAt: new Date().toISOString(),
            });
            bump();
          }
          if (entries.length === 0 && kinds.size === 1 && kinds.has("error") && !refreshing) {
            setScanError("Couldn't load fares right now. Check your connection and try again.");
          }
        } else {
          setRouteData(null);
          setRouteError(null);
          setRouteLoading(true);
          const flights: TaggedFlight[] = [];
          const kinds = new Set<string>();
          let note: string | undefined;
          let okPairs = 0;
          for (const p of pairs) {
            if (huntTokenRef.current !== token) return;
            try {
              const r = await fetchRoute(p.o, p.d, h.date, fresh, h.adt);
              okPairs++;
              for (const f of r.flights) flights.push({ ...f, o: p.o, d: p.d });
              kinds.add(r.source);
              if (!note && r.note) note = r.note;
            } catch {
              kinds.add("error");
            }
            if (huntTokenRef.current !== token) return;
            const source: DataSource =
              kinds.size === 1 ? (kinds.values().next().value as DataSource) : "mixed";
            setRouteData({
              flights: [...flights],
              source,
              note,
              fetchedAt: new Date().toISOString(),
            });
            bump();
          }
          setRouteLoading(false);
          if (okPairs === 0) {
            setRouteData(null);
            setRouteError("Couldn't load this route — check your connection and try again.");
          }
        }
        await loadHuntExtras(h, fresh, token, bump);
      } finally {
        if (huntTokenRef.current === token) {
          setHunting(false);
          setScanProgress(null);
          lastLoadAt.current = Date.now();
        }
      }
    },
    [fetchScanForAirport, fetchRoute, loadHuntExtras],
  );

  /** Stop an in-flight hunt; whatever already landed stays on screen. */
  const stopHunt = useCallback(() => {
    huntTokenRef.current++;
    setHunting(false);
    setScanProgress(null);
    setRouteLoading(false);
  }, []);

  return { hunt, huntExtra, hunting, scanProgress, executeHunt, stopHunt, setHuntExtra };
}
