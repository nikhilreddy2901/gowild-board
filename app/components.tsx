"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AIRPORTS, AREA_LIST, METRO_LIST, ORIGINS, metroOf } from "@/lib/airports";
import { isPeakDay } from "@/lib/peakDays";
import type {
  CalendarResponse, DataSource, FareClass, FareVariant, FlightAlertDraft, FlightFare,
  RouteData, ScanEntry, TaggedFlight, ViewMode,
  PushState, Watch, WatchDraft, WatchStatus,
} from "./types";
import {
  AIRPORT_LIST, EVERYWHERE, VIEW_MODES, arriveLabel, bookingUrl, clockTime, fmtDate, fmtMinutes,
  layoverText, longDate, money, moneyWhole, prettyDate, price, seatCallout, seatCount, seatsInfo,
  seatsText, shortDuration, sourceShort, stopsSentence, urlBase64ToUint8Array,
} from "./helpers";

/**
 * Weather chips fallback default (M7). Since M8 the Profile > Search
 * "Show weather" setting drives it: page.tsx passes `showWeather`
 * down to DestCard and gates the useWeather fetch on the same
 * setting; this constant is only DestCard's default when no prop is
 * passed.
 */
export const SHOW_WEATHER = true;

export function CloudIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M19.35 10.04A7.49 7.49 0 0 0 12 4a7.5 7.5 0 0 0-7.42 8.25A4.75 4.75 0 0 0 5.5 17h13a4.25 4.25 0 0 0 .85-6.96z" />
    </svg>
  );
}

/** Weather chip (spec §4/§5): dark-green outline pill, cloud glyph,
 *  green "H {hi}° L {lo}°" text. Renders NOTHING when either value is
 *  missing — an honest absence beats an invented temperature. */
export function WeatherChip({
  hi,
  lo,
}: {
  hi: number | null | undefined;
  lo: number | null | undefined;
}) {
  if (hi == null || lo == null) return null;
  return (
    <span className="weather-chip">
      <CloudIcon />
      <span>
        H {hi}° L {lo}°
      </span>
    </span>
  );
}

export function PlaneIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.5 15.5v-2l-8.5-5V3.2a1.2 1.2 0 0 0-2 0v5.3l-8.5 5v2l8.5-2.6v5.4l-2.3 1.7v1.5l3.3-1 3.3 1v-1.5l-2.3-1.7v-5.4l8.5 2.6z" />
    </svg>
  );
}

export function BellIcon({ size = 19 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 22a2.4 2.4 0 0 0 2.4-2.4H9.6A2.4 2.4 0 0 0 12 22zm7-5.3v1.3H5v-1.3l1.8-1.8V10a5.2 5.2 0 0 1 4-5.1V4a1.2 1.2 0 0 1 2.4 0v.9a5.2 5.2 0 0 1 4 5.1v4.9L19 16.7z" />
    </svg>
  );
}

export function RefreshIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.65 6.35A8 8 0 1 0 19.73 14h-2.08a6 6 0 1 1-1.41-6.24L13 11h7V4l-2.35 2.35z" />
    </svg>
  );
}

