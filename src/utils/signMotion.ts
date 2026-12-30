import type { AvatarSign, HandKey, SignKey } from './avatarSigns.ts';

/**
 * How a sign's movement flows from one key to the next, so the hands keep moving
 * through a sign instead of stopping at each step.
 */

export type Vec3 = [number, number, number];

/** Seconds a sign may stand still before it moves, partway, and at its end */
const START_HOLD = 0.06;
const MIDDLE_HOLD = 0.08;
const END_HOLD = 0.12;

const sameHand = (a?: HandKey, b?: HandKey) => !b || (!!a && JSON.stringify(a) === JSON.stringify(b));

/** Shortens the still moments written into a sign (two keys in a row with the same hands) */
export function trimHolds(sign: AvatarSign): AvatarSign {
  const { keys } = sign;
  let r = keys[0]?.r;
  let l = keys[0]?.l;
  const still = keys.slice(1).map((k) => {
    const same = sameHand(r, k.r) && sameHand(l, k.l);
    r = k.r ?? r;
    l = k.l ?? l;
    return same;
  });
  // A sign that is one held pose stays as it is
  if (!still.includes(true) || !still.includes(false)) return sign;
  const first = still.indexOf(false);
  const last = still.lastIndexOf(false);
  let t = keys[0].t;
  const out: SignKey[] = [{ ...keys[0] }];
  still.forEach((same, i) => {
    let gap = keys[i + 1].t - keys[i].t;
    if (same) gap = Math.min(gap, i < first ? START_HOLD : i > last ? END_HOLD : MIDDLE_HOLD);
    t += gap;
    out.push({ ...keys[i + 1], t });
  });
  return { ...sign, keys: out };
}

/** The fastest a person's hand turns (degrees a second) and travels (half shoulder widths a second) */
const TURN_TOP = 500;
const TRAVEL_TOP = 8;

/** Degrees a hand turns between two poses, whichever way the fingers point and the palm faces */
function turnBetween(a: HandKey, b: HandKey): number {
  const axes = ({ fingers, palm }: HandKey): Vec3[] | null => {
    const n = len(fingers as Vec3);
    const f = fingers.map((x) => x / n) as Vec3;
    const along = palm[0] * f[0] + palm[1] * f[1] + palm[2] * f[2];
    const p = palm.map((x, i) => x - along * f[i]) as Vec3;
    const m = len(p);
    // A palm asked to face along the fingers is free to turn
    if (n < 1e-6 || m < 0.3 * len(palm as Vec3)) return null;
    const q = p.map((x) => x / m) as Vec3;
    return [f, q, [f[1] * q[2] - f[2] * q[1], f[2] * q[0] - f[0] * q[2], f[0] * q[1] - f[1] * q[0]]];
  };
  const [A, B] = [axes(a), axes(b)];
  if (!A || !B) return 0;
  const trace = A.reduce((t, u, i) => t + u[0] * B[i][0] + u[1] * B[i][1] + u[2] * B[i][2], 0);
  return (Math.acos(Math.min(1, Math.max(-1, (trace - 1) / 2))) * 180) / Math.PI;
}

/**
 * Gives any step of a sign that is quicker than a person could manage the time a person would take,
 * so a big reach or a turn of the wrist doesn't snap across. Small quick movements stay quick.
 */
export function humanPace(sign: AvatarSign): AvatarSign {
  const { keys } = sign;
  const need = keys.map(() => 0);
  for (const hand of ['r', 'l'] as const) {
    const at = keys.flatMap((k, i) => (k[hand] ? [{ i, h: k[hand]! }] : []));
    const moves = at.slice(1).map((b, j) => b.h.pos.map((x, c) => x - at[j].h.pos[c]) as Vec3);
    const goesOn = (a?: Vec3, b?: Vec3) =>
      !!a && !!b && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > 0.3 * len(a) * len(b);
    moves.forEach((m, j) => {
      // From rest to rest the top speed is 1.875 times the average; carrying on, it is much nearer to it
      const peak = 1.875 - (goesOn(moves[j - 1], m) ? 0.4 : 0) - (goesOn(m, moves[j + 1]) ? 0.4 : 0);
      const seconds = Math.max((peak * len(m)) / TRAVEL_TOP, (1.7 * turnBetween(at[j].h, at[j + 1].h)) / TURN_TOP);
      need[at[j + 1].i] = Math.max(need[at[j + 1].i], at[j + 1].i === at[j].i + 1 ? seconds : 0);
    });
  }
  let late = 0;
  let changed = false;
  const out = keys.map((k, i) => {
    if (i) late += Math.max(0, need[i] - (k.t - keys[i - 1].t));
    changed ||= late > 0.005;
    return { ...k, t: k.t + late };
  });
  return changed ? { ...sign, keys: out } : sign;
}

