import type {
  DialectOption,
  DialogueSample,
  EmotionPreset,
  SampleScript,
  VocalCue,
  VoicePersona,
} from '../types/voice';

export const VOICE_PERSONAS: VoicePersona[] = [
  {
    id: 'Puck',
    namePa: 'ਰਣਵੀਰ (Puck)',
    nameEn: 'Ranveer (Puck)',
    genderPa: 'ਮਰਦ ਆਵਾਜ਼',
    genderEn: 'Male',
    timbrePa: 'ਜੋਸ਼ੀਲੀ, ਖੁੱਲ੍ਹੇ ਦਿਲ ਵਾਲੀ',
    timbreEn: 'Energetic, lively & charismatic',
    bestForPa: 'ਯੂਟਿਊਬ, ਰੀਲਜ਼, ਮੋਟੀਵੇਸ਼ਨ',
    bestForEn: 'YouTube, Reels, promos',
    baseDirection:
      'vibrant, charismatic Punjabi male voice with lively pitch inflection and natural human warmth',
  },
  {
    id: 'Fenrir',
    namePa: 'ਜੋਰਾਵਰ (Fenrir)',
    nameEn: 'Jorawar (Fenrir)',
    genderPa: 'ਮਰਦ ਆਵਾਜ਼',
    genderEn: 'Male',
    timbrePa: 'ਭਾਰੀ, ਦਮਦਾਰ ਅਤੇ ਰੌਅਬਦਾਰ',
    timbreEn: 'Deep, bold & commanding',
    bestForPa: 'ਭਾਸ਼ਣ, ਇਤਿਹਾਸ, ਡਾਕੂਮੈਂਟਰੀ',
    bestForEn: 'Speeches, history, cinematic narration',
    baseDirection:
      'deep, resonant, authoritative Punjabi male voice with rich chest resonance and powerful presence',
  },
  {
    id: 'Charon',
    namePa: 'ਗੁਰਪ੍ਰੀਤ (Charon)',
    nameEn: 'Gurpreet (Charon)',
    genderPa: 'ਮਰਦ ਆਵਾਜ਼',
    genderEn: 'Male',
    timbrePa: 'ਨਿੱਘੀ, ਸਹਿਜ ਅਤੇ ਕਹਾਣੀਕਾਰ',
    timbreEn: 'Warm, grounded storyteller',
    bestForPa: 'ਕਹਾਣੀਆਂ, ਸ਼ਾਇਰੀ, ਪੋਡਕਾਸਟ',
    bestForEn: 'Stories, poetry, podcasts',
    baseDirection:
      'warm, soulful, intimate Punjabi male storyteller voice with natural breath and expressive rhythm',
  },
  {
    id: 'Kore',
    namePa: 'ਸਿਮਰਨ (Kore)',
    nameEn: 'Simran (Kore)',
    genderPa: 'ਇਸਤਰੀ ਆਵਾਜ਼',
    genderEn: 'Female',
    timbrePa: 'ਸਾਫ਼, ਭਾਵਪੂਰਤ ਅਤੇ ਆਤਮਵਿਸ਼ਵਾਸੀ',
    timbreEn: 'Clear, expressive & poised',
    bestForPa: 'ਖ਼ਬਰਾਂ, ਕਹਾਣੀ, ਸਿੱਖਿਆ, ਐਡ',
    bestForEn: 'Broadcast, storytelling, explainers',
    baseDirection:
      'clear, graceful, emotionally expressive Punjabi female voice with crisp Gurmukhi pronunciation and natural warmth',
  },
  {
    id: 'Zephyr',
    namePa: 'ਹਰਲੀਨ (Zephyr)',
    nameEn: 'Harleen (Zephyr)',
    genderPa: 'ਇਸਤਰੀ ਆਵਾਜ਼',
    genderEn: 'Female',
    timbrePa: 'ਚੁਲਬੁਲੀ, ਤਾਜ਼ਾ ਅਤੇ ਊਰਜਾਵਾਨ',
    timbreEn: 'Bright, upbeat & conversational',
    bestForPa: 'ਵਿਦਿਆਰਥੀ, ਵਲੌਗ, ਸੰਵਾਦ',
    bestForEn: 'Student, vlogs, dialogues',
    baseDirection:
      'bright, youthful, lighter higher-pitched Punjabi voice full of genuine smile, sparkle, and friendly energy',
  },
];

