# Review: Phase 13 (F012 admin campaign settings)

Scope: uncommitted tree vs 4fdd25f. Backend `backend/internal/campaign/*`, `backend/db/queries/campaigns.sql`, `backend/cmd/api/wire_campaign.go`; frontend `src/features/campaigns/*`, `src/app/admin/settings/page.tsx`, additive edit to `src/features/admin/date-range-calendar.tsx`, `locale-config.ts`; e2e `e2e/admin-campaign-settings.spec.ts`, `e2e/support/campaign-fixtures.ts`. Read-only review; Go and tests not run (no Go in shell, no run evidence for P13 found in `evidence/`). Findings are from reading code against spec/contract.

Assessment: sound. No Critical. Authorization, validation, F008 interaction, delete/edit semantics all match spec and R09. Four warnings, mostly hardening and test hygiene.

## Critical
None.

## Warning

W1. Go time parsing is looser than the spec's "strict time format" - `backend/internal/campaign/campaign_time_parsing.go:41`
`time.ParseInLocation("2006-01-02T15:04")` takes a 1-digit hour (`15` uses a non-fixed `getnum`), so `2025-12-23T9:00` is accepted and stored. Harmless value-wise (unambiguous instant) but contradicts the "only `YYYY-MM-DDTHH:mm`" claim and the unit test list does not cover it.
Fix: `if len(raw) != len(LocalMinuteLayout) { return refuse }` before parsing, and add `"2025-12-23T9:00"` to `TestParseLocalMinuteRefusesMalformedTimes`.

W2. e2e fixture `withNoCampaigns` mutates the whole shared DB and is not crash-safe - `e2e/support/campaign-fixtures.ts:75-90`
It does `delete from public.campaigns` (every row, not only `E2E P13 ` fixtures), then restores in `finally`. A killed runner/Playwright worker timeout between delete and restore loses all campaigns and leaves `hearts.campaign_id` nulled; hearts weights stay (X04) but the links are gone for other specs. Also `stallCampaignsRead` takes ACCESS EXCLUSIVE on `campaigns` for 9 s: safe only because `playwright.config.ts` has `workers: 1`, `fullyParallel: false` (verified), and it would 500 any concurrent heart txn.
Fix: write the `campaigns`/`links` JSON snapshot to a temp file before deleting and restore it in global teardown too; or assert the empty state by filtering instead of deleting. Add a comment that the lock helper requires `workers: 1`.

W3. Body-decoding classification gaps (400 where spec says 422) - `campaign_handler.go:59-65`, `campaign_input_validation.go:49-55`
- `{"name": 5}` or `{"startsAt": 123}` fails the struct decode -> 400 `invalid_request`, whereas technical-spec edge case "date-time missing or malformed in a hand-built request" says field error. Multiplier was handled well (RawMessage) but name/start/end were not.
- Oversize body (`MaxBytesReader`) is also 400, not 413; trailing JSON after the first value is silently accepted (`Decode` without a second-token check).
Not exploitable (nothing is written, 400 is still a refusal). Fix: make `Name/StartsAt/EndsAt` `json.RawMessage` like multiplier (or accept 400 and note in spec), and check `dec.More()`/`io.EOF` after decode.

W4. Escape layering is correct but depends on a non-local detail - `date-time-field.tsx:34-36`, `use-dismissable-popover.ts:41-49`
`DateTimeField.onKeyDown` calls `stopPropagation()` and relies on the hook's `document` keydown listener to actually close the picker. That works only because the App Router hydrates React at `document` (same-node listeners are not blocked by `stopPropagation`). With any other root container the picker would never close and Escape would be swallowed. The e2e (spec lines 216-256) asserts picker-then-form, so it is covered if it passes - I could not run it.
Fix: close the picker explicitly in the field's handler (`setOpen(false)`, focus the trigger) instead of depending on the hook.

## Suggestion

S1. 422 body shape differs from technical-spec A2 (`{ errors: { field: message } }`) - `campaign_handler.go:25-33`. Implementation uses F005's `{error:{code,message,fields:[{field,code}]}}` (same as `kudo_create_handler.go:43`). Verdict: acceptable, not a contract break: no consumer exists outside this repo's frontend, which parses `error.fields` (`campaign-form-rules.ts:75-85`), it matches the project-wide error envelope, and codes (not prose) let i18n own the copy (FR-002). Action: amend technical-spec §3.1 A2 and §4.5 to the real shape so spec and code agree.

S2. Name control check covers only Cc (`unicode.IsControl`). U+202E (bidi override), U+2028/2029 and zero-width chars pass and render in the admin table/delete dialog (React escapes HTML, so no XSS, only spoofing). Optional: also refuse `unicode.Is(unicode.Cf, r)` / `Zl` / `Zp`. Frontend mirror uses `\p{Cc}` - keep in sync.

S3. No year bounds: `0001`-`9999` accepted. Pre-1900 years pick LMT offsets with non-zero seconds (e.g. +07:06:30), so the round-trip minute shown in the UI differs. Optional: restrict to 2000-2100 in `ParseLocalMinute`.

