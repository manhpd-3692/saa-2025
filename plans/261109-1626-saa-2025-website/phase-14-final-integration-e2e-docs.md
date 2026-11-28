# Phase 14 — Final integration, E2E and docs

## Context Links
- Course categories: `docs/SCREENFLOW.md` § Course Checklist Categories; `reports/codex-review-specs-and-plans.md` § Course checklist coverage
- All feature specs (`spec/*/technical-spec.md` § 5.1 Technical Verification)
- Docs rules: `.claude/rules/documentation-management.md`

## Overview
- Priority: P1. Status: **complete (code commit `08415a1`, pushed)**. Effort: 8h. Delivery below.
- Checklist: all 8 — Login, Homepage SAA, Hệ thống giải, Countdown Prelaunch, Đa ngôn ngữ, Sun* Kudos, Viết Kudos, Like Kudos.
- One E2E evidence run per category with a named fixture, cross-feature regression, performance sanity on aggregate
  reads, copy reconciliation, visual pass at 1280 px, and project docs.

## Key Insights
- Each category needs a fixture + expected result (Codex top-5 #5). Seeds: `prelaunch` (Countdown), `live` (most), `after-ceremony` (Homepage zero).
- Google OAuth runs manually once per day of reporting; automated E2E reuses captured storageState (user + admin accounts).
- Indexes added only if measured need (F006/F007/F010 open items) via a new forward migration.

## Requirements
- Every SC listed in phases 1–13 green in the final code.
- Desktop acceptance at 1280 px; horizontal scroll below (R17).

## Architecture
```
e2e/checklist/<category>.spec.ts  ──► Next (3000) ─► Go (8080) ─► local Supabase
fixtures: SEED_SCENARIO + storageState(user, admin) + seeded x2 campaign
```

## Related Code Files
Create
- `e2e/checklist/{login,homepage-saa,he-thong-giai,countdown-prelaunch,da-ngon-ngu,sun-kudos,viet-kudos,like-kudos}.spec.ts`
- `docs/system-architecture.md`, `docs/code-standards.md`, `docs/development-roadmap.md`, `docs/project-changelog.md` (via `doc-writer`)
- `supabase/migrations/*_performance_indexes.sql` (only if measured need)
Modify: `README.md` (local run: supabase start, seed, go run, npm run dev), dictionaries for confirmed copy (owning phase namespaces)

## Implementation Steps
1. Checklist E2E per category (fixture → steps → expected):
   - Login: company account → `/`; non-company → `domain_not_allowed`; missing profile recovery; admin vs user.
   - Homepage SAA: chrome, ceremony countdown running (`live`), stops at 00 (`after-ceremony`), event fallback.
   - Hệ thống giải: six cards, deep links, scroll-spy, Signature dual prize.
   - Countdown Prelaunch: `prelaunch` gate, 30 s boundary, wrong device clock, exempt Login/callback, no shell.
   - Đa ngôn ngữ: VN/EN on Login + signed-in pages, persistence, fallback, disabled while composing.
   - Sun* Kudos: blocks load/empty/retry, filters, paging, detail link, anonymous payload incl. images.
   - Viết Kudos: files allowed/refused, max five, sanitized content, owner-only edit, retained input, anonymous edit vs notices.
   - Like Kudos: PUT/DELETE persistence, x2 weight across card/detail/ranking, sender denied, campaign failure revert.
2. Full Go suite `go test ./... && go test -tags integration -race ./...`; `npm run lint && npm run build && npm test`.
3. EXPLAIN on board/profile/admin aggregate queries with demo volume; add indexes only if needed.
4. Copy reconciliation: replace "copy to confirm" strings with confirmed text where supplied; list leftovers.
5. Visual pass vs Figma at 1280 px per screen.
6. `doc-writer`: architecture, code standards, roadmap, changelog.
7. `reviewer` on whole diff; `delivery-tracker` updates plan status.

## Todo List
- [x] 8 checklist E2E specs
- [x] Full Go + frontend suites
- [x] Query performance check
- [ ] Copy reconciliation (blocked: needs approved copy, see Delivery)
- [x] Visual pass
- [x] Docs
- [x] Review + status update

## Success Criteria
- All 8 checklist specs green with recorded evidence (screenshots/traces) per category.
- Full suites green; no skipped safety-critical tests.
- Docs reflect final architecture; plan phases marked complete.

## Scope Contract
- Changed: E2E specs, docs, optional index migration, copy.
- Impacted: everything (final gate).
- Will verify: full suites (final release gate; migrations/auth/API contracts are safety-critical → full).
- Deliberately skipped: nothing.

## Risk Assessment
| Risk | L | I | Mitigation |
|---|---|---|---|
| storageState tokens expire | H | L | Recapture before run; documented in `e2e/README.md` |
| Late copy changes | M | L | Copy lives in dictionaries; no code change |
| Flaky timing tests | M | M | Fake clocks in Vitest; seeds relative to now; retries off for safety-critical |

## Security Considerations
- Verify no secrets in repo/`.env*` committed; confirm `anon` grants still absent after any index migration.

## Rollback
- E2E/docs additive; index migration reversible by a follow-up drop migration.

## Next Steps
- Release decisions outside specs: hosting target, real `start_at`/`ceremony_at` values, font licence.

## Delivery
Commit: `08415a1` (pushed to `feat/saa-screens`). Base `cf11ce6`; uncommitted diff of 13 tracked files plus
untracked testkit and e2e files. Status complete for the code and evidence; the reviewer recheck and the manual items
below remain open.

**Done**
- 8 checklist specs `e2e/checklist/{login,homepage-saa,he-thong-giai,countdown-prelaunch,da-ngon-ngu,sun-kudos,viet-kudos,like-kudos}.spec.ts`: 38 tests green; evidence in `evidence/checklist/<category>/`.
- Sidebar own-stats `GetViewerKudoStats` rewritten (typical viewer 302 ms to 0.17 ms at scale). No migration; `kudos_public_receiver_idx` kept on the measured win.
- Visual 1280: overflow fixed on `/kudos`, `/admin`, `/admin/users`. All 16 pages show no overflow at 1280; horizontal scroll at 1024. FAB overlaps the Phòng ban filter at 1280×800 (by design, noted).
- Docs: changelog, system architecture (performance notes), new `docs/code-standards.md`, `docs/development-roadmap.md`, `backend/README.md`, `e2e/README.md`, root `README.md`.

**Checks on final code**

| Gate | Result | Evidence |
|------|--------|----------|
| gofmt, `go vet`, `go vet -tags integration` | 0 | `final-gate/go-gate.log` |
| `go test ./...` and `go test -tags integration ./...` | 0 | `final-gate/go-gate.log` |
| `go test -race` | not runnable (cgo; probe exit 2) | `final-gate/go-gate.log` |
| lint, typecheck | 0 | `final-gate/npm-lint-r2.log`, `npm-typecheck-r2.log` |
| vitest | 446 passed (40 files) | `final-gate/npm-test-r2.log` |
| `next build` | 0, compiled | `final-gate/npm-build-r2.log` |
| Playwright full suite, 1 worker, after reseed | 202/202 | `final-gate/pw-full-run3.log` |
| FAB spec repeated 10× | 110/110 | `final-gate/pw-app-shell-repeat10.log` |

**Performance** (`evidence/p14-performance/`, scale: 63k kudos, 315k hearts)
- Highlight top 5: about 230–350 ms. Within the 5 s deadline; cache or stored heart total is the next step if volume grows.
- Admin deep pages: about 0.5 s. Review text search `%cảm ơn%`: up to about 1.5 s. Both within 5 s.

**Review** (`reports/reviewer-phase-14.md`): DONE_WITH_CONCERNS. 0 critical. W1–W3 fixed (prefetch on intent plus immediate mount; chunk-load failure; focus target), recheck closed W1–W3; the one new recheck warning (`requested` ref never reset for a repeated `?editKudo=`) is fixed in `08415a1`. W4 resolved: Playwright traces go to `logs/playwright/test-results` (gitignored via `/logs/`); the evidence PNG set (~45 MB) is still tracked.

**Deviations from plan**

| # | Deviation | Reason | Cost |
|---|-----------|--------|------|
| 1 | Compose chunk prefetched on intent (pointer or focus on the FAB), then mounted at once, instead of lazy mount on click | Lazy mount stole focus (P3 FAB flake root cause) | About 146 KiB gzip fetched on intent (`final-gate/compose-chunk-size.txt`); none before pointing |
| 2 | Sidebar stats sum hearts per received kudo behind an `OFFSET 0` fence | Planner aggregated every kudo and heart per viewer | Fence is a planner trick; a refactor can regress (P7 carry-over 10 re-run here) |
| 3 | Seed still needs `SUPABASE_SERVICE_KEY` for a DB-only reseed | Accepted (P7 S-D) | Local setup needs the key |
| 4 | Checklist specs reseed `live` in `afterAll` | Shared seed data | A killed worker skips `afterAll`; README says reseed |

**Open carry-overs**

| # | Item | Owner | Done when |
|---|------|-------|-----------|
| 1 | ~~Reviewer recheck of W1–W3~~ closed: recheck section in `reviewer-phase-14.md`; new warning fixed in `08415a1` | Reviewer; main agent | Done |
| 2 | Real Google sign-in and sign-out, company and non-company accounts (P3 carry-over 1) | User | Result recorded in a verify report |
| 3 | Real `start_at` and `ceremony_at` values | User | Values set and countdown checked |
| 4 | Full-resolution design exports (logo, P3 carry-over 7) | User | Native-size files swapped in |
| 5 | Copy reconciliation: approved text for "copy to confirm" strings | User (copy owner) | Dictionaries updated; leftovers listed |
| 6 | `go test -race` not run (cgo) | User / CI | Exit 0 on a host with gcc or in CI |
| 7 | ~45 MB of PNG evidence tracked under `evidence/` (W4) | P14 owner | Commit only the final run or a subset, or move to a release artifact |
| 8 | Stale `.git/index.lock` (P13 carry-over 7): WSL and Windows git rewrite the index alternately; workaround `GOFLAGS=-buildvcs=false` | P14 owner | One git host per session, or a clean run leaves no lock |
| 9 | Write-kudo e2e leaves "E2E …" kudos in the `live` seed (P9 carry-over 9) | P14 owner | Specs clean up, or a separate seed is used |
| 10 | Other phase carry-overs with no P14 fact yet: P3 #8; P4 S2/S5/S6; P7 #1, #6, #7, #13, #17; P9 #9 (row 9 above); P10 #5; P11 #4, #5, #9; P12 #3, #5; P13 #4 | Per phase file | Each stays open until its phase file marks it closed |
| 11 | Reviewer suggestions 2–4 (orphan hashtag cleanup in `testkit`, client timeout on seed HTTP client, e2e split already closed as P9 #10) | P14 owner | Each fixed or accepted in writing |

**Watch items (not blockers)**
- Highlight cost grows with hearts. Re-measure before the next volume step.
- The `OFFSET 0` fence in the sidebar stats query is a risk row; EXPLAIN is in `evidence/p14-performance/`.
