import { describe, it, expect } from "vitest";
import { smokeCheck, REVIEWRADAR_VERSION } from "../src/index.js";

describe("smoke", () => {
  it("reports ready", () => {
    const r = smokeCheck();
    expect(r.ok).toBe(true);
    expect(r.message).toContain(REVIEWRADAR_VERSION);
  });
});
