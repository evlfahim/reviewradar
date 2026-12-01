#!/usr/bin/env node
import { parseArgs } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ReviewStore,
  githubConnector,
  vaultConnector,
  calendarConnector,
  rankItems,
  nextAction,
  itemsToCsv,
} from "reviewradar-core";
import type { NewReviewItem } from "reviewradar-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB = path.join(process.cwd(), "reviewradar.db");

const USAGE = `reviewradar — local-first review inbox

Usage:
  reviewradar scan [--dry-run] [--db <path>] [--json]
  reviewradar queue [--db <path>] [--json] [--csv] [--limit <n>]
  reviewradar next [--db <path>] [--json]

Commands:
  scan    Pull items from all connectors into the local store (or preview with --dry-run)
  queue   Print the ranked review queue
  next    Print the top item and its next action
`;

function parse(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      "dry-run": { type: "boolean", default: false },
      db: { type: "string" },
      json: { type: "boolean", default: false },
      csv: { type: "boolean", default: false },
      limit: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: true,
  });
  return { values };
}

async function collectItems(): Promise<NewReviewItem[]> {
  const [gh, vault, cal] = await Promise.all([
    githubConnector().catch(() => [] as NewReviewItem[]),
    vaultConnector().catch(() => [] as NewReviewItem[]),
    calendarConnector().catch(() => [] as NewReviewItem[]),
  ]);
  return [...gh, ...vault, ...cal];
}

function fmtAge(createdAt: string): string {
  const h = (Date.now() - new Date(createdAt).getTime()) / 3600000;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m`;
  if (h < 24) return `${Math.round(h)}h`;
  return `${Math.round(h / 24)}d`;
}

async function cmdScan(values: { "dry-run": boolean; db?: string; json: boolean }) {
  const items = await collectItems();
  if (values["dry-run"]) {
    if (values.json) {
      console.log(JSON.stringify({ dryRun: true, count: items.length, items: items.map((i) => ({ id: i.id, source: i.source, kind: i.kind, title: i.title })) }, null, 2));
    } else {
      console.log(`Dry run — ${items.length} item(s) would be ingested:`);
      for (const i of items) console.log(`  [${i.source}] ${i.title}`);
    }
    return;
  }
  const dbPath = values.db ?? DEFAULT_DB;
  const store = new ReviewStore(dbPath);
  try {
    for (const i of items) store.upsert(i);
    if (values.json) {
      console.log(JSON.stringify({ dryRun: false, count: items.length, db: dbPath }, null, 2));
    } else {
      console.log(`Scanned ${items.length} item(s) into ${dbPath}`);
    }
  } finally {
    store.close();
  }
}

async function cmdQueue(values: { db?: string; json: boolean; csv: boolean; limit?: string }) {
  const dbPath = values.db ?? DEFAULT_DB;
  const store = new ReviewStore(dbPath);
  try {
    const ranked = rankItems(store.list());
    const limit = values.limit ? Number(values.limit) : undefined;
    const shown = limit ? ranked.slice(0, limit) : ranked;
    if (values.csv) {
      process.stdout.write(itemsToCsv(shown.map((r) => r.item)));
      if (shown.length === 0) process.exitCode = 1;
      return;
    }
    if (values.json) {
      console.log(JSON.stringify(shown.map((r) => ({ ...r, nextAction: nextAction(r.item) })), null, 2));
      if (shown.length === 0) process.exitCode = 1;
      return;
    }
    if (shown.length === 0) {
      console.log("Queue is empty. Run `reviewradar scan` to ingest items.");
      process.exitCode = 1;
      return;
    }
    shown.forEach((r, idx) => {
      console.log(`${idx + 1}. [${r.item.source}/${r.item.kind}] ${r.item.title}`);
      console.log(`   score ${r.score.toFixed(2)} · ${r.reason}`);
      console.log(`   next: ${nextAction(r.item).label} — ${nextAction(r.item).hint}`);
    });
  } finally {
    store.close();
  }
}

async function cmdNext(values: { db?: string; json: boolean }) {
  const dbPath = values.db ?? DEFAULT_DB;
  const store = new ReviewStore(dbPath);
  try {
    const ranked = rankItems(store.list());
    const top = ranked[0];
    if (!top) {
      if (values.json) console.log(JSON.stringify({ item: null }));
      else console.log("Queue is empty. Run `reviewradar scan` to ingest items.");
      process.exitCode = 1;
      return;
    }
    const action = nextAction(top.item);
    if (values.json) {
      console.log(JSON.stringify({ item: top.item, score: top.score, reason: top.reason, nextAction: action }, null, 2));
      return;
    }
    console.log(`Top item: ${top.item.title}`);
    console.log(`  source: ${top.item.source}/${top.item.kind} · score ${top.score.toFixed(2)} · ${fmtAge(top.item.createdAt)} old`);
    console.log(`  why: ${top.reason}`);
    if (top.item.url) console.log(`  url: ${top.item.url}`);
    console.log(`  next action: ${action.label} — ${action.hint}`);
  } finally {
    store.close();
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    console.log(USAGE);
    process.exit(cmd ? 0 : 1);
  }
  const { values } = parse(argv);
  if (values.help) {
    console.log(USAGE);
    return;
  }
  switch (cmd) {
    case "scan": return cmdScan(values as never);
    case "queue": return cmdQueue(values as never);
    case "next": return cmdNext(values as never);
    default:
      console.error(`Unknown command: ${cmd}\n`);
      console.error(USAGE);
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(`reviewradar: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
