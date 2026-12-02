import { Download, FileText, Play, Trash2 } from 'lucide-react';
import type { CopyBundle } from '../data/i18n';
import type { GeneratedTake, UiLanguage } from '../types/voice';
import { formatTimecode } from '../utils/ttsHelpers';

interface TakesHistoryProps {
  takes: GeneratedTake[];
  activeTakeId: string | null;
  copy: CopyBundle;
  lang: UiLanguage;
  onSelectTake: (take: GeneratedTake) => void;
  onLoadScript: (take: GeneratedTake) => void;
  onDeleteTake: (takeId: string) => void;
}

export function TakesHistory({
  takes,
  activeTakeId,
  copy,
  lang,
  onSelectTake,
  onLoadScript,
  onDeleteTake,
}: TakesHistoryProps) {
  const handleDownload = (take: GeneratedTake) => {
    const safeName = take.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 36);
    const link = document.createElement('a');
    link.href = take.audioUrl;
    link.download = `${safeName || 'bolivoice_punjabi'}.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <section
      id="library"
      aria-label={copy.libraryHeading}
      className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
    >
      <div className="flex items-baseline justify-between gap-4 mb-4">
        <h2 className="text-lg font-semibold text-zinc-900">{copy.libraryHeading}</h2>
        <span className="text-xs font-mono tabular-nums text-zinc-500">
          {takes.length} {lang === 'pa' ? 'ਆਵਾਜ਼ਾਂ' : takes.length === 1 ? 'take' : 'takes'}
        </span>
      </div>

      {takes.length === 0 ? (
        <div className="py-8 border-t border-zinc-100 text-center">
          <p className="text-sm font-medium text-zinc-800">{copy.libraryEmptyTitle}</p>
          <p className="text-xs text-zinc-500 mt-1">{copy.libraryEmptyHint}</p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-100 border-t border-zinc-100" data-testid="takes-list">
          {takes.map((take) => {
            const isActive = take.id === activeTakeId;
            return (
              <div
                key={take.id}
                className={`py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  isActive ? 'bg-zinc-50/90 -mx-3 px-3 rounded-xl' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-medium text-zinc-900">
                    <span className="truncate">{take.scriptPreview}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 mt-1">
                    <span className="text-zinc-700 font-medium">{take.voiceLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{take.emotionLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {take.durationSec > 0 ? formatTimecode(take.durationSec) : '--:--'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectTake(take)}
                    aria-label={`${lang === 'pa' ? 'ਸੁਣੋ' : 'Play'} ${take.title}`}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-[#C2410C] text-white'
                        : 'bg-zinc-900 text-white hover:bg-zinc-800'
                    }`}
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    {lang === 'pa' ? 'ਸੁਣੋ' : 'Play'}
                  </button>

                  {take.mode === 'single' ? (
                    <button
                      type="button"
                      onClick={() => onLoadScript(take)}
                      aria-label={`${copy.loadScript} ${take.title}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      {copy.loadScript}
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => handleDownload(take)}
                    aria-label={`${copy.downloadWav} ${take.title}`}
                    className="p-1.5 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 rounded-lg transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteTake(take.id)}
                    aria-label={`${copy.deleteTake} ${take.title}`}
                    className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-zinc-100 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
