import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { CopyBundle } from '../data/i18n';
import type { GeneratedTake, UiLanguage } from '../types/voice';
import { formatTimecode } from '../utils/ttsHelpers';

interface AudioWaveformPlayerProps {
  take: GeneratedTake | null;
  copy: CopyBundle;
  lang: UiLanguage;
  isGenerating: boolean;
  onDurationResolved?: (takeId: string, durationSec: number) => void;
}

const SPEED_OPTIONS = [0.85, 1, 1.15, 1.3];

export function AudioWaveformPlayer({
  take,
  copy,
  lang,
  isGenerating,
  onDurationResolved,
}: AudioWaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [peaks, setPeaks] = useState<number[]>([]);

  // Decode real audio peaks from the generated WAV blob URL
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(take?.durationSec ?? 0);

    if (!take?.audioUrl) {
      setPeaks([]);
      return;
    }

    let cancelled = false;
    const decodePeaks = async () => {
      try {
        const res = await fetch(take.audioUrl);
        const arrayBuf = await res.arrayBuffer();
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        if (cancelled) {
          void ctx.close();
          return;
        }
        const channelData = decoded.getChannelData(0);
        const bars = 72;
        const step = Math.max(1, Math.floor(channelData.length / bars));
        const computed: number[] = [];
        let maxPeak = 0.01;
        for (let i = 0; i < bars; i++) {
          let sum = 0;
          const start = i * step;
          const end = Math.min(channelData.length, start + step);
          for (let j = start; j < end; j++) {
            const abs = Math.abs(channelData[j]);
            if (abs > sum) sum = abs;
          }
          computed.push(sum);
          if (sum > maxPeak) maxPeak = sum;
        }
        const normalized = computed.map((p) => Math.max(0.12, p / maxPeak));
        setPeaks(normalized);
        setDuration(decoded.duration);
        onDurationResolved?.(take.id, decoded.duration);
        void ctx.close();
      } catch {
        // Fallback deterministic bars if AudioContext decoding is unavailable
        if (!cancelled) {
          setPeaks(Array.from({ length: 72 }, (_, i) => 0.25 + 0.55 * Math.abs(Math.sin(i * 0.45))));
        }
      }
    };

    void decodePeaks();
    return () => {
      cancelled = true;
    };
  }, [take?.id, take?.audioUrl]);

  // Draw crisp studio waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(200, Math.floor(rect.width));
    const height = Math.max(48, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const barCount = peaks.length || 72;
    const gap = 3;
    const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);
    const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
    const playedBars = Math.floor(progress * barCount);

    for (let i = 0; i < barCount; i++) {
      const amp = peaks[i] ?? 0.16;
      const barH = Math.max(4, amp * (height - 10));
      const x = i * (barWidth + gap);
      const y = (height - barH) / 2;

      if (i < playedBars) {
        ctx.fillStyle = '#C2410C';
      } else if (i === playedBars && isPlaying) {
        ctx.fillStyle = '#18181B';
      } else {
        ctx.fillStyle = take ? '#D4D4D8' : '#E4E4E7';
      }

      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barH, 2);
      ctx.fill();
    }
  }, [peaks, currentTime, duration, isPlaying, take]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
  }, [playbackRate, take?.id]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = isMuted;
  }, [isMuted]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !take) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleRestart = () => {
    const audio = audioRef.current;
    if (!audio || !take) return;
    audio.currentTime = 0;
    setCurrentTime(0);
  };

  const handleSeekClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const audio = audioRef.current;
    const canvas = canvasRef.current;
    if (!audio || !canvas || !duration || !take) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(ratio * duration);
  };

  const handleDownload = () => {
    if (!take) return;
    const safeName = take.title
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .slice(0, 36);
    const link = document.createElement('a');
    link.href = take.audioUrl;
    link.download = `${safeName || 'bolivoice_punjabi'}.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <section
      aria-label={copy.playerHeading}
      className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">{copy.playerHeading}</h2>
          {take ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 mt-0.5">
              <span className="font-medium text-zinc-800">{take.voiceLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{take.emotionLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">WAV 24kHz</span>
            </div>
          ) : null}
        </div>

        {take ? (
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {copy.downloadWav}
          </button>
        ) : null}
      </div>

      {isGenerating ? (
        <div
          role="status"
          aria-live="polite"
          className="py-8 flex flex-col items-center justify-center text-center border-t border-zinc-100"
        >
          <div className="w-full max-w-md h-12 flex items-center justify-center gap-1.5 mb-3">
            {Array.from({ length: 18 }).map((_, idx) => (
              <span
                key={idx}
                className="w-1 rounded-full bg-zinc-900/75 animate-pulse"
                style={{
                  height: `${14 + ((idx * 17) % 28)}px`,
                  animationDelay: `${idx * 65}ms`,
                }}
              />
            ))}
          </div>
          <p className="text-sm font-medium text-zinc-800">{copy.generatingButton}</p>
          <p className="text-xs text-zinc-500 mt-1">
            {lang === 'pa'
              ? 'ਹਾਵ-ਭਾਵ, ਸਾਹ ਅਤੇ ਪੰਜਾਬੀ ਲਹਿਜ਼ਾ ਤਿਆਰ ਕੀਤਾ ਜਾ ਰਿਹਾ ਹੈ...'
              : 'Synthesizing natural Punjabi prosody, breath, and vocal emotion...'}
          </p>
        </div>
      ) : take ? (
        <div className="pt-4 border-t border-zinc-100">
          <audio
            ref={audioRef}
            src={take.audioUrl}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) {
                setDuration(d);
                onDurationResolved?.(take.id, d);
              }
            }}
            onEnded={() => setIsPlaying(false)}
            onPause={() => setIsPlaying(false)}
            onPlay={() => setIsPlaying(true)}
            preload="metadata"
          />

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={
                isPlaying
                  ? lang === 'pa'
                    ? 'ਆਵਾਜ਼ ਰੋਕੋ'
                    : 'Pause voiceover'
                  : lang === 'pa'
                    ? 'ਆਵਾਜ਼ ਸੁਣੋ'
                    : 'Play voiceover'
              }
              className="w-12 h-12 rounded-full bg-zinc-900 text-white hover:bg-[#C2410C] transition-colors flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Play className="w-5 h-5 ml-0.5" aria-hidden="true" />
              )}
            </button>

            <div className="flex-1 min-w-0">
              <canvas
                ref={canvasRef}
                data-testid="audio-waveform"
                onClick={handleSeekClick}
                aria-label={lang === 'pa' ? 'ਆਵਾਜ਼ ਵੇਵਫਾਰਮ ਟਾਈਮਲਾਈਨ' : 'Audio waveform timeline'}
                className="w-full h-14 cursor-pointer block"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-600">
            <div className="flex items-center gap-3">
              <span className="font-mono tabular-nums text-zinc-900 font-medium">
                {formatTimecode(currentTime)}
              </span>
              <span className="text-zinc-300">/</span>
              <span className="font-mono tabular-nums text-zinc-500">
                {formatTimecode(duration)}
              </span>

              <button
                type="button"
                onClick={handleRestart}
                aria-label={lang === 'pa' ? 'ਸ਼ੁਰੂ ਤੋਂ ਸੁਣੋ' : 'Restart playback'}
                className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={
                  isMuted
                    ? lang === 'pa'
                      ? 'ਆਵਾਜ਼ ਚਾਲੂ ਕਰੋ'
                      : 'Unmute audio'
                    : lang === 'pa'
                      ? 'ਆਵਾਜ਼ ਬੰਦ ਕਰੋ'
                      : 'Mute audio'
                }
                className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500 mr-1">{copy.playbackSpeed}</span>
              <div className="inline-flex items-center p-0.5 bg-zinc-100 rounded-lg">
                {SPEED_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setPlaybackRate(rate)}
                    className={`px-2 py-1 text-xs font-mono tabular-nums rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      playbackRate === rate
                        ? 'bg-white text-zinc-950 font-medium shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="py-7 border-t border-zinc-100 text-center">
          <p className="text-sm font-medium text-zinc-800">{copy.playerEmptyTitle}</p>
          <p className="text-xs text-zinc-500 mt-1 max-w-md mx-auto leading-relaxed">
            {copy.playerEmptyHint}
          </p>
        </div>
      )}
    </section>
  );
}
