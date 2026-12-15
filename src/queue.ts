import { Queue, QueueEvents, UnrecoverableError, Worker, type ConnectionOptions } from "bullmq";
import type { AppConfig } from "./config";
import type { SubtitleDB, SubtitleRecord } from "./db";
import { formatSrt, parseVideoId } from "./parser";
import { getShowMeta, resolveBestSource } from "./sources";
import type { SubtitleTranslator } from "./translator";

interface EpisodeJobData {
  mediaType: string;
  videoId: string;
  targetLang: string;
  showTitle?: string;
  filenameHint?: string;
  skipLocalSyncCheck?: boolean;
}

const QUEUE_NAME = "subtitle-translations";

function parseRedisConnection(redisUrl: string): ConnectionOptions {
  const u = new URL(redisUrl);
  return {
    host: u.hostname || "127.0.0.1",
    port: u.port ? Number(u.port) : 6379,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    username: u.username ? decodeURIComponent(u.username) : undefined,
    db: u.pathname && u.pathname.length > 1 ? Number(u.pathname.slice(1)) || 0 : 0,
    maxRetriesPerRequest: null,
  };
}

function makeBullJobId(videoId: string, targetLang: string): string {
  // BullMQ forbids ":" in custom jobId
  return `${videoId.replaceAll(":", "_")}_${targetLang}`;
}

export class TranslationManager {
  private readonly connection: ConnectionOptions;
  private readonly queue: Queue<EpisodeJobData, SubtitleRecord>;
  private readonly worker: Worker<EpisodeJobData, SubtitleRecord>;
  private readonly events: QueueEvents;
  private readonly activeControllers = new Map<string, AbortController>();

