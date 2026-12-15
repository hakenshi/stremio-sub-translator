import { createOpencodeClient, type OpencodeClient } from "@opencode-ai/sdk";
import type { AppConfig } from "./config";
import type { RequestMetric } from "./db";
import type { Cue } from "./parser";

export interface TokenUsage {
  input: number;
  cacheRead: number;
  output: number;
  reasoning: number;
}

export interface TranslationOutput {
  translations: Map<number, string>;
  glossary?: string;
  tokens: TokenUsage;
}

interface PromptResult {
  text: string;
  reasoningText?: string;
  finish?: string;
  tokens: TokenUsage;
}

function fmtTok(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

interface ManagedServer {
  url: string;
  password: string | null;
  apiMode: "v2" | "v1";
  v1Client?: OpencodeClient;
  close: () => void;
}

const DISABLED_TOOLS: Record<string, boolean> = {
  bash: false,
  read: false,
  write: false,
  edit: false,
  glob: false,
  grep: false,
  webfetch: false,
  websearch: false,
  task: false,
  todowrite: false,
  todoread: false,
};

function authHeaders(password: string | null): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (password) {
    h.Authorization = `Basic ${btoa(`opencode:${password}`)}`;
  }
  return h;
}

function formatOpenCodeError(err: unknown): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const e = err as {
      type?: string;
      name?: string;
      message?: string;
      status?: number;
      retryAfterMs?: number;
      data?: { message?: string };
    };
    const msg = e.message || e.data?.message || JSON.stringify(err);
    const parts = [e.status ? `HTTP ${e.status}` : null, e.type || e.name || null].filter(Boolean);
    const retry =
      typeof e.retryAfterMs === "number" && e.retryAfterMs > 0
        ? ` (tente novamente em ~${Math.ceil(e.retryAfterMs / 60_000)} min)`
        : "";
    return `${parts.length ? `[${parts.join(" · ")}] ` : ""}${msg}${retry}`;
  }
  return String(err);
}

async function detectApiMode(baseUrl: string, password: string | null): Promise<"v2" | "v1"> {
  try {
    const res = await fetch(`${baseUrl}/api/session`, {
      method: "GET",
      headers: authHeaders(password),
      signal: AbortSignal.timeout(3_000),
    });
    if (res.ok) return "v2";
  } catch {
    // fallback to v1
  }
  return "v1";
}

async function startManagedOpencodeServer(opts: {
  hostname: string;
  port: number;
  model: string;
  timeoutMs?: number;
}): Promise<{ url: string; password: string | null; close: () => void }> {
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const proc = Bun.spawn(
    ["opencode", "serve", `--hostname=${opts.hostname}`, `--port=${opts.port}`],
    {
      stdout: "pipe",
      stderr: "pipe",
      env: {
        ...process.env,
        OPENCODE_CONFIG_CONTENT: JSON.stringify({ model: opts.model }),
      },
    }
  );

  let url: string | null = null;
  let password: string | null = null;
  let captured = "";
  const deadline = Date.now() + timeoutMs;

  const readStream = async (stream: ReadableStream<Uint8Array> | null) => {
    if (!stream) return;
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        captured += decoder.decode(value, { stream: true });
        for (const line of captured.split(/\r?\n/)) {
          if (!url) {
            const m = line.match(/server listening on\s+(https?:\/\/[^\s]+)/i);
            if (m) url = m[1];
          }
          if (!password) {
            const pm = line.match(/server password\s+([^\s]+)/i);
            if (pm) password = pm[1];
          }
        }
      }
    } catch {
      // stream closed on shutdown
    }
  };

  void readStream(proc.stdout);
  void readStream(proc.stderr);

  while (Date.now() < deadline) {
    if (url) {
      await Bun.sleep(150);
      return {
        url,
        password,
        close: () => {
          try {
            proc.kill();
          } catch {}
        },
      };
    }
    if (proc.exitCode !== null) {
      throw new Error(`opencode serve exited early (${proc.exitCode}): ${captured.trim()}`);
    }
    await Bun.sleep(50);
  }

  try {
    proc.kill();
  } catch {}
  throw new Error(`Timed out waiting for opencode serve after ${timeoutMs}ms. Output: ${captured.trim()}`);
}

export class OpenCodeTranslator {
  private server: ManagedServer | null = null;
  private initPromise: Promise<ManagedServer> | null = null;

  constructor(private config: AppConfig) {}

