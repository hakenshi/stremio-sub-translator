import { parseVideoId } from "../parser";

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

function extractSeFromFilename(name: string): { season: number; episode: number } | null {
  const m =
    name.match(/[sS](\d{1,2})\s*[eE](\d{1,3})/) ??
    name.match(/[sS](\d{1,2})\s*[-_.\s]+\s*(\d{1,3})\b/);
  return m ? { season: Number(m[1]), episode: Number(m[2]) } : null;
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

    if (filenameHint) {
      const targetLower = filenameHint.toLowerCase();
      for (const [hash, info] of Object.entries(stats)) {
        for (const [i, file] of (info.files ?? []).entries()) {
          const fn = file.name ?? "";
          if (fn.toLowerCase() === targetLower) {
            return { url: `${stremioServerUrl}/${hash}/${i}`, filename: fn };
          }
        }
      }
    }

    if (season !== null && episode !== null) {
      for (const [hash, info] of Object.entries(stats)) {
        for (const [i, file] of (info.files ?? []).entries()) {
          const fn = file.name ?? "";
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
      const seeds = Number(title.match(/👤\s*(\d+)/)?.[1] ?? 0);
      const sizeMatch = title.match(/💾\s*([\d.]+)\s*(GB|MB|KB)/i);
      let sizeMB: number | null = null;
      if (sizeMatch) {
        const val = Number(sizeMatch[1]);
        const unit = sizeMatch[2].toUpperCase();
        sizeMB = unit === "GB" ? val * 1024 : unit === "KB" ? val / 1024 : val;
      }
      const rawSources: string[] = Array.isArray(s.sources) ? s.sources.map(String) : [];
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
        sources: Array.from(new Set([...rawSources, `dht:${infoHash}`, ...DEFAULT_TRACKERS])),
      });
    }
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

export async function ensureTorrentInStremio(
  stremioServerUrl: string,
  cand: TorrentioCandidate
): Promise<boolean> {
  try {
    const res = await fetch(`${stremioServerUrl}/${cand.infoHash}/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        torrent: { infoHash: cand.infoHash },
        peerSearch: { sources: cand.sources, min: 40, max: 200 },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
