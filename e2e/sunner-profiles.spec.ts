import { expect, test } from "@playwright/test";
import { distinctIcons, resetBoxes, sql } from "./support/gamification-fixtures";
import { NHAT, n, count, newestIds, heartsReceived, stat, cards, cardIds, filterButton, openBox, headerNav, boxModal, snapshotBoxes, loadWholeList } from "./support/profile-fixtures";
import { DEMO_SUNNER_01 as AN, requireState, stateOrAnonymous, USER_STATE } from "./support/test-sessions";

/**
 * F007 own and other Sunner profiles (phase 9) against the running stack, `live` seed, signed in
 * as Nguyễn Văn An. Every expected number and list comes from the database at test time. Covers
 * screen-tracker rows 51–53: F007 FR-001, FR-101..105, FR-201..206, FR-301, FR-302, FR-401..404,
 * FR-601..605, BR-001..005, DEC-001, DEC-002, SC-001, SC-002, SC-003, SC-005, SC-007, SC-008,
 * SC-011 (browser side) and US001..US006. Privacy and counts are proven in full by the Go tests.
 *
 * This file: the own profile. Teammate profiles, anonymity, signed-out and admin views: sunner-profiles-teammate.spec.ts.
 */
test.use({ locale: "vi-VN", storageState: stateOrAnonymous(USER_STATE) });

