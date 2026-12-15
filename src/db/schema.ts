import { sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";

export const subtitles = sqliteTable(
  "subtitles",
  {
    video_id: text("video_id").notNull(),
    target_lang: text("target_lang").notNull(),
    media_type: text("media_type").notNull(),
    imdb_id: text("imdb_id").notNull(),
    season: integer("season"),
    episode: integer("episode"),
    show_title: text("show_title").notNull().default(""),
    source_lang: text("source_lang").notNull(),
    source_kind: text("source_kind").notNull(),
    sync_offset: real("sync_offset").notNull().default(0),
    cue_count: integer("cue_count").notNull().default(0),
    duration_ms: integer("duration_ms"),
    input_tokens: integer("input_tokens").notNull().default(0),
    output_tokens: integer("output_tokens").notNull().default(0),
    reasoning_tokens: integer("reasoning_tokens").notNull().default(0),
    srt_content: text("srt_content").notNull(),
    created_at: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updated_at: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [
    primaryKey({ columns: [t.video_id, t.target_lang] }),
    index("idx_subtitles_show").on(t.imdb_id, t.season, t.episode),
  ]
);

export const glossaries = sqliteTable(
  "glossaries",
  {
    imdb_id: text("imdb_id").notNull(),
    target_lang: text("target_lang").notNull(),
    glossary_text: text("glossary_text").notNull(),
    updated_at: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [primaryKey({ columns: [t.imdb_id, t.target_lang] })]
);

export const jobs = sqliteTable(
  "jobs",
  {
    video_id: text("video_id").notNull(),
    target_lang: text("target_lang").notNull(),
    show_title: text("show_title").notNull().default(""),
    status: text("status").notNull().$type<"queued" | "running" | "done" | "error" | "cancelled">(),
    started_at: integer("started_at"),
    finished_at: integer("finished_at"),
    duration_ms: integer("duration_ms"),
    input_tokens: integer("input_tokens").notNull().default(0),
    output_tokens: integer("output_tokens").notNull().default(0),
    reasoning_tokens: integer("reasoning_tokens").notNull().default(0),
    error: text("error"),
    logs: text("logs").notNull().default("[]"),
    requests: text("requests").notNull().default("[]"),
    updated_at: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [primaryKey({ columns: [t.video_id, t.target_lang] })]
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updated_at: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

// Drizzle-Zod derived schemas
export const subtitleSelectSchema = createSelectSchema(subtitles);
export const subtitleInsertSchema = createInsertSchema(subtitles);
export const jobSelectSchema = createSelectSchema(jobs);
export const settingInsertSchema = createInsertSchema(settings);

export const REASONING_LEVELS = ["off", "minimal", "low", "medium", "high"] as const;
export type ReasoningLevel = (typeof REASONING_LEVELS)[number];

export const BACKEND_KINDS = ["opencode", "pi-ai"] as const;
export type BackendKind = (typeof BACKEND_KINDS)[number];

export const settingsPatchSchema = z.object({
  backend: z.enum(BACKEND_KINDS).optional(),
  provider: z.string().trim().min(1).optional(),
  model: z.string().trim().min(1).optional(),
  opencodeModel: z.string().trim().min(1).optional(),
  apiKey: z.string().optional(),
  clearApiKey: z.boolean().optional(),
  baseUrl: z.string().trim().optional(),
  reasoning: z.enum(REASONING_LEVELS).optional(),
  temperature: z.number().min(0).max(2).nullable().optional(),
  targetLang: z.string().trim().min(2).max(16).optional(),
  seasonConcurrency: z.number().int().min(1).max(24).optional(),
  maxCuesPerCall: z.number().int().min(40).max(600).optional(),
  autoTranslateOnPlay: z.boolean().optional(),
  prefetchSeason: z.boolean().optional(),
  stripHonorifics: z.boolean().optional(),
  stremioServerUrl: z.string().trim().min(1).optional(),
});

export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

export const translateShowSchema = z.object({
  query: z.string().trim().optional(),
  imdbId: z.string().trim().optional(),
  mediaType: z.enum(["series", "movie", "anime"]).optional(),
  season: z.union([z.literal("all"), z.number().int().min(1)]).optional(),
});

export type SubtitleRecord = typeof subtitles.$inferSelect;
export type JobRecord = typeof jobs.$inferSelect;

export interface JobLogEntry {
  at: number;
  msg: string;
}

export interface RequestMetric {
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
  finish: string;
  at: number;
}
