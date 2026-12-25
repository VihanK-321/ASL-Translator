import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, Fingerprint, RotateCcw } from 'lucide-react';
import { SensorReading } from '../types.ts';
import {
  DEFAULT_PIN_MAP,
  FINGER_NAMES,
  FINGER_ORDER,
  FingerKey,
  type GloveHand,
  resetPinMap,
  setPinMap,
  usePinMap,
} from '../utils/pinMap.ts';
import { remapLeftCalibration } from '../utils/leftGlove.ts';

// Finger check: bend one finger at a time and see which wire moves. If the sensors
// went to other pins than A0 thumb … A4 little, the app reads them the right way
// round from then on, so nothing needs rewiring.
const MIN_MOVE = 25;

type Step = 'idle' | 'flat' | number | 'done';

export const FingerCheck: React.FC<{ currentSensors: SensorReading; side?: GloveHand }> = ({
  currentSensors,
  side: sideProp,
}) => {
  const side: GloveHand = sideProp ?? 'right';
  const left = side === 'left';
  const map = usePinMap(side);
  const standard = map.every((k, i) => k === DEFAULT_PIN_MAP[i]);
  const [step, setStep] = useState<Step>('idle');
  const [baseline, setBaseline] = useState<SensorReading | null>(null);
  // For each finger asked to bend, the reading (as the app currently names it) that moved.
  const [moved, setMoved] = useState<Partial<Record<FingerKey, FingerKey>>>({});
  const [warn, setWarn] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // The wiring when this check started; the result is worked out against it.
  const [startMap, setStartMap] = useState<FingerKey[]>(map);

  const deltas = baseline
    ? FINGER_ORDER.map((k) => ({ k, d: currentSensors[k] - baseline[k] }))
    : [];
  const biggest = deltas.length
    ? deltas.reduce((m, x) => (Math.abs(x.d) > Math.abs(m.d) ? x : m))
    : null;

  const start = () => {
    setMoved({});
    setWarn(null);
    setSaved(false);
    setBaseline(null);
    setStartMap(map);
    setStep('flat');
  };

  const captureFlat = () => {
    setBaseline({ ...currentSensors });
    setStep(0);
  };

  const captureFinger = (i: number) => {
    if (!biggest || Math.abs(biggest.d) < MIN_MOVE) {
      setWarn('No sensor moved much yet. Bend that finger all the way and hold it, then try again.');
      return;
    }
    setWarn(null);
    const next = { ...moved, [FINGER_ORDER[i]]: biggest.k };
    setMoved(next);
    setStep(i < 4 ? i + 1 : 'done');
  };

  // The new wiring: the pin that used to be read as reading K actually holds finger F.
  const result = (() => {
    if (step !== 'done') return null;
    const used = Object.values(moved);
    if (new Set(used).size !== 5) return { ok: false as const };
    const next = startMap.map((k) => {
      const finger = (Object.keys(moved) as FingerKey[]).find((f) => moved[f] === k);
      return finger ?? k;
    });
    return { ok: true as const, next, same: next.every((k, i) => k === startMap[i]) };
  })();

  const fingerName = typeof step === 'number' ? FINGER_NAMES[FINGER_ORDER[step]] : '';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-signal-50 text-signal-600 flex items-center justify-center border border-signal-100">
            <Fingerprint className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#0d1321]" data-jump-label={left ? 'Left glove finger check' : 'Finger check'}>
              {left ? 'Left glove finger check' : 'Finger check'}
            </h3>
            <p className="text-[13px] text-[#5b6372] max-w-xl">
              {left ? 'Same check for your left glove, with the left glove on. ' : ''}Not sure which sensor went to
              which pin? Bend one finger at a time and the app finds out. If they're mixed up, it reads them the right
              way round from then on, with no rewiring.
            </p>
          </div>
        </div>
        {step === 'idle' || step === 'done' ? (
          <button
            onClick={start}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-signal-600 hover:bg-signal-500 text-white cursor-pointer"
          >
            {step === 'done' ? 'Check again' : 'Start finger check'}
          </button>
        ) : (
          <button
            onClick={() => setStep('idle')}
            className="px-3 py-2 rounded-xl text-sm font-semibold border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>

      {/* Current wiring */}
      <div className="grid grid-cols-5 gap-2" aria-label="Current wiring">
        {map.map((k, i) => (
          <div
            key={i}
            className={`rounded-xl border p-2 text-center ${
              k === DEFAULT_PIN_MAP[i] ? 'border-slate-200 bg-slate-50' : 'border-signal-200 bg-signal-50'
            }`}
          >
            <div className="font-mono text-[12px] font-bold text-signal-700">A{i}</div>
            <div className="text-[13px] font-semibold text-[#0d1321]">{FINGER_NAMES[k]}</div>
          </div>
        ))}
      </div>
      {!standard && step === 'idle' && (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#5b6372]">
          Using your checked wiring instead of the standard A0 thumb … A4 little.
          <button
            onClick={() => {
              // The left glove's calibration follows its wiring
              if (left) remapLeftCalibration(map, DEFAULT_PIN_MAP);
              resetPinMap(side);
            }}
            className="inline-flex items-center gap-1 font-semibold text-signal-700 hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Back to standard wiring
          </button>
        </div>
      )}

      {step === 'flat' && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3" aria-live="polite">
          <p className="text-[15px] text-[#0d1321]">
            <strong>Step 1 of 6:</strong> put on the {left ? 'left glove' : 'glove'} and hold your hand flat, all
            fingers straight.
          </p>
          <button
            onClick={captureFlat}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-[#0d1321] text-white hover:bg-[#26303f] cursor-pointer"
          >
            My hand is flat
          </button>
        </div>
      )}

      {typeof step === 'number' && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3" aria-live="polite">
          <p className="text-[15px] text-[#0d1321]">
            <strong>Step {step + 2} of 6:</strong> bend only your <strong>{fingerName.toLowerCase()}</strong> all the
            way and hold it. Keep the others straight.
          </p>
          <div className="space-y-1.5">
            {deltas.map(({ k, d }) => {
              const pin = `A${startMap.indexOf(k)}`;
              const top = biggest && biggest.k === k && Math.abs(d) >= MIN_MOVE;
              return (
                <div key={k} className="flex items-center gap-2 text-[13px]">
                  <span className="w-8 font-mono font-bold text-signal-700">{pin}</span>
                  <div className="flex-1 h-2.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${top ? 'bg-signal-500' : 'bg-slate-400'}`}
                      style={{ width: `${Math.min(100, (Math.abs(d) / 150) * 100)}%` }}
                    />
                  </div>
                  <span className="w-12 text-right tabular-nums text-[#5b6372]">{d > 0 ? `+${d}` : d}</span>
                </div>
              );
            })}
          </div>
          {warn && <p className="text-[13px] font-semibold text-amber-700">{warn}</p>}
          <button
            onClick={() => captureFinger(step)}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-[#0d1321] text-white hover:bg-[#26303f] cursor-pointer"
          >
            I'm bending my {fingerName.toLowerCase()}
          </button>
        </div>
      )}

      {step === 'done' && result && (
        <div className="rounded-xl border p-4 space-y-3 bg-slate-50 border-slate-200" aria-live="polite">
          {!result.ok ? (
            <p className="flex items-start gap-2 text-[14px] text-amber-800">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              Two fingers moved the same sensor, so the check couldn't tell them apart. Check that each sensor is on
              its own finger and its wires are firmly in, then check again.
            </p>
          ) : result.same ? (
            <p className="flex items-start gap-2 text-[14px] text-emerald-800">
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              Every finger is on the pin the app expects. Nothing to change.
            </p>
          ) : (
            <>
              <p className="flex items-start gap-2 text-[14px] text-[#0d1321]">
                <AlertTriangle className="w-5 h-5 shrink-0 text-signal-600" aria-hidden="true" />
                Some fingers are on other pins. This is what the check found:
              </p>
              <div className="grid grid-cols-5 gap-2">
                {result.next.map((k, i) => (
                  <div
                    key={i}
                    className={`rounded-xl border p-2 text-center ${
                      k === startMap[i] ? 'border-slate-200 bg-white' : 'border-signal-300 bg-signal-50'
                    }`}
                  >
                    <div className="font-mono text-[12px] font-bold text-signal-700">A{i}</div>
                    <div className="text-[13px] font-semibold text-[#0d1321]">{FINGER_NAMES[k]}</div>
                  </div>
                ))}
              </div>
              {saved ? (
                <p className="text-[14px] font-semibold text-emerald-800">
                  Saved. The app now reads your glove this way.
                </p>
              ) : (
                <button
                  onClick={() => {
                    if (left) remapLeftCalibration(map, result.next);
                    setPinMap(result.next, side);
                    setSaved(true);
                  }}
                  className="px-4 py-2 rounded-xl text-sm font-bold bg-signal-600 hover:bg-signal-500 text-white cursor-pointer"
                >
                  Use this wiring
                </button>
              )}
              <p className="text-[12px] text-[#5b6372]">
                {left
                  ? 'This fixes the left glove\'s live readings straight away. Its letter code reads fixed pins, so it needs these readings sent raw to benefit.'
                  : 'This fixes live finger readings straight away. If your glove runs the letter sketch, export it again from this page and upload it: the new sketch reads each finger from its real pin.'}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
};
