import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const run = promisify(execFile);
const CLI = path.join(process.cwd(), "dist", "cli.js");

describe("cli", () => {
  let tmp: string;
  let db: string;

  beforeAll(async () => {
    tmp = await mkdtemp(path.join(tmpdir(), "reviewradar-cli-"));
    db = path.join(tmp, "test.db");
  });

  afterAll(async () => {
    await rm(tmp, { recursive: true, force: true });
  });

  it("scan --dry-run prints items without writing a db", async () => {
    const { stdout } = await run("node", [CLI, "scan", "--dry-run", "--db", db]);
    expect(stdout).toContain("Dry run");
    expect(stdout).toContain("item(s)");
  });

  it("scan ingests into the store", async () => {
    const { stdout } = await run("node", [CLI, "scan", "--db", db]);
    expect(stdout).toContain("Scanned");
  });

  it("queue prints ranked items", async () => {
    const { stdout } = await run("node", [CLI, "queue", "--db", db]);
    expect(stdout).toMatch(/\d+\. \[/);
    expect(stdout).toContain("next:");
  });

  it("queue --csv emits CSV with header", async () => {
    const { stdout } = await run("node", [CLI, "queue", "--db", db, "--csv"]);
    expect(stdout.split("\n")[0]).toContain("id,source,kind");
  });

  it("next prints the top item and its next action", async () => {
    const { stdout } = await run("node", [CLI, "next", "--db", db]);
    expect(stdout).toContain("Top item:");
    expect(stdout).toContain("next action:");
  });

  it("next --json emits parseable JSON", async () => {
    const { stdout } = await run("node", [CLI, "next", "--db", db, "--json"]);
    const parsed = JSON.parse(stdout);
    expect(parsed.item).toBeTruthy();
    expect(parsed.nextAction.label).toBeTruthy();
  });

  it("unknown command exits non-zero", async () => {
    await expect(run("node", [CLI, "bogus"])).rejects.toThrow();
  });
});

describe("cli empty queue", () => {
  it("queue and next exit non-zero on an empty db", async () => {
    const tmp = await mkdtemp(path.join(tmpdir(), "reviewradar-empty-"));
    const emptyDb = path.join(tmp, "empty.db");
    try {
      await expect(run("node", [CLI, "queue", "--db", emptyDb])).rejects.toThrow();
      await expect(run("node", [CLI, "next", "--db", emptyDb])).rejects.toThrow();
      await expect(run("node", [CLI, "queue", "--db", emptyDb, "--json"])).rejects.toThrow();
      await expect(run("node", [CLI, "next", "--db", emptyDb, "--json"])).rejects.toThrow();
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  });
});
