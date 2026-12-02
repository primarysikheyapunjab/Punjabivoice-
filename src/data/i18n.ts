import type { UiLanguage } from '../types/voice';

export interface CopyBundle {
  brandName: string;
  navStudio: string;
  navDialogue: string;
  navMatter: string;
  navLibrary: string;
  navSamples: string;
  heroTitle: string;
  heroSubtitle: string;
  modeSingle: string;
  modeDialogue: string;
  modeMatter: string;
  scriptHeading: string;
  scriptPlaceholder: string;
  insertCueLabel: string;
  enhanceExpressive: string;
  enhancing: string;
  toGurmukhi: string;
  converting: string;
  clearScript: string;
  samplesHeading: string;
  voiceHeading: string;
  emotionHeading: string;
  dialectLabel: string;
  energyLabel: string;
  paceLabel: string;
  customDirectionLabel: string;
  customDirectionPlaceholder: string;
  engineLabel: string;
  engineExpressive: string;
  engineFast: string;
  generateButton: string;
  generatingButton: string;
  dialogueHeading: string;
  speakerALabel: string;
  speakerBLabel: string;
  speakerNamePlaceholder: string;
  speakerStylePlaceholder: string;
  addLine: string;
  dialogueTurnPlaceholder: string;
  dialogueSmartScript: string;
  dialogueLineByLine: string;
  dialogueScriptPlaceholder: string;
  dialogueInsertSpeaker: string;
  generateDialogueButton: string;
  playerHeading: string;
  playerEmptyTitle: string;
  playerEmptyHint: string;
  downloadWav: string;
  playbackSpeed: string;
  libraryHeading: string;
  libraryEmptyTitle: string;
  libraryEmptyHint: string;
  loadScript: string;
  deleteTake: string;
  charsUnit: string;
  wordsUnit: string;
  estDuration: string;
  energyCalm: string;
  energyBalanced: string;
  energyHigh: string;
  paceSlow: string;
  paceNatural: string;
  paceFast: string;
  errEmptyScript: string;
  errScriptTooLong: string;
  errEmptyDialogue: string;
  errMissingSecondSpeaker: string;
  errEmptySpeakerName: string;
  footerNote: string;
}

