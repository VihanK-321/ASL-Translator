/**
 * Translation history: everything you signed and everything the other person said, kept after
 * the conversation is reset. Saved on this device, and in your account when you're signed in
 * with Google or email (so it shows on your other devices).
 */
import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, onSnapshot, orderBy, query, setDoc } from 'firebase/firestore';
import { db } from '../firebase.ts';

export interface HistoryEntry {
  id: string;
  /** signed = you signed it with the glove; heard = the other person said or typed it */
  kind: 'signed' | 'heard';
  text: string;
  /** When it was said, in ms */
  at: number;
  /** On this device only: the entry is known to be in your account */
  saved?: boolean;
}

interface HistoryUser {
  uid: string;
  isLocalMode?: boolean;
  isAnonymous?: boolean;
}

const MAX = 300;
const localKey = (uid: string) => `asl_history_${uid}`;
const cloudOn = (u: HistoryUser) => !u.isLocalMode && !u.isAnonymous;

const readLocal = (uid: string): HistoryEntry[] => {
  try {
    const raw = localStorage.getItem(localKey(uid));
    const list = raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
const writeLocal = (uid: string, list: HistoryEntry[]) => {
  try {
    localStorage.setItem(localKey(uid), JSON.stringify(list.slice(0, MAX)));
  } catch {}
};

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

const byNewest = (a: HistoryEntry, b: HistoryEntry) => b.at - a.at;

/**
 * This device's list combined with your account's. An entry that was in your account and no longer
 * is was deleted on another device, so it goes here too; one that never got there is kept.
 * `complete`: the account's list came from the server, not from a partly filled cache.
 */
export function mergeHistory(local: HistoryEntry[], cloud: HistoryEntry[], complete: boolean): HistoryEntry[] {
  const inCloud = new Set(cloud.map((e) => e.id));
  // Only the newest entries are fetched: older ones being absent says nothing
  const since = cloud.length >= MAX ? Math.min(...cloud.map((e) => e.at)) : -Infinity;
  const merged = new Map<string, HistoryEntry>();
  for (const e of local) {
    if (complete && e.saved && !inCloud.has(e.id) && e.at > since) continue;
    merged.set(e.id, e);
  }
  for (const e of cloud) merged.set(e.id, { ...e, saved: complete || merged.get(e.id)?.saved });
  return [...merged.values()].sort(byNewest).slice(0, MAX);
}

/** Save one line of history. */
export function addHistory(user: HistoryUser | null, kind: HistoryEntry['kind'], text: string, at = Date.now()): void {
  const t = text.trim();
  if (!user || !t) return;
  const entry: HistoryEntry = { id: `${kind}-${at}-${Math.random().toString(36).slice(2, 7)}`, kind, text: t, at };
  writeLocal(user.uid, [entry, ...readLocal(user.uid)].sort(byNewest));
  changed();
  if (cloudOn(user)) {
    setDoc(doc(db, 'users', user.uid, 'history', entry.id), entry).catch(() => {});
  }
}

export function deleteHistory(user: HistoryUser | null, id: string): void {
  if (!user) return;
  writeLocal(
    user.uid,
    readLocal(user.uid).filter((e) => e.id !== id)
  );
  changed();
  if (cloudOn(user)) deleteDoc(doc(db, 'users', user.uid, 'history', id)).catch(() => {});
}

export async function clearHistory(user: HistoryUser | null): Promise<void> {
  if (!user) return;
  writeLocal(user.uid, []);
  changed();
  if (!cloudOn(user)) return;
  try {
    const snap = await getDocs(collection(db, 'users', user.uid, 'history'));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch {}
}

/** The history list, newest first, kept up to date (and synced from your account). */
export function useHistory(user: HistoryUser | null): HistoryEntry[] {
  const uid = user?.uid ?? null;
  const cloud = user ? cloudOn(user) : false;
  const [list, setList] = useState<HistoryEntry[]>(() => (uid ? readLocal(uid) : []));
  useEffect(() => {
    if (!uid) {
      setList([]);
      return;
    }
    const refresh = () => setList(readLocal(uid));
    refresh();
    listeners.add(refresh);
    let unsub = () => {};
    if (cloud) {
      try {
        const q = query(collection(db, 'users', uid, 'history'), orderBy('at', 'desc'), limit(MAX));
        unsub = onSnapshot(
          q,
          // Also told when the server confirms the list, which is when deletions can be trusted
          { includeMetadataChanges: true },
          (snap) => {
            const cloudList: HistoryEntry[] = [];
            snap.forEach((d) => {
              const e = d.data() as HistoryEntry;
              if (e && typeof e.text === 'string') cloudList.push({ ...e, id: d.id });
            });
            const complete = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
            const next = mergeHistory(readLocal(uid), cloudList, complete);
            writeLocal(uid, next);
            setList(next);
          },
          () => {}
        );
      } catch {}
    }
    return () => {
      listeners.delete(refresh);
      unsub();
    };
  }, [uid, cloud]);
  return list;
}
