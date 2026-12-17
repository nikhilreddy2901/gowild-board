# M2 prep — full airport catalogue (coordinator-compiled, Dec 16, 2026)

Target shape for `lib/airports.ts`: every airport gets city (their label),
region (state / country, their row format "City, ST"), and coordinates.
Sources: the live spec's dropdown list (their labels win where given) +
our existing stations (kept as a superset — all are real Frontier
stations) + PNS/MSY/GSP/SRQ seen in their results. ~100 entries.

Format below: CODE | City | Region | lat, lng

BQN | Aguadilla | PR | 18.49, -67.13
ALB | Albany | NY | 42.75, -73.80
ABQ | Albuquerque | NM | 35.04, -106.61
ATL | Atlanta | GA | 33.64, -84.43
AUS | Austin | TX | 30.19, -97.67
BWI | Baltimore | MD | 39.18, -76.67
BOS | Boston | MA | 42.36, -71.01
BUF | Buffalo | NY | 42.94, -78.73
CUN | Cancun | MX | 21.04, -86.87
CHS | Charleston | SC | 32.90, -80.04
CLT | Charlotte | NC | 35.21, -80.94
MDW | Chicago Midway | IL | 41.79, -87.75
ORD | Chicago O'Hare | IL | 41.97, -87.91
CUU | Chihuahua | MX | 28.70, -105.96
CVG | Cincinnati | OH | 39.05, -84.66
CLE | Cleveland | OH | 41.41, -81.85
CMH | Columbus | OH | 39.99, -82.89
COS | Colorado Springs | CO | 38.81, -104.70
DFW | Dallas/Fort Worth | TX | 32.90, -97.04
DAL | Dallas Love | TX | 32.85, -96.85
DEN | Denver | CO | 39.86, -104.67
DSM | Des Moines | IA | 41.53, -93.66
DTW | Detroit | MI | 42.21, -83.35
ELP | El Paso | TX | 31.81, -106.38
FAR | Fargo | ND | 46.92, -96.82
FLL | Fort Lauderdale | FL | 26.07, -80.15
RSW | Fort Myers | FL | 26.54, -81.76
GRR | Grand Rapids | MI | 42.88, -85.52
GSO | Greensboro | NC | 36.10, -79.94
GSP | Greenville-Spartanburg | SC | 34.90, -82.22
GDL | Guadalajara | MX | 20.52, -103.31
GUA | Guatemala City | GT | 14.58, -90.53
BDL | Hartford | CT | 41.94, -72.68
HOU | Houston Hobby | TX | 29.65, -95.28
IAH | Houston | TX | 29.99, -95.34
IND | Indianapolis | IN | 39.72, -86.29
ISP | Islip | NY | 40.80, -73.10
JAX | Jacksonville | FL | 30.49, -81.69
MCI | Kansas City | MO | 39.30, -94.71
LAS | Las Vegas | NV | 36.08, -115.15
LIT | Little Rock | AR | 34.73, -92.22
LAX | Los Angeles | CA | 33.94, -118.41
MSN | Madison | WI | 43.14, -89.34
MEM | Memphis | TN | 35.04, -89.98
MIA | Miami | FL | 25.79, -80.29
MSP | Minneapolis/St. Paul | MN | 44.88, -93.22
MKE | Milwaukee | WI | 42.95, -87.90
MBJ | Montego Bay | JM | 18.50, -77.91
MYR | Myrtle Beach | SC | 33.68, -78.93
BNA | Nashville | TN | 36.12, -86.67
MSY | New Orleans | LA | 29.99, -90.26
JFK | New York JFK | NY | 40.64, -73.78
LGA | New York LaGuardia | NY | 40.78, -73.87
EWR | Newark | NJ | 40.69, -74.17
ORF | Norfolk | VA | 36.89, -76.20
OAK | Oakland | CA | 37.71, -122.22
OKC | Oklahoma City | OK | 35.39, -97.60
OMA | Omaha | NE | 41.30, -95.89
ONT | Ontario/LA | CA | 34.06, -117.60
SNA | Orange County | CA | 33.68, -117.87
MCO | Orlando | FL | 28.55, -81.31
PBI | West Palm Beach | FL | 26.68, -80.10
PHL | Philadelphia | PA | 39.87, -75.24
PHX | Phoenix | AZ | 33.44, -112.07
PIT | Pittsburgh | PA | 40.49, -80.23
PSE | Ponce | PR | 17.99, -66.56
PDX | Portland | OR | 45.59, -122.60
PVD | Providence | RI | 41.72, -71.43
RDU | Raleigh | NC | 35.88, -78.79
RNO | Reno | NV | 39.50, -119.77
RIC | Richmond | VA | 37.51, -77.33
SMF | Sacramento | CA | 38.70, -121.59
SLC | Salt Lake City | UT | 40.79, -111.98
SAT | San Antonio | TX | 29.53, -98.47
SAN | San Diego | CA | 32.73, -117.19
SFO | San Francisco | CA | 37.62, -122.38
SJC | San Jose | CA | 37.36, -121.93
SJO | San Jose | CR | 9.99, -84.20
SJU | San Juan | PR | 18.44, -66.00
SDQ | Santo Domingo | DO | 18.43, -69.67
SRQ | Sarasota | FL | 27.40, -82.55
SAV | Savannah | GA | 32.13, -81.20
SEA | Seattle | WA | 47.45, -122.31
STL | St. Louis | MO | 38.75, -90.37
SYR | Syracuse | NY | 43.11, -76.11
TPA | Tampa | FL | 27.98, -82.53
TTN | Trenton | NJ | 40.28, -74.81
TUL | Tulsa | OK | 36.20, -95.89
TUS | Tucson | AZ | 32.12, -110.94
DCA | Washington DCA | DC | 38.85, -77.04
IAD | Washington | DC | 38.95, -77.46
ICT | Wichita | KS | 37.65, -97.43
XNA | NW Arkansas | AR | 36.28, -94.31
PNS | Pensacola | FL | 30.47, -87.19
ZCL | Zacatecas | MX | 22.90, -102.69

