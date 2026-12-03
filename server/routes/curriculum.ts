import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { db, ROOT_DIR, safeJsonParse, toPlain, toPlainList } from '../db.js';
import type { SrsStatus } from '../types.js';

const router = Router();

router.get('/levels', (_req, res) => {
  const levels = toPlainList<Record<string, unknown>>(
    db.prepare('SELECT * FROM hsk_levels ORDER BY level ASC').all()
  );
  res.json({ levels });
});

router.get('/levels/:level/lessons', (req, res) => {
  const level = parseInt(req.params.level, 10) || 1;
  const lessons = toPlainList<Record<string, unknown>>(
    db
      .prepare(`
      SELECT l.id, l.hsk_level, l.lesson_number, l.title_zh, l.title_en, l.title_vi,
             l.page_number, l.objectives_json, l.grammar_json,
             l.tongue_twister_json, l.cultural_bonus_json,
             COUNT(v.id) AS vocab_count,
             SUM(CASE WHEN s.status IN ('learning','review','mastered','leech') THEN 1 ELSE 0 END) AS studied_count,
             SUM(CASE WHEN s.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_count,
             COALESCE((
               SELECT COUNT(*) FROM error_logs e
               WHERE e.hsk_level = l.hsk_level AND e.lesson_number = l.lesson_number AND e.resolved = 0
             ), 0) AS open_errors
      FROM lessons l
      LEFT JOIN vocabulary v ON v.hsk_level = l.hsk_level AND v.primary_lesson = l.lesson_number
      LEFT JOIN srs_states s ON s.vocab_id = v.id
      WHERE l.hsk_level = ?
      GROUP BY l.id
      ORDER BY l.lesson_number ASC
    `)
      .all(level)
  );

  const formatted = lessons.map((l) => {
    const objectives = safeJsonParse<Array<{ zh: string; en: string }>>(
      String(l.objectives_json || '[]'),
      []
    );
    const grammar = safeJsonParse<Array<{ index: number; title: string }>>(
      String(l.grammar_json || '[]'),
      []
    );
    return {
      id: l.id,
      hsk_level: l.hsk_level,
      lesson_number: l.lesson_number,
      title_zh: l.title_zh,
      title_en: l.title_en,
      title_vi: l.title_vi,
      page_number: l.page_number,
      objectives,
      grammar_count: grammar.length,
      has_tongue_twister: Boolean(l.tongue_twister_json),
      has_cultural_bonus: Boolean(l.cultural_bonus_json),
      vocab_count: Number(l.vocab_count ?? 0),
      studied_count: Number(l.studied_count ?? 0),
      mastered_count: Number(l.mastered_count ?? 0),
      open_errors: Number(l.open_errors ?? 0),
    };
  });

  res.json({ lessons: formatted });
});

