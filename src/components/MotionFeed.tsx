import React, { useEffect, useRef, useState } from 'react';
import { Activity, ChevronDown, Hand } from 'lucide-react';
import type { GloveSide } from '../utils/gloveLink.ts';
import { FEED_MS, motionSamples, useMotionState, type MotionSample } from '../utils/motionFeed.ts';

const AXES = [
  { name: 'x', color: '#ec4a1d' },
  { name: 'y', color: '#2563eb' },
  { name: 'z', color: '#0f766e' },
];
const GRAPHS = [
  { title: 'Tilt and movement', from: 0, range: 200, show: (v: number) => `${(v / 100).toFixed(1)} g` },
  { title: 'Turning', from: 3, range: 75, show: (v: number) => `${v * 4}°/s` },
];
const OPEN_KEY = 'asl-motion-feed';

/** Which way is down, steadied over the last moments: leaning towards the fingers, and to the side */
function lean(samples: MotionSample[]): [number, number] | null {
  const last = samples.slice(-6);
  if (!last.length) return null;
  const [x, y, z] = [0, 1, 2].map((i) => last.reduce((sum, s) => sum + s.v[i], 0) / last.length);
  const deg = 180 / Math.PI;
  return [Math.atan2(x, Math.hypot(y, z)) * deg, Math.atan2(y, z) * deg];
}

function draw(canvas: HTMLCanvasElement, samples: MotionSample[], from: number, range: number, now: number) {
  const scale = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
  }
  const c = canvas.getContext('2d');
  if (!c) return;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, w, h);
  c.strokeStyle = '#cbd5e1';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(0, h / 2);
  c.lineTo(w, h / 2);
  c.stroke();
  c.lineWidth = 2;
  c.lineJoin = 'round';
  AXES.forEach((axis, i) => {
    c.strokeStyle = axis.color;
    c.beginPath();
    samples.forEach((s, n) => {
      const x = w - ((now - s.t) / FEED_MS) * w;
      const v = Math.max(-range, Math.min(range, s.v[from + i]));
      const y = h / 2 - (v / range) * (h / 2 - 3);
      // A gap means nothing arrived, so don't draw a line across it
      if (n === 0 || s.t - samples[n - 1].t > 600) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
    c.stroke();
  });
}

/** What a glove's motion sensor feels, live: how the hand is tilted, and graphs of the last seconds. */
export const MotionFeed: React.FC<{ side: GloveSide }> = ({ side }) => {
  const state = useMotionState(side);
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(OPEN_KEY) !== 'closed';
    } catch {
      return true;
    }
  });
  const [values, setValues] = useState<number[]>([]);
  const [level, setLevel] = useState<[number, number]>([0, 0]);
  const hand = useRef<HTMLDivElement>(null);
  const graphs = useRef<(HTMLCanvasElement | null)[]>([]);
  const live = open && state === 'working';

  useEffect(() => {
    if (!live) return;
    let frame = 0;
    const tick = () => {
      const samples = motionSamples(side);
      const now = Date.now();
      GRAPHS.forEach((g, i) => {
        const canvas = graphs.current[i];
        if (canvas) draw(canvas, samples, g.from, g.range, now);
      });
      const at = lean(samples);
      if (at && hand.current)
        hand.current.style.transform = `rotateX(${(at[0] - level[0]).toFixed(1)}deg) rotateY(${(at[1] - level[1]).toFixed(1)}deg)`;
      frame = requestAnimationFrame(tick);
    };
    tick();
    const t = setInterval(() => setValues(motionSamples(side).at(-1)?.v ?? []), 250);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(t);
    };
  }, [live, side, level]);

  if (state === 'none') return null;
  if (state !== 'working')
    return (
      <p role="status" className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[13px] text-amber-900">
        {state === 'asleep'
          ? 'The motion sensor answers, but only with zeros. Check its VCC and GND wires, then unplug the glove and plug it back in.'
          : 'The motion sensor stopped answering. Check its four wires. Your fingers are still being read.'}
      </p>
    );

  const toggle = () => {
    setOpen(!open);
    try {
      localStorage.setItem(OPEN_KEY, open ? 'closed' : 'open');
    } catch {
      // Not remembered
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50">
      <button
        onClick={toggle}
        aria-expanded={open}
        className="w-full flex items-center gap-2 px-3 py-2.5 text-left text-[13px] font-semibold text-slate-900 cursor-pointer"
      >
        <Activity className="w-4 h-4 text-signal-600 shrink-0" aria-hidden="true" />
        <span className="flex-1">Motion sensor</span>
        <span className="text-[12px] font-medium text-emerald-700">Working</span>
        <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-3">
          <div className="flex items-center gap-3">
            <div
              className="w-24 h-24 shrink-0 flex items-center justify-center rounded-xl bg-white border border-slate-200 overflow-hidden"
              style={{ perspective: '260px' }}
              role="img"
              aria-label="Your hand's tilt"
            >
              <div
                ref={hand}
                className="w-14 h-16 flex items-center justify-center rounded-lg bg-signal-100 border-2 border-signal-500 text-signal-700"
              >
                <Hand className={`w-9 h-9 ${side === 'left' ? '-scale-x-100' : ''}`} aria-hidden="true" />
              </div>
            </div>
            <div className="min-w-0 space-y-2">
              <p className="text-[12px] text-slate-600">
                Tilt your hand and the picture tilts with it. Hold your hand flat and press Set flat to line it up.
              </p>
              <button onClick={() => setLevel(lean(motionSamples(side)) ?? [0, 0])} className="panel-btn">
                Set flat
              </button>
            </div>
          </div>
          {GRAPHS.map((g, i) => (
            <div key={g.title}>
              <div className="text-[12px] font-semibold text-slate-700">{g.title}</div>
              <canvas
                ref={(el) => {
                  graphs.current[i] = el;
                }}
                className="mt-1 block w-full h-16 rounded-lg bg-white border border-slate-200"
                role="img"
                aria-label={`${g.title} over the last ${FEED_MS / 1000} seconds`}
              />
              <div className="mt-1 flex text-[12px] tabular-nums text-slate-700">
                {AXES.map((a, k) => (
                  <span key={a.name} className="flex-1 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: a.color }} aria-hidden="true" />
                    {a.name} {values.length ? g.show(values[g.from + k]) : ''}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
