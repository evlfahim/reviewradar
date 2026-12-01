import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { NewReviewItem } from "../types.js";

export interface GitHubCheck {
  name: string;
  status: string;
  conclusion?: string | null;
}

export interface GitHubPull {
  number: number;
  title: string;
  body: string;
  url: string;
  createdAt: string;
  updatedAt: string;
  headSha?: string;
  checks?: GitHubCheck[];
}

export interface GitHubComment {
  id: number;
  prNumber: number;
  body: string;
  url: string;
  createdAt: string;
  updatedAt?: string;
}

export interface GitHubFixture {
  repo: string;
  pulls: GitHubPull[];
  comments: GitHubComment[];
}

export interface GitHubConnectorOptions {
  /** GitHub token (defaults to GITHUB_TOKEN env var). */
  token?: string;
  /** owner/repo, e.g. "octocat/hello-world". */
  repo?: string;
  /** Base URL for the API (defaults to https://api.github.com). */
  apiBase?: string;
  /** Path to a fixture JSON file used when no token/repo is available. */
  fixturePath?: string;
  /** Fetch implementation (injectable for tests). */
  fetchImpl?: typeof fetch;
}

const DEFAULT_FIXTURE = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "fixtures",
  "github.json"
);

export async function loadFixture(fixturePath = DEFAULT_FIXTURE): Promise<GitHubFixture> {
  const raw = await readFile(fixturePath, "utf8");
  return JSON.parse(raw) as GitHubFixture;
}

async function fetchLive(opts: GitHubConnectorOptions): Promise<GitHubFixture> {
  const token = opts.token ?? process.env.GITHUB_TOKEN;
  if (!token || !opts.repo) throw new Error("missing token or repo");
  const apiBase = opts.apiBase ?? "https://api.github.com";
  const fetchImpl = opts.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const [pullsRes, commentsRes] = await Promise.all([
    fetchImpl(`${apiBase}/repos/${opts.repo}/pulls?state=open&per_page=30`, { headers }),
    fetchImpl(`${apiBase}/repos/${opts.repo}/pulls/comments?per_page=30`, { headers }),
  ]);
  if (!pullsRes.ok) throw new Error(`pulls fetch failed: ${pullsRes.status}`);
  if (!commentsRes.ok) throw new Error(`comments fetch failed: ${commentsRes.status}`);
  const pullsJson = (await pullsRes.json()) as any[];
  const commentsJson = (await commentsRes.json()) as any[];

  const pulls: GitHubPull[] = await Promise.all(
    pullsJson.map(async (p) => {
      let checks: GitHubCheck[] = [];
      try {
        const checksRes = await fetchImpl(
          `${apiBase}/repos/${opts.repo}/commits/${p.head.sha}/check-runs?per_page=30`,
          { headers }
        );
        if (checksRes.ok) {
          const checksJson = (await checksRes.json()) as any;
          checks = (checksJson.check_runs ?? []).map((c: any) => ({
            name: c.name ?? c.app?.name ?? "check",
            status: c.status,
            conclusion: c.conclusion ?? null,
          }));
        }
      } catch {
        checks = [];
      }
      return {
        number: p.number,
        title: p.title,
        body: p.body ?? "",
        url: p.html_url,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
        headSha: p.head?.sha,
        checks,
      };
    })
  );

  const comments: GitHubComment[] = commentsJson.map((c) => ({
    id: c.id,
    prNumber: c.pull_request_url?.split("/").pop() ? Number(c.pull_request_url.split("/").pop()) : 0,
    body: c.body ?? "",
    url: c.html_url,
    createdAt: c.created_at,
    updatedAt: c.updated_at,
  }));

  return { repo: opts.repo, pulls, comments };
}

export function fixtureToItems(fixture: GitHubFixture): NewReviewItem[] {
  const items: NewReviewItem[] = [];
  const pullByNumber = new Map(fixture.pulls.map((p) => [p.number, p]));

  for (const p of fixture.pulls) {
    items.push({
      id: `github:pr:${p.number}`,
      source: "github",
      kind: "pr-open",
      title: `PR #${p.number}: ${p.title}`,
      body: p.body,
      url: p.url,
      createdAt: p.createdAt,
      urgency: { priority: 0.5 },
      metadata: { repo: fixture.repo, prNumber: p.number, headSha: p.headSha },
    });
    for (const check of p.checks ?? []) {
      if (check.status === "completed" && check.conclusion && check.conclusion !== "success") {
        items.push({
          id: `ci:pr:${p.number}:check:${check.name}`,
          source: "ci",
          kind: "ci-failure",
          title: `CI failed: ${check.name} on PR #${p.number}`,
          body: `Check "${check.name}" concluded with ${check.conclusion}`,
          url: p.url,
          createdAt: p.updatedAt,
          urgency: { priority: 0.9 },
          metadata: { repo: fixture.repo, prNumber: p.number, checkName: check.name, conclusion: check.conclusion },
        });
      }
    }
  }

  for (const c of fixture.comments) {
    const pr = pullByNumber.get(c.prNumber);
    items.push({
      id: `github:pr:${c.prNumber}:comment:${c.id}`,
      source: "github",
      kind: "pr-comment",
      title: `Comment on PR #${c.prNumber}${pr ? `: ${pr.title}` : ""}`,
      body: c.body,
      url: c.url,
      createdAt: c.createdAt,
      urgency: { priority: 0.7 },
      metadata: { repo: fixture.repo, prNumber: c.prNumber, commentId: c.id },
    });
  }

  return items;
}

export async function fetchGitHubFixture(opts: GitHubConnectorOptions = {}): Promise<GitHubFixture> {
  try {
    return await fetchLive(opts);
  } catch {
    return loadFixture(opts.fixturePath);
  }
}

export async function githubConnector(opts: GitHubConnectorOptions = {}): Promise<NewReviewItem[]> {
  const fixture = await fetchGitHubFixture(opts);
  return fixtureToItems(fixture);
}
