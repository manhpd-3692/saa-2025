import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { evidenceFor } from "../support/checklist-evidence";
import { API_BASE_URL, bearerFor } from "../support/gamification-fixtures";
import { runLocalSql } from "../support/local-database";
import { mintLocalSessionCookies, supabaseSessionCookieNames, type LocalTestIdentity } from "../support/local-session-cookies";
import { ADMIN_STATE, ANONYMOUS, DEMO_SUNNER_01, requireState, stateOrAnonymous, USER_STATE } from "../support/test-sessions";

/**
 * Course checklist — Login (F002 + F001 login chrome), phase 14 acceptance walk-through.
 *
 * Fixture: SEED_SCENARIO=live; storage states from `npm run e2e:session` (user = sunner01.demo,
 * admin = saa.admin.e2e); throw-away identities minted in memory (local-session-cookies.ts).
 * Steps → expected:
 *   1. visitor opens a protected page → Login with the return path; the Google button starts the
 *      Supabase authorize request for the company domain (`hd=sun-asterisk.com`) with that path.
 *   2. a non-company Google account → Go refuses provisioning (403 domain_not_allowed) and Login
 *      shows the fixed message with a usable button.
 *   3. a company identity whose profile row is missing → the shell recreates it and the page opens;
 *      one that cannot be recreated → Login with "profile_unavailable", session cleared.
 *   4. user vs admin: the user gets Profile/Logout and Forbidden on /admin; the admin gets the
 *      Admin item and the admin chrome.
 *   5. Logout ends the session in this browser.
 * MANUAL (not automatable: real Google consent screen): real Google sign-in with a company
 * account and real sign-out; record the result in a verify report (phase-03 carry-over 1).
 * Evidence: plans/261109-1626-saa-2025-website/evidence/checklist/login/.
 */
test.use({ locale: "vi-VN" });
const snap = evidenceFor("login");
const loginButton = (page: Page) => page.getByRole("button", { name: "LOGIN With Google" });
const signInMessage = (page: Page) => page.locator("[data-error-reason]");
const account = (page: Page) => page.getByRole("button", { name: /^Tài khoản:/ });
const NAVIGATION = { timeout: 15_000 }; // recovery and sign-out wait up to 5 s for Go / Supabase (R23)

