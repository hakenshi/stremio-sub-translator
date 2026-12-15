import { html } from "hono/html";
import type { FC } from "hono/jsx";
import type { AppConfig } from "../config";
import { LibraryView } from "./LibraryView";
import { QueueView } from "./QueueView";
import { QuickBar } from "./QuickBar";
import { SettingsView } from "./SettingsView";
import { Sidebar } from "./Sidebar";

interface AppProps {
  config: AppConfig;
}

const App: FC<AppProps> = ({ config }) => {
  const manifestUrl = `${config.publicBaseUrl}/manifest.json`;
  const stremioInstallUrl = manifestUrl.replace(/^https?:\/\//, "stremio://");

  return (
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
        data-concurrency={String(config.seasonConcurrency)}
        data-batch-size={String(config.maxCuesPerCall)}
      >
        <div class="shell">
          <Sidebar
            targetLang={config.targetLang}
            manifestUrl={manifestUrl}
            stremioInstallUrl={stremioInstallUrl}
          />
          <div class="workspace">
            <QuickBar />
            <div class="views-area">
              <QueueView concurrency={config.seasonConcurrency} />
              <LibraryView />
              <SettingsView />
            </div>
          </div>
        </div>
        <div class="toast" id="toast" role="status" />
        <script src="/public/app.js" defer />
      </body>
    </html>
  );
};

export function renderDashboard(config: AppConfig) {
  return html`<!doctype html>${<App config={config} />}`;
}
