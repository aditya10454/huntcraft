async function tick() {
  try {
    const d = await api(`/api/board/${huntId}`);
    document.body.className = d.theme;
    $("#app").innerHTML = `<h1>${esc(d.title)}</h1><h2>Live leaderboard</h2><div class="card">${boardTable(d.teams)}</div>`;
  } catch (e) { $("#app").innerHTML = `<p>${esc(e.message)}</p>`; }
}
tick();
setInterval(tick, 3000);
