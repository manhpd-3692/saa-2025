# System Architecture

State after Phase 14 (final integration): all twelve release-one features (F001-F012) are in code, from the Phase 3 shell
and Phase 4 launch gate to the Phase 13 admin campaign settings; Phase 14 added the checklist E2E, a performance pass
and the docs. Everything below describes code that exists. Backend detail lives in [`backend/README.md`](../backend/README.md),
conventions in [`code-standards.md`](code-standards.md), phase status in [`development-roadmap.md`](development-roadmap.md).

## Components

```
Browser ──> Next.js (src/)  ──Bearer──> Go API (backend/, /api/v1) ──saa_api──> Postgres (supabase/)
   │                                          │
   └── Supabase Auth (Google OAuth) <── JWKS ─┘
```

- **Next.js 16** is frontend only. It never connects to the database.
- **Go API** owns every business read/write and all authorization.
- **Supabase** provides Google OAuth, Postgres and private Storage (`kudo-images` bucket).

## Request flow

1. The user signs in with Google through Supabase Auth on `/login`. `/auth/callback`
   (`src/app/auth/callback/route.ts`) exchanges the code and provisions the profile in Go; `src/proxy.ts`
   refreshes the session cookies, applies the launch gate (below) and sends anonymous visitors of protected paths to Login.
2. Server code calls `goApiServer(path)` (`src/lib/api/go-api-server.ts`): reads the access token from
   the Supabase cookie session, sends `Authorization: Bearer <token>` to `API_BASE_URL`, 5 s timeout,
   `cache: "no-store"`.
3. Client code calls `goApiBrowser(path)` (`go-api-browser.ts`): same, against `NEXT_PUBLIC_API_BASE_URL`,
   with the same 5 s timeout (`BROWSER_API_TIMEOUT_MS`; a slower call rejects with code `timeout`).
4. Both go through `requestGoApi` (`go-api-request.ts`): paths must start with a single `/`; any non-2xx,
   timeout, network failure or non-JSON body rejects with `ApiError` (`api-error.ts`). The Go error
   body is `{ "error": { "code", "message" } }`.
5. The frontend forwards the token but never trusts it. The Go API verifies it.

## Go API route classes

CORS (exact origins from `FRONTEND_ORIGINS`, no credentials) wraps `Recover` and the mux. Each route is
in exactly one class (`internal/httpx`, helpers `d.Routes.*`):

| Class | Chain | Failures |
|---|---|---|
| PUBLIC | none | none |
| IDENTITY | bearer, JWT, verified Google `@sun-asterisk.com` | 401 `unauthorized`, 403 `domain_not_allowed` |
| PROFILE | IDENTITY + `users` row | 403 `profile_not_provisioned` |
| ADMIN | PROFILE + `RequireAdmin` | 403 `forbidden` |

A new route defaults to PROFILE. The role comes only from `users.role`, never from claims, body,
headers or query. Routes register per capability in `cmd/api/wire_<capability>.go`; a Go test fails if
an `/api/v1/*` route answers anything other than 401 without a token (except listed public routes).

## JWT / JWKS rules

- Keys: Supabase publishes ES256 keys at `/auth/v1/.well-known/jwks.json`
  (`SUPABASE_JWKS_URL`, derived from `SUPABASE_URL` when unset). ES256 and RS256 tokens accepted;
  tokens without a `kid` are rejected. Checks: issuer, audience, `exp`/`nbf`.
- `SUPABASE_URL` and `SUPABASE_JWKS_URL` must be `https` unless the host is loopback.
- Eligibility uses only server-controlled claims: `email` domain, `app_metadata.provider == google`,
  `providers` only Google. `user_metadata.email_verified` is client-writable and ignored.

## Database

- Schema in `supabase/migrations` (also the sqlc schema source); `supabase/seed.sql` seeds `units`.
  Demo data comes from `go run ./cmd/seed` (local only; refuses non-loopback database and Storage hosts; also uploads the demo kudo images).
- The Go API connects as role `saa_api` (`DATABASE_URL`): created NOLOGIN by migration, given a login
  locally by `backend/scripts/dev-db-role.sql`. It has `BYPASSRLS` and DML on business tables.
- RLS is enabled on business tables with no policies (deny-all); `anon`, `authenticated` and
  `service_role` hold no grants. A new table needs RLS, the revoke and the `saa_api` grant in its
  migration.
- Per-request DB deadline 5 s (exports 20 s). Server timeouts: header 5 s, read 15 s, write 30 s.

Migrations (`supabase/migrations`, in order):

| File suffix | Content |
|---|---|
| `roles_and_base_grants` | roles, base grants |
| `users_units` | users, units |
| `events` | events |
| `kudos_uploads_images_hashtags` | kudos, uploads, images, hashtags |
| `campaigns` | campaigns |
| `hearts_secret_boxes_heart_state` | hearts, secret boxes, heart state |
| `notifications` | notifications |
| `kudos_moderation_columns` | kudo moderation columns |
| `rls_deny_all_and_grants` | RLS deny-all and grants |
| `kudo_uploads_unsaved_pending_delete` | an unsaved upload may become `pending_delete` |
| `kudo_board_read_indexes` | partial indexes `kudos_public_receiver_idx` (public kudos per receiver) and `secret_boxes_opened_user_idx` (latest opened box per user) |
| `admin_user_directory_order_index` | index `users_name_id_idx` on `users (name, id)`: admin directory order and export keyset (F010) |

