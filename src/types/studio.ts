export type LanguageCode =
  | 'en'
  | 'ru'
  | 'hi'
  | 'zh'
  | 'fr'
  | 'de'
  | 'ja'
  | 'ko'
  | 'pt'
  | 'es'
  | 'kk'
  | 'th'
  | 'ar';

export type VoiceCategory = 'male' | 'female' | 'creature';

export type GeminiSpeakerId = 'Charon' | 'Fenrir' | 'Puck' | 'Kore' | 'Zephyr';

export type GeminiTtsModel = 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';

export type EmotionStyleId =
  | 'neutral'
  | 'calm'
  | 'friendly'
  | 'dramatic'
  | 'sad'
  | 'joyful'
  | 'fearful'
  | 'mysterious'
  | 'sinister'
  | 'surprised';

export type EmotionIntensity = 'subtle' | 'moderate' | 'strong';

export type SpeechSpeedPreset = 'very_slow' | 'slow' | 'normal' | 'brisk' | 'fast';

export interface CreatureDspConfig {
  enabled: boolean;
  pitchSemitones: number; // e.g., -3.5 to +2.0 (processed locally via Web Audio DSP)
  resonance: number; // 0 to 100
  ambience: number; // 0 to 100
}

export interface VoiceSettings {
  language: LanguageCode;
  category: VoiceCategory;
  speaker: GeminiSpeakerId;
  model: GeminiTtsModel;
  emotion: EmotionStyleId;
  intensity: EmotionIntensity;
  speedPreset: SpeechSpeedPreset;
  customInstructions: string;
  creatureDsp: CreatureDspConfig;
}

export interface LanguageInfo {
  code: LanguageCode;
  nativeName: string;
  nameRu: string;
  nameEn: string;
  accentNoteRu?: string;
  accentNoteEn?: string;
  supportLevel: 'full' | 'moderate' | 'limited';
  limitationNoteRu?: string;
  limitationNoteEn?: string;
  recommendedFallback?: LanguageCode;
  previewSample: string;
}

export interface SpeakerProfile {
  id: GeminiSpeakerId;
  name: string;
  category: VoiceCategory;
  timbreRu: string;
  timbreEn: string;
  genresRu: string[];
  genresEn: string[];
  recommendedForCreature?: boolean;
  creatureArchetypeRu?: string;
  creatureArchetypeEn?: string;
}

export interface EmotionOption {
  id: EmotionStyleId;
  labelRu: string;
  labelEn: string;
  promptStyle: string;
}

export interface CharacterPreset {
  id: string;
  code: string; // e.g., CHAR_01
  name: string;
  notes: string;
  settings: VoiceSettings;
  createdAt: number;
  updatedAt: number;
}

export type ChunkStatus = 'pending' | 'generating' | 'completed' | 'error';

export interface AudioChunkRecord {
  index: number;
  text: string;
  charCount: number;
  status: ChunkStatus;
  errorMessage?: string;
  wavBuffer?: ArrayBuffer; // Raw 24kHz 16-bit mono WAV returned by Gemini TTS
  durationSec?: number;
  retries: number;
}

export type ProjectStatus = 'draft' | 'in_progress' | 'completed' | 'partial_error';

export interface TtsProject {
  id: string;
  title: string;
  sourceText: string;
  settings: VoiceSettings;
  chunks: AudioChunkRecord[];
  status: ProjectStatus;
  totalDurationSec: number;
  createdAt: number;
  updatedAt: number;
  lastError?: string;
}

export interface StudioAppSettings {
  uiLanguage: 'ru' | 'en';
  defaultModel: GeminiTtsModel;
  maxChunkChars: number;
  interChunkSilenceMs: number;
  maxAutoRetries: number;
  showCostWarnings: boolean;
}

export type ActiveTab =
  | 'studio'
  | 'library'
  | 'characters'
  | 'multilang'
  | 'history'
  | 'settings';
