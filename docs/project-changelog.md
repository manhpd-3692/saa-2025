# Project Changelog

What each delivered phase changed, newest first. Phase scope and status live in
[`plans/261109-1626-saa-2025-website/plan.md`](../plans/261109-1626-saa-2025-website/plan.md);
current structure in [`system-architecture.md`](system-architecture.md).

## Phase 14: final integration, checklist E2E and docs (commit `08415a1`, 2026-11-29)

- Added: course checklist E2E, one spec per category under `e2e/checklist/` (Login, Homepage SAA, Hệ thống giải,
  Countdown Prelaunch, Đa ngôn ngữ, Sun* Kudos, Viết Kudos, Like Kudos): 38 tests, each step saves a screenshot to
  `plans/261109-1626-saa-2025-website/evidence/checklist/<category>/` through `e2e/support/checklist-evidence.ts`.
  A 1280 px visual pass of 16 screens is stored in `evidence/checklist/visual-1280/`.
- Changed: `e2e/sunner-profiles.spec.ts` split in two (teammate, anonymity, signed-out and admin views moved to
  `sunner-profiles-teammate.spec.ts`); the shared helpers moved to `e2e/support/profile-fixtures.ts`.
- Final gate (logs in `evidence/checklist/final-gate/`): Playwright 199/199 in 11.1 min, Vitest 442 tests in 39 files,
  Go unit and `-tags integration` suites green. `go test -race` could not run: it needs cgo (gcc), absent in WSL.
- Changed (performance): `GetViewerKudoStats` (board sidebar, `db/queries/kudo_read.sql`) sums hearts per received
  kudo behind an `OFFSET 0` fence instead of aggregating every kudo and heart. EXPLAIN at 63,000 kudos / 315,000
  hearts: a typical viewer (3 kudos) 302 ms to 0.17 ms; the heaviest viewer (3,004 kudos) 257 ms to 67 ms in the
  isolated run, 180 ms to 36 ms in the all-queries run. No new migration: the other reads stayed inside the 5 s
  deadline (see Performance notes in `system-architecture.md`).
- Fixed (layout, R17): `/kudos` keeps its 1152 px column with at least 64 px sides, so a 1280 px window shows it
  whole; the admin Overview and Users tables size columns as a share of the table (`designColumnWidth`) instead of
  fixed pixels, which overflowed sideways in the 1120 px column at 1280 px.
- Fixed (flake): the FAB "Viết KUDOS" window sometimes opened late and took focus after the click. Cause: the
  window was a `next/dynamic` import behind a Suspense fallback whose 300 ms reveal throttle delayed it. Now
  `kudo-compose-host.tsx` fetches the chunk when the page is idle and mounts the window only once loaded (a failed
  load opens nothing; the next click retries). Checked with 30 repeats (`final-gate/pw-fab-repeat30.log`, 30 passed).
- Fixed (test hygiene): Go integration tests delete the hashtags they created when no kudo uses them any more
  (`testkit.DeleteHashtagsAtCleanup`, `deleteOrphanHashtags`), so the write-kudo hashtag list stays as seeded.
- Fixed (security): the seed's Storage client no longer follows redirects, so the service key never reaches a
  redirect target (`newStorageClient`, test `TestStoragePutDoesNotFollowRedirects`).
- Docs: `system-architecture.md` after Phase 14 with Performance notes; new `code-standards.md` and
  `development-roadmap.md`; `backend/README.md`, `e2e/README.md` and the root `README.md` updated.

## Phase 13: admin campaign settings, F012 (commit `ef72dbf`, 2026-11-29)

- Added: `/admin/settings`: campaign table (newest start first, `x{n}` tag with hint), Add / Edit form with a
  date-time picker typed in `Asia/Ho_Chi_Minh`, row menu and delete confirmation.
- Added: Go routes `GET` / `POST /api/v1/admin/campaigns` and `PATCH` / `DELETE /api/v1/admin/campaigns/{id}`
  (`wire_campaign.go`, `internal/campaign`, `db/queries/campaigns.sql`), ADMIN class; Go validates every field
  and answers 422 `validation_failed` with the refused fields.
- Added: typed times `YYYY-MM-DDTHH:mm` read as Vietnam time and stored as instants; multiplier 2..10, create
  defaults to 2; a body that is not one JSON object, or over 4 KiB, is 400 `invalid_request`.
