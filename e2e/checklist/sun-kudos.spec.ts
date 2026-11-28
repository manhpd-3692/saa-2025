import { expect, test, type Page } from "@playwright/test";
import { accessTokenOf, API_BASE_URL, sql } from "../support/admin-report-fixtures";
import { evidenceFor } from "../support/checklist-evidence";
import { deleteKudo, insertKudo, moderationOf } from "../support/moderation-fixtures";
import { ADMIN_STATE, DEMO_SUNNER_01 as ME, DEMO_SUNNER_02, requireState, stateOrAnonymous, USER_STATE } from "../support/test-sessions";

/**
 * Course checklist — Sun* Kudos (F006 live board and View Kudo), phase 14 acceptance walk-through.
 *
 * Fixture: SEED_SCENARIO=live (30+ public kudos, the anonymous image kudo "Người kể chuyện bằng
 * dữ liệu" sunner12 → sunner13 with 3 photos); viewer = user storage state (sunner01.demo, neither
 * its sender nor its receiver); admin storage state for the Spam/Public step. Expected numbers are
 * read from the database at test time.
 * Steps → expected:
 *   1. the board loads its four blocks: Highlight 1/5, Spotlight total, ten feed cards, own stats.
 *   2. Hashtag + Phòng ban filters combine; a combination with no match shows the empty state and
 *      "Xoá bộ lọc" restores the top five.
 *   3. feed paging: a failed next page keeps the cards and offers Retry; Retry loads the next ten,
 *      newest first.
 *   4. a card opens the detail over the board and Đóng returns; a direct link opens the page.
 *   5. an anonymous kudo with images: neither the API payload nor the page carries the sender, and
 *      the signed image addresses carry no sender trace (R01).
 *   6. a kudo an admin marks Spam leaves the board; marked Public it is back (F011 FR-304, UI side).
 * Evidence: plans/261109-1626-saa-2025-website/evidence/checklist/sun-kudos/.
 */
test.use({ locale: "vi-VN", storageState: stateOrAnonymous(USER_STATE) });
test.beforeEach(() => requireState(USER_STATE));
const snap = evidenceFor("sun-kudos");
const feedCards = (page: Page) => page.getByTestId("all-kudos-feed").getByTestId("kudo-card-feed");
const position = (page: Page) => page.getByTestId("highlight-position");
const NEXT_PAGE = (url: URL) => url.pathname === "/api/v1/kudos" && url.searchParams.has("cursor");

test("1. the board opens with Highlight, Spotlight, the feed and the sidebar filled", async ({ page }) => {
  await page.goto("/kudos");
  await expect(position(page)).toHaveAttribute("aria-label", "Kudos 1 trên 5");
  await expect(page.getByTestId("spotlight-total")).toHaveText(`${sql(`select count(*) from public.kudos where status = 'public';`)} KUDOS`);
  await expect(feedCards(page)).toHaveCount(10);
  const received = sql(`select count(*) from public.kudos where receiver_id = '${ME.userId}' and status = 'public';`);
  await expect(page.getByTestId("board-sidebar").locator("dl > div").filter({ hasText: "Số Kudos bạn nhận được:" }).locator("dd")).toHaveText(received);
  await snap(page, "01-board-top");
  await snap(page, "01-board-full", true);
});

test("2. filters combine; no match shows the empty state and clearing restores the top five", async ({ page }) => {
  await page.goto("/kudos");
  const [tag, unit] = sql(`select h.name || '|' || u.code from public.hashtags h cross join public.units u
    where exists (select 1 from public.kudo_hashtags kh join public.kudos k on k.id = kh.kudo_id and k.status = 'public' where kh.hashtag_id = h.id)
      and not exists (select 1 from public.kudo_hashtags kh join public.kudos k on k.id = kh.kudo_id join public.users r on r.id = k.receiver_id
        where kh.hashtag_id = h.id and k.status = 'public' and r.unit_id = u.id) order by h.name, u.code limit 1;`).split("|");
  await page.getByTestId("filter-hashtag").getByRole("button").click();
  await page.getByRole("menuitemradio", { name: `#${tag}` }).click();
  await expect(page.getByTestId("filter-hashtag").getByRole("button")).toHaveAccessibleName(`Hashtag: #${tag}`);
  for (const card of await page.getByTestId("highlight-section").getByTestId("kudo-card-highlight").all()) {
    await expect(card.getByTestId("hashtag-group")).toContainText(`#${tag}`);
  }
  await page.getByTestId("filter-unit").getByRole("button").click();
  await page.getByRole("menuitemradio", { name: unit, exact: true }).click();
  await expect(page.getByText("Chưa có Kudos nào phù hợp.")).toBeVisible();
  await page.getByTestId("highlight-section").scrollIntoViewIfNeeded();
  await snap(page, "02-filters-empty-state");
  await page.getByRole("button", { name: "Xoá bộ lọc" }).click();
  await expect(position(page)).toHaveAttribute("aria-label", "Kudos 1 trên 5");
});

