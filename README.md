# GoWild Board

Personal, single-user Frontier GoWild fare app — watches first, with
search, a month calendar, and an anywhere fare board underneath. Runs on
Vercel at https://gowild-board.vercel.app, installs to the iPhone Home
Screen as a PWA, and sends Web Push alerts when a watched GoWild seat
opens. No accounts, no payments, no subscriptions. Booking always happens
on Frontier in the user's own account; this app never logs in or books.

New here (human or agent)? Read `CLAUDE.md` first — it carries the
architecture, the DataDome pacing rules, and the known limits.

## What it does

- **Watches ("traps")**: save route + date + max GoWild price (defaults:
  nonstop only, depart after 8:30 AM, $50 cap). Traps render as
  alert-cards (date tag, status chip, headline fare); a HIT shows a Book
  button deep-linking to Frontier, and the external poller pushes to the
  phone via `/api/notify`.
- **Search**: origin + destination pickers (full Frontier airport list,
  DFW home), swap, filters (nonstop, max price, departure time), sort.
- **Month calendar**: a first-class Calendar tab beside One-way —
  cheapest GoWild per day for a route, shaded by price; tap a day for
  its flights.
- **Fare board**: "Anywhere" mode scans destinations from one origin,
  each destination a price-dominant tile that expands in place.
- **Flight cards**: every flight renders in the reference card anatomy —
  full-date line, headline fare by class with green seat count, one
  depart/arrive sentence, mono stat bar with Details / bell / Book
  (text link) actions, and expandable fare + segment breakdowns. The
  UI is dark-first, matched to flygowild.com's *rendered* public design
  system (see `CLAUDE.md` for the two-pass history).
- **Instant-first loading**: scan/calendar answer immediately from banked
  fare data and refresh in the background, with honest source labels
  (`live` / `stale` / `seed` / `error`). Nothing stale is shown as live.

## Fare data

`/api/fares`, `/api/scan`, and `/api/calendar` fetch Frontier's *public*
booking pages server-side (no login): `Flight/InternalSelect` starts a
session, `/Flight/Select` returns embedded `FlightData` JSON with
`goWildFare`, `goWildFareSeatsRemaining`, `standardFare`, and the
Discount Den fare. Aggregate fetching is deliberately serial and paced —
Frontier's DataDome walls fast fetch velocity from one IP — and every
successful fare is banked in a shared cache (memory + Vercel Blob) that
all endpoints reuse. See `CLAUDE.md` before changing any of this.

## Push

`POST /api/subscribe` stores the phone's PushSubscription (Vercel Blob
under `subs/`; env/memory fallbacks in `lib/pushStore.ts`).
`POST /api/notify` requires the `x-notify-secret` header and sends Web
Push via VAPID. iOS only allows push for Home Screen-installed web apps
(iOS 16.4+): open the site in Safari, Share → Add to Home Screen, open
the app, tap Enable notifications.

## Environment variables (names only — values in Vercel / `.env.local`)

- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` — VAPID public key (also at `/api/vapid-public-key`)
- `VAPID_PRIVATE_KEY` — VAPID private key (server only)
- `VAPID_SUBJECT` — VAPID contact (mailto:)
- `NOTIFY_SECRET` — shared secret for the `x-notify-secret` header
- `BLOB_READ_WRITE_TOKEN` — auto-provisioned with the Blob store
- `PUSH_SUBSCRIPTION_JSON` — optional fallback single-subscription store

`.env.local` is gitignored. Never commit secret values.

## Deployment

Vercel project `gowild-board`, production at
https://gowild-board.vercel.app (SSO deployment protection off so the
phone can open it; Blob store connected; env vars set for production).
Publish finished work to production, then run QA against production.

## Local dev

```bash
npm install
npm run dev   # http://localhost:3000
npm run build
npm run lint
```

## Layout

- `app/page.tsx` — whole client UI
- `app/api/fares|scan|calendar/route.ts` — fare endpoints
- `app/api/watches|subscribe|notify|vapid-public-key/route.ts`
- `lib/frontier.ts` — Frontier fetch/parser, pacer, shared fare cache
- `lib/watchStore.ts`, `lib/pushStore.ts` — Blob-backed stores
- `lib/airports.ts`, `lib/dates.ts`, `lib/seed.ts`
- `public/sw.js`, `public/manifest.webmanifest`, `public/icons/`
  (icons regenerable via `scripts/gen-icons.mjs`)
- `reviews/` — Dec 16, 2026 design, UX, and QA reports
