import { useState, useEffect, useRef, useCallback } from "react";
import {
  Cpu,
  KeyRound,
  Eye,
  EyeOff,
  RefreshCw,
  ExternalLink,
  Trash2,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import {
  PROVIDERS,
  type AiConfig,
  type GeminiThinkingLevel,
  type ProviderId,
  clearAllApiKeys,
  fetchProviderModels,
  getActiveProviderState,
  pickDefaultFetchedModel,
  supportsGeminiThinking,
} from "../lib/llm";

const CUSTOM_MODEL_OPTION = "__custom__";
const PROVIDER_ORDER: ProviderId[] = ["gemini", "openai", "anthropic", "custom"];

const THINKING_LEVEL_OPTIONS: Array<{ value: GeminiThinkingLevel; label: string }> = [
  { value: "high", label: "High (Recommended)" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
  { value: "minimal", label: "Minimal" },
  { value: "xhigh", label: "Extra High" },
  { value: "off", label: "Off" },
];

interface AiSettingsPanelProps {
  config: AiConfig;
  onChange: (next: AiConfig) => void;
}

export default function AiSettingsPanel({
  config,
  onChange,
}: AiSettingsPanelProps) {
  const [showKey, setShowKey] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    tone: "ok" | "error" | "info";
    text: string;
  } | null>(null);

  const [fetchedModelsByProvider, setFetchedModelsByProvider] = useState<
    Partial<Record<ProviderId, string[]>>
  >({});
  const [fetchedCredKeyByProvider, setFetchedCredKeyByProvider] = useState<
    Partial<Record<ProviderId, string>>
  >({});
  const [failedCredKeyByProvider, setFailedCredKeyByProvider] = useState<
    Partial<Record<ProviderId, string>>
  >({});

  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const configRef = useRef<AiConfig>(config);
  configRef.current = config;

  const active = getActiveProviderState(config);
  const credKey = `${active.providerId}|${active.baseUrl}|${active.apiKey}|${
    active.customLocalNoKey ? "1" : "0"
  }`;
  const hasFetchedForCreds =
    fetchedCredKeyByProvider[active.providerId] === credKey;
  const failedForCreds = failedCredKeyByProvider[active.providerId] === credKey;
  const fetchedModels = hasFetchedForCreds
    ? fetchedModelsByProvider[active.providerId] || []
    : [];

  const cancelPendingFetch = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => cancelPendingFetch();
  }, [cancelPendingFetch]);

  const handleFetchModels = useCallback(
    async ({ force = false }: { force?: boolean } = {}) => {
      const latestConfig = configRef.current;
      const ps = getActiveProviderState(latestConfig);
      if (!ps.hasAuth) return;

      const latestCredKey = `${ps.providerId}|${ps.baseUrl}|${ps.apiKey}|${
        ps.customLocalNoKey ? "1" : "0"
      }`;
      if (!force && fetchedCredKeyByProvider[ps.providerId] === latestCredKey) {
        return;
      }

      cancelPendingFetch();
      const controller = new AbortController();
      abortRef.current = controller;
      setModelsLoading(true);
      setStatusMessage(null);

      try {
        const models = await fetchProviderModels(latestConfig, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        setFetchedModelsByProvider((prev) => ({
          ...prev,
          [ps.providerId]: models,
        }));
        setFetchedCredKeyByProvider((prev) => ({
          ...prev,
          [ps.providerId]: latestCredKey,
        }));
        setFailedCredKeyByProvider((prev) => {
          const next = { ...prev };
          delete next[ps.providerId];
          return next;
        });

        // Auto-select a sensible vision model if none is picked yet
        if (!ps.model && models.length > 0) {
          const picked = pickDefaultFetchedModel(ps.providerId, models);
          if (picked) {
            onChange({
              ...configRef.current,
              models: {
                ...configRef.current.models,
                [ps.providerId]: picked,
              },
            });
          }
        }

        setStatusMessage({
          tone: "ok",
          text:
            models.length > 0
              ? `Connected to ${ps.spec.shortLabel} (${models.length} models loaded).`
              : `Connected to ${ps.spec.shortLabel}. Enter a model ID below.`,
        });
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        setFailedCredKeyByProvider((prev) => ({
          ...prev,
          [ps.providerId]: latestCredKey,
        }));
        setStatusMessage({
          tone: "error",
          text: err?.message || `Could not fetch models from ${ps.spec.label}.`,
        });
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setModelsLoading(false);
      }
    },
    [cancelPendingFetch, fetchedCredKeyByProvider, onChange]
  );

  // Debounced auto-fetch when credentials change (mirrors ZuKanji 450ms flow)
  useEffect(() => {
    if (!active.hasAuth) {
      cancelPendingFetch();
      return;
    }
    if (
      fetchedCredKeyByProvider[active.providerId] === credKey ||
      failedCredKeyByProvider[active.providerId] === credKey
    ) {
      return;
    }

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      handleFetchModels({ force: false });
    }, 450);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [
    active.hasAuth,
    active.providerId,
    credKey,
    fetchedCredKeyByProvider,
    failedCredKeyByProvider,
    cancelPendingFetch,
    handleFetchModels,
  ]);

  const handleSelectProvider = (providerId: ProviderId) => {
    setCustomModelMode(false);
    setStatusMessage(null);
    onChange({
      ...config,
      provider: providerId,
    });
  };

  const handleApiKeyChange = (value: string) => {
    const trimmed = value.trim();
    const shouldClearModel =
      !trimmed && !(active.providerId === "custom" && active.customLocalNoKey);
    onChange({
      ...config,
      apiKeys: {
        ...config.apiKeys,
        [active.providerId]: value,
      },
      models: shouldClearModel
        ? { ...config.models, [active.providerId]: "" }
        : config.models,
    });
  };

  const handleCustomBaseUrlChange = (value: string) => {
    onChange({
      ...config,
      customBaseUrl: value,
    });
  };

  const handleToggleLocalNoKey = (checked: boolean) => {
    onChange({
      ...config,
      customLocalNoKey: checked,
    });
  };

  const handleModelSelectChange = (value: string) => {
    if (value === CUSTOM_MODEL_OPTION) {
      setCustomModelMode(true);
      return;
    }
    setCustomModelMode(false);
    onChange({
      ...config,
      models: {
        ...config.models,
        [active.providerId]: value,
      },
    });
  };

  const handleCustomModelInputChange = (value: string) => {
    onChange({
      ...config,
      models: {
        ...config.models,
        [active.providerId]: value,
      },
    });
  };

  const handleThinkingLevelChange = (level: GeminiThinkingLevel) => {
    onChange({
      ...config,
      geminiThinkingLevel: level,
    });
  };

  const handleRemoveAllKeys = () => {
    cancelPendingFetch();
    const cleared = clearAllApiKeys(config);
    setCustomModelMode(false);
    setShowKey(false);
    setFetchedModelsByProvider({});
    setFetchedCredKeyByProvider({});
    setFailedCredKeyByProvider({});
    setStatusMessage({
      tone: "info",
      text: "API keys removed from this browser.",
    });
    onChange(cleared);
  };

  const showGeminiThinking =
    active.providerId === "gemini" &&
    active.hasAuth &&
    Boolean(active.model) &&
    supportsGeminiThinking(active.model);

  const modelOptions = Array.from(
    new Set([
      ...fetchedModels,
      ...(fetchedModels.length === 0 ? active.spec.presets : []),
      ...(active.model ? [active.model] : []),
    ])
  );

  return (
    <div id="settings_ai_byok_zone" className="pt-4 border-t border-[#FFE8E0] space-y-3">
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-orange-100 flex items-center justify-center">
            <Cpu className="w-3.5 h-3.5 text-[#FF8E72]" />
          </div>
          <h4 className="font-bold text-[#3D3D3D] text-xs uppercase tracking-wider">
            AI Model Setup (BYOK)
          </h4>
        </div>

        {active.hasAnySavedKey && (
          <button
            type="button"
            onClick={handleRemoveAllKeys}
            className="cursor-pointer inline-flex items-center gap-1 text-[10px] font-bold text-red-500 hover:text-red-700 transition-colors"
          >
            <Trash2 className="w-3 h-3" />
            <span>Remove keys</span>
          </button>
        )}
      </div>

      {/* Live Status Banner */}
      <div
        className={`rounded-2xl p-3 border flex items-center gap-2.5 text-xs ${
          active.isReady
            ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
            : "bg-amber-50/70 border-amber-200 text-amber-900"
        }`}
      >
        <span
          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
            active.isReady ? "bg-emerald-500" : "bg-amber-400"
          }`}
        />
        <div className="min-w-0 flex-1">
          <div className="font-extrabold text-[11px]">
            {active.isReady
              ? "AI features active"
              : active.hasAuth
              ? modelsLoading
                ? "Loading models…"
                : "Select a model"
              : "Add your own API key to enable AI"}
          </div>
          <div className="text-[10.5px] opacity-80 truncate">
            {active.isReady
              ? `${active.spec.shortLabel} · ${active.model}${
                  showGeminiThinking && active.geminiThinkingLevel !== "off"
                    ? ` (${active.geminiThinkingLevel})`
                    : ""
                }`
              : active.hasAuth
              ? modelsLoading
                ? `Fetching available models from ${active.spec.label}…`
                : "Pick a vision model below for meal photo analysis."
              : "Manual logging & trends work offline without a key."}
          </div>
        </div>
      </div>

      {/* 2x2 Provider Selector Grid */}
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="AI Provider">
        {PROVIDER_ORDER.map((id) => {
          const spec = PROVIDERS[id];
          const selected = active.providerId === id;
          const hasKey =
            id === "custom"
              ? Boolean(config.apiKeys.custom?.trim()) || config.customLocalNoKey
              : Boolean(config.apiKeys[id]?.trim());
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => handleSelectProvider(id)}
              className={`cursor-pointer text-left p-2.5 rounded-xl border-2 transition-all ${
                selected
                  ? "bg-[#FFF5F0] border-[#FF8E72] shadow-2xs"
                  : "bg-slate-50/70 border-slate-200/80 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-black text-[#3D3D3D] truncate">
                  {spec.label}
                </span>
                {hasKey && (
                  <span
                    className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                    title="Credentials saved"
                  />
                )}
              </div>
              <div className="text-[9.5px] text-slate-500 font-medium truncate mt-0.5">
                {spec.tagline}
              </div>
            </button>
          );
        })}
      </div>

      {/* Custom Base URL + Keyless Local Toggle */}
      {active.providerId === "custom" && (
        <div className="space-y-2 bg-slate-50/80 border border-slate-200/80 rounded-xl p-2.5">
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
              OpenAI-Compatible Base URL
            </label>
            <input
              type="url"
              value={config.customBaseUrl}
              onChange={(e) => handleCustomBaseUrlChange(e.target.value)}
              placeholder="https://openrouter.ai/api/v1"
              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-[#FF8E72]"
            />
          </div>
          <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={config.customLocalNoKey}
              onChange={(e) => handleToggleLocalNoKey(e.target.checked)}
              className="rounded border-slate-300 accent-[#FF8E72]"
            />
            <span>Local server without API key (Ollama / LM Studio)</span>
          </label>
        </div>
      )}

      {/* API Key Input */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className="text-[10.5px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1">
            <KeyRound className="w-3 h-3 text-[#FF8E72]" />
            <span>{active.spec.shortLabel} API Key</span>
          </label>
          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            className="cursor-pointer inline-flex items-center gap-0.5 text-[10px] font-bold text-[#FF8E72] hover:underline"
          >
            <span>How to get a key</span>
            {showGuide ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>
        </div>

        <div className="relative">
          <input
            type={showKey ? "text" : "password"}
            value={config.apiKeys[active.providerId] || ""}
            onChange={(e) => handleApiKeyChange(e.target.value)}
            placeholder={active.spec.keyPlaceholder}
            autoComplete="off"
            spellCheck={false}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-3 pr-10 py-2 text-xs font-mono text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#FF8E72]"
          />
          <button
            type="button"
            onClick={() => setShowKey((prev) => !prev)}
            className="cursor-pointer absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 p-0.5"
            title={showKey ? "Hide API key" : "Show API key"}
          >
            {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        <p className="text-[10px] text-slate-400 flex items-center gap-1">
          <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
          <span>
            Saved only in this browser. Sent directly to {active.spec.shortLabel} and never included in backup exports.
          </span>
        </p>
      </div>

      {/* Collapsible Step-by-Step Key Guide */}
      {showGuide && (
        <div className="bg-[#FFF9F5] border border-[#FFE8E0] rounded-xl p-3 space-y-2 text-[11px] text-slate-600">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#3D3D3D]">
              How to get a {active.spec.label} API key
            </span>
            <a
              href={active.spec.guide.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#FF8E72] hover:underline shrink-0"
            >
              <span>{active.spec.guide.urlLabel}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <ol className="list-decimal ml-4 space-y-1 text-[10.5px] leading-relaxed">
            {active.spec.guide.steps.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      {/* Model Selector & Live Refresh */}
      <div className={`space-y-1.5 ${!active.hasAuth ? "opacity-60" : ""}`}>
        <div className="flex items-center justify-between gap-2">
          <label className="text-[10.5px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-[#FF8E72]" />
            <span>Model</span>
          </label>
          <button
            type="button"
            disabled={!active.hasAuth || modelsLoading}
            onClick={() => handleFetchModels({ force: true })}
            className="cursor-pointer inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-[#FF8E72] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <RefreshCw className={`w-3 h-3 ${modelsLoading ? "animate-spin" : ""}`} />
            <span>
              {modelsLoading
                ? "Fetching…"
                : failedForCreds
                ? "Retry fetch"
                : "Refresh models"}
            </span>
          </button>
        </div>

        <select
          disabled={!active.hasAuth || modelsLoading}
          value={customModelMode ? CUSTOM_MODEL_OPTION : active.model || ""}
          onChange={(e) => handleModelSelectChange(e.target.value)}
          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:border-[#FF8E72] disabled:opacity-60"
        >
          {!active.hasAuth ? (
            <option value="">
              {active.providerId === "custom"
                ? "Set Base URL and key above to load models…"
                : "Enter API key above to load models…"}
            </option>
          ) : modelsLoading ? (
            <option value="">Fetching models from {active.spec.label}…</option>
          ) : (
            <>
              {!active.model && !customModelMode && (
                <option value="">Select a model…</option>
              )}
              {modelOptions.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
              <option value={CUSTOM_MODEL_OPTION}>Custom model ID…</option>
            </>
          )}
        </select>

        {customModelMode && active.hasAuth && (
          <input
            type="text"
            value={active.model}
            onChange={(e) => handleCustomModelInputChange(e.target.value)}
            placeholder="Enter exact model ID (e.g. gemini-4-helium)"
            className="w-full bg-white border border-[#FF8E72] rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none"
          />
        )}
      </div>

      {/* Gemini Thinking Level Selector */}
      {showGeminiThinking && (
        <div className="space-y-1">
          <label className="text-[10.5px] font-bold text-slate-600 uppercase tracking-wider block">
            Gemini Thinking Level
          </label>
          <select
            value={active.geminiThinkingLevel}
            onChange={(e) =>
              handleThinkingLevelChange(e.target.value as GeminiThinkingLevel)
            }
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF8E72]"
          >
            {THINKING_LEVEL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Fetch / Validation Status */}
      {statusMessage && (
        <div
          className={`p-2.5 rounded-xl text-[11px] font-semibold flex items-start gap-2 ${
            statusMessage.tone === "ok"
              ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
              : statusMessage.tone === "error"
              ? "bg-red-50 border border-red-200 text-red-700"
              : "bg-slate-50 border border-slate-200 text-slate-600"
          }`}
        >
          {statusMessage.tone === "ok" ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          )}
          <span className="leading-snug">{statusMessage.text}</span>
        </div>
      )}
    </div>
  );
}
