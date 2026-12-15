import { useEffect, useState, type FC } from "hono/jsx/dom";
import { Check } from "lucide";
import { fmtTs } from "../format";
import type { PublicConfig } from "../types";
import { Icon } from "./Icon";

interface SettingsViewProps {
  initialConcurrency: number;
  initialBatchSize: number;
  onSaved: () => void;
  onToast: (message: string) => void;
}

const CONCURRENCY_OPTIONS = [1, 2, 4, 6, 8, 12, 16, 24];
const BATCH_OPTIONS = [80, 120, 160, 200, 250, 300, 400];

export const SettingsView: FC<SettingsViewProps> = ({
  initialConcurrency,
  initialBatchSize,
  onSaved,
  onToast,
}) => {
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
      } catch {
        onToast("Erro ao carregar configurações");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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

  const fieldCls =
    "w-full h-9 px-3 rounded-xl border border-white/[0.1] focus:border-[#7B5BF5] bg-[#0B0A14] text-[13.5px] text-white outline-none";

  return (
    <div class="flex-1 overflow-y-auto px-5 md:px-10 pt-2 pb-14">
      <div class="max-w-[760px] mx-auto w-full">
        <div class="mb-6">
          <h2 class="text-[22px] font-semibold tracking-tight text-white">Configurações</h2>
          <p class="text-[13px] text-[#9895B3] mt-0.5">
            Salvas no SQLite e aplicadas na hora sem reiniciar.
          </p>
        </div>

        <div class="border border-white/[0.08] rounded-2xl bg-white/[0.03] divide-y divide-white/[0.06] overflow-hidden">
          <div class="grid grid-cols-1 sm:grid-cols-[240px_minmax(0,1fr)] gap-4 p-5 items-start">
            <div>
              <div class="text-sm font-medium text-white">Modelo do OpenCode</div>
              <div class="text-xs text-[#9895B3] mt-1">
                Modelos sem thinking (ex: gpt-6-luna-fast ou gemini-2.5-flash) gastam menos tokens e
                são mais rápidos.
              </div>
            </div>
            <div class="flex flex-col gap-2">
              <select
                class={fieldCls}
                value={model}
                onChange={(e) => setModel((e.target as HTMLSelectElement).value)}
              >
                {models.map((m) => (
                  <option key={m} value={m} class="bg-[#121121]">
                    {m}
                    {m.includes("-free") ? " (grátis)" : ""}
                  </option>
                ))}
              </select>
              <input
                class={fieldCls}
                value={model}
                placeholder="provider/model"
                onInput={(e) => setModel((e.target as HTMLInputElement).value)}
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-[240px_minmax(0,1fr)] gap-4 p-5 items-start">
            <div>
              <div class="text-sm font-medium text-white">Traduções simultâneas</div>
              <div class="text-xs text-[#9895B3] mt-1">
                Quantos episódios traduzir em paralelo na fila.
              </div>
            </div>
            <div class="flex flex-wrap gap-1.5">
              {CONCURRENCY_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  class={`min-w-10 h-8.5 px-2.5 rounded-full border font-mono text-[13px] font-medium cursor-pointer transition-colors ${
                    concurrency === n
                      ? "bg-[#7B5BF5] border-[#7B5BF5] text-white"
                      : "bg-[#0B0A14] border-white/[0.1] text-[#9895B3] hover:text-white"
                  }`}
                  onClick={() => setConcurrency(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-[240px_minmax(0,1fr)] gap-4 p-5 items-start">
            <div>
              <div class="text-sm font-medium text-white">Falas por lote</div>
              <div class="text-xs text-[#9895B3] mt-1">
                Quantas falas enviar por request ao modelo (160–250 funciona bem).
              </div>
            </div>
            <div class="flex flex-wrap gap-1.5">
              {BATCH_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  class={`min-w-10 h-8.5 px-2.5 rounded-full border font-mono text-[13px] font-medium cursor-pointer transition-colors ${
                    batchSize === n
                      ? "bg-[#7B5BF5] border-[#7B5BF5] text-white"
                      : "bg-[#0B0A14] border-white/[0.1] text-[#9895B3] hover:text-white"
                  }`}
                  onClick={() => setBatchSize(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-[240px_minmax(0,1fr)] gap-4 p-5 items-start">
            <div>
              <div class="text-sm font-medium text-white">Idioma das legendas</div>
              <div class="text-xs text-[#9895B3] mt-1">Idioma final gerado para o Stremio.</div>
            </div>
            <select
              class={fieldCls}
              value={targetLang}
              onChange={(e) => setTargetLang((e.target as HTMLSelectElement).value)}
            >
              <option value="pt-BR" class="bg-[#121121]">Português (Brasil)</option>
              <option value="pt-PT" class="bg-[#121121]">Português (Portugal)</option>
              <option value="es" class="bg-[#121121]">Espanhol</option>
              <option value="en" class="bg-[#121121]">Inglês</option>
              <option value="fr" class="bg-[#121121]">Francês</option>
            </select>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-[240px_minmax(0,1fr)] gap-4 p-5 items-start">
            <div>
              <div class="text-sm font-medium text-white">Comportamento</div>
              <div class="text-xs text-[#9895B3] mt-1">Regras de adaptação e disparo automático.</div>
            </div>
            <div class="flex flex-col gap-2.5">
              <label class="flex items-center gap-2.5 text-[13.5px] text-white cursor-pointer">
                <input
                  type="checkbox"
                  class="w-4 h-4 accent-[#7B5BF5] cursor-pointer"
                  checked={stripHonorifics}
                  onChange={(e) => setStripHonorifics((e.target as HTMLInputElement).checked)}
                />
                Remover honoríficos japoneses (-san, -chan, -kun, -senpai)
              </label>
              <label class="flex items-center gap-2.5 text-[13.5px] text-white cursor-pointer">
                <input
                  type="checkbox"
                  class="w-4 h-4 accent-[#7B5BF5] cursor-pointer"
                  checked={autoOnPlay}
                  onChange={(e) => setAutoOnPlay((e.target as HTMLInputElement).checked)}
                />
                Traduzir automaticamente ao dar play no Stremio
              </label>
              <label class="flex items-center gap-2.5 text-[13.5px] text-white cursor-pointer">
                <input
                  type="checkbox"
                  class="w-4 h-4 accent-[#7B5BF5] cursor-pointer"
                  checked={prefetchSeason}
                  onChange={(e) => setPrefetchSeason((e.target as HTMLInputElement).checked)}
                />
                Quando automático estiver ligado, pré-traduzir o resto da temporada
              </label>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-[240px_minmax(0,1fr)] gap-4 p-5 items-start">
            <div>
              <div class="text-sm font-medium text-white">Servidor local do Stremio</div>
              <div class="text-xs text-[#9895B3] mt-1">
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

          <div class="grid grid-cols-1 sm:grid-cols-[240px_minmax(0,1fr)] gap-4 p-5 items-center">
            <div />
            <div class="flex items-center gap-3">
              <button
                type="button"
                class="inline-flex items-center gap-1.5 h-9 px-5 rounded-full bg-[#7B5BF5] hover:bg-[#8E72F7] text-white text-[13px] font-semibold cursor-pointer transition-colors"
                onClick={() => void handleSave()}
              >
                <Icon icon={Check} size={14} strokeWidth={2.4} />
                Salvar alterações
              </button>
              {savedHint && <span class="text-xs text-[#9895B3]">{savedHint}</span>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