router.get('/levels/:level/lessons/:lessonNum', (req, res) => {
  const level = parseInt(req.params.level, 10) || 1;
  const lessonNum = parseInt(req.params.lessonNum, 10) || 1;

  const row = toPlain<Record<string, unknown>>(
    db
      .prepare('SELECT * FROM lessons WHERE hsk_level = ? AND lesson_number = ?')
      .get(level, lessonNum)
  );

  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy bài học' });
    return;
  }

  const vocabRows = toPlainList<Record<string, unknown>>(
    db
      .prepare(`
      SELECT v.*,
             s.repetitions, s.interval_days, s.ease_factor, s.lapses,
             s.correct_count, s.wrong_count, s.status, s.last_reviewed_at, s.next_review_at
      FROM vocabulary v
      LEFT JOIN srs_states s ON s.vocab_id = v.id
      WHERE v.hsk_level = ? AND (v.primary_lesson = ? OR v.lessons_json LIKE ?)
      ORDER BY v.primary_lesson = ? DESC, v.stt ASC
    `)
      .all(level, lessonNum, `%${lessonNum}%`, lessonNum)
  );

  const vocab = vocabRows.filter((v) => {
    const arr = safeJsonParse<number[]>(String(v.lessons_json || '[]'), [Number(v.primary_lesson)]);
    return arr.includes(lessonNum);
  });

  res.json({
    lesson: {
      id: row.id,
      hsk_level: row.hsk_level,
      lesson_number: row.lesson_number,
      title_zh: row.title_zh,
      title_en: row.title_en,
      title_vi: row.title_vi,
      page_number: row.page_number,
      objectives: safeJsonParse(String(row.objectives_json || '[]'), []),
      dialogues: safeJsonParse(String(row.dialogues_json || '[]'), []),
      grammar: safeJsonParse(String(row.grammar_json || '[]'), []),
      tongue_twister: safeJsonParse(row.tongue_twister_json as string, null),
      cultural_bonus: safeJsonParse(row.cultural_bonus_json as string, null),
      exercises: safeJsonParse(String(row.exercises_json || '[]'), []),
    },
    vocabulary: vocab.map((v) => ({
      id: Number(v.id),
      hsk_level: Number(v.hsk_level),
      stt: v.stt ? Number(v.stt) : null,
      primary_lesson: Number(v.primary_lesson),
      lessons: safeJsonParse<number[]>(String(v.lessons_json || '[]'), []),
      hanzi: String(v.hanzi),
      pinyin: String(v.pinyin),
      han_viet: String(v.han_viet),
      meaning_vi: String(v.meaning_vi),
      radicals_raw: String(v.radicals_raw || ''),
      radicals: safeJsonParse(String(v.radicals_json || '[]'), []),
      mnemonic_raw: String(v.mnemonic_raw || ''),
      mnemonics: safeJsonParse(String(v.mnemonic_json || '[]'), []),
      examples: safeJsonParse(String(v.examples_json || '[]'), []),
      book_page: String(v.book_page || ''),
      category: String(v.category || 'Từ vựng chính'),
      srs: {
        repetitions: Number(v.repetitions ?? 0),
        interval_days: Number(v.interval_days ?? 0),
        ease_factor: Number(v.ease_factor ?? 2.5),
        lapses: Number(v.lapses ?? 0),
        correct_count: Number(v.correct_count ?? 0),
        wrong_count: Number(v.wrong_count ?? 0),
        status: (v.status as SrsStatus) || 'new',
        last_reviewed_at: (v.last_reviewed_at as string) || null,
        next_review_at: (v.next_review_at as string) || null,
      },
    })),
  });
});

