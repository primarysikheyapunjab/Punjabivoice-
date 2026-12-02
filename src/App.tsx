import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Languages, Loader2, Mic, Sparkles, X } from 'lucide-react';
import { ApiKeyManagerModal } from './components/ApiKeyManagerModal';
import { AudioWaveformPlayer } from './components/AudioWaveformPlayer';
import { DialogueEditor } from './components/DialogueEditor';
import { MatterScriptStudio } from './components/MatterScriptStudio';
import { StudioHeader } from './components/StudioHeader';
import { TakesHistory } from './components/TakesHistory';
import { VoiceDirectorPanel } from './components/VoiceDirectorPanel';
import { COPY } from './data/i18n';
import {
  DIALOGUE_SAMPLES,
  EMOTION_PRESETS,
  SAMPLE_SCRIPTS,
  VOCAL_CUES,
  VOICE_PERSONAS,
} from './data/presets';
import { useVoicePreview } from './hooks/useVoicePreview';
import type {
  DialectId,
  DialogueTurn,
  GeneratedTake,
  PrebuiltVoiceName,
  StudioMode,
  TtsEngine,
  UiLanguage,
} from './types/voice';
import {
  getApiKeyHeaders,
  readApiKeyStore,
  subscribeApiKeyStore,
  syncActiveKeyIndexFromResponse,
  type ApiKeyStoreState,
} from './utils/apiKeyManager';
import {
  batchDialogueTurnsForTts,
  buildExpressiveStylePrompt,
  concatenateWavBuffersWithGaps,
  estimateSpeechStats,
  formatTimecode,
  isStudentSpeakerName,
  isTeacherSpeakerName,
  parseDialogueScript,
  serializeDialogueTurns,
  splitScriptForTts,
  validateDialogueInput,
  validateSingleVoiceInput,
  type MatterOutputFormat,
} from './utils/ttsHelpers';

