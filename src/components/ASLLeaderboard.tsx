import React, { useEffect, useState } from 'react';
import { Trophy, Play, Pencil } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { loadLeaderboard, nameProblem, publicName, renamePlayer, type LeaderboardEntry } from '../utils/leaderboard.ts';
import { NicknameField } from './NicknameField.tsx';

/** Best scores from the timed challenge. Only real results: no sample players, and no emails. */
export const ASLLeaderboard: React.FC<{ onPlay: () => void }> = ({ onPlay }) => {
  const { user } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [offline, setOffline] = useState(false);
  // Changing the name on scores already added; null while not editing
  const [newName, setNewName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let current = true;
    loadLeaderboard(user).then((r) => {
      if (!current) return;
      setEntries(r.entries);
      setOffline(r.offline);
    });
    return () => {
      current = false;
    };
  }, [user, reloads]);

  const isMine = (e: LeaderboardEntry) => !!e.deviceOnly || e.userId === user?.uid;
  const myEntry = entries?.find(isMine);
  const saveName = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (newName === null || nameProblem(newName) || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      await renamePlayer(user, newName);
      setNewName(null);
      setReloads((n) => n + 1);
    } catch (err) {
      console.warn('Name not changed:', err);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900" data-jump-label="Leaderboard">
            Leaderboard
          </h3>
          <p className="text-[13px] text-slate-600">Best scores from the timed challenge</p>
        </div>
        <button
          onClick={onPlay}
          className="min-h-11 px-4 rounded-xl text-sm font-bold bg-slate-900 hover:bg-slate-800 text-white inline-flex items-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4" aria-hidden="true" />
          Play the challenge
        </button>
      </div>

      {offline && (
        <p className="text-[13px] font-semibold text-[#c2361a]" role="alert">
          Couldn't load everyone's scores. Check your internet connection and open this again.
        </p>
      )}

      {!entries && (
        <p className="p-8 text-center text-sm text-slate-600" role="status">
          Loading scores…
        </p>
      )}

      {entries?.length === 0 && !offline && (
        <div className="p-8 rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-center" role="status">
          <Trophy className="w-8 h-8 text-slate-300 mx-auto mb-2" aria-hidden="true" />
          <p className="text-sm font-bold text-slate-700">No one has completed the challenge yet.</p>
        </div>
      )}

      {myEntry && newName === null && (
        <button
          onClick={() => {
            setFailed(false);
            setNewName(myEntry.userName || publicName(user));
          }}
          className="min-h-11 px-4 rounded-xl text-sm font-bold bg-white border border-slate-300 hover:border-slate-500 text-slate-900 inline-flex items-center gap-2 cursor-pointer"
        >
          <Pencil className="w-4 h-4" aria-hidden="true" />
          Change my name
        </button>
      )}
      {newName !== null && (
        <form onSubmit={saveName} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
          <NicknameField value={newName} onChange={setNewName} />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving || !!nameProblem(newName)}
              className="min-h-11 px-4 rounded-xl text-sm font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer disabled:opacity-60 disabled:cursor-default"
            >
              {saving ? 'Saving…' : 'Save name'}
            </button>
            <button
              type="button"
              onClick={() => setNewName(null)}
              className="min-h-11 px-4 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
          </div>
          {failed && (
            <p role="alert" className="text-[13px] font-semibold text-[#c2361a]">
              That didn't save. Check your internet connection and try again.
            </p>
          )}
        </form>
      )}

      {!!entries?.length && (
        <ol className="space-y-2">
          {entries.map((e, i) => {
            const mine = isMine(e);
            return (
              <li
                key={e.id}
                className={`p-3 rounded-2xl border flex items-center gap-3 ${
                  mine ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-xl font-black text-sm flex items-center justify-center shrink-0 ${
                    i < 3 ? 'bg-signal-100 text-signal-800' : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  {i + 1}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-2 text-[15px] font-bold text-slate-900">
                    <span className="truncate">{e.userName}</span>
                    {mine && <span className="shrink-0 text-[12px] font-bold text-emerald-800">You</span>}
                  </span>
                  <span className="block text-[13px] text-slate-600">
                    {[e.mode, `${e.accuracy}% correct`, `best streak ${e.bestStreak}`, e.deviceOnly && 'this device only']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-lg font-black text-slate-900 tabular-nums leading-none">{e.score}</span>
                  <span className="text-[12px] text-slate-600">points</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};
