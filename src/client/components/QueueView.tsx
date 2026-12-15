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
    <div class="flex-1 overflow-y-auto px-5 py-7 md:px-10 md:py-9">
      <div class="max-w-[1160px] mx-auto w-full">
        <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h2 class="text-[24px] font-semibold tracking-tight text-[#F1F2F4]">Fila de tradução</h2>
            <p class="text-[13px] text-[#8A91A0] mt-0.5">
              Clique em qualquer episódio para abrir o console de logs e métricas.
            </p>
          </div>

          <div class="flex flex-wrap gap-2">
            {errored.length > 0 && (
              <button
                type="button"
                class="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#262A36] bg-[#181A20] hover:bg-[#222631] text-[13px] font-medium text-[#F1F2F4] cursor-pointer"
                onClick={onRetryAllErrors}
              >
                <Icon icon={RotateCcw} size={13} />
                Reenfileirar erros ({errored.length})
              </button>
            )}
            {running.length + queued.length > 0 && (
              <button
                type="button"
                class="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-rose-500/30 hover:border-rose-500 hover:bg-rose-500/15 text-[13px] font-medium text-rose-300 cursor-pointer"
                onClick={onCancelAll}
              >
                <Icon icon={X} size={13} />
                Cancelar tudo
              </button>
            )}
            {inactive.length > 0 && (
              <button
                type="button"
                class="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-[13px] text-[#8A91A0] hover:text-white hover:bg-white/[0.05] cursor-pointer"
                onClick={onClearInactive}
              >
                <Icon icon={Trash2} size={13} />
                Limpar histórico
              </button>
            )}
          </div>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <div class="bg-[#181A20] border border-[#262A36] rounded-xl px-4 py-3.5">
            <div class="text-xs text-[#8A91A0]">Slots ativos</div>
            <div class="mt-1.5 font-mono text-xl font-semibold text-[#F1F2F4]">
              {running.length}/{concurrency}
            </div>
            <div class="mt-1 text-xs text-[#6B7280]">{queued.length} na fila</div>
          </div>
          <div class="bg-[#181A20] border border-[#262A36] rounded-xl px-4 py-3.5">
            <div class="text-xs text-[#8A91A0]">Input tokens</div>
            <div class="mt-1.5 font-mono text-xl font-semibold text-[#F1F2F4]">{fmtTok(sumIn)}</div>
            <div class="mt-1 text-xs text-[#6B7280]">enviados ao modelo</div>
          </div>
          <div class="bg-[#181A20] border border-[#262A36] rounded-xl px-4 py-3.5">
            <div class="text-xs text-[#8A91A0]">Output tokens</div>
            <div class="mt-1.5 font-mono text-xl font-semibold text-[#F1F2F4]">{fmtTok(sumOut)}</div>
            <div class="mt-1 text-xs text-[#6B7280]">falas traduzidas</div>
          </div>
          <div class="bg-[#181A20] border border-[#262A36] rounded-xl px-4 py-3.5">
            <div class="text-xs text-[#8A91A0]">Thinking tokens</div>
            <div class="mt-1.5 font-mono text-xl font-semibold text-[#F1F2F4]">{fmtTok(sumThink)}</div>
            <div class="mt-1 text-xs text-[#6B7280]">
              {totalTok > 0 ? `${Math.round((sumThink / totalTok) * 100)}% do total` : "sem dados"}
            </div>
          </div>
        </div>

        <div class="flex items-center gap-3 text-[13px] text-[#8A91A0] mb-4">
          <span>{filtered.length} registros</span>
          <span class="text-[#343A4A]">|</span>
          <div class="inline-flex items-center gap-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                class={`h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  filter === f.id
                    ? "bg-[#222631] text-[#F1F2F4]"
                    : "text-[#8A91A0] hover:text-[#F1F2F4]"
                }`}
                onClick={() => onChangeFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div class="border border-dashed border-[#2F3443] rounded-xl px-6 py-12 text-center bg-[#121419]/60">
            <h3 class="text-[15px] font-semibold text-[#F1F2F4] mb-1">Nada neste filtro</h3>
            <p class="text-[13px] text-[#8A91A0]">
              {filter === "active"
                ? "Nenhuma tradução em andamento agora."
                : filter === "error"
                  ? "Nenhum episódio com erro."
                  : "Nenhum histórico registrado."}
            </p>
          </div>
        ) : (
          <div class="border border-[#262A36] rounded-xl overflow-hidden bg-[#181A20]">
            <div class="grid grid-cols-[66px_minmax(0,1fr)_auto] md:grid-cols-[72px_minmax(0,1.4fr)_150px_110px_76px_96px] items-center gap-3.5 px-4 h-9 text-xs font-medium text-[#6B7280] border-b border-[#262A36] bg-[#121419]">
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
                    ? "bg-[#F5C451] animate-pulse"
                    : isError
                      ? "bg-rose-500"
                      : "bg-[#6B7280]";

              return (
                <div
                  key={j.video_id}
                  class="grid grid-cols-[66px_minmax(0,1fr)_auto] md:grid-cols-[72px_minmax(0,1.4fr)_150px_110px_76px_96px] items-center gap-3.5 px-4 py-2.5 border-b border-[#222631] last:border-b-0 hover:bg-[#1E212A] cursor-pointer transition-colors"
                  onClick={() =>
                    onInspectJob(imdbId, j.video_id, isError || isRunning ? "console" : "metrics")
                  }
                >
                  <span class="font-mono text-xs font-semibold text-[#F1F2F4]">
                    {parseEpCode(j.video_id)}
                  </span>

                  <div class="min-w-0">
                    <div class="text-[13.5px] font-medium text-[#F1F2F4] truncate">
                      {j.show_title || j.video_id}
                    </div>
                    <div class={`text-xs truncate mt-0.5 ${isError ? "text-rose-300" : "text-[#8A91A0]"}`}>
                      {isError && j.error ? j.error : lastLog}
                    </div>
                  </div>

                  <div class="hidden md:flex flex-col gap-1">
                    {tot > 0 ? (
                      <>
                        <TokenBar input={inp} output={out} reasoning={thk} />
                        <div class="flex justify-between font-mono text-[11px] text-[#8A91A0]">
                          <span>{fmtTok(tot)}</span>
                          <span>{thk > 0 ? `${Math.round((thk / tot) * 100)}% think` : ""}</span>
                        </div>
                      </>
                    ) : (
                      <span class="font-mono text-xs text-[#5C6373]">—</span>
                    )}
                  </div>

                  <span class="hidden md:inline-flex items-center gap-2 text-xs text-[#8A91A0]">
                    <span class={`w-2 h-2 rounded-full shrink-0 ${dotCls}`} />
                    {STATUS_LABELS[j.status]}
                  </span>

                  <span class="hidden md:block font-mono text-xs text-[#8A91A0] text-right">
                    {isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}
                  </span>

                  <div class="text-right" onClick={(e) => e.stopPropagation()}>
                    {isRunning || isQueued ? (
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-rose-500/30 hover:border-rose-500 hover:bg-rose-500/15 text-xs text-rose-300 cursor-pointer"
                        onClick={() => onCancelJob(j.video_id)}
                      >
                        Cancelar
                      </button>
                    ) : isError || isCancelled ? (
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[#262A36] bg-[#14161B] hover:bg-[#222631] text-xs font-medium text-[#F1F2F4] cursor-pointer"
                        onClick={() => onRetryJob(j.video_id)}
                      >
                        <Icon icon={RotateCcw} size={11} />
                        Refazer
                      </button>
                    ) : (
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs text-[#8A91A0] hover:text-white hover:bg-white/[0.06] cursor-pointer"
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
