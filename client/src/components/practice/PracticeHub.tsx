import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  AudioLines,
  BookOpen,
  Eye,
  Layers,
  PenTool,
  Play,
  Sparkles,
} from 'lucide-react';
import { api } from '../../api/client';
import type { CalligraphyFont, ExerciseMode, GeneratedQuestion } from '../../types';
import { ExerciseSession } from './ExerciseSession';

interface PracticeHubProps {
  level: number;
  initialConfig?: {
    lesson?: number;
    scope?: 'lesson' | 'srs_due' | 'errors' | 'all';
    mode?: ExerciseMode;
    vocabIds?: number[];
  } | null;
  openErrorsCount: number;
  calligraphyFont: CalligraphyFont;
  audioSpeed: number;
  onProgressUpdated: () => void;
}

const MODES: Array<{
  id: ExerciseMode;
  title: string;
  desc: string;
  research: string;
  icon: typeof Layers;
}> = [
  {
    id: 'error_remediation',
    title: 'Khắc phục Lỗi sai Thích ứng',
    desc: 'Tự động trích các từ trong Sổ Lỗi Sai và chọn đúng dạng bài tập (thanh điệu, mặt chữ, ngữ cảnh) theo điểm yếu của bạn.',
    research: 'Gass et al. (2020) · Error Remediation',
    icon: AlertTriangle,
  },
  {
    id: 'receptive_productive',
    title: 'Truy hồi 2 chiều (Hán ↔ Việt)',
    desc: 'Kết hợp đọc Thuần Hán tự chọn nghĩa (tiếp nhận) và nhìn nghĩa Việt chọn đúng chữ Hán (sản sinh chủ động).',
    research: 'Nation (2022) · Bidirectional Retrieval',
    icon: Layers,
  },
  {
    id: 'listening_tone',
    title: 'Nghe & Phân biệt Thanh điệu',
    desc: 'Nghe âm thanh chọn Pinyin chuẩn thanh hoặc tự gõ phiên âm (hỗ trợ gõ số như ni3). Tách riêng lỗi thanh điệu và âm đầu.',
    research: 'Kadota (2019) · Phonological Awareness',
    icon: AudioLines,
  },
  {
    id: 'orthographic_radical',
    title: 'Nhận diện Bộ thủ & Chữ gần giống',
    desc: 'Thử thách phân biệt các cặp chữ dễ nhầm (买/卖, 大/太, 午/牛) và xác định đúng bộ thủ ngữ nghĩa.',
    research: 'Dehaene (2009) · Orthographic Processing',
    icon: Eye,
  },
  {
    id: 'contextual_cloze',
    title: 'Điền khuyết Ngữ cảnh & Hội thoại',
    desc: 'Vận dụng từ đúng vị trí ngữ pháp trong câu ví dụ và hội thoại thực tế của giáo trình HSK 3.0.',
    research: 'Nation (2022) · Contextual Collocation',
    icon: BookOpen,
  },
  {
    id: 'stroke_production',
    title: 'Viết Bút thuận Trực tiếp',
    desc: 'Kiểm tra trí nhớ vận động trên ô Mễ tự cách tương tác, phát hiện lỗi sai thứ tự nét theo thời gian thực.',
    research: 'Motor-Orthographic Recall',
    icon: PenTool,
  },
];

