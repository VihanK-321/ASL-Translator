import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Play } from 'lucide-react';
import { ASLHandShapeGraphic } from './ASLHandShapeGraphic.tsx';
import { PRACTICE_TWO_HAND_SIGNS, READABLE_TWO_HAND_SIGNS, twoHandWord } from '../utils/twoHandSigns.ts';
import { useGloveStatus } from '../utils/gloveLink.ts';
import { lookAlikes } from '../utils/wordSuggest.ts';
import { playPhrase } from '../utils/avatarSigns.ts';
import { soundFx } from '../utils/soundEffects.ts';
import type { TranslationToken } from '../types.ts';

const SIGNS = PRACTICE_TWO_HAND_SIGNS;
const DONE_KEY = 'asl-two-hand-done';

const loadDone = (): Set<string> => {
  try {
    const saved = JSON.parse(localStorage.getItem(DONE_KEY) || '[]');
    if (Array.isArray(saved)) return new Set(saved.filter((w) => SIGNS.some((s) => s.word === w)));
  } catch {}
  return new Set();
};

const sameShape = (a: string, b: string | null) => !!b && lookAlikes(a).includes(b.toLowerCase());

/** Practise the two-handed signs, checked with a glove on each hand. */
export const TwoHandPractice: React.FC<{
  /** The shape the left glove holds now, as a letter */
  leftShape: string | null;
  /** The last thing signed: a letter, or the whole word when both hands match */
  lastSigned: TranslationToken | null;
}> = ({ leftShape, lastSigned }) => {
  const right = useGloveStatus('right');
  const left = useGloveStatus('left');
  const bothOn = right.connected && left.connected;

  const [done, setDone] = useState<Set<string>>(loadDone);
  const [index, setIndex] = useState(() => Math.max(0, SIGNS.findIndex((s) => !loadDone().has(s.word))));
  const [result, setResult] = useState<{ ok: boolean; got: string } | null>(null);
  const sign = SIGNS[index];

  const go = (i: number) => {
    setIndex((i + SIGNS.length) % SIGNS.length);
    setResult(null);
  };

  // Only what is signed while this sign is on screen counts
  const seenRef = useRef<string | null>(lastSigned?.id ?? null);
  useEffect(() => {
    if (!lastSigned || lastSigned.id === seenRef.current) return;
    seenRef.current = lastSigned.id;
    const got = lastSigned.letter.trim().toLowerCase();
    if (!got) return;
    if (got === sign.word || twoHandWord(got, leftShape, SIGNS) === sign.word) {
      setResult({ ok: true, got });
      soundFx.playSuccessChime();
      setDone((prev) => {
        const next = new Set(prev).add(sign.word);
        try {
          localStorage.setItem(DONE_KEY, JSON.stringify([...next]));
        } catch {}
        return next;
      });
    } else {
      // A held sign repeats, so a late letter shouldn't take the tick away
      setResult((r) => (r?.ok ? r : { ok: false, got }));
    }
  }, [lastSigned, leftShape, sign.word]);

  const leftOk = result?.ok || sameShape(sign.left, leftShape);
  const rightOk = !!result && (result.ok || sameShape(sign.right, result.got));

  const message = result?.ok
    ? `That's ${sign.word.toUpperCase()}. Well done!`
    : !bothOn
      ? 'Connect both gloves in Setup to have your signs checked. You can still watch and copy each sign.'
      : !leftOk
        ? rightOk
          ? `Your right hand is right. Hold ${sign.left.toUpperCase()} with your left hand, then sign it again.`
          : `Start with your left hand: hold ${sign.left.toUpperCase()} and keep it there.`
        : result && !rightOk
          ? `Left hand is right. ${result.got.length > 1 ? 'That was' : 'Your right hand looked like'} ${result.got.toUpperCase()}; make ${sign.right.toUpperCase()}.`
          : rightOk
            ? `Both shapes are right. Keep your left hand there and sign ${sign.right.toUpperCase()} again.`
            : `Left hand is right. Now make ${sign.right.toUpperCase()} with your right hand and hold it.`;

  const hand = (name: string, letter: string, ok: boolean, mirrored: boolean) => (
    <div
      className={`rounded-2xl border p-3 text-center ${ok ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white'}`}
    >
      <div className="flex items-center justify-center gap-1 text-[14px] font-semibold text-slate-800">
        {ok && <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />}
        {name}
        <span className="sr-only">
          : shape {letter.toUpperCase()}
          {ok ? ', correct' : ''}
        </span>
      </div>
      <div className={`flex justify-center pt-2 ${mirrored ? '[&_svg]:-scale-x-100' : ''}`} aria-hidden="true">
        <ASLHandShapeGraphic letter={letter} size={84} />
      </div>
    </div>
  );

  return (
    <div className="space-y-4" data-two-hand-practice>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[13px] text-slate-600">
            Sign {index + 1} of {SIGNS.length}
          </p>
          <h3 className="text-2xl font-bold text-slate-900 capitalize" data-jump-label="Two-handed signs">
            {sign.word}
          </h3>
        </div>
        <span className="text-[13px] font-medium text-emerald-700">
          {done.size} of {SIGNS.length} done
        </span>
      </div>
      <p className="text-[14px] text-slate-700">{sign.how}.</p>

      {/* Shown as you see your own hands: left on the left */}
      <div className="grid grid-cols-2 gap-3">
        {hand('Left hand', sign.left, !!leftOk, true)}
        {hand('Right hand', sign.right, rightOk, false)}
      </div>

      <p
        role="status"
        className={`flex items-start gap-2 rounded-2xl p-3 text-[14px] ${
          result?.ok ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'bg-slate-100 text-slate-800'
        }`}
      >
        {result?.ok && <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" aria-hidden="true" />}
        <span>{message}</span>
      </p>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => playPhrase(sign.word, 1, true)} className="panel-btn">
          <Play className="w-4 h-4" aria-hidden="true" /> Show me
        </button>
        <button onClick={() => go(index - 1)} className="panel-btn">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back
        </button>
        <button onClick={() => go(index + 1)} className="panel-btn">
          Next <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <details>
        <summary className="py-2 text-[14px] font-semibold text-slate-800 cursor-pointer">
          Choose a sign ({SIGNS.length})
        </summary>
        <div className="flex flex-wrap gap-2 pt-2" role="group" aria-label="Choose a sign">
          {SIGNS.map((s, i) => (
            <button
              key={s.word}
              onClick={() => go(i)}
              aria-pressed={i === index}
              className={`h-9 px-3 rounded-xl text-[13px] font-semibold capitalize flex items-center gap-1 cursor-pointer ${
                i === index ? 'bg-[#0d1321] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {done.has(s.word) && <Check className="w-3.5 h-3.5" aria-label="Done" />}
              {s.word}
            </button>
          ))}
        </div>
      </details>
      <p className="text-[13px] text-slate-600">
        The gloves check your hand shapes, not the movement, so watch the avatar for that part. The
        first {READABLE_TWO_HAND_SIGNS.length} signs, up to {READABLE_TWO_HAND_SIGNS[READABLE_TWO_HAND_SIGNS.length - 1].word.toUpperCase()},
        also work in Sign to Speech.
      </p>
    </div>
  );
};
