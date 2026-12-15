import type { Cue } from "../parser";

export interface TokenUsage {
  input: number;
  cacheRead: number;
  output: number;
  reasoning: number;
}

export interface PromptResult {
  text: string;
  reasoningText?: string;
  finish?: string;
  tokens: TokenUsage;
}

export interface TranslationOutput {
  translations: Map<number, string>;
  glossary?: string;
  tokens: TokenUsage;
}

export interface LLMRequest {
  instructions: string;
  userText: string;
  title: string;
  signal?: AbortSignal;
}

export interface LLMBackend {
  complete(req: LLMRequest): Promise<PromptResult>;
  close?(): void;
}

export function fmtTok(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

const CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;
const ENGLISH_FUNC_RE =
  /\b(the|you|your|you're|don't|doesn't|didn't|won't|can't|isn't|aren't|it's|that's|there's|we're|they're|what|that|this|with|from|have|has|had|just|will|would|should|could|about|because|something|nothing|really|going|want|know|think|doing|going|here|there|where|when|why|who|are|was|were|been|being|keep|make|does|did)\b/gi;
const PT_MARKER_RE =
  /[ãõçáéíóúâêôà]|\b(não|você|vocês|está|estou|estão|isso|isto|para|pra|uma|uns|umas|mas|com|que|por|muito|aqui|agora|então|também|mesmo|como|mais|tudo|nada|fazer|pode|quero|acho|sei|disse|vamos|porque|quem|quando|onde|dele|dela|nesse|nessa|desse|dessa)\b/i;

function isLikelyEnglishDrift(sourceText: string, translatedText: string, targetLang: string): boolean {
  const tgt = targetLang.toLowerCase();
  if (!tgt.startsWith("pt")) return false;

  // If the original Japanese/source line already contained Latin English dialogue (e.g. "Nice to meet you"), allow it
  if (/[a-zA-Z]{4,}\s+[a-zA-Z]{3,}/.test(sourceText)) return false;

  if (PT_MARKER_RE.test(translatedText)) return false;
  const enMatches = translatedText.match(ENGLISH_FUNC_RE);
  return (enMatches?.length ?? 0) >= 2;
}

/**
 * Cleans mechanical formatting artifacts from a single translated cue without altering valid dialogue:
 * - Unwraps accidental `source|translation` or `id|translation` pipe echoes
 * - Converts stray `|` separating two dialogue lines into `\n`
 * - Strips leaked Netflix CC speaker tags like `（Rikka）` or `(Yuuta)` when source had CC speaker tags
 * - Strips leftover Japanese honorific suffixes (`-kun`, `-san`, `-chan`, etc.) when enabled
 */
export function sanitizeTranslatedCue(
  sourceText: string,
  translatedText: string,
  stripHonorifics: boolean
): string {
  let out = translatedText.trim();
  if (!out) return "";

  // Strip accidental leading numeric cue ID echo like "1|Hã..."
  out = out.replace(/^\d+\s*\|\s*/, "");

  // Clean stray pipe characters inside the cue
  if (out.includes("|")) {
    const parts = out.split("|").map((p) => p.trim()).filter(Boolean);
    if (parts.length === 2) {
      const [left, right] = parts;
      const leftIsSourceOrTag =
        CJK_RE.test(left) ||
        (/^[A-ZÀ-Ý][a-zà-ÿA-ZÀ-Ý0-9\s]{0,18}$/.test(left) && !/[.!?…]/.test(left));
      out = leftIsSourceOrTag ? right : `${left}\n${right}`;
    } else if (parts.length > 2) {
      out = parts.filter((p) => !CJK_RE.test(p)).join("\n");
    }
  }

  const sourceHasFullWidthTag = /(?:^|\n)\s*-?\s*（[^）]{1,22}）/.test(sourceText);

  const cleanedLines = out.split("\n").map((rawLine) => {
    let line = rawLine.trim();
    if (!line) return "";

    // Always strip full-width Japanese bracket speaker tags like （Dekomori） or -（Rikka）
    // (full-width （） are never valid Portuguese punctuation)
    const fwMatch = line.match(/^(-?\s*)（[^）]{1,32}）\s*(.+)$/);
    if (fwMatch) {
      const dash = fwMatch[1].trim() ? "- " : "";
      line = `${dash}${fwMatch[2].trim()}`;
    }

    // If source cue had a CC speaker tag （...）, also strip ASCII (Speaker) prefix before dialogue
    if (sourceHasFullWidthTag) {
      const ascMatch = line.match(/^(-?\s*)\([^()]{1,26}\)\s*(.+)$/);
      if (ascMatch && ascMatch[2].trim().length > 0) {
        const dash = ascMatch[1].trim() ? "- " : "";
        line = `${dash}${ascMatch[2].trim()}`;
      }
    }

    // Strip leftover Japanese honorific suffixes on capitalized names when stripHonorifics is on
    if (stripHonorifics) {
      line = line.replace(
        /\b([A-ZÀ-Ý][a-zà-ÿ]+)-(?:san|chan|kun|sama|senpai|dono)\b/gi,
        "$1"
      );
    }

    return line.replace(/\s{2,}/g, " ").trim();
  });

  return cleanedLines.filter(Boolean).join("\n").trim();
}

/**
 * Returns true if the returned line appears untranslated (e.g., model echoed Japanese/Chinese/Korean
 * source lines verbatim, leaked kanji mid-word like "雷den", or drifted into English on a pt-BR job).
 */
export function isLikelyUntranslated(
  sourceText: string,
  translatedText: string,
  sourceLang: string,
  targetLang: string
): boolean {
  const tgt = targetLang.toLowerCase();
  const targetIsCjk = tgt.startsWith("ja") || tgt.startsWith("zh") || tgt.startsWith("ko");
  if (targetIsCjk) return false;

  const srcClean = sourceText.trim();
  const dstClean = translatedText.trim();
  if (!dstClean) return true;

  // If target is Latin script (pt-BR, en, es, fr...) and output still contains ANY Japanese/CJK kana/kanji
  const srcLang = sourceLang.toLowerCase();
  if ((srcLang === "jpn" || srcLang === "ja" || srcLang === "zho" || srcLang === "kor") && CJK_RE.test(dstClean)) {
    return true;
  }

  // Exact unchanged copy of a non-trivial sentence
  if (srcClean.length >= 16 && srcClean === dstClean && srcLang !== tgt.slice(0, 3)) {
    return true;
  }

  // Catch strong English drift on single lines when translating non-English -> pt-BR
  if (srcLang !== "eng" && srcLang !== "en" && isLikelyEnglishDrift(srcClean, dstClean, targetLang)) {
    const enMatches = dstClean.match(ENGLISH_FUNC_RE);
    if ((enMatches?.length ?? 0) >= 3) return true;
  }

  return false;
}

export function filterTranslatedMap(
  cues: Cue[],
  parsed: Map<number, string>,
  sourceLang: string,
  targetLang: string,
  stripHonorifics = true
): { accepted: Map<number, string>; rejectedUntranslated: number } {
  const byId = new Map(cues.map((c) => [c.id, c.text]));
  const sanitized = new Map<number, string>();
  const accepted = new Map<number, string>();
  let rejectedUntranslated = 0;

  for (const [id, rawText] of parsed.entries()) {
    const src = byId.get(id);
    if (src === undefined) continue;
    const clean = sanitizeTranslatedCue(src, rawText, stripHonorifics);
    if (!clean) {
      rejectedUntranslated++;
      continue;
    }
    sanitized.set(id, clean);
  }

  // Detect batch-level English drift when target is Portuguese (e.g. model switched to English mid-episode)
  let englishDriftCount = 0;
  for (const [id, text] of sanitized.entries()) {
    const src = byId.get(id)!;
    if (isLikelyEnglishDrift(src, text, targetLang)) {
      englishDriftCount++;
    }
  }
  const batchDriftedToEnglish =
    sanitized.size >= 8 && englishDriftCount / sanitized.size >= 0.15;

  for (const [id, text] of sanitized.entries()) {
    const src = byId.get(id)!;
    if (
      isLikelyUntranslated(src, text, sourceLang, targetLang) ||
      (batchDriftedToEnglish && isLikelyEnglishDrift(src, text, targetLang))
    ) {
      rejectedUntranslated++;
      continue;
    }
    accepted.set(id, text);
  }

  return { accepted, rejectedUntranslated };
}
