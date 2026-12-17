"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

/**
 * Profile settings, persisted in localStorage under
 * "gowild-board-settings-v1". Search defaults (M8) set INITIAL hunt
 * state only. Appearance (Themes milestone): `theme` picks a preset
 * whose token overrides live in globals.css under
 * html[data-theme="<id>"]; the default "fgw" is the plain :root set.
 * "custom" composes a theme at runtime: the chosen accent drives the
 * accent tokens, and `customScheme` picks the dark (:root) or light
 * token base, applied as inline properties on <html> by applyTheme.
 * app/layout.tsx carries a tiny inline script that applies the same
 * state before first paint, so there is no flash of the wrong theme.
 */
export type ThemeId = "fgw" | "fgw-light" | "evergreen" | "redeye" | "golden" | "custom";
export type ThemeScheme = "dark" | "light";

export const THEME_IDS: ThemeId[] = ["fgw", "fgw-light", "evergreen", "redeye", "golden", "custom"];

/** Accent swatches offered by the Custom theme, in display order. */
export const CUSTOM_ACCENTS = ["#FF5A1F", "#2FBF71", "#4D7CFF", "#9B5CFF", "#E8A81C", "#FF4D8D"];

/**
 * Light-scheme base tokens for a Custom theme on "light": the same
 * values the fgw-light preset ships in globals.css, minus the accent
 * tokens (the user's accent drives those). Inline properties beat the
 * stylesheet, so these fully re-skin the dark :root base.
 */
export const CUSTOM_LIGHT_VARS: Record<string, string> = {
  "--bg": "#F6F1E5",
  "--surface": "#FFFDF6",
  "--surface-2": "#EFE7D3",
  "--text": "#1E1B14",
  "--muted": "#6E675A",
  "--faint": "#9C9584",
  "--border": "#DED2B8",
  "--line-bright": "#C6B995",
  "--gw": "#177A48",
  "--gw-soft": "rgba(23, 122, 72, 0.1)",
  "--gw-rgb": "23, 122, 72",
  "--den": "#1668B0",
  "--den-soft": "rgba(22, 104, 176, 0.1)",
  "--den-rgb": "22, 104, 176",
  "--std": "#1E1B14",
  "--std-soft": "rgba(30, 27, 20, 0.07)",
  "--overlay-rgb": "30, 27, 20",
  "--shadow-rgb": "94, 78, 44",
  "--header-rgb": "246, 241, 229",
  "--amber-text": "#A85B00",
  "--amber-bg": "rgba(216, 130, 10, 0.16)",
  "--red": "#C81E3A",
  "--red-bg": "rgba(200, 30, 58, 0.09)",
  "--cal-1-bg": "#177A48",
  "--cal-1-text": "#FFFDF6",
  "--cal-2-bg": "color-mix(in srgb, #177A48 38%, #F6F1E5)",
  "--cal-2-text": "#1E1B14",
  "--cal-3-bg": "color-mix(in srgb, #177A48 22%, #F6F1E5)",
  "--cal-3-text": "#1E1B14",
  "--cal-4-bg": "color-mix(in srgb, #177A48 12%, #F6F1E5)",
  "--cal-4-text": "#177A48",
};

const ACCENT_VARS = ["--accent", "--accent-fill", "--accent-rgb", "--accent-soft", "--on-accent"];
const CUSTOM_MANAGED_VARS = [...ACCENT_VARS, ...Object.keys(CUSTOM_LIGHT_VARS)];

