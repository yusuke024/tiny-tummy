/**
 * Minimal, zero-dependency BYOK Vision & Chat LLM adapter for TinyTummy.
 * Modeled after ZuKanji's browser-direct adapter: calls Google Gemini, OpenAI (GPT),
 * Anthropic (Claude), or any OpenAI-compatible endpoint directly from the browser
 * using the user's own API key (stored strictly in localStorage).
 */

export type ProviderId = "gemini" | "openai" | "anthropic" | "custom";

export type GeminiThinkingLevel =
  | "minimal"
  | "low"
  | "medium"
  | "high"
  | "xhigh"
  | "off";

export interface ProviderGuide {
  url: string;
  urlLabel: string;
  steps: string[];
}

export interface ProviderSpec {
  id: ProviderId;
  label: string;
  shortLabel: string;
  tagline: string;
  defaultModel: string;
  defaultBaseUrl?: string;
  presets: string[];
  keyPlaceholder: string;
  requiresKey: boolean;
  guide: ProviderGuide;
}

export interface AiConfig {
  provider: ProviderId;
  apiKeys: Record<ProviderId, string>;
  models: Record<ProviderId, string>;
  geminiThinkingLevel: GeminiThinkingLevel;
  customBaseUrl: string;
  customLocalNoKey: boolean;
}

export interface ActiveProviderState {
  providerId: ProviderId;
  spec: ProviderSpec;
  apiKey: string;
  model: string;
  baseUrl: string;
  customLocalNoKey: boolean;
  geminiThinkingLevel: GeminiThinkingLevel;
  hasAuth: boolean;
  isReady: boolean;
  hasAnySavedKey: boolean;
}

export interface VisionImagePayload {
  base64: string;
  mimeType: string;
  dataUrl: string;
  width: number;
  height: number;
}

export interface FoodAnalysisInput {
  imageBase64?: string;
  mimeType?: string;
  description?: string;
}

export interface FoodAnalysisResult {
  foodName: string;
  calories: number;
  waterMl: number;
  confidence: number;
  description: string;
}

export interface FoodChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface FoodChatInput {
  foodName: string;
  originalNotes?: string;
  question: string;
  history?: FoodChatMessage[];
  babyName?: string;
  babyAge?: string;
  babySex?: string;
}

