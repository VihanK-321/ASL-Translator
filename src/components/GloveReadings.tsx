import React from 'react';
import type { SensorReading } from '../types.ts';
import { useGloveStatus } from '../utils/gloveLink.ts';
import { zoneName } from '../utils/aslRules.ts';
import { isRelaxedShape } from '../utils/idleHand.ts';
import { FINGER_NAMES, FINGER_ORDER, type GloveHand } from '../utils/pinMap.ts';
import { GloveCode } from './GloveCode.tsx';
import { ConnectControls } from './WebSerialConnector.tsx';

/** What the app makes of a glove right now, to see whether the tuning worked */
export const LiveReading: React.FC<{ side: GloveHand; sensors: SensorReading; shape: string | null }> = ({ side, sensors, shape }) => (
  <section className="panel panel-pad space-y-3" aria-labelledby="live-title">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 id="live-title" className="panel-title">
        How the app reads your {side} hand
      </h3>
      <p className="text-[14px] text-slate-600">
        Letter shape: <strong className="text-slate-900">{isRelaxedShape(side, sensors) ? 'none, hand resting' : shape ? shape.toUpperCase() : 'none yet'}</strong>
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

/** What to do when there are no finger readings to tune with */
export const ReadingsNotice: React.FC<{ side: GloveHand; rawSensors: SensorReading | null }> = ({ side, rawSensors }) => {
  const { connected } = useGloveStatus(side);
  return (
    <>
      {!connected && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <p className="text-[14px] text-slate-800">Plug in your {side} glove by USB and connect it to start.</p>
          <ConnectControls side={side} />
        </div>
      )}
      {connected && !rawSensors && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3 text-[14px] text-slate-800">
          <p>
            <strong>No finger readings from the {side} glove yet.</strong> If it doesn't change in a few seconds, your
            glove runs the {side === 'left' ? 'Left glove' : 'Standard'} code, which sends only letters, so there is nothing here to tune.
          </p>
          <p>
            Upload the <strong>Moving signs</strong> code to the {side} glove instead. It sends finger readings, and
            your letters and two-handed signs still work. Disconnect the glove here before you upload, and plug in only the {side} one.
          </p>
          <details>
            <summary className="cursor-pointer font-semibold text-signal-700">Get the Moving signs code</summary>
            <div className="pt-3">
              <GloveCode start="asl_glove_moving" />
            </div>
          </details>
        </div>
      )}
    </>
  );
};
