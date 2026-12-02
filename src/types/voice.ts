export type UiLanguage = 'pa' | 'en';

export type PrebuiltVoiceName = 'Puck' | 'Fenrir' | 'Charon' | 'Kore' | 'Zephyr';

export type StudioMode = 'single' | 'dialogue' | 'matter';

export type TtsEngine = 'expressive' | 'fast';

export type DialectId = 'majhi' | 'malwai' | 'doabi' | 'standard';

export interface VoicePersona {
  id: PrebuiltVoiceName;
  namePa: string;
  nameEn: string;
  genderPa: string;
  genderEn: string;
  timbrePa: string;
  timbreEn: string;
  bestForPa: string;
  bestForEn: string;
  baseDirection: string;
}

export interface EmotionPreset {
  id: string;
  labelPa: string;
  labelEn: string;
  summaryPa: string;
  summaryEn: string;
  styleDirective: string;
  defaultEnergy: number;
  defaultPace: number;
}

export interface DialectOption {
  id: DialectId;
  labelPa: string;
  labelEn: string;
  directive: string;
}

export interface VocalCue {
  id: string;
  token: string;
  labelPa: string;
  labelEn: string;
  descriptionPa: string;
  descriptionEn: string;
}

export interface SampleScript {
  id: string;
  categoryPa: string;
  categoryEn: string;
  titlePa: string;
  titleEn: string;
  emotionId: string;
  voiceId: PrebuiltVoiceName;
  text: string;
}

export interface DialogueTurn {
  id: string;
  speakerSlot: 'A' | 'B';
  text: string;
  emotionNote?: string;
}

export interface DialogueSample {
  id: string;
  titlePa: string;
  titleEn: string;
  speakerAName: string;
  speakerBName: string;
  speakerAVoice: PrebuiltVoiceName;
  speakerBVoice: PrebuiltVoiceName;
  speakerAStyle: string;
  speakerBStyle: string;
  turns: Omit<DialogueTurn, 'id'>[];
}

export interface GeneratedTake {
  id: string;
  title: string;
  mode: StudioMode;
  voiceLabel: string;
  emotionLabel: string;
  scriptPreview: string;
  fullScript: string;
  audioUrl: string;
  durationSec: number;
  createdAt: number;
  engine: TtsEngine;
}
