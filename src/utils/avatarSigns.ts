/**
 * Whole ASL signs for the signing avatar: where each hand goes, which way it faces and its
 * hand shape, over time. Text with no sign here is fingerspelled instead.
 *
 * Coordinates are in the avatar's body space, seen from the signer's side:
 *   x: toward the signer's right (her dominant hand's side), 0 = her midline
 *   y: up, 0 = middle of her chest
 *   z: forward, toward the viewer
 * One unit is half her shoulder width.
 * `fingers` is where the extended fingers point; `palm` is where the palm faces.
 * `shape` is a letter (A–Z) or one of FLAT, BENT, POINT, OPEN, ILY, NO_OPEN,
 * NO_CLOSED, CLAW, BENT_V, MIDDLE, MIDDLE_SHUT, FLAT_O, PINCH, FOUR, HOOK_L.
 * Hand shapes, places and movements were checked against ASL-LEX 2.0 (asl-lex.org, CC BY 4.0).
 */

import { EXTRA_SIGNS, EXTRA_FACES, EXTRA_DICTIONARY } from './avatarSignsExtra.ts';
import { humanPace, startOverlap, travelTime, trimHolds } from './signMotion.ts';

export type V3 = [number, number, number];

export interface HandKey {
  pos: V3;
  fingers: V3;
  palm: V3;
  shape: string;
}

export interface SignKey {
  /** Seconds from the start of the sign. */
  t: number;
  /** Dominant (right) hand. Left out: it holds its last key. */
  r?: HandKey;
  /** Other (left) hand. Left out of every key: it rests at her side. */
  l?: HandKey;
  /** Facial expression from this key on (ASL grammar lives on the face too). */
  face?: FaceExpression;
}

/**
 * Her facial expressions. Brows, mouth and head carry meaning in ASL:
 * wh = what/where/how questions (brows down), yn = yes/no questions (brows up),
 * yes / no add a head nod / shake.
 */
export type FaceExpression =
  | 'neutral'
  | 'happy'
  | 'smile'
  | 'calm'
  | 'plead'
  | 'sad'
  | 'concern'
  | 'yes'
  | 'no'
  | 'wh'
  | 'yn'
  | 'aha'
  | 'wide';

export interface AvatarSign {
  id: string;
  /** The sentence's face (a question) held across the whole sign. */
  mood?: FaceExpression | null;
  /** Shown on the avatar while she signs it. */
  label: string;
  keys: SignKey[];
}

// Handy directions
const UP: V3 = [0, 1, 0];
const DOWN: V3 = [0, -1, 0];
const FWD: V3 = [0, 0, 1];
const BACK: V3 = [0, 0, -1];
const IN: V3 = [-1, 0, 0]; // toward her left (across her body, for the right hand)
const OUT: V3 = [1, 0, 0]; // toward her right
const k = (pos: V3, fingers: V3, palm: V3, shape: string): HandKey => ({ pos, fingers, palm, shape });

// Body spots, as palm-centre positions (right hand side unless named), measured on the avatar
const FOREHEAD: V3 = [0.85, 1.7, 1.0]; // beside the forehead, for a salute
const CHIN: V3 = [0.05, 0.85, 1.25]; // fingertips on the lips and chin
const EYES: V3 = [0.3, 1.2, 1.3]; // V fingertips by the eyes
const CHEST: V3 = [0.0, -0.1, 0.9];
const LEFT_PALM: V3 = [-0.2, -0.3, 1.45]; // where the left hand waits as a base, palm up
// Where her hand sits for fingerspelling (the J and Z traces start there)
export const SPELL: V3 = [1.45, 0.72, 1.3];

// A small circle on the chest (PLEASE, SORRY), as keys every 0.3 s
const chestCircle = (fingers: V3, shape: string): SignKey[] =>
  [
    [0, -0.1],
    [0.25, -0.25],
    [0, -0.4],
    [-0.25, -0.25],
    [0, -0.1],
    [0.25, -0.25],
  ].map(([x, y], i) => ({ t: i * 0.3, r: k([x, y, 0.92], fingers, BACK, shape) }));

