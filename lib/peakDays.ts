/**
 * Frontier GoWild PEAK days — dates when GoWild fares carry a
 * per-segment surcharge (FlyGoWild's peak-day widget shows $59–$199).
 *
 * Source honesty: 2026-12-19..2026-12-22 are VERIFIED peak by
 * FlyGoWild's own public peak-day widget (observed Dec 16, 2026:
 * Dec 16/17/18 = "Open", Dec 19–22 = "Peak day"). The remaining ranges
 * are Frontier's recurring holiday peak windows (Christmas/New Year,
 * MLK, Presidents, Memorial Day, July 4th, Labor Day, Thanksgiving)
 * following the same published pattern — NOT per-date verified. The
 * calendar marks these as peak so a high GoWild price on those days
 * reads correctly; if Frontier publishes an official list, replace
 * this table with it.
 */
const PEAK_RANGES: [string, string][] = [
  ["2026-11-25", "2026-11-29"], // Thanksgiving 2026
  ["2026-12-19", "2027-01-04"], // Christmas / New Year (Dec 19–22 verified)
  ["2027-01-15", "2027-01-18"], // MLK weekend
  ["2027-02-12", "2027-02-15"], // Presidents weekend
  ["2027-05-28", "2027-05-31"], // Memorial Day weekend
  ["2027-07-01", "2027-07-05"], // July 4th
  ["2027-09-03", "2027-09-06"], // Labor Day weekend
  ["2027-11-24", "2027-11-29"], // Thanksgiving 2027
  ["2027-12-18", "2028-01-03"], // Christmas / New Year
];

/** True when the date (YYYY-MM-DD) falls in a GoWild peak window. */
export function isPeakDay(dateStr: string): boolean {
  return PEAK_RANGES.some(([a, b]) => dateStr >= a && dateStr <= b);
}
