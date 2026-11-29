# Phase 13 — Admin campaign settings (F012)

## Context Links
- F012: `spec/admin-campaign-settings/{functional-spec.md, technical-spec.md}`; screens `SCR-admin-campaign-settings`, `SCR-admin-campaign-form`
- Contract: R09 (lookup consumer F008). Decisions: G14, AD12 (D002–D011), X04
- Schema from P1 (`campaigns` checks, `hearts.campaign_id on delete set null`); F008 `CampaignReader` (P2)
- Figma: admin settings / campaign form frames (docs/SCREENFLOW.md, Admin)

## Overview
- Priority: P3. Status: **complete (ef72dbf, pushed to `feat/saa-screens`)**. Effort: 6h. Delivery below.
- Checklist: outside the 8 categories (admin); feeds **Like Kudos** x2 campaign behaviour.
- `/admin/settings`: campaign table (start desc, `DD/MM/YYYY - HH:mm`, "x{n}" name tag + hover hint), add/edit
  modal (name 1–100, start/end, multiplier 2–10 default 2), delete confirmation; Go CRUD with validation.

## Key Insights
- Times typed in Asia/Ho_Chi_Minh, stored as instants; `ends_at` exclusive in F008 lookup (SC-006, RISK-03).
- Overlaps allowed; highest multiplier wins (G14, D002). Edit conflicts: last write wins (AD12).
- Delete never touches hearts' weight; `campaign_id` → null by FK (X04).
- Deleted elsewhere → 404 + message + refresh (DEC-002).

## Requirements
- FR-002, FR-101–FR-103, FR-201–FR-203, FR-401–FR-405, FR-601, FR-602, BR-001–BR-007, INT-001, US001–US004; SC-001–SC-008.

## Architecture
```
/admin/settings (server) → GET /api/v1/admin/campaigns → CampaignTable (+ RowMenu)
CampaignFormModal → POST | PATCH /api/v1/admin/campaigns[/id] → 422 field errors | router.refresh()
DeleteCampaignDialog → DELETE /api/v1/admin/campaigns/{id} → 204 | 404 refresh
Go CampaignService: BR-001..003 validation, BR-007 local-time parsing → campaigns.sql
```

## Related Code Files
Create (backend)
- `backend/internal/campaign/{campaign_handler.go, campaign_service.go, campaign_time_parsing.go}`, `backend/cmd/api/wire_campaign.go`, `backend/db/queries/campaigns.sql`
Create (frontend)
- `src/app/admin/settings/page.tsx`
- `src/features/campaigns/{campaign-table.tsx, campaign-row-menu.tsx, campaign-form-modal.tsx, date-time-field.tsx, delete-campaign-dialog.tsx, campaigns-api.ts}`
- `src/i18n/dictionaries/{vi,en}/campaigns.json`
- Tests: `backend/internal/campaign/campaign_time_parsing_test.go`, `backend/internal/campaign/campaign_integration_test.go`, `e2e/admin-campaign-settings.spec.ts`

## Implementation Steps
1. Validation + time parsing (unit tests incl. 23/12/2025 10:00 ICT).
2. CRUD handlers (ADMIN class), 404 on missing id.
3. Table + form modal + delete dialog from Figma; Escape on dirty form discards.
4. Tests incl. heart weight survival.

## Todo List
- [x] Validation + time parsing
- [x] CRUD endpoints
- [x] Settings UI
- [x] Tests

## Success Criteria (test plan)
- Go unit: SC-006 parsing; BR-001–BR-003 rules.
- Go integration: SC-002 (422 per field), SC-004 (403/401), SC-005 (heart keeps weight 2 after edit/delete), SC-006 (F008 lookup boundary), SC-007 (404 after delete elsewhere).
- Playwright: SC-001, SC-003, SC-008; add x2 campaign → heart on board counts 2 (Like Kudos cross-check).

