import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NewReviewItem } from "../types.js";

export interface VaultNote {
  path: string;
  /** Vault-relative path (forward slashes), used for stable ids. */
  relativePath: string;
  title: string;
  body: string;
  tags: string[];
  reviewFlag: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VaultConnectorOptions {
  /** Path to the Obsidian vault directory. */
  vaultPath?: string;
  /** Tag that flags a note for review (default "review"). */
  tag?: string;
}

const DEFAULT_VAULT = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "fixtures",
  "vault"
);

function parseFrontmatterDate(fm: Record<string, unknown>): string | undefined {
  for (const key of ["created", "createdAt", "date", "created_at", "published"]) {
    const v = fm[key];
    if (typeof v === "string" && v.trim()) {
      const d = new Date(v.trim());
      if (!isNaN(d.getTime())) return d.toISOString();
    }
  }
  return undefined;
}

function parseFrontmatter(raw: string): { frontmatter: Record<string, unknown>; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { frontmatter: {}, body: raw };
  const fm: Record<string, unknown> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    let val: unknown = kv[2].trim();
    if (val === "true") val = true;
    else if (val === "false") val = false;
    else if (/^\[.*\]$/.test(val as string)) {
      val = (val as string).slice(1, -1).split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    } else if (/^".*"$|^'.*'$/.test(val as string)) {
      val = (val as string).slice(1, -1);
    }
    fm[key] = val;
  }
  return { frontmatter: fm, body: match[2] };
}

function extractTags(body: string, frontmatterTags: unknown): string[] {
  const tags = new Set<string>();
  if (Array.isArray(frontmatterTags)) {
    for (const t of frontmatterTags) tags.add(String(t).replace(/^#/, ""));
  } else if (typeof frontmatterTags === "string") {
    for (const t of frontmatterTags.split(/[\s,]+/)) if (t) tags.add(t.replace(/^#/, ""));
  }
  for (const m of body.matchAll(/(?:^|\s)#([A-Za-z0-9_/-]+)/g)) tags.add(m[1]);
  return [...tags];
}

async function collectMarkdownFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.name.startsWith(".")) continue;
    if (e.isDirectory()) {
      out.push(...(await collectMarkdownFiles(full)));
    } else if (e.isFile() && e.name.toLowerCase().endsWith(".md")) {
      out.push(full);
    }
  }
  return out;
}

export async function scanVault(opts: VaultConnectorOptions = {}): Promise<VaultNote[]> {
  const vaultPath = opts.vaultPath ?? DEFAULT_VAULT;
  const tag = (opts.tag ?? "review").toLowerCase();
  const files = await collectMarkdownFiles(vaultPath);
  const notes: VaultNote[] = [];
  for (const file of files) {
    const raw = await readFile(file, "utf8");
    const { frontmatter, body } = parseFrontmatter(raw);
    const tags = extractTags(body, frontmatter.tags);
    const reviewFlag =
      tags.map((t) => t.toLowerCase()).includes(tag) ||
      frontmatter.review === true ||
      frontmatter.review === "true" ||
      /#review\b/i.test(body);
    if (!reviewFlag) continue;
    const st = await stat(file);
    const title =
      (typeof frontmatter.title === "string" && frontmatter.title) ||
      path.basename(file, ".md");
    notes.push({
      path: file,
      relativePath: path.relative(vaultPath, file).replace(/\\/g, "/"),
      title,
      body: body.trim(),
      tags,
      reviewFlag: true,
      createdAt: parseFrontmatterDate(frontmatter) ?? st.mtime.toISOString(),
      updatedAt: st.mtime.toISOString(),
    });
  }
  return notes;
}

export function noteToItem(note: VaultNote): NewReviewItem {
  const rel = (note.relativePath ?? note.path).replace(/\\/g, "/");
  const id = `vault:note:${rel}`;
  return {
    id,
    source: "vault",
    kind: "note",
    title: `Note: ${note.title}`,
    body: note.body.slice(0, 500),
    url: note.path,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
    urgency: { priority: 0.6 },
    metadata: { path: note.path, relativePath: rel, tags: note.tags },
  };
}

export async function vaultConnector(opts: VaultConnectorOptions = {}): Promise<NewReviewItem[]> {
  const notes = await scanVault(opts);
  return notes.map(noteToItem);
}