test("3. a failed next page keeps the cards with Retry; Retry loads the next ten newest first", async ({ page }) => {
  await page.goto("/kudos");
  await expect(feedCards(page)).toHaveCount(10);
  await page.route(NEXT_PAGE, (route) => route.abort("failed"));
  await page.getByTestId("feed-sentinel").scrollIntoViewIfNeeded();
  await expect(page.getByText("Không tải được thêm Kudos.")).toBeVisible();
  await expect(feedCards(page)).toHaveCount(10);
  await snap(page, "03-feed-page-failed-retry");
  await page.unroute(NEXT_PAGE);
  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(feedCards(page)).toHaveCount(20);
  const ids = await feedCards(page).evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-kudo-id")));
  expect(ids).toEqual(sql(`select id from public.kudos where status = 'public' order by created_at desc, id desc limit 20;`).split("\n"));
});

test("4. a card opens the detail over the board; a direct link opens the page", async ({ page }) => {
  await page.goto("/kudos");
  const first = feedCards(page).first();
  const id = await first.getAttribute("data-kudo-id");
  await first.getByRole("link", { name: /^Xem Kudos: / }).click();
  await expect(page).toHaveURL(`/kudos/${id}`);
  await expect(page.getByRole("dialog").getByTestId("kudo-card-detail")).toHaveAttribute("data-kudo-id", id!);
  await snap(page, "04-detail-overlay");
  await page.getByRole("dialog").getByRole("button", { name: "Đóng" }).click();
  await expect(page).toHaveURL("/kudos");
  await page.goto(`/kudos/${id}`);
  await expect(page.getByTestId("kudo-detail-page").getByTestId("kudo-card-detail")).toHaveAttribute("data-kudo-id", id!);
  await snap(page, "04-detail-page");
});

test("5. an anonymous kudo with images carries no sender trace in the API payload or the page", async ({ page, context, baseURL }) => {
  const [kudoId, senderId, senderName, senderEmail] = sql(`select k.id || '|' || s.id || '|' || s.name || '|' || s.email
    from public.kudos k join public.users s on s.id = k.sender_id where k.title = 'Người kể chuyện bằng dữ liệu' and k.is_anonymous;`).split("|");
  const traces = [senderId, senderName, senderEmail, senderEmail.split("@")[0]];
  const token = await accessTokenOf(context, baseURL!);
  const response = await page.request.get(`${API_BASE_URL}/api/v1/kudos/${kudoId}`, { headers: { Authorization: `Bearer ${token}` } });
  expect(response.status()).toBe(200);
  const payload = await response.text();
  for (const trace of traces) expect(payload, trace).not.toContain(trace);
  const images = ((JSON.parse(payload) as { images?: { url: string }[] }).images ?? []).map((img) => img.url);
  expect(images).toHaveLength(3);
  for (const url of images) expect(url).toContain("/storage/v1/object/sign/kudo-images/");

  await page.goto(`/kudos/${kudoId}`);
  const card = page.getByTestId("kudo-detail-page").getByTestId("kudo-card-detail");
  await expect(card.getByTestId("anonymous-sender")).toContainText("Ẩn danh");
  await expect(card.locator("img[src*='kudo-images']")).toHaveCount(3);
  const html = await page.content();
  for (const trace of traces) expect(html, trace).not.toContain(trace);
  await snap(page, "05-anonymous-kudo-with-images");
});

test.describe("6. moderation", () => {
  test.use({ storageState: stateOrAnonymous(ADMIN_STATE) });

  test("a kudo marked Spam leaves the board; marked Public it is back", async ({ page, context, baseURL }) => {
    requireState(ADMIN_STATE);
    const title = `E2E P14 checklist ${Date.now()}`;
    const id = insertKudo(ME.userId, DEMO_SUNNER_02.userId, title);
    try {
      const token = await accessTokenOf(context, baseURL!);
      const decide = async (decision: "spam" | "public") => {
        const version = Number(moderationOf(id).split("|")[1]);
        const res = await page.request.post(`${API_BASE_URL}/api/v1/admin/kudos/${id}/${decision}`, {
          headers: { Authorization: `Bearer ${token}` },
          data: { expectedVersion: version },
        });
        expect(res.status(), await res.text()).toBe(200);
      };
      const onBoard = (page: Page) => page.getByTestId("all-kudos-feed").locator(`[data-testid="kudo-card-feed"][data-kudo-id="${id}"]`);
      await page.goto("/kudos");
      await expect(onBoard(page)).toHaveCount(1); // the newest kudo leads the feed
      await decide("spam");
      await page.reload();
      await expect(feedCards(page)).toHaveCount(10);
      await expect(onBoard(page)).toHaveCount(0);
      await decide("public");
      await page.reload();
      await expect(onBoard(page)).toHaveCount(1);
      await onBoard(page).scrollIntoViewIfNeeded();
      await snap(page, "06-public-again-on-board");
    } finally {
      deleteKudo(id);
    }
  });
});
