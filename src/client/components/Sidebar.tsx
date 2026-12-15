import type { FC } from "hono/jsx/dom";
import { fmtClock, fmtHuman, parseEpCode } from "../format";
import type { JobRecord, SubtitleRecord, TabId } from "../types";

interface SidebarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  targetLang: string;
  manifestUrl: string;
  jobs: JobRecord[];
  subtitles: SubtitleRecord[];
  now: number;
  onCopyManifest: () => void;
}

export const Sidebar: FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  targetLang,
  manifestUrl,
  jobs,
  subtitles,
  now,
  onCopyManifest,
}) => {
  const running = jobs.filter((j) => j.status === "running");
  const queued = jobs.filter((j) => j.status === "queued");
  const errored = jobs.filter((j) => j.status === "error");
  const activeTotal = running.length + queued.length;

  const timed = subtitles.filter((s) => s.duration_ms != null && s.duration_ms > 0);
  const avgMs = timed.length
    ? timed.reduce((acc, s) => acc + (s.duration_ms ?? 0), 0) / timed.length
    : null;

  const stremioInstallUrl = manifestUrl.replace(/^https?:\/\//, "stremio://");
  const current = running[0];
  const elapsed = current?.started_at ? Math.max(0, now - current.started_at) : 0;

  return (
    <aside class="sidebar">
      <div class="brand">
        <h1 class="brand-name">
          <span class="brand-mark" />
          Cabine de Legendas
        </h1>
        <div class="brand-sub">Stremio ({targetLang})</div>
      </div>

      <nav class="nav" aria-label="Navegação">
        <button
          type="button"
          class={`nav-btn${activeTab === "queue" ? " active" : ""}`}
          onClick={() => onSelectTab("queue")}
        >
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
            <span class={`pill-num${activeTotal > 0 ? " live" : ""}`}>{activeTotal}</span>
            {errored.length > 0 && <span class="pill-num err">{errored.length}</span>}
          </span>
        </button>

        <button
          type="button"
          class={`nav-btn${activeTab === "library" ? " active" : ""}`}
          onClick={() => onSelectTab("library")}
        >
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
            <span class="pill-num">{subtitles.length}</span>
          </span>
        </button>

        <button
          type="button"
          class={`nav-btn${activeTab === "settings" ? " active" : ""}`}
          onClick={() => onSelectTab("settings")}
        >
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
            <span class={`dot${current ? " live" : ""}`} />
            <span>
              {current ? (running.length > 1 ? `${running.length} ativos` : "Traduzindo") : "Pronto"}
            </span>
          </span>
          <span class={`mono-num${current ? " live" : ""}`}>
            {current ? fmtClock(elapsed) : ""}
          </span>
        </div>
        <div class="mini-title">
          {current
            ? `${current.show_title || current.video_id} ${parseEpCode(current.video_id)}`
            : `${subtitles.length} ${subtitles.length === 1 ? "legenda salva" : "legendas salvas"}`}
        </div>
        <div class="mini-sub">
          {current
            ? queued.length
              ? `+${queued.length} na fila`
              : `Média ${fmtHuman(avgMs)}`
            : avgMs
              ? `Média ${fmtHuman(avgMs)} por episódio`
              : "Cole um link para começar"}
        </div>
      </div>

      <div class="addon-foot">
        <a class="foot-btn accent" href={stremioInstallUrl}>
          <span>Instalar no Stremio</span>
          <span class="kbd">1 clique</span>
        </a>
        <button type="button" class="foot-btn" onClick={onCopyManifest}>
          <span>Copiar link do addon</span>
          <span class="kbd">copiar</span>
        </button>
        <div class="foot-url">{manifestUrl}</div>
      </div>
    </aside>
  );
};
