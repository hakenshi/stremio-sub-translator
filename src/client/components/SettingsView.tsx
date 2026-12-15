import { useEffect, useMemo, useState, type FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import { Check, KeyRound, Trash2 } from "lucide";
import { fmtTs } from "../format";
import {
  btnBase,
  btnPrimary,
  fieldCls,
  numCls,
  segItem,
  segItemActive,
  segTrack,
} from "../styles";
import type { BackendKind, PublicConfig, ReasoningLevel } from "../types";
import { Combobox, type ComboboxOption } from "./Combobox";
import { Icon } from "./Icon";

const scrollArea = css`
  flex: 1;
  overflow-y: auto;
  padding: 28px 40px 72px;
  @media (max-width: 768px) {
    padding: 20px 18px 56px;
  }
`;

const container = css`
  max-width: 780px;
  margin: 0 auto;
  width: 100%;
`;

const sectionBlock = css`
  margin-top: 32px;
  padding-top: 24px;
  border-top: 1px solid var(--border);
`;

const sectionTitle = css`
  margin: 0 0 18px;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--ink);
`;

const rowCls = css`
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr);
  gap: 20px;
  padding: 16px 0;
  border-bottom: 1px solid rgba(38, 35, 32, 0.55);
  align-items: start;
  &:last-child {
    border-bottom: 0;
  }
  @media (max-width: 660px) {
    grid-template-columns: 1fr;
    gap: 10px;
  }
`;

const labelTitle = css`
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink);
`;

const labelDesc = css`
  font-size: 12.5px;
  color: var(--subtle);
  margin-top: 3px;
  line-height: 1.45;
`;

const switchRow = css`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 8px 0;
  cursor: pointer;
`;

const switchTrack = css`
  position: relative;
  width: 38px;
  height: 22px;
  border-radius: 999px;
  background: var(--elevated);
  border: 1px solid var(--border-hi);
  flex-shrink: 0;
  transition: background 140ms ease, border-color 140ms ease;
`;

const switchTrackOn = css`
  background: var(--ink);
  border-color: var(--ink);
`;

const switchThumb = css`
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: var(--muted);
  transition: transform 140ms ease, background 140ms ease;
`;

const switchThumbOn = css`
  transform: translateX(16px);
  background: var(--bg);
`;

const saveBar = css`
  margin-top: 32px;
  padding-top: 20px;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  gap: 14px;
`;

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
}

