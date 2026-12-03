import { useCallback, useEffect, useRef, useState } from 'react';

export type DockSnap = 'bottom' | 'left' | 'right' | 'top' | 'free';

interface StoredFloatingState {
  x: number;
  y: number;
  snap: DockSnap;
  vertical: boolean;
  collapsed: boolean;
}

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

export function triggerResetAllFloatingBars() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('machan-reset-floating-bars'));
  }
}

export function useDraggableFloating(
  storageKey: string,
  defaults: {
    snap: DockSnap;
    vertical?: boolean;
    collapsed?: boolean;
    initialOffset?: { x: number; y: number };
  }
) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const dragInfoRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const [state, setState] = useState<StoredFloatingState>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as StoredFloatingState;
          if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
            return parsed;
          }
        }
      } catch {
        // ignore
      }
    }
    return {
      x: defaults.initialOffset?.x ?? 24,
      y: defaults.initialOffset?.y ?? 20,
      snap: defaults.snap,
      vertical: defaults.vertical ?? (defaults.snap === 'left' || defaults.snap === 'right'),
      collapsed: defaults.collapsed ?? false,
    };
  });

  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [storageKey, state]);

  const resetPosition = useCallback(() => {
    setState({
      x: defaults.initialOffset?.x ?? 24,
      y: defaults.initialOffset?.y ?? 20,
      snap: defaults.snap,
      vertical: defaults.vertical ?? (defaults.snap === 'left' || defaults.snap === 'right'),
      collapsed: false,
    });
  }, [defaults.initialOffset?.x, defaults.initialOffset?.y, defaults.snap, defaults.vertical]);

  useEffect(() => {
    const onGlobalReset = () => resetPosition();
    window.addEventListener('machan-reset-floating-bars', onGlobalReset);
    return () => window.removeEventListener('machan-reset-floating-bars', onGlobalReset);
  }, [resetPosition]);

  // Keep inside viewport on mount and window resize
  useEffect(() => {
    const clampToViewport = () => {
      if (state.snap !== 'free' || !boxRef.current) return;
      const rect = boxRef.current.getBoundingClientRect();
      const maxX = Math.max(12, window.innerWidth - rect.width - 16);
      const maxY = Math.max(12, window.innerHeight - rect.height - 16);
      setState((prev) => {
        const nx = clamp(prev.x, 12, maxX);
        const ny = clamp(prev.y, 12, maxY);
        if (nx === prev.x && ny === prev.y) return prev;
        return { ...prev, x: nx, y: ny };
      });
    };
    clampToViewport();
    window.addEventListener('resize', clampToViewport);
    return () => window.removeEventListener('resize', clampToViewport);
  }, [state.snap]);

  const onDragHandlePointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || !boxRef.current) return;
    // Allow interactive elements inside a draggable container to keep normal clicks unless it's explicitly the grip handle
    const target = e.target as HTMLElement;
    const isExplicitHandle = (e.currentTarget as HTMLElement).dataset.dragHandle === 'true';
    if (
      !isExplicitHandle &&
      target.closest('button, a, input, select, textarea, label, [data-no-drag="true"]')
    ) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    const rect = boxRef.current.getBoundingClientRect();
    dragInfoRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: rect.left,
      origY: rect.top,
      moved: false,
    };

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setIsDragging(true);
  }, []);

  const onDragHandlePointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const info = dragInfoRef.current;
    if (!info || info.pointerId !== e.pointerId || !boxRef.current) return;

    const dx = e.clientX - info.startClientX;
    const dy = e.clientY - info.startClientY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      info.moved = true;
    }
    if (!info.moved) return;

    const rect = boxRef.current.getBoundingClientRect();
    const maxX = Math.max(12, window.innerWidth - rect.width - 12);
    const maxY = Math.max(12, window.innerHeight - rect.height - 12);

    const nextX = clamp(info.origX + dx, 12, maxX);
    const nextY = clamp(info.origY + dy, 12, maxY);

    setState((prev) => ({
      ...prev,
      x: nextX,
      y: nextY,
      snap: 'free',
    }));
  }, []);

  const onDragHandlePointerUp = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const info = dragInfoRef.current;
    if (!info || info.pointerId !== e.pointerId) return;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const wasMoved = info.moved;
    dragInfoRef.current = null;
    setIsDragging(false);
    return wasMoved;
  }, []);

  const setSnap = useCallback((snap: DockSnap) => {
    setState((prev) => ({
      ...prev,
      snap,
      vertical:
        snap === 'left' || snap === 'right'
          ? true
          : snap === 'bottom' || snap === 'top'
            ? false
            : prev.vertical,
    }));
  }, []);

  const cycleSnap = useCallback(() => {
    const order: DockSnap[] = ['bottom', 'left', 'top', 'right'];
    setState((prev) => {
      const idx = order.indexOf(prev.snap);
      const next = order[(idx + 1) % order.length];
      return {
        ...prev,
        snap: next,
        vertical: next === 'left' || next === 'right',
      };
    });
  }, []);

  const toggleVertical = useCallback(() => {
    setState((prev) => {
      const rect = boxRef.current?.getBoundingClientRect();
      return {
        ...prev,
        snap: 'free',
        x: rect ? clamp(rect.left, 16, window.innerWidth - 120) : prev.x,
        y: rect ? clamp(rect.top, 16, window.innerHeight - 120) : prev.y,
        vertical: !prev.vertical,
      };
    });
  }, []);

  const toggleCollapsed = useCallback(() => {
    setState((prev) => ({ ...prev, collapsed: !prev.collapsed }));
  }, []);

  const positionStyle: React.CSSProperties =
    state.snap === 'bottom'
      ? { position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)' }
      : state.snap === 'top'
        ? { position: 'fixed', top: 16, left: '50%', transform: 'translateX(-50%)' }
        : state.snap === 'left'
          ? { position: 'fixed', left: 18, top: '50%', transform: 'translateY(-50%)' }
          : state.snap === 'right'
            ? { position: 'fixed', right: 18, top: '50%', transform: 'translateY(-50%)' }
            : { position: 'fixed', left: state.x, top: state.y };

  return {
    boxRef,
    state,
    isDragging,
    positionStyle,
    dragHandlers: {
      onPointerDown: onDragHandlePointerDown,
      onPointerMove: onDragHandlePointerMove,
      onPointerUp: onDragHandlePointerUp,
      onPointerCancel: onDragHandlePointerUp,
    },
    setSnap,
    cycleSnap,
    toggleVertical,
    toggleCollapsed,
    resetPosition,
  };
}
