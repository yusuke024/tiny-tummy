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

export interface AnthropicProviderOptions {
  apiKey: string;
  models: string[];
  baseUrl?: string | null;
  fetchImpl?: typeof fetch;
}

interface AnthropicContentBlock {
  type: string;
  text?: string;
  name?: string;
  input?: Record<string, unknown>;
}

interface AnthropicResponse {
  content?: AnthropicContentBlock[];
  error?: {
    message?: string;
  };
}

const SUPPORTED_ANTHROPIC_MEDIA_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

export class AnthropicAIProvider implements AIProvider {
  readonly name = "anthropic" as const;
  readonly models: string[];
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: AnthropicProviderOptions) {
    this.models = options.models;
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl || "https://api.anthropic.com").replace(
      /\/+$/,
      ""
    );
    this.fetchImpl = options.fetchImpl || fetch;
  }

  private async postMessage(
    body: Record<string, unknown>
  ): Promise<AnthropicResponse> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    });

    const rawText = await res.text();
    let parsed: AnthropicResponse = {};
    try {
      parsed = rawText ? JSON.parse(rawText) : {};
    } catch {
      // Non-JSON error body
    }

    if (!res.ok) {
      const err: ProviderError = new Error(
        parsed?.error?.message ||
          rawText ||
          `Anthropic API request failed with HTTP ${res.status}`
      );
      err.status = res.status;
      throw err;
    }

    return parsed;
  }

  async analyzeFood(input: FoodAnalysisInput): Promise<FoodAnalysisResult> {
    const userBlocks: Array<Record<string, unknown>> = [];

    if (input.imageBase64 && input.mimeType) {
      const normalizedMime = input.mimeType.toLowerCase();
      if (!SUPPORTED_ANTHROPIC_MEDIA_TYPES.has(normalizedMime)) {
        throw new Error(
          `Unsupported image format "${input.mimeType}" for Anthropic Claude. Please upload JPG, PNG, GIF, or WEBP.`
        );
      }
      userBlocks.push({
        type: "image",
        source: {
          type: "base64",
          media_type: normalizedMime,
          data: input.imageBase64,
        },
      });
    }

    userBlocks.push({
      type: "text",
      text: buildFoodAnalysisUserPrompt(input.description),
    });

    const resultPayload = await runWithModelFallback(
      "anthropic",
      this.models,
      async (model) => {
        const data = await this.postMessage({
          model,
          max_tokens: 1024,
          system: FOOD_ANALYSIS_SYSTEM_PROMPT,
          tools: [
            {
              name: "record_food_analysis",
              description:
                "Record the structured nutritional estimate for the baby food portion.",
              input_schema: FOOD_ANALYSIS_JSON_SCHEMA,
            },
          ],
          tool_choice: {
            type: "tool",
            name: "record_food_analysis",
          },
          messages: [
            {
              role: "user",
              content: userBlocks,
            },
          ],
        });

        const toolUse = data.content?.find(
          (block) =>
            block.type === "tool_use" && block.name === "record_food_analysis"
        );
        if (toolUse?.input) {
          return toolUse.input;
        }

        const textBlock = data.content?.find(
          (block) => block.type === "text" && typeof block.text === "string"
        );
        if (textBlock?.text) {
          return textBlock.text;
        }

        throw new Error("Empty analysis response received from Anthropic.");
      }
    );

    return parseAndNormalizeFoodAnalysis(resultPayload);
  }

  async foodChat(input: FoodChatInput): Promise<string> {
    const systemPrompt = `${FOOD_CHAT_SYSTEM_PROMPT}\n\n${buildFoodChatContextMessage(input)}`;

    // Anthropic requires strictly alternating user/assistant messages starting with user.
    const rawMessages: Array<{ role: "user" | "assistant"; content: string }> =
      [];

    if (Array.isArray(input.history)) {
      for (const msg of input.history) {
        const role = msg.role === "assistant" ? "assistant" : "user";
        const content = (msg.content || "").trim();
        if (!content) continue;
        if (rawMessages.length === 0 && role === "assistant") {
          continue;
        }
        const prev = rawMessages[rawMessages.length - 1];
        if (prev && prev.role === role) {
          prev.content = `${prev.content}\n\n${content}`;
        } else {
          rawMessages.push({ role, content });
        }
      }
    }

    const questionText = input.question.trim();
    const prev = rawMessages[rawMessages.length - 1];
    if (prev && prev.role === "user") {
      prev.content = `${prev.content}\n\n${questionText}`;
    } else {
      rawMessages.push({ role: "user", content: questionText });
    }

    const responseText = await runWithModelFallback(
      "anthropic",
      this.models,
      async (model) => {
        const data = await this.postMessage({
          model,
          max_tokens: 1024,
          system: systemPrompt,
          messages: rawMessages,
        });

        const text = (data.content || [])
          .filter((b) => b.type === "text" && typeof b.text === "string")
          .map((b) => b.text)
          .join("\n")
          .trim();

        if (!text) {
          throw new Error("Empty advice response received from Anthropic.");
        }
        return text;
      }
    );

    return responseText;
  }
}
