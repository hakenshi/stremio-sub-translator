import { Cue, parseSubtitleAuto, parseVideoId } from "./parser";
import { applyShift, computeSubtitleSync } from "./sync";

const CINEMETA_BASE = "https://v3-cinemeta.strem.io";
const OPENSUBS_V3_BASE = "https://opensubtitles-v3.strem.io";
const TORRENTIO_BASE = "https://torrentio.strem.fun";

const DEFAULT_TRACKERS = [
  "tracker:udp://tracker.opentrackr.org:1337/announce",
  "tracker:udp://open.stealth.si:80/announce",
  "tracker:udp://open.demonii.com:1337/announce",
  "tracker:udp://tracker.torrent.eu.org:451/announce",
  "tracker:udp://exodus.desync.com:6969/announce",
  "tracker:udp://tracker.qu.ax:6969/announce",
  "tracker:http://nyaa.tracker.wf:7777/announce",
];

export interface TorrentioCandidate {
  infoHash: string;
  fileIdx: number;
  filename: string;
  title: string;
  name: string;
  seeds: number;
  sizeMB: number | null;
  isMkv: boolean;
  is1080p: boolean;
  sources: string[];
}

const COUNTRY_TO_LANG: Record<string, string> = {
  japan: "jpn",
  "south korea": "kor",
  korea: "kor",
  china: "zho",
  taiwan: "zho",
  france: "fre",
  germany: "ger",
  spain: "spa",
  mexico: "spa",
  italy: "ita",
  "united states": "eng",
  usa: "eng",
  "united kingdom": "eng",
  uk: "eng",
  canada: "eng",
  australia: "eng",
  russia: "rus",
  brazil: "pob",
  portugal: "por",
};

export interface ShowMeta {
  id: string;
  type: string;
  name: string;
  year?: string;
  description?: string;
  country: string;
  genres: string[];
  originalLang: string;
  episodes: Array<{
    id: string;
    season: number;
    episode: number;
    title?: string;
    thumbnail?: string;
  }>;
}

export interface OpenSubEntry {
  id: string;
  lang: string;
  url: string;
  subtitleFileName?: string;
  movieReleaseName?: string;
}

export interface ResolvedSource {
  cues: Cue[];
  sourceLang: string;
  sourceKind: "opensubtitles" | "embedded";
  syncOffset: number;
  showTitle: string;
  originalLang: string;
}

const metaCache = new Map<string, ShowMeta>();

export function guessOriginalLang(country: string, genres: string[]): string {
  const c = (country || "").toLowerCase();
  for (const [k, lang] of Object.entries(COUNTRY_TO_LANG)) {
    if (c.includes(k)) return lang;
  }
  if (genres.some((g) => g.toLowerCase() === "anime")) return "jpn";
  return "eng";
}

export async function getShowMeta(mediaType: string, imdbId: string): Promise<ShowMeta> {
  const key = `${mediaType}:${imdbId}`;
  const cached = metaCache.get(key);
  if (cached) return cached;

  const mt = mediaType === "movie" ? "movie" : "series";
  const res = await fetch(`${CINEMETA_BASE}/meta/${mt}/${encodeURIComponent(imdbId)}.json`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    return {
      id: imdbId,
      type: mt,
      name: imdbId,
      country: "",
      genres: [],
      originalLang: "eng",
      episodes: [],
    };
  }
  const data = (await res.json()) as { meta?: Record<string, any> };
  const m = data.meta ?? {};
  const country = String(m.country ?? "");
  const genres: string[] = Array.isArray(m.genres) ? m.genres.map(String) : [];
  const videos: Array<Record<string, any>> = Array.isArray(m.videos) ? m.videos : [];
  const episodes = videos
    .filter((v) => typeof v.season === "number" && typeof v.episode === "number" && v.season > 0)
    .map((v) => ({
      id: String(v.id ?? `${imdbId}:${v.season}:${v.episode}`),
      season: Number(v.season),
      episode: Number(v.episode),
      title: v.name ? String(v.name) : v.title ? String(v.title) : undefined,
      thumbnail: v.thumbnail ? String(v.thumbnail) : undefined,
    }));

  const meta: ShowMeta = {
    id: imdbId,
    type: mt,
    name: String(m.name ?? imdbId),
    year: m.releaseInfo ? String(m.releaseInfo) : undefined,
    description: m.description ? String(m.description) : undefined,
    country,
    genres,
    originalLang: guessOriginalLang(country, genres),
    episodes,
  };
  metaCache.set(key, meta);
  return meta;
}

