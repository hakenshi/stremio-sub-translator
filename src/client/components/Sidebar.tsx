import type { FC } from "hono/jsx/dom";
import { fmtClock } from "../format";
import type { JobRecord, TabId } from "../types";

interface SidebarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  targetLang: string;
  manifestUrl: string;
  showCount: number;
  jobs: JobRecord[];
  now: number;
  onCopyManifest: () => void;
}

export const Sidebar: FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  targetLang,
  manifestUrl,
  showCount,
  jobs,
  now,
  onCopyManifest,
}) => {
  const running = jobs.filter((j) => j.status === "running");
  const queued = jobs.filter((j) => j.status === "queued");
  const errored = jobs.filter((j) => j.status === "error");
  const activeCount = running.length + queued.length;
  const stremioInstallUrl = manifestUrl.replace(/^https?:\/\//, "stremio://");
  const firstRunning = running[0];

  const navBtnClass = (tab: TabId) =>
    `flex items-center justify-between gap-2 w-full px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors cursor-pointer ${
      activeTab === tab
        ? "bg-[#1F1C2C] text-[#F2F1F7]"
        : "text-[#928EA8] hover:text-[#F2F1F7] hover:bg-white/[0.04]"
    }`;

  return (
    <aside class="flex md:flex-col items-center md:items-stretch gap-3 md:gap-0 px-3.5 py-2.5 md:px-3 md:py-4 bg-[#0F0E15] border-b md:border-b-0 border-[#262335] select-none overflow-x-auto md:overflow-y-auto">
      <div class="flex items-center gap-2.5 md:px-2.5 md:pt-1.5 md:pb-4 shrink-0">
        <div class="w-7 h-7 rounded-lg bg-[#1F1C2C] border border-[#38334D] grid place-items-center text-[#F2F1F7]">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="M7 15h5M15 15h2M7 11h10" />
          </svg>
        </div>
        <div class="min-w-0">
          <h1 class="text-sm font-semibold tracking-tight text-[#F2F1F7] leading-tight">Cabine</h1>
          <div class="text-[11.5px] text-[#5E5A74]">Stremio · {targetLang}</div>
        </div>
      </div>

      <nav class="flex md:flex-col gap-1 md:gap-0.5" aria-label="Navegação principal">
        <button type="button" class={navBtnClass("shows")} onClick={() => onSelectTab("shows")}>
          <span class="flex items-center gap-2.5">
            <svg class="w-4 h-4 opacity-80 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
              <rect x="2" y="2" width="5" height="5" rx="1" />
              <rect x="9" y="2" width="5" height="5" rx="1" />
              <rect x="2" y="9" width="5" height="5" rx="1" />
              <rect x="9" y="9" width="5" height="5" rx="1" />
            </svg>
            Séries
          </span>
          {showCount > 0 && (
            <span class="font-mono text-[11px] px-1.5 py-0.5 rounded-full text-[#928EA8] bg-white/[0.05]">
              {showCount}
            </span>
          )}
        </button>

        <button type="button" class={navBtnClass("queue")} onClick={() => onSelectTab("queue")}>
          <span class="flex items-center gap-2.5">
            <svg class="w-4 h-4 opacity-80 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
              <path d="M2.5 4h11M2.5 8h7.5M2.5 12h5.5" />
            </svg>
            Fila
          </span>
          <span class="inline-flex items-center gap-1">
            {activeCount > 0 && (
              <span class="font-mono text-[11px] px-1.5 py-0.5 rounded-full text-violet-300 bg-violet-500/20">
                {activeCount}
              </span>
            )}
            {errored.length > 0 && (
              <span class="font-mono text-[11px] px-1.5 py-0.5 rounded-full text-red-400 bg-red-500/15">
                {errored.length}
              </span>
            )}
          </span>
        </button>

        <button type="button" class={navBtnClass("settings")} onClick={() => onSelectTab("settings")}>
          <span class="flex items-center gap-2.5">
            <svg class="w-4 h-4 opacity-80 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            Configurações
          </span>
        </button>
      </nav>

      <div class="hidden md:block h-px bg-[#262335] my-3.5 mx-2" />

      <div class="hidden md:flex flex-col gap-0.5">
        <a
          class="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] text-[#F2F1F7] hover:bg-white/[0.04] transition-colors"
          href={stremioInstallUrl}
        >
          <svg class="w-4 h-4 opacity-75 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
          </svg>
          Instalar no Stremio
        </a>
        <button
          type="button"
          class="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] text-[#928EA8] hover:text-[#F2F1F7] hover:bg-white/[0.04] transition-colors cursor-pointer text-left"
          onClick={onCopyManifest}
        >
          <svg class="w-4 h-4 opacity-75 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          Copiar manifest
        </button>
      </div>

      <div class="hidden md:block flex-1" />

      <div class="hidden md:flex items-center justify-between gap-2 px-2.5 pt-3 border-t border-[#262335] text-xs text-[#928EA8]">
        <span class="flex items-center gap-2 min-w-0">
          <span
            class={`w-2 h-2 rounded-full shrink-0 ${
              firstRunning ? "bg-violet-400 animate-pulse" : "bg-emerald-500"
            }`}
          />
          <span class="truncate">
            {firstRunning ? `${running.length} traduzindo` : "Servidor ativo"}
          </span>
        </span>
        {firstRunning?.started_at && (
          <span class="font-mono text-[#F2F1F7]">
            {fmtClock(Math.max(0, now - firstRunning.started_at))}
          </span>
        )}
      </div>
    </aside>
  );
};
