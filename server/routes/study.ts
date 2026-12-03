import { Router } from 'express';
import { db, toPlainList } from '../db.js';
import type { ErrorCategory, ExerciseMode } from '../types.js';
import {
  getErrorAnalytics,
  getErrorLogs,
  logError,
  markErrorResolved,
} from '../services/errorService.js';
import { generateExerciseSession, submitExerciseAnswer } from '../services/exerciseService.js';
import { getSrsQueue, getSrsStats, previewIntervals, reviewVocabSrs } from '../services/srsService.js';

const router = Router();

// --- SRS ---
router.get('/srs/queue', (req, res) => {
  const level = parseInt(String(req.query.level || '1'), 10);
  const lesson = req.query.lesson ? parseInt(String(req.query.lesson), 10) : undefined;
  const limit = parseInt(String(req.query.limit || '30'), 10);
  const items = getSrsQueue(level, lesson, limit);
  res.json({ items });
});

router.get('/srs/stats', (req, res) => {
  const level = parseInt(String(req.query.level || '1'), 10);
  res.json(getSrsStats(level));
});

router.post('/srs/review', (req, res) => {
  const { vocabId, rating, exerciseType, errorCategory } = req.body as {
    vocabId: number;
    rating: 1 | 2 | 3 | 4;
    exerciseType?: string;
    errorCategory?: ErrorCategory;
  };
  if (!vocabId || ![1, 2, 3, 4].includes(rating)) {
    res.status(400).json({ error: 'vocabId và rating (1..4) là bắt buộc' });
    return;
  }
  const updated = reviewVocabSrs(vocabId, rating, { exerciseType, errorCategory });
  res.json({ srs: updated, nextPreviews: previewIntervals(updated) });
});

// --- Exercises ---
router.post('/exercises/generate', (req, res) => {
  const { hskLevel, lesson, scope, mode, count, vocabIds } = req.body as {
    hskLevel?: number;
    lesson?: number;
    scope?: 'lesson' | 'srs_due' | 'errors' | 'all';
    mode?: ExerciseMode;
    count?: number;
    vocabIds?: number[];
  };
  const questions = generateExerciseSession({
    hskLevel,
    lesson,
    scope,
    mode,
    count,
    vocabIds,
  });
  res.json({ questions });
});

router.post('/exercises/submit', (req, res) => {
  try {
    const result = submitExerciseAnswer(req.body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Submit error' });
  }
});

router.post('/exercises/session-complete', (req, res) => {
  const { mode, hskLevel, lessonNumber, totalQuestions, correctCount, durationSec } = req.body as {
    mode: string;
    hskLevel?: number;
    lessonNumber?: number | null;
    totalQuestions: number;
    correctCount: number;
    durationSec?: number;
  };
  db.prepare(`
    INSERT INTO study_sessions (mode, hsk_level, lesson_number, total_questions, correct_count, duration_sec)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    mode || 'practice',
    hskLevel ?? 1,
    lessonNumber ?? null,
    totalQuestions ?? 0,
    correctCount ?? 0,
    durationSec ?? 0
  );
  res.json({ ok: true });
});

// --- Error Bank & Analytics ---
router.get('/errors', (req, res) => {
  const hskLevel = parseInt(String(req.query.level || '1'), 10);
  const category = req.query.category ? String(req.query.category) : 'all';
  const lesson = req.query.lesson ? parseInt(String(req.query.lesson), 10) : undefined;
  const resolved = (req.query.resolved as '0' | '1' | 'all') || 'all';
  const items = getErrorLogs({ hskLevel, category, lesson, resolved });
  res.json({ items });
});

router.get('/errors/analytics', (req, res) => {
  const hskLevel = parseInt(String(req.query.level || '1'), 10);
  res.json(getErrorAnalytics(hskLevel));
});

router.post('/errors/log', (req, res) => {
  const body = req.body as {
    vocabId?: number | null;
    character?: string | null;
    hskLevel?: number;
    lessonNumber?: number | null;
    exerciseType: string;
    errorCategory: ErrorCategory;
    promptText?: string;
    userAnswer?: string;
    expectedAnswer?: string;
  };
  if (!body.exerciseType || !body.errorCategory) {
    res.status(400).json({ error: 'exerciseType và errorCategory là bắt buộc' });
    return;
  }
  const id = logError(body);
  res.json({ id, ok: true });
});

router.patch('/errors/:id/resolve', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const resolved = req.body?.resolved !== false;
  markErrorResolved(id, resolved);
  res.json({ ok: true });
});

// --- Settings ---
router.get('/settings', (_req, res) => {
  const rows = toPlainList<{ key: string; value: string }>(
    db.prepare('SELECT key, value FROM user_settings').all()
  );
  const settings: Record<string, string> = {};
  for (const r of rows) settings[r.key] = r.value;
  res.json({ settings });
});

router.put('/settings', (req, res) => {
  const updates = req.body as Record<string, string>;
  const stmt = db.prepare(`
    INSERT INTO user_settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  for (const [k, v] of Object.entries(updates)) {
    stmt.run(k, String(v));
  }
  res.json({ ok: true });
});

export default router;
