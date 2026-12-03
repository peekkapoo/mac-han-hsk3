import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Play,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../api/client';
import type { CalligraphyFont, ErrorAnalytics, ErrorLogEntry } from '../../types';
import { speakChinese } from '../../utils/audio';
import { getCalligraphyFontClass } from '../../utils/pinyin';

interface ErrorBankAndStatsProps {
  level: number;
  calligraphyFont: CalligraphyFont;
  audioSpeed: number;
  onStartRemediation: (vocabIds?: number[]) => void;
  onProgressUpdated: () => void;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#0D121B',
  border: '1px solid rgba(56, 189, 248, 0.28)',
  borderRadius: '12px',
  color: '#F1F5F9',
  fontSize: '12px',
};

export function ErrorBankAndStats({
  level,
  calligraphyFont,
  audioSpeed,
  onStartRemediation,
  onProgressUpdated,
}: ErrorBankAndStatsProps) {
  const [analytics, setAnalytics] = useState<ErrorAnalytics | null>(null);
  const [logs, setLogs] = useState<ErrorLogEntry[]>([]);
  const [catFilter, setCatFilter] = useState<string>('all');
  const [resolvedFilter, setResolvedFilter] = useState<'0' | '1' | 'all'>('0');
  const [loading, setLoading] = useState(true);
  const fontClass = getCalligraphyFontClass(calligraphyFont);

  const loadData = async () => {
    setLoading(true);
    try {
      const [anaRes, logRes] = await Promise.all([
        api.getErrorAnalytics(level),
        api.getErrors({ level, category: catFilter, resolved: resolvedFilter }),
      ]);
      setAnalytics(anaRes);
      setLogs(logRes.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [level, catFilter, resolvedFilter]);

  const handleToggleResolve = async (id: number, currentResolved: number) => {
    await api.resolveError(id, currentResolved === 0);
    await loadData();
    onProgressUpdated();
  };

  if (loading && !analytics) {
    return (
      <div className="ui-surface rounded-3xl p-12 text-center text-sm text-[var(--text-secondary)]">
        Đang phân tích Sổ Lỗi Sai & thống kê học tập...
      </div>
    );
  }

  if (!analytics) return null;

  return (
    <div className="space-y-6">
      {/* Header & Diagnosis */}
      <div className="ui-surface rounded-3xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-400 uppercase tracking-wider">
              <Activity className="w-3.5 h-3.5" />
              Chẩn đoán nhận thức & Phân tích lỗi sai
            </div>
            <h1 className="text-2xl font-bold text-[var(--text-primary)]">
              Sổ Lỗi Sai & Thống Kê HSK {level}
            </h1>
          </div>

          <button
            onClick={() => onStartRemediation()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs sm:text-sm font-semibold cursor-pointer shrink-0 transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            Khắc phục ngay ({analytics.summary.unresolvedErrors} lỗi mở)
          </button>
        </div>

        <div className="cool-callout rounded-2xl p-4 flex items-start gap-3">
          <Sparkles className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
            <strong className="text-sky-400">Chẩn đoán hệ thống:</strong> {analytics.diagnosis}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Tổng lỗi đã ghi', val: analytics.summary.totalErrors, cls: 'text-[var(--text-primary)]' },
            { label: 'Chưa khắc phục', val: analytics.summary.unresolvedErrors, cls: 'text-sky-400' },
            { label: 'Đã khắc phục', val: analytics.summary.resolvedErrors, cls: 'text-teal-400' },
            { label: 'Tỉ lệ khắc phục', val: `${analytics.summary.resolvedRate}%`, cls: 'text-cyan-400' },
            { label: 'Từ hay nhầm (Leech)', val: analytics.summary.leechCount, cls: 'text-indigo-300' },
          ].map((stat) => (
            <div key={stat.label} className="p-3.5 rounded-2xl ui-subtle">
              <div className="text-[11px] text-[var(--text-muted)]">{stat.label}</div>
              <div className={`font-mono-num text-2xl font-bold mt-1 ${stat.cls}`}>{stat.val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="ui-surface rounded-2xl p-5 space-y-3">
          <div>
            <h2 className="font-semibold text-base text-[var(--text-primary)]">
              Phân bổ 6 nhóm lỗi nhận thức
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Ghi nhận tự động từ Flashcard, Phòng Ngữ âm & Bài tập thích ứng.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.byCategory}
                layout="vertical"
                margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                />
                <YAxis
                  dataKey="label"
                  type="category"
                  width={150}
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="count" name="Số lần lỗi" radius={[0, 6, 6, 0]}>
                  {analytics.byCategory.map((entry) => (
                    <Cell key={entry.category} fill={entry.color || '#0EA5E9'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ui-surface rounded-2xl p-5 space-y-3">
          <div>
            <h2 className="font-semibold text-base text-[var(--text-primary)]">
              Xu hướng 14 ngày gần nhất
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
               Khối lượng câu hỏi, độ chính xác (%) và tần suất lỗi.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={analytics.dailyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar
                  yAxisId="left"
                  dataKey="questions"
                  name="Số câu"
                  fill="#0EA5E9"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  yAxisId="left"
                  dataKey="errors"
                  name="Lỗi sai"
                  fill="#6366F1"
                  radius={[4, 4, 0, 0]}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="accuracy"
                  name="Chính xác (%)"
                  stroke="#2DD4BF"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Lesson Mastery Heatmap */}
      <div className="ui-surface rounded-2xl p-5 space-y-3.5">
        <h2 className="font-semibold text-base text-[var(--text-primary)]">
          Bản đồ mức độ nắm vững 15 Bài HSK {level}
        </h2>
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-15 gap-2">
          {analytics.lessonMastery.map((m) => {
            const tileCls =
              m.mastery_pct >= 75
                ? 'bg-sky-500 text-slate-950 border-sky-400'
                : m.mastery_pct >= 30
                  ? 'bg-sky-500/20 text-sky-300 border-sky-400/35'
                  : m.studied_words > 0
                    ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/25'
                    : 'ui-subtle text-[var(--text-muted)]';
            return (
              <div
                key={m.lesson_number}
                className={`rounded-xl border p-2.5 text-center ${tileCls}`}
                title={`${m.title_zh} (${m.title_vi}): ${m.mastery_pct}% · ${m.open_errors} lỗi mở`}
              >
                <div className="font-mono-num text-[10px] font-semibold opacity-80">
                  B{String(m.lesson_number).padStart(2, '0')}
                </div>
                <div className="font-mono-num text-sm font-bold mt-0.5">{m.mastery_pct}%</div>
                {m.open_errors > 0 && (
                  <div className="font-mono-num text-[9px] text-indigo-300 mt-0.5">
                    {m.open_errors} lỗi
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Top Hard Words & Confusion Pairs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="ui-surface rounded-2xl p-5 space-y-3">
          <h2 className="font-semibold text-base text-[var(--text-primary)]">
            Từ vựng hay nhầm nhất (Leech)
          </h2>
          {analytics.topHardWords.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              Chưa có từ sai nào được ghi nhận.
            </p>
          ) : (
            <div className="space-y-2">
              {analytics.topHardWords.map((w) => (
                <div
                  key={w.vocab_id}
                  className="p-3 rounded-xl ui-subtle flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span
                        className={`${fontClass} text-xl font-semibold text-[var(--text-primary)]`}
                      >
                        {w.hanzi}
                      </span>
                      <span className="text-xs font-medium text-sky-400">{w.pinyin}</span>
                      <span className="text-xs text-[var(--text-secondary)] truncate">
                        — {w.meaning_vi}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5 font-mono-num">
                      Bài {w.primary_lesson} · Chính xác {w.accuracy}% ·{' '}
                      <span className="text-indigo-300">{w.categoryLabel}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => speakChinese({ hanzi: w.hanzi, speed: audioSpeed })}
                      className="p-1.5 rounded-lg ui-surface hover:border-sky-400/40 text-sky-400 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onStartRemediation([w.vocab_id])}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 text-xs font-medium cursor-pointer"
                    >
                      Luyện lại
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="ui-surface rounded-2xl p-5 space-y-3">
          <h2 className="font-semibold text-base text-[var(--text-primary)]">
            Cặp nhầm lẫn hệ thống
          </h2>
          {analytics.confusionPairs.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              Chưa phát hiện cặp nhầm lẫn lặp lại.
            </p>
          ) : (
            <div className="space-y-2">
              {analytics.confusionPairs.map((pair, i) => (
                <div
                  key={i}
                  className="p-3 rounded-xl ui-subtle flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md bg-teal-500/15 text-teal-300 font-medium">
                      Đúng: {pair.expected_answer}
                    </span>
                    <span className="text-[var(--text-muted)]">↔</span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 font-medium">
                      Nhầm: {pair.user_answer}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[var(--text-muted)]">{pair.categoryLabel}</span>
                    <span className="font-mono-num px-2 py-0.5 rounded-md ui-surface text-sky-400 font-semibold">
                      {pair.count}×
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Filterable Error Log Table */}
      <div className="ui-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-base text-[var(--text-primary)]">
            Nhật ký lỗi chi tiết
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl ui-subtle text-xs font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-[#0d121b] text-slate-100">Tất cả nhóm lỗi</option>
              {analytics.byCategory.map((c) => (
                <option key={c.category} value={c.category} className="bg-[#0d121b] text-slate-100">
                  {c.label} ({c.count})
                </option>
              ))}
            </select>
            <select
              value={resolvedFilter}
              onChange={(e) => setResolvedFilter(e.target.value as '0' | '1' | 'all')}
              className="px-3 py-1.5 rounded-xl ui-subtle text-xs font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
            >
              <option value="0" className="bg-[#0d121b] text-slate-100">Chưa khắc phục</option>
              <option value="1" className="bg-[#0d121b] text-slate-100">Đã khắc phục</option>
              <option value="all" className="bg-[#0d121b] text-slate-100">Tất cả trạng thái</option>
            </select>
          </div>
        </div>

        {logs.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-8 text-center">
            Không có mục lỗi nào trong bộ lọc hiện tại.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="ui-subtle text-[var(--text-muted)] uppercase tracking-wider">
                <tr>
                  <th className="p-3">Từ / Chữ</th>
                  <th className="p-3">Nhóm lỗi</th>
                  <th className="p-3">Đã chọn</th>
                  <th className="p-3">Đáp án chuẩn</th>
                  <th className="p-3">Tiến độ sửa</th>
                  <th className="p-3">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                    <td className="p-3">
                      <span
                        className={`${fontClass} text-base font-semibold text-[var(--text-primary)] mr-1.5`}
                      >
                        {log.hanzi || log.character || log.prompt_text}
                      </span>
                      {log.pinyin && <span className="text-sky-400 font-medium">{log.pinyin}</span>}
                    </td>
                    <td className="p-3 text-[var(--text-secondary)]">{log.error_category}</td>
                    <td className="p-3 text-indigo-300">{log.user_answer}</td>
                    <td className="p-3 text-teal-400 font-medium">{log.expected_answer}</td>
                    <td className="p-3 font-mono-num text-[var(--text-muted)]">
                      {log.resolved === 1 ? (
                        <span className="inline-flex items-center gap-1 text-teal-400 font-sans font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đã khắc phục
                        </span>
                      ) : (
                        <span>Chuỗi đúng: {log.resolve_streak}/2</span>
                      )}
                    </td>
                    <td className="p-3">
                      <button
                        onClick={() => handleToggleResolve(log.id, log.resolved)}
                        className="px-2.5 py-1 rounded-lg ui-subtle hover:border-sky-400/40 text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium cursor-pointer"
                      >
                        {log.resolved === 1 ? 'Mở lại' : 'Đánh dấu nhớ'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
