# GoWild Board — handoff notes

Personal, single-user Frontier GoWild fare app. Live at
https://gowild-board.vercel.app (Vercel project `gowild-board`). It is a
Next.js 16 PWA: installable to an iPhone Home Screen, with Web Push alerts.
The owner will direct further coding; this file is the state as of
Dec 16, 2026, so a new session does not have to rediscover it.

## What the product is

Watches first ("traps" in the UI copy): the user saves a route + date +
max GoWild price, and gets a phone push when a qualifying seat opens.
Search, a month calendar, and an anywhere fare board exist to create
watches. Booking itself always happens on Frontier, in the user's own
logged-in account — this app never logs in to Frontier and never books.

Watch rules baked into the model (`lib/watchStore.ts`): `nonstopOnly`
(default true) and `departAfter` in minutes after midnight (default 510 =
8:30 AM, the owner's standing rule). A watch HIT may only come from
`source: "live"` data that passes those filters — seed/stale data must
never produce a HIT.

## Fare data (the fragile part — read before touching)

- Source: Frontier's public booking flow, server-side, no login.
  `GET booking.flyfrontier.com/Flight/InternalSelect?o1=..&d1=..&dd1=..`
  sets session cookies, then `/Flight/Select` returns HTML with embedded
  `FlightData` JSON (`goWildFare`, `goWildFareSeatsRemaining`,
  `standardFare`, Discount Den fare, legs/times). Parser: `lib/frontier.ts`.
- Frontier sits behind DataDome. Measured behavior: isolated fetches
  succeed in ~2s; sustained fetch velocity from one egress IP gets walled,
  and retries keep the wall hot. **Do not parallelize aggregate fetching.**
  Calendar/scan fetch fully serially, one live attempt per day/route per
  pass, with a global pacer enforcing seconds-wide gaps between starts.
  Parallelizing is what broke this app twice on Dec 16.
- Caching is the speed strategy: every successful fare is banked in a
  shared cache (memory + Vercel Blob under `farecache/`), shared across
  `/api/fares`, `/api/scan`, and `/api/calendar`, with
  stale-while-revalidate. Scan/calendar answer from banked data first
  (instant paint, honest `source`/`refreshing` labels) and refresh in the
  background. A route+date nobody has ever pulled still costs one slow
  live fetch; that is expected, not a bug.
- Honesty rule: responses always label their source (`live`, `stale`,
  `seed`, `error`, `mixed`). Never present stale/seed as live. Seed data
  (`lib/seed.ts`) is two real Dec 16, 2026 data points, labelled as such.

## Push and watches

- `POST /api/subscribe` stores the phone's PushSubscription (Vercel Blob
  under `subs/` when `BLOB_READ_WRITE_TOKEN` exists; env/memory fallbacks
  in `lib/pushStore.ts`). iOS Web Push only works after Add to Home
  Screen + in-app permission (iOS 16.4+).
- `POST /api/notify` requires header `x-notify-secret` matching
  `NOTIFY_SECRET`; sends via `web-push` with VAPID keys. A hit payload
  carrying origin/destination/date gets a Frontier booking deep link
  built server-side as the notification tap target.
- `GET/POST/DELETE /api/watches` — watches in Blob under `watches/`.
  Note: `@vercel/blob` retries up to 10x by default, which once made
  watch saves take 100–200s. Retries are capped in code
  (`VERCEL_BLOB_RETRIES=2`) and every Blob call has a 10s abort bound.
  Keep both.
