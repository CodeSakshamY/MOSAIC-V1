import { describe, expect, it } from "vitest";
import { firstSentence, writingLines } from "./writing";

describe("writing helpers", () => {
  it("keeps the author's first sentence and checks the fields they filled", () => {
    expect(firstSentence("The node listens. It sends a packet.")).toBe("The node listens.");
    expect(firstSentence("Short.")).toBeNull();
    expect(writingLines({ description: "Short.", tagline: null, cover: null })).toContain("Description is under 40 characters.");
  });
});
