/**
 * Evidence for the course checklist specs (`e2e/checklist/*.spec.ts`, phase 14): each category
 * saves its step screenshots under the plan's evidence folder, one file per named step, so a
 * green run leaves the walk-through on disk. Never import this from `src/`.
 */
import { join } from "node:path";
import type { Page } from "@playwright/test";

const EVIDENCE_ROOT = join("plans", "261109-1626-saa-2025-website", "evidence", "checklist");

export type ChecklistCategory =
  | "login"
  | "homepage-saa"
  | "he-thong-giai"
  | "countdown-prelaunch"
  | "da-ngon-ngu"
  | "sun-kudos"
  | "viet-kudos"
  | "like-kudos";

/** Returns `snap(page, step)`, which saves the viewport as `<category>/<step>.png`. */
export function evidenceFor(category: ChecklistCategory) {
  return (page: Page, step: string, fullPage = false) =>
    page.screenshot({ path: join(EVIDENCE_ROOT, category, `${step}.png`), fullPage, animations: "disabled" });
}
