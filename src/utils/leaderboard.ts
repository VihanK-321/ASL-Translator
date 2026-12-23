import { addDoc, collection, getDocs, limit, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase.ts';
import type { AppUser } from '../context/AuthContext.tsx';

/** One finished timed challenge */
export interface ChallengeRun {
  score: number;
  bestStreak: number;
  accuracy: number;
  avgReactionTime: number;
  mode: string;
}

export interface LeaderboardEntry extends ChallengeRun {
  id: string;
  userId: string;
  userName: string;
  /** Played without signing in: kept on this device, not on the shared board */
  deviceOnly?: boolean;
}

const LOCAL_KEY = 'asl_learning_leaderboard';
// Sample names shipped in older versions; dropped so only real results show
const OLD_SAMPLE_IDS = new Set(['lead-1', 'lead-2', 'lead-3', 'lead-4', 'lead-5', 'lead-6']);

/** The name everyone sees. Anyone can read the board, so never any part of an email. */
export function publicName(user: AppUser | null): string {
  const name = user?.displayName?.trim() ?? '';
  return name && !name.includes('@') ? name.slice(0, 40) : 'Learner';
}

function loadDeviceEntries(): LeaderboardEntry[] {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]');
    if (!Array.isArray(saved)) return [];
    const clean = saved
      .filter((e) => e && !OLD_SAMPLE_IDS.has(e.id))
      // Older versions also saved the player's email; drop it
      .map(({ userEmail: _email, ...e }) => e as LeaderboardEntry);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(clean));
    return clean;
  } catch {
    return [];
  }
}

/** Saves a finished run: to the shared board when signed in, otherwise on this device. */
export async function submitRun(user: AppUser | null, run: ChallengeRun): Promise<void> {
  const entry = { userId: user?.uid ?? 'local-learner', userName: publicName(user), ...run };
  if (!user || user.isLocalMode) {
    const all = [...loadDeviceEntries(), { ...entry, id: `lead-${Date.now()}` }];
    localStorage.setItem(LOCAL_KEY, JSON.stringify(all.sort((a, b) => b.score - a.score).slice(0, 25)));
    return;
  }
  // Offline, Firestore would wait silently for a connection, so say so instead
  if (!navigator.onLine) throw new Error('No internet connection');
  await addDoc(collection(db, 'leaderboards'), { ...entry, createdAt: serverTimestamp() });
}

/** The top 25, plus this device's own scores when not signed in. */
export async function loadLeaderboard(user: AppUser | null): Promise<{ entries: LeaderboardEntry[]; offline: boolean }> {
  const own =
    !user || user.isLocalMode ? loadDeviceEntries().map((e) => ({ ...e, deviceOnly: true })) : [];
  if (user && !user.isLocalMode) loadDeviceEntries(); // still clears emails saved by older versions
  let shared: LeaderboardEntry[] = [];
  let offline = false;
  try {
    const snap = await getDocs(query(collection(db, 'leaderboards'), orderBy('score', 'desc'), limit(25)));
    // Without a connection Firestore can answer with an empty copy instead of failing
    offline = snap.empty && snap.metadata.fromCache;
    shared = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        userId: String(x.userId ?? ''),
        userName: String(x.userName || 'Learner'),
        score: Number(x.score) || 0,
        bestStreak: Number(x.bestStreak) || 0,
        accuracy: Number(x.accuracy) || 0,
        avgReactionTime: Number(x.avgReactionTime) || 0,
        mode: String(x.mode || ''),
      };
    });
  } catch (err) {
    console.warn('Leaderboard not loaded:', err);
    offline = true;
  }
  return { entries: [...shared, ...own].sort((a, b) => b.score - a.score).slice(0, 25), offline };
}
