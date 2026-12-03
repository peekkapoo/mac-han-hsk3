export type NavTab =
  | 'roadmap'
  | 'lectures'
  | 'phonetics'
  | 'flashcards'
  | 'lessons'
  | 'practice'
  | 'analytics'
  | 'resources';

export interface VideoPlaylist {
  id: string;
  title: string;
  channel: string;
  url: string;
  video_count: number;
  synced_at: string;
  total_videos: number;
  completed_videos: number;
}

export interface VideoLecture {
  id: number;
  playlist_id: string;
  video_id: string;
  position: number;
  title: string;
  duration: string;
  hsk_level: number;
  lesson_number: number | null;
  section_type: 'phonetics' | 'listening' | 'lesson';
  part_label: string;
  last_position_sec: number;
  completed: number;
  watch_count: number;
  last_watched_at?: string | null;
  notes_count?: number;
}

export interface VideoNote {
  id: number;
  video_id: string;
  timestamp_sec: number;
  tag: string;
  content: string;
  created_at: string;
}

export type CalligraphyFont = 'noto-sans' | 'lxgw-wenkai' | 'ma-shan-zheng';
export type ThemeMode = 'dark' | 'light';

export type SrsStatus = 'new' | 'learning' | 'review' | 'mastered' | 'leech';

export type ErrorCategory =
  | 'tone_error'
  | 'pinyin_initial_final'
  | 'orthographic_confusion'
  | 'meaning_confusion'
  | 'usage_context'
  | 'stroke_order';

export type ExerciseMode =
  | 'receptive_productive'
  | 'listening_tone'
  | 'orthographic_radical'
  | 'contextual_cloze'
  | 'stroke_production'
  | 'error_remediation';

export interface RadicalPart {
  symbol: string;
  name: string;
  meaning: string;
  role: 'radical' | 'phonetic' | 'component';
  rawText?: string;
}

export interface CharComponentBreakdown {
  char: string;
  raw: string;
  parts: RadicalPart[];
}

export interface CharMnemonic {
  char: string;
  story: string;
}

export interface VocabExample {
  hanzi: string;
  pinyin: string;
  vi: string;
  source: 'workbook' | 'textbook' | 'custom';
  meta?: string;
}

export interface SrsState {
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  lapses: number;
  correct_count: number;
  wrong_count: number;
  status: SrsStatus;
  last_reviewed_at: string | null;
  next_review_at: string | null;
}

export interface VocabItem {
  id: number;
  hsk_level: number;
  stt: number | null;
  primary_lesson: number;
  lessons: number[];
  hanzi: string;
  pinyin: string;
  han_viet: string;
  meaning_vi: string;
  radicals_raw: string;
  radicals: CharComponentBreakdown[];
  mnemonic_raw: string;
  mnemonics: CharMnemonic[];
  examples: VocabExample[];
  book_page: string;
  category: string;
  srs: SrsState;
  unresolved_errors?: number;
}

export interface CharacterEntry {
  char: string;
  han_viet: string;
  radicals_raw: string;
  components: RadicalPart[];
  mnemonic: string;
  words: string[];
  hsk_level?: number;
}

export interface HskLevelInfo {
  level: number;
  title: string;
  subtitle: string;
  textbook_name: string;
  author: string;
  lesson_count: number;
  vocab_count: number;
  is_loaded: number;
  updated_at: string;
}

export interface LessonSummary {
  id: number;
  hsk_level: number;
  lesson_number: number;
  title_zh: string;
  title_en: string;
  title_vi: string;
  page_number: string;
  objectives: Array<{ zh: string; en: string }>;
  grammar_count: number;
  has_tongue_twister: boolean;
  has_cultural_bonus: boolean;
  vocab_count: number;
  studied_count: number;
  mastered_count: number;
  open_errors: number;
}