- Added: overlapping campaigns are allowed (F008 applies the highest multiplier); editing keeps the weight of
  hearts already given; deleting sets `hearts.campaign_id` to null and keeps the weight.
- Changed: `date-range-calendar.tsx` shared with the new picker; `locale-config.ts` loads the `campaigns` dictionary.
- Added: Playwright spec `e2e/admin-campaign-settings.spec.ts` (fixtures in `e2e/support/campaign-fixtures.ts`,
  crash-safe snapshot for the empty-list test); Vitest and Go unit and integration tests (Go fixtures dated 2005).
- Docs: F012 section in `system-architecture.md` (planned list now only phase 14); campaign routes in
  `backend/README.md`; spec row in `e2e/README.md`.

## Phase 12: admin kudo moderation and author spam alert, F011 (commit `a0d30a9`, 2026-11-29)

- Added: `/admin/review` Review content: every kudo newest first, 20 a page, Sender / Receiver / Status / date
  range filters and search kept in the address, match highlight, Spam / Public row action with confirmation.
- Added: Go routes `GET /api/v1/admin/kudos` and `GET /api/v1/admin/kudos/people?role=&q`
  (`wire_moderation_review.go`, `internal/moderation`, `db/queries/moderation.sql`), ADMIN class; the handlers
  re-check the admin caller and answer 403 outside that chain.
- Added: the anonymous sender is shown to the admin with a marker through `kudo.SenderShownTo`, shared with
  `maskSender`.
- Added: stale decisions: the row action sends `expectedVersion`; a 409 `stale_decision` refreshes the row from
  `current` and says another admin changed it.
- Added: search drops NUL bytes and invalid UTF-8 instead of failing; an invalid filter value is ignored.
- Added: Spam badge on the kudo detail for the author and admins, and an author alert dialog linking to Community
  Standards, shown on every open while the kudo is Spam.
- Changed: `admin.ParseOptionalDateRange` (optional date filter); `kudo.VisibleText` exported for the table
  excerpt; the admin pager, select and date range picker now serve both admin pages.
- Changed: `demo_notifications.sql` adds three kudos of moderation history (two Spam, one restored to Public at
  version 2) with their spam warnings.
- Added: Playwright spec `e2e/admin-kudo-moderation.spec.ts` (fixtures in `e2e/support/moderation-fixtures.ts`);
  Vitest and Go unit and integration tests (Go fixtures dated March 2004).
- Docs: F011 section in `system-architecture.md`; moderation routes in `backend/README.md`.

## Phase 11: admin Overview and user directory, F010 (commit `7e263ad`, 2026-11-28)

- Added: `/admin` Overview by unit (All first) with a date range picker (quick ranges, default last 30 days) and
  CSV export; `/admin/users` directory, 20 per page by name, Unit / Level / Role filters kept in the address,
  search with suggestions, pager, row menu (View profile) and CSV export of every match.
- Added: Go routes `GET /api/v1/admin/overview`, `/admin/overview/export`, `/admin/users`, `/admin/users/export`
  (`wire_admin_reports.go`, `internal/admin`, `db/queries/admin_reports.sql`), all ADMIN class.
- Added: streaming CSV: first page read before any byte is written, a late failure aborts the connection, 20 s
  export deadline, formula guard on text cells, UTF-8 BOM. The browser saves a file only when the whole body
  arrived.
- Added: report days in `Asia/Ho_Chi_Minh`; a missing or invalid range falls back to the default range.
- Added: admin call failures follow Go: 401 to Login with the way back, 403 to the Forbidden page, else error
  with Retry (`admin-call-failure.ts`, `load-admin-report.ts`).
- Added: migration `20261128080000_admin_user_directory_order_index` (`users_name_id_idx`): first table page
  859 ms to 1.8 ms, one 500-row export page 377 ms to 28 ms on 20,000 Sunners.
- Changed: admin copy and nav are Vietnamese by default (`dictionaries/vi/admin.json`, `vi/shell.json`), with an
  English dictionary.
- Added: Playwright spec `e2e/admin-overview-and-users.spec.ts` (fixtures in `e2e/support/admin-report-fixtures.ts`);
  `login-and-admin-gate.spec.ts` now asserts the Vietnamese admin nav; Vitest and Go unit and integration tests.
- Docs: F010 section in `system-architecture.md`; admin routes in `backend/README.md`.

## Phase 10: notification center, F009 (commit `6ea9069`, 2026-11-28)

