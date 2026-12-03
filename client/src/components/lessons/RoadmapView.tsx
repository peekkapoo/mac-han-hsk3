import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  FolderPlus,
  Layers,
  Play,
  PlaySquare,
  Target,
} from 'lucide-react';
import type { HskLevelInfo, LessonSummary, SrsStats } from '../../types';

interface RoadmapViewProps {
  levels: HskLevelInfo[];
  activeLevel: number;
  onSelectLevel: (level: number) => void;
  lessons: LessonSummary[];
  srsStats: SrsStats | null;
  openErrorsCount: number;
  onOpenLesson: (lessonNum: number) => void;
  onOpenFlashcards: (lessonNum?: number, dueOnly?: boolean) => void;
  onStartPractice: (opts: { lesson?: number; scope?: 'lesson' | 'srs_due' | 'errors' }) => void;
  onOpenLecture: (opts: {
    level?: number;
    lesson?: number;
    sectionType?: 'phonetics' | 'listening' | 'lesson';
  }) => void;
  onOpenResources: () => void;
}

export function RoadmapView({
  levels,
  activeLevel,
  onSelectLevel,
  lessons,
  srsStats,
  openErrorsCount,
  onOpenLesson,
  onOpenFlashcards,
  onStartPractice,
  onOpenLecture,
  onOpenResources,
}: RoadmapViewProps) {
  const currentLevelInfo = levels.find((l) => l.level === activeLevel);
  const studiedTotal = srsStats
    ? srsStats.counts.learning +
      srsStats.counts.review +
      srsStats.counts.mastered +
      srsStats.counts.leech
    : 0;
  const masteredTotal = srsStats?.counts.mastered ?? 0;

  return (
    <div className="space-y-8">
      {/* Architectural Hero & KPI Strip */}
      <section className="ui-surface rounded-3xl p-6 sm:p-8 space-y-7 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-sky-500/[0.06] blur-3xl"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-sky-500/10 border border-sky-500/20 text-[11px] font-medium text-sky-400 tracking-wide">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
              <span>KHUNG HSK 3.0 · TAM ĐẲNG CỬU CẤP</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              {currentLevelInfo?.title || `HSK ${activeLevel} (3.0)`}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {currentLevelInfo?.textbook_name} · {currentLevelInfo?.author}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => onOpenLecture({ level: activeLevel })}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs sm:text-sm font-semibold transition-colors cursor-pointer shadow-[0_0_24px_rgba(14,165,233,0.22)]"
            >
              <PlaySquare className="w-4 h-4" strokeWidth={2} />
              Phòng Bài giảng Video
            </button>

            <button
              onClick={() => onOpenFlashcards(undefined, true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl ui-elevated hover:border-sky-500/40 text-[var(--text-primary)] text-xs sm:text-sm font-medium transition-colors cursor-pointer"
            >
              <Layers className="w-4 h-4 text-sky-400" strokeWidth={1.8} />
              <span>Ôn SRS</span>
              <span className="font-mono-num text-xs px-1.5 py-0.5 rounded-md bg-sky-500/15 text-sky-400">
                {srsStats?.dueNow ?? 0}
              </span>
            </button>

            <button
              onClick={() =>
                onStartPractice({ scope: openErrorsCount > 0 ? 'errors' : 'srs_due' })
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl ui-elevated hover:border-sky-500/40 text-[var(--text-primary)] text-xs sm:text-sm font-medium transition-colors cursor-pointer"
            >
              <Target className="w-4 h-4 text-cyan-400" strokeWidth={1.8} />
              <span>
                {openErrorsCount > 0 ? `Khắc phục ${openErrorsCount} lỗi` : 'Luyện tập thích ứng'}
              </span>
            </button>
          </div>
        </div>

        {/* 4 Minimalist Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-2">
          <div className="ui-subtle rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Tiến độ từ vựng</span>
              <BookOpen className="w-4 h-4 text-sky-400" strokeWidth={1.75} />
            </div>
            <div className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">
              {studiedTotal}
              <span className="text-sm font-normal text-[var(--text-muted)]">
                {' '}
                / {srsStats?.total ?? 0}
              </span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Thành thạo bền vững: <span className="text-sky-400 font-medium">{masteredTotal}</span> từ
            </div>
          </div>

          <div className="ui-subtle rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Lượt ôn hôm nay</span>
              <CheckCircle2 className="w-4 h-4 text-teal-400" strokeWidth={1.75} />
            </div>
            <div className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">
              {srsStats?.reviewedToday ?? 0}
              <span className="text-sm font-normal text-[var(--text-muted)]"> lượt</span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Đến hạn cần ôn: <span className="font-mono-num text-[var(--text-secondary)]">{srsStats?.dueNow ?? 0}</span>
            </div>
          </div>

          <div className="ui-subtle rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Nhịp duy trì</span>
              <Activity className="w-4 h-4 text-blue-400" strokeWidth={1.75} />
            </div>
            <div className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">
              {srsStats?.streakDays ?? 0}
              <span className="text-sm font-normal text-[var(--text-muted)]"> ngày</span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Chu kỳ giãn cách SM-2 · 0·1·3·7·14
            </div>
          </div>

          <div className="ui-subtle rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Điểm nghẽn cần sửa</span>
              <AlertCircle className="w-4 h-4 text-indigo-400" strokeWidth={1.75} />
            </div>
            <div className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">
              {openErrorsCount}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Từ hay nhầm (Leech): <span className="font-mono-num">{srsStats?.counts.leech ?? 0}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Clean HSK 1-6 Level Strip */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Chuyển cấp độ HSK 3.0
            </h2>
            <span className="text-xs text-[var(--text-muted)]">Sơ cấp 1–3 · Trung cấp 4–6</span>
          </div>
          <button
            onClick={onOpenResources}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Quản lý & nạp giáo trình
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {levels.map((lvl) => {
            const selected = lvl.level === activeLevel;
            const loaded = lvl.is_loaded === 1 && lvl.vocab_count > 0;
            return (
              <button
                key={lvl.level}
                onClick={() => onSelectLevel(lvl.level)}
                className={`p-3.5 rounded-2xl text-left transition-all cursor-pointer border ${
                  selected
                    ? 'bg-sky-500/10 border-sky-400/45 shadow-[inset_0_1px_0_rgba(56,189,248,0.18)]'
                    : loaded
                      ? 'ui-surface hover:border-sky-500/30'
                      : 'ui-subtle opacity-70 hover:opacity-100 border-dashed'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`font-mono-num text-xs font-bold ${
                      selected ? 'text-sky-400' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    HSK {lvl.level}
                  </span>
                  <span
                    className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded-md ${
                      loaded
                        ? 'bg-sky-500/12 text-sky-400'
                        : 'bg-slate-500/10 text-[var(--text-muted)]'
                    }`}
                  >
                    {loaded ? `${lvl.vocab_count} từ` : 'Trống'}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-1 truncate">
                  {lvl.level <= 3 ? 'Sơ cấp (初等)' : 'Trung cấp (中等)'}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Lessons Matrix */}
      {lessons.length === 0 ? (
        <div className="ui-surface rounded-3xl p-12 text-center space-y-4 border-dashed">
          <p className="text-base font-semibold text-[var(--text-primary)]">
            Cấp độ HSK {activeLevel} chưa có giáo trình văn bản hoặc bảng từ vựng.
          </p>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Tải lên file Excel từ vựng hoặc Markdown giáo trình HSK 3.0 để tự động khởi tạo lộ trình
            bài học, thẻ từ và bài tập thích ứng.
          </p>
          <button
            onClick={onOpenResources}
            className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            Nạp tài nguyên HSK {activeLevel}
          </button>
        </div>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Giáo trình {lessons.length} bài học cốt lõi
            </h2>
            <span className="text-xs text-[var(--text-muted)]">
              Đồng bộ bài khóa, video bài giảng, thẻ Hán tự & kiểm tra thích ứng
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {lessons.map((lesson) => {
              const pct =
                lesson.vocab_count > 0
                  ? Math.min(
                      100,
                      Math.round(
                        ((lesson.mastered_count + lesson.studied_count * 0.35) /
                          lesson.vocab_count) *
                          100
                      )
                    )
                  : 0;

              return (
                <article
                  key={lesson.lesson_number}
                  className="ui-surface rounded-2xl p-5 flex flex-col justify-between hover:border-sky-500/35 transition-all group"
                >
                  <div>
                    {/* Index & Badges */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-md bg-sky-500/12 text-sky-400">
                          {String(lesson.lesson_number).padStart(2, '0')}
                        </span>
                        <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                          Tr.{lesson.page_number}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {lesson.open_errors > 0 && (
                          <span className="font-mono-num px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 text-[10px] font-medium">
                            {lesson.open_errors} lỗi
                          </span>
                        )}
                        <span className="font-mono-num px-2 py-0.5 rounded-md ui-subtle text-[var(--text-secondary)] text-[10px]">
                          {lesson.vocab_count} từ
                        </span>
                      </div>
                    </div>

                    {/* Title Block */}
                    <button
                      onClick={() => onOpenLesson(lesson.lesson_number)}
                      className="mt-3.5 text-left w-full group/title cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-sans-sc text-xl font-semibold text-[var(--text-primary)] group-hover/title:text-sky-400 transition-colors leading-snug">
                          {lesson.title_zh}
                        </h3>
                        <ArrowUpRight className="w-4 h-4 text-[var(--text-muted)] group-hover/title:text-sky-400 shrink-0 mt-1 transition-transform group-hover/title:translate-x-0.5 group-hover/title:-translate-y-0.5" />
                      </div>
                      <p className="text-xs font-medium text-sky-400/90 mt-1">{lesson.title_vi}</p>
                      {lesson.title_en && (
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5 line-clamp-1">
                          {lesson.title_en}
                        </p>
                      )}
                    </button>

                    {/* Subtle Meta Tags */}
                    <div className="mt-3.5 flex flex-wrap gap-1.5 text-[10px] text-[var(--text-muted)]">
                      <span className="px-2 py-0.5 rounded-md ui-subtle">
                        {lesson.grammar_count} chủ điểm ngữ pháp
                      </span>
                      {lesson.has_tongue_twister && (
                        <span className="px-2 py-0.5 rounded-md ui-subtle text-cyan-400/90">
                          Rào khẩu lệnh
                        </span>
                      )}
                      {lesson.has_cultural_bonus && (
                        <span className="px-2 py-0.5 rounded-md ui-subtle">Văn hóa</span>
                      )}
                    </div>
                  </div>

                  {/* Thin Progress Line + Clean Action Row */}
                  <div className="mt-5 pt-3.5 border-t border-[var(--border-subtle)] space-y-3">
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
                        <span>Mức độ nắm vững</span>
                        <span className="font-mono-num text-[var(--text-secondary)] font-medium">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1 rounded-full bg-slate-500/15 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-sky-500 to-cyan-400 rounded-full transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        onClick={() => onOpenLesson(lesson.lesson_number)}
                        className="px-2 py-1.5 rounded-lg bg-sky-500/12 hover:bg-sky-500/22 text-sky-400 text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>Bài khóa</span>
                      </button>

                      <button
                        onClick={() =>
                          onOpenLecture({ level: activeLevel, lesson: lesson.lesson_number })
                        }
                        className="px-2 py-1.5 rounded-lg ui-elevated hover:border-sky-500/35 text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <PlaySquare className="w-3 h-3 text-sky-400" />
                        <span>Video</span>
                      </button>

                      <button
                        onClick={() => onOpenFlashcards(lesson.lesson_number)}
                        className="px-2 py-1.5 rounded-lg ui-elevated hover:border-sky-500/35 text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <Layers className="w-3 h-3" />
                        <span>Thẻ từ</span>
                      </button>

                      <button
                        onClick={() =>
                          onStartPractice({ lesson: lesson.lesson_number, scope: 'lesson' })
                        }
                        className="px-2 py-1.5 rounded-lg ui-elevated hover:border-sky-500/35 text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <Play className="w-3 h-3 text-cyan-400" />
                        <span>Tập</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
