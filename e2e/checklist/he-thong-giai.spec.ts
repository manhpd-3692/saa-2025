import { expect, test, type Page } from "@playwright/test";
import { evidenceFor } from "../support/checklist-evidence";
import { AWARD_NAMES, AWARD_PRIZES, AWARD_SLUGS, MENU_LABELS, activeMenuLabel } from "../support/homepage-fixtures";
import { USER_STATE, requireState, stateOrAnonymous } from "../support/test-sessions";

/**
 * Course checklist — Hệ thống giải (F004 Awards Information), phase 14 acceptance walk-through.
 *
 * Fixture: SEED_SCENARIO=live; user storage state (sunner01.demo). The award catalog is static
 * (BR-001), so the expected names, prizes and slugs come from homepage-fixtures.ts (design copy).
 * Steps → expected:
 *   1. /awards: six cards in catalog order with their prizes; Signature 2025 - Creator alone shows
 *      two prizes (individual 5.000.000 VNĐ or team 8.000.000 VNĐ); sticky menu of six labels.
 *   2. deep links: each `/awards#<slug>` lands on its card with that menu item marked; the
 *      Homepage card "Chi tiết" opens the same anchor.
 *   3. scroll-spy: a menu pick scrolls, marks and puts the anchor in the address; scrolling by
 *      hand moves the mark through all six awards in order; Back returns.
 *   4. the Kudos block at the end leads to the board.
 * Evidence: plans/261109-1626-saa-2025-website/evidence/checklist/he-thong-giai/.
 */
test.use({ locale: "vi-VN", storageState: stateOrAnonymous(USER_STATE) });
test.beforeEach(() => requireState(USER_STATE));
const snap = evidenceFor("he-thong-giai");
const menu = (page: Page) => page.getByRole("navigation", { name: "Hệ thống giải thưởng" });
const card = (page: Page, name: string) => page.getByRole("article", { name, exact: true });
const cardTop = async (page: Page, name: string) => (await card(page, name).boundingBox())?.y ?? -1;

test("1. six awards in catalog order with prizes; only Signature has the individual or team prize", async ({ page }) => {
  await page.goto("/awards");
  await expect(page.getByRole("heading", { level: 1, name: "Hệ thống giải thưởng SAA 2025" })).toBeVisible();
  await expect(menu(page).getByRole("link")).toHaveText(MENU_LABELS);
  await expect(page.getByRole("article").getByRole("heading", { level: 2 })).toHaveText(AWARD_NAMES);
  for (const [index, name] of AWARD_NAMES.entries()) {
    await expect(card(page, name).getByTestId("award-prize"), name).toHaveText(AWARD_PRIZES[index]);
  }
  const signature = card(page, "Signature 2025 - Creator");
  await expect(signature).toContainText(/5\.000\.000 VNĐcho giải cá nhânHoặcGiá trị giải thưởng:8\.000\.000 VNĐcho giải tập thể/);
  await expect(page.getByText("Hoặc", { exact: true })).toHaveCount(1);
  await snap(page, "01-awards-top");
  await signature.scrollIntoViewIfNeeded();
  await snap(page, "01-signature-dual-prize");
});

test("2. every deep link lands on its card with the menu item marked; the Homepage card opens it", async ({ page }) => {
  for (const [index, slug] of AWARD_SLUGS.entries()) {
    await page.goto("about:blank"); // a fresh load each time, not a same-document hash change
    await page.goto(`/awards#${slug}`);
    await expect.poll(() => cardTop(page, AWARD_NAMES[index]!), slug).toBeLessThan(200);
    expect(await cardTop(page, AWARD_NAMES[index]!), slug).toBeGreaterThanOrEqual(80);
    await expect.poll(() => activeMenuLabel(page), slug).toBe(MENU_LABELS[index]);
  }
  await snap(page, "02-deep-link-mvp");

  await page.goto("/");
  await page.getByRole("link", { name: "Chi tiết: Signature 2025 - Creator" }).click();
  await expect(page).toHaveURL("/awards#signature-2025-creator");
  await expect.poll(() => activeMenuLabel(page)).toBe("Signature 2025 - Creator");
  await snap(page, "02-homepage-card-to-signature");
});

test("3. menu pick and hand scrolling move the marked award in order; Back returns", async ({ page }) => {
  await page.goto("/awards");
  await expect.poll(() => activeMenuLabel(page)).toBe("Top Talent");
  await menu(page).getByRole("link", { name: "Best Manager" }).click();
  await expect(page).toHaveURL("/awards#best-manager");
  await expect.poll(() => activeMenuLabel(page)).toBe("Best Manager");
  await expect.poll(() => cardTop(page, "Best Manager")).toBeLessThan(200);
  await expect(card(page, "Best Manager")).toBeFocused();
  await snap(page, "03-menu-pick-best-manager");
  await page.goBack();
  await expect(page).toHaveURL("/awards");

  await page.goto("/awards");
  const seen = [await activeMenuLabel(page)];
  const bottom = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  for (let step = 0; step < 80 && (await page.evaluate(() => window.scrollY)) < bottom; step++) {
    await page.mouse.wheel(0, 250);
    await page.waitForTimeout(120);
    const label = await activeMenuLabel(page);
    if (label !== seen.at(-1)) seen.push(label);
  }
  expect(seen).toEqual(MENU_LABELS);
});

test("4. the Kudos block at the end of the page leads to the board", async ({ page }) => {
  await page.goto("/awards");
  const kudos = page.getByRole("link", { name: "Chi tiết: Sun* Kudos" });
  await kudos.scrollIntoViewIfNeeded();
  await snap(page, "04-kudos-block");
  await kudos.click();
  await expect(page).toHaveURL("/kudos");
});