## Scope Contract
- Changed: campaign Go package, settings UI.
- Impacted: F008 heart weighting (reads `campaigns`).
- Will verify: Go unit/integration (admin authz + data mutation → full), Playwright for modal flow; re-run F008 SC-003/SC-010 because the lookup's input data now comes from this UI.
- Deliberately skipped: other admin pages.

## Risk Assessment
| Risk | L | I | Mitigation |
|---|---|---|---|
| Time-zone edge mis-weight (RISK-03) | M | M | Shared exclusive-end rule; SC-006 |
| Multiplier column absent in design (RISK-01) | — | L | Name tag + hover hint (D001) |
| Copy drift (RISK-04) | H | L | Listed copy to confirm |

## Security Considerations
- ADMIN route class on all four endpoints; DB check constraints back the Go validation.

## Rollback
- Revert commits; campaigns can still be seeded via SQL; hearts unaffected.

## Next Steps
- Open items (copy to confirm): "Enter a campaign name.", "Name is too long (max 100).", "End must be after start.", "Enter a whole number from 2 to 10.", "Choose a start/end date and time.", "This campaign no longer exists.", "Could not save. Try again.", "Could not delete, try again.", "No campaigns yet.", "Could not load the data. Try again.".

## Delivery
Commit `ef72dbf` (`feat(campaigns): admin campaign settings`, pushed to `feat/saa-screens`). Screen tracker rows 72–80 Done (PASS, sha `ef72dbf`), one fix round each. Review: `reports/reviewer-phase-13.md` (first pass, then recheck after fix round 1): 0 critical. W1–W4 closed; R1 and R2 closed per the orchestrator, not yet recorded in the report (carry-over 5). Status DONE, with the open items below.

**Done**
- `/admin/settings`: newest start first, `DD/MM/YYYY - HH:mm` in Asia/Ho_Chi_Minh, `x{n}` name tag with hover hint, ID column 60 px monospace with full id on hover, admin only.
- Add and edit modal: name 1–100, start and end in one typeable date-time field with calendar icon, multiplier 2–10 (default 2 on create), close ×, Escape discards a dirty form, a failed save keeps the values.
- Edit (PATCH, last write wins, AD12) and delete (popup with confirm; 404 closes and refreshes, DEC-002). Edit and delete never touch heart weight; `hearts.campaign_id` goes null (X04).
- Backend: `CampaignService` validation (BR-001–003), BR-007 local-time parsing with embedded tzdata, parameterized `campaigns.sql` behind the admin route class; field errors 422, missing id 404, 401/403 matrix.
- F008 lookup boundary: start inclusive, end exclusive, highest multiplier wins on overlap.

**Fix rounds per screen** (tracker rows 72–80)

| Screen | Row | Fix rounds | Defect fixed |
|--------|-----|------------|--------------|
| A5 Admin - Setting | 72 | 1 | ID column 96 px → 60 px (F-D); Name and Time positions match the frame. Round 2 PASS |
| A6 add new Campaign | 73 | 1 | Malformed typed time shows the invalid-time message (F-C); wrong-typed fields are 422 (W3). Round 2 PASS. F-A, F-B accepted |
| A7 add Campaign (filled) | 74 | 1 | No code change; vi copy accepted under F-A. Round 2 PASS |
| A8 Edit Campaign | 75 | 1 | No code change; vi copy accepted under F-A. Round 2 PASS |
| Popup delete campaign | 76 | 1 | Focus handling on close and on removal. Round 2 PASS |
| Action - Campaign | 77 | 1 | Menu box sized to the frame (1 px width, 3 px height). Round 2 PASS |
| date picker | 78 | 1 | Escape closes the picker before the form (W4). Round 2 PASS |
| pick date | 79 | 1 | No code change; one-month layout accepted. Round 2 PASS |
| Dropdown chọn thời gian | 80 | 1 | Not recorded in the verify report; re-verified on the round-2 build, day-only defaults 00:00 / 23:59 (e2e test 6) |