export const COPY: Record<UiLanguage, CopyBundle> = {
  pa: {
    brandName: 'BoliVoice',
    navStudio: 'ਸਟੂਡੀਓ',
    navDialogue: 'ਦੋ ਆਵਾਜ਼ਾਂ',
    navMatter: 'PDF / ਮੈਟਰ',
    navSamples: 'ਨਮੂਨੇ',
    navLibrary: 'ਤਿਆਰ ਆਵਾਜ਼ਾਂ',
    heroTitle: 'ਪੰਜਾਬੀ ਵਿੱਚ ਅਸਲੀ, ਜੋਸ਼ੀਲੀ ਅਤੇ ਭਾਵਪੂਰਤ ਆਵਾਜ਼',
    heroSubtitle:
      'ਆਪਣਾ ਪੰਜਾਬੀ ਮੈਟਰ ਲਿਖੋ ਜਾਂ ਪੇਸਟ ਕਰੋ — ਹਾਵ-ਭਾਵ, ਸਾਹ, ਹਾਸੇ ਅਤੇ ਪੂਰੇ ਜੋਸ਼ ਨਾਲ ਬਿਲਕੁਲ ਮਨੁੱਖੀ ਆਵਾਜ਼ ਵਿੱਚ ਵਾਇਸਓਵਰ ਤਿਆਰ ਕਰੋ।',
    modeSingle: 'ਇੱਕ ਆਵਾਜ਼',
    modeDialogue: 'ਦੋ ਆਵਾਜ਼ਾਂ / ਪੋਡਕਾਸਟ',
    modeMatter: 'PDF / ਮੈਟਰ ਤੋਂ ਸਕ੍ਰਿਪਟ',
    scriptHeading: 'ਤੁਹਾਡਾ ਮੈਟਰ (ਪੰਜਾਬੀ / ਗੁਰਮੁਖੀ)',
    scriptPlaceholder:
      'ਇੱਥੇ ਆਪਣਾ ਪੰਜਾਬੀ ਮੈਟਰ ਲਿਖੋ ਜਾਂ ਪੇਸਟ ਕਰੋ... (ਤੁਸੀਂ ਰੋਮਨ ਪੰਜਾਬੀ ਲਿਖ ਕੇ "ਗੁਰਮੁਖੀ ਬਣਾਓ" ਵੀ ਦਬਾ ਸਕਦੇ ਹੋ)',
    insertCueLabel: 'ਹਾਵ-ਭਾਵ ਜੋੜੋ:',
    enhanceExpressive: 'ਹਾਵ-ਭਾਵ ਭਰੋ',
    enhancing: 'ਸੁਧਾਰ ਹੋ ਰਿਹਾ...',
    toGurmukhi: 'ਗੁਰਮੁਖੀ ਬਣਾਓ',
    converting: 'ਬਦਲ ਰਿਹਾ...',
    clearScript: 'ਸਾਫ਼ ਕਰੋ',
    samplesHeading: 'ਤਿਆਰ ਪੰਜਾਬੀ ਨਮੂਨੇ',
    voiceHeading: 'ਆਵਾਜ਼ ਚੁਣੋ',
    emotionHeading: 'ਹਾਵ-ਭਾਵ ਅਤੇ ਅੰਦਾਜ਼',
    dialectLabel: 'ਪੰਜਾਬੀ ਲਹਿਜ਼ਾ',
    energyLabel: 'ਜੋਸ਼ / ਊਰਜਾ',
    paceLabel: 'ਬੋਲਣ ਦੀ ਰਫ਼ਤਾਰ',
    customDirectionLabel: 'ਖ਼ਾਸ ਨਿਰਦੇਸ਼ (ਵਿਕਲਪਿਕ)',
    customDirectionPlaceholder:
      'ਜਿਵੇਂ: ਮੇਲੇ ਦੇ ਐਂਕਰ ਵਾਂਗ ਜੋਸ਼ ਨਾਲ ਬੋਲੋ, ਜਾਂ ਦਿਲੋਂ ਨਰਮ ਹੋ ਕੇ...',
    engineLabel: 'ਆਵਾਜ਼ ਇੰਜਣ',
    engineExpressive: 'ਪੂਰੇ ਹਾਵ-ਭਾਵ (Expressive)',
    engineFast: 'ਤੇਜ਼ (Fast)',
    generateButton: 'ਆਵਾਜ਼ ਤਿਆਰ ਕਰੋ',
    generatingButton: 'ਆਵਾਜ਼ ਬਣ ਰਹੀ ਹੈ...',
    dialogueHeading: 'ਦੋ ਆਵਾਜ਼ਾਂ ਵਿੱਚ ਪੰਜਾਬੀ ਸੰਵਾਦ',
    speakerALabel: 'ਬੁਲਾਰਾ 1',
    speakerBLabel: 'ਬੁਲਾਰਾ 2',
    speakerNamePlaceholder: 'ਨਾਮ',
    speakerStylePlaceholder: 'ਅੰਦਾਜ਼ (ਜਿਵੇਂ: ਜੋਸ਼ੀਲਾ ਹੋਸਟ)',
    addLine: 'ਨਵੀਂ ਲਾਈਨ ਜੋੜੋ',
    dialogueTurnPlaceholder: 'ਇਸ ਬੁਲਾਰੇ ਦਾ ਡਾਇਲਾਗ ਲਿਖੋ...',
    dialogueSmartScript: 'ਇੱਕੋ ਸਕ੍ਰਿਪਟ ਬਾਕਸ (ਆਟੋ-ਪਛਾਣ)',
    dialogueLineByLine: 'ਲਾਈਨ-ਦਰ-ਲਾਈਨ ਬਾਕਸ',
    dialogueScriptPlaceholder:
      '[ਅਧਿਆਪਕ | ਜੋਸ਼ ਨਾਲ]: ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਬੱਚਿਓ!\n\n[ਵਿਦਿਆਰਥੀ | ਉਤਸੁਕ]: ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਸਰ ਜੀ! ਮੇਰਾ ਇੱਕ ਸਵਾਲ ਹੈ...',
    dialogueInsertSpeaker: 'ਕਮਾਂਡ ਜੋੜੋ:',
    generateDialogueButton: 'ਸੰਵਾਦ ਆਵਾਜ਼ ਤਿਆਰ ਕਰੋ',
    playerHeading: 'ਸਟੂਡੀਓ ਪਲੇਅਰ',
    playerEmptyTitle: 'ਅਜੇ ਕੋਈ ਆਵਾਜ਼ ਤਿਆਰ ਨਹੀਂ ਕੀਤੀ ਗਈ',
    playerEmptyHint:
      'ਖੱਬੇ ਪਾਸੇ ਆਪਣਾ ਪੰਜਾਬੀ ਮੈਟਰ ਲਿਖੋ, ਹਾਵ-ਭਾਵ ਚੁਣੋ ਅਤੇ "ਆਵਾਜ਼ ਤਿਆਰ ਕਰੋ" ਦਬਾਓ।',
    downloadWav: 'WAV ਡਾਊਨਲੋਡ ਕਰੋ',
    playbackSpeed: 'ਰਫ਼ਤਾਰ',
    libraryHeading: 'ਤਿਆਰ ਕੀਤੀਆਂ ਆਵਾਜ਼ਾਂ',
    libraryEmptyTitle: 'ਤੁਹਾਡੀਆਂ ਤਿਆਰ ਕੀਤੀਆਂ ਆਵਾਜ਼ਾਂ ਇੱਥੇ ਦਿਸਣਗੀਆਂ',
    libraryEmptyHint: 'ਹਰ ਨਵੀਂ ਬਣੀ ਆਵਾਜ਼ ਨੂੰ ਤੁਸੀਂ ਇੱਥੇ ਦੁਬਾਰਾ ਸੁਣ ਅਤੇ ਡਾਊਨਲੋਡ ਕਰ ਸਕਦੇ ਹੋ।',
    loadScript: 'ਸਕ੍ਰਿਪਟ ਖੋਲ੍ਹੋ',
    deleteTake: 'ਹਟਾਓ',
    charsUnit: 'ਅੱਖਰ',
    wordsUnit: 'ਸ਼ਬਦ',
    estDuration: 'ਅੰਦਾਜ਼ਨ ਸਮਾਂ',
    energyCalm: 'ਸ਼ਾਂਤ',
    energyBalanced: 'ਸੰਤੁਲਿਤ',
    energyHigh: 'ਭਰਪੂਰ ਜੋਸ਼',
    paceSlow: 'ਹੌਲੀ',
    paceNatural: 'ਕੁਦਰਤੀ',
    paceFast: 'ਤੇਜ਼',
    errEmptyScript: 'ਕਿਰਪਾ ਕਰਕੇ ਆਵਾਜ਼ ਬਣਾਉਣ ਲਈ ਪਹਿਲਾਂ ਆਪਣਾ ਪੰਜਾਬੀ ਮੈਟਰ ਲਿਖੋ।',
    errScriptTooLong: 'ਮੈਟਰ 12,000 ਅੱਖਰਾਂ ਤੋਂ ਘੱਟ ਹੋਣਾ ਚਾਹੀਦਾ ਹੈ।',
    errEmptyDialogue: 'ਕਿਰਪਾ ਕਰਕੇ ਸੰਵਾਦ ਲਈ ਘੱਟੋ-ਘੱਟ ਦੋ ਲਾਈਨਾਂ ਲਿਖੋ।',
    errMissingSecondSpeaker: 'ਦੋ ਆਵਾਜ਼ਾਂ ਵਾਲੇ ਸੰਵਾਦ ਲਈ ਦੋਵੇਂ ਬੁਲਾਰਿਆਂ ਦੀ ਘੱਟੋ-ਘੱਟ ਇੱਕ ਲਾਈਨ ਜ਼ਰੂਰੀ ਹੈ।',
    errEmptySpeakerName: 'ਕਿਰਪਾ ਕਰਕੇ ਦੋਵੇਂ ਬੁਲਾਰਿਆਂ ਦੇ ਨਾਮ ਭਰੋ।',
    footerNote: 'BoliVoice Studio · ਪੰਜਾਬੀ ਅਤੇ ਬਹੁ-ਭਾਸ਼ਾਈ ਭਾਵਪੂਰਤ ਵਾਇਸਓਵਰ ਸਟੂਡੀਓ',
  },
  en: {
    brandName: 'BoliVoice',
    navStudio: 'Studio',
    navDialogue: 'Dialogue',
    navMatter: 'PDF / Matter',
    navSamples: 'Samples',
    navLibrary: 'History',
    heroTitle: 'Lifelike, Energetic Punjabi AI Voiceovers',
    heroSubtitle:
      'Paste your Gurmukhi or Romanized Punjabi script to generate expressive, human-grade speech filled with real breath, warmth, and energy.',
    modeSingle: 'Single Voice',
    modeDialogue: 'Two-Voice Podcast',
    modeMatter: 'PDF / Matter to Script',
    scriptHeading: 'Your Script (Punjabi / Gurmukhi)',
    scriptPlaceholder:
      'Type or paste your Punjabi script here... (You can also write Roman Punjabi and click "To Gurmukhi")',
    insertCueLabel: 'Insert cue:',
    enhanceExpressive: 'Add Expression',
    enhancing: 'Enhancing...',
    toGurmukhi: 'To Gurmukhi',
    converting: 'Converting...',
    clearScript: 'Clear',
    samplesHeading: 'Ready Punjabi Samples',
    voiceHeading: 'Voice Talent',
    emotionHeading: 'Emotion & Delivery Style',
    dialectLabel: 'Punjabi Inflection',
    energyLabel: 'Vocal Energy',
    paceLabel: 'Speaking Pace',
    customDirectionLabel: 'Custom Director Note (Optional)',
    customDirectionPlaceholder:
      'e.g. Like an energetic festival announcer, or soft and heartfelt...',
    engineLabel: 'Voice Engine',
    engineExpressive: 'Expressive Flagship',
    engineFast: 'Fast Standard',
    generateButton: 'Generate Voiceover',
    generatingButton: 'Generating Voice...',
    dialogueHeading: 'Two-Speaker Punjabi Dialogue',
    speakerALabel: 'Speaker 1',
    speakerBLabel: 'Speaker 2',
    speakerNamePlaceholder: 'Name',
    speakerStylePlaceholder: 'Delivery style (e.g. Energetic host)',
    addLine: 'Add Line',
    dialogueTurnPlaceholder: 'Write dialogue line for this speaker...',
    dialogueSmartScript: 'Single Smart Script',
    dialogueLineByLine: 'Line-by-Line Boxes',
    dialogueScriptPlaceholder:
      '[Teacher | Warm]: Hello class!\n\n[Student | Curious]: Hello sir, I have a question...',
    dialogueInsertSpeaker: 'Insert tag:',
    generateDialogueButton: 'Generate Dialogue Audio',
    playerHeading: 'Studio Player',
    playerEmptyTitle: 'No voiceover generated yet',
    playerEmptyHint:
      'Write or pick a Punjabi script on the left, choose an emotion, and click "Generate Voiceover".',
    downloadWav: 'Download WAV',
    playbackSpeed: 'Speed',
    libraryHeading: 'Generated Takes',
    libraryEmptyTitle: 'Your generated takes will appear here',
    libraryEmptyHint: 'Replay, compare emotions, or download any WAV take from this session.',
    loadScript: 'Load Script',
    deleteTake: 'Delete',
    charsUnit: 'chars',
    wordsUnit: 'words',
    estDuration: 'Est. length',
    energyCalm: 'Calm',
    energyBalanced: 'Balanced',
    energyHigh: 'High Energy',
    paceSlow: 'Slow',
    paceNatural: 'Natural',
    paceFast: 'Brisk',
    errEmptyScript: 'Please enter your Punjabi script before generating voice.',
    errScriptTooLong: 'Script must be under 12,000 characters.',
    errEmptyDialogue: 'Please add dialogue lines before generating.',
    errMissingSecondSpeaker: 'Dialogue mode needs at least one line for both speakers.',
    errEmptySpeakerName: 'Please enter names for both speakers.',
    footerNote: 'BoliVoice Studio · Expressive Punjabi & Multilingual Voiceover Studio',
  },
};
