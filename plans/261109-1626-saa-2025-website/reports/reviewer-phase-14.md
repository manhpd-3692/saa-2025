# Reviewer report: phase 14 (final integration), uncommitted tree on feat/saa-screens (base cf11ce6)

Scope: git diff of 13 tracked files plus untracked testkit/e2e files. Read-only; Go, Playwright and the build were not run (code read only). Ignored per brief: .mcp.json, spec/.claude, logs, evidence (evidence was only grepped for secrets).

## Verdict
No critical findings. SQL rewrite is semantically identical. No test weakening found. Seed change is safe. 4 warnings, 4 suggestions.

## Critical
None.

## Warning

1. **Compose chunk prefetch contradicts the "loads only when opened" intent and costs every page** - `src/features/kudo-compose/kudo-compose-host.tsx:52-57`. The host mounts on every full-shell page; at idle every visitor now downloads the Tiptap editor and the form, whether or not they ever write a kudo. First-load JS is unchanged (still a separate chunk), but idle bandwidth and parse time rise on mobile and slow links. Fix options: keep it, but record the chunk gzip size in the phase notes and confirm the gain is worth it; or trigger prefetch on `pointerenter`/`focus` of the FAB (or the header Write-kudo control) plus idle only on `/kudos`. Does not change behaviour, so not a blocker.

2. **Silent failure when the chunk fails to load** - `kudo-compose-host.tsx:75-77`. The click does nothing and the user gets only `console.error` (the comment says "the next click loads it again", but nothing tells the user). Also the idle prefetch `.catch(() => undefined)` at line 53 is fine, but the click path should reuse the existing toast: `setToast("kudo-compose.error.load")` (add the dictionary key in vi/en/ja), or similar. Edge: for `?editKudo=` (EditKudoLink, lines 26-40) the param is removed right after `onOpen`, so a failed load loses the deep link with no retry and no message.

3. **Async open changes the focus-restore edge** - `kudo-compose-host.tsx:63-80`. `isOpen.current` flips only in the `[mode]` effect, so during the load window a second click re-captures `opener` (possibly a different element) and the first-wins `setMode(current ?? ...)` keeps the first payload while the second opener wins. Tiny, but "no behaviour change" is not strictly true. Fix: set `opener.current` only when `opener.current === null`, or guard with an `opening` ref that ignores clicks until mode is set.

4. **~45 MB of new PNG evidence in a tracked tree** - `plans/261109-1626-saa-2025-website/evidence/checklist` (404 png total under evidence, checklist alone 45 MB; the folder is not gitignored and 421 evidence files are already tracked). Repo bloat for every clone. Fix: commit only the final run (or a selected subset), or move to LFS/release artifact. Secret check passed: no JWT (`eyJ...`), no `service_role`/password, no cookie values; the only emails are seed demo addresses (`sunnerNN.demo@`, `saa.admin.e2e@`, `load777@`) and the cookie *name* `sb-127-auth-token` in session logs. `trace: "retain-on-failure"` (`playwright.config.ts:26`) writes to `test-results/`, not to evidence; confirm `test-results/` is gitignored before committing, since traces do contain the Authorization headers and cookies the specs send.

## Suggestion

1. **SQL equivalence (confirmed)** - `backend/db/queries/kudo_read.sql:148-150`, `backend/internal/db/kudo_read.sql.go` (same text; only query string and comment changed, no signature or row type change). `kudos k JOIN kudo_heart_state hs ON hs.kudo_id = k.id` became `CROSS JOIN LATERAL (SELECT heart_total FROM kudo_heart_state WHERE kudo_id = k.id OFFSET 0)`. Both drop a kudo with no state row and both keep `k.status = 'public'` and `receiver_id = viewer`, so spam exclusion, the weighted `heart_total` (weights/x2 live in the view, untouched) and the anonymous rule (anonymous kudos received/sent are counted, as before; no `is_anonymous` filter in either version) are identical. It is a verbatim copy of the pattern in `profile.sql:27-32` and `admin_reports.sql`. Only caller: `kudo_board_read_service.go:142`; `GetProfileKudoCounts` and the admin query are untouched. Residual risk: `OFFSET 0` is a planner-fence idiom, not a contract; the comment documents it, and the existing integration tests on sidebar stats should cover correctness. Confirm they ran green (`go-gate.log`).

