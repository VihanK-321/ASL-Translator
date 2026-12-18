import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { SensorReading } from '../types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { ASL_RULES, zoneName } from '../utils/aslRules.ts';
import {
  RotateCcw,
  Maximize2,
  Compass,
  Play,
  Pause,
  Eye,
  Info,
  Layers,
} from 'lucide-react';

interface Hand3DVisualizerProps {
  sensors: SensorReading;
  detectedLetter: string | null;
  targetLetter?: string | null;
  onLetterSelect?: (letter: string) => void;
  /** Show the five finger readings under the hand. Off where the page already shows them. */
  showReadings?: boolean;
}

// Finger joint configuration interface for target ASL poses
interface FingerPose {
  spread: number; // abduction / adduction (rad)
  mcp: number; // knuckle bend (rad)
  pip: number; // middle joint bend (rad)
  dip: number; // distal joint bend (rad)
  cross?: number; // cross over for 'R'
}

interface ThumbPose {
  cmcSpread: number; // abduction in coronal plane: + = spread out (L, Y), - = across palm (B, S, E, M, N)
  cmcOpposition: number; // axial rotation / opposition pad angle towards fingers (rad)
  cmcForward: number; // anteposition / forward reach in front of palm plane (+Z)
  mcp: number; // thumb knuckle bend (rad)
  ip: number; // thumb tip bend (rad)
}

interface HandPose {
  wrist: { pitch: number; yaw: number; roll: number };
  thumb: ThumbPose;
  index: FingerPose;
  middle: FingerPose;
  ring: FingerPose;
  pinky: FingerPose;
}

// Helper: map degrees to radians
const deg = (degrees: number) => (degrees * Math.PI) / 180;

