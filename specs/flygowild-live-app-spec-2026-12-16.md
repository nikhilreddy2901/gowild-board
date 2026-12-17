# FlyGoWild — Live Signed-In App Spec (Dec 16, 2026)

Source: a full walk of the real, signed-in FlyGoWild app at flygowild.com/search,
performed in a live browser session on Wed Dec 16, 2026, 7:24–7:29 PM CST.
Account signed in as gamingrepublic98@protonmail.com. One real hunt was run
(CHI → Everywhere, Thu Dec 17, 2026, 1 passenger), consuming 1 of 8 free daily
hunts. No account settings were changed, no alert/trap was created, no Scouty
query was sent, nothing was booked, and the session was not logged out.

> **Honesty caveat (preserved from the original report):** Screenshot viewport
> was 540 × 1097 px. The browser tooling did not expose computed CSS
> font-size/weight/hex/padding values, so all measurements below are
> screenshot-pixel estimates and colour names as rendered. Do not treat any hex
> not explicitly quoted as verified — no computed-style hex was exposed on any
> page.

---

## 0. Global / chrome

- Page background: near-black (#0a0a0a-ish), cards very dark charcoal
  (#141414-ish) with thin dark-grey borders and ~12–16 px corner radius.
  Primary accent: vivid orange (Hunt / active tabs / Book buttons / selected
  pills). Secondary accent: yellow-gold for Scout/upgrade text. Success green
  for GoWild prices and weather. Text: white headings, medium-grey secondary
  text, small caps grey labels.
- Top header (all app pages, ~70 px tall in screenshot, black): left logo
  "FLY/GOWILD" — "LY" superscript on FLY, "/" orange, "GOWILD" white, bold;
  right side: "Get the app" outlined pill button (with install icon), gift
  icon button, hamburger "Open navigation menu" (3 horizontal lines). On
  /search the header also shows a small orange-square "F" logo button at
  top-left in the first load.
- Footer line on results pages: "FlyGoWild · Frontier GoWild Pass Seat Finder
  & Fare Alerts" (small grey, centred).
- No bottom tab bar — navigation is only the hamburger menu (top-right) plus
  in-page mode tabs.

## Onboarding (seen on first signed-in load, before The Hunt)

1. "Make it yours" — "Step 1 of 3 — Pick a theme that feels like you." Preset
   grid (2 columns): "FGW" (black bg, orange F, selected/pressed), "FGW Light"
   (cream bg, orange F), "Evergreen" (white bg, green F), "Redeye" (black bg,
   blue/purple F), "Golden Hour" (cream bg, gold F), "Custom"
   (rainbow-gradient bg, white F). Footer: "Skip" (grey text button, left) +
   "Continue" (orange, right). (Walkthrough pressed Skip only; theme not
   changed.)
2. "Set your home airport" — "Step 2 of 3 — We'll centre hunts and the map on
   it." Input "Search city or code" (dark, rounded, orange caret), "What's my
   home airport?" link, "Maybe skip for now". Footer: "Skip" + "Continue".
   Skipped.
3. "Make it yours" — "Step 3 of 3 — Pick a theme that feels like you." Same 6
   presets; Skip pressed again.
4. "Your hunt, your way" tour offer: "We can walk you through the new Hunt
   setup, or jump straight in." Buttons: "Take the tour" (orange) / "Maybe
   later" (dark). Pressed "Maybe later".
5. Scouty announcement dialog (dark card, orange sparkle icon): "Meet Scouty —
   your AI travel scout" / "Ask Scouty to find flights in plain words — 'Find
   a cheap weekend beach trip from Chicago in January.'" / "You have 1 free
   Scouty searches today." Buttons: "Try Scouty" (orange) / "Not now" (dark).
   Pressed "Not now".

## 1. The Hunt / search screen (One-way, as loaded signed-in)

Layout order top→bottom: header → "Frontier fare hunt" (small grey label,
~13 px) → H1 "THE HUNT" (large white bold, letter-spaced, ~28–32 px) →
[unexplained black rounded strip ~50 px tall with a single orange "›" chevron
at far right and no visible text — appears under THE HUNT in every screenshot;
flag for inspection] → mode tablist → search form card (dark card, ~16 px
radius, thin border) → Filters row → List/Map toggle → upgrade tip card →
results header → view/sort controls → result cards / empty state.

- Mode tabs (tablist "Search modes", segmented, ~40 px tall, dark track,
  orange pill = selected): One-way (selected) | DayTripper | Route Finder |
  Calendar | Sports. Tabs are equal-width, ~13–14 px semibold text.
- ONE-WAY form (default): Row 1: "From" label (small grey caps) above a
  combobox; Row 2: "To" label above a combobox; a vertical swap button
  "⇅ Swap origin and destination" sits at the right edge spanning the From/To
  rows (grey bordered square, ~40×40 px). Row 3 (two columns): "Depart"
  button (left, ~50% width) + "Pax" button (right). Hunt button: full-width
  orange, ~52 px tall, ~16 px radius, white bold "Hunt" (~17 px) — disabled
  (grey) until From+To are set.
  - On first load after onboarding, From and To both showed "Everywhere"
    (chip: orange-outlined "ALL" badge + "Everywhere" white text + "+"
    add-another + "×" clear). After switching modes and back, From/To reset
    to empty placeholders "Search city or code".
  - Empty state (List view, before any hunt): large orange fox/rocket
    illustration, heading "Feed it a route.", subtext "Pick a From and To
    above, then hit Hunt — the flight hunt begins.", then a grey dashed-border
    box: "Scout is hungry — feed it a route and it will sniff out the cheapest
    GoWild seats."
- DAYTRIPPER (tab selected, orange pill): Form changes to — From field only
  (no To, no swap); "Depart" button "Thu, Dec 17" (orange text); "Return"
  field: segmented "Same" (selected, orange) / "Next" (dark); "Leave" field:
  "5-12" (grey text, with a small "x" clear at right); "Back by" field:
  "2 AM +1d" (grey text, with "x" clear); "Pax" = 1; Hunt button (disabled
  until From set); Filters row; List/Map toggle (Map was selected here
  because the account default is Map — see Profile > Search). No destination
  field at all.
- ROUTE FINDER: From "Everywhere" chip + To "Everywhere" chip + swap; Depart
  "Thu, Dec 17"; Pax 1; Hunt; Filters; List/Map (Map selected). Same fields as
  One-way but labelled tabpanel "Route Finder". Subtext under tabs in
  screenshot: none visible beyond form.
- CALENDAR: Form = From "Everywhere" chip + To "Everywhere" chip + swap only
  (no Depart/Pax visible in the form); then a "Calendar" section heading and a
  note "No data yet — run a search to fill the calendar." No calendar grid
  renders before a hunt.
- SPORTS: Form = From "Everywhere" chip + To "Everywhere" chip + swap; Depart
  "Thu, Dec 17"; Pax 1; Hunt; Filters; List/Map. Plus a "Sports" section:
  heading "Sports" and "No data yet — run a search to fill the calendar."
  (same empty copy as Calendar mode).
- Pax control: button shows "1 passenger" (grey text, dark field). Tap opens a
  popover (dark card, orange border, ~full width of the Pax field) with a
  horizontal radio row "1 2 3 4 5 6 7 8 9" — "1" selected = orange fill, white
  number; unselected = dark with grey numbers. Tapping "1" again closes it.
  Pax range is 1–9; no minus/plus steppers.
- Filters row (below Hunt): a dark outlined button, full width, left
  "⧉ Filters" (white bold), right "All results" (grey). List/Map toggle below
  it: segmented control, ~48 px tall, dark track; selected tab = orange fill,
  black bold text with list/map icon; unselected = grey text. "List" icon =
  three lines + dots; "Map" icon = folded-map glyph.
- Upgrade tip card (below toggle, dark card with orange left border, ~12 px
  radius): "7 of 8 hunts left today" (white bold, with an orange progress bar
  under it, ~85% full) + "Scout unlocks wider search windows and 1-minute
  alert sweeps. From $2.99/mo" ("Scout" white bold, "From $2.99/mo" yellow
  bold) + orange link "See Scout →" + "× Hide upgrade tip until tomorrow" at
  top-right.

## 2. Airport dropdown (From field)

- Opens as a dark dropdown panel directly under the field, ~full form width,
  max-height ~55% of viewport, scrollable, thin border, ~12 px radius. Top:
  search input "Search city or code" (dark, orange caret) — typing filters
  the list.
- Structure: (1) "Everywhere" row — left icon (globe/area glyph in orange),
  bold white "Everywhere", subtext "Every Frontier route" (grey).
  (2) Section header "Areas" (small grey caps). (3) Area rows (icon = orange
  pin/cluster): Bay Area "BAY", Chicago Area "CHI", Los Angeles Area "LAX",
  New York Area "NYC", South Florida "SFL", Washington DC Area "WAS" — in
  that exact order. (4) Section header "Airports" (small grey caps).
  (5) Individual airports, alphabetical by city, each row: bold white city
  name + grey state/country, right-aligned grey code; e.g. Aguadilla, PR
  "BQN", Albany, NY "ALB", Atlanta, GA "ATL", Austin, TX "AUS", Baltimore, MD
  "BWI", Boston, MA "BOS", Buffalo, NY "BUF", Cancun, MX "CUN", Charlotte, NC
  "CLT", Chicago Midway, IL "MDW", Chicago O'Hare, IL "ORD", Chihuahua, MX
  "CUU", Cincinnati, OH "CVG", Cleveland, OH "CLE", Columbus, OH "CMH",
  Dallas/Fort Worth, TX "DFW", Dallas Love, TX "DAL", Denver, CO "DEN",
  Des Moines, IA "DSM", Detroit, MI "DTW", El Paso, TX "ELP", Fargo, ND
  "FAR", Fort Lauderdale, FL "FLL", Fort Myers, FL "RSW", Grand Rapids, MI
  "GRR", Greensboro, NC "GSO", Guadalajara, MX "GDL", Guatemala City, GT
  "GUA", Hartford, CT "BDL", Houston Hobby, TX "HOU", Houston, TX "IAH",
  Indianapolis, IN "IND", Islip, NY "ISP", Kansas City, MO "MCI", Las Vegas,
  NV "LAS", Los Angeles, CA "LAX", Madison, WI "MSN", Miami, FL "MIA",
  Minneapolis/St. Paul, MN "MSP", Montego Bay, JM "MBJ", Nashville, TN "BNA",
  New York LaGuardia, NY "LGA", Norfolk, VA "ORF", Oklahoma City, OK "OKC",
  Ontario/LA, CA "ONT", Orange County, CA "SNA", Orlando, FL "MCO",
  Philadelphia, PA "PHL", Phoenix, AZ "PHX", Pittsburgh, PA "PIT", Ponce, PR
  "PSE", Portland, OR "PDX", Raleigh, NC "RDU", Richmond, VA "RIC",
  Sacramento, CA "SMF", Salt Lake City, UT "SLC", San Antonio, TX "SAT",
  San Diego, CA "SAN", San Francisco, CA "SFO", San Jose, CR "SJO",
  San Juan, PR "SJU", Santo Domingo, DO "SDQ", Tampa, FL "TPA", Washington
  DCA, DC "DCA", Washington, DC "IAD", Zacatecas, MX "ZCL" (100+ airports
  total; order as listed).
- To dropdown is identical except the already-selected origin area is excluded
  (when From = Chicago Area, the To list shows only 5 Areas: Bay Area,
  Los Angeles Area, New York Area, South Florida, Washington DC Area).
- Selected chip state (after picking Chicago Area): the From field becomes a
  dark pill containing: orange-outlined badge "CHI" (orange bold text) +
  "Chicago Area" (white bold) + a "+" button "Add another From airport" + a
  "×" button "Clear From". The To chip for Everywhere is the same with badge
  "ALL" + "Everywhere". Multiple selections are supported via the "+" button.

## 3. Date-picker popover (Depart button)

- Opens as a dark popover card under the Depart field, ~full width, ~12–16 px
  radius, thin border. Header row: "‹" (left chevron, disabled/grey) +
  "December 2026" (white bold, centred) + "›" (right chevron). Weekday header
  row: "Su Mo Tu We Th Fr Sa" (small grey caps).
- Calendar grid (7 columns, ~44 px tiles, ~14 px numbers): leading greyed
  cells Nov 29, 30; Dec 1–31; trailing greyed Jan 1, 2 (numbers "1, 2" in
  grey). Tile states:
  - Today Dec 16: green fill/outline (bookable-now green).
  - Selected Dec 17: solid orange fill, white bold "17".
  - Bookable-now (green): Dec 16, 18, 19 (plain green) and Dec 20–26 (green
    with a small pink/magenta triangle in the top-right corner = peak).
  - Peak days (pink/magenta): Dec 20–31 all carry the pink peak marker;
    Dec 20–26 are green + pink corner, Dec 27–31 are solid pink/red fill with
    dark text (outside the 10-day bookable window).
  - Dec 1–15: plain dark tiles (past, not bookable).
- Below the grid: "Scan window" label (small grey) + a 4-option segmented
  row: "1d" (selected, orange fill, black bold), "±3d Scout" (lock icon +
  "Scout", grey), "±5d Hunter" (lock + "Hunter"), "±7d Falcon" (lock +
  "Falcon"). Note: the underlying links read "Unlock ±1 / ±2 / ±3 day scans"
  while the visible pills say ±3d/±5d/±7d — an inconsistency to check in code.
  Locked options are grey with a padlock glyph.
- Legend row (bottom, small grey text with colour swatches): "● Bookable now
  (today–10 days)" (green swatch) + "● Peak Day" (pink swatch). No visible
  Done/Apply button — tapping a date re-selects it; Escape (or tapping
  outside) closes the popover; tapping the already-selected date does NOT
  close it.
- After selection, Depart button shows "Thu, Dec 17" (orange text on dark
  field).

## 4. Real hunt — CHI → Everywhere, Thu Dec 17, 2026, 1 passenger

- Scanning state: all form fields become disabled (greyed, aria-disabled) and
  the Hunt button turns yellow/gold with black text "Stop search". A progress
  line appears: "Scanning routes 0/167" (small grey, with a thin progress
  bar) and "Looking for the cheapest GoWild seats across every Frontier
  route." Below, two grey skeleton result cards (dark rectangles with shimmer
  blocks for code/price rows). Progress counted up live: 39–43/167 → 167/167.
  Results stream in during the scan (22–24 destinations visible mid-scan).