- The polling loop that checks watches and calls `/api/notify` lives
  outside this repo (the owner's Muse runs it). This app exposes the
  watch list and the notify endpoint; it does not poll by itself.

## Environment variables (names only)

Values live in Vercel (production) and local `.env.local` (gitignored —
never commit it). `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
`VAPID_SUBJECT`, `NOTIFY_SECRET`, `BLOB_READ_WRITE_TOKEN`
(auto-provisioned with the Blob store), optional
`PUSH_SUBSCRIPTION_JSON`. Preview deployments do not inherit the
production-scoped VAPID/secret vars, so push returns "not configured"
on previews — expected, not a bug.

## UI

The UI/UX mirrors flygowild.com's RENDERED public design system (see
"DONE: FlyGoWild visual parity" below, as amended by "Dec 16 (later)
— browser-spec + owner-screenshot milestones"): **dark-first** —
near-black background (#0A0A0A), cream text, thin dark cards — Inter
+ Barlow Condensed display type, sticky blurred header, flight cards
in the public-spec anatomy / compact alert cards / price-dominant
destination tiles, fare-class colours (GoWild green / Discount Den
blue / Standard grey), solid orange CTAs with black text, mono
micro-labels, hunt-voice copy ("Your traps", "+ Set a trap"). Palette
tokens are in `app/globals.css` (dark is the default and only scheme).
Keep the owner's rules visible in defaults: nonstop, depart after
8:30 AM, $50 default watch cap.

## DONE: FlyGoWild visual parity (Dec 16, 2026 — two passes)

**Pass 1 (CSS-based clone) FAILED visual parity.** It rebuilt the
layout screen by screen against flygowild.com's public pages and its
compiled CSS — and shipped their LIGHT "paper" scheme (warm paper
background, pine/orange light tokens) because that is what the
compiled CSS described. A live browser side-by-side on Dec 16
(~1:53 PM CT) proved the rendered public face is a different system:
near-black background, cream text, huge condensed uppercase headlines,
orange CTAs with black text. CSS archaeology was not ground truth;
rendered pages are. Do not repeat that mistake — verify visual work
against the rendered site, not its stylesheets.

**Pass 2 (visual parity fix) matched the rendered public system:**

- **Dark-first theme**: the dark token set is now the `:root` default
  (bg #0A0A0A, cream #F2EEE3 text, surface #101010, subtle #232323
  borders, accent #FF5A1F with black on-accent text, GoWild green
  #4DD28A). No light scheme ships. Manifest + theme-color + app icons
  regenerated to match.
- **Display type**: section heads (traps, results statements, sheet
  and calendar titles) are Barlow Condensed, uppercase, large; the
  wordmark is stacked condensed ("GoWild" over letterspaced "Board").
- **Flight card = the reference's public pattern**: top line is the
  full date; large fare price coloured by class with "Seats: N" in
  GoWild green; ONE body sentence ("Departs 6:05 AM from ATL, arrives
  8:55 AM in LAX. Nonstop."); duration + stops + flight number in the
  statbar; actions are Details (chevron → fare table GoWild/Den/
  Standard + FLIGHTS breakdown), bell, and **Book as a text link**.
  The old big-times route row is gone from flight cards.
- **Overlap defect fixed**: the statbar forced `flex-wrap: nowrap`,
  so inside the narrower expanded-destination container the Details
  chevron overlapped the "Arrives …" stat at desktop widths. Stats
  and actions now wrap; the arrival date moved into the sentence and
  the segment details.
- **Destination tiles**: price is the hero; the destination code is a
  condensed name line under the fare, not the biggest element.
- **Calendar is a mode**: ONE-WAY / CALENDAR tabs in the search area
  (the month view previously existed only as an API + a panel under
  route results). Calendar mode needs a destination; with none picked
  it prompts for one. Picking a day returns to One-way for that date.
- **CTAs**: primary buttons are solid orange rectangles, black text,
  uppercase (`.btn-primary`, `.btn-cta`); Book in flight cards is the
  `.book-link` text link.

**Still unmirrored, by necessity**: FlyGoWild's logged-in app screens
(search internals, their calendar view, Scouty AI, map, multi-city)
are login-walled — a browser check confirms the gate, so those flows
cannot be traced; our versions follow the public structure and the
shared component language. Data-bound gaps also stand: our Frontier
feed has GoWild seat counts only (no per-class "At this price: N" for
Den/Standard), and per-leg segment rows are impossible (one itinerary
record per flight, combined flight numbers).

Hard constraints that were kept while doing it:

- Keep ALL existing functionality intact: instant-first loading
  (banked-cache paint + background refresh), watches/"traps", push
  alerts, the honest `source` labels, and the owner's baked-in defaults
  (nonstop only, depart after 8:30 AM, $50 default watch cap).
- Do not break the fare-data rules above — above all the DataDome
  serial-pacing rule: no parallel aggregate fetching, ever.
- Do not break the `/api` contracts (`/api/fares`, `/api/scan`,
  `/api/calendar`, `/api/watches`, `/api/subscribe`, `/api/notify`,
  `/api/vapid-public-key`) — response shapes and the `source` honesty
  labels stay as they are. Restyle the client; the data layer is not
  part of this task.
- No FlyGoWild name, logo, or brand marks, and no lifted long-form
  copy — match the UI/UX structure and behavior, keep this app's own
  name (GoWild Board).

## Working agreements and known limits

- Owner's process: publish each finished piece to production, run the
  full QA matrix once at the end against production. Test features
  before calling them done; the Dec 16 reviews in `reviews/` show why.
- Cold first scan of a never-pulled date can still take tens of seconds
  server-side; the client paints banked data first, so the user should
  not wait on it. Watch creation on a stone-cold instance once took
  ~95s (Blob cold path); warm saves are ~0.5s and QA could not
  reproduce the cold case. Watch for it.
- `npm run build` and `npm run lint` must pass. This is Next.js 16 —
  see `AGENTS.md` and read the bundled Next docs before writing code.

## Dec 16 (later) — browser-spec + owner-screenshot milestones

Two new sources of truth superseded pass 2 where they conflict: the
owner's FILTERS screenshot of the real (signed-in) app, and a
logged-out browser spec of the public pages. Changes shipped after
the escalation ("looks nothing like theirs — I want it to look
exact"):

- **The Hunt leads the home screen** (eyebrow "Frontier GoWild",
  huge condensed "The Hunt", mode tab pills, From/To panels, FILTERS
  button). The traps section moved BELOW the results — still a full
  first-class section with its own condensed head and "+ Set a trap"
  CTA; the Max GoWild price filter lives in the FILTERS sheet AND in
  the Filters button label when set. Neither was removed or buried.
- **Wordmark** is now inline like theirs: "GoWild" heavy cream +
  orange "/" + "Board" muted, single line.
- **Flight cards follow the PUBLIC card anatomy** (this overrules
  pass 2): date top-left (mono); top-right big class-coloured price,
  class label caps under it ("GOWILD" green / "DISCOUNT DEN" blue /
  "STANDARD" grey), "Seats: N" GREY under that; the middle is the
  times row — big bold departure/arrival times with codes beneath, a
  centre route line with a plane glyph and "NONSTOP" in green caps
  below it; the "Departs … arrives …" sentence is screen-reader text
  only. Bottom-left: clock + duration, green dot + NONSTOP, flight
  number. Bottom-right: a square outline chevron button, a square
  outline bell button (opens the Alert dialog, below), and **Book is
  a SOLID ORANGE button** deep-linking to Frontier for that exact
  flight (route/date/ADT). Details expands to a fare table of ROWS
  (per class: caps name + "Seats: N" beneath, class-coloured price
  right) then a per-leg "FLIGHTS" breakdown with orange layover
  bands. Seat counts come from Frontier's raw per-class fields
  (`standardFareSeatsRemaining` / `discountDenFareSeatsRemaining` /
  `goWildFareSeatsRemaining`, "N Seat(s) Left!" strings); a null
  field renders as "Seats: 20+" — the FlyGoWild convention, verified
  against their ORD→DFW card (F9 4064+3787, all three fields null).
- **FILTERS sheet** (bottom sheet, mirrors the screenshot): Fares
  segmented control (Standard grey / Discount Den blue tint / GoWild
  green tint — results must offer at least one selected class),
  Nonstop only switch, Departure + Arrival dual-thumb time windows
  (orange track, white knobs), Max GoWild price slider, Clear all.
  Filter state persists; the old chip panel is gone.
- **Mode tabs are all real modes** (never decorative): One-way,
  DayTripper (same-day round-trip pairings — return must leave ≥45
  min after the outbound lands; combined GoWild total + ground time
  + per-leg Book), Route Finder (the everywhere board filtered to
  routes with GoWild), Calendar, Multi-City (2–4 leg chain builder;
  serial per-leg pulls; best pick per leg + combined total), Sports
  (see below). Scouty (their AI natural-language mode) is NOT built —
  it was not in the owner's mode list.
- **Calendar heat coding, two layers**: green family = GoWild
  available (intensity by cheapest price), RED = flights run but no
  GoWild seats, grey = unchecked / no flights / past; PLUS peak-day
  marking (maroon tile, red border, pink-red number — the in-app
  FlyGoWild rendering) from `lib/peakDays.ts`.
- **Peak days are Frontier's OFFICIAL published list** (Dec 16,
  2026 rebuild): `lib/peakDays.ts` carries the verbatim 2026–2028
  ranges from Frontier's own GoWild Pass page
  (https://www.flyfrontier.com/deals/gowild-pass, "What are the
  peak-day dates?"). December 2026 cross-checked against the
  owner's FlyGoWild date-picker screenshot: EXACT match (peak
  Dec 19–24 + Dec 26–Jan 2; Dec 18 and Dec 25 not peak). One known
  Frontier-internal discrepancy: the pass page lists Mar 19–21,
  2027 while Frontier's terms list Mar 20–21 — the pass page is
  used (it matches FlyGoWild's call).
- **Metro groups now match FlyGoWild's published groupings**:
  New York Area (JFK, LGA), Washington/Baltimore (DCA, BWI),
  Chicago Area (MDW, ORD), Los Angeles Area (LAX, ONT, SNA — code
  `LAA`; the pre-parity `QLA` code is aliased via
  `LEGACY_METRO_ALIASES`), South Florida (MIA, FLL), Bay Area
  (OAK, SFO, SJC), plus Dallas/Fort Worth (DFW, DAL) and Houston
  (IAH, HOU) from our airport list.
- **THE HUNT form (Dec 16 parity rebuild)**: one card — eyebrow
  "FRONTIER FARE HUNT", condensed "THE HUNT" heading, mode tabs in
  a dark pill container, From/To fields with selection chips
  (orange mono code + bold cream name, `+` reopens the dropdown,
  `×` clears; multi-select plumbing is DEFERRED — chips are
  faithful for single selections), swap square on the From/To
  seam, Depart + Pax row, solid orange Hunt button, Filters
  summary row (live summary text), List/Map toggle. One-way
  searches run ONLY on Hunt press against a snapshot
  (`app/useHunt.ts` — hunt state, progressive serial loading with
  a stoppable "Scanning routes N/M" progress state, yellow Stop
  button); other modes keep their live-form loading. Empty state:
  "FEED IT A ROUTE."
- **Date picker = the calendar** (FlyGoWild semantics): Depart
  opens a popover month grid — past dim; TODAY & TOMORROW dark
  green tile + bright-green number ("BOOKABLE NOW"); SELECTED
  solid orange tile + black number (overrides green); PEAK maroon
  tile + red border + pink-red number; NO prices on tiles. Below
  the grid a FUNCTIONAL scan-window row (1d / ±3d / ±5d / ±7d):
  a window hunt loads the neighbouring dates serially and groups
  results by date. The separate Calendar tab keeps price-heat
  tiles + the same peak layer.
- **Airport dropdown**: inline panel under the tapped field —
  pinned "Everywhere" row (dashed gold border, ALL chip), Area
  rows ("Chicago Area", mono member codes, code chip), then
  individual airports, with a search box. Destination Everywhere
  = the Anywhere board; origin Everywhere = that airport's board.
- **Map view**: List/Map toggle in the form card. Leaflet +
  Esri World Dark Gray Canvas tiles (Base + Reference overlay;
  `app/MapBoard.tsx`, dynamically imported, ssr off — CARTO's CDN
  was dropped in fix round 2, see below); price pins coloured by the destination's
  cheapest class (green GoWild / blue Den / gold Standard) using
  the scan entries' `bestGoWild`/`bestDen`/`bestCash`; controls
  top-right (+/−, orange compass = refit, orange fullscreen);
  pin tap switches to List with that destination expanded.
  Coordinates in `AIRPORT_COORDS` (`lib/airports.ts`).
- **Alert dialog** (from a flight card's bell): scope = "Just
  this flight" (flight numbers + date) or "Any flight this
  route/day"; fare-type checkboxes (Standard/Den/GoWild, all on
  by default); Max price (empty = any); Travelers 1–6; Expires
  (default departure day 01:00 in the origin's timezone). Stored
  via the extended backward-compatible watch schema
  (`scope`/`flightNumbers`/`fareTypes`/`anyPrice`/`travelers`/
  `expiresAt` in `lib/watchStore.ts`); the in-app checker
  (`app/useWatches.ts`) honours all of it, hits still require
  `source === "live"`. The standalone "+ Set a trap" flow and its
  standing defaults ($50, nonstop, ≥8:30 AM) are unchanged. NOTE:
  the external push poller still evaluates classic fields only
  (GoWild ≤ maxPrice on the primary pair) — dialog alerts with
  other fare types or flight scope are honoured in-app and
  degrade to the classic approximation for push.
- **Pax (ADT) is REAL**: Frontier's feed honours ADT — fares are
  per-person, availability is party-size aware (verified Dec 16:
  ADT=2 changed seat buckets and prices on MCO→SJU). ADT is wired
  through the fare fetch, the fare-cache keys (ADT=1 keeps the
  legacy key; ADT>1 appends `-a${adt}`), /api/fares + /api/scan +
  /api/calendar, and the booking deep link. Watches default to
  ADT=1; alert-dialog travelers override per watch.
- **Warm cream text**: primary text token is `#F4F0E6`, muted
  `#9A958A` (the earlier build rendered too cold/white).
- **Page-size deploy cap**: `app/page.tsx` must stay under ~97KB
  raw (the file-based deploy CLI caps a single argument at
  131,072 bytes ≈ 97.8KB of base64'd file). Extracted engines
  live in `app/useWatches.ts` and `app/useHunt.ts`; shared UI in
  `app/components.tsx`, types in `app/types.ts`, pure helpers in
  `app/helpers.ts`.
- **Sports data**: `/api/games` proxies ESPN's public scoreboard API
  (free, no key; NBA/NFL/MLB/NHL; 10-min server cache; honest
  `source:"error"` + empty list on failure — never fabricated games).
  Picking a game maps the venue city to candidate places
  (`gamePlaces` in `app/helpers.ts`, stadium suburbs included) and
  keeps flights landing ≥45 min before tip-off, venue-local
  (per-place timezones in `PLACE_TZ`). Verified live from production
  Dec 16, 2026.
- **Stale-view report (Dec 16)**: the owner reported production
  "still shows the old light build" after the dark theme shipped.
  Verified: production serves the dark build (live CSS carries
  `--bg:#0a0a0a`); `public/sw.js` does NO caching (pass-through fetch,
  skipWaiting, clients.claim), so nothing pins a client to an old
  build server-side. A stuck view is a pre-dark page held in memory
  by the phone's PWA — a full close/reopen loads the current build.

## Dec 16 (evening) — rendered-verification fix pass

A rendered browser check of production (Dec 16, 5:11 PM CT) after the
parity rebuild found 10 defects; root causes and fixes:

- **Per-leg breakdown missing + "NONSTOP" centre label on 1-stop
  cards**: the fare bank held entries written by the pre-M2 parser,
  which had no `segments`. The card fell back to one combined row and
  the centre label defaulted to "Nonstop". Fix: `lib/frontier.ts`
  treats any banked entry whose flights lack `segments` as legacy —
  never fresh, always served stale with background revalidation
  (`isLegacyBankEntry`, in both `fetchRouteCached` and
  `peekRouteCache`, so scan/calendar revalidate them too). Client
  hardening in `FlightCard`: the connection code falls back to
  Frontier's own `stopsText` ("1 Stop BWI"), and the centre label can
  only say Nonstop when `stops === 0`.
- **Durations wrapped modulo 24h**: Frontier formats >24h itineraries
  as "1 day(s) 3 hrs 47 min"; `durationMinutes` ignored the day
  component (27h47m rendered "3h 47m"). It now counts days.
- **Blank-price cards**: Frontier genuinely returns some itineraries
  with ALL fare fields null (verified live: F9 2205+1973 ORD→DFW,
  F9 2292+3097 MDW→DFW, Dec 17 2026). `FlightCard` renders an
  explicit "No fares returned" headline state — never a blank block,
  never an invented price.
- **Map view dead on route searches**: `MapBoard` was only wired into
  the Everywhere board branch; the route-results section ignored
  `resultView`. Route mode now synthesizes one pin entry per actual
  destination airport (cheapest per class across its flights) and
  swaps list ↔ map on the toggle. Leaflet itself was never the
  problem (its CSS chunk was bundled all along).
- **Hunt form not a single card**: `.panel` is transparent by design
  and `.hunt-card` had no rule of its own, so the field groups read as
  separate stacked panels. `.hunt-card` now carries the enclosing
  card (surface bg, 1px border, 14px radius, padding).
- **Standard fare price colour**: `--std` was the accent orange-red;
  spec is cream — `--std` is now `#F4F0E6`.
- **Cream-text audit**: every text rule in source AND in the served
  production bundle resolves to `--text: #F4F0E6` / `--muted:
  #9A958A`; there is exactly one `--text` definition and no competing
  cold-white/grey text rule anywhere (bundle grep evidence, Dec 16
  evening). No code change was needed beyond `--std`.
- **Depart default**: fresh state defaults to tomorrow (initial
  `useState` = today+1; production SSR HTML shows "Thu, Dec 17" on
  Dec 16). A checker seeing Dec 18 was seeing their own persisted
  `gowild-board-ui-v1` localStorage from an earlier session — the
  restore effect applies any stored date ≥ today. Behaviour left
  as-is, deliberately.
- **Peak tile border**: `.dp-cell.peak` / `.dp-swatch.peak` gained an
  inset box-shadow ring in `#7A2436` so the border reads at spec
  weight.

### Fix round 2 (Dec 16, later evening — rendered re-check, 6:11 PM CT)

Two defects survived the fix pass above:

- **Map basemap was CARTO watermark tiles**: basemaps.cartocdn.com
  (and its legacy Fastly mirror) now answers EVERY tile request with
  the same 2513-byte "API KEY REQUIRED carto.com/basemaps/api/key"
  placeholder PNG — verified from the sandbox across zooms/coords,
  with/without Referer and browser UA. The endpoint is keyed in
  practice despite the keyless-looking URL. `MapBoard` now uses the
  keyless Esri World Dark Gray Canvas (Base + Reference overlay,
  `server.arcgisonline.com`, tile order z/y/x, maxNativeZoom 16).
- **Per-leg breakdown still missing in the metro Hunt flow**: the
  ORD→DFW 2026-12-17 bank entry was legacy (no `segments`) and the
  stale-while-revalidate path kept serving it — the fire-and-forget
  revalidation was never registered with `after()`, so Vercel froze
  it at response end and the bank never healed (a blocking `fresh=1`
  fetch healed it instantly, proving the parser/feed were fine).
  `fetchRouteCached` now heals a legacy entry INLINE with a deduped
  blocking fetch (legacy copy only as a failure fallback), and the
  ordinary stale-path revalidation is registered with `after()`.

## Pre-warm crawler

FlyGoWild is fast because it serves a pre-crawled database. Our bank
used to fill only on demand; `/api/warm` (`app/api/warm/route.ts`)
pre-fills it continuously.

- **Queue** (priority order): (A) owner origins DFW/ORD/MDW → all
  scan destinations, today..+2; (B) same origins +3..+7; (C) hub
  origins DEN/ATL/MCO/LAS/PHX 0..+2 then +3..+7; (D) all origins
  +8..+14. Tier A and the rest rotate via separate cursors persisted
  in Blob `warmstate/state.json`, so coverage spreads across runs
  instead of re-warming the queue head forever.
- **Cadence**: the endpoint is queue-driven and idempotent — call it
  every ~10 minutes. Vercel Cron is configured NOWHERE: the project's
  Hobby plan rejects sub-daily cron expressions at deploy time
  (`cron_jobs_limits_reached`), so the cadence must come from an
  external caller (our own cron hitting the endpoint with the
  secret). If the project moves to Pro, a `vercel.json` crons entry
  for `/api/warm` at `*/10 * * * *` works as-is.
- **Pacing/backoff**: all fetching goes through the serial pacer via
  `fetchRouteCached` (≥3s gaps, 1 attempt, 15s budget). Per run:
  ≤16 fetches (tier A gets 10), 42s deadline, maxDuration 60. Items
  banked <5 min ago are skipped. 3 consecutive failures (incl.
  forced-fetch-fell-back-to-stale) abort the run early — never push
  through a DataDome wall.
- **Auth**: header `x-warm-secret` matching `WARM_SECRET` (falls back
  to `NOTIFY_SECRET`), or Vercel's `CRON_SECRET` bearer / cron
  header. Values live in `.env.local` / Vercel env — names only in
  docs, never values. 503 when no secret is configured, 401 when
  wrong.
- **Health**: POST the endpoint and read the JSON summary
  (processed/skippedFresh/warmed/failed/aborted + cursors), or read
  the `warmstate/state.json` Blob (lastRunAt + lastSummary).

## Layout

- `app/page.tsx` — Home (state, loaders, sections) — the client was
  split Dec 16 because the single file outgrew the deploy tooling's
  per-file upload cap (~98 KB): shared types in `app/types.ts`, pure
  helpers in `app/helpers.ts`, presentational components in
  `app/components.tsx`. Keep files comfortably under the cap.
- `app/api/fares|scan|calendar/route.ts` — fare endpoints
- `app/api/warm/route.ts` — pre-warm crawler endpoint (see above)
- `app/api/games/route.ts` — ESPN sports schedule proxy (Sports mode)
- `app/api/watches|subscribe|notify|vapid-public-key/route.ts`
- `lib/frontier.ts` — Frontier fetch, parser, pacer, shared fare cache
- `lib/watchStore.ts`, `lib/pushStore.ts`, `lib/airports.ts`,
  `lib/dates.ts`, `lib/seed.ts`, `lib/peakDays.ts`
- `public/sw.js`, `public/manifest.webmanifest`, `public/icons/`
  (icons regenerable via `scripts/gen-icons.mjs`)
- `reviews/` — Dec 16, 2026 design, UX, and QA reports

## Dec 16 (night) — full parity rebuild vs the LIVE app

A signed-in walk of the real FlyGoWild app (specs/flygowild-live-app-
spec-2026-12-16.md) replaced the screenshot spec as ground truth; the
gap list is specs/parity-gaps-2026-12-16.md and the run log is
reviews/parity-rebuild-log-2026-12-16.md. Shipped that night, in order:
M1 fare-variant accumulation in the bank + fare-row board + By city/All
flights; Blob-budget consolidation (farecache2/ — one doc per
origin+date; legacy farecache/ is read-only fallback; list() removed
from hot paths; skip-unchanged writes); M2 full 95-airport catalogue
with regions + their 6 Areas (LA's badge is "LAX", internal code stays
LAA; DFX/HTX still expand but aren't in the dropdown) + full-coverage
scan (every origin walks the whole catalogue, curated order first);
M3 date-picker semantics (bookable today..+10, peak = corner triangle
in-window / solid pink out-of-window, selected number white, popover
stays open on select); M4 multi-select places + Pax 1–9 popover +
fresh loads no longer restore From/To; M5 "Trap this fare" dialog
($1 stepper prefilled at the tapped fare; standalone trap sheet and
its owner defaults unchanged); M6 DayTripper discovery (From-only,
Leave/Back-by, pairs banked fares serially); M7 weather chips
(/api/weather → Open-Meteo, honest nulls); M8 app shell (hamburger nav;
Alerts = "Air Traffic Control" with the traps list moved there;
History = "THE LOG", localStorage, tap replays a hunt; Profile with
search defaults incl. home-airport prefill and Show-weather, local
hunts-today counter, no fake plan limits); M9 map pin bottom sheet +
price-based pin colours (Esri tiles stay); themes (6 presets in
Profile > Appearance, token-completeness checked; default tokens
unchanged). NOT built: onboarding flow, Scouty. The fare warmer's
driver cron is OFF by owner order (Dec 16 ~7:46 PM CT) — do not
restart it; the bank ages between hunts and labels say so. Blob free
tier still doesn't fit 5-minute watch polling (see the log's Blob
entry) — cadence/plan calls are the owner's. page.tsx is at the
deploy cap (~97 KB): extract before adding anything to it.