function makeTurnId(index: number): string {
  return `turn-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
}

async function fetchWavWithRetry(
  url: string,
  payload: unknown,
  fallbackError: string
): Promise<Uint8Array> {
  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getApiKeyHeaders(),
        },
        body: JSON.stringify(payload),
      });

      syncActiveKeyIndexFromResponse(res);

      if (!res.ok) {
        let errText = `${fallbackError} (HTTP ${res.status})`;
        let serverRetryable: boolean | undefined;
        try {
          const errJson = (await res.json()) as { error?: string; retryable?: boolean };
          if (errJson.error) errText = errJson.error;
          if (typeof errJson.retryable === 'boolean') serverRetryable = errJson.retryable;
        } catch {
          // Non-JSON gateway/proxy response
        }
        const transient =
          serverRetryable === false ? false : res.status === 429 || res.status >= 500;
        if (attempt < 3 && transient) {
          const waitMs = res.status === 429 ? 3500 * attempt : 1500 * attempt;
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          continue;
        }
        throw new Error(errText);
      }

      const buf = await res.arrayBuffer();
      if (buf.byteLength < 44) {
        throw new Error(fallbackError);
      }
      return new Uint8Array(buf);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(fallbackError);
      const isNetworkFailure =
        err instanceof TypeError || /network|failed to fetch|load failed/i.test(lastError.message);
      if (attempt < 3 && isNetworkFailure) {
        await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError ?? new Error(fallbackError);
}

export default function App() {
  const [lang, setLang] = useState<UiLanguage>('pa');
  const [mode, setMode] = useState<StudioMode>('dialogue');

  // Dynamic API Key Manager state
  const [apiKeyStore, setApiKeyStore] = useState<ApiKeyStoreState>(() => readApiKeyStore());
  const [isKeyModalOpen, setIsKeyModalOpen] = useState<boolean>(false);

  useEffect(() => {
    return subscribeApiKeyStore(setApiKeyStore);
  }, []);

  // Single-voice composer state
  const [script, setScript] = useState<string>(SAMPLE_SCRIPTS[0].text);
  const [voiceId, setVoiceId] = useState<PrebuiltVoiceName>('Puck');
  const [emotionId, setEmotionId] = useState<string>('energetic');
  const [dialectId, setDialectId] = useState<DialectId>('standard');
  const [energy, setEnergy] = useState<number>(88);
  const [pace, setPace] = useState<number>(1.08);
  const [customDirection, setCustomDirection] = useState<string>('');
  const [engine, setEngine] = useState<TtsEngine>('expressive');

  // Dialogue composer state
  const initialDialogue = DIALOGUE_SAMPLES[0];
  const [speakerAName, setSpeakerAName] = useState<string>(initialDialogue.speakerAName);
  const [speakerBName, setSpeakerBName] = useState<string>(initialDialogue.speakerBName);
  const [speakerAVoice, setSpeakerAVoice] = useState<PrebuiltVoiceName>(
    initialDialogue.speakerAVoice
  );
  const [speakerBVoice, setSpeakerBVoice] = useState<PrebuiltVoiceName>(
    initialDialogue.speakerBVoice
  );
  const [speakerAStyle, setSpeakerAStyle] = useState<string>(initialDialogue.speakerAStyle);
  const [speakerBStyle, setSpeakerBStyle] = useState<string>(initialDialogue.speakerBStyle);
  const [dialogueTurns, setDialogueTurns] = useState<DialogueTurn[]>(() =>
    initialDialogue.turns.map((t, i) => ({
      id: makeTurnId(i),
      speakerSlot: t.speakerSlot,
      text: t.text,
      emotionNote: t.emotionNote,
    }))
  );
  const [dialogueScript, setDialogueScript] = useState<string>(() =>
    serializeDialogueTurns(
      initialDialogue.turns,
      initialDialogue.speakerAName,
      initialDialogue.speakerBName
    )
  );

  // Generation, enhancement & playback state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationProgress, setGenerationProgress] = useState<string | null>(null);
  const [enhancingMode, setEnhancingMode] = useState<'expressive' | 'gurmukhi' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [takes, setTakes] = useState<GeneratedTake[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);

  const preview = useVoicePreview();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const copy = COPY[lang];
  const displayedError = errorMessage || preview.previewError;

  const activeTake = useMemo(
    () => takes.find((t) => t.id === activeTakeId) ?? null,
    [takes, activeTakeId]
  );

  const stats = useMemo(() => estimateSpeechStats(script, pace), [script, pace]);

  // Revoke blob URLs on unmount to prevent memory leaks
  const takesRef = useRef<GeneratedTake[]>(takes);
  takesRef.current = takes;
  useEffect(() => {
    return () => {
      for (const take of takesRef.current) {
        URL.revokeObjectURL(take.audioUrl);
      }
    };
  }, []);

  const handleEmotionChange = (nextEmotionId: string) => {
    setEmotionId(nextEmotionId);
    const preset = EMOTION_PRESETS.find((e) => e.id === nextEmotionId);
    if (preset) {
      setEnergy(preset.defaultEnergy);
      setPace(preset.defaultPace);
    }
  };

  const handleInsertCue = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setScript((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${token} `);
      return;
    }
    const start = el.selectionStart ?? script.length;
    const end = el.selectionEnd ?? script.length;
    const prefix = script.slice(0, start);
    const suffix = script.slice(end);
    const needsLeadingSpace = prefix.length > 0 && !/\s$/.test(prefix) && !token.startsWith(' ');
    const needsTrailingSpace = suffix.length > 0 && !/^\s/.test(suffix) && !token.endsWith(' ');
    const inserted = `${needsLeadingSpace ? ' ' : ''}${token}${needsTrailingSpace ? ' ' : ''}`;
    const updated = `${prefix}${inserted}${suffix}`;
    setScript(updated);
    setErrorMessage(null);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + inserted.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleLoadSample = (sampleId: string) => {
    const sample = SAMPLE_SCRIPTS.find((s) => s.id === sampleId);
    if (!sample) return;
    setMode('single');
    setScript(sample.text);
    setVoiceId(sample.voiceId);
    handleEmotionChange(sample.emotionId);
    setErrorMessage(null);
    const studioEl = document.getElementById('studio');
    studioEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleLoadDialogueSample = (sampleId: string) => {
    const sample = DIALOGUE_SAMPLES.find((d) => d.id === sampleId);
    if (!sample) return;
    setSpeakerAName(sample.speakerAName);
    setSpeakerBName(sample.speakerBName);
    setSpeakerAVoice(sample.speakerAVoice);
    setSpeakerBVoice(sample.speakerBVoice);
    setSpeakerAStyle(sample.speakerAStyle);
    setSpeakerBStyle(sample.speakerBStyle);
    const nextTurns = sample.turns.map((t, idx) => ({
      id: makeTurnId(idx),
      speakerSlot: t.speakerSlot,
      text: t.text,
      emotionNote: t.emotionNote,
    }));
    setDialogueTurns(nextTurns);
    setDialogueScript(
      serializeDialogueTurns(nextTurns, sample.speakerAName, sample.speakerBName)
    );
    setErrorMessage(null);
  };

  const handleRawDialogueScriptChange = (nextRaw: string) => {
    setDialogueScript(nextRaw);
    setErrorMessage(null);
    const parsed = parseDialogueScript(nextRaw, speakerAName, speakerBName);
    setDialogueTurns(parsed.turns);
  };

  const handleEnhanceScript = async (enhanceType: 'expressive' | 'gurmukhi') => {
    const check = validateSingleVoiceInput(script);
    if (!check.valid) {
      setErrorMessage(
        check.errorCode === 'SCRIPT_TOO_LONG' ? copy.errScriptTooLong : copy.errEmptyScript
      );
      return;
    }

    setEnhancingMode(enhanceType);
    setErrorMessage(null);
    try {
      const activeEmotion = EMOTION_PRESETS.find((e) => e.id === emotionId);
      const res = await fetch('/api/script/enhance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getApiKeyHeaders(),
        },
        body: JSON.stringify({
          text: script,
          mode: enhanceType,
          emotionLabel: activeEmotion?.labelEn ?? 'High-Energy Punjabi Host',
        }),
      });
      syncActiveKeyIndexFromResponse(res);
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        throw new Error(data.error || 'Could not enhance script.');
      }
      setScript(data.text);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Script enhancement failed.');
    } finally {
      setEnhancingMode(null);
    }
  };

  const handleGenerateSingle = async (overrideScript?: string) => {
    const targetScript = typeof overrideScript === 'string' ? overrideScript : script;
    const validation = validateSingleVoiceInput(targetScript);
    if (!validation.valid) {
      setErrorMessage(
        validation.errorCode === 'SCRIPT_TOO_LONG' ? copy.errScriptTooLong : copy.errEmptyScript
      );
      return;
    }

    preview.stopPreview();
    setIsGenerating(true);
    setGenerationProgress(null);
    setErrorMessage(null);

    try {
      const stylePrompt = buildExpressiveStylePrompt({
        voiceId,
        emotionId,
        dialectId,
        energy,
        pace,
        customDirection,
      });

      const chunks = splitScriptForTts(targetScript.trim(), 1400);
      const wavSegments: Array<{ wav: Uint8Array; gapBeforeMs: number }> = [];

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        if (chunks.length > 1) {
          setGenerationProgress(
            lang === 'pa'
              ? `ਭਾਗ ${i + 1}/${chunks.length} ਤਿਆਰ ਹੋ ਰਿਹਾ...`
              : `Generating part ${i + 1}/${chunks.length}...`
          );
        }
        const wavBytes = await fetchWavWithRetry(
          '/api/tts/generate',
          {
            text: chunk.text,
            voiceName: voiceId,
            stylePrompt,
            engine,
            forcePracticePace: chunk.isPracticeWord,
          },
          'Voice generation failed'
        );
        wavSegments.push({ wav: wavBytes, gapBeforeMs: chunk.gapBeforeMs });
      }

      const mergedWav = concatenateWavBuffersWithGaps(wavSegments);
      const wavBlob = new Blob([new Uint8Array(mergedWav)], { type: 'audio/wav' });
      const audioUrl = URL.createObjectURL(wavBlob);
      const voiceObj = VOICE_PERSONAS.find((v) => v.id === voiceId);
      const emotionObj = EMOTION_PRESETS.find((e) => e.id === emotionId);

      const cleanPreview = targetScript.replace(/<[^>]+>/g, '').trim();
      const newTake: GeneratedTake = {
        id: `take-${Date.now()}`,
        title: cleanPreview.slice(0, 32) || 'Punjabi Voiceover',
        mode: 'single',
        voiceLabel: voiceObj ? (lang === 'pa' ? voiceObj.namePa : voiceObj.nameEn) : voiceId,
        emotionLabel: emotionObj
          ? lang === 'pa'
            ? emotionObj.labelPa
            : emotionObj.labelEn
          : emotionId,
        scriptPreview: cleanPreview.length > 90 ? `${cleanPreview.slice(0, 90)}…` : cleanPreview,
        fullScript: targetScript,
        audioUrl,
        durationSec: 0,
        createdAt: Date.now(),
        engine,
      };

      setTakes((prev) => [newTake, ...prev]);
      setActiveTakeId(newTake.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Voice generation failed.');
    } finally {
      setIsGenerating(false);
      setGenerationProgress(null);
    }
  };

  const handleGenerateDialogue = async (override?: {
    rawScript: string;
    nameA: string;
    nameB: string;
    voiceA?: PrebuiltVoiceName;
    voiceB?: PrebuiltVoiceName;
    styleA?: string;
    styleB?: string;
  }) => {
    const srcScript = override ? override.rawScript : dialogueScript;
    const srcNameA = override ? override.nameA : speakerAName;
    const srcNameB = override ? override.nameB : speakerBName;
    const srcVoiceA = override?.voiceA ?? speakerAVoice;
    const srcVoiceB = override?.voiceB ?? speakerBVoice;
    const srcStyleA = override?.styleA ?? speakerAStyle;
    const srcStyleB = override?.styleB ?? speakerBStyle;

    const parsed = parseDialogueScript(srcScript, srcNameA, srcNameB);
    const activeTurns = override
      ? parsed.turns
      : dialogueTurns.length > 0
        ? dialogueTurns
        : parsed.turns;
    const resolvedNameA = srcNameA.trim() || parsed.detectedSpeakerA;
    const resolvedNameB = srcNameB.trim() || parsed.detectedSpeakerB;

    const validation = validateDialogueInput(activeTurns, resolvedNameA, resolvedNameB);
    if (!validation.valid) {
      if (validation.errorCode === 'EMPTY_SPEAKER_NAME') {
        setErrorMessage(copy.errEmptySpeakerName);
      } else if (validation.errorCode === 'MISSING_SECOND_SPEAKER') {
        setErrorMessage(copy.errMissingSecondSpeaker);
      } else {
        setErrorMessage(copy.errEmptyDialogue);
      }
      return;
    }

    preview.stopPreview();
    setIsGenerating(true);
    setGenerationProgress(null);
    setErrorMessage(null);

    try {
      const batches = batchDialogueTurnsForTts(activeTurns, 18, 2400);
      const wavSegments: Array<{ wav: Uint8Array; gapBeforeMs: number }> = [];

      for (let i = 0; i < batches.length; i++) {
        const batch = batches[i];
        if (batches.length > 1) {
          setGenerationProgress(
            lang === 'pa'
              ? `ਸੰਵਾਦ ਭਾਗ ${i + 1}/${batches.length} ਤਿਆਰ ਹੋ ਰਿਹਾ...`
              : `Generating dialogue part ${i + 1}/${batches.length}...`
          );
        }

        const wavBytes = await fetchWavWithRetry(
          '/api/tts/dialogue',
          {
            speakerA: {
              name: resolvedNameA,
              voiceName: srcVoiceA,
              style: srcStyleA,
            },
            speakerB: {
              name: resolvedNameB,
              voiceName: srcVoiceB,
              style: srcStyleB,
            },
            turns: batch.turns,
            isBatchSegment: batches.length > 1,
            forcePracticePace: batch.hasPracticeWords,
          },
          'Dialogue generation failed'
        );

        wavSegments.push({
          wav: wavBytes,
          gapBeforeMs: batch.gapBeforeMs,
        });
      }

      const mergedWav = concatenateWavBuffersWithGaps(wavSegments);
      const wavBlob = new Blob([new Uint8Array(mergedWav)], { type: 'audio/wav' });
      const audioUrl = URL.createObjectURL(wavBlob);
      const firstLine = activeTurns.find((t) => t.text.trim())?.text.replace(/<[^>]+>/g, '') ?? '';

      const newTake: GeneratedTake = {
        id: `take-${Date.now()}`,
        title: `${resolvedNameA} & ${resolvedNameB}`,
        mode: 'dialogue',
        voiceLabel: `${resolvedNameA} + ${resolvedNameB}`,
        emotionLabel: lang === 'pa' ? 'ਦੋ ਆਵਾਜ਼ਾਂ / ਸੰਵਾਦ' : 'Two-Voice Dialogue',
        scriptPreview: firstLine.length > 90 ? `${firstLine.slice(0, 90)}…` : firstLine,
        fullScript: srcScript,
        audioUrl,
        durationSec: 0,
        createdAt: Date.now(),
        engine: 'expressive',
      };

      setTakes((prev) => [newTake, ...prev]);
      setActiveTakeId(newTake.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Dialogue generation failed.');
    } finally {
      setIsGenerating(false);
      setGenerationProgress(null);
    }
  };

  const handleDeleteTake = (takeId: string) => {
    const target = takes.find((t) => t.id === takeId);
    if (target) {
      URL.revokeObjectURL(target.audioUrl);
    }
    setTakes((prev) => {
      const remaining = prev.filter((t) => t.id !== takeId);
      if (activeTakeId === takeId) {
        setActiveTakeId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  };

  const handleDurationResolved = (takeId: string, durationSec: number) => {
    setTakes((prev) =>
      prev.map((t) => (t.id === takeId && t.durationSec !== durationSec ? { ...t, durationSec } : t))
    );
  };

  const handleJumpToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleApproveMatterScript = (payload: {
    script: string;
    outputFormat: MatterOutputFormat;
    speakerAName: string;
    speakerBName: string;
    generateNow: boolean;
  }) => {
    setErrorMessage(null);
    if (payload.outputFormat === 'dialogue') {
      const nameA = payload.speakerAName.trim() || 'ਅਧਿਆਪਕ';
      const nameB = payload.speakerBName.trim() || 'ਵਿਦਿਆਰਥੀ';
      const parsed = parseDialogueScript(payload.script, nameA, nameB);

      let nextVoiceA = speakerAVoice;
      let nextVoiceB = speakerBVoice;
      let nextStyleA = speakerAStyle;
      let nextStyleB = speakerBStyle;

      const teacherStudentPreset = DIALOGUE_SAMPLES[0];
      if (isTeacherSpeakerName(nameA) && isStudentSpeakerName(nameB)) {
        if (nextVoiceA === nextVoiceB) {
          nextVoiceA = teacherStudentPreset.speakerAVoice;
          nextVoiceB = teacherStudentPreset.speakerBVoice;
        }
        nextStyleA = teacherStudentPreset.speakerAStyle;
        nextStyleB = teacherStudentPreset.speakerBStyle;
        setSpeakerAVoice(nextVoiceA);
        setSpeakerBVoice(nextVoiceB);
        setSpeakerAStyle(nextStyleA);
        setSpeakerBStyle(nextStyleB);
      }

      setSpeakerAName(nameA);
      setSpeakerBName(nameB);
      setDialogueScript(payload.script);
      setDialogueTurns(
        parsed.turns.map((t, idx) => ({
          ...t,
          id: makeTurnId(idx),
        }))
      );
      setMode('dialogue');
      if (payload.generateNow) {
        void handleGenerateDialogue({
          rawScript: payload.script,
          nameA,
          nameB,
          voiceA: nextVoiceA,
          voiceB: nextVoiceB,
          styleA: nextStyleA,
          styleB: nextStyleB,
        });
      }
    } else {
      setScript(payload.script);
      setMode('single');
      if (payload.generateNow) {
        void handleGenerateSingle(payload.script);
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <StudioHeader
        copy={copy}
        lang={lang}
        mode={mode}
        takesCount={takes.length}
        keysCount={apiKeyStore.keys.length}
        activeKeyIndex={apiKeyStore.activeIndex}
        onOpenApiKeys={() => setIsKeyModalOpen(true)}
        onToggleLanguage={() => setLang((prev) => (prev === 'pa' ? 'en' : 'pa'))}
        onSelectMode={(next) => {
          setMode(next);
          setErrorMessage(null);
        }}
        onJumpToSection={handleJumpToSection}
      />

      <ApiKeyManagerModal
        isOpen={isKeyModalOpen}
        lang={lang}
        store={apiKeyStore}
        onClose={() => setIsKeyModalOpen(false)}
        onStoreUpdated={setApiKeyStore}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 flex flex-col gap-8">
        {/* Compact Editorial Intro Strip */}
        <section className="max-w-3xl">
          <h1
            className="text-2xl sm:text-3xl lg:text-[2.15rem] font-bold tracking-tight text-zinc-950 leading-[1.2]"
            style={{ textWrap: 'balance' }}
          >
            {copy.heroTitle}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-zinc-600 leading-relaxed max-w-2xl">
            {copy.heroSubtitle}
          </p>
        </section>

        {/* Main Studio Workspace */}
        <section id="studio" aria-label="Voiceover Studio" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Script / Dialogue Editor + Studio Waveform Player (in Single mode) */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              {/* Mode Switcher Tabs (Single Voice vs Two-Voice Podcast) */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-100">
                <div
                  role="tablist"
                  aria-label={lang === 'pa' ? 'ਸਟੂਡੀਓ ਮੋਡ' : 'Studio mode'}
                  className="flex flex-wrap sm:inline-flex items-center gap-0.5 p-1 bg-zinc-100 rounded-xl w-full sm:w-auto max-w-full"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'single'}
                    onClick={() => {
                      preview.stopPreview();
                      setMode('single');
                      setErrorMessage(null);
                    }}
                    className={`flex-1 sm:flex-none px-2.5 sm:px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap text-center cursor-pointer ${
                      mode === 'single'
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {copy.modeSingle}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'dialogue'}
                    onClick={() => {
                      preview.stopPreview();
                      setMode('dialogue');
                      setErrorMessage(null);
                    }}
                    className={`flex-1 sm:flex-none px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap text-center cursor-pointer ${
                      mode === 'dialogue'
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {copy.modeDialogue}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'matter'}
                    onClick={() => {
                      preview.stopPreview();
                      setMode('matter');
                      setErrorMessage(null);
                    }}
                    className={`flex-1 sm:flex-none px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap text-center cursor-pointer ${
                      mode === 'matter'
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {copy.modeMatter}
                  </button>
                </div>

                {mode === 'single' ? (
                  <div className="flex items-center gap-2 text-xs text-zinc-500 font-mono tabular-nums">
                    <span>
                      {stats.characters} {copy.charsUnit}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {stats.words} {copy.wordsUnit}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>~{formatTimecode(stats.estimatedSeconds)}</span>
                  </div>
                ) : null}
              </div>

              {/* Error banner */}
              {displayedError ? (
                <div
                  role="alert"
                  className="mt-4 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                    <span className="leading-relaxed">{displayedError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      preview.clearPreviewError();
                    }}
                    aria-label={lang === 'pa' ? 'ਚੇਤਾਵਨੀ ਬੰਦ ਕਰੋ' : 'Dismiss error'}
                    className="text-red-500 hover:text-red-800 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              {mode === 'single' ? (
                <div className="mt-4 flex flex-col gap-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="punjabi-script-input"
                      className="text-sm font-semibold text-zinc-900"
                    >
                      {copy.scriptHeading}
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleEnhanceScript('gurmukhi')}
                        disabled={enhancingMode !== null || isGenerating}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {enhancingMode === 'gurmukhi' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Languages className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {enhancingMode === 'gurmukhi' ? copy.converting : copy.toGurmukhi}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleEnhanceScript('expressive')}
                        disabled={enhancingMode !== null || isGenerating}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#9A3412] bg-[#FFF7ED] border border-[#FED7AA] hover:bg-[#FFEDD5] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {enhancingMode === 'expressive' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {enhancingMode === 'expressive' ? copy.enhancing : copy.enhanceExpressive}
                      </button>

                      {script.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setScript('');
                            setErrorMessage(null);
                            textareaRef.current?.focus();
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {copy.clearScript}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <textarea
                    ref={textareaRef}
                    id="punjabi-script-input"
                    rows={5}
                    value={script}
                    onChange={(e) => {
                      setScript(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder={copy.scriptPlaceholder}
                    className="w-full px-4 py-3 text-base leading-[1.68] text-zinc-950 placeholder:text-zinc-400 bg-zinc-50/80 border border-zinc-200 rounded-xl resize-y focus:outline-none focus:border-zinc-900 focus:bg-white transition-colors"
                  />

                  {/* Vocal Cue Insertion Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-zinc-500 mr-1">
                        {copy.insertCueLabel}
                      </span>
                      {VOCAL_CUES.map((cue) => (
                        <button
                          key={cue.id}
                          type="button"
                          onClick={() => handleInsertCue(cue.token)}
                          title={lang === 'pa' ? cue.descriptionPa : cue.descriptionEn}
                          className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 hover:text-zinc-950 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                        >
                          + {lang === 'pa' ? cue.labelPa : cue.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Primary Action Row */}
                  <div className="pt-3.5 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-zinc-500">
                      {lang === 'pa'
                        ? 'ਸੁਝਾਅ: ਵਾਕਾਂ ਦੇ ਵਿਚਕਾਰ <breath> ਜਾਂ ! ਵਰਤਣ ਨਾਲ ਆਵਾਜ਼ ਹੋਰ ਵੀ ਅਸਲੀ ਲੱਗਦੀ ਹੈ।'
                        : 'Tip: Use <breath>, <laugh>, or ! between lines for lifelike human inflection.'}
                    </p>

                    <button
                      type="button"
                      onClick={() => void handleGenerateSingle()}
                      disabled={isGenerating}
                      className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                    >
                      {isGenerating ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Mic className="w-4 h-4" aria-hidden="true" />
                      )}
                      {isGenerating
                        ? generationProgress || copy.generatingButton
                        : copy.generateButton}
                    </button>
                  </div>
                </div>
              ) : mode === 'dialogue' ? (
                <div className="mt-5">
                  <DialogueEditor
                    copy={copy}
                    lang={lang}
                    speakerAName={speakerAName}
                    speakerBName={speakerBName}
                    speakerAVoice={speakerAVoice}
                    speakerBVoice={speakerBVoice}
                    speakerAStyle={speakerAStyle}
                    speakerBStyle={speakerBStyle}
                    turns={dialogueTurns}
                    rawScript={dialogueScript}
                    isGenerating={isGenerating}
                    generationProgress={generationProgress}
                    preview={preview}
                    onSpeakerANameChange={setSpeakerAName}
                    onSpeakerBNameChange={setSpeakerBName}
                    onSpeakerAVoiceChange={setSpeakerAVoice}
                    onSpeakerBVoiceChange={setSpeakerBVoice}
                    onSpeakerAStyleChange={setSpeakerAStyle}
                    onSpeakerBStyleChange={setSpeakerBStyle}
                    onRawScriptChange={handleRawDialogueScriptChange}
                    onUpdateTurn={(id, patch) =>
                      setDialogueTurns((prev) => {
                        const updated = prev.map((t) => (t.id === id ? { ...t, ...patch } : t));
                        setDialogueScript(
                          serializeDialogueTurns(updated, speakerAName, speakerBName)
                        );
                        return updated;
                      })
                    }
                    onAddTurn={() =>
                      setDialogueTurns((prev) => {
                        const last = prev[prev.length - 1];
                        return [
                          ...prev,
                          {
                            id: makeTurnId(prev.length),
                            speakerSlot: last?.speakerSlot === 'A' ? 'B' : 'A',
                            text: '',
                          },
                        ];
                      })
                    }
                    onRemoveTurn={(id) =>
                      setDialogueTurns((prev) => {
                        const updated = prev.filter((t) => t.id !== id);
                        setDialogueScript(
                          serializeDialogueTurns(updated, speakerAName, speakerBName)
                        );
                        return updated;
                      })
                    }
                    onSyncFromBoxes={() => {
                      const parsed = parseDialogueScript(
                        dialogueScript,
                        speakerAName,
                        speakerBName
                      );
                      if (parsed.turns.length > 0) {
                        setDialogueTurns(
                          parsed.turns.map((t, idx) => ({
                            ...t,
                            id: makeTurnId(idx),
                          }))
                        );
                      }
                    }}
                    onLoadDialogueSample={handleLoadDialogueSample}
                    onGenerateDialogue={() => void handleGenerateDialogue()}
                  />
                </div>
              ) : (
                <div className="mt-5">
                  <MatterScriptStudio
                    lang={lang}
                    speakerAName={speakerAName}
                    speakerBName={speakerBName}
                    speakerAVoice={speakerAVoice}
                    speakerBVoice={speakerBVoice}
                    singleVoice={voiceId}
                    isGeneratingVoice={isGenerating}
                    generationProgress={generationProgress}
                    preview={preview}
                    onSpeakerAVoiceChange={setSpeakerAVoice}
                    onSpeakerBVoiceChange={setSpeakerBVoice}
                    onSingleVoiceChange={setVoiceId}
                    onApproveAndLoad={handleApproveMatterScript}
                  />
                </div>
              )}
            </div>

            {mode === 'single' ? (
              <AudioWaveformPlayer
                take={activeTake}
                copy={copy}
                lang={lang}
                isGenerating={isGenerating}
                onDurationResolved={handleDurationResolved}
              />
            ) : null}
          </div>

          {/* Right Column: Voice Director (Single Mode) OR Studio Player + Dialogue Command Guide (Dialogue Mode) */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            {mode === 'single' ? (
              <VoiceDirectorPanel
                copy={copy}
                lang={lang}
                voiceId={voiceId}
                emotionId={emotionId}
                dialectId={dialectId}
                energy={energy}
                pace={pace}
                customDirection={customDirection}
                engine={engine}
                preview={preview}
                onVoiceChange={setVoiceId}
                onEmotionChange={handleEmotionChange}
                onDialectChange={setDialectId}
                onEnergyChange={setEnergy}
                onPaceChange={setPace}
                onCustomDirectionChange={setCustomDirection}
                onEngineChange={setEngine}
              />
            ) : (
              <>
                <AudioWaveformPlayer
                  take={activeTake}
                  copy={copy}
                  lang={lang}
                  isGenerating={isGenerating}
                  onDurationResolved={handleDurationResolved}
                />

                <aside className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] flex flex-col gap-4">
                  <h2 className="text-base font-semibold text-zinc-900">
                    {mode === 'matter'
                      ? lang === 'pa'
                        ? 'ਆਵਾਜ਼ ਦੇ 6 ਮੁੱਖ ਹਾਵ-ਭਾਵ ਨਿਯਮ'
                        : '6 Vocal Dynamics Built Into Scripts'
                      : lang === 'pa'
                        ? 'ਇੱਕੋ ਬਾਕਸ ਵਿੱਚ ਬੁਲਾਰੇ ਅਤੇ ਹਾਵ-ਭਾਵ ਕਮਾਂਡਾਂ'
                        : 'Smart Script Speaker & Emotion Commands'}
                  </h2>
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    {mode === 'matter'
                      ? lang === 'pa'
                        ? 'PDF ਜਾਂ ਸਿਲੇਬਸ ਤੋਂ ਬਣੀ ਹਰ ਸਕ੍ਰਿਪਟ ਵਿੱਚ ਹੇਠ ਲਿਖੇ ਹਾਵ-ਭਾਵ ਆਪਣੇ ਆਪ ਢੁਕਵੀਂ ਥਾਂ ’ਤੇ ਲੱਗ ਜਾਂਦੇ ਹਨ:'
                        : 'Every script drafted from a PDF or textbook automatically applies these human vocal dynamics:'
                      : lang === 'pa'
                        ? 'ਇੱਕੋ ਸਕ੍ਰਿਪਟ ਵਿੱਚ ਪੂਰਾ ਸੰਵਾਦ ਲਿਖੋ — ਸਿਸਟਮ ਆਪਣੇ ਆਪ ਬਰੈਕਟ ਜਾਂ ਨਾਮ ਤੋਂ ਪਛਾਣ ਲਵੇਗਾ ਕਿ ਕਿਹੜਾ ਬੋਲ ਕਿਸ ਬੁਲਾਰੇ ਦਾ ਹੈ:'
                        : 'Write the entire dialogue in one box — speaker tags and per-line emotions are automatically assigned to each voice:'}
                  </p>
                  {mode === 'matter' ? (
                    <div className="divide-y divide-zinc-100 border-t border-zinc-100 text-xs">
                      <div className="py-2 flex items-baseline justify-between gap-3">
                        <span className="font-semibold text-[#C2410C]">
                          {lang === 'pa' ? 'ਉੱਚੀ ਤੇ ਜੋਸ਼ੀਲੀ ਆਵਾਜ਼' : 'Loud & Energetic'}
                        </span>
                        <span className="text-zinc-600 text-right">
                          {lang === 'pa' ? 'ਸਵਾਗਤ, ਸ਼ਾਬਾਸ਼ੀ, ਅਹਿਮ ਨੁਕਤੇ' : 'Greetings, praise, emphasis'}
                        </span>
                      </div>
                      <div className="py-2 flex items-baseline justify-between gap-3">
                        <span className="font-semibold text-zinc-900">
                          {lang === 'pa' ? 'ਧੀਮੀ ਤੇ ਸਤਿਕਾਰ ਭਰੀ' : 'Soft & Respectful'}
                        </span>
                        <span className="text-zinc-600 text-right">
                          {lang === 'pa' ? 'ਅੱਜ ਦਾ ਵਿਚਾਰ, ਗੁਰੂ ਸਾਹਿਬ / ਸਾਹਿਬਜ਼ਾਦੇ' : 'Moral thought, reverent names'}
                        </span>
                      </div>
                      <div className="py-2 flex items-baseline justify-between gap-3">
                        <span className="font-semibold text-zinc-900">
                          {lang === 'pa' ? 'ਹਲਕੀ ਉਦਾਸੀ / ਭਾਵੁਕਤਾ' : 'Gentle Sadness / Tender'}
                        </span>
                        <span className="text-zinc-600 text-right">
                          {lang === 'pa' ? 'ਸੰਵੇਦਨਸ਼ੀਲ ਗੱਲ, ... ਠਹਿਰਾਅ + <breath>' : 'Sensitive lines with pauses'}
                        </span>
                      </div>
                      <div className="py-2 flex items-baseline justify-between gap-3">
                        <span className="font-semibold text-[#C2410C]">
                          {lang === 'pa' ? 'ਹਾਸਾ (<laugh>)' : 'Laughter (<laugh>)'}
                        </span>
                        <span className="text-zinc-600 text-right">
                          {lang === 'pa' ? 'ਬੁਝਾਰਤਾਂ, ਮਜ਼ੇਦਾਰ ਜਵਾਬ' : 'Riddles & cheerful banter'}
                        </span>
                      </div>
                      <div className="py-2 flex items-baseline justify-between gap-3">
                        <span className="font-semibold text-[#C2410C]">
                          {lang === 'pa' ? 'ਹੈਰਾਨੀ (<gasp>)' : 'Surprise (<gasp>)'}
                        </span>
                        <span className="text-zinc-600 text-right">
                          {lang === 'pa' ? 'ਨਵੀਂ ਖੋਜ, ਦਿਲਚਸਪ ਤੱਥ' : 'Discoveries & wow facts'}
                        </span>
                      </div>
                      <div className="py-2 flex items-baseline justify-between gap-3">
                        <span className="font-semibold text-zinc-900">
                          {lang === 'pa' ? 'ਹੁੰਗਾਰਾ (|ਹਾਂਜੀ|)' : 'Backchannel (|ਹਾਂਜੀ|)'}
                        </span>
                        <span className="text-zinc-600 text-right">
                          {lang === 'pa' ? 'ਵਿਦਿਆਰਥੀ-ਅਧਿਆਪਕ ਕੁਦਰਤੀ ਸੰਵਾਦ' : 'Natural live dialogue cues'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-100 border-t border-zinc-100 text-xs">
                      <div className="py-2.5 flex items-baseline justify-between gap-3">
                        <span className="font-mono text-zinc-900 font-medium">[ਅਧਿਆਪਕ]:</span>
                        <span className="text-zinc-600 text-right">
                          {lang === 'pa' ? 'ਬੁਲਾਰਾ 1 ਦੀ ਆਵਾਜ਼' : 'Assigns to Speaker 1'}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-baseline justify-between gap-3">
                        <span className="font-mono text-[#C2410C] font-medium">[ਵਿਦਿਆਰਥੀ]:</span>
                        <span className="text-zinc-600 text-right">
                          {lang === 'pa' ? 'ਬੁਲਾਰਾ 2 ਦੀ ਆਵਾਜ਼' : 'Assigns to Speaker 2'}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-baseline justify-between gap-3">
                        <span className="font-mono text-zinc-900 font-medium">[ਅਧਿਆਪਕ | ਜੋਸ਼ ਨਾਲ]:</span>
                        <span className="text-zinc-600 text-right">
                          {lang === 'pa' ? 'ਉਸ ਲਾਈਨ ਲਈ ਖ਼ਾਸ ਹਾਵ-ਭਾਵ' : 'Per-line emotion directive'}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-baseline justify-between gap-3">
                        <span className="font-mono text-[#C2410C] font-medium">&lt;breath&gt; / &lt;laugh&gt;</span>
                        <span className="text-zinc-600 text-right">
                          {lang === 'pa' ? 'ਕੁਦਰਤੀ ਸਾਹ ਜਾਂ ਹਲਕਾ ਹਾਸਾ' : 'Natural breath or chuckle'}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-baseline justify-between gap-3">
                        <span className="font-mono text-[#C2410C] font-medium">|ਹਾਂਜੀ| / |ਬਿਲਕੁਲ|</span>
                        <span className="text-zinc-600 text-right">
                          {lang === 'pa' ? 'ਦੂਜੇ ਬੁਲਾਰੇ ਦਾ ਕੁਦਰਤੀ ਹੁੰਗਾਰਾ' : 'Natural listener backchannel'}
                        </span>
                      </div>
                    </div>
                  )}
                </aside>
              </>
            )}
          </div>
        </section>

        {/* Ready Punjabi Sample Scripts */}
        <section id="samples" aria-label={copy.samplesHeading} className="pt-2">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <h2 className="text-lg font-semibold text-zinc-900">{copy.samplesHeading}</h2>
            <span className="text-xs text-zinc-500">
              {lang === 'pa'
                ? 'ਕਲਿੱਕ ਕਰੋ ਅਤੇ ਤੁਰੰਤ ਅਜ਼ਮਾਓ'
                : 'Click any script to load with matching voice & emotion'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {SAMPLE_SCRIPTS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => handleLoadSample(sample.id)}
                className="text-left bg-white border border-zinc-200 hover:border-zinc-900 rounded-2xl p-4 transition-colors cursor-pointer flex flex-col justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              >
                <div>
                  <p className="text-xs text-[#C2410C] font-medium">
                    {lang === 'pa' ? sample.categoryPa : sample.categoryEn}
                  </p>
                  <h3 className="text-sm font-semibold text-zinc-950 mt-1">
                    {lang === 'pa' ? sample.titlePa : sample.titleEn}
                  </h3>
                  <p className="text-xs text-zinc-600 mt-2 line-clamp-3 leading-relaxed">
                    {sample.text.replace(/<[^>]+>/g, '')}
                  </p>
                </div>
                <span className="text-xs font-medium text-zinc-900">
                  {lang === 'pa' ? 'ਲੋਡ ਕਰੋ →' : 'Load script →'}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Session Generated Takes History */}
        <TakesHistory
          takes={takes}
          activeTakeId={activeTakeId}
          copy={copy}
          lang={lang}
          onSelectTake={(take) => setActiveTakeId(take.id)}
          onLoadScript={(take) => {
            if (take.mode === 'dialogue') {
              setMode('dialogue');
              handleRawDialogueScriptChange(take.fullScript);
            } else {
              setMode('single');
              setScript(take.fullScript);
            }
            handleJumpToSection('studio');
          }}
          onDeleteTake={handleDeleteTake}
        />
      </main>

      <footer className="border-t border-zinc-200/80 mt-12 py-6 bg-[#FAFAF9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500">
          <span>{copy.footerNote}</span>
          <span>
            {lang === 'pa'
              ? 'ਗੁਰਮੁਖੀ ਪੰਜਾਬੀ · 24kHz WAV ਸਟੂਡੀਓ ਆਡੀਓ'
              : 'Gurmukhi Punjabi · 24kHz WAV Studio Audio'}
          </span>
        </div>
      </footer>
    </div>
  );
}
