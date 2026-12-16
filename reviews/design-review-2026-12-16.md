# VISUAL DESIGN REVIEW — GoWild Board PWA
Review only; no code changed. Sources read: `app/globals.css` (full), `app/page.tsx` (all components/classes), `app/layout.tsx`, `public/manifest.webmanifest`, `scripts/gen-icons.mjs`, plus the live homepage HTML + compiled CSS at gowild-board.vercel.app (shipped CSS variables match `globals.css` exactly, so everything below is what's live).

## Why it reads "artificial" — the short version
Every surface is the *same* surface: white fill + 1px pale-green border + 20px radius + the same soft two-layer shadow, stacked with gaps on a tinted background. The greens are stock design-system hexes (five different ones, none of them Frontier's), every important number is weight 800, the price is a white-on-green lozenge, and the icons are Google's Material glyphs. Nothing is derived from Frontier, from an airline, or from the data — it's the generic "AI fintech dashboard" kit, re-skinned green.

---

## 1. Prescribed palette (replace the `:root` block in `app/globals.css`)

Reasoning: Frontier's identity is a **deep pine green + white**, and real airline apps (Frontier, United, Flighty) are restrained neutrals with exactly one accent. Kill the pastel mint neutrals (`#f3f5f4`, `#e1eae4`, `#e2f6ec`) — they read "wellness app," not airline. One accent, used as *ink* far more than as *fill*.

**Light mode**
| Token | Hex | Used for | Contrast |
|---|---|---|---|
| `--bg` | `#F7F7F4` | page background (warm paper, not mint) | — |
| `--surface` | `#FFFFFF` | cards/panels | — |
| `--surface-2` | `#EFF1ED` | segmented track, switch track, inputs | — |
| `--text` | `#161B18` | primary text | ≈15.5:1 on surface |
| `--muted` | `#48534C` | secondary text, meta lines | ≈7.7:1 on surface |
| `--faint` | `#636E67` | tertiary text/labels (floor: never below this) | ≈5.3:1 on surface |
| `--border` | `#E2E5E0` | hairlines/dividers only | — |
| `--accent` | `#00674F` | THE accent: Frontier pine. Links, selected text, primary button fill | white on it ≈6.9:1; it on white ≈6.9:1 |
| `--accent-soft` | `#E4F0EA` | selected-state backgrounds (chips, date pill, book link) with `--accent` text | ≈6.2:1 (accent on soft) |
| `--amber-text` / `--amber-bg` | `#8A5A00` / `#FAF0DC` | low-seats warning only | ≈5.2:1 |
| `--red` / `--red-bg` | `#B3261E` / `#F9ECEA` | errors, delete | ≈5.9:1 |

**Dark mode** (same structure, no neon): `--bg #0C100E`, `--surface #161B18`, `--surface-2 #1F2622`, `--border #2A332D`, `--text #EDF1EE` (≈13:1), `--muted #A7B3AB` (≈7:1), `--faint #7E8C83` (≈4.6:1 on surface), `--accent #45C79A` as ink on dark (≈7.5:1), primary-button fill `#2FBF8F` with `#052E21` text (≈6:1), `--accent-soft #14342A`.

Rules that come with the palette:
- **Success/HIT state = `--accent`.** There is no separate "success green." Delete the second green entirely.
- Calendar heat scale becomes **single-hue tints of the accent** (variables, so dark mode works): cheapest `--accent` fill/white text; then `#BFE0D3` bg + `#06402F` text; `#DCEFE6` bg + `#06402F`; `#EDF5F1` bg + `--accent` text. All pairs ≥4.5:1.
- Solid `--accent` fill is reserved for **one primary CTA per screen** (Save watch / Enable notifications). Every other selected state (`.chip.active`, `.date-pill.active`, `.fchip.active`, `.cal-day.selected`) uses `--accent-soft` bg + `--accent` text/border. Today solid green is used for buttons, pills, chips, date pills, switch, and calendar simultaneously — that saturation-everywhere is a core part of the fake look.

## 2. Typography (all in `globals.css`; stack stays `-apple-system` — native is correct for an iOS PWA)
- **Kill weight 800 as the default emphasis.** It's on `.brand-text h1`, `.chip .code`, `.date-pill .dom`, `.dest-code`, `.f-time .t`, `.gw-pill`, `.sheet-item .si-code`, headings — everything shouting at the same volume = no hierarchy. Use only 400 / 600 / 700. 700 reserved for: flight times, prices, route codes. Headings drop to 700.
- Scale: flight times 20px/700; price 20px/700; route code (`.dest-code`) 17px/700 (currently 24px/800, bigger than the H1's 22px — the H1 should not be smaller than a card title); section titles 15px/700 sentence case; body 14.5px/400; meta 13px/400 `--muted`.
- **Tabular numbers everywhere money/time appears** — currently `font-variant-numeric` is set *nowhere*, so prices and times render in proportional figures and columns wobble. Add `font-variant-numeric: tabular-nums` to `.f-time .t`, `.gw-pill` (or its replacement, §4.2), `.cd-price`, `.w-price`, `.dest-code`, `.cal-day .cd-num`.
- Remove `letter-spacing: -0.02em/-0.01em` from everything under 20px (it's on headings, codes, prices). Keep `-0.01em` only on the 20px times/prices.
- Uppercase micro-labels (`.lbl`, `.filter-group-lbl`, `.gw-label`, `.cal-dow`) currently render in `--faint #93a79b` = **2.5:1 on white — effectively unreadable decoration.** Either delete them (see §5) or set them 11px/600 in `--muted` (new value ≈7.7:1). No text token below 4.5:1, full stop.

## 3. Shape & spacing
- **Radius scale: 10px cards/panels, 8px buttons/inputs/chips.** Full-round (999px) only for the switch, the seats pill, and the live dot. Delete 20px and 14px from the system. The current mix (20 / 14 / 999 / 50%) is the starter-kit signature.
- **Shadow policy: none.** Delete `box-shadow: var(--shadow)` from `.panel`, `.dest-card`, `.flight-card`, `.alerts-card`, `.empty`, `.skeleton`, `.icon-btn`, `.brand-mark`, `.btn-primary`, `.alert-btn`. Separation = 1px `--border` hairlines + bg contrast, like every real airline app. The *only* permitted shadow: the bottom sheet (`0 -8px 30px rgba(10,20,15,.18)` on `.sheet`).
- **Structure change (biggest single fix): results stop being individual floating cards.** `.dest-card` and `.flight-card` lose their own border/radius/shadow/margin; the list becomes ONE grouped container (reuse `.panel`) with rows separated by `border-top: 1px solid var(--border)` — the pattern `.flight` and `.watch-item` already use inside panels. Floating-card-per-item is what makes it look generated; a grouped list with hairlines is what makes Flighty/United look real.
- Spacing on a strict 4px grid: row padding 14px 16px; panel padding 16px; section gaps 24px (currently an ad-hoc mix of margin-top 8/12/14/16/20 across classes).

## 4. Top 5 "AI template" tells in the current code — and the exact fix
1. **One card recipe repeated 6 times.** `.panel`, `.dest-card`, `.flight-card`, `.alerts-card`, `.empty`, `.skeleton` in `globals.css` are the identical declaration block (surface + border + `border-radius: 20px` + `box-shadow: var(--shadow)` + 16px padding). → §3 grouped-list restructure, radius 10, shadows deleted.
2. **Stock semantic palette + the green price lozenge.** `--accent #00a651` is generic flat-UI green; `--accent-strong #067647` and `--red #d92d20` are Untitled UI/Tailwind kit hexes verbatim; the calendar then hardcodes three *more* greens (`.cal-day.g1 #0a8a44`, `.g2 #35b869`, `.g3 #8adca9`) that ignore the variables and don't adapt to dark mode. And `.gw-pill` — white 800-weight text on `#00a651` at only **3.2:1**, fully rounded — is the single most recognizable generated-app element on the screen. → Palette in §1; price becomes **plain large tabular text in `--accent` ink** (that's how Frontier/United print fares), not a filled pill. Filled accent is for the CTA button only.
3. **The most important negative state is the least readable text.** `.gw-none` ("No GoWild") is `--faint #93a79b` at **2.5:1** — the one thing the user scans for is rendered as a faint watermark. Same token carries `.lbl`, `.updated-line`, `.foot-note`, `.section-count`, `.date-pill .mon`, `.cal-legend`. → New `--faint #636E67` (5.3:1) floor, and `.gw-none` specifically becomes `--muted`, 15px/600.
4. **Material Icons glyphs + kit motion garnish.** `PlaneIcon` in `page.tsx` is Google's Material "flight" path verbatim, used as logo (`.brand-mark`: green rounded square + white glyph), in every flight row (`.f-line svg`), and the refresh/swap/bell icons are also Material paths. Every tappable element has a `transform: scale(0.92–0.99)` press (`.chip`, `.date-pill`, `.dest-card`, `.cal-day`, `.icon-btn`, `.swap-btn`, `.watch-del`, `.alert-btn`), skeletons use the shimmer-gradient animation (`.sk`), and `.live-dot.live` has a glowing halo ring (`box-shadow: 0 0 0 4px var(--accent-soft)`). → Drop the `.brand-mark` tile entirely; the header becomes a plain wordmark ("GoWild Board", 17px/700) — real utilities don't carry a logo tile. Keep the plane glyph only in `.f-line` at 15px. Delete all scale transforms (press state = background shift to `--surface-2`), replace shimmer with a flat opacity pulse, delete the live-dot halo.
5. **The home-screen icon contradicts the app.** `scripts/gen-icons.mjs` draws a deep-green `#06281C` tile with a lime `#8CDC5A` stripe and a paper-plane polygon — neither color exists in the app (`--accent #00a651`), and `manifest.webmanifest` says `theme_color #00a651` while `layout.tsx` dark theme-color is `#0a0f0c`. The brand falls apart before the app even opens. → Regenerate icons on `--accent #00674F` with a white plane glyph; manifest `theme_color` → `#00674F`, `background_color` → `#F7F7F4`; `layout.tsx` themeColor light → `#F7F7F4`, dark → `#0C100E`.

## 5. REMOVE list (decorative elements that add fakeness)
- `--shadow` from every card/button/brand element (sheet shadow only) — §3.
- `.brand-mark` logo tile (header → text wordmark).
- `.live-dot` halo ring; keep a flat 8px dot.
- All `:active { transform: scale(...) }` rules (7+ classes).
- `.sk` shimmer gradient keyframes → static `--surface-2` blocks with a 1.2s opacity pulse.
- Uppercase eyebrow labels `.lbl` ("SEARCH FLIGHTS"), `.filter-group-lbl`, `.gw-label` ("GOWILD" above the price) — the controls are self-evident; if a label must stay, §2's readable restyle applies.
- `.ptr` "Release to refresh" text bar styling (keep the behavior, drop the visible label — iOS users know the gesture; the text strip reads as debug UI).
- `.tagline`'s current placement as a gray paragraph under the header — fold the one-line pitch into the watches panel's empty state (where it already exists in better form) instead of a permanent banner competing with content.

**Implementation order for the fixing agent:** (1) swap `:root` variables + dark block per §1 — this alone changes 80% of the feel since everything references variables; (2) grouped-list restructure + radius/shadow changes (§3, §4.1); (3) price-pill → text and `.gw-none` fix (§4.2–4.3); (4) typography weights/tabular-nums (§2); (5) icon regeneration + manifest/layout theme colors (§4.5); (6) calendar tint variables (§1).
