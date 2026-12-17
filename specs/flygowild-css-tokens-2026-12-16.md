# FlyGoWild CSS Tokens — Extraction Attempt (2026-12-16)

**Status: NOT OBTAINED via this route.** No design tokens in this file are
FlyGoWild source values. Nothing below is an estimate or a substitute — every
token group is marked NOT OBTAINED so the parity rebuild does not mistake
this file for grounded data.

## What was tried (2026-12-17 ~01:36 UTC, browser tools only)

1. `browser.open https://www.flygowild.com/login` — returned rendered page
   text only (14 lines: headings, field labels, and the visible links
   "Forgot password?", "Create an account", "Terms of Service",
   "Privacy Policy"). No `<link>`/`<script>` asset URLs are exposed by the
   text extraction.
2. `browser.open https://www.flygowild.com/` — returned rendered page text
   only (262 lines of marketing copy). No stylesheet or script asset URLs,
   and no "Images:" footnote with direct asset URLs.
3. `browser.find` on both pages for `.css`, `_next`, and `stylesheet` —
   zero matches in the extracted content.
4. `browser.search "flygowild.com _next static css stylesheet"` — the only
   stylesheet path surfaced anywhere in results was
   `/_next/static/chunks/0a1654195b6c5e70.css`. It was followed up and
   **rejected**: it comes from an UNPKG page for the `next@16.1.5` npm
   package (`dist/bundle-analyzer/__next._index.txt`), i.e. a fixture file
   inside Next.js itself (buildId `PpVpLiLM07qAEqRyQsBiS`, a stock 404
   payload). It is **not** a FlyGoWild asset and must not be used.

## Why it failed

`browser.open` returns a text extraction of the rendered page, not the raw
HTML source, so `<link rel="stylesheet">` hrefs and `<script src>` URLs in
the document head are never visible to this tool. Constructing the asset
URL anyway (e.g. guessing a `/_next/static/chunks/…` path on
flygowild.com) was not done: asset URLs may only be copied verbatim from
tool output, and no FlyGoWild asset URL appeared in any tool output.

## Token groups — all NOT OBTAINED

- Colours (page background, accent orange, GoWild green, Discount Den blue,
  text/muted/border colours): **NOT OBTAINED**
- Type (font families, base font sizes, heading sizes, weights): **NOT OBTAINED**
- Spacing scale: **NOT OBTAINED**
- Border radii: **NOT OBTAINED**
- Components (button/input heights and padding, card, tab, pill, calendar
  tile rules): **NOT OBTAINED**

## What would unblock this

- A tool that returns raw page HTML (view-source / DevTools network or
  elements panel in a live browser session) to read the actual
  `<link rel="stylesheet">` hrefs, then fetching those CSS files directly.
- Until then, the rebuild's values remain the screenshot-derived spec in
  `flygowild-live-app-spec-2026-12-16.md` (estimates, labelled as such) —
  this file adds no source values.
