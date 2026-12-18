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
 * Standard 26 American Sign Language letters (A-Z)
 * Corrected using authentic fingerspelling references (Lifeprint / Bill Vicars, StartASL, ASL University).
 * Hardware voltage divider calibration convention:
 * - Straight / Unbent finger: < 900 (nominal ~840-860)
 * - Curled / Flexed into fist or palm: > 900 (nominal ~940-970)
 * - Arched / Hooked / Intermediate: ~830 - 890
 */
export const STANDARD_ASL_RULES: ASLRule[] = [
  {
    letter: 'a',
    title: 'ASL Letter A',
    conditionCode: 'a < 900 && a > 800 && c > 900 && d > 900 && b > 900 && e > 900',
    description: 'Closed fist with four fingers folded down and thumb resting upright along the side of index finger.',
    aslHandShape: 'Fist with thumb upright along the side.',
    sampleSensors: { a: 850, c: 950, d: 950, b: 950, e: 950 },
    evaluator: (s) => s.a < 900 && s.a > 800 && s.c > 900 && s.d > 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: '800 < Thumb(a) < 900 (Upright side)', passed: s.a > 800 && s.a < 900, actualValue: s.a },
        { label: 'Index(c) > 900 (Curled in fist)', passed: s.c > 900, actualValue: s.c },
        { label: 'Middle(d) > 900 (Curled in fist)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled in fist)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'b',
    title: 'ASL Letter B',
    conditionCode: 'a > 900 && c < 900 && d < 900 && b < 900 && e < 900',
    description: 'Flat hand held upright with all four fingers pressed together and thumb folded flat across palm.',
    aslHandShape: 'Four fingers straight up touching together, thumb across palm.',
    sampleSensors: { a: 950, c: 840, d: 840, b: 840, e: 840 },
    evaluator: (s) => s.a > 900 && s.c < 900 && s.d < 900 && s.b < 900 && s.e < 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) > 900 (Folded across palm)', passed: s.a > 900, actualValue: s.a },
        { label: 'Index(c) < 900 (Straight up)', passed: s.c < 900, actualValue: s.c },
        { label: 'Middle(d) < 900 (Straight up)', passed: s.d < 900, actualValue: s.d },
        { label: 'Ring(b) < 900 (Straight up)', passed: s.b < 900, actualValue: s.b },
        { label: 'Pinky(e) < 900 (Straight up)', passed: s.e < 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'c',
    title: 'ASL Letter C',
    conditionCode: 'a < 900 && a > 810 && c < 900 && c > 810 && d < 900 && d > 810 && b < 900 && b > 810 && e < 900 && e > 810',
    description: 'All 4 fingers together and curved in an arc, thumb opposed and curved forming a C shape profile.',
    aslHandShape: 'Fingers curved down facing curved thumb in an open C arc.',
    sampleSensors: { a: 860, c: 860, d: 860, b: 860, e: 860 },
    evaluator: (s) =>
      s.a < 900 && s.a > 810 &&
      s.c < 900 && s.c > 810 &&
      s.d < 900 && s.d > 810 &&
      s.b < 900 && s.b > 810 &&
      s.e < 900 && s.e > 810,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: '810 < Thumb(a) < 900 (Curved arc)', passed: s.a > 810 && s.a < 900, actualValue: s.a },
        { label: '810 < Index(c) < 900 (Curved arc)', passed: s.c > 810 && s.c < 900, actualValue: s.c },
        { label: '810 < Middle(d) < 900 (Curved arc)', passed: s.d > 810 && s.d < 900, actualValue: s.d },
        { label: '810 < Ring(b) < 900 (Curved arc)', passed: s.b > 810 && s.b < 900, actualValue: s.b },
        { label: '810 < Pinky(e) < 900 (Curved arc)', passed: s.e > 810 && s.e < 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'd',
    title: 'ASL Letter D',
    conditionCode: 'a > 925 && c < 880 && d > 900 && b > 900 && e > 900',
    description: 'Index finger pointing straight up while thumb touches tips of middle, ring, and pinky in an open circular loop.',
    aslHandShape: 'Index straight up, thumb meets other 3 fingers forming a loop.',
    sampleSensors: { a: 950, c: 830, d: 950, b: 950, e: 950 },
    evaluator: (s) => s.a > 925 && s.c < 880 && s.d > 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) > 925 (Touching middle tip in loop)', passed: s.a > 925, actualValue: s.a },
        { label: 'Index(c) < 880 (Pointing straight up)', passed: s.c < 880, actualValue: s.c },
        { label: 'Middle(d) > 900 (Curled into loop)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled into loop)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled into loop)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'e',
    title: 'ASL Letter E',
    conditionCode: 'a > 920 && c > 920 && d > 920 && b > 920 && e > 920',
    description: 'All four fingers curled tightly with fingertips resting on the horizontally folded thumb (claw shelf).',
    aslHandShape: 'Curled fingers resting on tucked thumb.',
    sampleSensors: { a: 960, c: 960, d: 960, b: 960, e: 960 },
    evaluator: (s) => s.a > 920 && s.c > 920 && s.d > 920 && s.b > 920 && s.e > 920,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) > 920 (Tucked horizontally under fingers)', passed: s.a > 920, actualValue: s.a },
        { label: 'Index(c) > 920 (Clawed onto thumb)', passed: s.c > 920, actualValue: s.c },
        { label: 'Middle(d) > 920 (Clawed onto thumb)', passed: s.d > 920, actualValue: s.d },
        { label: 'Ring(b) > 920 (Clawed onto thumb)', passed: s.b > 920, actualValue: s.b },
        { label: 'Pinky(e) > 920 (Clawed onto thumb)', passed: s.e > 920, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'f',
    title: 'ASL Letter F',
    conditionCode: 'a > 900 && c > 900 && d < 900 && b < 900 && e < 900',
    description: 'Thumb tip touches index tip forming an OK circle; middle, ring, and pinky fingers are extended straight up.',
    aslHandShape: 'Index and thumb touching, 3 outer fingers extended straight up.',
    sampleSensors: { a: 940, c: 940, d: 840, b: 840, e: 840 },
    evaluator: (s) => s.a > 900 && s.c > 900 && s.d < 900 && s.b < 900 && s.e < 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) > 900 (Touching index tip in circle)', passed: s.a > 900, actualValue: s.a },
        { label: 'Index(c) > 900 (Curled touching thumb)', passed: s.c > 900, actualValue: s.c },
        { label: 'Middle(d) < 900 (Extended straight up)', passed: s.d < 900, actualValue: s.d },
        { label: 'Ring(b) < 900 (Extended straight up)', passed: s.b < 900, actualValue: s.b },
        { label: 'Pinky(e) < 900 (Extended straight up)', passed: s.e < 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'g',
    title: 'ASL Letter G',
    conditionCode: 'a >= 840 && a < 900 && c < 890 && d > 900 && b > 900 && e > 900',
    description: 'Index finger and thumb pointing horizontally forward parallel like a pinch; middle, ring, pinky curled in fist.',
    aslHandShape: 'Index and thumb extended horizontally parallel, others curled in fist.',
    sampleSensors: { a: 860, c: 840, d: 950, b: 950, e: 950 },
    evaluator: (s) => s.a >= 840 && s.a < 900 && s.c < 890 && s.d > 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: '840 <= Thumb(a) < 900 (Parallel extended)', passed: s.a >= 840 && s.a < 900, actualValue: s.a },
        { label: 'Index(c) < 890 (Extended horizontally)', passed: s.c < 890, actualValue: s.c },
        { label: 'Middle(d) > 900 (Curled in fist)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled in fist)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'h',
    title: 'ASL Letter H',
    conditionCode: 'a > 900 && c < 900 && d < 900 && b > 900 && e > 900',
    description: 'Index and middle fingers extended together horizontally forward side-by-side; ring and pinky curled; thumb folded.',
    aslHandShape: 'Index and middle together pointing sideways, ring and pinky folded.',
    sampleSensors: { a: 940, c: 840, d: 840, b: 950, e: 950 },
    evaluator: (s) => s.a > 900 && s.c < 900 && s.d < 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) > 900 (Folded over ring/side)', passed: s.a > 900, actualValue: s.a },
        { label: 'Index(c) < 900 (Extended horizontal)', passed: s.c < 900, actualValue: s.c },
        { label: 'Middle(d) < 900 (Extended horizontal)', passed: s.d < 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled in fist)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'i',
    title: 'ASL Letter I',
    conditionCode: 'a > 900 && c > 900 && d > 900 && b > 900 && e < 900',
    description: 'Pinky held straight up while index, middle, and ring fingers are curled into palm with thumb folded across.',
    aslHandShape: 'Pinky pointing straight up, thumb crosses folded fingers.',
    sampleSensors: { a: 940, c: 950, d: 950, b: 950, e: 840 },
    evaluator: (s) => s.a > 900 && s.c > 900 && s.d > 900 && s.b > 900 && s.e < 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) > 900 (Across fingers)', passed: s.a > 900, actualValue: s.a },
        { label: 'Index(c) > 900 (Curled in fist)', passed: s.c > 900, actualValue: s.c },
        { label: 'Middle(d) > 900 (Curled in fist)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) < 900 (Straight up)', passed: s.e < 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'j',
    title: 'ASL Letter J',
    conditionCode: 'a < 900 && a > 800 && c > 900 && d > 900 && b > 900 && e < 900',
    description: 'Starts with pinky finger straight up, then carves a dynamic J curve in the air with wrist movement.',
    aslHandShape: 'Pinky extended tracing a J curve.',
    sampleSensors: { a: 850, c: 950, d: 950, b: 950, e: 840 },
    evaluator: (s) => s.a < 900 && s.a > 800 && s.c > 900 && s.d > 900 && s.b > 900 && s.e < 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: '800 < Thumb(a) < 900 (Dynamic position)', passed: s.a > 800 && s.a < 900, actualValue: s.a },
        { label: 'Index(c) > 900 (Curled in fist)', passed: s.c > 900, actualValue: s.c },
        { label: 'Middle(d) > 900 (Curled in fist)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) < 900 (Tracing J curve)', passed: s.e < 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'k',
    title: 'ASL Letter K',
    conditionCode: 'a < 900 && c < 900 && d < 900 && b > 900 && e > 900',
    description: 'Index pointing straight up, middle finger forward at ~45°, thumb upright between them resting on middle knuckle.',
    aslHandShape: 'Index up, middle forward, thumb upright between them, ring & pinky in fist.',
    sampleSensors: { a: 860, c: 840, d: 860, b: 950, e: 950 },
    evaluator: (s) => s.a < 900 && s.c < 900 && s.d < 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) < 900 (Upright between fingers)', passed: s.a < 900, actualValue: s.a },
        { label: 'Index(c) < 900 (Straight up)', passed: s.c < 900, actualValue: s.c },
        { label: 'Middle(d) < 900 (Forward at angle)', passed: s.d < 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled in fist)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'l',
    title: 'ASL Letter L',
    conditionCode: 'a < 820 && c < 900 && d > 900 && b > 900 && e > 900',
    description: 'Thumb and index finger form an L shape at 90 degrees; middle, ring, pinky curled into palm.',
    aslHandShape: 'Index straight up and thumb fully outstretched at right angle.',
    sampleSensors: { a: 780, c: 840, d: 950, b: 950, e: 950 },
    evaluator: (s) => s.a < 820 && s.c < 900 && s.d > 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) < 820 (Extended at 90 deg)', passed: s.a < 820, actualValue: s.a },
        { label: 'Index(c) < 900 (Pointing straight up)', passed: s.c < 900, actualValue: s.c },
        { label: 'Middle(d) > 900 (Curled in fist)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled in fist)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'm',
    title: 'ASL Letter M',
    conditionCode: 'a < 820 && c > 900 && d > 900 && b > 900 && e > 900',
    description: 'Thumb tucked under the first three fingers (index, middle, ring). Thumb tip peeks between ring and pinky.',
    aslHandShape: 'Thumb peeking out under the ring finger with 3 fingers draped.',
    sampleSensors: { a: 780, c: 950, d: 950, b: 950, e: 950 },
    evaluator: (s) => s.a < 820 && s.c > 900 && s.d > 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) < 820 (Tucked deeply under 3 fingers)', passed: s.a < 820, actualValue: s.a },
        { label: 'Index(c) > 900 (Draped over thumb)', passed: s.c > 900, actualValue: s.c },
        { label: 'Middle(d) > 900 (Draped over thumb)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Draped over thumb)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled at side)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'n',
    title: 'ASL Letter N',
    conditionCode: 'a >= 820 && a < 870 && c > 900 && d > 900 && b > 900 && e > 900',
    description: 'Thumb tucked under the first two fingers (index and middle). Thumb tip peeks between middle and ring.',
    aslHandShape: 'Thumb peeking out between middle and ring fingers with 2 fingers draped.',
    sampleSensors: { a: 840, c: 950, d: 950, b: 950, e: 950 },
    evaluator: (s) => s.a >= 820 && s.a < 870 && s.c > 900 && s.d > 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: '820 <= Thumb(a) < 870 (Tucked under 2 fingers)', passed: s.a >= 820 && s.a < 870, actualValue: s.a },
        { label: 'Index(c) > 900 (Draped over thumb)', passed: s.c > 900, actualValue: s.c },
        { label: 'Middle(d) > 900 (Draped over thumb)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled in fist)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'o',
    title: 'ASL Letter O',
    conditionCode: 'a >= 820 && a <= 890 && c >= 820 && c <= 890 && d >= 820 && d <= 890 && b >= 820 && b <= 890 && e >= 820 && e <= 890',
    description: 'All fingertips curve down to touch the thumb tip, forming a complete closed O circle.',
    aslHandShape: 'Fingers curved down meeting thumb in an O shape.',
    sampleSensors: { a: 850, c: 850, d: 850, b: 850, e: 850 },
    evaluator: (s) =>
      s.a >= 820 && s.a <= 890 &&
      s.c >= 820 && s.c <= 890 &&
      s.d >= 820 && s.d <= 890 &&
      s.b >= 820 && s.b <= 890 &&
      s.e >= 820 && s.e <= 890,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: '820 <= Thumb(a) <= 890 (Meeting fingertips)', passed: s.a >= 820 && s.a <= 890, actualValue: s.a },
        { label: '820 <= Index(c) <= 890 (Meeting thumb)', passed: s.c >= 820 && s.c <= 890, actualValue: s.c },
        { label: '820 <= Middle(d) <= 890 (Meeting thumb)', passed: s.d >= 820 && s.d <= 890, actualValue: s.d },
        { label: '820 <= Ring(b) <= 890 (Meeting thumb)', passed: s.b >= 820 && s.b <= 890, actualValue: s.b },
        { label: '820 <= Pinky(e) <= 890 (Meeting thumb)', passed: s.e >= 820 && s.e <= 890, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'p',
    title: 'ASL Letter P',
    conditionCode: 'a >= 840 && a < 900 && c < 900 && d < 900 && b > 900 && e > 900',
    description: 'Inverted K shape pointing downward: index finger horizontal, middle finger pointing straight down, thumb between them.',
    aslHandShape: 'Inverted K shape with middle finger pointing downward.',
    sampleSensors: { a: 870, c: 840, d: 860, b: 950, e: 950 },
    evaluator: (s) => s.a >= 840 && s.a < 900 && s.c < 900 && s.d < 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: '840 <= Thumb(a) < 900 (Between fingers)', passed: s.a >= 840 && s.a < 900, actualValue: s.a },
        { label: 'Index(c) < 900 (Pointing forward/down)', passed: s.c < 900, actualValue: s.c },
        { label: 'Middle(d) < 900 (Pointing down)', passed: s.d < 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled in fist)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'q',
    title: 'ASL Letter Q',
    conditionCode: 'a < 840 && c < 890 && d > 900 && b > 900 && e > 900',
    description: 'Inverted G shape pointing downward toward the floor; index and thumb point down parallel with a gap.',
    aslHandShape: 'Index and thumb pointing down parallel, other fingers in fist.',
    sampleSensors: { a: 805, c: 840, d: 950, b: 950, e: 950 },
    evaluator: (s) => s.a < 840 && s.c < 890 && s.d > 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) < 840 (Parallel pointing down)', passed: s.a < 840, actualValue: s.a },
        { label: 'Index(c) < 890 (Pointing straight down)', passed: s.c < 890, actualValue: s.c },
        { label: 'Middle(d) > 900 (Curled in fist)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled in fist)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'r',
    title: 'ASL Letter R',
    conditionCode: 'a > 910 && c >= 860 && c <= 895 && d >= 860 && d <= 895 && b > 910 && e > 910',
    description: 'Index and middle fingers extended straight up and crossed with middle in front of index (luck sign); ring and pinky curled in fist.',
    aslHandShape: 'Index and middle crossed over each other, thumb across palm.',
    sampleSensors: { a: 935, c: 875, d: 875, b: 950, e: 950 },
    evaluator: (s) => s.a > 910 && s.c >= 860 && s.c <= 895 && s.d >= 860 && s.d <= 895 && s.b > 910 && s.e > 910,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) > 910 (Folded across ring)', passed: s.a > 910, actualValue: s.a },
        { label: '860 <= Index(c) <= 895 (Crossed posture)', passed: s.c >= 860 && s.c <= 895, actualValue: s.c },
        { label: '860 <= Middle(d) <= 895 (Crossed in front of index)', passed: s.d >= 860 && s.d <= 895, actualValue: s.d },
        { label: 'Ring(b) > 910 (Curled in fist)', passed: s.b > 910, actualValue: s.b },
        { label: 'Pinky(e) > 910 (Curled in fist)', passed: s.e > 910, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 's',
    title: 'ASL Letter S',
    conditionCode: 'a > 930 && c > 920 && d > 920 && b > 920 && e > 920',
    description: 'Tight fist with thumb wrapped horizontally across the front of all curled fingers (over index and middle knuckles).',
    aslHandShape: 'Tight fist with thumb folded horizontally across all fingers.',
    sampleSensors: { a: 950, c: 950, d: 950, b: 950, e: 950 },
    evaluator: (s) => s.a > 930 && s.c > 920 && s.d > 920 && s.b > 920 && s.e > 920,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) > 930 (Wrapped horizontally over front)', passed: s.a > 930, actualValue: s.a },
        { label: 'Index(c) > 920 (Curled tight in fist)', passed: s.c > 920, actualValue: s.c },
        { label: 'Middle(d) > 920 (Curled tight in fist)', passed: s.d > 920, actualValue: s.d },
        { label: 'Ring(b) > 920 (Curled tight in fist)', passed: s.b > 920, actualValue: s.b },
        { label: 'Pinky(e) > 920 (Curled tight in fist)', passed: s.e > 920, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 't',
    title: 'ASL Letter T',
    conditionCode: 'a >= 860 && a <= 915 && c > 900 && d > 900 && b > 900 && e > 900',
    description: 'Fist with thumb tucked underneath index finger only; thumb tip pokes out between index and middle knuckles.',
    aslHandShape: 'Thumb poking up between index and middle fingers (single hump).',
    sampleSensors: { a: 885, c: 950, d: 950, b: 950, e: 950 },
    evaluator: (s) => s.a >= 860 && s.a <= 915 && s.c > 900 && s.d > 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: '860 <= Thumb(a) <= 915 (Tucked under index)', passed: s.a >= 860 && s.a <= 915, actualValue: s.a },
        { label: 'Index(c) > 900 (Draped over thumb)', passed: s.c > 900, actualValue: s.c },
        { label: 'Middle(d) > 900 (Curled in fist)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled in fist)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'u',
    title: 'ASL Letter U',
    conditionCode: 'a > 910 && c >= 835 && c < 860 && d >= 835 && d < 860 && b > 910 && e > 910',
    description: 'Index and middle fingers extended straight up touching closely together; ring and pinky curled down into palm.',
    aslHandShape: 'Index and middle fingers upright and touching side-by-side, others folded.',
    sampleSensors: { a: 935, c: 845, d: 845, b: 950, e: 950 },
    evaluator: (s) => s.a > 910 && s.c >= 835 && s.c < 860 && s.d >= 835 && s.d < 860 && s.b > 910 && s.e > 910,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) > 910 (Folded over ring & pinky)', passed: s.a > 910, actualValue: s.a },
        { label: '835 <= Index(c) < 860 (Straight up, touching)', passed: s.c >= 835 && s.c < 860, actualValue: s.c },
        { label: '835 <= Middle(d) < 860 (Straight up, touching)', passed: s.d >= 835 && s.d < 860, actualValue: s.d },
        { label: 'Ring(b) > 910 (Curled in palm)', passed: s.b > 910, actualValue: s.b },
        { label: 'Pinky(e) > 910 (Curled in palm)', passed: s.e > 910, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'v',
    title: 'ASL Letter V',
    conditionCode: 'a > 920 && c < 835 && d < 835 && b > 920 && e > 920',
    description: 'Index and middle fingers extended upward spread wide apart in a V (peace sign); ring and pinky curled; thumb folded.',
    aslHandShape: 'Index and middle fingers held up spread apart in a distinct V shape.',
    sampleSensors: { a: 945, c: 810, d: 810, b: 950, e: 950 },
    evaluator: (s) => s.a > 920 && s.c < 835 && s.d < 835 && s.b > 920 && s.e > 920,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) > 920 (Folded across ring)', passed: s.a > 920, actualValue: s.a },
        { label: 'Index(c) < 835 (Straight up spread in V)', passed: s.c < 835, actualValue: s.c },
        { label: 'Middle(d) < 835 (Straight up spread in V)', passed: s.d < 835, actualValue: s.d },
        { label: 'Ring(b) > 920 (Curled in palm)', passed: s.b > 920, actualValue: s.b },
        { label: 'Pinky(e) > 920 (Curled in palm)', passed: s.e > 920, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'w',
    title: 'ASL Letter W',
    conditionCode: 'a > 900 && c < 900 && d < 900 && b < 900 && e > 900',
    description: 'Index, middle, and ring fingers extended upright spread out in a W; thumb holds pinky tip down across palm.',
    aslHandShape: 'Three middle fingers up and spread apart in a W, pinky held down.',
    sampleSensors: { a: 940, c: 840, d: 840, b: 840, e: 950 },
    evaluator: (s) => s.a > 900 && s.c < 900 && s.d < 900 && s.b < 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) > 900 (Holding down pinky)', passed: s.a > 900, actualValue: s.a },
        { label: 'Index(c) < 900 (Straight up in W)', passed: s.c < 900, actualValue: s.c },
        { label: 'Middle(d) < 900 (Straight up in W)', passed: s.d < 900, actualValue: s.d },
        { label: 'Ring(b) < 900 (Straight up in W)', passed: s.b < 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Held curled down)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'x',
    title: 'ASL Letter X',
    conditionCode: 'a > 900 && c > 810 && c < 890 && d > 900 && b > 900 && e > 900',
    description: 'Index finger hooked/bent at knuckle like a question mark or trigger; middle, ring, pinky folded in a fist.',
    aslHandShape: 'Fist with index finger hooked at the knuckle and middle joint.',
    sampleSensors: { a: 940, c: 850, d: 950, b: 950, e: 950 },
    evaluator: (s) => s.a > 900 && s.c > 810 && s.c < 890 && s.d > 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) > 900 (Folded at side/across)', passed: s.a > 900, actualValue: s.a },
        { label: '810 < Index(c) < 890 (Hooked/bent at joint)', passed: s.c > 810 && s.c < 890, actualValue: s.c },
        { label: 'Middle(d) > 900 (Curled in fist)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled in fist)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'y',
    title: 'ASL Letter Y',
    conditionCode: 'a < 850 && c > 900 && d > 900 && b > 900 && e < 900',
    description: 'Thumb and little finger (pinky) extended outward (shaka / hang loose sign); index, middle, ring curled in fist.',
    aslHandShape: 'Thumb and pinky outstretched with middle 3 fingers curled down.',
    sampleSensors: { a: 800, c: 950, d: 950, b: 950, e: 840 },
    evaluator: (s) => s.a < 850 && s.c > 900 && s.d > 900 && s.b > 900 && s.e < 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: 'Thumb(a) < 850 (Extended outward)', passed: s.a < 850, actualValue: s.a },
        { label: 'Index(c) > 900 (Curled in fist)', passed: s.c > 900, actualValue: s.c },
        { label: 'Middle(d) > 900 (Curled in fist)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) < 900 (Extended outward)', passed: s.e < 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
  {
    letter: 'z',
    title: 'ASL Letter Z',
    conditionCode: 'a >= 875 && a <= 925 && c < 880 && d > 900 && b > 900 && e > 900',
    description: 'Index finger extended straight pointing forward/out to trace a Z in the air; middle, ring, pinky curled in fist.',
    aslHandShape: 'Index finger extended straight tracing a Z pattern in the air.',
    sampleSensors: { a: 900, c: 820, d: 950, b: 950, e: 950 },
    evaluator: (s) => s.a >= 875 && s.a <= 925 && s.c < 880 && s.d > 900 && s.b > 900 && s.e > 900,
    matchDetails: (s) => {
      const criteria: RuleCriterion[] = [
        { label: '875 <= Thumb(a) <= 925 (Fist with thumb over fingers)', passed: s.a >= 875 && s.a <= 925, actualValue: s.a },
        { label: 'Index(c) < 880 (Pointing to trace Z)', passed: s.c < 880, actualValue: s.c },
        { label: 'Middle(d) > 900 (Curled in fist)', passed: s.d > 900, actualValue: s.d },
        { label: 'Ring(b) > 900 (Curled in fist)', passed: s.b > 900, actualValue: s.b },
        { label: 'Pinky(e) > 900 (Curled in fist)', passed: s.e > 900, actualValue: s.e },
      ];
      return { matches: criteria.every((c) => c.passed), criteria };
    },
  },
];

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

