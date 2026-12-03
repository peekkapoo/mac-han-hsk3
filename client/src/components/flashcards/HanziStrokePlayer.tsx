import { useEffect, useMemo, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { Eye, EyeOff, PenTool, Play, Repeat, RotateCcw } from 'lucide-react';
import { extractCjkChars } from '../../utils/pinyin';

interface HanziStrokePlayerProps {
  text: string;
  size?: number;
  autoAnimate?: boolean;
  defaultQuizMode?: boolean;
  showProgressiveFrames?: boolean;
  onQuizComplete?: (result: { char: string; totalMistakes: number }) => void;
  onStrokeMistake?: (
    char: string,
    mistakeData: { strokeNum: number; mistakesOnStroke: number }
  ) => void;
}

interface HanziJsonData {
  strokes: string[];
  medians: number[][][];
  radStrokes?: number[];
}

export function HanziStrokePlayer({
  text,
  size = 190,
  autoAnimate = false,
  defaultQuizMode = false,
  showProgressiveFrames = true,
  onQuizComplete,
  onStrokeMistake,
}: HanziStrokePlayerProps) {
  const chars = useMemo(() => extractCjkChars(text), [text]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [speed, setSpeed] = useState<number>(1.3);
  const [showOutline, setShowOutline] = useState(true);
  const [isLooping, setIsLooping] = useState(false);
  const [quizMode, setQuizMode] = useState(defaultQuizMode);
  const [showStepStrip, setShowStepStrip] = useState(showProgressiveFrames);
  const [charData, setCharData] = useState<HanziJsonData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quizStatus, setQuizStatus] = useState<string>('');
  const [isLightTheme, setIsLightTheme] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light'
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const writerRef = useRef<HanziWriter | null>(null);
  const loopTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const obs = new MutationObserver(() => {
      setIsLightTheme(document.documentElement.dataset.theme === 'light');
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    setActiveIdx(0);
    setQuizStatus('');
  }, [text]);

  useEffect(() => {
    setQuizMode(defaultQuizMode);
  }, [defaultQuizMode]);

  const currentChar = chars[activeIdx] || chars[0] || '';

  useEffect(() => {
    if (!currentChar || !containerRef.current) return;
    let cancelled = false;

    if (loopTimerRef.current) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }

    containerRef.current.innerHTML = '';
    setLoadError(null);
    setCharData(null);
    setQuizStatus('');

    const strokeColor = isLightTheme ? '#090D16' : '#F1F5F9';
    const radicalColor = isLightTheme ? '#0284C7' : '#38BDF8';
    const outlineColor = isLightTheme ? '#CBD5E1' : '#1E293B';
    const drawingColor = isLightTheme ? '#0D9488' : '#2DD4BF';

    const writer = HanziWriter.create(containerRef.current, currentChar, {
      width: size,
      height: size,
      padding: 12,
      showOutline,
      showCharacter: !quizMode,
      strokeAnimationSpeed: speed,
      delayBetweenStrokes: 140,
      strokeColor,
      radicalColor,
      outlineColor,
      drawingColor,
      drawingWidth: 16,
      showHintAfterMisses: 2,
      charDataLoader: (char, onComplete) => {
        const isStatic =
          import.meta.env.MODE === 'pages' || import.meta.env.VITE_STATIC_MODE === 'true';
        const url = isStatic
          ? `https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${encodeURIComponent(char)}.json`
          : `/api/hanzi-data/${encodeURIComponent(char)}`;
        fetch(url)
          .then((res) => {
            if (!res.ok) throw new Error(`Chưa có dữ liệu nét cho "${char}"`);
            return res.json();
          })
          .then((data: HanziJsonData) => {
            if (!cancelled) {
              setCharData(data);
              onComplete(data);
            }
          })
          .catch((err) => {
            if (!cancelled) {
              setLoadError(err instanceof Error ? err.message : 'Lỗi tải dữ liệu nét');
            }
          });
      },
    });

    writerRef.current = writer;

    const runLoop = () => {
      if (cancelled) return;
      writer.animateCharacter({
        onComplete: () => {
          if (!cancelled && isLooping) {
            loopTimerRef.current = window.setTimeout(runLoop, 700);
          }
        },
      });
    };

    if (quizMode) {
      writer.quiz({
        onMistake: (strokeData) => {
          setQuizStatus(
            `Nét ${strokeData.strokeNum + 1}: lệch hướng / thứ tự (${strokeData.mistakesOnStroke} lần)`
          );
          onStrokeMistake?.(currentChar, {
            strokeNum: strokeData.strokeNum,
            mistakesOnStroke: strokeData.mistakesOnStroke,
          });
        },
        onCorrectStroke: (strokeData) => {
          setQuizStatus(
            `Đúng nét ${strokeData.strokeNum + 1} · Còn ${strokeData.strokesRemaining} nét`
          );
        },
        onComplete: (summary) => {
          setQuizStatus(
            summary.totalMistakes === 0
              ? `Chuẩn xác! Hoàn thành "${currentChar}" không sai nét nào.`
              : `Hoàn thành "${currentChar}" (${summary.totalMistakes} lỗi thứ tự nét).`
          );
          onQuizComplete?.({ char: currentChar, totalMistakes: summary.totalMistakes });
        },
      });
    } else if (autoAnimate || isLooping) {
      runLoop();
    }

    return () => {
      cancelled = true;
      if (loopTimerRef.current) {
        window.clearTimeout(loopTimerRef.current);
      }
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
      writerRef.current = null;
    };
  }, [currentChar, size, speed, showOutline, quizMode, isLooping, autoAnimate, isLightTheme]);

  const handleAnimate = () => {
    setQuizMode(false);
    setTimeout(() => {
      writerRef.current?.animateCharacter();
    }, 30);
  };

  if (!currentChar) return null;

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* Multi-character selector */}
      {chars.length > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {chars.map((c, idx) => (
            <button
              key={`${c}-${idx}`}
              onClick={() => setActiveIdx(idx)}
              className={`w-9 h-9 rounded-xl font-kaiti text-xl font-semibold border transition-all cursor-pointer ${
                idx === activeIdx
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-bold'
                  : 'ui-elevated text-[var(--text-primary)] hover:border-sky-400/40'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {/* Mi-zi-ge Grid Box */}
      <div className="relative rounded-2xl border border-sky-500/25 mizige-grid overflow-hidden flex items-center justify-center">
        <div ref={containerRef} style={{ width: size, height: size }} />
        {loadError && (
          <div className="absolute inset-0 flex items-center justify-center p-3 text-center bg-[var(--bg-subtle)]/95">
            <span className="font-kaiti text-6xl text-[var(--text-primary)]">{currentChar}</span>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          onClick={handleAnimate}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer transition-colors"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Viết mẫu
        </button>

        <button
          onClick={() => setIsLooping((v) => !v)}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer transition-colors ${
            isLooping
              ? 'bg-sky-500/18 text-sky-400 border-sky-400/40'
              : 'ui-elevated text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
          title="Lặp lại liên tục"
        >
          <Repeat className="w-3.5 h-3.5" />
          Lặp
        </button>

        <button
          onClick={() => setQuizMode((v) => !v)}
          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer transition-colors ${
            quizMode
              ? 'bg-teal-500 text-slate-950 border-teal-400 font-semibold'
              : 'ui-elevated text-teal-400 hover:border-teal-400/40'
          }`}
        >
          <PenTool className="w-3.5 h-3.5" />
          {quizMode ? 'Đang tập viết' : 'Viết thử'}
        </button>

        <button
          onClick={() => setShowOutline((v) => !v)}
          className="p-1.5 rounded-xl ui-elevated text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          title={showOutline ? 'Ẩn nét mờ' : 'Hiện nét mờ'}
        >
          {showOutline ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
        </button>

        <select
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
          className="px-2 py-1.5 rounded-xl ui-elevated text-[11px] font-medium text-[var(--text-secondary)] focus:outline-none cursor-pointer"
        >
          <option value={0.7} className="bg-[#0d121b] text-slate-100">Chậm</option>
          <option value={1.3} className="bg-[#0d121b] text-slate-100">Vừa</option>
          <option value={2.4} className="bg-[#0d121b] text-slate-100">Nhanh</option>
        </select>

        {quizMode && (
          <button
            onClick={() => {
              setQuizMode(false);
              setTimeout(() => setQuizMode(true), 20);
            }}
            className="p-1.5 rounded-xl ui-elevated text-[var(--text-secondary)] hover:text-sky-400 cursor-pointer"
            title="Viết lại từ đầu"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {quizStatus && (
        <div className="text-xs font-medium text-center px-3 py-1.5 rounded-xl cool-callout text-sky-300">
          {quizStatus}
        </div>
      )}

      {/* Progressive Stroke-by-Stroke Copybook Strip */}
      {showProgressiveFrames && charData && charData.strokes.length > 0 && (
        <div className="w-full space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>
              Thứ tự <span className="font-mono-num">{charData.strokes.length}</span> nét (
              <span className="text-sky-400 font-medium">Xanh dương: Bộ thủ</span>)
            </span>
            <button
              onClick={() => setShowStepStrip((v) => !v)}
              className="hover:text-sky-400 transition-colors cursor-pointer"
            >
              {showStepStrip ? 'Thu gọn' : 'Xem từng nét'}
            </button>
          </div>
          {showStepStrip && (
            <div className="flex flex-wrap gap-1 justify-center">
              {charData.strokes.map((_, stepIdx) => (
                <div
                  key={stepIdx}
                  className="w-9 h-9 rounded-lg ui-surface p-0.5 relative"
                  title={`Nét ${stepIdx + 1}`}
                >
                  <svg viewBox="0 0 1024 1024" className="w-full h-full">
                    <g transform="scale(1, -1) translate(0, -900)">
                      {charData.strokes.slice(0, stepIdx + 1).map((d, idx) => {
                        const isLatest = idx === stepIdx;
                        const isRadical = charData.radStrokes?.includes(idx);
                        return (
                          <path
                            key={idx}
                            d={d}
                            fill={
                              isLatest
                                ? '#38BDF8'
                                : isRadical
                                  ? '#0284C7'
                                  : isLightTheme
                                    ? '#94A3B8'
                                    : '#475569'
                            }
                          />
                        );
                      })}
                    </g>
                  </svg>
                  <span className="font-mono-num absolute bottom-0 right-0.5 text-[8px] text-[var(--text-muted)]">
                    {stepIdx + 1}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
