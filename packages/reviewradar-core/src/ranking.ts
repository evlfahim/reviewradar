import type { ReviewItem } from "./types.js";

export interface RankedItem {
  item: ReviewItem;
  score: number; // 0..1
  reason: string;
}

export interface RankOptions {
  now?: Date;
}

const SOURCE_WEIGHT: Record<ReviewItem["source"], number> = {
  ci: 1.0,
  github: 0.8,
  calendar: 0.7,
  vault: 0.5,
};

function hoursBetween(a: Date, b: Date): number {
  return (b.getTime() - a.getTime()) / 3600000;
}

function formatAge(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m old`;
  if (hours < 24) return `${Math.round(hours)}h old`;
  return `${Math.round(hours / 24)}d old`;
}

function formatDue(hoursUntil: number): string {
  if (hoursUntil < 0) return `overdue by ${formatAge(-hoursUntil).replace(" old", "")}`;
  if (hoursUntil < 1) return "due in <1h";
  if (hoursUntil < 24) return `due in ${Math.round(hoursUntil)}h`;
  return `due in ${Math.round(hoursUntil / 24)}d`;
}

export function scoreItem(item: ReviewItem, now = new Date()): { score: number; reason: string } {
  const created = new Date(item.createdAt);
  const ageHours = Math.max(0, hoursBetween(created, now));
  const ageScore = Math.min(1, ageHours / 48);

  const priority = item.urgency.priority ?? 0.5;
  const sourceWeight = SOURCE_WEIGHT[item.source] ?? 0.5;

  let proximity = 0;
  let duePart = "";
  const due = item.dueAt ?? item.urgency.dueAt;
  if (due) {
    const hoursUntil = hoursBetween(now, new Date(due));
    proximity = hoursUntil < 0 ? 1 : Math.max(0, 1 - hoursUntil / 48);
    duePart = formatDue(hoursUntil);
  }

  const pinned = item.urgency.pinned ? 1 : 0;

  let score =
    0.45 * priority +
    0.2 * ageScore +
    0.15 * sourceWeight +
    0.2 * proximity +
    0.1 * pinned;
  score = Math.max(0, Math.min(1, score));

  const parts: string[] = [];
  parts.push(`${item.source} · ${item.kind}`);
  parts.push(formatAge(ageHours));
  if (duePart) parts.push(duePart);
  if (item.urgency.pinned) parts.push("pinned");
  if (priority >= 0.8) parts.push("high priority");
  else if (priority <= 0.3) parts.push("low priority");
  const reason = parts.join(" · ");

  return { score: Math.round(score * 1000) / 1000, reason };
}

export function rankItems(items: ReviewItem[], opts: RankOptions = {}): RankedItem[] {
  const now = opts.now ?? new Date();
  return items
    .filter((i) => i.status !== "dismissed" && i.status !== "approved")
    .map((item) => {
      const { score, reason } = scoreItem(item, now);
      return { item, score, reason };
    })
    .sort((a, b) => b.score - a.score);
}