- Added: header bell with an unread dot, dropdown panel and full history with paging, detail window for the
  seven kinds in vi/en, mark one read and read all. The count refreshes every 60 s while visible and on
  focus / tab shown at most once per 5 s; a failed read keeps the last count.
- Added: Go routes `GET /api/v1/me/notifications`, `GET /api/v1/me/notifications/unread-count`,
  `POST /api/v1/me/notifications/{id}/read`, `POST /api/v1/me/notifications/read-all`
  (`wire_notification.go`, `internal/notification`); none creates or deletes a notice. An unknown, foreign or
  malformed id is the same 404 `notification_not_found`.
- Added: read-time re-mask: a non-admin never gets sender fields for a notice whose kudo is anonymous now.
- Changed: `SessionUser` carries `id` (`/me` must return it); bell state is keyed by it per Sunner.
- Changed: the admin layout hosts the Secret Box window (`ShellActionsProvider`, `GamificationShellHost`), so
  a Secret Box notice works in the admin bell.
- Changed: `notification-bell-slot.tsx` is now a Server Component rendering the F009 bell.
- Changed: seed applies `demo_notifications.sql` after `demo_activity.sql` in the same transaction: all seven
  kinds, a spam kudo of `sunner01` (`d2000000-0000-4000-8000-000000000001`), his icon set completed
  (`icons_completed_at`), and unused hashtags removed on every reseed.
- Added: Playwright spec `e2e/notification-center.spec.ts` (fixtures in `e2e/support/notification-fixtures.ts`);
  Vitest for message building, time format and refresh policy; Go unit and integration tests.
- Docs: F009 section in `system-architecture.md`; notification routes in `backend/README.md`.

## Phase 9: own and other Sunner profiles, F007 (commit `8073e25`, 2026-11-28)

- Added: `/profile` (own, from the avatar menu) and `/profile/[userId]` (teammate, from a card avatar): header
  with unit and collected icons, kudos / hearts counts, box figures and "Mở Secret Box" for the owner only,
  received / sent dropdown kept in `?filter=`, "Xem thêm" paging, send-kudo button preselecting the teammate.
  The own id on the teammate address redirects to `/profile`; unknown or malformed ids show Not found.
- Added: Go routes `GET /api/v1/users/{id}/profile` and `GET /api/v1/users/{id}/kudos?filter=&cursor=`
  (`wire_profile.go`, `internal/profile`); `kudo.ReadService.CardsFromRows` so the lists reuse the board's
  card assembly and sender masking; filter-tagged cursor (400 `invalid_cursor` for the other filter).
- Added: anonymous sends stay out of a teammate's sent list and count unless the viewer is the owner or an
  admin; spam is never listed or counted.
- Changed: header nav keeps Sun* Kudos selected on `/profile/<id>` (`NavItem.alsoUnder`); the own profile
  selects nothing.
- Added: Playwright spec `e2e/sunner-profiles.spec.ts`; Vitest for the list state and nav rule; Go integration
  tests for the endpoints.
- Docs: F007 section in `system-architecture.md`; profile route table in `backend/README.md`.

## Phase 8: hearts, hero badges, rules panel and secret box, F008 (commit `a9f3c68`, 2026-11-28)

- Added: heart toggle on every KudoCard with an optimistic weighted total, one shared state per kudo across
  Highlight, feed and detail, and a revert on failure; x2 campaign badge with a hover (name and window).
- Added: hero tier badges (New, Rising, Super, Legend) with hover, from `heroTier` inside each card.
- Added: rules panel ("Thể lệ") from the FAB; secret box window (box, revealed icon, n/6, congratulation box).
- Added: Go routes `GET /api/v1/campaigns/active` and `GET /api/v1/me/secret-boxes`
  (`wire_gamification_reads.go`); latest gift recipients now come from the gamification queries.
- Changed: secret box open is idempotent by `Idempotency-Key` (replay returns the stored answer); the
  completing open stores its `icons_completed` notice in the open's transaction (`notification.StoreInTx`,
  savepoint), so it is written exactly once.
- Changed: handlers log failures through `httpx.LogRequestFailure`: a caller-cancelled request is INFO, a
  server deadline or any other failure stays ERROR.
- Changed: seed adds 8 demo Sunners (24 users, 60 kudos) so every hero tier shows, a running x2 heart
  campaign (now - 1 day to now + 13 days) with campaign-weighted hearts, and opened boxes for the e2e user.
  The Go integration suite clears active campaigns, so reseed afterwards.
