import test from 'node:test';
import assert from 'node:assert/strict';
import { DIALOGUE_SAMPLES } from '../data/presets';
import {
  batchDialogueTurnsForTts,
  buildBifurcatedJsonPrompt,
  buildExpressiveStylePrompt,
  buildMatterToScriptPrompt,
  concatenateWavBuffers,
  concatenateWavBuffersWithGaps,
  estimateSpeechStats,
  extractJsonArrayFromText,
  formatTimecode,
  getVoicePreviewSampleText,
  isPracticeWordsContent,
  isStudentSpeakerName,
  isTeacherSpeakerName,
  MASTER_EXPRESSIVE_PROMPT_PA,
  parseDialogueScript,
  serializeDialogueTurns,
  splitScriptForTts,
  splitScriptIntoChunks,
  validateDialogueInput,
  validateSingleVoiceInput,
} from './ttsHelpers';

function makeTestWav(pcmByteLength: number, fillByte: number): Uint8Array {
  const buf = new Uint8Array(44 + pcmByteLength);
  const view = new DataView(buf.buffer);
  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) buf[offset + i] = str.charCodeAt(i);
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + pcmByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 24000, true);
  view.setUint32(28, 48000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, pcmByteLength, true);
  buf.fill(fillByte, 44);
  return buf;
}

test('buildExpressiveStylePrompt includes emotion, dialect, energy, pace, and custom cue', () => {
  const prompt = buildExpressiveStylePrompt({
    voiceId: 'Puck',
    emotionId: 'energetic',
    dialectId: 'malwai',
    energy: 92,
    pace: 1.2,
    customDirection: 'Sound like a live Bhangra festival host',
  });
  assert.match(prompt, /High-energy/i);
  assert.match(prompt, /Malwai/i);
  assert.match(prompt, /maximum vibrant energy/i);
  assert.match(prompt, /brisk, punchy/i);
  assert.match(prompt, /Bhangra festival host/i);
});

test('splitScriptIntoChunks respects Gurmukhi danda boundaries and maxChars', () => {
  const s1 = 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਦੋਸਤੋ।';
  const s2 = 'ਅੱਜ ਦਾ ਦਿਨ ਬਹੁਤ ਵਧੀਆ ਹੈ।';
  const s3 = 'ਚਲੋ ਪੂਰੇ ਜੋਸ਼ ਨਾਲ ਸ਼ੁਰੂ ਕਰਦੇ ਹਾਂ!';
  const combined = `${s1} ${s2} ${s3}`;

  const chunksSplit = splitScriptIntoChunks(combined, 40);
  assert.equal(chunksSplit.length, 3);
  assert.equal(chunksSplit[0], s1);
  assert.equal(chunksSplit[1], s2);
  assert.equal(chunksSplit[2], s3);

  const chunksPacked = splitScriptIntoChunks(combined, 45);
  assert.equal(chunksPacked.length, 2);
  assert.equal(chunksPacked[0], `${s1} ${s2}`);
  assert.equal(chunksPacked[1], s3);
});

test('concatenateWavBuffers merges two RIFF WAV files with valid header sizes and PCM bytes', () => {
  const w1 = makeTestWav(100, 0x11);
  const w2 = makeTestWav(160, 0x22);
  const merged = concatenateWavBuffers([w1, w2]);

  assert.equal(merged.length, 44 + 260);
  const view = new DataView(merged.buffer);
  assert.equal(String.fromCharCode(merged[0], merged[1], merged[2], merged[3]), 'RIFF');
  assert.equal(view.getUint32(4, true), 36 + 260);
  assert.equal(view.getUint32(24, true), 24000);
  assert.equal(view.getUint32(40, true), 260);
  assert.equal(merged[44], 0x11);
  assert.equal(merged[44 + 99], 0x11);
  assert.equal(merged[44 + 100], 0x22);
  assert.equal(merged[44 + 259], 0x22);
});

