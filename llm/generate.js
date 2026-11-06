import { generateOpenRouter } from "./providers/openrouter.js";
import { generateGemini } from "./providers/gemini.js";
import { generateGroq } from "./providers/groq.js";
import { normalizeCompletion } from "./normalize.js";

const providers = [
  {
    name: "OpenRouter",
    apiKey: process.env.OPENROUTER_API_KEY,
    generate: generateOpenRouter,
  },
  {
    name: "Gemini",
    apiKey: process.env.GEMINI_API_KEY,
    generate: generateGemini,
  },
  {
    name: "Groq",
    apiKey: process.env.GROQ_API_KEY,
    generate: generateGroq,
  },
];

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_RETRIES = 1;

function isRetryable(error) {
  const status = error?.status ?? error?.statusCode;
  return (
    status === 408 ||
    status === 409 ||
    status === 429 ||
    status >= 500 ||
    ["AbortError", "TimeoutError", "APIConnectionError", "APIConnectionTimeoutError"].includes(error?.name)
  );
}

function timeoutError(provider, timeoutMs) {
  const error = new Error(`${provider} timed out after ${timeoutMs} ms.`);
  error.name = "TimeoutError";
  return error;
}

export async function generateWithFallback(messages, tools, options = {}) {
  const providerList = options.providers ?? providers;
  const configuredTimeout = Number(process.env.LLM_PROVIDER_TIMEOUT_MS);
  const timeoutMs = options.timeoutMs ?? (configuredTimeout > 0 ? configuredTimeout : DEFAULT_TIMEOUT_MS);
  const retries = options.retries ?? DEFAULT_RETRIES;
  const errors = [];

  for (const provider of providerList) {
    // Don't try a provider if its API key isn't configured.
    if (Object.hasOwn(provider, "apiKey") && !provider.apiKey) {
      console.log(`Skipping ${provider.name}: API key not configured.`);
      continue;
    }

    try {
      for (let attempt = 0; attempt <= retries; attempt++) {
        const startedAt = Date.now();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        options.onEvent?.({ type: "provider_attempt", provider: provider.name, attempt: attempt + 1 });

        try {
          const response = await Promise.race([
            provider.generate(messages, tools, { signal: controller.signal }),
            new Promise((_, reject) => controller.signal.addEventListener("abort", () => reject(timeoutError(provider.name, timeoutMs)), { once: true })),
          ]);
          const normalized = normalizeCompletion(response);
          options.onEvent?.({
            type: "provider_success",
            provider: provider.name,
            attempt: attempt + 1,
            durationMs: Date.now() - startedAt,
            usage: normalized.usage ?? null,
          });
          return normalized;
        } catch (error) {
          const retry = attempt < retries && isRetryable(error);
          options.onEvent?.({ type: retry ? "provider_retry" : "provider_failure", provider: provider.name, attempt: attempt + 1, durationMs: Date.now() - startedAt, status: error.status ?? null });
          errors.push({ provider: provider.name, error });
          if (!retry) break;
        } finally {
          clearTimeout(timer);
        }
      }
    } catch (error) {
      errors.push({
        provider: provider.name,
        error,
      });
    }
  }

  throw new Error(
    `All configured LLM providers failed:\n${errors
      .map((item) => `- ${item.provider}: ${item.error.message}`)
      .join("\n")}`,
  );
}
