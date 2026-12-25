import { useEffect, useState } from 'react';
import type { SensorReading } from '../types.ts';

/**
 * Moving signs: signs where the fingers change shape, read from frames of finger readings.
 *
 * Each right-glove reading (about 20 a second) makes a frame, with the left glove's newest
 * reading if it is sending. When the fingers start to change a movement begins; when they are
 * still again it ends, and it is compared with the movements the user recorded.
 *
 * Flex sensors feel finger bends only, so a sign that moves the whole hand (like J) can't be read.
 */
export interface Frame {
  t: number;
  right: number[];
  left: number[] | null;
}
export interface Take {
  /** POINTS frames spread evenly over the movement: right hand's five fingers, then the left's */
  points: number[][];
  ms: number;
}
export interface MovingSign {
  word: string;
  hands: 'right' | 'both';
  takes: Take[];
}

const POINTS = 24;
/** A finger must change this much (raw reading; flat to fist is about 100) to start a movement */
const START_CHANGE = 35;
/** ...and all fingers must stay within this much to end it */
const STILL_CHANGE = 25;
const WINDOW_MS = 250;
const STILL_MS = 450;
const MAX_MS = 4000;
/** A left reading older than this doesn't count: the glove was unplugged or sends letters only */
const LEFT_FRESH_MS = 400;

const FINGERS: (keyof SensorReading)[] = ['a', 'c', 'd', 'b', 'e'];

/** The most any one finger changed over these frames */
function change(frames: Frame[]): number {
  let most = 0;
  for (const side of ['right', 'left'] as const) {
    for (let i = 0; i < 5; i++) {
      let lo = Infinity;
      let hi = -Infinity;
      for (const f of frames) {
        const v = f[side]?.[i];
        if (v === undefined) continue;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      if (hi - lo > most) most = hi - lo;
    }
  }
  return most;
}

/** Cuts a stream of frames into movements. */
export function createTracker(onMovement: (frames: Frame[]) => void) {
  let frames: Frame[] = [];
  let startedAt: number | null = null;
  let tooLong = false;
  let raw: Frame | null = null;
  return (reading: Frame) => {
    // Averaged with the reading before it, which steadies sensor jitter
    const before = raw && reading.t - raw.t <= 500 ? raw : reading;
    raw = reading;
    const mix = (now: number[], old: number[]) => now.map((v, i) => (v + old[i]) / 2);
    const f: Frame = {
      t: reading.t,
      right: mix(reading.right, before.right),
      left: reading.left && mix(reading.left, before.left ?? reading.left),
    };
    const last = frames[frames.length - 1];
    if (last && f.t - last.t > 500) {
      // The readings stopped for a while: start over
      frames = [];
      startedAt = null;
      tooLong = false;
    }
    frames.push(f);
    if (startedAt === null) {
      const recent = frames.filter((x) => x.t >= f.t - WINDOW_MS);
      if (change(recent) > START_CHANGE) startedAt = recent[0].t;
      else frames = frames.filter((x) => x.t >= f.t - 2 * WINDOW_MS);
      return;
    }
    if (f.t - startedAt > MAX_MS) tooLong = true;
    if (tooLong) frames = frames.filter((x) => x.t >= f.t - 2 * STILL_MS);
    if (f.t - startedAt < STILL_MS + 100) return;
    const settled = frames.filter((x) => x.t >= f.t - STILL_MS);
    if (change(settled) > STILL_CHANGE) return;
    const from = startedAt;
    const movement = frames.filter((x) => x.t >= from && x.t <= settled[0].t);
    const ok = !tooLong && movement.length >= 4;
    startedAt = null;
    tooLong = false;
    frames = settled;
    if (ok) onMovement(movement);
  };
}

/** Spreads a movement over a fixed number of points, so fast and slow ones can be compared. */
export function toTake(frames: Frame[], hands: MovingSign['hands']): Take | null {
  if (frames.length < 2 || (hands === 'both' && frames.some((f) => !f.left))) return null;
  const rows = frames.map((f) => (hands === 'both' ? [...f.right, ...f.left!] : f.right));
  const t0 = frames[0].t;
  const ms = frames[frames.length - 1].t - t0;
  if (ms <= 0) return null;
  const points: number[][] = [];
  let j = 0;
  for (let i = 0; i < POINTS; i++) {
    const t = t0 + (ms * i) / (POINTS - 1);
    while (j < frames.length - 2 && frames[j + 1].t < t) j++;
    const gap = frames[j + 1].t - frames[j].t;
    const k = gap > 0 ? Math.min(1, Math.max(0, (t - frames[j].t) / gap)) : 1;
    points.push(rows[j].map((v, c) => Math.round(v + (rows[j + 1][c] - v) * k)));
  }
  return { points, ms };
}

/** How different two movements are (0 = the same; 1 = about a full bend apart all the way). */
export function difference(a: Take, b: Take): number {
  const n = a.points.length;
  const m = b.points.length;
  const band = 5; // how far one may run ahead of the other
  const cost = (i: number, j: number) => {
    let sum = 0;
    for (let c = 0; c < a.points[i].length; c++) sum += (a.points[i][c] - b.points[j][c]) ** 2;
    return Math.sqrt(sum / a.points[i].length) / 100;
  };
  let prev: number[] = [];
  for (let i = 0; i < n; i++) {
    const row: number[] = new Array(m).fill(Infinity);
    for (let j = Math.max(0, i - band); j <= Math.min(m - 1, i + band); j++) {
      const c = cost(i, j);
      if (i === 0 && j === 0) row[j] = 2 * c;
      else
        row[j] = Math.min(
          (prev[j - 1] ?? Infinity) + 2 * c,
          (prev[j] ?? Infinity) + c,
          (row[j - 1] ?? Infinity) + c
        );
    }
    prev = row;
  }
  return prev[m - 1] / (n + m);
}

const average = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
/** Distance from a movement to a set of takes: the average of its two closest */
const toClosest = (t: Take, takes: Take[]) =>
  average(takes.map((x) => difference(t, x)).sort((p, q) => p - q).slice(0, 2));

/** Every finger must start and finish near where it did in the takes: one wrong finger is another sign. */
function sameEnds(take: Take, takes: Take[]): boolean {
  return [0, POINTS - 1].every((at) =>
    take.points[at].every((v, c) => {
      const seen = takes.map((t) => t.points[at][c]);
      const mid = average(seen);
      const spread = Math.sqrt(average(seen.map((x) => (x - mid) ** 2)));
      return Math.abs(v - mid) <= Math.min(45, Math.max(34, 3 * spread));
    })
  );
}

/** How far a movement may be from a sign's takes: wider for people whose takes vary more */
function allowed(sign: MovingSign): number {
  const own = sign.takes.map((t, i) => toClosest(t, sign.takes.filter((_, j) => j !== i)));
  return Math.min(0.28, Math.max(0.14, 1.8 * average(own)));
}

/** The recorded sign a movement matches, or null when none is close or two are equally close. */
export function matchMovement(frames: Frame[], signs: MovingSign[]): MovingSign | null {
  const scored = signs
    .map((sign) => {
      const take = toTake(frames, sign.hands);
      if (!take || sign.takes.length < 2) return null;
      const pace = take.ms / average(sign.takes.map((t) => t.ms));
      if (pace < 0.4 || pace > 2.5) return null;
      if (!sameEnds(take, sign.takes)) return null;
      const d = toClosest(take, sign.takes);
      return { sign, d, ok: d <= allowed(sign) };
    })
    .filter((x) => x !== null)
    .sort((p, q) => p.d - q.d);
  const best = scored.find((x) => x.ok);
  if (!best) return null;
  const rival = scored.find((x) => x.sign.word !== best.sign.word);
  return rival && rival.d < best.d * 1.15 ? null : best.sign;
}

export const TAKES = 5;
const MIN_TAKES = 3;

/** Leaves out takes that don't look like the rest; null when they vary too much to use. */
export function keepSimilar(takes: Take[]): Take[] | null {
  const kept = takes.filter((t, i) => {
    const near = takes.filter((_, j) => j !== i).map((x) => difference(t, x)).sort((p, q) => p - q);
    return near[Math.floor((near.length - 1) / 2)] <= 0.3;
  });
  return kept.length >= MIN_TAKES ? kept : null;
}

/** An already saved sign that a new one is easily confused with */
export function confusedWith(sign: MovingSign, saved: MovingSign[]): string | null {
  const other = saved.find(
    (s) =>
      s.word !== sign.word &&
      s.hands === sign.hands &&
      average(sign.takes.map((t) => toClosest(t, s.takes))) < Math.max(allowed(s), allowed(sign))
  );
  return other?.word ?? null;
}

// --- Saved signs, kept on this device (like the glove they were recorded with) ---

const KEY = 'asl-moving-signs';
const EVENT = 'asl-moving-signs-change';
let cache: MovingSign[] | null = null;

export function getMovingSigns(): MovingSign[] {
  if (cache) return cache;
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    cache = Array.isArray(list)
      ? list.filter((s) => typeof s?.word === 'string' && Array.isArray(s.takes) && s.takes.length > 0)
      : [];
  } catch {
    cache = [];
  }
  return cache;
}
function store(list: MovingSign[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    return false;
  }
  cache = list;
  window.dispatchEvent(new Event(EVENT));
  return true;
}
/** Saves a sign, replacing an earlier recording of the same word. False if there is no room. */
export const saveMovingSign = (sign: MovingSign) =>
  store([...getMovingSigns().filter((s) => s.word !== sign.word), sign]);
