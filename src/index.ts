import { Hono } from "hono";
import { serveStatic } from "hono/serve-static";
import { cors } from "hono/cors";
import { langToStremioCode, loadConfig, splitModelString } from "./config";
import { SubtitleDB } from "./db";
import { TranslationManager } from "./queue";
import { getShowMeta } from "./sources";
import { OpenCodeTranslator } from "./translator";
import { renderDashboard } from "./views/App";

const config = loadConfig();
const db = new SubtitleDB(config.dbPath);

// Hydrate persisted user settings from SQLite over env defaults
function applyPersistedSettings() {
  const saved = db.getAllSettings();
  if (saved.targetLang) {
    config.targetLang = saved.targetLang;
    config.stremioLangCode = saved.stremioLangCode || langToStremioCode(saved.targetLang);
  }
  if (saved.opencodeModel) {
    const { provider, model } = splitModelString(saved.opencodeModel, config.opencodeProvider);
    config.opencodeProvider = provider;
    config.opencodeModel = model;
  }
  if (saved.seasonConcurrency) {
    const n = Number(saved.seasonConcurrency);
    if (Number.isInteger(n) && n >= 1 && n <= 24) config.seasonConcurrency = n;
  }
  if (saved.maxCuesPerCall) {
    const n = Number(saved.maxCuesPerCall);
    if (Number.isInteger(n) && n >= 40 && n <= 600) config.maxCuesPerCall = n;
  }
  if (saved.autoTranslateOnPlay !== undefined) {
    config.autoTranslateOnPlay = saved.autoTranslateOnPlay === "true";
  }
  if (saved.prefetchSeason !== undefined) {
    config.prefetchSeason = saved.prefetchSeason === "true";
  }
  if (saved.stripHonorifics !== undefined) {
    config.stripHonorifics = saved.stripHonorifics === "true";
  }
  if (saved.stremioServerUrl) {
    config.stremioServerUrl = saved.stremioServerUrl.replace(/\/+$/, "");
  }
}
applyPersistedSettings();

const translator = new OpenCodeTranslator(config);
const manager = new TranslationManager(config, db, translator);

function buildManifest() {
  return {
    id: `org.local.stremio.auto.sub.${config.stremioLangCode}`,
    version: "1.0.0",
    name: `Auto Subtitles (${config.targetLang})`,
    description: `Automatic integral subtitle translator (${config.targetLang}) powered by OpenCode SDK + SQLite.`,
    resources: ["subtitles"],
    types: ["movie", "series", "anime"],
    idPrefixes: ["tt", "kitsu"],
    catalogs: [],
  };
}

const app = new Hono();

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "DELETE", "HEAD", "OPTIONS"],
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
app.get("/", (c) => c.html(renderDashboard(config)));
app.get("/manifest.json", (c) => c.json(buildManifest()));

function parseExtraParams(extraRaw?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!extraRaw) return out;
  const cleaned = extraRaw.replace(/\.json$/i, "");
  for (const pair of cleaned.split("&")) {
    const eq = pair.indexOf("=");
    if (eq === -1) continue;
    const k = decodeURIComponent(pair.slice(0, eq));
    const v = decodeURIComponent(pair.slice(eq + 1));
    out[k] = v;
  }
  return out;
}

function handleSubtitlesRequest(mediaType: string, rawId: string, rawExtra?: string) {
  const videoId = decodeURIComponent(rawId.replace(/\.json$/i, ""));
  const extra = parseExtraParams(rawExtra);
  const filenameHint = extra.filename;

  const isCached = Boolean(manager.getCached(videoId));

  // Manual-first mode: only serve subtitles already translated via the UI unless autoTranslateOnPlay is explicitly enabled
  if (!isCached && !config.autoTranslateOnPlay) {
    return { subtitles: [] };
  }

  if (config.autoTranslateOnPlay) {
    void manager
      .ensureEpisode({
        mediaType,
        videoId,
        filenameHint,
        triggerSeasonPrefetch: config.prefetchSeason,
      })
      .catch((err) => {
        console.warn(`[http] Background trigger failed for ${videoId}: ${err?.message ?? err}`);
      });
  }

  const qs = new URLSearchParams({ type: mediaType });
  if (filenameHint) qs.set("filename", filenameHint);

  const srtUrl = `${config.publicBaseUrl}/srt/${encodeURIComponent(videoId)}.srt?${qs.toString()}`;

  return {
    subtitles: [
      {
        id: `auto-${config.stremioLangCode}-${videoId}${isCached ? "-cached" : ""}`,
        lang: config.stremioLangCode,
        url: srtUrl,
      },
    ],
  };
}

