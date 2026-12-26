import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createAIProvider, getAIProviderSummary } from "../ai/index.ts";
import { parseAndNormalizeFoodAnalysis } from "../ai/prompts.ts";
import { AnthropicAIProvider } from "../ai/providers/anthropic.ts";
import { OpenAIProvider } from "../ai/providers/openai.ts";
import { runWithModelFallback } from "../ai/retry.ts";
import { loadConfig } from "../config.ts";

describe("Explicit AI configuration", () => {
  it("resolves gemini with explicit AI_PROVIDER and default helium high config", () => {
    const cfg = loadConfig({
      AI_PROVIDER: "gemini",
      AI_API_KEY: "gem-test-key",
    });
    assert.equal(cfg.version, "0.2.0");
    assert.equal(cfg.ai.configured, true);
    assert.equal(cfg.ai.provider, "gemini");
    assert.equal(cfg.ai.models[0], "gemini-4-helium");
    assert.equal(cfg.ai.thinkingLevel, "high");
    assert.ok(cfg.ai.models.includes("gemini-2.5-flash"));

    const disabledThinking = loadConfig({
      AI_PROVIDER: "gemini",
      AI_API_KEY: "gem-test-key",
      AI_THINKING_LEVEL: "none",
    });
    assert.equal(disabledThinking.ai.thinkingLevel, null);
  });

  it("supports openai, anthropic, and openai-compatible with explicit overrides", () => {
    const openaiCfg = loadConfig({
      AI_PROVIDER: "openai",
      AI_API_KEY: "sk-test",
      AI_MODEL: "gpt-4.1-mini",
      AI_FALLBACK_MODELS: "gpt-4o-mini, gpt-4o",
    });
    assert.equal(openaiCfg.ai.configured, true);
    assert.deepEqual(openaiCfg.ai.models, ["gpt-4.1-mini", "gpt-4o-mini", "gpt-4o"]);

    const claudeCfg = loadConfig({
      AI_PROVIDER: "anthropic",
      AI_API_KEY: "sk-ant-test",
    });
    assert.equal(claudeCfg.ai.configured, true);
    assert.equal(getAIProviderSummary(claudeCfg.ai).providerLabel, "Anthropic Claude");

    // Local Ollama (no API key needed when openai-compatible)
    const ollamaCfg = loadConfig({
      AI_PROVIDER: "openai-compatible",
      AI_BASE_URL: "http://localhost:11434/v1",
      AI_MODEL: "llava:latest",
    });
    assert.equal(ollamaCfg.ai.configured, true);
    assert.equal(ollamaCfg.ai.apiKey, null);
  });

  it("reports clear config errors when required parameters are missing", () => {
    const missingProvider = loadConfig({});
    assert.equal(missingProvider.ai.configured, false);
    assert.match(missingProvider.ai.configError || "", /AI_PROVIDER/);

    const missingCompatModel = loadConfig({
      AI_PROVIDER: "openai-compatible",
      AI_BASE_URL: "http://localhost:11434/v1",
    });
    assert.equal(missingCompatModel.ai.configured, false);
    assert.match(missingCompatModel.ai.configError || "", /AI_MODEL/);
    assert.throws(() => createAIProvider(missingCompatModel.ai));
  });
});

describe("Food analysis JSON normalization", () => {
  it("parses markdown-fenced JSON and clamps numeric fields", () => {
    const parsed = parseAndNormalizeFoodAnalysis(
      '```json\n{"foodName":"  Banana Mash ","calories":95.6,"waterMl":-5,"confidence":1.4,"description":"Soft mash"}\n```'
    );
    assert.deepEqual(parsed, {
      foodName: "Banana Mash",
      calories: 96,
      waterMl: 0,
      confidence: 1,
      description: "Soft mash",
    });
  });

  it("throws on malformed JSON", () => {
    assert.throws(() => parseAndNormalizeFoodAnalysis("not json at all"));
  });
});

