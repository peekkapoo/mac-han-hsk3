import { AlertCircle, Volume2, Wind } from 'lucide-react';
import {
  FINALS,
  INITIALS,
  type ArticulationPlace,
  type PhonemeMeta,
} from '../../data/pinyinChartData';
import { playTonePitchContour, speakChinese } from '../../utils/audio';
import { getToneColor } from '../../utils/pinyin';

interface ArticulationLabProps {
  selectedKind: 'initial' | 'final';
  selectedId: string;
  onSelectPhoneme: (id: string, kind: 'initial' | 'final') => void;
  audioSpeed: number;
  mode: 'mouth' | 'tones';
}

function getTonguePath(place: ArticulationPlace): {
  d: string;
  contactPoint: { cx: number; cy: number } | null;
  label: string;
} {
  switch (place) {
    case 'bilabial':
      return {
        d: 'M 75 188 Q 130 165 190 175 Q 230 185 245 225',
        contactPoint: { cx: 48, cy: 146 },
        label: 'Hai môi khép chạm nhau',
      };
    case 'labiodental':
      return {
        d: 'M 75 188 Q 135 168 190 176 Q 230 186 245 225',
        contactPoint: { cx: 64, cy: 138 },
        label: 'Răng trên chạm môi dưới',
      };
    case 'dental_sibilant':
      return {
        d: 'M 68 140 Q 120 148 185 168 Q 225 182 245 225',
        contactPoint: { cx: 70, cy: 134 },
        label: 'Đầu lưỡi thẳng chạm mặt sau răng cửa trên',
      };
    case 'alveolar':
      return {
        d: 'M 86 122 Q 135 144 190 168 Q 225 182 245 225',
        contactPoint: { cx: 88, cy: 118 },
        label: 'Đầu lưỡi nâng chạm lợi trên',
      };
    case 'retroflex':
      return {
        d: 'M 116 108 Q 100 132 150 156 Q 210 175 245 225',
        contactPoint: { cx: 118, cy: 102 },
        label: 'Đầu lưỡi uốn cong lên ngạc cứng',
      };
    case 'alveolo_palatal':
      return {
        d: 'M 68 168 Q 128 106 185 135 Q 225 165 245 225',
        contactPoint: { cx: 136, cy: 103 },
        label: 'Mặt lưỡi nâng áp ngạc cứng, đầu lưỡi tì răng dưới',
      };
    case 'velar':
      return {
        d: 'M 90 182 Q 145 160 198 112 Q 232 130 245 225',
        contactPoint: { cx: 196, cy: 106 },
        label: 'Cuống lưỡi nâng chạm ngạc mềm',
      };
    case 'vowel_front':
      return {
        d: 'M 72 162 Q 125 128 182 156 Q 222 178 245 225',
        contactPoint: null,
        label: 'Thân lưỡi đẩy về trước khoang miệng',
      };
    case 'vowel_back':
      return {
        d: 'M 95 184 Q 155 150 202 138 Q 230 165 245 225',
        contactPoint: null,
        label: 'Thân lưỡi rút về sau, nâng hướng ngạc mềm',
      };
    default:
      return {
        d: 'M 80 180 Q 140 164 195 170 Q 228 182 245 225',
        contactPoint: null,
        label: 'Lưỡi hạ thấp tự nhiên giữa khoang miệng',
      };
  }
}

