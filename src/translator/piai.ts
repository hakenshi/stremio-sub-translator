import type { Api, Model, ThinkingLevel } from "@earendil-works/pi-ai";
import { completeSimple } from "@earendil-works/pi-ai/compat";
import { getBuiltinModel, getBuiltinModels, getBuiltinProviders } from "@earendil-works/pi-ai/providers/all";
import type { AppConfig } from "../config";
import type { LLMBackend, LLMRequest, PromptResult, TokenUsage } from "./types";

const CUSTOM_PROVIDER_ID = "openai-compatible";

export function listPiAIProviders(): string[] {
  const builtin = getBuiltinProviders() as string[];
  return [CUSTOM_PROVIDER_ID, ...builtin];
}

export function listPiAIModels(provider: string): string[] {
  if (provider === CUSTOM_PROVIDER_ID) {
    return ["llama3.1", "qwen2.5:14b", "gpt-4o-mini", "deepseek-chat"];
  }
  try {
    const models = getBuiltinModels(provider as any);
    return models.map((m) => m.id);
  } catch {
    return [];
  }
}

export class PiAIBackend implements LLMBackend {
  constructor(private config: AppConfig) {}

  private resolveModel(): Model<Api> {
    const { provider, model: modelId, baseUrl } = this.config;

    // Custom OpenAI-compatible server (Ollama, LM Studio, vLLM, LiteLLM, custom gateway)
    if (provider === CUSTOM_PROVIDER_ID || baseUrl) {
      let existing: Model<Api> | undefined;
      if (provider !== CUSTOM_PROVIDER_ID) {
        try {
          existing = getBuiltinModel(provider as any, modelId as any);
        } catch {}
      }
      if (existing) {
        return { ...existing, baseUrl: baseUrl || existing.baseUrl };
      }
      return {
        id: modelId,
        name: modelId,
        api: "openai-completions",
        provider: provider as any,
        baseUrl: baseUrl || "http://127.0.0.1:11434/v1",
        reasoning: this.config.reasoning !== "off",
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 128_000,
        maxTokens: 16_384,
      };
    }

    let found: Model<Api> | undefined;
    try {
      found = getBuiltinModel(provider as any, modelId as any);
    } catch {
      found = undefined;
    }

    if (!found) {
      throw new Error(
        `Modelo "${provider}/${modelId}" não encontrado no catálogo do Pi AI. Use o provider "${CUSTOM_PROVIDER_ID}" (com Base URL) para modelos customizados.`
      );
    }
    return found;
  }

  async complete(req: LLMRequest): Promise<PromptResult> {
    if (req.signal?.aborted) throw new Error("CANCELLED");

    const model = this.resolveModel();
    const reasoning: ThinkingLevel | undefined =
      this.config.reasoning !== "off" ? (this.config.reasoning as ThinkingLevel) : undefined;

    const msg = await completeSimple(
      model,
      {
        systemPrompt: req.instructions,
        messages: [{ role: "user", content: req.userText, timestamp: Date.now() }],
      },
      {
        apiKey: this.config.apiKey || undefined,
        reasoning,
        temperature: this.config.temperature ?? undefined,
        signal: req.signal,
      }
    );

    if (msg.stopReason === "aborted") {
      throw new Error("CANCELLED");
    }
    if (msg.stopReason === "error") {
      throw new Error(msg.errorMessage || `Pi AI error (${model.provider}/${model.id})`);
    }

    const text = msg.content
      .filter((p): p is { type: "text"; text: string } => p.type === "text")
      .map((p) => p.text)
      .join("\n")
      .trim();

    const reasoningRaw = msg.content
      .filter((p): p is { type: "thinking"; thinking: string } => p.type === "thinking")
      .map((p) => p.thinking)
      .join("\n")
      .trim();

    if (!text) {
      throw new Error(`Pi AI retornou resposta vazia (stopReason=${msg.stopReason}).`);
    }

    const tokens: TokenUsage = {
      input: Number(msg.usage?.input ?? 0),
      cacheRead: Number(msg.usage?.cacheRead ?? 0),
      output: Number(msg.usage?.output ?? 0),
      reasoning: 0,
    };

    return {
      text,
      reasoningText: reasoningRaw ? reasoningRaw.slice(0, 12_000) : undefined,
      finish: msg.stopReason,
      tokens,
    };
  }
}
