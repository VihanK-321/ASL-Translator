import React, { useState, useEffect } from 'react';
import {
  Trophy,
  Medal,
  Flame,
  Clock,
  Target,
  Sparkles,
  Search,
  Filter,
  User,
  ShieldCheck,
  RefreshCw,
  Plus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { db } from '../firebase.ts';
import { collection, getDocs, addDoc, query, orderBy, limit, serverTimestamp } from 'firebase/firestore';

export interface LeaderboardEntry {
  id: string;
  userId?: string;
  userName: string;
  userEmail?: string;
  score: number;
  bestStreak: number;
  accuracy: number;
  avgReactionTime: number;
  mode: string;
  date: string;
  isCurrentUser?: boolean;
}

const DEFAULT_LEADERBOARD_ENTRIES: LeaderboardEntry[] = [
  {
    id: 'lead-1',
    userName: 'Vihan Khetpal',
    userEmail: 'vihankhetpal@gmail.com',
    score: 2850,
    bestStreak: 12,
    accuracy: 96,
    avgReactionTime: 1.18,
    mode: '10-Letter Sprint',
    date: 'Today',
  },
  {
    id: 'lead-2',
    userName: 'Elena Rostova',
    userEmail: 'elena.signs@glove.edu',
    score: 2420,
    bestStreak: 10,
    accuracy: 92,
    avgReactionTime: 1.34,
    mode: '10-Letter Sprint',
    date: 'Yesterday',
  },
  {
    id: 'lead-3',
    userName: 'Marcus Chen',
    userEmail: 'm.chen@asl-lab.org',
    score: 2150,
    bestStreak: 9,
    accuracy: 88,
    avgReactionTime: 1.52,
    mode: '3 Strikes Survival',
    date: '2 days ago',
  },
  {
    id: 'lead-4',
    userName: 'Sarah Jenkins',
    userEmail: 'sarah.j@mit.edu',
    score: 1890,
    bestStreak: 8,
    accuracy: 85,
    avgReactionTime: 1.68,
    mode: '10-Letter Sprint',
    date: '3 days ago',
  },
  {
    id: 'lead-5',
    userName: 'Devin Thorne',
    userEmail: 'dthorne@berkeley.edu',
    score: 1720,
    bestStreak: 7,
    accuracy: 82,
    avgReactionTime: 1.84,
    mode: 'Classic Speed',
    date: '4 days ago',
  },
  {
    id: 'lead-6',
    userName: 'Priya Patel',
    userEmail: 'priya.asl@stanford.edu',
    score: 1540,
    bestStreak: 6,
    accuracy: 80,
    avgReactionTime: 1.95,
    mode: '10-Letter Sprint',
    date: '5 days ago',
  },
];

interface ASLLeaderboardProps {
  currentScore?: number;
  currentStreak?: number;
  currentAccuracy?: number;
  currentReactionTime?: number;
  onPlayChallengeAgain?: () => void;
}

export const ASLLeaderboard: React.FC<ASLLeaderboardProps> = ({
  currentScore = 0,
  currentStreak = 0,
  currentAccuracy = 0,
  currentReactionTime = 2.0,
  onPlayChallengeAgain,
}) => {
  const { user } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[]>(() => {
    try {
      const saved = localStorage.getItem('asl_learning_leaderboard');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_LEADERBOARD_ENTRIES;
  });

  const [selectedFilter, setSelectedFilter] = useState<'all' | 'sprint' | 'survival' | 'speed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [submittedCurrent, setSubmittedCurrent] = useState(false);

  // Sync from Firestore if available
  useEffect(() => {
    async function loadCloudLeaderboard() {
      try {
        const q = query(collection(db, 'leaderboards'), orderBy('score', 'desc'), limit(25));
        const snap = await getDocs(q);
        if (!snap.empty) {
          const list: LeaderboardEntry[] = [];
          snap.forEach((doc) => {
            const data = doc.data();
            list.push({
              id: doc.id,
              userId: data.userId,
              userName: data.userName || 'ASL Learner',
              userEmail: data.userEmail,
              score: data.score || 0,
              bestStreak: data.bestStreak || 0,
              accuracy: data.accuracy || 0,
              avgReactionTime: data.avgReactionTime || 2.0,
              mode: data.mode || '10-Letter Sprint',
              date: 'Synced',
              isCurrentUser: data.userId === user?.uid || data.userEmail === user?.email,
            });
          });
          setEntries(list);
        }
      } catch {
        // Fallback to local entries
      }
    }
    loadCloudLeaderboard();
  }, [user]);

  const handleSubmitScore = async () => {
    if (submittedCurrent || currentScore <= 0) return;
    const newEntry: LeaderboardEntry = {
      id: `lead-${Date.now()}`,
      userId: user?.uid || 'local-learner',
      userName: user?.displayName || user?.email?.split('@')[0] || 'My Run',
      userEmail: user?.email || undefined,
      score: currentScore,
      bestStreak: currentStreak,
      accuracy: currentAccuracy,
      avgReactionTime: currentReactionTime,
      mode: '10-Letter Sprint',
      date: 'Just now',
      isCurrentUser: true,
    };

    const updated = [...entries, newEntry].sort((a, b) => b.score - a.score);
    setEntries(updated);
    setSubmittedCurrent(true);

    try {
      localStorage.setItem('asl_learning_leaderboard', JSON.stringify(updated));
    } catch {}

    try {
      if (user && !user.isLocalMode) {
        await addDoc(collection(db, 'leaderboards'), {
          userId: user.uid,
          userName: user.displayName || user.email?.split('@')[0] || 'Learner',
          userEmail: user.email,
          score: currentScore,
          bestStreak: currentStreak,
          accuracy: currentAccuracy,
          avgReactionTime: currentReactionTime,
          mode: '10-Letter Sprint',
          createdAt: serverTimestamp(),
        });
      }
    } catch {}
  };

  const filteredEntries = entries.filter((e) => {
    if (selectedFilter === 'sprint' && !e.mode.toLowerCase().includes('sprint')) return false;
    if (selectedFilter === 'survival' && !e.mode.toLowerCase().includes('survival')) return false;
    if (selectedFilter === 'speed' && !e.mode.toLowerCase().includes('speed')) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        e.userName.toLowerCase().includes(q) ||
        (e.userEmail && e.userEmail.toLowerCase().includes(q)) ||
        e.mode.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-6 shadow-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-signal-500 text-white flex items-center justify-center shadow-md shadow-signal-500/20">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-black text-slate-900 tracking-tight">
                ASL Learning Studio Leaderboard
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-signal-100 text-signal-800 border border-signal-200">
                Hall of Fame
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Top fingerspelling performers ranked by score, streak length, accuracy, and reflex latency
            </p>
          </div>
        </div>

        {/* Submit current run prompt if active */}
        {currentScore > 0 && !submittedCurrent && (
          <button
            onClick={handleSubmitScore}
            className="px-4 py-2 bg-linear-to-r from-signal-500 to-signal-500 hover:from-signal-600 hover:to-signal-600 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Submit Your {currentScore} pts to Leaderboard</span>
          </button>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center p-1 bg-slate-100 rounded-2xl gap-1 overflow-x-auto">
          <button
            onClick={() => setSelectedFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              selectedFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Challenges
          </button>
          <button
            onClick={() => setSelectedFilter('sprint')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              selectedFilter === 'sprint'
                ? 'bg-signal-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ⚡ 10-Letter Sprint
          </button>
          <button
            onClick={() => setSelectedFilter('survival')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              selectedFilter === 'survival'
                ? 'bg-rose-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ❤️ 3 Strikes Survival
          </button>
          <button
            onClick={() => setSelectedFilter('speed')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              selectedFilter === 'speed'
                ? 'bg-signal-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ⏱️ Classic Speed
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search signers..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-signal-400"
          />
        </div>
      </div>

      {/* Top 3 Podium Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {filteredEntries.slice(0, 3).map((podium, index) => {
          const medals = [
            { border: 'border-signal-300', bg: 'bg-radial from-signal-50 to-signal-100/60', text: 'text-signal-600', badge: '🥇 1st Place' },
            { border: 'border-slate-300', bg: 'bg-radial from-slate-50 to-slate-100/60', text: 'text-slate-600', badge: '🥈 2nd Place' },
            { border: 'border-signal-300', bg: 'bg-radial from-signal-50 to-signal-100/60', text: 'text-signal-600', badge: '🥉 3rd Place' },
          ];
          const style = medals[index] || medals[0];

          return (
            <div
              key={podium.id}
              className={`p-4 rounded-2xl border ${style.border} ${style.bg} relative overflow-hidden shadow-xs flex flex-col justify-between`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-lg bg-white border ${style.border} ${style.text}`}>
                    {style.badge}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">{podium.date}</span>
                </div>

                <div className="font-bold text-slate-900 text-sm flex items-center gap-1.5 truncate">
                  <span>{podium.userName}</span>
                  {podium.isCurrentUser && (
                    <span className="px-1.5 py-0.2 rounded text-[9px] bg-emerald-500 text-white font-black">
                      YOU
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                  {podium.mode}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-baseline justify-between">
                <div>
                  <div className="text-xl font-black text-slate-900">{podium.score}</div>
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Total Points</div>
                </div>

                <div className="text-right text-[11px] text-slate-600 font-medium space-y-0.5">
                  <div>⚡ {podium.avgReactionTime}s reaction</div>
                  <div>🎯 {podium.accuracy}% accuracy</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full Leaderboard Table */}
      <div className="space-y-1.5">
        <div className="text-xs font-bold text-slate-500 uppercase tracking-wider px-2 flex justify-between">
          <span>Rank &amp; Learner</span>
          <div className="flex gap-8 pr-2">
            <span>Streak</span>
            <span>Accuracy</span>
            <span>Speed</span>
            <span>Score</span>
          </div>
        </div>

        <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
          {filteredEntries.map((entry, idx) => (
            <div
              key={entry.id}
              className={`p-3 rounded-2xl border flex items-center justify-between text-xs transition-colors ${
                entry.isCurrentUser
                  ? 'bg-emerald-50/80 border-emerald-300'
                  : 'bg-slate-50 hover:bg-slate-100/70 border-slate-200/80'
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`w-7 h-7 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                    idx === 0
                      ? 'bg-signal-100 text-signal-800 border border-signal-300'
                      : idx === 1
                      ? 'bg-slate-200 text-slate-800'
                      : idx === 2
                      ? 'bg-signal-100 text-signal-800 border border-signal-300'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  #{idx + 1}
                </span>

                <div>
                  <div className="font-bold text-slate-900 flex items-center gap-2">
                    <span>{entry.userName}</span>
                    {entry.isCurrentUser && (
                      <span className="px-1.5 py-0.2 rounded text-[9px] bg-emerald-500 text-white font-black">
                        YOU
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {entry.mode} • {entry.date}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-8 text-right font-medium">
                <div className="w-12 text-slate-700 flex items-center justify-end gap-1">
                  <Flame className="w-3.5 h-3.5 text-signal-500" />
                  <strong>{entry.bestStreak}</strong>
                </div>

                <div className="w-12 text-slate-700 flex items-center justify-end gap-1">
                  <Target className="w-3.5 h-3.5 text-emerald-600" />
                  <strong>{entry.accuracy}%</strong>
                </div>

                <div className="w-14 text-slate-700 flex items-center justify-end gap-1 font-mono text-[11px]">
                  <Clock className="w-3.5 h-3.5 text-signal-600" />
                  {entry.avgReactionTime}s
                </div>

                <div className="w-16 font-black text-sm text-signal-600 text-right">
                  {entry.score}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
