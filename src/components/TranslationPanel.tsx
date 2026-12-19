import React, { useState, useEffect, useRef } from 'react';
import { TranslationToken, SensorReading } from '../types.ts';
import { ASL_RULES } from '../utils/aslRules.ts';
import { ASLHandShapeGraphic } from './ASLHandShapeGraphic.tsx';
import { soundFx } from '../utils/soundEffects.ts';
import { QuickSpeak } from './QuickSpeak.tsx';
import { playPhrase } from '../utils/avatarSigns.ts';
import { currentPartialWord, suggestForText } from '../utils/wordSuggest.ts';
import {
  Volume2,
  VolumeX,
  Trash2,
  Delete,
  Space,
  Save,
  Copy,
  Check,
  History,
  Sparkles,
  Languages,
  Lightbulb,
  Download,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  collection,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase.ts';

interface TranslationPanelProps {
  currentLetter: string | null;
  sensorSnapshot: SensorReading;
  tokenHistory: TranslationToken[];
  onAddSpace: () => void;
  onBackspace: () => void;
  onClear: () => void;
  onAddLetter: (letter: string) => void;
  /** Replace the last `replaceChars` characters of the sentence with `text` and a space. */
  onCompleteWord?: (replaceChars: number, text: string) => void;
}

interface SavedTranslation {
  id: string;
  text: string;
  createdAt: any;
}

export const TranslationPanel: React.FC<TranslationPanelProps> = ({
  currentLetter,
  sensorSnapshot,
  tokenHistory,
  onAddSpace,
  onBackspace,
  onClear,
  onAddLetter,
  onCompleteWord,
}) => {
  const { user } = useAuth();
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [savedList, setSavedList] = useState<SavedTranslation[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  // Compute full assembled text from token history
  const assembledText = tokenHistory.map((t) => t.letter).join('');
  const partialWord = currentPartialWord(assembledText);
  const suggestions = onCompleteWord ? suggestForText(assembledText) : [];

  // Voice speech synthesis
  const speakText = (textToSpeak: string) => {
    if (!textToSpeak || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.rate = 0.95;
    utterance.pitch = 1.0;
    utterance.lang = 'en-US';
    utterance.volume = soundFx.volume; // follows the app volume slider
    window.speechSynthesis.speak(utterance);
  };

  // Keyboard shortcuts while on Translate: Space adds a space, Backspace removes the last
  // letter, Enter speaks the sentence. Ignored while typing in a field, on a focused
  // button or link (so Space/Enter still press it), or while a dialog is open.
  const shortcutRef = useRef({ onAddSpace, onBackspace, speak: () => speakText(assembledText) });
  shortcutRef.current = { onAddSpace, onBackspace, speak: () => speakText(assembledText) };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(t.tagName))) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const k = shortcutRef.current;
      if (e.key === ' ') {
        e.preventDefault();
        k.onAddSpace();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        k.onBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        k.speak();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Trigger speak when spaces are added or words completed if autoSpeak is on
  useEffect(() => {
    if (autoSpeak && tokenHistory.length > 0) {
      const lastToken = tokenHistory[tokenHistory.length - 1];
      if (lastToken.letter === ' ') {
        // Find last word
        const words = assembledText.trim().split(/\s+/);
        const lastWord = words[words.length - 1];
        if (lastWord) speakText(lastWord);
      }
    }
  }, [tokenHistory, autoSpeak, assembledText]);

  // Load user saved translation history from Firestore and LocalStorage
  useEffect(() => {
    if (!user) {
      setSavedList([]);
      return;
    }

    const localKey = `asl_translations_${user.uid}`;
    const getLocalItems = (): SavedTranslation[] => {
      try {
        const raw = localStorage.getItem(localKey);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    };

    const initialLocal = getLocalItems();
    setSavedList(initialLocal);

    if (user.isLocalMode) {
      return;
    }

    try {
      const translationsCol = collection(db, 'users', user.uid, 'translations');
      const q = query(translationsCol, orderBy('createdAt', 'desc'), limit(15));

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const items: SavedTranslation[] = [];
          snapshot.forEach((doc) => {
            items.push({
              id: doc.id,
              text: doc.data().text,
              createdAt: doc.data().createdAt,
            });
          });
          if (items.length > 0) {
            setSavedList(items);
          }
        },
        (error) => {
          console.warn('Firestore history subscription notice (falling back to local cache):', error);
          setSavedList(getLocalItems());
        }
      );

      return () => unsubscribe();
    } catch (e) {
      console.warn('History subscription fallback:', e);
      setSavedList(getLocalItems());
    }
  }, [user]);

  const handleSaveToFirebase = async () => {
    if (!user) {
      alert('Please sign in or start a session to save your translations.');
      return;
    }
    const textToSave = assembledText.trim();
    if (!textToSave) return;

    const localKey = `asl_translations_${user.uid}`;
    const saveLocally = () => {
      try {
        const raw = localStorage.getItem(localKey);
        const existing: SavedTranslation[] = raw ? JSON.parse(raw) : [];
        const newItem: SavedTranslation = {
          id: 'local-' + Date.now(),
          text: textToSave,
          createdAt: new Date().toISOString(),
        };
        const updated = [newItem, ...existing.slice(0, 20)];
        localStorage.setItem(localKey, JSON.stringify(updated));
        setSavedList(updated);
      } catch (err) {
        console.warn('Local save error:', err);
      }
    };

    if (user.isLocalMode) {
      saveLocally();
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
      return;
    }

    try {
      setIsSaving(true);
      const translationsCol = collection(db, 'users', user.uid, 'translations');
      await addDoc(translationsCol, {
        userId: user.uid,
        text: textToSave,
        tokens: tokenHistory.map((t) => ({ letter: t.letter, source: t.source })),
        createdAt: serverTimestamp(),
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    } catch (err) {
      console.warn('Firestore cloud save failed, caching locally instead:', err);
      saveLocally();
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopy = () => {
    if (!assembledText) return;
    navigator.clipboard.writeText(assembledText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Download the sentence, plus any saved translations, as a plain text file.
  const handleDownload = () => {
    const now = new Date();
    const lines = [`ASL Signal Translator — ${now.toLocaleString()}`, ''];
    if (assembledText.trim()) lines.push('Current sentence:', assembledText.trim(), '');
    if (savedList.length) {
      lines.push('Saved translations:');
      savedList.forEach((s) => lines.push(`- ${s.text}`));
    }
    const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `asl-translation-${now.toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Find active rule details
  const activeRule = currentLetter
    ? ASL_RULES.find((r) => r.letter.toLowerCase() === currentLetter.toLowerCase())
    : null;

  return (
    <div className="panel panel-pad flex flex-col gap-5">
      <div className="panel-head">
        <div className="flex items-center gap-3">
          <div className="panel-icon" aria-hidden="true">
            <Languages />
          </div>
          <div>
            <h2 className="panel-title">Translation</h2>
            <p className="panel-sub">Your sentence so far, with speech, copy and saved translations</p>
          </div>
        </div>
      </div>
      {/* Written English Real-time Translation Canvas */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-signal-600" />
            Translated Written English
          </label>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setAutoSpeak(!autoSpeak)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                autoSpeak
                  ? 'bg-signal-100 text-signal-700 border border-signal-300 font-semibold'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
              title="Automatically speak completed words out loud"
            >
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5 text-signal-600" /> : <VolumeX className="w-3.5 h-3.5" />}
              Auto-Speech: {autoSpeak ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => setShowHistory(!showHistory)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors"
            >
              <History className="w-3.5 h-3.5" />
              History ({savedList.length})
            </button>
          </div>
        </div>

        {/* Big Translation Display Area */}
        <div className="min-h-[90px] p-4 rounded-2xl bg-slate-50 border border-slate-200/90 text-slate-900 flex flex-col justify-between">
          <div className="text-xl sm:text-2xl font-semibold tracking-normal break-words leading-relaxed min-h-[36px]">
            {assembledText ? (
              <span>{assembledText}</span>
            ) : (
              <span className="text-slate-400 font-normal italic text-base">
                Incoming ASL signals will transcribe into real-time written English here...
              </span>
            )}
          </div>

          {/* Letter Token Stream pills */}
          {tokenHistory.length > 0 && (
            <div className="mt-3 pt-2.5 border-t border-slate-200/60 flex flex-wrap items-center gap-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 mr-1">Tokens:</span>
              {tokenHistory.slice(-16).map((t) => (
                <span
                  key={t.id}
                  className={`px-1.5 py-0.5 rounded text-xs font-mono font-bold ${
                    t.letter === ' '
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-white border border-slate-200 text-slate-800 shadow-2xs'
                  }`}
                >
                  {t.letter === ' ' ? '␣' : t.letter.toUpperCase()}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Word suggestions: look-alike letters (U/H/R/V and others) count as the same */}
        {(partialWord || suggestions.length > 0) && (
          <div className="flex flex-wrap items-center gap-2" aria-live="polite">
            <span className="text-[13px] text-[#5b6372] inline-flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4 text-signal-600" aria-hidden="true" />
              {suggestions.length ? 'Did you mean' : 'No suggestions for'}
              {!suggestions.length && <strong className="font-mono">{partialWord.toUpperCase()}</strong>}
            </span>
            {suggestions.map((s) => {
              const isPhrase = s.text.includes(' ');
              const typedLen = s.typed.trimEnd().length;
              return (
                <button
                  key={s.text}
                  onClick={() => {
                    onCompleteWord?.(s.replaceChars, s.text);
                    soundFx.playLetterBlip();
                  }}
                  className={`px-3 py-1.5 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                    isPhrase
                      ? 'bg-[#fff6f2] border-[#ffd9cc] text-[#0d1321] hover:border-signal-400'
                      : 'bg-white border-[#d9dde3] text-[#0d1321] hover:border-signal-400 hover:bg-signal-50'
                  }`}
                  title={`Finish as "${s.text}" and add a space`}
                >
                  <span className="text-signal-600">{s.text.slice(0, typedLen)}</span>
                  {s.text.slice(typedLen)}
                </button>
              );
            })}
          </div>
        )}

        {/* One-tap phrases spoken aloud */}
        <QuickSpeak
          onSpeak={(t) => {
            speakText(t);
            playPhrase(t); // the avatar signs it too, when it has the signs
          }}
        />

        {/* Translation Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {/* Quick manual typing / word assistance */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={onAddSpace}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
              title="Add space between words (Space key)" aria-keyshortcuts="Space"
            >
              <Space className="w-3.5 h-3.5" />
              Space
            </button>
            <button
              onClick={onBackspace}
              disabled={tokenHistory.length === 0}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 transition-colors"
              title="Remove last letter (Backspace key)" aria-keyshortcuts="Backspace"
            >
              <Delete className="w-3.5 h-3.5" />
              Backspace
            </button>
            <button
              onClick={onClear}
              disabled={tokenHistory.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40 transition-colors"
              title="Clear all text"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>

          {/* Audio read, copy, and Firebase save */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => speakText(assembledText)}
              disabled={!assembledText.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-signal-50 text-signal-700 border border-signal-200 hover:bg-signal-100 disabled:opacity-40 transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Speak Aloud
            </button>

            <button
              onClick={handleCopy}
              disabled={!assembledText.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>

            <button
              onClick={handleDownload}
              disabled={!assembledText.trim() && savedList.length === 0}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40 transition-colors"
              title="Download the sentence and saved translations as a text file"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </button>

            <button
              onClick={handleSaveToFirebase}
              disabled={!assembledText.trim() || isSaving}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-signal-600 text-white hover:bg-signal-700 disabled:opacity-40 transition-colors shadow-2xs"
            >
              <Save className="w-3.5 h-3.5" />
              {savedSuccess ? 'Saved to Cloud!' : isSaving ? 'Saving...' : 'Save to Firebase'}
            </button>
          </div>
        </div>

        {/* User Saved Translations Drawer */}
        {showHistory && (
          <div className="mt-3 p-4 bg-slate-50 border border-slate-200 rounded-2xl animate-in fade-in duration-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Firestore Saved Translations ({user?.email || 'Guest'})
              </span>
              <button
                onClick={() => setShowHistory(false)}
                className="text-xs text-slate-400 hover:text-slate-700"
              >
                Close
              </button>
            </div>
            {savedList.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-2">
                No saved translations yet. Click "Save to Firebase" after signing a sentence.
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {savedList.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 bg-white rounded-xl border border-slate-200/80 flex items-center justify-between text-xs"
                  >
                    <div className="font-medium text-slate-800 truncate mr-2">"{item.text}"</div>
                    <button
                      onClick={() => speakText(item.text)}
                      className="p-1 rounded-lg text-signal-600 hover:bg-signal-50"
                      title="Speak"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
