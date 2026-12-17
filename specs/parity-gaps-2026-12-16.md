# Parity Gaps — GoWild Board vs the Live FlyGoWild App

Written Dec 16, 2026. Reference: `specs/flygowild-live-app-spec-2026-12-16.md`
(the signed-in live app, walked 7:24–7:29 PM CST) vs our production code
(`app/`, `lib/`) and `CLAUDE.md`. Ordered by user-visible impact, biggest
first. This file is analysis only — no code was changed.

A note on what the live walk overturned: the earlier screenshot spec
(`specs/flygowild-app-spec-from-screenshots-2026-12-16.md`) got several
things wrong that we then built faithfully — the date-picker bookable window,
the peak rendering, the LA area code, and the alert dialog's whole shape. The
live spec wins wherever they conflict.

---

## 1. Results are destination-grouped fare boards, not flight lists

Theirs: an Everywhere hunt returns one card per **destination city** — flight
count ("27 FLIGHTS"), weather chip, huge airport code, and the cheapest price
per class on the card face. Expanding a card lists **individual fare offers**
(27 rows for ATL), including the *same flight at many different GoWild prices*
($15.41 / $16.41 / $20.41 / $23.41 … for F9 2292) and sold-out variants
("Sold out · $129.98"). A "By city / All flights" segmented toggle switches
between the grouped and flat views.

Ours: the board card (`DestCard`) expands into one `FlightCard` per
itinerary, each with a single price per class in a fare table. We have no
fare-variant rows (Frontier's feed gives us one GoWild price per itinerary —
their crawl evidently keeps multiple fare buckets per flight), no sold-out
variant rows, and no By city / All flights toggle in board mode.

## 2. Scan coverage: 167 routes vs our curated destination lists

Theirs scanned **167 routes** for CHI → Everywhere and found 58 destinations,
including international (CUN, GDL, GUA, MBJ, SJO, SDQ, CUU, BQN, PSE).

Ours: `/api/scan` only walks the hand-curated `SCAN_DESTINATIONS` lists in
`lib/airports.ts` — ORD has 32 destinations, MDW 24 (≈50 unique for CHI), all
domestic plus SJU/BQN. Whole destination families (Mexico, Central America,
Caribbean beyond PR, and thinner domestic cities like FAR, MSN, PNS, GSO)
can never appear on our board. This is the single biggest functional gap:
their board is exhaustive, ours is a subset.

## 3. Weather chips on every destination

Theirs: every destination card and the map pin sheet carries a weather chip
("H 47° L 32°", green outline), and Profile > Search has a "Show weather"
toggle (ON by default).

Ours: no weather data anywhere — no source wired, no chip, no toggle.

## 4. Date-picker bookability semantics are different (we built the wrong model)

Theirs (live):
- **Bookable window is today through +10 days**, not today & tomorrow: Dec 16,
  18, 19 rendered plain green and Dec 20–26 green too.
- **Peak is a corner overlay, not a tile replacement**: Dec 20–26 are green
  tiles with a small pink/magenta triangle in the top-right corner. Only
  Dec 27–31 (peak *and* outside the 10-day window) are solid pink/red fill.
- **Selected date text is white bold** on the orange tile.
- Legend reads "Bookable now (today–10 days)" and "Peak Day".
- The grid shows adjacent-month days (Nov 29–30, Jan 1–2) as greyed numbers.
- Month header is centred, chevrons on both sides; weekday row is title-case
  "Su Mo Tu We Th Fr Sa".
- Scan-window pills carry tier names and locks: "±3d Scout", "±5d Hunter",
  "±7d Falcon" (locked on the free plan).

Ours (`DatePicker` in `app/components.tsx`, built from the screenshot spec):
green only for today & tomorrow; peak *replaces* bookable in the class
priority (selected > peak > bookable), so a peak day inside the window
renders solid maroon with no green and no corner marker; selected number is
black; legend says "BOOKABLE NOW (TODAY & TOMORROW)"; out-of-month cells are
blank; month label is left-aligned with both arrows grouped right; weekday
row is uppercase; scan-window chips are plain "±3d / ±5d / ±7d", all
functional and unlocked. Our separate Calendar mode also paints peak as a
full maroon tile — same overlay gap.

