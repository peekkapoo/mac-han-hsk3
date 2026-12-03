import path from 'node:path';
import XLSX from 'xlsx';
import { db } from '../db.js';
import type { CharComponentBreakdown, CharMnemonic, RadicalPart, VocabExample } from '../types.js';

function sheetToRows(ws: XLSX.WorkSheet): string[][] {
  const raw = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  return raw.map((row) => (Array.isArray(row) ? row.map((c) => String(c ?? '').trim()) : []));
}

export function parseRadicalsRaw(raw: string): CharComponentBreakdown[] {
  if (!raw.trim()) return [];
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line) => {
    const dashSplit = line.split(/\s*[—–-]\s*(.+)/);
    const char = dashSplit[0]?.trim() || '';
    const body = (dashSplit[1] || line).trim();
    const segments = body
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);

    const parts: RadicalPart[] = segments.map((seg) => {
      const lower = seg.toLowerCase();
      let role: RadicalPart['role'] = 'component';
      if (lower.includes('(bộ')) {
        role = 'radical';
      } else if (lower.includes('gợi âm')) {
        role = 'phonetic';
      }

      const colonIdx = seg.indexOf(':');
      if (colonIdx !== -1) {
        const left = seg.slice(0, colonIdx).trim();
        const right = seg.slice(colonIdx + 1).trim();
        const firstSpace = left.indexOf(' ');
        if (firstSpace !== -1) {
          return {
            symbol: left.slice(0, firstSpace).trim(),
            name: left.slice(firstSpace + 1).trim(),
            meaning: right,
            role,
            rawText: seg,
          };
        }
        return {
          symbol: left,
          name: left,
          meaning: right,
          role,
          rawText: seg,
        };
      }

      return {
        symbol: '',
        name: 'Thành phần',
        meaning: seg,
        role,
        rawText: seg,
      };
    });

    return { char, raw: line, parts };
  });
}

export function parseMnemonicsRaw(raw: string): CharMnemonic[] {
  if (!raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf('—');
      if (idx !== -1) {
        return {
          char: line.slice(0, idx).trim(),
          story: line.slice(idx + 1).trim(),
        };
      }
      return { char: '', story: line };
    });
}

export function parseLessons(raw: string): number[] {
  const nums = raw
    .split(/[,，\s/]+/)
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => !Number.isNaN(n) && n > 0);
  return nums.length > 0 ? Array.from(new Set(nums)) : [1];
}

export function parseWorkbookExample(raw: string): VocabExample[] {
  if (!raw.trim()) return [];
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length >= 3) {
    return [
      {
        hanzi: lines[0],
        pinyin: lines[1],
        vi: lines.slice(2).join(' '),
        source: 'workbook',
      },
    ];
  }
  if (lines.length === 2) {
    return [{ hanzi: lines[0], pinyin: '', vi: lines[1], source: 'workbook' }];
  }
  return [{ hanzi: lines[0], pinyin: '', vi: '', source: 'workbook' }];
}

