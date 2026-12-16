"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { expandPlace, isMetro, metroOf } from "@/lib/airports";
import { isPeakDay } from "@/lib/peakDays";
import type {
  CalendarDay, CalendarResponse, DataSource, FareClass, FaresResponse, FlightFare, MergedScan,
  GameInfo, McLeg, RouteData, ScanEntry, ScanResponse, TaggedFlight, ViewMode, Watch, WatchDraft, WatchStatus,
} from "./types";
import {
  clockTime, durationMinutes, fmtDate, fmtMinutes, gamePlaces, moneyWhole, placeCityLine, prettyDate,
  sourceShort, timeToMinutes, tzForPlace, zonedDateMinutes,
} from "./helpers";
import {
  AlertsBanner, AirportPicker, BellIcon, CalendarPanel, DayTripCombo, DestCard, FlightCard, NotifyPanel,
  RangeWindow, RefreshIcon, SwapIcon, WatchCard, WatchRuleFields, WatchSheet, usePushStatus,
} from "./components";

/** Search modes (tabs mirror the reference's Hunt modes; every tab
 *  here is a working mode, never decoration). */
const VIEW_MODES: { key: ViewMode; label: string }[] = [
  { key: "oneway", label: "One-way" },
  { key: "daytripper", label: "DayTripper" },
  { key: "routefinder", label: "Route Finder" },
  { key: "calendar", label: "Calendar" },
  { key: "multicity", label: "Multi-City" },
  { key: "sports", label: "Sports" },
];

const ALL_FARE_CLASSES: FareClass[] = ["standard", "den", "gowild"];

const DEFAULT_WATCH: Pick<WatchDraft, "maxPrice" | "nonstopOnly" | "departAfter"> = {
  maxPrice: 50,
  nonstopOnly: true,
  departAfter: 510, // After 8:30 AM — his standing rule
};

const UI_STORAGE_KEY = "gowild-board-ui-v1";

/* ---------------- Main ---------------- */

