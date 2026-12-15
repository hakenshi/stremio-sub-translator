let latestState = null;
let clockOffsetMs = 0;
let activeTab = "queue";
let queueFilter = "active";
let selectedJobId = null;
let openReasonKeys = new Set();
let lastListSig = "";
let lastInspSig = "";

// Quick-add state
let resolvedMeta = null;
let selectedScope = "all";
let quickDebounce = null;
let quickMatches = [];

// Settings state (hydrated from data attributes on <body>)
const boot = document.body.dataset;
let settingsLoaded = false;
let selectedConcurrency = Number(boot.concurrency || "4");
let selectedBatchSize = Number(boot.batchSize || "160");

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

function fmtClock(ms) {
  if (ms == null || isNaN(ms) || ms < 0) return "00:00";
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function fmtHuman(ms) {
  if (ms == null || isNaN(ms) || ms < 0) return "—";
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

function fmtTok(n) {
  n = Number(n || 0);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function fmtTs(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString("pt-BR", { hour12: false });
}

function parseEpCode(videoId, season, episode) {
  if (season != null && episode != null) {
    return `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}`;
  }
  const parts = String(videoId || "").split(":");
  if (parts.length >= 3) {
    return `S${String(parts[1]).padStart(2, "0")}E${String(parts[2]).padStart(2, "0")}`;
  }
  return "Filme";
}

function posterUrl(imdbId) {
  return `https://images.metahub.space/poster/small/${encodeURIComponent(imdbId)}/img`;
}

function parseJsonArr(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function buildTokenBarHtml(inp, out, think, large = false, idAttr = "") {
  const total = inp + out + think;
  const cls = `tok-bar${large ? " lg" : ""}`;
  const idPart = idAttr ? ` id="${idAttr}"` : "";
  if (total <= 0) return `<div class="${cls}"${idPart}></div>`;
  const pIn = (inp / total) * 100;
  const pOut = (out / total) * 100;
  const pThink = (think / total) * 100;
  const title = `Input ${fmtTok(inp)} / Output ${fmtTok(out)} / Think ${fmtTok(think)}`;
  return `<div class="${cls}"${idPart} title="${title}">` +
    (pIn > 0 ? `<span class="tb-in" style="width:${pIn.toFixed(1)}%"></span>` : "") +
    (pOut > 0 ? `<span class="tb-out" style="width:${pOut.toFixed(1)}%"></span>` : "") +
    (pThink > 0 ? `<span class="tb-think" style="width:${pThink.toFixed(1)}%"></span>` : "") +
    `</div>`;
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function copyManifest() {
  navigator.clipboard?.writeText(document.getElementById("manifestUrl").textContent);
  showToast("Link do addon copiado");
}

function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll(".nav-btn").forEach((b) =>
    b.classList.toggle("active", b.dataset.tab === tab)
  );
  document.querySelectorAll(".view").forEach((v) =>
    v.classList.toggle("active", v.id === `view-${tab}`)
  );
  if (tab === "settings" && !settingsLoaded) loadSettings();
  if (tab === "library") renderLibrary();
  if (tab === "queue") {
    renderQueueList(true);
    renderInspector(true);
  }
}

function setQueueFilter(f) {
  queueFilter = f;
  lastListSig = "";
  document.querySelectorAll(".seg-btn").forEach((b) =>
    b.classList.toggle("active", b.dataset.filter === f)
  );
  renderQueueList(true);
}

function selectJob(videoId) {
  selectedJobId = videoId;
  renderQueueList(true);
  renderInspector(true);
}

function closeInspector() {
  selectedJobId = null;
  renderQueueList(true);
  renderInspector(true);
}

function toggleReason(key) {
  if (openReasonKeys.has(key)) openReasonKeys.delete(key);
  else openReasonKeys.add(key);
  renderInspector(true);
}

/* -------- QUICK-ADD (GLOBAL PASTE & SHORTCUTS) -------- */
function looksLikeLink(val) {
  return /(strem\.?io|imdb\.com|kitsu:\d+|\btt\d{6,10}\b)/i.test(val);
}

document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    const inp = document.getElementById("quickInput");
    inp.focus();
    inp.select();
  } else if (
    e.key === "/" &&
    document.activeElement.tagName !== "INPUT" &&
    document.activeElement.tagName !== "SELECT"
  ) {
    e.preventDefault();
    document.getElementById("quickInput").focus();
  } else if (e.key === "Escape") {
    closePreview();
  }
});

document.addEventListener("paste", (e) => {
  const active = document.activeElement;
  if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) return;
  const text = (e.clipboardData?.getData("text") || "").trim();
  if (text && looksLikeLink(text)) {
    e.preventDefault();
    const inp = document.getElementById("quickInput");
    inp.value = text;
    inp.focus();
    resolveQuickLink(text);
  }
});

function closePreview() {
  document.getElementById("previewDrawer").classList.remove("open");
}

