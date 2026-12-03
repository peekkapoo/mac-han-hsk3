import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const RESOURCES_DIR = path.join(ROOT_DIR, 'resources');
export const DB_PATH = path.join(DATA_DIR, 'chinese_learning.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS hsk_levels (
      level INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT,
      textbook_name TEXT,
      author TEXT,
      lesson_count INTEGER DEFAULT 0,
      vocab_count INTEGER DEFAULT 0,
      is_loaded INTEGER DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hsk_level INTEGER NOT NULL,
      lesson_number INTEGER NOT NULL,
      title_zh TEXT NOT NULL,
      title_en TEXT,
      title_vi TEXT,
      page_number TEXT,
      objectives_json TEXT DEFAULT '[]',
      dialogues_json TEXT DEFAULT '[]',
      grammar_json TEXT DEFAULT '[]',
      tongue_twister_json TEXT,
      cultural_bonus_json TEXT,
      exercises_json TEXT DEFAULT '[]',
      UNIQUE(hsk_level, lesson_number)
    );

    CREATE TABLE IF NOT EXISTS vocabulary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hsk_level INTEGER NOT NULL,
      stt INTEGER,
      primary_lesson INTEGER NOT NULL,
      lessons_json TEXT NOT NULL,
      hanzi TEXT NOT NULL,
      pinyin TEXT NOT NULL,
      han_viet TEXT NOT NULL,
      meaning_vi TEXT NOT NULL,
      radicals_raw TEXT,
      radicals_json TEXT DEFAULT '[]',
      mnemonic_raw TEXT,
      mnemonic_json TEXT DEFAULT '[]',
      examples_json TEXT NOT NULL DEFAULT '[]',
      book_page TEXT,
      category TEXT DEFAULT 'Từ vựng chính',
      UNIQUE(hsk_level, hanzi, pinyin)
    );

    CREATE TABLE IF NOT EXISTS characters (
      char TEXT PRIMARY KEY,
      han_viet TEXT,
      radicals_raw TEXT,
      components_json TEXT DEFAULT '[]',
      mnemonic TEXT,
      words_json TEXT DEFAULT '[]',
      hsk_level INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS srs_states (
      vocab_id INTEGER PRIMARY KEY,
      repetitions INTEGER DEFAULT 0,
      interval_days REAL DEFAULT 0,
      ease_factor REAL DEFAULT 2.5,
      lapses INTEGER DEFAULT 0,
      correct_count INTEGER DEFAULT 0,
      wrong_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'new',
      last_reviewed_at TEXT,
      next_review_at TEXT,
      FOREIGN KEY(vocab_id) REFERENCES vocabulary(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS error_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vocab_id INTEGER,
      character TEXT,
      hsk_level INTEGER DEFAULT 1,
      lesson_number INTEGER,
      exercise_type TEXT NOT NULL,
      error_category TEXT NOT NULL,
      prompt_text TEXT,
      user_answer TEXT,
      expected_answer TEXT,
      resolved INTEGER DEFAULT 0,
      resolve_streak INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS study_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL,
      hsk_level INTEGER DEFAULT 1,
      lesson_number INTEGER,
      total_questions INTEGER DEFAULT 0,
      correct_count INTEGER DEFAULT 0,
      duration_sec INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS video_playlists (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      channel TEXT,
      url TEXT NOT NULL,
      video_count INTEGER DEFAULT 0,
      synced_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS video_lectures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      playlist_id TEXT NOT NULL,
      video_id TEXT NOT NULL,
      position INTEGER NOT NULL,
      title TEXT NOT NULL,
      duration TEXT DEFAULT '',
      hsk_level INTEGER DEFAULT 1,
      lesson_number INTEGER,
      section_type TEXT NOT NULL DEFAULT 'lesson',
      part_label TEXT DEFAULT '',
      UNIQUE(playlist_id, video_id)
    );

    CREATE TABLE IF NOT EXISTS video_progress (
      video_id TEXT PRIMARY KEY,
      last_position_sec REAL DEFAULT 0,
      completed INTEGER DEFAULT 0,
      watch_count INTEGER DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS video_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id TEXT NOT NULL,
      timestamp_sec INTEGER DEFAULT 0,
      tag TEXT DEFAULT 'Chung',
      content TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_vocab_level_lesson ON vocabulary(hsk_level, primary_lesson);
    CREATE INDEX IF NOT EXISTS idx_errors_resolved ON error_logs(hsk_level, resolved, error_category);
    CREATE INDEX IF NOT EXISTS idx_errors_vocab ON error_logs(vocab_id, resolved);
    CREATE INDEX IF NOT EXISTS idx_srs_next ON srs_states(status, next_review_at);
    CREATE INDEX IF NOT EXISTS idx_lectures_level_lesson ON video_lectures(hsk_level, lesson_number, position);
    CREATE INDEX IF NOT EXISTS idx_video_notes_vid ON video_notes(video_id, timestamp_sec);
  `);

  const defaultLevels = [
    {
      level: 1,
      title: 'HSK 1 (3.0) · Sơ cấp 1',
      subtitle: 'Tập 1 · 15 bài · 300+ từ vựng cốt lõi',
      textbook_name: '新HSK教程 1 (New HSK Course 1, FLTRP 2026)',
      author: 'Quách Phong Lam (chủ biên) · Theo khung HSK 3.0',
    },
    {
      level: 2,
      title: 'HSK 2 (3.0) · Sơ cấp 2',
      subtitle: 'Cấp độ 2 · Mở rộng giao tiếp đời sống',
      textbook_name: 'Chưa nạp giáo trình (hỗ trợ Khương Lệ Bình / 新HSK教程 2)',
      author: 'Khương Lệ Bình / Hệ HSK 3.0',
    },
    {
      level: 3,
      title: 'HSK 3 (3.0) · Sơ cấp 3',
      subtitle: 'Cấp độ 3 · Giao tiếp thành thạo sơ cấp',
      textbook_name: 'Chưa nạp giáo trình (hỗ trợ Khương Lệ Bình / 新HSK教程 3)',
      author: 'Khương Lệ Bình / Hệ HSK 3.0',
    },
    {
      level: 4,
      title: 'HSK 4 (3.0) · Trung cấp 1',
      subtitle: 'Cấp độ 4 · Thảo luận chủ đề chuyên sâu',
      textbook_name: 'Chưa nạp giáo trình',
      author: 'Khương Lệ Bình / Hệ HSK 3.0',
    },
    {
      level: 5,
      title: 'HSK 5 (3.0) · Trung cấp 2',
      subtitle: 'Cấp độ 5 · Đọc hiểu báo chí & học thuật',
      textbook_name: 'Chưa nạp giáo trình',
      author: 'Khương Lệ Bình / Hệ HSK 3.0',
    },
    {
      level: 6,
      title: 'HSK 6 (3.0) · Trung cấp 3',
      subtitle: 'Cấp độ 6 · Diễn đạt tự nhiên & văn viết',
      textbook_name: 'Chưa nạp giáo trình',
      author: 'Khương Lệ Bình / Hệ HSK 3.0',
    },
  ];

  const insertLevel = db.prepare(`
    INSERT INTO hsk_levels (level, title, subtitle, textbook_name, author)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(level) DO NOTHING
  `);

  for (const lvl of defaultLevels) {
    insertLevel.run(lvl.level, lvl.title, lvl.subtitle, lvl.textbook_name, lvl.author);
  }

  const defaultSettings: Record<string, string> = {
    calligraphyFont: 'noto-sans',
    audioSpeed: '1.0',
    pureHanziMode: 'false',
    dailyGoal: '20',
    theme: 'dark',
  };

  const insertSetting = db.prepare(`
    INSERT INTO user_settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO NOTHING
  `);
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }
}

initSchema();

export function toPlain<T>(row: unknown): T {
  if (!row || typeof row !== 'object') return row as T;
  return { ...(row as Record<string, unknown>) } as T;
}

export function toPlainList<T>(rows: unknown[]): T[] {
  return rows.map((r) => toPlain<T>(r));
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