test.describe("visitor", () => {
  test.use({ storageState: ANONYMOUS });

  test("1. a protected page asks for sign-in and the button starts company Google sign-in", async ({ page }) => {
    await page.goto("/kudos");
    await expect(page).toHaveURL("/login?next=%2Fkudos");
    await expect(page.getByRole("heading", { level: 1 }).getByRole("img", { name: "ROOT FURTHER" })).toBeVisible();
    await expect(loginButton(page)).toBeEnabled();
    await snap(page, "01-login-page");

    const authorize: string[] = [];
    await page.route("**/auth/v1/authorize**", (route) => {
      authorize.push(route.request().url());
      return route.fulfill({ status: 204 }); // stop before Google: the redirect is what is checked
    });
    await loginButton(page).click();
    await expect.poll(() => authorize.length).toBe(1);
    const url = new URL(authorize[0]!);
    expect(url.searchParams.get("provider")).toBe("google");
    expect(url.searchParams.get("hd")).toBe("sun-asterisk.com");
    expect(new URL(url.searchParams.get("redirect_to")!).searchParams.get("next")).toBe("/kudos");
  });

  test("2. a non-company Google account is refused by Go and Login says so", async ({ page, request, baseURL }) => {
    const outsider: LocalTestIdentity = { userId: randomUUID(), email: `outsider.${Date.now()}@gmail.com`, name: "Outsider" };
    const provision = await request.post(`${API_BASE_URL}/api/v1/me/provision`, {
      headers: { Authorization: `Bearer ${bearerFor(outsider, baseURL!)}` },
    });
    expect(provision.status()).toBe(403);
    expect((await provision.json()).error.code).toBe("domain_not_allowed");
    // The callback signs the session out and lands here with the reason (route.ts fail()).
    await page.goto("/login?error=domain_not_allowed");
    await expect(signInMessage(page)).toHaveText("Tài khoản Google này không được phép đăng nhập.");
    await expect(signInMessage(page)).toHaveAttribute("role", "alert");
    await expect(loginButton(page)).toBeEnabled();
    await snap(page, "02-domain-not-allowed");
  });

  test("3a. a company identity without a profile row gets it recreated and the page opens (R22)", async ({ page, context, baseURL }) => {
    const id = randomUUID();
    const sunner: LocalTestIdentity = { userId: id, email: `recover.e2e.${id.slice(0, 8)}@sun-asterisk.com`, name: "Recover E2E" };
    const meta = JSON.stringify({ email_verified: true, full_name: sunner.name, sub: `google-${id}`, email: sunner.email });
    runLocalSql(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        confirmation_token, recovery_token, email_change_token_new, email_change, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      values ('00000000-0000-0000-0000-000000000000', '${id}', 'authenticated', 'authenticated', '${sunner.email}', '', now(),
        '', '', '', '', '{"provider":"google","providers":["google"]}', '${meta}'::jsonb, now(), now());
      insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
      values ('google-${id}', '${id}', '${meta}'::jsonb, 'google', now(), now());`);
    try {
      expect(runLocalSql(`select count(*) from public.users where id = '${id}';`)).toBe("0");
      await context.addCookies(mintLocalSessionCookies(sunner, baseURL!));
      await page.goto("/");
      await expect(account(page)).toHaveAccessibleName(`Tài khoản: ${sunner.name}`, NAVIGATION);
      await expect(page).toHaveURL("/");
      expect(runLocalSql(`select email from public.users where id = '${id}';`)).toBe(sunner.email);
      await snap(page, "03a-profile-recreated");
    } finally {
      runLocalSql(`delete from auth.users where id = '${id}';`); // cascades the users row and identity
    }
  });

  test("3b. an identity whose profile cannot be recreated ends on Login, session cleared", async ({ page, context, baseURL }) => {
    const orphan = { userId: randomUUID(), email: `orphan.e2e.${Date.now()}@sun-asterisk.com`, name: "Orphan E2E" };
    await context.addCookies(mintLocalSessionCookies(orphan, baseURL!));
    await page.goto("/");
    await expect(page).toHaveURL("/login?error=profile_unavailable", NAVIGATION);
    await expect(signInMessage(page)).toHaveText("Không tải được hồ sơ của bạn. Vui lòng đăng nhập lại.");
    expect(supabaseSessionCookieNames(await context.cookies())).toEqual([]);
    await snap(page, "03b-profile-unavailable");
  });

  test("5. Logout ends the session in this browser", async ({ page, context, baseURL }) => {
    await context.addCookies(mintLocalSessionCookies(DEMO_SUNNER_01, baseURL!)); // not the shared storage state
    await page.goto("/");
    await account(page).click();
    await page.getByRole("menuitem", { name: "Logout" }).click();
    await expect(page).toHaveURL("/login", NAVIGATION);
    expect(supabaseSessionCookieNames(await context.cookies())).toEqual([]);
    await page.goto("/kudos");
    await expect(page).toHaveURL("/login?next=%2Fkudos");
    await snap(page, "05-after-logout");
  });
});

test.describe("4. user vs admin", () => {
  test.describe("user", () => {
    test.use({ storageState: stateOrAnonymous(USER_STATE) });

    test("a Sunner has Profile and Logout only, and /admin is Forbidden", async ({ page }) => {
      requireState(USER_STATE);
      await page.goto("/login");
      await expect(page).toHaveURL("/"); // signed in: Login goes Home
      await account(page).click();
      await expect(page.getByRole("menuitem")).toHaveText(["Profile", "Logout"]);
      await snap(page, "04a-user-menu");
      await page.keyboard.press("Escape");
      await page.goto("/admin");
      await expect(page.getByTestId("forbidden-page").getByRole("heading", { level: 1 })).toHaveText("Không có quyền truy cập");
      await snap(page, "04b-user-admin-forbidden");
    });
  });

  test.describe("admin", () => {
    test.use({ storageState: stateOrAnonymous(ADMIN_STATE) });

    test("an admin has the Admin item and the admin chrome on /admin", async ({ page }) => {
      requireState(ADMIN_STATE);
      await page.goto("/");
      await account(page).click();
      await expect(page.getByRole("menuitem")).toHaveText(["Profile", "Admin", "Logout"]);
      await snap(page, "04c-admin-menu");
      await page.getByRole("menuitem", { name: "Admin" }).click();
      await expect(page).toHaveURL("/admin");
      const nav = page.getByRole("navigation", { name: "Điều hướng quản trị" });
      await expect(nav.locator('[aria-current="page"]')).toHaveText("Tổng quan");
      await expect(page.getByTestId("forbidden-page")).toHaveCount(0);
      await snap(page, "04d-admin-overview");
    });
  });
});
