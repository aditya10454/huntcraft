const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const huntId = encodeURIComponent(new URLSearchParams(location.search).get("h") || "demo");
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
async function api(path, method = "GET", body, headers = {}) {
  const r = await fetch(path, { method, headers: { "content-type": "application/json", ...headers }, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Something went wrong");
  return data;
}
// Winding treasure map. Solved stops show their place name; X marks the treasure.
function drawMap(total, solved, places = []) {
  const gap = 90, h = total * gap + 30;
  const pts = Array.from({ length: total }, (_, i) => [i % 2 ? 290 : 70, 45 + i * gap]);
  const path = pts.map(([x, y], i) => i ? `C ${pts[i - 1][0]} ${y - gap / 2}, ${x} ${y - gap / 2}, ${x} ${y}` : `M ${x} ${y}`).join(" ");
  const stops = pts.map(([x, y], i) => {
    const done = i < solved, now = i === solved;
    const mark = done ? "✓" : i === total - 1 ? "✕" : i + 1;
    const label = done ? places[i] : now ? "You are here" : "???";
    return `<g class="${now ? "pulse" : ""}"><circle cx="${x}" cy="${y}" r="22" fill="${done || now ? "var(--accent)" : "var(--card)"}" stroke="var(--path)" stroke-width="3"/>
      <text x="${x}" y="${y + 6}" text-anchor="middle" font-size="18" font-weight="700" fill="${done || now ? "#fff" : "var(--ink)"}">${mark}</text></g>
      <text x="${i % 2 ? x - 32 : x + 32}" y="${y + 5}" text-anchor="${i % 2 ? "end" : "start"}" font-size="14" fill="var(--ink)">${esc(String(label).slice(0, 24))}</text>`;
  }).join("");
  return `<svg class="map" viewBox="0 0 360 ${h}" role="img" aria-label="Treasure map, ${solved} of ${total} stops solved"><path d="${path}" fill="none" stroke="var(--path)" stroke-width="4" stroke-dasharray="3 10" stroke-linecap="round"/>${stops}</svg>`;
}
const boardTable = (teams) => teams.length
  ? `<table><tr><th>#</th><th>Team</th><th>Stops</th><th>Time</th></tr>${teams.map((t, i) =>
      `<tr><td>${["🥇", "🥈", "🥉"][i] || i + 1}</td><td>${esc(t.name)}</td><td>${t.solved}/${t.total}${t.finished ? " 🏁" : ""}</td><td>${mmss(t.seconds)}</td></tr>`).join("")}</table>`
  : `<p class="muted">No teams yet.</p>`;
