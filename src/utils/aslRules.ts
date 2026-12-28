import { SensorReading, ASLRule, RuleCriterion } from '../types.ts';

export const FINGER_METADATA = [
  { key: 'a' as const, pin: 'A0', variable: 'a', name: 'Thumb', flexRole: 'Thumb Flex Sensor' },
  { key: 'c' as const, pin: 'A1', variable: 'c', name: 'Index', flexRole: 'Index Flex Sensor' },
  { key: 'd' as const, pin: 'A2', variable: 'd', name: 'Middle', flexRole: 'Middle Flex Sensor' },
  { key: 'b' as const, pin: 'A3', variable: 'b', name: 'Ring', flexRole: 'Ring Flex Sensor' },
  { key: 'e' as const, pin: 'A4', variable: 'e', name: 'Little (Pinky)', flexRole: 'Pinky Flex Sensor' },
];

export const DEFAULT_SENSORS: SensorReading = {
  a: 850, // Thumb (unbent / upright alongside index)
  c: 950, // Index (flexed in fist)
  d: 950, // Middle (flexed in fist)
  b: 950, // Ring (flexed in fist)
  e: 950, // Little (flexed in fist)
};

/**
 * Standard ASL fingerspelling alphabet, described as finger BEND levels.
 *
 * The glove has one flex sensor per finger, so all it can measure is how bent each
 * finger is. Every reading is sorted into one of three zones:
 *   S = straight  (reading <  STRAIGHT_MAX, ~850)
 *   C = curved    (STRAIGHT_MAX..BENT_MIN, ~900) — e.g. the arc of C, the hook of X
 *   B = bent      (reading >  BENT_MIN, ~950) — folded into the palm / fist
 * Higher reading = more bent. Variables follow the glove sketch: a = A0 thumb,
 * c = A1 index, d = A2 middle, b = A3 ring, e = A4 little.
 *
 * Each detectable letter has its own exact 5-finger pattern, so a reading can never
 * match two letters (the old sketch printed X+Z, E+S, etc. for the same hand).
 *
 * Letters marked appOnly have the SAME finger bends as another letter and differ only in
 * things five flex sensors cannot see — hand orientation (G/Q vs L, H vs U, P vs K),
 * finger spreading or crossing (V, R vs U), thumb position under the fingers (M, N, T
 * vs S) or motion (J vs I). They stay in the learning views but are not detected.
 *
 * KEEP IN SYNC with src/utils/arduinoSketch.ts, which generates the glove sketch from
 * this same table.
 */
export const STRAIGHT_MAX = 880;
export const BENT_MIN = 920;

export type BendLevel = 'S' | 'C' | 'B';
/** Finger order used by every pattern string: thumb, index, middle, ring, little. */
export const PATTERN_FINGERS: (keyof SensorReading)[] = ['a', 'c', 'd', 'b', 'e'];

const LEVEL_SAMPLE: Record<BendLevel, number> = { S: 850, C: 900, B: 950 };

const FINGER_LABEL: Record<keyof SensorReading, string> = {
  a: 'Thumb(a)',
  c: 'Index(c)',
  d: 'Middle(d)',
  b: 'Ring(b)',
  e: 'Pinky(e)',
};

export function bendLevel(value: number, straightMax = STRAIGHT_MAX, bentMin = BENT_MIN): BendLevel {
  if (value < straightMax) return 'S';
  if (value > bentMin) return 'B';
  return 'C';
}

function levelTest(level: BendLevel, v: number): boolean {
  return bendLevel(v) === level;
}

function levelCode(f: keyof SensorReading, level: BendLevel): string {
  if (level === 'S') return `${f} < ${STRAIGHT_MAX}`;
  if (level === 'B') return `${f} > ${BENT_MIN}`;
  return `(${f} >= ${STRAIGHT_MAX} && ${f} <= ${BENT_MIN})`;
}

function levelLabel(level: BendLevel): string {
  if (level === 'S') return `straight (< ${STRAIGHT_MAX})`;
  if (level === 'B') return `bent (> ${BENT_MIN})`;
  return `curved (${STRAIGHT_MAX}-${BENT_MIN})`;
}

