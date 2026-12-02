export interface QuotaAwareError {
  status: number;
  message: string;
  code: 'AUTH' | 'DAILY_QUOTA' | 'RATE_LIMIT' | 'SERVICE_BUSY' | 'UNKNOWN';
  retryable: boolean;
}

const DAILY_QUOTA_PATTERNS = [
  /GenerateRequestsPerDay/i,
  /requests\s+per\s+day/i,
  /PerDay/i,
  /daily\s+quota/i,
];

/**
 * Extracts a retry delay in milliseconds from a Gemini API error message, if present.
 * Supports both JSON `"retryDelay":"73315s"` and prose `"Please retry in 20h21m55s"` / `"Please retry in 12.5s"`.
 */
export function parseRetryDelayMs(err: unknown): number | null {
  const raw = err instanceof Error ? err.message : String(err);

  const jsonMatch = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i.exec(raw);
  if (jsonMatch) {
    const secs = Number.parseFloat(jsonMatch[1]);
    if (Number.isFinite(secs) && secs >= 0) {
      return Math.round(secs * 1000);
    }
  }

  const proseMatch =
    /retry\s+in\s+(?:(\d+)h)?(?:(\d+)m)?(\d+(?:\.\d+)?)s/i.exec(raw);
  if (proseMatch) {
    const hours = proseMatch[1] ? Number.parseInt(proseMatch[1], 10) : 0;
    const mins = proseMatch[2] ? Number.parseInt(proseMatch[2], 10) : 0;
    const secs = proseMatch[3] ? Number.parseFloat(proseMatch[3]) : 0;
    const totalMs = Math.round((hours * 3600 + mins * 60 + secs) * 1000);
    if (Number.isFinite(totalMs) && totalMs >= 0) {
      return totalMs;
    }
  }

  return null;
}

/**
 * Returns true if the error indicates a Free Tier / project daily quota exhaustion
 * (e.g., 10 requests/day on gemini-3.8-flash-tts) that will NOT recover in seconds.
 */
export function isDailyQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  if (DAILY_QUOTA_PATTERNS.some((re) => re.test(raw))) {
    return true;
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    const delayMs = parseRetryDelayMs(raw);
    if (delayMs !== null && delayMs >= 5 * 60 * 1000) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true for short-lived transient errors (RPM burst, 503 busy, network drop)
 * that are worth retrying after a brief backoff. Daily quota exhaustion is NOT retryable.
 */
export function isRetryableTransientError(err: unknown): boolean {
  if (isDailyQuotaError(err)) {
    return false;
  }
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('500') ||
    raw.includes('502') ||
    raw.includes('503') ||
    raw.includes('504') ||
    raw.includes('INTERNAL') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('high demand') ||
    raw.includes('429') ||
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('ECONNRESET') ||
    raw.includes('ETIMEDOUT') ||
    raw.includes('fetch failed')
  );
}

/**
 * Returns true when an error on a primary model warrants falling back to an alternate model
 * (either daily quota exhaustion or transient availability/rate-limit errors).
 */
export function shouldFallbackToAlternateModel(err: unknown): boolean {
  return isDailyQuotaError(err) || isRetryableTransientError(err);
}

/**
 * Strips flagship-only screenplay tags (<laugh>, <gasp>, <breath>, |backchannel|)
 * when synthesizing through gemini-3.8-flash-lite-tts so literal tags are never spoken aloud.
 */
