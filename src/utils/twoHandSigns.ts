/**
 * Two-handed signs read with two gloves. The right glove makes a hand shape while the left glove
 * holds another; the pair means a whole word. The gloves only feel finger bends (not movement),
 * so each sign here is told apart by its two hand shapes. Letters the glove can't tell apart
 * (like U and V) count as the same shape.
 */
import { lookAlikes } from './wordSuggest.ts';

export interface TwoHandSign {
  word: string;
  /** Right (main) hand shape, as a letter */
  right: string;
  /** Left hand shape, as a letter */
  left: string;
  /** How to make it, in plain words */
  how: string;
}

export const TWO_HAND_SIGNS: TwoHandSign[] = [
  { word: 'help', right: 'a', left: 'b', how: 'Right fist (thumb up) resting on a flat left hand' },
  { word: 'school', right: 'b', left: 'b', how: 'Both hands flat, right clapping onto left' },
  { word: 'work', right: 's', left: 's', how: 'Both fists, right tapping the back of the left' },
  { word: 'time', right: 'x', left: 's', how: 'Right hooked finger tapping a left fist (the wrist)' },
  { word: 'friend', right: 'x', left: 'x', how: 'Both index fingers hooked together' },
  { word: 'name', right: 'u', left: 'u', how: 'Two fingers on each hand, right tapping across left' },
  { word: 'meet', right: 'd', left: 'd', how: 'Both index fingers up, coming together' },
  { word: 'more', right: 'o', left: 'o', how: 'Both hands in a flat O, fingertips tapping' },
  { word: 'want', right: 'c', left: 'c', how: 'Both hands curved like claws, palms up' },
  { word: 'family', right: 'f', left: 'f', how: 'Both hands in F, circling to meet' },
  { word: 'now', right: 'y', left: 'y', how: 'Both hands in Y, palms up' },
];

const sameShape = (a: string, b: string) => lookAlikes(a.toLowerCase()).includes(b.toLowerCase());

// Two signs whose shapes look the same to the gloves can't both be read: the first one listed wins
const USABLE = TWO_HAND_SIGNS.filter(
  (s, i) => !TWO_HAND_SIGNS.slice(0, i).some((t) => sameShape(t.right, s.right) && sameShape(t.left, s.left))
);
export const READABLE_TWO_HAND_SIGNS = USABLE;

/** The word for a right-hand shape plus a left-hand shape, if they make a two-handed sign. */
export function twoHandWord(right: string | null, left: string | null): string | null {
  if (!right || !left || right.length !== 1 || left.length !== 1) return null;
  return USABLE.find((s) => sameShape(s.right, right) && sameShape(s.left, left))?.word ?? null;
}
