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

describe("vault createdAt", () => {
  it("uses frontmatter created date when present", async () => {
    const notes = await scanVault();
    const arch = notes.find((n) => n.title === "Architecture review");
    expect(arch?.createdAt).toMatch(/^2026-11-20/);
  });

  it("falls back to mtime when no frontmatter date", async () => {
    const notes = await scanVault();
    const prep = notes.find((n) => n.title === "Meeting prep");
    expect(prep?.createdAt).toMatch(/^2026-11-28/);
  });
});

describe("vault createdAt mtime fallback", () => {
  it("falls back to mtime when frontmatter has no date", async () => {
    const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
    const os = await import("node:os");
    const path = await import("node:path");
    const dir = await mkdtemp(path.join(os.tmpdir(), "vault-"));
    try {
      await writeFile(path.join(dir, "nodate.md"), "---\ntitle: No date\ntags: [review]\n---\n# No date\n#review body\n");
      const notes = await scanVault({ vaultPath: dir });
      expect(notes).toHaveLength(1);
      const st = await import("node:fs/promises").then((m) => m.stat(path.join(dir, "nodate.md")));
      expect(notes[0].createdAt).toBe(st.mtime.toISOString());
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("vault relative ids", () => {
  it("derives ids from vault-relative paths, not absolute paths", async () => {
    const notes = await scanVault();
    for (const n of notes) {
      const item = noteToItem(n);
      expect(item.id).toBe(`vault:note:${n.relativePath}`);
      expect(item.id).not.toContain(n.path);
      expect(item.id).not.toMatch(/^vault:note:\//);
      expect(item.metadata.relativePath).toBe(n.relativePath);
    }
  });

  it("produces identical ids for the same note regardless of vault location", async () => {
    const notes = await scanVault();
    const a = noteToItem(notes[0]);
    const b = noteToItem({ ...notes[0], path: "/some/other/vault/" + notes[0].relativePath });
    expect(a.id).toBe(b.id);
  });
});
