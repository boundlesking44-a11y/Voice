import React, { useCallback, useEffect, useState } from 'react';
import {
  AudioLines,
  BookOpen,
  Globe,
  History,
  Menu,
  Mic2,
  Plus,
  Settings,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_VOICE_SETTINGS,
} from './data/catalog';
import { UI_COPY } from './data/i18n';
import { checkServerHealth } from './services/ttsClient';
import type {
  ActiveTab,
  CharacterPreset,
  StudioAppSettings,
  TtsProject,
  VoiceSettings,
} from './types/studio';
import {
  clearAllHistoryProjects,
  deleteCharacter,
  deleteProject,
  getAllCharacters,
  getAllProjects,
  getAppSettings,
  saveAppSettings,
  saveCharacter,
  saveProject,
} from './utils/indexedDb';
import { TextToSpeechView } from './components/TextToSpeechView';
import { VoiceLibraryView } from './components/VoiceLibraryView';
import { CharactersView } from './components/CharactersView';
import { MultiLanguageView } from './components/MultiLanguageView';
import { AudioHistoryView } from './components/AudioHistoryView';
import { SettingsView } from './components/SettingsView';

function createBlankProject(defaultModel: StudioAppSettings['defaultModel']): TtsProject {
  const now = Date.now();
  return {
    id: `proj-${now}`,
    title: '',
    sourceText: '',
    settings: {
      ...DEFAULT_VOICE_SETTINGS,
      model: defaultModel,
    },
    chunks: [],
    status: 'draft',
    totalDurationSec: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [appSettings, setAppSettings] = useState<StudioAppSettings>(DEFAULT_APP_SETTINGS);
  const [projects, setProjects] = useState<TtsProject[]>([]);
  const [activeProject, setActiveProject] = useState<TtsProject>(() =>
    createBlankProject(DEFAULT_APP_SETTINGS.defaultModel)
  );
  const [characters, setCharacters] = useState<CharacterPreset[]>([]);
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [loadedSettings, loadedProjects, loadedChars, health] = await Promise.all([
          getAppSettings(),
          getAllProjects(),
          getAllCharacters(),
          checkServerHealth().catch(() => ({ ok: false, hasApiKey: false })),
        ]);
        setAppSettings(loadedSettings);
        setProjects(loadedProjects);
        setCharacters(loadedChars);
        setHasApiKey(health.hasApiKey);

        if (loadedProjects.length > 0 && loadedProjects[0].status !== 'completed') {
          // Restore latest unfinished draft/in-progress project so work can resume immediately
          setActiveProject(loadedProjects[0]);
        } else {
          setActiveProject(createBlankProject(loadedSettings.defaultModel));
        }
      } finally {
        setIsLoaded(true);
      }
    })();
  }, []);

  const handleUpdateProject = useCallback(async (updated: TtsProject) => {
    setActiveProject(updated);
    if (updated.sourceText.trim() || updated.chunks.length > 0 || updated.title.trim()) {
      await saveProject(updated);
      setProjects((prev) => {
        const idx = prev.findIndex((p) => p.id === updated.id);
        if (idx === -1) return [updated, ...prev];
        const next = [...prev];
        next[idx] = updated;
        next.sort((a, b) => b.updatedAt - a.updatedAt);
        return next;
      });
    }
  }, []);

  const handleNewProject = () => {
    setActiveProject(createBlankProject(appSettings.defaultModel));
    setActiveTab('studio');
    setMobileMenuOpen(false);
  };

  const handleSaveCharacter = async (char: CharacterPreset) => {
    await saveCharacter(char);
    setCharacters((prev) => {
      const idx = prev.findIndex((c) => c.id === char.id);
      if (idx === -1) return [...prev, char].sort((a, b) => a.code.localeCompare(b.code));
      const next = [...prev];
      next[idx] = char;
      return next.sort((a, b) => a.code.localeCompare(b.code));
    });
  };

  const handleDeleteCharacter = async (id: string) => {
    await deleteCharacter(id);
    setCharacters((prev) => prev.filter((c) => c.id !== id));
  };

  const handleDeleteProject = async (id: string) => {
    await deleteProject(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (activeProject.id === id) {
      setActiveProject(createBlankProject(appSettings.defaultModel));
    }
  };

  const handleUpdateAppSettings = async (next: StudioAppSettings) => {
    setAppSettings(next);
    await saveAppSettings(next);
  };

  const handleClearHistory = async () => {
    await clearAllHistoryProjects();
    setProjects([]);
    setActiveProject(createBlankProject(appSettings.defaultModel));
  };

  const handleApplyVoiceSettingsToStudio = (patch: Partial<VoiceSettings>) => {
    handleUpdateProject({
      ...activeProject,
      settings: { ...activeProject.settings, ...patch },
      updatedAt: Date.now(),
    });
    setActiveTab('studio');
  };

  const uiLang = appSettings.uiLanguage;
  const copy = UI_COPY[uiLang];

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'studio', label: copy.nav.studio, icon: <Mic2 className="w-4 h-4" /> },
    { id: 'library', label: copy.nav.library, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'characters', label: copy.nav.characters, icon: <Users className="w-4 h-4" /> },
    { id: 'multilang', label: copy.nav.multilang, icon: <Globe className="w-4 h-4" /> },
    { id: 'history', label: copy.nav.history, icon: <History className="w-4 h-4" /> },
    { id: 'settings', label: copy.nav.settings, icon: <Settings className="w-4 h-4" /> },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? copy.nav.studio;

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#E6E8EE] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-white/8 bg-[#0D0F14] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-white/8">
          <AudioLines className="w-5 h-5 text-amber-400 shrink-0" />
          <span className="font-display font-bold text-sm tracking-wide text-white whitespace-nowrap">
            {copy.brand}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-500/12 text-amber-300 border border-amber-500/25'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.03] border border-transparent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/8 text-xs text-zinc-500 space-y-1">
          <div className="text-zinc-300 font-medium">NOCTIS STORIES</div>
          <div>
            {hasApiKey === null
              ? '...'
              : hasApiKey
              ? copy.apiReady
              : copy.apiMissing}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-[#0D0F14] border-r border-white/10 h-full flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-white/8">
              <span className="font-display font-bold text-sm text-white">
                {copy.brand}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="p-3 space-y-1 flex-1">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-amber-500/12 text-amber-300'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (3-zone contract) */}
        <header className="h-14 lg:h-16 px-4 sm:px-6 border-b border-white/8 bg-[#0D0F14]/90 backdrop-blur-sm flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="lg:hidden font-display font-bold text-white whitespace-nowrap">
                NOCTIS
              </span>
              <span className="lg:hidden text-zinc-600">/</span>
              <span className="font-medium text-zinc-200 truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleNewProject}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-white/10 text-xs font-medium text-zinc-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            {uiLang === 'ru' ? 'Новый проект' : 'New Project'}
          </button>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
          {!isLoaded ? (
            <div className="py-20 text-center text-sm text-zinc-500">
              {uiLang === 'ru' ? 'Загрузка студии...' : 'Loading studio...'}
            </div>
          ) : (
            <>
              {activeTab === 'studio' && (
                <TextToSpeechView
                  project={activeProject}
                  onUpdateProject={handleUpdateProject}
                  characters={characters}
                  onSaveCharacter={handleSaveCharacter}
                  appSettings={appSettings}
                  hasApiKey={hasApiKey}
                  uiLang={uiLang}
                />
              )}
              {activeTab === 'library' && (
                <VoiceLibraryView
                  currentSettings={activeProject.settings}
                  onApplyToStudio={handleApplyVoiceSettingsToStudio}
                  uiLang={uiLang}
                />
              )}
              {activeTab === 'characters' && (
                <CharactersView
                  characters={characters}
                  onSaveCharacter={handleSaveCharacter}
                  onDeleteCharacter={handleDeleteCharacter}
                  onUseCharacterInStudio={(char) =>
                    handleApplyVoiceSettingsToStudio(char.settings)
                  }
                  uiLang={uiLang}
                />
              )}
              {activeTab === 'multilang' && (
                <MultiLanguageView appSettings={appSettings} uiLang={uiLang} />
              )}
              {activeTab === 'history' && (
                <AudioHistoryView
                  projects={projects}
                  appSettings={appSettings}
                  onOpenInStudio={(proj) => {
                    setActiveProject(proj);
                    setActiveTab('studio');
                  }}
                  onDeleteProject={handleDeleteProject}
                  uiLang={uiLang}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsView
                  settings={appSettings}
                  onUpdateSettings={handleUpdateAppSettings}
                  characters={characters}
                  projects={projects}
                  onClearHistory={handleClearHistory}
                  hasApiKey={hasApiKey}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
