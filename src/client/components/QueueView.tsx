import { useMemo, type FC } from "hono/jsx/dom";
import { fmtClock, fmtHuman, fmtTok, parseEpCode, parseJsonArr } from "../format";
import type { DrawerTab, JobRecord, LogEntry, QueueFilter } from "../types";
import { TokenBar } from "./TokenBar";

interface QueueViewProps {
  jobs: JobRecord[];
  concurrency: number;
  now: number;
  filter: QueueFilter;
  onChangeFilter: (filter: QueueFilter) => void;
  onInspectJob: (imdbId: string, videoId: string, tab: DrawerTab) => void;
  onCancelJob: (videoId: string) => void;
  onRetryJob: (videoId: string) => void;
  onRetryAllErrors: () => void;
  onCancelAll: () => void;
  onClearInactive: () => void;
}

const FILTERS: Array<{ id: QueueFilter; label: string }> = [
  { id: "active", label: "Ativos" },
  { id: "error", label: "Erros" },
  { id: "done", label: "Prontos" },
  { id: "all", label: "Todos" },
];

const STATUS_LABELS: Record<JobRecord["status"], string> = {
  running: "Traduzindo",
  queued: "Na fila",
  done: "Pronto",
  cancelled: "Cancelado",
  error: "Erro",
};

