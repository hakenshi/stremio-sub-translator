import { useEffect, useState, type FC } from "hono/jsx/dom";
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Download,
  ListVideo,
  Play,
  RotateCcw,
  Terminal,
  Trash2,
  X,
} from "lucide";
import { fmtClock, fmtHuman, fmtTok, fmtTs, parseEpCode, parseJsonArr, posterUrl } from "../format";
import type { DrawerTab, LogEntry, MergedEpisode, RequestLog, ShowGroup } from "../types";
import { Icon } from "./Icon";
import { TokenBar } from "./TokenBar";

interface ShowDrawerProps {
  show: ShowGroup | null;
  selectedVideoId: string | null;
  activeTab: DrawerTab;
  now: number;
  onChangeTab: (tab: DrawerTab) => void;
  onSelectEpisode: (videoId: string) => void;
  onClose: () => void;
  onCancelJob: (videoId: string) => void;
  onRetryJob: (videoId: string) => void;
  onDeleteSubtitle: (videoId: string) => void;
}

const STATUS_LABEL: Record<MergedEpisode["status"], string> = {
  done: "Legenda pronta",
  running: "Traduzindo agora",
  queued: "Aguardando na fila",
  error: "Erro na tradução",
  cancelled: "Cancelado",
};

function dotColor(status: MergedEpisode["status"]): string {
  if (status === "done") return "bg-emerald-400";
  if (status === "running" || status === "queued") return "bg-[#F5C451] animate-pulse";
  if (status === "error") return "bg-rose-500";
  return "bg-[#6B7280]";
}

