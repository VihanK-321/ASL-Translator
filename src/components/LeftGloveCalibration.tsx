import React, { useState } from 'react';
import { Hand, Check, RotateCcw, Timer } from 'lucide-react';
import type { SensorReading } from '../types.ts';
import { useGloveStatus } from '../utils/gloveLink.ts';
import {
  setLeftCalibration,
  setLeftHoldMs,
  useLeftGloveSettings,
  HOLD_MIN_MS,
  HOLD_MAX_MS,
} from '../utils/leftGlove.ts';
import { FINGER_NAMES, FINGER_ORDER } from '../utils/pinMap.ts';
import { FingerCheck } from './FingerCheck.tsx';

/** The finger check for the left glove: only possible while it sends raw readings */
export const LeftFingerCheck: React.FC<{ rawSensors: SensorReading | null }> = ({ rawSensors }) => {
  const status = useGloveStatus('left');
  if (!status.connected) return null;
  if (!rawSensors)
    return (
      <p className="rounded-2xl border border-slate-200 bg-white p-4 text-[13px] text-slate-600">
        <strong>Left glove finger check:</strong> the left glove is sending letters, not readings. To check its wiring
        here, load the glove code that sends raw readings onto it.
      </p>
    );
  return <FingerCheck side="left" currentSensors={rawSensors} />;
};

/** Slider for how long the left hand's shape keeps counting toward a two-handed sign */
export const LeftHoldSetting: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const { holdMs } = useLeftGloveSettings();
  const secs = (holdMs / 1000).toFixed(1);
  return (
    <div className={compact ? 'space-y-1' : 'space-y-2'}>
      <label htmlFor={compact ? 'left-hold-compact' : 'left-hold'} className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
        <Timer className="w-4 h-4 text-slate-500" aria-hidden="true" />
        Left hand counts for {secs} s
      </label>
      <input
        id={compact ? 'left-hold-compact' : 'left-hold'}
        type="range"
        min={HOLD_MIN_MS}
        max={HOLD_MAX_MS}
        step={100}
        value={holdMs}
        onChange={(e) => setLeftHoldMs(Number(e.target.value))}
        className="w-full accent-signal-600"
        aria-valuetext={`${secs} seconds`}
      />
      {!compact && (
        <p className="text-[12px] text-slate-500 leading-relaxed">
          After the left glove last reports a shape, it still counts toward a two-handed sign for this long. Shorter
          means relaxing your left hand stops a two-handed sign sooner. If two-handed signs don't come out, make it
          longer: the left glove's own code reports about every 0.7 s, the standard code about every 2.5 s.
        </p>
      )}
    </div>
  );
};

/** Flat hand and fist for the left glove, so its readings match the letter rules */
export const LeftGloveCalibration: React.FC<{ rawSensors: SensorReading | null }> = ({ rawSensors }) => {
  const status = useGloveStatus('left');
  const { calibration } = useLeftGloveSettings();
  const [step, setStep] = useState<'idle' | 'flat' | 'fist'>('idle');
  const [open, setOpen] = useState<SensorReading | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const live = !!rawSensors;

  const captureFlat = () => {
    if (!rawSensors) return;
    setOpen({ ...rawSensors });
    setProblem(null);
    setStep('fist');
  };
  const captureFist = () => {
    if (!rawSensors || !open) return;
    const still = FINGER_ORDER.filter((k) => Math.abs(rawSensors[k] - open[k]) < 10);
    if (still.length === FINGER_ORDER.length) {
      setProblem('The readings didn’t change between flat and fist. Check the left glove is on and plugged in, then try again.');
      setStep('flat');
      return;
    }
    setProblem(still.length ? `Saved. These fingers barely changed, so they keep their raw readings: ${still.map((k) => FINGER_NAMES[k]).join(', ')}.` : null);
    setLeftCalibration({ open, closed: { ...rawSensors } });
    setStep('idle');
    setOpen(null);
  };

  return (
    <section className="panel panel-pad space-y-4" aria-labelledby="left-cal-title">
      <div className="panel-head">
        <div className="flex items-center gap-3">
          <div className="panel-icon" aria-hidden="true">
            <Hand className="-scale-x-100" />
          </div>
          <div>
            <h3 id="left-cal-title" className="panel-title">
              Left glove
            </h3>
            <p className="panel-sub">Its own flat hand and fist, for two-handed signs</p>
          </div>
        </div>
        {calibration && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium">
            <Check className="w-3.5 h-3.5" aria-hidden="true" /> Calibrated
          </span>
        )}
      </div>

      {!status.connected ? (
        <p className="text-[13px] text-slate-600">
          Connect your left glove first (Setup → Connect, then <strong>Connect left glove</strong>).
        </p>
      ) : !live ? (
        <p className="text-[13px] text-slate-600">
          The left glove is sending letters, not readings, so it uses the calibration inside its own code. To calibrate
          it here, load the glove code that sends raw readings onto it.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-5 gap-2" aria-label="Left glove readings now">
            {FINGER_ORDER.map((k) => (
              <div key={k} className="text-center">
                <div className="text-[11px] text-slate-500">{FINGER_NAMES[k]}</div>
                <div className="font-mono text-[14px] font-bold text-slate-900">{rawSensors![k]}</div>
              </div>
            ))}
          </div>
          {step === 'idle' && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setStep('flat')}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-signal-600 text-white hover:bg-signal-700 cursor-pointer"
              >
                {calibration ? 'Calibrate again' : 'Calibrate left glove'}
              </button>
              {calibration && (
                <button
                  onClick={() => setLeftCalibration(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" /> Reset
                </button>
              )}
            </div>
          )}
          {problem && (
            <p role="status" className="text-[13px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">{problem}</p>
          )}
          {step === 'flat' && (
            <div className="space-y-2" aria-live="polite">
              <p className="text-[14px] text-slate-800">
                <strong>Step 1 of 2:</strong> hold your left hand flat, fingers straight, then press the button.
              </p>
              <button
                onClick={captureFlat}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-signal-600 text-white hover:bg-signal-700 cursor-pointer"
              >
                My left hand is flat
              </button>
            </div>
          )}
          {step === 'fist' && (
            <div className="space-y-2" aria-live="polite">
              <p className="text-[14px] text-slate-800">
                <strong>Step 2 of 2:</strong> now make a tight fist with your left hand, then press the button.
              </p>
              <button
                onClick={captureFist}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-signal-600 text-white hover:bg-signal-700 cursor-pointer"
              >
                My left hand is a fist
              </button>
            </div>
          )}
        </>
      )}

      <div className="pt-3 border-t border-slate-200">
        <LeftHoldSetting />
      </div>
    </section>
  );
};
