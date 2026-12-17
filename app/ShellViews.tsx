"use client";

import { useState } from "react";
import type { Watch, WatchStatus } from "./types";
import type { HuntHistoryEntry } from "./useHistory";
import { CUSTOM_ACCENTS, type AppSettings, type ThemeId } from "./useSettings";
import { AirportPicker, BellIcon, WatchCard, type PushStatus } from "./components";
import { placeCityLine, placesLabel, prettyDate } from "./helpers";

/**
 * App-shell views (M8): the hamburger nav panel plus the Alerts,
 * History and Profile views. These are client-side views switched by
 * state in page.tsx — there are no extra routes. Everything here is
 * honest about what this app is: a single-user, account-free fare
 * hunter. No plan pricing, no fake limits, no connect flows for
 * channels that don't exist.
 */

export type AppView = "search" | "alerts" | "history" | "profile";

/* ---------------- Nav panel ---------------- */

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.8-3.8" />
  </svg>
);

const ClockIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.5 2" />
  </svg>
);

const PersonIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
    <path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-3.9 0-8 2-8 4.5V21h16v-2.5C20 16 15.9 14 12 14z" />
  </svg>
);

export function NavPanel({
  open,
  view,
  onNavigate,
  onClose,
}: {
  open: boolean;
  view: AppView;
  onNavigate: (v: AppView) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  const tiles: { key: AppView; label: string; icon: React.ReactNode }[] = [
    { key: "search", label: "Search", icon: <SearchIcon /> },
    { key: "alerts", label: "Alerts", icon: <BellIcon size={26} /> },
    { key: "history", label: "History", icon: <ClockIcon /> },
    { key: "profile", label: "Profile", icon: <PersonIcon /> },
  ];
  return (
    <div className="nav-backdrop" onClick={onClose}>
      <nav className="nav-panel" onClick={(e) => e.stopPropagation()} aria-label="App menu">
        <div className="nav-panel-head">
          <span className="nav-panel-title">Menu</span>
          <button type="button" className="sheet-x" onClick={onClose} aria-label="Close menu">
            ✕
          </button>
        </div>
        <div className="nav-grid">
          {tiles.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`nav-tile${view === t.key ? " active" : ""}`}
              aria-current={view === t.key ? "page" : undefined}
              onClick={() => onNavigate(t.key)}
            >
              <span className="nav-tile-icon">{t.icon}</span>
              <span className="nav-tile-label">{t.label}</span>
            </button>
          ))}
        </div>
        <div className="nav-foot">
          <span className="nav-avatar" aria-hidden="true">G</span>
          <span className="nav-foot-text">
            <strong>GoWild Board</strong>
            <span>Personal fare hunter — no account, everything on this device.</span>
          </span>
        </div>
      </nav>
    </div>
  );
}

/* ---------------- Shared view head ---------------- */

