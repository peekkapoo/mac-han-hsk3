import { useEffect, useState } from 'react';
import {
  AudioLines,
  BookOpen,
  Clock,
  FolderPlus,
  Layers,
  PenTool,
  Plus,
  Search,
  Sparkles,
  StickyNote,
  Target,
  Trash2,
  Volume2,
} from 'lucide-react';
import { api } from '../../api/client';
import { FINALS, INITIALS } from '../../data/pinyinChartData';
import type {
  CalligraphyFont,
  LessonDetail,
  VideoLecture,
  VideoNote,
  VocabItem,
} from '../../types';
import { speakChinese } from '../../utils/audio';
import {
  extractCjkChars,
  getCalligraphyFontClass,
  getToneColor,
  splitPinyinTokens,
} from '../../utils/pinyin';
import { formatTimestamp } from '../../utils/youtubeApi';
import { HanziStrokePlayer } from '../flashcards/HanziStrokePlayer';

export type CompanionTab = 'vocab' | 'stroke' | 'textbook' | 'phonetics' | 'notes';

interface LectureCompanionPaneProps {
  lecture: VideoLecture;
  notes: VideoNote[];
  activeTab: CompanionTab;
  onChangeTab: (tab: CompanionTab) => void;
  calligraphyFont: CalligraphyFont;
  audioSpeed: number;
  getCurrentVideoSec: () => number;
  onSeekToSec: (sec: number) => void;
  onAddNote: (timestampSec: number, tag: string, content: string) => Promise<void>;
  onDeleteNote: (noteId: number) => Promise<void>;
  onOpenFlashcards: (lesson?: number) => void;
  onStartPractice: (lesson?: number) => void;
  onOpenFullPhonetics: () => void;
  onOpenResources: () => void;
  onErrorLogged: () => void;
  noteFocusSignal?: number;
}