export function SwapIcon() {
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

export function RangeWindow({
  label,
  lo,
  hi,
  onChange,
}: {
  label: string;
  lo: number;
  hi: number;
  onChange: (lo: number, hi: number) => void;
}) {
  const full = lo <= 0 && hi >= 1439;
  return (
    <div className="fw-group">
      <div className="fw-head">
        <span>{label}</span>
        <span className="fw-val">
          {full ? "Any time" : `${fmtMinutes(lo)} – ${fmtMinutes(hi)}`}
        </span>
      </div>
      <div className="dual-range">
        <div className="dual-track" />
        <div
          className="dual-fill"
          style={{ left: `${(lo / 1439) * 100}%`, right: `${100 - (hi / 1439) * 100}%` }}
        />
        <input
          type="range"
          min={0}
          max={1439}
          step={15}
          value={lo}
          aria-label={`${label} from`}
          style={{ zIndex: lo > 1100 ? 5 : 3 }}
          onChange={(e) => onChange(Math.min(Number(e.target.value), hi - 15), hi)}
        />
        <input
          type="range"
          min={0}
          max={1439}
          step={15}
          value={hi}
          aria-label={`${label} to`}
          style={{ zIndex: 4 }}
          onChange={(e) => onChange(lo, Math.max(Number(e.target.value), lo + 15))}
        />
      </div>
    </div>
  );
}

export function usePushStatus() {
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

export type PushStatus = ReturnType<typeof usePushStatus>;

const DEPART_CHIPS: { label: string; minutes: number | null }[] = [
  { label: "Any time", minutes: null },
  { label: "After 6 AM", minutes: 360 },
  { label: "After 8:30 AM", minutes: 510 },
  { label: "After noon", minutes: 720 },
  { label: "After 5 PM", minutes: 1020 },
];

const WATCH_PRICE_CHIPS = [25, 50, 75, 100];

export function WatchRuleFields({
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

export function WatchSheet({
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

export function WatchCard({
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
    ? (metroOf(w.originMetro)?.members.join(" · ") ?? "")
    : (AIRPORTS[w.origin] ?? "");
  const dSub = w.destinationMetro
    ? (metroOf(w.destinationMetro)?.members.join(" · ") ?? "")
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
          {w.scope === "flight" && w.flightNumbers && (
            <span className="alert-chip">{w.flightNumbers}</span>
          )}
          {w.fareTypes && w.fareTypes.length < 3 && (
            <span className="alert-chip">
              {w.fareTypes
                .map((t) => (t === "gowild" ? "GoWild" : t === "den" ? "Den" : "Standard"))
                .join(" + ")}
            </span>
          )}
          {w.anyPrice && <span className="alert-chip">Any price</span>}
          {w.travelers != null && w.travelers > 1 && (
            <span className="alert-chip">{w.travelers} travelers</span>
          )}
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

/* ---------------- Fare rows (expanded destination board) ----------------
 * One row per (flight × observed fare variant): the same flight can
 * appear at several GoWild prices because each live fetch banks the
 * fare set it saw (see FareVariant in types). A flight with no banked
 * variants contributes a single row from its current fares. */

function FareOfferRow({
  flight: f,
  variant: v,
  date,
  adt = 1,
  onAlert,
}: {
  flight: TaggedFlight;
  variant: FareVariant | null;
  date: string;
  adt?: number;
  /** Bell: trap THIS fare — reports the class + price this row shows.
   *  A sold-out GoWild row reports gowild/null (the dialog falls back
   *  to the flight's cheapest available class). */
  onAlert: (fareClass: FareClass, farePrice: number | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const gw = v ? v.goWild : f.goWild;
  const gwSeats = v ? v.goWildSeats : f.goWildSeats;
  const cash = v ? v.cash : f.cash;
  const den = v ? v.discountDen : f.discountDen;
  const segments = f.segments ?? [];
  const firstFlight = segments.length
    ? segments[0].flightNumber
    : f.flightNumbers.split(" + ")[0];
  const connCode =
    segments.length > 1
      ? segments[0].to
      : f.stops > 0
        ? ((f.stopsText || "").match(/([A-Z]{3})\s*$/)?.[1] ?? null)
        : null;
  const stopsLabel =
    f.stops === 0
      ? "Nonstop"
      : f.stops === 1
        ? `1 stop${connCode ? ` (${connCode})` : ""}`
        : `${f.stops} stops`;
  // The Details timeline shows THIS row's fare set, not the flight's
  // newest one, when the row is a variant.
  const detailFlight: TaggedFlight = v
    ? { ...f, goWild: v.goWild, goWildSeats: v.goWildSeats, discountDen: v.discountDen, cash: v.cash }
    : f;
  const soldOut = gw == null && cash != null;
  // The fare this row leads with — what a bell tap means. GoWild when
  // it has a price; the Den price when that's all the row can show;
  // otherwise the (priceless) GoWild of a sold-out / fare-less row.
  const clicked: { fareClass: FareClass; farePrice: number | null } =
    gw != null
      ? { fareClass: "gowild", farePrice: gw }
      : cash == null && den != null
        ? { fareClass: "den", farePrice: den }
        : { fareClass: "gowild", farePrice: null };

  return (
    <div className="fare-offer">
      <div className="fare-offer-row">
        <div className="fare-offer-main">
          <span className="fare-offer-times">
            {f.departTime} – {f.arriveTime}
            {f.nextDayArrival ? " +1d" : ""}
          </span>
          <span className="fare-offer-sub">
            {firstFlight} · {stopsLabel} · {shortDuration(f.duration)}
          </span>
        </div>
        <div className="fare-offer-side">
          {gw != null ? (
            <strong className="fare-offer-price fare-price-gowild">{price(gw)}</strong>
          ) : soldOut ? (
            <strong className="fare-offer-soldout">Sold out · {price(cash)}</strong>
          ) : den != null ? (
            <strong className="fare-offer-price fare-price-discount-den">{price(den)}</strong>
          ) : (
            <strong className="fare-offer-soldout">No fares returned</strong>
          )}
          <button
            type="button"
            className="card-icon-btn fare-offer-bell"
            onClick={() => onAlert(clicked.fareClass, clicked.farePrice)}
            aria-label={`Trap the fare for flight ${f.flightNumbers}`}
            title="Trap this fare"
          >
            <BellIcon size={17} />
          </button>
          {!soldOut && (gw != null || den != null) && (
            <a
              className="btn-book fare-offer-book"
              href={bookingUrl(f.o, f.d, date, adt)}
              target="_blank"
              rel="noreferrer"
              aria-label={`Book ${f.o} to ${f.d} on Frontier`}
            >
              Book
            </a>
          )}
        </div>
      </div>
      <button
        type="button"
        className="fare-offer-details-btn"
        onClick={() => setOpen((x) => !x)}
        aria-expanded={open}
      >
        {open ? "Hide details ⌃" : "Details ⌄"}
      </button>
      {open && <FlightDetails flight={detailFlight} seatRaw={gwSeats} />}
    </div>
  );
}

const FARE_ROW_CAP = 30;

export function FareBoard({
  flights,
  date,
  adt = 1,
  onAlertFlight,
}: {
  flights: TaggedFlight[];
  date: string;
  adt?: number;
  /** Bell handler: the (possibly variant-priced) flight + the fare
   *  class/price its row displayed. */
  onAlertFlight: (f: TaggedFlight, fareClass: FareClass, farePrice: number | null) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const rows = useMemo(() => {
    const out: { flight: TaggedFlight; variant: FareVariant | null; key: string }[] = [];
    for (const f of flights) {
      if (f.variants && f.variants.length) {
        f.variants.forEach((v, i) =>
          out.push({
            flight: f,
            variant: v,
            key: `${f.flightNumbers}|${f.departISO}|v${i}|${v.fetchedAt}`,
          }),
        );
      } else {
        out.push({ flight: f, variant: null, key: `${f.flightNumbers}|${f.departISO}|cur` });
      }
    }
    const rowPrice = (r: (typeof out)[number]) =>
      r.variant
        ? (r.variant.goWild ?? r.variant.cash ?? Infinity)
        : (r.flight.goWild ?? r.flight.discountDen ?? r.flight.cash ?? Infinity);
    out.sort((a, b) => rowPrice(a) - rowPrice(b));
    return out;
  }, [flights]);
  const visible = showAll ? rows : rows.slice(0, FARE_ROW_CAP);

  return (
    <div className="fare-board">
      <div className="fare-board-head">Flights</div>
      <div className="fare-legend">
        <span className="fare-price-gowild">GoWild</span>
        <span className="fare-price-discount-den">Discount Den</span>
        <span className="fare-price-standard">Standard</span>
      </div>
      <div className="fare-offer-list">
        {visible.map((r) => (
          <FareOfferRow
            key={r.key}
            flight={r.flight}
            variant={r.variant}
            date={date}
            adt={adt}
            onAlert={(fareClass, farePrice) =>
              onAlertFlight(
                r.variant
                  ? {
                      ...r.flight,
                      goWild: r.variant.goWild,
                      goWildSeats: r.variant.goWildSeats,
                      discountDen: r.variant.discountDen,
                      cash: r.variant.cash,
                    }
                  : r.flight,
                fareClass,
                farePrice,
              )
            }
          />
        ))}
      </div>
      {!showAll && rows.length > FARE_ROW_CAP && (
        <button type="button" className="fare-board-more" onClick={() => setShowAll(true)}>
          Show all {rows.length}
        </button>
      )}
    </div>
  );
}

/* ---------------- Destination card (board mode) ---------------- */

export function DestCard({
  entry: e,
  origin,
  date,
  adt = 1,
  open,
  onToggle,
  flights,
  routeLoading,
  routeNote,
  routeSource,
  onAlert,
  onFlightAlert,
  weather,
  showWeather = SHOW_WEATHER,
}: {
  entry: ScanEntry;
  origin: string;
  date: string;
  adt?: number;
  /** Destination hi/lo (°F) for `date` from /api/weather, or
   *  null/undefined when unavailable — then no chip renders. */
  weather?: { hi: number | null; lo: number | null } | null;
  /** M8 "Show weather" toggle hooks in here (defaults to SHOW_WEATHER). */
  showWeather?: boolean;
  open: boolean;
  onToggle: () => void;
  flights: TaggedFlight[];
  routeLoading: boolean;
  routeNote?: string;
  routeSource?: DataSource;
  onAlert: (destination: string, date: string, currentGoWild: number | null) => void;
  /** Card bells open the trap dialog when provided (One-way contexts). */
  onFlightAlert?: (f: TaggedFlight, fareClass: FareClass, farePrice: number | null) => void;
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
          <span className="dest-card-top-right">
            <span>{longDate(date)}</span>
            {showWeather && <WeatherChip hi={weather?.hi} lo={weather?.lo} />}
          </span>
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
            <FareBoard
              flights={flights}
              date={date}
              adt={adt}
              onAlertFlight={(f, fc, fp) =>
                onFlightAlert
                  ? onFlightAlert(f, fc, fp)
                  : onAlert(e.destination, date, fc === "gowild" ? fp : f.goWild)
              }
            />
          )}
        </div>
      )}
    </article>
  );
}

/* ---------------- Board: By city / All flights toggle ---------------- */

export function BoardToggle({
  value,
  onChange,
}: {
  value: "city" | "flights";
  onChange: (v: "city" | "flights") => void;
}) {
  return (
    <div className="board-toggle" role="tablist" aria-label="Board grouping">
      <button
        type="button"
        role="tab"
        aria-selected={value === "city"}
        className={value === "city" ? "active" : ""}
        onClick={() => onChange("city")}
      >
        By city
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={value === "flights"}
        className={value === "flights" ? "active" : ""}
        onClick={() => onChange("flights")}
      >
        All flights
      </button>
    </div>
  );
}

/* ---------------- Board: All flights (flat view) ----------------
 * The "All flights" side of the By city / All flights toggle: for each
 * destination in board order, a small destination header + its flights
 * as FlightCards. Each destination's fares load through the page's
 * existing client fetch path (fetchRoutePlace — banked data first,
 * honest source labels preserved), SERIALLY in board order, so groups
 * paint progressively and the client never bursts the server. */

export function BoardFlightsList({
  entries,
  date,
  adt = 1,
  fetchRoutePlace,
  flightPasses,
  sortFlights,
  onFlightAlert,
}: {
  entries: (ScanEntry & { origin: string })[];
  date: string;
  adt?: number;
  fetchRoutePlace: (
    o: string,
    d: string,
    date: string,
    fresh?: boolean,
    adt?: number,
  ) => Promise<RouteData>;
  flightPasses: (f: FlightFare) => boolean;
  sortFlights: (flights: TaggedFlight[]) => TaggedFlight[];
  onFlightAlert: (f: TaggedFlight, fareClass: FareClass, farePrice: number | null) => void;
}) {
  const [loaded, setLoaded] = useState<Record<string, RouteData>>({});
  const loadedKeys = useRef(new Set<string>());
  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  });
  const entriesKey = entries.map((e) => `${e.origin}|${e.destination}`).join(",");

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      for (const e of entriesRef.current) {
        if (cancelled) break;
        const key = `${e.origin}|${e.destination}|${date}|a${adt}`;
        if (loadedKeys.current.has(key)) continue;
        loadedKeys.current.add(key);
        try {
          const data = await fetchRoutePlace(e.origin, e.destination, date, false, adt);
          if (!cancelled) setLoaded((prev) => ({ ...prev, [key]: data }));
        } catch {
          if (!cancelled) {
            setLoaded((prev) => ({
              ...prev,
              [key]: {
                flights: [],
                source: "error",
                note: "Couldn't load this route — check your connection and try again.",
              },
            }));
          }
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [entriesKey, date, adt, fetchRoutePlace]);

  return (
    <div className="board-flights">
      {entries.map((e) => {
        const key = `${e.origin}|${e.destination}|${date}|a${adt}`;
        const data = loaded[key];
        const flights = data
          ? sortFlights(
              data.flights.filter(
                (f) => f.o === e.origin && f.d === e.destination && flightPasses(f),
              ),
            )
          : [];
        const cheapestGw = flights.reduce<number | null>(
          (min, f) => (f.goWild != null && (min == null || f.goWild < min) ? f.goWild : min),
          null,
        );
        return (
          <section key={key} className="board-flight-group">
            <div className="board-flight-head">
              <span className="board-flight-code">{e.destination}</span>
              <span className="board-flight-city">{e.city}</span>
              <span className="board-flight-meta">
                {e.origin} → {e.destination} · {data ? sourceShort(data.source) : "Loading"}
              </span>
            </div>
            {!data ? (
              <div className="note">Loading flights…</div>
            ) : flights.length === 0 ? (
              <div className="note">
                {data.source === "error"
                  ? (data.note ?? "This route won't load right now.")
                  : "No flights match the current filters for this route."}
              </div>
            ) : (
              <div className="flight-card-list">
                {flights.map((f, i) => (
                  <FlightCard
                    key={i}
                    flight={f}
                    date={date}
                    adt={adt}
                    tag={
                      f.goWild != null && f.goWild === cheapestGw ? "Cheapest GoWild" : undefined
                    }
                    onAlert={(fc, fp) => onFlightAlert(f, fc, fp)}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/* ---------------- Flight card (reference anatomy) ---------------- */

/** Whole-dollar hero price like the reference cards ($16, not $16.00);
 *  cents stay exact when the fare has them ($15.50). */




export function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function CalIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  );
}

export function ChevronIcon() {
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

/** FareKind (display) → FareClass (watch schema). */
const KIND_TO_CLASS: Record<FareKind, FareClass> = {
  gowild: "gowild",
  "discount-den": "den",
  standard: "standard",
};

/**
 * The expanded Details block shared by FlightCard and the board's fare
 * rows: fare-class rows (GoWild / Discount Den / Standard, each with its
 * seat line), then the per-leg FLIGHTS timeline with orange layover
 * bands. `seatRaw` overrides which fare's seat string becomes the green
 * per-leg callout (a fare-variant row passes its variant's GoWild seats;
 * default is the flight's own GoWild seat string). Frontier's feed has
 * NO aircraft/equipment field anywhere, so no aircraft type is shown —
 * a noted data gap, never invented.
 */
export function FlightDetails({
  flight: f,
  seatRaw,
}: {
  flight: TaggedFlight;
  seatRaw?: string | null;
}) {
  const origin = f.o;
  const destination = f.d;
  const segments = f.segments ?? [];
  const callout = seatCallout(seatRaw !== undefined ? seatRaw : f.goWildSeats);

  const fareRow = (kind: FareKind, value: number | null, seats: string | null | undefined) => (
    <div className="fare-row" key={kind}>
      <div className="fare-row-main">
        <span className="fare-row-name">{FARE_KIND_LABEL[kind]}</span>
        <small className="fare-row-seats">
          {value == null ? (kind === "gowild" ? "No pass seats" : "Not offered") : seatsText(seats)}
        </small>
      </div>
      {value != null ? (
        <strong className={`fare-price-${kind}`}>{price(value)}</strong>
      ) : (
        <strong className="fd-none">{kind === "gowild" ? "No GoWild" : "—"}</strong>
      )}
    </div>
  );

  return (
    <div className="flight-card-details">
      <div className="fare-rows">
        {fareRow("gowild", f.goWild, f.goWildSeats)}
        {fareRow("discount-den", f.discountDen, f.discountDenSeats)}
        {fareRow("standard", f.cash, f.cashSeats)}
      </div>
      <div className="segment-breakdown">
        <div className="segment-breakdown-head">
          <span>FLIGHTS</span>
          <strong>{shortDuration(f.duration)}</strong>
        </div>
        {segments.length > 0 ? (
          segments.map((s, i) => (
            <div key={i}>
              {i > 0 && (
                <div className="layover-band">
                  {segments[i - 1].to} LAYOVER{" "}
                  {layoverText(segments[i - 1].arriveISO, s.departISO).toUpperCase()}
                </div>
              )}
              <div className="segment-row">
                <div>
                  <strong>
                    {s.from} to {s.to}
                  </strong>
                  <span>Flight {s.flightNumber}</span>
                  {callout && <span className="seat-callout">{callout}</span>}
                </div>
                <div>
                  <strong>
                    {s.departTime} - {s.arriveTime}
                  </strong>
                  <span>{shortDuration(s.duration)}</span>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="segment-row">
            <div>
              <strong>
                {origin} to {destination}
              </strong>
              <span>
                Flight {f.flightNumbers}
                {f.stops > 0 ? ` · ${f.stopsText}` : ""}
              </span>
              {callout && <span className="seat-callout">{callout}</span>}
            </div>
            <div>
              <strong>
                {f.departTime} - {f.arriveTime}
              </strong>
              {f.nextDayArrival && <span>{arriveLabel(f)}</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function FlightCard({
  flight: f,
  date,
  tag,
  adt = 1,
  onAlert,
}: {
  /** Tagged with its ACTUAL airports (f.o / f.d) — metro merges depend on it. */
  flight: TaggedFlight;
  date: string;
  tag?: string;
  /** Passenger count the fares were fetched for (booking deep link). */
  adt?: number;
  /** Bell: trap this card's headline fare — reports its class + price
   *  (null price when Frontier returned no fares at all). */
  onAlert: (fareClass: FareClass, farePrice: number | null) => void;
}) {
  const origin = f.o;
  const destination = f.d;
  const [expanded, setExpanded] = useState(false);
  const segments = f.segments ?? [];

  // Headline fare: GoWild when it exists, else Discount Den, else Standard —
  // labelled and coloured by its own class (FlyGoWild's card rule). The
  // seats line under it is that class's own seat string.
  const headline: { kind: FareKind; value: number; seats: string | null | undefined } | null =
    f.goWild != null
      ? { kind: "gowild", value: f.goWild, seats: f.goWildSeats }
      : f.discountDen != null
        ? { kind: "discount-den", value: f.discountDen, seats: f.discountDenSeats }
        : f.cash != null
          ? { kind: "standard", value: f.cash, seats: f.cashSeats }
          : null;

  // Connection point + layover length for the route visual's mono subline.
  // With segments (current parser) the connection and layover are exact.
  // Legacy bank data has no segments: fall back to the connection code in
  // Frontier's own stopsText ("1 Stop BWI") — and NEVER let the centre
  // label claim "Nonstop" for an itinerary whose stop count says
  // otherwise.
  const connCode =
    segments.length > 1
      ? segments[0].to
      : f.stops > 0
        ? (f.stopsText || "").match(/([A-Z]{3})\s*$/)?.[1] ?? null
        : null;
  const layover =
    segments.length > 1 ? layoverText(segments[0].arriveISO, segments[1].departISO) : "";

  return (
    <article className={`flight-card${expanded ? " is-expanded" : ""}`}>
      <div className="flight-card-head">
        <div className="flight-option">
          {tag && <span className="flight-option-tag">{tag}</span>}
          <span className="flight-option-date">{longDate(date)}</span>
        </div>
        {headline ? (
          <div className="flight-headline-fare">
            <strong className={`fare-price-${headline.kind}`}>{price(headline.value)}</strong>
            <span className={`fare-price-${headline.kind} fare-headline-kind`}>
              {FARE_KIND_LABEL[headline.kind]}
            </span>
            <small className="seats-line">{seatsText(headline.seats)}</small>
          </div>
        ) : (
          // Frontier sometimes lists an itinerary with NO fare fields at
          // all (verified live: F9 2205+1973 ORD→DFW, F9 2292+3097
          // MDW→DFW, Dec 17 2026 — all three classes null in the feed).
          // Show the schedule with an explicit no-fares state; never
          // invent a price and never leave a blank price block.
          <div className="flight-headline-fare">
            <strong className="fare-none-label">No fares returned</strong>
            <small className="seats-line">Frontier listed this flight without fares</small>
          </div>
        )}
      </div>

      {/* The sentence is the card's screen-reader text; the VISUAL middle
          is the times/route-line row. */}
      <p className="sr-only">
        Departs {f.departTime} from {origin}, arrives {f.arriveTime} in {destination}
        {f.nextDayArrival ? " (+1 day)" : ""}. {stopsSentence(f)}
      </p>
      <div className="fx-route" aria-hidden="true">
        <div className="fx-end">
          <span className="fx-time">{f.departTime}</span>
          <span className="fx-code">{origin}</span>
        </div>
        <div className="fx-mid">
          <span className="fx-line">
            <PlaneIcon size={14} />
          </span>
          {connCode ? (
            <span className="fx-layover">
              {connCode}
              {layover ? ` · ${layover} layover` : ""}
            </span>
          ) : f.stops === 0 ? (
            <span className="fx-stops is-nonstop">Nonstop</span>
          ) : (
            <span className="fx-stops is-stop">
              {f.stops === 1 ? "1 Stop" : `${f.stops} Stops`}
            </span>
          )}
        </div>
        <div className="fx-end fx-end-r">
          <span className="fx-time">{f.arriveTime}</span>
          <span className="fx-code">{destination}</span>
          {f.nextDayArrival && <span className="fx-plusday">+1 DAY</span>}
        </div>
      </div>

      <div className="flight-statbar">
        <div className="flight-stats">
          <span className="flight-stat flight-stat-mono">
            <ClockIcon />
            {shortDuration(f.duration)}
          </span>
          <span className={`flight-stat flight-stat-stops ${f.stops === 0 ? "is-nonstop" : "is-stop"}`}>
            <span className="flight-stat-dot" aria-hidden="true" />
            {f.stops === 0 ? "NONSTOP" : f.stops === 1 ? "1 STOP" : `${f.stops} STOPS`}
          </span>
        </div>
        <div className="flight-actions">
          <button
            type="button"
            className="card-icon-btn"
            onClick={() => setExpanded((x) => !x)}
            aria-expanded={expanded}
            aria-label={`Details for flight ${f.flightNumbers}`}
          >
            <span className={`details-chevron${expanded ? " open" : ""}`}>
              <ChevronIcon />
            </span>
          </button>
          <button
            type="button"
            className="card-icon-btn"
            onClick={() =>
              onAlert(
                headline ? KIND_TO_CLASS[headline.kind] : "gowild",
                headline ? headline.value : null,
              )
            }
            aria-label={`Trap the fare for flight ${f.flightNumbers}`}
            title="Trap this fare"
          >
            <BellIcon size={17} />
          </button>
          <a
            className="btn-book"
            href={bookingUrl(origin, destination, date, adt)}
            target="_blank"
            rel="noreferrer"
            aria-label={`Book ${origin} to ${destination} on Frontier`}
          >
            Book
          </a>
        </div>
      </div>

      {expanded && <FlightDetails flight={f} />}
    </article>
  );
}

/* ---------------- Date picker (the FlyGoWild Depart calendar) ----------------
 * Semantics per the live app (spec §3): bookable window = today through
 * today+10 days (dark-green tile, bright-green number); peak is an overlay —
 * peak INSIDE the window stays green with a pink corner triangle, peak
 * OUTSIDE the window is a solid pink/red tile with dark text; selected =
 * solid orange tile, white bold number (overrides everything); past = dim
 * plain number; ordinary future = plain cream number. Adjacent-month days
 * fill the first/last weeks as greyed numbers. NO prices on tiles. Below
 * the grid: a FUNCTIONAL scan window (1d / ±3d / ±5d / ±7d) and the legend.
 * Picking a date re-selects it and the popover STAYS OPEN. */

export type ScanWindow = 0 | 3 | 5 | 7;

export function DatePicker({
  value,
  todayStr,
  scanWindow,
  onScanWindow,
  onPick,
}: {
  value: string;
  todayStr: string;
  scanWindow: ScanWindow;
  onScanWindow: (w: ScanWindow) => void;
  onPick: (date: string) => void;
}) {
  const bookableEndStr = useMemo(() => {
    const d = new Date(`${todayStr}T12:00:00`);
    d.setDate(d.getDate() + 10);
    return fmtDate(d);
  }, [todayStr]);
  const [month, setMonth] = useState(value.slice(0, 7));
  const [y, m] = month.split("-").map(Number);
  const firstDow = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const prevMonthDays = new Date(y, m - 1, 0).getDate();
  // Adjacent-month days fill the first/last weeks (greyed, not blank).
  const cells: { dateStr: string; inMonth: boolean }[] = [];
  for (let i = firstDow - 1; i >= 0; i--) {
    const d = new Date(y, m - 2, prevMonthDays - i);
    cells.push({ dateStr: fmtDate(d), inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) cells.push({ dateStr: `${month}-${String(d).padStart(2, "0")}`, inMonth: true });
  for (let t = 1; cells.length % 7 !== 0; t++) {
    cells.push({ dateStr: fmtDate(new Date(y, m - 1, daysInMonth + t)), inMonth: false });
  }
  const monthLabel = new Date(y, m - 1, 1)
    .toLocaleDateString("en-US", { month: "long", year: "numeric" })
    .toUpperCase();
  const shiftMonth = (delta: number) => {
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(fmtDate(d).slice(0, 7));
  };
  const canPrev = month > todayStr.slice(0, 7);
  const maxMonth = (() => {
    const d = new Date(`${todayStr}T12:00:00`);
    d.setMonth(d.getMonth() + 12);
    return fmtDate(d).slice(0, 7);
  })();
  const canNext = month < maxMonth;

  return (
    <div className="datepicker" role="dialog" aria-label="Pick a departure date">
      <div className="dp-head">
        <button type="button" className="dp-arrow" onClick={() => shiftMonth(-1)} disabled={!canPrev} aria-label="Previous month">
          ‹
        </button>
        <span className="dp-month">{monthLabel}</span>
        <button type="button" className="dp-arrow" onClick={() => shiftMonth(1)} disabled={!canNext} aria-label="Next month">
          ›
        </button>
      </div>
      <div className="dp-week">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="dp-grid">
        {cells.map(({ dateStr, inMonth }, i) => {
          const dom = Number(dateStr.slice(8, 10));
          if (!inMonth) {
            return (
              <span key={i} className="dp-cell adjacent" aria-hidden="true">
                {dom}
              </span>
            );
          }
          const past = dateStr < todayStr;
          const bookable = dateStr >= todayStr && dateStr <= bookableEndStr;
          const peak = isPeakDay(dateStr);
          const selected = dateStr === value;
          // Priority: selected > peak-outside-window (solid pink) >
          // bookable+peak (green + corner triangle) > bookable > past > plain.
          const cls = selected
            ? "dp-cell selected"
            : peak && !bookable
              ? "dp-cell peak"
              : peak && bookable
                ? "dp-cell bookable peak-in"
                : bookable
                  ? "dp-cell bookable"
                  : past
                    ? "dp-cell past"
                    : "dp-cell";
          return (
            <button
              key={i}
              type="button"
              className={cls}
              disabled={past}
              onClick={() => onPick(dateStr)}
              aria-label={longDate(dateStr)}
              aria-pressed={selected}
            >
              {dom}
              {peak && bookable && !selected && <span className="dp-peak-tri" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <div className="dp-window">
        <span className="dp-window-label">SCAN WINDOW</span>
        <span className="dp-window-chips">
          {([0, 3, 5, 7] as ScanWindow[]).map((w) => (
            <button
              key={w}
              type="button"
              className={`dp-chip${scanWindow === w ? " active" : ""}`}
              onClick={() => onScanWindow(w)}
              aria-pressed={scanWindow === w}
            >
              {w === 0 ? "1d" : `±${w}d`}
            </button>
          ))}
        </span>
      </div>
      <div className="dp-legend">
        <span className="dp-legend-row">
          <span className="dp-swatch bookable" /> Bookable now (today–10 days)
        </span>
        <span className="dp-legend-row">
          <span className="dp-swatch peak" /> Peak Day
        </span>
      </div>
    </div>
  );
}

/* ---------------- Inline airport dropdown (FlyGoWild panel) ----------------
 * Pinned Everywhere row (dashed gold border), then Area rows (bold cream
 * name, mono muted member codes, code chip right), then individual
 * airports. Rendered inline under the tapped field. */

export function PlaceDropdown({
  selected,
  onPick,
  onEverywhere,
  excludeCodes,
}: {
  /** Place codes already selected on this side (incl. EVERYWHERE). */
  selected: string[];
  onPick: (code: string) => void;
  onEverywhere: () => void;
  /** The other side's selected codes — its metros are excluded from Areas. */
  excludeCodes?: string[];
}) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const metros = AREA_LIST.filter((mt) => !(excludeCodes ?? []).includes(mt.code)).filter(
    (mt) =>
      !query ||
      mt.name.toLowerCase().includes(query) ||
      mt.code.toLowerCase().includes(query) ||
      (mt.badge ?? "").toLowerCase().includes(query) ||
      mt.members.some((c) => c.toLowerCase().includes(query)),
  );
  const airports = AIRPORT_LIST.filter(
    (a) =>
      !query ||
      a.code.toLowerCase().includes(query) ||
      a.city.toLowerCase().includes(query) ||
      a.region.toLowerCase().includes(query),
  );
  return (
    <div className="place-dropdown" role="listbox" aria-label="Choose an airport or area">
      <input
        className="pd-search"
        type="text"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search city or airport code"
        aria-label="Search airports"
      />
      {!query && (
        <button
          type="button"
          className="pd-everywhere"
          onClick={onEverywhere}
          disabled={selected.includes(EVERYWHERE)}
          aria-disabled={selected.includes(EVERYWHERE)}
        >
          <span className="pd-globe" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7">
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3c2.5 2.6 3.9 5.7 3.9 9S14.5 18.4 12 21c-2.5-2.6-3.9-5.7-3.9-9S9.5 5.6 12 3Z" />
            </svg>
          </span>
          <span className="pd-everywhere-main">
            <span className="pd-everywhere-name">Everywhere</span>
            <span className="pd-everywhere-sub">Every Frontier route</span>
          </span>
          <span className="pd-chip">ALL</span>
        </button>
      )}
      {metros.length > 0 && (
        <>
          <div className="pd-group-label">AREAS</div>
          {metros.map((mt) => (
            <button
              key={mt.code}
              type="button"
              className={`pd-row${selected.includes(mt.code) ? " active" : ""}`}
              onClick={() => onPick(mt.code)}
              disabled={selected.includes(mt.code)}
              aria-disabled={selected.includes(mt.code)}
            >
              <span className="pd-row-main">
                <span className="pd-row-name">{mt.name}</span>
                <span className="pd-row-sub">{mt.members.join(", ")}</span>
              </span>
              <span className="pd-chip">{mt.badge ?? mt.code}</span>
            </button>
          ))}
        </>
      )}
      {airports.length > 0 && (
        <>
          <div className="pd-group-label">AIRPORTS</div>
          {airports.map((a) => (
            <button
              key={a.code}
              type="button"
              className={`pd-row${selected.includes(a.code) ? " active" : ""}`}
              onClick={() => onPick(a.code)}
              disabled={selected.includes(a.code)}
              aria-disabled={selected.includes(a.code)}
            >
              <span className="pd-row-main">
                <span className="pd-row-name">
                  {a.city}
                  {a.region && <span className="pd-row-region">, {a.region}</span>}
                </span>
              </span>
              <span className="pd-chip">{a.code}</span>
            </button>
          ))}
        </>
      )}
      {metros.length === 0 && airports.length === 0 && (
        <div className="pd-empty">No airports match “{q}”.</div>
      )}
    </div>
  );
}

/* ---------------- Hunt form field (chips + inline dropdown) ----------------
 * Multi-select: one chip per selection (code badge — the metro badge
 * when the place is a metro — + name + a × that removes just that
 * selection). The "+" reopens the dropdown to ADD another selection;
 * an empty field shows the "Search city or code" placeholder. */

export function PlaceField({
  side,
  codes,
  open,
  onToggle,
  onPick,
  onEverywhere,
  onRemove,
  excludeCodes,
}: {
  side: "origin" | "dest";
  /** Selected place codes (airports, metros, or [EVERYWHERE]). */
  codes: string[];
  open: boolean;
  onToggle: () => void;
  onPick: (code: string) => void;
  onEverywhere: () => void;
  /** Remove one selection (its chip's ×). */
  onRemove: (code: string) => void;
  /** The other side's selected codes — its metros hide in this dropdown. */
  excludeCodes?: string[];
}) {
  const isOrigin = side === "origin";
  const chipFor = (code: string) => {
    if (code === EVERYWHERE) return { badge: "ALL", name: "Everywhere" };
    const metro = metroOf(code);
    return { badge: metro?.badge ?? code, name: metro?.name ?? AIRPORTS[code] ?? code };
  };
  return (
    <div className="hunt-field-wrap">
      <div className={`hunt-field${open ? " open" : ""}`}>
        <span className="hf-label">{isOrigin ? "From" : "To"}</span>
        {codes.length === 0 ? (
          <button type="button" className="hf-main hf-placeholder" onClick={onToggle} aria-expanded={open}>
            Search city or code
          </button>
        ) : (
          <span className="hf-chips">
            {codes.map((code) => {
              const chip = chipFor(code);
              return (
                <span key={code} className="place-chip">
                  <span className="pc-code">{chip.badge}</span>
                  <span className="pc-name">{chip.name}</span>
                  <button
                    type="button"
                    className="pc-remove"
                    aria-label={`Remove ${chip.name} from ${isOrigin ? "origin" : "destination"}`}
                    onClick={() => onRemove(code)}
                  >
                    ×
                  </button>
                </span>
              );
            })}
          </span>
        )}
        <button
          type="button"
          className="hf-plus"
          aria-label={`Add another ${isOrigin ? "From" : "To"} airport`}
          onClick={onToggle}
          aria-expanded={open}
        >
          +
        </button>
      </div>
      {open && (
        <PlaceDropdown selected={codes} onPick={onPick} onEverywhere={onEverywhere} excludeCodes={excludeCodes} />
      )}
    </div>
  );
}

/* ---------------- Pax field (1–9 popover) ----------------
 * Button showing "1 passenger" / "N passengers"; opens a popover with
 * a horizontal radio row 1–9 (selected = orange fill, white number).
 * Tapping the selected number again closes it; tapping another number
 * selects it and closes. */

export function PaxField({
  pax,
  onChange,
}: {
  pax: number;
  onChange: (n: number) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="pax-field">
      <span className="hf-label">Pax</span>
      <button
        type="button"
        className="pax-button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        {pax} passenger{pax === 1 ? "" : "s"}
      </button>
      {open && (
        <div className="pax-popover" role="listbox" aria-label="Passengers">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <button
              key={n}
              type="button"
              role="option"
              aria-selected={n === pax}
              className={`pax-num${n === pax ? " active" : ""}`}
              onClick={() => {
                if (n !== pax) onChange(n);
                setOpen(false);
              }}
            >
              {n}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- Extracted page chrome (M4 size extraction) ----------------
 * Presentational blocks lifted out of page.tsx so the page stays under
 * the deploy per-file cap; behaviour is unchanged. */

export function AppHeader({
  activeSource,
  refreshing,
  onRefresh,
  onMenu,
}: {
  activeSource?: DataSource;
  refreshing: boolean;
  onRefresh: () => void;
  /** Opens the app-shell nav panel (M8). */
  onMenu: () => void;
}) {
  return (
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
        onClick={onRefresh}
        disabled={refreshing}
        aria-label="Refresh"
      >
        <RefreshIcon />
      </button>
      <button
        type="button"
        className="header-icon-button"
        onClick={onMenu}
        aria-label="Open menu"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
    </header>
  );
}

export function ModeTabs({
  viewMode,
  onChange,
}: {
  viewMode: ViewMode;
  onChange: (m: ViewMode) => void;
}) {
  return (
    <div className="mode-tabs" role="tablist" aria-label="Search mode">
      {VIEW_MODES.map((m) => (
        <button
          key={m.key}
          type="button"
          role="tab"
          aria-selected={viewMode === m.key}
          className={viewMode === m.key ? "active" : ""}
          onClick={() => onChange(m.key)}
        >
          {m.label}
        </button>
      ))}
      <span className="mode-tabs-chevron" aria-hidden="true">
        ›
      </span>
    </div>
  );
}

export function ScanningBlock({
  done,
  total,
  subline,
}: {
  done: number;
  total: number;
  subline: string;
}) {
  return (
    <div className="scanning-block" aria-live="polite">
      <div className="scan-progress-track">
        <div
          className="scan-progress-fill"
          style={{ width: `${total > 0 ? Math.round((done / total) * 100) : 0}%` }}
        />
      </div>
      <div className="scan-progress-label">
        <span className="scan-dot" aria-hidden="true" />
        Scanning routes {done}/{total}
      </div>
      <h3 className="scan-headline">
        <span className="scan-headline-accent">Scanning</span> Frontier fares
      </h3>
      <div className="scan-subline">{subline}</div>
    </div>
  );
}

export function FlightCardSkeleton() {
  return (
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
  );
}

/** Sort pills row (FlyGoWild: large, fully rounded, scrollable). */
export function SortPills({
  sortBy,
  onSort,
}: {
  sortBy: "price" | "earliest" | "shortest" | "az";
  onSort: (s: "price" | "earliest" | "shortest" | "az") => void;
}) {
  return (
    <div className="sort-pills results-sorts" role="tablist" aria-label="Sort results">
      {(
        [
          ["price", "Cheapest"],
          ["earliest", "Earliest ⇅"],
          ["shortest", "Shortest"],
          ["az", "A–Z"],
        ] as const
      ).map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={sortBy === key ? "active" : ""}
          onClick={() => onSort(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Calendar ---------------- */

export function CalendarPanel({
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
  const bookableEndStr = (() => {
    const d = new Date(`${todayStr}T12:00:00`);
    d.setDate(d.getDate() + 10);
    return fmtDate(d);
  })();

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
          // Heat coding (mirrors the reference): green family =
          // GoWild available (intensity by price), RED = flights run
          // that day but no GoWild seats, neutral = not checked yet /
          // no flights / past.
          const noGoWild =
            day != null &&
            day.bestGoWild == null &&
            day.flightCount > 0 &&
            (fetched || day.status === "seed");
          const peak = isPeakDay(dateStr);
          // Same peak semantics as the date picker, layered over the
          // price-heat tiles: peak INSIDE the bookable window (today
          // through today+10) keeps its heat tile + a pink corner
          // triangle; peak OUTSIDE the window is a solid pink/red tile.
          const inWindow = dateStr >= todayStr && dateStr <= bookableEndStr;
          const cls = [
            "cal-day",
            isPast ? "past" : "",
            showSkeleton ? "loading" : "",
            day?.status === "seed" ? "seed" : "",
            fetched && day.flightCount === 0 ? "noflights" : "",
            noGoWild ? "nogw" : "",
            day?.bestGoWild != null ? priceClass(day.bestGoWild) : "",
            peak ? (inWindow ? "peak-in" : "peak-out") : "",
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
              {peak &&
                (inWindow ? (
                  <span className="cd-peak-tri" aria-hidden="true" />
                ) : (
                  <span className="cd-peak">Peak</span>
                ))}
            </button>
          );
        })}
      </div>
      <div className="cal-legend">
        Green = cheapest GoWild that day (darker is cheaper). Red = flights
        run that day but no GoWild seats. Grey = no flights, or the day is
        still being fetched (…). A pink corner triangle (inside the
        bookable window) or a solid pink tile (outside it) = an official
        Frontier peak day (still searchable). A dashed border means older
        verified prices. Tap a day to see its flights.
      </div>
    </section>
  );
}

/* ---------------- Trap this fare dialog (live spec §7) ----------------
 * Opens from a fare-row bell or a flight card's bell: a single-flight
 * price-drop trap. The clicked fare's class + price prefill the
 * threshold stepper; Set trap stores a flight-scoped watch on that one
 * class through the extended watch schema (the caller fixes scope,
 * expiry and the standing-rule fields). Delivery is Web Push only —
 * the one channel this app actually has; no fake Email/Discord rows. */

const TRAP_CLASS_LABEL: Record<FareClass, string> = {
  gowild: "GoWild",
  den: "Discount Den",
  standard: "Standard",
};

const TRAP_CLASS_COLOR: Record<FareClass, string> = {
  gowild: "fare-price-gowild",
  den: "fare-price-discount-den",
  standard: "fare-price-standard",
};

export function AlertDialog({
  flight: f,
  date,
  fareClass,
  farePrice,
  defaultTravelers,
  saving,
  error,
  onClose,
  onCreate,
}: {
  flight: TaggedFlight;
  date: string;
  /** The class the user tapped (fare row or card headline). */
  fareClass: FareClass;
  /** That class's price on the clicked fare — null when it has none
   *  (e.g. a sold-out GoWild row). */
  farePrice: number | null;
  defaultTravelers: number;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onCreate: (draft: FlightAlertDraft) => void;
}) {
  const priceOf = (c: FareClass): number | null =>
    c === "gowild" ? f.goWild : c === "den" ? f.discountDen : f.cash;
  // Effective trap target: the clicked class when it has a price, else
  // the cheapest available class on this flight. Null = the flight has
  // no prices at all, and Set trap stays disabled.
  const effective: { fareClass: FareClass; farePrice: number } | null = (() => {
    if (farePrice != null) return { fareClass, farePrice };
    let best: { fareClass: FareClass; farePrice: number } | null = null;
    for (const c of ["gowild", "den", "standard"] as FareClass[]) {
      const v = priceOf(c);
      if (v != null && (!best || v < best.farePrice)) best = { fareClass: c, farePrice: v };
    }
    return best;
  })();
  const [watchPrice, setWatchPrice] = useState(true);
  const [threshold, setThreshold] = useState(() =>
    effective ? Math.min(999, Math.max(1, effective.farePrice)) : 1,
  );
  const step = (delta: number) =>
    setThreshold((v) => Math.min(999, Math.max(1, Math.round((v + delta) * 100) / 100)));
  const canTrap = effective != null && watchPrice && !saving;
  return (
    <div className="sheet-backdrop trap-backdrop" onClick={onClose} role="presentation">
      <div
        className="sheet alert-sheet trap-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`Trap the fare for ${f.o} to ${f.d}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="alert-head">
          <h3 className="alert-title trap-title">Trap this fare</h3>
          <button type="button" className="sheet-x" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="trap-route">
          <strong>
            {f.o} <span className="trap-arrow">→</span> {f.d}
          </strong>
          <span className="trap-date">{prettyDate(date)}</span>
        </div>
        <div className="trap-fare">
          <span>{f.flightNumbers} · </span>
          {effective ? (
            <>
              <span className={TRAP_CLASS_COLOR[effective.fareClass]}>
                {price(effective.farePrice)}
              </span>
              <span> · {TRAP_CLASS_LABEL[effective.fareClass]}</span>
            </>
          ) : (
            <span>No fares returned</span>
          )}
        </div>

        <label className="alert-check trap-check">
          <input
            type="checkbox"
            checked={watchPrice}
            onChange={(e) => setWatchPrice(e.target.checked)}
          />
          <span className="alert-check-box" aria-hidden="true">
            {watchPrice ? "✓" : ""}
          </span>
          <span className="alert-radio-main">
            <span className="trap-check-name">Watch price</span>
            <span className="trap-sub">
              We&rsquo;ll alert you if it drops below {price(threshold)}.
            </span>
          </span>
        </label>

        <div className="alert-label">ALERT ME BELOW</div>
        <div className="trap-stepper">
          <button
            type="button"
            className="trap-step-btn"
            onClick={() => step(-1)}
            disabled={threshold <= 1}
            aria-label="Lower the alert threshold by one dollar"
          >
            −
          </button>
          <div className="trap-step-value" aria-live="polite">
            {price(threshold)}
          </div>
          <button
            type="button"
            className="trap-step-btn"
            onClick={() => step(1)}
            disabled={threshold >= 999}
            aria-label="Raise the alert threshold by one dollar"
          >
            +
          </button>
        </div>

        <div className="alert-label">DELIVER TO</div>
        <div
          className="alert-radio-card selected trap-deliver"
          role="img"
          aria-label="Delivery channel: Web push, this device"
        >
          <BellIcon size={19} />
          <span className="alert-radio-main">
            <span className="alert-radio-name">Web push</span>
            <span className="alert-radio-sub">This device</span>
          </span>
        </div>

        {error && <div className="err">{error}</div>}
        <div className="alert-footer trap-footer">
          <button type="button" className="alert-cancel trap-cancel" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="alert-create trap-create"
            disabled={!canTrap}
            onClick={() =>
              effective &&
              onCreate({
                fareClass: effective.fareClass,
                maxPrice: threshold,
                travelers: defaultTravelers,
                watchPrice,
              })
            }
          >
            {saving ? "Setting…" : "Set trap"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Airport picker sheet ---------------- */

export function AirportPicker({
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
                  <span className="si-code">{m.badge ?? m.code}</span>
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

export function AlertsBanner({ push }: { push: PushStatus }) {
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

export function NotifyPanel({ push }: { push: PushStatus }) {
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

/* ---------------- DayTripper combo ---------------- */

/** One same-day round-trip pairing: outbound + return with the
 *  combined total and time on the ground — the DayTripper day plan. */
export function DayTripCombo({
  out,
  back,
  groundMinutes,
  gwTotal,
  total,
  date,
  backDate,
}: {
  out: TaggedFlight;
  back: TaggedFlight;
  groundMinutes: number;
  gwTotal: number | null;
  total: number;
  date: string;
  /** Return leg's date when it differs (Next-day DayTripper returns). */
  backDate?: string;
}) {
  const legRow = (tag: string, f: TaggedFlight, legDate: string) => (
    <div className="dt-leg">
      <span className="dt-tag">{tag}</span>
      <div className="dt-leg-main">
        <strong>
          {f.departTime} {f.o} → {f.arriveTime} {f.d}
          {f.nextDayArrival ? " (+1d)" : ""}
        </strong>
        <span>
          {f.flightNumbers} · {f.duration} · {f.stops === 0 ? "Nonstop" : f.stopsText}
        </span>
      </div>
      <div className="dt-leg-fare">
        {f.goWild != null ? (
          <strong className="fare-price-gowild">{price(f.goWild)}</strong>
        ) : (
          <strong>{price(f.discountDen ?? f.cash ?? 0)}</strong>
        )}
        <span>{f.goWild != null ? "GoWild" : f.discountDen != null ? "Den" : "Standard"}</span>
      </div>
      <a
        className="btn-book dt-book"
        href={bookingUrl(f.o, f.d, legDate)}
        target="_blank"
        rel="noreferrer"
        aria-label={`Book ${f.o} to ${f.d} on Frontier`}
      >
        Book
      </a>
    </div>
  );
  return (
    <article className="flight-card dt-card">
      <div className="dt-head">
        <div>
          <span className="dt-total-label">{gwTotal != null ? "GoWild round trip" : "Round trip"}</span>
          <strong className={`dt-total${gwTotal != null ? " fare-price-gowild" : ""}`}>
            {price(gwTotal ?? total)}
          </strong>
        </div>
        <span className="dt-ground">
          {Math.floor(groundMinutes / 60)}h {String(groundMinutes % 60).padStart(2, "0")}m on the ground
        </span>
      </div>
      {legRow("Out", out, date)}
      {legRow("Back", back, backDate ?? date)}
    </article>
  );
}
