/* PromptedNow — Dashboard concept. Reads data/today.json; audio-only player. */
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) return "0:00";
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ":" + String(s).padStart(2, "0");
  }
  function firstSentence(t) {
    if (!t) return "";
    const m = String(t).match(/^.*?[.!?](?=\s|$)/);
    return m ? m[0] : String(t);
  }
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  function shortDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? MONTHS[+m[2] - 1] + " " + (+m[3]) : "";
  }
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9/]+/g, " ").trim();

  /* ---------------- Header KPIs ---------------- */
  function renderHeader(d) {
    const k = d.kpis || [];
    const set = (id, v) => {
      const el = $(id); if (!el || v == null) return;
      const longs = el.querySelectorAll(".long");
      if (longs.length) longs.forEach((l) => { l.textContent = v; });
      else el.textContent = v;
    };
    if (k[0]) set("#k-repos", k[0].value);
    if (k[1]) set("#k-gain", k[1].value);
    if (k[2]) set("#k-stories", k[2].value);
    if (k[3]) set("#k-sources", k[3].value);
    if (k[4]) { const m = /^(.*?)\s*(AM|PM)$/i.exec(k[4].value || ""); $("#k-time .kt-hm").textContent = m ? m[1] : k[4].value; $("#k-time .kt-ampm").textContent = m ? " " + m[2] : ""; }
    const sd = shortDate(d.site && d.site.date);
    if (sd) set("#live-text", "LIVE · " + sd);
    const n = (d.leaderboard || []).length;
    if (n) {
      set("#nav-all", "All " + n + " Rankings");
      set("#board-foot", "Open full " + n + "-item leaderboard →");
    }
    set("#attribution", d.attribution || "");
  }

  /* ---------------- Podcast deck ---------------- */
  function setupPlayer(p) {
    const audio = $("#audio"), player = $("#player"), play = $("#play");
    const seek = $("#seek"), tNow = $("#t-now"), tTotal = $("#t-total");
    if (p) {
      if (p.audio) audio.src = p.audio;
      if (p.title) $("#deck-title").textContent = p.title;
      if (p.note) $("#deck-note").textContent = p.note;
      if (p.durationLabel) { $("#deck-dur").textContent = p.durationLabel; tTotal.textContent = p.durationLabel; }
      $("#chapters").innerHTML = (p.chapters || []).map((c, i) =>
        '<li><button type="button" data-start="' + Number(c.start || 0) + '" data-i="' + i + '"><span class="ct">' + fmt(c.start) + '</span><span>' + esc(c.label) + (c.text ? ' <span style="color:var(--dim)">· ' + esc(c.text) + "</span>" : "") + "</span></button></li>"
      ).join("");
      $("#shownotes").innerHTML = (p.showNotes || []).map((n) => "<li>" + esc(n) + "</li>").join("");
    }
    const fallbackDur = p && p.durationSeconds ? p.durationSeconds : 0;
    const dur = () => (isFinite(audio.duration) && audio.duration > 0 ? audio.duration : fallbackDur);

    function paint() {
      const D = dur();
      const pct = D ? Math.min(100, (audio.currentTime / D) * 100) : 0;
      seek.value = String(Math.round(pct * 10));
      seek.style.setProperty("--p", pct + "%");
      tNow.textContent = fmt(audio.currentTime);
      if (D) tTotal.textContent = fmt(D);
      let cur = -1;
      $$("#chapters button").forEach((b, i) => { if (audio.currentTime >= Number(b.dataset.start)) cur = i; });
      $$("#chapters button").forEach((b, i) => b.classList.toggle("is-current", i === cur));
    }
    play.addEventListener("click", () => {
      if (audio.paused) audio.play().catch(() => {});
      else audio.pause();
    });
    audio.addEventListener("play", () => { player.classList.add("is-playing"); play.setAttribute("aria-label", "Pause daily brief"); });
    audio.addEventListener("pause", () => { player.classList.remove("is-playing"); play.setAttribute("aria-label", "Play daily brief"); });
    audio.addEventListener("ended", () => { player.classList.remove("is-playing"); });
    ["timeupdate", "loadedmetadata", "durationchange", "seeked"].forEach((ev) => audio.addEventListener(ev, paint));
    seek.addEventListener("input", () => {
      const D = dur();
      if (!D) return;
      audio.currentTime = (Number(seek.value) / 1000) * D;
      paint();
    });
    $$(".speed").forEach((b) => b.addEventListener("click", () => {
      audio.playbackRate = Number(b.dataset.speed) || 1;
      $$(".speed").forEach((x) => x.classList.toggle("is-on", x === b));
    }));
    const nt = $("#notes-toggle"), notes = $("#notes");
    nt.addEventListener("click", () => {
      const open = nt.getAttribute("aria-expanded") === "true";
      nt.setAttribute("aria-expanded", String(!open));
      notes.hidden = open;
    });
    $("#chapters").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-start]");
      if (!b) return;
      audio.currentTime = Number(b.dataset.start) || 0;
      audio.play().catch(() => {});
      paint();
    });
    paint();
  }

  /* ---------------- Momentum ---------------- */
  let velocityNames = [];
  function renderMomentum(d) {
    const repos = ((d.rising && d.rising.repos) || []).slice(0, 5);
    velocityNames = repos.map((r) => norm(r.name));
    const max = Math.max(1, ...repos.map((r) => Number(r.gain7d || r.metricValue || 0)));
    $("#velocity").innerHTML = repos.map((r, i) => {
      const g = Number(r.gain7d || r.metricValue || 0);
      const w = Math.max(4, (g / max) * 100);
      return '<li><a href="' + esc(r.url) + '" target="_blank" rel="noopener" title="' + esc(r.description || "") + '">' +
        '<span class="rk">' + (i + 1) + "</span>" +
        '<span class="bar-name"><span class="nm">' + esc(r.name) + "</span>" + (r.language ? '<span class="lang">' + esc(r.language) + "</span>" : "") + "</span>" +
        '<span class="track"><span class="fill' + (i === 0 ? "" : " silver") + '" style="width:' + w.toFixed(1) + '%"></span></span>' +
        '<span class="delta">' + esc(r.metricDisplay || ("+" + g.toLocaleString("en-US"))) + "</span>" +
        "</a></li>";
    }).join("");
    if (d.rising && d.rising.window) {
      momWindow = d.rising.window;
      const win = $("#mom-window");
      if (win) win.textContent = momWindow;
    }

    const share = d.trafficShare || [];
    const palette = ["#f2f5f8", "#c9d1da", "#9aa5b1", "#6b7480", "#454c56", "#2c3138"];
    const total = share.reduce((a, s) => a + Number(s.value || 0), 0);
    const rest = Math.max(0, 100 - total);
    $("#share-stack").innerHTML = share.map((s, i) =>
      '<span style="width:' + Number(s.value || 0) + "%;background:" + palette[i % palette.length] + '" title="' + esc(s.label) + " " + Number(s.value) + '%"></span>'
    ).join("") + (rest > 0.05 ? '<span style="width:' + rest.toFixed(1) + '%;background:rgba(255,255,255,0.06)" title="All others"></span>' : "");
    const maxS = Math.max(1, ...share.map((s) => Number(s.value || 0)));
    $("#share").innerHTML = share.map((s, i) => {
      const v = Number(s.value || 0);
      const dl = String(s.delta || "");
      const cls = /^[+＋]/.test(dl) ? "" : /^[\-−]/.test(dl) ? " neg" : " flat";
      return '<li><div class="bar-row">' +
        '<span class="sw" style="background:' + palette[i % palette.length] + '"></span>' +
        '<span class="bar-name"><span class="nm">' + esc(s.label) + "</span></span>" +
        '<span class="track"><span class="fill silver" style="width:' + ((v / maxS) * 100).toFixed(1) + '%"></span></span>' +
        '<span class="pct">' + v.toFixed(1) + "%</span>" +
        '<span class="dd delta' + cls + '">' + esc(dl) + "</span>" +
        "</div></li>";
    }).join("");
  }

  let momWindow = "";
  function bindMomentumTabs() {
    const foot = {
      velocity: () => "7-day GitHub star gain" + (momWindow ? " · " + momWindow : ""),
      share: () => "Share of OpenRouter usage by provider · change vs prior snapshot",
    };
    $$("[data-mom]").forEach((b) => b.addEventListener("click", () => {
      const v = b.dataset.mom;
      $$("[data-mom]").forEach((x) => { const on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-selected", String(on)); });
      $("#view-velocity").hidden = v !== "velocity";
      $("#view-share").hidden = v !== "share";
      $("#mom-foot").textContent = foot[v]();
    }));
  }

  /* ---------------- Signal feed ---------------- */
  function row(i, tag, tagCls, title, url, take, metric, metricCls, side) {
    return "<li><a href=\"" + esc(url) + "\" target=\"_blank\" rel=\"noopener\">" +
      '<span class="idx">' + String(i + 1).padStart(2, "0") + "</span>" +
      '<span class="row-main"><span class="row-top">' + (tag ? '<span class="tag ' + (tagCls || "") + '">' + esc(tag) + "</span>" : "") +
      '<span class="hl">' + esc(title) + "</span></span>" +
      (take ? '<span class="take" style="display:block">' + esc(take) + "</span>" : "") + "</span>" +
      '<span class="row-side">' + (metric ? '<span class="m ' + (metricCls || "") + '">' + esc(metric) + "</span>" : "") +
      (side ? '<span class="s">' + esc(side) + "</span>" : "") + "</span>" +
      "</a></li>";
  }

  /* Stories: rich cards in the style of Jacob's personal AI News Desk. */
  const STORY_DEFAULT = 8;
  const storyState = { all: [], cat: "All", expanded: false };

  function catKey(c) {
    const s = String(c || "").toLowerCase();
    if (s.indexOf("model") === 0) return "models";
    if (s.indexOf("coding") === 0) return "coding";
    if (s.indexOf("video") === 0) return "video";
    if (s.indexOf("business") === 0) return "business";
    return "other";
  }

  function storyCard(s, i) {
    const src = String(s.source || "");
    const srcCls = /^r\//.test(src) ? " amber" : "";
    return '<article class="story" data-cat="' + catKey(s.category) + '">' +
      '<div class="story-meta">' +
        '<span class="cdot c-' + catKey(s.category) + '" aria-hidden="true"></span>' +
        '<span class="story-cat">' + esc(s.category) + "</span>" +
        (s.date ? '<span class="story-date mono">· ' + esc(s.date) + "</span>" : "") +
        '<span class="story-num mono">' + String(i + 1).padStart(2, "0") + "</span>" +
      "</div>" +
      '<h3 class="story-hl"><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.headline) + '<span class="ext" aria-hidden="true">↗</span></a></h3>' +
      (s.summary ? '<p class="story-sum">' + esc(s.summary) + "</p>" : "") +
      (s.angle ? '<p class="story-angle"><span class="angle-label">Builder angle:</span> ' + esc(s.angle) + "</p>" : "") +
      '<div class="story-foot">' +
        '<a class="story-src' + srcCls + '" href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(src) + "</a>" +
        '<a class="story-read" href="' + esc(s.url) + '" target="_blank" rel="noopener">Read source →</a>' +
      "</div>" +
    "</article>";
  }

  function paintStories() {
    const all = storyState.all;
    const list = storyState.cat === "All" ? all : all.filter((s) => s.category === storyState.cat);
    const limit = storyState.expanded || storyState.cat !== "All" ? list.length : Math.min(STORY_DEFAULT, list.length);
    const shown = list.slice(0, limit);
    $("#stories").innerHTML = shown.map((s) => storyCard(s, all.indexOf(s))).join("") || '<p class="story-empty">No stories in this category today.</p>';
    $("#story-shown").textContent = shown.length === all.length
      ? "Showing all " + all.length + " stories."
      : "Showing " + shown.length + " of " + all.length + " stories.";
    const more = $("#story-more");
    if (storyState.cat !== "All" || list.length <= STORY_DEFAULT) {
      more.hidden = true;
    } else {
      more.hidden = false;
      more.textContent = storyState.expanded ? "Show fewer stories ↑" : "Show all " + all.length + " stories ↓";
      more.setAttribute("aria-expanded", String(storyState.expanded));
    }
    document.body.dataset.storyview = storyState.expanded && storyState.cat === "All" ? "expanded" : (storyState.cat !== "All" ? "filtered" : "default");
    $$("#story-filters button").forEach((b) => {
      const on = b.dataset.cat === storyState.cat;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
  }

  function renderStories(d) {
    const all = d.stories || [];
    storyState.all = all;
    const cats = [];
    all.forEach((s) => { if (s.category && cats.indexOf(s.category) === -1) cats.push(s.category); });
    $("#story-filters").innerHTML = ["All"].concat(cats).map((c) => {
      const n = c === "All" ? all.length : all.filter((s) => s.category === c).length;
      return '<button type="button" data-cat="' + esc(c) + '" aria-pressed="false">' +
        (c === "All" ? "" : '<span class="cdot c-' + catKey(c) + '" aria-hidden="true"></span>') +
        esc(c) + ' <span class="count mono">' + n + "</span></button>";
    }).join("");
    $("#story-filters").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-cat]");
      if (!b) return;
      storyState.cat = b.dataset.cat;
      paintStories();
    });
    $("#story-more").addEventListener("click", () => {
      storyState.expanded = !storyState.expanded;
      paintStories();
      if (!storyState.expanded) $("#feed-stories").scrollIntoView({ block: "start", behavior: "smooth" });
    });
    $("#c-stories").textContent = all.length;
    paintStories();
  }

  function renderFeed(d) {
    renderStories(d);

    // Builds: drop anything already shown in the 7-day velocity widget (top 5 rising repos).
    const shown = new Set(velocityNames);
    const builds = (d.builds || []).filter((b) => !shown.has(norm(b.name))).slice(0, 6);
    $("#builds").innerHTML = builds.map((b, i) => {
      const src = b.source || "";
      const cls = /^r\//.test(src) ? "amber" : /HN/.test(src) ? "" : "em";
      const mcls = /^r\//.test(src) ? "amber" : /stars/i.test(b.metricLabel || "") ? "em" : "";
      const metric = (b.metricDisplay || "") + (/HN points/.test(b.metricLabel || "") ? " pts" : /upvotes/i.test(b.metricLabel || "") ? " ▲" : "");
      return row(i, src, cls, b.name, b.url, b.description, metric, mcls, b.secondary || b.metricLabel || "");
    }).join("");

    // Reddit: only 6 threads exist in the data, so keep all 6 (dedupe only if more arrive).
    let reddit = d.reddit || [];
    if (reddit.length > 6) {
      const seen = new Set();
      reddit = reddit.filter((r) => { const k = norm(r.url); if (seen.has(k)) return false; seen.add(k); return true; });
    }
    reddit = reddit.slice(0, 6);
    $("#reddit").innerHTML = reddit.map((r, i) =>
      row(i, r.subreddit, "amber", r.title, r.url, r.consensus || "", "▲ " + (r.upvotesDisplay || r.upvotes), "amber", (r.comments != null ? r.comments + " comments" : ""))
    ).join("");

    $("#c-builds").textContent = builds.length;
    $("#c-reddit").textContent = reddit.length;

    const railItem = (i, tag, tagCls, title, url, detail, metric, metricCls) =>
      '<li><a href="' + esc(url) + '" target="_blank" rel="noopener">' +
      '<span class="idx">' + String(i + 1).padStart(2, "0") + '</span>' +
      '<span class="rail-main">' +
        '<span class="rail-top">' + (tag ? '<span class="tag ' + (tagCls || "") + '">' + esc(tag) + '</span>' : '') +
        '<span class="rail-title">' + esc(title) + '</span></span>' +
        (detail ? '<span class="rail-detail">' + esc(detail) + '</span>' : '') +
      '</span>' +
      (metric ? '<span class="rail-metric mono ' + (metricCls || "") + '">' + esc(metric) + '</span>' : '') +
      '</a></li>';
    const rb = $("#rail-builds");
    if (rb) rb.innerHTML = builds.map((b, i) => {
      const src = b.source || "";
      const cls = /^r\//.test(src) ? "amber" : /HN/.test(src) ? "" : "em";
      const mcls = /^r\//.test(src) ? "amber" : /stars/i.test(b.metricLabel || "") ? "em" : "";
      const metric = (b.metricDisplay || "") + (/HN points/.test(b.metricLabel || "") ? " pts" : /upvotes/i.test(b.metricLabel || "") ? " ▲" : "");
      return railItem(i, src, cls, b.name, b.url, b.description || "", metric, mcls);
    }).join("");
    const rr = $("#rail-reddit");
    if (rr) rr.innerHTML = reddit.map((r, i) =>
      railItem(i, r.subreddit, "amber", r.title, r.url, r.consensus || "", "▲ " + (r.upvotesDisplay || r.upvotes), "amber")
    ).join("");
  }

  function bindFeedTabs() {
    const hints = { stories: "Full summaries · builder angles", builds: "6 builds · not in velocity chart", reddit: "Top threads · community consensus" };
    $$("[data-feed]").forEach((b) => b.addEventListener("click", () => {
      const v = b.dataset.feed;
      $$("[data-feed]").forEach((x) => { const on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-selected", String(on)); });
      ["stories", "builds", "reddit"].forEach((k) => { $("#feed-" + k).hidden = k !== v; });
      $("#feed-hint").textContent = hints[v];
      document.body.dataset.feed = v;
    }));
  }

  /* ---------------- Leaderboard ---------------- */
  function kindOrder(items) {
    return items.slice().sort((a, b) => {
      const ak = a.kind === "model" ? 0 : a.kind === "repo" ? 1 : 2;
      const bk = b.kind === "model" ? 0 : b.kind === "repo" ? 1 : 2;
      if (ak !== bk) return ak - bk;
      return (a.rank || 999) - (b.rank || 999);
    });
  }
  function renderBoard(items, filter) {
    let list;
    if (filter === "models") list = kindOrder(items.filter((x) => x.kind === "model" || x.category === "Models"));
    else if (filter === "tools") list = kindOrder(items.filter((x) => !(x.kind === "model" || x.category === "Models")));
    else list = kindOrder(items);
    list = list.slice(0, 10);
    const labels = new Set(list.map((x) => x.metricLabel));
    $("#lb-metric-h").textContent = labels.size === 1 ? Array.from(labels)[0] : "Metric";
    $("#lb").innerHTML = list.map((x, i) => {
      const mv = x.movementLabel || "";
      const up = /^(Up|New)/.test(mv);
      const mvShort = mv ? mv.replace(/\s*to\s*#\d+$/, "").replace(/^Up\s+/, "▲").replace(/^Down\s+/, "▼") : "";
      return '<li><a href="' + esc(x.url) + '" target="_blank" rel="noopener" title="' + esc((x.owner ? x.owner + " · " : "") + (x.description || "")) + '">' +
        '<span class="rk">' + String(i + 1).padStart(2, "0") + "</span>" +
        '<span class="lb-name"><span class="nm">' + esc(x.name) + '</span><span class="ow">' + esc(x.owner || "") + '</span><span class="cat">' + esc(x.category || "") + "</span></span>" +
        '<span class="lb-metric"><span class="v">' + esc(x.metricDisplay) + "</span>" + (mvShort ? '<span class="mv' + (up ? " up" : "") + '">' + esc(mvShort) + "</span>" : "") +
        (labels.size === 1 ? "" : '<span class="u">' + esc(x.metricLabel || "") + "</span>") + "</span>" +
        "</a></li>";
    }).join("");
  }
  function renderSide(d) {
    const since = (d.rising && d.rising.sinceYesterday) || [];
    $("#since").innerHTML = since.map((x) => {
      const b = String(x.badge || "");
      const cls = /^(Up|New)/.test(b) ? " em" : "";
      return '<li><span class="side-kind mono">' + esc(x.kind || "") + '</span>' +
        '<span class="side-main"><span class="side-title">' + esc(x.title) + '</span><span class="side-detail">' + esc(x.detail || "") + "</span></span>" +
        (b ? '<span class="side-badge mono' + cls + '">' + esc(b) + "</span>" : "") + "</li>";
    }).join("");
    const nm = (d.rising && d.rising.newModels) || [];
    $("#newmodels").innerHTML = nm.map((x) =>
      '<li><span class="side-kind mono">' + esc(x.date || "") + '</span>' +
      '<span class="side-main"><span class="side-title">' + esc(x.title) + '</span><span class="side-detail">' + esc(x.detail || "") + "</span></span></li>"
    ).join("");
  }

  function bindBoard(items) {
    $$("[data-lb]").forEach((b) => b.addEventListener("click", () => {
      $$("[data-lb]").forEach((x) => { const on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-pressed", String(on)); });
      renderBoard(items, b.dataset.lb);
    }));
    renderBoard(items, "all");
  }

  fetch("data/today.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then((d) => {
      renderHeader(d);
      setupPlayer(d.podcast || null);
      renderMomentum(d);
      bindMomentumTabs();
      renderFeed(d);
      bindFeedTabs();
      bindBoard(d.leaderboard || []);
      renderSide(d);
      document.documentElement.dataset.ready = "1";
    })
    .catch((err) => {
      console.error("PromptedNow dashboard failed to load data:", err);
      setupPlayer(null);
      $("#deck-note").textContent = "Today's data could not be loaded.";
    });
})();
