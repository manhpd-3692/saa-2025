import { expect, test, type Page } from "@playwright/test";
import { accessTokenOf, API_BASE_URL, sql } from "../support/admin-report-fixtures";
import { evidenceFor } from "../support/checklist-evidence";
import { bearerFor, signIn } from "../support/gamification-fixtures";
import { gotoWithBell, openPanel, row, snapshotNotices } from "../support/notification-fixtures";
import { DEMO_SUNNER_01 as AN, DEMO_SUNNER_02 as BINH, requireState, stateOrAnonymous, USER_STATE } from "../support/test-sessions";

/**
 * Course checklist — Viết Kudos (F005 write, edit and send), phase 14 acceptance walk-through.
 *
 * Fixture: SEED_SCENARIO=live; author = user storage state (sunner01.demo, An), recipient = Bình
 * (sunner02.demo, minted bearer for direct Go calls); seeded hashtag #teamwork, so no new tags.
 * Every kudo made here is deleted after the file and An's and Bình's notices are put back.
 * Steps → expected:
 *   1. files: a text file is refused, a sixth image is refused (five kept), a "PNG" that is not an
 *      image is refused by Go on send with its message while everything typed stays.
 *   2. a failed send keeps everything typed; the retry sends one kudo.
 *   3. stored content is sanitized (no script, handler or javascript: link) and renders inert.
 *   4. only the author may edit: Go answers 403 to Bình, Bình sees no pencil, An gets the edit form.
 *   5. a named kudo edited to anonymous: Bình's notice no longer shows An, in Go and in the panel.
 * Evidence: plans/261109-1626-saa-2025-website/evidence/checklist/viet-kudos/.
 */
test.use({ locale: "vi-VN", storageState: stateOrAnonymous(USER_STATE) });
test.describe.configure({ mode: "serial" });
const snap = evidenceFor("viet-kudos");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const png = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `photo-${i + 1}.png`, mimeType: "image/png", buffer: PNG }));
const dialog = (page: Page) => page.getByRole("dialog");
const editor = (page: Page) => dialog(page).getByRole("textbox", { name: "Lời nhắn" });
const thumbs = (page: Page, status = "ready") => dialog(page).locator(`[data-testid="image-thumb"][data-status="${status}"]`);
const created: string[] = [];
let restoreNotices: Array<() => void> = [];

test.beforeAll(() => {
  requireState(USER_STATE);
  restoreNotices = [snapshotNotices(AN.userId), snapshotNotices(BINH.userId)];
});

test.afterAll(() => {
  if (created.length > 0) {
    const ids = created.map((id) => `'${id}'`).join(",");
    sql(`delete from public.hearts where kudo_id in (${ids}); delete from public.notifications where kudo_id in (${ids});
      delete from public.kudos where id in (${ids});`);
  }
  for (const restore of restoreNotices) restore();
});

async function openFilledCompose(page: Page, title: string) {
  await page.goto("/");
  await page.getByTestId("fab").getByRole("button", { name: "Mở Thể lệ và Viết KUDOS" }).click();
  await page.getByTestId("fab").getByRole("button", { name: "Viết KUDOS" }).click();
  await dialog(page).getByRole("combobox").fill("Trần");
  await dialog(page).getByRole("option", { name: new RegExp(BINH.name) }).click();
  await dialog(page).getByLabel("Danh hiệu").fill(title);
  await editor(page).click();
  await page.keyboard.type("Cảm ơn bạn đã luôn đồng hành!");
  await dialog(page).getByTestId("hashtag-add").click();
  await page.getByRole("listbox", { name: "Danh sách hashtag" }).getByRole("option", { name: "#teamwork" }).click();
  await page.getByRole("textbox", { name: "Tìm hoặc thêm hashtag" }).press("Escape");
}

async function send(page: Page, label = "Gửi"): Promise<string> {
  const answer = page.waitForResponse((r) => ["POST", "PATCH"].includes(r.request().method()) && /\/api\/v1\/kudos(\/[0-9a-f-]+)?$/.test(r.url()));
  await dialog(page).getByRole("button", { name: label, exact: true }).click();
  const response = await answer;
  expect(response.ok(), await response.text()).toBe(true);
  const { kudoId } = (await response.json()) as { kudoId: string };
  if (!created.includes(kudoId)) created.push(kudoId);
  await expect(dialog(page)).toHaveCount(0);
  return kudoId;
}

