import {
  AlertCircle,
  Clock,
  GripVertical,
  Maximize2,
  Minimize2,
  Moon,
  PenTool,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CalligraphyFont, HskLevelInfo, ThemeMode } from '../../types';
import { triggerResetAllFloatingBars, useDraggableFloating } from '../../utils/useDraggable';

interface FloatingHudBarProps {
  levels: HskLevelInfo[];
  activeLevel: number;
  onSelectLevel: (level: number) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  calligraphyFont: CalligraphyFont;
  onChangeFont: (font: CalligraphyFont) => void;
  audioSpeed: number;
  onChangeSpeed: (speed: number) => void;
  dueCount: number;
  openErrorsCount: number;
  quickToolOpen: boolean;
  onToggleQuickTool: () => void;
  onOpenCommandPalette: () => void;
  onQuickReview: () => void;
  onQuickRemediate: () => void;
}

export function FloatingHudBar({
  levels,
  activeLevel,
  onSelectLevel,
  theme,
  onToggleTheme,
  calligraphyFont,
  onChangeFont,
  audioSpeed,
  onChangeSpeed,
  dueCount,
  openErrorsCount,
  quickToolOpen,
  onToggleQuickTool,
  onOpenCommandPalette,
  onQuickReview,
  onQuickRemediate,
}: FloatingHudBarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const defaultX =
    typeof window !== 'undefined' ? Math.max(16, window.innerWidth - 660) : 520;

  const {
    boxRef,
    state,
    isDragging,
    positionStyle,
    dragHandlers,
    toggleCollapsed,
  } = useDraggableFloating('machan-hud-bar-v3', {
    snap: 'free',
    initialOffset: { x: defaultX, y: 16 },
  });

  useEffect(() => {
    if (!settingsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [settingsOpen]);

  if (state.collapsed) {
    return (
      <div
        ref={boxRef}
        style={positionStyle}
        className={`z-50 floating-dock rounded-full px-2.5 py-1.5 flex items-center gap-1.5 text-slate-200 select-none ${
          isDragging ? 'ring-1 ring-sky-400/60 shadow-2xl' : ''
        }`}
      >
        <div
          data-drag-handle="true"
          {...dragHandlers}
          title="Kéo thanh điều khiển"
          className="p-1 text-slate-400 hover:text-sky-400 cursor-grab active:cursor-grabbing touch-none"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </div>
        <span className="text-xs font-semibold text-sky-400 px-1.5 font-mono-num">
          HSK {activeLevel}
        </span>
        <button
          onClick={toggleCollapsed}
          title="Mở rộng thanh công cụ"
          className="p-1 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <header
      ref={boxRef}
      style={positionStyle}
      {...dragHandlers}
      className={`z-50 floating-dock rounded-2xl px-2 py-1.5 flex items-center gap-1.5 text-slate-200 select-none max-w-[calc(100vw-24px)] ${
        isDragging ? 'ring-1 ring-sky-400/50 shadow-2xl' : ''
      }`}
    >
      {/* Drag Handle */}
      <div
        data-drag-handle="true"
        {...dragHandlers}
        title="Kéo thả thanh công cụ tới vị trí bất kỳ"
        className="px-1 py-1.5 text-slate-500 hover:text-sky-400 cursor-grab active:cursor-grabbing touch-none flex items-center"
      >
        <GripVertical className="w-4 h-4" />
      </div>

      {/* Brand + HSK Level Selector */}
      <div className="flex items-center gap-1.5 pl-2 pr-2 py-1 rounded-xl bg-white/[0.04] border border-white/[0.07] whitespace-nowrap shrink-0">
        <span className="w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]" />
        <select
          data-no-drag="true"
          value={activeLevel}
          onChange={(e) => onSelectLevel(Number(e.target.value))}
          aria-label="Chọn cấp độ HSK"
          className="bg-transparent text-xs font-semibold text-slate-100 focus:outline-none cursor-pointer pr-1"
        >
          {(levels.length > 0 ? levels : [{ level: 1 }, { level: 2 }, { level: 3 }, { level: 4 }, { level: 5 }, { level: 6 }]).map(
            (lvl) => (
              <option key={lvl.level} value={lvl.level} className="bg-[#0d121b] text-slate-100">
                HSK {lvl.level} · 3.0
              </option>
            )
          )}
        </select>
      </div>

      {/* SRS Due Pill */}
      {dueCount > 0 && (
        <button
          onClick={onQuickReview}
          title="Ôn tập thẻ SRS đến hạn"
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/22 border border-sky-400/25 text-sky-300 text-xs font-medium transition-colors cursor-pointer"
        >
          <Clock className="w-3.5 h-3.5 text-sky-400" strokeWidth={1.8} />
          <span className="font-mono-num">{dueCount}</span>
        </button>
      )}

      {/* Open Errors Pill */}
      {openErrorsCount > 0 && (
        <button
          onClick={onQuickRemediate}
          title="Khắc phục lỗi sai còn tồn đọng"
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-500/12 hover:bg-indigo-500/22 border border-indigo-400/25 text-indigo-300 text-xs font-medium transition-colors cursor-pointer"
        >
          <AlertCircle className="w-3.5 h-3.5 text-indigo-400" strokeWidth={1.8} />
          <span className="font-mono-num">{openErrorsCount}</span>
        </button>
      )}

      {/* Command Palette Trigger */}
      <button
        onClick={onOpenCommandPalette}
        title="Tìm kiếm nhanh từ vựng, bài học, điều hướng (Ctrl+K)"
        className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-slate-300 hover:text-white text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Search className="w-3.5 h-3.5 text-sky-400 shrink-0" strokeWidth={1.8} />
        <span className="hidden md:inline text-slate-300">Tìm nhanh</span>
        <kbd className="hidden lg:inline-block font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-white/[0.07] text-slate-400">
          Ctrl K
        </kbd>
      </button>

      {/* Floating Scratchpad / Quick Lookup Toggle */}
      <button
        onClick={onToggleQuickTool}
        title="Bật / tắt cửa sổ nổi Tra từ & Nháp nét chữ"
        className={`p-2 rounded-xl border transition-colors cursor-pointer ${
          quickToolOpen
            ? 'bg-sky-500/20 border-sky-400/35 text-sky-300'
            : 'bg-transparent border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]'
        }`}
      >
        <PenTool className="w-3.5 h-3.5" strokeWidth={1.8} />
      </button>

      {/* Theme Toggle */}
      <button
        onClick={onToggleTheme}
        title={theme === 'dark' ? 'Chuyển sang giao diện Sáng mát (Arctic Light)' : 'Chuyển sang giao diện Đen tuyền (Obsidian Dark)'}
        className="p-2 rounded-xl text-slate-400 hover:text-sky-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
      >
        {theme === 'dark' ? (
          <Sun className="w-3.5 h-3.5" strokeWidth={1.8} />
        ) : (
          <Moon className="w-3.5 h-3.5" strokeWidth={1.8} />
        )}
      </button>

      {/* Settings Popover */}
      <div className="relative" ref={popoverRef} data-no-drag="true">
        <button
          onClick={() => setSettingsOpen((v) => !v)}
          title="Tùy chỉnh hiển thị, tốc độ âm thanh & vị trí thanh nổi"
          className={`p-2 rounded-xl transition-colors cursor-pointer ${
            settingsOpen
              ? 'bg-sky-500/20 text-sky-300'
              : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.8} />
        </button>

        {settingsOpen && (
          <div className="absolute right-0 mt-2.5 w-72 floating-dock rounded-2xl p-4 text-slate-200 shadow-2xl space-y-4 z-50">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Kiểu chữ Hán hiển thị
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {[
                  {
                    id: 'noto-sans' as CalligraphyFont,
                    label: 'Noto Sans SC · Không chân',
                    sub: 'Hiện đại, sắc nét, tối giản',
                  },
                  {
                    id: 'lxgw-wenkai' as CalligraphyFont,
                    label: 'LXGW WenKai · Khải thư',
                    sub: 'Chuẩn nét sách giáo khoa',
                  },
                  {
                    id: 'ma-shan-zheng' as CalligraphyFont,
                    label: 'Ma Shan Zheng · Thư pháp',
                    sub: 'Bút lông nghệ thuật',
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onChangeFont(opt.id)}
                    className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                      calligraphyFont === opt.id
                        ? 'bg-sky-500/15 border-sky-400/35 text-sky-200'
                        : 'bg-white/[0.03] border-white/[0.06] text-slate-300 hover:bg-white/[0.07]'
                    }`}
                  >
                    <div className="text-xs font-medium">{opt.label}</div>
                    <div className="text-[11px] text-slate-400">{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Tốc độ phát âm chuẩn
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { val: 0.6, label: '0.6× Chậm' },
                  { val: 0.75, label: '0.75× Vừa' },
                  { val: 1.0, label: '1.0× Chuẩn' },
                ].map((sp) => (
                  <button
                    key={sp.val}
                    onClick={() => onChangeSpeed(sp.val)}
                    className={`px-2 py-1.5 rounded-lg text-xs font-mono-num border transition-colors cursor-pointer ${
                      Math.abs(audioSpeed - sp.val) < 0.05
                        ? 'bg-sky-500/20 border-sky-400/40 text-sky-300 font-semibold'
                        : 'bg-white/[0.03] border-white/[0.06] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-white/10">
              <button
                onClick={() => {
                  triggerResetAllFloatingBars();
                  setSettingsOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-sky-500/15 border border-white/10 hover:border-sky-400/30 text-xs text-slate-300 hover:text-sky-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Đặt lại vị trí các thanh nổi
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Collapse Button */}
      <button
        onClick={toggleCollapsed}
        title="Thu gọn thanh điều khiển"
        className="p-2 rounded-xl text-slate-500 hover:text-slate-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
      >
        <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.75} />
      </button>
    </header>
  );
}
