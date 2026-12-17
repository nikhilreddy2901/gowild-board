export interface Airport {
  code: string;
  city: string;
}

export const AIRPORTS: Record<string, string> = {
  BQN: "Aguadilla", ALB: "Albany", ABQ: "Albuquerque", ATL: "Atlanta", AUS: "Austin",
  BWI: "Baltimore", BOS: "Boston", BUF: "Buffalo", CUN: "Cancun", CHS: "Charleston",
  CLT: "Charlotte", MDW: "Chicago Midway", ORD: "Chicago O'Hare", CUU: "Chihuahua", CVG: "Cincinnati",
  CLE: "Cleveland", COS: "Colorado Springs", CMH: "Columbus", DFW: "Dallas/Fort Worth", DAL: "Dallas Love",
  DEN: "Denver", DSM: "Des Moines", DTW: "Detroit", ELP: "El Paso", FAR: "Fargo",
  FLL: "Fort Lauderdale", RSW: "Fort Myers", GRR: "Grand Rapids", GSO: "Greensboro", GSP: "Greenville-Spartanburg",
  GDL: "Guadalajara", GUA: "Guatemala City", BDL: "Hartford", IAH: "Houston", HOU: "Houston Hobby",
  IND: "Indianapolis", ISP: "Islip", JAX: "Jacksonville", MCI: "Kansas City", LAS: "Las Vegas",
  LIT: "Little Rock", LAX: "Los Angeles", MSN: "Madison", MEM: "Memphis", MIA: "Miami",
  MKE: "Milwaukee", MSP: "Minneapolis/St. Paul", MBJ: "Montego Bay", MYR: "Myrtle Beach", BNA: "Nashville",
  MSY: "New Orleans", JFK: "New York JFK", LGA: "New York LaGuardia", EWR: "Newark", ORF: "Norfolk",
  XNA: "NW Arkansas", OAK: "Oakland", OKC: "Oklahoma City", OMA: "Omaha", ONT: "Ontario/LA",
  SNA: "Orange County", MCO: "Orlando", PNS: "Pensacola", PHL: "Philadelphia", PHX: "Phoenix",
  PIT: "Pittsburgh", PSE: "Ponce", PDX: "Portland", PVD: "Providence", RDU: "Raleigh",
  RNO: "Reno", RIC: "Richmond", SMF: "Sacramento", SLC: "Salt Lake City", SAT: "San Antonio",
  SAN: "San Diego", SFO: "San Francisco", SJC: "San Jose", SJO: "San Jose", SJU: "San Juan",
  SDQ: "Santo Domingo", SRQ: "Sarasota", SAV: "Savannah", SEA: "Seattle", STL: "St. Louis",
  SYR: "Syracuse", TPA: "Tampa", TTN: "Trenton", TUS: "Tucson", TUL: "Tulsa",
  DCA: "Washington DCA", IAD: "Washington", PBI: "West Palm Beach", ICT: "Wichita", ZCL: "Zacatecas",
};

/** State / country for each airport (dropdown row format "City, ST"). */
export const AIRPORT_REGION: Record<string, string> = {
  BQN: "PR", ALB: "NY", ABQ: "NM", ATL: "GA", AUS: "TX",
  BWI: "MD", BOS: "MA", BUF: "NY", CUN: "MX", CHS: "SC",
  CLT: "NC", MDW: "IL", ORD: "IL", CUU: "MX", CVG: "OH",
  CLE: "OH", COS: "CO", CMH: "OH", DFW: "TX", DAL: "TX",
  DEN: "CO", DSM: "IA", DTW: "MI", ELP: "TX", FAR: "ND",
  FLL: "FL", RSW: "FL", GRR: "MI", GSO: "NC", GSP: "SC",
  GDL: "MX", GUA: "GT", BDL: "CT", IAH: "TX", HOU: "TX",
  IND: "IN", ISP: "NY", JAX: "FL", MCI: "MO", LAS: "NV",
  LIT: "AR", LAX: "CA", MSN: "WI", MEM: "TN", MIA: "FL",
  MKE: "WI", MSP: "MN", MBJ: "JM", MYR: "SC", BNA: "TN",
  MSY: "LA", JFK: "NY", LGA: "NY", EWR: "NJ", ORF: "VA",
  XNA: "AR", OAK: "CA", OKC: "OK", OMA: "NE", ONT: "CA",
  SNA: "CA", MCO: "FL", PNS: "FL", PHL: "PA", PHX: "AZ",
  PIT: "PA", PSE: "PR", PDX: "OR", PVD: "RI", RDU: "NC",
  RNO: "NV", RIC: "VA", SMF: "CA", SLC: "UT", SAT: "TX",
  SAN: "CA", SFO: "CA", SJC: "CA", SJO: "CR", SJU: "PR",
  SDQ: "DO", SRQ: "FL", SAV: "GA", SEA: "WA", STL: "MO",
  SYR: "NY", TPA: "FL", TTN: "NJ", TUS: "AZ", TUL: "OK",
  DCA: "DC", IAD: "DC", PBI: "FL", ICT: "KS", ZCL: "MX",
};

