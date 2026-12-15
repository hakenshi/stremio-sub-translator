import { useMemo, useState, type FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import { AlertCircle, Check, Film, Loader2, Play } from "lucide";
import { posterUrl } from "../format";
import { emptyBox, numCls, pillBtn, pillBtnActive, pillBtnSecondary, spinCls } from "../styles";
import type { DrawerTab, ShowGroup } from "../types";
import { Icon } from "./Icon";

const scrollArea = css`
  flex: 1;
  overflow-y: auto;
  padding: 8px 40px 56px;
  @media (max-width: 768px) {
    padding: 8px 20px 48px;
  }
`;

const container = css`
  max-width: 1440px;
  margin: 0 auto;
  width: 100%;
`;

const filterBar = css`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 28px;
`;

const dividerV = css`
  width: 1px;
  height: 16px;
  background: var(--border);
  margin: 0 8px;
`;

const posterGrid = css`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
  gap: 28px 20px;
`;

const cardCls = css`
  display: flex;
  flex-direction: column;
  cursor: pointer;
`;

const posterFrame = css`
  position: relative;
  aspect-ratio: 2 / 3;
  width: 100%;
  border-radius: 12px;
  overflow: hidden;
  background: var(--elevated);
  border: 1px solid var(--border);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  transition: transform 140ms ease, border-color 140ms ease;
  &:hover {
    transform: translateY(-2px);
    border-color: #71717a;
  }
  &:hover .poster-hover-overlay {
    opacity: 1;
  }
`;

const posterImg = css`
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
`;

const cornerCheck = css`
  position: absolute;
  top: 8px;
  left: 8px;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: rgba(244, 244, 245, 0.95);
  color: var(--bg);
  display: grid;
  place-items: center;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
`;

const cornerPill = css`
  position: absolute;
  top: 8px;
  left: 8px;
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  background: rgba(9, 9, 11, 0.86);
  backdrop-filter: blur(4px);
  border: 1px solid var(--border-hi);
  color: var(--ink);
  font-size: 11px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 4px;
`;

const cornerErr = css`
  border-color: rgba(185, 74, 74, 0.65);
  color: #e08a8a;
`;

const cornerRightPill = css`
  position: absolute;
  top: 8px;
  right: 8px;
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  background: rgba(9, 9, 11, 0.8);
  color: #e4e4e7;
  font-size: 11px;
  display: grid;
  place-items: center;
`;

const hoverOverlay = css`
  pointer-events: none;
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.82), rgba(0, 0, 0, 0.14) 55%, transparent);
  opacity: 0;
  transition: opacity 140ms ease;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  padding: 10px;
`;

const playBubble = css`
  pointer-events: auto;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--bg);
  display: grid;
  place-items: center;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
  &:hover {
    background: #ffffff;
  }
`;

const progTrack = css`
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 4px;
  background: rgba(0, 0, 0, 0.7);
`;

const progFill = css`
  height: 100%;
  background: #e4e4e7;
`;

const titleCls = css`
  margin: 10px 0 0;
  font-size: 13px;
  font-weight: 500;
  color: #d4d4d8;
  text-align: center;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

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
    <div class={scrollArea}>
      <div class={container}>
        <div class={filterBar}>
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
              class={cx(pillBtn, filter === id && pillBtnActive)}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}

          <span class={dividerV} />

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
              class={cx(pillBtn, sort === id && pillBtnSecondary)}
              onClick={() => setSort(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {visibleShows.length === 0 ? (
          <div class={emptyBox}>
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "12px",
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
            <h3 style={{ margin: "0 0 6px", fontSize: "15px", fontWeight: 600, color: "var(--ink)" }}>
              Sua biblioteca está vazia
            </h3>
            <p style={{ margin: "0 auto", fontSize: "13px", maxWidth: "42ch" }}>
              Cole o link de qualquer série ou filme do Stremio com Ctrl+V ou busque pelo nome lá
              em cima.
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

              return (
                <article
                  key={show.imdbId}
                  class={cardCls}
                  onClick={() =>
                    onOpenDrawer(show.imdbId, undefined, isActive || hasErr ? "console" : "episodes")
                  }
                >
                  <div class={posterFrame}>
                    <img
                      class={posterImg}
                      src={posterUrl(show.imdbId)}
                      alt={show.title}
                      loading="lazy"
                      onError={(e: Event) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />

                    {isAllDone && (
                      <div
                        class={cornerCheck}
                        title={`${show.doneCount}/${total} legendas prontas`}
                      >
                        <Icon icon={Check} size={13} strokeWidth={2.8} />
                      </div>
                    )}

                    {isActive && (
                      <div class={cx(cornerPill, numCls)}>
                        <Icon icon={Loader2} size={11} class={spinCls} />
                        {show.doneCount}/{total}
                      </div>
                    )}

                    {!isActive && hasErr && (
                      <div class={cx(cornerPill, cornerErr, numCls)}>
                        <Icon icon={AlertCircle} size={11} />
                        {show.errorCount}
                      </div>
                    )}

                    {!isActive && !isAllDone && show.doneCount > 0 && (
                      <div class={cx(cornerRightPill, numCls)}>
                        {show.doneCount}/{total}
                      </div>
                    )}

                    <div class={cx("poster-hover-overlay", hoverOverlay)}>
                      <span class={numCls} style={{ fontSize: "11px", color: "#d4d4d8" }}>
                        {show.doneCount}/{total} eps
                      </span>
                      <a
                        href={stremioUrl}
                        title="Abrir no Stremio"
                        onClick={(e) => e.stopPropagation()}
                        class={playBubble}
                      >
                        <Icon icon={Play} size={13} strokeWidth={2.5} />
                      </a>
                    </div>

                    {(isActive || (pct > 0 && pct < 100)) && (
                      <div class={progTrack}>
                        <div class={progFill} style={{ width: `${Math.max(pct, isActive ? 10 : 0)}%` }} />
                      </div>
                    )}
                  </div>

                  <h3 class={titleCls}>{show.title}</h3>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
