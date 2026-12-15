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

/**
 * Returns true if the returned line appears untranslated (e.g., model echoed Japanese/Chinese/Korean
 * source lines verbatim into a Latin-script target language like pt-BR).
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

  // If target is Latin script (pt-BR, en, es, fr...) and output still contains Japanese/CJK kana/kanji
  const srcLang = sourceLang.toLowerCase();
  if ((srcLang === "jpn" || srcLang === "ja" || srcLang === "zho" || srcLang === "kor") && CJK_RE.test(dstClean)) {
    const cjkChars = (dstClean.match(new RegExp(CJK_RE.source, "g")) ?? []).length;
    if (cjkChars >= 2 || cjkChars / dstClean.length >= 0.3) return true;
  }

  // Exact unchanged copy of a non-trivial sentence
  if (srcClean.length >= 16 && srcClean === dstClean && srcLang !== tgt.slice(0, 3)) {
    return true;
  }
  return false;
}

export function filterTranslatedMap(
  cues: Cue[],
  parsed: Map<number, string>,
  sourceLang: string,
  targetLang: string
): { accepted: Map<number, string>; rejectedUntranslated: number } {
  const byId = new Map(cues.map((c) => [c.id, c.text]));
  const accepted = new Map<number, string>();
  let rejectedUntranslated = 0;

  for (const [id, text] of parsed.entries()) {
    const src = byId.get(id);
    if (src !== undefined && isLikelyUntranslated(src, text, sourceLang, targetLang)) {
      rejectedUntranslated++;
      continue;
    }
    accepted.set(id, text);
  }
  return { accepted, rejectedUntranslated };
}