export const QueueView: FC<QueueViewProps> = ({
  jobs,
  concurrency,
  now,
  filter,
  onChangeFilter,
  onInspectJob,
  onCancelJob,
  onRetryJob,
  onRetryAllErrors,
  onCancelAll,
  onClearInactive,
}) => {
  const { running, queued, errored, inactive, sumIn, sumOut, sumThink } = useMemo(() => {
    let sIn = 0;
    let sOut = 0;
    let sThk = 0;
    const run: JobRecord[] = [];
    const q: JobRecord[] = [];
    const err: JobRecord[] = [];
    const inact: JobRecord[] = [];

    for (const j of jobs) {
      sIn += Number(j.input_tokens || 0);
      sOut += Number(j.output_tokens || 0);
      sThk += Number(j.reasoning_tokens || 0);
      if (j.status === "running") run.push(j);
      else if (j.status === "queued") q.push(j);
      else {
        inact.push(j);
        if (j.status === "error") err.push(j);
      }
    }
    return {
      running: run,
      queued: q,
      errored: err,
      inactive: inact,
      sumIn: sIn,
      sumOut: sOut,
      sumThink: sThk,
    };
  }, [jobs]);

  const filtered = useMemo(() => {
    if (filter === "active") return jobs.filter((j) => j.status === "running" || j.status === "queued");
    if (filter === "error") return jobs.filter((j) => j.status === "error" || j.status === "cancelled");
    if (filter === "done") return jobs.filter((j) => j.status === "done");
    return jobs;
  }, [jobs, filter]);

  const totalTok = sumIn + sumOut + sumThink;

  return (
    <div class="flex-1 overflow-y-auto px-5 py-7 md:px-12 md:py-10">
      <div class="max-w-[1120px] mx-auto w-full">
        <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h2 class="text-[26px] font-semibold tracking-tight text-[#F2F1F7]">Fila de tradução</h2>
            <p class="text-[13.5px] text-[#928EA8] mt-1">
              Clique em qualquer episódio para abrir o console de logs e métricas de tokens.
            </p>
          </div>

          <div class="flex flex-wrap gap-2">
            {errored.length > 0 && (
              <button
                type="button"
                class="h-9 px-3.5 rounded-lg border border-[#262335] bg-[#181622] hover:bg-[#1F1C2C] text-[13px] font-medium text-[#F2F1F7] cursor-pointer"
                onClick={onRetryAllErrors}
              >
                Reenfileirar erros ({errored.length})
              </button>
            )}
            {running.length + queued.length > 0 && (
              <button
                type="button"
                class="h-9 px-3.5 rounded-lg border border-red-500/30 hover:border-red-500 hover:bg-red-500/15 text-[13px] font-medium text-red-300 cursor-pointer"
                onClick={onCancelAll}
              >
                Cancelar tudo
              </button>
            )}
            {inactive.length > 0 && (
              <button
                type="button"
                class="h-9 px-3 rounded-lg text-[13px] text-[#928EA8] hover:text-white hover:bg-white/[0.05] cursor-pointer"
                onClick={onClearInactive}
              >
                Limpar histórico
              </button>
            )}
          </div>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <div class="bg-[#181622] border border-[#262335] rounded-xl px-4 py-3.5">
            <div class="text-xs text-[#928EA8]">Slots ativos</div>
            <div class="mt-1.5 font-mono text-xl font-semibold text-[#F2F1F7]">
              {running.length}/{concurrency}
            </div>
            <div class="mt-1 text-xs text-[#5E5A74]">{queued.length} na fila</div>
          </div>
          <div class="bg-[#181622] border border-[#262335] rounded-xl px-4 py-3.5">
            <div class="text-xs text-[#928EA8]">Input tokens</div>
            <div class="mt-1.5 font-mono text-xl font-semibold text-[#F2F1F7]">{fmtTok(sumIn)}</div>
            <div class="mt-1 text-xs text-[#5E5A74]">enviados ao modelo</div>
          </div>
          <div class="bg-[#181622] border border-[#262335] rounded-xl px-4 py-3.5">
            <div class="text-xs text-[#928EA8]">Output tokens</div>
            <div class="mt-1.5 font-mono text-xl font-semibold text-[#F2F1F7]">{fmtTok(sumOut)}</div>
            <div class="mt-1 text-xs text-[#5E5A74]">falas traduzidas</div>
          </div>
          <div class="bg-[#181622] border border-[#262335] rounded-xl px-4 py-3.5">
            <div class="text-xs text-[#928EA8]">Thinking tokens</div>
            <div class="mt-1.5 font-mono text-xl font-semibold text-[#F2F1F7]">{fmtTok(sumThink)}</div>
            <div class="mt-1 text-xs text-[#5E5A74]">
              {totalTok > 0 ? `${Math.round((sumThink / totalTok) * 100)}% do total` : "sem dados"}
            </div>
          </div>
        </div>

        <div class="flex items-center gap-3 text-[13px] text-[#928EA8] mb-4">
          <span>{filtered.length} registros</span>
          <span class="text-[#38334D]">|</span>
          <div class="inline-flex items-center gap-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                class={`h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  filter === f.id
                    ? "bg-[#1F1C2C] text-[#F2F1F7]"
                    : "text-[#928EA8] hover:text-[#F2F1F7]"
                }`}
                onClick={() => onChangeFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div class="border border-dashed border-[#38334D] rounded-xl px-6 py-12 text-center bg-[#0F0E15]/40">
            <h3 class="text-[15px] font-semibold text-[#F2F1F7] mb-1">Nada neste filtro</h3>
            <p class="text-[13.5px] text-[#928EA8]">
              {filter === "active"
                ? "Nenhuma tradução em andamento agora."
                : filter === "error"
                  ? "Nenhum episódio com erro."
                  : "Nenhum histórico registrado."}
            </p>
          </div>
        ) : (
          <div class="border border-[#262335] rounded-xl overflow-hidden bg-[#181622]">
            <div class="grid grid-cols-[66px_minmax(0,1fr)_auto] md:grid-cols-[72px_minmax(0,1.4fr)_150px_110px_76px_90px] items-center gap-3.5 px-4 h-9 text-xs font-medium text-[#5E5A74] border-b border-[#262335] bg-[#0F0E15]/50">
              <span>Ep</span>
              <span>Episódio</span>
              <span class="hidden md:block">Tokens</span>
              <span class="hidden md:block">Status</span>
              <span class="hidden md:block text-right">Tempo</span>
              <span class="text-right">Ação</span>
            </div>

            {filtered.map((j) => {
              const isRunning = j.status === "running";
              const isQueued = j.status === "queued";
              const isError = j.status === "error";
              const isCancelled = j.status === "cancelled";
              const elapsed =
                isRunning && j.started_at ? Math.max(0, now - j.started_at) : j.duration_ms;

              const logs = parseJsonArr<LogEntry>(j.logs);
              const lastLog = logs.length
                ? logs[logs.length - 1].msg
                : isQueued
                  ? "Aguardando vaga na fila"
                  : "";

              const inp = Number(j.input_tokens || 0);
              const out = Number(j.output_tokens || 0);
              const thk = Number(j.reasoning_tokens || 0);
              const tot = inp + out + thk;
              const imdbId = j.video_id.split(":")[0];

              const dotCls =
                j.status === "done"
                  ? "bg-emerald-500"
                  : isRunning || isQueued
                    ? "bg-violet-400 animate-pulse"
                    : isError
                      ? "bg-red-500"
                      : "bg-[#5E5A74]";

              return (
                <div
                  key={j.video_id}
                  class="grid grid-cols-[66px_minmax(0,1fr)_auto] md:grid-cols-[72px_minmax(0,1.4fr)_150px_110px_76px_90px] items-center gap-3.5 px-4 py-2.5 border-b border-[#262335]/70 last:border-b-0 hover:bg-[#1F1C2C] cursor-pointer transition-colors"
                  onClick={() =>
                    onInspectJob(imdbId, j.video_id, isError || isRunning ? "console" : "metrics")
                  }
                >
                  <span class="font-mono text-xs font-semibold text-[#F2F1F7]">
                    {parseEpCode(j.video_id)}
                  </span>

                  <div class="min-w-0">
                    <div class="text-[13.5px] font-medium text-[#F2F1F7] truncate">
                      {j.show_title || j.video_id}
                    </div>
                    <div class={`text-xs truncate mt-0.5 ${isError ? "text-red-300" : "text-[#928EA8]"}`}>
                      {isError && j.error ? j.error : lastLog}
                    </div>
                  </div>

                  <div class="hidden md:flex flex-col gap-1">
                    {tot > 0 ? (
                      <>
                        <TokenBar input={inp} output={out} reasoning={thk} />
                        <div class="flex justify-between font-mono text-[11px] text-[#928EA8]">
                          <span>{fmtTok(tot)}</span>
                          <span>{thk > 0 ? `${Math.round((thk / tot) * 100)}% think` : ""}</span>
                        </div>
                      </>
                    ) : (
                      <span class="font-mono text-xs text-[#5E5A74]">—</span>
                    )}
                  </div>

                  <span class="hidden md:inline-flex items-center gap-2 text-xs text-[#928EA8]">
                    <span class={`w-2 h-2 rounded-full shrink-0 ${dotCls}`} />
                    {STATUS_LABELS[j.status]}
                  </span>

                  <span class="hidden md:block font-mono text-xs text-[#928EA8] text-right">
                    {isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}
                  </span>

                  <div class="text-right" onClick={(e) => e.stopPropagation()}>
                    {isRunning || isQueued ? (
                      <button
                        type="button"
                        class="h-7 px-2.5 rounded-md border border-red-500/30 hover:border-red-500 hover:bg-red-500/15 text-xs text-red-300 cursor-pointer"
                        onClick={() => onCancelJob(j.video_id)}
                      >
                        Cancelar
                      </button>
                    ) : isError || isCancelled ? (
                      <button
                        type="button"
                        class="h-7 px-2.5 rounded-md border border-[#262335] bg-[#14121D] hover:bg-[#252236] text-xs font-medium text-[#F2F1F7] cursor-pointer"
                        onClick={() => onRetryJob(j.video_id)}
                      >
                        Refazer
                      </button>
                    ) : (
                      <button
                        type="button"
                        class="h-7 px-2 rounded-md text-xs text-[#928EA8] hover:text-white hover:bg-white/[0.06] cursor-pointer"
                        onClick={() => onInspectJob(imdbId, j.video_id, "console")}
                      >
                        Console
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
