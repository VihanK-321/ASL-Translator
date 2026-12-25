import { useEffect, useState } from 'react';
import type { SensorReading } from '../types.ts';

// Which finger is wired to each analog pin, A0..A4. The standard wiring is
// A0 thumb, A1 index, A2 middle, A3 ring, A4 little. Finger check (Tune) can change it
// when sensors were wired to other pins, so nothing has to be rewired.
export type FingerKey = 'a' | 'c' | 'd' | 'b' | 'e';

export const FINGER_ORDER: FingerKey[] = ['a', 'c', 'd', 'b', 'e'];
export const FINGER_NAMES: Record<FingerKey, string> = {
  a: 'Thumb',
  c: 'Index',
  d: 'Middle',
  b: 'Ring',
  e: 'Little',
};
export const DEFAULT_PIN_MAP: FingerKey[] = ['a', 'c', 'd', 'b', 'e'];

export type GloveHand = 'right' | 'left';
const KEYS: Record<GloveHand, string> = { right: 'asl-pin-map', left: 'asl-pin-map-left' };
const EVENT = 'asl-pin-map-change';

function isValid(m: unknown): m is FingerKey[] {
  return (
    Array.isArray(m) &&
    m.length === 5 &&
    FINGER_ORDER.every((k) => m.includes(k))
  );
}

export function getPinMap(side: GloveHand = 'right'): FingerKey[] {
  try {
    const m = JSON.parse(localStorage.getItem(KEYS[side]) || 'null');
    if (isValid(m)) return m;
  } catch {
    /* fall through */
  }
  return [...DEFAULT_PIN_MAP];
}

export function setPinMap(map: FingerKey[], side: GloveHand = 'right') {
  if (!isValid(map)) return;
  localStorage.setItem(KEYS[side], JSON.stringify(map));
  window.dispatchEvent(new Event(EVENT));
}

export function resetPinMap(side: GloveHand = 'right') {
  localStorage.removeItem(KEYS[side]);
  window.dispatchEvent(new Event(EVENT));
}

export function isStandardPinMap(map = getPinMap()) {
  return map.every((k, i) => k === DEFAULT_PIN_MAP[i]);
}

/** The analog pin a finger is read from, e.g. "A0". */
export function pinOf(finger: FingerKey, map = getPinMap()) {
  return `A${map.indexOf(finger)}`;
}

/** Turn five readings in pin order A0..A4 into finger readings. */
export function readingsToSensors(parts: number[], map = getPinMap()): SensorReading {
  const out = { a: 0, c: 0, d: 0, b: 0, e: 0 };
  map.forEach((finger, i) => {
    out[finger] = parts[i];
  });
  return out;
}

export function usePinMap(side: GloveHand = 'right'): FingerKey[] {
  const [map, setMap] = useState(() => getPinMap(side));
  useEffect(() => {
    const update = () => setMap(getPinMap(side));
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, [side]);
  return map;
}
