import { useEffect, useState, type FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import { Check, KeyRound, Trash2 } from "lucide";
import { fmtTs } from "../format";
import { fieldCls, numCls, pillBtn, pillBtnActive, pillBtnSecondary } from "../styles";
import type { BackendKind, PublicConfig, ReasoningLevel } from "../types";
import { Icon } from "./Icon";

const scrollArea = css`
  flex: 1;
  overflow-y: auto;
  padding: 8px 40px 56px;
  @media (max-width: 768px) {
    padding: 8px 20px 48px;
  }
`;

const container = css`
  max-width: 780px;
  margin: 0 auto;
  width: 100%;
`;

const cardCls = css`
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
  overflow: hidden;
`;

const rowCls = css`
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  gap: 18px;
  padding: 20px;
  border-bottom: 1px solid rgba(39, 39, 42, 0.8);
  align-items: start;
  &:last-child {
    border-bottom: 0;
  }
  @media (max-width: 640px) {
    grid-template-columns: 1fr;
    gap: 10px;
  }
`;

const chipGroup = css`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const toggleLabel = css`
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13.5px;
  color: #e4e4e7;
  cursor: pointer;
`;

interface SettingsViewProps {
  initialConcurrency: number;
  initialBatchSize: number;
  onSaved: () => void;
  onToast: (message: string) => void;
}

const CONCURRENCY_OPTIONS = [1, 2, 4, 6, 8, 12, 16, 24];
const BATCH_OPTIONS = [80, 120, 160, 200, 250, 300, 400];
const REASONING_OPTIONS: Array<{ id: ReasoningLevel; label: string }> = [
  { id: "off", label: "Desligado" },
  { id: "minimal", label: "Mínimo" },
  { id: "low", label: "Baixo" },
  { id: "medium", label: "Médio" },
  { id: "high", label: "Alto" },
];

export const SettingsView: FC<SettingsViewProps> = ({
  initialConcurrency,
  initialBatchSize,
  onSaved,
  onToast,
}) => {
  const [backend, setBackend] = useState<BackendKind>("opencode");
  const [provider, setProvider] = useState("opencode");
  const [model, setModel] = useState("deepseek-v4.1-flash-free");
  const [opencodeFullModel, setOpencodeFullModel] = useState("opencode/deepseek-v4.1-flash-free");

  const [opencodeModels, setOpencodeModels] = useState<string[]>([]);
  const [piProviders, setPiProviders] = useState<string[]>([]);
  const [piModels, setPiModels] = useState<string[]>([]);

  const [apiKeyInput, setApiKeyInput] = useState("");
  const [hasApiKey, setHasApiKey] = useState(false);
  const [apiKeyMasked, setApiKeyMasked] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [reasoning, setReasoning] = useState<ReasoningLevel>("off");
  const [temperatureStr, setTemperatureStr] = useState("");

  const [concurrency, setConcurrency] = useState(initialConcurrency);
  const [batchSize, setBatchSize] = useState(initialBatchSize);
  const [targetLang, setTargetLang] = useState("pt-BR");
  const [stripHonorifics, setStripHonorifics] = useState(true);
  const [autoOnPlay, setAutoOnPlay] = useState(false);
  const [prefetchSeason, setPrefetchSeason] = useState(false);
  const [stremioUrl, setStremioUrl] = useState("http://127.0.0.1:11470");
  const [savedHint, setSavedHint] = useState("");

  const loadPiModels = async (prov: string) => {
    try {
      const res = await fetch(`/api/providers/${encodeURIComponent(prov)}/models`);
      const data = (await res.json()) as { models?: string[] };
      setPiModels(data.models ?? []);
    } catch {
      setPiModels([]);
    }
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [cfgRes, provRes] = await Promise.all([fetch("/api/settings"), fetch("/api/providers")]);
        const cfg = (await cfgRes.json()) as PublicConfig;
        const provData = (await provRes.json()) as {
          opencodeModels?: string[];
          piProviders?: string[];
        };
        if (cancelled) return;

        const ocList = provData.opencodeModels ?? [];
        const full = cfg.fullModel || cfg.opencodeModel;
        setOpencodeModels(ocList.includes(full) ? ocList : [full, ...ocList]);
        setPiProviders(provData.piProviders ?? []);

        setBackend(cfg.backend || "opencode");
        setProvider(cfg.provider || "openai");
        setModel(cfg.model || "");
        setOpencodeFullModel(full);
        setHasApiKey(Boolean(cfg.hasApiKey));
        setApiKeyMasked(cfg.apiKeyMasked || "");
        setBaseUrl(cfg.baseUrl || "");
        setReasoning(cfg.reasoning || "off");
        setTemperatureStr(cfg.temperature !== null && cfg.temperature !== undefined ? String(cfg.temperature) : "");

        setConcurrency(cfg.seasonConcurrency || 4);
        setBatchSize(cfg.maxCuesPerCall || 160);
        setTargetLang(cfg.targetLang || "pt-BR");
        setStripHonorifics(Boolean(cfg.stripHonorifics));
        setAutoOnPlay(Boolean(cfg.autoTranslateOnPlay));
        setPrefetchSeason(Boolean(cfg.prefetchSeason));
        setStremioUrl(cfg.stremioServerUrl || "http://127.0.0.1:11470");

        if (cfg.backend === "pi-ai" && cfg.provider) {
          void loadPiModels(cfg.provider);
        }
      } catch {
        onToast("Erro ao carregar configurações");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleBackendSwitch = (next: BackendKind) => {
    setBackend(next);
    if (next === "pi-ai") {
      const nextProv = piProviders.includes(provider) ? provider : "openai";
      setProvider(nextProv);
      void loadPiModels(nextProv);
    }
  };

  const handlePiProviderChange = (nextProv: string) => {
    setProvider(nextProv);
    void (async () => {
      const res = await fetch(`/api/providers/${encodeURIComponent(nextProv)}/models`);
      const data = (await res.json()) as { models?: string[] };
      const list = data.models ?? [];
      setPiModels(list);
      if (list.length > 0 && !list.includes(model)) {
        setModel(list[0]);
      }
    })();
  };

  const clearSavedKey = async () => {
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clearApiKey: true }),
    });
    if (res.ok) {
      setHasApiKey(false);
      setApiKeyMasked("");
      setApiKeyInput("");
      onToast("Chave removida");
    }
  };

  const handleSave = async () => {
    const tempTrim = temperatureStr.trim();
    const parsedTemp = tempTrim === "" ? null : Number(tempTrim);
    if (parsedTemp !== null && (Number.isNaN(parsedTemp) || parsedTemp < 0 || parsedTemp > 2)) {
      onToast("Temperatura deve ficar entre 0 e 2");
      return;
    }

    const payload: Record<string, unknown> = {
      backend,
      reasoning,
      temperature: parsedTemp,
      seasonConcurrency: concurrency,
      maxCuesPerCall: batchSize,
      targetLang,
      stripHonorifics,
      autoTranslateOnPlay: autoOnPlay,
      prefetchSeason,
      stremioServerUrl: stremioUrl.trim(),
    };

    if (backend === "opencode") {
      payload.opencodeModel = opencodeFullModel.trim();
    } else {
      payload.provider = provider;
      payload.model = model.trim();
      payload.baseUrl = baseUrl.trim();
      if (apiKeyInput.trim()) payload.apiKey = apiKeyInput.trim();
    }

    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as { settings?: PublicConfig };
        if (data.settings) {
          setHasApiKey(Boolean(data.settings.hasApiKey));
          setApiKeyMasked(data.settings.apiKeyMasked || "");
          setApiKeyInput("");
        }
        onToast("Configurações salvas");
        setSavedHint(`Salvo às ${fmtTs(new Date())}`);
        onSaved();
      } else {
        onToast("Erro ao salvar configurações");
      }
    } catch {
      onToast("Erro ao salvar configurações");
    }
  };

  return (
    <div class={scrollArea}>
      <div class={container}>
        <div style={{ marginBottom: "22px" }}>
          <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 600, letterSpacing: "-0.02em" }}>
            Configurações
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "13px", color: "var(--subtle)" }}>
            Salvas no SQLite (Drizzle) e aplicadas na hora no worker BullMQ sem reiniciar.
          </p>
        </div>

        <div class={cardCls}>
          {/* Backend selector */}
          <div class={rowCls}>
            <div>
              <div style={{ fontSize: "14px", fontWeight: 500 }}>Engine de tradução</div>
              <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "4px" }}>
                Use OpenCode (modelos logados/grátis) ou Pi AI pra conectar qualquer provedor com
                sua própria API key.
              </div>
            </div>
            <div class={chipGroup}>
              <button
                type="button"
                class={cx(pillBtn, backend === "opencode" ? pillBtnActive : pillBtnSecondary)}
                onClick={() => handleBackendSwitch("opencode")}
              >
                OpenCode
              </button>
              <button
                type="button"
                class={cx(pillBtn, backend === "pi-ai" ? pillBtnActive : pillBtnSecondary)}
                onClick={() => handleBackendSwitch("pi-ai")}
              >
                Pi AI (Multi-provider)
              </button>
            </div>
          </div>

          {backend === "opencode" ? (
            <div class={rowCls}>
              <div>
                <div style={{ fontSize: "14px", fontWeight: 500 }}>Modelo do OpenCode</div>
                <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "4px" }}>
                  Lista detectada do seu OpenCode local.
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <select
                  class={fieldCls}
                  value={opencodeFullModel}
                  onChange={(e) => setOpencodeFullModel((e.target as HTMLSelectElement).value)}
                >
                  {opencodeModels.map((m) => (
                    <option key={m} value={m} style={{ background: "#111113" }}>
                      {m}
                      {m.includes("-free") ? " (grátis)" : ""}
                    </option>
                  ))}
                </select>
                <input
                  class={fieldCls}
                  value={opencodeFullModel}
                  placeholder="provider/model"
                  onInput={(e) => setOpencodeFullModel((e.target as HTMLInputElement).value)}
                />
              </div>
            </div>
          ) : (
            <>
              <div class={rowCls}>
                <div>
                  <div style={{ fontSize: "14px", fontWeight: 500 }}>Provider & Modelo (Pi AI)</div>
                  <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "4px" }}>
                    Escolha OpenAI, Anthropic, Google, OpenRouter, DeepSeek, Groq ou
                    openai-compatible (Ollama/LM Studio).
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <select
                    class={fieldCls}
                    value={provider}
                    onChange={(e) => handlePiProviderChange((e.target as HTMLSelectElement).value)}
                  >
                    {piProviders.map((p) => (
                      <option key={p} value={p} style={{ background: "#111113" }}>
                        {p}
                      </option>
                    ))}
                  </select>
                  {piModels.length > 0 && (
                    <select
                      class={fieldCls}
                      value={piModels.includes(model) ? model : ""}
                      onChange={(e) => {
                        const v = (e.target as HTMLSelectElement).value;
                        if (v) setModel(v);
                      }}
                    >
                      <option value="" style={{ background: "#111113" }}>
                        Selecionar modelo do catálogo...
                      </option>
                      {piModels.map((m) => (
                        <option key={m} value={m} style={{ background: "#111113" }}>
                          {m}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    class={fieldCls}
                    value={model}
                    placeholder="ID do modelo (ex: gpt-4.1-mini, claude-sonnet-4-5...)"
                    onInput={(e) => setModel((e.target as HTMLInputElement).value)}
                  />
                </div>
              </div>

              <div class={rowCls}>
                <div>
                  <div style={{ fontSize: "14px", fontWeight: 500 }}>API Key</div>
                  <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "4px" }}>
                    Salva localmente no SQLite. Opcional para servidores locais (Ollama/LM Studio).
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <input
                    type="password"
                    class={fieldCls}
                    value={apiKeyInput}
                    placeholder={
                      hasApiKey
                        ? `Chave salva (${apiKeyMasked}) — deixe em branco para manter`
                        : "sk-..."
                    }
                    onInput={(e) => setApiKeyInput((e.target as HTMLInputElement).value)}
                  />
                  {hasApiKey && (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          fontSize: "12px",
                          color: "var(--muted)",
                        }}
                      >
                        <Icon icon={KeyRound} size={12} />
                        Salva: {apiKeyMasked}
                      </span>
                      <button
                        type="button"
                        class={pillBtn}
                        style={{ height: "26px", fontSize: "11.5px", color: "var(--err-text)" }}
                        onClick={() => void clearSavedKey()}
                      >
                        <Icon icon={Trash2} size={12} />
                        Remover chave
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div class={rowCls}>
                <div>
                  <div style={{ fontSize: "14px", fontWeight: 500 }}>Base URL (opcional)</div>
                  <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "4px" }}>
                    Para Ollama (http://127.0.0.1:11434/v1), LM Studio ou proxy compatível.
                  </div>
                </div>
                <input
                  class={fieldCls}
                  value={baseUrl}
                  placeholder={
                    provider === "openai-compatible"
                      ? "http://127.0.0.1:11434/v1"
                      : "Deixe em branco para usar o endpoint oficial"
                  }
                  onInput={(e) => setBaseUrl((e.target as HTMLInputElement).value)}
                />
              </div>
            </>
          )}

          {/* Reasoning effort */}
          <div class={rowCls}>
            <div>
              <div style={{ fontSize: "14px", fontWeight: 500 }}>Reasoning / Thinking</div>
              <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "4px" }}>
                Controla quanto o modelo raciocina antes de traduzir. Desligado ou Mínimo economiza
                muito token.
              </div>
            </div>
            <div class={chipGroup}>
              {REASONING_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  class={cx(pillBtn, reasoning === opt.id ? pillBtnActive : pillBtnSecondary)}
                  style={{ height: "32px", fontSize: "12.5px" }}
                  onClick={() => setReasoning(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Temperature */}
          <div class={rowCls}>
            <div>
              <div style={{ fontSize: "14px", fontWeight: 500 }}>Temperatura (opcional)</div>
              <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "4px" }}>
                Entre 0.0 (mais fiel) e 2.0. Em branco usa o padrão do modelo.
              </div>
            </div>
            <input
              type="number"
              step="0.1"
              min="0"
              max="2"
              class={cx(fieldCls, numCls)}
              style={{ maxWidth: "160px" }}
              value={temperatureStr}
              placeholder="Padrão"
              onInput={(e) => setTemperatureStr((e.target as HTMLInputElement).value)}
            />
          </div>

          {/* Concurrency */}
          <div class={rowCls}>
            <div>
              <div style={{ fontSize: "14px", fontWeight: 500 }}>Traduções simultâneas</div>
              <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "4px" }}>
                Concorrência ao vivo do worker BullMQ.
              </div>
            </div>
            <div class={chipGroup}>
              {CONCURRENCY_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  class={cx(pillBtn, numCls, concurrency === n ? pillBtnActive : pillBtnSecondary)}
                  style={{ minWidth: "40px", padding: "0 10px" }}
                  onClick={() => setConcurrency(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* Batch size */}
          <div class={rowCls}>
            <div>
              <div style={{ fontSize: "14px", fontWeight: 500 }}>Falas por lote</div>
              <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "4px" }}>
                Quantas falas enviar por chamada ao modelo (160–250 funciona bem).
              </div>
            </div>
            <div class={chipGroup}>
              {BATCH_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  class={cx(pillBtn, numCls, batchSize === n ? pillBtnActive : pillBtnSecondary)}
                  style={{ minWidth: "44px", padding: "0 10px" }}
                  onClick={() => setBatchSize(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* Target language */}
          <div class={rowCls}>
            <div>
              <div style={{ fontSize: "14px", fontWeight: 500 }}>Idioma das legendas</div>
              <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "4px" }}>
                Idioma final servido ao Stremio.
              </div>
            </div>
            <select
              class={fieldCls}
              value={targetLang}
              onChange={(e) => setTargetLang((e.target as HTMLSelectElement).value)}
            >
              <option value="pt-BR" style={{ background: "#111113" }}>Português (Brasil)</option>
              <option value="pt-PT" style={{ background: "#111113" }}>Português (Portugal)</option>
              <option value="es" style={{ background: "#111113" }}>Espanhol</option>
              <option value="en" style={{ background: "#111113" }}>Inglês</option>
              <option value="fr" style={{ background: "#111113" }}>Francês</option>
            </select>
          </div>

          {/* Behavior */}
          <div class={rowCls}>
            <div>
              <div style={{ fontSize: "14px", fontWeight: 500 }}>Comportamento</div>
              <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "4px" }}>
                Adaptação e disparo automático.
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <label class={toggleLabel}>
                <input
                  type="checkbox"
                  style={{ width: "16px", height: "16px", accentColor: "#e4e4e7" }}
                  checked={stripHonorifics}
                  onChange={(e) => setStripHonorifics((e.target as HTMLInputElement).checked)}
                />
                Remover honoríficos japoneses (-san, -chan, -kun, -senpai)
              </label>
              <label class={toggleLabel}>
                <input
                  type="checkbox"
                  style={{ width: "16px", height: "16px", accentColor: "#e4e4e7" }}
                  checked={autoOnPlay}
                  onChange={(e) => setAutoOnPlay((e.target as HTMLInputElement).checked)}
                />
                Traduzir automaticamente ao dar play no Stremio
              </label>
              <label class={toggleLabel}>
                <input
                  type="checkbox"
                  style={{ width: "16px", height: "16px", accentColor: "#e4e4e7" }}
                  checked={prefetchSeason}
                  onChange={(e) => setPrefetchSeason((e.target as HTMLInputElement).checked)}
                />
                Quando automático estiver ligado, pré-traduzir o resto da temporada
              </label>
            </div>
          </div>

          {/* Stremio local URL */}
          <div class={rowCls}>
            <div>
              <div style={{ fontSize: "14px", fontWeight: 500 }}>Servidor local do Stremio</div>
              <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "4px" }}>
                Fallback via Torrentio quando o OpenSubtitles não tem a legenda.
              </div>
            </div>
            <input
              class={fieldCls}
              value={stremioUrl}
              placeholder="http://127.0.0.1:11470"
              onInput={(e) => setStremioUrl((e.target as HTMLInputElement).value)}
            />
          </div>

          {/* Save */}
          <div class={rowCls} style={{ alignItems: "center" }}>
            <div />
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <button
                type="button"
                class={cx(pillBtn, pillBtnActive)}
                style={{ height: "36px", padding: "0 20px", fontWeight: 600 }}
                onClick={() => void handleSave()}
              >
                <Icon icon={Check} size={14} strokeWidth={2.4} />
                Salvar alterações
              </button>
              {savedHint && <span style={{ fontSize: "12px", color: "var(--subtle)" }}>{savedHint}</span>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
