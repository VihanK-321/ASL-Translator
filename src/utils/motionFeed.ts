/** The last few seconds from each glove's motion sensor, for the live view. */
import { useEffect, useState } from 'react';
import type { GloveSide } from './gloveLink.ts';

export interface MotionSample {
  t: number;
  /** Pull along x, y, z in hundredths of a g, then turning around x, y, z in steps of 4 degrees a second */
  v: number[];
}
/** asleep: it answers, but only with zeros. stopped: it was there, and now only fingers arrive. */
export type MotionState = 'none' | 'working' | 'asleep' | 'stopped';

export const FEED_MS = 6000;

const newFeed = () => ({ samples: [] as MotionSample[], readingAt: 0, motionAt: 0, liveAt: 0 });
const feeds = { right: newFeed(), left: newFeed() };

/** Even a still sensor feels gravity, so all zeros means it isn't measuring */
export const isAsleep = (motion: number[]) => motion.every((v) => v === 0);

export function noteMotion(side: GloveSide, motion: number[] | null, t: number): void {
  const f = feeds[side];
  f.readingAt = t;
  if (!motion) return;
  f.motionAt = t;
  if (isAsleep(motion)) return;
  f.liveAt = t;
  f.samples.push({ t, v: motion });
  while (f.samples.length && f.samples[0].t < t - FEED_MS - 500) f.samples.shift();
}

export const motionSamples = (side: GloveSide): MotionSample[] => feeds[side].samples;

function stateOf(side: GloveSide): MotionState {
  const f = feeds[side];
  const recent = (at: number) => Date.now() - at < 1200;
  if (recent(f.liveAt)) return 'working';
  if (recent(f.motionAt)) return 'asleep';
  return f.motionAt && recent(f.readingAt) ? 'stopped' : 'none';
}

export function useMotionState(side: GloveSide): MotionState {
  const [state, setState] = useState<MotionState>(() => stateOf(side));
  useEffect(() => {
    const t = setInterval(() => setState(stateOf(side)), 400);
    return () => clearInterval(t);
  }, [side]);
  return state;
}