export const AVATAR_SIGNS: Record<string, AvatarSign> = {
  hello: {
    id: 'hello',
    label: 'HELLO',
    keys: [
      { t: 0, r: k(FOREHEAD, [-0.25, 1, 0], FWD, 'FLAT') },
      { t: 0.25, r: k(FOREHEAD, [-0.25, 1, 0], FWD, 'FLAT') },
      { t: 0.85, r: k([1.5, 1.45, 1.6], [0.3, 1, 0], FWD, 'FLAT') },
    ],
  },
  hi: {
    id: 'hi',
    label: 'HI',
    keys: [
      { t: 0, r: k([1.0, 0.9, 1.3], UP, FWD, 'OPEN') },
      { t: 0.3, r: k([1.1, 0.9, 1.3], [0.35, 1, 0], FWD, 'OPEN') },
      { t: 0.6, r: k([0.9, 0.9, 1.3], [-0.35, 1, 0], FWD, 'OPEN') },
      { t: 0.9, r: k([1.1, 0.9, 1.3], [0.35, 1, 0], FWD, 'OPEN') },
      { t: 1.2, r: k([1.0, 0.9, 1.3], UP, FWD, 'OPEN') },
    ],
  },
  thankyou: {
    id: 'thankyou',
    label: 'THANK YOU',
    keys: [
      { t: 0, r: k(CHIN, UP, BACK, 'FLAT') },
      { t: 0.3, r: k(CHIN, UP, BACK, 'FLAT') },
      { t: 1.0, r: k([0.35, 0.3, 2.0], [0, 0.6, 1], [0, 1, 0.3], 'FLAT') },
    ],
  },
  please: { id: 'please', label: 'PLEASE', keys: chestCircle([-1, 0.6, 0], 'FLAT') },
  sorry: { id: 'sorry', label: 'SORRY', keys: chestCircle(UP, 'A') },
  yes: {
    id: 'yes',
    label: 'YES',
    keys: [
      { t: 0, r: k([0.6, 0.3, 1.6], UP, FWD, 'S') },
      { t: 0.25, r: k([0.6, 0.15, 1.65], [0, 0.4, 1], [0, -1, 0.4], 'S') },
      { t: 0.5, r: k([0.6, 0.3, 1.6], UP, FWD, 'S') },
      { t: 0.75, r: k([0.6, 0.15, 1.65], [0, 0.4, 1], [0, -1, 0.4], 'S') },
      { t: 1.0, r: k([0.6, 0.3, 1.6], UP, FWD, 'S') },
    ],
  },
  no: {
    id: 'no',
    label: 'NO',
    keys: [
      { t: 0, r: k([0.6, 0.5, 1.6], [-0.3, 1, 0], FWD, 'NO_OPEN') },
      { t: 0.3, r: k([0.6, 0.45, 1.6], [-0.3, 1, 0], FWD, 'NO_CLOSED') },
      { t: 0.6, r: k([0.6, 0.5, 1.6], [-0.3, 1, 0], FWD, 'NO_OPEN') },
      { t: 0.9, r: k([0.6, 0.45, 1.6], [-0.3, 1, 0], FWD, 'NO_CLOSED') },
    ],
  },
  you: {
    id: 'you',
    label: 'YOU',
    keys: [
      { t: 0, r: k([0.5, 0.2, 1.3], [0, 0.2, 1], IN, 'POINT') },
      { t: 0.5, r: k([0.45, 0.25, 2.0], [0, 0.1, 1], IN, 'POINT') },
    ],
  },
  me: {
    id: 'me',
    label: 'ME',
    keys: [
      { t: 0, r: k([0.2, 0.0, 1.45], BACK, IN, 'POINT') },
      { t: 0.45, r: k([0.05, -0.05, 1.05], BACK, IN, 'POINT') },
    ],
  },
  my: {
    id: 'my',
    label: 'MY',
    keys: [
      { t: 0, r: k([0.25, 0.0, 1.45], [-1, 0.5, 0], BACK, 'FLAT') },
      { t: 0.45, r: k(CHEST, [-1, 0.5, 0], BACK, 'FLAT') },
    ],
  },
  name: {
    id: 'name',
    label: 'NAME',
    keys: [
      {
        t: 0,
        l: k([-0.35, 0.1, 1.5], [1, 0.1, 0.2], FWD, 'U'),
        r: k([0.3, 0.45, 1.5], [-1, 0, 0.2], BACK, 'U'),
      },
      { t: 0.3, r: k([0.15, 0.27, 1.5], [-1, 0, 0.2], BACK, 'U') },
      { t: 0.55, r: k([0.3, 0.45, 1.5], [-1, 0, 0.2], BACK, 'U') },
      { t: 0.8, r: k([0.15, 0.27, 1.5], [-1, 0, 0.2], BACK, 'U') },
    ],
  },
  what: {
    id: 'what',
    label: 'WHAT',
    keys: [
      { t: 0, r: k([0.8, -0.1, 1.6], [0.4, 0.6, 1], UP, 'OPEN'), l: k([-0.8, -0.1, 1.6], [-0.4, 0.6, 1], UP, 'OPEN') },
      { t: 0.4, r: k([0.95, -0.05, 1.7], [0.5, 0.6, 1], UP, 'OPEN'), l: k([-0.95, -0.05, 1.7], [-0.5, 0.6, 1], UP, 'OPEN') },
      { t: 0.8, r: k([0.8, -0.1, 1.6], [0.4, 0.6, 1], UP, 'OPEN'), l: k([-0.8, -0.1, 1.6], [-0.4, 0.6, 1], UP, 'OPEN') },
    ],
  },
  how: {
    id: 'how',
    label: 'HOW',
    keys: [
      { t: 0, r: k([0.2, -0.1, 1.3], DOWN, OUT, 'BENT'), l: k([-0.2, -0.1, 1.3], DOWN, IN, 'BENT') },
      { t: 0.7, r: k([0.3, 0.15, 1.65], FWD, UP, 'BENT'), l: k([-0.3, 0.15, 1.65], FWD, UP, 'BENT') },
    ],
  },
  nice: {
    id: 'nice',
    label: 'NICE',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.05, -0.15, 1.3], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 0.25, r: k([-0.05, -0.15, 1.3], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 0.85, r: k([0.25, -0.15, 2.0], [-0.6, 0, 1], DOWN, 'FLAT') },
    ],
  },
  meet: {
    id: 'meet',
    label: 'MEET',
    keys: [
      { t: 0, r: k([0.8, 0.1, 1.6], UP, IN, 'POINT'), l: k([-0.8, 0.1, 1.6], UP, OUT, 'POINT') },
      { t: 0.6, r: k([0.15, 0.1, 1.6], UP, IN, 'POINT'), l: k([-0.15, 0.1, 1.6], UP, OUT, 'POINT') },
    ],
  },
  good: {
    id: 'good',
    label: 'GOOD',
    keys: [
      { t: 0, r: k(CHIN, UP, BACK, 'FLAT') },
      { t: 0.25, r: k(CHIN, UP, BACK, 'FLAT') },
      { t: 0.85, r: k([0.15, -0.1, 1.55], [0, 0.4, 1], UP, 'FLAT'), l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT') },
    ],
  },
  morning: {
    id: 'morning',
    label: 'MORNING',
    keys: [
      { t: 0, l: k([-0.1, -0.45, 1.5], [1, 0.05, 0.2], UP, 'FLAT'), r: k([0.5, -0.4, 1.65], [0.2, 0, 1], UP, 'FLAT') },
      { t: 0.8, r: k([0.5, 0.35, 1.55], [0, 1, 0.3], BACK, 'FLAT') },
    ],
  },
  night: {
    id: 'night',
    label: 'NIGHT',
    keys: [
      { t: 0, l: k([-0.1, -0.25, 1.5], [1, 0.05, 0.2], DOWN, 'FLAT'), r: k([0.55, 0.3, 1.6], [-0.5, -0.3, 1], DOWN, 'BENT') },
      { t: 0.8, r: k([0.25, -0.05, 1.6], [-0.5, -0.6, 1], [0, -0.5, -0.5], 'BENT') },
    ],
  },
  see: {
    id: 'see',
    label: 'SEE',
    keys: [
      { t: 0, r: k(EYES, UP, BACK, 'V') },
      { t: 0.2, r: k(EYES, UP, BACK, 'V') },
      { t: 0.75, r: k([0.35, 1.0, 2.0], [0, 0.4, 1], DOWN, 'V') },
    ],
  },
  later: {
    id: 'later',
    label: 'LATER',
    keys: [
      { t: 0, r: k([0.55, 0.3, 1.5], UP, IN, 'L') },
      { t: 0.6, r: k([0.55, 0.25, 1.6], [0, 0.4, 1], IN, 'L') },
    ],
  },
  excuseme: {
    id: 'excuseme',
    label: 'EXCUSE ME',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.1, -0.1, 1.3], [-0.5, -0.2, 1], DOWN, 'BENT') },
      { t: 0.35, r: k([-0.1, -0.1, 1.65], [-0.5, -0.2, 1], DOWN, 'BENT') },
      { t: 0.55, r: k([-0.1, -0.1, 1.3], [-0.5, -0.2, 1], DOWN, 'BENT') },
      { t: 0.9, r: k([-0.1, -0.1, 1.65], [-0.5, -0.2, 1], DOWN, 'BENT') },
    ],
  },
  iloveyou: {
    id: 'iloveyou',
    label: 'I LOVE YOU',
    keys: [
      { t: 0, r: k([0.8, 0.8, 1.4], UP, FWD, 'ILY') },
      { t: 0.5, r: k([0.8, 0.9, 1.6], UP, FWD, 'ILY') },
      { t: 1.3, r: k([0.8, 0.9, 1.6], UP, FWD, 'ILY') },
    ],
  },
  help: {
    id: 'help',
    label: 'HELP',
    keys: [
      { t: 0, l: k([-0.05, -0.6, 1.5], [0.6, 0, 1], UP, 'FLAT'), r: k([0.05, -0.35, 1.55], [-0.3, 0, 1], IN, 'A') },
      { t: 0.25, r: k([0.05, -0.35, 1.55], [-0.3, 0, 1], IN, 'A') },
      { t: 0.85, l: k([-0.05, -0.05, 1.5], [0.6, 0, 1], UP, 'FLAT'), r: k([0.05, 0.2, 1.55], [-0.3, 0, 1], IN, 'A') },
    ],
  },
  water: {
    id: 'water',
    label: 'WATER',
    keys: [
      { t: 0, r: k([0.3, 0.7, 1.45], UP, IN, 'W') },
      { t: 0.25, r: k([0.15, 0.8, 1.25], UP, IN, 'W') },
      { t: 0.5, r: k([0.3, 0.7, 1.45], UP, IN, 'W') },
      { t: 0.75, r: k([0.15, 0.8, 1.25], UP, IN, 'W') },
    ],
  },
  bathroom: {
    id: 'bathroom',
    label: 'BATHROOM',
    keys: [
      { t: 0, r: k([0.6, 0.25, 1.6], UP, FWD, 'T') },
      { t: 0.25, r: k([0.75, 0.25, 1.6], [0.3, 1, 0], FWD, 'T') },
      { t: 0.5, r: k([0.55, 0.25, 1.6], [-0.3, 1, 0], FWD, 'T') },
      { t: 0.75, r: k([0.75, 0.25, 1.6], [0.3, 1, 0], FWD, 'T') },
      { t: 1.0, r: k([0.6, 0.25, 1.6], UP, FWD, 'T') },
    ],
  },
  understand: {
    id: 'understand',
    label: 'UNDERSTAND',
    keys: [
      { t: 0, r: k([0.8, 1.6, 1.0], UP, BACK, 'S') },
      { t: 0.35, r: k([0.8, 1.6, 1.0], UP, BACK, 'S') },
      { t: 0.6, r: k([0.8, 1.65, 1.0], UP, BACK, 'POINT') },
      { t: 1.0, r: k([0.8, 1.65, 1.0], UP, BACK, 'POINT') },
    ],
  },
  friend: {
    id: 'friend',
    label: 'FRIEND',
    keys: [
      { t: 0, r: k([0.15, 0.25, 1.6], IN, DOWN, 'X'), l: k([-0.15, 0.1, 1.6], OUT, UP, 'X') },
      { t: 0.5, r: k([0.15, 0.25, 1.6], IN, DOWN, 'X'), l: k([-0.15, 0.1, 1.6], OUT, UP, 'X') },
      { t: 0.9, r: k([0.15, 0.1, 1.6], IN, UP, 'X'), l: k([-0.15, 0.25, 1.6], OUT, DOWN, 'X') },
      { t: 1.3, r: k([0.15, 0.1, 1.6], IN, UP, 'X'), l: k([-0.15, 0.25, 1.6], OUT, DOWN, 'X') },
    ],
  },
  wait: {
    id: 'wait',
    label: 'WAIT',
    keys: [
      { t: 0, r: k([0.9, 0.1, 1.4], [0.5, 0.2, 1], UP, 'OPEN'), l: k([-0.6, 0.0, 1.7], [-0.3, 0.2, 1], UP, 'OPEN') },
      { t: 0.3, r: k([0.9, 0.15, 1.4], [0.5, 0.35, 1], UP, 'OPEN') },
      { t: 0.6, r: k([0.9, 0.1, 1.4], [0.5, 0.2, 1], UP, 'OPEN') },
      { t: 0.9, r: k([0.9, 0.15, 1.4], [0.5, 0.35, 1], UP, 'OPEN') },
    ],
  },
  fine: {
    id: 'fine',
    label: 'FINE',
    keys: [
      { t: 0, r: k([0.25, -0.1, 1.35], UP, IN, 'OPEN') },
      { t: 0.5, r: k([0.25, -0.05, 1.0], UP, IN, 'OPEN') },
    ],
  },
  // ---- Everyday words (added for more phrases) ----
  bye: {
    id: 'bye',
    label: 'BYE',
    keys: [
      { t: 0, r: k([1.0, 0.9, 1.35], UP, FWD, 'FLAT') },
      { t: 0.25, r: k([1.0, 0.9, 1.35], UP, FWD, 'BENT') },
      { t: 0.5, r: k([1.0, 0.9, 1.35], UP, FWD, 'FLAT') },
      { t: 0.75, r: k([1.0, 0.9, 1.35], UP, FWD, 'BENT') },
      { t: 1.0, r: k([1.0, 0.9, 1.35], UP, FWD, 'FLAT') },
    ],
  },
  welcome: {
    id: 'welcome',
    label: 'WELCOME',
    keys: [
      { t: 0, r: k([1.3, 0.1, 1.8], [0.3, 0, 1], UP, 'FLAT') },
      { t: 0.8, r: k([0.3, -0.1, 1.25], [-0.6, 0, 0.6], UP, 'FLAT') },
    ],
  },
  where: {
    id: 'where',
    label: 'WHERE',
    keys: [
      { t: 0, r: k([0.8, 0.55, 1.55], UP, FWD, 'POINT') },
      { t: 0.25, r: k([0.95, 0.55, 1.55], [0.3, 1, 0], FWD, 'POINT') },
      { t: 0.5, r: k([0.65, 0.55, 1.55], [-0.3, 1, 0], FWD, 'POINT') },
      { t: 0.75, r: k([0.95, 0.55, 1.55], [0.3, 1, 0], FWD, 'POINT') },
      { t: 1.0, r: k([0.8, 0.55, 1.55], UP, FWD, 'POINT') },
    ],
  },
  who: {
    id: 'who',
    label: 'WHO',
    keys: [
      { t: 0, r: k([0.08, 0.72, 1.42], UP, IN, 'L') },
      { t: 0.25, r: k([0.08, 0.72, 1.42], UP, IN, 'HOOK_L') },
      { t: 0.5, r: k([0.08, 0.72, 1.42], UP, IN, 'L') },
      { t: 0.75, r: k([0.08, 0.72, 1.42], UP, IN, 'HOOK_L') },
    ],
  },
  when: {
    id: 'when',
    label: 'WHEN',
    keys: [
      { t: 0, l: k([-0.3, 0.15, 1.55], UP, OUT, 'POINT'), r: k([0.25, 0.55, 1.6], [-0.6, 0.2, 1], DOWN, 'POINT') },
      { t: 0.35, r: k([-0.05, 0.65, 1.75], [-0.6, 0.2, 1], DOWN, 'POINT') },
      { t: 0.7, r: k([0.15, 0.45, 1.5], [-0.6, 0.2, 1], DOWN, 'POINT') },
      { t: 1.0, r: k([-0.15, 0.45, 1.55], [-0.6, -0.4, 1], DOWN, 'POINT') },
    ],
  },
  why: {
    id: 'why',
    label: 'WHY',
    keys: [
      { t: 0, r: k([0.45, 1.6, 1.25], UP, BACK, 'FLAT') },
      { t: 0.25, r: k([0.45, 1.6, 1.25], UP, BACK, 'FLAT') },
      { t: 0.8, r: k([0.7, 1.2, 1.75], UP, BACK, 'Y') },
    ],
  },
  time: {
    id: 'time',
    label: 'TIME',
    keys: [
      { t: 0, l: k([-0.3, -0.2, 1.5], OUT, DOWN, 'S'), r: k([-0.6, 0.15, 1.5], [-0.3, -0.6, 1], DOWN, 'X') },
      { t: 0.25, r: k([-0.6, -0.05, 1.5], [-0.3, -0.6, 1], DOWN, 'X') },
      { t: 0.5, r: k([-0.6, 0.15, 1.5], [-0.3, -0.6, 1], DOWN, 'X') },
      { t: 0.75, r: k([-0.6, -0.05, 1.5], [-0.3, -0.6, 1], DOWN, 'X') },
    ],
  },
  tomorrow: {
    id: 'tomorrow',
    label: 'TOMORROW',
    keys: [
      { t: 0, r: k([0.55, 0.95, 1.2], UP, IN, 'A') },
      { t: 0.25, r: k([0.55, 0.95, 1.2], UP, IN, 'A') },
      { t: 0.8, r: k([0.7, 0.95, 1.75], [0, 0.4, 1], IN, 'A') },
    ],
  },
  now: {
    id: 'now',
    label: 'NOW',
    keys: [
      { t: 0, r: k([0.6, 0.25, 1.6], FWD, UP, 'Y'), l: k([-0.6, 0.25, 1.6], FWD, UP, 'Y') },
      { t: 0.6, r: k([0.6, -0.15, 1.6], FWD, UP, 'Y'), l: k([-0.6, -0.15, 1.6], FWD, UP, 'Y') },
    ],
  },
  want: {
    id: 'want',
    label: 'WANT',
    keys: [
      { t: 0, r: k([0.6, -0.1, 1.85], [0, 0.2, 1], UP, 'CLAW'), l: k([-0.6, -0.1, 1.85], [0, 0.2, 1], UP, 'CLAW') },
      { t: 0.7, r: k([0.55, -0.15, 1.4], [0, 0.2, 1], UP, 'CLAW'), l: k([-0.55, -0.15, 1.4], [0, 0.2, 1], UP, 'CLAW') },
    ],
  },
  need: {
    id: 'need',
    label: 'NEED',
    keys: [
      { t: 0, r: k([0.6, 0.2, 1.6], FWD, DOWN, 'X') },
      { t: 0.3, r: k([0.6, -0.05, 1.6], [0, -0.4, 1], DOWN, 'X') },
      { t: 0.6, r: k([0.6, 0.2, 1.6], FWD, DOWN, 'X') },
      { t: 0.9, r: k([0.6, -0.05, 1.6], [0, -0.4, 1], DOWN, 'X') },
    ],
  },
  love: {
    id: 'love',
    label: 'LOVE',
    keys: [
      { t: 0, r: k([0.5, 0.0, 1.5], UP, BACK, 'S'), l: k([-0.5, 0.0, 1.5], UP, BACK, 'S') },
      { t: 0.7, r: k([-0.2, 0.05, 1.05], [-0.5, 1, 0], BACK, 'S'), l: k([0.2, 0.05, 1.05], [0.5, 1, 0], BACK, 'S') },
      { t: 1.2, r: k([-0.2, 0.05, 1.05], [-0.5, 1, 0], BACK, 'S'), l: k([0.2, 0.05, 1.05], [0.5, 1, 0], BACK, 'S') },
    ],
  },
  happy: {
    id: 'happy',
    label: 'HAPPY',
    keys: [
      { t: 0, r: k([0.0, -0.35, 0.95], [-1, 0.3, 0], BACK, 'FLAT') },
      { t: 0.35, r: k([0.0, 0.15, 1.05], [-1, 0.3, 0], BACK, 'FLAT') },
      { t: 0.6, r: k([0.0, -0.35, 0.95], [-1, 0.3, 0], BACK, 'FLAT') },
      { t: 0.95, r: k([0.0, 0.15, 1.05], [-1, 0.3, 0], BACK, 'FLAT') },
    ],
  },
  sad: {
    id: 'sad',
    label: 'SAD',
    keys: [
      { t: 0, r: k([0.5, 1.1, 1.95], UP, BACK, 'OPEN'), l: k([-0.5, 1.1, 1.95], UP, BACK, 'OPEN') },
      { t: 0.25, r: k([0.5, 1.1, 1.95], UP, BACK, 'OPEN'), l: k([-0.5, 1.1, 1.95], UP, BACK, 'OPEN') },
      { t: 1.0, r: k([0.5, 0.45, 1.85], UP, BACK, 'OPEN'), l: k([-0.5, 0.45, 1.85], UP, BACK, 'OPEN') },
    ],
  },
  tired: {
    id: 'tired',
    label: 'TIRED',
    keys: [
      { t: 0, r: k([0.5, 0.25, 1.1], [-0.8, 0.6, 0], BACK, 'BENT'), l: k([-0.5, 0.25, 1.1], [0.8, 0.6, 0], BACK, 'BENT') },
      { t: 0.25, r: k([0.5, 0.25, 1.1], [-0.8, 0.6, 0], BACK, 'BENT'), l: k([-0.5, 0.25, 1.1], [0.8, 0.6, 0], BACK, 'BENT') },
      { t: 0.9, r: k([0.5, -0.05, 1.15], [-0.9, -0.2, 0], BACK, 'BENT'), l: k([-0.5, -0.05, 1.15], [0.9, -0.2, 0], BACK, 'BENT') },
    ],
  },
  hungry: {
    id: 'hungry',
    label: 'HUNGRY',
    keys: [
      { t: 0, r: k([0.05, 0.55, 1.15], IN, BACK, 'C') },
      { t: 0.2, r: k([0.05, 0.55, 1.15], IN, BACK, 'C') },
      { t: 0.9, r: k([0.05, -0.3, 1.05], IN, BACK, 'C') },
    ],
  },
  thirsty: {
    id: 'thirsty',
    label: 'THIRSTY',
    keys: [
      { t: 0, r: k([0.08, 0.6, 1.2], UP, BACK, 'POINT') },
      { t: 0.2, r: k([0.08, 0.6, 1.2], UP, BACK, 'POINT') },
      { t: 0.8, r: k([0.08, 0.3, 1.1], UP, BACK, 'POINT') },
    ],
  },
  sick: {
    id: 'sick',
    label: 'SICK',
    keys: [
      { t: 0, r: k([0.35, 1.55, 1.35], [-0.3, 0.3, -1], BACK, 'MIDDLE'), l: k([-0.3, -0.45, 1.1], [0.3, 0, -1], BACK, 'MIDDLE') },
      { t: 0.3, r: k([0.4, 1.55, 1.35], [-0.3, 0.3, -1], BACK, 'MIDDLE'), l: k([-0.25, -0.45, 1.1], [0.3, 0, -1], BACK, 'MIDDLE') },
      { t: 0.6, r: k([0.3, 1.55, 1.35], [-0.3, 0.3, -1], BACK, 'MIDDLE'), l: k([-0.35, -0.45, 1.1], [0.3, 0, -1], BACK, 'MIDDLE') },
      { t: 0.9, r: k([0.35, 1.55, 1.35], [-0.3, 0.3, -1], BACK, 'MIDDLE'), l: k([-0.3, -0.45, 1.1], [0.3, 0, -1], BACK, 'MIDDLE') },
    ],
  },
  deaf: {
    id: 'deaf',
    label: 'DEAF',
    keys: [
      { t: 0, r: k([0.85, 1.25, 1.0], UP, IN, 'POINT') },
      { t: 0.25, r: k([0.85, 1.25, 1.0], UP, IN, 'POINT') },
      { t: 0.8, r: k([0.3, 0.75, 1.3], UP, IN, 'POINT') },
    ],
  },
  sign: {
    id: 'sign',
    label: 'SIGN',
    keys: [
      { t: 0, r: k([0.35, 0.3, 1.6], IN, BACK, 'POINT'), l: k([-0.35, 0.0, 1.6], OUT, BACK, 'POINT') },
      { t: 0.3, r: k([0.35, 0.0, 1.75], IN, BACK, 'POINT'), l: k([-0.35, 0.3, 1.45], OUT, BACK, 'POINT') },
      { t: 0.6, r: k([0.35, -0.15, 1.6], IN, BACK, 'POINT'), l: k([-0.35, 0.0, 1.75], OUT, BACK, 'POINT') },
      { t: 0.9, r: k([0.35, 0.0, 1.45], IN, BACK, 'POINT'), l: k([-0.35, -0.15, 1.6], OUT, BACK, 'POINT') },
      { t: 1.2, r: k([0.35, 0.3, 1.6], IN, BACK, 'POINT'), l: k([-0.35, 0.0, 1.6], OUT, BACK, 'POINT') },
    ],
  },
  learn: {
    id: 'learn',
    label: 'LEARN',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.15, -0.05, 1.5], DOWN, BACK, 'OPEN') },
      { t: 0.25, r: k([-0.15, -0.1, 1.5], DOWN, BACK, 'FLAT_O') },
      { t: 0.95, r: k([0.45, 1.5, 1.35], [-0.2, -0.3, -1], DOWN, 'FLAT_O') },
    ],
  },
  again: {
    id: 'again',
    label: 'AGAIN',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([0.6, 0.2, 1.6], [-0.3, 0.5, 1], UP, 'BENT') },
      { t: 0.35, r: k([0.35, 0.35, 1.65], [-0.5, 0.6, 0.5], [-0.5, 0.6, 0], 'BENT') },
      { t: 0.75, r: k([-0.15, -0.1, 1.5], [-0.5, -0.6, 0.5], DOWN, 'BENT') },
    ],
  },
  more: {
    id: 'more',
    label: 'MORE',
    keys: [
      { t: 0, r: k([0.35, 0.05, 1.6], IN, BACK, 'FLAT_O'), l: k([-0.35, 0.05, 1.6], OUT, BACK, 'FLAT_O') },
      { t: 0.3, r: k([0.12, 0.05, 1.6], IN, BACK, 'FLAT_O'), l: k([-0.12, 0.05, 1.6], OUT, BACK, 'FLAT_O') },
      { t: 0.55, r: k([0.35, 0.05, 1.6], IN, BACK, 'FLAT_O'), l: k([-0.35, 0.05, 1.6], OUT, BACK, 'FLAT_O') },
      { t: 0.85, r: k([0.12, 0.05, 1.6], IN, BACK, 'FLAT_O'), l: k([-0.12, 0.05, 1.6], OUT, BACK, 'FLAT_O') },
    ],
  },
  stop: {
    id: 'stop',
    label: 'STOP',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.1, 0.6, 1.55], FWD, IN, 'FLAT') },
      { t: 0.3, r: k([-0.1, 0.6, 1.55], FWD, IN, 'FLAT') },
      { t: 0.6, r: k([-0.1, -0.15, 1.55], FWD, IN, 'FLAT') },
      { t: 1.0, r: k([-0.1, -0.15, 1.55], FWD, IN, 'FLAT') },
    ],
  },
  finish: {
    id: 'finish',
    label: 'FINISH',
    keys: [
      { t: 0, r: k([0.55, 0.35, 1.45], UP, BACK, 'OPEN'), l: k([-0.55, 0.35, 1.45], UP, BACK, 'OPEN') },
      { t: 0.25, r: k([0.55, 0.35, 1.45], UP, BACK, 'OPEN'), l: k([-0.55, 0.35, 1.45], UP, BACK, 'OPEN') },
      { t: 0.75, r: k([0.95, 0.2, 1.6], [0.5, 0.7, 0.7], FWD, 'OPEN'), l: k([-0.95, 0.2, 1.6], [-0.5, 0.7, 0.7], FWD, 'OPEN') },
    ],
  },
  go: {
    id: 'go',
    label: 'GO',
    keys: [
      { t: 0, r: k([0.45, 0.45, 1.3], UP, IN, 'POINT'), l: k([-0.45, 0.45, 1.3], UP, OUT, 'POINT') },
      { t: 0.7, r: k([0.55, 0.3, 2.0], [0, 0.1, 1], IN, 'POINT'), l: k([-0.35, 0.3, 2.0], [0, 0.1, 1], OUT, 'POINT') },
    ],
  },
  come: {
    id: 'come',
    label: 'COME',
    keys: [
      { t: 0, r: k([0.55, 0.3, 2.0], [0, 0.1, 1], IN, 'POINT'), l: k([-0.35, 0.3, 2.0], [0, 0.1, 1], OUT, 'POINT') },
      { t: 0.7, r: k([0.45, 0.45, 1.3], UP, IN, 'POINT'), l: k([-0.45, 0.45, 1.3], UP, OUT, 'POINT') },
    ],
  },
  eat: {
    id: 'eat',
    label: 'EAT',
    keys: [
      { t: 0, r: k([0.1, 0.75, 1.55], BACK, DOWN, 'FLAT_O') },
      { t: 0.25, r: k([0.08, 0.8, 1.35], BACK, DOWN, 'FLAT_O') },
      { t: 0.5, r: k([0.1, 0.75, 1.55], BACK, DOWN, 'FLAT_O') },
      { t: 0.75, r: k([0.08, 0.8, 1.35], BACK, DOWN, 'FLAT_O') },
    ],
  },
  drink: {
    id: 'drink',
    label: 'DRINK',
    keys: [
      { t: 0, r: k([0.2, 0.55, 1.5], UP, IN, 'C') },
      { t: 0.25, r: k([0.2, 0.55, 1.5], UP, IN, 'C') },
      { t: 0.8, r: k([0.2, 0.7, 1.4], [0, 0.6, -0.8], IN, 'C') },
    ],
  },
  home: {
    id: 'home',
    label: 'HOME',
    keys: [
      { t: 0, r: k([0.15, 0.8, 1.35], BACK, DOWN, 'FLAT_O') },
      { t: 0.3, r: k([0.15, 0.8, 1.35], BACK, DOWN, 'FLAT_O') },
      { t: 0.8, r: k([0.6, 1.0, 1.15], BACK, DOWN, 'FLAT_O') },
    ],
  },
  school: {
    id: 'school',
    label: 'SCHOOL',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.1, 0.25, 1.5], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 0.25, r: k([-0.1, -0.15, 1.5], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 0.5, r: k([-0.1, 0.25, 1.5], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 0.75, r: k([-0.1, -0.15, 1.5], [-0.6, 0, 1], DOWN, 'FLAT') },
    ],
  },
  work: {
    id: 'work',
    label: 'WORK',
    keys: [
      { t: 0, l: k([-0.35, -0.25, 1.5], OUT, DOWN, 'S'), r: k([-0.05, 0.1, 1.5], [-1, 0, 0.5], DOWN, 'S') },
      { t: 0.25, r: k([-0.1, -0.08, 1.5], [-1, 0, 0.5], DOWN, 'S') },
      { t: 0.5, r: k([-0.05, 0.1, 1.5], [-1, 0, 0.5], DOWN, 'S') },
      { t: 0.75, r: k([-0.1, -0.08, 1.5], [-1, 0, 0.5], DOWN, 'S') },
    ],
  },
  family: {
    id: 'family',
    label: 'FAMILY',
    keys: [
      { t: 0, r: k([0.2, 0.2, 1.7], UP, FWD, 'F'), l: k([-0.2, 0.2, 1.7], UP, FWD, 'F') },
      { t: 0.45, r: k([0.75, 0.2, 1.55], UP, [0.5, 0, -0.5], 'F'), l: k([-0.75, 0.2, 1.55], UP, [-0.5, 0, -0.5], 'F') },
      { t: 0.9, r: k([0.2, 0.2, 1.3], UP, BACK, 'F'), l: k([-0.2, 0.2, 1.3], UP, BACK, 'F') },
    ],
  },
  mother: {
    id: 'mother',
    label: 'MOTHER',
    keys: [
      { t: 0, r: k([0.35, 0.95, 1.4], UP, IN, 'OPEN') },
      { t: 0.25, r: k([0.35, 0.95, 1.55], UP, IN, 'OPEN') },
      { t: 0.5, r: k([0.35, 0.95, 1.4], UP, IN, 'OPEN') },
      { t: 0.75, r: k([0.35, 0.95, 1.55], UP, IN, 'OPEN') },
    ],
  },
  father: {
    id: 'father',
    label: 'FATHER',
    keys: [
      { t: 0, r: k([0.35, 1.7, 1.3], UP, IN, 'OPEN') },
      { t: 0.25, r: k([0.35, 1.7, 1.45], UP, IN, 'OPEN') },
      { t: 0.5, r: k([0.35, 1.7, 1.3], UP, IN, 'OPEN') },
      { t: 0.75, r: k([0.35, 1.7, 1.45], UP, IN, 'OPEN') },
    ],
  },
  // ---- More everyday words (third batch) ----
  old: {
    id: 'old',
    label: 'OLD',
    keys: [
      { t: 0, r: k([0.1, 0.75, 1.35], UP, IN, 'C') },
      { t: 0.25, r: k([0.1, 0.75, 1.35], UP, IN, 'S') },
      { t: 0.8, r: k([0.1, 0.25, 1.4], UP, IN, 'S') },
    ],
  },
  live: {
    id: 'live',
    label: 'LIVE',
    keys: [
      { t: 0, r: k([0.35, -0.4, 1.1], UP, BACK, 'L'), l: k([-0.35, -0.4, 1.1], UP, BACK, 'L') },
      { t: 0.8, r: k([0.35, 0.3, 1.1], UP, BACK, 'L'), l: k([-0.35, 0.3, 1.1], UP, BACK, 'L') },
    ],
  },
  like: {
    id: 'like',
    label: 'LIKE',
    keys: [
      { t: 0, r: k([0.05, 0.0, 1.05], [-0.4, 0.6, 0.6], BACK, 'MIDDLE') },
      { t: 0.2, r: k([0.05, 0.0, 1.05], [-0.4, 0.6, 0.6], BACK, 'MIDDLE') },
      { t: 0.8, r: k([0.2, 0.05, 1.6], [-0.3, 0.5, 0.8], BACK, 'MIDDLE_SHUT') },
    ],
  },
  know: {
    id: 'know',
    label: 'KNOW',
    keys: [
      { t: 0, r: k([0.45, 1.55, 1.35], [-0.3, 1, 0], BACK, 'BENT') },
      { t: 0.25, r: k([0.45, 1.55, 1.25], [-0.3, 1, 0], BACK, 'BENT') },
      { t: 0.5, r: k([0.45, 1.55, 1.35], [-0.3, 1, 0], BACK, 'BENT') },
      { t: 0.75, r: k([0.45, 1.55, 1.25], [-0.3, 1, 0], BACK, 'BENT') },
    ],
  },
  dontknow: {
    id: 'dontknow',
    label: "DON'T KNOW",
    keys: [
      { t: 0, r: k([0.45, 1.55, 1.25], [-0.3, 1, 0], BACK, 'FLAT') },
      { t: 0.3, r: k([0.45, 1.55, 1.25], [-0.3, 1, 0], BACK, 'FLAT') },
      { t: 0.9, r: k([0.95, 1.2, 1.6], [0.4, 1, 0.2], FWD, 'FLAT') },
    ],
  },
  think: {
    id: 'think',
    label: 'THINK',
    keys: [
      { t: 0, r: k([0.45, 1.6, 1.5], UP, IN, 'POINT') },
      { t: 0.35, r: k([0.45, 1.6, 1.3], [-0.3, 0.5, -0.8], IN, 'POINT') },
      { t: 0.9, r: k([0.45, 1.6, 1.3], [-0.3, 0.5, -0.8], IN, 'POINT') },
    ],
  },
  feel: {
    id: 'feel',
    label: 'FEEL',
    keys: [
      { t: 0, r: k([0.05, -0.3, 1.0], [-1, 0.4, 0], BACK, 'MIDDLE') },
      { t: 0.7, r: k([0.05, 0.25, 1.05], [-1, 0.4, 0], BACK, 'MIDDLE') },
    ],
  },
  forget: {
    id: 'forget',
    label: 'FORGET',
    keys: [
      { t: 0, r: k([-0.15, 1.6, 1.3], IN, BACK, 'FLAT') },
      { t: 0.7, r: k([0.65, 1.55, 1.3], IN, BACK, 'FLAT') },
      { t: 1.0, r: k([0.85, 1.5, 1.4], UP, IN, 'A') },
    ],
  },
  slow: {
    id: 'slow',
    label: 'SLOW',
    keys: [
      { t: 0, l: k([-0.1, -0.25, 1.5], [1, 0, 0.3], DOWN, 'FLAT'), r: k([0.25, -0.15, 1.55], [-1, 0, 0.3], DOWN, 'FLAT') },
      { t: 1.1, r: k([-0.45, -0.1, 1.55], [-1, 0, 0.3], DOWN, 'FLAT') },
    ],
  },
  with: {
    id: 'with',
    label: 'WITH',
    keys: [
      { t: 0, r: k([0.55, 0.0, 1.6], UP, IN, 'A'), l: k([-0.55, 0.0, 1.6], UP, OUT, 'A') },
      { t: 0.6, r: k([0.12, 0.0, 1.6], UP, IN, 'A'), l: k([-0.12, 0.0, 1.6], UP, OUT, 'A') },
    ],
  },
  car: {
    id: 'car',
    label: 'CAR',
    keys: [
      { t: 0, r: k([0.5, 0.2, 1.6], UP, IN, 'S'), l: k([-0.5, 0.0, 1.6], UP, OUT, 'S') },
      { t: 0.4, r: k([0.5, 0.0, 1.6], UP, IN, 'S'), l: k([-0.5, 0.2, 1.6], UP, OUT, 'S') },
      { t: 0.8, r: k([0.5, 0.2, 1.6], UP, IN, 'S'), l: k([-0.5, 0.0, 1.6], UP, OUT, 'S') },
      { t: 1.2, r: k([0.5, 0.0, 1.6], UP, IN, 'S'), l: k([-0.5, 0.2, 1.6], UP, OUT, 'S') },
    ],
  },
  phone: {
    id: 'phone',
    label: 'PHONE',
    keys: [
      { t: 0, r: k([0.8, 0.9, 1.3], UP, IN, 'Y') },
      { t: 0.5, r: k([0.65, 1.15, 1.1], UP, IN, 'Y') },
      { t: 1.0, r: k([0.65, 1.15, 1.1], UP, IN, 'Y') },
    ],
  },
  book: {
    id: 'book',
    label: 'BOOK',
    keys: [
      { t: 0, r: k([0.08, 0.0, 1.6], [0, 0.6, 1], IN, 'FLAT'), l: k([-0.08, 0.0, 1.6], [0, 0.6, 1], OUT, 'FLAT') },
      { t: 0.3, r: k([0.08, 0.0, 1.6], [0, 0.6, 1], IN, 'FLAT'), l: k([-0.08, 0.0, 1.6], [0, 0.6, 1], OUT, 'FLAT') },
      { t: 0.9, r: k([0.45, 0.0, 1.6], [0, 0.6, 1], UP, 'FLAT'), l: k([-0.45, 0.0, 1.6], [0, 0.6, 1], UP, 'FLAT') },
    ],
  },
  read: {
    id: 'read',
    label: 'READ',
    keys: [
      { t: 0, l: k([-0.2, 0.15, 1.5], UP, [0.6, 0, 0.8], 'FLAT'), r: k([0.25, 0.55, 1.75], DOWN, DOWN, 'V') },
      { t: 0.5, r: k([0.25, 0.0, 1.75], DOWN, DOWN, 'V') },
      { t: 1.0, r: k([0.25, 0.55, 1.75], DOWN, DOWN, 'V') },
    ],
  },
  write: {
    id: 'write',
    label: 'WRITE',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.3, -0.05, 1.5], DOWN, IN, 'PINCH') },
      { t: 0.5, r: k([0.05, -0.1, 1.55], DOWN, IN, 'PINCH') },
      { t: 1.0, r: k([-0.3, -0.05, 1.5], DOWN, IN, 'PINCH') },
    ],
  },
  teach: {
    id: 'teach',
    label: 'TEACH',
    keys: [
      { t: 0, r: k([0.55, 1.4, 1.3], FWD, DOWN, 'FLAT_O'), l: k([-0.55, 1.4, 1.3], FWD, DOWN, 'FLAT_O') },
      { t: 0.35, r: k([0.55, 1.35, 1.75], FWD, DOWN, 'FLAT_O'), l: k([-0.55, 1.35, 1.75], FWD, DOWN, 'FLAT_O') },
      { t: 0.6, r: k([0.55, 1.4, 1.3], FWD, DOWN, 'FLAT_O'), l: k([-0.55, 1.4, 1.3], FWD, DOWN, 'FLAT_O') },
      { t: 0.95, r: k([0.55, 1.35, 1.75], FWD, DOWN, 'FLAT_O'), l: k([-0.55, 1.35, 1.75], FWD, DOWN, 'FLAT_O') },
    ],
  },
  day: {
    id: 'day',
    label: 'DAY',
    keys: [
      { t: 0, l: k([-0.1, -0.2, 1.5], OUT, DOWN, 'FLAT'), r: k([0.55, 0.6, 1.55], UP, FWD, 'POINT') },
      { t: 0.9, r: k([-0.25, 0.0, 1.55], [-1, 0.1, 0], FWD, 'POINT') },
    ],
  },
  yesterday: {
    id: 'yesterday',
    label: 'YESTERDAY',
    keys: [
      { t: 0, r: k([0.35, 0.85, 1.35], UP, IN, 'Y') },
      { t: 0.25, r: k([0.35, 0.85, 1.35], UP, IN, 'Y') },
      { t: 0.85, r: k([0.65, 1.1, 1.0], UP, IN, 'Y') },
    ],
  },
  money: {
    id: 'money',
    label: 'MONEY',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.15, 0.25, 1.5], [-0.3, 0, 1], DOWN, 'FLAT_O') },
      { t: 0.25, r: k([-0.15, -0.15, 1.5], [-0.3, 0, 1], DOWN, 'FLAT_O') },
      { t: 0.5, r: k([-0.15, 0.25, 1.5], [-0.3, 0, 1], DOWN, 'FLAT_O') },
      { t: 0.75, r: k([-0.15, -0.15, 1.5], [-0.3, 0, 1], DOWN, 'FLAT_O') },
    ],
  },
  cold: {
    id: 'cold',
    label: 'COLD',
    keys: [
      { t: 0, r: k([0.35, 0.2, 1.45], UP, IN, 'S'), l: k([-0.35, 0.2, 1.45], UP, OUT, 'S') },
      { t: 0.2, r: k([0.25, 0.2, 1.45], UP, IN, 'S'), l: k([-0.45, 0.2, 1.45], UP, OUT, 'S') },
      { t: 0.4, r: k([0.45, 0.2, 1.45], UP, IN, 'S'), l: k([-0.25, 0.2, 1.45], UP, OUT, 'S') },
      { t: 0.6, r: k([0.25, 0.2, 1.45], UP, IN, 'S'), l: k([-0.45, 0.2, 1.45], UP, OUT, 'S') },
      { t: 0.8, r: k([0.45, 0.2, 1.45], UP, IN, 'S'), l: k([-0.25, 0.2, 1.45], UP, OUT, 'S') },
    ],
  },
  hot: {
    id: 'hot',
    label: 'HOT',
    keys: [
      { t: 0, r: k([0.1, 0.8, 1.45], BACK, DOWN, 'CLAW') },
      { t: 0.25, r: k([0.1, 0.8, 1.45], BACK, DOWN, 'CLAW') },
      { t: 0.75, r: k([0.7, 0.5, 1.7], [0.6, -0.3, 0.5], DOWN, 'CLAW') },
    ],
  },
  cat: {
    id: 'cat',
    label: 'CAT',
    keys: [
      { t: 0, r: k([0.4, 0.9, 1.3], UP, FWD, 'F') },
      { t: 0.5, r: k([0.8, 0.9, 1.4], UP, FWD, 'F') },
      { t: 0.7, r: k([0.4, 0.9, 1.3], UP, FWD, 'F') },
      { t: 1.2, r: k([0.8, 0.9, 1.4], UP, FWD, 'F') },
    ],
  },
  baby: {
    id: 'baby',
    label: 'BABY',
    keys: [
      { t: 0, r: k([0.35, -0.4, 1.4], IN, UP, 'FLAT'), l: k([-0.15, -0.3, 1.25], OUT, UP, 'FLAT') },
      { t: 0.4, r: k([0.4, -0.25, 1.4], IN, UP, 'FLAT'), l: k([-0.2, -0.45, 1.25], OUT, UP, 'FLAT') },
      { t: 0.8, r: k([0.3, -0.45, 1.4], IN, UP, 'FLAT'), l: k([-0.1, -0.25, 1.25], OUT, UP, 'FLAT') },
      { t: 1.2, r: k([0.4, -0.25, 1.4], IN, UP, 'FLAT'), l: k([-0.2, -0.45, 1.25], OUT, UP, 'FLAT') },
    ],
  },
  boy: {
    id: 'boy',
    label: 'BOY',
    keys: [
      { t: 0, r: k([0.45, 1.7, 1.3], FWD, DOWN, 'C') },
      { t: 0.3, r: k([0.45, 1.7, 1.3], FWD, DOWN, 'FLAT_O') },
      { t: 0.55, r: k([0.45, 1.7, 1.3], FWD, DOWN, 'C') },
      { t: 0.85, r: k([0.45, 1.7, 1.3], FWD, DOWN, 'FLAT_O') },
    ],
  },
  girl: {
    id: 'girl',
    label: 'GIRL',
    keys: [
      { t: 0, r: k([0.5, 1.0, 1.25], UP, IN, 'A') },
      { t: 0.7, r: k([0.25, 0.8, 1.3], UP, IN, 'A') },
    ],
  },
  house: {
    id: 'house',
    label: 'HOUSE',
    keys: [
      { t: 0, r: k([0.12, 0.7, 1.6], [-0.7, 1, 0], [-0.7, -0.5, 0], 'FLAT'), l: k([-0.12, 0.7, 1.6], [0.7, 1, 0], [0.7, -0.5, 0], 'FLAT') },
      { t: 0.5, r: k([0.55, 0.3, 1.6], [-0.7, 1, 0], [-0.7, -0.5, 0], 'FLAT'), l: k([-0.55, 0.3, 1.6], [0.7, 1, 0], [0.7, -0.5, 0], 'FLAT') },
      { t: 1.0, r: k([0.55, -0.3, 1.6], UP, IN, 'FLAT'), l: k([-0.55, -0.3, 1.6], UP, OUT, 'FLAT') },
    ],
  },
  doctor: {
    id: 'doctor',
    label: 'DOCTOR',
    keys: [
      { t: 0, l: k([-0.3, -0.2, 1.5], OUT, UP, 'FLAT'), r: k([-0.62, 0.1, 1.5], DOWN, DOWN, 'D') },
      { t: 0.25, r: k([-0.62, -0.05, 1.5], DOWN, DOWN, 'D') },
      { t: 0.5, r: k([-0.62, 0.1, 1.5], DOWN, DOWN, 'D') },
      { t: 0.75, r: k([-0.62, -0.05, 1.5], DOWN, DOWN, 'D') },
    ],
  },
  hurt: {
    id: 'hurt',
    label: 'HURT',
    keys: [
      { t: 0, r: k([0.35, 0.1, 1.6], IN, BACK, 'POINT'), l: k([-0.35, 0.1, 1.6], OUT, BACK, 'POINT') },
      { t: 0.4, r: k([0.15, 0.1, 1.6], [-1, 0.3, 0], [0, -0.3, -1], 'POINT'), l: k([-0.15, 0.1, 1.6], [1, -0.3, 0], [0, 0.3, -1], 'POINT') },
      { t: 0.8, r: k([0.15, 0.1, 1.6], IN, BACK, 'POINT'), l: k([-0.15, 0.1, 1.6], OUT, BACK, 'POINT') },
    ],
  },
  question: {
    id: 'question',
    label: 'QUESTION',
    keys: [
      { t: 0, r: k([0.5, 0.75, 1.6], UP, FWD, 'POINT') },
      { t: 0.3, r: k([0.75, 0.65, 1.6], [0.5, 1, 0], FWD, 'POINT') },
      { t: 0.6, r: k([0.65, 0.35, 1.6], DOWN, FWD, 'X') },
      { t: 0.9, r: k([0.65, 0.05, 1.7], [0, -0.4, 1], DOWN, 'X') },
    ],
  },
  maybe: {
    id: 'maybe',
    label: 'MAYBE',
    keys: [
      { t: 0, r: k([0.6, 0.0, 1.55], FWD, UP, 'FLAT'), l: k([-0.6, 0.2, 1.55], FWD, UP, 'FLAT') },
      { t: 0.4, r: k([0.6, 0.2, 1.55], FWD, UP, 'FLAT'), l: k([-0.6, 0.0, 1.55], FWD, UP, 'FLAT') },
      { t: 0.8, r: k([0.6, 0.0, 1.55], FWD, UP, 'FLAT'), l: k([-0.6, 0.2, 1.55], FWD, UP, 'FLAT') },
      { t: 1.2, r: k([0.6, 0.2, 1.55], FWD, UP, 'FLAT'), l: k([-0.6, 0.0, 1.55], FWD, UP, 'FLAT') },
    ],
  },
  true: {
    id: 'true',
    label: 'TRUE',
    keys: [
      { t: 0, r: k([0.15, 0.8, 1.4], UP, IN, 'POINT') },
      { t: 0.25, r: k([0.15, 0.8, 1.4], UP, IN, 'POINT') },
      { t: 0.8, r: k([0.25, 0.55, 2.0], [0, 0.6, 1], IN, 'POINT') },
    ],
  },
  sleep: {
    id: 'sleep',
    label: 'SLEEP',
    keys: [
      { t: 0, r: k([0.15, 1.3, 1.5], UP, BACK, 'OPEN') },
      { t: 0.3, r: k([0.15, 1.3, 1.5], UP, BACK, 'OPEN') },
      { t: 1.0, r: k([0.15, 0.75, 1.45], UP, BACK, 'FLAT_O') },
    ],
  },
  play: {
    id: 'play',
    label: 'PLAY',
    keys: [
      { t: 0, r: k([0.6, 0.1, 1.6], UP, BACK, 'Y'), l: k([-0.6, 0.1, 1.6], UP, BACK, 'Y') },
      { t: 0.25, r: k([0.6, 0.1, 1.6], [0.5, 1, 0], BACK, 'Y'), l: k([-0.6, 0.1, 1.6], [-0.5, 1, 0], BACK, 'Y') },
      { t: 0.5, r: k([0.6, 0.1, 1.6], [-0.3, 1, 0], BACK, 'Y'), l: k([-0.6, 0.1, 1.6], [0.3, 1, 0], BACK, 'Y') },
      { t: 0.75, r: k([0.6, 0.1, 1.6], [0.5, 1, 0], BACK, 'Y'), l: k([-0.6, 0.1, 1.6], [-0.5, 1, 0], BACK, 'Y') },
    ],
  },
  music: {
    id: 'music',
    label: 'MUSIC',
    keys: [
      { t: 0, l: k([-0.2, 0.0, 1.4], OUT, UP, 'FLAT'), r: k([-0.35, 0.3, 1.55], IN, BACK, 'FLAT') },
      { t: 0.5, r: k([0.35, 0.25, 1.55], IN, BACK, 'FLAT') },
      { t: 1.0, r: k([-0.35, 0.3, 1.55], IN, BACK, 'FLAT') },
    ],
  },
  // ---- Fourth batch: people, doing, things and time ----
  man: {
    id: 'man',
    label: 'MAN',
    keys: [
      { t: 0, r: k([0.45, 1.6, 1.35], UP, IN, 'OPEN') },
      { t: 0.25, r: k([0.45, 1.6, 1.35], UP, IN, 'OPEN') },
      { t: 0.85, r: k([0.15, 0.0, 1.05], UP, IN, 'OPEN') },
    ],
  },
  woman: {
    id: 'woman',
    label: 'WOMAN',
    keys: [
      { t: 0, r: k([0.35, 0.85, 1.35], UP, IN, 'OPEN') },
      { t: 0.25, r: k([0.35, 0.85, 1.35], UP, IN, 'OPEN') },
      { t: 0.85, r: k([0.15, 0.0, 1.05], UP, IN, 'OPEN') },
    ],
  },
  brother: {
    id: 'brother',
    label: 'BROTHER',
    keys: [
      { t: 0, l: k([-0.1, -0.05, 1.55], FWD, OUT, 'L'), r: k([0.45, 1.6, 1.35], [-0.4, 1, 0], IN, 'A') },
      { t: 0.25, r: k([0.45, 1.6, 1.35], [-0.4, 1, 0], IN, 'A') },
      { t: 0.9, r: k([0.1, 0.1, 1.55], FWD, IN, 'L') },
    ],
  },
  sister: {
    id: 'sister',
    label: 'SISTER',
    keys: [
      { t: 0, l: k([-0.1, -0.05, 1.55], FWD, OUT, 'L'), r: k([0.35, 0.85, 1.35], [-0.4, 1, 0], IN, 'L') },
      { t: 0.25, r: k([0.35, 0.85, 1.35], [-0.4, 1, 0], IN, 'L') },
      { t: 0.9, r: k([0.1, 0.1, 1.55], FWD, IN, 'L') },
    ],
  },
  angry: {
    id: 'angry',
    label: 'ANGRY',
    keys: [
      { t: 0, r: k([0.3, 0.0, 1.25], UP, BACK, 'CLAW'), l: k([-0.3, 0.0, 1.25], UP, BACK, 'CLAW') },
      { t: 0.25, r: k([0.3, 0.0, 1.25], UP, BACK, 'CLAW'), l: k([-0.3, 0.0, 1.25], UP, BACK, 'CLAW') },
      { t: 0.8, r: k([0.45, 0.7, 1.45], UP, BACK, 'CLAW'), l: k([-0.45, 0.7, 1.45], UP, BACK, 'CLAW') },
    ],
  },
  scared: {
    id: 'scared',
    label: 'SCARED',
    keys: [
      { t: 0, r: k([0.7, 0.1, 1.5], UP, BACK, 'S'), l: k([-0.7, 0.1, 1.5], UP, BACK, 'S') },
      { t: 0.5, r: k([0.25, 0.05, 1.25], [-0.6, 1, 0], BACK, 'OPEN'), l: k([-0.25, 0.05, 1.25], [0.6, 1, 0], BACK, 'OPEN') },
      { t: 0.9, r: k([0.25, 0.05, 1.25], [-0.6, 1, 0], BACK, 'OPEN'), l: k([-0.25, 0.05, 1.25], [0.6, 1, 0], BACK, 'OPEN') },
    ],
  },
  walk: {
    id: 'walk',
    label: 'WALK',
    keys: [
      { t: 0, r: k([0.4, -0.1, 1.55], FWD, DOWN, 'FLAT'), l: k([-0.4, -0.25, 1.55], FWD, DOWN, 'FLAT') },
      { t: 0.35, r: k([0.4, -0.25, 1.65], FWD, DOWN, 'FLAT'), l: k([-0.4, -0.1, 1.65], FWD, DOWN, 'FLAT') },
      { t: 0.7, r: k([0.4, -0.1, 1.75], FWD, DOWN, 'FLAT'), l: k([-0.4, -0.25, 1.75], FWD, DOWN, 'FLAT') },
      { t: 1.05, r: k([0.4, -0.25, 1.85], FWD, DOWN, 'FLAT'), l: k([-0.4, -0.1, 1.85], FWD, DOWN, 'FLAT') },
    ],
  },
  sit: {
    id: 'sit',
    label: 'SIT',
    keys: [
      { t: 0, l: k([-0.1, -0.1, 1.5], [0.4, 0, 1], DOWN, 'U'), r: k([0.05, 0.25, 1.55], [-0.4, 0, 1], DOWN, 'U') },
      { t: 0.6, r: k([0.0, 0.0, 1.55], [-0.4, -0.3, 1], DOWN, 'U') },
      { t: 1.0, r: k([0.0, 0.0, 1.55], [-0.4, -0.3, 1], DOWN, 'U') },
    ],
  },
  stand: {
    id: 'stand',
    label: 'STAND',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.15, 0.4, 1.5], DOWN, BACK, 'V') },
      { t: 0.6, r: k([-0.15, 0.02, 1.5], DOWN, BACK, 'V') },
      { t: 1.0, r: k([-0.15, 0.02, 1.5], DOWN, BACK, 'V') },
    ],
  },
  look: {
    id: 'look',
    label: 'LOOK',
    keys: [
      { t: 0, r: k([0.35, 1.15, 1.45], [-0.2, 0.7, 0.7], DOWN, 'V') },
      { t: 0.25, r: k([0.35, 1.15, 1.45], [-0.2, 0.7, 0.7], DOWN, 'V') },
      { t: 0.85, r: k([0.4, 1.0, 2.0], FWD, DOWN, 'V') },
    ],
  },
  talk: {
    id: 'talk',
    label: 'TALK',
    keys: [
      { t: 0, r: k([0.1, 0.72, 1.45], UP, IN, 'FOUR') },
      { t: 0.25, r: k([0.1, 0.72, 1.75], UP, IN, 'FOUR') },
      { t: 0.5, r: k([0.1, 0.72, 1.45], UP, IN, 'FOUR') },
      { t: 0.75, r: k([0.1, 0.72, 1.75], UP, IN, 'FOUR') },
    ],
  },
  hear: {
    id: 'hear',
    label: 'HEAR',
    keys: [
      { t: 0, r: k([0.95, 1.25, 1.25], [-0.6, 0.3, -0.6], DOWN, 'POINT') },
      { t: 0.3, r: k([0.9, 1.25, 1.05], [-0.6, 0.3, -0.6], DOWN, 'POINT') },
      { t: 0.6, r: k([0.95, 1.25, 1.25], [-0.6, 0.3, -0.6], DOWN, 'POINT') },
      { t: 0.9, r: k([0.9, 1.25, 1.05], [-0.6, 0.3, -0.6], DOWN, 'POINT') },
    ],
  },
  open: {
    id: 'open',
    label: 'OPEN',
    keys: [
      { t: 0, r: k([0.1, 0.2, 1.6], UP, FWD, 'FLAT'), l: k([-0.1, 0.2, 1.6], UP, FWD, 'FLAT') },
      { t: 0.25, r: k([0.1, 0.2, 1.6], UP, FWD, 'FLAT'), l: k([-0.1, 0.2, 1.6], UP, FWD, 'FLAT') },
      { t: 0.85, r: k([0.6, 0.2, 1.55], UP, [-0.6, 0, 0.8], 'FLAT'), l: k([-0.6, 0.2, 1.55], UP, [0.6, 0, 0.8], 'FLAT') },
    ],
  },
  close: {
    id: 'close',
    label: 'CLOSE',
    keys: [
      { t: 0, r: k([0.6, 0.2, 1.55], UP, [-0.6, 0, 0.8], 'FLAT'), l: k([-0.6, 0.2, 1.55], UP, [0.6, 0, 0.8], 'FLAT') },
      { t: 0.25, r: k([0.6, 0.2, 1.55], UP, [-0.6, 0, 0.8], 'FLAT'), l: k([-0.6, 0.2, 1.55], UP, [0.6, 0, 0.8], 'FLAT') },
      { t: 0.85, r: k([0.1, 0.2, 1.6], UP, FWD, 'FLAT'), l: k([-0.1, 0.2, 1.6], UP, FWD, 'FLAT') },
    ],
  },
  give: {
    id: 'give',
    label: 'GIVE',
    keys: [
      { t: 0, r: k([0.35, 0.1, 1.25], [0, 0.5, 1], UP, 'FLAT_O'), l: k([-0.35, 0.1, 1.25], [0, 0.5, 1], UP, 'FLAT_O') },
      { t: 0.25, r: k([0.35, 0.1, 1.25], [0, 0.5, 1], UP, 'FLAT_O'), l: k([-0.35, 0.1, 1.25], [0, 0.5, 1], UP, 'FLAT_O') },
      { t: 0.85, r: k([0.4, 0.05, 2.0], FWD, UP, 'FLAT_O'), l: k([-0.4, 0.05, 2.0], FWD, UP, 'FLAT_O') },
    ],
  },
  buy: {
    id: 'buy',
    label: 'BUY',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.15, -0.1, 1.5], [-0.3, -0.3, 1], DOWN, 'FLAT_O') },
      { t: 0.25, r: k([-0.15, -0.1, 1.5], [-0.3, -0.3, 1], DOWN, 'FLAT_O') },
      { t: 0.85, r: k([0.15, 0.1, 2.0], [0, 0.2, 1], DOWN, 'FLAT_O') },
    ],
  },
  wash: {
    id: 'wash',
    label: 'WASH',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.05, -0.05, 1.45], UP, DOWN, 'A') },
      { t: 0.25, r: k([-0.25, -0.05, 1.55], UP, DOWN, 'A') },
      { t: 0.5, r: k([-0.05, -0.05, 1.45], UP, DOWN, 'A') },
      { t: 0.75, r: k([-0.25, -0.05, 1.55], UP, DOWN, 'A') },
      { t: 1.0, r: k([-0.05, -0.05, 1.45], UP, DOWN, 'A') },
    ],
  },
  cook: {
    id: 'cook',
    label: 'COOK',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.15, 0.0, 1.5], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 0.35, r: k([-0.15, 0.05, 1.5], [-0.6, 0, 1], UP, 'FLAT') },
      { t: 0.7, r: k([-0.15, 0.0, 1.5], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 1.05, r: k([-0.15, 0.05, 1.5], [-0.6, 0, 1], UP, 'FLAT') },
    ],
  },
  dog: {
    id: 'dog',
    label: 'DOG',
    keys: [
      { t: 0, r: k([0.75, -0.45, 1.25], DOWN, IN, 'FLAT') },
      { t: 0.25, r: k([0.8, -0.65, 1.2], DOWN, IN, 'FLAT') },
      { t: 0.5, r: k([0.75, -0.45, 1.25], DOWN, IN, 'FLAT') },
      { t: 0.75, r: k([0.8, -0.65, 1.2], DOWN, IN, 'FLAT') },
    ],
  },
  milk: {
    id: 'milk',
    label: 'MILK',
    keys: [
      { t: 0, r: k([0.6, 0.15, 1.6], UP, IN, 'C') },
      { t: 0.25, r: k([0.6, 0.12, 1.6], UP, IN, 'S') },
      { t: 0.5, r: k([0.6, 0.15, 1.6], UP, IN, 'C') },
      { t: 0.75, r: k([0.6, 0.12, 1.6], UP, IN, 'S') },
    ],
  },
  coffee: {
    id: 'coffee',
    label: 'COFFEE',
    keys: [
      { t: 0, l: k([-0.1, -0.2, 1.55], [0.3, 1, 0], OUT, 'S'), r: k([-0.05, 0.05, 1.6], [-0.3, 1, 0], IN, 'S') },
      { t: 0.3, r: k([0.05, 0.05, 1.65], [-0.3, 1, 0], IN, 'S') },
      { t: 0.6, r: k([-0.05, 0.05, 1.7], [-0.3, 1, 0], IN, 'S') },
      { t: 0.9, r: k([-0.15, 0.05, 1.65], [-0.3, 1, 0], IN, 'S') },
      { t: 1.2, r: k([-0.05, 0.05, 1.6], [-0.3, 1, 0], IN, 'S') },
    ],
  },
  bed: {
    id: 'bed',
    label: 'BED',
    keys: [
      { t: 0, r: k([0.75, 0.95, 1.3], [-0.2, 1, 0], IN, 'FLAT') },
      { t: 0.5, r: k([0.5, 0.95, 1.1], [-0.35, 1, -0.2], IN, 'FLAT') },
      { t: 1.1, r: k([0.5, 0.95, 1.1], [-0.35, 1, -0.2], IN, 'FLAT') },
    ],
  },
  door: {
    id: 'door',
    label: 'DOOR',
    keys: [
      { t: 0, l: k([-0.12, 0.2, 1.6], UP, FWD, 'FLAT'), r: k([0.12, 0.2, 1.6], UP, FWD, 'FLAT') },
      { t: 0.35, r: k([0.5, 0.2, 1.4], UP, [-0.8, 0, 0.5], 'FLAT') },
      { t: 0.7, r: k([0.12, 0.2, 1.6], UP, FWD, 'FLAT') },
      { t: 1.05, r: k([0.5, 0.2, 1.4], UP, [-0.8, 0, 0.5], 'FLAT') },
    ],
  },
  week: {
    id: 'week',
    label: 'WEEK',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([0.15, -0.1, 1.4], IN, DOWN, 'POINT') },
      { t: 0.25, r: k([0.15, -0.1, 1.4], IN, DOWN, 'POINT') },
      { t: 0.85, r: k([-0.45, -0.1, 1.6], IN, DOWN, 'POINT') },
    ],
  },
  year: {
    id: 'year',
    label: 'YEAR',
    keys: [
      { t: 0, l: k([-0.1, -0.1, 1.55], [0.3, 1, 0], OUT, 'S'), r: k([0.0, 0.2, 1.6], [-0.3, 1, 0], IN, 'S') },
      { t: 0.35, r: k([0.15, -0.1, 1.85], [-0.3, 1, 0], IN, 'S') },
      { t: 0.7, r: k([0.0, -0.35, 1.6], [-0.3, 1, 0], IN, 'S') },
      { t: 1.05, r: k([-0.1, -0.05, 1.35], [-0.3, 1, 0], IN, 'S') },
      { t: 1.4, r: k([0.0, 0.05, 1.6], [-0.3, 1, 0], IN, 'S') },
    ],
  },
  afternoon: {
    id: 'afternoon',
    label: 'AFTERNOON',
    keys: [
      { t: 0, l: k([0.1, -0.4, 1.35], [1, 0.05, 0.2], DOWN, 'FLAT'), r: k([0.35, 0.35, 1.85], [0, 0.6, 1], DOWN, 'FLAT') },
      { t: 0.4, r: k([0.35, 0.15, 1.95], [0, 0.35, 1], DOWN, 'FLAT') },
      { t: 0.8, r: k([0.35, 0.35, 1.85], [0, 0.6, 1], DOWN, 'FLAT') },
    ],
  },
  always: {
    id: 'always',
    label: 'ALWAYS',
    keys: [
      { t: 0, r: k([0.6, 0.55, 1.6], [0, 0.4, 1], DOWN, 'POINT') },
      { t: 0.3, r: k([0.8, 0.35, 1.65], [0, 0.4, 1], DOWN, 'POINT') },
      { t: 0.6, r: k([0.6, 0.15, 1.7], [0, 0.4, 1], DOWN, 'POINT') },
      { t: 0.9, r: k([0.4, 0.35, 1.65], [0, 0.4, 1], DOWN, 'POINT') },
      { t: 1.2, r: k([0.6, 0.55, 1.6], [0, 0.4, 1], DOWN, 'POINT') },
    ],
  },
  never: {
    id: 'never',
    label: 'NEVER',
    keys: [
      { t: 0, r: k([0.45, 0.7, 1.55], UP, IN, 'FLAT') },
      { t: 0.3, r: k([0.75, 0.45, 1.6], UP, IN, 'FLAT') },
      { t: 0.6, r: k([0.45, 0.25, 1.6], UP, IN, 'FLAT') },
      { t: 1.0, r: k([0.8, -0.15, 1.65], [0.4, 0.8, 0], IN, 'FLAT') },
    ],
  },
  same: {
    id: 'same',
    label: 'SAME',
    keys: [
      { t: 0, r: k([0.3, 0.1, 1.6], FWD, DOWN, 'Y') },
      { t: 0.3, r: k([0.75, 0.1, 1.6], FWD, DOWN, 'Y') },
      { t: 0.6, r: k([0.3, 0.1, 1.6], FWD, DOWN, 'Y') },
      { t: 0.9, r: k([0.75, 0.1, 1.6], FWD, DOWN, 'Y') },
    ],
  },
  different: {
    id: 'different',
    label: 'DIFFERENT',
    keys: [
      { t: 0, r: k([-0.05, 0.15, 1.65], UP, FWD, 'POINT'), l: k([0.05, 0.15, 1.6], UP, FWD, 'POINT') },
      { t: 0.25, r: k([-0.05, 0.15, 1.65], UP, FWD, 'POINT'), l: k([0.05, 0.15, 1.6], UP, FWD, 'POINT') },
      { t: 0.85, r: k([0.75, 0.05, 1.6], [0.4, 0.8, 0.3], FWD, 'POINT'), l: k([-0.75, 0.05, 1.6], [-0.4, 0.8, 0.3], FWD, 'POINT') },
    ],
  },
  // ---- Fifth batch: describing, doing, places, food and feelings ----
  bad: {
    id: 'bad',
    label: 'BAD',
    keys: [
      { t: 0, r: k(CHIN, UP, BACK, 'FLAT') },
      { t: 0.25, r: k(CHIN, UP, BACK, 'FLAT') },
      { t: 0.85, r: k([0.3, 0.2, 1.6], [0, -0.3, 1], DOWN, 'FLAT') },
    ],
  },
  big: {
    id: 'big',
    label: 'BIG',
    keys: [
      { t: 0, r: k([0.3, 0.1, 1.6], FWD, IN, 'HOOK_L'), l: k([-0.3, 0.1, 1.6], FWD, OUT, 'HOOK_L') },
      { t: 0.8, r: k([1.0, 0.1, 1.55], FWD, IN, 'HOOK_L'), l: k([-1.0, 0.1, 1.55], FWD, OUT, 'HOOK_L') },
    ],
  },
  small: {
    id: 'small',
    label: 'SMALL',
    keys: [
      { t: 0, r: k([0.5, 0.1, 1.6], FWD, IN, 'FLAT'), l: k([-0.5, 0.1, 1.6], FWD, OUT, 'FLAT') },
      { t: 0.7, r: k([0.15, 0.1, 1.6], FWD, IN, 'FLAT'), l: k([-0.15, 0.1, 1.6], FWD, OUT, 'FLAT') },
    ],
  },
  beautiful: {
    id: 'beautiful',
    label: 'BEAUTIFUL',
    keys: [
      { t: 0, r: k([0.35, 1.3, 1.6], UP, BACK, 'OPEN') },
      { t: 0.3, r: k([-0.1, 1.15, 1.6], UP, BACK, 'OPEN') },
      { t: 0.6, r: k([0.0, 0.85, 1.6], UP, BACK, 'OPEN') },
      { t: 1.0, r: k([0.3, 0.9, 1.6], UP, BACK, 'O') },
    ],
  },
  easy: {
    id: 'easy',
    label: 'EASY',
    keys: [
      { t: 0, l: k([-0.15, -0.15, 1.5], [0.6, 0.4, 0.8], UP, 'BENT'), r: k([0.0, -0.25, 1.55], [-0.6, 0.4, 0.8], UP, 'BENT') },
      { t: 0.3, r: k([0.0, 0.05, 1.6], [-0.6, 0.4, 0.8], UP, 'BENT') },
      { t: 0.6, r: k([0.0, -0.25, 1.55], [-0.6, 0.4, 0.8], UP, 'BENT') },
      { t: 0.9, r: k([0.0, 0.05, 1.6], [-0.6, 0.4, 0.8], UP, 'BENT') },
    ],
  },
  hard: {
    id: 'hard',
    label: 'HARD',
    keys: [
      { t: 0, l: k([-0.1, -0.15, 1.55], [1, 0, 0.3], DOWN, 'BENT_V'), r: k([0.1, 0.35, 1.55], [-1, 0, 0.3], DOWN, 'BENT_V') },
      { t: 0.35, r: k([0.0, -0.02, 1.55], [-1, 0, 0.3], DOWN, 'BENT_V') },
      { t: 0.8, r: k([0.0, -0.02, 1.55], [-1, 0, 0.3], DOWN, 'BENT_V') },
    ],
  },
  ready: {
    id: 'ready',
    label: 'READY',
    keys: [
      { t: 0, r: k([0.0, 0.0, 1.6], FWD, DOWN, 'R'), l: k([-0.6, 0.0, 1.6], FWD, DOWN, 'R') },
      { t: 0.8, r: k([0.8, 0.0, 1.6], FWD, DOWN, 'R'), l: k([0.2, 0.0, 1.6], FWD, DOWN, 'R') },
    ],
  },
  wrong: {
    id: 'wrong',
    label: 'WRONG',
    keys: [
      { t: 0, r: k([0.1, 0.75, 1.55], UP, BACK, 'Y') },
      { t: 0.35, r: k([0.1, 0.8, 1.35], UP, BACK, 'Y') },
      { t: 0.9, r: k([0.1, 0.8, 1.35], UP, BACK, 'Y') },
    ],
  },
  right: {
    id: 'right',
    label: 'RIGHT',
    keys: [
      { t: 0, l: k([-0.1, -0.1, 1.55], FWD, IN, 'POINT'), r: k([0.05, 0.3, 1.6], FWD, IN, 'POINT') },
      { t: 0.35, r: k([0.0, 0.02, 1.6], FWD, IN, 'POINT') },
      { t: 0.8, r: k([0.0, 0.02, 1.6], FWD, IN, 'POINT') },
    ],
  },
  run: {
    id: 'run',
    label: 'RUN',
    keys: [
      { t: 0, r: k([0.25, 0.0, 1.35], FWD, IN, 'L'), l: k([-0.1, -0.05, 1.25], FWD, IN, 'L') },
      { t: 0.25, r: k([0.25, 0.05, 1.7], FWD, IN, 'POINT'), l: k([-0.1, 0.0, 1.6], FWD, IN, 'POINT') },
      { t: 0.5, r: k([0.25, 0.0, 1.95], FWD, IN, 'L'), l: k([-0.1, -0.05, 1.85], FWD, IN, 'L') },
    ],
  },
  dance: {
    id: 'dance',
    label: 'DANCE',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.35, 0.15, 1.5], DOWN, BACK, 'V') },
      { t: 0.35, r: k([0.05, 0.15, 1.5], DOWN, BACK, 'V') },
      { t: 0.7, r: k([-0.35, 0.15, 1.5], DOWN, BACK, 'V') },
      { t: 1.05, r: k([0.05, 0.15, 1.5], DOWN, BACK, 'V') },
    ],
  },
  swim: {
    id: 'swim',
    label: 'SWIM',
    keys: [
      { t: 0, r: k([0.15, 0.0, 1.8], FWD, [0.5, -1, 0], 'FLAT'), l: k([-0.15, 0.0, 1.8], FWD, [-0.5, -1, 0], 'FLAT') },
      { t: 0.5, r: k([0.8, 0.0, 1.5], [0.6, 0, 0.6], [0.5, -1, 0], 'FLAT'), l: k([-0.8, 0.0, 1.5], [-0.6, 0, 0.6], [-0.5, -1, 0], 'FLAT') },
      { t: 0.8, r: k([0.15, 0.0, 1.8], FWD, [0.5, -1, 0], 'FLAT'), l: k([-0.15, 0.0, 1.8], FWD, [-0.5, -1, 0], 'FLAT') },
      { t: 1.3, r: k([0.8, 0.0, 1.5], [0.6, 0, 0.6], [0.5, -1, 0], 'FLAT'), l: k([-0.8, 0.0, 1.5], [-0.6, 0, 0.6], [-0.5, -1, 0], 'FLAT') },
    ],
  },
  try: {
    id: 'try',
    label: 'TRY',
    keys: [
      { t: 0, r: k([0.45, 0.3, 1.35], UP, IN, 'S'), l: k([-0.45, 0.3, 1.35], UP, OUT, 'S') },
      { t: 0.8, r: k([0.5, -0.1, 1.9], [0, 0.4, 1], IN, 'S'), l: k([-0.5, -0.1, 1.9], [0, 0.4, 1], OUT, 'S') },
    ],
  },
  make: {
    id: 'make',
    label: 'MAKE',
    keys: [
      { t: 0, l: k([-0.05, -0.15, 1.55], [0.3, 1, 0], OUT, 'S'), r: k([0.02, 0.1, 1.55], [-0.3, 1, 0], IN, 'S') },
      { t: 0.35, r: k([0.02, 0.1, 1.55], [-0.3, 1, 0], BACK, 'S') },
      { t: 0.7, r: k([0.02, 0.1, 1.55], [-0.3, 1, 0], IN, 'S') },
      { t: 1.05, r: k([0.02, 0.1, 1.55], [-0.3, 1, 0], BACK, 'S') },
    ],
  },
  start: {
    id: 'start',
    label: 'START',
    keys: [
      { t: 0, l: k([-0.1, 0.0, 1.5], [0.4, 1, 0], [0, 0, 1], 'OPEN'), r: k([0.15, 0.05, 1.65], IN, DOWN, 'POINT') },
      { t: 0.4, r: k([-0.05, 0.05, 1.6], IN, DOWN, 'POINT') },
      { t: 0.8, r: k([-0.05, 0.05, 1.6], IN, UP, 'POINT') },
    ],
  },
  store: {
    id: 'store',
    label: 'STORE',
    keys: [
      { t: 0, r: k([0.45, 0.1, 1.5], DOWN, BACK, 'FLAT_O'), l: k([-0.45, 0.1, 1.5], DOWN, BACK, 'FLAT_O') },
      { t: 0.3, r: k([0.5, 0.2, 1.75], [0, -0.3, 1], DOWN, 'FLAT_O'), l: k([-0.5, 0.2, 1.75], [0, -0.3, 1], DOWN, 'FLAT_O') },
      { t: 0.6, r: k([0.45, 0.1, 1.5], DOWN, BACK, 'FLAT_O'), l: k([-0.45, 0.1, 1.5], DOWN, BACK, 'FLAT_O') },
      { t: 0.9, r: k([0.5, 0.2, 1.75], [0, -0.3, 1], DOWN, 'FLAT_O'), l: k([-0.5, 0.2, 1.75], [0, -0.3, 1], DOWN, 'FLAT_O') },
    ],
  },
  hospital: {
    id: 'hospital',
    label: 'HOSPITAL',
    keys: [
      { t: 0, r: k([-0.85, 0.55, 1.15], DOWN, BACK, 'U') },
      { t: 0.4, r: k([-0.85, 0.2, 1.15], DOWN, BACK, 'U') },
      { t: 0.6, r: k([-0.65, 0.4, 1.2], IN, BACK, 'U') },
      { t: 1.0, r: k([-1.0, 0.4, 1.15], IN, BACK, 'U') },
    ],
  },
  computer: {
    id: 'computer',
    label: 'COMPUTER',
    keys: [
      { t: 0, l: k([-0.2, -0.2, 1.45], OUT, DOWN, 'FLAT'), r: k([-0.35, -0.05, 1.5], UP, OUT, 'C') },
      { t: 0.8, r: k([-0.7, 0.25, 1.3], UP, OUT, 'C') },
    ],
  },
  paper: {
    id: 'paper',
    label: 'PAPER',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([0.05, 0.1, 1.5], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 0.3, r: k([-0.15, -0.1, 1.5], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 0.6, r: k([0.05, 0.1, 1.5], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 0.9, r: k([-0.15, -0.1, 1.5], [-0.6, 0, 1], DOWN, 'FLAT') },
    ],
  },
  tea: {
    id: 'tea',
    label: 'TEA',
    keys: [
      { t: 0, l: k([-0.1, -0.2, 1.5], UP, IN, 'O'), r: k([-0.05, 0.05, 1.55], DOWN, IN, 'F') },
      { t: 0.3, r: k([0.05, 0.05, 1.6], DOWN, IN, 'F') },
      { t: 0.6, r: k([-0.05, 0.05, 1.65], DOWN, IN, 'F') },
      { t: 0.9, r: k([-0.15, 0.05, 1.6], DOWN, IN, 'F') },
      { t: 1.2, r: k([-0.05, 0.05, 1.55], DOWN, IN, 'F') },
    ],
  },
  bread: {
    id: 'bread',
    label: 'BREAD',
    keys: [
      { t: 0, l: k([-0.15, 0.0, 1.45], OUT, BACK, 'FLAT'), r: k([0.1, 0.25, 1.6], DOWN, IN, 'FLAT') },
      { t: 0.3, r: k([0.1, -0.15, 1.6], DOWN, IN, 'FLAT') },
      { t: 0.5, r: k([0.25, 0.25, 1.6], DOWN, IN, 'FLAT') },
      { t: 0.8, r: k([0.25, -0.15, 1.6], DOWN, IN, 'FLAT') },
    ],
  },
  apple: {
    id: 'apple',
    label: 'APPLE',
    keys: [
      { t: 0, r: k([0.45, 0.95, 1.3], [-0.3, 0.3, -1], DOWN, 'X') },
      { t: 0.3, r: k([0.45, 0.95, 1.3], [-0.3, 0.3, -1], BACK, 'X') },
      { t: 0.6, r: k([0.45, 0.95, 1.3], [-0.3, 0.3, -1], DOWN, 'X') },
      { t: 0.9, r: k([0.45, 0.95, 1.3], [-0.3, 0.3, -1], BACK, 'X') },
    ],
  },
  candy: {
    id: 'candy',
    label: 'CANDY',
    keys: [
      { t: 0, r: k([0.25, 0.85, 1.4], [-0.3, 0.3, -1], DOWN, 'POINT') },
      { t: 0.3, r: k([0.25, 0.85, 1.4], [-0.3, 0.3, -1], IN, 'POINT') },
      { t: 0.6, r: k([0.25, 0.85, 1.4], [-0.3, 0.3, -1], DOWN, 'POINT') },
      { t: 0.9, r: k([0.25, 0.85, 1.4], [-0.3, 0.3, -1], IN, 'POINT') },
    ],
  },
  month: {
    id: 'month',
    label: 'MONTH',
    keys: [
      { t: 0, l: k([-0.1, 0.1, 1.55], UP, FWD, 'POINT'), r: k([0.0, 0.45, 1.6], IN, BACK, 'POINT') },
      { t: 0.8, r: k([0.0, 0.0, 1.6], IN, BACK, 'POINT') },
    ],
  },
  late: {
    id: 'late',
    label: 'LATE',
    keys: [
      { t: 0, r: k([1.0, -0.4, 1.05], DOWN, BACK, 'FLAT') },
      { t: 0.3, r: k([1.0, -0.4, 0.85], DOWN, BACK, 'FLAT') },
      { t: 0.6, r: k([1.0, -0.4, 1.05], DOWN, BACK, 'FLAT') },
      { t: 0.9, r: k([1.0, -0.4, 0.85], DOWN, BACK, 'FLAT') },
    ],
  },
  early: {
    id: 'early',
    label: 'EARLY',
    keys: [
      { t: 0, l: k([-0.15, -0.15, 1.5], OUT, DOWN, 'FLAT'), r: k([0.15, 0.0, 1.55], [-1, -0.3, 0], DOWN, 'MIDDLE') },
      { t: 0.7, r: k([-0.25, 0.0, 1.6], [-1, -0.3, 0], DOWN, 'MIDDLE') },
    ],
  },
  excited: {
    id: 'excited',
    label: 'EXCITED',
    keys: [
      { t: 0, r: k([0.25, -0.3, 1.0], [-0.6, 0.6, 0], BACK, 'MIDDLE'), l: k([-0.25, 0.1, 1.0], [0.6, 0.6, 0], BACK, 'MIDDLE') },
      { t: 0.35, r: k([0.25, 0.1, 1.0], [-0.6, 0.6, 0], BACK, 'MIDDLE'), l: k([-0.25, -0.3, 1.0], [0.6, 0.6, 0], BACK, 'MIDDLE') },
      { t: 0.7, r: k([0.25, -0.3, 1.0], [-0.6, 0.6, 0], BACK, 'MIDDLE'), l: k([-0.25, 0.1, 1.0], [0.6, 0.6, 0], BACK, 'MIDDLE') },
      { t: 1.05, r: k([0.25, 0.1, 1.0], [-0.6, 0.6, 0], BACK, 'MIDDLE'), l: k([-0.25, -0.3, 1.0], [0.6, 0.6, 0], BACK, 'MIDDLE') },
    ],
  },
  bored: {
    id: 'bored',
    label: 'BORED',
    keys: [
      { t: 0, r: k([0.2, 1.05, 1.45], UP, IN, 'POINT') },
      { t: 0.4, r: k([0.2, 1.05, 1.45], UP, BACK, 'POINT') },
      { t: 0.8, r: k([0.2, 1.05, 1.45], UP, IN, 'POINT') },
      { t: 1.2, r: k([0.2, 1.05, 1.45], UP, BACK, 'POINT') },
    ],
  },
  cry: {
    id: 'cry',
    label: 'CRY',
    keys: [
      { t: 0, r: k([0.3, 1.15, 1.4], UP, BACK, 'POINT'), l: k([-0.3, 1.15, 1.4], UP, BACK, 'POINT') },
      { t: 0.5, r: k([0.3, 0.8, 1.4], UP, BACK, 'POINT'), l: k([-0.3, 0.8, 1.4], UP, BACK, 'POINT') },
      { t: 0.7, r: k([0.3, 1.15, 1.4], UP, BACK, 'POINT'), l: k([-0.3, 1.15, 1.4], UP, BACK, 'POINT') },
      { t: 1.2, r: k([0.3, 0.8, 1.4], UP, BACK, 'POINT'), l: k([-0.3, 0.8, 1.4], UP, BACK, 'POINT') },
    ],
  },
  laugh: {
    id: 'laugh',
    label: 'LAUGH',
    keys: [
      { t: 0, r: k([0.2, 0.8, 1.45], IN, BACK, 'L'), l: k([-0.2, 0.8, 1.45], OUT, BACK, 'L') },
      { t: 0.3, r: k([0.45, 1.0, 1.45], IN, BACK, 'L'), l: k([-0.45, 1.0, 1.45], OUT, BACK, 'L') },
      { t: 0.6, r: k([0.2, 0.8, 1.45], IN, BACK, 'L'), l: k([-0.2, 0.8, 1.45], OUT, BACK, 'L') },
      { t: 0.9, r: k([0.45, 1.0, 1.45], IN, BACK, 'L'), l: k([-0.45, 1.0, 1.45], OUT, BACK, 'L') },
    ],
  },
  // ---- Sixth batch: colours, doing, describing and food ----
  red: {
    id: 'red',
    label: 'RED',
    keys: [
      { t: 0, r: k([0.05, 0.9, 1.4], UP, BACK, 'POINT') },
      { t: 0.3, r: k([0.05, 0.65, 1.42], UP, BACK, 'POINT') },
      { t: 0.5, r: k([0.05, 0.9, 1.4], UP, BACK, 'POINT') },
      { t: 0.8, r: k([0.05, 0.65, 1.42], UP, BACK, 'POINT') },
    ],
  },
  blue: {
    id: 'blue',
    label: 'BLUE',
    keys: [
      { t: 0, r: k([0.8, 0.4, 1.5], UP, FWD, 'B') },
      { t: 0.25, r: k([0.8, 0.4, 1.5], UP, IN, 'B') },
      { t: 0.5, r: k([0.8, 0.4, 1.5], UP, FWD, 'B') },
      { t: 0.75, r: k([0.8, 0.4, 1.5], UP, IN, 'B') },
    ],
  },
  green: {
    id: 'green',
    label: 'GREEN',
    keys: [
      { t: 0, r: k([0.8, 0.35, 1.5], IN, BACK, 'G') },
      { t: 0.25, r: k([0.9, 0.35, 1.55], IN, BACK, 'G') },
      { t: 0.5, r: k([0.7, 0.35, 1.5], IN, BACK, 'G') },
      { t: 0.75, r: k([0.9, 0.35, 1.55], IN, BACK, 'G') },
    ],
  },
  black: {
    id: 'black',
    label: 'BLACK',
    keys: [
      { t: 0, r: k([0.55, 1.7, 1.35], IN, DOWN, 'POINT') },
      { t: 0.2, r: k([0.55, 1.7, 1.35], IN, DOWN, 'POINT') },
      { t: 0.8, r: k([-0.25, 1.7, 1.35], IN, DOWN, 'POINT') },
    ],
  },
  white: {
    id: 'white',
    label: 'WHITE',
    keys: [
      { t: 0, r: k([0.1, 0.2, 1.0], IN, BACK, 'OPEN') },
      { t: 0.25, r: k([0.1, 0.2, 1.0], IN, BACK, 'OPEN') },
      { t: 0.85, r: k([0.25, 0.25, 1.65], [-0.5, 0.2, 1], BACK, 'FLAT_O') },
    ],
  },
  person: {
    id: 'person',
    label: 'PERSON',
    keys: [
      { t: 0, r: k([0.4, 0.4, 1.6], FWD, IN, 'K'), l: k([-0.4, 0.4, 1.6], FWD, OUT, 'K') },
      { t: 0.8, r: k([0.4, -0.3, 1.6], FWD, IN, 'K'), l: k([-0.4, -0.3, 1.6], FWD, OUT, 'K') },
    ],
  },
  have: {
    id: 'have',
    label: 'HAVE',
    keys: [
      { t: 0, r: k([0.45, 0.3, 1.45], [-0.7, 0.2, -0.7], BACK, 'BENT'), l: k([-0.45, 0.3, 1.45], [0.7, 0.2, -0.7], BACK, 'BENT') },
      { t: 0.6, r: k([0.25, 0.2, 1.05], [-0.7, 0.2, -0.7], BACK, 'BENT'), l: k([-0.25, 0.2, 1.05], [0.7, 0.2, -0.7], BACK, 'BENT') },
      { t: 0.9, r: k([0.25, 0.2, 1.05], [-0.7, 0.2, -0.7], BACK, 'BENT'), l: k([-0.25, 0.2, 1.05], [0.7, 0.2, -0.7], BACK, 'BENT') },
    ],
  },
  tell: {
    id: 'tell',
    label: 'TELL',
    keys: [
      { t: 0, r: k([0.1, 0.8, 1.4], UP, IN, 'POINT') },
      { t: 0.25, r: k([0.1, 0.8, 1.4], UP, IN, 'POINT') },
      { t: 0.8, r: k([0.3, 0.6, 1.95], FWD, IN, 'POINT') },
    ],
  },
  ask: {
    id: 'ask',
    label: 'ASK',
    keys: [
      { t: 0, r: k([0.6, 0.45, 1.75], UP, FWD, 'POINT') },
      { t: 0.25, r: k([0.6, 0.45, 1.75], UP, FWD, 'POINT') },
      { t: 0.8, r: k([0.5, 0.3, 1.45], [0, 0.4, -1], DOWN, 'X') },
    ],
  },
  show: {
    id: 'show',
    label: 'SHOW',
    keys: [
      { t: 0, l: k([-0.1, 0.2, 1.5], UP, FWD, 'FLAT'), r: k([0.0, 0.2, 1.35], FWD, IN, 'POINT') },
      { t: 0.25, l: k([-0.1, 0.2, 1.5], UP, FWD, 'FLAT'), r: k([0.0, 0.2, 1.35], FWD, IN, 'POINT') },
      { t: 0.85, l: k([-0.1, 0.2, 1.95], UP, FWD, 'FLAT'), r: k([0.0, 0.2, 1.8], FWD, IN, 'POINT') },
    ],
  },
  find: {
    id: 'find',
    label: 'FIND',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.1, 0.05, 1.5], DOWN, DOWN, 'OPEN') },
      { t: 0.3, r: k([-0.1, 0.0, 1.5], DOWN, DOWN, 'F') },
      { t: 0.85, r: k([0.0, 0.5, 1.55], DOWN, DOWN, 'F') },
    ],
  },
  lost: {
    id: 'lost',
    label: 'LOST',
    keys: [
      { t: 0, r: k([0.1, 0.15, 1.5], UP, IN, 'O'), l: k([-0.1, 0.15, 1.5], UP, OUT, 'O') },
      { t: 0.25, r: k([0.1, 0.15, 1.5], UP, IN, 'O'), l: k([-0.1, 0.15, 1.5], UP, OUT, 'O') },
      { t: 0.85, r: k([0.35, -0.25, 1.55], DOWN, IN, 'OPEN'), l: k([-0.35, -0.25, 1.55], DOWN, OUT, 'OPEN') },
    ],
  },
  take: {
    id: 'take',
    label: 'TAKE',
    keys: [
      { t: 0, r: k([0.6, 0.2, 1.95], FWD, DOWN, 'CLAW') },
      { t: 0.3, r: k([0.6, 0.2, 1.95], FWD, DOWN, 'CLAW') },
      { t: 0.9, r: k([0.4, 0.1, 1.3], [0, 0.5, 1], DOWN, 'S') },
    ],
  },
  visit: {
    id: 'visit',
    label: 'VISIT',
    keys: [
      { t: 0, r: k([0.4, 0.3, 1.5], UP, BACK, 'V'), l: k([-0.4, 0.1, 1.7], UP, BACK, 'V') },
      { t: 0.35, r: k([0.4, 0.1, 1.7], UP, BACK, 'V'), l: k([-0.4, 0.3, 1.5], UP, BACK, 'V') },
      { t: 0.7, r: k([0.4, 0.3, 1.5], UP, BACK, 'V'), l: k([-0.4, 0.1, 1.7], UP, BACK, 'V') },
      { t: 1.05, r: k([0.4, 0.1, 1.7], UP, BACK, 'V'), l: k([-0.4, 0.3, 1.5], UP, BACK, 'V') },
    ],
  },
  wake: {
    id: 'wake',
    label: 'WAKE UP',
    keys: [
      { t: 0, r: k([0.3, 1.2, 1.45], IN, BACK, 'PINCH'), l: k([-0.3, 1.2, 1.45], OUT, BACK, 'PINCH') },
      { t: 0.3, r: k([0.3, 1.2, 1.45], IN, BACK, 'PINCH'), l: k([-0.3, 1.2, 1.45], OUT, BACK, 'PINCH') },
      // The hands open and move apart, like eyes opening wide
      { t: 0.8, r: k([0.48, 1.22, 1.45], [-0.15, 1, 0], BACK, 'L'), l: k([-0.48, 1.22, 1.45], [0.15, 1, 0], BACK, 'L') },
    ],
  },
  shower: {
    id: 'shower',
    label: 'SHOWER',
    keys: [
      { t: 0, r: k([0.35, 2.1, 1.25], DOWN, DOWN, 'O') },
      { t: 0.3, r: k([0.35, 2.1, 1.25], DOWN, DOWN, 'OPEN') },
      { t: 0.55, r: k([0.35, 2.1, 1.25], DOWN, DOWN, 'O') },
      { t: 0.85, r: k([0.35, 2.1, 1.25], DOWN, DOWN, 'OPEN') },
    ],
  },
  teeth: {
    id: 'teeth',
    label: 'BRUSH TEETH',
    keys: [
      { t: 0, r: k([0.25, 0.8, 1.45], IN, DOWN, 'POINT') },
      { t: 0.2, r: k([-0.05, 0.8, 1.45], IN, DOWN, 'POINT') },
      { t: 0.4, r: k([0.25, 0.8, 1.45], IN, DOWN, 'POINT') },
      { t: 0.6, r: k([-0.05, 0.8, 1.45], IN, DOWN, 'POINT') },
      { t: 0.8, r: k([0.25, 0.8, 1.45], IN, DOWN, 'POINT') },
    ],
  },
  clean: {
    id: 'clean',
    label: 'CLEAN',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.1, -0.15, 1.3], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 0.7, r: k([0.2, -0.15, 2.0], [-0.6, 0, 1], DOWN, 'FLAT') },
    ],
  },
  dirty: {
    id: 'dirty',
    label: 'DIRTY',
    keys: [
      { t: 0, r: k([0.2, 0.62, 1.4], IN, DOWN, 'OPEN') },
      { t: 0.25, r: k([0.2, 0.62, 1.4], IN, DOWN, 'BENT') },
      { t: 0.5, r: k([0.2, 0.62, 1.4], IN, DOWN, 'OPEN') },
      { t: 0.75, r: k([0.2, 0.62, 1.4], IN, DOWN, 'BENT') },
    ],
  },
  new: {
    id: 'new',
    label: 'NEW',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([0.15, -0.1, 1.75], [-0.6, 0.3, 0.6], UP, 'BENT') },
      { t: 0.7, r: k([-0.35, 0.05, 1.4], [-0.6, 0.3, 0.6], UP, 'BENT') },
    ],
  },
  young: {
    id: 'young',
    label: 'YOUNG',
    keys: [
      { t: 0, r: k([0.3, -0.25, 1.05], [-0.4, 0.3, -1], BACK, 'BENT'), l: k([-0.3, -0.25, 1.05], [0.4, 0.3, -1], BACK, 'BENT') },
      { t: 0.3, r: k([0.3, 0.15, 1.05], [-0.4, 0.3, -1], BACK, 'BENT'), l: k([-0.3, 0.15, 1.05], [0.4, 0.3, -1], BACK, 'BENT') },
      { t: 0.6, r: k([0.3, -0.25, 1.05], [-0.4, 0.3, -1], BACK, 'BENT'), l: k([-0.3, -0.25, 1.05], [0.4, 0.3, -1], BACK, 'BENT') },
      { t: 0.9, r: k([0.3, 0.15, 1.05], [-0.4, 0.3, -1], BACK, 'BENT'), l: k([-0.3, 0.15, 1.05], [0.4, 0.3, -1], BACK, 'BENT') },
    ],
  },
  fast: {
    id: 'fast',
    label: 'FAST',
    keys: [
      { t: 0, r: k([0.35, 0.1, 1.75], FWD, IN, 'L'), l: k([-0.35, 0.1, 1.75], FWD, OUT, 'L') },
      { t: 0.2, r: k([0.35, 0.1, 1.75], FWD, IN, 'L'), l: k([-0.35, 0.1, 1.75], FWD, OUT, 'L') },
      { t: 0.45, r: k([0.35, 0.15, 1.45], FWD, IN, 'X'), l: k([-0.35, 0.15, 1.45], FWD, OUT, 'X') },
    ],
  },
  quiet: {
    id: 'quiet',
    label: 'QUIET',
    keys: [
      { t: 0, r: k([0.05, 0.85, 1.45], UP, IN, 'POINT') },
      { t: 0.35, r: k([0.05, 0.85, 1.45], UP, IN, 'POINT') },
      { t: 0.65, r: k([0.15, 0.3, 1.55], FWD, DOWN, 'FLAT'), l: k([-0.15, 0.3, 1.55], FWD, DOWN, 'FLAT') },
      { t: 1.2, r: k([0.7, -0.1, 1.55], FWD, DOWN, 'FLAT'), l: k([-0.7, -0.1, 1.55], FWD, DOWN, 'FLAT') },
    ],
  },
  restaurant: {
    id: 'restaurant',
    label: 'RESTAURANT',
    keys: [
      { t: 0, r: k([0.2, 0.8, 1.42], UP, IN, 'R') },
      { t: 0.3, r: k([0.2, 0.8, 1.42], UP, IN, 'R') },
      { t: 0.8, r: k([-0.15, 0.8, 1.42], UP, IN, 'R') },
    ],
  },
  library: {
    id: 'library',
    label: 'LIBRARY',
    keys: [
      { t: 0, r: k([0.75, 0.6, 1.6], UP, FWD, 'L') },
      { t: 0.3, r: k([0.95, 0.45, 1.6], UP, FWD, 'L') },
      { t: 0.6, r: k([0.75, 0.3, 1.6], UP, FWD, 'L') },
      { t: 0.9, r: k([0.55, 0.45, 1.6], UP, FWD, 'L') },
      { t: 1.2, r: k([0.75, 0.6, 1.6], UP, FWD, 'L') },
    ],
  },
  cookie: {
    id: 'cookie',
    label: 'COOKIE',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.15, -0.1, 1.5], DOWN, IN, 'CLAW') },
      { t: 0.3, r: k([-0.15, -0.1, 1.5], DOWN, BACK, 'CLAW') },
      { t: 0.6, r: k([-0.15, -0.1, 1.5], DOWN, IN, 'CLAW') },
      { t: 0.9, r: k([-0.15, -0.1, 1.5], DOWN, BACK, 'CLAW') },
    ],
  },
  egg: {
    id: 'egg',
    label: 'EGG',
    keys: [
      { t: 0, r: k([0.05, 0.2, 1.6], [-0.5, 0.3, 0.8], DOWN, 'U'), l: k([-0.05, 0.15, 1.6], [0.5, 0.3, 0.8], DOWN, 'U') },
      { t: 0.25, r: k([0.05, 0.2, 1.6], [-0.5, 0.3, 0.8], DOWN, 'U'), l: k([-0.05, 0.15, 1.6], [0.5, 0.3, 0.8], DOWN, 'U') },
      { t: 0.8, r: k([0.35, -0.1, 1.6], [0, -0.6, 0.8], IN, 'U'), l: k([-0.35, -0.1, 1.6], [0, -0.6, 0.8], OUT, 'U') },
    ],
  },
  icecream: {
    id: 'icecream',
    label: 'ICE CREAM',
    keys: [
      { t: 0, r: k([0.1, 0.45, 1.6], UP, IN, 'S') },
      { t: 0.35, r: k([0.1, 0.65, 1.5], UP, IN, 'S') },
      { t: 0.7, r: k([0.1, 0.45, 1.6], UP, IN, 'S') },
      { t: 1.05, r: k([0.1, 0.65, 1.5], UP, IN, 'S') },
    ],
  },
  nothing: {
    id: 'nothing',
    label: 'NOTHING',
    keys: [
      { t: 0, r: k([0.12, 0.65, 1.45], UP, IN, 'O'), l: k([-0.12, 0.65, 1.45], UP, OUT, 'O') },
      { t: 0.25, r: k([0.12, 0.65, 1.45], UP, IN, 'O'), l: k([-0.12, 0.65, 1.45], UP, OUT, 'O') },
      { t: 0.85, r: k([0.7, 0.35, 1.75], [0.4, 0.3, 1], DOWN, 'OPEN'), l: k([-0.7, 0.35, 1.75], [-0.4, 0.3, 1], DOWN, 'OPEN') },
    ],
  },
  fly: {
    id: 'fly',
    label: 'FLY',
    keys: [
      { t: 0, r: k([0.6, 0.35, 1.4], [0.3, 0.2, 1], DOWN, 'ILY') },
      { t: 0.9, r: k([0.75, 0.9, 2.0], [0.5, 0.3, 1], DOWN, 'ILY') },
    ],
  },
  // ---- Seventh batch: weather, animals, family, feelings, places, travel and events ----
  rain: {
    id: 'rain',
    label: 'RAIN',
    keys: [
      { t: 0, r: k([0.45, 0.65, 1.6], FWD, DOWN, 'CLAW'), l: k([-0.45, 0.65, 1.6], FWD, DOWN, 'CLAW') },
      { t: 0.35, r: k([0.45, 0.15, 1.6], FWD, DOWN, 'CLAW'), l: k([-0.45, 0.15, 1.6], FWD, DOWN, 'CLAW') },
      { t: 0.55, r: k([0.45, 0.65, 1.6], FWD, DOWN, 'CLAW'), l: k([-0.45, 0.65, 1.6], FWD, DOWN, 'CLAW') },
      { t: 0.9, r: k([0.45, 0.15, 1.6], FWD, DOWN, 'CLAW'), l: k([-0.45, 0.15, 1.6], FWD, DOWN, 'CLAW') },
    ],
  },
  snow: {
    id: 'snow',
    label: 'SNOW',
    keys: [
      { t: 0, r: k([0.5, 0.8, 1.6], FWD, DOWN, 'OPEN'), l: k([-0.5, 0.8, 1.6], FWD, DOWN, 'OPEN') },
      { t: 0.4, r: k([0.6, 0.5, 1.6], FWD, DOWN, 'BENT'), l: k([-0.4, 0.5, 1.6], FWD, DOWN, 'BENT') },
      { t: 0.8, r: k([0.45, 0.2, 1.6], FWD, DOWN, 'OPEN'), l: k([-0.55, 0.2, 1.6], FWD, DOWN, 'OPEN') },
      { t: 1.2, r: k([0.55, -0.1, 1.6], FWD, DOWN, 'BENT'), l: k([-0.45, -0.1, 1.6], FWD, DOWN, 'BENT') },
    ],
  },
  sun: {
    id: 'sun',
    label: 'SUN',
    keys: [
      { t: 0, r: k([0.5, 2.2, 1.35], UP, FWD, 'C') },
      { t: 0.3, r: k([0.5, 2.2, 1.35], UP, FWD, 'O') },
      { t: 0.9, r: k([0.55, 1.6, 1.6], [0, -0.6, 0.8], DOWN, 'OPEN') },
    ],
  },
  bird: {
    id: 'bird',
    label: 'BIRD',
    keys: [
      { t: 0, r: k([0.1, 0.82, 1.5], FWD, IN, 'G') },
      { t: 0.25, r: k([0.1, 0.82, 1.5], FWD, IN, 'PINCH') },
      { t: 0.5, r: k([0.1, 0.82, 1.5], FWD, IN, 'G') },
      { t: 0.75, r: k([0.1, 0.82, 1.5], FWD, IN, 'PINCH') },
    ],
  },
  horse: {
    id: 'horse',
    label: 'HORSE',
    keys: [
      { t: 0, r: k([0.7, 1.6, 1.15], UP, FWD, 'U') },
      { t: 0.25, r: k([0.7, 1.6, 1.15], [0, 0.4, 1], FWD, 'U') },
      { t: 0.5, r: k([0.7, 1.6, 1.15], UP, FWD, 'U') },
      { t: 0.75, r: k([0.7, 1.6, 1.15], [0, 0.4, 1], FWD, 'U') },
    ],
  },
  fish: {
    id: 'fish',
    label: 'FISH',
    keys: [
      { t: 0, r: k([0.3, 0.1, 1.6], [0.3, 0, 1], IN, 'FLAT') },
      { t: 0.3, r: k([0.3, 0.1, 1.75], [-0.3, 0, 1], IN, 'FLAT') },
      { t: 0.6, r: k([0.3, 0.1, 1.9], [0.3, 0, 1], IN, 'FLAT') },
      { t: 0.9, r: k([0.3, 0.1, 2.05], [-0.3, 0, 1], IN, 'FLAT') },
    ],
  },
  grandmother: {
    id: 'grandmother',
    label: 'GRANDMOTHER',
    keys: [
      { t: 0, r: k([0.35, 0.95, 1.4], UP, IN, 'OPEN') },
      { t: 0.25, r: k([0.35, 0.95, 1.4], UP, IN, 'OPEN') },
      { t: 0.55, r: k([0.45, 0.9, 1.65], [0.2, 1, 0.3], IN, 'OPEN') },
      { t: 0.85, r: k([0.55, 0.85, 1.9], [0.2, 1, 0.3], IN, 'OPEN') },
    ],
  },
  grandfather: {
    id: 'grandfather',
    label: 'GRANDFATHER',
    keys: [
      { t: 0, r: k([0.35, 1.7, 1.3], UP, IN, 'OPEN') },
      { t: 0.25, r: k([0.35, 1.7, 1.3], UP, IN, 'OPEN') },
      { t: 0.55, r: k([0.45, 1.65, 1.55], [0.2, 1, 0.3], IN, 'OPEN') },
      { t: 0.85, r: k([0.55, 1.6, 1.8], [0.2, 1, 0.3], IN, 'OPEN') },
    ],
  },
  son: {
    id: 'son',
    label: 'SON',
    keys: [
      { t: 0, l: k([-0.25, -0.3, 1.3], OUT, UP, 'FLAT'), r: k([0.45, 1.65, 1.3], [-0.25, 1, 0], FWD, 'FLAT') },
      { t: 0.25, r: k([0.45, 1.65, 1.3], [-0.25, 1, 0], FWD, 'FLAT') },
      { t: 0.95, r: k([0.05, -0.2, 1.4], IN, UP, 'FLAT') },
    ],
  },
  daughter: {
    id: 'daughter',
    label: 'DAUGHTER',
    keys: [
      { t: 0, l: k([-0.25, -0.3, 1.3], OUT, UP, 'FLAT'), r: k([0.3, 0.85, 1.35], UP, IN, 'FLAT') },
      { t: 0.25, r: k([0.3, 0.85, 1.35], UP, IN, 'FLAT') },
      { t: 0.95, r: k([0.05, -0.2, 1.4], IN, UP, 'FLAT') },
    ],
  },
  children: {
    id: 'children',
    label: 'CHILDREN',
    keys: [
      { t: 0, r: k([0.5, -0.2, 1.6], FWD, DOWN, 'FLAT') },
      { t: 0.25, r: k([0.65, -0.35, 1.6], FWD, DOWN, 'FLAT') },
      { t: 0.5, r: k([0.8, -0.2, 1.6], FWD, DOWN, 'FLAT') },
      { t: 0.75, r: k([0.95, -0.35, 1.6], FWD, DOWN, 'FLAT') },
    ],
  },
  worried: {
    id: 'worried',
    label: 'WORRIED',
    keys: [
      { t: 0, r: k([0.65, 1.4, 1.7], [-0.4, 1, 0], [-0.7, 0, -0.5], 'FLAT'), l: k([-0.45, 1.1, 1.7], [0.4, 1, 0], [0.7, 0, -0.5], 'FLAT') },
      { t: 0.35, r: k([0.45, 1.1, 1.7], [-0.4, 1, 0], [-0.7, 0, -0.5], 'FLAT'), l: k([-0.65, 1.4, 1.7], [0.4, 1, 0], [0.7, 0, -0.5], 'FLAT') },
      { t: 0.7, r: k([0.65, 1.4, 1.7], [-0.4, 1, 0], [-0.7, 0, -0.5], 'FLAT'), l: k([-0.45, 1.1, 1.7], [0.4, 1, 0], [0.7, 0, -0.5], 'FLAT') },
      { t: 1.05, r: k([0.45, 1.1, 1.7], [-0.4, 1, 0], [-0.7, 0, -0.5], 'FLAT'), l: k([-0.65, 1.4, 1.7], [0.4, 1, 0], [0.7, 0, -0.5], 'FLAT') },
    ],
  },
  surprised: {
    id: 'surprised',
    label: 'SURPRISED',
    keys: [
      { t: 0, r: k([0.3, 1.2, 1.45], IN, BACK, 'PINCH'), l: k([-0.3, 1.2, 1.45], OUT, BACK, 'PINCH') },
      { t: 0.25, r: k([0.3, 1.2, 1.45], IN, BACK, 'PINCH'), l: k([-0.3, 1.2, 1.45], OUT, BACK, 'PINCH') },
      { t: 0.5, r: k([0.5, 1.3, 1.5], UP, BACK, 'L'), l: k([-0.5, 1.3, 1.5], UP, BACK, 'L') },
      { t: 0.9, r: k([0.5, 1.3, 1.5], UP, BACK, 'L'), l: k([-0.5, 1.3, 1.5], UP, BACK, 'L') },
    ],
  },
  proud: {
    id: 'proud',
    label: 'PROUD',
    keys: [
      { t: 0, r: k([0.05, -0.4, 1.05], DOWN, BACK, 'A') },
      { t: 0.2, r: k([0.05, -0.4, 1.05], DOWN, BACK, 'A') },
      { t: 0.9, r: k([0.05, 0.35, 1.05], DOWN, BACK, 'A') },
    ],
  },
  city: {
    id: 'city',
    label: 'CITY',
    keys: [
      { t: 0, r: k([0.25, 0.4, 1.6], [-0.7, 1, 0], [-0.7, -0.5, 0], 'FLAT'), l: k([0.0, 0.4, 1.6], [0.7, 1, 0], [0.7, -0.5, 0], 'FLAT') },
      { t: 0.4, r: k([0.65, 0.4, 1.6], [-0.7, 1, 0], [-0.7, -0.5, 0], 'FLAT'), l: k([0.4, 0.4, 1.6], [0.7, 1, 0], [0.7, -0.5, 0], 'FLAT') },
      { t: 0.8, r: k([1.0, 0.4, 1.6], [-0.7, 1, 0], [-0.7, -0.5, 0], 'FLAT'), l: k([0.75, 0.4, 1.6], [0.7, 1, 0], [0.7, -0.5, 0], 'FLAT') },
    ],
  },
  church: {
    id: 'church',
    label: 'CHURCH',
    keys: [
      { t: 0, l: k([-0.1, -0.15, 1.55], OUT, DOWN, 'S'), r: k([-0.05, 0.2, 1.55], DOWN, IN, 'C') },
      { t: 0.25, r: k([-0.05, 0.0, 1.55], DOWN, IN, 'C') },
      { t: 0.5, r: k([-0.05, 0.2, 1.55], DOWN, IN, 'C') },
      { t: 0.75, r: k([-0.05, 0.0, 1.55], DOWN, IN, 'C') },
    ],
  },
  together: {
    id: 'together',
    label: 'TOGETHER',
    keys: [
      { t: 0, r: k([0.1, 0.05, 1.6], UP, IN, 'A'), l: k([-0.1, 0.05, 1.6], UP, OUT, 'A') },
      { t: 0.35, r: k([0.35, 0.05, 1.8], UP, IN, 'A'), l: k([0.15, 0.05, 1.8], UP, OUT, 'A') },
      { t: 0.7, r: k([0.1, 0.05, 1.95], UP, IN, 'A'), l: k([-0.1, 0.05, 1.95], UP, OUT, 'A') },
      { t: 1.05, r: k([-0.15, 0.05, 1.8], UP, IN, 'A'), l: k([-0.35, 0.05, 1.8], UP, OUT, 'A') },
      { t: 1.4, r: k([0.1, 0.05, 1.6], UP, IN, 'A'), l: k([-0.1, 0.05, 1.6], UP, OUT, 'A') },
    ],
  },
  train: {
    id: 'train',
    label: 'TRAIN',
    keys: [
      { t: 0, l: k([-0.15, -0.1, 1.55], [0.5, 0, 0.8], DOWN, 'U'), r: k([0.05, 0.02, 1.6], [-0.5, 0, 0.8], DOWN, 'U') },
      { t: 0.3, r: k([-0.25, 0.02, 1.75], [-0.5, 0, 0.8], DOWN, 'U') },
      { t: 0.6, r: k([0.05, 0.02, 1.6], [-0.5, 0, 0.8], DOWN, 'U') },
      { t: 0.9, r: k([-0.25, 0.02, 1.75], [-0.5, 0, 0.8], DOWN, 'U') },
    ],
  },
  bike: {
    id: 'bike',
    label: 'BIKE',
    keys: [
      { t: 0, r: k([0.4, 0.1, 1.6], FWD, DOWN, 'S'), l: k([-0.4, -0.2, 1.6], FWD, DOWN, 'S') },
      { t: 0.3, r: k([0.4, -0.05, 1.8], FWD, DOWN, 'S'), l: k([-0.4, -0.05, 1.4], FWD, DOWN, 'S') },
      { t: 0.6, r: k([0.4, -0.2, 1.6], FWD, DOWN, 'S'), l: k([-0.4, 0.1, 1.6], FWD, DOWN, 'S') },
      { t: 0.9, r: k([0.4, -0.05, 1.4], FWD, DOWN, 'S'), l: k([-0.4, -0.05, 1.8], FWD, DOWN, 'S') },
      { t: 1.2, r: k([0.4, 0.1, 1.6], FWD, DOWN, 'S'), l: k([-0.4, -0.2, 1.6], FWD, DOWN, 'S') },
    ],
  },
  birthday: {
    id: 'birthday',
    label: 'BIRTHDAY',
    keys: [
      { t: 0, r: k([0.1, 0.8, 1.4], [-0.3, 0.6, -0.8], BACK, 'MIDDLE') },
      { t: 0.25, r: k([0.1, 0.8, 1.4], [-0.3, 0.6, -0.8], BACK, 'MIDDLE') },
      { t: 0.8, r: k([0.1, 0.0, 1.05], [-0.3, 0.6, -0.8], BACK, 'MIDDLE') },
    ],
  },
  party: {
    id: 'party',
    label: 'PARTY',
    keys: [
      { t: 0, r: k([0.55, 0.2, 1.6], FWD, DOWN, 'Y'), l: k([-0.25, 0.2, 1.6], FWD, DOWN, 'Y') },
      { t: 0.35, r: k([0.25, 0.2, 1.6], FWD, DOWN, 'Y'), l: k([-0.55, 0.2, 1.6], FWD, DOWN, 'Y') },
      { t: 0.7, r: k([0.55, 0.2, 1.6], FWD, DOWN, 'Y'), l: k([-0.25, 0.2, 1.6], FWD, DOWN, 'Y') },
      { t: 1.05, r: k([0.25, 0.2, 1.6], FWD, DOWN, 'Y'), l: k([-0.55, 0.2, 1.6], FWD, DOWN, 'Y') },
    ],
  },
  game: {
    id: 'game',
    label: 'GAME',
    keys: [
      { t: 0, r: k([0.4, 0.1, 1.55], UP, BACK, 'A'), l: k([-0.4, 0.1, 1.55], UP, BACK, 'A') },
      { t: 0.3, r: k([0.12, 0.1, 1.55], UP, BACK, 'A'), l: k([-0.12, 0.1, 1.55], UP, BACK, 'A') },
      { t: 0.55, r: k([0.4, 0.1, 1.55], UP, BACK, 'A'), l: k([-0.4, 0.1, 1.55], UP, BACK, 'A') },
      { t: 0.85, r: k([0.12, 0.1, 1.55], UP, BACK, 'A'), l: k([-0.12, 0.1, 1.55], UP, BACK, 'A') },
    ],
  },
  movie: {
    id: 'movie',
    label: 'MOVIE',
    keys: [
      { t: 0, l: k([-0.1, 0.15, 1.5], UP, [0.7, 0, 0.7], 'FLAT'), r: k([0.12, 0.25, 1.6], UP, [-0.7, 0, -0.3], 'OPEN') },
      { t: 0.25, r: k([0.12, 0.25, 1.6], [-0.4, 1, 0], [-0.7, 0, -0.3], 'OPEN') },
      { t: 0.5, r: k([0.12, 0.25, 1.6], [0.3, 1, 0], [-0.7, 0, -0.3], 'OPEN') },
      { t: 0.75, r: k([0.12, 0.25, 1.6], [-0.4, 1, 0], [-0.7, 0, -0.3], 'OPEN') },
    ],
  },
  picture: {
    id: 'picture',
    label: 'PICTURE',
    keys: [
      { t: 0, l: k([-0.1, 0.1, 1.55], UP, [0.6, 0, 0.8], 'FLAT'), r: k([0.4, 1.1, 1.55], UP, IN, 'C') },
      { t: 0.3, r: k([0.4, 1.1, 1.55], UP, IN, 'C') },
      { t: 0.9, r: k([0.1, 0.2, 1.65], UP, IN, 'C') },
    ],
  },
  gift: {
    id: 'gift',
    label: 'GIFT',
    keys: [
      { t: 0, r: k([0.35, 0.1, 1.3], [0, 0.4, 1], IN, 'X'), l: k([-0.35, 0.1, 1.3], [0, 0.4, 1], OUT, 'X') },
      { t: 0.25, r: k([0.35, 0.1, 1.3], [0, 0.4, 1], IN, 'X'), l: k([-0.35, 0.1, 1.3], [0, 0.4, 1], OUT, 'X') },
      { t: 0.85, r: k([0.35, 0.05, 1.95], FWD, IN, 'X'), l: k([-0.35, 0.05, 1.95], FWD, OUT, 'X') },
    ],
  },
  problem: {
    id: 'problem',
    label: 'PROBLEM',
    keys: [
      { t: 0, r: k([0.12, 0.1, 1.6], IN, DOWN, 'BENT_V'), l: k([-0.12, 0.1, 1.6], OUT, DOWN, 'BENT_V') },
      { t: 0.35, r: k([0.12, 0.1, 1.6], IN, BACK, 'BENT_V'), l: k([-0.12, 0.1, 1.6], OUT, FWD, 'BENT_V') },
      { t: 0.7, r: k([0.12, 0.1, 1.6], IN, DOWN, 'BENT_V'), l: k([-0.12, 0.1, 1.6], OUT, DOWN, 'BENT_V') },
      { t: 1.05, r: k([0.12, 0.1, 1.6], IN, BACK, 'BENT_V'), l: k([-0.12, 0.1, 1.6], OUT, FWD, 'BENT_V') },
    ],
  },
  idea: {
    id: 'idea',
    label: 'IDEA',
    keys: [
      { t: 0, r: k([0.45, 1.6, 1.35], UP, BACK, 'I') },
      { t: 0.25, r: k([0.45, 1.6, 1.35], UP, BACK, 'I') },
      { t: 0.85, r: k([0.7, 1.95, 1.6], [0.3, 1, 0.3], BACK, 'I') },
    ],
  },
  // ---- Eighth batch: food, home and clothes, school and work, safety and feelings ----
  banana: {
    id: 'banana',
    label: 'BANANA',
    keys: [
      { t: 0, l: k([-0.2, 0.0, 1.55], UP, BACK, 'POINT'), r: k([-0.1, 0.45, 1.6], DOWN, IN, 'FLAT_O') },
      { t: 0.4, r: k([-0.1, 0.0, 1.62], DOWN, IN, 'FLAT_O') },
      { t: 0.6, r: k([-0.25, 0.45, 1.6], DOWN, BACK, 'FLAT_O') },
      { t: 1.0, r: k([-0.25, 0.0, 1.62], DOWN, BACK, 'FLAT_O') },
    ],
  },
  orange: {
    id: 'orange',
    label: 'ORANGE',
    keys: [
      { t: 0, r: k([0.1, 0.75, 1.45], IN, BACK, 'C') },
      { t: 0.25, r: k([0.1, 0.75, 1.45], IN, BACK, 'S') },
      { t: 0.5, r: k([0.1, 0.75, 1.45], IN, BACK, 'C') },
      { t: 0.75, r: k([0.1, 0.75, 1.45], IN, BACK, 'S') },
    ],
  },
  juice: {
    id: 'juice',
    label: 'JUICE',
    keys: [
      { t: 0, r: k([0.25, 0.85, 1.45], UP, BACK, 'I') },
      { t: 0.35, r: k([0.25, 0.6, 1.5], UP, [0.5, 0, 1], 'I') },
      { t: 0.75, r: k([0.0, 0.6, 1.5], UP, FWD, 'I') },
    ],
  },
  soup: {
    id: 'soup',
    label: 'SOUP',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'BENT'), r: k([-0.15, -0.15, 1.5], [-0.6, 0, 1], UP, 'U') },
      { t: 0.45, r: k([0.05, 0.7, 1.45], [-0.6, 0.3, 0.5], UP, 'U') },
      { t: 0.75, r: k([-0.15, -0.15, 1.5], [-0.6, 0, 1], UP, 'U') },
      { t: 1.2, r: k([0.05, 0.7, 1.45], [-0.6, 0.3, 0.5], UP, 'U') },
    ],
  },
  chicken: {
    id: 'chicken',
    label: 'CHICKEN',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([0.1, 0.8, 1.45], FWD, DOWN, 'G') },
      { t: 0.3, r: k([0.1, 0.8, 1.45], FWD, DOWN, 'PINCH') },
      { t: 0.8, r: k([-0.15, -0.05, 1.5], DOWN, DOWN, 'PINCH') },
      { t: 1.0, r: k([-0.15, 0.12, 1.5], DOWN, DOWN, 'PINCH') },
      { t: 1.2, r: k([-0.15, -0.05, 1.5], DOWN, DOWN, 'PINCH') },
    ],
  },
  room: {
    id: 'room',
    label: 'ROOM',
    keys: [
      { t: 0, r: k([0.4, 0.1, 1.35], FWD, IN, 'FLAT'), l: k([-0.4, 0.1, 1.35], FWD, OUT, 'FLAT') },
      { t: 0.4, r: k([0.4, 0.1, 1.35], FWD, IN, 'FLAT'), l: k([-0.4, 0.1, 1.35], FWD, OUT, 'FLAT') },
      { t: 0.7, r: k([0.0, 0.1, 1.8], IN, BACK, 'FLAT'), l: k([0.0, 0.1, 1.3], OUT, FWD, 'FLAT') },
      { t: 1.1, r: k([0.0, 0.1, 1.8], IN, BACK, 'FLAT'), l: k([0.0, 0.1, 1.3], OUT, FWD, 'FLAT') },
    ],
  },
  window: {
    id: 'window',
    label: 'WINDOW',
    keys: [
      { t: 0, l: k([-0.1, -0.1, 1.55], OUT, BACK, 'FLAT'), r: k([-0.1, 0.0, 1.6], IN, BACK, 'FLAT') },
      { t: 0.35, r: k([-0.1, 0.35, 1.6], IN, BACK, 'FLAT') },
      { t: 0.7, r: k([-0.1, 0.0, 1.6], IN, BACK, 'FLAT') },
      { t: 1.05, r: k([-0.1, 0.35, 1.6], IN, BACK, 'FLAT') },
    ],
  },
  table: {
    id: 'table',
    label: 'TABLE',
    keys: [
      { t: 0, l: k([-0.25, -0.2, 1.4], OUT, DOWN, 'FLAT'), r: k([0.0, 0.05, 1.45], IN, DOWN, 'FLAT') },
      { t: 0.25, r: k([0.0, -0.08, 1.45], IN, DOWN, 'FLAT') },
      { t: 0.5, r: k([0.0, 0.05, 1.45], IN, DOWN, 'FLAT') },
      { t: 0.75, r: k([0.0, -0.08, 1.45], IN, DOWN, 'FLAT') },
    ],
  },
  chair: {
    id: 'chair',
    label: 'CHAIR',
    keys: [
      { t: 0, l: k([-0.1, -0.1, 1.5], [0.4, 0, 1], DOWN, 'U'), r: k([0.0, 0.15, 1.55], [-0.4, 0, 1], DOWN, 'U') },
      { t: 0.25, r: k([0.0, 0.0, 1.55], [-0.4, -0.3, 1], DOWN, 'U') },
      { t: 0.5, r: k([0.0, 0.15, 1.55], [-0.4, 0, 1], DOWN, 'U') },
      { t: 0.75, r: k([0.0, 0.0, 1.55], [-0.4, -0.3, 1], DOWN, 'U') },
    ],
  },
  shoes: {
    id: 'shoes',
    label: 'SHOES',
    keys: [
      { t: 0, r: k([0.35, -0.2, 1.55], FWD, DOWN, 'S'), l: k([-0.35, -0.2, 1.55], FWD, DOWN, 'S') },
      { t: 0.25, r: k([0.1, -0.2, 1.55], FWD, DOWN, 'S'), l: k([-0.1, -0.2, 1.55], FWD, DOWN, 'S') },
      { t: 0.5, r: k([0.35, -0.2, 1.55], FWD, DOWN, 'S'), l: k([-0.35, -0.2, 1.55], FWD, DOWN, 'S') },
      { t: 0.75, r: k([0.1, -0.2, 1.55], FWD, DOWN, 'S'), l: k([-0.1, -0.2, 1.55], FWD, DOWN, 'S') },
    ],
  },
  clothes: {
    id: 'clothes',
    label: 'CLOTHES',
    keys: [
      { t: 0, r: k([0.45, 0.4, 1.05], DOWN, BACK, 'OPEN'), l: k([-0.45, 0.4, 1.05], DOWN, BACK, 'OPEN') },
      { t: 0.35, r: k([0.45, -0.2, 1.05], DOWN, BACK, 'OPEN'), l: k([-0.45, -0.2, 1.05], DOWN, BACK, 'OPEN') },
      { t: 0.55, r: k([0.45, 0.4, 1.05], DOWN, BACK, 'OPEN'), l: k([-0.45, 0.4, 1.05], DOWN, BACK, 'OPEN') },
      { t: 0.9, r: k([0.45, -0.2, 1.05], DOWN, BACK, 'OPEN'), l: k([-0.45, -0.2, 1.05], DOWN, BACK, 'OPEN') },
    ],
  },
  hat: {
    id: 'hat',
    label: 'HAT',
    keys: [
      { t: 0, r: k([0.3, 2.3, 1.1], IN, DOWN, 'FLAT') },
      { t: 0.25, r: k([0.3, 2.15, 1.1], IN, DOWN, 'FLAT') },
      { t: 0.5, r: k([0.3, 2.3, 1.1], IN, DOWN, 'FLAT') },
      { t: 0.75, r: k([0.3, 2.15, 1.1], IN, DOWN, 'FLAT') },
    ],
  },
  remember: {
    id: 'remember',
    label: 'REMEMBER',
    keys: [
      { t: 0, l: k([-0.15, 0.0, 1.55], [0.4, 0, 1], OUT, 'A'), r: k([0.45, 1.6, 1.3], [-0.4, 1, 0], IN, 'A') },
      { t: 0.3, r: k([0.45, 1.6, 1.3], [-0.4, 1, 0], IN, 'A') },
      { t: 0.95, r: k([-0.05, 0.12, 1.55], [-0.5, 0, 1], IN, 'A') },
    ],
  },
  hope: {
    id: 'hope',
    label: 'HOPE',
    keys: [
      { t: 0, r: k([0.45, 1.6, 1.3], UP, BACK, 'FLAT') },
      { t: 0.3, r: k([0.45, 1.6, 1.3], UP, BACK, 'FLAT') },
      { t: 0.7, r: k([0.55, 0.9, 1.5], UP, IN, 'FLAT'), l: k([-0.55, 0.9, 1.5], UP, OUT, 'FLAT') },
      { t: 0.95, r: k([0.55, 0.9, 1.5], UP, IN, 'BENT'), l: k([-0.55, 0.9, 1.5], UP, OUT, 'BENT') },
      { t: 1.2, r: k([0.55, 0.9, 1.5], UP, IN, 'FLAT'), l: k([-0.55, 0.9, 1.5], UP, OUT, 'FLAT') },
    ],
  },
  practice: {
    id: 'practice',
    label: 'PRACTICE',
    keys: [
      { t: 0, l: k([-0.15, -0.1, 1.5], OUT, BACK, 'POINT'), r: k([-0.25, 0.05, 1.55], FWD, DOWN, 'A') },
      { t: 0.25, r: k([0.05, 0.05, 1.55], FWD, DOWN, 'A') },
      { t: 0.5, r: k([-0.25, 0.05, 1.55], FWD, DOWN, 'A') },
      { t: 0.75, r: k([0.05, 0.05, 1.55], FWD, DOWN, 'A') },
    ],
  },
  study: {
    id: 'study',
    label: 'STUDY',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.1, 0.35, 1.55], DOWN, DOWN, 'OPEN') },
      { t: 0.25, r: k([-0.1, 0.25, 1.55], DOWN, DOWN, 'BENT') },
      { t: 0.5, r: k([-0.1, 0.35, 1.55], DOWN, DOWN, 'OPEN') },
      { t: 0.75, r: k([-0.1, 0.25, 1.55], DOWN, DOWN, 'BENT') },
    ],
  },
  police: {
    id: 'police',
    label: 'POLICE',
    keys: [
      { t: 0, r: k([-0.45, 0.4, 1.25], UP, BACK, 'C') },
      { t: 0.25, r: k([-0.45, 0.4, 1.05], UP, BACK, 'C') },
      { t: 0.5, r: k([-0.45, 0.4, 1.25], UP, BACK, 'C') },
      { t: 0.75, r: k([-0.45, 0.4, 1.05], UP, BACK, 'C') },
    ],
  },
  nurse: {
    id: 'nurse',
    label: 'NURSE',
    keys: [
      { t: 0, l: k([-0.3, -0.2, 1.5], OUT, UP, 'FLAT'), r: k([-0.62, 0.1, 1.5], DOWN, DOWN, 'N') },
      { t: 0.25, r: k([-0.62, -0.05, 1.5], DOWN, DOWN, 'N') },
      { t: 0.5, r: k([-0.62, 0.1, 1.5], DOWN, DOWN, 'N') },
      { t: 0.75, r: k([-0.62, -0.05, 1.5], DOWN, DOWN, 'N') },
    ],
  },
  emergency: {
    id: 'emergency',
    label: 'EMERGENCY',
    keys: [
      { t: 0, r: k([0.6, 0.6, 1.6], UP, FWD, 'E') },
      { t: 0.2, r: k([0.8, 0.6, 1.6], [0.3, 1, 0], FWD, 'E') },
      { t: 0.4, r: k([0.5, 0.6, 1.6], [-0.3, 1, 0], FWD, 'E') },
      { t: 0.6, r: k([0.8, 0.6, 1.6], [0.3, 1, 0], FWD, 'E') },
      { t: 0.8, r: k([0.5, 0.6, 1.6], [-0.3, 1, 0], FWD, 'E') },
    ],
  },
  lonely: {
    id: 'lonely',
    label: 'LONELY',
    keys: [
      { t: 0, r: k([0.05, 0.95, 1.5], UP, IN, 'POINT') },
      { t: 0.2, r: k([0.05, 0.95, 1.5], UP, IN, 'POINT') },
      { t: 1.1, r: k([0.05, 0.6, 1.5], UP, IN, 'POINT') },
    ],
  },
  nervous: {
    id: 'nervous',
    label: 'NERVOUS',
    keys: [
      { t: 0, r: k([0.45, 0.1, 1.55], FWD, DOWN, 'OPEN'), l: k([-0.45, 0.1, 1.55], FWD, DOWN, 'OPEN') },
      { t: 0.15, r: k([0.5, 0.15, 1.55], FWD, DOWN, 'OPEN'), l: k([-0.4, 0.05, 1.55], FWD, DOWN, 'OPEN') },
      { t: 0.3, r: k([0.4, 0.05, 1.55], FWD, DOWN, 'OPEN'), l: k([-0.5, 0.15, 1.55], FWD, DOWN, 'OPEN') },
      { t: 0.45, r: k([0.5, 0.15, 1.55], FWD, DOWN, 'OPEN'), l: k([-0.4, 0.05, 1.55], FWD, DOWN, 'OPEN') },
      { t: 0.6, r: k([0.4, 0.05, 1.55], FWD, DOWN, 'OPEN'), l: k([-0.5, 0.15, 1.55], FWD, DOWN, 'OPEN') },
    ],
  },
  win: {
    id: 'win',
    label: 'WIN',
    keys: [
      { t: 0, l: k([-0.2, 0.0, 1.55], UP, IN, 'S'), r: k([0.8, 0.2, 1.6], UP, IN, 'OPEN') },
      { t: 0.5, r: k([0.0, 0.35, 1.6], UP, IN, 'S') },
      { t: 0.9, r: k([0.45, 1.9, 1.5], UP, IN, 'S') },
    ],
  },
  lose: {
    id: 'lose',
    label: 'LOSE',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.15, 0.5, 1.5], [0, 0.3, 1], UP, 'V') },
      { t: 0.3, r: k([-0.15, 0.5, 1.5], [0, 0.3, 1], UP, 'V') },
      { t: 0.8, r: k([-0.15, 0.02, 1.5], DOWN, BACK, 'V') },
    ],
  },
  kitchen: {
    id: 'kitchen',
    label: 'KITCHEN',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.15, 0.05, 1.5], [-0.6, 0, 1], DOWN, 'K') },
      { t: 0.35, r: k([-0.15, 0.1, 1.5], [-0.6, 0, 1], UP, 'K') },
      { t: 0.7, r: k([-0.15, 0.05, 1.5], [-0.6, 0, 1], DOWN, 'K') },
    ],
  },
  pay: {
    id: 'pay',
    label: 'PAY',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.15, 0.05, 1.4], FWD, IN, 'POINT') },
      { t: 0.25, r: k([-0.15, 0.05, 1.4], FWD, IN, 'POINT') },
      { t: 0.8, r: k([0.1, 0.1, 2.0], FWD, IN, 'POINT') },
    ],
  },
  cost: {
    id: 'cost',
    label: 'COST',
    keys: [
      { t: 0, l: k([-0.15, 0.0, 1.5], UP, IN, 'FLAT'), r: k([0.05, 0.4, 1.55], FWD, DOWN, 'X') },
      { t: 0.25, r: k([0.05, 0.4, 1.55], FWD, DOWN, 'X') },
      { t: 0.75, r: k([0.05, -0.25, 1.55], FWD, DOWN, 'X') },
    ],
  },
  send: {
    id: 'send',
    label: 'SEND',
    keys: [
      { t: 0, l: k([-0.1, -0.05, 1.45], [0.6, 0, 1], DOWN, 'FLAT'), r: k([-0.05, 0.15, 1.45], DOWN, BACK, 'BENT') },
      { t: 0.25, r: k([-0.05, 0.15, 1.45], DOWN, BACK, 'BENT') },
      { t: 0.75, r: k([0.15, 0.25, 2.0], FWD, DOWN, 'FLAT') },
    ],
  },
  hour: {
    id: 'hour',
    label: 'HOUR',
    keys: [
      { t: 0, l: k([-0.15, 0.1, 1.55], UP, OUT, 'FLAT'), r: k([-0.05, 0.4, 1.65], UP, IN, 'POINT') },
      { t: 0.35, r: k([0.15, 0.1, 1.65], [0.7, 0.3, 0], IN, 'POINT') },
      { t: 0.7, r: k([-0.05, -0.2, 1.65], DOWN, IN, 'POINT') },
      { t: 1.05, r: k([-0.25, 0.1, 1.65], [-0.7, 0.3, 0], IN, 'POINT') },
      { t: 1.4, r: k([-0.05, 0.4, 1.65], UP, IN, 'POINT') },
    ],
  },
  minute: {
    id: 'minute',
    label: 'MINUTE',
    keys: [
      { t: 0, l: k([-0.15, 0.1, 1.55], UP, OUT, 'FLAT'), r: k([-0.05, 0.35, 1.65], UP, IN, 'POINT') },
      { t: 0.3, r: k([-0.05, 0.35, 1.65], UP, IN, 'POINT') },
      { t: 0.7, r: k([-0.05, 0.3, 1.8], [0, 0.6, 0.8], IN, 'POINT') },
    ],
  },
  // ---- Ninth batch: nature, time words, describing, school, sports and money ----
  tree: {
    id: 'tree',
    label: 'TREE',
    keys: [
      { t: 0, l: k([0.3, -0.4, 1.35], OUT, DOWN, 'FLAT'), r: k([0.65, 1.0, 1.4], UP, FWD, 'OPEN') },
      { t: 0.3, r: k([0.65, 1.0, 1.4], UP, IN, 'OPEN') },
      { t: 0.6, r: k([0.65, 1.0, 1.4], UP, FWD, 'OPEN') },
      { t: 0.9, r: k([0.65, 1.0, 1.4], UP, IN, 'OPEN') },
    ],
  },
  flower: {
    id: 'flower',
    label: 'FLOWER',
    keys: [
      { t: 0, r: k([0.15, 1.0, 1.5], UP, BACK, 'FLAT_O') },
      { t: 0.3, r: k([0.15, 1.0, 1.5], UP, BACK, 'FLAT_O') },
      { t: 0.85, r: k([-0.15, 1.0, 1.5], UP, BACK, 'FLAT_O') },
    ],
  },
  cow: {
    id: 'cow',
    label: 'COW',
    keys: [
      { t: 0, r: k([0.6, 1.65, 1.2], UP, FWD, 'Y') },
      { t: 0.3, r: k([0.6, 1.65, 1.2], [0.5, 1, 0], FWD, 'Y') },
      { t: 0.6, r: k([0.6, 1.65, 1.2], UP, FWD, 'Y') },
      { t: 0.9, r: k([0.6, 1.65, 1.2], [0.5, 1, 0], FWD, 'Y') },
    ],
  },
  pig: {
    id: 'pig',
    label: 'PIG',
    keys: [
      { t: 0, r: k([0.1, 0.72, 1.4], IN, DOWN, 'FLAT') },
      { t: 0.25, r: k([0.1, 0.72, 1.4], IN, DOWN, 'BENT') },
      { t: 0.5, r: k([0.1, 0.72, 1.4], IN, DOWN, 'FLAT') },
      { t: 0.75, r: k([0.1, 0.72, 1.4], IN, DOWN, 'BENT') },
    ],
  },
  bear: {
    id: 'bear',
    label: 'BEAR',
    keys: [
      { t: 0, r: k([-0.55, 0.3, 1.05], [-0.6, 0.8, 0], BACK, 'CLAW'), l: k([0.55, 0.3, 1.15], [0.6, 0.8, 0], BACK, 'CLAW') },
      { t: 0.25, r: k([-0.55, 0.18, 1.05], [-0.6, 0.8, 0], BACK, 'S'), l: k([0.55, 0.18, 1.15], [0.6, 0.8, 0], BACK, 'S') },
      { t: 0.5, r: k([-0.55, 0.3, 1.05], [-0.6, 0.8, 0], BACK, 'CLAW'), l: k([0.55, 0.3, 1.15], [0.6, 0.8, 0], BACK, 'CLAW') },
      { t: 0.75, r: k([-0.55, 0.18, 1.05], [-0.6, 0.8, 0], BACK, 'S'), l: k([0.55, 0.18, 1.15], [0.6, 0.8, 0], BACK, 'S') },
    ],
  },
  medicine: {
    id: 'medicine',
    label: 'MEDICINE',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.1, 0.0, 1.5], DOWN, DOWN, 'MIDDLE') },
      { t: 0.25, r: k([0.0, 0.0, 1.6], DOWN, DOWN, 'MIDDLE') },
      { t: 0.5, r: k([-0.1, 0.0, 1.7], DOWN, DOWN, 'MIDDLE') },
      { t: 0.75, r: k([-0.2, 0.0, 1.6], DOWN, DOWN, 'MIDDLE') },
      { t: 1.0, r: k([-0.1, 0.0, 1.5], DOWN, DOWN, 'MIDDLE') },
    ],
  },
  soon: {
    id: 'soon',
    label: 'SOON',
    keys: [
      { t: 0, r: k([0.1, 0.78, 1.55], UP, BACK, 'F') },
      { t: 0.25, r: k([0.1, 0.78, 1.42], UP, BACK, 'F') },
      { t: 0.5, r: k([0.1, 0.78, 1.55], UP, BACK, 'F') },
      { t: 0.75, r: k([0.1, 0.78, 1.42], UP, BACK, 'F') },
    ],
  },
  before: {
    id: 'before',
    label: 'BEFORE',
    keys: [
      { t: 0, l: k([-0.1, 0.1, 1.75], UP, BACK, 'FLAT'), r: k([0.05, 0.1, 1.65], UP, BACK, 'FLAT') },
      { t: 0.25, r: k([0.05, 0.1, 1.65], UP, BACK, 'FLAT') },
      { t: 0.85, r: k([0.15, 0.1, 1.2], UP, BACK, 'FLAT') },
    ],
  },
  after: {
    id: 'after',
    label: 'AFTER',
    keys: [
      { t: 0, l: k([-0.15, 0.0, 1.5], OUT, BACK, 'FLAT'), r: k([0.0, 0.15, 1.4], IN, DOWN, 'FLAT') },
      { t: 0.25, r: k([0.0, 0.15, 1.4], IN, DOWN, 'FLAT') },
      { t: 0.85, r: k([0.0, 0.15, 1.95], IN, DOWN, 'FLAT') },
    ],
  },
  next: {
    id: 'next',
    label: 'NEXT',
    keys: [
      { t: 0, l: k([-0.1, 0.1, 1.55], UP, IN, 'FLAT'), r: k([0.05, 0.1, 1.35], UP, IN, 'FLAT') },
      { t: 0.25, r: k([0.05, 0.1, 1.35], UP, IN, 'FLAT') },
      { t: 0.55, r: k([0.05, 0.45, 1.6], [0, 0.5, 1], DOWN, 'FLAT') },
      { t: 0.85, r: k([0.05, 0.1, 1.85], UP, IN, 'FLAT') },
    ],
  },
  believe: {
    id: 'believe',
    label: 'BELIEVE',
    keys: [
      { t: 0, r: k([0.45, 1.6, 1.4], UP, IN, 'POINT') },
      { t: 0.3, r: k([0.45, 1.6, 1.4], UP, IN, 'POINT') },
      { t: 0.85, l: k([-0.1, -0.05, 1.5], [0.6, 0, 1], UP, 'C'), r: k([-0.05, 0.05, 1.55], [-0.6, 0, 1], DOWN, 'C') },
      { t: 1.15, r: k([-0.05, 0.05, 1.55], [-0.6, 0, 1], DOWN, 'C') },
    ],
  },
  change: {
    id: 'change',
    label: 'CHANGE',
    keys: [
      { t: 0, r: k([0.15, 0.1, 1.6], FWD, IN, 'X'), l: k([-0.15, 0.1, 1.6], FWD, OUT, 'X') },
      { t: 0.25, r: k([0.15, 0.1, 1.6], FWD, IN, 'X'), l: k([-0.15, 0.1, 1.6], FWD, OUT, 'X') },
      { t: 0.85, r: k([0.15, 0.1, 1.6], FWD, OUT, 'X'), l: k([-0.15, 0.1, 1.6], FWD, IN, 'X') },
    ],
  },
  sell: {
    id: 'sell',
    label: 'SELL',
    keys: [
      { t: 0, r: k([0.4, 0.05, 1.5], DOWN, BACK, 'FLAT_O'), l: k([-0.4, 0.05, 1.5], DOWN, BACK, 'FLAT_O') },
      { t: 0.3, r: k([0.4, 0.1, 1.7], [0, -0.3, 1], DOWN, 'FLAT_O'), l: k([-0.4, 0.1, 1.7], [0, -0.3, 1], DOWN, 'FLAT_O') },
      { t: 0.6, r: k([0.4, 0.05, 1.5], DOWN, BACK, 'FLAT_O'), l: k([-0.4, 0.05, 1.5], DOWN, BACK, 'FLAT_O') },
      { t: 0.9, r: k([0.4, 0.1, 1.7], [0, -0.3, 1], DOWN, 'FLAT_O'), l: k([-0.4, 0.1, 1.7], [0, -0.3, 1], DOWN, 'FLAT_O') },
    ],
  },
  sing: {
    id: 'sing',
    label: 'SING',
    keys: [
      { t: 0, l: k([-0.2, 0.0, 1.4], OUT, UP, 'FLAT'), r: k([-0.35, 0.35, 1.55], IN, BACK, 'FLAT') },
      { t: 0.4, r: k([0.3, 0.35, 1.55], IN, BACK, 'FLAT') },
      { t: 0.8, r: k([-0.35, 0.35, 1.55], IN, BACK, 'FLAT') },
      { t: 1.2, r: k([0.3, 0.35, 1.55], IN, BACK, 'FLAT') },
    ],
  },
  cute: {
    id: 'cute',
    label: 'CUTE',
    keys: [
      { t: 0, r: k([0.1, 0.8, 1.42], UP, BACK, 'U') },
      { t: 0.3, r: k([0.1, 0.62, 1.42], UP, BACK, 'U') },
      { t: 0.5, r: k([0.1, 0.8, 1.42], UP, BACK, 'U') },
      { t: 0.8, r: k([0.1, 0.62, 1.42], UP, BACK, 'U') },
    ],
  },
  ugly: {
    id: 'ugly',
    label: 'UGLY',
    keys: [
      { t: 0, r: k([0.45, 1.2, 1.5], IN, DOWN, 'X') },
      { t: 0.25, r: k([0.45, 1.2, 1.5], IN, DOWN, 'X') },
      { t: 0.85, r: k([-0.3, 1.2, 1.5], IN, DOWN, 'X') },
    ],
  },
  tall: {
    id: 'tall',
    label: 'TALL',
    keys: [
      { t: 0, l: k([-0.15, 0.2, 1.55], UP, OUT, 'FLAT'), r: k([0.0, -0.05, 1.6], UP, IN, 'POINT') },
      { t: 0.25, r: k([0.0, -0.05, 1.6], UP, IN, 'POINT') },
      { t: 0.85, r: k([0.0, 0.75, 1.6], UP, IN, 'POINT') },
    ],
  },
  short: {
    id: 'short',
    label: 'SHORT',
    keys: [
      { t: 0, r: k([0.7, -0.35, 1.6], FWD, DOWN, 'FLAT') },
      { t: 0.25, r: k([0.7, -0.5, 1.6], FWD, DOWN, 'FLAT') },
      { t: 0.5, r: k([0.7, -0.35, 1.6], FWD, DOWN, 'FLAT') },
      { t: 0.75, r: k([0.7, -0.5, 1.6], FWD, DOWN, 'FLAT') },
    ],
  },
  heavy: {
    id: 'heavy',
    label: 'HEAVY',
    keys: [
      { t: 0, r: k([0.45, 0.25, 1.6], FWD, UP, 'CLAW'), l: k([-0.45, 0.25, 1.6], FWD, UP, 'CLAW') },
      { t: 0.25, r: k([0.45, 0.25, 1.6], FWD, UP, 'CLAW'), l: k([-0.45, 0.25, 1.6], FWD, UP, 'CLAW') },
      { t: 0.75, r: k([0.45, -0.3, 1.6], FWD, UP, 'CLAW'), l: k([-0.45, -0.3, 1.6], FWD, UP, 'CLAW') },
    ],
  },
  strong: {
    id: 'strong',
    label: 'STRONG',
    keys: [
      { t: 0, r: k([0.6, 0.4, 1.35], UP, BACK, 'S'), l: k([-0.6, 0.4, 1.35], UP, BACK, 'S') },
      { t: 0.25, r: k([0.6, 0.4, 1.35], UP, BACK, 'S'), l: k([-0.6, 0.4, 1.35], UP, BACK, 'S') },
      { t: 0.75, r: k([0.6, 0.0, 1.65], [0, 0.4, 1], IN, 'S'), l: k([-0.6, 0.0, 1.65], [0, 0.4, 1], OUT, 'S') },
    ],
  },
  warm: {
    id: 'warm',
    label: 'WARM',
    keys: [
      { t: 0, r: k([0.1, 0.8, 1.5], UP, BACK, 'O') },
      { t: 0.3, r: k([0.1, 0.8, 1.5], UP, BACK, 'O') },
      { t: 1.0, r: k([0.25, 1.0, 1.85], UP, BACK, 'OPEN') },
    ],
  },
  class: {
    id: 'class',
    label: 'CLASS',
    keys: [
      { t: 0, r: k([0.2, 0.2, 1.7], UP, FWD, 'C'), l: k([-0.2, 0.2, 1.7], UP, FWD, 'C') },
      { t: 0.45, r: k([0.75, 0.2, 1.55], UP, [0.5, 0, -0.5], 'C'), l: k([-0.75, 0.2, 1.55], UP, [-0.5, 0, -0.5], 'C') },
      { t: 0.9, r: k([0.2, 0.2, 1.3], UP, BACK, 'C'), l: k([-0.2, 0.2, 1.3], UP, BACK, 'C') },
    ],
  },
  test: {
    id: 'test',
    label: 'TEST',
    keys: [
      { t: 0, r: k([0.45, 0.6, 1.6], UP, FWD, 'POINT'), l: k([-0.45, 0.6, 1.6], UP, FWD, 'POINT') },
      { t: 0.35, r: k([0.45, 0.25, 1.6], [0, 0.3, 1], DOWN, 'X'), l: k([-0.45, 0.25, 1.6], [0, 0.3, 1], DOWN, 'X') },
      { t: 0.8, r: k([0.5, -0.2, 1.7], [0, -0.4, 1], DOWN, 'OPEN'), l: k([-0.5, -0.2, 1.7], [0, -0.4, 1], DOWN, 'OPEN') },
    ],
  },
  college: {
    id: 'college',
    label: 'COLLEGE',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.15, 0.0, 1.5], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 0.3, r: k([-0.15, 0.0, 1.5], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 0.65, r: k([0.05, 0.4, 1.6], [-0.6, 0, 1], DOWN, 'FLAT') },
      { t: 1.0, r: k([0.25, 0.7, 1.55], [-0.6, 0, 1], DOWN, 'FLAT') },
    ],
  },
  world: {
    id: 'world',
    label: 'WORLD',
    keys: [
      { t: 0, r: k([0.15, 0.3, 1.6], UP, IN, 'W'), l: k([-0.15, 0.0, 1.6], UP, OUT, 'W') },
      { t: 0.4, r: k([0.15, 0.15, 1.85], UP, IN, 'W'), l: k([-0.15, 0.15, 1.4], UP, OUT, 'W') },
      { t: 0.8, r: k([0.15, 0.0, 1.6], UP, IN, 'W'), l: k([-0.15, 0.3, 1.6], UP, OUT, 'W') },
      { t: 1.2, r: k([0.15, 0.15, 1.4], UP, IN, 'W'), l: k([-0.15, 0.15, 1.85], UP, OUT, 'W') },
    ],
  },
  sport: {
    id: 'sport',
    label: 'SPORTS',
    keys: [
      { t: 0, r: k([0.3, 0.1, 1.4], UP, BACK, 'A'), l: k([-0.3, 0.1, 1.7], UP, BACK, 'A') },
      { t: 0.3, r: k([0.3, 0.1, 1.7], UP, BACK, 'A'), l: k([-0.3, 0.1, 1.4], UP, BACK, 'A') },
      { t: 0.6, r: k([0.3, 0.1, 1.4], UP, BACK, 'A'), l: k([-0.3, 0.1, 1.7], UP, BACK, 'A') },
      { t: 0.9, r: k([0.3, 0.1, 1.7], UP, BACK, 'A'), l: k([-0.3, 0.1, 1.4], UP, BACK, 'A') },
    ],
  },
  ball: {
    id: 'ball',
    label: 'BALL',
    keys: [
      { t: 0, r: k([0.3, 0.1, 1.6], [-0.3, 0.6, 0.6], IN, 'CLAW'), l: k([-0.3, 0.1, 1.6], [0.3, 0.6, 0.6], OUT, 'CLAW') },
      { t: 0.3, r: k([0.2, 0.1, 1.6], [-0.3, 0.6, 0.6], IN, 'CLAW'), l: k([-0.2, 0.1, 1.6], [0.3, 0.6, 0.6], OUT, 'CLAW') },
      { t: 0.6, r: k([0.3, 0.1, 1.6], [-0.3, 0.6, 0.6], IN, 'CLAW'), l: k([-0.3, 0.1, 1.6], [0.3, 0.6, 0.6], OUT, 'CLAW') },
      { t: 0.9, r: k([0.2, 0.1, 1.6], [-0.3, 0.6, 0.6], IN, 'CLAW'), l: k([-0.2, 0.1, 1.6], [0.3, 0.6, 0.6], OUT, 'CLAW') },
    ],
  },
  rich: {
    id: 'rich',
    label: 'RICH',
    keys: [
      { t: 0, l: k(LEFT_PALM, [0.6, 0, 1], UP, 'FLAT'), r: k([-0.15, -0.1, 1.5], UP, IN, 'S') },
      { t: 0.25, r: k([-0.15, -0.1, 1.5], UP, IN, 'S') },
      { t: 0.85, r: k([-0.1, 0.5, 1.5], DOWN, DOWN, 'CLAW') },
    ],
  },
  poor: {
    id: 'poor',
    label: 'POOR',
    keys: [
      { t: 0, l: k([-0.15, 0.1, 1.4], OUT, BACK, 'S'), r: k([0.45, -0.15, 1.3], DOWN, BACK, 'OPEN') },
      { t: 0.3, r: k([0.45, -0.4, 1.3], DOWN, BACK, 'O') },
      { t: 0.55, r: k([0.45, -0.15, 1.3], DOWN, BACK, 'OPEN') },
      { t: 0.85, r: k([0.45, -0.4, 1.3], DOWN, BACK, 'O') },
    ],
  },
  seeyoulater: {
    id: 'seeyoulater',
    label: 'SEE YOU LATER',
    keys: [], // built from SEE, YOU and LATER below
  },
  // Letters that move, traced where she fingerspells
  // J: the little finger draws the hook, dipping down and then scooping in toward her
  'letter-j': {
    id: 'letter-j',
    label: 'J',
    keys: [
      { t: 0, r: k(SPELL, UP, FWD, 'I') },
      { t: 0.35, r: k([1.45, 0.5, 1.4], [0.05, 0.45, 0.9], [0.3, -0.85, 0.45], 'I') },
      { t: 0.6, r: k([1.3, 0.42, 1.4], [-0.5, 0.35, 0.8], [-0.75, -0.55, -0.25], 'I') },
      { t: 0.9, r: k([1.15, 0.5, 1.35], [-0.35, 0.95, 0.1], BACK, 'I') },
    ],
  },
  // Z: the pointer aims forward, so its tip draws the three strokes
  'letter-z': {
    id: 'letter-z',
    label: 'Z',
    keys: [
      { t: 0, r: k([1.1, 0.75, 1.4], [0, 0.55, 0.83], [0, -0.83, 0.55], 'POINT') },
      { t: 0.4, r: k([1.65, 0.75, 1.4], [0, 0.55, 0.83], [0, -0.83, 0.55], 'POINT') },
      { t: 0.85, r: k([1.1, 0.35, 1.4], [0, 0.55, 0.83], [0, -0.83, 0.55], 'POINT') },
      { t: 1.25, r: k([1.65, 0.35, 1.4], [0, 0.55, 0.83], [0, -0.83, 0.55], 'POINT') },
    ],
  },
};

