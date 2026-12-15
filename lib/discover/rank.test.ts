import { describe, expect, it } from "vitest";
import { relevanceRank } from "./rank";

describe("relevanceRank", () => {
  it("puts an exact name ahead of a newer partial name", () => {
    const ranked = relevanceRank(
      [
        { name: "Sensor extra" },
        { name: "Sensor" },
      ],
      "Sensor",
      (item) => item.name,
    );
    expect(ranked.map((item) => item.name)).toEqual(["Sensor", "Sensor extra"]);
  });
});
