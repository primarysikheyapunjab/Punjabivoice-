import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatQuotaAwareError,
  groupConsecutiveSpeakerTurns,
  isDailyQuotaError,
  isRetryableTransientError,
  ModelQuotaBreaker,
  parseRetryDelayMs,
  sanitizeScriptForLiteTts,
  shouldFallbackToAlternateModel,
} from './ttsQuota';

const SAMPLE_DAILY_QUOTA_ERR = new Error(
  JSON.stringify({
    error: {
      code: 429,
      status: 'RESOURCE_EXHAUSTED',
      message:
        'You exceeded your current quota. Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 10, model: gemini-3.8-flash-tts, description: Generate content requests per day limit exceeded on Free Tier. Please retry in 20h21m55.797s.',
      details: [
        {
          '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
          violations: [
            {
              quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier',
              quotaValue: '10',
            },
          ],
        },
        {
          '@type': 'type.googleapis.com/google.rpc.RetryInfo',
          retryDelay: '73315s',
        },
      ],
    },
  })
);

test('detects Free Tier daily quota exhaustion vs short RPM burst', () => {
  assert.equal(isDailyQuotaError(SAMPLE_DAILY_QUOTA_ERR), true);
  assert.equal(isRetryableTransientError(SAMPLE_DAILY_QUOTA_ERR), false);
  assert.equal(shouldFallbackToAlternateModel(SAMPLE_DAILY_QUOTA_ERR), true);

  const shortRpmErr = new Error(
    '{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"Rate limit exceeded. Please retry in 8s.","details":[{"retryDelay":"8s"}]}}'
  );
  assert.equal(isDailyQuotaError(shortRpmErr), false);
  assert.equal(isRetryableTransientError(shortRpmErr), true);
  assert.equal(parseRetryDelayMs(shortRpmErr), 8000);
});

test('parses retryDelay from JSON and prose formats', () => {
  assert.equal(parseRetryDelayMs(SAMPLE_DAILY_QUOTA_ERR), 73315000);
  assert.equal(parseRetryDelayMs('Please retry in 1m15s'), 75000);
  assert.equal(parseRetryDelayMs('random error'), null);
});

test('ModelQuotaBreaker skips daily-exhausted model and recovers after cooldown', () => {
  const breaker = new ModelQuotaBreaker();
  const t0 = 1_000_000;
  assert.equal(breaker.isAvailable('gemini-3.8-flash-tts', t0), true);

  breaker.recordError('gemini-3.8-flash-tts', SAMPLE_DAILY_QUOTA_ERR, t0);
  assert.equal(breaker.isAvailable('gemini-3.8-flash-tts', t0 + 10_000), false);
  assert.equal(breaker.isAvailable('gemini-3.8-flash-lite-tts', t0 + 10_000), true);

  // Recovers after capped 30m cooldown
  assert.equal(breaker.isAvailable('gemini-3.8-flash-tts', t0 + 31 * 60 * 1000), true);
});

test('sanitizeScriptForLiteTts removes screenplay-only vocal tags without breaking Gurmukhi', () => {
  const input = '<laugh> ਬਹੁਤ ਵਧੀਆ! <breath> |ਹਾਂਜੀ| ਹੁਣ ਅਗਲਾ ਪ੍ਰਸ਼ਨ, <gasp> ਕੀ ਤੁਸੀਂ ਜਾਣਦੇ ਹੋ?';
  const cleaned = sanitizeScriptForLiteTts(input);
  assert.equal(cleaned.includes('<laugh>'), false);
  assert.equal(cleaned.includes('<breath>'), false);
  assert.equal(cleaned.includes('<gasp>'), false);
  assert.equal(cleaned.includes('|'), false);
  assert.equal(cleaned.includes('ਬਹੁਤ ਵਧੀਆ!'), true);
  assert.equal(cleaned.includes('ਹਾਂਜੀ,'), true);
});

test('groupConsecutiveSpeakerTurns merges adjacent turns from the same speaker', () => {
  const grouped = groupConsecutiveSpeakerTurns([
    { speakerSlot: 'A' as const, text: 'Line 1' },
    { speakerSlot: 'A' as const, text: 'Line 2' },
    { speakerSlot: 'B' as const, text: 'Reply 1' },
    { speakerSlot: 'A' as const, text: 'Line 3' },
  ]);
  assert.equal(grouped.length, 3);
  assert.equal(grouped[0].speakerSlot, 'A');
  assert.equal(grouped[0].turns.length, 2);
  assert.equal(grouped[1].speakerSlot, 'B');
  assert.equal(grouped[2].speakerSlot, 'A');
});

test('formatQuotaAwareError classifies daily quota as non-retryable with Settings > Secrets guidance', () => {
  const formatted = formatQuotaAwareError(SAMPLE_DAILY_QUOTA_ERR);
  assert.equal(formatted.status, 429);
  assert.equal(formatted.code, 'DAILY_QUOTA');
  assert.equal(formatted.retryable, false);
  assert.match(formatted.message, /Settings > Secrets/);
});
