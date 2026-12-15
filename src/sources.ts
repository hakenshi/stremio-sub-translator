import { Cue, parseSubtitleAuto, parseVideoId } from "./parser";
import { applyShift, computeSubtitleSync } from "./sync";

const CINEMETA_BASE = "https://v3-cinemeta.strem.io";
const OPENSUBS_V3_BASE = "https://opensubtitles-v3.strem.io";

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
  country: string;
  genres: string[];
  originalLang: string;
  episodes: Array<{ id: string; season: number; episode: number; title?: string }>;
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
      title: v.title ? String(v.title) : undefined,
    }));

  const meta: ShowMeta = {
    id: imdbId,
    type: mt,
    name: String(m.name ?? imdbId),
    country,
    genres,
    originalLang: guessOriginalLang(country, genres),
    episodes,
  };
  metaCache.set(key, meta);
  return meta;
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

async function probeTracks(streamUrl: string): Promise<ProbeTrack[]> {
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
  const out = await new Response(proc.stdout).text();
  const code = await proc.exited;
  if (code !== 0) return [];
  const data = JSON.parse(out) as { streams?: ProbeTrack[] };
  return data.streams ?? [];
}

export async function extractEmbeddedSubtitle(
  streamUrl: string,
  preferLang?: string,
  timeoutMs = 120_000
): Promise<{ cues: Cue[]; lang: string } | null> {
  const tracks = await probeTracks(streamUrl);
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
  const timer = setTimeout(() => {
    try {
      proc.kill();
    } catch {}
  }, timeoutMs);
  const raw = await new Response(proc.stdout).text();
  const code = await proc.exited;
  clearTimeout(timer);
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
  onLog?: (msg: string) => void;
}): Promise<ResolvedSource> {
  const log = opts.onLog ?? (() => {});
  const { imdbId } = parseVideoId(opts.videoId);
  log("Buscando metadados no Cinemeta...");
  const meta = await getShowMeta(opts.mediaType, imdbId);
  log(`Título: ${meta.name} (idioma original estimado: ${meta.originalLang})`);

  // 1. Fetch OpenSubtitles candidates, prioritizing the original language of the work
  log("Consultando OpenSubtitles v3...");
  const allSubs = await fetchOpenSubtitles(opts.mediaType, opts.videoId, opts.filenameHint);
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

  // 2. Fallback: Embedded subtitle directly from Stremio local MKV stream (essential for underground/Super Sentai)
  if (stremioFile) {
    log("Nenhuma legenda externa válida; extraindo faixa embutida do MKV via ffmpeg...");
    if (!embeddedRef) {
      embeddedRef = await extractEmbeddedSubtitle(stremioFile.url, meta.originalLang);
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

  throw new Error(
    `Nenhuma legenda em ${meta.originalLang}/eng encontrada para ${opts.videoId} (${meta.name}) no OpenSubtitles nem no Stremio local.`
  );
}
