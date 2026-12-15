import type { BackendKind, ReasoningLevel, SettingsPatch } from "./db/schema";

export interface AppConfig {
  host: string;
  port: number;
  publicBaseUrl: string;
  redisUrl: string;
  targetLang: string;
  stremioLangCode: string;
  backend: BackendKind;
  provider: string;
  model: string;
  apiKey: string;
  baseUrl: string;
  reasoning: ReasoningLevel;
  temperature: number | null;
  opencodeServerUrl: string | null;
  opencodePort: number;
  stremioServerUrl: string;
  dbPath: string;
  maxCuesPerCall: number;
  seasonConcurrency: number;
  autoTranslateOnPlay: boolean;
  prefetchSeason: boolean;
  stripHonorifics: boolean;
}

const LANG_TO_STREMIO_CODE: Record<string, string> = {
  "pt-br": "pob",
  pt: "pob",
  "pt-pt": "por",
  es: "spa",
  "es-419": "spa",
  en: "eng",
  fr: "fre",
  de: "ger",
  it: "ita",
  ja: "jpn",
  ko: "kor",
  ru: "rus",
};

export function langToStremioCode(targetLang: string): string {
  return LANG_TO_STREMIO_CODE[targetLang.toLowerCase()] || "pob";
}

export function splitModelString(
  fullModel: string,
  fallbackProvider = "opencode"
): { provider: string; model: string } {
  if (fullModel.includes("/")) {
    const [prov, ...rest] = fullModel.split("/");
    return { provider: prov, model: rest.join("/") };
  }
  return { provider: fallbackProvider, model: fullModel };
}

export function loadConfig(): AppConfig {
  const host = process.env.HOST || "0.0.0.0";
  const port = Number(process.env.PORT || "3333");
  const publicBaseUrl = (process.env.PUBLIC_BASE_URL || `http://localhost:${port}`).replace(/\/+$/, "");
  const redisUrl = process.env.REDIS_URL || "redis://127.0.0.1:6379";
  const targetLang = process.env.TARGET_LANG || "pt-BR";
  const stremioLangCode = process.env.STREMIO_LANG_CODE || langToStremioCode(targetLang);

  const backendRaw = (process.env.TRANSLATION_BACKEND || "opencode").toLowerCase();
  const backend: BackendKind = backendRaw === "pi-ai" ? "pi-ai" : "opencode";

  const fullModel = process.env.OPENCODE_MODEL || "opencode/deepseek-v4.1-flash-free";
  const { provider, model } = splitModelString(
    fullModel,
    process.env.OPENCODE_PROVIDER || "opencode"
  );

  const reasoningRaw = (process.env.REASONING_LEVEL || "off").toLowerCase();
  const reasoning: ReasoningLevel = (["off", "minimal", "low", "medium", "high"] as const).includes(
    reasoningRaw as ReasoningLevel
  )
    ? (reasoningRaw as ReasoningLevel)
    : "off";

  return {
    host,
    port,
    publicBaseUrl,
    redisUrl,
    targetLang,
    stremioLangCode,
    backend,
    provider,
    model,
    apiKey: "",
    baseUrl: "",
    reasoning,
    temperature: null,
    opencodeServerUrl: process.env.OPENCODE_SERVER_URL || null,
    opencodePort: Number(process.env.OPENCODE_PORT || "4097"),
    stremioServerUrl: (process.env.STREMIO_SERVER_URL || "http://127.0.0.1:11470").replace(/\/+$/, ""),
    dbPath: process.env.DB_PATH || "./data/subtitles.db",
    maxCuesPerCall: Number(process.env.MAX_CUES_PER_CALL || "160"),
    seasonConcurrency: Number(process.env.SEASON_CONCURRENCY || "4"),
    autoTranslateOnPlay: (process.env.AUTO_TRANSLATE_ON_PLAY ?? "false").toLowerCase() === "true",
    prefetchSeason: (process.env.PREFETCH_SEASON ?? "false").toLowerCase() === "true",
    stripHonorifics: (process.env.STRIP_HONORIFICS ?? "true").toLowerCase() !== "false",
  };
}

