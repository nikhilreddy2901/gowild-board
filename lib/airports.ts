export interface Airport {
  code: string;
  city: string;
}

export const AIRPORTS: Record<string, string> = {
  ABQ: "Albuquerque", ATL: "Atlanta", AUS: "Austin", BDL: "Hartford", BNA: "Nashville",
  BOS: "Boston", BUF: "Buffalo", BWI: "Baltimore", CHS: "Charleston", CLE: "Cleveland",
  CLT: "Charlotte", CMH: "Columbus", COS: "Colorado Springs", CVG: "Cincinnati",
  DAL: "Dallas Love", DCA: "Washington DC", DEN: "Denver", DFW: "Dallas/Fort Worth",
  DSM: "Des Moines", DTW: "Detroit", ELP: "El Paso", FLL: "Fort Lauderdale",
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
  SJC: "San Jose", SLC: "Salt Lake City", SMF: "Sacramento", SNA: "Orange County",
  STL: "St. Louis", SYR: "Syracuse", TPA: "Tampa", TUL: "Tulsa", TUS: "Tucson",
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
  ATL: ["BDL","BOS","BUF","BWI","CLE","CLT","CMH","DCA","DEN","DFW","DTW","FLL","HOU","IAH","IND","ISP","JAX","LAS","LGA","MCO","MDW","MIA","MSP","MSY","ORD","ORF","PBI","PHL","PHX","PVD","RDU","RSW","SAN","SAV","SLC","STL","SYR","TPA"],
  LAS: ["ATL","AUS","BNA","CLE","CLT","CMH","DAL","DEN","DFW","DTW","ELP","FLL","HOU","IAH","IND","LAX","MCI","MCO","MDW","MSP","MSY","OAK","OKC","OMA","ORD","PDX","PHL","PHX","PIT","RDU","RNO" as string,"SAN","SAT","SEA","SFO","SJC","SLC","SMF","SNA","STL","TPA","TUS"].filter((c) => c.length === 3),
  MCO: ["ATL","AUS","BDL","BNA","BOS","BUF","BWI","CHS","CLE","CLT","CMH","CVG","DCA","DEN","DFW","DSM","DTW","GRR","HOU","IAH","IND","ISP","JAX","LAS","LGA","MCI","MDW","MEM","MSP","MSY","ORD","ORF","PBI","PHL","PHX","PIT","PVD","RDU","RIC" as string,"SAN","SAT","SLC","STL","SYR","TPA"].filter((c) => c.length === 3),
  PHX: ["ATL","AUS","BNA","CLE","CLT","CMH","DAL","DEN","DFW","DTW","ELP","HOU","IAH","IND","LAS","LAX","MCI","MCO","MDW","MSP","OKC","OMA","ORD","PDX","RDU","SAN","SAT","SEA","SFO","SLC","STL","TPA","TUS"],
};

export function cityOf(code: string): string {
  return AIRPORTS[code] ?? code;
}

/** True when the code is a real airport in our list (QA Bug 7: reject unknown codes with 400). */
export function isKnownAirport(code: string): boolean {
  return Object.hasOwn(AIRPORTS, code);
}
