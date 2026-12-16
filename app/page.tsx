"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AIRPORTS, METROS, METRO_LIST, ORIGINS, expandPlace, isMetro } from "@/lib/airports";

/* ---------------- Types (mirror the API responses) ---------------- */

interface ScanEntry {
  destination: string;
  city: string;
  flightCount: number;
  nonstopCount: number;
  bestGoWild: number | null;
  bestGoWildSeats: string | null;
  bestGoWildDepartTime: string | null;
  bestGoWildNonstop: boolean;
  bestCash: number | null;
  bestCashNonstop: boolean;
}

type DataSource = "live" | "stale" | "seed" | "mixed" | "error";

interface ScanResponse {
  origin: string;
  date: string;
  source: DataSource;
  note?: string;
  entries: ScanEntry[];
  /** True when the server is revalidating stale/missing routes in the background. */
  refreshing?: boolean;
  pendingCount?: number;
  fetchedAt: string;
}

interface FlightFare {
  flightNumbers: string;
  departISO: string;
  arriveISO: string;
  departTime: string;
  arriveTime: string;
  stops: number;
  stopsText: string;
  duration: string;
  goWild: number | null;
  goWildSeats: string | null;
  cash: number | null;
  discountDen: number | null;
  nextDayArrival: boolean;
}

interface FaresResponse {
  flights: FlightFare[];
  source: "live" | "stale" | "seed" | "error";
  note?: string;
  fetchedAt?: string;
}

interface CalendarDay {
  date: string;
  bestGoWild: number | null;
  bestGoWildSeats: string | null;
  flightCount: number;
  status: "ok" | "stale" | "seed" | "pending" | "past";
}

interface CalendarResponse {
  origin: string;
  destination: string;
  month: string;
  source: string;
  days: CalendarDay[];
  /** True when the server is background-filling stale/pending days. */
  refreshing?: boolean;
  pendingCount?: number;
  fetchedAt: string;
}

interface Watch {
  id: string;
  origin: string;
  destination: string;
  /** Metro extension: origin/destination hold the primary member airport;
   *  these hold the metro code when the trap covers a whole city. */
  originMetro?: string;
  destinationMetro?: string;
  date: string;
  maxPrice: number;
  nonstopOnly: boolean;
  departAfter: number | null;
  createdAt: string;
}

/** A flight merged from a (possibly metro) fan-out, tagged with its
 *  ACTUAL origin/destination airports — ORD vs MDW always visible. */
interface TaggedFlight extends FlightFare {
  o: string;
  d: string;
}

/** Merged route view across every airport pair a place selection covers. */
interface RouteData {
  flights: TaggedFlight[];
  source: DataSource;
  note?: string;
  fetchedAt?: string;
}

/** Merged board across every origin airport a place selection covers. */
interface MergedScan {
  origin: string;
  date: string;
  source: DataSource;
  note?: string;
  entries: (ScanEntry & { origin: string })[];
  refreshing?: boolean;
  pendingCount?: number;
  fetchedAt: string;
}

/** City line for a place code (airport or metro) in pickers/buttons. */
function placeCityLine(code: string): string {
  if (isMetro(code)) return `${METROS[code].name} — all airports`;
  return AIRPORTS[code] ?? code;
}

type WatchStatus =
  | { kind: "checking" }
  | { kind: "watching"; checkedAt: string; unverified?: boolean }
  | { kind: "hit"; checkedAt: string; price: number; seats: string | null }
  | { kind: "past" }
  | { kind: "error"; checkedAt: string };

interface WatchDraft {
  origin: string;
  destination: string;
  date: string;
  maxPrice: number;
  nonstopOnly: boolean;
  departAfter: number | null;
}

type PushState =
  | "checking"
  | "browser"
  | "ready"
  | "subscribed"
  | "denied"
  | "unsupported"
  | "busy";

/* ---------------- Helpers ---------------- */

function fmtDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function money(n: number | null): string {
  return n == null ? "—" : `$${n.toFixed(2)}`;
}

/** Whole dollars without cents ($50, not $50.00) — watch caps and chips agree. */
function moneyWhole(n: number | null): string {
  if (n == null) return "—";
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

function seatsInfo(raw: string | null): { text: string; low: boolean } | null {
  if (!raw) return null;
  const m = raw.match(/\d+/);
  if (m) {
    const n = parseInt(m[0], 10);
    return { text: `${n} seat${n === 1 ? "" : "s"} left`, low: n <= 3 };
  }
  return { text: raw, low: false };
}

/** Numeric seat count from a Frontier seats string ("2 Seats Left!"), or null. */
function seatCount(raw: string | null): number | null {
  if (!raw) return null;
  const m = raw.match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
}

/** Minutes after midnight from an ISO string ("2026-12-18T06:01:00") or "6:01 AM". */
function timeToMinutes(iso: string, formatted: string): number | null {
  if (iso && iso.includes("T")) {
    const t = iso.slice(11, 16);
    const [h, m] = t.split(":").map(Number);
    if (Number.isFinite(h) && Number.isFinite(m)) return h * 60 + m;
  }
  const m = formatted.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!m) return null;
  let h = parseInt(m[1], 10) % 12;
  if (/PM/i.test(m[3])) h += 12;
  return h * 60 + parseInt(m[2], 10);
}

function durationMinutes(duration: string): number {
  const h = duration.match(/(\d+)\s*h/);
  const m = duration.match(/(\d+)\s*m/);
  if (!h && !m) return Infinity;
  return (h ? parseInt(h[1], 10) * 60 : 0) + (m ? parseInt(m[1], 10) : 0);
}

function prettyDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function bookingUrl(origin: string, destination: string, date: string): string {
  return `https://booking.flyfrontier.com/Flight/InternalSelect?o1=${origin}&d1=${destination}&dd1=${date}&ADT=1&mon=true&promo=`;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

function sourceShort(s: DataSource | undefined | null): string {
  switch (s) {
    case "live":
      return "Live";
    case "stale":
    case "seed":
      return "Last verified";
    case "mixed":
      return "Partial";
    case "error":
      return "No data";
    default:
      return "…";
  }
}

const AIRPORT_LIST = Object.entries(AIRPORTS)
  .map(([code, city]) => ({ code, city }))
  .sort((a, b) => a.code.localeCompare(b.code));

const PRICE_CHIPS: (number | null)[] = [null, 20, 30, 50, 75];
const DEPART_CHIPS: { label: string; minutes: number | null }[] = [
  { label: "Any time", minutes: null },
  { label: "After 6 AM", minutes: 360 },
  { label: "After 8:30 AM", minutes: 510 },
  { label: "After noon", minutes: 720 },
  { label: "After 5 PM", minutes: 1020 },
];
const WATCH_PRICE_CHIPS = [25, 50, 75, 100];
const DEFAULT_WATCH: Pick<WatchDraft, "maxPrice" | "nonstopOnly" | "departAfter"> = {
  maxPrice: 50,
  nonstopOnly: true,
  departAfter: 510, // After 8:30 AM — his standing rule
};
const UI_STORAGE_KEY = "gowild-board-ui-v1";

/* ---------------- Icons ---------------- */

function PlaneIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.5 15.5v-2l-8.5-5V3.2a1.2 1.2 0 0 0-2 0v5.3l-8.5 5v2l8.5-2.6v5.4l-2.3 1.7v1.5l3.3-1 3.3 1v-1.5l-2.3-1.7v-5.4l8.5 2.6z" />
    </svg>
  );
}

function BellIcon({ size = 19 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 22a2.4 2.4 0 0 0 2.4-2.4H9.6A2.4 2.4 0 0 0 12 22zm7-5.3v1.3H5v-1.3l1.8-1.8V10a5.2 5.2 0 0 1 4-5.1V4a1.2 1.2 0 0 1 2.4 0v.9a5.2 5.2 0 0 1 4 5.1v4.9L19 16.7z" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.65 6.35A8 8 0 1 0 19.73 14h-2.08a6 6 0 1 1-1.41-6.24L13 11h7V4l-2.35 2.35z" />
    </svg>
  );
}

function SwapIcon() {
  // Hand-drawn vertical-swap glyph (up arrow + down arrow, stroke-based) —
  // the old one was the stock Material swap icon rotated 90°, which read as
  // a sideways horizontal swap and looked pasted-in.
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 20V5" />
      <path d="M4 7.5L7 4.5l3 3" />
      <path d="M17 4v15" />
      <path d="M14 16.5l3 3 3-3" />
    </svg>
  );
}

/* ---------------- Push status hook (shared by banner + panel) ---------------- */

function usePushStatus() {
  const [state, setState] = useState<PushState>("checking");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setState("unsupported");
        return;
      }
      try {
        await navigator.serviceWorker.register("/sw.js");
      } catch {
        /* registration failure surfaces when subscribing */
      }
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as unknown as { standalone?: boolean }).standalone === true;
      if (!standalone) {
        setState("browser");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      setState(existing ? "subscribed" : "ready");
    })();
  }, []);

  const subscribe = useCallback(async () => {
    setState("busy");
    setMsg(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState("denied");
        return;
      }
      const keyRes = await fetch("/api/vapid-public-key");
      if (!keyRes.ok) throw new Error("Alerts aren't set up on the server yet.");
      const { key } = (await keyRes.json()) as { key: string };
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key) as BufferSource,
      });
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error("Couldn't save your alerts setting. Try again.");
      setState("subscribed");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Couldn't turn alerts on. Try again.");
      setState("ready");
    }
  }, []);

  return { state, msg, subscribe };
}

type PushStatus = ReturnType<typeof usePushStatus>;

/* ---------------- Main ---------------- */

