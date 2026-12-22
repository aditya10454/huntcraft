const store = {
  get() { try { return localStorage.getItem("team-" + huntId) || ""; } catch { return this.v || ""; } },
  set(v) { this.v = v; try { localStorage.setItem("team-" + huntId, v); } catch {} },
};
let view;
const head = () => ({ "x-team": store.get() });

function render(msg = "") {
  document.body.className = view.theme;
  let body;
  if (!view.team) {
    body = `<p>${esc(view.intro)}</p><form class="card" id="join"><label>Team name</label><input id="name" maxlength="30" required><button>Start the hunt</button></form>${drawMap(view.total, -1)}`;
  } else if (view.finished) {
    body = `<div class="card"><h2>🏆 Treasure found, ${esc(view.team)}!</h2><a class="button" href="board.html?h=${huntId}">See the leaderboard</a></div>${drawMap(view.total, view.solved, view.places)}`;
  } else {
    body = `<form class="card" id="answer"><h2>Stop ${view.solved + 1} of ${view.total}</h2><p>${esc(view.riddle)}</p>
      ${view.hint ? `<p class="muted">💡 ${esc(view.hint)}</p>` : ""}
      <label>Your answer</label><input id="given" autocomplete="off" required><button>Check</button>
      ${view.hasHint && !view.hint ? `<button type="button" class="ghost" id="hint">Hint (+1 min)</button>` : ""}</form>
      ${drawMap(view.total, view.solved, view.places)}`;
  }
  $("#app").innerHTML = `<h1>${esc(view.title)}</h1><p id="msg" role="status">${esc(msg)}</p>${body}`;
}

async function refresh(msg) { view = await api(`/api/play/${huntId}`, "GET", null, head()); render(msg); }

document.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    if (e.target.id === "join") {
      const { token } = await api(`/api/play/${huntId}/join`, "POST", { name: $("#name").value });
      store.set(token);
      return await refresh();
    }
    const r = await api(`/api/play/${huntId}/answer`, "POST", { answer: $("#given").value, stop: view.solved }, head());
    if (r.correct || r.stale) return await refresh(r.correct ? "✅ Correct! On to the next stop." : "");
    $("#msg").textContent = "Not quite. Try again.";
    const f = $("#answer"); f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake");
  } catch (err) { $("#msg").textContent = err.message; }
});
document.addEventListener("click", async (e) => {
  if (e.target.id !== "hint") return;
  view = await api(`/api/play/${huntId}/hint`, "POST", {}, head());
  render();
});
refresh().catch((e) => ($("#app").innerHTML = `<p>${esc(e.message)}</p>`));
