# ReviewRadar

Local-first review inbox merging PR comments, CI failures, vault notes and calendar events into one ranked queue. Every item shows why it matters and ends in a single next action.

## Layout

- `packages/reviewradar-core` — framework-free TypeScript library (store, connectors, ranking, actions)
- `packages/reviewradar-cli` — `reviewradar` CLI
- `web` — local web UI (plain Node server + static HTML/JS, no build step)

## Run locally

```sh
npm install
npm run build
npm test
npm run dev   # web UI on :5173
```

The web UI serves a ranked queue with reason badges, dry-run preview, approve/snooze/dismiss/open actions and CSV export.

Endpoints:

- `GET /api/queue` — ranked queue from the store (read-only; `?dryRun=1` previews connector items without writing). Only `POST /api/scan` writes to the store.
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

- `scan` pulls items from all connectors into the local SQLite store (`--dry-run` previews without writing).
- `queue` prints the ranked queue with scores, reasons and next actions.
- `next` prints the top item and its one concrete next action.

Default DB path is `./reviewradar.db`; override with `--db`.

## Configure connectors

All connectors are optional and degrade gracefully offline — with no configuration, ReviewRadar falls back to bundled fixtures so the queue always works.

### GitHub

Set `GITHUB_TOKEN` and pass `repo` (e.g. `octocat/hello-world`). Fetches open PRs, review comments and CI check status. On fetch failure or missing token/repo, it falls back to the bundled fixture.

```ts
import { githubConnector } from "reviewradar-core";
const items = await githubConnector({ token: process.env.GITHUB_TOKEN, repo: "owner/repo" });
```

Options: `token` (defaults to `GITHUB_TOKEN` env), `repo`, `apiBase` (default `https://api.github.com`), `fixturePath`, `fetchImpl` (injectable for tests).

### Vault (Obsidian)

Pass `vaultPath` to scan an Obsidian vault for notes tagged `#review` (or with `review: true` frontmatter).

```ts
import { vaultConnector } from "reviewradar-core";
const items = await vaultConnector({ vaultPath: "/path/to/vault", tag: "review" });
```

Options: `vaultPath`, `tag` (default `"review"`).

### Calendar

Pass `icsPath` to read a local `.ics` export; events within the prep window (default 48h) are flagged for prep.

```ts
import { calendarConnector } from "reviewradar-core";
const items = await calendarConnector({ icsPath: "/path/to/events.ics", prepWindowHours: 48 });
```

Options: `icsPath`, `prepWindowHours` (default 48), `now` (injectable reference time).

### Store

`ReviewStore` wraps a local SQLite database (`better-sqlite3`). Default path is `:memory:`; pass a file path for persistence. Migrations run automatically on open.

```ts
import { ReviewStore } from "reviewradar-core";
const store = new ReviewStore("./reviewradar.db");
store.upsert(item);
const items = store.list();
```

## Wrapping reviewradar-core

The core is framework-free TypeScript with no UI code. Import it from a VS Code extension or an Obsidian plugin:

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

### VS Code extension

Add `reviewradar-core` as a dependency, then in the extension host run a scan and render the ranked queue in a webview panel:

```ts
import * as vscode from "vscode";
import { ReviewStore, githubConnector, vaultConnector, calendarConnector, rankItems, nextAction } from "reviewradar-core";

export async function activate(context: vscode.ExtensionContext) {
  const store = new ReviewStore(context.globalStorageUri.fsPath + "/reviewradar.db");
  const items = [
    ...(await githubConnector({ repo: "owner/repo" })),
    ...(await vaultConnector({ vaultPath: "/path/to/vault" })),
    ...(await calendarConnector({ icsPath: "/path/to/events.ics" })),
  ];
  for (const item of items) store.upsert(item);
  const queue = rankItems(store.list());
  // render queue in a webview; each row shows item.reason and nextAction(item).label
}
```

### Obsidian plugin

Add `reviewradar-core` as a dependency and surface the queue in a sidebar view or command:

```ts
import { ReviewStore, vaultConnector, rankItems, nextAction } from "reviewradar-core";

export async function reviewQueue(vaultPath: string) {
  const items = await vaultConnector({ vaultPath });
  const store = new ReviewStore(":memory:");
  for (const item of items) store.upsert(item);
  return rankItems(store.list()).map((item) => ({ item, action: nextAction(item) }));
}
```

No UI code lives in core; the web UI and CLI are thin wrappers.
