import type {
  CharacterPreset,
  EmotionOption,
  LanguageInfo,
  SpeakerProfile,
  StudioAppSettings,
  VoiceSettings,
} from '../types/studio';

export const LANGUAGES: LanguageInfo[] = [
  {
    code: 'en',
    nativeName: 'English',
    nameRu: 'Английский',
    nameEn: 'English',
    accentNoteRu: 'Чистое кинематографичное произношение для нарратива и аудиокниг',
    accentNoteEn: 'Clear cinematic narration optimized for long-form storytelling',
    supportLevel: 'full',
    previewSample:
      'The corridor stretched into the dark, and every whisper seemed to remember a name no one dared speak aloud.',
  },
  {
    code: 'ru',
    nativeName: 'Русский',
    nameRu: 'Русский',
    nameEn: 'Russian',
    accentNoteRu: 'Естественная литературная интонация для историй и аудиорассказов',
    accentNoteEn: 'Natural literary pacing for stories and audiobooks',
    supportLevel: 'full',
    previewSample:
      'Старый маяк погас ровно в полночь, но сквозь шум прибоя всё ещё доносился чей-то спокойный, почти забытый голос.',
  },
  {
    code: 'hi',
    nativeName: 'हिन्दी',
    nameRu: 'Хинди',
    nameEn: 'Hindi',
    supportLevel: 'full',
    previewSample:
      'अंधेरी घाटी के उस पार, जब हवा थम गई, तब पत्थरों के बीच से एक प्राचीन आवाज़ सुनाई दी।',
  },
  {
    code: 'zh',
    nativeName: '中文 (普通话)',
    nameRu: 'Китайский (Мандаринский)',
    nameEn: 'Chinese (Mandarin)',
    accentNoteRu: 'Стандартный путунхуа с плавной интонацией',
    accentNoteEn: 'Standard Mandarin pronunciation',
    supportLevel: 'full',
    previewSample:
      '夜色沉入古老的森林，远处的钟声缓缓响起，仿佛在唤醒一段尘封已久的记忆。',
  },
  {
    code: 'fr',
    nativeName: 'Français',
    nameRu: 'Французский',
    nameEn: 'French',
    supportLevel: 'full',
    previewSample:
      'Dans le silence de la bibliothèque oubliée, chaque page tournée semblait réveiller une ombre ancienne.',
  },
  {
    code: 'de',
    nativeName: 'Deutsch',
    nameRu: 'Немецкий',
    nameEn: 'German',
    supportLevel: 'full',
    previewSample:
      'Hinter den nebelverhangenen Gipfeln lag ein Tal, in dem die Zeit seit Jahrhunderten stillzustehen schien.',
  },
  {
    code: 'ja',
    nativeName: '日本語',
    nameRu: 'Японский',
    nameEn: 'Japanese',
    supportLevel: 'full',
    previewSample:
      '静かな夜の向こう側で、古びた時計がゆっくりと鳴り響き、誰も知らない物語が始まった。',
  },
  {
    code: 'ko',
    nativeName: '한국어',
    nameRu: 'Корейский',
    nameEn: 'Korean',
    supportLevel: 'full',
    previewSample:
      '안개가 짙게 깔린 새벽 골목에서, 아주 오래된 약속을 기억하는 목소리가 들려왔다.',
  },
  {
    code: 'pt',
    nativeName: 'Português',
    nameRu: 'Португальский',
    nameEn: 'Portuguese',
    supportLevel: 'full',
    previewSample:
      'Sob a luz fria da lua, o navio abandonado guardava segredos que nenhum marinheiro ousava revelar.',
  },
  {
    code: 'es',
    nativeName: 'Español (México)',
    nameRu: 'Испанский (Мексика)',
    nameEn: 'Spanish (Mexican)',
    accentNoteRu: 'Мексиканский вариант произношения и естественная интонация',
    accentNoteEn: 'Mexican Spanish accent and natural cadence',
    supportLevel: 'full',
    previewSample:
      'Cuando cayó la neblina sobre el antiguo pueblo, las campanas comenzaron a sonar sin que nadie las tocara.',
  },
  {
    code: 'kk',
    nativeName: 'Қазақша',
    nameRu: 'Казахский',
    nameEn: 'Kazakh',
    supportLevel: 'limited',
    limitationNoteRu:
      'Встроенные голоса Gemini обучены преимущественно на высокоресурсных языках. Для казахского языка возможен лёгкий акцент или неточности ударения на редких словах — рекомендуется модель Voice Design (Flash TTS) и обязательное прослушивание фрагментов. Доступная альтернатива для безупречной дикции: Русский или Английский.',
    limitationNoteEn:
      'Gemini prebuilt voices are primarily optimized for high-resource languages. Kazakh output may exhibit a slight accent or stress drift on rare words. Use Flash TTS (Voice Design) and preview carefully, or switch to Russian/English for strict broadcast diction.',
    recommendedFallback: 'ru',
    previewSample:
      'Түнгі дала тыныштыққа бөленген сәтте, алыстан ескі аңыздың үні естілгендей болды.',
  },
  {
    code: 'th',
    nativeName: 'ไทย',
    nameRu: 'Тайский',
    nameEn: 'Thai',
    supportLevel: 'moderate',
    limitationNoteRu:
      'Тайская тональность в сложных или редких идиомах может слегка варьироваться. Рекомендуется проверка короткого фрагмента перед генерацией длинного сценария.',
    limitationNoteEn:
      'Thai tonal contours on rare idioms may vary slightly. Preview a short sample before generating a full script.',
    recommendedFallback: 'en',
    previewSample:
      'ท่ามกลางความเงียบสงัดของค่ำคืน เสียงกระซิบแผ่วเบาดังก้องมาจากปลายทางเดินอันมืดมิด',
  },
  {
    code: 'ar',
    nativeName: 'العربية',
    nameRu: 'Арабский',
    nameEn: 'Arabic',
    accentNoteRu: 'Литературный арабский (Фусха) с чёткой артикуляцией',
    accentNoteEn: 'Modern Standard Arabic with clear pacing',
    supportLevel: 'full',
    previewSample:
      'في أعماق الليل الساكن، كانت الهمسات القديمة تروي حكاية لم يجرؤ أحد على تذكرها.',
  },
];