export function applySettingsPatch(
  config: AppConfig,
  patch: SettingsPatch,
  store?: { set: (k: string, v: string) => void; del: (k: string) => void }
): { concurrencyChanged: boolean } {
  let concurrencyChanged = false;
  const save = (k: string, v: string) => store?.set(k, v);

  if (patch.backend) {
    config.backend = patch.backend;
    save("backend", patch.backend);
  }

  // Support both explicit provider+model and legacy "provider/model" opencodeModel field
  if (patch.provider) {
    config.provider = patch.provider;
    save("provider", patch.provider);
  }
  if (patch.model) {
    if (patch.model.includes("/") && !patch.provider) {
      const sp = splitModelString(patch.model, config.provider);
      config.provider = sp.provider;
      config.model = sp.model;
      save("provider", sp.provider);
      save("model", sp.model);
      save("opencodeModel", `${sp.provider}/${sp.model}`);
    } else {
      config.model = patch.model;
      save("model", patch.model);
      save("opencodeModel", `${config.provider}/${patch.model}`);
    }
  } else if (patch.opencodeModel) {
    const sp = splitModelString(patch.opencodeModel, config.provider);
    config.provider = sp.provider;
    config.model = sp.model;
    save("provider", sp.provider);
    save("model", sp.model);
    save("opencodeModel", `${sp.provider}/${sp.model}`);
  }

  if (patch.clearApiKey) {
    config.apiKey = "";
    store?.del("apiKey");
  } else if (typeof patch.apiKey === "string" && patch.apiKey.trim()) {
    config.apiKey = patch.apiKey.trim();
    save("apiKey", config.apiKey);
  }

  if (patch.baseUrl !== undefined) {
    config.baseUrl = patch.baseUrl.replace(/\/+$/, "");
    save("baseUrl", config.baseUrl);
  }

  if (patch.reasoning) {
    config.reasoning = patch.reasoning;
    save("reasoning", patch.reasoning);
  }

  if (patch.temperature !== undefined) {
    config.temperature = patch.temperature;
    if (patch.temperature === null) store?.del("temperature");
    else save("temperature", String(patch.temperature));
  }

  if (patch.targetLang) {
    config.targetLang = patch.targetLang;
    config.stremioLangCode = langToStremioCode(patch.targetLang);
    save("targetLang", config.targetLang);
    save("stremioLangCode", config.stremioLangCode);
  }

  if (patch.seasonConcurrency !== undefined) {
    concurrencyChanged = config.seasonConcurrency !== patch.seasonConcurrency;
    config.seasonConcurrency = patch.seasonConcurrency;
    save("seasonConcurrency", String(patch.seasonConcurrency));
  }

  if (patch.maxCuesPerCall !== undefined) {
    config.maxCuesPerCall = patch.maxCuesPerCall;
    save("maxCuesPerCall", String(patch.maxCuesPerCall));
  }

  if (typeof patch.autoTranslateOnPlay === "boolean") {
    config.autoTranslateOnPlay = patch.autoTranslateOnPlay;
    save("autoTranslateOnPlay", String(patch.autoTranslateOnPlay));
  }

  if (typeof patch.prefetchSeason === "boolean") {
    config.prefetchSeason = patch.prefetchSeason;
    save("prefetchSeason", String(patch.prefetchSeason));
  }

  if (typeof patch.stripHonorifics === "boolean") {
    config.stripHonorifics = patch.stripHonorifics;
    save("stripHonorifics", String(patch.stripHonorifics));
  }

  if (patch.stremioServerUrl) {
    config.stremioServerUrl = patch.stremioServerUrl.replace(/\/+$/, "");
    save("stremioServerUrl", config.stremioServerUrl);
  }

  return { concurrencyChanged };
}

export function hydrateConfig(config: AppConfig, saved: Record<string, string>): void {
  const fullLegacy = saved.opencodeModel;
  applySettingsPatch(config, {
    backend: saved.backend === "pi-ai" ? "pi-ai" : saved.backend === "opencode" ? "opencode" : undefined,
    provider: saved.provider,
    model: saved.model,
    opencodeModel: !saved.provider && !saved.model ? fullLegacy : undefined,
    apiKey: saved.apiKey,
    baseUrl: saved.baseUrl,
    reasoning: saved.reasoning as ReasoningLevel | undefined,
    temperature: saved.temperature !== undefined ? Number(saved.temperature) : undefined,
    targetLang: saved.targetLang,
    seasonConcurrency: saved.seasonConcurrency ? Number(saved.seasonConcurrency) : undefined,
    maxCuesPerCall: saved.maxCuesPerCall ? Number(saved.maxCuesPerCall) : undefined,
    autoTranslateOnPlay:
      saved.autoTranslateOnPlay !== undefined ? saved.autoTranslateOnPlay === "true" : undefined,
    prefetchSeason:
      saved.prefetchSeason !== undefined ? saved.prefetchSeason === "true" : undefined,
    stripHonorifics:
      saved.stripHonorifics !== undefined ? saved.stripHonorifics === "true" : undefined,
    stremioServerUrl: saved.stremioServerUrl,
  });
}

function maskKey(key: string): string {
  if (!key) return "";
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

export function publicConfig(config: AppConfig) {
  const fullModel = `${config.provider}/${config.model}`;
  return {
    backend: config.backend,
    provider: config.provider,
    model: config.model,
    fullModel,
    opencodeModel: fullModel,
    hasApiKey: Boolean(config.apiKey),
    apiKeyMasked: maskKey(config.apiKey),
    baseUrl: config.baseUrl,
    reasoning: config.reasoning,
    temperature: config.temperature,
    targetLang: config.targetLang,
    stremioLangCode: config.stremioLangCode,
    seasonConcurrency: config.seasonConcurrency,
    maxCuesPerCall: config.maxCuesPerCall,
    autoTranslateOnPlay: config.autoTranslateOnPlay,
    prefetchSeason: config.prefetchSeason,
    stripHonorifics: config.stripHonorifics,
    stremioServerUrl: config.stremioServerUrl,
    publicBaseUrl: config.publicBaseUrl,
  };
}
