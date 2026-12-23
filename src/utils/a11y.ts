import { useEffect, useState } from 'react';

/**
 * Accessibility settings, saved on this device and applied as data- attributes on <html>
 * so plain CSS can react to them:
 *   data-text="large" | "xlarge"   bigger text and controls
 *   data-contrast="high"           stronger text, borders and focus rings
 *   data-motion="reduce"           motion off, even if the device setting allows it
 */
export type TextSize = 'normal' | 'large' | 'xlarge';
export interface A11ySettings {
  textSize: TextSize;
  highContrast: boolean;
  reduceMotion: boolean;
  announceLetters: boolean;
  /** How long a sign must be held steady before it counts (ms). */
  holdMs: number;
  /** How long a held sign waits before it counts again (ms). */
  repeatMs: number;
  /** Pause after the last letter that finishes a fingerspelled word (ms); 0 = never. */
  wordPauseMs: number;
}

const KEY = 'asl-a11y-settings';
const DEFAULTS: A11ySettings = {
  textSize: 'normal',
  highContrast: false,
  reduceMotion: false,
  announceLetters: true,
  holdMs: 700,
  repeatMs: 2500,
  wordPauseMs: 6000,
};

function load(): A11ySettings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return DEFAULTS;
  }
}

let current: A11ySettings = load();
const listeners = new Set<(s: A11ySettings) => void>();

export function applyA11y(s: A11ySettings = current) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (s.textSize === 'normal') delete root.dataset.text;
  else root.dataset.text = s.textSize;
  if (s.highContrast) root.dataset.contrast = 'high';
  else delete root.dataset.contrast;
  if (s.reduceMotion) root.dataset.motion = 'reduce';
  else delete root.dataset.motion;
}

export function getA11y() {
  return current;
}

export function setA11y(patch: Partial<A11ySettings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {}
  applyA11y(current);
  listeners.forEach((l) => l(current));
}

export function useA11y(): [A11ySettings, (patch: Partial<A11ySettings>) => void] {
  const [s, setS] = useState(current);
  useEffect(() => {
    listeners.add(setS);
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return [s, setA11y];
}

/** True when motion should be off: the app setting or the device setting. */
export function motionReduced() {
  if (current.reduceMotion) return true;
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

// Apply saved settings as soon as the app loads, before first paint of the UI.
applyA11y();