- Finished state: "58 destinations found" (huge "58" in orange, rest white
  bold, ~20 px) + sub-line "CHI to everywhere · December 17, 2026" (small
  grey, "CHI to everywhere" white bold). Hunt button returns to orange "Hunt".
  Upgrade card now reads "7 of 8 hunts left today" (one hunt consumed).
- Sort/view controls: segmented "By city" (selected, orange) / "All flights"
  (grey) radio group; sort pills row (horizontally scrollable): "Cheapest"
  (selected, orange fill, black bold), "Earliest ↕" (dark pill, grey/white
  text, up-down arrow), "Shortest", "A-Z". Tapping "Earliest" re-sorts (ATL
  6:00 AM first, then BWI, TPA, IAD…); sort restored to "Cheapest".
- Result cards (collapsed, By city, Cheapest order — 58 destinations): each
  is a dark card (~16 px radius) with: top row "27 FLIGHTS" (small grey caps,
  left) + weather chip (right, dark green outline, cloud icon, green text
  "H 47° L 32°"); huge white bold airport code "ATL" (~36 px); city/state
  "Atlanta, GA" (grey, ~15 px); price row: GoWild price in large green bold
  "$15.41", then Discount Den price in grey-blue "$129.98 DD", then Standard
  price in grey "$130.98 STD"; bottom row: "GOWILD · 2 NONSTOP" (small grey
  caps; "GoWild" green when GoWild fares exist, "Discount Den" grey-blue
  otherwise). Tapping a card expands it in place (chevron rotates).

