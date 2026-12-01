# Changelog

## 0.1.0

Initial release.

- Unified local SQLite store (`better-sqlite3`) with migrations
- Connectors: GitHub (PRs, review comments, CI status; env token, fixture fallback), Obsidian vault (`#review` notes), calendar (local `.ics` prep window)
- Deterministic rule-based ranking (urgency, age, source weight, calendar proximity) with human-readable reasons
- Review-first queue UI: approve / snooze / dismiss / open, dry-run preview, CSV export
- CLI: `reviewradar scan`, `reviewradar queue`, `reviewradar next` (non-zero exit when queue is empty)
- Core as a framework-free TypeScript library, wrap-ready for VS Code extension or Obsidian plugin
