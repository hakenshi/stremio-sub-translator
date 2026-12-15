import type { AppConfig } from "./config";

export function renderDashboard(config: AppConfig): string {
  const manifestUrl = `${config.publicBaseUrl}/manifest.json`;
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Stremio Sub Translator — Live Queue</title>
  <style>
    :root {
      --bg: #0c0d10;
      --card: #14161c;
      --border: #232734;
      --text: #e6e8ef;
      --muted: #8b92a6;
      --accent: #7c5cff;
      --green: #22c55e;
      --amber: #f59e0b;
      --red: #ef4444;
      --blue: #38bdf8;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.45;
    }
    .wrap { max-width: 1080px; margin: 0 auto; padding: 24px 18px 60px; }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 20px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--border);
    }
    h1 { margin: 0; font-size: 20px; letter-spacing: -0.02em; display: flex; align-items: center; gap: 10px; }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--green); box-shadow: 0 0 10px var(--green); }
    .meta { font-size: 12px; color: var(--muted); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .manifest-bar {
      display: flex; align-items: center; gap: 8px;
      background: var(--card); border: 1px solid var(--border); border-radius: 8px; padding: 6px 10px;
    }
    .manifest-bar code { font-size: 12px; color: var(--blue); }
    button {
      background: var(--accent); color: #fff; border: 0; border-radius: 6px;
      padding: 6px 12px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    button:hover { filter: brightness(1.12); }
    button.ghost { background: transparent; border: 1px solid var(--border); color: var(--muted); }
    button.ghost:hover { color: var(--text); border-color: #3a4156; }
    button.danger { background: transparent; border: 1px solid #3f1d24; color: #f87171; padding: 4px 8px; }
    button.danger:hover { background: #3f1d24; }
    .stats {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 12px; margin-bottom: 20px;
    }
    .stat {
      background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px;
    }
    .stat .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
    .stat .val { font-size: 26px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .card {
      background: var(--card); border: 1px solid var(--border); border-radius: 10px;
      padding: 16px; margin-bottom: 18px;
    }
    .card h2 {
      margin: 0 0 12px; font-size: 14px; text-transform: uppercase;
      letter-spacing: 0.06em; color: var(--muted);
      display: flex; align-items: center; justify-content: space-between;
    }
    .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    input, select {
      background: #0d0f14; color: var(--text); border: 1px solid var(--border);
      border-radius: 6px; padding: 7px 10px; font-size: 13px;
    }
    input:focus { outline: 1px solid var(--accent); border-color: var(--accent); }
    .search-results { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .chip {
      background: #1a1d27; border: 1px solid var(--border); border-radius: 6px;
      padding: 6px 10px; font-size: 12px; cursor: pointer; color: var(--text);
    }
    .chip:hover { border-color: var(--accent); }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #1d202b; }
    th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); font-weight: 600; }
    tr:last-child td { border-bottom: 0; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
    .badge {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; text-transform: uppercase;
    }
    .b-running { background: rgba(56, 189, 248, 0.14); color: var(--blue); }
    .b-queued  { background: rgba(245, 158, 11, 0.14); color: var(--amber); }
    .b-done    { background: rgba(34, 197, 94, 0.14); color: var(--green); }
    .b-error   { background: rgba(239, 68, 68, 0.15); color: var(--red); }
    .pulse {
      width: 7px; height: 7px; border-radius: 50%; background: var(--blue);
      animation: pulse 1.2s infinite;
    }
    @keyframes pulse { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.35; transform: scale(0.8); } }
    .timer { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
    .err { color: #fca5a5; font-size: 12px; max-width: 340px; word-break: break-word; }
    .empty { color: var(--muted); font-size: 13px; padding: 12px 4px; }
    a.link { color: var(--blue); text-decoration: none; font-size: 12px; }
    a.link:hover { text-decoration: underline; }
    .toast {
      position: fixed; bottom: 18px; right: 18px; background: #1e2230; border: 1px solid var(--accent);
      color: var(--text); padding: 10px 14px; border-radius: 8px; font-size: 13px; display: none;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1><span class="dot"></span> Stremio Sub Translator</h1>
        <div class="meta" id="metaLine">model: ${config.opencodeProvider}/${config.opencodeModel} · target: ${config.targetLang} (${config.stremioLangCode})</div>
      </div>
      <div class="manifest-bar">
        <code id="manifestUrl">${manifestUrl}</code>
        <button class="ghost" onclick="copyManifest()">Copiar URL</button>
      </div>
    </header>

    <section class="stats">
      <div class="stat"><div class="label">Traduzindo Agora</div><div class="val" id="sRunning">0</div></div>
      <div class="stat"><div class="label">Na Fila</div><div class="val" id="sQueued">0</div></div>
      <div class="stat"><div class="label">Salvos no SQLite</div><div class="val" id="sCached">0</div></div>
      <div class="stat"><div class="label">Tempo Médio / Ep</div><div class="val" id="sAvg">—</div></div>
    </section>

    <section class="card">
      <h2>Disparar Temporada / Episódio Manualmente</h2>
      <div class="row">
        <input id="qTitle" placeholder="Buscar anime ou série (ex: Moral Orel, Zyuranger)..." style="flex:1; min-width:220px;" onkeydown="if(event.key==='Enter') searchShow()" />
        <button class="ghost" onclick="searchShow()">Buscar</button>
        <input id="imdbInput" placeholder="IMDb ID (ex: tt2321542)" style="width:155px;" />
        <input id="seasonInput" type="number" min="1" value="1" style="width:72px;" title="Temporada" />
        <button onclick="triggerSeason()">Traduzir Temporada</button>
      </div>
      <div class="search-results" id="searchResults"></div>
    </section>

    <section class="card">
      <h2>
        <span>Fila & Traduções em Tempo Real</span>
        <span class="meta" id="lastUpdate">atualizando...</span>
      </h2>
      <div id="jobsWrap" class="empty">Carregando...</div>
    </section>

    <section class="card">
      <h2><span>Legendas Salvas no SQLite</span></h2>
      <div id="subsWrap" class="empty">Carregando...</div>
    </section>
  </div>

  <div class="toast" id="toast"></div>

  <script>
    let latestState = null;
    let clockOffsetMs = 0;

    function fmtDuration(ms) {
      if (ms == null || isNaN(ms) || ms < 0) return '—';
      const totalSec = ms / 1000;
      if (totalSec < 60) return totalSec.toFixed(1) + 's';
      const m = Math.floor(totalSec / 60);
      const s = Math.floor(totalSec % 60);
      return m + 'm ' + String(s).padStart(2, '0') + 's';
    }

    function esc(s) {
      return String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }

    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.style.display = 'block';
      clearTimeout(window._tTimer);
      window._tTimer = setTimeout(() => el.style.display = 'none', 3000);
    }

    function copyManifest() {
      navigator.clipboard?.writeText(document.getElementById('manifestUrl').textContent);
      showToast('URL do manifest copiada!');
    }

    async function searchShow() {
      const q = document.getElementById('qTitle').value.trim();
      if (!q) return;
      const box = document.getElementById('searchResults');
      box.innerHTML = '<span class="meta">Buscando no Cinemeta...</span>';
      try {
        const res = await fetch('/api/search?q=' + encodeURIComponent(q));
        const data = await res.json();
        const items = data.matches || [];
        if (!items.length) {
          box.innerHTML = '<span class="meta">Nenhum resultado encontrado.</span>';
          return;
        }
        window._searchMatches = items;
        box.innerHTML = items.map((m, idx) =>
          '<button class="chip" onclick="selectShow(' + idx + ')">' +
          esc(m.name) + ' <span class="meta">(' + esc(m.type) + (m.year ? ' · ' + esc(m.year) : '') + ' · ' + esc(m.id) + ')</span></button>'
        ).join('');
      } catch (e) {
        box.innerHTML = '<span class="err">Erro na busca: ' + esc(e.message) + '</span>';
      }
    }

    function selectShow(idx) {
      const m = (window._searchMatches || [])[idx];
      if (!m) return;
      document.getElementById('imdbInput').value = m.id;
      showToast('Selecionado: ' + m.name + ' (' + m.id + ')');
    }

    async function triggerSeason() {
      const imdbId = document.getElementById('imdbInput').value.trim();
      const season = Number(document.getElementById('seasonInput').value || 1);
      if (!imdbId) { showToast('Informe um IMDb ID ou busque um título.'); return; }
      const res = await fetch('/api/translate/season', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imdbId, season, mediaType: 'series' }),
      });
      const data = await res.json();
      if (data.error) {
        showToast('Erro: ' + data.error);
      } else {
        showToast('Enfileirados ' + (data.enqueued?.length ?? 0) + ' episódios de ' + imdbId + ' S' + String(season).padStart(2, '0'));
        refresh();
      }
    }

    async function deleteSub(videoId) {
      await fetch('/api/subtitles/' + encodeURIComponent(videoId), { method: 'DELETE' });
      showToast('Removido do cache: ' + videoId);
      refresh();
    }

    function render() {
      if (!latestState) return;
      const now = Date.now() + clockOffsetMs;
      const jobs = latestState.jobs || [];
      const subs = latestState.subtitles || [];

      const running = jobs.filter(j => j.status === 'running');
      const queued = jobs.filter(j => j.status === 'queued');
      const timed = subs.filter(s => s.duration_ms != null && s.duration_ms > 0);
      const avgMs = timed.length ? timed.reduce((a, b) => a + b.duration_ms, 0) / timed.length : null;

      document.getElementById('sRunning').textContent = String(running.length);
      document.getElementById('sQueued').textContent = String(queued.length);
      document.getElementById('sCached').textContent = String(subs.length);
      document.getElementById('sAvg').textContent = fmtDuration(avgMs);

      const jobsWrap = document.getElementById('jobsWrap');
      if (!jobs.length) {
        jobsWrap.innerHTML = '<div class="empty">Nenhum job registrado ainda. Abra um episódio no Stremio ou dispare uma temporada acima.</div>';
      } else {
        jobsWrap.innerHTML = '<table><thead><tr><th>Episódio</th><th>Título</th><th>Status</th><th>Duração</th><th>Detalhe</th></tr></thead><tbody>' +
          jobs.map(j => {
            const elapsed = j.status === 'running' && j.started_at ? Math.max(0, now - j.started_at) : j.duration_ms;
            const badge = j.status === 'running'
              ? '<span class="badge b-running"><span class="pulse"></span>Traduzindo</span>'
              : j.status === 'queued'
                ? '<span class="badge b-queued">Na fila</span>'
                : j.status === 'done'
                  ? '<span class="badge b-done">Pronto</span>'
                  : '<span class="badge b-error">Erro</span>';
            return '<tr>' +
              '<td class="mono">' + esc(j.video_id) + '</td>' +
              '<td>' + esc(j.show_title || '—') + '</td>' +
              '<td>' + badge + '</td>' +
              '<td class="timer">' + fmtDuration(elapsed) + '</td>' +
              '<td class="err">' + esc(j.error || '') + '</td>' +
            '</tr>';
          }).join('') + '</tbody></table>';
      }

      const subsWrap = document.getElementById('subsWrap');
      if (!subs.length) {
        subsWrap.innerHTML = '<div class="empty">Nenhuma legenda salva ainda.</div>';
      } else {
        subsWrap.innerHTML = '<table><thead><tr><th>ID</th><th>Título</th><th>Ep</th><th>Fonte</th><th>Falas</th><th>Sync</th><th>Tempo</th><th>Ações</th></tr></thead><tbody>' +
          subs.map(s => {
            const epLabel = s.season != null && s.episode != null
              ? 'S' + String(s.season).padStart(2, '0') + 'E' + String(s.episode).padStart(2, '0')
              : 'Filme';
            return '<tr>' +
              '<td class="mono">' + esc(s.video_id) + '</td>' +
              '<td>' + esc(s.show_title || s.imdb_id) + '</td>' +
              '<td class="mono">' + epLabel + '</td>' +
              '<td class="mono">' + esc(s.source_lang) + ' (' + esc(s.source_kind) + ')</td>' +
              '<td class="mono">' + esc(s.cue_count) + '</td>' +
              '<td class="mono">' + (s.sync_offset >= 0 ? '+' : '') + Number(s.sync_offset).toFixed(2) + 's</td>' +
              '<td class="timer">' + fmtDuration(s.duration_ms) + '</td>' +
              '<td class="row">' +
                '<a class="link" href="/srt/' + encodeURIComponent(s.video_id) + '.srt" target="_blank">baixar .srt</a>' +
                '<button class="danger" onclick="deleteSub(\\'' + esc(s.video_id) + '\\')">apagar</button>' +
              '</td>' +
            '</tr>';
          }).join('') + '</tbody></table>';
      }
    }

    async function refresh() {
      try {
        const res = await fetch('/api/status');
        const data = await res.json();
        latestState = data;
        if (data.serverNow) {
          clockOffsetMs = data.serverNow - Date.now();
        }
        document.getElementById('lastUpdate').textContent = 'atualizado ' + new Date().toLocaleTimeString();
        render();
      } catch (e) {
        document.getElementById('lastUpdate').textContent = 'offline';
      }
    }

    refresh();
    setInterval(refresh, 2000);
    setInterval(render, 1000);
  </script>
</body>
</html>`;
}
