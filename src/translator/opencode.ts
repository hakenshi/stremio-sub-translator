import { createOpencodeClient, type OpencodeClient } from "@opencode-ai/sdk";
import type { AppConfig } from "../config";
import type { LLMBackend, LLMRequest, PromptResult, TokenUsage } from "./types";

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
  if (password) h.Authorization = `Basic ${btoa(`opencode:${password}`)}`;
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
  throw new Error(`Timed out waiting for opencode serve after ${timeoutMs}ms.`);
}

export class OpenCodeBackend implements LLMBackend {
  private server: ManagedServer | null = null;
  private initPromise: Promise<ManagedServer> | null = null;

  constructor(private config: AppConfig) {}

  private async ensureServer(): Promise<ManagedServer> {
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
          model: `${this.config.provider}/${this.config.model}`,
        });
        url = srv.url.replace(/\/+$/, "");
        password = srv.password;
        close = srv.close;
      }

      const apiMode = await detectApiMode(url, password);
      const managed: ManagedServer = { url, password, apiMode, close };
      if (apiMode === "v1") {
        managed.v1Client = createOpencodeClient({ baseUrl: url, headers: authHeaders(password) });
      }
      this.server = managed;
      console.log(`[opencode] Ready at ${url} (api=${apiMode})`);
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

  async complete(req: LLMRequest): Promise<PromptResult> {
    if (req.signal?.aborted) throw new Error("CANCELLED");
    const srv = await this.ensureServer();
    if (srv.apiMode === "v2") return this.promptV2(srv, req);
    return {
      text: await this.promptV1(srv, req),
      tokens: { input: 0, cacheRead: 0, output: 0, reasoning: 0 },
    };
  }

  private async promptV2(srv: ManagedServer, req: LLMRequest): Promise<PromptResult> {
    const headers = authHeaders(srv.password);
    const noTimeoutFetch = (url: string, init: RequestInit) => {
      const request = new Request(url, { ...init, signal: req.signal });
      // @ts-ignore Bun-specific disable idle timeout for long completions
      request.timeout = false;
      return fetch(request);
    };

    const createRes = await noTimeoutFetch(`${srv.url}/api/session`, {
      method: "POST",
      headers,
      body: JSON.stringify({ title: req.title }),
    });
    if (!createRes.ok) {
      throw new Error(`OpenCode v2 session.create failed (${createRes.status}): ${await createRes.text()}`);
    }
    const created = (await createRes.json()) as { id?: string; data?: { id?: string } };
    const sessionId = created.id ?? created.data?.id;
    if (!sessionId) throw new Error(`OpenCode v2 session.create missing id`);

    const onAbort = () => {
      fetch(`${srv.url}/api/session/${sessionId}/abort`, { method: "POST", headers }).catch(() => {});
    };
    req.signal?.addEventListener("abort", onAbort, { once: true });

    try {
      // Explicitly select configured model (and optional reasoning variant) on session
      const modelPayload: Record<string, unknown> = {
        model: {
          providerID: this.config.provider,
          id: this.config.model,
        },
      };
      if (this.config.reasoning !== "off") {
        modelPayload.variant = this.config.reasoning;
      }
      const modelRes = await noTimeoutFetch(`${srv.url}/api/session/${sessionId}/model`, {
        method: "POST",
        headers,
        body: JSON.stringify(modelPayload),
      }).catch(() => null);
      if (modelRes && !modelRes.ok && modelPayload.variant) {
        // Retry without variant if the OpenCode model/server rejects variant
        await noTimeoutFetch(`${srv.url}/api/session/${sessionId}/model`, {
          method: "POST",
          headers,
          body: JSON.stringify({ model: modelPayload.model }),
        }).catch(() => {});
      }

      const fullPrompt = `${req.instructions}\n\n${req.userText}`;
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
      if (!waitRes.ok) throw new Error(`OpenCode v2 wait failed (${waitRes.status}): ${waitText}`);

      let waitErr: unknown = null;
      try {
        const waitJson = JSON.parse(waitText) as { error?: unknown; data?: { error?: unknown } };
        waitErr = waitJson?.error ?? waitJson?.data?.error ?? null;
      } catch {}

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
          content?: Array<{ type?: string; text?: string }>;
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
        if (errObj) throw new Error(formatOpenCodeError(errObj));
        throw new Error(`OpenCode v2 retornou resposta vazia (finish=${assistantMsg?.finish ?? "none"}).`);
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
      req.signal?.removeEventListener("abort", onAbort);
      fetch(`${srv.url}/api/session/${sessionId}`, { method: "DELETE", headers }).catch(() => {});
    }
  }

  private async promptV1(srv: ManagedServer, req: LLMRequest): Promise<string> {
    const client = srv.v1Client!;
    const created = await client.session.create({ body: { title: req.title } });
    const sessionId = created.data?.id;
    if (!sessionId) throw new Error(`OpenCode v1 session.create failed`);

    try {
      const resp = await client.session.prompt({
        path: { id: sessionId },
        body: {
          model: { providerID: this.config.provider, modelID: this.config.model },
          system: req.instructions,
          tools: DISABLED_TOOLS,
          parts: [{ type: "text", text: req.userText }],
        },
      });
      if (resp.error) throw new Error(`OpenCode v1 prompt error: ${JSON.stringify(resp.error)}`);
      const text = (resp.data?.parts ?? [])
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
}

const FALLBACK_MODELS = [
  "opencode/deepseek-v4.1-flash-free",
  "opencode/flint-v1.1-free",
  "opencode/hy4-flash-free",
  "opencode/mimo-v2.6-flash-free",
];

let cachedOpenCodeModels: { at: number; models: string[] } | null = null;

export async function listOpenCodeModels(): Promise<string[]> {
  if (cachedOpenCodeModels && Date.now() - cachedOpenCodeModels.at < 300_000) {
    return cachedOpenCodeModels.models;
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
      cachedOpenCodeModels = { at: Date.now(), models };
      return models;
    }
  } catch {
    // fallback
  }
  return FALLBACK_MODELS;
}