### Full Cheapest-order results list (code — city — flights — GoWild / DD / STD — weather H/L)

- ATL Atlanta 27 — $15.41 / $129.98 / $130.98 — 47°/32°
- BWI Baltimore 11 — $15.41 / $146.98 / $147.98 — 42°/32°
- TPA Tampa 9 — $15.41 / $169.98 / $170.98 — 53°/46°
- IAD Washington DC 7 — $25.21 / $171.98 / $172.98 — 43°/31°
- MSY New Orleans 4 — $25.21 / $189.98 / $190.98 — 60°/45°
- RDU Raleigh 8 — $25.21 / $174.98 / $175.98 — 47°/32°
- CLE Cleveland 11 — $30.81 / $185.58 / $186.58 — 39°/30°
- CMH Columbus 5 — $30.81 / $185.58 / $186.58 — 42°/31°
- DEN Denver 14 — $30.81 / $194.58 / $195.58 — 49°/23°
- MCO Orlando 13 — $30.81 / $229.58 / $230.58 — 60°/47°
- BUF Buffalo 1 — $53.80 / $170.58 / $171.58 — 37°/31°
- CVG Cincinnati 3 — $53.80 / $183.58 / $184.58 — 42°/29°
- DFW Dallas 8 — $53.80 / $169.58 / $170.58 — 55°/38°
- IAH Houston 14 — $53.80 / $179.58 / $180.58 — 60°/40°
- LAX Los Angeles 7 — (no GoWild) $167.58 / $168.58 — 76°/49°
- FLL Fort Lauderdale 6 — $179.98 / $180.98 — 76°/68°
- PHL Philadelphia 13 — $191.58 / $192.58 — 42°/32°
- IND Indianapolis 1 — $195.98 / $196.98 — 39°/32°
- MSP Minneapolis 4 — $197.58 / $198.58 — 33°/23°
- BOS Boston 2 — $205.58 / $206.58 — 40°/32°
- MCI Kansas City 3 — $205.58 / $206.58 — 43°/27°
- RIC Richmond 2 — $205.58 / $206.58 — 46°/32°
- BNA Nashville 5 — $207.58 / $208.58 — 46°/35°
- CLT Charlotte 7 — $208.58 / $209.58 — 48°/31°
- PNS Pensacola 2 — $209.58 / $230.58 — 64°/47°
- AUS Austin 3 — $212.58 / $213.58 — 59°/39°
- BDL Hartford 2 — $213.58 / $214.58 — 41°/32°
- ORF Norfolk 2 — $213.58 / $214.58 — 49°/33°
- PIT Pittsburgh 2 — $214.58 / $215.58 — 40°/31°
- RSW Fort Myers 1 — $223.98 / $224.98 — 64°/55°
- PHX Phoenix 6 — $225.58 / $226.58 — 75°/41°
- DCA Washington DC 1 — $229.58 / $230.58 — 44°/32°
- DSM Des Moines 1 — $229.58 / $230.58 — 37°/25°
- FAR Fargo 1 — $229.58 / $230.58 — 31°/11°
- ISP Islip 2 — $229.58 / $230.58 — 41°/32°
- MIA Miami 5 — $229.58 / $230.58 — 77°/68°
- OKC Oklahoma City 1 — $229.58 / $230.58 — 53°/31°
- SAT San Antonio 2 — $229.58 / $230.58 — 62°/39°
- ELP El Paso 1 — $249.58 / $250.58 — 58°/27°
- MBJ Montego Bay 1 — $261 / $262 — 83°/78°
- LAS Las Vegas 7 — $263.98 / $264.98 — 63°/38°
- PDX Portland 1 — $263.98 / $264.98 — 50°/40°
- SNA Santa Ana 1 — $263.98 / $264.98 — 78°/49°
- ONT Ontario 1 — $269.58 / $270.58 — 75°/49°
- SAN San Diego 1 — $269.58 / $270.58 — 74°/53°
- SFO San Francisco 2 — $269.58 / $270.58 — 60°/46°
- SMF Sacramento 1 — $269.58 / $270.58 — 55°/34°
- SJU San Juan 15 — $289.58 / $290.58 — 83°/80°
- SLC Salt Lake City 2 — $328.58 / $329.58 — 43°/19°
- SJO San Jose CR 2 — $402.08 / $403.08 — 85°/65°
- SDQ Santo Domingo 2 — $406.92 / $407.92 — 85°/71°
- BQN Aguadilla 3 — $424.66 / $426.66 — 83°/73°
- PSE Ponce 2 — $426.06 / $428.06 — 89°/74°
- LGA New York 2 — $572.96 / $574.96 — 41°/32°
- GUA Guatemala City 3 — $656 / $657 — 77°/59°
- CUN Cancun 1 — $676.49 / $678.49 — 78°/73°
- CUU Chihuahua 1 — $820.59 Standard only — 61°/35°
- GDL Guadalajara 1 — $936.59 Standard only — 81°/55°

