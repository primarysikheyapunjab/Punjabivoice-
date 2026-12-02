import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignLeft,
  ArrowRight,
  BookOpen,
  Braces,
  Check,
  Copy,
  Download,
  FileText,
  FileUp,
  Image as ImageIcon,
  Loader2,
  Mic,
  Sparkles,
  X,
} from 'lucide-react';
import type { VoicePreviewController } from '../hooks/useVoicePreview';
import type { PrebuiltVoiceName, UiLanguage } from '../types/voice';
import { getApiKeyHeaders, syncActiveKeyIndexFromResponse } from '../utils/apiKeyManager';
import {
  buildBifurcatedJsonPrompt,
  buildMatterToScriptPrompt,
  estimateSpeechStats,
  formatTimecode,
  isStudentSpeakerName,
  isTeacherSpeakerName,
  MASTER_EXPRESSIVE_PROMPT_EN,
  MASTER_EXPRESSIVE_PROMPT_PA,
  parseDialogueScript,
  type MatterContentType,
  type MatterInputSource,
  type MatterOutputFormat,
  type MatterPageScope,
} from '../utils/ttsHelpers';
import { VoiceSelectWithPreview } from './VoiceSelectWithPreview';

const DEMO_MORNING_SLIDE_URL = '/assets/aistudio/Morning_Slide_02.12.2026_676dba63.pdf';

interface MatterScriptStudioProps {
  lang: UiLanguage;
  speakerAName: string;
  speakerBName: string;
  speakerAVoice: PrebuiltVoiceName;
  speakerBVoice: PrebuiltVoiceName;
  singleVoice: PrebuiltVoiceName;
  isGeneratingVoice: boolean;
  generationProgress?: string | null;
  preview: VoicePreviewController;
  onSpeakerAVoiceChange: (voice: PrebuiltVoiceName) => void;
  onSpeakerBVoiceChange: (voice: PrebuiltVoiceName) => void;
  onSingleVoiceChange: (voice: PrebuiltVoiceName) => void;
  onApproveAndLoad: (payload: {
    script: string;
    outputFormat: MatterOutputFormat;
    speakerAName: string;
    speakerBName: string;
    generateNow: boolean;
  }) => void;
}

