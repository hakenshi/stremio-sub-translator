import { useMemo, type FC } from "hono/jsx/dom";
import { RotateCcw, Terminal, Trash2, X } from "lucide";
import { fmtClock, fmtHuman, fmtTok, parseEpCode, parseJsonArr } from "../format";
import type { DrawerTab, JobRecord, LogEntry, QueueFilter } from "../types";
import { Icon } from "./Icon";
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
    <div class="flex-1 overflow-y-auto px-5 md:px-10 pt-2 pb-14">
      <div class="max-w-[1280px] mx-auto w-full">
        <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div class="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                class={`h-8 px-4 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                  filter === f.id
                    ? "bg-[#7B5BF5] text-white"
                    : "text-[#9895B3] hover:text-white hover:bg-white/[0.06]"
                }`}
                onClick={() => onChangeFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div class="flex flex-wrap gap-2">
            {errored.length > 0 && (
              <button
                type="button"
                class="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-white cursor-pointer"
                onClick={onRetryAllErrors}
              >
                <Icon icon={RotateCcw} size={13} />
                Reenfileirar erros ({errored.length})
              </button>
            )}
            {running.length + queued.length > 0 && (
              <button
                type="button"
                class="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-xs font-medium text-rose-200 cursor-pointer"
                onClick={onCancelAll}
              >
                <Icon icon={X} size={13} />
                Cancelar tudo
              </button>
            )}
            {inactive.length > 0 && (
              <button
                type="button"
                class="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs text-[#9895B3] hover:text-white hover:bg-white/[0.06] cursor-pointer"
                onClick={onClearInactive}
              >
                <Icon icon={Trash2} size={13} />
                Limpar histórico
              </button>
            )}
          </div>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <div class="bg-white/[0.03] border border-white/[0.07] rounded-2xl px-4 py-3.5">
            <div class="text-xs text-[#9895B3]">Slots ativos</div>
            <div class="mt-1 font-mono text-xl font-semibold text-white">
              {running.length}/{concurrency}
            </div>
            <div class="mt-0.5 text-xs text-[#696685]">{queued.length} na fila</div>
          </div>
          <div class="bg-white/[0.03] border border-white/[0.07] rounded-2xl px-4 py-3.5">
            <div class="text-xs text-[#9895B3]">Input tokens</div>
            <div class="mt-1 font-mono text-xl font-semibold text-white">{fmtTok(sumIn)}</div>
            <div class="mt-0.5 text-xs text-[#696685]">enviados ao modelo</div>
          </div>
          <div class="bg-white/[0.03] border border-white/[0.07] rounded-2xl px-4 py-3.5">
            <div class="text-xs text-[#9895B3]">Output tokens</div>
            <div class="mt-1 font-mono text-xl font-semibold text-white">{fmtTok(sumOut)}</div>
            <div class="mt-0.5 text-xs text-[#696685]">falas traduzidas</div>
          </div>
          <div class="bg-white/[0.03] border border-white/[0.07] rounded-2xl px-4 py-3.5">
            <div class="text-xs text-[#9895B3]">Thinking tokens</div>
            <div class="mt-1 font-mono text-xl font-semibold text-white">{fmtTok(sumThink)}</div>
            <div class="mt-0.5 text-xs text-[#696685]">
              {totalTok > 0 ? `${Math.round((sumThink / totalTok) * 100)}% do total` : "sem dados"}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div class="border border-dashed border-white/[0.12] rounded-2xl px-6 py-14 text-center bg-white/[0.02]">
            <h3 class="text-[15px] font-semibold text-white mb-1">Nada neste filtro</h3>
            <p class="text-[13px] text-[#9895B3]">
              {filter === "active"
                ? "Nenhuma tradução em andamento agora."
                : filter === "error"
                  ? "Nenhum episódio com erro."
                  : "Nenhum histórico registrado."}
            </p>
          </div>
        ) : (
          <div class="border border-white/[0.07] rounded-2xl overflow-hidden bg-white/[0.02]">
            <div class="grid grid-cols-[66px_minmax(0,1fr)_auto] md:grid-cols-[72px_minmax(0,1.4fr)_150px_110px_76px_96px] items-center gap-3.5 px-4 h-9 text-xs font-medium text-[#696685] border-b border-white/[0.07] bg-black/25">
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
                  ? "bg-emerald-400"
                  : isRunning || isQueued
                    ? "bg-[#9B82FF] animate-pulse"
                    : isError
                      ? "bg-rose-500"
                      : "bg-[#696685]";

              return (
                <div
                  key={j.video_id}
                  class="grid grid-cols-[66px_minmax(0,1fr)_auto] md:grid-cols-[72px_minmax(0,1.4fr)_150px_110px_76px_96px] items-center gap-3.5 px-4 py-2.5 border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.04] cursor-pointer transition-colors"
                  onClick={() =>
                    onInspectJob(imdbId, j.video_id, isError || isRunning ? "console" : "metrics")
                  }
                >
                  <span class="font-mono text-xs font-semibold text-white">
                    {parseEpCode(j.video_id)}
                  </span>

                  <div class="min-w-0">
                    <div class="text-[13.5px] font-medium text-white truncate">
                      {j.show_title || j.video_id}
                    </div>
                    <div class={`text-xs truncate mt-0.5 ${isError ? "text-rose-300" : "text-[#9895B3]"}`}>
                      {isError && j.error ? j.error : lastLog}
                    </div>
                  </div>

                  <div class="hidden md:flex flex-col gap-1">
                    {tot > 0 ? (
                      <>
                        <TokenBar input={inp} output={out} reasoning={thk} />
                        <div class="flex justify-between font-mono text-[11px] text-[#9895B3]">
                          <span>{fmtTok(tot)}</span>
                          <span>{thk > 0 ? `${Math.round((thk / tot) * 100)}% think` : ""}</span>
                        </div>
                      </>
                    ) : (
                      <span class="font-mono text-xs text-[#696685]">—</span>
                    )}
                  </div>

                  <span class="hidden md:inline-flex items-center gap-2 text-xs text-[#9895B3]">
                    <span class={`w-2 h-2 rounded-full shrink-0 ${dotCls}`} />
                    {STATUS_LABELS[j.status]}
                  </span>

                  <span class="hidden md:block font-mono text-xs text-[#9895B3] text-right">
                    {isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}
                  </span>

                  <div class="text-right" onClick={(e) => e.stopPropagation()}>
                    {isRunning || isQueued ? (
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 h-7 px-3 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-xs text-rose-200 cursor-pointer"
                        onClick={() => onCancelJob(j.video_id)}
                      >
                        Cancelar
                      </button>
                    ) : isError || isCancelled ? (
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 h-7 px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white cursor-pointer"
                        onClick={() => onRetryJob(j.video_id)}
                      >
                        <Icon icon={RotateCcw} size={11} />
                        Refazer
                      </button>
                    ) : (
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-xs text-[#9895B3] hover:text-white hover:bg-white/[0.07] cursor-pointer"
                        onClick={() => onInspectJob(imdbId, j.video_id, "console")}
                      >
                        <Icon icon={Terminal} size={12} />
                        Logs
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
