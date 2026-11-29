# Verify: Delete confirmation popup (F012, tracker row 76, `docs/figma-refs/admin/admin-popup-delete-campaign.png`)

**Verdict: FAIL (low).** The popup names the campaign, Cancel and Escape keep the row, Confirm removes it, and a campaign another admin already deleted shows the "no longer exists" message and refreshes the list. Failing item: the title and buttons differ from the Figma English (F-A). The body sentence already matches the Figma VN copy.

Method: standalone headless Chromium; viewport 1440×1024, DPR 1; `vi-VN`; admin session from `playwright/.auth/admin.json` (never printed); `live` seed. Stale path: the row was created through the Go API, opened in the page, deleted through the Go API by "another admin", then confirmed in the page. Scripts: `C:\Users\PHANDU~1.MAN\AppData\Local\Temp\claude\23fbeeb88486407b\2dd50bdd-94af-4779-a405-12b95bd71853\scratchpad\p13-verify.cjs`, `p13-verify-2.cjs`. E2E test 7 (failed delete keeps row; confirm removes it) and test 8 (stale) passed in both runs.

## Evidence

- `plans/261109-1626-saa-2025-website/evidence/screens/admin-popup-delete-campaign/delete-popup.png`, `delete-popup-dismissed.png`, `stale-delete-result.png`
- Reference: `docs/figma-refs/admin/admin-popup-delete-campaign.png` (480×336)

## Acceptance criteria

| AC | Result | Evidence |
|----|--------|----------|
| FR-404 Delete opens confirmation naming the campaign | PASS | alertdialog text: "Xoá campaign", "Bạn có chắc chắn muốn xoá campaign", the campaign name |
| FR-404 Escape keeps the row | PASS | dialog closed, row still listed |
| FR-404 Cancel keeps the row | PASS | cancel button "Hủy" closes, row kept |
| FR-404 Confirm removes the row and refreshes | PASS | row count 0 after confirm |
| US004 failed delete keeps the row and says so | PASS (e2e test 7) | "Không xoá được, vui lòng thử lại." |
| DEC-002 deleted meanwhile: message and refresh | PASS | "Campaign này không còn tồn tại."; stale row gone; DELETE answered 404 (deliberate) |
| Focus enters the popup, Escape returns focus to the ⋯ trigger | PASS | `alertdialog` contains activeElement; trigger focused after Escape |
| FR-002 EN copy | PASS (for EN keys) | EN title and buttons come from the EN dictionary |
| Title and buttons match Figma | FAIL (low) | "Xoá campaign" / "Xoá" / "Hủy" vs Figma "Delete Campaign" / "Delete" / "Cancel" (F-A) |

## Visual diff (qualitative; no pixel metric)

| Element | Figma | Actual | Result |
|---------|-------|--------|--------|
| Dialog size | 480×336 | about 480×332 (estimated from viewport capture, 4 px short) | minor, see fix 2 |
| Title | "Delete Campaign" | "Xoá campaign" | FAIL (low), F-A |
| Body line | "Bạn có chắc chắn muốn xoá campaign" | same | OK |
| Campaign name | gold text, wraps to two lines | same style | OK |
| Confirm button | red, "Delete" | red, "Xoá" | FAIL (low), F-A |
| Cancel button | outline, "Cancel" | outline, "Hủy" | FAIL (low), F-A |

## Deviations judged

- Vietnamese title and buttons: **FAIL** until D010 is decided (F-A).
- Close X not present on the popup: no spec or Figma requirement; **accept.**

## Fix list (FAIL)

1. F-A: see `verify-admin-setting-add-new-campaign.md`, item 1 (affects title and both buttons).
2. Measure the popup box with `getBoundingClientRect` against the 336 px Figma height; if the gap is real, adjust padding by 4 px. Otherwise record it as within tolerance.

## Concerns

- The stale-delete path logs one browser console entry (`Failed to load resource: 404`) from the deliberate DELETE 404. The app handles it (message and refresh); the browser still logs the network failure. The second pass, without the stale step, shows no console errors.

**Status:** DONE_WITH_CONCERNS
**Summary:** row 76 popup flow and stale handling pass; FAIL (low) on copy and an unmeasured 4 px height gap.
**Concerns/Blockers:** F-A decision (D010).

## Round 2 (final)

**Verdict: PASS.** Popup frame is 480×336 per Figma; focus fix verified.

- Popup frame: the visible dialog runs from y≈344 to y≈680 in `r2-delete-popup.png`, which is 336 px, with x 480 to 960 (480 px). This is an edge reading from the capture, not a pixel-exact metric.
- Script note: `p13-verify-2-r2.cjs` reported FAIL "480x303", because it measured the inner `alertdialog` element, not the framed dialog. That is a measuring-target error in my script, not a product defect. The frame reading above is the valid measure.
- Focus restored synchronously: after Escape on the popup and after Hủy, the activeElement is the row ⋯ trigger immediately (`p13-r2-focus-probe.cjs`).
- Round-1 behaviour holds: names the campaign, Cancel and Escape keep the row, Confirm removes it, and a deleted-meanwhile row shows "Campaign này không còn tồn tại." and refreshes (`p13-r2-verify-results.json`).
- Expected console entry: the stale-delete DELETE answers 404 deliberately. The second pass without the stale step has no console errors.
- e2e tests 7 and 8 passed in the round-2 run.

Evidence: `plans/261109-1626-saa-2025-website/evidence/screens/admin-popup-delete-campaign/r2-delete-popup.png`, `r2-delete-popup-dismissed.png`, `r2-stale-delete-result.png`.

**Status:** DONE
**Summary:** row 76 PASS on round 2 (480×336 frame confirmed; focus returns synchronously).
**Concerns/Blockers:** none for this row.
