import { useMemo, type FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import { RotateCcw, Terminal, Trash2, X } from "lucide";
import { fmtClock, fmtHuman, fmtTok, parseEpCode, parseJsonArr } from "../format";
import {
  dotCls,
  dotDone,
  dotErr,
  dotRunning,
  emptyBox,
  numCls,
  pillBtn,
  pillBtnActive,
  pillBtnDanger,
  pillBtnSecondary,
} from "../styles";
import type { DrawerTab, JobRecord, LogEntry, QueueFilter } from "../types";
import { Icon } from "./Icon";
import { TokenBar } from "./TokenBar";

const scrollArea = css`
  flex: 1;
  overflow-y: auto;
  padding: 8px 40px 56px;
  @media (max-width: 768px) {
    padding: 8px 20px 48px;
  }
`;

const container = css`
  max-width: 1280px;
  margin: 0 auto;
  width: 100%;
`;

const topBar = css`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
`;

const kpiGrid = css`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 24px;
  @media (max-width: 900px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

const kpiCard = css`
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 14px 16px;
`;

const tableBox = css`
  border: 1px solid var(--border);
  border-radius: 14px;
  overflow: hidden;
  background: var(--surface);
`;

const tableGrid = css`
  display: grid;
  grid-template-columns: 72px minmax(0, 1.4fr) 150px 110px 76px 96px;
  align-items: center;
  gap: 14px;
  padding: 0 16px;
  @media (max-width: 768px) {
    grid-template-columns: 66px minmax(0, 1fr) auto;
  }
`;

const tableHead = css`
  height: 36px;
  font-size: 12px;
  font-weight: 500;
  color: var(--subtle);
  border-bottom: 1px solid var(--border);
  background: rgba(9, 9, 11, 0.55);
`;

const tableRow = css`
  padding-top: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(39, 39, 42, 0.6);
  cursor: pointer;
  transition: background 100ms ease;
  &:last-child {
    border-bottom: 0;
  }
  &:hover {
    background: var(--elevated);
  }
`;

const hideSm = css`
  @media (max-width: 768px) {
    display: none;
  }
`;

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
    <div class={scrollArea}>
      <div class={container}>
        <div class={topBar}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                class={cx(pillBtn, filter === f.id && pillBtnActive)}
                onClick={() => onChangeFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {errored.length > 0 && (
              <button type="button" class={cx(pillBtn, pillBtnSecondary)} onClick={onRetryAllErrors}>
                <Icon icon={RotateCcw} size={13} />
                Reenfileirar erros ({errored.length})
              </button>
            )}
            {running.length + queued.length > 0 && (
              <button type="button" class={cx(pillBtn, pillBtnDanger)} onClick={onCancelAll}>
                <Icon icon={X} size={13} />
                Cancelar tudo
              </button>
            )}
            {inactive.length > 0 && (
              <button type="button" class={pillBtn} onClick={onClearInactive}>
                <Icon icon={Trash2} size={13} />
                Limpar histórico
              </button>
            )}
          </div>
        </div>

        <div class={kpiGrid}>
          <div class={kpiCard}>
            <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Slots ativos (BullMQ)</div>
            <div class={numCls} style={{ fontSize: "20px", fontWeight: 600, marginTop: "4px" }}>
              {running.length}/{concurrency}
            </div>
            <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "2px" }}>
              {queued.length} na fila
            </div>
          </div>
          <div class={kpiCard}>
            <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Input tokens</div>
            <div class={numCls} style={{ fontSize: "20px", fontWeight: 600, marginTop: "4px" }}>
              {fmtTok(sumIn)}
            </div>
            <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "2px" }}>
              enviados ao modelo
            </div>
          </div>
          <div class={kpiCard}>
            <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Output tokens</div>
            <div class={numCls} style={{ fontSize: "20px", fontWeight: 600, marginTop: "4px" }}>
              {fmtTok(sumOut)}
            </div>
            <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "2px" }}>
              falas traduzidas
            </div>
          </div>
          <div class={kpiCard}>
            <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Thinking tokens</div>
            <div class={numCls} style={{ fontSize: "20px", fontWeight: 600, marginTop: "4px" }}>
              {fmtTok(sumThink)}
            </div>
            <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "2px" }}>
              {totalTok > 0 ? `${Math.round((sumThink / totalTok) * 100)}% do total` : "sem dados"}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div class={emptyBox}>
            <h3 style={{ margin: "0 0 4px", fontSize: "15px", fontWeight: 600, color: "var(--ink)" }}>
              Nada neste filtro
            </h3>
            <p style={{ margin: 0, fontSize: "13px" }}>
              {filter === "active"
                ? "Nenhuma tradução em andamento agora."
                : filter === "error"
                  ? "Nenhum episódio com erro."
                  : "Nenhum histórico registrado."}
            </p>
          </div>
        ) : (
          <div class={tableBox}>
            <div class={cx(tableGrid, tableHead)}>
              <span>Ep</span>
              <span>Episódio</span>
              <span class={hideSm}>Tokens</span>
              <span class={hideSm}>Status</span>
              <span class={hideSm} style={{ textAlign: "right" }}>
                Tempo
              </span>
              <span style={{ textAlign: "right" }}>Ação</span>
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

              const stDot = cx(
                dotCls,
                j.status === "done" && dotDone,
                (isRunning || isQueued) && dotRunning,
                isError && dotErr
              );

              return (
                <div
                  key={j.video_id}
                  class={cx(tableGrid, tableRow)}
                  onClick={() =>
                    onInspectJob(imdbId, j.video_id, isError || isRunning ? "console" : "metrics")
                  }
                >
                  <span class={numCls} style={{ fontSize: "12px", fontWeight: 600 }}>
                    {parseEpCode(j.video_id)}
                  </span>

                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: "13.5px",
                        fontWeight: 500,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {j.show_title || j.video_id}
                    </div>
                    <div
                      style={{
                        fontSize: "12px",
                        color: isError ? "var(--err-text)" : "var(--subtle)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        marginTop: "2px",
                      }}
                    >
                      {isError && j.error ? j.error : lastLog}
                    </div>
                  </div>

                  <div class={hideSm} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                    {tot > 0 ? (
                      <>
                        <TokenBar input={inp} output={out} reasoning={thk} />
                        <div
                          class={numCls}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: "11px",
                            color: "var(--subtle)",
                          }}
                        >
                          <span>{fmtTok(tot)}</span>
                          <span>{thk > 0 ? `${Math.round((thk / tot) * 100)}% think` : ""}</span>
                        </div>
                      </>
                    ) : (
                      <span style={{ fontSize: "12px", color: "var(--subtle)" }}>—</span>
                    )}
                  </div>

                  <span
                    class={hideSm}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: "12px",
                      color: "var(--muted)",
                    }}
                  >
                    <span class={stDot} />
                    {STATUS_LABELS[j.status]}
                  </span>

                  <span
                    class={cx(hideSm, numCls)}
                    style={{ fontSize: "12px", color: "var(--muted)", textAlign: "right" }}
                  >
                    {isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}
                  </span>

                  <div style={{ textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                    {isRunning || isQueued ? (
                      <button
                        type="button"
                        class={cx(pillBtn, pillBtnDanger)}
                        style={{ height: "28px", fontSize: "12px", padding: "0 12px" }}
                        onClick={() => onCancelJob(j.video_id)}
                      >
                        Cancelar
                      </button>
                    ) : isError || isCancelled ? (
                      <button
                        type="button"
                        class={cx(pillBtn, pillBtnSecondary)}
                        style={{ height: "28px", fontSize: "12px", padding: "0 12px" }}
                        onClick={() => onRetryJob(j.video_id)}
                      >
                        <Icon icon={RotateCcw} size={11} />
                        Refazer
                      </button>
                    ) : (
                      <button
                        type="button"
                        class={pillBtn}
                        style={{ height: "28px", fontSize: "12px", padding: "0 10px" }}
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
