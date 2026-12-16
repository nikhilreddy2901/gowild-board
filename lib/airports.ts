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
};

export function cityOf(code: string): string {
  return AIRPORTS[code] ?? code;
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
  CHI: { code: "CHI", name: "Chicago", members: ["ORD", "MDW"] },
  NYC: { code: "NYC", name: "New York", members: ["JFK", "LGA"] },
  DFX: { code: "DFX", name: "Dallas/Fort Worth", members: ["DFW", "DAL"] },
  HTX: { code: "HTX", name: "Houston", members: ["IAH", "HOU"] },
  WAS: { code: "WAS", name: "Washington/Baltimore", members: ["DCA", "BWI"] },
  BAY: { code: "BAY", name: "San Francisco Bay Area", members: ["SFO", "SJC", "OAK"] },
  SFL: { code: "SFL", name: "South Florida", members: ["MIA", "FLL"] },
  QLA: { code: "QLA", name: "Los Angeles", members: ["LAX", "ONT"] },
};

export const METRO_LIST: Metro[] = Object.values(METROS).sort((a, b) =>
  a.name.localeCompare(b.name),
);

export function isMetro(code: string): boolean {
  return Object.hasOwn(METROS, code);
}

/** A place code (airport or metro) → the real airport codes it covers. */
export function expandPlace(code: string): string[] {
  return METROS[code]?.members ?? [code];
}

/** True for a real airport code OR a metro code (place validation). */
export function isKnownPlace(code: string): boolean {
  return isKnownAirport(code) || isMetro(code);
}

/** True when the code is a real airport in our list (QA Bug 7: reject unknown codes with 400). */
export function isKnownAirport(code: string): boolean {
  return Object.hasOwn(AIRPORTS, code);
}
