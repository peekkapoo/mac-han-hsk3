import { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  List,
  RotateCw,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { api } from '../../api/client';
import type { CalligraphyFont, VocabItem } from '../../types';
import { speakChinese } from '../../utils/audio';
import {
  extractCjkChars,
  getCalligraphyFontClass,
  getToneColor,
  getToneSandhiHints,
  splitPinyinTokens,
} from '../../utils/pinyin';
import { CharacterExplorerModal } from './CharacterExplorerModal';
import { HanziStrokePlayer } from './HanziStrokePlayer';

interface FlashcardDeckProps {
  level: number;
  initialLesson?: number | 'all' | 'due' | 'errors';
  calligraphyFont: CalligraphyFont;
  onChangeFont: (font: CalligraphyFont) => void;
  audioSpeed: number;
  onProgressUpdated: () => void;
}

export function FlashcardDeck({
  level,
  initialLesson = 'all',
  calligraphyFont,
  onChangeFont,
  audioSpeed,
  onProgressUpdated,
}: FlashcardDeckProps) {
  const [lessonFilter, setLessonFilter] = useState<string>(String(initialLesson));
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'deck' | 'list'>('deck');
  const [direction, setDirection] = useState<'hanzi_to_vi' | 'vi_to_hanzi' | 'audio_to_hanzi'>(
    'hanzi_to_vi'
  );
  const [pureHanziMode, setPureHanziMode] = useState(false);

  const [items, setItems] = useState<VocabItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [modalChar, setModalChar] = useState<string | null>(null);
  const [ratingInfo, setRatingInfo] = useState<string | null>(null);

  useEffect(() => {
    setLessonFilter(String(initialLesson));
  }, [initialLesson]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const load = async () => {
      try {
        if (lessonFilter === 'due') {
          const res = await api.getSrsQueue(level, undefined, 60);
          if (active) setItems(res.items);
        } else {
          const res = await api.getVocab({
            level,
            lesson: /^\d+$/.test(lessonFilter) ? Number(lessonFilter) : undefined,
            category: categoryFilter,
            status: lessonFilter === 'errors' ? 'leech' : undefined,
            search: search || undefined,
          });
          let list = res.items;
          if (lessonFilter === 'errors') {
            const allRes = await api.getVocab({ level, search: search || undefined });
            list = allRes.items.filter(
              (w) => (w.unresolved_errors ?? 0) > 0 || w.srs.status === 'leech'
            );
          }
          if (active) setItems(list);
        }
      } finally {
        if (active) {
          setLoading(false);
          setCurrentIndex(0);
          setIsFlipped(false);
          setRatingInfo(null);
        }
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [level, lessonFilter, categoryFilter, search]);

  const currentCard = items[currentIndex] || null;
  const fontClass = getCalligraphyFontClass(calligraphyFont);

  const toneTokens = useMemo(
    () => (currentCard ? splitPinyinTokens(currentCard.pinyin) : []),
    [currentCard]
  );

  const sandhiHints = useMemo(
    () => (currentCard ? getToneSandhiHints(currentCard.hanzi, currentCard.pinyin) : []),
    [currentCard]
  );

  useEffect(() => {
    if (viewMode !== 'deck' || !currentCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (e.key.toLowerCase() === 'a') {
        speakChinese({ hanzi: currentCard.hanzi, speed: audioSpeed });
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      } else if (isFlipped && ['1', '2', '3', '4'].includes(e.key)) {
        handleRate(Number(e.key) as 1 | 2 | 3 | 4);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const goNext = () => {
    if (items.length === 0) return;
    setIsFlipped(false);
    setRatingInfo(null);
    setCurrentIndex((i) => (i + 1) % items.length);
  };

  const goPrev = () => {
    if (items.length === 0) return;
    setIsFlipped(false);
    setRatingInfo(null);
    setCurrentIndex((i) => (i - 1 + items.length) % items.length);
  };

  const handleRate = async (rating: 1 | 2 | 3 | 4) => {
    if (!currentCard) return;
    const res = await api.reviewSrs(currentCard.id, rating, {
      exerciseType: 'flashcard_recall',
      errorCategory: 'meaning_confusion',
    });
    const labels: Record<number, string> = {
      1: 'Đã ghi vào Sổ Lỗi Sai — sẽ ôn lại trong hôm nay.',
      2: `Đã xếp lịch ôn sớm (${res.nextPreviews[2]}).`,
      3: `Đúng nhịp SRS — hẹn ôn sau ${res.nextPreviews[3]}.`,
      4: `Đã thuộc vững — giãn lịch ${res.nextPreviews[4]}.`,
    };
    setRatingInfo(labels[rating]);
    onProgressUpdated();
    setTimeout(() => {
      goNext();
    }, 520);
  };

  return (
    <div className="space-y-5">
      {/* Minimalist Filter & Mode Bar */}
      <div className="ui-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={lessonFilter}
            onChange={(e) => setLessonFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl ui-subtle text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-sky-400 cursor-pointer"
          >
            <option value="all" className="bg-[#0d121b] text-slate-100">Tất cả 15 bài HSK {level}</option>
            <option value="due" className="bg-[#0d121b] text-slate-100">Hàng đợi SRS đến hạn</option>
            <option value="errors" className="bg-[#0d121b] text-slate-100">Từ hay sai / Leech</option>
            {Array.from({ length: 15 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={String(n)} className="bg-[#0d121b] text-slate-100">
                Bài {String(n).padStart(2, '0')}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl ui-subtle text-xs font-medium text-[var(--text-secondary)] focus:outline-none cursor-pointer"
          >
            <option value="all" className="bg-[#0d121b] text-slate-100">Mọi phân loại</option>
            <option value="Từ vựng chính" className="bg-[#0d121b] text-slate-100">Từ vựng chính</option>
            <option value="Mở rộng (*)" className="bg-[#0d121b] text-slate-100">Mở rộng (*)</option>
            <option value="Tên riêng / mục riêng" className="bg-[#0d121b] text-slate-100">Tên riêng</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm Hán tự, Pinyin, nghĩa..."
              className="pl-8 pr-3 py-1.5 rounded-xl ui-subtle text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] w-48 focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={direction}
            onChange={(e) => {
              setDirection(e.target.value as typeof direction);
              setIsFlipped(false);
            }}
            className="px-3 py-1.5 rounded-xl ui-subtle text-xs font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
          >
            <option value="hanzi_to_vi" className="bg-[#0d121b] text-slate-100">Chiều: Hán tự → Nghĩa</option>
            <option value="vi_to_hanzi" className="bg-[#0d121b] text-slate-100">Chiều: Việt → Hán tự</option>
            <option value="audio_to_hanzi" className="bg-[#0d121b] text-slate-100">Chiều: Nghe → Nhận chữ</option>
          </select>

          <button
            onClick={() => setPureHanziMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer transition-colors ${
              pureHanziMode
                ? 'bg-sky-500/18 text-sky-400 border-sky-400/40'
                : 'ui-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
            title="Ẩn Pinyin ở mặt trước để đọc trực tiếp mặt chữ Hán"
          >
            {pureHanziMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            Thuần Hán tự
          </button>

          <button
            onClick={() => setViewMode((v) => (v === 'deck' ? 'list' : 'deck'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl ui-elevated hover:border-sky-400/40 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
          >
            <List className="w-3.5 h-3.5 text-sky-400" />
            {viewMode === 'deck' ? `Bảng (${items.length})` : 'Chế độ Thẻ'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="ui-surface rounded-3xl p-12 text-center text-sm text-[var(--text-secondary)]">
          Đang tải bộ thẻ từ vựng...
        </div>
      ) : items.length === 0 ? (
        <div className="ui-surface rounded-3xl border-dashed p-12 text-center space-y-3">
          <p className="font-semibold text-[var(--text-primary)]">
            Không có từ vựng nào khớp bộ lọc hiện tại.
          </p>
          <button
            onClick={() => {
              setLessonFilter('all');
              setCategoryFilter('all');
              setSearch('');
            }}
            className="text-xs font-medium text-sky-400 hover:underline cursor-pointer"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      ) : viewMode === 'list' ? (
        <div className="ui-surface rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="ui-subtle text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                <tr>
                  <th className="p-3.5">Bài</th>
                  <th className="p-3.5">Hán tự</th>
                  <th className="p-3.5">Pinyin</th>
                  <th className="p-3.5">Hán Việt</th>
                  <th className="p-3.5">Nghĩa tiếng Việt</th>
                  <th className="p-3.5">SRS</th>
                  <th className="p-3.5">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {items.map((w, idx) => (
                  <tr key={w.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                    <td className="p-3.5 font-mono-num text-xs text-[var(--text-muted)]">
                      {w.lessons.map((n) => String(n).padStart(2, '0')).join(', ')}
                    </td>
                    <td className={`p-3.5 ${fontClass} text-xl font-semibold text-[var(--text-primary)]`}>
                      {w.hanzi}
                    </td>
                    <td className="p-3.5 font-medium text-sky-400">{w.pinyin}</td>
                    <td className="p-3.5 text-xs text-[var(--text-secondary)]">{w.han_viet}</td>
                    <td className="p-3.5 text-[var(--text-primary)]">{w.meaning_vi}</td>
                    <td className="p-3.5">
                      <span className="text-[10px] px-2 py-0.5 rounded-md ui-subtle text-[var(--text-secondary)] font-mono-num uppercase">
                        {w.srs.status}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => speakChinese({ hanzi: w.hanzi, speed: audioSpeed })}
                          className="p-1.5 rounded-lg ui-subtle hover:border-sky-400/40 text-sky-400 cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            setCurrentIndex(idx);
                            setViewMode('deck');
                            setIsFlipped(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 text-xs font-medium cursor-pointer"
                        >
                          Mở thẻ
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        currentCard && (
          <div className="space-y-4">
            {/* Card Navigator */}
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-2">
                <button
                  onClick={goPrev}
                  className="p-1.5 rounded-xl ui-surface hover:border-sky-400/40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                  {currentIndex + 1} / {items.length}
                </span>
                <button
                  onClick={goNext}
                  className="p-1.5 rounded-xl ui-surface hover:border-sky-400/40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="hidden sm:flex items-center gap-3 text-[11px] text-[var(--text-muted)] font-mono-num">
                <span>[Space] Lật</span>
                <span>[A] Nghe</span>
                <span>[1–4] Chấm SRS</span>
              </div>
            </div>

            {/* Flashcard Stage */}
            <div className="ui-surface rounded-3xl overflow-hidden">
              {/* Top Meta Strip */}
              <div className="px-6 py-3.5 ui-subtle border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono-num px-2.5 py-0.5 rounded-md bg-sky-500/12 text-sky-400 font-semibold">
                    Bài {currentCard.lessons.join(', ')} · Tr.{currentCard.book_page}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md ui-surface text-[var(--text-secondary)]">
                    {currentCard.category}
                  </span>
                  {(currentCard.unresolved_errors ?? 0) > 0 && (
                    <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 font-medium">
                      {currentCard.unresolved_errors} lỗi cần sửa
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="hidden sm:flex items-center p-0.5 rounded-xl ui-surface">
                    {(
                      [
                        ['noto-sans', 'Không chân'],
                        ['lxgw-wenkai', 'Khải thư'],
                        ['ma-shan-zheng', 'Bút lông'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        onClick={() => onChangeFont(id)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                          calligraphyFont === id
                            ? 'bg-sky-500/20 text-sky-400 font-semibold'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => setIsFlipped((f) => !f)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    {isFlipped ? 'Mặt trước' : 'Lật mặt sau'}
                  </button>
                </div>
              </div>

              {!isFlipped ? (
                /* FRONT OF CARD */
                <div
                  onClick={() => setIsFlipped(true)}
                  className="p-10 sm:p-14 flex flex-col items-center justify-center text-center min-h-[360px] cursor-pointer hover:bg-[var(--bg-hover)]/40 transition-colors space-y-5"
                >
                  {direction === 'hanzi_to_vi' && (
                    <>
                      <div
                        className={`${fontClass} text-7xl sm:text-8xl font-bold text-[var(--text-primary)] tracking-tight`}
                      >
                        {currentCard.hanzi}
                      </div>
                      {!pureHanziMode && (
                        <div className="flex items-center gap-2 text-2xl font-semibold">
                          {toneTokens.map((tok, i) => (
                            <span key={i} style={{ color: getToneColor(tok.tone) }}>
                              {tok.text}
                            </span>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  {direction === 'vi_to_hanzi' && (
                    <>
                      <div className="text-[11px] font-semibold uppercase tracking-widest text-sky-400">
                        Truy hồi chữ Hán & Pinyin
                      </div>
                      <div className="text-3xl sm:text-4xl font-bold text-[var(--text-primary)]">
                        {currentCard.meaning_vi}
                      </div>
                      {!pureHanziMode && (
                        <div className="text-sm font-medium text-[var(--text-secondary)]">
                          Âm Hán Việt: <span className="text-cyan-400">{currentCard.han_viet}</span>
                        </div>
                      )}
                    </>
                  )}

                  {direction === 'audio_to_hanzi' && (
                    <>
                      <div className="text-[11px] font-semibold uppercase tracking-widest text-sky-400">
                        Nghe âm thanh & hình dung mặt chữ Hán
                      </div>
                      <div className="w-20 h-20 rounded-2xl bg-sky-500/12 border border-sky-400/25 flex items-center justify-center text-sky-400">
                        <Volume2 className="w-9 h-9" />
                      </div>
                    </>
                  )}

                  <div
                    className="flex items-center gap-2 pt-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      onClick={() => speakChinese({ hanzi: currentCard.hanzi, speed: audioSpeed })}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl ui-elevated hover:border-sky-400/40 text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4 text-sky-400" />
                      Nghe chuẩn
                    </button>
                    <button
                      onClick={() => speakChinese({ hanzi: currentCard.hanzi, speed: 0.6 })}
                      className="px-3 py-2 rounded-xl ui-subtle text-xs font-mono-num text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      0.6×
                    </button>
                  </div>

                  <p className="text-xs text-[var(--text-muted)]">
                    Nhấn vào thẻ hoặc phím Space để mở phân tích nét viết, bộ thủ & ví dụ
                  </p>
                </div>
              ) : (
                /* BACK OF CARD — ALL 6 ELEMENTS IN MINIMALIST ARCHITECTURAL GRID */
                <div className="p-6 lg:p-8 space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left Column: Stroke Studio + Calligraphy Preview */}
                    <div className="lg:col-span-5 ui-subtle rounded-2xl p-5 flex flex-col items-center space-y-3.5">
                      <div className="w-full flex items-center justify-between text-xs">
                        <span className="font-semibold text-[var(--text-primary)]">
                          1. Hoạt ảnh nét viết & Thư pháp
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">Ô Mễ tự cách</span>
                      </div>

                      <HanziStrokePlayer
                        text={currentCard.hanzi}
                        size={195}
                        autoAnimate
                        onStrokeMistake={(ch) => {
                          api.logError({
                            vocabId: currentCard.id,
                            character: ch,
                            hskLevel: level,
                            lessonNumber: currentCard.primary_lesson,
                            exerciseType: 'flashcard_stroke_quiz',
                            errorCategory: 'stroke_order',
                            promptText: currentCard.hanzi,
                            userAnswer: 'Sai thứ tự nét',
                            expectedAnswer: ch,
                          });
                          onProgressUpdated();
                        }}
                      />

                      <div className="w-full pt-3 border-t border-[var(--border-subtle)] flex items-center justify-around text-center">
                        <div>
                          <div className="text-[10px] text-[var(--text-muted)] mb-0.5">Khải thư</div>
                          <div className="font-kaiti text-3xl text-[var(--text-primary)]">
                            {currentCard.hanzi}
                          </div>
                        </div>
                        <div className="w-px h-8 bg-[var(--border-subtle)]" />
                        <div>
                          <div className="text-[10px] text-[var(--text-muted)] mb-0.5">Bút lông</div>
                          <div className="font-brush text-3xl text-sky-400">
                            {currentCard.hanzi}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Hán Việt, Nghĩa, Bộ thủ, Câu chuyện, Ví dụ */}
                    <div className="lg:col-span-7 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="space-y-2">
                          <div className="flex items-baseline gap-3 flex-wrap">
                            <span
                              className={`${fontClass} text-4xl font-bold text-[var(--text-primary)]`}
                            >
                              {currentCard.hanzi}
                            </span>
                            <span className="text-2xl font-semibold flex gap-1.5">
                              {toneTokens.map((tok, i) => (
                                <span key={i} style={{ color: getToneColor(tok.tone) }}>
                                  {tok.text}
                                </span>
                              ))}
                            </span>
                            <button
                              onClick={() =>
                                speakChinese({ hanzi: currentCard.hanzi, speed: audioSpeed })
                              }
                              className="p-2 rounded-xl ui-elevated hover:border-sky-400/40 text-sky-400 cursor-pointer"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-3 py-1 rounded-xl bg-sky-500/12 border border-sky-400/25 text-sky-400 text-xs font-semibold">
                              2. Hán Việt: {currentCard.han_viet}
                            </span>
                            <span className="px-3 py-1 rounded-xl ui-elevated text-[var(--text-primary)] text-sm font-semibold">
                              5. Nghĩa: {currentCard.meaning_vi}
                            </span>
                          </div>
                        </div>
                      </div>

                      {sandhiHints.length > 0 && (
                        <div className="p-3 rounded-xl ui-subtle text-xs text-cyan-400/90 space-y-0.5">
                          {sandhiHints.map((h, i) => (
                            <div key={i}>• {h}</div>
                          ))}
                        </div>
                      )}

                      {/* 3. Radicals */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
                            <BookMarked className="w-3.5 h-3.5 text-sky-400" />
                            3. Bộ thủ cấu thành
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            Bấm ký tự để tra họ từ
                          </span>
                        </div>

                        <div className="space-y-2">
                          {currentCard.radicals.length > 0 ? (
                            currentCard.radicals.map((brk, bIdx) => (
                              <div
                                key={bIdx}
                                className="p-3 rounded-xl ui-subtle flex flex-wrap items-center gap-2.5"
                              >
                                <button
                                  onClick={() =>
                                    setModalChar(
                                      brk.char || extractCjkChars(currentCard.hanzi)[bIdx]
                                    )
                                  }
                                  className="w-9 h-9 rounded-xl ui-surface hover:border-sky-400 font-kaiti text-xl font-bold text-sky-400 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                                  title="Xem chi tiết chiết tự"
                                >
                                  {brk.char}
                                </button>
                                <div className="flex flex-wrap gap-1.5 flex-1">
                                  {brk.parts.map((part, pIdx) => (
                                    <span
                                      key={pIdx}
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border ${
                                        part.role === 'radical'
                                          ? 'bg-sky-500/12 border-sky-400/30 text-sky-300'
                                          : part.role === 'phonetic'
                                            ? 'bg-indigo-500/12 border-indigo-400/30 text-indigo-300'
                                            : 'ui-surface text-[var(--text-secondary)]'
                                      }`}
                                    >
                                      {part.symbol && (
                                        <span className="font-kaiti font-bold text-sm text-[var(--text-primary)]">
                                          {part.symbol}
                                        </span>
                                      )}
                                      <span className="font-semibold">{part.name}:</span>
                                      <span>{part.meaning}</span>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            ))
                          ) : (
                            <p className="text-xs text-[var(--text-secondary)]">
                              {currentCard.radicals_raw}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* 4. Mnemonic Story */}
                      <div className="cool-callout rounded-2xl p-4 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-400 uppercase tracking-wider">
                          <Sparkles className="w-3.5 h-3.5" />
                          4. Câu chuyện liên kết bộ thủ
                        </div>
                        <div className="space-y-1.5">
                          {currentCard.mnemonics.length > 0 ? (
                            currentCard.mnemonics.map((m, idx) => (
                              <div
                                key={idx}
                                className="text-sm text-[var(--text-primary)] leading-relaxed"
                              >
                                {m.char && (
                                  <span className="font-kaiti font-bold text-base text-sky-400 mr-1.5">
                                    {m.char} —
                                  </span>
                                )}
                                <span>{m.story}</span>
                              </div>
                            ))
                          ) : (
                            <p className="text-sm text-[var(--text-primary)]">
                              {currentCard.mnemonic_raw}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* 6. Examples */}
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                          6. Ví dụ ngữ cảnh ({currentCard.examples.length} câu)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {currentCard.examples.slice(0, 2).map((ex, eIdx) => (
                            <div
                              key={eIdx}
                              className="p-3.5 rounded-xl ui-subtle flex flex-col justify-between gap-2"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400">
                                    {ex.source === 'textbook'
                                      ? ex.meta || 'Giáo trình'
                                      : 'Ví dụ ứng dụng'}
                                  </span>
                                  <button
                                    onClick={() =>
                                      speakChinese({ hanzi: ex.hanzi, speed: audioSpeed })
                                    }
                                    className="p-1.5 rounded-lg ui-surface hover:border-sky-400/40 text-sky-400 cursor-pointer"
                                  >
                                    <Volume2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div
                                  className={`${fontClass} text-lg font-semibold text-[var(--text-primary)]`}
                                >
                                  {ex.hanzi}
                                </div>
                                {ex.pinyin && (
                                  <div className="text-xs text-[var(--text-secondary)]">
                                    {ex.pinyin}
                                  </div>
                                )}
                                {ex.vi && (
                                  <div className="text-xs text-[var(--text-muted)]">{ex.vi}</div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Restrained Minimalist SM-2 Grading Bar */}
              <div className="px-6 py-4 ui-subtle border-t border-[var(--border-subtle)] space-y-2">
                {ratingInfo && (
                  <div className="text-xs font-medium text-center text-sky-400">{ratingInfo}</div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    onClick={() => handleRate(1)}
                    className="px-3 py-2.5 rounded-xl ui-elevated hover:bg-indigo-500/15 hover:border-indigo-400/45 text-[var(--text-secondary)] hover:text-indigo-300 text-xs font-medium transition-colors cursor-pointer"
                  >
                    <span className="font-mono-num text-indigo-400 mr-1">1</span> Quên · Lưu lỗi
                  </button>
                  <button
                    onClick={() => handleRate(2)}
                    className="px-3 py-2.5 rounded-xl ui-elevated hover:border-slate-400/40 text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-medium transition-colors cursor-pointer"
                  >
                    <span className="font-mono-num text-slate-400 mr-1">2</span> Khó · Ôn sớm
                  </button>
                  <button
                    onClick={() => handleRate(3)}
                    className="px-3 py-2.5 rounded-xl ui-elevated hover:bg-cyan-500/15 hover:border-cyan-400/45 text-[var(--text-secondary)] hover:text-cyan-300 text-xs font-medium transition-colors cursor-pointer"
                  >
                    <span className="font-mono-num text-cyan-400 mr-1">3</span> Tốt · Đúng nhịp
                  </button>
                  <button
                    onClick={() => handleRate(4)}
                    className="px-3 py-2.5 rounded-xl bg-sky-500/14 hover:bg-sky-500 text-sky-400 hover:text-slate-950 border border-sky-400/35 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <span className="font-mono-num mr-1">4</span> Dễ · Giãn dài
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      )}

      <CharacterExplorerModal
        char={modalChar}
        audioSpeed={audioSpeed}
        onClose={() => setModalChar(null)}
      />
    </div>
  );
}
