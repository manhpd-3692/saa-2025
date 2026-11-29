import { expect, request, test, type APIRequestContext, type Page } from "@playwright/test";
import { evidenceFor } from "../support/checklist-evidence";
import { GATE_CACHE_MS, applyEventScenario, eventStartMs, landing, waitForCountdownHydration } from "../support/launch-gate-fixtures";
import { runLocalSql } from "../support/local-database";
import { ANONYMOUS, USER_STATE, requireState, stateOrAnonymous } from "../support/test-sessions";

/**
 * Course checklist — Countdown Prelaunch (F003), phase 14 acceptance walk-through.
 *
 * Fixture: the `events` row of SEED_SCENARIO=prelaunch (start in 2 days; applyEventScenario writes
 * backend/db/seeds/prelaunch.sql, event row only, so sessions survive); user storage state and an
 * anonymous request context; `live` is written back after the file and the gate is waited open.
 * The proxy keeps a successful event read for 60 s (AD13), so step 1 waits for it to see prelaunch.
 * Steps → expected:
 *   1. gate: every page, signed in or not, goes to /countdown; Login, the auth callback, the
 *      countdown page and assets stay reachable; the countdown page has no header, footer or nav.
 *   2. wrong device clock (a day ahead, then three days behind): the digits follow the server.
 *   3. 30 s boundary: with the start 30 s away the digits read 00 00 00 and the page waits for the
 *      exact moment, then opens the Homepage by client navigation (no early redirect, no reload).
 * Evidence: plans/261109-1626-saa-2025-website/evidence/checklist/countdown-prelaunch/.
 */
test.use({ locale: "vi-VN", storageState: stateOrAnonymous(USER_STATE) });
const TEST_TIMEOUT_MS = GATE_CACHE_MS + 150_000; // gate cache plus `wsl docker` stalls
test.describe.configure({ mode: "serial", timeout: TEST_TIMEOUT_MS });
const snap = evidenceFor("countdown-prelaunch");
const unit = (page: Page, name: "days" | "hours" | "minutes") => page.locator(`[data-unit="${name}"]`);
const waitMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
let anonymous: APIRequestContext;

test.beforeAll(async ({ baseURL }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  requireState(USER_STATE);
  anonymous = await request.newContext({ baseURL, storageState: ANONYMOUS });
  applyEventScenario("prelaunch");
});

test.afterAll(async () => {
  test.setTimeout(TEST_TIMEOUT_MS);
  applyEventScenario("live");
  await expect.poll(() => landing(anonymous, "/"), { timeout: GATE_CACHE_MS + 15_000, intervals: [2_000] }).toBe("307 /login");
  await anonymous.dispose();
});

test("1. gate: pages go to /countdown, Login and callback stay reachable, no shell on the countdown", async ({ page }) => {
  await expect.poll(() => landing(anonymous, "/"), { timeout: GATE_CACHE_MS + 15_000, intervals: [2_000] }).toBe("307 /countdown");
  for (const path of ["/", "/kudos", "/awards", "/profile", "/admin"]) {
    expect(await landing(anonymous, path), `anonymous ${path}`).toBe("307 /countdown");
    expect(await landing(page.request, path), `signed-in ${path}`).toBe("307 /countdown");
  }
  expect(await landing(anonymous, "/login")).toBe("200");
  expect(await landing(anonymous, "/auth/callback")).toBe("307 /login?error=failed");
  expect(await landing(anonymous, "/countdown")).toBe("200");
  expect(await landing(anonymous, "/images/countdown/countdown-background.webp")).toBe("200");

  await page.goto("/kudos");
  await expect(page).toHaveURL("/countdown");
  await expect(page.getByRole("heading", { level: 1, name: "Sự kiện sẽ bắt đầu sau" })).toBeVisible();
  await expect(unit(page, "days")).toHaveAttribute("data-value", "01");
  await expect(page.locator("header, footer, nav")).toHaveCount(0);
  await snap(page, "01-prelaunch-countdown");
});

test("2. a wrong device clock, ahead or behind, does not change the digits", async ({ browser }) => {
  for (const [label, offsetMs] of [["ahead-26h", 26 * 3_600_000], ["behind-3d", -3 * 86_400_000]] as const) {
    const context = await browser.newContext({ storageState: USER_STATE, locale: "vi-VN" });
    const tab = await context.newPage();
    await tab.clock.install({ time: Date.now() + offsetMs });
    await tab.goto("/countdown");
    await expect(unit(tab, "days"), label).toHaveAttribute("data-value", "01");
    await expect(unit(tab, "hours"), label).toHaveAttribute("data-value", "23");
    await expect(unit(tab, "minutes"), label).toHaveAttribute("data-value", /^5\d$/);
    await snap(tab, `02-device-clock-${label}`);
    await context.close();
  }
});

test("3. 30 s boundary: 00 00 00, no early redirect, the Homepage opens at the start without a reload", async ({ page }) => {
  runLocalSql("update public.events set start_at = now() + interval '30 seconds';");
  const startMs = await eventStartMs(anonymous);
  await page.goto("/countdown"); // the page reads the event fresh and refreshes the gate's reading
  for (const name of ["days", "hours", "minutes"] as const) await expect(unit(page, name)).toHaveAttribute("data-value", "00");
  await waitForCountdownHydration(page);
  await page.evaluate(() => Object.assign(window, { __sameDocument: true }));
  await snap(page, "03-thirty-seconds-left");

  await waitMs(startMs - 5_000 - Date.now());
  await expect(page).toHaveURL("/countdown"); // reads 00 00 00 but waits for the exact start (D001)
  await page.waitForURL("/", { timeout: 25_000 });
  expect(Date.now(), "not before start_at (1 s clock tolerance)").toBeGreaterThanOrEqual(startMs - 1_000);
  expect(await page.evaluate(() => (window as { __sameDocument?: boolean }).__sameDocument === true), "client navigation").toBe(true);
  await expect(page.locator("header")).toBeVisible();
  await snap(page, "03-homepage-after-start");
});
