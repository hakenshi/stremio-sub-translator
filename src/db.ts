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
  srt_content: string;
  created_at: string;
  updated_at: string;
}

export interface JobRecord {
  video_id: string;
  target_lang: string;
  status: "queued" | "running" | "done" | "error";
  error: string | null;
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
        status TEXT NOT NULL,
        error TEXT,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (video_id, target_lang)
      );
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

  listSubtitles(limit = 100): Array<Omit<SubtitleRecord, "srt_content">> {
    return this.db
      .query<Omit<SubtitleRecord, "srt_content">, [number]>(
        `SELECT video_id, target_lang, media_type, imdb_id, season, episode,
                show_title, source_lang, source_kind, sync_offset, cue_count,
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
          show_title, source_lang, source_kind, sync_offset, cue_count, srt_content, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(video_id, target_lang) DO UPDATE SET
          show_title = excluded.show_title,
          source_lang = excluded.source_lang,
          source_kind = excluded.source_kind,
          sync_offset = excluded.sync_offset,
          cue_count = excluded.cue_count,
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
    error: string | null = null
  ) {
    this.db
      .query(
        `INSERT INTO jobs (video_id, target_lang, status, error, updated_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(video_id, target_lang) DO UPDATE SET
           status = excluded.status,
           error = excluded.error,
           updated_at = datetime('now')`
      )
      .run(videoId, targetLang, status, error);
  }

  listJobs(limit = 50): JobRecord[] {
    return this.db
      .query<JobRecord, [number]>(
        "SELECT * FROM jobs ORDER BY updated_at DESC LIMIT ?"
      )
      .all(limit);
  }

  close() {
    this.db.close();
  }
}
