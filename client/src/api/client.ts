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
  SrsStats,
  SubmitExerciseResult,
  VideoLecture,
  VideoNote,
  VideoPlaylist,
  VocabItem,
} from '../types';
import { staticApi } from './staticBackend';

const IS_STATIC_MODE = import.meta.env.MODE === 'pages' || import.meta.env.VITE_STATIC_MODE === 'true';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: options?.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

const serverApi = {
  health: () =>
    request<{
      ok: boolean;
      vocabCount: number;
      lessonCount: number;
      charCount: number;
      lectureCount?: number;
      openErrors: number;
    }>('/api/health'),

  getPlaylists: () => request<{ playlists: VideoPlaylist[] }>('/api/playlists'),
  syncPlaylist: (url: string) =>
    request<{ ok: boolean; playlistId: string; title: string; videoCount: number }>(
      '/api/playlists/sync',
      { method: 'POST', body: JSON.stringify({ url }) }
    ),
  getLectures: (params?: {
    playlistId?: string;
    level?: number;
    lesson?: number;
    sectionType?: string;
    search?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.playlistId) q.set('playlistId', params.playlistId);
    if (params?.level) q.set('level', String(params.level));
    if (params?.lesson) q.set('lesson', String(params.lesson));
    if (params?.sectionType) q.set('sectionType', params.sectionType);
    if (params?.search) q.set('search', params.search);
    return request<{ total: number; items: VideoLecture[] }>(`/api/lectures?${q.toString()}`);
  },
  getLectureDetail: (videoId: string) =>
    request<{ lecture: VideoLecture; notes: VideoNote[] }>(
      `/api/lectures/${encodeURIComponent(videoId)}`
    ),
  saveLectureProgress: (
    videoId: string,
    body: { lastPositionSec?: number; completed?: boolean; incrementWatch?: boolean }
  ) =>
    request<{ ok: boolean }>(`/api/lectures/${encodeURIComponent(videoId)}/progress`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  addLectureNote: (
    videoId: string,
    body: { timestampSec: number; tag: string; content: string }
  ) =>
    request<{ ok: boolean; note: VideoNote }>(
      `/api/lectures/${encodeURIComponent(videoId)}/notes`,
      { method: 'POST', body: JSON.stringify(body) }
    ),
  deleteLectureNote: (noteId: number) =>
    request<{ ok: boolean }>(`/api/lectures/notes/${noteId}`, { method: 'DELETE' }),

  getLevels: () => request<{ levels: HskLevelInfo[] }>('/api/levels'),
  getLessons: (level = 1) => request<{ lessons: LessonSummary[] }>(`/api/levels/${level}/lessons`),
  getLessonDetail: (level: number, lessonNum: number) =>
    request<{ lesson: LessonDetail; vocabulary: VocabItem[] }>(
      `/api/levels/${level}/lessons/${lessonNum}`
    ),

  getVocab: (params?: {
    level?: number;
    lesson?: number;
    category?: string;
    status?: string;
    search?: string;
    dueOnly?: boolean;
  }) => {
    const q = new URLSearchParams();
    if (params?.level) q.set('level', String(params.level));
    if (params?.lesson) q.set('lesson', String(params.lesson));
    if (params?.category) q.set('category', params.category);
    if (params?.status) q.set('status', params.status);
    if (params?.search) q.set('search', params.search);
    if (params?.dueOnly) q.set('dueOnly', 'true');
    return request<{ total: number; items: VocabItem[] }>(`/api/vocab?${q.toString()}`);
  },

  getCharacters: (level = 1, search = '') => {
    const q = new URLSearchParams({ level: String(level) });
    if (search) q.set('search', search);
    return request<{ total: number; items: CharacterEntry[] }>(`/api/characters?${q.toString()}`);
  },

  getCharacterDetail: (char: string) =>
    request<{
      character: CharacterEntry | null;
      relatedVocab: Array<{
        id: number;
        hanzi: string;
        pinyin: string;
        han_viet: string;
        meaning_vi: string;
        primary_lesson: number;
      }>;
    }>(`/api/characters/${encodeURIComponent(char)}`),

  getSrsQueue: (level = 1, lesson?: number, limit = 30) => {
    const q = new URLSearchParams({ level: String(level), limit: String(limit) });
    if (lesson) q.set('lesson', String(lesson));
    return request<{ items: VocabItem[] }>(`/api/srs/queue?${q.toString()}`);
  },

  getSrsStats: (level = 1) => request<SrsStats>(`/api/srs/stats?level=${level}`),

  reviewSrs: (
    vocabId: number,
    rating: 1 | 2 | 3 | 4,
    extra?: { exerciseType?: string; errorCategory?: ErrorCategory }
  ) =>
    request<{ srs: VocabItem['srs']; nextPreviews: Record<1 | 2 | 3 | 4, string> }>(
      '/api/srs/review',
      {
        method: 'POST',
        body: JSON.stringify({ vocabId, rating, ...extra }),
      }
    ),

  generateExercises: (body: {
    hskLevel?: number;
    lesson?: number;
    scope?: 'lesson' | 'srs_due' | 'errors' | 'all';
    mode?: ExerciseMode;
    count?: number;
    vocabIds?: number[];
  }) =>
    request<{ questions: GeneratedQuestion[] }>('/api/exercises/generate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  submitExercise: (body: {
    vocabId: number;
    mode: ExerciseMode;
    subType: string;
    userAnswer: string;
    expectedAnswer: string;
    expectedErrorCategory: ErrorCategory;
    promptText?: string;
    strokeMistakes?: number;
  }) =>
    request<SubmitExerciseResult>('/api/exercises/submit', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  completeSession: (body: {
    mode: string;
    hskLevel?: number;
    lessonNumber?: number | null;
    totalQuestions: number;
    correctCount: number;
    durationSec?: number;
  }) =>
    request<{ ok: boolean }>('/api/exercises/session-complete', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getErrors: (params?: {
    level?: number;
    category?: string;
    lesson?: number;
    resolved?: '0' | '1' | 'all';
  }) => {
    const q = new URLSearchParams();
    if (params?.level) q.set('level', String(params.level));
    if (params?.category) q.set('category', params.category);
    if (params?.lesson) q.set('lesson', String(params.lesson));
    if (params?.resolved) q.set('resolved', params.resolved);
    return request<{ items: ErrorLogEntry[] }>(`/api/errors?${q.toString()}`);
  },

  getErrorAnalytics: (level = 1) =>
    request<ErrorAnalytics>(`/api/errors/analytics?level=${level}`),

  logError: (body: {
    vocabId?: number | null;
    character?: string | null;
    hskLevel?: number;
    lessonNumber?: number | null;
    exerciseType: string;
    errorCategory: ErrorCategory;
    promptText?: string;
    userAnswer?: string;
    expectedAnswer?: string;
  }) =>
    request<{ id: number; ok: boolean }>('/api/errors/log', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  resolveError: (id: number, resolved = true) =>
    request<{ ok: boolean }>(`/api/errors/${id}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify({ resolved }),
    }),

  getResources: () =>
    request<{
      levels: Array<
        HskLevelInfo & {
          folderPath: string;
          files: Array<{ name: string; size: number; type: string }>;
        }
      >;
      audio: { pinyinAudioCount: number; vocabAudioCount: number };
    }>('/api/resources'),

  importResource: (formData: FormData) =>
    request<{
      ok: boolean;
      hskLevel: number;
      vocabImported: number;
      charsImported: number;
      lessonsImported: number;
      enrichedExamples: number;
    }>('/api/resources/import', {
      method: 'POST',
      body: formData,
    }),

  reseedResources: () =>
    request<{ ok: boolean; results: Array<Record<string, unknown>> }>('/api/resources/reseed', {
      method: 'POST',
    }),

  getSettings: () => request<{ settings: Record<string, string> }>('/api/settings'),
  saveSettings: (settings: Record<string, string>) =>
    request<{ ok: boolean }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
};

export const api = IS_STATIC_MODE ? staticApi : serverApi;