function ViewHead({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return (
    <div className="view-head">
      <div className="hunt-eyebrow">{eyebrow}</div>
      <h2 className="view-title">{title}</h2>
      <p className="view-sub">{sub}</p>
    </div>
  );
}

/* ---------------- Alerts view ---------------- */

export function AlertsView({
  watches,
  watchStatus,
  watchesLoaded,
  activeWatchCount,
  push,
  onSetTrap,
  onOpenWatch,
  onDeleteWatch,
  onRunHunt,
}: {
  watches: Watch[];
  watchStatus: Record<string, WatchStatus>;
  watchesLoaded: boolean;
  activeWatchCount: number;
  push: PushStatus;
  onSetTrap: () => void;
  onOpenWatch: (w: Watch) => void;
  onDeleteWatch: (id: string) => void;
  onRunHunt: () => void;
}) {
  return (
    <>
      <ViewHead
        eyebrow="Alerts"
        title="Air Traffic Control"
        sub="We're watching fares for you, 24/7."
      />

      <section className="shell-card usage-card">
        <div className="usage-card-main">
          <span className="usage-card-label">Your traps</span>
          <span className="usage-card-count">{activeWatchCount}</span>
          <span className="usage-card-note">
            active right now. Checks run around the clock, so you can close
            the app and live your life — a trap buzzes you the moment it hits.
          </span>
        </div>
      </section>

      <section className="shell-card">
        <h3 className="card-title">How often we check</h3>
        <div className="freq-row">
          <span className="freq-name">Regular checks</span>
          <span className="freq-val">every 15 min</span>
        </div>
        <div className="freq-row">
          <span className="freq-name">Midnight window</span>
          <span className="freq-val">every 3 min · 11:50 PM–12:10 AM</span>
        </div>
        <p className="card-note">
          The sweep tightens up around midnight, when seats drop.
        </p>
      </section>

      <section className="shell-card">
        <h3 className="card-title">How it works</h3>
        <ol className="steps-list">
          <li><span className="step-n">1</span> Tell us where, and when, you want to fly.</li>
          <li><span className="step-n">2</span> We check Frontier prices around the clock.</li>
          <li><span className="step-n">3</span> You get pinged the moment a GoWild seat or a price drop appears.</li>
        </ol>
      </section>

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
          <button type="button" className="btn-cta" onClick={onSetTrap}>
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
          <div className="empty-block">
            <span className="big">No traps set yet</span>
            <span>
              Tap the bell on any flight to set one, or use + Set a trap.
              We&apos;ll watch the fare and ping you the moment it moves.
            </span>
            <button type="button" className="btn-outline" onClick={onRunHunt}>
              Run a hunt
            </button>
          </div>
        )}
        {watches.length > 0 && (
          <div className="flight-card-list">
            {watches.map((w) => (
              <WatchCard
                key={w.id}
                watch={w}
                status={watchStatus[w.id]}
                onOpen={() => onOpenWatch(w)}
                onDelete={() => onDeleteWatch(w.id)}
              />
            ))}
          </div>
        )}
      </section>
    </>
  );
}

/* ---------------- History view ---------------- */

