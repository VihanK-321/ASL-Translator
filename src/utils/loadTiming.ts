/**
 * Load timing, for finding what makes the avatar slow on a given computer.
 * Open the site with ?timing at the end of the address to see it on screen.
 */
import { useEffect, useState } from 'react';

export const TIMING_ON = typeof location !== 'undefined' && /[?&]timing\b/.test(location.search);

const marks: { name: string; at: number }[] = [];
const listeners = new Set<() => void>();

/** Record that a loading step finished, in ms since the page started loading. */
export function markLoad(name: string): void {
  if (!TIMING_ON || marks.some((m) => m.name === name)) return;
  marks.push({ name, at: Math.round(performance.now()) });
  listeners.forEach((f) => f());
}

export function useLoadMarks() {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  // Downloads, from the browser's own records
  const files =
    typeof performance === 'undefined'
      ? []
      : (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
          .filter((e) => /avatar\.glb|\/assets\/index-.*\.js/.test(e.name))
          .map((e) => ({
            name: /avatar/.test(e.name) ? 'Avatar file download' : 'App code download',
            start: Math.round(e.startTime),
            end: Math.round(e.responseEnd),
            kb: Math.round((e.transferSize || e.encodedBodySize) / 1024),
          }));
  return { marks: [...marks], files };
}