/** Airport coordinates [lat, lng] for the Map view pins. */
export const AIRPORT_COORDS: Record<string, [number, number]> = {
  BQN: [18.49, -67.13], ALB: [42.75, -73.80], ABQ: [35.04, -106.61], ATL: [33.64, -84.43],
  AUS: [30.19, -97.67], BWI: [39.18, -76.67], BOS: [42.36, -71.01], BUF: [42.94, -78.73],
  CUN: [21.04, -86.87], CHS: [32.90, -80.04], CLT: [35.21, -80.94], MDW: [41.79, -87.75],
  ORD: [41.97, -87.91], CUU: [28.70, -105.96], CVG: [39.05, -84.66], CLE: [41.41, -81.85],
  COS: [38.81, -104.70], CMH: [39.99, -82.89], DFW: [32.90, -97.04], DAL: [32.85, -96.85],
  DEN: [39.86, -104.67], DSM: [41.53, -93.66], DTW: [42.21, -83.35], ELP: [31.81, -106.38],
  FAR: [46.92, -96.82], FLL: [26.07, -80.15], RSW: [26.54, -81.76], GRR: [42.88, -85.52],
  GSO: [36.10, -79.94], GSP: [34.90, -82.22], GDL: [20.52, -103.31], GUA: [14.58, -90.53],
  BDL: [41.94, -72.68], IAH: [29.99, -95.34], HOU: [29.65, -95.28], IND: [39.72, -86.29],
  ISP: [40.80, -73.10], JAX: [30.49, -81.69], MCI: [39.30, -94.71], LAS: [36.08, -115.15],
  LIT: [34.73, -92.22], LAX: [33.94, -118.41], MSN: [43.14, -89.34], MEM: [35.04, -89.98],
  MIA: [25.79, -80.29], MKE: [42.95, -87.90], MSP: [44.88, -93.22], MBJ: [18.50, -77.91],
  MYR: [33.68, -78.93], BNA: [36.12, -86.67], MSY: [29.99, -90.26], JFK: [40.64, -73.78],
  LGA: [40.78, -73.87], EWR: [40.69, -74.17], ORF: [36.89, -76.20], XNA: [36.28, -94.31],
  OAK: [37.71, -122.22], OKC: [35.39, -97.60], OMA: [41.30, -95.89], ONT: [34.06, -117.60],
  SNA: [33.68, -117.87], MCO: [28.55, -81.31], PNS: [30.47, -87.19], PHL: [39.87, -75.24],
  PHX: [33.44, -112.07], PIT: [40.49, -80.23], PSE: [17.99, -66.56], PDX: [45.59, -122.60],
  PVD: [41.72, -71.43], RDU: [35.88, -78.79], RNO: [39.50, -119.77], RIC: [37.51, -77.33],
  SMF: [38.70, -121.59], SLC: [40.79, -111.98], SAT: [29.53, -98.47], SAN: [32.73, -117.19],
  SFO: [37.62, -122.38], SJC: [37.36, -121.93], SJO: [9.99, -84.20], SJU: [18.44, -66.00],
  SDQ: [18.43, -69.67], SRQ: [27.40, -82.55], SAV: [32.13, -81.20], SEA: [47.45, -122.31],
  STL: [38.75, -90.37], SYR: [43.11, -76.11], TPA: [27.98, -82.53], TTN: [40.28, -74.81],
  TUS: [32.12, -110.94], TUL: [36.20, -95.89], DCA: [38.85, -77.04], IAD: [38.95, -77.46],
  PBI: [26.68, -80.10], ICT: [37.65, -97.43], ZCL: [22.90, -102.69],
};

/** Curated dropdown order: alphabetical by city, with the spec's
 *  exceptions baked in (DFW before DAL, San Jose CA before CR,
 *  DCA before IAD). Helpers build the dropdown list from this. */
