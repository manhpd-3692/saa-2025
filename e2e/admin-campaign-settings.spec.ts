import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { accessTokenOf, API_BASE_URL, sql, vnToday } from "./support/admin-report-fixtures";
import {
  campaignIdsNamed, campaignListIds, campaignSnapshotExists, deleteCampaignRow, deleteFixtureCampaigns, FIXTURE_PREFIX, insertCampaign,
  restoreCampaignSnapshot, row, rowAction, rowIds, rows, SNAPSHOT, stallCampaignsRead, storedCampaign, withNoCampaigns,
} from "./support/campaign-fixtures";
import { ADMIN_EMAIL } from "./support/moderation-fixtures";
import { heartTotal, kudoByTitle, signIn } from "./support/gamification-fixtures";
import { ADMIN_STATE, DEMO_SUNNER_02 as BINH, requireState, stateOrAnonymous, USER_STATE } from "./support/test-sessions";

/**
 * F012 admin campaign settings (phase 13) against the running stack, `live` seed, signed in as
 * `saa.admin.e2e`, Vietnamese. Covers screen-tracker rows 72–80: FR-002, FR-101..103, FR-201..203,
 * FR-401..405, FR-601, BR-001..007, DEC-001, DEC-002, SC-001, SC-003, SC-004 (browser side),
 * SC-005, SC-006 (stored instant), SC-007, SC-008. Expected rows come from the database at test
 * time. Fixture campaigns are named "E2E P13 …", dated 2030/2031 (never running) and removed after
 * each test; only the Like Kudos cross-check runs one now, for its own duration. Validation of
 * hand-built requests, the authz matrix and the exclusive end are proven in full by Go.
 */
test.use({ locale: "vi-VN", storageState: stateOrAnonymous(ADMIN_STATE) });
test.beforeAll(() => restoreCampaignSnapshot({ onlyIntoEmptyTable: true })); // a killed earlier run's empty-list snapshot
test.afterEach(() => deleteFixtureCampaigns());

