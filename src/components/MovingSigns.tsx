import React, { useEffect, useRef, useState } from 'react';
import { Trash2, Radio, X } from 'lucide-react';
import { useGloveStatus } from '../utils/gloveLink.ts';
import { soundFx } from '../utils/soundEffects.ts';
import {
  TAKES,
  confusedWith,
  deleteMovingSign,
  getMovingSigns,
  keepSimilar,
  leftIsSending,
  matchMovement,
  motionIn,
  motionIsSending,
  onMovement,
  rightIsSending,
  saveMovingSign,
  toTake,
  useMovingSigns,
  type MovingSign,
  type Take,
} from '../utils/movingSigns.ts';

// Signs whose fingers change shape, so the glove can feel them
const IDEAS: { word: string; how: string }[] = [
  { word: 'milk', how: 'Open hand squeezing into a fist, twice' },
  { word: 'no', how: 'Index and middle finger snap shut onto the thumb' },
  { word: 'understand', how: 'Fist, then the index finger flicks up' },
  { word: 'goodbye', how: 'Open hand, fingers folding down and up' },
  { word: 'bird', how: 'Index finger and thumb open and close like a beak' },
];

// These move the whole hand, so they need a motion sensor on the glove
const MOTION_IDEAS: typeof IDEAS = [
  { word: 'j', how: 'Little finger up, drawing a J in the air' },
  { word: 'z', how: 'Index finger drawing a Z in the air' },
  { word: 'yes', how: 'Fist nodding up and down twice' },
  { word: 'sorry', how: 'Fist with the thumb on the side, circling on your chest' },
];

type Step = { at: 'idle' } | { at: 'ready'; take: number; count: number } | { at: 'go'; take: number };