## 5. Areas: list, codes, order, and names all differ

Theirs (dropdown order is fixed): Bay Area **BAY**, Chicago Area **CHI**,
Los Angeles Area **"LAX"**, New York Area **NYC**, South Florida **SFL**,
Washington DC Area **WAS**. Six areas, no Dallas or Houston area.

Ours (`METROS` in `lib/airports.ts`): eight areas sorted alphabetically by
name — the same six plus **Dallas/Fort Worth (DFX)** and **Houston Area
(HTX)** which they don't have; Los Angeles Area's code is **LAA**, not "LAX";
Washington is named **"Washington/Baltimore"**, not "Washington DC Area".
Also: their To dropdown **excludes the already-selected origin area**; ours
does not. Their Everywhere row subtext is "Every Frontier route"; ours reads
"Search every Frontier market for this airport".

## 6. Airport catalogue and dropdown row format

Theirs: 100+ airports including ALB, CUN, CUU, FAR, GDL, GSO, GUA, MBJ, MSN,
PNS, PSE, SJO, SDQ, ZCL. Rows show bold city + grey **state/country**
("Atlanta, GA", "San Jose, CR", "Cancun, MX") with a right-aligned grey code.

Ours: `AIRPORTS` has 78 entries, city names only ("Atlanta"), and is missing
most of their international set and several domestic cities (ALB, FAR, GSO,
MSN, PNS). We also list airports they don't surface in the dropdown (EWR,
TTN, ICT, CHS, COS, LIT, MKE, MYR, OMA, PVD, RNO, SAV, SYR, TUL, XNA, ABQ).

## 7. Multi-select actually works in theirs

Their chips have a working "+" ("Add another From airport") — a side can hold
several areas/airports, and hunts run across all of them.

Ours: the chips render with + and ×, but multi-select is explicitly deferred
(CLAUDE.md) — a side holds exactly one selection.

## 8. Pax control: 1–9 popover vs our 1–6 stepper

Theirs: a "1 passenger" button opening a popover with a horizontal radio row
**1–9** (selected = orange fill, white number).

Ours: an inline −/+ stepper in the form, capped at **1–6** (state restore
also clamps to 6), no popover, no "passenger" wording. Their range also means
party-size availability checks up to 9; ours stops at 6.

## 9. Alert dialog is a different product ("Trap this fare")

Theirs: a single-flight price-drop trap. Title "Trap this fare"; the fare
line ("F9 1252 · $15.41 · GoWild"); one checkbox — "Watch price — We'll alert
you if it drops below $15.41"; an **"Alert me below" threshold prefilled with
the current price and adjusted by −/+ buttons in $1.00 steps** (min $1, max
$999); a **"Deliver to"** choice — Email (their account address) or Discord
DM; footer "Cancel" / **"Set trap"**. No scope choice, no fare types, no
travelers, no expiry.

Ours (`AlertDialog` in `app/components.tsx`): title "Alert · ORD → DFW";
a "WHAT TO WATCH" scope radio (Just this flight / Any flight this route/day);
fare-type checkboxes (Standard / Discount Den / GoWild); a free-text
"MAX PRICE (USD)" input with placeholder "Any" (no prefill, no stepper);
Travelers select (1–6); Expires select; footer "Create alert". Delivery is
Web Push only — no email or Discord channel exists in our app. Our separate
"+ Set a trap" standalone flow (route + date + max price, $50/nonstop/8:30 AM
defaults) also has no counterpart in theirs.

## 10. DayTripper form is structurally different

Theirs: **From only** — no destination field at all. Plus "Return" segmented
(Same / Next day), a "Leave" window field ("5-12"), and a "Back by" field
("2 AM +1d"), each clearable. The user describes a day shape; the app finds
the destinations that fit it.

