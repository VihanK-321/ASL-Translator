import React, { useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  LineChart,
  AreaChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import {
  TrendingUp,
  Zap,
  Target,
  Trophy,
  History,
  RotateCcw,
  Sparkles,
  BarChart2,
  Calendar,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { TrainingSession } from '../types.ts';

interface TrainingProgressWidgetProps {
  sessions: TrainingSession[];
  onClearSessions?: () => void;
  onAddSampleSession?: () => void;
}

export const TrainingProgressWidget: React.FC<TrainingProgressWidgetProps> = ({
  sessions,
  onClearSessions,
  onAddSampleSession,
}) => {
  const [viewMode, setViewMode] = useState<'combined' | 'accuracy' | 'reaction'>('combined');

  // Format chart data with friendly labels
  const chartData = sessions.map((s, index) => ({
    name: `S${index + 1}`,
    sessionIndex: index + 1,
    date: s.date,
    mode: s.modeLabel,
    accuracy: Math.round(s.accuracy),
    reactionTime: Number(s.avgReactionTime.toFixed(2)),
    streak: s.bestStreak,
    score: s.finalScore,
    attempts: s.totalAttempts,
    successes: s.successfulAttempts,
  }));

  // Calculate high-level stats & improvement
  const latestSession = sessions[sessions.length - 1];
  const firstSession = sessions[0];

  const avgAccuracy = sessions.length
    ? Math.round(sessions.reduce((acc, curr) => acc + curr.accuracy, 0) / sessions.length)
    : 0;

  const avgReactionTime = sessions.length
    ? Number(
        (sessions.reduce((acc, curr) => acc + curr.avgReactionTime, 0) / sessions.length).toFixed(2)
      )
    : 0;

  // Improvement comparisons
  const accuracyDelta =
    firstSession && latestSession ? Math.round(latestSession.accuracy - firstSession.accuracy) : 0;

  const reactionDelta =
    firstSession && latestSession
      ? Number((firstSession.avgReactionTime - latestSession.avgReactionTime).toFixed(2))
      : 0;

  const maxStreakAcrossSessions = sessions.length
    ? Math.max(...sessions.map((s) => s.bestStreak))
    : 0;

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-6">
      {/* Widget Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <TrendingUp className="w-5 h-5 text-indigo-600" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Training Progress &amp; Reflex Analytics
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                Recharts Realtime
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Track signing accuracy progression and reflex latency improvements over recent sessions
            </p>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center p-1 bg-slate-100 rounded-2xl gap-1">
          <button
            onClick={() => setViewMode('combined')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              viewMode === 'combined'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Combined View
          </button>
          <button
            onClick={() => setViewMode('accuracy')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              viewMode === 'accuracy'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Accuracy (%)
          </button>
          <button
            onClick={() => setViewMode('reaction')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              viewMode === 'reaction'
                ? 'bg-white text-sky-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Reaction Time (s)
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Latest Accuracy */}
        <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/90 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Latest Accuracy</span>
            <Target className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">
              {latestSession ? `${Math.round(latestSession.accuracy)}%` : '—'}
            </span>
            {accuracyDelta !== 0 && (
              <span
                className={`text-[11px] font-bold flex items-center ${
                  accuracyDelta > 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {accuracyDelta > 0 ? (
                  <>
                    <ArrowUpRight className="w-3.5 h-3.5" />+{accuracyDelta}%
                  </>
                ) : (
                  <>
                    <ArrowDownRight className="w-3.5 h-3.5" />
                    {accuracyDelta}%
                  </>
                )}
              </span>
            )}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Avg across sessions: <strong>{avgAccuracy}%</strong>
          </div>
        </div>

        {/* Avg Reaction Time */}
        <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/90 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Reaction Latency</span>
            <Zap className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">
              {latestSession ? `${latestSession.avgReactionTime.toFixed(2)}s` : '—'}
            </span>
            {reactionDelta !== 0 && (
              <span
                className={`text-[11px] font-bold flex items-center ${
                  reactionDelta > 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
                title="Positive delta means faster reaction time!"
              >
                {reactionDelta > 0 ? (
                  <>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    {reactionDelta}s faster
                  </>
                ) : (
                  <>
                    <ArrowDownRight className="w-3.5 h-3.5" />
                    {Math.abs(reactionDelta)}s slower
                  </>
                )}
              </span>
            )}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Overall avg: <strong>{avgReactionTime}s</strong>
          </div>
        </div>

        {/* Best Streak */}
        <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/90 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Peak Streak</span>
            <Trophy className="w-4 h-4 text-orange-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-black text-slate-900">{maxStreakAcrossSessions}</span>
            <span className="text-xs font-semibold text-slate-500">signs in a row</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Latest streak: <strong>{latestSession ? latestSession.bestStreak : 0}</strong>
          </div>
        </div>

        {/* Sessions Logged */}
        <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/90 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Recorded Sessions</span>
            <History className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-black text-slate-900">{sessions.length}</span>
            <span className="text-xs font-semibold text-slate-500">runs</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Mode: <strong>{latestSession ? latestSession.modeLabel : '—'}</strong>
          </div>
        </div>
      </div>

      {/* Main Chart Canvas Container */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-3xl border border-slate-800 shadow-inner space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-indigo-400" />
            <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
              {viewMode === 'combined' && 'Dual Improvement Curve (Accuracy % vs Reflex Speed)'}
              {viewMode === 'accuracy' && 'Accuracy Progression Curve (%)'}
              {viewMode === 'reaction' && 'Reflex Reaction Speed Optimization (s)'}
            </span>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block"></span>
              <span>Accuracy (%) [Left Axis]</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block"></span>
              <span>Reaction Time (s) [Right Axis]</span>
            </div>
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-center p-6 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-400 flex items-center justify-center">
              <History className="w-6 h-6" />
            </div>
            <div className="text-sm font-bold text-slate-300">No training sessions recorded yet</div>
            <p className="text-xs text-slate-500 max-w-sm">
              Complete a 5-second Timed Challenge run or click below to generate initial sample progress data.
            </p>
            {onAddSampleSession && (
              <button
                onClick={onAddSampleSession}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-2"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Add Sample Progress History
              </button>
            )}
          </div>
        ) : (
          <div className="w-full h-72">
            <ResponsiveContainer width="100%" height="100%">
              {viewMode === 'combined' ? (
                <ComposedChart
                  data={chartData}
                  margin={{ top: 15, right: 20, left: 0, bottom: 5 }}
                >
                  <defs>
                    <linearGradient id="accuracyGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="reactionGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.5} />
                  <XAxis
                    dataKey="name"
                    stroke="#94a3b8"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    tickLine={{ stroke: '#475569' }}
                  />
                  {/* Left Y-Axis for Accuracy */}
                  <YAxis
                    yAxisId="left"
                    stroke="#10b981"
                    domain={[0, 100]}
                    tick={{ fill: '#34d399', fontSize: 11 }}
                    tickLine={{ stroke: '#10b981' }}
                    unit="%"
                  />
                  {/* Right Y-Axis for Reaction Time */}
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    stroke="#fbbf24"
                    domain={[0, 5]}
                    tick={{ fill: '#fbbf24', fontSize: 11 }}
                    tickLine={{ stroke: '#fbbf24' }}
                    unit="s"
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend
                    verticalAlign="top"
                    height={36}
                    wrapperStyle={{ fontSize: '11px', color: '#cbd5e1' }}
                  />
                  <ReferenceLine
                    yAxisId="left"
                    y={80}
                    stroke="#10b981"
                    strokeDasharray="4 4"
                    label={{
                      value: '80% Target',
                      fill: '#34d399',
                      fontSize: 10,
                      position: 'insideTopLeft',
                    }}
                  />
                  <ReferenceLine
                    yAxisId="right"
                    y={2.0}
                    stroke="#fbbf24"
                    strokeDasharray="4 4"
                    label={{
                      value: '2.0s Fast Reflex',
                      fill: '#fbbf24',
                      fontSize: 10,
                      position: 'insideTopRight',
                    }}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="accuracy"
                    name="Accuracy (%)"
                    stroke="#10b981"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#accuracyGradient)"
                    dot={{ fill: '#10b981', r: 4, strokeWidth: 1, stroke: '#ffffff' }}
                    activeDot={{ r: 7, fill: '#34d399' }}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="reactionTime"
                    name="Avg Reaction Time (s)"
                    stroke="#f59e0b"
                    strokeWidth={3}
                    dot={{ fill: '#f59e0b', r: 4, strokeWidth: 1, stroke: '#ffffff' }}
                    activeDot={{ r: 7, fill: '#fcd34d' }}
                  />
                </ComposedChart>
              ) : viewMode === 'accuracy' ? (
                <AreaChart
                  data={chartData}
                  margin={{ top: 15, right: 20, left: 0, bottom: 5 }}
                >
                  <defs>
                    <linearGradient id="accuracyOnlyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.6} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.5} />
                  <XAxis
                    dataKey="name"
                    stroke="#94a3b8"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    stroke="#10b981"
                    tick={{ fill: '#34d399', fontSize: 11 }}
                    unit="%"
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <ReferenceLine
                    y={90}
                    stroke="#34d399"
                    strokeDasharray="3 3"
                    label={{ value: '90% Mastery', fill: '#6ee7b7', fontSize: 10 }}
                  />
                  <ReferenceLine
                    y={75}
                    stroke="#ca8a04"
                    strokeDasharray="3 3"
                    label={{ value: '75% Pass Rate', fill: '#fde047', fontSize: 10 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="accuracy"
                    name="Accuracy (%)"
                    stroke="#10b981"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#accuracyOnlyGrad)"
                    dot={{ fill: '#10b981', r: 5, strokeWidth: 2, stroke: '#fff' }}
                    activeDot={{ r: 8, fill: '#34d399' }}
                  />
                </AreaChart>
              ) : (
                <LineChart
                  data={chartData}
                  margin={{ top: 15, right: 20, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.5} />
                  <XAxis
                    dataKey="name"
                    stroke="#94a3b8"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                  />
                  <YAxis
                    domain={[0, 5]}
                    stroke="#38bdf8"
                    tick={{ fill: '#38bdf8', fontSize: 11 }}
                    unit="s"
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <ReferenceLine
                    y={1.5}
                    stroke="#38bdf8"
                    strokeDasharray="4 4"
                    label={{
                      value: '1.5s Pro Reflex Speed',
                      fill: '#7dd3fc',
                      fontSize: 10,
                      position: 'insideBottomLeft',
                    }}
                  />
                  <ReferenceLine
                    y={3.0}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    label={{
                      value: '3.0s Standard Window',
                      fill: '#fcd34d',
                      fontSize: 10,
                      position: 'insideTopLeft',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="reactionTime"
                    name="Avg Reaction Time (s)"
                    stroke="#38bdf8"
                    strokeWidth={3}
                    dot={{ fill: '#0284c7', r: 5, strokeWidth: 2, stroke: '#fff' }}
                    activeDot={{ r: 8, fill: '#38bdf8' }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        )}

        {/* Bottom Legend & Trend Explanation */}
        <div className="flex flex-wrap items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800">
          <div className="flex items-center gap-2">
            <span className="text-emerald-400 font-semibold">Higher Accuracy is better ↑</span>
            <span>•</span>
            <span className="text-amber-400 font-semibold">Lower Reaction Time is better ↓</span>
          </div>
          <div className="flex items-center gap-2">
            {onAddSampleSession && (
              <button
                onClick={onAddSampleSession}
                className="text-[11px] text-indigo-400 hover:text-indigo-300 font-medium transition-colors cursor-pointer"
                title="Append a sample simulated session"
              >
                + Add Sample Run
              </button>
            )}
            {onClearSessions && sessions.length > 0 && (
              <button
                onClick={onClearSessions}
                className="text-[11px] text-rose-400 hover:text-rose-300 font-medium transition-colors cursor-pointer ml-3 flex items-center gap-1"
                title="Reset session history"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Data
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Session Logs List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
            Recent Session Breakdown:
          </span>
          <span className="text-slate-400 text-[11px]">
            Showing last {sessions.length} sessions
          </span>
        </div>

        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
          {sessions.slice().reverse().map((sess, idx) => (
            <div
              key={sess.id || idx}
              className="p-2.5 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-700 font-bold text-[11px] flex items-center justify-center shrink-0">
                  #{sessions.length - idx}
                </span>
                <div>
                  <div className="font-bold text-slate-800 flex items-center gap-2">
                    <span>{sess.modeLabel}</span>
                    <span className="text-[10px] font-normal text-slate-400">
                      {sess.date}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Result: <strong>{sess.successfulAttempts}</strong> of {sess.totalAttempts} signs replicated
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4 text-right">
                <div>
                  <div
                    className={`font-black text-xs ${
                      sess.accuracy >= 80 ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  >
                    {Math.round(sess.accuracy)}%
                  </div>
                  <div className="text-[10px] text-slate-400">Accuracy</div>
                </div>

                <div>
                  <div className="font-black text-xs text-sky-600">
                    {sess.avgReactionTime.toFixed(2)}s
                  </div>
                  <div className="text-[10px] text-slate-400">Latency</div>
                </div>

                <div>
                  <div className="font-black text-xs text-amber-600">
                    {sess.finalScore}
                  </div>
                  <div className="text-[10px] text-slate-400">Score</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// Custom tooltip for Recharts
const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-slate-900 border border-slate-700 text-white p-3 rounded-2xl shadow-xl text-xs space-y-1.5 z-50">
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-1 font-bold">
          <span className="text-amber-300">
            Session {data.sessionIndex} • {data.mode}
          </span>
          <span className="text-[10px] text-slate-400">{data.date}</span>
        </div>
        <div className="space-y-1 pt-0.5">
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-400">Accuracy:</span>
            <span className="font-black text-emerald-400">
              {data.accuracy}% ({data.successes}/{data.attempts})
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-400">Avg Reaction Time:</span>
            <span className="font-black text-amber-300">{data.reactionTime}s</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-400">Best Streak:</span>
            <span className="font-bold text-orange-400">{data.streak} in a row</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-400">Session Score:</span>
            <span className="font-bold text-sky-300">{data.score} pts</span>
          </div>
        </div>
      </div>
    );
  }
  return null;
};
