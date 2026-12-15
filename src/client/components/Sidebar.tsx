import type { FC } from "hono/jsx/dom";
import { Captions, Copy, ExternalLink, Film, ListVideo, Settings } from "lucide";
import { fmtClock } from "../format";
import type { JobRecord, TabId } from "../types";
import { Icon } from "./Icon";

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
        ? "bg-[#1E212A] text-[#F1F2F4]"
        : "text-[#8A91A0] hover:text-[#F1F2F4] hover:bg-white/[0.04]"
    }`;

  return (
    <aside class="flex md:flex-col items-center md:items-stretch gap-3 md:gap-0 px-3.5 py-2.5 md:px-3 md:py-4 bg-[#0E0F12] border-b md:border-b-0 md:border-r border-[#222631] select-none overflow-x-auto md:overflow-y-auto">
      <div class="flex items-center gap-2.5 md:px-2 md:pt-1 md:pb-5 shrink-0">
        <div class="w-8 h-8 rounded-lg bg-[#F5C451] text-[#111318] grid place-items-center">
          <Icon icon={Captions} size={17} strokeWidth={2.2} />
        </div>
        <div class="min-w-0">
          <h1 class="text-sm font-semibold tracking-tight text-[#F1F2F4] leading-tight">
            Cabine
          </h1>
          <div class="text-[11.5px] text-[#6B7280]">Legendas · {targetLang}</div>
        </div>
      </div>

      <nav class="flex md:flex-col gap-1 md:gap-0.5" aria-label="Navegação principal">
        <button type="button" class={navBtnClass("shows")} onClick={() => onSelectTab("shows")}>
          <span class="flex items-center gap-2.5">
            <Icon icon={Film} size={16} class={activeTab === "shows" ? "text-[#F5C451]" : "opacity-75"} />
            Catálogo
          </span>
          {showCount > 0 && (
            <span class="font-mono text-[11px] px-1.5 py-0.5 rounded-full text-[#8A91A0] bg-white/[0.05]">
              {showCount}
            </span>
          )}
        </button>

        <button type="button" class={navBtnClass("queue")} onClick={() => onSelectTab("queue")}>
          <span class="flex items-center gap-2.5">
            <Icon icon={ListVideo} size={16} class={activeTab === "queue" ? "text-[#F5C451]" : "opacity-75"} />
            Fila
          </span>
          <span class="inline-flex items-center gap-1">
            {activeCount > 0 && (
              <span class="font-mono text-[11px] px-1.5 py-0.5 rounded-full text-[#F5C451] bg-[#F5C451]/15">
                {activeCount}
              </span>
            )}
            {errored.length > 0 && (
              <span class="font-mono text-[11px] px-1.5 py-0.5 rounded-full text-rose-400 bg-rose-500/15">
                {errored.length}
              </span>
            )}
          </span>
        </button>

        <button type="button" class={navBtnClass("settings")} onClick={() => onSelectTab("settings")}>
          <span class="flex items-center gap-2.5">
            <Icon icon={Settings} size={16} class={activeTab === "settings" ? "text-[#F5C451]" : "opacity-75"} />
            Configurações
          </span>
        </button>
      </nav>

      <div class="hidden md:block h-px bg-[#222631] my-4 mx-2" />

      <div class="hidden md:flex flex-col gap-0.5">
        <a
          class="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] text-[#F1F2F4] hover:bg-white/[0.04] transition-colors"
          href={stremioInstallUrl}
        >
          <Icon icon={ExternalLink} size={15} class="text-[#F5C451]" />
          Instalar no Stremio
        </a>
        <button
          type="button"
          class="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] text-[#8A91A0] hover:text-[#F1F2F4] hover:bg-white/[0.04] transition-colors cursor-pointer text-left"
          onClick={onCopyManifest}
        >
          <Icon icon={Copy} size={15} class="opacity-75" />
          Copiar manifest
        </button>
      </div>

      <div class="hidden md:block flex-1" />

      <div class="hidden md:flex items-center justify-between gap-2 px-2.5 pt-3 border-t border-[#222631] text-xs text-[#8A91A0]">
        <span class="flex items-center gap-2 min-w-0">
          <span
            class={`w-2 h-2 rounded-full shrink-0 ${
              firstRunning ? "bg-[#F5C451] animate-pulse" : "bg-emerald-400"
            }`}
          />
          <span class="truncate">
            {firstRunning ? `${running.length} traduzindo` : "Pronto"}
          </span>
        </span>
        {firstRunning?.started_at && (
          <span class="font-mono text-[#F5C451]">
            {fmtClock(Math.max(0, now - firstRunning.started_at))}
          </span>
        )}
      </div>
    </aside>
  );
};
