import { useCallback, useEffect, useRef, useState } from 'react';
import { soundFx } from './soundEffects.ts';

const KEY = 'asl_auto_speak';

/** Say text out loud, at the app volume */
export function speakAloud(text: string): void {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.95;
  u.lang = 'en-US';
  u.volume = soundFx.volume;
  window.speechSynthesis.speak(u);
}

/**
 * The glove is your voice: says each finished word of your sentence (one that ends in a space).
 * Lives above the pages, so switching between them never repeats or splits a word.
 * `active`: on a page where your signs are speech. `hold`: wait (the microphone is listening and
 * would hear the app), then say what was missed.
 */
export function useAutoSpeak(sentence: string, active: boolean, hold: boolean) {
  const [on, setOnState] = useState(() => {
    try {
      return localStorage.getItem(KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const setOn = useCallback((v: boolean) => {
    setOnState(v);
    try {
      localStorage.setItem(KEY, v ? 'on' : 'off');
    } catch {}
  }, []);

  const spokenUpTo = useRef(sentence.length);
  const sayNew = () => {
    const end = sentence.lastIndexOf(' ') + 1;
    if (end <= spokenUpTo.current) return;
    const fresh = sentence.slice(spokenUpTo.current, end).trim();
    spokenUpTo.current = end;
    if (fresh) speakAloud(fresh);
  };

  useEffect(() => {
    if (sentence.length < spokenUpTo.current) spokenUpTo.current = sentence.length; // removed or cleared
    // Words finished meanwhile are never said later; one still being spelled is, once it is done
    if (!active || !on) spokenUpTo.current = Math.max(spokenUpTo.current, sentence.lastIndexOf(' ') + 1);
    else if (!hold) sayNew();
  }, [sentence, active, on, hold]);

  /** Say any words still waiting, before the sentence is cleared */
  const flush = () => {
    if (active && on) sayNew();
  };
  /** The whole sentence was corrected: say it again from the start, not just its last letters */
  const restart = () => {
    spokenUpTo.current = 0;
  };
  return { on, setOn, flush, restart };
}