function VocalTractDiagram({ phoneme }: { phoneme: PhonemeMeta }) {
  const tongue = getTonguePath(phoneme.place);

  return (
    <div className="ui-subtle rounded-2xl p-4 flex flex-col items-center">
      <div className="w-full flex items-center justify-between text-xs mb-2">
        <span className="font-semibold text-[var(--text-primary)]">Mặt cắt dọc khoang miệng</span>
        <span className="font-ipa font-semibold text-sky-400">[{phoneme.ipa}]</span>
      </div>

      <svg viewBox="0 0 300 240" className="w-full max-w-[300px] h-auto">
        {/* Head outline */}
        <path
          d="M 55 75 Q 70 40 155 40 Q 245 45 260 140 L 260 225"
          fill="none"
          stroke="#475569"
          strokeWidth="2"
        />
        {/* Nasal passage */}
        <path
          d="M 65 88 Q 130 65 205 88"
          fill="none"
          stroke={phoneme.nasal ? '#2DD4BF' : 'rgba(148,163,184,0.22)'}
          strokeWidth={phoneme.nasal ? 3 : 1.5}
          strokeDasharray={phoneme.nasal ? '5 3' : undefined}
        />
        {/* Hard & soft palate */}
        <path
          d="M 76 122 Q 128 84 196 102 Q 220 112 225 135"
          fill="none"
          stroke="#94A3B8"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Upper & Lower teeth */}
        <rect
          x="66"
          y="122"
          width="8"
          height="14"
          rx="2"
          fill="#E2E8F0"
          stroke="#64748B"
          strokeWidth="1.2"
        />
        <rect
          x="68"
          y="158"
          width="8"
          height="13"
          rx="2"
          fill="#E2E8F0"
          stroke="#64748B"
          strokeWidth="1.2"
        />
        {/* Upper & lower lips in cool ocean vector */}
        <ellipse
          cx="52"
          cy={phoneme.rounded === 'round' ? 136 : 132}
          rx={phoneme.rounded === 'round' ? 10 : 7}
          ry="7"
          fill="rgba(14,165,233,0.22)"
          stroke="#38BDF8"
          strokeWidth="1.6"
        />
        <ellipse
          cx="52"
          cy={phoneme.rounded === 'round' ? 156 : 162}
          rx={phoneme.rounded === 'round' ? 10 : 7}
          ry="7"
          fill="rgba(14,165,233,0.22)"
          stroke="#38BDF8"
          strokeWidth="1.6"
        />

        {/* Animated Tongue */}
        <path
          d={tongue.d}
          fill="none"
          stroke="#0EA5E9"
          strokeWidth="6.5"
          strokeLinecap="round"
          className="transition-all duration-300"
        />

        {/* Contact point */}
        {tongue.contactPoint && (
          <circle
            cx={tongue.contactPoint.cx}
            cy={tongue.contactPoint.cy}
            r="7"
            fill="#2DD4BF"
            fillOpacity="0.25"
            stroke="#2DD4BF"
            strokeWidth="2"
          />
        )}

        {/* Aspiration airflow streamlines */}
        {phoneme.aspirated && (
          <g stroke="#2DD4BF" strokeWidth="2" fill="none" strokeLinecap="round">
            <path d="M 38 145 L 14 140" />
            <path d="M 38 148 L 10 149" />
            <path d="M 38 152 L 16 158" />
          </g>
        )}

        {/* Labels */}
        <text x="112" y="80" fontSize="9" fill={phoneme.nasal ? '#2DD4BF' : '#64748B'}>
          {phoneme.nasal ? 'Luồng hơi qua mũi (Âm mũi)' : 'Khoang mũi'}
        </text>
        <text x="148" y="220" fontSize="9.5" fill="#94A3B8" textAnchor="middle">
          {tongue.label}
        </text>
      </svg>

      <div className="flex flex-wrap gap-1.5 mt-2 justify-center">
        <span
          className={`text-[11px] px-2.5 py-0.5 rounded-md font-medium ${
            phoneme.aspirated
              ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/25'
              : 'ui-surface text-[var(--text-secondary)]'
          }`}
        >
          {phoneme.aspirated ? 'Bật hơi mạnh' : 'Không bật hơi'}
        </span>
        <span className="text-[11px] px-2.5 py-0.5 rounded-md ui-surface text-[var(--text-secondary)] font-medium">
          {phoneme.rounded === 'round'
            ? 'Tròn môi'
            : phoneme.rounded === 'spread'
              ? 'Dẹt môi'
              : 'Môi tự nhiên'}
        </span>
        {phoneme.nasal && (
          <span className="text-[11px] px-2.5 py-0.5 rounded-md bg-teal-500/15 text-teal-300 border border-teal-400/25 font-medium">
            Âm mũi
          </span>
        )}
      </div>
    </div>
  );
}

