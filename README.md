# SAA 2025 — Sun* Annual Awards website

Internal website for Sun* Annual Awards 2025 ("Root Further"): countdown and launch gate,
homepage, award system, Sun* Kudos (live board, hearts, secret boxes), Sunner profiles,
notifications and an admin area. Sign-in is Google OAuth restricted to `@sun-asterisk.com`.

## Stack

| Part | Where | Role |
|---|---|---|
| Frontend | repo root (`src/`) | Next.js 16 (App Router), React 19, Tailwind 4. Presentation only: it never reads or writes the database. |
| API | `backend/` | Go REST API, `/api/v1`. Owns every business read/write and all authorization. |
| Data/Auth | `supabase/` | Local Supabase: Google OAuth, Postgres (migrations + seed), private Storage. |

Architecture: [`docs/system-architecture.md`](docs/system-architecture.md).

## Prerequisites

- Node.js and npm (frontend)
- Docker (local Supabase)
- Go 1.25+, Supabase CLI, sqlc. On the reference machine these run inside WSL Ubuntu; see the
  toolchain section of [`backend/README.md`](backend/README.md).

## Local run

First-time setup (ES256 signing key, Google OAuth client, the `.env` values) is in
[`backend/README.md`](backend/README.md) under "Local Supabase (first time)". The `.env` files are
gitignored; copy them from the `*.env.example` files and never commit them.

On the reference machine the backend side runs in **WSL Ubuntu** (Docker, Supabase CLI, Go, sqlc)
and the frontend on **Windows** (Node). From Windows, run WSL commands through a login shell, for
example `wsl bash -lc 'cd /mnt/c/<repo>/backend && go test ./...'`; anything that expands `$VARS`
belongs in a small script run as `wsl bash -l /mnt/c/<path>/script.sh`.

**1. Database, auth and storage (WSL, repo root)**

```sh
supabase start                     # migrations, units seed, private kudo-images bucket
curl -fsS http://127.0.0.1:54321/auth/v1/health          # wait until it answers
# give the saa_api role a login; re-run after every `supabase db reset`
set -a; . backend/.env; set +a
docker exec -i supabase_db_saa-2025 psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  -v saa_api_password="$SAA_API_DB_PASSWORD" < backend/scripts/dev-db-role.sql
```

**2. Seed a scenario (WSL)**: `cd backend && set -a && . ./.env && set +a && SEED_SCENARIO=live go run ./cmd/seed`

| `SEED_SCENARIO` | Event row | What you see |
|---|---|---|
| `live` (default) | started 1 day ago, ceremony in 14 days | the whole site, demo kudos, hearts, boxes, an x2 heart campaign |
| `prelaunch` | starts in 2 days | every page redirects to `/countdown` |
| `after-ceremony` | started 30 days ago, ceremony 1 day ago | Homepage countdown reads 00 00 00 |

The seed is re-runnable and refuses non-local hosts. The launch gate keeps an event reading for
60 s, so after switching scenarios the frontend may take up to a minute to follow.

**3. Go API (WSL)**: `cd backend && set -a && . ./.env && set +a && go run ./cmd/api` — `:8080`,
`GET /healthz`. Restart it after changing Go code or `ADMIN_EMAILS`.

**4. Frontend (Windows, repo root)**

```sh
cp .env.example .env.local         # NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
                                   # NEXT_PUBLIC_API_BASE_URL, API_BASE_URL (publishable key only)
npm install
npm run dev                        # http://localhost:3000
```

Sign-in is real Google OAuth (company accounts only). For local testing without Google,
`npm run e2e:session` writes Playwright sessions for a demo Sunner and an admin
(`playwright/.auth/`, gitignored); re-run it after every reseed or `supabase db reset`.

## Tests

| Where | Command |
|---|---|
| Frontend (Windows) | `npm run lint && npm run typecheck && npm test && npm run build` |
| Go unit (WSL, `backend/`, `.env` loaded) | `go vet ./... && go test ./...` |
| Go integration (WSL, needs local Supabase) | `go test -tags integration ./...` — then reseed `live`: the suite clears the x2 campaign |
| End to end (Windows, whole stack running) | reseed `live`, `npm run e2e:session`, then `npx playwright test --workers=1` |
| Course checklist only | `npx playwright test e2e/checklist` — evidence in `plans/261109-1626-saa-2025-website/evidence/checklist/` |

`go test -race` needs cgo (gcc), which the reference WSL image does not have. Details:
[`backend/README.md`](backend/README.md) and [`e2e/README.md`](e2e/README.md).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Next.js dev server |
| `npm run build` / `npm start` | Production build / serve it |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest (`vitest run`) |
| `npm run e2e:session` | Write local test sessions for Playwright (no Google login) |
| `npm run test:e2e` | Playwright against the running local stack, one worker; see [`e2e/README.md`](e2e/README.md) |

Backend checks (`go build`, `go vet`, `go test`, integration tests, `sqlc generate`) are listed in
[`backend/README.md`](backend/README.md).

## Documentation

- [`docs/system-architecture.md`](docs/system-architecture.md) — architecture as implemented
- [`docs/project-changelog.md`](docs/project-changelog.md) — what each phase delivered
- [`docs/code-standards.md`](docs/code-standards.md) — conventions used in this repo
- [`docs/development-roadmap.md`](docs/development-roadmap.md) — phase status and remaining open items
- [`e2e/README.md`](e2e/README.md) — Playwright setup, local test sessions, specs
- [`docs/SCREENFLOW.md`](docs/SCREENFLOW.md) — screen flow overview; per-screen specs in `docs/screen-specs/`
- [`backend/README.md`](backend/README.md) — Go API: layout, local setup, route classes, adding routes
- [`plans/261109-1626-saa-2025-website/plan.md`](plans/261109-1626-saa-2025-website/plan.md) — phased implementation plan
