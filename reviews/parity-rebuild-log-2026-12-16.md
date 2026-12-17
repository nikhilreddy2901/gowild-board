# Parity rebuild log — Dec 16, 2026 (evening)

Order (Nikhil, ~7:34 PM CT): rebuild GoWild Board to 100% parity with the
live FlyGoWild app, pixels included. Process rule: publish each finished
milestone straight to production, QA once at the end against production.
Never publish a build local checks show is broken.

Ground truth: `specs/flygowild-live-app-spec-2026-12-16.md` +
`specs/parity-gaps-2026-12-16.md` + the timed speed/network addendum
(7:30–7:34 PM CT). Deliberate non-gaps (brand marks, source-honesty
labels, owner watch defaults, unlocked scan windows) are NOT "fixed".
Deliberate deviation per addendum: FlyGoWild's own mode tablist renders
blank at 540px (their bug) — our tab labels stay visible.

Baseline: local git HEAD `3d63f1a` = production `dpl_4Fp9NEpTiZcPa76aSePVAwcrzsEo`.
Baseline `npm run build` green before any changes. Deploy = file-based
Vercel flow (`.deploy.py`: upload changed files by SHA1, create_deployment
with sha refs, poll to READY, verify production after).

## Milestones

- [x] M1 Results model (destination grouping, fare-variant rows, sold-out
      variants, By city / All flights, Details timeline) — shipped
      `dpl_5mumF8TjsEE3uBLUqgWPsZUs9Jpm`, verified live (see Entries)
- [x] Blob budget (owner resource alert, Dec 16 ~7:46 PM CT: devs-306d at
      75% of the 10,000/mo free Blob Simple Requests) — shipped
      `dpl_3BbDcLzKKKDCcr4ZpnzWu7gg4UD1`; audit + verdict in Entries.
      HEADLINE: trimmed code still does NOT fit the free tier at 5-min
      watch polling — the constraint is now polling frequency, not waste.
- [x] M2 Coverage + catalogue (95 airports w/ region labels, Areas = their
      6 in order, origin area excluded from To, warmer/scan full coverage) —
      shipped `dpl_CRf3rzzwYjuFTsgXSHrVdN5ARRX1`, verified live (FAR, an
      origin with zero previous coverage, now scans the full catalogue)
- [x] M3 Calendar semantics (today→+10 bookable, peak corner triangle,
      selected number white, their legend) — shipped
      `dpl_Dp6qeCY8urL7ysh7PUWQSfdP4cU1`, verified live (`.dp-peak-tri`
      and orange `.depart-value` in the production CSS)
- [x] M4 Multi-select fields + Pax 1–9 popover (fresh load does not restore
      From/To; List/Map toggle only once results exist) — shipped
      `dpl_JAzmBTWqFJHRkcUXc6CPvzXFpkFt`, verified live (Pax popover CSS +
      "passenger" wording served; /api/fares accepts ADT=9)
- [x] M5 Trap dialog ("Trap this fare", $1 stepper prefilled, push delivery)
      — shipped `dpl_GBm1FYTUSHGtLdy37JVinmqkATz1`, verified live
      (trap modal styles in the production CSS)
- [x] M6 DayTripper discovery (From-only, Return Same/Next, Leave, Back by)
      — shipped `dpl_3WgLJwmj8HpbJrs26qfJ7oxSn4uD`, verified live
      (DayTripper field styles in the production CSS)
- [x] M7 Weather chips (keyless source) — shipped
      `dpl_FivfwDoaDmEEDVS4oUnQWbBni83H`, verified live (production
      /api/weather returns real Open-Meteo data: ATL H48° L34°,
      BWI H47° L32° for Dec 18)
- [x] M8 App shell (hamburger nav, Alerts "Air Traffic Control" + check-
      frequency card, History "THE LOG", Profile/settings + usage rows,
      local hunts counter) — shipped `dpl_5vpNMrAc9ttWtcqpmsbB778CvrCt`,
      verified live (shell CSS + "Air Traffic Control" / "THE LOG" /
      "Midnight window" strings in the production JS)
