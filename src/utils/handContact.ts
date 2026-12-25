/**
 * Keeps the avatar's two hands from passing through each other.
 *
 * Sign entries say where each palm goes, which can't account for how thick his hands are: palms
 * placed at the same spot sank into one another. For a two-handed sign this works out, moment by
 * moment, the smallest shift that lets the hands meet at the skin instead, changing smoothly
 * through the sign. Hands that stop just short of a touch are brought together.
 *
 * Each hand is a set of capsules (a line with a thickness): three per finger, the palm, and the
 * forearm. Lengths are in half shoulder widths, as in the sign data.
 */

/** ax, ay, az, bx, by, bz, radius */
export type Capsule = [number, number, number, number, number, number, number];
export type Vec = [number, number, number];

export const FINGER_RADII: Record<string, Vec> = {
  Thumb: [0.06, 0.045, 0.032],
  Index: [0.044, 0.04, 0.028],
  Middle: [0.046, 0.041, 0.027],
  Ring: [0.036, 0.036, 0.024],
  Pinky: [0.032, 0.028, 0.022],
};
/** From the last joint to the end of the fingertip */
export const TIP_LENGTHS: Record<string, number> = { Thumb: 0.158, Index: 0.122, Middle: 0.14, Ring: 0.121, Pinky: 0.105 };
export const PALM_RADIUS = 0.075;
export const FOREARM_RADIUS = 0.1;

const SOFT = 0.015; // skin gives a little where hands press together
const REACH = 0.6; // the furthest hands are ever moved apart
const NEAR = 0.08; // hands that come this close were meant to touch

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** The space between two capsules' surfaces when p is shifted by (ox, oy, oz); negative inside */
function gap(p: Capsule, q: Capsule, ox: number, oy: number, oz: number): number {
  const ux = p[3] - p[0], uy = p[4] - p[1], uz = p[5] - p[2];
  const vx = q[3] - q[0], vy = q[4] - q[1], vz = q[5] - q[2];
  const wx = p[0] + ox - q[0], wy = p[1] + oy - q[1], wz = p[2] + oz - q[2];
  const a = ux * ux + uy * uy + uz * uz || 1e-9;
  const e = vx * vx + vy * vy + vz * vz || 1e-9;
  const b = ux * vx + uy * vy + uz * vz;
  const c = ux * wx + uy * wy + uz * wz;
  const f = vx * wx + vy * wy + vz * wz;
  const den = a * e - b * b;
  let s = den > 1e-10 ? clamp01((b * f - c * e) / den) : 0;
  let t = (b * s + f) / e;
  if (t < 0) {
    t = 0;
    s = clamp01(-c / a);
  } else if (t > 1) {
    t = 1;
    s = clamp01((b - c) / a);
  }
  const dx = wx + ux * s - vx * t, dy = wy + uy * s - vy * t, dz = wz + uz * s - vz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - p[6] - q[6];
}

/** The smallest space between two hands, with the first shifted. The last capsule is the forearm. */
export function handGap(R: Capsule[], L: Capsule[], o: Vec): number {
  let least = Infinity;
  for (let i = 0; i < R.length; i++)
    for (let j = 0; j < L.length; j++) {
      if (i === R.length - 1 && j === L.length - 1) continue;
      const d = gap(R[i], L[j], o[0], o[1], o[2]);
      if (d < least) least = d;
    }
  return least;
}

/** Every pair of parts that could touch, closest first, with the space between them now */
type Pair = { p: Capsule; q: Capsule; g: number };
const sphere = (c: Capsule) => {
  const x = (c[3] - c[0]) / 2, y = (c[4] - c[1]) / 2, z = (c[5] - c[2]) / 2;
  return [c[0] + x, c[1] + y, c[2] + z, Math.sqrt(x * x + y * y + z * z) + c[6]];
};
function pairsOf(R: Capsule[], L: Capsule[]): Pair[] {
  const out: Pair[] = [];
  const around = L.map(sphere);
  R.forEach((p, i) => {
    const a = sphere(p);
    L.forEach((q, j) => {
      if (i === R.length - 1 && j === L.length - 1) return;
      const b = around[j];
      const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2];
      const far = REACH + a[3] + b[3];
      if (x * x + y * y + z * z > far * far) return;
      const g = gap(p, q, 0, 0, 0);
      if (g < REACH) out.push({ p, q, g });
    });
  });
  return out.sort((a, b) => a.g - b.g);
}
/** handGap from those pairs: a shift of length t closes a space by at most t, so far pairs are skipped */
function pairGap(pairs: Pair[], x: number, y: number, z: number, t: number): number {
  let least = Infinity;
  for (const { p, q, g } of pairs) {
    if (g - t > least) break;
    const d = gap(p, q, x, y, z);
    if (d < least) least = d;
  }
  return least;
}

