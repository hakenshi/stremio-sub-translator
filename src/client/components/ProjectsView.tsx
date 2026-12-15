import { useMemo, useState, type FC } from "hono/jsx/dom";
import { fmtTok, parseEpCode, posterUrl } from "../format";
import type { DrawerTab, MergedEpisode, ShowGroup } from "../types";
import { QuickBar } from "./QuickBar";

interface ProjectsViewProps {
  shows: ShowGroup[];
  onOpenDrawer: (imdbId: string, videoId?: string, tab?: DrawerTab) => void;
  onEnqueued: (msg: string) => void;
  onToast: (msg: string) => void;
}

type ShowFilter = "all" | "active" | "done" | "error";

function tileShortCode(ep: MergedEpisode, multiSeason: boolean): string {
  if (ep.mediaType === "movie" || ep.episode == null) return "Filme";
  if (multiSeason && ep.season != null) return `T${ep.season}·${String(ep.episode).padStart(2, "0")}`;
  return `E${String(ep.episode).padStart(2, "0")}`;
}

function tileClasses(status: MergedEpisode["status"]): { box: string; dot: string } {
  switch (status) {
    case "done":
      return {
        box: "border-emerald-500/30 bg-[#181622] text-[#F2F1F7] hover:border-emerald-400/60",
        dot: "bg-emerald-500",
      };
    case "running":
      return {
        box: "border-violet-500 bg-violet-500/15 text-white",
        dot: "bg-violet-400 animate-pulse",
      };
    case "error":
      return {
        box: "border-red-500/45 bg-red-500/10 text-red-300 hover:border-red-400",
        dot: "bg-red-500",
      };
    default:
      return {
        box: "border-[#262335] bg-[#181622] text-[#928EA8] hover:border-[#38334D] hover:text-white",
        dot: "bg-[#5E5A74]",
      };
  }
}

