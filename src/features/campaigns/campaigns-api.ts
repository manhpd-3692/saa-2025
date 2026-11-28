import { classifyAdminCallFailure, type AdminCallFailure } from "@/features/admin/admin-call-failure";
import { isApiError } from "@/lib/api/api-error";
import { fieldErrorsFromResponse, type CampaignFieldErrors } from "./campaign-form-rules";

/** One row of GET /api/v1/admin/campaigns (F012 A1): instants in RFC 3339, newest start first. */
export interface CampaignRow {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  multiplier: number;
}

/** Go endpoints of F012 (all ADMIN class: RequireAdmin is the protection, BR-006). */
export const CAMPAIGN_PATHS = {
  list: "/api/v1/admin/campaigns",
  item: (id: string) => `/api/v1/admin/campaigns/${encodeURIComponent(id)}`,
};

/** D005: the ID column shows the first 8 characters of the campaign id. */
export const shortCampaignId = (id: string) => id.slice(0, 8);

/**
 * How a save or delete ended: done; refused fields (422, FR-402); the campaign was deleted
 * meanwhile (404, DEC-002); or the shared admin failure (401 → Login, 403 → Forbidden, else
 * the caller's own "could not save / delete" message with the values kept).
 */
export type CampaignWriteOutcome =
  | { kind: "done" }
  | { kind: "fields"; errors: CampaignFieldErrors }
  | { kind: "gone" }
  | { kind: AdminCallFailure };

export async function runCampaignWrite(write: () => Promise<unknown>): Promise<CampaignWriteOutcome> {
  try {
    await write();
    return { kind: "done" };
  } catch (error) {
    if (isApiError(error) && error.status === 422) {
      const errors = fieldErrorsFromResponse(error.body);
      if (Object.keys(errors).length > 0) return { kind: "fields", errors };
    }
    if (isApiError(error) && error.status === 404) return { kind: "gone" };
    return { kind: classifyAdminCallFailure(error) };
  }
}