// Straight apart comes first: his right hand toward his right, which is -x
const APART: Vec = [-1, 0, 0];
const DIRECTIONS: Vec[] = [APART];
for (let x = -1; x <= 1; x++)
  for (let y = -1; y <= 1; y++)
    for (let z = -1; z <= 1; z++) {
      const n = Math.hypot(x, y, z);
      if (n && n < 1.6 && !(x === -1 && n === 1)) DIRECTIONS.push([x / n, y / n, z / n]);
    }

const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const far2 = (a: Vec, b: Vec) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** How much worse a direction is than its length says */
const awkward = (mirrored: HandsMoment['mirrored'], d: Vec) =>
  !mirrored || d === APART ? 1 : mirrored === 'crossed' && !d[0] && !d[1] ? 8 : 100;

export interface HandsMoment {
  R: Capsule[];
  L: Capsule[];
  /**
   * Set when the hands are mirror images. Side by side they part straight sideways; crossed (as in
   * LOVE) one goes in front of the other. Either way neither ends up higher, so the fingers stay level.
   */
  mirrored: 'beside' | 'crossed' | null;
}

/**
 * For each moment, how far to shift the right hand relative to the left so that they don't overlap.
 * Pauses after each moment, so the caller can spread the work over several frames.
 */
export function* separateHands(moments: HandsMoment[]): Generator<void, Vec[]> {
  // The ways out at each moment: straight on if the hands are clear, or the first clear spot in each direction
  const ways: { at: Vec; cost: number }[][] = [];
  for (const { R, L, mirrored } of moments) {
    yield;
    const pairs = pairsOf(R, L);
    const now = pairs.length ? -pairs[0].g : -REACH;
    if (now <= SOFT) {
      ways.push([{ at: [0, 0, 0], cost: 0 }]);
      continue;
    }
    const out: { at: Vec; cost: number }[] = [];
    let shortest = REACH;
    for (const d of DIRECTIONS) {
      let t = 0;
      let deep = now;
      for (let i = 0; i < 10 && deep > SOFT && t < (d === APART ? REACH : Math.min(REACH, shortest * 1.8)); i++) {
        t += Math.max(deep - SOFT, 0.02);
        deep = -pairGap(pairs, d[0] * t, d[1] * t, d[2] * t, t);
      }
      if (deep <= SOFT && !(mirrored && d === APART)) shortest = Math.min(shortest, t);
      out.push({ at: [d[0] * t, d[1] * t, d[2] * t], cost: t * t * awkward(mirrored, d) + (deep > SOFT ? 5 : 0) });
    }
    ways.push(out);
  }
  // The smoothest cheap path through them
  const total: number[][] = [ways[0].map((w) => w.cost)];
  const from: number[][] = [[]];
  for (let i = 1; i < ways.length; i++) {
    total.push([]);
    from.push([]);
    for (const w of ways[i]) {
      let best = Infinity;
      let k = 0;
      ways[i - 1].forEach((v, j) => {
        const c = total[i - 1][j] + 6 * far2(v.at, w.at);
        if (c < best) {
          best = c;
          k = j;
        }
      });
      total[i].push(best + w.cost);
      from[i].push(k);
    }
  }
  const last = ways.length - 1;
  let k = total[last].indexOf(Math.min(...total[last]));
  const path: Vec[] = new Array(ways.length);
  for (let i = last; i >= 0; i--) {
    path[i] = ways[i][k].at;
    k = from[i][k];
  }
  return path;
}

/** Evens out a path of shifts so the hands glide rather than jump */
export function smoothPath(path: Vec[]): Vec[] {
  const at = (i: number) => path[Math.min(path.length - 1, Math.max(0, i))];
  return path.map((_, i) => {
    let sum: Vec = [0, 0, 0];
    for (const [j, w] of [[-2, 1], [-1, 4], [0, 6], [1, 4], [2, 1]]) sum = add(sum, at(i + j), w / 16);
    return sum;
  });
}

/** If the hands come very close but never touch, the shift that closes the last bit where they are closest */
export function closeGap(moments: HandsMoment[]): Vec[] | null {
  const gaps = moments.map((m) => handGap(m.R, m.L, [0, 0, 0]));
  const least = Math.min(...gaps);
  if (least <= 0.004 || least > NEAR) return null;
  const { R, L, mirrored } = moments[gaps.indexOf(least)];
  let best: Vec = [0, 0, 0];
  let left = least;
  for (const d of mirrored ? [[1, 0, 0] as Vec] : DIRECTIONS) {
    const g = handGap(R, L, [d[0] * least, d[1] * least, d[2] * least]);
    if (g < left && g > -SOFT) {
      left = g;
      best = [d[0] * least, d[1] * least, d[2] * least];
    }
  }
  // Full strength at the closest moments, fading out as the hands move apart
  return gaps.map((g) => {
    const k = clamp01(1 - (g - least) / 0.12);
    return [best[0] * k, best[1] * k, best[2] * k];
  });
}