/**
 * Letters that don't face the viewer fingers-up: her arm turns the hand to point the real way.
 * G and H point across her body, P and Q point down, C and O are shown from the side so the
 * curve reads. Positions are the palm centre, as for signs.
 */
export const LETTER_AIMS: Record<string, { pos: V3; fingers: V3; palm: V3 }> = {
  G: { pos: [1.1, 0.5, 1.4], fingers: [-1, 0, 0.15], palm: [0.1, 0, -1] },
  H: { pos: [1.1, 0.5, 1.4], fingers: [-1, 0, 0.15], palm: [0.1, 0, -1] },
  P: { pos: [1.2, 0.35, 1.5], fingers: [-0.1, -0.75, 0.65], palm: [-0.9, -0.2, -0.3] },
  Q: { pos: [1.2, 0.35, 1.45], fingers: [-0.15, -1, 0.2], palm: [-0.3, 0.1, -1] },
  C: { pos: [1.4, 0.7, 1.35], fingers: [0, 1, 0], palm: [-0.7, 0, 0.7] },
  O: { pos: [1.4, 0.7, 1.35], fingers: [0, 1, 0], palm: [-0.85, 0, 0.5] },
};

/**
 * Joins signs one after another into a single flowing sign, the hands moving straight from
 * the end of one to the start of the next (for phrases like SEE YOU LATER).
 */