/** Pattern string -> sample reading in the middle of each zone. */
export function patternSample(pattern: string): SensorReading {
  const s = {} as SensorReading;
  PATTERN_FINGERS.forEach((f, i) => {
    s[f] = LEVEL_SAMPLE[pattern[i] as BendLevel];
  });
  return s;
}

function buildRule(def: {
  letter: string;
  /** 5 characters of S/C/B in the order thumb, index, middle, ring, little. */
  pattern: string;
  description: string;
  aslHandShape: string;
  /** Set for letters whose bends match another letter; names that letter. */
  sameBendsAs?: string;
}): ASLRule & { pattern: string } {
  const levels = def.pattern.split('') as BendLevel[];
  const appOnly = !!def.sameBendsAs;
  const check = (s: SensorReading) => PATTERN_FINGERS.every((f, i) => levelTest(levels[i], s[f]));
  return {
    letter: def.letter,
    title: `ASL Letter ${def.letter.toUpperCase()}`,
    pattern: def.pattern,
    conditionCode: PATTERN_FINGERS.map((f, i) => levelCode(f, levels[i])).join(' && '),
    sampleSensors: patternSample(def.pattern),
    description: appOnly
      ? `${def.description} Not detected by the glove: it has the same finger bends as ${def.sameBendsAs!.toUpperCase()}, and flex sensors can't see the difference.`
      : def.description,
    aslHandShape: def.aslHandShape,
    appOnly,
    evaluator: (s) => !appOnly && check(s),
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = PATTERN_FINGERS.map((f, i) => ({
        label: `${FINGER_LABEL[f]} ${levelLabel(levels[i])}`,
        passed: levelTest(levels[i], s[f]),
        actualValue: s[f],
      }));
      return { matches: !appOnly && criteria.every((c) => c.passed), criteria };
    },
  };
}

