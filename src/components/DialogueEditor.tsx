import { useMemo, useRef, useState } from 'react';
import { Loader2, Plus, Trash2, Users } from 'lucide-react';
import { DIALOGUE_SAMPLES } from '../data/presets';
import type { CopyBundle } from '../data/i18n';
import type { VoicePreviewController } from '../hooks/useVoicePreview';
import type { DialogueTurn, PrebuiltVoiceName, UiLanguage } from '../types/voice';
import {
  isStudentSpeakerName,
  isTeacherSpeakerName,
  parseDialogueScript,
  serializeDialogueTurns,
  type VoicePreviewRole,
} from '../utils/ttsHelpers';
import { VoiceSelectWithPreview } from './VoiceSelectWithPreview';

export type DialogueInputStyle = 'script' | 'boxes';

interface DialogueEditorProps {
  copy: CopyBundle;
  lang: UiLanguage;
  speakerAName: string;
  speakerBName: string;
  speakerAVoice: PrebuiltVoiceName;
  speakerBVoice: PrebuiltVoiceName;
  speakerAStyle: string;
  speakerBStyle: string;
  turns: DialogueTurn[];
  rawScript: string;
  isGenerating: boolean;
  generationProgress?: string | null;
  preview: VoicePreviewController;
  onSpeakerANameChange: (v: string) => void;
  onSpeakerBNameChange: (v: string) => void;
  onSpeakerAVoiceChange: (v: PrebuiltVoiceName) => void;
  onSpeakerBVoiceChange: (v: PrebuiltVoiceName) => void;
  onSpeakerAStyleChange: (v: string) => void;
  onSpeakerBStyleChange: (v: string) => void;
  onRawScriptChange: (nextScript: string) => void;
  onUpdateTurn: (id: string, patch: Partial<DialogueTurn>) => void;
  onAddTurn: () => void;
  onRemoveTurn: (id: string) => void;
  onSyncFromBoxes: () => void;
  onLoadDialogueSample: (sampleId: string) => void;
  onGenerateDialogue: () => void;
}

function resolveRoleForSpeaker(name: string, fallback: VoicePreviewRole): VoicePreviewRole {
  if (isStudentSpeakerName(name)) return 'student';
  if (isTeacherSpeakerName(name)) return 'teacher';
  return fallback;
}

