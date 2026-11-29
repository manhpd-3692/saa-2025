import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { evidenceFor } from "../support/checklist-evidence";
import { activeMultiplier, API_BASE_URL, bearerFor, heartTotal, signIn, sql } from "../support/gamification-fixtures";
import { deleteKudo, insertKudo } from "../support/moderation-fixtures";
import { snapshotNotices } from "../support/notification-fixtures";
import { ANONYMOUS, DEMO_SUNNER_01 as AN, DEMO_SUNNER_02 as BINH, requireState, stateOrAnonymous, USER_STATE } from "../support/test-sessions";

/**
 * Course checklist — Like Kudos (F008 heart part), phase 14 acceptance walk-through.
 *
 * Fixture: SEED_SCENARIO=live with its running x2 heart campaign (Go integration tests clear it:
 * reseed first); a fresh public kudo An → Bình inserted as the newest (top of the feed, no
 * hearts); Bình hearts it through a minted session, An is the user storage state. The kudo, the
 * boxes its hearts top up for An and both Sunners' notices are put back after the file.
 * Steps → expected:
 *   1. Bình's heart on the board card adds the campaign weight (x2) at once, with the x2 badge;
 *      the detail page, the card after a reload, the Highlight ranking and the database agree.
 *   2. PUT twice stores one heart; the card's second press (DELETE) withdraws it everywhere.
 *   3. the sender's heart is disabled with its reason and Go refuses it (403).
 *   4. a failed campaign lookup saves nothing: the control reverts and says so.
 * Evidence: plans/261109-1626-saa-2025-website/evidence/checklist/like-kudos/.
 */
test.use({ locale: "vi-VN", storageState: ANONYMOUS });
test.describe.configure({ mode: "serial" });
const snap = evidenceFor("like-kudos");
let kudoId = "";
let anBoxesBefore = 0;
let restoreNotices: Array<() => void> = [];

const card = (page: Page) => page.getByTestId("all-kudos-feed").locator(`[data-testid="kudo-card-feed"][data-kudo-id="${kudoId}"]`);
const detail = (page: Page) => page.getByTestId("kudo-detail-page");
const binhHeart = () => sql(`select coalesce(string_agg(weight || ':' || (campaign_id is not null), ','), '') from public.hearts
  where kudo_id = '${kudoId}' and user_id = '${BINH.userId}';`);
/** Top five by weighted hearts (public only, newest first on ties), as Highlight ranks them (G12). */
const rankingOracle = () =>
  sql(`select k.id from public.kudos k left join public.hearts h on h.kudo_id = k.id where k.status = 'public'
    group by k.id order by coalesce(sum(h.weight), 0) desc, max(k.created_at) desc limit 5;`).split("\n");

async function asBinh(context: BrowserContext, baseURL: string) {
  await signIn(context, BINH, baseURL);
}

test.beforeAll(() => {
  requireState(USER_STATE);
  expect(activeMultiplier(), "the live seed runs an x2 heart campaign (reseed after Go integration tests)").toBe(2);
  restoreNotices = [snapshotNotices(AN.userId), snapshotNotices(BINH.userId)];
  anBoxesBefore = Number(sql(`select coalesce(max(seq), 0) from public.secret_boxes where user_id = '${AN.userId}';`));
  kudoId = insertKudo(AN.userId, BINH.userId, `E2E P14 thả tim ${Date.now()}`);
});

test.afterAll(() => {
  sql(`delete from public.hearts where kudo_id = '${kudoId}';
    delete from public.secret_boxes where user_id = '${AN.userId}' and seq > ${anBoxesBefore};`);
  deleteKudo(kudoId);
  for (const restore of restoreNotices) restore();
});