S4. `adminCaller` returns 403 when the auth context is entirely absent (`campaign_handler.go:40-47`); 401 would be more accurate, but the branch is unreachable behind `Routes.Admin`. Low value; leave.

S5. File size: `e2e/admin-campaign-settings.spec.ts` is 423 lines (rule: under 200). Split by describe block (list, form, picker, delete, authorization). Source files are all under 200 (largest `campaign-form-modal.tsx` 190).

S6. Last-write-wins edit with full-value PATCH from a stale page can silently revert another admin's change; accepted by spec (AD12). Optional later: send `updatedAt` and `WHERE updated_at = $x`.

## Focus-point verdicts

- Authorization: all four routes mounted via `d.Routes.Admin(...)` (`wire_campaign.go:11-14`), each handler re-checks `IsAdmin` (defence in depth); `created_by` from verified `admin.UserID`, never the body (`Request` has no such field). Integration matrix covers 401/403 on all routes. OK.
- Validation authority: Go validates name (TrimSpace, code-point count 1..100, control chars), multiplier (ParseInt 32-bit, 2..10, rejects fraction/exponent/string, null = 2 on create only, required on edit), end strictly after start, reports every wrong field. DB check constraints back it (`20261110070240_campaigns.sql`). Frontend mirror is advisory. OK (see W1/W3).
- Timezone: `ParseInLocation` in Asia/Ho_Chi_Minh, `time/tzdata` embedded (no host zoneinfo dependency), result `.UTC()`. Vietnam has no DST so no gap/overlap ambiguity; 24:00, Feb 30, year 0, offsets, seconds refused. Tested (23/12/2025 10:00 = 03:00Z). OK.
- Overlap: spec BR-004 says never blocked or warned; implementation stores overlaps. Correct per spec; F008 `GetActiveCampaignWithMaxMultiplier` (`gamification.sql:20-27`) uses `starts_at <= now() AND now() < ends_at` (inclusive start, exclusive end) and orders `multiplier DESC, starts_at DESC, id`, so overlap winner is the highest multiplier with a deterministic tie-break. Boundary test exists (`TestHeartLookupIncludesTheStartAndExcludesTheEnd`).
- Delete: `DELETE ... WHERE id` via `:execrows`; 0 rows -> 404. `hearts.campaign_id ... on delete set null` confirmed in `20261110070242`; weights untouched. Covered by `TestEditAndDeleteKeepTheWeightOfHeartsAlreadyGiven`.
- Edit of a running campaign: `UpdateCampaign` touches only `campaigns` (+`updated_at`); nothing retroactive. Moving `ends_at` to the past ends the boost for future hearts immediately, by design; no warning shown (spec silent).
- 404/400/422: malformed UUID path = 404 (same as missing), stale edit/delete = 404 `campaign_not_found`, field errors = 422, malformed/wrong-typed/oversize body = 400 (see W3). Frontend maps 404 to DEC-002 close+refresh, 422 to field messages, 401 to login, 403 to refresh (Forbidden page), else "could not save" with values kept.
- SQL: parameterized sqlc, no concatenation; `SELECT *` acceptable (table is small, list unpaged by spec); no index needed for `ORDER BY starts_at` at this scale. `Cache-Control: no-store` set by `httpx.WriteJSON`/204 path.
- Frontend: double-submit guarded by `busy` ref plus `saving` disabling every control; `dismissible={!saving}` blocks Escape/close mid-save; failed save keeps values (`failed` flag only); focus trap via `trapTabKey`, initial focus `data-autofocus`, restore to opener or Add button via rAF with `isConnected` check; backdrop click deliberately does not dismiss. OK (see W4).
- `date-range-calendar.tsx`: `months` defaults to 2, `isDayDisabled` optional; nav-next placement changed from `index === 1` to `index === shown.length - 1`, identical for 2 months. `isDayBeforeStart` unchanged and returns false when `end` is non-null, so the picker's `{start: day, end: day}` selection does not self-disable. P11 range picker unaffected by reading. Run the P11 admin range e2e once to confirm (fail-open).
- i18n: `campaigns` namespace added to `DICTIONARY_NAMESPACES`, vi/en JSON present; page loads it via `AdminLocaleProvider extraNamespaces`.

## Done well
- Defence in depth on role, author from token, DB constraints mirroring Go rules.
- Multiplier kept raw so fraction/text is a field error, not a malformed body.
- `ParseLocalMinute` has embedded tzdata and an explicit UTC return plus refusal of year 0.
- Error codes (not prose) over the wire; i18n owns copy.
- Tests at the right layers: unit for rules/parsing, router-level integration for authz matrix, boundary, heart weight survival, 404 after delete.
- Fixtures use a prefix and 2030/2031 dates; `finally`-based restore.

## Actions in order
1. W1: enforce fixed-length time string + test.
2. W2: make `withNoCampaigns` crash-safe (snapshot to disk / teardown), document `workers: 1` dependency.
3. W3: decide 400 vs 422 for wrong-typed name/start/end; add trailing-data check.
4. W4: close picker explicitly on Escape.
5. S1: amend technical-spec 422 shape; S5: split e2e spec.
6. Run (not done by me): Go unit+integration for `internal/campaign` and `cmd/api`, `tsc`, lint, vitest for `src/features/campaigns`, P13 e2e, P11 range-picker e2e.