export function HistoryView({
  entries,
  onReplay,
}: {
  entries: HuntHistoryEntry[];
  onReplay: (e: HuntHistoryEntry) => void;
}) {
  return (
    <>
      <ViewHead
        eyebrow="History"
        title="THE LOG"
        sub="Every hunt stays on this device for 90 days. Tap one to run it again, same route, same day, same crew."
      />
      {entries.length === 0 && (
        <div className="empty-block">
          <span className="big">No hunts logged yet</span>
          <span>Run a hunt from Search and it will show up here.</span>
        </div>
      )}
      <div className="history-list">
        {entries.map((e) => {
          const ranDate = new Date(e.at).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          });
          const ranTime = new Date(e.at).toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
          });
          return (
            <button key={e.id} type="button" className="history-card" onClick={() => onReplay(e)}>
              <span className="history-main">
                <span className="history-route">
                  {e.mode === "daytripper" ? "DayTripper" : "One-way"} · {e.summary}
                </span>
                <span className="history-meta">
                  {prettyDate(e.date)} · {e.adt} pax
                </span>
                <span className="history-meta">
                  {ranDate} at {ranTime}
                </span>
                <span className="history-meta">
                  {e.resultsLabel}
                  {e.mode === "oneway" && !e.destinations && e.destCount > 0
                    ? ` · ${e.destCount} destinations`
                    : ""}
                  {e.mode === "daytripper" && e.destCount > 0
                    ? ` · ${e.destCount} destinations`
                    : ""}
                </span>
              </span>
              <span className="history-chev" aria-hidden="true">›</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/* ---------------- Profile view ---------------- */

function PrefToggle({
  label,
  sub,
  checked,
  onChange,
}: {
  label: string;
  sub: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="set-row">
      <span className="set-row-text">
        <span className="set-row-label">{label}</span>
        <span className="set-row-sub">{sub}</span>
      </span>
      <label className="switch">
        <input
          type="checkbox"
          checked={checked}
          onChange={(ev) => onChange(ev.target.checked)}
          aria-label={label}
        />
        <span className="track" />
      </label>
    </div>
  );
}

/* Theme preset cards (spec §8 Appearance): tile backgrounds/letter
   colours mirror the reference grid; the tile letter is our own "G".
   The Custom tile is a rainbow gradient with a white letter. */
const THEME_CARDS: { id: ThemeId; name: string; tileBg: string; tileColor: string }[] = [
  { id: "fgw", name: "FGW", tileBg: "#0B0D10", tileColor: "#FF5A1F" },
  { id: "fgw-light", name: "FGW Light", tileBg: "#F6F1E5", tileColor: "#FF5A1F" },
  { id: "evergreen", name: "Evergreen", tileBg: "#FFFFFF", tileColor: "#2FBF71" },
  { id: "redeye", name: "Redeye", tileBg: "#0B0B12", tileColor: "#7C6CFF" },
  { id: "golden", name: "Golden Hour", tileBg: "#F6F1E5", tileColor: "#E8A81C" },
  {
    id: "custom",
    name: "Custom",
    tileBg: "linear-gradient(135deg, #FF5A1F, #E8A81C, #2FBF71, #4D7CFF, #9B5CFF)",
    tileColor: "#FFFFFF",
  },
];

export function ProfileView({
  huntsToday,
  activeWatchCount,
  settings,
  onUpdateSettings,
  onHomeAirport,
  push,
}: {
  huntsToday: number;
  activeWatchCount: number;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onHomeAirport: (code: string | null) => void;
  push: PushStatus;
}) {
  const [homePickerOpen, setHomePickerOpen] = useState(false);
  const { state, subscribe } = push;

  return (
    <>
      <ViewHead
        eyebrow="Profile"
        title="Profile & settings"
        sub="No account here — just this device, your traps and your defaults."
      />

      <section className="shell-card">
        <h3 className="card-title">Local plan</h3>
        <div className="usage-row">
          <span>Hunts today</span>
          <strong>{huntsToday}</strong>
        </div>
        <div className="usage-row">
          <span>Scan window</span>
          <strong>±7 days</strong>
        </div>
        <div className="usage-row">
          <span>Calendar horizon</span>
          <strong>3 months</strong>
        </div>
        <div className="usage-row">
          <span>Price alerts</span>
          <strong>{activeWatchCount} active · checks every 15 min</strong>
        </div>
        <p className="card-note">
          Everything runs locally for one hunter. No tiers, no caps, no upsell.
        </p>
      </section>

      <section className="shell-card">
        <h3 className="card-title">Search defaults</h3>
        <div className="set-row">
          <span className="set-row-text">
            <span className="set-row-label">Default search view</span>
            <span className="set-row-sub">How fresh hunt results open.</span>
          </span>
          <span className="seg-control" role="tablist" aria-label="Default search view">
            {(["list", "map"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={settings.defaultView === v}
                className={settings.defaultView === v ? "active" : ""}
                onClick={() => onUpdateSettings({ defaultView: v })}
              >
                {v === "list" ? "List" : "Map"}
              </button>
            ))}
          </span>
        </div>
        <div className="set-row">
          <span className="set-row-text">
            <span className="set-row-label">Default home airport</span>
            <span className="set-row-sub">
              {settings.homeAirport
                ? `${placesLabel([settings.homeAirport])} · ${placeCityLine(settings.homeAirport)} — prefills the From field on new hunts.`
                : "Not set — new hunts start with an empty From field."}
            </span>
          </span>
          <span className="set-row-actions">
            <button type="button" className="link-btn" onClick={() => setHomePickerOpen(true)}>
              {settings.homeAirport ? "Change" : "Set"}
            </button>
            {settings.homeAirport && (
              <button type="button" className="link-btn muted" onClick={() => onHomeAirport(null)}>
                Clear
              </button>
            )}
          </span>
        </div>

        <h3 className="card-title" style={{ marginTop: 18 }}>Search preferences</h3>
        <PrefToggle
          label="Only show GoWild fares"
          sub="New hunts start filtered to GoWild fares only."
          checked={settings.onlyGoWild}
          onChange={(v) => onUpdateSettings({ onlyGoWild: v })}
        />
        <PrefToggle
          label="Only show nonstop flights"
          sub="New hunts start with the nonstop filter on."
          checked={settings.onlyNonstop}
          onChange={(v) => onUpdateSettings({ onlyNonstop: v })}
        />
        <PrefToggle
          label="Show weather"
          sub="Weather chips on destination cards."
          checked={settings.showWeather}
          onChange={(v) => onUpdateSettings({ showWeather: v })}
        />
      </section>

      <section className="shell-card">
        <h3 className="card-title">Appearance</h3>
        <div className="theme-grid" role="radiogroup" aria-label="Themes">
          {THEME_CARDS.map((t) => {
            const active = settings.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`theme-card${active ? " active" : ""}`}
                onClick={() => onUpdateSettings({ theme: t.id })}
              >
                <span className="theme-tile" style={{ background: t.tileBg, color: t.tileColor }} aria-hidden="true">
                  G
                </span>
                <span className="theme-name">{t.name}</span>
                {active && <span className="theme-inuse">In use</span>}
              </button>
            );
          })}
        </div>
        <p className="card-note">
          Pick a preset above, or tap Custom to fine-tune the accent and
          background colours.
        </p>
        {settings.theme === "custom" && (
          <>
            <h3 className="card-title" style={{ marginTop: 18 }}>Accent</h3>
            <div className="accent-row" role="radiogroup" aria-label="Custom accent">
              {CUSTOM_ACCENTS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  role="radio"
                  aria-checked={settings.customAccent === hex}
                  aria-label={`Accent ${hex}`}
                  className={`accent-swatch${settings.customAccent === hex ? " active" : ""}`}
                  style={{ background: hex }}
                  onClick={() => onUpdateSettings({ customAccent: hex })}
                />
              ))}
            </div>
            <div className="set-row">
              <span className="set-row-text">
                <span className="set-row-label">Background</span>
                <span className="set-row-sub">The base scheme your accent sits on.</span>
              </span>
              <span className="seg-control" role="tablist" aria-label="Custom background">
                {(["dark", "light"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="tab"
                    aria-selected={settings.customScheme === v}
                    className={settings.customScheme === v ? "active" : ""}
                    onClick={() => onUpdateSettings({ customScheme: v })}
                  >
                    {v === "dark" ? "Dark" : "Light"}
                  </button>
                ))}
              </span>
            </div>
          </>
        )}
      </section>

      <section className="shell-card">
        <h3 className="card-title">Notifications</h3>
        <div className="set-row">
          <span className="notif-icon"><BellIcon size={18} /></span>
          <span className="set-row-text">
            <span className="set-row-label">Web push</span>
            <span className="set-row-sub">
              {state === "subscribed"
                ? "Live alerts on this device."
                : state === "checking"
                  ? "Checking this device…"
                  : state === "browser"
                    ? "Add GoWild Board to your Home Screen first — iPhone only allows push for installed web apps."
                    : state === "denied"
                      ? "Off in system settings. Allow notifications for GoWild Board, then reopen the app."
                      : state === "unsupported"
                        ? "This browser can't do push alerts."
                        : "Live alerts on this device."}
            </span>
          </span>
          {state === "subscribed" && <span className="notif-on" aria-hidden="true">✓</span>}
          {(state === "ready" || state === "busy") && (
            <button
              type="button"
              className="btn-outline small"
              onClick={() => void subscribe()}
              disabled={state === "busy"}
            >
              {state === "busy" ? "Turning on…" : "Turn on"}
            </button>
          )}
        </div>
        {push.msg && state !== "subscribed" && <div className="err">{push.msg}</div>}
        <div className="set-row">
          <span className="notif-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z" /></svg>
          </span>
          <span className="set-row-text">
            <span className="set-row-label">Email</span>
            <span className="set-row-sub">Not connected</span>
          </span>
        </div>
        <div className="set-row">
          <span className="notif-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 3a9 9 0 0 0-9 9c0 4.4 3.2 8.1 7.4 8.9L11 17l-2.2-.6.5-1.6A7 7 0 0 1 12 5a7 7 0 0 1 2.7 12.4l.5 1.6L13 17l.6 3.9C17.8 20.1 21 16.4 21 12a9 9 0 0 0-9-9z" /></svg>
          </span>
          <span className="set-row-text">
            <span className="set-row-label">Discord DM</span>
            <span className="set-row-sub">Not connected</span>
          </span>
        </div>
        <p className="card-note">
          Web push is the only alert channel this app has — the other two
          are listed so nothing looks missing.
        </p>
      </section>

      {homePickerOpen && (
        <AirportPicker
          title="Default home airport"
          allowAnywhere={false}
          current={settings.homeAirport}
          onClose={() => setHomePickerOpen(false)}
          onPick={(code) => {
            onHomeAirport(code);
            setHomePickerOpen(false);
          }}
        />
      )}
    </>
  );
}
