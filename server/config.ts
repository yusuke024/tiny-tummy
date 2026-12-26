import pkg from "../package.json" with { type: "json" };
import type { AIProviderName, AIThinkingLevel } from "./ai/types.ts";

export const APP_VERSION: string = pkg.version || "0.2.0";

export type AuthMode = "invite" | "none" | "unconfigured";

export interface AIConfig {
  provider: AIProviderName | null;
  apiKey: string | null;
  models: string[];
  thinkingLevel: AIThinkingLevel | null;
  baseUrl: string | null;
  userAgent: string | null;
  configured: boolean;
  configError: string | null;
}

export interface AuthConfig {
  mode: AuthMode;
  sessionSecret: string | null;
  legacyPasscode: string | null;
  sessionEpoch: string;
  sessionTtlDays: number;
  inviteTtlMinutes: number;
  storePath: string | null;
  printBootstrapInvite: boolean;
}

export interface AppConfig {
  version: string;
  port: number;
  appUrl: string | null;
  nodeEnv: string;
  isProduction: boolean;
  ai: AIConfig;
  auth: AuthConfig;
}

const VALID_PROVIDERS = new Set<AIProviderName>([
  "gemini",
  "openai",
  "anthropic",
  "openai-compatible",
]);

const VALID_THINKING_LEVELS = new Set<AIThinkingLevel>([
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
]);

export const DEFAULT_MODELS_BY_PROVIDER: Record<AIProviderName, string[]> = {
  gemini: [
    "gemini-4-helium",
    "gemini-4-hydrogen",
    "gemini-3.8-flash",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash",
  ],
  openai: ["gpt-4o-mini", "gpt-4o"],
  anthropic: ["claude-sonnet-4-20250514", "claude-3-5-haiku-latest"],
  "openai-compatible": [],
};

function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function parseModelList(
  primaryModel: string | undefined,
  fallbackModels: string | undefined,
  provider: AIProviderName | null
): string[] {
  const models: string[] = [];
  const seen = new Set<string>();

  const add = (m: string) => {
    const trimmed = m.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      models.push(trimmed);
    }
  };

  if (primaryModel) {
    add(primaryModel);
  }

  if (fallbackModels) {
    for (const part of fallbackModels.split(",")) {
      add(part);
    }
  }

  if (models.length === 0 && provider) {
    for (const def of DEFAULT_MODELS_BY_PROVIDER[provider]) {
      add(def);
    }
  }

  return models;
}

export function loadConfig(
  env: Record<string, string | undefined> = process.env
): AppConfig {
  const nodeEnv = (env.NODE_ENV || "development").trim();
  const isProduction = nodeEnv === "production";
  const port = parsePositiveInt(env.PORT, 3000, 1, 65535);
  const appUrlRaw = (env.APP_URL || "").trim();
  const appUrl = appUrlRaw ? appUrlRaw.replace(/\/+$/, "") : null;

  // --- AI Provider Config (Explicit) ---
  const rawProvider = (env.AI_PROVIDER || "").trim().toLowerCase();
  const provider: AIProviderName | null = VALID_PROVIDERS.has(
    rawProvider as AIProviderName
  )
    ? (rawProvider as AIProviderName)
    : null;

  const apiKey = (env.AI_API_KEY || "").trim() || null;
  const baseUrlRaw = (env.AI_BASE_URL || "").trim();
  const baseUrl = baseUrlRaw ? baseUrlRaw.replace(/\/+$/, "") : null;
  const userAgent = (env.AI_USER_AGENT || "").trim() || null;
  const models = parseModelList(env.AI_MODEL, env.AI_FALLBACK_MODELS, provider);

  const rawThinking = (env.AI_THINKING_LEVEL || "").trim().toLowerCase();
  let thinkingLevel: AIThinkingLevel | null = null;
  if (rawThinking === "none" || rawThinking === "off") {
    thinkingLevel = null;
  } else if (VALID_THINKING_LEVELS.has(rawThinking as AIThinkingLevel)) {
    thinkingLevel = rawThinking as AIThinkingLevel;
  } else if (!rawThinking && provider === "gemini") {
    thinkingLevel = "high";
  }

  let aiConfigError: string | null = null;
  if (!rawProvider) {
    aiConfigError =
      "AI_PROVIDER is not set. Set AI_PROVIDER to gemini, openai, anthropic, or openai-compatible.";
  } else if (!provider) {
    aiConfigError = `Unsupported AI_PROVIDER "${rawProvider}". Use gemini, openai, anthropic, or openai-compatible.`;
  } else if (provider === "openai-compatible") {
    if (!baseUrl) {
      aiConfigError =
        "AI_BASE_URL is required when AI_PROVIDER=openai-compatible (e.g. https://openrouter.ai/api/v1 or http://localhost:11434/v1).";
    } else if (models.length === 0) {
      aiConfigError =
        "AI_MODEL is required when AI_PROVIDER=openai-compatible.";
    }
  } else if (!apiKey) {
    aiConfigError = `AI_API_KEY is required when AI_PROVIDER=${provider}.`;
  } else if (models.length === 0) {
    aiConfigError = `No model configured for AI_PROVIDER=${provider}. Set AI_MODEL.`;
  }

  // --- Auth Config (Invite-Only or Open) ---
  const sessionSecret = (env.SESSION_SECRET || "").trim() || null;
  const legacyPasscode =
    (env.LEGACY_PASSCODE || env.APP_PASSCODE || "").trim() || null;
  const rawAuthMode = (env.AUTH_MODE || "").trim().toLowerCase();

  let authMode: AuthMode;
  if (rawAuthMode === "none") {
    authMode = "none";
  } else if (rawAuthMode === "invite") {
    authMode = sessionSecret ? "invite" : "unconfigured";
  } else if (sessionSecret) {
    authMode = "invite";
  } else if (!isProduction) {
    authMode = "none";
  } else {
    authMode = "unconfigured";
  }

  const sessionEpoch = (env.SESSION_EPOCH || "1").trim() || "1";
  const sessionTtlDays = parsePositiveInt(env.SESSION_TTL_DAYS, 365, 1, 3650);
  const inviteTtlMinutes = parsePositiveInt(env.INVITE_TTL_MINUTES, 15, 1, 60);
  const storePath = (env.AUTH_STORE_PATH || "").trim() || null;
  const printBootstrapInvite =
    (env.PRINT_BOOTSTRAP_INVITE || "").trim().toLowerCase() === "true";

  return {
    version: APP_VERSION,
    port,
    appUrl,
    nodeEnv,
    isProduction,
    ai: {
      provider,
      apiKey,
      models,
      thinkingLevel,
      baseUrl,
      userAgent,
      configured: aiConfigError === null,
      configError: aiConfigError,
    },
    auth: {
      mode: authMode,
      sessionSecret,
      legacyPasscode,
      sessionEpoch,
      sessionTtlDays,
      inviteTtlMinutes,
      storePath,
      printBootstrapInvite,
    },
  };
}