export default function Home() {
  const todayStr = useMemo(() => fmtDate(new Date()), []);
  const [origin, setOrigin] = useState("DFW");
  const [destination, setDestination] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("oneway");
  const [date, setDate] = useState(() => fmtDate(new Date(Date.now() + 24 * 3600 * 1000)));
  const [calMonth, setCalMonth] = useState(() => date.slice(0, 7));
  const [restored, setRestored] = useState(false);

  const [scan, setScan] = useState<MergedScan | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const [routeData, setRouteData] = useState<RouteData | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const [calendar, setCalendar] = useState<CalendarResponse | null>(null);
  const [calLoading, setCalLoading] = useState(false);
  const [calError, setCalError] = useState<string | null>(null);

  const [nonstopOnly, setNonstopOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  /** Departure / arrival time-of-day windows (minutes after midnight,
   *  0..1439; the full range means "any time"). */
  const [departWindow, setDepartWindow] = useState<[number, number]>([0, 1439]);
  const [arriveWindow, setArriveWindow] = useState<[number, number]>([0, 1439]);
  /** Fare classes the results must offer at least one of (all = off). */
  const [fareClasses, setFareClasses] = useState<FareClass[]>(ALL_FARE_CLASSES);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortBy, setSortBy] = useState<"price" | "earliest" | "shortest">("price");

  const [picker, setPicker] = useState<
    "origin" | "dest" | "nw-origin" | "nw-dest" | "mc-origin" | "mc-dest" | null
  >(null);
  /* DayTripper state */
  const [dayTrip, setDayTrip] = useState<{ out: RouteData; back: RouteData } | null>(null);
  const [dayTripLoading, setDayTripLoading] = useState(false);
  const [dayTripError, setDayTripError] = useState<string | null>(null);
  /* Multi-City state */
  const [mcLegs, setMcLegs] = useState<McLeg[]>([]);
  const [mcLegIndex, setMcLegIndex] = useState(0);
  const [mcResults, setMcResults] = useState<(RouteData | null)[] | null>(null);
  const [mcLoading, setMcLoading] = useState(false);
  /* Sports state */
  const [league, setLeague] = useState("nba");
  const [games, setGames] = useState<GameInfo[] | null>(null);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError] = useState<string | null>(null);
  const [selectedGame, setSelectedGame] = useState<GameInfo | null>(null);
  const [gameFlights, setGameFlights] = useState<{
    tipDate: string;
    list: { f: TaggedFlight; atVenue: number; before: number }[];
  } | null>(null);
  const [gameLoading, setGameLoading] = useState(false);
  const [gameNote, setGameNote] = useState<string | null>(null);
  const [alertDraft, setAlertDraft] = useState<WatchDraft | null>(null);
  const [alertError, setAlertError] = useState<string | null>(null);
  const [newDraft, setNewDraft] = useState<WatchDraft | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [savingWatch, setSavingWatch] = useState(false);

  const [watches, setWatches] = useState<Watch[]>([]);
  const [watchStatus, setWatchStatus] = useState<Record<string, WatchStatus>>({});
  const [watchesLoaded, setWatchesLoaded] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [online, setOnline] = useState(true);

  const push = usePushStatus();

  const scanCache = useRef(new Map<string, MergedScan>());
  const routeCache = useRef(new Map<string, FaresResponse>());
  const placeCache = useRef(new Map<string, RouteData>());
  const scanTokenRef = useRef(0);
  const calCache = useRef(new Map<string, CalendarResponse>());
  const lastLoadAt = useRef(0);
  const calTokenRef = useRef(0);
  // Instant-first re-poll bookkeeping: the cache key a one-shot re-poll has
  // already been spent on, so a still-refreshing response can't loop.
  const scanRepolledFor = useRef<string | null>(null);
  const calRepolledFor = useRef<string | null>(null);

  const days = useMemo(() => {
    const out: { value: string; dow: string; dom: number; mon: string; label: string }[] = [];
    const now = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      out.push({
        value: fmtDate(d),
        dow: d.toLocaleDateString("en-US", { weekday: "short" }),
        dom: d.getDate(),
        mon: d.toLocaleDateString("en-US", { month: "short" }),
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      });
    }
    return out;
  }, []);

  /* ---------- persistence (UX P1-1) ---------- */

  // Restore-on-mount from localStorage is a one-shot external read; the
  // setState calls are intentional (avoids hydration mismatch vs lazy init).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(UI_STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw) as Partial<{
          origin: string;
          destination: string | null;
          date: string;
          viewMode: ViewMode;
          nonstopOnly: boolean;
          maxPrice: number | null;
          /** Legacy single-bound departure filter — migrated into the
           *  departure window's lower bound on restore. */
          departAfter: number | null;
          departWindow: [number, number];
          arriveWindow: [number, number];
          fareClasses: FareClass[];
          sortBy: "price" | "earliest" | "shortest";
        }>;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (s.origin) setOrigin(s.origin);
        if (s.viewMode && VIEW_MODES.some((m) => m.key === s.viewMode)) setViewMode(s.viewMode);
        if (s.destination !== undefined) setDestination(s.destination);
        if (s.date && s.date >= fmtDate(new Date())) setDate(s.date);
        if (typeof s.nonstopOnly === "boolean") setNonstopOnly(s.nonstopOnly);
        if (s.maxPrice !== undefined) setMaxPrice(s.maxPrice);
        if (Array.isArray(s.departWindow)) setDepartWindow(s.departWindow);
        else if (s.departAfter != null) setDepartWindow([s.departAfter, 1439]);
        if (Array.isArray(s.arriveWindow)) setArriveWindow(s.arriveWindow);
        if (Array.isArray(s.fareClasses) && s.fareClasses.length > 0) setFareClasses(s.fareClasses);
        if (s.sortBy) setSortBy(s.sortBy);
      }
    } catch {
      /* storage unavailable — defaults stand */
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem(
        UI_STORAGE_KEY,
        JSON.stringify({
          origin,
          destination,
          date,
          viewMode,
          nonstopOnly,
          maxPrice,
          departWindow,
          arriveWindow,
          fareClasses,
          sortBy,
        }),
      );
    } catch {
      /* ignore */
    }
  }, [restored, origin, destination, date, viewMode, nonstopOnly, maxPrice, departWindow, arriveWindow, fareClasses, sortBy]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  /* ---------- data loaders ---------- */

  /**
   * Board scan for a PLACE (airport or metro). Metro fan-out is SERIAL:
   * one member airport's scan at a time, never a parallel burst — each
   * scan is banked-cache-first on the server, and the underlying Frontier
   * fetches stay under the serial pacer. Entries keep their ACTUAL
   * origin airport.
   */
  const loadScan = useCallback(async (oPlace: string, d: string, fresh = false) => {
    const key = `${oPlace}|${d}`;
    if (!fresh && scanCache.current.has(key)) {
      setScan(scanCache.current.get(key)!);
      setScanError(null);
      return;
    }
    if (fresh) scanRepolledFor.current = null; // a manual refresh earns a new re-poll
    const token = ++scanTokenRef.current;
    setScanLoading(true);
    setScanError(null);
    try {
      const entries: (ScanEntry & { origin: string })[] = [];
      let refreshing = false;
      let pendingCount = 0;
      let note: string | undefined;
      let fetchedAt = new Date().toISOString();
      const kinds = new Set<string>();
      for (const o of expandPlace(oPlace)) {
        const res = await fetch(`/api/scan?origin=${o}&date=${d}${fresh ? "&fresh=1" : ""}`);
        if (!res.ok) {
          kinds.add("error");
          continue;
        }
        const data = (await res.json()) as ScanResponse;
        for (const e of data.entries) entries.push({ ...e, origin: o });
        refreshing = refreshing || Boolean(data.refreshing);
        pendingCount += data.pendingCount ?? 0;
        kinds.add(data.source);
        if (!note && data.note) note = data.note;
        fetchedAt = data.fetchedAt;
      }
      if (scanTokenRef.current !== token) return; // a newer board won
      if (entries.length === 0 && kinds.size === 1 && kinds.has("error") && !refreshing) {
        throw new Error("scan failed");
      }
      const source: DataSource =
        entries.length === 0 && refreshing
          ? "error" // nothing banked yet; UI renders the loading state
          : kinds.size === 1
            ? (kinds.values().next().value as DataSource)
            : "mixed";
      const merged: MergedScan = {
        origin: oPlace,
        date: d,
        source,
        note,
        entries,
        refreshing,
        pendingCount,
        fetchedAt,
      };
      scanCache.current.set(key, merged);
      setScan(merged);
      lastLoadAt.current = Date.now();
    } catch {
      if (scanTokenRef.current === token) {
        setScanError("Couldn't load fares right now. Check your connection and try again.");
      }
    } finally {
      if (scanTokenRef.current === token) setScanLoading(false);
    }
  }, []);

  const fetchRoute = useCallback(
    async (o: string, dst: string, d: string, fresh = false): Promise<FaresResponse> => {
      const key = `${o}|${dst}|${d}`;
      if (!fresh && routeCache.current.has(key)) return routeCache.current.get(key)!;
      const res = await fetch(
        `/api/fares?origin=${o}&destination=${dst}&date=${d}${fresh ? "&fresh=1" : ""}`,
      );
      if (!res.ok) throw new Error("route load failed");
      const data = (await res.json()) as FaresResponse;
      routeCache.current.set(key, data);
      return data;
    },
    [],
  );

  /**
   * Route fares for a PLACE pair (either side may be a metro). Fan-out
   * is SERIAL — one airport pair at a time — and every flight is tagged
   * with its actual origin/destination airports.
   */
  const fetchRoutePlace = useCallback(
    async (oPlace: string, dPlace: string, date: string, fresh = false): Promise<RouteData> => {
      const key = `${oPlace}|${dPlace}|${date}`;
      if (!fresh && placeCache.current.has(key)) return placeCache.current.get(key)!;
      const flights: TaggedFlight[] = [];
      const kinds = new Set<string>();
      let note: string | undefined;
      let fetchedAt: string | undefined;
      let okPairs = 0;
      for (const o of expandPlace(oPlace)) {
        for (const dst of expandPlace(dPlace)) {
          try {
            const r = await fetchRoute(o, dst, date, fresh);
            okPairs++;
            for (const f of r.flights) flights.push({ ...f, o, d: dst });
            kinds.add(r.source);
            if (!note && r.note) note = r.note;
            if (r.fetchedAt) fetchedAt = r.fetchedAt;
          } catch {
            kinds.add("error");
          }
        }
      }
      if (okPairs === 0) throw new Error("route load failed");
      const source: DataSource =
        kinds.size === 1 ? (kinds.values().next().value as DataSource) : "mixed";
      const merged: RouteData = { flights, source, note, fetchedAt };
      placeCache.current.set(key, merged);
      return merged;
    },
    [fetchRoute],
  );

  const loadRouteView = useCallback(
    async (o: string, dst: string, d: string, fresh = false) => {
      const key = `${o}|${dst}|${d}`;
      if (!fresh && placeCache.current.has(key)) {
        setRouteData(placeCache.current.get(key)!);
        setRouteError(null);
        return;
      }
      setRouteLoading(true);
      setRouteError(null);
      try {
        const data = await fetchRoutePlace(o, dst, d, fresh);
        setRouteData(data);
        lastLoadAt.current = Date.now();
      } catch {
        // Real error state (UX P1-7) — never a fabricated empty result.
        setRouteData(null);
        setRouteError("Couldn't load this route — check your connection and try again.");
      } finally {
        setRouteLoading(false);
      }
    },
    [fetchRoutePlace],
  );

  /** DayTripper: both directions for the same date, fetched serially
   *  through the shared place cache/pacer. */
  const loadDayTrip = useCallback(
    async (o: string, dst: string, d: string) => {
      setDayTripLoading(true);
      setDayTripError(null);
      try {
        const out = await fetchRoutePlace(o, dst, d);
        const back = await fetchRoutePlace(dst, o, d);
        setDayTrip({ out, back });
      } catch {
        setDayTrip(null);
        setDayTripError("Couldn't load day-trip fares — check your connection and try again.");
      } finally {
        setDayTripLoading(false);
      }
    },
    [fetchRoutePlace],
  );

  /**
   * Month calendar for a PLACE pair (either side may be a metro). Pairs
   * are fetched SERIALLY and merged per day: the day's price is the
   * cheapest GoWild across the member airports, with the status of the
   * pair that produced it (honest labels survive the merge).
   */
  const loadCalendar = useCallback(
    async (oPlace: string, dPlace: string, month: string, fresh = false) => {
      const key = `${oPlace}|${dPlace}|${month}`;
      if (!fresh && calCache.current.has(key)) {
        calTokenRef.current++;
        setCalendar(calCache.current.get(key)!);
        setCalError(null);
        setCalLoading(false);
        return;
      }
      if (fresh) calRepolledFor.current = null; // a manual refresh earns a new re-poll
      const token = ++calTokenRef.current;
      setCalLoading(true);
      setCalError(null);
      try {
        const perPair: CalendarResponse[] = [];
        for (const o of expandPlace(oPlace)) {
          for (const dst of expandPlace(dPlace)) {
            const res = await fetch(
              `/api/calendar?origin=${o}&destination=${dst}&month=${month}${fresh ? "&fresh=1" : ""}`,
            );
            if (!res.ok) throw new Error("calendar failed");
            perPair.push((await res.json()) as CalendarResponse);
          }
        }
        if (calTokenRef.current !== token) return; // a newer month won the race
        const byDate = new Map<string, CalendarDay[]>();
        for (const p of perPair) {
          for (const day of p.days) {
            const arr = byDate.get(day.date) ?? [];
            arr.push(day);
            byDate.set(day.date, arr);
          }
        }
        const rank = (s: CalendarDay["status"]) =>
          s === "ok" ? 0 : s === "stale" ? 1 : s === "seed" ? 2 : s === "pending" ? 3 : 4;
        const days: CalendarDay[] = [...byDate.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, cands]) => {
            const withGw = cands
              .filter((c) => c.bestGoWild != null)
              .sort((a, b) => (a.bestGoWild ?? Infinity) - (b.bestGoWild ?? Infinity));
            const chosen =
              withGw[0] ??
              [...cands].sort(
                (a, b) => rank(a.status) - rank(b.status) || b.flightCount - a.flightCount,
              )[0];
            return {
              date,
              bestGoWild: chosen.bestGoWild,
              bestGoWildSeats: chosen.bestGoWildSeats,
              flightCount: cands.reduce((n, c) => n + c.flightCount, 0),
              status: chosen.status,
            };
          });
        const kinds = new Set(
          days.filter((d) => d.status !== "past").map((d) => d.status),
        );
        const source =
          kinds.size === 0 || (kinds.size === 1 && kinds.has("ok"))
            ? "live"
            : kinds.size === 1 && kinds.has("seed")
              ? "seed"
              : kinds.size === 1 && kinds.has("stale")
                ? "stale"
                : "mixed";
        const merged: CalendarResponse = {
          origin: oPlace,
          destination: dPlace,
          month,
          source,
          days,
          refreshing: perPair.some((p) => p.refreshing),
          pendingCount: days.filter((d) => d.status === "pending").length,
          fetchedAt: perPair[perPair.length - 1]?.fetchedAt ?? new Date().toISOString(),
        };
        calCache.current.set(key, merged);
        setCalendar(merged);
        lastLoadAt.current = Date.now();
      } catch {
        if (calTokenRef.current !== token) return;
        setCalError("Couldn't load this month's prices. Try again.");
      } finally {
        if (calTokenRef.current === token) setCalLoading(false);
      }
    },
    [],
  );

  /* ---------- watches ---------- */

  /** Does this flight satisfy the watch's own rules (P0-3)? */
  const flightPassesWatch = useCallback((f: FlightFare, w: Watch): boolean => {
    if (w.nonstopOnly && f.stops !== 0) return false;
    if (w.departAfter != null) {
      const mins = timeToMinutes(f.departISO, f.departTime);
      if (mins == null || mins < w.departAfter) return false;
    }
    return true;
  }, []);

  const checkWatches = useCallback(
    async (list: Watch[], fresh = false) => {
      const today = fmtDate(new Date());
      // Sequential on purpose: metro traps fan out to several airport
      // pairs, and fan-out fetches stay serial (the server pacer is the
      // hard law for Frontier traffic; this keeps our own calls in line
      // too). Most checks are cache hits, so serial is fast in practice.
      for (const w of list) {
        if (w.date < today) {
          setWatchStatus((s) => ({ ...s, [w.id]: { kind: "past" } }));
          continue;
        }
        setWatchStatus((s) =>
          s[w.id]?.kind === "hit" || s[w.id]?.kind === "watching"
            ? s
            : { ...s, [w.id]: { kind: "checking" } },
        );
        const checkedAt = new Date().toISOString();
        let anyData = false;
        let anyLive = false;
        let best: FlightFare | null = null;
        try {
          for (const o of expandPlace(w.originMetro ?? w.origin)) {
            for (const dst of expandPlace(w.destinationMetro ?? w.destination)) {
              const data = await fetchRoute(o, dst, w.date, fresh);
              if (data.source === "error") continue;
              anyData = true;
              // QA Bug 3: a HIT may only come from LIVE data. Seed or
              // stale prices are "last verified" — they can never fire.
              if (data.source !== "live") continue;
              anyLive = true;
              const gw = data.flights.filter(
                (f) => f.goWild != null && flightPassesWatch(f, w),
              );
              for (const f of gw) {
                if (!best || (f.goWild ?? Infinity) < (best.goWild ?? Infinity)) best = f;
              }
            }
          }
        } catch {
          /* handled by anyData below */
        }
        if (!anyData) {
          setWatchStatus((s) => ({ ...s, [w.id]: { kind: "error", checkedAt } }));
          continue;
        }
        const hit =
          anyLive && best && best.goWild != null && best.goWild <= w.maxPrice ? best : null;
        setWatchStatus((s) => ({
          ...s,
          [w.id]: hit
            ? { kind: "hit", checkedAt, price: hit.goWild!, seats: hit.goWildSeats }
            : { kind: "watching", checkedAt, unverified: !anyLive },
        }));
      }
    },
    [fetchRoute, flightPassesWatch],
  );

  const loadWatches = useCallback(
    async (fresh = false) => {
      try {
        const res = await fetch("/api/watches");
        if (!res.ok) throw new Error("watches failed");
        const data = (await res.json()) as { watches: Watch[] };
        const today = fmtDate(new Date());
        const current = data.watches.filter((w) => w.date >= today);
        // Past watches are dead weight (UX P1-5): drop them server-side too.
        for (const w of data.watches) {
          if (w.date < today) {
            void fetch(`/api/watches?id=${encodeURIComponent(w.id)}`, { method: "DELETE" }).catch(
              () => {},
            );
          }
        }
        setWatches(current);
        setWatchesLoaded(true);
        void checkWatches(current, fresh);
      } catch {
        setWatchesLoaded(true);
      }
    },
    [checkWatches],
  );

  /** POST a watch; an identical route+date watch is replaced, not duplicated (P2-7).
   *  Drafts carry PLACE codes; a metro translates to its primary member
   *  airport + the metro field, per the API's backward-compatible shape. */
  const postWatch = useCallback(
    async (draft: WatchDraft): Promise<boolean> => {
      const dupe = watches.find(
        (w) =>
          (w.originMetro ?? w.origin) === draft.origin &&
          (w.destinationMetro ?? w.destination) === draft.destination &&
          w.date === draft.date,
      );
      if (dupe) {
        await fetch(`/api/watches?id=${encodeURIComponent(dupe.id)}`, { method: "DELETE" }).catch(
          () => {},
        );
      }
      const toApi = (place: string) =>
        isMetro(place)
          ? { code: metroOf(place)!.members[0], metro: place }
          : { code: place, metro: undefined };
      const o = toApi(draft.origin);
      const d = toApi(draft.destination);
      const res = await fetch("/api/watches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin: o.code,
          destination: d.code,
          ...(o.metro ? { originMetro: o.metro } : {}),
          ...(d.metro ? { destinationMetro: d.metro } : {}),
          date: draft.date,
          maxPrice: draft.maxPrice,
          nonstopOnly: draft.nonstopOnly,
          departAfter: draft.departAfter,
        }),
      });
      return res.ok;
    },
    [watches],
  );

  const saveAlertWatch = useCallback(async () => {
    if (!alertDraft) return;
    setSavingWatch(true);
    setAlertError(null);
    try {
      const ok = await postWatch(alertDraft);
      if (!ok) throw new Error("save failed");
      setAlertDraft(null);
      await loadWatches();
    } catch {
      // UX P1-2: say so, in the sheet, and keep it open for a retry.
      setAlertError("Couldn't save — check your connection and try again.");
    } finally {
      setSavingWatch(false);
    }
  }, [alertDraft, postWatch, loadWatches]);

  const saveNewWatch = useCallback(async () => {
    if (!newDraft) return;
    setSavingWatch(true);
    setNewError(null);
    try {
      const ok = await postWatch(newDraft);
      if (!ok) throw new Error("save failed");
      setNewDraft(null);
      await loadWatches();
    } catch {
      setNewError("Couldn't save — check your connection and try again.");
    } finally {
      setSavingWatch(false);
    }
  }, [newDraft, postWatch, loadWatches]);

  const deleteWatchById = useCallback(
    async (id: string) => {
      setWatches((w) => w.filter((x) => x.id !== id));
      try {
        await fetch(`/api/watches?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      } catch {
        void loadWatches();
      }
    },
    [loadWatches],
  );

  /* ---------- effects ---------- */

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadWatches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Board scan is deferred until watches + restored state are in (UX P1-10),
  // so first paint is the user's job, not a 50-city board.
  useEffect(() => {
    if (!restored || !watchesLoaded) return;
    if (!destination) {
      void loadScan(origin, date);
    }
  }, [restored, watchesLoaded, origin, date, destination, loadScan]);

  useEffect(() => {
    if (!restored) return;
    if (destination) {
      void loadRouteView(origin, destination, date);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (calMonth !== date.slice(0, 7)) setCalMonth(date.slice(0, 7));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, origin, destination, date, loadRouteView]);

  // DayTripper loads when the mode is active and a destination is set.
  useEffect(() => {
    if (!restored || viewMode !== "daytripper" || !destination) return;
    void loadDayTrip(origin, destination, date);
  }, [restored, viewMode, origin, destination, date, loadDayTrip]);

  // Sports: load the day's schedule when the mode/league/date changes.
  useEffect(() => {
    if (viewMode !== "sports") return;
    let cancelled = false;
    setGamesLoading(true);
    setGamesError(null);
    setSelectedGame(null);
    setGameFlights(null);
    setGameNote(null);
    fetch(`/api/games?league=${league}&date=${date}`)
      .then((r) => r.json())
      .then((j: { source?: string; games?: GameInfo[] }) => {
        if (cancelled) return;
        if (j.source === "error") {
          setGamesError("Couldn't load the schedule right now — try again in a bit.");
          setGames([]);
        } else {
          setGames(j.games ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGamesError("Couldn't load the schedule right now — try again in a bit.");
          setGames([]);
        }
      })
      .finally(() => {
        if (!cancelled) setGamesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewMode, league, date]);

  /** Sports: find flights from the origin place that land at the
   *  game's city with at least a 45-minute venue transfer before
   *  tip-off (venue-local times throughout). Serial per place. */
  const selectGame = async (g: GameInfo) => {
    setSelectedGame(g);
    setGameFlights(null);
    setGameNote(null);
    setGameLoading(true);
    const places = gamePlaces(g.city);
    if (places.length === 0) {
      setGameNote("No Frontier airport in our list serves that venue's city yet.");
      setGameLoading(false);
      return;
    }
    const tip = zonedDateMinutes(g.startISO, tzForPlace(places[0]));
    if (!tip) {
      setGameLoading(false);
      return;
    }
    const list: { f: TaggedFlight; atVenue: number; before: number }[] = [];
    for (const place of places) {
      try {
        const rd = await fetchRoutePlace(origin, place, tip.date);
        for (const f of rd.flights) {
          if (!flightPasses(f)) continue;
          if (f.arriveISO.slice(0, 10) !== tip.date) continue;
          const arr = timeToMinutes(f.arriveISO, f.arriveTime);
          if (arr == null) continue;
          const atVenue = arr + 45;
          if (atVenue > tip.minutes) continue;
          list.push({ f, atVenue, before: tip.minutes - atVenue });
        }
      } catch {
        /* try the next candidate place */
      }
    }
    list.sort((a, b) => (a.f.goWild ?? Infinity) - (b.f.goWild ?? Infinity));
    setGameFlights({ tipDate: tip.date, list });
    setGameLoading(false);
  };

  // Seed the Multi-City chain from the current search the first time
  // the mode is opened.
  useEffect(() => {
    if (viewMode !== "multicity" || mcLegs.length > 0) return;
    const plus2 = fmtDate(new Date(Date.now() + 2 * 86400000));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMcLegs([
      { origin, destination: destination ?? "", date },
      { origin: destination ?? "", destination: "", date: plus2 },
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  useEffect(() => {
    if (!restored) return;
    if (destination) void loadCalendar(origin, destination, calMonth);
  }, [restored, origin, destination, calMonth, loadCalendar]);

  // Instant-first re-poll (board): the server answered from banked data and
  // is revalidating in the background. Poll the same endpoint ONCE after
  // ~9s to pick up whatever banked meanwhile, updating in place. The
  // scanRepolledFor mark makes it one-shot per board — no polling loop.
  useEffect(() => {
    if (!scan) return;
    if (!scan.refreshing) {
      scanRepolledFor.current = null;
      return;
    }
    const key = `${scan.origin}|${scan.date}`;
    if (scanRepolledFor.current === key) return;
    scanRepolledFor.current = key;
    const t = setTimeout(() => {
      scanCache.current.delete(key);
      void loadScan(scan.origin, scan.date);
    }, 9000);
    return () => clearTimeout(t);
  }, [scan, loadScan]);

  // Instant-first re-poll (calendar): same one-shot pattern as the board.
  useEffect(() => {
    if (!calendar) return;
    if (!calendar.refreshing) {
      calRepolledFor.current = null;
      return;
    }
    const key = `${calendar.origin}|${calendar.destination}|${calendar.month}`;
    if (calRepolledFor.current === key) return;
    calRepolledFor.current = key;
    const t = setTimeout(() => {
      calCache.current.delete(key);
      void loadCalendar(calendar.origin, calendar.destination, calendar.month);
    }, 9000);
    return () => clearTimeout(t);
  }, [calendar, loadCalendar]);

  const refreshAll = useCallback(
    async (fresh: boolean) => {
      setRefreshing(true);
      try {
        const jobs: Promise<unknown>[] = [loadWatches(fresh)];
        if (destination) {
          jobs.push(loadRouteView(origin, destination, date, fresh));
          jobs.push(loadCalendar(origin, destination, calMonth, fresh));
        } else {
          jobs.push(loadScan(origin, date, fresh));
        }
        await Promise.all(jobs);
      } finally {
        setRefreshing(false);
        setPulling(false);
      }
    },
    [destination, origin, date, calMonth, loadWatches, loadRouteView, loadCalendar, loadScan],
  );

  // Auto-refresh when the app regains focus (if data is >2 min old).
  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === "hidden") return;
      if (Date.now() - lastLoadAt.current > 2 * 60 * 1000) void refreshAll(false);
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refreshAll]);

  // Pull-to-refresh.
  useEffect(() => {
    let startY = 0;
    let pullingNow = false;
    const ts = (e: TouchEvent) => {
      if (window.scrollY <= 0) {
        startY = e.touches[0].clientY;
        pullingNow = true;
      }
    };
    const tm = (e: TouchEvent) => {
      if (!pullingNow) return;
      const dy = e.touches[0].clientY - startY;
      setPulling(dy > 60 && window.scrollY <= 0);
    };
    const te = (e: TouchEvent) => {
      if (!pullingNow) return;
      pullingNow = false;
      const dy = e.changedTouches[0].clientY - startY;
      if (dy > 80 && window.scrollY <= 0) {
        void refreshAll(true);
      } else {
        setPulling(false);
      }
    };
    window.addEventListener("touchstart", ts, { passive: true });
    window.addEventListener("touchmove", tm, { passive: true });
    window.addEventListener("touchend", te, { passive: true });
    return () => {
      window.removeEventListener("touchstart", ts);
      window.removeEventListener("touchmove", tm);
      window.removeEventListener("touchend", te);
    };
  }, [refreshAll]);

  /* ---------- derived ---------- */

  const flightPasses = useCallback(
    (f: FlightFare): boolean => {
      if (nonstopOnly && f.stops !== 0) return false;
      if (maxPrice != null && (f.goWild == null || f.goWild > maxPrice)) return false;
      if (fareClasses.length < ALL_FARE_CLASSES.length) {
        // The flight must offer at least one selected fare class.
        const offers =
          (fareClasses.includes("standard") && f.cash != null) ||
          (fareClasses.includes("den") && f.discountDen != null) ||
          (fareClasses.includes("gowild") && f.goWild != null);
        if (!offers) return false;
      }
      if (departWindow[0] > 0 || departWindow[1] < 1439) {
        const mins = timeToMinutes(f.departISO, f.departTime);
        if (mins == null || mins < departWindow[0] || mins > departWindow[1]) return false;
      }
      if (arriveWindow[0] > 0 || arriveWindow[1] < 1439) {
        const mins = timeToMinutes(f.arriveISO, f.arriveTime);
        if (mins == null || mins < arriveWindow[0] || mins > arriveWindow[1]) return false;
      }
      return true;
    },
    [nonstopOnly, maxPrice, fareClasses, departWindow, arriveWindow],
  );

  const sortFlights = useCallback(
    <T extends FlightFare>(flights: T[]): T[] => {
      const arr = [...flights];
      if (sortBy === "price") {
        // GoWild-bearing flights first, then by price (UX P2-10).
        arr.sort((a, b) => {
          const aGw = a.goWild != null ? 0 : 1;
          const bGw = b.goWild != null ? 0 : 1;
          if (aGw !== bGw) return aGw - bGw;
          return (a.goWild ?? a.cash ?? Infinity) - (b.goWild ?? b.cash ?? Infinity);
        });
      } else if (sortBy === "earliest") {
        arr.sort(
          (a, b) =>
            (timeToMinutes(a.departISO, a.departTime) ?? Infinity) -
            (timeToMinutes(b.departISO, b.departTime) ?? Infinity),
        );
      } else {
        arr.sort((a, b) => durationMinutes(a.duration) - durationMinutes(b.duration));
      }
      return arr;
    },
    [sortBy],
  );

  const boardEntries = useMemo(() => {
    let list = (scan?.entries ?? []).filter((e) => {
      if (nonstopOnly && !(e.nonstopCount > 0 && (e.bestGoWild == null || e.bestGoWildNonstop)))
        return false;
      if (maxPrice != null && (e.bestGoWild == null || e.bestGoWild > maxPrice)) return false;
      if (fareClasses.length < ALL_FARE_CLASSES.length && !fareClasses.includes("gowild")) {
        // Board entries summarize each route's GoWild situation; with
        // GoWild deselected, only routes whose best cash fare exists
        // stay (their flights carry Standard/Den fares).
        if (e.bestCash == null) return false;
      }
      if (departWindow[0] > 0 || departWindow[1] < 1439) {
        if (!e.bestGoWildDepartTime) return false;
        const mins = timeToMinutes("", e.bestGoWildDepartTime);
        if (mins == null || mins < departWindow[0] || mins > departWindow[1]) return false;
      }
      return true;
    });
    if (sortBy === "earliest") {
      list = [...list].sort(
        (a, b) =>
          (timeToMinutes("", a.bestGoWildDepartTime ?? "") ?? Infinity) -
          (timeToMinutes("", b.bestGoWildDepartTime ?? "") ?? Infinity),
      );
    } else if (sortBy === "price") {
      list = [...list].sort((a, b) => {
        const aGw = a.bestGoWild != null ? 0 : 1;
        const bGw = b.bestGoWild != null ? 0 : 1;
        if (aGw !== bGw) return aGw - bGw;
        return (a.bestGoWild ?? a.bestCash ?? Infinity) - (b.bestGoWild ?? b.bestCash ?? Infinity);
      });
    }
    return list;
  }, [scan, nonstopOnly, maxPrice, fareClasses, departWindow, sortBy]);

  /** Route Finder = the everywhere board, GoWild routes only. */
  const visibleBoardEntries = useMemo(
    () =>
      viewMode === "routefinder"
        ? boardEntries.filter((e) => e.bestGoWild != null)
        : boardEntries,
    [boardEntries, viewMode],
  );

  const routeFlights = useMemo(
    () => sortFlights((routeData?.flights ?? []).filter(flightPasses)),
    [routeData, flightPasses, sortFlights],
  );

  /** DayTripper pairings: a same-day return must leave at least 45
   *  minutes after the outbound lands. Ranked by combined GoWild. */
  const dayCombos = useMemo(() => {
    if (!dayTrip) return [];
    const outs = dayTrip.out.flights.filter(flightPasses);
    const backs = dayTrip.back.flights.filter(flightPasses);
    const combos: { out: TaggedFlight; back: TaggedFlight; ground: number; gwTotal: number | null; total: number }[] = [];
    for (const o of outs) {
      if (o.nextDayArrival) continue;
      const arr = timeToMinutes(o.arriveISO, o.arriveTime);
      if (arr == null) continue;
      for (const b of backs) {
        const dep = timeToMinutes(b.departISO, b.departTime);
        if (dep == null || dep < arr + 45) continue;
        const gwTotal = o.goWild != null && b.goWild != null ? o.goWild + b.goWild : null;
        const total =
          (o.goWild ?? o.discountDen ?? o.cash ?? Infinity) +
          (b.goWild ?? b.discountDen ?? b.cash ?? Infinity);
        combos.push({ out: o, back: b, ground: dep - arr, gwTotal, total });
      }
    }
    combos.sort(
      (a, b) =>
        (a.gwTotal == null ? 1 : 0) - (b.gwTotal == null ? 1 : 0) ||
        (a.gwTotal ?? a.total) - (b.gwTotal ?? b.total),
    );
    return combos.slice(0, 8);
  }, [dayTrip, flightPasses]);

  /** Multi-City: fetch each leg serially (shared cache/pacer) and keep
   *  the per-leg results for best-pick rendering. */
  const buildItinerary = useCallback(async () => {
    setMcLoading(true);
    const results: (RouteData | null)[] = [];
    for (const leg of mcLegs) {
      if (!leg.origin || !leg.destination) {
        results.push(null);
        continue;
      }
      try {
        results.push(await fetchRoutePlace(leg.origin, leg.destination, leg.date));
      } catch {
        results.push(null);
      }
    }
    setMcResults(results);
    setMcLoading(false);
  }, [mcLegs, fetchRoutePlace]);

  /** Best flight of a leg under the active filters: GoWild first. */
  const pickBestLeg = useCallback(
    (rd: RouteData | null): TaggedFlight | null => {
      if (!rd) return null;
      const fs = rd.flights.filter(flightPasses);
      if (fs.length === 0) return null;
      return [...fs].sort(
        (a, b) =>
          (a.goWild ?? Infinity) - (b.goWild ?? Infinity) ||
          (a.discountDen ?? a.cash ?? Infinity) - (b.discountDen ?? b.cash ?? Infinity),
      )[0];
    },
    [flightPasses],
  );

  /** Active-filter count for the Filters button (the owner's Max
   *  GoWild price stays visible in the button label when set). */
  const activeFilterCount =
    (nonstopOnly ? 1 : 0) +
    (maxPrice != null ? 1 : 0) +
    (fareClasses.length < ALL_FARE_CLASSES.length ? 1 : 0) +
    (departWindow[0] > 0 || departWindow[1] < 1439 ? 1 : 0) +
    (arriveWindow[0] > 0 || arriveWindow[1] < 1439 ? 1 : 0);
  const clearFilters = () => {
    setNonstopOnly(false);
    setMaxPrice(null);
    setFareClasses(ALL_FARE_CLASSES);
    setDepartWindow([0, 1439]);
    setArriveWindow([0, 1439]);
  };
  const toggleFareClass = (fc: FareClass) =>
    setFareClasses((prev) => {
      if (prev.includes(fc)) {
        // Never allow an empty set — that would hide everything.
        return prev.length > 1 ? prev.filter((c) => c !== fc) : prev;
      }
      return [...prev, fc];
    });

  const activeSource: DataSource | undefined = destination ? routeData?.source : scan?.source;
  const updatedAt = destination ? routeData?.fetchedAt : scan?.fetchedAt;
  // Instant-first: banked data is on screen; the server said it is still
  // revalidating behind the scenes. Subtle affordance, never a blocker.
  const bgRefreshing = Boolean(scan?.refreshing || calendar?.refreshing);
  const activeWatchCount = watches.filter((w) => w.date >= todayStr).length;

  const openAlert = (o: string, dst: string, d: string, currentGoWild?: number | null) => {
    setAlertError(null);
    setAlertDraft({
      origin: o,
      destination: dst,
      date: d,
      // UX P1-4: prefill the cap from the flight's actual GoWild price when
      // there is one, instead of a blanket $50.
      maxPrice:
        currentGoWild != null ? Math.max(1, Math.ceil(currentGoWild)) : DEFAULT_WATCH.maxPrice,
      nonstopOnly: DEFAULT_WATCH.nonstopOnly,
      departAfter: DEFAULT_WATCH.departAfter,
    });
  };

  const openNewWatch = () => {
    setNewError(null);
    setNewDraft({
      origin,
      destination: destination ?? "",
      date,
      ...DEFAULT_WATCH,
    });
  };

  const openWatchRoute = (w: Watch) => {
    setOrigin(w.originMetro ?? w.origin);
    setDestination(w.destinationMetro ?? w.destination);
    setDate(w.date);
    setExpanded(null);
  };

  const swap = () => {
    if (!destination) return;
    setOrigin(destination);
    setDestination(origin);
  };

  const pickDate = (d: string) => {
    setDate(d);
    if (destination) setExpanded(null);
  };

  const handlePick = (code: string | null) => {
    if (picker === "origin") {
      if (code && code !== destination) setOrigin(code);
      else if (code) {
        setOrigin(code);
        setDestination(null);
      }
    } else if (picker === "dest") {
      setDestination(code);
    } else if (picker === "nw-origin") {
      if (code) setNewDraft((d) => (d ? { ...d, origin: code } : d));
    } else if (picker === "nw-dest") {
      if (code) setNewDraft((d) => (d ? { ...d, destination: code } : d));
    } else if (picker === "mc-origin") {
      if (code) {
        setMcLegs((legs) => legs.map((l, i) => (i === mcLegIndex ? { ...l, origin: code } : l)));
        setMcResults(null);
      }
    } else if (picker === "mc-dest") {
      if (code) {
        setMcLegs((legs) =>
          legs.map((l, i) => {
            if (i !== mcLegIndex) return l;
            return { ...l, destination: code };
          }),
        );
        // Chain: the next leg starts where this one ends.
        setMcLegs((legs) =>
          legs.map((l, i) => (i === mcLegIndex + 1 && !l.origin ? { ...l, origin: code } : l)),
        );
        setMcResults(null);
      }
    }
    setPicker(null);
    setExpanded(null);
  };

  /* ---------- render ---------- */

  return (
    <main>
      <div className={`ptr${pulling || refreshing ? " visible" : ""}`} aria-hidden="true" />

      <header className="app-header">
        <div className="brand-text">
          <span className="brand-wordmark">
            <span className="brand-line-1">GoWild</span>
            <span className="brand-slash">/</span>
            <span className="brand-line-2">Board</span>
          </span>
        </div>
        <div className="live-dot-wrap" aria-label={activeSource ? sourceShort(activeSource) : "Loading"}>
          <span
            className={`live-dot${
              activeSource === "live" ? " live" : activeSource && activeSource !== "error" ? " warn" : ""
            }`}
          />
          <span className="live-dot-label">{sourceShort(activeSource)}</span>
        </div>
        <button
          type="button"
          className={`header-icon-button${refreshing ? " spinning" : ""}`}
          onClick={() => void refreshAll(true)}
          disabled={refreshing}
          aria-label="Refresh"
        >
          <RefreshIcon />
        </button>
      </header>

      {!online && (
        <div className="alerts-banner warn">
          <span className="ab-text">
            <b>You&apos;re offline</b> — showing the last prices we loaded.
          </span>
        </div>
      )}

      <AlertsBanner push={push} />

      {updatedAt && (activeSource !== "error" || bgRefreshing) && (
        <div className="updated-line">
          Updated {clockTime(updatedAt)}
          {destination ? "" : ` · ${boardEntries.length} destinations`}
          {bgRefreshing && <span className="refreshing-note"> · Refreshing…</span>}
        </div>
      )}

      {/* ---------- Search: THE HUNT ---------- */}
      <section className="panel">
        <div className="hunt-head">
          <div className="hunt-eyebrow">Frontier GoWild</div>
          <h2 className="hunt-title">The Hunt</h2>
        </div>
        {viewMode !== "multicity" && (
        <div className="route-fields">
          <button type="button" className="airport-btn" onClick={() => setPicker("origin")}>
            <span className="ab-label">From</span>
            <span className="ab-code">{origin}</span>
            <span className="ab-city">{placeCityLine(origin)}</span>
          </button>
          <button type="button" className="airport-btn" onClick={() => setPicker("dest")}>
            <span className="ab-label">To</span>
            <span className="ab-code">{destination ?? "Any"}</span>
            <span className="ab-city">
              {destination ? placeCityLine(destination) : "Anywhere — every destination"}
            </span>
          </button>
          <button
            type="button"
            className="swap-btn"
            onClick={swap}
            disabled={!destination}
            aria-label="Swap origin and destination"
          >
            <SwapIcon />
          </button>
        </div>

        )}

        {/* Mode tabs (the reference's Hunt modes): a horizontally
            scrollable pill row — solid orange active pill, plain text
            otherwise. Every tab is a working mode. */}
        <div className="mode-tabs" role="tablist" aria-label="Search mode">
          {VIEW_MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={viewMode === m.key}
              className={viewMode === m.key ? "active" : ""}
              onClick={() => setViewMode(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>

        {(viewMode === "oneway" || viewMode === "routefinder" || viewMode === "daytripper" || viewMode === "sports") && (
        <div style={{ marginTop: 16 }}>
          <div className="date-row">
            {days.map((d) => (
              <button
                key={d.value}
                type="button"
                className={`date-pill${d.value === date ? " active" : ""}${isPeakDay(d.value) ? " peak" : ""}`}
                onClick={() => pickDate(d.value)}
                aria-label={d.label}
                aria-pressed={d.value === date}
              >
                <span className="dow">{d.dow}</span>
                <span className="dom">{d.dom}</span>
                <span className="mon">{d.mon}</span>
              </button>
            ))}
          </div>
        </div>
        )}

        <div className="controls-row">
          <button type="button" className="filters-btn" onClick={() => setFiltersOpen(true)}>
            Filters
            {maxPrice != null && <span className="filters-btn-cap">≤ ${maxPrice} GoWild</span>}
            {activeFilterCount > 0 && <span className="filters-btn-count">{activeFilterCount}</span>}
          </button>
          <div className="sort-pills" role="tablist" aria-label="Sort results">
            {(
              [
                ["price", "Price"],
                ["earliest", "Earliest"],
                ["shortest", "Shortest"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={sortBy === key ? "active" : ""}
                onClick={() => setSortBy(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Calendar mode ---------- */}
      {destination && viewMode === "calendar" && (
        <CalendarPanel
          origin={origin}
          destination={destination}
          month={calMonth}
          onMonthChange={setCalMonth}
          calendar={calendar}
          loading={calLoading}
          error={calError}
          onRetry={() => void loadCalendar(origin, destination, calMonth, true)}
          selectedDate={date}
          onPickDay={(d) => {
            pickDate(d);
            setViewMode("oneway");
          }}
          todayStr={todayStr}
        />
      )}
      {!destination && viewMode === "calendar" && (
        <div className="filtered-empty">
          <span className="big">Pick a destination first</span>
          The month calendar prices one route at a time. Choose where
          you&apos;re headed and we&apos;ll shade the whole month by its
          cheapest GoWild.
          <div>
            <button
              type="button"
              className="alert-btn retry-btn"
              onClick={() => setPicker("dest")}
            >
              Choose a destination
            </button>
          </div>
        </div>
      )}

      {/* ---------- Results: board mode (One-way Anywhere + Route Finder) ---------- */}
      {((viewMode === "oneway" && !destination) || viewMode === "routefinder") && (
        <>
          {viewMode === "routefinder" && (
            <div className="results-head" style={{ marginTop: 18 }}>
              <div className="rh-main">
                <p>
                  <strong>Route Finder</strong> · every route with GoWild from {origin}
                </p>
                <span className="rh-sub">
                  {visibleBoardEntries.length} route{visibleBoardEntries.length === 1 ? "" : "s"} ·{" "}
                  {prettyDate(date)} · {scan ? sourceShort(scan.source) : "Loading"}
                </span>
              </div>
            </div>
          )}
          {scan?.note && scan.source !== "error" && <div className="note">{scan.note}</div>}
          {scan?.refreshing && visibleBoardEntries.length === 0 && scan?.note && (
            <div className="note">{scan.note}</div>
          )}
          {scanError && <div className="err">{scanError}</div>}
          {scan?.source === "error" && !scan.refreshing && (
            <div className="err">
              {scan.note ?? "Fares won't load right now."}
              <div>
                <button
                  type="button"
                  className="alert-btn retry-btn"
                  onClick={() => void loadScan(origin, date, true)}
                >
                  Retry
                </button>
              </div>
            </div>
          )}
          {((scanLoading && !scan) || (scan?.refreshing && visibleBoardEntries.length === 0)) && (
            <div className="flight-card-list" style={{ marginTop: 24 }}>
              {[0, 1].map((i) => (
                <div className="flight-card flight-card-skeleton" key={i} aria-hidden="true">
                  <div className="sk-row">
                    <div className="sk" style={{ width: "38%", height: 14 }} />
                    <div className="sk" style={{ width: "26%", height: 30 }} />
                  </div>
                  <div className="flight-route">
                    <div className="sk" style={{ width: 64, height: 26 }} />
                    <div className="sk sk-line" style={{ flex: 1 }} />
                    <div className="sk" style={{ width: 64, height: 26 }} />
                  </div>
                </div>
              ))}
            </div>
          )}
          {visibleBoardEntries.length > 0 && (
            <div className="flight-card-list" style={{ marginTop: 24 }}>
              {visibleBoardEntries.map((e) => {
                const eKey = `${e.origin}|${e.destination}`;
                return (
                  <DestCard
                    key={eKey}
                    entry={e}
                    origin={e.origin}
                    date={date}
                    open={expanded === eKey}
                    onToggle={() => {
                      if (expanded === eKey) {
                        setExpanded(null);
                      } else {
                        setExpanded(eKey);
                        void loadRouteView(e.origin, e.destination, date);
                      }
                    }}
                    flights={
                      expanded === eKey
                        ? sortFlights(
                            (routeData?.flights ?? []).filter(
                              (f) => f.o === e.origin && f.d === e.destination && flightPasses(f),
                            ),
                          )
                        : []
                    }
                    routeLoading={routeLoading && expanded === eKey}
                    routeNote={expanded === eKey ? routeData?.note : undefined}
                    routeSource={expanded === eKey ? routeData?.source : undefined}
                    onAlert={(dst, d, gw) => openAlert(e.origin, dst, d, gw)}
                  />
                );
              })}
            </div>
          )}
          {scan && visibleBoardEntries.length === 0 && scan.source !== "error" && !scan.refreshing && (
            <div className="filtered-empty">
              <span className="big">Nothing in the trap</span>
              {viewMode === "routefinder"
                ? "No route from here is showing GoWild for this date yet. GoWild seats usually land the day before departure — check back, or set a trap and let it come to you."
                : "No fares fit those filters. Loosen the price cap or shift a day — the cheap seats usually land the day before departure."}
            </div>
          )}
        </>
      )}

      {/* ---------- Results: route mode ---------- */}
      {destination && viewMode === "oneway" && (
        <>
          <div className="results-head">
            <div className="rh-main">
              <p>
                <strong>
                  {origin} → {destination}
                </strong>{" "}
                · {prettyDate(date)}
              </p>
              <span className="rh-sub">
                {routeFlights.length} flight{routeFlights.length === 1 ? "" : "s"} ·{" "}
                {routeData ? sourceShort(routeData.source) : "Loading"}
              </span>
            </div>
            <button
              type="button"
              className="alert-btn"
              onClick={() => openAlert(origin, destination, date)}
            >
              <BellIcon size={15} /> Trap it
            </button>
          </div>
          {routeData?.note && routeData.source !== "error" && <div className="note">{routeData.note}</div>}
          {(routeError || routeData?.source === "error") && !routeLoading && (
            <div className="err">
              {routeError ?? routeData?.note ?? "This route won't load right now."}
              <div>
                <button
                  type="button"
                  className="alert-btn retry-btn"
                  onClick={() => void loadRouteView(origin, destination, date, true)}
                >
                  Retry
                </button>
              </div>
            </div>
          )}
          {routeLoading && !routeData && (
            <div className="flight-card flight-card-skeleton" aria-hidden="true">
              <div className="sk-row">
                <div className="sk" style={{ width: "38%", height: 14 }} />
                <div className="sk" style={{ width: "26%", height: 30 }} />
              </div>
              <div className="flight-route">
                <div className="sk" style={{ width: 64, height: 26 }} />
                <div className="sk sk-line" style={{ flex: 1 }} />
                <div className="sk" style={{ width: 64, height: 26 }} />
              </div>
            </div>
          )}
          {routeData && routeData.source !== "error" && routeFlights.length === 0 && !routeLoading && (
            <div className="filtered-empty">
              <span className="big">Trap&apos;s empty — for now</span>
              Nothing on this route and day fits those filters. Tap a greener
              day on the calendar, or set an alert and we&apos;ll buzz you the
              moment a seat shows up.
            </div>
          )}
          {routeFlights.length > 0 && (
            <div className="flight-card-list">
              {routeFlights.map((f, i) => (
                <FlightCard
                  key={i}
                  flight={f}
                  date={date}
                  tag={
                    f.goWild != null &&
                    f.goWild ===
                      Math.min(
                        ...routeFlights.map((x) => x.goWild ?? Infinity),
                      )
                      ? "Cheapest GoWild"
                      : undefined
                  }
                  onAlert={() => openAlert(f.o, f.d, date, f.goWild)}
                />
              ))}
            </div>
          )}
        </>
      )}

      <NotifyPanel push={push} />

      {/* ---------- DayTripper mode ---------- */}
      {viewMode === "daytripper" && (
        <>
          {!destination && (
            <div className="filtered-empty">
              <span className="big">Pick a destination first</span>
              DayTripper pairs a morning out with a same-day back. Choose
              where you&apos;re headed and we&apos;ll build the day plans.
              <div>
                <button type="button" className="alert-btn retry-btn" onClick={() => setPicker("dest")}>
                  Choose a destination
                </button>
              </div>
            </div>
          )}
          {destination && dayTripError && <div className="err">{dayTripError}</div>}
          {destination && dayTripLoading && !dayTrip && (
            <div className="note">Pairing up your day trip…</div>
          )}
          {destination && dayTrip && (
            <>
              <div className="results-head" style={{ marginTop: 18 }}>
                <div className="rh-main">
                  <p>
                    <strong>DayTripper</strong> · {origin} ⇄ {destination}
                  </p>
                  <span className="rh-sub">
                    {prettyDate(date)} · {dayCombos.length} same-day pairing
                    {dayCombos.length === 1 ? "" : "s"} · out {sourceShort(dayTrip.out.source)} · back{" "}
                    {sourceShort(dayTrip.back.source)}
                  </span>
                </div>
              </div>
              {dayCombos.length > 0 ? (
                <div className="flight-card-list">
                  {dayCombos.map((c) => (
                    <DayTripCombo
                      key={`${c.out.flightNumbers}-${c.out.departTime}-${c.back.flightNumbers}-${c.back.departTime}`}
                      out={c.out}
                      back={c.back}
                      groundMinutes={c.ground}
                      gwTotal={c.gwTotal}
                      total={c.total}
                      date={date}
                    />
                  ))}
                </div>
              ) : (
                <div className="filtered-empty">
                  <span className="big">No same-day round trip</span>
                  No return leaves at least 45 minutes after an outbound
                  lands that day — or the filters are hiding the pairings.
                  Try another date or loosen the filters.
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ---------- Multi-City mode ---------- */}
      {viewMode === "multicity" && (
        <>
          <section className="panel mc-panel">
            {mcLegs.map((leg, i) => (
              <div className="mc-leg" key={i}>
                <span className="mc-leg-n">Leg {i + 1}</span>
                <div className="mc-leg-fields">
                  <button
                    type="button"
                    className="airport-btn"
                    onClick={() => {
                      setMcLegIndex(i);
                      setPicker("mc-origin");
                    }}
                  >
                    <span className="ab-label">From</span>
                    <span className="ab-code">{leg.origin || "—"}</span>
                    <span className="ab-city">{leg.origin ? placeCityLine(leg.origin) : "Pick a start"}</span>
                  </button>
                  <button
                    type="button"
                    className="airport-btn"
                    onClick={() => {
                      setMcLegIndex(i);
                      setPicker("mc-dest");
                    }}
                  >
                    <span className="ab-label">To</span>
                    <span className="ab-code">{leg.destination || "—"}</span>
                    <span className="ab-city">
                      {leg.destination ? placeCityLine(leg.destination) : "Pick a destination"}
                    </span>
                  </button>
                  <input
                    type="date"
                    className="mc-date"
                    value={leg.date}
                    min={todayStr}
                    aria-label={`Leg ${i + 1} date`}
                    onChange={(e) => {
                      setMcLegs((legs) =>
                        legs.map((l, j) => (j === i ? { ...l, date: e.target.value } : l)),
                      );
                      setMcResults(null);
                    }}
                  />
                  {mcLegs.length > 2 && (
                    <button
                      type="button"
                      className="mc-x"
                      aria-label={`Remove leg ${i + 1}`}
                      onClick={() => {
                        setMcLegs((legs) => legs.filter((_, j) => j !== i));
                        setMcResults(null);
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            ))}
            <div className="mc-actions">
              {mcLegs.length < 4 && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    const last = mcLegs[mcLegs.length - 1];
                    const d = new Date(`${last?.date ?? date}T12:00:00`);
                    d.setDate(d.getDate() + 2);
                    setMcLegs((legs) => [
                      ...legs,
                      { origin: last?.destination ?? "", destination: "", date: fmtDate(d) },
                    ]);
                    setMcResults(null);
                  }}
                >
                  + Add leg
                </button>
              )}
              <button
                type="button"
                className="btn-primary"
                disabled={mcLoading || mcLegs.some((l) => !l.origin || !l.destination)}
                onClick={() => void buildItinerary()}
              >
                {mcLoading ? "Building…" : "Build itinerary"}
              </button>
            </div>
          </section>

          {mcResults && (
            <>
              {(() => {
                const picks = mcResults.map((rd, i) => ({ leg: mcLegs[i], best: pickBestLeg(rd) }));
                const complete = picks.every((x) => x.best != null);
                const grand = complete
                  ? picks.reduce(
                      (sum, x) => sum + (x.best!.goWild ?? x.best!.discountDen ?? x.best!.cash ?? 0),
                      0,
                    )
                  : null;
                return (
                  <>
                    <div className="results-head" style={{ marginTop: 18 }}>
                      <div className="rh-main">
                        <p>
                          <strong>Your chain</strong> · {mcLegs.length} legs
                        </p>
                        <span className="rh-sub">
                          {grand != null
                            ? `Combined best fares ${moneyWhole(grand)}`
                            : "Some legs have no fare under the current filters"}
                        </span>
                      </div>
                    </div>
                    <div className="flight-card-list">
                      {picks.map((x, i) =>
                        x.best ? (
                          <FlightCard
                            key={i}
                            flight={x.best}
                            date={x.leg.date}
                            tag={`Leg ${i + 1} · ${prettyDate(x.leg.date)}`}
                            onAlert={() => openAlert(x.best!.o, x.best!.d, x.leg.date, x.best!.goWild)}
                          />
                        ) : (
                          <div className="filtered-empty" key={i}>
                            <span className="big">
                              Leg {i + 1}: {x.leg.origin} → {x.leg.destination || "?"}
                            </span>
                            No fares fit the filters for this leg on {prettyDate(x.leg.date)}.
                          </div>
                        ),
                      )}
                    </div>
                  </>
                );
              })()}
            </>
          )}
        </>
      )}

      {/* ---------- Sports mode ---------- */}
      {viewMode === "sports" && (
        <>
          <div className="league-row" role="tablist" aria-label="League">
            {(
              [
                ["nba", "NBA"],
                ["nfl", "NFL"],
                ["mlb", "MLB"],
                ["nhl", "NHL"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`fchip${league === key ? " active" : ""}`}
                onClick={() => setLeague(key)}
              >
                {label}
              </button>
            ))}
          </div>
          {gamesLoading && (
            <div className="note">
              Loading {league.toUpperCase()} games for {prettyDate(date)}…
            </div>
          )}
          {gamesError && <div className="err">{gamesError}</div>}
          {games && games.length === 0 && !gamesError && !gamesLoading && (
            <div className="filtered-empty">
              <span className="big">No games that day</span>
              No {league.toUpperCase()} games on {prettyDate(date)}. Shift a
              day or switch leagues.
            </div>
          )}
          {games && games.length > 0 && (
            <div className="flight-card-list">
              {games.map((g) => {
                const places = gamePlaces(g.city);
                const z = zonedDateMinutes(g.startISO, places[0] ? tzForPlace(places[0]) : "America/Chicago");
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`game-card${selectedGame?.id === g.id ? " selected" : ""}`}
                    onClick={() => void selectGame(g)}
                  >
                    <span className="game-eyebrow">Game Day · {league.toUpperCase()}</span>
                    <strong className="game-name">{g.name}</strong>
                    <span className="game-meta">
                      {g.venue} · {g.city}
                      {z ? ` · ${prettyDate(z.date)} · tip ${fmtMinutes(z.minutes)} local` : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {selectedGame && (
            <>
              <div className="results-head" style={{ marginTop: 18 }}>
                <div className="rh-main">
                  <p>
                    <strong>Qualifying flights</strong> · from {origin}
                  </p>
                  <span className="rh-sub">
                    Landing at least 45 minutes before tip-off, venue time
                  </span>
                </div>
              </div>
              {gameLoading && <div className="note">Checking flights that beat tip-off…</div>}
              {gameNote && <div className="filtered-empty">{gameNote}</div>}
              {gameFlights &&
                (gameFlights.list.length > 0 ? (
                  <div className="flight-card-list">
                    {gameFlights.list.map(({ f, atVenue, before }) => (
                      <FlightCard
                        key={`${f.flightNumbers}-${f.departTime}-${f.o}-${f.d}`}
                        flight={f}
                        date={gameFlights.tipDate}
                        tag={`At venue ${fmtMinutes(atVenue)} · ${Math.floor(before / 60)}h ${String(before % 60).padStart(2, "0")}m before tip-off`}
                        onAlert={() => openAlert(f.o, f.d, gameFlights.tipDate, f.goWild)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="filtered-empty">
                    <span className="big">No flights beat tip-off</span>
                    Nothing from {origin} gets you to the venue before this
                    game under the current filters. Try the day before, or
                    loosen the filters.
                  </div>
                ))}
            </>
          )}
        </>
      )}

      {/* ---------- Watches (the core) ---------- */}
      <section>
        <div className="results-head" style={{ marginTop: 18 }}>
          <div className="rh-main">
            <p>
              Your <strong>traps</strong>
            </p>
            <span className="rh-sub">
              {watches.length > 0
                ? `${activeWatchCount} active · swept every few minutes`
                : "Set one and close the app"}
            </span>
          </div>
          <button type="button" className="btn-cta" onClick={openNewWatch}>
            + Set a trap
          </button>
        </div>
        {watchesLoaded && watches.length > 0 && push.state !== "subscribed" && push.state !== "checking" && (
          <div className="watch-warn">
            Alerts aren&apos;t on for this phone yet — your watches can&apos;t buzz you.
          </div>
        )}
        {!watchesLoaded && <div className="note">Loading your traps…</div>}
        {watchesLoaded && watches.length === 0 && (
          <div className="alerts-body" style={{ marginTop: 2 }}>
            Set the trap, then close the app. We sweep every few minutes and
            buzz your phone the second a GoWild seat opens. Tap{" "}
            <b>+ Set a trap</b>, or search a route above and tap the bell on
            any flight card.
          </div>
        )}
        {watches.length > 0 && (
          <div className="flight-card-list">
            {watches.map((w) => (
              <WatchCard
                key={w.id}
                watch={w}
                status={watchStatus[w.id]}
                onOpen={() => openWatchRoute(w)}
                onDelete={() => void deleteWatchById(w.id)}
              />
            ))}
          </div>
        )}
      </section>

      <div className="foot-note">
        Seats drop the day before departure. Prices include taxes, exactly
        as Frontier shows them. See it? Book it — on Frontier.
      </div>

      {/* ---------- Sheets ---------- */}
      {filtersOpen && (
        <div className="sheet-backdrop" onClick={() => setFiltersOpen(false)}>
          <div
            className="sheet filters-sheet"
            role="dialog"
            aria-label="Filters"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="filters-head">
              <h3>Filters</h3>
              <button
                type="button"
                className="sheet-x"
                aria-label="Close filters"
                onClick={() => setFiltersOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="fw-group">
              <div className="fw-label">Fares</div>
              <div className="fare-seg">
                {(
                  [
                    ["standard", "Standard", "seg-std"],
                    ["den", "Discount Den", "seg-den"],
                    ["gowild", "GoWild", "seg-gw"],
                  ] as const
                ).map(([key, label, cls]) => (
                  <button
                    key={key}
                    type="button"
                    className={`fare-seg-btn ${cls}${fareClasses.includes(key) ? " on" : ""}`}
                    aria-pressed={fareClasses.includes(key)}
                    onClick={() => toggleFareClass(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="fw-hint">Results must offer at least one selected fare.</div>
            </div>

            <div className="fw-group">
              <div className="fw-head">
                <span>Nonstop only</span>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={nonstopOnly}
                    onChange={(e) => setNonstopOnly(e.target.checked)}
                    aria-label="Nonstop only"
                  />
                  <span className="track" />
                </label>
              </div>
            </div>

            <RangeWindow
              label="Departure time"
              lo={departWindow[0]}
              hi={departWindow[1]}
              onChange={(lo, hi) => setDepartWindow([lo, hi])}
            />
            <RangeWindow
              label="Arrival time"
              lo={arriveWindow[0]}
              hi={arriveWindow[1]}
              onChange={(lo, hi) => setArriveWindow([lo, hi])}
            />

            <div className="fw-group">
              <div className="fw-head">
                <span>Max GoWild price</span>
                <span className="fw-val">{maxPrice == null ? "Any price" : `≤ $${maxPrice}`}</span>
              </div>
              <input
                type="range"
                className="slider-single"
                min={10}
                max={200}
                step={5}
                value={maxPrice ?? 200}
                aria-label="Max GoWild price"
                style={{
                  background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${(((maxPrice ?? 200) - 10) / 190) * 100}%, #262626 ${(((maxPrice ?? 200) - 10) / 190) * 100}%)`,
                }}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMaxPrice(v >= 200 ? null : v);
                }}
              />
            </div>

            <button type="button" className="clear-all-btn" onClick={clearFilters}>
              Clear all
            </button>
          </div>
        </div>
      )}

      {picker && (
        <AirportPicker
          title={
            picker === "origin" || picker === "nw-origin" || picker === "mc-origin"
              ? "Flying from"
              : "Flying to"
          }
          allowAnywhere={picker === "dest"}
          current={
            picker === "origin"
              ? origin
              : picker === "dest"
                ? destination
                : picker === "nw-origin"
                  ? (newDraft?.origin ?? null)
                  : picker === "mc-origin"
                    ? (mcLegs[mcLegIndex]?.origin ?? null)
                    : picker === "mc-dest"
                      ? (mcLegs[mcLegIndex]?.destination ?? null)
                      : (newDraft?.destination ?? null)
          }
          onClose={() => setPicker(null)}
          onPick={handlePick}
        />
      )}

      {alertDraft && (
        <WatchSheet
          title={`Trap it: ${alertDraft.origin} → ${alertDraft.destination}`}
          subtitle={`${prettyDate(alertDraft.date)} · Buzz my phone the moment a GoWild seat opens at or under:`}
          draft={alertDraft}
          onChange={setAlertDraft}
          error={alertError}
          saving={savingWatch}
          onSave={() => void saveAlertWatch()}
          onCancel={() => setAlertDraft(null)}
          onDateTap={() => {
            // UX P1-3: jump back to the route view to pick a different day.
            setOrigin(alertDraft.origin);
            setDestination(alertDraft.destination);
            setDate(alertDraft.date);
            setAlertDraft(null);
          }}
        />
      )}

      {newDraft && (
        <div className="sheet-backdrop" onClick={() => setNewDraft(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Set a trap">
            <div className="sheet-grip" />
            <h3>Set a trap</h3>
            <div className="route-row">
              <button type="button" className="airport-btn" onClick={() => setPicker("nw-origin")}>
                <span className="ab-code">{newDraft.origin}</span>
                <span className="ab-city">{placeCityLine(newDraft.origin)}</span>
              </button>
              <button type="button" className="airport-btn" onClick={() => setPicker("nw-dest")}>
                <span className="ab-code">{newDraft.destination || "To"}</span>
                <span className="ab-city">
                  {newDraft.destination
                    ? placeCityLine(newDraft.destination)
                    : "Pick a destination"}
                </span>
              </button>
            </div>
            <div style={{ marginTop: 12 }}>
              <input
                type="date"
                className="sheet-search"
                value={newDraft.date}
                min={todayStr}
                onChange={(e) => setNewDraft({ ...newDraft, date: e.target.value })}
                aria-label="Watch date"
              />
            </div>
            <WatchRuleFields draft={newDraft} onChange={setNewDraft} />
            {newDraft.date && newDraft.date < todayStr && (
              <div className="err">That date is in the past — pick today or later.</div>
            )}
            {newError && <div className="err">{newError}</div>}
            <button
              type="button"
              className="btn-primary"
              onClick={() => void saveNewWatch()}
              disabled={
                savingWatch ||
                !newDraft.destination ||
                newDraft.maxPrice <= 0 ||
                !newDraft.date ||
                newDraft.date < todayStr
              }
            >
              {savingWatch ? "Setting…" : "Set the trap"}
            </button>
            <button type="button" className="sheet-cancel" onClick={() => setNewDraft(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