const VI_COLUMNS = ["ID", "Tên", "Thời gian", "Thao tác"];
const form = (page: Page) => page.getByTestId("campaign-form");
const field = (page: Page, id: "name" | "start" | "end" | "multiplier") => form(page).locator(`#campaign-${id}`);
const fieldError = (page: Page, id: "name" | "start" | "end" | "multiplier") => page.getByTestId(`campaign-${id}-error`);
const submit = (page: Page) => form(page).getByTestId("campaign-form-submit");
const times = (page: Page, id: string) => row(page, id).getByTestId("campaign-time").locator("time");
/** "DD/MM/YYYY - HH:mm" of a `YYYY-MM-DD` day and a time. */
const shown = (day: string, time: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)} - ${time}`;

/** An instant `minutes` from now as the form shows it in Vietnam time. */
function vnShownIn(minutes: number): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(Date.now() + minutes * 60_000))
      .map((part) => [part.type, part.value]),
  );
  return `${p.day}/${p.month}/${p.year} - ${p.hour}:${p.minute}`;
}

async function fillForm(page: Page, values: Partial<Record<"name" | "start" | "end" | "multiplier", string>>) {
  for (const [key, value] of Object.entries(values) as ["name" | "start" | "end" | "multiplier", string][]) await field(page, key).fill(value);
}

test.describe("Setting list (rows 72, 77)", () => {
  test("lists every campaign newest start first: ID, name with its x{n} tag and hover hint, both times in Vietnam time, ⋯ with Edit and Delete (FR-101, FR-102, FR-405, SC-001, SC-008)", async ({ page }) => {
    requireState(ADMIN_STATE);
    const later = insertCampaign("Hệ số x3 sau", "2031-01-10 09:05", "2031-01-11 18:30", 3);
    const earlier = insertCampaign("Sớm hơn", "2030-12-23 10:00", "2030-12-24 10:00", 5);
    await page.goto("/admin/settings");
    const nav = page.getByRole("navigation", { name: "Điều hướng quản trị" });
    await expect(nav.locator('[aria-current="page"]')).toHaveText(["Cài đặt"]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cài đặt");
    await expect(page.getByTestId("add-campaign")).toHaveText("Thêm campaign");
    await expect(page.getByTestId("campaign-table").locator("thead th")).toHaveText(VI_COLUMNS);
    await expect(row(page, earlier)).toBeVisible();
    const ids = await rowIds(page);
    expect(ids).toEqual(campaignListIds());
    expect(ids.indexOf(later)).toBeLessThan(ids.indexOf(earlier));

    // Figma 820:10492 column grid at 1440 px: ID 60 (x 80), Name 480 (x 140), Actions 80 (x 1280).
    const headerBoxes = await page.getByTestId("campaign-table").locator("thead th")
      .evaluateAll((ths) => ths.map((th) => { const r = th.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.width)]; }));
    expect(headerBoxes).toEqual([[80, 60], [140, 480], [620, 660], [1280, 80]]);
    const x3 = row(page, later);
    await expect(x3.locator("td").first()).toHaveText(later.slice(0, 8));
    await expect(x3.getByTestId("campaign-id")).toHaveAttribute("title", later);
    expect((await x3.getByTestId("campaign-id").boundingBox())!.width).toBeLessThanOrEqual(58); // the 8 characters fit
    await expect(x3.getByTestId("campaign-name")).toHaveText(`${FIXTURE_PREFIX}Hệ số x3 sau`);
    await expect(x3.getByTestId("campaign-multiplier")).toHaveText("x3");
    await expect(times(page, later)).toHaveText(["10/01/2031 - 09:05", "11/01/2031 - 18:30"]);
    const hint = x3.getByTestId("campaign-multiplier-hint");
    await expect(hint).toBeHidden();
    await x3.getByTestId("campaign-name").hover();
    await expect(hint).toBeVisible();
    await expect(hint).toHaveText("Hệ số tim x3");

    const trigger = x3.getByTestId("campaign-actions");
    await expect(trigger).toHaveAccessibleName(`Thao tác cho ${FIXTURE_PREFIX}Hệ số x3 sau`);
    await trigger.click();
    await expect(x3.getByRole("menuitem")).toHaveText(["Sửa", "Xoá"]);
    const menuBox = (await x3.getByRole("menu").boundingBox())!;
    expect([menuBox.width, menuBox.height]).toEqual([163, 124]); // Figma 820:11429
    await expect(x3.getByRole("menuitem").first()).toBeFocused();
    // Menu keyboard model: ArrowDown / ArrowUp move between Edit and Delete and wrap at both ends.
    const [edit, del] = [x3.getByRole("menuitem").nth(0), x3.getByRole("menuitem").nth(1)];
    for (const [key, focused] of [["ArrowDown", del], ["ArrowUp", edit], ["ArrowUp", del], ["ArrowDown", edit]] as const) {
      await page.keyboard.press(key);
      await expect(focused, key).toBeFocused();
    }
    await page.keyboard.press("Escape");
    await expect(x3.getByRole("menu")).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("with no campaign the empty message shows and Add Campaign still opens the form; a stalled read shows the error with Retry (FR-103, DEC-001)", async ({ page }) => {
    requireState(ADMIN_STATE);
    await withNoCampaigns(async () => {
      await page.goto("/admin/settings");
      await expect(page.getByTestId("campaigns-empty")).toHaveText("Chưa có campaign nào.");
      await expect(rows(page)).toHaveCount(0);
      await page.getByTestId("add-campaign").click();
      await expect(form(page)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(form(page)).toHaveCount(0);
    });

    const stall = await stallCampaignsRead(9);
    await page.goto("/admin/settings");
    await expect(page.getByRole("alert").filter({ hasText: "Thử lại" })).toContainText("Không tải được dữ liệu. Vui lòng thử lại.");
    await expect(page.getByTestId("campaign-table")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Điều hướng quản trị" }).getByRole("link")).toHaveCount(4);
    await expect(page.getByTestId("add-campaign")).toBeVisible();
    await stall.released;
    await page.getByRole("button", { name: "Thử lại" }).click();
    await expect(page.getByTestId("campaign-table")).toBeVisible();
  });
});

test.describe("Add and Edit form (rows 73–75)", () => {
  test("Add opens empty with multiplier 2; every wrong field is marked and nothing is saved; a valid save (double click) stores one row in Vietnam time and shows it without a reload (FR-201, FR-401, FR-402, BR-001..BR-003, BR-007, SC-002, SC-003, SC-006)", async ({ page }) => {
    requireState(ADMIN_STATE);
    const before = campaignListIds().length;
    await page.goto("/admin/settings");
    await page.getByTestId("add-campaign").click();
    await expect(form(page)).toHaveAccessibleName("Thêm campaign");
    await expect(field(page, "name")).toBeFocused();
    for (const [id, label, value] of [["name", "Tên campaign", ""], ["start", "Ngày bắt đầu", ""], ["end", "Ngày kết thúc", ""], ["multiplier", "Hệ số tim", "2"]] as const) {
      await expect(field(page, id)).toHaveAccessibleName(label);
      await expect(field(page, id)).toHaveValue(value);
    }
    await expect(submit(page)).toHaveText("Thêm campaign");

    await submit(page).click();
    await expect(fieldError(page, "name")).toHaveText("Nhập tên campaign.");
    await expect(fieldError(page, "start")).toHaveText("Chọn ngày và giờ bắt đầu.");
    await expect(fieldError(page, "end")).toHaveText("Chọn ngày và giờ kết thúc.");
    await expect(fieldError(page, "multiplier")).toHaveCount(0);
    await expect(field(page, "name")).toBeFocused();
    await expect(field(page, "name")).toHaveAttribute("aria-invalid", "true");

    await fillForm(page, { name: "x".repeat(101), start: "24/12/2030 - 10:00", end: "23/12/2030 - 10:00", multiplier: "11" });
    await submit(page).click();
    await expect(fieldError(page, "name")).toHaveText("Tên quá dài (tối đa 100 ký tự).");
    await expect(fieldError(page, "start")).toHaveCount(0);
    await expect(fieldError(page, "end")).toHaveText("Thời điểm kết thúc phải sau thời điểm bắt đầu.");
    await expect(fieldError(page, "multiplier")).toHaveText("Nhập số nguyên từ 2 đến 10.");
    await field(page, "multiplier").fill("2.5");
    await expect(fieldError(page, "multiplier")).toHaveCount(0); // editing a field clears its message
    // A typed but impossible date-time says it is not valid, not "choose one" (verify F-C).
    await fillForm(page, { start: "31/02/2030 - 10:00", end: "32/13/2030 - 99:99" });
    await submit(page).click();
    await expect(fieldError(page, "multiplier")).toHaveText("Nhập số nguyên từ 2 đến 10.");
    await expect(fieldError(page, "start")).toHaveText("Ngày giờ không hợp lệ (DD/MM/YYYY - HH:mm).");
    await expect(fieldError(page, "end")).toHaveText("Ngày giờ không hợp lệ (DD/MM/YYYY - HH:mm).");
    await expect(field(page, "end")).toHaveAttribute("aria-invalid", "true");
    expect(campaignListIds()).toHaveLength(before);

    await fillForm(page, { name: `  ${FIXTURE_PREFIX}Campaign x2 heart  `, start: "23/12/2030 - 10:00", end: "24/12/2030 - 10:00", multiplier: "2" });
    await submit(page).dblclick();
    await expect(form(page)).toHaveCount(0);
    await expect.poll(() => campaignIdsNamed("Campaign x2 heart")).toHaveLength(1);
    const [id] = campaignIdsNamed("Campaign x2 heart");
    expect(storedCampaign(id)).toBe(`${FIXTURE_PREFIX}Campaign x2 heart|2030-12-23 10:00|2030-12-24 10:00|2`);
    expect(sql(`select to_char(starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI') from public.campaigns where id = '${id}';`)).toBe("2030-12-23T03:00");
    await expect(row(page, id).getByTestId("campaign-name")).toHaveText(`${FIXTURE_PREFIX}Campaign x2 heart`);
    await expect(row(page, id).getByTestId("campaign-multiplier")).toHaveText("x2");
    await expect(times(page, id)).toHaveText(["23/12/2030 - 10:00", "24/12/2030 - 10:00"]);
    expect(await rowIds(page)).toEqual(campaignListIds());
    await expect(page.getByTestId("add-campaign")).toBeFocused();
  });

  test("a failed save keeps the form open with the typed values and says so; saving again works (E10, SM-001)", async ({ page }) => {
    requireState(ADMIN_STATE);
    await page.goto("/admin/settings");
    await page.getByTestId("add-campaign").click();
    await fillForm(page, { name: `${FIXTURE_PREFIX}Retry save`, start: "01/03/2031 - 08:00", end: "02/03/2031 - 08:00", multiplier: "4" });
    await page.route("**/api/v1/admin/campaigns", (route) => route.abort());
    await submit(page).click();
    await expect(form(page).getByTestId("campaign-form-failed")).toHaveText("Không lưu được. Vui lòng thử lại.");
    await expect(field(page, "name")).toHaveValue(`${FIXTURE_PREFIX}Retry save`);
    await expect(field(page, "multiplier")).toHaveValue("4");
    expect(campaignIdsNamed("Retry save")).toHaveLength(0);
    await page.unroute("**/api/v1/admin/campaigns");
    await submit(page).click();
    await expect(form(page)).toHaveCount(0);
    const [id] = campaignIdsNamed("Retry save");
    await expect(row(page, id).getByTestId("campaign-multiplier")).toHaveText("x4");
  });

  test("Edit opens filled; Escape on a changed form discards it; a changed end saves and the row shows it (FR-202, FR-401, FR-403, US003, SC-003)", async ({ page }) => {
    requireState(ADMIN_STATE);
    const id = insertCampaign("Gia hạn", "2030-12-23 10:00", "2030-12-24 10:00", 3);
    const before = storedCampaign(id);
    await page.goto("/admin/settings");
    await rowAction(page, id, "Sửa");
    await expect(form(page)).toHaveAccessibleName("Sửa campaign");
    await expect(field(page, "name")).toHaveValue(`${FIXTURE_PREFIX}Gia hạn`);
    await expect(field(page, "start")).toHaveValue("23/12/2030 - 10:00");
    await expect(field(page, "end")).toHaveValue("24/12/2030 - 10:00");
    await expect(field(page, "multiplier")).toHaveValue("3");
    await expect(submit(page)).toHaveText("Lưu campaign");

    await field(page, "end").fill("25/12/2030 - 10:00");
    // Escape, read back in the same task: focus is already on the row's ⋯, never on the page body.
    const focusedAfterEscape = await page.evaluate(() => {
      document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      return document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName;
    });
    expect(focusedAfterEscape).toBe("campaign-actions");
    await expect(form(page)).toHaveCount(0);
    await expect(row(page, id).getByTestId("campaign-actions")).toBeFocused();
    expect(storedCampaign(id)).toBe(before);
    await rowAction(page, id, "Sửa");
    await expect(field(page, "end")).toHaveValue("24/12/2030 - 10:00");
    await field(page, "name").fill("Bỏ qua");
    await form(page).getByRole("button", { name: "Hủy" }).click(); // Cancel discards too
    await expect(form(page)).toHaveCount(0);
    await rowAction(page, id, "Sửa");
    await field(page, "multiplier").fill("9");
    await form(page).getByRole("button", { name: "Đóng" }).click(); // and so does the close icon
    await expect(form(page)).toHaveCount(0);
    expect(storedCampaign(id)).toBe(before);

    await rowAction(page, id, "Sửa");
    await fillForm(page, { end: "25/12/2030 - 10:00", multiplier: "4" });
    await submit(page).click();
    await expect(form(page)).toHaveCount(0);
    await expect(times(page, id)).toHaveText(["23/12/2030 - 10:00", "25/12/2030 - 10:00"]);
    await expect(row(page, id).getByTestId("campaign-multiplier")).toHaveText("x4");
    expect(storedCampaign(id)).toBe(`${FIXTURE_PREFIX}Gia hạn|2030-12-23 10:00|2030-12-25 10:00|4`);
  });
});

