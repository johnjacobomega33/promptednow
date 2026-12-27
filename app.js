const $ = (sel, root = document) => root.querySelector(sel);

function fmtTime(sec) {
  if (!Number.isFinite(sec)) return "0:00";
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = String(s % 60).padStart(2, "0");
  return m + ":" + r;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function moveClass(label) {
  const t = String(label || "").toLowerCase();
  if (t.startsWith("up") || t.startsWith("new")) return "up";
  if (t.startsWith("down")) return "down";
  return "";
}

function setupPlayer(podcast) {
  const audio = $("#audio");
  const play = $("#play");
  const seek = $("#seek");
  const now = $("#t-now");
  const total = $("#t-total");
  const viz = $("#viz");
  audio.src = podcast.audio;

  for (let i = 0; i < 28; i++) viz.appendChild(document.createElement("i"));

  const setPlaying = (on) => {
    play.classList.toggle("is-playing", on);
    play.setAttribute("aria-label", on ? "Pause daily brief" : "Play daily brief");
    viz.classList.toggle("is-live", on);
  };

  play.addEventListener("click", async () => {
    if (audio.paused) {
      try { await audio.play(); } catch (err) { console.warn(err); }
    } else {
      audio.pause();
    }
  });
  audio.addEventListener("play", () => setPlaying(true));
  audio.addEventListener("pause", () => setPlaying(false));
  audio.addEventListener("ended", () => setPlaying(false));

  const sync = () => {
    const dur = audio.duration || podcast.durationSeconds || 0;
    now.textContent = fmtTime(audio.currentTime);
    total.textContent = fmtTime(dur);
    if (dur) seek.value = String(Math.round((audio.currentTime / dur) * 1000));
  };
  audio.addEventListener("timeupdate", sync);
  audio.addEventListener("loadedmetadata", () => {
    sync();
    $("#duration-badge").textContent = fmtTime(audio.duration);
  });
  seek.addEventListener("input", () => {
    const dur = audio.duration || podcast.durationSeconds || 0;
    if (!dur) return;
    audio.currentTime = (Number(seek.value) / 1000) * dur;
    sync();
  });

  document.querySelectorAll(".speed").forEach((btn) => {
    btn.addEventListener("click", () => {
      audio.playbackRate = Number(btn.dataset.speed);
      document.querySelectorAll(".speed").forEach((b) => b.classList.toggle("is-on", b === btn));
    });
  });

  $("#chapters").innerHTML = (podcast.chapters || []).map((c) => (
    "<li><button type=\"button\" data-start=\"" + c.start + "\">" + fmtTime(c.start) + " · " + esc(c.label) + "</button><div>" + esc(c.text) + "</div></li>"
  )).join("");
  $("#chapters").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-start]");
    if (!btn) return;
    audio.currentTime = Number(btn.dataset.start);
    audio.play().catch(() => {});
  });
  $("#show-notes").innerHTML = (podcast.showNotes || []).map((n) => "<li>" + esc(n) + "</li>").join("");
}

function renderKpis(kpis) {
  $("#kpis").innerHTML = kpis.map((k) => (
    "<article class=\"kpi\"><div class=\"v\">" + esc(k.value) + "</div><div class=\"l\">" + esc(k.label) + "</div><div class=\"d\">" + esc(k.detail) + "</div></article>"
  )).join("");
}

function renderRising(data, tab) {
  const body = $("#rising-body");
  if (tab === "repos") {
    const max = Math.max(...data.repos.map((r) => r.gain7d || 0), 1);
    body.innerHTML = "<div class=\"bars\">" + data.repos.map((r) => {
      const pct = Math.max(4, Math.round(((r.gain7d || 0) / max) * 100));
      const move = r.movementLabel ? " · " + r.movementLabel : "";
      return "<div class=\"bar-row\"><div class=\"rank\">#" + r.rank + "</div><div class=\"bar-name\"><a href=\"" + esc(r.url) + "\" target=\"_blank\" rel=\"noopener\">" + esc(r.name) + "</a><small>" + esc((r.language || "") + " · " + (r.starsPerDay || 0).toLocaleString() + " stars/day" + move) + "</small></div><div class=\"track\"><span style=\"width:" + pct + "%\"></span></div><div class=\"delta\">" + esc(r.metricDisplay) + "</div></div>";
    }).join("") + "</div>";
    return;
  }
  const rows = tab === "yesterday" ? data.sinceYesterday : data.newModels;
  body.innerHTML = "<div class=\"rows\">" + rows.map((r) => (
    "<div class=\"row\"><span class=\"pill\">" + esc(r.kind || r.date) + "</span><div><strong>" + esc(r.title) + "</strong><div class=\"sub\">" + esc(r.detail) + "</div></div><span class=\"pill " + moveClass(r.badge) + "\">" + esc(r.badge || "") + "</span></div>"
  )).join("") + "</div>";
}

