import { useRef, useState } from 'react';
import { CheckCircle2, Mic, RefreshCw, Square, Volume2, XCircle } from 'lucide-react';
import { api } from '../../api/client';
import { MINIMAL_PAIRS } from '../../data/pinyinChartData';
import { speakChinese } from '../../utils/audio';

interface TongueTwisterShadowingProps {
  audioSpeed: number;
  onErrorLogged: () => void;
}

const TONGUE_TWISTERS = [
  {
    lesson: 'Bài 01 · 4 Thanh điệu (mā / má / mǎ / mà)',
    pinyin: 'Mā zhòng má, wǒ fàng mǎ. Mǎ chī má, mā mà mǎ.',
    hanzi: '妈种麻，我放马。马吃麻，妈骂马。',
    vi: 'Mẹ trồng cây gai, tôi chăn ngựa. Ngựa ăn cây gai, mẹ mắng ngựa.',
  },
  {
    lesson: 'Bài 02 · Tương phản âm mũi & bật hơi',
    pinyin: 'Bàba bào mù, māmā mǎi mǐ, dìdi dú shū.',
    hanzi: '爸爸刨木，妈妈买米，弟弟读书。',
    vi: 'Bố bào gỗ, mẹ mua gạo, em trai đọc sách.',
  },
  {
    lesson: 'Bài 03 · Đầu lưỡi z/c/s vs Quặt lưỡi sh',
    pinyin: 'Sì shì sì, shí shì shí, shísì shì shísì, sìshí shì sìshí.',
    hanzi: '四是四，十是十，十四是十四，四十是四十。',
    vi: 'Bốn là bốn, mười là mười, mười bốn là mười bốn, bốn mươi là bốn mươi.',
  },
];

