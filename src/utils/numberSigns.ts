import type { AvatarSign, HandKey, SignKey, V3 } from './avatarSigns.ts';

/**
 * ASL number signs. 0-20, the 20s and doubles have their own forms, amounts are signed
 * with HUNDRED, THOUSAND and MILLION, years go in pairs, and other long numbers
 * (phone numbers, codes) are signed one digit at a time.
 * Built from ASL-LEX 2.0 and Lifeprint's number pages.
 */

const UP: V3 = [0, 1, 0];
const OUTWARD: V3 = [0, 0, 1]; // palm to the viewer
const INWARD: V3 = [0, 0, -1]; // palm to the signer
const AT: V3 = [1.0, 0.45, 1.5];
const SHAPES = ['O', 'POINT', 'V', 'THREE', 'FOUR', 'OPEN', 'W', 'SEVEN', 'MIDDLE_SHUT', 'F'];

const hand = (shape: string, palm: V3 = OUTWARD, dx = 0, dy = 0): HandKey => ({
  pos: [AT[0] + dx, AT[1] + dy, AT[2]],
  fingers: UP,
  palm,
  shape,
});
type Part = SignKey[];
const HOLD = 0.35;

/** Holds each hand in turn, `step` seconds apart. */
const run = (hands: HandKey[], step: number): Part => hands.map((r, i) => ({ t: i * step, r }));
const still = (h: HandKey, hold = HOLD): Part => [{ t: 0, r: h }, { t: hold, r: h }];
const join = (parts: Part[], gap = 0.25): Part => {
  const keys: Part = [];
  let t = 0;
  for (const p of parts) {
    for (const key of p) keys.push({ ...key, t: key.t + t });
    t += p[p.length - 1].t + gap;
  }
  return keys;
};
/** From one shape to the other and back, twice (the flick or bend of 11-15 and 20). */
const twice = (a: string, b: string, palm: V3) => run([a, b, a, b].map((s) => hand(s, palm)), 0.24);

// The digit signed as a zero faces across, so its round shape shows
const digit = (d: number, dx = 0, palm: V3 = OUTWARD) => hand(SHAPES[d], d === 0 ? [-1, 0, -0.1] : palm, dx);
/** Digits side by side, moving a little outward as they go. */
const digits = (ds: number[]): Part => {
  const step = Math.min(0.16, 0.6 / ds.length);
  return join(ds.map((d, i) => still(digit(d, i * step), 0.28)), 0.24);
};

function below100(n: number, alone: boolean): Part {
  if (n < 10) return still(digit(n, 0, alone && n >= 1 && n <= 5 ? INWARD : OUTWARD), 0.5);
  if (n === 10) return run([-0.35, 0.35, -0.35, 0.35].map((y) => ({ ...hand('TEN', [-1, y, 0]), fingers: [0, 0.15, 1] })), 0.2);
  if (n === 11) return twice('PINCH', 'POINT', INWARD);
  if (n === 12) return twice('NO_CLOSED', 'V', INWARD);
  if (n === 13) return twice('THREE', 'THREE_BENT', INWARD);
  if (n === 14) return twice('FOUR', 'FOUR_BENT', INWARD);
  if (n === 15) return twice('OPEN', 'FIVE_BENT', INWARD);
  if (n < 20) {
    const s = SHAPES[n - 10];
    return run([hand(s, [-1, 0, -0.5]), hand(s), hand(s, [-1, 0, -0.5]), hand(s)], 0.26);
  }
  if (n === 20) return twice('L', 'PINCH', OUTWARD);
  if (n === 23) return run(['THREE', 'THREE_MID', 'THREE', 'THREE_MID', 'THREE'].map((s) => hand(s)), 0.18);
  if (n === 25) return run(['OPEN', 'MIDDLE', 'OPEN', 'MIDDLE', 'OPEN'].map((s) => hand(s)), 0.18);
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  if (tens === ones) {
    // Doubles bounce outward, the hand tipping down each time
    const down = (dx: number): HandKey => ({ ...hand(SHAPES[tens], [0, -0.75, 0.65], dx, -0.12), fingers: [0, 0.65, 0.75] });
    const up = (dx: number) => hand(SHAPES[tens], OUTWARD, dx, 0.05);
    return run([up(0), down(0), up(0.14), down(0.28), down(0.28)], 0.22);
  }
  const first = tens === 2 ? hand('L') : digit(tens);
  return join([still(first, 0.28), still(digit(ones, 0.16), 0.35)], 0.24);
}

