import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import {
  FOOD_ANALYSIS_SYSTEM_PROMPT,
  FOOD_CHAT_SYSTEM_PROMPT,
  buildFoodAnalysisUserPrompt,
  buildFoodChatContextMessage,
  parseAndNormalizeFoodAnalysis,
} from "../prompts.ts";
import { runWithModelFallback } from "../retry.ts";
import type {
  AIProvider,
  AIThinkingLevel,
  FoodAnalysisInput,
  FoodAnalysisResult,
  FoodChatInput,
} from "../types.ts";

export interface GeminiProviderOptions {
  apiKey: string;
  models: string[];
  thinkingLevel?: AIThinkingLevel | null;
  userAgent?: string | null;
}

const SDK_THINKING_LEVEL_MAP: Record<AIThinkingLevel, ThinkingLevel> = {
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
  xhigh: ThinkingLevel.XHIGH,
};

function supportsThinkingLevel(modelName: string): boolean {
  const lower = modelName.toLowerCase();
  return (
    lower.startsWith("gemini-4") ||
    lower.startsWith("gemini-helium") ||
    lower.startsWith("gemini-3")
  );
}

export class GeminiAIProvider implements AIProvider {
  readonly name = "gemini" as const;
  readonly models: string[];
  private readonly thinkingLevel: AIThinkingLevel | null;
  private readonly client: GoogleGenAI;

  constructor(options: GeminiProviderOptions) {
    this.models = options.models;
    this.thinkingLevel = options.thinkingLevel ?? null;
    this.client = new GoogleGenAI({
      apiKey: options.apiKey,
      ...(options.userAgent
        ? {
            httpOptions: {
              headers: {
                "User-Agent": options.userAgent,
              },
            },
          }
        : {}),
    });
  }

  private buildThinkingConfig(model: string) {
    if (!this.thinkingLevel || !supportsThinkingLevel(model)) {
      return undefined;
    }
    return {
      thinkingLevel: SDK_THINKING_LEVEL_MAP[this.thinkingLevel],
    };
  }

  private async generateWithOptionalThinking(
    model: string,
    parts: any[],
    config: Record<string, unknown>
  ) {
    const thinkingConfig = this.buildThinkingConfig(model);
    if (!thinkingConfig) {
      return this.client.models.generateContent({
        model,
        contents: { parts },
        config,
      });
    }

    try {
      return await this.client.models.generateContent({
        model,
        contents: { parts },
        config: {
          ...config,
          thinkingConfig,
        },
      });
    } catch (err: any) {
      const msg = String(err?.message || "").toLowerCase();
      if (msg.includes("thinking") && (msg.includes("unsupported") || msg.includes("invalid"))) {
        return this.client.models.generateContent({
          model,
          contents: { parts },
          config,
        });
      }
      throw err;
    }
  }

  async analyzeFood(input: FoodAnalysisInput): Promise<FoodAnalysisResult> {
    const parts: any[] = [];

    if (input.imageBase64 && input.mimeType) {
      parts.push({
        inlineData: {
          data: input.imageBase64,
          mimeType: input.mimeType,
        },
      });
    }

    parts.push({ text: buildFoodAnalysisUserPrompt(input.description) });

    const response = await runWithModelFallback("gemini", this.models, (model) =>
      this.generateWithOptionalThinking(model, parts, {
        systemInstruction: FOOD_ANALYSIS_SYSTEM_PROMPT,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            foodName: {
              type: Type.STRING,
              description: "Estimated food or drink item name.",
            },
            calories: {
              type: Type.INTEGER,
              description: "Calorie estimation in kcal (integer).",
            },
            waterMl: {
              type: Type.INTEGER,
              description:
                "Moisture or liquid volume estimation in milliliters (ml, integer). Very important for water sync tracking.",
            },
            confidence: {
              type: Type.NUMBER,
              description: "Overall confidence score (0.0 to 1.0).",
            },
            description: {
              type: Type.STRING,
              description:
                "Explain serving size assumed, allergen info, suitable age (e.g. 4-6 months, 8+ months), texture recommendations, choking precaution, and infant feeding tips.",
            },
          },
          required: [
            "foodName",
            "calories",
            "waterMl",
            "confidence",
            "description",
          ],
        },
      })
    );

    if (!response?.text) {
      throw new Error("Empty analysis response received from Gemini.");
    }

    return parseAndNormalizeFoodAnalysis(response.text);
  }

  async foodChat(input: FoodChatInput): Promise<string> {
    const chatParts: any[] = [
      { text: buildFoodChatContextMessage(input) },
    ];

    if (Array.isArray(input.history) && input.history.length > 0) {
      for (const msg of input.history) {
        chatParts.push({
          text: `${msg.role === "user" ? "Parent" : "Specialist AI"}: ${msg.content}`,
        });
      }
    }

    chatParts.push({ text: `Parent: ${input.question}` });

    const response = await runWithModelFallback("gemini", this.models, (model) =>
      this.generateWithOptionalThinking(model, chatParts, {
        systemInstruction: FOOD_CHAT_SYSTEM_PROMPT,
      })
    );

    if (!response?.text) {
      throw new Error("Empty advice response received from Gemini.");
    }

    return response.text;
  }
}
