import { db, safeJsonParse, toPlain, toPlainList } from '../db.js';
import type { ErrorCategory, SrsStatus, VocabRecord } from '../types.js';
import { logError, recordRemediationSuccess } from './errorService.js';

interface SrsRow {
  vocab_id: number;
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

export function computeNextSrs(
  current: SrsRow,
  rating: 1 | 2 | 3 | 4
): {
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  lapses: number;
  correct_count: number;
  wrong_count: number;
  status: SrsStatus;
  nextReviewSqlModifier: string;
} {
  let { repetitions, interval_days, ease_factor, lapses, correct_count, wrong_count } = current;

  if (rating === 1) {
    // Again: reset streak, resurface within 10 minutes
    repetitions = 0;
    interval_days = 0.01;
    lapses += 1;
    wrong_count += 1;
    ease_factor = Math.max(1.3, Number((ease_factor - 0.2).toFixed(2)));
  } else {
    correct_count += 1;
    if (rating === 2) {
      // Hard
      interval_days = repetitions === 0 ? 0.5 : Math.max(1, Number((interval_days * 1.2).toFixed(1)));
      repetitions += 1;
      ease_factor = Math.max(1.3, Number((ease_factor - 0.15).toFixed(2)));
    } else if (rating === 3) {
      // Good: Nation (2022) expanded spacing steps 1 -> 3 -> 7 -> 14 -> SM-2
      if (repetitions === 0) interval_days = 1;
      else if (repetitions === 1) interval_days = 3;
      else if (repetitions === 2) interval_days = 7;
      else if (repetitions === 3) interval_days = 14;
      else interval_days = Math.max(14, Math.round(interval_days * ease_factor));
      repetitions += 1;
    } else {
      // Easy
      if (repetitions === 0) interval_days = 4;
      else interval_days = Math.max(4, Math.round(interval_days * ease_factor * 1.3));
      repetitions += 1;
      ease_factor = Math.min(3.0, Number((ease_factor + 0.15).toFixed(2)));
    }
  }

  const totalAttempts = correct_count + wrong_count;
  const errorRate = totalAttempts > 0 ? wrong_count / totalAttempts : 0;

  let status: SrsStatus = 'learning';
  if (lapses >= 3 || (wrong_count >= 3 && errorRate >= 0.4)) {
    status = 'leech';
  } else if (interval_days >= 14) {
    status = 'mastered';
  } else if (interval_days >= 3) {
    status = 'review';
  } else {
    status = 'learning';
  }

  const minutes = Math.max(5, Math.round(interval_days * 24 * 60));
  const nextReviewSqlModifier = `+${minutes} minutes`;

  return {
    repetitions,
    interval_days,
    ease_factor,
    lapses,
    correct_count,
    wrong_count,
    status,
    nextReviewSqlModifier,
  };
}

export function reviewVocabSrs(
  vocabId: number,
  rating: 1 | 2 | 3 | 4,
  options?: { exerciseType?: string; errorCategory?: ErrorCategory; promptText?: string }
) {
  db.prepare(`INSERT INTO srs_states (vocab_id) VALUES (?) ON CONFLICT(vocab_id) DO NOTHING`).run(
    vocabId
  );

  const row = toPlain<SrsRow>(
    db.prepare('SELECT * FROM srs_states WHERE vocab_id = ?').get(vocabId)
  );

  const next = computeNextSrs(row, rating);

  db.prepare(`
    UPDATE srs_states
    SET repetitions = ?,
        interval_days = ?,
        ease_factor = ?,
        lapses = ?,
        correct_count = ?,
        wrong_count = ?,
        status = ?,
        last_reviewed_at = datetime('now'),
        next_review_at = datetime('now', ?)
    WHERE vocab_id = ?
  `).run(
    next.repetitions,
    next.interval_days,
    next.ease_factor,
    next.lapses,
    next.correct_count,
    next.wrong_count,
    next.status,
    next.nextReviewSqlModifier,
    vocabId
  );

  const vocab = toPlain<{
    id: number;
    hsk_level: number;
    primary_lesson: number;
    hanzi: string;
    meaning_vi: string;
  }>(db.prepare('SELECT id, hsk_level, primary_lesson, hanzi, meaning_vi FROM vocabulary WHERE id = ?').get(vocabId));

  if (rating === 1 && vocab) {
    logError({
      vocabId,
      character: [...vocab.hanzi][0] || '',
      hskLevel: vocab.hsk_level,
      lessonNumber: vocab.primary_lesson,
      exerciseType: options?.exerciseType || 'flashcard_recall',
      errorCategory: options?.errorCategory || 'meaning_confusion',
      promptText: options?.promptText || vocab.hanzi,
      userAnswer: 'Quên (Again)',
      expectedAnswer: vocab.meaning_vi,
      skipSrsPenalty: true,
    });
  } else if (rating >= 3) {
    recordRemediationSuccess(vocabId);
  }

  return toPlain<SrsRow>(db.prepare('SELECT * FROM srs_states WHERE vocab_id = ?').get(vocabId));
}

export function previewIntervals(current?: {
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  lapses: number;
  correct_count: number;
  wrong_count: number;
  status: SrsStatus;
}) {
  const base: SrsRow = {
    vocab_id: 0,
    repetitions: current?.repetitions ?? 0,
    interval_days: current?.interval_days ?? 0,
    ease_factor: current?.ease_factor ?? 2.5,
    lapses: current?.lapses ?? 0,
    correct_count: current?.correct_count ?? 0,
    wrong_count: current?.wrong_count ?? 0,
    status: current?.status ?? 'new',
    last_reviewed_at: null,
    next_review_at: null,
  };

  const formatDays = (d: number) => {
    if (d < 0.05) return '15 phút';
    if (d < 1) return `${Math.round(d * 24)} giờ`;
    return `${Math.round(d)} ngày`;
  };

  return {
    1: formatDays(computeNextSrs(base, 1).interval_days),
    2: formatDays(computeNextSrs(base, 2).interval_days),
    3: formatDays(computeNextSrs(base, 3).interval_days),
    4: formatDays(computeNextSrs(base, 4).interval_days),
  };
}

export function getSrsQueue(hskLevel = 1, lessonNumber?: number, limit = 30): VocabRecord[] {
  const params: Array<number | string> = [hskLevel];
  let lessonFilter = '';
  if (lessonNumber) {
    lessonFilter = `AND (v.primary_lesson = ? OR v.lessons_json LIKE ?)`;
    params.push(lessonNumber, `%${lessonNumber}%`);
  }
  params.push(limit);

  const rows = toPlainList<Record<string, unknown>>(
    db
      .prepare(`
      SELECT v.*,
             s.repetitions, s.interval_days, s.ease_factor, s.lapses,
             s.correct_count, s.wrong_count, s.status, s.last_reviewed_at, s.next_review_at,
             COALESCE((SELECT COUNT(*) FROM error_logs e WHERE e.vocab_id = v.id AND e.resolved = 0), 0) AS unresolved_errors
      FROM vocabulary v
      LEFT JOIN srs_states s ON s.vocab_id = v.id
      WHERE v.hsk_level = ?
      ${lessonFilter}
      ORDER BY
        CASE
          WHEN s.next_review_at IS NOT NULL AND s.next_review_at <= datetime('now') THEN 0
          WHEN s.status = 'leech' THEN 1
          WHEN s.status = 'learning' THEN 2
          WHEN s.status IS NULL OR s.status = 'new' THEN 3
          ELSE 4
        END ASC,
        unresolved_errors DESC,
        v.primary_lesson ASC,
        v.stt ASC
      LIMIT ?
    `)
      .all(...params)
  );

  return rows.map((r) => ({
    id: Number(r.id),
    hsk_level: Number(r.hsk_level),
    stt: r.stt ? Number(r.stt) : null,
    primary_lesson: Number(r.primary_lesson),
    lessons: safeJsonParse<number[]>(String(r.lessons_json || '[]'), [Number(r.primary_lesson)]),
    hanzi: String(r.hanzi),
    pinyin: String(r.pinyin),
    han_viet: String(r.han_viet),
    meaning_vi: String(r.meaning_vi),
    radicals_raw: String(r.radicals_raw || ''),
    radicals: safeJsonParse(String(r.radicals_json || '[]'), []),
    mnemonic_raw: String(r.mnemonic_raw || ''),
    mnemonics: safeJsonParse(String(r.mnemonic_json || '[]'), []),
    examples: safeJsonParse(String(r.examples_json || '[]'), []),
    book_page: String(r.book_page || ''),
    category: String(r.category || 'Từ vựng chính'),
    srs: {
      repetitions: Number(r.repetitions ?? 0),
      interval_days: Number(r.interval_days ?? 0),
      ease_factor: Number(r.ease_factor ?? 2.5),
      lapses: Number(r.lapses ?? 0),
      correct_count: Number(r.correct_count ?? 0),
      wrong_count: Number(r.wrong_count ?? 0),
      status: (r.status as SrsStatus) || 'new',
      last_reviewed_at: (r.last_reviewed_at as string) || null,
      next_review_at: (r.next_review_at as string) || null,
    },
    unresolved_errors: Number(r.unresolved_errors ?? 0),
  }));
}

export function getSrsStats(hskLevel = 1) {
  const statusRows = toPlainList<{ status: string; cnt: number }>(
    db
      .prepare(`
      SELECT COALESCE(s.status, 'new') AS status, COUNT(*) AS cnt
      FROM vocabulary v
      LEFT JOIN srs_states s ON s.vocab_id = v.id
      WHERE v.hsk_level = ?
      GROUP BY COALESCE(s.status, 'new')
    `)
      .all(hskLevel)
  );

  const counts: Record<SrsStatus, number> = {
    new: 0,
    learning: 0,
    review: 0,
    mastered: 0,
    leech: 0,
  };
  for (const r of statusRows) {
    if (r.status in counts) {
      counts[r.status as SrsStatus] = r.cnt;
    }
  }

  const dueRow = toPlain<{ cnt: number }>(
    db
      .prepare(`
      SELECT COUNT(*) AS cnt
      FROM vocabulary v
      JOIN srs_states s ON s.vocab_id = v.id
      WHERE v.hsk_level = ?
        AND s.next_review_at IS NOT NULL
        AND s.next_review_at <= datetime('now')
    `)
      .get(hskLevel)
  );

  const todayRow = toPlain<{ cnt: number }>(
    db
      .prepare(`
      SELECT COUNT(*) AS cnt
      FROM vocabulary v
      JOIN srs_states s ON s.vocab_id = v.id
      WHERE v.hsk_level = ?
        AND date(s.last_reviewed_at) = date('now')
    `)
      .get(hskLevel)
  );

  const dayRows = toPlainList<{ day: string }>(
    db
      .prepare(`
      SELECT DISTINCT date(ts) AS day FROM (
        SELECT last_reviewed_at AS ts FROM srs_states WHERE last_reviewed_at IS NOT NULL
        UNION ALL
        SELECT created_at AS ts FROM study_sessions
      )
      ORDER BY day DESC
      LIMIT 60
    `)
      .all()
  );

  let streakDays = 0;
  if (dayRows.length > 0) {
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    let expected = dayRows[0].day === today ? today : dayRows[0].day === yesterday ? yesterday : '';
    if (expected) {
      for (const d of dayRows) {
        if (d.day === expected) {
          streakDays++;
          const prev = new Date(new Date(expected).getTime() - 86400000);
          expected = prev.toISOString().slice(0, 10);
        } else {
          break;
        }
      }
    }
  }

  const total = counts.new + counts.learning + counts.review + counts.mastered + counts.leech;

  return {
    total,
    counts,
    dueNow: dueRow?.cnt ?? 0,
    reviewedToday: todayRow?.cnt ?? 0,
    streakDays,
  };
}