2. **Orphan hashtag cleanup may delete a seeded-but-unused tag** - `backend/internal/testkit/hashtag_cleanup.go:36-44`, `sunner_fixtures.go:116-135`. `deleteSunner` removes any hashtag its kudos used that no other kudo references. If a test kudo used a seed tag that had no demo kudos, the tag is deleted from the shared local DB permanently (it is not restored on reseed only if the seed does not re-insert it). Low impact; if the seed upserts tags it self-heals. Savepoint/FK-violation handling (23503, rollback to savepoint, tx stays usable) is correct, the dynamic `match` is only fed fixed literals in this file (no injection), and build tags are consistent (`integration` on both files).

3. **Seed redirect hardening is correct** - `backend/cmd/seed/seed_kudo_images.go:27-41,106`. `ErrUseLastResponse` returns the 3xx, `put` fails on `StatusCode != 200`, body closed, and the new test (`main_test.go:51-75`) proves the target is never hit and the error names 307. Loopback-only guard is still enforced before the client is built. Suggestion: set a client-level `Timeout` as defence in depth (the per-request ctx already caps at 10 s, so optional).

4. **e2e split and spec hygiene** - `e2e/sunner-profiles.spec.ts` (-176/+6) and `sunner-profiles-teammate.spec.ts` (new, 145). Comparing the sorted `test(`/`expect(` lines of HEAD's 325-line file against the two new files: identical except the added wrapper lines (`test.beforeEach(requireState)`, `test.describe("as a Sunner")`, `test.use(...)`). No assertion removed or loosened; helpers moved to `e2e/support/profile-fixtures.ts` (54 lines). Checklist specs that mutate shared data restore it: `like-kudos` and `viet-kudos` delete created kudos/hearts/notifications and restore notice snapshots in `afterAll`; `countdown-prelaunch` reseeds `live` in `afterAll`; `login` recovery test inserts an auth user inside `try/finally`. Gap to note: `afterAll` does not run if the worker is killed mid-run (the README already says to reseed `live`). All files are under 200 lines (largest `viet-kudos.spec.ts` 193, `login.spec.ts` 154); `kudo-compose-host.tsx` 137.

## Checked and fine
- `kudos/page.tsx:26`: `px-[max(4rem,calc((100%_-_72rem)/2))]` is valid Tailwind arbitrary-value syntax (underscores for spaces); 1152 px column centred at >=1280, 64 px minimum sides, `overflow-x-clip` hides the 1440 art without a scrollbar. At 1440 the side is 144 px, equal to the old `px-36`. Below 1152+128 (about 1280) the column shrinks; confirm the 680+49+423 feed/sidebar layout does not wrap between 1024 and 1280 (visual-1280 evidence exists; 1024 not seen).
- Admin tables: `designColumnWidth(px) = px/1280*100%` on `<col>` in a `table-fixed w-full` table; widths sum to 100% only if the COLUMNS widths total 1280. Verify the sums in `users-table.tsx` (the comment says widened for the 8-char ID, so the total may exceed 1280, and then percentages sum over 100% and shrink proportionally, which is acceptable under `table-fixed`).
- README: no secrets, `.env` files stated gitignored, commands match `package.json` (`e2e:session`) and the container name convention. The `docker exec ... < backend/scripts/dev-db-role.sql` password comes from env, not inline.
- Prefetch fallbacks (`requestIdleCallback`/`cancelIdleCallback` missing on Safari): the setTimeout/clearTimeout fallback works; cleanup on unmount present; a late `setModal`/`setMode` after unmount is harmless on React 18+.

## Acceptance (phase-14 plan not re-walked line by line)
Items in scope of this review (final e2e checklist specs, docs run instructions, perf fix with EXPLAIN numbers, FAB flake fix, visual 1280 fixes) are present in the diff. Not verified by me: that the full suites pass (final-gate logs exist under evidence but were not read per brief).

## Numbers
Type coverage / test coverage / lint findings: not measured (read-only, no runtime). Evidence logs under `evidence/checklist/final-gate/` hold the author's lint, typecheck, test and build output.

## Unresolved
- Chunk size of the prefetched compose bundle not measured by me (warning 1).
- Whether `test-results/` is gitignored (warning 4).
- Whether the admin `COLUMNS` widths sum to 1280.

**Status:** DONE_WITH_CONCERNS
**Summary:** 0 critical, 4 warnings, 4 suggestions. SQL rewrite equivalent (spam, weighted hearts, anonymous unchanged; single caller). No test weakening; seed redirect change is correct and tested; no tokens or non-demo emails in evidence.
**Concerns/Blockers:** None blocking. Fix before merge if cheap: user-visible error on compose chunk failure (W2), opener/focus guard during async open (W3), trim the 45 MB evidence set and confirm `test-results/` ignored (W4); decide on prefetch policy (W1).

