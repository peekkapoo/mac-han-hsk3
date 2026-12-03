import { db, safeJsonParse, toPlain, toPlainList } from '../db.js';
import type {
  CharComponentBreakdown,
  CharMnemonic,
  ErrorCategory,
  ExerciseMode,
  VocabExample,
  VocabRecord,
} from '../types.js';
import { ERROR_CATEGORY_META, logError, recordRemediationSuccess } from './errorService.js';
import { reviewVocabSrs } from './srsService.js';

// Visual / orthographic confusion groups curated for HSK 1 & beginners (Dehaene 2009 / Sun 2006)
export const CONFUSION_GROUPS: string[][] = [
  ['买', '卖'],
  ['人', '大', '太', '天', '夫'],
  ['午', '牛', '干', '千'],
  ['日', '目', '白', '百'],
  ['他', '她', '它'],
  ['哪', '那', '那儿', '哪儿'],
  ['喝', '吃'],
  ['开', '关', '天'],
  ['上', '下'],
  ['子', '字', '了'],
  ['问', '间', '们', '门'],
  ['本', '体', '休', '木'],
  ['课', '说', '话', '谁', '请', '谢', '读'],
  ['电', '田'],
  ['早', '星', '是'],
  ['几', '儿'],
  ['米', '来'],
  ['坐', '做'],
  ['多', '少'],
  ['冷', '热'],
  ['前', '后'],
  ['男', '女'],
  ['书', '写'],
  ['见', '现', '视'],
  ['好', '妈', '姐', '妹', '她'],
  ['茶', '菜'],
  ['钱', '块'],
  ['猫', '狗'],
  ['今', '明', '昨'],
  ['有', '没', '没有'],
];

const TONE_MAP: Record<string, string> = {
  ā: 'a', á: 'a', ǎ: 'a', à: 'a',
  ē: 'e', é: 'e', ě: 'e', è: 'e',
  ī: 'i', í: 'i', ǐ: 'i', ì: 'i',
  ō: 'o', ó: 'o', ǒ: 'o', ò: 'o',
  ū: 'u', ú: 'u', ǔ: 'u', ù: 'u',
  ǖ: 'v', ǘ: 'v', ǚ: 'v', ǜ: 'v', ü: 'v',
};

