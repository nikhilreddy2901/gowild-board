"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import "leaflet/dist/leaflet.css";
import { AIRPORT_COORDS, AIRPORT_REGION } from "@/lib/airports";
import type { FareClass, ScanEntry, TaggedFlight } from "./types";
import { bookingUrl, seatsText, shortDuration } from "./helpers";
import { BellIcon, WeatherChip } from "./components";

type BoardEntry = ScanEntry & { origin: string };

type WeatherDayLike = { hi: number | null; lo: number | null } | null;

const CLASS_LABEL: Record<FareClass, string> = {
  gowild: "GoWild",
  den: "Discount Den",
  standard: "Standard",
};

/** The destination's headline fare: cheapest GoWild when one exists,
 *  else the cheapest fare of any class (the sheet's price + pin price). */
function headline(e: ScanEntry): { v: number; kind: FareClass } | null {
  if (e.bestGoWild != null) return { v: e.bestGoWild, kind: "gowild" };
  const cands: { v: number; kind: FareClass }[] = [];
  if (e.bestDen != null) cands.push({ v: e.bestDen, kind: "den" });
  if (e.bestCash != null) cands.push({ v: e.bestCash, kind: "standard" });
  if (!cands.length) return null;
  return cands.reduce((a, b) => (a.v <= b.v ? a : b));
}

/** A flight's cheapest class fare, tagged with its class. */
function flightFare(f: TaggedFlight): { v: number; kind: FareClass } | null {
  const cands: { v: number; kind: FareClass }[] = [];
  if (f.goWild != null) cands.push({ v: f.goWild, kind: "gowild" });
  if (f.discountDen != null) cands.push({ v: f.discountDen, kind: "den" });
  if (f.cash != null) cands.push({ v: f.cash, kind: "standard" });
  if (!cands.length) return null;
  return cands.reduce((a, b) => (a.v <= b.v ? a : b));
}

/** Best flight for the sheet: cheapest GoWild flight when any flight
 *  offers GoWild, else the cheapest flight overall (same rule as the
 *  pin headline). Null when no loaded flight carries a fare. */
function bestFlight(
  flights: TaggedFlight[],
): { flight: TaggedFlight; v: number; kind: FareClass } | null {
  let gw: { flight: TaggedFlight; v: number; kind: FareClass } | null = null;
  let any: { flight: TaggedFlight; v: number; kind: FareClass } | null = null;
  for (const f of flights) {
    const ff = flightFare(f);
    if (!ff) continue;
    if (!any || ff.v < any.v) any = { flight: f, v: ff.v, kind: ff.kind };
    if (f.goWild != null && (!gw || f.goWild < gw.v)) {
      gw = { flight: f, v: f.goWild, kind: "gowild" };
    }
  }
  return gw ?? any;
}

function seatRawFor(f: TaggedFlight, kind: FareClass): string | null | undefined {
  return kind === "gowild" ? f.goWildSeats : kind === "den" ? f.discountDenSeats : f.cashSeats;
}

/**
 * Map view (FlyGoWild parity): keyless dark basemap, price-pill pins,
 * controls top-right (+ / −, orange compass = refit, orange
 * fullscreen). Pin prices are rounded to whole dollars. Pin COLOUR is
 * price-based like theirs (spec §5): the cheapest quartile of the
 * visible pins (lowest 25% of pin prices, ties at the cutoff included)
 * renders teal, the rest olive-gold; the origin pin stays orange.
 * Tapping a pin opens a bottom-sheet card over the map (M9) with the
 * destination's weather, best flight, price, bell + Book; "View
 * flights" keeps the old behaviour (switch to List, card expanded).
 * Leaflet loads client-side only.
 *
 * Basemap source: Esri World Dark Gray Canvas (Base + Reference
 * label overlay) via server.arcgisonline.com — keyless, the standard
 * Leaflet-example dark service. CARTO's CDN (basemaps.cartocdn.com,
 * incl. the legacy Fastly mirror) is NOT usable: verified Dec 16,
 * 2026 (evening) it answers every tile request — any zoom/coords,
 * with or without Referer/UA — with the same 2513-byte "API KEY
 * REQUIRED carto.com/basemaps/api/key" watermark placeholder, which
 * is what the Dec 16 rendered check saw painted on the map.
 */