function hexToRgbTriplet(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

type ThemeState = Pick<AppSettings, "theme" | "customAccent" | "customScheme">;

/** Apply a theme state to <html>: data-theme attribute + Custom inline vars. */
export function applyTheme(s: ThemeState) {
  if (typeof document === "undefined") return;
  const el = document.documentElement;
  for (const k of CUSTOM_MANAGED_VARS) el.style.removeProperty(k);
  el.style.removeProperty("color-scheme");
  if (s.theme === "fgw") el.removeAttribute("data-theme");
  else el.setAttribute("data-theme", s.theme);
  if (s.theme !== "custom") return;
  const rgb = hexToRgbTriplet(s.customAccent);
  const light = s.customScheme === "light";
  el.style.setProperty("--accent", s.customAccent);
  el.style.setProperty("--accent-fill", s.customAccent);
  el.style.setProperty("--accent-rgb", rgb);
  el.style.setProperty("--accent-soft", `rgba(${rgb}, ${light ? 0.16 : 0.13})`);
  el.style.setProperty("--on-accent", "#0A0A0A");
  if (light) {
    for (const [k, v] of Object.entries(CUSTOM_LIGHT_VARS)) el.style.setProperty(k, v);
    el.style.setProperty("color-scheme", "light");
  }
}

export interface AppSettings {
  /** Results presentation a fresh hunt starts in. */
  defaultView: "list" | "map";
  /** Place code (airport or metro) prefilling From, or null = none. */
  homeAirport: string | null;
  /** New hunts start with the fare filter set to GoWild only. */
  onlyGoWild: boolean;
  /** New hunts start with the nonstop filter on. */
  onlyNonstop: boolean;
  /** Weather chips on destination cards + the weather fetch gate. */
  showWeather: boolean;
  /** Appearance preset; "fgw" is the default dark scheme. */
  theme: ThemeId;
  /** Custom theme accent (hex); drives the accent tokens. */
  customAccent: string;
  /** Custom theme base scheme: dark (:root) or light token set. */
  customScheme: ThemeScheme;
}

export const DEFAULT_SETTINGS: AppSettings = {
  defaultView: "list",
  homeAirport: null,
  onlyGoWild: false,
  onlyNonstop: false,
  showWeather: true,
  theme: "fgw",
  customAccent: "#FF5A1F",
  customScheme: "dark",
};

const SETTINGS_KEY = "gowild-board-settings-v1";

function parseSettings(raw: string | null): AppSettings {
  if (!raw) return DEFAULT_SETTINGS;
  const s = JSON.parse(raw) as Partial<AppSettings>;
  return {
    defaultView: s.defaultView === "map" ? "map" : "list",
    homeAirport: typeof s.homeAirport === "string" && s.homeAirport ? s.homeAirport : null,
    onlyGoWild: s.onlyGoWild === true,
    onlyNonstop: s.onlyNonstop === true,
    showWeather: s.showWeather !== false,
    theme: THEME_IDS.includes(s.theme as ThemeId) ? (s.theme as ThemeId) : "fgw",
    customAccent:
      typeof s.customAccent === "string" && /^#[0-9a-fA-F]{6}$/.test(s.customAccent)
        ? s.customAccent.toUpperCase()
        : DEFAULT_SETTINGS.customAccent,
    customScheme: s.customScheme === "light" ? "light" : "dark",
  };
}

export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const parsed = parseSettings(localStorage.getItem(SETTINGS_KEY));
      applyTheme(parsed);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSettings(parsed);
    } catch {
      /* storage unavailable — defaults stand */
    }
    setLoaded(true);
  }, []);

  const update = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      applyTheme(next);
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  return { settings, settingsLoaded: loaded, updateSettings: update };
}

/**
 * Fresh-load home-airport prefill: once settings have loaded, if a
 * home airport is set and From is still empty, prefill it. Runs once —
 * later restores (history, traps) own the field after that.
 */
export function useHomePrefill(
  settings: AppSettings,
  settingsLoaded: boolean,
  setOrigins: Dispatch<SetStateAction<string[]>>,
) {
  const applied = useRef(false);
  useEffect(() => {
    if (!settingsLoaded || applied.current) return;
    applied.current = true;
    if (settings.homeAirport) {
      const home = settings.homeAirport;
      setOrigins((prev) => (prev.length === 0 ? [home] : prev));
    }
  }, [settingsLoaded, settings.homeAirport, setOrigins]);
}
