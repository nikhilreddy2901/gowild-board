"use client";

import { useState } from "react";
import { DayTripCombo } from "./components";
import { longDate, placesLabel, price, prettyDate, sourceShort, type DayTripShape } from "./helpers";
import type { DayTripGroup, DayTripRunInfo } from "./useDayTrip";

/** "12 AM" / "5 AM" / "12 PM" / "2 PM" from an hour 0–23. */
export function hourLabel(h: number): string {
  const suffix = h >= 12 ? "PM" : "AM";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh} ${suffix}`;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

/* ---------------- DayTripper form fields ----------------
 * Return segmented (Same / Next), the Leave window field and the
 * Back-by field. Each window field shows its value, opens a small
 * hour-select editor on tap, and carries a × that clears it back to
 * "Any time". */

export function DayTripFields({
  shape,
  onChange,
}: {
  shape: DayTripShape;
  onChange: (s: DayTripShape) => void;
}) {
  const [open, setOpen] = useState<"leave" | "back" | null>(null);
  const leave = shape.leave ?? [5, 12];
  return (
    <div className="dt-fields">
      <div className="dt-return-row">
        <span className="hf-label">Return</span>
        <div className="dt-seg" role="tablist" aria-label="Return day">
          {(["same", "next"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={shape.returnMode === m}
              className={shape.returnMode === m ? "active" : ""}
              onClick={() => onChange({ ...shape, returnMode: m })}
            >
              {m === "same" ? "Same" : "Next"}
            </button>
          ))}
        </div>
      </div>

      <div className="dt-window-row">
        <div className="dt-window-wrap">
          <div className={`dt-window-field${open === "leave" ? " open" : ""}`}>
            <button
              type="button"
              className="dt-window-main"
              onClick={() => {
                if (open !== "leave" && !shape.leave) onChange({ ...shape, leave: [5, 12] });
                setOpen(open === "leave" ? null : "leave");
              }}
              aria-expanded={open === "leave"}
            >
              <span className="hf-label">Leave</span>
              <span className="dt-window-value">
                {shape.leave ? `${shape.leave[0]}-${shape.leave[1]}` : "Any time"}
              </span>
            </button>
            {shape.leave && (
              <button
                type="button"
                className="dt-window-clear"
                aria-label="Clear leave window"
                onClick={() => onChange({ ...shape, leave: null })}
              >
                ×
              </button>
            )}
          </div>
          {open === "leave" && (
            <div className="dt-editor">
              <label>
                From
                <select
                  value={leave[0]}
                  onChange={(e) =>
                    onChange({ ...shape, leave: [Number(e.target.value), Math.max(Number(e.target.value), leave[1])] })
                  }
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>{hourLabel(h)}</option>
                  ))}
                </select>
              </label>
              <label>
                To
                <select
                  value={leave[1]}
                  onChange={(e) =>
                    onChange({ ...shape, leave: [Math.min(leave[0], Number(e.target.value)), Number(e.target.value)] })
                  }
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>{hourLabel(h)}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>

        <div className="dt-window-wrap">
          <div className={`dt-window-field${open === "back" ? " open" : ""}`}>
            <button
              type="button"
              className="dt-window-main"
              onClick={() => {
                if (open !== "back" && shape.backBy == null) onChange({ ...shape, backBy: 2 });
                setOpen(open === "back" ? null : "back");
              }}
              aria-expanded={open === "back"}
            >
              <span className="hf-label">Back by</span>
              <span className="dt-window-value">
                {shape.backBy == null
                  ? "Any time"
                  : `${hourLabel(shape.backBy)}${shape.returnMode === "next" ? " +1d" : ""}`}
              </span>
            </button>
            {shape.backBy != null && (
              <button
                type="button"
                className="dt-window-clear"
                aria-label="Clear back-by time"
                onClick={() => onChange({ ...shape, backBy: null })}
              >
                ×
              </button>
            )}
          </div>
          {open === "back" && (
            <div className="dt-editor">
              <label>
                Back by
                <select
                  value={shape.backBy ?? 2}
                  onChange={(e) => onChange({ ...shape, backBy: Number(e.target.value) })}
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>{hourLabel(h)}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- DayTripper discovery results ----------------
 * One card per qualifying destination (board-style), cheapest combined
 * total on the face, expanding to the pairs as DayTripCombos. */

export function DayTripResults({
  groups,
  info,
  running,
  progress,
  error,
  hasOrigin,
  onRetry,
}: {
  groups: DayTripGroup[];
  info: DayTripRunInfo | null;
  running: boolean;
  progress: { done: number; total: number } | null;
  error: string | null;
  hasOrigin: boolean;
  onRetry: () => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  if (!info && !running && !error) {
    return (
      <div className="feed-empty">
        <span className="feed-empty-title">NAME THE DAY.</span>
        <span className="feed-empty-sub">
          {hasOrigin
            ? "Set the shape of your day above, then Hunt — we'll find every destination that fits it."
            : "Pick where you're flying from above, set the shape of your day, then Hunt."}
        </span>
      </div>
    );
  }
  return (
    <>
      {info && (
        <div className="results-head" style={{ marginTop: 18 }}>
          <div className="rh-main">
            <p className="rh-title">
              <span className="rh-count">{groups.length}</span> day trip{groups.length === 1 ? "" : "s"} found
            </p>
            <span className="rh-sub rh-mono">
              From {placesLabel(info.origins)} · {longDate(info.date)} · back{" "}
              {info.shape.returnMode === "next" ? prettyDate(info.returnDate) : "same day"} ·{" "}
              {info.totalPairs} pairing{info.totalPairs === 1 ? "" : "s"} · {sourceShort(info.source)}
              {info.refreshing ? " · Refreshing…" : ""}
            </span>
          </div>
        </div>
      )}
      {running && progress && (
        <div className="note" aria-live="polite">
          Checking destinations {progress.done}/{progress.total} — banked fares first, one route at a time…
        </div>
      )}
      {error && (
        <div className="err">
          {error}
          <div>
            <button type="button" className="alert-btn retry-btn" onClick={onRetry}>
              Retry
            </button>
          </div>
        </div>
      )}
      {groups.length > 0 && (
        <div className="flight-card-list">
          {groups.map((g) => {
            const open = expanded === g.dest;
            return (
              <article key={g.dest} className={`dest-card${open ? " open" : ""}`}>
                <button
                  type="button"
                  className="dest-card-main"
                  onClick={() => setExpanded(open ? null : g.dest)}
                  aria-expanded={open}
                >
                  <span className="dest-card-top">
                    <span>Day trip · {g.combos[0].out.o} ⇄ {g.dest}</span>
                    <span>{info ? longDate(info.date) : ""}</span>
                  </span>
                  <span className="dest-card-fare">
                    <span className="flight-headline-fare">
                      <strong className={g.gwHeadline ? "fare-price-gowild" : ""}>{price(g.headline)}</strong>
                      <span className={g.gwHeadline ? "fare-price-gowild" : ""}>
                        {g.gwHeadline ? "GoWild round trip" : "Round trip"}
                      </span>
                      <small>
                        {g.combos.length} pairing{g.combos.length === 1 ? "" : "s"} · {sourceShort(g.source)}
                      </small>
                    </span>
                  </span>
                  <span className="dest-card-name">
                    <span className="dest-card-code">{g.dest}</span>
                    <span className="dest-card-city">{g.city}</span>
                  </span>
                </button>
                {open && info && (
                  <div className="flight-card-list dt-pairs">
                    {g.combos.map((c) => (
                      <DayTripCombo
                        key={`${c.out.flightNumbers}-${c.out.departTime}-${c.back.flightNumbers}-${c.back.departTime}`}
                        out={c.out}
                        back={c.back}
                        groundMinutes={c.ground}
                        gwTotal={c.gwTotal}
                        total={c.total}
                        date={info.date}
                        backDate={info.returnDate}
                      />
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      {!running && info && groups.length === 0 && !error && (
        <div className="filtered-empty">
          <span className="big">No day trips fit that shape yet</span>
          {info.refreshing
            ? "Still sweeping — some destinations' fares aren't banked for this date yet, and they fill in as the background sweep reaches them. Check back in a moment, or loosen the Leave / Back-by windows."
            : "Nothing pairs up inside those windows for this date. Loosen the Leave or Back-by windows, shift a day, or try Next-day returns."}
        </div>
      )}
      {running && groups.length === 0 && (
        <div className="note">Still sweeping — trips will pop in here as their fares land.</div>
      )}
    </>
  );
}
