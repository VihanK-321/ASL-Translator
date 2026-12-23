/**
 * More whole signs for the avatar (batch 10 onward), kept apart from avatarSigns.ts so that
 * file stays readable. Same coordinates as there: x toward the signer's right, y up, z toward
 * the viewer, one unit = half her shoulder width. Spots near the face are given for Michelle's
 * proportions and fitted to each avatar's own face when played.
 */
import type { AvatarSign, FaceExpression, HandKey, SignKey } from './avatarSigns.ts';

type V3 = [number, number, number];
const UP: V3 = [0, 1, 0];
const DOWN: V3 = [0, -1, 0];
const FWD: V3 = [0, 0, 1];
const BACK: V3 = [0, 0, -1];
const IN: V3 = [-1, 0, 0];
const OUT: V3 = [1, 0, 0];

const h = (pos: V3, fingers: V3, palm: V3, shape: string): HandKey => ({ pos, fingers, palm, shape });
const fx = (v: V3): V3 => [-v[0], v[1], v[2]];
/** The other hand doing the mirror image */
const mir = (k: HandKey): HandKey => h(fx(k.pos), fx(k.fingers), fx(k.palm), k.shape);
const at = (k: HandKey, pos: V3, shape = k.shape): HandKey => h(pos, k.fingers, k.palm, shape);

// Body spots (Michelle's proportions; faces are fitted per avatar)
const BASE = h([-0.2, -0.3, 1.45], [0.6, 0, 1], UP, 'FLAT'); // left palm up, as a base
const FIST = h([-0.1, -0.05, 1.5], OUT, BACK, 'S'); // left fist, back of hand up
const FOREHEAD: V3 = [0.45, 1.6, 1.35];
const CHIN: V3 = [0.08, 0.82, 1.45];
const MOUTH: V3 = [0.1, 0.8, 1.5];
const NOSE: V3 = [0.12, 1.02, 1.52];
const CHEEK: V3 = [0.35, 0.95, 1.38];
const TEMPLE: V3 = [0.62, 1.6, 1.22];
const CHEST: V3 = [0.05, 0.05, 1.0];

type Left = HandKey | 'mirror' | undefined;
const withLeft = (keys: { t: number; r: HandKey; l?: HandKey }[], l: Left): SignKey[] =>
  keys.map((key, i) => {
    if (l === 'mirror') return { ...key, l: mir(key.r) };
    if (l && i === 0) return { ...key, l };
    return key;
  });

/** Back and forth between two hand states, n times */
function rep(a: HandKey, b: HandKey, l?: Left, n = 2, dt = 0.25): SignKey[] {
  const keys = [];
  for (let i = 0; i < n * 2; i++) keys.push({ t: i * dt, r: i % 2 ? b : a });
  return withLeft(keys, l);
}
/** Hold a hand state, then move to another */
function mv(a: HandKey, b: HandKey, l?: Left, hold = 0.25, dur = 0.6): SignKey[] {
  return withLeft(
    [
      { t: 0, r: a },
      { t: hold, r: a },
      { t: hold + dur, r: b },
    ],
    l
  );
}
/** Through a list of hand states, evenly spaced */
function path(states: HandKey[], l?: Left, dt = 0.3): SignKey[] {
  return withLeft(states.map((r, i) => ({ t: i * dt, r })), l);
}
/** A small circle around a centre (in the up/across plane, or the forward/across plane) */
function circ(k: HandKey, r = 0.15, l?: Left, plane: 'xy' | 'xz' | 'yz' = 'xy', rounds = 1, dt = 0.22): SignKey[] {
  const c = k.pos;
  const pts: HandKey[] = [];
  for (let i = 0; i <= rounds * 4; i++) {
    const a = (i * Math.PI) / 2;
    const p: V3 =
      plane === 'xy'
        ? [c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r, c[2]]
        : plane === 'xz'
          ? [c[0] + Math.sin(a) * r, c[1], c[2] + Math.cos(a) * r]
          : [c[0], c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * r];
    pts.push(at(k, p));
  }
  return path(pts, l, dt);
}
/** Two hands, each with its own path, step by step */
function two(r: HandKey[], l: HandKey[], dt = 0.3): SignKey[] {
  return r.map((rk, i) => ({ t: i * dt, r: rk, l: l[i] ?? l[l.length - 1] }));
}

const sign = (id: string, label: string, keys: SignKey[]): [string, AvatarSign] => [id, { id, label, keys }];
/** A day of the week: its letter circling beside the shoulder */
const day = (id: string, letter: string, fingers: V3 = UP) =>
  sign(id, id.toUpperCase(), circ(h([0.7, 0.45, 1.6], fingers, BACK, letter), 0.12));

