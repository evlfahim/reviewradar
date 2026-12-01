const queue = document.getElementById("queue");
const status = document.getElementById("status");
const btnScan = document.getElementById("btn-scan");
const btnDry = document.getElementById("btn-dryrun");
const btnCsv = document.getElementById("btn-csv");

function esc(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

function render(items, dryRun) {
  if (!items.length) {
    queue.innerHTML = `<div class="empty">${dryRun ? "Dry-run: no items would be ingested." : "Queue is empty. Run Scan to pull from connectors."}</div>`;
    return;
  }
  queue.innerHTML = items.map((r) => {
    const it = r.item;
    const url = it.url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener">open</a>` : "";
    return `<article class="item" data-id="${esc(it.id)}">
      <div class="badges">
        <span class="badge source-${esc(it.source)}">${esc(it.source)}</span>
        <span class="badge">${esc(it.kind)}</span>
        <span class="badge">score ${r.score.toFixed(2)}</span>
        <span class="badge">${esc(it.status)}</span>
      </div>
      <h2>${esc(it.title)}</h2>
      <p class="reason">${esc(r.reason)}</p>
      ${it.body ? `<p class="body">${esc(it.body.slice(0, 400))}</p>` : ""}
      <div class="next"><strong>Next:</strong> ${esc(r.nextAction.label)} — ${esc(r.nextAction.hint)}</div>
      <div class="actions">
        <button data-act="approve">Approve</button>
        <button data-act="snooze">Snooze 24h</button>
        <button data-act="dismiss">Dismiss</button>
        ${url ? `<button data-act="open">Open</button>` : ""}
      </div>
    </article>`;
  }).join("");
}

async function load(dryRun = false) {
  status.textContent = "Loading…";
  try {
    const res = await fetch(`/api/queue${dryRun ? "?dryRun=1" : ""}`);
    const data = await res.json();
    render(data.items ?? [], dryRun);
    status.textContent = dryRun ? `Dry-run: ${data.items.length} item(s)` : `${data.items.length} item(s)`;
  } catch (e) {
    status.textContent = "Error: " + e.message;
  }
}

queue.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const article = btn.closest("article");
  const id = article?.dataset.id;
  if (!id) return;
  const action = btn.dataset.act;
  if (action === "open") {
    const res = await fetch("/api/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action: "open" }) });
    const data = await res.json();
    if (data.url) window.open(data.url, "_blank");
    return;
  }
  const body = { id, action };
  if (action === "snooze") body.snoozeHours = 24;
  await fetch("/api/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  await load(false);
});

btnScan.addEventListener("click", async () => {
  status.textContent = "Scanning…";
  await fetch("/api/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  await load(false);
});
btnDry.addEventListener("click", () => load(true));
btnCsv.addEventListener("click", () => {});

load(false);