export const EMOTION_PRESETS: EmotionPreset[] = [
  {
    id: 'energetic',
    labelPa: 'ਪੂਰਾ ਜੋਸ਼ੀਲਾ',
    labelEn: 'High-Energy Host',
    summaryPa: 'ਯੂਟਿਊਬ, ਰੀਲਜ਼ ਅਤੇ ਪ੍ਰੋਮੋ ਲਈ ਭਰਪੂਰ ਊਰਜਾ ਵਾਲਾ ਅੰਦਾਜ਼',
    summaryEn: 'Dynamic, upbeat host delivery for YouTube & Reels',
    styleDirective:
      'High-energy, enthusiastic, passionate Punjabi presenter speaking with big vocal smile, lively rising and falling intonation, crisp emphasis on key words, and infectious human excitement',
    defaultEnergy: 88,
    defaultPace: 1.08,
  },
  {
    id: 'motivational',
    labelPa: 'ਪ੍ਰੇਰਨਾਦਾਇਕ',
    labelEn: 'Motivational',
    summaryPa: 'ਦਿਲ ਨੂੰ ਝੰਜੋੜਨ ਵਾਲਾ, ਹੌਸਲਾ ਵਧਾਉਣ ਵਾਲਾ ਅੰਦਾਜ਼',
    summaryEn: 'Inspiring, powerful cadence that builds momentum',
    styleDirective:
      'Inspiring, deeply motivating Punjabi orator with strong emotional conviction, deliberate dramatic pauses before impactful lines, rising vocal power, and heartfelt sincerity',
    defaultEnergy: 82,
    defaultPace: 1.0,
  },
  {
    id: 'emotional',
    labelPa: 'ਦਿਲੋਂ ਭਾਵੁਕ',
    labelEn: 'Deeply Emotional',
    summaryPa: 'ਨਰਮ, ਸੰਵੇਦਨਸ਼ੀਲ ਅਤੇ ਦਿਲ ਨੂੰ ਛੂਹ ਲੈਣ ਵਾਲੇ ਹਾਵ-ਭਾਵ',
    summaryEn: 'Heartfelt, tender narration with gentle human pauses',
    styleDirective:
      'Tender, soulful, deeply emotional Punjabi speaker with soft vulnerable warmth, natural subtle breaths, unhurried heartfelt pacing, and authentic human feeling',
    defaultEnergy: 45,
    defaultPace: 0.9,
  },
  {
    id: 'storyteller',
    labelPa: 'ਕਹਾਣੀਕਾਰ',
    labelEn: 'Storyteller',
    summaryPa: 'ਲੋਕ-ਕਥਾਵਾਂ, ਕਿੱਸੇ ਅਤੇ ਦਿਲਚਸਪ ਵਿਰਤਾਂਤ ਲਈ',
    summaryEn: 'Warm, rhythmic narration for stories & folklore',
    styleDirective:
      'Engaging, expressive Punjabi folk storyteller speaking warmly as if to close friends, varying pitch for suspense and delight, rich conversational rhythm, and vivid expression',
    defaultEnergy: 65,
    defaultPace: 0.98,
  },
  {
    id: 'playful',
    labelPa: 'ਹਾਸ-ਰਸ / ਮਜ਼ਾਕੀਆ',
    labelEn: 'Playful & Witty',
    summaryPa: 'ਖੁਸ਼ਮਿਜ਼ਾਜ, ਹੱਸਮੁੱਖ ਅਤੇ ਦੋਸਤਾਨਾ ਗੱਲਬਾਤ',
    summaryEn: 'Cheerful, humorous, conversational banter',
    styleDirective:
      'Playful, cheerful, witty Punjabi speaker with audible smile, light comedic timing, animated conversational reactions, and relaxed natural chuckles where fitting',
    defaultEnergy: 78,
    defaultPace: 1.05,
  },
  {
    id: 'poetic',
    labelPa: 'ਸ਼ਾਇਰੀ / ਕਵਿਤਾ',
    labelEn: 'Poetic & Shayari',
    summaryPa: 'ਲੈਅ, ਠਹਿਰਾਅ ਅਤੇ ਗਹਿਰੇ ਅਹਿਸਾਸ ਨਾਲ ਸ਼ਾਇਰੀ ਪਾਠ',
    summaryEn: 'Lyrical, rhythmic delivery with soulful pauses',
    styleDirective:
      'Lyrical, soulful Punjabi shayari reciter with poetic cadence, meaningful pauses between couplets, velvet warmth, and deeply felt emotional nuance',
    defaultEnergy: 52,
    defaultPace: 0.88,
  },
  {
    id: 'broadcast',
    labelPa: 'ਖ਼ਬਰਾਂ / ਪ੍ਰੋਫੈਸ਼ਨਲ',
    labelEn: 'Broadcast News',
    summaryPa: 'ਸਾਫ਼-ਸੁਥਰਾ, ਭਰੋਸੇਮੰਦ ਅਤੇ ਪ੍ਰੋਫੈਸ਼ਨਲ ਉਚਾਰਨ',
    summaryEn: 'Crisp, authoritative news & documentary anchor',
    styleDirective:
      'Crisp, authoritative, confident Punjabi broadcast news anchor with crystal-clear Gurmukhi articulation, balanced steady cadence, and polished studio presence',
    defaultEnergy: 62,
    defaultPace: 1.02,
  },
];

