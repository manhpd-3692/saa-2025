# Verify: Edit Campaign (F012, tracker row 75, `docs/figma-refs/admin/admin-setting-edit-campaign.png`)

**Verdict: FAIL (low).** Edit opens filled with the stored values, the change saves (PATCH 200), the row shows the new end time, the API read-back is correct, and stored heart weights are kept (e2e test 9). The failing item is copy: the vi title and button differ from the Figma English (F-A).

Method: standalone headless Chromium; viewport 1440×1024, DPR 1; `vi-VN`; admin session from `playwright/.auth/admin.json` (never printed); `live` seed. Scripts: `C:\Users\PHANDU~1.MAN\AppData\Local\Temp\claude\23fbeeb88486407b\2dd50bdd-94af-4779-a405-12b95bd71853\scratchpad\p13-verify.cjs` and `p13-verify-2.cjs`. E2E tests 5, 8 and 9 cover this row and passed in both runs.

## Evidence

- `plans/261109-1626-saa-2025-website/evidence/screens/admin-setting-edit-campaign/edit.png`, `edit-changed-end.png`, `after-save-list.png`
- Reference: `docs/figma-refs/admin/admin-setting-edit-campaign.png` (1440×1024)
- Note: `after-save-list.png` was captured before the list refresh finished and still shows the old end time. The post-refresh value is proven by the run-2 assertion and the API read-back, not by that image.

## Acceptance criteria

| AC | Result | Evidence |
|----|--------|----------|
| FR-202 opens with stored name, start, end, multiplier | PASS | `23/12/2030 - 00:00`, `23/12/2030 - 23:59`, multiplier 2 read back |
| FR-401 valid save closes and the list shows the change | PASS | PATCH 200; row end shows `24/12/2030 - 23:59` within 8 s (run 2) |
| FR-401 change persisted | PASS | API `endsAt` `2030-12-24T16:59:00Z` (VN 23:59) |
| US003 same rules as add apply | PASS | e2e test 4 (failed save keeps the form open with typed values) |
| FR-403 Escape on changed form discards | PASS | e2e test 5 |
| BR-005 edit keeps hearts' stored weight | PASS | e2e test 9 (x3 heart stays 3 after edit and delete); `hearts.weight` is stored per heart |
| DEC-002 edit of a deleted campaign says it is gone | PASS | e2e test 8 (see row 76) |
| FR-002 EN copy | PASS (for EN keys) | "Edit Campaign" in EN; vi title "Sửa campaign" (F-A) |
| Title and button match Figma | FAIL (low) | "Sửa campaign" / "Lưu campaign" vs Figma "Edit Campaign" / "Save Campaign" (F-A) |

## Visual diff (qualitative; no pixel metric)

| Element | Figma | Actual | Result |
|---------|-------|--------|--------|
| Values | name, `23/12/2025 - 00:00`, `23/12/2025 - 23:59` | same (fixture year 2030) | OK |
| Layout | 560 px wide dialog, two date fields side by side | same; extra multiplier row | accepted (FR-201) |
| Title | "Edit Campaign" | "Sửa campaign" | FAIL (low), F-A |
| Primary button | "Save Campaign" | "Lưu campaign" | FAIL (low), F-A |
| Close X | not in frame | top right | accepted (FR-403) |

## Deviations judged

- Multiplier row and close X: **accept** (FR-201, FR-403).
- Vietnamese title and button: **FAIL** until D010 is decided (F-A).

## Fix list (FAIL)

1. F-A: see `verify-admin-setting-add-new-campaign.md`, item 1.

## Concerns

- List refresh after save is asynchronous (`router.refresh()`): a read right after the dialog closes can show the old value for a moment. This is the normal refresh path, not a defect, but a manual check must wait.

**Status:** DONE_WITH_CONCERNS
**Summary:** row 75 edit, persistence and weight preservation pass; FAIL (low) on vi title and button.
**Concerns/Blockers:** F-A decision (D010).

## Round 2 (final)

**Verdict: PASS.** Re-verified on the round-2 build.

- Edit opens filled; a changed end saves (PATCH 200); the refreshed row shows the new end once the refresh lands. The API read-back agrees (`p13-verify-2-r2.cjs`).
- Settled after-save capture: row shows `30/12/2030 - 10:00` and `01/01/2031 - 23:59` after the wait (`r2-after-save-settled.png`, from `p13-r2-edit-settled-shot.cjs`).
- Correction to round 1: `r2-after-save-list.png` was taken right after the dialog closed and still shows the old end. It is superseded by the settled capture. Do not use it as the after-save state.
- Heart weights kept on edit: e2e test 9 passed in the round-2 run.
- e2e tests 5 and 8 passed in the round-2 run; test 5 covers Escape discards on a changed form.

Evidence: `plans/261109-1626-saa-2025-website/evidence/screens/admin-setting-edit-campaign/r2-edit.png`, `r2-edit-changed-end.png`, `r2-after-save-settled.png`.

**Status:** DONE
**Summary:** row 75 PASS on round 2.
**Concerns/Blockers:** none for this row.
