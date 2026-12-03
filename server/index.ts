import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { db, RESOURCES_DIR, ROOT_DIR } from './db.js';
import { seedAllResources } from './importers/seedResources.js';
import curriculumRouter from './routes/curriculum.js';
import lecturesRouter from './routes/lectures.js';
import resourcesRouter from './routes/resources.js';
import studyRouter from './routes/study.js';
import { seedPlaylistsFromResources } from './services/youtubeService.js';

const PORT = parseInt(process.env.PORT || '3001', 10);

async function ensureInitialSeed() {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM vocabulary').get() as { cnt: number };
  if (row.cnt === 0) {
    console.log('[Server] Cơ sở dữ liệu trống — đang tự động nạp tài nguyên từ resources/...');
    await seedAllResources();
  }
  const lecRow = db.prepare('SELECT COUNT(*) AS cnt FROM video_lectures').get() as { cnt: number };
  if (lecRow.cnt === 0) {
    seedPlaylistsFromResources();
  }
}

async function bootstrap() {
  await ensureInitialSeed();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    const counts = db
      .prepare(`
      SELECT
        (SELECT COUNT(*) FROM vocabulary) AS vocabCount,
        (SELECT COUNT(*) FROM lessons) AS lessonCount,
        (SELECT COUNT(*) FROM characters) AS charCount,
        (SELECT COUNT(*) FROM video_lectures) AS lectureCount,
        (SELECT COUNT(*) FROM error_logs WHERE resolved = 0) AS openErrors
    `)
      .get() as Record<string, number>;
    res.json({ ok: true, ...counts });
  });

  app.use('/api', curriculumRouter);
  app.use('/api', lecturesRouter);
  app.use('/api', studyRouter);
  app.use('/api', resourcesRouter);

  // Serve optional local neural MP3 audio files cleanly (404 falls back to Web Speech API)
  const audioDir = path.join(RESOURCES_DIR, 'audio');
  app.use('/audio', express.static(audioDir, { fallthrough: false }));
  app.use('/audio', (_err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(404).json({ error: 'Audio file not found locally' });
  });

  // Serve production build if present
  const clientDist = path.join(ROOT_DIR, 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/audio')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.listen(PORT, () => {
    console.log(`[Mặc Hán API] Đang chạy tại http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Server] Lỗi khởi động:', err);
  process.exit(1);
});