function updateQuickButton() {
  const btn = document.getElementById("quickGoBtn");
  if (!resolvedMeta) {
    btn.textContent = "Traduzir tudo";
    return;
  }
  if (resolvedMeta.type === "movie") {
    btn.textContent = "Traduzir filme";
    return;
  }
  btn.textContent =
    selectedScope === "all"
      ? `Traduzir tudo (${resolvedMeta.totalEpisodes} eps)`
      : `Traduzir T${selectedScope}`;
}

function onQuickInput() {
  clearTimeout(quickDebounce);
  const val = document.getElementById("quickInput").value.trim();
  if (!val) {
    resolvedMeta = null;
    selectedScope = "all";
    closePreview();
    updateQuickButton();
    return;
  }
  if (looksLikeLink(val)) {
    quickDebounce = setTimeout(() => resolveQuickLink(val), 80);
  } else if (val.length >= 2) {
    quickDebounce = setTimeout(() => searchQuickName(val), 280);
  }
}

async function onQuickKey(e) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  clearTimeout(quickDebounce);
  const val = document.getElementById("quickInput").value.trim();
  if (!val) return;
  if (resolvedMeta) return triggerQuickTranslate();
  if (looksLikeLink(val)) {
    await resolveQuickLink(val);
    if (resolvedMeta) return triggerQuickTranslate();
  } else {
    await triggerQuickTranslate();
  }
}

function renderResolvedPreview(meta) {
  resolvedMeta = meta;
  selectedScope = "all";
  const drawer = document.getElementById("previewDrawer");
  const seasons = meta.seasons || [];
  let chipsHtml = "";
  if (meta.type !== "movie" && seasons.length > 0) {
    chipsHtml =
      `<div class="scope-chips">` +
      `<button class="scope-chip selected" data-scope="all" onclick="pickScope('all')">Todas (${meta.totalEpisodes} eps)</button>` +
      seasons
        .map(
          (s) =>
            `<button class="scope-chip" data-scope="${s.season}" onclick="pickScope(${s.season})">T${s.season} (${s.episodeCount})</button>`
        )
        .join("") +
      `</div>`;
  }
  const countTxt =
    meta.type === "movie"
      ? "Filme"
      : `${seasons.length} ${seasons.length === 1 ? "temporada" : "temporadas"}, ${meta.totalEpisodes} episódios`;
  drawer.innerHTML = `
    <div class="preview-resolved">
      <img class="preview-poster" src="${posterUrl(meta.id)}" alt="" onerror="this.style.visibility='hidden'" />
      <div class="preview-info">
        <div class="preview-name">${esc(meta.name)}</div>
        <div class="preview-meta">${countTxt} (idioma original: ${esc(meta.originalLang)})</div>
        ${chipsHtml}
      </div>
      <button class="btn btn-ghost" onclick="clearQuick()">Limpar</button>
    </div>`;
  drawer.classList.add("open");
  updateQuickButton();
}

function pickScope(sc) {
  selectedScope = sc;
  document.querySelectorAll(".scope-chip").forEach((el) => {
    el.classList.toggle("selected", String(el.dataset.scope) === String(sc));
  });
  updateQuickButton();
}

function clearQuick() {
  document.getElementById("quickInput").value = "";
  resolvedMeta = null;
  selectedScope = "all";
  closePreview();
  updateQuickButton();
}

async function resolveQuickLink(input) {
  const drawer = document.getElementById("previewDrawer");
  drawer.innerHTML = `<div class="preview-meta">Identificando link do Stremio...</div>`;
  drawer.classList.add("open");
  try {
    const res = await fetch(`/api/resolve?input=${encodeURIComponent(input)}`);
    const data = await res.json();
    if (data.resolved) {
      renderResolvedPreview(data.resolved);
    } else {
      resolvedMeta = null;
      drawer.innerHTML = `<div class="q-step err">Não consegui identificar esse link. Copie o link da página da série no Stremio.</div>`;
      updateQuickButton();
    }
  } catch (e) {
    drawer.innerHTML = `<div class="q-step err">Erro ao ler link: ${esc(e.message)}</div>`;
  }
}

async function searchQuickName(q) {
  const drawer = document.getElementById("previewDrawer");
  drawer.innerHTML = `<div class="preview-meta">Buscando títulos...</div>`;
  drawer.classList.add("open");
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    quickMatches = data.matches || [];
    resolvedMeta = null;
    updateQuickButton();
    if (!quickMatches.length) {
      drawer.innerHTML = `<div class="preview-meta">Nenhum título encontrado para "${esc(q)}".</div>`;
      return;
    }
    drawer.innerHTML =
      `<div class="search-picks">` +
      quickMatches
        .slice(0, 6)
        .map(
          (m, idx) => `
          <button class="pick-btn" onclick="selectQuickMatch(${idx})">
            <img class="pick-thumb" src="${posterUrl(m.id)}" alt="" onerror="this.style.visibility='hidden'" />
            <div style="min-width:0;">
              <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(m.name)}</div>
              <div class="pick-sub">${m.type === "movie" ? "Filme" : "Série"}${m.year ? ` (${esc(m.year)})` : ""}</div>
            </div>
          </button>`
        )
        .join("") +
      `</div>`;
  } catch (e) {
    drawer.innerHTML = `<div class="q-step err">Erro na busca: ${esc(e.message)}</div>`;
  }
}

