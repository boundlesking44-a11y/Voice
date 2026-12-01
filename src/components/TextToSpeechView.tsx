import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Save,
  Sliders,
  Square,
  UserPlus,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  EMOTIONS,
  LANGUAGES,
  SPEAKERS,
  SPEED_PRESETS,
  getLanguageInfo,
  getSpeakersForCategory,
} from '../data/catalog';
import { UI_COPY } from '../data/i18n';
import { generateSpeechChunk, TtsApiError } from '../services/ttsClient';
import type {
  AudioChunkRecord,
  CharacterPreset,
  EmotionIntensity,
  EmotionStyleId,
  GeminiSpeakerId,
  GeminiTtsModel,
  LanguageCode,
  SpeechSpeedPreset,
  StudioAppSettings,
  TtsProject,
  VoiceCategory,
  VoiceSettings,
} from '../types/studio';
import {
  applyCreatureDspToWav,
  formatDuration,
  mergeWavBuffers,
} from '../utils/audioProcessor';
import {
  estimateAudioSeconds,
  estimateWordCount,
  splitScriptIntoChunks,
} from '../utils/textChunker';
import { PlayerTrack, StudioAudioPlayer } from './StudioAudioPlayer';

interface TextToSpeechViewProps {
  project: TtsProject;
  onUpdateProject: (project: TtsProject) => void;
  characters: CharacterPreset[];
  onSaveCharacter: (char: CharacterPreset) => Promise<void>;
  appSettings: StudioAppSettings;
  hasApiKey: boolean | null;
  uiLang: 'ru' | 'en';
}