export interface ProviderRequest {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export interface RequestOptions {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

export const AI_CONFIG_STORAGE_KEY = "tinytummy_ai_config_v1";

export const PROVIDERS: Record<ProviderId, ProviderSpec> = {
  gemini: {
    id: "gemini",
    label: "Google Gemini",
    shortLabel: "Gemini",
    tagline: "Helium & Flash vision",
    defaultModel: "gemini-4-helium",
    presets: [
      "gemini-4-helium",
      "gemini-4-hydrogen",
      "gemini-2.5-flash",
      "gemini-2.5-pro",
      "gemini-2.5-flash-lite",
    ],
    keyPlaceholder: "AIza…",
    requiresKey: true,
    guide: {
      url: "https://aistudio.google.com/apikey",
      urlLabel: "Open Google AI Studio",
      steps: [
        "Sign in with your Google account in Google AI Studio (or Google Cloud Credentials).",
        'Click "Create API key" and copy the key starting with AIza…',
        "Paste it above. Tip: in GCP you can restrict the key to Generative Language API and this site's referrer.",
      ],
    },
  },
  openai: {
    id: "openai",
    label: "OpenAI (GPT)",
    shortLabel: "OpenAI",
    tagline: "GPT-4o & GPT-4.1 vision",
    defaultModel: "gpt-4o-mini",
    presets: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1"],
    keyPlaceholder: "sk-…",
    requiresKey: true,
    guide: {
      url: "https://platform.openai.com/api-keys",
      urlLabel: "Open OpenAI API Keys",
      steps: [
        "Sign in to OpenAI Platform and ensure API billing credits are available.",
        'Click "Create new secret key" and copy the key starting with sk-…',
        "Paste it above, then pick a vision-capable model like gpt-4o-mini or gpt-4.1-mini.",
      ],
    },
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic (Claude)",
    shortLabel: "Claude",
    tagline: "Claude Sonnet & Haiku",
    defaultModel: "claude-sonnet-4-5",
    presets: [
      "claude-sonnet-4-5",
      "claude-haiku-4-5",
      "claude-sonnet-4-20250514",
      "claude-3-5-sonnet-latest",
    ],
    keyPlaceholder: "sk-ant-…",
    requiresKey: true,
    guide: {
      url: "https://console.anthropic.com/settings/keys",
      urlLabel: "Open Anthropic Console",
      steps: [
        "Sign in to the Anthropic Console and open Settings → API Keys.",
        'Click "Create Key" and copy the key starting with sk-ant-…',
        "Paste it above. Direct browser requests are supported automatically.",
      ],
    },
  },
  custom: {
    id: "custom",
    label: "Custom / Local",
    shortLabel: "Custom",
    tagline: "OpenRouter, Groq, Ollama",
    defaultModel: "google/gemini-2.5-flash",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    presets: [
      "google/gemini-2.5-flash",
      "openai/gpt-4o-mini",
      "anthropic/claude-sonnet-4.5",
    ],
    keyPlaceholder: "Paste key (or enable local no-key mode)",
    requiresKey: false,
    guide: {
      url: "https://openrouter.ai/keys",
      urlLabel: "Open OpenRouter Keys",
      steps: [
        "Enter any OpenAI-compatible Base URL (e.g. https://openrouter.ai/api/v1 or http://localhost:11434/v1).",
        'Paste your provider API key, or check "Local server without API key" for Ollama / LM Studio (set OLLAMA_ORIGINS="*" for browser CORS).',
        'Click "Refresh models" or select/type a vision model ID below.',
      ],
    },
  },
};

export const FOOD_ANALYSIS_SYSTEM_PROMPT = `You are an expert pediatric dietitian and infant nutritional specialist AI.
Your main job is to analyze uploaded baby food imagery or text details to extract:
1. Food/Beverage Name (descriptive, clear, developmental friendly)
2. Calories (kcal, integer)
3. Water input/moisture content (ml, integer)
4. Confidence estimate (0.0 to 1.0)
5. Custom description (Assumed portion, allergens, feeding age guide e.g., 6+ months, texture guidelines, safety/choking notes, and quick developmental feeding tips).

Return the parsed response strictly as a single JSON object matching the required schema.`;

export const FOOD_CHAT_SYSTEM_PROMPT =
  "You are an affectionate, professional infant feeding specialist AI. Directly address the parent's concern with safe, clear developmental insights. Address target age limits. Avoid generic text blocks; use clean spacing and bullet points.";

export const FOOD_ANALYSIS_JSON_SCHEMA = {
  type: "object",
  properties: {
    foodName: {
      type: "string",
      description: "Estimated food or drink item name.",
    },
    calories: {
      type: "integer",
      description: "Calorie estimation in kcal (integer).",
    },
    waterMl: {
      type: "integer",
      description:
        "Moisture or liquid volume estimation in milliliters (ml, integer). Very important for water sync tracking.",
    },
    confidence: {
      type: "number",
      description: "Overall confidence score (0.0 to 1.0).",
    },
    description: {
      type: "string",
      description:
        "Explain serving size assumed, allergen info, suitable age (e.g. 4-6 months, 8+ months), texture recommendations, choking precaution, and infant feeding tips.",
    },
  },
  required: ["foodName", "calories", "waterMl", "confidence", "description"],
  additionalProperties: false,
} as const;

const GEMINI_ANALYSIS_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    foodName: {
      type: "STRING",
      description: "Estimated food or drink item name.",
    },
    calories: {
      type: "INTEGER",
      description: "Calorie estimation in kcal (integer).",
    },
    waterMl: {
      type: "INTEGER",
      description:
        "Moisture or liquid volume estimation in milliliters (ml, integer). Very important for water sync tracking.",
    },
    confidence: {
      type: "NUMBER",
      description: "Overall confidence score (0.0 to 1.0).",
    },
    description: {
      type: "STRING",
      description:
        "Explain serving size assumed, allergen info, suitable age (e.g. 4-6 months, 8+ months), texture recommendations, choking precaution, and infant feeding tips.",
    },
  },
  required: ["foodName", "calories", "waterMl", "confidence", "description"],
} as const;

const VALID_THINKING_LEVELS = new Set<GeminiThinkingLevel>([
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "off",
]);