export const SPEAKERS: SpeakerProfile[] = [
  {
    id: 'Charon',
    name: 'Charon',
    category: 'male',
    timbreRu:
      'Уверенный, глубокий, уравновешенный мужской тембр без избыточного гула. Отлично удерживает внимание в длинных рассказах.',
    timbreEn:
      'Calm, grounded, confident male narrator timbre without muddy sub-bass. Ideal for sustained storytelling.',
    genresRu: ['Мистика', 'Хоррор', 'Драма', 'Фантастика'],
    genresEn: ['Mystery', 'Horror', 'Drama', 'Sci-Fi'],
    recommendedForCreature: true,
    creatureArchetypeRu: 'Древнее разумное существо (глубокий резонанс)',
    creatureArchetypeEn: 'Ancient intelligent entity (deep resonance)',
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    category: 'male',
    timbreRu:
      'Выразительный, плотный мужской голос с лёгкой драматической шероховатостью. Хорош для напряжённых сцен и приключений.',
    timbreEn:
      'Expressive, textured male voice with natural dramatic gravity. Strong for thrillers and adventures.',
    genresRu: ['Хоррор', 'Приключения', 'Триллер', 'Фантастика'],
    genresEn: ['Horror', 'Adventure', 'Thriller', 'Sci-Fi'],
    recommendedForCreature: true,
    creatureArchetypeRu: 'Инопланетный или хищный разум (хриплый шёпот)',
    creatureArchetypeEn: 'Alien or predatory entity (controlled rasp)',
  },
  {
    id: 'Puck',
    name: 'Puck',
    category: 'male',
    timbreRu:
      'Светлый, живой, чистый мужской голос с естественной гибкой интонацией. Комфортен для семейных и приключенческих историй.',
    timbreEn:
      'Clear, agile, warm male voice with natural conversational inflection. Great for family and adventure tales.',
    genresRu: ['Семейные истории', 'Приключения', 'Фантастика', 'Драма'],
    genresEn: ['Family Stories', 'Adventure', 'Sci-Fi', 'Drama'],
    recommendedForCreature: false,
  },
  {
    id: 'Kore',
    name: 'Kore',
    category: 'female',
    timbreRu:
      'Мягкий, тёплый и ровный женский голос диктора аудиокниг. Не утомляет слух даже при многочасовом прослушивании.',
    timbreEn:
      'Warm, smooth, balanced female audiobook narrator voice. Comfortable for long listening sessions.',
    genresRu: ['Аудиокниги', 'Драма', 'Семейные истории', 'Мистика'],
    genresEn: ['Audiobooks', 'Drama', 'Family Stories', 'Mystery'],
    recommendedForCreature: true,
    creatureArchetypeRu: 'Эфирная загадочная сущность (холодный шёпот)',
    creatureArchetypeEn: 'Ethereal enigmatic entity (chilling whisper)',
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    category: 'female',
    timbreRu:
      'Чистый, воздушный, интеллигентный женский тембр с деликатной эмоциональной подачей. Подходит для драмы и фантастики.',
    timbreEn:
      'Clear, articulate, gentle female voice with subtle emotional range. Ideal for drama and sci-fi.',
    genresRu: ['Драма', 'Фантастика', 'Мистика', 'Рассказы'],
    genresEn: ['Drama', 'Sci-Fi', 'Mystery', 'Stories'],
    recommendedForCreature: false,
  },
];

