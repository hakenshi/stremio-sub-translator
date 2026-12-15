import type { AppConfig } from "./config";

export function renderDashboard(config: AppConfig): string {
  const manifestUrl = `${config.publicBaseUrl}/manifest.json`;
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
      --rail: #0E1117;
      --canvas: #131720;
      --surface: #1A202D;
      --surface-hover: #212838;
      --ink: #F1F3F7;
      --muted: #8A94A8;
      --subtle: #5C657A;
      --gold: #F2C94C;
      --gold-soft: rgba(242, 201, 76, 0.13);
      --ok: #34D399;
      --ok-soft: rgba(52, 211, 153, 0.13);
      --err: #FB7185;
      --err-soft: rgba(251, 113, 133, 0.14);
      --line: #202636;
      --line-strong: #2E364B;
    }

    * { box-sizing: border-box; }

    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: var(--canvas);
      color: var(--ink);
      font-family: "Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, sans-serif;
      font-size: 14.5px;
      line-height: 1.48;
      -webkit-font-smoothing: antialiased;
    }

    /* Full-viewport desktop app shell */
    .shell {
      display: grid;
      grid-template-columns: 244px minmax(0, 1fr);
      min-height: 100vh;
    }

    /* Left Navigation Sidebar */
    .sidebar {
      position: sticky;
      top: 0;
      height: 100vh;
      background: var(--rail);
      border-right: 1px solid var(--line);
      display: flex;
      flex-direction: column;
      padding: 20px 14px 16px;
      gap: 20px;
    }

    .brand {
      padding: 2px 10px;
    }

    .brand-name {
      margin: 0;
      font-size: 16.5px;
      font-weight: 700;
      letter-spacing: -0.02em;
      display: flex;
      align-items: center;
      gap: 9px;
    }

    .brand-mark {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      background: var(--gold);
      flex-shrink: 0;
    }

    .brand-sub {
      font-size: 12px;
      color: var(--muted);
      margin-top: 3px;
      padding-left: 19px;
    }

    .nav {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .nav-btn {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      background: transparent;
      border: 0;
      border-radius: 8px;
      padding: 9px 11px;
      color: var(--muted);
      font-family: inherit;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      text-align: left;
      transition: background-color 120ms ease, color 120ms ease;
    }

    .nav-btn:hover { background: rgba(255, 255, 255, 0.04); color: var(--ink); }
    .nav-btn.active { background: var(--surface); color: var(--ink); font-weight: 600; }

    .nav-left { display: flex; align-items: center; gap: 10px; }
    .nav-icon { width: 16px; height: 16px; opacity: 0.78; flex-shrink: 0; }
    .nav-btn.active .nav-icon { opacity: 1; color: var(--gold); }

    .nav-badges { display: flex; align-items: center; gap: 5px; }

    .count-pill {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11.5px;
      font-weight: 600;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--surface-hover);
      color: var(--muted);
      font-variant-numeric: tabular-nums;
    }
    .count-pill.live { background: var(--gold-soft); color: var(--gold); }
    .count-pill.err  { background: var(--err-soft); color: var(--err); }

    .sidebar-spacer { flex: 1; }

    .mini-activity {
      border-top: 1px solid var(--line);
      padding: 14px 8px 4px;
    }

    .mini-state {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      color: var(--muted);
      margin-bottom: 6px;
    }

    .mini-dot-wrap { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
    .mini-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--ok); }
    .mini-dot.live { background: var(--gold); animation: pulse 1.6s infinite; }

    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.35; }
    }

    .mini-title {
      font-size: 12.5px;
      font-weight: 500;
      color: var(--ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .mini-sub {
      font-size: 11.5px;
      color: var(--muted);
      margin-top: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .addon-foot {
      border-top: 1px solid var(--line);
      padding: 12px 6px 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .addon-foot-btn {
      width: 100%;
      background: var(--surface);
      border: 1px solid var(--line-strong);
      border-radius: 8px;
      padding: 8px 10px;
      color: var(--ink);
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      transition: border-color 120ms ease;
    }
    .addon-foot-btn:hover { border-color: var(--gold); }
    .addon-foot-url {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      color: var(--subtle);
      padding: 0 4px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* Right Workspace */
    .workspace {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    /* Sticky Zero-Friction Quick-Add Command Bar */
    .quickbar-wrap {
      position: sticky;
      top: 0;
      z-index: 20;
      background: rgba(19, 23, 32, 0.92);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--line);
      padding: 14px 28px;
    }

    .quickbar {
      display: flex;
      align-items: center;
      gap: 10px;
      background: var(--surface);
      border: 1px solid var(--line-strong);
      border-radius: 10px;
      padding: 5px 6px 5px 14px;
      transition: border-color 140ms ease;
    }

    .quickbar:focus-within {
      border-color: var(--gold);
    }

    .quickbar input {
      flex: 1;
      min-width: 0;
      background: transparent;
      border: 0;
      color: var(--ink);
      font-family: inherit;
      font-size: 14.5px;
      padding: 7px 0;
    }
    .quickbar input:focus { outline: none; }
    .quickbar input::placeholder { color: var(--subtle); }

    .kbd {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      color: var(--subtle);
      border: 1px solid var(--line-strong);
      border-radius: 5px;
      padding: 2px 6px;
      white-space: nowrap;
    }

    /* Instant Preview Drawer right under quickbar */
    .preview-drawer {
      margin-top: 10px;
      background: var(--surface);
      border: 1px solid var(--line-strong);
      border-radius: 10px;
      padding: 12px 14px;
      display: none;
    }
    .preview-drawer.open { display: block; }

    .preview-resolved {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 14px;
    }

    .preview-poster {
      width: 44px;
      height: 64px;
      border-radius: 6px;
      object-fit: cover;
      background: var(--rail);
      border: 1px solid var(--line);
      flex-shrink: 0;
    }

    .preview-info { flex: 1; min-width: 200px; }
    .preview-name { font-weight: 700; font-size: 15px; color: var(--ink); }
    .preview-meta { font-size: 12.5px; color: var(--muted); margin-top: 2px; }

    .scope-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }

    .scope-chip {
      background: var(--canvas);
      border: 1px solid var(--line-strong);
      border-radius: 6px;
      padding: 4px 10px;
      color: var(--muted);
      font-family: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
    }
    .scope-chip:hover { color: var(--ink); border-color: var(--muted); }
    .scope-chip.selected {
      background: var(--gold-soft);
      border-color: var(--gold);
      color: var(--gold);
      font-weight: 600;
    }

    .search-picks {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 8px;
    }

    .pick-btn {
      display: flex;
      align-items: center;
      gap: 10px;
      background: var(--canvas);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 8px 10px;
      color: var(--ink);
      font-family: inherit;
      font-size: 13px;
      text-align: left;
      cursor: pointer;
    }
    .pick-btn:hover { border-color: var(--gold); }
    .pick-thumb {
      width: 28px;
      height: 40px;
      border-radius: 4px;
      object-fit: cover;
      background: var(--rail);
      flex-shrink: 0;
    }
    .pick-sub { font-size: 11.5px; color: var(--muted); }

    /* Buttons */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      border: 1px solid transparent;
      border-radius: 7px;
      padding: 8px 14px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
    }
    .btn:focus-visible, input:focus-visible, select:focus-visible {
      outline: 2px solid var(--gold);
      outline-offset: 2px;
    }
    .btn-primary { background: var(--gold); color: #12151C; }
    .btn-primary:hover { background: #F7D469; }
    .btn-primary:disabled { opacity: 0.55; cursor: not-allowed; }

    .btn-ghost {
      background: transparent;
      border-color: var(--line-strong);
      color: var(--muted);
      padding: 6px 11px;
      font-size: 12.5px;
    }
    .btn-ghost:hover { color: var(--ink); border-color: var(--muted); }

    .btn-danger {
      background: transparent;
      border-color: rgba(251, 113, 133, 0.32);
      color: var(--err);
      padding: 5px 10px;
      font-size: 12px;
    }
    .btn-danger:hover { background: var(--err-soft); border-color: var(--err); }

    .btn-xs {
      background: var(--surface);
      border-color: var(--line-strong);
      color: var(--muted);
      padding: 4px 9px;
      font-size: 12px;
      font-weight: 500;
    }
    .btn-xs:hover { color: var(--ink); border-color: var(--muted); }
    .btn-xs.open { color: var(--gold); border-color: var(--gold); }

    /* Main Content Container */
    .content {
      padding: 24px 28px 64px;
      flex: 1;
      min-width: 0;
    }

    .view { display: none; }
    .view.active { display: block; }

    .view-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      margin-bottom: 18px;
    }

    .view-title {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
      letter-spacing: -0.025em;
    }

    .view-sub {
      font-size: 13px;
      color: var(--muted);
      margin-top: 2px;
    }

    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    /* Active Parallel Grid in Queue */
    .active-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 12px;
      margin-bottom: 22px;
    }

    .active-card {
      position: relative;
      background: var(--surface);
      border: 1px solid var(--line-strong);
      border-radius: 10px;
      padding: 14px 16px;
      overflow: hidden;
    }

    .active-card::after {
      content: "";
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 2px;
      background: linear-gradient(90deg, transparent, var(--gold), transparent);
      animation: sweep 2s ease-in-out infinite;
    }

    @keyframes sweep {
      0% { transform: translateX(-100%); }
      100% { transform: translateX(100%); }
    }

    .ac-top {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
    }

    .ac-ep {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 12px;
      font-weight: 600;
      color: var(--gold);
    }

    .ac-timer {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 15px;
      font-weight: 600;
      color: var(--gold);
      font-variant-numeric: tabular-nums;
    }

    .ac-title {
      font-weight: 600;
      font-size: 14.5px;
      margin: 4px 0 6px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .ac-log {
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-bottom: 10px;
    }

    .ac-actions { display: flex; align-items: center; gap: 6px; }

    /* Segmented Filter */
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
    .seg-btn.active { background: var(--surface); color: var(--ink); font-weight: 600; }

    /* Queue Table Rows + Expandable Logs */
    .list-wrap {
      border-top: 1px solid var(--line);
      margin-top: 14px;
    }

    .job-item {
      border-bottom: 1px solid var(--line);
    }

    .job-row {
      display: grid;
      grid-template-columns: 76px minmax(0, 1fr) auto auto auto;
      align-items: center;
      gap: 12px;
      padding: 10px 6px;
      transition: background-color 100ms ease;
    }
    .job-row:hover { background: rgba(255, 255, 255, 0.02); }

    .ep-code {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--muted);
    }
    .ep-code.gold { color: var(--gold); }

    .job-main { min-width: 0; }
    .job-name {
      font-weight: 500;
      color: var(--ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .job-lastlog {
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .job-err {
      font-size: 12px;
      color: var(--err);
      margin-top: 2px;
      word-break: break-word;
    }

    .pill {
      display: inline-flex;
      align-items: center;
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 600;
    }
    .pill-running   { background: var(--gold-soft); color: var(--gold); }
    .pill-queued    { background: var(--surface); color: var(--muted); }
    .pill-done      { background: var(--ok-soft); color: var(--ok); }
    .pill-error     { background: var(--err-soft); color: var(--err); }
    .pill-cancelled { background: var(--surface); color: var(--subtle); }

    .mono-time {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      color: var(--muted);
      min-width: 58px;
      text-align: right;
    }
    .mono-time.live { color: var(--gold); font-weight: 600; }
    .tok-badge {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
    }
    .tok-badge span { color: var(--subtle); }

    .row-actions { display: flex; align-items: center; gap: 6px; }

    /* Expandable Per-Job Log Drawer */
    .log-box {
      margin: 0 6px 12px 88px;
      background: var(--rail);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 10px 12px;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11.5px;
      line-height: 1.55;
      color: var(--muted);
      max-height: 320px;
      overflow-y: auto;
    }

    .req-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
      font-size: 11px;
      border-bottom: 1px solid var(--line);
    }
    .req-table th, .req-table td {
      text-align: right;
      padding: 4px 6px;
      border-bottom: 1px solid #181d29;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .req-table th:first-child, .req-table td:first-child { text-align: left; }
    .req-table th { color: var(--subtle); font-weight: 500; }
    .req-table td { color: var(--ink); }
    .req-table td.dim { color: var(--muted); }
    .req-table td.gold { color: var(--gold); font-weight: 600; }
    .req-table td.warn { color: var(--err); font-weight: 600; }

    .reason-btn {
      background: transparent;
      border: 1px solid var(--line-strong);
      border-radius: 5px;
      padding: 2px 7px;
      color: var(--muted);
      font-family: inherit;
      font-size: 10.5px;
      cursor: pointer;
    }
    .reason-btn:hover, .reason-btn.open { color: var(--gold); border-color: var(--gold); }

    .reason-box {
      margin: 6px 0 8px;
      padding: 9px 11px;
      background: #0a0d12;
      border-left: 2px solid var(--gold);
      border-radius: 6px;
      color: #c5ccd9;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      line-height: 1.55;
      white-space: pre-wrap;
      word-break: break-word;
      max-height: 220px;
      overflow-y: auto;
      text-align: left;
    }

    .log-line { display: flex; gap: 10px; }
    .log-ts { color: var(--subtle); flex-shrink: 0; }
    .log-msg { color: var(--ink); word-break: break-word; }
    .log-msg.is-err { color: var(--err); }

    /* Library View (Show Groups with Posters) */
    .lib-filter {
      width: 260px;
      background: var(--surface);
      border: 1px solid var(--line-strong);
      border-radius: 8px;
      padding: 7px 11px;
      color: var(--ink);
      font-family: inherit;
      font-size: 13.5px;
    }

    .show-section {
      display: grid;
      grid-template-columns: 78px minmax(0, 1fr);
      gap: 18px;
      padding: 20px 0;
      border-top: 1px solid var(--line);
      align-items: start;
    }

    .show-poster {
      width: 78px;
      height: 114px;
      border-radius: 8px;
      object-fit: cover;
      background: var(--surface);
      border: 1px solid var(--line);
    }

    .show-head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
    }

    .show-title {
      margin: 0;
      font-size: 17px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }

    .show-stats { font-size: 12.5px; color: var(--muted); }

    .ep-list { display: flex; flex-direction: column; gap: 2px; }

    .ep-row {
      display: grid;
      grid-template-columns: 72px minmax(0, 1fr) auto auto;
      align-items: center;
      gap: 12px;
      padding: 7px 10px;
      border-radius: 7px;
    }
    .ep-row:hover { background: var(--surface); }

    .ep-meta { font-size: 13px; color: var(--muted); }

    .ep-links { display: flex; align-items: center; gap: 6px; }
    .ep-links a {
      color: var(--ink);
      text-decoration: none;
      font-size: 12.5px;
      font-weight: 500;
      padding: 4px 8px;
      border-radius: 6px;
    }
    .ep-links a:hover { background: var(--surface-hover); color: var(--gold); }

    /* Settings View */
    .settings-grid {
      max-width: 680px;
      display: flex;
      flex-direction: column;
      gap: 20px;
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

    .setting-label { font-weight: 600; font-size: 14px; color: var(--ink); }
    .setting-help { font-size: 12.5px; color: var(--muted); margin-top: 3px; }

    .field {
      width: 100%;
      background: var(--surface);
      border: 1px solid var(--line-strong);
      border-radius: 8px;
      padding: 8px 11px;
      color: var(--ink);
      font-family: inherit;
      font-size: 13.5px;
    }

    .concurrency-picker {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .num-chip {
      width: 38px;
      height: 36px;
      border-radius: 7px;
      background: var(--surface);
      border: 1px solid var(--line-strong);
      color: var(--muted);
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .num-chip:hover { color: var(--ink); border-color: var(--muted); }
    .num-chip.active { background: var(--gold-soft); border-color: var(--gold); color: var(--gold); }

    .toggle-row {
      display: flex;
      align-items: center;
      gap: 10px;
      cursor: pointer;
      font-size: 13.5px;
      color: var(--ink);
    }
    .toggle-row input { width: 17px; height: 17px; accent-color: var(--gold); cursor: pointer; }

    .empty {
      padding: 28px 4px;
      color: var(--muted);
      font-size: 14px;
      max-width: 56ch;
    }

    .toast {
      position: fixed;
      right: 22px;
      bottom: 22px;
      z-index: 50;
      background: var(--surface-hover);
      border: 1px solid var(--gold);
      color: var(--ink);
      padding: 10px 16px;
      border-radius: 9px;
      font-size: 13.5px;
      font-weight: 500;
      opacity: 0;
      pointer-events: none;
      transform: translateY(6px);
      transition: opacity 150ms ease, transform 150ms ease;
    }
    .toast.show { opacity: 1; transform: translateY(0); }

    @media (max-width: 820px) {
      .shell { grid-template-columns: 1fr; }
      .sidebar {
        position: static;
        height: auto;
        border-right: 0;
        border-bottom: 1px solid var(--line);
        padding: 14px 16px;
        gap: 12px;
      }
      .nav { flex-direction: row; overflow-x: auto; }
      .nav-btn { width: auto; }
      .sidebar-spacer, .mini-activity, .addon-foot { display: none; }
      .quickbar-wrap, .content { padding-left: 16px; padding-right: 16px; }
      .setting-row { grid-template-columns: 1fr; gap: 8px; }
      .log-box { margin-left: 6px; }
      .show-section { grid-template-columns: 56px minmax(0, 1fr); }
      .show-poster { width: 56px; height: 82px; }
    }

    @media (prefers-reduced-motion: reduce) {
      .mini-dot.live, .active-card::after { animation: none; }
      .toast, .btn, .nav-btn, .job-row { transition: none; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">
        <h1 class="brand-name"><span class="brand-mark"></span>Cabine de Legendas</h1>
        <div class="brand-sub" id="sideLang">Stremio · ${config.targetLang}</div>
      </div>

      <nav class="nav" aria-label="Navegação principal">
        <button class="nav-btn active" data-tab="queue" onclick="switchTab('queue')">
          <span class="nav-left">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="15" r="3"/></svg>
            Fila
          </span>
          <span class="nav-badges">
            <span class="count-pill" id="navQueueCount">0</span>
            <span class="count-pill err" id="navErrCount" style="display:none;">0</span>
          </span>
        </button>

        <button class="nav-btn" data-tab="library" onclick="switchTab('library')">
          <span class="nav-left">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 15h4M15 15h2M7 11h10"/></svg>
            Biblioteca
          </span>
          <span class="nav-badges">
            <span class="count-pill" id="navLibCount">0</span>
          </span>
        </button>

        <button class="nav-btn" data-tab="settings" onclick="switchTab('settings')">
          <span class="nav-left">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            Configurações
          </span>
        </button>
      </nav>

      <div class="sidebar-spacer"></div>

      <div class="mini-activity">
        <div class="mini-state">
          <span class="mini-dot-wrap"><span class="mini-dot" id="miniDot"></span><span id="miniStateText">Ocioso</span></span>
          <span class="mono-time" id="miniTimer"></span>
        </div>
        <div class="mini-title" id="miniTitle">Ouvindo Stremio</div>
        <div class="mini-sub" id="miniSub">Média —</div>
      </div>

      <div class="addon-foot">
        <a class="addon-foot-btn" style="text-decoration:none;border-color:rgba(242,201,76,0.45);color:var(--gold);" href="${manifestUrl.replace(/^https?:\/\//, "stremio://")}">
          <span>Instalar no Stremio</span>
          <span class="kbd">1 clique</span>
        </a>
        <button class="addon-foot-btn" onclick="copyManifest()">
          <span>Copiar link do addon</span>
          <span class="kbd">copiar</span>
        </button>
        <div class="addon-foot-url" id="manifestUrl">${manifestUrl}</div>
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

      <main class="content">
        <!-- VIEW: QUEUE -->
        <section class="view active" id="view-queue">
          <div class="view-head">
            <div>
              <h2 class="view-title">Fila de tradução</h2>
              <div class="view-sub" id="queueSummary">Acompanhe os episódios sendo traduzidos e abra os logs ao vivo.</div>
            </div>
            <div class="toolbar">
              <div class="seg" role="tablist">
                <button class="seg-btn active" data-filter="active" onclick="setQueueFilter('active')">Ativos</button>
                <button class="seg-btn" data-filter="error" onclick="setQueueFilter('error')">Erros</button>
                <button class="seg-btn" data-filter="done" onclick="setQueueFilter('done')">Concluídos</button>
                <button class="seg-btn" data-filter="all" onclick="setQueueFilter('all')">Todos</button>
              </div>
              <button class="btn btn-ghost" id="retryErrorsBtn" style="display:none;" onclick="retryAllErrors()">Reenfileirar erros</button>
              <button class="btn btn-danger" id="cancelAllBtn" style="display:none;" onclick="cancelAllJobs()">Cancelar tudo</button>
              <button class="btn btn-ghost" id="clearJobsBtn" style="display:none;" onclick="clearInactiveJobs()">Limpar histórico</button>
            </div>
          </div>

          <div class="active-grid" id="activeGrid" style="display:none;"></div>
          <div id="queueListWrap"></div>
        </section>

        <!-- VIEW: LIBRARY -->
        <section class="view" id="view-library">
          <div class="view-head">
            <div>
              <h2 class="view-title">Biblioteca traduzida</h2>
              <div class="view-sub" id="libSummary">Legendas salvas no SQLite e servidas automaticamente no Stremio.</div>
            </div>
            <div class="toolbar">
              <input class="lib-filter" id="libFilter" placeholder="Filtrar série ou episódio..." oninput="renderLibrary()" />
            </div>
          </div>
          <div id="libraryWrap"></div>
        </section>

        <!-- VIEW: SETTINGS -->
        <section class="view" id="view-settings">
          <div class="view-head">
            <div>
              <h2 class="view-title">Configurações</h2>
              <div class="view-sub">Salvas no SQLite e aplicadas imediatamente sem reiniciar o servidor.</div>
            </div>
          </div>

          <div class="settings-grid">
            <div class="setting-row">
              <div>
                <div class="setting-label">Traduções simultâneas</div>
                <div class="setting-help">Quantos episódios traduzir em paralelo na fila (padrão: 4).</div>
              </div>
              <div class="concurrency-picker" id="concurrencyPicker"></div>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-label">Falas por lote (request)</div>
                <div class="setting-help">Quantas falas enviar por chamada ao modelo (padrão: 160 para não estourar o limite de saída).</div>
              </div>
              <div class="concurrency-picker" id="batchSizePicker"></div>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-label">Modelo do OpenCode</div>
                <div class="setting-help">Modelo usado nas traduções em texto integral.</div>
              </div>
              <div style="display:flex; flex-direction:column; gap:8px;">
                <select class="field" id="cfgModelSelect" onchange="onModelSelect()"></select>
                <input class="field" id="cfgModelCustom" placeholder="provider/model (ex: opencode/deepseek-v4.1-flash-free)" />
              </div>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-label">Idioma das legendas</div>
                <div class="setting-help">Idioma final gerado para o Stremio.</div>
              </div>
              <select class="field" id="cfgLang">
                <option value="pt-BR">Português (Brasil) — pt-BR</option>
                <option value="pt-PT">Português (Portugal) — pt-PT</option>
                <option value="es">Espanhol — es</option>
                <option value="en">Inglês — en</option>
                <option value="fr">Francês — fr</option>
              </select>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-label">Preferências de tradução</div>
                <div class="setting-help">Como o texto integral é adaptado e disparado.</div>
              </div>
              <div style="display:flex; flex-direction:column; gap:10px;">
                <label class="toggle-row">
                  <input type="checkbox" id="cfgHonorifics" />
                  Remover honoríficos japoneses (-san, -chan, -kun, -senpai)
                </label>
                <label class="toggle-row">
                  <input type="checkbox" id="cfgAutoOnPlay" />
                  Traduzir automaticamente ao dar play no Stremio (desligado = só traduz o que você colar aqui)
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
                <div class="setting-help">Usado para sincronia automática e extração de legendas embutidas em MKV.</div>
              </div>
              <input class="field" id="cfgStremioUrl" placeholder="http://127.0.0.1:11470" />
            </div>

            <div style="display:flex; align-items:center; gap:12px;">
              <button class="btn btn-primary" onclick="saveSettings()">Salvar configurações</button>
              <span class="view-sub" id="settingsSavedHint"></span>
            </div>
          </div>
        </section>
      </main>
    </div>
  </div>

  <div class="toast" id="toast" role="status"></div>

  <script>
    let latestState = null;
    let clockOffsetMs = 0;
    let activeTab = 'queue';
    let queueFilter = 'active';
    let openLogIds = new Set();
    let openReasonKeys = new Set();
    let lastQueueRenderSig = '';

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

    function fmtTokenLine(obj) {
      const inp = Number(obj?.input_tokens || 0);
      const out = Number(obj?.output_tokens || 0);
      const rea = Number(obj?.reasoning_tokens || 0);
      if (!inp && !out && !rea) return '';
      return '<span class="tok-badge"><span>in</span> ' + fmtTok(inp) +
        ' · <span>out</span> ' + fmtTok(out) +
        (rea ? ' · <span>think</span> ' + fmtTok(rea) : '') + '</span>';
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

    function parseLogs(raw) {
      if (!raw) return [];
      if (Array.isArray(raw)) return raw;
      try { return JSON.parse(raw); } catch { return []; }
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
      showToast('Link do addon copiado');
    }

    function switchTab(tab) {
      activeTab = tab;
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
      document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + tab));
      if (tab === 'settings' && !settingsLoaded) loadSettings();
      if (tab === 'library') renderLibrary();
    }

    function setQueueFilter(f) {
      queueFilter = f;
      lastQueueRenderSig = '';
      document.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.filter === f));
      renderQueue(true);
    }

    /* -------- ZERO-FRICTION QUICK ADD (GLOBAL PASTE & SHORTCUTS) -------- */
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

    // Paste a Stremio link ANYWHERE on the page -> instantly resolve & ready for Enter!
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
      if (!resolvedMeta) {
        btn.textContent = 'Traduzir tudo';
        return;
      }
      if (resolvedMeta.type === 'movie') {
        btn.textContent = 'Traduzir filme';
        return;
      }
      if (selectedScope === 'all') {
        btn.textContent = 'Traduzir tudo (' + resolvedMeta.totalEpisodes + ' eps)';
      } else {
        btn.textContent = 'Traduzir T' + selectedScope;
      }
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
      if (resolvedMeta) {
        return triggerQuickTranslate();
      }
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
              ' · idioma original: ' + esc(meta.originalLang) +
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
        if (data.resolved) {
          renderResolvedPreview(data.resolved);
        } else {
          resolvedMeta = null;
          drawer.innerHTML = '<div class="job-err">Não consegui identificar esse link. Tente copiar o link de compartilhar da página da série no Stremio.</div>';
          updateQuickButton();
        }
      } catch (e) {
        drawer.innerHTML = '<div class="job-err">Erro ao resolver link: ' + esc(e.message) + '</div>';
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
              '<div class="pick-sub">' + esc(m.type === 'movie' ? 'Filme' : 'Série') + (m.year ? ' · ' + esc(m.year) : '') + '</div>' +
            '</div>' +
          '</button>'
        ).join('') + '</div>';
      } catch (e) {
        drawer.innerHTML = '<div class="job-err">Erro na busca: ' + esc(e.message) + '</div>';
      }
    }

    async function selectQuickMatch(idx) {
      const m = quickMatches[idx];
      if (!m) return;
      const drawer = document.getElementById('previewDrawer');
      drawer.innerHTML = '<div class="preview-meta">Carregando temporadas de ' + esc(m.name) + '...</div>';
      const res = await fetch('/api/meta/' + encodeURIComponent(m.type) + '/' + encodeURIComponent(m.id));
      const meta = await res.json();
      renderResolvedPreview(meta);
    }

    async function triggerQuickTranslate() {
      const btn = document.getElementById('quickGoBtn');
      const val = document.getElementById('quickInput').value.trim();
      if (!resolvedMeta && !val) {
        document.getElementById('quickInput').focus();
        return;
      }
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
            : data.showTitle + ': todos os episódios já estão traduzidos');
          clearQuick();
          switchTab('queue');
          setQueueFilter('active');
          refresh();
        }
      } finally {
        btn.disabled = false;
      }
    }

    /* -------- QUEUE ACTIONS -------- */
    function toggleLog(videoId) {
      if (openLogIds.has(videoId)) openLogIds.delete(videoId);
      else openLogIds.add(videoId);
      renderQueue(true);
    }

    function toggleReason(key) {
      if (openReasonKeys.has(key)) openReasonKeys.delete(key);
      else openReasonKeys.add(key);
      renderQueue(true);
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
      showToast(total > 0 ? total + ' traduções canceladas' : 'Nada em andamento');
      refresh();
    }

    async function retryJob(videoId) {
      await fetch('/api/jobs/' + encodeURIComponent(videoId) + '/retry', { method: 'POST' });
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
      showToast('Histórico da fila limpo');
      refresh();
    }

    async function deleteSub(videoId) {
      await fetch('/api/subtitles/' + encodeURIComponent(videoId), { method: 'DELETE' });
      showToast('Legenda removida');
      refresh();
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
      qPill.className = 'count-pill' + (activeTotal > 0 ? ' live' : '');

      const errPill = document.getElementById('navErrCount');
      errPill.textContent = String(errored.length);
      errPill.style.display = errored.length > 0 ? 'inline-block' : 'none';

      document.getElementById('navLibCount').textContent = String(subs.length);
      if (latestState.config) {
        document.getElementById('sideLang').textContent = 'Stremio · ' + latestState.config.targetLang;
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
        dot.className = 'mini-dot live';
        st.textContent = running.length > 1 ? running.length + ' em paralelo' : 'Traduzindo';
        tm.textContent = fmtClock(elapsed);
        tm.className = 'mono-time live';
        mt.textContent = (cur.show_title || cur.video_id) + ' ' + parseEpCode(cur.video_id);
        ms.textContent = queued.length ? '+' + queued.length + ' aguardando na fila' : 'Média ' + fmtHuman(avgMs);
      } else {
        dot.className = 'mini-dot';
        st.textContent = 'Pronto';
        tm.textContent = '';
        mt.textContent = 'Ouvindo o Stremio';
        ms.textContent = subs.length + ' salvas · média ' + fmtHuman(avgMs);
      }
    }

    function updateLiveTimersOnly() {
      const now = Date.now() + clockOffsetMs;
      document.querySelectorAll('[data-live-start]').forEach(el => {
        const start = Number(el.dataset.liveStart);
        if (start > 0) el.textContent = fmtClock(Math.max(0, now - start));
      });
    }

    function renderQueue(force = false) {
      if (!latestState) return;
      const now = Date.now() + clockOffsetMs;
      const jobs = latestState.jobs || [];

      const sig = JSON.stringify({
        f: queueFilter,
        conc: latestState.config?.seasonConcurrency,
        open: Array.from(openLogIds),
        reasons: Array.from(openReasonKeys),
        jobs: jobs.map(j => [j.video_id, j.status, j.updated_at, j.duration_ms, j.input_tokens, j.output_tokens, j.reasoning_tokens, (j.logs || '').length, (j.requests || '').length, j.error]),
      });
      if (!force && sig === lastQueueRenderSig) {
        updateLiveTimersOnly();
        return;
      }
      lastQueueRenderSig = sig;

      // Preserve scroll positions of open log & reasoning boxes before DOM update
      const savedLogScrolls = new Map();
      document.querySelectorAll('.log-box[data-log-vid]').forEach(el => {
        savedLogScrolls.set(el.dataset.logVid, el.scrollTop);
      });
      const savedReasonScrolls = new Map();
      document.querySelectorAll('.reason-box[data-reason-key]').forEach(el => {
        savedReasonScrolls.set(el.dataset.reasonKey, el.scrollTop);
      });

      const running = jobs.filter(j => j.status === 'running');
      const queued = jobs.filter(j => j.status === 'queued');
      const errored = jobs.filter(j => j.status === 'error');
      const inactive = jobs.filter(j => j.status !== 'running' && j.status !== 'queued');

      const conc = latestState.config?.seasonConcurrency || 4;
      document.getElementById('queueSummary').textContent =
        running.length > 0
          ? running.length + ' de até ' + conc + ' slots ativos · ' + queued.length + ' aguardando na fila' + (errored.length ? ' · ' + errored.length + ' com erro' : '')
          : (errored.length ? errored.length + ' episódios com erro · ' : '') + 'Limite atual: ' + conc + ' traduções simultâneas (ajustável em Configurações).';

      document.getElementById('cancelAllBtn').style.display = (running.length + queued.length) > 0 ? 'inline-flex' : 'none';
      document.getElementById('retryErrorsBtn').style.display = errored.length > 0 ? 'inline-flex' : 'none';
      document.getElementById('clearJobsBtn').style.display = inactive.length > 0 ? 'inline-flex' : 'none';

      // Active Parallel Strip
      const grid = document.getElementById('activeGrid');
      if (running.length > 0 && (queueFilter === 'active' || queueFilter === 'all')) {
        grid.style.display = 'grid';
        grid.innerHTML = running.map(j => {
          const elapsed = j.started_at ? Math.max(0, now - j.started_at) : 0;
          const logs = parseLogs(j.logs);
          const lastLog = logs.length ? logs[logs.length - 1].msg : 'Preparando...';
          const isOpen = openLogIds.has(j.video_id);
          const tokHtml = fmtTokenLine(j);
          return '<div class="active-card">' +
            '<div class="ac-top">' +
              '<span class="ac-ep">' + esc(parseEpCode(j.video_id)) + '</span>' +
              '<span class="ac-timer" data-live-start="' + (j.started_at || 0) + '">' + fmtClock(elapsed) + '</span>' +
            '</div>' +
            '<div class="ac-title">' + esc(j.show_title || j.video_id) + '</div>' +
            '<div class="ac-log" title="' + esc(lastLog) + '">' + esc(lastLog) + '</div>' +
            (tokHtml ? '<div style="margin:-4px 0 9px;">' + tokHtml + '</div>' : '') +
            '<div class="ac-actions">' +
              '<button class="btn btn-xs' + (isOpen ? ' open' : '') + '" onclick="toggleLog(\\'' + esc(j.video_id) + '\\')">Logs (' + logs.length + ')</button>' +
              '<button class="btn btn-danger" onclick="cancelJob(\\'' + esc(j.video_id) + '\\')">Cancelar</button>' +
            '</div>' +
          '</div>';
        }).join('');
      } else {
        grid.style.display = 'none';
      }

      // Filtered list
      let filtered = jobs;
      if (queueFilter === 'active') filtered = jobs.filter(j => j.status === 'running' || j.status === 'queued');
      else if (queueFilter === 'error') filtered = jobs.filter(j => j.status === 'error' || j.status === 'cancelled');
      else if (queueFilter === 'done') filtered = jobs.filter(j => j.status === 'done');

      const wrap = document.getElementById('queueListWrap');
      if (!filtered.length) {
        const msg = queueFilter === 'active'
          ? 'Nada rodando agora. Cole um link do Stremio (Ctrl+V em qualquer lugar) para disparar uma série inteira.'
          : queueFilter === 'error'
            ? 'Nenhum erro ou cancelamento registrado.'
            : 'Nenhum registro neste filtro.';
        wrap.innerHTML = '<div class="empty">' + msg + '</div>';
        return;
      }

      wrap.innerHTML = '<div class="list-wrap">' + filtered.map(j => {
        const isRunning = j.status === 'running';
        const isQueued = j.status === 'queued';
        const isError = j.status === 'error';
        const isCancelled = j.status === 'cancelled';
        const elapsed = isRunning && j.started_at ? Math.max(0, now - j.started_at) : j.duration_ms;
        const logs = parseLogs(j.logs);
        const lastLog = logs.length ? logs[logs.length - 1].msg : '';
        const isOpen = openLogIds.has(j.video_id);
        const pillText = isRunning ? 'Traduzindo' : isQueued ? 'Na fila' : j.status === 'done' ? 'Pronto' : isCancelled ? 'Cancelado' : 'Erro';

        const reqs = parseLogs(j.requests).slice().reverse();
        const reqTableHtml = reqs.length
          ? '<table class="req-table"><thead><tr><th>Request</th><th>Falas</th><th>Input</th><th>Cache</th><th>Output</th><th>Think</th><th>Saída total</th><th>Tempo</th><th>Finish</th><th>Reasoning</th></tr></thead><tbody>' +
              reqs.map((r, rIdx) => {
                const totalOut = Number(r.output || 0) + Number(r.reasoning || 0);
                const badFinish = r.finish && r.finish !== 'stop';
                const rKey = j.video_id + '|' + r.label + '|' + rIdx;
                const rOpen = openReasonKeys.has(rKey);
                const hasReason = Boolean(r.reasoningText);
                return '<tr>' +
                  '<td>' + esc(r.label) + '</td>' +
                  '<td class="' + (r.cuesGot < r.cuesSent ? 'warn' : 'dim') + '">' + r.cuesGot + '/' + r.cuesSent + '</td>' +
                  '<td>' + fmtTok(r.input) + '</td>' +
                  '<td class="dim">' + (r.cacheRead ? fmtTok(r.cacheRead) : '0') + '</td>' +
                  '<td>' + fmtTok(r.output) + '</td>' +
                  '<td class="dim">' + fmtTok(r.reasoning) + '</td>' +
                  '<td class="gold">' + fmtTok(totalOut) + '</td>' +
                  '<td class="dim">' + fmtHuman(r.durationMs) + '</td>' +
                  '<td class="' + (badFinish ? 'warn' : 'dim') + '">' + esc(r.finish || 'stop') + '</td>' +
                  '<td>' + (hasReason
                    ? '<button class="reason-btn' + (rOpen ? ' open' : '') + '" onclick="toggleReason(\\'' + esc(rKey) + '\\')">' + (rOpen ? 'Ocultar' : 'Ver') + '</button>'
                    : '<span class="dim">—</span>') + '</td>' +
                '</tr>' +
                (hasReason && rOpen
                  ? '<tr><td colspan="10" style="padding:0 4px 6px;"><div class="reason-box" data-reason-key="' + esc(rKey) + '">' + esc(r.reasoningText) + '</div></td></tr>'
                  : '');
              }).join('') +
            '</tbody></table>'
          : '';

        // Reverse logs so newest events appear at the top!
        const logsNewestFirst = logs.slice().reverse();
        const logHtml = isOpen
          ? '<div class="log-box" data-log-vid="' + esc(j.video_id) + '">' +
              reqTableHtml +
              (logsNewestFirst.length
                ? logsNewestFirst.map(l => '<div class="log-line"><span class="log-ts">' + esc(fmtTs(l.at)) + '</span><span class="log-msg' + (l.msg.startsWith('Erro:') ? ' is-err' : '') + '">' + esc(l.msg) + '</span></div>').join('')
                : '<div class="log-line"><span class="log-ts">--:--:--</span><span class="log-msg">Aguardando início da tradução...</span></div>') +
            '</div>'
          : '';

        const tokHtml = fmtTokenLine(j);
        return '<div class="job-item">' +
          '<div class="job-row">' +
            '<span class="ep-code' + (isRunning ? ' gold' : '') + '">' + esc(parseEpCode(j.video_id)) + '</span>' +
            '<div class="job-main">' +
              '<div class="job-name">' + esc(j.show_title || j.video_id) + (tokHtml ? ' &nbsp;' + tokHtml : '') + '</div>' +
              (isError && j.error
                ? '<div class="job-err">' + esc(j.error) + '</div>'
                : (lastLog ? '<div class="job-lastlog">' + esc(lastLog) + '</div>' : '')) +
            '</div>' +
            '<span class="pill pill-' + esc(j.status) + '">' + pillText + '</span>' +
            '<span class="mono-time' + (isRunning ? ' live' : '') + '"' + (isRunning && j.started_at ? ' data-live-start="' + j.started_at + '"' : '') + '>' + (isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)) + '</span>' +
            '<div class="row-actions">' +
              '<button class="btn btn-xs' + (isOpen ? ' open' : '') + '" onclick="toggleLog(\\'' + esc(j.video_id) + '\\')">Logs' + (logs.length ? ' (' + logs.length + ')' : '') + '</button>' +
              ((isRunning || isQueued)
                ? '<button class="btn btn-danger" onclick="cancelJob(\\'' + esc(j.video_id) + '\\')">Cancelar</button>'
                : (isError || isCancelled)
                  ? '<button class="btn btn-xs" onclick="retryJob(\\'' + esc(j.video_id) + '\\')">Tentar de novo</button>'
                  : '') +
            '</div>' +
          '</div>' +
          logHtml +
        '</div>';
      }).join('') + '</div>';

      // Restore scroll positions smoothly after DOM update
      document.querySelectorAll('.log-box[data-log-vid]').forEach(el => {
        const pos = savedLogScrolls.get(el.dataset.logVid);
        if (pos !== undefined) el.scrollTop = pos;
      });
      document.querySelectorAll('.reason-box[data-reason-key]').forEach(el => {
        const pos = savedReasonScrolls.get(el.dataset.reasonKey);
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
        subs.length + (subs.length === 1 ? ' legenda salva no SQLite' : ' legendas salvas no SQLite') + ' — disponíveis automaticamente no Stremio.';

      const wrap = document.getElementById('libraryWrap');
      if (!subs.length) {
        wrap.innerHTML = '<div class="empty">Nenhuma legenda encontrada. Cole um link do Stremio na barra acima para traduzir uma série inteira.</div>';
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
        const firstType = g.items[0]?.media_type === 'movie' ? 'movie' : 'series';
        const showStremioUrl = 'stremio:///detail/' + firstType + '/' + encodeURIComponent(g.imdbId);

        html += '<div class="show-section">' +
          '<img class="show-poster" src="' + posterUrl(g.imdbId) + '" alt="" onerror="this.style.visibility=\\'hidden\\'" />' +
          '<div>' +
            '<div class="show-head">' +
              '<h3 class="show-title">' + esc(g.title) + '</h3>' +
              '<div style="display:flex;align-items:center;gap:10px;">' +
                '<span class="show-stats">' + g.items.length + (g.items.length === 1 ? ' episódio' : ' episódios') + (avg ? ' · média ' + fmtHuman(avg) : '') + '</span>' +
                '<a class="btn btn-xs" style="text-decoration:none;color:var(--gold);border-color:rgba(242,201,76,0.35);" href="' + showStremioUrl + '">Abrir no Stremio</a>' +
              '</div>' +
            '</div>' +
            '<div class="ep-list">' +
              g.items.map(s => {
                const ep = parseEpCode(s.video_id, s.season, s.episode);
                const src = s.source_kind === 'embedded' ? s.source_lang + ' embutida' : s.source_lang + ' original';
                const sync = Number(s.sync_offset) !== 0 ? ' · sync ' + (s.sync_offset > 0 ? '+' : '') + Number(s.sync_offset).toFixed(2) + 's' : '';
                const mt = s.media_type === 'movie' ? 'movie' : 'series';
                const epStremioUrl = mt === 'movie'
                  ? 'stremio:///detail/movie/' + encodeURIComponent(s.imdb_id)
                  : 'stremio:///detail/series/' + encodeURIComponent(s.imdb_id) + '/' + encodeURIComponent(s.video_id);
                const tokHtml = fmtTokenLine(s);
                return '<div class="ep-row">' +
                  '<span class="ep-code gold">' + esc(ep) + '</span>' +
                  '<span class="ep-meta">' + esc(src) + ' · ' + esc(s.cue_count) + ' falas' + esc(sync) + (tokHtml ? ' · ' + tokHtml : '') + '</span>' +
                  '<span class="mono-time">' + fmtHuman(s.duration_ms) + '</span>' +
                  '<div class="ep-links">' +
                    '<a style="color:var(--gold);font-weight:600;" href="' + epStremioUrl + '">Assistir</a>' +
                    '<a style="color:var(--muted);" href="/srt/' + encodeURIComponent(s.video_id) + '.srt" target="_blank">.srt</a>' +
                    '<button class="btn btn-danger" onclick="deleteSub(\\'' + esc(s.video_id) + '\\')">Remover</button>' +
                  '</div>' +
                '</div>';
              }).join('') +
            '</div>' +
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

    function pickConcurrency(n) {
      selectedConcurrency = n;
      renderConcurrencyPicker();
    }

    function renderBatchSizePicker() {
      const box = document.getElementById('batchSizePicker');
      box.innerHTML = [80, 120, 160, 200, 250, 300, 400].map(n =>
        '<button type="button" class="num-chip" style="width:48px;" onclick="pickBatchSize(' + n + ')" data-bs="' + n + '">' + n + '</button>'
      ).join('');
      box.querySelectorAll('.num-chip').forEach(el => {
        el.classList.toggle('active', Number(el.dataset.bs) === selectedBatchSize);
      });
    }

    function pickBatchSize(n) {
      selectedBatchSize = n;
      renderBatchSizePicker();
    }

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
      } catch (e) {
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
        showToast('Configurações salvas e aplicadas');
        document.getElementById('settingsSavedHint').textContent = 'Salvo às ' + new Date().toLocaleTimeString('pt-BR');
        refresh();
      } else {
        showToast('Erro ao salvar configurações');
      }
    }

    function tick() {
      if (!latestState) return;
      renderSidebar();
      if (activeTab === 'queue') updateLiveTimersOnly();
    }

    async function refresh() {
      try {
        const res = await fetch('/api/status');
        const data = await res.json();
        latestState = data;
        if (data.serverNow) clockOffsetMs = data.serverNow - Date.now();
        renderSidebar();
        if (activeTab === 'queue') renderQueue();
        else if (activeTab === 'library') renderLibrary();
      } catch {
        document.getElementById('miniStateText').textContent = 'Offline';
      }
    }

    renderConcurrencyPicker();
    renderBatchSizePicker();
    refresh();
    setInterval(refresh, 2000);
    setInterval(tick, 1000);
  </script>
</body>
</html>`;
}