//                                         pattern: thumb index middle ring little
export const STANDARD_ASL_RULES: (ASLRule & { pattern: string })[] = [
  buildRule({
    letter: 'a',
    pattern: 'SBBBB',
    description: 'Closed fist with all four fingers folded into the palm; the thumb stays straight, resting against the side of the index finger.',
    aslHandShape: 'Fist with thumb straight up along the side.',
  }),
  buildRule({
    letter: 'b',
    pattern: 'BSSSS',
    description: 'Four fingers straight up and pressed together; the thumb is folded across the palm.',
    aslHandShape: 'Flat hand, fingers together, thumb across palm.',
  }),
  buildRule({
    letter: 'c',
    pattern: 'CCCCC',
    description: 'All four fingers and the thumb curved into an open C shape, like holding a cup.',
    aslHandShape: 'Fingers and thumb curved in an open C arc.',
  }),
  buildRule({
    letter: 'd',
    pattern: 'CSCCC',
    description: 'Index finger straight up; the middle, ring and little fingers curve down to touch the thumb tip, making a loop.',
    aslHandShape: 'Index up, other fingers curved to meet the thumb.',
  }),
  buildRule({
    letter: 'e',
    pattern: 'BCCCC',
    description: 'Fingertips curl down to rest on the thumb, which is folded across the palm. The fingers are curled at the tips, not folded into a fist.',
    aslHandShape: 'Curled fingertips resting on the tucked thumb.',
  }),
  buildRule({
    letter: 'f',
    pattern: 'CCSSS',
    description: 'Thumb and index fingertips touch in a circle; the middle, ring and little fingers stand straight up and slightly apart.',
    aslHandShape: 'Index and thumb circle, three fingers straight up.',
  }),
  buildRule({
    letter: 'g',
    pattern: 'SSBBB',
    sameBendsAs: 'l',
    description: 'Index finger and thumb point sideways, parallel to each other; the other fingers are folded into the palm.',
    aslHandShape: 'Index and thumb pointing sideways, parallel.',
  }),
  buildRule({
    letter: 'h',
    pattern: 'BSSBB',
    sameBendsAs: 'u',
    description: 'Index and middle fingers held together pointing sideways; ring and little fingers folded, held down by the thumb.',
    aslHandShape: 'Two fingers together pointing sideways.',
  }),
  buildRule({
    letter: 'i',
    pattern: 'BBBBS',
    description: 'Little finger straight up; the other fingers are folded into the palm with the thumb across them.',
    aslHandShape: 'Little finger up, thumb across the fist.',
  }),
  buildRule({
    letter: 'j',
    pattern: 'BBBBS',
    sameBendsAs: 'i',
    description: 'Make the I handshape, then draw a J in the air with the little finger by twisting the wrist.',
    aslHandShape: 'I handshape tracing a J.',
  }),
  buildRule({
    letter: 'k',
    pattern: 'SSCBB',
    description: 'Index finger straight up, middle finger angled forward, thumb straight up between them touching the middle finger; ring and little fingers folded.',
    aslHandShape: 'Index up, middle angled forward, thumb between them.',
  }),
  buildRule({
    letter: 'l',
    pattern: 'SSBBB',
    description: 'Index finger straight up and thumb straight out to the side, making an L; the other fingers are folded.',
    aslHandShape: 'Index up and thumb out at a right angle.',
  }),
  buildRule({
    letter: 'm',
    pattern: 'BBBBB',
    sameBendsAs: 's',
    description: 'Thumb tucked under the index, middle and ring fingers, which fold down over it.',
    aslHandShape: 'Three fingers folded over the tucked thumb.',
  }),
  buildRule({
    letter: 'n',
    pattern: 'BBBBB',
    sameBendsAs: 's',
    description: 'Thumb tucked under the index and middle fingers, which fold down over it.',
    aslHandShape: 'Two fingers folded over the tucked thumb.',
  }),
  buildRule({
    letter: 'o',
    pattern: 'CBBBB',
    description: 'All fingertips curve all the way down to touch the thumb tip, forming a closed O. The fingers are more bent than in C.',
    aslHandShape: 'Fingers and thumb meeting in a closed O.',
  }),
  buildRule({
    letter: 'p',
    pattern: 'SSCBB',
    sameBendsAs: 'k',
    description: 'The K handshape turned so the middle finger points down toward the floor.',
    aslHandShape: 'K handshape pointing down.',
  }),
  buildRule({
    letter: 'q',
    pattern: 'SSBBB',
    sameBendsAs: 'l',
    description: 'The G handshape turned so the index finger and thumb point down toward the floor.',
    aslHandShape: 'G handshape pointing down.',
  }),
  buildRule({
    letter: 'r',
    pattern: 'BSSBB',
    sameBendsAs: 'u',
    description: 'Index and middle fingers straight up and crossed, middle finger in front; ring and little fingers folded under the thumb.',
    aslHandShape: 'Index and middle fingers crossed.',
  }),
  buildRule({
    letter: 's',
    pattern: 'BBBBB',
    description: 'Tight fist with the thumb wrapped across the front of the folded fingers.',
    aslHandShape: 'Fist with thumb across the front.',
  }),
  buildRule({
    letter: 't',
    pattern: 'BBBBB',
    sameBendsAs: 's',
    description: 'Fist with the thumb tucked between the index and middle fingers.',
    aslHandShape: 'Thumb poking out between index and middle.',
  }),
  buildRule({
    letter: 'u',
    pattern: 'BSSBB',
    description: 'Index and middle fingers straight up and pressed together; ring and little fingers folded, held down by the thumb.',
    aslHandShape: 'Two fingers up, together.',
  }),
  buildRule({
    letter: 'v',
    pattern: 'BSSBB',
    sameBendsAs: 'u',
    description: 'Index and middle fingers straight up and spread apart in a V; ring and little fingers folded under the thumb.',
    aslHandShape: 'Two fingers up, spread in a V.',
  }),
  buildRule({
    letter: 'w',
    pattern: 'BSSSB',
    description: 'Index, middle and ring fingers straight up and spread; the thumb holds the little finger down.',
    aslHandShape: 'Three fingers up and spread, thumb on little finger.',
  }),
  buildRule({
    letter: 'x',
    pattern: 'BCBBB',
    description: 'Index finger raised and hooked at the joints like a hook; the other fingers are folded under the thumb.',
    aslHandShape: 'Fist with the index finger hooked.',
  }),
  buildRule({
    letter: 'y',
    pattern: 'SBBBS',
    description: 'Thumb and little finger stretched out; the index, middle and ring fingers are folded.',
    aslHandShape: 'Thumb and little finger out.',
  }),
  buildRule({
    letter: 'z',
    pattern: 'BSBBB',
    description: 'Index finger pointing out (other fingers folded under the thumb) and drawing a Z in the air. The glove detects the pointing handshape.',
    aslHandShape: 'Index finger pointing, tracing a Z.',
  }),
];

