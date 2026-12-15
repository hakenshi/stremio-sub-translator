/** @jsxImportSource hono/jsx */
import { html } from "hono/html";
import type { AppConfig } from "../config";

export function renderDocument(config: AppConfig) {
  const manifestUrl = `${config.publicBaseUrl}/manifest.json`;

  const doc = (
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Cabine de Legendas</title>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link rel="stylesheet" href="/public/styles.css" />
      </head>
      <body
        data-target-lang={config.targetLang}
        data-manifest-url={manifestUrl}
        data-concurrency={String(config.seasonConcurrency)}
        data-batch-size={String(config.maxCuesPerCall)}
      >
        <div id="root" />
        <script type="module" src="/public/app.js" />
      </body>
    </html>
  );

  return html`<!doctype html>${doc}`;
}
