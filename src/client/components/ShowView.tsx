import { useMemo, useState, type FC } from "hono/jsx/dom";
import {
  ArrowLeft,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Play,
  RotateCcw,
  Terminal,
  Trash2,
  X,
} from "lucide";
import { fmtClock, fmtHuman, fmtTok, fmtTs, parseEpCode, parseJsonArr, posterUrl } from "../format";
import type { LogEntry, MergedEpisode, RequestLog, ShowGroup } from "../types";
import { Icon } from "./Icon";
import { TokenBar } from "./TokenBar";

interface ShowViewProps {
  show: ShowGroup;
  selectedVideoId: string | null;
  activeSubTab: "console" | "metrics";
  now: number;
  onBack: () => void;
  onSelectEpisode: (videoId: string) => void;
  onChangeSubTab: (tab: "console" | "metrics") => void;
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

  return (
    <div class="flex-1 overflow-y-auto px-5 md:px-10 pt-1 pb-14">
      <div class="max-w-[1360px] mx-auto w-full">
        {/* Back link */}
        <div class="mb-5">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 text-[13px] text-zinc-400 hover:text-zinc-100 cursor-pointer transition-colors"
            onClick={onBack}
          >
            <Icon icon={ArrowLeft} size={15} />
            Voltar para biblioteca
          </button>
        </div>

        {/* Show header + aggregate data */}
        <div class="flex flex-col md:flex-row gap-6 items-start pb-6 mb-6 border-b border-zinc-800/90">
          <img
            class="w-[88px] h-[132px] rounded-xl object-cover bg-zinc-900 border border-zinc-800 shrink-0"
            src={posterUrl(show.imdbId)}
            alt={show.title}
            onError={(e: Event) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />

          <div class="flex-1 min-w-0 w-full">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div class="min-w-0">
                <h2 class="text-2xl font-semibold tracking-tight text-zinc-100 truncate">
                  {show.title}
                </h2>
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 mt-1 tabular-nums">
                  <span>{show.imdbId}</span>
                  <span>
                    <strong class="text-zinc-200 font-medium">{show.doneCount}</strong>/{show.episodes.length} legendas prontas
                  </span>
                  {show.avgMs != null && (
                    <span>
                      Média <strong class="text-zinc-200 font-medium">{fmtHuman(show.avgMs)}</strong>/ep
                    </span>
                  )}
                  {showTokens.total > 0 && (
                    <span>
                      <strong class="text-zinc-200 font-medium">{fmtTok(showTokens.total)}</strong> tokens no total
                    </span>
                  )}
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                {errorIds.length > 0 && (
                  <button
                    type="button"
                    class="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 cursor-pointer"
                    onClick={() => onRetryShowErrors(errorIds)}
                  >
                    <Icon icon={RotateCcw} size={12} />
                    Refazer erros ({errorIds.length})
                  </button>
                )}
                {activeIds.length > 0 && (
                  <button
                    type="button"
                    class="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-[#B94A4A]/15 hover:bg-[#B94A4A]/25 border border-[#B94A4A]/35 text-xs font-medium text-[#E5A3A3] cursor-pointer"
                    onClick={() => onCancelShowActive(activeIds)}
                  >
                    <Icon icon={X} size={12} />
                    Cancelar ativos
                  </button>
                )}
                <a
                  class="inline-flex items-center gap-1.5 h-8 px-4 rounded-full bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition-colors"
                  href={showStremioUrl}
                >
                  <Icon icon={ExternalLink} size={12} />
                  Abrir no Stremio
                </a>
              </div>
            </div>

            {showTokens.total > 0 && (
              <div class="mt-4 max-w-md">
                <TokenBar
                  input={showTokens.inp}
                  output={showTokens.out}
                  reasoning={showTokens.thk}
                />
                <div class="flex items-center gap-4 mt-1.5 text-[11px] text-zinc-500 tabular-nums">
                  <span class="inline-flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-xs bg-zinc-500" />
                    Input {fmtTok(showTokens.inp)}
                  </span>
                  <span class="inline-flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-xs bg-zinc-200" />
                    Output {fmtTok(showTokens.out)}
                  </span>
                  <span class="inline-flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-xs bg-zinc-700" />
                    Think {fmtTok(showTokens.thk)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Season filter pills when multiple seasons exist */}
        {seasons.length > 1 && (
          <div class="flex flex-wrap items-center gap-1.5 mb-4">
            <button
              type="button"
              class={`h-7 px-3 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                seasonFilter === "all"
                  ? "bg-zinc-100 text-zinc-950"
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
                class={`h-7 px-3 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                  seasonFilter === s
                    ? "bg-zinc-100 text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
                }`}
                onClick={() => setSeasonFilter(s)}
              >
                Temporada {s}
              </button>
            ))}
          </div>
        )}

        {/* Main 2-column detail layout: Episodes (left) + Selected Episode Data (right) */}
        <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-6 items-start">
          {/* Episodes list */}
          <div class="border border-zinc-800/90 rounded-2xl overflow-hidden bg-[#111113]">
            <div class="grid grid-cols-[66px_minmax(0,1fr)_auto] sm:grid-cols-[66px_minmax(0,1fr)_68px_62px_auto] items-center gap-3 px-4 h-9 text-xs font-medium text-zinc-500 border-b border-zinc-800/90 bg-zinc-950/60">
              <span>Ep</span>
              <span>Status</span>
              <span class="hidden sm:block text-right">Tokens</span>
              <span class="hidden sm:block text-right">Tempo</span>
              <span class="text-right">Ação</span>
            </div>

            <div class="divide-y divide-zinc-800/60">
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
                    class={`grid grid-cols-[66px_minmax(0,1fr)_auto] sm:grid-cols-[66px_minmax(0,1fr)_68px_62px_auto] items-center gap-3 px-4 py-2.5 cursor-pointer transition-colors ${
                      isSel ? "bg-zinc-800/75" : "hover:bg-zinc-900/70"
                    }`}
                    onClick={() => onSelectEpisode(item.videoId)}
                  >
                    <span class="tabular-nums text-xs font-semibold text-zinc-200">
                      {parseEpCode(item.videoId, item.season, item.episode)}
                    </span>

                    <div class="flex items-center gap-2 min-w-0">
                      <span class={`w-2 h-2 rounded-full shrink-0 ${dotColor(item.status)}`} />
                      <span
                        class={`text-xs truncate ${
                          item.status === "error" ? "text-[#DC8A8A]" : "text-zinc-400"
                        }`}
                      >
                        {item.status === "error" && item.job?.error
                          ? item.job.error
                          : item.subtitle
                            ? `${item.subtitle.cue_count} falas · ${item.subtitle.source_lang}`
                            : STATUS_LABEL[item.status]}
                      </span>
                    </div>

                    <span class="hidden sm:block tabular-nums text-xs text-zinc-400 text-right">
                      {itemTot > 0 ? fmtTok(itemTot) : "—"}
                    </span>

                    <span class="hidden sm:block tabular-nums text-xs text-zinc-500 text-right">
                      {item.status === "running" && item.job?.started_at
                        ? fmtClock(Math.max(0, now - item.job.started_at))
                        : fmtHuman(item.durationMs)}
                    </span>

                    <div
                      class="flex items-center gap-1 justify-end"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {item.subtitle && (
                        <a
                          class="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-medium transition-colors"
                          href={watchUrl}
                          title="Assistir no Stremio"
                        >
                          <Icon icon={Play} size={11} />
                          Assistir
                        </a>
                      )}
                      {(item.status === "error" || item.status === "cancelled") && (
                        <button
                          type="button"
                          class="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 cursor-pointer"
                          onClick={() => onRetryJob(item.videoId)}
                        >
                          <Icon icon={RotateCcw} size={11} />
                          Refazer
                        </button>
                      )}
                      {(item.status === "running" || item.status === "queued") && (
                        <button
                          type="button"
                          class="inline-flex items-center h-7 px-2.5 rounded-full bg-[#B94A4A]/15 hover:bg-[#B94A4A]/25 text-xs text-[#E5A3A3] cursor-pointer"
                          onClick={() => onCancelJob(item.videoId)}
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right-hand Episode Detail Card (Console & Metrics) */}
          {ep && (
            <div class="border border-zinc-800/90 rounded-2xl overflow-hidden bg-[#111113] flex flex-col lg:sticky lg:top-4 max-h-[calc(100vh-140px)]">
              <div class="flex flex-wrap items-center justify-between gap-3 px-5 pt-3.5 border-b border-zinc-800">
                <div class="flex items-center gap-5">
                  <button
                    type="button"
                    class={`relative inline-flex items-center gap-1.5 pb-3 text-[13px] font-medium cursor-pointer transition-colors ${
                      activeSubTab === "metrics"
                        ? "text-zinc-100 after:content-[''] after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-zinc-100"
                        : "text-zinc-500 hover:text-zinc-200"
                    }`}
                    onClick={() => onChangeSubTab("metrics")}
                  >
                    <Icon icon={BarChart3} size={14} />
                    Métricas
                  </button>
                  <button
                    type="button"
                    class={`relative inline-flex items-center gap-1.5 pb-3 text-[13px] font-medium cursor-pointer transition-colors ${
                      activeSubTab === "console"
                        ? "text-zinc-100 after:content-[''] after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-zinc-100"
                        : "text-zinc-500 hover:text-zinc-200"
                    }`}
                    onClick={() => onChangeSubTab("console")}
                  >
                    <Icon icon={Terminal} size={14} />
                    Console ({logs.length})
                  </button>
                </div>

                <div class="flex items-center gap-3 pb-3 text-xs">
                  <span class="tabular-nums font-semibold text-zinc-200">
                    {parseEpCode(ep.videoId, ep.season, ep.episode)}
                  </span>
                  {sub && (
                    <>
                      <a
                        class="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-100"
                        href={`/srt/${encodeURIComponent(ep.videoId)}.srt`}
                        target="_blank"
                      >
                        <Icon icon={Download} size={12} />
                        .srt
                      </a>
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 text-[#C86464] hover:text-[#E08A8A] cursor-pointer"
                        onClick={() => onDeleteSubtitle(ep.videoId)}
                      >
                        <Icon icon={Trash2} size={12} />
                        Remover
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* 1-line status strip */}
              <div class="flex flex-wrap items-center justify-between gap-2 px-5 py-2 border-b border-zinc-800/80 bg-[#09090B] text-xs text-zinc-500 tabular-nums">
                <div class="flex items-center gap-3">
                  <span>{ep.videoId}</span>
                  <span class="inline-flex items-center gap-1.5 text-zinc-300">
                    <span class={`w-1.5 h-1.5 rounded-full ${dotColor(ep.status)}`} />
                    {STATUS_LABEL[ep.status]}
                  </span>
                </div>
                <div class="flex items-center gap-3">
                  {elapsed != null && (
                    <span>{isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}</span>
                  )}
                  {sub && (
                    <a class="text-zinc-200 hover:text-white font-medium" href={epStremioUrl}>
                      Abrir episódio
                    </a>
                  )}
                </div>
              </div>

              {activeSubTab === "console" ? (
                <div class="flex-1 bg-[#09090B] overflow-y-auto px-5 py-4 text-xs leading-relaxed tabular-nums">
                  {job?.status === "error" && job.error && (
                    <div class="mb-3.5 px-3.5 py-2.5 rounded-lg bg-[#B94A4A]/12 border border-[#B94A4A]/35 text-[#E5A3A3] text-[13px]">
                      {job.error}
                    </div>
                  )}
                  {logs.length > 0 ? (
                    logs.map((l, idx) => (
                      <div
                        class="grid grid-cols-[64px_minmax(0,1fr)] gap-3 py-1 border-b border-zinc-900"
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
                    <div class="text-zinc-600">
                      Nenhum log de execução salvo para este episódio.
                    </div>
                  )}
                </div>
              ) : (
                <div class="flex-1 overflow-y-auto px-5 py-4">
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3.5">
                    <div class="bg-zinc-900/60 border border-zinc-800 rounded-xl px-3 py-2.5">
                      <div class="text-[11px] text-zinc-500">Total</div>
                      <div class="mt-0.5 tabular-nums text-[16px] font-semibold text-zinc-100">
                        {fmtTok(tot)}
                      </div>
                      <div class="tabular-nums text-[11px] text-zinc-500">
                        {reqs.length} {reqs.length === 1 ? "lote" : "lotes"}
                      </div>
                    </div>
                    <div class="bg-zinc-900/60 border border-zinc-800 rounded-xl px-3 py-2.5">
                      <div class="flex items-center gap-1.5 text-[11px] text-zinc-500">
                        <span class="w-2 h-2 rounded-xs bg-zinc-500" />
                        Input
                      </div>
                      <div class="mt-0.5 tabular-nums text-[16px] font-semibold text-zinc-100">
                        {fmtTok(inp)}
                      </div>
                      <div class="tabular-nums text-[11px] text-zinc-500">{pct(inp)}</div>
                    </div>
                    <div class="bg-zinc-900/60 border border-zinc-800 rounded-xl px-3 py-2.5">
                      <div class="flex items-center gap-1.5 text-[11px] text-zinc-500">
                        <span class="w-2 h-2 rounded-xs bg-zinc-200" />
                        Output
                      </div>
                      <div class="mt-0.5 tabular-nums text-[16px] font-semibold text-zinc-100">
                        {fmtTok(out)}
                      </div>
                      <div class="tabular-nums text-[11px] text-zinc-500">{pct(out)}</div>
                    </div>
                    <div class="bg-zinc-900/60 border border-zinc-800 rounded-xl px-3 py-2.5">
                      <div class="flex items-center gap-1.5 text-[11px] text-zinc-500">
                        <span class="w-2 h-2 rounded-xs bg-zinc-700" />
                        Think
                      </div>
                      <div class="mt-0.5 tabular-nums text-[16px] font-semibold text-zinc-100">
                        {fmtTok(thk)}
                      </div>
                      <div class="tabular-nums text-[11px] text-zinc-500">{pct(thk)}</div>
                    </div>
                  </div>

                  <TokenBar input={inp} output={out} reasoning={thk} lg />

                  <div class="flex flex-col gap-2.5 mt-4">
                    {reqs.length > 0 ? (
                      reqs.map((r, idx) => {
                        const rIn = Number(r.input || 0);
                        const rCache = Number(r.cacheRead || 0);
                        const rOut = Number(r.output || 0);
                        const rThk = Number(r.reasoning || 0);
                        const rKey = `${ep.videoId}|${r.label}|${r.at ?? idx}`;
                        const isOpen = Boolean(openReasons[rKey]);

                        return (
                          <div
                            class="bg-zinc-900/50 border border-zinc-800 rounded-xl px-4 py-3"
                            key={rKey}
                          >
                            <div class="flex items-center justify-between gap-2 mb-2">
                              <span class="text-[13px] font-semibold text-zinc-100">{r.label}</span>
                              <div class="flex items-center gap-2.5 tabular-nums text-xs text-zinc-400">
                                <span class={r.cuesGot < r.cuesSent ? "text-[#D98B6C]" : ""}>
                                  {r.cuesGot}/{r.cuesSent} falas
                                </span>
                                <span>{fmtHuman(r.durationMs)}</span>
                                <span
                                  class={r.finish && r.finish !== "stop" ? "text-[#D98B6C]" : ""}
                                >
                                  {r.finish || "stop"}
                                </span>
                              </div>
                            </div>

                            <TokenBar input={rIn} output={rOut} reasoning={rThk} />

                            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5 text-xs">
                              <div>
                                <span class="block text-[11px] text-zinc-500">Input</span>
                                <span class="tabular-nums text-zinc-200">
                                  {fmtTok(rIn)}
                                  {rCache ? ` (+${fmtTok(rCache)})` : ""}
                                </span>
                              </div>
                              <div>
                                <span class="block text-[11px] text-zinc-500">Output</span>
                                <span class="tabular-nums text-zinc-200">{fmtTok(rOut)}</span>
                              </div>
                              <div>
                                <span class="block text-[11px] text-zinc-500">Think</span>
                                <span class="tabular-nums text-zinc-200">{fmtTok(rThk)}</span>
                              </div>
                              <div>
                                <span class="block text-[11px] text-zinc-500">Modelo</span>
                                <span class="tabular-nums text-[11px] text-zinc-200 truncate block">
                                  {r.model.split("/").pop()}
                                </span>
                              </div>
                            </div>

                            {r.reasoningText && (
                              <>
                                <button
                                  type="button"
                                  class="mt-2.5 w-full px-3 py-1.5 rounded-lg border border-zinc-800 hover:border-zinc-700 bg-[#09090B] text-xs text-zinc-400 hover:text-zinc-100 flex items-center justify-between cursor-pointer"
                                  onClick={() =>
                                    setOpenReasons((prev) => ({ ...prev, [rKey]: !prev[rKey] }))
                                  }
                                >
                                  <span>Reasoning do modelo</span>
                                  <Icon icon={isOpen ? ChevronUp : ChevronDown} size={14} />
                                </button>
                                {isOpen && (
                                  <pre class="mt-2 p-3 rounded-lg bg-[#09090B] border-l-2 border-zinc-500 text-zinc-300 text-xs leading-relaxed whitespace-pre-wrap break-words max-h-60 overflow-y-auto">
                                    {r.reasoningText}
                                  </pre>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div class="text-xs text-zinc-500">
                        As métricas por lote aparecem assim que o modelo responder.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