interface AttachedDocument {
  name: string;
  mimeType: string;
  base64: string;
  sizeLabel: string;
  previewUrl?: string;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function labelForDetectedType(
  detected: Exclude<MatterContentType, 'auto'>,
  lang: UiLanguage
): string {
  if (detected === 'morning-slide') {
    return lang === 'pa' ? 'ਸਵੇਰ ਦੀ ਸਭਾ (Morning Slide)' : 'Morning Slide';
  }
  if (detected === 'syllabus') {
    return lang === 'pa' ? 'ਕਿਤਾਬ ਦਾ ਪਾਠ / ਸਿਲੇਬਸ' : 'Textbook Chapter / Lesson';
  }
  return lang === 'pa' ? 'ਆਮ ਪੰਜਾਬੀ ਮੈਟਰ' : 'General Punjabi Matter';
}

export function MatterScriptStudio({
  lang,
  speakerAName,
  speakerBName,
  speakerAVoice,
  speakerBVoice,
  singleVoice,
  isGeneratingVoice,
  generationProgress,
  preview,
  onSpeakerAVoiceChange,
  onSpeakerBVoiceChange,
  onSingleVoiceChange,
  onApproveAndLoad,
}: MatterScriptStudioProps) {
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const rawMatterRef = useRef<HTMLTextAreaElement | null>(null);

  // Separate dedicated input sources: PDF vs Photo vs Direct Text
  const [inputSource, setInputSource] = useState<MatterInputSource>('pdf');
  const [attachedPdf, setAttachedPdf] = useState<AttachedDocument | null>(null);
  const [attachedPhoto, setAttachedPhoto] = useState<AttachedDocument | null>(null);
  const [rawMatter, setRawMatter] = useState<string>('');

  // Auto-detect Morning Slide vs Textbook Chapter + v4.0 Option 1 / Option 2
  const [contentType, setContentType] = useState<MatterContentType>('auto');
  const [pageScope, setPageScope] = useState<MatterPageScope>('page1-punjabi');
  const [outputFormat, setOutputFormat] = useState<MatterOutputFormat>('dialogue');
  const [includeCommentNotice, setIncludeCommentNotice] = useState<boolean>(true);
  const [extraNotes, setExtraNotes] = useState<string>('');

  // Step 1 Review state
  const [draftScript, setDraftScript] = useState<string>('');
  const [detectedType, setDetectedType] = useState<Exclude<MatterContentType, 'auto'> | null>(
    null
  );
  const [detectedTitle, setDetectedTitle] = useState<string>('');
  const [isDrafting, setIsDrafting] = useState<boolean>(false);
  const [isLoadingDemoPdf, setIsLoadingDemoPdf] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Step 2 Bifurcated JSON state
  const [bifurcatedJson, setBifurcatedJson] = useState<string>('');
  const [jsonSlideCount, setJsonSlideCount] = useState<number>(0);
  const [isBuildingJson, setIsBuildingJson] = useState<boolean>(false);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

  // Revoke photo object URL on cleanup
  const photoPreviewRef = useRef<string | undefined>(undefined);
  photoPreviewRef.current = attachedPhoto?.previewUrl;
  useEffect(() => {
    return () => {
      if (photoPreviewRef.current) {
        URL.revokeObjectURL(photoPreviewRef.current);
      }
    };
  }, []);

  const reviewParsed = useMemo(() => {
    if (!draftScript.trim()) return null;
    if (outputFormat === 'dialogue') {
      return parseDialogueScript(draftScript, speakerAName, speakerBName);
    }
    return null;
  }, [draftScript, outputFormat, speakerAName, speakerBName]);

  const singleStats = useMemo(() => estimateSpeechStats(draftScript, 1.0), [draftScript]);

  const handleSelectInputSource = (source: MatterInputSource, autoTriggerPicker: boolean) => {
    setInputSource(source);
    setLocalError(null);
    if (source === 'pdf' && autoTriggerPicker && !attachedPdf) {
      pdfInputRef.current?.click();
    } else if (source === 'photo' && autoTriggerPicker && !attachedPhoto) {
      photoInputRef.current?.click();
    } else if (source === 'text') {
      requestAnimationFrame(() => rawMatterRef.current?.focus());
    }
  };

  const handlePdfSelected = async (file: File | null) => {
    if (!file) return;
    setLocalError(null);
    if (file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setLocalError(
        lang === 'pa'
          ? 'ਕਿਰਪਾ ਕਰਕੇ ਸਿਰਫ਼ PDF ਫਾਈਲ ਹੀ ਚੁਣੋ (ਫੋਟੋ ਲਈ "ਫੋਟੋ ਅਪਲੋਡ" ਵਰਤੋ)।'
          : 'Please select a PDF file (use "Upload Photo" for images).'
      );
      return;
    }
    if (file.size > 14 * 1024 * 1024) {
      setLocalError(
        lang === 'pa'
          ? 'PDF ਫਾਈਲ 14 MB ਤੋਂ ਛੋਟੀ ਹੋਣੀ ਚਾਹੀਦੀ ਹੈ।'
          : 'PDF file must be smaller than 14 MB.'
      );
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      setAttachedPdf({
        name: file.name,
        mimeType: 'application/pdf',
        base64: arrayBufferToBase64(buf),
        sizeLabel: formatFileSize(file.size),
      });
      setInputSource('pdf');
    } catch {
      setLocalError(
        lang === 'pa' ? 'PDF ਫਾਈਲ ਪੜ੍ਹਨ ਵਿੱਚ ਦਿੱਕਤ ਆਈ।' : 'Could not read the selected PDF.'
      );
    }
  };

  const handlePhotoSelected = async (file: File | null) => {
    if (!file) return;
    setLocalError(null);
    if (file.type && !file.type.startsWith('image/')) {
      setLocalError(
        lang === 'pa'
          ? 'ਕਿਰਪਾ ਕਰਕੇ ਸਿਰਫ਼ ਫੋਟੋ (JPG/PNG/WEBP) ਚੁਣੋ (PDF ਲਈ "PDF ਅਪਲੋਡ" ਵਰਤੋ)।'
          : 'Please select an image file (use "Upload PDF" for PDFs).'
      );
      return;
    }
    if (file.size > 14 * 1024 * 1024) {
      setLocalError(
        lang === 'pa'
          ? 'ਫੋਟੋ 14 MB ਤੋਂ ਛੋਟੀ ਹੋਣੀ ਚਾਹੀਦੀ ਹੈ।'
          : 'Photo must be smaller than 14 MB.'
      );
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      if (attachedPhoto?.previewUrl) {
        URL.revokeObjectURL(attachedPhoto.previewUrl);
      }
      const previewUrl = URL.createObjectURL(file);
      setAttachedPhoto({
        name: file.name,
        mimeType: file.type || 'image/jpeg',
        base64: arrayBufferToBase64(buf),
        sizeLabel: formatFileSize(file.size),
        previewUrl,
      });
      setInputSource('photo');
    } catch {
      setLocalError(
        lang === 'pa' ? 'ਫੋਟੋ ਪੜ੍ਹਨ ਵਿੱਚ ਦਿੱਕਤ ਆਈ।' : 'Could not read the selected photo.'
      );
    }
  };

  const handleLoadMorningSlideDemo = async () => {
    setIsLoadingDemoPdf(true);
    setLocalError(null);
    try {
      const res = await fetch(DEMO_MORNING_SLIDE_URL);
      if (!res.ok) throw new Error('Demo PDF not found');
      const buf = await res.arrayBuffer();
      setAttachedPdf({
        name: 'Morning_Slide_02.12.2026.pdf',
        mimeType: 'application/pdf',
        base64: arrayBufferToBase64(buf),
        sizeLabel: formatFileSize(buf.byteLength),
      });
      setInputSource('pdf');
      setContentType('auto');
      setPageScope('page1-punjabi');
    } catch {
      setLocalError(
        lang === 'pa'
          ? 'Morning Slide PDF ਲੋਡ ਨਹੀਂ ਹੋ ਸਕੀ।'
          : 'Could not load the sample Morning Slide PDF.'
      );
    } finally {
      setIsLoadingDemoPdf(false);
    }
  };

  const handleGenerateDraftScript = async () => {
    const activeDoc =
      inputSource === 'pdf' ? attachedPdf : inputSource === 'photo' ? attachedPhoto : null;
    const textPayload = inputSource === 'text' ? rawMatter.trim() : '';

    if (inputSource === 'pdf' && !attachedPdf) {
      setLocalError(
        lang === 'pa'
          ? 'ਕਿਰਪਾ ਕਰਕੇ ਪਹਿਲਾਂ PDF ਫਾਈਲ ਅਪਲੋਡ ਕਰੋ।'
          : 'Please upload a PDF file first.'
      );
      return;
    }
    if (inputSource === 'photo' && !attachedPhoto) {
      setLocalError(
        lang === 'pa'
          ? 'ਕਿਰਪਾ ਕਰਕੇ ਪਹਿਲਾਂ ਪਾਠ ਜਾਂ ਸਲਾਈਡ ਦੀ ਫੋਟੋ ਅਪਲੋਡ ਕਰੋ।'
          : 'Please upload a photo of the page or slide first.'
      );
      return;
    }
    if (inputSource === 'text' && !textPayload) {
      setLocalError(
        lang === 'pa'
          ? 'ਕਿਰਪਾ ਕਰਕੇ ਪਹਿਲਾਂ ਆਪਣਾ ਪੰਜਾਬੀ ਮੈਟਰ ਪੇਸਟ ਕਰੋ।'
          : 'Please paste your Punjabi matter first.'
      );
      return;
    }

    setIsDrafting(true);
    setLocalError(null);
    setBifurcatedJson('');
    setJsonSlideCount(0);

    try {
      const effectiveSpeakerA = isTeacherSpeakerName(speakerAName) ? speakerAName : 'ਅਧਿਆਪਕ';
      const effectiveSpeakerB = isStudentSpeakerName(speakerBName) ? speakerBName : 'ਵਿਦਿਆਰਥੀ';

      const systemPrompt = buildMatterToScriptPrompt({
        contentType,
        pageScope: inputSource === 'pdf' ? pageScope : 'all-pages',
        outputFormat,
        includeCommentNotice,
        speakerAName: effectiveSpeakerA,
        speakerBName: effectiveSpeakerB,
        extraNotes,
      });

      const res = await fetch('/api/script/from-matter', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getApiKeyHeaders(),
        },
        body: JSON.stringify({
          rawText: textPayload || undefined,
          fileBase64: activeDoc?.base64,
          fileMimeType: activeDoc?.mimeType,
          systemPrompt,
        }),
      });

      syncActiveKeyIndexFromResponse(res);

      const data = (await res.json()) as {
        detectedType?: Exclude<MatterContentType, 'auto'>;
        detectedTitle?: string;
        script?: string;
        error?: string;
      };
      if (!res.ok || !data.script) {
        throw new Error(data.error || 'Could not generate script from this matter.');
      }

      const resolvedType: Exclude<MatterContentType, 'auto'> =
        data.detectedType ?? (contentType === 'auto' ? 'general' : contentType);
      setDetectedType(resolvedType);
      setDetectedTitle(data.detectedTitle ?? '');
      setDraftScript(data.script);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Script generation failed.');
    } finally {
      setIsDrafting(false);
    }
  };

  const handleGenerateStep2Json = async () => {
    if (!draftScript.trim()) return;
    setIsBuildingJson(true);
    setLocalError(null);

    try {
      const effectiveType: Exclude<MatterContentType, 'auto'> =
        detectedType ?? (contentType === 'auto' ? 'morning-slide' : contentType);
      const systemPrompt = buildBifurcatedJsonPrompt({
        detectedType: effectiveType,
        includeCommentNotice,
      });

      const res = await fetch('/api/script/to-json', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getApiKeyHeaders(),
        },
        body: JSON.stringify({
          script: draftScript,
          systemPrompt,
        }),
      });

      syncActiveKeyIndexFromResponse(res);

      const data = (await res.json()) as {
        formattedJson?: string;
        slideCount?: number;
        error?: string;
      };
      if (!res.ok || !data.formattedJson) {
        throw new Error(data.error || 'Could not generate bifurcated JSON.');
      }

      setBifurcatedJson(data.formattedJson);
      setJsonSlideCount(data.slideCount ?? 0);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Step 2 JSON generation failed.');
    } finally {
      setIsBuildingJson(false);
    }
  };

  const handleCopyJson = async () => {
    if (!bifurcatedJson) return;
    try {
      await navigator.clipboard.writeText(bifurcatedJson);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleDownloadJson = () => {
    if (!bifurcatedJson) return;
    const blob = new Blob([bifurcatedJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `slideSteps-${detectedType ?? 'punjabi'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyMasterPrompt = async () => {
    const textToCopy = lang === 'pa' ? MASTER_EXPRESSIVE_PROMPT_PA : MASTER_EXPRESSIVE_PROMPT_EN;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  const handleApprove = (generateNow: boolean) => {
    if (!draftScript.trim()) return;
    onApproveAndLoad({
      script: draftScript,
      outputFormat,
      speakerAName:
        outputFormat === 'dialogue'
          ? reviewParsed?.detectedSpeakerA || 'ਅਧਿਆਪਕ'
          : speakerAName,
      speakerBName:
        outputFormat === 'dialogue'
          ? reviewParsed?.detectedSpeakerB || 'ਵਿਦਿਆਰਥੀ'
          : speakerBName,
      generateNow,
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Hidden dedicated native file inputs (PDF-only vs Photo-only) */}
      <input
        ref={pdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        data-testid="pdf-file-input"
        onChange={(e) => void handlePdfSelected(e.target.files?.[0] ?? null)}
        className="hidden"
      />
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        data-testid="photo-file-input"
        onChange={(e) => void handlePhotoSelected(e.target.files?.[0] ?? null)}
        className="hidden"
      />

      {/* Step 1: Choose Source (PDF vs Photo vs Direct Matter) + Auto-Detect + Option 1/2 */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-zinc-800" aria-hidden="true" />
            <h2 className="text-base font-semibold text-zinc-900">
              {lang === 'pa'
                ? '1. ਸਰੋਤ ਚੁਣੋ (PDF, ਫੋਟੋ ਜਾਂ ਸਿੱਧਾ ਮੈਟਰ)'
                : '1. Choose Source (PDF, Photo, or Direct Text)'}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleLoadMorningSlideDemo}
            disabled={isLoadingDemoPdf || isDrafting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#9A3412] bg-[#FFF7ED] border border-[#FED7AA] hover:bg-[#FFEDD5] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {isLoadingDemoPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {lang === 'pa'
              ? '02 ਦਸੰਬਰ Morning Slide PDF ਅਜ਼ਮਾਓ'
              : 'Load Dec 02 Morning Slide PDF'}
          </button>
        </div>

        {localError ? (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between gap-2"
          >
            <span>{localError}</span>
            <button
              type="button"
              onClick={() => setLocalError(null)}
              aria-label={lang === 'pa' ? 'ਬੰਦ ਕਰੋ' : 'Dismiss'}
              className="text-red-500 hover:text-red-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {/* 3 Separate Dedicated Input Source Buttons */}
        <div
          role="tablist"
          aria-label={lang === 'pa' ? 'ਅਪਲੋਡ ਸਰੋਤ ਚੁਣੋ' : 'Select input source'}
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inputSource === 'pdf'}
            onClick={() => handleSelectInputSource('pdf', true)}
            className={`px-3.5 py-3 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
              inputSource === 'pdf'
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-zinc-50 text-zinc-800 border-zinc-200 hover:border-zinc-400 hover:bg-white'
            }`}
          >
            <FileText
              className={`w-4 h-4 shrink-0 ${inputSource === 'pdf' ? 'text-white' : 'text-[#C2410C]'}`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold whitespace-nowrap">
                {lang === 'pa' ? 'PDF ਅਪਲੋਡ' : 'Upload PDF'}
              </p>
              <p
                className={`text-[11px] truncate ${
                  inputSource === 'pdf' ? 'text-zinc-300' : 'text-zinc-500'
                }`}
              >
                {lang === 'pa' ? 'Morning Slide / ਕਿਤਾਬ PDF' : 'Morning Slide / Book PDF'}
              </p>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={inputSource === 'photo'}
            onClick={() => handleSelectInputSource('photo', true)}
            className={`px-3.5 py-3 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
              inputSource === 'photo'
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-zinc-50 text-zinc-800 border-zinc-200 hover:border-zinc-400 hover:bg-white'
            }`}
          >
            <ImageIcon
              className={`w-4 h-4 shrink-0 ${inputSource === 'photo' ? 'text-white' : 'text-[#C2410C]'}`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold whitespace-nowrap">
                {lang === 'pa' ? 'ਫੋਟੋ ਅਪਲੋਡ' : 'Upload Photo'}
              </p>
              <p
                className={`text-[11px] truncate ${
                  inputSource === 'photo' ? 'text-zinc-300' : 'text-zinc-500'
                }`}
              >
                {lang === 'pa' ? 'ਸਲਾਈਡ ਜਾਂ ਪਾਠ ਦੀ ਤਸਵੀਰ' : 'Slide or book page photo'}
              </p>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={inputSource === 'text'}
            onClick={() => handleSelectInputSource('text', false)}
            className={`px-3.5 py-3 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
              inputSource === 'text'
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-zinc-50 text-zinc-800 border-zinc-200 hover:border-zinc-400 hover:bg-white'
            }`}
          >
            <AlignLeft
              className={`w-4 h-4 shrink-0 ${inputSource === 'text' ? 'text-white' : 'text-[#C2410C]'}`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold whitespace-nowrap">
                {lang === 'pa' ? 'ਸਿੱਧਾ ਮੈਟਰ' : 'Direct Text'}
              </p>
              <p
                className={`text-[11px] truncate ${
                  inputSource === 'text' ? 'text-zinc-300' : 'text-zinc-500'
                }`}
              >
                {lang === 'pa' ? 'ਟੈਕਸਟ ਲਿਖੋ ਜਾਂ ਪੇਸਟ ਕਰੋ' : 'Type or paste Punjabi text'}
              </p>
            </div>
          </button>
        </div>

        {/* Dedicated Active Source Panel */}
        {inputSource === 'pdf' ? (
          <div className="flex flex-col gap-3">
            {attachedPdf ? (
              <div className="px-4 py-3 bg-zinc-50 border border-zinc-300 rounded-xl flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[#C2410C] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900 truncate">{attachedPdf.name}</p>
                    <p className="text-xs text-zinc-500 font-mono tabular-nums">
                      {attachedPdf.sizeLabel} ·{' '}
                      {pageScope === 'page1-punjabi'
                        ? lang === 'pa'
                          ? 'ਸਿਰਫ਼ ਪਹਿਲਾ ਪੰਨਾ (ਪੰਜਾਬੀ)'
                          : 'Page 1 Punjabi'
                        : lang === 'pa'
                          ? 'ਸਾਰੇ ਪੰਨੇ'
                          : 'All pages'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:border-zinc-400 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'pa' ? 'PDF ਬਦਲੋ' : 'Change PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachedPdf(null);
                      if (pdfInputRef.current) pdfInputRef.current.value = '';
                    }}
                    aria-label={lang === 'pa' ? 'PDF ਹਟਾਓ' : 'Remove PDF'}
                    className="p-1.5 text-zinc-500 hover:text-red-600 rounded-lg hover:bg-zinc-200/70 cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="w-full px-4 py-5 border border-dashed border-zinc-300 hover:border-zinc-900 bg-zinc-50/70 hover:bg-zinc-50 rounded-xl transition-colors flex items-center justify-center gap-2.5 text-sm text-zinc-700 cursor-pointer"
              >
                <FileUp className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
                <span>
                  {lang === 'pa'
                    ? 'PDF ਫਾਈਲ ਚੁਣਨ ਲਈ ਕਲਿੱਕ ਕਰੋ (Morning Slide ਜਾਂ ਕਿਤਾਬ ਦਾ ਪਾਠ)'
                    : 'Click to pick a PDF file (Morning Slide or Textbook Chapter)'}
                </span>
              </button>
            )}
          </div>
        ) : inputSource === 'photo' ? (
          <div className="flex flex-col gap-3">
            {attachedPhoto ? (
              <div className="px-4 py-3 bg-zinc-50 border border-zinc-300 rounded-xl flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {attachedPhoto.previewUrl ? (
                    <img
                      src={attachedPhoto.previewUrl}
                      alt={attachedPhoto.name}
                      className="w-12 h-12 rounded-lg object-cover border border-zinc-200 shrink-0"
                    />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-[#C2410C] shrink-0" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900 truncate">
                      {attachedPhoto.name}
                    </p>
                    <p className="text-xs text-zinc-500 font-mono tabular-nums">
                      {attachedPhoto.sizeLabel} · {lang === 'pa' ? 'ਫੋਟੋ ਤਿਆਰ ਹੈ' : 'Photo ready'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:border-zinc-400 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'pa' ? 'ਫੋਟੋ ਬਦਲੋ' : 'Change Photo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (attachedPhoto.previewUrl) URL.revokeObjectURL(attachedPhoto.previewUrl);
                      setAttachedPhoto(null);
                      if (photoInputRef.current) photoInputRef.current.value = '';
                    }}
                    aria-label={lang === 'pa' ? 'ਫੋਟੋ ਹਟਾਓ' : 'Remove photo'}
                    className="p-1.5 text-zinc-500 hover:text-red-600 rounded-lg hover:bg-zinc-200/70 cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="w-full px-4 py-5 border border-dashed border-zinc-300 hover:border-zinc-900 bg-zinc-50/70 hover:bg-zinc-50 rounded-xl transition-colors flex items-center justify-center gap-2.5 text-sm text-zinc-700 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
                <span>
                  {lang === 'pa'
                    ? 'ਫੋਟੋ ਚੁਣਨ ਲਈ ਕਲਿੱਕ ਕਰੋ (ਕਿਤਾਬ ਦਾ ਪੰਨਾ / ਸਲਾਈਡ ਸਕਰੀਨਸ਼ਾਟ)'
                    : 'Click to pick a Photo (Book Page / Morning Slide Image)'}
                </span>
              </button>
            )}
          </div>
        ) : (
          <textarea
            ref={rawMatterRef}
            rows={4}
            data-testid="direct-matter-textarea"
            value={rawMatter}
            onChange={(e) => setRawMatter(e.target.value)}
            aria-label={lang === 'pa' ? 'ਸਿੱਧਾ ਪੰਜਾਬੀ ਮੈਟਰ' : 'Direct Punjabi matter'}
            placeholder={
              lang === 'pa'
                ? 'ਇੱਥੇ ਆਪਣੀ Morning Slide ਜਾਂ ਕਿਤਾਬ ਦੇ ਪਾਠ ਦਾ ਮੈਟਰ ਸਿੱਧਾ ਲਿਖੋ ਜਾਂ ਪੇਸਟ ਕਰੋ...'
                : 'Type or paste your Morning Slide or textbook lesson text directly here...'
            }
            className="w-full px-3.5 py-2.5 text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 bg-zinc-50/80 border border-zinc-200 rounded-xl resize-y focus:outline-none focus:border-zinc-900 focus:bg-white"
          />
        )}

        {/* Auto-Detect Content Type + PDF Page Scope + Voice Format */}
        <div
          className={`grid grid-cols-1 gap-3 ${
            inputSource === 'pdf' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
          }`}
        >
          <div>
            <label
              htmlFor="matter-content-type"
              className="block text-xs font-semibold text-zinc-700 mb-1.5"
            >
              {lang === 'pa' ? 'ਮੈਟਰ ਦੀ ਪਛਾਣ' : 'Content Detection'}
            </label>
            <select
              id="matter-content-type"
              value={contentType}
              onChange={(e) => setContentType(e.target.value as MatterContentType)}
              className="w-full px-3 py-2 text-xs font-medium text-zinc-900 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900 focus:bg-white"
            >
              <option value="auto">
                {lang === 'pa'
                  ? 'ਆਪਣੇ ਆਪ ਪਛਾਣੋ (Morning Slide / ਪਾਠ)'
                  : 'Auto-Detect (Morning Slide / Lesson)'}
              </option>
              <option value="morning-slide">
                {lang === 'pa' ? 'ਸਵੇਰ ਦੀ ਸਭਾ (Morning Slide)' : 'SCERT Morning Slide'}
              </option>
              <option value="syllabus">
                {lang === 'pa' ? 'ਕਿਤਾਬ ਦਾ ਪਾਠ / ਸਿਲੇਬਸ' : 'Textbook Chapter / Syllabus'}
              </option>
              <option value="general">
                {lang === 'pa' ? 'ਆਮ ਪੰਜਾਬੀ ਮੈਟਰ' : 'General Punjabi Matter'}
              </option>
            </select>
          </div>

          {inputSource === 'pdf' ? (
            <div>
              <label
                htmlFor="matter-page-scope"
                className="block text-xs font-semibold text-zinc-700 mb-1.5"
              >
                {lang === 'pa' ? 'PDF ਪੰਨਾ ਚੋਣ' : 'PDF Page Scope'}
              </label>
              <select
                id="matter-page-scope"
                value={pageScope}
                onChange={(e) => setPageScope(e.target.value as MatterPageScope)}
                className="w-full px-3 py-2 text-xs font-medium text-zinc-900 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900 focus:bg-white"
              >
                <option value="page1-punjabi">
                  {lang === 'pa' ? 'ਸਿਰਫ਼ ਪਹਿਲਾ ਪੰਨਾ (ਪੰਜਾਬੀ ਭਾਗ)' : 'Page 1 Only (Punjabi Section)'}
                </option>
                <option value="all-pages">
                  {lang === 'pa' ? 'ਸਾਰੇ ਪੰਨੇ ਪੜ੍ਹੋ' : 'All Pages'}
                </option>
              </select>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="matter-voice-format"
              className="block text-xs font-semibold text-zinc-700 mb-1.5"
            >
              {lang === 'pa' ? 'ਸਕ੍ਰਿਪਟ ਫਾਰਮੈਟ' : 'Script Format'}
            </label>
            <select
              id="matter-voice-format"
              value={outputFormat}
              onChange={(e) => setOutputFormat(e.target.value as MatterOutputFormat)}
              className="w-full px-3 py-2 text-xs font-medium text-zinc-900 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900 focus:bg-white"
            >
              <option value="dialogue">
                {lang === 'pa' ? 'ਦੋ ਆਵਾਜ਼ਾਂ (ਅਧਿਆਪਕ-ਵਿਦਿਆਰਥੀ · ਡਿਫੌਲਟ)' : 'Teacher & Student Dialogue (Default)'}
              </option>
              <option value="single">
                {lang === 'pa' ? 'ਇੱਕ ਆਵਾਜ਼ (Single Speaker v4.0)' : 'Single Speaker (v4.0 Clean)'}
              </option>
            </select>
          </div>
        </div>

        {/* Default Teacher & Student Voices (Always Ready & Auditionable Right From Start) */}
        <div className="pt-2 border-t border-zinc-100 flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-800">
              {outputFormat === 'dialogue'
                ? lang === 'pa'
                  ? 'ਅਧਿਆਪਕ ਅਤੇ ਵਿਦਿਆਰਥੀ ਦੀਆਂ ਡਿਫੌਲਟ ਆਵਾਜ਼ਾਂ (ਸੁਣ ਕੇ ਚੈੱਕ ਕਰੋ)'
                  : 'Default Teacher & Student Voices (Preview & Select)'
                : lang === 'pa'
                  ? 'ਬੁਲਾਰੇ ਦੀ ਆਵਾਜ਼ ਸੁਣ ਕੇ ਚੁਣੋ'
                  : 'Preview & Select Narrator Voice'}
            </span>
          </div>
          {outputFormat === 'dialogue' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-zinc-900">
                  {lang === 'pa' ? 'ਅਧਿਆਪਕ (ਬੁਲਾਰਾ 1)' : 'Teacher (Speaker 1)'}
                </span>
                <VoiceSelectWithPreview
                  lang={lang}
                  label={lang === 'pa' ? 'ਅਧਿਆਪਕ' : 'Teacher'}
                  value={speakerAVoice}
                  role="teacher"
                  accent="dark"
                  preview={preview}
                  onChange={onSpeakerAVoiceChange}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#C2410C]">
                  {lang === 'pa' ? 'ਵਿਦਿਆਰਥੀ (ਬੁਲਾਰਾ 2)' : 'Student (Speaker 2)'}
                </span>
                <VoiceSelectWithPreview
                  lang={lang}
                  label={lang === 'pa' ? 'ਵਿਦਿਆਰਥੀ' : 'Student'}
                  value={speakerBVoice}
                  role="student"
                  accent="brand"
                  preview={preview}
                  onChange={onSpeakerBVoiceChange}
                />
              </div>
            </div>
          ) : (
            <div className="max-w-sm">
              <VoiceSelectWithPreview
                lang={lang}
                label={lang === 'pa' ? 'ਬੁਲਾਰਾ' : 'Narrator'}
                value={singleVoice}
                role="single"
                accent="dark"
                preview={preview}
                onChange={onSingleVoiceChange}
              />
            </div>
          )}
        </div>

        {/* Section 1 Interactive Initialization: Option 1 vs Option 2 Student Comment Notice */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-zinc-100">
          <span className="text-xs font-semibold text-zinc-800">
            {lang === 'pa'
              ? 'ਵਿਦਿਆਰਥੀ ਕਮੈਂਟ ਸੂਚਨਾ (Section 1):'
              : 'Student Comment Notice (Section 1):'}
          </span>
          <div
            role="radiogroup"
            aria-label={lang === 'pa' ? 'ਵਿਦਿਆਰਥੀ ਕਮੈਂਟ ਸੂਚਨਾ ਚੋਣ' : 'Student Comment Notice choice'}
            className="inline-flex items-center p-0.5 bg-zinc-100 rounded-lg"
          >
            <button
              type="button"
              role="radio"
              aria-checked={includeCommentNotice}
              onClick={() => setIncludeCommentNotice(true)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                includeCommentNotice
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {lang === 'pa' ? '1 · ਕਮੈਂਟ ਸੂਚਨਾ ਸ਼ਾਮਲ' : '1 · Include Notice'}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={!includeCommentNotice}
              onClick={() => setIncludeCommentNotice(false)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                !includeCommentNotice
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {lang === 'pa' ? '2 · ਕਮੈਂਟ ਸੂਚਨਾ ਤੋਂ ਬਗੈਰ' : '2 · Without Notice'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            value={extraNotes}
            onChange={(e) => setExtraNotes(e.target.value)}
            aria-label={lang === 'pa' ? 'ਵਾਧੂ ਹਦਾਇਤ' : 'Extra instruction'}
            placeholder={
              lang === 'pa'
                ? 'ਵਾਧੂ ਹਦਾਇਤ (ਜਿਵੇਂ: 5ਵੀਂ ਜਮਾਤ ਲਈ ਸੌਖਾ ਰੱਖੋ, ਜਾਂ ਸਵਾਲਾਂ ਦੀ ਵਿਆਖਿਆ ਹੋਰ ਵਿਸਥਾਰ ਨਾਲ ਕਰੋ)'
                : 'Extra note (e.g. keep simple for Grade 5, expand Q&A explanations)'
            }
            className="flex-1 min-w-[220px] px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900 focus:bg-white"
          />

          <button
            type="button"
            onClick={handleGenerateDraftScript}
            disabled={isDrafting}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isDrafting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            )}
            {isDrafting
              ? lang === 'pa'
                ? 'ਸਕ੍ਰਿਪਟ ਤਿਆਰ ਹੋ ਰਹੀ ਹੈ...'
                : 'Drafting Script...'
              : lang === 'pa'
                ? 'ਸਟੈੱਪ 1: ਸਕ੍ਰਿਪਟ ਤਿਆਰ ਕਰੋ'
                : 'Step 1: Generate Script'}
          </button>
        </div>
      </div>

      {/* Step 2: Review & Edit Generated Script + Voiceover + Step 2 Bifurcated JSON */}
      <div className="pt-5 border-t border-zinc-200 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-zinc-900">
            {lang === 'pa'
              ? '2. ਤਿਆਰ ਸਕ੍ਰਿਪਟ ਚੈੱਕ ਅਤੇ ਐਡਿਟ ਕਰੋ (ਆਵਾਜ਼ / JSON ਤੋਂ ਪਹਿਲਾਂ)'
              : '2. Review & Edit Generated Script (Before Voice / JSON)'}
          </h2>

          {draftScript.trim() ? (
            <div className="text-xs text-zinc-500 font-mono tabular-nums">
              {outputFormat === 'dialogue' && reviewParsed ? (
                <span>
                  {reviewParsed.detectedSpeakerA}: {reviewParsed.speakerACount} ·{' '}
                  {reviewParsed.detectedSpeakerB}: {reviewParsed.speakerBCount}
                </span>
              ) : (
                <span>
                  {singleStats.words} {lang === 'pa' ? 'ਸ਼ਬਦ' : 'words'} · ~
                  {formatTimecode(singleStats.estimatedSeconds)}
                </span>
              )}
            </div>
          ) : null}
        </div>

        {/* Clean unboxed auto-detection metadata line */}
        {detectedType ? (
          <div
            data-testid="detected-content-info"
            className="flex flex-wrap items-center gap-2 text-xs text-zinc-600"
          >
            <span className="font-semibold text-[#C2410C]">
              {lang === 'pa' ? 'ਆਪਣੇ ਆਪ ਪਛਾਣ:' : 'Auto-detected:'}{' '}
              {labelForDetectedType(detectedType, lang)}
            </span>
            {detectedTitle ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-zinc-800 font-medium">{detectedTitle}</span>
              </>
            ) : null}
            <span aria-hidden="true">·</span>
            <span>
              {includeCommentNotice
                ? lang === 'pa'
                  ? 'ਚੋਣ 1 (ਕਮੈਂਟ ਸੂਚਨਾ ਸਮੇਤ)'
                  : 'Option 1 (With Notice)'
                : lang === 'pa'
                  ? 'ਚੋਣ 2 (ਕਮੈਂਟ ਸੂਚਨਾ ਤੋਂ ਬਗੈਰ)'
                  : 'Option 2 (No Notice)'}
            </span>
          </div>
        ) : null}

        <textarea
          rows={9}
          data-testid="review-script-textarea"
          value={draftScript}
          onChange={(e) => setDraftScript(e.target.value)}
          aria-label={lang === 'pa' ? 'ਚੈੱਕ ਕਰਨ ਲਈ ਸਕ੍ਰਿਪਟ' : 'Generated script for review'}
          placeholder={
            lang === 'pa'
              ? 'ਉੱਪਰ PDF, ਫੋਟੋ ਜਾਂ ਸਿੱਧਾ ਮੈਟਰ ਚੁਣ ਕੇ "ਸਟੈੱਪ 1: ਸਕ੍ਰਿਪਟ ਤਿਆਰ ਕਰੋ" ਦਬਾਓ — ਸਿਸਟਮ ਆਪਣੇ ਆਪ Morning Slide ਜਾਂ ਪਾਠ ਪਛਾਣ ਕੇ ਪੂਰੀ ਪੰਜਾਬੀ ਸਕ੍ਰਿਪਟ ਇੱਥੇ ਤਿਆਰ ਕਰ ਦੇਵੇਗਾ।'
              : 'Pick a PDF, Photo, or Direct Text above and click "Step 1: Generate Script" — the system automatically detects Morning Slide vs Textbook Lesson and drafts your script here.'
          }
          className="w-full px-4 py-3 text-sm sm:text-base leading-[1.72] text-zinc-950 placeholder:text-zinc-400 bg-zinc-50/80 border border-zinc-200 rounded-xl resize-y focus:outline-none focus:border-zinc-900 focus:bg-white"
        />

        {draftScript.trim() ? (
          <div className="flex flex-col gap-3 pt-2 border-t border-zinc-100">
            {/* Voice Mode Confirmation */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-zinc-800">
                {lang === 'pa'
                  ? 'ਆਵਾਜ਼ ਕਿਸ ਮੋਡ ਵਿੱਚ ਬਣਾਉਣੀ ਹੈ?'
                  : 'Choose voiceover mode before generating:'}
              </span>
              <div
                role="radiogroup"
                aria-label={lang === 'pa' ? 'ਆਵਾਜ਼ ਮੋਡ ਚੁਣੋ' : 'Choose voiceover mode'}
                className="inline-flex items-center p-0.5 bg-zinc-100 rounded-lg"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={outputFormat === 'dialogue'}
                  onClick={() => setOutputFormat('dialogue')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    outputFormat === 'dialogue'
                      ? 'bg-white text-zinc-950 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {lang === 'pa' ? 'ਮਲਟੀ-ਸਪੀਕਰ (2 ਆਵਾਜ਼ਾਂ)' : 'Multi-Speaker (2 Voices)'}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={outputFormat === 'single'}
                  onClick={() => setOutputFormat('single')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    outputFormat === 'single'
                      ? 'bg-white text-zinc-950 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {lang === 'pa' ? 'ਸਿੰਗਲ ਸਪੀਕਰ (1 ਆਵਾਜ਼)' : 'Single Speaker (1 Voice)'}
                </button>
              </div>
            </div>

            {/* Action Row: Open in Studio, Generate Voice, OR Step 2 Bifurcated JSON */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={handleGenerateStep2Json}
                disabled={isBuildingJson}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-900 bg-white border border-zinc-300 hover:border-zinc-900 rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {isBuildingJson ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Braces className="w-3.5 h-3.5 text-[#C2410C]" aria-hidden="true" />
                )}
                {isBuildingJson
                  ? lang === 'pa'
                    ? 'slideSteps JSON ਬਣ ਰਿਹਾ...'
                    : 'Building slideSteps JSON...'
                  : lang === 'pa'
                    ? 'ਦੂਸਰਾ ਸਟੈੱਪ: slideSteps JSON ਬਣਾਓ'
                    : 'Step 2: Generate slideSteps JSON'}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleApprove(false)}
                  disabled={isGeneratingVoice}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  {lang === 'pa' ? 'ਸਟੂਡੀਓ ਵਿੱਚ ਖੋਲ੍ਹੋ' : 'Open in Studio'}
                </button>

                <button
                  type="button"
                  onClick={() => handleApprove(true)}
                  disabled={isGeneratingVoice}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isGeneratingVoice ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {isGeneratingVoice
                    ? generationProgress ||
                      (lang === 'pa' ? 'ਆਵਾਜ਼ ਤਿਆਰ ਹੋ ਰਹੀ ਹੈ...' : 'Generating Voice...')
                    : lang === 'pa'
                      ? 'ਮਨਜ਼ੂਰ ਕਰੋ ਤੇ ਆਵਾਜ਼ ਤਿਆਰ ਕਰੋ'
                      : 'Approve & Generate Voice'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Step 2 Output: Bifurcated slideSteps JSON (Screen-Typed HTML vs Audio-Only) */}
      {bifurcatedJson ? (
        <div className="pt-5 border-t border-zinc-200 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Braces className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-zinc-900">
                {lang === 'pa'
                  ? 'ਸਟੈੱਪ 2: Bifurcated slideSteps JSON (Version 4.0)'
                  : 'Step 2: Bifurcated slideSteps JSON (Version 4.0)'}
              </h3>
              {jsonSlideCount > 0 ? (
                <span className="text-xs text-zinc-500 font-mono tabular-nums">
                  · {jsonSlideCount} {lang === 'pa' ? 'ਸਲਾਈਡਾਂ' : 'slides'}
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedJson ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {copiedJson
                  ? lang === 'pa'
                    ? 'JSON ਕਾਪੀ ਹੋ ਗਿਆ'
                    : 'Copied JSON'
                  : lang === 'pa'
                    ? 'JSON ਕਾਪੀ ਕਰੋ'
                    : 'Copy JSON'}
              </button>

              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                {lang === 'pa' ? '.json ਡਾਊਨਲੋਡ' : 'Download .json'}
              </button>
            </div>
          </div>

          <pre
            data-testid="bifurcated-json-output"
            className="p-3.5 text-xs leading-relaxed text-zinc-800 bg-zinc-50 border border-zinc-200 rounded-xl whitespace-pre overflow-x-auto max-h-72 font-mono"
          >
            {bifurcatedJson}
          </pre>
        </div>
      ) : null}

      {/* Master Expressive Direction Prompt Reference (Copyable) */}
      <div className="pt-5 border-t border-zinc-200 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900">
            {lang === 'pa'
              ? 'ਮਾਸਟਰ ਹਾਵ-ਭਾਵ ਪ੍ਰੋਂਪਟ (ਧੀਮੀ, ਉੱਚੀ, ਜੋਸ਼, ਹਾਸਾ, ਹੈਰਾਨੀ, ਉਦਾਸੀ)'
              : 'Master Expressive Direction Prompt (All Vocal Dynamics)'}
          </h3>
          <button
            type="button"
            onClick={handleCopyMasterPrompt}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {copiedPrompt ? (
              <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {copiedPrompt
              ? lang === 'pa'
                ? 'ਕਾਪੀ ਹੋ ਗਿਆ'
                : 'Copied'
              : lang === 'pa'
                ? 'ਪ੍ਰੋਂਪਟ ਕਾਪੀ ਕਰੋ'
                : 'Copy Prompt'}
          </button>
        </div>

        <pre className="p-3.5 text-xs leading-relaxed text-zinc-700 bg-zinc-50 border border-zinc-200 rounded-xl whitespace-pre-wrap font-sans max-h-40 overflow-y-auto">
          {lang === 'pa' ? MASTER_EXPRESSIVE_PROMPT_PA : MASTER_EXPRESSIVE_PROMPT_EN}
        </pre>
      </div>
    </div>
  );
}
