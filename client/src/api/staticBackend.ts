import type {
  CharacterEntry,
  ErrorAnalytics,
  ErrorCategory,
  ErrorLogEntry,
  ExerciseMode,
  GeneratedQuestion,
  HskLevelInfo,
  LessonDetail,
  LessonSummary,
  SrsState,
  SrsStats,
  SubmitExerciseResult,
  VideoLecture,
  VideoNote,
  VideoPlaylist,
  VocabItem,
} from '../types';

interface StaticDbBundle {
  generatedAt: string;
  levels: HskLevelInfo[];
  lessons: LessonDetail[];
  vocabulary: Array<Omit<VocabItem, 'srs' | 'unresolved_errors'>>;
  characters: CharacterEntry[];
  playlists: Array<Omit<VideoPlaylist, 'total_videos' | 'completed_videos'>>;
  lectures: Array<
    Omit<VideoLecture, 'last_position_sec' | 'completed' | 'watch_count' | 'notes_count'>
  >;
}

interface StoredProgressState {
  srs: Record<number, SrsState>;
  errors: ErrorLogEntry[];
  nextErrorId: number;
  sessions: Array<{
    mode: string;
    hskLevel: number;
    lessonNumber: number | null;
    totalQuestions: number;
    correctCount: number;
    durationSec: number;
    createdAt: string;
  }>;
  videoProgress: Record<
    string,
    { last_position_sec: number; completed: number; watch_count: number; updated_at: string }
  >;
  videoNotes: VideoNote[];
  nextNoteId: number;
  settings: Record<string, string>;
}

const STORAGE_KEY = 'machan-static-store-v1';

const ERROR_META: Record<
  ErrorCategory,
  { label: string; description: string; slaPrinciple: string; recommendation: string; color: string }
> = {
  tone_error: {
    label: 'Nhầm thanh điệu',
    description: 'Nhận diện sai dấu thanh hoặc nhầm thanh 2/3, thanh 1/4.',
    slaPrinciple: 'Phonological Awareness (Sun 2006)',
    recommendation: 'Luyện nghe đường cao độ 4 thanh điệu trong Phòng Ngữ âm.',
    color: '#38BDF8',
  },
  pinyin_initial_final: {
    label: 'Nhầm thanh mẫu / vận mẫu',
    description: 'Lẫn các cặp âm zh/z, ch/c, sh/s, j/q/x hoặc n/ng.',
    slaPrinciple: 'Minimal Pair Discrimination (Kadota 2019)',
    recommendation: 'Đối chiếu khẩu hình SVG và luyện cặp âm tối thiểu.',
    color: '#0EA5E9',
  },
  orthographic_confusion: {
    label: 'Nhầm mặt chữ / bộ thủ',
    description: 'Nhầm các chữ hình thể gần giống (大/太, 买/卖) hoặc quên bộ thủ.',
    slaPrinciple: 'Orthographic Processing (Dehaene 2009)',
    recommendation: 'Bật chế độ Thuần Hán tự và ôn chiết tự bộ thủ trên Flashcard.',
    color: '#6366F1',
  },
  meaning_confusion: {
    label: 'Nhầm nghĩa từ / Hán Việt',
    description: 'Quên nghĩa tiếng Việt hoặc nhầm sắc thái nghĩa giữa hai từ.',
    slaPrinciple: 'Bidirectional Retrieval (Nation 2022)',
    recommendation: 'Ôn lại câu chuyện liên kết bộ thủ và làm bài tập truy hồi 2 chiều.',
    color: '#2563EB',
  },
  usage_context: {
    label: 'Sai ngữ cảnh / cấu trúc',
    description: 'Dùng sai vị trí từ trong câu hoặc kết hợp từ chưa tự nhiên.',
    slaPrinciple: 'Contextual Collocation (Nation 2022)',
    recommendation: 'Đọc lại hội thoại bài khóa và luyện chế độ Điền khuyết Ngữ cảnh.',
    color: '#14B8A6',
  },
  stroke_order: {
    label: 'Sai thứ tự nét viết',
    description: 'Viết sai thứ tự hoặc hướng nét trên ô Mễ tự cách.',
    slaPrinciple: 'Motor-Orthographic Recall',
    recommendation: 'Xem hoạt ảnh từng nét và luyện lại trong chế độ Tập viết Bút thuận.',
    color: '#64748B',
  },
};

function defaultSrs(): SrsState {
  return {
    repetitions: 0,
    interval_days: 0,
    ease_factor: 2.5,
    lapses: 0,
    correct_count: 0,
    wrong_count: 0,
    status: 'new',
    last_reviewed_at: null,
    next_review_at: null,
  };
}