export function DialogueEditor({
  copy,
  lang,
  speakerAName,
  speakerBName,
  speakerAVoice,
  speakerBVoice,
  speakerAStyle,
  speakerBStyle,
  turns,
  rawScript,
  isGenerating,
  generationProgress,
  preview,
  onSpeakerANameChange,
  onSpeakerBNameChange,
  onSpeakerAVoiceChange,
  onSpeakerBVoiceChange,
  onSpeakerAStyleChange,
  onSpeakerBStyleChange,
  onRawScriptChange,
  onUpdateTurn,
  onAddTurn,
  onRemoveTurn,
  onSyncFromBoxes,
  onLoadDialogueSample,
  onGenerateDialogue,
}: DialogueEditorProps) {
  const [inputStyle, setInputStyle] = useState<DialogueInputStyle>('script');
  const scriptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const roleA = resolveRoleForSpeaker(speakerAName, 'teacher');
  const roleB = resolveRoleForSpeaker(speakerBName, 'student');

  const parsedPreview = useMemo(
    () => parseDialogueScript(rawScript, speakerAName, speakerBName),
    [rawScript, speakerAName, speakerBName]
  );

  const handleSwitchInputStyle = (next: DialogueInputStyle) => {
    if (next === inputStyle) return;
    if (next === 'script') {
      // Rebuild single script box from any edits made in line-by-line mode
      const serialized = serializeDialogueTurns(turns, speakerAName, speakerBName);
      onRawScriptChange(serialized);
    } else {
      onSyncFromBoxes();
    }
    setInputStyle(next);
  };

  const insertTokenAtCursor = (token: string, onNewLine = false) => {
    const el = scriptTextareaRef.current;
    if (!el) {
      const prefix = rawScript.trim() ? (onNewLine ? '\n\n' : ' ') : '';
      onRawScriptChange(`${rawScript}${prefix}${token}`);
      return;
    }
    const start = el.selectionStart ?? rawScript.length;
    const end = el.selectionEnd ?? rawScript.length;
    const before = rawScript.slice(0, start);
    const after = rawScript.slice(end);

    let insertion = token;
    if (onNewLine) {
      const needsDoubleBreak = before.length > 0 && !before.endsWith('\n\n');
      const needsSingleBreak = before.endsWith('\n') && !before.endsWith('\n\n');
      const lead = needsSingleBreak ? '\n' : needsDoubleBreak ? '\n\n' : '';
      insertion = `${lead}${token} `;
    } else {
      const leadSpace = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
      const trailSpace = after.length > 0 && !/^\s/.test(after) ? ' ' : '';
      insertion = `${leadSpace}${token}${trailSpace}`;
    }

    const updated = `${before}${insertion}${after}`;
    onRawScriptChange(updated);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + insertion.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const speakerALabel = speakerAName.trim() || copy.speakerALabel;
  const speakerBLabel = speakerBName.trim() || copy.speakerBLabel;

  return (
    <div className="flex flex-col gap-5">
      {/* Header + Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-zinc-700" aria-hidden="true" />
          <h2 className="text-base font-semibold text-zinc-900">{copy.dialogueHeading}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {DIALOGUE_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onLoadDialogueSample(sample.id)}
              className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              {lang === 'pa' ? sample.titlePa : sample.titleEn}
            </button>
          ))}
        </div>
      </div>

      {/* Two-speaker voice setup row with per-voice preview buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-zinc-100">
        {/* Speaker A */}
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-900">{copy.speakerALabel}</span>
            <span className="text-[11px] text-zinc-500">
              {lang === 'pa' ? 'ਆਵਾਜ਼ ਸੁਣ ਕੇ ਚੁਣੋ' : 'Preview & pick voice'}
            </span>
          </div>
          <input
            type="text"
            value={speakerAName}
            onChange={(e) => onSpeakerANameChange(e.target.value)}
            aria-label={`${copy.speakerALabel} ${copy.speakerNamePlaceholder}`}
            placeholder={copy.speakerNamePlaceholder}
            className="w-full px-3 py-2 text-sm text-zinc-900 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900 focus:bg-white"
          />
          <VoiceSelectWithPreview
            lang={lang}
            label={speakerALabel}
            value={speakerAVoice}
            role={roleA}
            accent="dark"
            customStyle={speakerAStyle}
            preview={preview}
            onChange={onSpeakerAVoiceChange}
          />
          <input
            type="text"
            value={speakerAStyle}
            onChange={(e) => onSpeakerAStyleChange(e.target.value)}
            aria-label={`${copy.speakerALabel} style`}
            placeholder={copy.speakerStylePlaceholder}
            className="px-3 py-1.5 text-xs text-zinc-800 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900 focus:bg-white"
          />
        </div>

        {/* Speaker B */}
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-[#C2410C]">{copy.speakerBLabel}</span>
            <span className="text-[11px] text-zinc-500">
              {lang === 'pa' ? 'ਆਵਾਜ਼ ਸੁਣ ਕੇ ਚੁਣੋ' : 'Preview & pick voice'}
            </span>
          </div>
          <input
            type="text"
            value={speakerBName}
            onChange={(e) => onSpeakerBNameChange(e.target.value)}
            aria-label={`${copy.speakerBLabel} ${copy.speakerNamePlaceholder}`}
            placeholder={copy.speakerNamePlaceholder}
            className="w-full px-3 py-2 text-sm text-zinc-900 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900 focus:bg-white"
          />
          <VoiceSelectWithPreview
            lang={lang}
            label={speakerBLabel}
            value={speakerBVoice}
            role={roleB}
            accent="brand"
            customStyle={speakerBStyle}
            preview={preview}
            onChange={onSpeakerBVoiceChange}
          />
          <input
            type="text"
            value={speakerBStyle}
            onChange={(e) => onSpeakerBStyleChange(e.target.value)}
            aria-label={`${copy.speakerBLabel} style`}
            placeholder={copy.speakerStylePlaceholder}
            className="px-3 py-1.5 text-xs text-zinc-800 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900 focus:bg-white"
          />
        </div>
      </div>

      {/* Input Style Switcher: Single Smart Script Box vs Line-by-Line Boxes */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-100">
        <div
          role="tablist"
          aria-label={lang === 'pa' ? 'ਸੰਵਾਦ ਲਿਖਣ ਦਾ ਤਰੀਕਾ' : 'Dialogue editor style'}
          className="inline-flex items-center p-0.5 bg-zinc-100 rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inputStyle === 'script'}
            onClick={() => handleSwitchInputStyle('script')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              inputStyle === 'script'
                ? 'bg-white text-zinc-950 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {copy.dialogueSmartScript}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputStyle === 'boxes'}
            onClick={() => handleSwitchInputStyle('boxes')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              inputStyle === 'boxes'
                ? 'bg-white text-zinc-950 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {copy.dialogueLineByLine}
          </button>
        </div>

        {/* Live Auto-Detected Speaker Summary (Clean unboxed metadata) */}
        <div
          data-testid="parsed-dialogue-summary"
          className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 tabular-nums"
        >
          <span className="font-medium text-zinc-900">
            {parsedPreview.detectedSpeakerA}: {parsedPreview.speakerACount}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-[#C2410C]">
            {parsedPreview.detectedSpeakerB}: {parsedPreview.speakerBCount}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {parsedPreview.turns.length} {lang === 'pa' ? 'ਬੋਲ ਪਛਾਣੇ ਗਏ' : 'turns detected'}
          </span>
        </div>
      </div>

      {inputStyle === 'script' ? (
        <div className="flex flex-col gap-3">
          <textarea
            ref={scriptTextareaRef}
            id="smart-dialogue-script"
            rows={10}
            value={rawScript}
            onChange={(e) => onRawScriptChange(e.target.value)}
            aria-label={copy.dialogueSmartScript}
            placeholder={copy.dialogueScriptPlaceholder}
            className="w-full px-4 py-3 text-sm sm:text-base leading-[1.72] text-zinc-950 placeholder:text-zinc-400 bg-zinc-50/80 border border-zinc-200 rounded-xl resize-y focus:outline-none focus:border-zinc-900 focus:bg-white transition-colors"
          />

          {/* Quick Speaker & Vocal Command Insert Bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-zinc-500 mr-1">
              {copy.dialogueInsertSpeaker}
            </span>
            <button
              type="button"
              onClick={() => insertTokenAtCursor(`[${speakerALabel}]:`, true)}
              className="px-2.5 py-1 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              + [{speakerALabel}]:
            </button>
            <button
              type="button"
              onClick={() => insertTokenAtCursor(`[${speakerBLabel}]:`, true)}
              className="px-2.5 py-1 text-xs font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              + [{speakerBLabel}]:
            </button>
            <button
              type="button"
              onClick={() =>
                insertTokenAtCursor(
                  `[${speakerALabel} | ${lang === 'pa' ? 'ਜੋਸ਼ ਨਾਲ' : 'energetic'}]:`,
                  true
                )
              }
              className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              + [{lang === 'pa' ? 'ਬੁਲਾਰਾ | ਹਾਵ-ਭਾਵ' : 'Speaker | Emotion'}]:
            </button>
            <button
              type="button"
              onClick={() => insertTokenAtCursor('<breath>')}
              className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              + &lt;breath&gt;
            </button>
            <button
              type="button"
              onClick={() => insertTokenAtCursor('<laugh>')}
              className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              + &lt;laugh&gt;
            </button>
            <button
              type="button"
              onClick={() => insertTokenAtCursor('|ਹਾਂਜੀ|')}
              className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              + |ਹਾਂਜੀ|
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3" data-testid="dialogue-turns">
          {turns.map((turn, idx) => {
            const isA = turn.speakerSlot === 'A';
            return (
              <div key={turn.id} className="flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => onUpdateTurn(turn.id, { speakerSlot: isA ? 'B' : 'A' })}
                  aria-label={
                    lang === 'pa'
                      ? `ਲਾਈਨ ${idx + 1} ਦਾ ਬੁਲਾਰਾ ਬਦਲੋ`
                      : `Switch speaker for line ${idx + 1}`
                  }
                  className={`mt-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer min-w-[82px] text-center ${
                    isA
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-[#C2410C] text-white border-[#C2410C]'
                  }`}
                >
                  {isA ? speakerALabel : speakerBLabel}
                </button>

                <textarea
                  rows={2}
                  value={turn.text}
                  onChange={(e) => onUpdateTurn(turn.id, { text: e.target.value })}
                  aria-label={lang === 'pa' ? `ਸੰਵਾਦ ਲਾਈਨ ${idx + 1}` : `Dialogue line ${idx + 1}`}
                  placeholder={copy.dialogueTurnPlaceholder}
                  className="flex-1 px-3.5 py-2 text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 bg-zinc-50 border border-zinc-200 rounded-xl resize-y focus:outline-none focus:border-zinc-900 focus:bg-white"
                />

                <button
                  type="button"
                  onClick={() => onRemoveTurn(turn.id)}
                  disabled={turns.length <= 2}
                  aria-label={lang === 'pa' ? `ਲਾਈਨ ${idx + 1} ਹਟਾਓ` : `Remove line ${idx + 1}`}
                  className="mt-1.5 p-2 text-zinc-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed rounded-lg hover:bg-zinc-100 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-100">
        {inputStyle === 'boxes' ? (
          <button
            type="button"
            onClick={onAddTurn}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-800 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            {copy.addLine}
          </button>
        ) : (
          <p className="text-xs text-zinc-500">
            {lang === 'pa'
              ? 'ਸਿਸਟਮ ਆਪਣੇ ਆਪ [ਬੁਲਾਰਾ]: ਜਾਂ ਬੁਲਾਰਾ: ਤੋਂ ਦੋਵਾਂ ਦੀਆਂ ਆਵਾਜ਼ਾਂ ਵੱਖ ਕਰ ਲੈਂਦਾ ਹੈ।'
              : 'Automatically assigns each speaker from [Name]: or Name: tags in one box.'}
          </p>
        )}

        <button
          type="button"
          onClick={onGenerateDialogue}
          disabled={isGenerating}
          className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        >
          {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
          {isGenerating
            ? generationProgress || copy.generatingButton
            : copy.generateDialogueButton}
        </button>
      </div>
    </div>
  );
}
