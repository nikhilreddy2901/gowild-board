import { AIRPORTS, METROS, isMetro } from "@/lib/airports";
import type { DataSource, FlightFare } from "./types";

/** City line for a place code (airport or metro) in pickers/buttons. */
export function placeCityLine(code: string): string {
  if (isMetro(code)) return `${METROS[code].name} — all airports`;
  return AIRPORTS[code] ?? code;
}

export function fmtDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function money(n: number | null): string {
  return n == null ? "—" : `$${n.toFixed(2)}`;
}

/** Whole dollars without cents ($50, not $50.00) — watch caps and chips agree. */
export function moneyWhole(n: number | null): string {
  if (n == null) return "—";
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

export function seatsInfo(raw: string | null): { text: string; low: boolean } | null {
  if (!raw) return null;
  const m = raw.match(/\d+/);
  if (m) {
    const n = parseInt(m[0], 10);
    return { text: `${n} seat${n === 1 ? "" : "s"} left`, low: n <= 3 };
  }
  return { text: raw, low: false };
}

/** Numeric seat count from a Frontier seats string ("2 Seats Left!"), or null. */
export function seatCount(raw: string | null): number | null {
  if (!raw) return null;
  const m = raw.match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
}

/** Minutes after midnight from an ISO string ("2026-12-18T06:01:00") or "6:01 AM". */
export function timeToMinutes(iso: string, formatted: string): number | null {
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

/** "8:30 AM" from minutes after midnight (for filter window labels). */
export function fmtMinutes(mins: number): string {
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m).padStart(2, "0")} ${suffix}`;
}

/**
 * Dual-thumb time window slider, styled after the reference's FILTERS
 * sheet: orange track, white knobs with orange rings, mono value label.
 * Two overlapping range inputs (WebKit/Blink thumb hit-testing via
 * pointer-events) — the owner's phone is the target.
 */

export function durationMinutes(duration: string): number {
  const h = duration.match(/(\d+)\s*h/);
  const m = duration.match(/(\d+)\s*m/);
  if (!h && !m) return Infinity;
  return (h ? parseInt(h[1], 10) * 60 : 0) + (m ? parseInt(m[1], 10) : 0);
}

export function prettyDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function bookingUrl(origin: string, destination: string, date: string): string {
  return `https://booking.flyfrontier.com/Flight/InternalSelect?o1=${origin}&d1=${destination}&dd1=${date}&ADT=1&mon=true&promo=`;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

export function sourceShort(s: DataSource | undefined | null): string {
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

export const AIRPORT_LIST = Object.entries(AIRPORTS)
  .map(([code, city]) => ({ code, city }))
  .sort((a, b) => a.code.localeCompare(b.code));

export function price(n: number): string {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

export function longDate(dateStr: string): string {
  return new Date(`${dateStr}T12:00:00`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function arriveLabel(f: FlightFare): string {
  const d = new Date(f.arriveISO);
  if (Number.isNaN(d.getTime())) return "";
  return `Arrives ${d.toLocaleDateString("en-US", { month: "long", day: "numeric" })}`;
}

/** Sentence-case stops clause for the card's depart/arrive sentence. */

export function stopsSentence(f: FlightFare): string {
  const t = (f.stopsText || "").trim();
  if (t) return /nonstop/i.test(t) ? "Nonstop." : `${t}.`;
  return f.stops === 0 ? "Nonstop." : `${f.stops} stop${f.stops === 1 ? "" : "s"}.`;
}
