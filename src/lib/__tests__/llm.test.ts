import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AI_CONFIG_STORAGE_KEY,
  analyzeBabyFood,
  askPediatricFoodChat,
  buildFoodAnalysisRequest,
  buildFoodChatRequest,
  clearAllApiKeys,
  createDefaultAiConfig,
  fetchProviderModels,
  getActiveProviderState,
  isAiConfigured,
  loadAiConfig,
  parseAndNormalizeFoodAnalysis,
  pickDefaultFetchedModel,
  saveAiConfig,
  type AiConfig,
} from "../llm.ts";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe("BYOK AI config storage & state", () => {
  it("loads defaults, persists per-provider keys/models, strips unauthenticated models, and clears keys", () => {
    const storage = createMemoryStorage();
    const initial = loadAiConfig(storage);
    assert.equal(initial.provider, "gemini");
    assert.equal(initial.geminiThinkingLevel, "high");
    assert.equal(isAiConfigured(initial), false);

    const configured: AiConfig = {
      ...initial,
      provider: "gemini",
      apiKeys: { ...initial.apiKeys, gemini: "AIza-test-key" },
      models: {
        ...initial.models,
        gemini: "gemini-4-helium",
        openai: "gpt-4o-mini", // no openai key -> should be stripped on load
      },
    };
    saveAiConfig(configured, storage);
    assert.ok(storage.getItem(AI_CONFIG_STORAGE_KEY));

    const reloaded = loadAiConfig(storage);
    assert.equal(reloaded.models.gemini, "gemini-4-helium");
    assert.equal(reloaded.models.openai, "");
    assert.equal(isAiConfigured(reloaded), true);

    const cleared = clearAllApiKeys(reloaded, storage);
    assert.equal(isAiConfigured(cleared), false);
    assert.equal(cleared.apiKeys.gemini, "");
    assert.equal(cleared.models.gemini, "");
  });

  it("supports custom local OpenAI-compatible servers without an API key", () => {
    const cfg: AiConfig = {
      ...createDefaultAiConfig(),
      provider: "custom",
      customBaseUrl: "http://localhost:11434/v1/",
      customLocalNoKey: true,
      models: {
        gemini: "",
        openai: "",
        anthropic: "",
        custom: "llava:latest",
      },
    };

    const state = getActiveProviderState(cfg);
    assert.equal(state.hasAuth, true);
    assert.equal(state.isReady, true);
    assert.equal(state.baseUrl, "http://localhost:11434/v1");
  });
});

