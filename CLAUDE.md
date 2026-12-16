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
  number. Bottom-right: **Details is a dark button** ("Details" /
  "Hide details" + chevron), bell icon button, and **Book is a SOLID
  ORANGE button** (the public cards use a button; the earlier
  text-link reading came from a different surface). Details expands
  to "Fare details" (3 class columns; GoWild column green-tinted,
  "Seats: N"; Den/Standard show price only — Frontier's feed has no
  per-class seat counts) then "FLIGHTS" (route, flight no, times).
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
  marking (black tile, orange text, "Peak" tag) from
  `lib/peakDays.ts`. Peak source honesty: Dec 19–22, 2026 are
  verified peak by FlyGoWild's public widget; the other ranges are
  Frontier's recurring holiday peak windows, not per-date verified.
- **Metro groups now match FlyGoWild's published groupings**:
  New York (JFK, LGA), Washington/Baltimore (DCA, BWI), Chicago
  (ORD, MDW), Los Angeles (LAX, ONT), South Florida (MIA, FLL),
  San Francisco Bay Area (SFO, SJC, OAK), plus Dallas/Fort Worth
  (DFW, DAL) and Houston (IAH, HOU) from our airport list.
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
