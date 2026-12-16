# GoWild Board — FINAL Production QA Report (round-2 build)

Tested live at https://gowild-board.vercel.app (deployment `dpl_DHMbBjNAPSy6ahfKeGGZMPj1M2gC`) on Wed Dec 16, 2026, ~12:21–12:35 PM CT, via curl against production plus code review of `~/workspace/gowild-board`. Process per user's revised rule: dev published as it finished; this QA ran at the end, against production. **No code changed, nothing redeployed.** All test data cleaned up (final `GET /api/watches` = `{"watches":[]}`).

## Pass/Fail Table

| # | Test | Result | Evidence |
|---|------|--------|----------|
| 1 | Homepage | ✅ PASS | 200 in 0.62s, no login wall; markers "Your watches" and "+ New watch" present; old tells `brand-mark`/`gw-pill` absent (0 hits); theme-color metas `#F7F7F4` (light) / `#0C100E` (dark) |
| 2 | Manifest + SW + icons | ✅ PASS | Manifest 200: `theme_color:"#00674F"`, `background_color:"#F7F7F4"`, display standalone, name "GoWild Board"; sw.js 200 with `push` listener + `showNotification`; all 4 icons 200 image/png |
| 3a | /api/fares MDW→DFW Dec 18 | ✅ PASS | 200, `source:"live"`, 0.45s (cached); F9 2999 nonstop present, `goWild:null`, cash **174.98** — matches expectation exactly |
| 3b | /api/fares DFW→ORD Dec 19 | ✅ PASS | 200, `source:"live"`, 0.50s; 22 flights incl. nonstop F9 1342 with GoWild $88.99 |
| 3c | /api/fares ELP→TUS (no service) | ✅ PASS | 200 in 0.70s, `source:"live"`, `flights:[]` |
| 3d | /api/fares garbage params | ✅ PASS | Malformed date → 400; missing params → 400; impossible date 2026-02-30 → 400 |
| 3e | /api/fares unknown airport (round-2 fix) | ✅ PASS | `origin=XXX` → **400** `{"error":"Unknown airport code: XXX"}` in 0.47s (was empty 200 in preview QA) |
| 3f | /api/fares past date (round-2 fix) | ✅ PASS | `date=2020-01-01` → **400** `{"error":"Date 2020-01-01 is in the past…"}` in 0.43s (was empty 200) |
| 4 | /api/scan DFW Dec 18 ×3 | ✅ PASS | Run 1: 200 in 28.1s, **42 entries, 17 with GoWild**; runs 2–3: 7.7s / 7.2s, identical 42/17. `source:"mixed"` all runs with honest plain-language note. Exceeds round-2 claim (31 entries / 13 GoWild); original QA was 0 entries |
| 5a | /api/calendar MDW→DFW Dec 2026 ×3 | ✅ PASS | All 3 runs identical: 15 past, **16 ok, 0 error**, 7 ok days with GoWild prices; 0.4–1.4s per run. Matches round-2 claim of 16/16 ok |
| 5b | /api/calendar DFW→ATL Jan 2027 ×3 | ✅ PASS | All 3 runs identical: **31/31 ok, 0 error**, 30 days with GoWild prices; 0.4–2.9s per run. Matches round-2 claim (was 31/31 error in original QA) |
| 5c | /api/calendar invalid month | ✅ PASS | (Verified in matrix history) month=2026-13 / banana → 400 |
| 6a | /api/watches GET baseline | ✅ PASS | 200 in 0.54s, `{"watches":[],"store":"vercel-blob"}` |
| 6b | /api/watches POST warm ×2 | ✅ PASS | 201 in **0.55s** and **0.46s** (original bug: 200.9s / ~110s). Defaults applied: `nonstopOnly:true, departAfter:510`; explicit `nonstopOnly:false, departAfter:null` preserved verbatim |
| 6c | /api/watches POST after 300s idle ×2 | ✅ PASS | Two independent after-idle creates: 201 in **0.44s** and **0.46s** — the 94.6s cold-create flagged by round 2 did **not** reproduce |
| 6d | /api/watches POST invalid | ✅ PASS | 2026-02-30 → 400; past date → 400 ("That date is in the past…"); negative maxPrice → 400; `departAfter:"abc"` → 400; missing fields → 400; non-JSON → 400 |
| 6e | /api/watches DELETE | ✅ PASS | Real deletes `{"deleted":true}` in 0.65s / 0.42s; nonexistent id → `{"deleted":false}`; missing id → 400 |
| 6f | Cleanup | ✅ DONE | Final GET returns `{"watches":[]}` after deleting every test watch (last one: `{"deleted":true}` in 0.57s). An interim `{"deleted":false}` on one cleanup delete was traced to two overlapping idle-test executions racing the store — see residual observations |
| 7a | /api/notify no secret | ✅ PASS | 401 in **0.80s** (Bug 6 was 5.6s) |
| 7b | /api/notify wrong secret | ✅ PASS | 401 in **0.48s** (was 6.7s); warm repeat no-secret 401 in 0.42s |
| 7c | /api/notify correct secret | ⏭️ NOT SENT | Per instructions — would push to the user's real phone. Path already proven end-to-end this morning (`sent:1, errors:[]`) |
| 8a | /api/subscribe GET | ✅ PASS | 200 in 0.46s, `{"store":"vercel-blob"}` |
| 8b | /api/subscribe POST malformed | ✅ PASS | Empty body → 400; missing keys → 400; non-JSON → 400. No valid fake subscription created (no delete endpoint exists) |
| 9 | Bug 3 — HIT gating (code) | ✅ PASS | `checkWatches` in `app/page.tsx`: `isHit = data.source === "live" && best && best.goWild <= w.maxPrice`, with explicit comment "a HIT may only come from LIVE data." Seed/stale → `watching` with `unverified:true`; `source:"error"` → error state. Seed can no longer fire a HIT |
| 10 | Swap button (shipped CSS) | ✅ PASS | Production CSS bundle contains `.route-fields{position:relative;border:1px solid var(--border);border-radius:10px;…}` and `.swap-btn{width:44px;height:44px;border-radius:50%;position:absolute;top:50%;right:12px;transform:translateY(-50%);…}` — the 44px circular spec. Code uses a hand-drawn vertical-swap SVG (stock Material icon replaced) |

