import { expect, test } from "@playwright/test";
import { API_BASE_URL, bearerFor, kudoByTitle, sql } from "./support/gamification-fixtures";
import { CHAU, KHANG, MAI_LINH, NHAT, NHAT_NAME, n, count, newestIds, heartsReceived, stat, cards, cardIds, filterButton, openBox, headerNav, loadWholeList } from "./support/profile-fixtures";
import { ADMIN_STATE, ANONYMOUS, DEMO_SUNNER_01 as AN, DEMO_SUNNER_02 as BINH, requireState, stateOrAnonymous, USER_STATE } from "./support/test-sessions";

/**
 * F007 own and other Sunner profiles (phase 9) against the running stack, `live` seed, signed in
 * as Nguyễn Văn An. Every expected number and list comes from the database at test time. Covers
 * screen-tracker rows 51–53: F007 FR-001, FR-101..105, FR-201..206, FR-301, FR-302, FR-401..404,
 * FR-601..605, BR-001..005, DEC-001, DEC-002, SC-001, SC-002, SC-003, SC-005, SC-007, SC-008,
 * SC-011 (browser side) and US001..US006. Privacy and counts are proven in full by the Go tests.
 *
 * This file: teammate profiles, anonymity, signed-out and admin views. The own profile: sunner-profiles.spec.ts.
 */
test.use({ locale: "vi-VN", storageState: stateOrAnonymous(USER_STATE) });

