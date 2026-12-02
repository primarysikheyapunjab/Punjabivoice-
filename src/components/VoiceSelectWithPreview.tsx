import { useState } from 'react';
import { Check, ChevronDown, Loader2, Square, Volume2 } from 'lucide-react';
import { VOICE_PERSONAS } from '../data/presets';
import { makePreviewKey, type VoicePreviewController } from '../hooks/useVoicePreview';
import type { PrebuiltVoiceName, UiLanguage } from '../types/voice';
import type { VoicePreviewRole } from '../utils/ttsHelpers';

interface VoiceSelectWithPreviewProps {
  lang: UiLanguage;
  label: string;
  value: PrebuiltVoiceName;
  role: VoicePreviewRole;
  accent?: 'dark' | 'brand';
  customStyle?: string;
  preview: VoicePreviewController;
  onChange: (voice: PrebuiltVoiceName) => void;
  defaultOpen?: boolean;
}

export function VoiceSelectWithPreview({
  lang,
  label,
  value,
  role,
  accent = 'dark',
  customStyle,
  preview,
  onChange,
  defaultOpen = false,
}: VoiceSelectWithPreviewProps) {
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);
  const selectedPersona = VOICE_PERSONAS.find((v) => v.id === value) ?? VOICE_PERSONAS[0];
  const activeKey = makePreviewKey(value, role);
  const activeLoading = preview.loadingKey === activeKey;
  const activePlaying = preview.playingKey === activeKey;

  const isBrand = accent === 'brand';

  return (
    <div className="flex flex-col gap-1.5">
      {/* Compact Selector Trigger + Instant Preview Button */}
      <div className="flex items-stretch gap-1.5">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label={
            lang === 'pa'
              ? `${label} ਆਵਾਜ਼ ਚੁਣੋ: ${selectedPersona.namePa}`
              : `Select ${label} voice: ${selectedPersona.nameEn}`
          }
          className="flex-1 min-w-0 min-h-[40px] px-3 py-2 text-left text-sm text-zinc-900 bg-zinc-50 hover:bg-white border border-zinc-200 hover:border-zinc-400 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        >
          <span className="font-medium truncate">
            {lang === 'pa' ? selectedPersona.namePa : selectedPersona.nameEn}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform ${
              isOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={() => void preview.togglePreview(value, role, customStyle)}
          aria-label={
            lang === 'pa'
              ? `${label} ਦੀ ਚੁਣੀ ਆਵਾਜ਼ ਸੁਣੋ`
              : `Preview selected ${label} voice`
          }
          title={lang === 'pa' ? 'ਆਵਾਜ਼ ਸੁਣ ਕੇ ਚੈੱਕ ਕਰੋ' : 'Listen to voice preview'}
          className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
            activePlaying
              ? isBrand
                ? 'bg-[#C2410C] text-white'
                : 'bg-zinc-900 text-white'
              : 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
          }`}
        >
          {activeLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : activePlaying ? (
            <Square className="w-3 h-3 fill-current" aria-hidden="true" />
          ) : (
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>
            {activeLoading
              ? lang === 'pa'
                ? 'ਲੋਡ...'
                : 'Loading'
              : activePlaying
                ? lang === 'pa'
                  ? 'ਰੋਕੋ'
                  : 'Stop'
                : lang === 'pa'
                  ? 'ਸੁਣੋ'
                  : 'Test'}
          </span>
        </button>
      </div>

      {/* Inline Expandable 5-Voice Audition List (Play button opposite every single voice name) */}
      {isOpen ? (
        <div
          role="listbox"
          aria-label={lang === 'pa' ? `${label} ਦੀਆਂ 5 ਆਵਾਜ਼ਾਂ` : `${label} 5 voices`}
          className="bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-100 overflow-hidden"
        >
          {VOICE_PERSONAS.map((voice) => {
            const selected = voice.id === value;
            const rowKey = makePreviewKey(voice.id, role);
            const rowLoading = preview.loadingKey === rowKey;
            const rowPlaying = preview.playingKey === rowKey;

            return (
              <div
                key={voice.id}
                className={`flex items-center justify-between gap-2 px-2.5 py-2 transition-colors ${
                  selected
                    ? isBrand
                      ? 'bg-[#FFF7ED]'
                      : 'bg-zinc-100/90'
                    : 'hover:bg-zinc-50'
                }`}
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(voice.id);
                  }}
                  className="flex-1 min-w-0 text-left py-1 px-1 rounded-md flex items-center gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                >
                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      selected
                        ? isBrand
                          ? 'bg-[#C2410C] border-[#C2410C] text-white'
                          : 'bg-zinc-900 border-zinc-900 text-white'
                        : 'border-zinc-300 bg-white'
                    }`}
                    aria-hidden="true"
                  >
                    {selected ? <Check className="w-2.5 h-2.5" /> : null}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-semibold truncate ${
                        selected
                          ? isBrand
                            ? 'text-[#9A3412]'
                            : 'text-zinc-950'
                          : 'text-zinc-800'
                      }`}
                    >
                      {lang === 'pa' ? voice.namePa : voice.nameEn}
                    </p>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {lang === 'pa'
                        ? `${voice.genderPa} · ${voice.timbrePa}`
                        : `${voice.genderEn} · ${voice.timbreEn}`}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void preview.togglePreview(voice.id, role, customStyle)}
                  aria-label={
                    lang === 'pa'
                      ? `${label} ਲਈ ${voice.namePa} ਦੀ ਆਵਾਜ਼ ਸੁਣੋ`
                      : `Preview ${voice.nameEn} for ${label}`
                  }
                  className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
                    rowPlaying
                      ? isBrand
                        ? 'bg-[#C2410C] text-white'
                        : 'bg-zinc-900 text-white'
                      : 'bg-white border border-zinc-200 text-zinc-800 hover:border-zinc-900'
                  }`}
                >
                  {rowLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : rowPlaying ? (
                    <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {rowLoading
                      ? lang === 'pa'
                        ? 'ਲੋਡ...'
                        : 'Wait'
                      : rowPlaying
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
      ) : null}
    </div>
  );
}
