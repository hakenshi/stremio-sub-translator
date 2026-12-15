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
        <div class="flex flex-wrap items-center gap-1.5 mb-7">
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
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
              }`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}

          <span class="w-px h-4 bg-zinc-800 mx-2" />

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
                  ? "bg-zinc-800 text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900"
              }`}
              onClick={() => setSort(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {visibleShows.length === 0 ? (
          <div class="border border-dashed border-zinc-800 rounded-2xl px-6 py-20 text-center bg-zinc-950/40">
            <div class="w-11 h-11 rounded-xl bg-zinc-900 border border-zinc-800 grid place-items-center mx-auto mb-3.5 text-zinc-500">
              <Icon icon={Film} size={20} />
            </div>
            <h3 class="text-[15px] font-semibold text-zinc-200 mb-1">Sua biblioteca está vazia</h3>
            <p class="text-[13px] text-zinc-500 max-w-md mx-auto">
              Cole o link de qualquer série ou filme do Stremio com{" "}
              <kbd class="tabular-nums text-zinc-300">Ctrl+V</kbd> ou busque pelo nome lá em cima.
            </p>
          </div>
        ) : (
          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-x-5 gap-y-7">
            {visibleShows.map((show) => {
              const total = show.episodes.length;
              const pct = total > 0 ? Math.round((show.doneCount / total) * 100) : 0;
              const isAllDone =
                total > 0 && show.doneCount === total && show.runningCount === 0 && show.errorCount === 0;
              const isActive = show.runningCount + show.queuedCount > 0;
              const hasErr = show.errorCount > 0;
              const stremioUrl = `stremio:///detail/${show.mediaType}/${encodeURIComponent(show.imdbId)}`;

              return (
                <article
                  key={show.imdbId}
                  class="group flex flex-col cursor-pointer"
                  onClick={() =>
                    onOpenDrawer(show.imdbId, undefined, isActive || hasErr ? "console" : "episodes")
                  }
                >
                  <div class="relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-zinc-900 ring-1 ring-zinc-800 group-hover:ring-zinc-400 transition-all duration-150 group-hover:-translate-y-0.5 shadow-lg shadow-black/50">
                    <img
                      class="w-full h-full object-cover"
                      src={posterUrl(show.imdbId)}
                      alt={show.title}
                      loading="lazy"
                      onError={(e: Event) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />

                    {isAllDone && (
                      <div
                        class="absolute top-2 left-2 w-6 h-6 rounded-full bg-zinc-100/95 text-zinc-950 grid place-items-center shadow"
                        title={`${show.doneCount}/${total} legendas prontas`}
                      >
                        <Icon icon={Check} size={13} strokeWidth={2.8} />
                      </div>
                    )}

                    {isActive && (
                      <div class="absolute top-2 left-2 inline-flex items-center gap-1 h-6 px-2 rounded-full bg-zinc-950/85 backdrop-blur-sm border border-zinc-700 text-zinc-100 tabular-nums text-[11px] font-medium">
                        <Icon icon={Loader2} size={11} class="text-zinc-300 animate-spin" />
                        {show.doneCount}/{total}
                      </div>
                    )}

                    {!isActive && hasErr && (
                      <div class="absolute top-2 left-2 inline-flex items-center gap-1 h-6 px-2 rounded-full bg-zinc-950/85 backdrop-blur-sm border border-[#B94A4A]/60 text-[#E08A8A] tabular-nums text-[11px] font-medium">
                        <Icon icon={AlertCircle} size={11} class="text-[#C86464]" />
                        {show.errorCount}
                      </div>
                    )}

                    {!isActive && !isAllDone && show.doneCount > 0 && (
                      <div class="absolute top-2 right-2 h-6 px-2 rounded-full bg-zinc-950/80 backdrop-blur-sm text-zinc-200 tabular-nums text-[11px] grid place-items-center">
                        {show.doneCount}/{total}
                      </div>
                    )}

                    <div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-between p-2.5">
                      <span class="tabular-nums text-[11px] text-zinc-300">
                        {show.doneCount}/{total} eps
                      </span>
                      <a
                        href={stremioUrl}
                        title="Abrir no Stremio"
                        onClick={(e) => e.stopPropagation()}
                        class="pointer-events-auto w-8 h-8 rounded-full bg-zinc-100 hover:bg-white text-zinc-950 grid place-items-center shadow-md"
                      >
                        <Icon icon={Play} size={13} strokeWidth={2.5} />
                      </a>
                    </div>

                    {(isActive || (pct > 0 && pct < 100)) && (
                      <div class="absolute inset-x-0 bottom-0 h-1 bg-black/70">
                        <div
                          class="h-full bg-zinc-200"
                          style={{ width: `${Math.max(pct, isActive ? 10 : 0)}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <h3 class="mt-2.5 text-[13px] font-medium text-zinc-300 group-hover:text-white text-center leading-snug line-clamp-2 px-0.5">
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