export const EXTRA_SIGNS: Record<string, AvatarSign> = Object.fromEntries([
  // ---- Batch 10: days ----
  day('monday', 'M'),
  day('tuesday', 'T'),
  day('wednesday', 'W'),
  day('thursday', 'H', IN),
  day('friday', 'F'),
  day('saturday', 'S'),
  sign('sunday', 'SUNDAY', rep(h([0.4, 0.4, 1.6], UP, FWD, 'FLAT'), h([0.65, 0.55, 1.6], UP, FWD, 'FLAT'), 'mirror')),

  // ---- Food ----
  sign(
    'hamburger',
    'HAMBURGER',
    two(
      [h([0.05, 0.12, 1.6], FWD, DOWN, 'C'), h([0.05, -0.02, 1.6], FWD, UP, 'C'), h([0.05, 0.12, 1.6], FWD, DOWN, 'C'), h([0.05, -0.02, 1.6], FWD, UP, 'C')],
      [h([-0.05, -0.02, 1.6], FWD, UP, 'C'), h([-0.05, 0.12, 1.6], FWD, DOWN, 'C'), h([-0.05, -0.02, 1.6], FWD, UP, 'C'), h([-0.05, 0.12, 1.6], FWD, DOWN, 'C')],
      0.3
    )
  ),
  sign(
    'sandwich',
    'SANDWICH',
    two(
      [h([0.1, 0.45, 1.85], BACK, DOWN, 'FLAT'), h([0.1, 0.72, 1.6], BACK, DOWN, 'FLAT'), h([0.1, 0.45, 1.85], BACK, DOWN, 'FLAT'), h([0.1, 0.72, 1.6], BACK, DOWN, 'FLAT')],
      [h([0.05, 0.38, 1.85], BACK, UP, 'FLAT'), h([0.05, 0.65, 1.6], BACK, UP, 'FLAT'), h([0.05, 0.38, 1.85], BACK, UP, 'FLAT'), h([0.05, 0.65, 1.6], BACK, UP, 'FLAT')],
      0.3
    )
  ),
  sign('cheese', 'CHEESE', rep(h([-0.1, -0.15, 1.5], [-0.6, 0, 1], DOWN, 'FLAT'), h([-0.1, -0.15, 1.5], [0.3, 0, 1], DOWN, 'FLAT'), BASE)),
  sign('salad', 'SALAD', rep(h([0.45, -0.15, 1.55], [-0.3, 0.4, 1], UP, 'CLAW'), h([0.25, 0.15, 1.6], [-0.3, 0.4, 1], UP, 'CLAW'), 'mirror')),
  sign('meat', 'MEAT', rep(h([-0.02, 0.05, 1.5], DOWN, IN, 'F'), h([-0.02, 0.0, 1.5], DOWN, IN, 'F'), h([-0.15, 0.0, 1.5], FWD, IN, 'FLAT'))),
  sign('vegetable', 'VEGETABLE', rep(h([0.25, 0.85, 1.42], UP, FWD, 'V'), h([0.25, 0.85, 1.42], UP, BACK, 'V'))),
  sign('fruit', 'FRUIT', rep(h([0.25, 0.85, 1.42], UP, FWD, 'F'), h([0.25, 0.85, 1.42], UP, BACK, 'F'))),
  sign('cake', 'CAKE', mv(h([-0.35, -0.15, 1.5], DOWN, DOWN, 'CLAW'), h([0.05, -0.15, 1.6], DOWN, DOWN, 'CLAW'), BASE)),
  sign('chocolate', 'CHOCOLATE', circ(h([-0.05, 0.12, 1.55], DOWN, IN, 'C'), 0.1, h([-0.1, -0.05, 1.5], [0.6, 0, 1], DOWN, 'FLAT'), 'xz')),
  sign('sweet', 'SWEET', rep(h(CHIN, UP, BACK, 'FLAT'), h([0.08, 0.62, 1.5], UP, BACK, 'FLAT'))),

  // ---- Animals ----
  sign('mouse', 'MOUSE', rep(h([0.18, 1.02, 1.55], UP, IN, 'POINT'), h([0.0, 1.02, 1.55], UP, IN, 'POINT'))),
  sign('rabbit', 'RABBIT', rep(h([0.4, 2.2, 1.0], UP, BACK, 'U'), h([0.4, 2.2, 1.0], [0, 0.6, -0.8], DOWN, 'U'), 'mirror')),
  sign('lion', 'LION', mv(h([0.3, 2.1, 1.5], DOWN, DOWN, 'CLAW'), h([0.3, 2.15, 0.9], DOWN, DOWN, 'CLAW'))),
  sign('monkey', 'MONKEY', rep(h([0.75, -0.25, 1.05], IN, BACK, 'CLAW'), h([0.75, 0.1, 1.05], IN, BACK, 'CLAW'), 'mirror')),
  sign('elephant', 'ELEPHANT', path([h(NOSE, FWD, DOWN, 'FLAT'), h([0.12, 0.45, 1.75], [0, -0.7, 0.7], DOWN, 'FLAT'), h([0.15, 0.05, 1.95], [0, -0.3, 1], DOWN, 'FLAT'), h([0.18, 0.2, 2.15], [0, 0.4, 1], DOWN, 'FLAT')])),
  sign(
    'snake',
    'SNAKE',
    path([h([0.1, 0.8, 1.6], FWD, DOWN, 'BENT_V'), h([0.22, 0.72, 1.8], FWD, DOWN, 'BENT_V'), h([0.05, 0.62, 1.95], FWD, DOWN, 'BENT_V'), h([0.22, 0.52, 2.1], FWD, DOWN, 'BENT_V')])
  ),
  sign('duck', 'DUCK', rep(h(MOUTH, FWD, DOWN, 'NO_OPEN'), h(MOUTH, FWD, DOWN, 'NO_CLOSED'))),
  sign('animal', 'ANIMAL', rep(h([0.35, 0.1, 1.0], [-0.3, 0.5, -0.8], BACK, 'BENT'), h([0.25, 0.1, 1.0], [-0.3, 0.5, -0.8], BACK, 'BENT'), 'mirror')),

  // ---- Nature ----
  sign(
    'wind',
    'WIND',
    two(
      [h([0.4, 0.3, 1.6], UP, IN, 'OPEN'), h([0.85, 0.35, 1.6], [0.4, 1, 0], IN, 'OPEN'), h([0.4, 0.3, 1.6], UP, IN, 'OPEN'), h([0.85, 0.35, 1.6], [0.4, 1, 0], IN, 'OPEN')],
      [h([-0.7, 0.3, 1.6], UP, OUT, 'OPEN'), h([-0.25, 0.35, 1.6], [0.4, 1, 0], OUT, 'OPEN'), h([-0.7, 0.3, 1.6], UP, OUT, 'OPEN'), h([-0.25, 0.35, 1.6], [0.4, 1, 0], OUT, 'OPEN')],
      0.35
    )
  ),
  sign('cloud', 'CLOUD', circ(h([0.5, 1.9, 1.45], FWD, DOWN, 'CLAW'), 0.15, 'mirror')),
  sign('moon', 'MOON', mv(h([0.4, 1.25, 1.45], UP, IN, 'HOOK_L'), h([0.65, 2.15, 1.5], UP, IN, 'HOOK_L'))),
  sign(
    'star',
    'STAR',
    two(
      [h([0.7, 1.3, 1.6], UP, FWD, 'POINT'), h([0.7, 1.8, 1.6], UP, FWD, 'POINT'), h([0.7, 1.3, 1.6], UP, FWD, 'POINT'), h([0.7, 1.8, 1.6], UP, FWD, 'POINT')],
      [h([-0.7, 1.8, 1.6], UP, FWD, 'POINT'), h([-0.7, 1.3, 1.6], UP, FWD, 'POINT'), h([-0.7, 1.8, 1.6], UP, FWD, 'POINT'), h([-0.7, 1.3, 1.6], UP, FWD, 'POINT')],
      0.25
    )
  ),
  sign('sky', 'SKY', mv(h([-0.5, 1.9, 1.5], [0.3, 1, 0], FWD, 'FLAT'), h([0.9, 1.9, 1.5], [0.3, 1, 0], FWD, 'FLAT'), undefined, 0.2, 0.9)),
  sign('ocean', 'OCEAN', [
    // WATER at the chin, then waves
    { t: 0, r: h([0.1, 0.8, 1.45], UP, IN, 'W') },
    { t: 0.3, r: h([0.1, 0.8, 1.35], UP, IN, 'W') },
    ...rep(h([0.4, -0.05, 1.5], FWD, DOWN, 'FLAT'), h([0.4, 0.2, 1.75], FWD, DOWN, 'FLAT'), 'mirror').map((key) => ({ ...key, t: key.t + 0.8 })),
  ]),
  sign(
    'mountain',
    'MOUNTAIN',
    two(
      [h([0.05, 0.12, 1.55], OUT, BACK, 'S'), h([0.05, 0.12, 1.55], OUT, BACK, 'S'), h([0.55, 0.35, 1.65], [0.4, 1, 0.3], FWD, 'FLAT'), h([0.85, 0.85, 1.7], [0.4, 1, 0.3], FWD, 'FLAT')],
      [FIST, FIST, h([-0.35, 0.1, 1.65], [0.3, 1, 0.3], FWD, 'FLAT'), h([-0.1, 0.55, 1.7], [0.3, 1, 0.3], FWD, 'FLAT')],
      0.3
    )
  ),
  sign('fire', 'FIRE', rep(h([0.35, -0.1, 1.6], UP, BACK, 'OPEN'), h([0.35, 0.25, 1.6], UP, BACK, 'BENT'), 'mirror', 3, 0.2)),
  sign('grass', 'GRASS', rep(h([0.1, 0.55, 1.45], UP, BACK, 'CLAW'), h([0.1, 0.72, 1.45], UP, BACK, 'CLAW'))),

  // ---- Body ----
  sign('head', 'HEAD', mv(h(TEMPLE, [-0.4, 0.3, -0.8], BACK, 'BENT'), h([0.58, 0.95, 1.28], [-0.4, 0.3, -0.8], BACK, 'BENT'))),
  sign('eyes', 'EYES', rep(h([0.3, 1.2, 1.55], BACK, IN, 'POINT'), h([0.3, 1.2, 1.45], BACK, IN, 'POINT'))),
  sign('nose', 'NOSE', rep(h([0.12, 1.02, 1.62], BACK, IN, 'POINT'), h([0.12, 1.02, 1.52], BACK, IN, 'POINT'))),
  sign('hand', 'HAND', mv(h([0.1, 0.1, 1.45], IN, DOWN, 'FLAT'), h([-0.3, 0.1, 1.55], IN, DOWN, 'FLAT'), h([-0.15, 0.0, 1.5], [0.6, 0, 1], DOWN, 'FLAT'))),
  sign('heart', 'HEART', rep(h([-0.25, 0.05, 1.12], BACK, BACK, 'MIDDLE'), h([-0.25, 0.05, 0.98], BACK, BACK, 'MIDDLE'))),
  sign('headache', 'HEADACHE', rep(h([0.45, 1.65, 1.45], IN, BACK, 'POINT'), h([0.25, 1.65, 1.45], IN, BACK, 'POINT'), 'mirror')),

  // ---- Clothes and home ----
  sign('shirt', 'SHIRT', rep(h([0.45, 0.3, 1.05], DOWN, BACK, 'F'), h([0.45, 0.3, 1.18], DOWN, BACK, 'F'))),
  sign('pants', 'PANTS', rep(h([0.7, -0.9, 1.15], DOWN, IN, 'OPEN'), h([0.7, -0.6, 1.15], DOWN, IN, 'OPEN'), 'mirror')),
  sign('coat', 'COAT', mv(h([0.5, 0.6, 1.15], UP, IN, 'A'), h([0.2, -0.3, 1.15], UP, IN, 'A'), 'mirror')),
  sign('dress', 'DRESS', mv(h([0.35, 0.2, 1.05], IN, BACK, 'OPEN'), h([0.65, -0.8, 1.1], IN, BACK, 'OPEN'), 'mirror')),
  sign('glasses', 'GLASSES', mv(h([0.38, 1.2, 1.45], IN, BACK, 'G'), h([0.75, 1.2, 1.2], IN, BACK, 'G'))),
  sign('light', 'LIGHT', mv(h([0.5, 1.6, 1.55], DOWN, DOWN, 'O'), h([0.5, 1.55, 1.6], DOWN, DOWN, 'OPEN'), undefined, 0.25, 0.3)),

  // ---- People ----
  sign(
    'husband',
    'HUSBAND',
    mv(h(FOREHEAD, [-0.6, 1, 0], IN, 'C'), h([0.05, 0.1, 1.55], FWD, DOWN, 'C'), h([-0.05, -0.02, 1.55], FWD, UP, 'C'))
  ),
  sign('wife', 'WIFE', mv(h(CHEEK, [-0.6, 1, 0], IN, 'C'), h([0.05, 0.1, 1.55], FWD, DOWN, 'C'), h([-0.05, -0.02, 1.55], FWD, UP, 'C'))),
  sign('parents', 'PARENTS', mv(h([0.35, 0.92, 1.4], UP, IN, 'OPEN'), h([0.4, 1.65, 1.35], UP, IN, 'OPEN'))),
  sign('uncle', 'UNCLE', rep(h(TEMPLE, UP, FWD, 'U'), h([0.72, 1.62, 1.22], UP, FWD, 'U'))),
  sign('aunt', 'AUNT', rep(h([0.55, 0.92, 1.3], UP, FWD, 'A'), h([0.65, 0.94, 1.3], UP, FWD, 'A'))),
  sign('cousin', 'COUSIN', rep(h([0.6, 1.25, 1.3], UP, IN, 'C'), h([0.7, 1.27, 1.3], UP, IN, 'C'))),
  sign(
    'team',
    'TEAM',
    path([h([0.2, 0.2, 1.7], UP, FWD, 'T'), h([0.75, 0.2, 1.55], UP, [0.5, 0, -0.5], 'T'), h([0.2, 0.2, 1.3], UP, BACK, 'T')], 'mirror', 0.45)
  ),

  // ---- Doing ----
  sign(
    'hug',
    'HUG',
    two(
      [h([0.6, 0.3, 1.5], UP, IN, 'OPEN'), h([-0.4, 0.3, 1.05], UP, BACK, 'S'), h([-0.4, 0.3, 1.05], UP, BACK, 'S')],
      [h([-0.6, 0.3, 1.5], UP, OUT, 'OPEN'), h([0.4, 0.25, 1.1], UP, BACK, 'S'), h([0.4, 0.25, 1.1], UP, BACK, 'S')],
      0.5
    )
  ),
  sign('kiss', 'KISS', mv(h(MOUTH, UP, BACK, 'FLAT_O'), h([0.45, 1.0, 1.4], UP, BACK, 'FLAT_O'))),
  sign('push', 'PUSH', mv(h([0.35, 0.2, 1.3], UP, FWD, 'FLAT'), h([0.35, 0.2, 1.95], UP, FWD, 'FLAT'), 'mirror')),
  sign('pull', 'PULL', mv(h([0.35, 0.1, 1.95], FWD, DOWN, 'S'), h([0.35, 0.1, 1.25], FWD, DOWN, 'S'), 'mirror')),
  sign('throw', 'THROW', mv(h([0.8, 0.9, 1.05], UP, FWD, 'S'), h([0.6, 0.55, 2.0], FWD, DOWN, 'OPEN'), undefined, 0.25, 0.4)),
  sign('catch', 'CATCH', mv(h([0.5, 0.5, 2.0], UP, FWD, 'OPEN'), h([0.4, 0.2, 1.4], UP, IN, 'S'), undefined, 0.25, 0.4)),
  sign(
    'carry',
    'CARRY',
    two(
      [h([0.55, 0.0, 1.6], FWD, UP, 'BENT'), h([0.55, 0.0, 1.6], FWD, UP, 'BENT'), h([0.95, 0.05, 1.55], FWD, UP, 'BENT')],
      [h([-0.15, 0.0, 1.6], FWD, UP, 'BENT'), h([-0.15, 0.0, 1.6], FWD, UP, 'BENT'), h([0.25, 0.05, 1.55], FWD, UP, 'BENT')],
      0.4
    )
  ),
  sign(
    'draw',
    'DRAW',
    path(
      [h([0.0, 0.3, 1.58], DOWN, IN, 'I'), h([0.06, 0.18, 1.58], DOWN, IN, 'I'), h([-0.02, 0.06, 1.58], DOWN, IN, 'I'), h([0.06, -0.06, 1.58], DOWN, IN, 'I')],
      h([-0.15, 0.1, 1.5], UP, OUT, 'FLAT'),
      0.25
    )
  ),
  sign(
    'build',
    'BUILD',
    two(
      [h([0.05, -0.1, 1.6], IN, DOWN, 'BENT'), h([0.05, 0.1, 1.6], IN, DOWN, 'BENT'), h([0.05, 0.3, 1.6], IN, DOWN, 'BENT'), h([0.05, 0.5, 1.6], IN, DOWN, 'BENT')],
      [h([-0.05, 0.0, 1.6], OUT, DOWN, 'BENT'), h([-0.05, 0.2, 1.6], OUT, DOWN, 'BENT'), h([-0.05, 0.4, 1.6], OUT, DOWN, 'BENT'), h([-0.05, 0.6, 1.6], OUT, DOWN, 'BENT')],
      0.3
    )
  ),
  sign(
    'fix',
    'FIX',
    two(
      [h([0.12, 0.15, 1.6], IN, DOWN, 'O'), h([0.12, 0.0, 1.6], IN, DOWN, 'O'), h([0.12, 0.15, 1.6], IN, DOWN, 'O'), h([0.12, 0.0, 1.6], IN, DOWN, 'O')],
      [h([-0.12, 0.0, 1.6], OUT, DOWN, 'O'), h([-0.12, 0.15, 1.6], OUT, DOWN, 'O'), h([-0.12, 0.0, 1.6], OUT, DOWN, 'O'), h([-0.12, 0.15, 1.6], OUT, DOWN, 'O')],
      0.25
    )
  ),
  sign(
    'break',
    'BREAK',
    two(
      [h([0.1, 0.1, 1.6], FWD, DOWN, 'S'), h([0.1, 0.1, 1.6], FWD, DOWN, 'S'), h([0.5, 0.0, 1.6], FWD, IN, 'S')],
      [h([-0.1, 0.1, 1.6], FWD, DOWN, 'S'), h([-0.1, 0.1, 1.6], FWD, DOWN, 'S'), h([-0.5, 0.0, 1.6], FWD, OUT, 'S')],
      0.3
    )
  ),
  sign('jump', 'JUMP', rep(h([-0.15, 0.02, 1.5], DOWN, BACK, 'V'), h([-0.15, 0.5, 1.5], DOWN, BACK, 'V'), BASE)),
  sign('fall', 'FALL', mv(h([-0.15, 0.02, 1.5], DOWN, BACK, 'V'), h([0.15, -0.25, 1.8], FWD, UP, 'V'), BASE)),
  sign(
    'fight',
    'FIGHT',
    two(
      [h([0.45, 0.2, 1.6], IN, BACK, 'S'), h([0.12, 0.05, 1.6], IN, BACK, 'S'), h([0.45, 0.2, 1.6], IN, BACK, 'S'), h([0.12, 0.05, 1.6], IN, BACK, 'S')],
      [h([-0.12, 0.05, 1.6], OUT, BACK, 'S'), h([-0.45, 0.2, 1.6], OUT, BACK, 'S'), h([-0.12, 0.05, 1.6], OUT, BACK, 'S'), h([-0.45, 0.2, 1.6], OUT, BACK, 'S')],
      0.25
    )
  ),
  sign('smile', 'SMILE', mv(h([0.22, 0.8, 1.45], [-0.3, 1, 0], BACK, 'FLAT'), h([0.45, 1.0, 1.4], [-0.3, 1, 0], BACK, 'FLAT'), 'mirror')),
  sign(
    'rest',
    'REST',
    two(
      [h([0.6, 0.3, 1.45], UP, IN, 'FLAT'), h([-0.4, 0.3, 1.05], [-0.3, 1, 0], BACK, 'FLAT'), h([-0.4, 0.3, 1.05], [-0.3, 1, 0], BACK, 'FLAT')],
      [h([-0.6, 0.3, 1.45], UP, OUT, 'FLAT'), h([0.4, 0.25, 1.1], [0.3, 1, 0], BACK, 'FLAT'), h([0.4, 0.25, 1.1], [0.3, 1, 0], BACK, 'FLAT')],
      0.5
    )
  ),
  sign(
    'travel',
    'TRAVEL',
    path([h([0.45, 0.15, 1.35], DOWN, DOWN, 'BENT_V'), h([0.6, 0.3, 1.6], DOWN, DOWN, 'BENT_V'), h([0.45, 0.15, 1.85], DOWN, DOWN, 'BENT_V'), h([0.6, 0.3, 2.05], DOWN, DOWN, 'BENT_V')])
  ),
  sign(
    'follow',
    'FOLLOW',
    two(
      [h([0.15, 0.1, 1.35], UP, IN, 'A'), h([0.15, 0.1, 1.35], UP, IN, 'A'), h([0.3, 0.1, 1.85], UP, IN, 'A')],
      [h([-0.05, 0.1, 1.65], UP, OUT, 'A'), h([-0.05, 0.1, 1.65], UP, OUT, 'A'), h([0.1, 0.1, 2.15], UP, OUT, 'A')],
      0.35
    )
  ),
  sign('choose', 'CHOOSE', mv(h([-0.2, 0.25, 1.78], FWD, IN, 'F'), h([0.3, 0.3, 1.4], FWD, IN, 'F'), h([-0.3, 0.2, 1.6], UP, BACK, 'OPEN'))),
  sign(
    'decide',
    'DECIDE',
    two(
      [h([0.45, 1.6, 1.42], UP, IN, 'POINT'), h([0.45, 1.6, 1.42], UP, IN, 'POINT'), h([0.4, 0.3, 1.6], FWD, DOWN, 'F'), h([0.4, -0.05, 1.6], FWD, DOWN, 'F')],
      [h([-0.4, 0.3, 1.6], FWD, DOWN, 'F'), h([-0.4, 0.3, 1.6], FWD, DOWN, 'F'), h([-0.4, 0.3, 1.6], FWD, DOWN, 'F'), h([-0.4, -0.05, 1.6], FWD, DOWN, 'F')],
      0.3
    )
  ),
  sign('agree', 'AGREE', mv(h([0.45, 1.6, 1.42], UP, IN, 'POINT'), h([0.1, 0.1, 1.6], FWD, IN, 'POINT'), h([-0.1, 0.1, 1.6], FWD, OUT, 'POINT'))),
  sign(
    'explain',
    'EXPLAIN',
    two(
      [h([0.12, 0.1, 1.45], FWD, IN, 'F'), h([0.12, 0.1, 1.8], FWD, IN, 'F'), h([0.12, 0.1, 1.45], FWD, IN, 'F'), h([0.12, 0.1, 1.8], FWD, IN, 'F')],
      [h([-0.12, 0.1, 1.8], FWD, OUT, 'F'), h([-0.12, 0.1, 1.45], FWD, OUT, 'F'), h([-0.12, 0.1, 1.8], FWD, OUT, 'F'), h([-0.12, 0.1, 1.45], FWD, OUT, 'F')],
      0.25
    )
  ),
  sign('use', 'USE', circ(h([-0.05, 0.18, 1.55], UP, FWD, 'U'), 0.1, FIST, 'xz')),
  sign('keep', 'KEEP', rep(h([-0.05, 0.2, 1.6], FWD, DOWN, 'K'), h([-0.05, 0.1, 1.6], FWD, DOWN, 'K'), h([-0.1, 0.0, 1.6], FWD, IN, 'K'))),
  sign(
    'move',
    'MOVE',
    two(
      [h([0.05, 0.1, 1.55], DOWN, DOWN, 'O'), h([0.05, 0.1, 1.55], DOWN, DOWN, 'O'), h([0.45, 0.3, 1.6], DOWN, DOWN, 'O'), h([0.85, 0.1, 1.6], DOWN, DOWN, 'O')],
      [h([-0.35, 0.1, 1.55], DOWN, DOWN, 'O'), h([-0.35, 0.1, 1.55], DOWN, DOWN, 'O'), h([0.05, 0.3, 1.6], DOWN, DOWN, 'O'), h([0.45, 0.1, 1.6], DOWN, DOWN, 'O')],
      0.3
    )
  ),
  sign('stay', 'STAY', mv(h([0.6, 0.4, 1.6], FWD, DOWN, 'Y'), h([0.6, 0.0, 1.6], FWD, DOWN, 'Y'), 'mirror')),
  sign(
    'leave',
    'LEAVE',
    two(
      [h([0.25, 0.2, 1.85], FWD, DOWN, 'OPEN'), h([0.25, 0.2, 1.85], FWD, DOWN, 'OPEN'), h([0.9, 0.35, 1.35], [0.3, 0.3, 1], DOWN, 'A')],
      [h([-0.15, 0.2, 1.85], FWD, DOWN, 'OPEN'), h([-0.15, 0.2, 1.85], FWD, DOWN, 'OPEN'), h([0.45, 0.35, 1.35], [0.3, 0.3, 1], DOWN, 'A')],
      0.35
    )
  ),
  sign('arrive', 'ARRIVE', mv(h([0.6, 0.4, 1.3], FWD, IN, 'BENT'), h([0.05, 0.0, 1.68], FWD, DOWN, 'BENT'), h([-0.1, -0.05, 1.6], FWD, UP, 'BENT'))),
  sign('enjoy', 'ENJOY', circ(h([0.1, 0.1, 1.05], [-0.6, 0.6, 0], BACK, 'FLAT'), 0.15, h([-0.05, -0.35, 1.05], [0.6, 0.6, 0], BACK, 'FLAT'))),
  sign('share', 'SHARE', rep(h([0.02, 0.1, 1.55], FWD, IN, 'FLAT'), h([0.02, 0.1, 1.85], FWD, IN, 'FLAT'), h([-0.12, 0.0, 1.55], FWD, IN, 'FLAT'))),
  sign('cut', 'CUT', rep(h([0.4, 0.2, 1.6], IN, DOWN, 'V'), h([0.38, 0.2, 1.6], IN, DOWN, 'U'), undefined, 3, 0.2)),

  // ---- Describing ----
  sign('full', 'FULL', mv(h([-0.35, 0.15, 1.55], IN, DOWN, 'FLAT'), h([0.25, 0.15, 1.55], IN, DOWN, 'FLAT'), FIST)),
  sign(
    'empty',
    'EMPTY',
    mv(h([0.1, 0.08, 1.6], IN, DOWN, 'MIDDLE'), h([-0.35, 0.08, 1.6], IN, DOWN, 'MIDDLE'), h([-0.1, 0.0, 1.55], [0.6, 0, 1], DOWN, 'FLAT'))
  ),
  sign('important', 'IMPORTANT', mv(h([0.4, -0.15, 1.6], UP, IN, 'F'), h([0.08, 0.5, 1.6], UP, IN, 'F'), 'mirror', 0.2, 0.7)),
  sign(
    'interesting',
    'INTERESTING',
    two(
      [h([0.1, 0.35, 1.02], BACK, BACK, 'MIDDLE'), h([0.1, 0.35, 1.02], BACK, BACK, 'MIDDLE'), h([0.15, 0.4, 1.6], BACK, BACK, 'MIDDLE_SHUT')],
      [h([0.0, -0.2, 1.02], BACK, BACK, 'MIDDLE'), h([0.0, -0.2, 1.02], BACK, BACK, 'MIDDLE'), h([0.05, -0.15, 1.6], BACK, BACK, 'MIDDLE_SHUT')],
      0.35
    )
  ),
  sign('favorite', 'FAVORITE', rep(h(CHIN, BACK, BACK, 'MIDDLE'), h([0.08, 0.82, 1.55], BACK, BACK, 'MIDDLE'))),
  sign('special', 'SPECIAL', mv(h([-0.1, 0.15, 1.62], UP, IN, 'F'), h([-0.1, 0.6, 1.62], UP, IN, 'F'), h([-0.15, 0.0, 1.55], UP, BACK, 'POINT'))),
  sign(
    'perfect',
    'PERFECT',
    path([h([0.35, 0.4, 1.6], DOWN, IN, 'F'), h([0.25, 0.25, 1.65], DOWN, IN, 'F'), h([0.35, 0.15, 1.6], DOWN, IN, 'F'), h([0.05, 0.25, 1.6], DOWN, IN, 'F')], h([-0.05, 0.2, 1.6], UP, OUT, 'F'))
  ),
  sign('soft', 'SOFT', rep(h([0.4, 0.2, 1.6], FWD, UP, 'OPEN'), h([0.4, 0.1, 1.6], FWD, UP, 'FLAT_O'), 'mirror')),
  sign(
    'safe',
    'SAFE',
    two(
      [h([-0.12, 0.1, 1.4], UP, BACK, 'S'), h([-0.12, 0.1, 1.4], UP, BACK, 'S'), h([0.55, 0.1, 1.55], UP, FWD, 'S')],
      [h([0.12, 0.1, 1.45], UP, BACK, 'S'), h([0.12, 0.1, 1.45], UP, BACK, 'S'), h([-0.55, 0.1, 1.55], UP, FWD, 'S')],
      0.35
    )
  ),
  sign('dangerous', 'DANGEROUS', rep(h([0.0, -0.05, 1.58], UP, IN, 'A'), h([0.0, 0.35, 1.62], UP, IN, 'A'), FIST)),
  sign('careful', 'CAREFUL', rep(h([0.0, 0.2, 1.6], FWD, IN, 'K'), h([0.0, 0.1, 1.6], FWD, IN, 'K'), h([-0.05, 0.0, 1.6], FWD, IN, 'K'))),
  sign('busy', 'BUSY', rep(h([0.05, 0.1, 1.55], FWD, IN, 'FLAT'), h([-0.25, 0.1, 1.55], FWD, IN, 'FLAT'), FIST)),
  sign(
    'free',
    'FREE',
    two(
      [h([-0.12, 0.1, 1.4], UP, BACK, 'F'), h([-0.12, 0.1, 1.4], UP, BACK, 'F'), h([0.55, 0.1, 1.55], UP, FWD, 'F')],
      [h([0.12, 0.1, 1.45], UP, BACK, 'F'), h([0.12, 0.1, 1.45], UP, BACK, 'F'), h([-0.55, 0.1, 1.55], UP, FWD, 'F')],
      0.35
    )
  ),
  sign('alone', 'ALONE', circ(h([0.5, 0.3, 1.6], UP, BACK, 'POINT'), 0.1)),
  sign('many', 'MANY', rep(h([0.4, 0.1, 1.6], FWD, UP, 'S'), h([0.42, 0.15, 1.62], FWD, UP, 'OPEN'), 'mirror')),
  sign('some', 'SOME', mv(h([-0.05, -0.05, 1.85], FWD, IN, 'BENT'), h([-0.05, -0.1, 1.5], FWD, IN, 'BENT'), BASE)),
  // ---- Batch 11: everyday words, built from their ASL-LEX 2.0 descriptions ----
  sign('this', 'THIS', mv(h([0.5, 0.25, 1.6], FWD, DOWN, 'POINT'), h([0.5, -0.05, 1.75], [0, -0.5, 1], DOWN, 'POINT'))),
  sign('he', 'HE / SHE', mv(h([0.7, 0.2, 1.4], FWD, IN, 'POINT'), h([1.1, 0.25, 1.75], [0.6, 0, 1], IN, 'POINT'))),
  sign('there', 'THERE', mv(h([0.5, 0.3, 1.3], FWD, DOWN, 'POINT'), h([0.65, 0.35, 2.05], FWD, DOWN, 'POINT'))),
  sign('here', 'HERE', circ(h([0.45, 0.0, 1.6], FWD, UP, 'FLAT'), 0.12, 'mirror', 'xz', 2, 0.18)),
  sign('we', 'WE', path([h([0.35, 0.3, 1.12], BACK, IN, 'POINT'), h([0.0, 0.3, 1.4], BACK, IN, 'POINT'), h([-0.3, 0.3, 1.12], BACK, OUT, 'POINT')])),
  sign('our', 'OUR', path([h([0.35, 0.3, 1.12], UP, IN, 'BENT'), h([0.0, 0.3, 1.4], UP, BACK, 'BENT'), h([-0.3, 0.3, 1.12], UP, OUT, 'BENT')])),
  sign('can', 'CAN', mv(h([0.4, 0.35, 1.55], FWD, DOWN, 'S'), h([0.4, 0.0, 1.6], FWD, DOWN, 'S'), 'mirror', 0.2, 0.4)),
  sign('cannot', "CAN'T", mv(h([0.0, 0.5, 1.65], [-0.3, 0.2, 1], DOWN, 'POINT'), h([0.05, -0.2, 1.7], [-0.3, -0.2, 1], DOWN, 'POINT'), h([-0.1, 0.1, 1.6], [0.4, 0, 1], DOWN, 'POINT'), 0.2, 0.4)),
  sign('will', 'WILL', mv(h([0.6, 1.05, 1.25], UP, IN, 'FLAT'), h([0.65, 1.1, 1.85], [0, 0.5, 1], IN, 'FLAT'))),
  sign('must', 'MUST', mv(h([0.5, 0.4, 1.6], UP, FWD, 'X'), h([0.5, 0.05, 1.68], FWD, DOWN, 'X'), undefined, 0.2, 0.35)),
  sign('should', 'SHOULD', rep(h([0.5, 0.35, 1.6], [0, 0.5, 1], DOWN, 'X'), h([0.5, 0.1, 1.68], FWD, DOWN, 'X'))),
  sign('not', 'NOT', mv(h([0.08, 0.64, 1.35], UP, IN, 'A'), h([0.1, 0.62, 1.85], UP, IN, 'A'), undefined, 0.2, 0.4)),
  sign('notyet', 'NOT YET', rep(h([0.9, -0.3, 1.25], DOWN, BACK, 'FLAT'), h([0.9, -0.3, 1.25], DOWN, BACK, 'BENT'))),
  sign('but', 'BUT', two([h([-0.05, 0.25, 1.62], UP, FWD, 'POINT'), h([-0.05, 0.25, 1.62], UP, FWD, 'POINT'), h([0.55, 0.3, 1.6], UP, FWD, 'POINT')], [h([0.05, 0.25, 1.58], UP, FWD, 'POINT'), h([0.05, 0.25, 1.58], UP, FWD, 'POINT'), h([-0.55, 0.3, 1.6], UP, FWD, 'POINT')], 0.3)),
  sign('and', 'AND', mv(h([-0.1, 0.2, 1.6], IN, BACK, 'OPEN'), h([0.6, 0.2, 1.6], IN, BACK, 'FLAT_O'))),
  sign('if', 'IF', rep(h([0.4, 1.12, 1.38], UP, BACK, 'I'), h([0.4, 1.12, 1.52], UP, BACK, 'I'))),
  sign('which', 'WHICH', two([h([0.3, 0.3, 1.6], UP, IN, 'A'), h([0.3, 0.05, 1.6], UP, IN, 'A'), h([0.3, 0.3, 1.6], UP, IN, 'A'), h([0.3, 0.05, 1.6], UP, IN, 'A')], [h([-0.3, 0.05, 1.6], UP, OUT, 'A'), h([-0.3, 0.3, 1.6], UP, OUT, 'A'), h([-0.3, 0.05, 1.6], UP, OUT, 'A'), h([-0.3, 0.3, 1.6], UP, OUT, 'A')])),
  sign('something', 'SOMETHING', circ(h([0.5, 0.35, 1.6], UP, BACK, 'POINT'), 0.09, undefined, 'xy', 2, 0.16)),
  sign('all', 'ALL', path([h([0.1, 0.25, 1.3], IN, BACK, 'FLAT'), h([0.45, 0.2, 1.75], IN, FWD, 'FLAT'), h([0.0, 0.2, 2.0], IN, FWD, 'FLAT'), h([-0.12, -0.12, 1.5], [-0.6, 0, 1], UP, 'FLAT')], BASE)),
  sign('both', 'BOTH', mv(h([-0.05, 0.3, 1.55], UP, BACK, 'V'), h([-0.05, -0.35, 1.55], UP, BACK, 'U'), h([-0.12, 0.0, 1.58], OUT, BACK, 'C'))),
  sign('each', 'EACH', mv(h([0.02, 0.35, 1.55], UP, IN, 'A'), h([0.02, -0.05, 1.58], UP, IN, 'A'), h([-0.15, 0.05, 1.55], UP, OUT, 'A'))),
  sign('most', 'MOST', mv(h([0.02, -0.15, 1.55], UP, IN, 'A'), h([0.15, 0.55, 1.55], UP, IN, 'A'), h([-0.15, 0.0, 1.55], UP, OUT, 'A'))),
  sign('much', 'MUCH', mv(h([0.15, 0.1, 1.6], [-0.2, 0.6, 0.6], IN, 'CLAW'), h([0.65, 0.15, 1.55], [-0.2, 0.6, 0.6], IN, 'CLAW'), 'mirror')),
  sign('other', 'OTHER', mv(h([0.35, 0.2, 1.6], IN, DOWN, 'A'), h([0.75, 0.25, 1.6], UP, IN, 'A'))),
  sign('first', 'FIRST', mv(h([0.5, 0.35, 1.6], UP, FWD, 'POINT'), h([0.5, 0.35, 1.6], UP, BACK, 'POINT'), undefined, 0.25, 0.4)),
  sign('better', 'BETTER', mv(h([0.05, 0.75, 1.45], IN, BACK, 'FLAT'), h([0.65, 1.1, 1.4], UP, IN, 'A'))),
  sign('best', 'BEST', mv(h([0.05, 0.75, 1.45], IN, BACK, 'FLAT'), h([0.75, 1.7, 1.35], UP, IN, 'A'))),

  // How often and when
  sign('everyday', 'EVERY DAY', rep(h([0.42, 0.98, 1.38], UP, IN, 'A'), h([0.45, 0.98, 1.65], UP, IN, 'A'))),
  sign('sometimes', 'SOMETIMES', rep(h([-0.12, -0.1, 1.6], [-0.5, -0.3, 0.8], IN, 'POINT'), h([0.05, 0.2, 1.5], [-0.3, 0.9, 0.3], IN, 'POINT'), BASE, 2, 0.35)),
  sign('often', 'OFTEN', path([h([0.0, 0.2, 1.4], DOWN, BACK, 'BENT'), h([-0.12, -0.08, 1.45], DOWN, BACK, 'BENT'), h([-0.1, 0.12, 1.55], DOWN, BACK, 'BENT'), h([-0.1, -0.08, 1.7], DOWN, BACK, 'BENT')], BASE, 0.25)),
  sign('still', 'STILL', mv(h([0.35, 0.3, 1.4], FWD, DOWN, 'Y'), h([0.35, 0.1, 1.95], FWD, DOWN, 'Y'), 'mirror')),
  sign('since', 'SINCE', two([h([0.55, 0.5, 1.12], [-0.2, 0.5, -0.7], BACK, 'POINT'), h([0.55, 0.5, 1.12], [-0.2, 0.5, -0.7], BACK, 'POINT'), h([0.5, 0.3, 1.85], FWD, UP, 'POINT')], [h([0.3, 0.42, 1.15], [0.2, 0.5, -0.7], BACK, 'POINT'), h([0.3, 0.42, 1.15], [0.2, 0.5, -0.7], BACK, 'POINT'), h([0.2, 0.25, 1.85], FWD, UP, 'POINT')], 0.35)),
  sign('finally', 'FINALLY', mv(h([0.6, 0.95, 1.5], UP, BACK, 'POINT'), h([0.65, 1.05, 1.5], UP, FWD, 'POINT'), 'mirror', 0.25, 0.4)),
  sign('end', 'END', path([h([-0.1, 0.25, 1.5], IN, DOWN, 'FLAT'), h([-0.1, 0.25, 1.92], IN, DOWN, 'FLAT'), h([-0.1, -0.15, 1.95], IN, BACK, 'FLAT')], h([-0.15, 0.05, 1.55], FWD, OUT, 'FLAT'))),
  sign('winter', 'WINTER', rep(h([0.35, 0.25, 1.5], UP, IN, 'S'), h([0.25, 0.25, 1.5], UP, IN, 'S'), 'mirror', 3, 0.14)),
  sign('schedule', 'SCHEDULE', path([h([0.18, 0.35, 1.6], IN, BACK, 'FOUR'), h([0.18, -0.1, 1.6], IN, BACK, 'FOUR'), h([0.18, 0.12, 1.4], IN, DOWN, 'FOUR'), h([0.18, 0.12, 1.8], IN, DOWN, 'FOUR')], h([-0.15, 0.1, 1.6], UP, OUT, 'OPEN'))),

  // Talking and thinking
  sign('discuss', 'DISCUSS', rep(h([-0.05, 0.05, 1.5], [-0.6, 0, 0.8], BACK, 'POINT'), h([-0.05, -0.12, 1.5], [-0.6, 0, 0.8], BACK, 'POINT'), BASE)),
  sign('communicate', 'COMMUNICATE', two([h([0.2, 0.8, 1.5], UP, IN, 'C'), h([0.2, 0.8, 1.8], UP, IN, 'C'), h([0.2, 0.8, 1.5], UP, IN, 'C'), h([0.2, 0.8, 1.8], UP, IN, 'C')], [h([-0.2, 0.8, 1.8], UP, OUT, 'C'), h([-0.2, 0.8, 1.5], UP, OUT, 'C'), h([-0.2, 0.8, 1.8], UP, OUT, 'C'), h([-0.2, 0.8, 1.5], UP, OUT, 'C')])),
  sign('language', 'LANGUAGE', rep(h([0.14, 0.2, 1.6], UP, FWD, 'L'), h([0.5, 0.18, 1.6], [0.2, 1, 0], FWD, 'L'), 'mirror')),
  sign('word', 'WORD', rep(h([0.12, 0.15, 1.62], IN, BACK, 'G'), h([0.0, 0.15, 1.62], IN, BACK, 'G'), h([-0.18, 0.05, 1.58], UP, OUT, 'POINT'))),
  sign('interpreter', 'INTERPRETER', two([h([0.1, 0.15, 1.6], FWD, DOWN, 'F'), h([0.1, 0.15, 1.6], FWD, BACK, 'F'), h([0.1, 0.15, 1.6], FWD, DOWN, 'F'), h([0.35, 0.3, 1.6], FWD, IN, 'FLAT'), h([0.35, -0.2, 1.6], FWD, IN, 'FLAT')], [h([-0.1, 0.15, 1.6], FWD, BACK, 'F'), h([-0.1, 0.15, 1.6], FWD, DOWN, 'F'), h([-0.1, 0.15, 1.6], FWD, BACK, 'F'), h([-0.35, 0.3, 1.6], FWD, OUT, 'FLAT'), h([-0.35, -0.2, 1.6], FWD, OUT, 'FLAT')], 0.32)),
  sign('about', 'ABOUT', circ(h([0.2, 0.0, 1.55], IN, BACK, 'POINT'), 0.13, h([-0.12, 0.0, 1.55], OUT, BACK, 'POINT'), 'yz', 1, 0.2)),
  sign('argue', 'ARGUE', rep(h([0.25, 0.25, 1.6], IN, BACK, 'POINT'), h([0.25, 0.0, 1.6], IN, BACK, 'POINT'), 'mirror')),
  sign('complain', 'COMPLAIN', rep(h([0.05, 0.0, 1.2], BACK, BACK, 'CLAW'), h([0.05, 0.0, 1.05], BACK, BACK, 'CLAW'))),
  sign('secret', 'SECRET', rep(h([0.1, 0.82, 1.55], UP, IN, 'A'), h([0.1, 0.82, 1.42], UP, IN, 'A'))),
  sign('attention', 'PAY ATTENTION', rep(h([0.5, 1.2, 1.3], UP, IN, 'FLAT'), h([0.5, 1.1, 1.7], [0, 0.7, 0.6], IN, 'FLAT'), 'mirror')),
  sign('doubt', 'DOUBT', rep(h([0.25, 1.2, 1.7], UP, BACK, 'V'), h([0.25, 1.2, 1.7], UP, BACK, 'BENT_V'))),
  sign('reason', 'REASON', circ(h([0.55, 1.6, 1.42], [-0.4, 0.9, 0], BACK, 'R'), 0.09, undefined, 'yz', 2, 0.16)),
  sign('wonder', 'WONDER', circ(h([0.5, 1.6, 1.42], [-0.6, 0.6, -0.3], BACK, 'POINT'), 0.09, undefined, 'yz', 2, 0.16)),
  sign('smart', 'SMART', mv(h([0.4, 1.6, 1.38], [-0.3, 0.8, -0.3], BACK, 'MIDDLE'), h([0.7, 1.8, 1.6], UP, FWD, 'MIDDLE'))),
  sign('curious', 'CURIOUS', circ(h([0.1, 0.5, 1.22], UP, BACK, 'F'), 0.05, undefined, 'xy', 2, 0.16)),
  sign('plan', 'PLAN', two([h([0.3, 0.1, 1.6], FWD, IN, 'FLAT'), h([0.3, 0.1, 1.6], FWD, IN, 'FLAT'), h([0.95, 0.1, 1.55], FWD, IN, 'FLAT')], [h([-0.15, 0.1, 1.6], FWD, OUT, 'FLAT'), h([-0.15, 0.1, 1.6], FWD, OUT, 'FLAT'), h([0.5, 0.1, 1.55], FWD, OUT, 'FLAT')], 0.35)),
  sign('example', 'EXAMPLE', two([h([0.05, 0.15, 1.45], IN, BACK, 'POINT'), h([0.05, 0.15, 1.75], IN, BACK, 'POINT'), h([0.05, 0.15, 1.45], IN, BACK, 'POINT'), h([0.05, 0.15, 1.75], IN, BACK, 'POINT')], [h([-0.18, 0.15, 1.5], UP, OUT, 'FLAT'), h([-0.18, 0.15, 1.8], UP, OUT, 'FLAT'), h([-0.18, 0.15, 1.5], UP, OUT, 'FLAT'), h([-0.18, 0.15, 1.8], UP, OUT, 'FLAT')])),
  sign('math', 'MATH', rep(h([0.25, 0.1, 1.6], [-0.3, 1, 0], BACK, 'M'), h([0.08, 0.1, 1.6], [-0.3, 1, 0], BACK, 'M'), 'mirror')),
  sign('numbers', 'NUMBERS', two([h([0.12, 0.15, 1.6], IN, DOWN, 'FLAT_O'), h([0.12, 0.15, 1.6], IN, BACK, 'FLAT_O'), h([0.12, 0.15, 1.6], IN, DOWN, 'FLAT_O'), h([0.12, 0.15, 1.6], IN, BACK, 'FLAT_O')], [h([-0.12, 0.15, 1.6], OUT, BACK, 'FLAT_O'), h([-0.12, 0.15, 1.6], OUT, DOWN, 'FLAT_O'), h([-0.12, 0.15, 1.6], OUT, BACK, 'FLAT_O'), h([-0.12, 0.15, 1.6], OUT, DOWN, 'FLAT_O')])),
  sign('skill', 'SKILL', mv(h([0.0, -0.05, 1.6], IN, UP, 'BENT'), h([0.45, -0.15, 1.75], [0.2, 0.6, 0.6], IN, 'A'), h([-0.12, 0.05, 1.55], FWD, OUT, 'FLAT'))),

  // Feelings and what you think of things
  sign('fun', 'FUN', mv(h(NOSE, UP, BACK, 'U'), h([-0.02, 0.1, 1.55], [-0.6, 0, 1], DOWN, 'U'), h([-0.1, 0.0, 1.5], [0.6, 0, 1], DOWN, 'U'))),
  sign('dontlike', "DON'T LIKE", path([h([0.05, 0.05, 1.08], [-0.6, 0.6, 0], BACK, 'MIDDLE'), h([0.15, 0.05, 1.5], [-0.4, 0.6, 0.4], BACK, 'MIDDLE_SHUT'), h([0.45, -0.1, 1.8], [0.2, -0.3, 1], DOWN, 'OPEN')], undefined, 0.35)),
  sign('dontwant', "DON'T WANT", mv(h([0.5, 0.05, 1.55], FWD, UP, 'CLAW'), h([0.65, -0.15, 1.75], FWD, DOWN, 'OPEN'), 'mirror', 0.35, 0.45)),
  sign('dontcare', "DON'T CARE", mv(h(NOSE, UP, BACK, 'FLAT_O'), h([0.5, 0.6, 1.95], FWD, DOWN, 'OPEN'))),
  sign('doesntmatter', "DOESN'T MATTER", two([h([0.2, 0.1, 1.75], IN, BACK, 'FLAT'), h([0.1, 0.1, 1.45], IN, BACK, 'FLAT'), h([0.2, 0.1, 1.75], IN, BACK, 'FLAT'), h([0.1, 0.1, 1.45], IN, BACK, 'FLAT')], [h([-0.1, 0.1, 1.45], OUT, BACK, 'FLAT'), h([-0.2, 0.1, 1.75], OUT, BACK, 'FLAT'), h([-0.1, 0.1, 1.45], OUT, BACK, 'FLAT'), h([-0.2, 0.1, 1.75], OUT, BACK, 'FLAT')])),
  sign('miss', 'MISS', mv(h([0.08, 0.76, 1.68], UP, BACK, 'POINT'), h([0.08, 0.76, 1.42], UP, BACK, 'POINT'))),
  sign('serious', 'SERIOUS', mv(h([0.08, 0.74, 1.44], UP, IN, 'POINT'), h([0.08, 0.74, 1.44], UP, BACK, 'POINT'), undefined, 0.25, 0.5)),
  sign('patient', 'PATIENT', mv(h([0.1, 0.85, 1.42], UP, IN, 'A'), h([0.1, 0.66, 1.42], UP, IN, 'A'))),
  sign('calm', 'CALM', two([h([-0.08, 0.5, 1.55], UP, BACK, 'FLAT'), h([-0.08, 0.5, 1.55], UP, BACK, 'FLAT'), h([0.6, -0.1, 1.55], FWD, DOWN, 'FLAT')], [h([0.08, 0.5, 1.6], UP, BACK, 'FLAT'), h([0.08, 0.5, 1.6], UP, BACK, 'FLAT'), h([-0.6, -0.1, 1.55], FWD, DOWN, 'FLAT')], 0.4)),
  sign('stress', 'STRESS', rep(h([-0.1, 0.25, 1.5], [-0.5, 0, 1], DOWN, 'OPEN'), h([-0.1, 0.1, 1.5], [-0.5, 0, 1], DOWN, 'OPEN'), FIST)),
  sign('lazy', 'LAZY', rep(h([-0.35, 0.35, 1.25], [-0.3, 1, 0], BACK, 'L'), h([-0.35, 0.35, 1.08], [-0.3, 1, 0], BACK, 'L'))),
  sign('silly', 'SILLY', rep(h([0.3, 1.02, 1.55], UP, IN, 'Y'), h([0.0, 1.02, 1.55], UP, IN, 'Y'))),
  sign('respect', 'RESPECT', mv(h([0.35, 1.6, 1.42], UP, IN, 'R'), h([0.35, 1.2, 1.85], UP, IN, 'R'), 'mirror')),
  sign('accept', 'ACCEPT', mv(h([0.4, 0.1, 1.6], IN, DOWN, 'OPEN'), h([0.2, 0.1, 1.08], IN, BACK, 'FLAT_O'), 'mirror')),
  sign('refuse', 'REFUSE', mv(h([0.6, 0.45, 1.45], UP, IN, 'A'), h([0.75, 0.65, 1.05], [0, 0.8, -0.5], IN, 'A'), undefined, 0.2, 0.35)),
  sign('fair', 'FAIR', rep(h([0.3, 0.3, 1.6], IN, BACK, 'BENT'), h([0.12, 0.3, 1.6], IN, BACK, 'BENT'), 'mirror')),
  sign('normal', 'NORMAL', path([h([0.05, 0.25, 1.4], [-0.6, 0, 1], DOWN, 'U'), h([0.15, 0.3, 1.6], [-0.6, 0, 1], DOWN, 'U'), h([-0.1, 0.3, 1.7], [-0.6, 0, 1], DOWN, 'U'), h([-0.08, 0.06, 1.5], [-0.6, 0, 1], DOWN, 'U')], h([-0.1, -0.05, 1.5], [0.6, 0, 1], DOWN, 'FLAT'), 0.22)),
  sign('popular', 'POPULAR', rep(h([0.12, 0.2, 1.65], UP, IN, 'OPEN'), h([0.0, 0.2, 1.65], UP, IN, 'OPEN'), h([-0.12, 0.12, 1.6], UP, BACK, 'POINT'))),

  // Senses and food
  sign('taste', 'TASTE', rep(h([0.08, 0.76, 1.58], [-0.3, 0.8, -0.4], BACK, 'MIDDLE'), h([0.08, 0.76, 1.44], [-0.3, 0.8, -0.4], BACK, 'MIDDLE'))),
  sign('delicious', 'DELICIOUS', mv(h([0.1, 0.8, 1.48], [-0.3, 0.8, -0.4], BACK, 'MIDDLE'), h([0.25, 0.78, 1.8], UP, BACK, 'MIDDLE_SHUT'))),
  sign('smell', 'SMELL', rep(h([0.1, 0.8, 1.55], IN, BACK, 'FLAT'), h([0.1, 1.05, 1.5], IN, BACK, 'FLAT'))),
  sign('strawberry', 'STRAWBERRY', rep(h([0.12, 0.8, 1.45], UP, BACK, 'F'), h([0.2, 0.78, 1.65], UP, IN, 'F'))),
  sign('cup', 'CUP', rep(h([-0.15, 0.05, 1.5], FWD, IN, 'C'), h([-0.15, -0.1, 1.5], FWD, IN, 'C'), BASE)),
  sign('color', 'COLOR', rep(h([0.08, 0.72, 1.46], UP, BACK, 'OPEN'), h([0.08, 0.72, 1.46], UP, BACK, 'CLAW'), undefined, 3, 0.18)),
  sign('bright', 'BRIGHT', mv(h([0.12, 0.1, 1.6], UP, FWD, 'FLAT_O'), h([0.55, 0.65, 1.6], UP, FWD, 'OPEN'), 'mirror')),
  sign('dark', 'DARK', two([h([0.6, 1.0, 1.75], UP, BACK, 'OPEN'), h([0.6, 1.0, 1.75], UP, BACK, 'OPEN'), h([-0.1, 0.4, 1.75], [-0.5, 0.5, 0], BACK, 'OPEN')], [h([-0.6, 1.0, 1.7], UP, BACK, 'OPEN'), h([-0.6, 1.0, 1.7], UP, BACK, 'OPEN'), h([0.1, 0.35, 1.68], [0.5, 0.5, 0], BACK, 'OPEN')], 0.35)),
  sign('dry', 'DRY', mv(h([-0.1, 0.74, 1.46], IN, DOWN, 'POINT'), h([0.45, 0.74, 1.46], IN, DOWN, 'X'))),

  // People and body
  sign('hearing', 'HEARING PERSON', circ(h([0.12, 0.82, 1.62], IN, BACK, 'POINT'), 0.09, undefined, 'yz', 2, 0.16)),
  sign('face', 'FACE', circ(h([0.1, 1.2, 1.65], [-0.3, 0.8, -0.5], BACK, 'POINT'), 0.35, undefined, 'xy', 1, 0.24)),
  sign('hair', 'HAIR', rep(h([0.55, 1.95, 1.15], IN, BACK, 'F'), h([0.65, 1.95, 1.15], IN, BACK, 'F'))),
  sign('boss', 'BOSS', rep(h([0.6, 0.62, 1.2], [-0.1, 0.8, -0.6], BACK, 'CLAW'), h([0.6, 0.52, 1.1], [-0.1, 0.8, -0.6], BACK, 'CLAW'))),
  sign('myself', 'MYSELF', rep(h([0.05, 0.05, 1.22], UP, IN, 'A'), h([0.05, 0.05, 1.08], UP, IN, 'A'))),
  sign('responsibility', 'RESPONSIBLE', two([h([0.7, 0.5, 1.25], [-0.1, 0.8, -0.6], BACK, 'BENT'), h([0.7, 0.48, 1.12], [-0.1, 0.8, -0.6], BACK, 'BENT'), h([0.7, 0.5, 1.25], [-0.1, 0.8, -0.6], BACK, 'BENT'), h([0.7, 0.48, 1.12], [-0.1, 0.8, -0.6], BACK, 'BENT')], [h([0.4, 0.45, 1.28], [0.8, 0.4, -0.4], BACK, 'BENT'), h([0.4, 0.43, 1.15], [0.8, 0.4, -0.4], BACK, 'BENT'), h([0.4, 0.45, 1.28], [0.8, 0.4, -0.4], BACK, 'BENT'), h([0.4, 0.43, 1.15], [0.8, 0.4, -0.4], BACK, 'BENT')], 0.25)),
  sign('growup', 'GROW UP', mv(h([0.7, -0.4, 1.5], FWD, DOWN, 'FLAT'), h([0.7, 0.55, 1.5], FWD, DOWN, 'FLAT'), undefined, 0.2, 0.8)),
  sign('culture', 'CULTURE', path([h([0.08, 0.15, 1.55], UP, IN, 'C'), h([0.02, 0.15, 1.75], UP, [-0.6, 0, -0.8], 'C'), h([-0.18, 0.15, 1.85], UP, BACK, 'C')], h([-0.15, 0.05, 1.55], UP, FWD, 'POINT'))),

  // Doing
  sign('bring', 'BRING', two([h([1.0, 0.05, 1.75], FWD, UP, 'FLAT'), h([1.0, 0.05, 1.75], FWD, UP, 'FLAT'), h([0.45, 0.05, 1.5], FWD, UP, 'FLAT')], [h([0.4, 0.05, 1.75], FWD, UP, 'FLAT'), h([0.4, 0.05, 1.75], FWD, UP, 'FLAT'), h([-0.2, 0.05, 1.5], FWD, UP, 'FLAT')], 0.35)),
  sign('get', 'GET', two([h([0.05, 0.3, 1.95], [-0.4, 0.3, 1], IN, 'OPEN'), h([0.05, 0.3, 1.95], [-0.4, 0.3, 1], IN, 'OPEN'), h([0.02, 0.18, 1.35], IN, BACK, 'S')], [h([-0.05, 0.08, 1.95], [0.4, 0.3, 1], OUT, 'OPEN'), h([-0.05, 0.08, 1.95], [0.4, 0.3, 1], OUT, 'OPEN'), h([-0.02, -0.05, 1.35], OUT, BACK, 'S')], 0.3)),
  sign('support', 'SUPPORT', rep(h([-0.08, -0.4, 1.52], UP, BACK, 'S'), h([-0.08, -0.26, 1.52], UP, BACK, 'S'), h([-0.1, 0.0, 1.5], UP, BACK, 'S'))),
  sign('save', 'SAVE', mv(h([0.05, 0.1, 1.75], UP, BACK, 'V'), h([-0.05, 0.05, 1.6], UP, BACK, 'V'), h([-0.12, 0.0, 1.45], UP, BACK, 'S'))),
  sign('warn', 'WARN', rep(h([-0.05, 0.2, 1.5], [-0.6, 0, 1], DOWN, 'FLAT'), h([-0.05, 0.05, 1.5], [-0.6, 0, 1], DOWN, 'FLAT'), h([-0.1, -0.05, 1.5], [0.6, 0, 1], DOWN, 'FLAT'))),
  sign('hurry', 'HURRY', rep(h([0.35, 0.25, 1.6], FWD, IN, 'U'), h([0.35, 0.08, 1.65], FWD, IN, 'U'), 'mirror', 3, 0.16)),
  sign('happen', 'HAPPEN', mv(h([0.35, 0.15, 1.6], FWD, UP, 'POINT'), h([0.35, 0.1, 1.65], FWD, DOWN, 'POINT'), 'mirror')),
  sign('meeting', 'MEETING', rep(h([0.3, 0.2, 1.6], [-0.3, 1, 0], IN, 'OPEN'), h([0.14, 0.2, 1.6], [-0.3, 1, 0], IN, 'FLAT_O'), 'mirror')),
  sign('football', 'FOOTBALL', rep(h([0.4, 0.15, 1.6], IN, BACK, 'OPEN'), h([0.18, 0.15, 1.6], IN, BACK, 'OPEN'), 'mirror')),
  sign('technology', 'TECHNOLOGY', rep(h([-0.05, -0.4, 1.55], [-0.5, 0.8, 0], BACK, 'MIDDLE'), h([-0.05, -0.27, 1.55], [-0.5, 0.8, 0], BACK, 'MIDDLE'), FIST)),
  sign('internet', 'INTERNET', rep(h([0.16, 0.15, 1.6], [-0.2, 1, 0.1], IN, 'MIDDLE'), h([0.16, 0.15, 1.6], [-0.2, 0.3, 1], IN, 'MIDDLE'), 'mirror')),

  // Places and where things are
  sign('place', 'PLACE', path([h([0.1, 0.2, 1.85], FWD, DOWN, 'P'), h([0.4, 0.2, 1.6], FWD, DOWN, 'P'), h([0.1, 0.2, 1.38], FWD, DOWN, 'P')], 'mirror')),
  sign('street', 'STREET', mv(h([0.25, 0.1, 1.4], FWD, IN, 'FLAT'), h([0.25, 0.1, 2.0], FWD, IN, 'FLAT'), 'mirror')),
  sign('near', 'NEAR', rep(h([0.0, 0.15, 1.85], IN, BACK, 'FLAT'), h([-0.02, 0.12, 1.68], IN, BACK, 'FLAT'), h([-0.05, 0.08, 1.58], OUT, BACK, 'FLAT'))),
  sign('on', 'ON', mv(h([0.0, 0.35, 1.5], [-0.6, 0, 1], DOWN, 'FLAT'), h([-0.05, 0.05, 1.5], [-0.6, 0, 1], DOWN, 'FLAT'), h([-0.1, -0.05, 1.5], [0.6, 0, 1], DOWN, 'FLAT'), 0.2, 0.4)),
  sign('inside', 'INSIDE', rep(h([0.0, 0.3, 1.55], DOWN, BACK, 'FLAT_O'), h([-0.08, 0.12, 1.55], DOWN, BACK, 'FLAT_O'), h([-0.12, -0.1, 1.55], [0.5, 0.6, 0.4], OUT, 'O'))),
  sign('outside', 'OUTSIDE', rep(h([0.4, 0.15, 1.5], DOWN, BACK, 'OPEN'), h([0.65, 0.45, 1.6], DOWN, BACK, 'FLAT_O'), undefined, 2, 0.35)),
  sign('long', 'LONG', mv(h([-0.3, -0.12, 1.65], IN, DOWN, 'POINT'), h([-0.55, 0.15, 1.1], IN, DOWN, 'POINT'), h([-0.35, -0.3, 1.75], FWD, DOWN, 'FLAT'), 0.2, 0.8)),
  sign('cheap', 'CHEAP', mv(h([0.05, 0.35, 1.58], FWD, IN, 'FLAT'), h([0.1, -0.12, 1.62], FWD, DOWN, 'FLAT'), h([-0.15, 0.1, 1.55], FWD, OUT, 'FLAT'), 0.2, 0.4)),
]);