function tagsOf(item) {
  return item.tags && item.tags.length ? item.tags : [item.category];
}

function renderLeaderboard(items, state) {
  const q = state.q.trim().toLowerCase();
  let rows = items.filter((item) => {
    const tags = tagsOf(item);
    if (state.cat !== "All" && item.category !== state.cat && !tags.includes(state.cat)) return false;
    if (!q) return true;
    return [item.name, item.owner, item.description, item.category, ...(tags || [])].join(" ").toLowerCase().includes(q);
  });
  rows = rows.slice().sort((a, b) => {
    if (state.sort === "name") return a.name.localeCompare(b.name);
    if (state.sort === "metric") return (b.metricValue || 0) - (a.metricValue || 0);
    const ak = a.kind === "model" ? 0 : a.kind === "repo" ? 1 : 2;
    const bk = b.kind === "model" ? 0 : b.kind === "repo" ? 1 : 2;
    if (ak !== bk) return ak - bk;
    return (a.rank || 999) - (b.rank || 999);
  });
  $("#lb-body").innerHTML = rows.map((item, i) => {
    const shownRank = i + 1;
    const tags = tagsOf(item).map((t) => "<span class=\"pill\">" + esc(t) + "</span>").join(" ");
    const move = item.movementLabel
      ? "<span class=\"pill " + moveClass(item.movementLabel) + "\">" + esc(item.movementLabel) + "</span>"
      : "<span class=\"pill\">—</span>";
    return "<tr><td class=\"rank\">" + shownRank + "</td><td><div class=\"name\">" + esc(item.name) + "</div><div class=\"desc\">" + esc(item.owner) + " · " + esc(item.description) + "</div></td><td>" + tags + "</td><td>" + move + "</td><td class=\"num\">" + esc(item.metricDisplay) + "<div class=\"desc\">" + esc(item.metricLabel) + "</div></td><td><a class=\"open\" href=\"" + esc(item.url) + "\" target=\"_blank\" rel=\"noopener\">Open</a></td></tr>";
  }).join("") || "<tr><td colspan=\"6\">No matches.</td></tr>";
  $("#lb-count").textContent = rows.length + " entries shown. Default order lists models by usage rank, then rising repos, then listed apps.";
}

function renderBuilds(builds, source) {
  const rows = builds.filter((b) => source === "All" || b.source === source || b.source.startsWith(source));
  $("#build-grid").innerHTML = rows.map((b) => (
    "<article class=\"build\"><div class=\"meta\"><span class=\"pill\">" + esc(b.category) + "</span><span class=\"pill\">" + esc(b.source) + "</span></div><h3><a href=\"" + esc(b.url) + "\" target=\"_blank\" rel=\"noopener\">" + esc(b.name) + "</a></h3><p>" + esc(b.description) + "</p><div class=\"metric\">" + esc(b.metricDisplay) + " <span class=\"desc\">" + esc(b.metricLabel) + (b.secondary ? " · " + b.secondary : "") + "</span></div>" + (b.discussionUrl ? "<a href=\"" + esc(b.discussionUrl) + "\" target=\"_blank\" rel=\"noopener\">Discussion</a>" : "") + "</article>"
  )).join("");
}