// High-fidelity ASL Letter Joint Poses with physically accurate thumb kinematics
function getLetterPose(letter: string): HandPose {
  const l = letter.toUpperCase();

  // Baseline open relaxed hand
  const base: HandPose = {
    wrist: { pitch: 0, yaw: 0, roll: 0 },
    thumb: { cmcSpread: deg(25), cmcOpposition: deg(15), cmcForward: deg(12), mcp: deg(15), ip: deg(10) },
    index: { spread: deg(0), mcp: deg(10), pip: deg(10), dip: deg(5) },
    middle: { spread: deg(0), mcp: deg(10), pip: deg(10), dip: deg(5) },
    ring: { spread: deg(0), mcp: deg(10), pip: deg(10), dip: deg(5) },
    pinky: { spread: deg(0), mcp: deg(10), pip: deg(10), dip: deg(5) },
  };

  switch (l) {
    case 'A':
      // Fist, thumb upright resting flat alongside the index finger (pointing straight up)
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(6), cmcOpposition: deg(0), cmcForward: deg(6), mcp: deg(10), ip: deg(5) },
        index: { spread: deg(0), mcp: deg(85), pip: deg(95), dip: deg(80) },
        middle: { spread: deg(0), mcp: deg(85), pip: deg(95), dip: deg(80) },
        ring: { spread: deg(0), mcp: deg(85), pip: deg(95), dip: deg(80) },
        pinky: { spread: deg(0), mcp: deg(85), pip: deg(95), dip: deg(80) },
      };

    case 'B':
      // 4 fingers flat and straight up pressed tightly together, thumb folded flat across palm
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(-35), cmcOpposition: deg(45), cmcForward: deg(24), mcp: deg(55), ip: deg(35) },
        index: { spread: deg(1.5), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(0), mcp: deg(0), pip: deg(0), dip: deg(0) },
        ring: { spread: deg(-1), mcp: deg(0), pip: deg(0), dip: deg(0) },
        pinky: { spread: deg(-2), mcp: deg(0), pip: deg(0), dip: deg(0) },
      };

    case 'C':
      // Fingers curved into a C arc, thumb opposed and curved facing fingertips; turned 3/4 view
      return {
        wrist: { pitch: deg(0), yaw: deg(-35), roll: deg(15) },
        thumb: { cmcSpread: deg(35), cmcOpposition: deg(40), cmcForward: deg(42), mcp: deg(35), ip: deg(25) },
        index: { spread: deg(-2), mcp: deg(45), pip: deg(50), dip: deg(30) },
        middle: { spread: deg(0), mcp: deg(45), pip: deg(50), dip: deg(30) },
        ring: { spread: deg(2), mcp: deg(45), pip: deg(50), dip: deg(30) },
        pinky: { spread: deg(4), mcp: deg(45), pip: deg(50), dip: deg(30) },
      };

    case 'D':
      // Index finger points straight UP; middle, ring, pinky touch thumb tip forming a loop
      return {
        wrist: { pitch: deg(0), yaw: deg(-10), roll: deg(5) },
        thumb: { cmcSpread: deg(12), cmcOpposition: deg(55), cmcForward: deg(38), mcp: deg(42), ip: deg(25) },
        index: { spread: deg(0), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(-2), mcp: deg(75), pip: deg(85), dip: deg(55) },
        ring: { spread: deg(-1), mcp: deg(78), pip: deg(88), dip: deg(60) },
        pinky: { spread: deg(0), mcp: deg(80), pip: deg(90), dip: deg(65) },
      };

    case 'E':
      // Claw shelf: all 4 fingers bent at knuckles with fingertips resting on the tucked horizontal thumb
      return {
        wrist: { pitch: deg(0), yaw: deg(-5), roll: deg(0) },
        thumb: { cmcSpread: deg(-38), cmcOpposition: deg(50), cmcForward: deg(18), mcp: deg(65), ip: deg(40) },
        index: { spread: deg(-2), mcp: deg(62), pip: deg(95), dip: deg(60) },
        middle: { spread: deg(0), mcp: deg(62), pip: deg(95), dip: deg(60) },
        ring: { spread: deg(2), mcp: deg(62), pip: deg(95), dip: deg(60) },
        pinky: { spread: deg(4), mcp: deg(62), pip: deg(95), dip: deg(60) },
      };

    case 'F':
      // Index and thumb touch in a circle; middle, ring, pinky open straight up and spread
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(18), cmcOpposition: deg(60), cmcForward: deg(36), mcp: deg(48), ip: deg(32) },
        index: { spread: deg(-4), mcp: deg(60), pip: deg(75), dip: deg(50) },
        middle: { spread: deg(6), mcp: deg(0), pip: deg(0), dip: deg(0) },
        ring: { spread: deg(14), mcp: deg(0), pip: deg(0), dip: deg(0) },
        pinky: { spread: deg(22), mcp: deg(0), pip: deg(0), dip: deg(0) },
      };

    case 'G':
      // G: Index finger and thumb extended horizontally parallel like a pinch; middle, ring, pinky curled in fist.
      // Palm faces sideways/inward toward signer; index finger points horizontally forward/across.
      return {
        wrist: { pitch: deg(10), yaw: deg(-85), roll: deg(5) },
        thumb: { cmcSpread: deg(12), cmcOpposition: deg(12), cmcForward: deg(18), mcp: deg(0), ip: deg(0) },
        index: { spread: deg(0), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
        pinky: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
      };

    case 'H':
      // Hand sideways, index and middle extended horizontally together, thumb folded over ring, others in fist
      return {
        wrist: { pitch: deg(0), yaw: deg(-45), roll: deg(80) },
        thumb: { cmcSpread: deg(-16), cmcOpposition: deg(50), cmcForward: deg(20), mcp: deg(45), ip: deg(25) },
        index: { spread: deg(-1), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(1), mcp: deg(0), pip: deg(0), dip: deg(0) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        pinky: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
      };

    case 'I':
      // Pinky straight up, other fingers curled in fist with thumb across front
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(-26), cmcOpposition: deg(60), cmcForward: deg(24), mcp: deg(65), ip: deg(40) },
        index: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        middle: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        pinky: { spread: deg(0), mcp: deg(0), pip: deg(0), dip: deg(0) },
      };

    case 'J':
      // Pinky straight up with swooping hook motion and wrist tilt
      return {
        wrist: { pitch: deg(25), yaw: deg(25), roll: deg(-45) },
        thumb: { cmcSpread: deg(-26), cmcOpposition: deg(60), cmcForward: deg(24), mcp: deg(65), ip: deg(40) },
        index: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        middle: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        pinky: { spread: deg(8), mcp: deg(12), pip: deg(20), dip: deg(15) },
      };

    case 'K':
      // Index straight UP, middle finger forward at 50 deg angle (joints straight), thumb upright between them
      return {
        wrist: { pitch: deg(0), yaw: deg(-10), roll: deg(5) },
        thumb: { cmcSpread: deg(12), cmcOpposition: deg(20), cmcForward: deg(26), mcp: deg(15), ip: deg(10) },
        index: { spread: deg(-4), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(4), mcp: deg(52), pip: deg(5), dip: deg(0) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        pinky: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
      };

    case 'L':
      // Index points straight UP, thumb extended out horizontally at 90 deg forming an L, others curled in fist
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(85), cmcOpposition: deg(0), cmcForward: deg(0), mcp: deg(0), ip: deg(0) },
        index: { spread: deg(0), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        pinky: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
      };

    case 'M':
      // Closed fist with thumb tucked UNDER 3 fingers (index, middle, ring). Tip pokes out between ring & pinky.
      return {
        wrist: { pitch: deg(12), yaw: deg(-5), roll: deg(0) },
        thumb: { cmcSpread: deg(-30), cmcOpposition: deg(65), cmcForward: deg(14), mcp: deg(45), ip: deg(25) },
        index: { spread: deg(-2), mcp: deg(72), pip: deg(95), dip: deg(75) },
        middle: { spread: deg(0), mcp: deg(72), pip: deg(95), dip: deg(75) },
        ring: { spread: deg(2), mcp: deg(72), pip: deg(95), dip: deg(75) },
        pinky: { spread: deg(4), mcp: deg(92), pip: deg(100), dip: deg(85) },
      };

    case 'N':
      // Closed fist with thumb tucked UNDER 2 fingers (index, middle). Thumb tip protrudes between middle and ring.
      return {
        wrist: { pitch: deg(12), yaw: deg(-5), roll: deg(0) },
        thumb: { cmcSpread: deg(-20), cmcOpposition: deg(65), cmcForward: deg(16), mcp: deg(48), ip: deg(25) },
        index: { spread: deg(-2), mcp: deg(72), pip: deg(95), dip: deg(75) },
        middle: { spread: deg(0), mcp: deg(72), pip: deg(95), dip: deg(75) },
        ring: { spread: deg(0), mcp: deg(92), pip: deg(100), dip: deg(85) },
        pinky: { spread: deg(0), mcp: deg(92), pip: deg(100), dip: deg(85) },
      };

    case 'O':
      // All fingertips touch thumb pad, creating an open O circle; turned slightly
      return {
        wrist: { pitch: deg(5), yaw: deg(-25), roll: deg(15) },
        thumb: { cmcSpread: deg(25), cmcOpposition: deg(55), cmcForward: deg(45), mcp: deg(45), ip: deg(35) },
        index: { spread: deg(-2), mcp: deg(62), pip: deg(72), dip: deg(45) },
        middle: { spread: deg(0), mcp: deg(64), pip: deg(74), dip: deg(48) },
        ring: { spread: deg(2), mcp: deg(66), pip: deg(76), dip: deg(50) },
        pinky: { spread: deg(4), mcp: deg(68), pip: deg(78), dip: deg(52) },
      };

    case 'P':
      // Inverted 'K' with wrist angled downward pointing toward ground
      return {
        wrist: { pitch: deg(80), yaw: deg(-15), roll: deg(25) },
        thumb: { cmcSpread: deg(14), cmcOpposition: deg(20), cmcForward: deg(28), mcp: deg(15), ip: deg(10) },
        index: { spread: deg(-4), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(4), mcp: deg(52), pip: deg(5), dip: deg(0) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        pinky: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
      };

    case 'Q':
      // Q: Identical handshape to G, but pointing straight DOWN toward the ground.
      // Index finger and thumb point down parallel to each other with an inch gap; middle, ring, pinky in fist.
      return {
        wrist: { pitch: deg(100), yaw: deg(-40), roll: deg(-10) },
        thumb: { cmcSpread: deg(10), cmcOpposition: deg(15), cmcForward: deg(22), mcp: deg(0), ip: deg(0) },
        index: { spread: deg(0), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
        pinky: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
      };

    case 'R':
      // R: Index and middle fingers extended UP and CROSSED (middle crosses in FRONT of index like good luck).
      // Ring and pinky curled in palm, thumb folded across them. Palm faces forward.
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(-28), cmcOpposition: deg(72), cmcForward: deg(24), mcp: deg(65), ip: deg(45) },
        index: { spread: deg(-6), mcp: deg(0), pip: deg(0), dip: deg(0), cross: deg(-3) },
        middle: { spread: deg(16), mcp: deg(2), pip: deg(2), dip: deg(0), cross: deg(16) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
        pinky: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
      };

    case 'S':
      // Tight fist, thumb wrapped horizontally across the front of fingers (over middle knuckles)
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(-28), cmcOpposition: deg(75), cmcForward: deg(28), mcp: deg(70), ip: deg(50) },
        index: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
        middle: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
        pinky: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
      };

    case 'T':
      // T: Fist with thumb tucked UNDER index finger only; thumb tip pokes out between index and middle knuckles.
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(-12), cmcOpposition: deg(55), cmcForward: deg(32), mcp: deg(22), ip: deg(8) },
        index: { spread: deg(-2), mcp: deg(68), pip: deg(95), dip: deg(72) },
        middle: { spread: deg(2), mcp: deg(92), pip: deg(100), dip: deg(85) },
        ring: { spread: deg(0), mcp: deg(92), pip: deg(100), dip: deg(85) },
        pinky: { spread: deg(0), mcp: deg(92), pip: deg(100), dip: deg(85) },
      };

    case 'U':
      // Index & middle straight up pressed TIGHTLY together (adducted), ring & pinky folded, thumb crossed
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(-25), cmcOpposition: deg(65), cmcForward: deg(22), mcp: deg(60), ip: deg(40) },
        index: { spread: deg(1.5), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(-1.5), mcp: deg(0), pip: deg(0), dip: deg(0) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        pinky: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
      };

    case 'V':
      // V: Peace sign. Index and middle fingers extended straight up and SPREAD WIDE APART into a bold V.
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(-30), cmcOpposition: deg(72), cmcForward: deg(24), mcp: deg(65), ip: deg(45) },
        index: { spread: deg(16), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(-16), mcp: deg(0), pip: deg(0), dip: deg(0) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
        pinky: { spread: deg(0), mcp: deg(90), pip: deg(100), dip: deg(85) },
      };

    case 'W':
      // 3 fingers up spread wide in a W: index, middle, ring; pinky held firmly down by thumb
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(-32), cmcOpposition: deg(75), cmcForward: deg(24), mcp: deg(62), ip: deg(45) },
        index: { spread: deg(-18), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(0), mcp: deg(0), pip: deg(0), dip: deg(0) },
        ring: { spread: deg(18), mcp: deg(0), pip: deg(0), dip: deg(0) },
        pinky: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
      };

    case 'X':
      // Index finger bent into a prominent hook (MCP slightly forward, PIP bent 85 deg), others in fist
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(-18), cmcOpposition: deg(60), cmcForward: deg(22), mcp: deg(55), ip: deg(35) },
        index: { spread: deg(0), mcp: deg(25), pip: deg(85), dip: deg(40) },
        middle: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        pinky: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
      };

    case 'Y':
      // Thumb and pinky extended wide (hang loose / shaka sign), index, middle, ring folded in fist
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(85), cmcOpposition: deg(0), cmcForward: deg(0), mcp: deg(0), ip: deg(0) },
        index: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        middle: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        pinky: { spread: deg(28), mcp: deg(0), pip: deg(0), dip: deg(0) },
      };

    case 'I LOVE YOU':
      // ILY: thumb, index and little finger extended; middle and ring folded
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(85), cmcOpposition: deg(0), cmcForward: deg(0), mcp: deg(0), ip: deg(0) },
        index: { spread: deg(-6), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        ring: { spread: deg(0), mcp: deg(90), pip: deg(95), dip: deg(80) },
        pinky: { spread: deg(28), mcp: deg(0), pip: deg(0), dip: deg(0) },
      };

    case 'HI':
      // Open 5 hand: every finger straight and spread, like a wave
      return {
        wrist: { pitch: deg(0), yaw: deg(0), roll: deg(0) },
        thumb: { cmcSpread: deg(70), cmcOpposition: deg(0), cmcForward: deg(0), mcp: deg(0), ip: deg(0) },
        index: { spread: deg(-12), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(-3), mcp: deg(0), pip: deg(0), dip: deg(0) },
        ring: { spread: deg(6), mcp: deg(0), pip: deg(0), dip: deg(0) },
        pinky: { spread: deg(16), mcp: deg(0), pip: deg(0), dip: deg(0) },
      };

    case 'Z':
      // Z: Index finger extended like a pointer/stylus to trace Z in the air; others in fist.
      return {
        wrist: { pitch: deg(15), yaw: deg(-10), roll: deg(5) },
        thumb: { cmcSpread: deg(-26), cmcOpposition: deg(68), cmcForward: deg(24), mcp: deg(62), ip: deg(42) },
        index: { spread: deg(0), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(0), mcp: deg(92), pip: deg(100), dip: deg(85) },
        ring: { spread: deg(0), mcp: deg(92), pip: deg(100), dip: deg(85) },
        pinky: { spread: deg(0), mcp: deg(92), pip: deg(100), dip: deg(85) },
      };

    default:
      return base;
  }
}

