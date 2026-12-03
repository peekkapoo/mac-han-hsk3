import type { CalligraphyFont } from '../types';

export function detectTone(syllable: string): 1 | 2 | 3 | 4 | 5 {
  if (/[āēīōūǖ]/.test(syllable)) return 1;
  if (/[áéíóúǘ]/.test(syllable)) return 2;
  if (/[ǎěǐǒǔǚ]/.test(syllable)) return 3;
  if (/[àèìòùǜ]/.test(syllable)) return 4;
  return 5;
}

export function getToneColor(tone: 1 | 2 | 3 | 4 | 5): string {
  switch (tone) {
    case 1:
      return '#38BDF8'; // Thanh 1 - Sky Cyan (55)
    case 2:
      return '#2DD4BF'; // Thanh 2 - Seafoam Teal (35)
    case 3:
      return '#60A5FA'; // Thanh 3 - Ocean Blue (214)
    case 4:
      return '#818CF8'; // Thanh 4 - Cool Indigo (51)
    default:
      return '#94A3B8'; // Thanh nhẹ - Cool Slate
  }
}

export function getToneLabel(tone: 1 | 2 | 3 | 4 | 5): string {
  switch (tone) {
    case 1:
      return 'Thanh 1 (55 · Ngang cao)';
    case 2:
      return 'Thanh 2 (35 · Đi lên)';
    case 3:
      return 'Thanh 3 (214 · Trầm uốn)';
    case 4:
      return 'Thanh 4 (51 · Giáng dứt khoát)';
    default:
      return 'Thanh nhẹ (Khinh thanh)';
  }
}

export function splitPinyinTokens(pinyin: string): Array<{ text: string; tone: 1 | 2 | 3 | 4 | 5 }> {
  return pinyin
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((text) => ({ text, tone: detectTone(text) }));
}

const NUMBERED_VOWELS: Record<string, [string, string, string, string, string]> = {
  a: ['ā', 'á', 'ǎ', 'à', 'a'],
  e: ['ē', 'é', 'ě', 'è', 'e'],
  i: ['ī', 'í', 'ǐ', 'ì', 'i'],
  o: ['ō', 'ó', 'ǒ', 'ò', 'o'],
  u: ['ū', 'ú', 'ǔ', 'ù', 'u'],
  v: ['ǖ', 'ǘ', 'ǚ', 'ǜ', 'ü'],
  ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ', 'ü'],
};

export function applyToneToSyllable(base: string, tone: 1 | 2 | 3 | 4 | 5): string {
  const syl = base.trim().toLowerCase().replace(/u:/g, 'v');
  const idx = tone - 1;
  const pick = (ch: string) => NUMBERED_VOWELS[ch]?.[idx] ?? ch;
  let out = syl;
  if (out.includes('a')) out = out.replace('a', pick('a'));
  else if (out.includes('e')) out = out.replace('e', pick('e'));
  else if (out.includes('ou')) out = out.replace('o', pick('o'));
  else {
    const lastV = [...out].reduce((acc, c, i) => ('aeiouvü'.includes(c) ? i : acc), -1);
    if (lastV !== -1) {
      out = out.slice(0, lastV) + pick(out[lastV]) + out.slice(lastV + 1);
    }
  }
  return out.replace(/v/g, 'ü');
}

export function convertNumberedPinyinInput(raw: string): string {
  return raw
    .replace(/u:/gi, 'v')
    .split(/(\s+)/)
    .map((seg) => {
      const m = seg.match(/^([a-zA-Zvü]+)([1-5])$/);
      if (!m) return seg;
      return applyToneToSyllable(m[1], Number(m[2]) as 1 | 2 | 3 | 4 | 5);
    })
    .join('');
}

export function getToneSandhiHints(hanzi: string, pinyin: string): string[] {
  const hints: string[] = [];
  if (hanzi.includes('一') && hanzi.length > 1) {
    hints.push('Biến điệu "一 (yī)": đứng trước thanh 4 đọc thành yí; trước thanh 1/2/3 đọc thành yì.');
  }
  if (hanzi.includes('不') && hanzi.length > 1) {
    hints.push('Biến điệu "不 (bù)": đứng trước thanh 4 đọc thành bú (ví dụ: 不是 bú shì).');
  }
  const tokens = pinyin.trim().split(/\s+/);
  for (let i = 0; i < tokens.length - 1; i++) {
    if (detectTone(tokens[i]) === 3 && detectTone(tokens[i + 1]) === 3) {
      hints.push('Biến điệu hai thanh 3 liền nhau: chữ đầu đọc như thanh 2 (ví dụ: 你好 nǐ hǎo → ní hǎo).');
      break;
    }
  }
  return hints;
}

export function getCalligraphyFontClass(font: CalligraphyFont): string {
  if (font === 'ma-shan-zheng') return 'font-brush';
  if (font === 'lxgw-wenkai') return 'font-kaiti';
  return 'font-sans-sc';
}

export function extractCjkChars(text: string): string[] {
  return Array.from(text).filter((ch) => /[\u4e00-\u9fff]/.test(ch));
}
