import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  GripVertical,
  ListVideo,
  Play,
  PlaySquare,
  RefreshCw,
  Search,
  StickyNote,
} from 'lucide-react';
import { api } from '../../api/client';
import type { CalligraphyFont, VideoLecture, VideoNote, VideoPlaylist } from '../../types';
import { LectureCompanionPane, type CompanionTab } from './LectureCompanionPane';
import { YoutubePlayerPanel, type YoutubePlayerHandle } from './YoutubePlayerPanel';

interface LectureStudioViewProps {
  initialTarget?: {
    videoId?: string;
    level?: number;
    lesson?: number;
    sectionType?: 'phonetics' | 'listening' | 'lesson';
  } | null;
  calligraphyFont: CalligraphyFont;
  audioSpeed: number;
  onOpenFlashcards: (lesson?: number) => void;
  onStartPractice: (lesson?: number) => void;
  onOpenFullPhonetics: () => void;
  onOpenResources: () => void;
  onProgressUpdated: () => void;
}

type CategoryFilter = 'all' | 'phonetics' | 'hsk1' | 'listening' | 'hsk2' | 'hsk3';

export function LectureStudioView({
  initialTarget,
  calligraphyFont,
  audioSpeed,
  onOpenFlashcards,
  onStartPractice,
  onOpenFullPhonetics,
  onOpenResources,
  onProgressUpdated,
}: LectureStudioViewProps) {
  const [playlists, setPlaylists] = useState<VideoPlaylist[]>([]);
  const [lectures, setLectures] = useState<VideoLecture[]>([]);
  const [selectedLecture, setSelectedLecture] = useState<VideoLecture | null>(null);
  const [notes, setNotes] = useState<VideoNote[]>([]);
  const [companionTab, setCompanionTab] = useState<CompanionTab>('vocab');
  const [noteFocusSignal, setNoteFocusSignal] = useState<number>(0);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [syncUrl, setSyncUrl] = useState('');
  const [showSyncForm, setShowSyncForm] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Resizable Split Pane State (persisted)
  const [leftPct, setLeftPct] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = Number(window.localStorage.getItem('machan-lecture-split-pct'));
      if (saved >= 40 && saved <= 74) return saved;
    }
    return 58;
  });
  const [isResizing, setIsResizing] = useState(false);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  const playerHandleRef = useRef<YoutubePlayerHandle | null>(null);

  const loadAll = async (preserveVideoId?: string) => {
    setLoading(true);
    try {
      const [plRes, lecRes] = await Promise.all([api.getPlaylists(), api.getLectures()]);
      setPlaylists(plRes.playlists);
      setLectures(lecRes.items);

      let chosen: VideoLecture | undefined;
      if (preserveVideoId) {
        chosen = lecRes.items.find((l) => l.video_id === preserveVideoId);
      } else if (initialTarget?.videoId) {
        chosen = lecRes.items.find((l) => l.video_id === initialTarget.videoId);
      } else if (initialTarget?.lesson && initialTarget?.level) {
        chosen = lecRes.items.find(
          (l) => l.hsk_level === initialTarget.level && l.lesson_number === initialTarget.lesson
        );
      } else if (initialTarget?.sectionType) {
        chosen = lecRes.items.find((l) => l.section_type === initialTarget.sectionType);
      }

      const fallback = chosen || lecRes.items[0] || null;
      if (fallback) {
        setSelectedLecture(fallback);
        if (fallback.section_type === 'phonetics' || fallback.section_type === 'listening') {
          setCompanionTab('phonetics');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!initialTarget || lectures.length === 0) return;
    let match: VideoLecture | undefined;
    if (initialTarget.videoId) {
      match = lectures.find((l) => l.video_id === initialTarget.videoId);
    } else if (initialTarget.lesson) {
      match = lectures.find(
        (l) =>
          l.hsk_level === (initialTarget.level || 1) &&
          l.lesson_number === initialTarget.lesson
      );
    } else if (initialTarget.sectionType) {
      match = lectures.find((l) => l.section_type === initialTarget.sectionType);
    }

    if (match) {
      setSelectedLecture(match);
      if (match.section_type === 'phonetics' || match.section_type === 'listening') {
        setCompanionTab('phonetics');
      } else {
        setCompanionTab('vocab');
      }
    }
  }, [initialTarget]);

  useEffect(() => {
    if (!selectedLecture) return;
    api
      .getLectureDetail(selectedLecture.video_id)
      .then((res) => setNotes(res.notes))
      .catch(() => setNotes([]));
  }, [selectedLecture?.video_id]);

  const filteredLectures = useMemo(() => {
    return lectures.filter((l) => {
      if (categoryFilter === 'phonetics' && l.section_type !== 'phonetics') return false;
      if (categoryFilter === 'listening' && l.section_type !== 'listening') return false;
      if (categoryFilter === 'hsk1' && !(l.hsk_level === 1 && l.section_type === 'lesson'))
        return false;
      if (categoryFilter === 'hsk2' && l.hsk_level !== 2) return false;
      if (categoryFilter === 'hsk3' && l.hsk_level !== 3) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return l.title.toLowerCase().includes(q) || l.part_label.toLowerCase().includes(q);
      }
      return true;
    });
  }, [lectures, categoryFilter, search]);

  const counts = useMemo(
    () => ({
      all: lectures.length,
      phonetics: lectures.filter((l) => l.section_type === 'phonetics').length,
      hsk1: lectures.filter((l) => l.hsk_level === 1 && l.section_type === 'lesson').length,
      listening: lectures.filter((l) => l.section_type === 'listening').length,
      hsk2: lectures.filter((l) => l.hsk_level === 2).length,
      hsk3: lectures.filter((l) => l.hsk_level === 3).length,
      completed: lectures.filter((l) => l.completed === 1).length,
    }),
    [lectures]
  );

  const handleSaveProgress = async (
    videoId: string,
    payload: { lastPositionSec?: number; completed?: boolean; incrementWatch?: boolean }
  ) => {
    await api.saveLectureProgress(videoId, payload);
    setLectures((prev) =>
      prev.map((l) =>
        l.video_id === videoId
          ? {
              ...l,
              last_position_sec:
                typeof payload.lastPositionSec === 'number'
                  ? payload.lastPositionSec
                  : l.last_position_sec,
              completed:
                typeof payload.completed === 'boolean'
                  ? payload.completed
                    ? 1
                    : 0
                  : l.completed,
            }
          : l
      )
    );
    setSelectedLecture((prev) =>
      prev && prev.video_id === videoId
        ? {
            ...prev,
            last_position_sec:
              typeof payload.lastPositionSec === 'number'
                ? payload.lastPositionSec
                : prev.last_position_sec,
            completed:
              typeof payload.completed === 'boolean'
                ? payload.completed
                  ? 1
                  : 0
                : prev.completed,
          }
        : prev
    );
  };

  const handleAddNote = async (timestampSec: number, tag: string, content: string) => {
    if (!selectedLecture) return;
    const res = await api.addLectureNote(selectedLecture.video_id, {
      timestampSec,
      tag,
      content,
    });
    setNotes((prev) =>
      [...prev, res.note].sort((a, b) => a.timestamp_sec - b.timestamp_sec)
    );
  };

  const handleDeleteNote = async (noteId: number) => {
    await api.deleteLectureNote(noteId);
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
  };

  const handleSyncPlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = syncUrl.trim() || playlists[0]?.url;
    if (!target) return;
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await api.syncPlaylist(target);
      setSyncMsg(`Đã đồng bộ "${res.title}" (${res.videoCount} video).`);
      setSyncUrl('');
      await loadAll(selectedLecture?.video_id);
    } catch (err) {
      setSyncMsg(
        `Lỗi đồng bộ: ${err instanceof Error ? err.message : 'Không thể tải playlist'}`
      );
    } finally {
      setSyncing(false);
    }
  };

  // Drag handlers for vertical split divider
  const onSplitPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsResizing(true);
  };

  const onSplitPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isResizing || !splitContainerRef.current) return;
    const rect = splitContainerRef.current.getBoundingClientRect();
    const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
    const clamped = Math.max(40, Math.min(74, Math.round(rawPct * 10) / 10));
    setLeftPct(clamped);
    try {
      window.localStorage.setItem('machan-lecture-split-pct', String(clamped));
    } catch {
      // ignore
    }
  };

  const onSplitPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isResizing) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setIsResizing(false);
  };

  const mainPlaylist = playlists[0];

  return (
    <div className="space-y-5">
      {/* Studio Header */}
      <div className="ui-surface rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold text-sky-400 uppercase tracking-wider">
              <PlaySquare className="w-3.5 h-3.5" />
              <span>Không gian bài giảng tích hợp · {mainPlaylist?.channel || 'Mini88'}</span>
            </div>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              {mainPlaylist?.title || 'New HSK 1–3 (3.0) · Video Bài giảng'}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Hoàn thành{' '}
              <span className="font-mono-num text-sky-400 font-semibold">{counts.completed}</span> /{' '}
              <span className="font-mono-num">{counts.all}</span> video · Kéo thanh chia ở giữa để
              tùy chỉnh kích thước màn hình video & sổ tay học tập.
            </p>
          </div>

          <button
            onClick={() => setShowSyncForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ui-elevated hover:border-sky-500/40 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer self-start lg:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${syncing ? 'animate-spin' : ''}`} />
            Đồng bộ Playlist YouTube
          </button>
        </div>

        {showSyncForm && (
          <form
            onSubmit={handleSyncPlaylist}
            className="p-3 rounded-2xl ui-subtle flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={syncUrl}
              onChange={(e) => setSyncUrl(e.target.value)}
              placeholder="Dán URL playlist YouTube mới hoặc để trống để quét lại..."
              className="flex-1 px-3 py-2 rounded-xl ui-surface text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={syncing}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {syncing ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}
            </button>
          </form>
        )}

        {syncMsg && (
          <div className="text-xs font-medium text-sky-300 cool-callout px-3.5 py-2 rounded-xl">
            {syncMsg}
          </div>
        )}

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', `Tất cả (${counts.all})`],
                ['phonetics', `Phát âm (${counts.phonetics})`],
                ['hsk1', `HSK 1 (${counts.hsk1})`],
                ['listening', `Luyện nghe (${counts.listening})`],
                ['hsk2', `HSK 2 (${counts.hsk2})`],
                ['hsk3', `HSK 3 (${counts.hsk3})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setCategoryFilter(id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                  categoryFilter === id
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'ui-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Lọc tên bài giảng..."
              className="pl-8 pr-3 py-1.5 rounded-xl ui-subtle text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] w-52 focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>
      </div>

      {loading || !selectedLecture ? (
        <div className="ui-surface rounded-3xl p-12 text-center text-sm text-[var(--text-secondary)]">
          Đang tải danh sách bài giảng...
        </div>
      ) : (
        /* RESIZABLE SPLIT-SCREEN LECTURE STUDIO */
        <div
          ref={splitContainerRef}
          className="flex flex-col lg:flex-row items-start gap-4 lg:gap-0"
        >
          {/* LEFT PANE: Video Player + Playlist Queue */}
          <div
            style={{ width: typeof window !== 'undefined' && window.innerWidth >= 1024 ? `${leftPct}%` : '100%' }}
            className={`w-full lg:shrink-0 space-y-4 ${isResizing ? 'pointer-events-none select-none' : ''}`}
          >
            <YoutubePlayerPanel
              ref={playerHandleRef}
              lecture={selectedLecture}
              onSaveProgress={handleSaveProgress}
              onQuickNoteTrigger={() => {
                setCompanionTab('notes');
                setNoteFocusSignal((n) => n + 1);
              }}
            />

            {/* Video Queue List */}
            <div className="ui-surface rounded-2xl overflow-hidden">
              <div className="px-4 py-3 ui-subtle border-b border-[var(--border-subtle)] flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <ListVideo className="w-4 h-4 text-sky-400" />
                  <span>Danh sách bài giảng ({filteredLectures.length} video)</span>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">Chọn để phát ngay</span>
              </div>

              <div className="max-h-[320px] overflow-y-auto divide-y divide-[var(--border-subtle)]">
                {filteredLectures.map((item) => {
                  const isCurrent = item.video_id === selectedLecture.video_id;
                  return (
                    <button
                      key={item.video_id}
                      onClick={() => {
                        setSelectedLecture(item);
                        if (
                          item.section_type === 'phonetics' ||
                          item.section_type === 'listening'
                        ) {
                          setCompanionTab('phonetics');
                        } else if (companionTab === 'phonetics') {
                          setCompanionTab('vocab');
                        }
                      }}
                      className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-sky-500/12'
                          : 'hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg font-mono-num text-xs font-semibold flex items-center justify-center shrink-0 ${
                            isCurrent
                              ? 'bg-sky-500 text-slate-950'
                              : item.completed === 1
                                ? 'bg-teal-500/15 text-teal-400'
                                : 'ui-subtle text-[var(--text-muted)]'
                          }`}
                        >
                          {isCurrent ? (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          ) : item.completed === 1 ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            item.position
                          )}
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-medium truncate ${
                              isCurrent ? 'text-sky-400 font-semibold' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {item.title}
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-[var(--text-muted)] mt-0.5 font-mono-num">
                            <span>HSK {item.hsk_level}</span>
                            {item.lesson_number && <span>· Bài {item.lesson_number}</span>}
                            {item.duration && <span>· {item.duration}</span>}
                            {(item.notes_count ?? 0) > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-sky-400">
                                · <StickyNote className="w-2.5 h-2.5" /> {item.notes_count}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* DRAGGABLE VERTICAL RESIZER HANDLE (Desktop) */}
          <div
            onPointerDown={onSplitPointerDown}
            onPointerMove={onSplitPointerMove}
            onPointerUp={onSplitPointerUp}
            onPointerCancel={onSplitPointerUp}
            onDoubleClick={() => {
              setLeftPct(58);
              window.localStorage.setItem('machan-lecture-split-pct', '58');
            }}
            title="Kéo sang trái/phải để thay đổi tỷ lệ khung hình (Nhấp đúp để đặt lại)"
            className="hidden lg:flex w-5 self-stretch items-center justify-center cursor-col-resize group select-none touch-none shrink-0"
          >
            <div
              className={`w-1.5 h-20 rounded-full flex items-center justify-center transition-all ${
                isResizing
                  ? 'bg-sky-400 h-28 shadow-[0_0_12px_rgba(56,189,248,0.6)]'
                  : 'bg-slate-500/25 group-hover:bg-sky-400/70 group-hover:h-24'
              }`}
            >
              <GripVertical className="w-3 h-3 text-slate-950 opacity-0 group-hover:opacity-100" />
            </div>
          </div>

          {/* RIGHT PANE: Companion Utilities */}
          <div
            className={`w-full lg:flex-1 min-w-0 lg:sticky lg:top-20 ${
              isResizing ? 'pointer-events-none select-none' : ''
            }`}
          >
            <LectureCompanionPane
              lecture={selectedLecture}
              notes={notes}
              activeTab={companionTab}
              onChangeTab={setCompanionTab}
              calligraphyFont={calligraphyFont}
              audioSpeed={audioSpeed}
              getCurrentVideoSec={() => playerHandleRef.current?.getCurrentTime() ?? 0}
              onSeekToSec={(sec) => playerHandleRef.current?.seekTo(sec)}
              onAddNote={handleAddNote}
              onDeleteNote={handleDeleteNote}
              onOpenFlashcards={onOpenFlashcards}
              onStartPractice={onStartPractice}
              onOpenFullPhonetics={onOpenFullPhonetics}
              onOpenResources={onOpenResources}
              onErrorLogged={onProgressUpdated}
              noteFocusSignal={noteFocusSignal}
            />
          </div>
        </div>
      )}
    </div>
  );
}
