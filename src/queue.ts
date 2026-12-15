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
  private abortControllers = new Map<string, AbortController>();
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

    const controller = new AbortController();
    this.abortControllers.set(k, controller);

    const promise = this.runEpisodeTranslation(opts, controller.signal).finally(() => {
      this.inFlight.delete(k);
      this.abortControllers.delete(k);
    });
    this.inFlight.set(k, promise);
    return promise;
  }

  cancelJob(videoId: string): { cancelled: boolean; state: "running" | "queued" | "not_found" } {
    const k = this.key(videoId);

    // 1. Check background queue
    const qIdx = this.bgQueue.findIndex((item) => item.videoId === videoId);
    if (qIdx !== -1) {
      this.bgQueue.splice(qIdx, 1);
      this.bgQueuedKeys.delete(k);
      this.db.setJobStatus(videoId, this.config.targetLang, "cancelled", {
        finishedAt: Date.now(),
        error: "Cancelado pelo usuário",
      });
      console.log(`[queue] Cancelled queued job ${videoId}`);
      return { cancelled: true, state: "queued" };
    }

    // 2. Check actively running job
    const ctrl = this.abortControllers.get(k);
    if (ctrl) {
      ctrl.abort();
      this.db.setJobStatus(videoId, this.config.targetLang, "cancelled", {
        finishedAt: Date.now(),
        error: "Cancelado pelo usuário",
      });
      console.log(`[queue] Aborted running job ${videoId}`);
      return { cancelled: true, state: "running" };
    }

    return { cancelled: false, state: "not_found" };
  }

  cancelAll(): { cancelledQueued: number; cancelledRunning: number } {
    const queuedItems = this.bgQueue.splice(0, this.bgQueue.length);
    for (const item of queuedItems) {
      this.bgQueuedKeys.delete(this.key(item.videoId));
      this.db.setJobStatus(item.videoId, this.config.targetLang, "cancelled", {
        finishedAt: Date.now(),
        error: "Cancelado pelo usuário",
      });
    }

    let cancelledRunning = 0;
    for (const [k, ctrl] of this.abortControllers.entries()) {
      const videoId = k.split("|")[0];
      ctrl.abort();
      this.db.setJobStatus(videoId, this.config.targetLang, "cancelled", {
        finishedAt: Date.now(),
        error: "Cancelado pelo usuário",
      });
      cancelledRunning++;
    }

    console.log(
      `[queue] Cancelled all jobs (queued=${queuedItems.length}, running=${cancelledRunning})`
    );
    return { cancelledQueued: queuedItems.length, cancelledRunning };
  }

  retryJob(videoId: string, mediaType?: string): boolean {
    const k = this.key(videoId);
    if (this.inFlight.has(k) || this.bgQueuedKeys.has(k)) return false;
    this.db.deleteSubtitle(videoId, this.config.targetLang);
    const mt = mediaType || (videoId.includes(":") ? "series" : "movie");
    this.bgQueuedKeys.add(k);
    this.db.setJobStatus(videoId, this.config.targetLang, "queued", {
      startedAt: null,
      finishedAt: null,
      durationMs: null,
      error: null,
    });
    this.bgQueue.unshift({
      mediaType: mt,
      videoId,
      skipLocalSyncCheck: false,
    });
    this.pumpBackground();
    return true;
  }

  private async runEpisodeTranslation(
    opts: {
      mediaType: string;
      videoId: string;
      filenameHint?: string;
      skipLocalSyncCheck?: boolean;
      triggerSeasonPrefetch?: boolean;
    },
    signal: AbortSignal
  ): Promise<SubtitleRecord> {
    const t0 = Date.now();
    const { imdbId, season, episode } = parseVideoId(opts.videoId);
    const log = (msg: string) => this.db.appendJobLog(opts.videoId, this.config.targetLang, msg);
    this.db.setJobStatus(opts.videoId, this.config.targetLang, "running", {
      startedAt: t0,
      finishedAt: null,
      durationMs: null,
      error: null,
      resetLogs: true,
    });
    log(`Iniciando tradução (${opts.videoId} → ${this.config.targetLang})`);
    console.log(`[queue] Starting translation for ${opts.videoId} -> ${this.config.targetLang}`);

    try {
      const source = await resolveBestSource({
        mediaType: opts.mediaType,
        videoId: opts.videoId,
        filenameHint: opts.filenameHint,
        stremioServerUrl: this.config.stremioServerUrl,
        skipLocalSyncCheck: opts.skipLocalSyncCheck,
        signal,
        onLog: log,
      });

      this.db.setJobStatus(opts.videoId, this.config.targetLang, "running", {
        showTitle: source.showTitle,
        startedAt: t0,
        finishedAt: null,
        durationMs: null,
        error: null,
      });

      if (signal.aborted) throw new Error("CANCELLED");

      const existingGlossary = this.db.getGlossary(imdbId, this.config.targetLang);
      const translated = await this.translator.translateEpisode({
        showTitle: source.showTitle,
        videoId: opts.videoId,
        sourceLang: source.sourceLang,
        cues: source.cues,
        glossary: existingGlossary,
        signal,
        onLog: log,
        onTokens: (delta) => this.db.addJobTokens(opts.videoId, this.config.targetLang, delta),
        onRequest: (metric) => this.db.appendJobRequest(opts.videoId, this.config.targetLang, metric),
      });

      if (signal.aborted) throw new Error("CANCELLED");

      if (translated.glossary && !existingGlossary) {
        this.db.saveGlossary(imdbId, this.config.targetLang, translated.glossary);
      }

      const finishedAt = Date.now();
      const durationMs = finishedAt - t0;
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
        duration_ms: durationMs,
        input_tokens: translated.tokens.input,
        output_tokens: translated.tokens.output,
        reasoning_tokens: translated.tokens.reasoning,
        srt_content: srtContent,
      });
      const tokTotal =
        translated.tokens.input + translated.tokens.output + translated.tokens.reasoning;
      log(
        `Salvo no SQLite (${source.cues.length} falas) em ${(durationMs / 1000).toFixed(1)}s · total ${(tokTotal / 1000).toFixed(1)}k tokens`
      );
      this.db.setJobStatus(opts.videoId, this.config.targetLang, "done", {
        showTitle: source.showTitle,
        startedAt: t0,
        finishedAt,
        durationMs,
        inputTokens: translated.tokens.input,
        outputTokens: translated.tokens.output,
        reasoningTokens: translated.tokens.reasoning,
        error: null,
      });

      const elapsed = (durationMs / 1000).toFixed(1);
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
      const finishedAt = Date.now();
      const durationMs = finishedAt - t0;
      const isCancelled =
        signal.aborted ||
        (err instanceof Error && (err.name === "AbortError" || err.message === "CANCELLED"));

      if (isCancelled) {
        log("Cancelado pelo usuário");
        this.db.setJobStatus(opts.videoId, this.config.targetLang, "cancelled", {
          startedAt: t0,
          finishedAt,
          durationMs,
          error: "Cancelado pelo usuário",
        });
        console.log(`[queue] Cancelled ${opts.videoId} after ${(durationMs / 1000).toFixed(1)}s`);
        throw new Error("Tradução cancelada pelo usuário.");
      }

      const msg = err instanceof Error ? err.message : String(err);
      log(`Erro: ${msg}`);
      this.db.setJobStatus(opts.videoId, this.config.targetLang, "error", {
        startedAt: t0,
        finishedAt,
        durationMs,
        error: msg,
      });
      console.error(`[queue] Error translating ${opts.videoId} (${(durationMs / 1000).toFixed(1)}s): ${msg}`);
      throw err;
    }
  }

  async enqueueSeason(
    mediaType: string,
    anchorVideoId: string,
    strictValidate = false
  ): Promise<{ enqueued: string[]; showTitle: string; availableSeasons: number[] }> {
    const { imdbId, season, episode } = parseVideoId(anchorVideoId);
    if (mediaType === "movie" || season === null) {
      return { enqueued: [], showTitle: imdbId, availableSeasons: [] };
    }

    const meta = await getShowMeta(mediaType, imdbId);
    const availableSeasons = Array.from(new Set(meta.episodes.map((e) => e.season))).sort(
      (a, b) => a - b
    );
    const seasonEps = meta.episodes
      .filter((e) => e.season === season)
      .sort((a, b) => a.episode - b.episode);

    if (seasonEps.length === 0) {
      if (strictValidate) {
        const avail = availableSeasons.length
          ? `Temporadas disponíveis: ${availableSeasons.join(", ")}.`
          : "Nenhuma temporada encontrada para este título.";
        throw new Error(`Temporada ${season} não existe em "${meta.name}". ${avail}`);
      }
      return { enqueued: [], showTitle: meta.name, availableSeasons };
    }

    // Prioritize episodes after the current episode first, then earlier ones
    const after = seasonEps.filter((e) => episode === null || e.episode > episode);
    const before = seasonEps.filter((e) => episode !== null && e.episode < episode);
    const ordered = [...after, ...before];

    const enqueued = this.enqueueEpisodeList(mediaType, imdbId, meta.name, ordered);
    return { enqueued, showTitle: meta.name, availableSeasons };
  }

  async enqueueShow(opts: {
    mediaType: string;
    imdbId: string;
    season?: number | "all";
  }): Promise<{
    enqueued: string[];
    alreadyCached: number;
    totalEpisodes: number;
    showTitle: string;
    availableSeasons: number[];
  }> {
    const meta = await getShowMeta(opts.mediaType, opts.imdbId);

    if (opts.mediaType === "movie") {
      if (this.getCached(opts.imdbId)) {
        return {
          enqueued: [],
          alreadyCached: 1,
          totalEpisodes: 1,
          showTitle: meta.name,
          availableSeasons: [],
        };
      }
      const k = this.key(opts.imdbId);
      if (!this.inFlight.has(k) && !this.bgQueuedKeys.has(k)) {
        this.bgQueuedKeys.add(k);
        this.db.setJobStatus(opts.imdbId, this.config.targetLang, "queued", {
          showTitle: meta.name,
          startedAt: null,
          finishedAt: null,
          durationMs: null,
          error: null,
        });
        this.bgQueue.push({
          mediaType: "movie",
          videoId: opts.imdbId,
          skipLocalSyncCheck: true,
        });
        this.pumpBackground();
      }
      return {
        enqueued: [opts.imdbId],
        alreadyCached: 0,
        totalEpisodes: 1,
        showTitle: meta.name,
        availableSeasons: [],
      };
    }

    const availableSeasons = Array.from(new Set(meta.episodes.map((e) => e.season))).sort(
      (a, b) => a - b
    );
    if (availableSeasons.length === 0) {
      throw new Error(`Nenhum episódio encontrado para "${meta.name}" (${opts.imdbId}).`);
    }

    let targetEps = meta.episodes
      .slice()
      .sort((a, b) => a.season - b.season || a.episode - b.episode);

    if (opts.season !== undefined && opts.season !== "all") {
      if (!availableSeasons.includes(opts.season)) {
        throw new Error(
          `Temporada ${opts.season} não existe em "${meta.name}". Temporadas disponíveis: ${availableSeasons.join(", ")}.`
        );
      }
      targetEps = targetEps.filter((e) => e.season === opts.season);
    }

    const alreadyCached = targetEps.filter((e) =>
      Boolean(this.getCached(`${opts.imdbId}:${e.season}:${e.episode}`))
    ).length;
    const enqueued = this.enqueueEpisodeList(opts.mediaType, opts.imdbId, meta.name, targetEps);

    return {
      enqueued,
      alreadyCached,
      totalEpisodes: targetEps.length,
      showTitle: meta.name,
      availableSeasons,
    };
  }

  private enqueueEpisodeList(
    mediaType: string,
    imdbId: string,
    showTitle: string,
    episodes: Array<{ season: number; episode: number }>
  ): string[] {
    const enqueued: string[] = [];
    for (const ep of episodes) {
      const vid = `${imdbId}:${ep.season}:${ep.episode}`;
      const k = this.key(vid);
      if (this.getCached(vid) || this.inFlight.has(k) || this.bgQueuedKeys.has(k)) {
        continue;
      }
      this.bgQueuedKeys.add(k);
      this.db.setJobStatus(vid, this.config.targetLang, "queued", {
        showTitle,
        startedAt: null,
        finishedAt: null,
        durationMs: null,
        error: null,
      });
      this.bgQueue.push({
        mediaType,
        videoId: vid,
        skipLocalSyncCheck: true,
      });
      enqueued.push(vid);
    }

    if (enqueued.length > 0) {
      console.log(`[queue] Enqueued ${enqueued.length} episodes of ${showTitle} in background`);
      this.pumpBackground();
    }
    return enqueued;
  }

  pump() {
    this.pumpBackground();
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
