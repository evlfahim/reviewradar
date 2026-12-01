import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { NewReviewItem } from "../types.js";

export interface CalendarEvent {
  uid: string;
  title: string;
  description: string;
  location?: string;
  start: string; // ISO 8601
  end?: string;
  url?: string;
}

export interface CalendarConnectorOptions {
  /** Path to an .ics file. Defaults to bundled fixture. */
  icsPath?: string;
  /** Hours ahead of start that an event needs prep (default 48). */
  prepWindowHours?: number;
  /** Reference "now" (injectable for tests). */
  now?: Date;
}

const DEFAULT_ICS = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "fixtures",
  "calendar",
  "events.ics"
);

function unfold(raw: string): string[] {
  const lines = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const out: string[] = [];
  for (const line of lines) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && out.length) {
      out[out.length - 1] += line.slice(1);
    } else {
      out.push(line);
    }
  }
  return out;
}

function parseDateTime(value: string): string | undefined {
  const v = value.trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (m) {
    const [, y, mo, d, h, mi, s, z] = m;
    const iso = `${y}-${mo}-${d}T${h}:${mi}:${s}${z ? "Z" : ""}`;
    const dt = new Date(iso);
    return isNaN(dt.getTime()) ? undefined : dt.toISOString();
  }
  const d = new Date(v);
  return isNaN(d.getTime()) ? undefined : d.toISOString();
}

export function parseIcs(raw: string): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  let current: Record<string, string> | null = null;
  for (const line of unfold(raw)) {
    const trimmed = line.trim();
    if (trimmed === "BEGIN:VEVENT") {
      current = {};
      continue;
    }
    if (trimmed === "END:VEVENT") {
      if (current) {
        const start = current.DTSTART ? parseDateTime(current.DTSTART) : undefined;
        if (start) {
          events.push({
            uid: current.UID ?? `${current.SUMMARY ?? "event"}-${start}`,
            title: current.SUMMARY ?? "(untitled event)",
            description: current.DESCRIPTION ?? "",
            location: current.LOCATION,
            start,
            end: current.DTEND ? parseDateTime(current.DTEND) : undefined,
            url: current.URL,
          });
        }
      }
      current = null;
      continue;
    }
    if (!current) continue;
    const idx = trimmed.indexOf(":");
    if (idx === -1) continue;
    const rawKey = trimmed.slice(0, idx);
    const value = trimmed.slice(idx + 1);
    const key = rawKey.split(";")[0].toUpperCase();
    // Unfold escapes
    const unescaped = value.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";");
    current[key] = unescaped;
  }
  return events;
}

export async function loadCalendar(icsPath = DEFAULT_ICS): Promise<CalendarEvent[]> {
  const raw = await readFile(icsPath, "utf8");
  return parseIcs(raw);
}

export function eventToItem(ev: CalendarEvent, now = new Date(), prepWindowHours = 48): NewReviewItem | null {
  const start = new Date(ev.start);
  const hoursUntil = (start.getTime() - now.getTime()) / 3600000;
  if (hoursUntil < -24 || hoursUntil > prepWindowHours) return null; // skip past (>1d) and far-future
  const urgency = Math.max(0.2, Math.min(0.95, 1 - hoursUntil / (prepWindowHours * 1.5)));
  return {
    id: `calendar:event:${ev.uid}`,
    source: "calendar",
    kind: "meeting",
    title: `Prep: ${ev.title}`,
    body: ev.description || `Meeting starting ${ev.start}`,
    url: ev.url,
    createdAt: now.toISOString(),
    dueAt: ev.start,
    urgency: { priority: Math.round(urgency * 100) / 100, dueAt: ev.start },
    metadata: { uid: ev.uid, location: ev.location, start: ev.start, end: ev.end },
  };
}

export async function calendarConnector(opts: CalendarConnectorOptions = {}): Promise<NewReviewItem[]> {
  const now = opts.now ?? new Date();
  const window = opts.prepWindowHours ?? 48;
  const events = await loadCalendar(opts.icsPath);
  const items: NewReviewItem[] = [];
  for (const ev of events) {
    const item = eventToItem(ev, now, window);
    if (item) items.push(item);
  }
  return items;
}
