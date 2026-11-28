# Verify: Time range dropdown (F012, tracker row 80, `docs/figma-refs/admin/admin-dropdown-time-range.png`)

**Verdict: FAIL (low).** The time columns select hour and minute, the header shows the chosen time, the value lands in the field, and a day-only pick gives 00:00 for the start and 23:59 for the end, matching the Figma frame's values. Failing items: the confirm label ("Chọn" vs Figma "Ok") and the copy (F-A). The missing seconds column is accepted (below).

Method: standalone headless Chromium; viewport 1440×1024, DPR 1; `vi-VN`; admin session from `playwright/.auth/admin.json` (never printed); `live` seed. Script: `C:\Users\PHANDU~1.MAN\AppData\Local\Temp\claude\23fbeeb88486407b\2dd50bdd-94af-4779-a405-12b95bd71853\scratchpad\p13-verify.cjs`. E2E test 6 passed in both runs.

## Evidence

- `plans/261109-1626-saa-2025-website/evidence/screens/admin-dropdown-time-range/time-columns.png`
- Reference: `docs/figma-refs/admin/admin-dropdown-time-range.png` (404×371; the frame shows a single calendar with a "Today" footer and time columns)

## Acceptance criteria

| AC | Result | Evidence |
|----|--------|----------|
| FR-203 time typed or chosen for start and end | PASS | hour 10, minute 30 → field `15/11/2027 - 10:30` |
| FR-203 header shows the chosen time | PASS | "10:30" in the header; "--:--" when nothing chosen |
| BR-007 times in Vietnam time | PASS | field value and list agree |
| Day-only pick: start 00:00, end 23:59 | PASS | "Hôm nay" gives `29/11/2026 - 00:00`; end day picks give `23:59` (e2e test 6) |
| Seconds column per Figma (`00:00:00`) | accepted | see deviations |
| Confirm label matches Figma | FAIL (low) | "Chọn" vs Figma "Ok" (F-A) |
| Copy matches Figma | FAIL (low) | "Giờ" and "Phút" group labels, "--:--" placeholder vs Figma English time columns (F-A) |

## Visual diff (qualitative; no pixel metric)

| Element | Figma | Actual | Result |
|---------|-------|--------|--------|
| Time header | "00:00:00" | "--:--" then "10:30" | accepted (minute precision) |
| Columns | hour, minute, second | hour, minute | accepted (see deviations) |
| Selected value | highlighted cell | highlighted cell (10 and 30) | OK |
| Confirm button | "Ok", black, bottom right | "Chọn", black, bottom right | FAIL (low), F-A |
| Footer | "Today" in the calendar | "Hôm nay" in the calendar footer | FAIL (low), F-A |

## Deviations judged

- No seconds column: **accept with reason.** The spec's display and storage format is `DD/MM/YYYY - HH:mm` (`TIME_DISPLAY_FORMAT`, § 13), and campaign times are stored to the minute. A seconds column would collect values the system neither stores nor shows. Owner may still want seconds; flag it if so.
- Confirm label "Chọn": **FAIL** until D010 is decided (F-A).

## Fix list (FAIL)

1. F-A: see `verify-admin-setting-add-new-campaign.md`, item 1 (confirm label and group labels).

## Concerns

- Confirm with the owner that minute precision is final (a seconds column would change the stored format).

**Status:** DONE_WITH_CONCERNS
**Summary:** row 80 time selection, value write and day-only defaults pass; FAIL (low) on the confirm label and copy; seconds column accepted with reason.
**Concerns/Blockers:** F-A decision (D010); owner to confirm minute precision.

## Round 2 (final)

**Verdict: PASS.** Time selection and the day-only defaults re-verified; the Figma seconds column stays an accepted deviation.

- Hour and minute selection writes the field; the header shows the chosen time (`p13-verify-r2.cjs`, `FR-203 picker writes field` passed).
- Day-only pick gives 00:00 start and 23:59 end: e2e test 6 passed in the round-2 run.
- Picker closes on Escape, form open (`p13-r2-focus-probe.cjs`).
- Accepted: no seconds column (minute format per spec § 13). Confirm label "Chọn" and copy accepted under F-A.

Evidence: `plans/261109-1626-saa-2025-website/evidence/screens/admin-dropdown-time-range/r2-time-columns.png`.

**Status:** DONE
**Summary:** row 80 PASS on round 2.
**Concerns/Blockers:** owner to confirm minute precision (accepted deviation).
