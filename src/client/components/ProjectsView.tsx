import { useMemo, useState, type FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import { AlertCircle, Film, Loader2, Play } from "lucide";
import { posterUrl } from "../format";
import {
  dotCls,
  dotDone,
  dotErr,
  dotRunning,
  emptyBox,
  numCls,
  segItem,
  segItemActive,
  segTrack,
  spinCls,
} from "../styles";
import type { DrawerTab, JobRecord, ShowGroup } from "../types";
import { Icon } from "./Icon";

const scrollArea = css`
  flex: 1;
  overflow-y: auto;
  padding: 28px 40px 64px;
  @media (max-width: 768px) {
    padding: 20px 18px 48px;
  }
`;

const container = css`
  max-width: 1360px;
  margin: 0 auto;
  width: 100%;
`;

const headRow = css`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 28px;
`;

const controlsRow = css`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
`;

const liveBanner = css`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  padding: 11px 16px;
  margin-bottom: 24px;
  border-radius: 10px;
  border: 1px solid var(--border-hi);
  background: var(--surface);
  color: var(--ink);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: border-color 120ms ease, background 120ms ease;
  &:hover {
    background: var(--elevated);
    border-color: var(--accent);
  }
`;

const posterGrid = css`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(182px, 1fr));
  gap: 32px 22px;
  @media (max-width: 640px) {
    grid-template-columns: repeat(auto-fill, minmax(144px, 1fr));
    gap: 24px 14px;
  }
`;

const cardCls = css`
  display: flex;
  flex-direction: column;
  cursor: pointer;
  &:hover .poster-frame {
    border-color: var(--border-hi);
  }
  &:hover .poster-hover-overlay {
    opacity: 1;
  }
  &:hover .poster-title {
    color: #ffffff;
  }
`;

const posterFrame = css`
  position: relative;
  aspect-ratio: 2 / 3;
  width: 100%;
  border-radius: 10px;
  overflow: hidden;
  background: var(--surface);
  border: 1px solid var(--border);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.06),
    0 12px 28px rgba(0, 0, 0, 0.42);
  transition: border-color 140ms ease;
`;

const posterImg = css`
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
`;

const statusPill = css`
  position: absolute;
  top: 9px;
  left: 9px;
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  background: rgba(11, 10, 9, 0.86);
  backdrop-filter: blur(6px);
  border: 1px solid var(--border-hi);
  color: var(--ink);
  font-size: 11.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 5px;
`;

const statusPillErr = css`
  border-color: rgba(190, 90, 90, 0.6);
  color: var(--err-text);
`;

const hoverOverlay = css`
  pointer-events: none;
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(7, 6, 6, 0.88) 0%,
    rgba(7, 6, 6, 0.16) 45%,
    transparent 100%
  );
  opacity: 0;
  transition: opacity 150ms ease;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  padding: 11px;
`;

const playBubble = css`
  pointer-events: auto;
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  background: var(--ink);
  color: var(--bg);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.55);
  transition: background 120ms ease;
  &:hover {
    background: #ffffff;
  }
`;

const progTrack = css`
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: rgba(7, 6, 6, 0.78);
`;

const progFill = css`
  height: 100%;
  background: var(--accent);
`;

const titleCls = css`
  margin: 11px 0 0;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink);
  line-height: 1.35;
  letter-spacing: -0.01em;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  transition: color 120ms ease;
`;

const metaCaption = css`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  font-size: 12px;
  color: var(--muted);
`;

interface ProjectsViewProps {
  shows: ShowGroup[];
  jobs: JobRecord[];
  onOpenDrawer: (imdbId: string, videoId?: string, tab?: DrawerTab) => void;
  onOpenQueue: () => void;
}

type ShowFilter = "all" | "active" | "done" | "error";
type SortMode = "recent" | "az";

export const ProjectsView: FC<ProjectsViewProps> = ({
  shows,
  jobs,
  onOpenDrawer,
  onOpenQueue,
}) => {
  const [filter, setFilter] = useState<ShowFilter>("all");
  const [sort, setSort] = useState<SortMode>("recent");

  const activeJobs = jobs.filter((j) => j.status === "running" || j.status === "queued");
  const runningJobs = jobs.filter((j) => j.status === "running");
  const errorJobs = jobs.filter((j) => j.status === "error");

  const visibleShows = useMemo(() => {
    let list = shows;
    if (filter === "active") list = shows.filter((s) => s.runningCount + s.queuedCount > 0);
    else if (filter === "done") list = shows.filter((s) => s.doneCount > 0 && s.runningCount === 0);
    else if (filter === "error") list = shows.filter((s) => s.errorCount > 0);

    const copy = list.slice();
    if (sort === "az") copy.sort((a, b) => a.title.localeCompare(b.title));
    return copy;
  }, [shows, filter, sort]);

  return (
    <div class={scrollArea}>
      <div class={container}>
        <div class={headRow}>
          <div style={{ display: "flex", alignItems: "baseline", gap: "10px" }}>
            <h1
              style={{
                margin: 0,
                fontSize: "22px",
                fontWeight: 600,
                letterSpacing: "-0.025em",
                lineHeight: 1.2,
              }}
            >
              Biblioteca
            </h1>
            {shows.length > 0 && (
              <span class={numCls} style={{ fontSize: "13px", color: "var(--subtle)" }}>
                {shows.length} {shows.length === 1 ? "título" : "títulos"}
              </span>
            )}
          </div>

          <div class={controlsRow}>
            <div class={segTrack}>
              {(
                [
                  ["all", "Todos"],
                  ["active", "Traduzindo"],
                  ["done", "Prontos"],
                  ["error", "Erros"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  class={cx(segItem, filter === id && segItemActive)}
                  onClick={() => setFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div class={segTrack}>
              {(
                [
                  ["recent", "Recentes"],
                  ["az", "A–Z"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  class={cx(segItem, sort === id && segItemActive)}
                  onClick={() => setSort(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {(activeJobs.length > 0 || errorJobs.length > 0) && (
          <button type="button" class={liveBanner} onClick={onOpenQueue}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
              <span
                class={cx(dotCls, activeJobs.length > 0 ? dotRunning : dotErr)}
              />
              <span class={numCls} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {activeJobs.length > 0
                  ? `${runningJobs.length} traduzindo agora${activeJobs.length > runningJobs.length ? `, ${activeJobs.length - runningJobs.length} aguardando` : ""}`
                  : `${errorJobs.length} ${errorJobs.length === 1 ? "episódio falhou" : "episódios falharam"} na última tradução`}
              </span>
            </div>
            <span style={{ fontSize: "12.5px", color: "var(--muted)", flexShrink: 0 }}>
              Ver fila
            </span>
          </button>
        )}

        {visibleShows.length === 0 ? (
          <div class={emptyBox}>
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "10px",
                background: "var(--elevated)",
                border: "1px solid var(--border)",
                display: "grid",
                placeItems: "center",
                margin: "0 auto 14px",
                color: "var(--subtle)",
              }}
            >
              <Icon icon={Film} size={20} />
            </div>
            <h2 style={{ margin: "0 0 6px", fontSize: "15px", fontWeight: 600, color: "var(--ink)" }}>
              {shows.length === 0 ? "Nenhuma legenda na biblioteca" : "Nenhum título neste filtro"}
            </h2>
            <p style={{ margin: "0 auto", fontSize: "13px", maxWidth: "44ch", color: "var(--muted)" }}>
              {shows.length === 0
                ? "Cole o link de uma série ou filme do Stremio com Ctrl+V ou pesquise pelo nome na barra acima."
                : "Limpe o filtro para ver todos os títulos salvos."}
            </p>
          </div>
        ) : (
          <div class={posterGrid}>
            {visibleShows.map((show) => {
              const total = show.episodes.length;
              const pct = total > 0 ? Math.round((show.doneCount / total) * 100) : 0;
              const isAllDone =
                total > 0 && show.doneCount === total && show.runningCount === 0 && show.errorCount === 0;
              const isActive = show.runningCount + show.queuedCount > 0;
              const hasErr = show.errorCount > 0;
              const stremioUrl = `stremio:///detail/${show.mediaType}/${encodeURIComponent(show.imdbId)}`;

              const captionText =
                show.mediaType === "movie"
                  ? isAllDone
                    ? "Filme pronto"
                    : isActive
                      ? "Traduzindo filme"
                      : hasErr
                        ? "Erro na tradução"
                        : "Filme"
                  : isAllDone
                    ? `${show.doneCount} ${show.doneCount === 1 ? "episódio pronto" : "episódios prontos"}`
                    : `${show.doneCount} de ${total} prontos`;

              return (
                <article
                  key={show.imdbId}
                  class={cardCls}
                  onClick={() =>
                    onOpenDrawer(show.imdbId, undefined, isActive || hasErr ? "console" : "episodes")
                  }
                >
                  <div class={cx("poster-frame", posterFrame)}>
                    <img
                      class={posterImg}
                      src={posterUrl(show.imdbId)}
                      alt={show.title}
                      loading="lazy"
                      onError={(e: Event) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />

                    {isActive && (
                      <div class={cx(statusPill, numCls)}>
                        <Icon icon={Loader2} size={11} class={spinCls} />
                        {show.doneCount}/{total}
                      </div>
                    )}

                    {!isActive && hasErr && (
                      <div class={cx(statusPill, statusPillErr, numCls)}>
                        <Icon icon={AlertCircle} size={11} />
                        {show.errorCount} {show.errorCount === 1 ? "erro" : "erros"}
                      </div>
                    )}

                    <div class={cx("poster-hover-overlay", hoverOverlay)}>
                      <a
                        href={stremioUrl}
                        title="Abrir no Stremio"
                        onClick={(e) => e.stopPropagation()}
                        class={playBubble}
                      >
                        <Icon icon={Play} size={11} strokeWidth={2.6} />
                        Assistir
                      </a>
                    </div>

                    {(isActive || (pct > 0 && pct < 100)) && (
                      <div class={progTrack}>
                        <div class={progFill} style={{ width: `${Math.max(pct, isActive ? 10 : 0)}%` }} />
                      </div>
                    )}
                  </div>

                  <h3 class={cx("poster-title", titleCls)}>{show.title}</h3>
                  <div class={cx(metaCaption, numCls)}>
                    <span
                      class={cx(
                        dotCls,
                        isAllDone && dotDone,
                        isActive && dotRunning,
                        !isActive && hasErr && dotErr
                      )}
                    />
                    <span>{captionText}</span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
