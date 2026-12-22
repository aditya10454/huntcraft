const key = location.hash.slice(1);
const auth = { "x-edit-key": key };
let hunt;

const stopHtml = (c) => `<div class="card stop">
  <label>Stop name</label><input data-f="place" value="${esc(c.place)}">
  <label>Riddle</label><textarea data-f="riddle">${esc(c.riddle)}</textarea>
  <label>Answer (use | for alternatives)</label><input data-f="answer" value="${esc(c.answer)}">
  <label>Hint (costs the team 1 minute)</label><input data-f="hint" value="${esc(c.hint)}">
  <button class="ghost" data-remove>Remove stop</button></div>`;

function render() {
  document.body.className = hunt.theme;
  $("#app").innerHTML = `
    <h1>Edit your hunt</h1>
    <p class="muted">${hunt.published ? "🟢 Live" : "📝 Draft: players cannot see it yet"}</p>
    <div class="card"><label>Title</label><input id="title" value="${esc(hunt.title)}">
      <label>Opening story</label><textarea id="intro">${esc(hunt.intro)}</textarea>
      <label>Look</label><select id="theme">${["pirate", "space", "jungle", "mystery"].map((t) => `<option ${t === hunt.theme ? "selected" : ""}>${t}</option>`).join("")}</select></div>
    <div id="stops">${hunt.clues.map(stopHtml).join("")}</div>
    <button class="ghost" id="add">+ Add stop</button><br>
    <button id="save">Save</button><button id="publish">${hunt.published ? "Unpublish" : "Publish"}</button>
    <p id="msg" role="status"></p>
    ${hunt.published ? `<div class="card"><h2>Invite players</h2><img src="${hunt.qr}" alt="QR code for the player link" width="180">
      <p><a href="${esc(hunt.player_link)}">${esc(hunt.player_link)}</a></p><a href="board.html?h=${huntId}">Open the big-screen leaderboard</a></div>` : ""}
    <div class="card"><h2>Live leaderboard</h2><div id="board">${boardTable(hunt.teams)}</div><button class="ghost" id="reset">Clear all teams</button></div>`;
}

const collect = () => ({
  title: $("#title").value, intro: $("#intro").value, theme: $("#theme").value,
  clues: [...document.querySelectorAll(".stop")].map((el) =>
    Object.fromEntries([...el.querySelectorAll("[data-f]")].map((i) => [i.dataset.f, i.value.trim()]))),
});

async function refresh() { hunt = await api(`/api/host/${huntId}`, "GET", null, auth); render(); }

document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  try {
    if (b.dataset.remove !== undefined) return b.closest(".stop").remove();
    if (b.id === "add") return $("#stops").insertAdjacentHTML("beforeend", stopHtml({}));
    if (b.id === "save" || b.id === "publish") {
      const published = b.id === "publish" ? !hunt.published : hunt.published;
      await api(`/api/host/${huntId}`, "PUT", { ...collect(), published }, auth);
      await refresh();
      $("#msg").textContent = "Saved ✓";
    }
    if (b.id === "reset" && confirm("Remove every team and score?")) {
      await api(`/api/host/${huntId}/teams`, "DELETE", null, auth);
      $("#board").innerHTML = boardTable([]);
    }
  } catch (err) { $("#msg").textContent = err.message; }
});

refresh().catch((e) => ($("#app").innerHTML = `<p>${esc(e.message)}</p>`));
// Only the leaderboard refreshes, so typing is never overwritten.
setInterval(async () => {
  if (!hunt) return;
  const d = await api(`/api/host/${huntId}`, "GET", null, auth).catch(() => null);
  if (d) $("#board").innerHTML = boardTable(d.teams);
}, 3000);
