import React, { useState } from 'react';
import { Download, Trash2, CheckCircle2 } from 'lucide-react';
import type {
  CharacterPreset,
  GeminiTtsModel,
  StudioAppSettings,
  TtsProject,
} from '../types/studio';
import { triggerBlobDownload } from '../utils/audioProcessor';

interface SettingsViewProps {
  settings: StudioAppSettings;
  onUpdateSettings: (next: StudioAppSettings) => Promise<void>;
  characters: CharacterPreset[];
  projects: TtsProject[];
  onClearHistory: () => Promise<void>;
  hasApiKey: boolean | null;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  characters,
  projects,
  onClearHistory,
  hasApiKey,
}) => {
  const uiLang = settings.uiLanguage;
  const [savedToast, setSavedToast] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const patch = async (partial: Partial<StudioAppSettings>) => {
    await onUpdateSettings({ ...settings, ...partial });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      studio: 'NOCTIS VOICE STUDIO',
      characters,
      scripts: projects.map((p) => ({
        id: p.id,
        title: p.title,
        sourceText: p.sourceText,
        settings: p.settings,
        createdAt: p.createdAt,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    triggerBlobDownload(blob, 'noctis_voice_studio_backup.json');
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between border-b border-white/8 pb-5">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold text-white">
            {uiLang === 'ru' ? 'Настройки студии' : 'Studio Settings'}
          </h2>
          <p className="text-sm text-zinc-400">
            {uiLang === 'ru'
              ? 'Параметры разбиения длинных текстов, пауз, повторов и локального хранилища.'
              : 'Configure long-text chunking, inter-chunk pauses, retry policy, and local storage.'}
          </p>
        </div>
        {savedToast && (
          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            {uiLang === 'ru' ? 'Сохранено' : 'Saved'}
          </span>
        )}
      </div>

      {/* Environment Connection Info (Read-only, no key inputs) */}
      <div className="rounded-xl border border-white/8 bg-[#111318] p-5 space-y-2">
        <h3 className="text-sm font-semibold text-white">
          {uiLang === 'ru' ? 'Подключение Google Gemini API' : 'Google Gemini API Connection'}
        </h3>
        <p className="text-xs text-zinc-400 leading-relaxed">
          {hasApiKey
            ? uiLang === 'ru'
              ? 'Серверная переменная GEMINI_API_KEY активна. Все запросы к Gemini TTS выполняются безопасно через Node.js/Express backend.'
              : 'Server environment variable GEMINI_API_KEY is active. All Gemini TTS requests are routed safely through the Node.js/Express backend.'
            : uiLang === 'ru'
            ? 'GEMINI_API_KEY не обнаружен на сервере. Добавьте его в файл .env (локально) или в панель Secrets в AI Studio.'
            : 'GEMINI_API_KEY is not configured on the server. Add it to .env locally or in the AI Studio Secrets panel.'}
        </p>
      </div>

      <div className="rounded-xl border border-white/8 bg-[#111318] p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              {uiLang === 'ru' ? 'Язык интерфейса' : 'Interface Language'}
            </label>
            <select
              value={settings.uiLanguage}
              onChange={(e) => patch({ uiLanguage: e.target.value as 'ru' | 'en' })}
              className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
            >
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              {uiLang === 'ru' ? 'Модель по умолчанию' : 'Default TTS Model'}
            </label>
            <select
              value={settings.defaultModel}
              onChange={(e) =>
                patch({ defaultModel: e.target.value as GeminiTtsModel })
              }
              className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
            >
              <option value="gemini-3.8-flash-lite-tts">
                gemini-3.8-flash-lite-tts ({uiLang === 'ru' ? 'Экономная и быстрая' : 'Fast & Cost-Efficient'})
              </option>
              <option value="gemini-3.8-flash-tts">
                gemini-3.8-flash-tts (Voice Design)
              </option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-zinc-300">
            <span>
              {uiLang === 'ru'
                ? 'Макс. размер одного фрагмента (символов)'
                : 'Max characters per chunk'}
            </span>
            <span className="font-mono-tabular text-amber-300">
              {settings.maxChunkChars}
            </span>
          </div>
          <input
            type="range"
            min={600}
            max={3000}
            step={100}
            value={settings.maxChunkChars}
            onChange={(e) => patch({ maxChunkChars: Number(e.target.value) })}
            className="studio-range w-full"
          />
          <p className="text-[11px] text-zinc-500">
            {uiLang === 'ru'
              ? 'Оптимально 1200–1600 символов: стабильное качество интонации и быстрая догрузка фрагментов.'
              : '1200–1600 characters is optimal for consistent prosody and fast chunk recovery.'}
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-zinc-300">
            <span>
              {uiLang === 'ru'
                ? 'Пауза между фрагментами при склейке (мс)'
                : 'Silence gap between merged chunks (ms)'}
            </span>
            <span className="font-mono-tabular text-amber-300">
              {settings.interChunkSilenceMs} ms
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1000}
            step={40}
            value={settings.interChunkSilenceMs}
            onChange={(e) => patch({ interChunkSilenceMs: Number(e.target.value) })}
            className="studio-range w-full"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              {uiLang === 'ru'
                ? 'Автоповторы при временной ошибке (429/502)'
                : 'Auto-retries on transient errors (429/502)'}
            </label>
            <select
              value={settings.maxAutoRetries}
              onChange={(e) => patch({ maxAutoRetries: Number(e.target.value) })}
              className="w-full bg-[#090A0D] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
            >
              <option value={0}>0 ({uiLang === 'ru' ? 'Без повторов' : 'Disabled'})</option>
              <option value={1}>1</option>
              <option value={2}>2 ({uiLang === 'ru' ? 'Рекомендуется' : 'Recommended'})</option>
              <option value={3}>3</option>
            </select>
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer pt-4">
            <input
              type="checkbox"
              checked={settings.showCostWarnings}
              onChange={(e) => patch({ showCostWarnings: e.target.checked })}
              className="accent-amber-500"
            />
            {uiLang === 'ru'
              ? 'Показывать предупреждение о стоимости для длинных сценариев'
              : 'Show API usage warning for long scripts'}
          </label>
        </div>
      </div>

      {/* Backup & Maintenance */}
      <div className="rounded-xl border border-white/8 bg-[#111318] p-5 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={handleExportBackup}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-white/10 text-xs font-medium text-zinc-200 transition-colors"
        >
          <Download className="w-4 h-4 text-amber-400" />
          {uiLang === 'ru'
            ? 'Экспортировать резервную копию (персонажи и тексты)'
            : 'Export Backup JSON (Characters & Scripts)'}
        </button>

        {!confirmClear ? (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-950/30 hover:bg-red-950/50 border border-red-500/25 text-xs font-medium text-red-300 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            {uiLang === 'ru' ? 'Очистить историю аудио' : 'Clear Audio History'}
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs text-red-300">
              {uiLang === 'ru' ? 'Удалить все проекты?' : 'Delete all projects?'}
            </span>
            <button
              type="button"
              onClick={async () => {
                await onClearHistory();
                setConfirmClear(false);
              }}
              className="px-3 py-1.5 rounded-md bg-red-600 hover:bg-red-500 text-xs font-semibold text-white"
            >
              {uiLang === 'ru' ? 'Да, удалить' : 'Yes, clear'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="px-3 py-1.5 rounded-md bg-[#171A21] text-xs text-zinc-300"
            >
              {uiLang === 'ru' ? 'Отмена' : 'Cancel'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