Dropdown sort: alphabetical by CITY (their order), e.g. Aguadilla,
Albany, Albuquerque, Atlanta, Austin, Baltimore, Boston, Buffalo,
Cancun, Charleston, Charlotte, Chicago Midway, Chicago O'Hare,
Chihuahua, Cincinnati, Cleveland, Colorado Springs, Columbus, Dallas
Love, Dallas/Fort Worth, Denver, Des Moines, Detroit, El Paso, Fargo,
Fort Lauderdale, Fort Myers, Grand Rapids, Greensboro,
Greenville-Spartanburg, Guadalajara, Guatemala City, Hartford, Houston,
Houston Hobby, Indianapolis, Islip, Jacksonville, Kansas City,
Las Vegas, Little Rock, Los Angeles, Madison, Memphis, Miami, Milwaukee,
Minneapolis/St. Paul, Montego Bay, Myrtle Beach, Nashville, New Orleans,
New York JFK, New York LaGuardia, Newark, Norfolk, NW Arkansas, Oakland,
Oklahoma City, Omaha, Ontario/LA, Orange County, Orlando, Pensacola,
Philadelphia, Phoenix, Pittsburgh, Ponce, Portland, Providence,
Raleigh, Reno, Richmond, Sacramento, Salt Lake City, San Antonio,
San Diego, San Francisco, San Jose (CA), San Jose (CR), San Juan,
Santo Domingo, Sarasota, Savannah, Seattle, St. Louis, Syracuse,
Tampa, Trenton, Tucson, Tulsa, Washington, Washington DCA,
West Palm Beach, Wichita, Zacatecas.
(Note: Dallas/Fort Worth sorts after Dallas Love by city string; their
list shows "Dallas/Fort Worth" before "Dallas Love" — follow the spec's
listed order for the Dallas pair: DFW then DAL. San Jose CA before
San Jose CR per spec order. Washington (IAD) — spec lists "Washington
DCA" (DCA) before "Washington, DC" (IAD); keep DCA then IAD.)

Areas (dropdown order, theirs): Bay Area BAY (OAK, SFO, SJC) ·
Chicago Area CHI (MDW, ORD) · Los Angeles Area badge "LAX" (LAX, ONT,
SNA — internal metro code stays LAA; the BADGE displays LAX) ·
New York Area NYC (JFK, LGA) · South Florida SFL (MIA, FLL) ·
Washington DC Area WAS (DCA, BWI). DFX/HTX stay in METROS for stored
watches/API expansion but leave the dropdown Areas list.
Everywhere row subtext: "Every Frontier route".
