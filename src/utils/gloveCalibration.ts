import { useEffect, useState } from 'react';
import type { SensorReading } from '../types.ts';
import type { GloveHand } from './pinMap.ts';

// Each glove's own flat-hand / fist calibration, kept on this device. Its raw readings are scaled
// onto the range the letter rules expect, so a glove that reads differently still works.

const KEYS: Record<GloveHand, string> = { right: 'asl-right-calibration', left: 'asl-left-calibration' };
const EVENT = 'asl-glove-calibration-change';
const FINGERS: (keyof SensorReading)[] = ['a', 'c', 'd', 'b', 'e'];

/** The rules' straight and fully bent readings (see the default calibration). */
const RULE_OPEN = 820;
const RULE_CLOSED = 960;

export interface GloveCalibration {
  open: SensorReading;
  closed: SensorReading;
  /** The relaxed hand, if it was learned: this shape writes nothing (see idleHand.ts) */
  rest?: SensorReading;
}

const notify = () => window.dispatchEvent(new Event(EVENT));

export function getGloveCalibration(side: GloveHand): GloveCalibration | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEYS[side]) || 'null');
    if (c && FINGERS.every((k) => typeof c.open?.[k] === 'number' && typeof c.closed?.[k] === 'number')) {
      if (c.rest && !FINGERS.every((k) => typeof c.rest[k] === 'number')) delete c.rest;
      return c;
    }
  } catch {
    /* fall through */
  }
  return null;
}

export function setGloveCalibration(side: GloveHand, c: GloveCalibration | null) {
  if (c) localStorage.setItem(KEYS[side], JSON.stringify(c));
  else localStorage.removeItem(KEYS[side]);
  notify();
}

/**
 * The wiring map changed: each pin's saved flat/fist reading now belongs to another finger.
 * oldMap[i] / newMap[i] name the finger read from pin A{i} before and after.
 */
export function remapGloveCalibration(
  side: GloveHand,
  oldMap: (keyof SensorReading)[],
  newMap: (keyof SensorReading)[]
) {
  const cal = getGloveCalibration(side);
  if (!cal || oldMap.every((k, i) => k === newMap[i])) return;
  const open = { ...cal.open };
  const closed = { ...cal.closed };
  const rest = cal.rest && { ...cal.rest };
  oldMap.forEach((oldK, i) => {
    open[newMap[i]] = cal.open[oldK];
    closed[newMap[i]] = cal.closed[oldK];
    if (rest) rest[newMap[i]] = cal.rest![oldK];
  });
  setGloveCalibration(side, { open, closed, ...(rest && { rest }) });
}

/** A glove's readings scaled onto the rules' range using its own calibration (unchanged if none). */
export function calibrateGlove(side: GloveHand, s: SensorReading, cal = getGloveCalibration(side)): SensorReading {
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

/** Re-renders when this glove's calibration changes */
export function useGloveCalibration(side: GloveHand): GloveCalibration | null {
  const [v, setV] = useState(() => getGloveCalibration(side));
  useEffect(() => {
    const update = () => setV(getGloveCalibration(side));
    update();
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, [side]);
  return v;
}
