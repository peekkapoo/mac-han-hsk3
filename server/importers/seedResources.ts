import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { RESOURCES_DIR } from '../db.js';
import { seedPlaylistsFromResources } from '../services/youtubeService.js';
import { importExcelResource } from './excelImporter.js';
import { importTextbookMarkdown } from './textbookImporter.js';

export interface SeedResult {
  level: number;
  excelFiles: string[];
  markdownFiles: string[];
  vocabImported: number;
  charsImported: number;
  lessonsImported: number;
  enrichedExamples: number;
}

export async function seedAllResources(): Promise<SeedResult[]> {
  const results: SeedResult[] = [];

  for (let level = 1; level <= 6; level++) {
    const levelDir = path.join(RESOURCES_DIR, `hsk${level}`);
    if (!fs.existsSync(levelDir)) continue;

    const files = fs.readdirSync(levelDir);
    const excelFiles = files.filter((f) => /\.xlsx$/i.test(f) && !f.startsWith('~$'));
    const markdownFiles = files.filter((f) => /\.md$/i.test(f) && f.toLowerCase() !== 'readme.md');

    if (excelFiles.length === 0 && markdownFiles.length === 0) continue;

    let vocabImported = 0;
    let charsImported = 0;
    let lessonsImported = 0;
    let enrichedExamples = 0;

    for (const xlsx of excelFiles) {
      const res = await importExcelResource(path.join(levelDir, xlsx), level);
      vocabImported += res.vocabImported;
      charsImported += res.charsImported;
    }

    for (const md of markdownFiles) {
      const res = await importTextbookMarkdown(path.join(levelDir, md), level);
      lessonsImported += res.lessonsImported;
      enrichedExamples += res.enrichedExamples;
    }

    results.push({
      level,
      excelFiles,
      markdownFiles,
      vocabImported,
      charsImported,
      lessonsImported,
      enrichedExamples,
    });
  }

  seedPlaylistsFromResources();

  return results;
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  seedAllResources()
    .then((results) => {
      console.log('=== Hoàn tất nạp tài nguyên HSK 3.0 ===');
      for (const r of results) {
        console.log(
          `HSK ${r.level}: ${r.lessonsImported} bài, ${r.vocabImported} từ vựng, ${r.charsImported} chữ Hán, ${r.enrichedExamples} từ có thêm ví dụ giáo trình`
        );
      }
      process.exit(0);
    })
    .catch((err) => {
      console.error('Lỗi nạp tài nguyên:', err);
      process.exit(1);
    });
}
