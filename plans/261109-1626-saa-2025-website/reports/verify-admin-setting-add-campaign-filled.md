# Verify: Add Campaign, filled and saved (F012, tracker row 74, `docs/figma-refs/admin/admin-setting-add-campaign-filled.png`)

**Verdict: FAIL (low).** The filled form shows the Figma values, saves, and the new row appears in the list without a reload, with its times stored correctly in Vietnam time. The only failing item is the vi copy (F-A).

Method: standalone headless Chromium; viewport 1440×1024, DPR 1; `vi-VN`, `saa_locale=vi`; admin session from `playwright/.auth/admin.json` (never printed); `live` seed. Filled values are the Figma frame's: name "Campaign x2 heart release landing page" (with the test prefix `E2E P13 ` so cleanup finds it), start `23/12/2030 - 00:00`, end `23/12/2030 - 23:59`, multiplier 2. Scripts: `C:\Users\PHANDU~1.MAN\AppData\Local\Temp\claude\23fbeeb88486407b\2dd50bdd-94af-4779-a405-12b95bd71853\scratchpad\p13-verify.cjs`. E2E test 3 (valid save, double click) passed in both runs.

## Evidence

- `plans/261109-1626-saa-2025-website/evidence/screens/admin-setting-add-campaign-filled/filled.png`, `after-save-list.png`
- Reference: `docs/figma-refs/admin/admin-setting-add-campaign-filled.png` (1440×1024)
- Stored instant: API read after save shows the UTC instant for each VN wall-clock time (`10:00 VN` → `03:00Z` probe; `23:59 VN` → `16:59Z` edit check)

## Acceptance criteria

| AC | Result | Evidence |
|----|--------|----------|
| FR-201 typed values shown as in the Figma frame | PASS | name, `23/12/2030 - 00:00`, `23/12/2030 - 23:59`, multiplier 2 |
| FR-203 typed date-time accepted and kept | PASS | field value read back before save |
| FR-401 valid save closes the form | PASS | form detached after submit |
| FR-401 list shows the new row without reload | PASS | new row found with its id; `router.refresh()` path |
| FR-102 new row times read `23/12/2030 - 00:00` and `23/12/2030 - 23:59` | PASS | exact strings |
| BR-007 times stored as instants (Asia/Ho_Chi_Minh) | PASS | DB/API instants match VN wall clock |
| BR-003 multiplier 2 stored and shown as x2 | PASS | "x2" tag on the new row |
| FR-002 EN copy | PASS | see row 73 |
| Labels and buttons match Figma | FAIL (low) | vi copy: "Ngày bắt đầu", "Ngày kết thúc", "Hệ số tim", button "Thêm campaign" vs Figma English (F-A) |

## Visual diff (qualitative; no pixel metric)

| Element | Figma | Actual | Result |
|---------|-------|--------|--------|
| Filled name text | "Campaign x2 heart release landing page" | same text, prefixed `E2E P13 ` for test (fixture) | OK (fixture prefix only) |
| Start field | `23/12/2025 - 00:00` with calendar icon | `23/12/2030 - 00:00` with calendar icon | OK (year is the fixture's) |
| End field | `23/12/2025 - 23:59` with calendar icon | `23/12/2030 - 23:59` | OK |
| Focus ring | not in frame | yellow ring on the focused field | OK (focus state) |
| Multiplier row | not in frame | "Hệ số tim 2" | accepted (FR-201) |
| Primary button | "Add Campaign" | "Thêm campaign" | FAIL (low), F-A |

## Deviations judged

- Multiplier row: **accept** (FR-201, D001/G14).
- Vietnamese labels: **FAIL** until D010 is decided (F-A).

## Fix list (FAIL)

1. F-A: see `verify-admin-setting-add-new-campaign.md`, item 1.

## Concerns

- The fixture campaign was removed after the run (no `E2E P13` rows left in the DB after the run and reseed).

**Status:** DONE_WITH_CONCERNS
**Summary:** row 74 save path and stored times pass; FAIL (low) on vi labels only.
**Concerns/Blockers:** F-A decision (D010).

## Round 2 (final)

**Verdict: PASS.** Re-verified on the round-2 build; the only round-1 item was the vi copy, now accepted (F-A).

- Filled values match the Figma frame; save closes the form; the new row appears without reload (`p13-verify-r2.cjs`).
- Times read `23/12/2030 - 00:00` and `23/12/2030 - 23:59`; the API read-back stores them as the VN wall-clock instants.
- e2e test 3 (valid save with double click) passed in the round-2 run (24 of 24 with the overview spec).

Evidence: `plans/261109-1626-saa-2025-website/evidence/screens/admin-setting-add-campaign-filled/r2-filled.png`, `r2-after-save-list.png`.

**Status:** DONE
**Summary:** row 74 PASS on round 2.
**Concerns/Blockers:** none for this row.
