import React, { useState } from 'react';
import { Play, Square, AlertTriangle, CheckCircle2, ArrowRight, Loader2 } from 'lucide-react';
import {
  EMOTIONS,
  LANGUAGES,
  SPEAKERS,
  getLanguageInfo,
} from '../data/catalog';
import type {
  GeminiSpeakerId,
  LanguageCode,
  VoiceCategory,
  VoiceSettings,
} from '../types/studio';
import { generateSpeechChunk } from '../services/ttsClient';
import { applyCreatureDspToWav } from '../utils/audioProcessor';

interface VoiceLibraryViewProps {
  currentSettings: VoiceSettings;
  onApplyToStudio: (settings: Partial<VoiceSettings>) => void;
  uiLang: 'ru' | 'en';
}

export const VoiceLibraryView: React.FC<VoiceLibraryViewProps> = ({
  currentSettings,
  onApplyToStudio,
  uiLang,
}) => {
  const [filterCategory, setFilterCategory] = useState<'all' | VoiceCategory>('all');
  const [previewLang, setPreviewLang] = useState<LanguageCode>(currentSettings.language);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

  const selectedLangInfo = getLanguageInfo(previewLang);

  const stopPreview = () => {
    if (audioEl) {
      audioEl.pause();
      audioEl.src = '';
    }
    setPlayingKey(null);
  };

  const runPreview = async (
    key: string,
    speaker: GeminiSpeakerId,
    category: VoiceCategory
  ) => {
    if (playingKey === key) {
      stopPreview();
      return;
    }

    stopPreview();
    setPreviewError(null);
    setLoadingKey(key);

    try {
      const sampleText = selectedLangInfo.previewSample;
      const isCreature = category === 'creature';
      const settings: VoiceSettings = {
        ...currentSettings,
        language: previewLang,
        category,
        speaker,
        model: isCreature ? 'gemini-3.8-flash-tts' : currentSettings.model,
        emotion: isCreature ? 'sinister' : currentSettings.emotion,
        speedPreset: isCreature ? 'very_slow' : currentSettings.speedPreset,
        creatureDsp: isCreature
          ? { enabled: true, pitchSemitones: -3.2, resonance: 60, ambience: 35 }
          : { enabled: false, pitchSemitones: 0, resonance: 0, ambience: 0 },
      };

      const res = await generateSpeechChunk(sampleText, settings, { maxRetries: 1 });
      const finalWav = isCreature
        ? await applyCreatureDspToWav(res.wavBuffer, settings.creatureDsp)
        : res.wavBuffer;

      const blob = new Blob([finalWav], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        setPlayingKey(null);
        URL.revokeObjectURL(url);
      };
      setAudioEl(audio);
      setPlayingKey(key);
      await audio.play();
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setLoadingKey(null);
    }
  };

  const speakerCards = [
    ...SPEAKERS.map((sp) => ({
      key: `${sp.category}_${sp.id}`,
      speaker: sp.id,
      category: sp.category,
      title: `${sp.name} (${
        sp.category === 'male'
          ? uiLang === 'ru'
            ? 'Мужской'
            : 'Male'
          : uiLang === 'ru'
          ? 'Женский'
          : 'Female'
      })`,
      description: uiLang === 'ru' ? sp.timbreRu : sp.timbreEn,
      genres: uiLang === 'ru' ? sp.genresRu : sp.genresEn,
      modelLabel: 'gemini-3.8-flash-lite-tts',
    })),
    ...SPEAKERS.filter((s) => s.recommendedForCreature).map((sp) => ({
      key: `creature_${sp.id}`,
      speaker: sp.id,
      category: 'creature' as const,
      title:
        uiLang === 'ru'
          ? `Существо · База ${sp.name}`
          : `Creature · ${sp.name} Base`,
      description:
        uiLang === 'ru'
          ? `${sp.creatureArchetypeRu}. Использует Voice Design (gemini-3.8-flash-tts) и мягкую студийную DSP-обработку (резонанс, суб-гармоники, тёмное эхо) без болезненного скрипа.`
          : `${sp.creatureArchetypeEn}. Uses Voice Design (gemini-3.8-flash-tts) plus controlled studio DSP resonance without harsh screeching.`,
      genres:
        uiLang === 'ru'
          ? ['Монстры', 'Инопланетяне', 'Древние сущности', 'Мистика']
          : ['Monsters', 'Aliens', 'Ancient Entities', 'Mystery'],
      modelLabel: 'gemini-3.8-flash-tts + DSP',
    })),
  ].filter((c) => filterCategory === 'all' || c.category === filterCategory);

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/8 pb-5">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold text-white">
            {uiLang === 'ru' ? 'Библиотека голосов и языков' : 'Voice & Language Library'}
          </h2>
          <p className="text-sm text-zinc-400 max-w-2xl">
            {uiLang === 'ru'
              ? 'Прослушивайте реальные голоса Gemini 3.8 TTS на любом из 13 языков перед озвучкой длинной истории.'
              : 'Audition verified Gemini 3.8 TTS speakers across all 13 supported languages before rendering long scripts.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={previewLang}
            onChange={(e) => setPreviewLang(e.target.value as LanguageCode)}
            className="bg-[#111318] border border-white/12 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-amber-500"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} — {uiLang === 'ru' ? l.nameRu : l.nameEn}
              </option>
            ))}
          </select>

          <div className="inline-flex p-1 rounded-lg bg-[#111318] border border-white/8">
            {(['all', 'male', 'female', 'creature'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filterCategory === cat
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {cat === 'all'
                  ? uiLang === 'ru'
                    ? 'Все'
                    : 'All'
                  : cat === 'male'
                  ? uiLang === 'ru'
                    ? 'Мужские'
                    : 'Male'
                  : cat === 'female'
                  ? uiLang === 'ru'
                    ? 'Женские'
                    : 'Female'
                  : uiLang === 'ru'
                  ? 'Существа'
                  : 'Creatures'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {selectedLangInfo.supportLevel !== 'full' && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 text-sm text-amber-200/90">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-medium text-amber-300">
                {selectedLangInfo.nativeName}:{' '}
                {uiLang === 'ru'
                  ? 'Ограничение качества произношения'
                  : 'Pronunciation Limitation Notice'}
              </div>
              <p className="text-xs text-amber-100/80 leading-relaxed">
                {uiLang === 'ru'
                  ? selectedLangInfo.limitationNoteRu
                  : selectedLangInfo.limitationNoteEn}
              </p>
            </div>
          </div>
          {selectedLangInfo.recommendedFallback && (
            <button
              type="button"
              onClick={() => setPreviewLang(selectedLangInfo.recommendedFallback!)}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-xs font-medium text-amber-200 whitespace-nowrap shrink-0"
            >
              {uiLang === 'ru' ? 'Переключить на ' : 'Switch to '}
              {getLanguageInfo(selectedLangInfo.recommendedFallback).nativeName}
            </button>
          )}
        </div>
      )}

      {previewError && (
        <div className="rounded-xl border border-red-500/30 bg-red-950/25 px-4 py-3 text-sm text-red-300">
          {previewError}
        </div>
      )}

      {/* Voice Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {speakerCards.map((card) => {
          const isLoading = loadingKey === card.key;
          const isPlaying = playingKey === card.key;
          return (
            <div
              key={card.key}
              className="rounded-xl border border-white/8 bg-[#111318] p-5 flex flex-col justify-between gap-4 hover:border-white/15 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-white">{card.title}</h3>
                  <span className="text-xs text-zinc-500 font-mono-tabular">
                    {card.modelLabel}
                  </span>
                </div>
                <p className="text-sm text-zinc-400 leading-relaxed">{card.description}</p>
                <div className="text-xs text-zinc-500">
                  {card.genres.join(' · ')}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/6">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => runPreview(card.key, card.speaker, card.category)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-white/10 text-xs font-medium text-zinc-100 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  ) : isPlaying ? (
                    <Square className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  ) : (
                    <Play className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  {isPlaying
                    ? uiLang === 'ru'
                      ? 'Остановить'
                      : 'Stop'
                    : uiLang === 'ru'
                    ? 'Прослушать'
                    : 'Preview'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onApplyToStudio({
                      language: previewLang,
                      category: card.category,
                      speaker: card.speaker,
                      model:
                        card.category === 'creature'
                          ? 'gemini-3.8-flash-tts'
                          : 'gemini-3.8-flash-lite-tts',
                      creatureDsp:
                        card.category === 'creature'
                          ? { enabled: true, pitchSemitones: -3.2, resonance: 60, ambience: 35 }
                          : { enabled: false, pitchSemitones: 0, resonance: 0, ambience: 0 },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-zinc-950 transition-colors whitespace-nowrap shrink-0"
                >
                  {uiLang === 'ru' ? 'Выбрать в студии' : 'Use in Studio'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 13 Languages Compatibility Matrix */}
      <div className="space-y-3 pt-4">
        <h3 className="text-lg font-semibold text-white">
          {uiLang === 'ru'
            ? 'Матрица 13 языков и статус качества Gemini TTS'
            : '13-Language Support & Quality Matrix'}
        </h3>
        <div className="rounded-xl border border-white/8 bg-[#111318] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/8 text-xs text-zinc-400">
                <th className="py-3 px-4 font-medium">
                  {uiLang === 'ru' ? 'Язык' : 'Language'}
                </th>
                <th className="py-3 px-4 font-medium">
                  {uiLang === 'ru' ? 'Качество модели' : 'Model Quality'}
                </th>
                <th className="py-3 px-4 font-medium">
                  {uiLang === 'ru' ? 'Профили' : 'Profiles'}
                </th>
                <th className="py-3 px-4 font-medium">
                  {uiLang === 'ru' ? 'Примечание' : 'Notes'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {LANGUAGES.map((lang) => (
                <tr key={lang.code} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-4 font-medium text-zinc-100 whitespace-nowrap">
                    {lang.nativeName}{' '}
                    <span className="text-zinc-500 font-normal">
                      · {uiLang === 'ru' ? lang.nameRu : lang.nameEn}
                    </span>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {lang.supportLevel === 'full' ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-400 text-xs">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {uiLang === 'ru' ? 'Высокое' : 'Full'}
                      </span>
                    ) : lang.supportLevel === 'moderate' ? (
                      <span className="inline-flex items-center gap-1.5 text-amber-300 text-xs">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {uiLang === 'ru' ? 'Умеренное' : 'Moderate'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-400 text-xs">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {uiLang === 'ru' ? 'Ограниченное (тест обязателен)' : 'Limited (Preview required)'}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-zinc-300 whitespace-nowrap">
                    {uiLang === 'ru'
                      ? 'Мужской · Женский · Существо (Voice Design)'
                      : 'Male · Female · Creature (Voice Design)'}
                  </td>
                  <td className="py-3 px-4 text-xs text-zinc-400 max-w-md">
                    {uiLang === 'ru'
                      ? lang.limitationNoteRu || lang.accentNoteRu || `${EMOTIONS.length} эмоций поддерживается`
                      : lang.limitationNoteEn || lang.accentNoteEn || `${EMOTIONS.length} emotion styles supported`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