### Expanded ATL card (27 flights)

Header repeats the collapsed card, then a "FLIGHTS" section (small grey caps)
with a fare legend row: "GoWild" (green text) "Discount Den" (blue-grey)
"Standard" (grey). Each fare row (~64 px tall, separated by thin dividers)
shows: left — time range bold white e.g. "6:00 AM – 7:55 AM", below it flight
number + stops/duration grey e.g. "F9 2292 · Nonstop · 1h 55m"; right — large
price bold (green for GoWild $15.41, grey for others) + a bell icon button
(outline bell, grey) + a "Book" button (orange, ~small, bold black text);
below the row, a left-aligned "Details ⌄" text button (grey). All 27 ATL rows
(price — flight — time): $15.41 F9 2292 6:00–7:55 AM nonstop; $15.41 F9 1252
1:33–7:30 PM 1 stop (TPA) 5h 57m; $16.41 F9 2342 10:15 AM–12:15 PM nonstop;
$16.41 F9 2292 6:00–7:55 AM nonstop; $20.41 F9 2292; $22.41 F9 1252; $22.41
F9 2342; $23.41 F9 2292; $30.41 F9 2324 3:25–6:06 PM nonstop; $31.41 F9 2324;
$31.41 F9 2342; $31.41 F9 1252; $37.41 F9 2342; $37.41 F9 2324; $45.41 F9 2342;
$45.41 F9 1252; $46.41 F9 2292; $47.41 F9 2324; $51.41 F9 2342; $53.41
F9 2324; $56.41 F9 1252; $58.41 F9 2292; $61.41 F9 2324; $64.41 F9 1252;
$70.41 F9 2342; $73.41 F9 2342; $79.41 F9 2292. (Rows beyond the first two
share the same flight numbers/times; only prices differ — these are fare
variants.)

