"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AIRPORTS, isMetro } from "@/lib/airports";
import type {
  CalendarDay, CalendarResponse, DataSource, FareClass, FaresResponse, FlightAlertDraft, FlightFare, MergedScan,
  GameInfo, McLeg, RouteData, ScanEntry, ScanResponse, TaggedFlight, ViewMode, Watch, WatchDraft, WatchStatus,
} from "./types";
import {
  ALL_FARE_CLASSES, DEFAULT_WATCH, EVERYWHERE, VIEW_MODES,
  clockTime, durationMinutes, fmtDate, fmtMinutes, gamePlaces, longDate, moneyWhole, placeCityLine, placeKey, placesLabel, prettyDate,
  resolvePlaces, routeMapEntriesFrom, sourceShort, timeToMinutes, tzForPlace, zonedDateMinutes, zonedISOForLocal,
} from "./helpers";
import {
  AlertDialog, AlertsBanner, AirportPicker, AppHeader, BellIcon, BoardFlightsList, BoardToggle, CalIcon, CalendarPanel, DatePicker, DestCard, FlightCard, FlightCardSkeleton, ModeTabs, NotifyPanel,
  PaxField, PlaceField, RangeWindow, ScanningBlock, SortPills, SwapIcon, WatchRuleFields, WatchSheet, usePushStatus,
  type ScanWindow,
} from "./components";
import { useWeather } from "./useWeather";
import { useWatchEngine } from "./useWatches";
import { huntDestinations, useHuntEngine, type HuntSnapshot } from "./useHunt";
import { useDayTripDiscovery } from "./useDayTrip";
import { AlertsView, HistoryView, NavPanel, ProfileView, type AppView } from "./ShellViews";
import { useHuntCounter, useHuntHistory, useHuntRecorder, type HuntHistoryEntry } from "./useHistory";
import { useAppSettings, useHomePrefill } from "./useSettings";
import { useMultiCityLegs } from "./useMultiCity";
import { DayTripFields, DayTripResults } from "./DayTripUI";
import type { DayTripShape } from "./helpers";
import dynamic from "next/dynamic";

const MapBoard = dynamic(() => import("./MapBoard").then((m) => m.MapBoard), { ssr: false });

const UI_STORAGE_KEY = "gowild-board-ui-v1";

/* ---------------- Main ---------------- */