// Convert raw analog flex resistance into natural joint angles when no letter is detected
function getSensorsPose(sensors: SensorReading): HandPose {
  // Mapping logic from the glove sketch: a HIGHER reading means MORE bent
  // (~850 straight, ~900 curved, ~950 curled into a fist — e.g. A, E, S are all ~950).
  const mapSensorToCurl = (val: number, minCurl = 0, maxCurl = 95) => {
    // normalized: <=820 is straight (0), >=960 is fully curled (1)
    const norm = Math.max(0, Math.min(1, (val - 820) / 140));
    const angleDeg = minCurl + norm * (maxCurl - minCurl);
    return deg(angleDeg);
  };

  const thumbBend = mapSensorToCurl(sensors.a, 5, 80);
  const indexBend = mapSensorToCurl(sensors.c, 0, 95);
  const middleBend = mapSensorToCurl(sensors.d, 0, 95);
  const ringBend = mapSensorToCurl(sensors.b, 0, 95);
  const pinkyBend = mapSensorToCurl(sensors.e, 0, 95);

  return {
    wrist: { pitch: 0, yaw: 0, roll: 0 },
    thumb: {
      cmcSpread: deg(30) - thumbBend * 0.7,
      cmcOpposition: deg(15) + thumbBend * 0.6,
      cmcForward: deg(10) + thumbBend * 0.25,
      mcp: thumbBend * 0.8,
      ip: thumbBend * 0.6,
    },
    index: {
      spread: 0,
      mcp: indexBend * 0.9,
      pip: indexBend * 1.0,
      dip: indexBend * 0.7,
    },
    middle: {
      spread: 0,
      mcp: middleBend * 0.9,
      pip: middleBend * 1.0,
      dip: middleBend * 0.7,
    },
    ring: {
      spread: 0,
      mcp: ringBend * 0.9,
      pip: ringBend * 1.0,
      dip: ringBend * 0.7,
    },
    pinky: {
      spread: 0,
      mcp: pinkyBend * 0.9,
      pip: pinkyBend * 1.0,
      dip: pinkyBend * 0.7,
    },
  };
}

