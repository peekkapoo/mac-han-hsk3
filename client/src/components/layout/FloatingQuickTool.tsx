import { GripHorizontal, PenTool, Search, Volume2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { VocabItem } from '../../types';
import { speakChinese } from '../../utils/audio';
import { extractCjkChars } from '../../utils/pinyin';
import { useDraggableFloating } from '../../utils/useDraggable';
import { HanziStrokePlayer } from '../flashcards/HanziStrokePlayer';

interface FloatingQuickToolProps {
  open: boolean;
  onClose: () => void;
  audioSpeed: number;
  onOpenLesson?: (lesson: number) => void;
}

export function FloatingQuickTool({
  open,
  onClose,
  audioSpeed,
  onOpenLesson,
}: FloatingQuickToolProps) {
  const [tab, setTab] = useState<'lookup' | 'scratchpad'>('lookup');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<VocabItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [scratchInput, setScratchInput] = useState('你好');
  const [activeChar, setActiveChar] = useState('你');

  const { boxRef, isDragging, positionStyle, dragHandlers } = useDraggableFloating(
    'machan-quick-tool-v2',
    {
      snap: 'free',
      initialOffset: { x: 28, y: 84 },
    }
  );

  useEffect(() => {
    if (!open || tab !== 'lookup') return;
    const trimmed = query.trim();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.getVocab({ search: trimmed || undefined });
        setResults(res.items.slice(0, 10));
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [open, tab, query]);

  if (!open) return null;

  const chars = extractCjkChars(scratchInput);

  return (
    <aside
      ref={boxRef}
      style={positionStyle}
      className={`z-50 w-80 sm:w-[340px] floating-dock rounded-2xl overflow-hidden text-slate-200 shadow-2xl ${
        isDragging ? 'ring-1 ring-sky-400/60' : ''
      }`}
    >
      {/* Draggable Header */}
      <div
        data-drag-handle="true"
        {...dragHandlers}
        className="px-3.5 py-2.5 border-b border-white/10 bg-white/[0.03] flex items-center justify-between cursor-grab active:cursor-grabbing touch-none select-none"
      >
        <div className="flex items-center gap-2">
          <GripHorizontal className="w-4 h-4 text-slate-500" />
          <span className="text-xs font-semibold tracking-tight text-slate-200">
            Sổ tay nổi · Tra từ & Nét viết
          </span>
        </div>
        <button
          data-no-drag="true"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          title="Đóng cửa sổ nổi"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="p-2 grid grid-cols-2 gap-1 border-b border-white/8 bg-black/20">
        <button
          onClick={() => setTab('lookup')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
            tab === 'lookup'
              ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Search className="w-3.5 h-3.5" />
          Tra nhanh HSK
        </button>
        <button
          onClick={() => setTab('scratchpad')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
            tab === 'scratchpad'
              ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <PenTool className="w-3.5 h-3.5" />
          Nháp nét chữ
        </button>
      </div>

      {/* Body */}
      {tab === 'lookup' ? (
        <div className="p-3 space-y-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nhập Hán tự, Pinyin, nghĩa Việt..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-white/[0.05] border border-white/10 focus:border-sky-400/50 focus:outline-none text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div className="max-h-72 overflow-y-auto space-y-1.5 pr-0.5">
            {loading ? (
              <div className="py-8 text-center text-xs text-slate-500">Đang tra cứu...</div>
            ) : results.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Không tìm thấy mục từ phù hợp.
              </div>
            ) : (
              results.map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] transition-colors flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-base font-semibold font-sans-sc text-slate-100">
                        {item.hanzi}
                      </span>
                      <span className="text-xs text-sky-400 font-medium">{item.pinyin}</span>
                      {item.han_viet && (
                        <span className="text-[10px] uppercase tracking-wider text-slate-400">
                          [{item.han_viet}]
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5 line-clamp-2">
                      {item.meaning_vi}
                    </div>
                    {onOpenLesson && (
                      <button
                        onClick={() => onOpenLesson(item.primary_lesson)}
                        className="mt-1 text-[10px] text-slate-500 hover:text-sky-400 transition-colors cursor-pointer"
                      >
                        Bài {String(item.primary_lesson).padStart(2, '0')} →
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => speakChinese({ hanzi: item.hanzi, speed: audioSpeed })}
                      title="Nghe phát âm"
                      className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-sky-500/20 text-slate-300 hover:text-sky-300 transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        const cjk = extractCjkChars(item.hanzi);
                        if (cjk.length > 0) {
                          setScratchInput(item.hanzi);
                          setActiveChar(cjk[0]);
                          setTab('scratchpad');
                        }
                      }}
                      title="Luyện viết nét chữ này"
                      className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-sky-500/20 text-slate-300 hover:text-sky-300 transition-colors cursor-pointer"
                    >
                      <PenTool className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="p-3 space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={scratchInput}
              onChange={(e) => {
                setScratchInput(e.target.value);
                const extracted = extractCjkChars(e.target.value);
                if (extracted.length > 0 && !extracted.includes(activeChar)) {
                  setActiveChar(extracted[0]);
                }
              }}
              placeholder="Nhập chữ Hán bất kỳ..."
              className="flex-1 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/10 focus:border-sky-400/50 focus:outline-none text-sm font-sans-sc text-slate-100"
            />
            {chars.length > 1 && (
              <div className="flex items-center gap-1">
                {chars.slice(0, 4).map((ch) => (
                  <button
                    key={ch}
                    onClick={() => setActiveChar(ch)}
                    className={`w-7 h-7 rounded-lg text-sm font-sans-sc cursor-pointer transition-colors ${
                      activeChar === ch
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'bg-white/[0.06] text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeChar ? (
            <div className="flex justify-center">
              <HanziStrokePlayer
                text={activeChar}
                size={168}
                autoAnimate
              />
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-500">
              Nhập ít nhất một chữ Hán để xem và tập viết nét.
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
