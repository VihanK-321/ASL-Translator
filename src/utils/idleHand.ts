import type { SensorReading } from '../types.ts';
import { calibrateGlove, getGloveCalibration } from './gloveCalibration.ts';
import type { GloveHand } from './pinMap.ts';

// Tells a resting hand from a signing one, so an idle glove doesn't fill the sentence.
// 1. A hand in the relaxed shape learned in Flat hand and fist is resting.
// 2. One hold writes a letter at most MAX_COUNTS times (LL needs two); after that a hand that
//    still hasn't moved is resting.

const FINGERS: (keyof SensorReading)[] = ['a', 'c', 'd', 'b', 'e'];
/** Every finger this close to the relaxed shape is resting (flat to fist is about 100 to 140) */
export const REST_NEAR = 18;
/** ...until one is this far from it, so a hand on the edge doesn't switch back and forth */
const REST_LEAVE = 26;
/** A finger changing this much counts as the hand moving */
const MOVED = 20;
export const MAX_COUNTS = 2;
/** How long after the last letter a still hand is shown as resting */
const SHOW_AFTER_MS = 1500;
/** The glove's own code sends a held letter about every 3 seconds */
const SERIAL_REPEAT_MS = 3500;

/** Is this calibrated reading the relaxed shape saved for this glove? */
export function isRelaxedShape(side: GloveHand, s: SensorReading, near = REST_NEAR): boolean {
  const cal = getGloveCalibration(side);
  if (!cal?.rest) return false;
  const rest = calibrateGlove(side, cal.rest, cal);
  return FINGERS.every((k) => Math.abs(s[k] - rest[k]) <= near);
}

export function createIdleTracker() {
  let around: SensorReading | null = null;
  let lastAt = 0;
  let count = 0;
  let countedAt = 0;
  let relaxed = false;
  let serial = { letter: '', at: 0, count: 0 };
  const release = () => {
    count = 0;
    serial = { letter: '', at: 0, count: 0 };
  };
  return {
    /** A new right-glove reading; true if the hand is resting */
    reading(s: SensorReading, now: number): boolean {
      if (!around || FINGERS.some((k) => Math.abs(s[k] - around![k]) > MOVED)) {
        around = { ...s };
        count = 0;
      } else {
        // Follow slow drift, so a sensor warming up isn't taken for a movement
        const part = Math.min(1, (now - lastAt) / 2000);
        for (const k of FINGERS) around[k] += (s[k] - around[k]) * part;
      }
      lastAt = now;
      relaxed = isRelaxedShape('right', s, relaxed ? REST_LEAVE : REST_NEAR);
      return relaxed || (count >= MAX_COUNTS && now - countedAt >= SHOW_AFTER_MS);
    },
    /** This hold has already written all the letters it may */
    full: () => count >= MAX_COUNTS,
    counted(now: number) {
      count++;
      countedAt = now;
    },
    /** A letter sent by the glove's own code; false if it only repeats what a still hand holds */
    acceptSerial(letter: string, now: number): boolean {
      const repeats = serial.letter === letter && now - serial.at <= SERIAL_REPEAT_MS;
      serial = { letter, at: now, count: repeats ? serial.count + 1 : 1 };
      return serial.count <= MAX_COUNTS;
    },
    /** Start fresh: the other hand changed, a moving sign was made, or the glove was unplugged */
    release,
  };
}