/**
 * Admin helper to add/register an official or custom rule
 */
export function addCustomRule(
  letter: string,
  conditionCode: string,
  sampleSensors: SensorReading,
  description?: string,
  aslHandShape?: string,
  title?: string
): ASLRule[] {
  const rule = inflateCustomRule({
    letter,
    conditionCode,
    sampleSensors,
    description: description || `Sign ${letter}`,
    aslHandShape: aslHandShape || 'Calibrated posture',
    title: title || `Sign ${letter}`,
  });
  return saveCustomRuleToLocal(rule);
}

/**
 * Admin helper to delete a rule
 */
export function deleteCustomRule(letter: string): ASLRule[] {
  return deleteCustomRuleFromLocal(letter);
}

/**
 * Admin helper to reset rules to factory defaults
 */
export function resetRulesToDefault(): void {
  clearAllCustomRules();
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
  const remainingStandard = STANDARD_ASL_RULES.filter(
    (s) => !customLetters.has(s.letter.toLowerCase())
  );
  return [...custom, ...remainingStandard];
}

/**
 * Default global ASL_RULES array (dynamically reflects both standard and stored custom rules)
 */
export const ASL_RULES: ASLRule[] = getAllActiveRules();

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
    return { detectedLetter: null, rule: null, allMatches: [] };
  }

  return {
    detectedLetter: matches[0].letter,
    rule: matches[0].rule,
    allMatches: matches.map((m) => m.letter),
  };
}
