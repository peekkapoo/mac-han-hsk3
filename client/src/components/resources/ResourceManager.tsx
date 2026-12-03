import { useEffect, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, FileText, RefreshCw, Upload, Volume2 } from 'lucide-react';
import { api } from '../../api/client';
import type { HskLevelInfo } from '../../types';

interface ResourceManagerProps {
  onImported: () => void;
}

type ResourceFolder = HskLevelInfo & {
  folderPath: string;
  files: Array<{ name: string; size: number; type: string }>;
};

export function ResourceManager({ onImported }: ResourceManagerProps) {
  const [folders, setFolders] = useState<ResourceFolder[]>([]);
  const [audioInfo, setAudioInfo] = useState({ pinyinAudioCount: 0, vocabAudioCount: 0 });
  const [targetLevel, setTargetLevel] = useState(2);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [mdFile, setMdFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await api.getResources();
    setFolders(res.levels);
    setAudioInfo(res.audio);
  };

  useEffect(() => {
    load();
  }, []);

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!excelFile && !mdFile) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      fd.append('hskLevel', String(targetLevel));
      if (excelFile) fd.append('excel', excelFile);
      if (mdFile) fd.append('markdown', mdFile);
      const res = await api.importResource(fd);
      setStatusMsg(
        `Đã nạp HSK ${res.hskLevel}: ${res.vocabImported} từ vựng, ${res.charsImported} chữ Hán, ${res.lessonsImported} bài học.`
      );
      setExcelFile(null);
      setMdFile(null);
      await load();
      onImported();
    } catch (err) {
      setStatusMsg(`Lỗi: ${err instanceof Error ? err.message : 'Không thể nạp file'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleReseed = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await api.reseedResources();
      setStatusMsg(`Đã đồng bộ lại thư mục resources/ (${res.results.length} cấp độ).`);
      await load();
      onImported();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="ui-surface rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Kho Tài Nguyên Giáo Trình HSK 3.0
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Đã nạp sẵn HSK 1 từ{' '}
            <code className="font-mono-num px-1.5 py-0.5 rounded ui-subtle text-sky-400">
              resources/hsk1/
            </code>
            . Hỗ trợ mở rộng liền mạch giáo trình cấp 2–6.
          </p>
        </div>

        <button
          onClick={handleReseed}
          disabled={busy}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl ui-elevated hover:border-sky-400/40 text-[var(--text-primary)] text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-4 h-4 text-sky-400 ${busy ? 'animate-spin' : ''}`} />
          Quét lại resources/
        </button>
      </div>

      {statusMsg && (
        <div className="p-4 rounded-2xl cool-callout text-sm font-medium text-sky-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-sky-400" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Upload Form + Audio Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={handleImport} className="ui-surface rounded-2xl p-5 space-y-4">
          <h2 className="font-semibold text-base text-[var(--text-primary)] flex items-center gap-2">
            <Upload className="w-4 h-4 text-sky-400" />
            Nạp giáo trình & bảng từ vựng mới
          </h2>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Cấp độ HSK 3.0 mục tiêu
            </label>
            <select
              value={targetLevel}
              onChange={(e) => setTargetLevel(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl ui-subtle text-xs sm:text-sm font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n} className="bg-[#0d121b] text-slate-100">
                  HSK {n} · resources/hsk{n}/
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="p-4 rounded-2xl border border-dashed border-[var(--border-subtle)] ui-subtle hover:border-sky-400/50 cursor-pointer block transition-colors">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <FileSpreadsheet className="w-4 h-4 text-cyan-400" />
                Bảng từ vựng (.xlsx)
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1 truncate">
                {excelFile ? excelFile.name : 'Chọn file .xlsx'}
              </div>
              <input
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
              />
            </label>

            <label className="p-4 rounded-2xl border border-dashed border-[var(--border-subtle)] ui-subtle hover:border-sky-400/50 cursor-pointer block transition-colors">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <FileText className="w-4 h-4 text-sky-400" />
                Giáo trình văn bản (.md)
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1 truncate">
                {mdFile ? mdFile.name : 'Chọn file .md'}
              </div>
              <input
                type="file"
                accept=".md"
                className="hidden"
                onChange={(e) => setMdFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={busy || (!excelFile && !mdFile)}
            className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-40 transition-colors"
          >
            {busy ? 'Đang nạp vào CSDL...' : 'Lưu vào resources/ & Nạp ngay'}
          </button>
        </form>

        <div className="ui-surface rounded-2xl p-5 space-y-3.5">
          <h2 className="font-semibold text-base text-[var(--text-primary)] flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-cyan-400" />
            Kho Audio Phát Âm Offline
          </h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Hệ thống phát âm tức thời qua Web Speech API (<code>zh-CN</code>), đồng thời ưu tiên
            phát file MP3 chất lượng cao nếu có trong <code>resources/audio/</code>.
          </p>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl ui-subtle">
              <div className="text-[var(--text-muted)]">Audio Pinyin</div>
              <div className="font-mono-num text-lg font-bold text-[var(--text-primary)] mt-0.5">
                {audioInfo.pinyinAudioCount} MP3
              </div>
            </div>
            <div className="p-3.5 rounded-xl ui-subtle">
              <div className="text-[var(--text-muted)]">Audio Từ vựng</div>
              <div className="font-mono-num text-lg font-bold text-[var(--text-primary)] mt-0.5">
                {audioInfo.vocabAudioCount} MP3
              </div>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#05070b] border border-white/8 text-slate-300 text-xs font-mono-num space-y-1">
            <div className="text-sky-400"># Tạo bộ MP3 giọng Xiaoxiao Neural offline:</div>
            <div>pip install edge-tts</div>
            <div>python scripts/generate_audio.py --scope all</div>
          </div>
        </div>
      </div>

      {/* Folder Cards HSK 1-6 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {folders.map((f) => (
          <div key={f.level} className="ui-surface rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-[var(--text-primary)]">{f.title}</span>
              <span
                className={`font-mono-num text-[10px] px-2 py-0.5 rounded-md font-semibold ${
                  f.is_loaded === 1
                    ? 'bg-sky-500/15 text-sky-400'
                    : 'ui-subtle text-[var(--text-muted)]'
                }`}
              >
                {f.vocab_count} từ · {f.lesson_count} bài
              </span>
            </div>
            <div className="text-[11px] font-mono-num text-[var(--text-muted)]">
              {f.folderPath}/
            </div>
            {f.files.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)] py-2">
                Chưa có tệp học liệu trong thư mục này.
              </div>
            ) : (
              <div className="space-y-1.5">
                {f.files.map((file) => (
                  <div
                    key={file.name}
                    className="px-3 py-1.5 rounded-xl ui-subtle flex items-center justify-between text-xs"
                  >
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {file.name}
                    </span>
                    <span className="font-mono-num text-[10px] text-[var(--text-muted)] shrink-0 ml-2">
                      {Math.round(file.size / 1024)} KB
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