- [x] M9 Map pin bottom sheet (Esri tiles kept — vendor difference flagged)
      — shipped `dpl_HpQ3MwAYBc8E8PenU7KbLGHXwgn7`, verified live
      (`.map-sheet` + `.pin-teal` in the production CSS)
- [ ] End QA pass against production
- [x] Themes (conditional item; M1–M9 landed cleanly) — shipped
      `dpl_Gh6wAuXSvGHBXxhZ6mKFttJLmgjG`, verified live (all preset
      blocks in the production CSS, pre-paint script served)
- [ ] Onboarding (3-step first-run flow) — LEFT REMAINING, see Entries

## Entries

- **Owner-flagged micro-fix (Dec 16, ~7:42 PM CT)**: "Even our very first
  page, the bi directional arrow beside from and to itself is wrong lol" —
  the Hunt form swap control. Audit vs spec §1: glyph already vertical ⇅
  and position already right-edge/seam-centred, but the button is 52×52
  (theirs ~40×40) with 76px field padding, and swap disables unless a
  destination is set. Fix folded into the M1 worker's run (the form files
  are open there): 40×40 square, ~58px padding, swap enabled when either
  side has a selection. Ships with the M1 deploy; M4 must keep swap
  exchanging full multi-select chip sets.

- **M1 SHIPPED (Dec 16, ~7:47 PM CT)** — commit `aff317d`, deployment
  `dpl_5mumF8TjsEE3uBLUqgWPsZUs9Jpm` (READY, production). Verified live:
  production CSS carries `.swap-square` at 40×40/radius 10 (the
  owner-flagged fix), `.board-toggle` + fare-row styles present,
  /api/fares ORD→ATL 2026-12-17 answers in the normal shape. Fare-variant
  accumulation is live in the bank merge (fetchDeduped); variants accrue
  as routes re-fetch at new prices. Lint note: `npm run lint` reports 8
  errors / 8 warnings, ALL pre-existing at baseline HEAD (9/8 before M1;
  M1 introduced zero new problems and removed one). Build green.

- **WARMER SHUT DOWN (owner order, Dec 16 ~7:46 PM CT)**: the
  `gowild-board-warmer-driver` cron is disabled by the owner and stays
  off until he says otherwise — do NOT restart, re-enable, or recreate
  it under another name. Consequences: the fare bank no longer refreshes
  in the background and ages between user hunts; hunts keep their
  graceful cold/stale behaviour (instant banked paint + honest labels +
  on-demand serial live fetch inside user-triggered requests, which
  stays allowed). When warming is eventually restarted it must be the
  Blob-trimmed version (see Blob budget item).

- **Blob budget work item added (owner resource alert, Dec 16 ~7:46 PM
  CT)**: devs-306d is at 75% of the free-tier Blob Simple Requests
  allowance (10,000 ops/month). Audit + op cuts land before/with M2 —
  M2's coverage expansion would otherwise multiply farecache traffic.
  No plan changes; if the trimmed architecture still can't fit the free
  tier at M2 coverage, that gets reported with a projected overage for
  the owner's decision.