## Numbers
- Type coverage: not measured.
- Test coverage: not measured (Go tests: 4 integration + 3 router-level + unit files; vitest: rules and local-time).
- Lint findings: not run.

## Still unresolved
- No test run evidence for P13 was found, so green status is unverified by me.
- Whether W4 holds outside the App Router document root is unverified.

**Status:** DONE_WITH_CONCERNS
**Summary:** Critical 0, Warning 4, Suggestion 6. Safety-critical surface (authz, mutations, F008 contract) checks out; contract R09 not touched; 422 shape deviation from spec is acceptable but the spec needs updating.
**Concerns/Blockers:** None blocking. Fix W1 and W2 before merge; confirm tests and P11 range-picker e2e actually run green.

---

## Recheck (fix round 1)

Read-only; tests not run (no Go in shell).

### W1-W4 status
- **W1 closed.** `ParseLocalMinute` rejects any string whose length differs from the layout before parsing (`campaign_time_parsing.go`); `T9:00` now refused. Note: the DISPLAYED regex in the frontend still accepts 1-digit hours but normalises to `HH` before sending, so no mismatch.
- **W2 closed, with one residual (R1 below).** Snapshot lives in schema `e2e_p13_campaign_snapshot`, created in the same transaction as the delete (multi-statement `psql -c` is one implicit transaction plus explicit begin/commit), so the snapshot exists or the delete never happened. Leak checks: Go bootstrap test filters `nspname = 'public'` (`database_bootstrap_integration_test.go:54-55`); sqlc reads only `supabase/migrations` (`sqlc.yaml`), and the schema is created at runtime, not by a migration; `supabase db reset` drops it. Not exposed through the API unless `supabase/config.toml` `[api] schemas` lists it (grep showed no custom `schemas` line, so defaults apply). Reseed: stale snapshot restored only into an empty table, dropped otherwise.
- **W3 closed.** `Request` fields are all `json.RawMessage`; wrong-typed name/start/end are 422 `invalid`; trailing value or text after the object is 400 (`dec.Decode(&struct{}{}) != io.EOF`); 4 KiB cap stays 400 (documented choice). Oversize on the second Decode also lands in 400. Arrays/empty body are 400.
- **W4 closed.** `DateTimeField.onKeyDown` closes the picker and refocuses the trigger itself and stops propagation; the hook's document listener now only does the same work redundantly (harmless).

### Other changes
- Invalid-time message (`campaigns.error.timeInvalid`, vi+en) is used for code `invalid` on start/end, both from client check and Go 422. OK.
- Focus return: `close(rowGoes)` focuses the opener (or Add Campaign when the row goes: delete success, 404) before `setDialog(null)`. Edit/Cancel pass `false`, delete success `true`, `vanished` `true`. Correct. Row menu hands its trigger over after `setOpen(false)`. OK.
- ID column 60 px, popup/menu sizes: visual only, no logic risk seen.

### New findings
- **R1 (warning, test infra).** `restoreCampaignSnapshot` with `onlyIntoEmptyTable: true` restores into an empty table after a non-`live` reseed. The snapshot rows reference `created_by` users and `hearts.id` of the previous seed; if those users no longer exist the insert raises a FK error inside the `do` block, which fails `beforeAll` and every `withNoCampaigns` call, and the snapshot is never dropped (the exception aborts before `drop schema`). Fix: guard the restore with `exists (select 1 from public.users u where u.id = s.created_by)` (insert only matching rows) or catch the error and drop the schema.
- **R2 (suggestion).** `insert into public.campaigns select * from snapshot` is column-order sensitive; a later migration adding a column to `campaigns` would break recovery of an old snapshot. Name the columns, or drop snapshots older than the run.
- Carry-over unchanged: S2 (Cf/Zl/Zp in names), S3 (year bounds), S5 (e2e spec length; not rechecked), S1 (spec text for the 422 shape not yet amended).

**Status:** DONE_WITH_CONCERNS
**Summary:** W1-W4 closed. New: 1 warning (R1), 1 suggestion (R2). Critical 0. Open overall: warnings 1, suggestions 6 (S1-S6 carry-over minus none closed, plus R2).
**Concerns/Blockers:** None blocking merge; fix R1 to keep the e2e suite from wedging after a reseed. Go/vitest/e2e runs still unverified by me.

## Closure note (orchestrator, after fix round 2)

- R1 closed: `e2e/support/campaign-fixtures.ts` restores only campaigns whose author exists and heart links whose heart and campaign exist; an unrestorable snapshot is dropped with a warning. New test "empty-list snapshot safety (review R1)" failed on the old restore and passes now.
- R2 closed: snapshot created and restored with the eight named `campaigns` columns.
- Final code `ef72dbf`: campaign spec 12/12, full Playwright 161/161 (`evidence/p13-final/`).