test("1. a text file and a sixth image are refused; a fake PNG is refused by Go on send, input kept", async ({ page }) => {
  await openFilledCompose(page, "E2E P14 tệp đính kèm");
  const input = dialog(page).getByTestId("image-input");
  await input.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not an image") });
  await expect(dialog(page).getByRole("alert").filter({ hasText: "JPEG, PNG hoặc WebP" })).toBeVisible();
  await expect(dialog(page).getByTestId("image-thumb")).toHaveCount(0);
  await input.setInputFiles(png(6));
  await expect(thumbs(page)).toHaveCount(5);
  await snap(page, "01-five-images-sixth-refused");
  for (let i = 0; i < 5; i++) await dialog(page).getByRole("button", { name: "Xoá ảnh 1" }).click();
  await expect(dialog(page).getByTestId("image-thumb")).toHaveCount(0);

  await input.setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("this is text, not a PNG") });
  await expect(thumbs(page)).toHaveCount(1); // the browser trusts the type; Go sniffs the bytes on send
  await dialog(page).getByRole("button", { name: "Gửi", exact: true }).click();
  await expect(page.getByTestId("compose-error")).toHaveText("Một trong các ảnh không hợp lệ. Hãy xoá ảnh đó và thử lại.");
  await expect(dialog(page).getByLabel("Danh hiệu")).toHaveValue("E2E P14 tệp đính kèm");
  await snap(page, "01-fake-png-refused-by-go");
  expect(sql(`select count(*) from public.kudos where title = 'E2E P14 tệp đính kèm';`)).toBe("0");
  await dialog(page).getByRole("button", { name: "Hủy" }).click();
});

test("2. a failed send keeps everything typed; the retry sends one kudo", async ({ page }) => {
  await openFilledCompose(page, "E2E P14 gửi lại"); // no image: a sent kudo here is removed by plain SQL
  await dialog(page).getByRole("checkbox", { name: "Gửi lời cám ơn và ghi nhận ẩn danh" }).check();
  await page.route("**/api/v1/kudos", (route) => (route.request().method() === "POST" ? route.abort("failed") : route.fallback()));
  await dialog(page).getByRole("button", { name: "Gửi", exact: true }).click();
  await expect(page.getByTestId("compose-error")).toHaveText("Gửi Kudos không thành công. Vui lòng thử lại.");
  await expect(dialog(page).getByLabel("Danh hiệu")).toHaveValue("E2E P14 gửi lại");
  await expect(editor(page)).toHaveText("Cảm ơn bạn đã luôn đồng hành!");
  await expect(dialog(page).getByRole("button", { name: "Xoá hashtag #teamwork" })).toBeVisible();
  await expect(dialog(page).getByRole("checkbox", { name: "Gửi lời cám ơn và ghi nhận ẩn danh" })).toBeChecked();
  await snap(page, "02-failed-send-input-kept");
  await page.unroute("**/api/v1/kudos");
  const id = await send(page);
  expect(sql(`select count(*) || '|' || bool_and(is_anonymous) from public.kudos where title = 'E2E P14 gửi lại';`)).toBe("1|true");
  expect(created).toContain(id);
});

