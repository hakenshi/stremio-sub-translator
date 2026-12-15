import { useEffect, useMemo, useState, type FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import {
  ArrowLeft,
  BarChart3,
  Captions,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Play,
  RotateCcw,
  Search,
  Terminal,
  Trash2,
  X,
} from "lucide";
import {
  backdropUrl,
  fmtClock,
  fmtHuman,
  fmtTok,
  fmtTs,
  parseEpCode,
  parseJsonArr,
  parseSrtPreview,
  type PreviewCue,
} from "../format";
import {
  dotCls,
  dotDone,
  dotErr,
  dotRunning,
  iconBtn,
  numCls,
  pillBtn,
  pillBtnActive,
  pillBtnDanger,
  pillBtnSecondary,
} from "../styles";
import type { LogEntry, MergedEpisode, RequestLog, ShowGroup } from "../types";
import { Icon } from "./Icon";
import { TokenBar } from "./TokenBar";

export type EpisodeTab = "subtitle" | "console" | "metrics";

interface CinemetaDetail {
  year?: string;
  description?: string;
  genres?: string[];
  episodes?: Array<{
    id: string;
    season: number;
    episode: number;
    title?: string;
    thumbnail?: string;
  }>;
}

const rootWrap = css`
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg);
`;

const heroCls = css`
  position: relative;
  flex-shrink: 0;
  overflow: hidden;
  border-bottom: 1px solid rgba(39, 39, 42, 0.85);
`;

const heroImg = css`
  pointer-events: none;
  position: absolute;
  right: 0;
  top: 0;
  height: 100%;
  width: 68%;
  object-fit: cover;
  object-position: center;
  opacity: 0.35;
  @media (max-width: 768px) {
    width: 100%;
  }
`;

const heroScrimH = css`
  pointer-events: none;
  position: absolute;
  inset: 0;
  background: linear-gradient(to right, #09090b 0%, rgba(9, 9, 11, 0.78) 48%, rgba(9, 9, 11, 0.2) 100%);
`;

const heroScrimV = css`
  pointer-events: none;
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, #09090b 0%, transparent 65%, rgba(9, 9, 11, 0.35) 100%);
`;

const heroInner = css`
  position: relative;
  padding: 20px 44px 28px;
  @media (max-width: 768px) {
    padding: 16px 20px 24px;
  }
`;

const backBtn = css`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  cursor: pointer;
  padding: 0;
  margin-bottom: 18px;
  &:hover {
    color: var(--ink);
  }
`;

const splitGrid = css`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 460px minmax(0, 1fr);
  @media (max-width: 1024px) {
    grid-template-columns: 1fr;
    overflow-y: auto;
  }
`;

const leftCol = css`
  overflow-y: auto;
  padding: 20px 36px;
  border-right: 1px solid rgba(39, 39, 42, 0.85);
  @media (max-width: 1024px) {
    border-right: 0;
    border-bottom: 1px solid rgba(39, 39, 42, 0.85);
    padding: 16px 20px;
  }
`;

const epItem = css`
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 8px;
  border-radius: 12px;
  cursor: pointer;
  transition: background 110ms ease;
  &:hover {
    background: rgba(24, 24, 27, 0.65);
  }
  &:hover .ep-play-mask {
    opacity: 1;
  }
`;

const epItemSelected = css`
  background: var(--elevated);
  box-shadow: inset 0 0 0 1px rgba(63, 63, 70, 0.85);
`;

const thumbBox = css`
  position: relative;
  width: 108px;
  height: 61px;
  border-radius: 8px;
  overflow: hidden;
  background: var(--elevated);
  border: 1px solid var(--border);
  flex-shrink: 0;
`;

const thumbCode = css`
  position: absolute;
  bottom: 4px;
  left: 4px;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.78);
  font-size: 10.5px;
  font-weight: 500;
  color: #e4e4e7;
`;

const thumbPlayMask = css`
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.48);
  opacity: 0;
  transition: opacity 120ms ease;
  display: grid;
  place-items: center;
`;

const rightCol = css`
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
`;

const rightHeader = css`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 36px;
  border-bottom: 1px solid rgba(39, 39, 42, 0.85);
  flex-shrink: 0;
  @media (max-width: 768px) {
    padding: 0 20px;
  }
`;

const tabBtn = css`
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 14px 0;
  border: 0;
  background: transparent;
  color: var(--subtle);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  &:hover {
    color: var(--ink);
  }
`;

const tabBtnActive = css`
  color: var(--ink);
  &::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: -1px;
    height: 2px;
    background: var(--ink);
  }
`;

const rightPane = css`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 20px 36px 24px;
  overflow-y: auto;
  @media (max-width: 768px) {
    padding: 16px 20px;
  }
`;

const cueRow = css`
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  gap: 16px;
  padding: 10px 0;
  border-bottom: 1px solid #18181b;
  font-size: 13.5px;
  line-height: 1.55;
`;

const searchMini = css`
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  background: var(--elevated);
  border: 1px solid var(--border);
  width: 280px;
  max-width: 100%;
`;

const metricRow4 = css`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border);
  @media (max-width: 640px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

const preBox = css`
  margin: 8px 0 0;
  padding: 12px;
  border-radius: 8px;
  background: #050507;
  border-left: 2px solid #52525b;
  color: #d4d4d8;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 240px;
  overflow-y: auto;
`;

interface ShowViewProps {
  show: ShowGroup;
  selectedVideoId: string | null;
  activeSubTab: EpisodeTab;
  now: number;
  onBack: () => void;
  onSelectEpisode: (videoId: string) => void;
  onChangeSubTab: (tab: EpisodeTab) => void;
  onCancelJob: (videoId: string) => void;
  onRetryJob: (videoId: string) => void;
  onRetryShowErrors: (videoIds: string[]) => void;
  onCancelShowActive: (videoIds: string[]) => void;
  onDeleteSubtitle: (videoId: string) => void;
}

const STATUS_LABEL: Record<MergedEpisode["status"], string> = {
  done: "Pronto",
  running: "Traduzindo",
  queued: "Na fila",
  error: "Erro",
  cancelled: "Cancelado",
};

function epThumbFallback(imdbId: string, season: number | null, episode: number | null): string | null {
  if (season == null || episode == null) return null;
  return `https://episodes.metahub.space/${encodeURIComponent(imdbId)}/${season}/${episode}/w780.jpg`;
}

