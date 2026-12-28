import React from 'react';
import { SensorReading, TranslationToken } from '../types.ts';
import { bendLevel, BENT_MIN, STRAIGHT_MAX } from '../utils/aslRules.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { LiveSentence } from './LiveSentence.tsx';

/**
 * The live "stage" at the top of the Translate view: the 3D hand on the left, and on the
 * right what the glove is saying right now — the letter being held (with a ring that fills
 * during the hold before it counts), a hand-shaped bend meter, and the sentence so far.
 */

// Finger layout for the bend meter, left to right as you look at a right hand's palm side.
// `rise` lifts each bar like real finger lengths; the thumb sits lower and to the side.
const FINGERS: { key: keyof SensorReading; name: string; rise: number }[] = [
  { key: 'a', name: 'Thumb', rise: 0 },
  { key: 'c', name: 'Index', rise: 30 },
  { key: 'd', name: 'Middle', rise: 38 },
  { key: 'b', name: 'Ring', rise: 32 },
  { key: 'e', name: 'Little', rise: 18 },
];

const ZONE = {
  S: { label: 'Straight', bar: 'bg-[#3ddc97]', text: 'text-[#3ddc97]' },
  C: { label: 'Curved', bar: 'bg-[#ffc24b]', text: 'text-[#ffc24b]' },
  B: { label: 'Bent', bar: 'bg-[#ff5b2e]', text: 'text-[#ff5b2e]' },
};

// Map a raw reading to 0..1 bend for the bar height (800 open .. 1000 fist).
const bendFraction = (v: number) => Math.max(0.06, Math.min(1, (v - 800) / 200));

interface Props {
  hand: React.ReactNode;
  /** Word suggestions and sentence buttons, under the caption */
  tools?: React.ReactNode;
  sensors: SensorReading;
  detectedLetter: string | null;
  /** Letter currently being held but not yet counted (raw-sensor mode). */
  holdingLetter: string | null;
  /** The ring fills again until the next letter can count */
  nextIn?: { key: string; ms: number } | null;
  /** Changes every time a new hold starts, to restart the hold ring. */
  holdKey: string;
  holdMs: number;
  /** The hand is idle, so nothing is being written */
  resting?: boolean;
  tokens: TranslationToken[];
  /** Swap one character of the sentence for another, or remove it with ''. */
  onReplaceChar?: (index: number, ch: string) => void;
  /** The left glove, when connected: its readings and the shape it holds (for two-handed signs) */
  leftHand?: { sensors: SensorReading | null; shape: string | null } | null;
}