const SUPPORTED_ANTHROPIC_MEDIA_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

export function createDefaultAiConfig(): AiConfig {
  return {
    provider: "gemini",
    apiKeys: {
      gemini: "",
      openai: "",
      anthropic: "",
      custom: "",
    },
    models: {
      gemini: "",
      openai: "",
      anthropic: "",
      custom: "",
    },
    geminiThinkingLevel: "high",
    customBaseUrl: PROVIDERS.custom.defaultBaseUrl || "https://openrouter.ai/api/v1",
    customLocalNoKey: false,
  };
}

export function loadAiConfig(storage?: Storage | null): AiConfig {
  const defaults = createDefaultAiConfig();
  const store =
    storage !== undefined
      ? storage
      : typeof localStorage !== "undefined"
      ? localStorage
      : null;

  if (!store) return defaults;

  try {
    const raw = store.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const provider: ProviderId =
      parsed?.provider && parsed.provider in PROVIDERS
        ? (parsed.provider as ProviderId)
        : defaults.provider;

    const apiKeys: Record<ProviderId, string> = {
      ...defaults.apiKeys,
      ...(parsed?.apiKeys || {}),
    };
    const customBaseUrl =
      typeof parsed?.customBaseUrl === "string" && parsed.customBaseUrl.trim()
        ? parsed.customBaseUrl.trim()
        : defaults.customBaseUrl;
    const customLocalNoKey = Boolean(parsed?.customLocalNoKey);
    const rawModels: Record<ProviderId, string> = {
      ...defaults.models,
      ...(parsed?.models || {}),
    };

    const geminiThinkingLevel: GeminiThinkingLevel = VALID_THINKING_LEVELS.has(
      parsed?.geminiThinkingLevel
    )
      ? parsed.geminiThinkingLevel
      : defaults.geminiThinkingLevel;

    // Do not retain a preset/stale model for providers that have no credentials configured
    const models = { ...defaults.models };
    for (const id of Object.keys(PROVIDERS) as ProviderId[]) {
      const hasKey = Boolean(String(apiKeys[id] || "").trim());
      const authed =
        id === "custom"
          ? Boolean(customBaseUrl) && (hasKey || customLocalNoKey)
          : hasKey;
      models[id] = authed ? String(rawModels[id] || "").trim() : "";
    }

    return {
      provider,
      apiKeys,
      models,
      geminiThinkingLevel,
      customBaseUrl,
      customLocalNoKey,
    };
  } catch {
    return defaults;
  }
}

export function saveAiConfig(config: AiConfig, storage?: Storage | null): void {
  const store =
    storage !== undefined
      ? storage
      : typeof localStorage !== "undefined"
      ? localStorage
      : null;
  if (!store) return;

  try {
    store.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore private-mode storage quota failures
  }
}

export function clearAllApiKeys(
  config?: AiConfig,
  storage?: Storage | null
): AiConfig {
  const next: AiConfig = {
    ...(config || createDefaultAiConfig()),
    apiKeys: {
      gemini: "",
      openai: "",
      anthropic: "",
      custom: "",
    },
    models: {
      gemini: "",
      openai: "",
      anthropic: "",
      custom: "",
    },
    customLocalNoKey: false,
  };
  saveAiConfig(next, storage);
  return next;
}

