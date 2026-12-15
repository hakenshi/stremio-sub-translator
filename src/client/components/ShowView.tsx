import { useEffect, useMemo, useState, type FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import {
  ArrowLeft,
  BarChart3,
  Captions,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Play,
  RefreshCw,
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
  posterUrl,
  type PreviewCue,
} from "../format";
import {
  btnBase,
  btnDanger,
  btnPrimary,
  btnSecondary,
  dotCls,
  dotDone,
  dotErr,
  dotRunning,
  iconBtn,
  numCls,
  segItem,
  segItemActive,
  segTrack,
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
  border-bottom: 1px solid var(--border);
  background: var(--bg-deep);
`;

const heroImg = css`
  pointer-events: none;
  position: absolute;
  right: 0;
  top: 0;
  height: 100%;
  width: 66%;
  object-fit: cover;
  object-position: center 22%;
  opacity: 0.34;
  @media (max-width: 768px) {
    width: 100%;
    opacity: 0.24;
  }
`;

const heroScrimH = css`
  pointer-events: none;
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to right,
    #070606 0%,
    rgba(7, 6, 6, 0.92) 38%,
    rgba(7, 6, 6, 0.56) 68%,
    rgba(7, 6, 6, 0.22) 100%
  );
`;

const heroScrimV = css`
  pointer-events: none;
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    #0b0a09 0%,
    rgba(11, 10, 9, 0.1) 55%,
    rgba(7, 6, 6, 0.38) 100%
  );
`;

const heroInner = css`
  position: relative;
  padding: 18px 36px 24px;
  @media (max-width: 768px) {
    padding: 14px 18px 20px;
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
  font-weight: 500;
  cursor: pointer;
  padding: 4px 0;
  margin-bottom: 14px;
  transition: color 120ms ease;
  &:hover {
    color: var(--ink);
  }
`;

const heroRow = css`
  display: flex;
  align-items: flex-end;
  gap: 22px;
  @media (max-width: 640px) {
    align-items: flex-start;
    gap: 14px;
  }
`;

const heroPoster = css`
  width: 82px;
  height: 123px;
  border-radius: 8px;
  object-fit: cover;
  background: var(--surface);
  border: 1px solid var(--border-hi);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.65);
  flex-shrink: 0;
  @media (max-width: 640px) {
    width: 64px;
    height: 96px;
  }
`;

const splitGrid = css`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 376px minmax(0, 1fr);
  @media (max-width: 1024px) {
    grid-template-columns: 1fr;
    overflow-y: auto;
  }
`;

const leftCol = css`
  overflow-y: auto;
  padding: 16px 18px 28px 24px;
  border-right: 1px solid var(--border);
  background: var(--bg);
  @media (max-width: 1024px) {
    border-right: 0;
    border-bottom: 1px solid var(--border);
    padding: 14px 18px;
  }
`;

const epItem = css`
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 10px 8px 12px;
  border-radius: 9px;
  cursor: pointer;
  transition: background 110ms ease;
  &:hover {
    background: var(--surface);
  }
  &:hover .ep-play-mask {
    opacity: 1;
  }
`;

const epItemSelected = css`
  background: var(--elevated);
  &::before {
    content: "";
    position: absolute;
    left: 0;
    top: 10px;
    bottom: 10px;
    width: 2.5px;
    border-radius: 2px;
    background: var(--accent);
  }
`;

const thumbBox = css`
  position: relative;
  width: 96px;
  height: 54px;
  border-radius: 6px;
  overflow: hidden;
  background: var(--surface);
  border: 1px solid var(--border);
  flex-shrink: 0;
`;

const thumbCode = css`
  position: absolute;
  bottom: 4px;
  left: 4px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(7, 6, 6, 0.84);
  font-size: 10.5px;
  font-weight: 600;
  color: var(--ink);
`;

const thumbPlayMask = css`
  position: absolute;
  inset: 0;
  background: rgba(7, 6, 6, 0.56);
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
  background: var(--bg);
`;

const rightHeader = css`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 32px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  flex-shrink: 0;
  @media (max-width: 768px) {
    padding: 0 18px;
  }
`;

const tabBtn = css`
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 14px 2px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: color 110ms ease;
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
    background: var(--accent);
  }
`;

const rightPane = css`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 20px 32px 32px;
  overflow-y: auto;
  @media (max-width: 768px) {
    padding: 16px 18px 24px;
  }