  async ensureServer(): Promise<ManagedServer> {
    if (this.server) return this.server;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      let url: string;
      let password: string | null;
      let close = () => {};

      if (this.config.opencodeServerUrl) {
        url = this.config.opencodeServerUrl.replace(/\/+$/, "");
        password = process.env.OPENCODE_SERVER_PASSWORD || null;
      } else {
        const srv = await startManagedOpencodeServer({
          hostname: "127.0.0.1",
          port: this.config.opencodePort,
          model: `${this.config.opencodeProvider}/${this.config.opencodeModel}`,
        });
        url = srv.url.replace(/\/+$/, "");
        password = srv.password;
        close = srv.close;
      }

      const apiMode = await detectApiMode(url, password);
      const managed: ManagedServer = {
        url,
        password,
        apiMode,
        close,
      };
      if (apiMode === "v1") {
        managed.v1Client = createOpencodeClient({
          baseUrl: url,
          headers: authHeaders(password),
        });
      }

      this.server = managed;
      console.log(
        `[translator] OpenCode ready at ${url} (api=${apiMode}, model=${this.config.opencodeProvider}/${this.config.opencodeModel})`
      );
      return managed;
    })();

    try {
      return await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  close() {
    this.server?.close();
    this.server = null;
    this.initPromise = null;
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

    return `You are an expert subtitle translator producing natural, INTEGRAL subtitles in ${this.config.targetLang}.
Do NOT use any tools, do NOT inspect files, and do NOT run commands—reply directly with the translated text only.
Show: "${showTitle}" | Source language: ${sourceLang} | Target language: ${this.config.targetLang}.

CORE RULES:
1. INTEGRAL FIDELITY: Translate 100% of every single cue line and nuance spoken in the original. NEVER summarize, condense, omit, censor, or soften dialogue.
2. NATURAL SPOKEN ${this.config.targetLang.toUpperCase()} (NEVER LITERAL / ROBOTIC): Translate idioms, humor, cadence, and character voice naturally as people actually speak. Avoid stiff word-for-word machine-translation phrasing.
3. ${honorificRule}
4. CLOSED CAPTIONS & FURIGANA: Source lines may include speaker tags like （六花） or furigana like 富樫(とがし). Use speaker tags to infer grammatical gender and tone accurately, then OMIT speaker tags, furigana, and full-width brackets （） from your output. Leave zero untranslated source-language characters.
5. STRICT OUTPUT FORMAT:
   - Input lines have the format: <id>|<text> (where \\n represents a subtitle line break).
   - Output ONLY the translated lines in the EXACT same format: <id>|<translated text>
   - Preserve every single numeric <id> on its own line. Use \\n for multi-line cues.
   - Do NOT add explanations, markdown code fences, or extra commentary.${glossarySection}${glossaryRequest}`;
  }

  private async promptV2(
    srv: ManagedServer,
    instructions: string,
    userText: string,
    title: string,
    signal?: AbortSignal
  ): Promise<PromptResult> {
    if (signal?.aborted) throw new Error("CANCELLED");
    const headers = authHeaders(srv.password);
    const noTimeoutFetch = (url: string, init: RequestInit) => {
      const req = new Request(url, { ...init, signal });
      // @ts-ignore Bun-specific disable idle timeout for long completions
      req.timeout = false;
      return fetch(req);
    };

    const createRes = await noTimeoutFetch(`${srv.url}/api/session`, {
      method: "POST",
      headers,
      body: JSON.stringify({ title }),
    });
    if (!createRes.ok) {
      throw new Error(`OpenCode v2 session.create failed (${createRes.status}): ${await createRes.text()}`);
    }
    const created = (await createRes.json()) as { data?: { id?: string } };
    const sessionId = created.data?.id;
    if (!sessionId) {
      throw new Error(`OpenCode v2 session.create returned no id: ${JSON.stringify(created)}`);
    }

    const onAbort = () => {
      fetch(`${srv.url}/api/session/${sessionId}/interrupt`, { method: "POST", headers }).catch(() => {});
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      // Explicitly select configured model on session (handles external servers too)
      await noTimeoutFetch(`${srv.url}/api/session/${sessionId}/model`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: {
            providerID: this.config.opencodeProvider,
            id: this.config.opencodeModel,
          },
        }),
      }).catch(() => {});

      const fullPrompt = `${instructions}\n\n${userText}`;
      const promptRes = await noTimeoutFetch(`${srv.url}/api/session/${sessionId}/prompt`, {
        method: "POST",
        headers,
        body: JSON.stringify({ text: fullPrompt }),
      });
      if (!promptRes.ok) {
        throw new Error(`OpenCode v2 prompt failed (${promptRes.status}): ${await promptRes.text()}`);
      }

      const waitRes = await noTimeoutFetch(
        `${srv.url}/api/experimental/session/${sessionId}/wait`,
        { method: "POST", headers }
      );
      const waitText = await waitRes.text();
      if (!waitRes.ok) {
        throw new Error(`OpenCode v2 wait failed (${waitRes.status}): ${waitText}`);
      }
      let waitErr: unknown = null;
      try {
        const waitJson = JSON.parse(waitText) as { error?: unknown; data?: { error?: unknown } };
        waitErr = waitJson?.error ?? waitJson?.data?.error ?? null;
      } catch {
        // non-JSON wait response is fine
      }

      const msgRes = await noTimeoutFetch(`${srv.url}/api/session/${sessionId}/message`, {
        method: "GET",
        headers,
      });
      if (!msgRes.ok) {
        throw new Error(`OpenCode v2 message.list failed (${msgRes.status}): ${await msgRes.text()}`);
      }
      const msgJson = (await msgRes.json()) as {
        error?: unknown;
        data?: Array<{
          type?: string;
          finish?: string;
          error?: unknown;
          tokens?: {
            input?: number;
            output?: number;
            reasoning?: number;
            cache?: { read?: number; write?: number };
          };
          content?: Array<{ type?: string; text?: string; error?: unknown }>;
        }>;
      };
      const assistantMsg = (msgJson.data ?? []).find((m) => m.type === "assistant");
      const text = (assistantMsg?.content ?? [])
        .filter((p) => p.type === "text" && typeof p.text === "string")
        .map((p) => p.text!)
        .join("\n")
        .trim();
      const reasoningRaw = (assistantMsg?.content ?? [])
        .filter((p) => p.type === "reasoning" && typeof p.text === "string")
        .map((p) => p.text!)
        .join("\n")
        .trim();
      const reasoningText = reasoningRaw ? reasoningRaw.slice(0, 12_000) : undefined;

      if (!text) {
        const errObj =
          assistantMsg?.error ??
          msgJson.error ??
          waitErr ??
          (msgJson.data ?? []).find((m) => m.error)?.error;
        if (errObj) {
          throw new Error(formatOpenCodeError(errObj));
        }
        throw new Error(
          `OpenCode v2 retornou resposta vazia (finish=${assistantMsg?.finish ?? "none"}).`
        );
      }
      const rawTok = assistantMsg?.tokens ?? {};
      const tokens: TokenUsage = {
        input: Number(rawTok.input ?? 0),
        cacheRead: Number(rawTok.cache?.read ?? 0),
        output: Number(rawTok.output ?? 0),
        reasoning: Number(rawTok.reasoning ?? 0),
      };
      return { text, reasoningText, finish: assistantMsg?.finish, tokens };
    } finally {
      signal?.removeEventListener("abort", onAbort);
      fetch(`${srv.url}/api/session/${sessionId}`, { method: "DELETE", headers }).catch(() => {});
    }
  }

  private async promptV1(
    srv: ManagedServer,
    instructions: string,
    userText: string,
    title: string
  ): Promise<string> {
    const client = srv.v1Client!;
    const created = await client.session.create({ body: { title } });
    const sessionId = created.data?.id;
    if (!sessionId) {
      throw new Error(`OpenCode v1 session.create failed: ${JSON.stringify(created.error)}`);
    }

    try {
      const resp = await client.session.prompt({
        path: { id: sessionId },
        body: {
          model: {
            providerID: this.config.opencodeProvider,
            modelID: this.config.opencodeModel,
          },
          system: instructions,
          tools: DISABLED_TOOLS,
          parts: [{ type: "text", text: userText }],
        },
      });
      if (resp.error) {
        throw new Error(`OpenCode v1 prompt error: ${JSON.stringify(resp.error)}`);
      }
      const parts = resp.data?.parts ?? [];
      const text = parts
        .filter((p: any) => p?.type === "text" && typeof p.text === "string")
        .map((p: any) => p.text)
        .join("\n")
        .trim();
      if (!text) throw new Error("OpenCode v1 returned empty response.");
      return text;
    } finally {
      client.session.delete({ path: { id: sessionId } }).catch(() => {});
    }
  }

  private async promptOnce(
    instructions: string,
    userText: string,
    title: string,
    signal?: AbortSignal
  ): Promise<PromptResult> {
    if (signal?.aborted) throw new Error("CANCELLED");
    const srv = await this.ensureServer();
    if (srv.apiMode === "v2") {
      return this.promptV2(srv, instructions, userText, title, signal);
    }
    return {
      text: await this.promptV1(srv, instructions, userText, title),
      tokens: { input: 0, cacheRead: 0, output: 0, reasoning: 0 },
    };
  }

  private parsePipeResponse(raw: string): {
    map: Map<number, string>;
    glossary?: string;
  } {
    let glossary: string | undefined;
    let body = raw;
    const gm = raw.match(/<GLOSSARY>([\s\S]*?)<\/GLOSSARY>/i);
    if (gm) {
      glossary = gm[1].trim();
      body = raw.replace(gm[0], "").trim();
    }

    body = body.replace(/^```[^\n]*\n?/gm, "").replace(/```$/gm, "");

    const map = new Map<number, string>();
    for (const line of body.split(/\r?\n/)) {
      const m = line.match(/^\s*(\d+)\s*\|\s*(.+)$/);
      if (!m) continue;
      const id = Number(m[1]);
      const val = m[2].replace(/\\n/g, "\n").trim();
      if (val) map.set(id, val);
    }
    return { map, glossary };
  }

  private encodeCues(cues: Cue[]): string {
    return cues
      .map((c) => `${c.id}|${c.text.replace(/\r?\n/g, "\\n")}`)
      .join("\n");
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
    const modelName = `${this.config.opencodeProvider}/${this.config.opencodeModel}`;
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
    const batches: Array<{ index: number; cues: Cue[]; prevContext: Cue[] }> = [];
    for (let i = 0; i < opts.cues.length; i += batchSize) {
      batches.push({
        index: batches.length,
        cues: opts.cues.slice(i, i + batchSize),
        prevContext: opts.cues.slice(Math.max(0, i - 3), i),
      });
    }

    let activeGlossary = opts.glossary;

    const runBatch = async (
      b: { index: number; cues: Cue[]; prevContext: Cue[] },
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
      const ctxBlock =
        b.prevContext.length > 0
          ? `READ-ONLY CONTEXT (previous lines for continuity — DO NOT output these IDs):\n${this.encodeCues(b.prevContext)}\n\n`
          : "";
      const userPrompt = `${ctxBlock}Translate ALL ${b.cues.length} subtitle cues below into natural, integral ${this.config.targetLang}:\n\n${this.encodeCues(b.cues)}`;

      const resp = await this.promptOnce(
        instructions,
        userPrompt,
        `sub:${opts.videoId}:b${b.index + 1}`,
        opts.signal
      );
      const reqMs = Date.now() - reqStart;
      recordTokens(resp.tokens);
      const parsed = this.parsePipeResponse(resp.text);
      const validIds = new Set(b.cues.map((c) => c.id));
      let matched = 0;
      for (const [id, text] of parsed.map) {
        if (validIds.has(id)) {
          allTranslations.set(id, text);
          matched++;
        }
      }
      const label = `Lote ${b.index + 1}/${batches.length}`;
      onRequest({
        label,
        model: modelName,
        cuesSent: b.cues.length,
        cuesGot: matched,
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
        `${label}: ${matched}/${b.cues.length} falas (${(reqMs / 1000).toFixed(1)}s)` +
          ` · in ${fmtTok(resp.tokens.input)}${resp.tokens.cacheRead ? ` (+${fmtTok(resp.tokens.cacheRead)} cache)` : ""}` +
          ` / out ${fmtTok(resp.tokens.output)} / think ${fmtTok(resp.tokens.reasoning)}` +
          (resp.finish && resp.finish !== "stop" ? ` [finish=${resp.finish}]` : "")
      );
      return parsed.glossary;
    };

    if (activeGlossary || batches.length === 1) {
      // Glossary already exists (or single batch) -> spawn ALL batch agents in parallel!
      log(
        `Disparando ${batches.length} agente${batches.length > 1 ? "s" : ""} em paralelo (${opts.cues.length} falas) em ${this.config.opencodeProvider}/${this.config.opencodeModel}...`
      );
      const glossaries = await Promise.all(
        batches.map((b) => runBatch(b, activeGlossary, !activeGlossary && b.index === 0))
      );
      if (!activeGlossary && glossaries[0]) {
        extractedGlossary = glossaries[0];
        activeGlossary = glossaries[0];
        log("Glossário da série extraído e salvo");
      }
    } else {
      // Brand new series: run batch 1 first to establish glossary, then fan out batches 2..N in parallel!
      log(
        `Lote 1/${batches.length} rodando primeiro para gerar o glossário (${batches[0].cues.length} falas)...`
      );
      const g = await runBatch(batches[0], null, true);
      if (g) {
        extractedGlossary = g;
        activeGlossary = g;
        log("Glossário da série extraído — disparando lotes restantes em paralelo");
      }
      const rest = batches.slice(1);
      log(`Disparando ${rest.length} agentes em paralelo (lotes 2..${batches.length})...`);
      await Promise.all(rest.map((b) => runBatch(b, activeGlossary, false)));
    }

    // Automatic parallel chunked recovery pass for ANY missing cues (up to 2 passes)
    for (let pass = 1; pass <= 2; pass++) {
      if (opts.signal?.aborted) break;
      const missing = opts.cues.filter((c) => !allTranslations.has(c.id));
      if (missing.length === 0) break;
      log(`Recuperando ${missing.length} falas faltantes em paralelo (tentativa ${pass})...`);
      const retryBatchSize = 100;
      const subBatches: Cue[][] = [];
      for (let i = 0; i < missing.length; i += retryBatchSize) {
        subBatches.push(missing.slice(i, i + retryBatchSize));
      }
      await Promise.all(
        subBatches.map(async (sub, idx) => {
          if (opts.signal?.aborted) return;
          const instructions = this.buildInstructions(
            opts.showTitle,
            opts.sourceLang,
            activeGlossary,
            false
          );
          const reqStart = Date.now();
          const resp = await this.promptOnce(
            instructions,
            `Translate these ${sub.length} missing subtitle cues into natural, integral ${this.config.targetLang}:\n\n${this.encodeCues(sub)}`,
            `sub:${opts.videoId}:r${pass}_${idx}`,
            opts.signal
          );
          const reqMs = Date.now() - reqStart;
          recordTokens(resp.tokens);
          const parsed = this.parsePipeResponse(resp.text);
          for (const [id, text] of parsed.map) {
            allTranslations.set(id, text);
          }
          onRequest({
            label: `Recuperação ${pass}.${idx + 1}`,
            model: modelName,
            cuesSent: sub.length,
            cuesGot: parsed.map.size,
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
            `Recuperação ${pass}.${idx + 1}: +${parsed.map.size}/${sub.length} falas (${(reqMs / 1000).toFixed(1)}s) · in ${fmtTok(resp.tokens.input)} / out ${fmtTok(resp.tokens.output)} / think ${fmtTok(resp.tokens.reasoning)}`
          );
        })
      );
      log(`Após recuperação ${pass}: ${allTranslations.size}/${opts.cues.length} falas traduzidas`);
    }

    const stillMissing = opts.cues.filter((c) => !allTranslations.has(c.id));
    if (stillMissing.length > Math.max(5, Math.floor(opts.cues.length * 0.05))) {
      throw new Error(
        `Translation incomplete for ${opts.videoId}: missing ${stillMissing.length}/${opts.cues.length} cues.`
      );
    }

    return { translations: allTranslations, glossary: extractedGlossary, tokens: totalTokens };
  }
}

const FALLBACK_MODELS = [
  "opencode/deepseek-v4.1-flash-free",
  "opencode/flint-v1.1-free",
  "opencode/hy4-flash-free",
  "opencode/mimo-v2.6-flash-free",
];

let cachedModels: { at: number; models: string[] } | null = null;

export async function listAvailableModels(): Promise<string[]> {
  if (cachedModels && Date.now() - cachedModels.at < 300_000) {
    return cachedModels.models;
  }
  try {
    const proc = Bun.spawn(["opencode", "models"], { stdout: "pipe", stderr: "pipe" });
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    const models = out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.includes("/") && !l.startsWith(">") && !l.includes(" "));
    if (models.length > 0) {
      cachedModels = { at: Date.now(), models };
      return models;
    }
  } catch {
    // fall back to built-in free models
  }
  return FALLBACK_MODELS;
}
