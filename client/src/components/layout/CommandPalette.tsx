import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Compass,
  FolderArchive,
  Layers,
  Mic2,
  PlaySquare,
  Search,
  Target,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import type { LessonSummary, NavTab, VocabItem } from '../../types';
import { speakChinese } from '../../utils/audio';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  lessons: LessonSummary[];
  audioSpeed: number;
  onNavigateTab: (tab: NavTab) => void;
  onOpenLesson: (lessonNum: number) => void;
  onOpenFlashcardsForLesson: (lessonNum: number) => void;
}

export function CommandPalette({
  open,
  onClose,
  lessons,
  audioSpeed,
  onNavigateTab,
  onOpenLesson,
  onOpenFlashcardsForLesson,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [vocabMatches, setVocabMatches] = useState<VocabItem[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setVocabMatches([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.getVocab({ search: trimmed });
        setVocabMatches(res.items.slice(0, 8));
      } catch {
        setVocabMatches([]);
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  const navQuickActions: Array<{ id: NavTab; label: string; desc: string; icon: typeof Compass }> = [
    { id: 'roadmap', label: 'Lộ trình HSK 3.0', desc: 'Tổng quan 15 bài học & chỉ số SRS', icon: Compass },
    { id: 'lectures', label: 'Phòng Bài giảng Video', desc: '76 video bài giảng đồng bộ sổ tay', icon: PlaySquare },
    { id: 'lessons', label: 'Bài khóa & Ngữ pháp', desc: 'Hội thoại, ngữ pháp & bài đọc văn hóa', icon: BookOpen },
    { id: 'phonetics', label: 'Phòng Ngữ âm Pinyin · IPA', desc: 'Bảng âm tiết, khẩu hình SVG & thanh điệu', icon: Mic2 },
    { id: 'flashcards', label: 'Flashcard & Nét viết', desc: 'Hoạt ảnh viết chữ, bộ thủ & câu chuyện nhớ từ', icon: Layers },
    { id: 'practice', label: 'Luyện tập thích ứng', desc: '6 chế độ bài tập SLA & phục hồi lỗi', icon: Target },
    { id: 'analytics', label: 'Phân tích lỗi sai', desc: 'Thống kê điểm nghẽn nhận thức & biểu đồ', icon: BarChart3 },
    { id: 'resources', label: 'Quản lý Tài nguyên', desc: 'Nạp giáo trình HSK 1–6 & đồng bộ playlist', icon: FolderArchive },
  ];

  const qLower = query.trim().toLowerCase();
  const filteredNav = qLower
    ? navQuickActions.filter(
        (n) => n.label.toLowerCase().includes(qLower) || n.desc.toLowerCase().includes(qLower)
      )
    : navQuickActions;

  const filteredLessons = lessons.filter((l) => {
    if (!qLower) return true;
    return (
      `bài ${l.lesson_number}`.includes(qLower) ||
      String(l.lesson_number) === qLower ||
      (l.title_zh || '').toLowerCase().includes(qLower) ||
      (l.title_vi || '').toLowerCase().includes(qLower) ||
      (l.title_en || '').toLowerCase().includes(qLower)
    );
  });

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/65 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-24 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl floating-dock rounded-2xl overflow-hidden text-slate-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center gap-3">
          <Search className="w-4 h-4 text-sky-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
            }}
            placeholder="Tìm từ vựng HSK, chuyển nhanh tới bài học hoặc phân khu..."
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[65vh] overflow-y-auto p-2 space-y-4">
          {vocabMatches.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                Từ vựng HSK khớp nhanh
              </div>
              <div className="space-y-1">
                {vocabMatches.map((v) => (
                  <div
                    key={v.id}
                    className="px-3 py-2 rounded-xl hover:bg-white/[0.06] flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-base font-semibold font-sans-sc text-white">
                          {v.hanzi}
                        </span>
                        <span className="text-xs text-sky-400">{v.pinyin}</span>
                        <span className="text-[11px] text-slate-400 truncate">
                          — {v.meaning_vi}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => speakChinese({ hanzi: v.hanzi, speed: audioSpeed })}
                        className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-sky-500/20 text-slate-300 hover:text-sky-300 cursor-pointer"
                        title="Phát âm"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          onOpenFlashcardsForLesson(v.primary_lesson);
                          onClose();
                        }}
                        className="px-2 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-[11px] text-sky-300 cursor-pointer"
                      >
                        Bài {String(v.primary_lesson).padStart(2, '0')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredNav.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Điều hướng không gian học
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {filteredNav.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onNavigateTab(item.id);
                        onClose();
                      }}
                      className="px-3 py-2.5 rounded-xl hover:bg-white/[0.06] text-left flex items-center gap-2.5 transition-colors cursor-pointer group"
                    >
                      <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-400/20 flex items-center justify-center text-sky-400 shrink-0">
                        <Icon className="w-4 h-4" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-slate-100 group-hover:text-sky-300 transition-colors">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{item.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {filteredLessons.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Bài học giáo trình HSK 3.0
              </div>
              <div className="space-y-0.5">
                {filteredLessons.slice(0, 8).map((les) => (
                  <button
                    key={les.lesson_number}
                    onClick={() => {
                      onOpenLesson(les.lesson_number);
                      onClose();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-white/[0.06] flex items-center justify-between text-left transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-num text-xs text-sky-400 font-semibold w-7">
                        {String(les.lesson_number).padStart(2, '0')}
                      </span>
                      <span className="text-sm font-sans-sc text-slate-100 font-medium">
                        {les.title_zh}
                      </span>
                      <span className="text-xs text-slate-400 truncate">{les.title_vi}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