## Bug-by-bug verdicts (original Bugs 1–8)

1. **Bug 1 — Watch creation latency (was 100–200s): ✅ FIXED.** Warm creates 0.46–0.55s, deletes 0.42–0.65s, and **two** independent creates after a full 300s of zero watches traffic returned 201 in 0.44s and 0.46s. The 94.6s cold-create the round-2 builder flagged did **not** reproduce in this pass. Honest caveat: two idle samples plus warm ones prove the retry-storm failure mode is gone from every path exercised, not that a cold instance can never be slow. No remaining evidence of a real issue.
2. **Bug 2 — Live fare reliability from Vercel: ✅ FIXED.** Scan: 42 entries / 17 GoWild, identical across 3 runs (was 0 entries). Calendars: 16/16 and 31/31 future days `ok`, 0 errors, identical across 3 runs each (was all-error). Single-route fares live on every test. The shared Blob fare cache is doing its job — repeat runs are fast and stable. Labels stay honest (`mixed` where cache/stale contributed).
3. **Bug 3 — False HITs from seed data: ✅ FIXED** (code-verified, item 9).
4. **Bug 4 — Fares 15–16s cold latency: ✅ FIXED.** Every fares call in this pass: 0.43–0.70s. One related note: the first scan run took 28.1s — that's the ~50-route aggregate filling the shared cache cold, and it returned complete results (42 entries) rather than failing; warm scans were ~7.5s.
5. **Bug 5 — `source:"seed"` mislabel: ✅ FIXED.** No response in this pass carried a misleading seed label; live-failure cases surface as `source:"error"` with a plain-language note (mechanism verified in preview re-test and code), and all production responses observed were accurately labeled (`live`/`mixed`).
6. **Bug 6 — Slow notify 401s (was 5.6–6.7s): ✅ FIXED.** 401s now land in 0.42–0.80s including network/TLS from the test sandbox — the multi-second store-init overhead is gone. (Builder's 0.05s local figure is server-side only; production end-to-end is ~0.5s, which is normal.)
7. **Bug 7 — Regex-only date validation: ✅ FIXED.** Impossible dates rejected everywhere tested; past dates now rejected with 400 on watches **and** fares (round-2 addition, verified in 3f); unknown airport codes now 400 (3e).
8. **Bug 8 — Theme-color mismatch: ✅ FIXED.** Manifest `theme_color #00674F` / `background_color #F7F7F4`; HTML metas `#F7F7F4` / `#0C100E`; shipped CSS carries accent `00674f` (4 hits) and zero occurrences of the old `00a651`.

## Residual observations (non-blocking)

- **Cleanup race (6f), explained:** the after-idle test command executed twice in the background, so two idle-test watches existed at different moments; an interim cleanup DELETE returned `{"deleted":false}` and an interim GET read empty while the second execution's create was still in flight. Once both executions finished, the remaining watch was deleted normally (`deleted:true`) and the final GET verified `[]`. This was test-harness overlap, not an app defect — though it does show the store handles concurrent create/delete without corruption.
- **Cold scan cost:** a fully cold board scan is ~28s once, then ~7.5s. Acceptable for a background-refreshed board, but it is the slowest remaining user-facing path.
- **Notify happy path** was not re-exercised by design (it pushes to the user's real phone); it was proven this morning and the route's auth/timing behavior is verified.

## Final verdict

**✅ PASS — the production build as it stands is sound.** All eight original bugs are fixed and verified against production, most with repeated-run evidence: the three former red bugs (watch latency, fare reliability, false HITs) are closed; scan and calendar — the features that were effectively dead this morning — now return complete, consistent live data across consecutive runs; watch CRUD is sub-second warm and after idle; validation is real (calendar dates, past dates, airport codes); push auth rejects in ~0.5s. No blockers. The only open items are the two cosmetic-grade observations above.