test.describe("Date-time picker (rows 78–80)", () => {
  test("a day is picked on the calendar and the time in the columns; an end day before the start is disabled; Escape closes the picker, then the form, saving nothing (FR-203, FR-403, BR-002, BR-007)", async ({ page }) => {
    requireState(ADMIN_STATE);
    const before = campaignListIds().length;
    const today = vnToday();
    const nextYear = `${Number(today.slice(0, 4)) + 1}-${today.slice(5, 7)}`;
    const month = `Tháng ${Number(today.slice(5, 7))}`;
    await page.goto("/admin/settings");
    await page.getByTestId("add-campaign").click();
    await field(page, "name").fill(`${FIXTURE_PREFIX}Picker`);

    await field(page, "start").click();
    const start = page.getByRole("dialog", { name: "Chọn ngày và giờ bắt đầu" });
    await expect(start.getByTestId("calendar-month")).toHaveText(`${month} ${today.slice(0, 4)}`);
    await expect(start.getByTestId("picker-time")).toHaveText("--:--");
    await start.getByRole("button", { name: "Năm sau" }).click();
    await start.getByRole("button", { name: `${nextYear}-15` }).click();
    await start.getByRole("group", { name: "Giờ" }).getByRole("button", { name: "10", exact: true }).click();
    await start.getByRole("group", { name: "Phút" }).getByRole("button", { name: "30", exact: true }).click();
    await expect(field(page, "start")).toHaveValue(shown(`${nextYear}-15`, "10:30"));
    await expect(start.getByTestId("picker-time")).toHaveText("10:30");
    await expect(start.getByRole("button", { name: `${nextYear}-15` })).toHaveAttribute("aria-pressed", "true");
    await start.getByRole("button", { name: "Chọn" }).click();
    await expect(start).toHaveCount(0);
    await expect(field(page, "start")).toBeFocused();

    await form(page).getByRole("button", { name: "Mở lịch: Ngày kết thúc" }).click();
    const end = page.getByRole("dialog", { name: "Chọn ngày và giờ kết thúc" });
    await expect(end.getByTestId("calendar-month")).toHaveText(`${month} ${Number(today.slice(0, 4)) + 1}`);
    await expect(end.getByRole("button", { name: `${nextYear}-14` })).toBeDisabled();
    await expect(end.getByRole("button", { name: `${nextYear}-15` })).toBeEnabled();
    await expect(end.getByRole("button", { name: "Hôm nay" })).toBeDisabled();
    await end.getByRole("button", { name: `${nextYear}-16` }).click();
    await expect(field(page, "end")).toHaveValue(shown(`${nextYear}-16`, "23:59"));

    await page.keyboard.press("Escape"); // the picker first
    await expect(end).toHaveCount(0);
    await expect(form(page)).toBeVisible();
    await page.keyboard.press("Escape"); // then the form, discarding what was typed
    await expect(form(page)).toHaveCount(0);
    expect(campaignListIds()).toHaveLength(before);

    await page.getByTestId("add-campaign").click();
    await expect(field(page, "name")).toHaveValue("");
    await field(page, "start").click();
    await page.getByRole("dialog", { name: "Chọn ngày và giờ bắt đầu" }).getByRole("button", { name: "Hôm nay" }).click();
    await expect(field(page, "start")).toHaveValue(shown(today, "00:00"));
  });
});