export function getActiveProviderState(config?: AiConfig | null): ActiveProviderState {
  const providerId: ProviderId =
    config?.provider && config.provider in PROVIDERS ? config.provider : "gemini";
  const spec = PROVIDERS[providerId];
  const apiKey = (config?.apiKeys?.[providerId] || "").trim();
  const model = (config?.models?.[providerId] || "").trim();
  const baseUrl = (
    config?.customBaseUrl ||
    PROVIDERS.custom.defaultBaseUrl ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const customLocalNoKey = Boolean(config?.customLocalNoKey);
  const geminiThinkingLevel: GeminiThinkingLevel =
    config?.geminiThinkingLevel && VALID_THINKING_LEVELS.has(config.geminiThinkingLevel)
      ? config.geminiThinkingLevel
      : "high";

  const hasAuth =
    providerId === "custom"
      ? Boolean(baseUrl) && (Boolean(apiKey) || customLocalNoKey)
      : Boolean(apiKey);
  const isReady = Boolean(model) && hasAuth;
  const hasAnySavedKey =
    Object.values(config?.apiKeys || {}).some((k) => Boolean(String(k || "").trim())) ||
    customLocalNoKey;

  return {
    providerId,
    spec,
    apiKey,
    model,
    baseUrl,
    customLocalNoKey,
    geminiThinkingLevel,
    hasAuth,
    isReady,
    hasAnySavedKey,
  };
}

export function isAiConfigured(config?: AiConfig | null): boolean {
  return getActiveProviderState(config).isReady;
}

export function supportsGeminiThinking(modelName: string): boolean {
  const lower = (modelName || "").trim().toLowerCase();
  return (
    lower.startsWith("gemini-4") ||
    lower.startsWith("gemini-helium") ||
    lower.startsWith("gemini-3")
  );
}

/**
 * Pick a sensible vision-capable default model strictly from the live fetched list.
 */
export function pickDefaultFetchedModel(
  providerId: ProviderId,
  fetchedModels: string[]
): string {
  if (!Array.isArray(fetchedModels) || fetchedModels.length === 0) return "";
  const spec = PROVIDERS[providerId];
  const preferred = spec?.presets || [];

  // 1. Exact match against preferred vision models
  for (const pref of preferred) {
    if (fetchedModels.includes(pref)) return pref;
  }

  // 2. Prefix match (e.g. dated Claude/OpenAI snapshots or Gemini preview tags)
  for (const pref of preferred) {
    const match = fetchedModels.find((id) => id.startsWith(pref));
    if (match) return match;
  }

  // 3. Provider-specific vision heuristic
  if (providerId === "gemini") {
    const helium = fetchedModels.find(
      (id) => /helium/i.test(id) && !/tts|audio|live|image|embedding/i.test(id)
    );
    if (helium) return helium;
    const flash = fetchedModels.find(
      (id) =>
        /^gemini-.*flash/i.test(id) &&
        !/tts|audio|image|live|embedding|transcribe/i.test(id)
    );
    if (flash) return flash;
    const gem = fetchedModels.find(
      (id) =>
        /^gemini-/i.test(id) &&
        !/embedding|tts|audio|live|transcribe|imagen/i.test(id)
    );
    if (gem) return gem;
  } else if (providerId === "openai") {
    const gpt = fetchedModels.find((id) => /^gpt-(4\.1|4o|5)/i.test(id));
    if (gpt) return gpt;
  } else if (providerId === "anthropic") {
    const sonnet = fetchedModels.find((id) => /claude.*sonnet/i.test(id));
    if (sonnet) return sonnet;
  }

  return fetchedModels[0];
}

/**
 * Downscale and JPEG-compress an uploaded image in the browser so phone camera
 * photos stay crisp for food recognition while staying lightweight (~150-300 KB).
 */
export async function prepareImageForVision(
  file: Blob,
  { maxDimension = 1600, quality = 0.86 } = {}
): Promise<VisionImagePayload> {
  if (!file || !(file instanceof Blob)) {
    throw new Error("Please choose a valid image file.");
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Unsupported or corrupted image format."));
    el.src = dataUrl;
  });

  const srcW = img.naturalWidth || img.width || 1;
  const srcH = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize image compressor.");
  }
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const mimeType = "image/jpeg";
  const outDataUrl = canvas.toDataURL(mimeType, quality);
  const commaIdx = outDataUrl.indexOf(",");
  const base64 = commaIdx >= 0 ? outDataUrl.slice(commaIdx + 1) : "";
  if (!base64) {
    throw new Error("Could not encode image for upload.");
  }

  return { base64, mimeType, dataUrl: outDataUrl, width, height };
}

export function buildFoodAnalysisUserPrompt(description?: string): string {
  return `Analyze this baby food portion to estimate its nutritional content. Estimate water (moisture or prepared liquid volume) in milliliters (ml) and calories in kilocalories (kcal).
Portion Description from user: ${description || "Not provided"}.

Estimate values suitable for an average single serving of infant cereals, purées, solid finger foods, or formula of this type. Be realistic: if it's formula, milk, or a liquid, the water content will be high (equal or near to the total volume in ml). If it's a dry powder or small biscuit, water content will be low.

Provide your response strictly as a valid JSON object with keys: "foodName" (string), "calories" (integer), "waterMl" (integer), "confidence" (number 0.0-1.0), and "description" (string). Do not include markdown fences or extra text.`;
}