async function selectQuickMatch(idx) {
  const m = quickMatches[idx];
  if (!m) return;
  const drawer = document.getElementById("previewDrawer");
  drawer.innerHTML = `<div class="preview-meta">Carregando temporadas de ${esc(m.name)}...</div>`;
  const res = await fetch(
    `/api/resolve?input=${encodeURIComponent(m.id)}&type=${encodeURIComponent(m.type)}`
  );
  const data = await res.json();
  if (data.resolved) renderResolvedPreview(data.resolved);
}

async function triggerQuickTranslate() {
  const btn = document.getElementById("quickGoBtn");
  const val = document.getElementById("quickInput").value.trim();
  if (!resolvedMeta && !val) {
    document.getElementById("quickInput").focus();
    return;
  }
  btn.disabled = true;
  try {
    const payload = resolvedMeta
      ? {
          imdbId: resolvedMeta.id,
          mediaType: resolvedMeta.type,
          season: resolvedMeta.type === "movie" ? "all" : selectedScope,
        }
      : { query: val, season: "all" };
    const res = await fetch("/api/translate/show", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      showToast(data.error || "Falha ao enfileirar");
    } else {
      const n = data.enqueued ? data.enqueued.length : 0;
      showToast(
        n > 0
          ? `${data.showTitle}: ${n} ${n === 1 ? "episódio na fila" : "episódios na fila"}`
          : `${data.showTitle}: tudo já traduzido`
      );
      if (n > 0) selectedJobId = data.enqueued[0];
      clearQuick();
      switchTab("queue");
      setQueueFilter("active");
      refresh();
    }
  } finally {
    btn.disabled = false;
  }
}

/* -------- QUEUE & LIBRARY ACTIONS -------- */
async function cancelJob(videoId, ev) {
  if (ev) ev.stopPropagation();
  await fetch(`/api/jobs/${encodeURIComponent(videoId)}/cancel`, { method: "POST" });
  showToast(`Cancelado: ${videoId}`);
  refresh();
}

async function cancelAllJobs() {
  const res = await fetch("/api/jobs/cancel-all", { method: "POST" });
  const data = await res.json();
  const total = (data.cancelledQueued || 0) + (data.cancelledRunning || 0);
  showToast(total > 0 ? `${total} traduções canceladas` : "Nada em andamento");
  refresh();
}

async function retryJob(videoId, ev) {
  if (ev) ev.stopPropagation();
  await fetch(`/api/jobs/${encodeURIComponent(videoId)}/retry`, { method: "POST" });
  selectedJobId = videoId;
  showToast(`Reenfileirado: ${videoId}`);
  refresh();
}

async function retryAllErrors() {
  const jobs = (latestState?.jobs || []).filter((j) => j.status === "error");
  for (const j of jobs) {
    await fetch(`/api/jobs/${encodeURIComponent(j.video_id)}/retry`, { method: "POST" });
  }
  showToast(`${jobs.length} episódios reenfileirados`);
  setQueueFilter("active");
  refresh();
}

async function clearInactiveJobs() {
  await fetch("/api/jobs", { method: "DELETE" });
  showToast("Histórico limpo");
  refresh();
}

async function deleteSub(videoId) {
  await fetch(`/api/subtitles/${encodeURIComponent(videoId)}`, { method: "DELETE" });
  showToast("Legenda removida");
  refresh();
}

/* -------- LIVE TIMERS ONLY (NO DOM REBUILD) -------- */
function updateLiveTimersOnly() {
  const now = Date.now() + clockOffsetMs;
  document.querySelectorAll("[data-live-start]").forEach((el) => {
    const start = Number(el.dataset.liveStart);
    if (start > 0) el.textContent = fmtClock(Math.max(0, now - start));
  });
}