export const ProjectsView: FC<ProjectsViewProps> = ({
  shows,
  onOpenDrawer,
  onEnqueued,
  onToast,
}) => {
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [filter, setFilter] = useState<ShowFilter>("all");

  const filtered = useMemo(() => {
    if (filter === "active") return shows.filter((s) => s.runningCount + s.queuedCount > 0);
    if (filter === "error") return shows.filter((s) => s.errorCount > 0);
    if (filter === "done") return shows.filter((s) => s.doneCount > 0);
    return shows;
  }, [shows, filter]);

  const statusMeta = (s: ShowGroup) => {
    if (s.runningCount > 0) {
      return {
        dot: "bg-violet-400 animate-pulse",
        text: `traduzindo · ${s.doneCount}/${s.episodes.length} prontos`,
      };
    }
    if (s.queuedCount > 0) {
      return {
        dot: "bg-violet-400 animate-pulse",
        text: `na fila · ${s.doneCount}/${s.episodes.length} prontos`,
      };
    }
    if (s.errorCount > 0 && s.doneCount === 0) {
      return {
        dot: "bg-red-500",
        text: `${s.errorCount} ${s.errorCount === 1 ? "episódio com erro" : "episódios com erro"}`,
      };
    }
    if (s.errorCount > 0) {
      return {
        dot: "bg-red-500",
        text: `${s.doneCount}/${s.episodes.length} prontos · ${s.errorCount} com erro`,
      };
    }
    return {
      dot: "bg-emerald-500",
      text: `pronto · ${s.doneCount}/${s.episodes.length} ${s.episodes.length === 1 ? "episódio" : "episódios"}`,
    };
  };

  return (
    <div class="flex-1 overflow-y-auto px-5 py-7 md:px-12 md:py-10">
      <div class="max-w-[1120px] mx-auto w-full">
        <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h2 class="text-[26px] font-semibold tracking-tight text-[#F2F1F7]">Séries</h2>
          <QuickBar onEnqueued={onEnqueued} onToast={onToast} />
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div class="flex items-center gap-3 text-[13px] text-[#928EA8]">
            <span>
              {filtered.length} {filtered.length === 1 ? "título" : "títulos"}
            </span>
            <span class="text-[#38334D]">|</span>
            <div class="inline-flex items-center gap-1">
              {(
                [
                  ["all", "Todos"],
                  ["active", "Ativos"],
                  ["done", "Prontos"],
                  ["error", "Com erro"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  class={`h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                    filter === id
                      ? "bg-[#1F1C2C] text-[#F2F1F7]"
                      : "text-[#928EA8] hover:text-[#F2F1F7]"
                  }`}
                  onClick={() => setFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div
            class="inline-flex p-0.5 bg-[#0F0E15] border border-[#262335] rounded-lg"
            role="group"
            aria-label="Modo de visualização"
          >
            <button
              type="button"
              class={`w-7.5 h-6.5 rounded-md grid place-items-center cursor-pointer transition-colors ${
                viewMode === "grid"
                  ? "bg-[#1F1C2C] text-[#F2F1F7]"
                  : "text-[#928EA8] hover:text-[#F2F1F7]"
              }`}
              title="Grade"
              onClick={() => setViewMode("grid")}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
                <rect x="2" y="2" width="5" height="5" rx="1" />
                <rect x="9" y="2" width="5" height="5" rx="1" />
                <rect x="2" y="9" width="5" height="5" rx="1" />
                <rect x="9" y="9" width="5" height="5" rx="1" />
              </svg>
            </button>
            <button
              type="button"
              class={`w-7.5 h-6.5 rounded-md grid place-items-center cursor-pointer transition-colors ${
                viewMode === "list"
                  ? "bg-[#1F1C2C] text-[#F2F1F7]"
                  : "text-[#928EA8] hover:text-[#F2F1F7]"
              }`}
              title="Lista"
              onClick={() => setViewMode("list")}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
                <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />
              </svg>
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div class="border border-dashed border-[#38334D] rounded-xl px-6 py-12 text-center bg-[#0F0E15]/40">
            <h3 class="text-[15px] font-semibold text-[#F2F1F7] mb-1.5">Nenhuma série por aqui ainda</h3>
            <p class="text-[13.5px] text-[#928EA8] max-w-md mx-auto">
              Cole o link de uma série ou filme do Stremio com Ctrl+V em qualquer lugar ou use a
              barra lá em cima pra começar a traduzir.
            </p>
          </div>
        ) : viewMode === "grid" ? (
          <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((show) => {
              const st = statusMeta(show);
              const multiSeason = new Set(show.episodes.map((e) => e.season)).size > 1;
              const visibleEps = show.episodes.slice(0, 18);
              const extraCount = show.episodes.length - visibleEps.length;
              const stremioUrl = `stremio:///detail/${show.mediaType}/${encodeURIComponent(show.imdbId)}`;

              return (
                <article
                  key={show.imdbId}
                  class="group bg-[#181622] hover:bg-[#1B1826] border border-[#262335] hover:border-[#38334D] rounded-xl p-4 flex flex-col gap-3 cursor-pointer transition-colors"
                  onClick={() => onOpenDrawer(show.imdbId, undefined, "episodes")}
                >
                  <div class="flex items-center justify-between gap-3">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <img
                        class="w-6 h-8.5 rounded object-cover bg-[#0F0E15] border border-[#262335] shrink-0"
                        src={posterUrl(show.imdbId)}
                        alt=""
                        onError={(e: Event) => {
                          (e.currentTarget as HTMLImageElement).style.display = "none";
                        }}
                      />
                      <h3 class="text-[15px] font-semibold tracking-tight text-[#F2F1F7] truncate">
                        {show.title}
                      </h3>
                    </div>

                    <a
                      class="w-7 h-7 rounded-md grid place-items-center text-[#928EA8] hover:text-white hover:bg-[#252236] shrink-0 transition-colors"
                      href={stremioUrl}
                      title="Abrir no Stremio"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </a>
                  </div>

                  <div class="dot-grid relative min-h-[164px] rounded-lg border border-[#262335]/90 px-4 pt-5 pb-10 flex items-center justify-center">
                    <div class="flex flex-wrap justify-center gap-1.5 max-w-full">
                      {visibleEps.map((ep) => {
                        const cls = tileClasses(ep.status);
                        return (
                          <button
                            key={ep.videoId}
                            type="button"
                            class={`min-w-[44px] h-[38px] px-1.5 rounded-lg border font-mono text-[11.5px] font-medium inline-flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all hover:-translate-y-0.5 ${cls.box}`}
                            title={`${parseEpCode(ep.videoId, ep.season, ep.episode)} — ${ep.status}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const targetTab: DrawerTab =
                                ep.status === "running" || ep.status === "error"
                                  ? "console"
                                  : "metrics";
                              onOpenDrawer(show.imdbId, ep.videoId, targetTab);
                            }}
                          >
                            <span>{tileShortCode(ep, multiSeason)}</span>
                            <span class={`w-1.5 h-1.5 rounded-full ${cls.dot}`} />
                          </button>
                        );
                      })}
                      {extraCount > 0 && (
                        <span class="min-w-[44px] h-[38px] px-1.5 rounded-lg border border-dashed border-[#262335] bg-[#181622] font-mono text-[11.5px] text-[#5E5A74] inline-flex items-center justify-center">
                          +{extraCount}
                        </span>
                      )}
                    </div>

                    <div class="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-xs text-[#928EA8]">
                      <span class="inline-flex items-center gap-2 min-w-0 truncate">
                        <span class={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`} />
                        <span class="truncate">{st.text}</span>
                      </span>
                      {show.totalTokens > 0 && (
                        <span class="font-mono text-[#928EA8] shrink-0">
                          {fmtTok(show.totalTokens)} tok
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div class="border border-[#262335] rounded-xl overflow-hidden bg-[#181622]">
            <div class="grid grid-cols-[minmax(0,1.5fr)_160px_auto] md:grid-cols-[minmax(0,1.5fr)_150px_140px_100px_96px] items-center gap-3.5 px-4 h-9 text-xs font-medium text-[#5E5A74] border-b border-[#262335] bg-[#0F0E15]/50">
              <span>Série / Filme</span>
              <span>Status</span>
              <span class="hidden md:block">Episódios</span>
              <span class="hidden md:block text-right">Tokens</span>
              <span class="text-right">Ação</span>
            </div>

            {filtered.map((show) => {
              const st = statusMeta(show);
              const stremioUrl = `stremio:///detail/${show.mediaType}/${encodeURIComponent(show.imdbId)}`;
              return (
                <div
                  key={show.imdbId}
                  class="grid grid-cols-[minmax(0,1.5fr)_160px_auto] md:grid-cols-[minmax(0,1.5fr)_150px_140px_100px_96px] items-center gap-3.5 px-4 py-2.5 border-b border-[#262335]/70 last:border-b-0 hover:bg-[#1F1C2C] cursor-pointer transition-colors"
                  onClick={() => onOpenDrawer(show.imdbId, undefined, "episodes")}
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <img
                      class="w-6 h-8.5 rounded object-cover bg-[#0F0E15] border border-[#262335] shrink-0"
                      src={posterUrl(show.imdbId)}
                      alt=""
                      onError={(e: Event) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />
                    <div class="min-w-0">
                      <div class="text-[13.5px] font-medium text-[#F2F1F7] truncate">{show.title}</div>
                      <div class="font-mono text-xs text-[#5E5A74] truncate">{show.imdbId}</div>
                    </div>
                  </div>

                  <span class="inline-flex items-center gap-2 text-xs text-[#928EA8]">
                    <span class={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`} />
                    {show.runningCount > 0
                      ? "Traduzindo"
                      : show.errorCount > 0
                        ? `${show.errorCount} com erro`
                        : "Pronto"}
                  </span>

                  <span class="hidden md:block font-mono text-xs text-[#928EA8]">
                    {show.doneCount}/{show.episodes.length} prontos
                  </span>

                  <span class="hidden md:block font-mono text-xs text-[#928EA8] text-right">
                    {show.totalTokens > 0 ? fmtTok(show.totalTokens) : "—"}
                  </span>

                  <div class="text-right" onClick={(e) => e.stopPropagation()}>
                    <a
                      class="inline-flex items-center justify-center h-7 px-2.5 rounded-md border border-[#262335] bg-[#14121D] hover:bg-[#252236] text-xs font-medium text-[#F2F1F7]"
                      href={stremioUrl}
                    >
                      Assistir
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