/**
 * Seconds a sign starts moving before the arms finish rising into it. Short, so the hands still
 * reach the place the sign starts from (the ear, the mouth) without waiting there.
 * Numbers begin by holding still to be read, and J and Z are drawn at their own pace: none for them.
 */
export function startOverlap(sign: AvatarSign): number {
  const [a, b] = sign.keys;
  if (!b || sign.id.startsWith('letter-')) return 0;
  const waits = sameHand(a.r, b.r) && sameHand(a.l, b.l) && b.t - a.t > START_HOLD + 0.01;
  return waits ? 0 : 0.06;
}

/**
 * Seconds to travel from one sign to the next. People take longer over a longer reach, though not
 * in proportion: they also move faster. Turning the hand over takes time too. Distances are in half
 * shoulder widths.
 */
export function travelTime(from: AvatarSign | null, to: AvatarSign): number {
  let far = 0;
  let turn = 0;
  for (const hand of ['r', 'l'] as const) {
    const b = to.keys.find((k) => k[hand])?.[hand];
    const a = [...(from?.keys ?? [])].reverse().find((k) => k[hand])?.[hand];
    if (!b) continue;
    if (a) turn = Math.max(turn, turnBetween(a, b));
    // A hand that wasn't in use comes up from his side
    const p = a?.pos ?? [hand === 'r' ? 1 : -1, -1.6, 0.3];
    far = Math.max(far, Math.hypot(b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]));
  }
  return Math.min(0.85, Math.max(0.36 + 0.15 * far, (1.875 * turn) / TURN_TOP));
}

const len = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);

/**
 * The velocity a hand passes a key at, from the moves (and their seconds) either side of it.
 * Straight on: it keeps its speed. Round a curve: it follows the curve. At a square corner it
 * slows down but does not stop. Where it turns back (or holds) it comes to rest.
 */
export function passingVelocity(before: Vec3, tBefore: number, after: Vec3, tAfter: number): Vec3 {
  const [a, b] = [len(before), len(after)];
  if (a < 1e-6 || b < 1e-6) return [0, 0, 0];
  const cos = (before[0] * after[0] + before[1] * after[1] + before[2] * after[2]) / (a * b);
  const dir = before.map((v, i) => v / a + after[i] / b) as Vec3;
  const d = len(dir);
  if (cos <= -0.7 || d < 1e-6) return [0, 0, 0];
  const speed = 2 / (tBefore / a + tAfter / b);
  // Round shapes are written as their top, side, bottom and side: there both moves share an axis.
  // The corners of a box do not, and must stay corners.
  const shared = before.map((v, i) => (v * after[i] > 0 ? Math.min(Math.abs(v) / a, Math.abs(after[i]) / b) : 0)) as Vec3;
  const round = Math.min(1, len(shared) / 0.7);
  const along = cos >= 0 ? 1 + 0.11 * (1 - cos) : 1.11 * (1 + cos / 0.7);
  const k = (speed * along * (0.35 + 0.65 * round)) / d;
  return [dir[0] * k, dir[1] * k, dir[2] * k];
}

/** Position within a move at u (0 to 1), leaving and arriving at the given velocities */
export function between(from: Vec3, to: Vec3, seconds: number, u: number, v0: Vec3, v1: Vec3): Vec3 {
  // The smoothest curve there is between two points, and the one real hands follow: the push builds
  // up and fades away instead of starting and stopping at once
  const u3 = u * u * u;
  const s = u3 * (10 - 15 * u + 6 * u * u);
  const m0 = (u - u3 * (6 - 8 * u + 3 * u * u)) * seconds;
  const m1 = -u3 * (4 - 7 * u + 3 * u * u) * seconds;
  return from.map((p, i) => p + (to[i] - p) * s + v0[i] * m0 + v1[i] * m1) as Vec3;
}
