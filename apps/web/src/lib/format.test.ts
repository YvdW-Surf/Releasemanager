import { describe, expect, it } from "vitest";
import { CONFIG } from "../test-support/fake-api.ts";
import {
  applicationLabel,
  environmentDisplay,
  formatDate,
  formatProgress,
  readableTextColor,
} from "./format.ts";

describe("format", () => {
  it("formats calendar dates without shifting the day", () => {
    expect(formatDate("2026-12-16")).toBe("Wed, 16 Dec 2026");
    expect(formatDate("2027-01-01")).toBe("Fri, 1 Jan 2027");
    expect(formatDate(null)).toBe("No date");
  });

  it("formats progress, with n/a for releases without environments", () => {
    expect(formatProgress(0.375)).toBe("38%");
    expect(formatProgress(1)).toBe("100%");
    expect(formatProgress(0)).toBe("0%");
    expect(formatProgress(null)).toBe("n/a");
  });

  it("picks readable text on environment colours", () => {
    expect(readableTextColor("#ffffff")).toBe("#000000");
    expect(readableTextColor("#fff")).toBe("#000000");
    expect(readableTextColor("#000000")).toBe("#ffffff");
    expect(readableTextColor("#1d4ed8")).toBe("#ffffff");
    expect(readableTextColor("#9ca3af")).toBe("#000000");
  });

  it("uses the fallback colour and the key for unknown environments", () => {
    expect(environmentDisplay("prodrood", CONFIG)).toEqual({
      label: "Prod rood",
      color: "#dc2626",
      textColor: "#ffffff",
    });
    expect(environmentDisplay("test", CONFIG).color).toBe("#9ca3af");
    expect(environmentDisplay("gone", CONFIG)).toEqual({
      label: "gone",
      color: "#9ca3af",
      textColor: "#000000",
    });
    expect(applicationLabel("invite", CONFIG)).toBe("OpenConext invite");
    expect(applicationLabel("gone", CONFIG)).toBe("gone");
  });
});
