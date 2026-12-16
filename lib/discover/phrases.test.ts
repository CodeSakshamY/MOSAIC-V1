import { describe, expect, it } from "vitest";
import { readPhrase } from "./phrases";

describe("readPhrase", () => {
  it("reads a skill phrase", () => {
    expect(readPhrase("people who know Python")).toMatchObject({ view: "people", skill: "python", q: "" });
  });

  it("reads a project phrase and leaves other text alone", () => {
    expect(readPhrase("projects about sensors")).toMatchObject({ view: "projects", q: "sensors" });
    expect(readPhrase("python")).toBeNull();
  });
});