- Added: Playwright specs `e2e/like-kudos-and-secret-box.spec.ts` and `e2e/secret-box-open-and-retry.spec.ts`;
  Vitest for the heart store, toggle and open hook; Go tests for reads, cancellation logging and the notice.
- Docs: F008 section in `system-architecture.md`; gamification route table in `backend/README.md`.

## Phase 7: Kudos Live board and View Kudo, F006 (commit `2f44032`, 2026-11-28)

- Added: `/kudos` board: key visual, Highlight carousel (top 5 by weighted hearts, Hashtag and Phòng ban
  filters), Spotlight word cloud with search and ticker, All Kudos infinite feed and sidebar (own stats,
  latest gift recipients). Each section loads, empties, fails and retries on its own.
- Added: View Kudo as an overlay over the board (intercepted `@modal/(.)[id]` route) and as a direct page
  `/kudos/[id]`, with Copy Link; avatar hover card with "Gửi KUDO" preselecting the recipient.
- Added: Go routes `GET /api/v1/kudos`, `/kudos/highlight`, `/kudos/filter-options`, `/kudos/spotlight`,
  `/kudos/sidebar` and `GET /api/v1/users/{id}/hover-card`; opaque keyset cursor (400 `invalid_cursor`).
- Added: migration `20261128070000_kudo_board_read_indexes` (two partial indexes); 11 migrations in total.
- Changed: a missing, non-uuid or hidden kudo shows the root 404 in the minimal chrome inside the shell;
  `MinimalChrome` takes `bodyAs`, and the shell hides its own chrome under a `data-minimal-page`.
- Changed: `next.config.ts` allows the signed `kudo-images` Storage path for `next/image`.
- Changed: seed stores 16 demo kudo images through the local Storage API, so it needs `SUPABASE_URL` and
  `SUPABASE_SERVICE_KEY` and refuses a non-loopback Storage host; demo data is 16 users and 30 kudos.
- Added: dictionary namespace `kudos-board` (vi and en); Playwright specs `e2e/kudos-board.spec.ts` and
  `e2e/kudos-board-images-and-actions.spec.ts`; Vitest and Go tests for cursor, card builder and reads.
- Docs: Kudos Live board section in `system-architecture.md`; route table in `backend/README.md`.

## Phase 6: write, edit and send kudos, F005 (commit `7a31bbd`, 2026-11-28)

- Added: compose/edit modal (Tiptap) opened from the FAB: recipient combobox, mention suggestions, hashtag
  picker, link box, image grid, anonymous toggle, edit prefill. Dictionary namespace `kudo-compose`.
- Added: Go routes `GET /api/v1/users/search`, `GET /api/v1/hashtags`, `GET /api/v1/kudos/{id}/edit`,
  `PATCH /api/v1/kudos/{id}` (edit; going anonymous redacts notifications, none sent on edit) and
  `DELETE /api/v1/uploads/{uploadId}`.
- Added: upload state `pending_delete` with mark-then-delete cleanup; migration
  `20261128060000_kudo_uploads_unsaved_pending_delete`.
- Added: `cmd/purge-uploads` (manual only, `-dry-run`) for pending uploads older than 24 h and leftover
  `pending_delete` rows.
- Added: visible-text length vectors shared by Go and Vitest; Playwright spec `e2e/write-kudo.spec.ts`.
- Docs: `backend/README.md` lists the compose endpoints and states what `SUPABASE_SERVICE_KEY` is used for
  (Storage and the C08 `email_verified` check).

## Phase 5: Homepage, Awards, Community Standards, F004 (commit `0e5bd13`, 2026-11-28)

- Added: Homepage `/`. Hero, about text, six award cards and the Kudos block render at once; the event
  panel (ceremony countdown and event info) streams from a per-request Go read inside `Suspense`. With no
  event row, an error or no answer in 5 s it shows a fallback with a Retry button (`router.refresh()`).
- Added: `CeremonyCountdown`. Counts to `ceremonyAt` on server time with the shared `useCountdown`; never
  redirects, stops at `00`, resyncs `serverNow` on refocus.
- Added: `/awards` (six cards, sticky menu with hash anchors and scroll-spy, Kudos block) and
  `/community-standards` (ten rules and the security standards). Both signed-in only, static typed content
  (`award-catalog.ts`, `community-rules-content.ts`) cached per locale with `use cache`.