export const DIALECT_OPTIONS: DialectOption[] = [
  {
    id: 'standard',
    labelPa: 'ਮਿਆਰੀ ਪੰਜਾਬੀ (ਕੁਦਰਤੀ)',
    labelEn: 'Natural Standard Punjabi',
    directive: 'authentic native Indian Punjabi (Gurmukhi) pronunciation with natural tonal cadence',
  },
  {
    id: 'majhi',
    labelPa: 'ਮਾਝੀ ਲਹਿਜ਼ਾ',
    labelEn: 'Majhi Inflection',
    directive: 'authentic native Punjabi with subtle Amritsar/Majhi warmth and clear rhythmic tone',
  },
  {
    id: 'malwai',
    labelPa: 'ਮਲਵਈ ਲਹਿਜ਼ਾ',
    labelEn: 'Malwai Inflection',
    directive:
      'authentic native Punjabi with warm earthy Malwai conversational flow and friendly open vowels',
  },
  {
    id: 'doabi',
    labelPa: 'ਦੋਆਬੀ ਲਹਿਜ਼ਾ',
    labelEn: 'Doabi Inflection',
    directive: 'authentic native Punjabi with crisp, lively Doabi cadence and natural expressiveness',
  },
];

export const VOCAL_CUES: VocalCue[] = [
  {
    id: 'breath',
    token: '<breath>',
    labelPa: 'ਕੁਦਰਤੀ ਸਾਹ',
    labelEn: 'Breath',
    descriptionPa: 'ਵਾਕ ਤੋਂ ਪਹਿਲਾਂ ਅਸਲੀ ਮਨੁੱਖੀ ਸਾਹ',
    descriptionEn: 'Natural human breath before a line',
  },
  {
    id: 'laugh',
    token: '<laugh>',
    labelPa: 'ਹਲਕਾ ਹਾਸਾ',
    labelEn: 'Laugh',
    descriptionPa: 'ਖੁਸ਼ੀ ਜਾਂ ਮਜ਼ਾਕ ਵਾਲਾ ਕੁਦਰਤੀ ਹਾਸਾ',
    descriptionEn: 'Natural warm chuckle or laugh',
  },
  {
    id: 'gasp',
    token: '<gasp>',
    labelPa: 'ਹੈਰਾਨੀ',
    labelEn: 'Gasp',
    descriptionPa: 'ਅਚਾਨਕ ਹੈਰਾਨੀ ਜਾਂ ਜੋਸ਼ ਦਾ ਭਾਵ',
    descriptionEn: 'Sudden surprise or dramatic intake',
  },
  {
    id: 'pause',
    token: ' ... ',
    labelPa: 'ਠਹਿਰਾਅ',
    labelEn: 'Pause',
    descriptionPa: 'ਗੱਲ ’ਤੇ ਜ਼ੋਰ ਦੇਣ ਲਈ ਛੋਟਾ ਰੁਕਣਾ',
    descriptionEn: 'Dramatic beat pause for emphasis',
  },
];

