import {
  BarChart3,
  BookOpen,
  Compass,
  FolderArchive,
  GripHorizontal,
  GripVertical,
  Layers,
  LayoutGrid,
  Mic2,
  Minimize2,
  PanelLeft,
  PlaySquare,
  Target,
} from 'lucide-react';
import type { NavTab } from '../../types';
import { useDraggableFloating } from '../../utils/useDraggable';

interface FloatingNavDockProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  dueCount: number;
  openErrorsCount: number;
  lectureCount?: number;
}

const SNAP_LABELS: Record<string, string> = {
  bottom: 'Neo đáy',
  left: 'Neo trái',
  top: 'Neo đỉnh',
  right: 'Neo phải',
  free: 'Tự do',
};

export function FloatingNavDock({
  activeTab,
  onSelectTab,
  dueCount,
  openErrorsCount,
  lectureCount = 76,
}: FloatingNavDockProps) {
  const {
    boxRef,
    state,
    isDragging,
    positionStyle,
    dragHandlers,
    cycleSnap,
    toggleVertical,
    toggleCollapsed,
  } = useDraggableFloating('machan-nav-dock-v2', {
    snap: 'bottom',
    vertical: false,
    collapsed: false,
  });

  const navItems: Array<{
    id: NavTab;
    label: string;
    shortLabel: string;
    icon: typeof Compass;
    badge?: number;
    highlightBadge?: boolean;
  }> = [
    {
      id: 'roadmap',
      label: 'Lộ trình HSK',
      shortLabel: 'Lộ trình',
      icon: Compass,
    },
    {
      id: 'lectures',
      label: 'Bài giảng Video',
      shortLabel: 'Bài giảng',
      icon: PlaySquare,
      badge: lectureCount > 0 ? lectureCount : undefined,
    },
    {
      id: 'lessons',
      label: 'Bài khóa & Ngữ pháp',
      shortLabel: 'Bài khóa',
      icon: BookOpen,
    },
    {
      id: 'phonetics',
      label: 'Ngữ âm Pinyin · IPA',
      shortLabel: 'Ngữ âm',
      icon: Mic2,
    },
    {
      id: 'flashcards',
      label: 'Flashcard & Nét viết',
      shortLabel: 'Flashcard',
      icon: Layers,
      badge: dueCount > 0 ? dueCount : undefined,
      highlightBadge: dueCount > 0,
    },
    {
      id: 'practice',
      label: 'Luyện tập thích ứng',
      shortLabel: 'Luyện tập',
      icon: Target,
    },
    {
      id: 'analytics',
      label: 'Phân tích lỗi sai',
      shortLabel: 'Thống kê',
      icon: BarChart3,
      badge: openErrorsCount > 0 ? openErrorsCount : undefined,
      highlightBadge: openErrorsCount > 0,
    },
    {
      id: 'resources',
      label: 'Kho tài nguyên',
      shortLabel: 'Tài nguyên',
      icon: FolderArchive,
    },
  ];

  const activeItem = navItems.find((item) => item.id === activeTab) ?? navItems[0];
  const ActiveIcon = activeItem.icon;

  if (state.collapsed) {
    return (
      <div
        ref={boxRef}
        style={positionStyle}
        className={`z-50 floating-dock rounded-full px-2.5 py-2 flex items-center gap-2 text-slate-200 select-none transition-shadow ${
          isDragging ? 'ring-1 ring-sky-400/60 shadow-2xl scale-[1.02]' : ''
        }`}
      >
        <div
          data-drag-handle="true"
          {...dragHandlers}
          title="Kéo để di chuyển thanh điều hướng"
          className="p-1 text-slate-400 hover:text-sky-400 cursor-grab active:cursor-grabbing touch-none"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </div>
        <button
          onClick={toggleCollapsed}
          className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-xs font-medium hover:bg-sky-500/25 transition-colors cursor-pointer"
          title="Mở rộng thanh điều hướng"
        >
          <ActiveIcon className="w-3.5 h-3.5 text-sky-400" strokeWidth={1.8} />
          <span>{activeItem.shortLabel}</span>
          {(dueCount > 0 || openErrorsCount > 0) && (
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
          )}
        </button>
      </div>
    );
  }

  return (
    <nav
      ref={boxRef}
      style={positionStyle}
      {...dragHandlers}
      aria-label="Thanh điều hướng di động"
      className={`z-50 floating-dock rounded-2xl p-1.5 select-none max-w-[calc(100vw-24px)] ${
        state.vertical ? 'flex flex-col items-stretch gap-1 w-48' : 'flex items-center gap-1 overflow-x-auto'
      } ${isDragging ? 'ring-1 ring-sky-400/50 shadow-2xl' : ''}`}
    >
      {/* Drag Grip */}
      <div
        data-drag-handle="true"
        {...dragHandlers}
        title={`Kéo tự do tới mọi vị trí · Hiện tại: ${SNAP_LABELS[state.snap]}`}
        className={`flex items-center justify-center text-slate-500 hover:text-sky-400 cursor-grab active:cursor-grabbing touch-none rounded-xl transition-colors ${
          state.vertical ? 'py-1.5 border-b border-white/8 mb-0.5 gap-1.5' : 'px-1.5 py-2 mr-0.5'
        }`}
      >
        {state.vertical ? (
          <>
            <GripHorizontal className="w-4 h-4" />
            <span className="text-[10px] uppercase tracking-wider font-medium text-slate-400">
              Kéo di chuyển
            </span>
          </>
        ) : (
          <GripVertical className="w-4 h-4" />
        )}
      </div>

      {/* Nav Tabs */}
      <div
        className={
          state.vertical ? 'flex flex-col gap-0.5' : 'flex items-center gap-0.5'
        }
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              title={item.label}
              className={`relative group flex items-center gap-2 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                state.vertical ? 'px-3 py-2 text-xs justify-between w-full' : 'px-3 py-2 text-xs'
              } ${
                active
                  ? 'bg-sky-500/16 text-sky-300 border border-sky-400/30 font-medium shadow-[inset_0_1px_0_rgba(56,189,248,0.15)]'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.05] border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    active ? 'text-sky-400' : 'text-slate-400 group-hover:text-slate-200'
                  }`}
                  strokeWidth={active ? 2 : 1.75}
                />
                <span className={state.vertical ? 'inline' : 'hidden md:inline'}>
                  {item.shortLabel}
                </span>
              </span>

              {item.badge !== undefined && (
                <span
                  className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded-md leading-none ${
                    active
                      ? 'bg-sky-400/20 text-sky-200'
                      : item.highlightBadge
                        ? 'bg-sky-500/15 text-sky-300 border border-sky-500/25'
                        : 'bg-white/[0.06] text-slate-400'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Divider */}
      <div
        className={
          state.vertical
            ? 'h-px bg-white/10 my-1'
            : 'w-px h-5 bg-white/10 mx-1 shrink-0'
        }
      />

      {/* Dock Layout Controls */}
      <div
        className={`flex items-center gap-0.5 ${
          state.vertical ? 'justify-between px-1 pt-0.5' : 'shrink-0'
        }`}
      >
        <button
          onClick={toggleVertical}
          title={state.vertical ? 'Chuyển sang thanh ngang' : 'Chuyển sang thanh dọc'}
          className="p-2 rounded-xl text-slate-400 hover:text-sky-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <PanelLeft
            className={`w-3.5 h-3.5 transition-transform ${state.vertical ? '' : '-rotate-90'}`}
            strokeWidth={1.75}
          />
        </button>

        <button
          onClick={cycleSnap}
          title={`Đổi cạnh neo nhanh (Đáy / Trái / Đỉnh / Phải) · Hiện tại: ${SNAP_LABELS[state.snap]}`}
          className="p-2 rounded-xl text-slate-400 hover:text-sky-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>

        <button
          onClick={toggleCollapsed}
          title="Thu gọn thành nút nổi"
          className="p-2 rounded-xl text-slate-400 hover:text-sky-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </nav>
  );
}
