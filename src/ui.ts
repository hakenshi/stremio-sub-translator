import type { AppConfig } from "./config";

export function renderDashboard(config: AppConfig): string {
  const manifestUrl = `${config.publicBaseUrl}/manifest.json`;
  const modelLabel = `${config.opencodeProvider}/${config.opencodeModel}`;
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Cabine de Legendas</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --room: #12151C;
      --console: #181C26;
      --console-raised: #1E2432;
      --ink: #EEF0F4;
      --muted: #8B95AB;
      --sub-gold: #F2C94C;
      --sub-gold-dim: rgba(242, 201, 76, 0.14);
      --ok: #4ADE80;
      --ok-dim: rgba(74, 222, 128, 0.13);
      --err: #F87171;
      --err-dim: rgba(248, 113, 113, 0.14);
      --hairline: #252B3B;
      --hairline-strong: #343C52;
    }

    * { box-sizing: border-box; }

    html, body {
      margin: 0;
      padding: 0;
      background: var(--room);
      color: var(--ink);
      font-family: "Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, sans-serif;
      font-size: 15px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }

    .page {
      max-width: 1120px;
      margin: 0 auto;
      padding: 28px 24px 72px;
    }

    /* Top bar */
    .topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 20px;
      border-bottom: 1px solid var(--hairline);
    }

    .brand {
      display: flex;
      align-items: baseline;
      gap: 12px;
    }

    .brand-title {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
      letter-spacing: -0.025em;
      color: var(--ink);
    }

    .brand-lang {
      font-size: 13px;
      font-weight: 500;
      color: var(--muted);
    }

    .addon-strip {
      display: flex;
      align-items: center;
      gap: 10px;
      background: var(--console);
      border: 1px solid var(--hairline);
      border-radius: 10px;
      padding: 6px 6px 6px 12px;
    }

    .addon-url {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 12.5px;
      color: var(--muted);
      user-select: all;
    }

    /* Buttons & Inputs */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      border: 1px solid transparent;
      border-radius: 8px;
      padding: 8px 14px;
      font-family: inherit;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
    }

    .btn:focus-visible, input:focus-visible {
      outline: 2px solid var(--sub-gold);
      outline-offset: 2px;
    }

    .btn-primary {
      background: var(--sub-gold);
      color: #14161D;
    }
    .btn-primary:hover { background: #F7D56B; }

    .btn-subtle {
      background: var(--console-raised);
      border-color: var(--hairline-strong);
      color: var(--ink);
      padding: 6px 12px;
      font-size: 12.5px;
    }
    .btn-subtle:hover { border-color: var(--sub-gold); }

    .btn-text {
      background: transparent;
      color: var(--muted);
      padding: 4px 8px;
      font-size: 12.5px;
      font-weight: 500;
    }
    .btn-text:hover { color: var(--ink); }

    .btn-remove {
      background: transparent;
      color: var(--muted);
      padding: 4px 8px;
      font-size: 12.5px;
      font-weight: 500;
    }
    .btn-remove:hover { color: var(--err); }

    .field {
      width: 100%;
      background: var(--room);
      border: 1px solid var(--hairline-strong);
      border-radius: 8px;
      padding: 9px 12px;
      color: var(--ink);
      font-family: inherit;
      font-size: 14px;
    }
    .field::placeholder { color: #636C82; }

    /* Focal Hero: Cinema Projection Stage */
    .stage {
      position: relative;
      margin: 24px 0 32px;
      background: radial-gradient(120% 100% at 85% 0%, rgba(242, 201, 76, 0.08) 0%, rgba(24, 28, 38, 1) 58%);
      border: 1px solid var(--hairline-strong);
      border-radius: 14px;
      padding: 26px 28px;
      overflow: hidden;
    }

    .stage-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 18px;
    }

    .stage-status {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 600;
      color: var(--sub-gold);
    }

    .stage-status.idle { color: var(--ok); }
    .stage-status.warn { color: var(--err); }

    .metric-err strong { color: var(--err); }

    .queue-toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .btn-danger-outline {
      background: transparent;
      border-color: rgba(248, 113, 113, 0.35);
      color: var(--err);
      padding: 5px 10px;
      font-size: 12px;
    }
    .btn-danger-outline:hover {
      background: var(--err-dim);
      border-color: var(--err);
    }

    .btn-mini {
      background: var(--console-raised);
      border-color: var(--hairline-strong);
      color: var(--ink);
      padding: 4px 9px;
      font-size: 12px;
      font-weight: 500;
    }
    .btn-mini:hover { border-color: var(--sub-gold); color: var(--sub-gold); }

    .btn-mini-cancel {
      background: transparent;
      border-color: rgba(248, 113, 113, 0.32);
      color: var(--err);
      padding: 4px 9px;
      font-size: 12px;
      font-weight: 500;
    }
    .btn-mini-cancel:hover { background: var(--err-dim); border-color: var(--err); }

    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: currentColor;
    }

    .status-dot.live {
      box-shadow: 0 0 0 0 rgba(242, 201, 76, 0.6);
      animation: cinema-pulse 1.8s infinite;
    }

    @keyframes cinema-pulse {
      0% { box-shadow: 0 0 0 0 rgba(242, 201, 76, 0.55); }
      70% { box-shadow: 0 0 0 9px rgba(242, 201, 76, 0); }
      100% { box-shadow: 0 0 0 0 rgba(242, 201, 76, 0); }
    }

    .stage-metrics {
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
      font-size: 13px;
      color: var(--muted);
    }

    .stage-metrics strong {
      color: var(--ink);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }

    .stage-body {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 20px;
    }

    .stage-headline {
      margin: 0;
      font-size: clamp(22px, 3vw, 30px);
      font-weight: 700;
      letter-spacing: -0.03em;
      line-height: 1.2;
      max-width: 640px;
    }

    .stage-subtitle {
      margin: 6px 0 0;
      font-size: 14.5px;
      color: var(--muted);
      max-width: 62ch;
    }

    .stage-timecode {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: clamp(28px, 4vw, 40px);
      font-weight: 600;
      letter-spacing: -0.03em;
      color: var(--sub-gold);
      font-variant-numeric: tabular-nums;
      line-height: 1;
    }

    .stage-cue-line {
      margin-top: 20px;
      padding-top: 14px;
      border-top: 1px solid var(--hairline);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 12.5px;
      color: var(--muted);
    }

    .stage-rail {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 3px;
      background: transparent;
      overflow: hidden;
    }

    .stage-rail.active::after {
      content: "";
      position: absolute;
      inset: 0;
      width: 36%;
      background: linear-gradient(90deg, transparent, var(--sub-gold), transparent);
      animation: sweep 2.1s ease-in-out infinite;
    }

    @keyframes sweep {
      0% { transform: translateX(-110%); }
      100% { transform: translateX(310%); }
    }

    /* Main Asymmetric Workbench */
    .workbench {
      display: grid;
      grid-template-columns: 340px minmax(0, 1fr);
      gap: 32px;
      align-items: start;
    }

    @media (max-width: 860px) {
      .workbench { grid-template-columns: 1fr; gap: 28px; }
    }

    .panel-title {
      margin: 0 0 14px;
      font-size: 16px;
      font-weight: 600;
      letter-spacing: -0.015em;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .panel-count {
      font-size: 12.5px;
      font-weight: 500;
      color: var(--muted);
    }

    /* Left control column */
    .control-box {
      background: var(--console);
      border: 1px solid var(--hairline);
      border-radius: 12px;
      padding: 18px;
    }

    .search-row {
      display: flex;
      gap: 8px;
    }

    .results-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 12px;
    }

    .result-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      text-align: left;
      background: var(--room);
      border: 1px solid var(--hairline);
      border-radius: 8px;
      padding: 9px 11px;
      color: var(--ink);
      cursor: pointer;
      font-family: inherit;
      font-size: 13.5px;
      transition: border-color 140ms ease;
    }
    .result-item:hover { border-color: var(--sub-gold); }
    .result-item.selected {
      border-color: var(--sub-gold);
      background: var(--sub-gold-dim);
    }

    .result-meta {
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
    }

    .season-form {
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px solid var(--hairline);
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .selected-summary {
      font-size: 13px;
      color: var(--muted);
    }

    .selected-summary strong {
      color: var(--ink);
      font-weight: 600;
    }

    .season-form .btn-primary {
      width: 100%;
      padding: 11px 14px;
    }

    .btn-primary:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .field-label {
      display: block;
      font-size: 12px;
      color: var(--muted);
      margin-bottom: 5px;
    }

    .howto {
      margin-top: 18px;
      padding: 16px 18px;
      border-left: 2px solid var(--hairline-strong);
      font-size: 13.5px;
      color: var(--muted);
    }

    .howto p { margin: 0 0 8px; }
    .howto p:last-child { margin: 0; }
    .howto strong { color: var(--ink); font-weight: 600; }

    /* Right column: Queue & Show-Grouped Library */
    .section-block + .section-block {
      margin-top: 32px;
    }

    .queue-list {
      border-top: 1px solid var(--hairline);
    }

    .queue-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto auto;
      align-items: center;
      gap: 12px;
      padding: 12px 2px;
      border-bottom: 1px solid var(--hairline);
    }

    @media (max-width: 640px) {
      .queue-row {
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 8px;
      }
    }

    .q-title {
      font-weight: 500;
      color: var(--ink);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .q-sub {
      font-size: 12.5px;
      color: var(--muted);
      margin-top: 2px;
    }

    .q-err {
      font-size: 12px;
      color: var(--err);
      margin-top: 4px;
      word-break: break-word;
    }

    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
    }

    .pill-running   { background: var(--sub-gold-dim); color: var(--sub-gold); }
    .pill-queued    { background: var(--console-raised); color: var(--muted); }
    .pill-done      { background: var(--ok-dim); color: var(--ok); }
    .pill-error     { background: var(--err-dim); color: var(--err); }
    .pill-cancelled { background: rgba(139, 149, 171, 0.14); color: var(--muted); }

    .timecode {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 12.5px;
      font-variant-numeric: tabular-nums;
      color: var(--muted);
      min-width: 64px;
      text-align: right;
    }

    .timecode.active { color: var(--sub-gold); font-weight: 600; }

    /* Show-grouped Library */
    .show-group {
      border-top: 1px solid var(--hairline);
      padding: 16px 0 6px;
    }

    .show-header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 10px;
    }

    .show-name {
      margin: 0;
      font-size: 15.5px;
      font-weight: 600;
      color: var(--ink);
    }

    .show-count {
      font-size: 12.5px;
      color: var(--muted);
    }

    .ep-row {
      display: grid;
      grid-template-columns: 72px minmax(0, 1fr) auto auto;
      align-items: center;
      gap: 12px;
      padding: 8px 10px;
      border-radius: 8px;
      transition: background-color 120ms ease;
    }
    .ep-row:hover { background: var(--console); }

    .ep-code {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 13px;
      font-weight: 600;
      color: var(--sub-gold);
    }

    .ep-info {
      font-size: 13px;
      color: var(--muted);
    }

    .ep-actions {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .ep-actions a {
      color: var(--ink);
      text-decoration: none;
      font-size: 12.5px;
      font-weight: 500;
      padding: 4px 8px;
      border-radius: 6px;
    }
    .ep-actions a:hover { background: var(--console-raised); color: var(--sub-gold); }

    .empty-msg {
      padding: 18px 0;
      color: var(--muted);
      font-size: 14px;
      border-top: 1px solid var(--hairline);
    }

    .toast {
      position: fixed;
      right: 22px;
      bottom: 22px;
      background: var(--console-raised);
      border: 1px solid var(--sub-gold);
      color: var(--ink);
      padding: 10px 16px;
      border-radius: 10px;
      font-size: 13.5px;
      font-weight: 500;
      opacity: 0;
      pointer-events: none;
      transform: translateY(6px);
      transition: opacity 160ms ease, transform 160ms ease;
    }
    .toast.show { opacity: 1; transform: translateY(0); }

    @media (prefers-reduced-motion: reduce) {
      .status-dot.live, .stage-rail.active::after { animation: none; }
      .toast, .btn, .result-item, .ep-row { transition: none; }
    }
  </style>
</head>
<body>
  <div class="page">
    <header class="topbar">
      <div class="brand">
        <h1 class="brand-title">Cabine de Legendas</h1>
        <span class="brand-lang">Tradutor automático para ${config.targetLang}</span>
      </div>
      <div class="addon-strip">
        <span class="addon-url" id="manifestUrl">${manifestUrl}</span>
        <button class="btn btn-subtle" onclick="copyManifest()">Copiar link do Stremio</button>
      </div>
    </header>

    <section class="stage" aria-live="polite">
      <div class="stage-top">
        <div class="stage-status idle" id="stageStatus">
          <span class="status-dot" id="stageDot"></span>
          <span id="stageStatusText">Conectando ao servidor local</span>
        </div>
        <div class="stage-metrics">
          <span><strong id="mSaved">0</strong> salvas</span>
          <span><strong id="mQueued">0</strong> na fila</span>
          <span class="metric-err" id="mErrWrap" style="display:none;"><strong id="mErrors">0</strong> com erro</span>
          <span>Média <strong id="mAvg">—</strong></span>
        </div>
      </div>

      <div class="stage-body">
        <div>
          <h2 class="stage-headline" id="stageHeadline">Pronto para traduzir</h2>
          <p class="stage-subtitle" id="stageSubtitle">Dê play em qualquer episódio no Stremio ou dispare uma temporada inteira abaixo.</p>
        </div>
        <div class="stage-timecode" id="stageTimer">00:00</div>
      </div>

      <div class="stage-cue-line">
        <span>Modelo: ${modelLabel}</span>
        <span id="syncClock">Sincronizando...</span>
      </div>
      <div class="stage-rail" id="stageRail"></div>
    </section>

    <main class="workbench">
      <aside>
        <h3 class="panel-title">Traduzir série ou filme</h3>
        <div class="control-box">
          <div class="search-row">
            <input class="field" id="qTitle" placeholder="Cole o link do Stremio (ou digite o nome)..." oninput="debouncedInput()" onkeydown="if(event.key==='Enter') handleEnter()" />
          </div>
          <div class="results-list" id="searchResults"></div>

          <div class="season-form">
            <div class="selected-summary" id="selectedSummary" style="display:none;"></div>
            <div id="seasonPickerWrap" style="display:none;">
              <label class="field-label" for="seasonSelect">Escopo</label>
              <select class="field" id="seasonSelect" onchange="updateActionLabel()"></select>
            </div>
            <button class="btn btn-primary" id="translateBtn" onclick="triggerTranslateAll()">Traduzir tudo</button>
          </div>
        </div>

        <div class="howto">
          <p><strong>Dica:</strong> no Stremio, clique em compartilhar na página da série, copie o link e cole acima (também aceita link do IMDb ou nome).</p>
          <p><strong>Instalar no Stremio:</strong> vá em Addons, clique em adicionar e cole o link lá do topo.</p>
        </div>
      </aside>

      <div>
        <section class="section-block">
          <h3 class="panel-title">
            <span>Fila de tradução</span>
            <span class="queue-toolbar">
              <span class="panel-count" id="queueCount"></span>
              <button class="btn btn-danger-outline" id="cancelAllBtn" style="display:none;" onclick="cancelAllJobs()">Cancelar tudo</button>
              <button class="btn btn-text" id="clearJobsBtn" style="display:none;" onclick="clearInactiveJobs()">Limpar histórico</button>
            </span>
          </h3>
          <div id="queueWrap" class="empty-msg">Nenhuma tradução em andamento.</div>
        </section>

        <section class="section-block">
          <h3 class="panel-title">
            <span>Biblioteca traduzida</span>
            <span class="panel-count" id="libraryCount"></span>
          </h3>
          <div id="libraryWrap" class="empty-msg">Nenhuma legenda salva ainda.</div>
        </section>
      </div>
    </main>
  </div>

  <div class="toast" id="toast" role="status"></div>

  <script>
    let latestState = null;
    let clockOffsetMs = 0;
    let selectedShow = null;
    let selectedMeta = null;
    let searchDebounce = null;

    function esc(s) {
      return String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }

    function fmtClock(ms) {
      if (ms == null || isNaN(ms) || ms < 0) return '00:00';
      const total = Math.floor(ms / 1000);
      const m = Math.floor(total / 60);
      const s = total % 60;
      return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    function fmtHuman(ms) {
      if (ms == null || isNaN(ms) || ms < 0) return '—';
      const sec = ms / 1000;
      if (sec < 60) return sec.toFixed(1) + 's';
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return m + 'm ' + String(s).padStart(2, '0') + 's';
    }

    function parseEpCode(videoId, season, episode) {
      if (season != null && episode != null) {
        return 'S' + String(season).padStart(2, '0') + 'E' + String(episode).padStart(2, '0');
      }
      const parts = String(videoId || '').split(':');
      if (parts.length >= 3) {
        return 'S' + String(parts[1]).padStart(2, '0') + 'E' + String(parts[2]).padStart(2, '0');
      }
      return 'Filme';
    }

    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(window._toastTimer);
      window._toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
    }

    function copyManifest() {
      navigator.clipboard?.writeText(document.getElementById('manifestUrl').textContent);
      showToast('Link do Stremio copiado');
    }

    function looksLikeLinkOrId(val) {
      return /(strem\.?io|imdb\.com|kitsu:\d+|\btt\d{6,10}\b)/i.test(val);
    }

    function applyResolvedMeta(meta) {
      selectedShow = { id: meta.id, type: meta.type, name: meta.name };
      selectedMeta = meta;
      const summary = document.getElementById('selectedSummary');
      const pickerWrap = document.getElementById('seasonPickerWrap');
      const select = document.getElementById('seasonSelect');
      summary.style.display = 'block';
      if (meta.type === 'movie') {
        summary.innerHTML = '<strong>' + esc(meta.name) + '</strong> (Filme · original: ' + esc(meta.originalLang) + ')';
        pickerWrap.style.display = 'none';
      } else {
        const seasons = meta.seasons || [];
        summary.innerHTML = '<strong>' + esc(meta.name) + '</strong> (' + seasons.length + (seasons.length === 1 ? ' temporada' : ' temporadas') + ', ' + meta.totalEpisodes + ' episódios · original: ' + esc(meta.originalLang) + ')';
        if (seasons.length > 0) {
          let opts = '<option value="all">Todas as temporadas (' + meta.totalEpisodes + ' episódios)</option>';
          for (const s of seasons) {
            opts += '<option value="' + s.season + '">Temporada ' + s.season + ' (' + s.episodeCount + (s.episodeCount === 1 ? ' episódio' : ' episódios') + ')</option>';
          }
          select.innerHTML = opts;
          pickerWrap.style.display = 'block';
        } else {
          pickerWrap.style.display = 'none';
        }
      }
      updateActionLabel();
    }

    function debouncedInput() {
      clearTimeout(searchDebounce);
      const q = document.getElementById('qTitle').value.trim();
      if (!q) {
        selectedShow = null;
        selectedMeta = null;
        document.getElementById('searchResults').innerHTML = '';
        document.getElementById('selectedSummary').style.display = 'none';
        document.getElementById('seasonPickerWrap').style.display = 'none';
        updateActionLabel();
        return;
      }
      if (looksLikeLinkOrId(q)) {
        document.getElementById('searchResults').innerHTML = '';
        searchDebounce = setTimeout(() => resolveLink(q), 120);
        return;
      }
      if (q.length < 2) {
        document.getElementById('searchResults').innerHTML = '';
        return;
      }
      searchDebounce = setTimeout(() => searchShow(), 320);
    }

    async function resolveLink(input) {
      const summary = document.getElementById('selectedSummary');
      const pickerWrap = document.getElementById('seasonPickerWrap');
      summary.style.display = 'block';
      summary.textContent = 'Identificando link do Stremio...';
      pickerWrap.style.display = 'none';
      try {
        const res = await fetch('/api/resolve?input=' + encodeURIComponent(input));
        const data = await res.json();
        if (data.resolved) {
          applyResolvedMeta(data.resolved);
        } else {
          selectedShow = null;
          selectedMeta = null;
          summary.innerHTML = '<span class="q-err">Não consegui identificar esse link. Tente copiar o link da página da série no Stremio ou o link do IMDb.</span>';
          updateActionLabel();
        }
      } catch (e) {
        summary.innerHTML = '<span class="q-err">Erro ao ler link: ' + esc(e.message) + '</span>';
      }
    }

    async function handleEnter() {
      clearTimeout(searchDebounce);
      const q = document.getElementById('qTitle').value.trim();
      if (!q) return;
      if (looksLikeLinkOrId(q)) {
        if (!selectedShow) await resolveLink(q);
        if (selectedShow) return triggerTranslateAll();
        return;
      }
      if (selectedShow && selectedShow.name.toLowerCase() === q.toLowerCase()) {
        return triggerTranslateAll();
      }
      await searchShow();
    }

    function updateActionLabel() {
      const btn = document.getElementById('translateBtn');
      if (!selectedShow) {
        btn.textContent = 'Traduzir tudo';
        return;
      }
      if (selectedShow.type === 'movie') {
        btn.textContent = 'Traduzir filme';
        return;
      }
      const val = document.getElementById('seasonSelect').value;
      if (!val || val === 'all') {
        const total = selectedMeta ? selectedMeta.totalEpisodes : null;
        btn.textContent = total ? 'Traduzir tudo (' + total + ' eps)' : 'Traduzir tudo';
      } else {
        btn.textContent = 'Traduzir Temporada ' + val;
      }
    }

    async function searchShow() {
      const q = document.getElementById('qTitle').value.trim();
      if (!q) return;
      const box = document.getElementById('searchResults');
      box.innerHTML = '<span class="result-meta">Buscando títulos...</span>';
      try {
        const res = await fetch('/api/search?q=' + encodeURIComponent(q));
        const data = await res.json();
        const items = data.matches || [];
        window._searchMatches = items;
        if (!items.length) {
          box.innerHTML = '<span class="result-meta">Nada encontrado para "' + esc(q) + '".</span>';
          return;
        }
        box.innerHTML = items.map((m, idx) =>
          '<button class="result-item' + (selectedShow && selectedShow.id === m.id ? ' selected' : '') + '" onclick="selectShow(' + idx + ')">' +
            '<span>' + esc(m.name) + '</span>' +
            '<span class="result-meta">' + esc(m.year || (m.type === 'movie' ? 'Filme' : 'Série')) + '</span>' +
          '</button>'
        ).join('');
      } catch (e) {
        box.innerHTML = '<span class="q-err">Não foi possível buscar agora: ' + esc(e.message) + '</span>';
      }
    }

    async function selectShow(idx) {
      const m = (window._searchMatches || [])[idx];
      if (!m) return;
      selectedShow = m;
      selectedMeta = null;
      document.querySelectorAll('.result-item').forEach((el, i) => {
        el.classList.toggle('selected', i === idx);
      });

      const summary = document.getElementById('selectedSummary');
      const pickerWrap = document.getElementById('seasonPickerWrap');
      const select = document.getElementById('seasonSelect');
      summary.style.display = 'block';
      summary.innerHTML = 'Carregando temporadas de <strong>' + esc(m.name) + '</strong>...';
      pickerWrap.style.display = 'none';
      updateActionLabel();

      try {
        const res = await fetch('/api/meta/' + encodeURIComponent(m.type) + '/' + encodeURIComponent(m.id));
        const meta = await res.json();
        applyResolvedMeta(meta);
      } catch (e) {
        summary.innerHTML = '<span class="q-err">Falha ao carregar temporadas: ' + esc(e.message) + '</span>';
      }
    }

    async function triggerTranslateAll() {
      const btn = document.getElementById('translateBtn');
      const q = document.getElementById('qTitle').value.trim();
      if (!selectedShow && !q) {
        showToast('Digite o nome de uma série ou filme primeiro');
        document.getElementById('qTitle').focus();
        return;
      }

      btn.disabled = true;
      try {
        const payload = selectedShow
          ? {
              imdbId: selectedShow.id,
              mediaType: selectedShow.type,
              season: selectedShow.type === 'movie'
                ? 'all'
                : (document.getElementById('seasonSelect').value === 'all' || !document.getElementById('seasonSelect').value
                    ? 'all'
                    : Number(document.getElementById('seasonSelect').value)),
            }
          : { query: q, season: 'all' };

        const res = await fetch('/api/translate/show', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || data.error) {
          showToast(data.error || 'Falha ao enfileirar');
        } else {
          const n = data.enqueued ? data.enqueued.length : 0;
          if (n > 0) {
            showToast(data.showTitle + ': ' + n + (n === 1 ? ' episódio adicionado à fila' : ' episódios adicionados à fila'));
          } else {
            showToast(data.showTitle + ': todos os episódios já estão traduzidos');
          }
          refresh();
        }
      } finally {
        btn.disabled = false;
      }
    }

    async function cancelJob(videoId) {
      await fetch('/api/jobs/' + encodeURIComponent(videoId) + '/cancel', { method: 'POST' });
      showToast('Cancelado: ' + videoId);
      refresh();
    }

    async function cancelAllJobs() {
      const res = await fetch('/api/jobs/cancel-all', { method: 'POST' });
      const data = await res.json();
      const total = (data.cancelledQueued || 0) + (data.cancelledRunning || 0);
      showToast(total > 0 ? total + ' traduções canceladas' : 'Nada em andamento para cancelar');
      refresh();
    }

    async function retryJob(videoId) {
      await fetch('/api/jobs/' + encodeURIComponent(videoId) + '/retry', { method: 'POST' });
      showToast('Reenfileirado: ' + videoId);
      refresh();
    }

    async function clearInactiveJobs() {
      await fetch('/api/jobs', { method: 'DELETE' });
      showToast('Histórico limpo');
      refresh();
    }

    async function deleteSub(videoId) {
      await fetch('/api/subtitles/' + encodeURIComponent(videoId), { method: 'DELETE' });
      showToast('Legenda removida');
      refresh();
    }

    function render() {
      if (!latestState) return;
      const now = Date.now() + clockOffsetMs;
      const jobs = latestState.jobs || [];
      const subs = latestState.subtitles || [];

      const running = jobs.filter(j => j.status === 'running');
      const queued = jobs.filter(j => j.status === 'queued');
      const errored = jobs.filter(j => j.status === 'error');
      const inactive = jobs.filter(j => j.status !== 'running' && j.status !== 'queued');
      const timed = subs.filter(s => s.duration_ms != null && s.duration_ms > 0);
      const avgMs = timed.length ? timed.reduce((a, b) => a + b.duration_ms, 0) / timed.length : null;

      document.getElementById('mSaved').textContent = String(subs.length);
      document.getElementById('mQueued').textContent = String(queued.length);
      document.getElementById('mAvg').textContent = fmtHuman(avgMs);
      document.getElementById('mErrors').textContent = String(errored.length);
      document.getElementById('mErrWrap').style.display = errored.length > 0 ? 'inline' : 'none';

      document.getElementById('cancelAllBtn').style.display = (running.length + queued.length) > 0 ? 'inline-flex' : 'none';
      document.getElementById('clearJobsBtn').style.display = inactive.length > 0 ? 'inline-flex' : 'none';

      // Update Hero Stage
      const statusEl = document.getElementById('stageStatus');
      const dotEl = document.getElementById('stageDot');
      const statusText = document.getElementById('stageStatusText');
      const headline = document.getElementById('stageHeadline');
      const subtitle = document.getElementById('stageSubtitle');
      const timerEl = document.getElementById('stageTimer');
      const railEl = document.getElementById('stageRail');

      if (running.length > 0) {
        const cur = running[0];
        const elapsed = cur.started_at ? Math.max(0, now - cur.started_at) : 0;
        statusEl.className = 'stage-status';
        dotEl.className = 'status-dot live';
        statusText.textContent = running.length > 1
          ? 'Traduzindo ' + running.length + ' episódios em paralelo'
          : 'Traduzindo agora';
        headline.textContent = (cur.show_title || cur.video_id) + ' ' + parseEpCode(cur.video_id);
        subtitle.textContent = queued.length > 0
          ? 'Mais ' + queued.length + ' episódios aguardando na fila.' + (errored.length ? ' (' + errored.length + ' com erro)' : '')
          : 'Traduzindo texto integral do idioma original e salvando no SQLite.';
        timerEl.textContent = fmtClock(elapsed);
        railEl.className = 'stage-rail active';
      } else if (errored.length > 0) {
        const lastErr = errored[0];
        statusEl.className = 'stage-status warn';
        dotEl.className = 'status-dot';
        statusText.textContent = errored.length === 1 ? '1 episódio falhou na fila' : errored.length + ' episódios falharam na fila';
        headline.textContent = (lastErr.show_title || lastErr.video_id) + ' ' + parseEpCode(lastErr.video_id);
        subtitle.textContent = lastErr.error || 'Erro ao traduzir este episódio. Veja detalhes na fila abaixo.';
        timerEl.textContent = lastErr.duration_ms ? fmtClock(lastErr.duration_ms) : '00:00';
        railEl.className = 'stage-rail';
      } else {
        statusEl.className = 'stage-status idle';
        dotEl.className = 'status-dot';
        statusText.textContent = 'Pronto e ouvindo o Stremio';
        if (subs.length > 0) {
          const last = subs[0];
          headline.textContent = last.show_title || 'Biblioteca pronta';
          subtitle.textContent = 'Última legenda pronta: ' + parseEpCode(last.video_id, last.season, last.episode) +
            ' (' + last.cue_count + ' falas' + (last.duration_ms ? ', traduzida em ' + fmtHuman(last.duration_ms) : '') + ').';
          timerEl.textContent = last.duration_ms ? fmtClock(last.duration_ms) : fmtClock(0);
        } else {
          headline.textContent = 'Nenhuma legenda traduzida ainda';
          subtitle.textContent = 'Dê play em qualquer episódio no Stremio ou digite o nome ao lado para traduzir tudo.';
          timerEl.textContent = '00:00';
        }
        railEl.className = 'stage-rail';
      }

      // Render Queue
      const queueWrap = document.getElementById('queueWrap');
      document.getElementById('queueCount').textContent = jobs.length ? jobs.length + ' registros' : '';
      if (!jobs.length) {
        queueWrap.className = 'empty-msg';
        queueWrap.textContent = 'Nenhuma tradução na fila. Quando você abrir um episódio no Stremio ou disparar uma série, o progresso aparece aqui ao vivo.';
      } else {
        queueWrap.className = 'queue-list';
        queueWrap.innerHTML = jobs.map(j => {
          const isRunning = j.status === 'running';
          const isQueued = j.status === 'queued';
          const isError = j.status === 'error';
          const isCancelled = j.status === 'cancelled';
          const elapsed = isRunning && j.started_at ? Math.max(0, now - j.started_at) : j.duration_ms;
          const label = isRunning ? 'Traduzindo'
            : isQueued ? 'Na fila'
            : j.status === 'done' ? 'Concluído'
            : isCancelled ? 'Cancelado' : 'Erro';
          const actionBtn = (isRunning || isQueued)
            ? '<button class="btn btn-mini-cancel" onclick="cancelJob(\\'' + esc(j.video_id) + '\\')">Cancelar</button>'
            : (isError || isCancelled)
              ? '<button class="btn btn-mini" onclick="retryJob(\\'' + esc(j.video_id) + '\\')">Tentar de novo</button>'
              : '';
          return '<div class="queue-row">' +
            '<div>' +
              '<div class="q-title">' + esc(j.show_title || j.video_id) + ' ' + esc(parseEpCode(j.video_id)) + '</div>' +
              '<div class="q-sub">' + esc(j.video_id) + '</div>' +
              (j.error && isError ? '<div class="q-err">' + esc(j.error) + '</div>' : '') +
            '</div>' +
            '<span class="pill pill-' + esc(j.status) + '">' + label + '</span>' +
            '<span class="timecode' + (isRunning ? ' active' : '') + '">' + (isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)) + '</span>' +
            '<div>' + actionBtn + '</div>' +
          '</div>';
        }).join('');
      }

      // Render Library grouped by Show
      const libWrap = document.getElementById('libraryWrap');
      document.getElementById('libraryCount').textContent = subs.length ? subs.length + ' legendas' : '';
      if (!subs.length) {
        libWrap.className = 'empty-msg';
        libWrap.textContent = 'Suas legendas traduzidas ficam salvas aqui no SQLite e aparecem automaticamente no Stremio.';
      } else {
        const groups = new Map();
        for (const s of subs) {
          const key = s.imdb_id || s.video_id;
          if (!groups.has(key)) groups.set(key, { title: s.show_title || key, items: [] });
          groups.get(key).items.push(s);
        }
        libWrap.className = '';
        let html = '';
        for (const [, g] of groups) {
          g.items.sort((a, b) => (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 0) - (b.episode ?? 0));
          html += '<div class="show-group">' +
            '<div class="show-header">' +
              '<h4 class="show-name">' + esc(g.title) + '</h4>' +
              '<span class="show-count">' + g.items.length + (g.items.length === 1 ? ' episódio' : ' episódios') + '</span>' +
            '</div>' +
            g.items.map(s => {
              const ep = parseEpCode(s.video_id, s.season, s.episode);
              const srcLabel = s.source_kind === 'embedded' ? s.source_lang + ' embutida' : s.source_lang + ' original';
              const syncLabel = Number(s.sync_offset) !== 0 ? ', ajuste ' + (s.sync_offset > 0 ? '+' : '') + Number(s.sync_offset).toFixed(2) + 's' : '';
              return '<div class="ep-row">' +
                '<span class="ep-code">' + esc(ep) + '</span>' +
                '<span class="ep-info">' + esc(srcLabel) + ', ' + esc(s.cue_count) + ' falas' + esc(syncLabel) + '</span>' +
                '<span class="timecode">' + fmtHuman(s.duration_ms) + '</span>' +
                '<div class="ep-actions">' +
                  '<a href="/srt/' + encodeURIComponent(s.video_id) + '.srt" target="_blank">Baixar .srt</a>' +
                  '<button class="btn btn-remove" onclick="deleteSub(\\'' + esc(s.video_id) + '\\')">Remover</button>' +
                '</div>' +
              '</div>';
            }).join('') +
          '</div>';
        }
        libWrap.innerHTML = html;
      }
    }

    async function refresh() {
      try {
        const res = await fetch('/api/status');
        const data = await res.json();
        latestState = data;
        if (data.serverNow) clockOffsetMs = data.serverNow - Date.now();
        document.getElementById('syncClock').textContent = 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR');
        render();
      } catch {
        document.getElementById('syncClock').textContent = 'Sem conexão com o servidor';
      }
    }

    refresh();
    setInterval(refresh, 2000);
    setInterval(render, 1000);
  </script>
</body>
</html>`;
}
