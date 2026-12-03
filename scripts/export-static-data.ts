import fs from 'node:fs';
import path from 'node:path';
import { db, ROOT_DIR, safeJsonParse, toPlainList } from '../server/db.js';
import { seedAllResources } from '../server/importers/seedResources.js';

interface RawLevelRow {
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

interface RawLessonRow {
  id: number;
  hsk_level: number;
  lesson_number: number;
  title_zh: string;
  title_en: string;
  title_vi: string;
  page_number: string;
  objectives_json: string;
  dialogues_json: string;
  grammar_json: string;
  tongue_twister_json: string | null;
  cultural_bonus_json: string | null;
  exercises_json: string;
}

interface RawVocabRow {
  id: number;
  hsk_level: number;
  stt: number | null;
  primary_lesson: number;
  lessons_json: string;
  hanzi: string;
  pinyin: string;
  han_viet: string;
  meaning_vi: string;
  radicals_raw: string;
  radicals_json: string;
  mnemonic_raw: string;
  mnemonic_json: string;
  examples_json: string;
  book_page: string;
  category: string;
}

interface RawCharRow {
  char: string;
  han_viet: string;
  radicals_raw: string;
  components_json: string;
  mnemonic: string;
  words_json: string;
  hsk_level: number;
}

interface RawPlaylistRow {
  id: string;
  title: string;
  channel: string;
  url: string;
  video_count: number;
  synced_at: string;
}

interface RawLectureRow {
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
}

async function main() {
  const vocabCheck = db.prepare('SELECT COUNT(*) as c FROM vocabulary').get() as { c: number };
  if (!vocabCheck || vocabCheck.c === 0) {
    console.log('[export-static] DB trống — đang nạp tài nguyên từ resources/...');
    await seedAllResources();
  }

  const levels = toPlainList<RawLevelRow>(
    db.prepare('SELECT * FROM hsk_levels ORDER BY level ASC').all()
  );

  const lessons = toPlainList<RawLessonRow>(
    db.prepare('SELECT * FROM lessons ORDER BY hsk_level ASC, lesson_number ASC').all()
  ).map((row) => ({
    id: row.id,
    hsk_level: row.hsk_level,
    lesson_number: row.lesson_number,
    title_zh: row.title_zh,
    title_en: row.title_en || '',
    title_vi: row.title_vi || '',
    page_number: row.page_number || '',
    objectives: safeJsonParse(row.objectives_json, []),
    dialogues: safeJsonParse(row.dialogues_json, []),
    grammar: safeJsonParse(row.grammar_json, []),
    tongue_twister: safeJsonParse(row.tongue_twister_json, null),
    cultural_bonus: safeJsonParse(row.cultural_bonus_json, null),
    exercises: safeJsonParse(row.exercises_json, []),
  }));

  const vocabulary = toPlainList<RawVocabRow>(
    db.prepare('SELECT * FROM vocabulary ORDER BY hsk_level ASC, primary_lesson ASC, stt ASC, id ASC').all()
  ).map((row) => ({
    id: row.id,
    hsk_level: row.hsk_level,
    stt: row.stt,
    primary_lesson: row.primary_lesson,
    lessons: safeJsonParse<number[]>(row.lessons_json, [row.primary_lesson]),
    hanzi: row.hanzi,
    pinyin: row.pinyin,
    han_viet: row.han_viet || '',
    meaning_vi: row.meaning_vi || '',
    radicals_raw: row.radicals_raw || '',
    radicals: safeJsonParse(row.radicals_json, []),
    mnemonic_raw: row.mnemonic_raw || '',
    mnemonics: safeJsonParse(row.mnemonic_json, []),
    examples: safeJsonParse(row.examples_json, []),
    book_page: row.book_page || '',
    category: row.category || 'Từ vựng chính',
  }));

  const characters = toPlainList<RawCharRow>(
    db.prepare('SELECT * FROM characters ORDER BY hsk_level ASC, char ASC').all()
  ).map((row) => ({
    char: row.char,
    han_viet: row.han_viet || '',
    radicals_raw: row.radicals_raw || '',
    components: safeJsonParse(row.components_json, []),
    mnemonic: row.mnemonic || '',
    words: safeJsonParse<string[]>(row.words_json, []),
    hsk_level: row.hsk_level || 1,
  }));

  const playlists = toPlainList<RawPlaylistRow>(
    db.prepare('SELECT * FROM video_playlists ORDER BY synced_at DESC').all()
  );

  const lectures = toPlainList<RawLectureRow>(
    db.prepare('SELECT * FROM video_lectures ORDER BY position ASC').all()
  );

  const outDir = path.join(ROOT_DIR, 'client', 'public', 'data');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'static-db.json');

  const payload = {
    generatedAt: new Date().toISOString(),
    levels,
    lessons,
    vocabulary,
    characters,
    playlists,
    lectures,
  };

  fs.writeFileSync(outPath, JSON.stringify(payload), 'utf-8');
  const sizeKb = Math.round(fs.statSync(outPath).size / 1024);
  console.log(
    `[export-static] Đã xuất ${outPath} (${sizeKb} KB): ${levels.length} cấp độ, ${lessons.length} bài, ${vocabulary.length} từ, ${characters.length} chữ Hán, ${lectures.length} video.`
  );
}

main().catch((err) => {
  console.error('[export-static] Lỗi:', err);
  process.exit(1);
});
