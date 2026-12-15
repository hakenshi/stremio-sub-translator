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

export function loadConfig(): AppConfig {
  const host = process.env.HOST || "0.0.0.0";
  const port = Number(process.env.PORT || "11479");
  const publicBaseUrl = (process.env.PUBLIC_BASE_URL || `http://127.0.0.1:${port}`).replace(/\/+$/, "");
  const targetLang = process.env.TARGET_LANG || "pt-BR";
  const stremioLangCode =
    process.env.STREMIO_LANG_CODE ||
    LANG_TO_STREMIO_CODE[targetLang.toLowerCase()] ||
    "pob";

  const fullModel = process.env.OPENCODE_MODEL || "opencode/deepseek-v4.1-flash-free";
  let opencodeProvider = process.env.OPENCODE_PROVIDER || "opencode";
  let opencodeModel = fullModel;
  if (fullModel.includes("/")) {
    const [prov, ...rest] = fullModel.split("/");
    opencodeProvider = prov;
    opencodeModel = rest.join("/");
  }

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
    maxCuesPerCall: Number(process.env.MAX_CUES_PER_CALL || "500"),
    seasonConcurrency: Number(process.env.SEASON_CONCURRENCY || "2"),
    prefetchSeason: (process.env.PREFETCH_SEASON ?? "true").toLowerCase() !== "false",
    stripHonorifics: (process.env.STRIP_HONORIFICS ?? "true").toLowerCase() !== "false",
  };
}
