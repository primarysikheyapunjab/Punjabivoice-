import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  formatQuotaAwareError,
  groupConsecutiveSpeakerTurns,
  isRetryableTransientError,
  ModelQuotaBreaker,
  parseRetryDelayMs,
  sanitizeScriptForLiteTts,
  shouldFallbackToAlternateModel,
} from './src/utils/ttsQuota';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function buildGenAiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isQuotaExhaustedError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('429') ||
    raw.includes('RESOURCE_EXHAUSTED') ||
    /quota|rate\s*limit/i.test(raw)
  );
}

async function runWithDynamicKeys<T>(
  req: express.Request,
  res: express.Response,
  task: (ai: GoogleGenAI, keyIndex: number) => Promise<T>
): Promise<T> {
  let userKeys: string[] = [];
  const rawHeader = req.header('x-gemini-api-keys');
  if (rawHeader) {
    try {
      const parsed = JSON.parse(rawHeader);
      if (Array.isArray(parsed)) {
        userKeys = parsed
          .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
          .map((k) => k.trim());
      }
    } catch {
      // ignore malformed header
    }
  }

  if (userKeys.length === 0) {
    const envKey = process.env.GEMINI_API_KEY?.trim();
    if (!envKey) {
      throw new Error('No Gemini API Key configured. Click "API Keys" at the top to add your keys.');
    }
    return task(buildGenAiClient(envKey), 0);
  }

  const totalKeys = userKeys.length;
  const rawStart = Number(req.header('x-gemini-active-index') ?? '0');
  let activeIndex = Number.isFinite(rawStart)
    ? ((Math.floor(rawStart) % totalKeys) + totalKeys) % totalKeys
    : 0;

  let attemptedCount = 0;
  let lastError: unknown;

  while (attemptedCount < totalKeys) {
    const currentKey = userKeys[activeIndex];
    try {
      const result = await task(buildGenAiClient(currentKey), activeIndex);
      res.setHeader('X-Gemini-Active-Index', String(activeIndex));
      return result;
    } catch (err) {
      lastError = err;
      if (isQuotaExhaustedError(err)) {
        attemptedCount += 1;
        activeIndex = (activeIndex + 1) % totalKeys;
        res.setHeader('X-Gemini-Active-Index', String(activeIndex));
        if (attemptedCount < totalKeys) {
          continue;
        }
        throw new Error(
          `All ${totalKeys} configured API keys have reached their quota limit. Please try again shortly.`
        );
      }
      throw err;
    }
  }

  throw lastError ?? new Error('All available API keys failed.');
}

