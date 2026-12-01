import React, { useState } from 'react';
import {
  ArrowRight,
  Edit3,
  Loader2,
  Play,
  Plus,
  Save,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  DEFAULT_VOICE_SETTINGS,
  EMOTIONS,
  LANGUAGES,
  SPEED_PRESETS,
  getLanguageInfo,
  getSpeakersForCategory,
} from '../data/catalog';
import { generateSpeechChunk } from '../services/ttsClient';
import type {
  CharacterPreset,
  EmotionStyleId,
  GeminiSpeakerId,
  GeminiTtsModel,
  LanguageCode,
  SpeechSpeedPreset,
  VoiceCategory,
  VoiceSettings,
} from '../types/studio';
import { applyCreatureDspToWav } from '../utils/audioProcessor';

interface CharactersViewProps {
  characters: CharacterPreset[];
  onSaveCharacter: (char: CharacterPreset) => Promise<void>;
  onDeleteCharacter: (id: string) => Promise<void>;
  onUseCharacterInStudio: (char: CharacterPreset) => void;
  uiLang: 'ru' | 'en';
}

export const CharactersView: React.FC<CharactersViewProps> = ({
  characters,
  onSaveCharacter,
  onDeleteCharacter,
  onUseCharacterInStudio,
  uiLang,
}) => {
  const [editing, setEditing] = useState<CharacterPreset | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const startNewCharacter = () => {
    const nextCode = `CHAR_${String(characters.length + 1).padStart(2, '0')}`;
    setEditing({
      id: `char-${Date.now()}`,
      code: nextCode,
      name: '',
      notes: '',
      settings: { ...DEFAULT_VOICE_SETTINGS },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    await onSaveCharacter({
      ...editing,
      code: editing.code.trim() || 'CHAR',
      name: editing.name.trim(),
      updatedAt: Date.now(),
    });
    setEditing(null);
  };

  const handlePreview = async (char: CharacterPreset) => {
    setPreviewError(null);
    setPreviewingId(char.id);
    try {
      const lang = getLanguageInfo(char.settings.language);
      const res = await generateSpeechChunk(lang.previewSample, char.settings, {
        maxRetries: 1,
      });
      const finalWav = char.settings.creatureDsp.enabled
        ? await applyCreatureDspToWav(res.wavBuffer, char.settings.creatureDsp)
        : res.wavBuffer;
      const blob = new Blob([finalWav], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setPreviewingId(null);
    }
  };

  const updateEditingSettings = (patch: Partial<VoiceSettings>) => {
    if (!editing) return;
    setEditing({
      ...editing,
      settings: { ...editing.settings, ...patch },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/8 pb-5">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold text-white">
            {uiLang === 'ru' ? 'Голосовые профили персонажей' : 'Character Voice Profiles'}
          </h2>
          <p className="text-sm text-zinc-400 max-w-2xl">
            {uiLang === 'ru'
              ? 'Сохраняйте постоянные голоса для рассказчика, героев и существ, чтобы использовать их в разных сериях NOCTIS STORIES. Профили используют стабильные идентификаторы дикторов Gemini и инструкции стиля (небольшие интонационные вариации между сериями естественны для нейросетевого TTS).'
              : 'Save reusable voice presets for your narrator, protagonists, and creatures across episodes. Presets store stable Gemini speaker IDs and style directions (minor prosodic variation between runs is normal).'}
          </p>
        </div>
        <button
          type="button"
          onClick={startNewCharacter}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-zinc-950 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {uiLang === 'ru' ? 'Новый персонаж' : 'New Character'}
        </button>
      </div>

      {previewError && (
        <div className="rounded-xl border border-red-500/30 bg-red-950/25 px-4 py-3 text-sm text-red-300">
          {previewError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {characters.map((char) => {
          const lang = getLanguageInfo(char.settings.language);
          const emotion = EMOTIONS.find((e) => e.id === char.settings.emotion);
          return (
            <div
              key={char.id}
              className="rounded-xl border border-white/8 bg-[#111318] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono-tabular text-amber-400">
                      {char.code}
                    </div>
                    <h3 className="text-base font-semibold text-white mt-0.5">
                      {char.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing(char)}
                      className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
                      title={uiLang === 'ru' ? 'Редактировать' : 'Edit'}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCharacter(char.id)}
                      className="p-1.5 rounded-md text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      title={uiLang === 'ru' ? 'Удалить' : 'Delete'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-xs text-zinc-400 space-y-1">
                  <div>
                    {lang.nativeName} · {char.settings.speaker} ·{' '}
                    {uiLang === 'ru' ? emotion?.labelRu : emotion?.labelEn}
                  </div>
                  <div className="text-zinc-500 font-mono-tabular">
                    {char.settings.model}
                    {char.settings.creatureDsp.enabled ? ' · Creature DSP' : ''}
                  </div>
                </div>

                {char.notes && (
                  <p className="text-xs text-zinc-400 leading-relaxed">{char.notes}</p>
                )}
                {char.settings.customInstructions && (
                  <p className="text-[11px] text-zinc-500 italic line-clamp-2">
                    “{char.settings.customInstructions}”
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/6">
                <button
                  type="button"
                  disabled={previewingId === char.id}
                  onClick={() => handlePreview(char)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-white/10 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap shrink-0"
                >
                  {previewingId === char.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  ) : (
                    <Play className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  {uiLang === 'ru' ? 'Тест' : 'Preview'}
                </button>

                <button
                  type="button"
                  onClick={() => onUseCharacterInStudio(char)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-zinc-950 transition-colors whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {uiLang === 'ru' ? 'Применить' : 'Use in Studio'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-xl border border-white/12 bg-[#111318] p-6 space-y-4 my-8"
          >
            <h3 className="text-lg font-semibold text-white">
              {uiLang === 'ru' ? 'Настройка персонажа' : 'Configure Character'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  {uiLang === 'ru' ? 'Код' : 'Code'}
                </label>
                <input
                  type="text"
                  required
                  value={editing.code}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                  className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono-tabular focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-400 mb-1">
                  {uiLang === 'ru' ? 'Название персонажа' : 'Character Name'}
                </label>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder={uiLang === 'ru' ? 'Например: Рассказчик' : 'e.g. Narrator'}
                  className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  {uiLang === 'ru' ? 'Язык' : 'Language'}
                </label>
                <select
                  value={editing.settings.language}
                  onChange={(e) =>
                    updateEditingSettings({ language: e.target.value as LanguageCode })
                  }
                  className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  {uiLang === 'ru' ? 'Профиль' : 'Profile'}
                </label>
                <select
                  value={editing.settings.category}
                  onChange={(e) => {
                    const cat = e.target.value as VoiceCategory;
                    const valid = getSpeakersForCategory(cat);
                    updateEditingSettings({
                      category: cat,
                      speaker: valid[0].id,
                      model:
                        cat === 'creature'
                          ? 'gemini-3.8-flash-tts'
                          : 'gemini-3.8-flash-lite-tts',
                      creatureDsp:
                        cat === 'creature'
                          ? { enabled: true, pitchSemitones: -3.2, resonance: 60, ambience: 35 }
                          : { enabled: false, pitchSemitones: 0, resonance: 0, ambience: 0 },
                    });
                  }}
                  className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="male">{uiLang === 'ru' ? 'Мужской' : 'Male'}</option>
                  <option value="female">{uiLang === 'ru' ? 'Женский' : 'Female'}</option>
                  <option value="creature">{uiLang === 'ru' ? 'Существо' : 'Creature'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  {uiLang === 'ru' ? 'Диктор' : 'Speaker'}
                </label>
                <select
                  value={editing.settings.speaker}
                  onChange={(e) =>
                    updateEditingSettings({ speaker: e.target.value as GeminiSpeakerId })
                  }
                  className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {getSpeakersForCategory(editing.settings.category).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  {uiLang === 'ru' ? 'Модель' : 'Model'}
                </label>
                <select
                  value={editing.settings.model}
                  onChange={(e) =>
                    updateEditingSettings({ model: e.target.value as GeminiTtsModel })
                  }
                  className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="gemini-3.8-flash-lite-tts">gemini-3.8-flash-lite-tts</option>
                  <option value="gemini-3.8-flash-tts">gemini-3.8-flash-tts</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  {uiLang === 'ru' ? 'Эмоция' : 'Emotion'}
                </label>
                <select
                  value={editing.settings.emotion}
                  onChange={(e) =>
                    updateEditingSettings({ emotion: e.target.value as EmotionStyleId })
                  }
                  className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {EMOTIONS.map((em) => (
                    <option key={em.id} value={em.id}>
                      {uiLang === 'ru' ? em.labelRu : em.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  {uiLang === 'ru' ? 'Скорость' : 'Speed'}
                </label>
                <select
                  value={editing.settings.speedPreset}
                  onChange={(e) =>
                    updateEditingSettings({
                      speedPreset: e.target.value as SpeechSpeedPreset,
                    })
                  }
                  className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {SPEED_PRESETS.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {uiLang === 'ru' ? sp.labelRu : sp.labelEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                {uiLang === 'ru' ? 'Дополнительные инструкции' : 'Additional Instructions'}
              </label>
              <textarea
                rows={2}
                value={editing.settings.customInstructions}
                onChange={(e) =>
                  updateEditingSettings({ customInstructions: e.target.value })
                }
                className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500 resize-none"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                {uiLang === 'ru' ? 'Заметки о роли' : 'Role Notes'}
              </label>
              <input
                type="text"
                value={editing.notes}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg bg-[#171A21] text-xs font-medium text-zinc-300 hover:bg-[#1E222B]"
              >
                {uiLang === 'ru' ? 'Отмена' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-zinc-950"
              >
                <Save className="w-3.5 h-3.5" />
                {uiLang === 'ru' ? 'Сохранить' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
