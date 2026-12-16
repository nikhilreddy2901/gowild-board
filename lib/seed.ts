import type { FlightFare, RouteResult } from "./frontier";

/**
 * FALLBACK SEED DATA — used only when Frontier's public booking pages cannot
 * be reached from the server (e.g. DataDome bot-wall on datacenter IPs).
 * These are REAL data points verified on flyfrontier.com on Wed 2026-12-16
 * (~7:35 AM CT) for Friday 2026-12-18. They are NOT live and the API/UI label
 * them as seed data with the verification timestamp.
 */
export const SEED_VERIFIED_AT = "Wed Dec 16, 2026, ~7:35 AM CT";

const SEED: Record<string, FlightFare[]> = {
  "MDW-DFW-2026-12-18": [
    {
      flightNumbers: "F9 2999",
      departISO: "2026-12-18T06:01:00",
      arriveISO: "2026-12-18T08:46:00",
      departTime: "6:01 AM",
      arriveTime: "8:46 AM",
      stops: 0,
      stopsText: "Nonstop",
      duration: "2 hrs 45 min",
      goWild: 58.98,
      goWildSeats: "2 Seats Left!",
      cash: 160.98,
      cashSeats: null,
      discountDen: 159.98,
      discountDenSeats: null,
      nextDayArrival: false,
      segments: [
        {
          from: "MDW",
          to: "DFW",
          flightNumber: "F9 2999",
          departTime: "6:01 AM",
          arriveTime: "8:46 AM",
          departISO: "2026-12-18T06:01:00",
          arriveISO: "2026-12-18T08:46:00",
          duration: "2h 45m",
        },
      ],
    },
  ],
  "ORD-DFW-2026-12-18": [
    {
      flightNumbers: "F9 3241",
      departISO: "2026-12-18T15:57:00",
      arriveISO: "2026-12-18T18:52:00",
      departTime: "3:57 PM",
      arriveTime: "6:52 PM",
      stops: 0,
      stopsText: "Nonstop",
      duration: "2 hrs 55 min",
      goWild: null,
      goWildSeats: null,
      cash: 178.98,
      cashSeats: null,
      discountDen: 177.98,
      discountDenSeats: null,
      nextDayArrival: false,
      segments: [
        {
          from: "ORD",
          to: "DFW",
          flightNumber: "F9 3241",
          departTime: "3:57 PM",
          arriveTime: "6:52 PM",
          departISO: "2026-12-18T15:57:00",
          arriveISO: "2026-12-18T18:52:00",
          duration: "2h 55m",
        },
      ],
    },
  ],
};

export function seedRoute(origin: string, destination: string, date: string): RouteResult {
  const flights = SEED[`${origin}-${destination}-${date}`] ?? [];
  return { origin, destination, date, flights, live: false, fetchedAt: 0, stale: false, adt: 1 };
}

export function seedHasRoute(origin: string, destination: string, date: string): boolean {
  return `${origin}-${destination}-${date}` in SEED;
}
