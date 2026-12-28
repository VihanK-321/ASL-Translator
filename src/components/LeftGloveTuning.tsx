import React from 'react';
import { Hand } from 'lucide-react';
import type { SensorReading } from '../types.ts';
import { useGloveStatus } from '../utils/gloveLink.ts';
import { FingerCheck } from './FingerCheck.tsx';
import { GloveCalibration } from './GloveCalibration.tsx';
import { LiveReading, ReadingsNotice } from './GloveReadings.tsx';
import { MyTwoHandSignsList, TwoHandRecorder } from './MyTwoHandSigns.tsx';
import { SubTabs } from './PageNav.tsx';

export type TuneHand = 'right' | 'left';

export const LEFT_PARTS = [
  { id: 'range', label: 'Flat hand and fist' },
  { id: 'both', label: 'Two-handed signs' },
  { id: 'fingers', label: 'Check fingers' },
] as const;
export type LeftPart = (typeof LEFT_PARTS)[number]['id'];

/** Which glove the Tune & my signs page is about */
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
        {(!connected || part !== 'both') && <ReadingsNotice side="left" rawSensors={rawSensors} />}
        {part === 'fingers' && connected && rawSensors && <FingerCheck side="left" currentSensors={rawSensors} />}
      </section>
      {part === 'range' && <GloveCalibration side="left" rawSensors={connected ? rawSensors : null} />}
      {part !== 'both' && connected && sensors && <LiveReading side="left" sensors={sensors} shape={leftShape} />}
      {part === 'both' && (
        <>
          <TwoHandRecorder rightShape={rightShape} leftShape={leftShape} />
          <MyTwoHandSignsList />
        </>
      )}
    </div>
  );
};