export function LectureCompanionPane({
  lecture,
  notes,
  activeTab,
  onChangeTab,
  calligraphyFont,
  audioSpeed,
  getCurrentVideoSec,
  onSeekToSec,
  onAddNote,
  onDeleteNote,
  onOpenFlashcards,
  onStartPractice,
  onOpenFullPhonetics,
  onOpenResources,
  onErrorLogged,
  noteFocusSignal,
}: LectureCompanionPaneProps) {
  const [lessonVocab, setLessonVocab] = useState<VocabItem[]>([]);
  const [searchResults, setSearchResults] = useState<VocabItem[] | null>(null);
  const [vocabSearch, setVocabSearch] = useState('');
  const [expandedWordId, setExpandedWordId] = useState<number | null>(null);
  const [savedNoticeId, setSavedNoticeId] = useState<number | null>(null);

  const [strokeText, setStrokeText] = useState('你好');
  const [lessonDetail, setLessonDetail] = useState<LessonDetail | null>(null);
  const [hideTextbookPinyin, setHideTextbookPinyin] = useState(false);

  const [selectedInitial, setSelectedInitial] = useState('zh');
  const [selectedFinal, setSelectedFinal] = useState('i');

  const [noteSec, setNoteSec] = useState<number>(0);
  const [noteTag, setNoteTag] = useState<string>('Từ vựng');
  const [noteContent, setNoteContent] = useState('');

  const fontClass = getCalligraphyFontClass(calligraphyFont);

  useEffect(() => {
    setSearchResults(null);
    setVocabSearch('');
    setExpandedWordId(null);

    if (lecture.lesson_number) {
      api
        .getVocab({ level: lecture.hsk_level, lesson: lecture.lesson_number })
        .then((res) => {
          setLessonVocab(res.items);
          if (res.items[0]) setStrokeText(res.items[0].hanzi);
        })
        .catch(() => setLessonVocab([]));

      api
        .getLessonDetail(lecture.hsk_level, lecture.lesson_number)
        .then((res) => setLessonDetail(res.lesson))
        .catch(() => setLessonDetail(null));
    } else {
      setLessonVocab([]);
      setLessonDetail(null);
      if (lecture.section_type === 'phonetics') {
        setStrokeText('拼音声调');
      }
    }
  }, [lecture.video_id, lecture.hsk_level, lecture.lesson_number, lecture.section_type]);

  useEffect(() => {
    if (noteFocusSignal) {
      setNoteSec(getCurrentVideoSec());
    }
  }, [noteFocusSignal]);

  useEffect(() => {
    const q = vocabSearch.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    const timer = window.setTimeout(() => {
      api.getVocab({ level: 1, search: q }).then((res) => setSearchResults(res.items));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [vocabSearch]);

  const displayedVocab = searchResults !== null ? searchResults : lessonVocab;

  const handleSaveWordToErrors = async (w: VocabItem) => {
    await api.logError({
      vocabId: w.id,
      character: extractCjkChars(w.hanzi)[0] || w.hanzi,
      hskLevel: w.hsk_level,
      lessonNumber: w.primary_lesson,
      exerciseType: 'lecture_bookmark',
      errorCategory: 'meaning_confusion',
      promptText: `Bài giảng #${lecture.position}: ${w.hanzi}`,
      userAnswer: 'Đánh dấu cần ôn thêm',
      expectedAnswer: w.meaning_vi,
    });
    setSavedNoticeId(w.id);
    onErrorLogged();
    window.setTimeout(() => setSavedNoticeId(null), 1800);
  };

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    await onAddNote(noteSec, noteTag, noteContent);
    setNoteContent('');
  };

  const activeInit = INITIALS.find((i) => i.id === selectedInitial) || INITIALS[1];
  const activeFinal = FINALS.find((f) => f.id === selectedFinal) || FINALS[0];

  return (
    <div className="ui-surface rounded-2xl flex flex-col h-full max-h-[760px] overflow-hidden">
      {/* Companion Sub-Tabs */}
      <div className="p-2 ui-subtle border-b border-[var(--border-subtle)] flex flex-wrap gap-1">
        {(
          [
            { id: 'vocab', label: 'Từ vựng', icon: Layers, count: lessonVocab.length },
            { id: 'stroke', label: 'Nét viết', icon: PenTool },
            { id: 'textbook', label: 'Giáo trình', icon: BookOpen },
            { id: 'phonetics', label: 'Ngữ âm', icon: AudioLines },
            { id: 'notes', label: 'Ghi chú', icon: StickyNote, count: notes.length },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onChangeTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                active
                  ? 'bg-sky-500/18 text-sky-400 border border-sky-400/35 font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {'count' in tab && typeof tab.count === 'number' && tab.count > 0 && (
                <span
                  className={`font-mono-num px-1.5 py-0.2 rounded text-[10px] ${
                    active ? 'bg-sky-400/20 text-sky-300' : 'ui-surface text-[var(--text-muted)]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {/* 1. VOCABULARY TAB */}
        {activeTab === 'vocab' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={vocabSearch}
                onChange={(e) => setVocabSearch(e.target.value)}
                placeholder="Tra nhanh Hán tự, Pinyin, nghĩa Việt..."
                className="w-full pl-8 pr-3 py-2 rounded-xl ui-subtle text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-sky-400"
              />
            </div>

            {displayedVocab.length === 0 ? (
              <div className="p-6 rounded-xl ui-subtle border-dashed text-center space-y-2.5">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  {lecture.hsk_level > 1
                    ? `HSK ${lecture.hsk_level} chưa có bảng từ vựng được nạp.`
                    : 'Không tìm thấy từ vựng phù hợp.'}
                </p>
                {lecture.hsk_level > 1 ? (
                  <button
                    onClick={onOpenResources}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    Nạp bảng từ vựng HSK {lecture.hsk_level}
                  </button>
                ) : (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Gõ từ khóa vào ô tìm kiếm phía trên hoặc chuyển sang tab Nét viết / Ngữ âm.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {displayedVocab.map((w) => {
                  const isOpen = expandedWordId === w.id;
                  return (
                    <div key={w.id} className="rounded-xl ui-subtle p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div
                          onClick={() => setExpandedWordId(isOpen ? null : w.id)}
                          className="cursor-pointer flex-1 min-w-0"
                        >
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span
                              className={`${fontClass} text-xl font-semibold text-[var(--text-primary)]`}
                            >
                              {w.hanzi}
                            </span>
                            <span className="text-xs font-medium flex gap-1">
                              {splitPinyinTokens(w.pinyin).map((t, idx) => (
                                <span key={idx} style={{ color: getToneColor(t.tone) }}>
                                  {t.text}
                                </span>
                              ))}
                            </span>
                            {w.han_viet && (
                              <span className="text-[11px] text-[var(--text-muted)]">
                                [{w.han_viet}]
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                            {w.meaning_vi}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => speakChinese({ hanzi: w.hanzi, speed: audioSpeed })}
                            className="p-1.5 rounded-lg ui-surface hover:border-sky-400/40 text-sky-400 cursor-pointer"
                            title="Nghe phát âm"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setStrokeText(w.hanzi);
                              onChangeTab('stroke');
                            }}
                            className="p-1.5 rounded-lg ui-surface hover:border-cyan-400/40 text-cyan-400 cursor-pointer"
                            title="Tập viết chữ này"
                          >
                            <PenTool className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleSaveWordToErrors(w)}
                            className="px-2 py-1 rounded-lg ui-surface hover:border-indigo-400/40 text-[10px] font-medium text-indigo-300 cursor-pointer"
                            title="Đưa vào Sổ Lỗi Sai để ôn nhắc"
                          >
                            {savedNoticeId === w.id ? 'Đã lưu' : '+ Nhắc ôn'}
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2 text-xs">
                          {w.radicals_raw && (
                            <div className="text-[var(--text-secondary)]">
                              <strong className="text-cyan-400">Bộ thủ:</strong> {w.radicals_raw}
                            </div>
                          )}
                          {w.mnemonics[0] && (
                            <div className="cool-callout rounded-lg p-2.5 text-[var(--text-secondary)]">
                              <strong className="text-sky-400">Ghi nhớ:</strong>{' '}
                              {w.mnemonics[0].story}
                            </div>
                          )}
                          {w.examples[0] && (
                            <div className="ui-surface rounded-lg p-2.5 flex items-center justify-between gap-2">
                              <div>
                                <div
                                  className={`${fontClass} font-semibold text-sm text-[var(--text-primary)]`}
                                >
                                  {w.examples[0].hanzi}
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)]">
                                  {w.examples[0].pinyin} — {w.examples[0].vi}
                                </div>
                              </div>
                              <button
                                onClick={() =>
                                  speakChinese({ hanzi: w.examples[0].hanzi, speed: audioSpeed })
                                }
                                className="p-1.5 rounded-lg ui-subtle text-sky-400 cursor-pointer"
                              >
                                <Volume2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 2. STROKE WRITING TAB */}
        {activeTab === 'stroke' && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)] block">
                Nhập chữ Hán bất kỳ từ bài giảng để xem thứ tự nét & tập viết:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={strokeText}
                  onChange={(e) => setStrokeText(e.target.value)}
                  placeholder="Ví dụ: 你好, 烤鸭, 谢谢..."
                  className="flex-1 px-3 py-2 rounded-xl ui-subtle text-sm font-sans-sc font-semibold text-[var(--text-primary)] focus:outline-none focus:border-sky-400"
                />
                <button
                  onClick={() => speakChinese({ hanzi: strokeText, speed: audioSpeed })}
                  className="px-3 py-2 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-400 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Đọc
                </button>
              </div>
            </div>

            {lessonVocab.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {lessonVocab.slice(0, 12).map((w) => (
                  <button
                    key={w.id}
                    onClick={() => setStrokeText(w.hanzi)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-sans-sc font-medium border cursor-pointer transition-colors ${
                      strokeText === w.hanzi
                        ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                        : 'ui-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {w.hanzi}
                  </button>
                ))}
              </div>
            )}

            <div className="flex justify-center pt-1">
              <HanziStrokePlayer text={strokeText || '好'} size={185} autoAnimate />
            </div>
          </div>
        )}

        {/* 3. TEXTBOOK TAB */}
        {activeTab === 'textbook' && (
          <div className="space-y-3">
            {!lessonDetail ? (
              <div className="p-6 rounded-xl ui-subtle border-dashed text-center space-y-2.5">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  {lecture.lesson_number
                    ? `Chưa có giáo trình văn bản cho HSK ${lecture.hsk_level} Bài ${lecture.lesson_number}.`
                    : 'Video này thuộc phần Phát âm / Luyện nghe bổ trợ.'}
                </p>
                {lecture.hsk_level > 1 && (
                  <button
                    onClick={onOpenResources}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    Nạp giáo trình HSK {lecture.hsk_level} (.md)
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className={`${fontClass} font-semibold text-lg text-[var(--text-primary)]`}>
                      {lessonDetail.title_zh}
                    </div>
                    <div className="text-xs text-sky-400 font-medium">{lessonDetail.title_vi}</div>
                  </div>
                  <button
                    onClick={() => setHideTextbookPinyin((v) => !v)}
                    className="px-2.5 py-1 rounded-lg ui-subtle text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {hideTextbookPinyin ? 'Hiện Pinyin' : 'Ẩn Pinyin'}
                  </button>
                </div>

                {lessonDetail.dialogues.map((dlg) => (
                  <div key={dlg.index} className="p-3 rounded-xl ui-subtle space-y-2">
                    <div className="text-xs font-semibold text-sky-400">{dlg.title}</div>
                    <div className="space-y-1.5">
                      {dlg.lines.map((ln, idx) => (
                        <div
                          key={idx}
                          onClick={() => speakChinese({ hanzi: ln.hanzi, speed: audioSpeed })}
                          className="p-2.5 rounded-lg ui-surface hover:border-sky-400/40 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-sky-400">{ln.speaker}</span>
                            <Volume2 className="w-3 h-3 text-[var(--text-muted)]" />
                          </div>
                          {!hideTextbookPinyin && ln.pinyin && (
                            <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                              {ln.pinyin}
                            </div>
                          )}
                          <div
                            className={`${fontClass} text-sm font-semibold text-[var(--text-primary)] mt-0.5`}
                          >
                            {ln.hanzi}
                          </div>
                          {ln.en && (
                            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                              {ln.en}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {lessonDetail.grammar.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                      Ngữ pháp (小语讲堂)
                    </div>
                    {lessonDetail.grammar.map((g) => (
                      <div key={g.index} className="p-3 rounded-xl ui-subtle text-xs space-y-1">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {g.index}. {g.title}
                        </div>
                        <p className="text-[var(--text-secondary)] leading-relaxed">
                          {g.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 4. MINI PHONETICS LAB TAB */}
        {activeTab === 'phonetics' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Tra cứu Khẩu hình & IPA nhanh
              </span>
              <button
                onClick={onOpenFullPhonetics}
                className="text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                Mở Phòng Ngữ âm đầy đủ →
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">22 Thanh mẫu:</div>
              <div className="flex flex-wrap gap-1">
                {INITIALS.map((init) => (
                  <button
                    key={init.id}
                    onClick={() => {
                      setSelectedInitial(init.id);
                      speakChinese({ hanzi: init.sampleChar, speed: audioSpeed });
                    }}
                    className={`px-2 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      selectedInitial === init.id
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'ui-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {init.id === '0' ? '∅' : init.label}
                  </button>
                ))}
              </div>
              <div className="p-3 rounded-xl ui-subtle text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {activeInit.label}{' '}
                    <span className="font-ipa text-sky-400">[{activeInit.ipa}]</span> —{' '}
                    {activeInit.group}
                  </span>
                  <button
                    onClick={() => speakChinese({ hanzi: activeInit.sampleChar, speed: audioSpeed })}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md ui-surface text-sky-400 cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" /> {activeInit.sampleChar}
                  </button>
                </div>
                <p className="text-[var(--text-secondary)]">{activeInit.mouthShape}</p>
                <p className="text-cyan-400/90">Mẹo: {activeInit.vietnameseTip}</p>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">35 Vận mẫu:</div>
              <div className="flex flex-wrap gap-1">
                {FINALS.map((fin) => (
                  <button
                    key={fin.id}
                    onClick={() => {
                      setSelectedFinal(fin.id);
                      speakChinese({ hanzi: fin.sampleChar, speed: audioSpeed });
                    }}
                    className={`px-2 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      selectedFinal === fin.id
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'ui-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {fin.label}
                  </button>
                ))}
              </div>
              <div className="p-3 rounded-xl ui-subtle text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">
                    -{activeFinal.label}{' '}
                    <span className="font-ipa text-cyan-400">[{activeFinal.ipa}]</span> —{' '}
                    {activeFinal.group}
                  </span>
                  <button
                    onClick={() => speakChinese({ hanzi: activeFinal.sampleChar, speed: audioSpeed })}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md ui-surface text-cyan-400 cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" /> {activeFinal.sampleChar}
                  </button>
                </div>
                <p className="text-[var(--text-secondary)]">{activeFinal.mouthShape}</p>
                <p className="text-sky-400/90">Mẹo: {activeFinal.vietnameseTip}</p>
              </div>
            </div>
          </div>
        )}

        {/* 5. TIMESTAMPED NOTES TAB */}
        {activeTab === 'notes' && (
          <div className="space-y-3">
            <form onSubmit={handleNoteSubmit} className="p-3 rounded-xl ui-subtle space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNoteSec(getCurrentVideoSec())}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-400 text-xs font-mono-num font-semibold cursor-pointer"
                  title="Cập nhật mốc thời gian hiện tại của video"
                >
                  <Clock className="w-3 h-3" />
                  {formatTimestamp(noteSec)} · Lấy mốc
                </button>

                <select
                  value={noteTag}
                  onChange={(e) => setNoteTag(e.target.value)}
                  className="px-2.5 py-1 rounded-lg ui-surface text-xs font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
                >
                  <option value="Từ vựng" className="bg-[#0d121b] text-slate-100">Từ vựng</option>
                  <option value="Ngữ pháp" className="bg-[#0d121b] text-slate-100">Ngữ pháp</option>
                  <option value="Phát âm" className="bg-[#0d121b] text-slate-100">Phát âm</option>
                  <option value="Lưu ý" className="bg-[#0d121b] text-slate-100">Lưu ý</option>
                </select>
              </div>

              <textarea
                rows={2}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Ghi lại cấu trúc giáo viên giảng, cách đọc hoặc ví dụ tại mốc thời gian này..."
                className="w-full p-2.5 rounded-xl ui-surface text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-sky-400"
              />

              <button
                type="submit"
                disabled={!noteContent.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                Lưu ghi chú mốc {formatTimestamp(noteSec)}
              </button>
            </form>

            {notes.length === 0 ? (
              <div className="text-center text-xs text-[var(--text-muted)] py-6">
                Chưa có ghi chú nào cho video này. Bấm "Lấy mốc" để lưu kiến thức đúng giây đang xem.
              </div>
            ) : (
              <div className="space-y-2">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded-xl cool-callout flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onSeekToSec(n.timestamp_sec)}
                          className="px-2 py-0.5 rounded-md bg-sky-500 text-slate-950 font-mono-num font-semibold hover:bg-sky-400 cursor-pointer"
                          title="Nhảy video tới mốc này"
                        >
                          ▶ {formatTimestamp(n.timestamp_sec)}
                        </button>
                        <span className="px-2 py-0.5 rounded-md ui-surface text-[var(--text-secondary)] font-medium">
                          {n.tag}
                        </span>
                      </div>
                      <p className="text-[var(--text-primary)] whitespace-pre-line leading-relaxed">
                        {n.content}
                      </p>
                    </div>
                    <button
                      onClick={() => onDeleteNote(n.id)}
                      className="p-1 text-[var(--text-muted)] hover:text-sky-400 cursor-pointer"
                      title="Xóa ghi chú"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Quick Actions */}
      <div className="p-3 ui-subtle border-t border-[var(--border-subtle)] flex flex-wrap gap-2">
        <button
          onClick={() => onOpenFlashcards(lecture.lesson_number || undefined)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl ui-elevated hover:border-sky-400/40 text-[var(--text-primary)] text-xs font-medium cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-sky-400" />
          Flashcard {lecture.lesson_number ? `Bài ${lecture.lesson_number}` : 'HSK 1'}
        </button>
        <button
          onClick={() => onStartPractice(lecture.lesson_number || undefined)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
        >
          <Target className="w-3.5 h-3.5" />
          Bài tập thực hành
        </button>
      </div>
    </div>
  );
}