describe("OpenAI & OpenAI-compatible provider adapter", () => {
  it("sends vision data URL + strict json_schema for OpenAI", async () => {
    let capturedUrl = "";
    let capturedBody: any = null;
    let capturedAuth = "";

    const mockFetch: typeof fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedAuth = (init?.headers as Record<string, string>)?.Authorization || "";
      capturedBody = JSON.parse(String(init?.body || "{}"));
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  foodName: "Sweet Potato Puree",
                  calories: 110,
                  waterMl: 65,
                  confidence: 0.9,
                  description: "Rich in vitamin A. Safe for 6+ months.",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const provider = new OpenAIProvider({
      providerName: "openai",
      apiKey: "sk-mock",
      models: ["gpt-4o-mini"],
      fetchImpl: mockFetch,
    });

    const result = await provider.analyzeFood({
      imageBase64: "AAAA",
      mimeType: "image/jpeg",
      description: "Half bowl of sweet potato",
    });

    assert.equal(capturedUrl, "https://api.openai.com/v1/chat/completions");
    assert.equal(capturedAuth, "Bearer sk-mock");
    assert.equal(capturedBody.response_format.type, "json_schema");
    assert.equal(capturedBody.messages[1].content[1].type, "image_url");
    assert.equal(
      capturedBody.messages[1].content[1].image_url.url,
      "data:image/jpeg;base64,AAAA"
    );
    assert.equal(result.foodName, "Sweet Potato Puree");
    assert.equal(result.calories, 110);
  });

  it("falls back when an OpenAI-compatible server rejects response_format", async () => {
    let calls = 0;
    const mockFetch: typeof fetch = async (_url, init) => {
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
                  '```json\n{"foodName":"Rice Cereal","calories":80,"waterMl":70,"confidence":0.85,"description":"Smooth cereal."}\n```',
              },
            },
          ],
        }),
        { status: 200 }
      );
    };

    const provider = new OpenAIProvider({
      providerName: "openai-compatible",
      baseUrl: "http://localhost:11434/v1",
      models: ["llava"],
      fetchImpl: mockFetch,
    });

    const res = await provider.analyzeFood({ description: "Rice cereal" });
    assert.equal(calls, 2);
    assert.equal(res.foodName, "Rice Cereal");
    assert.equal(res.waterMl, 70);
  });
});

describe("Anthropic Claude provider adapter", () => {
  it("uses base64 image block + forced tool_choice for structured analysis and alternates turns in chat", async () => {
    let capturedBody: any = null;
    const mockFetch: typeof fetch = async (url, init) => {
      assert.equal(String(url), "https://api.anthropic.com/v1/messages");
      assert.equal((init?.headers as Record<string, string>)["x-api-key"], "sk-ant-mock");
      capturedBody = JSON.parse(String(init?.body || "{}"));

      if (capturedBody.tools) {
        return new Response(
          JSON.stringify({
            content: [
              {
                type: "tool_use",
                name: "record_food_analysis",
                input: {
                  foodName: "Oatmeal & Pear",
                  calories: 130,
                  waterMl: 55,
                  confidence: 0.94,
                  description: "Great fiber source for 6+ months.",
                },
              },
            ],
          }),
          { status: 200 }
        );
      }

      return new Response(
        JSON.stringify({
          content: [{ type: "text", text: "Serve warm and smooth!" }],
        }),
        { status: 200 }
      );
    };

    const provider = new AnthropicAIProvider({
      apiKey: "sk-ant-mock",
      models: ["claude-sonnet-4-20250514"],
      fetchImpl: mockFetch,
    });

    const analysis = await provider.analyzeFood({
      imageBase64: "BBBB",
      mimeType: "image/png",
      description: "Oatmeal with pear",
    });

    assert.equal(capturedBody.tool_choice.name, "record_food_analysis");
    assert.equal(capturedBody.messages[0].content[0].type, "image");
    assert.equal(analysis.foodName, "Oatmeal & Pear");

    const reply = await provider.foodChat({
      foodName: "Oatmeal & Pear",
      question: "Can I add cinnamon?",
      history: [
        { role: "assistant", content: "Ignored leading assistant msg" },
        { role: "user", content: "Is pear safe?" },
        { role: "assistant", content: "Yes, ripe steamed pear is great." },
      ],
    });
    assert.equal(reply, "Serve warm and smooth!");
    assert.equal(capturedBody.messages[0].role, "user");
  });
});

describe("Retry and model fallback pipeline", () => {
  it("retries transient 503 errors and falls back to the second model", async () => {
    const tried: string[] = [];
    const result = await runWithModelFallback(
      "test",
      ["model-a", "model-b"],
      async (model) => {
        tried.push(model);
        if (model === "model-a") {
          const err: any = new Error("503 Service Unavailable");
          err.status = 503;
          throw err;
        }
        return "ok-from-b";
      },
      { attemptsPerModel: 2, retryDelayMs: () => 5 }
    );

    assert.equal(result, "ok-from-b");
    assert.deepEqual(tried, ["model-a", "model-a", "model-b"]);
  });
});
