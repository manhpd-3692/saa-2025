# Code Standards

Conventions the repo actually follows (read from the code at Phase 14). For structure see
[`system-architecture.md`](system-architecture.md); for Go setup, routes and error codes see
[`../backend/README.md`](../backend/README.md); for Playwright see [`../e2e/README.md`](../e2e/README.md).

## Contents

1. [Files and size](#files-and-size) 2. [Go API](#go-api) 3. [Next.js frontend](#nextjs-frontend)
4. [Copy and i18n](#copy-and-i18n) 5. [Testing layers](#testing-layers) 6. [Secrets and data](#secrets-and-data)
7. [Evidence and reports](#evidence-and-reports) 8. [Commits](#commits)

## Files and size

- Name files for what they do, long names are fine: TypeScript and Markdown in `kebab-case`
  (`kudo-compose-host.tsx`, `admin-table-format.ts`); Go in `snake_case` as Go expects
  (`kudo_board_read_service.go`, `wire_kudo_board.go`).
- Keep a code file near 200 lines or fewer; split by single purpose (no non-test file under `src/` exceeds 200 lines). Reach for composition over inheritance; business logic lives in services, not handlers or pages.
- Edit files in place; never add "enhanced" copies. Unit tests sit next to the module (`x.ts` and `x.test.ts`,
  `x.go` and `x_test.go`).
- Spec codes: comments cite the spec codes they implement (`FR-208`, `BR-004`, `SC-010`, `R17`), so a
  rule can be traced to `plans/261109-1626-saa-2025-website/spec/`.

## Go API

- **Layout.** `backend/internal/<capability>/` per capability (`kudo`, `gamification`, `profile`, `notification`,
  `admin`, `moderation`, `campaign`, `upload`, `auth`, `user`), shared plumbing in `config`, `dbx`, `httpx`, `events`.
  `internal/db` is sqlc output and is never edited.
- **Routes.** Each capability registers its routes in its own `cmd/api/wire_<capability>.go` through
  `registerRoutes(func(mux routeMux, d apiDeps) { ... })` with Go 1.22 method patterns
  (`"GET /api/v1/..."`). Never edit a shared route list.
- **Route classes.** Every route is wrapped in exactly one of `d.Routes.Public`, `Identity`, `Profile`, `Admin`
  (`internal/httpx/route_classes.go`); PROFILE is the default for a new route. The role is read only from
  `users.role`. `TestEveryRegisteredAPIRouteRequiresAToken` fails on a route that answers anything but 401
  without a token; `TestRegisteredCapabilitiesDoNotConflict` fails on a duplicate pattern.
- **Errors.** JSON envelope `{ "error": { "code", "message" } }` (`httpx/error_envelope.go`). Handlers log a
  failed request with `httpx.LogRequestFailure(r, err, msg, args...)`: ERROR, or INFO when only the caller hung
  up. A panic becomes 500 `internal_error` through `Recover`.
- **Database.** Queries are sqlc: write SQL in `backend/db/queries/<capability>.sql` (one file per capability,
  `-- name: X :one|:many`), run `sqlc generate` in `backend/`, commit the generated `internal/db/*.sql.go`. The
  schema source is `supabase/migrations`. Every request uses a deadline (5 s, exports 20 s) and writes go through
  `dbx.WithTx`. Add an index only for a measured need, as a forward migration.
- **Config.** Environment only (`internal/config`); a new key goes into `backend/.env.example`.
- Run `gofmt`, `go vet ./...` (also with `-tags integration`) before a commit.

## Next.js frontend

Next.js 16 differs from older versions: read `node_modules/next/dist/docs/` before writing routing code
(`AGENTS.md`). The browser never reads the database; it calls Go through `goApiServer` / `goApiBrowser`
(`src/lib/api/`), 5 s timeout, bearer token only.

- **Route groups.** `src/app/(shell)/` full chrome (Home, Awards, Community Standards, Kudos, Profile),
  `(minimal)/` Login, `admin/` role gate plus admin chrome, `countdown/` bare route, `auth/callback`. Feature code
  lives in `src/features/<feature>/`, shared UI in `src/components/`, clients and helpers in `src/lib/`.
- **Rendering.** The root layout exports `instant = false`; every page under `src/app/admin` and the shell,
  Login and other layouts that block on Go repeat it. All routes are dynamic.
- **Server by default.** Pages are Server Components; add `"use client"` only for state, effects or browser APIs.
  Heavy client code (Tiptap, panels) is loaded on demand, and the compose window is prefetched when idle.
- **Navigation and gate.** `src/proxy.ts` refreshes the session, applies the launch gate and redirects anonymous
  visitors. Admin call failures follow Go: 401 to Login, 403 to Forbidden, anything else an error with Retry.
- **Test hooks.** Elements that E2E reads carry `data-testid`; do not rely on copy for selectors.
- Layout target: desktop, at least 1280 px (R17); screens are designed on a 1440 px frame, widths scale as shares
  of the column rather than fixed pixels where a table or column must fit 1280 px.
- Run `npm run lint && npm run typecheck && npm test && npm run build` before a push.

## Copy and i18n

- Languages `vi` (master) and `en` (`src/i18n/locale-config.ts`). Dictionaries are one JSON file per
  namespace: `src/i18n/dictionaries/{vi,en}/<namespace>.json` (`common`, `shell`, `auth`, `kudos-board`,
  `admin`, `campaigns`, ...), listed in `locale-config.ts`; keys carry the namespace as a prefix (`shell.nav.about`). A phase adds its own namespace file instead of
  appending to a shared one.
- FR-002: every visible word comes from a dictionary and a key missing in `en` shows the Vietnamese text. Write
  the Vietnamese copy first and treat it as the reference; typed catalogs use `pickLocalized`.
- Copy still awaiting sign-off stays in the dictionaries so confirming it needs no code change.

## Testing layers

Prove a change at the lowest layer that can fail on a real bug; test the touched surface, widen when a shared
contract, config or helper moved. Safety-critical areas (auth, permissions, tokens, migrations, API contracts,
CI/config) always run in full.

| Layer | Command | Notes |
|---|---|---|
| Go unit | `go test ./...` in `backend/` | no database needed |
| Go integration | `go test -tags integration ./...` | files end in `_integration_test.go` with `//go:build integration`; need local Supabase; fixtures use **dated** data (kudos in 2004, campaigns in 2005) so they never collide with the live demo; they clean up their rows and hashtags; reseed `live` afterwards (x2 campaign is cleared) |
| Vitest | `npm test` | pure modules only, `src/**/*.test.ts`, node environment, no DOM |
| Playwright | `npm run test:e2e` | against the running stack, `workers: 1`, storage states from `npm run e2e:session`, reseed `live` first; checklist specs in `e2e/checklist/` |

- A test protects behaviour, a contract or a real regression; a bug fix gets a test that fails on the old code.
- No fake data or mocks to turn a build green. Do not skip failing tests.
- `go test -race` needs cgo (gcc), which the reference WSL image lacks; run it where gcc exists (the repo has no CI workflow yet).

## Secrets and data

- `.env*` files are gitignored (`!.env.example`); never commit, print or read them into docs. Add keys to the
  matching `.env.example` with placeholder values.
- The frontend holds the publishable Supabase key only. The service key is for local seed and purge tools, which
  refuse non-loopback hosts. HTTP clients that send it never follow redirects.
- `playwright/.auth/` and `logs/` are gitignored; test sessions are local-only (`e2e/support/README.md`).

## Evidence and reports

- Plan, phase files and reports: `plans/261109-1626-saa-2025-website/` (`plan.md`, `phase-NN-*.md`, `reports/`).
- Run evidence: `plans/261109-1626-saa-2025-website/evidence/` (`checklist/<category>/` screenshots,
  `checklist/final-gate/` logs, `p14-performance/` EXPLAIN output).
- Reports are named `{role}-{topic}.md`; keep them short, open questions last.

## Commits

Conventional commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`), one scope per commit, lint and
tests before a push. Phase work lands as `feat(<scope>): ...` followed by `docs(plan): phase N complete`.