export const ShowView: FC<ShowViewProps> = ({
  show,
  selectedVideoId,
  activeSubTab,
  now,
  onBack,
  onSelectEpisode,
  onChangeSubTab,
  onCancelJob,
  onRetryJob,
  onRetryShowErrors,
  onCancelShowActive,
  onDeleteSubtitle,
}) => {
  const [meta, setMeta] = useState<CinemetaDetail | null>(null);
  const [openReasons, setOpenReasons] = useState<Record<string, boolean>>({});
  const [seasonFilter, setSeasonFilter] = useState<number | "all">("all");
  const [cueFilter, setCueFilter] = useState("");
  const [cues, setCues] = useState<PreviewCue[]>([]);
  const [cuesLoading, setCuesLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setMeta(null);
    void (async () => {
      try {
        const res = await fetch(
          `/api/show/${encodeURIComponent(show.mediaType)}/${encodeURIComponent(show.imdbId)}`
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as CinemetaDetail;
        if (!cancelled) setMeta(data);
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [show.imdbId, show.mediaType]);

  const epMetaById = useMemo(() => {
    const map = new Map<string, { title?: string; thumbnail?: string }>();
    for (const e of meta?.episodes ?? []) {
      map.set(e.id, { title: e.title, thumbnail: e.thumbnail });
      map.set(`${show.imdbId}:${e.season}:${e.episode}`, {
        title: e.title,
        thumbnail: e.thumbnail,
      });
    }
    return map;
  }, [meta, show.imdbId]);

  const seasons = useMemo(() => {
    const set = new Set<number>();
    for (const e of show.episodes) {
      if (e.season != null) set.add(e.season);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [show.episodes]);

  const visibleEpisodes = useMemo(() => {
    if (seasonFilter === "all") return show.episodes;
    return show.episodes.filter((e) => e.season === seasonFilter);
  }, [show.episodes, seasonFilter]);

  const showTokens = useMemo(() => {
    let inp = 0;
    let out = 0;
    let thk = 0;
    for (const e of show.episodes) {
      inp += e.inputTokens;
      out += e.outputTokens;
      thk += e.reasoningTokens;
    }
    return { inp, out, thk, total: inp + out + thk };
  }, [show.episodes]);

  const ep =
    (selectedVideoId ? show.episodes.find((e) => e.videoId === selectedVideoId) : null) ??
    visibleEpisodes.find((e) => e.status === "running") ??
    visibleEpisodes.find((e) => e.status === "error") ??
    visibleEpisodes[0] ??
    show.episodes[0] ??
    null;

  useEffect(() => {
    if (!ep?.subtitle) {
      setCues([]);
      return;
    }
    let cancelled = false;
    setCuesLoading(true);
    setCueFilter("");
    void (async () => {
      try {
        const res = await fetch(`/srt/${encodeURIComponent(ep.videoId)}.srt`);
        if (!res.ok || cancelled) return;
        const text = await res.text();
        if (!cancelled) setCues(parseSrtPreview(text));
      } catch {
        if (!cancelled) setCues([]);
      } finally {
        if (!cancelled) setCuesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ep?.videoId, Boolean(ep?.subtitle)]);

  const filteredCues = useMemo(() => {
    const q = cueFilter.trim().toLowerCase();
    if (!q) return cues;
    return cues.filter((c) => c.text.toLowerCase().includes(q) || c.time.includes(q));
  }, [cues, cueFilter]);

  const job = ep?.job ?? null;
  const sub = ep?.subtitle ?? null;
  const isRunning = ep?.status === "running";
  const isQueued = ep?.status === "queued";

  const logs = parseJsonArr<LogEntry>(job?.logs).slice().reverse();
  const reqs = parseJsonArr<RequestLog>(job?.requests).slice().reverse();

  const inp = ep?.inputTokens ?? 0;
  const out = ep?.outputTokens ?? 0;
  const thk = ep?.reasoningTokens ?? 0;
  const tot = inp + out + thk;
  const pct = (v: number) => (tot > 0 ? `${Math.round((v / tot) * 100)}%` : "0%");

  const showStremioUrl = `stremio:///detail/${show.mediaType}/${encodeURIComponent(show.imdbId)}`;
  const epStremioUrl = ep
    ? ep.mediaType === "movie"
      ? `stremio:///detail/movie/${encodeURIComponent(ep.imdbId)}`
      : `stremio:///detail/series/${encodeURIComponent(ep.imdbId)}/${encodeURIComponent(ep.videoId)}`
    : showStremioUrl;

  const errorIds = show.episodes
    .filter((e) => e.status === "error" || e.status === "cancelled")
    .map((e) => e.videoId);
  const activeIds = show.episodes
    .filter((e) => e.status === "running" || e.status === "queued")
    .map((e) => e.videoId);

  const epCode = ep ? parseEpCode(ep.videoId, ep.season, ep.episode) : "";
  const epTitle = ep ? epMetaById.get(ep.videoId)?.title : undefined;

  const statusDot = (st: MergedEpisode["status"]) =>
    cx(
      dotCls,
      st === "done" && dotDone,
      (st === "running" || st === "queued") && dotRunning,
      st === "error" && dotErr
    );

  return (
    <div class={rootWrap}>
      <div class={heroCls}>
        <img
          src={backdropUrl(show.imdbId)}
          alt=""
          class={heroImg}
          onError={(e: Event) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
        <div class={heroScrimH} />
        <div class={heroScrimV} />

        <div class={heroInner}>
          <button type="button" class={backBtn} onClick={onBack}>
            <Icon icon={ArrowLeft} size={15} />
            Biblioteca
          </button>

          <div style={{ maxWidth: "680px" }}>
            <h2
              style={{
                margin: 0,
                fontSize: "30px",
                fontWeight: 600,
                letterSpacing: "-0.025em",
                lineHeight: 1.15,
              }}
            >
              {show.title}
            </h2>

            <div
              class={numCls}
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "16px",
                fontSize: "13px",
                color: "var(--muted)",
                marginTop: "10px",
              }}
            >
              {meta?.year && <span style={{ color: "#d4d4d8" }}>{meta.year}</span>}
              <span>
                <strong style={{ color: "var(--ink)", fontWeight: 500 }}>{show.doneCount}</strong>/
                {show.episodes.length} traduzidos
              </span>
              {show.avgMs != null && <span>média {fmtHuman(show.avgMs)}/ep</span>}
              {showTokens.total > 0 && <span>{fmtTok(showTokens.total)} tokens</span>}
            </div>

            {meta?.description && (
              <p
                style={{
                  margin: "12px 0 0",
                  fontSize: "13.5px",
                  color: "var(--muted)",
                  lineHeight: 1.55,
                  maxWidth: "62ch",
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {meta.description}
              </p>
            )}

            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "20px" }}>
              <a
                class={cx(pillBtn, pillBtnActive)}
                style={{ height: "36px", padding: "0 20px", fontWeight: 600 }}
                href={showStremioUrl}
              >
                <Icon icon={Play} size={13} strokeWidth={2.5} />
                Abrir no Stremio
              </a>

              {errorIds.length > 0 && (
                <button
                  type="button"
                  class={cx(pillBtn, pillBtnSecondary)}
                  style={{ height: "36px" }}
                  onClick={() => onRetryShowErrors(errorIds)}
                >
                  <Icon icon={RotateCcw} size={13} />
                  Refazer erros ({errorIds.length})
                </button>
              )}

              {activeIds.length > 0 && (
                <button
                  type="button"
                  class={cx(pillBtn, pillBtnDanger)}
                  style={{ height: "36px" }}
                  onClick={() => onCancelShowActive(activeIds)}
                >
                  <Icon icon={X} size={13} />
                  Cancelar ativos
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div class={splitGrid}>
        <div class={leftCol}>
          {seasons.length > 1 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "16px" }}>
              <button
                type="button"
                class={cx(pillBtn, seasonFilter === "all" && pillBtnActive)}
                style={{ height: "28px", fontSize: "12px", padding: "0 12px" }}
                onClick={() => setSeasonFilter("all")}
              >
                Todas ({show.episodes.length})
              </button>
              {seasons.map((s) => (
                <button
                  key={s}
                  type="button"
                  class={cx(pillBtn, seasonFilter === s && pillBtnActive)}
                  style={{ height: "28px", fontSize: "12px", padding: "0 12px" }}
                  onClick={() => setSeasonFilter(s)}
                >
                  Temporada {s}
                </button>
              ))}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            {visibleEpisodes.map((item) => {
              const isSel = item.videoId === ep?.videoId;
              const info = epMetaById.get(item.videoId);
              const thumb =
                info?.thumbnail ?? epThumbFallback(item.imdbId, item.season, item.episode);
              const watchUrl =
                item.mediaType === "movie"
                  ? `stremio:///detail/movie/${encodeURIComponent(item.imdbId)}`
                  : `stremio:///detail/series/${encodeURIComponent(item.imdbId)}/${encodeURIComponent(item.videoId)}`;

              return (
                <div
                  key={item.videoId}
                  class={cx(epItem, isSel && epItemSelected)}
                  onClick={() => onSelectEpisode(item.videoId)}
                >
                  <div class={thumbBox}>
                    {thumb && (
                      <img
                        src={thumb}
                        alt=""
                        loading="lazy"
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                        onError={(e: Event) => {
                          (e.currentTarget as HTMLImageElement).style.display = "none";
                        }}
                      />
                    )}
                    <span class={cx(thumbCode, numCls)}>
                      {parseEpCode(item.videoId, item.season, item.episode)}
                    </span>
                    {item.subtitle && (
                      <a
                        href={watchUrl}
                        title="Assistir no Stremio"
                        onClick={(e) => e.stopPropagation()}
                        class={cx("ep-play-mask", thumbPlayMask)}
                      >
                        <span
                          style={{
                            width: "28px",
                            height: "28px",
                            borderRadius: "999px",
                            background: "var(--ink)",
                            color: "var(--bg)",
                            display: "grid",
                            placeItems: "center",
                          }}
                        >
                          <Icon icon={Play} size={12} strokeWidth={2.5} />
                        </span>
                      </a>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: "13.5px",
                        fontWeight: 500,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {info?.title || `Episódio ${item.episode ?? ""}`.trim()}
                    </div>
                    <div
                      class={numCls}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        marginTop: "4px",
                        fontSize: "12px",
                        color: item.status === "error" ? "var(--err-text)" : "var(--muted)",
                      }}
                    >
                      <span class={statusDot(item.status)} />
                      <span
                        style={{
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {item.status === "error" && item.job?.error
                          ? item.job.error
                          : item.subtitle
                            ? `${item.subtitle.cue_count} falas · ${fmtHuman(item.durationMs)}`
                            : item.status === "running" && item.job?.started_at
                              ? `Traduzindo · ${fmtClock(Math.max(0, now - item.job.started_at))}`
                              : STATUS_LABEL[item.status]}
                      </span>
                    </div>
                  </div>

                  <div style={{ flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                    {(item.status === "error" || item.status === "cancelled") && (
                      <button
                        type="button"
                        title="Refazer"
                        class={iconBtn}
                        onClick={() => onRetryJob(item.videoId)}
                      >
                        <Icon icon={RotateCcw} size={13} />
                      </button>
                    )}
                    {(item.status === "running" || item.status === "queued") && (
                      <button
                        type="button"
                        title="Cancelar"
                        class={iconBtn}
                        style={{ color: "var(--err-text)" }}
                        onClick={() => onCancelJob(item.videoId)}
                      >
                        <Icon icon={X} size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {ep && (
          <div class={rightCol}>
            <div class={rightHeader}>
              <div style={{ display: "flex", alignItems: "center", gap: "24px", minWidth: 0 }}>
                <div style={{ padding: "12px 0", minWidth: 0 }}>
                  <span class={numCls} style={{ fontSize: "13.5px", fontWeight: 600 }}>
                    {epCode}
                  </span>
                  {epTitle && (
                    <span style={{ fontSize: "13px", color: "var(--subtle)", marginLeft: "8px" }}>
                      {epTitle}
                    </span>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
                  <button
                    type="button"
                    class={cx(tabBtn, activeSubTab === "subtitle" && tabBtnActive)}
                    onClick={() => onChangeSubTab("subtitle")}
                  >
                    <Icon icon={Captions} size={14} />
                    Legenda
                  </button>
                  <button
                    type="button"
                    class={cx(tabBtn, activeSubTab === "console" && tabBtnActive)}
                    onClick={() => onChangeSubTab("console")}
                  >
                    <Icon icon={Terminal} size={14} />
                    Console
                  </button>
                  <button
                    type="button"
                    class={cx(tabBtn, activeSubTab === "metrics" && tabBtnActive)}
                    onClick={() => onChangeSubTab("metrics")}
                  >
                    <Icon icon={BarChart3} size={14} />
                    Métricas
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "6px", padding: "8px 0" }}>
                {sub && (
                  <>
                    <a
                      class={cx(pillBtn, pillBtnSecondary)}
                      style={{ height: "30px", fontSize: "12px", padding: "0 12px" }}
                      href={epStremioUrl}
                    >
                      <Icon icon={ExternalLink} size={12} />
                      Assistir
                    </a>
                    <a
                      class={iconBtn}
                      href={`/srt/${encodeURIComponent(ep.videoId)}.srt`}
                      target="_blank"
                      title="Baixar arquivo .srt"
                    >
                      <Icon icon={Download} size={14} />
                    </a>
                    <button
                      type="button"
                      class={iconBtn}
                      onClick={() => onDeleteSubtitle(ep.videoId)}
                      title="Remover legenda"
                    >
                      <Icon icon={Trash2} size={14} />
                    </button>
                  </>
                )}
                {(ep.status === "error" || ep.status === "cancelled") && (
                  <button
                    type="button"
                    class={cx(pillBtn, pillBtnActive)}
                    style={{ height: "30px", fontSize: "12px" }}
                    onClick={() => onRetryJob(ep.videoId)}
                  >
                    <Icon icon={RotateCcw} size={12} />
                    Refazer
                  </button>
                )}
                {(isRunning || isQueued) && (
                  <button
                    type="button"
                    class={cx(pillBtn, pillBtnDanger)}
                    style={{ height: "30px", fontSize: "12px" }}
                    onClick={() => onCancelJob(ep.videoId)}
                  >
                    <Icon icon={X} size={12} />
                    Cancelar
                  </button>
                )}
              </div>
            </div>

            {activeSubTab === "subtitle" && (
              <div class={rightPane}>
                {sub ? (
                  <>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                        marginBottom: "16px",
                        flexShrink: 0,
                      }}
                    >
                      <div class={searchMini}>
                        <span style={{ color: "var(--subtle)" }}>
                          <Icon icon={Search} size={13} />
                        </span>
                        <input
                          style={{
                            flex: 1,
                            minWidth: 0,
                            border: 0,
                            background: "transparent",
                            color: "var(--ink)",
                            fontSize: "12.5px",
                            outline: "none",
                          }}
                          value={cueFilter}
                          placeholder="Buscar fala ou tempo..."
                          onInput={(e) => setCueFilter((e.target as HTMLInputElement).value)}
                        />
                      </div>
                      <span class={numCls} style={{ fontSize: "12px", color: "var(--subtle)" }}>
                        {sub.cue_count} falas · fonte {sub.source_lang} (
                        {sub.source_kind === "embedded" ? "embutida" : "OpenSubtitles"})
                      </span>
                    </div>

                    {cuesLoading ? (
                      <div style={{ padding: "32px 0", fontSize: "12.5px", color: "var(--subtle)" }}>
                        Carregando legenda...
                      </div>
                    ) : (
                      <div>
                        {filteredCues.slice(0, 400).map((c) => (
                          <div key={c.index} class={cueRow}>
                            <span
                              class={numCls}
                              style={{ fontSize: "12px", color: "var(--subtle)", paddingTop: "2px" }}
                            >
                              {c.time}
                            </span>
                            <span
                              style={{
                                color: "#e4e4e7",
                                whiteSpace: "pre-line",
                                maxWidth: "68ch",
                              }}
                            >
                              {c.text}
                            </span>
                          </div>
                        ))}
                        {filteredCues.length > 400 && (
                          <div style={{ padding: "14px 0", fontSize: "12px", color: "var(--subtle)" }}>
                            Mostrando 400 de {filteredCues.length} falas. Use a busca acima para
                            filtrar.
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ padding: "32px 0", fontSize: "13px", color: "var(--subtle)" }}>
                    Este episódio ainda não tem legenda salva. Veja o andamento na aba Console.
                  </div>
                )}
              </div>
            )}

            {activeSubTab === "console" && (
              <div class={cx(rightPane, numCls)} style={{ fontSize: "12.5px" }}>
                {job?.status === "error" && job.error && (
                  <div
                    style={{
                      marginBottom: "14px",
                      padding: "10px 14px",
                      borderRadius: "8px",
                      background: "rgba(185, 74, 74, 0.12)",
                      border: "1px solid rgba(185, 74, 74, 0.35)",
                      color: "#e5a3a3",
                      fontSize: "13px",
                    }}
                  >
                    {job.error}
                  </div>
                )}
                {logs.length > 0 ? (
                  logs.map((l, idx) => (
                    <div class={cueRow} style={{ padding: "6px 0", fontSize: "12.5px" }} key={`${l.at}-${idx}`}>
                      <span style={{ color: "var(--subtle)" }}>{fmtTs(l.at)}</span>
                      <span
                        style={{
                          color: l.msg.startsWith("Erro:") ? "var(--err-text)" : "#d4d4d8",
                          wordBreak: "break-word",
                        }}
                      >
                        {l.msg}
                      </span>
                    </div>
                  ))
                ) : (
                  <div style={{ padding: "24px 0", color: "var(--subtle)" }}>
                    Nenhum log em memória para este episódio.
                  </div>
                )}
              </div>
            )}

            {activeSubTab === "metrics" && (
              <div class={rightPane}>
                {tot > 0 && (
                  <div style={{ marginBottom: "24px", maxWidth: "660px" }}>
                    <div class={metricRow4}>
                      <div>
                        <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Total</div>
                        <div class={numCls} style={{ fontSize: "20px", fontWeight: 600, marginTop: "4px" }}>
                          {fmtTok(tot)}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Input</div>
                        <div class={numCls} style={{ fontSize: "20px", fontWeight: 600, marginTop: "4px" }}>
                          {fmtTok(inp)}{" "}
                          <span style={{ fontSize: "12px", fontWeight: 400, color: "var(--subtle)" }}>
                            {pct(inp)}
                          </span>
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Output</div>
                        <div class={numCls} style={{ fontSize: "20px", fontWeight: 600, marginTop: "4px" }}>
                          {fmtTok(out)}{" "}
                          <span style={{ fontSize: "12px", fontWeight: 400, color: "var(--subtle)" }}>
                            {pct(out)}
                          </span>
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Think</div>
                        <div class={numCls} style={{ fontSize: "20px", fontWeight: 600, marginTop: "4px" }}>
                          {fmtTok(thk)}{" "}
                          <span style={{ fontSize: "12px", fontWeight: 400, color: "var(--subtle)" }}>
                            {pct(thk)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div style={{ marginTop: "12px" }}>
                      <TokenBar input={inp} output={out} reasoning={thk} lg />
                    </div>
                  </div>
                )}

                {reqs.length > 0 ? (
                  <div style={{ maxWidth: "740px" }}>
                    {reqs.map((r, idx) => {
                      const rIn = Number(r.input || 0);
                      const rCache = Number(r.cacheRead || 0);
                      const rOut = Number(r.output || 0);
                      const rThk = Number(r.reasoning || 0);
                      const rTot = rIn + rOut + rThk;
                      const rKey = `${ep.videoId}|${r.label}|${r.at ?? idx}`;
                      const isOpen = Boolean(openReasons[rKey]);

                      return (
                        <div
                          key={rKey}
                          style={{
                            padding: "14px 0",
                            borderBottom: "1px solid rgba(39, 39, 42, 0.8)",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              justifyContent: "space-between",
                              gap: "8px",
                            }}
                          >
                            <span style={{ fontSize: "13.5px", fontWeight: 500 }}>{r.label}</span>
                            <div
                              class={numCls}
                              style={{
                                display: "flex",
                                gap: "12px",
                                fontSize: "12px",
                                color: "var(--muted)",
                              }}
                            >
                              <span>
                                {r.cuesGot}/{r.cuesSent} falas
                              </span>
                              <span>{fmtHuman(r.durationMs)}</span>
                              <span style={{ color: "var(--subtle)" }}>
                                {r.model.split("/").pop()}
                              </span>
                              <span style={{ color: "var(--subtle)" }}>{r.finish || "stop"}</span>
                            </div>
                          </div>

                          {rTot > 0 && (
                            <div
                              class={numCls}
                              style={{
                                display: "flex",
                                flexWrap: "wrap",
                                gap: "16px",
                                marginTop: "8px",
                                fontSize: "12px",
                                color: "var(--subtle)",
                              }}
                            >
                              <span>
                                Input <strong style={{ color: "var(--ink)" }}>{fmtTok(rIn)}</strong>
                                {rCache ? ` (+${fmtTok(rCache)})` : ""}
                              </span>
                              <span>
                                Output <strong style={{ color: "var(--ink)" }}>{fmtTok(rOut)}</strong>
                              </span>
                              <span>
                                Think <strong style={{ color: "var(--ink)" }}>{fmtTok(rThk)}</strong>
                              </span>
                            </div>
                          )}

                          {r.reasoningText && (
                            <>
                              <button
                                type="button"
                                style={{
                                  marginTop: "8px",
                                  border: 0,
                                  background: "transparent",
                                  color: "var(--muted)",
                                  fontSize: "12px",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  cursor: "pointer",
                                  padding: 0,
                                }}
                                onClick={() =>
                                  setOpenReasons((prev) => ({ ...prev, [rKey]: !prev[rKey] }))
                                }
                              >
                                <Icon icon={isOpen ? ChevronUp : ChevronDown} size={13} />
                                {isOpen ? "Ocultar reasoning" : "Ver reasoning do modelo"}
                              </button>
                              {isOpen && <pre class={preBox}>{r.reasoningText}</pre>}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ padding: "24px 0", fontSize: "13px", color: "var(--subtle)" }}>
                    {sub
                      ? `Traduzido em ${fmtHuman(sub.duration_ms)} (${sub.cue_count} falas). Este provedor não retornou contagem de tokens detalhada por lote.`
                      : "As métricas aparecem aqui assim que os lotes responderem."}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