- Added: English falls back to Vietnamese where the design gave no English copy (`LocalizedText`,
  `pickLocalized`, `loadTranslator`). New dictionary namespaces `home`, `awards`, `standards`.
- Added: awards menu keeps the fragment in the address (Back returns), moves focus to the card, and scrolls
  instantly under `prefers-reduced-motion`.
- Added: `KeyVisualBackdrop` for the three pages.
- Added: Playwright specs `e2e/homepage-and-awards.spec.ts` and `e2e/awards-and-community-standards.spec.ts`;
  Vitest for event date format, ceremony countdown, award catalog and `pickActiveAward`.
- Docs: Phase 5 architecture in `system-architecture-homepage-awards.md`.

## Phase 4: countdown launch gate, F003 (commit `ed625fa`, 2026-11-28)

- Added: launch gate in `src/proxy.ts`, run in parallel with the session refresh and before the sign-in
  redirect. Before `start_at`, non-exempt pages get a 307 to `/countdown`; `/countdown`, `/login`,
  `/auth/callback` and `/_next` are exempt. Fails open on a Go error, no event row, or no answer in 1.5 s.
- Added: gate cache (60 s, successes only, one shared in-flight read); `/countdown` re-reads Go while the
  cached reading says upcoming, so the hand-over cannot loop.
- Added: `/countdown` page (bare route, fresh Go read, redirect to `/` once started, "Coming soon" when
  the event cannot be read) and dictionary namespace `countdown` (vi and en).
- Added: countdown on server time plus `performance.now()` (device clock ignored); hand-over to `/` at
  0 ms; resync on refocus. `CountdownDisplay` and `useCountdown` are shared for the Phase 5 ceremony.
- Added: events client `src/lib/events/events-api.ts` for `GET /api/v1/events/current`.
- Added: Playwright spec `e2e/countdown-prelaunch.spec.ts`; Vitest for the clock and the time split.
- Local use: `SEED_SCENARIO=prelaunch` shows the countdown, `live` restores the site; the gate may take
  up to 60 s to notice the change.

## Phase 3: app shell, Login, VN/EN switch, 403/404 (commit `01b620e`, 2026-11-27)

- Added: route-group chrome. `(shell)` full chrome (header nav, avatar menu with Admin item for admins,
  language switch, bell slot, footer, floating action button), `(minimal)` chrome for Login and error
  pages, admin layout with role gate and `AdminChrome`.
- Added: Login page with error reasons and an internal-only return path; localized 403 and 404 pages.
- Added: session summary from Go `/me` (`no-store`, 5 s) deciding the chrome; `MeRefresher` re-reads it
  on window focus.
- Added: language switch writing cookie `saa_locale`, then `router.refresh()`; dictionaries
  `shell`, `auth`, `errors` (vi and en).
- Changed: sign-out expires the `sb-*` session cookies itself when Supabase Auth is unreachable
  (waits at most 5 s). Browser calls to Go now time out after 5 s.
- Added: keyboard model for header menus (`use-dismissable-popover.ts`).
- Added: Playwright specs for shell, locale, Login, admin gate and menu keyboard. Playwright now runs
  one worker because the Windows to WSL relay drops requests under parallel load.
- Changed: ESLint ignores `logs/**`; dev server allows origin `[::1]`. Pages under `src/app/admin`
  must export `instant = false`.
- Design assets: low-resolution crops from `docs/figma-refs` in `public/images/`.

## Phase 2: end-to-end risk path (commit `bb599fd`, 2026-11-27)

- Go API: provision and `/me`, current event, signed kudo image uploads (magic-byte check, per-owner
  quota), kudo create and masked detail read, notification core, idempotent hearts and secret-box open,
  versioned spam/public moderation decisions.
- Frontend: minimal login, OAuth callback with safe `next`, `proxy.ts` session refresh, profile
  recovery helper.
- Tests: unit and integration per Go package, row-lock concurrency tests, Playwright CORS transport
  smoke, local-only test session script.

## Phase 1: foundation (commit `1ecb8cb`, 2026-11-27)

- Next.js frontend bootstrap with route-group layouts and i18n plumbing.
- Go API skeleton with JWKS auth, sqlc, Supabase migrations and seed scenarios.
- Figma reference images under `docs/figma-refs`.
