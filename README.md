# ReviewRadar

Local-first review inbox merging PR comments, CI failures, vault notes and calendar events into one ranked queue. Every item shows why it matters and ends in a single next action.

## Layout
- `packages/reviewradar-core` — framework-free TypeScript library (store, connectors, ranking, actions)
- `packages/reviewradar-cli` — `reviewradar` CLI
- `web` — local web UI (plain Node server + static HTML/JS, no build step)

## Develop
```sh
npm install
npm run build
npm test
npm run dev   # web UI on :5173
```

## Web UI
`npm run dev` starts the local server. It serves a ranked queue with reason badges, dry-run preview, approve/snooze/dismiss/open actions and CSV export (`/api/export.csv`).

Endpoints:
- `GET /api/queue` — ranked queue (`?dryRun=1` previews without writing to the store)
- `POST /api/scan` — ingest connectors into the SQLite store (`{"dryRun":true}` previews)
- `POST /api/action` — `{id, action: approve|snooze|dismiss|open, snoozeHours?}`
- `GET /api/export.csv` — CSV export of the ranked queue

## CLI
```sh
node packages/reviewradar-cli/dist/cli.js scan [--dry-run] [--db <path>] [--json]
node packages/reviewradar-cli/dist/cli.js queue [--db <path>] [--json] [--csv] [--limit <n>]
node packages/reviewradar-cli/dist/cli.js next [--db <path>] [--json]
```
Or via the `reviewradar` bin once the workspace is linked (`npm install` at the root).
`scan` pulls items from all connectors into the local SQLite store (`--dry-run` previews without writing).
`queue` prints the ranked queue with scores, reasons and next actions.
`next` prints the top item and its one concrete next action.
Default DB path is `./reviewradar.db`; override with `--db`.

## Connectors
- **GitHub** — set `GITHUB_TOKEN` and pass `repo` (e.g. `octocat/hello-world`); falls back to bundled fixture offline.
- **Vault** — pass `vaultPath` to scan an Obsidian vault for `#review`-tagged notes (or `review: true` frontmatter).
- **Calendar** — pass `icsPath` to read a local `.ics` export; events within the prep window (default 48h) are flagged.

## Wrapping reviewradar-core
The core is framework-free TypeScript. Import it from a VS Code extension (webview panel) or an Obsidian plugin:
```ts
import { ReviewStore, githubConnector, vaultConnector, calendarConnector, rankItems, nextAction } from "reviewradar-core";
```
No UI code lives in core; the web UI and CLI are thin wrappers.
