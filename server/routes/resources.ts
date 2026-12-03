import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { db, RESOURCES_DIR, toPlainList } from '../db.js';
import { importExcelResource } from '../importers/excelImporter.js';
import { seedAllResources } from '../importers/seedResources.js';
import { importTextbookMarkdown } from '../importers/textbookImporter.js';

const router = Router();

const storage = multer.diskStorage({
  destination(req, _file, cb) {
    const level = Math.min(6, Math.max(1, parseInt(String(req.body?.hskLevel || '1'), 10) || 1));
    const targetDir = path.join(RESOURCES_DIR, `hsk${level}`);
    fs.mkdirSync(targetDir, { recursive: true });
    cb(null, targetDir);
  },
  filename(_req, file, cb) {
    const safeName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    cb(null, path.basename(safeName));
  },
});

const upload = multer({ storage });

router.get('/resources', (_req, res) => {
  const levels = toPlainList<Record<string, unknown>>(
    db.prepare('SELECT * FROM hsk_levels ORDER BY level ASC').all()
  );

  const folders = levels.map((lvl) => {
    const dir = path.join(RESOURCES_DIR, `hsk${lvl.level}`);
    let files: Array<{ name: string; size: number; type: string }> = [];
    if (fs.existsSync(dir)) {
      files = fs
        .readdirSync(dir)
        .filter((f) => !f.startsWith('~$') && f.toLowerCase() !== 'readme.md')
        .map((f) => {
          const stat = fs.statSync(path.join(dir, f));
          return {
            name: f,
            size: stat.size,
            type: f.endsWith('.xlsx') ? 'excel' : f.endsWith('.md') ? 'markdown' : 'other',
          };
        });
    }
    return {
      ...lvl,
      folderPath: `resources/hsk${lvl.level}`,
      files,
    };
  });

  const pinyinAudioDir = path.join(RESOURCES_DIR, 'audio', 'pinyin');
  const vocabAudioDir = path.join(RESOURCES_DIR, 'audio', 'vocab');
  const pinyinAudioCount = fs.existsSync(pinyinAudioDir)
    ? fs.readdirSync(pinyinAudioDir).filter((f) => f.endsWith('.mp3')).length
    : 0;
  const vocabAudioCount = fs.existsSync(vocabAudioDir)
    ? fs.readdirSync(vocabAudioDir).filter((f) => f.endsWith('.mp3')).length
    : 0;

  res.json({
    levels: folders,
    audio: {
      pinyinAudioCount,
      vocabAudioCount,
    },
  });
});

router.post(
  '/resources/import',
  upload.fields([
    { name: 'excel', maxCount: 1 },
    { name: 'markdown', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const hskLevel = Math.min(
        6,
        Math.max(1, parseInt(String(req.body?.hskLevel || '1'), 10) || 1)
      );
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      let vocabImported = 0;
      let charsImported = 0;
      let lessonsImported = 0;
      let enrichedExamples = 0;

      if (files?.excel?.[0]) {
        const resExcel = await importExcelResource(files.excel[0].path, hskLevel);
        vocabImported += resExcel.vocabImported;
        charsImported += resExcel.charsImported;
      }

      if (files?.markdown?.[0]) {
        const resMd = await importTextbookMarkdown(files.markdown[0].path, hskLevel);
        lessonsImported += resMd.lessonsImported;
        enrichedExamples += resMd.enrichedExamples;
      }

      res.json({
        ok: true,
        hskLevel,
        vocabImported,
        charsImported,
        lessonsImported,
        enrichedExamples,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Không thể nạp tài nguyên',
      });
    }
  }
);

router.post('/resources/reseed', async (_req, res) => {
  try {
    const results = await seedAllResources();
    res.json({ ok: true, results });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Lỗi quét lại thư mục resources/',
    });
  }
});

export default router;