Ours: DayTripper requires picking a destination first, then pairs same-day
out-and-back flights for that one route (return ≥45 min after landing). No
Leave/Back-by windows, no next-day return, no destination discovery.

## 11. Map: Google Maps + pin bottom sheet vs Leaflet/Esri + jump-to-list

Theirs: Google Maps basemap (Google attribution on the map). Pins are price
pills coloured **olive-gold for most prices and teal for the cheapest
cluster** — not class-coloured. Tapping a pin opens a **bottom-sheet card**
over the map (destination, weather, best flight's times/flights/duration,
"Seats: 1", price, bell + Book). Pin prices are rounded to whole dollars
($937 for $936.59). Overlapping pins block taps on covered pins.

Ours (`app/MapBoard.tsx`): Leaflet with Esri World Dark Gray tiles; pins
coloured by cheapest fare class (green GoWild / blue Den / gold Standard);
tapping a pin leaves the map, switches to List, and expands that destination.
No pin sheet, no rounded prices, no weather.

## 12. No app shell: nav menu, Alerts page, History, Profile, themes, onboarding

Theirs is a multi-page app; ours is a single page. Missing entirely:

- **Hamburger nav** (slide-in, ~80% width): Search / Scouty / Alerts /
  History tiles, an "Upgrade to Scout" card, profile row, Discord, Log out.
  Our header has only the wordmark, a live-source dot, and a refresh button —
  no menu, no "Get the app" pill, no gift icon.
- **Alerts page** ("Air Traffic Control", /alerts): plan usage card
  ("0 of 2 traps used"), a "How it works" 3-step card, and an empty state
  ("No traps set yet …" + "Run a hunt" button). Our traps live as a section
  below the results on the home page, with no usage limits and no explainer.
- **History page** (/history): hunts saved 90 days, expandable to re-see
  results ("266 results" — total flight options, vs 58 destinations in the
  header). We keep no hunt history at all (only form state in localStorage).
- **Profile & settings** (/profile): plan card, search defaults (default
  List/Map view, default home airport, toggles for GoWild-only / nonstop-only
  / weather), notification channel toggles (Email / Web push / Discord DM),
  Discord linking, and a Refer a Friend tab ($5 credit both ways, 20%
  affiliate option, share buttons, referral stats). We have no settings UI —
  defaults are baked into code.
- **Themes**: 6 presets (FGW, FGW Light, Evergreen, Redeye, Golden Hour,
  Custom with accent/background/text tuning), including a light theme. We
  ship exactly one dark theme.
- **Onboarding**: 3-step first-run flow (theme → home airport → theme) plus a
  tour offer and a Scouty announcement dialog. We have none.
- **Hunts-per-day counter / upgrade card**: "7 of 8 hunts left today" with a
  progress bar and a Scout upsell under the form; plan limits (2 traps free)
  shape the whole product. We have no quota, counter, plans, or upsell —
  a deliberate personal-app difference, but a visible parity gap.
