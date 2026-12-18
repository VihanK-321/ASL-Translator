import React from 'react';

interface ASLHandShapeProps {
  letter: string;
  className?: string;
  size?: number;
}

// Visual representation of fingers and hand poses for American Sign Language manual alphabet (A-Z)
export const ASLHandShapeGraphic: React.FC<ASLHandShapeProps> = ({
  letter,
  className = '',
  size = 120,
}) => {
  const l = (letter || '').toLowerCase();

  const renderGraphic = () => {
    switch (l) {
      case 'a':
        // Fist, thumb upright alongside index finger
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="26" y="45" width="48" height="55" rx="14" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            <rect x="28" y="42" width="10" height="28" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="40" y="40" width="10" height="30" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="52" y="41" width="10" height="29" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="64" y="45" width="10" height="25" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            {/* Thumb upright along side */}
            <path d="M 23 75 C 16 65, 16 45, 23 35 C 27 30, 31 35, 30 50 Z" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            <circle cx="24" cy="36" r="4" fill="#38bdf8" />
          </svg>
        );

      case 'b':
        // 4 fingers flat and straight up pressed together, thumb across palm
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="55" width="50" height="45" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            <rect x="28" y="12" width="9" height="50" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="39" y="8" width="9" height="54" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="50" y="10" width="9" height="52" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="61" y="16" width="9" height="46" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            {/* Thumb folded across palm */}
            <path d="M 22 75 C 28 72, 45 70, 52 75 C 50 82, 35 84, 24 82 Z" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
          </svg>
        );

      case 'c':
        // C shaped curved hand
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <path d="M 72 32 C 40 25, 24 45, 24 64 C 24 83, 40 103, 72 96 C 66 84, 46 82, 46 64 C 46 46, 66 44, 72 32 Z" fill="#bae6fd" stroke="#0284c7" strokeWidth="3" strokeLinejoin="round" />
            {/* Finger ridge indicators */}
            <line x1="62" y1="36" x2="52" y2="40" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" />
            <line x1="62" y1="92" x2="52" y2="88" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" />
          </svg>
        );

      case 'd':
        // Index straight up, thumb meets other fingers forming loop
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="55" width="50" height="45" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            <rect x="30" y="10" width="10" height="55" rx="5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            <circle cx="55" cy="65" r="16" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <circle cx="55" cy="65" r="7" fill="white" />
          </svg>
        );

      case 'e':
        // Claw shelf: all 4 fingertips resting on thumb horizontal shelf
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="48" width="50" height="52" rx="14" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            {/* Clawed fingers curled down */}
            <rect x="28" y="32" width="9" height="22" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="39" y="30" width="9" height="24" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="50" y="31" width="9" height="23" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="61" y="35" width="9" height="19" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            {/* Thumb tucked horizontally underneath fingertips */}
            <rect x="26" y="54" width="46" height="12" rx="6" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
          </svg>
        );

      case 'f':
        // Index & thumb touching in OK circle, middle, ring, pinky straight up spread
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="42" y="10" width="9" height="52" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="53" y="12" width="9" height="50" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="64" y="18" width="9" height="44" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="25" y="55" width="50" height="45" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            <circle cx="34" cy="55" r="12" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <circle cx="34" cy="55" r="5" fill="white" />
          </svg>
        );

      case 'g':
        // G: Index extended horizontally, thumb extended parallel ABOVE index, middle/ring/pinky curled
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            {/* Palm base */}
            <rect x="20" y="36" width="42" height="56" rx="14" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            {/* Index extended horizontal */}
            <rect x="42" y="48" width="50" height="11" rx="5.5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            {/* Thumb extended horizontal parallel ABOVE index */}
            <rect x="36" y="32" width="42" height="10" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            {/* Curled middle, ring, pinky knuckles below */}
            <circle cx="34" cy="74" r="7" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <circle cx="46" cy="76" r="6.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <circle cx="56" cy="78" r="5.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
          </svg>
        );

      case 'h':
        // Hand sideways, index & middle extended horizontal side-by-side
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="16" y="42" width="44" height="54" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            {/* Index and middle horizontal */}
            <rect x="38" y="45" width="52" height="10" rx="5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            <rect x="38" y="58" width="50" height="10" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            {/* Thumb folded over ring finger */}
            <path d="M 28 65 C 34 68, 42 70, 48 68" stroke="#0369a1" strokeWidth="3" strokeLinecap="round" />
            <circle cx="28" cy="82" r="6" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
          </svg>
        );

      case 'i':
        // Pinky straight up, other fingers in fist with thumb across
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="45" width="50" height="55" rx="14" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            <rect x="28" y="42" width="10" height="28" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="40" y="40" width="10" height="30" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="52" y="41" width="10" height="29" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="65" y="12" width="9" height="50" rx="4.5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            <path d="M 22 68 C 28 64, 45 64, 52 70" stroke="#0369a1" strokeWidth="3" strokeLinecap="round" />
          </svg>
        );

      case 'j':
        // Pinky tracing J curve
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="45" width="50" height="55" rx="14" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            <rect x="28" y="42" width="10" height="28" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="40" y="40" width="10" height="30" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="52" y="41" width="10" height="29" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            {/* J curved pinky stroke */}
            <path d="M 68 18 L 68 50 C 68 62, 52 62, 48 54" fill="none" stroke="#0284c7" strokeWidth="7" strokeLinecap="round" />
            <path d="M 72 22 L 72 40 C 72 56, 50 56, 44 48" fill="none" stroke="#38bdf8" strokeWidth="2" strokeDasharray="3 3" />
          </svg>
        );

      case 'k':
        // Index straight UP, middle forward at 45 deg, thumb upright between them
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="55" width="50" height="45" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            {/* Index straight up */}
            <rect x="30" y="10" width="10" height="55" rx="5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            {/* Middle finger forward at angle */}
            <line x1="45" y1="58" x2="62" y2="28" stroke="#bae6fd" strokeWidth="10" strokeLinecap="round" />
            <line x1="45" y1="58" x2="62" y2="28" stroke="#0284c7" strokeWidth="2.5" strokeLinecap="round" />
            {/* Thumb upright between them */}
            <rect x="38" y="38" width="9" height="30" rx="4.5" fill="#0284c7" stroke="#0369a1" strokeWidth="2" />
            <circle cx="58" cy="72" r="7" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
          </svg>
        );

      case 'l':
        // Index straight up, thumb out at 90 deg forming an L
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="55" width="50" height="45" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            <rect x="30" y="10" width="10" height="55" rx="5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            <rect x="4" y="65" width="34" height="10" rx="5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            <circle cx="50" cy="65" r="7" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <circle cx="62" cy="68" r="6" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
          </svg>
        );

      case 'm':
        // Closed fist with thumb tucked under 3 fingers (3 bumps)
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="24" y="45" width="52" height="55" rx="14" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            {/* 3 prominent curved finger humps over thumb */}
            <rect x="27" y="38" width="11" height="32" rx="5.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="40" y="36" width="11" height="34" rx="5.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="53" y="38" width="11" height="32" rx="5.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="66" y="48" width="9" height="22" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            {/* Thumb tip poking between ring and pinky */}
            <circle cx="64" cy="60" r="5" fill="#0284c7" />
          </svg>
        );

      case 'n':
        // Closed fist with thumb tucked under 2 fingers (2 bumps)
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="24" y="45" width="52" height="55" rx="14" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            {/* 2 prominent curved finger humps */}
            <rect x="30" y="36" width="12" height="34" rx="6" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="44" y="36" width="12" height="34" rx="6" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="58" y="46" width="9" height="24" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <rect x="68" y="50" width="8" height="20" rx="4" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            {/* Thumb tip poking between middle and ring */}
            <circle cx="56" cy="58" r="5" fill="#0284c7" />
          </svg>
        );

      case 'o':
        // All 5 fingertips touching thumb pad forming an O circle
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <circle cx="50" cy="60" r="28" fill="#bae6fd" stroke="#0284c7" strokeWidth="3" />
            <circle cx="50" cy="60" r="14" fill="white" stroke="#0284c7" strokeWidth="2" />
            {/* Fingertip joint crease */}
            <path d="M 44 46 C 48 48, 52 48, 56 46" stroke="#0284c7" strokeWidth="2" />
          </svg>
        );

      case 'p':
        // Inverted K pointing downward
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="25" width="50" height="42" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            {/* Index pointing down */}
            <rect x="32" y="55" width="10" height="52" rx="5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            {/* Middle finger forward/down */}
            <line x1="48" y1="58" x2="66" y2="86" stroke="#bae6fd" strokeWidth="10" strokeLinecap="round" />
            <line x1="48" y1="58" x2="66" y2="86" stroke="#0284c7" strokeWidth="2.5" strokeLinecap="round" />
            {/* Thumb horizontal */}
            <rect x="38" y="52" width="22" height="9" rx="4.5" fill="#0284c7" />
          </svg>
        );

      case 'q':
        // Q: Inverted G pointing downward - thumb on left, index on right, parallel with gap
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            {/* Hand base / wrist at top */}
            <rect x="25" y="18" width="48" height="42" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            {/* Curled outer knuckles on right side */}
            <circle cx="62" cy="38" r="6" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <circle cx="62" cy="48" r="6" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            {/* Thumb pointing straight down on inner (left) side */}
            <rect x="34" y="48" width="10" height="42" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            {/* Index pointing straight down parallel to thumb */}
            <rect x="48" y="48" width="10" height="52" rx="5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
          </svg>
        );

      case 'r':
        // R: Crossed index and middle fingers (middle crosses over front of index)
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="55" width="50" height="45" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            {/* Index finger going up and slightly right */}
            <line x1="36" y1="62" x2="45" y2="12" stroke="#bae6fd" strokeWidth="10" strokeLinecap="round" />
            {/* Middle finger crossing in FRONT of index finger going up-left */}
            <line x1="48" y1="62" x2="33" y2="10" stroke="#0284c7" strokeWidth="10" strokeLinecap="round" />
            <line x1="48" y1="62" x2="33" y2="10" stroke="#0369a1" strokeWidth="2" strokeLinecap="round" />
            {/* Curled ring and pinky with thumb across */}
            <circle cx="58" cy="70" r="7" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <circle cx="67" cy="73" r="6" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <path d="M 24 72 C 34 66, 48 68, 56 74" stroke="#0369a1" strokeWidth="3.5" strokeLinecap="round" />
          </svg>
        );

      case 's':
        // Fist with thumb wrapped across front of fingers
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="45" width="50" height="55" rx="14" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            <rect x="28" y="42" width="10" height="28" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="40" y="40" width="10" height="30" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="52" y="41" width="10" height="29" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            <rect x="64" y="45" width="10" height="25" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            {/* Thumb wrapped across front knuckles */}
            <rect x="24" y="55" width="48" height="15" rx="7.5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
          </svg>
        );

      case 't':
        // T: Fist with thumb under index finger only (single prominent hump with thumb tip poking out)
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="24" y="45" width="52" height="55" rx="14" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            {/* Thumb tip clearly poking up between index and middle knuckles */}
            <rect x="36" y="30" width="12" height="26" rx="6" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            {/* Single index hump draped over thumb */}
            <rect x="27" y="38" width="13" height="34" rx="6.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2.5" />
            {/* Middle, ring, pinky knuckles */}
            <rect x="47" y="44" width="11" height="28" rx="5.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <rect x="58" y="46" width="10" height="26" rx="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <rect x="67" y="50" width="9" height="22" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
          </svg>
        );

      case 'u':
        // Index and middle straight up pressed TIGHTLY together
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="55" width="50" height="45" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            <rect x="36" y="10" width="10" height="55" rx="5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            <rect x="47" y="10" width="10" height="55" rx="5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            <circle cx="62" cy="68" r="7" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <path d="M 24 72 C 32 68, 48 68, 54 74" stroke="#0369a1" strokeWidth="3" strokeLinecap="round" />
          </svg>
        );

      case 'v':
        // V: Peace sign - Index & middle straight up spread apart in a bold V
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="55" width="50" height="45" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            <line x1="38" y1="60" x2="22" y2="12" stroke="#0284c7" strokeWidth="10" strokeLinecap="round" />
            <line x1="48" y1="60" x2="64" y2="12" stroke="#0284c7" strokeWidth="10" strokeLinecap="round" />
            <circle cx="60" cy="70" r="7" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <circle cx="69" cy="74" r="6" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <path d="M 24 72 C 34 66, 48 68, 54 74" stroke="#0369a1" strokeWidth="3" strokeLinecap="round" />
          </svg>
        );

      case 'w':
        // 3 fingers up spread in a W: index, middle, ring
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="55" width="50" height="45" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            <line x1="36" y1="58" x2="22" y2="14" stroke="#0284c7" strokeWidth="9" strokeLinecap="round" />
            <line x1="48" y1="58" x2="48" y2="10" stroke="#0284c7" strokeWidth="9" strokeLinecap="round" />
            <line x1="60" y1="58" x2="74" y2="14" stroke="#0284c7" strokeWidth="9" strokeLinecap="round" />
            {/* Thumb holding down pinky */}
            <circle cx="68" cy="72" r="6" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <path d="M 26 72 C 36 68, 52 70, 62 76" stroke="#0369a1" strokeWidth="3" strokeLinecap="round" />
          </svg>
        );

      case 'x':
        // Index finger hooked like a question mark / trigger
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="52" width="50" height="48" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            {/* Hooked index finger */}
            <path d="M 36 55 L 36 28 C 36 18, 52 18, 52 30 L 52 38" fill="none" stroke="#0284c7" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            {/* Curled middle, ring, pinky */}
            <circle cx="48" cy="62" r="7" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <circle cx="58" cy="65" r="6" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <circle cx="67" cy="68" r="5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            {/* Thumb along middle finger */}
            <path d="M 24 72 C 30 68, 42 66, 48 70" stroke="#0369a1" strokeWidth="3" strokeLinecap="round" />
          </svg>
        );

      case 'y':
        // Thumb and pinky extended wide (hang loose / shaka sign)
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="50" width="50" height="50" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            <line x1="30" y1="65" x2="8" y2="45" stroke="#0284c7" strokeWidth="9" strokeLinecap="round" />
            <line x1="68" y1="65" x2="90" y2="45" stroke="#0284c7" strokeWidth="9" strokeLinecap="round" />
            <rect x="36" y="48" width="9" height="22" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <rect x="46" y="48" width="9" height="22" rx="4.5" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <rect x="56" y="50" width="8" height="20" rx="4" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
          </svg>
        );

      case 'z':
        // Z: Index finger extended like a stylus/pointer, drawing Z in the air with path arrow
        return (
          <svg viewBox="0 0 100 120" width={size} height={size} className="overflow-visible">
            <rect x="25" y="52" width="50" height="48" rx="12" fill="#38bdf8" fillOpacity="0.15" stroke="#0284c7" strokeWidth="3" />
            {/* Extended index finger */}
            <rect x="30" y="16" width="11" height="50" rx="5.5" fill="#0284c7" stroke="#0369a1" strokeWidth="2.5" />
            {/* Thumb folded across middle */}
            <path d="M 22 70 C 30 65, 42 66, 48 70" stroke="#0369a1" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="52" cy="62" r="7" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            <circle cx="63" cy="66" r="6" fill="#bae6fd" stroke="#0284c7" strokeWidth="2" />
            {/* Dynamic Z motion trace with arrow */}
            <path d="M 48 16 L 76 16 L 50 38 L 78 38" fill="none" stroke="#0284c7" strokeWidth="2.5" strokeDasharray="3 3" />
            <polygon points="78,38 72,34 74,38 72,42" fill="#0284c7" />
          </svg>
        );

      default:
        return (
          <div
            className="flex items-center justify-center font-bold text-signal-700 bg-signal-50 rounded-2xl border-2 border-signal-300"
            style={{ width: size, height: size }}
          >
            <span className="text-4xl uppercase tracking-wider">{letter}</span>
          </div>
        );
    }
  };

  return (
    <div className={`flex flex-col items-center justify-center ${className}`}>
      <div className="p-2 bg-white/90 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-center">
        {renderGraphic()}
      </div>
      <span className="mt-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
        ASL "{letter.toUpperCase()}"
      </span>
    </div>
  );
};
