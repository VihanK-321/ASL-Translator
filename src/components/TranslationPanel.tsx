import React, { useState, useEffect } from 'react';
import { TranslationToken, SensorReading } from '../types.ts';
import { ASL_RULES } from '../utils/aslRules.ts';
import { ASLHandShapeGraphic } from './ASLHandShapeGraphic.tsx';
import { soundFx } from '../utils/soundEffects.ts';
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
            <h2 className="panel-title">Translation &amp; Live Recognition</h2>
            <p className="panel-sub">The letter being read now, your sentence so far, speech and saved translations</p>
          </div>
        </div>
      </div>
      {/* Top Header: Active Real-time ASL Signal */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pb-4 border-b border-slate-100">
        {/* Left: Big ASL Symbol Badge */}
        <div className="md:col-span-5 bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex items-center justify-between gap-4">
          <div className="flex-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-signal-700">
              Live ASL Recognition
            </span>
            {currentLetter ? (
              <div className="mt-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold text-slate-900 tracking-tight">
                    {currentLetter.toUpperCase()}
                  </span>
                  <span className="text-xs font-mono text-slate-500">
                    Serial: "{currentLetter}"
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                  {activeRule?.description || 'ASL fingerspelling detected'}
                </p>
              </div>
            ) : (
              <div className="mt-2 text-slate-400">
                <div className="text-xl font-semibold text-slate-400">Waiting...</div>
                <p className="text-xs mt-1">Adjust flex values to match an ASL gesture</p>
              </div>
            )}
          </div>

          <div className="shrink-0">
            {currentLetter ? (
              <ASLHandShapeGraphic letter={currentLetter} size={90} />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-slate-400 text-xs font-mono">
                [Idle]
              </div>
            )}
          </div>
        </div>

        {/* Right: Detected ASL Rule Inspector */}
        <div className="md:col-span-7 bg-slate-900 text-slate-200 rounded-2xl p-4 border border-slate-800 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-400 font-mono text-[11px]">ACTIVE C++ RULE EVALUATION</span>
              {currentLetter && (
                <span className="text-emerald-400 font-mono text-[11px] font-semibold">
                  MATCH: Serial.println("{currentLetter}")
                </span>
              )}
            </div>
            {activeRule ? (
              <div className="font-mono text-xs text-amber-300 bg-slate-950 p-2.5 rounded-lg border border-slate-800 overflow-x-auto">
                <code>if ({activeRule.conditionCode}) &#123; Serial.println("{activeRule.letter}"); &#125;</code>
              </div>
            ) : (
              <div className="font-mono text-xs text-slate-500 bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                // No Arduino condition currently matches current sensor thresholds
              </div>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
            <span>Sensors: a:{sensorSnapshot.a} c:{sensorSnapshot.c} d:{sensorSnapshot.d} b:{sensorSnapshot.b} e:{sensorSnapshot.e}</span>
            <span className="text-signal-400">Sample Delay: 2500ms</span>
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

        {/* Translation Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {/* Quick manual typing / word assistance */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={onAddSpace}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
              title="Add space between words"
            >
              <Space className="w-3.5 h-3.5" />
              Space
            </button>
            <button
              onClick={onBackspace}
              disabled={tokenHistory.length === 0}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 transition-colors"
              title="Remove last letter"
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