/* -------- RENDERERS -------- */
function renderSidebar() {
  if (!latestState) return;
  const now = Date.now() + clockOffsetMs;
  const jobs = latestState.jobs || [];
  const subs = latestState.subtitles || [];
  const running = jobs.filter((j) => j.status === "running");
  const queued = jobs.filter((j) => j.status === "queued");
  const errored = jobs.filter((j) => j.status === "error");

  const activeTotal = running.length + queued.length;
  const qPill = document.getElementById("navQueueCount");
  qPill.textContent = String(activeTotal);
  qPill.className = `pill-num${activeTotal > 0 ? " live" : ""}`;

  const errPill = document.getElementById("navErrCount");
  errPill.textContent = String(errored.length);
  errPill.style.display = errored.length > 0 ? "inline-block" : "none";

  document.getElementById("navLibCount").textContent = String(subs.length);
  if (latestState.config) {
    document.getElementById("sideLang").textContent = `Stremio (${latestState.config.targetLang})`;
  }

  const timed = subs.filter((s) => s.duration_ms != null && s.duration_ms > 0);
  const avgMs = timed.length ? timed.reduce((a, b) => a + b.duration_ms, 0) / timed.length : null;

  const dot = document.getElementById("miniDot");
  const st = document.getElementById("miniStateText");
  const tm = document.getElementById("miniTimer");
  const mt = document.getElementById("miniTitle");
  const ms = document.getElementById("miniSub");

  if (running.length > 0) {
    const cur = running[0];
    const elapsed = cur.started_at ? Math.max(0, now - cur.started_at) : 0;
    dot.className = "dot live";
    st.textContent = running.length > 1 ? `${running.length} ativos` : "Traduzindo";
    tm.textContent = fmtClock(elapsed);
    tm.className = "mono-num live";
    tm.dataset.liveStart = String(cur.started_at || 0);
    mt.textContent = `${cur.show_title || cur.video_id} ${parseEpCode(cur.video_id)}`;
    ms.textContent = queued.length ? `+${queued.length} na fila` : `Média ${fmtHuman(avgMs)}`;
  } else {
    dot.className = "dot";
    st.textContent = "Pronto";
    tm.textContent = "";
    delete tm.dataset.liveStart;
    mt.textContent = `${subs.length} ${subs.length === 1 ? "legenda salva" : "legendas salvas"}`;
    ms.textContent = avgMs ? `Média ${fmtHuman(avgMs)} por episódio` : "Cole um link para começar";
  }
}

function renderTelemetry() {
  const jobs = latestState?.jobs || [];
  const running = jobs.filter((j) => j.status === "running");
  const conc = latestState?.config?.seasonConcurrency || 4;
  const shownSlots = Math.min(conc, 12);

  document.getElementById("telActive").textContent = `${running.length}/${conc}`;
  document.getElementById("slotPips").innerHTML = Array.from(
    { length: shownSlots },
    (_, i) => `<span class="slot-pip${i < running.length ? " busy" : ""}"></span>`
  ).join("");

  let sumIn = 0;
  let sumOut = 0;
  let sumThink = 0;
  for (const j of jobs) {
    sumIn += Number(j.input_tokens || 0);
    sumOut += Number(j.output_tokens || 0);
    sumThink += Number(j.reasoning_tokens || 0);
  }
  const total = sumIn + sumOut + sumThink;
  document.getElementById("telTokTotal").textContent = total ? `${fmtTok(total)} tokens` : "sem dados ainda";
  document.getElementById("telTokBar").outerHTML = buildTokenBarHtml(sumIn, sumOut, sumThink, false, "telTokBar");
  document.getElementById("lgIn").textContent = fmtTok(sumIn);
  document.getElementById("lgOut").textContent = fmtTok(sumOut);
  document.getElementById("lgThink").textContent = fmtTok(sumThink);
}

