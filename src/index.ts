import { Hono } from "hono";
import { cors } from "hono/cors";
import { serveStatic } from "hono/serve-static";
import {
  applySettingsPatch,
  hydrateConfig,
  loadConfig,
  publicConfig,
  type SettingsPatch,
} from "./config";
import { SubtitleDB } from "./db";
import { TranslationManager } from "./queue";
import { getShowMeta, resolveInputToShow, searchCinemeta, summarizeShowMeta } from "./sources";
import { listAvailableModels, OpenCodeTranslator } from "./translator";
import { renderDashboard } from "./views/App";

const config = loadConfig();
const db = new SubtitleDB(config.dbPath);
hydrateConfig(config, db.getAllSettings());

const translator = new OpenCodeTranslator(config);
const manager = new TranslationManager(config, db, translator);

const app = new Hono();

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "PUT", "DELETE", "HEAD", "OPTIONS"],
    allowHeaders: ["*"],
  })
);

app.use(
  "/public/*",
  serveStatic({
    root: "./",
    getContent: async (path) => {
      const file = Bun.file(path);
      return (await file.exists()) ? file.stream() : null;
    },
  })
);

// --- Dashboard ---
app.get("/", (c) => c.html(renderDashboard(config)));

// --- Stremio Addon Protocol ---
app.get("/manifest.json", (c) =>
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
);

app.get("/subtitles/:type/:id/:extra?", (c) => {
  const mediaType = decodeURIComponent(c.req.param("type"));
  const videoId = decodeURIComponent(c.req.param("id").replace(/\.json$/i, ""));
  const extraRaw = c.req.param("extra")?.replace(/\.json$/i, "");
  const filenameHint = extraRaw ? new URLSearchParams(extraRaw).get("filename") ?? undefined : undefined;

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
      .catch((err) => console.warn(`[http] Background trigger failed for ${videoId}: ${err?.message ?? err}`));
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
});

app.get("/srt/:id", async (c) => {
  const videoId = decodeURIComponent(c.req.param("id").replace(/\.srt$/i, ""));
  const mediaType = c.req.query("type") || (videoId.includes(":") ? "series" : "movie");
  const filenameHint = c.req.query("filename") || undefined;

  c.header("Cache-Control", "no-cache");

  const cached = manager.getCached(videoId);
  if (cached) return c.text(cached.srt_content);

  if (!config.autoTranslateOnPlay && !manager.isInFlight(videoId)) {
    return c.json({ error: "Legenda ainda não traduzida. Adicione o link na interface web." }, 404);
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

// --- Dashboard API ---
app.get("/api/health", (c) => c.json({ ok: true, ...publicConfig(config) }));

app.get("/api/status", (c) =>
  c.json({
    serverNow: Date.now(),
    config: publicConfig(config),
    queue: manager.getQueueSummary(),
    jobs: db.listJobs(150),
    subtitles: db.listSubtitles(300),
  })
);

app.get("/api/settings", (c) => c.json(publicConfig(config)));

app.put("/api/settings", async (c) => {
  const patch = await c.req.json<SettingsPatch>();
  const { concurrencyChanged } = applySettingsPatch(config, patch, (k, v) => db.setSetting(k, v));
  if (concurrencyChanged) manager.pump();
  return c.json({ saved: true, settings: publicConfig(config) });
});

app.get("/api/models", async (c) => c.json({ models: await listAvailableModels() }));

app.get("/api/resolve", async (c) => {
  const input = (c.req.query("input") || "").trim();
  const hintType = c.req.query("type") || undefined;
  const resolved = input ? await resolveInputToShow(input, hintType) : null;
  if (!resolved) return c.json({ resolved: null });
  const meta = await getShowMeta(resolved.mediaType, resolved.imdbId);
  return c.json({ resolved: summarizeShowMeta(meta, resolved.detectedSeason) });
});

app.get("/api/search", async (c) => {
  const q = (c.req.query("q") || "").trim();
  return c.json({ matches: q ? await searchCinemeta(q) : [] });
});

app.post("/api/translate/show", async (c) => {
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
});

app.post("/api/jobs/cancel-all", (c) => c.json(manager.cancelAll()));

app.post("/api/jobs/:videoId/cancel", (c) => {
  const videoId = decodeURIComponent(c.req.param("videoId"));
  return c.json({ videoId, ...manager.cancelJob(videoId) });
});

app.post("/api/jobs/:videoId/retry", (c) => {
  const videoId = decodeURIComponent(c.req.param("videoId"));
  return c.json({ videoId, queued: manager.retryJob(videoId, c.req.query("type") || undefined) });
});

app.delete("/api/jobs", (c) => {
  db.clearInactiveJobs(config.targetLang);
  return c.json({ cleared: true });
});

app.delete("/api/subtitles/:videoId", (c) => {
  const videoId = decodeURIComponent(c.req.param("videoId"));
  db.deleteSubtitle(videoId, config.targetLang);
  return c.json({ deleted: videoId, targetLang: config.targetLang });
});

// --- Server Lifecycle ---
function shutdown() {
  console.log("[server] Shutting down...");
  translator.close();
  db.close();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

const server = Bun.serve({
  hostname: config.host,
  port: config.port,
  fetch: app.fetch,
  idleTimeout: 255,
});

console.log(`[server] Listening on http://${server.hostname}:${server.port}`);
console.log(`[server] Stremio addon: ${config.publicBaseUrl}/manifest.json`);
console.log(`[server] Model: ${config.opencodeProvider}/${config.opencodeModel} | Target: ${config.targetLang} (${config.stremioLangCode})`);
