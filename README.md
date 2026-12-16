# stremio-sub-translator

This project was vibe coded. All tho i looked at code, it may have some nonsense i didn't catch.
I made this for myself, i do not endorse the use of it.

A local Stremio subtitle addon & web dashboard that translates original-language subtitles into natural, **integral** Portuguese (or any target language) using **Bun**, **Hono** (`hono/jsx/dom` + `hono/css`), **Drizzle ORM + `drizzle-zod`** (on `bun:sqlite`), **BullMQ + Redis**, and pluggable LLM backends (**OpenCode** or **Pi AI** across 44+ providers).

Paste a Stremio link or search a show to translate full seasons, or play directly in Stremio. Translated subtitles are cached in SQLite with a shared per-series glossary.

## Stack

- **Runtime:** 100% Bun APIs (`bun:sqlite`, `Bun.serve`, `Bun.spawn`, `Bun.file`) — zero `node:*` imports.
- **HTTP & UI:** Hono + `hono/jsx/dom` + `hono/jsx/dom/css` (`<style id="hono-css">`), Lucide icons, `date-fns`.
- **Database & Validation:** Drizzle ORM (`drizzle-orm/bun-sqlite`) + `drizzle-zod` + Zod + `@hono/zod-validator`.
- **Queue:** BullMQ backed by Redis (`docker-compose.yml` includes `redis:7-alpine`).
- **Translation Backends:**
  - **OpenCode (`@opencode-ai/sdk`):** Uses your local OpenCode CLI & free/configured models.
  - **Pi AI (`@earendil-works/pi-ai`):** Unified SDK supporting OpenAI, Anthropic, Google, OpenRouter, DeepSeek, Groq, Ollama/LM Studio (`openai-compatible` custom `baseUrl`), and 40+ other providers. API keys are configured in the Settings UI and stored locally in SQLite.
  - **Reasoning & Temperature:** Configurable reasoning effort (`off`, `minimal`, `low`, `medium`, `high`) and optional temperature.
  - **Untranslated-line guard:** Automatically detects batches where the model echoed original CJK/source lines untranslated and retries them in recovery passes.

## Quick Start

### Option 1: Docker Compose (App + Redis)

```bash
docker compose up -d --build
```

### Option 2: Run locally with Bun + Redis in Docker

Requires [Bun](https://bun.sh), Docker (for Redis), and `ffmpeg` (optional, for embedded MKV extraction via Torrentio/Stremio).

```bash
docker compose up -d redis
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
4. *(Optional)* In **Settings → Player → Subtitles**, set your preferred language to **Portuguese (Brazil)**.

## Configuration

Most settings (backend, provider, model, API key, base URL, reasoning effort, temperature, concurrency, batch size, target language) are editable directly in the **Settings** tab at `http://localhost:3333` and persisted in SQLite without restarting.

Environment variables (see `.env.example`) provide startup defaults:

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3333` | HTTP port |
| `REDIS_URL` | `redis://127.0.0.1:6379` | Redis connection URL for BullMQ |
| `LLM_BACKEND` | `opencode` | Default backend (`opencode` or `piai`) |
| `OPENCODE_MODEL` | `opencode/deepseek-v4.1-flash-free` | Default OpenCode `provider/model` |
| `TARGET_LANG` | `pt-BR` | Target translation language |
| `STREMIO_LANG_CODE` | `pob` | 3-letter language code exposed to Stremio |
| `SEASON_CONCURRENCY` | `4` | Parallel BullMQ episode workers |
| `MAX_CUES_PER_CALL` | `160` | Subtitle cues per LLM request |
| `STREMIO_SERVER_URL` | `http://127.0.0.1:11470` | Local Stremio streaming server (Torrentio MKV fallback) |
| `DB_PATH` | `./data/subtitles.db` | SQLite database file path |

## Key Endpoints

- `GET /` — Dashboard (Library poster grid, Cinema Show view with Cinemeta metadata & `.srt` preview, live Queue/Console, Settings)
- `GET /manifest.json`, `GET /subtitles/:type/:id/:extra?`, `GET /srt/:videoId.srt` — Stremio subtitle addon protocol
- `GET /api/health`, `GET /api/status` — Health, active config, Drizzle DB state, and BullMQ queue counts
- `GET /api/providers`, `GET /api/providers/:provider/models` — Available OpenCode models and Pi AI providers/models
- `GET /api/settings`, `PUT /api/settings` — Read/update persisted settings (Zod-validated, API keys masked on read)
- `POST /api/translate/show`, `POST /api/translate/season`, `POST /api/translate/episode` — Enqueue translations in BullMQ
- `POST /api/jobs/:videoId/cancel`, `POST /api/jobs/cancel-all`, `POST /api/jobs/:videoId/retry`, `DELETE /api/jobs` — Queue management
- `DELETE /api/subtitles/:videoId` — Remove a cached subtitle to re-translate