function renderStories(stories, cat) {
  const rows = stories.filter((s) => cat === "All" || s.category === cat);
  $("#story-grid").innerHTML = rows.map((s) => (
    "<article class=\"story\"><div class=\"meta\"><span class=\"pill\">" + esc(s.category) + "</span><span class=\"pill\">" + esc(s.date) + "</span></div><h3><a href=\"" + esc(s.url) + "\" target=\"_blank\" rel=\"noopener\">" + esc(s.headline) + "</a></h3><p>" + esc(s.summary) + "</p><p class=\"angle\"><strong>Builder angle: </strong>" + esc(s.angle) + "</p><a href=\"" + esc(s.url) + "\" target=\"_blank\" rel=\"noopener\">" + esc(s.source) + "</a></article>"
  )).join("");
}

function renderPulse(items) {
  $("#pulse-grid").innerHTML = items.map((p) => (
    "<article class=\"pulse\"><div class=\"meta\"><span class=\"pill\">" + esc(p.subreddit) + "</span></div><h3><a href=\"" + esc(p.url) + "\" target=\"_blank\" rel=\"noopener\">" + esc(p.title) + "</a></h3><p>" + esc(p.consensus) + "</p><div class=\"metric\">" + esc(p.upvotesDisplay) + " upvotes · " + esc(p.comments) + " comments</div></article>"
  )).join("");
}

async function main() {
  const res = await fetch("data/today.json");
  const data = await res.json();
  $("#live-pill").textContent = data.site.updatedLabel;
  $("#podcast-title").textContent = data.podcast.title;
  $("#podcast-note").textContent = data.podcast.note;
  $("#duration-badge").textContent = data.podcast.durationLabel;
  $("#attribution").textContent = data.attribution;
  $("#rising-sub").textContent = "AI repos ranked by stars gained, " + data.rising.window + ". Source: whatstrending.ai.";

  setupPlayer(data.podcast);
  renderKpis(data.kpis);

  let risingTab = "repos";
  renderRising(data.rising, risingTab);
  $("#rising-tabs").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-rising]");
    if (!btn) return;
    risingTab = btn.dataset.rising;
    [...$("#rising-tabs").children].forEach((b) => b.classList.toggle("is-on", b === btn));
    renderRising(data.rising, risingTab);
  });

  const lb = { q: "", cat: "All", sort: "rank" };
  renderLeaderboard(data.leaderboard, lb);
  $("#lb-search").addEventListener("input", (e) => { lb.q = e.target.value; renderLeaderboard(data.leaderboard, lb); });
  $("#lb-sort").addEventListener("change", (e) => { lb.sort = e.target.value; renderLeaderboard(data.leaderboard, lb); });
  $("#lb-filters").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-cat]");
    if (!btn) return;
    lb.cat = btn.dataset.cat;
    [...$("#lb-filters").children].forEach((b) => b.classList.toggle("is-on", b === btn));
    renderLeaderboard(data.leaderboard, lb);
  });

  const sources = ["All", "r/ClaudeAI", "r/MachineLearning", "GitHub", "Show HN"];
  $("#build-filters").innerHTML = sources.map((s, i) => "<button type=\"button\" data-source=\"" + esc(s) + "\"" + (i === 0 ? " class=\"is-on\"" : "") + ">" + esc(s) + "</button>").join("");
  renderBuilds(data.builds, "All");
  $("#build-filters").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-source]");
    if (!btn) return;
    [...$("#build-filters").children].forEach((b) => b.classList.toggle("is-on", b === btn));
    renderBuilds(data.builds, btn.dataset.source);
  });

  const cats = ["All", ...new Set(data.stories.map((s) => s.category))];
  $("#story-filters").innerHTML = cats.map((s, i) => "<button type=\"button\" data-story=\"" + esc(s) + "\"" + (i === 0 ? " class=\"is-on\"" : "") + ">" + esc(s) + "</button>").join("");
  renderStories(data.stories, "All");
  $("#story-filters").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-story]");
    if (!btn) return;
    [...$("#story-filters").children].forEach((b) => b.classList.toggle("is-on", b === btn));
    renderStories(data.stories, btn.dataset.story);
  });

  renderPulse(data.reddit);
}

main().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML("beforeend", "<p class=\"wrap\">Could not load data/today.json.</p>");
});
