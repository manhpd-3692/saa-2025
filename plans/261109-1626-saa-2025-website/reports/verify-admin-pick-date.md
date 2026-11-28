# Verify: Pick date (F012, tracker row 79, `docs/figma-refs/admin/admin-pick-date.png`)

**Verdict: FAIL (low).** Picking a day and a time writes `15/11/2027 - 10:30` into the field, the selected day shows the Figma's black fill, and the value saves as typed. The Figma frame shows two months side by side; the build shows one. That layout difference is accepted (below). The failing item is the copy (F-A).

Method: standalone headless Chromium; viewport 1440×1024, DPR 1; `vi-VN`; admin session from `playwright/.auth/admin.json` (never printed); `live` seed. Script: `C:\Users\PHANDU~1.MAN\AppData\Local\Temp\claude\23fbeeb88486407b\2dd50bdd-94af-4779-a405-12b95bd71853\scratchpad\p13-verify.cjs`. E2E test 6 passed in both runs.

## Evidence

- `plans/261109-1626-saa-2025-website/evidence/screens/admin-pick-date/pick-date-selected.png`
- Reference: `docs/figma-refs/admin/admin-pick-date.png` (576×324; two calendars side by side, no footer)

## Acceptance criteria

| AC | Result | Evidence |
|----|--------|----------|
| FR-203 a day is picked on a calendar | PASS | "Năm sau" then day 15 → field value day 15 |
| FR-203 a time is chosen for the same field | PASS | hour 10 and minute 30 → `15/11/2027 - 10:30` |
| FR-203 the chosen day is marked | PASS | `aria-pressed` true on day; black fill in screenshot |
| BR-007 typed and shown in Vietnam time | PASS | field and list use the VN wall clock |
| Selected day style matches Figma | PASS | black fill, white text (screenshot vs Figma 23 black) |
| Calendar layout matches Figma (two months) | accepted | one month shown (see deviations) |
| Copy matches Figma | FAIL (low) | "Chọn", "Tháng 11 2027", "T2…CN" vs English "Ok", "Jan 2020", "Mon…Sun" (F-A) |

## Visual diff (qualitative; no pixel metric)

| Element | Figma | Actual | Result |
|---------|-------|--------|--------|
| Layout | two calendars side by side (576 px wide) | one calendar with time columns (about 448 px wide) | accepted (see deviations) |
| Selected day | black fill | black fill | OK |
| Today | outlined box | outlined box | OK |
| Arrows « ‹ › » | in header | in header | OK |
| Weekday row | Mon … Sun | T2 … CN | FAIL (low), F-A |
| Footer | none in this frame | "Hôm nay" and "Chọn" | accepted (row 78) |

## Deviations judged

- One month instead of two side by side: **accept with reason.** The campaign form picks one day for each field (FR-203), so a two-month panel has nothing to show. The one-month calendar is the one reused from P11. The owner may still want the two-month layout; flag it if so.
- Weekday and confirm copy: **FAIL** until D010 is decided (F-A).

## Fix list (FAIL)

1. F-A: see `verify-admin-setting-add-new-campaign.md`, item 1.

## Concerns

- Decision needed: is the two-month panel wanted for the campaign picker? Current build follows FR-203; the Figma frame suggests otherwise.

**Status:** DONE_WITH_CONCERNS
**Summary:** row 79 pick flow and selected state pass; FAIL (low) on copy; one-month layout accepted with reason.
**Concerns/Blockers:** F-A decision (D010); owner to confirm one-month layout.

## Round 2 (final)

**Verdict: PASS.** Behaviour re-verified; the one-month layout stays an accepted deviation.

- Pick flow: "Năm sau", day 15, hour 10, minute 30 → field `15/11/2027 - 10:30`, and the day stays marked (`p13-verify-r2.cjs`, FR-203 pass).
- Picker closes on Escape without closing the form (`p13-r2-focus-probe.cjs`).
- e2e test 6 passed in the round-2 run.
- Accepted: one-month calendar (FR-203 picks one day per field; owner may still want the two-month panel, see round 1). Copy accepted under F-A.

Evidence: `plans/261109-1626-saa-2025-website/evidence/screens/admin-pick-date/r2-pick-date-selected.png`.

**Status:** DONE
**Summary:** row 79 PASS on round 2.
**Concerns/Blockers:** owner to confirm the one-month layout (accepted deviation).
