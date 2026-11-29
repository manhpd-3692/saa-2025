import { describe, expect, it } from "vitest";
import { displayLocalMinute, formatCampaignTime, localMinuteOf, parseDisplayedMinute } from "./campaign-local-time";

describe("campaign times in Asia/Ho_Chi_Minh (BR-007)", () => {
  it("shows a stored instant as DD/MM/YYYY - HH:mm in Vietnam time, whatever the browser zone (FR-102)", () => {
    expect(formatCampaignTime("2025-12-23T03:00:00Z")).toBe("23/12/2025 - 10:00");
    expect(formatCampaignTime("2025-12-23T17:00:00Z")).toBe("24/12/2025 - 00:00");
    expect(localMinuteOf("2025-12-31T16:59:00Z")).toBe("2025-12-31T23:59");
  });

  it("formats a local value for the form field", () => {
    expect(displayLocalMinute("2005-03-01T06:59")).toBe("01/03/2005 - 06:59");
  });

  it("reads a typed time back into the request format, with or without the dash and leading zeros (FR-203)", () => {
    expect(parseDisplayedMinute("23/12/2025 - 10:00")).toBe("2025-12-23T10:00");
    expect(parseDisplayedMinute(" 3/1/2026 9:05 ")).toBe("2026-01-03T09:05");
    expect(parseDisplayedMinute("29/02/2024 - 00:00")).toBe("2024-02-29T00:00");
  });

  it("refuses text that is not a real date and time", () => {
    for (const text of ["", "23/12/2025", "2025-12-23T10:00", "29/02/2025 - 10:00", "31/04/2025 - 10:00", "23/13/2025 - 10:00", "23/12/2025 - 24:00", "23/12/2025 - 10:60", "23/12/25 - 10:00"]) {
      expect(parseDisplayedMinute(text), text).toBeNull();
    }
  });
});