export function buildFoodChatContextMessage(input: FoodChatInput): string {
  let babyContext = "";
  if (input.babyName) {
    babyContext = ` The client's baby is named "${input.babyName}"${
      input.babyAge ? `, is ${input.babyAge} old` : ""
    }${input.babySex ? `, with sex option "${input.babySex}"` : ""}.`;
  }

  return `You are an expert pediatric dietitian and infant nutritional specialist.${babyContext}
The parent wants advice about a baby food portion named "${input.foodName}".
Here are the estimated nutritional notes / logs for this portion: "${
    input.originalNotes || "No details provided"
  }".

Deliver warm, evidence-based advice for parents. Maximize baby feeding safety (choking prevention, heat checking, allergens, developmental appropriate textures, portion limits, etc.) adhering to WHO, AAP, and NHS guidelines. Keep explanations clear, supportive, objective, and action-oriented. Do not recommend hard chunks, honey for infants under 1 year, or hazardous foods. Return answers formatted in readable clean Markdown.`;
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export function parseAndNormalizeFoodAnalysis(
  raw: unknown
): FoodAnalysisResult {
  let obj: Record<string, unknown>;

  if (typeof raw === "string") {
    const cleaned = stripMarkdownFences(raw);
    try {
      const parsed = JSON.parse(cleaned);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("AI response JSON was not an object.");
      }
      obj = parsed as Record<string, unknown>;
    } catch (err: any) {
      throw new Error(
        `AI returned malformed JSON for food analysis: ${err?.message || "parse error"}`
      );
    }
  } else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  } else {
    throw new Error("Empty or invalid food analysis response received from AI.");
  }

  const foodName =
    typeof obj.foodName === "string" && obj.foodName.trim()
      ? obj.foodName.trim()
      : "Analyzed Baby Food";

  const caloriesNum = Number(obj.calories);
  const waterNum = Number(obj.waterMl);
  const confidenceNum = Number(obj.confidence);

  const calories = Number.isFinite(caloriesNum)
    ? Math.max(0, Math.round(caloriesNum))
    : 0;
  const waterMl = Number.isFinite(waterNum)
    ? Math.max(0, Math.round(waterNum))
    : 0;
  const confidence = Number.isFinite(confidenceNum)
    ? Math.min(1, Math.max(0, confidenceNum))
    : 0.8;

  const description =
    typeof obj.description === "string" && obj.description.trim()
      ? obj.description.trim()
      : "Analyzed baby food nutrition metrics.";

  return {
    foodName,
    calories,
    waterMl,
    confidence,
    description,
  };
}

function buildGeminiThinkingConfig(
  model: string,
  level: GeminiThinkingLevel
): { thinkingLevel: string } | undefined {
  if (level === "off" || !supportsGeminiThinking(model)) {
    return undefined;
  }
  return {
    thinkingLevel: level.toUpperCase(),
  };
}

/**
 * Build provider-specific HTTP request for structured baby food analysis.
 */