app.get("/subtitles/:type/:id", (c) => {
  const mediaType = decodeURIComponent(c.req.param("type"));
  const rawId = c.req.param("id");
  c.header("Cache-Control", "no-cache");
  return c.json(handleSubtitlesRequest(mediaType, rawId));
});

app.get("/subtitles/:type/:id/:extra", (c) => {
  const mediaType = decodeURIComponent(c.req.param("type"));
  const rawId = c.req.param("id");
  const rawExtra = c.req.param("extra");
  c.header("Cache-Control", "no-cache");
  return c.json(handleSubtitlesRequest(mediaType, rawId, rawExtra));
});

app.get("/srt/:id", async (c) => {
  const rawId = c.req.param("id");
  const videoId = decodeURIComponent(rawId.replace(/\.srt$/i, ""));
  const mediaType = c.req.query("type") || (videoId.includes(":") ? "series" : "movie");
  const filenameHint = c.req.query("filename") || undefined;

  const cached = manager.getCached(videoId);
  if (cached) {
    return new Response(cached.srt_content, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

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
    return new Response(rec.srt_content, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return c.json({ error: msg }, 502);
  }
});

// Management & Inspection REST API
app.get("/api/health", (c) =>
  c.json({
    ok: true,
    targetLang: config.targetLang,
    stremioLangCode: config.stremioLangCode,
    model: `${config.opencodeProvider}/${config.opencodeModel}`,
    prefetchSeason: config.prefetchSeason,
  })
);

app.get("/api/status", (c) =>
  c.json({
    serverNow: Date.now(),
    config: {
      targetLang: config.targetLang,
      stremioLangCode: config.stremioLangCode,
      model: `${config.opencodeProvider}/${config.opencodeModel}`,
      seasonConcurrency: config.seasonConcurrency,
      maxCuesPerCall: config.maxCuesPerCall,
      autoTranslateOnPlay: config.autoTranslateOnPlay,
      prefetchSeason: config.prefetchSeason,
      stripHonorifics: config.stripHonorifics,
      stremioServerUrl: config.stremioServerUrl,
      publicBaseUrl: config.publicBaseUrl,
    },
    queue: manager.getQueueSummary(),
    jobs: db.listJobs(150),
    subtitles: db.listSubtitles(300),
  })
);

app.get("/api/settings", (c) =>
  c.json({
    targetLang: config.targetLang,
    stremioLangCode: config.stremioLangCode,
    opencodeModel: `${config.opencodeProvider}/${config.opencodeModel}`,
    seasonConcurrency: config.seasonConcurrency,
    maxCuesPerCall: config.maxCuesPerCall,
    autoTranslateOnPlay: config.autoTranslateOnPlay,
    prefetchSeason: config.prefetchSeason,
    stripHonorifics: config.stripHonorifics,
    stremioServerUrl: config.stremioServerUrl,
    publicBaseUrl: config.publicBaseUrl,
  })
);

app.put("/api/settings", async (c) => {
  const body = await c.req.json<{
    targetLang?: string;
    opencodeModel?: string;
    seasonConcurrency?: number;
    maxCuesPerCall?: number;
    autoTranslateOnPlay?: boolean;
    prefetchSeason?: boolean;
    stripHonorifics?: boolean;
    stremioServerUrl?: string;
  }>();

  if (body.targetLang && body.targetLang.trim()) {
    const tl = body.targetLang.trim();
    const code = langToStremioCode(tl);
    config.targetLang = tl;
    config.stremioLangCode = code;
    db.setSetting("targetLang", tl);
    db.setSetting("stremioLangCode", code);
  }
  if (body.opencodeModel && body.opencodeModel.trim()) {
    const full = body.opencodeModel.trim();
    const { provider, model } = splitModelString(full, config.opencodeProvider);
    config.opencodeProvider = provider;
    config.opencodeModel = model;
    db.setSetting("opencodeModel", `${provider}/${model}`);
  }
  if (body.seasonConcurrency !== undefined) {
    const n = Number(body.seasonConcurrency);
    if (Number.isInteger(n) && n >= 1 && n <= 24) {
      config.seasonConcurrency = n;
      db.setSetting("seasonConcurrency", String(n));
      manager.pump();
    }
  }
  if (body.maxCuesPerCall !== undefined) {
    const n = Number(body.maxCuesPerCall);
    if (Number.isInteger(n) && n >= 40 && n <= 600) {
      config.maxCuesPerCall = n;
      db.setSetting("maxCuesPerCall", String(n));
    }
  }
  if (typeof body.autoTranslateOnPlay === "boolean") {
    config.autoTranslateOnPlay = body.autoTranslateOnPlay;
    db.setSetting("autoTranslateOnPlay", String(body.autoTranslateOnPlay));
  }
  if (typeof body.prefetchSeason === "boolean") {
    config.prefetchSeason = body.prefetchSeason;
    db.setSetting("prefetchSeason", String(body.prefetchSeason));
  }
  if (typeof body.stripHonorifics === "boolean") {
    config.stripHonorifics = body.stripHonorifics;
    db.setSetting("stripHonorifics", String(body.stripHonorifics));
  }
  if (body.stremioServerUrl && body.stremioServerUrl.trim()) {
    const u = body.stremioServerUrl.trim().replace(/\/+$/, "");
    config.stremioServerUrl = u;
    db.setSetting("stremioServerUrl", u);
  }

  return c.json({
    saved: true,
    settings: {
      targetLang: config.targetLang,
      stremioLangCode: config.stremioLangCode,
      opencodeModel: `${config.opencodeProvider}/${config.opencodeModel}`,
      seasonConcurrency: config.seasonConcurrency,
      maxCuesPerCall: config.maxCuesPerCall,
      autoTranslateOnPlay: config.autoTranslateOnPlay,
      prefetchSeason: config.prefetchSeason,
      stripHonorifics: config.stripHonorifics,
      stremioServerUrl: config.stremioServerUrl,
    },
  });
});

let cachedModels: { at: number; models: string[] } | null = null;
app.get("/api/models", async (c) => {
  if (cachedModels && Date.now() - cachedModels.at < 300_000) {
    return c.json({ models: cachedModels.models });
  }
  try {
    const proc = Bun.spawn(["opencode", "models"], { stdout: "pipe", stderr: "pipe" });
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    const models = out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.includes("/") && !l.startsWith(">") && !l.includes(" "));
    if (models.length > 0) {
      cachedModels = { at: Date.now(), models };
      return c.json({ models });
    }
  } catch {
    // ignore
  }
  return c.json({
    models: [
      "opencode/deepseek-v4.1-flash-free",
      "opencode/flint-v1.1-free",
      "opencode/hy4-flash-free",
      "opencode/mimo-v2.6-flash-free",
    ],
  });
});

async function searchCinemeta(query: string) {
  const matches: Array<{ id: string; type: string; name: string; year?: string }> = [];
  for (const mt of ["series", "movie"]) {
    try {
      const res = await fetch(
        `https://v3-cinemeta.strem.io/catalog/${mt}/top/search=${encodeURIComponent(query)}.json`,
        { signal: AbortSignal.timeout(8_000) }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as { metas?: Array<Record<string, any>> };
      for (const m of (data.metas ?? []).slice(0, 5)) {
        matches.push({
          id: String(m.id),
          type: mt,
          name: String(m.name),
          year: m.releaseInfo ? String(m.releaseInfo) : undefined,
        });
      }
    } catch {
      // ignore catalog errors
    }
  }
  return matches;
}

async function resolveInputToShow(rawInput: string): Promise<{
  imdbId: string;
  mediaType: "series" | "movie";
  detectedSeason?: number;
} | null> {
  const input = decodeURIComponent(rawInput.trim());
  if (!input) return null;

  // 1. Kitsu ID (e.g. stremio:///detail/anime/kitsu:7160 or kitsu:7160)
  const kitsuMatch = input.match(/kitsu:(\d+)/i);
  if (kitsuMatch) {
    try {
      const res = await fetch(
        `https://anime-kitsu.strem.fun/meta/anime/kitsu:${kitsuMatch[1]}.json`,
        { signal: AbortSignal.timeout(8_000) }
      );
      if (res.ok) {
        const data = (await res.json()) as { meta?: { imdb_id?: string; type?: string } };
        if (data.meta?.imdb_id) {
          return {
            imdbId: data.meta.imdb_id,
            mediaType: data.meta.type === "movie" ? "movie" : "series",
          };
        }
      }
    } catch {
      // fall through
    }
  }

  // 2. Direct IMDb ID anywhere in link/text (web.stremio.com, stremio:///, imdb.com, or raw tt...)
  const ttMatch = input.match(/\b(tt\d{6,10})(?::(\d+):(\d+))?/i);
  if (ttMatch) {
    const imdbId = ttMatch[1].toLowerCase();
    const detectedSeason = ttMatch[2] ? Number(ttMatch[2]) : undefined;
    const isMovieHint = /\/movie\//i.test(input);
    const isSeriesHint = /\/series\//i.test(input) || Boolean(ttMatch[2]);
    let mediaType: "series" | "movie" = isMovieHint ? "movie" : "series";
    if (!isMovieHint && !isSeriesHint) {
      // Auto-detect via Cinemeta: check series first, fallback to movie if no episodes
      const sMeta = await getShowMeta("series", imdbId);
      if (sMeta.episodes.length === 0) {
        const mMeta = await getShowMeta("movie", imdbId);
        if (mMeta.name !== imdbId) mediaType = "movie";
      }
    }
    return { imdbId, mediaType, detectedSeason };
  }

  // 3. Stremio share links: https://www.strem.io/s/series/slug-2321542 or /s/movie/slug-12042730
  const shareMatch = input.match(/strem\.io\/s\/(series|movie)\/[^/?#]*?-(\d{5,10})(?:[/?#]|$)/i);
  if (shareMatch) {
    const mediaType = shareMatch[1].toLowerCase() === "movie" ? "movie" : "series";
    const digits = shareMatch[2].padStart(7, "0");
    return { imdbId: `tt${digits}`, mediaType };
  }

  // 4. Generic strem.io / web.stremio.com URL fallback: fetch page HTML and extract tt ID
  if (/^https?:\/\/[^/]*strem\.?io/i.test(input)) {
    try {
      const res = await fetch(input, {
        redirect: "follow",
        signal: AbortSignal.timeout(8_000),
      });
      const finalUrl = res.url;
      const html = await res.text();
      const m = (finalUrl + " " + html).match(/\b(tt\d{7,10})\b/);
      if (m) {
        const isMovie = /\/movie\//i.test(finalUrl) || /"type"\s*:\s*"movie"/i.test(html);
        return { imdbId: m[1], mediaType: isMovie ? "movie" : "series" };
      }
    } catch {
      // ignore
    }
  }

  return null;
}

app.get("/api/resolve", async (c) => {
  const input = (c.req.query("input") || "").trim();
  if (!input) return c.json({ resolved: null });
  const resolved = await resolveInputToShow(input);
  if (!resolved) return c.json({ resolved: null });
  const meta = await getShowMeta(resolved.mediaType, resolved.imdbId);
  const seasonMap = new Map<number, number>();
  for (const ep of meta.episodes) {
    seasonMap.set(ep.season, (seasonMap.get(ep.season) ?? 0) + 1);
  }
  const seasons = Array.from(seasonMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([season, episodeCount]) => ({ season, episodeCount }));
  return c.json({
    resolved: {
      id: meta.id,
      type: meta.type,
      name: meta.name,
      originalLang: meta.originalLang,
      totalEpisodes: meta.type === "movie" ? 1 : meta.episodes.length,
      seasons,
      detectedSeason: resolved.detectedSeason,
    },
  });
});

app.get("/api/search", async (c) => {
  const q = (c.req.query("q") || "").trim();
  if (!q) return c.json({ matches: [] });
  return c.json({ matches: await searchCinemeta(q) });
});

app.get("/api/meta/:type/:imdbId", async (c) => {
  const mediaType = c.req.param("type") === "movie" ? "movie" : "series";
  const imdbId = decodeURIComponent(c.req.param("imdbId"));
  const meta = await getShowMeta(mediaType, imdbId);
  const seasonMap = new Map<number, number>();
  for (const ep of meta.episodes) {
    seasonMap.set(ep.season, (seasonMap.get(ep.season) ?? 0) + 1);
  }
  const seasons = Array.from(seasonMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([season, episodeCount]) => ({ season, episodeCount }));
  return c.json({
    id: meta.id,
    type: meta.type,
    name: meta.name,
    originalLang: meta.originalLang,
    totalEpisodes: meta.type === "movie" ? 1 : meta.episodes.length,
    seasons,
  });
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
    const resolved = await resolveInputToShow(body.query.trim());
    if (resolved) {
      imdbId = resolved.imdbId;
      mediaType = mediaType || resolved.mediaType;
    } else {
      const matches = await searchCinemeta(body.query.trim());
      if (matches.length === 0) {
        return c.json({ error: `Nenhum título encontrado para "${body.query.trim()}".` }, 404);
      }
      imdbId = matches[0].id;
      mediaType = mediaType || matches[0].type;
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

app.post("/api/translate/episode", async (c) => {
  const body = await c.req.json<{
    mediaType?: string;
    videoId: string;
    filename?: string;
    prefetchSeason?: boolean;
  }>();
  if (!body?.videoId) {
    return c.json({ error: "videoId is required (e.g. tt2321542:1:1)" }, 400);
  }
  const mediaType = body.mediaType || (body.videoId.includes(":") ? "series" : "movie");
  try {
    const rec = await manager.ensureEpisode({
      mediaType,
      videoId: body.videoId,
      filenameHint: body.filename,
      triggerSeasonPrefetch: body.prefetchSeason ?? config.prefetchSeason,
    });
    return c.json({
      videoId: rec.video_id,
      showTitle: rec.show_title,
      sourceLang: rec.source_lang,
      sourceKind: rec.source_kind,
      syncOffset: rec.sync_offset,
      cueCount: rec.cue_count,
      durationMs: rec.duration_ms,
      targetLang: rec.target_lang,
    });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});

app.post("/api/translate/season", async (c) => {
  const body = await c.req.json<{
    imdbId: string;
    season: number;
    mediaType?: string;
  }>();
  if (!body?.imdbId || !body?.season) {
    return c.json({ error: "imdbId e season são obrigatórios." }, 400);
  }
  const seasonNum = Number(body.season);
  if (!Number.isInteger(seasonNum) || seasonNum < 1) {
    return c.json({ error: "Número de temporada inválido." }, 400);
  }
  const mediaType = body.mediaType || "series";
  try {
    const result = await manager.enqueueSeason(
      mediaType,
      `${body.imdbId}:${seasonNum}:0`,
      true
    );
    return c.json({ imdbId: body.imdbId, season: seasonNum, ...result });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

app.post("/api/jobs/cancel-all", (c) => {
  return c.json(manager.cancelAll());
});

app.post("/api/jobs/:videoId/cancel", (c) => {
  const videoId = decodeURIComponent(c.req.param("videoId"));
  return c.json({ videoId, ...manager.cancelJob(videoId) });
});

app.post("/api/jobs/:videoId/retry", (c) => {
  const videoId = decodeURIComponent(c.req.param("videoId"));
  const mediaType = c.req.query("type") || undefined;
  const queued = manager.retryJob(videoId, mediaType);
  return c.json({ videoId, queued });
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

// Graceful shutdown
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
  idleTimeout: 255, // allow long single-flight episode translation awaits on /srt/:id
});

console.log(
  `[server] Stremio Auto Subtitle Addon listening on http://${server.hostname}:${server.port}`
);
console.log(`[server] Install URL in Stremio: ${config.publicBaseUrl}/manifest.json`);
console.log(
  `[server] Model: ${config.opencodeProvider}/${config.opencodeModel} | Target: ${config.targetLang} (${config.stremioLangCode}) | DB: ${config.dbPath}`
);
