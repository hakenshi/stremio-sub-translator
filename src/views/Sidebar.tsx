import type { FC } from "hono/jsx";

interface SidebarProps {
  targetLang: string;
  manifestUrl: string;
  stremioInstallUrl: string;
}

export const Sidebar: FC<SidebarProps> = ({
  targetLang,
  manifestUrl,
  stremioInstallUrl,
}) => (
  <aside class="sidebar">
    <div class="brand">
      <h1 class="brand-name">
        <span class="brand-mark" />
        Cabine de Legendas
      </h1>
      <div class="brand-sub" id="sideLang">
        Stremio ({targetLang})
      </div>
    </div>

    <nav class="nav" aria-label="Navegação">
      <button class="nav-btn active" data-tab="queue" onclick="switchTab('queue')">
        <span class="nav-left">
          <svg
            class="nav-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M4 6h16M4 12h10M4 18h7" />
            <circle cx="18" cy="15" r="3" />
          </svg>
          Fila
        </span>
        <span class="nav-badges">
          <span class="pill-num" id="navQueueCount">
            0
          </span>
          <span class="pill-num err" id="navErrCount" style="display:none;">
            0
          </span>
        </span>
      </button>

      <button class="nav-btn" data-tab="library" onclick="switchTab('library')">
        <span class="nav-left">
          <svg
            class="nav-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M7 15h4M15 15h2M7 11h10" />
          </svg>
          Biblioteca
        </span>
        <span class="nav-badges">
          <span class="pill-num" id="navLibCount">
            0
          </span>
        </span>
      </button>

      <button class="nav-btn" data-tab="settings" onclick="switchTab('settings')">
        <span class="nav-left">
          <svg
            class="nav-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          Configurações
        </span>
      </button>
    </nav>

    <div class="spacer" />

    <div class="mini-box">
      <div class="mini-head">
        <span class="mini-state">
          <span class="dot" id="miniDot" />
          <span id="miniStateText">Pronto</span>
        </span>
        <span class="mono-num" id="miniTimer" />
      </div>
      <div class="mini-title" id="miniTitle">
        Aguardando link
      </div>
      <div class="mini-sub" id="miniSub">
        0 salvas
      </div>
    </div>

    <div class="addon-foot">
      <a class="foot-btn accent" href={stremioInstallUrl}>
        <span>Instalar no Stremio</span>
        <span class="kbd">1 clique</span>
      </a>
      <button class="foot-btn" onclick="copyManifest()">
        <span>Copiar link do addon</span>
        <span class="kbd">copiar</span>
      </button>
      <div class="foot-url" id="manifestUrl">
        {manifestUrl}
      </div>
    </div>
  </aside>
);