test('validateSingleVoiceInput rejects empty and oversized scripts', () => {
  assert.deepEqual(validateSingleVoiceInput('   '), { valid: false, errorCode: 'EMPTY_SCRIPT' });
  assert.deepEqual(validateSingleVoiceInput('a'.repeat(4001), 4000), {
    valid: false,
    errorCode: 'SCRIPT_TOO_LONG',
  });
  assert.deepEqual(validateSingleVoiceInput('ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ'), { valid: true });
});

test('validateDialogueInput requires both speakers and non-empty names', () => {
  assert.deepEqual(
    validateDialogueInput([{ id: '1', speakerSlot: 'A', text: 'ਹੈਲੋ' }], 'ਹਰਮਨ', 'ਸਿਮਰਨ'),
    { valid: false, errorCode: 'MISSING_SECOND_SPEAKER' }
  );
  assert.deepEqual(
    validateDialogueInput(
      [
        { id: '1', speakerSlot: 'A', text: 'ਹੈਲੋ' },
        { id: '2', speakerSlot: 'B', text: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ' },
      ],
      '',
      'ਸਿਮਰਨ'
    ),
    { valid: false, errorCode: 'EMPTY_SPEAKER_NAME' }
  );
  assert.deepEqual(
    validateDialogueInput(
      [
        { id: '1', speakerSlot: 'A', text: 'ਹੈਲੋ' },
        { id: '2', speakerSlot: 'B', text: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ' },
      ],
      'ਹਰਮਨ',
      'ਸਿਮਰਨ'
    ),
    { valid: true }
  );
});

test('estimateSpeechStats ignores vocal tags and formats timecodes cleanly', () => {
  const stats = estimateSpeechStats('ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ <breath> ਦੋਸਤੋ <laugh>', 1.0);
  assert.equal(stats.words, 4);
  assert.ok(stats.estimatedSeconds >= 1);
  assert.equal(formatTimecode(0), '00:00');
  assert.equal(formatTimecode(65.9), '01:05');
  assert.equal(formatTimecode(-5), '00:00');
});

test('parseDialogueScript parses bracket speaker tags and inline emotion directives', () => {
  const raw = `
[ਅਧਿਆਪਕ | ਜੋਸ਼ ਨਾਲ]: ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਬੱਚਿਓ!
[ਵਿਦਿਆਰਥੀ | ਉਤਸੁਕ]: ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਸਰ ਜੀ!
[ਅਧਿਆਪਕ]: ਅੱਜ ਅਸੀਂ ਨਵਾਂ ਪਾਠ ਪੜ੍ਹਾਂਗੇ।
  `;
  const parsed = parseDialogueScript(raw, 'ਅਧਿਆਪਕ', 'ਵਿਦਿਆਰਥੀ');
  assert.equal(parsed.turns.length, 3);
  assert.equal(parsed.speakerACount, 2);
  assert.equal(parsed.speakerBCount, 1);
  assert.equal(parsed.turns[0].speakerSlot, 'A');
  assert.equal(parsed.turns[0].emotionNote, 'ਜੋਸ਼ ਨਾਲ');
  assert.equal(parsed.turns[1].speakerSlot, 'B');
  assert.equal(parsed.turns[1].emotionNote, 'ਉਤਸੁਕ');
  assert.equal(parsed.turns[2].speakerSlot, 'A');
  assert.equal(parsed.turns[2].emotionNote, undefined);
});

test('parseDialogueScript auto-detects new Gurmukhi speaker names with colon syntax', () => {
  const raw = `
ਹਰਮਨ: ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਦੋਸਤੋ!
ਸਿਮਰਨ: ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਜੀ!
ਅੱਜ ਦਾ ਦਿਨ ਬਹੁਤ ਵਧੀਆ ਹੈ।
  `;
  const parsed = parseDialogueScript(raw, 'ਅਧਿਆਪਕ', 'ਵਿਦਿਆਰਥੀ');
  assert.equal(parsed.detectedSpeakerA, 'ਹਰਮਨ');
  assert.equal(parsed.detectedSpeakerB, 'ਸਿਮਰਨ');
  assert.equal(parsed.turns.length, 2);
  assert.equal(parsed.turns[0].speakerSlot, 'A');
  assert.equal(parsed.turns[1].speakerSlot, 'B');
  assert.match(parsed.turns[1].text, /ਅੱਜ ਦਾ ਦਿਨ/);
});

test('serializeDialogueTurns round-trips cleanly with parseDialogueScript', () => {
  const turns = [
    { speakerSlot: 'A' as const, text: 'ਹੈਲੋ ਬੱਚਿਓ!', emotionNote: 'ਮੁਸਕਰਾਉਂਦੇ ਹੋਏ' },
    { speakerSlot: 'B' as const, text: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਸਰ ਜੀ!' },
  ];
  const scriptText = serializeDialogueTurns(turns, 'ਅਧਿਆਪਕ', 'ਵਿਦਿਆਰਥੀ');
  assert.match(scriptText, /\[ਅਧਿਆਪਕ \| ਮੁਸਕਰਾਉਂਦੇ ਹੋਏ\]: ਹੈਲੋ ਬੱਚਿਓ!/);
  assert.match(scriptText, /\[ਵਿਦਿਆਰਥੀ\]: ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਸਰ ਜੀ!/);

  const reparsed = parseDialogueScript(scriptText, 'ਅਧਿਆਪਕ', 'ਵਿਦਿਆਰਥੀ');
  assert.equal(reparsed.turns.length, 2);
  assert.equal(reparsed.turns[0].emotionNote, 'ਮੁਸਕਰਾਉਂਦੇ ਹੋਏ');
  assert.equal(reparsed.turns[1].speakerSlot, 'B');
});

test('buildMatterToScriptPrompt enforces Page 1 Punjabi rule, auto-detection, Option 1/2 notice, and Teacher-Student dialogue tags', () => {
  const promptWithNotice = buildMatterToScriptPrompt({
    contentType: 'auto',
    pageScope: 'page1-punjabi',
    outputFormat: 'dialogue',
    includeCommentNotice: true,
    speakerAName: 'ਅਧਿਆਪਕ',
    speakerBName: 'ਵਿਦਿਆਰਥੀ',
  });
  assert.match(promptWithNotice, /AUTO-DETECTION RULE/i);
  assert.match(promptWithNotice, /Page 1/i);
  assert.match(promptWithNotice, /MORNING SLIDE PROTOCOL/i);
  assert.match(promptWithNotice, /TEXTBOOK CHAPTER/i);
  assert.match(promptWithNotice, /OPTION 1 SELECTED/i);
  assert.match(promptWithNotice, /\[ਅਧਿਆਪਕ \|/);
  assert.match(promptWithNotice, /\[ਵਿਦਿਆਰਥੀ \|/);

  const promptWithoutNotice = buildMatterToScriptPrompt({
    contentType: 'morning-slide',
    pageScope: 'page1-punjabi',
    outputFormat: 'single',
    includeCommentNotice: false,
  });
  assert.match(promptWithoutNotice, /OPTION 2 SELECTED/i);
  assert.match(promptWithoutNotice, /STRICT PUNCTUATION RULE/i);
});

test('buildMatterToScriptPrompt supports Syllabus single-speaker format and Master Prompt covers all 6 dynamics', () => {
  const prompt = buildMatterToScriptPrompt({
    contentType: 'syllabus',
    pageScope: 'all-pages',
    outputFormat: 'single',
  });
  assert.match(prompt, /Textbook Chapter/i);
  assert.match(prompt, /SINGLE-SPEAKER/i);
  assert.match(MASTER_EXPRESSIVE_PROMPT_PA, /ਧੀਮੀ/);
  assert.match(MASTER_EXPRESSIVE_PROMPT_PA, /ਉੱਚੀ/);
  assert.match(MASTER_EXPRESSIVE_PROMPT_PA, /ਜੋਸ਼/);
  assert.match(MASTER_EXPRESSIVE_PROMPT_PA, /ਹਾਸਾ/);
  assert.match(MASTER_EXPRESSIVE_PROMPT_PA, /ਹੈਰਾਨੀ/);
  assert.match(MASTER_EXPRESSIVE_PROMPT_PA, /ਉਦਾਸੀ/);
});

test('buildBifurcatedJsonPrompt encodes Section 3 HTML classes and Section 4 bifurcation keys', () => {
  const prompt = buildBifurcatedJsonPrompt({
    detectedType: 'morning-slide',
    includeCommentNotice: true,
  });
  assert.match(prompt, /audioOnlyTransitional/);
  assert.match(prompt, /audioOnlyExplanation/);
  assert.match(prompt, /english-box/);
  assert.match(prompt, /gk-block gk-q/);
  assert.match(prompt, /hl-keyword/);
  assert.match(prompt, /notice-box/);
  assert.match(prompt, /outro-container/);

  const promptNoNotice = buildBifurcatedJsonPrompt({
    detectedType: 'syllabus',
    includeCommentNotice: false,
  });
  assert.match(promptNoNotice, /Omit the Student Comment Notice/i);
  assert.match(promptNoNotice, /Textbook Lesson/i);
});

test('extractJsonArrayFromText strips markdown fences and rejects invalid JSON', () => {
  const fenced = '```json\n[{"slideIndex":0,"isIntro":true,"title":"ਸਵਾਗਤ"}]\n```';
  const parsed = extractJsonArrayFromText(fenced);
  assert.equal(parsed.length, 1);
  assert.equal((parsed[0] as { slideIndex: number }).slideIndex, 0);

  assert.throws(() => extractJsonArrayFromText('{"not":"array"}'));
  assert.throws(() => extractJsonArrayFromText('plain text without json'));
});

test('parseDialogueScript splits inline mid-paragraph [Speaker | Emotion]: tags into distinct turns', () => {
  const singleLine =
    '[ਅਧਿਆਪਕ | ਜੋਸ਼ ਨਾਲ]: ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਬੱਚਿਓ! [ਵਿਦਿਆਰਥੀ | ਖੁਸ਼]: ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਸਰ ਜੀ! [ਅਧਿਆਪਕ | ਨਰਮ]: ਅੱਜ ਦਾ ਵਿਚਾਰ ਸੁਣੋ।';
  const parsed = parseDialogueScript(singleLine, 'ਅਧਿਆਪਕ', 'ਵਿਦਿਆਰਥੀ');
  assert.equal(parsed.turns.length, 3);
  assert.equal(parsed.speakerACount, 2);
  assert.equal(parsed.speakerBCount, 1);
  assert.equal(parsed.turns[1].speakerSlot, 'B');
  assert.equal(parsed.turns[1].emotionNote, 'ਖੁਸ਼');
});

test('Teacher-Student presets (Lesson Q&A and Morning Slide) pair mature Teacher voice (Charon) with youthful child Student voice (Zephyr)', () => {
  const teacherStudent = DIALOGUE_SAMPLES.find((d) => d.id === 'teacher-student-qa');
  const morningSlide = DIALOGUE_SAMPLES.find((d) => d.id === 'morning-slide-dialogue');
  assert.ok(teacherStudent);
  assert.ok(morningSlide);
  assert.equal(DIALOGUE_SAMPLES[0].id, 'teacher-student-qa');
  assert.equal(teacherStudent.speakerAVoice, 'Charon');
  assert.equal(teacherStudent.speakerBVoice, 'Zephyr');
  assert.equal(morningSlide.speakerAName, 'ਅਧਿਆਪਕ');
  assert.equal(morningSlide.speakerBName, 'ਵਿਦਿਆਰਥੀ');
  assert.equal(morningSlide.speakerAVoice, 'Charon');
  assert.equal(morningSlide.speakerBVoice, 'Zephyr');
  assert.match(teacherStudent.speakerBStyle, /9-year-old|childlike|higher-pitched/i);
  assert.equal(isTeacherSpeakerName('ਅਧਿਆਪਕ'), true);
  assert.equal(isStudentSpeakerName('ਵਿਦਿਆਰਥੀ'), true);
  assert.equal(isStudentSpeakerName('Student'), true);
  assert.equal(isStudentSpeakerName('ਅਧਿਆਪਕ'), false);
});

test('buildMatterToScriptPrompt enforces strict Gurmukhi matra audit, natural direct Teacher-to-Student Q&A, child student role, and slow long Words for Practice', () => {
  const prompt = buildMatterToScriptPrompt({
    contentType: 'auto',
    pageScope: 'page1-punjabi',
    outputFormat: 'dialogue',
    includeCommentNotice: true,
    speakerAName: 'ਅਧਿਆਪਕ',
    speakerBName: 'ਵਿਦਿਆਰਥੀ',
  });
  assert.match(prompt, /STRICT GURMUKHI MATRA/i);
  assert.match(prompt, /ਗੁਟਕੋ/);
  assert.match(prompt, /ਹੋੜਾ/);
  assert.match(prompt, /DIRECT CLASSROOM QUESTIONING/i);
  assert.match(prompt, /ALWAYS pause and let \[ਵਿਦਿਆਰਥੀ\] respond first/i);
  assert.match(prompt, /8-to-10-year-old primary school student/i);
  assert.match(prompt, /MUST NEVER deliver long textbook lectures/i);
  assert.match(prompt, /5-to-6 sentence teaching segment/i);
  assert.match(prompt, /Slow Letter-by-Letter Spelling/i);
});

test('splitScriptForTts isolates Words for Practice section with slow flag and 1300ms silence gap', () => {
  const script =
    'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਬੱਚਿਓ! ਅੱਜ ਦੀ ਸਵੇਰ ਦੀ ਸਭਾ ਸ਼ੁਰੂ ਕਰਦੇ ਹਾਂ। ' +
    'ਅਤੇ ਹੁਣ ਵਾਰੀ ਹੈ ਅੱਜ ਦੇ ਵਰਡਸ ਫ਼ਾਰ ਪ੍ਰੈਕਟਿਸ ਬਾਰੇ ਜਾਣਨ ਦੀ। ' +
    'First word is carry. C... A... R... R... Y... Carry ਦਾ ਅਰਥ ਹੈ ਚੁੱਕਣਾ। ' +
    'Second word is berry. B... E... R... R... Y... Berry ਦਾ ਅਰਥ ਹੈ ਬੇਰੀ।';
  const chunks = splitScriptForTts(script, 1400);
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].isPracticeWord, false);
  assert.equal(chunks[0].gapBeforeMs, 0);
  assert.equal(chunks[1].isPracticeWord, true);
  assert.equal(chunks[1].gapBeforeMs, 1300);
  assert.equal(isPracticeWordsContent('First word is carry'), true);
  assert.equal(isPracticeWordsContent('ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਬੱਚਿਓ'), false);
});

test('concatenateWavBuffersWithGaps inserts exact 24kHz 16-bit PCM silence bytes between segments', () => {
  const w1 = makeTestWav(100, 0x11);
  const w2 = makeTestWav(100, 0x22);
  // 500ms at 24kHz mono 16-bit = 12000 samples * 2 bytes = 24000 silence bytes
  const merged = concatenateWavBuffersWithGaps([
    { wav: w1, gapBeforeMs: 0 },
    { wav: w2, gapBeforeMs: 500 },
  ]);
  assert.equal(merged.length, 44 + 100 + 24000 + 100);
  assert.equal(merged[44], 0x11);
  assert.equal(merged[44 + 99], 0x11);
  assert.equal(merged[44 + 100], 0x00);
  assert.equal(merged[44 + 100 + 23999], 0x00);
  assert.equal(merged[44 + 100 + 24000], 0x22);
});

test('batchDialogueTurnsForTts splits a 47-turn Morning Slide into timeout-safe batches with practice silence gap', () => {
  const turns: Array<{ speakerSlot: 'A' | 'B'; text: string }> = [];
  for (let i = 0; i < 32; i++) {
    turns.push({
      speakerSlot: i % 2 === 0 ? 'A' : 'B',
      text:
        i % 2 === 0
          ? `ਅੱਜ ਦਾ ਸਵਾਲ ਨੰਬਰ ${i + 1} ਬਹੁਤ ਮਹੱਤਵਪੂਰਨ ਹੈ, ਆਓ ਇਸ ਬਾਰੇ ਸਮਝੀਏ।`
          : `ਜੀ ਸਰ ਜੀ! ਇਹ ਜਾਣਕਾਰੀ ਬਹੁਤ ਵਧੀਆ ਹੈ।`,
    });
  }
  turns.push({
    speakerSlot: 'A',
    text: 'ਅਤੇ ਹੁਣ ਵਾਰੀ ਹੈ ਅੱਜ ਦੇ ਵਰਡਸ ਫ਼ਾਰ ਪ੍ਰੈਕਟਿਸ ਬਾਰੇ ਹੌਲੀ-ਹੌਲੀ ਜਾਣਨ ਦੀ... First word is tool... T... O... O... L...',
  });
  for (let i = 0; i < 13; i++) {
    turns.push({
      speakerSlot: i % 2 === 0 ? 'B' : 'A',
      text:
        i % 2 === 0
          ? 'T... O... O... L... tool... ਸਰ ਜੀ, tool ਦਾ ਮਤਲਬ ਔਜ਼ਾਰ ਹੁੰਦਾ ਹੈ।'
          : 'ਸ਼ਾਬਾਸ਼! ਹੁਣ ਅਗਲਾ ਸ਼ਬਦ ਬਿਲਕੁਲ ਹੌਲੀ-ਹੌਲੀ ਸੁਣੋ... S... C... O... O... T... E... R...',
    });
  }
  turns.push({
    speakerSlot: 'A',
    text: 'ਅੱਜ ਦੀ ਵੀਡੀਓ ਨੂੰ ਲਾਈਕ ਅਤੇ ਸਬਸਕ੍ਰਾਈਬ ਜ਼ਰੂਰ ਕਰਿਓ। ਧੰਨਵਾਦ।',
  });

  assert.equal(turns.length, 47);
  const batches = batchDialogueTurnsForTts(turns, 10, 1350);
  assert.ok(batches.length >= 5, `expected at least 5 batches, got ${batches.length}`);
  const totalTurnCount = batches.reduce((sum, b) => sum + b.turns.length, 0);
  assert.equal(totalTurnCount, 47);

  const firstPracticeBatch = batches.find((b) => b.hasPracticeWords);
  assert.ok(firstPracticeBatch, 'expected a practice-word batch');
  assert.equal(firstPracticeBatch.gapBeforeMs, 1300);

  for (const b of batches) {
    assert.ok(b.turns.length <= 10, 'each batch should stay <= 10 turns');
  }
});

test('getVoicePreviewSampleText returns distinct Gurmukhi preview samples for teacher, student, and single roles', () => {
  const teacherText = getVoicePreviewSampleText('teacher');
  const studentText = getVoicePreviewSampleText('student');
  const singleText = getVoicePreviewSampleText('single');

  assert.match(teacherText, /ਬੱਚਿਓ/);
  assert.match(studentText, /ਸਰ ਜੀ/);
  assert.match(singleText, /ਦੋਸਤੋ/);
  assert.notEqual(teacherText, studentText);
});



