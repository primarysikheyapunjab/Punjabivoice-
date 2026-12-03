import { useEffect, useRef, useState } from 'react';
import { Download, Music, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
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

type BgMusicPresetId = 'none' | 'violin' | 'veena' | 'harmonium-tabla';

interface BgMusicPreset {
  id: BgMusicPresetId;
  labelPa: string;
  labelEn: string;
}

const BG_MUSIC_PRESETS: BgMusicPreset[] = [
  { id: 'none', labelPa: 'ਕੋਈ ਨਹੀਂ (OFF)', labelEn: 'None (OFF)' },
  { id: 'violin', labelPa: 'ਵਾਇਲਨ / ਸਿਤਾਰ', labelEn: 'Violin & Strings' },
  { id: 'veena', labelPa: 'ਵੀਣਾ / ਤਾਨਪੁਰਾ', labelEn: 'Veena & Tanpura' },
  { id: 'harmonium-tabla', labelPa: 'ਹਾਰਮੋਨੀਅਮ ਤੇ ਤਬਲਾ', labelEn: 'Harmonium & Tabla' },
];

const SPEED_OPTIONS = [0.85, 1, 1.15, 1.3];

// Helper to synthesize lush ambient Indian instruments into an AudioBuffer
function renderAmbientMusicBuffer(
  ctx: BaseAudioContext,
  preset: Exclude<BgMusicPresetId, 'none'>,
  durationSec: number,
  sampleRate: number
): AudioBuffer {
  const totalSamples = Math.max(1, Math.ceil(durationSec * sampleRate));
  const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
  const data = buffer.getChannelData(0);

  // Sa = C#3 (138.59 Hz), Pa = G#3 (207.65 Hz), Sa' = C#4 (277.18 Hz), Ga = F4 (349.23 Hz), Ma = F#4 (369.99 Hz), Dha = A#4 (466.16 Hz)
  const sa = 138.59;
  const pa = 207.65;
  const saHigh = 277.18;
  const ga = 349.23;
  const ma = 369.99;
  const paHigh = 415.3;

  const fadeSamples = Math.min(Math.floor(sampleRate * 1.2), Math.floor(totalSamples * 0.25));

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;

    if (preset === 'violin') {
      // Emotional Raag Yaman/Bhairavi style slow melodic phrasing with gentle vibrato
      const vibrato = Math.sin(2 * Math.PI * 5.2 * t) * 1.8;
      const phrasePos = (t % 12) / 12;
      let leadFreq = paHigh;
      if (phrasePos < 0.25) leadFreq = paHigh;
      else if (phrasePos < 0.5) leadFreq = ma;
      else if (phrasePos < 0.75) leadFreq = ga;
      else leadFreq = saHigh;

      const f = leadFreq + vibrato;
      const bow = 0.65 + 0.35 * Math.sin(2 * Math.PI * 0.25 * t);
      const violinTone =
        0.55 * Math.sin(2 * Math.PI * f * t) +
        0.28 * Math.sin(2 * Math.PI * f * 2 * t) +
        0.12 * Math.sin(2 * Math.PI * f * 3 * t);
      const warmPad =
        0.35 * Math.sin(2 * Math.PI * sa * t) + 0.25 * Math.sin(2 * Math.PI * pa * t);

      sample = violinTone * bow * 0.55 + warmPad * 0.45;
    } else if (preset === 'veena') {
      // Serene Tanpura drone (Pa - Sa' - Sa' - Sa) + delicate plucked Veena harmonics
      const cycle = t % 4.0;
      const pluckEnv = (offset: number) => {
        const dt = (cycle - offset + 4.0) % 4.0;
        return Math.exp(-dt * 2.1);
      };
      const string1 = Math.sin(2 * Math.PI * pa * t) * pluckEnv(0.0);
      const string2 = Math.sin(2 * Math.PI * saHigh * t) * pluckEnv(1.0);
      const string3 = Math.sin(2 * Math.PI * saHigh * 1.002 * t) * pluckEnv(2.0);
      const string4 = Math.sin(2 * Math.PI * sa * t) * pluckEnv(3.0);

      // Gentle veena melody pluck every 6 seconds
      const vCycle = t % 6.0;
      const vNotes = [paHigh, ga, saHigh, pa];
      const vNote = vNotes[Math.floor(t / 6.0) % vNotes.length];
      const vEnv = Math.exp(-vCycle * 1.6);
      const veenaPluck =
        (0.6 * Math.sin(2 * Math.PI * vNote * t) + 0.3 * Math.sin(2 * Math.PI * vNote * 2 * t)) *
        vEnv;

      sample = (string1 + string2 + string3 + string4) * 0.28 + veenaPluck * 0.32;
    } else if (preset === 'harmonium-tabla') {
      // Warm Harmonium chord reed drone + soft Dadra/Keherwa Tabla pulse
      const reed =
        0.4 * Math.sin(2 * Math.PI * sa * t) +
        0.3 * Math.sin(2 * Math.PI * pa * t) +
        0.22 * Math.sin(2 * Math.PI * ga * t) +
        0.15 * Math.sin(2 * Math.PI * saHigh * t);
      const bellows = 0.8 + 0.2 * Math.sin(2 * Math.PI * 0.4 * t);

      // Soft 6-beat Dadra tabla rhythm (Dha - Dhin - Na | Dha - Tin - Na)
      const beatLen = 0.55;
      const beatIdx = Math.floor(t / beatLen) % 6;
      const beatPhase = t % beatLen;
      let tabla = 0;

      if (beatIdx === 0 || beatIdx === 3) {
        // Bass 'Dha' (Bayan + Dayan)
        const pitchDrop = 92 * Math.exp(-beatPhase * 14) + 68;
        tabla = Math.sin(2 * Math.PI * pitchDrop * beatPhase) * Math.exp(-beatPhase * 8) * 0.65;
      } else if (beatIdx === 1 || beatIdx === 4) {
        // Mid 'Dhin / Tin'
        tabla = Math.sin(2 * Math.PI * 207.65 * beatPhase) * Math.exp(-beatPhase * 11) * 0.35;
      } else {
        // Crisp 'Na'
        tabla = Math.sin(2 * Math.PI * 277.18 * beatPhase) * Math.exp(-beatPhase * 16) * 0.25;
      }

      sample = reed * bellows * 0.45 + tabla * 0.55;
    }

    // Smooth fade-in and fade-out at track edges
    let envelope = 1;
    if (fadeSamples > 0) {
      if (i < fadeSamples) envelope = i / fadeSamples;
      else if (i > totalSamples - fadeSamples) envelope = (totalSamples - i) / fadeSamples;
    }

    data[i] = Math.max(-0.95, Math.min(0.95, sample * envelope));
  }

  return buffer;
}