export const AIRPORT_DROPDOWN_ORDER: string[] = [
  "BQN", "ALB", "ABQ", "ATL", "AUS", "BWI", "BOS", "BUF", "CUN", "CHS", "CLT", "MDW", "ORD", "CUU", "CVG", "CLE", "COS", "CMH", "DFW", "DAL", "DEN", "DSM", "DTW", "ELP", "FAR", "FLL", "RSW", "GRR", "GSO", "GSP", "GDL", "GUA", "BDL", "IAH", "HOU", "IND", "ISP", "JAX", "MCI", "LAS", "LIT", "LAX", "MSN", "MEM", "MIA", "MKE", "MSP", "MBJ", "MYR", "BNA", "MSY", "JFK", "LGA", "EWR", "ORF", "XNA", "OAK", "OKC", "OMA", "ONT", "SNA", "MCO", "PNS", "PHL", "PHX", "PIT", "PSE", "PDX", "PVD", "RDU", "RNO", "RIC", "SMF", "SLC", "SAT", "SAN", "SFO", "SJC", "SJO", "SJU", "SDQ", "SRQ", "SAV", "SEA", "STL", "SYR", "TPA", "TTN", "TUS", "TUL", "DCA", "IAD", "PBI", "ICT", "ZCL"
];

export const ORIGINS: Airport[] = [
  { code: "DFW", city: "Dallas/Fort Worth" },
  { code: "ORD", city: "Chicago O'Hare" },
  { code: "MDW", city: "Chicago Midway" },
  { code: "DEN", city: "Denver" },
  { code: "ATL", city: "Atlanta" },
  { code: "LAS", city: "Las Vegas" },
  { code: "MCO", city: "Orlando" },
  { code: "PHX", city: "Phoenix" },
];