test("3. stored content is sanitized and the kudo renders inert", async ({ page, context, baseURL }) => {
  const res = await page.request.post(`${API_BASE_URL}/api/v1/kudos`, {
    headers: { Authorization: `Bearer ${await accessTokenOf(context, baseURL!)}` },
    data: {
      receiverId: BINH.userId, title: "E2E P14 nội dung an toàn", hashtags: ["teamwork"], imageUploadIds: [],
      contentHtml: `<p>Cảm ơn <strong>đồng đội</strong><script>alert(1)</script><img src=x onerror="alert(2)"><a href="javascript:alert(3)">liên kết</a></p>`,
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  const { kudoId } = (await res.json()) as { kudoId: string };
  created.push(kudoId);
  const stored = sql(`select content from public.kudos where id = '${kudoId}';`);
  expect(stored).toContain("<strong>đồng đội</strong>");
  for (const unsafe of ["<script", "onerror", "javascript:", "<img"]) expect(stored, unsafe).not.toContain(unsafe);

  const dialogs: string[] = [];
  page.on("dialog", (d) => void d.dismiss().then(() => dialogs.push(d.message())));
  await page.goto(`/kudos/${kudoId}`);
  await expect(page.getByTestId("kudo-detail-page").getByText("đồng đội", { exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  expect(dialogs).toEqual([]);
  await snap(page, "03-sanitized-kudo");
});

test("4. only the author may edit: Go refuses Bình, Bình sees no pencil, An gets the edit form", async ({ page, browser, baseURL }) => {
  const kudoId = created.at(-1)!; // An → Bình, from step 3
  const asBinh = { Authorization: `Bearer ${bearerFor(BINH, baseURL!)}` };
  const prefill = await page.request.get(`${API_BASE_URL}/api/v1/kudos/${kudoId}/edit`, { headers: asBinh });
  expect(prefill.status()).toBe(403);
  expect((await prefill.json()).error.code).toBe("not_kudo_author");
  const save = await page.request.patch(`${API_BASE_URL}/api/v1/kudos/${kudoId}`, {
    headers: asBinh, data: { title: "Hijack", contentHtml: "<p>x</p>", hashtags: ["teamwork"], imageUploadIds: [] },
  });
  expect(save.status()).toBe(403);
  expect(sql(`select title from public.kudos where id = '${kudoId}';`)).toBe("E2E P14 nội dung an toàn");

  const binh = await browser.newContext({ storageState: { cookies: [], origins: [] }, locale: "vi-VN" });
  await signIn(binh, BINH, baseURL!);
  const binhPage = await binh.newPage();
  await binhPage.goto(`/kudos/${kudoId}`);
  await expect(binhPage.getByTestId("kudo-detail-page").getByTestId("kudo-card-detail")).toBeVisible();
  await expect(binhPage.getByTestId("kudo-edit")).toHaveCount(0);
  await snap(binhPage, "04-recipient-no-pencil");
  await binh.close();

  await page.goto(`/kudos/${kudoId}`);
  await page.getByTestId("kudo-edit").click();
  await expect(dialog(page).getByRole("heading", { name: "Chỉnh sửa bài viết của bạn" })).toBeVisible();
  await snap(page, "04-author-edit-form");
});

test("5. a named kudo edited to anonymous: Bình's notice no longer shows An", async ({ page, browser, baseURL }) => {
  await openFilledCompose(page, "E2E P14 đổi sang ẩn danh");
  const kudoId = await send(page);
  const binhNotices = async () => {
    const res = await page.request.get(`${API_BASE_URL}/api/v1/me/notifications?limit=50`, { headers: { Authorization: `Bearer ${bearerFor(BINH, baseURL!)}` } });
    expect(res.status()).toBe(200);
    return ((await res.json()) as { items: { id: string; kudoId?: string | null }[] }).items.filter((n) => n.kudoId === kudoId);
  };
  await expect.poll(async () => JSON.stringify(await binhNotices())).toContain(AN.name);

  await page.goto(`/?editKudo=${kudoId}`);
  await expect(dialog(page).getByRole("heading", { name: "Chỉnh sửa bài viết của bạn" })).toBeVisible();
  await dialog(page).getByRole("checkbox", { name: "Gửi lời cám ơn và ghi nhận ẩn danh" }).check();
  await send(page, "Lưu");
  expect(sql(`select is_anonymous from public.kudos where id = '${kudoId}';`)).toBe("t");
  const after = await binhNotices();
  expect(after.length).toBeGreaterThan(0);
  expect(JSON.stringify(after)).not.toContain(AN.name);
  expect(JSON.stringify(after)).not.toContain(AN.userId);

  const binh = await browser.newContext({ storageState: { cookies: [], origins: [] }, locale: "vi-VN" });
  await signIn(binh, BINH, baseURL!);
  const binhPage = await binh.newPage();
  await gotoWithBell(binhPage);
  await openPanel(binhPage);
  const notice = row(binhPage, after[0]!.id);
  await expect(notice).toBeVisible();
  await expect(notice).not.toContainText(AN.name);
  await snap(binhPage, "05-recipient-notice-anonymous");
  await binh.close();
});