export function PracticeHub({
  level,
  initialConfig,
  openErrorsCount,
  calligraphyFont,
  audioSpeed,
  onProgressUpdated,
}: PracticeHubProps) {
  const [scope, setScope] = useState<'lesson' | 'srs_due' | 'errors' | 'all'>(
    initialConfig?.scope || (openErrorsCount > 0 ? 'errors' : 'lesson')
  );
  const [lesson, setLesson] = useState<number>(initialConfig?.lesson || 1);
  const [mode, setMode] = useState<ExerciseMode>(
    initialConfig?.mode || (openErrorsCount > 0 ? 'error_remediation' : 'receptive_productive')
  );
  const [count, setCount] = useState(10);
  const [activeQuestions, setActiveQuestions] = useState<GeneratedQuestion[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!initialConfig) return;
    if (initialConfig.scope) setScope(initialConfig.scope);
    if (initialConfig.lesson) setLesson(initialConfig.lesson);
    if (initialConfig.mode) setMode(initialConfig.mode);
    if (initialConfig.vocabIds && initialConfig.vocabIds.length > 0) {
      startSession({
        mode: initialConfig.mode || 'error_remediation',
        vocabIds: initialConfig.vocabIds,
      });
    }
  }, [initialConfig]);

  const startSession = async (override?: {
    mode?: ExerciseMode;
    scope?: 'lesson' | 'srs_due' | 'errors' | 'all';
    lesson?: number;
    vocabIds?: number[];
  }) => {
    setLoading(true);
    try {
      const targetMode = override?.mode ?? mode;
      const targetScope = override?.scope ?? scope;
      const res = await api.generateExercises({
        hskLevel: level,
        lesson: targetScope === 'lesson' ? override?.lesson ?? lesson : undefined,
        scope: targetScope,
        mode: targetMode,
        count,
        vocabIds: override?.vocabIds,
      });
      setActiveQuestions(res.questions);
    } finally {
      setLoading(false);
    }
  };

  if (activeQuestions) {
    return (
      <ExerciseSession
        questions={activeQuestions}
        hskLevel={level}
        lessonNumber={scope === 'lesson' ? lesson : undefined}
        calligraphyFont={calligraphyFont}
        audioSpeed={audioSpeed}
        onExit={() => setActiveQuestions(null)}
        onPracticeMistakes={(vocabIds) =>
          startSession({ mode: 'error_remediation', scope: 'errors', vocabIds })
        }
        onProgressUpdated={onProgressUpdated}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="ui-surface rounded-3xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-400 uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              Hệ thống bài tập thích ứng · SLA Architecture
            </div>
            <h1 className="text-2xl font-bold text-[var(--text-primary)]">
              Trung Tâm Luyện Tập Thích Ứng
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl">
              Mỗi câu sai được tự động bóc tách nguyên nhân (thanh điệu, mặt chữ, nghĩa, ngữ cảnh,
              thứ tự nét) và đưa vào chu trình khắc phục.
            </p>
          </div>

          {openErrorsCount > 0 && (
            <button
              onClick={() => startSession({ mode: 'error_remediation', scope: 'errors' })}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs sm:text-sm font-semibold cursor-pointer shrink-0 transition-colors"
            >
              <AlertTriangle className="w-4 h-4" />
              Khắc phục {openErrorsCount} lỗi tồn đọng
            </button>
          )}
        </div>

        {/* Scope & Count Config */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-[var(--border-subtle)]">
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Phạm vi dữ liệu
            </label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as typeof scope)}
              className="w-full px-3.5 py-2.5 rounded-xl ui-subtle text-xs sm:text-sm font-medium text-[var(--text-primary)] focus:outline-none focus:border-sky-400 cursor-pointer"
            >
              <option value="lesson" className="bg-[#0d121b] text-slate-100">Theo Bài học giáo trình</option>
              <option value="errors" className="bg-[#0d121b] text-slate-100">Sổ Lỗi Sai ({openErrorsCount})</option>
              <option value="srs_due" className="bg-[#0d121b] text-slate-100">Từ đến hạn SRS hôm nay</option>
              <option value="all" className="bg-[#0d121b] text-slate-100">Toàn bộ HSK {level}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Bài học mục tiêu
            </label>
            <select
              value={lesson}
              disabled={scope !== 'lesson'}
              onChange={(e) => setLesson(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl ui-subtle text-xs sm:text-sm font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer disabled:opacity-40"
            >
              {Array.from({ length: 15 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n} className="bg-[#0d121b] text-slate-100">
                  Bài {String(n).padStart(2, '0')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Độ dài phiên
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[5, 10, 20].map((n) => (
                <button
                  key={n}
                  onClick={() => setCount(n)}
                  className={`py-2.5 rounded-xl text-xs sm:text-sm font-mono-num font-semibold border cursor-pointer transition-colors ${
                    count === n
                      ? 'bg-sky-500/18 text-sky-400 border-sky-400/40'
                      : 'ui-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {n} câu
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 6 Exercise Modes */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <div
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`rounded-2xl p-5 flex flex-col justify-between gap-4 cursor-pointer transition-all border ${
                active
                  ? 'bg-sky-500/[0.07] border-sky-400/45 shadow-[inset_0_1px_0_rgba(56,189,248,0.16)]'
                  : 'ui-surface hover:border-sky-500/30'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div
                    className={`p-2.5 rounded-xl ${
                      active
                        ? 'bg-sky-500 text-slate-950'
                        : 'ui-subtle text-sky-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.9} />
                  </div>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-md ui-subtle text-[var(--text-muted)]">
                    {m.research.split('·')[0].trim()}
                  </span>
                </div>
                <h2 className="font-semibold text-base text-[var(--text-primary)]">{m.title}</h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{m.desc}</p>
              </div>

              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--text-muted)] truncate">{m.research}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setMode(m.id);
                    startSession({ mode: m.id });
                  }}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                >
                  <Play className="w-3 h-3 fill-current" />
                  Bắt đầu
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
