/**
 * Helpers of the F007 Sunner profile specs (phase 9; moved here in phase 14 when the spec was split
 * into sunner-profiles.spec.ts and sunner-profiles-teammate.spec.ts). Expected numbers come from
 * the local database at test time. Never import this from `src/`.
 */
import { expect, type Page } from "@playwright/test";
import { sql } from "./gamification-fixtures";

export const demo = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const CHAU = demo(3); // sent "Giải cứu deadline" anonymously to An
export const KHANG = demo(6); // received "Tinh thần học hỏi" anonymously from Đặng Mai Linh (7)
export const MAI_LINH = { userId: demo(7), name: "Đặng Mai Linh" };
export const NHAT = demo(10); // Legend Hero: more than 20 kudos received
export const NHAT_NAME = "Huỳnh Dương Xuân Nhật";
export const n = (value: number) => new Intl.NumberFormat("vi-VN").format(value);

/** Public kudos matching `where` (BR-003: spam never counts). */
export const count = (where: string) => Number(sql(`select count(*) from public.kudos where status = 'public' and ${where};`));
/** Ids of public kudos matching `where`, newest first (BR-005). */
export const newestIds = (where: string, limit = 100) =>
  sql(`select coalesce(string_agg(id::text, ',' order by created_at desc, id desc), '') from (
    select id, created_at from public.kudos where status = 'public' and ${where} order by created_at desc, id desc limit ${limit}) k;`)
    .split(",")
    .filter(Boolean);
export const heartsReceived = (userId: string) =>
  Number(sql(`select coalesce(sum(h.weight), 0) from public.hearts h join public.kudos k on k.id = h.kudo_id
    where k.receiver_id = '${userId}' and k.status = 'public';`));

export const stat = (page: Page, key: string) => page.getByTestId(`profile-stat-${key}`);
export const cards = (page: Page) => page.getByTestId("profile-kudos-list").getByTestId("kudo-card-feed");
export const cardIds = (page: Page) => cards(page).evaluateAll((els) => els.map((el) => el.getAttribute("data-kudo-id")));
export const filterButton = (page: Page) => page.getByTestId("profile-filter").getByRole("button");
export const openBox = (page: Page) => page.getByTestId("profile-open-box");
export const headerNav = (page: Page) => page.getByRole("banner").getByRole("navigation");
export const boxModal = (page: Page) => page.getByRole("dialog", { name: /KHÁM PHÁ SECRET BOX CỦA BẠN|Chúc mừng/ });

/** Keeps An's secret boxes as they were, whatever a test changes (other specs read them too). */
export function snapshotBoxes(userId: string): () => void {
  const rows = sql(`select coalesce(json_agg(b), '[]') from public.secret_boxes b where user_id = '${userId}';`).replaceAll("'", "''");
  const completed = sql(`select coalesce(icons_completed_at::text, '') from public.users where id = '${userId}';`);
  return () =>
    sql(`delete from public.secret_boxes where user_id = '${userId}';
      insert into public.secret_boxes select * from json_populate_recordset(null::public.secret_boxes, '${rows}');
      update public.users set icons_completed_at = ${completed ? `'${completed}'` : "null"} where id = '${userId}';`);
}

export async function loadWholeList(page: Page) {
  const more = page.getByRole("button", { name: "Xem thêm" });
  while (await more.isVisible()) {
    const shown = await cards(page).count();
    await more.click();
    await expect.poll(() => cards(page).count()).toBeGreaterThan(shown);
  }
}