Per-leg Details (tap "Details ⌄" → "Hide details ⌃"): a vertical timeline card
(dark, left orange/grey rail with dots): e.g. nonstop F9 2292: "6:00 AM ORD —
Chicago O'Hare, IL" (white bold time + code, grey airport name) → "Nonstop ·
1h 55m · F9 2292 · Airbus A321 · 1 SEAT LEFT!" (grey text; "1 SEAT LEFT!" in
green bold) → "7:55 AM ATL — Atlanta, GA". One-stop F9 1252: leg 1 "1:33 PM
ORD → 4:05 PM TPA — Tampa, FL" / "1 stop · 5h 57m · F9 1252 · Airbus A321" /
"1 SEAT LEFT!" / layover band "LAYOVER · TPA · 1h 28m" (full-width band,
orange dashed border, orange bold caps text, centred) / leg 2 "5:33 PM TPA →
7:30 PM ATL — Atlanta, GA" / "F9 6961 · Airbus A321" / "1 SEAT LEFT!".
Sold-out variants show "Sold out · $129.98" in grey instead of a Book button.
Details stay open while other rows are expanded.

## 5. Map view

- Toggle "Map" → form stays, results area becomes a dark map (near-black
  landmass, grey state outlines, "Google" attribution bottom-left, "Map data
  ©2025 Google" bottom-right — i.e. Google Maps based). Price pins:
  rounded-rectangle pills, black bold text, ~28 px tall; colour = olive-yellow/
  gold for most prices, teal/cyan for the cheapest cluster ($15, $31, $54 pins
  in the Northeast/Midwest). Pins cluster/overlap heavily in the Northeast;
  one tap on a covered pin was refused as "covered" — overlapping pins block
  each other.
- Controls (top-right of map, vertical stack): "+" zoom-in, "−" zoom-out (dark
  squares, white glyphs), a recenter/target button (orange icon), an
  expand/fullscreen button (orange icon, bottom of stack).
- Tapping an isolated pin ($937, Mexico) opens a bottom-sheet card over the
  map: "×" close (top-right), "GDL" (large white bold) + "Guadalajara, MX"
  (grey) + weather chip "H 81° L 55°" (green outline), then "7:00 AM →
  5:28 PM" (white bold) / "F9 1483, F9 6961 · 10h 28m" (grey), "Seats: 1"
  (grey), price row "$937 Standard" (large white bold), bell icon button +
  orange "Book" button at bottom-right. The pin's city in the list is
  $936.59 (map rounds to $937).

## 6. Filters sheet

- Opens as a bottom sheet (dark, rounded top corners ~20 px, drag handle
  implied, ~85% of viewport height). Header: "FILTERS" (white bold caps,
  left) + "×" close (top-right, dark circle). Sections top→bottom:
  - "Fares" label (grey caps) + three toggle pills in a row: "GoWild" /
    "Discount Den" / "Standard" — all three pressed = orange fill, black bold
    text.
  - "Nonstop only" row: label white (left) + toggle switch (right, OFF = grey
    track, knob left).
  - "Departure time" label + dual-range slider: orange track between two
    white circular knobs, labels "12 AM" (left) and "11 PM" (right) below the
    ends; the whole 12 AM–11 PM range is selected by default. Sub-note: "Time
    of day at departure — next-day arrivals count by their clock time."
    (small grey)
  - "Arrival time" label + identical dual slider "12 AM"–"11 PM".
  - "Max price" label + single slider: orange track with one white knob at
    the far right end, "Any" label below-left; the slider track is full-width.
  - Footer: "Clear all" button — full-width, dark with thin border, white bold
    text (~52 px tall). No Apply button visible in the sheet (filters apply
    live / on close). Nothing was changed during the walk; sheet closed with
    "×".

## 7. Alert dialog (bell on a flight card — NOT submitted)

- Opens as a centred dark modal (~90% width, ~16 px radius) over a dimmed
  backdrop. Header: "Trap this fare" (white bold, ~20 px) + "×" close
  (top-right).
- Body: route line "ORD → ATL" (white bold, with orange arrow) + "Thu, Dec 17"
  (grey); fare line "F9 1252 · $15.41 · GoWild" (white/grey, price green); a
  checked checkbox row: "✓ Watch price — We'll alert you if it drops below
  $15.41." (checkbox = orange fill with white tick; label white, sub-label
  grey).
