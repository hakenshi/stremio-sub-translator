import { Hono } from "hono";
import { cors } from "hono/cors";
import { serveStatic } from "hono/serve-static";
import { hydrateConfig, loadConfig } from "./config";
import { SubtitleDB } from "./db";
import { TranslationManager } from "./queue";
import { createApiRoutes } from "./routes/api";
import { createStremioRoutes } from "./routes/stremio";
import { OpenCodeTranslator } from "./translator";
import { renderDocument } from "./views/Document";

const config = loadConfig();
const db = new SubtitleDB(config.dbPath);
hydrateConfig(config, db.getAllSettings());

const translator = new OpenCodeTranslator(config);
const manager = new TranslationManager(config, db, translator);

const app = new Hono()
  .use(
    "*",
    cors({
      origin: "*",
      allowMethods: ["GET", "POST", "PUT", "DELETE", "HEAD", "OPTIONS"],
      allowHeaders: ["*"],
    })
  )
  .use(
    "/public/*",
    serveStatic({
      root: "./",
      getContent: async (path) => {
        const file = Bun.file(path);
        return (await file.exists()) ? file.stream() : null;
      },
    })
  )
  .get("/", (c) => c.html(renderDocument(config)))
  .route("/", createStremioRoutes(config, manager))
  .route("/api", createApiRoutes(config, db, manager));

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
console.log(
  `[server] Model: ${config.opencodeProvider}/${config.opencodeModel} | Target: ${config.targetLang} (${config.stremioLangCode})`
);
