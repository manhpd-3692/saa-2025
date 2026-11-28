import { describe, expect, it } from "vitest";
import { checkCampaignForm, fieldErrorsFromResponse, fieldMessageKey } from "./campaign-form-rules";

const valid = { name: "  Campaign x2 heart  ", start: "23/12/2025 - 10:00", end: "24/12/2025 - 10:00", multiplier: "2" };

describe("campaign form rules (BR-001..BR-003, mirrored by Go, FR-602)", () => {
  it("builds the request body from valid values: trimmed name, local times, whole multiplier", () => {
    expect(checkCampaignForm(valid)).toEqual({
      errors: {},
      body: { name: "Campaign x2 heart", startsAt: "2025-12-23T10:00", endsAt: "2025-12-24T10:00", multiplier: 2 },
    });
  });

  it("marks each wrong field with its own code and builds no body (FR-402)", () => {
    const cases: [Partial<typeof valid>, Record<string, string>][] = [
      [{ name: "   " }, { name: "required" }],
      [{ name: "ộ".repeat(101) }, { name: "too_long" }],
      [{ name: "x2\u0000heart" }, { name: "invalid" }],
      [{ start: "" }, { startsAt: "required" }],
      [{ start: "31/02/2025 - 10:00" }, { startsAt: "invalid" }],
      [{ end: "32/13/2030 - 99:99" }, { endsAt: "invalid" }],
      [{ end: "23/12/2025 - 10:00" }, { endsAt: "not_after_start" }],
      [{ end: "22/12/2025 - 23:59" }, { endsAt: "not_after_start" }],
      [{ multiplier: "" }, { multiplier: "required" }],
      [{ multiplier: "2.5" }, { multiplier: "invalid" }],
      [{ multiplier: "1" }, { multiplier: "out_of_range" }],
      [{ multiplier: "11" }, { multiplier: "out_of_range" }],
    ];
    for (const [change, errors] of cases) {
      expect(checkCampaignForm({ ...valid, ...change }), JSON.stringify(change)).toEqual({ errors, body: null });
    }
    expect(checkCampaignForm({ ...valid, name: "ộ".repeat(100) }).body?.name).toHaveLength(100);
  });

  it("reads Go's 422 field list, first code per field, ignoring unknown fields", () => {
    const body = { error: { code: "validation_failed", fields: [{ field: "endsAt", code: "not_after_start" }, { field: "endsAt", code: "invalid" }, { field: "x", code: "y" }] } };
    expect(fieldErrorsFromResponse(body)).toEqual({ endsAt: "not_after_start" });
    expect(fieldErrorsFromResponse({ error: "boom" })).toEqual({});
  });

  it("maps every code to one message key per rule", () => {
    expect(fieldMessageKey("name", "required")).toBe("campaigns.error.nameRequired");
    expect(fieldMessageKey("startsAt", "required")).toBe("campaigns.error.startRequired");
    // A typed but impossible time says so rather than "choose a time" (verify F-C).
    expect(fieldMessageKey("startsAt", "invalid")).toBe("campaigns.error.timeInvalid");
    expect(fieldMessageKey("endsAt", "invalid")).toBe("campaigns.error.timeInvalid");
    expect(fieldMessageKey("endsAt", "required")).toBe("campaigns.error.endRequired");
    expect(fieldMessageKey("endsAt", "not_after_start")).toBe("campaigns.error.endAfterStart");
    expect(fieldMessageKey("multiplier", "out_of_range")).toBe("campaigns.error.multiplier");
  });
});