test.describe("Delete (row 76)", () => {
  test("the popup names the campaign; Cancel and Escape keep it; a failed delete keeps it and says so; Confirm removes it (FR-404, US004, E13)", async ({ page }) => {
    requireState(ADMIN_STATE);
    const id = insertCampaign("Campaign x2 heart release landing page", "2030-12-23 10:00", "2030-12-24 10:00", 2);
    await page.goto("/admin/settings");
    await rowAction(page, id, "Xoá");
    const dialog = page.getByRole("alertdialog", { name: "Xoá campaign" });
    await expect(dialog).toContainText("Bạn có chắc chắn muốn xoá campaign");
    await expect(dialog.getByTestId("delete-campaign-name")).toHaveText(`${FIXTURE_PREFIX}Campaign x2 heart release landing page`);
    await expect(dialog.getByRole("button", { name: "Hủy" })).toBeFocused();
    await dialog.getByRole("button", { name: "Hủy" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row(page, id).getByTestId("campaign-actions")).toBeFocused();
    await rowAction(page, id, "Xoá");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(row(page, id)).toBeVisible();

    await rowAction(page, id, "Xoá");
    await page.route(`**/api/v1/admin/campaigns/${id}`, (route) => (route.request().method() === "DELETE" ? route.abort() : route.continue()));
    await dialog.getByTestId("delete-campaign-confirm").click();
    await expect(dialog.getByTestId("delete-campaign-failed")).toHaveText("Không xoá được, vui lòng thử lại.");
    await expect(dialog).toBeVisible();
    expect(storedCampaign(id)).not.toBe("");
    await page.unroute(`**/api/v1/admin/campaigns/${id}`);
    await dialog.getByTestId("delete-campaign-confirm").click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId("add-campaign")).toBeFocused(); // the row goes, so focus lands on Add Campaign
    await expect(row(page, id)).toHaveCount(0);
    expect(storedCampaign(id)).toBe("");
  });

  test("a campaign another admin deleted meanwhile: saving its edit or confirming its delete says it no longer exists and refreshes the list (DEC-002, SC-007)", async ({ page }) => {
    requireState(ADMIN_STATE);
    const edited = insertCampaign("Xoá khi đang sửa", "2030-12-23 10:00", "2030-12-24 10:00", 2);
    const removed = insertCampaign("Xoá khi đang xoá", "2030-12-25 10:00", "2030-12-26 10:00", 2);
    await page.goto("/admin/settings");
    await rowAction(page, edited, "Sửa");
    deleteCampaignRow(edited);
    await submit(page).click();
    await expect(form(page)).toHaveCount(0);
    await expect(page.getByTestId("campaign-gone")).toHaveText("Campaign này không còn tồn tại.");
    await expect(row(page, edited)).toHaveCount(0);

    await rowAction(page, removed, "Xoá");
    await expect(page.getByTestId("campaign-gone")).toHaveCount(0);
    deleteCampaignRow(removed);
    await page.getByTestId("delete-campaign-confirm").click();
    await expect(page.getByTestId("delete-campaign-dialog")).toHaveCount(0);
    await expect(page.getByTestId("campaign-gone")).toHaveText("Campaign này không còn tồn tại.");
    await expect(row(page, removed)).toHaveCount(0);
  });
});

