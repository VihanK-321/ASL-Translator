/**
 * Per-letter practice results from the Timed Challenge, saved on this device, so
 * Flashcards can point you at the letters you miss most.
 */
export interface LetterStat {
  hits: number;
  misses: number;
}
export type LetterStats = Record<string, LetterStat>;

const KEY = 'asl_letter_stats';

export function loadLetterStats(): LetterStats {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

export function recordLetterAttempt(letter: string, success: boolean): LetterStats {
  const stats = loadLetterStats();
  const L = letter.toUpperCase();
  const s = stats[L] ?? { hits: 0, misses: 0 };
  if (success) s.hits++;
  else s.misses++;
  stats[L] = s;
  try {
    localStorage.setItem(KEY, JSON.stringify(stats));
  } catch {}
  return stats;
}

export function clearLetterStats() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

/** Letters with at least one miss, worst miss rate first (more misses breaks ties). */
export function trickiestLetters(stats: LetterStats, limit = 5) {
  return Object.entries(stats)
    .filter(([, s]) => s.misses > 0)
    .map(([letter, s]) => ({ letter, ...s, missRate: s.misses / (s.hits + s.misses) }))
    .sort((a, b) => b.missRate - a.missRate || b.misses - a.misses)
    .slice(0, limit);
}