export const SignalStage: React.FC<Props> = ({
  hand,
  sensors,
  detectedLetter,
  holdingLetter,
  nextIn,
  holdKey,
  holdMs,
  resting,
  tokens,
  onReplaceChar,
  tools,
  leftHand,
}) => {
  const sentence = tokens.map((t) => t.letter).join('');
  const lastSource = tokens[tokens.length - 1]?.source;
  const letter = resting ? null : (holdingLetter ?? detectedLetter)?.toUpperCase() ?? null;

  return (
    <section className="stage-band stage-live text-white" aria-label="Live glove reading">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-3 sm:py-6 grid gap-3 sm:gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-stretch">
        <div className="min-w-0 parallax" data-parallax="0.12">
          {hand}
        </div>

        <div className="min-w-0 flex flex-col gap-3 sm:gap-5">
          {/* Now signing + bend meter */}
          <div className="grid gap-3 sm:gap-5 grid-cols-[auto_minmax(0,1fr)] lg:grid-cols-1 lg:justify-items-center items-center">
            <div className="flex max-sm:flex-col items-center gap-1 sm:gap-5">
              <div
                className="relative w-24 h-24 sm:w-44 sm:h-44 shrink-0"
                role="img"
                aria-label={letter ? `Current letter ${letter}${holdingLetter ? ', hold steady' : ''}` : resting ? 'Hand resting' : 'No letter yet'}
              >
                <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full -rotate-90">
                  <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
                  {(holdingLetter || nextIn) && (
                    <circle
                      key={holdingLetter ? holdKey : nextIn?.key}
                      cx="50"
                      cy="50"
                      r="46"
                      fill="none"
                      stroke={holdingLetter ? '#ff5b2e' : '#ffb59c'}
                      strokeWidth="4"
                      strokeLinecap="round"
                      pathLength={100}
                      className="hold-ring"
                      style={{ animationDuration: `${holdingLetter ? holdMs : nextIn?.ms}ms` }}
                    />
                  )}
                </svg>
                {/* Glow burst each time a letter counts */}
                {tokens.length > 0 && <span key={`glow-${tokens.length}`} className="match-glow" aria-hidden="true" />}
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span
                    key={`${letter}-${tokens.length}`}
                    data-ring-label
                    className={`letter-pop font-display font-bold leading-none text-center ${
                      letter && letter.length > 1
                        ? letter.length > 8
                          ? 'text-[11px] sm:text-xl px-3 sm:px-6 max-w-full [overflow-wrap:anywhere]'
                          : letter.length > 4
                          ? 'text-base sm:text-3xl px-2 sm:px-4'
                          : 'text-3xl sm:text-6xl'
                        : 'text-5xl sm:text-8xl'
                    }`}
                  >
                    {letter ?? '·'}
                  </span>
                </div>
              </div>
              <div className="sm:hidden text-[13px] text-white/70">
                {holdingLetter
                  ? 'Hold steady…'
                  : letter
                  ? resting
                    ? 'Move to sign'
                    : nextIn
                    ? 'Signed · next soon'
                    : 'Signed'
                  : resting
                  ? 'Hand resting'
                  : 'Make a sign'}
              </div>
            </div>

            <div className="min-w-0">
              <div className="hidden sm:block text-sm text-white/70 mb-3">
                {holdingLetter
                  ? `Hold steady — ${holdingLetter.toUpperCase()} counts when the ring closes`
                  : letter
                  ? `Signed ${letter}${lastSource === 'serial' ? ' on the glove' : ''}${
                      resting ? '. Move your fingers for the next letter' : nextIn ? ' — next letter when the ring closes' : ''
                    }`
                  : resting
                  ? 'Hand resting. Move your fingers to sign.'
                  : 'Make a sign with the glove'}
              </div>
              <div className="flex items-end justify-between gap-2 h-40 lg:w-full" role="img" aria-label="Finger bend meter">
                {FINGERS.map((f) => {
                  const v = sensors[f.key];
                  const z = ZONE[bendLevel(v)];
                  return (
                    <div key={f.key} className="flex-1 flex flex-col items-center gap-1.5 min-w-0" style={{ paddingBottom: 0 }}>
                      <div
                        className="w-full max-w-12 max-sm:!h-16 rounded-full bg-white/8 relative overflow-hidden"
                        style={{ height: `${70 + f.rise}px` }}
                        title={`${f.name}: ${z.label}`}
                      >
                        <div
                          className={`bar-glide absolute bottom-0 left-0 right-0 rounded-full ${z.bar}`}
                          style={{ height: `${bendFraction(v) * 100}%` }}
                        />
                      </div>
                      <span className="text-[12px] sm:text-[13px] text-white/80 truncate">{f.name}</span>
                      <span className={`text-[12px] sm:text-[13px] font-semibold ${z.text}`}>{z.label}</span>
                    </div>
                  );
                })}
              </div>
              {leftHand && (
                <div className="mt-3 flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2" aria-live="polite">
                  <span className="text-[12px] sm:text-[13px] text-white/70 shrink-0">Left hand</span>
                  <div className="flex items-end gap-1 h-6" role="img" aria-label="Left hand finger bends">
                    {FINGERS.map((f) => {
                      const v = leftHand.sensors?.[f.key];
                      const z = v === undefined ? null : ZONE[bendLevel(v)];
                      return (
                        <span
                          key={f.key}
                          title={`Left ${f.name}${z ? ': ' + z.label : ''}`}
                          className="w-2.5 rounded-full bg-white/10 relative overflow-hidden"
                          style={{ height: `${12 + f.rise / 4}px` }}
                        >
                          {z && v !== undefined && (
                            <span
                              className={`bar-glide absolute bottom-0 left-0 right-0 rounded-full ${z.bar}`}
                              style={{ height: `${bendFraction(v) * 100}%` }}
                            />
                          )}
                        </span>
                      );
                    })}
                  </div>
                  <span className="text-[13px] sm:text-[14px] font-semibold text-white truncate">
                    {leftHand.shape ? `Holding ${leftHand.shape.toUpperCase()}` : 'Relaxed'}
                  </span>
                  <span className="ml-auto text-[11px] text-white/45 hidden sm:inline">for two-handed signs</span>
                </div>
              )}
            </div>
          </div>

          {/* Live caption */}
          <div data-tour="sentence" className="caption-strip rounded-2xl px-4 sm:px-5 py-2.5 sm:py-4 flex-1 flex flex-col justify-center sm:min-h-28">
            <div className="max-sm:sr-only text-[13px] text-white/50 mb-1">You're saying</div>
            <LiveSentence text={sentence} tick={tokens.length} onReplaceChar={onReplaceChar} />
          </div>
          {tools}
        </div>
      </div>
    </section>
  );
};