export const deleteMovingSign = (word: string) => store(getMovingSigns().filter((s) => s.word !== word));

export function useMovingSigns(): MovingSign[] {
  const [list, setList] = useState(getMovingSigns);
  useEffect(() => {
    const update = () => setList(getMovingSigns());
    const elsewhere = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      cache = null;
      update();
    };
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', elsewhere);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener('storage', elsewhere);
    };
  }, []);
  return list;
}

// --- The live gloves ---

const movementListeners = new Set<(frames: Frame[]) => void>();
const track = createTracker((frames) => movementListeners.forEach((f) => f(frames)));
let leftNow: { t: number; values: number[] } | null = null;
let rightAt = 0;

/** Every raw reading from a glove goes through here. */
export function addReading(s: SensorReading, side: 'right' | 'left'): void {
  const t = Date.now();
  const values = FINGERS.map((k) => s[k]);
  if (side === 'left') {
    leftNow = { t, values };
    return;
  }
  rightAt = t;
  track({ t, right: values, left: leftIsSending() ? leftNow!.values : null });
}
export const rightIsSending = () => Date.now() - rightAt < 1000;
export const leftIsSending = () => !!leftNow && Date.now() - leftNow.t < LEFT_FRESH_MS;

/** Called with each finished movement. Returns the unsubscribe function. */
export function onMovement(f: (frames: Frame[]) => void): () => void {
  movementListeners.add(f);
  return () => {
    movementListeners.delete(f);
  };
}
