import { Headphones } from 'lucide-react';
import type { CopyBundle } from '../data/i18n';
import type { StudioMode, UiLanguage } from '../types/voice';

interface StudioHeaderProps {
  copy: CopyBundle;
  lang: UiLanguage;
  mode: StudioMode;
  takesCount: number;
  onToggleLanguage: () => void;
  onSelectMode: (mode: StudioMode) => void;
  onJumpToSection: (sectionId: string) => void;
}

export function StudioHeader({
  copy,
  lang,
  mode,
  takesCount,
  onToggleLanguage,
  onSelectMode,
  onJumpToSection,
}: StudioHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#FAFAF9]/92 backdrop-blur-sm border-b border-zinc-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand mark inspired by MiloVoice editorial minimalism */}
        <a
          href="#studio"
          onClick={(e) => {
            e.preventDefault();
            onJumpToSection('studio');
          }}
          className="flex items-center gap-2.5 text-zinc-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900 rounded-md"
        >
          <span className="w-8 h-8 rounded-lg bg-zinc-900 text-white flex items-center justify-center shrink-0">
            <Headphones className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="font-editorial text-xl font-bold tracking-tight">
            {copy.brandName}
          </span>
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label={lang === 'pa' ? 'ਮੁੱਖ ਨੇਵੀਗੇਸ਼ਨ' : 'Primary navigation'}
          className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600"
        >
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              onSelectMode('single');
              onJumpToSection('studio');
            }}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              mode === 'single'
                ? 'text-zinc-950 border-zinc-900'
                : 'border-transparent hover:text-zinc-950'
            }`}
          >
            {copy.navStudio}
          </a>
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              onSelectMode('dialogue');
              onJumpToSection('studio');
            }}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              mode === 'dialogue'
                ? 'text-zinc-950 border-zinc-900'
                : 'border-transparent hover:text-zinc-950'
            }`}
          >
            {copy.navDialogue}
          </a>
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              onSelectMode('matter');
              onJumpToSection('studio');
            }}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              mode === 'matter'
                ? 'text-zinc-950 border-zinc-900'
                : 'border-transparent hover:text-zinc-950'
            }`}
          >
            {copy.navMatter}
          </a>
          <a
            href="#samples"
            onClick={(e) => {
              e.preventDefault();
              onJumpToSection('samples');
            }}
            className="py-1 border-b-2 border-transparent hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0"
          >
            {copy.navSamples}
          </a>
          <a
            href="#library"
            onClick={(e) => {
              e.preventDefault();
              onJumpToSection('library');
            }}
            className="py-1 border-b-2 border-transparent hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0"
          >
            {copy.navLibrary}
            {takesCount > 0 ? (
              <span className="ml-1.5 font-mono text-xs text-zinc-500 tabular-nums">
                ({takesCount})
              </span>
            ) : null}
          </a>
        </nav>

        {/* Zone 3: Single primary header action (Language Switcher) */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label={lang === 'pa' ? 'Switch interface to English' : 'ਇੰਟਰਫੇਸ ਪੰਜਾਬੀ ਵਿੱਚ ਬਦਲੋ'}
            className="px-4 py-2 text-xs font-semibold text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            {lang === 'pa' ? 'English' : 'ਪੰਜਾਬੀ'}
          </button>
        </div>
      </div>
    </header>
  );
}
