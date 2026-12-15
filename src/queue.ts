import type { AppConfig } from "./config";
import type { SubtitleDB, SubtitleRecord } from "./db";
import { formatSrt, parseVideoId } from "./parser";
import { getShowMeta, resolveBestSource } from "./sources";
import type { OpenCodeTranslator } from "./translator";

interface QueueItem {
  mediaType: string;
  videoId: string;
  filenameHint?: string;
  skipLocalSyncCheck?: boolean;
}

export class TranslationManager {
  private inFlight = new Map<string, Promise<SubtitleRecord>>();
  private bgQueue: QueueItem[] = [];
  private bgQueuedKeys = new Set<string>();
  private bgActive = 0;

  constructor(
    private config: AppConfig,
    private db: SubtitleDB,
    private translator: OpenCodeTranslator
  ) {}

  private key(videoId: string): string {
    return `${videoId}|${this.config.targetLang}`;
  }

  getCached(videoId: string): SubtitleRecord | null {
    return this.db.getSubtitle(videoId, this.config.targetLang);
  }

  isInFlight(videoId: string): boolean {
    return this.inFlight.has(this.key(videoId));
  }

  async ensureEpisode(opts: {
    mediaType: string;
    videoId: string;
    filenameHint?: string;
    skipLocalSyncCheck?: boolean;
    triggerSeasonPrefetch?: boolean;
  }): Promise<SubtitleRecord> {
    const existing = this.getCached(opts.videoId);
    if (existing) {
      if (opts.triggerSeasonPrefetch && this.config.prefetchSeason) {
        void this.enqueueSeason(opts.mediaType, opts.videoId);
      }
      return existing;
    }

    const k = this.key(opts.videoId);
    const active = this.inFlight.get(k);
    if (active) return active;

    const promise = this.runEpisodeTranslation(opts).finally(() => {
      this.inFlight.delete(k);
    });
    this.inFlight.set(k, promise);
    return promise;
  }

  private async runEpisodeTranslation(opts: {
    mediaType: string;
    videoId: string;
    filenameHint?: string;
    skipLocalSyncCheck?: boolean;
    triggerSeasonPrefetch?: boolean;
  }): Promise<SubtitleRecord> {
    const t0 = Date.now();
    const { imdbId, season, episode } = parseVideoId(opts.videoId);
    this.db.setJobStatus(opts.videoId, this.config.targetLang, "running", null);
    console.log(`[queue] Starting translation for ${opts.videoId} -> ${this.config.targetLang}`);

    try {
      const source = await resolveBestSource({
        mediaType: opts.mediaType,
        videoId: opts.videoId,
        filenameHint: opts.filenameHint,
        stremioServerUrl: this.config.stremioServerUrl,
        skipLocalSyncCheck: opts.skipLocalSyncCheck,
      });

      const existingGlossary = this.db.getGlossary(imdbId, this.config.targetLang);
      const translated = await this.translator.translateEpisode({
        showTitle: source.showTitle,
        videoId: opts.videoId,
        sourceLang: source.sourceLang,
        cues: source.cues,
        glossary: existingGlossary,
      });

      if (translated.glossary && !existingGlossary) {
        this.db.saveGlossary(imdbId, this.config.targetLang, translated.glossary);
      }

      const srtContent = formatSrt(source.cues, translated.translations);
      this.db.saveSubtitle({
        video_id: opts.videoId,
        target_lang: this.config.targetLang,
        media_type: opts.mediaType,
        imdb_id: imdbId,
        season,
        episode,
        show_title: source.showTitle,
        source_lang: source.sourceLang,
        source_kind: source.sourceKind,
        sync_offset: source.syncOffset,
        cue_count: source.cues.length,
        srt_content: srtContent,
      });
      this.db.setJobStatus(opts.videoId, this.config.targetLang, "done", null);

      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(
        `[queue] Done ${opts.videoId} (${source.showTitle}) [${source.sourceLang}/${source.sourceKind}, ${source.cues.length} cues, offset=${source.syncOffset}s] in ${elapsed}s`
      );

      if (opts.triggerSeasonPrefetch && this.config.prefetchSeason) {
        void this.enqueueSeason(opts.mediaType, opts.videoId);
      }

      const saved = this.db.getSubtitle(opts.videoId, this.config.targetLang);
      if (!saved) throw new Error("Saved subtitle record not found.");
      return saved;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.db.setJobStatus(opts.videoId, this.config.targetLang, "error", msg);
      console.error(`[queue] Error translating ${opts.videoId}: ${msg}`);
      throw err;
    }
  }

  async enqueueSeason(mediaType: string, anchorVideoId: string): Promise<string[]> {
    const { imdbId, season, episode } = parseVideoId(anchorVideoId);
    if (mediaType === "movie" || season === null) return [];

    const meta = await getShowMeta(mediaType, imdbId);
    const seasonEps = meta.episodes
      .filter((e) => e.season === season)
      .sort((a, b) => a.episode - b.episode);

    if (seasonEps.length === 0) return [];

    // Prioritize episodes after the current episode first, then earlier ones
    const after = seasonEps.filter((e) => episode === null || e.episode > episode);
    const before = seasonEps.filter((e) => episode !== null && e.episode < episode);
    const ordered = [...after, ...before];

    const enqueued: string[] = [];
    for (const ep of ordered) {
      const vid = `${imdbId}:${ep.season}:${ep.episode}`;
      const k = this.key(vid);
      if (this.getCached(vid) || this.inFlight.has(k) || this.bgQueuedKeys.has(k)) {
        continue;
      }
      this.bgQueuedKeys.add(k);
      this.db.setJobStatus(vid, this.config.targetLang, "queued", null);
      this.bgQueue.push({
        mediaType,
        videoId: vid,
        skipLocalSyncCheck: true,
      });
      enqueued.push(vid);
    }

    if (enqueued.length > 0) {
      console.log(
        `[queue] Enqueued ${enqueued.length} remaining episodes of ${meta.name} S${String(season).padStart(2, "0")} in background`
      );
      this.pumpBackground();
    }
    return enqueued;
  }

  private pumpBackground() {
    while (this.bgActive < this.config.seasonConcurrency && this.bgQueue.length > 0) {
      const item = this.bgQueue.shift()!;
      const k = this.key(item.videoId);
      this.bgQueuedKeys.delete(k);

      if (this.getCached(item.videoId)) continue;

      this.bgActive++;
      this.ensureEpisode({
        mediaType: item.mediaType,
        videoId: item.videoId,
        filenameHint: item.filenameHint,
        skipLocalSyncCheck: item.skipLocalSyncCheck,
        triggerSeasonPrefetch: false,
      })
        .catch(() => {})
        .finally(() => {
          this.bgActive--;
          this.pumpBackground();
        });
    }
  }

  getQueueSummary() {
    return {
      inFlight: Array.from(this.inFlight.keys()),
      backgroundActive: this.bgActive,
      backgroundQueued: this.bgQueue.map((q) => q.videoId),
    };
  }
}
