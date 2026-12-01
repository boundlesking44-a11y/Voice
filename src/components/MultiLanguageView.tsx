import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Globe,
  Loader2,
  Play,
  Square,
} from 'lucide-react';
import {
  DEFAULT_VOICE_SETTINGS,
  EMOTIONS,
  LANGUAGES,
  getLanguageInfo,
  getSpeakersForCategory,
} from '../data/catalog';
import { generateSpeechChunk } from '../services/ttsClient';
import type {
  EmotionStyleId,
  GeminiSpeakerId,
  LanguageCode,
  StudioAppSettings,
  VoiceCategory,
  VoiceSettings,
} from '../types/studio';
import {
  applyCreatureDspToWav,
  convertWavBufferToMp3Blob,
  formatDuration,
  mergeWavBuffers,
  triggerBlobDownload,
} from '../utils/audioProcessor';
import { splitScriptIntoChunks } from '../utils/textChunker';

interface LanguageJob {
  selected: boolean;
  text: string;
  settings: VoiceSettings;
  status: 'idle' | 'generating' | 'completed' | 'error';
  progressText?: string;
  error?: string;
  wavBuffer?: ArrayBuffer;
  durationSec?: number;
}

interface MultiLanguageViewProps {
  appSettings: StudioAppSettings;
  uiLang: 'ru' | 'en';
}