export function buildFoodAnalysisRequest(
  config: AiConfig,
  input: FoodAnalysisInput,
  options?: { omitResponseFormat?: boolean; omitThinkingConfig?: boolean }
): ProviderRequest {
  const {
    providerId,
    spec,
    apiKey,
    model,
    baseUrl,
    customLocalNoKey,
    geminiThinkingLevel,
  } = getActiveProviderState(config);

  if (!model) {
    throw new Error(`Select or enter a model name for ${spec.label} in Settings.`);
  }
  if ((spec.requiresKey || (providerId === "custom" && !customLocalNoKey)) && !apiKey) {
    throw new Error(`Enter your ${spec.label} API key in Settings.`);
  }

  const userPrompt = buildFoodAnalysisUserPrompt(input.description);

  if (providerId === "gemini") {
    const cleanModel = model.replace(/^models\//, "");
    const encodedModel = encodeURIComponent(cleanModel);
    const parts: Array<Record<string, unknown>> = [];

    if (input.imageBase64 && input.mimeType) {
      parts.push({
        inlineData: {
          mimeType: input.mimeType,
          data: input.imageBase64,
        },
      });
    }
    parts.push({ text: userPrompt });

    const thinkingConfig = options?.omitThinkingConfig
      ? undefined
      : buildGeminiThinkingConfig(cleanModel, geminiThinkingLevel);

    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodedModel}:generateContent`,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: {
        systemInstruction: {
          parts: [{ text: FOOD_ANALYSIS_SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: "user",
            parts,
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: GEMINI_ANALYSIS_RESPONSE_SCHEMA,
          ...(thinkingConfig ? { thinkingConfig } : {}),
        },
      },
    };
  }

  if (providerId === "anthropic") {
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
      text: userPrompt,
    });

    return {
      url: "https://api.anthropic.com/v1/messages",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: {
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
      },
    };
  }

  // OpenAI or Custom OpenAI-compatible
  const root = providerId === "openai" ? "https://api.openai.com/v1" : baseUrl;
  if (!root) {
    throw new Error("Enter a Base URL for your custom OpenAI-compatible provider.");
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const userContent: Array<Record<string, unknown>> = [
    { type: "text", text: userPrompt },
  ];
  if (input.imageBase64 && input.mimeType) {
    userContent.push({
      type: "image_url",
      image_url: {
        url: `data:${input.mimeType};base64,${input.imageBase64}`,
      },
    });
  }

  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: FOOD_ANALYSIS_SYSTEM_PROMPT },
      { role: "user", content: userContent },
    ],
  };

  if (providerId === "openai") {
    body.response_format = {
      type: "json_schema",
      json_schema: {
        name: "food_analysis",
        strict: true,
        schema: FOOD_ANALYSIS_JSON_SCHEMA,
      },
    };
  } else if (!options?.omitResponseFormat) {
    body.response_format = { type: "json_object" };
  }

  return {
    url: `${root}/chat/completions`,
    headers,
    body,
  };
}

/**
 * Build provider-specific HTTP request for multi-turn pediatric follow-up chat.
 */
export function buildFoodChatRequest(
  config: AiConfig,
  input: FoodChatInput,
  options?: { omitThinkingConfig?: boolean }
): ProviderRequest {
  const {
    providerId,
    spec,
    apiKey,
    model,
    baseUrl,
    customLocalNoKey,
    geminiThinkingLevel,
  } = getActiveProviderState(config);

  if (!model) {
    throw new Error(`Select or enter a model name for ${spec.label} in Settings.`);
  }
  if ((spec.requiresKey || (providerId === "custom" && !customLocalNoKey)) && !apiKey) {
    throw new Error(`Enter your ${spec.label} API key in Settings.`);
  }

  const contextMsg = buildFoodChatContextMessage(input);

  if (providerId === "gemini") {
    const cleanModel = model.replace(/^models\//, "");
    const encodedModel = encodeURIComponent(cleanModel);
    const parts: Array<{ text: string }> = [{ text: contextMsg }];

    if (Array.isArray(input.history)) {
      for (const msg of input.history) {
        parts.push({
          text: `${msg.role === "user" ? "Parent" : "Specialist AI"}: ${msg.content}`,
        });
      }
    }
    parts.push({ text: `Parent: ${input.question}` });

    const thinkingConfig = options?.omitThinkingConfig
      ? undefined
      : buildGeminiThinkingConfig(cleanModel, geminiThinkingLevel);

    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodedModel}:generateContent`,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: {
        systemInstruction: {
          parts: [{ text: FOOD_CHAT_SYSTEM_PROMPT }],
        },
        contents: [{ role: "user", parts }],
        ...(thinkingConfig ? { generationConfig: { thinkingConfig } } : {}),
      },
    };
  }

  if (providerId === "anthropic") {
    const systemPrompt = `${FOOD_CHAT_SYSTEM_PROMPT}\n\n${contextMsg}`;
    const messages: Array<{ role: "user" | "assistant"; content: string }> = [];

    if (Array.isArray(input.history)) {
      for (const msg of input.history) {
        const role = msg.role === "assistant" ? "assistant" : "user";
        const content = (msg.content || "").trim();
        if (!content) continue;
        if (messages.length === 0 && role === "assistant") continue;
        const prev = messages[messages.length - 1];
        if (prev && prev.role === role) {
          prev.content = `${prev.content}\n\n${content}`;
        } else {
          messages.push({ role, content });
        }
      }
    }

    const q = input.question.trim();
    const prev = messages[messages.length - 1];
    if (prev && prev.role === "user") {
      prev.content = `${prev.content}\n\n${q}`;
    } else {
      messages.push({ role: "user", content: q });
    }

    return {
      url: "https://api.anthropic.com/v1/messages",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: {
        model,
        max_tokens: 1024,
        system: systemPrompt,
        messages,
      },
    };
  }

  // OpenAI or Custom OpenAI-compatible
  const root = providerId === "openai" ? "https://api.openai.com/v1" : baseUrl;
  if (!root) {
    throw new Error("Enter a Base URL for your custom OpenAI-compatible provider.");
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const messages: Array<{ role: string; content: string }> = [
    { role: "system", content: `${FOOD_CHAT_SYSTEM_PROMPT}\n\n${contextMsg}` },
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

  return {
    url: `${root}/chat/completions`,
    headers,
    body: {
      model,
      messages,
    },
  };
}

function extractResponseContent(
  providerId: ProviderId,
  payload: any,
  preferAnthropicTool: boolean
): unknown {
  if (providerId === "gemini") {
    const parts = payload?.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      return parts
        .filter((p: any) => !p?.thought && typeof p?.text === "string")
        .map((p: any) => p.text)
        .join("\n");
    }
    return "";
  }

  if (providerId === "anthropic") {
    const content = payload?.content;
    if (Array.isArray(content)) {
      if (preferAnthropicTool) {
        const toolUse = content.find(
          (b: any) => b?.type === "tool_use" && b?.name === "record_food_analysis"
        );
        if (toolUse?.input) return toolUse.input;
      }
      return content
        .filter((b: any) => b?.type === "text" && typeof b?.text === "string")
        .map((b: any) => b.text)
        .join("\n");
    }
    return "";
  }

  const msg = payload?.choices?.[0]?.message?.content;
  if (typeof msg === "string") return msg;
  if (Array.isArray(msg)) {
    return msg
      .map((part: any) => (typeof part === "string" ? part : part?.text || ""))
      .join("\n");
  }
  return "";
}