test.describe("Like Kudos cross-check", () => {
  test("a x3 campaign added in the form weighs a new heart 3 on the kudo; editing and deleting it keeps that heart at 3 (F008 BR-004, BR-005, SC-005)", async ({ page, browser, baseURL }) => {
    requireState(ADMIN_STATE);
    const kudoId = kudoByTitle("Người đồng đội tận tâm"); // An → Bình: Bình may heart it
    const binhHeart = () =>
      sql(`select coalesce(string_agg(weight || ':' || coalesce(campaign_id::text, 'null'), ','), '') from public.hearts where kudo_id = '${kudoId}' and user_id = '${BINH.userId}';`);
    sql(`delete from public.hearts where kudo_id = '${kudoId}' and user_id = '${BINH.userId}';`);
    const binh = await browser.newContext({ locale: "vi-VN", viewport: { width: 1440, height: 1024 } });
    try {
      await page.goto("/admin/settings");
      await page.getByTestId("add-campaign").click();
      await fillForm(page, { name: `${FIXTURE_PREFIX}x3 đang chạy`, start: vnShownIn(-60), end: vnShownIn(60), multiplier: "3" });
      await submit(page).click();
      await expect(form(page)).toHaveCount(0);
      const [campaignId] = campaignIdsNamed("x3 đang chạy");
      await expect(row(page, campaignId)).toBeVisible();

      const before = heartTotal(kudoId);
      await signIn(binh, BINH, baseURL!);
      const kudo = await binh.newPage();
      await kudo.goto(`/kudos/${kudoId}`);
      const count = kudo.getByTestId("kudo-detail-page").getByTestId("heart-count");
      await expect(count).toHaveText(String(before));
      await kudo.getByTestId("kudo-detail-page").getByTestId("heart-button").click();
      await expect(count).toHaveText(String(before + 3));
      await expect.poll(binhHeart).toBe(`3:${campaignId}`);

      await rowAction(page, campaignId, "Sửa");
      await field(page, "multiplier").fill("5");
      await submit(page).click();
      await expect(row(page, campaignId).getByTestId("campaign-multiplier")).toHaveText("x5");
      expect(binhHeart()).toBe(`3:${campaignId}`);

      await rowAction(page, campaignId, "Xoá");
      await page.getByTestId("delete-campaign-confirm").click();
      await expect(row(page, campaignId)).toHaveCount(0);
      expect(binhHeart()).toBe("3:null");
      expect(heartTotal(kudoId)).toBe(before + 3);
      await kudo.reload();
      await expect(count).toHaveText(String(before + 3));
    } finally {
      await binh.close();
      sql(`delete from public.hearts where kudo_id = '${kudoId}' and user_id = '${BINH.userId}';`);
    }
  });
});

