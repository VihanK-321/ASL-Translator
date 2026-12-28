import { useEffect, useState } from 'react';

// How long a left-hand shape keeps counting after the left glove last reports it, kept on this device.

const HOLD_KEY = 'asl-left-hold-ms';
const EVENT = 'asl-left-glove-change';
const notify = () => window.dispatchEvent(new Event(EVENT));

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

/** Re-renders when the left-glove setting changes */
export function useLeftGloveSettings() {
  const read = () => ({ holdMs: getLeftHoldMs() });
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
