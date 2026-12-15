import type { AppConfig } from "../config";
import type { RequestMetric } from "../db";
import type { Cue } from "../parser";
import { OpenCodeBackend, listOpenCodeModels } from "./opencode";
import { PiAIBackend, listPiAIModels, listPiAIProviders } from "./piai";
import {
  filterTranslatedMap,
  fmtTok,
  type LLMBackend,
  type TokenUsage,
  type TranslationOutput,
} from "./types";

export { listOpenCodeModels, listPiAIModels, listPiAIProviders };
export type { TokenUsage, TranslationOutput };

export class SubtitleTranslator {
  private opencode: OpenCodeBackend;
  private piai: PiAIBackend;

  constructor(private config: AppConfig) {
    this.opencode = new OpenCodeBackend(config);
    this.piai = new PiAIBackend(config);
  }

  private activeBackend(): LLMBackend {
    return this.config.backend === "pi-ai" ? this.piai : this.opencode;
  }

  close() {
    this.opencode.close();
  }

  private buildInstructions(
    showTitle: string,
    sourceLang: string,
    glossary: string | null,
    wantGlossary: boolean
  ): string {
    const honorificRule = this.config.stripHonorifics
      ? `NEVER leave Japanese honorific suffixes (-san, -chan, -kun, -sama, -senpai, -sensei) attached to names. Adapt social register naturally into ${this.config.targetLang} (drop the suffix for peers/friends, or use natural equivalents only when genuinely needed).`
      : `Keep original honorifics when natural for the character's speech.`;

    const glossarySection = glossary
      ? `\nSERIES GLOSSARY (use these names & terms 100% consistently):\n${glossary}\n`
      : "";

    const glossaryRequest = wantGlossary
      ? `\nAfter the last translated cue line, append a brief glossary of recurring character names and special terms (max 15 lines) wrapped strictly in:\n<GLOSSARY>\nOriginal = Translated\n</GLOSSARY>`
      : "";

    return `You are an expert subtitle translator producing natural, INTEGRAL subtitles strictly in ${this.config.targetLang}.
Do NOT use any tools, do NOT inspect files, and do NOT run commands—reply directly with the translated lines only.
Show: "${showTitle}" | Source language: ${sourceLang} | Target language: ${this.config.targetLang}.

CORE RULES:
1. TARGET LANGUAGE ONLY: Every single line MUST be translated into ${this.config.targetLang}. NEVER switch to English or leave source-language characters behind.
2. INTEGRAL & NATURAL: Translate 100% of every spoken line and nuance—never summarize, omit, censor, or soften. Write natural spoken ${this.config.targetLang} with clean spelling (never literal/robotic phrasing, never leave untranslated verbal tics like "desu"/"deka", never output multiple choices separated by "/").
3. ${honorificRule}
4. CLOSED CAPTIONS & FURIGANA: Source lines may contain speaker tags like （六花） or furigana like 富樫(とがし). Use speaker tags ONLY to infer gender and tone, then COMPLETELY OMIT all speaker tags, furigana, and （） brackets from your output.
5. STRICT OUTPUT FORMAT:
   - Each input line is: ID|text (literal "\\n" marks a line break inside one subtitle cue).
   - Output EVERY requested ID on its own separate line in order: ID|translated text
   - NEVER merge two IDs onto one line, NEVER echo the source text, NEVER put extra "|" characters inside the translation.
   - Output ONLY the ID|translated text lines (and <GLOSSARY> if requested). No markdown fences, no commentary.

EXAMPLE:
Input:
10|（六花）富樫(とがし)くん、行くよ！
11|-（勇太）えっ？\\n-（六花）早く！
Output:
10|Togashi, vamos!
11|- Hã?\\n- Rápido!${glossarySection}${glossaryRequest}`;
  }

  private parsePipeResponse(raw: string): { map: Map<number, string>; glossary?: string } {
    let glossary: string | undefined;
    let body = raw;
    const gm = raw.match(/<GLOSSARY>([\s\S]*?)<\/GLOSSARY>/i);
    if (gm) {
      glossary = gm[1].trim();
      body = raw.replace(gm[0], "").trim();
    }

    body = body.replace(/^```[^\n]*\n?/gm, "").replace(/```$/gm, "");

    // Split accidental inline merged cues like "3|Primeira fala\n4|Segunda fala" (literal \n before next ID|)
    const normalizedBody = body.replace(/\\n(?=\s*\d+\s*\|)/g, "\n");

    const map = new Map<number, string>();
    for (const line of normalizedBody.split(/\r?\n/)) {
      const m = line.match(/^\s*(\d+)\s*\|\s*(.+)$/);
      if (!m) continue;
      const id = Number(m[1]);
      const val = m[2].replace(/\\n/g, "\n").trim();
      if (val) map.set(id, val);
    }
    return { map, glossary };
  }