export const ShowDrawer: FC<ShowDrawerProps> = ({
  show,
  selectedVideoId,
  activeTab,
  now,
  onChangeTab,
  onSelectEpisode,
  onClose,
  onCancelJob,
  onRetryJob,
  onDeleteSubtitle,
}) => {
  const [openReasons, setOpenReasons] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show, onClose]);

  if (!show) return null;

  const ep =
    (selectedVideoId ? show.episodes.find((e) => e.videoId === selectedVideoId) : null) ??
    show.episodes.find((e) => e.status === "running") ??
    show.episodes.find((e) => e.status === "error") ??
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

  const epCode = ep ? parseEpCode(ep.videoId, ep.season, ep.episode) : "";
  const stremioEpUrl = ep
    ? ep.mediaType === "movie"
      ? `stremio:///detail/movie/${encodeURIComponent(ep.imdbId)}`
      : `stremio:///detail/series/${encodeURIComponent(ep.imdbId)}/${encodeURIComponent(ep.videoId)}`
    : `stremio:///detail/${show.mediaType}/${encodeURIComponent(show.imdbId)}`;

  const seasons = new Map<string, MergedEpisode[]>();
  for (const item of show.episodes) {
    const key = item.season != null ? `Temporada ${item.season}` : "Filme";
    const list = seasons.get(key) ?? [];
    list.push(item);
    seasons.set(key, list);
  }

  return (
    <div
      class="fixed inset-0 bg-black/60 z-50 flex justify-end"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        class="w-[min(860px,94vw)] h-screen bg-[#14161B] border-l border-[#262A36] flex flex-col overflow-hidden shadow-2xl shadow-black/70"
        role="dialog"
        aria-label={show.title}
      >
        <div class="flex items-center justify-between gap-4 px-6 pt-5 pb-3">
          <div class="flex items-center gap-3 min-w-0">
            <img
              class="w-7 h-10 rounded object-cover bg-[#101216] border border-[#262A36] shrink-0"
              src={posterUrl(show.imdbId)}
              alt=""
              onError={(e: Event) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
            <h2 class="text-[18px] font-semibold tracking-tight text-[#F1F2F4] truncate">
              {show.title}
              {ep ? ` · ${epCode}` : ""}
            </h2>
          </div>
          <button
            type="button"
            class="w-8 h-8 rounded-lg grid place-items-center text-[#8A91A0] hover:text-white hover:bg-[#222631] cursor-pointer"
            onClick={onClose}
            title="Fechar (Esc)"
          >
            <Icon icon={X} size={17} />
          </button>
        </div>

        <div class="flex items-center gap-6 px-6 border-b border-[#262A36]" role="tablist">
          {(
            [
              ["episodes", `Episódios (${show.episodes.length})`, ListVideo],
              ["metrics", "Métricas", BarChart3],
              ["console", "Console", Terminal],
            ] as const
          ).map(([id, label, TabIcon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              class={`relative inline-flex items-center gap-2 py-2.5 text-[13.5px] font-medium transition-colors cursor-pointer ${
                activeTab === id
                  ? "text-[#F1F2F4] after:content-[''] after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-[#F5C451]"
                  : "text-[#8A91A0] hover:text-[#F1F2F4]"
              }`}
              onClick={() => onChangeTab(id)}
            >
              <Icon icon={TabIcon} size={14} class={activeTab === id ? "text-[#F5C451]" : "opacity-75"} />
              {label}
            </button>
          ))}
        </div>

        {ep && (
          <div class="flex flex-wrap items-center justify-between gap-3 px-6 py-2.5 border-b border-[#262A36] bg-[#0E0F12] text-xs text-[#8A91A0]">
            <div class="flex flex-wrap items-center gap-3.5 min-w-0">
              <span class="font-mono text-[#8A91A0]">{ep.videoId}</span>
              <span class="inline-flex items-center gap-1.5">
                <span class={`w-2 h-2 rounded-full ${dotColor(ep.status)}`} />
                <span class="text-[#D5D8E0]">{STATUS_LABEL[ep.status]}</span>
              </span>
              {elapsed != null && (
                <span class="font-mono text-[#8A91A0]">
                  {isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}
                </span>
              )}
            </div>

            <div class="flex flex-wrap items-center gap-3.5">
              {sub && (
                <>
                  <a
                    class="inline-flex items-center gap-1 text-[#F5C451] hover:text-[#F8D477] font-medium transition-colors"
                    href={stremioEpUrl}
                  >
                    <Icon icon={Play} size={12} />
                    Assistir
                  </a>
                  <a
                    class="inline-flex items-center gap-1 text-[#8A91A0] hover:text-white transition-colors"
                    href={`/srt/${encodeURIComponent(ep.videoId)}.srt`}
                    target="_blank"
                  >
                    <Icon icon={Download} size={12} />
                    .srt
                  </a>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 text-rose-300 hover:text-rose-400 cursor-pointer"
                    onClick={() => onDeleteSubtitle(ep.videoId)}
                  >
                    <Icon icon={Trash2} size={12} />
                    Remover
                  </button>
                </>
              )}
              {(isRunning || isQueued) && (
                <button
                  type="button"
                  class="inline-flex items-center gap-1 text-rose-300 hover:text-rose-400 cursor-pointer"
                  onClick={() => onCancelJob(ep.videoId)}
                >
                  <Icon icon={X} size={12} />
                  Cancelar
                </button>
              )}
              {(ep.status === "error" || ep.status === "cancelled") && (
                <button
                  type="button"
                  class="inline-flex items-center gap-1 text-[#F5C451] hover:text-[#F8D477] font-medium cursor-pointer"
                  onClick={() => onRetryJob(ep.videoId)}
                >
                  <Icon icon={RotateCcw} size={12} />
                  Refazer
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === "console" && (
          <div class="flex-1 bg-[#0E0F12] overflow-y-auto px-6 py-4 font-mono text-xs leading-relaxed">
            {job?.status === "error" && job.error && (
              <div class="mb-3.5 px-3.5 py-2.5 rounded-lg bg-rose-500/12 border border-rose-500/35 text-rose-200 font-sans text-[13px]">
                {job.error}
              </div>
            )}
            {logs.length > 0 ? (
              logs.map((l, idx) => (
                <div
                  class="grid grid-cols-[72px_minmax(0,1fr)] gap-3 py-1 border-b border-[#222631]/60"
                  key={`${l.at}-${idx}`}
                >
                  <span class="text-[#5C6373]">{fmtTs(l.at)}</span>
                  <span class={l.msg.startsWith("Erro:") ? "text-rose-300 break-words" : "text-[#DCDEE5] break-words"}>
                    {l.msg}
                  </span>
                </div>
              ))
            ) : (
              <div class="text-[#5C6373]">Nenhum log de execução salvo para este episódio.</div>
            )}
          </div>
        )}

        {activeTab === "metrics" && (
          <div class="flex-1 overflow-y-auto px-6 py-5">
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
              <div class="bg-[#181A20] border border-[#262A36] rounded-lg px-3.5 py-3">
                <div class="text-xs text-[#8A91A0]">Total</div>
                <div class="mt-1 font-mono text-[17px] font-semibold text-[#F1F2F4]">{fmtTok(tot)}</div>
                <div class="font-mono text-[11px] text-[#6B7280]">
                  {reqs.length} {reqs.length === 1 ? "request" : "requests"}
                </div>
              </div>
              <div class="bg-[#181A20] border border-[#262A36] rounded-lg px-3.5 py-3">
                <div class="flex items-center gap-1.5 text-xs text-[#8A91A0]">
                  <span class="w-2 h-2 rounded-xs bg-sky-400" />
                  Input
                </div>
                <div class="mt-1 font-mono text-[17px] font-semibold text-[#F1F2F4]">{fmtTok(inp)}</div>
                <div class="font-mono text-[11px] text-[#6B7280]">{pct(inp)}</div>
              </div>
              <div class="bg-[#181A20] border border-[#262A36] rounded-lg px-3.5 py-3">
                <div class="flex items-center gap-1.5 text-xs text-[#8A91A0]">
                  <span class="w-2 h-2 rounded-xs bg-emerald-400" />
                  Output
                </div>
                <div class="mt-1 font-mono text-[17px] font-semibold text-[#F1F2F4]">{fmtTok(out)}</div>
                <div class="font-mono text-[11px] text-[#6B7280]">{pct(out)}</div>
              </div>
              <div class="bg-[#181A20] border border-[#262A36] rounded-lg px-3.5 py-3">
                <div class="flex items-center gap-1.5 text-xs text-[#8A91A0]">
                  <span class="w-2 h-2 rounded-xs bg-[#F5C451]" />
                  Think
                </div>
                <div class="mt-1 font-mono text-[17px] font-semibold text-[#F1F2F4]">{fmtTok(thk)}</div>
                <div class="font-mono text-[11px] text-[#6B7280]">{pct(thk)}</div>
              </div>
            </div>

            <TokenBar input={inp} output={out} reasoning={thk} lg />

            <div class="flex flex-col gap-2.5 mt-5">
              {reqs.length > 0 ? (
                reqs.map((r, idx) => {
                  const rIn = Number(r.input || 0);
                  const rCache = Number(r.cacheRead || 0);
                  const rOut = Number(r.output || 0);
                  const rThk = Number(r.reasoning || 0);
                  const rKey = `${ep?.videoId}|${r.label}|${r.at ?? idx}`;
                  const isOpen = Boolean(openReasons[rKey]);

                  return (
                    <div class="bg-[#181A20] border border-[#262A36] rounded-lg px-4 py-3.5" key={rKey}>
                      <div class="flex items-center justify-between gap-3 mb-2.5">
                        <span class="text-[13.5px] font-semibold text-[#F1F2F4]">{r.label}</span>
                        <div class="flex items-center gap-3 font-mono text-xs text-[#8A91A0]">
                          <span class={r.cuesGot < r.cuesSent ? "text-[#F5C451]" : ""}>
                            {r.cuesGot}/{r.cuesSent} falas
                          </span>
                          <span>{fmtHuman(r.durationMs)}</span>
                          <span class={r.finish && r.finish !== "stop" ? "text-[#F5C451]" : ""}>
                            {r.finish || "stop"}
                          </span>
                        </div>
                      </div>

                      <TokenBar input={rIn} output={rOut} reasoning={rThk} />

                      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3 text-xs">
                        <div>
                          <span class="block text-[11px] text-[#6B7280]">Input</span>
                          <span class="font-mono text-[#F1F2F4]">
                            {fmtTok(rIn)}
                            {rCache ? ` (+${fmtTok(rCache)})` : ""}
                          </span>
                        </div>
                        <div>
                          <span class="block text-[11px] text-[#6B7280]">Output</span>
                          <span class="font-mono text-[#F1F2F4]">{fmtTok(rOut)}</span>
                        </div>
                        <div>
                          <span class="block text-[11px] text-[#6B7280]">Think</span>
                          <span class="font-mono text-[#F1F2F4]">{fmtTok(rThk)}</span>
                        </div>
                        <div>
                          <span class="block text-[11px] text-[#6B7280]">Modelo</span>
                          <span class="font-mono text-[11px] text-[#F1F2F4] truncate block">
                            {r.model.split("/").pop()}
                          </span>
                        </div>
                      </div>

                      {r.reasoningText && (
                        <>
                          <button
                            type="button"
                            class="mt-2.5 w-full px-2.5 py-1.5 rounded-md border border-[#262A36] hover:border-[#363C4D] bg-[#0E0F12] text-xs text-[#8A91A0] hover:text-white flex items-center justify-between cursor-pointer"
                            onClick={() =>
                              setOpenReasons((prev) => ({ ...prev, [rKey]: !prev[rKey] }))
                            }
                          >
                            <span>Reasoning do modelo</span>
                            <Icon icon={isOpen ? ChevronUp : ChevronDown} size={14} />
                          </button>
                          {isOpen && (
                            <pre class="mt-2 p-3 rounded-md bg-[#0E0F12] border-l-2 border-[#F5C451] text-[#D0D3DC] font-mono text-xs leading-relaxed whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
                              {r.reasoningText}
                            </pre>
                          )}
                        </>
                      )}
                    </div>
                  );
                })
              ) : (
                <div class="text-[13px] text-[#8A91A0]">
                  As métricas detalhadas por lote aparecem assim que o modelo responder.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "episodes" && (
          <div class="flex-1 overflow-y-auto px-6 py-5">
            {Array.from(seasons.entries()).map(([seasonTitle, eps]) => (
              <div key={seasonTitle} class="mb-5 last:mb-0">
                <div class="text-xs font-semibold text-[#8A91A0] mb-2">
                  {seasonTitle} ({eps.length})
                </div>
                <div class="flex flex-col gap-1">
                  {eps.map((item) => {
                    const isSel = item.videoId === ep?.videoId;
                    const itemTot = item.inputTokens + item.outputTokens + item.reasoningTokens;
                    const watchUrl =
                      item.mediaType === "movie"
                        ? `stremio:///detail/movie/${encodeURIComponent(item.imdbId)}`
                        : `stremio:///detail/series/${encodeURIComponent(item.imdbId)}/${encodeURIComponent(item.videoId)}`;

                    return (
                      <div
                        key={item.videoId}
                        class={`grid grid-cols-[66px_minmax(0,1fr)_auto] sm:grid-cols-[66px_minmax(0,1fr)_82px_68px_auto] items-center gap-3 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                          isSel
                            ? "bg-[#222631] border-[#363C4D]"
                            : "border-transparent hover:bg-[#181A20]"
                        }`}
                        onClick={() => onSelectEpisode(item.videoId)}
                      >
                        <span class="font-mono text-xs font-semibold text-[#F1F2F4]">
                          {parseEpCode(item.videoId, item.season, item.episode)}
                        </span>

                        <span class="inline-flex items-center gap-2 min-w-0">
                          <span class={`w-2 h-2 rounded-full shrink-0 ${dotColor(item.status)}`} />
                          <span
                            class={`text-xs truncate ${
                              item.status === "error" ? "text-rose-300" : "text-[#8A91A0]"
                            }`}
                          >
                            {item.status === "error" && item.job?.error
                              ? item.job.error
                              : item.subtitle
                                ? `${item.subtitle.cue_count} falas · ${item.subtitle.source_lang}`
                                : STATUS_LABEL[item.status]}
                          </span>
                        </span>

                        <span class="hidden sm:block font-mono text-xs text-[#8A91A0]">
                          {itemTot > 0 ? fmtTok(itemTot) : "—"}
                        </span>

                        <span class="hidden sm:block font-mono text-xs text-[#8A91A0] text-right">
                          {item.status === "running" && item.job?.started_at
                            ? fmtClock(Math.max(0, now - item.job.started_at))
                            : fmtHuman(item.durationMs)}
                        </span>

                        <div
                          class="flex items-center gap-1.5 justify-end"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {item.subtitle && (
                            <a
                              class="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-[#222631] hover:bg-[#F5C451] text-[#F1F2F4] hover:text-[#111318] text-xs font-medium transition-colors"
                              href={watchUrl}
                            >
                              <Icon icon={Play} size={11} />
                              Assistir
                            </a>
                          )}
                          {(item.status === "error" || item.status === "cancelled") && (
                            <button
                              type="button"
                              class="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[#262A36] bg-[#14161B] hover:bg-[#222631] text-xs font-medium text-[#F1F2F4] cursor-pointer"
                              onClick={() => onRetryJob(item.videoId)}
                            >
                              <Icon icon={RotateCcw} size={11} />
                              Refazer
                            </button>
                          )}
                          <button
                            type="button"
                            class="inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs text-[#8A91A0] hover:text-white hover:bg-white/[0.06] cursor-pointer"
                            onClick={() => {
                              onSelectEpisode(item.videoId);
                              onChangeTab("console");
                            }}
                          >
                            <Icon icon={Terminal} size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
