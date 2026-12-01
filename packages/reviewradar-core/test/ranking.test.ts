import { describe, it, expect } from "vitest";
import { scoreItem, rankItems } from "../src/ranking.js";
import type { ReviewItem } from "../src/types.js";

const now = new Date("2026-12-01T12:00:00Z");

function item(overrides: Partial<ReviewItem> = {}): ReviewItem {
  return {
    id: "test:1",
    source: "github",
    kind: "pr-comment",
    title: "t",
    body: "",
    createdAt: "2026-12-01T06:00:00Z",
    updatedAt: "2026-12-01T06:00:00Z",
    urgency: { priority: 0.7 },
    status: "pending",
    metadata: {},
    ...overrides,
  };
}

describe("scoreItem", () => {
  it("scores higher for higher priority", () => {
    const low = scoreItem(item({ urgency: { priority: 0.2 } }), now);
    const high = scoreItem(item({ urgency: { priority: 0.9 } }), now);
    expect(high.score).toBeGreaterThan(low.score);
  });

  it("scores higher for CI source than vault", () => {
    const ci = scoreItem(item({ source: "ci", kind: "ci-failure" }), now);
    const vault = scoreItem(item({ source: "vault", kind: "note" }), now);
    expect(ci.score).toBeGreaterThan(vault.score);
  });

  it("scores higher for closer due date", () => {
    const soon = scoreItem(item({ dueAt: "2026-12-01T14:00:00Z", urgency: { priority: 0.5, dueAt: "2026-12-01T14:00:00Z" } }), now);
    const later = scoreItem(item({ dueAt: "2026-12-05T14:00:00Z", urgency: { priority: 0.5, dueAt: "2026-12-05T14:00:00Z" } }), now);
    expect(soon.score).toBeGreaterThan(later.score);
  });

  it("pinned items score higher", () => {
    const pinned = scoreItem(item({ urgency: { priority: 0.5, pinned: true } }), now);
    const unpinned = scoreItem(item({ urgency: { priority: 0.5 } }), now);
    expect(pinned.score).toBeGreaterThan(unpinned.score);
  });

  it("emits a human-readable reason", () => {
    const { reason } = scoreItem(item({ dueAt: "2026-12-01T14:00:00Z", urgency: { priority: 0.9, dueAt: "2026-12-01T14:00:00Z" } }), now);
    expect(reason).toContain("github");
    expect(reason).toContain("h old");
    expect(reason).toContain("due in");
    expect(reason).toContain("high priority");
  });
});

describe("rankItems", () => {
  it("sorts by score desc and excludes dismissed/approved", () => {
    const items = [
      item({ id: "a", urgency: { priority: 0.2 } }),
      item({ id: "b", urgency: { priority: 0.9 } }),
      item({ id: "c", status: "dismissed", urgency: { priority: 1 } }),
      item({ id: "d", status: "approved", urgency: { priority: 1 } }),
    ];
    const ranked = rankItems(items, { now });
    expect(ranked.map((r) => r.item.id)).toEqual(["b", "a"]);
  });
});
