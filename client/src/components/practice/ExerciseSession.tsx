import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { api } from '../../api/client';
import type {
  CalligraphyFont,
  GeneratedQuestion,
  SubmitExerciseResult,
} from '../../types';
import { speakChinese } from '../../utils/audio';
import { convertNumberedPinyinInput, getCalligraphyFontClass } from '../../utils/pinyin';
import { HanziStrokePlayer } from '../flashcards/HanziStrokePlayer';

interface ExerciseSessionProps {
  questions: GeneratedQuestion[];
  hskLevel: number;
  lessonNumber?: number;
  calligraphyFont: CalligraphyFont;
  audioSpeed: number;
  onExit: () => void;
  onPracticeMistakes: (vocabIds: number[]) => void;
  onProgressUpdated: () => void;
}

export function ExerciseSession({
  questions,
  hskLevel,
  lessonNumber,
  calligraphyFont,
  audioSpeed,
  onExit,
  onPracticeMistakes,
  onProgressUpdated,
}: ExerciseSessionProps) {
  const [index, setIndex] = useState(0);
  const [pinyinInput, setPinyinInput] = useState('');
  const [result, setResult] = useState<SubmitExerciseResult | null>(null);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [finished, setFinished] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongItems, setWrongItems] = useState<
    Array<{
      vocabId: number;
      hanzi: string;
      pinyin: string;
      meaningVi: string;
      categoryLabel: string;
    }>
  >([]);
  const [startTs] = useState(() => Date.now());

  const current = questions[index];
  const fontClass = getCalligraphyFontClass(calligraphyFont);

  useEffect(() => {
    setPinyinInput('');
    setResult(null);
    setSelectedChoice(null);
    if (
      current?.subType === 'audio_to_pinyin_choice' ||
      current?.subType === 'audio_to_pinyin_input'
    ) {
      speakChinese({ hanzi: current.audioText || current.hanzi, speed: audioSpeed });
    }
  }, [index, current?.questionId, audioSpeed]);

  if (!current && !finished) {
    return (
      <div className="ui-surface rounded-3xl p-10 text-center space-y-4">
        <p className="font-semibold text-[var(--text-primary)]">
          Không có câu hỏi phù hợp trong phạm vi này.
        </p>
        <button
          onClick={onExit}
          className="px-4 py-2 rounded-xl bg-sky-500 text-slate-950 text-xs font-semibold cursor-pointer"
        >
          Quay lại cấu hình bài tập
        </button>
      </div>
    );
  }

  const handleSubmit = async (answer: string, strokeMistakes?: number) => {
    if (submitting || result) return;
    setSubmitting(true);
    setSelectedChoice(answer);
    try {
      const res = await api.submitExercise({
        vocabId: current.vocabId,
        mode: current.mode,
        subType: current.subType,
        userAnswer: answer,
        expectedAnswer: current.expectedAnswer,
        expectedErrorCategory: current.expectedErrorCategory,
        promptText: current.promptText,
        strokeMistakes,
      });
      setResult(res);
      if (res.correct) {
        setCorrectCount((c) => c + 1);
      } else {
        setWrongItems((prev) => [
          ...prev,
          {
            vocabId: res.vocab.id,
            hanzi: res.vocab.hanzi,
            pinyin: res.vocab.pinyin,
            meaningVi: res.vocab.meaningVi,
            categoryLabel: res.categoryLabel,
          },
        ]);
      }
      onProgressUpdated();
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = async () => {
    if (index + 1 >= questions.length) {
      const durationSec = Math.round((Date.now() - startTs) / 1000);
      await api.completeSession({
        mode: questions[0]?.mode || 'practice',
        hskLevel,
        lessonNumber: lessonNumber ?? null,
        totalQuestions: questions.length,
        correctCount,
        durationSec,
      });
      onProgressUpdated();
      setFinished(true);
    } else {
      setIndex((i) => i + 1);
    }
  };

  if (finished) {
    const accuracy =
      questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;
    const uniqueWrongIds = Array.from(new Set(wrongItems.map((w) => w.vocabId)));

    return (
      <div className="ui-surface rounded-3xl p-8 max-w-2xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-sky-500/15 border border-sky-400/30 text-sky-400 font-mono-num text-2xl font-bold">
            {accuracy}%
          </div>
          <h2 className="text-2xl font-bold text-[var(--text-primary)]">
            Hoàn thành phiên luyện tập
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Đúng <strong className="text-sky-400 font-mono-num">{correctCount}</strong> /{' '}
            <span className="font-mono-num">{questions.length}</span> câu. Mọi lỗi sai đã được phân
            loại vào Sổ Lỗi Sai.
          </p>
        </div>

        {wrongItems.length > 0 && (
          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
              Mục từ cần củng cố ({wrongItems.length})
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {wrongItems.map((w, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl ui-subtle flex items-center justify-between text-sm"
                >
                  <div>
                    <span className={`${fontClass} text-xl font-semibold text-[var(--text-primary)] mr-2`}>
                      {w.hanzi}
                    </span>
                    <span className="font-medium text-sky-400 mr-2">{w.pinyin}</span>
                    <span className="text-[var(--text-secondary)]">— {w.meaningVi}</span>
                  </div>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 font-medium">
                    {w.categoryLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {uniqueWrongIds.length > 0 && (
            <button
              onClick={() => onPracticeMistakes(uniqueWrongIds)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Ôn lại ngay {uniqueWrongIds.length} từ vừa sai
            </button>
          )}
          <button
            onClick={onExit}
            className="px-5 py-2.5 rounded-xl ui-elevated hover:border-sky-400/40 text-[var(--text-primary)] text-xs sm:text-sm font-medium cursor-pointer"
          >
            Về Trung tâm Luyện tập
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Progress Header */}
      <div className="flex items-center justify-between text-xs">
        <button
          onClick={onExit}
          className="text-[var(--text-secondary)] hover:text-sky-400 font-medium cursor-pointer transition-colors"
        >
          ← Kết thúc phiên
        </button>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-md ui-surface text-[var(--text-muted)] font-medium">
            {current.slaBadge}
          </span>
          <span className="font-mono-num font-semibold text-[var(--text-primary)]">
            {index + 1} / {questions.length}
          </span>
        </div>
      </div>

      <div className="h-1.5 rounded-full bg-slate-500/15 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-sky-500 to-cyan-400 transition-all duration-300"
          style={{ width: `${((index + (result ? 1 : 0)) / questions.length) * 100}%` }}
        />
      </div>

      {/* Question Card */}
      <div className="ui-surface rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="text-[11px] font-semibold text-sky-400 uppercase tracking-wider">
            {current.promptTitle} · Bài {String(current.lesson).padStart(2, '0')}
          </div>

          <div
            className={`${
              current.subType === 'hanzi_to_vi' ||
              current.subType === 'radical_identify' ||
              current.subType === 'contextual_cloze'
                ? `${fontClass} text-4xl sm:text-5xl`
                : 'text-2xl sm:text-3xl'
            } font-bold text-[var(--text-primary)] py-2`}
          >
            {current.promptText}
          </div>

          {current.promptSubtext && (
            <p className="text-sm text-[var(--text-secondary)]">{current.promptSubtext}</p>
          )}

          {current.audioText && (
            <div className="pt-1 flex justify-center gap-2">
              <button
                onClick={() =>
                  speakChinese({ hanzi: current.audioText || current.hanzi, speed: audioSpeed })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl ui-elevated hover:border-sky-400/40 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                Nghe phát âm
              </button>
              <button
                onClick={() =>
                  speakChinese({ hanzi: current.audioText || current.hanzi, speed: 0.6 })
                }
                className="px-2.5 py-1.5 rounded-xl ui-subtle text-xs font-mono-num text-[var(--text-secondary)] cursor-pointer"
              >
                0.6×
              </button>
            </div>
          )}
        </div>

        {/* Interactive Body */}
        {current.subType === 'stroke_write' ? (
          <div className="flex flex-col items-center space-y-3">
            <HanziStrokePlayer
              text={current.hanzi}
              size={220}
              defaultQuizMode
              onQuizComplete={(summary) => {
                handleSubmit(
                  summary.totalMistakes <= 2 ? current.hanzi : `Sai ${summary.totalMistakes} nét`,
                  summary.totalMistakes
                );
              }}
            />
          </div>
        ) : current.subType === 'audio_to_pinyin_input' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (pinyinInput.trim()) handleSubmit(pinyinInput);
            }}
            className="max-w-md mx-auto space-y-3"
          >
            <input
              type="text"
              value={pinyinInput}
              onChange={(e) => setPinyinInput(convertNumberedPinyinInput(e.target.value))}
              disabled={Boolean(result)}
              placeholder="Gõ Pinyin (vd: ni3 hao3 → nǐ hǎo)"
              className="w-full px-4 py-3 rounded-xl ui-subtle border focus:border-sky-400 focus:outline-none text-center text-lg font-semibold text-[var(--text-primary)]"
              autoFocus
            />
            {!result && (
              <button
                type="submit"
                disabled={!pinyinInput.trim() || submitting}
                className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold cursor-pointer disabled:opacity-40"
              >
                Kiểm tra đáp án
              </button>
            )}
          </form>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {current.options?.map((opt, idx) => {
              const isChosen = selectedChoice === opt.value;
              const isRightOpt = result && opt.value === current.expectedAnswer;
              let cardStyle = 'ui-subtle hover:border-sky-400/50';
              if (result) {
                if (isRightOpt) {
                  cardStyle = 'border border-teal-400/50 bg-teal-500/12';
                } else if (isChosen && !result.correct) {
                  cardStyle = 'border border-indigo-400/50 bg-indigo-500/12';
                } else {
                  cardStyle = 'ui-subtle opacity-50';
                }
              }

              const isHanziChoice =
                current.subType === 'vi_to_hanzi' ||
                current.subType === 'lookalike_choice' ||
                current.subType === 'contextual_cloze';

              return (
                <button
                  key={idx}
                  disabled={Boolean(result) || submitting}
                  onClick={() => handleSubmit(opt.value)}
                  className={`p-4 rounded-2xl text-left transition-all cursor-pointer ${cardStyle}`}
                >
                  <div
                    className={
                      isHanziChoice
                        ? `${fontClass} text-3xl font-semibold text-[var(--text-primary)]`
                        : 'text-base font-semibold text-[var(--text-primary)]'
                    }
                  >
                    {opt.label}
                  </div>
                  {opt.sublabel && result && (
                    <div className="text-xs text-[var(--text-secondary)] mt-1">{opt.sublabel}</div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Corrective Feedback Banner */}
        {result && (
          <div
            className={`rounded-2xl border p-5 space-y-3 ${
              result.correct
                ? 'bg-teal-500/10 border-teal-400/35'
                : 'bg-indigo-500/10 border-indigo-400/35'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {result.correct ? (
                  <CheckCircle2 className="w-5 h-5 text-teal-400" />
                ) : (
                  <XCircle className="w-5 h-5 text-indigo-400" />
                )}
                <span className="font-semibold text-sm text-[var(--text-primary)]">
                  {result.correct
                    ? 'Chính xác! Tiếp tục duy trì nhịp độ.'
                    : `Chưa chính xác — ${result.categoryLabel}`}
                </span>
              </div>

              {!result.correct && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[11px] font-medium">
                  <AlertTriangle className="w-3 h-3" />
                  Đã ghi nhận vào Sổ Lỗi Sai
                </span>
              )}
            </div>

            <div className="text-sm text-[var(--text-primary)] flex flex-wrap items-baseline gap-2">
              <span className={`${fontClass} text-2xl font-bold`}>{result.vocab.hanzi}</span>
              <span className="font-semibold text-sky-400">{result.vocab.pinyin}</span>
              <span className="text-xs text-[var(--text-muted)]">[{result.vocab.hanViet}]</span>
              <span className="text-[var(--text-secondary)]">— {result.vocab.meaningVi}</span>
            </div>

            {!result.correct && result.vocab.mnemonics[0] && (
              <div className="cool-callout rounded-xl p-3 text-xs text-[var(--text-primary)] flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-sky-400">Gợi nhớ bộ thủ:</strong>{' '}
                  {result.vocab.mnemonics[0].story}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                {index + 1 >= questions.length ? 'Xem tổng kết phiên' : 'Câu tiếp theo'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
