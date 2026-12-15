import { useEffect, useState, type FC } from "hono/jsx/dom";
import { fmtClock, fmtHuman, fmtTok, fmtTs, parseEpCode, parseJsonArr, posterUrl } from "../format";
import type { DrawerTab, LogEntry, MergedEpisode, RequestLog, ShowGroup } from "../types";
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
  if (status === "done") return "bg-emerald-500";
  if (status === "running" || status === "queued") return "bg-violet-400 animate-pulse";
  if (status === "error") return "bg-red-500";
  return "bg-[#5E5A74]";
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
        class="w-[min(860px,94vw)] h-screen bg-[#14121D] border-l border-[#262335] flex flex-col overflow-hidden shadow-2xl shadow-black/70"
        role="dialog"
        aria-label={show.title}
      >
        <div class="flex items-center justify-between gap-4 px-6 pt-5 pb-3">
          <div class="flex items-center gap-3 min-w-0">
            <img
              class="w-7 h-10 rounded object-cover bg-[#0F0E15] border border-[#262335] shrink-0"
              src={posterUrl(show.imdbId)}
              alt=""
              onError={(e: Event) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
            <h2 class="text-[19px] font-semibold tracking-tight text-[#F2F1F7] truncate">
              {show.title}
              {ep ? ` · ${epCode}` : ""}
            </h2>
          </div>
          <button
            type="button"
            class="w-8 h-8 rounded-lg grid place-items-center text-[#928EA8] hover:text-white hover:bg-[#1F1C2C] text-xl leading-none cursor-pointer"
            onClick={onClose}
            title="Fechar (Esc)"
          >
            ×
          </button>
        </div>

        <div class="flex items-center gap-6 px-6 border-b border-[#262335]" role="tablist">
          {(
            [
              ["episodes", `Episódios (${show.episodes.length})`],
              ["metrics", "Métricas"],
              ["console", "Console"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              class={`relative py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                activeTab === id
                  ? "text-[#F2F1F7] after:content-[''] after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-[#F2F1F7]"
                  : "text-[#928EA8] hover:text-[#F2F1F7]"
              }`}
              onClick={() => onChangeTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {ep && (
          <div class="flex flex-wrap items-center justify-between gap-3 px-6 py-2.5 border-b border-[#262335] bg-[#0F0E15] text-xs text-[#928EA8]">
            <div class="flex flex-wrap items-center gap-3.5 min-w-0">
              <span class="font-mono text-[#928EA8]">{ep.videoId}</span>
              <span class="inline-flex items-center gap-1.5">
                <span class={`w-2 h-2 rounded-full ${dotColor(ep.status)}`} />
                <span class="text-[#D4D1E3]">{STATUS_LABEL[ep.status]}</span>
              </span>
              {elapsed != null && (
                <span class="font-mono text-[#928EA8]">
                  {isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}
                </span>
              )}
            </div>

            <div class="flex flex-wrap items-center gap-3">
              {sub && (
                <>
                  <a
                    class="text-violet-400 hover:text-violet-300 font-medium transition-colors"
                    href={stremioEpUrl}
                  >
                    Assistir no Stremio
                  </a>
                  <a
                    class="text-[#928EA8] hover:text-white transition-colors"
                    href={`/srt/${encodeURIComponent(ep.videoId)}.srt`}
                    target="_blank"
                  >
                    Baixar .srt
                  </a>
                  <button
                    type="button"
                    class="text-red-300 hover:text-red-400 cursor-pointer"
                    onClick={() => onDeleteSubtitle(ep.videoId)}
                  >
                    Remover
                  </button>
                </>
              )}
              {(isRunning || isQueued) && (
                <button
                  type="button"
                  class="text-red-300 hover:text-red-400 cursor-pointer"
                  onClick={() => onCancelJob(ep.videoId)}
                >
                  Cancelar
                </button>
              )}
              {(ep.status === "error" || ep.status === "cancelled") && (
                <button
                  type="button"
                  class="text-violet-400 hover:text-violet-300 font-medium cursor-pointer"
                  onClick={() => onRetryJob(ep.videoId)}
                >
                  Refazer
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === "console" && (
          <div class="flex-1 bg-[#0F0E15] overflow-y-auto px-6 py-4 font-mono text-xs leading-relaxed">
            {job?.status === "error" && job.error && (
              <div class="mb-3.5 px-3.5 py-2.5 rounded-lg bg-red-500/15 border border-red-500/35 text-red-200 font-sans text-[13px]">
                {job.error}
              </div>
            )}
            {logs.length > 0 ? (
              logs.map((l, idx) => (
                <div
                  class="grid grid-cols-[72px_minmax(0,1fr)] gap-3 py-1 border-b border-[#262335]/40"
                  key={`${l.at}-${idx}`}
                >
                  <span class="text-[#5E5A74]">{fmtTs(l.at)}</span>
                  <span class={l.msg.startsWith("Erro:") ? "text-red-300 break-words" : "text-[#DDDCE6] break-words"}>
                    {l.msg}
                  </span>
                </div>
              ))
            ) : (
              <div class="text-[#5E5A74]">Nenhum log de execução salvo para este episódio.</div>
            )}
          </div>
        )}

        {activeTab === "metrics" && (
          <div class="flex-1 overflow-y-auto px-6 py-5">
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
              <div class="bg-[#181622] border border-[#262335] rounded-lg px-3.5 py-3">
                <div class="text-xs text-[#928EA8]">Total</div>
                <div class="mt-1 font-mono text-[17px] font-semibold text-[#F2F1F7]">{fmtTok(tot)}</div>
                <div class="font-mono text-[11px] text-[#5E5A74]">
                  {reqs.length} {reqs.length === 1 ? "request" : "requests"}
                </div>
              </div>
              <div class="bg-[#181622] border border-[#262335] rounded-lg px-3.5 py-3">
                <div class="flex items-center gap-1.5 text-xs text-[#928EA8]">
                  <span class="w-2 h-2 rounded-xs bg-blue-400" />
                  Input
                </div>
                <div class="mt-1 font-mono text-[17px] font-semibold text-[#F2F1F7]">{fmtTok(inp)}</div>
                <div class="font-mono text-[11px] text-[#5E5A74]">{pct(inp)}</div>
              </div>
              <div class="bg-[#181622] border border-[#262335] rounded-lg px-3.5 py-3">
                <div class="flex items-center gap-1.5 text-xs text-[#928EA8]">
                  <span class="w-2 h-2 rounded-xs bg-emerald-500" />
                  Output
                </div>
                <div class="mt-1 font-mono text-[17px] font-semibold text-[#F2F1F7]">{fmtTok(out)}</div>
                <div class="font-mono text-[11px] text-[#5E5A74]">{pct(out)}</div>
              </div>
              <div class="bg-[#181622] border border-[#262335] rounded-lg px-3.5 py-3">
                <div class="flex items-center gap-1.5 text-xs text-[#928EA8]">
                  <span class="w-2 h-2 rounded-xs bg-amber-500" />
                  Think
                </div>
                <div class="mt-1 font-mono text-[17px] font-semibold text-[#F2F1F7]">{fmtTok(thk)}</div>
                <div class="font-mono text-[11px] text-[#5E5A74]">{pct(thk)}</div>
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
                    <div class="bg-[#181622] border border-[#262335] rounded-lg px-4 py-3.5" key={rKey}>
                      <div class="flex items-center justify-between gap-3 mb-2.5">
                        <span class="text-[13.5px] font-semibold text-[#F2F1F7]">{r.label}</span>
                        <div class="flex items-center gap-3 font-mono text-xs text-[#928EA8]">
                          <span class={r.cuesGot < r.cuesSent ? "text-amber-400" : ""}>
                            {r.cuesGot}/{r.cuesSent} falas
                          </span>
                          <span>{fmtHuman(r.durationMs)}</span>
                          <span class={r.finish && r.finish !== "stop" ? "text-amber-400" : ""}>
                            {r.finish || "stop"}
                          </span>
                        </div>
                      </div>

                      <TokenBar input={rIn} output={rOut} reasoning={rThk} />

                      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3 text-xs">
                        <div>
                          <span class="block text-[11px] text-[#5E5A74]">Input</span>
                          <span class="font-mono text-[#F2F1F7]">
                            {fmtTok(rIn)}
                            {rCache ? ` (+${fmtTok(rCache)})` : ""}
                          </span>
                        </div>
                        <div>
                          <span class="block text-[11px] text-[#5E5A74]">Output</span>
                          <span class="font-mono text-[#F2F1F7]">{fmtTok(rOut)}</span>
                        </div>
                        <div>
                          <span class="block text-[11px] text-[#5E5A74]">Think</span>
                          <span class="font-mono text-[#F2F1F7]">{fmtTok(rThk)}</span>
                        </div>
                        <div>
                          <span class="block text-[11px] text-[#5E5A74]">Modelo</span>
                          <span class="font-mono text-[11px] text-[#F2F1F7] truncate block">
                            {r.model.split("/").pop()}
                          </span>
                        </div>
                      </div>

                      {r.reasoningText && (
                        <>
                          <button
                            type="button"
                            class="mt-2.5 w-full px-2.5 py-1.5 rounded-md border border-[#262335] hover:border-[#38334D] bg-[#0F0E15] text-xs text-[#928EA8] hover:text-white flex items-center justify-between cursor-pointer"
                            onClick={() =>
                              setOpenReasons((prev) => ({ ...prev, [rKey]: !prev[rKey] }))
                            }
                          >
                            <span>Reasoning do modelo</span>
                            <span>{isOpen ? "Ocultar" : "Ler"}</span>
                          </button>
                          {isOpen && (
                            <pre class="mt-2 p-3 rounded-md bg-[#0F0E15] border-l-2 border-violet-500 text-[#D2D0DF] font-mono text-xs leading-relaxed whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
                              {r.reasoningText}
                            </pre>
                          )}
                        </>
                      )}
                    </div>
                  );
                })
              ) : (
                <div class="text-[13px] text-[#928EA8]">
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
                <div class="text-xs font-semibold text-[#928EA8] mb-2">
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
                            ? "bg-[#1F1C2C] border-[#38334D]"
                            : "border-transparent hover:bg-[#181622]"
                        }`}
                        onClick={() => onSelectEpisode(item.videoId)}
                      >
                        <span class="font-mono text-xs font-semibold text-[#F2F1F7]">
                          {parseEpCode(item.videoId, item.season, item.episode)}
                        </span>

                        <span class="inline-flex items-center gap-2 min-w-0">
                          <span class={`w-2 h-2 rounded-full shrink-0 ${dotColor(item.status)}`} />
                          <span
                            class={`text-xs truncate ${
                              item.status === "error" ? "text-red-300" : "text-[#928EA8]"
                            }`}
                          >
                            {item.status === "error" && item.job?.error
                              ? item.job.error
                              : item.subtitle
                                ? `${item.subtitle.cue_count} falas · ${item.subtitle.source_lang}`
                                : STATUS_LABEL[item.status]}
                          </span>
                        </span>

                        <span class="hidden sm:block font-mono text-xs text-[#928EA8]">
                          {itemTot > 0 ? fmtTok(itemTot) : "—"}
                        </span>

                        <span class="hidden sm:block font-mono text-xs text-[#928EA8] text-right">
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
                              class="inline-flex items-center h-7 px-2.5 rounded-md border border-[#262335] bg-[#14121D] hover:bg-[#252236] text-xs font-medium text-[#F2F1F7]"
                              href={watchUrl}
                            >
                              Assistir
                            </a>
                          )}
                          {(item.status === "error" || item.status === "cancelled") && (
                            <button
                              type="button"
                              class="inline-flex items-center h-7 px-2.5 rounded-md border border-[#262335] bg-[#14121D] hover:bg-[#252236] text-xs font-medium text-[#F2F1F7] cursor-pointer"
                              onClick={() => onRetryJob(item.videoId)}
                            >
                              Refazer
                            </button>
                          )}
                          <button
                            type="button"
                            class="inline-flex items-center h-7 px-2 rounded-md text-xs text-[#928EA8] hover:text-white hover:bg-white/[0.06] cursor-pointer"
                            onClick={() => {
                              onSelectEpisode(item.videoId);
                              onChangeTab("console");
                            }}
                          >
                            Console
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