**Checks on final code** (`ef72dbf`), as reported by the orchestrator
- gofmt clean; `go vet` 0; `go test` 0; `go test -tags integration` 0 (fix round 1, last Go change).
- Typecheck 0; lint 0; vitest 442 (39 files); `next build` 0.
- Playwright full suite 161/161 (1 worker) on final code. Campaign spec 12/12. Campaign and P11 specs 24/24 on re-verify.

**Review** (`reports/reviewer-phase-13.md`)
- First pass: DONE_WITH_CONCERNS. 0 critical, 4 warnings, 6 suggestions. W1 strict `YYYY-MM-DDTHH:mm` (length checked before parse). W2 crash-safe e2e snapshot in schema `e2e_p13_campaign_snapshot`, created in the same transaction as the delete. W3 wrong-typed name, start or end → 422; trailing JSON → 400; 4 KiB cap → 400. W4 picker closes itself on Escape.
- Recheck (fix round 1): W1–W4 closed. R1 snapshot restore only valid rows, broken snapshot dropped. R2 explicit column list in the restore.

**Deviations from plan**

| # | Deviation | Reason | Cost |
|---|-----------|--------|------|
| 1 | Vietnamese labels in `vi` (Figma shows English) | D010 "Vietnamese supplied with the dictionaries", FR-002; same as P11 and P12 | Copy sign-off (carry-over 1) |
| 2 | Multiplier field in the form; close × on the modal | FR-201, FR-403; the frame shows no multiplier row | Accepted in verify row 74 |
| 3 | Single typeable date-time field with calendar icon | Form contract FR-203 | Visual check passed (rows 73, 78) |
| 4 | Minute precision, no seconds column | Spec minute format (§13) | Owner to confirm (carry-over 3) |
| 5 | One-month calendar reused from P11 (additive change to `date-range-calendar.tsx`) | FR-203 picks one day per field | Owner may want two months (carry-over 3); P11 specs green |
| 6 | Day-only pick: 00:00 start, 23:59 end | Frame values | None |
| 7 | No outside-click close, no skeleton loading | Not recorded in reports (outside-click is deliberate per reviewer) | Visual only |
| 8 | 422 body uses the shared F005 envelope `{error:{code,message,fields:[{field,code}]}}` | Project-wide envelope; codes let i18n own copy (reviewer S1: acceptable) | Technical spec must be amended (carry-over 2) |

**Open carry-overs**

| # | Item | Owner | Done when |
|---|------|-------|-----------|
| 1 | Vietnamese copy sign-off (F-A, D010): campaign labels, buttons, picker weekdays, footer and confirm, time group labels | User (copy owner) | Wording approved or updated in `src/i18n/dictionaries/vi/campaigns.json` |
| 2 | F012 technical spec 422 shape (F-B, reviewer S1): amend §3.1 A2 and §4.5 to the F005 envelope | Spec owner (user) | Spec text matches `campaign_handler.go` |
| 3 | Confirm one-month picker layout and minute precision (no seconds) | User | Accepted in writing, or two-month panel and seconds added |
| 4 | **Open at P14.** Not recorded as done. Reviewer suggestions: S2 Cf/Zl/Zp in names (mirror frontend); S3 year bounds; S5 `e2e/admin-campaign-settings.spec.ts` is 423 lines against the 200-line rule (split by describe block); S6 stale-edit overwrite (optional `updatedAt` guard) | P14 owner | Each fixed or accepted in writing |
| 5 | `reviewer-phase-13.md` still records R1 as open and R2 as a suggestion | Reviewer | Recheck section records R1 and R2 closed on `ef72dbf` |
| 6 | Saved outputs for the final-code checks (Go, vitest, Playwright 161/161, campaign 12/12) are not verified under `evidence/` by this sync | Tester | Logs saved on `ef72dbf`, counts match this section |
| 7 | Stale empty `.git/index.lock` keeps reappearing (environment) | P14 owner | **Open at P14.** Root cause found: WSL and Windows git rewrite the index alternately; workaround `GOFLAGS=-buildvcs=false`. No clean-run proof yet. Root cause found; a clean run leaves no lock |
