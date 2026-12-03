import { useMemo, useState } from 'react';
import { Filter, Volume2, X } from 'lucide-react';
import {
  FINALS,
  INITIALS,
  SYLLABLE_MAP,
  type PhonemeMeta,
  type SyllableCell,
} from '../../data/pinyinChartData';
import { speakChinese } from '../../utils/audio';
import { applyToneToSyllable, getToneColor, getToneLabel } from '../../utils/pinyin';

interface PinyinChartMatrixProps {
  audioSpeed: number;
  onInspectPhoneme: (phonemeId: string, kind: 'initial' | 'final') => void;
}

const FINAL_GROUPS: Array<{ id: 'all' | 'basic' | 'i' | 'u' | 'v' | 'er'; label: string }> = [
  { id: 'all', label: 'Tất cả vận mẫu (35)' },
  { id: 'basic', label: 'Nhóm a / o / e' },
  { id: 'i', label: 'Nhóm i-' },
  { id: 'u', label: 'Nhóm u-' },
  { id: 'v', label: 'Nhóm ü-' },
  { id: 'er', label: 'Âm er' },
];

export function PinyinChartMatrix({ audioSpeed, onInspectPhoneme }: PinyinChartMatrixProps) {
  const [displayMode, setDisplayMode] = useState<'both' | 'pinyin' | 'ipa'>('both');
  const [groupFilter, setGroupFilter] = useState<'all' | 'basic' | 'i' | 'u' | 'v' | 'er'>('all');
  const [onlyTricky, setOnlyTricky] = useState(false);
  const [selectedCell, setSelectedCell] = useState<SyllableCell | null>(
    SYLLABLE_MAP.get('zh__i') || null
  );

  const visibleFinals = useMemo(() => {
    if (groupFilter === 'all') return FINALS;
    return FINALS.filter((f) => f.family === groupFilter);
  }, [groupFilter]);

  const initialById = useMemo(() => new Map(INITIALS.map((i) => [i.id, i])), []);
  const finalById = useMemo(() => new Map(FINALS.map((f) => [f.id, f])), []);

  const handlePlayTone = (cell: SyllableCell, tone: 1 | 2 | 3 | 4 | 5, speed = audioSpeed) => {
    const sample = cell.tones[tone];
    const textToSpeak = sample?.hanzi || applyToneToSyllable(cell.pinyin, tone);
    const key = `${cell.key}${tone}`;
    speakChinese({ hanzi: textToSpeak, pinyinKey: key, speed });
  };

  const selectedInit: PhonemeMeta | undefined = selectedCell
    ? initialById.get(selectedCell.initialId)
    : undefined;
  const selectedFinal: PhonemeMeta | undefined = selectedCell
    ? finalById.get(selectedCell.finalId)
    : undefined;

  return (
    <div className="space-y-4">
      {/* Matrix Controls */}
      <div className="ui-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[var(--text-muted)] mr-1">Chế độ ô:</span>
          {(
            [
              ['both', 'Pinyin + IPA'],
              ['pinyin', 'Chỉ Pinyin'],
              ['ipa', 'Chỉ IPA'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              onClick={() => setDisplayMode(mode)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                displayMode === mode
                  ? 'bg-sky-500/20 text-sky-400 border border-sky-400/35 font-semibold'
                  : 'ui-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 ui-subtle rounded-xl px-3 py-1.5">
            <Filter className="w-3.5 h-3.5 text-sky-400" />
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value as typeof groupFilter)}
              className="text-xs font-medium bg-transparent text-[var(--text-primary)] focus:outline-none cursor-pointer"
            >
              {FINAL_GROUPS.map((g) => (
                <option key={g.id} value={g.id} className="bg-[#0d121b] text-slate-100">
                  {g.label}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setOnlyTricky((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer transition-colors ${
              onlyTricky
                ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-semibold'
                : 'ui-elevated text-cyan-400 hover:border-cyan-400/40'
            }`}
          >
            {onlyTricky ? 'Đang lọc âm dễ nhầm' : 'Đánh dấu âm dễ nhầm'}
          </button>
        </div>
      </div>

      {/* Selected Syllable Tone Drawer */}
      {selectedCell && (
        <div className="ui-surface rounded-2xl border-sky-500/35 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-3xl font-bold text-[var(--text-primary)]">
                  {selectedCell.pinyin}
                </span>
                <span className="font-ipa text-base px-2.5 py-0.5 rounded-lg bg-sky-500/12 border border-sky-400/25 text-sky-400 font-medium">
                  [{selectedCell.ipa}]
                </span>
                {selectedCell.trickyForVi && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/12 border border-cyan-400/25 text-cyan-300 font-medium">
                    Âm cần lưu ý với người Việt
                  </span>
                )}
              </div>
              <div className="text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-2 pt-1">
                <span>
                  Thanh mẫu:{' '}
                  <button
                    onClick={() => onInspectPhoneme(selectedCell.initialId, 'initial')}
                    className="font-semibold text-sky-400 hover:underline cursor-pointer"
                  >
                    {selectedInit?.label} [{selectedInit?.ipa}] (Khẩu hình →)
                  </button>
                </span>
                <span className="text-[var(--text-muted)]">·</span>
                <span>
                  Vận mẫu:{' '}
                  <button
                    onClick={() => onInspectPhoneme(selectedCell.finalId, 'final')}
                    className="font-semibold text-cyan-400 hover:underline cursor-pointer"
                  >
                    -{selectedFinal?.label} [{selectedFinal?.ipa}] (Khẩu hình →)
                  </button>
                </span>
              </div>
            </div>

            <button
              onClick={() => setSelectedCell(null)}
              className="p-1.5 rounded-xl ui-subtle text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 mt-4">
            {([1, 2, 3, 4, 5] as const).map((tone) => {
              const sample = selectedCell.tones[tone];
              if (!sample && tone === 5) return null;
              const marked = applyToneToSyllable(selectedCell.pinyin, tone);
              const color = getToneColor(tone);
              return (
                <div
                  key={tone}
                  className="rounded-xl ui-subtle p-3 flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-bold" style={{ color }}>
                        {marked}
                      </span>
                      <span className="font-mono-num text-[10px] text-[var(--text-muted)]">
                        T{tone === 5 ? '0' : tone}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">{getToneLabel(tone)}</div>
                    {sample?.hanzi && (
                      <div className="mt-1.5 flex items-baseline gap-1.5">
                        <span className="font-sans-sc text-xl font-semibold text-[var(--text-primary)]">
                          {sample.hanzi}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)] truncate">
                          {sample.meaning}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handlePlayTone(selectedCell, tone, 1.0)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg ui-surface hover:border-sky-400/40 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                      Nghe
                    </button>
                    <button
                      onClick={() => handlePlayTone(selectedCell, tone, 0.6)}
                      className="px-2 py-1.5 rounded-lg ui-surface hover:border-sky-400/40 text-[11px] font-mono-num text-[var(--text-muted)] cursor-pointer"
                      title="Nghe chậm 0.6x"
                    >
                      0.6×
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Scrollable Matrix */}
      <div className="ui-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto max-h-[64vh]">
          <table className="border-collapse w-full text-center">
            <thead className="sticky top-0 z-10 bg-[var(--bg-elevated)]">
              <tr>
                <th className="sticky left-0 z-20 bg-[var(--bg-elevated)] border-b border-r border-[var(--border-subtle)] px-3 py-2.5 text-[11px] font-semibold text-[var(--text-secondary)] min-w-[92px]">
                  Thanh mẫu ↓<br />Vận mẫu →
                </th>
                {visibleFinals.map((fin) => (
                  <th
                    key={fin.id}
                    onClick={() => onInspectPhoneme(fin.id, 'final')}
                    className="border-b border-r border-[var(--border-subtle)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-sky-500/10 cursor-pointer min-w-[70px] transition-colors"
                    title={`Xem khẩu hình vận mẫu ${fin.label}`}
                  >
                    <div>{fin.label}</div>
                    <div className="font-ipa text-[10px] font-normal text-[var(--text-muted)]">
                      [{fin.ipa}]
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {INITIALS.map((init) => (
                <tr key={init.id}>
                  <th
                    onClick={() => onInspectPhoneme(init.id, 'initial')}
                    className="sticky left-0 z-10 bg-[var(--bg-elevated)] hover:bg-sky-500/10 border-b border-r border-[var(--border-subtle)] px-3 py-2 text-left cursor-pointer transition-colors"
                    title={`Xem khẩu hình thanh mẫu ${init.label}`}
                  >
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {init.id === '0' ? '∅' : init.label}
                    </div>
                    <div className="font-ipa text-[10px] font-normal text-[var(--text-muted)]">
                      [{init.ipa.split('/')[0].trim()}]
                    </div>
                  </th>
                  {visibleFinals.map((fin) => {
                    const cell = SYLLABLE_MAP.get(`${init.id}__${fin.id}`);
                    if (!cell) {
                      return (
                        <td
                          key={fin.id}
                          className="border-b border-r border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 text-[var(--text-muted)]/30 text-[10px]"
                        >
                          ·
                        </td>
                      );
                    }
                    const isSelected =
                      selectedCell?.initialId === cell.initialId &&
                      selectedCell?.finalId === cell.finalId;
                    const highlightTricky = onlyTricky && cell.trickyForVi;
                    return (
                      <td
                        key={fin.id}
                        onClick={() => {
                          setSelectedCell(cell);
                          handlePlayTone(cell, cell.tones[1] ? 1 : cell.tones[3] ? 3 : 4);
                        }}
                        className={`border-b border-r border-[var(--border-subtle)] px-1.5 py-1.5 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-sky-500 text-slate-950'
                            : highlightTricky
                              ? 'bg-cyan-500/12 hover:bg-cyan-500/22'
                              : 'hover:bg-sky-500/10'
                        }`}
                      >
                        {displayMode !== 'ipa' && (
                          <div
                            className={`text-xs font-semibold ${
                              isSelected ? 'text-slate-950 font-bold' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {cell.pinyin}
                          </div>
                        )}
                        {displayMode !== 'pinyin' && (
                          <div
                            className={`font-ipa text-[10px] ${
                              isSelected ? 'text-slate-900/80' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            [{cell.ipa}]
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
