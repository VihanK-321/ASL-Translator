import React from 'react';

/**
 * Display-only glove for the sign-in screen. It acts out the demo letters H then I on the
 * same 6-second CSS timeline as the demo ring, finger bars and caption:
 *   H: index and middle straight, the rest folded
 *   I: little finger straight, the rest folded
 * Each finger carries an orange flex-sensor strip that turns green when the finger is straight.
 * It ignores the mouse, touch and keyboard, and screen readers skip it (the caption says the same).
 * With reduced motion (device or app setting) it holds still in the H shape.
 */
const FINGERS = [
  // x, width, length, animation class
  { x: 40, w: 19, len: 74, cls: 'glove-h' }, // index
  { x: 62, w: 19, len: 82, cls: 'glove-h' }, // middle
  { x: 84, w: 19, len: 76, cls: 'glove-fold' }, // ring (folded in both letters)
  { x: 106, w: 17, len: 60, cls: 'glove-i' }, // little
];
const KNUCKLE_Y = 104;

export const DemoGlove: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 150 200"
    className={`demo-glove pointer-events-none select-none ${className}`}
    aria-hidden="true"
    focusable="false"
  >
    {/* Cuff with the Arduino board */}
    <rect x="42" y="172" width="78" height="26" rx="9" fill="#161e30" stroke="rgba(255,255,255,0.12)" />
    <rect x="62" y="178" width="38" height="14" rx="3" fill="#0b5d7a" />
    <circle cx="68" cy="185" r="1.6" fill="#ffc24b" />
    <circle cx="74" cy="185" r="1.6" fill="#ffc24b" />

    {/* Fingers: drawn first so the palm overlaps their bases */}
    {FINGERS.map((f, i) => (
      <g key={i} className={`glove-finger ${f.cls}`}>
        <rect
          x={f.x}
          y={KNUCKLE_Y - f.len}
          width={f.w}
          height={f.len + 14}
          rx={f.w / 2}
          fill="#3a4560"
          stroke="rgba(255,255,255,0.3)"
          strokeWidth="1.5"
        />
        {/* Flex sensor strip */}
        <rect
          x={f.x + f.w / 2 - 2.5}
          y={KNUCKLE_Y - f.len + 8}
          width="5"
          height={f.len - 4}
          rx="2.5"
          className={`glove-strip ${f.cls}-strip`}
        />
      </g>
    ))}

    {/* Palm */}
    <rect x="34" y="96" width="94" height="84" rx="28" fill="#2b3449" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />
    {/* Wires from the sensors to the cuff */}
    {[49.5, 71.5, 93.5, 114.5].map((x, i) => (
      <path
        key={i}
        d={`M ${x} 108 C ${x} 140, ${74 + i * 4} 150, ${74 + i * 4} 176`}
        fill="none"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="1.5"
      />
    ))}

    {/* Thumb folded across the palm (both H and I) */}
    <g className="glove-thumb">
      <rect x="30" y="112" width="19" height="56" rx="9.5" fill="#3a4560" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />
      <rect x="37" y="120" width="5" height="40" rx="2.5" fill="#ff5b2e" />
    </g>
  </svg>
);