/** Record signs whose fingers move, and try them out. */
export const MovingSigns: React.FC = () => {
  const glove = useGloveStatus();
  const signs = useMovingSigns();
  const [sending, setSending] = useState({ right: false, left: false, motion: false });
  const [word, setWord] = useState('');
  const [bothHands, setBothHands] = useState(false);
  const [step, setStep] = useState<Step>({ at: 'idle' });
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [heard, setHeard] = useState<string | null>(null);

  useEffect(() => {
    const check = () => {
      const now = { right: rightIsSending(), left: leftIsSending(), motion: motionIsSending() };
      setSending((old) => (old.right === now.right && old.left === now.left && old.motion === now.motion ? old : now));
    };
    check();
    const t = setInterval(check, 500);
    return () => clearInterval(t);
  }, []);

  const hands = bothHands && sending.left ? 'both' : 'right';
  const name = word.trim().replace(/\s+/g, ' ').toLowerCase();
  const takesRef = useRef<Take[]>([]);
  const job = useRef<Omit<MovingSign, 'takes'>>({ word: '', hands: 'right', motion: { right: false, left: false } });
  const stepRef = useRef<Step>(step);
  stepRef.current = step;
  const goAt = useRef(0);

  const stop = (text?: string) => {
    setStep({ at: 'idle' });
    setNote(text ? { text, bad: true } : null);
  };
  const start = () => {
    job.current = { word: name, hands, motion: { right: false, left: false } };
    takesRef.current = [];
    setHeard(null);
    setNote(null);
    setStep({ at: 'ready', take: 1, count: 3 });
  };

  // Countdown before each take, then wait for the movement
  useEffect(() => {
    if (step.at === 'ready') {
      const t = setTimeout(() => {
        if (step.count > 1) setStep({ ...step, count: step.count - 1 });
        else {
          goAt.current = Date.now();
          soundFx.playLetterBlip();
          setStep({ at: 'go', take: step.take });
        }
      }, 800);
      return () => clearTimeout(t);
    }
    if (step.at === 'go') {
      const t = setTimeout(
        () =>
          stop(
            motionIsSending()
              ? 'No movement was seen, so recording stopped. Make the sign when it says "Sign now", then keep your hand still.'
              : 'No finger movement was seen, so recording stopped. Move your fingers when it says "Sign now", then keep them still. If this sign only moves your hand, the glove needs a motion sensor to feel it.'
          ),
        8000
      );
      return () => clearTimeout(t);
    }
  }, [step]);

  useEffect(
    () =>
      onMovement((frames) => {
        const now = stepRef.current;
        if (now.at === 'idle') {
          setHeard(matchMovement(frames, getMovingSigns())?.word ?? '');
          return;
        }
        // Moving back to the starting shape during the countdown isn't a take
        if (now.at !== 'go' || frames[0].t < goAt.current - 250) return;
        // The first take decides whether the sign uses motion; the rest must have it too
        if (takesRef.current.length === 0) job.current.motion = motionIn(frames, job.current.hands);
        const take = toTake(frames, job.current.hands, job.current.motion);
        if (!take) return stop('Some readings stopped arriving, so recording stopped. Check the wires on your gloves and try again.');
        takesRef.current.push(take);
        if (now.take < TAKES) {
          setStep({ at: 'ready', take: now.take + 1, count: 3 });
          return;
        }
        const good = keepSimilar(takesRef.current);
        if (!good) return stop('Those recordings were too different from each other to learn from. Try again, making the sign the same way each time.');
        const sign = { ...job.current, takes: good };
        const like = confusedWith(sign, getMovingSigns());
        if (!saveMovingSign(sign)) return stop("There is no room left to save this on your device. Delete a sign you don't need and try again.");
        soundFx.playSuccessChime();
        setStep({ at: 'idle' });
        setWord('');
        setNote({
          text: like
            ? `Saved ${sign.word.toUpperCase()}, but to the glove it looks a lot like ${like.toUpperCase()}, so they may get mixed up.`
            : `Saved ${sign.word.toUpperCase()}. Make the sign again to try it.`,
          bad: !!like,
        });
      }),
    []
  );

  const ideas = sending.motion ? [...IDEAS, ...MOTION_IDEAS] : IDEAS;
  const idea = ideas.find((i) => i.word === name);
  const recording = step.at !== 'idle';

  return (
    <section className="space-y-4" aria-labelledby="moving-title">
      <div>
        <h3 id="moving-title" className="panel-title">
          Moving signs
        </h3>
        <p className="text-[14px] text-[#3a4150] mt-1">
          {sending.motion ? (
            <>
              Teach the app signs that move. <strong>Your motion sensor is working</strong>, so your fingers and your
              whole hand both count. Hold your hand the same way each time.
            </>
          ) : (
            <>
              Teach the app signs where your <strong>fingers</strong> move, like MILK or NO. Signs that move your whole
              hand, like J, need a motion sensor on the glove (Setup → User guide → For builders → Wiring).
            </>
          )}
        </p>
      </div>

      {!sending.right ? (
        <div className="rounded-2xl bg-[#eef0f3] p-4 text-[14px] text-[#3a4150]">
          {glove.connected ? (
            <>
              <strong className="block text-[#0d1321]">Your glove isn't sending finger readings</strong>
              Moving signs need the <strong>Moving signs</strong> glove code. Get it from Setup → User guide → For
              builders, upload it to your glove, then connect again.
            </>
          ) : (
            <>
              <strong className="block text-[#0d1321]">Connect your glove to record</strong>
              It needs the <strong>Moving signs</strong> glove code, from Setup → User guide → For builders.
            </>
          )}
        </div>
      ) : recording ? (
        <div className="rounded-2xl bg-[#0d1321] text-white p-5 text-center space-y-2" role="status">
          <p className="text-[14px]">
            {job.current.word.toUpperCase()}: {step.take} of {TAKES}
          </p>
          <p className="text-[28px] font-bold">{step.at === 'ready' ? `Starting shape… ${step.count}` : 'Sign now'}</p>
          <p className="text-[14px]">
            {step.at === 'ready' ? 'Get your hand ready and hold it still.' : sending.motion ? 'Then keep your hand still.' : 'Then keep your fingers still.'}
          </p>
          <button onClick={() => stop()} className="panel-btn mx-auto">
            <X className="w-4 h-4" aria-hidden="true" />
            Cancel
          </button>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (name) start();
          }}
        >
          <div className="flex flex-wrap gap-2" role="group" aria-label="Signs to try">
            {ideas.map((i) => (
              <button
                key={i.word}
                type="button"
                aria-pressed={name === i.word}
                onClick={() => setWord(i.word)}
                className={`panel-btn ${name === i.word ? 'ring-2 ring-[#c2361a]' : ''}`}
              >
                {i.word}
              </button>
            ))}
          </div>
          <label className="block text-[14px] font-semibold">
            Word
            <input
              value={word}
              maxLength={40}
              // Letters, numbers and simple punctuation, like recorded hand shapes
              onChange={(e) => setWord(e.target.value.replace(/[^a-zA-Z0-9 '\-]/g, ''))}
              placeholder="Pick one above or type your own"
              className="mt-1 block w-full h-11 px-3 rounded-xl border border-[#d9dde3] bg-white text-[15px] font-normal"
            />
          </label>
          {idea && <p className="text-[14px] text-[#3a4150]">{idea.how}.</p>}
          {sending.left && (
            <label className="flex items-center gap-2 min-h-11 text-[14px]">
              <input
                type="checkbox"
                checked={bothHands}
                onChange={(e) => setBothHands(e.target.checked)}
                className="w-5 h-5 accent-[#c2361a]"
              />
              This sign uses both hands
            </label>
          )}
          <button type="submit" disabled={!name} className="panel-btn disabled:opacity-50">
            <Radio className="w-4 h-4" aria-hidden="true" />
            {signs.some((s) => s.word === name) ? 'Record again' : 'Record'} ({TAKES} times)
          </button>
        </form>
      )}

      {note && (
        <p
          role="status"
          className={`text-[14px] rounded-xl p-3 border ${
            note.bad ? 'text-amber-900 bg-amber-50 border-amber-200' : 'text-emerald-900 bg-emerald-50 border-emerald-200'
          }`}
        >
          {note.text}
        </p>
      )}

      {signs.length > 0 && (
        <div className="space-y-2">
          {sending.right && !recording && (
            <p className="text-[14px]" role="status">
              Last movement:{' '}
              <strong>{heard === null ? 'none yet' : heard ? heard.toUpperCase() : 'not one of your signs'}</strong>
            </p>
          )}
          <h4 className="text-[14px] font-semibold">Your moving signs</h4>
          <ul className="divide-y divide-[#eef0f3]">
            {signs.map((s) => (
              <li key={s.word} className="flex items-center justify-between gap-3 py-1">
                <span className="text-[15px] min-w-0 break-words">
                  <strong className="uppercase">{s.word}</strong>
                  {s.hands === 'both' && <span className="text-[13px] text-[#5b6372]"> · both hands</span>}
                  {(s.motion.right || s.motion.left) && (
                    <span className="text-[13px] text-[#5b6372]"> · uses the motion sensor</span>
                  )}
                </span>
                <button
                  onClick={() => deleteMovingSign(s.word)}
                  aria-label={`Delete ${s.word}`}
                  className="w-11 h-11 shrink-0 flex items-center justify-center rounded-xl text-[#5b6372] hover:text-[#c2361a] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-[#5b6372]">Saved on this device only.</p>
        </div>
      )}
    </section>
  );
};
