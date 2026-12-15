import type { JobRecord, MergedEpisode, ShowGroup, SubtitleRecord } from "./types";

function parseIdParts(videoId: string): {
  imdbId: string;
  season: number | null;
  episode: number | null;
} {
  const parts = videoId.split(":");
  if (parts.length >= 3) {
    return {
      imdbId: parts[0],
      season: Number(parts[1]) || null,
      episode: Number(parts[2]) || null,
    };
  }
  return { imdbId: videoId, season: null, episode: null };
}

export function buildShowGroups(jobs: JobRecord[], subtitles: SubtitleRecord[]): ShowGroup[] {
  const byShow = new Map<
    string,
    {
      imdbId: string;
      title: string;
      mediaType: "movie" | "series";
      epMap: Map<string, MergedEpisode>;
    }
  >();

  const ensureShow = (imdbId: string, title: string | null, mediaType: string) => {
    let show = byShow.get(imdbId);
    if (!show) {
      show = {
        imdbId,
        title: title || imdbId,
        mediaType: mediaType === "movie" ? "movie" : "series",
        epMap: new Map(),
      };
      byShow.set(imdbId, show);
    } else if (title && show.title === imdbId) {
      show.title = title;
    }
    return show;
  };

  for (const s of subtitles) {
    const parsed = parseIdParts(s.video_id);
    const imdbId = s.imdb_id || parsed.imdbId;
    const show = ensureShow(imdbId, s.show_title, s.media_type);
    show.epMap.set(s.video_id, {
      videoId: s.video_id,
      imdbId,
      mediaType: s.media_type === "movie" ? "movie" : "series",
      season: s.season ?? parsed.season,
      episode: s.episode ?? parsed.episode,
      status: "done",
      job: null,
      subtitle: s,
      inputTokens: Number(s.input_tokens || 0),
      outputTokens: Number(s.output_tokens || 0),
      reasoningTokens: Number(s.reasoning_tokens || 0),
      durationMs: s.duration_ms,
    });
  }

  for (const j of jobs) {
    const parsed = parseIdParts(j.video_id);
    const mt = j.media_type ?? (j.video_id.includes(":") ? "series" : "movie");
    const show = ensureShow(parsed.imdbId, j.show_title, mt);
    const existing = show.epMap.get(j.video_id);
    const mergedStatus =
      j.status === "running" || j.status === "queued"
        ? j.status
        : existing?.subtitle
          ? "done"
          : j.status;

    show.epMap.set(j.video_id, {
      videoId: j.video_id,
      imdbId: parsed.imdbId,
      mediaType: mt === "movie" ? "movie" : "series",
      season: existing?.season ?? parsed.season,
      episode: existing?.episode ?? parsed.episode,
      status: mergedStatus,
      job: j,
      subtitle: existing?.subtitle ?? null,
      inputTokens: Number(j.input_tokens || existing?.inputTokens || 0),
      outputTokens: Number(j.output_tokens || existing?.outputTokens || 0),
      reasoningTokens: Number(j.reasoning_tokens || existing?.reasoningTokens || 0),
      durationMs: j.duration_ms ?? existing?.durationMs ?? null,
    });
  }

  const groups: ShowGroup[] = [];
  for (const s of byShow.values()) {
    const episodes = Array.from(s.epMap.values()).sort(
      (a, b) => (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 0) - (b.episode ?? 0)
    );
    let doneCount = 0;
    let runningCount = 0;
    let queuedCount = 0;
    let errorCount = 0;
    let totalTokens = 0;
    let durSum = 0;
    let durCount = 0;

    for (const ep of episodes) {
      if (ep.status === "done") doneCount++;
      else if (ep.status === "running") runningCount++;
      else if (ep.status === "queued") queuedCount++;
      else if (ep.status === "error") errorCount++;
      totalTokens += ep.inputTokens + ep.outputTokens + ep.reasoningTokens;
      if (ep.durationMs && ep.durationMs > 0) {
        durSum += ep.durationMs;
        durCount++;
      }
    }

    groups.push({
      imdbId: s.imdbId,
      title: s.title,
      mediaType: s.mediaType,
      episodes,
      doneCount,
      runningCount,
      queuedCount,
      errorCount,
      totalTokens,
      avgMs: durCount > 0 ? durSum / durCount : null,
    });
  }

  // Active shows first, then errored, then done
  groups.sort((a, b) => {
    const score = (g: ShowGroup) =>
      g.runningCount > 0 ? 3 : g.queuedCount > 0 ? 2 : g.errorCount > 0 ? 1 : 0;
    return score(b) - score(a) || a.title.localeCompare(b.title);
  });

  return groups;
}