router.get('/vocab', (req, res) => {
  const level = parseInt(String(req.query.level || '1'), 10);
  const lesson = req.query.lesson ? parseInt(String(req.query.lesson), 10) : null;
  const category = req.query.category ? String(req.query.category) : null;
  const status = req.query.status ? String(req.query.status) : null;
  const search = req.query.search ? String(req.query.search).trim() : '';
  const dueOnly = req.query.dueOnly === 'true';

  const clauses: string[] = ['v.hsk_level = ?'];
  const params: Array<string | number> = [level];

  if (category && category !== 'all') {
    clauses.push('v.category = ?');
    params.push(category);
  }

  if (status && status !== 'all') {
    if (status === 'new') {
      clauses.push("(s.status IS NULL OR s.status = 'new')");
    } else {
      clauses.push('s.status = ?');
      params.push(status);
    }
  }

  if (dueOnly) {
    clauses.push("s.next_review_at IS NOT NULL AND s.next_review_at <= datetime('now')");
  }

  if (search) {
    clauses.push('(v.hanzi LIKE ? OR v.pinyin LIKE ? OR v.han_viet LIKE ? OR v.meaning_vi LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const rows = toPlainList<Record<string, unknown>>(
    db
      .prepare(`
      SELECT v.*,
             s.repetitions, s.interval_days, s.ease_factor, s.lapses,
             s.correct_count, s.wrong_count, s.status, s.last_reviewed_at, s.next_review_at,
             COALESCE((SELECT COUNT(*) FROM error_logs e WHERE e.vocab_id = v.id AND e.resolved = 0), 0) AS unresolved_errors
      FROM vocabulary v
      LEFT JOIN srs_states s ON s.vocab_id = v.id
      WHERE ${clauses.join(' AND ')}
      ORDER BY v.primary_lesson ASC, v.stt ASC, v.id ASC
    `)
      .all(...params)
  );

  const items = rows
    .map((v) => ({
      id: Number(v.id),
      hsk_level: Number(v.hsk_level),
      stt: v.stt ? Number(v.stt) : null,
      primary_lesson: Number(v.primary_lesson),
      lessons: safeJsonParse<number[]>(String(v.lessons_json || '[]'), [Number(v.primary_lesson)]),
      hanzi: String(v.hanzi),
      pinyin: String(v.pinyin),
      han_viet: String(v.han_viet),
      meaning_vi: String(v.meaning_vi),
      radicals_raw: String(v.radicals_raw || ''),
      radicals: safeJsonParse(String(v.radicals_json || '[]'), []),
      mnemonic_raw: String(v.mnemonic_raw || ''),
      mnemonics: safeJsonParse(String(v.mnemonic_json || '[]'), []),
      examples: safeJsonParse(String(v.examples_json || '[]'), []),
      book_page: String(v.book_page || ''),
      category: String(v.category || 'Từ vựng chính'),
      srs: {
        repetitions: Number(v.repetitions ?? 0),
        interval_days: Number(v.interval_days ?? 0),
        ease_factor: Number(v.ease_factor ?? 2.5),
        lapses: Number(v.lapses ?? 0),
        correct_count: Number(v.correct_count ?? 0),
        wrong_count: Number(v.wrong_count ?? 0),
        status: (v.status as SrsStatus) || 'new',
        last_reviewed_at: (v.last_reviewed_at as string) || null,
        next_review_at: (v.next_review_at as string) || null,
      },
      unresolved_errors: Number(v.unresolved_errors ?? 0),
    }))
    .filter((item) => (!lesson ? true : item.lessons.includes(lesson)));

  res.json({ total: items.length, items });
});

router.get('/characters', (req, res) => {
  const level = parseInt(String(req.query.level || '1'), 10);
  const search = req.query.search ? String(req.query.search).trim() : '';

  const rows = toPlainList<Record<string, unknown>>(
    search
      ? db
          .prepare(
            'SELECT * FROM characters WHERE hsk_level <= ? AND (char LIKE ? OR han_viet LIKE ? OR radicals_raw LIKE ?) ORDER BY rowid ASC'
          )
          .all(level, `%${search}%`, `%${search}%`, `%${search}%`)
      : db.prepare('SELECT * FROM characters WHERE hsk_level <= ? ORDER BY rowid ASC').all(level)
  );

  res.json({
    total: rows.length,
    items: rows.map((r) => ({
      char: r.char,
      han_viet: r.han_viet,
      radicals_raw: r.radicals_raw,
      components: safeJsonParse(String(r.components_json || '[]'), []),
      mnemonic: r.mnemonic,
      words: safeJsonParse<string[]>(String(r.words_json || '[]'), []),
      hsk_level: r.hsk_level,
    })),
  });
});

router.get('/characters/:char', (req, res) => {
  const ch = req.params.char;
  const row = toPlain<Record<string, unknown>>(
    db.prepare('SELECT * FROM characters WHERE char = ?').get(ch)
  );
  const relatedVocab = toPlainList<Record<string, unknown>>(
    db
      .prepare('SELECT id, hanzi, pinyin, han_viet, meaning_vi, primary_lesson FROM vocabulary WHERE hanzi LIKE ? ORDER BY primary_lesson ASC')
      .all(`%${ch}%`)
  );

  res.json({
    character: row
      ? {
          char: row.char,
          han_viet: row.han_viet,
          radicals_raw: row.radicals_raw,
          components: safeJsonParse(String(row.components_json || '[]'), []),
          mnemonic: row.mnemonic,
          words: safeJsonParse<string[]>(String(row.words_json || '[]'), []),
        }
      : null,
    relatedVocab,
  });
});

router.get('/hanzi-data/:char', (req, res) => {
  const rawChar = decodeURIComponent(req.params.char).trim();
  const singleChar = Array.from(rawChar).find((c) => /[\u4e00-\u9fff]/.test(c));
  if (!singleChar) {
    res.status(400).json({ error: 'Invalid character' });
    return;
  }

  const filePath = path.join(ROOT_DIR, 'node_modules', 'hanzi-writer-data', `${singleChar}.json`);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: `Stroke data not found for ${singleChar}` });
    return;
  }

  const json = fs.readFileSync(filePath, 'utf-8');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(json);
});

export default router;