export function TongueTwisterShadowing({
  audioSpeed,
  onErrorLogged,
}: TongueTwisterShadowingProps) {
  const [pairIndex, setPairIndex] = useState(0);
  const [quizTargetSide, setQuizTargetSide] = useState<'a' | 'b'>(() =>
    Math.random() < 0.5 ? 'a' : 'b'
  );
  const [feedback, setFeedback] = useState<{ correct: boolean; message: string } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const pair = MINIMAL_PAIRS[pairIndex];
  const targetItem = pair[quizTargetSide];

  const playTarget = () => {
    speakChinese({ hanzi: targetItem.hanzi, speed: audioSpeed });
  };

  const handleChoose = async (choice: 'a' | 'b') => {
    if (feedback) return;
    const isCorrect = choice === quizTargetSide;
    if (isCorrect) {
      setFeedback({
        correct: true,
        message: `Chính xác! Đó là ${targetItem.hanzi} (${targetItem.pinyin} · ${targetItem.ipa}) — "${targetItem.meaning}".`,
      });
    } else {
      const picked = pair[choice];
      setFeedback({
        correct: false,
        message: `Chưa đúng: Âm phát ra là "${targetItem.hanzi}" (${targetItem.pinyin}), không phải "${picked.hanzi}" (${picked.pinyin}). Đã lưu vào Sổ Lỗi Sai.`,
      });
      await api.logError({
        hskLevel: 1,
        character: targetItem.hanzi,
        exerciseType: 'phonetics_minimal_pair',
        errorCategory: pair.category === 'tone' ? 'tone_error' : 'pinyin_initial_final',
        promptText: `${pair.contrastTitle} (${targetItem.hanzi})`,
        userAnswer: picked.pinyin,
        expectedAnswer: targetItem.pinyin,
      });
      onErrorLogged();
    }
  };

  const nextPair = () => {
    const nextIdx = (pairIndex + 1) % MINIMAL_PAIRS.length;
    setPairIndex(nextIdx);
    const nextSide = Math.random() < 0.5 ? 'a' : 'b';
    setQuizTargetSide(nextSide);
    setFeedback(null);
    const nextItem = MINIMAL_PAIRS[nextIdx][nextSide];
    speakChinese({ hanzi: nextItem.hanzi, speed: audioSpeed });
  };

  const toggleRecording = async () => {
    if (isRecording && recRef.current) {
      recRef.current.stop();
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
      recRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      alert('Không thể truy cập micro.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Minimal Pair Listening Quiz */}
      <div className="ui-surface rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-sky-400 uppercase tracking-wider font-mono-num">
              Cặp âm tối thiểu · {pairIndex + 1}/{MINIMAL_PAIRS.length}
            </span>
            <h2 className="text-lg font-semibold text-[var(--text-primary)] mt-0.5">
              {pair.contrastTitle}
            </h2>
          </div>
          <button
            onClick={nextPair}
            className="p-2 rounded-xl ui-subtle hover:border-sky-400/40 text-[var(--text-secondary)] cursor-pointer"
            title="Đổi cặp âm khác"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--text-secondary)] ui-subtle p-3.5 rounded-xl">
          <strong className="text-cyan-400">Mẹo nhận diện:</strong> {pair.tip}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={playTarget}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            Nghe âm cần đoán
          </button>
          <button
            onClick={() => speakChinese({ hanzi: targetItem.hanzi, speed: 0.6 })}
            className="px-3.5 py-2.5 rounded-xl ui-subtle text-xs font-mono-num text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            0.6×
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {(['a', 'b'] as const).map((side) => {
            const opt = pair[side];
            return (
              <button
                key={side}
                onClick={() => handleChoose(side)}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                  feedback
                    ? side === quizTargetSide
                      ? 'border-teal-400/50 bg-teal-500/12'
                      : 'border-[var(--border-subtle)] opacity-60'
                    : 'ui-subtle hover:border-sky-400/45'
                }`}
              >
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-bold text-[var(--text-primary)]">
                    {opt.pinyin}
                  </span>
                  <span className="font-sans-sc text-2xl font-semibold text-sky-400">
                    {opt.hanzi}
                  </span>
                </div>
                <div className="font-ipa text-xs text-[var(--text-muted)] mt-1">{opt.ipa}</div>
                <div className="text-xs text-[var(--text-secondary)] mt-1">{opt.meaning}</div>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${
              feedback.correct
                ? 'bg-teal-500/12 border-teal-400/35 text-teal-300'
                : 'bg-indigo-500/12 border-indigo-400/35 text-indigo-300'
            }`}
          >
            <div className="flex items-start gap-2">
              {feedback.correct ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              onClick={nextPair}
              className="px-3 py-1 rounded-lg ui-surface font-medium text-[var(--text-primary)] shrink-0 cursor-pointer"
            >
              Tiếp →
            </button>
          </div>
        )}
      </div>

      {/* Tongue Twisters + Shadowing Recorder */}
      <div className="ui-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold text-cyan-400 uppercase tracking-wider">
              Giáo trình HSK 1 (Bài 01–03) · Shadowing
            </span>
            <h2 className="text-lg font-semibold text-[var(--text-primary)] mt-0.5">
              Rào khẩu lệnh luyện cơ miệng
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={toggleRecording}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                isRecording
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold animate-pulse'
                  : 'ui-elevated text-sky-400 hover:border-sky-400/40'
              }`}
            >
              {isRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              {isRecording ? 'Dừng' : 'Thu âm'}
            </button>
            {recordedUrl && <audio controls src={recordedUrl} className="h-8 max-w-[160px]" />}
          </div>
        </div>

        <div className="space-y-3">
          {TONGUE_TWISTERS.map((tt) => (
            <div key={tt.lesson} className="p-4 rounded-2xl ui-subtle space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-sky-400">{tt.lesson}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => speakChinese({ hanzi: tt.hanzi, speed: 0.7 })}
                    className="px-2 py-1 rounded-lg ui-surface text-[11px] font-mono-num text-[var(--text-secondary)] cursor-pointer"
                  >
                    0.7×
                  </button>
                  <button
                    onClick={() => speakChinese({ hanzi: tt.hanzi, speed: audioSpeed })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-400 text-[11px] font-semibold cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" />
                    Mẫu
                  </button>
                </div>
              </div>
              <div className="text-xs text-[var(--text-secondary)]">{tt.pinyin}</div>
              <div className="font-sans-sc text-lg font-semibold text-[var(--text-primary)]">
                {tt.hanzi}
              </div>
              <div className="text-xs text-[var(--text-muted)]">{tt.vi}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
