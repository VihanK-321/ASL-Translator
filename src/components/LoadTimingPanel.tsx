import React from 'react';
import { TIMING_ON, useLoadMarks } from '../utils/loadTiming.ts';

/** Small box in the corner listing how long each loading step took (only with ?timing). */
export const LoadTimingPanel: React.FC = () => {
  const { marks, files } = useLoadMarks();
  if (!TIMING_ON) return null;
  const s = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
  return (
    <div className="fixed top-2 right-2 z-[60] bg-[#0d1321] text-white text-[12px] font-mono rounded-xl p-3 shadow-xl max-w-xs space-y-1">
      <div className="font-bold font-sans text-[13px] mb-1">Load timing (since page opened)</div>
      {files.map((f) => (
        <div key={f.name}>
          {f.name}: {s(f.start)} → {s(f.end)} ({f.kb} KB)
        </div>
      ))}
      {marks.map((m) => (
        <div key={m.name}>
          {m.name}: {s(m.at)}
        </div>
      ))}
      <div className="text-white/50 font-sans pt-1">Take a screenshot of this box and send it.</div>
    </div>
  );
};
