import { useEffect, useMemo, useState, type FC } from "hono/jsx/dom";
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

function dotColor(status: MergedEpisode["status"]): string {
  if (status === "done") return "bg-[#4B8B6B]";
  if (status === "running" || status === "queued") return "bg-zinc-200 animate-pulse";
  if (status === "error") return "bg-[#B94A4A]";
  return "bg-zinc-600";
}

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

  // Fetch Cinemeta details (description, year, episode titles & thumbnails)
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
      } catch {
        // optional enrichment
      }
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
  const elapsed =
    isRunning && job?.started_at ? Math.max(0, now - job.started_at) : ep?.durationMs ?? null;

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

  return (
    <div class="flex-1 flex flex-col overflow-hidden bg-[#09090B]">
      {/* Full-bleed Cinema Hero */}
      <div class="relative shrink-0 overflow-hidden border-b border-zinc-800/80">
        <img
          src={backdropUrl(show.imdbId)}
          alt=""
          class="pointer-events-none absolute right-0 top-0 h-full w-full md:w-[68%] object-cover object-center opacity-35"
          onError={(e: Event) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
        <div class="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#09090B] via-[#09090B]/92 md:via-[#09090B]/75 to-[#09090B]/20" />
        <div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-transparent to-[#09090B]/35" />

        <div class="relative px-6 md:px-10 xl:px-12 pt-5 pb-7">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 text-[13px] text-zinc-400 hover:text-zinc-100 cursor-pointer transition-colors mb-5"
            onClick={onBack}
          >
            <Icon icon={ArrowLeft} size={15} />
            Biblioteca
          </button>

          <div class="max-w-2xl">
            <h2 class="text-[28px] md:text-[34px] font-semibold tracking-tight text-zinc-50 leading-[1.15]">
              {show.title}
            </h2>

            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-zinc-400 mt-2.5 tabular-nums">
              {meta?.year && <span class="text-zinc-300">{meta.year}</span>}
              <span>
                <strong class="text-zinc-100 font-medium">{show.doneCount}</strong>/{show.episodes.length}{" "}
                traduzidos
              </span>
              {show.avgMs != null && <span>média {fmtHuman(show.avgMs)}/ep</span>}
              {showTokens.total > 0 && <span>{fmtTok(showTokens.total)} tokens</span>}
            </div>

            {meta?.description && (
              <p class="mt-3 text-[13.5px] text-zinc-400 leading-relaxed line-clamp-2 max-w-[64ch]">
                {meta.description}
              </p>
            )}

            <div class="flex flex-wrap items-center gap-2.5 mt-5">
              <a
                class="inline-flex items-center gap-2 h-9 px-5 rounded-full bg-zinc-100 hover:bg-white text-zinc-950 text-[13px] font-semibold transition-colors"
                href={showStremioUrl}
              >
                <Icon icon={Play} size={13} strokeWidth={2.5} />
                Abrir no Stremio
              </a>

              {errorIds.length > 0 && (
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700 text-[13px] font-medium text-zinc-200 cursor-pointer"
                  onClick={() => onRetryShowErrors(errorIds)}
                >
                  <Icon icon={RotateCcw} size={13} />
                  Refazer erros ({errorIds.length})
                </button>
              )}

              {activeIds.length > 0 && (
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#B94A4A]/15 hover:bg-[#B94A4A]/25 border border-[#B94A4A]/35 text-[13px] font-medium text-[#E5A3A3] cursor-pointer"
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

      {/* Full-height Fluid Split: Episodes with Thumbnails (left) | Script & Telemetry (right) */}
      <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[440px_minmax(0,1fr)] xl:grid-cols-[480px_minmax(0,1fr)]">
        {/* Left: Episode Strip with real 16:9 thumbnails & titles */}
        <div class="overflow-y-auto px-5 md:px-8 xl:px-10 py-5 lg:border-r border-zinc-800/80">
          {seasons.length > 1 && (
            <div class="flex flex-wrap items-center gap-1.5 mb-4">
              <button
                type="button"
                class={`h-7 px-3 rounded-full text-xs cursor-pointer transition-colors ${
                  seasonFilter === "all"
                    ? "bg-zinc-100 text-zinc-950 font-medium"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
                }`}
                onClick={() => setSeasonFilter("all")}
              >
                Todas ({show.episodes.length})
              </button>
              {seasons.map((s) => (
                <button
                  key={s}
                  type="button"
                  class={`h-7 px-3 rounded-full text-xs cursor-pointer transition-colors ${
                    seasonFilter === s
                      ? "bg-zinc-100 text-zinc-950 font-medium"
                      : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
                  }`}
                  onClick={() => setSeasonFilter(s)}
                >
                  Temporada {s}
                </button>
              ))}
            </div>
          )}

          <div class="flex flex-col gap-1.5">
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
                  class={`group flex items-center gap-3.5 p-2 rounded-xl cursor-pointer transition-colors ${
                    isSel ? "bg-zinc-900 ring-1 ring-zinc-700/80" : "hover:bg-zinc-900/55"
                  }`}
                  onClick={() => onSelectEpisode(item.videoId)}
                >
                  {/* 16:9 Episode Thumbnail */}
                  <div class="relative w-[108px] h-[61px] rounded-lg overflow-hidden bg-zinc-900 border border-zinc-800/80 shrink-0 grid place-items-center">
                    {thumb && (
                      <img
                        src={thumb}
                        alt=""
                        loading="lazy"
                        class="w-full h-full object-cover"
                        onError={(e: Event) => {
                          (e.currentTarget as HTMLImageElement).style.display = "none";
                        }}
                      />
                    )}
                    <span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[10.5px] font-medium text-zinc-200 tabular-nums">
                      {parseEpCode(item.videoId, item.season, item.episode)}
                    </span>
                    {item.subtitle && (
                      <a
                        href={watchUrl}
                        title="Assistir no Stremio"
                        onClick={(e) => e.stopPropagation()}
                        class="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity grid place-items-center"
                      >
                        <span class="w-7 h-7 rounded-full bg-zinc-100 text-zinc-950 grid place-items-center">
                          <Icon icon={Play} size={12} strokeWidth={2.5} />
                        </span>
                      </a>
                    )}
                  </div>

                  {/* Episode title & status */}
                  <div class="flex-1 min-w-0">
                    <div class="text-[13.5px] font-medium text-zinc-100 truncate">
                      {info?.title || `Episódio ${item.episode ?? ""}`.trim()}
                    </div>
                    <div class="flex items-center gap-2 mt-1 text-xs text-zinc-500 tabular-nums">
                      <span class={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor(item.status)}`} />
                      <span
                        class={`truncate ${
                          item.status === "error" ? "text-[#DC8A8A]" : "text-zinc-400"
                        }`}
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

                  <div class="shrink-0" onClick={(e) => e.stopPropagation()}>
                    {(item.status === "error" || item.status === "cancelled") && (
                      <button
                        type="button"
                        title="Refazer"
                        class="w-7 h-7 rounded-full grid place-items-center text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
                        onClick={() => onRetryJob(item.videoId)}
                      >
                        <Icon icon={RotateCcw} size={13} />
                      </button>
                    )}
                    {(item.status === "running" || item.status === "queued") && (
                      <button
                        type="button"
                        title="Cancelar"
                        class="w-7 h-7 rounded-full grid place-items-center text-[#C86464] hover:bg-[#B94A4A]/20 cursor-pointer"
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

        {/* Right: Unified Episode Workspace (1 calm header bar + full-height content) */}
        {ep && (
          <div class="flex flex-col min-h-0 min-w-0">
            {/* Single unified bar: Episode identity + Tabs + Actions */}
            <div class="flex flex-wrap items-center justify-between gap-4 px-6 md:px-10 border-b border-zinc-800/80 shrink-0">
              <div class="flex items-center gap-6 min-w-0">
                <div class="py-3.5 min-w-0 hidden sm:block">
                  <span class="text-[13.5px] font-semibold text-zinc-100 tabular-nums">
                    {epCode}
                  </span>
                  {epTitle && (
                    <span class="text-[13px] text-zinc-500 ml-2 truncate">{epTitle}</span>
                  )}
                </div>

                <div class="flex items-center gap-5">
                  <button
                    type="button"
                    class={`relative inline-flex items-center gap-1.5 py-3.5 text-[13px] font-medium cursor-pointer transition-colors ${
                      activeSubTab === "subtitle"
                        ? "text-zinc-100 after:content-[''] after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-zinc-100"
                        : "text-zinc-500 hover:text-zinc-200"
                    }`}
                    onClick={() => onChangeSubTab("subtitle")}
                  >
                    <Icon icon={Captions} size={14} />
                    Legenda
                  </button>
                  <button
                    type="button"
                    class={`relative inline-flex items-center gap-1.5 py-3.5 text-[13px] font-medium cursor-pointer transition-colors ${
                      activeSubTab === "console"
                        ? "text-zinc-100 after:content-[''] after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-zinc-100"
                        : "text-zinc-500 hover:text-zinc-200"
                    }`}
                    onClick={() => onChangeSubTab("console")}
                  >
                    <Icon icon={Terminal} size={14} />
                    Console
                  </button>
                  <button
                    type="button"
                    class={`relative inline-flex items-center gap-1.5 py-3.5 text-[13px] font-medium cursor-pointer transition-colors ${
                      activeSubTab === "metrics"
                        ? "text-zinc-100 after:content-[''] after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-zinc-100"
                        : "text-zinc-500 hover:text-zinc-200"
                    }`}
                    onClick={() => onChangeSubTab("metrics")}
                  >
                    <Icon icon={BarChart3} size={14} />
                    Métricas
                  </button>
                </div>
              </div>

              <div class="flex items-center gap-1.5 py-2">
                {sub && (
                  <>
                    <a
                      class="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 transition-colors"
                      href={epStremioUrl}
                    >
                      <Icon icon={ExternalLink} size={12} />
                      Assistir
                    </a>
                    <a
                      class="w-8 h-8 rounded-full grid place-items-center text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 transition-colors"
                      href={`/srt/${encodeURIComponent(ep.videoId)}.srt`}
                      target="_blank"
                      title="Baixar arquivo .srt"
                    >
                      <Icon icon={Download} size={14} />
                    </a>
                    <button
                      type="button"
                      class="w-8 h-8 rounded-full grid place-items-center text-zinc-500 hover:text-[#DC8A8A] hover:bg-zinc-900 cursor-pointer transition-colors"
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
                    class="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
                    onClick={() => onRetryJob(ep.videoId)}
                  >
                    <Icon icon={RotateCcw} size={12} />
                    Refazer
                  </button>
                )}
                {(isRunning || isQueued) && (
                  <button
                    type="button"
                    class="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-[#B94A4A]/15 hover:bg-[#B94A4A]/25 text-xs text-[#E5A3A3] cursor-pointer"
                    onClick={() => onCancelJob(ep.videoId)}
                  >
                    <Icon icon={X} size={12} />
                    Cancelar
                  </button>
                )}
              </div>
            </div>

            {/* Tab Content */}
            {activeSubTab === "subtitle" && (
              <div class="flex-1 min-h-0 flex flex-col px-6 md:px-10 pt-5 pb-6">
                {sub ? (
                  <>
                    <div class="flex flex-wrap items-center justify-between gap-3 mb-4 shrink-0">
                      <div class="flex items-center gap-2 h-8 px-3 rounded-lg bg-zinc-900/90 border border-zinc-800 focus-within:border-zinc-600 w-full sm:w-72">
                        <Icon icon={Search} size={13} class="text-zinc-500" />
                        <input
                          class="flex-1 min-w-0 bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 outline-none"
                          value={cueFilter}
                          placeholder="Buscar fala ou tempo..."
                          onInput={(e) => setCueFilter((e.target as HTMLInputElement).value)}
                        />
                      </div>
                      <span class="text-xs text-zinc-500 tabular-nums">
                        {sub.cue_count} falas · fonte {sub.source_lang} (
                        {sub.source_kind === "embedded" ? "embutida" : "OpenSubtitles"})
                      </span>
                    </div>

                    {cuesLoading ? (
                      <div class="py-10 text-xs text-zinc-500">Carregando legenda...</div>
                    ) : (
                      <div class="flex-1 min-h-0 overflow-y-auto divide-y divide-zinc-900/90 pr-2">
                        {filteredCues.slice(0, 400).map((c) => (
                          <div
                            key={c.index}
                            class="grid grid-cols-[64px_minmax(0,1fr)] gap-4 py-2.5 text-[13.5px] leading-relaxed"
                          >
                            <span class="tabular-nums text-xs text-zinc-600 pt-0.5">{c.time}</span>
                            <span class="text-zinc-200 whitespace-pre-line max-w-[68ch]">
                              {c.text}
                            </span>
                          </div>
                        ))}
                        {filteredCues.length > 400 && (
                          <div class="py-4 text-xs text-zinc-500">
                            Mostrando 400 de {filteredCues.length} falas. Use a busca acima para
                            filtrar.
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div class="py-10 text-[13px] text-zinc-500">
                    Este episódio ainda não tem legenda salva. Veja o andamento na aba Console.
                  </div>
                )}
              </div>
            )}

            {activeSubTab === "console" && (
              <div class="flex-1 min-h-0 overflow-y-auto px-6 md:px-10 py-5 text-xs leading-relaxed tabular-nums">
                {job?.status === "error" && job.error && (
                  <div class="mb-4 px-3.5 py-2.5 rounded-lg bg-[#B94A4A]/12 border border-[#B94A4A]/35 text-[#E5A3A3] text-[13px]">
                    {job.error}
                  </div>
                )}
                {logs.length > 0 ? (
                  logs.map((l, idx) => (
                    <div
                      class="grid grid-cols-[64px_minmax(0,1fr)] gap-3 py-1.5 border-b border-zinc-900"
                      key={`${l.at}-${idx}`}
                    >
                      <span class="text-zinc-600">{fmtTs(l.at)}</span>
                      <span
                        class={
                          l.msg.startsWith("Erro:")
                            ? "text-[#DC8A8A] break-words"
                            : "text-zinc-300 break-words"
                        }
                      >
                        {l.msg}
                      </span>
                    </div>
                  ))
                ) : (
                  <div class="py-8 text-zinc-500">
                    Nenhum log em memória para este episódio.
                  </div>
                )}
              </div>
            )}

            {activeSubTab === "metrics" && (
              <div class="flex-1 min-h-0 overflow-y-auto px-6 md:px-10 py-5">
                {tot > 0 && (
                  <div class="mb-6 max-w-2xl">
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-zinc-800/80">
                      <div>
                        <div class="text-xs text-zinc-500">Total</div>
                        <div class="mt-1 tabular-nums text-xl font-semibold text-zinc-100">
                          {fmtTok(tot)}
                        </div>
                      </div>
                      <div>
                        <div class="text-xs text-zinc-500">Input</div>
                        <div class="mt-1 tabular-nums text-xl font-semibold text-zinc-100">
                          {fmtTok(inp)}
                          <span class="text-xs font-normal text-zinc-500 ml-1.5">{pct(inp)}</span>
                        </div>
                      </div>
                      <div>
                        <div class="text-xs text-zinc-500">Output</div>
                        <div class="mt-1 tabular-nums text-xl font-semibold text-zinc-100">
                          {fmtTok(out)}
                          <span class="text-xs font-normal text-zinc-500 ml-1.5">{pct(out)}</span>
                        </div>
                      </div>
                      <div>
                        <div class="text-xs text-zinc-500">Think</div>
                        <div class="mt-1 tabular-nums text-xl font-semibold text-zinc-100">
                          {fmtTok(thk)}
                          <span class="text-xs font-normal text-zinc-500 ml-1.5">{pct(thk)}</span>
                        </div>
                      </div>
                    </div>
                    <div class="mt-3">
                      <TokenBar input={inp} output={out} reasoning={thk} lg />
                    </div>
                  </div>
                )}

                {reqs.length > 0 ? (
                  <div class="divide-y divide-zinc-800/80 max-w-3xl">
                    {reqs.map((r, idx) => {
                      const rIn = Number(r.input || 0);
                      const rCache = Number(r.cacheRead || 0);
                      const rOut = Number(r.output || 0);
                      const rThk = Number(r.reasoning || 0);
                      const rTot = rIn + rOut + rThk;
                      const rKey = `${ep.videoId}|${r.label}|${r.at ?? idx}`;
                      const isOpen = Boolean(openReasons[rKey]);

                      return (
                        <div class="py-3.5" key={rKey}>
                          <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="text-[13.5px] font-medium text-zinc-100">{r.label}</span>
                            <div class="flex items-center gap-3 tabular-nums text-xs text-zinc-400">
                              <span class={r.cuesGot < r.cuesSent ? "text-[#D98B6C]" : ""}>
                                {r.cuesGot}/{r.cuesSent} falas
                              </span>
                              <span>{fmtHuman(r.durationMs)}</span>
                              <span class="text-zinc-500">{r.model.split("/").pop()}</span>
                              <span
                                class={
                                  r.finish && r.finish !== "stop" ? "text-[#D98B6C]" : "text-zinc-500"
                                }
                              >
                                {r.finish || "stop"}
                              </span>
                            </div>
                          </div>

                          {rTot > 0 && (
                            <div class="mt-2 flex flex-wrap items-center gap-4 text-xs text-zinc-500 tabular-nums">
                              <span>
                                Input <strong class="text-zinc-300 font-medium">{fmtTok(rIn)}</strong>
                                {rCache ? ` (+${fmtTok(rCache)})` : ""}
                              </span>
                              <span>
                                Output <strong class="text-zinc-300 font-medium">{fmtTok(rOut)}</strong>
                              </span>
                              <span>
                                Think <strong class="text-zinc-300 font-medium">{fmtTok(rThk)}</strong>
                              </span>
                            </div>
                          )}

                          {r.reasoningText && (
                            <>
                              <button
                                type="button"
                                class="mt-2 inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
                                onClick={() =>
                                  setOpenReasons((prev) => ({ ...prev, [rKey]: !prev[rKey] }))
                                }
                              >
                                <Icon icon={isOpen ? ChevronUp : ChevronDown} size={13} />
                                {isOpen ? "Ocultar reasoning" : "Ver reasoning do modelo"}
                              </button>
                              {isOpen && (
                                <pre class="mt-2 p-3 rounded-lg bg-zinc-950 border-l-2 border-zinc-600 text-zinc-300 text-xs leading-relaxed whitespace-pre-wrap break-words max-h-60 overflow-y-auto">
                                  {r.reasoningText}
                                </pre>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div class="py-8 text-[13px] text-zinc-500">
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