function loadStore(): StoredProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as StoredProgressState;
    }
  } catch {
    // ignore
  }
  return {
    srs: {},
    errors: [],
    nextErrorId: 1,
    sessions: [],
    videoProgress: {},
    videoNotes: [],
    nextNoteId: 1,
    settings: {
      theme: 'dark',
      calligraphyFont: 'noto-sans',
      fontMigratedSansV2: 'true',
      audioSpeed: '1.0',
    },
  };
}

function saveStore(store: StoredProgressState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}

let cachedBundle: StaticDbBundle | null = null;
let bundlePromise: Promise<StaticDbBundle> | null = null;

async function getBundle(): Promise<StaticDbBundle> {
  if (cachedBundle) return cachedBundle;
  if (!bundlePromise) {
    const base = import.meta.env.BASE_URL || './';
    const url = `${base.replace(/\/$/, '')}/data/static-db.json`;
    bundlePromise = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Không tải được dữ liệu tĩnh (${r.status})`);
      return r.json() as Promise<StaticDbBundle>;
    });
  }
  cachedBundle = await bundlePromise;
  return cachedBundle;
}

function hydrateVocab(
  raw: StaticDbBundle['vocabulary'][number],
  store: StoredProgressState
): VocabItem {
  const srs = store.srs[raw.id] ?? defaultSrs();
  const unresolved = store.errors.filter((e) => e.vocab_id === raw.id && e.resolved === 0).length;
  return { ...raw, srs, unresolved_errors: unresolved };
}

function normalizePinyin(str: string): string {
  return str.trim().toLowerCase().replace(/\s+/g, ' ');
}

function stripToneMarks(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function computeSm2(prev: SrsState, rating: 1 | 2 | 3 | 4): SrsState {
  const now = new Date();
  let { repetitions, interval_days, ease_factor, lapses, correct_count, wrong_count } = prev;

  if (rating === 1) {
    repetitions = 0;
    interval_days = 0.01;
    lapses += 1;
    wrong_count += 1;
    ease_factor = Math.max(1.3, ease_factor - 0.2);
  } else {
    correct_count += 1;
    if (repetitions === 0) interval_days = rating === 2 ? 1 : rating === 3 ? 1 : 3;
    else if (repetitions === 1) interval_days = rating === 2 ? 2 : rating === 3 ? 3 : 7;
    else {
      const mult = rating === 2 ? 1.2 : rating === 3 ? ease_factor : ease_factor * 1.3;
      interval_days = Math.round(interval_days * mult * 10) / 10;
    }
    repetitions += 1;
    ease_factor = Math.max(
      1.3,
      ease_factor + (rating === 4 ? 0.15 : rating === 2 ? -0.15 : 0)
    );
  }

  const nextDate = new Date(now.getTime() + interval_days * 86400_000);
  const status: SrsState['status'] =
    lapses >= 4 && repetitions < 2
      ? 'leech'
      : repetitions === 0
        ? 'learning'
        : interval_days >= 14
          ? 'mastered'
          : 'review';

  return {
    repetitions,
    interval_days,
    ease_factor: Math.round(ease_factor * 100) / 100,
    lapses,
    correct_count,
    wrong_count,
    status,
    last_reviewed_at: now.toISOString(),
    next_review_at: nextDate.toISOString(),
  };
}

function formatDaysPreview(days: number): string {
  if (days < 1) return '10 phút';
  if (days === 1) return '1 ngày';
  return `${Math.round(days)} ngày`;
}

export const staticApi = {
  async health() {
    const db = await getBundle();
    const store = loadStore();
    return {
      ok: true,
      vocabCount: db.vocabulary.length,
      lessonCount: db.lessons.length,
      charCount: db.characters.length,
      lectureCount: db.lectures.length,
      openErrors: store.errors.filter((e) => e.resolved === 0).length,
    };
  },

  async getPlaylists() {
    const db = await getBundle();
    const store = loadStore();
    const playlists: VideoPlaylist[] = db.playlists.map((pl) => {
      const vids = db.lectures.filter((l) => l.playlist_id === pl.id);
      const completed = vids.filter((v) => store.videoProgress[v.video_id]?.completed === 1).length;
      return {
        ...pl,
        total_videos: vids.length,
        completed_videos: completed,
      };
    });
    return { playlists };
  },

  async syncPlaylist(_url: string) {
    return {
      ok: false,
      playlistId: '',
      title: 'Chế độ tĩnh GitHub Pages chỉ phát playlist đã tích hợp sẵn.',
      videoCount: 0,
    };
  },

  async getLectures(params?: {
    playlistId?: string;
    level?: number;
    lesson?: number;
    sectionType?: string;
    search?: string;
  }) {
    const db = await getBundle();
    const store = loadStore();
    let items: VideoLecture[] = db.lectures.map((l) => {
      const prog = store.videoProgress[l.video_id];
      const notesCount = store.videoNotes.filter((n) => n.video_id === l.video_id).length;
      return {
        ...l,
        last_position_sec: prog?.last_position_sec ?? 0,
        completed: prog?.completed ?? 0,
        watch_count: prog?.watch_count ?? 0,
        last_watched_at: prog?.updated_at ?? null,
        notes_count: notesCount,
      };
    });

    if (params?.playlistId) items = items.filter((i) => i.playlist_id === params.playlistId);
    if (params?.level) items = items.filter((i) => i.hsk_level === params.level);
    if (params?.lesson) items = items.filter((i) => i.lesson_number === params.lesson);
    if (params?.sectionType) items = items.filter((i) => i.section_type === params.sectionType);
    if (params?.search) {
      const q = params.search.toLowerCase();
      items = items.filter((i) => i.title.toLowerCase().includes(q));
    }

    return { total: items.length, items };
  },

  async getLectureDetail(videoId: string) {
    const { items } = await staticApi.getLectures();
    const lecture = items.find((i) => i.video_id === videoId) || items[0];
    const store = loadStore();
    const notes = store.videoNotes
      .filter((n) => n.video_id === videoId)
      .sort((a, b) => a.timestamp_sec - b.timestamp_sec);
    return { lecture, notes };
  },

  async saveLectureProgress(
    videoId: string,
    body: { lastPositionSec?: number; completed?: boolean; incrementWatch?: boolean }
  ) {
    const store = loadStore();
    const prev = store.videoProgress[videoId] ?? {
      last_position_sec: 0,
      completed: 0,
      watch_count: 0,
      updated_at: new Date().toISOString(),
    };
    store.videoProgress[videoId] = {
      last_position_sec:
        typeof body.lastPositionSec === 'number' ? body.lastPositionSec : prev.last_position_sec,
      completed:
        typeof body.completed === 'boolean' ? (body.completed ? 1 : 0) : prev.completed,
      watch_count: prev.watch_count + (body.incrementWatch ? 1 : 0),
      updated_at: new Date().toISOString(),
    };
    saveStore(store);
    return { ok: true };
  },

  async addLectureNote(
    videoId: string,
    body: { timestampSec: number; tag: string; content: string }
  ) {
    const store = loadStore();
    const note: VideoNote = {
      id: store.nextNoteId++,
      video_id: videoId,
      timestamp_sec: body.timestampSec,
      tag: body.tag || 'Chung',
      content: body.content,
      created_at: new Date().toISOString(),
    };
    store.videoNotes.push(note);
    saveStore(store);
    return { ok: true, note };
  },

  async deleteLectureNote(noteId: number) {
    const store = loadStore();
    store.videoNotes = store.videoNotes.filter((n) => n.id !== noteId);
    saveStore(store);
    return { ok: true };
  },

  async getLevels() {
    const db = await getBundle();
    return { levels: db.levels };
  },

  async getLessons(level = 1) {
    const db = await getBundle();
    const store = loadStore();
    const lessons: LessonSummary[] = db.lessons
      .filter((l) => l.hsk_level === level)
      .map((l) => {
        const words = db.vocabulary
          .filter((v) => v.hsk_level === level && v.lessons.includes(l.lesson_number))
          .map((v) => hydrateVocab(v, store));
        const studied = words.filter((w) => w.srs.status !== 'new').length;
        const mastered = words.filter((w) => w.srs.status === 'mastered').length;
        const openErrors = store.errors.filter(
          (e) => e.hsk_level === level && e.lesson_number === l.lesson_number && e.resolved === 0
        ).length;
        return {
          id: l.id,
          hsk_level: l.hsk_level,
          lesson_number: l.lesson_number,
          title_zh: l.title_zh,
          title_en: l.title_en,
          title_vi: l.title_vi,
          page_number: l.page_number,
          objectives: l.objectives,
          grammar_count: l.grammar.length,
          has_tongue_twister: Boolean(l.tongue_twister),
          has_cultural_bonus: Boolean(l.cultural_bonus),
          vocab_count: words.length,
          studied_count: studied,
          mastered_count: mastered,
          open_errors: openErrors,
        };
      });
    return { lessons };
  },

  async getLessonDetail(level: number, lessonNum: number) {
    const db = await getBundle();
    const store = loadStore();
    const lesson = db.lessons.find(
      (l) => l.hsk_level === level && l.lesson_number === lessonNum
    )!;
    const vocabulary = db.vocabulary
      .filter((v) => v.hsk_level === level && v.lessons.includes(lessonNum))
      .map((v) => hydrateVocab(v, store));
    return { lesson, vocabulary };
  },

  async getVocab(params?: {
    level?: number;
    lesson?: number;
    category?: string;
    status?: string;
    search?: string;
    dueOnly?: boolean;
  }) {
    const db = await getBundle();
    const store = loadStore();
    const nowIso = new Date().toISOString();
    let items = db.vocabulary.map((v) => hydrateVocab(v, store));

    if (params?.level) items = items.filter((v) => v.hsk_level === params.level);
    if (params?.lesson) items = items.filter((v) => v.lessons.includes(params.lesson!));
    if (params?.category && params.category !== 'all') {
      items = items.filter((v) => v.category === params.category);
    }
    if (params?.status) items = items.filter((v) => v.srs.status === params.status);
    if (params?.dueOnly) {
      items = items.filter((v) => !v.srs.next_review_at || v.srs.next_review_at <= nowIso);
    }
    if (params?.search) {
      const q = params.search.trim().toLowerCase();
      items = items.filter(
        (v) =>
          v.hanzi.includes(q) ||
          v.pinyin.toLowerCase().includes(q) ||
          stripToneMarks(v.pinyin).includes(stripToneMarks(q)) ||
          v.meaning_vi.toLowerCase().includes(q) ||
          v.han_viet.toLowerCase().includes(q)
      );
    }

    return { total: items.length, items };
  },

  async getCharacters(level = 1, search = '') {
    const db = await getBundle();
    let items = db.characters.filter((c) => (c.hsk_level ?? 1) === level);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (c) => c.char.includes(q) || c.han_viet.toLowerCase().includes(q)
      );
    }
    return { total: items.length, items };
  },

  async getCharacterDetail(char: string) {
    const db = await getBundle();
    const character = db.characters.find((c) => c.char === char) ?? null;
    const relatedVocab = db.vocabulary
      .filter((v) => v.hanzi.includes(char))
      .slice(0, 12)
      .map((v) => ({
        id: v.id,
        hanzi: v.hanzi,
        pinyin: v.pinyin,
        han_viet: v.han_viet,
        meaning_vi: v.meaning_vi,
        primary_lesson: v.primary_lesson,
      }));
    return { character, relatedVocab };
  },

  async getSrsQueue(level = 1, lesson?: number, limit = 30) {
    const { items } = await staticApi.getVocab({ level, lesson });
    const nowIso = new Date().toISOString();
    const due = items.filter((w) => w.srs.next_review_at && w.srs.next_review_at <= nowIso);
    const fresh = items.filter((w) => w.srs.status === 'new');
    const combined = [...due, ...fresh].slice(0, limit);
    return { items: combined };
  },

  async getSrsStats(level = 1): Promise<SrsStats> {
    const { items } = await staticApi.getVocab({ level });
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);
    const counts: SrsStats['counts'] = {
      new: 0,
      learning: 0,
      review: 0,
      mastered: 0,
      leech: 0,
    };
    let dueNow = 0;
    let reviewedToday = 0;

    for (const w of items) {
      counts[w.srs.status] = (counts[w.srs.status] || 0) + 1;
      if (w.srs.next_review_at && w.srs.next_review_at <= nowIso) dueNow++;
      if (w.srs.last_reviewed_at?.startsWith(todayStr)) reviewedToday++;
    }

    const store = loadStore();
    const hasTodayActivity =
      reviewedToday > 0 || store.sessions.some((s) => s.createdAt.startsWith(todayStr));

    return {
      total: items.length,
      counts,
      dueNow,
      reviewedToday,
      streakDays: hasTodayActivity ? 1 : 0,
    };
  },

  async reviewSrs(
    vocabId: number,
    rating: 1 | 2 | 3 | 4,
    extra?: { exerciseType?: string; errorCategory?: ErrorCategory }
  ) {
    const db = await getBundle();
    const store = loadStore();
    const prev = store.srs[vocabId] ?? defaultSrs();
    const next = computeSm2(prev, rating);
    store.srs[vocabId] = next;

    if (rating === 1) {
      const w = db.vocabulary.find((v) => v.id === vocabId);
      if (w) {
        store.errors.unshift({
          id: store.nextErrorId++,
          vocab_id: w.id,
          character: w.hanzi[0] || null,
          hsk_level: w.hsk_level,
          lesson_number: w.primary_lesson,
          exercise_type: extra?.exerciseType || 'flashcard_recall',
          error_category: extra?.errorCategory || 'meaning_confusion',
          prompt_text: w.hanzi,
          user_answer: 'Quên thẻ SRS',
          expected_answer: w.meaning_vi,
          resolved: 0,
          resolve_streak: 0,
          created_at: new Date().toISOString(),
          resolved_at: null,
          hanzi: w.hanzi,
          pinyin: w.pinyin,
          han_viet: w.han_viet,
          meaning_vi: w.meaning_vi,
        });
      }
    }

    saveStore(store);

    return {
      srs: next,
      nextPreviews: {
        1: formatDaysPreview(computeSm2(prev, 1).interval_days),
        2: formatDaysPreview(computeSm2(prev, 2).interval_days),
        3: formatDaysPreview(computeSm2(prev, 3).interval_days),
        4: formatDaysPreview(computeSm2(prev, 4).interval_days),
      } as Record<1 | 2 | 3 | 4, string>,
    };
  },

  async generateExercises(body: {
    hskLevel?: number;
    lesson?: number;
    scope?: 'lesson' | 'srs_due' | 'errors' | 'all';
    mode?: ExerciseMode;
    count?: number;
    vocabIds?: number[];
  }): Promise<{ questions: GeneratedQuestion[] }> {
    const level = body.hskLevel ?? 1;
    const count = body.count ?? 10;
    const mode: ExerciseMode = body.mode ?? 'receptive_productive';
    const { items: allWords } = await staticApi.getVocab({ level });

    let pool = allWords;
    if (body.vocabIds && body.vocabIds.length > 0) {
      const idSet = new Set(body.vocabIds);
      pool = allWords.filter((w) => idSet.has(w.id));
    } else if (body.scope === 'lesson' && body.lesson) {
      pool = allWords.filter((w) => w.lessons.includes(body.lesson!));
    } else if (body.scope === 'errors') {
      const withErr = allWords.filter(
        (w) => (w.unresolved_errors ?? 0) > 0 || w.srs.status === 'leech'
      );
      pool = withErr.length > 0 ? withErr : allWords;
    } else if (body.scope === 'srs_due') {
      const q = await staticApi.getSrsQueue(level, undefined, count * 2);
      pool = q.items.length > 0 ? q.items : allWords;
    }

    const picked = shuffle(pool).slice(0, Math.min(count, pool.length));
    const questions: GeneratedQuestion[] = picked.map((w, idx) => {
      const distractors = shuffle(allWords.filter((d) => d.id !== w.id)).slice(0, 3);
      const qid = `static-q-${w.id}-${idx}-${Date.now()}`;

      if (mode === 'stroke_production') {
        return {
          questionId: qid,
          vocabId: w.id,
          lesson: w.primary_lesson,
          mode,
          subType: 'stroke_write',
          promptTitle: 'Tập viết bút thuận trực tiếp',
          promptText: w.meaning_vi,
          promptSubtext: `${w.pinyin} · Hán Việt: ${w.han_viet}`,
          audioText: w.hanzi,
          hanzi: w.hanzi,
          pinyin: w.pinyin,
          hanViet: w.han_viet,
          meaningVi: w.meaning_vi,
          expectedAnswer: w.hanzi,
          expectedErrorCategory: 'stroke_order',
          slaBadge: 'Motor-Orthographic',
          hint: w.mnemonics[0]?.story || w.radicals_raw,
        };
      }

      if (mode === 'listening_tone') {
        const useInput = idx % 2 === 1;
        return {
          questionId: qid,
          vocabId: w.id,
          lesson: w.primary_lesson,
          mode,
          subType: useInput ? 'audio_to_pinyin_input' : 'audio_to_pinyin_choice',
          promptTitle: 'Nghe & nhận diện Pinyin chuẩn thanh',
          promptText: w.hanzi,
          promptSubtext: 'Nghe phát âm rồi chọn hoặc nhập đúng thanh điệu',
          audioText: w.hanzi,
          hanzi: w.hanzi,
          pinyin: w.pinyin,
          hanViet: w.han_viet,
          meaningVi: w.meaning_vi,
          options: useInput
            ? undefined
            : shuffle([w, ...distractors]).map((o) => ({
                value: o.pinyin,
                label: o.pinyin,
                sublabel: `${o.hanzi} · ${o.meaning_vi}`,
              })),
          expectedAnswer: w.pinyin,
          expectedErrorCategory: 'tone_error',
          slaBadge: 'Phonological Awareness',
          hint: w.han_viet,
        };
      }

      if (mode === 'contextual_cloze' && w.examples[0]?.hanzi.includes(w.hanzi)) {
        const masked = w.examples[0].hanzi.replace(w.hanzi, '＿＿');
        return {
          questionId: qid,
          vocabId: w.id,
          lesson: w.primary_lesson,
          mode,
          subType: 'contextual_cloze',
          promptTitle: 'Điền khuyết ngữ cảnh HSK 3.0',
          promptText: masked,
          promptSubtext: w.examples[0].vi || w.meaning_vi,
          audioText: w.examples[0].hanzi,
          hanzi: w.hanzi,
          pinyin: w.pinyin,
          hanViet: w.han_viet,
          meaningVi: w.meaning_vi,
          options: shuffle([w, ...distractors]).map((o) => ({
            value: o.hanzi,
            label: o.hanzi,
            sublabel: `${o.pinyin} · ${o.meaning_vi}`,
          })),
          expectedAnswer: w.hanzi,
          expectedErrorCategory: 'usage_context',
          slaBadge: 'Contextual Use',
          hint: w.meaning_vi,
        };
      }

      if (mode === 'orthographic_radical' || idx % 2 === 1) {
        return {
          questionId: qid,
          vocabId: w.id,
          lesson: w.primary_lesson,
          mode,
          subType: 'vi_to_hanzi',
          promptTitle: 'Truy hồi mặt chữ Hán',
          promptText: w.meaning_vi,
          promptSubtext: `Âm Hán Việt: ${w.han_viet}`,
          audioText: w.hanzi,
          hanzi: w.hanzi,
          pinyin: w.pinyin,
          hanViet: w.han_viet,
          meaningVi: w.meaning_vi,
          options: shuffle([w, ...distractors]).map((o) => ({
            value: o.hanzi,
            label: o.hanzi,
            sublabel: `${o.pinyin} · ${o.meaning_vi}`,
          })),
          expectedAnswer: w.hanzi,
          expectedErrorCategory: 'orthographic_confusion',
          slaBadge: 'Orthographic Recall',
          hint: w.radicals_raw,
        };
      }

      return {
        questionId: qid,
        vocabId: w.id,
        lesson: w.primary_lesson,
        mode,
        subType: 'hanzi_to_vi',
        promptTitle: 'Đọc Thuần Hán tự chọn nghĩa',
        promptText: w.hanzi,
        audioText: w.hanzi,
        hanzi: w.hanzi,
        pinyin: w.pinyin,
        hanViet: w.han_viet,
        meaningVi: w.meaning_vi,
        options: shuffle([w, ...distractors]).map((o) => ({
          value: o.meaning_vi,
          label: o.meaning_vi,
          sublabel: `${o.hanzi} (${o.pinyin})`,
        })),
        expectedAnswer: w.meaning_vi,
        expectedErrorCategory: 'meaning_confusion',
        slaBadge: 'Receptive Retrieval',
        hint: w.mnemonics[0]?.story || w.han_viet,
      };
    });

    return { questions };
  },

  async submitExercise(body: {
    vocabId: number;
    mode: ExerciseMode;
    subType: string;
    userAnswer: string;
    expectedAnswer: string;
    expectedErrorCategory: ErrorCategory;
    promptText?: string;
    strokeMistakes?: number;
  }): Promise<SubmitExerciseResult> {
    const db = await getBundle();
    const store = loadStore();
    const w = db.vocabulary.find((v) => v.id === body.vocabId) || db.vocabulary[0];

    const isStroke = body.subType === 'stroke_write';
    const correct = isStroke
      ? (body.strokeMistakes ?? 0) <= 2
      : normalizePinyin(body.userAnswer) === normalizePinyin(body.expectedAnswer);

    let category: ErrorCategory = body.expectedErrorCategory;
    if (!correct && body.subType.startsWith('audio_to_pinyin')) {
      category =
        stripToneMarks(body.userAnswer) === stripToneMarks(body.expectedAnswer)
          ? 'tone_error'
          : 'pinyin_initial_final';
    }

    const prevSrs = store.srs[w.id] ?? defaultSrs();
    store.srs[w.id] = computeSm2(prevSrs, correct ? 3 : 1);

    if (correct) {
      for (const err of store.errors) {
        if (err.vocab_id === w.id && err.resolved === 0) {
          err.resolve_streak += 1;
          if (err.resolve_streak >= 2) {
            err.resolved = 1;
            err.resolved_at = new Date().toISOString();
          }
        }
      }
    } else {
      store.errors.unshift({
        id: store.nextErrorId++,
        vocab_id: w.id,
        character: w.hanzi[0] || null,
        hsk_level: w.hsk_level,
        lesson_number: w.primary_lesson,
        exercise_type: body.subType,
        error_category: category,
        prompt_text: body.promptText || w.hanzi,
        user_answer: body.userAnswer,
        expected_answer: body.expectedAnswer,
        resolved: 0,
        resolve_streak: 0,
        created_at: new Date().toISOString(),
        resolved_at: null,
        hanzi: w.hanzi,
        pinyin: w.pinyin,
        han_viet: w.han_viet,
        meaning_vi: w.meaning_vi,
      });
    }

    saveStore(store);
    const meta = ERROR_META[category];
    return {
      correct,
      classifiedCategory: category,
      categoryLabel: meta.label,
      recommendation: meta.recommendation,
      vocab: {
        id: w.id,
        hanzi: w.hanzi,
        pinyin: w.pinyin,
        hanViet: w.han_viet,
        meaningVi: w.meaning_vi,
        radicals: w.radicals,
        mnemonics: w.mnemonics,
        examples: w.examples,
      },
    };
  },

  async completeSession(body: {
    mode: string;
    hskLevel?: number;
    lessonNumber?: number | null;
    totalQuestions: number;
    correctCount: number;
    durationSec?: number;
  }) {
    const store = loadStore();
    store.sessions.push({
      mode: body.mode,
      hskLevel: body.hskLevel ?? 1,
      lessonNumber: body.lessonNumber ?? null,
      totalQuestions: body.totalQuestions,
      correctCount: body.correctCount,
      durationSec: body.durationSec ?? 0,
      createdAt: new Date().toISOString(),
    });
    saveStore(store);
    return { ok: true };
  },

  async getErrors(params?: {
    level?: number;
    category?: string;
    lesson?: number;
    resolved?: '0' | '1' | 'all';
  }) {
    const store = loadStore();
    let items = [...store.errors];
    if (params?.level) items = items.filter((e) => e.hsk_level === params.level);
    if (params?.category && params.category !== 'all') {
      items = items.filter((e) => e.error_category === params.category);
    }
    if (params?.lesson) items = items.filter((e) => e.lesson_number === params.lesson);
    if (params?.resolved === '0') items = items.filter((e) => e.resolved === 0);
    if (params?.resolved === '1') items = items.filter((e) => e.resolved === 1);
    return { items };
  },

  async getErrorAnalytics(level = 1): Promise<ErrorAnalytics> {
    const db = await getBundle();
    const store = loadStore();
    const levelErrors = store.errors.filter((e) => e.hsk_level === level);
    const totalErrors = levelErrors.length;
    const unresolvedErrors = levelErrors.filter((e) => e.resolved === 0).length;
    const resolvedErrors = totalErrors - unresolvedErrors;
    const resolvedRate = totalErrors > 0 ? Math.round((resolvedErrors / totalErrors) * 100) : 100;

    const srsStats = await staticApi.getSrsStats(level);
    const categories = Object.keys(ERROR_META) as ErrorCategory[];
    const byCategory = categories.map((cat) => {
      const matching = levelErrors.filter((e) => e.error_category === cat);
      const count = matching.length;
      const unresolved = matching.filter((e) => e.resolved === 0).length;
      return {
        category: cat,
        ...ERROR_META[cat],
        count,
        unresolved,
        percentage: totalErrors > 0 ? Math.round((count / totalErrors) * 100) : 0,
      };
    });

    const topCat = [...byCategory].sort((a, b) => b.count - a.count)[0];
    const diagnosis =
      totalErrors === 0
        ? 'Chưa có lỗi nào được ghi nhận. Hãy bắt đầu ôn Flashcard hoặc làm bài tập thích ứng để hệ thống lập bản đồ điểm yếu cá nhân.'
        : `Điểm nghẽn chính hiện tại là "${topCat.label}" (${topCat.count} lần, chiếm ${topCat.percentage}%). ${topCat.recommendation}`;

    // Top hard words
    const byVocab = new Map<number, ErrorLogEntry[]>();
    for (const e of levelErrors) {
      if (e.vocab_id) {
        const list = byVocab.get(e.vocab_id) || [];
        list.push(e);
        byVocab.set(e.vocab_id, list);
      }
    }
    const topHardWords = Array.from(byVocab.entries())
      .map(([vocabId, errs]) => {
        const w = db.vocabulary.find((v) => v.id === vocabId);
        if (!w) return null;
        const srs = store.srs[vocabId] ?? defaultSrs();
        const total = srs.correct_count + srs.wrong_count;
        const acc = total > 0 ? Math.round((srs.correct_count / total) * 100) : 0;
        const latestCat = errs[0].error_category;
        return {
          vocab_id: vocabId,
          hanzi: w.hanzi,
          pinyin: w.pinyin,
          han_viet: w.han_viet,
          meaning_vi: w.meaning_vi,
          primary_lesson: w.primary_lesson,
          correct_count: srs.correct_count,
          wrong_count: srs.wrong_count,
          lapses: srs.lapses,
          srs_status: srs.status,
          total_errors: errs.length,
          unresolved_errors: errs.filter((e) => e.resolved === 0).length,
          latest_category: latestCat,
          accuracy: acc,
          categoryLabel: ERROR_META[latestCat].label,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.unresolved_errors - a.unresolved_errors || b.total_errors - a.total_errors)
      .slice(0, 8);

    // Confusion pairs
    const pairMap = new Map<string, ErrorAnalytics['confusionPairs'][number]>();
    for (const e of levelErrors) {
      if (!e.user_answer || !e.expected_answer || e.user_answer === e.expected_answer) continue;
      const key = `${e.expected_answer}__${e.user_answer}`;
      const existing = pairMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        pairMap.set(key, {
          expected_answer: e.expected_answer,
          user_answer: e.user_answer,
          error_category: e.error_category,
          categoryLabel: ERROR_META[e.error_category].label,
          count: 1,
          last_seen: e.created_at,
        });
      }
    }

    const { lessons } = await staticApi.getLessons(level);
    const lessonMastery = lessons.map((l) => ({
      lesson_number: l.lesson_number,
      title_zh: l.title_zh,
      title_vi: l.title_vi,
      total_words: l.vocab_count,
      studied_words: l.studied_count,
      mastered_words: l.mastered_count,
      open_errors: l.open_errors,
      mastery_pct:
        l.vocab_count > 0
          ? Math.min(
              100,
              Math.round(((l.mastered_count + l.studied_count * 0.35) / l.vocab_count) * 100)
            )
          : 0,
    }));

    // 14-day trend
    const dailyTrend: ErrorAnalytics['dailyTrend'] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400_000);
      const isoDay = d.toISOString().slice(0, 10);
      const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      const daySessions = store.sessions.filter((s) => s.createdAt.startsWith(isoDay));
      const questions = daySessions.reduce((acc, s) => acc + s.totalQuestions, 0);
      const correct = daySessions.reduce((acc, s) => acc + s.correctCount, 0);
      const errors = levelErrors.filter((e) => e.created_at.startsWith(isoDay)).length;
      dailyTrend.push({
        day: isoDay,
        label,
        questions,
        accuracy: questions > 0 ? Math.round((correct / questions) * 100) : 0,
        errors,
      });
    }

    return {
      summary: {
        totalErrors,
        unresolvedErrors,
        resolvedErrors,
        resolvedRate,
        leechCount: srsStats.counts.leech,
        dueSrsCount: srsStats.dueNow,
      },
      diagnosis,
      byCategory,
      topHardWords,
      confusionPairs: Array.from(pairMap.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      lessonMastery,
      dailyTrend,
    };
  },

  async logError(body: {
    vocabId?: number | null;
    character?: string | null;
    hskLevel?: number;
    lessonNumber?: number | null;
    exerciseType: string;
    errorCategory: ErrorCategory;
    promptText?: string;
    userAnswer?: string;
    expectedAnswer?: string;
  }) {
    const db = await getBundle();
    const store = loadStore();
    const w = body.vocabId ? db.vocabulary.find((v) => v.id === body.vocabId) : undefined;
    const id = store.nextErrorId++;
    store.errors.unshift({
      id,
      vocab_id: body.vocabId ?? null,
      character: body.character ?? null,
      hsk_level: body.hskLevel ?? 1,
      lesson_number: body.lessonNumber ?? w?.primary_lesson ?? null,
      exercise_type: body.exerciseType,
      error_category: body.errorCategory,
      prompt_text: body.promptText ?? '',
      user_answer: body.userAnswer ?? '',
      expected_answer: body.expectedAnswer ?? '',
      resolved: 0,
      resolve_streak: 0,
      created_at: new Date().toISOString(),
      resolved_at: null,
      hanzi: w?.hanzi,
      pinyin: w?.pinyin,
      han_viet: w?.han_viet,
      meaning_vi: w?.meaning_vi,
    });
    saveStore(store);
    return { id, ok: true };
  },

  async resolveError(id: number, resolved = true) {
    const store = loadStore();
    const item = store.errors.find((e) => e.id === id);
    if (item) {
      item.resolved = resolved ? 1 : 0;
      item.resolved_at = resolved ? new Date().toISOString() : null;
      saveStore(store);
    }
    return { ok: true };
  },

  async getResources() {
    const db = await getBundle();
    return {
      levels: db.levels.map((lvl) => ({
        ...lvl,
        folderPath: `resources/hsk${lvl.level}`,
        files:
          lvl.level === 1
            ? [
                { name: 'HSK1_3.0_Tu_vung_319_muc.xlsx', size: 87826, type: 'xlsx' },
                { name: 'hsk1_textbook.md', size: 266789, type: 'md' },
              ]
            : [],
      })),
      audio: { pinyinAudioCount: 0, vocabAudioCount: 0 },
    };
  },

  async importResource(_formData: FormData) {
    throw new Error(
      'Bản tĩnh trên GitHub Pages chỉ đọc học liệu đã đóng gói. Hãy chạy local (npm run dev) để nạp thêm tệp Excel/Markdown mới.'
    );
  },

  async reseedResources() {
    return { ok: true, results: [{ level: 1, status: 'static-bundle-ready' }] };
  },

  async getSettings() {
    const store = loadStore();
    return { settings: store.settings };
  },

  async saveSettings(settings: Record<string, string>) {
    const store = loadStore();
    store.settings = { ...store.settings, ...settings };
    saveStore(store);
    return { ok: true };
  },
};