`;

const cueRow = css`
  display: grid;
  grid-template-columns: 70px minmax(0, 1fr);
  gap: 18px;
  padding: 11px 0;
  border-bottom: 1px solid rgba(38, 35, 32, 0.72);
  font-size: 14.5px;
  line-height: 1.62;
  &:last-child {
    border-bottom: 0;
  }
`;

const logRow = css`
  display: grid;
  grid-template-columns: 68px minmax(0, 1fr);
  gap: 14px;
  padding: 7px 0;
  border-bottom: 1px solid rgba(38, 35, 32, 0.5);
  font-size: 12.5px;
  line-height: 1.55;
  &:last-child {
    border-bottom: 0;
  }
`;

const searchMini = css`
  display: flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 11px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--border);
  width: 280px;
  max-width: 100%;
  transition: border-color 120ms ease;
  &:focus-within {
    border-color: var(--accent);
  }
`;

const metricStrip = css`
  display: flex;
  flex-wrap: wrap;
  gap: 28px;
  padding-bottom: 16px;
`;

const swatch = css`
  width: 8px;
  height: 8px;
  border-radius: 2px;
  display: inline-block;
`;

const preBox = css`
  margin: 10px 0 0;
  padding: 14px 16px;
  border-radius: 8px;
  background: var(--bg-deep);
  border: 1px solid var(--border);
  border-left: 2px solid var(--accent);
  color: var(--ink-soft);
  font-size: 12.5px;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 280px;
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
  onRetranslateEpisode: (videoId: string, mediaType: string) => void;
  onRetryShowErrors: (videoIds: string[]) => void;
  onCancelShowActive: (videoIds: string[]) => void;
  onDeleteSubtitle: (videoId: string) => void;
  onToast: (message: string) => void;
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
  onRetranslateEpisode,
  onRetryShowErrors,
  onCancelShowActive,
  onDeleteSubtitle,
  onToast,
}) => {
  const [meta, setMeta] = useState<CinemetaDetail | null>(null);
  const [openReasons, setOpenReasons] = useState<Record<string, boolean>>({});
  const [seasonFilter, setSeasonFilter] = useState<number | "all">("all");
  const [cueFilter, setCueFilter] = useState("");
  const [rawSrt, setRawSrt] = useState("");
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
      setRawSrt("");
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
        if (!cancelled) {
          setRawSrt(text);
          setCues(parseSrtPreview(text));
        }
      } catch {
        if (!cancelled) {
          setRawSrt("");
          setCues([]);
        }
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

  const totalEps = show.episodes.length;
  const showPct = totalEps > 0 ? Math.round((show.doneCount / totalEps) * 100) : 0;

  const statusDot = (st: MergedEpisode["status"]) =>
    cx(
      dotCls,
      st === "done" && dotDone,
      (st === "running" || st === "queued") && dotRunning,
      st === "error" && dotErr
    );

  const copySrt = () => {
    if (!rawSrt) return;
    void navigator.clipboard?.writeText(rawSrt);
    onToast("Legenda .srt copiada");
  };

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

          <div class={heroRow}>
            <img
              class={heroPoster}
              src={posterUrl(show.imdbId)}
              alt=""
              onError={(e: Event) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />

            <div style={{ flex: 1, minWidth: 0, maxWidth: "720px" }}>
              <h1
                style={{
                  margin: 0,
                  fontSize: "28px",
                  fontWeight: 600,
                  letterSpacing: "-0.028em",
                  lineHeight: 1.15,
                  color: "var(--ink)",
                }}
              >
                {show.title}
              </h1>

              <div
                class={numCls}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: "16px",
                  fontSize: "13px",
                  color: "var(--muted)",
                  marginTop: "9px",
                }}
              >
                {meta?.year && <span style={{ color: "var(--ink-soft)" }}>{meta.year}</span>}
                {meta?.genres && meta.genres.length > 0 && (
                  <span>{meta.genres.slice(0, 2).join(", ")}</span>
                )}
                <span>
                  <strong style={{ color: "var(--ink)", fontWeight: 500 }}>{show.doneCount}</strong> de{" "}
                  {totalEps} {totalEps === 1 ? "episódio pronto" : "episódios prontos"}
                </span>
                {show.avgMs != null && <span>Média {fmtHuman(show.avgMs)}/ep</span>}
                {showTokens.total > 0 && <span>{fmtTok(showTokens.total)} tokens</span>}
              </div>

              {meta?.description && (
                <p
                  style={{
                    margin: "10px 0 0",
                    fontSize: "13.5px",
                    color: "var(--muted)",
                    lineHeight: 1.55,
                    maxWidth: "66ch",
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {meta.description}
                </p>
              )}

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: "10px",
                  marginTop: "16px",
                }}
              >
                <a class={cx(btnBase, btnPrimary)} style={{ height: "36px", padding: "0 18px" }} href={showStremioUrl}>
                  <Icon icon={Play} size={13} strokeWidth={2.5} />
                  Assistir no Stremio
                </a>

                {errorIds.length > 0 && (
                  <button
                    type="button"
                    class={cx(btnBase, btnSecondary)}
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
                    class={cx(btnBase, btnDanger)}
                    style={{ height: "36px" }}
                    onClick={() => onCancelShowActive(activeIds)}
                  >
                    <Icon icon={X} size={13} />
                    Cancelar ativos
                  </button>
                )}

                {totalEps > 1 && (
                  <div
                    style={{
                      width: "120px",
                      height: "3px",
                      borderRadius: "999px",
                      background: "var(--border)",
                      overflow: "hidden",
                      marginLeft: "6px",
                    }}
                    title={`${showPct}% concluído`}
                  >
                    <div
                      style={{
                        width: `${showPct}%`,
                        height: "100%",
                        background: showPct === 100 ? "var(--ok)" : "var(--accent)",
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class={splitGrid}>
        <div class={leftCol}>
          {seasons.length > 1 && (
            <div style={{ marginBottom: "14px" }}>
              <div class={segTrack} style={{ flexWrap: "wrap" }}>
                <button
                  type="button"
                  class={cx(segItem, seasonFilter === "all" && segItemActive)}
                  onClick={() => setSeasonFilter("all")}
                >
                  Todas ({show.episodes.length})
                </button>
                {seasons.map((s) => (
                  <button
                    key={s}
                    type="button"
                    class={cx(segItem, seasonFilter === s && segItemActive)}
                    onClick={() => setSeasonFilter(s)}
                  >
                    T{s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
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
                            width: "26px",
                            height: "26px",
                            borderRadius: "999px",
                            background: "var(--ink)",
                            color: "var(--bg)",
                            display: "grid",
                            placeItems: "center",
                          }}
                        >
                          <Icon icon={Play} size={11} strokeWidth={2.5} />
                        </span>
                      </a>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: "13.5px",
                        fontWeight: isSel ? 600 : 500,
                        color: isSel ? "var(--ink)" : "var(--ink-soft)",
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
                        gap: "7px",
                        marginTop: "4px",
                        fontSize: "12px",
                        color: item.status === "error" ? "var(--err-text)" : "var(--subtle)",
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
                        {item.status === "error" && item.job?.error ? (
                          item.job.error
                        ) : item.subtitle ? (
                          <>
                            <span>{item.subtitle.cue_count} falas</span>
                            <span style={{ marginLeft: "10px", color: "var(--subtle)" }}>
                              {fmtHuman(item.durationMs)}
                            </span>
                          </>
                        ) : item.status === "running" && item.job?.started_at ? (
                          <>
                            <span>Traduzindo</span>
                            <span style={{ marginLeft: "10px", color: "var(--accent)" }}>
                              {fmtClock(Math.max(0, now - item.job.started_at))}
                            </span>
                          </>
                        ) : (
                          STATUS_LABEL[item.status]
                        )}
                      </span>
                    </div>
                  </div>

                  <div style={{ flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                    {(item.status === "error" || item.status === "cancelled") && (
                      <button
                        type="button"
                        title="Refazer tradução"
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
                <div
                  style={{
                    padding: "12px 0",
                    minWidth: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  <span class={numCls} style={{ fontSize: "13.5px", fontWeight: 600, color: "var(--ink)" }}>
                    {epCode}
                  </span>
                  {epTitle && (
                    <span style={{ fontSize: "13px", color: "var(--muted)", marginLeft: "10px" }}>
                      {epTitle}
                    </span>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "20px", flexShrink: 0 }}>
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

              <div style={{ display: "flex", alignItems: "center", gap: "4px", padding: "8px 0" }}>
                {sub && (
                  <>
                    <a
                      class={cx(btnBase, btnSecondary)}
                      style={{ height: "30px", fontSize: "12.5px", padding: "0 11px" }}
                      href={epStremioUrl}
                    >
                      <Icon icon={ExternalLink} size={12} />
                      Assistir
                    </a>
                    <button
                      type="button"
                      class={iconBtn}
                      onClick={() => onRetranslateEpisode(ep.videoId, ep.mediaType)}
                      title="Re-traduzir este episódio"
                    >
                      <Icon icon={RefreshCw} size={14} />
                    </button>
                    <button
                      type="button"
                      class={iconBtn}
                      onClick={copySrt}
                      title="Copiar conteúdo .srt"
                    >
                      <Icon icon={Copy} size={14} />
                    </button>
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
                    class={cx(btnBase, btnPrimary)}
                    style={{ height: "30px", fontSize: "12.5px" }}
                    onClick={() => onRetryJob(ep.videoId)}
                  >
                    <Icon icon={RotateCcw} size={12} />
                    Refazer
                  </button>
                )}
                {(isRunning || isQueued) && (
                  <button
                    type="button"
                    class={cx(btnBase, btnDanger)}
                    style={{ height: "30px", fontSize: "12.5px" }}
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
                        marginBottom: "18px",
                        flexShrink: 0,
                      }}
                    >
                      <div class={searchMini}>
                        <span style={{ color: "var(--subtle)", display: "grid", placeItems: "center" }}>
                          <Icon icon={Search} size={13} />
                        </span>
                        <input
                          style={{
                            flex: 1,
                            minWidth: 0,
                            border: 0,
                            background: "transparent",
                            color: "var(--ink)",
                            fontSize: "13px",
                            outline: "none",
                          }}
                          value={cueFilter}
                          placeholder="Buscar fala ou tempo..."
                          onInput={(e) => setCueFilter((e.target as HTMLInputElement).value)}
                        />
                        {cueFilter && (
                          <button
                            type="button"
                            style={{
                              border: 0,
                              background: "transparent",
                              color: "var(--subtle)",
                              cursor: "pointer",
                              display: "grid",
                              placeItems: "center",
                              padding: 0,
                            }}
                            onClick={() => setCueFilter("")}
                          >
                            <Icon icon={X} size={13} />
                          </button>
                        )}
                      </div>

                      <div
                        class={numCls}
                        style={{ display: "flex", gap: "14px", fontSize: "12.5px", color: "var(--subtle)" }}
                      >
                        <span>
                          {cueFilter ? `${filteredCues.length} de ${sub.cue_count}` : `${sub.cue_count}`} falas
                        </span>
                        <span>
                          Original {sub.source_lang} ({sub.source_kind === "embedded" ? "embutida" : "OpenSubtitles"})
                        </span>
                      </div>
                    </div>

                    {cuesLoading ? (
                      <div style={{ padding: "32px 0", fontSize: "13px", color: "var(--subtle)" }}>
                        Carregando legenda...
                      </div>
                    ) : (
                      <div style={{ maxWidth: "780px" }}>
                        {filteredCues.slice(0, 400).map((c) => (
                          <div key={c.index} class={cueRow}>
                            <span
                              class={numCls}
                              style={{ fontSize: "12px", color: "var(--subtle)", paddingTop: "3px" }}
                            >
                              {c.time}
                            </span>
                            <span
                              style={{
                                color: "var(--ink)",
                                whiteSpace: "pre-line",
                                maxWidth: "64ch",
                              }}
                            >
                              {c.text}
                            </span>
                          </div>
                        ))}
                        {filteredCues.length > 400 && (
                          <div style={{ padding: "16px 0", fontSize: "12.5px", color: "var(--subtle)" }}>
                            Mostrando 400 de {filteredCues.length} falas. Use a busca acima para filtrar.
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ padding: "36px 0", fontSize: "13.5px", color: "var(--muted)" }}>
                    Este episódio ainda não tem legenda salva. Acompanhe o andamento na aba Console.
                  </div>
                )}
              </div>
            )}

            {activeSubTab === "console" && (
              <div class={cx(rightPane, numCls)}>
                {job?.status === "error" && job.error && (
                  <div
                    style={{
                      marginBottom: "16px",
                      padding: "12px 14px",
                      borderRadius: "8px",
                      background: "rgba(190, 90, 90, 0.12)",
                      border: "1px solid rgba(190, 90, 90, 0.34)",
                      color: "var(--err-text)",
                      fontSize: "13px",
                      maxWidth: "740px",
                    }}
                  >
                    {job.error}
                  </div>
                )}
                {logs.length > 0 ? (
                  <div style={{ maxWidth: "780px" }}>
                    {logs.map((l, idx) => (
                      <div class={logRow} key={`${l.at}-${idx}`}>
                        <span style={{ color: "var(--subtle)" }}>{fmtTs(l.at)}</span>
                        <span
                          style={{
                            color: l.msg.startsWith("Erro:") ? "var(--err-text)" : "var(--ink-soft)",
                            wordBreak: "break-word",
                          }}
                        >
                          {l.msg}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ padding: "24px 0", fontSize: "13px", color: "var(--subtle)" }}>
                    Nenhum registro recente para este episódio.
                  </div>
                )}
              </div>
            )}

            {activeSubTab === "metrics" && (
              <div class={rightPane}>
                {tot > 0 && (
                  <div
                    style={{
                      marginBottom: "28px",
                      maxWidth: "700px",
                      paddingBottom: "20px",
                      borderBottom: "1px solid var(--border)",
                    }}
                  >
                    <div class={metricStrip}>
                      <div>
                        <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Total</div>
                        <div class={numCls} style={{ fontSize: "22px", fontWeight: 600, marginTop: "2px", letterSpacing: "-0.02em" }}>
                          {fmtTok(tot)}
                        </div>
                      </div>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--subtle)" }}>
                          <span class={swatch} style={{ background: "#7c756b" }} />
                          Input
                        </div>
                        <div class={numCls} style={{ fontSize: "22px", fontWeight: 600, marginTop: "2px", letterSpacing: "-0.02em" }}>
                          {fmtTok(inp)}{" "}
                          <span style={{ fontSize: "12.5px", fontWeight: 400, color: "var(--subtle)" }}>
                            {pct(inp)}
                          </span>
                        </div>
                      </div>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--subtle)" }}>
                          <span class={swatch} style={{ background: "#f2efe9" }} />
                          Output
                        </div>
                        <div class={numCls} style={{ fontSize: "22px", fontWeight: 600, marginTop: "2px", letterSpacing: "-0.02em" }}>
                          {fmtTok(out)}{" "}
                          <span style={{ fontSize: "12.5px", fontWeight: 400, color: "var(--subtle)" }}>
                            {pct(out)}
                          </span>
                        </div>
                      </div>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--subtle)" }}>
                          <span class={swatch} style={{ background: "#c9a86a" }} />
                          Raciocínio
                        </div>
                        <div class={numCls} style={{ fontSize: "22px", fontWeight: 600, marginTop: "2px", letterSpacing: "-0.02em" }}>
                          {fmtTok(thk)}{" "}
                          <span style={{ fontSize: "12.5px", fontWeight: 400, color: "var(--subtle)" }}>
                            {pct(thk)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <TokenBar input={inp} output={out} reasoning={thk} lg />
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
                            borderBottom: "1px solid var(--border)",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              justifyContent: "space-between",
                              gap: "10px",
                            }}
                          >
                            <span style={{ fontSize: "13.5px", fontWeight: 500, color: "var(--ink)" }}>
                              {r.label}
                            </span>
                            <div
                              class={numCls}
                              style={{
                                display: "flex",
                                gap: "14px",
                                fontSize: "12.5px",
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
                                gap: "18px",
                                marginTop: "8px",
                                fontSize: "12.5px",
                                color: "var(--subtle)",
                              }}
                            >
                              <span>
                                Input <strong style={{ color: "var(--ink-soft)", fontWeight: 500 }}>{fmtTok(rIn)}</strong>
                                {rCache ? ` (+${fmtTok(rCache)} cache)` : ""}
                              </span>
                              <span>
                                Output <strong style={{ color: "var(--ink-soft)", fontWeight: 500 }}>{fmtTok(rOut)}</strong>
                              </span>
                              {rThk > 0 && (
                                <span>
                                  Raciocínio <strong style={{ color: "var(--accent)", fontWeight: 500 }}>{fmtTok(rThk)}</strong>
                                </span>
                              )}
                            </div>
                          )}

                          {r.reasoningText && (
                            <>
                              <button
                                type="button"
                                style={{
                                  marginTop: "10px",
                                  border: 0,
                                  background: "transparent",
                                  color: "var(--muted)",
                                  fontSize: "12.5px",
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
                                {isOpen ? "Ocultar raciocínio" : "Ver raciocínio do modelo"}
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
                      ? `Traduzido em ${fmtHuman(sub.duration_ms)} (${sub.cue_count} falas). Este provedor não retornou contagem detalhada por lote.`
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
