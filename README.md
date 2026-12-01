# ReviewRadar

**A local-first review inbox that merges PR comments, CI failures, vault notes and calendar events into one ranked queue — every item shows why it matters and ends in a single next action.**

> Screenshots: none yet — drop captures into `docs/screenshots/` and reference them here.

## Why it's better

| Tool | What it does | What it misses |
| --- | --- | --- |
| Unterm cockpit | Agent-centric session cockpit | Not review-centric — ranks agent sessions, not human review work |
| Inbox Declutter | Sender-clustered email cleanup | No cross-source ranking or reasons |
| InboxPilot | CSV-only triage | No live sources, no actionable next step |
| Moonrank / InboxSweep / Thoughts Mapper | Single-source or single-domain inboxes | No cross-source ranked queue with reasons |

ReviewRadar unifies PRs, CI, notes and calendar into one ranked queue with explicit priority reasons and a review-first next action per item.

## Features

- Unified local SQLite store ingesting GitHub PR comments, CI status, Obsidian vault notes and calendar events
- Deterministic rule-based ranking (urgency, age, source weight, calendar proximity) with human-readable reasons
- Review-first queue UI: approve / snooze / dismiss / open — nothing changes externally without confirmation
- One-click next action per item (reply, re-run CI, open note, prep for meeting)
- Dry-run/preview mode and CSV export
- Local-first: no external APIs required for core; optional GitHub/calendar connectors
- Core logic as a plain library — wrap it as a VS Code extension or Obsidian plugin

## Install and run

```sh
npm install
npm run build
npm test
npm run dev   # web UI on :5173
```

CLI:

```sh
node packages/reviewradar-cli/dist/cli.js scan [--dry-run] [--db <path>] [--json]
node packages/reviewradar-cli/dist/cli.js queue [--db <path>] [--json] [--csv] [--limit <n>]
node packages/reviewradar-cli/dist/cli.js next [--db <path>] [--json]
```

`scan` ingests connectors into the local SQLite store (`--dry-run` previews without writing). `queue` prints the ranked queue; `next` prints the top item and its one concrete next action. Both exit non-zero with a hint to run `scan` when the queue is empty. Default DB path is `./reviewradar.db`; override with `--db`.

## Tests

```sh
npm test
```

Runs vitest across `reviewradar-core` (ranking, store, connectors, actions, smoke) and `reviewradar-cli`.

## Connectors

All connectors are optional and degrade gracefully offline — with no configuration, ReviewRadar falls back to bundled fixtures so the queue always works.

- **GitHub** — set `GITHUB_TOKEN` and pass `repo` (e.g. `owner/repo`). Fetches open PRs, review comments and CI check status.
- **Vault (Obsidian)** — pass `vaultPath`; scans notes tagged `#review` (or with `review: true` frontmatter).
- **Calendar** — pass `icsPath`; events within the prep window (default 48h) are flagged for prep.

## Becoming a plugin

`reviewradar-core` is framework-free TypeScript with no UI code. Import it from a VS Code extension (webview panel) or an Obsidian plugin:

```ts
import {
  ReviewStore,
  githubConnector,
  vaultConnector,
  calendarConnector,
  rankItems,
  nextAction,
  itemsToCsv,
} from "reviewradar-core";
```

See the full connector options and extension/plugin examples in the source (`packages/reviewradar-core/src`) and the CLI/web wrappers.

## Layout

- `packages/reviewradar-core` — framework-free TypeScript library (store, connectors, ranking, actions)
- `packages/reviewradar-cli` — `reviewradar` CLI
- `web` — local web UI (plain Node server + static HTML/JS, no build step)
