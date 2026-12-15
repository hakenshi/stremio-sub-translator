export interface Cue {
  id: number;
  start: number;
  end: number;
  text: string;
  italic: boolean;
  style?: string;
}

function assTimeToSec(t: string): number {
  const parts = t.trim().split(":");
  if (parts.length !== 3) return 0;
  return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
}

export function isPureCcSfxOrMusic(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (/^[♪♫～〜\s\-.,!]+$/.test(t)) return true;
  // Strip nested furigana parens like (りっか) before checking if entire cue is a single （...） or (...) or [...]
  const flat = t
    .replace(/\n/g, "")
    .replace(/\([^()（）]{1,14}\)/g, "")
    .trim();
  if (/^[（(\[][^（）()\[\]]+[）)\]]$/.test(flat)) return true;
  return false;
}

export function parseAss(raw: string): Cue[] {
  const events: Array<{
    start: number;
    end: number;
    style: string;
    italic: boolean;
    text: string;
  }> = [];
  const styleCounts = new Map<string, number>();

  for (const line of raw.split(/\r?\n/)) {
    if (!line.startsWith("Dialogue:")) continue;
    const rest = line.slice(9).trim();
    const parts: string[] = [];
    let cur = rest;
    for (let i = 0; i < 9; i++) {
      const idx = cur.indexOf(",");
      if (idx === -1) break;
      parts.push(cur.slice(0, idx));
      cur = cur.slice(idx + 1);
    }
    parts.push(cur);
    if (parts.length < 10) continue;

    const style = parts[3].trim();
    const textRaw = parts[9];
    if (/\\p[1-9]/.test(textRaw)) continue; // skip ASS vector drawings

    const italic = textRaw.includes("\\i1");
    const clean = textRaw
      .replace(/\{[^}]*\}/g, "")
      .replace(/\\[Nn]/g, "\n")
      .trim();
    if (!clean) continue;

    const start = assTimeToSec(parts[1]);
    const end = assTimeToSec(parts[2]);
    if (end - start < 0.08) continue;

    events.push({ start, end, style, italic, text: clean });
    styleCounts.set(style, (styleCounts.get(style) ?? 0) + 1);
  }

  const badKw = [
    "kara",
    "romaji",
    "op ",
    "ed ",
    "opening",
    "ending",
    "sign",
    "song",
    "credit",
    "staff",
    "logo",
    "beetle",
    "arcade",
    "block",
    "desk",
    "chalk",
    "video",
  ];
  const keepKw = [
    "default",
    "main",
    "dialogue",
    "dialog",
    "ital",
    "flash",
    "overlap",
    "thought",
    "narrat",
    "ep title",
    "title",
    "talk",
    "top",
  ];

  let kept = events.filter((e) => {
    const sl = e.style.toLowerCase();
    if (sl.includes("ep title")) return true;
    if (badKw.some((k) => sl.includes(k))) return false;
    return keepKw.some((k) => sl.includes(k)) || (styleCounts.get(e.style) ?? 0) >= 20;
  });

  if (kept.length < 10) kept = events;

  kept.sort((a, b) => a.start - b.start || a.end - b.end);
  const seen = new Set<string>();
  const cues: Cue[] = [];
  for (const e of kept) {
    const key = `${e.start.toFixed(2)}|${e.end.toFixed(2)}|${e.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cues.push({
      id: cues.length + 1,
      start: Math.round(e.start * 1000) / 1000,
      end: Math.round(e.end * 1000) / 1000,
      text: e.text,
      italic: e.italic,
      style: e.style,
    });
  }
  return cues;
}

export function parseSrtOrVtt(raw: string, keepCcSfx = false): Cue[] {
  const txt = raw.replace(/^\ufeff/, "").replace(/\r\n/g, "\n");
  const pat =
    /(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})[^\n]*\n([\s\S]*?)(?=\n\s*\n|$)/g;
  const cues: Cue[] = [];
  let m: RegExpExecArray | null;
  while ((m = pat.exec(txt)) !== null) {
    const start =
      Number(m[1]) * 3600 +
      Number(m[2]) * 60 +
      Number(m[3]) +
      Number(m[4]) / 1000;
    const end =
      Number(m[5]) * 3600 +
      Number(m[6]) * 60 +
      Number(m[7]) +
      Number(m[8]) / 1000;
    const body = m[9].trim();
    const italic = /<i>/i.test(body);
    const clean = body.replace(/<[^>]+>|\{[^}]+\}/g, "").trim();
    if (!clean) continue;
    if (!keepCcSfx && isPureCcSfxOrMusic(clean)) continue;
    cues.push({
      id: cues.length + 1,
      start: Math.round(start * 1000) / 1000,
      end: Math.round(end * 1000) / 1000,
      text: clean,
      italic,
      style: "Default",
    });
  }
  return cues;
}

export function parseSubtitleAuto(raw: string): Cue[] {
  if (raw.includes("[Script Info]") || /^Dialogue:/m.test(raw)) {
    return parseAss(raw);
  }
  return parseSrtOrVtt(raw);
}

export function formatSrtTime(sec: number): string {
  let ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  ms %= 3600000;
  const m = Math.floor(ms / 60000);
  ms %= 60000;
  const s = Math.floor(ms / 1000);
  ms %= 1000;
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

export function formatSrt(cues: Cue[], translated: Map<number, string>): string {
  const blocks: string[] = [];
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    let text = (translated.get(c.id) ?? c.text).trim();
    if (c.italic && !text.includes("<i>")) {
      text = `<i>${text}</i>`;
    }
    blocks.push(
      `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${text}`
    );
  }
  return blocks.join("\n\n") + "\n";
}

export function parseVideoId(videoId: string): {
  imdbId: string;
  season: number | null;
  episode: number | null;
} {
  const parts = videoId.split(":");
  const imdbId = parts[0];
  if (parts.length >= 3 && /^\d+$/.test(parts[1]) && /^\d+$/.test(parts[2])) {
    return { imdbId, season: Number(parts[1]), episode: Number(parts[2]) };
  }
  return { imdbId, season: null, episode: null };
}