const HUNDRED = (dx: number): HandKey => ({ ...hand('C', [-1, 0, -0.1], dx), pos: [AT[0] + dx, AT[1], AT[2] - 0.12] });
/** The bent hand's fingertips land in the other palm. */
const THOUSAND: Part = [
  {
    t: 0,
    r: { pos: [0.75, 0.1, 1.5], fingers: [-0.3, 0.6, 0.75], palm: [-1, -0.1, -0.3], shape: 'BENT' },
    l: { pos: [-0.15, 0, 1.5], fingers: [0.1, 0.7, 0.7], palm: [1, 0, -0.1], shape: 'FLAT' },
  },
  {
    t: 0.35,
    r: { pos: [0.42, 0.02, 1.5], fingers: [-0.3, 0.6, 0.75], palm: [-1, -0.1, -0.3], shape: 'BENT' },
    l: { pos: [-0.15, 0, 1.5], fingers: [0.1, 0.7, 0.7], palm: [1, 0, -0.1], shape: 'FLAT' },
  },
];

/** MILLION: the same fingertips tap the palm twice. */
const MILLION: Part = (() => {
  const [off, on] = THOUSAND;
  const lift = { ...on.r!, pos: [0.62, 0.08, 1.5] as V3 };
  return [off, on, { t: 0.55, r: lift, l: on.l }, { t: 0.8, r: on.r, l: on.l }];
})();

function below1000(n: number, alone: boolean): Part {
  if (n < 100) return below100(n, alone);
  const ds = [...String(n)].map(Number);
  const rest = n % 100;
  if (rest > 0 && rest < 10) return digits(ds); // 104 is 1-0-4
  const parts = [still(digit(ds[0]), 0.28), still(HUNDRED(0.1), 0.35)];
  if (rest) parts.push(below100(rest, false));
  return join(parts);
}

/** An amount said in full: 1,250 is 1 THOUSAND 2 HUNDRED 50. */
function amountKeys(n: number): Part {
  if (n < 1000) return below1000(n, true);
  const parts: Part[] = [];
  const add = (count: number, unit: Part) => count && parts.push(below1000(count, false), unit);
  add(Math.floor(n / 1e6), MILLION);
  add(Math.floor(n / 1000) % 1000, THOUSAND);
  if (n % 1000) parts.push(below1000(n % 1000, false));
  // The other hand is already waiting from the start
  const l = THOUSAND[0].l;
  return join(parts, 0.35).map((key) => (key.l ? key : { ...key, l }));
}

function numberKeys(text: string, amount: boolean): Part {
  const n = Number(text);
  const code = text.length > 1 && text[0] === '0'; // 007
  // Written plainly, only round numbers are clearly amounts: 5551234 is a phone number
  if (!code && n < 1e9 && (n < 1000 || amount || n % (text.length > 4 ? 1000 : 100) === 0)) return amountKeys(n);
  return digits([...text].map(Number));
}

/** Years go in pairs: 1999 is 19-99 and 2026 is 20-26. 1905 is 19-0-5 and 1900 is 19 hundred. */
function yearKeys(text: string): Part {
  const first = Number(text.slice(0, 2));
  const rest = Number(text.slice(2));
  // Inside a year 20 closes once, not twice
  const start = first === 20 ? run([hand('L'), hand('PINCH'), hand('PINCH')], 0.22) : below100(first, false);
  if (rest === 0) return join([start, still(HUNDRED(0.1), 0.35)]);
  return join([start, rest < 10 ? digits([0, rest]) : below100(rest, false)], 0.3);
}
/** 1100-1999 and 2010-2099 written plainly; "$1,250" is an amount. 2000 and 2005 are said as numbers. */
const isYear = (word: string) => /^(1[1-9]\d\d|20[1-9]\d)[.,!?;:]*$/.test(word);

/** Written as an amount: "1,250" or "$1250". */
const isAmount = (word: string) => /^\$\d|\d,\d{3}/.test(word);

const WORDS: Record<string, number> = {};
'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'
  .split(' ')
  .forEach((w, i) => (WORDS[w] = i));
'thirty forty fifty sixty seventy eighty ninety'.split(' ').forEach((w, i) => (WORDS[w] = (i + 3) * 10));

