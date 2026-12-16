# FlyGoWild in-app spec — from Nikhil's screenshots (Dec 16, 2026, 3:14 PM CT)

Source: 5 screenshots Nikhil took inside flygowild.com on his iPhone (signed-in session, Safari).
These supersede inference for the screens they cover. Colours are eyeballed hex approximations
from the images; fonts identified by eye.

## Global system (all 5 shots)

- Background near-black `#0B0D10`; panels `#12161B`–`#151A20`; hairline borders `#262C34`.
- Primary text is **warm cream** `#F4F0E6` (not white). Muted text grey-tan `#9A958A`.
- Accent orange `#FF5A1F`. GoWild green text `#4ADE80`-ish; Den blue `#5AB8FF`-ish.
- Type: **Barlow Condensed bold** for display headings (THE HUNT, FILTERS, DECEMBER 2026,
  FEED IT A ROUTE.); a grotesque sans (Inter-like) for labels/inputs/buttons; a **monospace**
  (JetBrains Mono / Plex Mono style) for: airport-code sublists, slider value readouts,
  SCAN WINDOW row, calendar legend, GET THE APP pill, "All results".

---

## Shot E — THE HUNT, full form (the home screen, no overlays)

Top to bottom:

1. **App header bar**: left wordmark `FLY /GOWILD` — Barlow Condensed bold cream, the `/` in
   orange; a small glyph sits left of FLY (partly cut in shot). Right side, three controls:
   - `GET THE APP` pill: dark orange-tinted fill, orange border, 📱 glyph + mono uppercase
     cream text.
   - Gift button: bordered square, orange gift outline icon.
   - Hamburger button: bordered square, cream ≡.
2. **Eyebrow**: `FRONTIER FARE HUNT` — orange, small, very wide letter-spacing, uppercase.
3. **Heading**: `THE HUNT` — Barlow Condensed bold, cream, ~34px.
4. **Mode tabs**: one dark pill-shaped container; tabs `One-way` (active: solid orange fill,
   black text), `DayTripper`, `Route Finder`, `Calendar` (inactive: muted cream text);
   an orange `›` chevron at the right edge = the row scrolls to more modes.
5. **Form card** (bordered, rounded ~14px):
   - `From` label (small, muted) above a dark input, placeholder `Search city or code`.
   - **Swap button**: bordered rounded square (~52px), `⇅` cream icon, positioned at the right
     edge vertically centred on the seam between the From and To fields.
   - `To` label + identical input.
   - Row: `Depart` label (left) / `Pax` label (right).
     - Depart field: calendar outline icon + `Thu, Dec 17` (cream). Default = tomorrow.
     - Pax field: narrow box, bold `1` centred.
   - **Hunt button**: full width, solid orange, ~56px tall, small corner radius, black text:
     magnifier icon + `Hunt`.
   - **Filters row**: full-width bordered bar under Hunt: sliders icon + `Filters` (bold cream)
     on the left; active-filter summary on the right in muted text — `All results` when
     nothing is set.
6. **Empty state**: large dark panel below the form with a faint warm glow top-left; centred
   Barlow Condensed cream text: `FEED IT A ROUTE.`

## Shots A + B — Airport dropdown (open under From in A, under To in B)

- Panel overlays the form, dark fill, hairline border, rounded ~14px, full form width.
- **First row — Everywhere** (visually distinct):
  - **Dashed gold/olive border** (`#8A7A2E`-ish), slightly olive-tinted fill.
  - Gold globe line-icon + `Everywhere` (bold cream, ~20px).
  - Mono subtext (muted): `Search every Frontier market for this airport`.
  - Right: code chip — bordered rounded rect, mono uppercase: `ALL`.
- **Area rows** (plain, generous vertical padding): bold cream area name (~21px); beneath it the
  member codes in mono muted, comma-separated; right side a code chip (same style as ALL):
  - `Bay Area` — `OAK, SFO, SJC` — chip `BAY`
  - `Chicago Area` — `MDW, ORD` — chip `CHI`
  - `Los Angeles Area` — `LAX, ONT, SNA` — chip `LAA`  ← **includes SNA (Orange County)**
  - `New York Area` — chip `NYC` (row cut off at the bottom of both shots)
- Naming pattern is "`<City> Area`", codes listed in the order shown above.
- In shot A the dropdown opens from the From field and covers the To field/Filters row;
  in shot B it opens from To and extends below the form card. Same content either way.

