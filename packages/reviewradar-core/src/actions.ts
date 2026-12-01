import type { ReviewItem } from "./types.js";

export interface NextAction {
  label: string;
  hint: string;
}

/** One concrete next action per item, based on source/kind. */
export function nextAction(item: ReviewItem): NextAction {
  if (item.source === "ci" || item.kind === "ci-failure") {
    return { label: "Re-run CI", hint: "Re-run the failing check and re-check the PR." };
  }
  if (item.source === "github" && item.kind === "pr-comment") {
    return { label: "Reply to comment", hint: "Reply to the reviewer comment on the PR." };
  }
  if (item.source === "github") {
    return { label: "Review PR", hint: "Open the PR and leave an approve/request-changes review." };
  }
  if (item.source === "vault") {
    return { label: "Open note", hint: "Open the note and confirm it is resolved or re-flag it." };
  }
  if (item.source === "calendar") {
    return { label: "Prep for meeting", hint: "Review the meeting details and notes before it starts." };
  }
  return { label: "Review item", hint: "Open the item and decide what to do." };
}

function csvEscape(value: unknown): string {
  const s = value === undefined || value === null ? "" : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function itemsToCsv(items: ReviewItem[]): string {
  const header = ["id", "source", "kind", "title", "status", "createdAt", "dueAt", "priority", "url"];
  const rows = items.map((i) => [
    i.id, i.source, i.kind, i.title, i.status, i.createdAt, i.dueAt ?? "",
    i.urgency.priority ?? "", i.url ?? "",
  ]);
  return [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n") + "\n";
}
