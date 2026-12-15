import { format, intervalToDuration } from "date-fns";

export function fmtClock(ms: number | null | undefined): string {
  if (ms == null || Number.isNaN(ms) || ms < 0) return "00:00";
  const d = intervalToDuration({ start: 0, end: Math.floor(ms) });
  const totalMin = (d.hours ?? 0) * 60 + (d.minutes ?? 0);
  const sec = d.seconds ?? 0;
  return `${String(totalMin).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function fmtHuman(ms: number | null | undefined): string {
  if (ms == null || Number.isNaN(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const d = intervalToDuration({ start: 0, end: Math.floor(ms) });
  const h = d.hours ?? 0;
  const m = d.minutes ?? 0;
  const s = d.seconds ?? 0;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, "0")}s`;
  return `${s}s`;
}

export function fmtTs(ms: number | Date): string {
  try {
    return format(ms instanceof Date ? ms : new Date(ms), "HH:mm:ss");
  } catch {
    return "";
  }
}

export function fmtTok(n: number | null | undefined): string {
  const v = Number(n || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(v);
}

export function parseEpCode(
  videoId: string,
  season?: number | null,
  episode?: number | null
): string {
  if (season != null && episode != null) {
    return `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}`;
  }
  const parts = String(videoId || "").split(":");
  if (parts.length >= 3) {
    return `S${String(parts[1]).padStart(2, "0")}E${String(parts[2]).padStart(2, "0")}`;
  }
  return "Filme";
}

export function posterUrl(imdbId: string): string {
  return `https://images.metahub.space/poster/small/${encodeURIComponent(imdbId)}/img`;
}

export function backdropUrl(imdbId: string): string {
  return `https://images.metahub.space/background/medium/${encodeURIComponent(imdbId)}/img`;
}

export interface PreviewCue {
  index: string;
  time: string;
  text: string;
}

export function parseSrtPreview(srt: string): PreviewCue[] {
  const blocks = srt.replace(/\r\n/g, "\n").trim().split(/\n\n+/);
  const out: PreviewCue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n");
    if (lines.length < 2) continue;
    const hasNum = /^\d+$/.test(lines[0].trim());
    const timeLine = (hasNum ? lines[1] : lines[0]) || "";
    const textLines = hasNum ? lines.slice(2) : lines.slice(1);
    const start = timeLine.split("-->")[0]?.trim().replace(/,\d+$/, "") || "";
    const text = textLines.join("\n").replace(/<[^>]+>/g, "").trim();
    if (text) {
      out.push({ index: hasNum ? lines[0].trim() : String(out.length + 1), time: start, text });
    }
  }
  return out;
}

export function parseJsonArr<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function looksLikeLink(val: string): boolean {
  return /(strem\.?io|imdb\.com|kitsu:\d+|\btt\d{6,10}\b)/i.test(val);
}
