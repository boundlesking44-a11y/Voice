import React, { useMemo, useState } from 'react';
import {
  Download,
  FileText,
  FolderOpen,
  Play,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { LANGUAGES, getLanguageInfo } from '../data/catalog';
import type { StudioAppSettings, TtsProject } from '../types/studio';
import {
  applyCreatureDspToWav,
  convertWavBufferToMp3Blob,
  formatDuration,
  mergeWavBuffers,
  triggerBlobDownload,
} from '../utils/audioProcessor';
import { StudioAudioPlayer } from './StudioAudioPlayer';

interface AudioHistoryViewProps {
  projects: TtsProject[];
  appSettings: StudioAppSettings;
  onOpenInStudio: (project: TtsProject) => void;
  onDeleteProject: (id: string) => Promise<void>;
  uiLang: 'ru' | 'en';
}

export const AudioHistoryView: React.FC<AudioHistoryViewProps> = ({
  projects,
  appSettings,
  onOpenInStudio,
  onDeleteProject,
  uiLang,
}) => {
  const [search, setSearch] = useState('');
  const [langFilter, setLangFilter] = useState<string>('all');
  const [inspectedTextProject, setInspectedTextProject] = useState<TtsProject | null>(null);
  const [activeAudioProject, setActiveAudioProject] = useState<{
    project: TtsProject;
    wavBuffer: ArrayBuffer;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (langFilter !== 'all' && p.settings.language !== langFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.sourceText.toLowerCase().includes(q) ||
        p.settings.speaker.toLowerCase().includes(q)
      );
    });
  }, [projects, search, langFilter]);

  const buildProjectWav = async (project: TtsProject): Promise<ArrayBuffer | null> => {
    const buffers = project.chunks
      .filter((c) => c.status === 'completed' && c.wavBuffer)
      .sort((a, b) => a.index - b.index)
      .map((c) => c.wavBuffer as ArrayBuffer);
    if (buffers.length === 0) return null;
    const stitched = mergeWavBuffers(buffers, appSettings.interChunkSilenceMs);
    return project.settings.creatureDsp.enabled
      ? applyCreatureDspToWav(stitched, project.settings.creatureDsp)
      : stitched;
  };

  const handlePlay = async (project: TtsProject) => {
    const wav = await buildProjectWav(project);
    if (!wav) return;
    setActiveAudioProject({ project, wavBuffer: wav });
  };

  const handleDownload = async (project: TtsProject, format: 'wav' | 'mp3') => {
    const wav = await buildProjectWav(project);
    if (!wav) return;
    const slug = (project.title || 'noctis_story')
      .toLowerCase()
      .replace(/[^a-z0-9а-яё_-]+/gi, '_')
      .slice(0, 36);
    const filename = `${slug}_${project.settings.language}.${format}`;
    if (format === 'wav') {
      triggerBlobDownload(new Blob([wav], { type: 'audio/wav' }), filename);
    } else {
      const mp3 = convertWavBufferToMp3Blob(wav, 192);
      triggerBlobDownload(mp3, filename);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/8 pb-5">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold text-white">
            {uiLang === 'ru' ? 'История генераций (IndexedDB)' : 'Audio History (IndexedDB)'}
          </h2>
          <p className="text-sm text-zinc-400">
            {uiLang === 'ru'
              ? 'Все ваши сценарии и готовые аудиозаписи хранятся локально в вашем браузере и не передаются на сторонние серверы.'
              : 'All scripts and generated audio files are persisted locally in your browser IndexedDB.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={uiLang === 'ru' ? 'Поиск по проектам...' : 'Search projects...'}
              className="bg-[#111318] border border-white/10 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-500 w-56"
            />
          </div>

          <select
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value)}
            className="bg-[#111318] border border-white/10 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-amber-500"
          >
            <option value="all">{uiLang === 'ru' ? 'Все языки' : 'All Languages'}</option>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {activeAudioProject && (
        <StudioAudioPlayer
          tracks={[
            {
              label: activeAudioProject.project.title || 'NOCTIS Story',
              wavBuffer: activeAudioProject.wavBuffer,
              filenameBase: `${(activeAudioProject.project.title || 'noctis_story')
                .toLowerCase()
                .replace(/[^a-z0-9_-]+/gi, '_')}_${activeAudioProject.project.settings.language}`,
            },
          ]}
          activeTrackIndex={0}
          onSelectTrack={() => {}}
          mode="merged"
          hasMerged={true}
          hasChunks={false}
          uiLang={uiLang}
        />
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-white/8 bg-[#111318] p-10 text-center space-y-2">
          <p className="text-sm text-zinc-300">
            {uiLang === 'ru'
              ? 'Сохранённых генераций пока нет.'
              : 'No saved generations found.'}
          </p>
          <p className="text-xs text-zinc-500">
            {uiLang === 'ru'
              ? 'После озвучки истории во вкладке Text to Speech она автоматически появится здесь.'
              : 'Stories generated in Text to Speech will automatically appear here.'}
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-white/8 bg-[#111318] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/8 text-xs text-zinc-400">
                <th className="py-3 px-4 font-medium">
                  {uiLang === 'ru' ? 'Проект' : 'Project'}
                </th>
                <th className="py-3 px-4 font-medium">
                  {uiLang === 'ru' ? 'Язык и голос' : 'Language & Voice'}
                </th>
                <th className="py-3 px-4 font-medium">
                  {uiLang === 'ru' ? 'Статус' : 'Status'}
                </th>
                <th className="py-3 px-4 font-medium text-right">
                  {uiLang === 'ru' ? 'Длит.' : 'Duration'}
                </th>
                <th className="py-3 px-4 font-medium text-right">
                  {uiLang === 'ru' ? 'Дата' : 'Date'}
                </th>
                <th className="py-3 px-4 font-medium text-right">
                  {uiLang === 'ru' ? 'Действия' : 'Actions'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {filtered.map((proj) => {
                const lang = getLanguageInfo(proj.settings.language);
                const completedChunks = proj.chunks.filter(
                  (c) => c.status === 'completed'
                ).length;
                const hasAudio = completedChunks > 0;
                return (
                  <tr key={proj.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-medium text-white truncate">
                        {proj.title || (uiLang === 'ru' ? 'Без названия' : 'Untitled')}
                      </div>
                      <div className="text-xs text-zinc-500 truncate mt-0.5">
                        {proj.sourceText.slice(0, 90)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-300 whitespace-nowrap">
                      {lang.nativeName} · {proj.settings.speaker}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          proj.status === 'completed'
                            ? 'text-emerald-400'
                            : proj.status === 'partial_error'
                            ? 'text-amber-400'
                            : 'text-zinc-400'
                        }
                      >
                        {proj.status === 'completed'
                          ? uiLang === 'ru'
                            ? 'Завершён'
                            : 'Completed'
                          : proj.status === 'partial_error'
                          ? uiLang === 'ru'
                            ? `Частично (${completedChunks}/${proj.chunks.length})`
                            : `Partial (${completedChunks}/${proj.chunks.length})`
                          : uiLang === 'ru'
                          ? 'Черновик'
                          : 'Draft'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-300 font-mono-tabular text-right whitespace-nowrap">
                      {formatDuration(proj.totalDurationSec)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-400 font-mono-tabular text-right whitespace-nowrap">
                      {new Date(proj.updatedAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {hasAudio && (
                          <>
                            <button
                              type="button"
                              onClick={() => handlePlay(proj)}
                              className="p-1.5 rounded-md bg-[#171A21] hover:bg-[#222733] text-amber-400 border border-white/8"
                              title={uiLang === 'ru' ? 'Воспроизвести' : 'Play'}
                            >
                              <Play className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownload(proj, 'wav')}
                              className="px-2 py-1 rounded-md bg-[#171A21] hover:bg-[#222733] text-[11px] font-medium text-zinc-200 border border-white/8"
                              title="Download WAV"
                            >
                              <Download className="w-3 h-3 inline mr-1 text-amber-400" />
                              WAV
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownload(proj, 'mp3')}
                              className="px-2 py-1 rounded-md bg-[#171A21] hover:bg-[#222733] text-[11px] font-medium text-zinc-200 border border-white/8"
                              title="Download MP3"
                            >
                              MP3
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setInspectedTextProject(proj)}
                          className="p-1.5 rounded-md bg-[#171A21] hover:bg-[#222733] text-zinc-300 border border-white/8"
                          title={uiLang === 'ru' ? 'Открыть текст' : 'View Script'}
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenInStudio(proj)}
                          className="p-1.5 rounded-md bg-[#171A21] hover:bg-[#222733] text-zinc-200 border border-white/8"
                          title={
                            uiLang === 'ru'
                              ? 'Открыть в студии / Продолжить'
                              : 'Open in Studio / Resume'
                          }
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          className="p-1.5 rounded-md bg-[#171A21] hover:bg-red-950/60 text-zinc-400 hover:text-red-400 border border-white/8"
                          title={uiLang === 'ru' ? 'Удалить' : 'Delete'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Script Viewer Modal */}
      {inspectedTextProject && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-xl border border-white/12 bg-[#111318] p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-semibold text-white truncate">
                {inspectedTextProject.title || 'NOCTIS Story'}
              </h3>
              <button
                type="button"
                onClick={() => setInspectedTextProject(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto rounded-lg bg-[#090A0D] border border-white/8 p-4 text-sm text-zinc-200 whitespace-pre-wrap leading-relaxed">
              {inspectedTextProject.sourceText}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  onOpenInStudio(inspectedTextProject);
                  setInspectedTextProject(null);
                }}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-zinc-950"
              >
                {uiLang === 'ru' ? 'Открыть в студии' : 'Open in Studio'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