  constructor(
    private config: AppConfig,
    private db: SubtitleDB,
    private translator: SubtitleTranslator
  ) {
    this.connection = parseRedisConnection(config.redisUrl);

    this.queue = new Queue<EpisodeJobData, SubtitleRecord>(QUEUE_NAME, {
      connection: this.connection,
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: "exponential", delay: 3_000 },
        removeOnComplete: { count: 200 },
        removeOnFail: { count: 200 },
      },
    });

    this.events = new QueueEvents(QUEUE_NAME, { connection: this.connection });

    this.worker = new Worker<EpisodeJobData, SubtitleRecord>(
      QUEUE_NAME,
      async (job) => this.processJob(job.data),
      {
        connection: this.connection,
        concurrency: this.config.seasonConcurrency,
        lockDuration: 300_000, // 5 min lock for large MKV fallback + LLM calls
      }
    );

    this.worker.on("error", (err) => {
      console.error("[bullmq] Worker error:", err.message);
    });
  }

  private key(videoId: string, targetLang = this.config.targetLang): string {
    return `${videoId}|${targetLang}`;
  }

  setConcurrency(n: number): void {
    this.worker.concurrency = n;
  }

  getCached(videoId: string): SubtitleRecord | null {
    return this.db.getSubtitle(videoId, this.config.targetLang);
  }

  isInFlight(videoId: string): boolean {
    return this.activeControllers.has(this.key(videoId));
  }

  private async enqueueBullJob(data: EpisodeJobData): Promise<string> {
    const jobId = makeBullJobId(data.videoId, data.targetLang);
    const existing = await this.queue.getJob(jobId);
    if (existing) {
      const state = await existing.getState();
      if (state === "active" || state === "waiting" || state === "delayed") {
        return jobId;
      }
      await existing.remove().catch(() => {});
    }

    this.db.setJobStatus(data.videoId, data.targetLang, "queued", {
      showTitle: data.showTitle,
      startedAt: null,
      finishedAt: null,
      durationMs: null,
      error: null,
      resetLogs: true,
    });
    this.db.appendJobLog(data.videoId, data.targetLang, "Adicionado à fila (BullMQ)");

    await this.queue.add("translate", data, { jobId });
    return jobId;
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
        void this.enqueueShow({
          mediaType: opts.mediaType,
          imdbId: parseVideoId(opts.videoId).imdbId,
          season: parseVideoId(opts.videoId).season ?? "all",
        }).catch(() => {});
      }
      return existing;
    }

    const jobId = await this.enqueueBullJob({
      mediaType: opts.mediaType,
      videoId: opts.videoId,
      targetLang: this.config.targetLang,
      filenameHint: opts.filenameHint,
      skipLocalSyncCheck: opts.skipLocalSyncCheck,
    });

    const job = await this.queue.getJob(jobId);
    if (!job) throw new Error(`Job ${jobId} não encontrado no BullMQ.`);
    return await job.waitUntilFinished(this.events, 360_000);
  }

  async enqueueShow(opts: {
    mediaType: string;
    imdbId: string;
    season?: number | "all";
  }): Promise<{
    showTitle: string;
    totalEpisodes: number;
    enqueued: number;
    alreadyCached: number;
    availableSeasons: number[];
  }> {
    const meta = await getShowMeta(opts.mediaType, opts.imdbId);
    const availableSeasons = Array.from(new Set(meta.episodes.map((e) => e.season))).sort(
      (a, b) => a - b
    );

    if (meta.type === "movie" || (opts.mediaType === "movie" && meta.episodes.length === 0)) {
      if (this.getCached(opts.imdbId)) {
        return {
          showTitle: meta.name,
          totalEpisodes: 1,
          enqueued: 0,
          alreadyCached: 1,
          availableSeasons: [],
        };
      }
      await this.enqueueBullJob({
        mediaType: "movie",
        videoId: opts.imdbId,
        targetLang: this.config.targetLang,
        showTitle: meta.name,
        skipLocalSyncCheck: true,
      });
      return {
        showTitle: meta.name,
        totalEpisodes: 1,
        enqueued: 1,
        alreadyCached: 0,
        availableSeasons: [],
      };
    }

    if (meta.episodes.length === 0) {
      throw new Error(`Nenhum episódio encontrado no Cinemeta para "${meta.name}" (${opts.imdbId}).`);
    }

    let targets = meta.episodes;
    if (opts.season !== undefined && opts.season !== "all") {
      if (!availableSeasons.includes(opts.season)) {
        throw new Error(
          `"${meta.name}" não possui temporada ${opts.season}. Temporadas disponíveis: ${availableSeasons.join(", ")}.`
        );
      }
      targets = meta.episodes.filter((e) => e.season === opts.season);
    }

    let enqueued = 0;
    let alreadyCached = 0;
    for (const ep of targets) {
      if (this.getCached(ep.id)) {
        alreadyCached++;
        continue;
      }
      await this.enqueueBullJob({
        mediaType: "series",
        videoId: ep.id,
        targetLang: this.config.targetLang,
        showTitle: meta.name,
        skipLocalSyncCheck: true,
      });
      enqueued++;
    }

    console.log(`[bullmq] Enqueued ${enqueued} episodes of ${meta.name}`);
    return {
      showTitle: meta.name,
      totalEpisodes: targets.length,
      enqueued,
      alreadyCached,
      availableSeasons,
    };
  }

  async cancelJob(
    videoId: string
  ): Promise<{ cancelled: boolean; state: "running" | "queued" | "not_found" }> {
    const k = this.key(videoId);
    const ctrl = this.activeControllers.get(k);
    if (ctrl) {
      ctrl.abort();
      this.db.setJobStatus(videoId, this.config.targetLang, "cancelled", {
        finishedAt: Date.now(),
        error: "Cancelado pelo usuário",
      });
      return { cancelled: true, state: "running" };
    }

    const jobId = makeBullJobId(videoId, this.config.targetLang);
    const job = await this.queue.getJob(jobId);
    if (job) {
      const st = await job.getState();
      if (st === "waiting" || st === "delayed") {
        await job.remove().catch(() => {});
        this.db.setJobStatus(videoId, this.config.targetLang, "cancelled", {
          finishedAt: Date.now(),
          error: "Cancelado pelo usuário",
        });
        return { cancelled: true, state: "queued" };
      }
    }

    return { cancelled: false, state: "not_found" };
  }

  async cancelAll(): Promise<{ cancelledQueued: number; cancelledActive: number }> {
    const waiting = await this.queue.getJobs(["waiting", "delayed"]);
    for (const j of waiting) {
      await j.remove().catch(() => {});
      this.db.setJobStatus(j.data.videoId, j.data.targetLang, "cancelled", {
        finishedAt: Date.now(),
        error: "Cancelado pelo usuário",
      });
    }

    let cancelledActive = 0;
    for (const [k, ctrl] of this.activeControllers.entries()) {
      const [videoId, targetLang] = k.split("|");
      ctrl.abort();
      this.db.setJobStatus(videoId, targetLang, "cancelled", {
        finishedAt: Date.now(),
        error: "Cancelado pelo usuário",
      });
      cancelledActive++;
    }

    return { cancelledQueued: waiting.length, cancelledActive };
  }

  async retryJob(videoId: string, mediaType?: string): Promise<boolean> {
    if (this.getCached(videoId)) return false;
    const mt = mediaType || (videoId.includes(":") ? "series" : "movie");
    await this.enqueueBullJob({
      mediaType: mt,
      videoId,
      targetLang: this.config.targetLang,
      skipLocalSyncCheck: true,
    });
    return true;
  }

  async getQueueSummary() {
    const counts = await this.queue.getJobCounts("active", "waiting", "delayed", "failed");
    return {
      activeCount: counts.active ?? 0,
      queuedCount: (counts.waiting ?? 0) + (counts.delayed ?? 0),
      failedCount: counts.failed ?? 0,
      concurrency: this.config.seasonConcurrency,
    };
  }

  private async processJob(data: EpisodeJobData): Promise<SubtitleRecord> {
    const { videoId, targetLang, mediaType, filenameHint, skipLocalSyncCheck } = data;
    const cached = this.db.getSubtitle(videoId, targetLang);
    if (cached) return cached;

    const { imdbId, season, episode } = parseVideoId(videoId);
    const k = this.key(videoId, targetLang);
    const controller = new AbortController();
    this.activeControllers.set(k, controller);

    const startedAt = Date.now();
    this.db.setJobStatus(videoId, targetLang, "running", {
      showTitle: data.showTitle,
      startedAt,
      finishedAt: null,
      durationMs: null,
      error: null,
      resetLogs: true,
    });
    const log = (msg: string) => this.db.appendJobLog(videoId, targetLang, msg);
    log(`Iniciando tradução (${videoId} -> ${targetLang})`);

    try {
      const source = await resolveBestSource({
        mediaType,
        videoId,
        filenameHint,
        stremioServerUrl: this.config.stremioServerUrl,
        skipLocalSyncCheck,
        signal: controller.signal,
        onLog: log,
      });

      if (controller.signal.aborted) throw new UnrecoverableError("CANCELLED");

      this.db.setJobStatus(videoId, targetLang, "running", { showTitle: source.showTitle });
      const glossary = this.db.getGlossary(imdbId, targetLang);

      const translated = await this.translator.translateEpisode({
        showTitle: source.showTitle,
        videoId,
        sourceLang: source.sourceLang,
        cues: source.cues,
        glossary,
        signal: controller.signal,
        onLog: log,
        onRequest: (metric) => this.db.appendJobRequest(videoId, targetLang, metric),
      });

      if (controller.signal.aborted) throw new UnrecoverableError("CANCELLED");

      if (translated.glossary && !glossary) {
        this.db.upsertGlossary(imdbId, targetLang, translated.glossary);
      }

      const srtContent = formatSrt(source.cues, translated.translations);
      const finishedAt = Date.now();
      const durationMs = finishedAt - startedAt;

      const record: Omit<SubtitleRecord, "created_at" | "updated_at"> = {
        video_id: videoId,
        target_lang: targetLang,
        media_type: mediaType,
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
      };

      this.db.upsertSubtitle(record);
      log(`Concluído e salvo no SQLite em ${(durationMs / 1000).toFixed(1)}s (${source.cues.length} falas)`);
      this.db.setJobStatus(videoId, targetLang, "done", {
        showTitle: source.showTitle,
        startedAt,
        finishedAt,
        durationMs,
        inputTokens: translated.tokens.input,
        outputTokens: translated.tokens.output,
        reasoningTokens: translated.tokens.reasoning,
        error: null,
      });

      return this.db.getSubtitle(videoId, targetLang)!;
    } catch (err) {
      const finishedAt = Date.now();
      const durationMs = finishedAt - startedAt;
      const msg = err instanceof Error ? err.message : String(err);

      if (controller.signal.aborted || msg === "CANCELLED") {
        log("Cancelado pelo usuário");
        this.db.setJobStatus(videoId, targetLang, "cancelled", {
          startedAt,
          finishedAt,
          durationMs,
          error: "Cancelado pelo usuário",
        });
        throw new UnrecoverableError("CANCELLED");
      }

      log(`Erro: ${msg}`);
      this.db.setJobStatus(videoId, targetLang, "error", {
        startedAt,
        finishedAt,
        durationMs,
        error: msg,
      });

      // Don't burn retries on quota exhaustion or missing source
      if (/free-limit|QuotaExceeded|Nenhuma legenda|não encontrado/i.test(msg)) {
        throw new UnrecoverableError(msg);
      }
      throw err;
    } finally {
      this.activeControllers.delete(k);
    }
  }

  async close(): Promise<void> {
    await this.worker.close().catch(() => {});
    await this.events.close().catch(() => {});
    await this.queue.close().catch(() => {});
  }
}
