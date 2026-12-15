import type { FC } from "hono/jsx/dom";
import { Captions, Copy, ExternalLink, Library, ListVideo, Settings } from "lucide";
import type { JobRecord, TabId } from "../types";
import { Icon } from "./Icon";

interface SidebarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  targetLang: string;
  manifestUrl: string;
  showCount: number;
  jobs: JobRecord[];
  onCopyManifest: () => void;
}

export const Sidebar: FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  targetLang,
  manifestUrl,
  jobs,
  onCopyManifest,
}) => {
  const running = jobs.filter((j) => j.status === "running").length;
  const queued = jobs.filter((j) => j.status === "queued").length;
  const errored = jobs.filter((j) => j.status === "error").length;
  const activeCount = running + queued;
  const stremioInstallUrl = manifestUrl.replace(/^https?:\/\//, "stremio://");

  const railBtn = (tab: TabId) =>
    `relative w-10 h-10 rounded-lg grid place-items-center transition-colors cursor-pointer ${
      activeTab === tab
        ? "bg-zinc-800 text-zinc-50"
        : "text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900"
    }`;

  return (
    <aside class="flex md:flex-col items-center justify-between md:justify-start gap-2 md:gap-3 px-3 py-2 md:px-0 md:py-4 bg-[#09090B] border-b md:border-b-0 md:border-r border-zinc-800/80 select-none shrink-0">
      <button
        type="button"
        class="w-9 h-9 rounded-lg bg-zinc-100 text-zinc-950 grid place-items-center md:mb-4 cursor-pointer hover:bg-white transition-colors"
        title={`Cabine de Legendas (${targetLang})`}
        onClick={() => onSelectTab("shows")}
      >
        <Icon icon={Captions} size={18} strokeWidth={2.2} />
      </button>

      <nav class="flex md:flex-col items-center gap-1.5" aria-label="Navegação principal">
        <button
          type="button"
          class={railBtn("shows")}
          title="Biblioteca"
          onClick={() => onSelectTab("shows")}
        >
          <Icon icon={Library} size={19} />
        </button>

        <button
          type="button"
          class={railBtn("queue")}
          title="Fila de tradução"
          onClick={() => onSelectTab("queue")}
        >
          <Icon icon={ListVideo} size={19} />
          {activeCount > 0 && (
            <span class="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-zinc-100 text-zinc-950 tabular-nums text-[10px] font-semibold grid place-items-center">
              {activeCount}
            </span>
          )}
          {activeCount === 0 && errored > 0 && (
            <span class="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#B94A4A] text-white tabular-nums text-[10px] font-semibold grid place-items-center">
              {errored}
            </span>
          )}
        </button>

        <button
          type="button"
          class={railBtn("settings")}
          title="Configurações"
          onClick={() => onSelectTab("settings")}
        >
          <Icon icon={Settings} size={19} />
        </button>
      </nav>

      <div class="hidden md:block flex-1" />

      <div class="flex md:flex-col items-center gap-1.5">
        <a
          class="w-10 h-10 rounded-lg grid place-items-center text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900 transition-colors"
          href={stremioInstallUrl}
          title="Instalar addon no Stremio (1 clique)"
        >
          <Icon icon={ExternalLink} size={17} />
        </a>
        <button
          type="button"
          class="w-10 h-10 rounded-lg grid place-items-center text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900 transition-colors cursor-pointer"
          onClick={onCopyManifest}
          title="Copiar link do manifest.json"
        >
          <Icon icon={Copy} size={16} />
        </button>
      </div>
    </aside>
  );
};