export const MultiLanguageView: React.FC<MultiLanguageViewProps> = ({
  appSettings,
  uiLang,
}) => {
  const [baseFilename, setBaseFilename] = useState('story');
  const [sharedScriptMode, setSharedScriptMode] = useState(false);
  const [sharedText, setSharedText] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [playingLang, setPlayingLang] = useState<LanguageCode | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [jobs, setJobs] = useState<Record<LanguageCode, LanguageJob>>(() => {
    const initial = {} as Record<LanguageCode, LanguageJob>;
    for (const lang of LANGUAGES) {
      const defaultSelected = ['ru', 'en', 'ja', 'ko', 'kk'].includes(lang.code);
      initial[lang.code] = {
        selected: defaultSelected,
        text: '',
        settings: {
          ...DEFAULT_VOICE_SETTINGS,
          language: lang.code,
          model: appSettings.defaultModel,
        },
        status: 'idle',
      };
    }
    return initial;
  });

  const updateJob = (code: LanguageCode, patch: Partial<LanguageJob>) => {
    setJobs((prev) => ({
      ...prev,
      [code]: { ...prev[code], ...patch },
    }));
  };

  const updateJobSettings = (code: LanguageCode, patch: Partial<VoiceSettings>) => {
    setJobs((prev) => ({
      ...prev,
      [code]: {
        ...prev[code],
        settings: { ...prev[code].settings, ...patch },
      },
    }));
  };

  const selectedLanguages = LANGUAGES.filter((l) => jobs[l.code].selected);

  const handleRunBatch = async () => {
    const targets = LANGUAGES.filter((l) => {
      const j = jobs[l.code];
      const txt = sharedScriptMode ? sharedText.trim() : j.text.trim();
      return j.selected && txt.length > 0;
    });

    if (targets.length === 0) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);

    for (const lang of targets) {
      if (controller.signal.aborted) break;
      const job = jobs[lang.code];
      const scriptText = (sharedScriptMode ? sharedText : job.text).trim();
      const chunks = splitScriptIntoChunks(scriptText, appSettings.maxChunkChars);

      updateJob(lang.code, {
        status: 'generating',
        error: undefined,
        progressText: `0/${chunks.length}`,
      });

      const chunkBuffers: ArrayBuffer[] = [];
      let totalDuration = 0;
      let failed = false;

      for (let i = 0; i < chunks.length; i++) {
        if (controller.signal.aborted) {
          failed = true;
          break;
        }
        try {
          const res = await generateSpeechChunk(chunks[i].text, job.settings, {
            maxRetries: appSettings.maxAutoRetries,
            signal: controller.signal,
          });
          chunkBuffers.push(res.wavBuffer);
          totalDuration += res.durationSec;
          updateJob(lang.code, {
            progressText: `${i + 1}/${chunks.length}`,
          });
        } catch (err) {
          failed = true;
          updateJob(lang.code, {
            status: 'error',
            error: err instanceof Error ? err.message : 'Generation error',
          });
          break;
        }
      }

      if (!failed && chunkBuffers.length > 0) {
        const stitched = mergeWavBuffers(chunkBuffers, appSettings.interChunkSilenceMs);
        const finalWav = job.settings.creatureDsp.enabled
          ? await applyCreatureDspToWav(stitched, job.settings.creatureDsp)
          : stitched;
        updateJob(lang.code, {
          status: 'completed',
          wavBuffer: finalWav,
          durationSec: totalDuration,
          progressText: `${chunks.length}/${chunks.length}`,
        });
      }
    }

    setIsRunning(false);
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsRunning(false);
  };

  const togglePlayLang = async (code: LanguageCode) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (playingLang === code) {
      setPlayingLang(null);
      return;
    }
    const buf = jobs[code].wavBuffer;
    if (!buf) return;
    const blob = new Blob([buf], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingLang(code);
    audio.onended = () => {
      setPlayingLang(null);
      URL.revokeObjectURL(url);
    };
    await audio.play();
  };

  const downloadLang = (code: LanguageCode, format: 'wav' | 'mp3') => {
    const buf = jobs[code].wavBuffer;
    if (!buf) return;
    const cleanBase =
      (baseFilename || 'story').replace(/[^a-z0-9_-]+/gi, '_') || 'story';
    if (format === 'wav') {
      triggerBlobDownload(new Blob([buf], { type: 'audio/wav' }), `${cleanBase}_${code}.wav`);
    } else {
      const mp3 = convertWavBufferToMp3Blob(buf, 192);
      triggerBlobDownload(mp3, `${cleanBase}_${code}.mp3`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/8 pb-5">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold text-white">
            {uiLang === 'ru' ? 'Мультиязычная генерация' : 'Multi-Language Generation'}
          </h2>
          <p className="text-sm text-zinc-400 max-w-2xl">
            {uiLang === 'ru'
              ? 'Создавайте отдельные аудиодорожки сразу для нескольких языков со своими голосами (например: story_ru.wav, story_en.wav, story_ja.wav). Текст не переводится автоматически — используйте подготовленные версии сценария.'
              : 'Generate separate audio tracks across multiple languages with per-language voice presets (e.g., story_ru.wav, story_en.wav). Scripts are never auto-translated without explicit permission.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isRunning ? (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              {uiLang === 'ru' ? 'Остановить пакет' : 'Stop Batch'}
            </button>
          ) : (
            <button
              type="button"
              disabled={selectedLanguages.length === 0}
              onClick={handleRunBatch}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-xs font-semibold text-zinc-950 transition-colors whitespace-nowrap shrink-0"
            >
              <Globe className="w-4 h-4" />
              {uiLang === 'ru'
                ? `Озвучить выбранные (${selectedLanguages.length})`
                : `Generate Selected (${selectedLanguages.length})`}
            </button>
          )}
        </div>
      </div>

      {/* Global Batch Controls */}
      <div className="rounded-xl border border-white/8 bg-[#111318] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-zinc-300 whitespace-nowrap">
              {uiLang === 'ru' ? 'Префикс имени файла:' : 'Output filename prefix:'}
            </label>
            <input
              type="text"
              value={baseFilename}
              onChange={(e) => setBaseFilename(e.target.value)}
              className="bg-[#090A0D] border border-white/10 rounded-lg px-3 py-1.5 text-sm text-white font-mono-tabular w-44 focus:outline-none focus:border-amber-500"
            />
            <span className="text-xs text-zinc-500 font-mono-tabular">
              → {baseFilename || 'story'}_ru.wav
            </span>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={sharedScriptMode}
              onChange={(e) => setSharedScriptMode(e.target.checked)}
              className="accent-amber-500"
            />
            {uiLang === 'ru'
              ? 'Использовать один и тот же текст для всех языков (без автоперевода)'
              : 'Use one shared text as-is across all selected languages (no auto-translation)'}
          </label>
        </div>

        {sharedScriptMode && (
          <textarea
            rows={5}
            value={sharedText}
            onChange={(e) => setSharedText(e.target.value)}
            placeholder={
              uiLang === 'ru'
                ? 'Вставьте текст, который будет передан во все выбранные языковые дорожки как есть...'
                : 'Paste text to render across all selected languages as-is...'
            }
            className="w-full rounded-lg bg-[#090A0D] border border-white/10 p-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500"
          />
        )}

        {/* Quick Language Toggles */}
        <div className="flex flex-wrap gap-2 pt-1">
          {LANGUAGES.map((lang) => {
            const active = jobs[lang.code].selected;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => updateJob(lang.code, { selected: !active })}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                    : 'bg-[#090A0D] border-white/8 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {lang.nativeName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Per-Language Cards */}
      <div className="space-y-4">
        {selectedLanguages.map((lang) => {
          const job = jobs[lang.code];
          const info = getLanguageInfo(lang.code);
          const speakers = getSpeakersForCategory(job.settings.category);

          return (
            <div
              key={lang.code}
              className="rounded-xl border border-white/8 bg-[#111318] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-base font-semibold text-white">
                    {lang.nativeName}
                  </span>
                  <span className="text-xs text-zinc-500">
                    {uiLang === 'ru' ? lang.nameRu : lang.nameEn} ·{' '}
                    <span className="font-mono-tabular">
                      {baseFilename || 'story'}_{lang.code}.wav
                    </span>
                  </span>
                  {info.supportLevel === 'limited' && (
                    <span className="inline-flex items-center gap-1 text-xs text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {uiLang === 'ru' ? 'Огранич. поддержка' : 'Limited support'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {job.status === 'generating' && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-amber-400 font-mono-tabular">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {job.progressText}
                    </span>
                  )}
                  {job.status === 'completed' && job.wavBuffer && (
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-mono-tabular">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {formatDuration(job.durationSec || 0)}
                      </span>
                      <button
                        type="button"
                        onClick={() => togglePlayLang(lang.code)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#171A21] hover:bg-[#1E222B] border border-white/10 text-xs text-zinc-200"
                      >
                        {playingLang === lang.code ? (
                          <Square className="w-3 h-3 fill-amber-400 text-amber-400" />
                        ) : (
                          <Play className="w-3 h-3 text-amber-400" />
                        )}
                        {playingLang === lang.code
                          ? uiLang === 'ru'
                            ? 'Стоп'
                            : 'Stop'
                          : uiLang === 'ru'
                          ? 'Слушать'
                          : 'Play'}
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadLang(lang.code, 'wav')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#171A21] hover:bg-[#1E222B] border border-white/10 text-xs text-zinc-200"
                      >
                        <Download className="w-3 h-3 text-amber-400" />
                        WAV
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadLang(lang.code, 'mp3')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-zinc-950"
                      >
                        <Download className="w-3 h-3" />
                        MP3
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Voice controls per language */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <select
                  value={job.settings.category}
                  onChange={(e) => {
                    const cat = e.target.value as VoiceCategory;
                    const valid = getSpeakersForCategory(cat);
                    updateJobSettings(lang.code, {
                      category: cat,
                      speaker: valid[0].id,
                      model:
                        cat === 'creature'
                          ? 'gemini-3.8-flash-tts'
                          : appSettings.defaultModel,
                      creatureDsp:
                        cat === 'creature'
                          ? { enabled: true, pitchSemitones: -3.0, resonance: 55, ambience: 32 }
                          : { enabled: false, pitchSemitones: 0, resonance: 0, ambience: 0 },
                    });
                  }}
                  className="bg-[#090A0D] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  <option value="male">{uiLang === 'ru' ? 'Мужской' : 'Male'}</option>
                  <option value="female">{uiLang === 'ru' ? 'Женский' : 'Female'}</option>
                  <option value="creature">{uiLang === 'ru' ? 'Существо' : 'Creature'}</option>
                </select>

                <select
                  value={job.settings.speaker}
                  onChange={(e) =>
                    updateJobSettings(lang.code, {
                      speaker: e.target.value as GeminiSpeakerId,
                    })
                  }
                  className="bg-[#090A0D] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  {speakers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                <select
                  value={job.settings.emotion}
                  onChange={(e) =>
                    updateJobSettings(lang.code, {
                      emotion: e.target.value as EmotionStyleId,
                    })
                  }
                  className="bg-[#090A0D] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  {EMOTIONS.map((em) => (
                    <option key={em.id} value={em.id}>
                      {uiLang === 'ru' ? em.labelRu : em.labelEn}
                    </option>
                  ))}
                </select>

                <select
                  value={job.settings.model}
                  onChange={(e) =>
                    updateJobSettings(lang.code, {
                      model: e.target.value as VoiceSettings['model'],
                    })
                  }
                  className="bg-[#090A0D] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  <option value="gemini-3.8-flash-lite-tts">flash-lite-tts</option>
                  <option value="gemini-3.8-flash-tts">flash-tts (Design)</option>
                </select>
              </div>

              {!sharedScriptMode && (
                <textarea
                  rows={4}
                  value={job.text}
                  onChange={(e) => updateJob(lang.code, { text: e.target.value })}
                  placeholder={
                    uiLang === 'ru'
                      ? `Вставьте переведённый сценарий на языке ${lang.nativeName}...`
                      : `Paste translated script in ${lang.nativeName}...`
                  }
                  className="w-full rounded-lg bg-[#090A0D] border border-white/8 focus:border-amber-500 p-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
                />
              )}

              {job.error && (
                <div className="text-xs text-red-400 bg-red-950/30 border border-red-500/20 rounded-lg px-3 py-2">
                  {job.error}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