- Price threshold: "Alert me below" (grey label) + stepper row: "−" button
  (dark square) + "$15.41" (large white bold, centred, bordered field) + "+"
  button (dark square). Buttons step by $1.00 (aria values confirm min $1.00,
  max $999.00, step $1.00).
- "Deliver to" label (grey) + two selectable rows (radio-style): "Email"
  (envelope icon, "gamingrepublic98@protonmail.com" grey subtext) — selected,
  orange left border/highlight; "Discord DM" (Discord icon, "Link Discord to
  enable" grey subtext) — unselected/disabled-looking.
- Footer: "Cancel" (dark outlined button, left ~50%) + "Set trap" (orange
  button, right ~50%). "Cancel" was pressed only — no alert was created. Note:
  the dialog uses "Trap this fare" / "Set trap" language, while the Alerts
  page uses "Air Traffic Control".

## 8. Other screens

- NAVIGATION MENU (hamburger, slides in from right, dark panel ~80% width):
  2×2 grid of large dark tiles with orange icons: "Search" (magnifier),
  "Scouty" (sparkle, "1 free left" grey subtext), "Alerts" (bell), "History"
  (clock). Below: "Upgrade to Scout" card — "From $2.99/mo" (orange) + "Scout
  unlocks wider search windows and 1-minute alert sweeps." (grey). Footer:
  profile row — orange "G" avatar circle + "gamingrepublic98@protonmail.com"
  (white, truncated) + "Profile & settings" (grey); then "Discord" row
  (Discord icon, grey) and "Log out" row (logout icon, grey). Did not log out.
- ALERTS (/alerts): header "Air Traffic Control" (white bold ~24 px) + sub
  "We're watching fares for you, 24/7." (grey). Free-plan card (dark, orange
  border-left): "Free plan" (white bold) + "0 of 2" (orange bold, large) +
  "traps used" (grey) + "Upgrade to Scout" (orange link) + "Unlock 20 traps,
  ±7-day windows & faster sweeps." Below: "How it works" card: three numbered
  steps — "1 Tell us where (and when) you want to fly." / "2 We check
  Frontier prices around the clock." / "3 Get pinged the moment a GoWild seat
  or a price drop appears." Loading state: "Loading your alerts…" then empty
  state: "No traps set yet" (white bold) + "Tap the bell on any flight to set
  one. We'll watch the fare and ping you the moment it moves." + a "Run a
  hunt" button (dark outline). "Manage plan" button (dark outline, top-right
  of the plan card).