test.describe("empty-list snapshot safety (review R1)", () => {
  test("a left-over snapshot restores only rows whose author and heart still exist, and one that cannot be read is dropped instead of wedging later runs", () => {
    const kept = randomUUID();
    const orphan = randomUUID();
    const unlinkedHeart = sql(`select id from public.hearts where campaign_id is null order by id limit 1;`);
    // As a killed run leaves it, but taken before a reseed that removed one author and one heart.
    sql(`begin;
      create schema ${SNAPSHOT};
      create table ${SNAPSHOT}.campaigns as select id, name, starts_at, ends_at, multiplier, created_by, created_at, updated_at from public.campaigns where false;
      insert into ${SNAPSHOT}.campaigns (id, name, starts_at, ends_at, multiplier, created_by, created_at, updated_at) values
        ('${kept}', '${FIXTURE_PREFIX}snapshot kept', '2031-03-01 00:00+07', '2031-03-02 00:00+07', 2, (select id from public.users where email = '${ADMIN_EMAIL}'), now(), now()),
        ('${orphan}', '${FIXTURE_PREFIX}snapshot orphan', '2031-03-01 00:00+07', '2031-03-02 00:00+07', 2, gen_random_uuid(), now(), now());
      create table ${SNAPSHOT}.heart_links as select id, campaign_id from public.hearts where false;
      insert into ${SNAPSHOT}.heart_links (id, campaign_id) values ('${unlinkedHeart}', '${orphan}'), (gen_random_uuid(), '${kept}');
      commit;`);
    restoreCampaignSnapshot({ onlyIntoEmptyTable: false });
    expect(storedCampaign(kept)).toBe(`${FIXTURE_PREFIX}snapshot kept|2031-03-01 00:00|2031-03-02 00:00|2`);
    expect(storedCampaign(orphan)).toBe("");
    expect(sql(`select coalesce(campaign_id::text, 'null') from public.hearts where id = '${unlinkedHeart}';`)).toBe("null");
    expect(campaignSnapshotExists()).toBe(false);

    const before = campaignListIds();
    sql(`create schema ${SNAPSHOT}; create table ${SNAPSHOT}.campaigns (id uuid);`); // unreadable: columns missing
    expect(() => restoreCampaignSnapshot({ onlyIntoEmptyTable: false })).not.toThrow();
    expect(campaignSnapshotExists()).toBe(false);
    expect(campaignListIds()).toEqual(before);
  });
});

