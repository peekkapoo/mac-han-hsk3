import fs from 'node:fs';
import path from 'node:path';
import { db, safeJsonParse, toPlainList } from '../db.js';
import type {
  CulturalBonus,
  DialogueLine,
  GrammarPoint,
  TextbookDialogue,
  TextbookExercise,
  TongueTwister,
  VocabExample,
} from '../types.js';

const HSK1_LESSON_META: Record<
  number,
  { zh: string; en: string; vi: string; page: string }
> = {
  1: { zh: 'AI小语，你好！', en: 'Hello, AI Xiaoyu!', vi: 'Xin chào, AI Tiểu Ngữ!', page: '001' },
  2: { zh: '我叫李文', en: 'My name is Li Wen', vi: 'Tôi tên là Lý Văn', page: '005' },
  3: { zh: '我是中国人', en: "I'm Chinese", vi: 'Tôi là người Trung Quốc', page: '010' },
  4: { zh: '我有两个孩子', en: 'I have two children', vi: 'Tôi có hai đứa con', page: '018' },
  5: { zh: '今天我休息', en: "I'm off today", vi: 'Hôm nay tôi được nghỉ', page: '027' },
  6: { zh: '你的手机号是多少？', en: "What's your cell phone number?", vi: 'Số điện thoại của bạn là bao nhiêu?', page: '035' },
  7: { zh: '我晚上六点半下班', en: "I'll finish work at 6:30 in the evening", vi: 'Tôi tan làm lúc 6 rưỡi tối', page: '045' },
  8: { zh: '我爸爸也在医院工作', en: 'My father also works at a hospital', vi: 'Bố tôi cũng làm việc ở bệnh viện', page: '054' },
  9: { zh: '我明天上午在学校学习', en: "I'll be studying at school tomorrow morning", vi: 'Sáng mai tôi học ở trường', page: '061' },
  10: { zh: '这儿的苹果真便宜！', en: 'The apples here are really affordable!', vi: 'Táo ở đây rẻ thật đấy!', page: '070' },
  11: { zh: '我读大学呢', en: "I'm studying at university", vi: 'Tôi đang học đại học', page: '078' },
  12: { zh: '昨天下雪了', en: 'It snowed yesterday', vi: 'Hôm qua trời đã có tuyết rơi', page: '086' },
  13: { zh: '请给我一杯茶', en: "I'll have a cup of tea, please", vi: 'Xin cho tôi một tách trà', page: '095' },
  14: { zh: '我看了一个电影', en: 'I watched a movie', vi: 'Tôi đã xem một bộ phim', page: '103' },
  15: { zh: '大兴机场见！', en: 'See you at Daxing Airport!', vi: 'Hẹn gặp ở sân bay Đại Hưng!', page: '112' },
};

interface TocEntry {
  lessonNumber: number;
  titleZh: string;
  titleEn: string;
  page: string;
  grammarTitles: string[];
}

function cleanLatexAndArtifacts(text: string): string {
  return text
    .replace(/!\[image\]\([^)]+\)/g, '')
    .replace(/\$\\text\{([^}]*)\}\$/g, '$1')
    .replace(/\$\\bar\{([^}]*)\}\$/g, '$1')
    .replace(/\$([^$]{1,25})\$/g, '$1')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parseToc(mdText: string): Map<number, TocEntry> {
  const map = new Map<number, TocEntry>();
  const tocStart = mdText.indexOf('## 目录 CONTENTS');
  if (tocStart === -1) return map;
  const slice = mdText.slice(tocStart, tocStart + 8000);
  const tableMatch = slice.match(/<table>[\s\S]*?<\/table>/);
  if (!tableMatch) return map;

  const rowRegex = /<tr>([\s\S]*?)<\/tr>/g;
  let m: RegExpExecArray | null;
  while ((m = rowRegex.exec(tableMatch[1])) !== null) {
    const cells = Array.from(m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)).map((c) =>
      c[1].replace(/<[^>]+>/g, '').trim()
    );
    if (cells.length >= 3 && /^\d+$/.test(cells[0])) {
      const lessonNumber = parseInt(cells[0], 10);
      const rawTitle = cells[1];
      const page = cells[2];
      const grammarRaw = cells[3] || '';

      // Split Chinese vs English in title cell
      const cjkMatch = rawTitle.match(/^([\u4e00-\u9fffA-Za-z0-9，,！!？?、…·\s]+?)\s+([A-Z][\s\S]*)$/);
      let titleZh = rawTitle;
      let titleEn = '';
      if (cjkMatch) {
        // Find boundary where purely ASCII English starts after last CJK/CJK-punct char
        const lastCjkIdx = [...rawTitle].reduce(
          (acc, ch, idx) => (/[\u4e00-\u9fff！，。？]/.test(ch) ? idx : acc),
          -1
        );
        if (lastCjkIdx !== -1) {
          titleZh = rawTitle.slice(0, lastCjkIdx + 1).trim();
          titleEn = rawTitle.slice(lastCjkIdx + 1).trim();
        }
      }

      const grammarTitles = grammarRaw
        ? grammarRaw
            .split(/(?=\d+\.\s)/)
            .map((g) => g.trim())
            .filter(Boolean)
        : [];

      map.set(lessonNumber, { lessonNumber, titleZh, titleEn, page, grammarTitles });
    }
  }
  return map;
}

