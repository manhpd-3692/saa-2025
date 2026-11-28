import { expect, test, type Page } from "@playwright/test";
import { requireState, stateOrAnonymous, USER_STATE } from "./support/test-sessions";

/**
 * F005 write-kudo window loading (phase 14 review W1–W3), `live` seed, as sunner01.demo. The
 * window's code (Tiptap and the form) is its own chunk: fetched only after a compose entry is
 * pointed at or focused; a failed fetch shows an error with Retry instead of doing nothing; the
 * `?editKudo=` deep link stays until the window is open; focus goes back to the first opener.
 * The window's chunk files are found by pointing at the FAB on a settled page, then aborted on a
 * fresh page load (routing also turns the browser cache off, so the abort is not bypassed).
 */
test.use({ locale: "vi-VN", storageState: stateOrAnonymous(USER_STATE) });
test.beforeEach(() => requireState(USER_STATE));

const fab = (page: Page) => page.getByTestId("fab");
const fabToggle = (page: Page) => fab(page).getByRole("button", { name: "Mở Thể lệ và Viết KUDOS" });
const dialog = (page: Page) => page.getByRole("dialog");
const loadError = (page: Page) => page.getByTestId("compose-load-error");
const isChunk = (url: string) => url.includes("/_next/static/chunks/");

/** Loads `/`, lets it settle, and returns the chunk files fetched once the FAB is pointed at. */
async function composeChunks(page: Page): Promise<string[]> {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const chunks: string[] = [];
  page.on("request", (r) => {
    if (isChunk(r.url())) chunks.push(r.url());
  });
  await page.waitForTimeout(1_500);
  expect(chunks, "nothing is fetched without intent").toEqual([]);
  await fabToggle(page).hover();
  await expect.poll(() => chunks.length, { timeout: 5_000 }).toBeGreaterThan(0);
  await page.waitForLoadState("networkidle");
  return [...chunks];
}

/** Aborts the window's chunk files from now on; returns the function that lets them through again. */
async function failChunks(page: Page, chunks: string[]) {
  const matcher = (url: URL) => chunks.includes(url.href);
  await page.route(matcher, (route) => route.abort("failed"));
  return () => page.unroute(matcher);
}

test("the window's chunk is fetched only after the FAB is pointed at (W1)", async ({ page }) => {
  expect((await composeChunks(page)).length).toBeGreaterThan(0);
});

test("a failed load shows an error with Retry; Retry opens the window and focus returns to the FAB (W2, W3)", async ({ page }) => {
  const restore = await failChunks(page, await composeChunks(page));
  await page.goto("/"); // a fresh document: the window's module is not loaded yet
  await fabToggle(page).click();
  await fab(page).getByRole("button", { name: "Viết KUDOS" }).click();
  await expect(loadError(page)).toContainText("Không mở được cửa sổ viết Kudos. Vui lòng thử lại.");
  await expect(loadError(page)).toHaveAttribute("role", "alert");
  await expect(dialog(page)).toHaveCount(0);

  await restore();
  await loadError(page).getByRole("button", { name: "Thử lại" }).click(); // focus is on Retry, not the FAB
  await expect(dialog(page).getByRole("heading", { name: "Gửi lời cám ơn và ghi nhận đến đồng đội" })).toBeVisible();
  await expect(loadError(page)).toHaveCount(0);
  await dialog(page).getByRole("button", { name: "Hủy" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(fabToggle(page)).toBeFocused(); // the first opener, kept through the failure (W3)
});

test("?editKudo= stays in the address while the window cannot load; Retry opens it and drops the parameter (W2)", async ({ page }) => {
  const restore = await failChunks(page, await composeChunks(page));
  const kudoId = "00000000-0000-4000-8000-00000000e2e0"; // the window opens before any kudo is read
  await page.goto(`/?editKudo=${kudoId}`);
  await expect(loadError(page)).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(`/?editKudo=${kudoId}`);

  await restore();
  await loadError(page).getByRole("button", { name: "Thử lại" }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(page).toHaveURL("/");
});