function renderQueueList(force = false) {
  if (!latestState) return;
  renderTelemetry();
  const now = Date.now() + clockOffsetMs;
  const jobs = latestState.jobs || [];

  if (selectedJobId && !jobs.some((j) => j.video_id === selectedJobId)) {
    selectedJobId = null;
  }
  if (!selectedJobId && jobs.length > 0 && window.innerWidth > 960) {
    const firstInteresting = jobs.find((j) => j.status === "running") || jobs[0];
    selectedJobId = firstInteresting.video_id;
  }

  const splitEl = document.getElementById("queueSplit");
  splitEl.classList.toggle("no-inspector", !selectedJobId);

  const running = jobs.filter((j) => j.status === "running");
  const queued = jobs.filter((j) => j.status === "queued");
  const errored = jobs.filter((j) => j.status === "error");
  const inactive = jobs.filter((j) => j.status !== "running" && j.status !== "queued");

  document.getElementById("cancelAllBtn").style.display = running.length + queued.length > 0 ? "inline-flex" : "none";
  document.getElementById("retryErrorsBtn").style.display = errored.length > 0 ? "inline-flex" : "none";
  document.getElementById("clearJobsBtn").style.display = inactive.length > 0 ? "inline-flex" : "none";

  let filtered = jobs;
  if (queueFilter === "active") filtered = jobs.filter((j) => j.status === "running" || j.status === "queued");
  else if (queueFilter === "error") filtered = jobs.filter((j) => j.status === "error" || j.status === "cancelled");
  else if (queueFilter === "done") filtered = jobs.filter((j) => j.status === "done");

  const sig = JSON.stringify({
    f: queueFilter,
    sel: selectedJobId,
    rows: filtered.map((j) => [
      j.video_id,
      j.status,
      j.duration_ms,
      j.input_tokens,
      j.output_tokens,
      j.reasoning_tokens,
      (j.logs || "").length,
      j.error,
    ]),
  });
  if (!force && sig === lastListSig) {
    updateLiveTimersOnly();
    return;
  }
  lastListSig = sig;

  const wrap = document.getElementById("queueListWrap");
  if (!filtered.length) {
    const msg =
      queueFilter === "active"
        ? "Nenhuma tradução ativa agora. Cole um link do Stremio (Ctrl+V em qualquer lugar) para começar."
        : queueFilter === "error"
          ? "Nenhum erro registrado."
          : "Nenhum registro neste filtro.";
    wrap.innerHTML = `<div class="empty">${msg}</div>`;
    return;
  }

  const headHtml = `
    <div class="q-table-head">
      <span>Ep</span>
      <span>Episódio</span>
      <span class="col-tok">Tokens</span>
      <span>Status</span>
      <span class="num">Tempo</span>
      <span class="num">Ação</span>
    </div>`;

  const rowsHtml = filtered
    .map((j) => {
      const isRunning = j.status === "running";
      const isQueued = j.status === "queued";
      const isError = j.status === "error";
      const isCancelled = j.status === "cancelled";
      const isSel = selectedJobId === j.video_id;
      const elapsed = isRunning && j.started_at ? Math.max(0, now - j.started_at) : j.duration_ms;
      const logs = parseJsonArr(j.logs);
      const lastLog = logs.length ? logs[logs.length - 1].msg : isQueued ? "Aguardando vaga na fila" : "";
      const inp = Number(j.input_tokens || 0);
      const out = Number(j.output_tokens || 0);
      const thk = Number(j.reasoning_tokens || 0);
      const tot = inp + out + thk;

      const statusLabel = isRunning
        ? "Traduzindo"
        : isQueued
          ? "Na fila"
          : j.status === "done"
            ? "Pronto"
            : isCancelled
              ? "Cancelado"
              : "Erro";

      const vidEsc = esc(j.video_id);
      const actBtn =
        isRunning || isQueued
          ? `<button class="btn btn-danger" onclick="cancelJob('${vidEsc}', event)">Cancelar</button>`
          : isError || isCancelled
            ? `<button class="btn btn-xs" onclick="retryJob('${vidEsc}', event)">Refazer</button>`
            : `<span class="mono-num">Ver</span>`;

      const tokCell =
        tot > 0
          ? `${buildTokenBarHtml(inp, out, thk, false)}
             <div class="q-tok-num"><span>${fmtTok(tot)}</span><span>${thk > 0 ? `${Math.round((thk / tot) * 100)}% think` : ""}</span></div>`
          : `<span class="mono-num" style="text-align:left;">—</span>`;

      return `
        <div class="q-row${isRunning ? " running" : ""}${isSel ? " selected" : ""}" onclick="selectJob('${vidEsc}')">
          <span class="ep-tag${isRunning ? " gold" : ""}">${esc(parseEpCode(j.video_id))}</span>
          <div class="q-info">
            <div class="q-title">${esc(j.show_title || j.video_id)}</div>
            <div class="q-step${isError ? " err" : ""}">${esc(isError && j.error ? j.error : lastLog)}</div>
          </div>
          <div class="q-tok-cell">${tokCell}</div>
          <span class="status-badge st-${esc(j.status)}"><span class="s-dot"></span>${statusLabel}</span>
          <span class="mono-num${isRunning ? " live" : ""}"${isRunning && j.started_at ? ` data-live-start="${j.started_at}"` : ""}>${isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}</span>
          <div class="q-act">${actBtn}</div>
        </div>`;
    })
    .join("");

  wrap.innerHTML = headHtml + rowsHtml;
}

