import React, { useEffect, useRef, useState } from 'react';
import { Hand, Trash2, AlertTriangle, Check } from 'lucide-react';
import { useGloveStatus } from '../utils/gloveLink.ts';
import { useLeftGloveSettings } from '../utils/leftGlove.ts';
import {
  addMyTwoHandSign,
  deleteMyTwoHandSign,
  twoHandClash,
  useMyTwoHandSigns,
} from '../utils/myTwoHandSigns.ts';

const shapeName = (s: string | null) => (s ? s.toUpperCase() : '—');

/** Record a word for a left-hand shape plus a right-hand shape (both gloves connected) */
export const TwoHandRecorder: React.FC<{ rightShape: string | null; leftShape: string | null }> = ({
  rightShape,
  leftShape,
}) => {
  const left = useGloveStatus('left');
  const right = useGloveStatus('right');
  const { holdMs } = useLeftGloveSettings();
  const [word, setWord] = useState('');
  const [count, setCount] = useState<number | null>(null);
  const [captured, setCaptured] = useState<{ right: string; left: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const live = useRef({ rightShape, leftShape });
  live.current = { rightShape, leftShape };

  useEffect(() => {
    if (count === null) return;
    if (count > 0) {
      const t = setTimeout(() => setCount(count - 1), 1000);
      return () => clearTimeout(t);
    }
    setCount(null);
    const { rightShape: r, leftShape: l } = live.current;
    if (!r || !l) {
      setProblem(
        !l
          ? 'The left glove isn\u2019t holding a shape it knows. Make a clear letter shape with your left hand and try again.'
          : 'The right glove isn\u2019t making a shape it knows. Make a clear letter shape with your right hand and try again.'
      );
      return;
    }
    setProblem(null);
    setCaptured({ right: r, left: l });
  }, [count]);

  if (!left.connected || !right.connected) {
    return (
      <p className="rounded-2xl border border-slate-200 bg-white p-4 text-[13px] text-slate-600">
        <strong>Two-handed signs:</strong> connect both gloves (Setup → Connect) to record a sign that uses both hands.
      </p>
    );
  }

  const clash = captured && word.trim() ? twoHandClash(word, captured.right, captured.left) : [];
  const save = () => {
    if (!captured || !word.trim()) return;
    addMyTwoHandSign({ word, ...captured });
    setSaved(word.trim().toLowerCase());
    setCaptured(null);
    setWord('');
  };

  return (
    <section className="panel panel-pad space-y-4" aria-labelledby="two-rec-title">
      <div className="flex items-center gap-3">
        <div className="panel-icon" aria-hidden="true">
          <Hand />
        </div>
        <div>
          <h3 id="two-rec-title" className="panel-title">
            This sign uses both hands
          </h3>
          <p className="panel-sub">Save a word for a left-hand shape plus a right-hand shape</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2" aria-live="polite">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
          <div className="text-[12px] text-slate-500">Left hand now</div>
          <div className="text-2xl font-bold text-slate-900">{shapeName(leftShape)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
          <div className="text-[12px] text-slate-500">Right hand now</div>
          <div className="text-2xl font-bold text-slate-900">{shapeName(rightShape)}</div>
        </div>
      </div>

      <label className="block text-[14px] font-semibold text-slate-800">
        Word or phrase
        <input
          value={word}
          onChange={(e) => {
            setWord(e.target.value);
            setSaved(null);
          }}
          placeholder="For example: thank you"
          className="mt-1 block w-full h-11 px-3 rounded-xl border border-[#d9dde3] bg-white text-[15px] font-normal"
        />
      </label>

      {!captured ? (
        <div className="space-y-2">
          <p className="text-[13px] text-slate-600">
            Press the button, then hold your left-hand shape and your right-hand shape together. The app reads both after
            3 seconds.
          </p>
          <button
            onClick={() => {
              setSaved(null);
              setProblem(null);
              setCount(3);
            }}
            disabled={count !== null}
            className="panel-btn disabled:opacity-50"
          >
            {count !== null ? `Hold it… ${count}` : 'Read my two hands'}
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
          <p className="text-[14px] text-slate-800">
            Read: left <strong>{shapeName(captured.left)}</strong> + right <strong>{shapeName(captured.right)}</strong>
          </p>
          {clash.map((c) => (
            <p key={c} className="flex items-start gap-2 text-[13px] text-amber-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /> {c}
            </p>
          ))}
          <div className="flex flex-wrap gap-2">
            <button onClick={save} disabled={!word.trim()} className="panel-btn disabled:opacity-50">
              Save sign
            </button>
            <button
              onClick={() => setCaptured(null)}
              className="px-3 py-2 rounded-xl text-sm font-semibold border border-slate-300 text-slate-700 hover:bg-white cursor-pointer"
            >
              Read again
            </button>
          </div>
          {!word.trim() && <p className="text-[12px] text-slate-500">Type the word first.</p>}
        </div>
      )}

      {problem && (
        <p role="status" className="text-[13px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
          {problem}
        </p>
      )}
      {saved && (
        <p role="status" className="flex items-center gap-2 text-[14px] font-semibold text-emerald-800">
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" /> Saved "{saved}". Sign it on Sign to Speech: hold the left
          shape, then make the right one (within {(holdMs / 1000).toFixed(1)} s, the left-hand time).
        </p>
      )}
      <p className="text-[12px] text-slate-500">Saved on this device only.</p>
    </section>
  );
};

/** The user's two-handed signs, with Delete, under My signs */
export const MyTwoHandSignsList: React.FC = () => {
  const list = useMyTwoHandSigns();
  if (list.length === 0) return null;
  return (
    <section className="panel panel-pad space-y-3" aria-labelledby="my-two-title">
      <h3 id="my-two-title" className="panel-title">
        My two-handed signs
      </h3>
      <ul className="divide-y divide-slate-200">
        {list.map((s) => (
          <li key={s.word} className="flex items-center justify-between gap-3 py-2">
            <div>
              <div className="text-[15px] font-bold text-slate-900">{s.word}</div>
              <div className="text-[13px] text-slate-500">
                Left {shapeName(s.left)} + right {shapeName(s.right)}
              </div>
            </div>
            <button
              onClick={() => deleteMyTwoHandSign(s.word)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
              aria-label={`Delete ${s.word}`}
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" /> Delete
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
