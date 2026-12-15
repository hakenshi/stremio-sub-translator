import { Database } from "bun:sqlite";
import { and, desc, eq, notInArray, sql } from "drizzle-orm";
import { drizzle, type BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import * as schema from "./schema";
import {
  glossaries,
  jobs,
  settings,
  subtitles,
  type JobLogEntry,
  type JobRecord,
  type RequestMetric,
  type SubtitleRecord,
} from "./schema";

export * from "./schema";

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS subtitles (
    video_id TEXT NOT NULL,
    target_lang TEXT NOT NULL,
    media_type TEXT NOT NULL,
    imdb_id TEXT NOT NULL,
    season INTEGER,
    episode INTEGER,
    show_title TEXT NOT NULL DEFAULT '',
    source_lang TEXT NOT NULL,
    source_kind TEXT NOT NULL,
    sync_offset REAL NOT NULL DEFAULT 0,
    cue_count INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    reasoning_tokens INTEGER NOT NULL DEFAULT 0,
    srt_content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (video_id, target_lang)
  );
  CREATE INDEX IF NOT EXISTS idx_subtitles_show ON subtitles (imdb_id, season, episode);

  CREATE TABLE IF NOT EXISTS glossaries (
    imdb_id TEXT NOT NULL,
    target_lang TEXT NOT NULL,
    glossary_text TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (imdb_id, target_lang)
  );

  CREATE TABLE IF NOT EXISTS jobs (
    video_id TEXT NOT NULL,
    target_lang TEXT NOT NULL,
    show_title TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    started_at INTEGER,
    finished_at INTEGER,
    duration_ms INTEGER,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    reasoning_tokens INTEGER NOT NULL DEFAULT 0,
    error TEXT,
    logs TEXT NOT NULL DEFAULT '[]',
    requests TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (video_id, target_lang)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`;

function ensureParentDir(filePath: string) {
  const idx = filePath.lastIndexOf("/");
  if (idx <= 0) return;
  const dir = filePath.slice(0, idx);
  Bun.spawnSync(["mkdir", "-p", dir]);
}

export class SubtitleDB {
  private sqlite: Database;
  public readonly orm: BunSQLiteDatabase<typeof schema>;

  constructor(dbPath: string) {
    ensureParentDir(dbPath);
    this.sqlite = new Database(dbPath, { create: true });
    this.sqlite.exec("PRAGMA journal_mode = WAL;");
    this.sqlite.exec("PRAGMA synchronous = NORMAL;");
    this.sqlite.exec(SCHEMA_SQL);
    this.ensureLegacyColumns();
    this.orm = drizzle(this.sqlite, { schema });
  }

  private ensureLegacyColumns() {
    const alters = [
      "ALTER TABLE subtitles ADD COLUMN duration_ms INTEGER;",
      "ALTER TABLE subtitles ADD COLUMN input_tokens INTEGER NOT NULL DEFAULT 0;",
      "ALTER TABLE subtitles ADD COLUMN output_tokens INTEGER NOT NULL DEFAULT 0;",
      "ALTER TABLE subtitles ADD COLUMN reasoning_tokens INTEGER NOT NULL DEFAULT 0;",
      "ALTER TABLE jobs ADD COLUMN show_title TEXT NOT NULL DEFAULT '';",
      "ALTER TABLE jobs ADD COLUMN started_at INTEGER;",
      "ALTER TABLE jobs ADD COLUMN finished_at INTEGER;",
      "ALTER TABLE jobs ADD COLUMN duration_ms INTEGER;",
      "ALTER TABLE jobs ADD COLUMN input_tokens INTEGER NOT NULL DEFAULT 0;",
      "ALTER TABLE jobs ADD COLUMN output_tokens INTEGER NOT NULL DEFAULT 0;",
      "ALTER TABLE jobs ADD COLUMN reasoning_tokens INTEGER NOT NULL DEFAULT 0;",
      "ALTER TABLE jobs ADD COLUMN logs TEXT NOT NULL DEFAULT '[]';",
      "ALTER TABLE jobs ADD COLUMN requests TEXT NOT NULL DEFAULT '[]';",
    ];
    for (const stmt of alters) {
      try {
        this.sqlite.exec(stmt);
      } catch {
        // column already exists
      }
    }
  }

  getSubtitle(videoId: string, targetLang: string): SubtitleRecord | null {
    return (
      this.orm
        .select()
        .from(subtitles)
        .where(and(eq(subtitles.video_id, videoId), eq(subtitles.target_lang, targetLang)))
        .get() ?? null
    );
  }

  upsertSubtitle(rec: Omit<SubtitleRecord, "created_at" | "updated_at">): void {
    this.orm
      .insert(subtitles)
      .values(rec)
      .onConflictDoUpdate({
        target: [subtitles.video_id, subtitles.target_lang],
        set: {
          media_type: rec.media_type,
          imdb_id: rec.imdb_id,
          season: rec.season,
          episode: rec.episode,
          show_title: rec.show_title,
          source_lang: rec.source_lang,
          source_kind: rec.source_kind,
          sync_offset: rec.sync_offset,
          cue_count: rec.cue_count,
          duration_ms: rec.duration_ms,
          input_tokens: rec.input_tokens,
          output_tokens: rec.output_tokens,
          reasoning_tokens: rec.reasoning_tokens,
          srt_content: rec.srt_content,
          updated_at: sql`datetime('now')`,
        },
      })
      .run();
  }

  listSubtitles(limit = 300): Array<Omit<SubtitleRecord, "srt_content">> {
    return this.orm
      .select({
        video_id: subtitles.video_id,
        target_lang: subtitles.target_lang,
        media_type: subtitles.media_type,
        imdb_id: subtitles.imdb_id,
        season: subtitles.season,
        episode: subtitles.episode,
        show_title: subtitles.show_title,
        source_lang: subtitles.source_lang,
        source_kind: subtitles.source_kind,
        sync_offset: subtitles.sync_offset,
        cue_count: subtitles.cue_count,
        duration_ms: subtitles.duration_ms,
        input_tokens: subtitles.input_tokens,
        output_tokens: subtitles.output_tokens,
        reasoning_tokens: subtitles.reasoning_tokens,
        created_at: subtitles.created_at,
        updated_at: subtitles.updated_at,
      })
      .from(subtitles)
      .orderBy(desc(subtitles.updated_at))
      .limit(limit)
      .all();
  }

  deleteSubtitle(videoId: string, targetLang: string): void {
    this.orm
      .delete(subtitles)
      .where(and(eq(subtitles.video_id, videoId), eq(subtitles.target_lang, targetLang)))
      .run();
  }

  getGlossary(imdbId: string, targetLang: string): string | null {
    const row = this.orm
      .select({ glossary_text: glossaries.glossary_text })
      .from(glossaries)
      .where(and(eq(glossaries.imdb_id, imdbId), eq(glossaries.target_lang, targetLang)))
      .get();
    return row?.glossary_text ?? null;
  }

  upsertGlossary(imdbId: string, targetLang: string, glossaryText: string): void {
    this.orm
      .insert(glossaries)
      .values({ imdb_id: imdbId, target_lang: targetLang, glossary_text: glossaryText })
      .onConflictDoUpdate({
        target: [glossaries.imdb_id, glossaries.target_lang],
        set: {
          glossary_text: glossaryText,
          updated_at: sql`datetime('now')`,
        },
      })
      .run();
  }

  setJobStatus(
    videoId: string,
    targetLang: string,
    status: JobRecord["status"],
    opts?: {
      showTitle?: string;
      startedAt?: number | null;
      finishedAt?: number | null;
      durationMs?: number | null;
      inputTokens?: number | null;
      outputTokens?: number | null;
      reasoningTokens?: number | null;
      error?: string | null;
      resetLogs?: boolean;
    }
  ): void {
    const existing = this.orm
      .select()
      .from(jobs)
      .where(and(eq(jobs.video_id, videoId), eq(jobs.target_lang, targetLang)))
      .get();

    const showTitle = opts?.showTitle ?? existing?.show_title ?? "";
    const startedAt = opts?.startedAt !== undefined ? opts.startedAt : existing?.started_at ?? null;
    const finishedAt =
      opts?.finishedAt !== undefined ? opts.finishedAt : existing?.finished_at ?? null;
    const durationMs =
      opts?.durationMs !== undefined ? opts.durationMs : existing?.duration_ms ?? null;
    const inputTokens =
      opts?.inputTokens !== undefined && opts.inputTokens !== null
        ? opts.inputTokens
        : opts?.resetLogs
          ? 0
          : existing?.input_tokens ?? 0;
    const outputTokens =
      opts?.outputTokens !== undefined && opts.outputTokens !== null
        ? opts.outputTokens
        : opts?.resetLogs
          ? 0
          : existing?.output_tokens ?? 0;
    const reasoningTokens =
      opts?.reasoningTokens !== undefined && opts.reasoningTokens !== null
        ? opts.reasoningTokens
        : opts?.resetLogs
          ? 0
          : existing?.reasoning_tokens ?? 0;
    const error = opts?.error !== undefined ? opts.error : existing?.error ?? null;
    const logs = opts?.resetLogs ? "[]" : existing?.logs ?? "[]";
    const requests = opts?.resetLogs ? "[]" : existing?.requests ?? "[]";

    this.orm
      .insert(jobs)
      .values({
        video_id: videoId,
        target_lang: targetLang,
        show_title: showTitle,
        status,
        started_at: startedAt,
        finished_at: finishedAt,
        duration_ms: durationMs,
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        reasoning_tokens: reasoningTokens,
        error,
        logs,
        requests,
      })
      .onConflictDoUpdate({
        target: [jobs.video_id, jobs.target_lang],
        set: {
          show_title: showTitle,
          status,
          started_at: startedAt,
          finished_at: finishedAt,
          duration_ms: durationMs,
          input_tokens: inputTokens,
          output_tokens: outputTokens,
          reasoning_tokens: reasoningTokens,
          error,
          logs,
          requests,
          updated_at: sql`datetime('now')`,
        },
      })
      .run();
  }

  appendJobLog(videoId: string, targetLang: string, msg: string): void {
    const row = this.orm
      .select({ logs: jobs.logs })
      .from(jobs)
      .where(and(eq(jobs.video_id, videoId), eq(jobs.target_lang, targetLang)))
      .get();
    if (!row) return;
    let arr: JobLogEntry[] = [];
    try {
      arr = JSON.parse(row.logs || "[]");
    } catch {
      arr = [];
    }
    arr.push({ at: Date.now(), msg });
    if (arr.length > 80) arr = arr.slice(-80);
    this.orm
      .update(jobs)
      .set({ logs: JSON.stringify(arr), updated_at: sql`datetime('now')` })
      .where(and(eq(jobs.video_id, videoId), eq(jobs.target_lang, targetLang)))
      .run();
  }

  appendJobRequest(videoId: string, targetLang: string, metric: RequestMetric): void {
    const row = this.orm
      .select({
        requests: jobs.requests,
        input_tokens: jobs.input_tokens,
        output_tokens: jobs.output_tokens,
        reasoning_tokens: jobs.reasoning_tokens,
      })
      .from(jobs)
      .where(and(eq(jobs.video_id, videoId), eq(jobs.target_lang, targetLang)))
      .get();
    if (!row) return;
    let arr: RequestMetric[] = [];
    try {
      arr = JSON.parse(row.requests || "[]");
    } catch {
      arr = [];
    }
    arr.push(metric);
    if (arr.length > 60) arr = arr.slice(-60);
    this.orm
      .update(jobs)
      .set({
        requests: JSON.stringify(arr),
        input_tokens: (row.input_tokens || 0) + (metric.input || 0),
        output_tokens: (row.output_tokens || 0) + (metric.output || 0),
        reasoning_tokens: (row.reasoning_tokens || 0) + (metric.reasoning || 0),
        updated_at: sql`datetime('now')`,
      })
      .where(and(eq(jobs.video_id, videoId), eq(jobs.target_lang, targetLang)))
      .run();
  }

  listJobs(limit = 150): JobRecord[] {
    return this.orm
      .select()
      .from(jobs)
      .orderBy(desc(jobs.updated_at))
      .limit(limit)
      .all();
  }

  clearInactiveJobs(targetLang: string): void {
    this.orm
      .delete(jobs)
      .where(
        and(
          eq(jobs.target_lang, targetLang),
          notInArray(jobs.status, ["running", "queued"])
        )
      )
      .run();
  }

  getAllSettings(): Record<string, string> {
    const rows = this.orm.select({ key: settings.key, value: settings.value }).from(settings).all();
    const out: Record<string, string> = {};
    for (const r of rows) out[r.key] = r.value;
    return out;
  }

  setSetting(key: string, value: string): void {
    this.orm
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value, updated_at: sql`datetime('now')` },
      })
      .run();
  }

  deleteSetting(key: string): void {
    this.orm.delete(settings).where(eq(settings.key, key)).run();
  }

  close(): void {
    this.sqlite.close();
  }
}
