import { useEffect, useState } from 'react';
import type { SensorReading } from '../types.ts';

// Settings for the second (left) glove, kept on this device.
// - Its own flat-hand / fist calibration: its raw readings are scaled onto the
//   range the letter rules expect, so a glove that reads differently still works.
// - How long a left-hand shape keeps counting after the glove last reports it.

const CAL_KEY = 'asl-left-calibration';
const HOLD_KEY = 'asl-left-hold-ms';
const EVENT = 'asl-left-glove-change';
const FINGERS: (keyof SensorReading)[] = ['a', 'c', 'd', 'b', 'e'];

/** The rules' straight and fully bent readings (see the default calibration). */
const RULE_OPEN = 820;
const RULE_CLOSED = 960;

export interface LeftCalibration {
  open: SensorReading;
  closed: SensorReading;
}

const notify = () => window.dispatchEvent(new Event(EVENT));

export function getLeftCalibration(): LeftCalibration | null {
  try {
    const c = JSON.parse(localStorage.getItem(CAL_KEY) || 'null');
    if (c && FINGERS.every((k) => typeof c.open?.[k] === 'number' && typeof c.closed?.[k] === 'number')) return c;
  } catch {
    /* fall through */
  }
  return null;
}

export function setLeftCalibration(c: LeftCalibration | null) {
  if (c) localStorage.setItem(CAL_KEY, JSON.stringify(c));
  else localStorage.removeItem(CAL_KEY);
  notify();
}

/**
 * The wiring map changed: each pin's saved flat/fist reading now belongs to another finger.
 * oldMap[i] / newMap[i] name the finger read from pin A{i} before and after.
 */
export function remapLeftCalibration(oldMap: (keyof SensorReading)[], newMap: (keyof SensorReading)[]) {
  const cal = getLeftCalibration();
  if (!cal || oldMap.every((k, i) => k === newMap[i])) return;
  const open = { ...cal.open };
  const closed = { ...cal.closed };
  oldMap.forEach((oldK, i) => {
    open[newMap[i]] = cal.open[oldK];
    closed[newMap[i]] = cal.closed[oldK];
  });
  setLeftCalibration({ open, closed });
}

/** Left glove readings scaled onto the rules' range using its own calibration (unchanged if none). */
export function calibrateLeft(s: SensorReading, cal = getLeftCalibration()): SensorReading {
  if (!cal) return s;
  const out = { ...s };
  for (const k of FINGERS) {
    const span = cal.closed[k] - cal.open[k];
    // A finger that barely changed between flat and fist can't be scaled; keep its reading
    if (Math.abs(span) < 10) continue;
    const t = (s[k] - cal.open[k]) / span;
    out[k] = Math.round(RULE_OPEN + Math.max(-0.3, Math.min(1.3, t)) * (RULE_CLOSED - RULE_OPEN));
  }
  return out;
}

export const HOLD_MIN_MS = 500;
export const HOLD_MAX_MS = 4000;
export const HOLD_DEFAULT_MS = 1500;

/** How long a left-hand shape counts after the left glove last reported it */
export function getLeftHoldMs(): number {
  const n = Number(localStorage.getItem(HOLD_KEY));
  return Number.isFinite(n) && n >= HOLD_MIN_MS && n <= HOLD_MAX_MS ? n : HOLD_DEFAULT_MS;
}

export function setLeftHoldMs(ms: number) {
  localStorage.setItem(HOLD_KEY, String(Math.round(Math.max(HOLD_MIN_MS, Math.min(HOLD_MAX_MS, ms)))));
  notify();
}

/** Re-renders when either left-glove setting changes */
export function useLeftGloveSettings() {
  const read = () => ({ calibration: getLeftCalibration(), holdMs: getLeftHoldMs() });
  const [v, setV] = useState(read);
  useEffect(() => {
    const update = () => setV(read());
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return v;
}
