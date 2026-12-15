import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { applySettingsPatch, publicConfig, type AppConfig } from "../config";
import { settingsPatchSchema, translateShowSchema, type SubtitleDB } from "../db";
import type { TranslationManager } from "../queue";
import { getShowMeta, resolveInputToShow, searchCinemeta, summarizeShowMeta } from "../sources";
import { listOpenCodeModels, listPiAIModels, listPiAIProviders } from "../translator";

export function createApiRoutes(
  config: AppConfig,
  db: SubtitleDB,
  manager: TranslationManager
) {
  return new Hono()
    .get("/health", (c) => c.json({ ok: true, ...publicConfig(config) }))
    .get("/status", async (c) =>
      c.json({
        serverNow: Date.now(),
        config: publicConfig(config),
        queue: await manager.getQueueSummary(),
        jobs: db.listJobs(150),
        subtitles: db.listSubtitles(300),
      })
    )
    .get("/settings", (c) => c.json(publicConfig(config)))
    .put("/settings", zValidator("json", settingsPatchSchema), (c) => {
      const patch = c.req.valid("json");
      const { concurrencyChanged } = applySettingsPatch(config, patch, {
        set: (k, v) => db.setSetting(k, v),
        del: (k) => db.deleteSetting(k),
      });
      if (concurrencyChanged) manager.setConcurrency(config.seasonConcurrency);
      return c.json({ saved: true, settings: publicConfig(config) });
    })
    .get("/providers", async (c) => {
      const opencodeModels = await listOpenCodeModels();
      const piProviders = listPiAIProviders();
      return c.json({
        opencodeModels,
        piProviders,
      });
    })
    .get("/providers/:provider/models", (c) => {
      const provider = decodeURIComponent(c.req.param("provider"));
      return c.json({ provider, models: listPiAIModels(provider) });
    })
    .get("/models", async (c) => c.json({ models: await listOpenCodeModels() }))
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
    .post("/translate/show", zValidator("json", translateShowSchema), async (c) => {
      const body = c.req.valid("json");
      let imdbId = body.imdbId;
      let mediaType = body.mediaType;

      if (!imdbId && body.query) {
        const resolved = await resolveInputToShow(body.query);
        if (resolved) {
          imdbId = resolved.imdbId;
          mediaType = mediaType || resolved.mediaType;
        } else {
          const [first] = await searchCinemeta(body.query);
          if (!first) return c.json({ error: `Nenhum título encontrado para "${body.query}".` }, 404);
          imdbId = first.id;
          mediaType = (mediaType || first.type) as "series" | "movie" | "anime";
        }
      }

      if (!imdbId) {
        return c.json({ error: "Cole o link do Stremio/IMDb ou digite o nome da série." }, 400);
      }

      try {
        const result = await manager.enqueueShow({
          mediaType: mediaType || "series",
          imdbId,
          season: body.season ?? "all",
        });
        return c.json({ imdbId, mediaType: mediaType || "series", ...result });
      } catch (err) {
        return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
      }
    })
    .post("/jobs/cancel-all", async (c) => c.json(await manager.cancelAll()))
    .post("/jobs/:videoId/cancel", async (c) => {
      const videoId = decodeURIComponent(c.req.param("videoId"));
      return c.json({ videoId, ...(await manager.cancelJob(videoId)) });
    })
    .post("/jobs/:videoId/retry", async (c) => {
      const videoId = decodeURIComponent(c.req.param("videoId"));
      const queued = await manager.retryJob(videoId, c.req.query("type") || undefined);
      return c.json({ videoId, queued });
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
