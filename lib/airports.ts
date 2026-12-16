export interface Airport {
  code: string;
  city: string;
}

export const AIRPORTS: Record<string, string> = {
  ABQ: "Albuquerque", ATL: "Atlanta", AUS: "Austin", BDL: "Hartford", BNA: "Nashville",
  BOS: "Boston", BQN: "Aguadilla", BUF: "Buffalo", BWI: "Baltimore", CHS: "Charleston", CLE: "Cleveland",
  CLT: "Charlotte", CMH: "Columbus", COS: "Colorado Springs", CVG: "Cincinnati",
  DAL: "Dallas Love", DCA: "Washington DC", DEN: "Denver", DFW: "Dallas/Fort Worth",
  DSM: "Des Moines", DTW: "Detroit", ELP: "El Paso", EWR: "Newark", FLL: "Fort Lauderdale",
  GRR: "Grand Rapids", HOU: "Houston Hobby", IAH: "Houston", ICT: "Wichita",
  IND: "Indianapolis", ISP: "Long Island", JAX: "Jacksonville", JFK: "New York JFK",
  LAS: "Las Vegas", LAX: "Los Angeles", LGA: "New York LGA", LIT: "Little Rock",
  MCI: "Kansas City", MCO: "Orlando", MDW: "Chicago Midway", MEM: "Memphis",
  MIA: "Miami", MKE: "Milwaukee", MSP: "Minneapolis", MSY: "New Orleans",
  MYR: "Myrtle Beach", OAK: "Oakland", OKC: "Oklahoma City", OMA: "Omaha",
  ONT: "Ontario CA", ORD: "Chicago O'Hare", ORF: "Norfolk", PBI: "West Palm Beach",
  PDX: "Portland", PHL: "Philadelphia", PHX: "Phoenix", PIT: "Pittsburgh",
  PVD: "Providence", RDU: "Raleigh/Durham", RIC: "Richmond", RNO: "Reno",
  RSW: "Fort Myers", SAN: "San Diego",
  SAT: "San Antonio", SAV: "Savannah", SEA: "Seattle", SFO: "San Francisco",
  SJC: "San Jose", SJU: "San Juan", SLC: "Salt Lake City", SMF: "Sacramento", SNA: "Orange County",
  STL: "St. Louis", SYR: "Syracuse", TPA: "Tampa", TTN: "Trenton", TUL: "Tulsa", TUS: "Tucson",
  XNA: "NW Arkansas",
};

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

/**
 * Curated Frontier destination sets per origin for the board scan.
 * Routes that don't exist simply return no flights and are skipped.
 */
export const SCAN_DESTINATIONS: Record<string, string[]> = {
  DFW: ["ATL","AUS","BNA","BOS","BWI","CHS","CLE","CLT","CMH","CVG","DEN","DTW","ELP","FLL","HOU","IAH","IND","JAX","LAS","LAX","LGA","MCI","MCO","MDW","MIA","MKE","MSP","MSY","OKC","OMA","ORD","ORF","PBI","PDX","PHL","PHX","PIT","RDU","RSW","SAN","SAT","SEA","SFO","SLC","STL","TPA","TUS","DCA"],
  ORD: ["ATL","AUS","BOS","BWI","CLE","CLT","CMH","DAL","DCA","DEN","DFW","DTW","FLL","IAH","IND","LAS","LGA","MCI","MCO","MIA","MSP","BNA","PHL","PHX","PIT","RDU","RSW","SLC","STL","TPA","PBI"],
  MDW: ["ATL","AUS","BWI","CLT","DAL","DCA","DEN","DFW","DTW","FLL","IAH","LAS","LGA","MCO","MIA","BNA","PHX","RDU","RSW","SLC","STL","TPA","PBI","MCI"],
  DEN: ["ATL","AUS","BNA","BOS","BWI","CHS","CLE","CLT","CMH","COS","CVG","DAL","DCA","DFW","DSM","DTW","FLL","GRR","HOU","IAH","IND","JAX","LAS","LAX","LGA","MCI","MCO","MDW","MEM","MIA","MKE","MSP","MSY","MYR","OAK","OKC","OMA","ONT","ORD","ORF","PBI","PDX","PHL","PHX","PIT","RDU","RSW","SAN","SAT","SEA","SFO","SJC","SLC","SMF","SNA","STL","SYR","TPA","TUL","TUS","XNA"],
  ATL: ["BDL","BOS","BUF","BWI","CLE","CLT","CMH","DCA","DEN","DFW","DTW","FLL","HOU","IAH","IND","ISP","JAX","LAS","LGA","MCO","MDW","MIA","MSP","MSY","ORD","ORF","PBI","PHL","PHX","PVD","RDU","RSW","SAN","SAV","SJU","SLC","STL","SYR","TPA"],
  LAS: ["ATL","AUS","BNA","CLE","CLT","CMH","DAL","DEN","DFW","DTW","ELP","FLL","HOU","IAH","IND","LAX","MCI","MCO","MDW","MSP","MSY","OAK","OKC","OMA","ORD","PDX","PHL","PHX","PIT","RDU","RNO" as string,"SAN","SAT","SEA","SFO","SJC","SLC","SMF","SNA","STL","TPA","TUS"].filter((c) => c.length === 3),
  MCO: ["ATL","AUS","BDL","BNA","BOS","BUF","BWI","CHS","CLE","CLT","CMH","CVG","DCA","DEN","DFW","DSM","DTW","GRR","HOU","IAH","IND","ISP","JAX","LAS","LGA","MCI","MDW","MEM","MSP","MSY","ORD","ORF","PBI","PHL","PHX","PIT","PVD","RDU","RIC" as string,"SAN","SAT","SJU","SLC","STL","SYR","TPA","BQN","TTN"].filter((c) => c.length === 3),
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

export function cityOf(code: string): string {
  return AIRPORTS[code] ?? code;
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
  WAS: { code: "WAS", name: "Washington/Baltimore", members: ["DCA", "BWI"] },
  BAY: { code: "BAY", name: "Bay Area", members: ["OAK", "SFO", "SJC"] },
  SFL: { code: "SFL", name: "South Florida", members: ["MIA", "FLL"] },
  LAA: { code: "LAA", name: "Los Angeles Area", members: ["LAX", "ONT", "SNA"] },
};

/** Pre-rename metro codes that may still sit in stored watches. */
const LEGACY_METRO_ALIASES: Record<string, string> = { QLA: "LAA" };

export const METRO_LIST: Metro[] = Object.values(METROS).sort((a, b) =>
  a.name.localeCompare(b.name),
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
