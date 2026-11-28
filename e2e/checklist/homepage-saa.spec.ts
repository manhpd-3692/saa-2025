import { expect, request, test, type APIRequestContext, type Page } from "@playwright/test";
import { evidenceFor } from "../support/checklist-evidence";
import { AWARD_NAMES, ceremonyUnit, countdownTotalMinutes, minutesBetween, readCurrentEvent, vietnamDate } from "../support/homepage-fixtures";
import { applyEventScenario, waitForCountdownHydration } from "../support/launch-gate-fixtures";
import { runLocalSql } from "../support/local-database";
import { ANONYMOUS, USER_STATE, requireState, stateOrAnonymous } from "../support/test-sessions";

/**
 * Course checklist — Homepage SAA (F004 + F001 shell), phase 14 acceptance walk-through.
 *
 * Fixture: user storage state (sunner01.demo); the `events` row of SEED_SCENARIO=live, then of
 * `after-ceremony` (applyEventScenario writes backend/db/seeds/<scenario>.sql, event row only, so
 * sessions survive), then no row; `live` is written back after the file.
 * Steps → expected:
 *   1. live: header (logo, three links, bell, language, avatar), hero, ceremony countdown on the
 *      server clock that keeps counting, event info, six award cards, Kudos block, footer, FAB.
 *   2. keyboard: Tab out of the avatar menu closes it and moves on to the next control after the
 *      header (phase-03 carry-over 6), not back to the logo.
 *   3. after-ceremony: the countdown reads 00 00 00 at load and the Homepage stays.
 *   4. no event row: the event panel falls back with Retry while the rest renders; Retry recovers.
 * Evidence: plans/261109-1626-saa-2025-website/evidence/checklist/homepage-saa/.
 */
test.use({ locale: "vi-VN", storageState: stateOrAnonymous(USER_STATE) });
// SQL runs through `wsl docker`, which can stall for tens of seconds and retries (see e2e/README.md).
test.describe.configure({ mode: "serial", timeout: 150_000 });
const snap = evidenceFor("homepage-saa");
const UNITS = ["days", "hours", "minutes"] as const;
const account = (page: Page) => page.getByRole("button", { name: /^Tài khoản:/ });
let api: APIRequestContext;

test.beforeAll(async () => {
  requireState(USER_STATE);
  api = await request.newContext({ storageState: ANONYMOUS });
  applyEventScenario("live");
});

test.afterAll(async () => {
  applyEventScenario("live");
  await api.dispose();
});

test("1. live: shell chrome, hero, running ceremony countdown, event info, awards, Kudos block", async ({ page }) => {
  const event = await readCurrentEvent(api);
  await page.clock.install();
  await page.goto("/");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Trang chủ SAA 2025" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link")).toHaveText(["About SAA 2025", "Award Information", "Sun* Kudos"]);
  await expect(page.getByRole("button", { name: "Thông báo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ngôn ngữ: VN" })).toBeVisible();
  await expect(account(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "ROOT FURTHER" })).toBeVisible();

  const expected = minutesBetween(event.serverNow, event.ceremonyAt);
  expect(Math.abs((await countdownTotalMinutes(page)) - expected)).toBeLessThanOrEqual(1);
  await expect(page.getByTestId("event-info")).toContainText(`Thời gian:${vietnamDate(event.ceremonyAt)}`);
  await expect(page.getByRole("region", { name: "Hệ thống giải thưởng" }).getByRole("heading", { level: 3 })).toHaveText(AWARD_NAMES);
  await expect(page.getByRole("link", { name: "ABOUT AWARDS" })).toHaveAttribute("href", "/awards");
  await expect(page.getByRole("link", { name: "ABOUT KUDOS" })).toHaveAttribute("href", "/kudos");
  await expect(page.getByRole("heading", { level: 2, name: "Sun* Kudos" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toContainText("Bản quyền thuộc về Sun* © 2025");
  await expect(page.getByTestId("fab")).toBeVisible();
  await snap(page, "01-live-top");
  await snap(page, "01-live-full", true);

  await waitForCountdownHydration(page);
  const before = await countdownTotalMinutes(page);
  await page.clock.fastForward("03:00");
  await expect.poll(() => countdownTotalMinutes(page)).toBeLessThanOrEqual(before - 3);
  await expect(page).toHaveURL("/");
});

test("2. Tab out of the avatar menu closes it and moves to the next control after the header", async ({ page }) => {
  await page.goto("/");
  await account(page).click();
  await page.keyboard.press("End");
  await expect(page.getByRole("menuitem", { name: "Logout" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "ABOUT AWARDS" })).toBeFocused();
  await expect(page.getByRole("banner").getByRole("link", { name: "Trang chủ SAA 2025" })).not.toBeFocused();
  await snap(page, "02-avatar-tab-out");
});

test("3. after-ceremony: the countdown reads 00 00 00 at load and the Homepage stays", async ({ page }) => {
  applyEventScenario("after-ceremony");
  const event = await readCurrentEvent(api);
  expect(Date.parse(event.ceremonyAt)).toBeLessThan(Date.parse(event.serverNow));
  await page.goto("/");
  for (const name of UNITS) await expect(ceremonyUnit(page, name)).toHaveAttribute("data-value", "00");
  await expect(page.getByTestId("event-info")).toContainText(vietnamDate(event.ceremonyAt));
  await page.waitForTimeout(1_500);
  await expect(page).toHaveURL("/");
  await snap(page, "03-after-ceremony-zero");
});

test("4. no event row: fallback with Retry, the rest renders; Retry recovers", async ({ page }) => {
  runLocalSql("delete from public.events;");
  await page.goto("/");
  const fallback = page.getByTestId("event-fallback");
  await expect(fallback).toContainText("Thông tin sự kiện tạm thời không hiển thị được.");
  await expect(page.getByTestId("ceremony-countdown")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(6);
  await snap(page, "04-event-fallback");

  applyEventScenario("live");
  await fallback.getByRole("button", { name: "Thử lại" }).click();
  await expect(ceremonyUnit(page, "days")).toBeVisible();
  await expect(page.getByTestId("event-fallback")).toHaveCount(0);
  await snap(page, "04-event-retry-recovered");
});