function renderInspector(force = false) {
  const pane = document.getElementById("inspectorPane");
  const jobs = latestState?.jobs || [];
  const j = selectedJobId ? jobs.find((x) => x.video_id === selectedJobId) : null;
  if (!j) {
    pane.innerHTML = "";
    lastInspSig = "";
    return;
  }

  const sig = JSON.stringify({
    id: j.video_id,
    st: j.status,
    dur: j.duration_ms,
    tok: [j.input_tokens, j.output_tokens, j.reasoning_tokens],
    logsLen: (j.logs || "").length,
    reqsLen: (j.requests || "").length,
    reasons: Array.from(openReasonKeys),
    err: j.error,
  });
  if (!force && sig === lastInspSig) {
    updateLiveTimersOnly();
    return;
  }
  lastInspSig = sig;

  const prevPaneScroll = pane.scrollTop;
  const savedReasonScrolls = new Map();
  pane.querySelectorAll(".reason-body[data-rkey]").forEach((el) => {
    savedReasonScrolls.set(el.dataset.rkey, el.scrollTop);
  });

  const now = Date.now() + clockOffsetMs;
  const isRunning = j.status === "running";
  const isQueued = j.status === "queued";
  const elapsed = isRunning && j.started_at ? Math.max(0, now - j.started_at) : j.duration_ms;

  const inp = Number(j.input_tokens || 0);
  const out = Number(j.output_tokens || 0);
  const thk = Number(j.reasoning_tokens || 0);
  const tot = inp + out + thk;
  const pct = (v) => (tot > 0 ? `${Math.round((v / tot) * 100)}%` : "0%");

  const reqs = parseJsonArr(j.requests).slice().reverse();
  const logs = parseJsonArr(j.logs).slice().reverse();
  const vidEsc = esc(j.video_id);

  const reqsHtml = reqs.length
    ? `<div class="req-list">` +
      reqs
        .map((r, idx) => {
          const rIn = Number(r.input || 0);
          const rCache = Number(r.cacheRead || 0);
          const rOut = Number(r.output || 0);
          const rThk = Number(r.reasoning || 0);
          const rTotalOut = rOut + rThk;
          const badFinish = r.finish && r.finish !== "stop";
          const rKey = `${j.video_id}|${r.label}|${idx}`;
          const rKeyEsc = esc(rKey);
          const isOpen = openReasonKeys.has(rKey);
          const hasReason = Boolean(r.reasoningText);

          return `
            <div class="req-card">
              <div class="req-top">
                <span class="req-label">${esc(r.label)}</span>
                <div class="req-meta">
                  <span class="${r.cuesGot < r.cuesSent ? "warn" : ""}">${r.cuesGot}/${r.cuesSent} falas</span>
                  <span>${fmtHuman(r.durationMs)}</span>
                  <span class="${badFinish ? "warn" : ""}">${esc(r.finish || "stop")}</span>
                </div>
              </div>
              ${buildTokenBarHtml(rIn, rOut, rThk, false)}
              <div class="req-stats-row">
                <div class="rs-item"><span class="rs-k">Input</span><span class="rs-v">${fmtTok(rIn)}${rCache ? ` (+${fmtTok(rCache)})` : ""}</span></div>
                <div class="rs-item"><span class="rs-k">Output</span><span class="rs-v">${fmtTok(rOut)}</span></div>
                <div class="rs-item"><span class="rs-k">Think</span><span class="rs-v">${fmtTok(rThk)}</span></div>
                <div class="rs-item"><span class="rs-k">Saída total</span><span class="rs-v gold">${fmtTok(rTotalOut)}</span></div>
              </div>
              ${
                hasReason
                  ? `<button class="reason-toggle${isOpen ? " open" : ""}" onclick="toggleReason('${rKeyEsc}')">
                       <span>Reasoning do modelo</span><span>${isOpen ? "Ocultar" : "Ler"}</span>
                     </button>
                     ${isOpen ? `<div class="reason-body" data-rkey="${rKeyEsc}">${esc(r.reasoningText)}</div>` : ""}`
                  : ""
              }
            </div>`;
        })
        .join("") +
      `</div>`
    : `<div class="page-sub">As métricas de cada request aparecem aqui assim que o primeiro lote responder.</div>`;

  const feedHtml = logs.length
    ? `<div class="feed">` +
      logs
        .map(
          (l) => `
          <div class="feed-item">
            <span class="feed-ts">${esc(fmtTs(l.at))}</span>
            <span class="feed-msg${l.msg.startsWith("Erro:") ? " err" : ""}">${esc(l.msg)}</span>
          </div>`
        )
        .join("") +
      `</div>`
    : `<div class="page-sub">Aguardando eventos...</div>`;

  const headerAct =
    isRunning || isQueued
      ? `<button class="btn btn-danger" onclick="cancelJob('${vidEsc}')">Cancelar</button>`
      : j.status === "error" || j.status === "cancelled"
        ? `<button class="btn btn-xs" onclick="retryJob('${vidEsc}')">Refazer</button>`
        : "";

  pane.innerHTML = `
    <div class="insp-head">
      <div style="min-width:0;">
        <h3 class="insp-title">${esc(j.show_title || j.video_id)} ${esc(parseEpCode(j.video_id))}</h3>
        <div class="insp-sub">${vidEsc}</div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
        <span class="mono-num${isRunning ? " live" : ""}"${isRunning && j.started_at ? ` data-live-start="${j.started_at}"` : ""}>${isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}</span>
        ${headerAct}
        <button class="btn btn-xs" onclick="closeInspector()" title="Fechar painel">×</button>
      </div>
    </div>
    ${j.status === "error" && j.error ? `<div class="tok-card err-card">${esc(j.error)}</div>` : ""}
    <div class="tok-card">
      <div class="insp-section-title" style="margin-bottom:8px;">
        <span>Consumo de tokens</span>
        <span class="mono-num">${fmtTok(tot)} total</span>
      </div>
      ${buildTokenBarHtml(inp, out, thk, true)}
      <div class="tok-numbers">
        <div class="tn-box"><span class="tn-lbl"><span class="lg-dot tb-in"></span>Input</span><span class="tn-val">${fmtTok(inp)}</span><span class="tn-pct">${pct(inp)}</span></div>
        <div class="tn-box"><span class="tn-lbl"><span class="lg-dot tb-out"></span>Output</span><span class="tn-val">${fmtTok(out)}</span><span class="tn-pct">${pct(out)}</span></div>
        <div class="tn-box"><span class="tn-lbl"><span class="lg-dot tb-think"></span>Think</span><span class="tn-val">${fmtTok(thk)}</span><span class="tn-pct">${pct(thk)}</span></div>
      </div>
    </div>
    <div>
      <div class="insp-section-title"><span>Requests ao modelo</span><span>${reqs.length} ${reqs.length === 1 ? "chamada" : "chamadas"}</span></div>
      ${reqsHtml}
    </div>
    <div>
      <div class="insp-section-title"><span>Logs (mais recente no topo)</span><span>${logs.length}</span></div>
      ${feedHtml}
    </div>`;

  pane.scrollTop = prevPaneScroll;
  pane.querySelectorAll(".reason-body[data-rkey]").forEach((el) => {
    const pos = savedReasonScrolls.get(el.dataset.rkey);
    if (pos !== undefined) el.scrollTop = pos;
  });
}