export const EMOTIONS: EmotionOption[] = [
  {
    id: 'neutral',
    labelRu: 'Нейтральный',
    labelEn: 'Neutral',
    promptStyle: 'Neutral, natural, poised storytelling delivery',
  },
  {
    id: 'calm',
    labelRu: 'Спокойный',
    labelEn: 'Calm',
    promptStyle: 'Calm, soothing, unhurried audiobook narration',
  },
  {
    id: 'friendly',
    labelRu: 'Дружелюбный',
    labelEn: 'Friendly',
    promptStyle: 'Warm, welcoming, engaging conversational storyteller tone',
  },
  {
    id: 'dramatic',
    labelRu: 'Драматический',
    labelEn: 'Dramatic',
    promptStyle: 'Dramatic, cinematic, emotionally resonant performance with deliberate pauses',
  },
  {
    id: 'sad',
    labelRu: 'Грустный',
    labelEn: 'Sad',
    promptStyle: 'Melancholic, tender, sorrowful delivery with quiet emotional weight',
  },
  {
    id: 'joyful',
    labelRu: 'Радостный',
    labelEn: 'Joyful',
    promptStyle: 'Bright, uplifting, genuinely warm and joyful tone',
  },
  {
    id: 'fearful',
    labelRu: 'Испуганный',
    labelEn: 'Fearful',
    promptStyle: 'Tense, breathless, uneasy delivery conveying genuine apprehension and fear',
  },
  {
    id: 'mysterious',
    labelRu: 'Загадочный',
    labelEn: 'Mysterious',
    promptStyle: 'Mysterious, hushed, intriguing nocturnal tone drawing the listener closer',
  },
  {
    id: 'sinister',
    labelRu: 'Зловещий',
    labelEn: 'Sinister',
    promptStyle: 'Dark, ominous, chillingly composed delivery with quiet menace',
  },
  {
    id: 'surprised',
    labelRu: 'Удивлённый',
    labelEn: 'Surprised',
    promptStyle: 'Astonished, wide-eyed, expressive tone with sudden intrigue',
  },
];

