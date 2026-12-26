import {
  FOOD_ANALYSIS_JSON_SCHEMA,
  FOOD_ANALYSIS_SYSTEM_PROMPT,
  FOOD_CHAT_SYSTEM_PROMPT,
  buildFoodAnalysisUserPrompt,
  buildFoodChatContextMessage,
  parseAndNormalizeFoodAnalysis,
} from "../prompts.ts";
import { runWithModelFallback, type ProviderError } from "../retry.ts";
import type {
  AIProvider,
  FoodAnalysisInput,
  FoodAnalysisResult,
  FoodChatInput,
} from "../types.ts";

export interface OpenAIProviderOptions {
  providerName: "openai" | "openai-compatible";
  apiKey?: string | null;
  models: string[];
  baseUrl?: string | null;
  fetchImpl?: typeof fetch;
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
  }>;
  error?: {
    message?: string;
  };
}

function extractMessageText(data: ChatCompletionResponse): string {
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .filter((part) => typeof part?.text === "string")
      .map((part) => part.text)
      .join("\n");
  }
  return "";
}

export class OpenAIProvider implements AIProvider {
  readonly name: "openai" | "openai-compatible";
  readonly models: string[];
  private readonly apiKey: string | null;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OpenAIProviderOptions) {
    this.name = options.providerName;
    this.models = options.models;
    this.apiKey = options.apiKey || null;
    this.baseUrl = (options.baseUrl || "https://api.openai.com/v1").replace(
      /\/+$/,
      ""
    );
    this.fetchImpl = options.fetchImpl || fetch;
  }

  private async postChatCompletion(
    body: Record<string, unknown>
  ): Promise<ChatCompletionResponse> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`;
    }

    const res = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

    const rawText = await res.text();
    let parsed: ChatCompletionResponse = {};
    try {
      parsed = rawText ? JSON.parse(rawText) : {};
    } catch {
      // Non-JSON error body
    }

    if (!res.ok) {
      const err: ProviderError = new Error(
        parsed?.error?.message ||
          rawText ||
          `${this.name} API request failed with HTTP ${res.status}`
      );
      err.status = res.status;
      throw err;
    }

    return parsed;
  }

  async analyzeFood(input: FoodAnalysisInput): Promise<FoodAnalysisResult> {
    const userContent: Array<Record<string, unknown>> = [
      { type: "text", text: buildFoodAnalysisUserPrompt(input.description) },
    ];

    if (input.imageBase64 && input.mimeType) {
      userContent.push({
        type: "image_url",
        image_url: {
          url: `data:${input.mimeType};base64,${input.imageBase64}`,
        },
      });
    }

    const messages = [
      { role: "system", content: FOOD_ANALYSIS_SYSTEM_PROMPT },
      { role: "user", content: userContent },
    ];

    const responseText = await runWithModelFallback(
      this.name,
      this.models,
      async (model) => {
        const baseBody: Record<string, unknown> = {
          model,
          messages,
        };

        if (this.name === "openai") {
          baseBody.response_format = {
            type: "json_schema",
            json_schema: {
              name: "food_analysis",
              strict: true,
              schema: FOOD_ANALYSIS_JSON_SCHEMA,
            },
          };
          const data = await this.postChatCompletion(baseBody);
          return extractMessageText(data);
        }

        // OpenAI-compatible servers (Ollama, OpenRouter, vLLM, Groq, etc.):
        // Try json_object first, gracefully fall back to prompt-enforced JSON if unsupported.
        try {
          const data = await this.postChatCompletion({
            ...baseBody,
            response_format: { type: "json_object" },
          });
          return extractMessageText(data);
        } catch (err: any) {
          const msg = String(err?.message || "").toLowerCase();
          if (
            err?.status === 400 &&
            (msg.includes("response_format") ||
              msg.includes("json_object") ||
              msg.includes("unsupported"))
          ) {
            const data = await this.postChatCompletion(baseBody);
            return extractMessageText(data);
          }
          throw err;
        }
      }
    );

    if (!responseText.trim()) {
      throw new Error(`Empty analysis response received from ${this.name}.`);
    }

    return parseAndNormalizeFoodAnalysis(responseText);
  }

  async foodChat(input: FoodChatInput): Promise<string> {
    const messages: Array<{ role: string; content: string }> = [
      {
        role: "system",
        content: `${FOOD_CHAT_SYSTEM_PROMPT}\n\n${buildFoodChatContextMessage(input)}`,
      },
    ];

    if (Array.isArray(input.history)) {
      for (const msg of input.history) {
        messages.push({
          role: msg.role === "assistant" ? "assistant" : "user",
          content: msg.content,
        });
      }
    }

    messages.push({ role: "user", content: input.question });

    const responseText = await runWithModelFallback(
      this.name,
      this.models,
      async (model) => {
        const data = await this.postChatCompletion({
          model,
          messages,
        });
        return extractMessageText(data);
      }
    );

    if (!responseText.trim()) {
      throw new Error(`Empty advice response received from ${this.name}.`);
    }

    return responseText;
  }
}