const CURATED_SCAN_DESTINATIONS: Record<string, string[]> = {
  DFW: ["ATL","AUS","BNA","BOS","BWI","CHS","CLE","CLT","CMH","CVG","DEN","DTW","ELP","FLL","HOU","IAH","IND","JAX","LAS","LAX","LGA","MCI","MCO","MDW","MIA","MKE","MSP","MSY","OKC","OMA","ORD","ORF","PBI","PDX","PHL","PHX","PIT","RDU","RSW","SAN","SAT","SEA","SFO","SLC","STL","TPA","TUS","DCA"],
  ORD: ["ATL","AUS","BOS","BWI","CLE","CLT","CMH","DAL","DCA","DEN","DFW","DTW","FLL","IAH","IND","LAS","LGA","MCI","MCO","MIA","MSP","BNA","PHL","PHX","PIT","RDU","RSW","SLC","STL","TPA","PBI"],
  MDW: ["ATL","AUS","BWI","CLT","DAL","DCA","DEN","DFW","DTW","FLL","IAH","LAS","LGA","MCO","MIA","BNA","PHX","RDU","RSW","SLC","STL","TPA","PBI","MCI"],
  DEN: ["ATL","AUS","BNA","BOS","BWI","CHS","CLE","CLT","CMH","COS","CVG","DAL","DCA","DFW","DSM","DTW","FLL","GRR","HOU","IAH","IND","JAX","LAS","LAX","LGA","MCI","MCO","MDW","MEM","MIA","MKE","MSP","MSY","MYR","OAK","OKC","OMA","ONT","ORD","ORF","PBI","PDX","PHL","PHX","PIT","RDU","RSW","SAN","SAT","SEA","SFO","SJC","SLC","SMF","SNA","STL","SYR","TPA","TUL","TUS","XNA"],
  ATL: ["BDL","BOS","BUF","BWI","CLE","CLT","CMH","DCA","DEN","DFW","DTW","FLL","HOU","IAH","IND","ISP","JAX","LAS","LGA","MCO","MDW","MIA","MSP","MSY","ORD","ORF","PBI","PHL","PHX","PVD","RDU","RSW","SAN","SAV","SJU","SLC","STL","SYR","TPA"],
  LAS: ["ATL","AUS","BNA","CLE","CLT","CMH","DAL","DEN","DFW","DTW","ELP","FLL","HOU","IAH","IND","LAX","MCI","MCO","MDW","MSP","MSY","OAK","OKC","OMA","ORD","PDX","PHL","PHX","PIT","RDU","RNO","SAN","SAT","SEA","SFO","SJC","SLC","SMF","SNA","STL","TPA","TUS"],
  MCO: ["ATL","AUS","BDL","BNA","BOS","BUF","BWI","CHS","CLE","CLT","CMH","CVG","DCA","DEN","DFW","DSM","DTW","GRR","HOU","IAH","IND","ISP","JAX","LAS","LGA","MCI","MDW","MEM","MSP","MSY","ORD","ORF","PBI","PHL","PHX","PIT","PVD","RDU","RIC","SAN","SAT","SJU","SLC","STL","SYR","TPA","BQN","TTN"],
  PHX: ["ATL","AUS","BNA","CLE","CLT","CMH","DAL","DEN","DFW","DTW","ELP","HOU","IAH","IND","LAS","LAX","MCI","MCO","MDW","MSP","OKC","OMA","ORD","PDX","RDU","SAN","SAT","SEA","SFO","SLC","STL","TPA","TUS"],
  // Metro-member origins (added with the LAA regroup so an Everywhere
  // board works from any metro airport, not just the hub origins).
  // Non-routes simply return no flights and are skipped by the scan.
  DAL: ["ATL","AUS","DEN","ELP","HOU","LAS","LAX","MCI","MDW","MSY","ORD","PHX","SAT","STL","TUS"],
  IAH: ["ATL","AUS","BNA","DEN","DFW","DTW","FLL","LAS","LAX","MCO","MDW","MIA","MSY","ORD","PHL","PHX","RDU","SAT","SLC","TPA"],
  HOU: ["ATL","DAL","DEN","DFW","LAS","MCO","MDW","MSY","ORD","PHX"],
  JFK: ["ATL","AUS","DEN","DFW","FLL","LAS","MCO","MDW","MIA","ORD","PHX","RDU","RSW","SAN","SLC","TPA"],
  LGA: ["ATL","BNA","BOS","BUF","CHS","CLE","CLT","CMH","CVG","DEN","DFW","DTW","FLL","GRR","IAH","IND","JAX","MCI","MCO","MDW","MIA","MKE","MSP","MSY","OMA","ORD","ORF","PBI","PHL","PIT","RDU","RIC","RSW","SAV","STL","SYR","TPA"],
  BWI: ["ATL","AUS","BNA","BOS","CHS","CLE","CLT","CMH","CVG","DEN","DFW","DTW","FLL","GRR","IAH","IND","JAX","LAS","MCO","MDW","MIA","MSP","MSY","ORD","ORF","PBI","PHL","PHX","PIT","RDU","RSW","SAN","SAT","SAV","SLC","STL","TPA"],
  LAX: ["ATL","AUS","BNA","CLE","CLT","CMH","CVG","DAL","DEN","DFW","DTW","ELP","FLL","HOU","IAH","IND","LAS","MCI","MCO","MDW","MSP","MSY","OAK","ORD","PDX","PHL","PHX","PIT","RDU","RNO","RSW","SAN","SAT","SEA","SFO","SJC","SLC","SMF","STL","TPA","TUS"],
  ONT: ["AUS","DAL","DEN","DFW","ELP","HOU","IAH","LAS","MCI","MDW","OAK","ORD","PDX","PHX","SAT","SEA","SFO","SJC","SLC","SMF"],
  SNA: ["AUS","DAL","DEN","DFW","ELP","LAS","MDW","OAK","ORD","PHX","RNO","SFO","SJC","SLC","SMF"],
  OAK: ["AUS","DAL","DEN","DFW","LAS","LAX","MDW","ONT","ORD","PHX","RNO","SAN","SEA","SLC","TUS"],
  SJC: ["AUS","DEN","DFW","LAS","LAX","MDW","ONT","ORD","PHX","SAN","SLC"],
  MIA: ["ATL","AUS","BDL","BNA","BOS","BUF","BWI","CLE","CLT","CMH","CVG","DCA","DEN","DFW","DTW","GRR","HOU","IAH","IND","JFK","LAS","LGA","MCO","MDW","MKE","MSP","MSY","ORD","ORF","PHL","PHX","PIT","PVD","RDU","RIC","SLC","STL","SYR","TTN","TPA"],
  FLL: ["ATL","AUS","BDL","BNA","BOS","BUF","BWI","CHS","CLE","CLT","CMH","CVG","DCA","DEN","DFW","DTW","GRR","HOU","IAH","IND","ISP","JFK","LAS","LGA","MCO","MDW","MEM","MKE","MSP","MSY","ORD","ORF","PBI","PHL","PHX","PIT","PVD","RDU","RIC","SLC","STL","SYR","TPA","TTN"],
};

/**
 * Full-coverage scan destinations: every known origin scans the full
 * catalogue. Each origin's curated list comes first (in its current
 * order), then every remaining catalogue airport in dropdown order.
 * Origins with no curated list scan the full catalogue in dropdown
 * order. The origin itself is never its own destination. Non-routes
 * return no flights and are skipped by the scan, as before.
 */