export function composeSigns(signs: AvatarSign[], label?: string): AvatarSign {
  if (signs.length === 1) return signs[0];
  const keys: SignKey[] = [];
  let offset = 0;
  let leftUsed = false;
  signs.forEach((s, i) => {
    if (i) offset += travelTime(signs[i - 1], s);
    if (s.keys.some((key) => key.l)) leftUsed = true;
    for (const key of s.keys) keys.push({ ...key, t: key.t + offset });
    offset += s.keys[s.keys.length - 1]?.t ?? 0;
  });
  // A left hand used in one part stays where it was during the others, rather than snapping away
  if (leftUsed && !keys[0].l) {
    const firstLeft = keys.find((key) => key.l)?.l;
    if (firstLeft) keys[0] = { ...keys[0], l: firstLeft };
  }
  return {
    id: signs.map((s) => s.id).join('+'),
    label: label ?? signs.map((s) => s.label).join(' '),
    keys,
  };
}
// The face that goes with each sign
const SIGN_FACES: Record<string, FaceExpression> = {
  hello: 'smile',
  hi: 'smile',
  thankyou: 'happy',
  please: 'plead',
  sorry: 'sad',
  yes: 'yes',
  no: 'no',
  what: 'wh',
  how: 'wh',
  nice: 'happy',
  meet: 'happy',
  good: 'happy',
  morning: 'happy',
  night: 'calm',
  later: 'happy',
  excuseme: 'concern',
  iloveyou: 'smile',
  help: 'concern',
  understand: 'aha',
  friend: 'happy',
  fine: 'happy',
  bye: 'smile',
  welcome: 'smile',
  where: 'wh',
  who: 'wh',
  when: 'wh',
  why: 'wh',
  love: 'smile',
  happy: 'smile',
  sad: 'sad',
  tired: 'sad',
  hungry: 'plead',
  thirsty: 'plead',
  sick: 'sad',
  again: 'yn',
  stop: 'no',
  family: 'happy',
  mother: 'happy',
  father: 'happy',
  home: 'calm',
  like: 'smile',
  dontknow: 'no',
  think: 'wh',
  forget: 'concern',
  cold: 'sad',
  hot: 'concern',
  baby: 'smile',
  hurt: 'sad',
  question: 'yn',
  maybe: 'concern',
  sleep: 'calm',
  play: 'smile',
  music: 'happy',
  true: 'yes',
  know: 'aha',
  angry: 'no',
  scared: 'concern',
  look: 'aha',
  hear: 'yn',
  give: 'smile',
  dog: 'smile',
  bed: 'calm',
  always: 'yes',
  never: 'no',
  different: 'concern',
  bad: 'no',
  big: 'aha',
  small: 'calm',
  beautiful: 'smile',
  easy: 'happy',
  hard: 'concern',
  ready: 'yn',
  wrong: 'no',
  right: 'yes',
  excited: 'smile',
  bored: 'sad',
  cry: 'sad',
  laugh: 'smile',
  late: 'concern',
  apple: 'happy',
  candy: 'smile',
  ask: 'yn',
  find: 'aha',
  lost: 'concern',
  wake: 'aha',
  dirty: 'no',
  new: 'happy',
  young: 'happy',
  fast: 'aha',
  quiet: 'calm',
  icecream: 'smile',
  cookie: 'smile',
  nothing: 'no',
  visit: 'happy',
  rain: 'calm',
  sun: 'smile',
  bird: 'happy',
  grandmother: 'smile',
  grandfather: 'smile',
  children: 'smile',
  worried: 'concern',
  surprised: 'aha',
  proud: 'happy',
  together: 'smile',
  birthday: 'smile',
  party: 'smile',
  game: 'happy',
  gift: 'smile',
  problem: 'concern',
  idea: 'aha',
  orange: 'happy',
  remember: 'aha',
  hope: 'plead',
  emergency: 'concern',
  lonely: 'sad',
  nervous: 'concern',
  win: 'happy',
  lose: 'sad',
  police: 'calm',
  nurse: 'calm',
  flower: 'smile',
  cow: 'happy',
  bear: 'aha',
  medicine: 'concern',
  soon: 'yes',
  believe: 'yes',
  sing: 'smile',
  cute: 'smile',
  ugly: 'no',
  heavy: 'concern',
  strong: 'yes',
  warm: 'calm',
  test: 'concern',
  sport: 'happy',
  rich: 'happy',
  poor: 'sad',
};
// Signs from batch 10 onward live in avatarSignsExtra.ts
Object.assign(AVATAR_SIGNS, EXTRA_SIGNS);
Object.assign(SIGN_FACES, EXTRA_FACES);
for (const [id, s] of Object.entries(AVATAR_SIGNS)) {
  if (s.keys.length) s.keys[0] = { ...s.keys[0], face: SIGN_FACES[s.id] ?? 'neutral' };
  // Keep moving through the sign, no faster than a person can (J and Z are drawn at their own pace)
  if (!id.startsWith('letter-')) AVATAR_SIGNS[id] = humanPace(trimHolds(s));
}