const TONE_CARDS: Array<{
  tone: 1 | 2 | 3 | 4;
  name: string;
  chao: string;
  pinyin: string;
  hanzi: string;
  meaning: string;
  path: string;
  desc: string;
}> = [
  {
    tone: 1,
    name: 'Thanh 1 · Âm bình',
    chao: '55 · Ngang cao',
    pinyin: 'mā',
    hanzi: '妈',
    meaning: 'mẹ',
    path: 'M 15 20 L 145 20',
    desc: 'Giữ cao độ ổn định ở mức 5 cao nhất, ngân đều ngang không tụt giọng.',
  },
  {
    tone: 2,
    name: 'Thanh 2 · Dương bình',
    chao: '35 · Đi lên',
    pinyin: 'má',
    hanzi: '麻',
    meaning: 'tê / cây gai',
    path: 'M 15 52 Q 80 42 145 20',
    desc: 'Đi từ tầm trung (3) vút thẳng lên cao (5), mềm đầu và sáng cuối.',
  },
  {
    tone: 3,
    name: 'Thanh 3 · Thượng thanh',
    chao: '214 · Trầm uốn',
    pinyin: 'mǎ',
    hanzi: '马',
    meaning: 'con ngựa',
    path: 'M 15 62 Q 65 92 145 34',
    desc: 'Hạ xuống đáy trầm (1) rồi nhích lên (4). Trong câu thường đọc bán thanh 3 trầm.',
  },
  {
    tone: 4,
    name: 'Thanh 4 · Khứ thanh',
    chao: '51 · Giáng dứt khoát',
    pinyin: 'mà',
    hanzi: '骂',
    meaning: 'mắng',
    path: 'M 15 18 L 145 86',
    desc: 'Rơi nhanh, dứt khoát từ đỉnh (5) xuống đáy (1).',
  },
];

