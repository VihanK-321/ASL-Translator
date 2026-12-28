import { useEffect, useState } from 'react';
import { isAsleep, noteMotion } from './motionFeed.ts';
import type { SensorReading } from '../types.ts';

/**
 * Moving signs: signs where the fingers or the hand move, read from frames of glove readings.
 *
 * Each right-glove reading (about 20 a second) makes a frame, with the left glove's newest
 * reading if it is sending. When something starts to change a movement begins; when the hand is
 * still again it ends, and it is compared with the movements the user recorded.
 *
 * Flex sensors feel finger bends only. A glove with a motion sensor adds tilt, turning and
 * movement, so signs that move the whole hand (like J) can be read too.
 */
export interface Frame {
  t: number;
  /** Five fingers, then six motion numbers if that glove has a motion sensor. Motion is scaled so
   *  that 100 is about as big as a full finger bend: 1 g of pull, or turning 400 degrees a second. */
  right: number[];
  left: number[] | null;
}
export interface Take {
  /** POINTS frames spread evenly over the movement: the fingers of each hand, then the motion of each */
  points: number[][];
  ms: number;
  /** How many of the numbers in each point are fingers */
  fingers: number;
}
export interface MovingSign {
  word: string;
  hands: 'right' | 'both';
  /** Which gloves had a motion sensor when it was recorded; they need it to read the sign */
  motion: { right: boolean; left: boolean };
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
const FINGER_COUNT = 5;
/** A left reading older than this doesn't count: the glove was unplugged or sends letters only */
const LEFT_FRESH_MS = 400;

const FINGERS: (keyof SensorReading)[] = ['a', 'c', 'd', 'b', 'e'];

/** The most any one finger or motion number changed over these frames */
function change(frames: Frame[]): number {
  let most = 0;
  for (const side of ['right', 'left'] as const) {
    for (let i = 0; i < frames[0].right.length || i < (frames[0].left?.length ?? 0); i++) {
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

/** Called with a finished movement, and since when the hand had been still before it */
export type MovementHandler = (frames: Frame[], stillSince: number) => void;

/** Cuts a stream of frames into movements. */
export function createTracker(onMovement: MovementHandler) {
  let frames: Frame[] = [];
  let startedAt: number | null = null;
  let tooLong = false;
  let raw: Frame | null = null;
  let stillSince = 0;
  return (reading: Frame) => {
    // Averaged with the reading before it, which steadies sensor jitter
    const before = raw && reading.t - raw.t <= 500 ? raw : reading;
    raw = reading;
    const mix = (now: number[], old: number[]) => now.map((v, i) => (v + (old[i] ?? v)) / 2);
    const f: Frame = {
      t: reading.t,
      right: mix(reading.right, before.right),
      left: reading.left && mix(reading.left, before.left ?? reading.left),
    };
    const last = frames[frames.length - 1];
    if (!last) stillSince = f.t;
    // A motion sensor was found or lost: the frames before and after can't be compared
    const changed = last && last.right.length !== f.right.length;
    if (last && (f.t - last.t > 500 || changed)) {
      // The readings stopped for a while: start over
      frames = [];
      startedAt = null;
      tooLong = false;
      stillSince = f.t;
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
    const stillFrom = stillSince;
    startedAt = null;
    tooLong = false;
    stillSince = settled[0].t;
    frames = settled;
    if (ok) onMovement(movement, stillFrom);
  };
}

/** Which hands of a movement came with motion numbers all the way through */
export const motionIn = (frames: Frame[], hands: MovingSign['hands']): MovingSign['motion'] => ({
  right: frames.every((f) => f.right.length > FINGER_COUNT),
  left: hands === 'both' && frames.every((f) => (f.left?.length ?? 0) > FINGER_COUNT),
});

/** Spreads a movement over a fixed number of points, so fast and slow ones can be compared. */
export function toTake(frames: Frame[], hands: MovingSign['hands'], motion = motionIn(frames, hands)): Take | null {
  if (frames.length < 2 || (hands === 'both' && frames.some((f) => !f.left))) return null;
  const has = motionIn(frames, hands);
  if ((motion.right && !has.right) || (motion.left && !has.left)) return null;
  const rows = frames.map((f) => [
    ...f.right.slice(0, FINGER_COUNT),
    ...(hands === 'both' ? f.left!.slice(0, FINGER_COUNT) : []),
    ...(motion.right ? f.right.slice(FINGER_COUNT) : []),
    ...(motion.left ? f.left!.slice(FINGER_COUNT) : []),
  ]);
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
  return { points, ms, fingers: hands === 'both' ? 2 * FINGER_COUNT : FINGER_COUNT };
}

/** How different two movements are (0 = the same; 1 = about a full bend apart all the way). */
export function difference(a: Take, b: Take): number {
  const n = a.points.length;
  const m = b.points.length;
  const band = 5; // how far one may run ahead of the other
  // Fingers and motion count equally, however many numbers each has
  const part = (p: number[], q: number[], from: number, to: number) => {
    let sum = 0;
    for (let c = from; c < to; c++) sum += (p[c] - q[c]) ** 2;
    return sum / (to - from);
  };
  const width = a.points[0].length;
  const cost = (i: number, j: number) => {
    const fingers = part(a.points[i], b.points[j], 0, a.fingers);
    const all = width > a.fingers ? (fingers + part(a.points[i], b.points[j], a.fingers, width)) / 2 : fingers;
    return Math.sqrt(all) / 100;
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

/**
 * Every finger must start and finish near where it did in the takes: one wrong finger is another
 * sign. The hand must be tilted roughly the same way too; turning speed is about zero at both ends.
 */
function sameEnds(take: Take, takes: Take[]): boolean {
  return [0, POINTS - 1].every((at) =>
    take.points[at].every((v, c) => {
      const seen = takes.map((t) => t.points[at][c]);
      const mid = average(seen);
      const spread = Math.sqrt(average(seen.map((x) => (x - mid) ** 2)));
      const m = c - take.fingers;
      if (m >= 0) return m % 6 > 2 || Math.abs(v - mid) <= Math.min(90, Math.max(60, 3 * spread));
      return Math.abs(v - mid) <= Math.min(45, Math.max(34, 3 * spread));
    })
  );
}

/** How far a movement may be from a sign's takes: wider for people whose takes vary more */
function allowed(sign: MovingSign): number {
  const own = sign.takes.map((t, i) => toClosest(t, sign.takes.filter((_, j) => j !== i)));
  const [least, most] = sign.motion.right || sign.motion.left ? [0.16, 0.32] : [0.14, 0.28];
  return Math.min(most, Math.max(least, 1.8 * average(own)));
}

/** The recorded sign a movement matches, or null when none is close or two are equally close. */
export function matchMovement(frames: Frame[], signs: MovingSign[]): MovingSign | null {
  const scored = signs
    .map((sign) => {
      const take = toTake(frames, sign.hands, sign.motion);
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

/** Takes with and without motion can't be compared: keep the kind most of them are */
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
      s.motion.right === sign.motion.right &&
      s.motion.left === sign.motion.left &&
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
      ? list
          .filter((s) => typeof s?.word === 'string' && Array.isArray(s.takes) && s.takes.length > 0)
          // Signs saved before motion sensors were supported
          .map((s) => ({
            ...s,
            motion: s.motion ?? { right: false, left: false },
            takes: s.takes.map((t: Take) => ({ ...t, fingers: t.fingers ?? t.points[0].length })),
          }))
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

/**
 * When each reading was made, from when it arrived. A glove sends at a steady pace, but when the
 * page is busy (the avatar loading, say) readings wait and then arrive all at once. Spacing them
 * at the glove's own pace keeps a movement's shape and speed.
 */
export function createClock() {
  let last: { arrived: number; made: number } | null = null;
  let pace = 50;
  // Arrivals since the page was last busy, and whether it is still catching up
  let calm: number[] = [];
  let steady = 2;
  return (arrived: number): number => {
    const since = last ? arrived - last.arrived : 0;
    // Nothing for this long: unplugged, not busy
    if (!last || since > 2500) {
      last = { arrived, made: arrived };
      calm = [arrived];
      steady = 2;
      return arrived;
    }
    // Learn the pace over many readings, as they can come in pairs, but not from a wait or the
    // rush after it
    if (since > 150) steady = 0;
    else if (steady < 2) steady = since >= 0.6 * pace ? steady + 1 : 0;
    if (steady < 2) calm = [];
    else {
      calm.push(arrived);
      if (calm.length > 80) calm.shift();
      if (calm.length >= 12) pace = Math.min(150, Math.max(30, (arrived - calm[0]) / (calm.length - 1)));
    }
    const due = last.made + pace;
    // Drift slowly towards the real time; never ahead of it, and never backwards
    const made = Math.max(last.made + 1, Math.min(arrived, due + Math.max(-4, Math.min(4, 0.05 * (arrived - due)))));
    last = { arrived, made };
    return made;
  };
}
const rightClock = createClock();

const movementListeners = new Set<MovementHandler>();
const track = createTracker((frames, stillSince) => movementListeners.forEach((f) => f(frames, stillSince)));
let leftNow: { t: number; values: number[] } | null = null;
let rightAt = 0;
let motionAt = 0;

/** Every raw reading from a glove goes through here. */
export function addReading(s: SensorReading, side: 'right' | 'left', raw: number[] | null): void {
  const t = Date.now();
  noteMotion(side, raw, t);
  // A sensor that isn't measuring counts as no sensor
  const motion = raw && !isAsleep(raw) ? raw : null;
  const values = [...FINGERS.map((k) => s[k]), ...(motion ?? [])];
  if (side === 'left') {
    leftNow = { t, values };
    return;
  }
  rightAt = t;
  if (motion) motionAt = t;
  track({ t: rightClock(t), right: values, left: leftIsSending() ? leftNow!.values : null });
}
export const rightIsSending = () => Date.now() - rightAt < 1000;
/** Whether the right glove's readings include a motion sensor */
export const motionIsSending = () => Date.now() - motionAt < 1000;
export const leftIsSending = () => !!leftNow && Date.now() - leftNow.t < LEFT_FRESH_MS;

/** Called with each finished movement. Returns the unsubscribe function. */
export function onMovement(f: MovementHandler): () => void {
  movementListeners.add(f);
  return () => {
    movementListeners.delete(f);
  };
}
