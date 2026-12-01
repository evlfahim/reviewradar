import { describe, it, expect, afterEach } from "vitest";
import { ReviewStore } from "../src/store.js";
import type { NewReviewItem } from "../src/types.js";

const stores: ReviewStore[] = [];
function makeStore() {
  const s = new ReviewStore(":memory:");
  stores.push(s);
  return s;
}
afterEach(() => {
  while (stores.length) stores.pop()!.close();
});

const sample: NewReviewItem = {
  id: "github:pr:1:comment:2",
  source: "github",
  kind: "pr-comment",
  title: "Please fix the bug",
  body: "The tests fail",
  url: "https://example.com/pr/1",
  createdAt: "2026-12-01T10:00:00.000Z",
  urgency: { priority: 0.8, pinned: true },
  metadata: { prNumber: 1 },
};

describe("ReviewStore", () => {
  it("migrates and upserts an item", () => {
    const s = makeStore();
    const item = s.upsert(sample);
    expect(item.status).toBe("pending");
    expect(item.urgency.priority).toBe(0.8);
    expect(item.urgency.pinned).toBe(true);
    expect(item.metadata).toEqual({ prNumber: 1 });
    expect(s.get(sample.id)?.title).toBe("Please fix the bug");
  });

  it("upserts on conflict without clobbering status", () => {
    const s = makeStore();
    s.upsert(sample);
    s.setStatus(sample.id, "approved");
    const updated = s.upsert({ ...sample, title: "Updated title" });
    expect(updated.title).toBe("Updated title");
    expect(updated.status).toBe("approved");
  });

  it("lists with status/source filters", () => {
    const s = makeStore();
    s.upsert(sample);
    s.upsert({ ...sample, id: "ci:run:9", source: "ci", kind: "ci-failure", title: "CI failed" });
    expect(s.list()).toHaveLength(2);
    expect(s.list({ source: "ci" })).toHaveLength(1);
    s.setStatus(sample.id, "dismissed");
    expect(s.list({ status: "dismissed" })).toHaveLength(1);
  });

  it("snoozes and resurfaces via setStatus", () => {
    const s = makeStore();
    s.upsert(sample);
    const snoozed = s.setStatus(sample.id, "snoozed", "2026-12-05T00:00:00.000Z");
    expect(snoozed?.status).toBe("snoozed");
    expect(snoozed?.snoozedUntil).toBe("2026-12-05T00:00:00.000Z");
  });

  it("deletes items", () => {
    const s = makeStore();
    s.upsert(sample);
    expect(s.delete(sample.id)).toBe(true);
    expect(s.get(sample.id)).toBeUndefined();
  });
});
