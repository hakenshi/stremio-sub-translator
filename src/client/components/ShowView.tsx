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
  posterUrl,
  type PreviewCue,
} from "../format";
import type { LogEntry, MergedEpisode, RequestLog, ShowGroup } from "../types";
import { Icon } from "./Icon";
import { TokenBar } from "./TokenBar";

export type EpisodeTab = "subtitle" | "console" | "metrics";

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
  const [openReasons, setOpenReasons] = useState<Record<string, boolean>>({});
  const [seasonFilter, setSeasonFilter] = useState<number | "all">("all");
  const [cueFilter, setCueFilter] = useState("");
  const [cues, setCues] = useState<PreviewCue[]>([]);
  const [cuesLoading, setCuesLoading] = useState(false);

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

  // Load real PT-BR subtitle lines whenever a translated episode is selected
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

  const hasAnyTokens = showTokens.total > 0;
  const epCode = ep ? parseEpCode(ep.videoId, ep.season, ep.episode) : "";

  return (
    <div class="flex-1 overflow-y-auto bg-[#09090B]">
      {/* Cinema Backdrop Hero */}
      <div class="relative overflow-hidden border-b border-zinc-800/80">
        <img
          src={backdropUrl(show.imdbId)}
          alt=""
          class="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-[0.16] scale-105 blur-[1px]"
          onError={(e: Event) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
        <div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/75 to-[#09090B]/40" />
        <div class="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#09090B]/90 via-transparent to-[#09090B]/80" />

        <div class="relative max-w-[1380px] mx-auto px-6 md:px-10 pt-5 pb-8">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 text-[13px] text-zinc-400 hover:text-zinc-100 cursor-pointer transition-colors mb-7"
            onClick={onBack}
          >
            <Icon icon={ArrowLeft} size={15} />
            Biblioteca
          </button>

          <div class="flex flex-col sm:flex-row gap-6 items-start sm:items-end">
            <img
              class="w-[96px] h-[144px] rounded-xl object-cover bg-zinc-900 ring-1 ring-white/10 shadow-2xl shadow-black/80 shrink-0"
              src={posterUrl(show.imdbId)}
              alt={show.title}
              onError={(e: Event) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />

            <div class="flex-1 min-w-0 w-full">
              <h2 class="text-[28px] md:text-[32px] font-semibold tracking-tight text-zinc-50 leading-tight">
                {show.title}
              </h2>

              <div class="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-zinc-400 mt-2.5 tabular-nums">
                <span>
                  <strong class="text-zinc-100 font-medium">{show.doneCount}</strong> de{" "}
                  {show.episodes.length}{" "}
                  {show.episodes.length === 1 ? "episódio traduzido" : "episódios traduzidos"}
                </span>
                {show.avgMs != null && (
                  <span>
                    Média <strong class="text-zinc-100 font-medium">{fmtHuman(show.avgMs)}</strong> por episódio
                  </span>
                )}
                {hasAnyTokens && (
                  <span>
                    <strong class="text-zinc-100 font-medium">{fmtTok(showTokens.total)}</strong> tokens
                  </span>
                )}
                <span class="text-zinc-600">{show.imdbId}</span>
              </div>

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
                    class="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[13px] font-medium text-zinc-200 cursor-pointer"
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
      </div>

      {/* Architectural Hairline Split Workspace (NO duplicate SaaS boxes!) */}
      <div class="max-w-[1380px] mx-auto px-6 md:px-10">
        <div class="grid grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] xl:grid-cols-[420px_minmax(0,1fr)]">
          {/* Left column: clean borderless episode list */}
          <div class="py-6 lg:pr-8 lg:border-r border-zinc-800/80">
            <div class="flex items-center justify-between gap-2 mb-3">
              <span class="text-xs font-medium text-zinc-500">
                Episódios ({visibleEpisodes.length})
              </span>

              {seasons.length > 1 && (
                <div class="flex items-center gap-1">
                  <button
                    type="button"
                    class={`h-6 px-2.5 rounded-full text-xs cursor-pointer transition-colors ${
                      seasonFilter === "all"
                        ? "bg-zinc-200 text-zinc-950 font-medium"
                        : "text-zinc-500 hover:text-zinc-200"
                    }`}
                    onClick={() => setSeasonFilter("all")}
                  >
                    Todas
                  </button>
                  {seasons.map((s) => (
                    <button
                      key={s}
                      type="button"
                      class={`h-6 px-2.5 rounded-full text-xs cursor-pointer transition-colors ${
                        seasonFilter === s
                          ? "bg-zinc-200 text-zinc-950 font-medium"
                          : "text-zinc-500 hover:text-zinc-200"
                      }`}
                      onClick={() => setSeasonFilter(s)}
                    >
                      T{s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div class="flex flex-col">
              {visibleEpisodes.map((item) => {
                const isSel = item.videoId === ep?.videoId;
                const itemTot = item.inputTokens + item.outputTokens + item.reasoningTokens;
                const watchUrl =
                  item.mediaType === "movie"
                    ? `stremio:///detail/movie/${encodeURIComponent(item.imdbId)}`
                    : `stremio:///detail/series/${encodeURIComponent(item.imdbId)}/${encodeURIComponent(item.videoId)}`;

                return (
                  <div
                    key={item.videoId}
                    class={`group flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition-colors ${
                      isSel ? "bg-zinc-900 text-zinc-50" : "hover:bg-zinc-900/50 text-zinc-300"
                    }`}
                    onClick={() => onSelectEpisode(item.videoId)}
                  >
                    <div class="flex items-center gap-3 min-w-0">
                      <span class={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor(item.status)}`} />
                      <span class="tabular-nums text-[13px] font-semibold w-14 shrink-0">
                        {parseEpCode(item.videoId, item.season, item.episode)}
                      </span>
                      <span
                        class={`text-xs truncate ${
                          item.status === "error" ? "text-[#DC8A8A]" : "text-zinc-500"
                        }`}
                      >
                        {item.status === "error" && item.job?.error
                          ? item.job.error
                          : item.subtitle
                            ? `${item.subtitle.cue_count} falas · ${item.subtitle.source_lang}`
                            : STATUS_LABEL[item.status]}
                      </span>
                    </div>

                    <div
                      class="flex items-center gap-2.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {hasAnyTokens && itemTot > 0 && (
                        <span class="tabular-nums text-[11px] text-zinc-600">{fmtTok(itemTot)}</span>
                      )}
                      <span class="tabular-nums text-xs text-zinc-500 w-9 text-right">
                        {item.status === "running" && item.job?.started_at
                          ? fmtClock(Math.max(0, now - item.job.started_at))
                          : fmtHuman(item.durationMs)}
                      </span>

                      {item.subtitle && (
                        <a
                          href={watchUrl}
                          title="Assistir episódio no Stremio"
                          class="w-7 h-7 rounded-full grid place-items-center text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
                        >
                          <Icon icon={Play} size={13} />
                        </a>
                      )}
                      {(item.status === "error" || item.status === "cancelled") && (
                        <button
                          type="button"
                          title="Refazer tradução"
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

          {/* Right column: Selected Episode Content (Subtitle Preview / Console / Metrics) */}
          {ep && (
            <div class="py-6 lg:pl-8 min-w-0">
              {/* Episode Header + Actions */}
              <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
                <div class="flex items-center gap-3">
                  <h3 class="text-lg font-semibold text-zinc-100 tabular-nums">{epCode}</h3>
                  <span class="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                    <span class={`w-1.5 h-1.5 rounded-full ${dotColor(ep.status)}`} />
                    {STATUS_LABEL[ep.status]}
                  </span>
                  {elapsed != null && (
                    <span class="text-xs text-zinc-500 tabular-nums">
                      {isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}
                    </span>
                  )}
                </div>

                <div class="flex flex-wrap items-center gap-2 text-xs">
                  {sub && (
                    <>
                      <a
                        class="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-medium transition-colors"
                        href={epStremioUrl}
                      >
                        <Icon icon={ExternalLink} size={12} />
                        Assistir episódio
                      </a>
                      <a
                        class="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 transition-colors"
                        href={`/srt/${encodeURIComponent(ep.videoId)}.srt`}
                        target="_blank"
                      >
                        <Icon icon={Download} size={13} />
                        .srt
                      </a>
                      <button
                        type="button"
                        class="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-zinc-500 hover:text-[#DC8A8A] hover:bg-zinc-900 cursor-pointer transition-colors"
                        onClick={() => onDeleteSubtitle(ep.videoId)}
                      >
                        <Icon icon={Trash2} size={13} />
                        Remover
                      </button>
                    </>
                  )}
                  {(ep.status === "error" || ep.status === "cancelled") && (
                    <button
                      type="button"
                      class="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-zinc-100 hover:bg-white text-zinc-950 font-semibold cursor-pointer"
                      onClick={() => onRetryJob(ep.videoId)}
                    >
                      <Icon icon={RotateCcw} size={12} />
                      Refazer tradução
                    </button>
                  )}
                  {(isRunning || isQueued) && (
                    <button
                      type="button"
                      class="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-[#B94A4A]/15 hover:bg-[#B94A4A]/25 text-[#E5A3A3] cursor-pointer"
                      onClick={() => onCancelJob(ep.videoId)}
                    >
                      <Icon icon={X} size={12} />
                      Cancelar
                    </button>
                  )}
                </div>
              </div>

              {/* Episode Tabs */}
              <div class="flex items-center gap-6 border-b border-zinc-800/80 mb-5">
                <button
                  type="button"
                  class={`relative inline-flex items-center gap-2 py-3 text-[13px] font-medium cursor-pointer transition-colors ${
                    activeSubTab === "subtitle"
                      ? "text-zinc-100 after:content-[''] after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-zinc-100"
                      : "text-zinc-500 hover:text-zinc-200"
                  }`}
                  onClick={() => onChangeSubTab("subtitle")}
                >
                  <Icon icon={Captions} size={14} />
                  Legenda {sub ? `(${sub.cue_count})` : ""}
                </button>
                <button
                  type="button"
                  class={`relative inline-flex items-center gap-2 py-3 text-[13px] font-medium cursor-pointer transition-colors ${
                    activeSubTab === "console"
                      ? "text-zinc-100 after:content-[''] after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-zinc-100"
                      : "text-zinc-500 hover:text-zinc-200"
                  }`}
                  onClick={() => onChangeSubTab("console")}
                >
                  <Icon icon={Terminal} size={14} />
                  Console {logs.length > 0 ? `(${logs.length})` : ""}
                </button>
                <button
                  type="button"
                  class={`relative inline-flex items-center gap-2 py-3 text-[13px] font-medium cursor-pointer transition-colors ${
                    activeSubTab === "metrics"
                      ? "text-zinc-100 after:content-[''] after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-zinc-100"
                      : "text-zinc-500 hover:text-zinc-200"
                  }`}
                  onClick={() => onChangeSubTab("metrics")}
                >
                  <Icon icon={BarChart3} size={14} />
                  Métricas {reqs.length > 0 ? `(${reqs.length})` : ""}
                </button>
              </div>

              {/* TAB: SUBTITLE SCRIPT PREVIEW */}
              {activeSubTab === "subtitle" && (
                <div>
                  {sub ? (
                    <>
                      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
                        <div class="flex items-center gap-2 h-8 px-3 rounded-lg bg-zinc-900 border border-zinc-800 focus-within:border-zinc-600 w-full sm:w-72">
                          <Icon icon={Search} size={13} class="text-zinc-500" />
                          <input
                            class="flex-1 min-w-0 bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 outline-none"
                            value={cueFilter}
                            placeholder="Buscar fala ou tempo (ex: 00:04)..."
                            onInput={(e) => setCueFilter((e.target as HTMLInputElement).value)}
                          />
                        </div>
                        <span class="text-xs text-zinc-500 tabular-nums">
                          Fonte: {sub.source_lang} ({sub.source_kind === "embedded" ? "embutida no vídeo" : "OpenSubtitles"})
                        </span>
                      </div>

                      {cuesLoading ? (
                        <div class="py-10 text-xs text-zinc-500">Carregando legenda...</div>
                      ) : (
                        <div class="divide-y divide-zinc-900 max-h-[58vh] overflow-y-auto pr-2">
                          {filteredCues.slice(0, 300).map((c) => (
                            <div
                              key={c.index}
                              class="grid grid-cols-[64px_minmax(0,1fr)] gap-4 py-2.5 text-[13.5px] leading-relaxed"
                            >
                              <span class="tabular-nums text-xs text-zinc-600 pt-0.5">{c.time}</span>
                              <span class="text-zinc-200 whitespace-pre-line">{c.text}</span>
                            </div>
                          ))}
                          {filteredCues.length > 300 && (
                            <div class="py-4 text-xs text-zinc-500">
                              Mostrando 300 de {filteredCues.length} falas. Use a busca acima para
                              filtrar.
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    <div class="py-10 text-[13px] text-zinc-500">
                      Este episódio ainda não tem legenda traduzida salva. Acompanhe o andamento na
                      aba Console.
                    </div>
                  )}
                </div>
              )}

              {/* TAB: CONSOLE LOGS */}
              {activeSubTab === "console" && (
                <div class="max-h-[60vh] overflow-y-auto pr-2 text-xs leading-relaxed tabular-nums">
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
                      Nenhum log em memória para este episódio (episódios antigos mantêm a legenda
                      salva na aba Legenda).
                    </div>
                  )}
                </div>
              )}

              {/* TAB: METRICS */}
              {activeSubTab === "metrics" && (
                <div>
                  {tot > 0 && (
                    <div class="mb-6">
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
                    <div class="divide-y divide-zinc-800/80">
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
                                  class={r.finish && r.finish !== "stop" ? "text-[#D98B6C]" : "text-zinc-500"}
                                >
                                  {r.finish || "stop"}
                                </span>
                              </div>
                            </div>

                            {rTot > 0 && (
                              <div class="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-zinc-500 tabular-nums">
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
                                  class="mt-2.5 inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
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
    </div>
  );
};