/** "12", "1,000", "$5" or "twelve" as plain digits; null when the word isn't a number. */
export function asNumber(word: string): string | null {
  const w = word.toLowerCase().replace(/^\$|[.,!?;:%]+$/g, '');
  if (/^\d{1,3}(,\d{3})+$/.test(w)) return w.replace(/,/g, '');
  if (/^\d+$/.test(w)) return w;
  return Object.prototype.hasOwnProperty.call(WORDS, w) ? String(WORDS[w]) : null;
}

const ORDINALS: Record<string, number> = {};
'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'
  .split(' ')
  .forEach((w, i) => (ORDINALS[w] = i + 1));
'thirtieth fortieth fiftieth sixtieth seventieth eightieth ninetieth'.split(' ').forEach((w, i) => (ORDINALS[w] = (i + 3) * 10));

/** "8th" or "eighth" as its number and ending; null when the word isn't an ordinal. */
function asOrdinal(word: string): { n: number; ending: string } | null {
  const w = word.toLowerCase().replace(/[.,!?;:]+$/, '');
  const m = /^(\d{1,3})(st|nd|rd|th)$/.exec(w);
  if (m && Number(m[1]) > 0) return { n: Number(m[1]), ending: m[2].toUpperCase() };
  return Object.prototype.hasOwnProperty.call(ORDINALS, w) ? { n: ORDINALS[w], ending: ['ST', 'ND', 'RD'][ORDINALS[w] - 1] ?? 'TH' } : null;
}

/** 1st to 9th twist from palm out to palm in; from 10th up the ending is spelled after the number. */
function ordinalKeys(n: number, ending: string): Part {
  if (n < 10) {
    const at = (palm: V3): HandKey => ({ pos: [0.45, 0.4, 1.7], fingers: [-0.1, 0.9, 0.2], palm, shape: SHAPES[n] });
    return [{ t: 0, r: at(OUTWARD) }, { t: 0.3, r: at(INWARD) }, { t: 0.65, r: at(INWARD) }];
  }
  const letters = [...ending].map((ch, i) =>
    still(ch === 'H' ? { ...hand('H', [0.1, 0, -1], 0.1 + i * 0.1), fingers: [-1, 0, 0.15] } : hand(ch, OUTWARD, 0.1 + i * 0.1)),
  );
  return join([below1000(n, false), ...letters]);
}

const TENS = 'twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety';
const ONES = 'one|two|three|four|five|six|seven|eight|nine';
const ONES_TH = 'first|second|third|fourth|fifth|sixth|seventh|eighth|ninth';
// "twenty second" with a space may be a length of time, so only "twenty-second" is 22nd
const COMPOUND = new RegExp(`\\b(${TENS})(?:-(${ONES}|${ONES_TH})|\\s+(?!second\\b)(${ONES}|${ONES_TH}))\\b`, 'gi');

/** Two-part numbers in digits: "twenty-one" is "21" and "twenty-first" is "21st". */
export function joinNumbers(text: string): string {
  return text.replace(COMPOUND, (_, tens: string, a?: string, b?: string) => {
    const ones = (a ?? b ?? '').toLowerCase();
    const n = WORDS[tens.toLowerCase()] + (WORDS[ones] ?? ORDINALS[ones]);
    return ones in WORDS ? String(n) : `${n}${['st', 'nd', 'rd'][(n % 10) - 1] ?? 'th'}`;
  });
}

const cache = new Map<string, AvatarSign>();
/** The sign for a number or an ordinal, written in digits or as a word. */
export function numberSign(word: string): AvatarSign | null {
  const ordinal = asOrdinal(word);
  if (ordinal) {
    const { n, ending } = ordinal;
    const id = `ordinal-${n}${ending}`;
    let sign = cache.get(id);
    if (!sign) cache.set(id, (sign = { id, label: `${n}${ending}`, keys: ordinalKeys(n, ending) }));
    return sign;
  }
  const n = asNumber(word);
  if (n === null) return null;
  const year = isYear(word);
  const amount = isAmount(word);
  const id = `${year ? 'year' : amount ? 'amount' : 'number'}-${n}`;
  let sign = cache.get(id);
  if (!sign) {
    sign = { id, label: n, keys: year ? yearKeys(n) : numberKeys(n, amount) };
    cache.set(id, sign);
  }
  return sign;
}

/** One digit inside a mixed word, such as the 2 in "B2". */
export const digitHand = (ch: string): HandKey => digit(Number(ch));
