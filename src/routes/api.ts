import { Hono } from "hono";
import {
  applySettingsPatch,
  publicConfig,
  type AppConfig,
  type SettingsPatch,
} from "../config";
import type { SubtitleDB } from "../db";
import type { TranslationManager } from "../queue";
import { getShowMeta, resolveInputToShow, searchCinemeta, summarizeShowMeta } from "../sources";
import { listAvailableModels } from "../translator";

export function createApiRoutes(
  config: AppConfig,
  db: SubtitleDB,
  manager: TranslationManager
) {
  return new Hono()
    .get("/health", (c) => c.json({ ok: true, ...publicConfig(config) }))
    .get("/status", (c) =>
      c.json({
        serverNow: Date.now(),
        config: publicConfig(config),
        queue: manager.getQueueSummary(),
        jobs: db.listJobs(150),
        subtitles: db.listSubtitles(300),
      })
    )
    .get("/settings", (c) => c.json(publicConfig(config)))
    .put("/settings", async (c) => {
      const patch = await c.req.json<SettingsPatch>();
      const { concurrencyChanged } = applySettingsPatch(config, patch, (k, v) =>
        db.setSetting(k, v)
      );
      if (concurrencyChanged) manager.pump();
      return c.json({ saved: true, settings: publicConfig(config) });
    })
    .get("/models", async (c) => c.json({ models: await listAvailableModels() }))
    .get("/resolve", async (c) => {
      const input = (c.req.query("input") || "").trim();
      const hintType = c.req.query("type") || undefined;
      const resolved = input ? await resolveInputToShow(input, hintType) : null;
      if (!resolved) return c.json({ resolved: null });
      const meta = await getShowMeta(resolved.mediaType, resolved.imdbId);
      return c.json({ resolved: summarizeShowMeta(meta, resolved.detectedSeason) });
    })
    .get("/search", async (c) => {
      const q = (c.req.query("q") || "").trim();
      return c.json({ matches: q ? await searchCinemeta(q) : [] });
    })
    .get("/show/:type/:imdbId", async (c) => {
      const mediaType = c.req.param("type") === "movie" ? "movie" : "series";
      const imdbId = decodeURIComponent(c.req.param("imdbId"));
      return c.json(await getShowMeta(mediaType, imdbId));
    })
    .post("/translate/show", async (c) => {
      const body = await c.req.json<{
        query?: string;
        imdbId?: string;
        mediaType?: string;
        season?: number | "all";
      }>();

      let imdbId = body?.imdbId?.trim();
      let mediaType = body?.mediaType;

      if (!imdbId && body?.query?.trim()) {
        const q = body.query.trim();
        const resolved = await resolveInputToShow(q);
        if (resolved) {
          imdbId = resolved.imdbId;
          mediaType = mediaType || resolved.mediaType;
        } else {
          const [first] = await searchCinemeta(q);
          if (!first) return c.json({ error: `Nenhum título encontrado para "${q}".` }, 404);
          imdbId = first.id;
          mediaType = mediaType || first.type;
        }
      }

      if (!imdbId) {
        return c.json({ error: "Cole o link do Stremio/IMDb ou digite o nome da série." }, 400);
      }

      try {
        const result = await manager.enqueueShow({
          mediaType: mediaType || "series",
          imdbId,
          season: body?.season ?? "all",
        });
        return c.json({ imdbId, mediaType: mediaType || "series", ...result });
      } catch (err) {
        return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
      }
    })
    .post("/jobs/cancel-all", (c) => c.json(manager.cancelAll()))
    .post("/jobs/:videoId/cancel", (c) => {
      const videoId = decodeURIComponent(c.req.param("videoId"));
      return c.json({ videoId, ...manager.cancelJob(videoId) });
    })
    .post("/jobs/:videoId/retry", (c) => {
      const videoId = decodeURIComponent(c.req.param("videoId"));
      return c.json({
        videoId,
        queued: manager.retryJob(videoId, c.req.query("type") || undefined),
      });
    })
    .delete("/jobs", (c) => {
      db.clearInactiveJobs(config.targetLang);
      return c.json({ cleared: true });
    })
    .delete("/subtitles/:videoId", (c) => {
      const videoId = decodeURIComponent(c.req.param("videoId"));
      db.deleteSubtitle(videoId, config.targetLang);
      return c.json({ deleted: videoId, targetLang: config.targetLang });
    });
}