test.describe("as a Sunner", () => {
  test.beforeEach(() => requireState(USER_STATE));

  test("a teammate's avatar opens their read-only profile: no box action or figure, no email, and the send button preselects them (row 52, FR-102, FR-301, FR-605, SC-007, US003, US004)", async ({ page }) => {
    await page.goto(`/kudos/${kudoByTitle("Người đồng đội tận tâm")}`); // An → Bình
    await page.getByTestId("kudo-card-detail").getByTestId("sunner-avatar").last().click();
    await expect(page).toHaveURL(`/profile/${BINH.userId}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(BINH.name);
    // Figma 362:5097: a teammate's profile sits under Sun* Kudos in the header.
    await expect(headerNav(page).locator('[aria-current="page"]')).toHaveText("Sun* Kudos");
    await expect(page.getByText(`Bộ sưu tập icon của ${BINH.name}`)).toBeVisible();
    await expect(openBox(page)).toHaveCount(0);
    await expect(stat(page, "boxesOpened")).toHaveCount(0);
    await expect(stat(page, "boxesUnopened")).toHaveCount(0);
    await expect(stat(page, "kudosReceived")).toHaveText(n(count(`receiver_id = '${BINH.userId}'`)));
    await expect(stat(page, "kudosSent")).toHaveText(n(count(`sender_id = '${BINH.userId}' and not is_anonymous`)));
    await expect(stat(page, "heartsReceived")).toHaveText(n(heartsReceived(BINH.userId)));
    expect(await page.content()).not.toContain(BINH.email);

    await page.getByTestId("profile-send-kudo").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("combobox")).toHaveValue(BINH.name);
    await dialog.getByRole("button", { name: "Hủy" }).click();
    await expect(dialog).toHaveCount(0);
  });

  test("after a kudo is sent from a teammate's profile the list follows the new counts without a reload: the new kudo on top, a kudo turned spam gone (FR-403, FR-604, review W2)", async ({ page }) => {
    await page.goto(`/profile/${NHAT}`);
    const before = count(`receiver_id = '${NHAT}'`);
    expect(before, "Nhật's received list has more than one page in the live seed").toBeGreaterThan(10);
    await expect(stat(page, "kudosReceived")).toHaveText(n(before));
    const turnedSpam = (await cardIds(page))[1]!;
    sql(`update public.kudos set status = 'spam' where id = '${turnedSpam}';`); // moderated while the page is open
    let kudoId = "";
    try {
      await page.getByTestId("profile-send-kudo").click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("combobox")).toHaveValue(NHAT_NAME);
      await dialog.getByLabel("Danh hiệu").fill("E2E kudo từ trang cá nhân");
      await dialog.getByRole("textbox", { name: "Lời nhắn" }).click();
      await page.keyboard.type("Cảm ơn bạn từ trang cá nhân!");
      await dialog.getByTestId("hashtag-add").click();
      const search = page.getByRole("textbox", { name: "Tìm hoặc thêm hashtag" });
      await search.fill("e2e-profile");
      await search.press("Enter");
      await search.press("Escape");
      const created = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/api/v1/kudos"));
      await dialog.getByRole("button", { name: "Gửi", exact: true }).click();
      const answer = await created;
      expect(answer.status()).toBe(201);
      kudoId = ((await answer.json()) as { kudoId: string }).kudoId;
      await expect(dialog).toHaveCount(0);
      await expect(stat(page, "kudosReceived")).toHaveText(n(before)); // one in, one out
      await expect(filterButton(page)).toHaveText(`Đã nhận (${n(before)})`);
      await expect(cards(page).first()).toHaveAttribute("data-kudo-id", kudoId);
      await expect.poll(() => cardIds(page)).not.toContain(turnedSpam);
      expect(await cardIds(page)).toEqual(newestIds(`receiver_id = '${NHAT}'`, 10));
    } finally {
      sql(`update public.kudos set status = 'public' where id = '${turnedSpam}';`);
      if (kudoId) sql(`delete from public.notifications where kudo_id = '${kudoId}'; delete from public.kudos where id = '${kudoId}';`);
    }
  });

  test("my own id on the teammate address opens my profile with the filter kept; unknown and malformed ids show Not found (row 52, FR-103, FR-104, DEC-001, SC-003)", async ({ page }) => {
    await page.goto(`/profile/${AN.userId}?filter=sent`);
    await expect(page).toHaveURL("/profile?filter=sent");
    await expect(openBox(page)).toBeVisible();
    await expect(filterButton(page)).toContainText("Đã gửi");
    for (const id of ["not-a-uuid", "6b0f3c55-0000-4000-8000-00000000dead"]) {
      expect((await page.request.get(`/profile/${id}`)).status(), id).toBe(404);
      await page.goto(`/profile/${id}`);
      await expect(page.getByTestId("not-found-page"), id).toBeVisible();
      await expect(page.getByTestId("fab").filter({ visible: true }), id).toHaveCount(0); // minimal chrome (C01)
      await expect(page.getByTestId("profile-header"), id).toHaveCount(0);
    }
  });

  test("anonymous kudos stay anonymous on teammates' profiles: masked sender without a link, anonymous sends out of the list and the count (row 52, FR-602, FR-603, BR-001, BR-002, SC-005, SC-011)", async ({ page, baseURL }) => {
    const visibleSent = count(`sender_id = '${CHAU}' and not is_anonymous`);
    const hidden = newestIds(`sender_id = '${CHAU}' and is_anonymous`);
    expect(hidden.length, "Châu sent An an anonymous kudo in the live seed").toBeGreaterThan(0);
    await page.goto(`/profile/${CHAU}?filter=sent`);
    await expect(stat(page, "kudosSent")).toHaveText(n(visibleSent));
    await expect(filterButton(page)).toHaveText(`Đã gửi (${n(visibleSent)})`);
    await loadWholeList(page);
    const ids = await cardIds(page);
    expect(ids).toHaveLength(visibleSent);
    for (const id of hidden) expect(ids).not.toContain(id);

    const anonymousKudo = kudoByTitle("Tinh thần học hỏi"); // Đặng Mai Linh → Khang, anonymous
    await page.goto(`/profile/${KHANG}`);
    const card = page.locator(`[data-testid="kudo-card-feed"][data-kudo-id="${anonymousKudo}"]`);
    await expect(card.getByTestId("anonymous-sender")).toBeVisible();
    await expect(card.locator(`a[href="/profile/${MAI_LINH.userId}"]`)).toHaveCount(0);
    await expect(card).not.toContainText(MAI_LINH.name);
    const api = await page.request.get(`${API_BASE_URL}/api/v1/users/${KHANG}/kudos?filter=received`, {
      headers: { Authorization: `Bearer ${bearerFor(AN, baseURL!)}` },
    });
    expect(api.status()).toBe(200);
    expect(await api.text()).not.toContain(MAI_LINH.userId);
  });
});

test.describe("signed out", () => {
  test.use({ storageState: ANONYMOUS });

  test("both profile addresses send an anonymous visitor to Login with the way back (FR-601)", async ({ page }) => {
    for (const path of ["/profile", `/profile/${CHAU}`]) {
      await page.goto(path);
      await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`);
    }
  });
});

test.describe("as an admin", () => {
  test.use({ storageState: stateOrAnonymous(ADMIN_STATE) });
  test.beforeEach(() => requireState(ADMIN_STATE));

  test("an admin sees a teammate's anonymous sends, with the real sender and the anonymous marker (D010, G04)", async ({ page }) => {
    const allSent = count(`sender_id = '${CHAU}'`);
    const anonymousKudo = kudoByTitle("Giải cứu deadline"); // Châu → An, anonymous
    await page.goto(`/profile/${CHAU}?filter=sent`);
    await expect(stat(page, "kudosSent")).toHaveText(n(allSent));
    await loadWholeList(page);
    const card = page.locator(`[data-testid="kudo-card-feed"][data-kudo-id="${anonymousKudo}"]`);
    await expect(card.getByTestId("person-name").first()).toHaveText("Lê Minh Châu");
    await expect(card).toContainText("(Gửi ẩn danh)");
  });
});
