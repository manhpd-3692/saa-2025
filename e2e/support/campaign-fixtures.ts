/**
 * LOCAL-ONLY helpers of the F012 spec (phase 13): campaign rows written and read straight in the
 * local database (expected values come from it at test time), a stalled campaigns read, and an
 * empty-list window that puts every campaign and its heart links back afterwards. Every row a test
 * makes is named with FIXTURE_PREFIX and dated in 2030/2031 unless the test needs it running now.
 * Never import this from `src/`.
 */
import { spawn, spawnSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";
import { runLocalSql } from "./local-database";
import { ADMIN_EMAIL } from "./moderation-fixtures";

export const FIXTURE_PREFIX = "E2E P13 ";
const DB_CONTAINER = process.env.SAA_DB_CONTAINER ?? "supabase_db_saa-2025";
const sql = (query: string) => runLocalSql(query);
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const uuid = (value: string) => {
  if (!UUID.test(value)) throw new Error(`not a uuid: ${value}`);
  return value;
};
/** A Vietnam wall clock time ("2030-12-23 10:00") as an instant. */
const vnInstant = (local: string) => `(${literal(local)}::timestamp at time zone 'Asia/Ho_Chi_Minh')`;

/** Inserts a campaign authored by the e2e admin; times are Vietnam wall clock "YYYY-MM-DD HH:mm". */
export function insertCampaign(name: string, startsLocal: string, endsLocal: string, multiplier: number): string {
  return uuid(sql(`insert into public.campaigns (name, starts_at, ends_at, multiplier, created_by)
    select ${literal(FIXTURE_PREFIX + name)}, ${vnInstant(startsLocal)}, ${vnInstant(endsLocal)}, ${multiplier}, id
    from public.users where email = ${literal(ADMIN_EMAIL)} returning id;`));
}

/** `name|start|end|multiplier` of a campaign, times as Vietnam wall clock; "" once it is gone. */
export const storedCampaign = (id: string) =>
  sql(`select coalesce((select name || '|' || to_char(starts_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') || '|' ||
    to_char(ends_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') || '|' || multiplier from public.campaigns where id = '${uuid(id)}'), '');`);

/** Ids of the fixture campaigns with this name (after the prefix). */
export const campaignIdsNamed = (name: string) =>
  sql(`select coalesce(string_agg(id::text, ',' order by created_at), '') from public.campaigns where name = ${literal(FIXTURE_PREFIX + name)};`)
    .split(",")
    .filter(Boolean);

/** Removes every fixture campaign (hearts keep their weight; the FK clears their link). */
export const deleteFixtureCampaigns = () => sql(`delete from public.campaigns where name like ${literal(FIXTURE_PREFIX + "%")};`);

export const deleteCampaignRow = (id: string) => sql(`delete from public.campaigns where id = '${uuid(id)}';`);

/** List oracle (A1, D006): every campaign id, newest start first. */
export const campaignListIds = () =>
  sql(`select coalesce(string_agg(id::text, ',' order by starts_at desc, id), '') from public.campaigns;`).split(",").filter(Boolean);

export const rows = (page: Page) => page.getByTestId("campaign-row");
export const row = (page: Page, id: string) => page.locator(`[data-testid="campaign-row"][data-campaign-id="${id}"]`);
export const rowIds = (page: Page) => rows(page).evaluateAll((els) => els.map((el) => el.getAttribute("data-campaign-id")));

/** Opens a row's ⋯ menu and picks an item ("Sửa" / "Xoá"). */
export async function rowAction(page: Page, id: string, item: string) {
  await row(page, id).getByTestId("campaign-actions").click();
  await row(page, id).getByRole("menuitem", { name: item }).click();
}

/**
 * Snapshot schema of the empty-list test. It lives in the database itself (outside `public`, so
 * the Go suite's relation checks never see it) and is written in the same transaction as the
 * delete, so no run — not even a killed one — can lose the campaigns: the snapshot either exists
 * or the delete never happened.
 */
export const SNAPSHOT = "e2e_p13_campaign_snapshot";
export const campaignSnapshotExists = () => sql(`select to_regclass('${SNAPSHOT}.campaigns') is not null;`) === "t";

/** The snapshotted columns, named so a later schema change cannot shift values between columns (review R2). */
const CAMPAIGN_COLUMNS = "id, name, starts_at, ends_at, multiplier, created_by, created_at, updated_at";

/**
 * Puts back a snapshot that a killed run left behind, then drops it. When the table is not empty
 * the database was reseeded since (the `live` seed recreates its x2 campaign), so a stale
 * snapshot is dropped without restoring, which would duplicate the seed's campaign. Only rows
 * whose author still exists come back, and only heart links whose heart and campaign exist, so a
 * snapshot taken before another seed cannot fail on a foreign key (review R1). If the snapshot
 * still cannot be restored it is dropped with a warning: a stuck snapshot must never wedge every
 * later run of this spec.
 */
export function restoreCampaignSnapshot({ onlyIntoEmptyTable }: { onlyIntoEmptyTable: boolean }): void {
  try {
    sql(`do $$ begin
      if to_regclass('${SNAPSHOT}.campaigns') is not null then
        if not ${onlyIntoEmptyTable} or not exists (select 1 from public.campaigns) then
          insert into public.campaigns (${CAMPAIGN_COLUMNS})
          select ${CAMPAIGN_COLUMNS} from ${SNAPSHOT}.campaigns s
          where exists (select 1 from public.users u where u.id = s.created_by)
          on conflict (id) do nothing;
          update public.hearts h set campaign_id = s.campaign_id
          from ${SNAPSHOT}.heart_links s
          where h.id = s.id and h.campaign_id is null and exists (select 1 from public.campaigns c where c.id = s.campaign_id);
        end if;
        drop schema ${SNAPSHOT} cascade;
      end if;
    end $$;`);
  } catch (error) {
    console.warn(`campaign snapshot ${SNAPSHOT} could not be restored and is dropped: ${String(error).split("\n").slice(0, 3).join(" ")}`);
    sql(`drop schema if exists ${SNAPSHOT} cascade;`);
  }
}

/**
 * Runs `body` with no campaign in the table (FR-103). Every campaign and every heart's campaign
 * link are copied into the snapshot schema in the same transaction that deletes them, and put back
 * afterwards, even when `body` fails. A run killed in between leaves the snapshot in the database:
 * the next run of this spec restores it (`restoreCampaignSnapshot` in its `beforeAll`), and a
 * `live` reseed recreates the seed's x2 campaign anyway.
 */
export async function withNoCampaigns(body: () => Promise<void>): Promise<void> {
  restoreCampaignSnapshot({ onlyIntoEmptyTable: true });
  const before = sql(`select count(*) from public.campaigns;`);
  sql(`begin;
    create schema ${SNAPSHOT};
    create table ${SNAPSHOT}.campaigns as select ${CAMPAIGN_COLUMNS} from public.campaigns;
    create table ${SNAPSHOT}.heart_links as select id, campaign_id from public.hearts where campaign_id is not null;
    delete from public.campaigns;
    commit;`);
  try {
    await body();
  } finally {
    restoreCampaignSnapshot({ onlyIntoEmptyTable: false });
  }
  expect(sql(`select count(*) from public.campaigns;`)).toBe(before);
}

/**
 * Holds an ACCESS EXCLUSIVE lock on `campaigns` for `holdSeconds`, so Go's list read stalls past
 * the 5 s budget (DEC-001 error state); resolves once the lock is granted. `released` settles on
 * commit. Mirrors the events lock of `launch-gate-fixtures.ts`. Safe only because Playwright runs
 * one worker (`workers: 1`, `fullyParallel: false`): any heart given meanwhile would wait on the
 * lock and fail its campaign lookup.
 */
export async function stallCampaignsRead(holdSeconds: number): Promise<{ released: Promise<void> }> {
  const marker = "campaigns-locked";
  const docker = process.platform === "win32" ? ["wsl", "docker"] : ["docker"];
  const args = [...docker, "exec", "-i", DB_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"];
  for (let attempt = 1; attempt <= 3; attempt++) {
    const child = spawn(args[0], args.slice(1), { stdio: ["pipe", "pipe", "pipe"] });
    let output = "";
    const exited = new Promise<number | null>((resolve) => child.on("exit", resolve));
    const locked = new Promise<boolean>((resolve) => {
      const collect = (chunk: Buffer) => {
        output += chunk.toString().replaceAll("\0", "");
        if (output.includes(marker)) resolve(true);
      };
      child.stdout.on("data", collect);
      child.stderr.on("data", collect);
      void exited.then(() => resolve(output.includes(marker)));
    });
    child.stdin.end(`begin;\nlock table public.campaigns in access exclusive mode;\nselect '${marker}';\nselect pg_sleep(${holdSeconds});\ncommit;\n`);
    if (await locked) {
      return { released: exited.then((code) => (code === 0 ? undefined : Promise.reject(new Error(`lock session failed: ${output}`)))) };
    }
    if (process.platform === "win32") spawnSync("wsl", ["-e", "true"], { timeout: 40_000 });
  }
  throw new Error("campaigns lock was never granted");
}