export function ArticulationLab({
  selectedKind,
  selectedId,
  onSelectPhoneme,
  audioSpeed,
  mode,
}: ArticulationLabProps) {
  const phoneme =
    selectedKind === 'initial'
      ? INITIALS.find((i) => i.id === selectedId) || INITIALS[1]
      : FINALS.find((f) => f.id === selectedId) || FINALS[0];

  if (mode === 'tones') {
    return (
      <div className="space-y-6">
        <div className="ui-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-semibold text-lg text-[var(--text-primary)]">
              Hệ thống 4 Thanh Điệu · Thang cao độ Chao Yuen Ren (1–5)
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Nghe đường cao độ sóng sine thuần trước, sau đó đối chiếu phát âm chữ mẫu.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TONE_CARDS.map((t) => {
              const color = getToneColor(t.tone);
              return (
                <div
                  key={t.tone}
                  className="rounded-2xl ui-subtle p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold" style={{ color }}>
                        {t.name}
                      </span>
                      <span className="font-mono-num text-[10px] text-[var(--text-muted)]">
                        {t.chao}
                      </span>
                    </div>

                    <svg
                      viewBox="0 0 160 100"
                      className="w-full h-24 my-2.5 ui-surface rounded-xl"
                    >
                      {[20, 37, 54, 71, 88].map((y, idx) => (
                        <line
                          key={y}
                          x1="10"
                          y1={y}
                          x2="150"
                          y2={y}
                          stroke="rgba(148,163,184,0.14)"
                          strokeDasharray={idx === 2 ? '3 3' : undefined}
                        />
                      ))}
                      <path
                        d={t.path}
                        fill="none"
                        stroke={color}
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                    </svg>

                    <div className="flex items-baseline gap-2">
                      <span className="font-sans-sc text-2xl font-bold text-[var(--text-primary)]">
                        {t.hanzi}
                      </span>
                      <span className="text-lg font-semibold" style={{ color }}>
                        {t.pinyin}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">({t.meaning})</span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                      {t.desc}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => playTonePitchContour(t.tone)}
                      className="px-2.5 py-1.5 rounded-lg ui-surface hover:border-sky-400/40 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Sóng cao độ
                    </button>
                    <button
                      onClick={() => speakChinese({ hanzi: t.hanzi, speed: audioSpeed })}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-500/16 hover:bg-sky-500/26 border border-sky-400/30 text-sky-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Đọc mẫu
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tone Sandhi Rules */}
        <div className="ui-surface rounded-3xl p-5 sm:p-6 space-y-3.5">
          <h3 className="font-semibold text-base text-[var(--text-primary)]">
            3 Quy tắc Biến điệu cốt lõi trong HSK 1
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {[
              {
                title: '01 · Hai thanh 3 liền nhau (3 + 3 → 2 + 3)',
                rule: 'Chữ đầu đọc nâng lên thanh 2 khi nói liền nhịp.',
                samples: [
                  { hanzi: '你好', spoken: 'nǐ hǎo → ní hǎo', vi: 'xin chào' },
                  { hanzi: '很好', spoken: 'hěn hǎo → hén hǎo', vi: 'rất tốt' },
                ],
              },
              {
                title: '02 · Biến điệu của 不 (bù)',
                rule: 'Trước thanh 4 đọc thành bú; trước thanh 1/2/3 giữ nguyên bù.',
                samples: [
                  { hanzi: '不是', spoken: 'bù shì → bú shì', vi: 'không phải' },
                  { hanzi: '不客气', spoken: 'bù kèqi → bú kèqi', vi: 'đừng khách sáo' },
                ],
              },
              {
                title: '03 · Biến điệu của 一 (yī)',
                rule: 'Trước thanh 4 đọc yí; trước thanh 1/2/3 đọc yì.',
                samples: [
                  { hanzi: '一个', spoken: 'yī gè → yí gè', vi: 'một cái' },
                  { hanzi: '一起', spoken: 'yī qǐ → yì qǐ', vi: 'cùng nhau' },
                ],
              },
            ].map((card) => (
              <div key={card.title} className="p-4 rounded-2xl ui-subtle space-y-2.5">
                <div className="font-semibold text-sm text-[var(--text-primary)]">{card.title}</div>
                <p className="text-xs text-[var(--text-secondary)]">{card.rule}</p>
                <div className="space-y-1.5 pt-1">
                  {card.samples.map((s) => (
                    <button
                      key={s.hanzi}
                      onClick={() => speakChinese({ hanzi: s.hanzi, speed: audioSpeed })}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl ui-surface hover:border-sky-400/40 text-xs cursor-pointer transition-colors"
                    >
                      <div>
                        <span className="font-sans-sc text-sm font-semibold text-[var(--text-primary)] mr-2">
                          {s.hanzi}
                        </span>
                        <span className="font-medium text-sky-400">{s.spoken}</span>
                      </div>
                      <Volume2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Selector Column */}
      <div className="lg:col-span-5 ui-surface rounded-2xl p-4 space-y-4">
        <div>
          <h3 className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">
            22 Thanh mẫu (Initials)
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {INITIALS.map((init) => {
              const active = selectedKind === 'initial' && selectedId === init.id;
              return (
                <button
                  key={init.id}
                  onClick={() => {
                    onSelectPhoneme(init.id, 'initial');
                    speakChinese({ hanzi: init.sampleChar, speed: audioSpeed });
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                    active
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : init.trickyForVi
                        ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/25 hover:bg-cyan-500/20'
                        : 'ui-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {init.id === '0' ? '∅' : init.label}{' '}
                  <span className="font-ipa opacity-75">[{init.ipa.split('/')[0].trim()}]</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--border-subtle)]">
          <h3 className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">
            35 Vận mẫu (Finals)
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {FINALS.map((fin) => {
              const active = selectedKind === 'final' && selectedId === fin.id;
              return (
                <button
                  key={fin.id}
                  onClick={() => {
                    onSelectPhoneme(fin.id, 'final');
                    speakChinese({ hanzi: fin.sampleChar, speed: audioSpeed });
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                    active
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-semibold'
                      : fin.trickyForVi
                        ? 'bg-sky-500/10 text-sky-300 border-sky-500/25 hover:bg-sky-500/20'
                        : 'ui-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {fin.label}{' '}
                  <span className="font-ipa opacity-75">[{fin.ipa.split('/')[0].trim()}]</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Articulation Detail & Diagram */}
      <div className="lg:col-span-7 ui-surface rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-semibold text-cyan-400 uppercase tracking-wider">
              {phoneme.group}
            </span>
            <div className="flex items-baseline gap-3 mt-1">
              <h2 className="text-3xl font-bold text-[var(--text-primary)]">{phoneme.label}</h2>
              <span className="font-ipa text-xl font-semibold text-sky-400">[{phoneme.ipa}]</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => speakChinese({ hanzi: phoneme.sampleChar, speed: audioSpeed })}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              Mẫu: {phoneme.sampleChar} ({phoneme.samplePinyin})
            </button>
            <button
              onClick={() => speakChinese({ hanzi: phoneme.sampleChar, speed: 0.6 })}
              className="px-3 py-2 rounded-xl ui-subtle text-xs font-mono-num text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              0.6×
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <VocalTractDiagram phoneme={phoneme} />

          <div className="space-y-3">
            <div className="p-4 rounded-2xl ui-subtle space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Wind className="w-4 h-4 text-sky-400" />
                Khẩu hình miệng & luồng hơi
              </div>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {phoneme.mouthShape}
              </p>
            </div>

            <div className="cool-callout rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-400">
                <AlertCircle className="w-4 h-4" />
                Đối chiếu cho người Việt
              </div>
              <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                {phoneme.vietnameseTip}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
