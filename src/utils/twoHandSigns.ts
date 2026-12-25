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
  // Asked for in conversations; a flat left hand turns a right-hand Y into this word
  { word: 'impossible', right: 'y', left: 'b', how: 'Right Y tapping the flat left palm' },
];

/**
 * More signs for the Two-handed Signs practice only. They don't turn into words in a conversation:
 * a flat or relaxed left hand would then change most letters you spell with your right hand.
 * Hand shapes follow the avatar's own signs.
 */
const PRACTICE_ONLY_SIGNS: TwoHandSign[] = [
  { word: 'with', right: 'a', left: 'a', how: 'Both fists with thumbs up, coming together side by side' },
  { word: 'show', right: 'd', left: 'b', how: 'Right index finger on a flat left palm, both moving forward' },
  { word: 'live', right: 'l', left: 'l', how: 'Both hands in L, moving up your chest' },
  { word: 'stand', right: 'v', left: 'b', how: 'Two right fingertips standing on a flat left palm' },
  { word: 'money', right: 'o', left: 'b', how: 'Right flat O tapping a flat left palm' },
  { word: 'cup', right: 'c', left: 'b', how: 'Right hand curved like a cup, set down on a flat left palm' },
  { word: 'key', right: 'x', left: 'b', how: 'Right hooked finger twisting in the left palm, like turning a key' },
  { word: 'draw', right: 'i', left: 'b', how: 'Right little finger drawing a line down the left palm' },
  { word: 'count', right: 'f', left: 'b', how: 'Right F sliding along the left palm' },
  { word: 'law', right: 'l', left: 'b', how: 'Right L touching the flat left palm' },
  { word: 'kitchen', right: 'k', left: 'b', how: 'Right K turning over on the flat left palm' },
  { word: 'enough', right: 'b', left: 's', how: 'Right flat hand brushing across the top of a left fist' },
  { word: 'use', right: 'u', left: 's', how: 'Two right fingers together, moving above a left fist' },
  { word: 'church', right: 'c', left: 's', how: 'Right C tapping the back of a left fist' },
  { word: 'join', right: 'u', left: 'c', how: 'Two right fingers slipping into the curved left hand' },
  { word: 'vote', right: 'f', left: 'c', how: 'Right F dipping into the curved left hand, like posting a ballot' },
  { word: 'tea', right: 'f', left: 'o', how: 'Right F stirring in a left O, like a tea bag in a cup' },
  { word: 'world', right: 'w', left: 'w', how: 'Both hands in W, circling around each other' },
  { word: 'keep', right: 'k', left: 'k', how: 'Both hands in K, right resting on left' },
  { word: 'imagine', right: 'i', left: 'i', how: 'Both little fingers up near your head, circling' },
  { word: 'in', right: 'o', left: 'c', how: 'Right flat O going down into the curved left hand' },
  { word: 'from', right: 'x', left: 'd', how: 'Right hooked finger pulling back from the left index finger' },
  { word: 'then', right: 'd', left: 'l', how: 'Right index finger moving from the left thumb to the left index finger' },
  { word: 'practice', right: 'a', left: 'd', how: 'Right fist rubbing back and forth along the left index finger' },
  { word: 'special', right: 'f', left: 'd', how: 'Right F lifting the tip of the left index finger' },
  { word: 'email', right: 'd', left: 'c', how: 'Right index finger poking in and out of the curved left hand' },
  { word: 'trash', right: 'd', left: 's', how: 'Right index finger moving in a curve under the left wrist' },
  { word: 'wristwatch', right: 'f', left: 's', how: 'Right F tapping the back of the left wrist, where a watch sits' },
  { word: 'hotel', right: 'u', left: 'd', how: 'Two right fingers waving like a flag on top of the left index finger' },
  { word: 'elevator', right: 'e', left: 'b', how: 'Right E moving up and down against the flat left palm' },
  { word: 'banana', right: 'o', left: 'd', how: 'Right hand peeling the left index finger like a banana' },
  { word: 'tomato', right: 'd', left: 'o', how: 'Right index finger going from your lips down past the left flat O' },
  { word: 'iron', right: 's', left: 'b', how: 'Right fist sliding back and forth over the flat left palm' },
  { word: 'dangerous', right: 'a', left: 's', how: 'Right fist, thumb up, brushing up past the left fist' },
  { word: 'turtle', right: 'a', left: 'c', how: 'Left hand covering the right fist, with the right thumb wiggling out' },
  { word: 'island', right: 'i', left: 's', how: 'Right little finger circling on the back of the left fist' },
  { word: 'experiment', right: 'e', left: 'e', how: 'Both hands in E, making circles in turn' },
  { word: 'culture', right: 'c', left: 'd', how: 'Right C circling around the left index finger' },
  { word: 'environment', right: 'e', left: 'd', how: 'Right E circling around the left index finger' },
];

const sameShape = (a: string, b: string) => lookAlikes(a.toLowerCase()).includes(b.toLowerCase());

// Two signs whose shapes look the same to the gloves can't both be read: the first one listed wins
const tellApart = (signs: TwoHandSign[]) =>
  signs.filter(
    (s, i) => !signs.slice(0, i).some((t) => sameShape(t.right, s.right) && sameShape(t.left, s.left))
  );
const USABLE = tellApart(TWO_HAND_SIGNS);
export const READABLE_TWO_HAND_SIGNS = USABLE;
/** Every sign in the practice: the conversation ones first, then the practice-only ones */
export const PRACTICE_TWO_HAND_SIGNS = tellApart([...USABLE, ...PRACTICE_ONLY_SIGNS]);

/** The word for a right-hand shape plus a left-hand shape, if they make a two-handed sign. */
export function twoHandWord(
  right: string | null,
  left: string | null,
  signs: TwoHandSign[] = USABLE
): string | null {
  if (!right || !left || right.length !== 1 || left.length !== 1) return null;
  return signs.find((s) => sameShape(s.right, right) && sameShape(s.left, left))?.word ?? null;
}
