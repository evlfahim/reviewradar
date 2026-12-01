# ReviewRadar

Local-first review inbox merging PR comments, CI failures, vault notes and calendar events into one ranked queue.

## Layout
- `packages/reviewradar-core` — framework-free TypeScript library (core logic)
- `packages/reviewradar-cli` — `reviewradar` CLI
- `web` — local web UI (Vite)

## Develop
```sh
npm install
npm run build
npm test
npm run dev   # web UI on :5173
```

## CLI
```sh
node packages/reviewradar-cli/dist/cli.js
```