- **Blob budget SHIPPED (Dec 16, ~7:56 PM CT)** — commit `4f24531`,
  deployment `dpl_3BbDcLzKKKDCcr4ZpnzWu7gg4UD1` (READY, production;
  verified: /api/fares and /api/scan answer from the bank under the
  consolidated cache). Cuts landed: farecache consolidated to one doc
  per origin+date (`farecache2/`), legacy docs read-only fallback with
  negative-cached misses, skip-unchanged writes, list() removed from
  warmer state + watch/push delete paths (enumerations kept behind 60s
  in-memory snapshots). Per-flow ops: cold banked hunt 100 reads → 2;
  warmer run worst case ~9,963 → ~259; watch check ~5 → ~3. VERDICT
  (worker's audit, appended below in full): even trimmed, Scenario A
  (warmer OFF, 5-min watch polling) projects ~30,600 ops/month vs the
  10,000 cap — the watch poll alone floors at ~17,300/month. ~15-min
  polling would land ~8,000–9,000/month, inside the cap. Warmer at
  10-min cadence is categorically over (~108,000/month of warmer
  traffic alone). Cadence/plan decisions are the owner's; nothing was
  upgraded or re-cadenced by the rebuild.

- **M2 SHIPPED (Dec 16, ~8:05 PM CT)** — commit `cec07cb`, deployment
  `dpl_CRf3rzzwYjuFTsgXSHrVdN5ARRX1` (READY, production). Verified live:
  /api/scan for FAR (no curated list before M2) now walks the full
  94-destination catalogue (2 banked entries at first check, 89 pending
  and background-revalidating serially); ORD likewise covers 94.
  Catalogue = 95 airports (the spec-grounded prep table's actual row
  count) with region labels; Areas = BAY/CHI/LAA(badge "LAX")/NYC/SFL/
  WAS in FlyGoWild's order; DFX/HTX remain functional for stored
  watches but leave the dropdown. Warmer queue inherits full coverage
  (tier A 846 items, total ~11,280) with per-run caps unchanged; the
  warmer stays OFF by owner order. ADT clamps raised to 9 across the
  fare APIs. page.tsx shrank to 95,365 bytes via constants extraction.

- **M3 SHIPPED (Dec 16, ~8:24 PM CT)** — commit `a1fbb8a`, deployment
  `dpl_Dp6qeCY8urL7ysh7PUWQSfdP4cU1` (READY, production). DatePicker now:
  bookable = today..+10 green; peak in-window = green + pink corner
  triangle; peak out-of-window = solid pink, dark text; selected =
  orange with white bold number; adjacent-month greyed numbers; centred
  month header; "Su Mo Tu We Th Fr Sa"; legend "Bookable now (today–10
  days)" / "Peak Day"; popover stays open on (re-)selection; Depart
  value orange. CalendarPanel got the same peak overlay split. Peak
  DATA unchanged (Frontier official list). One deviation kept from
  before: the popover has no outside-tap/Escape dismissal (only the
  Depart toggle closes it) — small follow-up candidate.

- **M4 SHIPPED (Dec 16, ~8:40 PM CT)** — commit `835a18e`, deployment
  `dpl_JAzmBTWqFJHRkcUXc6CPvzXFpkFt` (READY, production). Multi-select
  is real: each side holds a list of places (Everywhere exclusive),
  chips carry per-selection ×, "+" reopens the dropdown in add mode,
  swap exchanges the lists wholesale, and hunts resolve the lists
  serially (board = merged scans across origin airports; route = all
  origin×destination pairs, flights tagged with actual airports). Pax
  is now the 1–9 popover ("1 passenger"). Fresh loads start with both
  fields empty (Depart/Pax still restore; origin/destination no longer
  persist), Hunt stays grey until the mode's selections exist, and the
  List/Map toggle renders only once results exist. page.tsx down to
  93,920 bytes via extraction of header/tabs/scanning components.

- **M5 SHIPPED (Dec 16, ~8:52 PM CT)** — commit `d5bb2c2`, deployment
  `dpl_GBm1FYTUSHGtLdy37JVinmqkATz1` (READY, production). The card-bell
  dialog is now "Trap this fare": route + fare lines, "Watch price"
  checkbox with a live "drops below $X" sub-label, "Alert me below"
  $1-stepper prefilled at the tapped fare's price (cheapest-class
  fallback when the tapped class is sold out; Set trap disabled when a
  flight has no fares at all), one honest delivery row (Web push · This
  device — no fake Email/Discord), Cancel / Set trap footer. Creation
  rides the existing watch schema (flight scope, tapped class only,
  Pax as travelers, departure-day 01:00 expiry); the standalone trap
  sheet with the owner's defaults is untouched.