function renderLibrary() {
  if (!latestState) return;
  const q = (document.getElementById("libFilter")?.value || "").trim().toLowerCase();
  const subs = (latestState.subtitles || []).filter((s) => {
    if (!q) return true;
    return (
      (s.show_title || "").toLowerCase().includes(q) ||
      (s.video_id || "").toLowerCase().includes(q)
    );
  });

  document.getElementById("libSummary").textContent = `${subs.length} ${subs.length === 1 ? "legenda pronta no SQLite" : "legendas prontas no SQLite"}`;

  const wrap = document.getElementById("libraryWrap");
  if (!subs.length) {
    wrap.innerHTML = `<div class="empty">Nenhuma legenda salva ainda. Cole um link do Stremio na barra lá em cima para traduzir uma série ou filme.</div>`;
    return;
  }

  const groups = new Map();
  for (const s of subs) {
    const key = s.imdb_id || s.video_id;
    if (!groups.has(key)) groups.set(key, { imdbId: key, title: s.show_title || key, items: [] });
    groups.get(key).items.push(s);
  }

  let html = "";
  for (const [, g] of groups) {
    g.items.sort((a, b) => (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 0) - (b.episode ?? 0));
    const timed = g.items.filter((x) => x.duration_ms != null && x.duration_ms > 0);
    const avg = timed.length ? timed.reduce((a, b) => a + b.duration_ms, 0) / timed.length : null;
    const totalTok = g.items.reduce(
      (acc, x) => acc + Number(x.input_tokens || 0) + Number(x.output_tokens || 0) + Number(x.reasoning_tokens || 0),
      0
    );
    const firstType = g.items[0]?.media_type === "movie" ? "movie" : "series";
    const showStremioUrl = `stremio:///detail/${firstType}/${encodeURIComponent(g.imdbId)}`;

    const bySeason = new Map();
    for (const s of g.items) {
      const sk = s.season != null ? `Temporada ${s.season}` : "Filme";
      if (!bySeason.has(sk)) bySeason.set(sk, []);
      bySeason.get(sk).push(s);
    }

    let seasonsHtml = "";
    for (const [sName, eps] of bySeason) {
      seasonsHtml +=
        `<div class="season-label">${esc(sName)} (${eps.length})</div>` +
        `<div class="ep-table-head"><span>Ep</span><span>Fonte</span><span class="num">Falas</span><span>Tokens</span><span class="num">Tempo</span><span class="num">Ações</span></div>` +
        eps
          .map((s) => {
            const ep = parseEpCode(s.video_id, s.season, s.episode);
            const src = s.source_kind === "embedded" ? `${s.source_lang} embutida` : `${s.source_lang} original`;
            const inp = Number(s.input_tokens || 0);
            const out = Number(s.output_tokens || 0);
            const thk = Number(s.reasoning_tokens || 0);
            const tot = inp + out + thk;
            const mt = s.media_type === "movie" ? "movie" : "series";
            const epStremioUrl =
              mt === "movie"
                ? `stremio:///detail/movie/${encodeURIComponent(s.imdb_id)}`
                : `stremio:///detail/series/${encodeURIComponent(s.imdb_id)}/${encodeURIComponent(s.video_id)}`;
            const tokCol =
              tot > 0
                ? `${buildTokenBarHtml(inp, out, thk, false)}<div class="q-tok-num"><span>${fmtTok(tot)}</span><span>${fmtTok(out)} out</span></div>`
                : `<span class="mono-num" style="text-align:left;">—</span>`;

            return `
              <div class="ep-row">
                <span class="ep-tag gold">${esc(ep)}</span>
                <span class="src-tag col-hide-sm">${esc(src)}</span>
                <span class="mono-num col-hide-sm">${esc(s.cue_count)}</span>
                <div class="q-tok-cell col-hide-sm">${tokCol}</div>
                <span class="mono-num col-hide-sm">${fmtHuman(s.duration_ms)}</span>
                <div class="ep-actions">
                  <a class="ep-watch" href="${epStremioUrl}">Assistir</a>
                  <a class="ep-srt" href="/srt/${encodeURIComponent(s.video_id)}.srt" target="_blank">.srt</a>
                  <button class="btn btn-danger" onclick="deleteSub('${esc(s.video_id)}')">Remover</button>
                </div>
              </div>`;
          })
          .join("");
    }

    html += `
      <div class="show-dossier">
        <img class="dossier-poster" src="${posterUrl(g.imdbId)}" alt="" onerror="this.style.visibility='hidden'" />
        <div>
          <div class="dossier-top">
            <div>
              <h3 class="dossier-title">${esc(g.title)}</h3>
              <div class="dossier-kpis">
                <span><strong>${g.items.length}</strong> ${g.items.length === 1 ? "episódio" : "episódios"}</span>
                ${avg ? `<span>Média <strong>${fmtHuman(avg)}</strong></span>` : ""}
                ${totalTok > 0 ? `<span>Total <strong>${fmtTok(totalTok)}</strong> tokens</span>` : ""}
              </div>
            </div>
            <a class="btn btn-xs" style="text-decoration:none;color:var(--gold);border-color:rgba(242,201,76,0.38);" href="${showStremioUrl}">Abrir no Stremio</a>
          </div>
          ${seasonsHtml}
        </div>
      </div>`;
  }
  wrap.innerHTML = html;
}

