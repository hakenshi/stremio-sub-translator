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
    `relative w-11 h-11 rounded-xl grid place-items-center transition-colors cursor-pointer ${
      activeTab === tab
        ? "bg-[#7B5BF5]/20 text-[#9B82FF]"
        : "text-[#8A87A6] hover:text-white hover:bg-white/[0.06]"
    }`;

  return (
    <aside class="flex md:flex-col items-center justify-between md:justify-start gap-2 md:gap-3 px-3 py-2 md:px-0 md:py-4 bg-[#0B0A14]/80 border-b md:border-b-0 md:border-r border-white/[0.06] select-none shrink-0">
      <button
        type="button"
        class="w-10 h-10 rounded-xl bg-gradient-to-br from-[#7B5BF5] to-[#5B3FD9] text-white grid place-items-center shadow-lg shadow-[#7B5BF5]/25 md:mb-4 cursor-pointer"
        title={`Cabine de Legendas (${targetLang})`}
        onClick={() => onSelectTab("shows")}
      >
        <Icon icon={Captions} size={19} strokeWidth={2.1} />
      </button>

      <nav class="flex md:flex-col items-center gap-1.5" aria-label="Navegação principal">
        <button
          type="button"
          class={railBtn("shows")}
          title="Biblioteca"
          onClick={() => onSelectTab("shows")}
        >
          <Icon icon={Library} size={20} />
        </button>

        <button
          type="button"
          class={railBtn("queue")}
          title="Fila de tradução"
          onClick={() => onSelectTab("queue")}
        >
          <Icon icon={ListVideo} size={20} />
          {activeCount > 0 && (
            <span class="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F5C451] text-[#111018] font-mono text-[10px] font-bold grid place-items-center">
              {activeCount}
            </span>
          )}
          {activeCount === 0 && errored > 0 && (
            <span class="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white font-mono text-[10px] font-bold grid place-items-center">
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
          <Icon icon={Settings} size={20} />
        </button>
      </nav>

      <div class="hidden md:block flex-1" />

      <div class="flex md:flex-col items-center gap-1.5">
        <a
          class="w-10 h-10 rounded-xl grid place-items-center text-[#8A87A6] hover:text-white hover:bg-white/[0.06] transition-colors"
          href={stremioInstallUrl}
          title="Instalar addon no Stremio (1 clique)"
        >
          <Icon icon={ExternalLink} size={18} />
        </a>
        <button
          type="button"
          class="w-10 h-10 rounded-xl grid place-items-center text-[#8A87A6] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          onClick={onCopyManifest}
          title="Copiar link do manifest.json"
        >
          <Icon icon={Copy} size={17} />
        </button>
      </div>
    </aside>
  );
};