- **M6 SHIPPED (Dec 16, ~9:05 PM CT)** — commit `4a66ee0`, deployment
  `dpl_3WgLJwmj8HpbJrs26qfJ7oxSn4uD` (READY, production). DayTripper is
  now discovery: From-only form (To + swap hidden), Return Same/Next,
  Leave window (default 5 AM–12 PM, clearable), Back by (default 2 AM,
  +1d marker with Next, clearable), shape persisted. The engine takes
  candidates from the board scan, then serially pairs banked outbound +
  return fares (≥45 min ground rule; Leave/Back-by on airport-local
  clock times; Next-day returns pair on real instants). Results stream
  in destination-grouped with combined totals and per-pair Book links;
  unbanked destinations fill in on later looks via the existing
  background revalidation — no new fetch path was added.

- **M7 SHIPPED (Dec 16, ~9:14 PM CT)** — commit `a8dc021`, deployment
  `dpl_FivfwDoaDmEEDVS4oUnQWbBni83H` (READY, production). Weather chips
  ride a new /api/weather route proxying Open-Meteo (keyless, one
  batched call per date+code-set, ~3h server cache, honest
  source:"error" + nulls on any failure — chips simply don't render
  when there's no data). The client fetches once after fares paint,
  deduped three ways; the chip is the spec's dark-green outline pill
  ("H 47° L 32°") at the card's top-right. A SHOW_WEATHER gate is
  wired for M8's settings toggle.

- **M8 SHIPPED (Dec 16, ~9:38 PM CT)** — commit `e95efca`, deployment
  `dpl_5vpNMrAc9ttWtcqpmsbB778CvrCt` (READY, production). The app is
  now a shell: hamburger → right slide-in nav (Search / Alerts /
  History / Profile tiles); Alerts view carries "Air Traffic Control",
  the traps list (moved out of Search), the check-frequency card
  (15-min regular, 3-min midnight window) and a How-it-works card;
  History is "THE LOG" — hunts recorded locally (90-day prune, 40 cap),
  tap an entry to replay it; Profile holds the local usage rows
  (hunts today counted locally — no fake cap), search defaults
  (default List/Map view, home-airport prefill, GoWild-only /
  nonstop-only / Show-weather toggles — weather now wired to M7's
  gates) and an honest notifications card (Web push real; Email /
  Discord shown "Not connected", no fake flows). Lint improved to
  4 errors / 6 warnings (extraction removed two baseline errors).

- **M9 SHIPPED (Dec 16, ~9:44 PM CT)** — commit `02977ef`, deployment
  `dpl_HpQ3MwAYBc8E8PenU7KbLGHXwgn7` (READY, production).

- **Themes SHIPPED (Dec 16, ~9:57 PM CT)** — commit `37ca594`,
  deployment `dpl_Gh6wAuXSvGHBXxhZ6mKFttJLmgjG` (READY, production).
  Six presets (FGW default, FGW Light with a full 36-token light set,
  Evergreen, Redeye, Golden Hour, Custom with accent swatches +
  dark/light scheme) live in Profile > Appearance; the token-
  completeness check passes for all 7 configurations (every referenced
  variable resolves under every theme); the default theme's token
  values are byte-identical to before. Known static: manifest
  theme-color stays dark; a few hardcoded non-token colours (peak
  tiles, map background) don't flip under light themes.

- **Onboarding — remaining, deliberately**: the reference's 3-step
  first-run flow (theme → home airport → theme) plus its Scouty
  announcement were not built. The theme and home-airport choices it
  collects both exist in Profile (Appearance + Search defaults), the
  Scouty step is a non-gap (no Scouty), and the owner runs an installed
  PWA that would never see a first-run flow again. Rebuild it only if
  the owner asks.

- **END QA (Dec 16, ~9:50–10:00 PM CT, against production
  `dpl_Gh6wAuXSvGHBXxhZ6mKFttJLmgjG` and the M9 build before it)**:
  - Bundle sweep: "Trap this fare", "Set trap", "ALERT ME BELOW",
    "Watch price", "Bookable now (today–10 days)", "Every Frontier
    route", "By city", "All flights", "Sold out", "Air Traffic
    Control", "THE LOG", "Midnight window", "Back by", "Web push" all
    present in the served JS; `.swap-square` 40×40, `.dp-peak-tri`,
    orange `.depart-value`, `.weather-chip`, `.trap-sheet`,
    `.map-sheet`, `.pin-teal`, theme blocks all present in served CSS.
  - Data: /api/fares ORD→DFW 2026-12-18 returns F9 3241 at 3:57 PM →
    6:52 PM, cash $152.98, GoWild null (matches the evening's observed
    blinked-out state), segments + variants attached; ORD→ATL Dec 17:
    21/21 flights carry segments AND accumulated variants.
    /api/calendar ORD→DFW Dec 2026: 31 days, Dec 18 bestGoWild $134.58
    "3 Seats Left!" (a connecting option — the nonstop shows none).
    /api/weather returns real Open-Meteo values. /api/watches answers
    from the Blob store. ADT=9 accepted by /api/fares.
  - Honesty spot-check: fare responses label themselves stale while
    the bank ages with the warmer off — labels working as designed.
  - Not render-verified (no browser in the coordinator's toolset):
    pixel-level layout on the phone — the owner's eyes remain the
    final check, as with every prior round.
  open a bottom sheet over the map: destination + region, weather chip,
  best flight's times/numbers/duration/seats (loaded through the
  existing expansion loader; degraded state shows the scan headline
  price only, never invented details), class-named whole-dollar price
  row, bell (appears once a real flight is loaded) into Trap-this-fare,
  Book deep link, and "View flights" preserving the old jump-to-list.
  Pin colours are price-based (cheapest quartile teal #2FD4C4, rest
  olive-gold #C2A83B, origin orange), prices rounded to whole dollars.
  Esri/Leaflet unchanged — tile vendor remains the documented
  difference from their Google Maps. NOTE: page.tsx is now 96,964 raw
  bytes — effectively at the deploy cap; any future page.tsx work must
  extract first.

- **Blob budget (Dec 16, 2026, evening — audit + cuts, committed locally, NOT deployed)**: Counting convention: 1 op = one Blob SDK call (head/list/put/del) or one GET of a blob URL; memory hit = 0; cold instance = empty memory. DFW scan = 49 destinations; calendar = 1 route × 30 fetchable days; warmer queue = 4,980 items (tier A 315); watch check assumes 1 watch.

  | Flow | Before | After |
  |---|---|---|
  | Hunt (route search + DFW Everywhere scan, cold, banked) | 100 reads (2 route + 98 scan = head+GET × 50) + up to 50 puts on background revalidation | 2 reads (one head+GET of the consolidated origin+date doc fills the route AND all 49 destinations; scan on the same instance is then memory) + puts only for payloads that actually changed |
  | Calendar month view (cold, banked) | 60 reads (head+GET × 30 days) | 60 reads — neutral: consolidation groups across destinations, not across dates. Repeat views are memory (0) in both. Win is indirect: skip-unchanged cuts calendar-driven revalidation writes |
  | Warmer run (cold, as it would run if restarted) | ~51 typical (state list+GET+put 3, peeks 16×2, fetch puts 16) but up to ~9,963 on a fresh-skip-heavy full queue walk (4,980 peeks × 2) | ~40 typical (state head+GET+put 3, peeks grouped by origin+date ~9–12, fetch puts ≤16, fewer when payloads unchanged); worst-case full walk ~259 (120 origin+date docs × 2 + state + puts) |
  | Watch save | 1 put | 1 put (unchanged) |
  | Watch check (/api/watches + /api/fares, per poll) | ~5 (list + 1 GET + fares head+GET + 1 revalidation put) | ~3 warm instance (list + 1 GET; fares from route memory; revalidation put skipped when payload unchanged), ~4 cold |
  | Watch delete (URL unknown to the instance) | list + del = 2 | head + del = 2, and 1 when the URL is known (no prefix scan either way now) |

  Cuts shipped: (1) farecache consolidated to one doc per origin+date+ADT at `farecache2/<O>-<date>.json` (`-a<adt>` for ADT>1) shaped `{routes:{<DEST>:{fetchedAt,flights}}}` — one head+GET fills every destination, the doc is held in instance memory so the common bank is a single put with no preceding read, a never-loaded doc is read before any write (never blind-overwritten), legacy `farecache/` docs are a read-only fallback only for destinations the consolidated doc lacks, and legacy misses are negative-cached per instance (nothing writes legacy anymore, so a miss is permanent). (2) Warmer `readState` head()s the exact `warmstate/state.json` key instead of list(). (3) Skip-unchanged writes: a bank whose serialized flights match the banked payload (variant fetchedAt stamps stripped) skips the put; the route's fetchedAt then stays at the last payload-changing fetch, so honesty labels can only under-claim freshness, never over-claim. (4) watchStore/pushStore: 60s in-memory list snapshots updated in place by this instance's saves/deletes, saves also held in memory, deletes head() the exact key instead of list(); the two genuine enumerations (listWatches/listSubscriptions — no index doc exists) keep list() but are snapshot-cached. Retry cap (VERCEL_BLOB_RETRIES=2), abort bounds, serial pacer and cache timing constants untouched; no API shape or honesty-label changes. Build passes; lint 8 errors / 8 warnings, identical to the pre-existing baseline.

  Ops/day estimates (assumptions stated; serverless instance reuse is the big swing factor): Scenario A, warmer OFF — ~6 hunts (~85 ops incl. changed-payload background puts), 2 calendar views (~60), misc saves/notify (~10), plus the Dec-18 watch polling every 5 min around the clock (288 checks × ~3 ≈ 865/day) ≈ **~1,020 ops/day ≈ ~30,600/month**. Scenario B, warmer restarted at its 10-min cadence — add 144 runs × ~25 ≈ 3,600/day → **~4,620 ops/day ≈ ~138,600/month**.

  **Verdict: the trimmed architecture does NOT fit the 10,000/month free tier under either scenario — and the binding constraint is no longer per-flow waste, it is polling frequency.** The watch poll alone has a floor of ~2 ops/check (the /api/watches enumeration: list + GET per watch) × 288 checks/day ≈ 17,300/month before a single fare is read; at ~3 ops/check as built it is ~25,900/month, an overage of ~15,900–20,600/month in Scenario A. The warmer at 10-min cadence is categorically incompatible on its own (~108,000/month of warmer traffic alone in Scenario B; even hourly warming ≈ 18,000/month). What DOES fit: polling at ~15-min cadence (~5,800/month for the poll) plus hunts/calendars as estimated leaves the month at roughly 8,000–9,000 — inside the cap with little headroom. M2's ~100 destinations per origin does NOT change this verdict's shape: thanks to consolidation, scan/hunt reads are flat in destination count (one doc per origin+date), and the warmer's per-run fetch cap (16) is unchanged; M2 growth lands in background-revalidation puts (more destinations refreshed per scan, one put per changed payload) and in the warmer queue's worst-case walk (which consolidation caps at ~2× the docs, not 2× per-route ops). If the owner wants 5-min polling AND the warmer, that combination needs the paid Blob tier or a cadence change — it cannot be engineered into the free tier.
