/**
 * Unified ReviewItem schema.
 *
 * Every connector (GitHub PR comments, CI failures, vault notes, calendar
 * events) normalizes its records into this shape before they hit the store.
 */

export type ReviewSource = "github" | "ci" | "vault" | "calendar";

export type ReviewStatus = "pending" | "snoozed" | "dismissed" | "approved";

export interface UrgencyHints {
  /** 0 (low) .. 1 (critical). Connectors may set this explicitly. */
  priority?: number;
  /** Optional explicit due date (ISO 8601). */
  dueAt?: string;
  /** Optional pinned flag — pinned items always rank high. */
  pinned?: boolean;
}

export interface ReviewItem {
  /** Stable id, e.g. `github:pr:123:comment:456`. */
  id: string;
  source: ReviewSource;
  /** Connector-specific kind, e.g. "pr-comment", "ci-failure", "note", "meeting". */
  kind: string;
  title: string;
  body: string;
  /** External URL to open the item. */
  url?: string;
  /** ISO 8601 timestamps. */
  createdAt: string;
  updatedAt: string;
  /** Optional due date (ISO 8601). */
  dueAt?: string;
  urgency: UrgencyHints;
  status: ReviewStatus;
  /** ISO 8601 — when the item should resurface after a snooze. */
  snoozedUntil?: string;
  /** Connector-specific extras, stored as JSON. */
  metadata: Record<string, unknown>;
}

export type NewReviewItem = Omit<ReviewItem, "status" | "snoozedUntil" | "updatedAt"> & {
  status?: ReviewStatus;
  updatedAt?: string;
};

export function normalizeItem(item: NewReviewItem): ReviewItem {
  const now = new Date().toISOString();
  return {
    ...item,
    status: item.status ?? "pending",
    updatedAt: item.updatedAt ?? now,
    urgency: item.urgency ?? {},
    metadata: item.metadata ?? {},
  };
}
