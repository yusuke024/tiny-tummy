import type { AIConfig } from "../config.ts";
import { AnthropicAIProvider } from "./providers/anthropic.ts";
import { GeminiAIProvider } from "./providers/gemini.ts";
import { OpenAIProvider } from "./providers/openai.ts";
import type { AIProvider, AIProviderName } from "./types.ts";

export interface AIProviderSummary {
  provider: AIProviderName | null;
  providerLabel: string;
  model: string | null;
  thinkingLevel: string | null;
  configured: boolean;
}

const PROVIDER_LABELS: Record<AIProviderName, string> = {
  gemini: "Google Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic Claude",
  "openai-compatible": "OpenAI-Compatible AI",
};

export function createAIProvider(
  config: AIConfig,
  fetchImpl?: typeof fetch
): AIProvider {
  if (!config.configured || !config.provider) {
    throw new Error(
      config.configError ||
        "AI provider is not configured. Set AI_PROVIDER and AI_API_KEY in your environment."
    );
  }

  switch (config.provider) {
    case "gemini":
      return new GeminiAIProvider({
        apiKey: config.apiKey!,
        models: config.models,
        thinkingLevel: config.thinkingLevel,
        userAgent: config.userAgent,
      });

    case "openai":
      return new OpenAIProvider({
        providerName: "openai",
        apiKey: config.apiKey!,
        models: config.models,
        baseUrl: config.baseUrl,
        fetchImpl,
      });

    case "openai-compatible":
      return new OpenAIProvider({
        providerName: "openai-compatible",
        apiKey: config.apiKey,
        models: config.models,
        baseUrl: config.baseUrl!,
        fetchImpl,
      });

    case "anthropic":
      return new AnthropicAIProvider({
        apiKey: config.apiKey!,
        models: config.models,
        baseUrl: config.baseUrl,
        fetchImpl,
      });
  }
}

export function getAIProviderSummary(config: AIConfig): AIProviderSummary {
  return {
    provider: config.provider,
    providerLabel: config.provider ? PROVIDER_LABELS[config.provider] : "AI",
    model: config.models[0] || null,
    thinkingLevel: config.thinkingLevel,
    configured: config.configured,
  };
}