const ToggleSwitch: FC<ToggleSwitchProps> = ({ checked, onChange, label, hint }) => (
  <label class={switchRow} onClick={() => onChange(!checked)}>
    <div>
      <div style={{ fontSize: "13.5px", color: "var(--ink-soft)" }}>{label}</div>
      {hint && <div style={{ fontSize: "12px", color: "var(--subtle)", marginTop: "2px" }}>{hint}</div>}
    </div>
    <span
      role="switch"
      aria-checked={checked}
      tabIndex={0}
      class={cx(switchTrack, checked && switchTrackOn)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onChange(!checked);
        }
      }}
    >
      <span class={cx(switchThumb, checked && switchThumbOn)} />
    </span>
  </label>
);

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
        setTemperatureStr(
          cfg.temperature !== null && cfg.temperature !== undefined ? String(cfg.temperature) : ""
        );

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
        onToast("Não foi possível carregar as configurações");
      }
    })();
    const opencodeOptions = useMemo<ComboboxOption[]>(() => {
    return opencodeModels.map((full) => {
      const slash = full.indexOf("/");
      const group = slash > 0 ? full.slice(0, slash) : undefined;
      const label = slash > 0 ? full.slice(slash + 1) : full;
      return {
        value: full,
        label,
        group,
        badge: full.includes("-free") ? "grátis" : undefined,
      };
    });
  }, [opencodeModels]);

  const piProviderOptions = useMemo<ComboboxOption[]>(
    () => piProviders.map((p) => ({ value: p, label: p })),
    [piProviders]
  );

  const piModelOptions = useMemo<ComboboxOption[]>(
    () => piModels.map((m) => ({ value: m, label: m })),
    [piModels]
  );

  const langOptions: ComboboxOption[] = [
    { value: "pt-BR", label: "Português (Brasil)" },
    { value: "pt-PT", label: "Português (Portugal)" },
    { value: "es", label: "Espanhol" },
    { value: "en", label: "Inglês" },
    { value: "fr", label: "Francês" },
  ];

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
        onToast("Alterações salvas");
        setSavedHint(`Salvo às ${fmtTs(new Date())}`);
        onSaved();
      } else {
        onToast("Não foi possível salvar as alterações");
      }
    } catch {
      onToast("Não foi possível salvar as alterações");
    }
  };

  const opencodeOptions = useMemo<ComboboxOption[]>(() => {
    return opencodeModels.map((full) => {
      const slash = full.indexOf("/");
      const group = slash > 0 ? full.slice(0, slash) : undefined;
      const label = slash > 0 ? full.slice(slash + 1) : full;
      return {
        value: full,
        label,
        group,
        badge: full.includes("-free") ? "grátis" : undefined,
      };
    });
  }, [opencodeModels]);

  const piProviderOptions = useMemo<ComboboxOption[]>(
    () => piProviders.map((p) => ({ value: p, label: p })),
    [piProviders]
  );

  const piModelOptions = useMemo<ComboboxOption[]>(
    () => piModels.map((m) => ({ value: m, label: m })),
    [piModels]
  );

  const langOptions: ComboboxOption[] = [
    { value: "pt-BR", label: "Português (Brasil)" },
    { value: "pt-PT", label: "Português (Portugal)" },
    { value: "es", label: "Espanhol" },
    { value: "en", label: "Inglês" },
    { value: "fr", label: "Francês" },
  ];

  return (
    <div class={scrollArea}>
      <div class={container}>
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: "22px",
              fontWeight: 600,
              letterSpacing: "-0.025em",
              lineHeight: 1.2,
            }}
          >
            Configurações
          </h1>
          <p style={{ margin: "6px 0 0", fontSize: "13.5px", color: "var(--muted)" }}>
            As alterações entram em vigor na hora, sem precisar reiniciar.
          </p>
        </div>

        {/* Section 1: Engine & Model */}
        <section class={sectionBlock}>
          <h2 class={sectionTitle}>Motor e modelo</h2>

          <div class={rowCls}>
            <div>
              <div class={labelTitle}>Provedor de tradução</div>
              <div class={labelDesc}>
                OpenCode usa os modelos já autenticados no seu terminal. Pi AI permite conectar sua
                própria chave ou modelos locais.
              </div>
            </div>
            <div>
              <div class={segTrack}>
                <button
                  type="button"
                  class={cx(segItem, backend === "opencode" && segItemActive)}
                  onClick={() => handleBackendSwitch("opencode")}
                >
                  OpenCode
                </button>
                <button
                  type="button"
                  class={cx(segItem, backend === "pi-ai" && segItemActive)}
                  onClick={() => handleBackendSwitch("pi-ai")}
                >
                  Pi AI
                </button>
              </div>
            </div>
          </div>

          {backend === "opencode" ? (
            <div class={rowCls}>
              <div>
                <div class={labelTitle}>Modelo</div>
                <div class={labelDesc}>
                  Escolha da lista do OpenCode local ou digite qualquer provider/model.
                </div>
              </div>
              <Combobox
                value={opencodeFullModel}
                options={opencodeOptions}
                onChange={setOpencodeFullModel}
                placeholder="Escolher modelo..."
                searchPlaceholder="Buscar ou digitar provider/model..."
                allowCustom
              />
            </div>
          ) : (
            <>
              <div class={rowCls}>
                <div>
                  <div class={labelTitle}>Serviço e modelo</div>
                  <div class={labelDesc}>
                    OpenAI, Anthropic, Google, OpenRouter, DeepSeek, Groq ou openai-compatible para
                    Ollama e LM Studio.
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <Combobox
                    value={provider}
                    options={piProviderOptions}
                    onChange={handlePiProviderChange}
                    placeholder="Escolher serviço..."
                    searchPlaceholder="Buscar provedor (openai, anthropic, google...)"
                  />
                  <Combobox
                    value={model}
                    options={piModelOptions}
                    onChange={setModel}
                    placeholder="Escolher ou digitar modelo..."
                    searchPlaceholder="Filtrar catálogo ou digitar ID custom..."
                    emptyText="Digite o ID do modelo para usar"
                    allowCustom
                  />
                </div>
              </div>

              <div class={rowCls}>
                <div>
                  <div class={labelTitle}>Chave de API</div>
                  <div class={labelDesc}>
                    Armazenada apenas nesta máquina. Opcional para servidores locais.
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <input
                    type="password"
                    class={fieldCls}
                    value={apiKeyInput}
                    placeholder={
                      hasApiKey
                        ? `Chave ativa (${apiKeyMasked}) — deixe vazio para manter`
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
                        class={btnBase}
                        style={{ height: "26px", fontSize: "12px", padding: "0 8px", color: "var(--err-text)" }}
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
                  <div class={labelTitle}>Endereço base (opcional)</div>
                  <div class={labelDesc}>
                    Para Ollama (http://127.0.0.1:11434/v1), LM Studio ou proxy compatível.
                  </div>
                </div>
                <input
                  class={fieldCls}
                  value={baseUrl}
                  placeholder={
                    provider === "openai-compatible"
                      ? "http://127.0.0.1:11434/v1"
                      : "Deixe em branco para usar o servidor padrão"
                  }
                  onInput={(e) => setBaseUrl((e.target as HTMLInputElement).value)}
                />
              </div>
            </>
          )}

          <div class={rowCls}>
            <div>
              <div class={labelTitle}>Nível de raciocínio</div>
              <div class={labelDesc}>
                Desligado ou Mínimo traduz mais rápido e consome bem menos tokens.
              </div>
            </div>
            <div>
              <div class={segTrack} style={{ flexWrap: "wrap" }}>
                {REASONING_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    class={cx(segItem, reasoning === opt.id && segItemActive)}
                    onClick={() => setReasoning(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div class={rowCls}>
            <div>
              <div class={labelTitle}>Temperatura</div>
              <div class={labelDesc}>
                Entre 0.0 (mais fiel) e 2.0. Deixe em branco para usar o padrão do modelo.
              </div>
            </div>
            <input
              type="number"
              step="0.1"
              min="0"
              max="2"
              class={cx(fieldCls, numCls)}
              style={{ maxWidth: "150px" }}
              value={temperatureStr}
              placeholder="Padrão"
              onInput={(e) => setTemperatureStr((e.target as HTMLInputElement).value)}
            />
          </div>
        </section>

        {/* Section 2: Performance & Language */}
        <section class={sectionBlock}>
          <h2 class={sectionTitle}>Desempenho e idioma</h2>

          <div class={rowCls}>
            <div>
              <div class={labelTitle}>Episódios simultâneos</div>
              <div class={labelDesc}>Quantos episódios traduzir ao mesmo tempo na fila.</div>
            </div>
            <div>
              <div class={segTrack} style={{ flexWrap: "wrap" }}>
                {CONCURRENCY_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    class={cx(segItem, numCls, concurrency === n && segItemActive)}
                    style={{ minWidth: "36px" }}
                    onClick={() => setConcurrency(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div class={rowCls}>
            <div>
              <div class={labelTitle}>Falas por lote</div>
              <div class={labelDesc}>Quantidade de falas por requisição (160 a 250 é o ideal).</div>
            </div>
            <div>
              <div class={segTrack} style={{ flexWrap: "wrap" }}>
                {BATCH_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    class={cx(segItem, numCls, batchSize === n && segItemActive)}
                    style={{ minWidth: "42px" }}
                    onClick={() => setBatchSize(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div class={rowCls}>
            <div>
              <div class={labelTitle}>Idioma final</div>
              <div class={labelDesc}>Idioma em que as legendas são geradas e exibidas no Stremio.</div>
            </div>
            <Combobox
              value={targetLang}
              options={langOptions}
              onChange={setTargetLang}
              searchable={false}
              maxWidth="280px"
            />
          </div>
        </section>

        {/* Section 3: Stremio Integration */}
        <section class={sectionBlock}>
          <h2 class={sectionTitle}>Stremio e adaptação</h2>

          <div class={rowCls}>
            <div>
              <div class={labelTitle}>Preferências de tradução</div>
              <div class={labelDesc}>Controle de adaptação e disparo automático ao assistir.</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <ToggleSwitch
                checked={stripHonorifics}
                onChange={setStripHonorifics}
                label="Adaptar honoríficos japoneses"
                hint="Converte -san, -chan, -kun e -senpai para português natural"
              />
              <ToggleSwitch
                checked={autoOnPlay}
                onChange={setAutoOnPlay}
                label="Traduzir ao dar play no Stremio"
                hint="Inicia a tradução automaticamente se o episódio ainda não estiver pronto"
              />
              <ToggleSwitch
                checked={prefetchSeason}
                onChange={setPrefetchSeason}
                label="Pré-traduzir o resto da temporada"
                hint="Quando o modo automático estiver ativo, enfileira os próximos episódios"
              />
            </div>
          </div>

          <div class={rowCls}>
            <div>
              <div class={labelTitle}>Servidor local do Stremio</div>
              <div class={labelDesc}>
                Usado para extrair legendas embutidas quando o OpenSubtitles não tem o arquivo.
              </div>
            </div>
            <input
              class={fieldCls}
              value={stremioUrl}
              placeholder="http://127.0.0.1:11470"
              onInput={(e) => setStremioUrl((e.target as HTMLInputElement).value)}
            />
          </div>
        </section>

        <div class={saveBar}>
          <button
            type="button"
            class={cx(btnBase, btnPrimary)}
            style={{ height: "38px", padding: "0 20px" }}
            onClick={() => void handleSave()}
          >
            <Icon icon={Check} size={14} strokeWidth={2.5} />
            Salvar alterações
          </button>
          {savedHint && <span class={numCls} style={{ fontSize: "12.5px", color: "var(--subtle)" }}>{savedHint}</span>}
        </div>
      </div>
    </div>
  );
};
