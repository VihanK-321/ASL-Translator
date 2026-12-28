import React, { useState } from 'react';
import { Hand, Check, RotateCcw, Timer } from 'lucide-react';
import type { SensorReading } from '../types.ts';
import { calibrateGlove, getGloveCalibration, setGloveCalibration, useGloveCalibration } from '../utils/gloveCalibration.ts';
import { evaluateSensors, loadCustomRules } from '../utils/aslRules.ts';
import { REST_NEAR } from '../utils/idleHand.ts';
import { getMovingSigns } from '../utils/movingSigns.ts';
import {
  setLeftHoldMs,
  useLeftGloveSettings,
  HOLD_MIN_MS,
  HOLD_MAX_MS,
} from '../utils/leftGlove.ts';
import { FINGER_NAMES, FINGER_ORDER, type GloveHand } from '../utils/pinMap.ts';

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

/** Flat hand and fist for one glove, so its readings match the letter rules */
export const GloveCalibration: React.FC<{ side: GloveHand; rawSensors: SensorReading | null }> = ({ side, rawSensors }) => {
  const calibration = useGloveCalibration(side);
  const [step, setStep] = useState<'idle' | 'flat' | 'fist' | 'rest'>('idle');
  const [open, setOpen] = useState<SensorReading | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const live = !!rawSensors;
  // Signs recorded from this glove's readings were saved on the old scale
  const recorded = side === 'right' && (loadCustomRules().length > 0 || getMovingSigns().length > 0);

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
      setProblem(`The readings didn’t change between flat and fist. Check the ${side} glove is on and plugged in, then try again.`);
      setStep('flat');
      return;
    }
    setProblem(still.length ? `Saved. These fingers barely changed, so they keep their raw readings: ${still.map((k) => FINGER_NAMES[k]).join(', ')}.` : null);
    setGloveCalibration(side, { open, closed: { ...rawSensors } });
    setStep('rest');
    setOpen(null);
  };
  const captureRest = () => {
    const cal = getGloveCalibration(side);
    if (!rawSensors || !cal) return;
    const near = (to: SensorReading) => {
      const a = calibrateGlove(side, rawSensors, cal);
      const b = calibrateGlove(side, to, cal);
      return FINGER_ORDER.every((k) => Math.abs(a[k] - b[k]) <= REST_NEAR);
    };
    if (near(cal.open) || near(cal.closed)) {
      setProblem(`That looks the same as your ${near(cal.open) ? 'flat hand' : 'fist'}. Let your fingers hang loose and try again, or skip this.`);
      return;
    }
    setGloveCalibration(side, { ...cal, rest: { ...rawSensors } });
    const like = evaluateSensors(calibrateGlove(side, rawSensors, cal)).detectedLetter;
    setProblem(like ? `Saved. Your resting hand looks like ${like.toUpperCase()} to the glove, so make ${like.toUpperCase()} a little more clearly when you mean it.` : null);
    setStep('idle');
  };

  return (
    <section className="panel panel-pad space-y-4" aria-labelledby="cal-title">
      <div className="panel-head">
        <div className="flex items-center gap-3">
          <div className="panel-icon" aria-hidden="true">
            <Hand className={side === 'left' ? '-scale-x-100' : ''} />
          </div>
          <div>
            <h3 id="cal-title" className="panel-title">
              Flat hand and fist
            </h3>
            <p className="panel-sub">So the app knows how your {side}-hand sensors read</p>
          </div>
        </div>
        {calibration && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium">
            <Check className="w-3.5 h-3.5" aria-hidden="true" /> Calibrated
          </span>
        )}
      </div>

      {live && (
        <>
          <div className="grid grid-cols-5 gap-2" aria-label={`${side === 'left' ? 'Left' : 'Right'} glove readings now`}>
            {FINGER_ORDER.map((k) => (
              <div key={k} className="text-center">
                <div className="text-[11px] text-slate-500">{FINGER_NAMES[k]}</div>
                <div className="font-mono text-[14px] font-bold text-slate-900">{rawSensors![k]}</div>
              </div>
            ))}
          </div>
          {recorded && (
            <p className="text-[13px] text-slate-600">
              Calibrating changes the scale your own signs were recorded on. If one stops working afterwards, record it
              again.
            </p>
          )}
          {step === 'idle' && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setStep('flat')}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-signal-600 text-white hover:bg-signal-700 cursor-pointer"
              >
                {calibration ? 'Calibrate again' : `Calibrate ${side} glove`}
              </button>
              {calibration && (
                <button
                  onClick={() => setGloveCalibration(side, null)}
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
                <strong>Step 1 of 3:</strong> hold your {side} hand flat, fingers straight, then press the button.
              </p>
              <button
                onClick={captureFlat}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-signal-600 text-white hover:bg-signal-700 cursor-pointer"
              >
                My {side} hand is flat
              </button>
            </div>
          )}
          {step === 'fist' && (
            <div className="space-y-2" aria-live="polite">
              <p className="text-[14px] text-slate-800">
                <strong>Step 2 of 3:</strong> now make a tight fist with your {side} hand, then press the button.
              </p>
              <button
                onClick={captureFist}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-signal-600 text-white hover:bg-signal-700 cursor-pointer"
              >
                My {side} hand is a fist
              </button>
            </div>
          )}
          {step === 'rest' && (
            <div className="space-y-2" aria-live="polite">
              <p className="text-[14px] text-slate-800">
                <strong>Step 3 of 3:</strong> let your {side} hand relax, the way it rests when you aren't signing, then
                press the button. The app won't write letters while your hand rests like this.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={captureRest}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-signal-600 text-white hover:bg-signal-700 cursor-pointer"
                >
                  My {side} hand is relaxed
                </button>
                <button
                  onClick={() => {
                    setProblem(null);
                    setStep('idle');
                  }}
                  className="px-3 py-2 rounded-xl text-sm font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Skip
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {side === 'left' && (
        <div className="pt-3 border-t border-slate-200">
          <LeftHoldSetting />
        </div>
      )}
    </section>
  );
};
