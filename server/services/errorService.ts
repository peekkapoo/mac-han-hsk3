import { db, toPlain, toPlainList } from '../db.js';
import type { ErrorCategory } from '../types.js';

export const ERROR_CATEGORY_META: Record<
  ErrorCategory,
  {
    label: string;
    description: string;
    slaPrinciple: string;
    recommendation: string;
    color: string;
  }
> = {
  tone_error: {
    label: 'Nhầm thanh điệu',
    description: 'Đúng âm tiết nhưng sai dấu thanh (ví dụ thanh 2 vs thanh 3)',
    slaPrinciple: 'Sun (2006) · Ngữ âm siêu đoạn tính',
    recommendation:
      'Ưu tiên luyện "Nghe & Phân biệt thanh điệu" kết hợp Shadowing biểu đồ cao độ 4 thanh.',
    color: '#38BDF8',
  },
  pinyin_initial_final: {
    label: 'Nhầm thanh mẫu / vận mẫu',
    description: 'Nhầm phụ âm bật hơi/không bật hơi hoặc cặp âm gần nhau (z/zh, j/zh, an/ang)',
    slaPrinciple: 'Kadota (2019) · Nhận thức âm vị L2',
    recommendation:
      'Mở tab "Ngữ âm & IPA" → "Khẩu Hình Miệng" và làm bài tập cặp tối thiểu (Minimal Pairs).',
    color: '#0EA5E9',
  },
  orthographic_confusion: {
    label: 'Nhầm mặt chữ / bộ thủ',
    description: 'Nhầm các chữ hình thể gần giống nhau (买/卖, 大/太, 午/牛)',
    slaPrinciple: 'Dehaene (2009) · Giải mã hình vị chữ viết',
    recommendation:
      'Bật "Chế độ Thuần Hán Tự" khi ôn Flashcard và luyện bài tập "Nhận diện bộ thủ & chữ dễ nhầm".',
    color: '#6366F1',
  },
  meaning_confusion: {
    label: 'Nhầm nghĩa từ / Hán Việt',
    description: 'Chưa gắn kết chắc chắn giữa mặt chữ Hán và nghĩa tiếng Việt',
    slaPrinciple: 'Nation (2022) · Truy hồi 2 chiều (Retrieval)',
    recommendation:
      'Ôn lại câu chuyện liên kết bộ thủ trên Flashcard và luyện truy hồi 2 chiều Việt → Hán.',
    color: '#2563EB',
  },
  usage_context: {
    label: 'Nhầm ngữ cảnh / cách dùng',
    description: 'Dùng sai vị trí từ loại, lượng từ hoặc cấu trúc câu',
    slaPrinciple: 'Nation (2022) · 4 Strands — Language-focused & Use',
    recommendation:
      'Làm bài tập "Điền khuyết ngữ cảnh" và đọc lại hội thoại tình huống trong Bài học Giáo trình.',
    color: '#14B8A6',
  },
  stroke_order: {
    label: 'Sai thứ tự nét viết',
    description: 'Viết sai quy tắc bút thuận (ngang trước sổ sau, trên trước dưới sau)',
    slaPrinciple: 'Vận động hình vị · Trí nhớ cơ bắp (Motor-orthographic)',
    recommendation:
      'Dùng khung "Tập viết thử" trên Flashcard và luyện chế độ "Tập viết Bút thuận".',
    color: '#64748B',
  },
};

export interface LogErrorInput {
  vocabId?: number | null;
  character?: string | null;
  hskLevel?: number;
  lessonNumber?: number | null;
  exerciseType: string;
  errorCategory: ErrorCategory;
  promptText?: string;
  userAnswer?: string;
  expectedAnswer?: string;
  skipSrsPenalty?: boolean;
}

