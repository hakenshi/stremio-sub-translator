export type TabId = "queue" | "library" | "settings";
export type QueueFilter = "active" | "error" | "done" | "all";

export interface PublicConfig {
  targetLang: string;
  stremioLangCode: string;
  model: string;
  opencodeModel: string;
  seasonConcurrency: number;
  maxCuesPerCall: number;
  autoTranslateOnPlay: boolean;
  prefetchSeason: boolean;
  stripHonorifics: boolean;
  stremioServerUrl: string;
  publicBaseUrl: string;
}

export interface LogEntry {
  at: number;
  msg: string;
}

export interface RequestLog {
  label: string;
  model: string;
  cuesSent: number;
  cuesGot: number;
  input: number;
  cacheRead: number;
  output: number;
  reasoning: number;
  reasoningText?: string;
  durationMs: number;
  finish?: string;
  at: number;
}

export interface JobRecord {
  video_id: string;
  media_type: string;
  show_title: string | null;
  status: "queued" | "running" | "done" | "error" | "cancelled";
  started_at: number | null;
  finished_at: number | null;
  duration_ms: number | null;
  error: string | null;
  logs: string | null;
  requests: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  reasoning_tokens: number | null;
}

export interface SubtitleRecord {
  video_id: string;
  imdb_id: string;
  media_type: string;
  show_title: string | null;
  season: number | null;
  episode: number | null;
  source_lang: string;
  source_kind: string;
  cue_count: number;
  duration_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  reasoning_tokens: number | null;
}

export interface StatusResponse {
  serverNow: number;
  config: PublicConfig;
  jobs: JobRecord[];
  subtitles: SubtitleRecord[];
}

export interface ResolvedShow {
  id: string;
  type: "series" | "movie" | string;
  name: string;
  originalLang: string;
  totalEpisodes: number;
  seasons: Array<{ season: number; episodeCount: number }>;
  detectedSeason?: number;
}

export interface SearchMatch {
  id: string;
  type: string;
  name: string;
  year?: string;
}
