# Development Roadmap

Status of the SAA 2025 website phases. The plan of record is
[`plans/261109-1626-saa-2025-website/plan.md`](../plans/261109-1626-saa-2025-website/plan.md) (phase files next
to it); this page is the reader's summary. What each phase changed: [`project-changelog.md`](project-changelog.md).
Current structure: [`system-architecture.md`](system-architecture.md).

## Phases

All 14 phases are built. Phases 1 to 13 are committed; Phase 14 is complete in the working tree and waits for its commit.

| Phase | Scope | Status | Commit |
|---|---|---|---|
| 1 | Foundation and bootstrap | Complete | `1ecb8cb` |
| 2 | End-to-end risk path (sign-in, kudos, hearts, boxes, moderation) | Complete | `bb599fd` |
| 3 | Auth, app shell, i18n, 403/404 (F001, F002) | Complete, manual Google check open | `01b620e` |
| 4 | Countdown and launch gate (F003) | Complete | `ed625fa` |
| 5 | Homepage, awards, community standards (F004) | Complete | `0e5bd13` |
| 6 | Write, edit and send kudos (F005) | Complete | `7a31bbd` |
| 7 | Kudos live board and detail (F006) | Complete | `2f44032` |
| 8 | Hearts, hero badges, secret box (F008) | Complete, carry-overs open | `a9f3c68` |
| 9 | Sunner profiles (F007) | Complete, carry-overs open | `8073e25` |
| 10 | Notification center (F009) | Complete, carry-overs open | `6ea9069` |
| 11 | Admin overview and users (F010) | Complete, carry-overs open | `7e263ad` |
| 12 | Admin kudo moderation (F011) | Complete, carry-overs open | `a0d30a9` |
| 13 | Admin campaign settings (F012) | Complete, carry-overs open | `ef72dbf` |
| 14 | Final integration, checklist E2E, performance pass, docs | Complete | `08415a1` |

Each feature phase was followed by a `docs(plan): phase N complete` commit (the plan file lists the carry-overs).
Phase 14 result: 38 checklist tests over the 8 course categories, Playwright 199/199, Vitest 442, Go unit and
integration green, queries measured at scale (see Performance notes in the architecture page).

## Open items

Nothing below blocks the delivered features; each needs a person, a machine or a decision.

| Item | Why it is open | Next step |
|---|---|---|
| Real Google OAuth check | Google sign-in cannot be automated; E2E uses local test sessions. Also confirm a real token carries `app_metadata.provider = "google"` (gap log C06) | Sign in once with a company account (`/` with one `users` row) and once with a non-company one (`domain_not_allowed`); see `e2e/README.md` |
| Real `start_at` and `ceremony_at` | The seed values are relative to now; the event row must hold the real dates before launch | Set them in the production event row; the launch gate caches a reading for 60 s |
| Design assets and full-resolution exports | Images in `public/images/` are low-resolution crops from `docs/figma-refs` | Replace with exports from the design file |
| Copy sign-offs | Wording is the team's draft until the owners confirm it (plan phase 14 step 4); no "to confirm" marker remains in `src/i18n` | Owners confirm; change the text in the namespace JSON, no code change |
| `go test -race` | Needs cgo (gcc), missing in the reference WSL image; the Phase 14 probe exited 2 | Run it on a machine with gcc, or add it to CI once CI exists |
| Highlight caching | Full heart aggregate takes about 230-350 ms at 63,000 kudos / 315,000 hearts, inside the 5 s deadline | Cache the result or store a heart total only if real volume grows toward that size |
| Hosting target and font licence | Decisions outside the specs (phase 14 next steps) | Decide before release |

Other slow reads at that volume (admin deep pages about 0.5 s, review text search up to about 1.5 s) are listed in
the architecture page; none needs work today.