export function formatApiError(
  status: number,
  payload: any,
  providerLabel: string
): string {
  const detail =
    payload?.error?.message ||
    (typeof payload?.error === "string" ? payload.error : "") ||
    payload?.message ||
    "";

  const lower = String(detail).toLowerCase();
  if (status === 401 || status === 403) {
    return detail || `${providerLabel} rejected the API key (HTTP ${status}).`;
  }
  if (status === 404) {
    return detail || `Model or endpoint not found on ${providerLabel} (HTTP 404).`;
  }
  if (status === 429) {
    return detail || `${providerLabel} rate limit or quota exceeded (HTTP 429).`;
  }
  if (
    lower.includes("image_url") ||
    lower.includes("does not support image") ||
    lower.includes("vision") ||
    lower.includes("multimodal")
  ) {
    return `This model may not support image inputs. Try a vision-capable model or describe the meal using text/ingredients. (${detail})`;
  }
  return detail || `${providerLabel} request failed (HTTP ${status}).`;
}

async function postProviderJson(
  req: ProviderRequest,
  providerLabel: string,
  options?: RequestOptions
): Promise<{ ok: boolean; status: number; payload: any }> {
  const fetchFn = options?.fetchImpl || fetch;
  let resp: Response;
  try {
    resp = await fetchFn(req.url, {
      method: "POST",
      headers: req.headers,
      body: JSON.stringify(req.body),
      signal: options?.signal,
    });
  } catch (err: any) {
    if (err?.name === "AbortError") throw err;
    throw new Error(
      `Could not reach ${providerLabel}. Check your internet connection, Base URL, or CORS settings.`
    );
  }

  const payload = await resp.json().catch(() => null);
  return { ok: resp.ok, status: resp.status, payload };
}