describe("Provider request builders & live execution", () => {
  it("builds Gemini request with x-goog-api-key, responseSchema, inlineData, and HIGH thinkingConfig", async () => {
    const cfg: AiConfig = {
      ...createDefaultAiConfig(),
      provider: "gemini",
      apiKeys: { gemini: "AIza-mock", openai: "", anthropic: "", custom: "" },
      models: { gemini: "gemini-4-helium", openai: "", anthropic: "", custom: "" },
      geminiThinkingLevel: "high",
    };

    const req = buildFoodAnalysisRequest(cfg, {
      imageBase64: "AAAA",
      mimeType: "image/jpeg",
      description: "Mashed avocado",
    });

    assert.equal(
      req.url,
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-helium:generateContent"
    );
    assert.equal(req.headers["x-goog-api-key"], "AIza-mock");
    const genCfg = req.body.generationConfig as any;
    assert.equal(genCfg.responseMimeType, "application/json");
    assert.deepEqual(genCfg.thinkingConfig, { thinkingLevel: "HIGH" });

    // Verify analyzeBabyFood skips thought parts and parses JSON response cleanly
    const result = await analyzeBabyFood(
      cfg,
      { description: "Mashed avocado" },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      { thought: true, text: "thinking step..." },
                      {
                        text: JSON.stringify({
                          foodName: "Mashed Avocado",
                          calories: 120,
                          waterMl: 40,
                          confidence: 0.94,
                          description: "Healthy fats, soft texture for 6+ months.",
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200 }
          ),
      }
    );
    assert.equal(result.foodName, "Mashed Avocado");
    assert.equal(result.calories, 120);
    assert.equal(result.waterMl, 40);
  });

  it("builds OpenAI request with Bearer token, vision image_url, and strict json_schema", () => {
    const cfg: AiConfig = {
      ...createDefaultAiConfig(),
      provider: "openai",
      apiKeys: { gemini: "", openai: "sk-mock", anthropic: "", custom: "" },
      models: { gemini: "", openai: "gpt-4o-mini", anthropic: "", custom: "" },
    };

    const req = buildFoodAnalysisRequest(cfg, {
      imageBase64: "BBBB",
      mimeType: "image/jpeg",
      description: "Sweet potato",
    });

    assert.equal(req.url, "https://api.openai.com/v1/chat/completions");
    assert.equal(req.headers.Authorization, "Bearer sk-mock");
    assert.equal((req.body.response_format as any).type, "json_schema");
    const userContent = (req.body.messages as any)[1].content;
    assert.equal(userContent[1].image_url.url, "data:image/jpeg;base64,BBBB");
  });

  it("builds Anthropic direct-browser request with forced tool_choice and alternating chat turns", async () => {
    const cfg: AiConfig = {
      ...createDefaultAiConfig(),
      provider: "anthropic",
      apiKeys: { gemini: "", openai: "", anthropic: "sk-ant-mock", custom: "" },
      models: { gemini: "", openai: "", anthropic: "claude-sonnet-4-5", custom: "" },
    };

    const req = buildFoodAnalysisRequest(cfg, {
      imageBase64: "CCCC",
      mimeType: "image/png",
      description: "Oatmeal puree",
    });

    assert.equal(req.url, "https://api.anthropic.com/v1/messages");
    assert.equal(req.headers["x-api-key"], "sk-ant-mock");
    assert.equal(req.headers["anthropic-dangerous-direct-browser-access"], "true");
    assert.equal((req.body.tool_choice as any).name, "record_food_analysis");

    const chatReq = buildFoodChatRequest(cfg, {
      foodName: "Oatmeal Puree",
      question: "Can I add mashed banana?",
      history: [
        { role: "assistant", content: "Leading assistant msg should be skipped" },
        { role: "user", content: "Is oat safe at 6m?" },
        { role: "assistant", content: "Yes, iron-fortified infant oats are great." },
      ],
    });
    assert.equal((chatReq.body.messages as any)[0].role, "user");

    const reply = await askPediatricFoodChat(
      cfg,
      { foodName: "Oatmeal Puree", question: "Can I add banana?" },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              content: [{ type: "text", text: "Yes, ripe mashed banana pairs wonderfully." }],
            }),
            { status: 200 }
          ),
      }
    );
    assert.match(reply, /banana/);
  });

  it("falls back cleanly when a custom OpenAI-compatible server rejects response_format", async () => {
    const cfg: AiConfig = {
      ...createDefaultAiConfig(),
      provider: "custom",
      customBaseUrl: "http://localhost:11434/v1",
      customLocalNoKey: true,
      models: { gemini: "", openai: "", anthropic: "", custom: "llava" },
    };

    let calls = 0;
    const res = await analyzeBabyFood(
      cfg,
      { description: "Rice cereal" },
      {
        fetchImpl: async (_url, init) => {
          calls++;
          const body = JSON.parse(String(init?.body || "{}"));
          if (body.response_format) {
            return new Response(
              JSON.stringify({ error: { message: "response_format is unsupported" } }),
              { status: 400 }
            );
          }
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content:
                      '```json\n{"foodName":"Rice Cereal","calories":85.4,"waterMl":70,"confidence":1.2,"description":"Smooth texture."}\n```',
                  },
                },
              ],
            }),
            { status: 200 }
          );
        },
      }
    );

    assert.equal(calls, 2);
    assert.equal(res.foodName, "Rice Cereal");
    assert.equal(res.calories, 85);
    assert.equal(res.confidence, 1);
  });
});

describe("Model discovery & JSON normalization", () => {
  it("fetches live Gemini models and prefers gemini-4-helium first", async () => {
    const cfg: AiConfig = {
      ...createDefaultAiConfig(),
      provider: "gemini",
      apiKeys: { gemini: "AIza-mock", openai: "", anthropic: "", custom: "" },
    };

    const models = await fetchProviderModels(cfg, {
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            models: [
              {
                name: "models/embedding-001",
                supportedGenerationMethods: ["embedContent"],
              },
              {
                name: "models/gemini-2.5-flash",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-4-helium",
                supportedGenerationMethods: ["generateContent"],
              },
            ],
          }),
          { status: 200 }
        ),
    });

    assert.deepEqual(models, ["gemini-2.5-flash", "gemini-4-helium"]);
    assert.equal(pickDefaultFetchedModel("gemini", models), "gemini-4-helium");
  });

  it("normalizes markdown-fenced JSON and rejects malformed text", () => {
    const ok = parseAndNormalizeFoodAnalysis(
      '```json\n{"foodName":" Banana ","calories":90.7,"waterMl":-10,"confidence":0.9,"description":"Soft"}\n```'
    );
    assert.deepEqual(ok, {
      foodName: "Banana",
      calories: 91,
      waterMl: 0,
      confidence: 0.9,
      description: "Soft",
    });
    assert.throws(() => parseAndNormalizeFoodAnalysis("plain text without json"));
  });
});