export const TextToSpeechView: React.FC<TextToSpeechViewProps> = ({
  project,
  onUpdateProject,
  characters,
  onSaveCharacter,
  appSettings,
  hasApiKey,
  uiLang,
}) => {
  const copy = UI_COPY[uiLang];
  const settings = project.settings;

  const [isGenerating, setIsGenerating] = useState(false);
  const [activeChunkIndex, setActiveChunkIndex] = useState<number | null>(null);
  const [retryNotice, setRetryNotice] = useState<string | null>(null);
  const [mergedWav, setMergedWav] = useState<ArrayBuffer | null>(null);
  const [isMerging, setIsMerging] = useState(false);
  const [playerMode, setPlayerMode] = useState<'merged' | 'chunks'>('merged');
  const [selectedChunkTrackIdx, setSelectedChunkTrackIdx] = useState(0);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [charSavedBanner, setCharSavedBanner] = useState<string | null>(null);
  const [showSaveCharModal, setShowSaveCharModal] = useState(false);
  const [newCharName, setNewCharName] = useState('');
  const [newCharCode, setNewCharCode] = useState('');
  const [newCharNotes, setNewCharNotes] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const latestProjectRef = useRef<TtsProject>(project);
  latestProjectRef.current = project;

  const langInfo = getLanguageInfo(settings.language);
  const availableSpeakers = getSpeakersForCategory(settings.category);

  // Estimate chunking live
  const draftChunks = useMemo(
    () => splitScriptIntoChunks(project.sourceText, appSettings.maxChunkChars),
    [project.sourceText, appSettings.maxChunkChars]
  );

  const charCount = project.sourceText.length;
  const wordCount = useMemo(() => estimateWordCount(project.sourceText), [project.sourceText]);
  const estSeconds = useMemo(() => estimateAudioSeconds(charCount), [charCount]);

  // Rebuild merged WAV whenever project chunks or DSP config change
  useEffect(() => {
    let cancelled = false;
    const completedBuffers = project.chunks
      .filter((c) => c.status === 'completed' && c.wavBuffer)
      .sort((a, b) => a.index - b.index)
      .map((c) => c.wavBuffer as ArrayBuffer);

    if (completedBuffers.length === 0) {
      setMergedWav(null);
      return;
    }

    setIsMerging(true);
    (async () => {
      try {
        const stitched = mergeWavBuffers(completedBuffers, appSettings.interChunkSilenceMs);
        const finalBuf = settings.creatureDsp.enabled
          ? await applyCreatureDspToWav(stitched, settings.creatureDsp)
          : stitched;
        if (!cancelled) {
          setMergedWav(finalBuf);
        }
      } catch {
        if (!cancelled) {
          setMergedWav(mergeWavBuffers(completedBuffers, appSettings.interChunkSilenceMs));
        }
      } finally {
        if (!cancelled) setIsMerging(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [project.chunks, settings.creatureDsp, appSettings.interChunkSilenceMs]);

  const updateSettings = (patch: Partial<VoiceSettings>) => {
    onUpdateProject({
      ...project,
      settings: { ...project.settings, ...patch },
      updatedAt: Date.now(),
    });
  };

  const handleCategoryChange = (category: VoiceCategory) => {
    const validSpeakers = getSpeakersForCategory(category);
    const nextSpeaker = validSpeakers.some((s) => s.id === settings.speaker)
      ? settings.speaker
      : validSpeakers[0].id;

    updateSettings({
      category,
      speaker: nextSpeaker,
      model:
        category === 'creature'
          ? 'gemini-3.8-flash-tts'
          : appSettings.defaultModel,
      creatureDsp:
        category === 'creature'
          ? {
              enabled: true,
              pitchSemitones: settings.creatureDsp.pitchSemitones || -3.0,
              resonance: settings.creatureDsp.resonance || 55,
              ambience: settings.creatureDsp.ambience || 32,
            }
          : { ...settings.creatureDsp, enabled: false },
    });
  };

  const handleApplyCharacter = (charId: string) => {
    const preset = characters.find((c) => c.id === charId);
    if (!preset) return;
    onUpdateProject({
      ...project,
      settings: { ...preset.settings },
      updatedAt: Date.now(),
    });
  };

  const handlePreviewVoice = async () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    setPreviewError(null);
    setIsPreviewing(true);

    try {
      const firstSentence =
        draftChunks[0]?.text.slice(0, 180).trim() || langInfo.previewSample;
      const res = await generateSpeechChunk(firstSentence, settings, {
        maxRetries: 1,
      });
      const processed = settings.creatureDsp.enabled
        ? await applyCreatureDspToWav(res.wavBuffer, settings.creatureDsp)
        : res.wavBuffer;

      const blob = new Blob([processed], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      previewAudioRef.current = audio;
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Preview failed.');
    } finally {
      setIsPreviewing(false);
    }
  };

  const runSequentialGeneration = async (chunksInput: AudioChunkRecord[]) => {
    if (chunksInput.length === 0) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsGenerating(true);
    setRetryNotice(null);

    let workingChunks = [...chunksInput];
    let currentProj: TtsProject = {
      ...latestProjectRef.current,
      chunks: workingChunks,
      status: 'in_progress',
      lastError: undefined,
      updatedAt: Date.now(),
    };
    onUpdateProject(currentProj);

    for (let i = 0; i < workingChunks.length; i++) {
      if (controller.signal.aborted) break;
      const chunk = workingChunks[i];
      if (chunk.status === 'completed' && chunk.wavBuffer) {
        continue;
      }

      setActiveChunkIndex(i);
      workingChunks = workingChunks.map((c, idx) =>
        idx === i ? { ...c, status: 'generating', errorMessage: undefined } : c
      );
      currentProj = {
        ...latestProjectRef.current,
        chunks: workingChunks,
        status: 'in_progress',
        updatedAt: Date.now(),
      };
      onUpdateProject(currentProj);

      try {
        const result = await generateSpeechChunk(chunk.text, currentProj.settings, {
          maxRetries: appSettings.maxAutoRetries,
          signal: controller.signal,
          onRetryAttempt: (attempt, delayMs, reason) => {
            setRetryNotice(
              uiLang === 'ru'
                ? `Фрагмент ${i + 1}: повтор #${attempt} через ${Math.round(delayMs / 1000)}с (${reason})`
                : `Chunk ${i + 1}: retry #${attempt} in ${Math.round(delayMs / 1000)}s (${reason})`
            );
          },
        });
        setRetryNotice(null);

        workingChunks = workingChunks.map((c, idx) =>
          idx === i
            ? {
                ...c,
                status: 'completed',
                wavBuffer: result.wavBuffer,
                durationSec: result.durationSec,
                errorMessage: undefined,
              }
            : c
        );

        const totalDurationSec = workingChunks.reduce(
          (acc, c) => acc + (c.durationSec || 0),
          0
        );

        currentProj = {
          ...latestProjectRef.current,
          chunks: workingChunks,
          totalDurationSec,
          updatedAt: Date.now(),
        };
        onUpdateProject(currentProj);
      } catch (err) {
        setRetryNotice(null);
        if (err instanceof DOMException && err.name === 'AbortError') {
          workingChunks = workingChunks.map((c, idx) =>
            idx === i && c.status === 'generating' ? { ...c, status: 'pending' } : c
          );
          onUpdateProject({
            ...latestProjectRef.current,
            chunks: workingChunks,
            status: 'partial_error',
            updatedAt: Date.now(),
          });
          break;
        }

        const msg =
          err instanceof TtsApiError || err instanceof Error
            ? err.message
            : 'Unknown TTS error';

        workingChunks = workingChunks.map((c, idx) =>
          idx === i
            ? {
                ...c,
                status: 'error',
                errorMessage: msg,
                retries: c.retries + 1,
              }
            : c
        );

        onUpdateProject({
          ...latestProjectRef.current,
          chunks: workingChunks,
          status: 'partial_error',
          lastError: msg,
          updatedAt: Date.now(),
        });

        // Stop sequence on error so user can inspect quota/key or resume safely (no infinite API loops)
        setIsGenerating(false);
        setActiveChunkIndex(null);
        return;
      }
    }

    const allCompleted = workingChunks.every((c) => c.status === 'completed');
    const totalDurationSec = workingChunks.reduce(
      (acc, c) => acc + (c.durationSec || 0),
      0
    );

    onUpdateProject({
      ...latestProjectRef.current,
      chunks: workingChunks,
      status: allCompleted ? 'completed' : 'partial_error',
      totalDurationSec,
      updatedAt: Date.now(),
    });

    setIsGenerating(false);
    setActiveChunkIndex(null);
  };

  const handleStartFresh = () => {
    if (draftChunks.length === 0) return;
    const freshChunks: AudioChunkRecord[] = draftChunks.map((d) => ({
      index: d.index,
      text: d.text,
      charCount: d.charCount,
      status: 'pending',
      retries: 0,
    }));
    runSequentialGeneration(freshChunks);
  };

  const handleResumeRemaining = () => {
    if (project.chunks.length === 0) {
      handleStartFresh();
      return;
    }
    runSequentialGeneration(project.chunks);
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsGenerating(false);
    setActiveChunkIndex(null);
  };

  const handleRegenerateSingleChunk = async (chunkIdx: number) => {
    if (isGenerating) return;
    const updated = project.chunks.map((c, idx) =>
      idx === chunkIdx ? { ...c, status: 'pending' as const, wavBuffer: undefined } : c
    );
    await runSequentialGeneration(updated);
  };

  const completedChunkTracks: PlayerTrack[] = useMemo(() => {
    const slug = (project.title || 'noctis_story')
      .toLowerCase()
      .replace(/[^a-z0-9а-яё_-]+/gi, '_')
      .slice(0, 32);

    return project.chunks
      .filter((c) => c.status === 'completed' && c.wavBuffer)
      .map((c) => ({
        label:
          uiLang === 'ru'
            ? `Фрагмент ${c.index + 1} из ${project.chunks.length}`
            : `Chunk ${c.index + 1} of ${project.chunks.length}`,
        wavBuffer: c.wavBuffer as ArrayBuffer,
        filenameBase: `${slug}_part_${String(c.index + 1).padStart(2, '0')}`,
      }));
  }, [project.chunks, project.title, uiLang]);

  const mergedTracks: PlayerTrack[] = useMemo(() => {
    if (!mergedWav) return [];
    const slug = (project.title || 'noctis_story')
      .toLowerCase()
      .replace(/[^a-z0-9а-яё_-]+/gi, '_')
      .slice(0, 40);
    return [
      {
        label: `${project.title || 'NOCTIS Story'} (${langInfo.nativeName} · ${settings.speaker})`,
        wavBuffer: mergedWav,
        filenameBase: `${slug}_${settings.language}`,
      },
    ];
  }, [mergedWav, project.title, langInfo.nativeName, settings.speaker, settings.language]);

  const activeTracks =
    playerMode === 'merged' && mergedTracks.length > 0
      ? mergedTracks
      : completedChunkTracks;

  const completedCount = project.chunks.filter((c) => c.status === 'completed').length;
  const hasPendingOrError = project.chunks.some(
    (c) => c.status === 'pending' || c.status === 'error'
  );

  const openSaveCharacterModal = () => {
    const nextNum = characters.length + 1;
    setNewCharCode(`CHAR_${String(nextNum).padStart(2, '0')}`);
    setNewCharName('');
    setNewCharNotes('');
    setShowSaveCharModal(true);
  };

  const confirmSaveCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCharName.trim()) return;
    const preset: CharacterPreset = {
      id: `char-${Date.now()}`,
      code: newCharCode.trim() || `CHAR_${characters.length + 1}`,
      name: newCharName.trim(),
      notes: newCharNotes.trim(),
      settings: { ...settings },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await onSaveCharacter(preset);
    setShowSaveCharModal(false);
    setCharSavedBanner(
      uiLang === 'ru'
        ? `Персонаж «${preset.code} — ${preset.name}» сохранён.`
        : `Character "${preset.code} — ${preset.name}" saved.`
    );
    setTimeout(() => setCharSavedBanner(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Top API / Cost warnings */}
      {hasApiKey === false && (
        <div className="rounded-xl border border-red-500/30 bg-red-950/25 p-4 flex items-start gap-3 text-sm text-red-200">
          <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">
              {uiLang === 'ru'
                ? 'Не задан GEMINI_API_KEY на сервере'
                : 'GEMINI_API_KEY is not configured on the server'}
            </div>
            <p className="text-xs text-red-200/80 mt-0.5">
              {uiLang === 'ru'
                ? 'Укажите GEMINI_API_KEY в файле .env (для локального запуска) или в Settings > Secrets среды AI Studio.'
                : 'Add GEMINI_API_KEY in .env (for local execution) or in AI Studio Settings > Secrets.'}
            </p>
          </div>
        </div>
      )}

      {appSettings.showCostWarnings && draftChunks.length >= 6 && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-950/15 px-4 py-3 flex items-center gap-3 text-xs text-amber-200/90">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            {uiLang === 'ru'
              ? `Длинный сценарий: текст будет разбит на ${draftChunks.length} фрагментов (~${formatDuration(estSeconds)} речи). Каждый фрагмент тарифицируется как отдельный запрос к Gemini TTS API.`
              : `Long script notice: text will split into ${draftChunks.length} chunks (~${formatDuration(estSeconds)} of audio). Each chunk uses a Gemini TTS API request.`}
          </span>
        </div>
      )}

      {charSavedBanner && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 px-4 py-2.5 text-sm text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {charSavedBanner}
        </div>
      )}

      {/* Main 2-column Studio Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Script Editor & Chunk Queue (7 cols) */}
        <div className="xl:col-span-7 space-y-5">
          <div className="rounded-xl border border-white/8 bg-[#111318] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                value={project.title}
                onChange={(e) =>
                  onUpdateProject({
                    ...project,
                    title: e.target.value,
                    updatedAt: Date.now(),
                  })
                }
                placeholder={
                  uiLang === 'ru' ? 'Название истории или серии...' : 'Story or episode title...'
                }
                className="flex-1 min-w-[200px] bg-transparent border-b border-white/10 focus:border-amber-500 pb-1.5 text-lg font-semibold text-white placeholder:text-zinc-600 focus:outline-none"
              />

              <div className="flex items-center gap-2">
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) handleApplyCharacter(e.target.value);
                  }}
                  className="bg-[#171A21] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-amber-500"
                >
                  <option value="">
                    {uiLang === 'ru' ? 'Загрузить персонажа...' : 'Load Character...'}
                  </option>
                  {characters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.code} — {ch.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={openSaveCharacterModal}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-white/10 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap shrink-0"
                  title={uiLang === 'ru' ? 'Сохранить текущие настройки как персонажа' : 'Save voice settings as character'}
                >
                  <UserPlus className="w-3.5 h-3.5 text-amber-400" />
                  {uiLang === 'ru' ? 'Сохранить персонажа' : 'Save Character'}
                </button>
              </div>
            </div>

            <textarea
              value={project.sourceText}
              onChange={(e) =>
                onUpdateProject({
                  ...project,
                  sourceText: e.target.value,
                  updatedAt: Date.now(),
                })
              }
              rows={14}
              placeholder={
                uiLang === 'ru'
                  ? 'Вставьте ваш рассказ, сценарий для NOCTIS STORIES или диалог любой длины. Система автоматически разобьёт длинный текст по абзацам и предложениям без обрезания...'
                  : 'Paste your story, NOCTIS STORIES narration, or dialogue of any length. Long scripts are automatically split along paragraph and sentence boundaries...'
              }
              className="w-full rounded-lg bg-[#090A0D] border border-white/8 focus:border-amber-500/70 p-4 text-[15px] leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:outline-none resize-y min-h-[280px]"
            />

            {/* Metrics & Primary Generate Actions */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400 font-mono-tabular">
                <span>
                  {charCount.toLocaleString()} {uiLang === 'ru' ? 'симв.' : 'chars'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {wordCount.toLocaleString()} {uiLang === 'ru' ? 'слов' : 'words'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {draftChunks.length} {uiLang === 'ru' ? 'фрагм.' : 'chunks'}
                </span>
                <span aria-hidden="true">·</span>
                <span>~{formatDuration(estSeconds)}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isGenerating ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    {uiLang === 'ru' ? 'Остановить' : 'Stop'}
                  </button>
                ) : (
                  <>
                    {hasPendingOrError && project.chunks.length > 0 && (
                      <button
                        type="button"
                        onClick={handleResumeRemaining}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-amber-500/40 text-xs font-semibold text-amber-300 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {uiLang === 'ru' ? 'Продолжить незавершённые' : 'Resume Remaining'}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={draftChunks.length === 0}
                      onClick={handleStartFresh}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-xs font-semibold text-zinc-950 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                      {project.chunks.length > 0
                        ? uiLang === 'ru'
                          ? 'Переозвучить заново'
                          : 'Generate Fresh'
                        : uiLang === 'ru'
                        ? 'Озвучить текст'
                        : 'Generate Speech'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {retryNotice && (
              <div className="text-xs text-amber-300 bg-amber-950/30 border border-amber-500/20 rounded-lg px-3 py-2 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                {retryNotice}
              </div>
            )}

            {project.lastError && !isGenerating && (
              <div className="text-xs text-red-300 bg-red-950/30 border border-red-500/25 rounded-lg px-3 py-2.5 space-y-1">
                <div className="font-semibold">
                  {uiLang === 'ru' ? 'Генерация приостановлена из-за ошибки:' : 'Generation paused due to error:'}
                </div>
                <p>{project.lastError}</p>
                <p className="text-red-200/75">
                  {uiLang === 'ru'
                    ? 'Готовые фрагменты сохранены локально. Нажмите «Продолжить незавершённые», чтобы продолжить с места остановки.'
                    : 'Completed chunks are saved locally. Click "Resume Remaining" to continue from where it stopped.'}
                </p>
              </div>
            )}
          </div>

          {/* Studio Player */}
          <StudioAudioPlayer
            tracks={activeTracks}
            activeTrackIndex={playerMode === 'merged' ? 0 : selectedChunkTrackIdx}
            onSelectTrack={(idx) => setSelectedChunkTrackIdx(idx)}
            mode={playerMode}
            onModeChange={(m) => {
              setPlayerMode(m);
              setSelectedChunkTrackIdx(0);
            }}
            hasMerged={Boolean(mergedWav) && !isMerging}
            hasChunks={completedChunkTracks.length > 0}
            uiLang={uiLang}
          />

          {/* Chunk Progress & Management Queue */}
          {project.chunks.length > 0 && (
            <div className="rounded-xl border border-white/8 bg-[#111318] p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-white">
                  {uiLang === 'ru' ? 'Фрагменты сценария' : 'Script Chunks'}{' '}
                  <span className="text-zinc-400 font-mono-tabular font-normal">
                    ({completedCount}/{project.chunks.length})
                  </span>
                </h3>
                {activeChunkIndex !== null && (
                  <span className="text-xs text-amber-400 font-mono-tabular flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {uiLang === 'ru'
                      ? `Генерация части ${activeChunkIndex + 1} из ${project.chunks.length}`
                      : `Generating part ${activeChunkIndex + 1} of ${project.chunks.length}`}
                  </span>
                )}
              </div>

              <div className="divide-y divide-white/6 max-h-[380px] overflow-y-auto pr-1">
                {project.chunks.map((chunk) => {
                  const completedIdx = completedChunkTracks.findIndex(
                    (_, idx) =>
                      project.chunks.filter((c) => c.status === 'completed')[idx]?.index ===
                      chunk.index
                  );
                  return (
                    <div
                      key={chunk.index}
                      className="py-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono-tabular font-semibold text-zinc-300">
                            #{String(chunk.index + 1).padStart(2, '0')}
                          </span>
                          <span aria-hidden="true" className="text-zinc-600">·</span>
                          <span className="font-mono-tabular text-zinc-500">
                            {chunk.charCount} {uiLang === 'ru' ? 'симв.' : 'chars'}
                          </span>
                          {chunk.durationSec ? (
                            <>
                              <span aria-hidden="true" className="text-zinc-600">·</span>
                              <span className="font-mono-tabular text-zinc-400">
                                {formatDuration(chunk.durationSec)}
                              </span>
                            </>
                          ) : null}
                          <span aria-hidden="true" className="text-zinc-600">·</span>
                          <span
                            className={
                              chunk.status === 'completed'
                                ? 'text-emerald-400'
                                : chunk.status === 'generating'
                                ? 'text-amber-400'
                                : chunk.status === 'error'
                                ? 'text-red-400'
                                : 'text-zinc-500'
                            }
                          >
                            {copy.statuses[chunk.status]}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                          {chunk.text}
                        </p>
                        {chunk.errorMessage && (
                          <p className="text-xs text-red-400">{chunk.errorMessage}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {chunk.status === 'completed' && completedIdx >= 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPlayerMode('chunks');
                              setSelectedChunkTrackIdx(completedIdx);
                            }}
                            className="p-1.5 rounded-md bg-[#171A21] hover:bg-[#222733] text-amber-400 border border-white/8 transition-colors"
                            title={uiLang === 'ru' ? 'Слушать фрагмент' : 'Play chunk'}
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isGenerating}
                          onClick={() => handleRegenerateSingleChunk(chunk.index)}
                          className="p-1.5 rounded-md bg-[#171A21] hover:bg-[#222733] text-zinc-300 border border-white/8 disabled:opacity-40 transition-colors"
                          title={
                            uiLang === 'ru'
                              ? 'Перегенерировать фрагмент'
                              : 'Regenerate chunk'
                          }
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Voice Configuration Rail (5 cols) */}
        <div className="xl:col-span-5 rounded-xl border border-white/8 bg-[#111318] p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-white/8 pb-3.5">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-amber-400" />
              <h3 className="text-base font-semibold text-white">
                {uiLang === 'ru' ? 'Параметры голоса' : 'Voice Configuration'}
              </h3>
            </div>

            <button
              type="button"
              disabled={isPreviewing}
              onClick={handlePreviewVoice}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-white/10 text-xs font-medium text-amber-300 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isPreviewing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              {uiLang === 'ru' ? 'Предпрослушивание' : 'Preview Voice'}
            </button>
          </div>

          {previewError && (
            <div className="text-xs text-red-300 bg-red-950/30 border border-red-500/20 rounded-lg px-3 py-2">
              {previewError}
            </div>
          )}

          {/* Language */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              {uiLang === 'ru' ? 'Язык озвучки (13 языков)' : 'Language (13 Languages)'}
            </label>
            <select
              value={settings.language}
              onChange={(e) => updateSettings({ language: e.target.value as LanguageCode })}
              className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-amber-500"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} — {uiLang === 'ru' ? l.nameRu : l.nameEn}
                  {l.supportLevel === 'limited'
                    ? uiLang === 'ru'
                      ? ' (огранич.)'
                      : ' (limited)'
                    : ''}
                </option>
              ))}
            </select>
            {langInfo.supportLevel !== 'full' && (
              <div className="mt-2 rounded-lg border border-amber-500/25 bg-amber-950/20 p-3 text-xs text-amber-200/90 space-y-1.5">
                <div className="flex items-center gap-1.5 font-medium text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {uiLang === 'ru' ? 'Ограничение модели для языка' : 'Model Language Limitation'}
                </div>
                <p className="leading-relaxed">
                  {uiLang === 'ru' ? langInfo.limitationNoteRu : langInfo.limitationNoteEn}
                </p>
                {langInfo.recommendedFallback && (
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({ language: langInfo.recommendedFallback! })
                    }
                    className="text-amber-300 underline hover:text-amber-200"
                  >
                    {uiLang === 'ru' ? 'Переключиться на ' : 'Switch to '}
                    {getLanguageInfo(langInfo.recommendedFallback).nativeName}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Voice Category */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              {uiLang === 'ru' ? 'Категория голоса' : 'Voice Profile Category'}
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#090A0D] border border-white/8">
              {(['male', 'female', 'creature'] as VoiceCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategoryChange(cat)}
                  className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap truncate ${
                    settings.category === cat
                      ? 'bg-amber-500 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {cat === 'male'
                    ? uiLang === 'ru'
                      ? 'Мужской'
                      : 'Male'
                    : cat === 'female'
                    ? uiLang === 'ru'
                      ? 'Женский'
                      : 'Female'
                    : uiLang === 'ru'
                    ? 'Существо'
                    : 'Creature'}
                </button>
              ))}
            </div>
          </div>

          {/* Speaker Selection */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              {uiLang === 'ru' ? 'Диктор Gemini TTS' : 'Gemini TTS Speaker'}
            </label>
            <div className="space-y-2">
              {availableSpeakers.map((sp) => {
                const active = settings.speaker === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => updateSettings({ speaker: sp.id as GeminiSpeakerId })}
                    className={`w-full text-left rounded-lg border p-3 transition-colors ${
                      active
                        ? 'border-amber-500/60 bg-amber-500/10'
                        : 'border-white/8 bg-[#090A0D] hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">{sp.name}</span>
                      <span className="text-xs text-zinc-500">
                        {(uiLang === 'ru' ? sp.genresRu : sp.genresEn).slice(0, 3).join(' · ')}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                      {settings.category === 'creature'
                        ? uiLang === 'ru'
                          ? sp.creatureArchetypeRu
                          : sp.creatureArchetypeEn
                        : uiLang === 'ru'
                        ? sp.timbreRu
                        : sp.timbreEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Model + Emotion + Intensity + Speed */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                {uiLang === 'ru' ? 'Модель Gemini TTS' : 'Gemini TTS Model'}
              </label>
              <select
                value={settings.model}
                onChange={(e) =>
                  updateSettings({ model: e.target.value as GeminiTtsModel })
                }
                className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
              >
                <option value="gemini-3.8-flash-lite-tts">
                  gemini-3.8-flash-lite-tts ({uiLang === 'ru' ? 'Быстрая' : 'Fast'})
                </option>
                <option value="gemini-3.8-flash-tts">
                  gemini-3.8-flash-tts (Voice Design)
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                {uiLang === 'ru' ? 'Эмоциональный стиль' : 'Emotion Style'}
              </label>
              <select
                value={settings.emotion}
                onChange={(e) =>
                  updateSettings({ emotion: e.target.value as EmotionStyleId })
                }
                className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
              >
                {EMOTIONS.map((em) => (
                  <option key={em.id} value={em.id}>
                    {uiLang === 'ru' ? em.labelRu : em.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                {uiLang === 'ru' ? 'Интенсивность эмоций' : 'Emotion Intensity'}
              </label>
              <select
                value={settings.intensity}
                onChange={(e) =>
                  updateSettings({ intensity: e.target.value as EmotionIntensity })
                }
                className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
              >
                <option value="subtle">{copy.intensities.subtle}</option>
                <option value="moderate">{copy.intensities.moderate}</option>
                <option value="strong">{copy.intensities.strong}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                {uiLang === 'ru' ? 'Скорость (стиль речи)' : 'Speech Pace (Style)'}
              </label>
              <select
                value={settings.speedPreset}
                onChange={(e) =>
                  updateSettings({ speedPreset: e.target.value as SpeechSpeedPreset })
                }
                className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
              >
                {SPEED_PRESETS.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {uiLang === 'ru' ? sp.labelRu : sp.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Transparent API Pitch Notice + Local Studio DSP Chain */}
          <div className="rounded-lg border border-white/8 bg-[#090A0D] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-zinc-200">
                  {uiLang === 'ru'
                    ? 'Студийный DSP-процессор (для Существ и тембра)'
                    : 'Studio DSP Chain (Creature & Pitch FX)'}
                </div>
                <p className="text-[11px] text-zinc-500 mt-0.5 leading-relaxed">
                  {uiLang === 'ru'
                    ? 'API Pitch: прямой параметр высоты голоса недоступен в Gemini speechConfig. Включите DSP ниже для реальной смены высоты и резонанса в плеере и при экспорте.'
                    : 'API Pitch: numeric pitch is unavailable directly in Gemini speechConfig. Enable local DSP below to sculpt pitch and resonance in both playback and export.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateSettings({
                    creatureDsp: {
                      ...settings.creatureDsp,
                      enabled: !settings.creatureDsp.enabled,
                    },
                  })
                }
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  settings.creatureDsp.enabled
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-[#171A21] text-zinc-400 border border-white/10'
                }`}
              >
                {settings.creatureDsp.enabled
                  ? uiLang === 'ru'
                    ? 'Вкл'
                    : 'On'
                  : uiLang === 'ru'
                  ? 'Выкл'
                  : 'Off'}
              </button>
            </div>

            {settings.creatureDsp.enabled && (
              <div className="space-y-3 pt-2 border-t border-white/6">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>{uiLang === 'ru' ? 'Сдвиг высоты (DSP)' : 'Pitch Shift (DSP)'}</span>
                    <span className="font-mono-tabular text-amber-300">
                      {settings.creatureDsp.pitchSemitones > 0 ? '+' : ''}
                      {settings.creatureDsp.pitchSemitones.toFixed(1)} st
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-5}
                    max={2}
                    step={0.2}
                    value={settings.creatureDsp.pitchSemitones}
                    onChange={(e) =>
                      updateSettings({
                        creatureDsp: {
                          ...settings.creatureDsp,
                          pitchSemitones: Number(e.target.value),
                        },
                      })
                    }
                    className="studio-range w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>{uiLang === 'ru' ? 'Глубинный резонанс' : 'Chest Resonance'}</span>
                    <span className="font-mono-tabular text-zinc-300">
                      {settings.creatureDsp.resonance}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={settings.creatureDsp.resonance}
                    onChange={(e) =>
                      updateSettings({
                        creatureDsp: {
                          ...settings.creatureDsp,
                          resonance: Number(e.target.value),
                        },
                      })
                    }
                    className="studio-range w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>{uiLang === 'ru' ? 'Тёмное эхо зала' : 'Dark Chamber Ambience'}</span>
                    <span className="font-mono-tabular text-zinc-300">
                      {settings.creatureDsp.ambience}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={settings.creatureDsp.ambience}
                    onChange={(e) =>
                      updateSettings({
                        creatureDsp: {
                          ...settings.creatureDsp,
                          ambience: Number(e.target.value),
                        },
                      })
                    }
                    className="studio-range w-full"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Custom Voice Design Instructions */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              {uiLang === 'ru'
                ? 'Дополнительные инструкции для модели (опционально)'
                : 'Additional Style / Voice Design Notes (Optional)'}
            </label>
            <textarea
              rows={2}
              value={settings.customInstructions}
              onChange={(e) => updateSettings({ customInstructions: e.target.value })}
              placeholder={
                uiLang === 'ru'
                  ? 'Например: лёгкий шёпот в конце фраз, пауза перед кульминацией...'
                  : 'e.g., quiet pause before dramatic turns, crisp literary diction...'
              }
              className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500 resize-none"
            />
          </div>
        </div>
      </div>

      {/* Save Character Modal */}
      {showSaveCharModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={confirmSaveCharacter}
            className="w-full max-w-md rounded-xl border border-white/12 bg-[#111318] p-6 space-y-4"
          >
            <h3 className="text-lg font-semibold text-white">
              {uiLang === 'ru' ? 'Сохранить голосовой профиль персонажа' : 'Save Character Voice Profile'}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  {uiLang === 'ru' ? 'Код персонажа' : 'Character Code'}
                </label>
                <input
                  type="text"
                  required
                  value={newCharCode}
                  onChange={(e) => setNewCharCode(e.target.value)}
                  className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono-tabular focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  {uiLang === 'ru' ? 'Имя / роль' : 'Character Name'}
                </label>
                <input
                  type="text"
                  required
                  placeholder={uiLang === 'ru' ? 'Например: Детектив Марк' : 'e.g., Detective Mark'}
                  value={newCharName}
                  onChange={(e) => setNewCharName(e.target.value)}
                  className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  {uiLang === 'ru' ? 'Заметки' : 'Notes'}
                </label>
                <textarea
                  rows={2}
                  value={newCharNotes}
                  onChange={(e) => setNewCharNotes(e.target.value)}
                  className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500 resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSaveCharModal(false)}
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