export interface LessonDetail {
  id: number;
  hsk_level: number;
  lesson_number: number;
  title_zh: string;
  title_en: string;
  title_vi: string;
  page_number: string;
  objectives: Array<{ zh: string; en: string }>;
  dialogues: Array<{
    index: number;
    title: string;
    context: string;
    lines: Array<{ speaker: string; hanzi: string; pinyin: string; en?: string }>;
    translationNote?: string;
  }>;
  grammar: Array<{
    index: number;
    title: string;
    explanation: string;
    examples: Array<{ hanzi: string; pinyin?: string; meaning?: string }>;
  }>;
  tongue_twister: {
    title: string;
    pinyin: string;
    hanzi: string;
    translation: string;
  } | null;
  cultural_bonus: {
    title: string;
    content: string;
  } | null;
  exercises: Array<{
    prompt: string;
    options: string[];
    questions: string[];
  }>;
}

export interface GeneratedQuestion {
  questionId: string;
  vocabId: number;
  lesson: number;
  mode: ExerciseMode;
  subType:
    | 'hanzi_to_vi'
    | 'vi_to_hanzi'
    | 'audio_to_pinyin_choice'
    | 'audio_to_pinyin_input'
    | 'lookalike_choice'
    | 'radical_identify'
    | 'contextual_cloze'
    | 'stroke_write';
  promptTitle: string;
  promptText: string;
  promptSubtext?: string;
  audioText?: string;
  hanzi: string;
  pinyin: string;
  hanViet: string;
  meaningVi: string;
  options?: Array<{ value: string; label: string; sublabel?: string }>;
  expectedAnswer: string;
  expectedErrorCategory: ErrorCategory;
  targetChars?: string[];
  slaBadge: string;
  hint: string;
}

export interface SubmitExerciseResult {
  correct: boolean;
  classifiedCategory: ErrorCategory;
  categoryLabel: string;
  recommendation: string;
  vocab: {
    id: number;
    hanzi: string;
    pinyin: string;
    hanViet: string;
    meaningVi: string;
    radicals: CharComponentBreakdown[];
    mnemonics: CharMnemonic[];
    examples: VocabExample[];
  };
}

export interface SrsStats {
  total: number;
  counts: Record<SrsStatus, number>;
  dueNow: number;
  reviewedToday: number;
  streakDays: number;
}

export interface ErrorAnalytics {
  summary: {
    totalErrors: number;
    unresolvedErrors: number;
    resolvedErrors: number;
    resolvedRate: number;
    leechCount: number;
    dueSrsCount: number;
  };
  diagnosis: string;
  byCategory: Array<{
    category: ErrorCategory;
    label: string;
    description: string;
    slaPrinciple: string;
    recommendation: string;
    color: string;
    count: number;
    unresolved: number;
    percentage: number;
  }>;
  topHardWords: Array<{
    vocab_id: number;
    hanzi: string;
    pinyin: string;
    han_viet: string;
    meaning_vi: string;
    primary_lesson: number;
    correct_count: number;
    wrong_count: number;
    lapses: number;
    srs_status: SrsStatus;
    total_errors: number;
    unresolved_errors: number;
    latest_category: ErrorCategory;
    accuracy: number;
    categoryLabel: string;
  }>;
  confusionPairs: Array<{
    expected_answer: string;
    user_answer: string;
    error_category: ErrorCategory;
    categoryLabel: string;
    count: number;
    last_seen: string;
  }>;
  lessonMastery: Array<{
    lesson_number: number;
    title_zh: string;
    title_vi: string;
    total_words: number;
    studied_words: number;
    mastered_words: number;
    open_errors: number;
    mastery_pct: number;
  }>;
  dailyTrend: Array<{
    day: string;
    label: string;
    questions: number;
    accuracy: number;
    errors: number;
  }>;
}

export interface ErrorLogEntry {
  id: number;
  vocab_id: number | null;
  character: string | null;
  hsk_level: number;
  lesson_number: number | null;
  exercise_type: string;
  error_category: ErrorCategory;
  prompt_text: string;
  user_answer: string;
  expected_answer: string;
  resolved: number;
  resolve_streak: number;
  created_at: string;
  resolved_at: string | null;
  hanzi?: string;
  pinyin?: string;
  han_viet?: string;
  meaning_vi?: string;
}