/** Letters the glove can actually tell apart (16 of 26). */
export const DETECTABLE_LETTERS: string[] = STANDARD_ASL_RULES.filter((r) => !r.appOnly).map((r) => r.letter);

/**
 * Everyday word signs the glove can read from hand shape alone. Most ASL words also need
 * movement, position or a second hand, which flex sensors can't see, so only signs whose
 * finger bends are unique (no letter has them) are built in. Record any other word on Tune.
 */
export const WORD_SIGN_RULES: (ASLRule & { pattern: string })[] = [
  {
    ...buildRule({
      letter: 'i love you',
      pattern: 'SSBBS',
      description: 'Thumb, index and little finger straight; middle and ring folded. The ASL "I love you" sign.',
      aslHandShape: 'ILY hand',
    }),
    title: 'Word sign: I love you',
  },
  {
    ...buildRule({
      letter: 'hi',
      pattern: 'SSSSS',
      description: 'All five fingers straight and spread, like a wave. An everyday greeting gesture.',
      aslHandShape: 'Open 5 hand',
    }),
    title: 'Word sign: Hi (open-hand wave)',
  },
];

/** True for a sign that stands for a whole word rather than one letter. */
export function isWordSign(letter: string | null | undefined): boolean {
  return !!letter && letter.trim().length > 1;
}

// Local Storage Key for Custom Gestures Recorded by User
export const ASL_CUSTOM_RULES_STORAGE_KEY = 'asl_custom_rules_dictionary_v2';

/**
 * Reconstructs the evaluator function and matchDetails from stored custom rule data
 */