export function sanitizeScriptForLiteTts(text: string): string {
  return text
    .replace(/<breath>/gi, ' ... ')
    .replace(/<(?:laugh|gasp|chuckle|sigh|whisper|pause)>/gi, ' ')
    .replace(/\|([^|\n]{1,24})\|/g, '$1,')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface DialogueTurnBlock<T extends { speakerSlot: 'A' | 'B' }> {
  speakerSlot: 'A' | 'B';
  turns: T[];
}

/**
 * Groups consecutive turns from the same speaker into a single block to minimize
 * per-turn API calls when using single-speaker fallback synthesis.
 */
export function groupConsecutiveSpeakerTurns<T extends { speakerSlot: 'A' | 'B' }>(
  turns: T[]
): DialogueTurnBlock<T>[] {
  const blocks: DialogueTurnBlock<T>[] = [];
  for (const turn of turns) {
    const prev = blocks[blocks.length - 1];
    if (prev && prev.speakerSlot === turn.speakerSlot) {
      prev.turns.push(turn);
    } else {
      blocks.push({ speakerSlot: turn.speakerSlot, turns: [turn] });
    }
  }
  return blocks;
}

/**
 * Lightweight in-memory circuit breaker tracking models whose daily quota is exhausted
 * so subsequent requests skip straight to healthy fallback models with zero wasted retries.
 */
export class ModelQuotaBreaker {
  private readonly cooldownUntil = new Map<string, number>();

  isAvailable(modelName: string, now = Date.now()): boolean {
    const until = this.cooldownUntil.get(modelName);
    if (!until) return true;
    if (now >= until) {
      this.cooldownUntil.delete(modelName);
      return true;
    }
    return false;
  }

  recordError(modelName: string, err: unknown, now = Date.now()): void {
    if (isDailyQuotaError(err)) {
      const parsedDelay = parseRetryDelayMs(err);
      // Cap cooldown at 30 minutes so if the user swaps to a billing-enabled key or quota resets,
      // the server recovers cleanly without needing a restart.
      const cooldownMs = Math.min(
        Math.max(parsedDelay ?? 15 * 60 * 1000, 60 * 1000),
        30 * 60 * 1000
      );
      this.cooldownUntil.set(modelName, now + cooldownMs);
      return;
    }

    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
      const parsedDelay = parseRetryDelayMs(err);
      const shortCooldown = Math.min(Math.max(parsedDelay ?? 12_000, 5_000), 45_000);
      this.cooldownUntil.set(modelName, now + shortCooldown);
    }
  }

  clear(modelName?: string): void {
    if (modelName) {
      this.cooldownUntil.delete(modelName);
    } else {
      this.cooldownUntil.clear();
    }
  }
}

export function formatQuotaAwareError(err: unknown): QuotaAwareError {
  const raw = err instanceof Error ? err.message : String(err);
  let extracted = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      extracted = parsed.error.message;
    }
  } catch {
    // keep raw message
  }

  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('403')
  ) {
    return {
      status: 403,
      code: 'AUTH',
      retryable: false,
      message: 'API key error. Please check your Gemini API key in Settings > Secrets.',
    };
  }

  if (isDailyQuotaError(err)) {
    return {
      status: 429,
      code: 'DAILY_QUOTA',
      retryable: false,
      message:
        'ਅੱਜ ਦਾ ਮੁਫ਼ਤ (Free Tier) ਰੋਜ਼ਾਨਾ ਆਵਾਜ਼ ਕੋਟਾ ਪੂਰਾ ਹੋ ਗਿਆ ਹੈ। ਵਧੇਰੇ ਸੀਮਾ ਲਈ Settings > Secrets ਵਿੱਚ billing-enabled API key ਚੁਣੋ। (Free Tier daily voice quota reached — select a billing-enabled API key in Settings > Secrets.)',
    };
  }

  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      retryable: true,
      message:
        'ਇੱਕੋ ਵੇਲੇ ਬਹੁਤ ਜ਼ਿਆਦਾ ਬੇਨਤੀਆਂ ਆਈਆਂ ਹਨ। ਕਿਰਪਾ ਕਰਕੇ 10 ਸਕਿੰਟ ਰੁਕ ਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ। (Rate limit reached — please wait 10 seconds and try again.)',
    };
  }

  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return {
      status: 503,
      code: 'SERVICE_BUSY',
      retryable: true,
      message: 'The voice engine is momentarily busy. Please wait 5 seconds and try again.',
    };
  }

  return {
    status: 500,
    code: 'UNKNOWN',
    retryable: false,
    message: extracted || 'Voice generation failed. Please try again.',
  };
}