function hasCjk(s: string): boolean {
  return /[\u4e00-\u9fff]/.test(s);
}

function looksLikePinyinLine(s: string): boolean {
  if (!s || hasCjk(s)) return false;
  if (/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(s)) return true;
  // Common speaker/pinyin lines without diacritics (neutral tones like "ma?")
  return /^[A-Za-z\s,'’\-?!.:()0-9]+$/.test(s) && s.length < 140 && !/\b(Text|Lesson|Read|Answer|Complete|Work in|Role-play|Listen|Objectives|Classroom|New Words)\b/i.test(s);
}

function looksLikeEnglishTranslation(s: string): boolean {
  return /^[A-Z][A-Za-z\s'’.\-()]+:\s+.+/.test(s);
}

function extractObjectives(section: string): Array<{ zh: string; en: string }> {
  const lines = section
    .split(/\r?\n/)
    .map((l) => cleanLatexAndArtifacts(l))
    .filter((l) => /^[□☐■]/.test(l));

  return lines.map((l) => {
    const body = l.replace(/^[□☐■]\s*/, '').trim();
    const idx = [...body].reduce(
      (acc, ch, i) => (/[\u4e00-\u9fff。！？.”）)]/.test(ch) ? i : acc),
      -1
    );
    if (idx !== -1 && idx < body.length - 2) {
      return {
        zh: body.slice(0, idx + 1).trim(),
        en: body.slice(idx + 1).trim(),
      };
    }
    return { zh: body, en: '' };
  });
}

function extractDialogues(lessonBody: string): TextbookDialogue[] {
  const dialogues: TextbookDialogue[] = [];
  const textRegex = /^##\s*课文\s*(\d+)/gm;
  const matches = Array.from(lessonBody.matchAll(textRegex));

  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index ?? 0;
    const end =
      i + 1 < matches.length
        ? (matches[i + 1].index ?? lessonBody.length)
        : lessonBody.length;
    // Trim before 综合练习 or 小语的彩蛋
    let chunk = lessonBody.slice(start, end);
    const stopIdx = chunk.search(/^##\s*(综合练习|课堂活动|跟读绕口令|小语的彩蛋|学习小结)/m);
    if (stopIdx !== -1) chunk = chunk.slice(0, stopIdx);

    // Also separate out inline 小语讲堂 inside this text section
    const grammarIdx = chunk.search(/^##\s*小语讲堂/m);
    if (grammarIdx !== -1) chunk = chunk.slice(0, grammarIdx);

    // Strip HTML tables (New Words tables) and images
    chunk = chunk.replace(/<table>[\s\S]*?<\/table>/g, '\n');

    const rawLines = chunk
      .split(/\r?\n/)
      .map((l) => cleanLatexAndArtifacts(l))
      .filter((l) => l && !/^##\s*课文/.test(l) && !/^##\s*Text\s*\d+/i.test(l));

    // Extract context (first paragraph with CJK + English)
    let context = '';
    const englishTranslations: Array<{ speaker: string; text: string }> = [];
    const dialogueLines: DialogueLine[] = [];

    const filteredLines: string[] = [];
    for (const line of rawLines) {
      if (
        /^(朗读对话|听两遍对话|分角色朗读|根据课文内容|两人一组|完成对话|生词\s*New Words|专有名词|##\s*生词|##\s*专有名词|##\s*新HSK教程)/.test(
          line
        )
      ) {
        continue;
      }
      if (/^(Read the dialogue|Listen to the|Role-play|Answer the questions|Work in pairs|Proper Noun)/i.test(line)) {
        continue;
      }
      if (looksLikeEnglishTranslation(line)) {
        const colon = line.indexOf(':');
        englishTranslations.push({
          speaker: line.slice(0, colon).trim(),
          text: line.slice(colon + 1).trim(),
        });
        continue;
      }
      if (!context && hasCjk(line) && /[A-Za-z]{4,}/.test(line) && line.length > 25) {
        context = line;
        continue;
      }
      filteredLines.push(line);
    }

    // Parse speaker + pinyin + hanzi lines cleanly
    let currentSpeaker = '';
    let pendingPinyin = '';
    for (const line of filteredLines) {
      const cleanedHeading = line.replace(/^#+\s*/, '').trim();
      // Speaker detection (e.g., "Wáng Yīfēi 王一飞", "Lǐ Wén 李文", "王一飞", "小语")
      if (
        /^(Wáng|Bái|Lǐ|Chén|Liú|Yáng|Ānnī|Anni|Xiǎoyǔ|王|白|李|陈|刘|杨|安|小语|医生|服务员|售货员)/.test(
          cleanedHeading
        ) &&
        cleanedHeading.length <= 28 &&
        !/[。！？?]$/.test(cleanedHeading)
      ) {
        currentSpeaker = cleanedHeading.replace(/[A-Za-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ\s]+/, '').trim() || cleanedHeading;
        continue;
      }

      if (looksLikePinyinLine(cleanedHeading)) {
        pendingPinyin = pendingPinyin ? `${pendingPinyin} ${cleanedHeading}` : cleanedHeading;
        continue;
      }

      if (hasCjk(cleanedHeading) && !/^[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳*]/.test(cleanedHeading)) {
        // Ignore single-line textbook vocabulary definitions like "n. student"
        if (/\b(n\.|v\.|adj\.|adv\.|pron\.|prep\.|conj\.|part\.|num\.|m\.|mod\.)\b/.test(cleanedHeading)) {
          pendingPinyin = '';
          continue;
        }
        // Check inline "A: ..." or "B: ..."
        const abMatch = cleanedHeading.match(/^([A-Za-z\u4e00-\u9fff]{1,6})[:：]\s*(.+)$/);
        let speaker = currentSpeaker || 'Hội thoại';
        let hanziText = cleanedHeading;
        if (abMatch) {
          speaker = abMatch[1];
          hanziText = abMatch[2];
        }

        // Skip short gloss fragments
        if (hanziText.length >= 2 && !/^[\d()（）.\s]+$/.test(hanziText)) {
          dialogueLines.push({
            speaker,
            hanzi: hanziText,
            pinyin: pendingPinyin,
          });
        }
        pendingPinyin = '';
      }
    }

    // Match English translations sequentially if count aligns
    if (englishTranslations.length > 0) {
      for (let idx = 0; idx < dialogueLines.length; idx++) {
        if (englishTranslations[idx]) {
          dialogueLines[idx].en = englishTranslations[idx].text;
          if (dialogueLines[idx].speaker === 'Hội thoại') {
            dialogueLines[idx].speaker = englishTranslations[idx].speaker;
          }
        }
      }
    }

    dialogues.push({
      index: parseInt(matches[i][1], 10),
      title: `Hội thoại ${matches[i][1]}`,
      context: context || `Tình huống giao tiếp ${matches[i][1]}`,
      lines: dialogueLines.slice(0, 14),
      translationNote: englishTranslations.map((e) => `${e.speaker}: ${e.text}`).join(' | '),
    });
  }

  return dialogues;
}

function extractGrammarPoints(lessonBody: string, tocGrammar: string[]): GrammarPoint[] {
  const points: GrammarPoint[] = [];
  const headingRegex = /^##\s*(\d+)\s+([^\n]+)$/gm;
  const matches = Array.from(lessonBody.matchAll(headingRegex));

  for (let i = 0; i < matches.length; i++) {
    const idxNum = parseInt(matches[i][1], 10);
    if (idxNum > 10) continue; // ignore lesson number headers
    const rawTitle = cleanLatexAndArtifacts(matches[i][2]);
    if (!hasCjk(rawTitle)) continue;

    const start = (matches[i].index ?? 0) + matches[i][0].length;
    const nextMatchStart =
      i + 1 < matches.length ? (matches[i + 1].index ?? lessonBody.length) : lessonBody.length;
    let block = lessonBody.slice(start, Math.min(nextMatchStart, start + 2400));
    const endMarker = block.search(/^##\s*(课文|综合练习|课堂活动|跟读绕口令|小语的彩蛋)/m);
    if (endMarker !== -1) block = block.slice(0, endMarker);

    const lines = block
      .split(/\r?\n/)
      .map((l) => cleanLatexAndArtifacts(l))
      .filter((l) => l && !/^■\s*大声朗读/.test(l) && !/^大声朗读/.test(l));

    const explanations: string[] = [];
    const examples: Array<{ hanzi: string; pinyin?: string; meaning?: string }> = [];

    for (const line of lines) {
      if (/^\(\d+\)\s*/.test(line)) {
        const cleanEx = line.replace(/^\(\d+\)\s*/, '').trim();
        if (hasCjk(cleanEx)) {
          examples.push({ hanzi: cleanEx });
        }
      } else if (!/^(完成对话|用所给词语|用“|Complete|Use the)/.test(line) && explanations.length < 4) {
        explanations.push(line);
      }
    }

    points.push({
      index: idxNum,
      title: rawTitle,
      explanation: explanations.join('\n'),
      examples: examples.slice(0, 6),
    });
  }

  if (points.length === 0 && tocGrammar.length > 0) {
    return tocGrammar.map((g, i) => ({
      index: i + 1,
      title: g,
      explanation: 'Điểm ngữ pháp trọng tâm của bài học.',
      examples: [],
    }));
  }

  return points;
}

function extractTongueTwister(lessonBody: string): TongueTwister | null {
  const match = lessonBody.match(/^##\s*跟读绕口令[\s\S]*?(?=^##\s*(?:小语的彩蛋|学习小结|目标|$))/m);
  if (!match) return null;
  const lines = match[0]
    .split(/\r?\n/)
    .map((l) => cleanLatexAndArtifacts(l))
    .filter(
      (l) =>
        l &&
        !/^##/.test(l) &&
        !/Shadow the Tongue Twister/i.test(l) &&
        !/小语的彩蛋/.test(l) &&
        !/Would you like to learn/i.test(l)
    );

  const pinyinLines = lines.filter((l) => looksLikePinyinLine(l));
  const hanziLines = lines.filter((l) => hasCjk(l));
  const enLines = lines.filter((l) => !hasCjk(l) && !looksLikePinyinLine(l));

  if (hanziLines.length === 0) return null;
  return {
    title: 'Đọc đuổi Rào khẩu lệnh (Shadowing)',
    pinyin: pinyinLines.join(' '),
    hanzi: hanziLines.join(' '),
    translation: enLines.join(' '),
  };
}

function extractCulturalBonus(lessonBody: string): CulturalBonus | null {
  const match = lessonBody.match(/^##\s*小语的彩蛋[\s\S]*?(?=^##\s*(?:学习小结|目标|$))/m);
  if (!match) return null;
  const lines = match[0]
    .split(/\r?\n/)
    .map((l) => cleanLatexAndArtifacts(l))
    .filter((l) => l && !/^##\s*小语的彩蛋/.test(l) && !/^Xiaoyu's Bonus/i.test(l));

  if (lines.length === 0) return null;
  return {
    title: lines[0].replace(/^#+\s*/, '').trim(),
    content: lines.slice(1, 5).join('\n'),
  };
}

function extractComprehensiveExercises(lessonBody: string): TextbookExercise[] {
  const match = lessonBody.match(/^##\s*综合练习[\s\S]*?(?=^##\s*(?:课堂活动|跟读绕口令|小语的彩蛋|学习小结|$))/m);
  if (!match) return [];
  const lines = match[0]
    .split(/\r?\n/)
    .map((l) => cleanLatexAndArtifacts(l))
    .filter((l) => l && !/^##\s*综合练习/.test(l));

  const questions = lines.filter((l) => /^\(\d+\)/.test(l));
  if (questions.length === 0) return [];
  return [
    {
      prompt: 'Bài tập tổng hợp giáo trình',
      options: lines.filter((l) => /^[A-E]\s+/.test(l)),
      questions: questions.slice(0, 8),
    },
  ];
}

export async function importTextbookMarkdown(
  filePath: string,
  hskLevel: number
): Promise<{ lessonsImported: number; enrichedExamples: number }> {
  const mdText = fs.readFileSync(filePath, 'utf-8');
  const tocMap = parseToc(mdText);

  const objMatches = Array.from(mdText.matchAll(/^##\s*目标\s*Objectives/gm));
  let lessonsImported = 0;

  const upsertLesson = db.prepare(`
    INSERT INTO lessons (
      hsk_level, lesson_number, title_zh, title_en, title_vi, page_number,
      objectives_json, dialogues_json, grammar_json, tongue_twister_json,
      cultural_bonus_json, exercises_json
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(hsk_level, lesson_number) DO UPDATE SET
      title_zh = excluded.title_zh,
      title_en = excluded.title_en,
      title_vi = excluded.title_vi,
      page_number = excluded.page_number,
      objectives_json = excluded.objectives_json,
      dialogues_json = excluded.dialogues_json,
      grammar_json = excluded.grammar_json,
      tongue_twister_json = excluded.tongue_twister_json,
      cultural_bonus_json = excluded.cultural_bonus_json,
      exercises_json = excluded.exercises_json
  `);

  db.exec('BEGIN');
  try {
    for (let i = 0; i < objMatches.length; i++) {
      const lessonNumber = i + 1;
      const objStart = objMatches[i].index ?? 0;
      // Cut off at next lesson's header/objectives (look slightly back before next objective for lesson title, so cut cleanly before next objective minus 120 chars or next lesson title)
      let nextBoundary =
        i + 1 < objMatches.length ? (objMatches[i + 1].index ?? mdText.length) : mdText.length;
      if (i + 1 < objMatches.length) {
        const preWindow = mdText.slice(Math.max(objStart, nextBoundary - 280), nextBoundary);
        const relStop = preWindow.search(/^(?:#\s|##\s*\d+\s*$|##\s*学习小结)/m);
        if (relStop !== -1) {
          nextBoundary = Math.max(objStart, nextBoundary - 280) + relStop;
        }
      }

      const lessonSlice = mdText.slice(objStart, nextBoundary);
      const objEnd = lessonSlice.search(/^##\s*(?:课文|热身|Text)/m);
      const objSection = objEnd !== -1 ? lessonSlice.slice(0, objEnd) : lessonSlice.slice(0, 600);

      const toc = tocMap.get(lessonNumber);
      const objectives = extractObjectives(objSection);
      const dialogues = extractDialogues(lessonSlice);
      const grammar = extractGrammarPoints(lessonSlice, toc?.grammarTitles || []);
      const tongueTwister = extractTongueTwister(lessonSlice);
      const culturalBonus = extractCulturalBonus(lessonSlice);
      const exercises = extractComprehensiveExercises(lessonSlice);

      const fallbackMeta = hskLevel === 1 ? HSK1_LESSON_META[lessonNumber] : undefined;
      const titleZh =
        (toc?.titleZh && !/^第\d+课$/.test(toc.titleZh) ? toc.titleZh : fallbackMeta?.zh) ||
        `第${lessonNumber}课`;
      const titleEn = toc?.titleEn || fallbackMeta?.en || `Lesson ${lessonNumber}`;
      const titleVi = fallbackMeta?.vi || titleEn || titleZh;

      upsertLesson.run(
        hskLevel,
        lessonNumber,
        titleZh,
        titleEn,
        titleVi,
        toc?.page || fallbackMeta?.page || String(lessonNumber),
        JSON.stringify(objectives),
        JSON.stringify(dialogues),
        JSON.stringify(grammar),
        tongueTwister ? JSON.stringify(tongueTwister) : null,
        culturalBonus ? JSON.stringify(culturalBonus) : null,
        JSON.stringify(exercises)
      );
      lessonsImported++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  // Enrich vocabulary with 2nd authentic textbook example when possible
  const enrichedExamples = enrichVocabExamplesFromLessons(hskLevel);

  const countRow = db
    .prepare('SELECT COUNT(*) as cnt FROM lessons WHERE hsk_level = ?')
    .get(hskLevel) as { cnt: number };

  db.prepare(`
    UPDATE hsk_levels
    SET lesson_count = ?, is_loaded = CASE WHEN ? > 0 THEN 1 ELSE is_loaded END, updated_at = datetime('now')
    WHERE level = ?
  `).run(countRow.cnt, countRow.cnt, hskLevel);

  console.log(
    `[TextbookImporter] HSK ${hskLevel} (${path.basename(filePath)}): ${lessonsImported} bài học, bổ sung ví dụ giáo trình cho ${enrichedExamples} từ`
  );

  return { lessonsImported, enrichedExamples };
}

export function enrichVocabExamplesFromLessons(hskLevel: number): number {
  const lessonRows = toPlainList<{
    lesson_number: number;
    dialogues_json: string;
    grammar_json: string;
  }>(
    db
      .prepare('SELECT lesson_number, dialogues_json, grammar_json FROM lessons WHERE hsk_level = ? ORDER BY lesson_number')
      .all(hskLevel)
  );

  interface CandidateSentence {
    lesson: number;
    hanzi: string;
    pinyin: string;
    gloss: string;
    meta: string;
  }

  const candidates: CandidateSentence[] = [];
  for (const l of lessonRows) {
    const dialogues = safeJsonParse<TextbookDialogue[]>(l.dialogues_json, []);
    for (const d of dialogues) {
      for (const line of d.lines) {
        if (line.hanzi.length >= 4 && line.hanzi.length <= 40) {
          candidates.push({
            lesson: l.lesson_number,
            hanzi: line.hanzi,
            pinyin: line.pinyin || '',
            gloss: line.en ? `Ngữ cảnh giáo trình: ${line.en}` : `Hội thoại Bài ${l.lesson_number}`,
            meta: `Giáo trình Bài ${l.lesson_number} · ${d.title}`,
          });
        }
      }
    }
    const grammars = safeJsonParse<GrammarPoint[]>(l.grammar_json, []);
    for (const g of grammars) {
      for (const ex of g.examples) {
        if (ex.hanzi.length >= 4 && ex.hanzi.length <= 40) {
          candidates.push({
            lesson: l.lesson_number,
            hanzi: ex.hanzi,
            pinyin: ex.pinyin || '',
            gloss: `Mẫu câu ngữ pháp (${g.title})`,
            meta: `Giáo trình Bài ${l.lesson_number} · Tiểu Ngữ Giảng Đường`,
          });
        }
      }
    }
  }

  const vocabRows = toPlainList<{
    id: number;
    primary_lesson: number;
    hanzi: string;
    examples_json: string;
  }>(
    db
      .prepare('SELECT id, primary_lesson, hanzi, examples_json FROM vocabulary WHERE hsk_level = ?')
      .all(hskLevel)
  );

  const updateExamples = db.prepare('UPDATE vocabulary SET examples_json = ? WHERE id = ?');
  let enriched = 0;

  db.exec('BEGIN');
  try {
    for (const v of vocabRows) {
      const existing = safeJsonParse<VocabExample[]>(v.examples_json, []);
      if (existing.length >= 2) continue;

      const firstHanzi = existing[0]?.hanzi || '';
      const sameLesson = candidates.find(
        (c) =>
          c.lesson === v.primary_lesson &&
          c.hanzi.includes(v.hanzi) &&
          c.hanzi !== firstHanzi
      );
      const anyLesson =
        sameLesson ||
        candidates.find((c) => c.hanzi.includes(v.hanzi) && c.hanzi !== firstHanzi);

      if (anyLesson) {
        const updated: VocabExample[] = [
          ...existing.slice(0, 1),
          {
            hanzi: anyLesson.hanzi,
            pinyin: anyLesson.pinyin,
            vi: anyLesson.gloss,
            source: 'textbook',
            meta: anyLesson.meta,
          },
        ];
        updateExamples.run(JSON.stringify(updated), v.id);
        enriched++;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return enriched;
}
