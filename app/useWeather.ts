"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Weather chips data (M7): after the board renders, fetch hi/lo for
 * the visible destination codes + hunt date from /api/weather — ONE
 * request per (date + code-set), never per card, never blocking or
 * delaying fare rendering. Results land in state when they land;
 * any failure simply leaves the board exactly as it was (no chips).
 *
 * Dedup: a module-level cache keyed `${date}|${codes}` survives
 * re-renders/remounts, and an in-flight set prevents duplicate
 * concurrent requests for the same key. A group is fetched at most
 * once per session unless it previously failed (failures are not
 * cached, but the attempted-set below still stops refetch loops
 * within a mount — a new board/date is a new key).
 */

export interface WeatherDay {
  hi: number | null;
  lo: number | null;
}

/** `${date}|${code}` → that destination's weather for that date. */
export type WeatherMap = Record<string, WeatherDay>;

const sessionCache = new Map<string, WeatherMap>();
const inFlight = new Set<string>();

export function useWeather(
  groups: { date: string; codes: string[] }[],
  enabled: boolean,
): WeatherMap {
  const [fetched, setFetched] = useState<WeatherMap>({});
  const attemptedRef = useRef<Set<string>>(new Set());

  // Stable key for the whole request set: one entry per date group.
  const groupsKey = groups
    .map((g) => `${g.date}|${[...new Set(g.codes)].sort().join(",")}`)
    .filter((k) => !k.endsWith("|"))
    .sort()
    .join(";");

  // Session-cached groups are read synchronously (no effect needed).
  const cached = useMemo(() => {
    const map: WeatherMap = {};
    if (!enabled || !groupsKey) return map;
    for (const key of groupsKey.split(";")) {
      const hit = sessionCache.get(key);
      if (hit) Object.assign(map, hit);
    }
    return map;
  }, [groupsKey, enabled]);

  useEffect(() => {
    if (!enabled || !groupsKey) return;
    let cancelled = false;
    for (const key of groupsKey.split(";")) {
      if (sessionCache.has(key)) continue;
      if (inFlight.has(key) || attemptedRef.current.has(key)) continue;
      attemptedRef.current.add(key);
      inFlight.add(key);
      const [date, codesCsv] = key.split("|");
      void (async () => {
        try {
          const r = await fetch(
            `/api/weather?codes=${encodeURIComponent(codesCsv)}&date=${encodeURIComponent(date)}`,
          );
          if (!r.ok) return;
          const j = (await r.json()) as {
            source?: string;
            days?: Record<string, WeatherDay>;
          };
          if (!j.days) return;
          const map: WeatherMap = {};
          for (const [code, day] of Object.entries(j.days)) {
            if (day && (day.hi != null || day.lo != null)) {
              map[`${date}|${code}`] = day;
            }
          }
          // Only cache real answers; an error payload leaves no
          // chips and may be retried by a later mount/date change.
          if (j.source === "open-meteo") sessionCache.set(key, map);
          if (!cancelled) setFetched((w) => ({ ...w, ...map }));
        } catch {
          // Weather is decoration — failure leaves the board as-is.
        } finally {
          inFlight.delete(key);
        }
      })();
    }
    return () => {
      cancelled = true;
    };
  }, [groupsKey, enabled]);

  return useMemo(() => ({ ...cached, ...fetched }), [cached, fetched]);
}
