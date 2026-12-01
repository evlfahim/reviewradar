import { describe, it, expect } from "vitest";
import { fixtureToItems, githubConnector, loadFixture } from "../src/connectors/github.js";
import { ReviewStore } from "../src/store.js";

describe("github connector", () => {
  it("loads the offline fixture and maps to items", async () => {
    const fixture = await loadFixture();
    const items = fixtureToItems(fixture);
    // 2 PRs + 1 failing check + 2 comments = 5
    expect(items).toHaveLength(5);
    const ci = items.find((i) => i.kind === "ci-failure");
    expect(ci?.source).toBe("ci");
    expect(ci?.urgency.priority).toBe(0.9);
    const comment = items.find((i) => i.kind === "pr-comment");
    expect(comment?.id).toBe("github:pr:42:comment:1001");
  });

  it("falls back to fixture without token", async () => {
    const items = await githubConnector({ token: "", repo: "" });
    expect(items.length).toBeGreaterThan(0);
  });

  it("uses live fetch when token and repo are provided", async () => {
    const fakeFetch = async (url: string) => {
      if (url.includes("/pulls?")) {
        return new Response(JSON.stringify([{
          number: 7, title: "Live PR", body: "b", html_url: "https://x/pr/7",
          created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T01:00:00Z",
          head: { sha: "sha1" },
        }]), { status: 200 });
      }
      if (url.includes("/pulls/comments")) {
        return new Response(JSON.stringify([{
          id: 55, pull_request_url: "https://api.github.com/repos/o/r/pulls/7",
          body: "live comment", html_url: "https://x/pr/7#c55",
          created_at: "2026-12-01T02:00:00Z", updated_at: "2026-12-01T02:00:00Z",
        }]), { status: 200 });
      }
      if (url.includes("/check-runs")) {
        return new Response(JSON.stringify({ check_runs: [{ name: "test", status: "completed", conclusion: "failure" }] }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    };
    const items = await githubConnector({ token: "t", repo: "o/r", fetchImpl: fakeFetch as typeof fetch });
    expect(items.some((i) => i.id === "github:pr:7")).toBe(true);
    expect(items.some((i) => i.id === "ci:pr:7:check:test")).toBe(true);
    expect(items.some((i) => i.id === "github:pr:7:comment:55")).toBe(true);
  });

  it("ingests into the store", async () => {
    const store = new ReviewStore(":memory:");
    const items = await githubConnector({ token: "", repo: "" });
    for (const item of items) store.upsert(item);
    expect(store.list()).toHaveLength(5);
    expect(store.list({ source: "ci" })).toHaveLength(1);
    store.close();
  });
});

describe("github connector edge cases", () => {
  it("maps fixture checks to ci-failure items only for failures", async () => {
    const fixture = await loadFixture();
    const items = fixtureToItems(fixture);
    const ci = items.filter((i) => i.kind === "ci-failure");
    expect(ci).toHaveLength(1);
    expect(ci[0].metadata.checkName).toBe("test");
    expect(ci[0].id).toBe("ci:pr:42:check:test");
  });

  it("produces stable ids for PRs and comments", async () => {
    const fixture = await loadFixture();
    const items = fixtureToItems(fixture);
    const ids = items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("falls back to fixture when live fetch throws", async () => {
    const items = await githubConnector({
      token: "t", repo: "o/r",
      fetchImpl: (async () => { throw new Error("network down"); }) as typeof fetch,
    });
    expect(items.length).toBeGreaterThan(0);
  });
});