test("1. a heart adds x2 at once and the card, detail, ranking and database agree", async ({ page, context, baseURL }) => {
  await asBinh(context, baseURL!);
  await page.goto("/kudos");
  await expect(card(page).getByTestId("heart-count")).toHaveText("0");
  await expect(card(page).getByTestId("campaign-badge")).toBeVisible();
  await card(page).getByTestId("heart-button").click();
  await expect(card(page).getByTestId("heart-count")).toHaveText("2");
  await expect(card(page).getByTestId("heart-button")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(binhHeart).toBe("2:true");
  await card(page).scrollIntoViewIfNeeded();
  await snap(page, "01-card-hearted-x2");

  await page.reload();
  await expect(card(page).getByTestId("heart-count")).toHaveText("2");
  const highlight = await page.getByTestId("highlight-section").getByTestId("kudo-card-highlight")
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-kudo-id")));
  expect(highlight).toEqual(rankingOracle());
  await page.goto(`/kudos/${kudoId}`);
  await expect(detail(page).getByTestId("heart-count")).toHaveText(String(heartTotal(kudoId)));
  await expect(detail(page).getByTestId("heart-button")).toHaveAttribute("aria-pressed", "true");
  await snap(page, "01-detail-hearted-x2");
});

test("2. PUT twice stores one heart; the second press withdraws it everywhere", async ({ page, context, request, baseURL }) => {
  const headers = { Authorization: `Bearer ${bearerFor(BINH, baseURL!)}` };
  for (let i = 0; i < 2; i++) expect((await request.put(`${API_BASE_URL}/api/v1/kudos/${kudoId}/heart`, { headers })).ok()).toBe(true);
  expect(binhHeart()).toBe("2:true");

  await asBinh(context, baseURL!);
  await page.goto("/kudos");
  await card(page).getByTestId("heart-button").click();
  await expect(card(page).getByTestId("heart-count")).toHaveText("0");
  await expect.poll(binhHeart).toBe("");
  await page.goto(`/kudos/${kudoId}`);
  await expect(detail(page).getByTestId("heart-count")).toHaveText("0");
  await expect(detail(page).getByTestId("heart-button")).toHaveAttribute("aria-pressed", "false");
  await snap(page, "02-withdrawn");
  expect((await request.delete(`${API_BASE_URL}/api/v1/kudos/${kudoId}/heart`, { headers })).ok()).toBe(true); // idempotent
});

test.describe("as the sender", () => {
  test.use({ storageState: stateOrAnonymous(USER_STATE) });

  test("3. the sender's own heart is disabled and Go refuses it", async ({ page, request, baseURL }) => {
    await page.goto(`/kudos/${kudoId}`);
    await expect(detail(page).getByTestId("heart-button")).toBeDisabled();
    await expect(detail(page).getByTestId("heart-button")).toHaveAttribute("title", "Bạn không thể thả tim cho Kudos của mình");
    await snap(page, "03-sender-heart-disabled");
    const own = await request.put(`${API_BASE_URL}/api/v1/kudos/${kudoId}/heart`, { headers: { Authorization: `Bearer ${bearerFor(AN, baseURL!)}` } });
    expect(own.status()).toBe(403);
    expect((await own.json()).error.code).toBe("cannot_heart_own_kudo");
  });
});

test("4. a failed campaign lookup saves nothing: the control reverts and says so", async ({ page, context, baseURL }) => {
  await asBinh(context, baseURL!);
  await page.goto(`/kudos/${kudoId}`);
  await page.route(`**/api/v1/kudos/${kudoId}/heart`, (route) =>
    route.fulfill({ status: 500, json: { error: { code: "campaign_lookup_failed", message: "The heart was not recorded; please retry." } } }),
  );
  await detail(page).getByTestId("heart-button").click();
  await expect(detail(page).getByRole("alert")).toHaveText("Không lưu được lượt thả tim. Vui lòng thử lại.");
  await expect(detail(page).getByTestId("heart-count")).toHaveText("0");
  await expect(detail(page).getByTestId("heart-button")).toHaveAttribute("aria-pressed", "false");
  expect(binhHeart()).toBe("");
  await snap(page, "04-campaign-failure-reverted");
});
