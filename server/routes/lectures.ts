import { Router } from 'express';
import { db, toPlain, toPlainList } from '../db.js';
import { getAllPlaylists, syncYoutubePlaylist } from '../services/youtubeService.js';

const router = Router();

router.get('/playlists', (_req, res) => {
  const playlists = getAllPlaylists();
  res.json({ playlists });
});

router.post('/playlists/sync', async (req, res) => {
  try {
    const url = String(req.body?.url || '').trim();
    if (!url) {
      res.status(400).json({ error: 'Vui lòng cung cấp URL hoặc ID playlist YouTube' });
      return;
    }
    const result = await syncYoutubePlaylist(url);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Lỗi đồng bộ playlist YouTube',
    });
  }
});

router.get('/lectures', (req, res) => {
  const playlistId = req.query.playlistId ? String(req.query.playlistId) : null;
  const level = req.query.level ? parseInt(String(req.query.level), 10) : null;
  const lesson = req.query.lesson ? parseInt(String(req.query.lesson), 10) : null;
  const sectionType = req.query.sectionType ? String(req.query.sectionType) : null;
  const search = req.query.search ? String(req.query.search).trim() : '';

  const clauses: string[] = ['1=1'];
  const params: Array<string | number> = [];

  if (playlistId && playlistId !== 'all') {
    clauses.push('l.playlist_id = ?');
    params.push(playlistId);
  }
  if (level) {
    clauses.push('l.hsk_level = ?');
    params.push(level);
  }
  if (lesson) {
    clauses.push('l.lesson_number = ?');
    params.push(lesson);
  }
  if (sectionType && sectionType !== 'all') {
    clauses.push('l.section_type = ?');
    params.push(sectionType);
  }
  if (search) {
    clauses.push('(l.title LIKE ? OR l.part_label LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  const items = toPlainList<Record<string, unknown>>(
    db
      .prepare(`
      SELECT l.*,
             COALESCE(p.last_position_sec, 0) AS last_position_sec,
             COALESCE(p.completed, 0) AS completed,
             COALESCE(p.watch_count, 0) AS watch_count,
             p.updated_at AS last_watched_at,
             COALESCE((SELECT COUNT(*) FROM video_notes n WHERE n.video_id = l.video_id), 0) AS notes_count
      FROM video_lectures l
      LEFT JOIN video_progress p ON p.video_id = l.video_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY l.position ASC
    `)
      .all(...params)
  );

  res.json({ total: items.length, items });
});

router.get('/lectures/:videoId', (req, res) => {
  const videoId = req.params.videoId;
  const lecture = toPlain<Record<string, unknown>>(
    db
      .prepare(`
      SELECT l.*,
             COALESCE(p.last_position_sec, 0) AS last_position_sec,
             COALESCE(p.completed, 0) AS completed,
             COALESCE(p.watch_count, 0) AS watch_count
      FROM video_lectures l
      LEFT JOIN video_progress p ON p.video_id = l.video_id
      WHERE l.video_id = ?
      LIMIT 1
    `)
      .get(videoId)
  );

  if (!lecture) {
    res.status(404).json({ error: 'Không tìm thấy bài giảng video' });
    return;
  }

  const notes = toPlainList<Record<string, unknown>>(
    db
      .prepare(`
      SELECT * FROM video_notes
      WHERE video_id = ?
      ORDER BY timestamp_sec ASC, id ASC
    `)
      .all(videoId)
  );

  res.json({ lecture, notes });
});

router.put('/lectures/:videoId/progress', (req, res) => {
  const videoId = req.params.videoId;
  const { lastPositionSec, completed, incrementWatch } = req.body as {
    lastPositionSec?: number;
    completed?: boolean;
    incrementWatch?: boolean;
  };

  db.prepare(`INSERT INTO video_progress (video_id) VALUES (?) ON CONFLICT(video_id) DO NOTHING`).run(
    videoId
  );

  if (typeof lastPositionSec === 'number') {
    db.prepare(`
      UPDATE video_progress
      SET last_position_sec = ?, updated_at = datetime('now')
      WHERE video_id = ?
    `).run(Math.max(0, lastPositionSec), videoId);
  }

  if (typeof completed === 'boolean') {
    db.prepare(`
      UPDATE video_progress
      SET completed = ?, updated_at = datetime('now')
      WHERE video_id = ?
    `).run(completed ? 1 : 0, videoId);
  }

  if (incrementWatch) {
    db.prepare(`
      UPDATE video_progress
      SET watch_count = watch_count + 1, updated_at = datetime('now')
      WHERE video_id = ?
    `).run(videoId);
  }

  const updated = toPlain(
    db.prepare('SELECT * FROM video_progress WHERE video_id = ?').get(videoId)
  );
  res.json({ ok: true, progress: updated });
});

router.post('/lectures/:videoId/notes', (req, res) => {
  const videoId = req.params.videoId;
  const { timestampSec, tag, content } = req.body as {
    timestampSec?: number;
    tag?: string;
    content?: string;
  };

  const trimmed = String(content || '').trim();
  if (!trimmed) {
    res.status(400).json({ error: 'Nội dung ghi chú không được để trống' });
    return;
  }

  const info = db
    .prepare(`
    INSERT INTO video_notes (video_id, timestamp_sec, tag, content)
    VALUES (?, ?, ?, ?)
  `)
    .run(videoId, Math.max(0, Math.round(timestampSec ?? 0)), tag || 'Chung', trimmed);

  const note = toPlain(
    db.prepare('SELECT * FROM video_notes WHERE id = ?').get(Number(info.lastInsertRowid))
  );
  res.json({ ok: true, note });
});

router.delete('/lectures/notes/:noteId', (req, res) => {
  const noteId = parseInt(req.params.noteId, 10);
  db.prepare('DELETE FROM video_notes WHERE id = ?').run(noteId);
  res.json({ ok: true });
});

export default router;
