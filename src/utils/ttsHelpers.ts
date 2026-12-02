import { DIALECT_OPTIONS, EMOTION_PRESETS, VOICE_PERSONAS } from '../data/presets';
import type { DialectId, DialogueTurn, PrebuiltVoiceName } from '../types/voice';

export interface StylePromptOptions {
  voiceId: PrebuiltVoiceName;
  emotionId: string;
  dialectId: DialectId;
  energy: number;
  pace: number;
  customDirection?: string;
}

export interface ValidationResult {
  valid: boolean;
  errorCode?:
    | 'EMPTY_SCRIPT'
    | 'SCRIPT_TOO_LONG'
    | 'EMPTY_DIALOGUE'
    | 'MISSING_SECOND_SPEAKER'
    | 'EMPTY_SPEAKER_NAME';
}

export interface ScriptStats {
  characters: number;
  words: number;
  estimatedSeconds: number;
}

export function buildExpressiveStylePrompt(options: StylePromptOptions): string {
  const voice = VOICE_PERSONAS.find((v) => v.id === options.voiceId);
  const emotion = EMOTION_PRESETS.find((e) => e.id === options.emotionId);
  const dialect = DIALECT_OPTIONS.find((d) => d.id === options.dialectId);

  const energy = Math.max(0, Math.min(100, options.energy));
  const pace = Math.max(0.75, Math.min(1.35, options.pace));

  let energyDesc: string;
  if (energy >= 80) {
    energyDesc =
      'maximum vibrant energy, strong vocal dynamics, passionate excitement, and animated expressiveness';
  } else if (energy >= 55) {
    energyDesc = 'lively, engaging natural energy with expressive highs and lows';
  } else if (energy >= 30) {
    energyDesc = 'warm, composed, heartfelt moderate energy';
  } else {
    energyDesc = 'soft, intimate, calm, deeply reflective delivery';
  }

  let paceDesc: string;
  if (pace >= 1.15) {
    paceDesc = 'brisk, punchy, energetic speaking pace';
  } else if (pace >= 0.95) {
    paceDesc = 'natural conversational human pacing with organic micro-pauses';
  } else {
    paceDesc = 'slow, unhurried, deliberate pacing that lets every emotion breathe';
  }

  const segments: string[] = [
    emotion?.styleDirective ?? 'Expressive, lifelike human speaker with rich emotional inflection',
    voice?.baseDirection ?? 'Natural warm human voice',
    dialect?.directive ?? 'authentic native Punjabi pronunciation',
    energyDesc,
    paceDesc,
    'Deliver with completely natural human prosody, authentic emotions, crystal-clear Gurmukhi/Punjabi pronunciation honoring every written vowel sign (especially distinguishing ੋ Hora "o" from ੇ Lavan "e"), natural breaths, generous calm pauses on "...", and zero robotic flatness.',
  ];

  const trimmedCustom = options.customDirection?.trim();
  if (trimmedCustom) {
    segments.push(`Additional director cue: ${trimmedCustom}`);
  }

  return segments.join('. ');
}

