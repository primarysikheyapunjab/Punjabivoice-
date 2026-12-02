import { Loader2, Square, Volume2 } from 'lucide-react';
import { DIALECT_OPTIONS, EMOTION_PRESETS, VOICE_PERSONAS } from '../data/presets';
import type { CopyBundle } from '../data/i18n';
import { makePreviewKey, type VoicePreviewController } from '../hooks/useVoicePreview';
import type { DialectId, PrebuiltVoiceName, TtsEngine, UiLanguage } from '../types/voice';

interface VoiceDirectorPanelProps {
  copy: CopyBundle;
  lang: UiLanguage;
  voiceId: PrebuiltVoiceName;
  emotionId: string;
  dialectId: DialectId;
  energy: number;
  pace: number;
  customDirection: string;
  engine: TtsEngine;
  preview: VoicePreviewController;
  onVoiceChange: (voice: PrebuiltVoiceName) => void;
  onEmotionChange: (emotionId: string) => void;
  onDialectChange: (dialectId: DialectId) => void;
  onEnergyChange: (energy: number) => void;
  onPaceChange: (pace: number) => void;
  onCustomDirectionChange: (val: string) => void;
  onEngineChange: (engine: TtsEngine) => void;
}

export function VoiceDirectorPanel({
  copy,
  lang,
  voiceId,
  emotionId,
  dialectId,
  energy,
  pace,
  customDirection,
  engine,
  preview,
  onVoiceChange,
  onEmotionChange,
  onDialectChange,
  onEnergyChange,
  onPaceChange,
  onCustomDirectionChange,
  onEngineChange,
}: VoiceDirectorPanelProps) {
  const activeEmotion = EMOTION_PRESETS.find((e) => e.id === emotionId);

  return (
    <aside
      aria-label={copy.voiceHeading}
      className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] flex flex-col gap-6"
    >
      {/* 1. Voice Talent Selection */}
      <div>
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="text-base font-semibold text-zinc-900">{copy.voiceHeading}</h2>
          <span className="text-xs text-zinc-500">
            {lang === 'pa' ? '5 ਆਵਾਜ਼ਾਂ · ਸੁਣ ਕੇ ਚੁਣੋ' : '5 voices · preview each'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label={copy.voiceHeading}>
          {VOICE_PERSONAS.map((voice) => {
            const selected = voice.id === voiceId;
            const key = makePreviewKey(voice.id, 'single');
            const isLoading = preview.loadingKey === key;
            const isPlaying = preview.playingKey === key;

            return (
              <div
                key={voice.id}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 transition-colors ${
                  selected
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-zinc-50/70 text-zinc-900 border-zinc-200/80 hover:border-zinc-300 hover:bg-zinc-50'
                }`}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onVoiceChange(voice.id)}
                  className="flex-1 min-w-0 text-left py-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] rounded-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">
                      {lang === 'pa' ? voice.namePa : voice.nameEn}
                    </span>
                    <span
                      className={`text-xs whitespace-nowrap shrink-0 ${
                        selected ? 'text-zinc-300' : 'text-zinc-500'
                      }`}
                    >
                      {lang === 'pa' ? voice.genderPa : voice.genderEn}
                    </span>
                  </div>
                  <p
                    className={`text-xs mt-0.5 truncate ${
                      selected ? 'text-zinc-300' : 'text-zinc-500'
                    }`}
                  >
                    {lang === 'pa'
                      ? `${voice.timbrePa} · ${voice.bestForPa}`
                      : `${voice.timbreEn} · ${voice.bestForEn}`}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => void preview.togglePreview(voice.id, 'single')}
                  aria-label={
                    lang === 'pa'
                      ? `${voice.namePa} ਦੀ ਆਵਾਜ਼ ਸੁਣੋ`
                      : `Preview ${voice.nameEn} voice`
                  }
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] ${
                    isPlaying
                      ? 'bg-[#C2410C] text-white'
                      : selected
                        ? 'bg-zinc-800 text-white hover:bg-zinc-700'
                        : 'bg-white border border-zinc-200 text-zinc-800 hover:border-zinc-900'
                  }`}
                >
                  {isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : isPlaying ? (
                    <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isLoading
                      ? lang === 'pa'
                        ? 'ਲੋਡ...'
                        : 'Wait'
                      : isPlaying
                        ? lang === 'pa'
                          ? 'ਰੋਕੋ'
                          : 'Stop'
                        : lang === 'pa'
                          ? 'ਸੁਣੋ'
                          : 'Play'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Emotion & Expressive Delivery Style */}
      <div className="pt-5 border-t border-zinc-100">
        <h2 className="text-base font-semibold text-zinc-900 mb-3">{copy.emotionHeading}</h2>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={copy.emotionHeading}>
          {EMOTION_PRESETS.map((emotion) => {
            const active = emotion.id === emotionId;
            return (
              <button
                key={emotion.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onEmotionChange(emotion.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
                  active
                    ? 'bg-[#C2410C] text-white border-[#C2410C]'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400 hover:text-zinc-950'
                }`}
              >
                {lang === 'pa' ? emotion.labelPa : emotion.labelEn}
              </button>
            );
          })}
        </div>
        {activeEmotion ? (
          <p className="text-xs text-zinc-500 mt-2.5 leading-relaxed">
            {lang === 'pa' ? activeEmotion.summaryPa : activeEmotion.summaryEn}
          </p>
        ) : null}
      </div>

      {/* 3. Dialect + Energy + Pace Controls */}
      <div className="pt-5 border-t border-zinc-100 flex flex-col gap-4">
        <div>
          <label
            htmlFor="dialect-select"
            className="block text-xs font-semibold text-zinc-700 mb-1.5"
          >
            {copy.dialectLabel}
          </label>
          <select
            id="dialect-select"
            value={dialectId}
            onChange={(e) => onDialectChange(e.target.value as DialectId)}
            className="w-full px-3 py-2 text-sm text-zinc-900 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900 focus:bg-white transition-colors"
          >
            {DIALECT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {lang === 'pa' ? opt.labelPa : opt.labelEn}
              </option>
            ))}
          </select>
        </div>

        {/* Vocal Energy Slider */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="energy-slider" className="font-semibold text-zinc-700">
              {copy.energyLabel}
            </label>
            <span className="font-mono tabular-nums text-zinc-600">
              {energy}% ·{' '}
              {energy >= 75
                ? copy.energyHigh
                : energy >= 45
                  ? copy.energyBalanced
                  : copy.energyCalm}
            </span>
          </div>
          <input
            id="energy-slider"
            type="range"
            min={15}
            max={100}
            step={1}
            value={energy}
            onChange={(e) => onEnergyChange(Number(e.target.value))}
            className="w-full studio-slider"
          />
        </div>

        {/* Speaking Pace Slider */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="pace-slider" className="font-semibold text-zinc-700">
              {copy.paceLabel}
            </label>
            <span className="font-mono tabular-nums text-zinc-600">
              {pace.toFixed(2)}x ·{' '}
              {pace >= 1.15 ? copy.paceFast : pace >= 0.95 ? copy.paceNatural : copy.paceSlow}
            </span>
          </div>
          <input
            id="pace-slider"
            type="range"
            min={0.8}
            max={1.3}
            step={0.05}
            value={pace}
            onChange={(e) => onPaceChange(Number(e.target.value))}
            className="w-full studio-slider"
          />
        </div>

        {/* Custom Director Note */}
        <div>
          <label
            htmlFor="custom-direction"
            className="block text-xs font-semibold text-zinc-700 mb-1.5"
          >
            {copy.customDirectionLabel}
          </label>
          <input
            id="custom-direction"
            type="text"
            value={customDirection}
            onChange={(e) => onCustomDirectionChange(e.target.value)}
            placeholder={copy.customDirectionPlaceholder}
            className="w-full px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900 focus:bg-white transition-colors"
          />
        </div>

        {/* Engine Mode Switcher */}
        <div>
          <span className="block text-xs font-semibold text-zinc-700 mb-1.5">
            {copy.engineLabel}
          </span>
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-100 rounded-lg">
            <button
              type="button"
              onClick={() => onEngineChange('expressive')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                engine === 'expressive'
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {copy.engineExpressive}
            </button>
            <button
              type="button"
              onClick={() => onEngineChange('fast')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                engine === 'fast'
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {copy.engineFast}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