test.describe("as a Sunner", () => {
  test.beforeEach(() => requireState(USER_STATE));

  test("Profile in the avatar menu opens my profile: identity, collected icons, five counts and my received kudos (row 51, FR-101, FR-201..204, FR-403, SC-001, SC-008)", async ({ page }) => {
    const restore = snapshotBoxes(AN.userId);
    try {
      resetBoxes(AN.userId, ["REVIVAL", "STAY_GOLD"], 0);
      await page.goto("/");
      await page.getByRole("button", { name: /^Tài khoản:/ }).click();
      await page.getByRole("menuitem", { name: "Profile" }).click();
      await expect(page).toHaveURL("/profile");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(AN.name);
      await expect(headerNav(page).locator('[aria-current="page"]')).toHaveCount(0); // own frame 362:5037: no section
      await expect(page.getByTestId("profile-unit")).toHaveText("CECV1");
      const icons = page.getByTestId("profile-icons").getByRole("listitem");
      await expect(icons).toHaveCount(6);
      expect(await icons.evaluateAll((els) => els.filter((el) => el.dataset.collected === "true").map((el) => el.dataset.icon))).toEqual(["REVIVAL", "STAY_GOLD"]);
      await expect(page.getByText("Bộ sưu tập icon của tôi")).toBeVisible();

      const received = count(`receiver_id = '${AN.userId}'`);
      const sent = count(`sender_id = '${AN.userId}'`); // the owner's anonymous kudos count for the owner (BR-002)
      await expect(stat(page, "kudosReceived")).toHaveText(n(received));
      await expect(stat(page, "kudosSent")).toHaveText(n(sent));
      await expect(stat(page, "heartsReceived")).toHaveText(n(heartsReceived(AN.userId)));
      await expect(stat(page, "boxesOpened")).toHaveText("2");
      await expect(stat(page, "boxesUnopened")).toHaveText("0");
      await expect(openBox(page)).toBeDisabled(); // D009: 0 unopened boxes
      // Screen spec § 9: the disabled button states why, to screen readers only (no visible copy in the design).
      await expect(openBox(page)).toHaveAccessibleDescription("Bạn chưa có Secret Box nào để mở.");
      await openBox(page).click({ force: true });
      await expect(boxModal(page)).toHaveCount(0);

      await expect(filterButton(page)).toHaveText(`Đã nhận (${n(received)})`);
      expect(await cardIds(page)).toEqual(newestIds(`receiver_id = '${AN.userId}'`, 10));
    } finally {
      restore();
    }
  });

  test("Mở Secret Box opens the F008 window from my profile; closing it refreshes counts and icons without a reload (row 51, FR-203, FR-404, US005, SC-008)", async ({ page }) => {
    const restore = snapshotBoxes(AN.userId);
    try {
      resetBoxes(AN.userId, ["REVIVAL"], 1);
      await page.goto("/profile");
      await expect(stat(page, "boxesUnopened")).toHaveText("1");
      await expect(openBox(page)).toBeEnabled();
      await openBox(page).click();
      await expect(boxModal(page)).toHaveAttribute("data-phase", "ready");
      await boxModal(page).getByTestId("secret-box-picture").click();
      await expect(boxModal(page).locator('[data-picture="revealed"]')).toBeVisible();
      await boxModal(page).getByRole("button", { name: "Đóng" }).click();
      await expect(boxModal(page)).toHaveCount(0);
      await expect(stat(page, "boxesUnopened")).toHaveText("0");
      await expect(stat(page, "boxesOpened")).toHaveText("2");
      await expect(openBox(page)).toBeDisabled();
      const collected = page.getByTestId("profile-icons").locator('[data-collected="true"]');
      await expect(collected).toHaveCount(distinctIcons(AN.userId));
    } finally {
      restore();
    }
  });

  test("the received/sent dropdown switches to my sent kudos, keeps the choice in the address and after a reload (rows 51 + 53, FR-205, FR-401, SC-002, D002)", async ({ page }) => {
    await page.goto("/profile");
    const received = count(`receiver_id = '${AN.userId}'`);
    const sent = count(`sender_id = '${AN.userId}'`);
    await filterButton(page).click();
    const options = page.getByTestId("profile-filter").getByRole("menuitemradio");
    await expect(options).toHaveText([`Đã nhận (${n(received)})`, `Đã gửi (${n(sent)})`]);
    await expect(options.first()).toHaveAttribute("aria-checked", "true");
    await options.last().click();
    await expect(page).toHaveURL("/profile?filter=sent");
    await expect(filterButton(page)).toHaveText(`Đã gửi (${n(sent)})`);
    const want = newestIds(`sender_id = '${AN.userId}'`, 10);
    await expect.poll(() => cardIds(page)).toEqual(want);
    // D002: the owner's own anonymous kudos are listed, with the sender masked like for everyone else.
    const anonymous = count(`sender_id = '${AN.userId}' and is_anonymous and id in (${want.map((id) => `'${id}'`).join(",")})`);
    await expect(page.getByTestId("profile-kudos-list").getByTestId("anonymous-sender")).toHaveCount(anonymous);

    await page.reload();
    await expect(filterButton(page)).toHaveText(`Đã gửi (${n(sent)})`);
    expect(await cardIds(page)).toEqual(want);
  });

  test("a filter change while 'Xem thêm' is loading wins: the late page is never added to the new list (review W1)", async ({ page }) => {
    await page.goto(`/profile/${NHAT}`);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/v1/users/*/kudos?filter=received&cursor=*", async (route) => {
      await held;
      await route.continue();
    });
    await page.getByRole("button", { name: "Xem thêm" }).click();
    await filterButton(page).click();
    await page.getByTestId("profile-filter").getByRole("menuitemradio").last().click();
    const sent = newestIds(`sender_id = '${NHAT}' and not is_anonymous`, 10);
    await expect(page).toHaveURL(`/profile/${NHAT}?filter=sent`);
    await expect.poll(() => cardIds(page)).toEqual(sent);
    const late = page.waitForResponse((r) => r.url().includes("filter=received&cursor="));
    release();
    await late;
    await page.waitForTimeout(500); // give a wrongly applied late answer the time to render
    expect(await cardIds(page)).toEqual(sent);
    await expect(filterButton(page)).toContainText("Đã gửi");
  });

  test("load more appends the next 10 cards until the end; an empty filter shows the empty state (FR-206, FR-302, FR-402, BR-005)", async ({ page }) => {
    const want = newestIds(`receiver_id = '${NHAT}'`);
    expect(want.length, "the live seed gives Nhật more than 20 kudos").toBeGreaterThan(20);
    await page.goto(`/profile/${NHAT}`);
    expect(await cardIds(page)).toEqual(want.slice(0, 10));
    await page.getByRole("button", { name: "Xem thêm" }).click();
    await expect(cards(page)).toHaveCount(20);
    await loadWholeList(page);
    expect(await cardIds(page)).toEqual(want);
    await expect(page.getByRole("button", { name: "Xem thêm" })).toHaveCount(0);

    const quiet = sql(`select u.id from public.users u where u.email like 'sunner%.demo@sun-asterisk.com'
      and not exists (select 1 from public.kudos k where k.receiver_id = u.id and k.status = 'public') order by u.email limit 1;`);
    await page.goto(`/profile/${quiet}`);
    await expect(page.getByTestId("profile-kudos-empty")).toHaveText("Chưa có Kudos nào ở đây.");
    await expect(stat(page, "kudosReceived")).toHaveText("0");
  });

  test("a failed list request keeps the cards shown, says so and retries; the address follows only a loaded filter (US002 error path)", async ({ page }) => {
    await page.goto(`/profile/${NHAT}`);
    const shown = await cardIds(page);
    await page.route("**/api/v1/users/*/kudos?filter=sent*", (route) => route.fulfill({ status: 500, json: { error: { code: "internal_error", message: "x" } } }));
    await filterButton(page).click();
    await page.getByTestId("profile-filter").getByRole("menuitemradio").last().click();
    await expect(page.getByTestId("profile-kudos-section").getByRole("alert")).toContainText("Không tải được Kudos. Vui lòng thử lại.");
    expect(await cardIds(page)).toEqual(shown);
    await expect(page).toHaveURL(`/profile/${NHAT}`);
    await page.unroute("**/api/v1/users/*/kudos?filter=sent*");
    await page.getByTestId("profile-kudos-section").getByRole("button", { name: "Thử lại" }).click();
    await expect(page).toHaveURL(`/profile/${NHAT}?filter=sent`);
    await expect.poll(() => cardIds(page)).toEqual(newestIds(`sender_id = '${NHAT}' and not is_anonymous`, 10));
  });
});
