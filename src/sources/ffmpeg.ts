import { parseSubtitleAuto, type Cue } from "../parser";

interface ProbeTrack {
  index: number;
  codec_type: string;
  codec_name: string;
  tags?: { language?: string; title?: string };
}

const TEXT_CODECS = new Set(["ass", "ssa", "subrip", "srt", "webvtt", "mov_text"]);

async function runSubprocess(
  cmd: string[],
  timeoutMs: number,
  signal?: AbortSignal
): Promise<{ code: number; stdout: string }> {
  if (signal?.aborted) return { code: -1, stdout: "" };
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const kill = () => {
    try {
      proc.kill();
    } catch {}
  };
  const timer = setTimeout(kill, timeoutMs);
  signal?.addEventListener("abort", kill, { once: true });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  clearTimeout(timer);
  signal?.removeEventListener("abort", kill);
  return { code, stdout };
}

export async function extractEmbeddedSubtitle(
  streamUrl: string,
  preferLang?: string,
  timeoutMs = 180_000,
  signal?: AbortSignal
): Promise<{ cues: Cue[]; lang: string } | null> {
  const probe = await runSubprocess(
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
    Math.min(25_000, timeoutMs),
    signal
  );
  if (probe.code !== 0 || !probe.stdout.trim()) return null;

  let tracks: ProbeTrack[] = [];
  try {
    tracks = (JSON.parse(probe.stdout) as { streams?: ProbeTrack[] }).streams ?? [];
  } catch {
    return null;
  }

  const candidates = tracks
    .filter((t) => t.codec_type === "subtitle" && TEXT_CODECS.has((t.codec_name || "").toLowerCase()))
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

  const extracted = await runSubprocess(
    ["ffmpeg", "-v", "error", "-i", streamUrl, "-map", `0:${best.track.index}`, "-f", outFmt, "pipe:1"],
    timeoutMs,
    signal
  );
  if (extracted.code !== 0 || !extracted.stdout.trim()) return null;

  const cues = parseSubtitleAuto(extracted.stdout);
  if (cues.length < 5) return null;
  return { cues, lang: best.lang };
}