export const Hand3DVisualizer: React.FC<Hand3DVisualizerProps> = ({
  sensors,
  detectedLetter,
  targetLetter,
  onLetterSelect,
  showReadings = true,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [autoRotate, setAutoRotate] = useState(false);
  const [manualLetter, setManualLetter] = useState<string | null>(targetLetter || null);
  const [activeLetterDisplay, setActiveLetterDisplay] = useState<string | null>(
    targetLetter || detectedLetter || 'A'
  );
  const [cameraView, setCameraView] = useState<'perspective' | 'front' | 'side' | 'top'>('perspective');

  // Interactive mouse drag orbit controls refs
  const isDraggingRef = useRef(false);
  const previousMousePositionRef = useRef({ x: 0, y: 0 });
  const targetRotationRef = useRef({ x: deg(14), y: deg(-28) });
  const handRotationRef = useRef({ x: deg(14), y: deg(-28) });
  const cameraZoomRef = useRef(4.8);

  // Animation pose interpolation refs
  const initialLetter = targetLetter || detectedLetter || 'A';
  const currentPoseRef = useRef<HandPose>(getLetterPose(initialLetter));
  const targetPoseRef = useRef<HandPose>(getLetterPose(initialLetter));

  // Sync when parent changes targetLetter
  useEffect(() => {
    if (targetLetter) {
      setManualLetter(targetLetter);
    }
  }, [targetLetter]);

  // Update target pose when manualLetter, targetLetter, detectedLetter or sensors change
  useEffect(() => {
    const letterToDisplay = manualLetter || targetLetter || detectedLetter;
    setActiveLetterDisplay(letterToDisplay);
    if (letterToDisplay) {
      targetPoseRef.current = getLetterPose(letterToDisplay);
    } else {
      targetPoseRef.current = getSensorsPose(sensors);
    }
  }, [manualLetter, targetLetter, detectedLetter, sensors]);

  // Handle letter button clicks from the quick ASL carousel
  const handleQuickLetter = (letter: string) => {
    setManualLetter(letter);
    setActiveLetterDisplay(letter);
    targetPoseRef.current = getLetterPose(letter);
    if (onLetterSelect) {
      onLetterSelect(letter);
    }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Scene & Camera Setup
    const scene = new THREE.Scene();
    scene.background = null; // transparent canvas

    const width = container.clientWidth || 400;
    const height = container.clientHeight || 340;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 1000);
    camera.position.set(0, 0.4, 4.8);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // 2. Lighting Setup (Sleek Studio Lighting)
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(4, 8, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.8); // Sky blue rim
    rimLight.position.set(-6, 3, -4);
    scene.add(rimLight);

    const warmFillLight = new THREE.DirectionalLight(0xfef08a, 0.8); // Warm gold fill
    warmFillLight.position.set(2, -4, 4);
    scene.add(warmFillLight);

    // Subtle reflective grid plane beneath the hand
    const gridHelper = new THREE.GridHelper(6, 12, 0x334155, 0x1e293b);
    gridHelper.position.y = -1.6;
    scene.add(gridHelper);

    // 3. Materials
    // Matte dark graphite glove skin with subtle specular shine
    const gloveMaterial = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.25,
    });

    // Metallic joint knuckles
    const jointMaterial = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.2,
      metalness: 0.85,
    });

    // Cyberpunk flex sensor strip material (glowing dorsal ribbons on fingers)
    const flexSensorMaterial = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.7,
    });

    const palmAccentMaterial = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.4,
      metalness: 0.5,
    });

    // 4. Construct Rigged Hand Hierarchy
    const handRoot = new THREE.Group();
    handRoot.position.y = -0.3;
    scene.add(handRoot);

    // Wrist / Forearm cuff
    const wristGroup = new THREE.Group();
    handRoot.add(wristGroup);

    const forearmGeom = new THREE.CylinderGeometry(0.48, 0.54, 0.8, 24);
    const forearmMesh = new THREE.Mesh(forearmGeom, palmAccentMaterial);
    forearmMesh.position.y = -0.9;
    forearmMesh.castShadow = true;
    wristGroup.add(forearmMesh);

    // Wrist band ring
    const wristBandGeom = new THREE.TorusGeometry(0.51, 0.05, 16, 32);
    const wristBandMesh = new THREE.Mesh(wristBandGeom, jointMaterial);
    wristBandMesh.rotation.x = Math.PI / 2;
    wristBandMesh.position.y = -0.52;
    wristGroup.add(wristBandMesh);

    // Palm Body (realistic rounded anatomical shape)
    const palmGroup = new THREE.Group();
    wristGroup.add(palmGroup);

    const palmGeom = new THREE.BoxGeometry(1.05, 1.15, 0.32, 4, 4, 4);
    const palmMesh = new THREE.Mesh(palmGeom, gloveMaterial);
    palmMesh.position.set(0, 0.1, 0);
    palmMesh.castShadow = true;
    palmMesh.receiveShadow = true;
    palmGroup.add(palmMesh);

    // Palm circuit / sensor bus badge
    const palmPlateGeom = new THREE.BoxGeometry(0.65, 0.6, 0.34);
    const palmPlateMesh = new THREE.Mesh(palmPlateGeom, palmAccentMaterial);
    palmPlateMesh.position.set(0, 0.08, 0);
    palmGroup.add(palmPlateMesh);

    // Helper: Create a standard 3-segment finger (MCP, PIP, DIP)
    interface FingerRig {
      mcpGroup: THREE.Group;
      pipGroup: THREE.Group;
      dipGroup: THREE.Group;
    }

    const createFinger = (
      baseX: number,
      baseY: number,
      lengthScale: number,
      radiusScale: number,
      sensorColor: number
    ): FingerRig => {
      // MCP Knuckle
      const mcpGroup = new THREE.Group();
      mcpGroup.position.set(baseX, baseY, 0);
      palmGroup.add(mcpGroup);

      const knuckleGeom = new THREE.SphereGeometry(0.12 * radiusScale, 16, 16);
      const knuckleMesh = new THREE.Mesh(knuckleGeom, jointMaterial);
      knuckleMesh.castShadow = true;
      mcpGroup.add(knuckleMesh);

      // Proximal Phalanx (segment 1)
      const seg1Length = 0.52 * lengthScale;
      const seg1Geom = new THREE.CylinderGeometry(0.09 * radiusScale, 0.11 * radiusScale, seg1Length, 16);
      const seg1Mesh = new THREE.Mesh(seg1Geom, gloveMaterial);
      seg1Mesh.position.y = seg1Length / 2;
      seg1Mesh.castShadow = true;
      mcpGroup.add(seg1Mesh);

      // Flex sensor strip on back of phalanx
      const strip1Geom = new THREE.BoxGeometry(0.04 * radiusScale, seg1Length * 0.9, 0.02);
      const sensorMat = flexSensorMaterial.clone();
      sensorMat.color.setHex(sensorColor);
      sensorMat.emissive.setHex(sensorColor);
      const strip1Mesh = new THREE.Mesh(strip1Geom, sensorMat);
      strip1Mesh.position.set(0, seg1Length / 2, 0.1 * radiusScale);
      mcpGroup.add(strip1Mesh);

      // PIP Joint
      const pipGroup = new THREE.Group();
      pipGroup.position.y = seg1Length;
      mcpGroup.add(pipGroup);

      const pipKnuckleMesh = new THREE.Mesh(new THREE.SphereGeometry(0.1 * radiusScale, 16, 16), jointMaterial);
      pipKnuckleMesh.castShadow = true;
      pipGroup.add(pipKnuckleMesh);

      // Middle Phalanx (segment 2)
      const seg2Length = 0.42 * lengthScale;
      const seg2Geom = new THREE.CylinderGeometry(0.08 * radiusScale, 0.095 * radiusScale, seg2Length, 16);
      const seg2Mesh = new THREE.Mesh(seg2Geom, gloveMaterial);
      seg2Mesh.position.y = seg2Length / 2;
      seg2Mesh.castShadow = true;
      pipGroup.add(seg2Mesh);

      const strip2Mesh = new THREE.Mesh(new THREE.BoxGeometry(0.035 * radiusScale, seg2Length * 0.9, 0.02), sensorMat);
      strip2Mesh.position.set(0, seg2Length / 2, 0.085 * radiusScale);
      pipGroup.add(strip2Mesh);

      // DIP Joint
      const dipGroup = new THREE.Group();
      dipGroup.position.y = seg2Length;
      pipGroup.add(dipGroup);

      const dipKnuckleMesh = new THREE.Mesh(new THREE.SphereGeometry(0.085 * radiusScale, 16, 16), jointMaterial);
      dipKnuckleMesh.castShadow = true;
      dipGroup.add(dipKnuckleMesh);

      // Distal Phalanx & Fingertip (segment 3)
      const seg3Length = 0.32 * lengthScale;
      const seg3Geom = new THREE.CylinderGeometry(0.065 * radiusScale, 0.08 * radiusScale, seg3Length, 16);
      const seg3Mesh = new THREE.Mesh(seg3Geom, gloveMaterial);
      seg3Mesh.position.y = seg3Length / 2;
      seg3Mesh.castShadow = true;
      dipGroup.add(seg3Mesh);

      // Rounded tip
      const tipGeom = new THREE.SphereGeometry(0.07 * radiusScale, 16, 16);
      const tipMesh = new THREE.Mesh(tipGeom, jointMaterial);
      tipMesh.position.y = seg3Length;
      tipMesh.castShadow = true;
      dipGroup.add(tipMesh);

      return { mcpGroup, pipGroup, dipGroup };
    };

    // Construct 4 fingers with anatomic spacing, lengths, and sensor colors
    // Index (A1 / c): Teal
    const indexRig = createFinger(-0.35, 0.65, 1.0, 1.02, 0x0d9488);
    // Middle (A2 / d): Green
    const middleRig = createFinger(-0.11, 0.68, 1.12, 1.04, 0x16a34a);
    // Ring (A3 / b): Amber
    const ringRig = createFinger(0.14, 0.64, 1.02, 0.98, 0xd97706);
    // Pinky (A4 / e): Purple
    const pinkyRig = createFinger(0.38, 0.58, 0.82, 0.88, 0x9333ea);

    // Thumb Rig (A0 / a): Blue / Sky - anatomical opposed placement
    const thumbCmcGroup = new THREE.Group();
    thumbCmcGroup.rotation.order = 'YXZ';
    thumbCmcGroup.position.set(-0.52, -0.05, 0.05);
    palmGroup.add(thumbCmcGroup);

    const thumbMcpGroup = new THREE.Group();
    const thumbMetacarpalLen = 0.38;
    const thumbMetaMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, thumbMetacarpalLen, 16),
      gloveMaterial
    );
    thumbMetaMesh.position.y = thumbMetacarpalLen / 2;
    thumbMetaMesh.castShadow = true;
    thumbCmcGroup.add(thumbMetaMesh);

    thumbMcpGroup.position.y = thumbMetacarpalLen;
    thumbCmcGroup.add(thumbMcpGroup);

    const thumbKnuckle = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 16), jointMaterial);
    thumbMcpGroup.add(thumbKnuckle);

    const thumbProximalLen = 0.44;
    const thumbProxMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, thumbProximalLen, 16),
      gloveMaterial
    );
    thumbProxMesh.position.y = thumbProximalLen / 2;
    thumbProxMesh.castShadow = true;
    thumbMcpGroup.add(thumbProxMesh);

    // Thumb flex sensor strip
    const thumbSensorMat = flexSensorMaterial.clone();
    thumbSensorMat.color.setHex(0x0284c7);
    thumbSensorMat.emissive.setHex(0x0284c7);
    const thumbStrip = new THREE.Mesh(new THREE.BoxGeometry(0.045, thumbProximalLen * 0.9, 0.02), thumbSensorMat);
    thumbStrip.position.set(0, thumbProximalLen / 2, 0.11);
    thumbMcpGroup.add(thumbStrip);

    // Thumb IP joint
    const thumbIpGroup = new THREE.Group();
    thumbIpGroup.position.y = thumbProximalLen;
    thumbMcpGroup.add(thumbIpGroup);

    const thumbDistalLen = 0.35;
    const thumbDistMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, thumbDistalLen, 16),
      gloveMaterial
    );
    thumbDistMesh.position.y = thumbDistalLen / 2;
    thumbDistMesh.castShadow = true;
    thumbIpGroup.add(thumbDistMesh);

    const thumbTip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), jointMaterial);
    thumbTip.position.y = thumbDistalLen;
    thumbTip.castShadow = true;
    thumbIpGroup.add(thumbTip);

    // 5. Mouse Interaction / Orbit controls
    const onMouseDown = (e: MouseEvent) => {
      isDraggingRef.current = true;
      previousMousePositionRef.current = { x: e.clientX, y: e.clientY };
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const deltaX = e.clientX - previousMousePositionRef.current.x;
      const deltaY = e.clientY - previousMousePositionRef.current.y;

      targetRotationRef.current.y += deltaX * 0.01;
      targetRotationRef.current.x = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, targetRotationRef.current.x + deltaY * 0.01));

      previousMousePositionRef.current = { x: e.clientX, y: e.clientY };
    };

    const onMouseUp = () => {
      isDraggingRef.current = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraZoomRef.current = Math.max(2.5, Math.min(7.5, cameraZoomRef.current + e.deltaY * 0.003));
    };

    // Touch support for mobile devices
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        isDraggingRef.current = true;
        previousMousePositionRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!isDraggingRef.current || e.touches.length !== 1) return;
      const deltaX = e.touches[0].clientX - previousMousePositionRef.current.x;
      const deltaY = e.touches[0].clientY - previousMousePositionRef.current.y;

      targetRotationRef.current.y += deltaX * 0.01;
      targetRotationRef.current.x = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, targetRotationRef.current.x + deltaY * 0.01));

      previousMousePositionRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };

    const onTouchEnd = () => {
      isDraggingRef.current = false;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    domEl.addEventListener('touchstart', onTouchStart, { passive: true });
    domEl.addEventListener('touchmove', onTouchMove, { passive: true });
    domEl.addEventListener('touchend', onTouchEnd);

    // 6. Smooth Lerp Animation Loop
    let animationFrameId: number;

    const lerp = (start: number, end: number, factor: number) => start + (end - start) * factor;

    const lerpPose = (cur: HandPose, tgt: HandPose, f: number) => {
      // Wrist
      cur.wrist.pitch = lerp(cur.wrist.pitch, tgt.wrist.pitch, f);
      cur.wrist.yaw = lerp(cur.wrist.yaw, tgt.wrist.yaw, f);
      cur.wrist.roll = lerp(cur.wrist.roll, tgt.wrist.roll, f);

      // Thumb
      cur.thumb.cmcSpread = lerp(cur.thumb.cmcSpread, tgt.thumb.cmcSpread, f);
      cur.thumb.cmcOpposition = lerp(cur.thumb.cmcOpposition, tgt.thumb.cmcOpposition, f);
      cur.thumb.cmcForward = lerp(cur.thumb.cmcForward || 0, tgt.thumb.cmcForward || 0, f);
      cur.thumb.mcp = lerp(cur.thumb.mcp, tgt.thumb.mcp, f);
      cur.thumb.ip = lerp(cur.thumb.ip, tgt.thumb.ip, f);

      // Index
      cur.index.spread = lerp(cur.index.spread, tgt.index.spread, f);
      cur.index.mcp = lerp(cur.index.mcp, tgt.index.mcp, f);
      cur.index.pip = lerp(cur.index.pip, tgt.index.pip, f);
      cur.index.dip = lerp(cur.index.dip, tgt.index.dip, f);
      cur.index.cross = lerp(cur.index.cross || 0, tgt.index.cross || 0, f);

      // Middle
      cur.middle.spread = lerp(cur.middle.spread, tgt.middle.spread, f);
      cur.middle.mcp = lerp(cur.middle.mcp, tgt.middle.mcp, f);
      cur.middle.pip = lerp(cur.middle.pip, tgt.middle.pip, f);
      cur.middle.dip = lerp(cur.middle.dip, tgt.middle.dip, f);
      cur.middle.cross = lerp(cur.middle.cross || 0, tgt.middle.cross || 0, f);

      // Ring
      cur.ring.spread = lerp(cur.ring.spread, tgt.ring.spread, f);
      cur.ring.mcp = lerp(cur.ring.mcp, tgt.ring.mcp, f);
      cur.ring.pip = lerp(cur.ring.pip, tgt.ring.pip, f);
      cur.ring.dip = lerp(cur.ring.dip, tgt.ring.dip, f);

      // Pinky
      cur.pinky.spread = lerp(cur.pinky.spread, tgt.pinky.spread, f);
      cur.pinky.mcp = lerp(cur.pinky.mcp, tgt.pinky.mcp, f);
      cur.pinky.pip = lerp(cur.pinky.pip, tgt.pinky.pip, f);
      cur.pinky.dip = lerp(cur.pinky.dip, tgt.pinky.dip, f);
    };

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      // Auto-orbit camera or smooth manual rotation
      if (autoRotate && !isDraggingRef.current) {
        targetRotationRef.current.y += 0.008;
      }

      // Smooth rotation interpolation toward target view angle
      handRotationRef.current.x += (targetRotationRef.current.x - handRotationRef.current.x) * 0.14;
      handRotationRef.current.y += (targetRotationRef.current.y - handRotationRef.current.y) * 0.14;

      // Smooth camera zoom
      camera.position.z += (cameraZoomRef.current - camera.position.z) * 0.1;

      // Smooth joint interpolation (0.15 = quick, natural fingerspelling transition)
      lerpPose(currentPoseRef.current, targetPoseRef.current, 0.16);
      const pose = currentPoseRef.current;

      // Apply root orbit rotation
      handRoot.rotation.x = handRotationRef.current.x;
      handRoot.rotation.y = handRotationRef.current.y;

      // Apply wrist orientation
      wristGroup.rotation.x = pose.wrist.pitch;
      wristGroup.rotation.y = pose.wrist.yaw;
      // No sideways roll: the hand always stays upright on screen.
      wristGroup.rotation.z = 0;

      // Apply thumb kinematics
      thumbCmcGroup.rotation.x = pose.thumb.cmcForward || 0;
      thumbCmcGroup.rotation.y = -pose.thumb.cmcOpposition;
      thumbCmcGroup.rotation.z = pose.thumb.cmcSpread;

      thumbMcpGroup.rotation.x = -pose.thumb.mcp;
      thumbIpGroup.rotation.x = -pose.thumb.ip;

      // Apply Index Finger Kinematics
      indexRig.mcpGroup.rotation.z = pose.index.spread;
      indexRig.mcpGroup.rotation.x = -pose.index.mcp;
      indexRig.pipGroup.rotation.x = -pose.index.pip;
      indexRig.dipGroup.rotation.x = -pose.index.dip;

      // Apply Middle Finger Kinematics
      middleRig.mcpGroup.rotation.z = pose.middle.spread;
      middleRig.mcpGroup.rotation.x = -pose.middle.mcp;
      middleRig.pipGroup.rotation.x = -pose.middle.pip;
      middleRig.dipGroup.rotation.x = -pose.middle.dip;
      middleRig.mcpGroup.position.x = pose.middle.cross ? -0.15 : -0.11;
      middleRig.mcpGroup.position.z = pose.middle.cross ? 0.12 : 0;

      // Apply Ring Finger Kinematics
      ringRig.mcpGroup.rotation.z = pose.ring.spread;
      ringRig.mcpGroup.rotation.x = -pose.ring.mcp;
      ringRig.pipGroup.rotation.x = -pose.ring.pip;
      ringRig.dipGroup.rotation.x = -pose.ring.dip;

      // Apply Pinky Finger Kinematics
      pinkyRig.mcpGroup.rotation.z = pose.pinky.spread;
      pinkyRig.mcpGroup.rotation.x = -pose.pinky.mcp;
      pinkyRig.pipGroup.rotation.x = -pose.pinky.pip;
      pinkyRig.dipGroup.rotation.x = -pose.pinky.dip;

      // Dynamic air-trace for letter Z
      if (activeLetterDisplay === 'Z') {
        const t = (performance.now() * 0.0016) % 3;
        let zX = 0;
        let zY = 0;
        if (t < 0.9) {
          zX = -0.18 + (t / 0.9) * 0.36;
          zY = 0.12;
        } else if (t < 1.9) {
          const p = (t - 0.9) / 1.0;
          zX = 0.18 - p * 0.36;
          zY = 0.12 - p * 0.24;
        } else {
          const p = (t - 1.9) / 1.1;
          zX = -0.18 + p * 0.36;
          zY = -0.12;
        }
        wristGroup.position.x = zX;
        wristGroup.position.y = -0.6 + zY;
      } else {
        wristGroup.position.x = 0;
        wristGroup.position.y = -0.6;
      }

      renderer.render(scene, camera);
    };

    animate();

    // 7. Resize Observer
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: w, height: h } = entry.contentRect;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    resizeObserver.observe(container);

    // Cleanup
    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();

      domEl.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      domEl.removeEventListener('wheel', onWheel);

      domEl.removeEventListener('touchstart', onTouchStart);
      domEl.removeEventListener('touchmove', onTouchMove);
      domEl.removeEventListener('touchend', onTouchEnd);

      if (container.contains(domEl)) {
        container.removeChild(domEl);
      }
      renderer.dispose();
    };
  }, [autoRotate]);

  // Sets both the current and the target angle; setting only the current one let the
  // animation loop pull the hand straight back to the old (tilted) drag angle.
  const setRotation = (x: number, y: number) => {
    targetRotationRef.current = { x, y };
    handRotationRef.current = { x, y };
  };

  const resetCamera = () => {
    setRotation(deg(12), deg(-25));
    cameraZoomRef.current = 4.8;
  };

  const setViewAngle = (view: 'perspective' | 'front' | 'side' | 'top') => {
    setCameraView(view);
    if (view === 'perspective') {
      setRotation(deg(12), deg(-25));
    } else if (view === 'front') {
      setRotation(0, 0);
    } else if (view === 'side') {
      setRotation(0, Math.PI / 2);
    } else if (view === 'top') {
      setRotation(-Math.PI / 2 + deg(15), 0);
    }
  };

  // Find descriptive text for active letter
  const activeLetterObj = ASL_RULES.find(
    (r) => r.letter.toLowerCase() === (activeLetterDisplay || '').toLowerCase()
  );

  const lettersAlphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

  // Finger flex bar percentages
  const getPct = (val: number) => Math.min(100, Math.max(0, Math.round((val / 1023) * 100)));

  return (
    <div className="panel-dark flex flex-col overflow-hidden">
      {/* 3D Model Header */}
      <div className="panel-head px-5 pt-4 !pb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="panel-icon" aria-hidden="true">
            <Compass />
          </div>
          <div>
            <h3 className="panel-title">3D ASL Kinematic Glove</h3>
            <p className="panel-sub">
              Drag to rotate in 3D • Scroll to zoom • Real-time finger transition
            </p>
          </div>
        </div>

        {/* Action toolbar */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setAutoRotate(!autoRotate)}
            className={`p-1.5 rounded-xl text-xs font-medium border transition-colors ${
              autoRotate
                ? 'bg-signal-600/20 text-signal-300 border-signal-500/50'
                : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 border-slate-700'
            }`}
            title={autoRotate ? 'Pause 3D rotation' : 'Auto-rotate 3D hand'}
          >
            {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={resetCamera}
            className="p-1.5 rounded-xl text-xs font-medium bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white border border-slate-700 transition-colors"
            title="Reset 3D camera angle"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 3D WebGL Canvas Viewport */}
      <div className="relative w-full h-[320px] bg-radial from-slate-800/60 via-slate-900 to-slate-950 overflow-hidden cursor-grab active:cursor-grabbing">
        {/* Three.js Mount Container */}
        <div ref={mountRef} className="w-full h-full" />

        {/* Floating Active Letter Holographic Badge */}
        <div className="absolute top-3.5 left-4 pointer-events-none">
          {activeLetterDisplay ? (
            <div className="bg-slate-950/80 backdrop-blur-md border border-signal-500/40 rounded-2xl p-3 shadow-lg flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-signal-500/20 border border-signal-400/40 flex items-center justify-center font-extrabold text-2xl text-signal-300">
                {activeLetterDisplay.toUpperCase()}
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-signal-400 tracking-wider">
                  Target ASL Pose
                </div>
                <div className="text-xs font-semibold text-slate-200 line-clamp-1 max-w-[180px]">
                  {activeLetterObj?.description || 'ASL Fingerspelling'}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-950/80 backdrop-blur-md border border-slate-800 rounded-2xl px-3 py-2 text-xs text-slate-400">
              Analog Sensor Mode (No Discrete Match)
            </div>
          )}
        </div>

        {/* View Preset Angle Switcher */}
        <div className="absolute bottom-3 right-3 flex items-center gap-1 bg-slate-950/70 backdrop-blur-md p-1 rounded-xl border border-slate-800 text-[10px]">
          {(['perspective', 'front', 'side', 'top'] as const).map((view) => (
            <button
              key={view}
              onClick={() => setViewAngle(view)}
              className={`px-2 py-1 rounded-lg capitalize font-medium transition-colors ${
                cameraView === view
                  ? 'bg-signal-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {view}
            </button>
          ))}
        </div>

        {/* Rotation Hint */}
        <div className="absolute bottom-3 left-4 text-[10px] text-slate-500 pointer-events-none flex items-center gap-1">
          <span>Click &amp; drag 3D glove to inspect finger flexion</span>
        </div>
      </div>

      {/* Interactive ASL Letter Selector Ribbon to trigger animated transitions */}
      <div className="px-4 py-2.5 bg-slate-950/90 border-t border-slate-800/80">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-signal-400" />
            Morph to ASL Letter Pose:
          </span>
          <span className="text-[10px] text-slate-500">
            Click any letter to smoothly transition the 3D fingers
          </span>
        </div>
        <div className="flex gap-1 overflow-x-auto pb-1.5 pt-0.5 scrollbar-thin">
          {lettersAlphabet.map((char) => {
            const isCurrent =
              activeLetterDisplay?.toUpperCase() === char;
            return (
              <button
                key={char}
                onClick={() => handleQuickLetter(char)}
                className={`min-w-[28px] h-7 px-1 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  isCurrent
                    ? 'bg-signal-500 text-white ring-2 ring-signal-400 shadow-md scale-105'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700/60'
                }`}
              >
                {char}
              </button>
            );
          })}
        </div>
      </div>

      {/* Hardware Telemetry Bar (A0–A4 flex pins) */}
      {showReadings && <div className="grid grid-cols-5 gap-2 p-3 bg-slate-950 border-t border-slate-800/80 text-center">
        {[
          { id: 'thumb', name: 'Thumb', pin: 'A0', var: 'a', val: sensors.a, color: '#38bdf8' },
          { id: 'index', name: 'Index', pin: 'A1', var: 'c', val: sensors.c, color: '#2dd4bf' },
          { id: 'middle', name: 'Middle', pin: 'A2', var: 'd', val: sensors.d, color: '#4ade80' },
          { id: 'ring', name: 'Ring', pin: 'A3', var: 'b', val: sensors.b, color: '#fbbf24' },
          { id: 'pinky', name: 'Pinky', pin: 'A4', var: 'e', val: sensors.e, color: '#c084fc' },
        ].map((f) => {
          const zone = zoneName(f.val);
          const isHigh = zone !== 'Straight';
          return (
            <div key={f.id} className="bg-slate-900/80 rounded-xl p-1.5 border border-slate-800">
              <div className="text-[10px] font-bold text-slate-300 truncate">
                {f.name} <span className="text-slate-500">({f.pin})</span>
              </div>
              <div className="my-1 h-1 w-full bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="bar-glide h-full rounded-full"
                  style={{
                    width: `${getPct(f.val)}%`,
                    backgroundColor: f.color,
                  }}
                />
              </div>
              <div className="font-mono text-[11px] font-semibold text-white"><AnimatedNumber value={f.val} /></div>
              <div className={`text-[9px] ${isHigh ? 'text-emerald-400' : 'text-slate-500'}`}>
                {zone}
              </div>
            </div>
          );
        })}
      </div>}
    </div>
  );
};