## Frontend structure

| Path | Role |
|---|---|
| `src/app/layout.tsx` | Root layout: `<html lang>`, Montserrat font, `LocaleProvider`. No chrome, no per-user data. |
| `src/app/(shell)/layout.tsx` | Full chrome: `SiteHeader`, `SiteFooter`, `FloatingActionButton`, `MeRefresher`, `ShellActionsProvider` |
| `src/app/(minimal)/layout.tsx` | `MinimalChrome` (language switch and copyright, no Go call) for Login |
| `src/app/admin/layout.tsx` | Role gate plus `AdminChrome`; nav items in `src/features/admin/admin-nav-items.ts` |
| `src/app/admin/page.tsx`, `src/app/admin/users/page.tsx`, `src/features/admin/` | Overview and User directory pages and their code ([details](#admin-overview-and-user-directory-f010)) |
| `src/app/admin/review/page.tsx`, `src/features/moderation/` | Review content page, Spam/Public row action, spam badge and author alert ([details](#admin-kudo-moderation-and-spam-alert-f011)) |
| `src/app/not-found.tsx` | Localized 404 in the minimal chrome (`src/components/errors/`) |
| `src/app/(shell)/kudos/`, `src/features/kudos-board/` | Live board, View Kudo overlay and page, KudoCard UI ([Kudos Live board](#kudos-live-board-f006)) |
| `src/components/shell/` | Header, avatar and language menus, nav links, FAB, footer, bell slot |
| `src/app/countdown/page.tsx` | Prelaunch countdown: bare route (no header or footer), reads Go fresh per request |
| `src/features/countdown/` | Shared countdown: clock store, `useCountdown`, `CountdownDisplay`; launch wrapper `LaunchCountdown` |
| `src/app/(shell)/page.tsx`, `awards/`, `community-standards/` | Homepage, Awards, Community Standards ([details](system-architecture-homepage-awards.md)) |
| `src/features/home/`, `awards/`, `community-standards/` | Feature code for those pages: ceremony countdown, award catalog and menu, community rules |
| `src/components/key-visual-backdrop.tsx` | Decorative key-visual artwork behind the top of those three pages |
| `src/lib/events/` | Events client and launch gate (below) |
| `src/features/auth/` | Login button and messages, sign-out, profile recovery, route decisions |
| `src/lib/auth/` | Session summary (`session-summary.ts`, server read in `get-session-summary.ts`) |
| `src/lib/supabase/` | Browser and server Supabase clients (publishable key only; server client is read-only for cookies) |
| `src/lib/api/` | Go API clients (above) |
| `src/i18n/` | Locale resolution and dictionaries |
| `public/images/` | Low-resolution crops from `docs/figma-refs` (brand, login, errors) |

Tests: Vitest (`npm test`); browser tests in `e2e/` ([`e2e/README.md`](../e2e/README.md)).

## Session summary and chrome

`getSessionSummary()` (server) calls Go `GET /api/v1/me` with the cookie session token, `no-store`,
5 s; no session cookie means no call. Outcome (`resolveSessionSummary`):

| Go answer | Summary | Chrome |
|---|---|---|
| 200 | `signed-in` (name, avatar, role) | avatar menu and bell; Admin item when `role` is `admin` |
| 401, or no cookie | `signed-out` | links and language only |
| 403 `profile_not_provisioned` | provision once, retry once; on failure `profile-missing` | `ProfileRecoveryRedirect` only: signs out, opens Login |
| timeout, network, 5xx, bad body | `unavailable` | links and language only; the admin layout shows a service-unavailable notice |

- `MeRefresher` re-reads `/me` from the browser when the window regains focus, so a role change shows
  without a reload. A new server render replaces its state.
- The admin layout is a cosmetic gate: admin shows `AdminChrome`; any other answer shows the Forbidden
  page in the minimal chrome. Go `RequireAdmin` still guards every `/api/v1/admin/*` call.
- `endBrowserSession()` (`sign-out-action.ts`): Supabase `signOut({ scope: "local" })`, waits at most
  5 s; if Auth fails or is silent, it expires the `sb-*-auth-token` cookies itself
  (`session-cookie-names.ts`). Then a full load of `/login`.
- Menus use `use-dismissable-popover.ts`: outside press, Escape (focus back to the trigger) or focus
  leaving closes the panel; with `menu: true` it adds focus on open, ArrowUp/ArrowDown (wrapping),
  Home and End.
- `shell-actions-context.tsx` lets later features register FAB openers (`rules`, `compose`) and lock the
  language switch while a form is open.

## Locale resolution

Supported: `vi`, `en` (`src/i18n/locale-config.ts`). Order, in `resolveLocale`:

1. Cookie `saa_locale` if it is a supported value (written by the browser in `LocaleSwitcher`, which
   then calls `router.refresh()`; max-age 1 year).
2. `Accept-Language`: first supported language by q-weight, region ignored (`en-US` to `en`), `q=0`
   excluded.
3. `vi` (master language and last fallback).

`getRequestLocale()` reads cookies and headers; dictionaries load per namespace from
`src/i18n/dictionaries/{locale}/{namespace}.json` (namespaces `common`, `shell`, `auth`, `errors`, `countdown`, `home`, `awards`, `standards`, `kudo-compose`, `kudos-board`, `gamification`, `profile`, `notifications`, `admin`, `moderation`; the root layout sends `common` and `shell` to the client). A key missing in `en` shows the `vi` text; typed content (award catalog, community rules) uses `pickLocalized` with the same fallback (see [Homepage, Awards and Community Standards](system-architecture-homepage-awards.md)).

## Rendering decision: `instant = false`

The root layout needs the request locale for `<html lang>`, which is runtime data. It therefore
exports `instant = false` so the whole app may block instead of prerendering a static shell: all
routes are dynamic. The `(shell)`, admin and Login layouts and pages repeat it because they block on
Go `/me`. **Every page under `src/app/admin` needs `export const instant = false`** (see
`src/app/admin/page.tsx`), or instant-navigation validation fails. Streaming is added per route with
`<Suspense>` / `loading.tsx` where it helps.

Dev only: `next.config.ts` sets `allowedDevOrigins: ["[::1]"]` so the IPv6 loopback origin reaches HMR.

## Launch gate (F003)

Before the event start (`events.start_at`), every page except the exempt ones goes to `/countdown`. It is
a convenience, not access control. Go is the only reader of the event: public route
`GET /api/v1/events/current` (`backend/internal/events/events_handler.go`: 200 event, 404 no row,
500 on error or deadline, never cached). Client: `src/lib/events/events-api.ts`.

**In `src/proxy.ts`.** `refreshProxySession` and `launchGateRedirect(pathname)` run in parallel
(`Promise.all`). The gate answer wins: it is checked before the sign-in rule, and the redirect keeps the
refreshed session cookies (`redirectWithSession`).

| Rule | Behaviour (`launch-gate.ts`) |
|---|---|
| Upcoming, non-exempt path | 307 to `/countdown` |
| Exempt paths | `/countdown`, `/login`, `/auth/callback`, `/_next` (exact, or as prefix followed by `/`) pass |
| Static files | Never reach the proxy: its `matcher` excludes them by extension |
| Fail open | No event row, Go error, invalid body, or no answer within 1.5 s: the request passes and the failure is logged |

**Cache (`launch-gate-cache.ts`).** Per process, 60 s (`LAUNCH_GATE_CACHE_TTL_MS`).
- Keeps only successful reads (`startAt`, `serverNow`); a failure is never stored, so the next request retries.
- One lookup in flight at a time; concurrent requests share it.
- "Now" is the cached server time plus the process time elapsed since the request was sent, so the Next.js clock never decides alone.
- With several instances, each may lag a start-time change by up to 60 s.
- On `/countdown` the gate calls `recheckIfUpcoming()`: while the cached reading says upcoming it reads Go again. The page redirects to `/` once started; a stale "upcoming" would send the visitor straight back.

**`/countdown` page.** `instant = false` and `connection()`: a fresh Go read per request (5 s budget),
before any markup. `active` redirects to `/` (307); `upcoming` shows the title and `LaunchCountdown`; no
row, error or timeout shows "Coming soon" without digits. Language: saved choice, else `vi`.

**Browser clock (`countdown-clock.ts`, `use-countdown.ts`).** The server's `serverNow` is taken as "now"
at the first client read and advanced by `performance.now()`, never `Date.now()`, so a wrong or stepped
device clock changes nothing. It ticks every 1000 ms; the last tick is scheduled for the exact zero
moment. Server render and hydration use the server's own remaining time.

**Hand-over and resync (`launch-countdown.tsx`).** At 0 ms remaining (not when the digits first read
zero) it calls `router.replace("/")` once, without a full reload. When the window gains focus or the tab
becomes visible it calls the events route from the browser (5 s): `active` hands over at once; `upcoming`
replaces the start time and server time; a failure keeps counting on the existing offset.

**Reuse.** `CountdownDisplay` (pure: days, hours, minutes boxes plus a polite live region) and
`useCountdown(targetIso, serverNowIso)` (returns `remainingMs` and the parts; never navigates) know nothing
about redirects or event status. The Homepage `CeremonyCountdown` reuses them (it stops at 00, never
redirects). Only `LaunchCountdown` navigates.

## Homepage, Awards, Community Standards (F004)

The Homepage streams its Go event read (countdown and event info) inside `<Suspense>` with a fallback and
retry; `/awards` and `/community-standards` are static typed content cached per locale with `use cache`;
the awards menu uses hash anchors and a scroll-spy. See
[`system-architecture-homepage-awards.md`](system-architecture-homepage-awards.md).

Tests: `e2e/countdown-prelaunch.spec.ts` with `e2e/support/launch-gate-fixtures.ts` switches the event
row between seed scenarios and restores `live`; the 60 s cache makes step order matter.

## Kudo compose (F005)

The FAB `compose` opener (`shell-actions-context.tsx`) opens a modal host (`src/features/kudo-compose/`,
Tiptap editor) for writing and editing kudos. Go routes: `GET /api/v1/users/search`, `GET /api/v1/hashtags`,
`GET /api/v1/kudos/{id}/edit`, `PATCH /api/v1/kudos/{id}`, `DELETE /api/v1/uploads/{uploadId}`.
Removed or abandoned images use mark-then-delete (`pending_delete`) and the manual `cmd/purge-uploads`;
details and error codes in [`backend/README.md`](../backend/README.md). The visible-text length rule is
shared by Go and Vitest through `backend/internal/kudo/testdata/visible_text_vectors.json`. Tests:
`e2e/write-kudo.spec.ts`. Dictionary namespace `kudo-compose` (vi and en).

The window code (Tiptap and the form) stays out of the page bundle: `kudo-compose-host.tsx` fetches the chunk when the
page is idle (`requestIdleCallback`) and mounts the window only once it is loaded, so a click opens it at once. It does
not use `next/dynamic` and has no Suspense fallback (the fallback's 300 ms reveal throttle made the window open and take
focus late, the Phase 14 FAB flake). A failed chunk load opens nothing; the next click loads it again.

## Kudos Live board (F006)

`/kudos` (`src/app/(shell)/kudos/page.tsx`) reads five sections in parallel on the server for the first
paint (`loadBoardSections`), then each section refetches on its own in the browser (filters, scroll,
refocus, Retry) with its own loading, empty and error state. Dictionary namespace `kudos-board`.

**Read endpoints** (all PROFILE, registered in `cmd/api/wire_kudo_board.go`; the literal
`/kudos/<name>` patterns win over `/kudos/{id}`). Fields and errors: [`backend/README.md`](../backend/README.md).

| Route | Feeds |
|---|---|
| `GET /api/v1/kudos` | All Kudos feed, keyset paged |
| `GET /api/v1/kudos/highlight` | Highlight top 5, optional hashtag and unit filter |
| `GET /api/v1/kudos/filter-options` | Hashtag and department choices |
| `GET /api/v1/kudos/spotlight` | Public kudo total, receivers by count, latest receivers |
| `GET /api/v1/kudos/sidebar` | Viewer's own stats, latest gift recipients |
| `GET /api/v1/users/{id}/hover-card` | Avatar hover card |

**KudoCard read path** (`kudo_read_service.go`, `kudo_card_builder.go`). Detail, feed and Highlight
queries select one row shape (`cardRow`); `buildCards` then reads hashtags, images and hero tiers for the
whole page in three queries, signs the image keys in one batch (URL TTL 1 h) and passes every card through
`maskSender`. A missing kudo and one the viewer may not see give the same 404 `kudo_not_found`.

**Keyset cursor** (`keyset_cursor.go`). `nextCursor` is base64url of `created_at|id` of the last row. The
service reads `limit + 1` rows to know whether another page exists (default 10, max 50). A cursor the API
did not issue answers 400 `invalid_cursor`. Highlight is not paged (`nextCursor` always null).

**View Kudo, two entries to one card.** `kudos/layout.tsx` renders `children` plus a `@modal` slot. A soft
navigation from the board to `/kudos/[id]` is intercepted by `@modal/(.)[id]/page.tsx`: the card shows as an
overlay over the still-mounted board, so closing returns to the same scroll position. A copied link or a
refresh renders `kudos/[id]/page.tsx` as a page. `@modal/default.tsx` and `@modal/page.tsx` render nothing.

**Not-found inside the shell.** `kudos/not-found.tsx` (missing, non-uuid or not-viewable id) draws
`MinimalChrome` itself (`bodyAs="div"`, the shell already provides `<main>`) and marks its root
`data-minimal-page`. `(shell)/layout.tsx` wraps header, footer, compose host and FAB in `FULL_CHROME`, hidden
by CSS (`group-has`) when a `[data-minimal-page]` is inside, so the chrome is drawn once.

**Images.** `next.config.ts` allows only `/storage/v1/object/sign/kudo-images/**` of
`NEXT_PUBLIC_SUPABASE_URL` in `images.remotePatterns`; components render them `unoptimized` (short-lived,
per-viewer URLs).

Tests: `e2e/kudos-board.spec.ts`, `e2e/kudos-board-images-and-actions.spec.ts`; Go integration tests
`kudo_board_reads_integration_test.go`, `kudo_read_integration_test.go`, `api_kudo_board_integration_test.go`.

## Hearts, hero badges, rules panel, secret box (F008)

Code in `src/features/gamification/`, mounted by the shell (`gamification-shell-host.tsx`: rules panel and
secret box window, opened from the FAB through `shell-actions-context.tsx`) and by `kudos/layout.tsx`
(`ActiveCampaignProvider`). Go routes, all PROFILE (fields and errors in [`backend/README.md`](../backend/README.md)):

| Route | Registered in | Feeds |
|---|---|---|
| `PUT` / `DELETE /api/v1/kudos/{id}/heart` | `wire_gamification.go` | Heart toggle (idempotent setters) |
| `POST /api/v1/me/secret-boxes/open` | `wire_gamification.go` | Secret box open |
| `GET /api/v1/campaigns/active` | `wire_gamification_reads.go` | x2 campaign badge (`null` when none) |
| `GET /api/v1/me/secret-boxes` | `wire_gamification_reads.go` | Own box and icon summary |

Hero tiers ride inside every `KudoCard` (`heroTier`); the latest gift recipients ride inside
`GET /api/v1/kudos/sidebar`. Neither has a route of its own.

**Heart client store** (`heart-state-store.ts`, one instance in `use-heart-view.ts`). One kudo can show in
Highlight, the feed and the detail at once, so heart state is shared per kudo id: a heart given on one card
shows on all. Entries belong to one viewer (`identify`; another viewer clears them all). Each entry keeps the
server data it was made from (`base`), so a refreshed card shows the newer server data. One request per kudo
at a time (`begin`/`end`); `revert` never undoes a newer state. The optimistic guess is plus or minus the
active campaign's weight (`optimisticHeart`); the server's weighted total replaces it, and a failure restores
the previous state.

**Campaign badge.** `ActiveCampaignProvider` reads `/campaigns/active` once from the browser and drops the
campaign when its window ends. A failed read only hides the badge: each heart's weight comes from Go's own
lookup inside the heart transaction, so a badge failure never changes what is stored.

**Secret box open.** The browser sends an `Idempotency-Key` UUID per opening intent
(`secret-box-open-intent.ts`); a repeated key replays the stored answer and consumes no second box, and a key
already used by another Sunner is 409. The open that completes the icon set writes its `icons_completed`
notice through `notification.StoreInTx` in the same transaction as `users.icons_completed_at`, under a
savepoint (`secret_box_completion_notice.go`): a notice failure is logged and never undoes the open, and the
post-commit notifier call is then a no-op through the once-ever dedupe key.

**Request-failure logging** (`internal/httpx/request_failure_log.go`). Handlers call
`httpx.LogRequestFailure(r, err, msg, ...)`. `CanceledByCaller` is true only when the request context itself
ended (tab closed, navigation, the browser's 5 s budget) and the error is that cancellation: INFO. The
server's own 5 s database deadline expiring while the caller still waits, and any other failure, stay ERROR.

Tests: `e2e/like-kudos-and-secret-box.spec.ts`, `e2e/secret-box-open-and-retry.spec.ts`; Go integration tests
`gamification_reads_integration_test.go`, `secret_box_completion_notice_integration_test.go`,
`api_gamification_cancellation_integration_test.go`.

## Sunner profiles (F007)

Code in `src/features/profile/`; routes `src/app/(shell)/profile/page.tsx` (`/profile`, own, opened from the
avatar menu) and `profile/[userId]/page.tsx` (`/profile/[userId]`, opened from a card avatar). `profile/layout.tsx`
loads the dictionaries (`profile` plus `kudos-board`, `gamification` for the cards) and `ActiveCampaignProvider`.
`?filter=sent` picks the sent list, anything else the received one. A non-uuid id is not-found at once; the
viewer's own id on `/profile/[userId]` redirects to `/profile` keeping the filter; an id Go does not know is
not-found (`profile/not-found.tsx`). First paint reads the profile and the first list page in parallel
(`loadProfilePage`); a failed list keeps the header and shows its own retry. Fields and errors:
[`backend/README.md`](../backend/README.md).

| Route (PROFILE, `wire_profile.go`) | Feeds |
|---|---|
| `GET /api/v1/users/{id}/profile` | Header, counts, collected icons |
| `GET /api/v1/users/{id}/kudos?filter=received\|sent&cursor=` | One page of the received or sent list |

**Card reuse.** The lists select exactly the `GetKudoForRead` columns and `kudo.ReadService.CardsFromRows`
(`kudo_cards_from_rows.go`) builds the cards, so hashtags, signed images, hero tiers, hearts and `maskSender`
are the board's own code: a profile never masks a card itself. Counts use the same predicates as the lists
(spam never; a teammate's anonymous sends only for the owner or an admin).

**Filter-tagged cursor** (`profile_list_cursor.go`). `nextCursor` is base64url of `<filter>:<kudo cursor>`;
a cursor issued for the other filter, or malformed, answers 400 `invalid_cursor`. Pages are 10, newest first.

**List state** (`profile-kudos-list-state.ts`, pure, Vitest-covered). The filter shown changes only once its
first page has loaded; a "Xem thêm" answer for an older list (generation) is dropped; a server refresh after a
kudo is written or edited or a box opened merges a fresh first page into the shown list.

**Nav highlight.** `NavItem.alsoUnder` (`nav-active-item.ts`): `/profile/` is under Sun* Kudos, so a
teammate's profile selects Kudos; the own profile `/profile` selects nothing.

Tests: `e2e/sunner-profiles.spec.ts`; Vitest `profile-kudos-list-state.test.ts`, `nav-active-item.test.ts`; Go
integration tests `profile_integration_test.go`, `api_profile_integration_test.go`.

## Notification center (F009)

Code in `src/features/notifications/`. `components/shell/notification-bell-slot.tsx` (Server Component, mounted
by the header and the admin chrome) loads the `common` and `notifications` dictionaries and renders
`NotificationBell`. The bell is hidden without a signed-in Sunner and is keyed by `SessionUser.id` (new field,
from `/me` `id`, `session-summary.ts`): when `MeRefresher` swaps the Sunner, count, open panel and loaded list
start over, so a late answer for the previous user is never shown. The panel, detail window and list code load
on first open (`next/dynamic`, no SSR).

| Route (PROFILE, `wire_notification.go`) | Feeds |
|---|---|
| `GET /api/v1/me/notifications?cursor=&limit=` | Panel and full history, keyset by `(created_at, id)`, newest first |
| `GET /api/v1/me/notifications/unread-count` | Bell dot |
| `POST /api/v1/me/notifications/{id}/read` | Opening a notice |
| `POST /api/v1/me/notifications/read-all` | "Đánh dấu đọc tất cả" |

No route creates, edits or deletes a notice: producers call `notification.Service` in process. Fields and
errors: [`backend/README.md`](../backend/README.md).

**Views.** `notification-panel.tsx` has two variants over one list (`use-notification-list.ts`): the dropdown
and the full history ("Xem tất cả", pages on scroll). `notification-center.tsx` owns the list, the detail
window (`notification-detail-dialog.tsx`) and the mark-read calls. Opening a notice never waits for the read
call: the detail (or the Secret Box flow for `secret_box_received`) opens at once; on success the dot clears
and the bell count drops, on failure the dot and count stay and the failure is announced. Text is not stored:
`build-notification-message.ts` builds it from `kind` and `params` in the reader's language (seven kinds;
`generic` shows its `message` as written).

**Refresh policy** (`use-unread-count.ts`, `unread-refresh-policy.ts`). The count is read on mount, every 60 s
(`UNREAD_REFRESH_INTERVAL_MS`) while the page is visible, and when the panel opens. On `focus` and
`visibilitychange` it is read again at most once per 5 s (`RETURN_REFRESH_MIN_GAP_MS`); the 60 s timer is not
throttled. There is no push. A failed read keeps the last count.

**Re-mask on read** (`notification_remask.go`). The list drops the sender fields from `params` of every notice
whose linked kudo is anonymous now, for a non-admin caller, whatever was stored at insert time. This is the
last guard after the insert-time strip and the edit-time redaction. `kudoAvailable` is true when the kudo
exists and is public, the caller's own, or the caller is an admin; a removed kudo leaves `kudoId` null.

**Secret Box host in the admin layout.** `app/admin/layout.tsx` now wraps the admin chrome in
`ShellActionsProvider` and mounts `GamificationShellHost`, so a Secret Box notice in an admin's bell opens
the box window there as it does in the shell.

Tests: `e2e/notification-center.spec.ts`; Vitest `build-notification-message.test.ts`,
`notification-time.test.ts`, `unread-refresh-policy.test.ts`; Go `notification_remask_test.go`,
`notification_read_integration_test.go`, `api_notification_integration_test.go`.

## Admin Overview and user directory (F010)

`/admin` (Overview by unit) and `/admin/users` (directory) read four ADMIN routes
(`backend/cmd/api/wire_admin_reports.go`, package `backend/internal/admin`): PROFILE + `RequireAdmin`, so 401
without a token and 403 for a `user` role before any query runs.

| Route | Answer |
|---|---|
| `GET /api/v1/admin/overview?from&to` | Overview for the range |
| `GET /api/v1/admin/overview/export?from&to` | The same table as CSV `saa-overview-{from}_{to}.csv` |
| `GET /api/v1/admin/users?unit&level&role&q&page&pageSize` | One directory page ordered by name, match count, Unit choices (the search suggest asks a small `pageSize`) |
| `GET /api/v1/admin/users/export?unit&level&role&q` | Every match, not one page, as `saa-users-{YYYY-MM-DD}.csv` |

**Date range and time zone.** A report day is a day in `Asia/Ho_Chi_Minh` (`report_date_range.go`; the browser
uses the same zone in `src/features/admin/report-dates.ts`). Both ends are included; the activity window is
`[start of from, start of the day after to)`. A missing or malformed day, or `from` after `to`, gives the
default range (last 30 days ending today), never an error.

**CSV streaming policy** (`csv_stream_writer.go`, Codex N11):

- The first page is read before the status, headers or BOM are written, so a failure there is a normal 500
  JSON answer with no CSV byte.
- Once streaming started the status cannot change: a later read failure aborts the connection
  (`http.ErrAbortHandler`, no terminating chunk) instead of ending the file as if it were complete.
- UTF-8 BOM, CRLF rows, 500 rows per page, whole export under the 20 s deadline (`dbx.ExportTimeout`). A text
  cell starting with `=`, `+`, `-`, `@`, tab or CR gets a leading apostrophe (formula guard); generated numbers
  are not touched.
- The browser (`export-download.ts`) saves the file only after the whole body arrived; a non-2xx answer, network
  failure, 25 s timeout or cut-off body saves nothing and offers to try again. The file name comes from
  `Content-Disposition`, which Go exposes through CORS.

**Admin call failures** (`admin-call-failure.ts`, `load-admin-report.ts`): the admin layout checks the role once
per mount, so every page call follows Go. 401 goes to `/login?next=<the page>`, 403 turns the page into the
Forbidden page, anything else shows the error state with Retry. This covers server reads, browser reads, the
search suggest and the exports.

**Copy.** Admin text comes from the `admin` dictionary (vi and en, `src/i18n/dictionaries/*/admin.json`); the
admin nav reads Vietnamese by default.

**Directory order.** Migration 12 adds `users_name_id_idx`. On a scaled local database (20,000 Sunners, 60,000
kudos) the first table page went from 859 ms to 1.8 ms and one 500-row export page from 377 ms to 28 ms.

Tests: `e2e/admin-overview-and-users.spec.ts`; Vitest `report-dates.test.ts`, `export-download.test.ts`; Go
`csv_stream_writer_test.go`, `report_request_parsing_test.go`, the integration tests in `internal/admin` and
`cmd/api/api_admin_reports_integration_test.go`.

## Admin kudo moderation and spam alert (F011)

`/admin/review` (`src/app/admin/review/page.tsx`, code in `src/features/moderation/`) lists every kudo, newest
first, 20 a page, with Sender / Receiver / Status / date range / search filters kept in the address. Four
ADMIN routes (PROFILE + `RequireAdmin`); fields and errors in [`backend/README.md`](../backend/README.md):

| Route | Registered in | Feeds |
|---|---|---|
| `GET /api/v1/admin/kudos` | `wire_moderation_review.go` | Review table page, match count, applied filters |
| `GET /api/v1/admin/kudos/people?role=sender\|receiver&q` | `wire_moderation_review.go` | Sender / Receiver filter options |
| `POST /api/v1/admin/kudos/{id}/spam` | `wire_moderation.go` | Row action: mark Spam |
| `POST /api/v1/admin/kudos/{id}/public` | `wire_moderation.go` | Row action: mark Public |

**Admin-only, checked twice.** The route class answers 401 / 403 before any query. Each handler also calls
`adminCaller` (`moderation_list_handler.go`) and answers 403 `forbidden` if it was ever mounted outside the
ADMIN chain, so real senders and decisions never reach another role.

**Real sender for admins.** The review list shows the sender of an anonymous kudo with `isAnonymous` as the
marker. It goes through `kudo.SenderShownTo(isAnonymous, viewer)` (`mask_sender.go`), the same rule `maskSender`
applies to every card: one anonymity rule, two callers.

**`expectedVersion` decision.** A row carries `moderationVersion`; the action posts it back as
`expectedVersion` (body required, integer >= 0, else 400 `invalid_request`). The target status comes from the
route, never from the body. If another admin moved the version first, Go answers 409 `stale_decision` with the
current row in `current`; `runKudoDecision` (`kudo-decision.ts`) replaces the row with it and says another admin
changed it. A 404 reloads the table; 401 / 403 follow the admin call rule. The same target at the current version
is 200 with `changed: false`. A change to Spam notifies the author (`kudo_spam_warning`); a change to Public
notifies nobody.

**Search.** `q` is a case-insensitive "contains" on the title or the visible text of the body, cut to 100
characters. NUL bytes and invalid UTF-8 are dropped before the text reaches Postgres, so bad input is never a
500. An invalid `sender`, `receiver` or `status`, or a bad date pair, is ignored, not an error.

**Spam badge and author alert.** `kudo-detail-overlay.tsx` wraps the card in `SpamKudoFrame`
(`spam-alert-overlay.tsx`). A Spam kudo shows the Spam badge to whoever can open it (its author and admins).
When `isOwn` it also opens `SpamAlertOverlay`, an alert dialog linking to `/community-standards`: focus moves to
the close control and stays inside, Escape or the close control dismisses only the alert, and it shows again on
every open while the kudo is Spam. `kudos/layout.tsx` loads the `moderation` dictionary for both.

Tests: `e2e/admin-kudo-moderation.spec.ts`; Vitest `kudo-decision.test.ts`, `search-match-highlight.test.ts`; Go
`moderation_review_filter_test.go`, `moderation_list_integration_test.go`,
`api_moderation_review_integration_test.go`.

## Admin campaign settings (F012)

`/admin/settings` (`src/app/admin/settings/page.tsx`, code in `src/features/campaigns/`) lists every heart-boost
campaign newest start first (read on the server, then add / edit / delete from the browser against Go). Four
ADMIN routes (PROFILE + `RequireAdmin`), package `backend/internal/campaign`, registered in
`backend/cmd/api/wire_campaign.go`; fields and errors in [`backend/README.md`](../backend/README.md):

| Route | Answer |
|---|---|
| `GET /api/v1/admin/campaigns` | All campaigns, newest start first |
| `POST /api/v1/admin/campaigns` | 201 with the row; the author is the verified caller, never the body |
| `PATCH /api/v1/admin/campaigns/{id}` | 200 with the row; all four values, last write wins |
| `DELETE /api/v1/admin/campaigns/{id}` | 204; 404 `campaign_not_found` when already gone |

**Go is the validation authority.** `campaign_input_validation.go` checks name (1..100 characters after trimming),
both times, end after start, and multiplier (whole 2..10); the page's `campaign-form-rules.ts` only mirrors it
for early feedback, and a 422 from Go marks the same fields. Each handler also calls `adminCaller` and answers
403 if mounted outside the ADMIN chain.

**Time zone.** Admins type `YYYY-MM-DDTHH:mm` as a wall clock time in `Asia/Ho_Chi_Minh`;
`ParseLocalMinute` (`campaign_time_parsing.go`) turns it into an absolute instant (`2025-12-23T10:00` is
`2025-12-23T03:00:00Z`) and the API returns RFC 3339 UTC. The page shows the instants back in the same zone.

**Interaction with F008.** `GetActiveCampaignWithMaxMultiplier` (`db/queries/gamification.sql`) picks campaigns
with `starts_at <= now() < ends_at`: start inclusive, end exclusive. Overlapping windows are stored as typed
(no overlap check); when several are active the highest multiplier wins. A heart stores its own weight, so
editing a campaign never changes hearts already given. Deleting one sets `hearts.campaign_id` to null through
the foreign key and leaves `hearts.weight` unchanged.

Tests: `e2e/admin-campaign-settings.spec.ts` (fixtures in `e2e/support/campaign-fixtures.ts`); Vitest
`campaign-form-rules.test.ts`, `campaign-local-time.test.ts`; Go `campaign_input_validation_test.go`,
`campaign_time_parsing_test.go`, `campaign_integration_test.go`, `cmd/api/api_admin_campaigns_integration_test.go`.

## Performance notes (Phase 14)

EXPLAIN (ANALYZE) of every board, profile, notification and admin read, once on the demo data and once on a scaled set:
20,000 Sunners, 63,000 kudos, 315,000 hearts (An receives 3,000 kudos). Every read stayed inside the 5 s request deadline
(`dbx`); no index migration was added. Raw plans and the scale script:
`plans/261109-1626-saa-2025-website/evidence/p14-performance/`.

| Read (sqlc query) | Demo | Scaled | Note |
|---|---|---|---|
| Highlight top 5 (`ListHighlightKudoCards`) | 0.4 ms | about 230-350 ms (232 and 347 in two runs; 273 with filters) | Full aggregate of hearts per kudo. Next step if volume grows: cache the result or keep a stored heart total |
| Admin review deep page, OFFSET 20,000 (`AdminListKudos`) | 1.1 ms | about 480 ms | OFFSET paging |
| Admin users page 500, OFFSET 9,980 (`AdminListUsers`) | 1.2 ms | about 460 ms | OFFSET paging; page 1 is 1.9 ms |
| Admin review text search `%cảm ơn%` (`AdminListKudos`) | 1.4 ms | about 1.5 s (count 0.6 s) | Pattern match, no index; the slowest read |
| Admin overview, 30 days (`AdminOverviewByUnit`, `AdminOverviewAll`) | 0.2 ms | about 76 ms | |
| Sidebar own stats (`GetViewerKudoStats`) | 0.1 ms | 36 ms heaviest viewer, 0.2 ms typical | Rewritten in Phase 14, below |
| Board feed pages, chips, images, notifications page 1, profile lists | under 1 ms | under 1 ms | Keyset and per-user indexes |

**Sidebar fix.** `GetViewerKudoStats` joined `kudo_heart_state`, which made the planner aggregate every kudo and heart
for every viewer: a typical viewer (3 received kudos) paid 302 ms; An (3,004 kudos) 257 ms (180 ms in the all-queries
run). The hearts are now summed per received kudo behind an `OFFSET 0` fence through a lateral subquery, as
`GetProfileKudoCounts` already did: 0.17 ms typical, 67 ms isolated and 36 ms in the all-queries run for An. The
two forms return the same numbers (evidence section 1e). Dropping `kudos_public_receiver_idx` inside the
test transaction (section 2) made An's received count 12.7 ms instead of 2.0 ms and left the other reads within noise
(the fenced stats read for An: 40 ms without, 67 ms with), so the Phase 7 index stays and no migration was added.

Source of truth for phases: `plans/261109-1626-saa-2025-website/plan.md`.