export function summarizeShowMeta(meta: ShowMeta, detectedSeason?: number) {
  const seasonMap = new Map<number, number>();
  for (const ep of meta.episodes) {
    seasonMap.set(ep.season, (seasonMap.get(ep.season) ?? 0) + 1);
  }
  const seasons = Array.from(seasonMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([season, episodeCount]) => ({ season, episodeCount }));

  return {
    id: meta.id,
    type: meta.type,
    name: meta.name,
    originalLang: meta.originalLang,
    totalEpisodes: meta.type === "movie" ? 1 : meta.episodes.length,
    seasons,
    ...(detectedSeason !== undefined ? { detectedSeason } : {}),
  };
}

export async function searchCinemeta(query: string) {
  const matches: Array<{ id: string; type: string; name: string; year?: string }> = [];
  for (const mt of ["series", "movie"]) {
    try {
      const res = await fetch(
        `${CINEMETA_BASE}/catalog/${mt}/top/search=${encodeURIComponent(query)}.json`,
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

export async function resolveInputToShow(
  rawInput: string,
  hintType?: string
): Promise<{ imdbId: string; mediaType: "series" | "movie"; detectedSeason?: number } | null> {
  let input = rawInput.trim();
  try {
    input = decodeURIComponent(input);
  } catch {
    // keep raw input if malformed percent-encoding
  }
  if (!input) return null;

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

  const ttMatch = input.match(/\b(tt\d{6,10})(?::(\d+):(\d+))?/i);
  if (ttMatch) {
    const imdbId = ttMatch[1].toLowerCase();
    const detectedSeason = ttMatch[2] ? Number(ttMatch[2]) : undefined;
    const isMovieHint = hintType === "movie" || /\/movie\//i.test(input);
    const isSeriesHint = hintType === "series" || /\/series\//i.test(input) || Boolean(ttMatch[2]);
    let mediaType: "series" | "movie" = isMovieHint ? "movie" : "series";
    if (!isMovieHint && !isSeriesHint) {
      const sMeta = await getShowMeta("series", imdbId);
      if (sMeta.episodes.length === 0) {
        const mMeta = await getShowMeta("movie", imdbId);
        if (mMeta.name !== imdbId) mediaType = "movie";
      }
    }
    return { imdbId, mediaType, detectedSeason };
  }

  const shareMatch = input.match(/strem\.io\/s\/(series|movie)\/[^/?#]*?-(\d{5,10})(?:[/?#]|$)/i);
  if (shareMatch) {
    return {
      imdbId: `tt${shareMatch[2].padStart(7, "0")}`,
      mediaType: shareMatch[1].toLowerCase() === "movie" ? "movie" : "series",
    };
  }

  if (/^https?:\/\/[^/]*strem\.?io/i.test(input)) {
    try {
      const res = await fetch(input, { redirect: "follow", signal: AbortSignal.timeout(8_000) });
      const html = await res.text();
      const m = `${res.url} ${html}`.match(/\b(tt\d{7,10})\b/);
      if (m) {
        const isMovie = /\/movie\//i.test(res.url) || /"type"\s*:\s*"movie"/i.test(html);
        return { imdbId: m[1], mediaType: isMovie ? "movie" : "series" };
      }
    } catch {
      // ignore
    }
  }

  return null;
}

export async function fetchOpenSubtitles(
  mediaType: string,
  videoId: string,
  filename?: string
): Promise<OpenSubEntry[]> {
  const mt = mediaType === "movie" ? "movie" : "series";
  const vidEnc = encodeURIComponent(videoId);
  const url = filename
    ? `${OPENSUBS_V3_BASE}/subtitles/${mt}/${vidEnc}/filename=${encodeURIComponent(filename)}.json`
    : `${OPENSUBS_V3_BASE}/subtitles/${mt}/${vidEnc}.json`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { subtitles?: OpenSubEntry[] };
    return Array.isArray(data.subtitles) ? data.subtitles.filter((s) => Boolean(s?.url)) : [];
  } catch {
    return [];
  }
}

function extractSeFromFilename(name: string): { season: number; episode: number } | null {
  let m = name.match(/[sS](\d{1,2})\s*[eE](\d{1,3})/);
  if (m) return { season: Number(m[1]), episode: Number(m[2]) };
  m = name.match(/[sS](\d{1,2})\s*[-_.\s]+\s*(\d{1,3})\b/);
  if (m) return { season: Number(m[1]), episode: Number(m[2]) };
  return null;
}

export async function findStremioStreamUrl(
  stremioServerUrl: string,
  videoId: string,
  filenameHint?: string
): Promise<{ url: string; filename: string } | null> {
  try {
    const res = await fetch(`${stremioServerUrl}/stats.json`, {
      signal: AbortSignal.timeout(3_000),
    });
    if (!res.ok) return null;
    const stats = (await res.json()) as Record<
      string,
      { name?: string; files?: Array<{ name?: string; length?: number }> }
    >;

    const { season, episode } = parseVideoId(videoId);

    // 1. Exact filename match first
    if (filenameHint) {
      for (const [hash, info] of Object.entries(stats)) {
        const files = info.files ?? [];
        for (let i = 0; i < files.length; i++) {
          const fn = files[i].name ?? "";
          if (fn === filenameHint || fn.toLowerCase() === filenameHint.toLowerCase()) {
            return { url: `${stremioServerUrl}/${hash}/${i}`, filename: fn };
          }
        }
      }
    }

    // 2. Match by SxxExx across active torrents (prefer non-extra video files)
    if (season !== null && episode !== null) {
      for (const [hash, info] of Object.entries(stats)) {
        const files = info.files ?? [];
        for (let i = 0; i < files.length; i++) {
          const fn = files[i].name ?? "";
          if (!/\.(mkv|mp4|webm)$/i.test(fn)) continue;
          const se = extractSeFromFilename(fn);
          if (se && se.season === season && se.episode === episode) {
            return { url: `${stremioServerUrl}/${hash}/${i}`, filename: fn };
          }
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

interface ProbeTrack {
  index: number;
  codec_type: string;
  codec_name: string;
  tags?: { language?: string; title?: string };
}

export async function fetchTorrentioStreams(
  mediaType: string,
  videoId: string
): Promise<TorrentioCandidate[]> {
  const mt = mediaType === "movie" ? "movie" : "series";
  const url = `${TORRENTIO_BASE}/stream/${mt}/${encodeURIComponent(videoId)}.json`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { streams?: Array<Record<string, any>> };
    const out: TorrentioCandidate[] = [];
    for (const s of data.streams ?? []) {
      const infoHash = typeof s.infoHash === "string" ? s.infoHash.toLowerCase() : "";
      if (!infoHash) continue;
      const title = String(s.title ?? s.description ?? "");
      const name = String(s.name ?? "");
      const bh = (s.behaviorHints ?? {}) as Record<string, any>;
      const filename = String(bh.filename ?? title.split("\n")[0] ?? "");
      const seedsMatch = title.match(/👤\s*(\d+)/);
      const seeds = seedsMatch ? Number(seedsMatch[1]) : 0;
      const sizeMatch = title.match(/💾\s*([\d.]+)\s*(GB|MB|KB)/i);
      let sizeMB: number | null = null;
      if (sizeMatch) {
        const val = Number(sizeMatch[1]);
        const unit = sizeMatch[2].toUpperCase();
        sizeMB = unit === "GB" ? val * 1024 : unit === "KB" ? val / 1024 : val;
      }
      const rawSources: string[] = Array.isArray(s.sources) ? s.sources.map(String) : [];
      const sources = Array.from(new Set([...rawSources, `dht:${infoHash}`, ...DEFAULT_TRACKERS]));
      out.push({
        infoHash,
        fileIdx: typeof s.fileIdx === "number" ? s.fileIdx : 0,
        filename,
        title,
        name,
        seeds,
        sizeMB,
        isMkv: /\.mkv$/i.test(filename),
        is1080p: /1080p/i.test(`${name} ${title} ${filename}`),
        sources,
      });
    }
    // Primary sort: most seeds descending (1080p tiebreak)
    out.sort((a, b) => {
      if (b.seeds !== a.seeds) return b.seeds - a.seeds;
      if (a.is1080p !== b.is1080p) return a.is1080p ? -1 : 1;
      return (a.sizeMB ?? 99999) - (b.sizeMB ?? 99999);
    });
    return out;
  } catch {
    return [];
  }
}

async function ensureTorrentInStremio(
  stremioServerUrl: string,
  cand: TorrentioCandidate
): Promise<boolean> {
  try {
    const res = await fetch(`${stremioServerUrl}/${cand.infoHash}/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        torrent: { infoHash: cand.infoHash },
        peerSearch: {
          sources: cand.sources,
          min: 40,
          max: 200,
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function probeTracks(streamUrl: string, timeoutMs = 20_000, signal?: AbortSignal): Promise<ProbeTrack[]> {
  if (signal?.aborted) return [];
  const proc = Bun.spawn(
    [
      "ffprobe",
      "-v",
      "error",
      "-show_entries",
      "stream=index,codec_type,codec_name:stream_tags=language,title",
      "-of",
      "json",
      streamUrl,
    ],
    { stdout: "pipe", stderr: "pipe" }
  );
  const killProc = () => {
    try {
      proc.kill();
    } catch {}
  };
  const timer = setTimeout(killProc, timeoutMs);
  signal?.addEventListener("abort", killProc, { once: true });
  const out = await new Response(proc.stdout).text();
  const code = await proc.exited;
  clearTimeout(timer);
  signal?.removeEventListener("abort", killProc);
  if (code !== 0 || !out.trim()) return [];
  try {
    const data = JSON.parse(out) as { streams?: ProbeTrack[] };
    return data.streams ?? [];
  } catch {
    return [];
  }
}

export async function extractEmbeddedSubtitle(
  streamUrl: string,
  preferLang?: string,
  timeoutMs = 180_000,
  signal?: AbortSignal
): Promise<{ cues: Cue[]; lang: string } | null> {
  if (signal?.aborted) return null;
  const tracks = await probeTracks(streamUrl, Math.min(25_000, timeoutMs), signal);
  const textCodecs = new Set(["ass", "ssa", "subrip", "srt", "webvtt", "mov_text"]);

  const candidates = tracks
    .filter((t) => t.codec_type === "subtitle" && textCodecs.has((t.codec_name || "").toLowerCase()))
    .map((t) => {
      const lang = (t.tags?.language ?? "eng").toLowerCase();
      const title = (t.tags?.title ?? "").toLowerCase();
      let score = 0;
      if (preferLang && lang === preferLang.toLowerCase()) score += 50;
      else if (lang === "eng" || lang === "en") score += 30;
      if (title.includes("full") || title.includes("dialogue")) score += 40;
      if (title.includes("sign") || title.includes("song") || title.includes("forced")) score -= 60;
      if (t.codec_name === "ass" || t.codec_name === "ssa") score += 5;
      return { score, track: t, lang };
    })
    .sort((a, b) => b.score - a.score);

  if (candidates.length === 0) return null;
  const best = candidates[0];
  const codec = best.track.codec_name.toLowerCase();
  const outFmt = codec === "ass" || codec === "ssa" ? "ass" : "srt";

  const proc = Bun.spawn(
    [
      "ffmpeg",
      "-v",
      "error",
      "-i",
      streamUrl,
      "-map",
      `0:${best.track.index}`,
      "-f",
      outFmt,
      "pipe:1",
    ],
    { stdout: "pipe", stderr: "pipe" }
  );
  const killProc = () => {
    try {
      proc.kill();
    } catch {}
  };
  const timer = setTimeout(killProc, timeoutMs);
  signal?.addEventListener("abort", killProc, { once: true });
  const raw = await new Response(proc.stdout).text();
  const code = await proc.exited;
  clearTimeout(timer);
  signal?.removeEventListener("abort", killProc);
  if (code !== 0 || !raw.trim()) return null;

  const cues = parseSubtitleAuto(raw);
  if (cues.length < 5) return null;
  return { cues, lang: best.lang };
}

export async function resolveBestSource(opts: {
  mediaType: string;
  videoId: string;
  filenameHint?: string;
  stremioServerUrl: string;
  skipLocalSyncCheck?: boolean;
  signal?: AbortSignal;
  onLog?: (msg: string) => void;
}): Promise<ResolvedSource> {
  const log = opts.onLog ?? (() => {});
  const { imdbId } = parseVideoId(opts.videoId);
  log("Buscando metadados no Cinemeta...");
  const meta = await getShowMeta(opts.mediaType, imdbId);
  log(`Título: ${meta.name} (idioma original estimado: ${meta.originalLang})`);

  // Fetch Torrentio top-seeded streams to guide OpenSubtitles release matching & enable MKV fallback
  let torrentioStreams: TorrentioCandidate[] = [];
  let effectiveFilename = opts.filenameHint;
  if (!effectiveFilename) {
    torrentioStreams = await fetchTorrentioStreams(opts.mediaType, opts.videoId);
    if (torrentioStreams.length > 0) {
      const top = torrentioStreams[0];
      effectiveFilename = top.filename || undefined;
      log(
        `Torrentio: ${torrentioStreams.length} fontes (top: ${top.seeds} seeds · ${top.sizeMB ? `${Math.round(top.sizeMB)} MB` : "?"} · ${top.filename})`
      );
    }
  }

  // 1. Fetch OpenSubtitles candidates, prioritizing the original language of the work
  log("Consultando OpenSubtitles v3...");
  const allSubs = await fetchOpenSubtitles(opts.mediaType, opts.videoId, effectiveFilename);
  const langPriority = (lang: string): number => {
    const l = lang.toLowerCase();
    if (l === meta.originalLang) return 0;
    if (l === "eng" || l === "en") return 1;
    return 99;
  };
  const rankedExternal = allSubs
    .filter((s) => langPriority(s.lang) < 10)
    .sort((a, b) => langPriority(a.lang) - langPriority(b.lang));
  log(`OpenSubtitles: ${allSubs.length} encontradas (${rankedExternal.length} em ${meta.originalLang}/eng)`);

  // Check if Stremio local stream is reachable for sync verification or embedded fallback
  const stremioFile = await findStremioStreamUrl(
    opts.stremioServerUrl,
    opts.videoId,
    opts.filenameHint
  );
  if (stremioFile) {
    log(`Stream local detectado no Stremio: ${stremioFile.filename}`);
  }

  let embeddedRef: { cues: Cue[]; lang: string } | null = null;
  let audioRef: Float32Array | null = null;

  // Try external candidates (original language first)
  for (const cand of rankedExternal) {
    try {
      log(`Baixando legenda externa (${cand.lang}): ${cand.subtitleFileName || cand.id}`);
      const res = await fetch(cand.url, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) {
        log(`Falha ao baixar ${cand.id}: servidor retornou HTTP ${res.status} (arquivo indisponível/bloqueado)`);
        continue;
      }
      const raw = await res.text();
      const cues = parseSubtitleAuto(raw);
      if (cues.length < 15) {
        log(`Legenda ${cand.id} descartada (${cues.length} falas — muito curta)`);
        continue;
      }

      let syncOffset = 0;
      if (stremioFile && !opts.skipLocalSyncCheck) {
        // Fast sync check (max 8s) only when MKV is already cached in Stremio
        log("Conferindo sincronia contra a faixa embutida do vídeo...");
        if (!embeddedRef) {
          embeddedRef = await extractEmbeddedSubtitle(stremioFile.url, meta.originalLang, 8_000);
        }
        if (embeddedRef) {
          const sync = computeSubtitleSync(cues, embeddedRef.cues);
          if (sync.likelyMismatch) {
            log(`Descartada: legenda ${cand.id} não bate com o vídeo (corr=${sync.correlation})`);
            console.warn(
              `[sources] Rejecting mismatched external sub ${cand.id} (${cand.lang}) corr=${sync.correlation}`
            );
            continue;
          }
          if (Math.abs(sync.driftSeconds) <= 1.2) {
            syncOffset = sync.shiftSeconds;
            log(`Sincronia validada (corr=${sync.correlation}, ajuste=${syncOffset >= 0 ? "+" : ""}${syncOffset}s)`);
          } else {
            log(`Drift alto (${sync.driftSeconds}s) — preferindo legenda embutida do vídeo`);
            console.warn(
              `[sources] External sub ${cand.id} has drift=${sync.driftSeconds}s; preferring embedded`
            );
            continue;
          }
        } else if (embeddedRef === null && !audioRef) {
          log("Vídeo ainda não está em cache local; seguindo sem checagem de sync");
        }
      }

      const finalCues = syncOffset !== 0 ? applyShift(cues, syncOffset) : cues;
      log(`Fonte selecionada: OpenSubtitles (${cand.lang}), ${finalCues.length} falas`);
      return {
        cues: finalCues,
        sourceLang: cand.lang,
        sourceKind: "opensubtitles",
        syncOffset,
        showTitle: meta.name,
        originalLang: meta.originalLang,
      };
    } catch (err) {
      log(`Erro ao baixar legenda ${cand.id}: ${err instanceof Error ? err.message : String(err)}`);
      console.warn(`[sources] Failed fetching external sub ${cand.id}:`, err);
    }
  }

  // 2. Fallback A: Embedded subtitle from an already-loaded Stremio local MKV stream
  if (stremioFile && !opts.signal?.aborted) {
    log("Nenhuma legenda externa válida; extraindo faixa embutida do MKV já aberto no Stremio...");
    if (!embeddedRef) {
      embeddedRef = await extractEmbeddedSubtitle(
        stremioFile.url,
        meta.originalLang,
        180_000,
        opts.signal
      );
    }
    if (embeddedRef && embeddedRef.cues.length >= 5) {
      log(`Faixa embutida extraída (${embeddedRef.lang}): ${embeddedRef.cues.length} falas`);
      return {
        cues: embeddedRef.cues,
        sourceLang: embeddedRef.lang,
        sourceKind: "embedded",
        syncOffset: 0,
        showTitle: meta.name,
        originalLang: meta.originalLang,
      };
    }
  }

  // 3. Fallback B: Pull top-seeded Torrentio stream through Stremio's local engine and extract embedded MKV subs
  if (!opts.signal?.aborted) {
    if (torrentioStreams.length === 0) {
      torrentioStreams = await fetchTorrentioStreams(opts.mediaType, opts.videoId);
    }
    // Prefer reasonable-sized seeded streams (most seeds first, preferring MKV for embedded text subs)
    const viable = torrentioStreams
      .filter((t) => t.seeds > 0 && (t.sizeMB === null || t.sizeMB <= 4500))
      .sort((a, b) => {
        // Rank primarily by seeds, with a gentle MKV preference for embedded subtitle tracks
        const score = (t: TorrentioCandidate) =>
          t.seeds * (t.isMkv ? 1.35 : 1.0) * (t.is1080p ? 1.1 : 1.0) * (t.sizeMB && t.sizeMB > 2200 ? 0.65 : 1.0);
        return score(b) - score(a);
      })
      .slice(0, 4);

    if (viable.length > 0) {
      log(`Fallback Torrentio: testando até ${viable.length} torrents com mais seeds via Stremio local...`);
      for (const cand of viable) {
        if (opts.signal?.aborted) throw new Error("CANCELLED");
        const sizeStr = cand.sizeMB ? `${Math.round(cand.sizeMB)} MB` : "?";
        log(`Abrindo torrent (${cand.seeds} seeds, ${sizeStr}): ${cand.filename}`);
        const ok = await ensureTorrentInStremio(opts.stremioServerUrl, cand);
        if (!ok) {
          log(`Servidor local do Stremio indisponível em ${opts.stremioServerUrl}`);
          break;
        }
        const streamUrl = `${opts.stremioServerUrl}/${cand.infoHash}/${cand.fileIdx}`;
        const extracted = await extractEmbeddedSubtitle(
          streamUrl,
          meta.originalLang,
          240_000,
          opts.signal
        );
        if (extracted && extracted.cues.length >= 5) {
          log(
            `Legenda embutida extraída do Torrentio (${extracted.lang}): ${extracted.cues.length} falas`
          );
          return {
            cues: extracted.cues,
            sourceLang: extracted.lang,
            sourceKind: "embedded",
            syncOffset: 0,
            showTitle: meta.name,
            originalLang: meta.originalLang,
          };
        }
        log(`Sem legenda de texto embutida em ${cand.filename} — tentando próximo...`);
      }
    }
  }

  throw new Error(
    `Nenhuma legenda em ${meta.originalLang}/eng encontrada para ${opts.videoId} (${meta.name}) no OpenSubtitles nem nos torrents do Torrentio.`
  );
}