---

## Recheck (W1-W3 fixes)

Files read: `kudo-compose-host.tsx` (165 lines), `compose-window-opener.ts` (71) and its test, `use-compose-entry-prefetch.ts`, the `data-compose-entry` attributes (FAB wrapper, board compose pill), `e2e/write-kudo-window-loading.spec.ts` (78), i18n keys, `compose-chunk-size.txt`. Read only; nothing run.

### Closed
- **W1 closed.** Prefetch fires only on first `pointerover`/`focusin` inside a `[data-compose-entry]`, at idle (300 ms cap, setTimeout fallback). Listeners are removed on first intent and in the effect cleanup, and the pending idle/timeout handle is cancelled on unmount. `prefetch` is a module constant, so the effect does not re-subscribe. Chunk 146.4 KiB gzip, 0 chunks before intent (evidence file). The prefetch-versus-click race is safe: both call the same dynamic `import()`, which the bundler dedupes while in flight; a prefetch failure is swallowed and the click path loads again.
- **W2 closed.** Failure shows `role="alert"` with Retry and Close, i18n keys exist (`kudo-compose.windowLoadFailed` in vi and en, `common.retry`/`common.close` in both; those are the only two locales in the repo). Retry is user-initiated only, so there is no retry loop. `retry()` joins a pending load, and Retry reuses the failed request's payload and its original opener.
- **W3 closed.** The opener state machine covers: pending load joined with first payload and first opener winning, no-op while open, `closed()` returns the opener once, a new request after a failure captures a fresh opener. The unit tests cover each case.

### New findings

**Warning**
1. **A repeated `?editKudo=<same id>` is ignored for the rest of the session** - `kudo-compose-host.tsx:~40-52`. `requested.current` is set on the first open and never reset, so once the param is dropped and the same id appears again (the host persists across shell navigation), `open` is not called. Because the effect then hits `valid && !opened`, the param also stays in the URL. Fix: reset when the param is gone, e.g. at the top of the effect `if (kudoId === null) { requested.current = null; return; }`. No loop risk, since the param is removed only after the window is open. Reachability is low (no src caller builds this URL today; it comes from external or notification links), so not a blocker.

**Suggestion**
2. Retry gives no pending feedback: the alert stays unchanged while the second load runs, so a slow link invites repeated clicks. Those are harmless (they join the pending load), but disabling the button or showing "..." while pending is cheap. Also, after Close on a failed `?editKudo` load the param stays until the next window opens (the next open drops it); acceptable.
3. `e2e/write-kudo-window-loading.spec.ts:28-31` asserts "no chunk fetched in 1.5 s after networkidle" using a fixed `waitForTimeout`. Any unrelated lazy chunk (a countdown, an RSC prefetch) makes it flaky. Filter to the compose chunk by content or compare against the 0-before baseline already logged. The third test uses a fake kudo id (`...e2e0`); fine as it only checks that the window opens, but the comment should say the form shows its own error for it.
4. Touch devices: `pointerover`/`focusin` fire effectively with the tap, so the prefetch gives no head start there and the click path does the load; behaviour is still correct.

### Recheck verdict
W1, W2, W3 closed. 0 critical, 1 new warning, 3 new suggestions. Unrun: unit, e2e and typecheck results are not verified by me.

**Status:** DONE_WITH_CONCERNS
**Summary:** Recheck counts: 0 critical, 1 warning (editKudo same-id repeat), 3 suggestions. Overall report totals: 0 critical, 1 open warning (4 raised, W1-W3 closed, W4 evidence size still open), 7 open suggestions.
**Concerns/Blockers:** None blocking. Fix the `requested.current` reset (one line) and still trim the 45 MB evidence set / confirm `test-results/` is gitignored.

## Closure note (orchestrator)

- Recheck warning fixed in `08415a1`: `EditKudoLink` resets `requested.current` when `?editKudo=` is absent, so the same id can be requested again later in the session (`src/features/kudo-compose/kudo-compose-host.tsx`). `write-kudo.spec.ts` + `write-kudo-window-loading.spec.ts` 18/18 after the change.
- W4: Playwright output goes to `logs/playwright/` (gitignored). The ~45 MB evidence PNG set is kept as course evidence.