## Shot C — Date picker (popover under the Depart field) ★ the calendar Nikhil meant

This is a **popover attached to the Depart field inside One-way mode** — not a separate
screen, and **there are no prices on the tiles**.

- The Depart field shows an **orange outline** while the picker is open (focus state).
- Popover: dark panel, hairline border, rounded ~16px.
- **Header**: `DECEMBER 2026` Barlow Condensed bold cream uppercase, left; right side two
  square outline buttons with `‹` `›` (month prev/next).
- **Weekday row**: `SU MO TU WE TH FR SA`, small, muted, uppercase.
- **Grid**: rounded-square tiles (~48px) with gaps. Date states, using Dec 2026 as the example
  (today = Wed Dec 16):
  - **Past days (Dec 1–15)**: no tile, dim grey number, inert.
  - **Today (16)**: dark-green tinted tile, green number. (Bookable-now window starts.)
  - **Selected day (17)**: **solid orange tile, black bold number** — overrides all other
    states. Note 17 is also "tomorrow", i.e. inside the bookable window, but selection wins.
  - **Normal future day (18, 25)**: no tile, plain cream/white number.
  - **Peak days (19, 20, 21, 22, 23, 24, 26, 27, 28, 29, 30, 31, Jan 1, Jan 2)**: dark maroon
    tile (`#3A1520`-ish) with a red border (`#7A2436`-ish) and pink-red number (`#FF5C7A`-ish).
    Jan spill-over days keep the peak tile with a dimmer red number.
  - **Dec 25 is NOT a peak day** (plain) despite being surrounded by peak days.
- **Divider**, then **SCAN WINDOW row**: mono muted label `SCAN WINDOW:`; chips —
  `1d` active (solid orange, black text); `±3d 🔒`, `±5d 🔒`, `±7d 🔒` as outline chips with
  muted text and a lock glyph (paid-tier gating; free tier searches the single chosen day).
- **Divider**, then **legend** (mono, uppercase, muted, small swatch squares):
  - green outline swatch — `BOOKABLE NOW (TODAY & TOMORROW)`
  - maroon/red swatch — `PEAK DAY (STILL SEARCHABLE)`
- **Colour semantics (the whole point)**: green = inside the GoWild booking window
  (today & tomorrow only — matches the 12:00 AM day-before drop); red = Frontier peak day
  (surcharge applies, still searchable); orange = selected; plain = ordinary day; dim = past.
  Colour encodes **bookability/peak status, never price**.

## Shot D — FILTERS bottom sheet

- Sheet rises from the bottom (~60% of screen), rounded top corners, form dimmed behind.
- Header: `FILTERS` Barlow Condensed bold cream, top-left; top-right a square outline
  button with `✕`.
- `Fares` label (muted), then a 3-up segmented row, each segment a **gradient fill in its
  class colour with class-coloured text**:
  - `Standard` — grey gradient (`#3A3F45` family), cream text.
  - `Discount Den` — blue gradient (`#1F4E79`→`#2E6DA8`), light-blue text.
  - `GoWild` — green gradient (`#14532D`→`#1D6A41`), bright-green text.
  (In the shot all three read as enabled/on.)
- `Nonstop only` label, toggle switch beneath it (shot shows OFF: grey track, white knob left).
- `Departure time` label left; mono value right: `Any time`. **Dual-thumb slider**: orange
  track, two white circular thumbs (~28px) with orange ring borders.
- `Arrival time` — identical: `Any time`, dual-thumb orange slider.
- `Max price` label; mono value `Any price`; **single-thumb** slider, thumb parked far right.
- Divider; full-width outline button `Clear all` (cream text, centred). No "Apply" button —
  closing the sheet applies.

---

---

# Addendum — 4 more screenshots (Dec 16, 2026, 3:19–3:20 PM CT)

## Shot H — Hunt form, fields filled (chips)

- A filled From/To field shows a **selection chip** inside the field box: an
  orange-tinted, orange-bordered small rounded rect with the place code in
  **orange mono** (`CHI`, `ALL`), followed by the place name in **bold cream**
  (~20px: "Chicago Area", "Everywhere"). Right side of the field: an orange
  **`+`** (add another selection — the fields are multi-select) and a grey
  **`×`** (clear the selection).
- The Depart field shows the orange outline in this shot too (focus/last-tapped
  state). Pax box shows `1`.