export default function Home() {
  const todayStr = useMemo(() => fmtDate(new Date()), []);
  const [origin, setOrigin] = useState("DFW");
  const [destination, setDestination] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"oneway" | "calendar">("oneway");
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
  const [departAfter, setDepartAfter] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<"price" | "earliest" | "shortest">("price");

  const [picker, setPicker] = useState<"origin" | "dest" | "nw-origin" | "nw-dest" | null>(null);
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
          viewMode: "oneway" | "calendar";
          nonstopOnly: boolean;
          maxPrice: number | null;
          departAfter: number | null;
          sortBy: "price" | "earliest" | "shortest";
        }>;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (s.origin) setOrigin(s.origin);
        if (s.viewMode) setViewMode(s.viewMode);
        if (s.destination !== undefined) setDestination(s.destination);
        if (s.date && s.date >= fmtDate(new Date())) setDate(s.date);
        if (typeof s.nonstopOnly === "boolean") setNonstopOnly(s.nonstopOnly);
        if (s.maxPrice !== undefined) setMaxPrice(s.maxPrice);
        if (s.departAfter !== undefined) setDepartAfter(s.departAfter);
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
        JSON.stringify({ origin, destination, date, viewMode, nonstopOnly, maxPrice, departAfter, sortBy }),
      );
    } catch {
      /* ignore */
    }
  }, [restored, origin, destination, date, viewMode, nonstopOnly, maxPrice, departAfter, sortBy]);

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
          ? { code: METROS[place].members[0], metro: place }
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
      if (departAfter != null) {
        const mins = timeToMinutes(f.departISO, f.departTime);
        if (mins == null || mins < departAfter) return false;
      }
      return true;
    },
    [nonstopOnly, maxPrice, departAfter],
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
      if (departAfter != null) {
        if (!e.bestGoWildDepartTime) return false;
        const mins = timeToMinutes("", e.bestGoWildDepartTime);
        if (mins == null || mins < departAfter) return false;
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
  }, [scan, nonstopOnly, maxPrice, departAfter, sortBy]);

  const routeFlights = useMemo(
    () => sortFlights((routeData?.flights ?? []).filter(flightPasses)),
    [routeData, flightPasses, sortFlights],
  );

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
            <span className="brand-line-2">Board</span>
          </span>
          <span className="brand-sub">Quit searching. Start hunting.</span>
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
            <b>+ Set a trap</b>, or search a route below and tap the bell on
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

      {/* ---------- Search ---------- */}
      <section className="panel">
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

        {/* Mode tabs (the reference's ONE-WAY / CALENDAR switch): the
            month calendar is a first-class mode, not a panel buried
            under route results. */}
        <div className="mode-tabs" role="tablist" aria-label="Search mode">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "oneway"}
            className={viewMode === "oneway" ? "active" : ""}
            onClick={() => setViewMode("oneway")}
          >
            One-way
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "calendar"}
            className={viewMode === "calendar" ? "active" : ""}
            onClick={() => setViewMode("calendar")}
          >
            Calendar
          </button>
        </div>

        {viewMode === "oneway" && (
        <div style={{ marginTop: 16 }}>
          <div className="date-row">
            {days.map((d) => (
              <button
                key={d.value}
                type="button"
                className={`date-pill${d.value === date ? " active" : ""}`}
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
          <span className="controls-label" id="nonstop-lbl">
            Nonstop only
          </span>
          <label className="switch">
            <input
              type="checkbox"
              checked={nonstopOnly}
              onChange={(e) => setNonstopOnly(e.target.checked)}
              aria-labelledby="nonstop-lbl"
            />
            <span className="track" />
          </label>
        </div>
      </section>

      {/* ---------- Filters ---------- */}
      <section className="panel">
        <div className="filter-group-lbl">Max GoWild price</div>
        <div className="filter-row">
          {PRICE_CHIPS.map((p) => (
            <button
              key={String(p)}
              type="button"
              className={`fchip${maxPrice === p ? " active" : ""}`}
              onClick={() => setMaxPrice(p)}
            >
              {p == null ? "Any price" : `≤ $${p}`}
            </button>
          ))}
        </div>
        <div className="filter-group-lbl">Departure time</div>
        <div className="filter-row">
          {DEPART_CHIPS.map((c) => (
            <button
              key={c.label}
              type="button"
              className={`fchip${departAfter === c.minutes ? " active" : ""}`}
              onClick={() => setDepartAfter(c.minutes)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="filter-group-lbl">Sort by</div>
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

      {/* ---------- Results: board mode ---------- */}
      {!destination && viewMode === "oneway" && (
        <>
          {scan?.note && scan.source !== "error" && <div className="note">{scan.note}</div>}
          {scan?.refreshing && boardEntries.length === 0 && scan?.note && (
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
          {((scanLoading && !scan) || (scan?.refreshing && boardEntries.length === 0)) && (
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
          {boardEntries.length > 0 && (
            <div className="flight-card-list" style={{ marginTop: 24 }}>
              {boardEntries.map((e) => {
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
          {scan && boardEntries.length === 0 && scan.source !== "error" && !scan.refreshing && (
            <div className="filtered-empty">
              <span className="big">Nothing in the trap</span>
              No fares fit those filters. Loosen the price cap or shift a
              day — the cheap seats usually land the day before departure.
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

      <div className="foot-note">
        Seats drop the day before departure. Prices include taxes, exactly
        as Frontier shows them. See it? Book it — on Frontier.
      </div>

      {/* ---------- Sheets ---------- */}
      {picker && (
        <AirportPicker
          title={
            picker === "origin" || picker === "nw-origin"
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

/* ---------------- Watch rule fields (shared by both sheets) ---------------- */

function WatchRuleFields({
  draft,
  onChange,
}: {
  draft: WatchDraft;
  onChange: (d: WatchDraft) => void;
}) {
  return (
    <>
      <div className="filter-row" style={{ marginTop: 12 }}>
        {WATCH_PRICE_CHIPS.map((p) => (
          <button
            key={p}
            type="button"
            className={`fchip${draft.maxPrice === p ? " active" : ""}`}
            onClick={() => onChange({ ...draft, maxPrice: p })}
          >
            ${p}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
        <span style={{ color: "var(--muted)", fontSize: 14, fontWeight: 600 }}>Max $</span>
        <input
          type="number"
          inputMode="decimal"
          min={1}
          max={10000}
          value={draft.maxPrice}
          onChange={(e) =>
            onChange({ ...draft, maxPrice: Math.max(0, Number(e.target.value) || 0) })
          }
          className="sheet-search"
          style={{ flex: 1 }}
          aria-label="Max price in dollars"
        />
      </div>
      <div className="controls-row">
        <span className="controls-label">Nonstop only</span>
        <label className="switch">
          <input
            type="checkbox"
            checked={draft.nonstopOnly}
            onChange={(e) => onChange({ ...draft, nonstopOnly: e.target.checked })}
            aria-label="Nonstop only"
          />
          <span className="track" />
        </label>
      </div>
      <div className="filter-group-lbl">Depart after</div>
      <div className="filter-row">
        {DEPART_CHIPS.map((c) => (
          <button
            key={c.label}
            type="button"
            className={`fchip${draft.departAfter === c.minutes ? " active" : ""}`}
            onClick={() => onChange({ ...draft, departAfter: c.minutes })}
          >
            {c.label}
          </button>
        ))}
      </div>
    </>
  );
}

/* ---------------- Alert sheet ---------------- */

function WatchSheet({
  title,
  subtitle,
  draft,
  onChange,
  error,
  saving,
  onSave,
  onCancel,
  onDateTap,
}: {
  title: string;
  subtitle: string;
  draft: WatchDraft;
  onChange: (d: WatchDraft) => void;
  error: string | null;
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
  onDateTap: () => void;
}) {
  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Create fare watch">
        <div className="sheet-grip" />
        <h3>{title}</h3>
        <button
          type="button"
          onClick={onDateTap}
          style={{
            background: "none",
            border: "none",
            padding: 0,
            textAlign: "left",
            cursor: "pointer",
            color: "var(--muted)",
            fontSize: 13.5,
            lineHeight: 1.55,
          }}
        >
          {subtitle} <span style={{ color: "var(--accent)", fontWeight: 700 }}>Change day</span>
        </button>
        <WatchRuleFields draft={draft} onChange={onChange} />
        {error && <div className="err">{error}</div>}
        <button
          type="button"
          className="btn-primary"
          onClick={onSave}
          disabled={saving || draft.maxPrice <= 0}
        >
          {saving ? "Setting…" : "Set the trap"}
        </button>
        <button type="button" className="sheet-cancel" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/* ---------------- Watch card (reference alert-card anatomy) ---------------- */

function WatchCard({
  watch: w,
  status: st,
  onOpen,
  onDelete,
}: {
  watch: Watch;
  status: WatchStatus | undefined;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const isHit = st?.kind === "hit";
  const dateTag = new Date(`${w.date}T12:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const chip: { cls: string; label: string } =
    st?.kind === "hit"
      ? { cls: "status-chip-good", label: "Matched" }
      : st?.kind === "watching"
        ? st.unverified
          ? { cls: "status-chip-warn", label: "Unverified" }
          : { cls: "", label: "Watching" }
        : st?.kind === "error"
          ? { cls: "status-chip-bad", label: "Check failed" }
          : st?.kind === "past"
            ? { cls: "", label: "Passed" }
            : { cls: "", label: "Checking" };

  const statusLine =
    !st || st.kind === "checking"
      ? "Armed · checking now…"
      : st.kind === "hit"
        ? `Hit at ${clockTime(st.checkedAt)} — book it before it blinks`
        : st.kind === "watching"
          ? st.unverified
            ? `Armed · checked ${clockTime(st.checkedAt)} · no live prices right now`
            : `Armed · checked ${clockTime(st.checkedAt)} · nothing yet`
          : st.kind === "error"
            ? "Armed · couldn't check just now"
            : "Date passed";

  const departLabel =
    w.departAfter != null
      ? (DEPART_CHIPS.find((c) => c.minutes === w.departAfter)?.label ??
        `After ${Math.floor(w.departAfter / 60)}:${String(w.departAfter % 60).padStart(2, "0")}`)
      : null;

  const hitSeats = isHit ? seatsInfo(st.seats) : null;

  // Metro traps display the metro code big, member airports underneath.
  const oCode = w.originMetro ?? w.origin;
  const dCode = w.destinationMetro ?? w.destination;
  const oSub = w.originMetro
    ? METROS[w.originMetro].members.join(" · ")
    : (AIRPORTS[w.origin] ?? "");
  const dSub = w.destinationMetro
    ? METROS[w.destinationMetro].members.join(" · ")
    : (AIRPORTS[w.destination] ?? "");

  return (
    <article className={`alert-card${isHit ? " alert-card-hot" : ""}`}>
      <div className="alert-card-head">
        <div className="alert-card-id">
          <span className="alert-date-tag">{dateTag}</span>
          <span className={`status-chip ${chip.cls}`}>{chip.label}</span>
        </div>
        <div className="alert-headline-fare">
          {isHit ? (
            <>
              <strong className="fare-price-gowild">{price(st.price)}</strong>
              <span>GoWild</span>
            </>
          ) : (
            <>
              <strong>≤ {moneyWhole(w.maxPrice)}</strong>
              <span>Trap cap</span>
            </>
          )}
        </div>
      </div>

      <div className="alert-meta-row">
        <span className="alert-meta-chips">
          <span className="alert-chip">{w.nonstopOnly ? "Nonstop only" : "Any stops"}</span>
          {departLabel && <span className="alert-chip">{departLabel}</span>}
        </span>
        {hitSeats && <span className="alert-chip alert-chip-seats">{hitSeats.text}</span>}
      </div>

      <div
        className="alert-route flight-route"
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter") onOpen();
        }}
        aria-label={`See flights for ${oCode} to ${dCode} on ${prettyDate(w.date)}`}
      >
        <div className="flight-endpoint">
          <strong>{oCode}</strong>
          <span>{oSub}</span>
        </div>
        <div className="flight-path" aria-hidden="true">
          <span className="flight-path-track">
            <span className="flight-path-plane">
              <PlaneIcon size={17} />
            </span>
          </span>
          <div className="flight-path-label">
            <span className="flight-path-nonstop">{prettyDate(w.date)}</span>
          </div>
        </div>
        <div className="flight-endpoint flight-endpoint-arr">
          <strong>{dCode}</strong>
          <span>{dSub}</span>
        </div>
      </div>

      <div className="alert-statbar">
        <div className="alert-stats">
          <span className="flight-stat">{statusLine}</span>
        </div>
        <div className="alert-actions">
          {isHit && (
            <a
              className="book-button"
              href={bookingUrl(w.origin, w.destination, w.date)}
              target="_blank"
              rel="noreferrer"
            >
              Book
            </a>
          )}
          <button
            type="button"
            className="alert-card-delete"
            onClick={onDelete}
            aria-label={`Delete trap ${oCode} to ${dCode}`}
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}

/* ---------------- Destination card (board mode) ---------------- */

function DestCard({
  entry: e,
  origin,
  date,
  open,
  onToggle,
  flights,
  routeLoading,
  routeNote,
  routeSource,
  onAlert,
}: {
  entry: ScanEntry;
  origin: string;
  date: string;
  open: boolean;
  onToggle: () => void;
  flights: TaggedFlight[];
  routeLoading: boolean;
  routeNote?: string;
  routeSource?: DataSource;
  onAlert: (destination: string, date: string, currentGoWild: number | null) => void;
}) {
  const seats = seatsInfo(e.bestGoWildSeats);
  const gwSeats = seatCount(e.bestGoWildSeats);
  return (
    <article className={`dest-card${open ? " open" : ""}`}>
      <button type="button" className="dest-card-main" onClick={onToggle} aria-expanded={open}>
        <span className="dest-card-top">
          <span>
            {origin} → {e.destination}
          </span>
          <span>{longDate(date)}</span>
        </span>
        {/* Price dominates the tile (the reference's hierarchy) — the
            destination name is a condensed line under it, not the hero. */}
        <span className="dest-card-fare">
          {e.bestGoWild != null ? (
            <span className="flight-headline-fare">
              <strong className="fare-price-gowild">{price(e.bestGoWild)}</strong>
              <span className="fare-price-gowild">GoWild</span>
              {(gwSeats != null || seats) && (
                <small className="seats-green">
                  {gwSeats != null ? `Seats: ${gwSeats}` : seats!.text}
                </small>
              )}
            </span>
          ) : e.bestCash != null ? (
            <span className="flight-headline-fare">
              <strong className="fare-price-standard">{price(e.bestCash)}</strong>
              <span className="fare-price-standard">Standard</span>
              <small>No GoWild seats</small>
            </span>
          ) : (
            <span className="gw-none">No fares yet</span>
          )}
          <span
            className="details-chevron"
            style={open ? { transform: "rotate(180deg)" } : undefined}
            aria-hidden="true"
          >
            <ChevronIcon />
          </span>
        </span>
        <span className="dest-card-name">
          <span className="dest-card-code">{e.destination}</span>
          <span className="dest-card-city">{e.city}</span>
        </span>
        <span className="dest-card-meta">
          <span className={e.nonstopCount > 0 ? "res-good" : ""}>
            {e.nonstopCount > 0 ? `${e.nonstopCount} nonstop` : "Connecting only"}
          </span>
          <span>
            {e.flightCount} flight{e.flightCount === 1 ? "" : "s"}
          </span>
          {e.bestGoWildDepartTime && <span>GoWild departs {e.bestGoWildDepartTime}</span>}
          {e.bestGoWild != null && e.bestCash != null && (
            <span>Cash {money(e.bestCash)}</span>
          )}
        </span>
      </button>

      {open && (
        <div className="dest-expand-2">
          <div className="dest-expand-head">
            <span className="rh-sub">
              {prettyDate(date)} · {origin} → {e.destination}
            </span>
            <button type="button" className="alert-btn small" onClick={() => onAlert(e.destination, date, e.bestGoWild)}>
              <BellIcon size={14} /> Trap it
            </button>
          </div>
          {routeLoading && (
            <div aria-hidden="true" style={{ padding: "8px 0" }}>
              <div className="sk" style={{ width: "70%", height: 24 }} />
              <div className="sk sk-line" style={{ width: "45%", marginTop: 12 }} />
            </div>
          )}
          {routeNote && <div className="note">{routeNote}</div>}
          {!routeLoading && flights.length === 0 && routeSource !== "error" && !routeNote && (
            <div className="note">No flights match the current filters for this route.</div>
          )}
          {flights.length > 0 && (
            <div className="flight-card-list" style={{ marginTop: 10 }}>
              {flights.map((f, i) => (
                <FlightCard
                  key={i}
                  flight={f}
                  date={date}
                  tag={
                    f.goWild != null &&
                    f.goWild === Math.min(...flights.map((x) => x.goWild ?? Infinity))
                      ? "Cheapest GoWild"
                      : undefined
                  }
                  onAlert={() => onAlert(e.destination, date, f.goWild)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

/* ---------------- Flight card (reference anatomy) ---------------- */

/** Whole-dollar hero price like the reference cards ($16, not $16.00);
 *  cents stay exact when the fare has them ($15.50). */
function price(n: number): string {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

function longDate(dateStr: string): string {
  return new Date(`${dateStr}T12:00:00`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function arriveLabel(f: FlightFare): string {
  const d = new Date(f.arriveISO);
  if (Number.isNaN(d.getTime())) return "";
  return `Arrives ${d.toLocaleDateString("en-US", { month: "long", day: "numeric" })}`;
}

/** Sentence-case stops clause for the card's depart/arrive sentence. */
function stopsSentence(f: FlightFare): string {
  const t = (f.stopsText || "").trim();
  if (t) return /nonstop/i.test(t) ? "Nonstop." : `${t}.`;
  return f.stops === 0 ? "Nonstop." : `${f.stops} stop${f.stops === 1 ? "" : "s"}.`;
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function CalIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

type FareKind = "gowild" | "discount-den" | "standard";

const FARE_KIND_LABEL: Record<FareKind, string> = {
  gowild: "GoWild",
  "discount-den": "Discount Den",
  standard: "Standard",
};

function FlightCard({
  flight: f,
  date,
  tag,
  onAlert,
}: {
  /** Tagged with its ACTUAL airports (f.o / f.d) — metro merges depend on it. */
  flight: TaggedFlight;
  date: string;
  tag?: string;
  onAlert: () => void;
}) {
  const origin = f.o;
  const destination = f.d;
  const [expanded, setExpanded] = useState(false);
  const gwSeats = seatCount(f.goWildSeats);
  const gwSeatsRaw = seatsInfo(f.goWildSeats);

  // Headline fare: GoWild when it exists, else the cheapest bookable fare,
  // labelled and coloured by its own class — the reference card's rule.
  const headline: { kind: FareKind; value: number } | null =
    f.goWild != null
      ? { kind: "gowild", value: f.goWild }
      : f.discountDen != null
        ? { kind: "discount-den", value: f.discountDen }
        : f.cash != null
          ? { kind: "standard", value: f.cash }
          : null;

  const headlineSmall =
    headline?.kind === "gowild"
      ? gwSeats != null
        ? `Seats: ${gwSeats}`
        : gwSeatsRaw
          ? gwSeatsRaw.text
          : "Pass fare"
      : headline
        ? "No GoWild seats"
        : "";

  const fareCell = (
    kind: FareKind,
    value: number | null,
    sub: string,
  ) => (
    <div className={`fare-detail fare-detail-${kind}`}>
      <span>{FARE_KIND_LABEL[kind]}</span>
      {value != null ? (
        <strong className={`fare-price-${kind}`}>{price(value)}</strong>
      ) : (
        <strong className="fd-none">{kind === "gowild" ? "No GoWild" : "—"}</strong>
      )}
      <small>{sub}</small>
    </div>
  );

  return (
    <article className={`flight-card${expanded ? " is-expanded" : ""}`}>
      <div className="flight-card-head">
        <div className="flight-option">
          {tag && <span className="flight-option-tag">{tag}</span>}
          <span className="flight-option-date">{longDate(date)}</span>
        </div>
        {headline && (
          <div className="flight-headline-fare">
            <strong className={`fare-price-${headline.kind}`}>{price(headline.value)}</strong>
            <span className={`fare-price-${headline.kind}`}>{FARE_KIND_LABEL[headline.kind]}</span>
            {headlineSmall && (
              <small className={headline.kind === "gowild" ? "seats-green" : undefined}>
                {headlineSmall}
              </small>
            )}
          </div>
        )}
      </div>

      {/* The reference card's body is ONE sentence — departs/arrives/stops —
          not a big-times route row. The times live here and in Details. */}
      <p className="flight-sentence">
        Departs {f.departTime} from {origin}, arrives {f.arriveTime} in {destination}
        {f.nextDayArrival ? " (+1 day)" : ""}. {stopsSentence(f)}
      </p>

      <div className="flight-statbar">
        <div className="flight-stats">
          <span className="flight-stat">
            <ClockIcon />
            {f.duration}
          </span>
          <span className={`flight-stat flight-stat-stops ${f.stops === 0 ? "res-good" : "res-warn"}`}>
            <span className="flight-stat-dot" aria-hidden="true" />
            {f.stops === 0 ? "Nonstop" : f.stopsText}
          </span>
          <span className="flight-stat">
            <CalIcon />
            {f.flightNumbers}
          </span>
        </div>
        <div className="flight-actions">
          <button
            type="button"
            className="details-button"
            onClick={() => setExpanded((x) => !x)}
            aria-expanded={expanded}
            aria-label={`Details for flight ${f.flightNumbers}`}
          >
            <span className="details-chevron">
              <ChevronIcon />
            </span>
          </button>
          <button
            type="button"
            className="alert-bell-button"
            onClick={onAlert}
            aria-label={`Set a trap for flight ${f.flightNumbers}`}
            title="Trap it"
          >
            <BellIcon size={17} />
          </button>
          <a
            className="book-link"
            href={bookingUrl(origin, destination, date)}
            target="_blank"
            rel="noreferrer"
            aria-label={`Book ${origin} to ${destination} on Frontier`}
          >
            Book
          </a>
        </div>
      </div>

      {expanded && (
        <div className="flight-card-details">
          <div className="fare-breakdown">
            {fareCell(
              "gowild",
              f.goWild,
              f.goWild == null
                ? "No pass seats"
                : gwSeats != null
                  ? `Seats: ${gwSeats}`
                  : gwSeatsRaw
                    ? gwSeatsRaw.text
                    : "Pass fare",
            )}
            {fareCell("discount-den", f.discountDen, "Members fare")}
            {fareCell("standard", f.cash, "Regular fare")}
          </div>
          <div className="segment-breakdown">
            <div className="segment-breakdown-head">
              <span>Flights</span>
              <strong>{f.duration}</strong>
            </div>
            <div className="segment-group">
              <div className="segment-row">
                <div>
                  <strong>
                    {origin} to {destination}
                  </strong>
                  <span>
                    Flight {f.flightNumbers}
                    {f.stops > 0 ? ` · ${f.stopsText}` : ""}
                  </span>
                </div>
                <div>
                  <strong>
                    {f.departTime} - {f.arriveTime}
                  </strong>
                  {f.nextDayArrival && <span>{arriveLabel(f)}</span>}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

/* ---------------- Calendar ---------------- */

function CalendarPanel({
  origin,
  destination,
  month,
  onMonthChange,
  calendar,
  loading,
  error,
  onRetry,
  selectedDate,
  onPickDay,
  todayStr,
}: {
  origin: string;
  destination: string;
  month: string;
  onMonthChange: (m: string) => void;
  calendar: CalendarResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  selectedDate: string;
  onPickDay: (d: string) => void;
  todayStr: string;
}) {
  const [y, m] = month.split("-").map(Number);
  const monthLabel = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const monthName = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    timeZone: "UTC",
  });
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const dayCount = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const byDate = new Map((calendar?.days ?? []).map((d) => [d.date, d]));
  const showSkeleton = loading && (!calendar || calendar.month !== month);

  const shiftMonth = (delta: number) => {
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    onMonthChange(
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`,
    );
  };
  const currentMonth = todayStr.slice(0, 7);
  const maxMonth = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 3);
    return fmtDate(d).slice(0, 7);
  })();

  const cells: (number | null)[] = [
    ...Array<null>(firstDow).fill(null),
    ...Array.from({ length: dayCount }, (_, i) => i + 1),
  ];

  const priceClass = (p: number) => (p <= 20 ? "g1" : p <= 35 ? "g2" : p <= 55 ? "g3" : "g4");

  return (
    <section className="panel">
      <div className="cal-head">
        <button type="button" className="cal-nav" onClick={() => shiftMonth(-1)} disabled={month <= currentMonth} aria-label="Previous month">
          ‹
        </button>
        <h3>
          {origin} → {destination} · {monthLabel}
        </h3>
        <button type="button" className="cal-nav" onClick={() => shiftMonth(1)} disabled={month >= maxMonth} aria-label="Next month">
          ›
        </button>
      </div>
      {loading && <div className="cal-status">Loading {monthName} prices…</div>}
      {!loading && calendar?.refreshing && (
        <div className="cal-status">
          Refreshing… still sweeping some days in {monthName} — prices fill
          in on their own.
        </div>
      )}
      {error && !calendar && (
        <div className="err" style={{ marginTop: 0, marginBottom: 10 }}>
          {error}
          <div>
            <button type="button" className="alert-btn retry-btn" onClick={onRetry}>
              Retry
            </button>
          </div>
        </div>
      )}
      <div className="cal-grid">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <div className="cal-dow" key={i}>
            {d}
          </div>
        ))}
        {cells.map((dom, i) => {
          if (dom == null) return <div className="cal-day blank" key={i} />;
          const dateStr = `${month}-${String(dom).padStart(2, "0")}`;
          const day = byDate.get(dateStr);
          const isPast = dateStr < todayStr;
          const fetched =
            day && (day.status === "ok" || day.status === "stale");
          const cls = [
            "cal-day",
            isPast ? "past" : "",
            showSkeleton ? "loading" : "",
            day?.status === "seed" ? "seed" : "",
            fetched && day.flightCount === 0 ? "noflights" : "",
            day?.bestGoWild != null ? priceClass(day.bestGoWild) : "",
            dateStr === selectedDate ? "selected" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={i}
              type="button"
              className={cls}
              disabled={isPast}
              onClick={() => onPickDay(dateStr)}
              aria-label={`${prettyDate(dateStr)}${day?.bestGoWild != null ? `, GoWild ${money(day.bestGoWild)}` : ""}`}
            >
              <span className="cd-num">{dom}</span>
              {showSkeleton ? (
                <span className="cd-none">&nbsp;</span>
              ) : day?.bestGoWild != null ? (
                <span className="cd-price">${Math.round(day.bestGoWild)}</span>
              ) : fetched && day.flightCount > 0 ? (
                <span className="cd-none">—</span>
              ) : day && day.status === "seed" ? (
                <span className="cd-none">—</span>
              ) : day && day.status === "pending" ? (
                <span className="cd-none">…</span>
              ) : (
                <span className="cd-none">&nbsp;</span>
              )}
            </button>
          );
        })}
      </div>
      <div className="cal-legend">
        Green = cheapest GoWild that day (darker is cheaper). — means flights
        run but no GoWild yet. … means that day is still being fetched — it
        fills in on its own. A dashed border means older verified prices.
        Tap a day to see its flights, then tap Trap it and we keep watch
        it for you.
      </div>
    </section>
  );
}

/* ---------------- Airport picker sheet ---------------- */

function AirportPicker({
  title,
  allowAnywhere,
  current,
  onClose,
  onPick,
}: {
  title: string;
  allowAnywhere: boolean;
  current: string | null;
  onClose: () => void;
  onPick: (code: string | null) => void;
}) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const list = AIRPORT_LIST.filter(
    (a) => !query || a.code.toLowerCase().includes(query) || a.city.toLowerCase().includes(query),
  );
  const metroMatches = METRO_LIST.filter(
    (m) =>
      !query ||
      m.name.toLowerCase().includes(query) ||
      m.code.toLowerCase().includes(query) ||
      m.members.some((c) => c.toLowerCase().includes(query)),
  );
  const home = list.filter((a) => ORIGINS.some((o) => o.code === a.code));
  const rest = list.filter((a) => !ORIGINS.some((o) => o.code === a.code));
  const groups: { label: string | null; items: typeof list }[] = query
    ? [{ label: null, items: list }]
    : [
        { label: "Home airports", items: home },
        { label: "All airports", items: rest },
      ];
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="sheet-grip" />
        <h3>{title}</h3>
        <input
          className="sheet-search"
          placeholder="Search city or airport code"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
        />
        <div className="sheet-list">
          {allowAnywhere && !query && (
            <button type="button" className="sheet-item anywhere" onClick={() => onPick(null)}>
              <span className="si-code">Anywhere</span>
              <span className="si-city">Every destination</span>
              {current === null && <span className="si-check">✓</span>}
            </button>
          )}
          {metroMatches.length > 0 && (
            <div>
              {!query && <div className="sheet-group-lbl">Cities — all airports</div>}
              {metroMatches.map((m) => (
                <button
                  key={m.code}
                  type="button"
                  className="sheet-item metro"
                  onClick={() => onPick(m.code)}
                >
                  <span className="si-code">{m.code}</span>
                  <span className="si-city">
                    {m.name} — all airports · {m.members.join(", ")}
                  </span>
                  {current === m.code && <span className="si-check">✓</span>}
                </button>
              ))}
            </div>
          )}
          {groups.map((g) => (
            <div key={g.label ?? "all"}>
              {g.label && g.items.length > 0 && <div className="sheet-group-lbl">{g.label}</div>}
              {g.items.map((a) => (
                <button key={a.code} type="button" className="sheet-item" onClick={() => onPick(a.code)}>
                  <span className="si-code">{a.code}</span>
                  <span className="si-city">{a.city}</span>
                  {current === a.code && <span className="si-check">✓</span>}
                </button>
              ))}
            </div>
          ))}
          {list.length === 0 && <div className="note">No airports match “{q}”.</div>}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Alerts banner (top) + panel (bottom) ---------------- */

function AlertsBanner({ push }: { push: PushStatus }) {
  const { state, subscribe } = push;
  if (state === "checking") return null;
  if (state === "subscribed") {
    return (
      <div className="alerts-banner on">
        <span aria-hidden="true">✓</span>
        <span>Alerts on — we buzz this phone the second a trap hits.</span>
      </div>
    );
  }
  if (state === "browser") {
    return (
      <div className="alerts-banner">
        <span className="ab-text">
          <b>One quick install for alerts:</b> tap Share in Safari, choose{" "}
          <b>Add to Home Screen</b>, then open GoWild from the icon.
        </span>
      </div>
    );
  }
  if (state === "unsupported") {
    return (
      <div className="alerts-banner">
        <span className="ab-text">
          This browser can&apos;t do push alerts. On iPhone, open this page in
          Safari, add it to your Home Screen, then open it from the icon.
        </span>
      </div>
    );
  }
  if (state === "denied") {
    return (
      <div className="alerts-banner">
        <span className="ab-text">
          Notifications are off for <b>GoWild</b>. Turn them on in iPhone
          Settings → Notifications → GoWild, then reopen the app.
        </span>
      </div>
    );
  }
  // ready | busy
  return (
    <div className="alerts-banner">
      <span className="ab-text">
        <b>Alerts are off.</b> Turn them on and your traps buzz this phone
        the second a seat opens.
      </span>
      <button
        type="button"
        className="btn-primary"
        onClick={() => void subscribe()}
        disabled={state === "busy"}
      >
        {state === "busy" ? "Turning on…" : "Turn on alerts"}
      </button>
    </div>
  );
}

function NotifyPanel({ push }: { push: PushStatus }) {
  const { state, msg, subscribe } = push;

  return (
    <section className="panel">
      <div className="alerts-head">
        <span style={{ color: "var(--accent)", display: "flex" }}>
          <BellIcon />
        </span>
        <h2>Alerts</h2>
      </div>

      {state === "checking" && <div className="alerts-body">Checking this device…</div>}

      {state === "unsupported" && (
        <div className="alerts-body">
          This browser can&apos;t do push alerts. On iPhone, open this page in
          Safari, add it to your Home Screen, then open it from the icon.
        </div>
      )}

      {state === "browser" && (
        <div className="alerts-body">
          <b>One quick install:</b> tap Share in Safari, choose{" "}
          <b>Add to Home Screen</b>, then open GoWild from the icon. iPhone
          only allows alerts for installed web apps.
        </div>
      )}

      {(state === "ready" || state === "busy") && (
        <>
          <div className="alerts-body">
            Turn alerts on and your traps buzz this phone the second a
            GoWild seat opens.
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={() => void subscribe()}
            disabled={state === "busy"}
          >
            {state === "busy" ? "Turning on…" : "Turn on alerts"}
          </button>
        </>
      )}

      {state === "subscribed" && (
        <div className="alerts-on">
          <span aria-hidden="true">✓</span>
          <span>Alerts on. This phone is locked in.</span>
        </div>
      )}

      {state === "denied" && (
        <div className="alerts-body">
          Notifications are off for this app. To fix it: iPhone Settings →
          Notifications → GoWild → Allow Notifications, then reopen the app
          and try again.
        </div>
      )}

      {msg && state !== "subscribed" && <div className="err">{msg}</div>}
    </section>
  );
}
