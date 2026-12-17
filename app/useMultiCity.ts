"use client";

import { useCallback, type Dispatch, type SetStateAction } from "react";
import type { FlightFare, McLeg, RouteData, TaggedFlight } from "./types";

type FetchRoutePlace = (
  oPlace: string | string[],
  dPlace: string | string[],
  date: string,
  fresh?: boolean,
  adt?: number,
) => Promise<RouteData>;

/**
 * Multi-City leg engine: build the itinerary (each leg fetched
 * SERIALLY through the shared cache/pacer) and pick each leg's best
 * flight under the active filters. Extracted from page.tsx for the
 * deploy per-file cap; behaviour unchanged.
 */
export function useMultiCityLegs(io: {
  fetchRoutePlace: FetchRoutePlace;
  mcLegs: McLeg[];
  pax: number;
  flightPasses: (f: FlightFare) => boolean;
  setMcLoading: Dispatch<SetStateAction<boolean>>;
  setMcResults: Dispatch<SetStateAction<(RouteData | null)[] | null>>;
}) {
  const { fetchRoutePlace, mcLegs, pax, flightPasses, setMcLoading, setMcResults } = io;

  const buildItinerary = useCallback(async () => {
    setMcLoading(true);
    const results: (RouteData | null)[] = [];
    for (const leg of mcLegs) {
      if (!leg.origin || !leg.destination) {
        results.push(null);
        continue;
      }
      try {
        results.push(await fetchRoutePlace(leg.origin, leg.destination, leg.date, false, pax));
      } catch {
        results.push(null);
      }
    }
    setMcResults(results);
    setMcLoading(false);
  }, [mcLegs, fetchRoutePlace, pax, setMcLoading, setMcResults]);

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

  return { buildItinerary, pickBestLeg };
}