- **Footer line** on results pages ("FlyGoWild · Frontier GoWild Pass Seat
  Finder & Fare Alerts"). We show no footer.

## 13. Scouty exists; our extra modes don't exist in theirs

Theirs has **Scouty** (/ai-flight-search): natural-language hunt entry
("Tell Scouty where you want to go."), suggestion chips, a daily free-search
allowance ("1 free Scouty searches today"), and a fixed bottom chat input.
Not built in ours (already noted in CLAUDE.md as out of the owner's mode
list).

Conversely, our tab bar has **Multi-City**, which theirs doesn't offer, and
the tab sets differ: theirs is One-way / DayTripper / Route Finder /
Calendar / Sports (5 equal-width tabs); ours is those five plus Multi-City
(6, scrollable with a chevron).

## 14. Calendar and Sports modes are hunt-fed placeholders in theirs

Theirs: Calendar mode shows only From/To and "No data yet — run a search to
fill the calendar." — no month grid renders before a hunt. Sports mode shows
the same placeholder (its copy even says "fill the calendar").

Ours: Calendar mode immediately renders a full price-heat month grid (and
requires a destination before it will load); Sports mode is a full
ESPN-schedule product that finds flights landing ≥45 min before tip-off.
Both are functional divergences — ours do more, but they behave nothing like
theirs.

## 15. Hunt form details

- Their labels ("From", "To") sit **above** each field; the swap button is a
  vertical ~40×40 square at the right edge spanning both rows. Ours embeds
  labels inside the field panels and puts the swap square on the seam.
- Their **Depart value renders in orange** ("Thu, Dec 17"); ours is cream
  with a calendar icon.
- Their **Hunt button is disabled (grey) until From and To are set**, and
  turns **yellow/gold "Stop search"** while scanning; ours is always enabled
  and the stop state reads "Stop" with a square icon.
- Their first-load defaults are **Everywhere / Everywhere** (with a profile
  home airport prefill); ours defaults to a single origin airport.
- Their scanning copy: "Scanning routes 0/167" plus "Looking for the cheapest
  GoWild seats across every Frontier route." over two skeleton cards; ours
  shows "Scanning routes N/M" where M is our much smaller curated count
  (see gap 2).
- Their empty state: fox/rocket illustration, sentence-case "Feed it a
  route.", a sub-paragraph, and a dashed box ("Scout is hungry — feed it a
  route and it will sniff out the cheapest GoWild seats."). Ours: the
  condensed "FEED IT A ROUTE." headline only.
- Their screen has an unexplained black strip with an orange "›" under
  THE HUNT (possibly a collapsed banner/carousel) that we don't reproduce —
  flagged in the spec for inspection, purpose unknown.

## 16. Flight-row Details: aircraft type and seat-callouts

Their per-leg Details timeline includes the **aircraft type** ("Airbus
A321") and a green bold **"1 SEAT LEFT!"** callout per leg; the layover band
reads "LAYOVER · TPA · 1h 28m" with a dashed orange border. Our per-leg rows
have times, flight numbers, durations and orange layover bands, but no
aircraft type (Frontier's public feed as parsed in `lib/frontier.ts` doesn't
surface one) and seat counts render as "Seats: N" / "Seats: 20+" text rather
than a per-leg callout.

## 17. Filters sheet differences

- Their fare pills are **uniformly orange when on**; ours use per-class
  colour tints (Standard grey / Den blue / GoWild green gradients) — built
  from the earlier screenshot spec.
- Their price slider is a generic **"Max price"** (any fare class, "Any" at
  the right end); ours is **"Max GoWild price"** only, in both the sheet and
  the standalone trap form.
- Their sheet carries helper copy ours lacks ("Time of day at departure —
  next-day arrivals count by their clock time."). The rest (Nonstop toggle,
  dual-thumb Departure/Arrival sliders, Clear all, no Apply) matches.

## 18. Header/results chrome details

- Their results header sub-line is just "CHI to everywhere · December 17,
  2026"; ours appends our data-source label ("· live" etc.) — an honesty
  feature of ours with no counterpart in theirs.
- Their History counts "266 results" (flight options) where the results
  header counts 58 destinations; we have no equivalent dual counting to
  compare.
- Their wordmark is "FLY/GOWILD" with a superscript "LY"; ours is our own
  "GoWild/Board" (deliberate — no brand marks, per CLAUDE.md).

---

## Deliberate non-gaps (ours by design, listed so they aren't "fixed" blindly)

- No FlyGoWild name, logo, or lifted long-form copy — structure and behaviour
  only (standing rule in CLAUDE.md).
- Honest `source` labels (live/stale/seed) on results — theirs shows nothing
  equivalent; removing ours to match would break the app's honesty rule.
- Owner's standing watch defaults ($50 cap, nonstop, depart after 8:30 AM)
  are baked into our traps; theirs has no such defaults.
- Our scan-window options are all functional; theirs are paywall-locked on
  the free tier. Matching the locks would remove working features.
