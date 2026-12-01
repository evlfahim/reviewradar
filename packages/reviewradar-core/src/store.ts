import Database from "better-sqlite3";
import type { NewReviewItem, ReviewItem, ReviewStatus } from "./types.js";
import { normalizeItem } from "./types.js";

export interface Migration {
  id: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    id: "001_items",
    sql: `
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL CHECK (source IN ('github','ci','vault','calendar')),
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  due_at TEXT,
  priority REAL,
  pinned INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','snoozed','dismissed','approved')),
  snoozed_until TEXT,
  metadata TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_items_status ON items(status);
CREATE INDEX IF NOT EXISTS idx_items_source ON items(source);
CREATE INDEX IF NOT EXISTS idx_items_due_at ON items(due_at);
`,
  },
];

interface Row {
  id: string;
  source: ReviewItem["source"];
  kind: string;
  title: string;
  body: string;
  url: string | null;
  created_at: string;
  updated_at: string;
  due_at: string | null;
  priority: number | null;
  pinned: number;
  status: ReviewStatus;
  snoozed_until: string | null;
  metadata: string;
}

function rowToItem(row: Row): ReviewItem {
  let metadata: Record<string, unknown> = {};
  try {
    metadata = JSON.parse(row.metadata) as Record<string, unknown>;
  } catch {
    metadata = {};
  }
  return {
    id: row.id,
    source: row.source,
    kind: row.kind,
    title: row.title,
    body: row.body,
    url: row.url ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    dueAt: row.due_at ?? undefined,
    urgency: {
      priority: row.priority ?? undefined,
      dueAt: row.due_at ?? undefined,
      pinned: row.pinned === 1,
    },
    status: row.status,
    snoozedUntil: row.snoozed_until ?? undefined,
    metadata,
  };
}

export class ReviewStore {
  private db: Database.Database;

  constructor(path = ":memory:") {
    this.db = new Database(path);
    this.db.pragma("journal_mode = WAL");
    this.migrate();
  }

  private migrate(): void {
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL)"
    );
    const applied = new Set(
      (this.db.prepare("SELECT id FROM schema_migrations").all() as { id: string }[]).map(
        (r) => r.id
      )
    );
    const insert = this.db.prepare(
      "INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)"
    );
    for (const m of MIGRATIONS) {
      if (applied.has(m.id)) continue;
      this.db.transaction(() => {
        this.db.exec(m.sql);
        insert.run(m.id, new Date().toISOString());
      })();
    }
  }

  upsert(item: NewReviewItem): ReviewItem {
    const normalized = normalizeItem(item);
    this.db
      .prepare(
        `INSERT INTO items (id, source, kind, title, body, url, created_at, updated_at, due_at, priority, pinned, status, snoozed_until, metadata)
         VALUES (@id, @source, @kind, @title, @body, @url, @createdAt, @updatedAt, @dueAt, @priority, @pinned, @status, @snoozedUntil, @metadata)
         ON CONFLICT(id) DO UPDATE SET
           source=excluded.source, kind=excluded.kind, title=excluded.title, body=excluded.body,
           url=excluded.url, updated_at=excluded.updated_at, due_at=excluded.due_at,
           priority=excluded.priority, pinned=excluded.pinned, metadata=excluded.metadata`
      )
      .run({
        id: normalized.id,
        source: normalized.source,
        kind: normalized.kind,
        title: normalized.title,
        body: normalized.body,
        url: normalized.url ?? null,
        createdAt: normalized.createdAt,
        updatedAt: normalized.updatedAt,
        dueAt: normalized.dueAt ?? normalized.urgency.dueAt ?? null,
        priority: normalized.urgency.priority ?? null,
        pinned: normalized.urgency.pinned ? 1 : 0,
        status: normalized.status,
        snoozedUntil: normalized.snoozedUntil ?? null,
        metadata: JSON.stringify(normalized.metadata),
      });
    return this.get(normalized.id)!;
  }

  get(id: string): ReviewItem | undefined {
    const row = this.db.prepare("SELECT * FROM items WHERE id = ?").get(id) as Row | undefined;
    return row ? rowToItem(row) : undefined;
  }

  list(filter?: { status?: ReviewStatus; source?: ReviewItem["source"] }): ReviewItem[] {
    const where: string[] = [];
    const params: Record<string, unknown> = {};
    if (filter?.status) {
      where.push("status = @status");
      params.status = filter.status;
    }
    if (filter?.source) {
      where.push("source = @source");
      params.source = filter.source;
    }
    const sql = `SELECT * FROM items ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC`;
    const rows = this.db.prepare(sql).all(params) as Row[];
    return rows.map(rowToItem);
  }

  setStatus(id: string, status: ReviewStatus, snoozedUntil?: string): ReviewItem | undefined {
    const existing = this.get(id);
    if (!existing) return undefined;
    this.db
      .prepare(
        "UPDATE items SET status = ?, snoozed_until = ?, updated_at = ? WHERE id = ?"
      )
      .run(status, snoozedUntil ?? null, new Date().toISOString(), id);
    return this.get(id);
  }

  delete(id: string): boolean {
    const res = this.db.prepare("DELETE FROM items WHERE id = ?").run(id);
    return res.changes > 0;
  }

  close(): void {
    this.db.close();
  }
}