export function MapBoard({
  origin,
  entries,
  date,
  adt = 1,
  weather,
  flights,
  faresLoading = false,
  onPinTap,
  onViewFlights,
  onFlightAlert,
}: {
  origin: string;
  entries: BoardEntry[];
  date: string;
  adt?: number;
  /** Destination code → hi/lo for `date`, from the same useWeather
   *  result the board cards use. Absent/null = no chip (honest). */
  weather?: Record<string, WeatherDayLike>;
  /** Fares already loaded by the page for the tapped destination
   *  (the route loader's TaggedFlights). The sheet enriches from
   *  these when they cover the selected destination; until then it
   *  degrades to the scan summary (price + GoWild seats). */
  flights?: TaggedFlight[];
  /** True while the page's route loader is fetching fares — the
   *  flight summary is suppressed (never shown stale) meanwhile. */
  faresLoading?: boolean;
  /** Pin tapped: the page loads that destination's fares through the
   *  existing route loader (no new fetch path). */
  onPinTap?: (e: BoardEntry) => void;
  /** "View flights": switch to List with this destination expanded. */
  onViewFlights: (e: BoardEntry) => void;
  /** Bell: open the existing Trap-this-fare flow for the best flight. */
  onFlightAlert?: (f: TaggedFlight, fareClass: FareClass, farePrice: number | null) => void;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pinsRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leafletRef = useRef<any>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const stateRef = useRef({ entries, onPinTap, origin });
  stateRef.current = { entries, onPinTap, origin };

  const selected =
    selectedKey != null
      ? entries.find((e) => `${e.origin}|${e.destination}` === selectedKey) ?? null
      : null;

  const fitAll = () => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    const { entries: es, origin: o } = stateRef.current;
    const pts: [number, number][] = [];
    const oc = AIRPORT_COORDS[o];
    if (oc) pts.push(oc);
    for (const e of es) {
      const c = AIRPORT_COORDS[e.destination];
      if (c) pts.push(c);
    }
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [34, 34] });
    else if (pts.length === 1) map.setView(pts[0], 5);
    else map.setView([39.5, -98.35], 4);
  };

  const drawPins = () => {
    const L = leafletRef.current;
    const group = pinsRef.current;
    if (!L || !group) return;
    group.clearLayers();
    const { entries: es, onPinTap: tap, origin: o } = stateRef.current;
    const oc = AIRPORT_COORDS[o];
    if (oc) {
      const icon = L.divIcon({
        className: "map-pin-wrap",
        html: `<div class="map-pin pin-origin">${o}</div>`,
        iconSize: [0, 0],
      });
      L.marker(oc, { icon }).addTo(group);
    }
    // Price-based pin colours (spec §5): cheapest quartile = teal.
    const prices = es
      .map((e) => headline(e)?.v)
      .filter((v): v is number => v != null)
      .sort((a, b) => a - b);
    const tealMax =
      prices.length > 0 ? prices[Math.max(0, Math.ceil(prices.length * 0.25) - 1)] : Infinity;
    for (const e of es) {
      const c = AIRPORT_COORDS[e.destination];
      const h = headline(e);
      if (!c || !h) continue;
      const icon = L.divIcon({
        className: "map-pin-wrap",
        html: `<div class="map-pin ${h.v <= tealMax ? "pin-teal" : "pin-gold"}">$${Math.round(h.v)}</div>`,
        iconSize: [0, 0],
      });
      const marker = L.marker(c, { icon }).addTo(group);
      marker.on("click", () => {
        setSelectedKey(`${e.origin}|${e.destination}`);
        tap?.(e);
      });
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !elRef.current || mapRef.current) return;
      leafletRef.current = L;
      const map = L.map(elRef.current, { zoomControl: false });
      mapRef.current = map;
      // Esri World Dark Gray Canvas — note Esri's tile order is z/y/x.
      // The service's native levels end at 16; maxNativeZoom lets
      // Leaflet upscale past that instead of requesting 404 tiles.
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 18,
          maxNativeZoom: 16,
          attribution:
            "Tiles © Esri — Source: Esri, DeLorme, NAVTEQ, USGS, Intermap, NRCAN, METI, TomTom",
        },
      ).addTo(map);
      // Transparent label/boundary overlay that completes the Esri
      // dark-gray look (city names on the near-black base).
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 18, maxNativeZoom: 16 },
      ).addTo(map);
      L.control.zoom({ position: "topright" }).addTo(map);

      // Compass (refit) + fullscreen controls, FlyGoWild-style.
      const makeBtn = (html: string, cls: string, label: string, fn: () => void) => {
        const c = new L.Control({ position: "topright" });
        c.onAdd = () => {
          const div = L.DomUtil.create("div", `map-ctl ${cls}`);
          div.innerHTML = html;
          div.setAttribute("role", "button");
          div.setAttribute("aria-label", label);
          L.DomEvent.on(div, "click", (ev) => {
            L.DomEvent.stop(ev);
            fn();
          });
          return div;
        };
        c.addTo(map);
      };
      makeBtn("◎", "map-ctl-compass", "Refit map", () => fitAll());
      makeBtn("⛶", "map-ctl-full", "Fullscreen", () => {
        const el = shellRef.current;
        if (!el) return;
        if (document.fullscreenElement) void document.exitFullscreen();
        else void el.requestFullscreen?.();
      });

      pinsRef.current = L.layerGroup().addTo(map);
      drawPins();
      fitAll();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redraw pins when the board data changes.
  const entriesKey = entries
    .map((e) => `${e.destination}:${e.bestGoWild ?? ""}:${e.bestDen ?? ""}:${e.bestCash ?? ""}`)
    .join("|");
  useEffect(() => {
    drawPins();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entriesKey]);

  /* ---------- Pin bottom sheet (M9, spec §5) ---------- */
  let sheet: ReactNode = null;
  if (selected) {
    const head = headline(selected);
    const destFlights = faresLoading
      ? []
      : (flights ?? []).filter(
          (f) => f.o === selected.origin && f.d === selected.destination,
        );
    const best = bestFlight(destFlights);
    // Price row: the best flight's fare when fares are loaded, else
    // the scan headline — same class either way by construction.
    const price = best ? best.v : head?.v ?? null;
    const kind = best ? best.kind : head?.kind ?? null;
    const seats = best
      ? seatsText(seatRawFor(best.flight, best.kind))
      : kind === "gowild" && selected.bestGoWildSeats
        ? seatsText(selected.bestGoWildSeats)
        : null;
    const region = AIRPORT_REGION[selected.destination];
    const w = weather?.[selected.destination];
    sheet = (
      <div className="map-sheet" role="dialog" aria-label={`Flights to ${selected.destination}`}>
        <button
          type="button"
          className="map-sheet-x"
          aria-label="Close"
          onClick={() => setSelectedKey(null)}
        >
          ×
        </button>
        <div className="map-sheet-head">
          <div className="map-sheet-code">{selected.destination}</div>
          <div className="map-sheet-city">
            {region ? `${selected.city}, ${region}` : selected.city}
          </div>
          {w && <WeatherChip hi={w.hi} lo={w.lo} />}
        </div>
        {best ? (
          <>
            <div className="map-sheet-times">
              {best.flight.departTime} → {best.flight.arriveTime}
              {best.flight.nextDayArrival ? " +1d" : ""}
            </div>
            <div className="map-sheet-sub">
              {best.flight.flightNumbers.split(" + ").join(", ")} ·{" "}
              {shortDuration(best.flight.duration)}
            </div>
          </>
        ) : faresLoading ? (
          <div className="map-sheet-sub">Loading flights…</div>
        ) : null}
        {seats && <div className="map-sheet-seats">{seats}</div>}
        <div className="map-sheet-row">
          {price != null && kind != null ? (
            <div className="map-sheet-price">
              ${Math.round(price)} <span className="map-sheet-class">{CLASS_LABEL[kind]}</span>
            </div>
          ) : (
            <div className="map-sheet-price">—</div>
          )}
          <div className="map-sheet-btns">
            {best && onFlightAlert && (
              <button
                type="button"
                className="card-icon-btn"
                aria-label={`Trap the fare for flight ${best.flight.flightNumbers}`}
                title="Trap this fare"
                onClick={() => onFlightAlert(best.flight, best.kind, best.v)}
              >
                <BellIcon size={19} />
              </button>
            )}
            <a
              className="btn-book map-sheet-book"
              href={bookingUrl(selected.origin, selected.destination, date, adt)}
              target="_blank"
              rel="noreferrer"
              aria-label={`Book ${selected.origin} to ${selected.destination} on Frontier`}
            >
              Book
            </a>
          </div>
        </div>
        <button
          type="button"
          className="map-sheet-view"
          onClick={() => {
            setSelectedKey(null);
            onViewFlights(selected);
          }}
        >
          View flights
        </button>
      </div>
    );
  }

  return (
    <div className="map-shell" ref={shellRef}>
      <div ref={elRef} className="map-board" aria-label="Map of destinations" />
      {sheet}
    </div>
  );
}