export async function analyzeBabyFood(
  config: AiConfig,
  input: FoodAnalysisInput,
  options?: RequestOptions
): Promise<FoodAnalysisResult> {
  const { providerId, spec } = getActiveProviderState(config);
  let req = buildFoodAnalysisRequest(config, input);
  let res = await postProviderJson(req, spec.label, options);

  // Graceful fallbacks on HTTP 400 for thinkingConfig (older Gemini) or response_format (custom/Ollama)
  if (!res.ok && res.status === 400) {
    const errDetail = formatApiError(res.status, res.payload, spec.label).toLowerCase();
    if (providerId === "gemini" && errDetail.includes("thinking")) {
      req = buildFoodAnalysisRequest(config, input, { omitThinkingConfig: true });
      res = await postProviderJson(req, spec.label, options);
    } else if (
      providerId === "custom" &&
      (errDetail.includes("response_format") ||
        errDetail.includes("json_object") ||
        errDetail.includes("unsupported"))
    ) {
      req = buildFoodAnalysisRequest(config, input, { omitResponseFormat: true });
      res = await postProviderJson(req, spec.label, options);
    }
  }

  if (!res.ok) {
    throw new Error(formatApiError(res.status, res.payload, spec.label));
  }

  const rawContent = extractResponseContent(providerId, res.payload, true);
  return parseAndNormalizeFoodAnalysis(rawContent);
}

export async function askPediatricFoodChat(
  config: AiConfig,
  input: FoodChatInput,
  options?: RequestOptions
): Promise<string> {
  const { providerId, spec } = getActiveProviderState(config);
  let req = buildFoodChatRequest(config, input);
  let res = await postProviderJson(req, spec.label, options);

  if (!res.ok && res.status === 400 && providerId === "gemini") {
    const errDetail = formatApiError(res.status, res.payload, spec.label).toLowerCase();
    if (errDetail.includes("thinking")) {
      req = buildFoodChatRequest(config, input, { omitThinkingConfig: true });
      res = await postProviderJson(req, spec.label, options);
    }
  }

  if (!res.ok) {
    throw new Error(formatApiError(res.status, res.payload, spec.label));
  }

  const rawText = String(extractResponseContent(providerId, res.payload, false) || "").trim();
  if (!rawText) {
    throw new Error(`Empty advice response received from ${spec.label}.`);
  }
  return rawText;
}

/**
 * Fetch available model IDs directly from the selected provider so users can pick any live model.
 */
export async function fetchProviderModels(
  config: AiConfig,
  options?: RequestOptions
): Promise<string[]> {
  const { providerId, spec, apiKey, baseUrl, customLocalNoKey } =
    getActiveProviderState(config);

  if ((spec.requiresKey || (providerId === "custom" && !customLocalNoKey)) && !apiKey) {
    throw new Error(`Enter your ${spec.label} API key first to fetch models.`);
  }

  let url = "";
  const headers: Record<string, string> = {};

  if (providerId === "gemini") {
    url = "https://generativelanguage.googleapis.com/v1beta/models?pageSize=100";
    headers["x-goog-api-key"] = apiKey;
  } else if (providerId === "anthropic") {
    url = "https://api.anthropic.com/v1/models?limit=100";
    headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
    headers["anthropic-dangerous-direct-browser-access"] = "true";
  } else {
    const root = providerId === "openai" ? "https://api.openai.com/v1" : baseUrl;
    if (!root) throw new Error("Enter a Base URL first.");
    url = `${root}/models`;
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  }

  const fetchFn = options?.fetchImpl || fetch;
  let resp: Response;
  try {
    resp = await fetchFn(url, {
      method: "GET",
      headers,
      signal: options?.signal,
    });
  } catch (err: any) {
    if (err?.name === "AbortError") throw err;
    throw new Error(`Could not fetch models from ${spec.label}.`);
  }

  const payload = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(formatApiError(resp.status, payload, spec.label));
  }

  if (providerId === "gemini") {
    const models = (payload?.models || [])
      .filter(
        (m: any) =>
          Array.isArray(m?.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent")
      )
      .map((m: any) => String(m.name || "").replace(/^models\//, ""))
      .filter(Boolean);
    return Array.from(new Set<string>(models));
  }

  const list = Array.isArray(payload?.data) ? payload.data : [];
  const ids = list.map((m: any) => String(m?.id || "")).filter(Boolean);
  return Array.from(new Set<string>(ids)).sort();
}
