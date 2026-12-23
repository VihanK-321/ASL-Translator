/**
 * AI helpers, using Google's Gemini through Firebase AI Logic on the free (Spark) plan.
 * The Gemini key lives with Firebase, not in this code. App Check (reCAPTCHA v3) proves the
 * requests come from this app.
 *
 * AI is OFF until the person turns it on and confirms they're 18 or older (Google's terms), after a
 * notice that their words go to Google. Nothing is sent before that. Off again any time.
 */
import { getAI, getGenerativeModel, GoogleAIBackend, type GenerativeModel } from 'firebase/ai';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { useEffect, useState } from 'react';
import { app } from '../firebase.ts';

// ---- The person's choice: AI off unless they turned it on ----
const CONSENT_KEY = 'asl_ai_on';
const consentListeners = new Set<(on: boolean) => void>();
export function aiEnabled(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === 'yes';
  } catch {
    return false;
  }
}
export function setAIEnabled(on: boolean): void {
  try {
    localStorage.setItem(CONSENT_KEY, on ? 'yes' : 'no');
  } catch {}
  consentListeners.forEach((f) => f(on));
}
export function useAIEnabled(): boolean {
  const [on, setOn] = useState(aiEnabled);
  useEffect(() => {
    consentListeners.add(setOn);
    return () => {
      consentListeners.delete(setOn);
    };
  }, []);
  return on;
}

// reCAPTCHA v3 site key for App Check (public by design; the secret key stays in Firebase)
const RECAPTCHA_SITE_KEY = '6Ld91E4uAAAAAKLjMXjnWM2hYT6-LKubjpu_VKsK';

// Billing not required for either, per Firebase's model list
const FAST_MODEL = 'gemini-3.5-flash-lite'; // quick, frequent jobs
const CHAT_MODEL = 'gemini-3.8-flash'; // answering questions

let appCheckStarted = false;
const startAppCheck = () => {
  if (appCheckStarted) return;
  appCheckStarted = true;
  try {
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
      // Local testing: Firebase prints a debug token in the browser console to register once
      (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    initializeAppCheck(app, { provider: new ReCaptchaV3Provider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
  } catch {}
};

const models = new Map<string, GenerativeModel>();
const model = (name: string, systemInstruction: string) => {
  const key = name + '|' + systemInstruction.slice(0, 40);
  let m = models.get(key);
  if (!m) {
    startAppCheck();
    const ai = getAI(app, { backend: new GoogleAIBackend() });
    m = getGenerativeModel(ai, { model: name, systemInstruction });
    models.set(key, m);
  }
  return m;
};

/** Whether the last AI call worked (false after a failure, so the app can explain) */
export const aiStatus = { lastError: '' as string };

const run = async (name: string, system: string, prompt: string, timeoutMs = 12000): Promise<string | null> => {
  if (!aiEnabled()) return null; // never sent unless the person turned AI on
  try {
    const call = model(name, system).generateContent(prompt);
    const result = await Promise.race([
      call,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out')), timeoutMs)),
    ]);
    const text = result.response.text().trim();
    aiStatus.lastError = '';
    return text || null;
  } catch (err) {
    aiStatus.lastError = err instanceof Error ? err.message : String(err);
    console.warn('AI unavailable:', aiStatus.lastError);
    return null;
  }
};

const APP_GUIDE = `The ASL Signal Translator app works with a glove that has five flex sensors and reads
American Sign Language fingerspelling. Tabs: Sign to Speech (sign with the glove, words are written and
said aloud), Speech to Sign (the other person speaks or types; big captions show it and an avatar signs it),
Setup (Connect the glove by USB in Chrome or Edge; Calibrate with Finger check and record your own signs;
User guide), Practice (flashcards, timed challenge, word spelling, phrase videos, sign dictionary).
History (top bar) keeps what was signed and heard. iPhones can show the glove from another device signed in
to the same account. Some letters look alike to the glove (for example U, V, R and H; M, N, S, T and A).`;

/** Answer a question about ASL, the app or the glove. `history` is the chat so far. */
export async function askAI(question: string, history: { from: 'you' | 'ai'; text: string }[]): Promise<string | null> {
  const system = `You are the friendly helper inside an ASL glove app. Answer questions about American Sign
Language, Deaf culture and using the app or glove. Be short and clear (a few sentences or a short list), in
plain language. If you are not sure, say so. Never ask for personal information.\n\n${APP_GUIDE}`;
  const convo = history
    .slice(-8)
    .map((m) => `${m.from === 'you' ? 'User' : 'Helper'}: ${m.text}`)
    .join('\n');
  return run(CHAT_MODEL, system, `${convo}${convo ? '\n' : ''}User: ${question}\nHelper:`, 20000);
}

/**
 * Turn what the glove spelled into a proper English sentence, choosing between letters the glove
 * can't tell apart by looking at the words around them. Returns null if there's nothing to change.
 */
export async function fixSentence(spelled: string, lookAlikeGroups: string[][]): Promise<string | null> {
  const text = spelled.trim();
  if (!text) return null;
  const groups = lookAlikeGroups.filter((g) => g.length > 1).map((g) => g.join('/').toUpperCase()).join(', ');
  const system = `You fix sentences fingerspelled with a sensor glove. The glove cannot tell some letters apart;
these groups look the same to it: ${groups}. Any letter may have been read as another letter in its group, and
letters can be missing, doubled or extra. Use the surrounding words to choose the most likely intended English
sentence. Keep the meaning and the user's words; do not add new ideas. Reply with only the corrected sentence,
in lower case, with no quotes or explanation. If it already reads correctly, reply with it unchanged.`;
  const out = await run(FAST_MODEL, system, text);
  if (!out) return null;
  const clean = out.replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  return clean && clean !== text.toLowerCase() ? clean : null;
}

/**
 * Rewrite spoken English into ASL word order (gloss), so the avatar signs it more naturally:
 * topic first, question words at the end, no "is/are/the". Returns upper-case words, or null.
 */
export async function toAslOrder(english: string): Promise<string | null> {
  const text = english.trim();
  if (!text) return null;
  const system = `Rewrite English into ASL gloss word order for a signing avatar. Rules: time words first, then
topic, then comment; question words (WHAT, WHERE, WHO, WHEN, WHY, HOW) at the end; drop articles and forms of
"be" (a, an, the, is, are, am, was, were); keep names and numbers. Use only plain English words that exist in
the input or simple synonyms. Reply with only the gloss in UPPER CASE, words separated by spaces, no
punctuation, no explanation.`;
  const out = await run(FAST_MODEL, system, text);
  if (!out) return null;
  const gloss = out.toUpperCase().replace(/[^A-Z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
  return gloss || null;
}
