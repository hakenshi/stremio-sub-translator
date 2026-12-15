const CINEMETA_BASE = "https://v3-cinemeta.strem.io";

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
    // keep raw input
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