// Encode mono/stereo AudioBuffer to standard 16-bit PCM WAV Blob
function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = 1;
  const sampleRate = buffer.sampleRate;
  const channelData = buffer.getChannelData(0);
  const dataBytes = channelData.length * 2;
  const out = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(out);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < channelData.length; i++) {
    const s = Math.max(-1, Math.min(1, channelData[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([out], { type: 'audio/wav' });
}

export function AudioWaveformPlayer({
  take,
  copy,
  lang,
  isGenerating,
  onDurationResolved,
}: AudioWaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Live background music WebAudio refs
  const musicCtxRef = useRef<AudioContext | null>(null);
  const musicSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [peaks, setPeaks] = useState<number[]>([]);

  // Background Music Controls (Default: 'none' / OFF)
  const [bgMusicPreset, setBgMusicPreset] = useState<BgMusicPresetId>('none');
  const [bgMusicVolume, setBgMusicVolume] = useState<number>(0.16);
  const [isMixingDownload, setIsMixingDownload] = useState<boolean>(false);

  const stopLiveMusic = () => {
    if (musicSourceRef.current) {
      try {
        musicSourceRef.current.stop();
        musicSourceRef.current.disconnect();
      } catch {
        // already stopped
      }
      musicSourceRef.current = null;
    }
    if (musicCtxRef.current) {
      void musicCtxRef.current.close();
      musicCtxRef.current = null;
    }
    musicGainRef.current = null;
  };

  // Sync background music playback with voiceover play/pause & preset selection
  useEffect(() => {
    stopLiveMusic();
    if (!isPlaying || bgMusicPreset === 'none' || !take) {
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      musicCtxRef.current = ctx;

      const loopDuration = 24;
      const musicBuf = renderAmbientMusicBuffer(ctx, bgMusicPreset, loopDuration, ctx.sampleRate);

      const source = ctx.createBufferSource();
      source.buffer = musicBuf;
      source.loop = true;

      const gain = ctx.createGain();
      gain.gain.value = isMuted ? 0 : bgMusicVolume;

      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(0);

      musicSourceRef.current = source;
      musicGainRef.current = gain;
    } catch {
      // ignore WebAudio autoplay restriction
    }

    return () => {
      stopLiveMusic();
    };
  }, [isPlaying, bgMusicPreset, take?.id]);

  // Live update music volume without restarting loop
  useEffect(() => {
    if (musicGainRef.current && musicCtxRef.current) {
      musicGainRef.current.gain.setTargetAtTime(
        isMuted ? 0 : bgMusicVolume,
        musicCtxRef.current.currentTime,
        0.05
      );
    }
  }, [bgMusicVolume, isMuted]);

  // Decode real audio peaks from the generated WAV blob URL
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(take?.durationSec ?? 0);
    stopLiveMusic();

    if (!take?.audioUrl) {
      setPeaks([]);
      return;
    }

    let cancelled = false;
    const decodePeaks = async () => {
      try {
        const res = await fetch(take.audioUrl);
        const arrayBuf = await res.arrayBuffer();
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
        if (!cancelled) {
          setPeaks(
            Array.from({ length: 72 }, (_, i) => 0.25 + 0.55 * Math.abs(Math.sin(i * 0.45)))
          );
        }
      }
    };

    void decodePeaks();
    return () => {
      cancelled = true;
      stopLiveMusic();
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

  const handleDownload = async () => {
    if (!take) return;
    const safeName = take.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 36);

    // If background music is OFF, download original voice WAV directly
    if (bgMusicPreset === 'none') {
      const link = document.createElement('a');
      link.href = take.audioUrl;
      link.download = `${safeName || 'bolivoice_punjabi'}.wav`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    // Mix voiceover + background music into a single downloadable WAV file
    setIsMixingDownload(true);
    try {
      const res = await fetch(take.audioUrl);
      const rawBuf = await res.arrayBuffer();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const decodeCtx = new AudioCtx();
      const voiceBuffer = await decodeCtx.decodeAudioData(rawBuf.slice(0));
      void decodeCtx.close();

      const sampleRate = voiceBuffer.sampleRate;
      const totalSamples = voiceBuffer.length;
      const totalSec = voiceBuffer.duration;

      const offlineCtx = new OfflineAudioContext(1, totalSamples, sampleRate);

      const voiceSource = offlineCtx.createBufferSource();
      voiceSource.buffer = voiceBuffer;
      voiceSource.connect(offlineCtx.destination);

      const musicBuffer = renderAmbientMusicBuffer(
        offlineCtx,
        bgMusicPreset,
        totalSec,
        sampleRate
      );
      const musicSource = offlineCtx.createBufferSource();
      musicSource.buffer = musicBuffer;

      const musicGain = offlineCtx.createGain();
      musicGain.gain.value = bgMusicVolume;
      musicSource.connect(musicGain);
      musicGain.connect(offlineCtx.destination);

      voiceSource.start(0);
      musicSource.start(0);

      const mixedBuffer = await offlineCtx.startRendering();
      const mixedBlob = encodeAudioBufferToWavBlob(mixedBuffer);
      const mixedUrl = URL.createObjectURL(mixedBlob);

      const link = document.createElement('a');
      link.href = mixedUrl;
      link.download = `${safeName || 'bolivoice_punjabi'}_with_music.wav`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(mixedUrl), 3000);
    } catch {
      // Fallback to raw voice download if offline mixing fails
      const link = document.createElement('a');
      link.href = take.audioUrl;
      link.download = `${safeName || 'bolivoice_punjabi'}.wav`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setIsMixingDownload(false);
    }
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
            onClick={() => void handleDownload()}
            disabled={isMixingDownload}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {isMixingDownload
              ? lang === 'pa'
                ? 'ਸੰਗੀਤ ਮਿਕਸ ਹੋ ਰਿਹਾ...'
                : 'Mixing Music...'
              : bgMusicPreset !== 'none'
                ? lang === 'pa'
                  ? 'ਸੰਗੀਤ ਸਮੇਤ ਡਾਊਨਲੋਡ (.wav)'
                  : 'Download with Music (.wav)'
                : copy.downloadWav}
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

          {/* Optional Background Music Selector (ON/OFF + Instrument + Volume) */}
          <div className="mt-4 pt-3.5 border-t border-zinc-100 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                <Music className="w-3.5 h-3.5 text-[#C2410C]" aria-hidden="true" />
                <span>
                  {lang === 'pa'
                    ? 'ਬੈਕਗ੍ਰਾਊਂਡ ਸੰਗੀਤ / ਧੁਨ (ਚਾਲੂ ਜਾਂ ਬੰਦ ਕਰੋ):'
                    : 'Background Music / Dhun (Optional ON/OFF):'}
                </span>
              </div>

              {bgMusicPreset !== 'none' ? (
                <div className="flex items-center gap-2 text-xs text-zinc-600">
                  <span>{lang === 'pa' ? 'ਧੁਨ ਆਵਾਜ਼:' : 'Music Level:'}</span>
                  <input
                    type="range"
                    min={0.05}
                    max={0.45}
                    step={0.01}
                    value={bgMusicVolume}
                    onChange={(e) => setBgMusicVolume(Number(e.target.value))}
                    aria-label={lang === 'pa' ? 'ਬੈਕਗ੍ਰਾਊਂਡ ਸੰਗੀਤ ਵੌਲਿਊਮ' : 'Background music volume'}
                    className="w-24 accent-[#C2410C] cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-zinc-800 w-8">
                    {Math.round(bgMusicVolume * 100)}%
                  </span>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {BG_MUSIC_PRESETS.map((item) => {
                const active = bgMusicPreset === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setBgMusicPreset(item.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? item.id === 'none'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-[#FFF7ED] text-[#9A3412] border-[#FDBA74] font-semibold'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                    }`}
                  >
                    {lang === 'pa' ? item.labelPa : item.labelEn}
                  </button>
                );
              })}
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