export const EXTRA_FACES: Record<string, FaceExpression> = {
  sunday: 'calm',
  hamburger: 'smile',
  cake: 'smile',
  chocolate: 'smile',
  sweet: 'smile',
  rabbit: 'happy',
  lion: 'aha',
  monkey: 'smile',
  elephant: 'aha',
  snake: 'concern',
  star: 'smile',
  fire: 'concern',
  headache: 'sad',
  husband: 'smile',
  wife: 'smile',
  team: 'happy',
  hug: 'smile',
  kiss: 'smile',
  fall: 'concern',
  break: 'concern',
  fight: 'no',
  smile: 'smile',
  rest: 'calm',
  decide: 'aha',
  agree: 'yes',
  enjoy: 'happy',
  empty: 'concern',
  important: 'yes',
  interesting: 'aha',
  favorite: 'smile',
  perfect: 'happy',
  safe: 'calm',
  dangerous: 'concern',
  careful: 'concern',
  busy: 'concern',
  alone: 'sad',
  can: 'yes', cannot: 'no', will: 'yes', must: 'yes', not: 'no', notyet: 'no', which: 'wh', better: 'happy', best: 'smile',
  finally: 'aha', argue: 'concern', complain: 'concern', doubt: 'concern', wonder: 'wh', smart: 'smile', curious: 'yn',
  fun: 'smile', dontlike: 'no', dontwant: 'no', dontcare: 'no', miss: 'sad', serious: 'concern', calm: 'calm', stress: 'concern',
  lazy: 'calm', silly: 'smile', refuse: 'no', delicious: 'smile', hurry: 'concern', warn: 'concern', meeting: 'calm', football: 'happy',
};

