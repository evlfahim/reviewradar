import { describe, it, expect } from "vitest";
import { parseIcs, loadCalendar, eventToItem, calendarConnector } from "../src/connectors/calendar.js";
import { ReviewStore } from "../src/store.js";

describe("calendar connector", () => {
  it("parses ics fixture", async () => {
    const events = await loadCalendar();
    expect(events).toHaveLength(3);
    expect(events[0].title).toBe("Architecture review with team");
    expect(events[0].start).toBe("2026-12-02T14:00:00.000Z");
  });

  it("parses folded lines and escapes", () => {
    const raw = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\nDTSTART:20261202T140000Z\nSUMMARY:Long title that\n continues here\nDESCRIPTION:line1\\nline2\nEND:VEVENT\nEND:VCALENDAR";
    const evs = parseIcs(raw);
    expect(evs).toHaveLength(1);
    expect(evs[0].title).toBe("Long title thatcontinues here");
    expect(evs[0].description).toBe("line1\nline2");
  });

  it("flags events within prep window only", async () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const items = await calendarConnector({ now });
    // evt-001 (Dec 2) and evt-002 (Dec 5, >48h) — only evt-001 within 48h
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe("meeting");
    expect(items[0].id).toBe("calendar:event:evt-001");
    expect(items[0].dueAt).toBe("2026-12-02T14:00:00.000Z");
  });

  it("eventToItem returns null for far-future events", () => {
    const ev = { uid: "x", title: "t", description: "", start: "2026-12-20T09:00:00Z" };
    expect(eventToItem(ev, new Date("2026-12-01T12:00:00Z"), 48)).toBeNull();
  });

  it("ingests into the store", async () => {
    const store = new ReviewStore(":memory:");
    const items = await calendarConnector({ now: new Date("2026-12-01T12:00:00Z") });
    for (const i of items) store.upsert(i);
    expect(store.list({ source: "calendar" })).toHaveLength(1);
    store.close();
  });
});

describe("calendar connector edge cases", () => {
  it("skips events past the 24h grace window", () => {
    const ev = { uid: "old", title: "Old", description: "", start: "2026-11-28T10:00:00Z" };
    expect(eventToItem(ev, new Date("2026-12-01T12:00:00Z"), 48)).toBeNull();
  });

  it("includes events within the prep window", () => {
    const ev = { uid: "soon", title: "Soon", description: "", start: "2026-12-01T18:00:00Z" };
    const item = eventToItem(ev, new Date("2026-12-01T12:00:00Z"), 48);
    expect(item).not.toBeNull();
    expect(item?.urgency.priority).toBeGreaterThan(0.5);
  });

  it("parses events with DTEND and URL", async () => {
    const events = await loadCalendar();
    const first = events[0];
    expect(first.end).toBe("2026-12-02T15:00:00.000Z");
    expect(first.location).toBe("Room 4B");
  });

  it("eventToItem scales priority by proximity", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const near = eventToItem({ uid: "n", title: "n", description: "", start: "2026-12-01T14:00:00Z" }, now, 48);
    const far = eventToItem({ uid: "f", title: "f", description: "", start: "2026-12-02T12:00:00Z" }, now, 48);
    expect(near!.urgency.priority).toBeGreaterThan(far!.urgency.priority);
  });
});
