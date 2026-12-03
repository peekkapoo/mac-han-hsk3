import { useEffect, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import { api } from '../../api/client';
import type { CharacterEntry } from '../../types';
import { speakChinese } from '../../utils/audio';
import { HanziStrokePlayer } from './HanziStrokePlayer';

interface CharacterExplorerModalProps {
  char: string | null;
  audioSpeed: number;
  onClose: () => void;
}

export function CharacterExplorerModal({ char, audioSpeed, onClose }: CharacterExplorerModalProps) {
  const [entry, setEntry] = useState<CharacterEntry | null>(null);
  const [relatedVocab, setRelatedVocab] = useState<
    Array<{
      id: number;
      hanzi: string;
      pinyin: string;
      han_viet: string;
      meaning_vi: string;
      primary_lesson: number;
    }>
  >([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!char) return;
    setLoading(true);
    api
      .getCharacterDetail(char)
      .then((res) => {
        setEntry(res.character);
        setRelatedVocab(res.relatedVocab);
      })
      .finally(() => setLoading(false));
  }, [char]);

  if (!char) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="ui-surface rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-semibold text-sky-400 uppercase tracking-wider">
              Chiết tự & Chữ Hán · Từ điển 263 chữ HSK 1
            </span>
            <div className="flex items-baseline gap-3 mt-1.5">
              <h3 className="font-kaiti text-4xl font-bold text-[var(--text-primary)]">{char}</h3>
              {entry?.han_viet && (
                <span className="px-2.5 py-0.5 rounded-lg bg-sky-500/12 border border-sky-400/25 text-sky-400 text-xs font-semibold">
                  Hán Việt: {entry.han_viet}
                </span>
              )}
              <button
                onClick={() => speakChinese({ hanzi: char, speed: audioSpeed })}
                className="p-1.5 rounded-xl ui-elevated hover:border-sky-400/40 text-sky-400 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl ui-elevated text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
            Đang tải chiết tự...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
            <HanziStrokePlayer text={char} size={196} autoAnimate />

            <div className="space-y-3">
              {entry?.radicals_raw && (
                <div className="p-4 rounded-2xl ui-subtle space-y-1.5">
                  <div className="text-xs font-semibold text-cyan-400">Bộ thủ & thành phần</div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {entry.radicals_raw}
                  </p>
                </div>
              )}

              {entry?.mnemonic && (
                <div className="cool-callout rounded-2xl p-4 space-y-1">
                  <div className="text-xs font-semibold text-sky-400">Câu chuyện liên kết</div>
                  <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                    {entry.mnemonic}
                  </p>
                </div>
              )}

              {relatedVocab.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[var(--text-muted)]">
                    Từ vựng HSK chứa chữ "{char}" ({relatedVocab.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {relatedVocab.map((w) => (
                      <button
                        key={w.id}
                        onClick={() => speakChinese({ hanzi: w.hanzi, speed: audioSpeed })}
                        className="px-2.5 py-1.5 rounded-xl ui-subtle hover:border-sky-400/40 text-xs cursor-pointer transition-colors"
                      >
                        <span className="font-sans-sc font-semibold text-[var(--text-primary)] mr-1.5">
                          {w.hanzi}
                        </span>
                        <span className="text-sky-400">{w.pinyin}</span>
                        <span className="text-[var(--text-muted)] ml-1">· {w.meaning_vi}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
