import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  ExternalLink,
  Gauge,
  Repeat,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import type { VideoLecture } from '../../types';
import {
  formatTimestamp,
  loadYouTubeIframeAPI,
  type YTPlayerInstance,
} from '../../utils/youtubeApi';

export interface YoutubePlayerHandle {
  getCurrentTime: () => number;
  seekTo: (seconds: number) => void;
}

interface YoutubePlayerPanelProps {
  lecture: VideoLecture;
  onSaveProgress: (
    videoId: string,
    payload: { lastPositionSec?: number; completed?: boolean; incrementWatch?: boolean }
  ) => void;
  onQuickNoteTrigger?: (currentSec: number) => void;
}

export const YoutubePlayerPanel = forwardRef<YoutubePlayerHandle, YoutubePlayerPanelProps>(
  function YoutubePlayerPanel({ lecture, onSaveProgress, onQuickNoteTrigger }, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YTPlayerInstance | null>(null);
    const currentVideoRef = useRef<string>(lecture.video_id);
    const readyRef = useRef(false);

    const [playerError, setPlayerError] = useState<string | null>(null);
    const [rate, setRate] = useState(1);
    const [currentTime, setCurrentTime] = useState<number>(lecture.last_position_sec || 0);
    const [loopA, setLoopA] = useState<number | null>(null);
    const [loopB, setLoopB] = useState<number | null>(null);
    const [loopEnabled, setLoopEnabled] = useState(false);

    useImperativeHandle(ref, () => ({
      getCurrentTime: () => {
        try {
          if (readyRef.current && playerRef.current) {
            return Math.floor(playerRef.current.getCurrentTime());
          }
        } catch {
          // ignore
        }
        return Math.floor(currentTime);
      },
      seekTo: (seconds: number) => {
        try {
          if (readyRef.current && playerRef.current) {
            playerRef.current.seekTo(Math.max(0, seconds), true);
            playerRef.current.playVideo();
            setCurrentTime(seconds);
          }
        } catch {
          // ignore
        }
      },
    }));

    useEffect(() => {
      let cancelled = false;
      const host = mountRef.current;
      if (!host) return;

      host.innerHTML = '';
      const playerSlot = document.createElement('div');
      playerSlot.style.width = '100%';
      playerSlot.style.height = '100%';
      host.appendChild(playerSlot);

      loadYouTubeIframeAPI()
        .then((YT) => {
          if (cancelled || !host.contains(playerSlot)) return;
          const instance = new YT.Player(playerSlot, {
            width: '100%',
            height: '100%',
            videoId: lecture.video_id,
            playerVars: {
              rel: 0,
              modestbranding: 1,
              playsinline: 1,
              start: Math.floor(lecture.last_position_sec || 0),
            },
            events: {
              onReady: () => {
                if (cancelled) return;
                readyRef.current = true;
                playerRef.current = instance;
              },
              onStateChange: (ev) => {
                if (cancelled) return;
                if (ev.data === YT.PlayerState.PAUSED) {
                  const t = instance.getCurrentTime();
                  setCurrentTime(t);
                  onSaveProgress(currentVideoRef.current, { lastPositionSec: t });
                } else if (ev.data === YT.PlayerState.ENDED) {
                  onSaveProgress(currentVideoRef.current, {
                    lastPositionSec: 0,
                    completed: true,
                    incrementWatch: true,
                  });
                }
              },
            },
          });
          playerRef.current = instance;
        })
        .catch((err) => {
          if (!cancelled) {
            setPlayerError(err instanceof Error ? err.message : 'Lỗi tải YouTube Player');
          }
        });

      return () => {
        cancelled = true;
        readyRef.current = false;
        try {
          playerRef.current?.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
        if (host) host.innerHTML = '';
      };
    }, []);

    useEffect(() => {
      if (currentVideoRef.current === lecture.video_id) return;
      currentVideoRef.current = lecture.video_id;
      setLoopA(null);
      setLoopB(null);
      setLoopEnabled(false);
      setCurrentTime(lecture.last_position_sec || 0);

      if (readyRef.current && playerRef.current) {
        try {
          playerRef.current.loadVideoById({
            videoId: lecture.video_id,
            startSeconds: Math.floor(lecture.last_position_sec || 0),
          });
          playerRef.current.setPlaybackRate(rate);
        } catch {
          // ignore
        }
      }
    }, [lecture.video_id]);

    useEffect(() => {
      let tickCount = 0;
      const timer = window.setInterval(() => {
        if (!readyRef.current || !playerRef.current) return;
        try {
          const state = playerRef.current.getPlayerState();
          const t = playerRef.current.getCurrentTime();
          setCurrentTime(t);

          if (
            loopEnabled &&
            loopA !== null &&
            loopB !== null &&
            loopB > loopA &&
            t >= loopB
          ) {
            playerRef.current.seekTo(loopA, true);
          }

          if (state === 1) {
            tickCount++;
            if (tickCount % 30 === 0) {
              onSaveProgress(currentVideoRef.current, { lastPositionSec: t });
            }
          }
        } catch {
          // ignore
        }
      }, 400);

      return () => window.clearInterval(timer);
    }, [loopEnabled, loopA, loopB]);

    const handleRate = (r: number) => {
      setRate(r);
      try {
        playerRef.current?.setPlaybackRate(r);
      } catch {
        // ignore
      }
    };

    const seekBy = (delta: number) => {
      try {
        if (!playerRef.current) return;
        const next = Math.max(0, playerRef.current.getCurrentTime() + delta);
        playerRef.current.seekTo(next, true);
        setCurrentTime(next);
      } catch {
        // ignore
      }
    };

    const markPointA = () => {
      const t = Math.floor(playerRef.current?.getCurrentTime() ?? currentTime);
      setLoopA(t);
      if (loopB !== null && loopB <= t) setLoopB(null);
    };

    const markPointB = () => {
      const t = Math.floor(playerRef.current?.getCurrentTime() ?? currentTime);
      if (loopA === null) {
        setLoopA(Math.max(0, t - 5));
      }
      setLoopB(t);
      setLoopEnabled(true);
    };

    return (
      <div className="ui-surface rounded-2xl overflow-hidden">
        {/* Video 16:9 Stage */}
        <div className="relative aspect-video bg-black">
          <div ref={mountRef} className="w-full h-full" />
          {playerError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-slate-200 space-y-3 bg-[#070a0f]">
              <p className="text-sm">{playerError}</p>
              <a
                href={`https://www.youtube.com/watch?v=${lecture.video_id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 text-slate-950 text-xs font-semibold"
              >
                Mở trên YouTube <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>

        {/* Study Toolbar & Info */}
        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-400 font-semibold font-mono-num">
                  HSK {lecture.hsk_level}
                </span>
                {lecture.lesson_number && (
                  <span className="px-2 py-0.5 rounded-md bg-cyan-500/12 text-cyan-400 font-medium">
                    Bài {lecture.lesson_number}
                  </span>
                )}
                {lecture.part_label && (
                  <span className="px-2 py-0.5 rounded-md ui-subtle text-[var(--text-secondary)]">
                    {lecture.part_label}
                  </span>
                )}
                <span className="text-[var(--text-muted)] font-mono-num">
                  #{lecture.position} · {formatTimestamp(currentTime)}
                  {lecture.duration ? ` / ${lecture.duration}` : ''}
                </span>
              </div>
              <h2 className="font-semibold text-base text-[var(--text-primary)] leading-snug">
                {lecture.title}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() =>
                  onSaveProgress(lecture.video_id, { completed: lecture.completed === 0 })
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer transition-colors ${
                  lecture.completed === 1
                    ? 'bg-teal-500/15 text-teal-400 border-teal-500/35'
                    : 'ui-elevated text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-sky-400/40'
                }`}
              >
                {lecture.completed === 1 ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <Circle className="w-3.5 h-3.5" />
                )}
                {lecture.completed === 1 ? 'Đã hoàn thành' : 'Đánh dấu xong'}
              </button>

              <a
                href={`https://www.youtube.com/watch?v=${lecture.video_id}&t=${Math.floor(currentTime)}s`}
                target="_blank"
                rel="noreferrer"
                className="p-2 rounded-xl ui-elevated hover:border-sky-400/40 text-[var(--text-muted)] hover:text-sky-400 transition-colors"
                title="Mở trên YouTube"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Speed + Seek + Shadowing A-B Loop Controls */}
          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[var(--text-muted)] font-medium mr-1">
                <Gauge className="w-3.5 h-3.5" />
                Tốc độ:
              </span>
              {[0.75, 1, 1.25, 1.5].map((r) => (
                <button
                  key={r}
                  onClick={() => handleRate(r)}
                  className={`px-2 py-1 rounded-lg font-mono-num cursor-pointer transition-colors ${
                    rate === r
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'ui-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {r}×
                </button>
              ))}

              <span className="text-[var(--border-subtle)] mx-1">|</span>

              <button
                onClick={() => seekBy(-10)}
                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg ui-subtle hover:border-sky-400/35 text-[var(--text-secondary)] font-mono-num cursor-pointer"
                title="Tua lùi 10 giây"
              >
                <RotateCcw className="w-3 h-3" /> 10s
              </button>
              <button
                onClick={() => seekBy(-5)}
                className="px-2 py-1 rounded-lg ui-subtle hover:border-sky-400/35 text-[var(--text-secondary)] font-mono-num cursor-pointer"
              >
                -5s
              </button>
              <button
                onClick={() => seekBy(10)}
                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg ui-subtle hover:border-sky-400/35 text-[var(--text-secondary)] font-mono-num cursor-pointer"
              >
                +10s <RotateCw className="w-3 h-3" />
              </button>
            </div>

            {/* Shadowing A-B Loop */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-cyan-400 font-medium">
                <Repeat className="w-3.5 h-3.5" />
                Lặp A–B:
              </span>
              <button
                onClick={markPointA}
                className="px-2 py-1 rounded-lg ui-subtle hover:border-cyan-400/40 text-[var(--text-secondary)] font-mono-num cursor-pointer"
              >
                A: {loopA !== null ? formatTimestamp(loopA) : 'Đặt'}
              </button>
              <button
                onClick={markPointB}
                className="px-2 py-1 rounded-lg ui-subtle hover:border-cyan-400/40 text-[var(--text-secondary)] font-mono-num cursor-pointer"
              >
                B: {loopB !== null ? formatTimestamp(loopB) : 'Đặt'}
              </button>
              {loopA !== null && loopB !== null && (
                <>
                  <button
                    onClick={() => setLoopEnabled((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
                      loopEnabled
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'ui-elevated text-[var(--text-primary)]'
                    }`}
                  >
                    {loopEnabled ? 'Đang lặp' : 'Bật lặp'}
                  </button>
                  <button
                    onClick={() => {
                      setLoopA(null);
                      setLoopB(null);
                      setLoopEnabled(false);
                    }}
                    className="px-2 py-1 rounded-lg text-[var(--text-muted)] hover:text-sky-400 cursor-pointer"
                  >
                    Xóa
                  </button>
                </>
              )}
              {onQuickNoteTrigger && (
                <button
                  onClick={() => onQuickNoteTrigger(Math.floor(currentTime))}
                  className="px-2.5 py-1 rounded-lg bg-sky-500/12 border border-sky-400/30 text-sky-400 font-medium font-mono-num cursor-pointer hover:bg-sky-500/20"
                >
                  + Ghi chú {formatTimestamp(currentTime)}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }
);