export function inflateCustomRule(raw: {
  letter: string;
  title?: string;
  conditionCode: string;
  sampleSensors: SensorReading;
  description: string;
  aslHandShape: string;
  isCustom?: boolean;
  createdAt?: string;
  thresholds?: { [key: string]: { min?: number; max?: number } };
}): ASLRule {
  const sample = raw.sampleSensors;

  // Build automatic criteria based on condition code or sample sensor bounds
  const checkPass = (sensors: SensorReading): boolean => {
    // If thresholds provided, evaluate directly
    if (raw.thresholds) {
      for (const [finger, bounds] of Object.entries(raw.thresholds)) {
        const val = sensors[finger as keyof SensorReading];
        if (bounds.min !== undefined && val < bounds.min) return false;
        if (bounds.max !== undefined && val > bounds.max) return false;
      }
      return true;
    }

    // Default tolerance around recorded sample reading (+-60 ADC)
    const tol = 65;
    return (
      Math.abs(sensors.a - sample.a) <= tol &&
      Math.abs(sensors.c - sample.c) <= tol &&
      Math.abs(sensors.d - sample.d) <= tol &&
      Math.abs(sensors.b - sample.b) <= tol &&
      Math.abs(sensors.e - sample.e) <= tol
    );
  };

  return {
    letter: raw.letter,
    title: raw.title || `Custom Sign: ${raw.letter.toUpperCase()}`,
    conditionCode: raw.conditionCode,
    sampleSensors: raw.sampleSensors,
    description: raw.description,
    aslHandShape: raw.aslHandShape,
    isCustom: true,
    createdAt: raw.createdAt || new Date().toISOString(),
    evaluator: (s) => checkPass(s),
    matchDetails: (s) => {
      const tol = 65;
      const criteria: RuleCriterion[] = [
        {
          label: `Thumb(a): ${sample.a - tol} - ${sample.a + tol}`,
          passed: Math.abs(s.a - sample.a) <= tol,
          actualValue: s.a,
        },
        {
          label: `Index(c): ${sample.c - tol} - ${sample.c + tol}`,
          passed: Math.abs(s.c - sample.c) <= tol,
          actualValue: s.c,
        },
        {
          label: `Middle(d): ${sample.d - tol} - ${sample.d + tol}`,
          passed: Math.abs(s.d - sample.d) <= tol,
          actualValue: s.d,
        },
        {
          label: `Ring(b): ${sample.b - tol} - ${sample.b + tol}`,
          passed: Math.abs(s.b - sample.b) <= tol,
          actualValue: s.b,
        },
        {
          label: `Pinky(e): ${sample.e - tol} - ${sample.e + tol}`,
          passed: Math.abs(s.e - sample.e) <= tol,
          actualValue: s.e,
        },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  };
}

/**
 * Loads custom rules from LocalStorage
 */
export function loadCustomRules(): ASLRule[] {
  try {
    const rawJson = localStorage.getItem(ASL_CUSTOM_RULES_STORAGE_KEY);
    if (!rawJson) return [];
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => inflateCustomRule(item));
  } catch (err) {
    console.warn('Failed to load custom ASL rules from localStorage:', err);
    return [];
  }
}

/**
 * Saves a newly recorded custom gesture to local ASL_RULES dictionary
 */
export function saveCustomRuleToLocal(rule: ASLRule): ASLRule[] {
  try {
    const existing = loadCustomRules();
    // Replace if same letter/identifier, otherwise append
    const filtered = existing.filter(
      (r) => r.letter.toLowerCase() !== rule.letter.toLowerCase()
    );
    const updated = [
      ...filtered,
      {
        ...rule,
        isCustom: true,
        createdAt: rule.createdAt || new Date().toISOString(),
      },
    ];

    // Store serializable representation
    const serializable = updated.map((r) => ({
      letter: r.letter,
      title: r.title,
      conditionCode: r.conditionCode,
      sampleSensors: r.sampleSensors,
      description: r.description,
      aslHandShape: r.aslHandShape,
      isCustom: true,
      createdAt: r.createdAt,
    }));

    localStorage.setItem(ASL_CUSTOM_RULES_STORAGE_KEY, JSON.stringify(serializable));
    notifyRulesSubscribers();
    return loadCustomRules();
  } catch (err) {
    console.error('Error saving custom rule:', err);
    return loadCustomRules();
  }
}

/**
 * Deletes a custom rule from the local dictionary
 */
export function deleteCustomRuleFromLocal(letter: string): ASLRule[] {
  try {
    const existing = loadCustomRules();
    const updated = existing.filter((r) => r.letter.toLowerCase() !== letter.toLowerCase());
    const serializable = updated.map((r) => ({
      letter: r.letter,
      title: r.title,
      conditionCode: r.conditionCode,
      sampleSensors: r.sampleSensors,
      description: r.description,
      aslHandShape: r.aslHandShape,
      isCustom: true,
      createdAt: r.createdAt,
    }));
    localStorage.setItem(ASL_CUSTOM_RULES_STORAGE_KEY, JSON.stringify(serializable));
    notifyRulesSubscribers();
    return loadCustomRules();
  } catch (err) {
    console.error('Error deleting custom rule:', err);
    return loadCustomRules();
  }
}

/**
 * Resets custom rules dictionary back to empty
 */
export function clearAllCustomRules(): void {
  try {
    localStorage.removeItem(ASL_CUSTOM_RULES_STORAGE_KEY);
    notifyRulesSubscribers();
  } catch (err) {
    console.error('Error clearing custom rules:', err);
  }
}

// Event bus for live synchronization across components
type RulesSubscriber = () => void;
const subscribers: Set<RulesSubscriber> = new Set();

export function subscribeToRulesChange(callback: RulesSubscriber): () => void {
  subscribers.add(callback);
  return () => {
    subscribers.delete(callback);
  };
}

function notifyRulesSubscribers() {
  subscribers.forEach((cb) => {
    try {
      cb();
    } catch (e) {
      console.error('Subscriber error:', e);
    }
  });
}

/**
 * Returns all active rules: user custom gestures take precedence,
 * followed by standard corrected 26 letters.
 */
export function getAllActiveRules(): ASLRule[] {
  const custom = loadCustomRules();
  const customLetters = new Set(custom.map((c) => c.letter.toLowerCase()));
  // Standard letters that aren't overridden by custom
  const remainingStandard = [...STANDARD_ASL_RULES, ...WORD_SIGN_RULES].filter(
    (s) => !customLetters.has(s.letter.toLowerCase())
  );
  return [...custom, ...remainingStandard];
}

/**
 * Default global ASL_RULES array (dynamically reflects both standard and stored custom rules)
 */
export const ASL_RULES: ASLRule[] = getAllActiveRules();

/**
 * Fingers share tendons, so bending one drags the finger next to it along. This is the most a
 * straight finger may bend, in percent, when its neighbour is fully bent. The ring and little
 * fingers are dragged most, the index least. The thumb moves on its own.
 * KEEP IN SYNC with the glove sketch (arduinoSketch.ts and arduino/).
 */
export const NEIGHBOUR_PULL: Record<keyof SensorReading, number> = { a: 0, c: 45, d: 50, b: 60, e: 60 };

/** How bent a reading is: 0 = flat hand, 100 = fist. */
function bendPercent(v: number): number {
  const p = Math.trunc(((v - STRAIGHT_MAX) * 40) / (BENT_MIN - STRAIGHT_MAX)) + 30;
  return Math.max(0, Math.min(100, p));
}

/** Curved fingers whose bend can be explained by a neighbour that is bent further. */
export function pulledFingers(s: SensorReading): (keyof SensorReading)[] {
  return PATTERN_FINGERS.filter((f, i) => {
    if (i === 0 || bendLevel(s[f]) !== 'C') return false;
    const own = bendPercent(s[f]);
    const neighbour = Math.max(
      i > 1 ? bendPercent(s[PATTERN_FINGERS[i - 1]]) : 0,
      i < 4 ? bendPercent(s[PATTERN_FINGERS[i + 1]]) : 0
    );
    return neighbour > own && own * 100 <= NEIGHBOUR_PULL[f] * neighbour;
  });
}

/**
 * The built-in sign a hand makes once pulled fingers count as straight. Straightens as few
 * fingers as possible, and gives nothing if that could mean two signs. Used only when the
 * readings match no sign as they are, so it never changes a letter that already works.
 */
function matchPulled(s: SensorReading, rules: ASLRule[]): ASLRule | null {
  const pulled = pulledFingers(s);
  for (let count = 1; count <= pulled.length; count++) {
    const found = new Set<ASLRule>();
    for (let mask = 1; mask < 1 << pulled.length; mask++) {
      const chosen = pulled.filter((_, i) => mask & (1 << i));
      if (chosen.length !== count) continue;
      const straight = { ...s };
      chosen.forEach((f) => (straight[f] = LEVEL_SAMPLE.S));
      const rule = rules.find((r) => !r.isCustom && r.evaluator(straight));
      if (rule) found.add(rule);
    }
    if (found.size) return found.size === 1 ? [...found][0] : null;
  }
  return null;
}

/**
 * Evaluates live sensor readings against active dictionary
 */
export function evaluateSensors(
  sensors: SensorReading,
  rulesList?: ASLRule[]
): {
  detectedLetter: string | null;
  rule: ASLRule | null;
  allMatches: string[];
} {
  const rulesToEvaluate = rulesList || getAllActiveRules();
  const matches: { letter: string; rule: ASLRule }[] = [];

  for (const rule of rulesToEvaluate) {
    if (rule.evaluator(sensors)) {
      matches.push({ letter: rule.letter, rule });
    }
  }

  if (matches.length === 0) {
    const rule = matchPulled(sensors, rulesToEvaluate);
    if (rule) return { detectedLetter: rule.letter, rule, allMatches: [rule.letter] };
    return { detectedLetter: null, rule: null, allMatches: [] };
  }

  return {
    detectedLetter: matches[0].letter,
    rule: matches[0].rule,
    allMatches: matches.map((m) => m.letter),
  };
}

/** Display name of the zone a reading falls in (matches the glove sketch). */
export function zoneName(value: number): 'Straight' | 'Curved' | 'Bent' {
  const z = bendLevel(value);
  return z === 'S' ? 'Straight' : z === 'B' ? 'Bent' : 'Curved';
}
