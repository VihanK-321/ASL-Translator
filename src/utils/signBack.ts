import {
  AvatarSign,
  LETTER_AIMS,
  AVATAR_SIGNS,
  SIGN_EASE_IN,
  SPELL,
  SignKey,
  composeSigns,
  planSigning,
  playAvatarSign,
  sentenceMood,
  showAvatar,
  signsForPhrase,
} from './avatarSigns.ts';
import { travelTime } from './signMotion.ts';
import { digitHand, joinNumbers, numberSign } from './numberSigns.ts';

/**
 * Signs a sentence back on the avatar and says when each part of it is being signed,
 * so the words (and the letters of spelled words) can light up in time.
 */

export interface SentenceWord {
  text: string;
  /** Where the word starts in the sentence. */
  start: number;
}

/** A stretch of the sentence lit up from `at` seconds until the next one. */
export interface Cue {
  at: number;
  from: number;
  to: number;
}

export function sentenceWords(text: string): SentenceWord[] {
  return [...text.matchAll(/\S+/g)].map((m) => ({ text: m[0], start: m.index ?? 0 }));
}

const HOLD = 0.35; // each spelled letter is held this long
const STEP = 0.6; // from one letter to the next

function spellSign(word: string): { sign: AvatarSign; letters: { at: number; index: number }[] } | null {
  const keys: SignKey[] = [];
  const letters: { at: number; index: number }[] = [];
  let t = 0;
  [...word.toUpperCase()].forEach((ch, index) => {
    if (!/[A-Z0-9]/.test(ch)) return;
    letters.push({ at: t, index });
    const traced = ch === 'J' || ch === 'Z' ? AVATAR_SIGNS[`letter-${ch.toLowerCase()}`] : null;
    if (traced) {
      traced.keys.forEach((key) => keys.push({ ...key, t: key.t + t }));
      t += traced.keys[traced.keys.length - 1].t + (STEP - HOLD);
      return;
    }
    const aim = /[0-9]/.test(ch) ? digitHand(ch) : LETTER_AIMS[ch] ?? { pos: SPELL, fingers: [0, 1, 0], palm: [0, 0, 1] };
    const r = { shape: ch, ...aim } as NonNullable<SignKey['r']>;
    keys.push({ t, r }, { t: t + HOLD, r });
    t += STEP;
  });
  if (!keys.length) return null;
  return { sign: { id: `spell-${word.toLowerCase()}`, label: word.toUpperCase(), keys }, letters };
}

/** Whether the avatar has a sign for this word (otherwise he spells it). */
export function hasSign(word: string): boolean {
  return wordSigns(word) !== null;
}

/** The signs for one word or phrase, numbers included. Any word with digits in it is not a dictionary word. */
function wordSigns(phrase: string): AvatarSign[] | null {
  const text = joinNumbers(phrase);
  const known = /\d/.test(text) ? null : signsForPhrase(text);
  if (known) return known;
  const number = numberSign(text);
  return number && [number];
}

/** The sign and light-up times for a run of words; `words` come from `sentenceWords`. */
export function planSignBack(words: SentenceWord[]): { sign: AvatarSign; cues: Cue[]; seconds: number } | null {
  const signs: AvatarSign[] = [];
  const cues: Cue[] = [];
  let offset = 0;
  // When a sign added now would begin: composeSigns leaves the hands this long to travel to it
  const startOf = (sign: AvatarSign) => offset + (signs.length ? travelTime(signs[signs.length - 1], sign) : 0);
  const add = (sign: AvatarSign) => {
    offset = startOf(sign) + (sign.keys[sign.keys.length - 1]?.t ?? 0);
    signs.push(sign);
  };
  let i = 0;
  while (i < words.length) {
    // Longest phrase first, so THANK YOU is one sign and not two
    let n = Math.min(5, words.length - i);
    for (; n > 1; n--) {
      const part = words.slice(i, i + n);
      const phrase = part.map((w) => w.text).join(' ');
      if (/\d/.test(phrase)) continue;
      if (n === 2 && numberSign(joinNumbers(phrase))) break; // "twenty one" is one number
      const whole = signsForPhrase(phrase);
      const alone = part.reduce((sum, w) => sum + planSigning(w.text).length, 0);
      if (whole && whole.length < alone) break;
    }
    const part = words.slice(i, i + n);
    const whole = wordSigns(part.map((w) => w.text).join(' '));
    if (whole) {
      const last = part[part.length - 1];
      cues.push({ at: SIGN_EASE_IN + startOf(whole[0]), from: part[0].start, to: last.start + last.text.length });
      whole.forEach(add);
    } else {
      const spelled = spellSign(part[0].text);
      if (spelled) {
        for (const l of spelled.letters) {
          const at = part[0].start + l.index;
          cues.push({ at: SIGN_EASE_IN + startOf(spelled.sign) + l.at, from: at, to: at + 1 });
        }
        add(spelled.sign);
      }
    }
    i += n;
  }
  if (!signs.length) return null;
  const text = words.map((w) => w.text).join(' ');
  return {
    sign: { ...composeSigns(signs, text.toUpperCase()), mood: sentenceMood(text) },
    cues,
    seconds: SIGN_EASE_IN + offset,
  };
}

/** Plays the words on the avatar, calling `onCue` as each part comes up and with null at the end. */
export function signBack(words: SentenceWord[], onCue: (cue: Cue | null) => void): () => void {
  const plan = planSignBack(words);
  if (!plan) return () => {};
  playAvatarSign(plan.sign);
  showAvatar();
  // Light each part up slightly early, as his hands arrive
  const timers = plan.cues.map((c) => setTimeout(() => onCue(c), Math.max(0, c.at - 0.15) * 1000));
  timers.push(setTimeout(() => onCue(null), plan.seconds * 1000));
  return () => timers.forEach(clearTimeout);
}
