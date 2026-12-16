/**
 * Frontier GoWild PEAK days — dates when GoWild fares carry a
 * per-segment peak-day charge ($59–$229). Peak days are NOT blackout
 * dates: GoWild fares stay searchable/bookable, with the charge added.
 *
 * Source: Frontier's OFFICIAL published list, transcribed verbatim from
 * the "What are the peak-day dates?" section of the GoWild Pass page —
 * https://www.flyfrontier.com/deals/gowild-pass (read Dec 16, 2026).
 * The pass page is the governing list; Frontier's separate terms page
 * differs on one block (Mar 19–21, 2027 on the pass page vs Mar 20–21
 * in the terms) — the pass page wins here, matching FlyGoWild's call.
 *
 * December 2026 cross-check against the owner's in-app screenshot of
 * FlyGoWild's date picker (Dec 16, 2026): official Dec 19–24 + 26–31
 * peak, Dec 18 and Dec 25 NOT peak, Jan 1–3, 2027 peak — the screenshot
 * agrees exactly (19–24 and 26–Jan 2 tiled peak; 18 and 25 plain).
 */
const PEAK_RANGES: [string, string][] = [
  // 2026 — November: 24–25, 28–30 · December: 19–24, 26–31
  ["2026-11-24", "2026-11-25"],
  ["2026-11-28", "2026-11-30"],
  ["2026-12-19", "2026-12-24"],
  ["2026-12-26", "2026-12-31"],
  // 2027 — January: 1–3, 14–15, 18 · February: 11–12, 15
  ["2027-01-01", "2027-01-03"],
  ["2027-01-14", "2027-01-15"],
  ["2027-01-18", "2027-01-18"],
  ["2027-02-11", "2027-02-12"],
  ["2027-02-15", "2027-02-15"],
  // 2027 — March: 12–14, 19–21, 26–29 · April: 2–4 · May: 27–28, 31
  ["2027-03-12", "2027-03-14"],
  ["2027-03-19", "2027-03-21"],
  ["2027-03-26", "2027-03-29"],
  ["2027-04-02", "2027-04-04"],
  ["2027-05-27", "2027-05-28"],
  ["2027-05-31", "2027-05-31"],
  // 2027 — July: 1–5 · September: 2–3, 6 · October: 7–8, 11
  ["2027-07-01", "2027-07-05"],
  ["2027-09-02", "2027-09-03"],
  ["2027-09-06", "2027-09-06"],
  ["2027-10-07", "2027-10-08"],
  ["2027-10-11", "2027-10-11"],
  // 2027 — November: 23–24, 27–29 · December: 18–24, 26–31
  ["2027-11-23", "2027-11-24"],
  ["2027-11-27", "2027-11-29"],
  ["2027-12-18", "2027-12-24"],
  ["2027-12-26", "2027-12-31"],
  // 2028 — January: 1–3, 13–14, 17 · February: 17–18, 21
  ["2028-01-01", "2028-01-03"],
  ["2028-01-13", "2028-01-14"],
  ["2028-01-17", "2028-01-17"],
  ["2028-02-17", "2028-02-18"],
  ["2028-02-21", "2028-02-21"],
  // 2028 — March: 10–12, 17–19, 24–26, 31 · April: 1–2, 14–17
  ["2028-03-10", "2028-03-12"],
  ["2028-03-17", "2028-03-19"],
  ["2028-03-24", "2028-03-26"],
  ["2028-03-31", "2028-04-02"],
  ["2028-04-14", "2028-04-17"],
  // 2028 — May: 25–26, 29 · June: 29–30 · July: 1–5, 8–9
  ["2028-05-25", "2028-05-26"],
  ["2028-05-29", "2028-05-29"],
  ["2028-06-29", "2028-06-30"],
  ["2028-07-01", "2028-07-05"],
  ["2028-07-08", "2028-07-09"],
  // 2028 — August: 31 · September: 1, 4 · October: 5–6, 9
  ["2028-08-31", "2028-09-01"],
  ["2028-09-04", "2028-09-04"],
  ["2028-10-05", "2028-10-06"],
  ["2028-10-09", "2028-10-09"],
  // 2028 — November: 21–22, 25–27 · December: 20–24, 26–31
  ["2028-11-21", "2028-11-22"],
  ["2028-11-25", "2028-11-27"],
  ["2028-12-20", "2028-12-24"],
  ["2028-12-26", "2028-12-31"],
];

/** True when the date (YYYY-MM-DD) is an official Frontier GoWild peak day. */
export function isPeakDay(dateStr: string): boolean {
  return PEAK_RANGES.some(([a, b]) => dateStr >= a && dateStr <= b);
}