export function splitScriptIntoChunks(text: string, maxChars = 750): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const rawUnits = normalized
    .split(/(?<=[।.!?\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  for (const unit of rawUnits) {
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
        if (line.trim()) {
          current = line.trim();
        }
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

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

export function concatenateWavBuffers(buffers: Uint8Array[]): Uint8Array {
  if (buffers.length === 0) {
    return new Uint8Array(0);
  }
  if (buffers.length === 1) {
    return buffers[0];
  }

  const WAV_HEADER_SIZE = 44;
  const first = buffers[0];

  const extractPcmPayload = (buf: Uint8Array): Uint8Array => {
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
  };

  const pcmSlices = buffers.map(extractPcmPayload);
  const totalPcmBytes = pcmSlices.reduce((acc, s) => acc + s.length, 0);

  const output = new Uint8Array(WAV_HEADER_SIZE + totalPcmBytes);
  const outView = new DataView(output.buffer);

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

  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      output[offset + i] = str.charCodeAt(i);
    }
  };

  writeAscii(0, 'RIFF');
  outView.setUint32(4, 36 + totalPcmBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  outView.setUint32(16, 16, true);
  outView.setUint16(20, 1, true);
  outView.setUint16(22, numChannels, true);
  outView.setUint32(24, sampleRate, true);
  outView.setUint32(28, byteRate, true);
  outView.setUint16(32, blockAlign, true);
  outView.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  outView.setUint32(40, totalPcmBytes, true);

  let writeOffset = WAV_HEADER_SIZE;
  for (const slice of pcmSlices) {
    output.set(slice, writeOffset);
    writeOffset += slice.length;
  }

  return output;
}

export interface WavSegmentWithGap {
  wav: Uint8Array;
  gapBeforeMs?: number;
}

/**
 * Concatenates multiple RIFF WAV clips while inserting clean PCM silence gaps (in ms)
 * before specified segments (used for calm breathing gaps in Words for Practice).
 */
export function concatenateWavBuffersWithGaps(segments: WavSegmentWithGap[]): Uint8Array {
  if (segments.length === 0) {
    return new Uint8Array(0);
  }
  if (segments.length === 1 && !(segments[0].gapBeforeMs && segments[0].gapBeforeMs > 0)) {
    return segments[0].wav;
  }

  const WAV_HEADER_SIZE = 44;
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

  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;

  const extractPcmPayload = (buf: Uint8Array): Uint8Array => {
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
  };

  const parts: Uint8Array[] = [];
  let totalPcmBytes = 0;

  for (let i = 0; i < segments.length; i++) {
    const gapMs = Math.max(0, Math.round(segments[i].gapBeforeMs ?? 0));
    if (gapMs > 0 && i > 0) {
      const sampleCount = Math.round((sampleRate * gapMs) / 1000);
      const silenceBytes = sampleCount * blockAlign;
      parts.push(new Uint8Array(silenceBytes));
      totalPcmBytes += silenceBytes;
    }
    const pcm = extractPcmPayload(segments[i].wav);
    parts.push(pcm);
    totalPcmBytes += pcm.length;
  }

  const output = new Uint8Array(WAV_HEADER_SIZE + totalPcmBytes);
  const outView = new DataView(output.buffer);
  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      output[offset + i] = str.charCodeAt(i);
    }
  };

  writeAscii(0, 'RIFF');
  outView.setUint32(4, 36 + totalPcmBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  outView.setUint32(16, 16, true);
  outView.setUint16(20, 1, true);
  outView.setUint16(22, numChannels, true);
  outView.setUint32(24, sampleRate, true);
  outView.setUint32(28, byteRate, true);
  outView.setUint16(32, blockAlign, true);
  outView.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  outView.setUint32(40, totalPcmBytes, true);

  let writeOffset = WAV_HEADER_SIZE;
  for (const part of parts) {
    output.set(part, writeOffset);
    writeOffset += part.length;
  }

  return output;
}

export function isStudentSpeakerName(name: string): boolean {
  const n = name.trim().toLowerCase();
  if (!n) return false;
  return (
    n.includes('ਵਿਦਿਆਰਥੀ') ||
    n.includes('ਵਿਦਿਆਰਥਣ') ||
    n.includes('ਬੱਚਾ') ||
    n.includes('ਬੱਚੀ') ||
    /\b(student|child|kid|pupil|learner)\b/i.test(n)
  );
}

export function isTeacherSpeakerName(name: string): boolean {
  const n = name.trim().toLowerCase();
  if (!n) return false;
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

export function isPracticeWordsContent(text: string): boolean {
  return (
    PRACTICE_WORD_TRIGGER_RE.test(text) ||
    /\b[A-Z](?:\s*(?:\.\.\.|-|,)\s*[A-Z]){2,}\b/.test(text)
  );
}

export function isOutroContent(text: string): boolean {
  return OUTRO_TRIGGER_RE.test(text);
}

export interface TtsScriptChunk {
  text: string;
  isPracticeWord: boolean;
  gapBeforeMs: number;
}

const PRACTICE_SECTION_SPLIT_RE =
  /(?=ਅਤੇ\s+ਹੁਣ\s+ਵਾਰੀ\s+ਹੈ\s+ਅੱਜ\s+ਦੇ\s+ਵਰਡਸ|Words\s+for\s+practice|ਵਰਡਸ\s*(?:ਫ਼|ਫ\u0A3C?)ਾਰ\s*ਪ੍ਰੈਕਟਿਸ)/i;

/**
 * Splits a single-voice script into quota-safe TTS chunks, isolating the Words for Practice
 * section so it receives slower teaching direction and a calm 1.3s acoustic silence gap.
 */
export function splitScriptForTts(text: string, maxChars = 1400): TtsScriptChunk[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const match = PRACTICE_SECTION_SPLIT_RE.exec(normalized);
  const sections: Array<{ raw: string; isPractice: boolean }> = [];

  if (match && match.index > 0) {
    sections.push({ raw: normalized.slice(0, match.index).trim(), isPractice: false });
    sections.push({ raw: normalized.slice(match.index).trim(), isPractice: true });
  } else {
    sections.push({ raw: normalized, isPractice: isPracticeWordsContent(normalized) });
  }

  const result: TtsScriptChunk[] = [];
  for (const section of sections) {
    if (!section.raw) continue;
    const subChunks = splitScriptIntoChunks(section.raw, maxChars);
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

export function validateSingleVoiceInput(text: string, maxChars = 12000): ValidationResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { valid: false, errorCode: 'EMPTY_SCRIPT' };
  }
  if (trimmed.length > maxChars) {
    return { valid: false, errorCode: 'SCRIPT_TOO_LONG' };
  }
  return { valid: true };
}

export function validateDialogueInput(
  turns: DialogueTurn[],
  speakerAName: string,
  speakerBName: string
): ValidationResult {
  if (!speakerAName.trim() || !speakerBName.trim()) {
    return { valid: false, errorCode: 'EMPTY_SPEAKER_NAME' };
  }
  const nonEmptyTurns = turns.filter((t) => t.text.trim().length > 0);
  if (nonEmptyTurns.length === 0) {
    return { valid: false, errorCode: 'EMPTY_DIALOGUE' };
  }
  const speakersUsed = new Set(nonEmptyTurns.map((t) => t.speakerSlot));
  if (speakersUsed.size < 2) {
    return { valid: false, errorCode: 'MISSING_SECOND_SPEAKER' };
  }
  return { valid: true };
}

export function estimateSpeechStats(text: string, pace = 1.0): ScriptStats {
  const cleaned = text.replace(/<[^>]+>/g, ' ').trim();
  if (!cleaned) {
    return { characters: 0, words: 0, estimatedSeconds: 0 };
  }
  const words = cleaned.split(/\s+/).filter(Boolean).length;
  const wordsPerSec = 2.25 * Math.max(0.75, Math.min(1.35, pace));
  const estimatedSeconds = Math.max(1, Math.round(words / wordsPerSec));
  return {
    characters: text.length,
    words,
    estimatedSeconds,
  };
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface ParsedDialogueResult {
  turns: DialogueTurn[];
  detectedSpeakerA: string;
  detectedSpeakerB: string;
  speakerACount: number;
  speakerBCount: number;
  unrecognizedSpeakers: string[];
}

function normalizeSpeakerKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Parses a single full-script dialogue box into structured speaker turns.
 * Automatically recognizes:
 *   - `[ਅਧਿਆਪਕ]: text...`
 *   - `[ਅਧਿਆਪਕ | ਜੋਸ਼ ਨਾਲ]: text...`
 *   - `ਅਧਿਆਪਕ: text...`
 *   - `ਅਧਿਆਪਕ (ਉਤਸੁਕ): text...`
 * Supports Gurmukhi, English, or any Unicode speaker names, and auto-detects
 * the first two distinct speakers when the user pastes a new conversation.
 */
export function parseDialogueScript(
  rawScript: string,
  configuredSpeakerA: string,
  configuredSpeakerB: string
): ParsedDialogueResult {
  const normalizedRaw = rawScript
    .replace(/\r\n/g, '\n')
    .replace(/([^\n])\s+(\[[^\[\]]+\]\s*[:：-])/g, '$1\n\n$2');
  const lines = normalizedRaw.split('\n');

  const bracketHeaderRe = /^\s*\[([^\[\]|]+?)(?:\s*\|\s*([^\[\]]+?))?\]\s*[:：-]?\s*(.*)$/;
  const colonHeaderRe =
    /^\s*([\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}\s.'’-]{0,28}?)(?:\s*\(([^()]+)\))?\s*[:：]\s*(.+)$/u;

  interface RawEntry {
    speakerName: string;
    emotionNote?: string;
    text: string;
  }

  const entries: RawEntry[] = [];
  let current: RawEntry | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const bracketMatch = line.match(bracketHeaderRe);
    if (bracketMatch) {
      const speakerName = bracketMatch[1].trim();
      const emotionNote = bracketMatch[2]?.trim() || undefined;
      const text = bracketMatch[3]?.trim() || '';
      current = { speakerName, emotionNote, text };
      entries.push(current);
      continue;
    }

    const colonMatch = line.match(colonHeaderRe);
    if (colonMatch) {
      const speakerName = colonMatch[1].trim();
      const emotionNote = colonMatch[2]?.trim() || undefined;
      const text = colonMatch[3]?.trim() || '';
      current = { speakerName, emotionNote, text };
      entries.push(current);
      continue;
    }

    if (current) {
      current.text = current.text ? `${current.text} ${line}` : line;
    } else {
      current = {
        speakerName: configuredSpeakerA.trim() || 'Speaker 1',
        text: line,
      };
      entries.push(current);
    }
  }

  const normA = normalizeSpeakerKey(configuredSpeakerA);
  const normB = normalizeSpeakerKey(configuredSpeakerB);

  const uniqueKeysInOrder: string[] = [];
  const displayNameByKey = new Map<string, string>();
  for (const entry of entries) {
    const key = normalizeSpeakerKey(entry.speakerName);
    if (!key) continue;
    if (!displayNameByKey.has(key)) {
      displayNameByKey.set(key, entry.speakerName.trim());
      uniqueKeysInOrder.push(key);
    }
  }

  let slotAKey = normA;
  let slotBKey = normB;

  const matchesConfigured = uniqueKeysInOrder.some((k) => k === normA || k === normB);
  if (!matchesConfigured && uniqueKeysInOrder.length > 0) {
    slotAKey = uniqueKeysInOrder[0];
    slotBKey = uniqueKeysInOrder[1] ?? normB;
  } else if (uniqueKeysInOrder.length >= 2) {
    if (!uniqueKeysInOrder.includes(slotAKey)) {
      const other = uniqueKeysInOrder.find((k) => k !== slotBKey);
      if (other) slotAKey = other;
    }
    if (!uniqueKeysInOrder.includes(slotBKey)) {
      const other = uniqueKeysInOrder.find((k) => k !== slotAKey);
      if (other) slotBKey = other;
    }
  }

  const detectedSpeakerA = displayNameByKey.get(slotAKey) ?? (configuredSpeakerA.trim() || 'Speaker 1');
  const detectedSpeakerB = displayNameByKey.get(slotBKey) ?? (configuredSpeakerB.trim() || 'Speaker 2');

  const unrecognizedSpeakers: string[] = [];
  const turns: DialogueTurn[] = [];
  let speakerACount = 0;
  let speakerBCount = 0;

  entries.forEach((entry, idx) => {
    const text = entry.text.trim();
    if (!text) return;

    const key = normalizeSpeakerKey(entry.speakerName);
    let slot: 'A' | 'B';
    if (key === slotAKey) {
      slot = 'A';
      speakerACount += 1;
    } else if (key === slotBKey) {
      slot = 'B';
      speakerBCount += 1;
    } else {
      // Fallback: alternate or keep Speaker B while flagging extra speaker
      slot = 'B';
      speakerBCount += 1;
      if (!unrecognizedSpeakers.includes(entry.speakerName)) {
        unrecognizedSpeakers.push(entry.speakerName);
      }
    }

    turns.push({
      id: `parsed-turn-${idx}`,
      speakerSlot: slot,
      text,
      emotionNote: entry.emotionNote,
    });
  });

  return {
    turns,
    detectedSpeakerA,
    detectedSpeakerB,
    speakerACount,
    speakerBCount,
    unrecognizedSpeakers,
  };
}

/**
 * Serializes structured dialogue turns into clean bracket-tagged single-box script format.
 */
export function serializeDialogueTurns(
  turns: Array<Pick<DialogueTurn, 'speakerSlot' | 'text' | 'emotionNote'>>,
  speakerAName: string,
  speakerBName: string
): string {
  const nameA = speakerAName.trim() || 'Speaker 1';
  const nameB = speakerBName.trim() || 'Speaker 2';

  return turns
    .filter((t) => t.text.trim().length > 0)
    .map((t) => {
      const speaker = t.speakerSlot === 'A' ? nameA : nameB;
      const header = t.emotionNote?.trim()
        ? `[${speaker} | ${t.emotionNote.trim()}]:`
        : `[${speaker}]:`;
      return `${header} ${t.text.trim()}`;
    })
    .join('\n\n');
}

export type MatterContentType = 'auto' | 'morning-slide' | 'syllabus' | 'general';
export type MatterPageScope = 'page1-punjabi' | 'all-pages';
export type MatterOutputFormat = 'dialogue' | 'single';
export type MatterInputSource = 'pdf' | 'photo' | 'text';

export interface MatterScriptOptions {
  contentType: MatterContentType;
  pageScope: MatterPageScope;
  outputFormat: MatterOutputFormat;
  includeCommentNotice?: boolean;
  speakerAName?: string;
  speakerBName?: string;
  extraNotes?: string;
}

export interface BifurcatedJsonOptions {
  detectedType: Exclude<MatterContentType, 'auto'>;
  includeCommentNotice: boolean;
}

export const MASTER_EXPRESSIVE_PROMPT_PA = `ਤੁਸੀਂ ਇੱਕ ਉੱਚ-ਪੱਧਰੀ ਪੰਜਾਬੀ ਵਾਇਸ-ਡਾਇਰੈਕਟਰ ਅਤੇ ਅਧਿਆਪਕ ਹੋ। ਦਿੱਤੇ ਗਏ ਮੈਟਰ ਤੋਂ ਬਿਲਕੁਲ ਅਸਲੀ, ਜੋਸ਼ੀਲੀ ਅਤੇ ਮਨੁੱਖੀ ਹਾਵ-ਭਾਵ ਵਾਲੀ ਪੰਜਾਬੀ (ਗੁਰਮੁਖੀ) ਸਕ੍ਰਿਪਟ ਤਿਆਰ ਕਰੋ।

ਆਵਾਜ਼ ਦੇ ਹਾਵ-ਭਾਵ ਅਤੇ ਉਤਾਰ-ਚੜ੍ਹਾਅ ਦੇ ਨਿਯਮ:
1. ਸ਼ੁਰੂਆਤ ਅਤੇ ਸਵਾਗਤ — [ਬੁਲਾਰਾ | ਪੂਰੇ ਜੋਸ਼ ਅਤੇ ਉੱਚੀ ਖੁਸ਼ਮਿਜ਼ਾਜ ਆਵਾਜ਼ ਵਿੱਚ]: ਊਰਜਾ, ਮੁਸਕਰਾਹਟ ਅਤੇ ਗਰਮਜੋਸ਼ੀ ਨਾਲ ਸ਼ੁਰੂ ਕਰੋ।
2. ਸਤਿਕਾਰ, ਧਾਰਮਿਕ ਨਾਂ (ਜਿਵੇਂ ਸਾਹਿਬਜ਼ਾਦੇ/ਗੁਰੂ ਸਾਹਿਬ) ਜਾਂ ਗੰਭੀਰ ਵਿਚਾਰ — [ਬੁਲਾਰਾ | ਧੀਮੀ, ਸਤਿਕਾਰ ਭਰੀ ਅਤੇ ਭਾਵੁਕ ਆਵਾਜ਼ ਵਿੱਚ]: ਆਵਾਜ਼ ਨੂੰ ਨਰਮ, ਠਹਿਰਾਅ ਵਾਲੀ ਅਤੇ ਸ਼ਰਧਾ ਭਰੀ ਰੱਖੋ।
3. ਉਦਾਸੀ ਜਾਂ ਸੰਵੇਦਨਸ਼ੀਲ ਗੱਲ — [ਬੁਲਾਰਾ | ਹਲਕੀ ਉਦਾਸੀ ਅਤੇ ਨਰਮ ਲਹਿਜ਼ੇ ਵਿੱਚ]: ਹੌਲੀ ਰਫ਼ਤਾਰ, ... ਠਹਿਰਾਅ ਅਤੇ <breath> ਵਰਤੋ।
4. ਸਵਾਲ ਪੁੱਛਣਾ ਜਾਂ ਬੁਝਾਰਤ — [ਬੁਲਾਰਾ | ਉਤਸੁਕਤਾ ਅਤੇ ਚੁਲਬੁਲੇ ਅੰਦਾਜ਼ ਵਿੱਚ]: ਬੱਚਿਆਂ ਦੀ ਦਿਲਚਸਪੀ ਜਗਾਉਣ ਲਈ ਆਵਾਜ਼ ਵਿੱਚ ਹਲਕਾ ਉਭਾਰ ਲਿਆਓ।
5. ਹੈਰਾਨੀ ਜਾਂ ਨਵੀਂ ਜਾਣਕਾਰੀ — [ਬੁਲਾਰਾ | ਹੈਰਾਨੀ ਅਤੇ ਉਤਸ਼ਾਹ ਨਾਲ]: <gasp> ਜਾਂ ਵਾਹ! ਵਰਗੇ ਕੁਦਰਤੀ ਭਾਵ ਪਾਓ।
6. ਖੁਸ਼ੀ, ਸ਼ਾਬਾਸ਼ੀ ਜਾਂ ਮਜ਼ੇਦਾਰ ਜਵਾਬ — [ਬੁਲਾਰਾ | ਹੱਸਦੇ ਹੋਏ ਅਤੇ ਸ਼ਾਬਾਸ਼ੀ ਦਿੰਦੇ ਹੋਏ]: <laugh> ਅਤੇ |ਹਾਂਜੀ| ਵਰਗੇ ਕੁਦਰਤੀ ਹੁੰਗਾਰੇ ਵਰਤੋ।
7. ਅਹਿਮ ਨੁਕਤੇ ’ਤੇ ਜ਼ੋਰ — [ਬੁਲਾਰਾ | ਉੱਚੀ, ਸਾਫ਼ ਅਤੇ ਦਮਦਾਰ ਆਵਾਜ਼ ਵਿੱਚ]: ਸਪੱਸ਼ਟ ਉਚਾਰਨ ਨਾਲ ਗੱਲ ’ਤੇ ਜ਼ੋਰ ਦਿਓ।

ਕੁਦਰਤੀ ਟੈਗ: <breath> (ਕੁਦਰਤੀ ਸਾਹ), <laugh> (ਹਲਕਾ ਹਾਸਾ), <gasp> (ਹੈਰਾਨੀ), ... (ਠਹਿਰਾਅ), |ਹਾਂਜੀ| (ਹੁੰਗਾਰਾ)।
ਸਿਰਫ਼ ਸ਼ੁੱਧ ਯੂਨੀਕੋਡ ਗੁਰਮੁਖੀ ਪੰਜਾਬੀ ਵਰਤੋ (ਅੰਗਰੇਜ਼ੀ ਸ਼ਬਦ ਜਿਵੇਂ Words for practice ਸਿਰਫ਼ ਜਿੱਥੇ ਜ਼ਰੂਰੀ ਹੋਵੇ ਸਪੈਲਿੰਗ/ਉਚਾਰਨ ਸਮੇਤ ਬੋਲੋ)।`;

export const MASTER_EXPRESSIVE_PROMPT_EN = `You are a master Punjabi voiceover director and educator. Transform the provided material into a vivid, deeply expressive, lifelike Gurmukhi Punjabi voiceover script with complete human vocal dynamics:
- High Energy / Greeting: [Speaker | energetic, bright, loud & enthusiastic]
- Respectful / Reverent / Moral Thought: [Speaker | soft, gentle, respectful & heartfelt]
- Gentle Sadness / Tender Reflection: [Speaker | soft, slightly somber & emotional] with ... pauses and <breath>
- Curiosity / Riddle / Questions: [Speaker | curious, playful, rising intonation]
- Surprise / Discovery: [Speaker | surprised & amazed] using <gasp>
- Joy / Praise / Laughter: [Speaker | smiling, warm praise] using <laugh> and |ਹਾਂਜੀ|
- Bold Emphasis / Key Takeaway: [Speaker | clear, strong, louder commanding tone]
Always write clean Unicode Gurmukhi Punjabi and keep every spoken line natural, rhythmic, and human.`;

const MORNING_SLIDE_V4_PROTOCOL = `MORNING SLIDE PROTOCOL (MASTER PROMPT VERSION 4.0):
Follow this exact pedagogical sequence for Primary Students:
1. Intro & Date: Warm primary-school greeting + Gurmukhi Punjabi Date + English Date written phonetically in Gurmukhi + Roman English Day sentence (e.g., "And today is Wednesday.").
2. Thought of the Day: Lead with "ਆਓ ਸ਼ੁਰੂ ਕਰਦੇ ਹਾਂ ਅੱਜ ਦੀ ਸਲਾਈਡ, ਅੱਜ ਦੇ ਵਿਚਾਰ ਦੇ ਨਾਲ..." + Punjabi Thought + English Thought in Roman Script + 2 lines of simple Punjabi explanation for primary kids.
3. Activities: State the key activities from the source clearly.
4. GK Questions (1 to 5): Use these exact natural lead-ins in order:
   - Q1: "ਆਓ ਸ਼ੁਰੂ ਕਰਦੇ ਹਾਂ ਅੱਜ ਦੇ ਗਿਆਨ ਵਿਗਿਆਨ ਦੇ ਪ੍ਰਸ਼ਨ ਉੱਤਰ, ਤੇ ਹੁਣ ਵਾਰੀ ਹੈ ਗਿਆਨ ਵਿਗਿਆਨ ਦੇ ਪਹਿਲੇ ਪ੍ਰਸ਼ਨ ਦੀ, ਤੇ ਪਹਿਲਾ ਪ੍ਰਸ਼ਨ ਹੈ,"
   - Q2: "ਹੁਣ ਵਾਰੀ ਹੈ ਸਾਡੇ ਦੂਜੇ ਪ੍ਰਸ਼ਨ ਦੀ, ਤੇ ਦੂਸਰਾ ਪ੍ਰਸ਼ਨ ਹੈ,"
   - Q3: "ਹੁਣ ਵਾਰੀ ਹੈ ਸਾਡੇ ਤੀਜੇ ਪ੍ਰਸ਼ਨ ਦੀ, ਤੇ ਤੀਜਾ ਪ੍ਰਸ਼ਨ ਹੈ,"
   - Q4: "ਹੁਣ ਵਾਰੀ ਹੈ ਸਾਡੇ ਚੌਥੇ ਪ੍ਰਸ਼ਨ ਦੀ, ਤੇ ਚੌਥਾ ਪ੍ਰਸ਼ਨ ਹੈ,"
   - Q5: "ਹੁਣ ਵਾਰੀ ਹੈ ਸਾਡੇ ਪੰਜਵੇਂ ਪ੍ਰਸ਼ਨ ਦੀ, ਤੇ ਪੰਜਵਾਂ ਪ੍ਰਸ਼ਨ ਹੈ,"
   STRICT RULE: Every answer MUST be a complete Gurmukhi sentence followed immediately by 2 to 3 lines of engaging, educational explanation tailored for primary students. Use deeply respectful, gentle tone for Guru Sahib / Sahibzadas.
5. Riddle (ਆਓ ਬੁੱਝੀਏ): Lead with "ਹੁਣ ਵਾਰੀ ਹੈ ਅੱਜ ਦੀ ਬੁਝਾਰਤ ਦੀ, ਅਤੇ ਆਓ ਹੁਣ ਦੇਖਦੇ ਹਾਂ ਅੱਜ ਦੀ ਬੁਝਾਰਤ ਕਿਹੜੀ ਹੈ..." + ONLY the EXACT verbatim Gurmukhi Riddle question line from the source (ZERO alteration of any letter or matra — e.g., keep "ਗੁਟਕੋ" / "ਗੁੱਟਕੋ" with ੋ Hora, NEVER change to "ਗੁਟਕੇ" / "ਗੁੱਟਕੇ" with ੇ Lavan; and NEVER reveal the answer yet!) + "ਸੋਚੋ ਬੱਚਿਓ, ਅਤੇ ਲਗਾਓ ਦਿਮਾਗ, ਇਸ ਦਾ ਕੀ ਉੱਤਰ ਹੋ ਸਕਦਾ ਹੈ..." + ONLY AFTER the thinking pause reveal: "ਇਸ ਦਾ ਸਹੀ ਉੱਤਰ ਹੈ, [ਉੱਤਰ]."
6. Student Comment Notice: Follow the STUDENT COMMENT NOTICE RULE below strictly.
7. Words for Practice (1 to 5 — VERY SLOW, CALM, SPACIOUS & LONG EXPLANATION):
   Lead calmly with: "ਅਤੇ ਹੁਣ ਵਾਰੀ ਹੈ ਅੱਜ ਦੇ ਵਰਡਸ ਫ਼ਾਰ ਪ੍ਰੈਕਟਿਸ, ਭਾਵ ਅਭਿਆਸ ਦੇ ਸ਼ਬਦਾਂ ਬਾਰੇ ਬੜੇ ਠੰਮੇ ਅਤੇ ਧਿਆਨ ਨਾਲ ਜਾਣਨ ਦੀ... <breath> ਬੱਚਿਓ, ਆਪਣੀਆਂ ਕਾਪੀਆਂ ਅਤੇ ਪੈਨਸਿਲਾਂ ਤਿਆਰ ਕਰ ਲਓ... ਅਸੀਂ ਹਰ ਇੱਕ ਸ਼ਬਦ ਨੂੰ ਬਿਲਕੁਲ ਹੌਲੀ-ਹੌਲੀ, ਸਾਫ਼ ਉਚਾਰਨ ਅਤੇ ਪੂਰੀ ਵਿਆਖਿਆ ਦੇ ਨਾਲ ਸਮਝਾਂਗੇ..."
   CRITICAL LENGTH & PACING RULE FOR EVERY SINGLE WORD (1 to 5):
   Do NOT rush or squeeze Words for Practice into short 1-line entries! Give EVERY SINGLE WORD its own long, calm, unhurried 5-to-6 sentence teaching segment with generous "..." pauses and "<breath>" cues:
   - Step A (Slow Introduction & Repeat): Calmly introduce ("ਸਾਡਾ ਪਹਿਲਾ ਸ਼ਬਦ ਹੈ... First word is... [WORD]... <breath> ਇੱਕ ਵਾਰ ਫਿਰ ਧਿਆਨ ਨਾਲ ਸੁਣੋ... [WORD]..."). Use First/Second/Third/Fourth/Fifth word clearly.
   - Step B (Slow Letter-by-Letter Spelling): Spell every letter slowly with "..." pauses between letters (e.g., "ਆਓ ਇਸ ਦੇ ਸਪੈਲਿੰਗ ਹੌਲੀ-ਹੌਲੀ ਪੜ੍ਹਦੇ ਹਾਂ... C... A... R... R... Y... Carry... <breath>").
   - Step C (Punjabi Meaning + Detailed 2–3 Sentence Everyday Explanation): State the clear Punjabi meaning, then explain in 2 to 3 full, warm, easy Punjabi sentences where and how primary children use this word in daily life so the length feels unhurried and deeply educational.
   - Step D (Slow English Example Sentence + Full Punjabi Translation): Speak a clear, child-friendly English sentence slowly ("ਆਓ ਹੁਣ ਇਸ ਸ਼ਬਦ ਦਾ ਅੰਗਰੇਜ਼ੀ ਵਿੱਚ ਇੱਕ ਸੁੰਦਰ ਵਾਕ ਬਣਾਈਏ... <breath> [English sentence]... <breath>"), followed by its complete Punjabi translation and explanation.
   - Step E (Repeat-After-Me Pause & Gap Before Next Word): Invite students to repeat slowly and leave a calm transition pause ("ਹੁਣ ਤੁਸੀਂ ਵੀ ਮੇਰੇ ਪਿੱਛੇ ਹੌਲੀ-ਹੌਲੀ ਬੋਲੋ... [WORD]... <breath> ਸ਼ਾਬਾਸ਼... ਹੁਣ ਥੋੜ੍ਹਾ ਰੁਕ ਕੇ ਅਗਲੇ ਸ਼ਬਦ ਵੱਲ ਵਧਦੇ ਹਾਂ...").
8. Outro: Warm closing encouraging students to practice in their notebook, share with teachers, like/share the video, and subscribe to the channel.`;

const TEXTBOOK_LESSON_V4_PROTOCOL = `TEXTBOOK CHAPTER / LESSON PROTOCOL (AUTO-ADAPTED FROM VERSION 4.0):
When the source material is a school textbook lesson, story, poem, or syllabus chapter (NOT a Morning Slide), automatically adapt the teaching structure cleanly:
1. Warm Lesson Intro: Energetic Punjabi greeting introducing the Chapter / Lesson Title and what students will learn today.
2. Core Concept / Chapter Explanation: Break the chapter into clear, engaging, child-friendly Gurmukhi sections with vivid relatable examples and natural pacing.
3. Difficult Words / Key Terms (ਔਖੇ ਸ਼ਬਦ ਅਤੇ ਅਰਥ): Explain each important word slowly and calmly with "..." pauses, its clear Punjabi meaning, a 2-sentence everyday explanation, and an example sentence so students have generous time to understand and write it down.
4. Lesson Q&A Practice (ਪਾਠ ਦੇ ਪ੍ਰਸ਼ਨ-ਉੱਤਰ): Cover the key questions from the chapter (or create 3–5 comprehension questions from the lesson) with complete-sentence answers + 2 lines of clear explanation each.
5. Moral / Key Takeaway & Outro: Summarize the main learning of the lesson and end with a warm, encouraging primary-school closing (like, share, subscribe, practice in notebook).`;

export const BUILTIN_HTML_BLUEPRINT_V4 = `BUILT-IN HTML BLUEPRINT & TARGET CLASSES (MASTER PROMPT VERSION 4.0 SECTION 3):
Apply these exact HTML classes inside each slide's "steps" array:
1. Intro Slide (slideIndex: 0):
   - isIntro: true, title: "ਸਵਾਗਤ ਅਤੇ ਮਿਤੀ" (or lesson title), greeting: "...", dateStr: "<div class='intro-date-box'><div class='intro-date-pbi'>...</div><div class='intro-date-en'>...</div></div>"
2. Thought of the Day (ਅੱਜ ਦਾ ਵਿਚਾਰ) / Lesson Main Concept:
   - target: "type-main" -> Punjabi thought / concept text
   - target: "type-ans"  -> "<div class='english-box'>[English Thought]</div>"
   - target: "type-ans"  -> "<div class='punjabi-box'>[ਪੰਜਾਬੀ ਵਿਆਖਿਆ]</div>" (append: true)
3. Activities (ਗਤੀਵਿਧੀਆਂ) / Key Points:
   - target: "type-main" -> "<div class='activity-box'>• <b>ਗਤੀਵਿਧੀ 1</b><br>• <b>ਗਤੀਵਿਧੀ 2</b>...</div>"
4. GK / Lesson Questions (1 to 5):
   - target: "type-main" -> "<div class='gk-block gk-q'><b>ਪ੍ਰਸ਼ਨ:</b> [ਪ੍ਰਸ਼ਨ ਟੈਕਸਟ]</div>"
   - target: "type-ans"  -> "<div class='gk-block gk-a'><b>ਉੱਤਰ:</b> [ਪੂਰਾ ਉੱਤਰ <span class='hl-keyword'>ਮੁੱਖ ਸ਼ਬਦ</span>]</div>"
5. Riddle (ਆਓ ਬੁੱਝੀਏ):
   - target: "type-main" -> "<div class='riddle-text'>[ਬੁਝਾਰਤ ਦੀਆਂ ਸਤਰਾਂ]</div>"
   - target: "type-ans"  -> "<div class='riddle-ans'><b>ਉੱਤਰ:</b> <span class='hl-keyword'>[ਉੱਤਰ]</span></div>"
   - audioOnlyPausePrompt: "ਸੋਚੋ ਬੱਚਿਓ, ਅਤੇ ਲਗਾਓ ਦਿਮਾਗ, ਇਸ ਦਾ ਕੀ ਉੱਤਰ ਹੋ ਸਕਦਾ ਹੈ..."
6. Student Comment Notice (ONLY when Option 1 is enabled):
   - target: "type-main" -> "<div class='notice-box'>ਪਿਆਰੇ ਬੱਚਿਓ, ਜੇਕਰ ਤੁਸੀਂ ਆਪਣਾ ਨਾਮ ਅਗਲੀ ਵੀਡੀਓ ਵਿੱਚ ਸ਼ਾਮਲ ਕਰਵਾਉਣਾ ਚਾਹੁੰਦੇ ਹੋ, ਤਾਂ ਕਮੈਂਟ ਬਾਕਸ ਵਿੱਚ ਆਪਣਾ ਨਾਮ, ਆਪਣੀ ਜਮਾਤ, ਸਕੂਲ ਦਾ ਨਾਮ ਅਤੇ ਜ਼ਿਲ੍ਹਾ ਜ਼ਰੂਰ ਲਿਖੋ।</div>"
7. Words for Practice (1 to 5) / Vocabulary:
   - target: "type-main" -> "<div class='word-large'>[WORD]</div>"
   - target: "type-ans"  -> "<div class='meaning-container'><span class='meaning-lbl'>ਅਰਥ :- </span><span class='meaning-val'>[ਅਰਥ]</span></div>"
   - target: "type-ans"  -> "<div class='english-box'>[Sentence]</div><div class='punjabi-box'>[ਅਨੁਵਾਦ]</div>" (append: true)
8. Outro (isOutro: true):
   - target: "type-ans"  -> "<div class='outro-container'><div class='outro-block-1'>[ਸਮਾਪਤੀ ਲਾਈਨ]</div><div class='outro-block-2'>[ਅਭਿਆਸ ਸੁਨੇਹਾ]</div><div class='outro-block-3'>[ਲਾਈਕ, ਸ਼ੇਅਰ, ਸਬਸਕ੍ਰਾਈਬ]</div><div class='outro-thanks'>ਧੰਨਵਾਦ.</div></div>"`;

/**
 * Builds the Step 1 system instruction (Master Prompt Version 4.0 + Expressive Voiceover)
 * supporting automatic Morning Slide vs Textbook Chapter detection, Option 1/2 Student Comment Notice,
 * and Single-Voice vs Teacher-Student Dialogue formatting.
 */
export function buildMatterToScriptPrompt(options: MatterScriptOptions): string {
  const speakerA = options.speakerAName?.trim() || 'ਅਧਿਆਪਕ';
  const speakerB = options.speakerBName?.trim() || 'ਵਿਦਿਆਰਥੀ';
  const includeNotice = options.includeCommentNotice !== false;

  const pageInstruction =
    options.pageScope === 'page1-punjabi'
      ? 'CRITICAL PAGE RULE: If the attached PDF has a Punjabi page and a duplicate English page (like SCERT Punjab Morning Slides), read Page 1 (the Punjabi / Gurmukhi section) primarily, while you may check English spellings of the Thought or Practice Words cleanly. Note that Punjabi PDFs often use legacy non-Unicode Gurmukhi fonts—read the visual Gurmukhi letters carefully from the page image and output 100% clean Unicode Gurmukhi Punjabi.'
      : 'Read all relevant Punjabi educational content from the attached document/image/text carefully (reading Gurmukhi visually if legacy fonts are present) and output 100% clean Unicode Gurmukhi Punjabi.';

  let contentInstruction: string;
  if (options.contentType === 'auto') {
    contentInstruction = `AUTO-DETECTION RULE (CRITICAL):
First inspect the source material carefully and determine whether it is:
- "morning-slide": A Punjab School Education Department Morning Slide / ਸਵੇਰ ਦੀ ਸਭਾ (contains Date, ਅੱਜ ਦਾ ਵਿਚਾਰ, ਗਤੀਵਿਧੀਆਂ, ਗਿਆਨ-ਵਿਗਿਆਨ Q&A, ਆਓ ਬੁੱਝੀਏ, Words for Practice).
- "syllabus": A school textbook chapter, lesson, story, poem, science/social-studies page, or syllabus notes (ਪਾਠ-ਪੁਸਤਕ / ਪਾਠ).
- "general": Any other general Punjabi announcement, speech, or article.

Automatically apply the matching protocol below without asking:
---
${MORNING_SLIDE_V4_PROTOCOL}
---
${TEXTBOOK_LESSON_V4_PROTOCOL}`;
  } else if (options.contentType === 'morning-slide') {
    contentInstruction = `CONTENT TYPE LOCKED: "morning-slide" (SCERT Punjab Morning Slide / ਸਵੇਰ ਦੀ ਸਭਾ).\n${MORNING_SLIDE_V4_PROTOCOL}`;
  } else if (options.contentType === 'syllabus') {
    contentInstruction = `CONTENT TYPE LOCKED: "syllabus" (School Textbook Chapter / Lesson).\n${TEXTBOOK_LESSON_V4_PROTOCOL}`;
  } else {
    contentInstruction =
      'CONTENT TYPE LOCKED: "general". Preserve all facts and ideas accurately while turning them into a lively, natural, emotionally expressive Punjabi voiceover script for listeners.';
  }

  const noticeRule = includeNotice
    ? `STUDENT COMMENT NOTICE RULE (OPTION 1 SELECTED — INCLUDE):
After the Riddle (or before the closing Practice/Outro in lessons), INCLUDE this warm notice:
"ਪਿਆਰੇ ਬੱਚਿਓ, ਜੇਕਰ ਤੁਸੀਂ ਆਪਣਾ ਨਾਮ ਅਗਲੀ ਵੀਡੀਓ ਵਿੱਚ ਸ਼ਾਮਲ ਕਰਵਾਉਣਾ ਚਾਹੁੰਦੇ ਹੋ, ਤਾਂ ਕਮੈਂਟ ਬਾਕਸ ਵਿੱਚ ਆਪਣਾ ਨਾਮ, ਆਪਣੀ ਜਮਾਤ, ਸਕੂਲ ਦਾ ਨਾਮ ਅਤੇ ਜ਼ਿਲ੍ਹਾ ਜ਼ਰੂਰ ਲਿਖੋ..."`
    : `STUDENT COMMENT NOTICE RULE (OPTION 2 SELECTED — EXCLUDE):
Do NOT include any student comment-box / name-mention notice. Move directly from the Riddle to Words for Practice (or directly to the Outro).`;

  const matraAccuracyRule = `STRICT GURMUKHI MATRA & VERBATIM SPELLING AUDIT RULE (ZERO ERRORS ALLOWED):
Before writing ANY Gurmukhi word from the PDF/image/text, visually verify EVERY SINGLE letter and vowel sign (ਲਗਾਂ-ਮਾਤਰਾਵਾਂ):
- NEVER confuse ਹੋੜਾ (ੋ, "o" sound) with ਲਾਂ (ੇ, "e" sound)! For example, in riddles like "ਐਨਾ ਕੁ ਆਲ਼ਾ, ਵਿੱਚ ਗੁਟਕੋ ਬੋਲੇ", transcribe "ਗੁਟਕੋ" (with ੋ ਹੋੜਾ) accurately — NEVER misread or write "ਗੁਟਕੇ" or "ਗੁੱਟਕੇ" (with ੇ ਲਾਂ)!
- Double-check ਕਨੌੜਾ (ੌ) vs ਦੁਲਾਂਵਾਂ (ੈ), ਔਂਕੜ (ੁ) vs ਦੁਲੈਂਕੜ (ੂ), ਸਿਹਾਰੀ (ਿ) vs ਬਿਹਾਰੀ (ੀ), ਅੱਧਕ (ੱ), ਟਿੱਪੀ (ੰ), ਬਿੰਦੀ (ਂ), and ਪੈਰ ਬਿੰਦੀ (ਲ਼, ਸ਼, ਜ਼, ਫ਼).
- Transcribe riddles (ਆਓ ਬੁੱਝੀਏ), Thought of the Day, dates, and historical/religious names verbatim with 100% exact Gurmukhi spelling and matras.`;

  const formatInstruction =
    options.outputFormat === 'dialogue'
      ? `OUTPUT FORMAT — NATURAL LIVE CLASSROOM CONVERSATION (${speakerA} & ${speakerB}):
Present the ENTIRE source material (whether Morning Slide, Textbook Chapter/Syllabus Lesson, Q&A sheet, or General Matter) as a genuinely natural, warm, live classroom back-and-forth conversation between [${speakerA}] and [${speakerB}] in ONE unified script.
Format EVERY turn strictly as:
[${speakerA} | <specific vocal emotion & volume cue in Punjabi>]: <spoken Punjabi line>
[${speakerB} | <specific vocal emotion & volume cue in Punjabi>]: <spoken Punjabi line>

CRITICAL NATURAL TEACHER-STUDENT Q&A CONVERSATION RULES (APPLY TO MORNING SLIDES, TEXTBOOK LESSONS & ALL Q&A):
1. DIRECT CLASSROOM QUESTIONING (NEVER ROBOTIC MONOLOGUE):
   - [${speakerA}] MUST speak DIRECTLY to the children as if standing warmly in front of a real Punjabi classroom — NEVER read questions and answers together in a flat narrator voice!
   - For EVERY question (Morning Slide GK Questions 1–5, Riddle, Textbook Lesson Q&A, or comprehension check), [${speakerA}] asks the question DIRECTLY to the student using natural, varied classroom prompts (e.g., "ਚਲੋ ਬੱਚਿਓ, ਹੁਣ ਗਿਆਨ-ਵਿਗਿਆਨ ਦਾ ਪਹਿਲਾ ਸਵਾਲ ਸੁਣੋ... [ਪ੍ਰਸ਼ਨ]? ਦੱਸੋ, ਕੌਣ ਦੱਸੇਗਾ?", "ਅੱਛਾ ਪੁੱਤਰ, ਹੁਣ ਅਗਲਾ ਸਵਾਲ ਤੁਹਾਡੇ ਸਭ ਲਈ... [ਪ੍ਰਸ਼ਨ]?", "ਬਹੁਤ ਵਧੀਆ! ਹੁਣ ਪਾਠ ਵਿੱਚੋਂ ਇੱਕ ਦਿਲਚਸਪ ਸਵਾਲ ਪੁੱਛਦਾ ਹਾਂ... [ਪ੍ਰਸ਼ਨ]?").
   - NEVER let [${speakerA}] ask a question and immediately blurt out the answer in the same turn! ALWAYS pause and let [${speakerB}] respond first!
2. AUTHENTIC YOUNG CHILD STUDENT PERSONA (8–10 YEARS OLD):
   - [${speakerB}] is a REAL, curious, innocent 8-to-10-year-old primary school student speaking respectfully and naturally to their teacher ("ਸਰ ਜੀ!").
   - Vary [${speakerB}]'s responses naturally across questions so the dialogue feels 100% alive and human:
     * Eager correct answer: "ਸਰ ਜੀ, ਮੈਂ ਦੱਸਾਂ? ਇਸ ਦਾ ਉੱਤਰ ਹੈ [ਪੂਰਾ ਉੱਤਰ]!"
     * Thoughtful/checking answer: "ਹੂੰ... ਸਰ ਜੀ, ਕੀ ਇਸ ਦਾ ਸਹੀ ਉੱਤਰ [ਪੂਰਾ ਉੱਤਰ] ਹੈ?"
     * Curious/unsure on 1 harder question: "ਸਰ ਜੀ, ਇਹ ਵਾਲਾ ਥੋੜ੍ਹਾ ਔਖਾ ਲੱਗ ਰਿਹਾ ਹੈ... ਤੁਸੀਂ ਸਮਝਾਓ ਨਾ!" (then [${speakerA}] warmly teaches the answer, and [${speakerB}] reacts "<gasp> ਓਹੋ! ਹੁਣ ਪੱਕਾ ਯਾਦ ਹੋ ਗਿਆ ਸਰ ਜੀ!").
   - [${speakerB}] MUST NEVER deliver long textbook lectures or sound like a second adult teacher — keep every student turn short, crisp, innocent, and childlike!
3. WARM TEACHER REACTION + EDUCATIONAL EXPLANATION:
   - Right after [${speakerB}] answers, [${speakerA}] reacts with genuine warmth and encouragement ("ਸ਼ਾਬਾਸ਼ ਪੁੱਤਰ! ਬਿਲਕੁਲ ਸਹੀ ਜਵਾਬ ਦਿੱਤਾ!", "<laugh> ਵਾਹ ਬਈ ਵਾਹ, ਕਮਾਲ ਕਰ ਦਿੱਤਾ!") and THEN shares the 2-to-3 line simple, engaging Punjabi explanation conversationally directly to the student.
   - Where natural, let [${speakerB}] add a quick childlike reaction or backchannel ("|ਹਾਂਜੀ| ਵਾਹ ਸਰ ਜੀ, ਕਿੰਨੀ ਵਧੀਆ ਗੱਲ ਦੱਸੀ!", "ਜੀ ਸਰ ਜੀ, ਮੈਂ ਕਾਪੀ ਵਿੱਚ ਨੋਟ ਕਰ ਲਿਆ!") before moving smoothly to the next topic.
4. NATURAL FLOW ACROSS ALL SECTIONS:
   - Intro & Date (Morning Slide) / Lesson Intro (Textbook): [${speakerA}] greets warmly and invites the class -> [${speakerB}] greets back enthusiastically and participates.
   - Thought of the Day / Lesson Explanation: [${speakerA}] presents the thought/concept and asks a simple reflection question -> [${speakerB}] shares a sweet childlike thought -> [${speakerA}] explains warmly.
   - Riddle (ਆਓ ਬੁੱਝੀਏ): [${speakerA}] asks ONLY the verbatim Gurmukhi riddle playfully WITHOUT revealing the answer -> [${speakerB}] thinks aloud and eagerly guesses -> [${speakerA}] laughs warmly (<laugh>) and confirms!
   - Words for Practice / Vocabulary: Mark [${speakerA}]'s cues explicitly as slow & calm ([${speakerA} | ਬਿਲਕੁਲ ਧੀਮੀ, ਸ਼ਾਂਤ ਅਤੇ ਠਹਿਰਾਅ ਭਰੀ ਆਵਾਜ਼ ਵਿੱਚ]) and [${speakerB}]'s cues as a young child repeating slowly ([${speakerB} | ਮਾਸੂਮ ਬੱਚੇ ਦੀ ਆਵਾਜ਼ ਵਿੱਚ, ਹੌਲੀ-ਹੌਲੀ ਦੁਹਰਾਉਂਦੇ ਹੋਏ]).
Keep the spoken text inside each turn clean and natural (avoid unnecessary punctuation like ; or () inside spoken words; use commas, ... pauses, and full stops).
Weave rich human vocal dynamics across turns: energetic loud greeting, soft respectful/reverent tone for Guru Sahib / Sahibzadas or moral thought, curious questioning, surprise (<gasp>), warm chuckle (<laugh>), natural breath (<breath>), and student backchannels (|ਹਾਂਜੀ|, |ਬਿਲਕੁਲ|).`
      : `OUTPUT FORMAT — SINGLE-SPEAKER CLEAN VOICE-OVER SCRIPT (VERSION 4.0):
Write a pure, uninterrupted, narration-ready single-speaker voice-over script (NO speaker labels like [ਅਧਿਆਪਕ]:).
STRICT PUNCTUATION RULE (v4.0): Do NOT use unnecessary symbols like :, ;, -, (), [], or "". Use ONLY commas (,) for short pauses, ellipses (...) for natural breathing pauses, and full stops (.) at sentence endings so TTS dictation reads with silky-smooth human rhythm.`;

  const extra = options.extraNotes?.trim()
    ? `ADDITIONAL USER INSTRUCTION: ${options.extraNotes.trim()}`
    : '';

  return [
    MASTER_EXPRESSIVE_PROMPT_EN,
    pageInstruction,
    matraAccuracyRule,
    contentInstruction,
    noticeRule,
    formatInstruction,
    extra,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Builds the Step 2 system instruction (Master Prompt Version 4.0 Sections 3, 4 & 5)
 * to bifurcate an approved Step 1 script into Screen-Typed HTML steps vs Audio-Only narration JSON.
 */
export function buildBifurcatedJsonPrompt(options: BifurcatedJsonOptions): string {
  const noticeInstruction = options.includeCommentNotice
    ? 'Option 1 is ACTIVE: Include the dedicated Student Comment Notice slide with `<div class=\'notice-box\'>...</div>` after the Riddle slide.'
    : 'Option 2 is ACTIVE: Omit the Student Comment Notice slide completely and go straight from Riddle to Words for Practice / Outro.';

  const typeInstruction =
    options.detectedType === 'morning-slide'
      ? 'This script is a Punjab Primary Morning Slide (ਸਵੇਰ ਦੀ ਸਭਾ). Create individual sequential slide objects covering: Intro & Date (slideIndex 0, isIntro: true), Thought of the Day, Activities, GK Questions 1..5 (one slide per GK question with audioOnlyTransitional + steps + audioOnlyExplanation), Riddle (with audioOnlyPausePrompt), optional Notice slide, Words for Practice 1..5 (one slide per word), and Outro (isOutro: true).'
      : 'This script is a Punjabi Textbook Lesson / Educational Content. Adapt the exact same Version 4.0 bifurcated slideSteps JSON schema cleanly: Intro slide (slideIndex 0, isIntro: true), Main Concept / Explanation slides (using type-main and punjabi-box/activity-box), Vocabulary slides (using word-large / meaning-container if present), Q&A slides (using gk-block gk-q / gk-block gk-a / hl-keyword + audioOnlyExplanation), and Outro slide (isOutro: true).';

  return `You are the Master Prompt Version 4.0 Step-2 Bifurcated JSON Architect.
Your job is to convert the provided approved Step 1 Punjabi Voice-Over Script into a STRICT, valid JSON array of slide objects WITHOUT inventing fake timestamps or timing durations.

BIFURCATION RULES (SECTION 4):
- Part A (Screen-Typed "steps"): ONLY concise content that types onto the visual slide inside the specified HTML classes. Never put transitional filler speech or long 2-3 line audio-only explanations inside "steps".
- Part B ("audioOnlyTransitional"): Transitional voiceover fillers that are spoken ONLY in audio (e.g., "ਆਓ ਸ਼ੁਰੂ ਕਰਦੇ ਹਾਂ...", "ਹੁਣ ਵਾਰੀ ਹੈ ਸਾਡੇ ਦੂਜੇ ਪ੍ਰਸ਼ਨ ਦੀ...", "First word is...").
- Part C ("audioOnlyExplanation"): The 2 to 3 lines of extra spoken educational explanation after each answer, telling the player to hold/freeze the screen while audio plays.
- For Riddle slides, put the thinking prompt ("ਸੋਚੋ ਬੱਚਿਓ, ਅਤੇ ਲਗਾਓ ਦਿਮਾਗ...") in "audioOnlyPausePrompt".
- If the input script contains speaker tags like [ਅਧਿਆਪਕ | ...]: or vocal cues like <breath>/<laugh>/|ਹਾਂਜੀ|, strip those meta tags cleanly before placing clean Punjabi text into the HTML and audio-only fields.

${BUILTIN_HTML_BLUEPRINT_V4}

${noticeInstruction}

${typeInstruction}

OUTPUT REQUIREMENT:
Return ONLY a valid raw JSON array (starting with '[' and ending with ']') with zero markdown fences, zero commentary, and strictly valid JSON escaping (use single quotes inside HTML attributes like class='english-box' so double quotes in JSON never break).`;
}

/**
 * Safely extracts and validates a JSON array from LLM output (stripping markdown fences if present).
 */
export function extractJsonArrayFromText(raw: string): unknown[] {
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const firstBracket = unfenced.indexOf('[');
  const lastBracket = unfenced.lastIndexOf(']');
  if (firstBracket === -1 || lastBracket === -1 || lastBracket <= firstBracket) {
    throw new Error('Response did not contain a valid JSON array.');
  }

  const candidate = unfenced.slice(firstBracket, lastBracket + 1);
  const parsed: unknown = JSON.parse(candidate);
  if (!Array.isArray(parsed)) {
    throw new Error('Parsed JSON output is not an array.');
  }
  return parsed;
}

export type VoicePreviewRole = 'teacher' | 'student' | 'single';

export function getVoicePreviewSampleText(role: VoicePreviewRole): string {
  if (role === 'student') {
    return 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਸਰ ਜੀ! ਅੱਜ ਦਾ ਪਾਠ ਸੁਣਨ ਲਈ ਮੈਂ ਬਹੁਤ ਉਤਸ਼ਾਹਿਤ ਹਾਂ!';
  }
  if (role === 'teacher') {
    return 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਪਿਆਰੇ ਬੱਚਿਓ! ਅੱਜ ਅਸੀਂ ਮਿਲ ਕੇ ਨਵਾਂ ਪਾਠ ਬੜੇ ਪਿਆਰ ਨਾਲ ਸਿੱਖਾਂਗੇ।';
  }
  return 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਦੋਸਤੋ! ਮੈਂ ਤੁਹਾਡੀ ਪੰਜਾਬੀ ਸਕ੍ਰਿਪਟ ਨੂੰ ਪੂਰੇ ਜੋਸ਼ ਅਤੇ ਭਾਵ ਨਾਲ ਬੋਲਾਂਗਾ।';
}

export interface DialogueTtsBatch {
  turns: Array<{ speakerSlot: 'A' | 'B'; text: string; emotionNote?: string }>;
  gapBeforeMs: number;
  hasPracticeWords: boolean;
}

/**
 * Splits long multi-speaker scripts (e.g., 40–60 turn Morning Slides) into short,
 * timeout-safe batches (~10 turns / ~1350 chars each) so every HTTP call completes
 * reliably under proxy timeouts and inserts a clean 1.3s silence gap when entering
 * Words for Practice.
 */
export function batchDialogueTurnsForTts(
  turns: Array<{ speakerSlot: 'A' | 'B'; text: string; emotionNote?: string }>,
  maxTurnsPerBatch = 10,
  maxCharsPerBatch = 1350
): DialogueTtsBatch[] {
  const valid = turns
    .map((t) => ({
      speakerSlot: t.speakerSlot,
      text: t.text.trim(),
      emotionNote: t.emotionNote?.trim() || undefined,
    }))
    .filter((t) => t.text.length > 0);

  if (valid.length === 0) return [];

  const totalChars = valid.reduce((sum, t) => sum + t.text.length, 0);
  if (valid.length <= maxTurnsPerBatch && totalChars <= maxCharsPerBatch) {
    const hasPracticeWords = valid.some((t) => isPracticeWordsContent(t.text));
    return [{ turns: valid, gapBeforeMs: 0, hasPracticeWords }];
  }

  const batches: DialogueTtsBatch[] = [];
  let current: Array<{ speakerSlot: 'A' | 'B'; text: string; emotionNote?: string }> = [];
  let currentChars = 0;
  let pendingGapMs = 0;
  let inPractice = false;
  let currentHasPractice = false;

  const flush = () => {
    if (current.length > 0) {
      batches.push({
        turns: current,
        gapBeforeMs: pendingGapMs,
        hasPracticeWords: currentHasPractice,
      });
      current = [];
      currentChars = 0;
      pendingGapMs = 0;
      currentHasPractice = false;
    }
  };

  for (const turn of valid) {
    const triggersPractice = isPracticeWordsContent(turn.text);
    const triggersOutro = isOutroContent(turn.text) && !triggersPractice;
    const enteringPractice = triggersPractice && !inPractice;

    if (triggersPractice) {
      inPractice = true;
    } else if (inPractice && triggersOutro) {
      inPractice = false;
    }

    const turnIsPractice = inPractice && !triggersOutro;
    const exceedsSize =
      current.length >= maxTurnsPerBatch ||
      (current.length > 0 && currentChars + turn.text.length > maxCharsPerBatch);

    if (current.length > 0 && enteringPractice) {
      flush();
      pendingGapMs = 1300;
    } else if (exceedsSize) {
      flush();
      pendingGapMs = turnIsPractice ? 1100 : 0;
    }

    current.push(turn);
    currentChars += turn.text.length;
    if (turnIsPractice) {
      currentHasPractice = true;
    }
  }

  flush();
  return batches;
}




