# stremio-sub-translator

A simple, automatic local Stremio subtitle addon that translates original-language subtitles into natural, **integral** Portuguese (or any target language) using **Hono**, **Bun**, **SQLite**, and **`@opencode-ai/sdk`** (defaulting to OpenCode's free `deepseek-v4.1-flash-free` model—no API keys or local GPU required).

Open a show in Stremio, pick the addon's subtitle, and watch. It translates the current episode in one full-context pass, caches it in SQLite, and automatically translates the rest of the season in the background with a shared series glossary.

## Features

- **Original-language first:** Detects the work's original language via Cinemeta (e.g., `jpn` for anime, `eng` for US/UK shows) and translates directly from original-language subtitles on OpenSubtitles v3—avoiding double-translation loss.
- **Underground / Torrent pack fallback:** When OpenSubtitles has no valid subtitle (classic tokusatsu/Super Sentai, obscure shows, OVAs), automatically extracts embedded `.ass`/`.srt` tracks directly from Stremio's local streaming server (`127.0.0.1:11470`) via `ffmpeg`.
- **Auto-sync & mismatch rejection:** Cross-correlates external subtitles against embedded tracks or video audio to reject mis-uploaded wrong-show subtitles and auto-correct timing offsets.
- **Integral, natural translation:** Sends the entire episode in one full-context call so dialogue stays natural, complete (zero omitting/summarizing), and consistent across the whole season via a persisted SQLite glossary.
- **Zero-config Stremio Addon:** Implements the Stremio subtitle addon protocol (`/manifest.json`, `/subtitles/...`, `/srt/...`) with instant SQLite caching and single-flight deduplication.

## Quick Start

### Option 1: Docker Compose

```bash
docker compose up -d --build
```

### Option 2: Run locally with Bun (no Docker needed)

Requires [Bun](https://bun.sh), [OpenCode CLI](https://opencode.ai), and `ffmpeg` (optional, for embedded MKV extraction & audio sync).

```bash
bun install
bun run start
```

### Install in Stremio (one-time)

1. Open **Stremio** → **Addons** → **+ Add Addon**.
2. Paste:
   ```
   http://localhost:3333/manifest.json
   ```
3. Click **Install**.
4. *(Optional)* In **Settings → Player → Subtitles**, set your preferred language to **Portuguese (Brazil)** so Stremio selects it automatically.

## Configuration

Copy `.env.example` to `.env` (or pass env vars to Docker Compose):

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3333` | HTTP port |
| `TARGET_LANG` | `pt-BR` | Target translation language (e.g. `pt-BR`, `es`, `fr`) |
| `STREMIO_LANG_CODE` | `pob` | 3-letter language code shown in Stremio (`pob`, `por`, `spa`, etc.) |
| `STRIP_HONORIFICS` | `true` | Adapt Japanese honorifics (`-san`, `-chan`, `-kun`, etc.) naturally instead of keeping suffixes |
| `OPENCODE_MODEL` | `opencode/deepseek-v4.1-flash-free` | OpenCode `provider/model` used for translation |
| `OPENCODE_SERVER_URL` | *(auto)* | Optional existing OpenCode server URL (otherwise spawned automatically) |
| `STREMIO_SERVER_URL` | `http://127.0.0.1:11470` | Local Stremio streaming server URL |
| `DB_PATH` | `./data/subtitles.db` | SQLite database file path |
| `PREFETCH_SEASON` | `true` | Automatically translate remaining episodes of the season in background |
| `SEASON_CONCURRENCY` | `2` | Number of background season episodes translated in parallel |

## REST API & Live Dashboard

- `GET /` — Live HTML dashboard (real-time queue, running timers, average duration, Cinemeta search, 1-click season trigger, and cached SQLite library)
- `GET /manifest.json` — Stremio addon manifest
- `GET /subtitles/:type/:id/:extra?` — Stremio subtitle endpoint
- `GET /srt/:videoId.srt` — Streams cached or on-demand translated UTF-8 `.srt`
- `GET /api/health` — Health check & active config
- `GET /api/status` — Queue summary, job statuses with `started_at`/`duration_ms`, and cached subtitles
- `GET /api/search?q=<title>` — Search Cinemeta for IMDb IDs
- `GET /api/meta/:type/:imdbId` — Get show metadata and validated list of available seasons/episodes
- `POST /api/translate/show` — Translate an entire series/movie or validated season with 1 call (`{ "query": "Moral Orel" }` or `{ "imdbId": "tt0476922", "season": "all" }`)
- `POST /api/translate/episode` — Manually trigger `{ "videoId": "tt2321542:1:1", "mediaType": "series" }`
- `POST /api/translate/season` — Manually enqueue a validated season `{ "imdbId": "tt2321542", "season": 1 }`
- `POST /api/jobs/:videoId/cancel` — Cancel a queued or actively running translation (interrupting OpenCode immediately)
- `POST /api/jobs/cancel-all` — Cancel all queued and running translations
- `POST /api/jobs/:videoId/retry` — Retry a failed or cancelled episode
- `DELETE /api/jobs` — Clear finished/errored/cancelled job history
- `DELETE /api/subtitles/:videoId` — Remove a cached subtitle to re-translate
