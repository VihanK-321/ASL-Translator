import { useEffect, useState } from 'react';
import { aiEnabled } from './ai.ts';
import { soundFx } from './soundEffects.ts';

// Everything the app says out loud goes through here: it picks the most natural voice the browser
// has, writes the signed words as a proper sentence (voices read punctuation as tone and pauses),
// and lets each word finish before the next one.

const VOICE_KEY = 'asl-voice';
const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);

/** How natural a voice sounds, going by the names browsers and phones give them */
function score(v: SpeechSynthesisVoice): number {
  const n = v.name;
  let s = 10;
  if (/natural|neural/i.test(n)) s = /\b(Ava|Andrew|Emma|Brian)\b/.test(n) ? 100 : /\b(Aria|Jenny|Guy)\b/.test(n) ? 95 : 90;
  else if (/premium/i.test(n)) s = 85;
  else if (/enhanced/i.test(n)) s = 80;
  else if (/^Google/i.test(n)) s = 70;
  else if (/^Samantha/i.test(n)) s = 50;
  else if (/\b(Zira|Mark)\b/.test(n)) s = 20;
  // Joke and very old voices on Macs
  else if (/^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Fred|Good News|Jester|Junior|Kathy|Organ|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox)/.test(n)) s = 0;
  if (!/^en[-_]US/i.test(v.lang)) s -= 25;
  return s;
}

/** English voices, most natural first */
export function englishVoices(): SpeechSynthesisVoice[] {
  return (synth()?.getVoices() ?? []).filter((v) => /^en\b/i.test(v.lang.replace('_', '-'))).sort((a, b) => score(b) - score(a));
}

export function chosenVoice(): string {
  try {
    return localStorage.getItem(VOICE_KEY) ?? '';
  } catch {
    return '';
  }
}
/** '' = the app picks */
export function chooseVoice(uri: string): void {
  try {
    if (uri) localStorage.setItem(VOICE_KEY, uri);
    else localStorage.removeItem(VOICE_KEY);
  } catch {}
}

// An online voice that failed is skipped for a while, so talking doesn't stall each time
let onlineBadUntil = 0;

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = englishVoices();
  const online = navigator.onLine !== false && Date.now() > onlineBadUntil;
  const chosen = voices.find((v) => v.voiceURI === chosenVoice());
  if (chosen && (chosen.localService || online)) return chosen;
  // Online voices send the words to the browser's maker, so with AI help off the app doesn't pick one
  return voices.find((v) => v.localService || (online && aiEnabled())) ?? null;
}

/** The browser's English voices, for the voice setting; they can arrive a moment after the page */
export function useEnglishVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState(englishVoices);
  useEffect(() => {
    const s = synth();
    const update = () => setVoices(englishVoices());
    update();
    s?.addEventListener?.('voiceschanged', update);
    return () => s?.removeEventListener?.('voiceschanged', update);
  }, []);
  return voices;
}
synth()?.getVoices(); // starts loading them

const WH = 'what|where|when|who|why|how|which';
const AUX = "is|are|was|were|do|does|did|can|could|will|would|should|have|has|am|may";
const PRONOUN = 'i|you|he|she|it|we|they|this|that|there|my|your|his|her|our|their|the|a|an|anyone|someone|everyone';
const QUESTION = [
  new RegExp(`^(${WH}) (?!(${PRONOUN})\\b)(\\w+ ){0,2}?(${AUX})\\b`),
  new RegExp(`^(${AUX}) (${PRONOUN})\\b`),
  new RegExp(` (${WH})$`), // ASL order: YOUR NAME WHAT
];
const SHORT: [RegExp, string][] = [
  [/\bi am (?=\w)/g, "i'm "],
  [/\b(you|we|they) are (?=\w)/g, "$1're "],
  [/\b(it|that|he|she|what|where|who) is (?=\w)/g, "$1's "],
  [/\b(do|does|did|is|are|was|were|could|would|should|have|has) not\b/g, "$1n't"],
  [/\bcan ?not\b/g, "can't"],
  [/\bwill not\b/g, "won't"],
  [/\blet us (?=\w)/g, "let's "],
];
const CAPITALS: Record<string, string> = { i: 'I', asl: 'ASL', tv: 'TV', usa: 'USA', ok: 'okay' };

/** Signed words written the way a person would say them: "what is your name" → "What's your name?" */
export function toSpoken(text: string, whole = true): string {
  const t = text.trim().replace(/\s+/g, ' ');
  // Already written as a sentence
  if (/[.?!]$/.test(t) && t !== t.toUpperCase() && t !== t.toLowerCase()) return t;
  const parts = t
    .toLowerCase()
    // Two things said one after the other
    .replace(/ (?=(my name is|nice to meet you|how are you|what is your name)\b)/g, '\n')
    .replace(/([.?!]) /g, '$1\n')
    .split('\n')
    .filter(Boolean);
  return parts
    .map((p) => {
      let s = p;
      const asks = QUESTION.some((q) => q.test(s));
      s = s.replace(/^(hello|hi|hey|yes) (?=\w)/, '$1, ').replace(/^no (?=(i|you|he|she|it|we|they|thank|thanks)\b)/, 'no, ');
      for (const [from, to] of SHORT) s = s.replace(from, to);
      s = s.replace(/\b[a-z]+\b/g, (w) => CAPITALS[w] ?? w);
      s = s[0].toUpperCase() + s.slice(1);
      if (whole && /[\w']$/.test(s)) s += asks ? '?' : '.';
      return s;
    })
    .join(' ');
}

let queue: string[] = [];
let run = 0; // goes up whenever talking is stopped, so old callbacks do nothing
let talking = false;
let current: SpeechSynthesisUtterance | null = null; // kept, or Chrome can drop it before it ends

function next(): void {
  const s = synth();
  const text = queue[0];
  if (!s || !text) {
    talking = false;
    current = null;
    return;
  }
  talking = true;
  const mine = run;
  const voice = pickVoice();
  const u = new SpeechSynthesisUtterance(text);
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? 'en-US';
  u.rate = voice && score(voice) >= 60 ? 1 : 0.95;
  u.volume = soundFx.volume;
  current = u;
  let over = false;
  const finish = (failed: boolean) => {
    if (over || mine !== run) return;
    over = true;
    clearTimeout(noStart);
    clearTimeout(tooLong);
    if (failed && voice && !voice.localService) {
      onlineBadUntil = Date.now() + 60_000; // say it again with a voice on this device
      run++;
      s.cancel();
    } else queue.shift();
    next();
  };
  const noStart = setTimeout(() => finish(true), voice && !voice.localService ? 5000 : 10_000);
  const tooLong = setTimeout(() => finish(false), 8000 + text.length * 150);
  u.onstart = () => clearTimeout(noStart);
  u.onend = () => finish(false);
  u.onerror = () => finish(true);
  s.speak(u);
}

export function stopSpeaking(): void {
  run++;
  queue = [];
  talking = false;
  synth()?.cancel();
}

/** Say text out loud, at the app volume. `after`: wait for what is being said instead of cutting it off */
export function speakAloud(text: string, { after = false } = {}): void {
  if (!text.trim() || !synth()) return;
  if (!after) stopSpeaking();
  // A word or two on its own isn't a sentence yet; a full stop would make each one sound final
  const whole = !after || text.trim().split(/\s+/).length > 2;
  // Chrome's online voices stop after about 15 seconds, so long text is said a sentence at a time
  queue.push(...(toSpoken(text, whole).match(/[^.?!]+[.?!]*\s*/g) ?? []).map((x) => x.trim()).filter(Boolean));
  if (!talking) next();
}
