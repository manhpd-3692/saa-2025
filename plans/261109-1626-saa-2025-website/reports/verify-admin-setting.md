# Verify: Admin Setting list (F012, tracker row 72, `docs/figma-refs/admin/admin-setting.png`)

**Verdict: FAIL (low).** Behaviour matches the spec: columns, newest-first order, `DD/MM/YYYY - HH:mm` times, x{n} tag with hover hint, admin-only access. Two mismatches stop a PASS: the ID column is 96 px (Figma about 60 px), and the vi labels are Vietnamese where the Figma and D010 show English (F-A, shared with rows 73-80).

Method: standalone headless Chromium from the project's `@playwright/test`; viewport 1440×1024, DPR 1; `vi-VN` with `saa_locale=vi` (EN run with `en`); admin session from `playwright/.auth/admin.json` (values never printed); `live` seed; web :3000, Go :8080. Scripts in `C:\Users\PHANDU~1.MAN\AppData\Local\Temp\claude\23fbeeb88486407b\2dd50bdd-94af-4779-a405-12b95bd71853\scratchpad\` (`p13-verify.cjs`, `p13-verify-2.cjs`). E2E `npx playwright test e2e/admin-campaign-settings.spec.ts --workers=1`: run 1 11 passed (exit 0), run 2 11 passed (exit 0); tests 1 and 2 cover this row.

## Evidence

- Screenshots: `plans/261109-1626-saa-2025-website/evidence/screens/admin-setting/list-vi.png`, `list-hover-hint.png`, `en-list.png`, `user-forbidden.png`
- Reference: `docs/figma-refs/admin/admin-setting.png` (1440×1024)
- Results JSON: `C:\Users\PHANDU~1.MAN\AppData\Local\Temp\claude\23fbeeb88486407b\2dd50bdd-94af-4779-a405-12b95bd71853\scratchpad\p13-verify-results.json`, `p13-verify-2-results.json`

## Acceptance criteria

| AC | Result | Evidence |
|----|--------|----------|
| FR-101 columns ID, Tên, Thời gian, Thao tác | PASS | thead text in vi; EN gives ID, Name, Time, Actions |
| FR-101 title and Add button present | PASS | title "Cài đặt", button "Thêm campaign" (copy: F-A) |
| FR-101 name ends with x{n} tag | PASS | seeded row shows `x2`; probe row shows `x3` |
| FR-101 hover hint "Hệ số tim x3" | PASS | after hovering the name: text matches, visibility visible, opacity 1 |
| FR-102 newest start first | PASS | 25/12/2030, 23/12/2030, then 28/11/2026 |
| FR-102 time reads DD/MM/YYYY - HH:mm | PASS | "28/11/2026 - 01:48" (seed stored 18:48Z = 01:48 VN) |
| FR-103 empty message; Add still works | PASS (e2e test 2) | not re-run by hand |
| FR-405 row ⋯ offers Edit and Delete | PASS | see row 77 |
| FR-601 non-admin sees Forbidden; list 403 | PASS | user page "Không có quyền truy cập"; GET list 403; anonymous 401 |
| FR-002 English copy in EN | PASS | "Setting", "Add Campaign", ID/Name/Time/Actions |
| Layout matches Figma (table) | FAIL (low) | ID column 96 px vs Figma about 60 px (x 80–140); Name and Time shift right by about 36 px |

## Visual diff (qualitative; no pixel metric)

| Element | Figma | Actual | Result |
|---------|-------|--------|--------|
| Header row and dark table body | dark navy, 1px dividers | same | OK |
| Row height | about 64 px | about 64 px | OK |
| ID column | about 60 px wide | 96 px | FAIL (low), fix 1 |
| Name and Time start x | x≈152 and x≈632 | x≈188 and x≈668 | follows ID width |
| Row ⋯ icon | circle with dots, right | same | OK |
| Title and Add button | "Setting", "Add Campaign" | "Cài đặt", "Thêm campaign" | FAIL (low), F-A |
| x{n} tag | not in Figma | tag after name | accepted (FR-101, D001, G14) |

## Deviations judged

- x{n} tag inside the Name cell instead of a multiplier column: **accept.** FR-101 and D001 (G14) fix this design.
- Vietnamese title and button labels: **FAIL** until D010 is decided (F-A).

## Fix list (FAIL)

1. ID column: set the ID `th` and cell to about 60 px so Name and Time return to Figma x positions. Or request explicit acceptance of 96 px.
2. Copy: resolve F-A (decide D010; change `src/i18n/dictionaries/vi/campaigns.json` keys `campaigns.title` and `campaigns.add` if English labels win).

## Concerns

- The stall path (DEC-001, error with Retry) passes in both e2e runs; it writes an expected `list campaigns: timeout` ERROR line to `logs/api.log`.
- F-A also affects F010: the admin screens in vi keep English labels (see the memory note on `admin.json`), so the two admin areas disagree on Vietnamese copy.

**Status:** DONE_WITH_CONCERNS
**Summary:** row 72 list behaves to spec; FAIL (low) on ID column width and vi labels.
**Concerns/Blockers:** D010 needs a decision from the owner (English labels per Figma, or Vietnamese per FR-002).

## Round 2 (final)

**Verdict: PASS.** F-D fixed: the ID column is 60 px; Name sits at x≈152 and Time at x≈632, matching the Figma frame.

- Re-run on the round-2 build: `e2e/admin-campaign-settings.spec.ts` and `e2e/admin-overview-and-users.spec.ts` together, 24 passed, exit 0. Tests 1 and 2 cover this row.
- Browser checks (`p13-verify-r2.cjs`): columns, title, Add button, x{n} tag, hover hint (`Hệ số tim x2`, visible), newest-first order, `DD/MM/YYYY - HH:mm` times, admin-only access, EN copy.
- Focus (`p13-r2-focus-probe.cjs`): the keyboard-focused row ⋯ trigger shows a visible ring (`r2-focus-row-trigger.png`).
- Accepted: vi labels (F-A, D010 and FR-002, per the orchestrator decision).
- Accepted with reason: the ID cell is now small monospace hex. D005 makes the ID the first 8 characters of the campaign id, so the Figma's short numbers are placeholders. Monospace keeps the hex readable. Owner may ask for the body font instead.

Evidence: `plans/261109-1626-saa-2025-website/evidence/screens/admin-setting/r2-list-vi.png`, `r2-list-hover-hint.png`, `r2-en-list.png`, `r2-user-forbidden.png`, `r2-focus-row-trigger.png`.

**Status:** DONE
**Summary:** row 72 PASS on round 2 (ID column fixed to 60 px).
**Concerns/Blockers:** none for this row. D010 stays with the owner as a documentation item.
