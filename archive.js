/* PromptedNow archive: editions, podcast playlist, one-at-a-time audio. */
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
  function catKey(c) {
    const s = String(c || "").toLowerCase();
    if (s.indexOf("model") !== -1) return "models";
    if (s.indexOf("coding") !== -1 || s.indexOf("agent") !== -1) return "coding";
    if (s.indexOf("video") !== -1 || s.indexOf("creative") !== -1) return "video";
    if (s.indexOf("business") !== -1 || s.indexOf("industry") !== -1) return "business";
    return "other";
  }
  function hasAudio(ed) { return !!(ed && ed.audio); }
  function typeOf(ed) { return ed && ed.type === "weekly" ? "weekly" : "daily"; }

  const state = { editions: [], filter: "all", query: "", open: {} };
  const PLAY = '<svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19.5 12z"/></svg><svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zm6.4 0H17v14h-3.6z"/></svg>';

  function haystack(ed) {
    const bits = [ed.title, ed.summary, ed.dateLabel, ed.date, ed.type];
    if (ed.stats) bits.push(ed.stats.topRepo, ed.stats.topRepoDelta);
    (ed.stories || []).forEach((s) => bits.push(s.headline, s.summary, s.category, s.source, s.angle));
    (ed.chapters || []).forEach((c) => bits.push(c.label, c.text));
    return bits.join(" ").toLowerCase();
  }

  function matchesQuery(ed) {
    const q = state.query.trim().toLowerCase();
    if (!q) return true;
    return haystack(ed).indexOf(q) !== -1;
  }

  function filtered() {
    return state.editions.filter((ed) => {
      if (state.filter === "daily" && typeOf(ed) !== "daily") return false;
      if (state.filter === "weekly" && typeOf(ed) !== "weekly") return false;
      if (state.filter === "podcasts" && !hasAudio(ed)) return false;
      return matchesQuery(ed);
    });
  }

  function storyCard(s, i) {
    const src = s.source || "Source";
    return '<article class="story">' +
      '<div class="story-meta">' +
        '<span class="cdot c-' + catKey(s.category) + '" aria-hidden="true"></span>' +
        '<span class="story-cat">' + esc(s.category || "") + "</span>" +
        (s.date ? '<span class="story-date mono">· ' + esc(s.date) + "</span>" : "") +
        '<span class="story-num mono">' + String(i + 1).padStart(2, "0") + "</span>" +
      "</div>" +
      '<h3 class="story-hl"><a href="' + esc(s.url || "#") + '" target="_blank" rel="noopener">' + esc(s.headline || "") + '<span class="ext" aria-hidden="true">↗</span></a></h3>' +
      (s.summary ? '<p class="story-sum">' + esc(s.summary) + "</p>" : "") +
      (s.angle ? '<p class="story-angle"><span class="angle-label">Builder angle:</span> ' + esc(s.angle) + "</p>" : "") +
      '<div class="story-foot">' +
        '<a class="story-src" href="' + esc(s.url || "#") + '" target="_blank" rel="noopener">' + esc(src) + "</a>" +
        '<a class="story-read" href="' + esc(s.url || "#") + '" target="_blank" rel="noopener">Read source →</a>' +
      "</div>" +
    "</article>";
  }

  function chapterButtons(ed) {
    const chapters = ed.chapters || [];
    if (!chapters.length) return "";
    return '<div class="chapters" data-chapters="' + esc(ed.id) + '">' + chapters.map((c) =>
      '<button type="button" data-start="' + Number(c.start || 0) + '"><span class="ct">' + fmt(c.start) + "</span><span>" + esc(c.label || "") + "</span></button>"
    ).join("") + "</div>";
  }

  function playerMarkup(ed, compact) {
    if (!hasAudio(ed)) return "";
    const dur = ed.duration || "0:00";
    return '<div class="player" data-player="' + esc(ed.id) + '">' +
      '<audio preload="metadata" src="' + esc(ed.audio) + '"></audio>' +
      '<button class="play" type="button" aria-label="Play ' + esc(ed.title || "episode") + '">' + PLAY + "</button>" +
      '<div class="player-body">' +
        '<div class="seek-row">' +
          '<span class="time mono t-now">0:00</span>' +
          '<input class="seek" type="range" min="0" max="1000" value="0" step="1" aria-label="Seek ' + esc(ed.title || "episode") + '" />' +
          '<span class="time mono t-total">' + esc(dur) + "</span>" +
        "</div>" +
        (compact ? "" :
        '<div class="player-tools"><div class="speeds" role="group" aria-label="Playback speed">' +
          '<button type="button" class="speed is-on" data-speed="1">1x</button>' +
          '<button type="button" class="speed" data-speed="1.25">1.25x</button>' +
          '<button type="button" class="speed" data-speed="1.5">1.5x</button>' +
        "</div></div>") +
      "</div>" +
    "</div>";
  }

  function editionCard(ed, index) {
    const weekly = typeOf(ed) === "weekly";
    const stories = ed.stories || [];
    const open = state.open[ed.id] != null ? state.open[ed.id] : index === 0;
    const stats = ed.stats || {};
    const count = stats.storiesCount != null ? stats.storiesCount : stories.length;
    return '<article class="edition panel" data-id="' + esc(ed.id) + '">' +
      '<div class="ed-top">' +
        '<span class="date-pill">' + esc(ed.dateLabel || ed.date || "") + "</span>" +
        '<span class="type-badge ' + (weekly ? "weekly" : "daily") + '">' + (weekly ? "Weekly Recap" : "Daily Brief") + "</span>" +
        (ed.duration ? '<span class="ed-dur mono">' + esc(ed.duration) + "</span>" : "") +
      "</div>" +
      "<h2>" + esc(ed.title || "") + "</h2>" +
      (ed.summary ? '<p class="ed-sum">' + esc(ed.summary) + "</p>" : "") +
      '<div class="ed-stats">' +
        '<span><b class="mono">' + esc(count) + "</b> stories</span>" +
        (stats.topRepo ? '<span>Top rising: <b>' + esc(stats.topRepo) + '</b> <b class="up mono">' + esc(stats.topRepoDelta || "") + "</b></span>" : "") +
      "</div>" +
      playerMarkup(ed, false) +
      chapterButtons(ed) +
      (stories.length
        ? '<button class="stories-toggle" type="button" aria-expanded="' + (open ? "true" : "false") + '" data-toggle="' + esc(ed.id) + '"><span>Stories from this edition</span><span class="mono">' + stories.length + (open ? " · Hide" : " · Show") + "</span></button>" +
          '<div class="stories-panel" data-stories="' + esc(ed.id) + '"' + (open ? "" : " hidden") + '><div class="story-grid">' + stories.map(storyCard).join("") + "</div></div>"
        : "") +
    "</article>";
  }

  function playlistRow(ed) {
    const weekly = typeOf(ed) === "weekly";
    return '<article class="prow" data-id="' + esc(ed.id) + '">' +
      '<button class="play" type="button" aria-label="Play ' + esc(ed.title || "episode") + '">' + PLAY + "</button>" +
      '<div class="prow-meta">' +
        '<div class="prow-kicker">' +
          '<span class="date-pill">' + esc(ed.dateLabel || ed.date || "") + "</span>" +
          '<span class="type-badge ' + (weekly ? "weekly" : "daily") + '">' + (weekly ? "Weekly Recap" : "Daily Brief") + "</span>" +
        "</div>" +
        "<h3>" + esc(ed.title || "") + "</h3>" +
        '<audio preload="metadata" src="' + esc(ed.audio) + '"></audio>' +
        '<div class="seek-row">' +
          '<span class="time mono t-now">0:00</span>' +
          '<input class="seek" type="range" min="0" max="1000" value="0" step="1" aria-label="Seek ' + esc(ed.title || "episode") + '" />' +
          '<span class="time mono t-total">' + esc(ed.duration || "0:00") + "</span>" +
        "</div>" +
        chapterButtons(ed) +
      "</div>" +
      '<div class="prow-side"><div class="dur mono">' + esc(ed.duration || "") + "</div></div>" +
    "</article>";
  }

  function emptyState(kind) {
    if (kind === "weekly") {
      return '<div class="empty"><strong>No weekly recaps archived yet</strong>Your first Weekly Recap will appear here automatically once scheduled.</div>';
    }
    if (kind === "podcasts") {
      return '<div class="empty"><strong>No podcasts archived yet</strong>Episodes will appear here automatically after each morning brief is archived.</div>';
    }
    if (state.query.trim()) {
      return '<div class="empty"><strong>No matches</strong>Nothing in the archive matches “' + esc(state.query.trim()) + '”.</div>';
    }
    return '<div class="empty"><strong>Nothing archived yet</strong>Daily briefs will appear here automatically.</div>';
  }

  function renderLibrary() {
    const pods = state.editions.filter(hasAudio);
    const box = $("#library-preview");
    if (!box) return;
    box.innerHTML = pods.length ? pods.map(playlistRow).join("") : emptyState("podcasts");
    bindPlayers(box);
  }

  function render() {
    const list = filtered();
    const host = $("#editions");
    const weeklyCount = state.editions.filter((e) => typeOf(e) === "weekly").length;
    if (state.filter === "weekly" && weeklyCount === 0 && !state.query.trim()) {
      host.innerHTML = emptyState("weekly");
    } else if (state.filter === "podcasts") {
      host.innerHTML = list.length
        ? '<div class="playlist">' + list.map(playlistRow).join("") + "</div>"
        : emptyState(state.query.trim() ? "search" : "podcasts");
    } else if (!list.length) {
      host.innerHTML = emptyState(state.filter === "weekly" ? "weekly" : "search");
    } else {
      host.innerHTML = list.map((ed, i) => editionCard(ed, i)).join("");
    }
    bindPlayers(host);

    $$(".seg button").forEach((b) => {
      const on = b.dataset.filter === state.filter;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-selected", String(on));
    });
    document.body.dataset.view = state.filter;

    const label = state.filter === "podcasts" ? "podcast" : state.filter === "daily" ? "daily brief" : state.filter === "weekly" ? "weekly recap" : "edition";
    const n = list.length;
    $("#result-line").textContent = n + " " + label + (n === 1 ? "" : "s") + (state.query.trim() ? " matching “" + state.query.trim() + "”" : "");
  }

  function pauseOthers(current) {
    $$("audio").forEach((a) => { if (a !== current && !a.paused) a.pause(); });
  }

  function bindPlayers(root) {
    $$(".player, .prow", root).forEach((wrap) => {
      if (wrap.dataset.bound === "1") return;
      wrap.dataset.bound = "1";
      const audio = $("audio", wrap);
      const play = $(".play", wrap);
      const seek = $(".seek", wrap);
      const tNow = $(".t-now", wrap);
      const tTotal = $(".t-total", wrap);
      if (!audio || !play) return;
      const fallback = 0;
      if (tTotal && tTotal.textContent) wrap.dataset.durLabel = tTotal.textContent;
      const dur = () => (isFinite(audio.duration) && audio.duration > 0 ? audio.duration : fallback);
      function paint() {
        const D = dur();
        const pct = D ? Math.min(100, (audio.currentTime / D) * 100) : 0;
        if (seek) {
          seek.value = String(Math.round(pct * 10));
          seek.style.setProperty("--p", pct + "%");
        }
        if (tNow) tNow.textContent = fmt(audio.currentTime);
        if (tTotal && D && !wrap.dataset.durLabel) tTotal.textContent = fmt(D);
        const id = wrap.dataset.player || wrap.dataset.id;
        $$('[data-chapters="' + id + '"] button', wrap).forEach((b, i, arr) => {
          let cur = -1;
          arr.forEach((x, j) => { if (audio.currentTime >= Number(x.dataset.start)) cur = j; });
          b.classList.toggle("is-current", i === cur);
        });
      }
      play.addEventListener("click", () => {
        if (audio.paused) {
          pauseOthers(audio);
          audio.play().catch(() => {});
        } else audio.pause();
      });
      audio.addEventListener("play", () => {
        pauseOthers(audio);
        wrap.classList.add("is-playing");
        play.setAttribute("aria-label", "Pause " + (play.getAttribute("aria-label") || "episode").replace(/^Play /, "").replace(/^Pause /, ""));
      });
      audio.addEventListener("pause", () => {
        wrap.classList.remove("is-playing");
        play.setAttribute("aria-label", "Play episode");
      });
      audio.addEventListener("ended", () => wrap.classList.remove("is-playing"));
      ["timeupdate", "loadedmetadata", "durationchange", "seeked"].forEach((ev) => audio.addEventListener(ev, paint));
      if (seek) seek.addEventListener("input", () => {
        const D = dur();
        if (!D) return;
        audio.currentTime = (Number(seek.value) / 1000) * D;
        paint();
      });
      $$(".speed", wrap).forEach((b) => b.addEventListener("click", () => {
        audio.playbackRate = Number(b.dataset.speed) || 1;
        $$(".speed", wrap).forEach((x) => x.classList.toggle("is-on", x === b));
      }));
      wrap.addEventListener("click", (e) => {
        const b = e.target.closest(".chapters button[data-start]");
        if (!b) return;
        pauseOthers(audio);
        audio.currentTime = Number(b.dataset.start) || 0;
        audio.play().catch(() => {});
        paint();
      });
      paint();
    });

    $$("[data-toggle]", root).forEach((btn) => {
      if (btn.dataset.bound === "1") return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        const id = btn.dataset.toggle;
        const panel = $('[data-stories="' + id + '"]', root);
        const open = btn.getAttribute("aria-expanded") === "true";
        btn.setAttribute("aria-expanded", String(!open));
        if (panel) panel.hidden = open;
        state.open[id] = !open;
        const n = panel ? $$(".story", panel).length : 0;
        const label = btn.querySelector(".mono");
        if (label) label.textContent = n + (open ? " · Show" : " · Hide");
      });
    });
  }

  function setFilter(next, pushHash) {
    state.filter = next;
    if (pushHash) {
      const hash = next === "podcasts" ? "#podcasts" : next === "weekly" ? "#weekly" : next === "daily" ? "#daily" : "#all";
      if (location.hash !== hash) history.replaceState(null, "", hash);
    }
    render();
  }

  function filterFromHash() {
    const h = (location.hash || "").replace("#", "").toLowerCase();
    if (h === "podcasts" || h === "weekly" || h === "daily" || h === "all") return h;
    return "all";
  }

  function counts() {
    const all = state.editions.length;
    const daily = state.editions.filter((e) => typeOf(e) === "daily").length;
    const weekly = state.editions.filter((e) => typeOf(e) === "weekly").length;
    const pods = state.editions.filter(hasAudio).length;
    $("#count-all").textContent = String(all);
    $("#count-daily").textContent = String(daily);
    $("#count-weekly").textContent = String(weekly);
    $("#count-podcasts").textContent = String(pods);
    $("#stat-editions").textContent = String(all);
    $("#stat-podcasts").textContent = String(pods);
    $("#stat-weekly").textContent = String(weekly);
    const latest = state.editions[0];
    $("#stat-latest").textContent = latest ? (latest.dateLabel || latest.date || "—") : "—";
    if (latest && latest.dateLabel) $("#live-text").textContent = "ARCHIVE · " + latest.dateLabel.replace(/^\w+,\s*/, "");
  }

  $$(".seg button").forEach((b) => b.addEventListener("click", () => setFilter(b.dataset.filter, true)));
  $("#search").addEventListener("input", (e) => { state.query = e.target.value || ""; render(); });
  const jump = $("#open-podcasts");
  if (jump) jump.addEventListener("click", (e) => {
    e.preventDefault();
    setFilter("podcasts", true);
    $("#editions").scrollIntoView({ block: "start", behavior: "smooth" });
  });
  window.addEventListener("hashchange", () => setFilter(filterFromHash(), false));

  fetch("data/archive.json", { cache: "no-store" })
    .then((r) => { if (!r.ok) throw new Error("archive " + r.status); return r.json(); })
    .then((data) => {
      state.editions = Array.isArray(data.editions) ? data.editions.slice() : [];
      state.editions.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
      counts();
      renderLibrary();
      setFilter(filterFromHash(), false);
      if (filterFromHash() === "podcasts") {
        const lib = $("#podcasts");
        if (lib) lib.scrollIntoView({ block: "start" });
      }
    })
    .catch((err) => {
      $("#editions").innerHTML = '<div class="empty"><strong>Archive unavailable</strong>Could not load data/archive.json.</div>';
      console.error(err);
    });
})();
