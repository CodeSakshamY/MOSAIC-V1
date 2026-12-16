import { describe, expect, it } from "vitest";
import { cronAuthorized } from "./auth";

describe("cronAuthorized", () => {
  it("accepts the bearer secret and refuses a missing or short one", () => {
    expect(cronAuthorized("Bearer abcdefghijklmnop", "abcdefghijklmnop")).toBe(true);
    expect(cronAuthorized("Bearer wrong-secret-1", "abcdefghijklmnop")).toBe(false);
    expect(cronAuthorized(null, "abcdefghijklmnop")).toBe(false);
    expect(cronAuthorized("Bearer short", "short")).toBe(false);
  });
});
