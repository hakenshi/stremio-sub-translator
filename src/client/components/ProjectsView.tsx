import { useMemo, useState, type FC } from "hono/jsx/dom";
import { Clock, Film, LayoutGrid, List, Play, Sparkles } from "lucide";
import { fmtHuman, fmtTok, parseEpCode, posterUrl } from "../format";
import type { DrawerTab, MergedEpisode, ShowGroup } from "../types";
import { Icon } from "./Icon";
import { QuickBar } from "./QuickBar";

interface ProjectsViewProps {
  shows: ShowGroup[];
  onOpenDrawer: (imdbId: string, videoId?: string, tab?: DrawerTab) => void;
  onEnqueued: (msg: string) => void;
  onToast: (msg: string) => void;
}

type ShowFilter = "all" | "active" | "done" | "error";

function epChipLabel(ep: MergedEpisode, multiSeason: boolean): string {
  if (ep.mediaType === "movie" || ep.episode == null) return "Filme";
  if (multiSeason && ep.season != null) return `${ep.season}×${String(ep.episode).padStart(2, "0")}`;
  return String(ep.episode).padStart(2, "0");
}

function epChipClass(status: MergedEpisode["status"]): string {
  switch (status) {
    case "done":
      return "bg-emerald-500/12 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20 hover:border-emerald-400";
    case "running":
      return "bg-[#F5C451]/18 border-[#F5C451] text-[#F5C451] animate-pulse";
    case "error":
      return "bg-rose-500/15 border-rose-500/45 text-rose-300 hover:bg-rose-500/25";
    default:
      return "bg-[#121419] border-[#262A36] text-[#7D8596] hover:border-[#3A4052] hover:text-[#F1F2F4]";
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
        dot: "bg-[#F5C451] animate-pulse",
        text: `Traduzindo ${s.runningCount} · ${s.doneCount}/${s.episodes.length} prontos`,
      };
    }
    if (s.queuedCount > 0) {
      return {
        dot: "bg-[#F5C451]",
        text: `${s.queuedCount} na fila · ${s.doneCount}/${s.episodes.length} prontos`,
      };
    }
    if (s.errorCount > 0 && s.doneCount === 0) {
      return {
        dot: "bg-rose-500",
        text: `${s.errorCount} ${s.errorCount === 1 ? "erro" : "erros"}`,
      };
    }
    if (s.errorCount > 0) {
      return {
        dot: "bg-rose-500",
        text: `${s.doneCount}/${s.episodes.length} prontos · ${s.errorCount} com erro`,
      };
    }
    return {
      dot: "bg-emerald-400",
      text: `${s.doneCount}/${s.episodes.length} ${s.episodes.length === 1 ? "legenda pronta" : "legendas prontas"}`,
    };
  };

  return (
    <div class="flex-1 overflow-y-auto px-5 py-7 md:px-10 md:py-9">
      <div class="max-w-[1160px] mx-auto w-full">
        <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h2 class="text-[24px] font-semibold tracking-tight text-[#F1F2F4]">Catálogo</h2>
            <p class="text-[13px] text-[#8A91A0] mt-0.5">
              Séries e filmes com legendas traduzidas ou em andamento.
            </p>
          </div>
          <QuickBar onEnqueued={onEnqueued} onToast={onToast} />
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-[#222631]">
          <div class="flex items-center gap-3 text-[13px] text-[#8A91A0]">
            <span>
              {filtered.length} {filtered.length === 1 ? "título" : "títulos"}
            </span>
            <span class="text-[#343A4A]">|</span>
            <div class="inline-flex items-center gap-1">
              {(
                [
                  ["all", "Todos"],
                  ["active", "Traduzindo"],
                  ["done", "Prontos"],
                  ["error", "Com erro"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  class={`h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                    filter === id
                      ? "bg-[#222631] text-[#F1F2F4]"
                      : "text-[#8A91A0] hover:text-[#F1F2F4]"
                  }`}
                  onClick={() => setFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div
            class="inline-flex p-0.5 bg-[#0E0F12] border border-[#242833] rounded-lg"
            role="group"
            aria-label="Modo de visualização"
          >
            <button
              type="button"
              class={`w-7.5 h-6.5 rounded-md grid place-items-center cursor-pointer transition-colors ${
                viewMode === "grid"
                  ? "bg-[#222631] text-[#F1F2F4]"
                  : "text-[#8A91A0] hover:text-[#F1F2F4]"
              }`}
              title="Cards"
              onClick={() => setViewMode("grid")}
            >
              <Icon icon={LayoutGrid} size={14} />
            </button>
            <button
              type="button"
              class={`w-7.5 h-6.5 rounded-md grid place-items-center cursor-pointer transition-colors ${
                viewMode === "list"
                  ? "bg-[#222631] text-[#F1F2F4]"
                  : "text-[#8A91A0] hover:text-[#F1F2F4]"
              }`}
              title="Lista"
              onClick={() => setViewMode("list")}
            >
              <Icon icon={List} size={14} />
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div class="border border-dashed border-[#2F3443] rounded-xl px-6 py-14 text-center bg-[#121419]/60">
            <div class="w-10 h-10 rounded-xl bg-[#1A1D24] border border-[#262A36] grid place-items-center mx-auto mb-3 text-[#8A91A0]">
              <Icon icon={Film} size={18} />
            </div>
            <h3 class="text-[15px] font-semibold text-[#F1F2F4] mb-1">Nenhuma série por aqui ainda</h3>
            <p class="text-[13px] text-[#8A91A0] max-w-md mx-auto">
              Cole o link do Stremio com Ctrl+V em qualquer lugar ou busque pelo nome na barra lá
              em cima.
            </p>
          </div>
        ) : viewMode === "grid" ? (
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filtered.map((show) => {
              const st = statusMeta(show);
              const multiSeason = new Set(show.episodes.map((e) => e.season)).size > 1;
              const visibleEps = show.episodes.slice(0, 24);
              const extraCount = show.episodes.length - visibleEps.length;
              const stremioUrl = `stremio:///detail/${show.mediaType}/${encodeURIComponent(show.imdbId)}`;
              const pctDone =
                show.episodes.length > 0
                  ? Math.round((show.doneCount / show.episodes.length) * 100)
                  : 0;

              return (
                <article
                  key={show.imdbId}
                  class="bg-[#181A20] hover:bg-[#1C1F27] border border-[#262A36] hover:border-[#363C4D] rounded-xl p-4 flex flex-col gap-3.5 cursor-pointer transition-colors"
                  onClick={() => onOpenDrawer(show.imdbId, undefined, "episodes")}
                >
                  <div class="flex gap-3.5 items-start">
                    <div class="w-[64px] h-[94px] rounded-lg overflow-hidden bg-[#101216] border border-[#262A36] shrink-0 grid place-items-center text-[#4B5263]">
                      <img
                        class="w-full h-full object-cover"
                        src={posterUrl(show.imdbId)}
                        alt=""
                        onError={(e: Event) => {
                          (e.currentTarget as HTMLImageElement).style.display = "none";
                        }}
                      />
                    </div>

                    <div class="flex-1 min-w-0">
                      <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                          <h3 class="text-[15.5px] font-semibold tracking-tight text-[#F1F2F4] truncate">
                            {show.title}
                          </h3>
                          <div class="inline-flex items-center gap-2 text-xs text-[#8A91A0] mt-1">
                            <span class={`w-2 h-2 rounded-full shrink-0 ${st.dot}`} />
                            <span>{st.text}</span>
                          </div>
                        </div>

                        <a
                          class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-[#222631] hover:bg-[#F5C451] text-[#F1F2F4] hover:text-[#111318] text-xs font-medium shrink-0 transition-colors"
                          href={stremioUrl}
                          title="Abrir no Stremio"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Icon icon={Play} size={12} />
                          Assistir
                        </a>
                      </div>

                      <div class="mt-3">
                        <div class="flex items-center justify-between text-[11.5px] text-[#7D8596] mb-1.5">
                          <span class="font-mono">{pctDone}% concluído</span>
                          <span class="inline-flex items-center gap-3 font-mono">
                            {show.avgMs != null && (
                              <span class="inline-flex items-center gap-1">
                                <Icon icon={Clock} size={11} />
                                {fmtHuman(show.avgMs)}/ep
                              </span>
                            )}
                            {show.totalTokens > 0 && (
                              <span class="inline-flex items-center gap-1">
                                <Icon icon={Sparkles} size={11} />
                                {fmtTok(show.totalTokens)}
                              </span>
                            )}
                          </span>
                        </div>
                        <div class="h-1.5 w-full rounded-full bg-[#101216] overflow-hidden border border-[#242833]">
                          <div
                            class={`h-full transition-all ${
                              show.errorCount > 0 && show.doneCount === 0
                                ? "bg-rose-500"
                                : show.runningCount > 0
                                  ? "bg-[#F5C451]"
                                  : "bg-emerald-400"
                            }`}
                            style={{ width: `${Math.max(pctDone, show.runningCount > 0 ? 8 : 0)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Episode strip */}
                  <div class="pt-3 border-t border-[#222631] flex flex-wrap gap-1.5">
                    {visibleEps.map((ep) => (
                      <button
                        key={ep.videoId}
                        type="button"
                        class={`h-7 min-w-[34px] px-2 rounded-md border font-mono text-[11.5px] font-medium cursor-pointer transition-colors ${epChipClass(
                          ep.status
                        )}`}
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
                        {epChipLabel(ep, multiSeason)}
                      </button>
                    ))}
                    {extraCount > 0 && (
                      <span class="h-7 px-2 rounded-md border border-dashed border-[#2C3140] font-mono text-[11.5px] text-[#6B7280] inline-flex items-center">
                        +{extraCount}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div class="border border-[#262A36] rounded-xl overflow-hidden bg-[#181A20]">
            <div class="grid grid-cols-[minmax(0,1.5fr)_150px_auto] md:grid-cols-[minmax(0,1.5fr)_160px_120px_90px_100px_96px] items-center gap-3.5 px-4 h-9 text-xs font-medium text-[#6B7280] border-b border-[#262A36] bg-[#121419]">
              <span>Título</span>
              <span>Status</span>
              <span class="hidden md:block">Episódios</span>
              <span class="hidden md:block text-right">Média</span>
              <span class="hidden md:block text-right">Tokens</span>
              <span class="text-right">Ação</span>
            </div>

            {filtered.map((show) => {
              const st = statusMeta(show);
              const stremioUrl = `stremio:///detail/${show.mediaType}/${encodeURIComponent(show.imdbId)}`;
              return (
                <div
                  key={show.imdbId}
                  class="grid grid-cols-[minmax(0,1.5fr)_150px_auto] md:grid-cols-[minmax(0,1.5fr)_160px_120px_90px_100px_96px] items-center gap-3.5 px-4 py-2.5 border-b border-[#222631] last:border-b-0 hover:bg-[#1E212A] cursor-pointer transition-colors"
                  onClick={() => onOpenDrawer(show.imdbId, undefined, "episodes")}
                >
                  <div class="flex items-center gap-3 min-w-0">
                    <img
                      class="w-7 h-10 rounded object-cover bg-[#101216] border border-[#262A36] shrink-0"
                      src={posterUrl(show.imdbId)}
                      alt=""
                      onError={(e: Event) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />
                    <div class="min-w-0">
                      <div class="text-[13.5px] font-medium text-[#F1F2F4] truncate">{show.title}</div>
                      <div class="font-mono text-xs text-[#6B7280] truncate">{show.imdbId}</div>
                    </div>
                  </div>

                  <span class="inline-flex items-center gap-2 text-xs text-[#8A91A0] truncate">
                    <span class={`w-2 h-2 rounded-full shrink-0 ${st.dot}`} />
                    <span class="truncate">
                      {show.runningCount > 0
                        ? "Traduzindo"
                        : show.errorCount > 0
                          ? `${show.errorCount} com erro`
                          : "Pronto"}
                    </span>
                  </span>

                  <span class="hidden md:block font-mono text-xs text-[#8A91A0]">
                    {show.doneCount}/{show.episodes.length}
                  </span>

                  <span class="hidden md:block font-mono text-xs text-[#8A91A0] text-right">
                    {fmtHuman(show.avgMs)}
                  </span>

                  <span class="hidden md:block font-mono text-xs text-[#8A91A0] text-right">
                    {show.totalTokens > 0 ? fmtTok(show.totalTokens) : "—"}
                  </span>

                  <div class="text-right" onClick={(e) => e.stopPropagation()}>
                    <a
                      class="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-[#222631] hover:bg-[#F5C451] text-[#F1F2F4] hover:text-[#111318] text-xs font-medium transition-colors"
                      href={stremioUrl}
                    >
                      <Icon icon={Play} size={11} />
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
