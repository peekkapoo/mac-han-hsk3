import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Eye,
  EyeOff,
  Layers,
  Mic,
  Play,
  PlaySquare,
  Sparkles,
  Square,
  Target,
  Volume2,
} from 'lucide-react';
import { api } from '../../api/client';
import type { CalligraphyFont, LessonDetail, VideoLecture, VocabItem } from '../../types';
import { speakChinese, stopAllAudio } from '../../utils/audio';
import { getCalligraphyFontClass } from '../../utils/pinyin';

interface LessonDetailViewProps {
  level: number;
  lessonNumber: number;
  maxLessons: number;
  calligraphyFont: CalligraphyFont;
  audioSpeed: number;
  onSelectLesson: (lessonNum: number) => void;
  onBackToRoadmap: () => void;
  onOpenFlashcards: (lessonNum: number) => void;
  onStartPractice: (lessonNum: number) => void;
  onOpenLectureVideo: (videoId: string) => void;
}

export function LessonDetailView({
  level,
  lessonNumber,
  maxLessons,
  calligraphyFont,
  audioSpeed,
  onSelectLesson,
  onBackToRoadmap,
  onOpenFlashcards,
  onStartPractice,
  onOpenLectureVideo,
}: LessonDetailViewProps) {
  const [lesson, setLesson] = useState<LessonDetail | null>(null);
  const [vocab, setVocab] = useState<VocabItem[]>([]);
  const [lessonVideos, setLessonVideos] = useState<VideoLecture[]>([]);
  const [loading, setLoading] = useState(true);
  const [hidePinyin, setHidePinyin] = useState(false);
  const [hideTranslation, setHideTranslation] = useState(false);
  const [playingDialogueIdx, setPlayingDialogueIdx] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fontClass = getCalligraphyFontClass(calligraphyFont);

  useEffect(() => {
    let active = true;
    setLoading(true);
    stopAllAudio();
    Promise.all([
      api.getLessonDetail(level, lessonNumber),
      api.getLectures({ level, lesson: lessonNumber }),
    ])
      .then(([res, vidRes]) => {
        if (!active) return;
        setLesson(res.lesson);
        setVocab(res.vocabulary);
        setLessonVideos(vidRes.items);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      stopAllAudio();
    };
  }, [level, lessonNumber]);

  const playFullDialogue = async (dialogueIdx: number) => {
    const dlg = lesson?.dialogues[dialogueIdx];
    if (!dlg) return;
    setPlayingDialogueIdx(dialogueIdx);
    for (const line of dlg.lines) {
      await speakChinese({ hanzi: line.hanzi, speed: audioSpeed });
      await new Promise((r) => setTimeout(r, 320));
    }
    setPlayingDialogueIdx(null);
  };

  const toggleRecording = async () => {
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      recorderRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      alert('Không thể truy cập micro để ghi âm Shadowing.');
    }
  };

  if (loading || !lesson) {
    return (
      <div className="ui-surface rounded-3xl p-12 text-center text-sm text-[var(--text-secondary)]">
        Đang tải nội dung Bài {String(lessonNumber).padStart(2, '0')}...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Navigation */}
      <div className="ui-surface rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <button
              onClick={onBackToRoadmap}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-sky-400 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Lộ trình
            </button>
            <span className="text-[var(--text-muted)]">/</span>
            <select
              value={lessonNumber}
              onChange={(e) => onSelectLesson(Number(e.target.value))}
              className="text-xs font-semibold ui-elevated rounded-lg px-2.5 py-1 text-[var(--text-primary)] focus:outline-none focus:border-sky-400 cursor-pointer"
            >
              {Array.from({ length: maxLessons || 15 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n} className="bg-[#0d121b] text-slate-100">
                  Bài {String(n).padStart(2, '0')}
                </option>
              ))}
            </select>
          </div>

          <h1 className={`${fontClass} text-2xl sm:text-3xl font-bold text-[var(--text-primary)]`}>
            {lesson.title_zh}
          </h1>
          <p className="text-sm font-medium text-sky-400">
            {lesson.title_vi}
            {lesson.title_en ? (
              <span className="text-[var(--text-muted)] font-normal"> · {lesson.title_en}</span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => onOpenFlashcards(lessonNumber)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl ui-elevated hover:border-sky-500/40 text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4 text-sky-400" />
            Flashcard Bài {lessonNumber} ({vocab.length} từ)
          </button>
          <button
            onClick={() => onStartPractice(lessonNumber)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Target className="w-4 h-4" />
            Luyện tập Bài {lessonNumber}
          </button>
        </div>
      </div>

      {/* Teacher Video Lectures Strip */}
      {lessonVideos.length > 0 && (
        <div className="cool-callout rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
            <PlaySquare className="w-4 h-4 shrink-0" />
            <span>Video bài giảng tương ứng Bài {String(lessonNumber).padStart(2, '0')}:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {lessonVideos.map((vid) => (
              <button
                key={vid.video_id}
                onClick={() => onOpenLectureVideo(vid.video_id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl ui-surface hover:border-sky-400/50 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Play className="w-3 h-3 text-sky-400 fill-current" />
                <span>{vid.part_label || `Phần #${vid.position}`}</span>
                {vid.duration && (
                  <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                    {vid.duration}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Objectives */}
      {lesson.objectives.length > 0 && (
        <div className="ui-surface rounded-2xl p-5 space-y-3">
          <h2 className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-sky-400" />
            Mục tiêu bài học (目标)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {lesson.objectives.map((obj, idx) => (
              <div key={idx} className="p-3.5 rounded-xl ui-subtle text-sm space-y-1">
                <div className="font-medium font-sans-sc text-[var(--text-primary)]">{obj.zh}</div>
                {obj.en && <div className="text-xs text-[var(--text-muted)]">{obj.en}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Shadowing Toolbar + Dialogues */}
      <div className="space-y-4">
        <div className="ui-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-[var(--text-primary)] text-sm sm:text-base">
              Hội thoại tình huống & Shadowing
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Ẩn Pinyin để rèn phản xạ nhận diện trực tiếp mặt chữ Hán, bấm từng câu để nghe mẫu.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setHidePinyin((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                hidePinyin
                  ? 'bg-sky-500/18 text-sky-400 border-sky-400/40'
                  : 'ui-elevated text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {hidePinyin ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {hidePinyin ? 'Hiện Pinyin' : 'Ẩn Pinyin'}
            </button>
            <button
              onClick={() => setHideTranslation((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                hideTranslation
                  ? 'bg-sky-500/18 text-sky-400 border-sky-400/40'
                  : 'ui-elevated text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {hideTranslation ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {hideTranslation ? 'Hiện dịch nghĩa' : 'Ẩn dịch nghĩa'}
            </button>
            <button
              onClick={toggleRecording}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                isRecording
                  ? 'bg-sky-500 text-slate-950 border-sky-400 animate-pulse font-semibold'
                  : 'ui-elevated text-sky-400 hover:border-sky-400/40'
              }`}
            >
              {isRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              {isRecording ? 'Dừng thu âm' : 'Thu âm đối chiếu'}
            </button>
            {recordedUrl && <audio controls src={recordedUrl} className="h-8 max-w-[200px]" />}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {lesson.dialogues.map((dlg, dIdx) => (
            <div
              key={dlg.index}
              className="ui-surface rounded-2xl p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-sky-500/12 text-sky-400 text-xs font-semibold">
                    {dlg.title}
                  </span>
                  <button
                    onClick={() => playFullDialogue(dIdx)}
                    disabled={playingDialogueIdx !== null}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg ui-elevated hover:border-sky-400/40 text-xs font-medium text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3 h-3 text-sky-400 fill-current" />
                    {playingDialogueIdx === dIdx ? 'Đang phát...' : 'Nghe cả đoạn'}
                  </button>
                </div>

                {dlg.context && (
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">{dlg.context}</p>
                )}

                <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                  {dlg.lines.map((line, lIdx) => (
                    <div
                      key={lIdx}
                      onClick={() => speakChinese({ hanzi: line.hanzi, speed: audioSpeed })}
                      className="p-3 rounded-xl ui-subtle hover:border-sky-500/35 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-sky-400">
                          {line.speaker}
                        </span>
                        <Volume2 className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-sky-400 transition-colors" />
                      </div>
                      {!hidePinyin && line.pinyin && (
                        <div className="text-xs text-[var(--text-secondary)] mt-1">
                          {line.pinyin}
                        </div>
                      )}
                      <div
                        className={`${fontClass} text-lg text-[var(--text-primary)] font-semibold mt-0.5`}
                      >
                        {line.hanzi}
                      </div>
                      {!hideTranslation && line.en && (
                        <div className="text-xs text-[var(--text-muted)] mt-1">{line.en}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Grammar Points */}
      {lesson.grammar.length > 0 && (
        <div className="ui-surface rounded-2xl p-5 space-y-4">
          <h2 className="font-semibold text-base text-[var(--text-primary)]">
            Ngữ pháp trọng tâm · 小语讲堂
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {lesson.grammar.map((g) => (
              <div key={g.index} className="p-4 rounded-xl ui-subtle space-y-2.5">
                <div className="font-semibold text-[var(--text-primary)] text-sm flex items-baseline gap-2">
                  <span className="font-mono-num text-xs text-sky-400">0{g.index}</span>
                  <span>{g.title}</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">
                  {g.explanation}
                </p>
                {g.examples.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
                    {g.examples.map((ex, i) => (
                      <button
                        key={i}
                        onClick={() => speakChinese({ hanzi: ex.hanzi, speed: audioSpeed })}
                        className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-lg ui-surface hover:border-sky-400/40 text-sm text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        <span className={fontClass}>{ex.hanzi}</span>
                        <Volume2 className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Vocabulary + Tongue Twister + Cultural Bonus */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 ui-surface rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-base text-[var(--text-primary)]">
              Từ vựng Bài {lessonNumber} ({vocab.length} mục từ)
            </h2>
            <button
              onClick={() => onOpenFlashcards(lessonNumber)}
              className="text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              Mở Flashcard bài này →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {vocab.map((w) => (
              <div
                key={w.id}
                onClick={() => speakChinese({ hanzi: w.hanzi, speed: audioSpeed })}
                className="p-3 rounded-xl ui-subtle hover:border-sky-500/35 flex items-center justify-between gap-2 transition-colors cursor-pointer group"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className={`${fontClass} text-lg font-semibold text-[var(--text-primary)]`}>
                      {w.hanzi}
                    </span>
                    <span className="text-xs font-medium text-sky-400">{w.pinyin}</span>
                    {w.han_viet && (
                      <span className="text-[11px] text-[var(--text-muted)]">[{w.han_viet}]</span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                    {w.meaning_vi}
                  </div>
                </div>
                <Volume2 className="w-4 h-4 text-[var(--text-muted)] group-hover:text-sky-400 shrink-0 transition-colors" />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {lesson.tongue_twister && (
            <div className="cool-callout rounded-2xl p-5 space-y-2.5">
              <div className="text-[11px] font-semibold text-sky-400 uppercase tracking-wider">
                Rào khẩu lệnh · Luyện phát âm
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                {lesson.tongue_twister.pinyin}
              </div>
              <div className={`${fontClass} text-xl font-semibold text-[var(--text-primary)]`}>
                {lesson.tongue_twister.hanzi}
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {lesson.tongue_twister.translation}
              </p>
              <button
                onClick={() =>
                  speakChinese({ hanzi: lesson.tongue_twister!.hanzi, speed: audioSpeed })
                }
                className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Đọc mẫu ({audioSpeed}×)
              </button>
            </div>
          )}

          {lesson.cultural_bonus && (
            <div className="ui-surface rounded-2xl p-5 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-400 uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                Góc văn hóa · 小语的彩蛋
              </div>
              <h3 className="font-semibold text-sm text-[var(--text-primary)]">
                {lesson.cultural_bonus.title}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">
                {lesson.cultural_bonus.content}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
