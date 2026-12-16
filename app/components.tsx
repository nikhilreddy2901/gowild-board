"use client";

import { useCallback, useEffect, useState } from "react";
import { AIRPORTS, METRO_LIST, ORIGINS, metroOf } from "@/lib/airports";
import { isPeakDay } from "@/lib/peakDays";
import type {
  CalendarResponse, DataSource, ScanEntry, TaggedFlight,
  PushState, Watch, WatchDraft, WatchStatus,
} from "./types";
import {
  AIRPORT_LIST, arriveLabel, bookingUrl, clockTime, fmtDate, fmtMinutes,
  longDate, money, moneyWhole, prettyDate, price, seatCount, seatsInfo,
  stopsSentence, urlBase64ToUint8Array,
} from "./helpers";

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

export function DestCard({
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

export function FlightCard({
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
            {headlineSmall && <small className="seats-line">{headlineSmall}</small>}
          </div>
        )}
      </div>

      {/* The sentence is the card's screen-reader text (the reference's
          SR pattern); the VISUAL middle is the times/route-line row. */}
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
          <span className={`fx-stops${f.stops === 0 ? " is-nonstop" : ""}`}>
            {f.stops === 0 ? "Nonstop" : f.stopsText}
          </span>
        </div>
        <div className="fx-end fx-end-r">
          <span className="fx-time">
            {f.arriveTime}
            {f.nextDayArrival && <sup className="fx-plus">+1d</sup>}
          </span>
          <span className="fx-code">{destination}</span>
        </div>
      </div>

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
            className="details-btn"
            onClick={() => setExpanded((x) => !x)}
            aria-expanded={expanded}
            aria-label={`Details for flight ${f.flightNumbers}`}
          >
            {expanded ? "Hide details" : "Details"}
            <span className={`details-chevron${expanded ? " open" : ""}`}>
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
            className="btn-book"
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
          <div className="fd-eyebrow">Fare details</div>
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
          const cls = [
            "cal-day",
            isPast ? "past" : "",
            showSkeleton ? "loading" : "",
            day?.status === "seed" ? "seed" : "",
            fetched && day.flightCount === 0 ? "noflights" : "",
            noGoWild ? "nogw" : "",
            day?.bestGoWild != null ? priceClass(day.bestGoWild) : "",
            peak ? "peak" : "",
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
              {peak && <span className="cd-peak">Peak</span>}
            </button>
          );
        })}
      </div>
      <div className="cal-legend">
        Green = cheapest GoWild that day (darker is cheaper). Red = flights
        run that day but no GoWild seats. Grey = no flights, or the day is
        still being fetched (…). Black with a Peak tag = a Frontier peak
        day — GoWild carries a per-segment surcharge on those dates. A
        dashed border means older verified prices. Tap a day to see its
        flights.
      </div>
    </section>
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
}: {
  out: TaggedFlight;
  back: TaggedFlight;
  groundMinutes: number;
  gwTotal: number | null;
  total: number;
  date: string;
}) {
  const legRow = (tag: string, f: TaggedFlight) => (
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
        href={bookingUrl(f.o, f.d, date)}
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
      {legRow("Out", out)}
      {legRow("Back", back)}
    </article>
  );
}
