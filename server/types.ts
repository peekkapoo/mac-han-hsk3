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

export interface DialogueLine {
  speaker: string;
  hanzi: string;
  pinyin: string;
  en?: string;
}

export interface TextbookDialogue {
  index: number;
  title: string;
  context: string;
  lines: DialogueLine[];
  translationNote?: string;
}

export interface GrammarPoint {
  index: number;
  title: string;
  explanation: string;
  examples: Array<{ hanzi: string; pinyin?: string; meaning?: string }>;
}

export interface TongueTwister {
  title: string;
  pinyin: string;
  hanzi: string;
  translation: string;
}

export interface CulturalBonus {
  title: string;
  content: string;
}

export interface TextbookExercise {
  prompt: string;
  options: string[];
  questions: string[];
}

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

export interface VocabRecord {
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
  srs?: {
    repetitions: number;
    interval_days: number;
    ease_factor: number;
    lapses: number;
    correct_count: number;
    wrong_count: number;
    status: SrsStatus;
    last_reviewed_at: string | null;
    next_review_at: string | null;
  };
  unresolved_errors?: number;
}
