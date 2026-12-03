import { useState } from 'react';
import { AudioLines, Grid3X3, Mic, Play, PlaySquare, Waves } from 'lucide-react';
import { ArticulationLab } from './ArticulationLab';
import { PinyinChartMatrix } from './PinyinChartMatrix';
import { TongueTwisterShadowing } from './TongueTwisterShadowing';

interface PhoneticsViewProps {
  audioSpeed: number;
  onErrorLogged: () => void;
  onOpenLectureVideo?: (videoId: string) => void;
}

const PHONETICS_VIDEOS = [
  { videoId: 'WWzt_fbr4aY', label: 'Bài giảng 1: 21 Thanh mẫu' },
  { videoId: 'U65pWraaguU', label: 'Bài giảng 2: Thanh điệu & 18 vận mẫu' },
  { videoId: 'CdWs6JFTrlE', label: 'Bài giảng 3: Nhóm vận mẫu ian–ün' },
  { videoId: 'qhBLmGltpkI', label: 'Luyện nghe: Phân biệt Z–C–S' },
];

export function PhoneticsView({
  audioSpeed,
  onErrorLogged,
  onOpenLectureVideo,
}: PhoneticsViewProps) {
  const [subTab, setSubTab] = useState<'chart' | 'mouth' | 'tones' | 'drills'>('chart');
  const [selectedPhoneme, setSelectedPhoneme] = useState<{
    id: string;
    kind: 'initial' | 'final';
  }>({ id: 'zh', kind: 'initial' });

  const handleInspectPhoneme = (id: string, kind: 'initial' | 'final') => {
    setSelectedPhoneme({ id, kind });
    setSubTab('mouth');
  };

  return (
    <div className="space-y-5">
      <div className="ui-surface rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            Phòng Ngữ Âm Pinyin · IPA & Mô Phỏng Khẩu Hình
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Ma trận ghép âm chuẩn AllSet Learning, mặt cắt khẩu hình miệng SVG và đối chiếu cặp âm
            tối thiểu.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'chart', label: 'Ma trận Pinyin × IPA', icon: Grid3X3 },
              { id: 'mouth', label: 'Khẩu hình SVG', icon: AudioLines },
              { id: 'tones', label: 'Thanh điệu & Biến điệu', icon: Waves },
              { id: 'drills', label: 'Phân biệt âm & Shadowing', icon: Mic },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'ui-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {onOpenLectureVideo && (
        <div className="cool-callout rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
            <PlaySquare className="w-4 h-4 shrink-0" />
            <span>Video bài giảng Phát âm HSK 3.0:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PHONETICS_VIDEOS.map((pv) => (
              <button
                key={pv.videoId}
                onClick={() => onOpenLectureVideo(pv.videoId)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl ui-surface hover:border-sky-400/50 text-[11px] font-medium text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <Play className="w-3 h-3 text-sky-400 fill-current" />
                {pv.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {subTab === 'chart' && (
        <PinyinChartMatrix audioSpeed={audioSpeed} onInspectPhoneme={handleInspectPhoneme} />
      )}
      {subTab === 'mouth' && (
        <ArticulationLab
          mode="mouth"
          selectedId={selectedPhoneme.id}
          selectedKind={selectedPhoneme.kind}
          onSelectPhoneme={(id, kind) => setSelectedPhoneme({ id, kind })}
          audioSpeed={audioSpeed}
        />
      )}
      {subTab === 'tones' && (
        <ArticulationLab
          mode="tones"
          selectedId={selectedPhoneme.id}
          selectedKind={selectedPhoneme.kind}
          onSelectPhoneme={(id, kind) => setSelectedPhoneme({ id, kind })}
          audioSpeed={audioSpeed}
        />
      )}
      {subTab === 'drills' && (
        <TongueTwisterShadowing audioSpeed={audioSpeed} onErrorLogged={onErrorLogged} />
      )}
    </div>
  );
}
