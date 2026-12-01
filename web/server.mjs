import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ReviewStore, githubConnector, vaultConnector, calendarConnector,
  rankItems, nextAction, itemsToCsv,
} from "reviewradar-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 5173);
const DB_PATH = process.env.REVIEWRADAR_DB ?? path.join(__dirname, "reviewradar.db");

const store = new ReviewStore(DB_PATH);

async function collectItems() {
  const [gh, vault, cal] = await Promise.all([
    githubConnector().catch(() => []),
    vaultConnector().catch(() => []),
    calendarConnector().catch(() => []),
  ]);
  return [...gh, ...vault, ...cal];
}

function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "Content-Type": type, "Access-Control-Allow-Origin": "*" });
  res.end(body);
}

async function readBody(req) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  try { return JSON.parse(raw || "{}"); } catch { return {}; }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  const p = url.pathname;

  try {
    if (p === "/api/queue" && req.method === "GET") {
      const dryRun = url.searchParams.get("dryRun") === "1";
      if (dryRun) {
        const items = await collectItems();
        const ranked = rankItems(items.map((i) => ({ ...i, status: "pending", updatedAt: i.updatedAt ?? new Date().toISOString(), metadata: i.metadata ?? {}, urgency: i.urgency ?? {} })));
        return send(res, 200, JSON.stringify({ dryRun: true, items: ranked.map((r) => ({ ...r, nextAction: nextAction(r.item) })) }));
      }
      // Read-only: never writes to the store. Scan is the only writer.
      const ranked = rankItems(store.list());
      return send(res, 200, JSON.stringify({ dryRun: false, items: ranked.map((r) => ({ ...r, nextAction: nextAction(r.item) })) }));
    }

    if (p === "/api/scan" && req.method === "POST") {
      const body = await readBody(req);
      const items = await collectItems();
      if (body.dryRun) {
        return send(res, 200, JSON.stringify({ dryRun: true, count: items.length, items: items.map((i) => ({ id: i.id, title: i.title, source: i.source })) }));
      }
      for (const i of items) store.upsert(i);
      return send(res, 200, JSON.stringify({ dryRun: false, count: items.length }));
    }

    if (p === "/api/action" && req.method === "POST") {
      const body = await readBody(req);
      const { id, action, snoozeHours } = body;
      if (!id || !action) return send(res, 400, JSON.stringify({ error: "id and action required" }));
      if (action === "approve") store.setStatus(id, "approved");
      else if (action === "dismiss") store.setStatus(id, "dismissed");
      else if (action === "snooze") {
        const hours = Number(snoozeHours ?? 24);
        const until = new Date(Date.now() + hours * 3600000).toISOString();
        store.setStatus(id, "snoozed", until);
      } else if (action === "open") {
        const item = store.get(id);
        return send(res, 200, JSON.stringify({ url: item?.url ?? null }));
      } else return send(res, 400, JSON.stringify({ error: "unknown action" }));
      return send(res, 200, JSON.stringify({ ok: true }));
    }

    if (p === "/api/export.csv" && req.method === "GET") {
      const ranked = rankItems(store.list());
      return send(res, 200, itemsToCsv(ranked.map((r) => r.item)), "text/csv");
    }

    if (p === "/" || p === "/index.html") {
      const html = await readFile(path.join(__dirname, "index.html"), "utf8");
      return send(res, 200, html, "text/html; charset=utf-8");
    }
    if (p === "/app.js") {
      const js = await readFile(path.join(__dirname, "app.js"), "utf8");
      return send(res, 200, js, "text/javascript; charset=utf-8");
    }
    if (p === "/style.css") {
      const css = await readFile(path.join(__dirname, "style.css"), "utf8");
      return send(res, 200, css, "text/css; charset=utf-8");
    }

    return send(res, 404, "Not found", "text/plain");
  } catch (err) {
    return send(res, 500, JSON.stringify({ error: String(err) }));
  }
});

server.listen(PORT, () => {
  console.log(`ReviewRadar UI on http://localhost:${PORT}`);
});