export const SAMPLE_SCRIPTS: SampleScript[] = [
  {
    id: 'youtube-energetic',
    categoryPa: 'ਯੂਟਿਊਬ / ਰੀਲ',
    categoryEn: 'YouTube Intro',
    titlePa: 'ਜੋਸ਼ੀਲਾ ਸਵਾਗਤ',
    titleEn: 'High-Energy Welcome',
    emotionId: 'energetic',
    voiceId: 'Puck',
    text: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਦੋਸਤੋ! <breath> ਅੱਜ ਦਾ ਵੀਡੀਓ ਤੁਹਾਡੀ ਜ਼ਿੰਦਗੀ ਬਦਲਣ ਵਾਲਾ ਹੈ! ਸੱਚ ਦੱਸਾਂ ... ਜਦੋਂ ਮੈਂ ਪਹਿਲੀ ਵਾਰ ਇਹ ਤਰੀਕਾ ਅਜ਼ਮਾਇਆ, ਤਾਂ ਮੈਨੂੰ ਖੁਦ ਯਕੀਨ ਨਹੀਂ ਆਇਆ! <laugh> ਤਾਂ ਚਲੋ, ਬਿਨਾਂ ਇੱਕ ਪਲ ਗਵਾਏ, ਪੂਰੇ ਜੋਸ਼ ਨਾਲ ਸ਼ੁਰੂ ਕਰਦੇ ਹਾਂ!',
  },
  {
    id: 'motivational-speech',
    categoryPa: 'ਪ੍ਰੇਰਨਾ',
    categoryEn: 'Motivation',
    titlePa: 'ਹੌਸਲੇ ਦੀ ਉਡਾਣ',
    titleEn: 'Rise Again',
    emotionId: 'motivational',
    voiceId: 'Fenrir',
    text: 'ਯਾਦ ਰੱਖਿਓ ... ਹਾਰ ਉਦੋਂ ਨਹੀਂ ਹੁੰਦੀ ਜਦੋਂ ਤੁਸੀਂ ਡਿੱਗ ਪੈਂਦੇ ਹੋ। <breath> ਹਾਰ ਉਦੋਂ ਹੁੰਦੀ ਹੈ ਜਦੋਂ ਤੁਸੀਂ ਉੱਠਣ ਤੋਂ ਇਨਕਾਰ ਕਰ ਦਿੰਦੇ ਹੋ! ਅੱਜ ਮੁਸ਼ਕਿਲਾਂ ਵੱਡੀਆਂ ਨੇ, ਪਰ ਤੁਹਾਡਾ ਇਰਾਦਾ ਉਸ ਤੋਂ ਵੀ ਵੱਡਾ ਹੈ। ਉੱਠੋ, ਕਮਰ ਕੱਸੋ, ਤੇ ਦੁਨੀਆ ਨੂੰ ਦਿਖਾ ਦਿਓ ਕਿ ਪੰਜਾਬੀ ਹੌਸਲਾ ਕੀ ਹੁੰਦਾ ਹੈ!',
  },
  {
    id: 'punjabi-shayari',
    categoryPa: 'ਸ਼ਾਇਰੀ',
    categoryEn: 'Shayari',
    titlePa: 'ਦਿਲ ਦੀਆਂ ਗੱਲਾਂ',
    titleEn: 'Soulful Couplet',
    emotionId: 'poetic',
    voiceId: 'Charon',
    text: 'ਕੁਝ ਰਿਸ਼ਤੇ ਸ਼ਬਦਾਂ ਦੇ ਮੁਹਤਾਜ ਨਹੀਂ ਹੁੰਦੇ ... <breath> ਉਹ ਤਾਂ ਬੱਸ ਖਾਮੋਸ਼ੀ ਵਿੱਚ ਵੀ ਦਿਲ ਤੱਕ ਪਹੁੰਚ ਜਾਂਦੇ ਨੇ। ਵਕਤ ਭਾਵੇਂ ਕਿੰਨਾ ਵੀ ਬਦਲ ਜਾਵੇ, ਪਰ ਸੱਚੇ ਅਹਿਸਾਸ ਕਦੇ ਪੁਰਾਣੇ ਨਹੀਂ ਹੁੰਦੇ।',
  },
  {
    id: 'punjabi-story',
    categoryPa: 'ਕਹਾਣੀ',
    categoryEn: 'Folklore',
    titlePa: 'ਪਿੰਡ ਦੀ ਸਵੇਰ',
    titleEn: 'Village Morning',
    emotionId: 'storyteller',
    voiceId: 'Kore',
    text: 'ਸਵੇਰ ਦੀ ਪਹਿਲੀ ਕਿਰਨ ਅਜੇ ਖੇਤਾਂ ’ਤੇ ਪਈ ਹੀ ਸੀ ... <breath> ਠੰਢੀ-ਠੰਢੀ ਹਵਾ ਵਿੱਚ ਕਣਕ ਦੀਆਂ ਬੱਲੀਆਂ ਝੂਮ ਰਹੀਆਂ ਸਨ। ਦੂਰੋਂ ਗੁਰਦੁਆਰਾ ਸਾਹਿਬ ਤੋਂ ਆਉਂਦੀ ਮਿੱਠੀ ਬਾਣੀ ਨੇ ਪੂਰੇ ਪਿੰਡ ਵਿੱਚ ਇੱਕ ਅਨੋਖਾ ਸਕੂਨ ਭਰ ਦਿੱਤਾ ਸੀ।',
  },
  {
    id: 'news-bulletin',
    categoryPa: 'ਖ਼ਬਰਾਂ',
    categoryEn: 'News Brief',
    titlePa: 'ਤਾਜ਼ਾ ਬੁਲੇਟਿਨ',
    titleEn: 'Evening Bulletin',
    emotionId: 'broadcast',
    voiceId: 'Kore',
    text: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ, ਪੰਜਾਬ ਖ਼ਬਰਨਾਮੇ ਵਿੱਚ ਤੁਹਾਡਾ ਸਵਾਗਤ ਹੈ। ਅੱਜ ਦੀਆਂ ਮੁੱਖ ਖ਼ਬਰਾਂ ਵਿੱਚ, ਪੰਜਾਬ ਦੇ ਨੌਜਵਾਨਾਂ ਵੱਲੋਂ ਤਕਨਾਲੋਜੀ ਅਤੇ ਖੇਤੀਬਾੜੀ ਦੇ ਖੇਤਰ ਵਿੱਚ ਨਵੇਂ ਕੀਰਤੀਮਾਨ ਸਥਾਪਤ ਕੀਤੇ ਜਾ ਰਹੇ ਹਨ।',
  },
];

