import type { AppConfig } from "./config";

export function renderDashboard(config: AppConfig): string {
  const manifestUrl = `${config.publicBaseUrl}/manifest.json`;
  const stremioInstallUrl = manifestUrl.replace(/^https?:\/\//, "stremio://");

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
      --rail: #0D1017;
      --canvas: #12161F;
      --panel: #171C28;
      --panel-hi: #1F2636;
      --line: #232A3B;
      --line-hi: #323B52;
      --ink: #EFF2F7;
      --muted: #8C96AC;
      --subtle: #5D667C;

      /* Strict semantic data-encoding colors */
      --tok-in: #60A5FA;
      --tok-out: #34D399;
      --tok-think: #F2C94C;
      --gold: #F2C94C;
      --gold-soft: rgba(242, 201, 76, 0.14);
      --ok: #34D399;
      --ok-soft: rgba(52, 211, 153, 0.14);
      --err: #FB7185;
      --err-soft: rgba(251, 113, 133, 0.15);
    }

    * { box-sizing: border-box; }

    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: var(--canvas);
      color: var(--ink);
      font-family: "Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, sans-serif;
      font-size: 14px;
      line-height: 1.48;
      -webkit-font-smoothing: antialiased;
    }

    /* Full-viewport studio shell */
    .shell {
      display: grid;
      grid-template-columns: 232px minmax(0, 1fr);
      min-height: 100vh;
    }

    /* Sidebar */
    .sidebar {
      position: sticky;
      top: 0;
      height: 100vh;
      background: var(--rail);
      border-right: 1px solid var(--line);
      display: flex;
      flex-direction: column;
      padding: 18px 12px 14px;
      gap: 18px;
    }

    .brand { padding: 4px 10px; }
    .brand-name {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.025em;
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .brand-mark {
      width: 9px;
      height: 9px;
      border-radius: 2.5px;
      background: var(--gold);
      flex-shrink: 0;
    }
    .brand-sub {
      font-size: 12px;
      color: var(--muted);
      margin-top: 2px;
      padding-left: 18px;
    }

    .nav { display: flex; flex-direction: column; gap: 2px; }
    .nav-btn {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      width: 100%;
      background: transparent;
      border: 0;
      border-radius: 8px;
      padding: 9px 10px;
      color: var(--muted);
      font-family: inherit;
      font-size: 13.5px;
      font-weight: 500;
      cursor: pointer;
      text-align: left;
    }
    .nav-btn:hover { background: rgba(255, 255, 255, 0.04); color: var(--ink); }
    .nav-btn.active { background: var(--panel); color: var(--ink); font-weight: 600; }

    .nav-left { display: flex; align-items: center; gap: 9px; }
    .nav-icon { width: 16px; height: 16px; opacity: 0.72; flex-shrink: 0; }
    .nav-btn.active .nav-icon { opacity: 1; color: var(--gold); }
    .nav-badges { display: flex; align-items: center; gap: 4px; }

    .pill-num {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      font-weight: 600;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--panel-hi);
      color: var(--muted);
      font-variant-numeric: tabular-nums;
    }
    .pill-num.live { background: var(--gold-soft); color: var(--gold); }
    .pill-num.err  { background: var(--err-soft); color: var(--err); }

    .spacer { flex: 1; }

    .mini-box {
      border-top: 1px solid var(--line);
      padding: 12px 8px 2px;
    }
    .mini-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      margin-bottom: 5px;
    }
    .mini-state { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; color: var(--muted); }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--ok); }
    .dot.live { background: var(--gold); animation: pulse 1.5s infinite; }
    @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.35; } }
    .mini-title { font-size: 12.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .mini-sub { font-size: 11.5px; color: var(--muted); margin-top: 2px; }

    .addon-foot {
      border-top: 1px solid var(--line);
      padding: 12px 4px 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .foot-btn {
      width: 100%;
      background: var(--panel);
      border: 1px solid var(--line-hi);
      border-radius: 8px;
      padding: 7px 10px;
      color: var(--ink);
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .foot-btn:hover { border-color: var(--gold); }
    .foot-btn.accent { color: var(--gold); border-color: rgba(242, 201, 76, 0.38); }
    .foot-url {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 10.5px;
      color: var(--subtle);
      padding: 0 4px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* Main Workspace */
    .workspace {
      display: flex;
      flex-direction: column;
      min-width: 0;
      height: 100vh;
    }

    /* Top Quick-Add Bar */
    .quickbar-wrap {
      flex-shrink: 0;
      background: var(--canvas);
      border-bottom: 1px solid var(--line);
      padding: 12px 24px;
    }

    .quickbar {
      display: flex;
      align-items: center;
      gap: 10px;
      background: var(--panel);
      border: 1px solid var(--line-hi);
      border-radius: 9px;
      padding: 4px 5px 4px 14px;
    }
    .quickbar:focus-within { border-color: var(--gold); }
    .quickbar input {
      flex: 1;
      min-width: 0;
      background: transparent;
      border: 0;
      color: var(--ink);
      font-family: inherit;
      font-size: 14px;
      padding: 7px 0;
    }
    .quickbar input:focus { outline: none; }
    .quickbar input::placeholder { color: var(--subtle); }

    .kbd {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 10.5px;
      color: var(--subtle);
      border: 1px solid var(--line-hi);
      border-radius: 4px;
      padding: 2px 6px;
      white-space: nowrap;
    }

    .preview-drawer {
      margin-top: 10px;
      background: var(--panel);
      border: 1px solid var(--line-hi);
      border-radius: 10px;
      padding: 12px 14px;
      display: none;
    }
    .preview-drawer.open { display: block; }

    .preview-resolved { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; }
    .preview-poster {
      width: 42px;
      height: 62px;
      border-radius: 6px;
      object-fit: cover;
      background: var(--rail);
      border: 1px solid var(--line);
      flex-shrink: 0;
    }
    .preview-info { flex: 1; min-width: 200px; }
    .preview-name { font-weight: 700; font-size: 15px; }
    .preview-meta { font-size: 12.5px; color: var(--muted); margin-top: 2px; }

    .scope-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .scope-chip {
      background: var(--canvas);
      border: 1px solid var(--line-hi);
      border-radius: 6px;
      padding: 4px 10px;
      color: var(--muted);
      font-family: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
    }
    .scope-chip:hover { color: var(--ink); border-color: var(--muted); }
    .scope-chip.selected { background: var(--gold-soft); border-color: var(--gold); color: var(--gold); font-weight: 600; }

    .search-picks { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; }
    .pick-btn {
      display: flex;
      align-items: center;
      gap: 10px;
      background: var(--canvas);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 7px 10px;
      color: var(--ink);
      font-family: inherit;
      font-size: 13px;
      text-align: left;
      cursor: pointer;
    }
    .pick-btn:hover { border-color: var(--gold); }
    .pick-thumb { width: 28px; height: 40px; border-radius: 4px; object-fit: cover; background: var(--rail); flex-shrink: 0; }
    .pick-sub { font-size: 11.5px; color: var(--muted); }

    /* Buttons */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      border: 1px solid transparent;
      border-radius: 7px;
      padding: 7px 13px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    .btn:focus-visible, input:focus-visible, select:focus-visible {
      outline: 2px solid var(--gold);
      outline-offset: 2px;
    }
    .btn-primary { background: var(--gold); color: #11141C; }
    .btn-primary:hover { background: #F7D469; }
    .btn-primary:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-ghost { background: transparent; border-color: var(--line-hi); color: var(--muted); padding: 6px 10px; font-size: 12.5px; }
    .btn-ghost:hover { color: var(--ink); border-color: var(--muted); }
    .btn-danger { background: transparent; border-color: rgba(251, 113, 133, 0.32); color: var(--err); padding: 5px 9px; font-size: 12px; }
    .btn-danger:hover { background: var(--err-soft); border-color: var(--err); }
    .btn-xs { background: var(--panel); border-color: var(--line-hi); color: var(--muted); padding: 4px 8px; font-size: 12px; font-weight: 500; }
    .btn-xs:hover { color: var(--ink); border-color: var(--muted); }

    /* Views container */
    .views-area {
      flex: 1;
      min-height: 0;
      overflow: hidden;
      display: flex;
    }

    .view {
      display: none;
      width: 100%;
      height: 100%;
    }
    .view.active { display: flex; }

    /* -------- QUEUE VIEW: MASTER-DETAIL SPLIT -------- */
    .queue-split {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 440px;
      width: 100%;
      height: 100%;
    }
    .queue-split.no-inspector {
      grid-template-columns: minmax(0, 1fr);
    }

    .queue-main {
      display: flex;
      flex-direction: column;
      min-width: 0;
      height: 100%;
      overflow-y: auto;
      padding: 20px 24px 48px;
    }

    /* Telemetry Strip (visual token ratio + slot utilization) */
    .telemetry {
      display: grid;
      grid-template-columns: auto 1fr auto;
      align-items: center;
      gap: 20px;
      padding: 12px 16px;
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 10px;
      margin-bottom: 16px;
    }

    .tel-slots {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .slot-bars { display: flex; gap: 4px; }
    .slot-pip {
      width: 7px;
      height: 18px;
      border-radius: 3px;
      background: var(--panel-hi);
    }
    .slot-pip.busy { background: var(--gold); }
    .tel-label { font-size: 12.5px; color: var(--muted); }
    .tel-label strong { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }

    .tel-ratio { min-width: 180px; }
    .tel-ratio-top {
      display: flex;
      justify-content: space-between;
      font-size: 11.5px;
      color: var(--muted);
      margin-bottom: 5px;
    }

    /* Proportional Stacked Token Bar */
    .tok-bar {
      display: flex;
      height: 6px;
      border-radius: 999px;
      overflow: hidden;
      background: var(--panel-hi);
      gap: 1px;
    }
    .tok-bar.lg { height: 9px; }
    .tb-in    { background: var(--tok-in); }
    .tb-out   { background: var(--tok-out); }
    .tb-think { background: var(--tok-think); }

    .tok-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 11.5px;
      color: var(--muted);
    }
    .lg-item { display: inline-flex; align-items: center; gap: 5px; font-variant-numeric: tabular-nums; }
    .lg-dot { width: 7px; height: 7px; border-radius: 2px; flex-shrink: 0; }

    .view-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
    }

    .seg {
      display: inline-flex;
      background: var(--rail);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 3px;
      gap: 2px;
    }
    .seg-btn {
      background: transparent;
      border: 0;
      border-radius: 6px;
      padding: 5px 11px;
      color: var(--muted);
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 500;
      cursor: pointer;
    }
    .seg-btn:hover { color: var(--ink); }
    .seg-btn.active { background: var(--panel-hi); color: var(--ink); font-weight: 600; }

    .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }

    /* Crisp Aligned Data Table for Queue */
    .q-table-head, .q-row {
      display: grid;
      grid-template-columns: 72px minmax(0, 1.5fr) 136px 94px 66px 82px;
      align-items: center;
      gap: 12px;
      padding: 0 12px;
    }

    .q-table-head {
      height: 32px;
      font-size: 11.5px;
      font-weight: 600;
      color: var(--subtle);
      border-bottom: 1px solid var(--line);
    }
    .q-table-head .num { text-align: right; }

    .q-row {
      position: relative;
      min-height: 54px;
      padding-top: 9px;
      padding-bottom: 9px;
      border-bottom: 1px solid var(--line);
      cursor: pointer;
      border-radius: 0;
    }
    .q-row:hover { background: rgba(255, 255, 255, 0.025); }
    .q-row.selected { background: var(--panel); box-shadow: inset 2px 0 0 var(--gold); }

    .q-row.running::after {
      content: "";
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 1.5px;
      background: linear-gradient(90deg, transparent, var(--gold), transparent);
      animation: sweep 2.1s ease-in-out infinite;
    }
    @keyframes sweep { 0% { transform: translateX(-100%); } 100% { transform: translateX(100%); } }

    .ep-tag {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--muted);
    }
    .ep-tag.gold { color: var(--gold); }

    .q-info { min-width: 0; }
    .q-title {
      font-weight: 600;
      font-size: 13.5px;
      color: var(--ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .q-step {
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-top: 1px;
    }
    .q-step.err { color: var(--err); }

    .q-tok-cell { display: flex; flex-direction: column; gap: 4px; }
    .q-tok-num {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
      display: flex;
      justify-content: space-between;
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 600;
    }
    .s-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
    .st-running   { color: var(--gold); }
    .st-running .s-dot { background: var(--gold); animation: pulse 1.4s infinite; }
    .st-queued    { color: var(--muted); }
    .st-queued .s-dot { background: var(--subtle); }
    .st-done      { color: var(--ok); }
    .st-done .s-dot { background: var(--ok); }
    .st-error     { color: var(--err); }
    .st-error .s-dot { background: var(--err); }
    .st-cancelled { color: var(--subtle); }
    .st-cancelled .s-dot { background: var(--subtle); }

    .mono-num {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 12.5px;
      font-variant-numeric: tabular-nums;
      color: var(--muted);
      text-align: right;
    }
    .mono-num.live { color: var(--gold); font-weight: 600; }

    .q-act { display: flex; justify-content: flex-end; }

    /* -------- RIGHT INSPECTOR PANE -------- */
    .inspector {
      border-left: 1px solid var(--line);
      background: var(--rail);
      height: 100%;
      overflow-y: auto;
      padding: 20px 20px 48px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    .queue-split.no-inspector .inspector { display: none; }

    .insp-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 14px;
      border-bottom: 1px solid var(--line);
    }
    .insp-title { margin: 0; font-size: 16px; font-weight: 700; letter-spacing: -0.02em; }
    .insp-sub {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 12px;
      color: var(--muted);
      margin-top: 3px;
    }

    .insp-section-title {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--muted);
      margin: 0 0 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .tok-card {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 13px 14px;
    }

    .tok-numbers {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin-top: 11px;
    }
    .tn-box { display: flex; flex-direction: column; gap: 2px; }
    .tn-lbl { font-size: 11.5px; color: var(--muted); display: flex; align-items: center; gap: 5px; }
    .tn-val {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 15px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }
    .tn-pct { font-size: 11px; color: var(--subtle); font-family: "JetBrains Mono", ui-monospace, monospace; }

    /* Per-Request Batch Cards inside Inspector */
    .req-list { display: flex; flex-direction: column; gap: 8px; }
    .req-card {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 9px;
      padding: 10px 12px;
    }
    .req-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
    }
    .req-label { font-weight: 600; font-size: 13px; color: var(--ink); }
    .req-meta {
      display: flex;
      align-items: center;
      gap: 10px;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11.5px;
      color: var(--muted);
    }
    .req-meta .warn { color: var(--err); font-weight: 600; }

    .req-stats-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 6px;
      margin-top: 8px;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
    }
    .rs-item { display: flex; flex-direction: column; }
    .rs-k { color: var(--subtle); font-size: 10px; }
    .rs-v { color: var(--ink); font-weight: 500; }
    .rs-v.gold { color: var(--gold); font-weight: 600; }

    .reason-toggle {
      margin-top: 8px;
      width: 100%;
      background: var(--canvas);
      border: 1px solid var(--line-hi);
      border-radius: 6px;
      padding: 5px 9px;
      color: var(--muted);
      font-family: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      text-align: left;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .reason-toggle:hover, .reason-toggle.open { color: var(--gold); border-color: var(--gold); }

    .reason-body {
      margin-top: 8px;
      padding: 10px 12px;
      background: var(--canvas);
      border-left: 2px solid var(--gold);
      border-radius: 6px;
      color: #CBD2DF;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11.5px;
      line-height: 1.6;
      white-space: pre-wrap;
      word-break: break-word;
      max-height: 240px;
      overflow-y: auto;
    }

    /* Reverse-chronological Event Feed inside Inspector */
    .feed {
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11.5px;
      line-height: 1.5;
    }
    .feed-item {
      display: grid;
      grid-template-columns: 60px minmax(0, 1fr);
      gap: 8px;
      padding: 5px 8px;
      border-radius: 6px;
      background: var(--panel);
    }
    .feed-ts { color: var(--subtle); }
    .feed-msg { color: var(--ink); word-break: break-word; }
    .feed-msg.err { color: var(--err); }

    /* -------- LIBRARY VIEW -------- */
    .scroll-pane {
      width: 100%;
      height: 100%;
      overflow-y: auto;
      padding: 22px 26px 56px;
    }

    .lib-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 18px;
    }
    .page-title { margin: 0; font-size: 19px; font-weight: 700; letter-spacing: -0.025em; }
    .page-sub { font-size: 13px; color: var(--muted); margin-top: 2px; }

    .lib-filter {
      width: 260px;
      background: var(--panel);
      border: 1px solid var(--line-hi);
      border-radius: 8px;
      padding: 7px 11px;
      color: var(--ink);
      font-family: inherit;
      font-size: 13.5px;
    }

    .show-dossier {
      display: grid;
      grid-template-columns: 92px minmax(0, 1fr);
      gap: 20px;
      padding: 22px 0;
      border-top: 1px solid var(--line);
      align-items: start;
    }

    .dossier-poster {
      width: 92px;
      height: 136px;
      border-radius: 8px;
      object-fit: cover;
      background: var(--panel);
      border: 1px solid var(--line);
    }

    .dossier-top {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
    }
    .dossier-title { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.02em; }

    .dossier-kpis {
      display: flex;
      flex-wrap: wrap;
      gap: 18px;
      margin-top: 5px;
      font-size: 12.5px;
      color: var(--muted);
    }
    .dossier-kpis strong { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }

    .season-label {
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
      margin: 14px 0 6px;
    }

    .ep-table-head, .ep-row {
      display: grid;
      grid-template-columns: 64px 116px 76px 130px 68px 156px;
      align-items: center;
      gap: 12px;
      padding: 0 10px;
    }

    .ep-table-head {
      height: 26px;
      font-size: 11px;
      font-weight: 600;
      color: var(--subtle);
      border-bottom: 1px solid var(--line);
    }
    .ep-table-head .num { text-align: right; }

    .ep-row {
      min-height: 40px;
      padding-top: 6px;
      padding-bottom: 6px;
      border-bottom: 1px solid rgba(35, 42, 59, 0.55);
      border-radius: 6px;
    }
    .ep-row:hover { background: var(--panel); }

    .src-tag {
      display: inline-flex;
      align-items: center;
      font-size: 11.5px;
      color: var(--muted);
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 5px;
      padding: 2px 7px;
      width: fit-content;
    }

    .ep-actions { display: flex; align-items: center; justify-content: flex-end; gap: 6px; }
    .ep-watch {
      color: var(--gold);
      text-decoration: none;
      font-size: 12.5px;
      font-weight: 600;
      padding: 4px 8px;
      border-radius: 6px;
    }
    .ep-watch:hover { background: var(--gold-soft); }
    .ep-srt {
      color: var(--muted);
      text-decoration: none;
      font-size: 12px;
      padding: 4px 6px;
      border-radius: 6px;
    }
    .ep-srt:hover { color: var(--ink); background: var(--panel-hi); }

    /* -------- SETTINGS VIEW -------- */
    .settings-grid {
      max-width: 680px;
      display: flex;
      flex-direction: column;
      gap: 18px;
      border-top: 1px solid var(--line);
      padding-top: 20px;
    }
    .setting-row {
      display: grid;
      grid-template-columns: 220px minmax(0, 1fr);
      gap: 16px;
      align-items: start;
      padding-bottom: 18px;
      border-bottom: 1px solid var(--line);
    }
    .setting-label { font-weight: 600; font-size: 14px; }
    .setting-help { font-size: 12.5px; color: var(--muted); margin-top: 3px; }
    .field {
      width: 100%;
      background: var(--panel);
      border: 1px solid var(--line-hi);
      border-radius: 8px;
      padding: 8px 11px;
      color: var(--ink);
      font-family: inherit;
      font-size: 13.5px;
    }
    .chip-group { display: flex; flex-wrap: wrap; gap: 6px; }
    .num-chip {
      min-width: 40px;
      height: 35px;
      padding: 0 10px;
      border-radius: 7px;
      background: var(--panel);
      border: 1px solid var(--line-hi);
      color: var(--muted);
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .num-chip:hover { color: var(--ink); border-color: var(--muted); }
    .num-chip.active { background: var(--gold-soft); border-color: var(--gold); color: var(--gold); }

    .toggle-row { display: flex; align-items: center; gap: 10px; cursor: pointer; font-size: 13.5px; }
    .toggle-row input { width: 16px; height: 16px; accent-color: var(--gold); cursor: pointer; }

    .empty {
      padding: 32px 6px;
      color: var(--muted);
      font-size: 14px;
      max-width: 54ch;
    }

    .toast {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 60;
      background: var(--panel-hi);
      border: 1px solid var(--gold);
      color: var(--ink);
      padding: 10px 16px;
      border-radius: 9px;
      font-size: 13px;
      font-weight: 500;
      opacity: 0;
      pointer-events: none;
      transform: translateY(6px);
      transition: opacity 150ms ease, transform 150ms ease;
    }
    .toast.show { opacity: 1; transform: translateY(0); }

    @media (max-width: 1120px) {
      .queue-split { grid-template-columns: minmax(0, 1fr) 360px; }
      .q-table-head, .q-row { grid-template-columns: 66px minmax(0, 1fr) 90px 64px 76px; }
      .q-table-head .col-tok, .q-row .q-tok-cell { display: none; }
    }

    @media (max-width: 860px) {
      .shell { grid-template-columns: 1fr; }
      .workspace { height: auto; min-height: 100vh; }
      .sidebar { position: static; height: auto; border-right: 0; border-bottom: 1px solid var(--line); padding: 12px 16px; gap: 10px; }
      .nav { flex-direction: row; overflow-x: auto; }
      .nav-btn { width: auto; }
      .spacer, .mini-box, .addon-foot { display: none; }
      .queue-split { grid-template-columns: 1fr; height: auto; }
      .inspector { border-left: 0; border-top: 1px solid var(--line); height: auto; }
      .telemetry { grid-template-columns: 1fr; gap: 12px; }
      .ep-table-head { display: none; }
      .ep-row { grid-template-columns: 62px minmax(0, 1fr) auto; }
      .ep-row .col-hide-sm { display: none; }
      .setting-row { grid-template-columns: 1fr; gap: 8px; }
    }

    @media (prefers-reduced-motion: reduce) {
      .dot.live, .st-running .s-dot, .q-row.running::after { animation: none; }
      .toast { transition: none; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">
        <h1 class="brand-name"><span class="brand-mark"></span>Cabine de Legendas</h1>
        <div class="brand-sub" id="sideLang">Stremio (${config.targetLang})</div>
      </div>

      <nav class="nav" aria-label="Navegação">
        <button class="nav-btn active" data-tab="queue" onclick="switchTab('queue')">
          <span class="nav-left">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="15" r="3"/></svg>
            Fila
          </span>
          <span class="nav-badges">
            <span class="pill-num" id="navQueueCount">0</span>
            <span class="pill-num err" id="navErrCount" style="display:none;">0</span>
          </span>
        </button>

        <button class="nav-btn" data-tab="library" onclick="switchTab('library')">
          <span class="nav-left">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 15h4M15 15h2M7 11h10"/></svg>
            Biblioteca
          </span>
          <span class="nav-badges">
            <span class="pill-num" id="navLibCount">0</span>
          </span>
        </button>

        <button class="nav-btn" data-tab="settings" onclick="switchTab('settings')">
          <span class="nav-left">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            Configurações
          </span>
        </button>
      </nav>

      <div class="spacer"></div>

      <div class="mini-box">
        <div class="mini-head">
          <span class="mini-state"><span class="dot" id="miniDot"></span><span id="miniStateText">Pronto</span></span>
          <span class="mono-num" id="miniTimer"></span>
        </div>
        <div class="mini-title" id="miniTitle">Aguardando link</div>
        <div class="mini-sub" id="miniSub">0 salvas</div>
      </div>

      <div class="addon-foot">
        <a class="foot-btn accent" href="${stremioInstallUrl}">
          <span>Instalar no Stremio</span>
          <span class="kbd">1 clique</span>
        </a>
        <button class="foot-btn" onclick="copyManifest()">
          <span>Copiar link do addon</span>
          <span class="kbd">copiar</span>
        </button>
        <div class="foot-url" id="manifestUrl">${manifestUrl}</div>
      </div>
    </aside>

    <div class="workspace">
      <div class="quickbar-wrap">
        <div class="quickbar">
          <input id="quickInput" placeholder="Cole o link do Stremio (Ctrl+V em qualquer lugar) ou digite o nome..." oninput="onQuickInput()" onkeydown="onQuickKey(event)" autocomplete="off" />
          <span class="kbd">Ctrl+V</span>
          <button class="btn btn-primary" id="quickGoBtn" onclick="triggerQuickTranslate()">Traduzir tudo</button>
        </div>
        <div class="preview-drawer" id="previewDrawer"></div>
      </div>

      <div class="views-area">
        <!-- VIEW: QUEUE (MASTER-DETAIL) -->
        <section class="view active" id="view-queue">
          <div class="queue-split no-inspector" id="queueSplit">
            <div class="queue-main">
              <div class="telemetry" id="telemetryStrip">
                <div class="tel-slots">
                  <div class="slot-bars" id="slotPips"></div>
                  <div class="tel-label"><strong id="telActive">0/4</strong> ativos</div>
                </div>
                <div class="tel-ratio">
                  <div class="tel-ratio-top">
                    <span>Proporção de tokens (sessão atual)</span>
                    <span class="mono-num" id="telTokTotal">0</span>
                  </div>
                  <div class="tok-bar" id="telTokBar"></div>
                </div>
                <div class="tok-legend" id="telLegend">
                  <span class="lg-item"><span class="lg-dot tb-in"></span>Input <strong id="lgIn">0</strong></span>
                  <span class="lg-item"><span class="lg-dot tb-out"></span>Output <strong id="lgOut">0</strong></span>
                  <span class="lg-item"><span class="lg-dot tb-think"></span>Think <strong id="lgThink">0</strong></span>
                </div>
              </div>

              <div class="view-bar">
                <div class="seg" role="tablist">
                  <button class="seg-btn active" data-filter="active" onclick="setQueueFilter('active')">Ativos</button>
                  <button class="seg-btn" data-filter="error" onclick="setQueueFilter('error')">Erros</button>
                  <button class="seg-btn" data-filter="done" onclick="setQueueFilter('done')">Prontos</button>
                  <button class="seg-btn" data-filter="all" onclick="setQueueFilter('all')">Todos</button>
                </div>
                <div class="toolbar">
                  <button class="btn btn-ghost" id="retryErrorsBtn" style="display:none;" onclick="retryAllErrors()">Reenfileirar erros</button>
                  <button class="btn btn-danger" id="cancelAllBtn" style="display:none;" onclick="cancelAllJobs()">Cancelar tudo</button>
                  <button class="btn btn-ghost" id="clearJobsBtn" style="display:none;" onclick="clearInactiveJobs()">Limpar histórico</button>
                </div>
              </div>

              <div id="queueListWrap"></div>
            </div>

            <aside class="inspector" id="inspectorPane" aria-label="Detalhes do episódio"></aside>
          </div>
        </section>

        <!-- VIEW: LIBRARY -->
        <section class="view" id="view-library">
          <div class="scroll-pane">
            <div class="lib-head">
              <div>
                <h2 class="page-title">Biblioteca traduzida</h2>
                <div class="page-sub" id="libSummary">Legendas salvas no SQLite e servidas no Stremio.</div>
              </div>
              <input class="lib-filter" id="libFilter" placeholder="Filtrar série ou episódio..." oninput="renderLibrary()" />
            </div>
            <div id="libraryWrap"></div>
          </div>
        </section>

        <!-- VIEW: SETTINGS -->
        <section class="view" id="view-settings">
          <div class="scroll-pane">
            <div class="lib-head">
              <div>
                <h2 class="page-title">Configurações</h2>
                <div class="page-sub">Salvas no SQLite e aplicadas na hora sem reiniciar.</div>
              </div>
            </div>

            <div class="settings-grid">
              <div class="setting-row">
                <div>
                  <div class="setting-label">Traduções simultâneas</div>
                  <div class="setting-help">Quantos episódios traduzir em paralelo na fila.</div>
                </div>
                <div class="chip-group" id="concurrencyPicker"></div>
              </div>

              <div class="setting-row">
                <div>
                  <div class="setting-label">Falas por lote (request)</div>
                  <div class="setting-help">Quantas falas enviar por chamada ao modelo (160 evita estourar o limite de saída).</div>
                </div>
                <div class="chip-group" id="batchSizePicker"></div>
              </div>

              <div class="setting-row">
                <div>
                  <div class="setting-label">Modelo do OpenCode</div>
                  <div class="setting-help">Modelo usado nas traduções em texto integral.</div>
                </div>
                <div style="display:flex; flex-direction:column; gap:8px;">
                  <select class="field" id="cfgModelSelect" onchange="onModelSelect()"></select>
                  <input class="field" id="cfgModelCustom" placeholder="provider/model" />
                </div>
              </div>

              <div class="setting-row">
                <div>
                  <div class="setting-label">Idioma das legendas</div>
                  <div class="setting-help">Idioma final gerado para o Stremio.</div>
                </div>
                <select class="field" id="cfgLang">
                  <option value="pt-BR">Português (Brasil)</option>
                  <option value="pt-PT">Português (Portugal)</option>
                  <option value="es">Espanhol</option>
                  <option value="en">Inglês</option>
                  <option value="fr">Francês</option>
                </select>
              </div>

              <div class="setting-row">
                <div>
                  <div class="setting-label">Comportamento</div>
                  <div class="setting-help">Regras de adaptação e disparo.</div>
                </div>
                <div style="display:flex; flex-direction:column; gap:10px;">
                  <label class="toggle-row">
                    <input type="checkbox" id="cfgHonorifics" />
                    Remover honoríficos japoneses (-san, -chan, -kun, -senpai)
                  </label>
                  <label class="toggle-row">
                    <input type="checkbox" id="cfgAutoOnPlay" />
                    Traduzir automaticamente ao dar play no Stremio (desligado = só o que você colar aqui)
                  </label>
                  <label class="toggle-row">
                    <input type="checkbox" id="cfgPrefetch" />
                    Quando automático estiver ligado, pré-traduzir o resto da temporada
                  </label>
                </div>
              </div>

              <div class="setting-row">
                <div>
                  <div class="setting-label">Servidor local do Stremio</div>
                  <div class="setting-help">Usado para extrair legendas embutidas via Torrentio quando o OpenSubtitles falha.</div>
                </div>
                <input class="field" id="cfgStremioUrl" placeholder="http://127.0.0.1:11470" />
              </div>

              <div style="display:flex; align-items:center; gap:12px;">
                <button class="btn btn-primary" onclick="saveSettings()">Salvar configurações</button>
                <span class="page-sub" id="settingsSavedHint"></span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>

  <div class="toast" id="toast" role="status"></div>

  <script>
    let latestState = null;
    let clockOffsetMs = 0;
    let activeTab = 'queue';
    let queueFilter = 'active';
    let selectedJobId = null;
    let openReasonKeys = new Set();
    let lastListSig = '';
    let lastInspSig = '';

    // Quick-add state
    let resolvedMeta = null;
    let selectedScope = 'all';
    let quickDebounce = null;
    let quickMatches = [];

    // Settings state
    let settingsLoaded = false;
    let selectedConcurrency = ${config.seasonConcurrency};
    let selectedBatchSize = ${config.maxCuesPerCall};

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

    function fmtTok(n) {
      n = Number(n || 0);
      if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
      if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
      return String(n);
    }

    function fmtTs(ts) {
      if (!ts) return '';
      return new Date(ts).toLocaleTimeString('pt-BR', { hour12: false });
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

    function posterUrl(imdbId) {
      return 'https://images.metahub.space/poster/small/' + encodeURIComponent(imdbId) + '/img';
    }

    function parseJsonArr(raw) {
      if (!raw) return [];
      if (Array.isArray(raw)) return raw;
      try { return JSON.parse(raw); } catch { return []; }
    }

    function buildTokenBarHtml(inp, out, think, large = false) {
      const total = inp + out + think;
      if (total <= 0) return '<div class="tok-bar' + (large ? ' lg' : '') + '"></div>';
      const pIn = (inp / total) * 100;
      const pOut = (out / total) * 100;
      const pThink = (think / total) * 100;
      return '<div class="tok-bar' + (large ? ' lg' : '') + '" title="Input ' + fmtTok(inp) + ' / Output ' + fmtTok(out) + ' / Think ' + fmtTok(think) + '">' +
        (pIn > 0 ? '<span class="tb-in" style="width:' + pIn.toFixed(1) + '%"></span>' : '') +
        (pOut > 0 ? '<span class="tb-out" style="width:' + pOut.toFixed(1) + '%"></span>' : '') +
        (pThink > 0 ? '<span class="tb-think" style="width:' + pThink.toFixed(1) + '%"></span>' : '') +
      '</div>';
    }

    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(window._toastTimer);
      window._toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
    }

    function copyManifest() {
      navigator.clipboard?.writeText(document.getElementById('manifestUrl').textContent);
      showToast('Link do addon copiado');
    }

    function switchTab(tab) {
      activeTab = tab;
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
      document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + tab));
      if (tab === 'settings' && !settingsLoaded) loadSettings();
      if (tab === 'library') renderLibrary();
      if (tab === 'queue') { renderQueueList(true); renderInspector(true); }
    }

    function setQueueFilter(f) {
      queueFilter = f;
      lastListSig = '';
      document.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.filter === f));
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

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const inp = document.getElementById('quickInput');
        inp.focus();
        inp.select();
      } else if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'SELECT') {
        e.preventDefault();
        document.getElementById('quickInput').focus();
      } else if (e.key === 'Escape') {
        closePreview();
      }
    });

    document.addEventListener('paste', (e) => {
      const active = document.activeElement;
      if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
      const text = (e.clipboardData?.getData('text') || '').trim();
      if (text && looksLikeLink(text)) {
        e.preventDefault();
        const inp = document.getElementById('quickInput');
        inp.value = text;
        inp.focus();
        resolveQuickLink(text);
      }
    });

    function closePreview() {
      document.getElementById('previewDrawer').classList.remove('open');
    }

    function updateQuickButton() {
      const btn = document.getElementById('quickGoBtn');
      if (!resolvedMeta) { btn.textContent = 'Traduzir tudo'; return; }
      if (resolvedMeta.type === 'movie') { btn.textContent = 'Traduzir filme'; return; }
      btn.textContent = selectedScope === 'all'
        ? 'Traduzir tudo (' + resolvedMeta.totalEpisodes + ' eps)'
        : 'Traduzir T' + selectedScope;
    }

    function onQuickInput() {
      clearTimeout(quickDebounce);
      const val = document.getElementById('quickInput').value.trim();
      if (!val) {
        resolvedMeta = null;
        selectedScope = 'all';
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
      if (e.key !== 'Enter') return;
      e.preventDefault();
      clearTimeout(quickDebounce);
      const val = document.getElementById('quickInput').value.trim();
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
      selectedScope = 'all';
      const drawer = document.getElementById('previewDrawer');
      const seasons = meta.seasons || [];
      let chipsHtml = '';
      if (meta.type !== 'movie' && seasons.length > 0) {
        chipsHtml = '<div class="scope-chips">' +
          '<button class="scope-chip selected" data-scope="all" onclick="pickScope(\\'all\\')">Todas (' + meta.totalEpisodes + ' eps)</button>' +
          seasons.map(s =>
            '<button class="scope-chip" data-scope="' + s.season + '" onclick="pickScope(' + s.season + ')">T' + s.season + ' (' + s.episodeCount + ')</button>'
          ).join('') +
        '</div>';
      }
      drawer.innerHTML =
        '<div class="preview-resolved">' +
          '<img class="preview-poster" src="' + posterUrl(meta.id) + '" alt="" onerror="this.style.visibility=\\'hidden\\'" />' +
          '<div class="preview-info">' +
            '<div class="preview-name">' + esc(meta.name) + '</div>' +
            '<div class="preview-meta">' +
              (meta.type === 'movie' ? 'Filme' : seasons.length + (seasons.length === 1 ? ' temporada' : ' temporadas') + ', ' + meta.totalEpisodes + ' episódios') +
              ' (idioma original: ' + esc(meta.originalLang) + ')' +
            '</div>' +
            chipsHtml +
          '</div>' +
          '<button class="btn btn-ghost" onclick="clearQuick()">Limpar</button>' +
        '</div>';
      drawer.classList.add('open');
      updateQuickButton();
    }

    function pickScope(sc) {
      selectedScope = sc;
      document.querySelectorAll('.scope-chip').forEach(el => {
        el.classList.toggle('selected', String(el.dataset.scope) === String(sc));
      });
      updateQuickButton();
    }

    function clearQuick() {
      document.getElementById('quickInput').value = '';
      resolvedMeta = null;
      selectedScope = 'all';
      closePreview();
      updateQuickButton();
    }

    async function resolveQuickLink(input) {
      const drawer = document.getElementById('previewDrawer');
      drawer.innerHTML = '<div class="preview-meta">Identificando link do Stremio...</div>';
      drawer.classList.add('open');
      try {
        const res = await fetch('/api/resolve?input=' + encodeURIComponent(input));
        const data = await res.json();
        if (data.resolved) renderResolvedPreview(data.resolved);
        else {
          resolvedMeta = null;
          drawer.innerHTML = '<div class="q-step err">Não consegui identificar esse link. Copie o link da página da série no Stremio.</div>';
          updateQuickButton();
        }
      } catch (e) {
        drawer.innerHTML = '<div class="q-step err">Erro ao ler link: ' + esc(e.message) + '</div>';
      }
    }

    async function searchQuickName(q) {
      const drawer = document.getElementById('previewDrawer');
      drawer.innerHTML = '<div class="preview-meta">Buscando títulos...</div>';
      drawer.classList.add('open');
      try {
        const res = await fetch('/api/search?q=' + encodeURIComponent(q));
        const data = await res.json();
        quickMatches = data.matches || [];
        resolvedMeta = null;
        updateQuickButton();
        if (!quickMatches.length) {
          drawer.innerHTML = '<div class="preview-meta">Nenhum título encontrado para "' + esc(q) + '".</div>';
          return;
        }
        drawer.innerHTML = '<div class="search-picks">' + quickMatches.slice(0, 6).map((m, idx) =>
          '<button class="pick-btn" onclick="selectQuickMatch(' + idx + ')">' +
            '<img class="pick-thumb" src="' + posterUrl(m.id) + '" alt="" onerror="this.style.visibility=\\'hidden\\'" />' +
            '<div style="min-width:0;">' +
              '<div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(m.name) + '</div>' +
              '<div class="pick-sub">' + esc(m.type === 'movie' ? 'Filme' : 'Série') + (m.year ? ' (' + esc(m.year) + ')' : '') + '</div>' +
            '</div>' +
          '</button>'
        ).join('') + '</div>';
      } catch (e) {
        drawer.innerHTML = '<div class="q-step err">Erro na busca: ' + esc(e.message) + '</div>';
      }
    }

    async function selectQuickMatch(idx) {
      const m = quickMatches[idx];
      if (!m) return;
      const drawer = document.getElementById('previewDrawer');
      drawer.innerHTML = '<div class="preview-meta">Carregando temporadas de ' + esc(m.name) + '...</div>';
      const res = await fetch('/api/meta/' + encodeURIComponent(m.type) + '/' + encodeURIComponent(m.id));
      renderResolvedPreview(await res.json());
    }

    async function triggerQuickTranslate() {
      const btn = document.getElementById('quickGoBtn');
      const val = document.getElementById('quickInput').value.trim();
      if (!resolvedMeta && !val) { document.getElementById('quickInput').focus(); return; }
      btn.disabled = true;
      try {
        const payload = resolvedMeta
          ? { imdbId: resolvedMeta.id, mediaType: resolvedMeta.type, season: resolvedMeta.type === 'movie' ? 'all' : selectedScope }
          : { query: val, season: 'all' };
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
          showToast(n > 0
            ? data.showTitle + ': ' + n + (n === 1 ? ' episódio na fila' : ' episódios na fila')
            : data.showTitle + ': tudo já traduzido');
          if (n > 0) selectedJobId = data.enqueued[0];
          clearQuick();
          switchTab('queue');
          setQueueFilter('active');
          refresh();
        }
      } finally {
        btn.disabled = false;
      }
    }

    /* -------- ACTIONS -------- */
    async function cancelJob(videoId, ev) {
      if (ev) ev.stopPropagation();
      await fetch('/api/jobs/' + encodeURIComponent(videoId) + '/cancel', { method: 'POST' });
      showToast('Cancelado: ' + videoId);
      refresh();
    }

    async function cancelAllJobs() {
      const res = await fetch('/api/jobs/cancel-all', { method: 'POST' });
      const data = await res.json();
      const total = (data.cancelledQueued || 0) + (data.cancelledRunning || 0);
      showToast(total > 0 ? total + ' traduções canceladas' : 'Nada em andamento');
      refresh();
    }

    async function retryJob(videoId, ev) {
      if (ev) ev.stopPropagation();
      await fetch('/api/jobs/' + encodeURIComponent(videoId) + '/retry', { method: 'POST' });
      selectedJobId = videoId;
      showToast('Reenfileirado: ' + videoId);
      refresh();
    }

    async function retryAllErrors() {
      const jobs = (latestState?.jobs || []).filter(j => j.status === 'error');
      for (const j of jobs) {
        await fetch('/api/jobs/' + encodeURIComponent(j.video_id) + '/retry', { method: 'POST' });
      }
      showToast(jobs.length + ' episódios reenfileirados');
      setQueueFilter('active');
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

    /* -------- LIVE TIMERS ONLY (NO DOM REBUILD) -------- */
    function updateLiveTimersOnly() {
      const now = Date.now() + clockOffsetMs;
      document.querySelectorAll('[data-live-start]').forEach(el => {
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
      const running = jobs.filter(j => j.status === 'running');
      const queued = jobs.filter(j => j.status === 'queued');
      const errored = jobs.filter(j => j.status === 'error');

      const activeTotal = running.length + queued.length;
      const qPill = document.getElementById('navQueueCount');
      qPill.textContent = String(activeTotal);
      qPill.className = 'pill-num' + (activeTotal > 0 ? ' live' : '');

      const errPill = document.getElementById('navErrCount');
      errPill.textContent = String(errored.length);
      errPill.style.display = errored.length > 0 ? 'inline-block' : 'none';

      document.getElementById('navLibCount').textContent = String(subs.length);
      if (latestState.config) {
        document.getElementById('sideLang').textContent = 'Stremio (' + latestState.config.targetLang + ')';
      }

      const timed = subs.filter(s => s.duration_ms != null && s.duration_ms > 0);
      const avgMs = timed.length ? timed.reduce((a, b) => a + b.duration_ms, 0) / timed.length : null;

      const dot = document.getElementById('miniDot');
      const st = document.getElementById('miniStateText');
      const tm = document.getElementById('miniTimer');
      const mt = document.getElementById('miniTitle');
      const ms = document.getElementById('miniSub');

      if (running.length > 0) {
        const cur = running[0];
        const elapsed = cur.started_at ? Math.max(0, now - cur.started_at) : 0;
        dot.className = 'dot live';
        st.textContent = running.length > 1 ? running.length + ' ativos' : 'Traduzindo';
        tm.textContent = fmtClock(elapsed);
        tm.className = 'mono-num live';
        tm.dataset.liveStart = String(cur.started_at || 0);
        mt.textContent = (cur.show_title || cur.video_id) + ' ' + parseEpCode(cur.video_id);
        ms.textContent = queued.length ? '+' + queued.length + ' na fila' : 'Média ' + fmtHuman(avgMs);
      } else {
        dot.className = 'dot';
        st.textContent = 'Pronto';
        tm.textContent = '';
        delete tm.dataset.liveStart;
        mt.textContent = subs.length + (subs.length === 1 ? ' legenda salva' : ' legendas salvas');
        ms.textContent = avgMs ? 'Média ' + fmtHuman(avgMs) + ' por episódio' : 'Cole um link para começar';
      }
    }

    function renderTelemetry() {
      const jobs = latestState?.jobs || [];
      const running = jobs.filter(j => j.status === 'running');
      const conc = latestState?.config?.seasonConcurrency || 4;
      const shownSlots = Math.min(conc, 12);

      document.getElementById('telActive').textContent = running.length + '/' + conc;
      document.getElementById('slotPips').innerHTML = Array.from({ length: shownSlots }, (_, i) =>
        '<span class="slot-pip' + (i < running.length ? ' busy' : '') + '"></span>'
      ).join('');

      let sumIn = 0, sumOut = 0, sumThink = 0;
      for (const j of jobs) {
        sumIn += Number(j.input_tokens || 0);
        sumOut += Number(j.output_tokens || 0);
        sumThink += Number(j.reasoning_tokens || 0);
      }
      const total = sumIn + sumOut + sumThink;
      document.getElementById('telTokTotal').textContent = total ? fmtTok(total) + ' tokens' : 'sem dados ainda';
      document.getElementById('telTokBar').outerHTML = buildTokenBarHtml(sumIn, sumOut, sumThink, false).replace('class="tok-bar"', 'class="tok-bar" id="telTokBar"');
      document.getElementById('lgIn').textContent = fmtTok(sumIn);
      document.getElementById('lgOut').textContent = fmtTok(sumOut);
      document.getElementById('lgThink').textContent = fmtTok(sumThink);
    }

    function renderQueueList(force = false) {
      if (!latestState) return;
      renderTelemetry();
      const now = Date.now() + clockOffsetMs;
      const jobs = latestState.jobs || [];

      // Auto-select first running job if nothing selected yet and jobs exist
      if (selectedJobId && !jobs.some(j => j.video_id === selectedJobId)) {
        selectedJobId = null;
      }
      if (!selectedJobId && jobs.length > 0 && window.innerWidth > 960) {
        const firstInteresting = jobs.find(j => j.status === 'running') || jobs[0];
        selectedJobId = firstInteresting.video_id;
      }

      const splitEl = document.getElementById('queueSplit');
      splitEl.classList.toggle('no-inspector', !selectedJobId);

      const running = jobs.filter(j => j.status === 'running');
      const queued = jobs.filter(j => j.status === 'queued');
      const errored = jobs.filter(j => j.status === 'error');
      const inactive = jobs.filter(j => j.status !== 'running' && j.status !== 'queued');

      document.getElementById('cancelAllBtn').style.display = (running.length + queued.length) > 0 ? 'inline-flex' : 'none';
      document.getElementById('retryErrorsBtn').style.display = errored.length > 0 ? 'inline-flex' : 'none';
      document.getElementById('clearJobsBtn').style.display = inactive.length > 0 ? 'inline-flex' : 'none';

      let filtered = jobs;
      if (queueFilter === 'active') filtered = jobs.filter(j => j.status === 'running' || j.status === 'queued');
      else if (queueFilter === 'error') filtered = jobs.filter(j => j.status === 'error' || j.status === 'cancelled');
      else if (queueFilter === 'done') filtered = jobs.filter(j => j.status === 'done');

      const sig = JSON.stringify({
        f: queueFilter,
        sel: selectedJobId,
        rows: filtered.map(j => [j.video_id, j.status, j.duration_ms, j.input_tokens, j.output_tokens, j.reasoning_tokens, (j.logs || '').length, j.error]),
      });
      if (!force && sig === lastListSig) {
        updateLiveTimersOnly();
        return;
      }
      lastListSig = sig;

      const wrap = document.getElementById('queueListWrap');
      if (!filtered.length) {
        const msg = queueFilter === 'active'
          ? 'Nenhuma tradução ativa agora. Cole um link do Stremio (Ctrl+V em qualquer lugar) para começar.'
          : queueFilter === 'error'
            ? 'Nenhum erro registrado.'
            : 'Nenhum registro neste filtro.';
        wrap.innerHTML = '<div class="empty">' + msg + '</div>';
        return;
      }

      const headHtml =
        '<div class="q-table-head">' +
          '<span>Ep</span>' +
          '<span>Episódio</span>' +
          '<span class="col-tok">Tokens</span>' +
          '<span>Status</span>' +
          '<span class="num">Tempo</span>' +
          '<span class="num">Ação</span>' +
        '</div>';

      const rowsHtml = filtered.map(j => {
        const isRunning = j.status === 'running';
        const isQueued = j.status === 'queued';
        const isError = j.status === 'error';
        const isCancelled = j.status === 'cancelled';
        const isSel = selectedJobId === j.video_id;
        const elapsed = isRunning && j.started_at ? Math.max(0, now - j.started_at) : j.duration_ms;
        const logs = parseJsonArr(j.logs);
        const lastLog = logs.length ? logs[logs.length - 1].msg : (isQueued ? 'Aguardando vaga na fila' : '');
        const inp = Number(j.input_tokens || 0);
        const out = Number(j.output_tokens || 0);
        const thk = Number(j.reasoning_tokens || 0);
        const tot = inp + out + thk;

        const statusLabel = isRunning ? 'Traduzindo' : isQueued ? 'Na fila' : j.status === 'done' ? 'Pronto' : isCancelled ? 'Cancelado' : 'Erro';
        const actBtn = (isRunning || isQueued)
          ? '<button class="btn btn-danger" onclick="cancelJob(\\'' + esc(j.video_id) + '\\', event)">Cancelar</button>'
          : (isError || isCancelled)
            ? '<button class="btn btn-xs" onclick="retryJob(\\'' + esc(j.video_id) + '\\', event)">Refazer</button>'
            : '<span class="mono-num">Ver</span>';

        return '<div class="q-row' + (isRunning ? ' running' : '') + (isSel ? ' selected' : '') + '" onclick="selectJob(\\'' + esc(j.video_id) + '\\')">' +
          '<span class="ep-tag' + (isRunning ? ' gold' : '') + '">' + esc(parseEpCode(j.video_id)) + '</span>' +
          '<div class="q-info">' +
            '<div class="q-title">' + esc(j.show_title || j.video_id) + '</div>' +
            '<div class="q-step' + (isError ? ' err' : '') + '">' + esc(isError && j.error ? j.error : lastLog) + '</div>' +
          '</div>' +
          '<div class="q-tok-cell">' +
            (tot > 0
              ? buildTokenBarHtml(inp, out, thk, false) +
                '<div class="q-tok-num"><span>' + fmtTok(tot) + '</span><span>' + (thk > 0 ? Math.round((thk / tot) * 100) + '% think' : '') + '</span></div>'
              : '<span class="mono-num" style="text-align:left;">—</span>') +
          '</div>' +
          '<span class="status-badge st-' + esc(j.status) + '"><span class="s-dot"></span>' + statusLabel + '</span>' +
          '<span class="mono-num' + (isRunning ? ' live' : '') + '"' + (isRunning && j.started_at ? ' data-live-start="' + j.started_at + '"' : '') + '>' + (isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)) + '</span>' +
          '<div class="q-act">' + actBtn + '</div>' +
        '</div>';
      }).join('');

      wrap.innerHTML = headHtml + rowsHtml;
    }

    function renderInspector(force = false) {
      const pane = document.getElementById('inspectorPane');
      const jobs = latestState?.jobs || [];
      const j = selectedJobId ? jobs.find(x => x.video_id === selectedJobId) : null;
      if (!j) {
        pane.innerHTML = '';
        lastInspSig = '';
        return;
      }

      const sig = JSON.stringify({
        id: j.video_id,
        st: j.status,
        dur: j.duration_ms,
        tok: [j.input_tokens, j.output_tokens, j.reasoning_tokens],
        logsLen: (j.logs || '').length,
        reqsLen: (j.requests || '').length,
        reasons: Array.from(openReasonKeys),
        err: j.error,
      });
      if (!force && sig === lastInspSig) {
        updateLiveTimersOnly();
        return;
      }
      lastInspSig = sig;

      // Preserve scroll inside inspector and any open reasoning blocks
      const prevPaneScroll = pane.scrollTop;
      const savedReasonScrolls = new Map();
      pane.querySelectorAll('.reason-body[data-rkey]').forEach(el => {
        savedReasonScrolls.set(el.dataset.rkey, el.scrollTop);
      });

      const now = Date.now() + clockOffsetMs;
      const isRunning = j.status === 'running';
      const isQueued = j.status === 'queued';
      const elapsed = isRunning && j.started_at ? Math.max(0, now - j.started_at) : j.duration_ms;

      const inp = Number(j.input_tokens || 0);
      const out = Number(j.output_tokens || 0);
      const thk = Number(j.reasoning_tokens || 0);
      const tot = inp + out + thk;
      const pct = (v) => tot > 0 ? Math.round((v / tot) * 100) + '%' : '0%';

      const reqs = parseJsonArr(j.requests).slice().reverse();
      const logs = parseJsonArr(j.logs).slice().reverse();

      const reqsHtml = reqs.length
        ? '<div class="req-list">' + reqs.map((r, idx) => {
            const rIn = Number(r.input || 0);
            const rCache = Number(r.cacheRead || 0);
            const rOut = Number(r.output || 0);
            const rThk = Number(r.reasoning || 0);
            const rTotalOut = rOut + rThk;
            const badFinish = r.finish && r.finish !== 'stop';
            const rKey = j.video_id + '|' + r.label + '|' + idx;
            const isOpen = openReasonKeys.has(rKey);
            const hasReason = Boolean(r.reasoningText);

            return '<div class="req-card">' +
              '<div class="req-top">' +
                '<span class="req-label">' + esc(r.label) + '</span>' +
                '<div class="req-meta">' +
                  '<span class="' + (r.cuesGot < r.cuesSent ? 'warn' : '') + '">' + r.cuesGot + '/' + r.cuesSent + ' falas</span>' +
                  '<span>' + fmtHuman(r.durationMs) + '</span>' +
                  '<span class="' + (badFinish ? 'warn' : '') + '">' + esc(r.finish || 'stop') + '</span>' +
                '</div>' +
              '</div>' +
              buildTokenBarHtml(rIn, rOut, rThk, false) +
              '<div class="req-stats-row">' +
                '<div class="rs-item"><span class="rs-k">Input</span><span class="rs-v">' + fmtTok(rIn) + (rCache ? ' (+' + fmtTok(rCache) + ')' : '') + '</span></div>' +
                '<div class="rs-item"><span class="rs-k">Output</span><span class="rs-v">' + fmtTok(rOut) + '</span></div>' +
                '<div class="rs-item"><span class="rs-k">Think</span><span class="rs-v">' + fmtTok(rThk) + '</span></div>' +
                '<div class="rs-item"><span class="rs-k">Saída total</span><span class="rs-v gold">' + fmtTok(rTotalOut) + '</span></div>' +
              '</div>' +
              (hasReason
                ? '<button class="reason-toggle' + (isOpen ? ' open' : '') + '" onclick="toggleReason(\\'' + esc(rKey) + '\\')">' +
                    '<span>Reasoning do modelo</span><span>' + (isOpen ? 'Ocultar' : 'Ler') + '</span>' +
                  '</button>' +
                  (isOpen ? '<div class="reason-body" data-rkey="' + esc(rKey) + '">' + esc(r.reasoningText) + '</div>' : '')
                : '') +
            '</div>';
          }).join('') + '</div>'
        : '<div class="page-sub">As métricas de cada request aparecem aqui assim que o primeiro lote responder.</div>';

      const feedHtml = logs.length
        ? '<div class="feed">' + logs.map(l =>
            '<div class="feed-item">' +
              '<span class="feed-ts">' + esc(fmtTs(l.at)) + '</span>' +
              '<span class="feed-msg' + (l.msg.startsWith('Erro:') ? ' err' : '') + '">' + esc(l.msg) + '</span>' +
            '</div>'
          ).join('') + '</div>'
        : '<div class="page-sub">Aguardando eventos...</div>';

      pane.innerHTML =
        '<div class="insp-head">' +
          '<div style="min-width:0;">' +
            '<h3 class="insp-title">' + esc(j.show_title || j.video_id) + ' ' + esc(parseEpCode(j.video_id)) + '</h3>' +
            '<div class="insp-sub">' + esc(j.video_id) + '</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">' +
            '<span class="mono-num' + (isRunning ? ' live' : '') + '"' + (isRunning && j.started_at ? ' data-live-start="' + j.started_at + '"' : '') + '>' + (isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)) + '</span>' +
            ((isRunning || isQueued)
              ? '<button class="btn btn-danger" onclick="cancelJob(\\'' + esc(j.video_id) + '\\')">Cancelar</button>'
              : (j.status === 'error' || j.status === 'cancelled')
                ? '<button class="btn btn-xs" onclick="retryJob(\\'' + esc(j.video_id) + '\\')">Refazer</button>'
                : '') +
            '<button class="btn btn-xs" onclick="closeInspector()" title="Fechar painel">×</button>' +
          '</div>' +
        '</div>' +

        (j.status === 'error' && j.error ? '<div class="tok-card" style="border-color:rgba(251,113,133,0.4);color:var(--err);font-size:13px;">' + esc(j.error) + '</div>' : '') +

        '<div class="tok-card">' +
          '<div class="insp-section-title" style="margin-bottom:8px;"><span>Consumo de tokens</span><span class="mono-num">' + fmtTok(tot) + ' total</span></div>' +
          buildTokenBarHtml(inp, out, thk, true) +
          '<div class="tok-numbers">' +
            '<div class="tn-box"><span class="tn-lbl"><span class="lg-dot tb-in"></span>Input</span><span class="tn-val">' + fmtTok(inp) + '</span><span class="tn-pct">' + pct(inp) + '</span></div>' +
            '<div class="tn-box"><span class="tn-lbl"><span class="lg-dot tb-out"></span>Output</span><span class="tn-val">' + fmtTok(out) + '</span><span class="tn-pct">' + pct(out) + '</span></div>' +
            '<div class="tn-box"><span class="tn-lbl"><span class="lg-dot tb-think"></span>Think</span><span class="tn-val">' + fmtTok(thk) + '</span><span class="tn-pct">' + pct(thk) + '</span></div>' +
          '</div>' +
        '</div>' +

        '<div><div class="insp-section-title"><span>Requests ao modelo</span><span>' + reqs.length + (reqs.length === 1 ? ' chamada' : ' chamadas') + '</span></div>' + reqsHtml + '</div>' +
        '<div><div class="insp-section-title"><span>Logs (mais recente no topo)</span><span>' + logs.length + '</span></div>' + feedHtml + '</div>';

      pane.scrollTop = prevPaneScroll;
      pane.querySelectorAll('.reason-body[data-rkey]').forEach(el => {
        const pos = savedReasonScrolls.get(el.dataset.rkey);
        if (pos !== undefined) el.scrollTop = pos;
      });
    }

    function renderLibrary() {
      if (!latestState) return;
      const q = (document.getElementById('libFilter')?.value || '').trim().toLowerCase();
      const subs = (latestState.subtitles || []).filter(s => {
        if (!q) return true;
        return (s.show_title || '').toLowerCase().includes(q) || (s.video_id || '').toLowerCase().includes(q);
      });

      document.getElementById('libSummary').textContent =
        subs.length + (subs.length === 1 ? ' legenda pronta no SQLite' : ' legendas prontas no SQLite');

      const wrap = document.getElementById('libraryWrap');
      if (!subs.length) {
        wrap.innerHTML = '<div class="empty">Nenhuma legenda salva ainda. Cole um link do Stremio na barra lá em cima para traduzir uma série ou filme.</div>';
        return;
      }

      const groups = new Map();
      for (const s of subs) {
        const key = s.imdb_id || s.video_id;
        if (!groups.has(key)) groups.set(key, { imdbId: key, title: s.show_title || key, items: [] });
        groups.get(key).items.push(s);
      }

      let html = '';
      for (const [, g] of groups) {
        g.items.sort((a, b) => (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 0) - (b.episode ?? 0));
        const timed = g.items.filter(x => x.duration_ms != null && x.duration_ms > 0);
        const avg = timed.length ? timed.reduce((a, b) => a + b.duration_ms, 0) / timed.length : null;
        const totalTok = g.items.reduce((acc, x) => acc + Number(x.input_tokens || 0) + Number(x.output_tokens || 0) + Number(x.reasoning_tokens || 0), 0);
        const firstType = g.items[0]?.media_type === 'movie' ? 'movie' : 'series';
        const showStremioUrl = 'stremio:///detail/' + firstType + '/' + encodeURIComponent(g.imdbId);

        // Group episodes by season inside the dossier
        const bySeason = new Map();
        for (const s of g.items) {
          const sk = s.season != null ? 'Temporada ' + s.season : 'Filme';
          if (!bySeason.has(sk)) bySeason.set(sk, []);
          bySeason.get(sk).push(s);
        }

        let seasonsHtml = '';
        for (const [sName, eps] of bySeason) {
          seasonsHtml += '<div class="season-label">' + esc(sName) + ' (' + eps.length + ')</div>' +
            '<div class="ep-table-head">' +
              '<span>Ep</span><span>Fonte</span><span class="num">Falas</span><span>Tokens</span><span class="num">Tempo</span><span class="num">Ações</span>' +
            '</div>' +
            eps.map(s => {
              const ep = parseEpCode(s.video_id, s.season, s.episode);
              const src = s.source_kind === 'embedded' ? s.source_lang + ' embutida' : s.source_lang + ' original';
              const inp = Number(s.input_tokens || 0);
              const out = Number(s.output_tokens || 0);
              const thk = Number(s.reasoning_tokens || 0);
              const tot = inp + out + thk;
              const mt = s.media_type === 'movie' ? 'movie' : 'series';
              const epStremioUrl = mt === 'movie'
                ? 'stremio:///detail/movie/' + encodeURIComponent(s.imdb_id)
                : 'stremio:///detail/series/' + encodeURIComponent(s.imdb_id) + '/' + encodeURIComponent(s.video_id);
              return '<div class="ep-row">' +
                '<span class="ep-tag gold">' + esc(ep) + '</span>' +
                '<span class="src-tag col-hide-sm">' + esc(src) + '</span>' +
                '<span class="mono-num col-hide-sm">' + esc(s.cue_count) + '</span>' +
                '<div class="q-tok-cell col-hide-sm">' + (tot > 0 ? buildTokenBarHtml(inp, out, thk, false) + '<div class="q-tok-num"><span>' + fmtTok(tot) + '</span><span>' + fmtTok(out) + ' out</span></div>' : '<span class="mono-num" style="text-align:left;">—</span>') + '</div>' +
                '<span class="mono-num col-hide-sm">' + fmtHuman(s.duration_ms) + '</span>' +
                '<div class="ep-actions">' +
                  '<a class="ep-watch" href="' + epStremioUrl + '">Assistir</a>' +
                  '<a class="ep-srt" href="/srt/' + encodeURIComponent(s.video_id) + '.srt" target="_blank">.srt</a>' +
                  '<button class="btn btn-danger" onclick="deleteSub(\\'' + esc(s.video_id) + '\\')">Remover</button>' +
                '</div>' +
              '</div>';
            }).join('');
        }

        html += '<div class="show-dossier">' +
          '<img class="dossier-poster" src="' + posterUrl(g.imdbId) + '" alt="" onerror="this.style.visibility=\\'hidden\\'" />' +
          '<div>' +
            '<div class="dossier-top">' +
              '<div>' +
                '<h3 class="dossier-title">' + esc(g.title) + '</h3>' +
                '<div class="dossier-kpis">' +
                  '<span><strong>' + g.items.length + '</strong> ' + (g.items.length === 1 ? 'episódio' : 'episódios') + '</span>' +
                  (avg ? '<span>Média <strong>' + fmtHuman(avg) + '</strong></span>' : '') +
                  (totalTok > 0 ? '<span>Total <strong>' + fmtTok(totalTok) + '</strong> tokens</span>' : '') +
                '</div>' +
              '</div>' +
              '<a class="btn btn-xs" style="text-decoration:none;color:var(--gold);border-color:rgba(242,201,76,0.38);" href="' + showStremioUrl + '">Abrir no Stremio</a>' +
            '</div>' +
            seasonsHtml +
          '</div>' +
        '</div>';
      }
      wrap.innerHTML = html;
    }

    /* -------- SETTINGS -------- */
    function renderConcurrencyPicker() {
      const box = document.getElementById('concurrencyPicker');
      box.innerHTML = [1, 2, 4, 6, 8, 12, 16, 24].map(n =>
        '<button type="button" class="num-chip' + (selectedConcurrency === n ? ' active' : '') + '" onclick="pickConcurrency(' + n + ')">' + n + '</button>'
      ).join('');
    }
    function pickConcurrency(n) { selectedConcurrency = n; renderConcurrencyPicker(); }

    function renderBatchSizePicker() {
      const box = document.getElementById('batchSizePicker');
      box.innerHTML = [80, 120, 160, 200, 250, 300, 400].map(n =>
        '<button type="button" class="num-chip' + (selectedBatchSize === n ? ' active' : '') + '" onclick="pickBatchSize(' + n + ')">' + n + '</button>'
      ).join('');
    }
    function pickBatchSize(n) { selectedBatchSize = n; renderBatchSizePicker(); }

    function onModelSelect() {
      const sel = document.getElementById('cfgModelSelect').value;
      if (sel) document.getElementById('cfgModelCustom').value = sel;
    }

    async function loadSettings() {
      try {
        const [cfgRes, modRes] = await Promise.all([fetch('/api/settings'), fetch('/api/models')]);
        const cfg = await cfgRes.json();
        const modData = await modRes.json();
        const models = modData.models || [];

        selectedConcurrency = cfg.seasonConcurrency || 4;
        selectedBatchSize = cfg.maxCuesPerCall || 160;
        renderConcurrencyPicker();
        renderBatchSizePicker();

        const sel = document.getElementById('cfgModelSelect');
        const list = models.includes(cfg.opencodeModel) ? models : [cfg.opencodeModel, ...models];
        sel.innerHTML = list.map(m =>
          '<option value="' + esc(m) + '"' + (m === cfg.opencodeModel ? ' selected' : '') + '>' + esc(m) + (m.includes('-free') ? ' (grátis)' : '') + '</option>'
        ).join('');
        document.getElementById('cfgModelCustom').value = cfg.opencodeModel || '';
        document.getElementById('cfgLang').value = cfg.targetLang || 'pt-BR';
        document.getElementById('cfgHonorifics').checked = Boolean(cfg.stripHonorifics);
        document.getElementById('cfgAutoOnPlay').checked = Boolean(cfg.autoTranslateOnPlay);
        document.getElementById('cfgPrefetch').checked = Boolean(cfg.prefetchSeason);
        document.getElementById('cfgStremioUrl').value = cfg.stremioServerUrl || 'http://127.0.0.1:11470';
        settingsLoaded = true;
      } catch {
        showToast('Erro ao carregar configurações');
      }
    }

    async function saveSettings() {
      const payload = {
        seasonConcurrency: selectedConcurrency,
        maxCuesPerCall: selectedBatchSize,
        opencodeModel: document.getElementById('cfgModelCustom').value.trim(),
        targetLang: document.getElementById('cfgLang').value,
        stripHonorifics: document.getElementById('cfgHonorifics').checked,
        autoTranslateOnPlay: document.getElementById('cfgAutoOnPlay').checked,
        prefetchSeason: document.getElementById('cfgPrefetch').checked,
        stremioServerUrl: document.getElementById('cfgStremioUrl').value.trim(),
      };
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        showToast('Configurações salvas');
        document.getElementById('settingsSavedHint').textContent = 'Salvo às ' + new Date().toLocaleTimeString('pt-BR');
        refresh();
      } else {
        showToast('Erro ao salvar');
      }
    }

    async function refresh() {
      try {
        const res = await fetch('/api/status');
        const data = await res.json();
        latestState = data;
        if (data.serverNow) clockOffsetMs = data.serverNow - Date.now();
        renderSidebar();
        if (activeTab === 'queue') {
          renderQueueList(false);
          renderInspector(false);
        } else if (activeTab === 'library') {
          renderLibrary();
        }
      } catch {
        document.getElementById('miniStateText').textContent = 'Offline';
      }
    }

    renderConcurrencyPicker();
    renderBatchSizePicker();
    refresh();
    setInterval(refresh, 2000);
    setInterval(updateLiveTimersOnly, 1000);
  </script>
</body>
</html>`;
}
