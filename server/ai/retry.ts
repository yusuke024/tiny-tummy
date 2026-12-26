export interface ProviderError extends Error {
  status?: number;
  code?: number | string;
}

export function isTransientAIError(err: unknown): boolean {
  const e = err as ProviderError | null | undefined;
  const status = typeof e?.status === "number" ? e.status : undefined;
  const code = e?.code;
  const errStr =
    typeof err === "string"
      ? err
      : JSON.stringify(e?.message || err || "").toLowerCase();

  if (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    status === 529 ||
    code === 429 ||
    code === 503
  ) {
    return true;
  }

  return (
    errStr.includes("503") ||
    errStr.includes("unavailable") ||
    errStr.includes("temporary") ||
    errStr.includes("429") ||
    errStr.includes("resource_exhausted") ||
    errStr.includes("rate limit") ||
    errStr.includes("high demand") ||
    errStr.includes("overloaded") ||
    errStr.includes("500") ||
    errStr.includes("502") ||
    errStr.includes("504") ||
    errStr.includes("529") ||
    errStr.includes("internal") ||
    errStr.includes("econnreset") ||
    errStr.includes("etimedout") ||
    errStr.includes("fetch failed")
  );
}

export async function runWithModelFallback<T>(
  providerLabel: string,
  models: string[],
  runner: (model: string) => Promise<T>,
  options?: {
    attemptsPerModel?: number;
    retryDelayMs?: () => number;
  }
): Promise<T> {
  if (models.length === 0) {
    throw new Error(`No models configured for provider "${providerLabel}".`);
  }

  const attemptsPerModel = options?.attemptsPerModel ?? 2;
  const getDelay = options?.retryDelayMs ?? (() => 800 + Math.random() * 400);

  let lastError: unknown = null;

  for (const modelName of models) {
    for (let attempt = 1; attempt <= attemptsPerModel; attempt++) {
      try {
        console.log(
          `[${providerLabel}] Running request using model ${modelName} (attempt ${attempt}/${attemptsPerModel})...`
        );
        return await runner(modelName);
      } catch (err: unknown) {
        lastError = err;
        const msg =
          err instanceof Error ? err.message : JSON.stringify(err || "");
        console.warn(
          `[${providerLabel}] Model ${modelName} attempt ${attempt}/${attemptsPerModel} failed:`,
          msg
        );

        if (!isTransientAIError(err)) {
          break;
        }

        if (attempt < attemptsPerModel) {
          const delay = getDelay();
          console.log(
            `[${providerLabel}] Transient error detected. Waiting ${Math.round(delay)}ms before retry...`
          );
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    if (models.length > 1) {
      console.warn(
        `[${providerLabel}] Model ${modelName} unavailable or failed. Trying next fallback model...`
      );
    }
  }

  throw (
    lastError ||
    new Error(
      "The AI service is currently busy due to high demand. Please try again in a few moments."
    )
  );
}

export function formatAIErrorMessage(
  error: unknown,
  fallbackMessage: string
): string {
  let errorMessage = fallbackMessage;

  try {
    const errObj = error as { message?: unknown } | null | undefined;
    if (typeof errObj?.message === "string" && errObj.message.trim()) {
      const raw = errObj.message.trim();
      if (raw.startsWith("{") && raw.includes("message")) {
        const parsed = JSON.parse(raw);
        errorMessage = parsed.error?.message || parsed.message || raw;
      } else {
        errorMessage = raw;
      }
    } else if (typeof error === "string" && error.trim()) {
      errorMessage = error.trim();
    }
  } catch {
    errorMessage = String((error as any)?.message || error || fallbackMessage);
  }

  const lower = errorMessage.toLowerCase();
  if (
    lower.includes("503") ||
    lower.includes("high demand") ||
    lower.includes("unavailable") ||
    lower.includes("overloaded")
  ) {
    return "The AI service is experiencing high demand right now. Please try again in a few moments.";
  }

  if (
    lower.includes("image_url") ||
    lower.includes("does not support image") ||
    lower.includes("vision") ||
    lower.includes("multimodal")
  ) {
    return `The configured AI model may not support image inputs. Try a vision-capable model or describe the meal using text/ingredients. (${errorMessage})`;
  }

  return errorMessage;
}