function extractPcmPayload(buf: Uint8Array): Uint8Array {
  const WAV_HEADER_SIZE = 44;
  if (buf.length <= WAV_HEADER_SIZE) return new Uint8Array(0);
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46) {
    let offset = 12;
    while (offset + 8 <= buf.length) {
      const chunkId = String.fromCharCode(
        buf[offset],
        buf[offset + 1],
        buf[offset + 2],
        buf[offset + 3]
      );
      const view = new DataView(buf.buffer, buf.byteOffset + offset + 4, 4);
      const chunkSize = view.getUint32(0, true);
      if (chunkId === 'data') {
        const start = offset + 8;
        const end = Math.min(buf.length, start + chunkSize);
        return buf.subarray(start, end);
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
    return buf.subarray(WAV_HEADER_SIZE);
  }
  return buf;
}

function concatWavBuffersWithGaps(
  segments: Array<{ wav: Uint8Array; gapBeforeMs?: number }>
): Buffer {
  if (segments.length === 0) return Buffer.alloc(0);
  if (segments.length === 1 && !(segments[0].gapBeforeMs && segments[0].gapBeforeMs > 0)) {
    return Buffer.from(segments[0].wav);
  }

  const first = segments[0].wav;
  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;

  if (
    first.length >= 36 &&
    first[0] === 0x52 &&
    first[1] === 0x49 &&
    first[2] === 0x46 &&
    first[3] === 0x46
  ) {
    const firstView = new DataView(first.buffer, first.byteOffset, first.byteLength);
    numChannels = firstView.getUint16(22, true) || 1;
    sampleRate = firstView.getUint32(24, true) || 24000;
    bitsPerSample = firstView.getUint16(34, true) || 16;
  }

  const blockAlign = numChannels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;
  const pcmParts: Uint8Array[] = [];
  let totalPcmBytes = 0;

  for (let i = 0; i < segments.length; i++) {
    const gapMs = Math.max(0, Math.round(segments[i].gapBeforeMs ?? 0));
    if (gapMs > 0 && i > 0) {
      const sampleCount = Math.round((sampleRate * gapMs) / 1000);
      const silence = new Uint8Array(sampleCount * blockAlign);
      pcmParts.push(silence);
      totalPcmBytes += silence.length;
    }
    const pcm = extractPcmPayload(segments[i].wav);
    pcmParts.push(pcm);
    totalPcmBytes += pcm.length;
  }

  const output = Buffer.alloc(44 + totalPcmBytes);
  output.write('RIFF', 0, 'ascii');
  output.writeUInt32LE(36 + totalPcmBytes, 4);
  output.write('WAVE', 8, 'ascii');
  output.write('fmt ', 12, 'ascii');
  output.writeUInt32LE(16, 16);
  output.writeUInt16LE(1, 20);
  output.writeUInt16LE(numChannels, 22);
  output.writeUInt32LE(sampleRate, 24);
  output.writeUInt32LE(byteRate, 28);
  output.writeUInt16LE(blockAlign, 32);
  output.writeUInt16LE(bitsPerSample, 34);
  output.write('data', 36, 'ascii');
  output.writeUInt32LE(totalPcmBytes, 40);

  let offset = 44;
  for (const part of pcmParts) {
    Buffer.from(part).copy(output, offset);
    offset += part.length;
  }

  return output;
}

function splitIntoChunks(text: string, maxChars = 750): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const units = normalized
    .split(/(?<=[।.!?\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  for (const unit of units) {
    if (!current) {
      if (unit.length <= maxChars) {
        current = unit;
      } else {
        const words = unit.split(/\s+/);
        let line = '';
        for (const word of words) {
          if (line && line.length + 1 + word.length > maxChars) {
            chunks.push(line.trim());
            line = word;
          } else {
            line = line ? `${line} ${word}` : word;
          }
        }
        if (line.trim()) current = line.trim();
      }
      continue;
    }

    if (current.length + 1 + unit.length <= maxChars) {
      current = `${current} ${unit}`;
    } else {
      chunks.push(current.trim());
      current = unit;
    }
  }

  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

function isStudentRole(name: string): boolean {
  const n = name.trim().toLowerCase();
  return (
    n.includes('ਵਿਦਿਆਰਥੀ') ||
    n.includes('ਵਿਦਿਆਰਥਣ') ||
    n.includes('ਬੱਚਾ') ||
    n.includes('ਬੱਚੀ') ||
    /\b(student|child|kid|pupil|learner)\b/i.test(n)
  );
}

function isTeacherRole(name: string): boolean {
  const n = name.trim().toLowerCase();
  return (
    n.includes('ਅਧਿਆਪਕ') ||
    n.includes('ਅਧਿਆਪਕਾ') ||
    n.includes('ਮਾਸਟਰ') ||
    n.includes('ਮੈਡਮ') ||
    /\b(teacher|sir|madam|mentor|guru)\b/i.test(n)
  );
}

const PRACTICE_WORD_TRIGGER_RE =
  /(words\s+for\s+practice|ਵਰਡਸ\s*(?:ਫ਼|ਫ\u0A3C?)ਾਰ\s*ਪ੍ਰੈਕਟਿਸ|ਅਭਿਆਸ\s*(?:ਦੇ|ਲਈ)\s*ਸ਼ਬਦ|(?:first|second|third|fourth|fifth)\s+word\s+is|(?:ਪਹਿਲਾ|ਦੂਜਾ|ਦੂਸਰਾ|ਤੀਜਾ|ਤੀਸਰਾ|ਚੌਥਾ|ਪੰਜਵਾਂ)\s+ਸ਼ਬਦ)/i;

const OUTRO_TRIGGER_RE =
  /(ਸਬਸਕ੍ਰਾਈਬ|subscribe|ਵੀਡੀਓ\s*ਨੂੰ\s*ਲਾਈਕ|ਧੰਨਵਾਦ\s*[।.]?\s*$|ਅਗਲੀ\s*ਵੀਡੀਓ\s*ਵਿੱਚ\s*ਮਿਲਦੇ)/i;

function isPracticeWordText(text: string): boolean {
  return (
    PRACTICE_WORD_TRIGGER_RE.test(text) ||
    /\b[A-Z](?:\s*(?:\.\.\.|-|,)\s*[A-Z]){2,}\b/.test(text)
  );
}

function isOutroText(text: string): boolean {
  return OUTRO_TRIGGER_RE.test(text);
}

const PRACTICE_SECTION_SPLIT_RE =
  /(?=ਅਤੇ\s+ਹੁਣ\s+ਵਾਰੀ\s+ਹੈ\s+ਅੱਜ\s+ਦੇ\s+ਵਰਡਸ|Words\s+for\s+practice|ਵਰਡਸ\s*(?:ਫ਼|ਫ\u0A3C?)ਾਰ\s*ਪ੍ਰੈਕਟਿਸ)/i;

function splitScriptForTts(
  text: string,
  maxChars = 1400
): Array<{ text: string; isPracticeWord: boolean; gapBeforeMs: number }> {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const match = PRACTICE_SECTION_SPLIT_RE.exec(normalized);
  const sections: Array<{ raw: string; isPractice: boolean }> = [];

  if (match && match.index > 0) {
    sections.push({ raw: normalized.slice(0, match.index).trim(), isPractice: false });
    sections.push({ raw: normalized.slice(match.index).trim(), isPractice: true });
  } else {
    sections.push({ raw: normalized, isPractice: isPracticeWordText(normalized) });
  }

  const result: Array<{ text: string; isPracticeWord: boolean; gapBeforeMs: number }> = [];
  for (const section of sections) {
    if (!section.raw) continue;
    const subChunks = splitIntoChunks(section.raw, maxChars);
    subChunks.forEach((chunkText, idx) => {
      const needsGap = result.length > 0 && section.isPractice && idx === 0;
      result.push({
        text: chunkText,
        isPracticeWord: section.isPractice,
        gapBeforeMs: needsGap ? 1300 : 0,
      });
    });
  }

  return result;
}

const GURMUKHI_MATRA_FIDELITY_NOTE =
  'Pronounce every written Gurmukhi vowel sign (matra) with 100% phonetic accuracy — especially distinguishing ੋ (Hora "o", e.g. ਗੁਟਕੋ / ਬੋਲੇ) from ੇ (Lavan "e", e.g. ਕੇ / ਬੋਲੇ).';

const SLOW_PRACTICE_WORDS_DIRECTION =
  'Speak this Words for Practice section VERY SLOWLY, calmly, and unhurriedly (around 0.78x gentle classroom teaching pace). Leave clear 1.5-to-2-second silent pauses at every "..." and between each English word, letter-by-letter spelling, Punjabi meaning, example explanation, and the next word so young primary students can listen and repeat comfortably.';

const modelQuotaBreaker = new ModelQuotaBreaker();

function isTransientError(err: unknown): boolean {
  return isRetryableTransientError(err);
}

function isRateLimitError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED');
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts && isRetryableTransientError(err)) {
        const suggestedMs = parseRetryDelayMs(err);
        const fallbackDelay = (isRateLimitError(err) ? 2500 : 900) * Math.pow(2, attempt - 1);
        const delayMs =
          suggestedMs !== null
            ? Math.min(Math.max(suggestedMs, 1500), 12_000)
            : Math.min(fallbackDelay, 12_000);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function formatApiError(err: unknown) {
  return formatQuotaAwareError(err);
}

const VALID_VOICES = new Set(['Puck', 'Fenrir', 'Charon', 'Kore', 'Zephyr']);
const PREVIEW_WAV_CACHE = new Map<string, Buffer>();
const IN_FLIGHT_PREVIEWS = new Map<string, Promise<Buffer>>();
const PREVIEW_CACHE_DIR = path.join(os.tmpdir(), 'bolivoice-preview-cache-v1');
let previewQueueTail: Promise<void> = Promise.resolve();

function ensurePreviewCacheDir(): void {
  try {
    fs.mkdirSync(PREVIEW_CACHE_DIR, { recursive: true });
  } catch {
    // Non-fatal
  }
}

function getPreviewDiskPath(cacheKey: string): string {
  const safeName = cacheKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(PREVIEW_CACHE_DIR, `${safeName}.wav`);
}

function readPreviewFromCache(cacheKey: string): Buffer | null {
  const memHit = PREVIEW_WAV_CACHE.get(cacheKey);
  if (memHit && memHit.length > 44) return memHit;
  try {
    const filePath = getPreviewDiskPath(cacheKey);
    if (fs.existsSync(filePath)) {
      const diskBuf = fs.readFileSync(filePath);
      if (diskBuf.length > 44) {
        PREVIEW_WAV_CACHE.set(cacheKey, diskBuf);
        return diskBuf;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function writePreviewToCache(cacheKey: string, wavBuffer: Buffer): void {
  if (PREVIEW_WAV_CACHE.size > 60) {
    const oldestKey = PREVIEW_WAV_CACHE.keys().next().value;
    if (oldestKey) PREVIEW_WAV_CACHE.delete(oldestKey);
  }
  PREVIEW_WAV_CACHE.set(cacheKey, wavBuffer);
  try {
    ensurePreviewCacheDir();
    fs.writeFileSync(getPreviewDiskPath(cacheKey), wavBuffer);
  } catch {
    // non-fatal
  }
}

function enqueuePreviewGeneration<T>(task: () => Promise<T>): Promise<T> {
  const run = previewQueueTail.then(task, task);
  previewQueueTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'bolivoice-studio' });
  });

  app.post('/api/tts/preview', async (req, res) => {
    try {
      const { voiceName, role } = req.body as {
        voiceName?: string;
        role?: 'teacher' | 'student' | 'single';
      };

      const selectedVoice = voiceName && VALID_VOICES.has(voiceName) ? voiceName : 'Puck';
      const safeRole: 'teacher' | 'student' | 'single' =
        role === 'teacher' || role === 'student' ? role : 'single';
      const cacheKey = `${selectedVoice}:${safeRole}`;

      const cached = readPreviewFromCache(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('X-Preview-Cache', 'HIT');
        res.setHeader('Cache-Control', 'private, max-age=86400');
        return res.send(cached);
      }

      let sampleText: string;
      let styleDirective: string;
      if (safeRole === 'student') {
        sampleText = 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਸਰ ਜੀ! ਅੱਜ ਦਾ ਪਾਠ ਸੁਣਨ ਲਈ ਮੈਂ ਬਹੁਤ ਉਤਸ਼ਾਹਿਤ ਹਾਂ!';
        styleDirective =
          `Curious, eager primary school student. VOICE DESIGN: Speak strictly as a young 8-to-10-year-old primary school child student with a noticeably higher-pitched, light, innocent, bright kid voice talking respectfully to their teacher — clearly sounding like a young child, never an adult. ${GURMUKHI_MATRA_FIDELITY_NOTE}`;
      } else if (safeRole === 'teacher') {
        sampleText = 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਪਿਆਰੇ ਬੱਚਿਓ! ਅੱਜ ਅਸੀਂ ਮਿਲ ਕੇ ਨਵਾਂ ਪਾਠ ਬੜੇ ਪਿਆਰ ਨਾਲ ਸਿੱਖਾਂਗੇ।';
        styleDirective =
          `Warm, mature, affectionate adult Punjabi school teacher. VOICE DESIGN: Speak as a warm, mature, encouraging adult Punjabi school teacher with clear classroom warmth and authentic native Punjabi pronunciation. ${GURMUKHI_MATRA_FIDELITY_NOTE}`;
      } else {
        sampleText = 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਦੋਸਤੋ! ਮੈਂ ਤੁਹਾਡੀ ਪੰਜਾਬੀ ਸਕ੍ਰਿਪਟ ਨੂੰ ਪੂਰੇ ਜੋਸ਼ ਅਤੇ ਭਾਵ ਨਾਲ ਬੋਲਾਂਗਾ।';
        styleDirective =
          `Lively, expressive, warm native Punjabi speaker with natural human emotion. ${GURMUKHI_MATRA_FIDELITY_NOTE}`;
      }

      let pending = IN_FLIGHT_PREVIEWS.get(cacheKey);
      if (!pending) {
        pending = enqueuePreviewGeneration(async () => {
          const hitWhileQueued = readPreviewFromCache(cacheKey);
          if (hitWhileQueued) return hitWhileQueued;

          return runWithDynamicKeys(req, res, async (ai) => {
            const callPreviewModel = (targetModel: string) =>
              withRetry(
                () =>
                  ai.models.generateContent({
                    model: targetModel,
                    contents: [
                      {
                        role: 'user',
                        parts: [
                          {
                            text: sampleText,
                            speechMetadata: { style: styleDirective },
                          },
                        ],
                      },
                    ],
                    config: {
                      responseModalities: ['AUDIO'],
                      speechConfig: {
                        voiceConfig: {
                          prebuiltVoiceConfig: { voiceName: selectedVoice },
                        },
                      },
                    },
                  }),
                2
              );

            let response;
            try {
              response = await callPreviewModel('gemini-3.8-flash-tts');
            } catch (primaryErr) {
              if (shouldFallbackToAlternateModel(primaryErr)) {
                response = await callPreviewModel('gemini-3.8-flash-lite-tts');
              } else {
                throw primaryErr;
              }
            }

            const base64Audio =
              response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (!base64Audio) {
              throw new Error('Could not generate voice preview. Please try again.');
            }

            const wavBuffer = Buffer.from(base64Audio, 'base64');
            writePreviewToCache(cacheKey, wavBuffer);
            return wavBuffer;
          });
        }).finally(() => {
          IN_FLIGHT_PREVIEWS.delete(cacheKey);
        });

        IN_FLIGHT_PREVIEWS.set(cacheKey, pending);
      }

      const wavBuffer = await pending;
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('X-Preview-Cache', 'MISS');
      res.setHeader('Cache-Control', 'private, max-age=86400');
      return res.send(wavBuffer);
    } catch (err) {
      console.error('[TTS Preview Error]', err);
      const { status, message, code, retryable } = formatApiError(err);
      return res.status(status).json({ error: message, code, retryable });
    }
  });

  app.post('/api/tts/generate', async (req, res) => {
    try {
      const { text, voiceName, stylePrompt, engine, forcePracticePace } = req.body as {
        text?: string;
        voiceName?: string;
        stylePrompt?: string;
        engine?: 'expressive' | 'fast';
        forcePracticePace?: boolean;
      };

      const cleanedText = typeof text === 'string' ? text.trim() : '';
      if (!cleanedText) {
        return res.status(400).json({ error: 'Please enter Punjabi or multilingual text to speak.' });
      }
      if (cleanedText.length > 12000) {
        return res.status(400).json({ error: 'Script exceeds the 12,000 character limit.' });
      }

      const selectedVoice = voiceName && VALID_VOICES.has(voiceName) ? voiceName : 'Puck';
      const model =
        engine === 'fast' ? 'gemini-3.8-flash-lite-tts' : 'gemini-3.8-flash-tts';

      const baseStyle =
        typeof stylePrompt === 'string' && stylePrompt.trim().length > 0
          ? stylePrompt.trim()
          : 'Energetic, warm, deeply expressive native Punjabi human speaker with natural emotion and lively intonation.';

      const chunks = splitScriptForTts(cleanedText, 1400);
      const wavSegments: Array<{ wav: Uint8Array; gapBeforeMs: number }> = [];

      for (const chunk of chunks) {
        const isSlowPractice = Boolean(forcePracticePace) || chunk.isPracticeWord;
        const chunkStyle = isSlowPractice
          ? `${baseStyle} ${SLOW_PRACTICE_WORDS_DIRECTION} ${GURMUKHI_MATRA_FIDELITY_NOTE}`
          : `${baseStyle} ${GURMUKHI_MATRA_FIDELITY_NOTE}`;

        const response = await runWithDynamicKeys(req, res, async (ai) => {
          const synthesizeChunk = (targetModel: string) => {
            const textForModel =
              targetModel === 'gemini-3.8-flash-lite-tts'
                ? sanitizeScriptForLiteTts(chunk.text) || chunk.text
                : chunk.text;
            return withRetry(
              () =>
                ai.models.generateContent({
                  model: targetModel,
                  contents: [
                    {
                      role: 'user',
                      parts: [
                        {
                          text: textForModel,
                          speechMetadata: {
                            style: chunkStyle,
                          },
                        },
                      ],
                    },
                  ],
                  config: {
                    responseModalities: ['AUDIO'],
                    speechConfig: {
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: selectedVoice },
                      },
                    },
                  },
                }),
              2
            );
          };

          const preferFlagship =
            model === 'gemini-3.8-flash-tts' &&
            modelQuotaBreaker.isAvailable('gemini-3.8-flash-tts');

          if (preferFlagship) {
            try {
              return await synthesizeChunk('gemini-3.8-flash-tts');
            } catch (primaryErr) {
              if (shouldFallbackToAlternateModel(primaryErr)) {
                modelQuotaBreaker.recordError('gemini-3.8-flash-tts', primaryErr);
                return await synthesizeChunk('gemini-3.8-flash-lite-tts');
              }
              throw primaryErr;
            }
          }
          return await synthesizeChunk('gemini-3.8-flash-lite-tts');
        });

        const base64Audio =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          throw new Error('The voice engine returned an empty audio response. Please try again.');
        }
        wavSegments.push({
          wav: Uint8Array.from(Buffer.from(base64Audio, 'base64')),
          gapBeforeMs: chunk.gapBeforeMs,
        });
      }

      const finalWav = concatWavBuffersWithGaps(wavSegments);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'no-store');
      return res.send(finalWav);
    } catch (err) {
      console.error('[TTS Generate Error]', err);
      const { status, message, code, retryable } = formatApiError(err);
      return res.status(status).json({ error: message, code, retryable });
    }
  });

  app.post('/api/tts/dialogue', async (req, res) => {
    try {
      const { speakerA, speakerB, turns, isBatchSegment, forcePracticePace } = req.body as {
        speakerA?: { name: string; voiceName: string; style: string };
        speakerB?: { name: string; voiceName: string; style: string };
        turns?: Array<{ speakerSlot: 'A' | 'B'; text: string; emotionNote?: string }>;
        isBatchSegment?: boolean;
        forcePracticePace?: boolean;
      };

      if (!speakerA?.name?.trim() || !speakerB?.name?.trim()) {
        return res.status(400).json({ error: 'Both speaker names are required.' });
      }
      if (!Array.isArray(turns) || turns.length === 0) {
        return res.status(400).json({ error: 'Please add dialogue lines for both speakers.' });
      }

      const validTurns = turns.filter((t) => typeof t.text === 'string' && t.text.trim().length > 0);
      const usedSlots = new Set(validTurns.map((t) => t.speakerSlot));
      if (!isBatchSegment && usedSlots.size < 2) {
        return res
          .status(400)
          .json({ error: 'Dialogue mode requires at least one line for each of the two speakers.' });
      }

      const voiceA = VALID_VOICES.has(speakerA.voiceName) ? speakerA.voiceName : 'Charon';
      const voiceB = VALID_VOICES.has(speakerB.voiceName) ? speakerB.voiceName : 'Zephyr';

      const speakerAIsStudent = isStudentRole(speakerA.name);
      const speakerBIsStudent = isStudentRole(speakerB.name);
      const speakerAIsTeacher = isTeacherRole(speakerA.name);
      const speakerBIsTeacher = isTeacherRole(speakerB.name);

      const enrichRoleStyle = (rawStyle: string, isStudent: boolean, isTeacher: boolean, fallback: string) => {
        const base = rawStyle.trim() || fallback;
        if (isStudent) {
          return `${base}. VOICE DESIGN: Speak strictly as a young 8-to-10-year-old primary school child student with a noticeably higher-pitched, light, innocent, bright kid voice — clearly younger than an adult teacher, never sounding like an adult or a second teacher.`;
        }
        if (isTeacher) {
          return `${base}. VOICE DESIGN: Speak as a warm, mature, affectionate adult Punjabi school teacher with a steady, deeper adult mentoring voice.`;
        }
        return base;
      };

      const styleA = enrichRoleStyle(
        speakerA.style ?? '',
        speakerAIsStudent,
        speakerAIsTeacher,
        'Warm, mature adult Punjabi teacher with natural classroom warmth'
      );
      const styleB = enrichRoleStyle(
        speakerB.style ?? '',
        speakerBIsStudent,
        speakerBIsTeacher,
        'Bright, curious young Punjabi student with natural excitement'
      );

      interface AnnotatedTurn {
        speakerSlot: 'A' | 'B';
        text: string;
        emotionNote?: string;
        isPracticeWord: boolean;
        startsNewPracticeWord: boolean;
      }

      const annotatedTurns: AnnotatedTurn[] = [];
      let inPracticeSection = Boolean(forcePracticePace);
      for (const turn of validTurns) {
        const triggersPractice = isPracticeWordText(turn.text);
        const triggersOutro = isOutroText(turn.text) && !triggersPractice;
        if (triggersPractice) {
          inPracticeSection = true;
        } else if (inPracticeSection && triggersOutro) {
          inPracticeSection = false;
        }
        annotatedTurns.push({
          speakerSlot: turn.speakerSlot,
          text: turn.text.trim(),
          emotionNote: turn.emotionNote?.trim() || undefined,
          isPracticeWord: inPracticeSection && !triggersOutro,
          startsNewPracticeWord: triggersPractice,
        });
      }

      interface TurnBatch {
        turns: AnnotatedTurn[];
        gapBeforeMs: number;
      }

      const totalChars = annotatedTurns.reduce((sum, t) => sum + t.text.length, 0);
      const batches: TurnBatch[] = [];

      if (totalChars <= 4200 && annotatedTurns.length <= 36) {
        batches.push({ turns: annotatedTurns, gapBeforeMs: 0 });
      } else {
        let currentBatch: AnnotatedTurn[] = [];
        let currentChars = 0;
        let pendingGapMs = 0;

        const flushBatch = () => {
          if (currentBatch.length > 0) {
            batches.push({ turns: currentBatch, gapBeforeMs: pendingGapMs });
            currentBatch = [];
            currentChars = 0;
            pendingGapMs = 0;
          }
        };

        for (const turn of annotatedTurns) {
          const enteredPracticeAtBoundary =
            currentBatch.length > 0 &&
            turn.startsNewPracticeWord &&
            !currentBatch[currentBatch.length - 1].isPracticeWord;
          const shouldBreakForSize =
            currentBatch.length >= 24 ||
            (currentBatch.length > 0 && currentChars + turn.text.length > 3600);

          if (enteredPracticeAtBoundary) {
            flushBatch();
            pendingGapMs = 1300;
          } else if (shouldBreakForSize) {
            flushBatch();
            pendingGapMs = turn.isPracticeWord ? 1100 : 0;
          }

          currentBatch.push(turn);
          currentChars += turn.text.length;
        }
        flushBatch();
      }

      const wavSegments: Array<{ wav: Uint8Array; gapBeforeMs: number }> = [];
      let usedModelHeader = 'gemini-3.8-flash-tts';

      const synthesizeSingleSpeakerBlockWithLite = async (
        ai: GoogleGenAI,
        blockTurns: AnnotatedTurn[],
        gapBeforeMs: number
      ) => {
        const isA = blockTurns[0].speakerSlot === 'A';
        const soleVoice = isA ? voiceA : voiceB;
        const soleStyle = isA ? styleA : styleB;
        const anyPractice = blockTurns.some((t) => t.isPracticeWord);
        const emotionNotes = blockTurns
          .map((t) => t.emotionNote)
          .filter(Boolean)
          .join('; ');
        const combinedRaw = blockTurns.map((t) => t.text).join('\n');
        const cleanedForLite = sanitizeScriptForLiteTts(combinedRaw) || combinedRaw;

        const response = await withRetry(
          () =>
            ai.models.generateContent({
              model: 'gemini-3.8-flash-lite-tts',
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: cleanedForLite,
                      speechMetadata: {
                        style: `${soleStyle}${emotionNotes ? ` Emotion/tone: ${emotionNotes}.` : ''}${anyPractice ? ` ${SLOW_PRACTICE_WORDS_DIRECTION}` : ''} ${GURMUKHI_MATRA_FIDELITY_NOTE} Authentic native Punjabi pronunciation.`,
                      },
                    },
                  ],
                },
              ],
              config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: soleVoice },
                  },
                },
              },
            }),
          2
        );

        const base64Audio =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          throw new Error('The dialogue voice engine returned an empty audio response.');
        }
        wavSegments.push({
          wav: Uint8Array.from(Buffer.from(base64Audio, 'base64')),
          gapBeforeMs,
        });
      };

      for (const batch of batches) {
        const batchSlots = new Set(batch.turns.map((t) => t.speakerSlot));
        const hasBothSpeakers = batchSlots.size >= 2;

        await runWithDynamicKeys(req, res, async (ai) => {
          if (hasBothSpeakers) {
            let synthesizedByFlagship = false;

            if (modelQuotaBreaker.isAvailable('gemini-3.8-flash-tts')) {
              const parts = batch.turns.map((turn) => {
                const isA = turn.speakerSlot === 'A';
                const speakerId = isA ? 'SpeakerA' : 'SpeakerB';
                const speakerStyle = isA ? styleA : styleB;
                const turnEmotion = turn.emotionNote
                  ? ` Express this specific line with emotion/tone: ${turn.emotionNote}.`
                  : '';
                const practicePace = turn.isPracticeWord
                  ? ` ${SLOW_PRACTICE_WORDS_DIRECTION}`
                  : '';

                return {
                  text: `${speakerId}: ${turn.text}`,
                  speechMetadata: {
                    speaker: speakerId,
                    style: `${speakerStyle}${turnEmotion}${practicePace} ${GURMUKHI_MATRA_FIDELITY_NOTE} Authentic native Punjabi pronunciation and natural human conversational emotion.`,
                  },
                };
              });

              try {
                const response = await withRetry(
                  () =>
                    ai.models.generateContent({
                      model: 'gemini-3.8-flash-tts',
                      contents: [{ role: 'user', parts }],
                      config: {
                        responseModalities: ['AUDIO'],
                        speechConfig: {
                          multiSpeakerVoiceConfig: {
                            speakerVoiceConfigs: [
                              {
                                speaker: 'SpeakerA',
                                voiceConfig: {
                                  prebuiltVoiceConfig: { voiceName: voiceA },
                                },
                              },
                              {
                                speaker: 'SpeakerB',
                                voiceConfig: {
                                  prebuiltVoiceConfig: { voiceName: voiceB },
                                },
                              },
                            ],
                          },
                        },
                      },
                    }),
                  2
                );

                const base64Audio =
                  response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
                if (!base64Audio) {
                  throw new Error('The dialogue voice engine returned an empty audio response.');
                }
                wavSegments.push({
                  wav: Uint8Array.from(Buffer.from(base64Audio, 'base64')),
                  gapBeforeMs: batch.gapBeforeMs,
                });
                synthesizedByFlagship = true;
              } catch (primaryErr) {
                if (shouldFallbackToAlternateModel(primaryErr)) {
                  modelQuotaBreaker.recordError('gemini-3.8-flash-tts', primaryErr);
                } else {
                  throw primaryErr;
                }
              }
            }

            if (!synthesizedByFlagship) {
              usedModelHeader = 'gemini-3.8-flash-lite-tts';
              const speakerBlocks = groupConsecutiveSpeakerTurns(batch.turns);
              for (let bIdx = 0; bIdx < speakerBlocks.length; bIdx++) {
                const block = speakerBlocks[bIdx];
                const entersPractice =
                  bIdx > 0 &&
                  block.turns.some((t) => t.startsNewPracticeWord) &&
                  !speakerBlocks[bIdx - 1].turns.some((t) => t.isPracticeWord);
                const blockGapMs =
                  bIdx === 0
                    ? batch.gapBeforeMs
                    : entersPractice
                      ? 1300
                      : block.turns[0].isPracticeWord
                        ? 950
                        : 260;

                await synthesizeSingleSpeakerBlockWithLite(ai, block.turns, blockGapMs);
                if (bIdx < speakerBlocks.length - 1) {
                  await new Promise((resolve) => setTimeout(resolve, 120));
                }
              }
            }
          } else {
            const soleSlot = batch.turns[0].speakerSlot;
            const isA = soleSlot === 'A';
            const soleVoice = isA ? voiceA : voiceB;
            const soleStyle = isA ? styleA : styleB;
            const anyPractice = batch.turns.some((t) => t.isPracticeWord);
            const emotionNotes = batch.turns
              .map((t) => t.emotionNote)
              .filter(Boolean)
              .join('; ');
            const combinedText = batch.turns.map((t) => t.text).join('\n\n');

            let synthesizedSoleByFlagship = false;
            if (modelQuotaBreaker.isAvailable('gemini-3.8-flash-tts')) {
              try {
                const response = await withRetry(
                  () =>
                    ai.models.generateContent({
                      model: 'gemini-3.8-flash-tts',
                      contents: [
                        {
                          role: 'user',
                          parts: [
                            {
                              text: combinedText,
                              speechMetadata: {
                                style: `${soleStyle}${emotionNotes ? ` Emotion/tone: ${emotionNotes}.` : ''}${anyPractice ? ` ${SLOW_PRACTICE_WORDS_DIRECTION}` : ''} ${GURMUKHI_MATRA_FIDELITY_NOTE} Authentic native Punjabi pronunciation.`,
                              },
                            },
                          ],
                        },
                      ],
                      config: {
                        responseModalities: ['AUDIO'],
                        speechConfig: {
                          voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: soleVoice },
                          },
                        },
                      },
                    }),
                  2
                );

                const base64Audio =
                  response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
                if (!base64Audio) {
                  throw new Error('The dialogue voice engine returned an empty audio response.');
                }
                wavSegments.push({
                  wav: Uint8Array.from(Buffer.from(base64Audio, 'base64')),
                  gapBeforeMs: batch.gapBeforeMs,
                });
                synthesizedSoleByFlagship = true;
              } catch (primaryErr) {
                if (shouldFallbackToAlternateModel(primaryErr)) {
                  modelQuotaBreaker.recordError('gemini-3.8-flash-tts', primaryErr);
                } else {
                  throw primaryErr;
                }
              }
            }

            if (!synthesizedSoleByFlagship) {
              usedModelHeader = 'gemini-3.8-flash-lite-tts';
              await synthesizeSingleSpeakerBlockWithLite(ai, batch.turns, batch.gapBeforeMs);
            }
          }
        });
      }

      const finalWav = concatWavBuffersWithGaps(wavSegments);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('X-TTS-Model', usedModelHeader);
      res.setHeader('Cache-Control', 'no-store');
      return res.send(finalWav);
    } catch (err) {
      console.error('[TTS Dialogue Error]', err);
      const { status, message, code, retryable } = formatApiError(err);
      return res.status(status).json({ error: message, code, retryable });
    }
  });

  app.post('/api/script/enhance', async (req, res) => {
    try {
      const { text, mode, emotionLabel } = req.body as {
        text?: string;
        mode?: 'expressive' | 'gurmukhi';
        emotionLabel?: string;
      };

      const cleaned = typeof text === 'string' ? text.trim() : '';
      if (!cleaned) {
        return res.status(400).json({ error: 'Please enter some text to enhance.' });
      }

      const instruction =
        mode === 'gurmukhi'
          ? `You are a native Punjabi linguist. Convert the user's text (whether Romanized Punjabi, Hindi-mixed, or English) into natural, authentic, spoken Gurmukhi Punjabi (ਪੰਜਾਬੀ) script with proper Gurmukhi punctuation (।, !, ?). Keep the exact meaning and conversational energy. Output ONLY the final Gurmukhi script with no commentary or quotes.`
          : `You are an elite Punjabi voiceover director. Rewrite and polish the user's Punjabi script into vivid, natural spoken Gurmukhi Punjabi optimized for "${emotionLabel || 'energetic and emotional'}" human voiceover delivery. Preserve the user's exact message, improve natural spoken rhythm, add Gurmukhi punctuation (।, !, ?, ...), and sparingly insert 1 to 3 realistic vocal cues (<breath>, <laugh>, or <gasp>) ONLY where a real human voice actor would naturally breathe or react. Output ONLY the enhanced Gurmukhi script with no explanation or markdown.`;

      const enhanced = await runWithDynamicKeys(req, res, async (ai) => {
        let response;
        try {
          response = await withRetry(
            () =>
              ai.models.generateContent({
                model: 'gemini-4-hydrogen',
                contents: cleaned,
                config: {
                  systemInstruction: instruction,
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              }),
            2
          );
        } catch (primaryErr) {
          if (!isTransientError(primaryErr)) throw primaryErr;
          response = await withRetry(
            () =>
              ai.models.generateContent({
                model: 'gemini-3.1-flash-lite',
                contents: cleaned,
                config: {
                  systemInstruction: instruction,
                },
              }),
            2
          );
        }
        return (response.text ?? '').trim();
      });

      if (!enhanced) {
        throw new Error('Could not enhance the script. Please try again.');
      }
      return res.json({ text: enhanced });
    } catch (err) {
      console.error('[Script Enhance Error]', err);
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/script/from-matter', async (req, res) => {
    try {
      const {
        rawText,
        fileBase64,
        fileMimeType,
        systemPrompt,
      } = req.body as {
        rawText?: string;
        fileBase64?: string;
        fileMimeType?: string;
        systemPrompt?: string;
      };

      const cleanedText = typeof rawText === 'string' ? rawText.trim() : '';
      const hasFile = typeof fileBase64 === 'string' && fileBase64.length > 0;

      if (!cleanedText && !hasFile) {
        return res
          .status(400)
          .json({ error: 'Please upload a PDF/photo or paste Punjabi matter first.' });
      }

      const parts: Array<
        { inlineData: { mimeType: string; data: string } } | { text: string }
      > = [];

      if (hasFile) {
        const safeMime =
          fileMimeType &&
          (fileMimeType === 'application/pdf' || fileMimeType.startsWith('image/'))
            ? fileMimeType
            : 'application/pdf';
        parts.push({
          inlineData: {
            mimeType: safeMime,
            data: fileBase64,
          },
        });
      }

      parts.push({
        text: cleanedText
          ? `Here is the source matter to classify and convert into a Step 1 expressive Punjabi voiceover script:\n\n${cleanedText}`
          : 'Carefully read the attached document/photo according to the instructions, identify whether it is a Morning Slide ("morning-slide"), Textbook Chapter/Lesson ("syllabus"), or General Matter ("general"), and generate the complete Step 1 Punjabi script ready for review.',
      });

      const systemInstruction =
        systemPrompt?.trim() ||
        'Read the Punjabi content accurately and generate an expressive Gurmukhi Punjabi script.';

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          detectedType: {
            type: Type.STRING,
            description:
              'Exactly one of: "morning-slide" (SCERT Punjab morning assembly slide with Thought, GK, Riddle, Practice Words), "syllabus" (textbook chapter, lesson, story, poem, or syllabus page), or "general".',
          },
          detectedTitle: {
            type: Type.STRING,
            description:
              'Short Punjabi title of the detected source (e.g., "ਸਵੇਰ ਦੀ ਸਭਾ — 02 ਦਸੰਬਰ 2026" or the lesson/chapter name).',
          },
          script: {
            type: Type.STRING,
            description:
              'The complete, ready-to-review Step 1 Gurmukhi Punjabi voice-over script with no markdown code fences or meta commentary.',
          },
        },
        required: ['detectedType', 'detectedTitle', 'script'],
      };

      const rawJson = await runWithDynamicKeys(req, res, async (ai) => {
        let response;
        try {
          response = await withRetry(
            () =>
              ai.models.generateContent({
                model: 'gemini-4-hydrogen',
                contents: { parts },
                config: {
                  systemInstruction,
                  responseMimeType: 'application/json',
                  responseSchema,
                  thinkingConfig: {
                    thinkingLevel: hasFile ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
                  },
                },
              }),
            2
          );
        } catch (primaryErr) {
          if (!isTransientError(primaryErr)) throw primaryErr;
          response = await withRetry(
            () =>
              ai.models.generateContent({
                model: 'gemini-3.1-flash-lite',
                contents: { parts },
                config: {
                  systemInstruction,
                  responseMimeType: 'application/json',
                  responseSchema,
                },
              }),
            2
          );
        }
        return (response.text ?? '').trim();
      });

      if (!rawJson) {
        throw new Error('Could not extract a script from this matter. Please try again.');
      }

      let detectedType: 'morning-slide' | 'syllabus' | 'general' = 'general';
      let detectedTitle = '';
      let script = '';

      try {
        const parsed = JSON.parse(rawJson) as {
          detectedType?: string;
          detectedTitle?: string;
          script?: string;
        };
        if (
          parsed.detectedType === 'morning-slide' ||
          parsed.detectedType === 'syllabus' ||
          parsed.detectedType === 'general'
        ) {
          detectedType = parsed.detectedType;
        }
        detectedTitle = (parsed.detectedTitle ?? '').trim();
        script = (parsed.script ?? '').trim();
      } catch {
        script = rawJson;
      }

      if (!script) {
        throw new Error('Could not extract a script from this matter. Please try again.');
      }
      script = script
        .replace(/\r\n/g, '\n')
        .replace(/([^\n])\s+(\[[^\[\]]+\]\s*[:：-])/g, '$1\n\n$2');
      return res.json({ detectedType, detectedTitle, script });
    } catch (err) {
      console.error('[Matter To Script Error]', err);
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/script/to-json', async (req, res) => {
    try {
      const { script, systemPrompt } = req.body as {
        script?: string;
        systemPrompt?: string;
      };

      const cleaned = typeof script === 'string' ? script.trim() : '';
      if (!cleaned) {
        return res
          .status(400)
          .json({ error: 'Please generate or enter a Step 1 script before creating Step 2 JSON.' });
      }

      const systemInstruction =
        systemPrompt?.trim() ||
        'Convert the provided Punjabi script into a valid bifurcated slideSteps JSON array.';

      const userPrompt = `Approved Step 1 Punjabi Script:\n\n${cleaned}\n\nਹੁਣ ਤੁਸੀਂ ਦੂਸਰਾ ਸਟੈੱਪ ਕਰੋ (Generate the complete, valid bifurcated slideSteps JSON array now).`;

      const rawText = await runWithDynamicKeys(req, res, async (ai) => {
        let response;
        try {
          response = await withRetry(
            () =>
              ai.models.generateContent({
                model: 'gemini-4-hydrogen',
                contents: userPrompt,
                config: {
                  systemInstruction,
                  responseMimeType: 'application/json',
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              }),
            2
          );
        } catch (primaryErr) {
          if (!isTransientError(primaryErr)) throw primaryErr;
          response = await withRetry(
            () =>
              ai.models.generateContent({
                model: 'gemini-3.1-flash-lite',
                contents: userPrompt,
                config: {
                  systemInstruction,
                  responseMimeType: 'application/json',
                },
              }),
            2
          );
        }
        return (response.text ?? '').trim();
      });

      const unfenced = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const firstBracket = unfenced.indexOf('[');
      const lastBracket = unfenced.lastIndexOf(']');
      if (firstBracket === -1 || lastBracket === -1 || lastBracket <= firstBracket) {
        throw new Error('Could not build a valid JSON slide array. Please try again.');
      }

      const slideSteps: unknown = JSON.parse(unfenced.slice(firstBracket, lastBracket + 1));
      if (!Array.isArray(slideSteps)) {
        throw new Error('Generated JSON was not a valid slideSteps array.');
      }

      return res.json({
        slideSteps,
        slideCount: slideSteps.length,
        formattedJson: JSON.stringify(slideSteps, null, 2),
      });
    } catch (err) {
      console.error('[Script To JSON Error]', err);
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BoliVoice Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
