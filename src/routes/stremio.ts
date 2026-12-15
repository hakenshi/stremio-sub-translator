import { Hono } from "hono";
import type { AppConfig } from "../config";
import type { TranslationManager } from "../queue";

export function createStremioRoutes(config: AppConfig, manager: TranslationManager) {
  return new Hono()
    .get("/manifest.json", (c) =>
      c.json({
        id: `org.local.stremio.auto.sub.${config.stremioLangCode}`,
        version: "1.0.0",
        name: `Auto Subtitles (${config.targetLang})`,
        description: `Integral subtitle translator (${config.targetLang}) powered by OpenCode + SQLite.`,
        resources: ["subtitles"],
        types: ["movie", "series", "anime"],
        idPrefixes: ["tt", "kitsu"],
        catalogs: [],
      })
    )
    .get("/subtitles/:type/:id/:extra?", (c) => {
      const mediaType = decodeURIComponent(c.req.param("type"));
      const videoId = decodeURIComponent(c.req.param("id").replace(/\.json$/i, ""));
      const extraRaw = c.req.param("extra")?.replace(/\.json$/i, "");
      const filenameHint = extraRaw
        ? new URLSearchParams(extraRaw).get("filename") ?? undefined
        : undefined;

      c.header("Cache-Control", "no-cache");

      const isCached = Boolean(manager.getCached(videoId));
      if (!isCached && !config.autoTranslateOnPlay) {
        return c.json({ subtitles: [] });
      }

      if (config.autoTranslateOnPlay) {
        void manager
          .ensureEpisode({
            mediaType,
            videoId,
            filenameHint,
            triggerSeasonPrefetch: config.prefetchSeason,
          })
          .catch((err) =>
            console.warn(`[http] Background trigger failed for ${videoId}: ${err?.message ?? err}`)
          );
      }

      const qs = new URLSearchParams({ type: mediaType });
      if (filenameHint) qs.set("filename", filenameHint);

      return c.json({
        subtitles: [
          {
            id: `auto-${config.stremioLangCode}-${videoId}${isCached ? "-cached" : ""}`,
            lang: config.stremioLangCode,
            url: `${config.publicBaseUrl}/srt/${encodeURIComponent(videoId)}.srt?${qs}`,
          },
        ],
      });
    })
    .get("/srt/:id", async (c) => {
      const videoId = decodeURIComponent(c.req.param("id").replace(/\.srt$/i, ""));
      const mediaType = c.req.query("type") || (videoId.includes(":") ? "series" : "movie");
      const filenameHint = c.req.query("filename") || undefined;

      c.header("Cache-Control", "no-cache");

      const cached = manager.getCached(videoId);
      if (cached) return c.text(cached.srt_content);

      if (!config.autoTranslateOnPlay && !manager.isInFlight(videoId)) {
        return c.json(
          { error: "Legenda ainda não traduzida. Adicione o link na interface web." },
          404
        );
      }

      try {
        const rec = await manager.ensureEpisode({
          mediaType,
          videoId,
          filenameHint,
          triggerSeasonPrefetch: config.prefetchSeason,
        });
        return c.text(rec.srt_content);
      } catch (err) {
        return c.json({ error: err instanceof Error ? err.message : String(err) }, 502);
      }
    });
}
