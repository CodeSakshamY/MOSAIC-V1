import { describe, expect, it } from "vitest";
import { eligibilityLine } from "./eligibility";

describe("eligibilityLine", () => {
  it("compares a band with the ages on a listing", () => {
    expect(eligibilityLine("18_24", 18, 24)).toBe("Your age band fits the ages on this listing.");
    expect(eligibilityLine("13_15", 18, 24)).toBe("Your age band is outside the ages on this listing.");
    expect(eligibilityLine("18_24", null, null)).toBe("No age range was provided.");
  });
});
