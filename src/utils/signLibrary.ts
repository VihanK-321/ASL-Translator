/**
 * Words the avatar can't sign yet, with a plain description and a link to a real person signing them.
 * Coded descriptions come from ASL-LEX 2.0 (asl-lex.org, CC BY 4.0). The numbers are ASL Signbank
 * entries (aslsignbank.com), whose public pages show a video of exactly that sign.
 */
export interface LibrarySign {
  word: string;
  /** ASL Signbank entry, or 0 when it has none */
  ref: number;
  code: string;
  related: string[];
}
export interface SignLibrary {
  signs: LibrarySign[];
  /** ASL Signbank entries for signs the avatar already knows, by sign id */
  known: Record<string, number>;
}

let loading: Promise<SignLibrary> | null = null;
/** Loaded only when the dictionary opens, so it doesn't slow the app's start. */
export function loadSignLibrary(): Promise<SignLibrary> {
  loading ??= import('../data/signLibrary.json')
    .then((m) => {
      const data = m.default as unknown as { known: Record<string, number>; signs: [string, number, string, string][] };
      return {
        known: data.known,
        signs: data.signs.map(([word, ref, code, related]) => ({
          word,
          ref,
          code,
          related: related ? related.split(',') : [],
        })),
      };
    })
    .catch((e) => {
      loading = null; // try again next time the dictionary opens
      throw e;
    });
  return loading;
}

export const signbankUrl = (ref: number) => `https://aslsignbank.com/dictionary/gloss/${ref}.html`;

const SHAPES: Record<string, string> = {
  '1': 'pointing index finger', open_b: 'flat hand, thumb out', closed_b: 'flat hand, thumb tucked in', b: 'flat hand',
  s: 'fist (letter S)', a: 'fist, thumb at the side (letter A)', curved_5: 'claw, all fingers curved', '5': 'open hand, fingers spread',
  baby_o: 'thumb and index finger pinched', c: 'letter C', f: 'letter F', flat_b: 'flat hand bent at the knuckles', o: 'letter O',
  h: 'two fingers together (letter H)', v: 'letter V', open_8: 'open hand, middle finger bent in', bent_1: 'hooked index finger (letter X)',
  p: 'letter P', y: 'letter Y', flat_o: 'fingertips pinched to the thumb', l: 'letter L', flatspread_5: 'spread hand bent at the knuckles',
  g: 'letter G', bent_v: 'bent V', '4': 'four fingers up (number 4)', r: 'crossed fingers (letter R)', curved_v: 'curved V',
  i: 'little finger up (letter I)', curved_l: 'curved L, thumb and index finger', flat_1: 'index finger bent at the knuckle',
  '3': 'thumb and two fingers (number 3)', flat_h: 'two fingers bent at the knuckles', '8': 'middle finger touching the thumb (number 8)',
  d: 'letter D', bent_l: 'bent L', w: 'letter W', e: 'letter E', horns: 'index and little fingers up', flat_v: 'V bent at the knuckles',
  spread_open_e: 'spread hand, fingertips bent', open_h: 'two fingers together, thumb out', stacked_5: 'spread hand, fingers fanned',
  curved_1: 'curved index finger', ily: '“I love you” hand', flat_m: 'letter M', open_e: 'open letter E', flat_n: 'letter N',
  curved_h: 'two curved fingers', k: 'letter K', t: 'letter T', curved_4: 'four curved fingers', lax: 'relaxed hand',
};
const PLACES: Record<string, string> = {
  Neutral: 'in front of the body', Palm: 'on the palm of the other hand', HeadAway: 'near the head', Mouth: 'at the mouth',
  Forehead: 'at the forehead', Chin: 'at the chin', CheekNose: 'at the cheek or nose', HandAway: 'near the other hand',
  FingerRadial: 'on the index-finger side of the other hand', TorsoTop: 'at the upper chest', PalmBack: 'on the back of the other hand',
  FingerTip: 'at the other hand’s fingertips', FingerBack: 'on the back of the other hand’s fingers', Clavicle: 'at the collarbone',
  BodyAway: 'near the body', Eye: 'at the eye', FingerFront: 'on the front of the other hand’s fingers', Shoulder: 'at the shoulder',
  FingerUlnar: 'on the little-finger side of the other hand', UnderChin: 'under the chin', Neck: 'at the neck',
  ForearmUlnar: 'on the forearm', TorsoMid: 'at the middle of the chest', ArmAway: 'near the arm', Heel: 'on the heel of the other hand',
  UpperArm: 'on the upper arm', HeadTop: 'on top of the head', Hips: 'at the hips', WristBack: 'on the back of the wrist',
  TorsoBottom: 'at the stomach', ForearmBack: 'on the back of the forearm', UpperLip: 'at the upper lip', Waist: 'at the waist',
  WristFront: 'on the inside of the wrist', ElbowBack: 'at the elbow', ForearmFront: 'on the inside of the forearm',
  ForearmRadial: 'on the forearm',
};
const MOVES: Record<string, string> = {
  Straight: 'moves in a straight line', Curved: 'moves in a curve', Circular: 'moves in a circle', 'Z-shaped': 'moves in a zigzag',
  BackAndForth: 'moves back and forth', 'X-shaped': 'draws an X',
};

/** The sign's coded description as short plain sentences. */
export function describeSign(code: string): { label: string; text: string }[] {
  const [shape, hands, place, second, move, flags, other] = code.split('|');
  const out: { label: string; text: string }[] = [];
  if (SHAPES[shape]) out.push({ label: 'Hand shape', text: SHAPES[shape] });
  out.push({
    label: 'Hands',
    text:
      hands === '1'
        ? 'one hand'
        : hands === '2'
          ? 'both hands, moving the same way or taking turns'
          : `one hand moves, the other stays still${SHAPES[other] ? ` (${SHAPES[other]})` : ''}`,
  });
  const end = second && second !== place && PLACES[second];
  if (PLACES[place]) out.push({ label: 'Where', text: `starts ${PLACES[place]}${end ? `, ends ${end}` : ''}` });
  const how = [
    MOVES[move],
    flags.includes('t') && 'the wrist twists',
    flags.includes('f') && 'the fingers open or close',
    flags.includes('r') && 'repeated',
  ].filter(Boolean);
  if (how.length) out.push({ label: 'Movement', text: how.join(', ') });
  if (flags.includes('m')) out.push({ label: 'Note', text: 'this sign has more than one part; only the first is described' });
  return out;
}
