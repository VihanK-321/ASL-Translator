import React from 'react';
import { Hand } from 'lucide-react';
import type { SensorReading } from '../types.ts';
import { useGloveStatus } from '../utils/gloveLink.ts';
import { zoneName } from '../utils/aslRules.ts';
import { FINGER_NAMES, FINGER_ORDER } from '../utils/pinMap.ts';
import { FingerCheck } from './FingerCheck.tsx';
import { GloveCode } from './GloveCode.tsx';
import { LeftGloveCalibration } from './LeftGloveCalibration.tsx';
import { MyTwoHandSignsList, TwoHandRecorder } from './MyTwoHandSigns.tsx';
import { SubTabs } from './PageNav.tsx';
import { ConnectControls } from './WebSerialConnector.tsx';

export type TuneHand = 'right' | 'left';

export const LEFT_PARTS = [
  { id: 'fingers', label: 'Check fingers' },
  { id: 'range', label: 'Flat hand and fist' },
  { id: 'both', label: 'Two-handed signs' },
] as const;
export type LeftPart = (typeof LEFT_PARTS)[number]['id'];

/** Which glove the Calibrate page is about */
export const TuneHandSwitch: React.FC<{ value: TuneHand; onChange: (h: TuneHand) => void }> = ({ value, onChange }) => (
  <div className="grid grid-cols-2 gap-2 max-w-md" role="group" aria-label="Which glove to tune">
    {(['left', 'right'] as const).map((h) => (
      <button
        key={h}
        onClick={() => onChange(h)}
        aria-pressed={value === h}
        className={`h-12 px-4 rounded-xl border text-[14px] font-semibold flex items-center justify-center gap-2 cursor-pointer ${
          value === h
            ? 'bg-white border-signal-600 ring-1 ring-signal-600 text-[#0d1321]'
            : 'bg-white border-[#d9dde3] text-[#3a4150] hover:border-[#8a93a3]'
        }`}
      >
        <Hand className={`w-4 h-4 ${h === 'left' ? '-scale-x-100' : ''}`} aria-hidden="true" />
        {h === 'left' ? 'Left glove' : 'Right glove'}
      </button>
    ))}
  </div>
);

/** What the app makes of the left glove right now, to see whether the tuning worked */
const LeftLive: React.FC<{ sensors: SensorReading; shape: string | null }> = ({ sensors, shape }) => (
  <section className="panel panel-pad space-y-3" aria-labelledby="left-live-title">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 id="left-live-title" className="panel-title">
        How the app reads your left hand
      </h3>
      <p className="text-[14px] text-slate-600">
        Letter shape: <strong className="text-slate-900">{shape ? shape.toUpperCase() : 'none yet'}</strong>
      </p>
    </div>
    <div className="grid grid-cols-5 gap-2">
      {FINGER_ORDER.map((k) => (
        <div key={k} className="rounded-xl border border-slate-200 bg-slate-50 px-1 py-2 text-center min-w-0">
          <div className="text-[12px] text-slate-500">{FINGER_NAMES[k]}</div>
          <div className="text-[13px] font-bold text-slate-900">{zoneName(sensors[k])}</div>
        </div>
      ))}
    </div>
    <p className="text-[12px] text-slate-500">
      Hold your hand flat: every finger should say Straight. Make a fist: they should say Bent. If not, do Flat hand
      and fist again.
    </p>
  </section>
);

/** Everything for tuning the second (left) glove, in one place */
export const LeftGloveTuning: React.FC<{
  part: LeftPart;
  onPart: (p: LeftPart) => void;
  rawSensors: SensorReading | null;
  sensors: SensorReading | null;
  leftShape: string | null;
  rightShape: string | null;
}> = ({ part, onPart, rawSensors, sensors, leftShape, rightShape }) => {
  const { connected } = useGloveStatus('left');
  return (
    <div className="space-y-6">
      <section className="panel panel-pad space-y-5" aria-labelledby="left-tune-title">
        <div className="flex items-center gap-3">
          <div className="panel-icon" aria-hidden="true">
            <Hand className="-scale-x-100" />
          </div>
          <div>
            <h2 id="left-tune-title" className="panel-title">
              Tune your left glove
            </h2>
            <p className="panel-sub">Its settings are separate from the right glove's and saved on this device</p>
          </div>
        </div>
        <SubTabs label="Left glove" tabs={LEFT_PARTS} value={part} onChange={onPart} />
        {!connected && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <p className="text-[14px] text-slate-800">Plug in your left glove by USB and connect it to start.</p>
            <ConnectControls side="left" />
          </div>
        )}
        {connected && !rawSensors && part !== 'both' && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3 text-[14px] text-slate-800">
            <p>
              <strong>No finger readings from the left glove yet.</strong> If it doesn't change in a few seconds, your
              glove runs the Left glove code, which sends only letters, so there is nothing here to tune.
            </p>
            <p>
              Upload the <strong>Moving signs</strong> code to the left glove instead. It sends finger readings, and
              two-handed signs still work. Disconnect the glove here before you upload, and plug in only the left one.
            </p>
            <details>
              <summary className="cursor-pointer font-semibold text-signal-700">Get the Moving signs code</summary>
              <div className="pt-3">
                <GloveCode start="asl_glove_moving" />
              </div>
            </details>
          </div>
        )}
        {part === 'fingers' && connected && rawSensors && <FingerCheck side="left" currentSensors={rawSensors} />}
      </section>
      {part === 'range' && <LeftGloveCalibration rawSensors={connected ? rawSensors : null} />}
      {part !== 'both' && connected && sensors && <LeftLive sensors={sensors} shape={leftShape} />}
      {part === 'both' && (
        <>
          <TwoHandRecorder rightShape={rightShape} leftShape={leftShape} />
          <MyTwoHandSignsList />
        </>
      )}
    </div>
  );
};