/* -------- SETTINGS -------- */
function renderConcurrencyPicker() {
  const box = document.getElementById("concurrencyPicker");
  box.innerHTML = [1, 2, 4, 6, 8, 12, 16, 24]
    .map(
      (n) =>
        `<button type="button" class="num-chip${selectedConcurrency === n ? " active" : ""}" onclick="pickConcurrency(${n})">${n}</button>`
    )
    .join("");
}
function pickConcurrency(n) {
  selectedConcurrency = n;
  renderConcurrencyPicker();
}

function renderBatchSizePicker() {
  const box = document.getElementById("batchSizePicker");
  box.innerHTML = [80, 120, 160, 200, 250, 300, 400]
    .map(
      (n) =>
        `<button type="button" class="num-chip${selectedBatchSize === n ? " active" : ""}" onclick="pickBatchSize(${n})">${n}</button>`
    )
    .join("");
}
function pickBatchSize(n) {
  selectedBatchSize = n;
  renderBatchSizePicker();
}

function onModelSelect() {
  const sel = document.getElementById("cfgModelSelect").value;
  if (sel) document.getElementById("cfgModelCustom").value = sel;
}

async function loadSettings() {
  try {
    const [cfgRes, modRes] = await Promise.all([fetch("/api/settings"), fetch("/api/models")]);
    const cfg = await cfgRes.json();
    const modData = await modRes.json();
    const models = modData.models || [];

    selectedConcurrency = cfg.seasonConcurrency || 4;
    selectedBatchSize = cfg.maxCuesPerCall || 160;
    renderConcurrencyPicker();
    renderBatchSizePicker();

    const sel = document.getElementById("cfgModelSelect");
    const list = models.includes(cfg.opencodeModel) ? models : [cfg.opencodeModel, ...models];
    sel.innerHTML = list
      .map(
        (m) =>
          `<option value="${esc(m)}"${m === cfg.opencodeModel ? " selected" : ""}>${esc(m)}${m.includes("-free") ? " (grátis)" : ""}</option>`
      )
      .join("");
    document.getElementById("cfgModelCustom").value = cfg.opencodeModel || "";
    document.getElementById("cfgLang").value = cfg.targetLang || "pt-BR";
    document.getElementById("cfgHonorifics").checked = Boolean(cfg.stripHonorifics);
    document.getElementById("cfgAutoOnPlay").checked = Boolean(cfg.autoTranslateOnPlay);
    document.getElementById("cfgPrefetch").checked = Boolean(cfg.prefetchSeason);
    document.getElementById("cfgStremioUrl").value = cfg.stremioServerUrl || "http://127.0.0.1:11470";
    settingsLoaded = true;
  } catch {
    showToast("Erro ao carregar configurações");
  }
}

async function saveSettings() {
  const payload = {
    seasonConcurrency: selectedConcurrency,
    maxCuesPerCall: selectedBatchSize,
    opencodeModel: document.getElementById("cfgModelCustom").value.trim(),
    targetLang: document.getElementById("cfgLang").value,
    stripHonorifics: document.getElementById("cfgHonorifics").checked,
    autoTranslateOnPlay: document.getElementById("cfgAutoOnPlay").checked,
    prefetchSeason: document.getElementById("cfgPrefetch").checked,
    stremioServerUrl: document.getElementById("cfgStremioUrl").value.trim(),
  };
  const res = await fetch("/api/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (res.ok) {
    showToast("Configurações salvas");
    document.getElementById("settingsSavedHint").textContent = `Salvo às ${new Date().toLocaleTimeString("pt-BR")}`;
    refresh();
  } else {
    showToast("Erro ao salvar");
  }
}

async function refresh() {
  try {
    const res = await fetch("/api/status");
    const data = await res.json();
    latestState = data;
    if (data.serverNow) clockOffsetMs = data.serverNow - Date.now();
    renderSidebar();
    if (activeTab === "queue") {
      renderQueueList(false);
      renderInspector(false);
    } else if (activeTab === "library") {
      renderLibrary();
    }
  } catch {
    document.getElementById("miniStateText").textContent = "Offline";
  }
}

renderConcurrencyPicker();
renderBatchSizePicker();
refresh();
setInterval(refresh, 2000);
setInterval(updateLiveTimersOnly, 1000);