  private encodeCues(cues: Cue[]): string {
    return cues.map((c) => `${c.id}|${c.text.replace(/\r?\n/g, "\\n")}`).join("\n");
  }

  async translateEpisode(opts: {
    showTitle: string;
    videoId: string;
    sourceLang: string;
    cues: Cue[];
    glossary: string | null;
    signal?: AbortSignal;
    onLog?: (msg: string) => void;
    onTokens?: (delta: TokenUsage) => void;
    onRequest?: (metric: RequestMetric) => void;
  }): Promise<TranslationOutput> {
    const log = opts.onLog ?? (() => {});
    const onTokens = opts.onTokens ?? (() => {});
    const onRequest = opts.onRequest ?? (() => {});
    const backend = this.activeBackend();
    const modelName = `${this.config.provider}/${this.config.model}`;
    const allTranslations = new Map<number, string>();
    const totalTokens: TokenUsage = { input: 0, cacheRead: 0, output: 0, reasoning: 0 };
    let extractedGlossary: string | undefined;

    const recordTokens = (t: TokenUsage) => {
      totalTokens.input += t.input;
      totalTokens.cacheRead += t.cacheRead;
      totalTokens.output += t.output;
      totalTokens.reasoning += t.reasoning;
      if (t.input || t.output || t.reasoning) onTokens(t);
    };

    const batchSize = this.config.maxCuesPerCall;
    const batches: Array<{ index: number; cues: Cue[]; prevContext: Cue[]; nextContext: Cue[] }> = [];
    for (let i = 0; i < opts.cues.length; i += batchSize) {
      batches.push({
        index: batches.length,
        cues: opts.cues.slice(i, i + batchSize),
        prevContext: opts.cues.slice(Math.max(0, i - 3), i),
        nextContext: opts.cues.slice(i + batchSize, i + batchSize + 2),
      });
    }

    let activeGlossary = opts.glossary;

    const runBatch = async (
      b: { index: number; cues: Cue[]; prevContext: Cue[]; nextContext: Cue[] },
      glossary: string | null,
      wantGlossary: boolean
    ) => {
      if (opts.signal?.aborted) throw new Error("CANCELLED");
      const reqStart = Date.now();
      const instructions = this.buildInstructions(
        opts.showTitle,
        opts.sourceLang,
        glossary,
        wantGlossary
      );
      const prevBlock =
        b.prevContext.length > 0
          ? `READ-ONLY PREVIOUS CONTEXT (for continuity — DO NOT output these IDs):\n${this.encodeCues(b.prevContext)}\n\n`
          : "";
      const nextBlock =
        b.nextContext.length > 0
          ? `\n\nREAD-ONLY FOLLOWING CONTEXT (for continuity — DO NOT output these IDs):\n${this.encodeCues(b.nextContext)}`
          : "";
      const userPrompt = `${prevBlock}Translate ALL ${b.cues.length} subtitle cues below into natural, integral ${this.config.targetLang}:\n\n${this.encodeCues(b.cues)}${nextBlock}`;

      const resp = await backend.complete({
        instructions,
        userText: userPrompt,
        title: `sub:${opts.videoId}:b${b.index + 1}`,
        signal: opts.signal,
      });

      const reqMs = Date.now() - reqStart;
      recordTokens(resp.tokens);

      const parsed = this.parsePipeResponse(resp.text);
      const { accepted, rejectedUntranslated } = filterTranslatedMap(
        b.cues,
        parsed.map,
        opts.sourceLang,
        this.config.targetLang,
        this.config.stripHonorifics
      );

      for (const [id, text] of accepted.entries()) {
        allTranslations.set(id, text);
      }

      onRequest({
        label: `Lote ${b.index + 1}/${batches.length}`,
        model: modelName,
        cuesSent: b.cues.length,
        cuesGot: accepted.size,
        input: resp.tokens.input,
        cacheRead: resp.tokens.cacheRead,
        output: resp.tokens.output,
        reasoning: resp.tokens.reasoning,
        reasoningText: resp.reasoningText,
        durationMs: reqMs,
        finish: resp.finish ?? "stop",
        at: Date.now(),
      });

      const extraNote =
        rejectedUntranslated > 0 ? ` (${rejectedUntranslated} devolvidas sem traduzir — serão refeitas)` : "";
      const finishNote = resp.finish && resp.finish !== "stop" ? ` [finish=${resp.finish}]` : "";
      log(
        `Lote ${b.index + 1}/${batches.length} concluído em ${(reqMs / 1000).toFixed(1)}s: ${accepted.size}/${b.cues.length} falas · in ${fmtTok(resp.tokens.input)} / out ${fmtTok(resp.tokens.output)} / think ${fmtTok(resp.tokens.reasoning)}${finishNote}${extraNote}`
      );
      return parsed;
    };

    if (!activeGlossary && batches.length > 1) {
      log(
        `Backend ${this.config.backend} (${modelName}, reasoning=${this.config.reasoning}): lote 1/${batches.length} para gerar glossário...`
      );
      const first = await runBatch(batches[0], null, true);
      if (first.glossary) {
        extractedGlossary = first.glossary;
        activeGlossary = first.glossary;
        log(`Glossário extraído — disparando ${batches.length - 1} lotes restantes em paralelo...`);
      } else {
        log(`Disparando ${batches.length - 1} lotes restantes em paralelo...`);
      }
      await Promise.all(batches.slice(1).map((b) => runBatch(b, activeGlossary, false)));
    } else {
      log(
        `Backend ${this.config.backend} (${modelName}, reasoning=${this.config.reasoning}): disparando ${batches.length} lotes em paralelo (${opts.cues.length} falas)...`
      );
      const results = await Promise.all(
        batches.map((b, idx) => runBatch(b, activeGlossary, idx === 0 && !activeGlossary))
      );
      if (results[0]?.glossary) extractedGlossary = results[0].glossary;
    }

    // 2-pass parallel chunked recovery for missing or untranslated cues
    for (let pass = 1; pass <= 2; pass++) {
      const missing = opts.cues.filter((c) => !allTranslations.has(c.id));
      if (missing.length === 0) break;
      if (opts.signal?.aborted) throw new Error("CANCELLED");

      const recChunkSize = Math.min(80, Math.max(40, Math.floor(batchSize / 2)));
      const subChunks: Cue[][] = [];
      for (let i = 0; i < missing.length; i += recChunkSize) {
        subChunks.push(missing.slice(i, i + recChunkSize));
      }
      log(
        `Recuperando ${missing.length} falas faltantes/não traduzidas em ${subChunks.length} ${subChunks.length === 1 ? "lote" : "lotes"} (tentativa ${pass}/2)...`
      );

      await Promise.all(
        subChunks.map(async (sub, idx) => {
          if (opts.signal?.aborted) throw new Error("CANCELLED");
          const reqStart = Date.now();
          const instructions = this.buildInstructions(
            opts.showTitle,
            opts.sourceLang,
            activeGlossary,
            false
          );
          const userPrompt = `Translate ALL ${sub.length} subtitle cues below into natural, integral ${this.config.targetLang}. Do NOT leave any line in ${opts.sourceLang}:\n\n${this.encodeCues(sub)}`;
          const resp = await backend.complete({
            instructions,
            userText: userPrompt,
            title: `sub:${opts.videoId}:rec${pass}.${idx + 1}`,
            signal: opts.signal,
          });
          const reqMs = Date.now() - reqStart;
          recordTokens(resp.tokens);
          const parsed = this.parsePipeResponse(resp.text);
          const { accepted } = filterTranslatedMap(
            sub,
            parsed.map,
            opts.sourceLang,
            this.config.targetLang,
            this.config.stripHonorifics
          );
          for (const [id, text] of accepted.entries()) {
            allTranslations.set(id, text);
          }
          onRequest({
            label: `Recuperação ${pass}.${idx + 1}`,
            model: modelName,
            cuesSent: sub.length,
            cuesGot: accepted.size,
            input: resp.tokens.input,
            cacheRead: resp.tokens.cacheRead,
            output: resp.tokens.output,
            reasoning: resp.tokens.reasoning,
            reasoningText: resp.reasoningText,
            durationMs: reqMs,
            finish: resp.finish ?? "stop",
            at: Date.now(),
          });
          log(
            `Recuperação ${pass}.${idx + 1}: +${accepted.size}/${sub.length} falas (${(reqMs / 1000).toFixed(1)}s)`
          );
        })
      );
    }

    const stillMissing = opts.cues.filter((c) => !allTranslations.has(c.id));
    if (stillMissing.length > Math.max(5, Math.floor(opts.cues.length * 0.05))) {
      throw new Error(
        `Tradução incompleta para ${opts.videoId}: ${stillMissing.length}/${opts.cues.length} falas faltando ou sem traduzir.`
      );
    }

    return { translations: allTranslations, glossary: extractedGlossary, tokens: totalTokens };
  }
}