function findColumnIndices(headers: string[]) {
  const find = (patterns: RegExp[]) =>
    headers.findIndex((h) => patterns.some((p) => p.test(h.toLowerCase())));

  return {
    stt: find([/^stt$/i, /số thứ tự/i, /^no\.?$/i, /^#$/]),
    lesson: find([/bài/i, /lesson/i, /课/]),
    hanzi: find([/hán tự/i, /汉字/i, /từ vựng/i, /hanzi/i, /word/i]),
    pinyin: find([/pinyin/i, /拼音/i]),
    hanViet: find([/hán việt/i, /âm hán/i]),
    meaning: find([/nghĩa/i, /meaning/i, /tiếng việt/i]),
    radicals: find([/bộ thủ/i, /cấu tạo/i, /radical/i]),
    mnemonic: find([/câu chuyện/i, /liên tưởng/i, /story/i, /mnemonic/i]),
    example: find([/ví dụ/i, /example/i]),
    page: find([/trang/i, /page/i]),
    category: find([/phân loại/i, /loại/i, /category/i]),
  };
}

export async function importExcelResource(
  filePath: string,
  hskLevel: number
): Promise<{ vocabImported: number; charsImported: number }> {
  const workbook = XLSX.readFile(filePath, { cellText: true, cellDates: false });

  let vocabImported = 0;
  let charsImported = 0;

  const vocabSheetName =
    workbook.SheetNames.find((name) => /từ vựng|vocab|hsk/i.test(name)) || workbook.SheetNames[0];

  if (vocabSheetName && workbook.Sheets[vocabSheetName]) {
    const rows = sheetToRows(workbook.Sheets[vocabSheetName]);
    let headerRowIdx = -1;
    let colMap = findColumnIndices([]);

    for (let r = 0; r < Math.min(12, rows.length); r++) {
      const candidate = findColumnIndices(rows[r]);
      if (candidate.hanzi !== -1 && (candidate.pinyin !== -1 || candidate.meaning !== -1)) {
        headerRowIdx = r;
        colMap = candidate;
        break;
      }
    }

    if (headerRowIdx !== -1) {
      const upsertVocab = db.prepare(`
        INSERT INTO vocabulary (
          hsk_level, stt, primary_lesson, lessons_json, hanzi, pinyin, han_viet,
          meaning_vi, radicals_raw, radicals_json, mnemonic_raw, mnemonic_json,
          examples_json, book_page, category
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(hsk_level, hanzi, pinyin) DO UPDATE SET
          stt = excluded.stt,
          primary_lesson = excluded.primary_lesson,
          lessons_json = excluded.lessons_json,
          han_viet = excluded.han_viet,
          meaning_vi = excluded.meaning_vi,
          radicals_raw = excluded.radicals_raw,
          radicals_json = excluded.radicals_json,
          mnemonic_raw = excluded.mnemonic_raw,
          mnemonic_json = excluded.mnemonic_json,
          examples_json = excluded.examples_json,
          book_page = excluded.book_page,
          category = excluded.category
      `);

      const ensureSrs = db.prepare(`
        INSERT INTO srs_states (vocab_id)
        SELECT id FROM vocabulary WHERE hsk_level = ? AND hanzi = ? AND pinyin = ?
        ON CONFLICT(vocab_id) DO NOTHING
      `);

      db.exec('BEGIN');
      try {
        for (let r = headerRowIdx + 1; r < rows.length; r++) {
          const row = rows[r];
          const get = (idx: number) => (idx >= 0 && idx < row.length ? row[idx] : '');

          const hanzi = get(colMap.hanzi);
          const pinyin = get(colMap.pinyin);
          if (!hanzi || !pinyin) continue;

          const sttRaw = get(colMap.stt);
          const stt = sttRaw ? parseInt(sttRaw, 10) || null : null;
          const lessons = parseLessons(get(colMap.lesson));
          const primaryLesson = lessons[0];
          const hanViet = get(colMap.hanViet) || '—';
          const meaningVi = get(colMap.meaning) || '—';
          const radicalsRaw = get(colMap.radicals);
          const radicalsParsed = parseRadicalsRaw(radicalsRaw);
          const mnemonicRaw = get(colMap.mnemonic);
          const mnemonicParsed = parseMnemonicsRaw(mnemonicRaw);
          const examples = parseWorkbookExample(get(colMap.example));
          const bookPage = get(colMap.page);
          const category = get(colMap.category) || 'Từ vựng chính';

          upsertVocab.run(
            hskLevel,
            stt,
            primaryLesson,
            JSON.stringify(lessons),
            hanzi,
            pinyin,
            hanViet,
            meaningVi,
            radicalsRaw,
            JSON.stringify(radicalsParsed),
            mnemonicRaw,
            JSON.stringify(mnemonicParsed),
            JSON.stringify(examples),
            bookPage,
            category
          );
          ensureSrs.run(hskLevel, hanzi, pinyin);
          vocabImported++;
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }
  }

  const charSheetName = workbook.SheetNames.find((name) => /chữ hán|character|汉字/i.test(name));
  if (charSheetName && workbook.Sheets[charSheetName]) {
    const rows = sheetToRows(workbook.Sheets[charSheetName]);
    let charHeaderRow = -1;
    for (let r = 0; r < Math.min(10, rows.length); r++) {
      const firstCell = (rows[r][0] || '').toLowerCase();
      if (firstCell.includes('hán tự') || firstCell.includes('汉字')) {
        charHeaderRow = r;
        break;
      }
    }

    if (charHeaderRow !== -1) {
      const upsertChar = db.prepare(`
        INSERT INTO characters (char, han_viet, radicals_raw, components_json, mnemonic, words_json, hsk_level)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(char) DO UPDATE SET
          han_viet = excluded.han_viet,
          radicals_raw = excluded.radicals_raw,
          components_json = excluded.components_json,
          mnemonic = excluded.mnemonic,
          words_json = excluded.words_json,
          hsk_level = MIN(characters.hsk_level, excluded.hsk_level)
      `);

      db.exec('BEGIN');
      try {
        for (let r = charHeaderRow + 1; r < rows.length; r++) {
          const row = rows[r];
          const ch = row[0] || '';
          if (!ch) continue;
          const hanViet = row[1] || '';
          const radRaw = row[2] || '';
          const mnemonic = row[3] || '';
          const wordsRaw = row[4] || '';

          const components = parseRadicalsRaw(`${ch} — ${radRaw}`)[0]?.parts ?? [];
          const words = wordsRaw
            .split('·')
            .map((w) => w.trim())
            .filter(Boolean);

          upsertChar.run(
            ch,
            hanViet,
            radRaw,
            JSON.stringify(components),
            mnemonic,
            JSON.stringify(words),
            hskLevel
          );
          charsImported++;
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }
  }

  const countRow = db
    .prepare('SELECT COUNT(*) as cnt FROM vocabulary WHERE hsk_level = ?')
    .get(hskLevel) as { cnt: number };

  db.prepare(`
    UPDATE hsk_levels
    SET vocab_count = ?, is_loaded = CASE WHEN ? > 0 THEN 1 ELSE is_loaded END, updated_at = datetime('now')
    WHERE level = ?
  `).run(countRow.cnt, countRow.cnt, hskLevel);

  console.log(
    `[ExcelImporter] HSK ${hskLevel} (${path.basename(filePath)}): ${vocabImported} từ vựng, ${charsImported} chữ Hán`
  );

  return { vocabImported, charsImported };
}
