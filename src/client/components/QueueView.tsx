import { useMemo, type FC } from "hono/jsx/dom";
import { fmtClock, fmtHuman, fmtTok, parseEpCode, parseJsonArr } from "../format";
import type { JobRecord, LogEntry, QueueFilter } from "../types";
import { Inspector } from "./Inspector";
import { TokenBar } from "./TokenBar";

interface QueueViewProps {
  active: boolean;
  jobs: JobRecord[];
  concurrency: number;
  now: number;
  filter: QueueFilter;
  selectedJobId: string | null;
  onChangeFilter: (filter: QueueFilter) => void;
  onSelectJob: (videoId: string | null) => void;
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
  active,
  jobs,
  concurrency,
  now,
  filter,
  selectedJobId,
  onChangeFilter,
  onSelectJob,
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

  const selectedJob = selectedJobId ? jobs.find((j) => j.video_id === selectedJobId) ?? null : null;
  const shownSlots = Math.min(concurrency, 12);
  const totalTok = sumIn + sumOut + sumThink;

  const emptyMessage =
    filter === "active"
      ? "Nenhuma tradução ativa agora. Cole um link do Stremio (Ctrl+V em qualquer lugar) para começar."
      : filter === "error"
        ? "Nenhum erro registrado."
        : "Nenhum registro neste filtro.";

  return (
    <section class={`view${active ? " active" : ""}`}>
      <div class={`queue-split${selectedJob ? "" : " no-inspector"}`}>
        <div class="queue-main">
          <div class="telemetry">
            <div class="tel-slots">
              <div class="slot-bars">
                {Array.from({ length: shownSlots }, (_, i) => (
                  <span key={i} class={`slot-pip${i < running.length ? " busy" : ""}`} />
                ))}
              </div>
              <div class="tel-label">
                <strong>
                  {running.length}/{concurrency}
                </strong>{" "}
                ativos
              </div>
            </div>

            <div class="tel-ratio">
              <div class="tel-ratio-top">
                <span>Proporção de tokens (sessão atual)</span>
                <span class="mono-num">
                  {totalTok > 0 ? `${fmtTok(totalTok)} tokens` : "sem dados ainda"}
                </span>
              </div>
              <TokenBar input={sumIn} output={sumOut} reasoning={sumThink} />
            </div>

            <div class="tok-legend">
              <span class="lg-item">
                <span class="lg-dot tb-in" />
                Input <strong>{fmtTok(sumIn)}</strong>
              </span>
              <span class="lg-item">
                <span class="lg-dot tb-out" />
                Output <strong>{fmtTok(sumOut)}</strong>
              </span>
              <span class="lg-item">
                <span class="lg-dot tb-think" />
                Think <strong>{fmtTok(sumThink)}</strong>
              </span>
            </div>
          </div>

          <div class="view-bar">
            <div class="seg" role="tablist">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  class={`seg-btn${filter === f.id ? " active" : ""}`}
                  onClick={() => onChangeFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div class="toolbar">
              {errored.length > 0 && (
                <button type="button" class="btn btn-ghost" onClick={onRetryAllErrors}>
                  Reenfileirar erros
                </button>
              )}
              {running.length + queued.length > 0 && (
                <button type="button" class="btn btn-danger" onClick={onCancelAll}>
                  Cancelar tudo
                </button>
              )}
              {inactive.length > 0 && (
                <button type="button" class="btn btn-ghost" onClick={onClearInactive}>
                  Limpar histórico
                </button>
              )}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div class="empty">{emptyMessage}</div>
          ) : (
            <div>
              <div class="q-table-head">
                <span>Ep</span>
                <span>Episódio</span>
                <span class="col-tok">Tokens</span>
                <span>Status</span>
                <span class="num">Tempo</span>
                <span class="num">Ação</span>
              </div>

              {filtered.map((j) => {
                const isRunning = j.status === "running";
                const isQueued = j.status === "queued";
                const isError = j.status === "error";
                const isCancelled = j.status === "cancelled";
                const isSel = selectedJobId === j.video_id;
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

                return (
                  <div
                    key={j.video_id}
                    class={`q-row${isRunning ? " running" : ""}${isSel ? " selected" : ""}`}
                    onClick={() => onSelectJob(j.video_id)}
                  >
                    <span class={`ep-tag${isRunning ? " gold" : ""}`}>
                      {parseEpCode(j.video_id)}
                    </span>

                    <div class="q-info">
                      <div class="q-title">{j.show_title || j.video_id}</div>
                      <div class={`q-step${isError ? " err" : ""}`}>
                        {isError && j.error ? j.error : lastLog}
                      </div>
                    </div>

                    <div class="q-tok-cell">
                      {tot > 0 ? (
                        <>
                          <TokenBar input={inp} output={out} reasoning={thk} />
                          <div class="q-tok-num">
                            <span>{fmtTok(tot)}</span>
                            <span>{thk > 0 ? `${Math.round((thk / tot) * 100)}% think` : ""}</span>
                          </div>
                        </>
                      ) : (
                        <span class="mono-num" style={{ textAlign: "left" }}>
                          —
                        </span>
                      )}
                    </div>

                    <span class={`status-badge st-${j.status}`}>
                      <span class="s-dot" />
                      {STATUS_LABELS[j.status]}
                    </span>

                    <span class={`mono-num${isRunning ? " live" : ""}`}>
                      {isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}
                    </span>

                    <div class="q-act">
                      {isRunning || isQueued ? (
                        <button
                          type="button"
                          class="btn btn-danger"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCancelJob(j.video_id);
                          }}
                        >
                          Cancelar
                        </button>
                      ) : isError || isCancelled ? (
                        <button
                          type="button"
                          class="btn btn-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRetryJob(j.video_id);
                          }}
                        >
                          Refazer
                        </button>
                      ) : (
                        <span class="mono-num">Ver</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <Inspector
          job={selectedJob}
          now={now}
          onClose={() => onSelectJob(null)}
          onCancel={onCancelJob}
          onRetry={onRetryJob}
        />
      </div>
    </section>
  );
};
