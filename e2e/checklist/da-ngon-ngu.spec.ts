import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { evidenceFor } from "../support/checklist-evidence";
import { ANONYMOUS, USER_STATE, requireState, stateOrAnonymous } from "../support/test-sessions";

/**
 * Course checklist — Đa ngôn ngữ (F001 i18n), phase 14 acceptance walk-through.
 *
 * Fixture: SEED_SCENARIO=live; an anonymous context for Login and the user storage state
 * (sunner01.demo) for signed-in pages. Browser languages are set per context (Accept-Language).
 * Steps → expected:
 *   1. Login: VN for a Vietnamese browser; picking EN switches the copy at once and survives a
 *      reload (cookie `saa_locale`, SameSite=Lax).
 *   2. fallback without a cookie: an English browser gets EN, any other language gets VN.
 *   3. signed in: EN picked on the Homepage holds on the board, the awards page and the profile,
 *      and after a reload; VN switches back.
 *   4. while the write-kudo window is open the language switch is disabled with a reason.
 * Long-form content (awards, standards) keeps the approved Vietnamese fallback (AD04); the checks
 * use the translated chrome and page labels.
 * Evidence: plans/261109-1626-saa-2025-website/evidence/checklist/da-ngon-ngu/.
 */
const snap = evidenceFor("da-ngon-ngu");
const language = (page: Page) => page.getByTestId("locale-switcher").getByRole("button");
const localeCookie = async (context: BrowserContext) => (await context.cookies()).find((c) => c.name === "saa_locale");

async function pick(page: Page, label: "VN" | "EN") {
  await language(page).click();
  await page.getByRole("menuitemradio", { name: label }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", label === "EN" ? "en" : "vi");
}

test.describe("signed out", () => {
  test.use({ storageState: ANONYMOUS, locale: "vi-VN" });

  test("1. Login switches VN → EN at once and keeps EN after a reload", async ({ page, context }) => {
    await page.goto("/login");
    await expect(page.getByText("Đăng nhập để khám phá!")).toBeVisible();
    await expect(language(page)).toHaveAccessibleName("Ngôn ngữ: VN");
    await snap(page, "01-login-vn");
    await pick(page, "EN");
    await expect(page.getByText("Sign in to explore!")).toBeVisible();
    await expect(page.getByText("Start your journey with SAA 2025.")).toBeVisible();
    expect(await localeCookie(context)).toMatchObject({ value: "en", sameSite: "Lax" });
    await page.reload();
    await expect(page.getByText("Sign in to explore!")).toBeVisible();
    await expect(language(page)).toHaveAccessibleName("Language: EN");
    await snap(page, "01-login-en");
  });

  for (const [browserLocale, lang, cta] of [
    ["en-US", "en", "Sign in to explore!"],
    ["fr-FR", "vi", "Đăng nhập để khám phá!"],
  ] as const) {
    test(`2. no cookie and a ${browserLocale} browser → ${lang}`, async ({ browser }) => {
      const context = await browser.newContext({ storageState: ANONYMOUS, locale: browserLocale });
      const page = await context.newPage();
      await page.goto("/login");
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.getByText(cta)).toBeVisible();
      expect(await localeCookie(context)).toBeUndefined();
      await snap(page, `02-fallback-${browserLocale}`);
      await context.close();
    });
  }
});

test.describe("signed in", () => {
  test.use({ storageState: stateOrAnonymous(USER_STATE), locale: "vi-VN" });
  test.beforeEach(() => requireState(USER_STATE));

  test("3. EN holds across the Homepage, board, awards and profile and after a reload; VN switches back", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Điều hướng chính" })).toBeVisible();
    await pick(page, "EN");
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText("Community Standards");
    await snap(page, "03-home-en");

    for (const [path, text] of [
      ["/kudos", "Recognition and thank-you system"],
      ["/awards", "Award Information"],
      ["/profile", "Kudos you received:"],
    ] as const) {
      await page.goto(path);
      await expect(page.locator("html"), path).toHaveAttribute("lang", "en");
      await expect(page.getByText(text).first(), path).toBeVisible();
      await expect(page.getByRole("button", { name: "Notifications" }), path).toBeVisible();
    }
    await snap(page, "03-profile-en");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    await pick(page, "VN");
    await expect(page.getByRole("navigation", { name: "Điều hướng chính" })).toBeVisible();
    await snap(page, "03-profile-back-to-vn");
  });

  test("4. the language switch is disabled while the write-kudo window is open", async ({ page }) => {
    await page.goto("/");
    const fab = page.getByTestId("fab");
    await fab.getByRole("button", { name: "Mở Thể lệ và Viết KUDOS" }).click();
    await fab.getByRole("button", { name: "Viết KUDOS" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Gửi lời cám ơn và ghi nhận đến đồng đội" })).toBeVisible();
    await expect(language(page)).toBeDisabled();
    await expect(language(page)).toHaveAttribute("title", "Đóng biểu mẫu để đổi ngôn ngữ.");
    await snap(page, "04-switch-disabled-while-composing");
    await dialog.getByRole("button", { name: "Hủy" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(language(page)).toBeEnabled();
  });
});
