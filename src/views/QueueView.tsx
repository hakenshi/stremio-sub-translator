import type { FC } from "hono/jsx";

interface QueueViewProps {
  concurrency: number;
}

export const QueueView: FC<QueueViewProps> = ({ concurrency }) => (
  <section class="view active" id="view-queue">
    <div class="queue-split no-inspector" id="queueSplit">
      <div class="queue-main">
        <div class="telemetry" id="telemetryStrip">
          <div class="tel-slots">
            <div class="slot-bars" id="slotPips" />
            <div class="tel-label">
              <strong id="telActive">0/{concurrency}</strong> ativos
            </div>
          </div>

          <div class="tel-ratio">
            <div class="tel-ratio-top">
              <span>Proporção de tokens (sessão atual)</span>
              <span class="mono-num" id="telTokTotal">
                0
              </span>
            </div>
            <div class="tok-bar" id="telTokBar" />
          </div>

          <div class="tok-legend" id="telLegend">
            <span class="lg-item">
              <span class="lg-dot tb-in" />
              Input <strong id="lgIn">0</strong>
            </span>
            <span class="lg-item">
              <span class="lg-dot tb-out" />
              Output <strong id="lgOut">0</strong>
            </span>
            <span class="lg-item">
              <span class="lg-dot tb-think" />
              Think <strong id="lgThink">0</strong>
            </span>
          </div>
        </div>

        <div class="view-bar">
          <div class="seg" role="tablist">
            <button
              class="seg-btn active"
              data-filter="active"
              onclick="setQueueFilter('active')"
            >
              Ativos
            </button>
            <button class="seg-btn" data-filter="error" onclick="setQueueFilter('error')">
              Erros
            </button>
            <button class="seg-btn" data-filter="done" onclick="setQueueFilter('done')">
              Prontos
            </button>
            <button class="seg-btn" data-filter="all" onclick="setQueueFilter('all')">
              Todos
            </button>
          </div>
          <div class="toolbar">
            <button
              class="btn btn-ghost"
              id="retryErrorsBtn"
              style="display:none;"
              onclick="retryAllErrors()"
            >
              Reenfileirar erros
            </button>
            <button
              class="btn btn-danger"
              id="cancelAllBtn"
              style="display:none;"
              onclick="cancelAllJobs()"
            >
              Cancelar tudo
            </button>
            <button
              class="btn btn-ghost"
              id="clearJobsBtn"
              style="display:none;"
              onclick="clearInactiveJobs()"
            >
              Limpar histórico
            </button>
          </div>
        </div>

        <div id="queueListWrap" />
      </div>

      <aside class="inspector" id="inspectorPane" aria-label="Detalhes do episódio" />
    </div>
  </section>
);
