# Verify: Row Actions menu (F012, tracker row 77, `docs/figma-refs/admin/admin-action-campaign.png`)

**Verdict: FAIL (low).** The menu offers exactly Edit and Delete, the keyboard model works, and the visual state matches the Figma (Edit highlighted with pencil icon, Delete with X). Two measured/copy items remain: the menu box is 1 px wider and 3 px taller than the Figma crop, and the labels are Vietnamese (F-A).

Method: standalone headless Chromium; viewport 1440×1024, DPR 1; `vi-VN`; admin session from `playwright/.auth/admin.json` (never printed); `live` seed. Scripts: `C:\Users\PHANDU~1.MAN\AppData\Local\Temp\claude\23fbeeb88486407b\2dd50bdd-94af-4779-a405-12b95bd71853\scratchpad\p13-verify.cjs`, `p13-verify-2.cjs`, `p13-menu-focus-capture.cjs`. E2E test 1 (⋯ offers Edit and Delete) passed in both runs.

## Evidence

- `plans/261109-1626-saa-2025-website/evidence/screens/admin-action-campaign/action-menu.png` (mouse-opened), `menu-focus-edit.png` (keyboard-opened, Edit focused)
- Reference: `docs/figma-refs/admin/admin-action-campaign.png` (163×124)

## Acceptance criteria

| AC | Result | Evidence |
|----|--------|----------|
| FR-405 ⋯ offers exactly Edit and Delete | PASS | menuitems "Sửa", "Xoá" (EN: "Edit", "Delete") |
| FR-405 Edit opens the edit form (row 75) | PASS | e2e test 4 |
| FR-404 Delete opens the popup (row 76) | PASS | see row 76 |
| Keyboard: Enter on ⋯ opens the menu and focuses the first item | PASS | activeElement role `menuitem`, text "Sửa" |
| Keyboard: Escape closes and returns focus to ⋯ | PASS | activeElement `campaign-actions` after Escape |
| Keyboard: Arrow keys move between items | NOT VERIFIED | not exercised by this run |
| Visual state of the Figma frame (Edit highlighted) | PASS | focused capture shows Edit highlighted, pencil icon; Delete with X icon |
| Menu box size vs Figma | FAIL (low) | captured 162×127 vs Figma 163×124 (1 px width, 3 px height) |
| Labels match Figma | FAIL (low) | "Sửa" / "Xoá" vs Figma "Edit" / "Delete" (F-A) |

## Visual diff

| Element | Figma | Actual | Result |
|---------|-------|--------|--------|
| Edit row, highlighted | dark grey fill, pencil icon | dark grey fill, pencil icon | OK (focused state captured) |
| Delete row | X icon, no fill | X icon, no fill | OK |
| Menu background and border | dark navy, rounded | same | OK (qualitative) |
| Size | 163×124 | 162×127 | FAIL (low), measured delta, not exact |
| Labels | Edit / Delete | Sửa / Xoá | FAIL (low), F-A |

The screenshot of the mouse-opened menu (`action-menu.png`) shows no highlight because no item had focus. That capture does not compare with the Figma frame; `menu-focus-edit.png` does.

## Deviations judged

- None accepted beyond the copy and size items above.

## Fix list (FAIL)

1. F-A: see `verify-admin-setting-add-new-campaign.md`, item 1.
2. Size: measure the menu's padding and item height against the 124 px Figma box. Adjust by 3 px, or record the delta as within tolerance and say so.
3. Keyboard: add an arrow-key check (ArrowDown moves focus to Delete, Escape returns focus) so the menu model is covered beyond Enter and Escape.

## Concerns

- None beyond the above.

**Status:** DONE_WITH_CONCERNS
**Summary:** row 77 menu items, keyboard entry and exit, and highlighted state pass; FAIL (low) on labels and a 3 px height delta.
**Concerns/Blockers:** F-A decision (D010).

## Round 2 (final)

**Verdict: PASS.** Menu size fix verified, exact match.

- Menu box measured from the element: 163×124 px, equal to the Figma frame (`p13-menu-focus-capture-r2.cjs`). Round 1 was 162×127.
- Focused state: Edit highlighted with pencil icon; Delete with X icon (`r2-menu-focus-edit.png`).
- Focus: Escape from the menu returns focus to the ⋯ trigger immediately (`p13-r2-focus-probe.cjs`).
- e2e test 1 passed in the round-2 run.
- Still not verified: ArrowDown and ArrowUp between menu items. This is a gap in the menu's keyboard coverage, not a failure. Flagged as an open item, not a blocker for this row.

Evidence: `plans/261109-1626-saa-2025-website/evidence/screens/admin-action-campaign/r2-menu-focus-edit.png`, `r2-action-menu.png`.

**Status:** DONE
**Summary:** row 77 PASS on round 2 (menu 163×124, exact).
**Concerns/Blockers:** arrow-key coverage of the menu is still missing (low; can be added as a follow-up test).