- Below the Filters row, INSIDE the form card: a **List / Map toggle** —
  two half-width segments; inactive is muted text + icon (`List` with list
  icon), active is **solid orange with black text + icon** (`Map` with map
  icon). In this shot Map is active and the map begins directly below the card.

## Shot I — Everywhere scan, just started (Map view)

- While scanning, the Hunt button becomes a **Stop button: YELLOW fill**
  (`#FFD93B`-ish), black stop-square outline icon + `Stop` in black.
  (In shot G, mid-scan, the same button renders orange-red — the yellow is
  the start state; spec decision: use yellow.)
- Under the card: a **thin progress bar** (dark track; gradient orange→yellow
  fill), then a status line: orange dot (in a dark red-brown ring) +
  `Scanning routes 0/167` in cream semibold.
- Headline: **`Scanning` in orange + ` Frontier fares` in cream**, ~26px bold.
- Mono subline: `CHI to everywhere`.
- Map is already visible (empty of pins): dark basemap — near-black land,
  slate-blue water (`#2E3B47`-ish), muted grey place labels (CARTO dark
  matter style). Controls pill top-right: `+`, `−`, orange compass glyph,
  and a **solid orange square** with a fullscreen/expand glyph — all in one
  dark pill container with hairline dividers.

## Shot G — Everywhere scan, mid-flight (Map view, pins streaming in)

- Stop button now orange-red. Progress bar ~25% filled. `Scanning routes 38/167`.
- Results header: **`19` in orange + ` destinations found`** in cream bold.
  Mono subline: `CHI to everywhere · December 17, 2026`.
- **Sort pills row** (large, fully rounded, horizontally scrollable):
  `Cheapest` (active: solid orange, black text), `Earliest ⇅`, `Shortest`,
  `A–Z` (inactive: dark surface fill, muted text).
- **Price pins**: pill bubbles with a small tail, dark fill; border + price
  text coloured by the destination's cheapest class: **green = GoWild**
  ($15), **blue = Discount Den** ($31), **gold/yellow = Standard**
  (everything else: $170–$656). Whole dollars, no cents.

## Shot F — Route results + flight card EXPANDED (the details correction)

- Results header: **`18` orange + ` flights found`**; mono subline
  `CHI to DFW · December 17, 2026`. Sort pills: Cheapest / Earliest ⇅ /
  Shortest (A–Z presumably further right, cut off).
- **Collapsed card**: mono date top-left (`December 17, 2026`); top-right
  big price in the headline class colour (GoWild green `$53.80`), class caps
  under it (`GOWILD`, green), `Seats: 20+` in grey under that.
  - Times row: big departure time (`1:10 PM`), origin code under it (mono,
    muted); centre visual: **line — plane — line** with the connection code
    (`BWI`) under it and `18h 3m layover` in mono muted beneath; big arrival
    time (`12:50 PM`), destination code under, and **`+1 DAY` in pink-red
    mono** under the destination code when next-day.
  - Bottom row: clock icon + mono duration (`23h 40m`), then an **orange
    dot + `1 STOP` in orange caps** (connecting) — nonstop presumably
    green NONSTOP per earlier spec; right side: a square outline
    **chevron button** (collapse/expand toggle — shows `^` when expanded),
    a square outline **bell button**, and the **solid orange Book button**.
  - The expanded card's border reads orange-tinted (may be an
    expanded/featured state).
- **Expanded fare table = ROWS, not columns.** A bordered sub-panel with
  one row per class: left = class name in spaced caps muted (`GOWILD`,
  `DISCOUNT DEN`, `STANDARD`) with `Seats: 20+` in muted under it; right =
  the price, large, in the class colour (GoWild green `$53.80`, Den blue
  `$169.58`, Standard **cream** `$170.58`). **Every class row shows a seat
  count (`Seats: 20+`)** — per-class availability exists in their data.
- **FLIGHTS breakdown = per-leg segments.** Second bordered sub-panel:
  header row `FLIGHTS` (mono spaced caps) + total duration right
  (`23h 40m`, mono). Each leg row: `ORD to BWI` bold cream + right-aligned
  bold times `1:10 PM - 4:13 PM`; beneath, mono muted `Flight F9 4064` +
  right-aligned mono leg duration `2h 3m`. Between legs, a **layover band**:
  faint orange-tinted full-width row, orange mono caps
  `BWI LAYOVER 18H 3M`.

## Deltas from the addendum shots

11. **Fare details are rows with per-class seats** — our 3-column table and
    our "no per-class seat counts in the feed" claim are both wrong per
    this shot; the raw FlightData must be re-inspected before repeating it.