- HISTORY (/history): header "History" (white bold) + sub "Hunts are saved
  for 90 days. Expand a hunt to see its results again." One entry card:
  "One-way · CHI → Everywhere" (white bold) + "Dec 17, 2026 · 1 pax" (grey) +
  "Dec 16, 2026 at 7:25 PM" (grey) + "266 results" (grey) + chevron. Note:
  266 = total flight options; the results header says 58 destinations.
  Tapping a history entry presumably reopens that hunt (not tested).
- SCOUTY (/ai-flight-search, title "AI Flight Search · FlyGoWild"): different
  header — logo "FLY/GOWILD" left, "Get the app" + gift + hamburger right.
  H1 "Tell Scouty where you want to go." (white bold ~28 px) + sub "Describe
  your trip in plain words — Scouty will turn it into a real Frontier hunt."
  (grey). Suggestion chips (dark pills): "Weekend beach trip from Chicago",
  "Cheap ski trip in January", "Nonstop to Vegas this Friday". Free-usage
  line: "You have 1 free Scouty searches today. Sign in to keep your free
  searches — they reset every day." (grey, "1 free" orange?). Bottom: fixed
  input bar — dark rounded input "Ask for flights…" with an orange circular
  send button (white arrow) at right. (Nothing was sent.)
- PROFILE / SETTINGS (/profile): header "Profile & settings" (white bold) +
  sub "Manage your account, preferences, and plan." Plan card: "Free plan"
  (white bold) + "You have 7 of 8 hunts left today." (grey) + "Upgrade to
  Scout" (orange link, "From $2.99/mo") + "Manage plan" (dark outline button,
  right). Signed-in card: "Signed in as" (grey) + email (white) + "Log out"
  (dark outline). Tabs row (horizontally scrollable pills, orange = selected):
  "Profile & plan" (selected) | "Search" | "Appearance" | "Notifications" |
  "Discord" | "Refer a Friend".
  - Search tab: "Search defaults" — "Default search view" segmented: "List"
    (dark) / "Map" (selected, orange) — explains why Map was pre-selected
    after mode switches. "Default home airport" — "Chicago Area" (white bold)
    + "Used to prefill the From field on new hunts." (grey) + "Change"
    (orange link). "Search preferences" — "Only show GoWild fares" toggle OFF
    (grey track, knob left); "Only show nonstop flights" toggle OFF; "Show
    weather" toggle ON (orange track, knob right, green check).
  - Appearance tab: "Themes" — 6 preset cards in a 3-column grid: "FGW" (black
    bg, orange F — selected, orange ring + "In use" orange text), "FGW Light"
    (cream bg, orange F), "Evergreen" (white bg, green F), "Redeye" (black
    bg, blue/purple F), "Golden Hour" (cream bg, gold F), "Custom"
    (rainbow-gradient bg, white F). Below: "Choose a theme" card: "Pick a
    preset above, or tap Custom to fine-tune the accent, background, and text
    colours." (Custom not tapped — it would change the theme.) At the bottom:
    "More personalization is coming soon" (grey, centred).
  - Notifications tab: "Notifications" — "Email" (envelope icon, "Alerts and
    hunt summaries in your inbox.") toggle ON (orange); "Web push" (bell
    icon, "Live alerts in your browser.") toggle ON (orange); "Discord DM"
    (Discord icon, "Alerts as a direct message.") toggle OFF/disabled (grey,
    with "Link Discord to enable" button below — dark outline). No settings
    were changed.
  - Discord tab: "Discord" — "Connect your Discord account to receive alerts
    as direct messages." + "Link Discord" (dark outline button with Discord
    icon). "Connected account" — "No account connected yet" (white bold) +
    "Connect Discord to enable Discord DM alerts." (grey).
  - Refer a Friend tab: "Refer a Friend" — "You get $5 credit — they get $5
    off their first month of Scout. There's no limit." + "Your invite link"
    field (dark, truncated URL https://www.flygowild.com/signup?ref=… plus a
    "Copy" button, dark outline) + "Copy link" (orange button below). "Share
    your link" row: "Share on X" (dark button) + "Share on Facebook" (dark
    button). "Share with your crew" card (orange accent border) — "Want to
    earn cash instead of credit?" (white bold, wraps very narrowly in this
    viewport — layout looks cramped/one-word-per-line at 540 px) + "Earn 20%
    on every referral's Scout payments for a year." (grey) + "Become an
    Affiliate" (orange button). "How it works" card: three steps — "1 Share
    your link" / "2 They sign up with your link" / "3 You get $5 credit when
    they go Scout". Referral stats row: "0 Signups" (orange number) |
    "0 Subscribers" | "$0.00 Earned".

## What was NOT done during the walk

No account settings were changed (onboarding was only Skipped; theme, toggles
and defaults were left as found), no alert/trap was created (dialog closed
with Cancel), no Scouty query was sent, nothing was booked, and the session
was not logged out. The hunt consumed 1 of 8 daily hunts (7 left). The tab
was left on /search in List view, Cheapest sort, with the CHI → Everywhere,
Dec 17, 2026 results still loaded.
