import { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import { ErrorBankAndStats } from './components/analytics/ErrorBankAndStats';
import { FlashcardDeck } from './components/flashcards/FlashcardDeck';
import { CommandPalette } from './components/layout/CommandPalette';
import { FloatingHudBar } from './components/layout/FloatingHudBar';
import { FloatingNavDock } from './components/layout/FloatingNavDock';
import { FloatingQuickTool } from './components/layout/FloatingQuickTool';
import { LectureStudioView } from './components/lectures/LectureStudioView';
import { LessonDetailView } from './components/lessons/LessonDetailView';
import { RoadmapView } from './components/lessons/RoadmapView';
import { PhoneticsView } from './components/phonetics/PhoneticsView';
import { PracticeHub } from './components/practice/PracticeHub';
import { ResourceManager } from './components/resources/ResourceManager';
import type {
  CalligraphyFont,
  ExerciseMode,
  HskLevelInfo,
  LessonSummary,
  NavTab,
  SrsStats,
  ThemeMode,
} from './types';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('roadmap');
  const [activeLevel, setActiveLevel] = useState<number>(1);
  const [selectedLesson, setSelectedLesson] = useState<number>(1);
  const [flashcardInitialFilter, setFlashcardInitialFilter] = useState<
    number | 'all' | 'due' | 'errors'
  >('all');
  const [practiceConfig, setPracticeConfig] = useState<{
    lesson?: number;
    scope?: 'lesson' | 'srs_due' | 'errors' | 'all';
    mode?: ExerciseMode;
    vocabIds?: number[];
  } | null>(null);
  const [lectureTarget, setLectureTarget] = useState<{
    videoId?: string;
    level?: number;
    lesson?: number;
    sectionType?: 'phonetics' | 'listening' | 'lesson';
  } | null>(null);
  const [lectureCount, setLectureCount] = useState<number>(76);

  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [calligraphyFont, setCalligraphyFont] = useState<CalligraphyFont>('noto-sans');
  const [audioSpeed, setAudioSpeed] = useState<number>(1.0);

  const [quickToolOpen, setQuickToolOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const [levels, setLevels] = useState<HskLevelInfo[]>([]);
  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [srsStats, setSrsStats] = useState<SrsStats | null>(null);
  const [openErrorsCount, setOpenErrorsCount] = useState<number>(0);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshStats = useCallback(async () => {
    try {
      const [lvlRes, lesRes, srsRes, errRes, healthRes] = await Promise.all([
        api.getLevels(),
        api.getLessons(activeLevel),
        api.getSrsStats(activeLevel),
        api.getErrorAnalytics(activeLevel),
        api.health(),
      ]);
      setLevels(lvlRes.levels);
      setLessons(lesRes.lessons);
      setSrsStats(srsRes);
      setOpenErrorsCount(errRes.summary.unresolvedErrors);
      if (typeof healthRes.lectureCount === 'number') {
        setLectureCount(healthRes.lectureCount);
      }
    } catch (err) {
      console.error('Lỗi tải dữ liệu:', err);
    }
  }, [activeLevel]);

  useEffect(() => {
    api.getSettings().then(({ settings }) => {
      if (settings.theme === 'light' || settings.theme === 'dark') {
        setTheme(settings.theme);
      }
      // Migrate legacy calligraphy default to sans-serif ('noto-sans') once
      if (settings.fontMigratedSansV2 !== 'true') {
        setCalligraphyFont('noto-sans');
        api.saveSettings({ calligraphyFont: 'noto-sans', fontMigratedSansV2: 'true' });
      } else if (
        settings.calligraphyFont === 'noto-sans' ||
        settings.calligraphyFont === 'lxgw-wenkai' ||
        settings.calligraphyFont === 'ma-shan-zheng'
      ) {
        setCalligraphyFont(settings.calligraphyFont);
      }
      if (settings.audioSpeed) {
        setAudioSpeed(parseFloat(settings.audioSpeed) || 1.0);
      }
    });
  }, []);

  useEffect(() => {
    refreshStats();
  }, [refreshStats]);

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    api.saveSettings({ theme: next });
  };

  const handleChangeFont = (font: CalligraphyFont) => {
    setCalligraphyFont(font);
    api.saveSettings({ calligraphyFont: font, fontMigratedSansV2: 'true' });
  };

  const handleChangeSpeed = (speed: number) => {
    setAudioSpeed(speed);
    api.saveSettings({ audioSpeed: String(speed) });
  };

  const openFlashcards = (lessonNum?: number, dueOnly?: boolean) => {
    setFlashcardInitialFilter(dueOnly ? 'due' : lessonNum ?? 'all');
    setActiveTab('flashcards');
  };

  const startPractice = (opts: {
    lesson?: number;
    scope?: 'lesson' | 'srs_due' | 'errors' | 'all';
    mode?: ExerciseMode;
    vocabIds?: number[];
  }) => {
    setPracticeConfig(opts);
    setActiveTab('practice');
  };

  const openLecture = (target: {
    videoId?: string;
    level?: number;
    lesson?: number;
    sectionType?: 'phonetics' | 'listening' | 'lesson';
  }) => {
    setLectureTarget({ ...target });
    setActiveTab('lectures');
  };

  return (
    <div className="min-h-screen text-[var(--text-primary)] transition-colors duration-200">
      {/* Free-floating Draggable Top HUD */}
      <FloatingHudBar
        levels={levels}
        activeLevel={activeLevel}
        onSelectLevel={(lvl) => {
          setActiveLevel(lvl);
          setSelectedLesson(1);
        }}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        calligraphyFont={calligraphyFont}
        onChangeFont={handleChangeFont}
        audioSpeed={audioSpeed}
        onChangeSpeed={handleChangeSpeed}
        dueCount={srsStats?.dueNow ?? 0}
        openErrorsCount={openErrorsCount}
        quickToolOpen={quickToolOpen}
        onToggleQuickTool={() => setQuickToolOpen((v) => !v)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onQuickReview={() => openFlashcards(undefined, true)}
        onQuickRemediate={() =>
          startPractice({ scope: 'errors', mode: 'error_remediation' })
        }
      />

      {/* Free-floating Draggable Navigation Dock */}
      <FloatingNavDock
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        dueCount={srsStats?.dueNow ?? 0}
        openErrorsCount={openErrorsCount}
        lectureCount={lectureCount}
      />

      {/* Optional Draggable Quick Lookup & Stroke Scratchpad */}
      <FloatingQuickTool
        open={quickToolOpen}
        onClose={() => setQuickToolOpen(false)}
        audioSpeed={audioSpeed}
        onOpenLesson={(num) => {
          setSelectedLesson(num);
          setActiveTab('lessons');
        }}
      />

      {/* Spotlight Command Palette (Ctrl+K) */}
      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        lessons={lessons}
        audioSpeed={audioSpeed}
        onNavigateTab={setActiveTab}
        onOpenLesson={(num) => {
          setSelectedLesson(num);
          setActiveTab('lessons');
        }}
        onOpenFlashcardsForLesson={(num) => openFlashcards(num)}
      />

      {/* Spatial Full-Canvas Content Stage */}
      <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-10 pt-20 pb-28">
        {activeTab === 'roadmap' && (
          <RoadmapView
            levels={levels}
            activeLevel={activeLevel}
            onSelectLevel={(lvl) => {
              setActiveLevel(lvl);
              setSelectedLesson(1);
            }}
            lessons={lessons}
            srsStats={srsStats}
            openErrorsCount={openErrorsCount}
            onOpenLesson={(num) => {
              setSelectedLesson(num);
              setActiveTab('lessons');
            }}
            onOpenFlashcards={openFlashcards}
            onStartPractice={startPractice}
            onOpenLecture={openLecture}
            onOpenResources={() => setActiveTab('resources')}
          />
        )}

        {activeTab === 'lectures' && (
          <LectureStudioView
            initialTarget={lectureTarget}
            calligraphyFont={calligraphyFont}
            audioSpeed={audioSpeed}
            onOpenFlashcards={(lesson) => openFlashcards(lesson)}
            onStartPractice={(lesson) =>
              startPractice(lesson ? { lesson, scope: 'lesson' } : { scope: 'all' })
            }
            onOpenFullPhonetics={() => setActiveTab('phonetics')}
            onOpenResources={() => setActiveTab('resources')}
            onProgressUpdated={refreshStats}
          />
        )}

        {activeTab === 'phonetics' && (
          <PhoneticsView
            audioSpeed={audioSpeed}
            onErrorLogged={refreshStats}
            onOpenLectureVideo={(videoId) => openLecture({ videoId })}
          />
        )}

        {activeTab === 'flashcards' && (
          <FlashcardDeck
            level={activeLevel}
            initialLesson={flashcardInitialFilter}
            calligraphyFont={calligraphyFont}
            onChangeFont={handleChangeFont}
            audioSpeed={audioSpeed}
            onProgressUpdated={refreshStats}
          />
        )}

        {activeTab === 'lessons' && (
          <LessonDetailView
            level={activeLevel}
            lessonNumber={selectedLesson}
            maxLessons={lessons.length || 15}
            calligraphyFont={calligraphyFont}
            audioSpeed={audioSpeed}
            onSelectLesson={setSelectedLesson}
            onBackToRoadmap={() => setActiveTab('roadmap')}
            onOpenFlashcards={(num) => openFlashcards(num)}
            onStartPractice={(num) => startPractice({ lesson: num, scope: 'lesson' })}
            onOpenLectureVideo={(videoId) => openLecture({ videoId })}
          />
        )}

        {activeTab === 'practice' && (
          <PracticeHub
            level={activeLevel}
            initialConfig={practiceConfig}
            openErrorsCount={openErrorsCount}
            calligraphyFont={calligraphyFont}
            audioSpeed={audioSpeed}
            onProgressUpdated={refreshStats}
          />
        )}

        {activeTab === 'analytics' && (
          <ErrorBankAndStats
            level={activeLevel}
            calligraphyFont={calligraphyFont}
            audioSpeed={audioSpeed}
            onStartRemediation={(vocabIds) =>
              startPractice({
                scope: 'errors',
                mode: 'error_remediation',
                vocabIds,
              })
            }
            onProgressUpdated={refreshStats}
          />
        )}

        {activeTab === 'resources' && <ResourceManager onImported={refreshStats} />}
      </main>
    </div>
  );
}

export default App;