export default function Home() {
  const todayStr = useMemo(() => fmtDate(new Date()), []);
  /** Multi-select place lists (airports / metros / [EVERYWHERE]).
   *  Fresh loads start EMPTY — origin/destination are never persisted. */
  const [origins, setOrigins] = useState<string[]>([]);
  const [destinations, setDestinations] = useState<string[]>([]);
  /** Primary singles for the modes that still think in one place
   *  (Calendar, trap drafts): the first real place
   *  selected, or "" / null when the side is empty or Everywhere. */
  const origin = origins.find((c) => c !== EVERYWHERE) ?? "";
  const destination = destinations.find((c) => c !== EVERYWHERE) ?? null;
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
  const [sortBy, setSortBy] = useState<"price" | "earliest" | "shortest" | "az">("price");
  /** Passengers (ADT 1–9). The Frontier feed honours ADT — fares are
   *  per-person and availability is party-size aware — so this is wired
   *  through every fare fetch. Watches stay ADT=1. */
  const [pax, setPax] = useState(1);
  /** Date-picker scan window: 0 = just the picked day, else ±N days. */
  const [scanWindow, setScanWindow] = useState<ScanWindow>(0);
  const [dateOpen, setDateOpen] = useState(false);
  /** Route data for expanded cards inside window-hunt extra groups,
   *  keyed `${o}|${d}|${date}` (kept apart from the primary routeData). */
  const [extraRoutes, setExtraRoutes] = useState<Record<string, RouteData>>({});
  /** One-way results presentation: list or map. */
  const [resultView, setResultView] = useState<"list" | "map">("list");
  /** Board presentation: destination-grouped cards or a flat flight list. */
  const [boardView, setBoardView] = useState<"city" | "flights">("city");

  const [picker, setPicker] = useState<
    "origin" | "dest" | "nw-origin" | "nw-dest" | "mc-origin" | "mc-dest" | null
  >(null);
  /* DayTripper discovery shape (M6): Return Same/Next, Leave window
   *  (hours, default 5 AM–12 PM), Back-by hour (default 2 AM). */
  const [dtShape, setDtShape] = useState<DayTripShape>({ returnMode: "same", leave: [5, 12], backBy: 2 });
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
  /** FlyGoWild alert dialog (card bell): the flight + date it targets. */
  const [flightAlert, setFlightAlert] = useState<{
    flight: TaggedFlight;
    date: string;
    /** The fare class + price the user tapped (price null when that
     *  class has none — the dialog falls back to the cheapest class). */
    fareClass: FareClass;
    farePrice: number | null;
  } | null>(null);
  const [flightAlertError, setFlightAlertError] = useState<string | null>(null);
  const [flightAlertSaving, setFlightAlertSaving] = useState(false);
  const [newDraft, setNewDraft] = useState<WatchDraft | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [savingWatch, setSavingWatch] = useState(false);


  const [refreshing, setRefreshing] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [online, setOnline] = useState(true);

  const push = usePushStatus();

  /* App shell (M8): nav views, settings, history, hunt counter. */
  const [appView, setAppView] = useState<AppView>("search");
  const [navOpen, setNavOpen] = useState(false);
  const { settings, settingsLoaded, updateSettings } = useAppSettings();
  const { entries: historyEntries, record: recordHistory } = useHuntHistory();
  const { huntsToday, bump: bumpHuntCounter } = useHuntCounter();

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

  /* ---------- persistence (UX P1-1) ---------- */

  // Restore-on-mount from localStorage is a one-shot external read; the
  // setState calls are intentional (avoids hydration mismatch vs lazy init).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(UI_STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw) as Partial<{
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
          sortBy: "price" | "earliest" | "shortest" | "az";
          pax: number;
          scanWindow: ScanWindow;
          dtShape: DayTripShape;
        }>;
        // Origin/destination are deliberately NOT restored: a fresh
        // load starts with both fields empty (M4 fresh-load behaviour).
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (s.viewMode && VIEW_MODES.some((m) => m.key === s.viewMode)) setViewMode(s.viewMode);
        if (s.date && s.date >= fmtDate(new Date())) setDate(s.date);
        if (typeof s.nonstopOnly === "boolean") setNonstopOnly(s.nonstopOnly);
        if (s.maxPrice !== undefined) setMaxPrice(s.maxPrice);
        if (Array.isArray(s.departWindow)) setDepartWindow(s.departWindow);
        else if (s.departAfter != null) setDepartWindow([s.departAfter, 1439]);
        if (Array.isArray(s.arriveWindow)) setArriveWindow(s.arriveWindow);
        if (Array.isArray(s.fareClasses) && s.fareClasses.length > 0) setFareClasses(s.fareClasses);
        if (s.sortBy) setSortBy(s.sortBy);
        if (typeof s.pax === "number" && s.pax >= 1 && s.pax <= 9) setPax(Math.trunc(s.pax));
        if (s.scanWindow === 0 || s.scanWindow === 3 || s.scanWindow === 5 || s.scanWindow === 7)
          setScanWindow(s.scanWindow);
        if (s.dtShape && (s.dtShape.returnMode === "same" || s.dtShape.returnMode === "next"))
          setDtShape({
            returnMode: s.dtShape.returnMode,
            leave: Array.isArray(s.dtShape.leave) ? s.dtShape.leave : null,
            backBy: typeof s.dtShape.backBy === "number" ? s.dtShape.backBy : null,
          });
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
          date,
          viewMode,
          nonstopOnly,
          maxPrice,
          departWindow,
          arriveWindow,
          fareClasses,
          sortBy,
          pax,
          scanWindow,
          dtShape,
        }),
      );
    } catch {
      /* ignore */
    }
  }, [restored, date, viewMode, nonstopOnly, maxPrice, departWindow, arriveWindow, fareClasses, sortBy, pax, scanWindow, dtShape]);

  // Home airport prefills From on a fresh load when set (M8; else M4's empty default).
  useHomePrefill(settings, settingsLoaded, setOrigins);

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
  /** One airport's board from /api/scan (throws on HTTP failure). */
  const fetchScanForAirport = useCallback(
    async (o: string, d: string, adt = 1, fresh = false): Promise<ScanResponse> => {
      const res = await fetch(
        `/api/scan?origin=${o}&date=${d}&adt=${adt}${fresh ? "&fresh=1" : ""}`,
      );
      if (!res.ok) throw new Error("scan failed");
      return (await res.json()) as ScanResponse;
    },
    [],
  );

  /** Fetch a merged board WITHOUT touching state (window hunts load
   *  several dates; the picked date goes through loadScan). */
  const fetchScanMerged = useCallback(
    async (oPlace: string | string[], d: string, fresh = false, adt = 1): Promise<MergedScan> => {
      const key = `${placeKey(oPlace)}|${d}|a${adt}`;
      if (!fresh && scanCache.current.has(key)) return scanCache.current.get(key)!;
      const entries: (ScanEntry & { origin: string })[] = [];
      let refreshing = false;
      let pendingCount = 0;
      let note: string | undefined;
      let fetchedAt = new Date().toISOString();
      const kinds = new Set<string>();
      for (const o of resolvePlaces(oPlace)) {
        let data: ScanResponse;
        try {
          data = await fetchScanForAirport(o, d, adt, fresh);
        } catch {
          kinds.add("error");
          continue;
        }
        for (const e of data.entries) entries.push({ ...e, origin: o });
        refreshing = refreshing || Boolean(data.refreshing);
        pendingCount += data.pendingCount ?? 0;
        kinds.add(data.source);
        if (!note && data.note) note = data.note;
        fetchedAt = data.fetchedAt;
      }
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
        origin: placeKey(oPlace),
        date: d,
        source,
        note,
        entries,
        refreshing,
        pendingCount,
        fetchedAt,
      };
      scanCache.current.set(key, merged);
      return merged;
    },
    [fetchScanForAirport],
  );

  const loadScan = useCallback(
    async (oPlace: string | string[], d: string, fresh = false, adt = 1) => {
      const key = `${placeKey(oPlace)}|${d}|a${adt}`;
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
        const merged = await fetchScanMerged(oPlace, d, fresh, adt);
        if (scanTokenRef.current !== token) return; // a newer board won
        setScan(merged);
        lastLoadAt.current = Date.now();
      } catch {
        if (scanTokenRef.current === token) {
          setScanError("Couldn't load fares right now. Check your connection and try again.");
        }
      } finally {
        if (scanTokenRef.current === token) setScanLoading(false);
      }
    },
    [fetchScanMerged],
  );

  const fetchRoute = useCallback(
    async (o: string, dst: string, d: string, fresh = false, adt = 1): Promise<FaresResponse> => {
      const key = `${o}|${dst}|${d}|a${adt}`;
      if (!fresh && routeCache.current.has(key)) return routeCache.current.get(key)!;
      const res = await fetch(
        `/api/fares?origin=${o}&destination=${dst}&date=${d}&adt=${adt}${fresh ? "&fresh=1" : ""}`,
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
  /* ---------- watches (engine extracted to useWatches.ts) ---------- */
  const { watches, watchStatus, watchesLoaded, loadWatches, postWatch, deleteWatchById } =
    useWatchEngine(fetchRoute);

  const fetchRoutePlace = useCallback(
    async (oPlace: string | string[], dPlace: string | string[], date: string, fresh = false, adt = 1): Promise<RouteData> => {
      const key = `${placeKey(oPlace)}|${placeKey(dPlace)}|${date}|a${adt}`;
      if (!fresh && placeCache.current.has(key)) return placeCache.current.get(key)!;
      const flights: TaggedFlight[] = [];
      const kinds = new Set<string>();
      let note: string | undefined;
      let fetchedAt: string | undefined;
      let okPairs = 0;
      for (const o of resolvePlaces(oPlace)) {
        for (const dst of resolvePlaces(dPlace)) {
          try {
            const r = await fetchRoute(o, dst, date, fresh, adt);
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
    async (o: string | string[], dst: string | string[], d: string, fresh = false, adt = 1) => {
      const key = `${placeKey(o)}|${placeKey(dst)}|${d}|a${adt}`;
      if (!fresh && placeCache.current.has(key)) {
        setRouteData(placeCache.current.get(key)!);
        setRouteError(null);
        return;
      }
      setRouteLoading(true);
      setRouteError(null);
      try {
        const data = await fetchRoutePlace(o, dst, d, fresh, adt);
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

  /* ---------- hunt engine (extracted to useHunt.ts) ---------- */
  const { hunt, huntExtra, hunting, scanProgress, executeHunt, stopHunt } = useHuntEngine({
    fetchScanForAirport,
    fetchScanMerged,
    fetchRoute,
    fetchRoutePlace,
    setScan,
    setScanError,
    setRouteData,
    setRouteError,
    setRouteLoading,
    setCalMonth,
    setExpanded,
    lastLoadAt,
  });

  /** Every One-way hunt funnels through here (M8): bump the per-day
   *  counter and start from the Profile defaults (results view;
   *  GoWild-only / nonstop-only initial filters — still changeable). */
  const startHunt = (snap: HuntSnapshot, fresh = false) => {
    bumpHuntCounter();
    if (settings.onlyGoWild) setFareClasses(["gowild"]);
    if (settings.onlyNonstop) setNonstopOnly(true);
    setResultView(settings.defaultView);
    void executeHunt(snap, fresh);
  };

  /** The Hunt button: snapshot the form lists and search. One-way only. */
  const runHunt = (fresh = false) => {
    startHunt(
      { origins, destinations: huntDestinations(destinations), date, window: scanWindow, adt: pax },
      fresh,
    );
  };

  /* DayTripper discovery engine (extracted to useDayTrip.ts): scan-led
   *  destination discovery, serial banked route pulls, shape pairing. */
  const {
    groups: dtGroups, running: dtRunning, progress: dtProgress,
    error: dtError, info: dtInfo, run: runDayTrip, stop: stopDayTrip,
  } = useDayTripDiscovery({ fetchScanMerged, fetchRoutePlace });

  /* Hunt history recording (M8): finished hunts land in THE LOG. */
  useHuntRecorder({ hunting, hunt, scan, routeData, dtRunning, dtInfo, dtGroups, record: recordHistory });



  /**
   * Month calendar for a PLACE pair (either side may be a metro). Pairs
   * are fetched SERIALLY and merged per day: the day's price is the
   * cheapest GoWild across the member airports, with the status of the
   * pair that produced it (honest labels survive the merge).
   */
  const loadCalendar = useCallback(
    async (oPlace: string | string[], dPlace: string | string[], month: string, fresh = false, adt = 1) => {
      const key = `${placeKey(oPlace)}|${placeKey(dPlace)}|${month}|a${adt}`;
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
        for (const o of resolvePlaces(oPlace)) {
          for (const dst of resolvePlaces(dPlace)) {
            const res = await fetch(
              `/api/calendar?origin=${o}&destination=${dst}&month=${month}&adt=${adt}${fresh ? "&fresh=1" : ""}`,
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
          origin: placeKey(oPlace),
          destination: placeKey(dPlace),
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

  const openFlightAlert = (
    f: TaggedFlight,
    d: string,
    fareClass?: FareClass,
    farePrice?: number | null,
  ) => {
    setFlightAlertError(null);
    // Callers that know the tapped fare pass it; otherwise derive the
    // flight's headline fare (GoWild, else Den, else Standard).
    const derived: { fareClass: FareClass; farePrice: number | null } =
      fareClass != null
        ? { fareClass, farePrice: farePrice ?? null }
        : f.goWild != null
          ? { fareClass: "gowild", farePrice: f.goWild }
          : f.discountDen != null
            ? { fareClass: "den", farePrice: f.discountDen }
            : { fareClass: "standard", farePrice: f.cash };
    setFlightAlert({ flight: f, date: d, ...derived });
  };

  /** Create the watch from the Trap dialog (extended schema; the trap
   *  is the full spec of the alert, so the standing trap defaults —
   *  nonstop-only, depart-after 8:30 — do NOT apply here). Always
   *  flight-scoped on the dialog's one effective class, expiring
   *  departure day 01:00 in the origin's timezone. */
  const createFlightAlert = useCallback(
    async (draft: FlightAlertDraft) => {
      if (!flightAlert || !draft.watchPrice) return;
      const { flight: f, date } = flightAlert;
      setFlightAlertSaving(true);
      setFlightAlertError(null);
      try {
        const expiresAt = zonedISOForLocal(date, "01:00", tzForPlace(f.o));
        const res = await fetch("/api/watches", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            origin: f.o,
            destination: f.d,
            date,
            maxPrice: draft.maxPrice,
            nonstopOnly: false,
            departAfter: null,
            scope: "flight",
            flightNumbers: f.flightNumbers,
            fareTypes: [draft.fareClass],
            anyPrice: false,
            travelers: draft.travelers,
            expiresAt,
          }),
        });
        if (!res.ok) throw new Error("save failed");
        setFlightAlert(null);
        await loadWatches();
      } catch {
        setFlightAlertError("Couldn't save — check your connection and try again.");
      } finally {
        setFlightAlertSaving(false);
      }
    },
    [flightAlert, loadWatches],
  );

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


  /* ---------- effects ---------- */

  useEffect(() => {
    void loadWatches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Board scan is deferred until watches + restored state are in (UX P1-10),
  // so first paint is the user's job, not a 50-city board. In One-way the
  // board loads ONLY from a Hunt snapshot (FlyGoWild behaviour); the other
  // modes keep their live-form loading.
  useEffect(() => {
    if (!restored || !watchesLoaded) return;
    // One-way loads exclusively through executeHunt (Hunt press).
    if (viewMode === "oneway") return;
    if (origins.length === 0) return;
    if (!destination) {
      void loadScan(origins, date, false, pax);
    }
  }, [restored, watchesLoaded, viewMode, origins, date, destination, loadScan, pax]);

  useEffect(() => {
    if (!restored) return;
    if (viewMode === "oneway") return; // executeHunt owns One-way loads
    if (destination && origins.length > 0) {
      void loadRouteView(origins, destinations, date, false, pax);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (calMonth !== date.slice(0, 7)) setCalMonth(date.slice(0, 7));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, viewMode, origins, destinations, date, loadRouteView, pax]);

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
        const rd = await fetchRoutePlace(origins, place, tip.date, false, pax);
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
    if (destination && origins.length > 0) void loadCalendar(origins, destinations, calMonth, false, pax);
  }, [restored, origins, destinations, destination, calMonth, loadCalendar, pax]);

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
    const adt = viewMode === "oneway" ? (hunt?.adt ?? 1) : pax;
    const key = `${scan.origin}|${scan.date}|a${adt}`;
    if (scanRepolledFor.current === key) return;
    scanRepolledFor.current = key;
    const t = setTimeout(() => {
      scanCache.current.delete(key);
      void loadScan(scan.origin, scan.date, false, adt);
    }, 9000);
    return () => clearTimeout(t);
  }, [scan, loadScan, viewMode, hunt, pax]);

  // Instant-first re-poll (calendar): same one-shot pattern as the board.
  useEffect(() => {
    if (!calendar) return;
    if (!calendar.refreshing) {
      calRepolledFor.current = null;
      return;
    }
    const key = `${calendar.origin}|${calendar.destination}|${calendar.month}|a${pax}`;
    if (calRepolledFor.current === key) return;
    calRepolledFor.current = key;
    const t = setTimeout(() => {
      calCache.current.delete(key);
      void loadCalendar(calendar.origin, calendar.destination, calendar.month, false, pax);
    }, 9000);
    return () => clearTimeout(t);
  }, [calendar, loadCalendar, pax]);


  const refreshAll = useCallback(
    async (fresh: boolean) => {
      setRefreshing(true);
      try {
        const jobs: Promise<unknown>[] = [loadWatches(fresh)];
        if (viewMode === "daytripper" && dtInfo) {
          jobs.push(
            runDayTrip(dtInfo.origins, dtInfo.date, dtInfo.shape, dtInfo.adt, flightPasses, fresh),
          );
        } else if (viewMode === "oneway" && hunt) {
          // Refresh re-runs the current Hunt (progressive, with extras).
          jobs.push(executeHunt(hunt, fresh));
          if (hunt.destinations) {
            jobs.push(loadCalendar(hunt.origins, hunt.destinations, calMonth, fresh, hunt.adt));
          }
        } else if (destination) {
          jobs.push(loadRouteView(origins, destinations, date, fresh, pax));
          jobs.push(loadCalendar(origins, destinations, calMonth, fresh, pax));
        } else if (origins.length > 0) {
          jobs.push(loadScan(origins, date, fresh, pax));
        }
        await Promise.all(jobs);
      } finally {
        setRefreshing(false);
        setPulling(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [viewMode, hunt, destination, origins, destinations, date, calMonth, pax, loadWatches, loadRouteView, loadCalendar, loadScan, executeHunt],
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
      } else if (sortBy === "az") {
        arr.sort((a, b) =>
          ((a as unknown as TaggedFlight).d ?? "").localeCompare(
            (b as unknown as TaggedFlight).d ?? "",
          ),
        );
      } else {
        arr.sort((a, b) => durationMinutes(a.duration) - durationMinutes(b.duration));
      }
      return arr;
    },
    [sortBy],
  );

  /** Board-entry filter (shared by the primary board and window-hunt
   *  extra date groups). */
  const entryPasses = useCallback(
    (e: ScanEntry): boolean => {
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
    },
    [nonstopOnly, maxPrice, fareClasses, departWindow],
  );

  const sortBoardEntries = useCallback(
    <T extends ScanEntry>(list: T[]): T[] => {
      const arr = [...list];
      if (sortBy === "earliest") {
        arr.sort(
          (a, b) =>
            (timeToMinutes("", a.bestGoWildDepartTime ?? "") ?? Infinity) -
            (timeToMinutes("", b.bestGoWildDepartTime ?? "") ?? Infinity),
        );
      } else if (sortBy === "shortest") {
        // Board entries carry no duration; closest proxy: most nonstops,
        // then cheapest headline.
        arr.sort(
          (a, b) =>
            b.nonstopCount - a.nonstopCount ||
            (a.bestGoWild ?? a.bestCash ?? Infinity) - (b.bestGoWild ?? b.bestCash ?? Infinity),
        );
      } else if (sortBy === "az") {
        arr.sort((a, b) => a.city.localeCompare(b.city));
      } else if (sortBy === "price") {
        arr.sort((a, b) => {
          const aGw = a.bestGoWild != null ? 0 : 1;
          const bGw = b.bestGoWild != null ? 0 : 1;
          if (aGw !== bGw) return aGw - bGw;
          return (a.bestGoWild ?? a.bestCash ?? Infinity) - (b.bestGoWild ?? b.bestCash ?? Infinity);
        });
      }
      return arr;
    },
    [sortBy],
  );

  const boardEntries = useMemo(
    () => sortBoardEntries((scan?.entries ?? []).filter(entryPasses)),
    [scan, entryPasses, sortBoardEntries],
  );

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

  /** Map pins for a ROUTE search (builder in helpers.ts). */
  const routeMapEntries = useMemo(() => routeMapEntriesFrom(routeFlights), [routeFlights]);

  /** Origin airport for the route map's origin pin: the hunt's single
   *  origin airport when there is exactly one, else the first flight's. */
  const routeMapOrigin =
    routeMapEntries.length > 0
      ? hunt && hunt.origins.length === 1 && AIRPORTS[hunt.origins[0]] && !isMetro(hunt.origins[0])
        ? hunt.origins[0]
        : routeMapEntries[0].origin
      : (hunt ? (resolvePlaces(hunt.origins)[0] ?? origin) : origin);

  /** The DayTripper Hunt button: snapshot the form and discover which
   *  destinations fit the day shape (engine in useDayTrip.ts). */
  const runDayTripHunt = (fresh = false) => {
    if (origins.length === 0) return;
    bumpHuntCounter();
    void runDayTrip(origins, date, dtShape, pax, flightPasses, fresh);
  };

  /* Multi-City leg engine (extracted to useMultiCity.ts). */
  const { buildItinerary, pickBestLeg } = useMultiCityLegs({
    fetchRoutePlace, mcLegs, pax, flightPasses, setMcLoading, setMcResults,
  });

  /** Active-filter count for the Filters button (the owner's Max
   *  GoWild price stays visible in the button label when set). */
  const activeFilterCount =
    (nonstopOnly ? 1 : 0) +
    (maxPrice != null ? 1 : 0) +
    (fareClasses.length < ALL_FARE_CLASSES.length ? 1 : 0) +
    (departWindow[0] > 0 || departWindow[1] < 1439 ? 1 : 0) +
    (arriveWindow[0] > 0 || arriveWindow[1] < 1439 ? 1 : 0);
  /** Live one-line summary for the form card's Filters row. */
  const filterSummary =
    activeFilterCount === 0
      ? "All results"
      : [
          nonstopOnly ? "Nonstop only" : null,
          maxPrice != null ? `GoWild ≤ $${maxPrice}` : null,
          fareClasses.length < ALL_FARE_CLASSES.length
            ? fareClasses
                .map((c) => (c === "gowild" ? "GoWild" : c === "den" ? "Den" : "Standard"))
                .join(" + ")
            : null,
          departWindow[0] > 0 || departWindow[1] < 1439
            ? `Dep ${fmtMinutes(departWindow[0])}–${fmtMinutes(departWindow[1])}`
            : null,
          arriveWindow[0] > 0 || arriveWindow[1] < 1439
            ? `Arr ${fmtMinutes(arriveWindow[0])}–${fmtMinutes(arriveWindow[1])}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ");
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

  /** In One-way the header/status follow the Hunt snapshot, not the form. */
  const activeDest = viewMode === "oneway" ? (hunt?.destinations ? placeKey(hunt.destinations) : null) : destination;
  const activeSource: DataSource | undefined = activeDest ? routeData?.source : scan?.source;
  const updatedAt = activeDest ? routeData?.fetchedAt : scan?.fetchedAt;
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
    const o = w.originMetro ?? w.origin;
    const dst = w.destinationMetro ?? w.destination;
    setOrigins([o]);
    setDestinations([dst]);
    setDate(w.date);
    setExpanded(null);
    // Land on the route in One-way too: run a Hunt for it.
    setViewMode("oneway");
    startHunt({ origins: [o], destinations: [dst], date: w.date, window: 0, adt: pax });
  };

  /** History tap (M8): restore the hunt's form inputs and re-run it.
   *  An explicit restore — fresh loads still start empty (M4). */
  const replayHistory = (e: HuntHistoryEntry) => {
    setAppView("search");
    setOrigins(e.origins);
    setDate(e.date);
    setPax(e.adt);
    if (e.mode === "daytripper") {
      if (e.shape) setDtShape(e.shape);
      setViewMode("daytripper");
      bumpHuntCounter();
      void runDayTrip(e.origins, e.date, e.shape ?? dtShape, e.adt, flightPasses);
      return;
    }
    setDestinations(e.destinations ?? [EVERYWHERE]);
    setScanWindow(e.window as ScanWindow);
    setViewMode("oneway");
    startHunt({ origins: e.origins, destinations: e.destinations, date: e.date, window: e.window as ScanWindow, adt: e.adt });
  };

  /** Profile home airport: persist + prefill From right away. */
  const changeHomeAirport = (code: string | null) => {
    updateSettings({ homeAirport: code });
    if (code) setOrigins([code]);
  };

  /** Swap exchanges the two selection lists wholesale. */
  const swap = () => {
    setOrigins(destinations);
    setDestinations(origins);
  };

  /** Add a place to a side's list: a pick on an empty side sets it;
   *  otherwise it appends (deduped). Everywhere is exclusive — picking
   *  it replaces the list, and picking anything else removes it. */
  const addPlace = (side: "origin" | "dest", code: string) => {
    const apply = (list: string[]) =>
      code === EVERYWHERE ? [EVERYWHERE] : [...list.filter((c) => c !== EVERYWHERE && c !== code), code];
    if (side === "origin") setOrigins(apply);
    else setDestinations(apply);
    setPicker(null);
  };

  const removePlace = (side: "origin" | "dest", code: string) => {
    if (side === "origin") setOrigins((l) => l.filter((c) => c !== code));
    else setDestinations((l) => l.filter((c) => c !== code));
  };

  const pickDate = (d: string) => {
    setDate(d);
    if (destination) setExpanded(null);
  };

  const handlePick = (code: string | null) => {
    if (picker === "origin") {
      if (code) setOrigins([code]);
    } else if (picker === "dest") {
      setDestinations(code ? [code] : []);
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


  /** Board context: One-way reads the Hunt snapshot; other modes the form. */
  const boardOrigin = viewMode === "oneway" ? (hunt ? placeKey(hunt.origins) : origin) : placeKey(origins);
  /** First resolved origin airport (map origin pin / single-place uses). */
  const boardOriginAirport =
    viewMode === "oneway" && hunt ? (resolvePlaces(hunt.origins)[0] ?? origin) : origin;
  const boardDate = viewMode === "oneway" ? (hunt?.date ?? date) : date;
  const boardAdt = viewMode === "oneway" ? (hunt?.adt ?? 1) : pax;

  /* Weather chips (M7): one batched /api/weather request per
   * (date + visible code-set), fired AFTER fares render. The Profile
   * "Show weather" setting (M8) gates this fetch + the DestCard chip. */
  const weatherGroups = useMemo(() => {
    const groups: { date: string; codes: string[] }[] = [];
    if (visibleBoardEntries.length > 0) {
      groups.push({ date: boardDate, codes: visibleBoardEntries.map((e) => e.destination) });
    }
    for (const g of huntExtra) {
      const codes = (g.scan?.entries ?? []).map((e) => e.destination);
      if (codes.length > 0) groups.push({ date: g.date, codes });
    }
    // Route mode: the map pin sheet (M9) chips the route's destination
    // airports too — same batched request, no new fetch.
    if (hunt?.destinations && routeFlights.length > 0)
      groups.push({ date: hunt.date, codes: [...new Set(routeFlights.map((f) => f.d))] });
    return groups;
  }, [visibleBoardEntries, boardDate, huntExtra, hunt, routeFlights]);
  const weather = useWeather(weatherGroups, settings.showWeather);

  /* Weather record for the map pin sheet (M9), from the board's useWeather. */
  const weatherRecord = (d: string, codes: string[]) => {
    const m: Record<string, { hi: number | null; lo: number | null } | null> = {};
    for (const c of codes) m[c] = weather[`${d}|${c}`] ?? null;
    return m;
  };

  const loadExtraRoute = async (o: string, dst: string, d: string) => {
    const key = `${o}|${dst}|${d}`;
    if (extraRoutes[key]) return;
    try {
      const data = await fetchRoutePlace(o, dst, d, false, hunt?.adt ?? 1);
      setExtraRoutes((prev) => ({ ...prev, [key]: data }));
    } catch {
      /* the card stays in its loading note state */
    }
  };

  /** Hunt readiness (One-way button): both sides selected, except
   *  Multi-City which runs its own builder. DayTripper has its own
   *  Hunt button, enabled on From alone. */
  const huntDisabled =
    viewMode === "multicity" ? false : origins.length === 0 || destinations.length === 0;

  /** The List/Map toggle renders only once the current hunt has
   *  results (board entries or route flights). */
  const hasHuntResults = Boolean(
    hunt && (hunt.destinations ? routeFlights.length > 0 : visibleBoardEntries.length > 0),
  );

  const sortPills = <SortPills sortBy={sortBy} onSort={setSortBy} />;

  const placeField = (side: "origin" | "dest") => (
    <PlaceField
      side={side}
      excludeCodes={side === "origin" ? destinations : origins}
      codes={side === "origin" ? origins : destinations}
      open={picker === side}
      onToggle={() => setPicker(picker === side ? null : side)}
      onPick={(c) => addPlace(side, c)}
      onEverywhere={() => addPlace(side, EVERYWHERE)}
      onRemove={(c) => removePlace(side, c)}
    />
  );

  /* ---------- render ---------- */

  return (
    <main>
      <div className={`ptr${pulling || refreshing ? " visible" : ""}`} aria-hidden="true" />

      <AppHeader activeSource={activeSource} refreshing={refreshing} onRefresh={() => void refreshAll(true)} onMenu={() => setNavOpen(true)} />

      <NavPanel open={navOpen} view={appView} onClose={() => setNavOpen(false)} onNavigate={(v) => { setAppView(v); setNavOpen(false); }} />

      {!online && (
        <div className="alerts-banner warn">
          <span className="ab-text">
            <b>You&apos;re offline</b> — showing the last prices we loaded.
          </span>
        </div>
      )}

      {appView === "search" && (
        <>
      <AlertsBanner push={push} />

      {updatedAt && (activeSource !== "error" || bgRefreshing) && (
        <div className="updated-line">
          Updated {clockTime(updatedAt)}
          {destination ? "" : ` · ${boardEntries.length} destinations`}
          {bgRefreshing && <span className="refreshing-note"> · Refreshing…</span>}
        </div>
      )}

      {/* ---------- Search: THE HUNT ---------- */}
      <section className="panel hunt-card">
        <div className="hunt-head">
          <div className="hunt-eyebrow">FRONTIER FARE HUNT</div>
          <h2 className="hunt-title">THE HUNT</h2>
        </div>

        {/* Mode tabs (the reference's Hunt modes): a horizontally
            scrollable pill row — solid orange active pill, plain text
            otherwise. Every tab is a working mode. */}
        <ModeTabs viewMode={viewMode} onChange={setViewMode} />

        {viewMode !== "multicity" && (
          <div className={`hunt-fields${viewMode === "daytripper" ? " no-swap" : ""}`}>
            {placeField("origin")}
            {viewMode !== "daytripper" && (
              <>
                <button
                  type="button"
                  className="swap-square"
                  onClick={swap}
                  aria-label="Swap origin and destination"
                >
                  <SwapIcon />
                </button>
                {placeField("dest")}
              </>
            )}
          </div>
        )}

        {(viewMode === "oneway" || viewMode === "routefinder" || viewMode === "daytripper" || viewMode === "sports") && (
          <>
            <div className="depart-row">
              <button
                type="button"
                className={`depart-field${dateOpen ? " open" : ""}`}
                onClick={() => setDateOpen((o) => !o)}
                aria-expanded={dateOpen}
              >
                <span className="hf-label">Depart</span>
                <span className="depart-value">
                  <CalIcon />
                  {prettyDate(date)}
                </span>
              </button>
              <PaxField pax={pax} onChange={setPax} />
            </div>
            {dateOpen && (
              <DatePicker
                value={date}
                todayStr={todayStr}
                scanWindow={scanWindow}
                onScanWindow={setScanWindow}
                onPick={(d) => {
                  pickDate(d);
                }}
              />
            )}
            {viewMode === "daytripper" && <DayTripFields shape={dtShape} onChange={setDtShape} />}
          </>
        )}

        {viewMode === "oneway" &&
          (hunting ? (
            <button type="button" className="hunt-btn stop" onClick={stopHunt}>
              <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
                <rect x="5" y="5" width="14" height="14" rx="2" />
              </svg>
              Stop
            </button>
          ) : (
            <button type="button" className="hunt-btn" onClick={() => runHunt()} disabled={huntDisabled}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.8-3.8" />
              </svg>
              Hunt
            </button>
          ))}

        {viewMode === "daytripper" &&
          (dtRunning ? (
            <button type="button" className="hunt-btn stop" onClick={stopDayTrip}>
              <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
                <rect x="5" y="5" width="14" height="14" rx="2" />
              </svg>
              Stop
            </button>
          ) : (
            <button type="button" className="hunt-btn" onClick={() => runDayTripHunt()} disabled={origins.length === 0}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.8-3.8" />
              </svg>
              Hunt
            </button>
          ))}

        {(viewMode === "oneway" || viewMode === "routefinder" || viewMode === "daytripper" || viewMode === "sports") && (
          <button type="button" className="filters-summary-row" onClick={() => setFiltersOpen(true)}>
            <span className="fsr-left">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
                <circle cx="16" cy="7" r="2.2" />
                <circle cx="10" cy="17" r="2.2" />
              </svg>
              Filters
              {activeFilterCount > 0 && <span className="filters-btn-count">{activeFilterCount}</span>}
            </span>
            <span className="fsr-right">{filterSummary}</span>
          </button>
        )}

        {viewMode === "oneway" && hasHuntResults && (
          <div className="view-toggle" role="tablist" aria-label="Results view">
            <button
              type="button"
              role="tab"
              aria-selected={resultView === "list"}
              className={resultView === "list" ? "active-list" : ""}
              onClick={() => setResultView("list")}
            >
              List
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={resultView === "map"}
              className={resultView === "map" ? "active-map" : ""}
              onClick={() => setResultView("map")}
            >
              Map
            </button>
          </div>
        )}

        {viewMode !== "oneway" && (
          <div className="controls-row">
            <div className="sort-pills" role="tablist" aria-label="Sort results">
              {(
                [
                  ["price", "Cheapest"],
                  ["earliest", "Earliest"],
                  ["shortest", "Shortest"],
                  ["az", "A–Z"],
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
        )}
      </section>

      {/* ---------- Scanning state (FlyGoWild UX) ---------- */}
      {viewMode === "oneway" && hunting && hunt && (
        <ScanningBlock
          done={scanProgress?.done ?? 0}
          total={scanProgress?.total ?? 0}
          subline={`${placesLabel(hunt.origins)} to ${hunt.destinations ? placesLabel(hunt.destinations) : "everywhere"}`}
        />
      )}

      {/* ---------- Calendar mode ---------- */}
      {destination && viewMode === "calendar" && (
        <CalendarPanel
          origin={placesLabel(origins)}
          destination={placesLabel(destinations)}
          month={calMonth}
          onMonthChange={setCalMonth}
          calendar={calendar}
          loading={calLoading}
          error={calError}
          onRetry={() => void loadCalendar(origins, destinations, calMonth, true, pax)}
          selectedDate={date}
          onPickDay={(d) => {
            pickDate(d);
            // Run a Hunt so One-way lands on this route/day's flights.
            setViewMode("oneway");
            startHunt({ origins, destinations: huntDestinations(destinations), date: d, window: 0, adt: pax });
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

      {/* ---------- One-way empty state (before the first Hunt) ---------- */}
      {viewMode === "oneway" && !hunt && (
        <div className="feed-empty">
          <span className="feed-empty-title">FEED IT A ROUTE.</span>
          <span className="feed-empty-sub">
            Pick a departure, a destination (or Everywhere), a day — then Hunt.
          </span>
        </div>
      )}

      {/* ---------- Results: board mode (One-way Anywhere + Route Finder) ---------- */}
      {((viewMode === "oneway" && hunt && !hunt.destinations) || viewMode === "routefinder") && (
        <>
          {viewMode === "routefinder" && (
            <div className="results-head" style={{ marginTop: 18 }}>
              <div className="rh-main">
                <p>
                  <strong>Route Finder</strong> · every route with GoWild from {placesLabel(origins)}
                </p>
                <span className="rh-sub">
                  {visibleBoardEntries.length} route{visibleBoardEntries.length === 1 ? "" : "s"} ·{" "}
                  {prettyDate(date)} · {scan ? sourceShort(scan.source) : "Loading"}
                </span>
              </div>
            </div>
          )}
          {viewMode === "oneway" && hunt && (
            <>
              <div className="results-head">
                <div className="rh-main">
                  <p className="rh-title">
                    <span className="rh-count">{visibleBoardEntries.length}</span> destinations found
                  </p>
                  <span className="rh-sub rh-mono">
                    {placesLabel(hunt.origins)} to everywhere · {longDate(hunt.date)}
                    {scan ? ` · ${sourceShort(scan.source)}` : ""}
                  </span>
                </div>
              </div>
              {sortPills}
            </>
          )}
          {!(viewMode === "oneway" && resultView === "map") && (
            <BoardToggle value={boardView} onChange={setBoardView} />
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
                  onClick={() => void loadScan(boardOrigin, boardDate, true, boardAdt)}
                >
                  Retry
                </button>
              </div>
            </div>
          )}
          {((scanLoading && !scan) || (scan?.refreshing && visibleBoardEntries.length === 0)) && (
            <div className="flight-card-list" style={{ marginTop: 24 }}>
              {[0, 1].map((i) => (
                <FlightCardSkeleton key={i} />
              ))}
            </div>
          )}
          {viewMode === "oneway" && resultView === "map" && visibleBoardEntries.length > 0 && (
            <MapBoard
              origin={boardOriginAirport}
              entries={visibleBoardEntries}
              date={boardDate}
              adt={boardAdt}
              weather={settings.showWeather ? weatherRecord(boardDate, visibleBoardEntries.map((e) => e.destination)) : undefined}
              flights={routeData?.flights ?? []}
              faresLoading={routeLoading}
              onPinTap={(e) => void loadRouteView(e.origin, e.destination, boardDate, false, boardAdt)}
              onViewFlights={(e) => {
                setResultView("list");
                setExpanded(`${e.origin}|${e.destination}|${boardDate}`);
                void loadRouteView(e.origin, e.destination, boardDate, false, boardAdt);
              }}
              onFlightAlert={(f, fc, fp) => openFlightAlert(f, boardDate, fc, fp)}
            />
          )}
          {visibleBoardEntries.length > 0 &&
            !(viewMode === "oneway" && resultView === "map") &&
            (boardView === "flights" ? (
              <BoardFlightsList
                entries={visibleBoardEntries}
                date={boardDate}
                adt={boardAdt}
                fetchRoutePlace={fetchRoutePlace}
                flightPasses={flightPasses}
                sortFlights={sortFlights}
                onFlightAlert={(f, fc, fp) => openFlightAlert(f, boardDate, fc, fp)}
              />
            ) : (
              <div className="flight-card-list" style={{ marginTop: 24 }}>
                {visibleBoardEntries.map((e) => {
                  const eKey = `${e.origin}|${e.destination}|${boardDate}`;
                  return (
                    <DestCard
                      key={eKey}
                      entry={e}
                      origin={e.origin}
                      date={boardDate}
                      adt={boardAdt}
                      open={expanded === eKey}
                      onToggle={() => {
                        if (expanded === eKey) {
                          setExpanded(null);
                        } else {
                          setExpanded(eKey);
                          void loadRouteView(e.origin, e.destination, boardDate, false, boardAdt);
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
                      onFlightAlert={(f, fc, fp) => openFlightAlert(f, boardDate, fc, fp)}
                      weather={weather[`${boardDate}|${e.destination}`] ?? null}
                      showWeather={settings.showWeather}
                    />
                  );
                })}
              </div>
            ))}
          {/* Window-hunt extra dates: the same board, neighbouring days. */}
          {viewMode === "oneway" &&
            huntExtra.map((g) => {
              const entries = sortBoardEntries((g.scan?.entries ?? []).filter(entryPasses));
              return (
                <div key={g.date} className="hunt-group">
                  <div className="hunt-group-head">
                    <span className="rh-count">{entries.length}</span> destinations · {longDate(g.date)}
                  </div>
                  {g.scan == null ? (
                    <div className="note">Loading {prettyDate(g.date)}…</div>
                  ) : entries.length === 0 ? (
                    <div className="note">No destinations fit the filters on {prettyDate(g.date)}.</div>
                  ) : boardView === "flights" ? (
                    <BoardFlightsList
                      entries={entries}
                      date={g.date}
                      adt={hunt?.adt ?? 1}
                      fetchRoutePlace={fetchRoutePlace}
                      flightPasses={flightPasses}
                      sortFlights={sortFlights}
                      onFlightAlert={(f, fc, fp) => openFlightAlert(f, g.date, fc, fp)}
                    />
                  ) : (
                    <div className="flight-card-list">
                      {entries.map((e) => {
                        const eKey = `${e.origin}|${e.destination}|${g.date}`;
                        return (
                          <DestCard
                            key={eKey}
                            entry={e}
                            origin={e.origin}
                            date={g.date}
                            adt={hunt?.adt ?? 1}
                            open={expanded === eKey}
                            onToggle={() => {
                              if (expanded === eKey) {
                                setExpanded(null);
                              } else {
                                setExpanded(eKey);
                                void loadExtraRoute(e.origin, e.destination, g.date);
                              }
                            }}
                            flights={
                              expanded === eKey
                                ? sortFlights(
                                    (extraRoutes[eKey]?.flights ?? []).filter(
                                      (f) => f.o === e.origin && f.d === e.destination && flightPasses(f),
                                    ),
                                  )
                                : []
                            }
                            routeLoading={expanded === eKey && !extraRoutes[eKey]}
                            routeNote={undefined}
                            routeSource={extraRoutes[eKey]?.source}
                            onAlert={(dst, d, gw) => openAlert(e.origin, dst, d, gw)}
                            onFlightAlert={(f, fc, fp) => openFlightAlert(f, g.date, fc, fp)}
                            weather={weather[`${g.date}|${e.destination}`] ?? null}
                            showWeather={settings.showWeather}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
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

      {/* ---------- Results: route mode (One-way, Hunt-driven) ---------- */}
      {hunt?.destinations && viewMode === "oneway" && (
        <>
          <div className="results-head">
            <div className="rh-main">
              <p className="rh-title">
                <span className="rh-count">{routeFlights.length}</span> flights found
              </p>
              <span className="rh-sub rh-mono">
                {placesLabel(hunt.origins)} to {placesLabel(hunt.destinations)} · {longDate(hunt.date)}
                {routeData ? ` · ${sourceShort(routeData.source)}` : ""}
              </span>
            </div>
            <button
              type="button"
              className="alert-btn"
              onClick={() =>
                openAlert(
                  resolvePlaces(hunt.origins)[0] ?? "",
                  resolvePlaces(hunt.destinations!)[0] ?? "",
                  hunt.date,
                )
              }
            >
              <BellIcon size={15} /> Trap it
            </button>
          </div>
          {sortPills}
          {routeData?.note && routeData.source !== "error" && <div className="note">{routeData.note}</div>}
          {(routeError || routeData?.source === "error") && !routeLoading && (
            <div className="err">
              {routeError ?? routeData?.note ?? "This route won't load right now."}
              <div>
                <button
                  type="button"
                  className="alert-btn retry-btn"
                  onClick={() => void loadRouteView(hunt.origins, hunt.destinations!, hunt.date, true, hunt.adt)}
                >
                  Retry
                </button>
              </div>
            </div>
          )}
          {routeLoading && !routeData && <FlightCardSkeleton />}
          {routeData && routeData.source !== "error" && routeFlights.length === 0 && !routeLoading && (
            <div className="filtered-empty">
              <span className="big">Trap&apos;s empty — for now</span>
              Nothing on this route and day fits those filters. Tap a greener
              day on the calendar, or set an alert and we&apos;ll buzz you the
              moment a seat shows up.
            </div>
          )}
          {routeFlights.length > 0 && resultView === "map" ? (
            <MapBoard
              origin={routeMapOrigin}
              entries={routeMapEntries}
              date={hunt.date}
              adt={hunt.adt}
              weather={settings.showWeather ? weatherRecord(hunt.date, routeMapEntries.map((e) => e.destination)) : undefined}
              flights={routeFlights}
              onViewFlights={() => setResultView("list")}
              onFlightAlert={(f, fc, fp) => openFlightAlert(f, hunt.date, fc, fp)}
            />
          ) : (
            routeFlights.length > 0 && (
              <div className="flight-card-list">
                {routeFlights.map((f, i) => (
                  <FlightCard
                    key={i}
                    flight={f}
                    date={hunt.date}
                    adt={hunt.adt}
                    tag={
                      f.goWild != null &&
                      f.goWild ===
                        Math.min(
                          ...routeFlights.map((x) => x.goWild ?? Infinity),
                        )
                        ? "Cheapest GoWild"
                        : undefined
                    }
                    onAlert={(fc, fp) => openFlightAlert(f, hunt.date, fc, fp)}
                  />
                ))}
              </div>
            )
          )}
          {/* Window-hunt extra dates: same route, neighbouring days. */}
          {huntExtra.map((g) => {
            const flights = sortFlights((g.route?.flights ?? []).filter(flightPasses));
            return (
              <div key={g.date} className="hunt-group">
                <div className="hunt-group-head">
                  <span className="rh-count">{flights.length}</span> flights · {longDate(g.date)}
                </div>
                {g.route == null ? (
                  <div className="note">Loading {prettyDate(g.date)}…</div>
                ) : flights.length === 0 ? (
                  <div className="note">No flights fit the filters on {prettyDate(g.date)}.</div>
                ) : (
                  <div className="flight-card-list">
                    {flights.map((f, i) => (
                      <FlightCard
                        key={i}
                        flight={f}
                        date={g.date}
                        adt={hunt.adt}
                        onAlert={(fc, fp) => openFlightAlert(f, g.date, fc, fp)}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}

      <NotifyPanel push={push} />

      {/* ---------- DayTripper mode (M6 discovery) ---------- */}
      {viewMode === "daytripper" && (
        <DayTripResults
          groups={dtGroups}
          info={dtInfo}
          running={dtRunning}
          progress={dtProgress}
          error={dtError}
          hasOrigin={origins.length > 0}
          onRetry={() => runDayTripHunt()}
        />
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
                    <strong>Qualifying flights</strong> · from {placesLabel(origins)}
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
                    Nothing from {placesLabel(origins)} gets you to the venue before this
                    game under the current filters. Try the day before, or
                    loosen the filters.
                  </div>
                ))}
            </>
          )}
        </>
      )}

      <div className="foot-note">
        Seats drop the day before departure. Prices include taxes, exactly
        as Frontier shows them. See it? Book it — on Frontier.
      </div>
        </>
      )}

      {/* App-shell views (M8) */}
      {appView === "alerts" && (
        <AlertsView watches={watches} watchStatus={watchStatus} watchesLoaded={watchesLoaded} activeWatchCount={activeWatchCount} push={push} onSetTrap={openNewWatch}
          onOpenWatch={(w) => { setAppView("search"); openWatchRoute(w); }} onDeleteWatch={(id) => void deleteWatchById(id)} onRunHunt={() => setAppView("search")} />
      )}
      {appView === "history" && <HistoryView entries={historyEntries} onReplay={replayHistory} />}
      {appView === "profile" && (
        <ProfileView huntsToday={huntsToday} activeWatchCount={activeWatchCount} settings={settings} onUpdateSettings={updateSettings} onHomeAirport={changeHomeAirport} push={push} />
      )}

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

      {picker && !["origin", "dest"].includes(picker) && (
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
            setOrigins([alertDraft.origin]);
            setDestinations([alertDraft.destination]);
            setDate(alertDraft.date);
            setAlertDraft(null);
          }}
        />
      )}

      {flightAlert && (
        <AlertDialog
          flight={flightAlert.flight}
          date={flightAlert.date}
          fareClass={flightAlert.fareClass}
          farePrice={flightAlert.farePrice}
          defaultTravelers={hunt?.adt ?? pax}
          saving={flightAlertSaving}
          error={flightAlertError}
          onClose={() => setFlightAlert(null)}
          onCreate={(d) => void createFlightAlert(d)}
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

