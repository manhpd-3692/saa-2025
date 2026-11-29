import { parseDisplayedMinute } from "./campaign-local-time";

/** Configuration of F012 § 13 (the same numbers Go and the table's check constraints use). */
export const CAMPAIGN_NAME_MAX_LENGTH = 100;
export const MULTIPLIER_MIN = 2;
export const MULTIPLIER_MAX = 10;
export const MULTIPLIER_DEFAULT = 2;

export const CAMPAIGN_FIELDS = ["name", "startsAt", "endsAt", "multiplier"] as const;
export type CampaignField = (typeof CAMPAIGN_FIELDS)[number];
/** Field → error code, as Go's 422 `validation_failed` names them. */
export type CampaignFieldErrors = Partial<Record<CampaignField, string>>;

/** What the admin typed: the two times as shown, "DD/MM/YYYY - HH:mm". */
export interface CampaignFormValues {
  name: string;
  start: string;
  end: string;
  multiplier: string;
}

/** The POST / PATCH body: times as local `YYYY-MM-DDTHH:mm`, read by Go in Asia/Ho_Chi_Minh. */
export interface CampaignBody {
  name: string;
  startsAt: string;
  endsAt: string;
  multiplier: number;
}

function checkTime(text: string): { value: string | null; code?: string } {
  if (text.trim() === "") return { value: null, code: "required" };
  const value = parseDisplayedMinute(text);
  return value ? { value } : { value: null, code: "invalid" };
}

/**
 * The form-side mirror of BR-001..BR-003 (Go checks them again, FR-602): every wrong field gets
 * its own code and no body is built (FR-402); otherwise the body to send.
 */
export function checkCampaignForm(values: CampaignFormValues): { errors: CampaignFieldErrors; body: CampaignBody | null } {
  const errors: CampaignFieldErrors = {};
  const name = values.name.trim();
  if (name === "") errors.name = "required";
  else if (/\p{Cc}/u.test(name)) errors.name = "invalid";
  else if ([...name].length > CAMPAIGN_NAME_MAX_LENGTH) errors.name = "too_long";

  const start = checkTime(values.start);
  const end = checkTime(values.end);
  if (start.code) errors.startsAt = start.code;
  if (end.code) errors.endsAt = end.code;
  else if (start.value && end.value && end.value <= start.value) errors.endsAt = "not_after_start";

  const typed = values.multiplier.trim();
  const multiplier = Number(typed);
  if (typed === "") errors.multiplier = "required";
  else if (!/^\d+$/.test(typed)) errors.multiplier = "invalid";
  else if (multiplier < MULTIPLIER_MIN || multiplier > MULTIPLIER_MAX) errors.multiplier = "out_of_range";

  if (Object.keys(errors).length > 0 || !start.value || !end.value) return { errors, body: null };
  return { errors, body: { name, startsAt: start.value, endsAt: end.value, multiplier } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** The refused fields of Go's 422 body `{error: {fields: [{field, code}]}}`, first code per field. */
export function fieldErrorsFromResponse(body: unknown): CampaignFieldErrors {
  const errors: CampaignFieldErrors = {};
  const fields = isRecord(body) && isRecord(body.error) ? body.error.fields : null;
  if (!Array.isArray(fields)) return errors;
  for (const item of fields) {
    if (!isRecord(item) || typeof item.code !== "string") continue;
    const field = CAMPAIGN_FIELDS.find((known) => known === item.field);
    if (field && !errors[field]) errors[field] = item.code;
  }
  return errors;
}

/** The one message of each rule (copy in `campaigns.json`). */
export function fieldMessageKey(field: CampaignField, code: string): string {
  switch (field) {
    case "name":
      return code === "too_long" ? "campaigns.error.nameTooLong" : code === "invalid" ? "campaigns.error.nameInvalid" : "campaigns.error.nameRequired";
    case "startsAt":
      return code === "invalid" ? "campaigns.error.timeInvalid" : "campaigns.error.startRequired";
    case "endsAt":
      if (code === "not_after_start") return "campaigns.error.endAfterStart";
      return code === "invalid" ? "campaigns.error.timeInvalid" : "campaigns.error.endRequired";
    case "multiplier":
      return "campaigns.error.multiplier";
  }
}