12. **FLIGHTS breakdown is per-leg** with layover bands — our single-row
    summary is wrong; legs exist in the feed (re-inspect).
13. **Centre route visual** on connecting cards: connection code + layover
    duration under the plane line; `+1 DAY` marker in pink-red.
14. **Selection chips** in filled fields (orange mono code chip + bold
    name, `+` / `×` affordances, multi-select in theirs).
15. **List/Map toggle** inside the form card; **map view** with class-
    coloured price pins and the control pill.
16. **Scanning state**: yellow Stop button, progress bar + `Scanning
    routes N/M`, `Scanning Frontier fares` headline, results streaming in.
17. **Results headers**: orange count + `destinations found` / `flights
    found`; mono route/date subline; **sort pills** Cheapest / Earliest /
    Shortest / A–Z (big rounded pills, not our small pill row).

---

# Addendum 2 — Alert dialog screenshot (Dec 16, 2026, 3:26 PM CT)

## Shot J — Alert dialog (opens from a flight card's bell)

A panel over the results (the expanded card shows behind it):

- **Title**: `Alert · ORD → DFW` — Barlow Condensed, cream, ~30px. Top-right:
  `✕` in a bordered square button.
- **WHAT TO WATCH** (mono caps muted label). Two radio cards:
  1. **Just this flight** — mono subline `F9 4064, F9 3787 · 1:10 PM`
     (the itinerary's flight numbers + departure time). Selected state:
     orange border, faint orange-brown tint fill, filled orange radio dot.
  2. **Any flight this route/day** — mono subline `ORD → DFW · 2026-12-17`.
     Unselected: hairline border, empty radio ring.
- **FARE TYPES** (mono caps muted label): three checkbox rows, each an
  **orange square checkbox** (black check) + cream label — `Standard`,
  `Discount Den`, `GoWild`, all checked by default.
- **MAX PRICE (USD)** mono label left + text input right, placeholder `Any`.
- **TRAVELERS** mono label + select-style box showing `1 traveler`
  (chevron glyph right).
- **EXPIRES** mono label + select-style box showing
  `Departure day (1:00 AM)`.
- **Footer** (right-aligned): `Cancel` muted text button + solid orange
  **`Create alert`** button (black text).

Wiring intent (owner-confirmed): Book on a card deep-links to Frontier's
site for that flight's route/date (ours already does — keep + verify).
The dialog replaces the card-bell trap flow; the standalone "+ Set a
trap" flow stays.

## Deltas vs our current build (what these shots prove wrong or missing)

1. **The calendar Nikhil kept pointing at is the date picker, not our Calendar tab.** Ours
   colours tiles by cheapest-GoWild price heat; theirs colours by booking window (green =
   today/tomorrow) and peak status (red). No prices anywhere on their tiles. Different
   concept, not just different styling.
2. **Peak rendering**: in-app peak = maroon tile + red border + pink-red text (the public
   widget's black/orange treatment does not carry into the app). Peak set around Christmas
   2026 is far longer than our `lib/peakDays.ts`: Dec 19–24 and Dec 26–Jan 2, with
   **Dec 25 explicitly not peak** and Dec 18 not peak.
3. **Scan Window control** (`1d` free; ±3d/±5d/±7d locked) sits inside the date picker —
   a flexible-dates search concept we don't have at all.
4. **Metros differ from ours**: LAA = LAX, ONT, **SNA**; BAY order OAK, SFO, SJC; CHI order
   MDW, ORD; names are "Bay Area / Chicago Area / Los Angeles Area / New York Area" with
   chips BAY / CHI / LAA / NYC. Plus the **Everywhere** row (dashed gold border, `ALL` chip)
   pinned atop the dropdown — our pickers have metros but no Everywhere entry styled like this.
5. **Pax selector** exists in their form (default 1). Ours silently fixes 1 adult.
6. **Filters summary row** under the Hunt button shows live state text (`All results`).
7. **Empty state** copy: `FEED IT A ROUTE.` in a big panel under the form.
8. **Header chrome**: GET THE APP pill + gift + hamburger; wordmark `FLY /GOWILD`.
9. **Text is warm cream**, confirming the visual-gate flag that our build renders too
   cold/white.
10. Depart default is **tomorrow** (Thu, Dec 17 selected on Wed Dec 16), and the selected
    tile is solid orange with a black number.
