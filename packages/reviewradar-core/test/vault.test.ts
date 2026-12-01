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
