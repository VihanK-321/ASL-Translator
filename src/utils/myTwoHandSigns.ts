import { useEffect, useState } from 'react';
import { lookAlikes } from './wordSuggest.ts';
import { twoHandWord } from './twoHandSigns.ts';

// Two-handed signs the user recorded: a word for a right-hand shape plus a left-hand shape.
// A shape is what the glove reads: a letter (like "b") or one of the user's recorded
// one-handed signs (like "ILY"). Kept on this device.

export interface MyTwoHandSign {
  word: string;
  right: string;
  left: string;
}

const KEY = 'asl-my-two-hand-signs';
const EVENT = 'asl-my-two-hand-signs-change';

/** Same shape to the gloves: look-alike letters match; recorded signs must match exactly */
export function sameGloveShape(a: string, b: string): boolean {
  if (a.length === 1 && b.length === 1) return lookAlikes(a.toLowerCase()).includes(b.toLowerCase());
  return a.toLowerCase() === b.toLowerCase();
}

export function loadMyTwoHandSigns(): MyTwoHandSign[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (Array.isArray(list))
      return list.filter(
        (s) => s && typeof s.word === 'string' && typeof s.right === 'string' && typeof s.left === 'string'
      );
  } catch {
    /* fall through */
  }
  return [];
}

function save(list: MyTwoHandSign[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(EVENT));
}

/** Saves a sign; one with the same pair of shapes or the same word is replaced */
export function addMyTwoHandSign(sign: MyTwoHandSign) {
  const word = sign.word.trim().toLowerCase();
  const rest = loadMyTwoHandSigns().filter(
    (s) => s.word !== word && !(sameGloveShape(s.right, sign.right) && sameGloveShape(s.left, sign.left))
  );
  save([...rest, { word, right: sign.right, left: sign.left }]);
}

export function deleteMyTwoHandSign(word: string) {
  save(loadMyTwoHandSigns().filter((s) => s.word !== word));
}

/** The user's own word for this pair of shapes, if they recorded one */
export function myTwoHandWord(right: string | null, left: string | null): string | null {
  if (!right || !left) return null;
  return loadMyTwoHandSigns().find((s) => sameGloveShape(s.right, right) && sameGloveShape(s.left, left))?.word ?? null;
}

/** What a new recording would clash with, in plain words (or null) */
export function twoHandClash(word: string, right: string, left: string): string[] {
  const out: string[] = [];
  const w = word.trim().toLowerCase();
  const mine = loadMyTwoHandSigns().find((s) => sameGloveShape(s.right, right) && sameGloveShape(s.left, left));
  if (mine && mine.word !== w) out.push(`These two hand shapes are already your sign for "${mine.word}". Saving replaces it.`);
  const sameWord = loadMyTwoHandSigns().find((s) => s.word === w);
  if (sameWord && sameWord !== mine) out.push(`You already have a sign for "${w}". Saving replaces it with these shapes.`);
  const builtIn = twoHandWord(right, left);
  if (builtIn && builtIn !== w)
    out.push(`These shapes are also the built-in sign for "${builtIn}". Yours is used instead while you have it.`);
  if (right.length > 1) out.push(`Your right hand alone writes your sign "${right}". With this left shape it writes "${w}" instead.`);
  return out;
}

export function useMyTwoHandSigns(): MyTwoHandSign[] {
  const [list, setList] = useState(loadMyTwoHandSigns);
  useEffect(() => {
    const update = () => setList(loadMyTwoHandSigns());
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return list;
}
