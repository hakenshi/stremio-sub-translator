import { useMemo, type FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import { RotateCcw, Terminal, Trash2, X } from "lucide";
import { fmtClock, fmtHuman, fmtTok, parseEpCode, parseJsonArr, posterUrl } from "../format";
import {
  btnBase,
  btnDanger,
  btnSecondary,
  dotCls,
  dotDone,
  dotErr,
  dotRunning,
  emptyBox,
  iconBtn,
  numCls,
  segItem,
  segItemActive,
  segTrack,
} from "../styles";
import type { DrawerTab, JobRecord, LogEntry, QueueFilter } from "../types";
import { Icon } from "./Icon";
import { TokenBar } from "./TokenBar";

const scrollArea = css`
  flex: 1;
  overflow-y: auto;
  padding: 28px 40px 64px;
  @media (max-width: 768px) {
    padding: 20px 18px 48px;
  }
`;

const container = css`
  max-width: 1240px;
  margin: 0 auto;
  width: 100%;
`;

const headRow = css`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
`;

const telemetryBar = css`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  margin-bottom: 24px;
  @media (max-width: 820px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

const telemetryCell = css`
  padding: 16px 20px 16px 0;
  border-right: 1px solid var(--border);
  padding-left: 20px;
  &:first-child {
    padding-left: 0;
  }
  &:last-child {
    border-right: 0;
    padding-right: 0;
  }
  @media (max-width: 820px) {
    border-right: 0;
    padding-left: 0;
    padding-right: 12px;
  }
`;

const tableGrid = css`
  display: grid;
  grid-template-columns: 36px 68px minmax(0, 1.6fr) 150px 110px 76px 88px;
  align-items: center;
  gap: 14px;
  padding: 0 12px;
  @media (max-width: 768px) {
    grid-template-columns: 60px minmax(0, 1fr) auto;
    padding: 0 4px;
  }
`;

const tableHead = css`
  height: 34px;
  font-size: 12px;
  font-weight: 500;
  color: var(--subtle);
  border-bottom: 1px solid var(--border);
`;

const tableRow = css`
  padding-top: 11px;
  padding-bottom: 11px;
  border-bottom: 1px solid rgba(38, 35, 32, 0.72);
  cursor: pointer;
  border-radius: 8px;
  transition: background 100ms ease;
  &:hover {
    background: var(--surface);
  }
`;

const miniPoster = css`
  width: 28px;
  height: 42px;
  border-radius: 4px;
  object-fit: cover;
  background: var(--surface);
  border: 1px solid var(--border);
  display: block;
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
        <div class={headRow}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
            <h1
              style={{
                margin: 0,
                fontSize: "22px",
                fontWeight: 600,
                letterSpacing: "-0.025em",
                lineHeight: 1.2,
              }}
            >
              Fila
            </h1>
            <div class={segTrack}>
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  class={cx(segItem, filter === f.id && segItemActive)}
                  onClick={() => onChangeFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {errored.length > 0 && (
              <button type="button" class={cx(btnBase, btnSecondary)} onClick={onRetryAllErrors}>
                <Icon icon={RotateCcw} size={13} />
                Refazer erros ({errored.length})
              </button>
            )}
            {running.length + queued.length > 0 && (
              <button type="button" class={cx(btnBase, btnDanger)} onClick={onCancelAll}>
                <Icon icon={X} size={13} />
                Cancelar tudo
              </button>
            )}
            {inactive.length > 0 && (
              <button type="button" class={btnBase} onClick={onClearInactive}>
                <Icon icon={Trash2} size={13} />
                Limpar histórico
              </button>
            )}
          </div>
        </div>

        <div class={telemetryBar}>
          <div class={telemetryCell}>
            <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Em andamento</div>
            <div class={numCls} style={{ fontSize: "22px", fontWeight: 600, marginTop: "4px", letterSpacing: "-0.02em" }}>
              {running.length}
              <span style={{ fontSize: "14px", fontWeight: 400, color: "var(--subtle)" }}>
                /{concurrency}
              </span>
            </div>
            <div class={numCls} style={{ fontSize: "12px", color: "var(--muted)", marginTop: "2px" }}>
              {queued.length === 0
                ? "nenhum na fila"
                : queued.length === 1
                  ? "1 aguardando"
                  : `${queued.length} aguardando`}
            </div>
          </div>

          <div class={telemetryCell}>
            <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Tokens enviados</div>
            <div class={numCls} style={{ fontSize: "22px", fontWeight: 600, marginTop: "4px", letterSpacing: "-0.02em" }}>
              {fmtTok(sumIn)}
            </div>
            <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "2px" }}>
              entrada de diálogo
            </div>
          </div>

          <div class={telemetryCell}>
            <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Tokens gerados</div>
            <div class={numCls} style={{ fontSize: "22px", fontWeight: 600, marginTop: "4px", letterSpacing: "-0.02em" }}>
              {fmtTok(sumOut)}
            </div>
            <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "2px" }}>
              falas traduzidas
            </div>
          </div>

          <div class={telemetryCell}>
            <div style={{ fontSize: "12px", color: "var(--subtle)" }}>Raciocínio</div>
            <div class={numCls} style={{ fontSize: "22px", fontWeight: 600, marginTop: "4px", letterSpacing: "-0.02em" }}>
              {fmtTok(sumThink)}
            </div>
            <div style={{ marginTop: "8px" }}>
              {totalTok > 0 ? (
                <TokenBar input={sumIn} output={sumOut} reasoning={sumThink} />
              ) : (
                <span style={{ fontSize: "12px", color: "var(--subtle)" }}>sem dados ainda</span>
              )}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div class={emptyBox}>
            <h2 style={{ margin: "0 0 6px", fontSize: "15px", fontWeight: 600, color: "var(--ink)" }}>
              {filter === "active"
                ? "Fila livre"
                : filter === "error"
                  ? "Nenhum erro registrado"
                  : "Histórico vazio"}
            </h2>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--muted)" }}>
              {filter === "active"
                ? "Cole o link de uma série ou pesquise um título acima para começar a traduzir."
                : "Os episódios processados aparecem aqui em tempo real."}
            </p>
          </div>
        ) : (
          <div>
            <div class={cx(tableGrid, tableHead)}>
              <span class={hideSm} />
              <span>Ep</span>
              <span>Título</span>
              <span class={hideSm}>Tokens</span>
              <span class={hideSm}>Estado</span>
              <span class={hideSm} style={{ textAlign: "right" }}>
                Tempo
              </span>
              <span style={{ textAlign: "right" }}>Ações</span>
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
                  <img
                    class={cx(miniPoster, hideSm)}
                    src={posterUrl(imdbId)}
                    alt=""
                    loading="lazy"
                    onError={(e: Event) => {
                      (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
                    }}
                  />

                  <span class={numCls} style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--ink-soft)" }}>
                    {parseEpCode(j.video_id)}
                  </span>

                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: "13.5px",
                        fontWeight: 500,
                        color: "var(--ink)",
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

                  <div class={hideSm}>
                    {tot > 0 ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                        <TokenBar input={inp} output={out} reasoning={thk} />
                        <span class={numCls} style={{ fontSize: "11.5px", color: "var(--subtle)" }}>
                          {fmtTok(tot)} tokens
                        </span>
                      </div>
                    ) : (
                      <span style={{ fontSize: "12px", color: "var(--subtle)" }}>—</span>
                    )}
                  </div>

                  <div
                    class={hideSm}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "7px",
                      fontSize: "12.5px",
                      color: isError ? "var(--err-text)" : "var(--muted)",
                    }}
                  >
                    <span class={stDot} />
                    <span>{STATUS_LABELS[j.status]}</span>
                  </div>

                  <span
                    class={cx(hideSm, numCls)}
                    style={{ textAlign: "right", fontSize: "12.5px", color: "var(--muted)" }}
                  >
                    {isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}
                  </span>

                  <div
                    style={{ display: "flex", justifyContent: "flex-end", gap: "2px" }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      class={iconBtn}
                      title="Ver console"
                      onClick={() => onInspectJob(imdbId, j.video_id, "console")}
                    >
                      <Icon icon={Terminal} size={14} />
                    </button>
                    {(isRunning || isQueued) && (
                      <button
                        type="button"
                        class={iconBtn}
                        style={{ color: "var(--err-text)" }}
                        title="Cancelar"
                        onClick={() => onCancelJob(j.video_id)}
                      >
                        <Icon icon={X} size={14} />
                      </button>
                    )}
                    {(isError || isCancelled) && (
                      <button
                        type="button"
                        class={iconBtn}
                        title="Refazer"
                        onClick={() => onRetryJob(j.video_id)}
                      >
                        <Icon icon={RotateCcw} size={14} />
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