export const DIALOGUE_SAMPLES: DialogueSample[] = [
  {
    id: 'teacher-student-qa',
    titlePa: 'ਪਾਠ ਦੇ ਪ੍ਰਸ਼ਨ-ਉੱਤਰ (ਅਧਿਆਪਕ-ਵਿਦਿਆਰਥੀ)',
    titleEn: 'Lesson Q&A (Teacher & Student)',
    speakerAName: 'ਅਧਿਆਪਕ',
    speakerBName: 'ਵਿਦਿਆਰਥੀ',
    speakerAVoice: 'Charon',
    speakerBVoice: 'Zephyr',
    speakerAStyle:
      'Warm, mature adult Punjabi male school teacher (deep, steady, affectionate fatherly voice) who asks questions directly to students and explains clearly with patience and expressive classroom rhythm',
    speakerBStyle:
      'Young 9-year-old primary school student (innocent, noticeably higher-pitched childlike voice, curious, eager, respectful kid speaking to their teacher — clearly sounding like a young child, never an adult teacher)',
    turns: [
      {
        speakerSlot: 'A',
        emotionNote: 'ਨਿੱਘੇ ਅਤੇ ਜੋਸ਼ੀਲੇ ਅੰਦਾਜ਼ ਵਿੱਚ',
        text: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਪਿਆਰੇ ਬੱਚਿਓ! <breath> ਅੱਜ ਅਸੀਂ ਆਪਣੇ ਪਾਠ ਦੇ ਬਹੁਤ ਹੀ ਦਿਲਚਸਪ ਪ੍ਰਸ਼ਨ-ਉੱਤਰ ਮਿਲ ਕੇ ਕਰਾਂਗੇ। ਦੱਸੋ, ਸਾਰੇ ਤਿਆਰ ਹੋ?',
      },
      {
        speakerSlot: 'B',
        emotionNote: 'ਮਾਸੂਮ ਬੱਚੇ ਦੀ ਆਵਾਜ਼ ਵਿੱਚ, ਪੂਰੇ ਉਤਸ਼ਾਹ ਨਾਲ',
        text: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਸਰ ਜੀ! |ਹਾਂਜੀ| ਅਸੀਂ ਬਿਲਕੁਲ ਤਿਆਰ ਹਾਂ, ਤੁਸੀਂ ਪਹਿਲਾ ਸਵਾਲ ਪੁੱਛੋ!',
      },
      {
        speakerSlot: 'A',
        emotionNote: 'ਮੁਸਕਰਾਉਂਦੇ ਹੋਏ, ਸਿੱਧਾ ਸਵਾਲ ਪੁੱਛਦੇ ਹੋਏ',
        text: 'ਸ਼ਾਬਾਸ਼! ਤਾਂ ਚਲੋ ਬੱਚਿਓ, ਪਹਿਲਾ ਸਵਾਲ ਤੁਹਾਡੇ ਸਭ ਲਈ ... ਦੱਸੋ, ਸਾਨੂੰ ਰੁੱਖ ਕਿਉਂ ਲਗਾਉਣੇ ਚਾਹੀਦੇ ਹਨ? ਕੌਣ ਦੱਸੇਗਾ?',
      },
      {
        speakerSlot: 'B',
        emotionNote: 'ਉਤਸੁਕ ਅਤੇ ਖੁਸ਼ ਹੋ ਕੇ ਜਵਾਬ ਦਿੰਦੇ ਹੋਏ',
        text: 'ਸਰ ਜੀ, ਮੈਂ ਦੱਸਾਂ? ਰੁੱਖ ਸਾਨੂੰ ਤਾਜ਼ੀ ਹਵਾ, ਠੰਢੀ ਛਾਂ ਅਤੇ ਮਿੱਠੇ ਫਲ ਦਿੰਦੇ ਹਨ!',
      },
      {
        speakerSlot: 'A',
        emotionNote: 'ਸ਼ਾਬਾਸ਼ੀ ਦਿੰਦੇ ਹੋਏ ਅਤੇ ਪਿਆਰ ਨਾਲ ਸਮਝਾਉਂਦੇ ਹੋਏ',
        text: '<laugh> ਵਾਹ ਪੁੱਤਰ, ਬਿਲਕੁਲ ਸਹੀ ਜਵਾਬ ਦਿੱਤਾ! <breath> ਬੱਚਿਓ, ਰੁੱਖ ਸਾਡੀ ਧਰਤੀ ਦੇ ਸੱਚੇ ਦੋਸਤ ਹਨ। ਇਹ ਸਾਨੂੰ ਸਾਹ ਲੈਣ ਲਈ ਆਕਸੀਜਨ ਦਿੰਦੇ ਹਨ ਅਤੇ ਮੀਂਹ ਲਿਆਉਣ ਵਿੱਚ ਵੀ ਮਦਦ ਕਰਦੇ ਹਨ।',
      },
      {
        speakerSlot: 'B',
        emotionNote: 'ਹੈਰਾਨੀ ਅਤੇ ਖੁਸ਼ੀ ਨਾਲ',
        text: '<gasp> ਵਾਹ ਸਰ ਜੀ! ਫਿਰ ਤਾਂ ਸਾਨੂੰ ਹਰ ਸਾਲ ਘੱਟੋ-ਘੱਟ ਇੱਕ ਪੌਦਾ ਜ਼ਰੂਰ ਲਗਾਉਣਾ ਚਾਹੀਦਾ ਹੈ!',
      },
      {
        speakerSlot: 'A',
        emotionNote: 'ਪ੍ਰੇਰਨਾਦਾਇਕ ਅਤੇ ਨਿੱਘੀ ਆਵਾਜ਼ ਵਿੱਚ',
        text: 'ਬਿਲਕੁਲ ਸਹੀ ਕਿਹਾ ਪੁੱਤਰ! <breath> ਜਦੋਂ ਹਰ ਬੱਚਾ ਇੱਕ-ਇੱਕ ਪੌਦਾ ਲਗਾ ਕੇ ਉਸ ਦੀ ਸੰਭਾਲ ਕਰੇਗਾ, ਤਾਂ ਸਾਡਾ ਪੰਜਾਬ ਹੋਰ ਵੀ ਹਰਾ-ਭਰਾ ਹੋ ਜਾਵੇਗਾ!',
      },
    ],
  },
  {
    id: 'morning-slide-dialogue',
    titlePa: 'ਸਵੇਰ ਦੀ ਸਭਾ (Morning Slide)',
    titleEn: 'Morning Slide (Teacher & Student)',
    speakerAName: 'ਅਧਿਆਪਕ',
    speakerBName: 'ਵਿਦਿਆਰਥੀ',
    speakerAVoice: 'Charon',
    speakerBVoice: 'Zephyr',
    speakerAStyle:
      'Warm, mature adult Punjabi male school teacher (deep, steady, affectionate fatherly voice) leading morning assembly with lively classroom dialogue and slow calm teaching for practice words',
    speakerBStyle:
      'Young 9-year-old primary school student (innocent, noticeably higher-pitched childlike voice, eager, polite kid answering the teacher directly in morning assembly — never sounding like an adult)',
    turns: [
      {
        speakerSlot: 'A',
        emotionNote: 'ਪੂਰੇ ਜੋਸ਼ ਅਤੇ ਮੁਸਕਰਾਹਟ ਨਾਲ',
        text: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਪਿਆਰੇ ਬੱਚਿਓ! <breath> ਅੱਜ ਦੀ ਸਵੇਰ ਦੀ ਸਭਾ ਵਿੱਚ ਤੁਹਾਡਾ ਸਭ ਦਾ ਨਿੱਘਾ ਸਵਾਗਤ ਹੈ! ਦੱਸੋ, ਅੱਜ ਦਾ ਦਿਨ ਕਿਹੜਾ ਹੈ?',
      },
      {
        speakerSlot: 'B',
        emotionNote: 'ਮਾਸੂਮ ਬੱਚੇ ਦੀ ਖੁਸ਼ ਆਵਾਜ਼ ਵਿੱਚ',
        text: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਸਰ ਜੀ! ਅੱਜ ਬੁੱਧਵਾਰ ਹੈ, And today is Wednesday!',
      },
      {
        speakerSlot: 'A',
        emotionNote: 'ਧੀਮੀ, ਸਤਿਕਾਰ ਭਰੀ ਅਤੇ ਨਰਮ ਆਵਾਜ਼ ਵਿੱਚ',
        text: 'ਸ਼ਾਬਾਸ਼! ਆਓ ਸ਼ੁਰੂ ਕਰਦੇ ਹਾਂ ਅੱਜ ਦੇ ਵਿਚਾਰ ਨਾਲ ... ਅੱਜ ਦਾ ਵਿਚਾਰ ਹੈ, ਸਮੇਂ ਦੀ ਕਦਰ ਕਰੋ ... Value your time. ਪੁੱਤਰ, ਦੱਸੋ ਇਸ ਦਾ ਕੀ ਮਤਲਬ ਹੈ?',
      },
      {
        speakerSlot: 'B',
        emotionNote: 'ਸੋਚ ਕੇ ਅਤੇ ਉਤਸ਼ਾਹ ਨਾਲ',
        text: 'ਸਰ ਜੀ, ਇਸ ਦਾ ਮਤਲਬ ਹੈ ਕਿ ਸਾਨੂੰ ਆਪਣਾ ਹਰ ਕੰਮ ਸਹੀ ਸਮੇਂ ’ਤੇ ਕਰਨਾ ਚਾਹੀਦਾ ਹੈ ਅਤੇ ਸਮਾਂ ਬਰਬਾਦ ਨਹੀਂ ਕਰਨਾ ਚਾਹੀਦਾ!',
      },
      {
        speakerSlot: 'A',
        emotionNote: 'ਸਿੱਧਾ ਸਵਾਲ ਪੁੱਛਦੇ ਹੋਏ, ਉਤਸੁਕਤਾ ਨਾਲ',
        text: 'ਬਿਲਕੁਲ ਸਹੀ! <breath> ਹੁਣ ਵਾਰੀ ਹੈ ਗਿਆਨ-ਵਿਗਿਆਨ ਦੇ ਪਹਿਲੇ ਸਵਾਲ ਦੀ ... ਚਲੋ ਬੱਚਿਓ ਦੱਸੋ, ਪੰਜਾਬ ਦੀ ਰਾਜਧਾਨੀ ਕਿਹੜੀ ਹੈ?',
      },
      {
        speakerSlot: 'B',
        emotionNote: 'ਤੁਰੰਤ ਖੁਸ਼ੀ ਨਾਲ ਜਵਾਬ ਦਿੰਦੇ ਹੋਏ',
        text: 'ਸਰ ਜੀ! ਪੰਜਾਬ ਦੀ ਰਾਜਧਾਨੀ ਚੰਡੀਗੜ੍ਹ ਹੈ!',
      },
      {
        speakerSlot: 'A',
        emotionNote: 'ਸ਼ਾਬਾਸ਼ੀ ਦਿੰਦੇ ਹੋਏ, ਨਿੱਘੇ ਅੰਦਾਜ਼ ਵਿੱਚ',
        text: '<laugh> ਬਹੁਤ ਵਧੀਆ ਪੁੱਤਰ! ਚੰਡੀਗੜ੍ਹ ਪੰਜਾਬ ਅਤੇ ਹਰਿਆਣਾ ਦੋਵਾਂ ਦੀ ਸਾਂਝੀ ਰਾਜਧਾਨੀ ਹੈ ਅਤੇ ਇਹ ਆਪਣੀ ਸਫ਼ਾਈ ਤੇ ਸੁੰਦਰ ਬਗੀਚਿਆਂ ਲਈ ਪੂਰੀ ਦੁਨੀਆ ਵਿੱਚ ਮਸ਼ਹੂਰ ਹੈ।',
      },
      {
        speakerSlot: 'A',
        emotionNote: 'ਬਿਲਕੁਲ ਧੀਮੀ, ਸ਼ਾਂਤ ਅਤੇ ਠਹਿਰਾਅ ਭਰੀ ਆਵਾਜ਼ ਵਿੱਚ',
        text: 'ਅਤੇ ਹੁਣ ਵਾਰੀ ਹੈ ਅੱਜ ਦੇ ਵਰਡਸ ਫ਼ਾਰ ਪ੍ਰੈਕਟਿਸ ਦੀ ... <breath> ਸਾਡਾ ਪਹਿਲਾ ਸ਼ਬਦ ਹੈ ... First word is ... tool ... ਆਓ ਹੌਲੀ-ਹੌਲੀ ਸਪੈਲਿੰਗ ਪੜ੍ਹਦੇ ਹਾਂ ... T ... O ... O ... L ... tool ... ਇਸ ਦਾ ਅਰਥ ਹੈ ਔਜ਼ਾਰ।',
      },
      {
        speakerSlot: 'B',
        emotionNote: 'ਮਾਸੂਮ ਬੱਚੇ ਦੀ ਆਵਾਜ਼ ਵਿੱਚ, ਹੌਲੀ-ਹੌਲੀ ਦੁਹਰਾਉਂਦੇ ਹੋਏ',
        text: 'T ... O ... O ... L ... tool ... ਸਰ ਜੀ, tool ਦਾ ਮਤਲਬ ਔਜ਼ਾਰ ਹੁੰਦਾ ਹੈ!',
      },
    ],
  },
  {
    id: 'podcast-punjab',
    titlePa: 'ਪੰਜਾਬੀ ਪੋਡਕਾਸਟ',
    titleEn: 'Punjabi Podcast',
    speakerAName: 'ਹਰਮਨ',
    speakerBName: 'ਸਿਮਰਨ',
    speakerAVoice: 'Puck',
    speakerBVoice: 'Zephyr',
    speakerAStyle: 'Enthusiastic, warm Punjabi male podcast host with infectious energy',
    speakerBStyle: 'Bright, witty Punjabi female co-host with expressive conversational charm',
    turns: [
      {
        speakerSlot: 'A',
        text: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਪੰਜਾਬੀਓ! <breath> ਸਾਡੇ ਅੱਜ ਦੇ ਖ਼ਾਸ ਪੋਡਕਾਸਟ ਵਿੱਚ ਤੁਹਾਡਾ ਦਿਲੋਂ ਸਵਾਗਤ ਹੈ!',
      },
      {
        speakerSlot: 'B',
        text: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਜੀ! |ਹਾਂਜੀ| ਅੱਜ ਦਾ ਵਿਸ਼ਾ ਇੰਨਾ ਕਮਾਲ ਦਾ ਹੈ ਕਿ ਸੁਣਨ ਵਾਲਿਆਂ ਨੂੰ ਮਜ਼ਾ ਆ ਜਾਣਾ! <laugh>',
      },
      {
        speakerSlot: 'A',
        text: 'ਬਿਲਕੁਲ ਸਹੀ ਕਿਹਾ ਸਿਮਰਨ ... ਅੱਜ ਅਸੀਂ ਗੱਲ ਕਰਾਂਗੇ ਕਿ ਕਿਵੇਂ ਪੰਜਾਬੀ ਭਾਸ਼ਾ ਡਿਜੀਟਲ ਦੁਨੀਆ ਵਿੱਚ ਨਵੀਂ ਧੂਮ ਮਚਾ ਰਹੀ ਹੈ!',
      },
      {
        speakerSlot: 'B',
        text: 'ਤੇ ਸੱਚੀਂ, ਜਦੋਂ ਆਪਣੀ ਮਾਂ-ਬੋਲੀ ਵਿੱਚ ਏਨੀ ਜਾਨਦਾਰ ਆਵਾਜ਼ ਸੁਣੀਏ ਨਾ ... <breath> ਤਾਂ ਦਿਲ ਖੁਸ਼ ਹੋ ਜਾਂਦਾ ਹੈ!',
      },
    ],
  },
  {
    id: 'chai-banter',
    titlePa: 'ਚਾਹ ’ਤੇ ਨੋਕ-ਝੋਕ',
    titleEn: 'Chai Time Banter',
    speakerAName: 'ਗੁਰਪ੍ਰੀਤ',
    speakerBName: 'ਜੋਰਾਵਰ',
    speakerAVoice: 'Charon',
    speakerBVoice: 'Fenrir',
    speakerAStyle: 'Warm, relaxed Punjabi friend with gentle humor',
    speakerBStyle: 'Bold, expressive Punjabi friend who gets playfully excited',
    turns: [
      {
        speakerSlot: 'A',
        text: 'ਓ ਬਾਈ, ਮੀਂਹ ਪੈਣ ਲੱਗ ਪਿਆ ... <breath> ਹੁਣ ਗਰਮਾ-ਗਰਮ ਅਦਰਕ ਵਾਲੀ ਚਾਹ ਤੇ ਪਕੌੜੇ ਤਾਂ ਬਣਦੇ ਨੇ!',
      },
      {
        speakerSlot: 'B',
        text: '<laugh> ਓ ਵਾਹ! ਤੂੰ ਤਾਂ ਮੇਰੇ ਦਿਲ ਦੀ ਗੱਲ ਕਹਿ ਦਿੱਤੀ! |ਬਿਲਕੁਲ| ਚੱਲ ਫਿਰ, ਅੱਜ ਰੌਣਕ ਲਾ ਦਿੰਦੇ ਹਾਂ!',
      },
    ],
  },
];
