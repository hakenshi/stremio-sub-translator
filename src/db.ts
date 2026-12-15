import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export interface SubtitleRecord {
  video_id: string;
  target_lang: string;
  media_type: string;
  imdb_id: string;
  season: number | null;
  episode: number | null;
  show_title: string;
  source_lang: string;
  source_kind: string;
  sync_offset: number;
  cue_count: number;
  duration_ms: number | null;
  input_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  srt_content: string;
  created_at: string;
  updated_at: string;
}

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

export interface JobRecord {
  video_id: string;
  target_lang: string;
  show_title: string;
  status: "queued" | "running" | "done" | "error" | "cancelled";
  started_at: number | null;
  finished_at: number | null;
  duration_ms: number | null;
  input_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  error: string | null;
  logs: string;
  requests: string;
  updated_at: string;
}

export class SubtitleDB {
  private db: Database;

  constructor(dbPath: string) {
    mkdirSync(dirname(dbPath), { recursive: true });
    this.db = new Database(dbPath, { create: true });
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA synchronous = NORMAL;");
    this.initSchema();
  }

  private initSchema() {
    this.db.exec(`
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
    `);

    // Safe additive migrations for existing DB files
    const migrations = [
      "ALTER TABLE subtitles ADD COLUMN duration_ms INTEGER",
      "ALTER TABLE subtitles ADD COLUMN input_tokens INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE subtitles ADD COLUMN output_tokens INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE subtitles ADD COLUMN reasoning_tokens INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE jobs ADD COLUMN show_title TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE jobs ADD COLUMN started_at INTEGER",
      "ALTER TABLE jobs ADD COLUMN finished_at INTEGER",
      "ALTER TABLE jobs ADD COLUMN duration_ms INTEGER",
      "ALTER TABLE jobs ADD COLUMN input_tokens INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE jobs ADD COLUMN output_tokens INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE jobs ADD COLUMN reasoning_tokens INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE jobs ADD COLUMN logs TEXT NOT NULL DEFAULT '[]'",
      "ALTER TABLE jobs ADD COLUMN requests TEXT NOT NULL DEFAULT '[]'",
    ];
    for (const sql of migrations) {
      try {
        this.db.exec(sql);
      } catch {
        // column already exists
      }
    }

    // Mark any stale in-flight jobs from a previous crash/restart
    this.db.exec(`
      UPDATE jobs
      SET status = 'error',
          error = 'Interrompido ao reiniciar o servidor',
          updated_at = datetime('now')
      WHERE status IN ('running', 'queued')
    `);
  }

  getSubtitle(videoId: string, targetLang: string): SubtitleRecord | null {
    return (
      this.db
        .query<SubtitleRecord, [string, string]>(
          "SELECT * FROM subtitles WHERE video_id = ? AND target_lang = ?"
        )
        .get(videoId, targetLang) ?? null
    );
  }

  listSubtitles(limit = 200): Array<Omit<SubtitleRecord, "srt_content">> {
    return this.db
      .query<Omit<SubtitleRecord, "srt_content">, [number]>(
        `SELECT video_id, target_lang, media_type, imdb_id, season, episode,
                show_title, source_lang, source_kind, sync_offset, cue_count, duration_ms,
                input_tokens, output_tokens, reasoning_tokens,
                created_at, updated_at
         FROM subtitles ORDER BY updated_at DESC LIMIT ?`
      )
      .all(limit);
  }

  saveSubtitle(rec: Omit<SubtitleRecord, "created_at" | "updated_at">) {
    this.db
      .query(
        `INSERT INTO subtitles (
          video_id, target_lang, media_type, imdb_id, season, episode,
          show_title, source_lang, source_kind, sync_offset, cue_count, duration_ms,
          input_tokens, output_tokens, reasoning_tokens, srt_content, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(video_id, target_lang) DO UPDATE SET
          show_title = excluded.show_title,
          source_lang = excluded.source_lang,
          source_kind = excluded.source_kind,
          sync_offset = excluded.sync_offset,
          cue_count = excluded.cue_count,
          duration_ms = excluded.duration_ms,
          input_tokens = excluded.input_tokens,
          output_tokens = excluded.output_tokens,
          reasoning_tokens = excluded.reasoning_tokens,
          srt_content = excluded.srt_content,
          updated_at = datetime('now')`
      )
      .run(
        rec.video_id,
        rec.target_lang,
        rec.media_type,
        rec.imdb_id,
        rec.season,
        rec.episode,
        rec.show_title,
        rec.source_lang,
        rec.source_kind,
        rec.sync_offset,
        rec.cue_count,
        rec.duration_ms ?? null,
        rec.input_tokens ?? 0,
        rec.output_tokens ?? 0,
        rec.reasoning_tokens ?? 0,
        rec.srt_content
      );
  }

  deleteSubtitle(videoId: string, targetLang: string) {
    this.db
      .query("DELETE FROM subtitles WHERE video_id = ? AND target_lang = ?")
      .run(videoId, targetLang);
  }

  getGlossary(imdbId: string, targetLang: string): string | null {
    const row = this.db
      .query<{ glossary_text: string }, [string, string]>(
        "SELECT glossary_text FROM glossaries WHERE imdb_id = ? AND target_lang = ?"
      )
      .get(imdbId, targetLang);
    return row?.glossary_text ?? null;
  }

  saveGlossary(imdbId: string, targetLang: string, glossaryText: string) {
    this.db
      .query(
        `INSERT INTO glossaries (imdb_id, target_lang, glossary_text, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(imdb_id, target_lang) DO UPDATE SET
           glossary_text = excluded.glossary_text,
           updated_at = datetime('now')`
      )
      .run(imdbId, targetLang, glossaryText);
  }