AVATAR_SIGNS.seeyoulater = composeSigns(
  [AVATAR_SIGNS.see, AVATAR_SIGNS.you, AVATAR_SIGNS.later],
  'SEE YOU LATER'
);
AVATAR_SIGNS.seeyoulater.id = 'seeyoulater';

/**
 * Words and phrases with a sign. A phrase maps to the signs it is made of, in ASL order.
 * Keys are lower case, letters and spaces only.
 */
export const DICTIONARY: Record<string, string[]> = {
  ...EXTRA_DICTIONARY,
  hello: ['hello'],
  hi: ['hi'],
  hey: ['hi'],
  'thank you': ['thankyou'],
  'thank you very much': ['thankyou'],
  thanks: ['thankyou'],
  please: ['please'],
  sorry: ['sorry'],
  'i am sorry': ['sorry'],
  'im sorry': ['sorry'],
  yes: ['yes'],
  yeah: ['yes'],
  no: ['no'],
  you: ['you'],
  your: ['you'],
  yours: ['you'],
  me: ['me'],
  i: ['me'],
  my: ['my'],
  mine: ['my'],
  name: ['name'],
  what: ['what'],
  how: ['how'],
  'how are you': ['how', 'you'],
  nice: ['nice'],
  meet: ['meet'],
  'nice to meet you': ['nice', 'meet', 'you'],
  'whats your name': ['you', 'name', 'what'],
  'what is your name': ['you', 'name', 'what'],
  'my name is': ['my', 'name'],
  'my name is whats yours': ['my', 'name', 'you', 'name', 'what'],
  whats: ['what'],
  good: ['good'],
  morning: ['morning'],
  night: ['night'],
  'good morning': ['good', 'morning'],
  'good night': ['good', 'night'],
  see: ['see'],
  later: ['later'],
  'see you later': ['seeyoulater'],
  'excuse me': ['excuseme'],
  'i love you': ['iloveyou'],
  'love you': ['iloveyou'],
  help: ['help'],
  'i need help': ['me', 'help'],
  'please help me': ['please', 'help', 'me'],
  'can you help me': ['you', 'help', 'me'],
  water: ['water'],
  'i need water': ['me', 'water'],
  bathroom: ['bathroom'],
  restroom: ['bathroom'],
  toilet: ['bathroom'],
  'where is the bathroom': ['bathroom', 'what'],
  understand: ['understand'],
  'i understand': ['understand'],
  friend: ['friend'],
  friends: ['friend'],
  wait: ['wait'],
  'please wait': ['please', 'wait'],
  fine: ['fine'],
  'i am fine': ['me', 'fine'],
  'im fine': ['me', 'fine'],
  okay: ['fine'],
  ok: ['fine'],
  'i am good': ['me', 'good'],
  'im good': ['me', 'good'],

  // Greetings and goodbyes
  bye: ['bye'],
  goodbye: ['bye'],
  'good bye': ['bye'],
  'see you tomorrow': ['see', 'you', 'tomorrow'],
  welcome: ['welcome'],
  'you are welcome': ['welcome'],
  'youre welcome': ['welcome'],
  'have a nice day': ['nice', 'bye'],

  // Questions
  where: ['where'],
  who: ['who'],
  when: ['when'],
  why: ['why'],
  'where are you': ['you', 'where'],
  'where are you going': ['you', 'go', 'where'],
  'who are you': ['you', 'who'],
  'what time is it': ['time', 'what'],
  'what do you want': ['you', 'want', 'what'],
  'what do you need': ['you', 'need', 'what'],
  'how was your day': ['you', 'how'],

  // Time
  time: ['time'],
  tomorrow: ['tomorrow'],
  now: ['now'],
  today: ['now'],
  'right now': ['now'],

  // Wants and needs
  want: ['want'],
  need: ['need'],
  'i want': ['me', 'want'],
  'i need': ['me', 'need'],
  'i want water': ['me', 'want', 'water'],
  eat: ['eat'],
  food: ['eat'],
  'lets eat': ['eat'],
  drink: ['drink'],
  'i want to eat': ['me', 'want', 'eat'],
  'i want a drink': ['me', 'want', 'drink'],
  more: ['more'],
  'more please': ['more', 'please'],
  'one more time': ['again'],
  again: ['again'],
  stop: ['stop'],
  'please stop': ['please', 'stop'],
  finish: ['finish'],
  finished: ['finish'],
  done: ['finish'],
  'i am done': ['me', 'finish'],
  'im done': ['me', 'finish'],

  // Feelings
  love: ['love'],
  happy: ['happy'],
  sad: ['sad'],
  tired: ['tired'],
  hungry: ['hungry'],
  thirsty: ['thirsty'],
  sick: ['sick'],
  'i am happy': ['me', 'happy'],
  'im happy': ['me', 'happy'],
  'i am sad': ['me', 'sad'],
  'im sad': ['me', 'sad'],
  'i am tired': ['me', 'tired'],
  'im tired': ['me', 'tired'],
  'i am hungry': ['me', 'hungry'],
  'im hungry': ['me', 'hungry'],
  'i am thirsty': ['me', 'thirsty'],
  'im thirsty': ['me', 'thirsty'],
  'i feel sick': ['me', 'sick'],
  'i am sick': ['me', 'sick'],
  'im sick': ['me', 'sick'],
  'are you okay': ['you', 'fine'],
  'are you ok': ['you', 'fine'],

  // Signing and learning
  deaf: ['deaf'],
  'i am deaf': ['me', 'deaf'],
  'im deaf': ['me', 'deaf'],
  sign: ['sign'],
  'sign language': ['sign'],
  'i use sign language': ['me', 'sign'],
  learn: ['learn'],
  'i am learning sign language': ['me', 'learn', 'sign'],
  'i am learning': ['me', 'learn'],
  'im learning': ['me', 'learn'],
  'i do not understand': ['me', 'understand', 'no'],
  'i dont understand': ['me', 'understand', 'no'],
  'can you repeat that': ['again', 'please'],
  'please repeat': ['again', 'please'],
  'please sign again': ['please', 'sign', 'again'],

  // Places and people
  go: ['go'],
  come: ['come'],
  'come here': ['come'],
  'lets go': ['go'],
  home: ['home'],
  'go home': ['go', 'home'],
  'i want to go home': ['me', 'want', 'go', 'home'],
  school: ['school'],
  work: ['work'],
  'go to school': ['go', 'school'],
  'go to work': ['go', 'work'],
  family: ['family'],
  'my family': ['my', 'family'],
  mother: ['mother'],
  mom: ['mother'],
  father: ['father'],
  dad: ['father'],
  'i love my family': ['me', 'love', 'my', 'family'],

  // Third batch: knowing and thinking
  know: ['know'],
  'i know': ['me', 'know'],
  'dont know': ['dontknow'],
  'i dont know': ['me', 'dontknow'],
  'i do not know': ['me', 'dontknow'],
  think: ['think'],
  'i think so': ['me', 'think'],
  'what do you think': ['you', 'think', 'what'],
  feel: ['feel'],
  'how do you feel': ['you', 'feel', 'how'],
  'i feel good': ['me', 'feel', 'good'],
  forget: ['forget'],
  forgot: ['forget'],
  'i forgot': ['me', 'forget'],
  question: ['question'],
  'i have a question': ['me', 'question'],
  maybe: ['maybe'],
  true: ['true'],
  really: ['true'],
  sure: ['true'],
  'are you sure': ['you', 'true'],
  like: ['like'],
  'i like it': ['me', 'like'],
  'i like you': ['me', 'like', 'you'],
  'do you like it': ['you', 'like'],

  // People and age
  old: ['old'],
  'how old are you': ['you', 'old', 'how'],
  baby: ['baby'],
  boy: ['boy'],
  girl: ['girl'],
  doctor: ['doctor'],
  'i need a doctor': ['me', 'need', 'doctor'],
  teach: ['teach'],
  teacher: ['teach', 'person'],
  cat: ['cat'],

  // Places, things and doing
  live: ['live'],
  'where do you live': ['you', 'live', 'where'],
  house: ['house'],
  car: ['car'],
  drive: ['car'],
  phone: ['phone'],
  'call me': ['phone', 'me'],
  book: ['book'],
  read: ['read'],
  write: ['write'],
  money: ['money'],
  play: ['play'],
  music: ['music'],
  sleep: ['sleep'],
  'go to sleep': ['go', 'sleep'],
  'i want to sleep': ['me', 'want', 'sleep'],
  with: ['with'],
  'with me': ['with', 'me'],
  'come with me': ['come', 'with', 'me'],
  slow: ['slow'],
  'slow down': ['slow'],
  'please slow down': ['please', 'slow'],
  'sign slower': ['sign', 'slow'],
  'please sign slower': ['please', 'sign', 'slow'],

  // Time
  day: ['day'],
  'good day': ['good', 'day'],
  yesterday: ['yesterday'],
  'see you yesterday': ['see', 'you', 'yesterday'],

  // How things are
  cold: ['cold'],
  hot: ['hot'],
  'i am cold': ['me', 'cold'],
  'im cold': ['me', 'cold'],
  'i am hot': ['me', 'hot'],
  'im hot': ['me', 'hot'],
  hurt: ['hurt'],
  pain: ['hurt'],
  'it hurts': ['hurt'],
  'i am hurt': ['me', 'hurt'],
  'im hurt': ['me', 'hurt'],

  // Fourth batch: people
  man: ['man'],
  woman: ['woman'],
  brother: ['brother'],
  sister: ['sister'],
  'my brother': ['my', 'brother'],
  'my sister': ['my', 'sister'],
  'my mom': ['my', 'mother'],
  'my dad': ['my', 'father'],
  'my friend': ['my', 'friend'],
  dog: ['dog'],
  'my dog': ['my', 'dog'],
  'i have a dog': ['me', 'dog'],

  // Feelings
  angry: ['angry'],
  mad: ['angry'],
  'i am angry': ['me', 'angry'],
  'im angry': ['me', 'angry'],
  scared: ['scared'],
  afraid: ['scared'],
  'i am scared': ['me', 'scared'],
  'im scared': ['me', 'scared'],
  'dont be scared': ['scared', 'no'],

  // Doing
  walk: ['walk'],
  'lets walk': ['walk'],
  sit: ['sit'],
  'sit down': ['sit'],
  'please sit down': ['please', 'sit'],
  stand: ['stand'],
  'stand up': ['stand'],
  look: ['look'],
  'look at me': ['look', 'me'],
  talk: ['talk'],
  'can we talk': ['talk', 'yes'],
  'lets talk': ['talk'],
  hear: ['hear'],
  listen: ['hear'],
  'can you hear me': ['you', 'hear', 'me'],
  'i cant hear you': ['me', 'hear', 'you', 'no'],
  open: ['open'],
  'open the door': ['open', 'door'],
  close: ['close'],
  'close the door': ['close', 'door'],
  give: ['give'],
  'give me': ['give', 'me'],
  buy: ['buy'],
  'i want to buy': ['me', 'want', 'buy'],
  wash: ['wash'],
  'wash your hands': ['wash'],
  cook: ['cook'],
  'lets cook': ['cook'],

  // Things
  milk: ['milk'],
  coffee: ['coffee'],
  'i want coffee': ['me', 'want', 'coffee'],
  'i want milk': ['me', 'want', 'milk'],
  bed: ['bed'],
  'go to bed': ['go', 'bed'],
  door: ['door'],

  // Time
  week: ['week'],
  'next week': ['week'],
  year: ['year'],
  afternoon: ['afternoon'],
  'good afternoon': ['good', 'afternoon'],
  always: ['always'],
  never: ['never'],
  'see you next week': ['see', 'you', 'week'],

  // Comparing
  same: ['same'],
  'me too': ['same'],
  'same here': ['same'],
  different: ['different'],

  // Fifth batch: describing
  bad: ['bad'],
  'not good': ['good', 'no'],
  big: ['big'],
  large: ['big'],
  small: ['small'],
  little: ['small'],
  beautiful: ['beautiful'],
  pretty: ['beautiful'],
  'you are beautiful': ['you', 'beautiful'],
  easy: ['easy'],
  'its easy': ['easy'],
  hard: ['hard'],
  difficult: ['hard'],
  'its hard': ['hard'],
  ready: ['ready'],
  'are you ready': ['you', 'ready'],
  'i am ready': ['me', 'ready'],
  'im ready': ['me', 'ready'],
  wrong: ['wrong'],
  'whats wrong': ['wrong', 'what'],
  'what is wrong': ['wrong', 'what'],
  right: ['right'],
  correct: ['right'],
  'thats right': ['right'],
  'you are right': ['you', 'right'],
  'youre right': ['you', 'right'],

  // Doing
  run: ['run'],
  dance: ['dance'],
  'lets dance': ['dance'],
  swim: ['swim'],
  'can you swim': ['you', 'swim'],
  try: ['try'],
  'try again': ['try', 'again'],
  'lets try': ['try'],
  make: ['make'],
  start: ['start'],
  begin: ['start'],
  'lets start': ['start'],

  // Places and things
  store: ['store'],
  shop: ['store'],
  'go to the store': ['go', 'store'],
  hospital: ['hospital'],
  'go to the hospital': ['go', 'hospital'],
  computer: ['computer'],
  paper: ['paper'],
  tea: ['tea'],
  bread: ['bread'],
  apple: ['apple'],
  candy: ['candy'],
  'i want tea': ['me', 'want', 'tea'],

  // Time
  month: ['month'],
  'next month': ['month'],
  late: ['late'],
  'i am late': ['me', 'late'],
  'im late': ['me', 'late'],
  'sorry i am late': ['sorry', 'me', 'late'],
  'sorry im late': ['sorry', 'me', 'late'],
  early: ['early'],

  // Feelings
  excited: ['excited'],
  'i am excited': ['me', 'excited'],
  'im excited': ['me', 'excited'],
  bored: ['bored'],
  'i am bored': ['me', 'bored'],
  'im bored': ['me', 'bored'],
  cry: ['cry'],
  crying: ['cry'],
  'dont cry': ['cry', 'no'],
  laugh: ['laugh'],
  funny: ['laugh'],
  'thats funny': ['laugh'],

  // Sixth batch: colours
  red: ['red'],
  blue: ['blue'],
  green: ['green'],
  black: ['black'],
  white: ['white'],

  // People
  person: ['person'],
  people: ['person'],
  everyone: ['person'],

  // Doing
  have: ['have'],
  'i have': ['me', 'have'],
  'do you have': ['you', 'have'],
  tell: ['tell'],
  'tell me': ['tell', 'me'],
  say: ['tell'],
  ask: ['ask'],
  'can i ask': ['me', 'ask'],
  show: ['show'],
  'show me': ['show', 'me'],
  find: ['find'],
  found: ['find'],
  'i found it': ['me', 'find'],
  lost: ['lost'],
  'i am lost': ['me', 'lost'],
  'im lost': ['me', 'lost'],
  'i lost it': ['me', 'lost'],
  take: ['take'],
  visit: ['visit'],
  'come visit': ['come', 'visit'],
  'wake up': ['wake'],
  wake: ['wake'],
  shower: ['shower'],
  'take a shower': ['shower'],
  'brush your teeth': ['teeth'],
  'brush teeth': ['teeth'],
  clean: ['clean'],
  'clean up': ['clean'],
  dirty: ['dirty'],
  fly: ['fly'],
  airplane: ['fly'],
  plane: ['fly'],

  // Describing
  new: ['new'],
  young: ['young'],
  fast: ['fast'],
  quick: ['fast'],
  quickly: ['fast'],
  quiet: ['quiet'],
  'be quiet': ['quiet'],
  'please be quiet': ['please', 'quiet'],
  nothing: ['nothing'],
  'its nothing': ['nothing'],

  // Places and food
  restaurant: ['restaurant'],
  'go to a restaurant': ['go', 'restaurant'],
  library: ['library'],
  'go to the library': ['go', 'library'],
  cookie: ['cookie'],
  cookies: ['cookie'],
  egg: ['egg'],
  eggs: ['egg'],
  'ice cream': ['icecream'],
  'i want ice cream': ['me', 'want', 'icecream'],

  // Seventh batch: weather
  rain: ['rain'],
  raining: ['rain'],
  'its raining': ['rain'],
  snow: ['snow'],
  snowing: ['snow'],
  'its snowing': ['snow'],
  sun: ['sun'],
  sunny: ['sun'],
  'its sunny': ['sun'],

  // Animals
  bird: ['bird'],
  horse: ['horse'],
  fish: ['fish'],

  // Family
  grandmother: ['grandmother'],
  grandma: ['grandmother'],
  grandfather: ['grandfather'],
  grandpa: ['grandfather'],
  son: ['son'],
  daughter: ['daughter'],
  children: ['children'],
  kids: ['children'],
  'my son': ['my', 'son'],
  'my daughter': ['my', 'daughter'],
  'my grandma': ['my', 'grandmother'],
  'my grandpa': ['my', 'grandfather'],
  'do you have kids': ['you', 'have', 'children'],

  // Feelings
  worried: ['worried'],
  worry: ['worried'],
  'dont worry': ['worried', 'no'],
  'i am worried': ['me', 'worried'],
  'im worried': ['me', 'worried'],
  surprised: ['surprised'],
  surprise: ['surprised'],
  proud: ['proud'],
  'i am proud of you': ['me', 'proud', 'you'],
  'im proud of you': ['me', 'proud', 'you'],

  // Places and getting around
  city: ['city'],
  town: ['city'],
  church: ['church'],
  together: ['together'],
  'lets go together': ['go', 'together'],
  train: ['train'],
  bike: ['bike'],
  bicycle: ['bike'],

  // Events and things
  birthday: ['birthday'],
  'happy birthday': ['happy', 'birthday'],
  party: ['party'],
  'lets party': ['party'],
  game: ['game'],
  'lets play a game': ['play', 'game'],
  movie: ['movie'],
  movies: ['movie'],
  'watch a movie': ['look', 'movie'],
  picture: ['picture'],
  photo: ['picture'],
  'take a picture': ['picture'],
  gift: ['gift'],
  present: ['gift'],
  problem: ['problem'],
  'no problem': ['problem', 'no'],
  'whats the problem': ['problem', 'what'],
  idea: ['idea'],
  'good idea': ['good', 'idea'],
  'i have an idea': ['me', 'have', 'idea'],

  // Eighth batch: food and meals
  banana: ['banana'],
  orange: ['orange'],
  juice: ['juice'],
  soup: ['soup'],
  chicken: ['chicken'],
  breakfast: ['eat', 'morning'],
  lunch: ['eat', 'afternoon'],
  dinner: ['eat', 'night'],
  supper: ['eat', 'night'],
  kitchen: ['kitchen'],
  'i want juice': ['me', 'want', 'juice'],
  'whats for dinner': ['eat', 'night', 'what'],
  'lets eat lunch': ['eat', 'afternoon'],
  'did you eat breakfast': ['you', 'eat', 'morning', 'finish'],

  // Home and clothes
  room: ['room'],
  'my room': ['my', 'room'],
  window: ['window'],
  'open the window': ['open', 'window'],
  'close the window': ['close', 'window'],
  table: ['table'],
  chair: ['chair'],
  shoes: ['shoes'],
  'put on your shoes': ['shoes'],
  clothes: ['clothes'],
  hat: ['hat'],

  // School and work
  remember: ['remember'],
  'i remember': ['me', 'remember'],
  'do you remember': ['you', 'remember'],
  hope: ['hope'],
  'i hope so': ['me', 'hope'],
  practice: ['practice'],
  'practice signing': ['practice', 'sign'],
  study: ['study'],
  'i need to study': ['me', 'need', 'study'],
  student: ['learn', 'person'],
  'i am a student': ['me', 'learn', 'person'],
  'im a student': ['me', 'learn', 'person'],
  pay: ['pay'],
  'i will pay': ['me', 'pay'],
  cost: ['cost'],
  price: ['cost'],
  'how much does it cost': ['cost', 'how'],
  'how much is it': ['cost', 'how'],
  send: ['send'],
  'send me': ['send', 'me'],
  hour: ['hour'],
  minute: ['minute'],
  'one minute': ['minute'],
  'wait a minute': ['wait', 'minute'],
  'in an hour': ['hour'],

  // Safety
  police: ['police'],
  'call the police': ['phone', 'police'],
  nurse: ['nurse'],
  emergency: ['emergency'],
  'its an emergency': ['emergency'],
  'call for help': ['phone', 'help'],

  // Feelings, winning and time
  lonely: ['lonely'],
  'i am lonely': ['me', 'lonely'],
  'im lonely': ['me', 'lonely'],
  nervous: ['nervous'],
  'i am nervous': ['me', 'nervous'],
  'im nervous': ['me', 'nervous'],
  win: ['win'],
  won: ['win'],
  'we won': ['win'],
  'you win': ['you', 'win'],
  lose: ['lose'],
  'we lost': ['lose'],
  weekend: ['week', 'finish'],
  'this weekend': ['now', 'week', 'finish'],
  tonight: ['now', 'night'],
  'see you tonight': ['see', 'you', 'now', 'night'],

  // Ninth batch: nature and animals
  tree: ['tree'],
  trees: ['tree'],
  flower: ['flower'],
  flowers: ['flower'],
  cow: ['cow'],
  pig: ['pig'],
  bear: ['bear'],

  // Health
  medicine: ['medicine'],
  'i need medicine': ['me', 'need', 'medicine'],
  'take your medicine': ['medicine'],

  // Time words
  soon: ['soon'],
  'see you soon': ['see', 'you', 'soon'],
  'coming soon': ['come', 'soon'],
  before: ['before'],
  after: ['after'],
  afterwards: ['after'],
  next: ['next'],
  'whats next': ['next', 'what'],
  'next time': ['next', 'time'],
  'see you next time': ['see', 'you', 'next', 'time'],

  // Thinking and doing
  believe: ['believe'],
  'i believe you': ['me', 'believe', 'you'],
  'i dont believe it': ['me', 'believe', 'no'],
  change: ['change'],
  sell: ['sell'],
  sing: ['sing'],
  song: ['sing'],
  'lets sing': ['sing'],

  // Describing
  cute: ['cute'],
  'so cute': ['cute'],
  ugly: ['ugly'],
  tall: ['tall'],
  short: ['short'],
  heavy: ['heavy'],
  strong: ['strong'],
  'you are strong': ['you', 'strong'],
  warm: ['warm'],
  'its warm': ['warm'],
  rich: ['rich'],
  poor: ['poor'],

  // School, places and sports
  class: ['class'],
  'go to class': ['go', 'class'],
  test: ['test'],
  exam: ['test'],
  quiz: ['test'],
  'i have a test': ['me', 'have', 'test'],
  homework: ['home', 'work'],
  'do your homework': ['home', 'work'],
  college: ['college'],
  university: ['college'],
  world: ['world'],
  earth: ['world'],
  sport: ['sport'],
  sports: ['sport'],
  'do you like sports': ['you', 'like', 'sport'],
  ball: ['ball'],
  'play ball': ['play', 'ball'],
};

