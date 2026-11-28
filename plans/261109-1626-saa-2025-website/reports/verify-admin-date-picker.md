# Verify: Date picker (F012, tracker row 78, `docs/figma-refs/admin/admin-date-picker.png`)

**Verdict: FAIL (low).** The picker opens from the field's calendar icon, today is marked, the week starts Monday, days before the start are disabled on the end picker, Escape closes the picker before the form, and picking a day writes the field. The failing items are copy: weekday headers, footer and confirm label differ from the Figma English (F-A).

Method: standalone headless Chromium; viewport 1440×1024, DPR 1; `vi-VN`; admin session from `playwright/.auth/admin.json` (never printed); `live` seed. Script: `C:\Users\PHANDU~1.MAN\AppData\Local\Temp\claude\23fbeeb88486407b\2dd50bdd-94af-4779-a405-12b95bd71853\scratchpad\p13-verify.cjs`. E2E test 6 (picker, rows 78-80) passed in both runs.

## Evidence

- `plans/261109-1626-saa-2025-website/evidence/screens/admin-date-picker/date-picker-open.png`
- Reference: `docs/figma-refs/admin/admin-date-picker.png` (1440×1024; this frame shows the picker with the time columns)

## Acceptance criteria

| AC | Result | Evidence |
|----|--------|----------|
| FR-203 calendar opens from the field's calendar icon | PASS | dialog "Chọn ngày và giờ bắt đầu" opens |
| FR-203 a day can be picked on the calendar | PASS | day button click writes the field (see row 79) |
| FR-203 time chosen for start and end | PASS | hour and minute columns (see row 80) |
| BR-002 end picker disables days before the start | PASS | e2e test 6 (the day before the chosen start is disabled; the start day is enabled) |
| BR-007 times read in Vietnam time | PASS | calendar in VN wall clock (today 29/11/2026 marked) |
| FR-403 Escape closes the picker first, then the form | PASS | e2e test 6; the form stays open after the first Escape |
| Week starts Monday, today outlined, selected day filled black | PASS | matches Figma frame |
| Weekday headers match Figma | FAIL (low) | "T2 T3 T4 T5 T6 T7 CN" vs Figma "Mon Tue Wed Thu Fri Sat Sun" (F-A) |
| Footer and confirm label match Figma | FAIL (low) | "Hôm nay" and "Chọn" vs Figma "Today" and "Ok" (F-A) |

## Visual diff (qualitative; no pixel metric)

| Element | Figma | Actual | Result |
|---------|-------|--------|--------|
| Panel placement | below the field, arrow pointer up | same | OK |
| Month header | "Jan 2020" with « ‹ › » | "Tháng 11 2026" with « ‹ › » | OK (format per locale) |
| Weekday row | Mon … Sun | T2 … CN | FAIL (low), F-A |
| Day grid | 7 columns | 7 columns, Monday first | OK |
| Today | outlined | outlined (29) | OK |
| Selected day | black fill, white text | black fill, white text | OK |
| Previous and next month days | grey | grey | OK |
| Footer | "Today" (single centred button) | "Hôm nay" (left) and "Chọn" (right, in the time column) | FAIL (low), F-A, layout accepted |
| Time columns | hour, minute, second | hour, minute only | accepted (see row 80) |

## Deviations judged

- Hour and minute columns only: **accept** (see row 80).
- Footer split into "Hôm nay" and "Chọn" across the two columns: **accept.** The layout follows the picker's two-column structure; the copy is F-A.
- Weekday, footer and confirm copy: **FAIL** until D010 is decided (F-A).

## Fix list (FAIL)

1. F-A: see `verify-admin-setting-add-new-campaign.md`, item 1 (weekday headers, "Hôm nay", "Chọn").

## Concerns

- None beyond F-A.

**Status:** DONE_WITH_CONCERNS
**Summary:** row 78 opening, disabled days and Escape order pass; FAIL (low) on copy only.
**Concerns/Blockers:** F-A decision (D010).

## Round 2 (final)

**Verdict: PASS.** Escape order fix verified; copy accepted under F-A.

- Escape closes the picker itself and the form stays open: `picker-escape-closes-picker-only` passed (`p13-r2-focus-probe.cjs`). A second Escape closes the form.
- Opening, the calendar, disabled days and the selected-day style: e2e test 6 passed in the round-2 run; `FR-203 picker writes field` passed in `p13-verify-r2.cjs`.
- Weekday headers, "Hôm nay" footer and "Chọn" confirm are accepted under F-A.

Evidence: `plans/261109-1626-saa-2025-website/evidence/screens/admin-date-picker/r2-date-picker-open.png`.

**Status:** DONE
**Summary:** row 78 PASS on round 2 (Escape closes the picker only).
**Concerns/Blockers:** none for this row.