export function logError(input: LogErrorInput) {
  const result = db
    .prepare(`
    INSERT INTO error_logs (
      vocab_id, character, hsk_level, lesson_number, exercise_type,
      error_category, prompt_text, user_answer, expected_answer
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
    .run(
      input.vocabId ?? null,
      input.character ?? null,
      input.hskLevel ?? 1,
      input.lessonNumber ?? null,
      input.exerciseType,
      input.errorCategory,
      input.promptText ?? '',
      input.userAnswer ?? '',
      input.expectedAnswer ?? ''
    );

  // Also bump SRS wrong_count and schedule immediate re-review unless handled by reviewVocabSrs
  if (input.vocabId && !input.skipSrsPenalty) {
    db.prepare(`INSERT INTO srs_states (vocab_id) VALUES (?) ON CONFLICT(vocab_id) DO NOTHING`).run(
      input.vocabId
    );
    db.prepare(`
      UPDATE srs_states
      SET wrong_count = wrong_count + 1,
          lapses = lapses + 1,
          repetitions = 0,
          interval_days = 0.01,
          status = CASE WHEN lapses + 1 >= 3 THEN 'leech' ELSE 'learning' END,
          next_review_at = datetime('now'),
          last_reviewed_at = datetime('now')
      WHERE vocab_id = ?
    `).run(input.vocabId);
  }

  return Number(result.lastInsertRowid);
}

export function recordRemediationSuccess(vocabId: number, errorCategory?: ErrorCategory) {
  if (!vocabId) return;
  if (errorCategory) {
    db.prepare(`
      UPDATE error_logs
      SET resolve_streak = resolve_streak + 1,
          resolved = CASE WHEN resolve_streak + 1 >= 2 THEN 1 ELSE 0 END,
          resolved_at = CASE WHEN resolve_streak + 1 >= 2 THEN datetime('now') ELSE resolved_at END
      WHERE vocab_id = ? AND error_category = ? AND resolved = 0
    `).run(vocabId, errorCategory);
  } else {
    db.prepare(`
      UPDATE error_logs
      SET resolve_streak = resolve_streak + 1,
          resolved = CASE WHEN resolve_streak + 1 >= 2 THEN 1 ELSE 0 END,
          resolved_at = CASE WHEN resolve_streak + 1 >= 2 THEN datetime('now') ELSE resolved_at END
      WHERE vocab_id = ? AND resolved = 0
    `).run(vocabId);
  }
}

export function markErrorResolved(errorId: number, resolved = true) {
  db.prepare(`
    UPDATE error_logs
    SET resolved = ?,
        resolved_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END
    WHERE id = ?
  `).run(resolved ? 1 : 0, resolved ? 1 : 0, errorId);
}

export function getErrorLogs(params: {
  hskLevel?: number;
  category?: string;
  lesson?: number;
  resolved?: '0' | '1' | 'all';
  limit?: number;
}) {
  const clauses: string[] = ['e.hsk_level = ?'];
  const values: Array<string | number> = [params.hskLevel ?? 1];

  if (params.category && params.category !== 'all') {
    clauses.push('e.error_category = ?');
    values.push(params.category);
  }
  if (params.lesson) {
    clauses.push('e.lesson_number = ?');
    values.push(params.lesson);
  }
  if (params.resolved === '0' || params.resolved === '1') {
    clauses.push('e.resolved = ?');
    values.push(Number(params.resolved));
  }
  values.push(params.limit ?? 100);

  return toPlainList<Record<string, unknown>>(
    db
      .prepare(`
      SELECT e.*, v.hanzi, v.pinyin, v.han_viet, v.meaning_vi
      FROM error_logs e
      LEFT JOIN vocabulary v ON v.id = e.vocab_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY e.resolved ASC, e.created_at DESC, e.id DESC
      LIMIT ?
    `)
      .all(...values)
  );
}

export function getErrorAnalytics(hskLevel = 1) {
  const summaryRow = toPlain<{
    total: number;
    unresolved: number;
    resolved: number;
  }>(
    db
      .prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN resolved = 0 THEN 1 ELSE 0 END) AS unresolved,
        SUM(CASE WHEN resolved = 1 THEN 1 ELSE 0 END) AS resolved
      FROM error_logs
      WHERE hsk_level = ?
    `)
      .get(hskLevel)
  );

  const leechRow = toPlain<{ cnt: number }>(
    db
      .prepare(`
      SELECT COUNT(*) AS cnt
      FROM vocabulary v
      JOIN srs_states s ON s.vocab_id = v.id
      WHERE v.hsk_level = ? AND s.status = 'leech'
    `)
      .get(hskLevel)
  );

  const dueRow = toPlain<{ cnt: number }>(
    db
      .prepare(`
      SELECT COUNT(*) AS cnt
      FROM vocabulary v
      JOIN srs_states s ON s.vocab_id = v.id
      WHERE v.hsk_level = ? AND s.next_review_at IS NOT NULL AND s.next_review_at <= datetime('now')
    `)
      .get(hskLevel)
  );

  const rawByCat = toPlainList<{
    error_category: ErrorCategory;
    total: number;
    unresolved: number;
  }>(
    db
      .prepare(`
      SELECT error_category,
             COUNT(*) AS total,
             SUM(CASE WHEN resolved = 0 THEN 1 ELSE 0 END) AS unresolved
      FROM error_logs
      WHERE hsk_level = ?
      GROUP BY error_category
    `)
      .all(hskLevel)
  );

  const catMap = new Map(rawByCat.map((r) => [r.error_category, r]));
  const totalErrors = summaryRow?.total ?? 0;

  const byCategory = (Object.keys(ERROR_CATEGORY_META) as ErrorCategory[])
    .map((key) => {
      const hit = catMap.get(key);
      const meta = ERROR_CATEGORY_META[key];
      const count = hit?.total ?? 0;
      const unresolved = hit?.unresolved ?? 0;
      return {
        category: key,
        label: meta.label,
        description: meta.description,
        slaPrinciple: meta.slaPrinciple,
        recommendation: meta.recommendation,
        color: meta.color,
        count,
        unresolved,
        percentage: totalErrors > 0 ? Math.round((count / totalErrors) * 100) : 0,
      };
    })
    .sort((a, b) => b.count - a.count);

  const topCategory = byCategory[0];
  const diagnosis =
    totalErrors === 0
      ? 'Bạn chưa có lỗi sai nào được ghi nhận. Hãy bắt đầu làm bài tập hoặc Flashcard để hệ thống theo dõi điểm yếu và tạo lộ trình nhắc nhở cá nhân hóa.'
      : `Điểm yếu nổi bật nhất hiện tại là "${topCategory.label}" (${topCategory.count} lần, chiếm ${topCategory.percentage}%). ${topCategory.recommendation}`;

  const topHardWords = toPlainList<Record<string, unknown>>(
    db
      .prepare(`
      SELECT v.id AS vocab_id, v.hanzi, v.pinyin, v.han_viet, v.meaning_vi, v.primary_lesson,
             COALESCE(s.correct_count, 0) AS correct_count,
             COALESCE(s.wrong_count, 0) AS wrong_count,
             COALESCE(s.lapses, 0) AS lapses,
             COALESCE(s.status, 'new') AS srs_status,
             COUNT(e.id) AS total_errors,
             SUM(CASE WHEN e.resolved = 0 THEN 1 ELSE 0 END) AS unresolved_errors,
             MAX(e.error_category) AS latest_category
      FROM error_logs e
      JOIN vocabulary v ON v.id = e.vocab_id
      LEFT JOIN srs_states s ON s.vocab_id = v.id
      WHERE e.hsk_level = ?
      GROUP BY v.id
      ORDER BY unresolved_errors DESC, total_errors DESC
      LIMIT 15
    `)
      .all(hskLevel)
  ).map((row) => {
    const corr = Number(row.correct_count || 0);
    const wr = Number(row.wrong_count || 0);
    const accuracy = corr + wr > 0 ? Math.round((corr / (corr + wr)) * 100) : 0;
    const cat = row.latest_category as ErrorCategory;
    return {
      ...row,
      accuracy,
      categoryLabel: ERROR_CATEGORY_META[cat]?.label || cat,
    };
  });

  const confusionPairs = toPlainList<Record<string, unknown>>(
    db
      .prepare(`
      SELECT expected_answer, user_answer, error_category, COUNT(*) AS count,
             MAX(created_at) AS last_seen
      FROM error_logs
      WHERE hsk_level = ?
        AND user_answer != ''
        AND expected_answer != ''
        AND user_answer != expected_answer
      GROUP BY expected_answer, user_answer, error_category
      ORDER BY count DESC, last_seen DESC
      LIMIT 12
    `)
      .all(hskLevel)
  ).map((p) => ({
    ...p,
    categoryLabel: ERROR_CATEGORY_META[p.error_category as ErrorCategory]?.label || p.error_category,
  }));

  const lessonMastery = toPlainList<Record<string, unknown>>(
    db
      .prepare(`
      SELECT l.lesson_number, l.title_zh, l.title_vi,
             COUNT(v.id) AS total_words,
             SUM(CASE WHEN s.status IN ('learning','review','mastered','leech') THEN 1 ELSE 0 END) AS studied_words,
             SUM(CASE WHEN s.status = 'mastered' THEN 1 ELSE 0 END) AS mastered_words,
             COALESCE((
               SELECT COUNT(*) FROM error_logs e
               WHERE e.hsk_level = l.hsk_level AND e.lesson_number = l.lesson_number AND e.resolved = 0
             ), 0) AS open_errors
      FROM lessons l
      LEFT JOIN vocabulary v ON v.hsk_level = l.hsk_level AND v.primary_lesson = l.lesson_number
      LEFT JOIN srs_states s ON s.vocab_id = v.id
      WHERE l.hsk_level = ?
      GROUP BY l.lesson_number
      ORDER BY l.lesson_number ASC
    `)
      .all(hskLevel)
  ).map((m) => {
    const totalW = Number(m.total_words || 0);
    const masteredW = Number(m.mastered_words || 0);
    const studiedW = Number(m.studied_words || 0);
    const masteryPct = totalW > 0 ? Math.round(((masteredW + studiedW * 0.35) / totalW) * 100) : 0;
    return {
      ...m,
      mastery_pct: Math.min(100, masteryPct),
    };
  });

  // 14-day trend
  const sessionTrend = toPlainList<{
    day: string;
    total_q: number;
    correct_q: number;
  }>(
    db
      .prepare(`
      SELECT date(created_at) AS day,
             SUM(total_questions) AS total_q,
             SUM(correct_count) AS correct_q
      FROM study_sessions
      WHERE hsk_level = ? AND created_at >= datetime('now', '-14 days')
      GROUP BY date(created_at)
    `)
      .all(hskLevel)
  );

  const errorTrend = toPlainList<{ day: string; errors: number }>(
    db
      .prepare(`
      SELECT date(created_at) AS day, COUNT(*) AS errors
      FROM error_logs
      WHERE hsk_level = ? AND created_at >= datetime('now', '-14 days')
      GROUP BY date(created_at)
    `)
      .all(hskLevel)
  );

  const sessMap = new Map(sessionTrend.map((s) => [s.day, s]));
  const errMap = new Map(errorTrend.map((e) => [e.day, e.errors]));
  const dailyTrend: Array<{
    day: string;
    label: string;
    questions: number;
    accuracy: number;
    errors: number;
  }> = [];

  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const sess = sessMap.get(iso);
    const errs = errMap.get(iso) ?? 0;
    const totalQ = sess?.total_q ?? 0;
    const acc = totalQ > 0 ? Math.round(((sess?.correct_q ?? 0) / totalQ) * 100) : 0;
    dailyTrend.push({
      day: iso,
      label: `${d.getDate()}/${d.getMonth() + 1}`,
      questions: totalQ,
      accuracy: acc,
      errors: errs,
    });
  }

  return {
    summary: {
      totalErrors,
      unresolvedErrors: summaryRow?.unresolved ?? 0,
      resolvedErrors: summaryRow?.resolved ?? 0,
      resolvedRate:
        totalErrors > 0 ? Math.round(((summaryRow?.resolved ?? 0) / totalErrors) * 100) : 100,
      leechCount: leechRow?.cnt ?? 0,
      dueSrsCount: dueRow?.cnt ?? 0,
    },
    diagnosis,
    byCategory,
    topHardWords,
    confusionPairs,
    lessonMastery,
    dailyTrend,
  };
}