test.describe("language and access", () => {
  test("the page, menu, form and popup follow the chosen language (FR-002)", async ({ page, context, baseURL }) => {
    requireState(ADMIN_STATE);
    const id = insertCampaign("Language", "2030-12-23 10:00", "2030-12-24 10:00", 2);
    await context.addCookies([{ name: "saa_locale", value: "en", url: baseURL! }]);
    await page.goto("/admin/settings");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Setting");
    await expect(page.getByTestId("add-campaign")).toHaveText("Add Campaign");
    await expect(page.getByTestId("campaign-table").locator("thead th")).toHaveText(["ID", "Name", "Time", "Actions"]);
    await row(page, id).getByTestId("campaign-name").hover();
    await expect(row(page, id).getByTestId("campaign-multiplier-hint")).toHaveText("Heart multiplier x2");

    await rowAction(page, id, "Edit");
    await expect(form(page)).toHaveAccessibleName("Edit Campaign");
    for (const [key, label] of [["name", "Campaign Name"], ["start", "Start Date"], ["end", "End Date"], ["multiplier", "Heart multiplier"]] as const) {
      await expect(field(page, key)).toHaveAccessibleName(label);
    }
    await expect(submit(page)).toHaveText("Save Campaign");
    await field(page, "name").fill("");
    await field(page, "start").fill("32/13/2030 - 99:99");
    await submit(page).click();
    await expect(fieldError(page, "name")).toHaveText("Enter a campaign name.");
    await expect(fieldError(page, "start")).toHaveText("Not a valid date and time (DD/MM/YYYY - HH:mm).");
    await form(page).getByRole("button", { name: "Cancel" }).click();

    await rowAction(page, id, "Delete");
    const dialog = page.getByRole("alertdialog", { name: "Delete Campaign" });
    await expect(dialog).toContainText("Are you sure you want to delete the campaign");
    await expect(dialog.getByRole("button")).toHaveText(["Delete", "Cancel"]);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    expect(storedCampaign(id)).not.toBe("");
  });

  test.describe("as a Sunner without the admin role", () => {
    test.use({ storageState: stateOrAnonymous(USER_STATE) });
    test("the page is Forbidden and every campaign endpoint answers 403, or 401 without a token, changing nothing (FR-601, BR-006, SC-004)", async ({ page, context, baseURL, request }) => {
      requireState(USER_STATE);
      const id = insertCampaign("Không được sửa", "2030-12-23 10:00", "2030-12-24 10:00", 2);
      const before = storedCampaign(id);
      await page.goto("/admin/settings");
      await expect(page.getByTestId("forbidden-page")).toBeVisible();
      await expect(page.getByTestId("campaign-table")).toHaveCount(0);
      const token = await accessTokenOf(context, baseURL!);
      const body = { name: `${FIXTURE_PREFIX}hijack`, startsAt: "2030-12-23T10:00", endsAt: "2030-12-25T10:00", multiplier: 9 };
      const calls: [string, string, unknown][] = [
        ["GET", "/api/v1/admin/campaigns", undefined],
        ["POST", "/api/v1/admin/campaigns", body],
        ["PATCH", `/api/v1/admin/campaigns/${id}`, body],
        ["DELETE", `/api/v1/admin/campaigns/${id}`, undefined],
      ];
      for (const [method, path, data] of calls) {
        const send = (headers: Record<string, string>) => request.fetch(API_BASE_URL + path, { method, headers, data });
        const asUser = await send({ Authorization: `Bearer ${token}` });
        expect(asUser.status(), `${method} ${path}`).toBe(403);
        expect(await asUser.text(), path).not.toContain(FIXTURE_PREFIX);
        expect((await send({})).status(), `${method} ${path}`).toBe(401);
      }
      expect(storedCampaign(id)).toBe(before);
      expect(campaignIdsNamed("hijack")).toHaveLength(0);
    });
  });
});
