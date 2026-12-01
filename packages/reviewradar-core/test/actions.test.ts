import { describe, it, expect } from "vitest";
import { nextAction, itemsToCsv } from "../src/actions.js";
import type { ReviewItem } from "../src/types.js";

function item(over: Partial<ReviewItem>): ReviewItem {
  return {
    id: "x", source: "github", kind: "pr-open", title: "t", body: "b",
    createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
    urgency: {}, status: "pending", metadata: {}, ...over,
  };
}

describe("nextAction", () => {
  it("returns re-run CI for ci-failure", () => {
    expect(nextAction(item({ source: "ci", kind: "ci-failure" })).label).toBe("Re-run CI");
  });
  it("returns reply for pr-comment", () => {
    expect(nextAction(item({ source: "github", kind: "pr-comment" })).label).toBe("Reply to comment");
  });
  it("returns open note for vault", () => {
    expect(nextAction(item({ source: "vault", kind: "note" })).label).toBe("Open note");
  });
  it("returns prep for calendar", () => {
    expect(nextAction(item({ source: "calendar", kind: "meeting" })).label).toBe("Prep for meeting");
  });
});

describe("itemsToCsv", () => {
  it("escapes commas and quotes", () => {
    const csv = itemsToCsv([item({ title: 'a,"b"', url: "https://x" })]);
    expect(csv).toContain('"a,""b"""');
    expect(csv.split("\n")[0]).toContain("id,source,kind");
  });
});
