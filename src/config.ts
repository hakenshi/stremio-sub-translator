export interface AppConfig {
  host: string;
  port: number;
  publicBaseUrl: string;
  targetLang: string;
  stremioLangCode: string;
  opencodeProvider: string;
  opencodeModel: string;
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
  "pt": "pob",
  "pt-pt": "por",
  "es": "spa",
  "es-419": "spa",
  "en": "eng",
  "fr": "fre",
  "de": "ger",
  "it": "ita",
  "ja": "jpn",
  "ko": "kor",
  "ru": "rus",
};

export function langToStremioCode(targetLang: string): string {
  return LANG_TO_STREMIO_CODE[targetLang.toLowerCase()] || "pob";
}

export function splitModelString(fullModel: string, fallbackProvider = "opencode"): {
  provider: string;
  model: string;
} {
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
  const targetLang = process.env.TARGET_LANG || "pt-BR";
  const stremioLangCode = process.env.STREMIO_LANG_CODE || langToStremioCode(targetLang);

  const fullModel = process.env.OPENCODE_MODEL || "opencode/deepseek-v4.1-flash-free";
  const { provider: opencodeProvider, model: opencodeModel } = splitModelString(
    fullModel,
    process.env.OPENCODE_PROVIDER || "opencode"
  );

  return {
    host,
    port,
    publicBaseUrl,
    targetLang,
    stremioLangCode,
    opencodeProvider,
    opencodeModel,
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