export function normalizePinyinDisplay(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function stripTonesAndSpaces(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/g, (ch) => TONE_MAP[ch] || ch)
    .replace(/[1-5'\s]/g, '');
}

const NUMBERED_TONE_VOWELS: Record<string, [string, string, string, string, string]> = {
  a: ['ā', 'á', 'ǎ', 'à', 'a'],
  e: ['ē', 'é', 'ě', 'è', 'e'],
  i: ['ī', 'í', 'ǐ', 'ì', 'i'],
  o: ['ō', 'ó', 'ǒ', 'ò', 'o'],
  u: ['ū', 'ú', 'ǔ', 'ù', 'u'],
  v: ['ǖ', 'ǘ', 'ǚ', 'ǜ', 'ü'],
  ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ', 'ü'],
};

export function numberedPinyinToMarks(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/u:/g, 'v')
    .split(/\s+/)
    .map((tok) => {
      const m = tok.match(/^([a-zvü]+)([1-5])$/);
      if (!m) return tok.replace(/v/g, 'ü');
      let syl = m[1];
      const toneIdx = parseInt(m[2], 10) - 1;
      const pick = (ch: string) => NUMBERED_TONE_VOWELS[ch]?.[toneIdx] ?? ch;

      if (syl.includes('a')) syl = syl.replace('a', pick('a'));
      else if (syl.includes('e')) syl = syl.replace('e', pick('e'));
      else if (syl.includes('ou')) syl = syl.replace('o', pick('o'));
      else {
        const lastVowelIdx = [...syl].reduce(
          (acc, c, i) => ('aeiouvü'.includes(c) ? i : acc),
          -1
        );
        if (lastVowelIdx !== -1) {
          const ch = syl[lastVowelIdx];
          syl = syl.slice(0, lastVowelIdx) + pick(ch) + syl.slice(lastVowelIdx + 1);
        }
      }
      return syl.replace(/v/g, 'ü');
    })
    .join(' ');
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function mapVocabRow(r: Record<string, unknown>): VocabRecord {
  return {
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
    radicals: safeJsonParse<CharComponentBreakdown[]>(String(r.radicals_json || '[]'), []),
    mnemonic_raw: String(r.mnemonic_raw || ''),
    mnemonics: safeJsonParse<CharMnemonic[]>(String(r.mnemonic_json || '[]'), []),
    examples: safeJsonParse<VocabExample[]>(String(r.examples_json || '[]'), []),
    book_page: String(r.book_page || ''),
    category: String(r.category || 'Từ vựng chính'),
    unresolved_errors: Number(r.unresolved_errors ?? 0),
  };
}

export interface GeneratedQuestion {
  questionId: string;
  vocabId: number;
  lesson: number;
  mode: ExerciseMode;
  subType:
    | 'hanzi_to_vi'
    | 'vi_to_hanzi'
    | 'audio_to_pinyin_choice'
    | 'audio_to_pinyin_input'
    | 'lookalike_choice'
    | 'radical_identify'
    | 'contextual_cloze'
    | 'stroke_write';
  promptTitle: string;
  promptText: string;
  promptSubtext?: string;
  audioText?: string;
  hanzi: string;
  pinyin: string;
  hanViet: string;
  meaningVi: string;
  options?: Array<{ value: string; label: string; sublabel?: string }>;
  expectedAnswer: string;
  expectedErrorCategory: ErrorCategory;
  targetChars?: string[];
  slaBadge: string;
  hint: string;
}

function buildToneDistractors(targetPinyin: string, allVocab: VocabRecord[]): string[] {
  const firstSyl = targetPinyin.split(' ')[0].replace(/['’]/g, '');
  const base = stripTonesAndSpaces(firstSyl);
  const variants = [1, 2, 3, 4]
    .map((t) => numberedPinyinToMarks(`${base}${t}`))
    .filter((v) => normalizePinyinDisplay(v) !== normalizePinyinDisplay(targetPinyin));

  const rest = targetPinyin.includes(' ') ? ' ' + targetPinyin.split(' ').slice(1).join(' ') : '';
  const combined = variants.map((v) => `${v}${rest}`);

  const others = shuffle(
    allVocab
      .filter((v) => v.pinyin !== targetPinyin)
      .slice(0, 40)
      .map((v) => v.pinyin)
  );

  return Array.from(new Set([...combined, ...others])).slice(0, 3);
}

function buildOrthographicDistractors(target: VocabRecord, allVocab: VocabRecord[]): VocabRecord[] {
  const matchingGroupChars = new Set<string>();
  for (const grp of CONFUSION_GROUPS) {
    if (grp.some((g) => target.hanzi.includes(g) || g === target.hanzi)) {
      grp.forEach((g) => matchingGroupChars.add(g));
    }
  }

  const sameLengthOrGroup = allVocab.filter(
    (v) =>
      v.id !== target.id &&
      (matchingGroupChars.has(v.hanzi) ||
        [...v.hanzi].some((c) => matchingGroupChars.has(c)) ||
        v.hanzi.length === target.hanzi.length)
  );

  return shuffle(sameLengthOrGroup).slice(0, 3);
}

function buildQuestionForWord(
  word: VocabRecord,
  mode: ExerciseMode,
  allVocab: VocabRecord[],
  forcedCategory?: ErrorCategory
): GeneratedQuestion {
  let effectiveMode = mode;
  if (mode === 'error_remediation' && forcedCategory) {
    if (forcedCategory === 'tone_error' || forcedCategory === 'pinyin_initial_final') {
      effectiveMode = 'listening_tone';
    } else if (forcedCategory === 'orthographic_confusion') {
      effectiveMode = 'orthographic_radical';
    } else if (forcedCategory === 'usage_context') {
      effectiveMode = 'contextual_cloze';
    } else if (forcedCategory === 'stroke_order') {
      effectiveMode = 'stroke_production';
    } else {
      effectiveMode = 'receptive_productive';
    }
  }

  const sameLenPool = shuffle(
    allVocab.filter((v) => v.id !== word.id && v.meaning_vi !== word.meaning_vi)
  );
  const hintStory = word.mnemonics[0]?.story || word.radicals_raw || word.han_viet;

  if (effectiveMode === 'listening_tone') {
    const useInput = Math.random() < 0.35;
    if (useInput) {
      return {
        questionId: `q-${word.id}-lti-${Math.random().toString(36).slice(2, 7)}`,
        vocabId: word.id,
        lesson: word.primary_lesson,
        mode,
        subType: 'audio_to_pinyin_input',
        promptTitle: 'Nghe phát âm & gõ Pinyin chuẩn thanh điệu',
        promptText: `${word.hanzi} — "${word.meaning_vi}"`,
        promptSubtext: 'Có thể gõ số thanh điệu (vd: ni3 hao3 → nǐ hǎo)',
        audioText: word.hanzi,
        hanzi: word.hanzi,
        pinyin: word.pinyin,
        hanViet: word.han_viet,
        meaningVi: word.meaning_vi,
        expectedAnswer: word.pinyin,
        expectedErrorCategory: 'tone_error',
        slaBadge: 'Kadota (2019) · Nhận thức âm vị & thanh điệu',
        hint: `Âm Hán Việt: ${word.han_viet}`,
      };
    }

    const dist = buildToneDistractors(word.pinyin, allVocab);
    const options = shuffle([
      { value: word.pinyin, label: word.pinyin },
      ...dist.map((d) => ({ value: d, label: d })),
    ]);

    return {
      questionId: `q-${word.id}-ltc-${Math.random().toString(36).slice(2, 7)}`,
      vocabId: word.id,
      lesson: word.primary_lesson,
      mode,
      subType: 'audio_to_pinyin_choice',
      promptTitle: 'Nghe âm thanh và chọn đúng Pinyin & thanh điệu',
      promptText: `Nghĩa: ${word.meaning_vi}`,
      promptSubtext: 'Chú ý phân biệt thanh điệu và âm bật hơi',
      audioText: word.hanzi,
      hanzi: word.hanzi,
      pinyin: word.pinyin,
      hanViet: word.han_viet,
      meaningVi: word.meaning_vi,
      options,
      expectedAnswer: word.pinyin,
      expectedErrorCategory: 'tone_error',
      slaBadge: 'Sun (2006) · Phân biệt thanh điệu',
      hint: `Âm Hán Việt: ${word.han_viet}`,
    };
  }

  if (effectiveMode === 'orthographic_radical') {
    const firstBreak = word.radicals[0];
    const mainRadical = firstBreak?.parts.find((p) => p.role === 'radical' && p.symbol);

    if (mainRadical && Math.random() < 0.45) {
      const candidateRadicals = [
        { symbol: '亻', name: 'nhân đứng (người)' },
        { symbol: '口', name: 'khẩu (miệng)' },
        { symbol: '讠', name: 'ngôn (lời nói)' },
        { symbol: '女', name: 'nữ (phụ nữ)' },
        { symbol: '宀', name: 'miên (mái nhà)' },
        { symbol: '氵', name: 'thủy (nước)' },
        { symbol: '木', name: 'mộc (cây/gỗ)' },
        { symbol: '心', name: 'tâm (tim)' },
        { symbol: '日', name: 'nhật (mặt trời)' },
        { symbol: '饣', name: 'thực (ăn)' },
        { symbol: '辶', name: 'sước (bước đi)' },
      ].filter((r) => r.symbol !== mainRadical.symbol);

      const correctVal = `${mainRadical.symbol} ${mainRadical.name}`;
      const options = shuffle([
        { value: correctVal, label: correctVal, sublabel: mainRadical.meaning },
        ...shuffle(candidateRadicals)
          .slice(0, 3)
          .map((r) => ({ value: `${r.symbol} ${r.name}`, label: `${r.symbol} ${r.name}` })),
      ]);

      return {
        questionId: `q-${word.id}-rad-${Math.random().toString(36).slice(2, 7)}`,
        vocabId: word.id,
        lesson: word.primary_lesson,
        mode,
        subType: 'radical_identify',
        promptTitle: 'Nhận diện bộ thủ ngữ nghĩa cốt lõi',
        promptText: firstBreak.char || word.hanzi,
        promptSubtext: `Từ "${word.hanzi}" (${word.pinyin} · ${word.meaning_vi}) mang bộ thủ chính nào?`,
        audioText: word.hanzi,
        hanzi: word.hanzi,
        pinyin: word.pinyin,
        hanViet: word.han_viet,
        meaningVi: word.meaning_vi,
        options,
        expectedAnswer: correctVal,
        expectedErrorCategory: 'orthographic_confusion',
        slaBadge: 'Dehaene (2009) · Giải mã bộ thủ & hình vị',
        hint: hintStory,
      };
    }

    const distractors = buildOrthographicDistractors(word, allVocab);
    const options = shuffle([
      { value: word.hanzi, label: word.hanzi },
      ...distractors.map((d) => ({ value: d.hanzi, label: d.hanzi })),
    ]);

    return {
      questionId: `q-${word.id}-look-${Math.random().toString(36).slice(2, 7)}`,
      vocabId: word.id,
      lesson: word.primary_lesson,
      mode,
      subType: 'lookalike_choice',
      promptTitle: 'Phân biệt Hán tự có nét tương đồng',
      promptText: word.meaning_vi,
      promptSubtext: `Pinyin: ${word.pinyin} · Hán Việt: ${word.han_viet}`,
      audioText: word.hanzi,
      hanzi: word.hanzi,
      pinyin: word.pinyin,
      hanViet: word.han_viet,
      meaningVi: word.meaning_vi,
      options,
      expectedAnswer: word.hanzi,
      expectedErrorCategory: 'orthographic_confusion',
      slaBadge: 'Dehaene (2009) · Đối chiếu cặp chữ dễ nhầm',
      hint: hintStory,
    };
  }

  if (effectiveMode === 'contextual_cloze') {
    const exWithWord = word.examples.find((ex) => ex.hanzi.includes(word.hanzi));
    if (exWithWord) {
      const masked = exWithWord.hanzi.replace(word.hanzi, ' ______ ');
      const dist = sameLenPool
        .filter((d) => d.primary_lesson <= word.primary_lesson + 2)
        .slice(0, 3);
      const options = shuffle([
        { value: word.hanzi, label: word.hanzi, sublabel: word.pinyin },
        ...dist.map((d) => ({ value: d.hanzi, label: d.hanzi, sublabel: d.pinyin })),
      ]);

      return {
        questionId: `q-${word.id}-cloze-${Math.random().toString(36).slice(2, 7)}`,
        vocabId: word.id,
        lesson: word.primary_lesson,
        mode,
        subType: 'contextual_cloze',
        promptTitle: 'Điền từ thích hợp vào ngữ cảnh câu',
        promptText: masked,
        promptSubtext: exWithWord.vi || `Chọn từ phù hợp với nghĩa "${word.meaning_vi}"`,
        audioText: exWithWord.hanzi,
        hanzi: word.hanzi,
        pinyin: word.pinyin,
        hanViet: word.han_viet,
        meaningVi: word.meaning_vi,
        options,
        expectedAnswer: word.hanzi,
        expectedErrorCategory: 'usage_context',
        slaBadge: 'Nation (2022) · Ngữ cảnh & Collocation',
        hint: `Gợi ý nghĩa: ${word.meaning_vi} (${word.han_viet})`,
      };
    }
  }

  if (effectiveMode === 'stroke_production') {
    const chars = Array.from(word.hanzi).filter((c) => /[\u4e00-\u9fff]/.test(c));
    return {
      questionId: `q-${word.id}-stroke-${Math.random().toString(36).slice(2, 7)}`,
      vocabId: word.id,
      lesson: word.primary_lesson,
      mode,
      subType: 'stroke_write',
      promptTitle: 'Tập viết Hán tự đúng thứ tự nét (Bút thuận)',
      promptText: word.meaning_vi,
      promptSubtext: `${word.pinyin} · Hán Việt: ${word.han_viet}`,
      audioText: word.hanzi,
      hanzi: word.hanzi,
      pinyin: word.pinyin,
      hanViet: word.han_viet,
      meaningVi: word.meaning_vi,
      expectedAnswer: word.hanzi,
      expectedErrorCategory: 'stroke_order',
      targetChars: chars,
      slaBadge: 'Ký ức vận động nét · Tập viết trực tiếp',
      hint: hintStory,
    };
  }

  // Default: Nation (2022) Bidirectional Receptive & Productive Recall
  const productive = Math.random() < 0.45;
  if (productive) {
    const distractors = buildOrthographicDistractors(word, allVocab);
    const options = shuffle([
      { value: word.hanzi, label: word.hanzi },
      ...distractors.map((d) => ({ value: d.hanzi, label: d.hanzi })),
    ]);

    return {
      questionId: `q-${word.id}-prod-${Math.random().toString(36).slice(2, 7)}`,
      vocabId: word.id,
      lesson: word.primary_lesson,
      mode,
      subType: 'vi_to_hanzi',
      promptTitle: 'Truy hồi chủ động (Việt → Hán tự)',
      promptText: word.meaning_vi,
      promptSubtext: `Hán Việt: ${word.han_viet} · Pinyin: ${word.pinyin}`,
      audioText: word.hanzi,
      hanzi: word.hanzi,
      pinyin: word.pinyin,
      hanViet: word.han_viet,
      meaningVi: word.meaning_vi,
      options,
      expectedAnswer: word.hanzi,
      expectedErrorCategory: 'meaning_confusion',
      slaBadge: 'Nation (2022) · Truy hồi 2 chiều (Productive)',
      hint: hintStory,
    };
  }

  const options = shuffle([
    { value: word.meaning_vi, label: word.meaning_vi },
    ...sameLenPool.slice(0, 3).map((d) => ({ value: d.meaning_vi, label: d.meaning_vi })),
  ]);

  return {
    questionId: `q-${word.id}-rec-${Math.random().toString(36).slice(2, 7)}`,
    vocabId: word.id,
    lesson: word.primary_lesson,
    mode,
    subType: 'hanzi_to_vi',
    promptTitle: 'Nhận diện nghĩa từ (Thuần Hán tự → Việt)',
    promptText: word.hanzi,
    promptSubtext: `Bài ${word.primary_lesson}`,
    audioText: word.hanzi,
    hanzi: word.hanzi,
    pinyin: word.pinyin,
    hanViet: word.han_viet,
    meaningVi: word.meaning_vi,
    options,
    expectedAnswer: word.meaning_vi,
    expectedErrorCategory: 'meaning_confusion',
    slaBadge: 'Nation (2022) + Dehaene (2009) · Truy hồi tiếp nhận',
    hint: hintStory,
  };
}

export function generateExerciseSession(params: {
  hskLevel?: number;
  lesson?: number;
  scope?: 'lesson' | 'srs_due' | 'errors' | 'all';
  mode?: ExerciseMode;
  count?: number;
  vocabIds?: number[];
}): GeneratedQuestion[] {
  const hskLevel = params.hskLevel ?? 1;
  const count = Math.min(30, Math.max(3, params.count ?? 10));
  const mode: ExerciseMode = params.mode ?? 'receptive_productive';
  const scope = params.scope ?? (mode === 'error_remediation' ? 'errors' : 'all');

  const allVocab = toPlainList<Record<string, unknown>>(
    db.prepare('SELECT * FROM vocabulary WHERE hsk_level = ?').all(hskLevel)
  ).map(mapVocabRow);

  if (allVocab.length === 0) return [];

  let pool: Array<{ word: VocabRecord; dominantError?: ErrorCategory }> = [];

  if (params.vocabIds && params.vocabIds.length > 0) {
    const idSet = new Set(params.vocabIds);
    pool = allVocab.filter((v) => idSet.has(v.id)).map((w) => ({ word: w }));
  } else if (scope === 'errors' || mode === 'error_remediation') {
    const errRows = toPlainList<{
      vocab_id: number;
      error_category: ErrorCategory;
      cnt: number;
    }>(
      db
        .prepare(`
        SELECT vocab_id, error_category, COUNT(*) AS cnt
        FROM error_logs
        WHERE hsk_level = ? AND resolved = 0 AND vocab_id IS NOT NULL
        GROUP BY vocab_id
        ORDER BY cnt DESC, MAX(created_at) DESC
      `)
        .all(hskLevel)
    );

    const vocabMap = new Map(allVocab.map((v) => [v.id, v]));
    for (const er of errRows) {
      const w = vocabMap.get(er.vocab_id);
      if (w) pool.push({ word: w, dominantError: er.error_category });
    }

    // Supplement with leech or due words if open errors < count
    if (pool.length < count) {
      const existingIds = new Set(pool.map((p) => p.word.id));
      const leeches = toPlainList<{ vocab_id: number }>(
        db
          .prepare(`
          SELECT s.vocab_id FROM srs_states s
          JOIN vocabulary v ON v.id = s.vocab_id
          WHERE v.hsk_level = ? AND (s.status = 'leech' OR s.next_review_at <= datetime('now'))
          ORDER BY s.lapses DESC, s.wrong_count DESC
        `)
          .all(hskLevel)
      );
      for (const l of leeches) {
        if (!existingIds.has(l.vocab_id) && vocabMap.has(l.vocab_id)) {
          pool.push({ word: vocabMap.get(l.vocab_id)!, dominantError: 'meaning_confusion' });
          existingIds.add(l.vocab_id);
        }
      }
    }

    // Fallback to hardest/first lesson words if brand new user has 0 errors
    if (pool.length === 0) {
      pool = shuffle(allVocab)
        .slice(0, count)
        .map((w) => ({ word: w }));
    }
  } else if (scope === 'srs_due') {
    const dueIds = toPlainList<{ vocab_id: number }>(
      db
        .prepare(`
        SELECT v.id AS vocab_id
        FROM vocabulary v
        LEFT JOIN srs_states s ON s.vocab_id = v.id
        WHERE v.hsk_level = ?
          AND (s.next_review_at IS NULL OR s.next_review_at <= datetime('now') OR s.status IN ('learning','leech'))
        ORDER BY
          CASE WHEN s.next_review_at <= datetime('now') THEN 0 ELSE 1 END,
          v.primary_lesson ASC, v.stt ASC
      `)
        .all(hskLevel)
    ).map((r) => r.vocab_id);

    const vocabMap = new Map(allVocab.map((v) => [v.id, v]));
    pool = dueIds
      .map((id) => vocabMap.get(id))
      .filter((v): v is VocabRecord => Boolean(v))
      .map((w) => ({ word: w }));
  } else if (params.lesson) {
    pool = shuffle(
      allVocab.filter(
        (v) => v.primary_lesson === params.lesson || v.lessons.includes(params.lesson!)
      )
    ).map((w) => ({ word: w }));
  } else {
    pool = shuffle(allVocab).map((w) => ({ word: w }));
  }

  const selected = pool.slice(0, count);
  return selected.map((item) =>
    buildQuestionForWord(item.word, mode, allVocab, item.dominantError)
  );
}

export function submitExerciseAnswer(payload: {
  vocabId: number;
  mode: ExerciseMode;
  subType: string;
  userAnswer: string;
  expectedAnswer: string;
  expectedErrorCategory: ErrorCategory;
  promptText?: string;
  strokeMistakes?: number;
}) {
  const vocabRow = toPlain<Record<string, unknown>>(
    db.prepare('SELECT * FROM vocabulary WHERE id = ?').get(payload.vocabId)
  );
  if (!vocabRow) {
    throw new Error('Vocabulary not found');
  }
  const vocab = mapVocabRow(vocabRow);

  let isCorrect = false;
  let classifiedCategory: ErrorCategory = payload.expectedErrorCategory;

  if (payload.subType === 'stroke_write') {
    const mistakes = payload.strokeMistakes ?? 0;
    isCorrect = mistakes <= 2;
    classifiedCategory = 'stroke_order';
  } else if (payload.subType === 'audio_to_pinyin_input' || payload.subType === 'audio_to_pinyin_choice') {
    const normalizedUser = normalizePinyinDisplay(numberedPinyinToMarks(payload.userAnswer));
    const normalizedExp = normalizePinyinDisplay(payload.expectedAnswer);
    isCorrect = normalizedUser === normalizedExp;

    if (!isCorrect) {
      const baseUser = stripTonesAndSpaces(normalizedUser);
      const baseExp = stripTonesAndSpaces(normalizedExp);
      classifiedCategory = baseUser === baseExp ? 'tone_error' : 'pinyin_initial_final';
    }
  } else {
    isCorrect = payload.userAnswer.trim() === payload.expectedAnswer.trim();
  }

  if (isCorrect) {
    reviewVocabSrs(vocab.id, 3, { exerciseType: payload.subType });
    recordRemediationSuccess(vocab.id, classifiedCategory);
  } else {
    reviewVocabSrs(vocab.id, 1, {
      exerciseType: payload.subType,
      errorCategory: classifiedCategory,
      promptText: payload.promptText || vocab.hanzi,
    });
    // Also record the exact userAnswer -> expectedAnswer pair for confusion analytics
    db.prepare(`
      UPDATE error_logs
      SET user_answer = ?, expected_answer = ?, error_category = ?
      WHERE id = (SELECT MAX(id) FROM error_logs WHERE vocab_id = ?)
    `).run(
      payload.userAnswer || '(trống)',
      payload.expectedAnswer,
      classifiedCategory,
      vocab.id
    );
  }

  const categoryMeta = ERROR_CATEGORY_META[classifiedCategory];

  return {
    correct: isCorrect,
    classifiedCategory,
    categoryLabel: categoryMeta.label,
    recommendation: categoryMeta.recommendation,
    vocab: {
      id: vocab.id,
      hanzi: vocab.hanzi,
      pinyin: vocab.pinyin,
      hanViet: vocab.han_viet,
      meaningVi: vocab.meaning_vi,
      radicals: vocab.radicals,
      mnemonics: vocab.mnemonics,
      examples: vocab.examples,
    },
  };
}