export const SPEED_PRESETS = [
  { id: 'very_slow' as const, labelRu: 'Очень медленно (0.8x)', labelEn: 'Very slow (0.8x)', prompt: 'very slow, lingering, deliberate pace' },
  { id: 'slow' as const, labelRu: 'Медленно (0.9x)', labelEn: 'Slow (0.9x)', prompt: 'measured, slightly slow storytelling pace' },
  { id: 'normal' as const, labelRu: 'Обычная (1.0x)', labelEn: 'Normal (1.0x)', prompt: 'natural, steady conversational pace' },
  { id: 'brisk' as const, labelRu: 'Бодро (1.1x)', labelEn: 'Brisk (1.1x)', prompt: 'slightly brisk, energetic pacing' },
  { id: 'fast' as const, labelRu: 'Быстро (1.25x)', labelEn: 'Fast (1.25x)', prompt: 'urgent, rapid narrative pace' },
];

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  language: 'ru',
  category: 'male',
  speaker: 'Charon',
  model: 'gemini-3.8-flash-lite-tts',
  emotion: 'mysterious',
  intensity: 'moderate',
  speedPreset: 'slow',
  customInstructions: '',
  creatureDsp: {
    enabled: false,
    pitchSemitones: -3.0,
    resonance: 55,
    ambience: 32,
  },
};

export const DEFAULT_CHARACTERS: CharacterPreset[] = [
  {
    id: 'preset-char-01',
    code: 'CHAR_01',
    name: 'Рассказчик Noctis (Мужской)',
    notes: 'Основной голос для мистических историй и хоррор-нарративов на YouTube.',
    settings: {
      language: 'ru',
      category: 'male',
      speaker: 'Charon',
      model: 'gemini-3.8-flash-lite-tts',
      emotion: 'mysterious',
      intensity: 'moderate',
      speedPreset: 'slow',
      customInstructions: 'Deep clear literary narrator, natural pauses between scenes, never robotic.',
      creatureDsp: { enabled: false, pitchSemitones: 0, resonance: 0, ambience: 0 },
    },
    createdAt: 1730000000000,
    updatedAt: 1730000000000,
  },
  {
    id: 'preset-char-02',
    code: 'CHAR_02',
    name: 'Главная героиня (Женский)',
    notes: 'Мягкий, живой дикторский голос для драматических и атмосферных рассказов.',
    settings: {
      language: 'ru',
      category: 'female',
      speaker: 'Kore',
      model: 'gemini-3.8-flash-lite-tts',
      emotion: 'dramatic',
      intensity: 'moderate',
      speedPreset: 'normal',
      customInstructions: 'Warm audiobook narrator, soft breath control, expressive yet comfortable for long listening.',
      creatureDsp: { enabled: false, pitchSemitones: 0, resonance: 0, ambience: 0 },
    },
    createdAt: 1730000001000,
    updatedAt: 1730000001000,
  },
  {
    id: 'preset-char-03',
    code: 'CHAR_03',
    name: 'Древнее существо (Существо)',
    notes: 'Инопланетный/мистический тембр с контролируемой хрипотцой и глубоким студийным резонансом.',
    settings: {
      language: 'ru',
      category: 'creature',
      speaker: 'Charon',
      model: 'gemini-3.8-flash-tts',
      emotion: 'sinister',
      intensity: 'strong',
      speedPreset: 'very_slow',
      customInstructions:
        'Ancient intelligent non-human entity, subtle controlled gravelly rasp, eerie calm, crystal-clear intelligible diction.',
      creatureDsp: {
        enabled: true,
        pitchSemitones: -3.2,
        resonance: 60,
        ambience: 38,
      },
    },
    createdAt: 1730000002000,
    updatedAt: 1730000002000,
  },
];

export const DEFAULT_APP_SETTINGS: StudioAppSettings = {
  uiLanguage: 'ru',
  defaultModel: 'gemini-3.8-flash-lite-tts',
  maxChunkChars: 1400,
  interChunkSilenceMs: 320,
  maxAutoRetries: 2,
  showCostWarnings: true,
};

export function getLanguageInfo(code: string): LanguageInfo {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

export function getSpeakersForCategory(category: VoiceSettings['category']): SpeakerProfile[] {
  if (category === 'creature') {
    return SPEAKERS.filter((s) => s.recommendedForCreature);
  }
  return SPEAKERS.filter((s) => s.category === category);
}