export const EXTRA_DICTIONARY: Record<string, string[]> = {
  // Days
  monday: ['monday'],
  tuesday: ['tuesday'],
  wednesday: ['wednesday'],
  thursday: ['thursday'],
  friday: ['friday'],
  saturday: ['saturday'],
  sunday: ['sunday'],
  'see you monday': ['see', 'you', 'monday'],
  'see you on monday': ['see', 'you', 'monday'],
  'see you friday': ['see', 'you', 'friday'],
  'happy friday': ['happy', 'friday'],
  'what day is it': ['day', 'what'],

  // Food
  hamburger: ['hamburger'],
  burger: ['hamburger'],
  sandwich: ['sandwich'],
  cheese: ['cheese'],
  salad: ['salad'],
  meat: ['meat'],
  vegetable: ['vegetable'],
  vegetables: ['vegetable'],
  fruit: ['fruit'],
  cake: ['cake'],
  chocolate: ['chocolate'],
  sweet: ['sweet'],
  'birthday cake': ['birthday', 'cake'],
  'i want a sandwich': ['me', 'want', 'sandwich'],
  'i love chocolate': ['me', 'love', 'chocolate'],
  'eat your vegetables': ['eat', 'vegetable'],

  // Animals
  mouse: ['mouse'],
  rabbit: ['rabbit'],
  bunny: ['rabbit'],
  lion: ['lion'],
  monkey: ['monkey'],
  elephant: ['elephant'],
  snake: ['snake'],
  duck: ['duck'],
  animal: ['animal'],
  animals: ['animal'],
  'do you have a pet': ['you', 'have', 'animal'],

  // Nature
  wind: ['wind'],
  windy: ['wind'],
  cloud: ['cloud'],
  clouds: ['cloud'],
  cloudy: ['cloud'],
  moon: ['moon'],
  star: ['star'],
  stars: ['star'],
  sky: ['sky'],
  ocean: ['ocean'],
  sea: ['ocean'],
  mountain: ['mountain'],
  mountains: ['mountain'],
  fire: ['fire'],
  grass: ['grass'],
  'its windy': ['wind'],
  'its cloudy': ['cloud'],

  // Body
  head: ['head'],
  eyes: ['eyes'],
  eye: ['eyes'],
  nose: ['nose'],
  hand: ['hand'],
  hands: ['hand'],
  heart: ['heart'],
  headache: ['headache'],
  'i have a headache': ['me', 'have', 'headache'],
  'my head hurts': ['my', 'head', 'hurt'],

  // Clothes and home
  shirt: ['shirt'],
  pants: ['pants'],
  coat: ['coat'],
  jacket: ['coat'],
  dress: ['dress'],
  glasses: ['glasses'],
  light: ['light'],
  'turn on the light': ['light'],
  'put on your coat': ['coat'],

  // People
  husband: ['husband'],
  wife: ['wife'],
  parents: ['parents'],
  uncle: ['uncle'],
  aunt: ['aunt'],
  cousin: ['cousin'],
  team: ['team'],
  'my parents': ['my', 'parents'],
  'my husband': ['my', 'husband'],
  'my wife': ['my', 'wife'],
  'my team': ['my', 'team'],

  // Doing
  hug: ['hug'],
  'give me a hug': ['give', 'me', 'hug'],
  kiss: ['kiss'],
  push: ['push'],
  pull: ['pull'],
  throw: ['throw'],
  catch: ['catch'],
  carry: ['carry'],
  draw: ['draw'],
  build: ['build'],
  fix: ['fix'],
  repair: ['fix'],
  'can you fix it': ['you', 'fix'],
  break: ['break'],
  broken: ['break'],
  'its broken': ['break'],
  jump: ['jump'],
  fall: ['fall'],
  'i fell': ['me', 'fall'],
  fight: ['fight'],
  'dont fight': ['fight', 'no'],
  smile: ['smile'],
  rest: ['rest'],
  'take a rest': ['rest'],
  'i need to rest': ['me', 'need', 'rest'],
  travel: ['travel'],
  trip: ['travel'],
  follow: ['follow'],
  'follow me': ['follow', 'me'],
  choose: ['choose'],
  pick: ['choose'],
  decide: ['decide'],
  'you decide': ['you', 'decide'],
  agree: ['agree'],
  'i agree': ['me', 'agree'],
  explain: ['explain'],
  'can you explain': ['you', 'explain'],
  'please explain': ['please', 'explain'],
  use: ['use'],
  'can i use it': ['me', 'use'],
  keep: ['keep'],
  move: ['move'],
  stay: ['stay'],
  'stay here': ['stay'],
  'please stay': ['please', 'stay'],
  leave: ['leave'],
  'i have to leave': ['me', 'need', 'leave'],
  'i need to leave': ['me', 'need', 'leave'],
  arrive: ['arrive'],
  enjoy: ['enjoy'],
  'enjoy your meal': ['enjoy', 'eat'],
  share: ['share'],
  'lets share': ['share'],
  cut: ['cut'],
  scissors: ['cut'],

  // Describing
  full: ['full'],
  'i am full': ['me', 'full'],
  'im full': ['me', 'full'],
  empty: ['empty'],
  important: ['important'],
  'its important': ['important'],
  interesting: ['interesting'],
  favorite: ['favorite'],
  'my favorite': ['my', 'favorite'],
  special: ['special'],
  'you are special': ['you', 'special'],
  perfect: ['perfect'],
  soft: ['soft'],
  safe: ['safe'],
  'be safe': ['safe'],
  dangerous: ['dangerous'],
  danger: ['dangerous'],
  careful: ['careful'],
  'be careful': ['careful'],
  busy: ['busy'],
  'i am busy': ['me', 'busy'],
  'im busy': ['me', 'busy'],
  free: ['free'],
  'are you free': ['you', 'free'],
  alone: ['alone'],
  'leave me alone': ['leave', 'me', 'alone'],
  many: ['many'],
  lots: ['many'],
  some: ['some'],

  // Batch 11
  this: ['this'],
  it: ['this'],
  he: ['he'],
  she: ['he'],
  him: ['he'],
  there: ['there'],
  here: ['here'],
  we: ['we'],
  us: ['we'],
  our: ['our'],
  ours: ['our'],
  can: ['can'],
  cannot: ['cannot'],
  cant: ['cannot'],
  will: ['will'],
  must: ['must'],
  'have to': ['must'],
  should: ['should'],
  not: ['not'],
  'not yet': ['notyet'],
  but: ['but'],
  and: ['and'],
  if: ['if'],
  which: ['which'],
  'which one': ['which'],
  something: ['something'],
  someone: ['something'],
  all: ['all'],
  both: ['both'],
  each: ['each'],
  most: ['most'],
  much: ['much'],
  other: ['other'],
  another: ['other'],
  first: ['first'],
  better: ['better'],
  best: ['best'],
  'every day': ['everyday'],
  everyday: ['everyday'],
  daily: ['everyday'],
  sometimes: ['sometimes'],
  often: ['often'],
  still: ['still'],
  since: ['since'],
  finally: ['finally'],
  end: ['end'],
  winter: ['winter'],
  schedule: ['schedule'],
  calendar: ['schedule'],
  discuss: ['discuss'],
  communicate: ['communicate'],
  communication: ['communicate'],
  language: ['language'],
  word: ['word'],
  words: ['word'],
  interpreter: ['interpreter'],
  about: ['about'],
  argue: ['argue'],
  complain: ['complain'],
  secret: ['secret'],
  private: ['secret'],
  attention: ['attention'],
  'pay attention': ['attention'],
  doubt: ['doubt'],
  reason: ['reason'],
  wonder: ['wonder'],
  smart: ['smart'],
  curious: ['curious'],
  plan: ['plan'],
  example: ['example'],
  math: ['math'],
  number: ['numbers'],
  numbers: ['numbers'],
  skill: ['skill'],
  skilled: ['skill'],
  fun: ['fun'],
  'dont like': ['dontlike'],
  'dont want': ['dontwant'],
  'dont care': ['dontcare'],
  'it doesnt matter': ['doesntmatter'],
  'doesnt matter': ['doesntmatter'],
  miss: ['miss'],
  serious: ['serious'],
  patient: ['patient'],
  calm: ['calm'],
  stress: ['stress'],
  stressed: ['stress'],
  lazy: ['lazy'],
  silly: ['silly'],
  respect: ['respect'],
  accept: ['accept'],
  refuse: ['refuse'],
  fair: ['fair'],
  normal: ['normal'],
  popular: ['popular'],
  taste: ['taste'],
  delicious: ['delicious'],
  yummy: ['delicious'],
  smell: ['smell'],
  strawberry: ['strawberry'],
  strawberries: ['strawberry'],
  cup: ['cup'],
  glass: ['cup'],
  color: ['color'],
  colors: ['color'],
  bright: ['bright'],
  dark: ['dark'],
  dry: ['dry'],
  hearing: ['hearing'],
  face: ['face'],
  hair: ['hair'],
  boss: ['boss'],
  myself: ['myself'],
  responsible: ['responsibility'],
  responsibility: ['responsibility'],
  'grow up': ['growup'],
  culture: ['culture'],
  'deaf culture': ['deaf', 'culture'],
  bring: ['bring'],
  get: ['get'],
  support: ['support'],
  save: ['save'],
  warn: ['warn'],
  hurry: ['hurry'],
  'hurry up': ['hurry'],
  happen: ['happen'],
  'what happened': ['happen', 'what'],
  meeting: ['meeting'],
  football: ['football'],
  technology: ['technology'],
  internet: ['internet'],
  place: ['place'],
  street: ['street'],
  road: ['street'],
  near: ['near'],
  'close by': ['near'],
  on: ['on'],
  inside: ['inside'],
  outside: ['outside'],
  long: ['long'],
  cheap: ['cheap'],
  evening: ['night'],
  'good evening': ['good', 'night'],
  'i can': ['me', 'can'],
  'i cant': ['me', 'cannot'],
  'can you': ['you', 'can'],
  'we can': ['we', 'can'],
  'i will': ['me', 'will'],
  'i miss you': ['me', 'miss', 'you'],
  'i dont like it': ['me', 'dontlike'],
  'i dont want it': ['me', 'dontwant'],
  'i dont care': ['me', 'dontcare'],
  'which one do you want': ['you', 'want', 'which'],
  'what color is it': ['color', 'what'],
  'whats your favorite color': ['you', 'favorite', 'color', 'what'],
  'i need an interpreter': ['me', 'need', 'interpreter'],
  'are you hearing or deaf': ['you', 'hearing', 'deaf', 'which'],
  'its fun': ['fun'],
  'have fun': ['fun'],
  'its delicious': ['delicious'],
  'hurry up please': ['please', 'hurry'],
  'pay attention please': ['please', 'attention'],
  'its cheap': ['cheap'],
  'not here': ['here', 'not'],
  'over there': ['there'],
  'bring it': ['bring'],
  'can i get': ['me', 'get'],
  'we should go': ['we', 'should', 'go'],
  'i should go': ['me', 'should', 'go'],
  'its dark outside': ['outside', 'dark'],
  'lets go outside': ['go', 'outside'],
  'come inside': ['come', 'inside'],
  'be patient': ['patient'],
  'good plan': ['good', 'plan'],
  'for example': ['example'],
};

/** Phrases offered on Translate while you spell */
export const EXTRA_SUGGESTIONS = [
  'see you monday',
  'happy friday',
  'what day is it',
  'birthday cake',
  'i love chocolate',
  'do you have a pet',
  'i have a headache',
  'my head hurts',
  'turn on the light',
  'my parents',
  'give me a hug',
  'can you fix it',
  'its broken',
  'i fell',
  'follow me',
  'i agree',
  'can you explain',
  'please stay',
  'i have to leave',
  'enjoy your meal',
  'i am full',
  'be careful',
  'be safe',
  'i am busy',
  'are you free',
  'leave me alone',
  'you are special',
  'i miss you',
  'can you',
  'i cant',
  'not yet',
  'pay attention please',
  'which one do you want',
  'what color is it',
  'whats your favorite color',
  'i need an interpreter',
  'what happened',
  'have fun',
  'its delicious',
  'hurry up',
  'over there',
  'we should go',
  'lets go outside',
  'come inside',
  'be patient',
  'every day',
  'it doesnt matter',
  'good evening',
  'i dont like it',
  'deaf culture',
];
