const audioExistsCache = new Map<string, boolean>();
let cachedZhVoice: SpeechSynthesisVoice | null = null;
let currentAudioEl: HTMLAudioElement | null = null;

function resolveChineseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return cachedZhVoice;

  const preferred =
    voices.find((v) => /zh-cn/i.test(v.lang) && /xiaoxiao|yunxi|natural|google|huihui/i.test(v.name)) ||
    voices.find((v) => /zh-cn/i.test(v.lang)) ||
    voices.find((v) => /^zh/i.test(v.lang));
  if (preferred) cachedZhVoice = preferred;
  return cachedZhVoice;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    resolveChineseVoice();
  };
}

export function stopAllAudio() {
  if (currentAudioEl) {
    currentAudioEl.pause();
    currentAudioEl.currentTime = 0;
    currentAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

async function tryPlayLocalMp3(url: string, speed: number): Promise<boolean> {
  if (audioExistsCache.get(url) === false) return false;
  try {
    if (audioExistsCache.get(url) !== true) {
      const head = await fetch(url, { method: 'HEAD' });
      if (!head.ok) {
        audioExistsCache.set(url, false);
        return false;
      }
      audioExistsCache.set(url, true);
    }

    return await new Promise<boolean>((resolve) => {
      stopAllAudio();
      const audio = new Audio(url);
      audio.playbackRate = speed;
      currentAudioEl = audio;
      audio.onended = () => resolve(true);
      audio.onerror = () => resolve(false);
      audio.play().catch(() => resolve(false));
    });
  } catch {
    audioExistsCache.set(url, false);
    return false;
  }
}

const IS_STATIC_MODE =
  import.meta.env.MODE === 'pages' || import.meta.env.VITE_STATIC_MODE === 'true';

export async function speakChinese(opts: {
  hanzi: string;
  pinyinKey?: string;
  speed?: number;
}): Promise<void> {
  const speed = opts.speed ?? 1.0;

  if (!IS_STATIC_MODE) {
    if (opts.pinyinKey) {
      const played = await tryPlayLocalMp3(
        `/audio/pinyin/${encodeURIComponent(opts.pinyinKey)}.mp3`,
        speed
      );
      if (played) return;
    }

    const cleanHanzi = opts.hanzi.replace(/[\\/:*?"<>|]/g, '').trim();
    if (cleanHanzi) {
      const playedVocab = await tryPlayLocalMp3(
        `/audio/vocab/${encodeURIComponent(cleanHanzi)}.mp3`,
        speed
      );
      if (playedVocab) return;
    }
  }

  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !opts.hanzi) {
      resolve();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(opts.hanzi);
    utter.lang = 'zh-CN';
    const voice = resolveChineseVoice();
    if (voice) utter.voice = voice;
    utter.rate = Math.max(0.5, Math.min(1.4, speed));
    utter.pitch = 1.0;
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    window.speechSynthesis.speak(utter);
  });
}

// Web Audio API Chao 5-level pitch contour synthesis so learners hear pure pitch curves
export function playTonePitchContour(tone: 1 | 2 | 3 | 4 | 5) {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.connect(gain);
  gain.connect(ctx.destination);

  const now = ctx.currentTime;
  const dur = tone === 3 ? 0.55 : tone === 5 ? 0.22 : 0.42;

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.18, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

  if (tone === 1) {
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.linearRampToValueAtTime(320, now + dur);
  } else if (tone === 2) {
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(330, now + dur);
  } else if (tone === 3) {
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + dur * 0.48);
    osc.frequency.exponentialRampToValueAtTime(275, now + dur);
  } else if (tone === 4) {
    osc.frequency.setValueAtTime(350, now);
    osc.frequency.exponentialRampToValueAtTime(155, now + dur);
  } else {
    osc.frequency.setValueAtTime(220, now);
  }

  osc.start(now);
  osc.stop(now + dur + 0.02);
  osc.onended = () => {
    ctx.close().catch(() => {});
  };
}