/** Little words ASL leaves out ("nice TO meet you"), skipped when the rest has signs. */
const DROPPED = new Set(['to', 'are', 'is', 'am', 'the', 'a', 'an', 'be', 'been', 'being', 'do', 'does', 'did', 'was', 'were', 'of', 'as', 'ever', 'lets']);

/** "Too" next to these means ALSO, not TOO MUCH */
const ALSO_BEFORE = new Set(['i', 'you', 'he', 'she', 'we', 'they', 'me', 'him', 'her', 'us', 'them', 'it']);
const ALSO_AFTER = new Set(['and', 'but', 'because', 'so', 'if', 'when', 'please', 'thanks', 'thank']);

const normalise = (text: string) =>
  text
    .toLowerCase()
    // Without the apostrophe these read as other words: "I'll" as "ill", "we'll" as "well"
    .replace(/\b(i|we|he|she)[’']ll\b/g, '$1 will')
    .replace(/\b(i|we|she)[’']d\b/g, '$1 would')
    .replace(/\bwe[’']re\b/g, 'we are')
    // "mom's car" → MOM CAR; "that's" and "what's" have their own entries
    .replace(/\b(?!let[’'])([a-z]+)[’']s\b/g, (_, w: string) => (Object.hasOwn(DICTIONARY, `${w}s`) ? `${w}s` : w))
    .replace(/[’']/g, '')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export type SignStep =
  | { kind: 'sign'; sign: AvatarSign; text: string }
  | { kind: 'spell'; text: string };

/**
 * Splits text into whole signs (longest phrase first) and words to fingerspell.
 * "NICE TO MEET YOU ALEX" → NICE, MEET, YOU, then A-L-E-X spelled.
 */
export function planSigning(text: string): SignStep[] {
  const words = normalise(text).split(' ').filter(Boolean);
  const steps: SignStep[] = [];
  const anySign = words.some((w) => Object.hasOwn(DICTIONARY, w));
  let i = 0;
  while (i < words.length) {
    let matched = 0;
    for (let n = Math.min(5, words.length - i); n >= 1; n--) {
      const phrase = words.slice(i, i + n).join(' ');
      // "Too" before another word is TOO MUCH ("too deep"); at the end, or after a pronoun, it is ALSO ("you too, Mom")
      const key =
        phrase === 'too' && i < words.length - 1 && !ALSO_BEFORE.has(words[i - 1]) && !ALSO_AFTER.has(words[i + 1])
          ? 'too much'
          : phrase;
      const signs = Object.hasOwn(DICTIONARY, key) ? DICTIONARY[key] : null;
      if (signs) {
        for (const id of signs) steps.push({ kind: 'sign', sign: AVATAR_SIGNS[id], text: AVATAR_SIGNS[id].label });
        matched = n;
        break;
      }
    }
    if (matched) {
      i += matched;
      continue;
    }
    if (!(anySign && DROPPED.has(words[i]))) steps.push({ kind: 'spell', text: words[i].toUpperCase() });
    i++;
  }
  return steps;
}

/** The signs for a phrase, if every word of it has one (for the Learn phrase list). */
export function signsForPhrase(text: string): AvatarSign[] | null {
  const steps = planSigning(text);
  if (!steps.length || steps.some((s) => s.kind === 'spell')) return null;
  return steps.map((s) => (s as { sign: AvatarSign }).sign);
}

/** Scrolls the avatar into view if it is off screen (on phones it sits above the page's tools). */
export function showAvatar(): void {
  if (typeof document === 'undefined') return;
  const stage = document.querySelector('[data-avatar-stage]');
  if (!stage) return;
  const r = stage.getBoundingClientRect();
  const visible = r.bottom > 80 && r.top < window.innerHeight - 80;
  if (!visible) {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    stage.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  }
}

/**
 * Signs a phrase on the avatar if every word of it has a sign. Returns whether it did.
 * (Talk handles mixed text itself, spelling the words with no sign.)
 */
export function playPhrase(text: string, speed = 1, reveal = false): boolean {
  const signs = signsForPhrase(text);
  if (!signs) return false;
  playAvatarSign({ ...composeSigns(signs), mood: sentenceMood(text) }, speed);
  if (reveal) showAvatar();
  return true;
}

/** Time the avatar needs for a sign, in seconds, including easing in and out. */
export const SIGN_EASE_IN = 0.75;
export const SIGN_EASE_OUT = 0.8;
export function signDuration(sign: AvatarSign, speed = 1): number {
  const last = sign.keys[sign.keys.length - 1]?.t ?? 0;
  return SIGN_EASE_IN + Math.max(0, last / speed - startOverlap(sign)) + SIGN_EASE_OUT;
}

// A tiny message line from the app to the avatar on screen
export interface SignFlow {
  /** Seconds to move into the sign from wherever the hands are */
  lead?: number;
  /** Another sign or letter follows: keep the hands up for it instead of lowering them */
  more?: boolean;
}
type Listener = (sign: AvatarSign, speed: number, flow: SignFlow) => void;
const listeners = new Set<Listener>();

/** Ask the avatar to sign this. `speed` 1 is normal; 0.5 is half speed. */
export function playAvatarSign(sign: AvatarSign, speed = 1, flow: SignFlow = {}): void {
  listeners.forEach((f) => f(sign, speed, flow));
}

// Signs that are about to be played: the avatar works out their arm poses in spare moments, so
// nothing has to wait for them mid-sentence
type PrepareListener = (signs: AvatarSign[]) => void;
const prepareListeners = new Set<PrepareListener>();
export function prepareAvatarSigns(signs: AvatarSign[]): void {
  prepareListeners.forEach((f) => f(signs));
}
export function onPrepareSigns(f: PrepareListener): () => void {
  prepareListeners.add(f);
  return () => prepareListeners.delete(f);
}

// A sentence's mood (a question) shows on her face across all its signs and spelled words
type MoodListener = (mood: FaceExpression | null) => void;
const moodListeners = new Set<MoodListener>();
export function setAvatarMood(mood: FaceExpression | null): void {
  moodListeners.forEach((f) => f(mood));
}
export function onAvatarMood(f: MoodListener): () => void {
  moodListeners.add(f);
  return () => moodListeners.delete(f);
}

// A sentence being signed or spelled out: the camera stays close through its pauses, however slow
type StepListener = (seconds: number) => void;
const stepListeners = new Set<StepListener>();
/** Another step of a sentence has begun and will last this long. */
export function sentenceStep(seconds: number): void {
  stepListeners.forEach((f) => f(seconds));
}
export function onSentenceStep(f: StepListener): () => void {
  stepListeners.add(f);
  return () => stepListeners.delete(f);
}

/** The face a whole sentence needs: wh-questions lower the brows, other questions raise them. */
export function sentenceMood(text: string): FaceExpression | null {
  const words = normalise(text).split(' ');
  if (['what', 'whats', 'where', 'who', 'when', 'why', 'how', 'which'].some((w) => words.includes(w))) return 'wh';
  if (text.trim().endsWith('?')) return 'yn';
  return null;
}

export function onAvatarSign(f: Listener): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