  setJobStatus(
    videoId: string,
    targetLang: string,
    status: JobRecord["status"],
    opts: {
      showTitle?: string;
      startedAt?: number | null;
      finishedAt?: number | null;
      durationMs?: number | null;
      error?: string | null;
      resetLogs?: boolean;
      inputTokens?: number;
      outputTokens?: number;
      reasoningTokens?: number;
    } = {}
  ) {
    this.db
      .query(
        `INSERT INTO jobs (
          video_id, target_lang, show_title, status, started_at, finished_at, duration_ms,
          input_tokens, output_tokens, reasoning_tokens, error, logs, requests, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '[]', datetime('now'))
        ON CONFLICT(video_id, target_lang) DO UPDATE SET
          show_title = CASE WHEN excluded.show_title != '' THEN excluded.show_title ELSE jobs.show_title END,
          status = excluded.status,
          started_at = COALESCE(excluded.started_at, jobs.started_at),
          finished_at = excluded.finished_at,
          duration_ms = excluded.duration_ms,
          input_tokens = CASE WHEN ? = 1 THEN 0 WHEN ? >= 0 THEN ? ELSE jobs.input_tokens END,
          output_tokens = CASE WHEN ? = 1 THEN 0 WHEN ? >= 0 THEN ? ELSE jobs.output_tokens END,
          reasoning_tokens = CASE WHEN ? = 1 THEN 0 WHEN ? >= 0 THEN ? ELSE jobs.reasoning_tokens END,
          error = excluded.error,
          logs = CASE WHEN ? = 1 THEN '[]' ELSE jobs.logs END,
          requests = CASE WHEN ? = 1 THEN '[]' ELSE jobs.requests END,
          updated_at = datetime('now')`
      )
      .run(
        videoId,
        targetLang,
        opts.showTitle ?? "",
        status,
        opts.startedAt ?? null,
        opts.finishedAt ?? null,
        opts.durationMs ?? null,
        opts.inputTokens ?? 0,
        opts.outputTokens ?? 0,
        opts.reasoningTokens ?? 0,
        opts.error ?? null,
        opts.resetLogs ? 1 : 0,
        opts.inputTokens ?? -1,
        opts.inputTokens ?? 0,
        opts.resetLogs ? 1 : 0,
        opts.outputTokens ?? -1,
        opts.outputTokens ?? 0,
        opts.resetLogs ? 1 : 0,
        opts.reasoningTokens ?? -1,
        opts.reasoningTokens ?? 0,
        opts.resetLogs ? 1 : 0,
        opts.resetLogs ? 1 : 0
      );
  }

  appendJobRequest(videoId: string, targetLang: string, metric: RequestMetric) {
    const row = this.db
      .query<{ requests: string }, [string, string]>(
        "SELECT requests FROM jobs WHERE video_id = ? AND target_lang = ?"
      )
      .get(videoId, targetLang);
    let arr: RequestMetric[] = [];
    if (row?.requests) {
      try {
        arr = JSON.parse(row.requests);
      } catch {
        arr = [];
      }
    }
    arr.push(metric);
    this.db
      .query(
        "UPDATE jobs SET requests = ?, updated_at = datetime('now') WHERE video_id = ? AND target_lang = ?"
      )
      .run(JSON.stringify(arr), videoId, targetLang);
  }

  addJobTokens(
    videoId: string,
    targetLang: string,
    delta: { input: number; output: number; reasoning: number }
  ) {
    this.db
      .query(
        `UPDATE jobs
         SET input_tokens = input_tokens + ?,
             output_tokens = output_tokens + ?,
             reasoning_tokens = reasoning_tokens + ?,
             updated_at = datetime('now')
         WHERE video_id = ? AND target_lang = ?`
      )
      .run(delta.input, delta.output, delta.reasoning, videoId, targetLang);
  }

  appendJobLog(videoId: string, targetLang: string, msg: string) {
    const row = this.db
      .query<{ logs: string }, [string, string]>(
        "SELECT logs FROM jobs WHERE video_id = ? AND target_lang = ?"
      )
      .get(videoId, targetLang);
    let arr: JobLogEntry[] = [];
    if (row?.logs) {
      try {
        arr = JSON.parse(row.logs);
      } catch {
        arr = [];
      }
    }
    arr.push({ at: Date.now(), msg });
    if (arr.length > 60) arr = arr.slice(-60);
    this.db
      .query(
        "UPDATE jobs SET logs = ?, updated_at = datetime('now') WHERE video_id = ? AND target_lang = ?"
      )
      .run(JSON.stringify(arr), videoId, targetLang);
  }

  listJobs(limit = 80): JobRecord[] {
    return this.db
      .query<JobRecord, [number]>(
        `SELECT * FROM jobs
         ORDER BY
           CASE status
             WHEN 'running' THEN 0
             WHEN 'queued' THEN 1
             WHEN 'error' THEN 2
             WHEN 'cancelled' THEN 3
             ELSE 4
           END,
           updated_at DESC
         LIMIT ?`
      )
      .all(limit);
  }

  clearInactiveJobs(targetLang: string) {
    this.db
      .query(
        "DELETE FROM jobs WHERE target_lang = ? AND status NOT IN ('running', 'queued')"
      )
      .run(targetLang);
  }

  getAllSettings(): Record<string, string> {
    const rows = this.db
      .query<{ key: string; value: string }, []>("SELECT key, value FROM settings")
      .all();
    const out: Record<string, string> = {};
    for (const r of rows) out[r.key] = r.value;
    return out;
  }

  setSetting(key: string, value: string) {
    this.db
      .query(
        `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
      )
      .run(key, value);
  }

  close() {
    this.db.close();
  }
}