export const SCAN_DESTINATIONS: Record<string, string[]> = Object.fromEntries(
  AIRPORT_DROPDOWN_ORDER.map((origin) => {
    const curated = (CURATED_SCAN_DESTINATIONS[origin] ?? []).filter((c) => c !== origin);
    const seen = new Set(curated);
    const rest = AIRPORT_DROPDOWN_ORDER.filter((c) => c !== origin && !seen.has(c));
    return [origin, [...curated, ...rest]];
  }),
);

export function cityOf(code: string): string {
  return AIRPORTS[code] ?? code;
}

/** State / country for an airport code, or "" when unknown. */
export function regionOf(code: string): string {
  return AIRPORT_REGION[code] ?? "";
}

/** Metro record for a place code (resolves legacy aliases), or null. */
export function metroOf(code: string): Metro | null {
  return METROS[code] ?? METROS[LEGACY_METRO_ALIASES[code] ?? ""] ?? null;
}

/**
 * Metro areas — "all airports in a city" selections, like the reference
 * app offers (e.g. Chicago = ORD + MDW together). Groups are derived
 * ONLY from airports actually present in AIRPORTS above; every member
 * is a real listed airport. Pseudo-codes are 3 letters, never collide
 * with a listed airport code, and are client/API place codes: anywhere
 * a place is accepted, a metro code expands to its member airports and
 * results are merged with each flight/entry tagged by its ACTUAL
 * airport (ORD vs MDW matters).
 */
export interface Metro {
  code: string;
  name: string;
  members: string[];
  /** Optional display badge shown instead of `code` in chips/dropdown
   *  rows (e.g. Los Angeles Area displays "LAX" while its internal
   *  metro code stays LAA — LAX is also an airport code). */
  badge?: string;
}

export const METROS: Record<string, Metro> = {
  // Names + member order match FlyGoWild's published area groupings
  // (owner's in-app screenshots, Dec 16, 2026): "Bay Area — OAK, SFO,
  // SJC", "Chicago Area — MDW, ORD", "Los Angeles Area — LAX, ONT,
  // SNA" (SNA added to LA), "New York Area — JFK, LGA" (EWR stays out
  // of NYC until the owner says otherwise).
  CHI: { code: "CHI", name: "Chicago Area", members: ["MDW", "ORD"] },
  NYC: { code: "NYC", name: "New York Area", members: ["JFK", "LGA"] },
  DFX: { code: "DFX", name: "Dallas/Fort Worth", members: ["DFW", "DAL"] },
  HTX: { code: "HTX", name: "Houston Area", members: ["IAH", "HOU"] },
  WAS: { code: "WAS", name: "Washington DC Area", members: ["DCA", "BWI"] },
  BAY: { code: "BAY", name: "Bay Area", members: ["OAK", "SFO", "SJC"] },
  SFL: { code: "SFL", name: "South Florida", members: ["MIA", "FLL"] },
  LAA: { code: "LAA", name: "Los Angeles Area", members: ["LAX", "ONT", "SNA"], badge: "LAX" },
};

/** Pre-rename metro codes that may still sit in stored watches. */
const LEGACY_METRO_ALIASES: Record<string, string> = { QLA: "LAA" };

export const METRO_LIST: Metro[] = Object.values(METROS).sort((a, b) =>
  a.name.localeCompare(b.name),
);

/**
 * The dropdown Areas list: exactly FlyGoWild's six, in their order.
 * DFX/HTX stay in METROS (stored watches + expandPlace keep working)
 * but are NOT offered as dropdown Areas.
 */
export const AREA_LIST: Metro[] = ["BAY", "CHI", "LAA", "NYC", "SFL", "WAS"].map(
  (c) => METROS[c],
);

export function isMetro(code: string): boolean {
  return Object.hasOwn(METROS, code) || Object.hasOwn(LEGACY_METRO_ALIASES, code);
}

/** A place code (airport or metro) → the real airport codes it covers. */
export function expandPlace(code: string): string[] {
  const resolved = METROS[code] ?? METROS[LEGACY_METRO_ALIASES[code] ?? ""];
  return resolved?.members ?? [code];
}

/** True for a real airport code OR a metro code (place validation). */
export function isKnownPlace(code: string): boolean {
  return isKnownAirport(code) || isMetro(code);
}

/** True when the code is a real airport in our list (QA Bug 7: reject unknown codes with 400). */
export function isKnownAirport(code: string): boolean {
  return Object.hasOwn(AIRPORTS, code);
}
