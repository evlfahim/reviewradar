import { describe, it, expect } from "vitest";
import { scanVault, vaultConnector, noteToItem } from "../src/connectors/vault.js";
import { ReviewStore } from "../src/store.js";

describe("vault connector", () => {
  it("scans fixture vault and flags #review notes", async () => {
    const notes = await scanVault();
    expect(notes).toHaveLength(2);
    expect(notes.map((n) => n.title).sort()).toEqual(["Architecture review", "Meeting prep"]);
  });

  it("maps notes to items", async () => {
    const items = await vaultConnector();
    expect(items).toHaveLength(2);
    for (const i of items) {
      expect(i.source).toBe("vault");
      expect(i.kind).toBe("note");
      expect(i.id).toMatch(/^vault:note:/);
    }
  });

  it("ingests into the store", async () => {
    const store = new ReviewStore(":memory:");
    const items = await vaultConnector();
    for (const item of items) store.upsert(item);
    expect(store.list({ source: "vault" })).toHaveLength(2);
    store.close();
  });

  it("noteToItem produces stable ids", async () => {
    const notes = await scanVault();
    const a = noteToItem(notes[0]);
    const b = noteToItem(notes[0]);
    expect(a.id).toBe(b.id);
  });
});

describe("vault connector edge cases", () => {
  it("ignores notes without review flag", async () => {
    const notes = await scanVault();
    expect(notes.every((n) => n.reviewFlag)).toBe(true);
    expect(notes.some((n) => n.title === "Unrelated note")).toBe(false);
  });

  it("extracts tags from frontmatter and body", async () => {
    const notes = await scanVault();
    const arch = notes.find((n) => n.title === "Architecture review");
    expect(arch?.tags).toContain("review");
    const prep = notes.find((n) => n.title === "Meeting prep");
    expect(prep?.tags).toContain("review");
  });

  it("returns empty array for missing vault path", async () => {
    const notes = await scanVault({ vaultPath: "/nonexistent/vault/path" });
    expect(notes).toEqual([]);
  });

  it("noteToItem produces stable ids and metadata", async () => {
    const notes = await scanVault();
    const item = noteToItem(notes[0]);
    expect(item.id).toContain("vault:note:");
    expect(item.metadata.path).toBe(notes[0].path);
    expect(item.urgency.priority).toBe(0.6);
  });
});
