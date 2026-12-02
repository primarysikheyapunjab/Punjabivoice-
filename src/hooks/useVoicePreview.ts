import { useCallback, useEffect, useRef, useState } from 'react';
import type { PrebuiltVoiceName } from '../types/voice';
import { getApiKeyHeaders, syncActiveKeyIndexFromResponse } from '../utils/apiKeyManager';
import type { VoicePreviewRole } from '../utils/ttsHelpers';

export interface VoicePreviewController {
  loadingKey: string | null;
  playingKey: string | null;
  previewError: string | null;
  clearPreviewError: () => void;
  togglePreview: (voiceId: PrebuiltVoiceName, role: VoicePreviewRole, customStyle?: string) => Promise<void>;
  stopPreview: () => void;
}

export function makePreviewKey(voiceId: PrebuiltVoiceName, role: VoicePreviewRole): string {
  return `${voiceId}:${role}`;
}

export function useVoicePreview(): VoicePreviewController {
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cacheRef = useRef>(new Map());
  const requestIdRef = useRef<number>(0);

  const stopPreview = useCallback(() => {
    requestIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingKey(null);
    setLoadingKey(null);
  }, []);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      for (const url of cacheRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      cacheRef.current.clear();
    };
  }, []);

  const togglePreview = useCallback(
    async (voiceId: PrebuiltVoiceName, role: VoicePreviewRole, customStyle?: string) => {
      const key = makePreviewKey(voiceId, role);

      if (playingKey === key || loadingKey === key) {
        stopPreview();
        return;
      }

      stopPreview();
      setPreviewError(null);
      const reqId = requestIdRef.current;

      const playBlobUrl = async (url: string) => {
        if (requestIdRef.current !== reqId) return;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          if (audioRef.current === audio) {
            audioRef.current = null;
            setPlayingKey(null);
          }
        };
        audio.onerror = () => {
          if (audioRef.current === audio) {
            audioRef.current = null;
            setPlayingKey(null);
            setPreviewError('Could not play voice preview audio.');
          }
        };
        setPlayingKey(key);
        await audio.play();
      };

      const cachedUrl = cacheRef.current.get(key);
      if (cachedUrl) {
        try {
          await playBlobUrl(cachedUrl);
        } catch {
          setPlayingKey(null);
          setPreviewError('Tap again to play voice preview.');
        }
        return;
      }

      setLoadingKey(key);
      try {
        const res = await fetch('/api/tts/preview', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getApiKeyHeaders(),
          },
          body: JSON.stringify({
            voiceName: voiceId,
            role,
            customStyle: customStyle?.trim() || undefined,
          }),
        });

        syncActiveKeyIndexFromResponse(res);

        if (!res.ok) {
          let errMsg = `Voice preview failed (${res.status}).`;
          try {
            const errJson = (await res.json()) as { error?: string };
            if (errJson.error) errMsg = errJson.error;
          } catch {
            // ignore non-JSON body
          }
          throw new Error(errMsg);
        }

        const wavBlob = await res.blob();
        if (requestIdRef.current !== reqId) return;

        const blobUrl = URL.createObjectURL(wavBlob);
        cacheRef.current.set(key, blobUrl);
        setLoadingKey(null);
        await playBlobUrl(blobUrl);
      } catch (err) {
        if (requestIdRef.current !== reqId) return;
        setLoadingKey(null);
        setPlayingKey(null);
        setPreviewError(err instanceof Error ? err.message : 'Voice preview failed.');
      }
    },
    [loadingKey, playingKey, stopPreview]
  );

  return {
    loadingKey,
    playingKey,
    previewError,
    clearPreviewError: () => setPreviewError(null),
    togglePreview,
    stopPreview,
  };
}
