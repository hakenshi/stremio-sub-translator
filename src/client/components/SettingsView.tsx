import { useEffect, useState, type FC } from "hono/jsx/dom";
import { fmtTs } from "../format";
import type { PublicConfig } from "../types";

interface SettingsViewProps {
  active: boolean;
  initialConcurrency: number;
  initialBatchSize: number;
  onSaved: () => void;
  onToast: (message: string) => void;
}

const CONCURRENCY_OPTIONS = [1, 2, 4, 6, 8, 12, 16, 24];
const BATCH_OPTIONS = [80, 120, 160, 200, 250, 300, 400];

export const SettingsView: FC<SettingsViewProps> = ({
  active,
  initialConcurrency,
  initialBatchSize,
  onSaved,
  onToast,
}) => {
  const [loaded, setLoaded] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [concurrency, setConcurrency] = useState(initialConcurrency);
  const [batchSize, setBatchSize] = useState(initialBatchSize);
  const [model, setModel] = useState("opencode/deepseek-v4.1-flash-free");
  const [targetLang, setTargetLang] = useState("pt-BR");
  const [stripHonorifics, setStripHonorifics] = useState(true);
  const [autoOnPlay, setAutoOnPlay] = useState(false);
  const [prefetchSeason, setPrefetchSeason] = useState(false);
  const [stremioUrl, setStremioUrl] = useState("http://127.0.0.1:11470");
  const [savedHint, setSavedHint] = useState("");

  useEffect(() => {
    if (!active || loaded) return;
    let cancelled = false;

    void (async () => {
      try {
        const [cfgRes, modRes] = await Promise.all([fetch("/api/settings"), fetch("/api/models")]);
        const cfg = (await cfgRes.json()) as PublicConfig;
        const modData = (await modRes.json()) as { models?: string[] };
        if (cancelled) return;

        const list = modData.models ?? [];
        const currentModel = cfg.opencodeModel || cfg.model;
        setModels(list.includes(currentModel) ? list : [currentModel, ...list]);
        setConcurrency(cfg.seasonConcurrency || 4);
        setBatchSize(cfg.maxCuesPerCall || 160);
        setModel(currentModel);
        setTargetLang(cfg.targetLang || "pt-BR");
        setStripHonorifics(Boolean(cfg.stripHonorifics));
        setAutoOnPlay(Boolean(cfg.autoTranslateOnPlay));
        setPrefetchSeason(Boolean(cfg.prefetchSeason));
        setStremioUrl(cfg.stremioServerUrl || "http://127.0.0.1:11470");
        setLoaded(true);
      } catch {
        onToast("Erro ao carregar configurações");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [active, loaded]);

  const handleSave = async () => {
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seasonConcurrency: concurrency,
          maxCuesPerCall: batchSize,
          opencodeModel: model.trim(),
          targetLang,
          stripHonorifics,
          autoTranslateOnPlay: autoOnPlay,
          prefetchSeason,
          stremioServerUrl: stremioUrl.trim(),
        }),
      });
      if (res.ok) {
        onToast("Configurações salvas");
        setSavedHint(`Salvo às ${fmtTs(new Date())}`);
        onSaved();
      } else {
        onToast("Erro ao salvar");
      }
    } catch {
      onToast("Erro ao salvar");
    }
  };

  return (
    <section class={`view${active ? " active" : ""}`}>
      <div class="scroll-pane">
        <div class="lib-head">
          <div>
            <h2 class="page-title">Configurações</h2>
            <div class="page-sub">Salvas no SQLite e aplicadas na hora sem reiniciar.</div>
          </div>
        </div>

        <div class="settings-grid">
          <div class="setting-row">
            <div>
              <div class="setting-label">Traduções simultâneas</div>
              <div class="setting-help">Quantos episódios traduzir em paralelo na fila.</div>
            </div>
            <div class="chip-group">
              {CONCURRENCY_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  class={`num-chip${concurrency === n ? " active" : ""}`}
                  onClick={() => setConcurrency(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-label">Falas por lote (request)</div>
              <div class="setting-help">
                Quantas falas enviar por chamada ao modelo (160 evita estourar o limite de saída).
              </div>
            </div>
            <div class="chip-group">
              {BATCH_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  class={`num-chip${batchSize === n ? " active" : ""}`}
                  onClick={() => setBatchSize(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-label">Modelo do OpenCode</div>
              <div class="setting-help">Modelo usado nas traduções em texto integral.</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <select
                class="field"
                value={model}
                onChange={(e) => setModel((e.target as HTMLSelectElement).value)}
              >
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                    {m.includes("-free") ? " (grátis)" : ""}
                  </option>
                ))}
              </select>
              <input
                class="field"
                value={model}
                placeholder="provider/model"
                onInput={(e) => setModel((e.target as HTMLInputElement).value)}
              />
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-label">Idioma das legendas</div>
              <div class="setting-help">Idioma final gerado para o Stremio.</div>
            </div>
            <select
              class="field"
              value={targetLang}
              onChange={(e) => setTargetLang((e.target as HTMLSelectElement).value)}
            >
              <option value="pt-BR">Português (Brasil)</option>
              <option value="pt-PT">Português (Portugal)</option>
              <option value="es">Espanhol</option>
              <option value="en">Inglês</option>
              <option value="fr">Francês</option>
            </select>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-label">Comportamento</div>
              <div class="setting-help">Regras de adaptação e disparo.</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <label class="toggle-row">
                <input
                  type="checkbox"
                  checked={stripHonorifics}
                  onChange={(e) => setStripHonorifics((e.target as HTMLInputElement).checked)}
                />
                Remover honoríficos japoneses (-san, -chan, -kun, -senpai)
              </label>
              <label class="toggle-row">
                <input
                  type="checkbox"
                  checked={autoOnPlay}
                  onChange={(e) => setAutoOnPlay((e.target as HTMLInputElement).checked)}
                />
                Traduzir automaticamente ao dar play no Stremio (desligado = só o que você colar
                aqui)
              </label>
              <label class="toggle-row">
                <input
                  type="checkbox"
                  checked={prefetchSeason}
                  onChange={(e) => setPrefetchSeason((e.target as HTMLInputElement).checked)}
                />
                Quando automático estiver ligado, pré-traduzir o resto da temporada
              </label>
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-label">Servidor local do Stremio</div>
              <div class="setting-help">
                Usado para extrair legendas embutidas via Torrentio quando o OpenSubtitles falha.
              </div>
            </div>
            <input
              class="field"
              value={stremioUrl}
              placeholder="http://127.0.0.1:11470"
              onInput={(e) => setStremioUrl((e.target as HTMLInputElement).value)}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <button type="button" class="btn btn-primary" onClick={() => void handleSave()}>
              Salvar configurações
            </button>
            <span class="page-sub">{savedHint}</span>
          </div>
        </div>
      </div>
    </section>
  );
};
