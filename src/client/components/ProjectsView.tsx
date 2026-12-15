import { useMemo, useState, type FC } from "hono/jsx/dom";
import { AlertCircle, Check, Film, Loader2, Play } from "lucide";
import { posterUrl } from "../format";
import type { DrawerTab, ShowGroup } from "../types";
import { Icon } from "./Icon";

interface ProjectsViewProps {
  shows: ShowGroup[];
  onOpenDrawer: (imdbId: string, videoId?: string, tab?: DrawerTab) => void;
}

type ShowFilter = "all" | "active" | "done" | "error";
type SortMode = "recent" | "az" | "za";

export const ProjectsView: FC<ProjectsViewProps> = ({ shows, onOpenDrawer }) => {
  const [filter, setFilter] = useState<ShowFilter>("all");
  const [sort, setSort] = useState<SortMode>("recent");

  const visibleShows = useMemo(() => {
    let list = shows;
    if (filter === "active") list = shows.filter((s) => s.runningCount + s.queuedCount > 0);
    else if (filter === "done") list = shows.filter((s) => s.doneCount > 0 && s.runningCount === 0);
    else if (filter === "error") list = shows.filter((s) => s.errorCount > 0);

    const copy = list.slice();
    if (sort === "az") copy.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === "za") copy.sort((a, b) => b.title.localeCompare(a.title));
    return copy;
  }, [shows, filter, sort]);

  return (
    <div class="flex-1 overflow-y-auto px-5 md:px-10 pt-2 pb-14">
      <div class="max-w-[1440px] mx-auto w-full">
        {/* Stremio-style pill filter & sort row */}
        <div class="flex flex-wrap items-center gap-2 mb-7">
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
              class={`h-8 px-4 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                filter === id
                  ? "bg-[#7B5BF5] text-white"
                  : "text-[#9895B3] hover:text-white hover:bg-white/[0.06]"
              }`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}

          <span class="w-px h-4 bg-white/[0.1] mx-1.5" />

          {(
            [
              ["recent", "Recentes"],
              ["az", "A-Z"],
              ["za", "Z-A"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              class={`h-8 px-3 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                sort === id
                  ? "bg-white/[0.1] text-white"
                  : "text-[#8A87A6] hover:text-white hover:bg-white/[0.05]"
              }`}
              onClick={() => setSort(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {visibleShows.length === 0 ? (
          <div class="border border-dashed border-white/[0.12] rounded-2xl px-6 py-20 text-center bg-white/[0.02]">
            <div class="w-12 h-12 rounded-2xl bg-white/[0.05] grid place-items-center mx-auto mb-3.5 text-[#8A87A6]">
              <Icon icon={Film} size={22} />
            </div>
            <h3 class="text-[15px] font-semibold text-white mb-1">Sua biblioteca está vazia</h3>
            <p class="text-[13.5px] text-[#9895B3] max-w-md mx-auto">
              Cole o link de qualquer série ou filme do Stremio com <kbd class="font-mono text-white">Ctrl+V</kbd> ou busque pelo nome lá em cima.
            </p>
          </div>
        ) : (
          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-x-5 gap-y-7">
            {visibleShows.map((show) => {
              const total = show.episodes.length;
              const pct = total > 0 ? Math.round((show.doneCount / total) * 100) : 0;
              const isAllDone = total > 0 && show.doneCount === total && show.runningCount === 0 && show.errorCount === 0;
              const isActive = show.runningCount + show.queuedCount > 0;
              const hasErr = show.errorCount > 0;
              const stremioUrl = `stremio:///detail/${show.mediaType}/${encodeURIComponent(show.imdbId)}`;

              return (
                <article
                  key={show.imdbId}
                  class="group flex flex-col cursor-pointer"
                  onClick={() => onOpenDrawer(show.imdbId, undefined, isActive || hasErr ? "console" : "episodes")}
                >
                  <div class="relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-[#171526] ring-1 ring-white/[0.08] group-hover:ring-2 group-hover:ring-[#7B5BF5] transition-all duration-150 group-hover:-translate-y-0.5 shadow-lg shadow-black/40">
                    <img
                      class="w-full h-full object-cover"
                      src={posterUrl(show.imdbId)}
                      alt={show.title}
                      loading="lazy"
                      onError={(e: Event) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />

                    {/* Subtle top-left status badge (just like Stremio's corner badge) */}
                    {isAllDone && (
                      <div
                        class="absolute top-2 left-2 w-6 h-6 rounded-full bg-[#F5C451] text-[#111018] grid place-items-center shadow-md"
                        title={`${show.doneCount}/${total} legendas prontas`}
                      >
                        <Icon icon={Check} size={13} strokeWidth={3} />
                      </div>
                    )}

                    {isActive && (
                      <div class="absolute top-2 left-2 inline-flex items-center gap-1 h-6 px-2 rounded-full bg-[#0B0A14]/85 backdrop-blur-sm border border-[#7B5BF5]/60 text-white font-mono text-[11px] font-semibold">
                        <Icon icon={Loader2} size={11} class="text-[#9B82FF] animate-spin" />
                        {show.doneCount}/{total}
                      </div>
                    )}

                    {!isActive && hasErr && (
                      <div class="absolute top-2 left-2 inline-flex items-center gap-1 h-6 px-2 rounded-full bg-[#0B0A14]/85 backdrop-blur-sm border border-rose-500/60 text-rose-300 font-mono text-[11px] font-semibold">
                        <Icon icon={AlertCircle} size={11} class="text-rose-400" />
                        {show.errorCount}
                      </div>
                    )}

                    {/* Episode count pill on hover or partial completion */}
                    {!isActive && !isAllDone && show.doneCount > 0 && (
                      <div class="absolute top-2 right-2 h-6 px-2 rounded-full bg-[#0B0A14]/80 backdrop-blur-sm text-[#E5E3F2] font-mono text-[11px] grid place-items-center">
                        {show.doneCount}/{total}
                      </div>
                    )}

                    {/* Hover play button */}
                    <a
                      href={stremioUrl}
                      title="Abrir no Stremio"
                      onClick={(e) => e.stopPropagation()}
                      class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-between p-2.5"
                    >
                      <span class="font-mono text-[11px] text-white/85">
                        {show.doneCount}/{total} eps
                      </span>
                      <span class="w-8 h-8 rounded-full bg-[#7B5BF5] hover:bg-[#8E72F7] text-white grid place-items-center shadow-md">
                        <Icon icon={Play} size={13} strokeWidth={2.5} />
                      </span>
                    </a>

                    {/* Thin bottom progress line when translating or partially translated */}
                    {(isActive || (pct > 0 && pct < 100)) && (
                      <div class="absolute inset-x-0 bottom-0 h-1 bg-black/60">
                        <div
                          class={`h-full ${isActive ? "bg-[#7B5BF5]" : "bg-[#F5C451]"}`}
                          style={{ width: `${Math.max(pct, isActive ? 10 : 0)}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <h3 class="mt-2.5 text-[13px] font-medium text-[#E8E6F3] group-hover:text-white text-center leading-snug line-clamp-2 px-0.5">
                    {show.title}
                  </h3>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
