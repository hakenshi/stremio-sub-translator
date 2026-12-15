import { parseSubtitleAuto, parseVideoId, type Cue } from "../parser";
import { applyShift, computeSubtitleSync } from "../sync";
import { getShowMeta } from "./cinemeta";
import { extractEmbeddedSubtitle } from "./ffmpeg";
import {
  ensureTorrentInStremio,
  fetchTorrentioStreams,
  findStremioStreamUrl,
  type TorrentioCandidate,
} from "./torrentio";

export * from "./cinemeta";
export * from "./ffmpeg";
export * from "./torrentio";

const OPENSUBS_V3_BASE = "https://opensubtitles-v3.strem.io";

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

  const stremioFile = await findStremioStreamUrl(
    opts.stremioServerUrl,
    opts.videoId,
    opts.filenameHint
  );
  if (stremioFile) {
    log(`Stream local detectado no Stremio: ${stremioFile.filename}`);
  }

  let embeddedRef: { cues: Cue[]; lang: string } | null = null;

  for (const cand of rankedExternal) {
    try {
      log(`Baixando legenda externa (${cand.lang}): ${cand.subtitleFileName || cand.id}`);
      const res = await fetch(cand.url, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) {
        log(`Falha ao baixar ${cand.id}: HTTP ${res.status}`);
        continue;
      }
      const cues = parseSubtitleAuto(await res.text());
      if (cues.length < 15) {
        log(`Legenda ${cand.id} descartada (${cues.length} falas)`);
        continue;
      }

      let syncOffset = 0;
      if (stremioFile && !opts.skipLocalSyncCheck) {
        log("Conferindo sincronia contra a faixa embutida do vídeo...");
        embeddedRef ??= await extractEmbeddedSubtitle(stremioFile.url, meta.originalLang, 8_000);
        if (embeddedRef) {
          const sync = computeSubtitleSync(cues, embeddedRef.cues);
          if (sync.likelyMismatch) {
            log(`Descartada: legenda ${cand.id} não bate com o vídeo (corr=${sync.correlation})`);
            continue;
          }
          if (Math.abs(sync.driftSeconds) <= 1.2) {
            syncOffset = sync.shiftSeconds;
            log(`Sincronia validada (corr=${sync.correlation}, ajuste=${syncOffset >= 0 ? "+" : ""}${syncOffset}s)`);
          } else {
            log(`Drift alto (${sync.driftSeconds}s) — preferindo faixa embutida`);
            continue;
          }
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
    }
  }

  if (stremioFile && !opts.signal?.aborted) {
    log("Extraindo faixa embutida do MKV já aberto no Stremio...");
    embeddedRef ??= await extractEmbeddedSubtitle(
      stremioFile.url,
      meta.originalLang,
      180_000,
      opts.signal
    );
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

  if (!opts.signal?.aborted) {
    if (torrentioStreams.length === 0) {
      torrentioStreams = await fetchTorrentioStreams(opts.mediaType, opts.videoId);
    }
    const viable = torrentioStreams
      .filter((t) => t.seeds > 0 && (t.sizeMB === null || t.sizeMB <= 4500))
      .sort((a, b) => {
        const score = (t: TorrentioCandidate) =>
          t.seeds *
          (t.isMkv ? 1.35 : 1.0) *
          (t.is1080p ? 1.1 : 1.0) *
          (t.sizeMB && t.sizeMB > 2200 ? 0.65 : 1.0);
        return score(b) - score(a);
      })
      .slice(0, 4);

    let stremioOffline = false;
    if (viable.length > 0) {
      log(`Fallback Torrentio: testando até ${viable.length} torrents mais semeados via Stremio local...`);
      for (const cand of viable) {
        if (opts.signal?.aborted) throw new Error("CANCELLED");
        const sizeStr = cand.sizeMB ? `${Math.round(cand.sizeMB)} MB` : "?";
        log(`Abrindo torrent (${cand.seeds} seeds, ${sizeStr}): ${cand.filename}`);
        if (!(await ensureTorrentInStremio(opts.stremioServerUrl, cand))) {
          stremioOffline = true;
          log(`Servidor local do Stremio indisponível em ${opts.stremioServerUrl}`);
          break;
        }
        const extracted = await extractEmbeddedSubtitle(
          `${opts.stremioServerUrl}/${cand.infoHash}/${cand.fileIdx}`,
          meta.originalLang,
          240_000,
          opts.signal
        );
        if (extracted && extracted.cues.length >= 5) {
          log(`Legenda embutida extraída do Torrentio (${extracted.lang}): ${extracted.cues.length} falas`);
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

    if (stremioOffline) {
      throw new Error(
        `OpenSubtitles sem legenda válida para ${opts.videoId} e o Stremio não está aberto (${opts.stremioServerUrl}) para extrair a legenda embutida do Torrentio.`
      );
    }
  }

  throw new Error(
    `Nenhuma legenda em ${meta.originalLang}/eng encontrada para ${opts.videoId} (${meta.name}) no OpenSubtitles nem nos torrents do Torrentio.`
  );
}
