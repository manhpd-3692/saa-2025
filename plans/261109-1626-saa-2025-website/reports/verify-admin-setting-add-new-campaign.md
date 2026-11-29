# Verify: Add Campaign form, empty (F012, tracker row 73, `docs/figma-refs/admin/admin-setting-add-new-campaign.png`)

**Verdict: FAIL (low).** Defaults, validation marks, Escape discard, and the close icon all behave to spec, and the backend rejects every bad value the form lets through. Three things stop a PASS: the vi labels (F-A), the wrong message for a malformed typed time (F-C), and the 422 body shape against the written technical-spec contract (F-B).

Method: standalone headless Chromium; viewport 1440×1024, DPR 1; `vi-VN` with `saa_locale=vi` (EN run with `en`); admin session from `playwright/.auth/admin.json` (never printed); `live` seed. Scripts in `C:\Users\PHANDU~1.MAN\AppData\Local\Temp\claude\23fbeeb88486407b\2dd50bdd-94af-4779-a405-12b95bd71853\scratchpad\` (`p13-verify.cjs`, `p13-verify-2.cjs`, `p13-boundary-probe.cjs`, `p13-malformed-time-probe.cjs`). E2E: tests 3 and 4 (rows 73-74) passed in both runs.

## Evidence

- `plans/261109-1626-saa-2025-website/evidence/screens/admin-setting-add-new-campaign/add-empty.png`, `add-validation-empty.png`, `add-validation-end-before-start.png`, `en-add-empty.png`
- Reference: `docs/figma-refs/admin/admin-setting-add-new-campaign.png` (1440×1024)
- Probes: `p13-boundary-probe-results.json` (13 checks, all PASS), `p13-malformed-time-probe.cjs` output

## Acceptance criteria

| AC | Result | Evidence |
|----|--------|----------|
| FR-201 opens empty: name, start, end empty; multiplier 2 | PASS | input values read after Add |
| FR-201 fields: name, start, end, multiplier | PASS | multiplier row added (accepted, see below) |
| FR-402 empty save marks name, start, end and saves nothing | PASS | 3 messages: "Nhập tên campaign.", "Chọn ngày và giờ bắt đầu.", "Chọn ngày và giờ kết thúc." |
| FR-402 end before start: end message, form open, nothing saved | PASS | "Thời điểm kết thúc phải sau thời điểm bắt đầu." |
| BR-001 name 1–100 after trim | PASS | API: 100 chars → 201; 101 → 422 `name:too_long`; blank → 422 `name:required`. UI: 101 → "Tên quá dài (tối đa 100 ký tự)." |
| BR-002 end must be after start | PASS | API: equal times → 422 `endsAt:not_after_start` |
| BR-003 multiplier whole number 2–10, default 2 | PASS | UI: 11 and 2.5 marked; API: 1 and 11 → 422; 10 → 201; omitted → 2 |
| FR-403 Escape discards typed values, no row added | PASS | rows before 1, after 1 |
| FR-403 close icon present | PASS | button "Đóng" with X icon (screenshot) |
| FR-602 backend re-checks every rule | PASS | every probe above is a server-side 422 or 201 |
| FR-602 422 body shape per technical spec | FAIL (low) | see F-B |
| BR-007 malformed typed time gets an "invalid" message | FAIL (low) | "32/13/2030 - 99:99" shows "Chọn ngày và giờ bắt đầu." (F-C); nothing saved |
| FR-002 EN copy | PASS | "Campaign Name", "Start Date", "End Date", "Heart multiplier", "A whole number from 2 to 10", "Cancel", "Add Campaign" |

## Visual diff (qualitative; no pixel metric)

| Element | Figma | Actual | Result |
|---------|-------|--------|--------|
| Dialog width | 560 px, at x≈440 | 560 px, at x≈440 | OK |
| Dialog height | 384 px, y≈320 | 500 px, y≈262 | accepted (extra multiplier row, FR-201) |
| Title | "Add Campaign" | "Thêm campaign" | FAIL (low), F-A |
| Labels | "Campaign Name", "Start Date", "End Date" | "Tên campaign", "Ngày bắt đầu", "Ngày kết thúc" | FAIL (low), F-A |
| Date fields | calendar icon, placeholder | same, typeable | OK |
| Buttons | Cancel left, primary right | Hủy left, Thêm campaign right | FAIL (low), F-A |
| Close X | not in Figma | top right | accepted (FR-403 requires it) |

## Deviations judged

- Multiplier field and taller form (500 vs 384 px): **accept.** FR-201 and D001/G14 require it; the Figma frame predates D001.
- Close X icon: **accept.** FR-403 names the close icon.
- Vietnamese labels: **FAIL** until D010 is decided (F-A).
- Single typeable date-time field with calendar icon instead of separate date and time inputs: **accept.** The Figma field has the same look, and FR-203 is met by the picker plus typed value.
- Outside click does not close the dialog: **accept.** FR-403 lists Cancel, close icon and Escape only; closing on outside click would lose typed values.

## Findings (shared)

- **F-A (copy, D010 conflict):** vi shows Vietnamese for labels that D010 and the Figma VN frames show in English ("Setting", "Add Campaign"). FR-002 asks for Vietnamese text in the vi locale. Owner must choose; the code currently follows FR-002.
- **F-B (422 body):** technical spec § "Add Campaign" says `422` with `{ errors: { field: message } }`. Implementation returns the shared envelope `{ error: { code, message, fields: [{ field, code }] } }` (see `backend/internal/campaign/campaign_handler.go` lines 76-77 and `backend/internal/httpx` ErrorEnvelope). The shape carries codes, not messages; the browser maps codes to copy. The shared envelope is the project's convention, so the spec text is what is out of date.
- **F-C (malformed time copy):** `src/features/campaigns/campaign-form-rules.ts` maps `startsAt`/`endsAt` to the "required" message for every code, so a typed but impossible value shows "Chọn ngày và giờ bắt đầu." Confirmed in the browser.

## Fix list (FAIL)

1. F-A: decide D010 (English labels per Figma, or Vietnamese per FR-002); align `src/i18n/dictionaries/vi/campaigns.json` to the decision.
2. F-C: add `campaigns.error.startInvalid` and `campaigns.error.endInvalid` to `vi/campaigns.json` and `en/campaigns.json`; have `fieldMessageKey` return them when the code is `invalid`.
3. F-B: amend the technical spec's 422 contract to the shared envelope (`error.fields[]` with `field` and `code`), or change the handler to the written shape. Pick one and record the decision in the gap log.

## Concerns

- No timing issue: all add-form checks ran on a settled form.
- Nothing saved by any failed case (rows stayed at 1; probes left no rows).

**Status:** DONE_WITH_CONCERNS
**Summary:** row 73 validation and defaults pass; FAIL (low) on vi labels, malformed-time copy and 422 shape text.
**Concerns/Blockers:** F-A needs the owner's decision on D010; F-B needs a spec-or-code choice.

## Round 2 (final)

**Verdict: PASS.** Fixes F-C and the strict-type rule are verified; F-A and F-B are accepted by the orchestrator decision.

- F-C fixed: a typed impossible value (`32/13/2030 - 99:99`) now shows "Ngày giờ không hợp lệ (DD/MM/YYYY - HH:mm)." and nothing is saved (`p13-r2-malformed-time-probe.json`, `saved=0`). The message comes from the DOM; no screenshot of that state was taken.
- Wrong-typed fields are refused: boundary probe 13 of 13 pass on the round-2 build (`p13-r2-boundary-results.json`). The space-separated `2030-12-23 10:00` is refused with 422 `startsAt:invalid`, so the strict `YYYY-MM-DDTHH:mm` rule holds in Go.
- Focus (`p13-r2-focus-probe.cjs`): after Escape the activeElement is the Add button immediately, with no wait.
- Re-run: `e2e/admin-campaign-settings.spec.ts` tests 3 and 4 passed with the overview spec (24 of 24).
- Accepted: vi labels (F-A); 422 envelope kept as the shared F005 shape, with the spec amendment carried over (F-B).
- Accepted deviations unchanged: multiplier row and taller form (500 px), close X, single typeable field.

Evidence: `plans/261109-1626-saa-2025-website/evidence/screens/admin-setting-add-new-campaign/r2-add-empty.png`, `r2-add-validation-empty.png`, `r2-add-validation-end-before-start.png`, `r2-en-add-empty.png`.

**Status:** DONE
**Summary:** row 73 PASS on round 2 (F-C fixed; F-A and F-B accepted).
**Concerns/Blockers:** the F-B spec amendment is a carry-over, not blocking this row.
