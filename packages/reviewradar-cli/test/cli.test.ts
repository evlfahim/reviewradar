import { describe, it, expect } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

describe("cli", () => {
  it("prints the smoke message", async () => {
    const { stdout } = await run("node", ["--experimental-strip-types", "src/cli.ts"], { cwd: process.cwd() });
    expect(stdout).toContain("reviewradar-core");
  }, 20000);
});
