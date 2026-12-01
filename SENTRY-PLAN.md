# ReviewRadar

> A local-first review inbox that merges PR comments, CI failures, vault notes and calendar events into one ranked queue where every item shows why it matters and ends in a single next action.

Task: ReviewRadar: local-first review inbox merging PR comments, CI failures, vault notes and calendar into a ranked queue with reasons; better than dashboards by ending in the next review action #productivity #obsidian #vscode _(idea from Jarvis)_

## Why it is better than what exists
- Unterm: cockpit is agent-centric, not review-centric — ReviewRadar ranks human review work across sources instead of agent sessions
- Inbox Declutter: sender-clustered email cleanup, no cross-source ranking or reasons — ReviewRadar unifies PRs, CI, notes and calendar with explicit priority reasons
- InboxPilot: CSV-only triage with no live sources or actionable next step — ReviewRadar pulls live data and always ends in one concrete action
- Moonrank/InboxSweep/Thoughts Mapper: single-source or single-domain inboxes — ReviewRadar is a cross-source ranked queue with reasons and review-first actions

## Features
- Unified local SQLite store ingesting GitHub PR comments, CI status, Obsidian vault notes and calendar events
- Deterministic rule-based ranking (urgency, age, source weight, calendar proximity) with human-readable reasons per item
- Review-first queue UI: approve/snooze/dismiss/open, nothing changes externally without confirmation
- One-click next action per item (reply, re-run CI, open note, prep for meeting)
- Dry-run/preview mode and CSV export like InboxPilot
- Local-first: no external APIs required for core; optional GitHub/calendar connectors
- Core logic as a plain library so it can be wrapped as a VS Code extension or Obsidian plugin

## Stack
TypeScript/Node (core library) + local SQLite (better-sqlite3) + a lightweight local web UI (Vite/React or plain HTML), no paid services

## Becoming a plugin
Core logic lives in a framework-free TypeScript package (reviewradar-core) with a CLI; wrap it as a VS Code extension (webview panel) or Obsidian plugin by importing the same package — no UI code in core

## Steps
- [x] 1. Scaffold npm workspace: reviewradar-core (TS library) + reviewradar-cli + web UI; add vitest and a passing smoke test
- [x] 2. Define the unified ReviewItem schema (id, source, title, body, timestamps, urgency hints) and a SQLite migration for the items table
- [x] 3. Implement GitHub connector: fetch open PRs, review comments and CI check status into the store (token from env, offline fallback to fixtures)
- [x] 4. Implement vault connector: scan Obsidian vault for notes tagged/flagged for review (e.g. #review) into the store
- [x] 5. Implement calendar connector: read local calendar events (ics/icalendar export) and flag items needing prep before meetings
- [x] 6. Implement ranking engine: score by urgency, age, source weight and calendar proximity; emit a human-readable reason string per item
- [x] 7. Build the review queue UI: ranked list, reason badges, dry-run preview, approve/snooze/dismiss/open actions, CSV export
- [x] 8. Add CLI: `reviewradar scan`, `reviewradar queue`, `reviewradar next` printing the top item and its next action
- [x] 9. Add tests for ranking and each connector with fixture data; ensure `npm test` passes
- [x] 10. Write README: how to run locally, how to configure connectors, and how to wrap reviewradar-core as a VS Code extension or Obsidian plugin
- [x] 11. Use file mtime or frontmatter date (fall back to mtime) instead of birthtime for vault createdAt
- [x] 12. Make GET /api/queue read-only (only scan writes) or make dryRun the default for reads
- [x] 13. Derive vault item ids from vault-relative paths, not absolute paths
- [ ] 14. Exit non-zero (e.g. 1) from `next`/`queue` when the queue is empty and suggest running `scan`
