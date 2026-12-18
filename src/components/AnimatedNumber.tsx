import React, { useEffect, useRef, useState } from 'react';

import { motionReduced as prefersReducedMotion } from '../utils/a11y.ts';


/**
 * Shows a whole number that glides to each new value instead of jumping.
 * New readings that arrive mid-glide pick up from wherever the number is now.
 * Jumps straight to the value when the device asks for reduced motion.
 */
export const AnimatedNumber: React.FC<{ value: number; duration?: number; className?: string }> = ({
  value,
  duration = 450,
  className,
}) => {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    const from = shownRef.current;
    if (from === value || prefersReducedMotion()) {
      shownRef.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
      const next = Math.round(from + (value - from) * eased);
      shownRef.current = next;
      setShown(next);
      frameRef.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    frameRef.current = requestAnimationFrame(step);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [value, duration]);

  return <span className={`tabular-nums ${className ?? ''}`}>{shown}</span>;
};
