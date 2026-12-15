import { useState, type FC } from "hono/jsx/dom";
import { fmtClock, fmtHuman, fmtTok, fmtTs, parseEpCode, parseJsonArr } from "../format";
import type { JobRecord, LogEntry, RequestLog } from "../types";
import { TokenBar } from "./TokenBar";

interface InspectorProps {
  job: JobRecord | null;
  now: number;
  onClose: () => void;
  onCancel: (videoId: string) => void;
  onRetry: (videoId: string) => void;
}

export const Inspector: FC<InspectorProps> = ({ job, now, onClose, onCancel, onRetry }) => {
  const [openReasons, setOpenReasons] = useState<Record<string, boolean>>({});

  if (!job) {
    return <aside class="inspector" aria-label="Detalhes do episódio" />;
  }

  const isRunning = job.status === "running";
  const isQueued = job.status === "queued";
  const elapsed = isRunning && job.started_at ? Math.max(0, now - job.started_at) : job.duration_ms;

  const inp = Number(job.input_tokens || 0);
  const out = Number(job.output_tokens || 0);
  const thk = Number(job.reasoning_tokens || 0);
  const tot = inp + out + thk;
  const pct = (v: number) => (tot > 0 ? `${Math.round((v / tot) * 100)}%` : "0%");

  const reqs = parseJsonArr<RequestLog>(job.requests).slice().reverse();
  const logs = parseJsonArr<LogEntry>(job.logs).slice().reverse();

  const toggleReason = (key: string) => {
    setOpenReasons((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <aside class="inspector" aria-label="Detalhes do episódio">
      <div class="insp-head">
        <div style={{ minWidth: "0" }}>
          <h3 class="insp-title">
            {job.show_title || job.video_id} {parseEpCode(job.video_id)}
          </h3>
          <div class="insp-sub">{job.video_id}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: "0" }}>
          <span class={`mono-num${isRunning ? " live" : ""}`}>
            {isRunning ? fmtClock(elapsed) : fmtHuman(elapsed)}
          </span>
          {(isRunning || isQueued) && (
            <button type="button" class="btn btn-danger" onClick={() => onCancel(job.video_id)}>
              Cancelar
            </button>
          )}
          {(job.status === "error" || job.status === "cancelled") && (
            <button type="button" class="btn btn-xs" onClick={() => onRetry(job.video_id)}>
              Refazer
            </button>
          )}
          <button type="button" class="btn btn-xs" onClick={onClose} title="Fechar painel">
            ×
          </button>
        </div>
      </div>

      {job.status === "error" && job.error && <div class="tok-card err-card">{job.error}</div>}

      <div class="tok-card">
        <div class="insp-section-title" style={{ marginBottom: "8px" }}>
          <span>Consumo de tokens</span>
          <span class="mono-num">{fmtTok(tot)} total</span>
        </div>
        <TokenBar input={inp} output={out} reasoning={thk} lg />
        <div class="tok-numbers">
          <div class="tn-box">
            <span class="tn-lbl">
              <span class="lg-dot tb-in" />
              Input
            </span>
            <span class="tn-val">{fmtTok(inp)}</span>
            <span class="tn-pct">{pct(inp)}</span>
          </div>
          <div class="tn-box">
            <span class="tn-lbl">
              <span class="lg-dot tb-out" />
              Output
            </span>
            <span class="tn-val">{fmtTok(out)}</span>
            <span class="tn-pct">{pct(out)}</span>
          </div>
          <div class="tn-box">
            <span class="tn-lbl">
              <span class="lg-dot tb-think" />
              Think
            </span>
            <span class="tn-val">{fmtTok(thk)}</span>
            <span class="tn-pct">{pct(thk)}</span>
          </div>
        </div>
      </div>

      <div>
        <div class="insp-section-title">
          <span>Requests ao modelo</span>
          <span>
            {reqs.length} {reqs.length === 1 ? "chamada" : "chamadas"}
          </span>
        </div>

        {reqs.length > 0 ? (
          <div class="req-list">
            {reqs.map((r, idx) => {
              const rIn = Number(r.input || 0);
              const rCache = Number(r.cacheRead || 0);
              const rOut = Number(r.output || 0);
              const rThk = Number(r.reasoning || 0);
              const rTotalOut = rOut + rThk;
              const badFinish = Boolean(r.finish && r.finish !== "stop");
              const rKey = `${job.video_id}|${r.label}|${r.at ?? idx}`;
              const isOpen = Boolean(openReasons[rKey]);

              return (
                <div class="req-card" key={rKey}>
                  <div class="req-top">
                    <span class="req-label">{r.label}</span>
                    <div class="req-meta">
                      <span class={r.cuesGot < r.cuesSent ? "warn" : ""}>
                        {r.cuesGot}/{r.cuesSent} falas
                      </span>
                      <span>{fmtHuman(r.durationMs)}</span>
                      <span class={badFinish ? "warn" : ""}>{r.finish || "stop"}</span>
                    </div>
                  </div>
                  <TokenBar input={rIn} output={rOut} reasoning={rThk} />
                  <div class="req-stats-row">
                    <div class="rs-item">
                      <span class="rs-k">Input</span>
                      <span class="rs-v">
                        {fmtTok(rIn)}
                        {rCache ? ` (+${fmtTok(rCache)})` : ""}
                      </span>
                    </div>
                    <div class="rs-item">
                      <span class="rs-k">Output</span>
                      <span class="rs-v">{fmtTok(rOut)}</span>
                    </div>
                    <div class="rs-item">
                      <span class="rs-k">Think</span>
                      <span class="rs-v">{fmtTok(rThk)}</span>
                    </div>
                    <div class="rs-item">
                      <span class="rs-k">Saída total</span>
                      <span class="rs-v gold">{fmtTok(rTotalOut)}</span>
                    </div>
                  </div>
                  {r.reasoningText && (
                    <>
                      <button
                        type="button"
                        class={`reason-toggle${isOpen ? " open" : ""}`}
                        onClick={() => toggleReason(rKey)}
                      >
                        <span>Reasoning do modelo</span>
                        <span>{isOpen ? "Ocultar" : "Ler"}</span>
                      </button>
                      {isOpen && <div class="reason-body">{r.reasoningText}</div>}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div class="page-sub">
            As métricas de cada request aparecem aqui assim que o primeiro lote responder.
          </div>
        )}
      </div>

      <div>
        <div class="insp-section-title">
          <span>Logs (mais recente no topo)</span>
          <span>{logs.length}</span>
        </div>

        {logs.length > 0 ? (
          <div class="feed">
            {logs.map((l, idx) => (
              <div class="feed-item" key={`${l.at}-${idx}`}>
                <span class="feed-ts">{fmtTs(l.at)}</span>
                <span class={`feed-msg${l.msg.startsWith("Erro:") ? " err" : ""}`}>{l.msg}</span>
              </div>
            ))}
          </div>
        ) : (
          <div class="page-sub">Aguardando eventos...</div>
        )}
      </div>
    </aside>
  );
};
