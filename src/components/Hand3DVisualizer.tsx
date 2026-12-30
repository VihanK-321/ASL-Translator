import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { markLoad } from '../utils/loadTiming.ts';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { SensorReading } from '../types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { ASL_RULES, zoneName } from '../utils/aslRules.ts';
import {
  AVATAR_SIGNS,
  AvatarSign,
  SIGN_EASE_IN,
  SIGN_EASE_OUT,
  V3 as SignV3,
  FaceExpression,
  LETTER_AIMS,
  onAvatarMood,
  onAvatarSign,
  onPrepareSigns,
  onSentenceStep,
  playAvatarSign,
  SPELL,
  type HandKey,
  type SignKey,
} from '../utils/avatarSigns.ts';
import { settleArm, handFromJoints, jointsOf, poseArm, type ArmBuild, type ArmPose } from '../utils/armPose.ts';
import { FITTED_SHAPES } from '../utils/avatarHandShapes.ts';
import {
  closeGap,
  separateHands,
  smoothPath,
  FINGER_RADII,
  FOREARM_RADIUS,
  PALM_RADIUS,
  TIP_LENGTHS,
  type Capsule,
  type Vec,
} from '../utils/handContact.ts';
import { bodyMotion, Follow, type HandAt } from '../utils/bodyMotion.ts';
import { between, passingVelocity, startOverlap, type Vec3 } from '../utils/signMotion.ts';
import { motionReduced } from '../utils/a11y.ts';
import {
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
  /** A taller view, where the avatar is the main part of the page (Sign to Speech) */
  large?: boolean;
  /** Goes up with every letter added; a new letter ends the resting pose after a whole sign. */
  letterTick?: number;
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

// A hand shape, with its thumb and closed fingers fitted to the avatar's own hand
/** False for a sign the user recorded and named: its hand shape is only known from the glove. */
const hasDrawnPose = (name: string) => name.length === 1 || /^(i love you|hi)$/i.test(name);

function getLetterPose(letter: string): HandPose {
  const pose = drawnLetterPose(letter);
  const fit = FITTED_SHAPES[letter.toUpperCase()];
  if (!fit) return pose;
  const [cmcSpread, cmcOpposition, cmcForward, mcp, ip] = fit.thumb.map(deg);
  const bend = (f: FingerPose, to?: number[]): FingerPose =>
    to ? { ...f, mcp: deg(to[0]), pip: deg(to[1]), dip: deg(to[2]) } : f;
  return {
    ...pose,
    thumb: { cmcSpread, cmcOpposition, cmcForward, mcp, ip },
    index: bend(pose.index, fit.index),
    middle: bend(pose.middle, fit.middle),
    ring: bend(pose.ring, fit.ring),
    pinky: bend(pose.pinky, fit.pinky),
  };
}

// The joint angles of each letter and hand shape as first drawn
function drawnLetterPose(letter: string): HandPose {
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
        index: { spread: deg(-2), mcp: deg(40), pip: deg(70), dip: deg(45) },
        middle: { spread: deg(0), mcp: deg(42), pip: deg(72), dip: deg(46) },
        ring: { spread: deg(2), mcp: deg(44), pip: deg(74), dip: deg(48) },
        pinky: { spread: deg(4), mcp: deg(46), pip: deg(76), dip: deg(50) },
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
        index: { spread: deg(5), mcp: deg(0), pip: deg(0), dip: deg(0), cross: deg(-3) },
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
        // + spread is toward the little finger, so the index leans the other way
        index: { spread: deg(-13), mcp: deg(0), pip: deg(0), dip: deg(0) },
        middle: { spread: deg(11), mcp: deg(0), pip: deg(0), dip: deg(0) },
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

    // A relaxed hand hanging at rest: fingers gently curled
    case 'REST': {
      const f = (spread: number, k: number) => ({ spread: deg(spread), mcp: deg(18 + k), pip: deg(22 + k), dip: deg(12) });
      return {
        wrist: { pitch: 0, yaw: 0, roll: 0 },
        thumb: { cmcSpread: deg(15), cmcOpposition: deg(20), cmcForward: deg(10), mcp: deg(12), ip: deg(10) },
        index: f(-2, 0),
        middle: f(0, 4),
        ring: f(2, 8),
        pinky: f(4, 12),
      };
    }

    // Hand shapes used inside whole signs (see utils/avatarSigns.ts)
    case 'FLAT':
    case 'BENT': {
      const bent = l === 'BENT';
      const f = (spread: number) => ({ spread: deg(spread), mcp: deg(bent ? 80 : 0), pip: deg(bent ? 5 : 0), dip: 0 });
      return {
        wrist: { pitch: 0, yaw: 0, roll: 0 },
        thumb: { cmcSpread: deg(12), cmcOpposition: deg(10), cmcForward: deg(8), mcp: deg(8), ip: deg(5) },
        index: f(-1),
        middle: f(0),
        ring: f(1),
        pinky: f(2),
      };
    }
    case 'POINT':
      return {
        wrist: { pitch: 0, yaw: 0, roll: 0 },
        thumb: { cmcSpread: deg(-18), cmcOpposition: deg(60), cmcForward: deg(22), mcp: deg(55), ip: deg(35) },
        index: { spread: 0, mcp: 0, pip: 0, dip: 0 },
        middle: { spread: 0, mcp: deg(90), pip: deg(100), dip: deg(80) },
        ring: { spread: 0, mcp: deg(90), pip: deg(100), dip: deg(80) },
        pinky: { spread: 0, mcp: deg(90), pip: deg(100), dip: deg(80) },
      };
    case 'CLAW': {
      // Every finger spread and hooked
      const f = (spread: number) => ({ spread: deg(spread), mcp: deg(22), pip: deg(58), dip: deg(35) });
      return {
        wrist: { pitch: 0, yaw: 0, roll: 0 },
        thumb: { cmcSpread: deg(50), cmcOpposition: deg(20), cmcForward: deg(15), mcp: deg(20), ip: deg(30) },
        index: f(-10),
        middle: f(-3),
        ring: f(5),
        pinky: f(14),
      };
    }
    case 'BENT_V': {
      const v = getLetterPose('V');
      return { ...v, index: { ...v.index, mcp: deg(12), pip: deg(82), dip: deg(45) }, middle: { ...v.middle, mcp: deg(12), pip: deg(82), dip: deg(45) } };
    }
    case 'MIDDLE': {
      // Open hand with the middle finger bent forward
      const o = getLetterPose('HI');
      return { ...o, middle: { ...o.middle, mcp: deg(58), pip: deg(12), dip: deg(5) } };
    }
    case 'MIDDLE_SHUT': {
      // The middle finger closed onto the thumb
      const o = getLetterPose('HI');
      return {
        ...o,
        thumb: { cmcSpread: deg(5), cmcOpposition: deg(55), cmcForward: deg(35), mcp: deg(15), ip: deg(10) },
        middle: { ...o.middle, mcp: deg(60), pip: deg(38), dip: deg(15) },
      };
    }
    case 'FLAT_O': {
      // Straight fingers closed onto the thumb
      const f = (spread: number) => ({ spread: deg(spread), mcp: deg(60), pip: deg(25), dip: deg(10) });
      return {
        wrist: { pitch: 0, yaw: 0, roll: 0 },
        thumb: { cmcSpread: deg(5), cmcOpposition: deg(55), cmcForward: deg(35), mcp: deg(15), ip: deg(10) },
        index: f(-1),
        middle: f(0),
        ring: f(1),
        pinky: f(2),
      };
    }
    case 'PINCH': {
      // Thumb and index closed, the rest folded
      const p = getLetterPose('POINT');
      return {
        ...p,
        thumb: { cmcSpread: deg(5), cmcOpposition: deg(45), cmcForward: deg(35), mcp: deg(12), ip: deg(8) },
        index: { spread: 0, mcp: deg(58), pip: deg(28), dip: deg(10) },
      };
    }
    case 'FOUR':
      return { ...getLetterPose('HI'), thumb: getLetterPose('B').thumb };
    // Number shapes (see utils/numberSigns.ts)
    case 'THREE':
    case 'THREE_BENT':
    case 'THREE_MID': {
      // Thumb, index and middle out; bent at the knuckles for 13, the middle alone for 23
      const o = getLetterPose('HI');
      const v = getLetterPose('V');
      const bend = deg(60);
      return {
        ...v,
        thumb: o.thumb,
        index: { ...v.index, mcp: l === 'THREE_BENT' ? bend : 0 },
        middle: { ...v.middle, mcp: l === 'THREE' ? 0 : bend },
      };
    }
    case 'TEN':
      // Thumbs-up fist
      return { ...getLetterPose('A'), thumb: getLetterPose('HI').thumb };
    case 'FOUR_BENT':
    case 'FIVE_BENT': {
      const o = getLetterPose(l === 'FOUR_BENT' ? 'FOUR' : 'HI');
      const f = (j: typeof o.index) => ({ ...j, mcp: deg(60) });
      return { ...o, index: f(o.index), middle: f(o.middle), ring: f(o.ring), pinky: f(o.pinky) };
    }
    case 'SEVEN': {
      // The ring finger closed onto the thumb
      const o = getLetterPose('HI');
      return {
        ...o,
        thumb: { cmcSpread: deg(-5), cmcOpposition: deg(68), cmcForward: deg(32), mcp: deg(24), ip: deg(14) },
        ring: { ...o.ring, mcp: deg(62), pip: deg(42), dip: deg(18) },
      };
    }
    case 'HOOK_L': {
      const o = getLetterPose('L');
      return { ...o, index: { ...o.index, mcp: deg(12), pip: deg(55), dip: deg(30) } };
    }
    case 'OPEN':
      return getLetterPose('HI');
    case 'ILY':
      return getLetterPose('I LOVE YOU');
    case 'NO_OPEN':
    case 'NO_CLOSED': {
      const shut = l === 'NO_CLOSED';
      const f = { spread: 0, mcp: deg(shut ? 55 : 0), pip: deg(shut ? 25 : 0), dip: deg(shut ? 10 : 0) };
      return {
        wrist: { pitch: 0, yaw: 0, roll: 0 },
        thumb: shut
          ? { cmcSpread: deg(5), cmcOpposition: deg(55), cmcForward: deg(35), mcp: deg(15), ip: deg(10) }
          : { cmcSpread: deg(55), cmcOpposition: deg(10), cmcForward: deg(10), mcp: 0, ip: 0 },
        index: { ...f },
        middle: { ...f },
        ring: { spread: 0, mcp: deg(90), pip: deg(100), dip: deg(80) },
        pinky: { spread: 0, mcp: deg(90), pip: deg(100), dip: deg(80) },
      };
    }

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

// The camera faces the avatar, centred, far enough back for the whole signing space. While he signs
// it moves in as close as that sign allows, and it moves back once he has finished.
// On narrow panels it sits further back, so a hand out to the side (fingerspelling) isn't cut off.
const CAMERA_Y = 0;
const cameraDistance = (aspect: number) => Math.max(13.8, 13.8 / aspect);
const CAMERA_FOV = 38;
/** Seconds the close-up lasts after the last sign or letter, so it doesn't pump in and out between words. */
const CLOSE_UP_HOLD = 2.6;

// Michelle's pose: arm angles (degrees, added to her T-pose) and which local axis bends each finger joint
// Load the avatar model once and keep it for the whole visit
let avatarSource: THREE.Object3D | null = null;
let avatarPromise: Promise<THREE.Object3D> | null = null;
const loadAvatar = () => {
  if (!avatarPromise) {
    // The avatar file is compressed (meshopt geometry, WebP textures) to load quickly
    markLoad('App code running');
    avatarPromise = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/avatar.glb').then((gltf) => {
      markLoad('Avatar file unpacked');
      gltf.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        // Matte finish: no shine or reflections on her skin, clothes or glasses
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats as THREE.MeshStandardMaterial[]) {
          if ('metalness' in m) m.metalness = 0;
          if ('roughness' in m) m.roughness = 1;
          m.metalnessMap = null;
          m.roughnessMap = null;
          m.envMap = null;
          m.needsUpdate = true;
        }
      });
      avatarSource = gltf.scene;
      return gltf.scene;
    });
    avatarPromise.catch(() => {
      avatarPromise = null; // try again next time
    });
  }
  return avatarPromise;
};
// One graphics context for the whole visit. Making a new one each time the avatar box appeared
// threw away the prepared shaders, textures and face shapes, and redoing them took seconds.
let sharedRenderer: THREE.WebGLRenderer | null = null;
const getRenderer = () => {
  if (!sharedRenderer) {
    sharedRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    // 1.5 looks the same at this size and draws about half the pixels of 2 on sharp screens
    sharedRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    sharedRenderer.shadowMap.enabled = true;
    sharedRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  return sharedRenderer;
};
let stagesMounted = 0;

// Studio lighting, shared by the stage and the warm-up so their shaders match
const addStageLights = (scene: THREE.Scene) => {
  scene.add(new THREE.AmbientLight(0xffffff, 1.2));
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
};

// Draw the avatar once, off screen, while the sign-in screen is up, so the graphics card has
// everything ready (shaders, textures, face shapes) by the time the avatar box opens.
// Only then: if you're already signed in, the avatar box prepares him itself, and doing it twice
// held up the rest of the app (sign-in included) for seconds.
let warmUpWanted = false;
let warmUpStarted = false;
const warmUpAvatar = async (source: THREE.Object3D) => {
  if (warmUpStarted || !warmUpWanted || stagesMounted > 0) return;
  if (typeof document !== 'undefined' && document.hidden) return; // a hidden tab runs it very slowly
  warmUpStarted = true;
  const renderer = getRenderer();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffffff);
  addStageLights(scene);
  const model = cloneSkinned(source);
  scene.add(model);
  const box = new THREE.Box3().setFromObject(model);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 1000);
  const c = box.getCenter(new THREE.Vector3());
  camera.position.set(c.x, c.y, c.z + (box.max.y - box.min.y) * 2);
  camera.lookAt(c);
  renderer.setSize(64, 64, false);
  try {
    await renderer.compileAsync(scene, camera);
  } catch {}
  if (stagesMounted > 0) return;
  renderer.render(scene, camera);
  markLoad('Avatar prepared in the background');
};

/** Called while the sign-in screen is showing: a good time to get the avatar ready. */
export function prepareAvatarWhileSigningIn(): void {
  warmUpWanted = true;
  loadAvatar().then(
    (src) => setTimeout(() => warmUpAvatar(src), 0),
    () => {}
  );
}

// Start downloading as soon as the app opens
if (typeof window !== 'undefined') loadAvatar().catch(() => {});
const AVATAR_CFG = {
  height: 13.7,
  headY: 0.6,
  offsetX: 0,
  arm: [50, 0, -35],
  fore: [-135, 90, 0],
  hand: [0, -12, 0],
  lArm: [75, 0, 0],
  lFore: [0, 0, 0],
};

export const Hand3DVisualizer: React.FC<Hand3DVisualizerProps> = ({
  sensors,
  detectedLetter,
  targetLetter,
  onLetterSelect,
  showReadings = true,
  letterTick = 0,
  large = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [manualLetter, setManualLetter] = useState<string | null>(targetLetter || null);
  const [activeLetterDisplay, setActiveLetterDisplay] = useState<string | null>(
    targetLetter || detectedLetter || 'A'
  );
  // The whole sign she is making right now ("THANK YOU"), if any
  const [signingLabel, setSigningLabel] = useState<string | null>(null);
  // False until her model is on screen (shows a "Loading the avatar" note)
  const [avatarShown, setAvatarShown] = useState(() => avatarSource !== null);

  // The letter shown now, for the 3D scene (some letters turn her whole hand)
  const shownLetterRef = useRef<string | null>(null);
  useEffect(() => {
    shownLetterRef.current = activeLetterDisplay ? activeLetterDisplay.toUpperCase() : null;
  }, [activeLetterDisplay]);

  // J and Z are letters that move: she traces them in the air
  useEffect(() => {
    if (activeLetterDisplay === 'J') playAvatarSign(AVATAR_SIGNS['letter-j']);
    if (activeLetterDisplay === 'Z') playAvatarSign(AVATAR_SIGNS['letter-z']);
  }, [activeLetterDisplay]);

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
    if (letterToDisplay && hasDrawnPose(letterToDisplay)) {
      targetPoseRef.current = getLetterPose(letterToDisplay);
    } else {
      targetPoseRef.current = getSensorsPose(sensors);
    }
  }, [manualLetter, targetLetter, detectedLetter, sensors]);

  // After a whole sign (a word), the hands go to rest instead of jumping back to the last letter
  // shown; the next letter brings the fingerspelling hand back.
  const restRef = useRef({ on: false, since: 0 });
  const [resting, setResting] = useState(false);
  const endRest = () => {
    restRef.current.on = false;
    setResting(false);
  };
  useEffect(() => {
    // A letter added along with the sign itself (a picked phrase) doesn't end the rest
    if (restRef.current.on && performance.now() - restRef.current.since > 400) endRest();
  }, [letterTick]);

  // When he last signed a letter: the close-up follows letters as well as whole signs
  const letterAtRef = useRef(-Infinity);
  const seenTickRef = useRef(letterTick);
  useEffect(() => {
    if (letterTick > seenTickRef.current) letterAtRef.current = performance.now() / 1000;
    seenTickRef.current = letterTick;
  }, [letterTick]);

  // Handle letter button clicks from the quick ASL carousel
  const handleQuickLetter = (letter: string) => {
    endRest();
    letterAtRef.current = performance.now() / 1000;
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
    scene.background = new THREE.Color(0xffffff); // white stage

    const width = container.clientWidth || 400;
    const height = container.clientHeight || 340;

    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, width / height, 0.1, 1000);
    camera.position.set(0, CAMERA_Y, cameraDistance(width / height));

    stagesMounted++;
    const renderer = getRenderer();
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    // 2. Lighting Setup (Sleek Studio Lighting)
    addStageLights(scene);

    // 3. Materials
    // The signing avatar's skin (the hand reuses the original rig, so every letter shape is unchanged)
    const SKIN = 0xd9a07c;
    const gloveMaterial = new THREE.MeshStandardMaterial({
      color: SKIN,
      roughness: 0.75,
      metalness: 0,
    });

    // Knuckles and fingertips, a shade darker so the finger joints read
    const jointMaterial = new THREE.MeshStandardMaterial({
      color: 0xcf9470,
      roughness: 0.75,
      metalness: 0,
    });

    // The glove's flex-sensor strips are hidden on the avatar's bare hand
    const flexSensorMaterial = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.7,
      visible: false,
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

    // 4b. The signing avatar: a person built around the hand rig.
    // The glove's cuff, wrist band and circuit plate are hidden; a sleeve and arm take their place.
    forearmMesh.visible = false;
    wristBandMesh.visible = false;
    palmPlateMesh.visible = false;

    const figure = new THREE.Group();
    figure.position.set(0.35, -0.55, 0);
    scene.add(figure);

    const skinMat = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.7, metalness: 0 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.85, metalness: 0 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x2b1d16, roughness: 0.9, metalness: 0 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.5, metalness: 0 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0 });
    const lipMat = new THREE.MeshStandardMaterial({ color: 0x9a3b3b, roughness: 0.6, metalness: 0 });

    const addMesh = (geom: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = figure) => {
      const m = new THREE.Mesh(geom, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };

    // Body
    const torso = addMesh(new THREE.CapsuleGeometry(1.1, 1.7, 8, 24), shirtMat, 0, -1.3, 0);
    torso.scale.set(1.18, 1, 0.62);
    addMesh(new THREE.CylinderGeometry(0.3, 0.34, 0.6, 20), skinMat, 0, 0.92, 0);
    addMesh(new THREE.SphereGeometry(0.5, 20, 16), shirtMat, -1.22, 0.32, 0);
    addMesh(new THREE.SphereGeometry(0.5, 20, 16), shirtMat, 1.22, 0.32, 0);

    // Head and face
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.95, 0);
    figure.add(headGroup);
    const head = addMesh(new THREE.SphereGeometry(0.9, 32, 24), skinMat, 0, 0, 0, headGroup);
    head.scale.set(0.95, 1.08, 0.95);
    addMesh(new THREE.SphereGeometry(0.17, 12, 12), skinMat, -0.86, -0.02, 0, headGroup);
    addMesh(new THREE.SphereGeometry(0.17, 12, 12), skinMat, 0.86, -0.02, 0, headGroup);
    // Hair: a cap over the top and a fuller back
    const hairCap = addMesh(new THREE.SphereGeometry(0.95, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), hairMat, 0, 0.06, -0.04, headGroup);
    hairCap.rotation.x = -0.28;
    const hairBack = addMesh(new THREE.SphereGeometry(0.92, 24, 16), hairMat, 0, -0.18, -0.26, headGroup);
    hairBack.scale.set(1.02, 1.08, 0.85);
    // Eyes, brows, nose, smile
    addMesh(new THREE.SphereGeometry(0.15, 16, 12), whiteMat, -0.3, 0.06, 0.74, headGroup);
    addMesh(new THREE.SphereGeometry(0.15, 16, 12), whiteMat, 0.3, 0.06, 0.74, headGroup);
    addMesh(new THREE.SphereGeometry(0.085, 12, 12), darkMat, -0.3, 0.06, 0.86, headGroup);
    addMesh(new THREE.SphereGeometry(0.085, 12, 12), darkMat, 0.3, 0.06, 0.86, headGroup);
    const browL = addMesh(new THREE.BoxGeometry(0.26, 0.05, 0.05), hairMat, -0.3, 0.3, 0.8, headGroup);
    const browR = addMesh(new THREE.BoxGeometry(0.26, 0.05, 0.05), hairMat, 0.3, 0.3, 0.8, headGroup);
    browL.rotation.z = 0.12;
    browR.rotation.z = -0.12;
    addMesh(new THREE.SphereGeometry(0.09, 12, 12), skinMat, 0, -0.14, 0.9, headGroup);
    const smile = addMesh(new THREE.TorusGeometry(0.2, 0.035, 8, 24, Math.PI), lipMat, 0, -0.34, 0.8, headGroup);
    smile.rotation.z = Math.PI;

    // Resting arm (the signer's left, on the viewer's right)
    const limb = (from: THREE.Vector3, to: THREE.Vector3, radius: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 18), mat);
      const dir = to.clone().sub(from);
      m.position.copy(from.clone().add(to).multiplyScalar(0.5));
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      m.scale.y = dir.length();
      figure.add(m);
      return m;
    };
    const lShoulder = new THREE.Vector3(1.3, 0.25, 0);
    const lElbow = new THREE.Vector3(1.62, -1.45, 0.15);
    const lWrist = new THREE.Vector3(1.0, -2.35, 0.85);
    limb(lShoulder, lElbow, 0.3, shirtMat);
    limb(lElbow, lWrist, 0.27, shirtMat);
    addMesh(new THREE.SphereGeometry(0.3, 16, 12), shirtMat, lElbow.x, lElbow.y, lElbow.z);
    addMesh(new THREE.SphereGeometry(0.3, 16, 12), skinMat, lWrist.x, lWrist.y, lWrist.z);

    // Signing arm (the signer's right, on the viewer's left): the hand rig sits beside the face,
    // turned so its palm faces the viewer, as when fingerspelling.
    scene.remove(handRoot);
    figure.add(handRoot);
    handRoot.position.set(-1.5, 1.45, 1.2);
    handRoot.rotation.set(0, Math.PI, 0);
    handRoot.scale.setScalar(0.95);

    // Sleeve from the wrist down to the elbow, moving with the wrist
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 1.9, 18), shirtMat);
    sleeve.position.set(0, -1.45, 0);
    sleeve.castShadow = true;
    wristGroup.add(sleeve);
    const elbowMarker = new THREE.Object3D();
    elbowMarker.position.set(0, -2.4, 0);
    wristGroup.add(elbowMarker);

    // Upper arm from the shoulder to the elbow, re-aimed every frame
    const rShoulder = new THREE.Vector3(-1.3, 0.25, 0);
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 1, 18), shirtMat);
    upperArm.castShadow = true;
    figure.add(upperArm);
    const elbowBall = addMesh(new THREE.SphereGeometry(0.3, 16, 12), shirtMat, 0, 0, 0);
    const elbowWorld = new THREE.Vector3();
    const yAxis = new THREE.Vector3(0, 1, 0);
    const placeUpperArm = () => {
      figure.updateMatrixWorld(true);
      elbowMarker.getWorldPosition(elbowWorld);
      figure.worldToLocal(elbowWorld);
      elbowBall.position.copy(elbowWorld);
      const dir = elbowWorld.clone().sub(rShoulder);
      upperArm.position.copy(rShoulder.clone().add(elbowWorld).multiplyScalar(0.5));
      upperArm.quaternion.setFromUnitVectors(yAxis, dir.clone().normalize());
      upperArm.scale.y = dir.length();
    };

    // 4c. Michelle: a detailed rigged character (Adobe Mixamo, from the three.js examples).
    // While she loads, or if she can't load, the simple avatar above stays on screen.
    const avatarRoot = new THREE.Group();
    scene.add(avatarRoot);
    const mBones: Record<string, THREE.Object3D> = {};
    const mRest: Record<string, THREE.Quaternion> = {};
    let modelReady = false;
    let currentModel: THREE.Object3D | null = null;
    // Pose settings for her arms and finger axes (degrees), tuned by eye
    const cfg = AVATAR_CFG;
    // Her model is loaded once per visit and kept, so switching tabs shows her straight away
    // (the simple avatar appears only if she can't load at all)
    figure.visible = false;
    const placeModel = (source: THREE.Object3D) => {
      markLoad('Avatar box ready, setting him up');
      const model = cloneSkinned(source);
      model.traverse((o) => {
        if ((o as THREE.Bone).isBone) {
          const key = o.name.replace(/^mixamorig:?/, '');
          mBones[key] = o;
          mRest[key] = o.quaternion.clone();
        }
      });
      // Scale her to the scene and stand her so her head sits where the simple avatar's is
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const h = box.max.y - box.min.y || 1;
      model.scale.setScalar(cfg.height / h);
      model.updateMatrixWorld(true);
      const headPos = new THREE.Vector3();
      mBones.Head?.getWorldPosition(headPos);
      model.position.set(-headPos.x + cfg.offsetX, cfg.headY - headPos.y, -headPos.z);
      // Get her ready on the graphics card (shaders and textures) before she appears, so the
      // page doesn't freeze for a moment on her first frame
      const reveal = () => {
        if (disposed) return;
        markLoad('Graphics card ready');
        avatarRoot.add(model);
        // Only now may he be posed and measured: until he is in the scene his bones' positions are
        // not kept up to date, and his chin would be measured far above his head
        modelReady = true;
        setAvatarShown(true);
        requestAnimationFrame(() => requestAnimationFrame(() => markLoad('Avatar on screen')));
      };
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as any[]) {
          for (const v of Object.values(m)) if ((v as THREE.Texture)?.isTexture) renderer.initTexture(v as THREE.Texture);
        }
      });
      renderer.compileAsync(model, camera, scene).then(reveal, reveal);
      currentModel = model;
      findFaceMorphs(model);
      // The add-on brows and mouth were made for Michelle's painted face; other avatars
      // either have their own moving face (driven below) or keep their own static one
      let isMichelle = false;
      model.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && /Ch03/.test(String((o as THREE.Mesh).material && ((o as THREE.Mesh).material as THREE.Material).name)))
          isMichelle = true;
      });
      if (isMichelle && !faceMorphs.length) buildFace(model);
    };

    // ---- Face shapes in the model itself (ARKit names, as Avaturn and similar avatars use) ----
    const faceMorphs: { mesh: THREE.Mesh; dict: Record<string, number> }[] = [];
    const findFaceMorphs = (model: THREE.Object3D) => {
      faceMorphs.length = 0;
      model.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.morphTargetDictionary && m.morphTargetInfluences) {
          const names = Object.keys(m.morphTargetDictionary);
          if (names.some((n) => /^(browInnerUp|jawOpen|mouthSmile)/.test(n)))
            faceMorphs.push({ mesh: m, dict: m.morphTargetDictionary });
        }
      });
    };
    const setMorph = (name: string, v: number) => {
      for (const fm of faceMorphs) {
        const i = fm.dict[name];
        if (i !== undefined) fm.mesh.morphTargetInfluences![i] = Math.max(0, Math.min(1, v));
      }
    };
    let nextBlink = 2;
    const driveFaceMorphs = (p: FaceParams, now: number) => {
      if (!faceMorphs.length) return;
      const up = Math.max(0, p.raise);
      const down = Math.max(0, -p.raise);
      setMorph('browInnerUp', Math.max(up * 0.7, p.inner));
      setMorph('browOuterUpLeft', up);
      setMorph('browOuterUpRight', up);
      setMorph('browDownLeft', down + Math.max(0, -p.inner) * 0.5);
      setMorph('browDownRight', down + Math.max(0, -p.inner) * 0.5);
      setMorph('mouthSmileLeft', Math.max(0, p.smile));
      setMorph('mouthSmileRight', Math.max(0, p.smile));
      setMorph('mouthFrownLeft', Math.max(0, -p.smile));
      setMorph('mouthFrownRight', Math.max(0, -p.smile));
      setMorph('jawOpen', p.open * 0.7);
      setMorph('mouthPucker', Math.max(0, 1 - p.width) * 2);
      // A natural blink every few seconds
      const since = now - nextBlink;
      const blink = since > 0 && since < 0.16 ? Math.sin((since / 0.16) * Math.PI) : 0;
      if (since >= 0.16) nextBlink = now + 2.5 + Math.random() * 3;
      setMorph('eyeBlinkLeft', blink);
      setMorph('eyeBlinkRight', blink);
    };

    // ---- Face: brows and a mouth that move with each sign ----
    // Her model has no face controls (its face is painted on), so expressive brows and a mouth
    // are built on top, shaped to her face and attached to her head so they move with it.
    const FACE_TUNE = { mouthU: 0.2, mouthW: 0.38, browU: 1.22, browR: 0.27, browLen: 0.3, browT: 0.05, lift: 0.012 };
    const faceLipMat = new THREE.MeshStandardMaterial({ color: 0x6b1f26, roughness: 1, metalness: 0 });
    const mouthInMat = new THREE.MeshStandardMaterial({ color: 0x170405, roughness: 1, metalness: 0 });
    const browMat = new THREE.MeshStandardMaterial({ color: 0x1a120d, roughness: 1, metalness: 0 });
    interface FaceRig {
      group: THREE.Group;
      brows: { mesh: THREE.Mesh; side: number; x: number; y: number; z: number; yaw: number }[];
      mouth: THREE.Group;
      lips: THREE.Mesh;
      inner: THREE.Mesh;
      bendK: number; // how fast her face curves back from the middle of the mouth
      last: string;
    }
    let faceRig: FaceRig | null = null;
    const buildFace = (model: THREE.Object3D) => {
      const head = mBones.Head;
      let skin: THREE.SkinnedMesh | null = null;
      model.traverse((o) => {
        if ((o as THREE.SkinnedMesh).isSkinnedMesh) skin = o as THREE.SkinnedMesh;
      });
      if (!head || !skin) return;
      // A reused model already carries a face from last time
      const old = head.getObjectByName("aslFace");
      if (old) old.removeFromParent();
      const sk = skin as THREE.SkinnedMesh;
      avatarRoot.updateMatrixWorld(true);
      const hp = head.getWorldPosition(new THREE.Vector3());
      const q = avatarRoot.getWorldQuaternion(new THREE.Quaternion());
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      const fw = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const rt = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      // Points on the front of her face, as (across, up, forward) from her head bone
      const pts: number[] = [];
      const v = new THREE.Vector3();
      const n = sk.geometry.attributes.position.count;
      for (let i = 0; i < n; i++) {
        sk.getVertexPosition(i, v);
        v.applyMatrix4(sk.matrixWorld).sub(hp);
        const r = v.dot(rt), u = v.dot(up), f = v.dot(fw);
        if (f > 0.3 && u > -0.4 && u < 2 && Math.abs(r) < 0.8) pts.push(r, u, f);
      }
      // How far forward her face reaches at a spot
      const surf = (r: number, u: number, rad = 0.05) => {
        let best = -1;
        for (let i = 0; i < pts.length; i += 3) {
          const dr = pts[i] - r, du = pts[i + 1] - u;
          if (dr * dr + du * du < rad * rad && pts[i + 2] > best) best = pts[i + 2];
        }
        return best > 0 ? best : 0.8;
      };
      const T = FACE_TUNE;
      const group = new THREE.Group();
      group.name = "aslFace";
      group.position.copy(hp);
      group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(rt, up, fw));
      group.updateMatrixWorld(true);

      const mz = surf(0, T.mouthU);
      const edge = T.mouthW / 2;
      const bendK = Math.max(0, (mz - (surf(edge, T.mouthU) + surf(-edge, T.mouthU)) / 2) / (edge * edge));
      const mouth = new THREE.Group();
      mouth.position.set(0, T.mouthU, mz + T.lift);
      const lips = new THREE.Mesh(new THREE.BufferGeometry(), faceLipMat);
      const inner = new THREE.Mesh(new THREE.BufferGeometry(), mouthInMat);
      inner.position.z = 0.003;
      mouth.add(lips, inner);
      group.add(mouth);

      const brows: FaceRig['brows'] = [];
      for (const side of [1, -1]) {
        const x = side * T.browR;
        const z = surf(x, T.browU, 0.06) + T.lift;
        const slope = (surf(x + 0.08, T.browU, 0.06) - surf(x - 0.08, T.browU, 0.06)) / 0.16;
        const geo = new THREE.CapsuleGeometry(T.browT / 2, T.browLen, 4, 10);
        geo.rotateZ(Math.PI / 2);
        geo.scale(1, 1, 0.45);
        const mesh = new THREE.Mesh(geo, browMat);
        group.add(mesh);
        brows.push({ mesh, side, x, y: T.browU, z, yaw: -Math.atan(slope) });
      }
      head.attach(group);
      faceRig = { group, brows, mouth, lips, inner, bendK, last: '' };
    };

    // The face's moving parts, eased toward each expression
    interface FaceParams {
      raise: number; // brows: + raised, - lowered and drawn together
      inner: number; // brows: + inner ends up (worried, sad)
      smile: number; // mouth corners: + up, - down
      open: number; // mouth: 0 closed, 1 wide open
      width: number; // mouth width, 1 = normal
      tilt: number; // head forward (+) or back (-), radians
      nod: number; // head nodding amount
      shake: number; // head shaking amount
    }
    const EXPRESSIONS: Record<FaceExpression, FaceParams> = {
      neutral: { raise: 0, inner: 0, smile: 0.2, open: 0, width: 1, tilt: 0, nod: 0, shake: 0 },
      happy: { raise: 0.3, inner: 0, smile: 0.85, open: 0.12, width: 1.1, tilt: 0, nod: 0, shake: 0 },
      smile: { raise: 0.45, inner: 0, smile: 1, open: 0.35, width: 1.15, tilt: -0.03, nod: 0, shake: 0 },
      calm: { raise: 0, inner: 0.1, smile: 0.45, open: 0, width: 1, tilt: 0.04, nod: 0, shake: 0 },
      plead: { raise: 0.25, inner: 0.7, smile: 0.35, open: 0, width: 0.95, tilt: 0.06, nod: 0, shake: 0 },
      sad: { raise: 0.1, inner: 1, smile: -0.7, open: 0, width: 0.9, tilt: 0.1, nod: 0, shake: 0 },
      concern: { raise: 0.35, inner: 0.65, smile: -0.2, open: 0.1, width: 0.95, tilt: 0.05, nod: 0, shake: 0 },
      yes: { raise: 0.3, inner: 0, smile: 0.5, open: 0, width: 1, tilt: 0, nod: 1, shake: 0 },
      no: { raise: -0.5, inner: -0.3, smile: -0.4, open: 0, width: 0.95, tilt: 0, nod: 0, shake: 1 },
      wh: { raise: -0.9, inner: -0.6, smile: -0.1, open: 0.05, width: 0.95, tilt: 0.1, nod: 0, shake: 0 },
      yn: { raise: 1, inner: 0.1, smile: 0.1, open: 0.08, width: 1, tilt: 0.12, nod: 0, shake: 0 },
      aha: { raise: 0.9, inner: 0, smile: 0.55, open: 0.4, width: 0.9, tilt: -0.05, nod: 0, shake: 0 },
      wide: { raise: 0.3, inner: 0, smile: 0, open: 1.1, width: 0.95, tilt: 0, nod: 0, shake: 0 },
    };
    const face: FaceParams = { ...EXPRESSIONS.neutral };

    // Mouth outline: lips around an opening, corners lifted by the smile, bent to her face's curve
    const updateMouth = (rig: FaceRig, p: FaceParams) => {
      const key = [p.smile, p.open, p.width].map((x) => x.toFixed(3)).join();
      if (key === rig.last) return;
      rig.last = key;
      const half = (FACE_TUNE.mouthW / 2) * p.width;
      const t = 0.02;
      const cornerY = p.smile * 0.07;
      const gap = p.open * 0.14;
      const N = 14;
      const line = (centerY: number) => {
        const out: THREE.Vector2[] = [];
        for (let i = 0; i <= N; i++) {
          const a = -1 + (2 * i) / N;
          out.push(new THREE.Vector2(a * half, centerY + (cornerY - centerY) * a * a));
        }
        return out;
      };
      const top = line(gap / 2 + 1.6 * t);
      const upperIn = line(gap / 2);
      const lowerIn = line(-gap / 2);
      const bottom = line(-gap / 2 - 2.2 * t);
      const shapeGeo = (a: THREE.Vector2[], b: THREE.Vector2[]) => {
        const g = new THREE.ShapeGeometry(new THREE.Shape([...a, ...b.slice().reverse()]));
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setZ(i, -rig.bendK * pos.getX(i) * pos.getX(i));
        pos.needsUpdate = true;
        return g;
      };
      rig.lips.geometry.dispose();
      rig.lips.geometry = shapeGeo(top, bottom);
      rig.inner.geometry.dispose();
      rig.inner.geometry = gap > 0.006 ? shapeGeo(upperIn, lowerIn) : new THREE.BufferGeometry();
    };

    let lastFaceT = 0;
    const updateFace = (target: FaceParams, now: number) => {
      // Ease by time, not frames, so slow screens keep up (about 0.3 s to settle)
      const dt = lastFaceT ? Math.min(0.2, now - lastFaceT) : 0;
      lastFaceT = now;
      const k = 1 - Math.exp(-dt * 10);
      (Object.keys(face) as (keyof FaceParams)[]).forEach((n) => {
        face[n] += (target[n] - face[n]) * k;
      });
      driveFaceMorphs(face, now);
      const rig = faceRig;
      if (!rig) return;
      for (const b of rig.brows) {
        // Lowered brows stay in front of her sunglasses: they drop a little and come forward
        const lift = face.raise > 0 ? face.raise * 0.075 : face.raise * 0.03;
        const together = Math.min(0, face.raise) * 0.04;
        b.mesh.position.set(b.x + b.side * together, b.y + lift, b.z - Math.min(0, face.raise) * 0.05);
        b.mesh.rotation.set(0, b.yaw, -b.side * (0.1 + face.inner * 0.35));
      }
      updateMouth(rig, face);
    };
    let disposed = false;
    if (avatarSource) {
      placeModel(avatarSource);
    } else {
      loadAvatar().then(
        (src) => {
          if (!disposed) placeModel(src);
        },
        () => {
          if (!disposed) {
            figure.visible = true;
            setAvatarShown(true);
          }
        }
      );
    }
    const tmpQ = new THREE.Quaternion();
    const tmpE = new THREE.Euler();
    const setBone = (name: string, x: number, y: number, z: number) => {
      const b = mBones[name];
      const r = mRest[name];
      if (!b || !r) return;
      tmpE.set(x, y, z, 'XYZ');
      b.quaternion.copy(r).multiply(tmpQ.setFromEuler(tmpE));
    };

    // Each hand's own frame, measured once from the skeleton (in its Hand bone's space).
    // X: toward the little-finger side, Y: along the fingers, Z: out of the back of the hand.
    // The right hand matches the original hand rig, so letter joint angles carry over exactly.
    // The left hand is its mirror image: s = -1 flips the direction of every bend.
    type Side = 'Right' | 'Left';
    interface HandFrame {
      X: THREE.Vector3;
      Y: THREE.Vector3;
      Z: THREE.Vector3;
      thumbDir: THREE.Vector3;
      splay: Record<string, number>; // how far each finger fans toward the little finger at rest
      s: number;
      q: THREE.Quaternion;
      qInv: THREE.Quaternion;
      ready: boolean;
    }
    const newFrame = (s: number): HandFrame => ({
      X: new THREE.Vector3(),
      Y: new THREE.Vector3(),
      Z: new THREE.Vector3(),
      thumbDir: new THREE.Vector3(),
      splay: {},
      s,
      q: new THREE.Quaternion(),
      qInv: new THREE.Quaternion(),
      ready: false,
    });
    const frames: Record<Side, HandFrame> = { Right: newFrame(1), Left: newFrame(-1) };
    const measureHand = (side: Side) => {
      const fr = frames[side];
      const m1 = mBones[`${side}HandMiddle1`];
      const i1 = mBones[`${side}HandIndex1`];
      const p1 = mBones[`${side}HandPinky1`];
      const t2 = mBones[`${side}HandThumb2`];
      if (!m1 || !i1 || !p1 || !t2) return;
      fr.Y.copy(m1.position).normalize();
      const across = i1.position.clone().sub(p1.position).normalize(); // toward the thumb side
      const palm =
        side === 'Right'
          ? new THREE.Vector3().crossVectors(across, fr.Y)
          : new THREE.Vector3().crossVectors(fr.Y, across);
      fr.Z.copy(palm.normalize()).negate();
      fr.X.crossVectors(fr.Y, fr.Z).multiplyScalar(fr.s).normalize();
      fr.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fr.X, fr.Y, fr.Z));
      fr.qInv.copy(fr.q).invert();
      fr.thumbDir.copy(t2.position).applyQuaternion(mRest[`${side}HandThumb1`]).normalize();
      // Her model's fingers fan out at rest; measure it so "spread 0" means fingers side by side
      for (const n of FINGER_NAMES) {
        const b2 = mBones[side + 'Hand' + n + '2'];
        const r1 = mRest[side + 'Hand' + n + '1'];
        if (!b2 || !r1) continue;
        const d = b2.position.clone().applyQuaternion(r1).normalize();
        fr.splay[n] = Math.atan2(d.dot(fr.X), d.dot(fr.Y));
      }
      fr.ready = true;
    };
    const inFrame = (fr: HandFrame, v: THREE.Vector3) =>
      new THREE.Vector3()
        .addScaledVector(fr.X, v.x)
        .addScaledVector(fr.Y, v.y)
        .addScaledVector(fr.Z, v.z);

    // Where her hand should face for letters, in the avatar's own space: fingers up, palm toward the viewer
    const qTargetBase = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1))
    );
    const vA = new THREE.Vector3();
    const qA = new THREE.Quaternion();
    const qB = new THREE.Quaternion();
    const qC = new THREE.Quaternion();
    const qRootInv = new THREE.Quaternion();
    const qParent = new THREE.Quaternion();
    const eOrig = new THREE.Euler();

    // Rotate a bone about an axis given in the hand's frame, on top of its rest pose.
    // `chain` is the product of the current local rotations from the hand down to this bone's parent.
    const turnBone = (name: string, axisHand: THREE.Vector3, angle: number, chain: THREE.Quaternion) => {
      const b = mBones[name];
      const r = mRest[name];
      if (!b || !r) return;
      vA.copy(axisHand).applyQuaternion(qA.copy(chain).invert()).normalize();
      b.quaternion.copy(qB.setFromAxisAngle(vA, angle)).multiply(r);
      chain.multiply(b.quaternion);
    };

    // Fingers and thumb of one hand: the same joint angles as the original rig
    const FINGER_NAMES = ['Index', 'Middle', 'Ring', 'Pinky'] as const;
    const poseFingers = (side: Side, pose: HandPose) => {
      const fr = frames[side];
      if (!fr.ready) return;
      const s = fr.s;
      const fingers: Record<(typeof FINGER_NAMES)[number], FingerPose> = {
        Index: pose.index,
        Middle: pose.middle,
        Ring: pose.ring,
        Pinky: pose.pinky,
      };
      for (const n of FINGER_NAMES) {
        const f = fingers[n];
        const b1 = mBones[`${side}Hand${n}1`];
        const r1 = mRest[`${side}Hand${n}1`];
        if (!b1 || !r1) continue;
        // Knuckle: spread first, then curl (the original's X-then-Z Euler order).
        // Letter data: + spread is toward the little finger.
        // R crosses the middle finger over the index, on the palm side
        const cross = f.cross ?? 0;
        const spread = f.spread - 2 * cross - ((fr.splay[n] ?? 0) - (fr.splay.Middle ?? 0));
        const qSpread = new THREE.Quaternion().setFromAxisAngle(fr.Z, -s * spread);
        const qCurl = new THREE.Quaternion().setFromAxisAngle(fr.X, -s * (f.mcp + Math.max(0, cross) * 0.9));
        b1.quaternion.copy(qCurl.multiply(qSpread)).multiply(r1);
        const chain = b1.quaternion.clone();
        turnBone(`${side}Hand${n}2`, fr.X, -s * f.pip, chain);
        turnBone(`${side}Hand${n}3`, fr.X, -s * f.dip, chain);
      }
      // Thumb: point it where the original thumb points, then bend its two joints
      const t = pose.thumb;
      const t1 = mBones[`${side}HandThumb1`];
      const tr1 = mRest[`${side}HandThumb1`];
      if (t1 && tr1) {
        const rCmc = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(t.cmcForward || 0, -t.cmcOpposition, t.cmcSpread, 'YXZ')
        );
        const dir = inFrame(fr, new THREE.Vector3(0, 1, 0).applyQuaternion(rCmc)).normalize();
        const curlAxis = inFrame(fr, new THREE.Vector3(1, 0, 0).applyQuaternion(rCmc)).normalize();
        t1.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(fr.thumbDir, dir)).multiply(tr1);
        const chain = t1.quaternion.clone();
        turnBone(`${side}HandThumb2`, curlAxis, -s * t.mcp, chain);
        turnBone(`${side}HandThumb3`, curlAxis, -s * t.ip, chain);
      }
    };

    let spellSwivel: number | undefined;
    const poseMichelle = (pose: HandPose) => {
      const D = Math.PI / 180;
      const c = AVATAR_CFG;
      setBone('RightArm', c.arm[0] * D, c.arm[1] * D, c.arm[2] * D);
      setBone('RightForeArm', c.fore[0] * D, c.fore[1] * D, c.fore[2] * D);
      setBone('LeftArm', c.lArm[0] * D, c.lArm[1] * D, c.lArm[2] * D);
      setBone('LeftForeArm', c.lFore[0] * D, c.lFore[1] * D, c.lFore[2] * D);
      setBone('LeftHand', 0, 0, 0); // or his wrist would keep the bend of the last two-handed sign
      if (!frames.Right.ready) measureHand('Right');
      const hand = mBones.RightHand;
      const fore = mBones.RightForeArm;
      const fr = frames.Right;
      if (!fr.ready || !hand || !fore) return;

      // Hand: aim it (fingers up, palm to the viewer, a slight turn toward her face), then add the letter's wrist bend
      avatarRoot.updateMatrixWorld(true);
      avatarRoot.getWorldQuaternion(qRootInv).invert();
      fore.getWorldQuaternion(qParent);
      qParent.premultiply(qRootInv); // forearm, in the avatar's space
      tmpE.set(c.hand[0] * D, c.hand[1] * D, c.hand[2] * D, 'XYZ');
      const qTarget = qC.setFromEuler(tmpE).multiply(qTargetBase).multiply(fr.qInv);
      eOrig.set(pose.wrist.pitch, pose.wrist.yaw, 0, 'XYZ');
      const qWrist = new THREE.Quaternion().setFromEuler(eOrig);
      const qWristLocal = fr.q.clone().multiply(qWrist).multiply(fr.qInv);
      hand.quaternion.copy(qParent.invert()).multiply(qTarget).multiply(qWristLocal);
      // Hold it beside the shoulder with the elbow hanging naturally
      if (!body.ready) measureBody();
      const rig = armRig('Right');
      if (rig) {
        const q = qTarget.clone().multiply(qWristLocal);
        const at = bodyPos(SPELL);
        const fingers = fingersOf('Right', q);
        const palmN = palmOf('Right', q);
        spellSwivel ??= settleArm(rig.build, 'Right', at, fingers, palmN).swivel;
        applyArm('Right', rig, poseArm(rig.build, 'Right', at, fingers, palmN, spellSwivel));
      }
      poseFingers('Right', pose);
    };

    // ---- Whole signs: both arms move, aimed at points around her body ----
    // Her body's own measuring frame (avatar space): origin mid-chest, one unit = half her shoulder width
    // Sign spots near the face were placed on Michelle, a cartoon whose big head sits far forward.
    // Each avatar's own face is measured (chin, forehead, how far forward it sits), and spots above
    // the shoulders are moved onto it, so CHIN lands on this avatar's chin.
    const REF = { shoulderY: 0.5, chinY: 0.85, foreheadY: 1.7, faceZ: 1.15 };
    const body = {
      origin: new THREE.Vector3(),
      unit: 1,
      ready: false,
      chinY: REF.chinY,
      foreheadY: REF.foreheadY,
      faceZ: REF.faceZ,
    };
    const toAvatarSpace = (o: THREE.Object3D) => avatarRoot.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
    // The front of the face down the middle: the furthest-forward point in each 0.1-unit band
    const measureFace = () => {
      if (!currentModel) return;
      const bands = new Map<number, number>();
      let top = -Infinity;
      const v = new THREE.Vector3();
      currentModel.traverse((o) => {
        const sk = o as THREE.SkinnedMesh;
        if (!sk.isSkinnedMesh || /hair|look|shoe|glass/i.test(sk.name)) return;
        const n = sk.geometry.attributes.position.count;
        for (let i = 0; i < n; i++) {
          sk.getVertexPosition(i, v);
          v.applyMatrix4(sk.matrixWorld);
          const p = avatarRoot.worldToLocal(v).sub(body.origin).divideScalar(body.unit);
          if (Math.abs(p.x) > 0.08 || p.y < REF.shoulderY) continue;
          const k = Math.round(p.y * 10);
          bands.set(k, Math.max(bands.get(k) ?? -Infinity, p.z));
          if (p.y > top) top = p.y;
        }
      });
      if (!bands.size || !isFinite(top)) return;
      // The face's front: the most forward band in the top half of the head
      const ys = [...bands.keys()].sort((a, b) => a - b);
      const upper = ys.filter((k) => k / 10 > top - 1.0);
      const faceZ = Math.max(...upper.map((k) => bands.get(k)!));
      // The chin: going down from the face, the first band that drops well back (to the neck)
      let chin = upper[0] / 10;
      for (let k = Math.round((top - 0.5) * 10); k > ys[0]; k--) {
        const z = bands.get(k);
        if (z !== undefined && z < faceZ - 0.2) {
          chin = (k + 1) / 10;
          break;
        }
      }
      // Michelle's own measurements stay as they were (her spots were placed by eye)
      if (faceZ > 0.9) return;
      body.chinY = chin;
      body.foreheadY = chin + (top - chin) * 0.72;
      body.faceZ = faceZ;
    };
    const measureBody = () => {
      const sp = mBones.Spine2;
      const ra = mBones.RightArm;
      const la = mBones.LeftArm;
      if (!sp || !ra || !la) return;
      // Measure him standing still in his built pose. Measured mid-movement, a tilted head or a hand
      // near his face could put his chin in the wrong place, and every sign with it.
      const now = Object.entries(mBones).map(([n, b]) => [b, b.quaternion.clone(), mRest[n]] as const);
      for (const [b, , rest] of now) if (rest) b.quaternion.copy(rest);
      avatarRoot.updateMatrixWorld(true);
      body.origin.copy(toAvatarSpace(sp));
      body.unit = Math.abs(toAvatarSpace(ra).x - toAvatarSpace(la).x) / 2 || 1;
      body.chinY = REF.chinY;
      body.foreheadY = REF.foreheadY;
      body.faceZ = REF.faceZ;
      measureFace();
      for (const [b, q] of now) b.quaternion.copy(q);
      avatarRoot.updateMatrixWorld(true);
      body.ready = true;
    };
    const fitToFace = (p: SignV3): SignV3 => {
      const [x, y, z] = p;
      // His neck and chest are longer than Michelle's, so signs on or in front of the chest move up
      // with his chin and keep their distance from it. This fades out toward the waist.
      const lift = body.chinY - REF.chinY;
      if (y <= REF.shoulderY) return [x, y + lift * Math.min(1, Math.max(0, (y + 1) / 0.8)), z];
      const k = (body.foreheadY - body.chinY) / (REF.foreheadY - REF.chinY); // face size against Michelle's
      // From the shoulders up to the chin, ease from body spacing into face spacing
      const b = Math.min(1, (y - REF.shoulderY) / (REF.chinY - REF.shoulderY));
      const y2 =
        y >= REF.chinY
          ? body.chinY + (y - REF.chinY) * k
          : y + lift;
      const s = 1 + (k - 1) * b;
      return [x * s, y2, z + (body.faceZ - REF.faceZ) * b];
    };
    // Sign coordinates: x toward the signer's right, y up, z toward the viewer
    const bodyPos = (p0: SignV3) => {
      const p = fitToFace(p0);
      return new THREE.Vector3(
        body.origin.x - p[0] * body.unit,
        body.origin.y + p[1] * body.unit,
        body.origin.z + p[2] * body.unit
      );
    };
    const bodyDir = (d: SignV3) => new THREE.Vector3(-d[0], d[1], d[2]).normalize();

    // Hand bone orientation (avatar space) for fingers pointing one way and the palm facing another
    const handQuatFor = (side: Side, fingers: THREE.Vector3, palm: THREE.Vector3) => {
      const fr = frames[side];
      const Yt = fingers.clone().normalize();
      const Zt = palm.clone().negate();
      Zt.sub(Yt.clone().multiplyScalar(Zt.dot(Yt))).normalize();
      const qt = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(Yt, Zt, new THREE.Vector3().crossVectors(Yt, Zt))
      );
      const qh = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(fr.Y, fr.Z, new THREE.Vector3().crossVectors(fr.Y, fr.Z))
      );
      return qt.multiply(qh.invert());
    };

    // His arms as built: joint positions and bone directions with the arm straight out at rest
    interface ArmRig {
      build: ArmBuild;
      a0: THREE.Vector3;
      f0: THREE.Vector3;
      h0: THREE.Vector3; // the axis his elbow bends around, at rest
      armQ: THREE.Quaternion;
      foreQ: THREE.Quaternion;
    }
    const rigs: Partial<Record<Side, ArmRig>> = {};
    const avatarQuat = (o: THREE.Object3D) =>
      avatarRoot.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(o.getWorldQuaternion(new THREE.Quaternion()));
    const armRig = (side: Side): ArmRig | null => {
      const done = rigs[side];
      if (done) return done;
      const arm = mBones[`${side}Arm`];
      const fore = mBones[`${side}ForeArm`];
      const hand = mBones[`${side}Hand`];
      if (!frames[side].ready) measureHand(side);
      if (!body.ready || !frames[side].ready || !arm || !fore || !hand) return null;
      const now = [arm.quaternion.clone(), fore.quaternion.clone()];
      arm.quaternion.copy(mRest[`${side}Arm`]);
      fore.quaternion.copy(mRest[`${side}ForeArm`]);
      avatarRoot.updateMatrixWorld(true);
      const S = toAvatarSpace(arm);
      const E = toAvatarSpace(fore);
      const W = toAvatarSpace(hand);
      const h0 = new THREE.Vector3(0, side === 'Right' ? 1 : -1, 0);
      const rig: ArmRig = {
        build: {
          shoulder: S,
          upper: S.distanceTo(E),
          fore: E.distanceTo(W),
          palm: 0.45 * body.unit,
          unit: body.unit,
          origin: body.origin.clone(),
          chinY: body.chinY,
          faceZ: body.faceZ,
        },
        a0: E.clone().sub(S).normalize(),
        f0: W.clone().sub(E).normalize(),
        h0,
        armQ: avatarQuat(arm),
        foreQ: avatarQuat(fore),
      };
      arm.quaternion.copy(now[0]);
      fore.quaternion.copy(now[1]);
      avatarRoot.updateMatrixWorld(true);
      rigs[side] = rig;
      return rig;
    };
    const alongAndHinge = (along: THREE.Vector3, hinge: THREE.Vector3) => {
      const h = hinge.clone().addScaledVector(along, -hinge.dot(along)).normalize();
      return new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(along, h, new THREE.Vector3().crossVectors(along, h))
      );
    };
    // Put an arm in a pose: the shoulder turns so the elbow bends like a hinge, and the forearm
    // carries half of the hand's turn, as real forearms do
    const applyArm = (side: Side, rig: ArmRig, pose: ArmPose) => {
      const arm = mBones[`${side}Arm`]!;
      const fore = mBones[`${side}ForeArm`]!;
      const hand = mBones[`${side}Hand`]!;
      const a = pose.elbow.clone().sub(rig.build.shoulder).normalize();
      const f = pose.wrist.clone().sub(pose.elbow).normalize();
      const armQ = alongAndHinge(a, pose.hinge).multiply(alongAndHinge(rig.a0, rig.h0).invert()).multiply(rig.armQ);
      const foreQ = new THREE.Quaternion()
        .setFromAxisAngle(f, (side === 'Right' ? -1 : 1) * pose.pron * 0.5)
        .multiply(alongAndHinge(f, pose.hinge))
        .multiply(alongAndHinge(rig.f0, rig.h0).invert())
        .multiply(rig.foreQ);
      arm.quaternion.copy(avatarQuat(arm.parent!).invert().multiply(armQ));
      fore.quaternion.copy(armQ.clone().invert().multiply(foreQ));
      hand.quaternion.copy(foreQ.invert().multiply(handQuatFor(side, pose.fingers, pose.palmN)));
      arm.updateMatrixWorld(true);
    };
    const fingersOf = (side: Side, q: THREE.Quaternion) => frames[side].Y.clone().applyQuaternion(q);
    const palmOf = (side: Side, q: THREE.Quaternion) => frames[side].Z.clone().applyQuaternion(q).negate();

    const ARM_BONES = ['Arm', 'ForeArm', 'Hand'];
    const MORE_HOLD = 0.8; // seconds; then they lower anyway (playback was paused)
    // The sign being played, if any
    const play = {
      sign: null as AvatarSign | null,
      start: 0,
      speed: 1,
      lead: SIGN_EASE_IN,
      hold: 0, // how long the hands wait at the end for whatever follows
      // Both arms as they were when the sign began: it moves on from there, not from rest
      from: {} as Record<string, THREE.Quaternion>,
      // ...and how they were turning (radians a second), so a hand still moving carries on
      spin: {} as Record<string, THREE.Vector3>,
    };
    // Each arm joint on the last two frames
    const armTrail = { at: 0, dt: 0, now: {} as Record<string, THREE.Quaternion>, before: {} as Record<string, THREE.Quaternion> };
    const trailArms = (at: number) => {
      armTrail.dt = at - armTrail.at;
      armTrail.at = at;
      for (const side of ['Right', 'Left'])
        for (const n of ARM_BONES) {
          const b = mBones[side + n];
          if (!b) continue;
          (armTrail.before[side + n] ??= new THREE.Quaternion()).copy(armTrail.now[side + n] ?? b.quaternion);
          (armTrail.now[side + n] ??= new THREE.Quaternion()).copy(b.quaternion);
        }
    };
    // Where a joint would be by now if it had kept going from when the sign began, slowing to a stop
    const CARRY = 0.1; // seconds
    const carried = (n: string, seconds: number): THREE.Quaternion | undefined => {
      const q = play.from[n]?.clone();
      const spin = play.spin[n];
      const speed = spin?.length() ?? 0;
      if (!q || speed < 1e-4) return q;
      const angle = Math.min(speed, 12) * CARRY * (1 - Math.exp(-seconds / CARRY));
      return q.premultiply(new THREE.Quaternion().setFromAxisAngle(spin.clone().divideScalar(speed), angle));
    };
    const unsubscribeSigns = onAvatarSign((sign, speed, flow) => {
      play.sign = sign;
      play.start = performance.now();
      play.speed = speed;
      play.lead = flow.lead ?? SIGN_EASE_IN;
      play.hold = flow.more ? MORE_HOLD : 0;
      play.from = {};
      for (const side of ['Right', 'Left'])
        for (const n of ARM_BONES) {
          const b = mBones[side + n];
          if (!b) continue;
          play.from[side + n] = b.quaternion.clone();
          const [p, q] = [armTrail.before[side + n], armTrail.now[side + n]];
          play.spin[side + n] =
            p && q && armTrail.dt > 0.002 && armTrail.dt < 0.1 ? turnOf(p, q).divideScalar(armTrail.dt) : new THREE.Vector3();
        }
      setSigningLabel(sign.id.startsWith('letter-') ? null : sign.label);
      if (!sign.id.startsWith('letter-')) {
        restRef.current = { on: true, since: performance.now() };
        setResting(true);
      }
    });
    const shapeCache = new Map<string, HandPose>();
    const shapePose = (shape: string) => {
      let p = shapeCache.get(shape);
      if (!p) {
        p = { ...getLetterPose(shape), wrist: { pitch: 0, yaw: 0, roll: 0 } };
        shapeCache.set(shape, p);
      }
      return p;
    };
    const leftPose: HandPose = JSON.parse(JSON.stringify(getLetterPose('FLAT')));
    const smooth = (x: number) => {
      const u = Math.min(1, Math.max(0, x));
      return u * u * (3 - 2 * u);
    };
    // The same, with a softer start and stop: the way an arm speeds up and slows down
    const gentle = (x: number) => {
      const u = Math.min(1, Math.max(0, x));
      return u * u * u * (10 - 15 * u + 6 * u * u);
    };
    interface HandSample {
      pos: THREE.Vector3; // middle of the palm
      q: THREE.Quaternion;
      swing: number; // how far the elbow swings out
      curl: number; // extra knuckle bend, when the wrist alone can't point the fingers there
      shape: string;
      joints: { pron: number; flex: number; dev: number }; // forearm turn and wrist bend
    }
    // The most comfortable arm for one hand of a key. Finding it is slow, so each is found once
    const findEasiest = (h: HandKey, side: Side, rig: ArmRig) => {
      const fingers = bodyDir(h.fingers);
      const pos = bodyPos(h.pos);
      return { h, fingers, pos, ...settleArm(rig.build, side, pos, fingers, bodyDir(h.palm)) };
    };
    const easiestArms = {
      Right: new WeakMap<HandKey, ReturnType<typeof findEasiest>>(),
      Left: new WeakMap<HandKey, ReturnType<typeof findEasiest>>(),
    };
    const easiest = (h: HandKey, side: Side, rig: ArmRig) => {
      let a = easiestArms[side].get(h);
      if (!a) easiestArms[side].set(h, (a = findEasiest(h, side, rig)));
      return a;
    };
    // Works out a sign's arms until the time is up; says whether they are all done
    const prepare = (sign: AvatarSign, until: number): boolean => {
      for (const [which, side] of [['r', 'Right'], ['l', 'Left']] as const) {
        const rig = frames[side].ready ? armRig(side) : null;
        if (!rig) continue;
        for (const key of sign.keys) {
          const h = key[which];
          if (!h || easiestArms[side].has(h)) continue;
          if (performance.now() >= until) return false;
          easiest(h, side, rig);
        }
      }
      return true;
    };
    // Signs still to come in this sentence
    let upcoming: AvatarSign[] = [];
    const unsubscribePrepare = onPrepareSigns((signs) => {
      upcoming = [...signs];
    });
    const prepareNext = () => {
      if (!upcoming.length || !body.ready || !frames.Right.ready || !frames.Left.ready) return;
      const until = performance.now() + 3;
      if (prepare(upcoming[0], until) && contactPlan(upcoming[0], Math.max(0.5, until - performance.now())).readyAt) upcoming.shift();
    };
    // Each key's hand, settled once into a pose his arm can really make
    const settled = new WeakMap<AvatarSign, Partial<Record<Side, HandSample[]>>>();
    const settle = (sign: AvatarSign, ks: SignKey[], which: 'r' | 'l', side: Side, rig: ArmRig): HandSample[] => {
      const known = settled.get(sign) ?? {};
      if (known[side]) return known[side]!;
      const raw = ks.map((key) => easiest(key[which]!, side, rig));
      // Tapping or sliding with the hand held one way, he keeps the same wrist all through
      const same = (a: Vec3, b: Vec3) => a.every((x, i) => x === b[i]);
      const held = raw.map((r, i) => !!i && same(raw[i - 1].h.fingers, r.h.fingers) && same(raw[i - 1].h.palm, r.h.palm));
      raw.forEach((r, i) => {
        if (held[i]) raw[i] = { ...r, palmN: raw[i - 1].palmN };
      });
      // The elbow stays fairly steady through a sign instead of flapping
      const mean = raw.reduce((t, r) => t + r.swivel, 0) / raw.length;
      let turned: number | undefined;
      const out = raw.map((r, i) => {
        const swivel = mean + Math.max(-0.35, Math.min(0.35, r.swivel - mean));
        const p = poseArm(rig.build, side, r.pos, r.fingers, r.palmN, swivel, true, false, held[i] ? turned : undefined);
        const joints = jointsOf(side, p);
        turned = joints.pron;
        return {
          pos: p.wrist.clone().addScaledVector(p.fingers, rig.build.palm),
          q: handQuatFor(side, p.fingers, p.palmN),
          swing: p.swing,
          curl: p.curl,
          shape: r.h.shape,
          joints,
        };
      });
      known[side] = out;
      settled.set(sign, known);
      return out;
    };
    // Progress along one step of a sign. Where the hand carries on the same way through a key it keeps
    // its speed instead of stopping there; it still comes to rest where it turns back or holds.
    const glide = (u: number, m0: number, m1: number) => {
      const u3 = u * u * u;
      return (
        (u - u3 * (6 - 8 * u + 3 * u * u)) * m0 + u3 * (10 - 15 * u + 6 * u * u) - u3 * (4 - 7 * u + 3 * u * u) * m1
      );
    };
    // The speed to pass key b at, given the steps either side of it (never so fast it overshoots)
    const passing = (before: number, tBefore: number, after: number, tAfter: number) =>
      before * after <= 0 ? 0 : 2 / (tBefore / before + tAfter / after);
    const slope = (speed: number, dt: number, move: number) =>
      Math.abs(move) < 1e-6 ? 0 : Math.min(3, Math.max(0, (speed * dt) / move));
    const turnOf = (a: THREE.Quaternion, b: THREE.Quaternion) => {
      const d = b.clone().multiply(a.clone().invert());
      if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
      const v = new THREE.Vector3(d.x, d.y, d.z);
      const l = v.length();
      return l < 1e-6 ? v.set(0, 0, 0) : v.multiplyScalar((2 * Math.atan2(l, d.w)) / l);
    };
    const placedHand = (sign: AvatarSign, which: 'r' | 'l', t: number, side: Side): HandSample | null => {
      const ks = sign.keys.filter((key) => key[which]);
      const rig = armRig(side);
      if (!ks.length || !rig) return null;
      const hs = settle(sign, ks, which, side, rig);
      const last = ks.length - 1;
      if (t <= ks[0].t) return hs[0];
      if (t >= ks[last].t) return hs[last];
      let i = 0;
      while (i < last - 1 && t >= ks[i + 1].t) i++;
      const A = hs[i];
      const B = hs[i + 1];
      const gapT = (j: number) => Math.max(1e-3, ks[j + 1].t - ks[j].t);
      const dt = gapT(i);
      const u = Math.min(1, Math.max(0, (t - ks[i].t) / dt));
      const before = i > 0 ? hs[i - 1] : null;
      const after = i + 2 <= last ? hs[i + 2] : null;
      const move = (a: HandSample, b: HandSample): Vec3 => [b.pos.x - a.pos.x, b.pos.y - a.pos.y, b.pos.z - a.pos.z];
      const v0: Vec3 = before ? passingVelocity(move(before, A), gapT(i - 1), move(A, B), dt) : [0, 0, 0];
      const v1: Vec3 = after ? passingVelocity(move(A, B), dt, move(B, after), gapT(i + 1)) : [0, 0, 0];
      const pos = new THREE.Vector3(...between(A.pos.toArray() as Vec3, B.pos.toArray() as Vec3, dt, u, v0, v1));
      // Turning, the same way: it carries on through a key if the next turn is about the same axis
      const turn = turnOf(A.q, B.q);
      const size = turn.length();
      const turning = (other: THREE.Vector3) => (size < 1e-6 ? 0 : other.dot(turn) / size);
      const w0 = before ? passing(turning(turnOf(before.q, A.q)), gapT(i - 1), size, dt) : 0;
      const w1 = after ? passing(size, dt, turning(turnOf(B.q, after.q)), gapT(i + 1)) : 0;
      const e = glide(u, slope(w0, dt, size), slope(w1, dt, size));
      // Longer moves swing slightly forward, the way an arm travels, rather than in a ruler line
      const far = A.pos.distanceTo(B.pos);
      if (far > 0.8 * body.unit) pos.z += 0.16 * far * Math.sin(Math.PI * smooth(u)) ** 2;
      const mix = (a: number, b: number) => a + (b - a) * e;
      const swing = mix(A.swing, B.swing);
      const joints = {
        pron: mix(A.joints.pron, B.joints.pron),
        flex: mix(A.joints.flex, B.joints.flex),
        dev: mix(A.joints.dev, B.joints.dev),
      };
      const hand = handFromJoints(rig.build, side, pos, joints, swing);
      return {
        pos,
        q: handQuatFor(side, hand.fingers, hand.palmN),
        joints,
        swing,
        curl: A.curl + (B.curl - A.curl) * e,
        shape: u < 0.4 ? A.shape : B.shape, // a little early: fingers take a moment to follow
      };
    };
    // A hand shape with its straight fingers bent further at the knuckles
    const curledPose = (h: HandSample): HandPose => {
      const p = shapePose(h.shape);
      if (h.curl < 0.03) return p;
      const bend = (f: FingerPose): FingerPose => (f.mcp < 0.6 ? { ...f, mcp: f.mcp + h.curl } : f);
      return { ...p, index: bend(p.index), middle: bend(p.middle), ring: bend(p.ring), pinky: bend(p.pinky) };
    };
    // The skin around one hand shape, as capsules in the hand's own space (palm centre, unscaled)
    interface HandSkin {
      parts: { a: THREE.Vector3; b: THREE.Vector3; r: number }[];
    }
    const skins = new Map<string, HandSkin>();
    const handSkin = (side: Side, h: HandSample): HandSkin => {
      const id = `${side} ${h.shape} ${h.curl < 0.03 ? 0 : h.curl.toFixed(1)}`;
      const known = skins.get(id);
      if (known) return known;
      const hand = mBones[`${side}Hand`]!;
      const bones = Object.keys(FINGER_RADII).flatMap((f) => [1, 2, 3].map((i) => mBones[`${side}Hand${f}${i}`]!));
      const now = bones.map((b) => b.quaternion.clone());
      poseFingers(side, curledPose(h));
      hand.updateMatrixWorld(true);
      const u = body.unit;
      const turn = avatarQuat(hand).invert();
      const wrist = toAvatarSpace(hand);
      const mid = frames[side].Y.clone().multiplyScalar(0.45); // wrist to palm centre, as in armRig
      const local = (v: THREE.Vector3) => v.sub(wrist).applyQuaternion(turn).divideScalar(u).sub(mid);
      const root = mid.clone().negate();
      const parts: HandSkin['parts'] = [];
      for (const f of Object.keys(FINGER_RADII)) {
        const [j1, j2, j3] = [1, 2, 3].map((i) => local(toAvatarSpace(mBones[`${side}Hand${f}${i}`]!)));
        const last = mBones[`${side}Hand${f}3`]!;
        // The fingertip carries on the way the last joint points
        const dir = last.position.clone().applyQuaternion(mRest[`${side}Hand${f}3`].clone().invert()).normalize();
        dir.applyQuaternion(avatarQuat(last)).applyQuaternion(turn);
        const [r1, r2, r3] = FINGER_RADII[f];
        parts.push({ a: j1, b: j2, r: r1 }, { a: j2, b: j3, r: r2 });
        parts.push({ a: j3, b: j3.clone().addScaledVector(dir, TIP_LENGTHS[f] - r3), r: r3 });
        if (f !== 'Thumb') parts.push({ a: root.clone().lerp(j1, 0.25), b: j1, r: PALM_RADIUS });
      }
      bones.forEach((b, i) => b.quaternion.copy(now[i]));
      hand.updateMatrixWorld(true);
      const skin = { parts };
      skins.set(id, skin);
      return skin;
    };
    // Where a placed hand's skin is, in half shoulder widths, after his arm has reached for it
    const skinAt = (side: Side, h: HandSample, shift: THREE.Vector3): Capsule[] => {
      const b = armRig(side)!.build;
      const p = poseArm(b, side, h.pos.clone().add(shift), fingersOf(side, h.q), palmOf(side, h.q), h.swing, true, true);
      const q = handQuatFor(side, p.fingers, p.palmN);
      const u = body.unit;
      const at = p.wrist.clone().addScaledVector(p.fingers, b.palm).divideScalar(u);
      const caps = handSkin(side, h).parts.map(({ a, b: e, r }): Capsule => {
        const A = a.clone().applyQuaternion(q).add(at);
        const B = e.clone().applyQuaternion(q).add(at);
        return [A.x, A.y, A.z, B.x, B.y, B.z, r];
      });
      const E = p.elbow.clone().lerp(p.wrist, 0.35).divideScalar(u);
      const W = p.wrist.clone().divideScalar(u);
      caps.push([E.x, E.y, E.z, W.x, W.y, W.z, FOREARM_RADIUS]);
      return caps;
    };
    // How far each hand is moved through a sign so the two meet at the skin (see utils/handContact.ts)
    const CONTACT_STEP = 0.08;
    interface HandShifts {
      r: Vec[];
      l: Vec[];
    }
    function* planShifts(sign: AvatarSign): Generator<void, HandShifts | null> {
      const end = sign.keys[sign.keys.length - 1]?.t ?? 0;
      const n = Math.ceil(end / CONTACT_STEP) + 1;
      if (!placedHand(sign, 'r', 0, 'Right')) return null;
      yield;
      if (!placedHand(sign, 'l', 0, 'Left')) return null;
      const at = [...Array(n).keys()].map((i) => {
        const t = Math.min(end, i * CONTACT_STEP);
        return { R: placedHand(sign, 'r', t, 'Right'), L: placedHand(sign, 'l', t, 'Left') };
      });
      yield;
      // A hand that holds still stays put; the moving one makes room. Otherwise both give way.
      const travel = (k: 'R' | 'L') => at.reduce((d, m, i) => d + (i ? m[k]!.pos.distanceTo(at[i - 1][k]!.pos) : 0), 0);
      const [tr, tl] = [travel('R'), travel('L')];
      const share = tr + tl < 0.05 * body.unit ? 0.5 : tl < 0.15 * tr ? 1 : tr < 0.15 * tl ? 0 : 0.5;
      const u = body.unit;
      let shift: Vec[] = at.map(() => [0, 0, 0]);
      // Same shape, level with each other, and facing as in a mirror
      const flip = (v: THREE.Vector3) => new THREE.Vector3(-v.x, v.y, v.z);
      const mirrored = at.map(({ R, L }) => {
        const same =
          R!.shape === L!.shape &&
          Math.hypot(R!.pos.y - L!.pos.y, R!.pos.z - L!.pos.z) < 0.12 * u &&
          fingersOf('Right', R!.q).dot(flip(fingersOf('Left', L!.q))) > 0.9 &&
          palmOf('Right', R!.q).dot(flip(palmOf('Left', L!.q))) > 0.85;
        return !same ? null : R!.pos.x < L!.pos.x - 0.05 * u ? ('beside' as const) : ('crossed' as const);
      });
      const moments = () =>
        at.map((m, i) => ({
          R: skinAt('Right', m.R!, new THREE.Vector3(...shift[i]).multiplyScalar(share * u)),
          L: skinAt('Left', m.L!, new THREE.Vector3(...shift[i]).multiplyScalar((share - 1) * u)),
          mirrored: mirrored[i],
        }));
      const plus = (more: Vec[]) => {
        shift = shift.map((v, i) => [v[0] + more[i][0], v[1] + more[i][1], v[2] + more[i][2]]);
      };
      const closer = closeGap(moments());
      if (closer) plus(closer);
      // Smoothing, and his arms' own limits, can leave a little overlap, so look again
      for (let pass = 0; pass < 3; pass++) {
        const more = yield* separateHands(moments());
        if (!more.some((v) => v[0] || v[1] || v[2])) break;
        plus(more);
        if (pass < 2) shift = smoothPath(shift);
      }
      return {
        r: shift.map((v) => [v[0] * share * u, v[1] * share * u, v[2] * share * u]),
        l: shift.map((v) => [v[0] * (share - 1) * u, v[1] * (share - 1) * u, v[2] * (share - 1) * u]),
      };
    }
    // Working it out takes longer than one frame can spare, so it is done a few milliseconds at a
    // time while his arms rise into the sign, and eased in once ready
    interface ContactPlan {
      work: Generator<void, HandShifts | null>;
      shifts: HandShifts | null;
      readyAt: number; // 0 until worked out
    }
    const contacts = new WeakMap<AvatarSign, ContactPlan>();
    const contactPlan = (sign: AvatarSign, spareMs: number): ContactPlan => {
      let plan = contacts.get(sign);
      if (!plan) contacts.set(sign, (plan = { work: planShifts(sign), shifts: null, readyAt: 0 }));
      const stop = performance.now() + spareMs;
      while (!plan.readyAt && performance.now() < stop) {
        const step = plan.work.next();
        if (step.done) {
          plan.shifts = step.value ?? null;
          plan.readyAt = performance.now();
        }
      }
      return plan;
    };
    const sampleHand = (sign: AvatarSign, which: 'r' | 'l', t: number, side: Side): HandSample | null => {
      const h = placedHand(sign, which, t, side);
      const plan = contacts.get(sign);
      const shifts = plan?.shifts?.[which];
      if (!h || !shifts) return h;
      const x = Math.min(shifts.length - 1, Math.max(0, t / CONTACT_STEP));
      const i = Math.min(shifts.length - 1, Math.floor(x));
      const A = shifts[i];
      const B = shifts[Math.min(shifts.length - 1, i + 1)];
      const e = x - i;
      const k = smooth((performance.now() - plan!.readyAt) / 200);
      const by = new THREE.Vector3(A[0] + (B[0] - A[0]) * e, A[1] + (B[1] - A[1]) * e, A[2] + (B[2] - A[2]) * e);
      return { ...h, pos: h.pos.clone().addScaledVector(by, k) };
    };
    interface SignFrame {
      w: number;
      el: number; // seconds since the sign began
      entering: boolean; // still moving into the sign from the pose before it
      holding: boolean;
      R: HandSample | null;
      L: HandSample | null;
      face: FaceExpression;
      mood: FaceExpression | null;
    }
    // The face set by the latest key at time t
    const faceAt = (sign: AvatarSign, t: number): FaceExpression => {
      let f: FaceExpression = 'neutral';
      for (const k of sign.keys) {
        if (k.t > t + 1e-4) break;
        if (k.face) f = k.face;
      }
      return f;
    };
    // Where the sign is now: blend weight, and each hand's target
    // How close the camera can come with his head, his chest and both hands all in the picture
    const SPELLING: AvatarSign = {
      id: 'spelling',
      label: '',
      keys: [SPELL, ...Object.values(LETTER_AIMS).map((a) => a.pos)].map((pos) => ({
        t: 0,
        r: { pos, fingers: [0, 1, 0], palm: [0, 0, 1], shape: 'B' },
      })),
    };
    const closeUp = (signs: Iterable<AvatarSign>): { y: number; z: number } => {
      const far = { y: CAMERA_Y, z: cameraDistance(camera.aspect) };
      if (!body.ready) return far;
      const tan = Math.tan((CAMERA_FOV / 2) * (Math.PI / 180));
      const pts: THREE.Vector3[] = [];
      const add = (p: THREE.Vector3, pad: number) => {
        for (const [dx, dy] of [[-pad, 0], [pad, 0], [0, -pad], [0, pad]]) {
          pts.push(avatarRoot.localToWorld(p.clone().add(new THREE.Vector3(dx * body.unit, dy * body.unit, 0))));
        }
      };
      const at = (x: number, y: number) =>
        new THREE.Vector3(body.origin.x + x * body.unit, body.origin.y + y * body.unit, body.origin.z + 0.4 * body.unit);
      add(at(0, body.chinY + (body.foreheadY - body.chinY) / 0.72), 0.3); // top of the hair
      add(at(0, -0.6), 0.3); // chest
      for (const sign of signs) {
        for (const key of sign.keys) {
          if (key.r) add(bodyPos(key.r.pos), 0.75);
          if (key.l) add(bodyPos(key.l.pos), 0.75);
        }
      }
      // Seen from far away, the middle of everything; then as near as every point allows
      let y = 0;
      let z = far.z;
      for (let i = 0; i < 4; i++) {
        const slopes = pts.map((p) => p.y / (z - p.z));
        y = ((Math.max(...slopes) + Math.min(...slopes)) / 2) * z;
        z = Math.max(...pts.map((p) => p.z + Math.max(Math.abs(p.y - y) / tan, Math.abs(p.x) / (tan * camera.aspect))));
      }
      return z >= far.z ? far : { y, z };
    };
    const shot = { y: CAMERA_Y, z: camera.position.z, aimY: CAMERA_Y, aimZ: camera.position.z, until: -Infinity };
    // Everything signed since the close-up began. The picture fits all of it, so the camera
    // holds still through a sentence and only backs off if a wider sign comes along.
    const signed = new Set<AvatarSign>();
    let framed = { y: CAMERA_Y, z: camera.position.z, count: 0, aspect: 0 };
    let stepEnds = -Infinity;
    let letterFramed = -Infinity;
    const unsubscribeSteps = onSentenceStep((seconds) => {
      stepEnds = performance.now() / 1000 + seconds;
    });
    const moveCamera = (now: number) => {
      // Mid-sentence, stay close until the next step has had time to begin
      if (now > shot.until && now > stepEnds + 0.5 && signed.size) {
        signed.clear();
        framed.count = 0;
      }
      if (play.sign && !play.sign.id.startsWith('letter-')) {
        signed.add(play.sign);
        shot.until = now + CLOSE_UP_HOLD;
      }
      // A new letter counts even while the sign before it is still easing away
      if (letterAtRef.current > letterFramed && letterAtRef.current + CLOSE_UP_HOLD > now) {
        letterFramed = letterAtRef.current;
        signed.add(SPELLING);
        shot.until = Math.max(shot.until, letterFramed + CLOSE_UP_HOLD);
      }
      if (body.ready && (framed.count !== signed.size || framed.aspect !== camera.aspect)) {
        framed = { ...closeUp(signed), count: signed.size, aspect: camera.aspect };
      }
      const near = signed.size > 0 && body.ready && !motionReduced();
      const goal = near ? framed : { y: CAMERA_Y, z: cameraDistance(camera.aspect) };
      // Two gentle steps, so the camera starts softly as well as stopping softly
      const f = ease(0.09);
      shot.aimY += (goal.y - shot.aimY) * f;
      shot.aimZ += (goal.z - shot.aimZ) * f;
      shot.y += (shot.aimY - shot.y) * f;
      shot.z += (shot.aimZ - shot.z) * f;
      camera.position.set(0, shot.y, shot.z);
    };

    const sampleSign = (now: number): SignFrame | null => {
      const sign = play.sign;
      if (!sign || !modelReady) return null;
      if (!body.ready) measureBody();
      if (!frames.Right.ready) measureHand('Right');
      if (!frames.Left.ready) measureHand('Left');
      if (!body.ready || !frames.Right.ready) return null;
      // A long phrase can take a few frames to work out: wait for it, arms still, rather than skip ahead
      if (now - play.start < 250 && !prepare(sign, performance.now() + 6)) {
        play.start = now;
        return { w: 0, el: 0, entering: true, holding: true, R: null, L: null, face: 'neutral', mood: sign.mood ?? null };
      }
      const el = (now - play.start) / 1000;
      const last = sign.keys[sign.keys.length - 1]?.t ?? 0;
      const overlap = startOverlap(sign);
      const signed = Math.max(play.lead, play.lead - overlap + last / play.speed);
      // A letter has come up: the wait is over, and the hands move on to it
      if (play.hold && el > signed && !restRef.current.on) play.hold = Math.min(play.hold, el - signed);
      const playEnd = signed + play.hold;
      if (el >= playEnd + SIGN_EASE_OUT) {
        play.sign = null;
        setSigningLabel(null);
        return null;
      }
      const t = Math.min(last, Math.max(0, (el - play.lead + overlap) * play.speed));
      if (frames.Left.ready) contactPlan(sign, 4);
      const w = el < play.lead ? gentle(el / play.lead) : el > playEnd ? 1 - gentle((el - playEnd) / SIGN_EASE_OUT) : 1;
      return {
        w,
        el,
        entering: el < play.lead,
        holding: el <= playEnd,
        R: sampleHand(sign, 'r', t, 'Right'),
        L: frames.Left.ready ? sampleHand(sign, 'l', t, 'Left') : null,
        face: faceAt(sign, t),
        mood: sign.mood ?? null,
      };
    };

    // A sentence's mood (from Talk), held across its signs and spelled words
    let sentenceMood: FaceExpression | null = null;
    const unsubscribeMood = onAvatarMood((m) => {
      sentenceMood = m;
    });
    // The face she should make now: the sign's own face, with a question's brows and head over it
    const faceTarget = (sf: SignFrame | null): FaceParams => {
      const base = { ...EXPRESSIONS[sf && sf.holding ? sf.face : 'neutral'] };
      const mood = sf?.mood ?? sentenceMood;
      if (mood && base.nod === 0 && base.shake === 0) {
        const m = EXPRESSIONS[mood];
        base.raise = m.raise;
        base.inner = m.inner;
        base.tilt = m.tilt;
      }
      return base;
    };
    const LEFT_FINGER_BONES = [
      ...FINGER_NAMES.flatMap((n) => [1, 2, 3].map((j) => `LeftHand${n}${j}`)),
      'LeftHandThumb1',
      'LeftHandThumb2',
      'LeftHandThumb3',
    ];
    // Letters that point sideways or down (G, H, P, Q) or show side-on (C, O): her arm turns the hand
    // Easing by time, not frames: `f` is the step at 60 frames a second, so hand shapes finish
    // just as quickly on a slow phone as on a fast computer
    let frameDt = 1 / 60;
    let lastFrameAt = 0;
    const ease = (f: number) => 1 - Math.pow(1 - f, frameDt * 60);
    // Resting arms: the right arm eases down to hang like the left one (between and after words)
    const REST_ARM = [75, 0, 0];
    const restState = { w: 0, t: 0 };
    const applyRest = (on: boolean, now: number) => {
      const dt = restState.t ? Math.min(0.2, now - restState.t) : 0;
      restState.t = now;
      restState.w += ((on ? 1 : 0) - restState.w) * (1 - Math.exp(-dt * 7));
      if (restState.w < 0.002 || !modelReady) return;
      const D = Math.PI / 180;
      const names = ['RightArm', 'RightForeArm', 'RightHand'];
      const saved = names.map((n) => mBones[n]?.quaternion.clone());
      setBone('RightArm', REST_ARM[0] * D, REST_ARM[1] * D, REST_ARM[2] * D);
      setBone('RightForeArm', 0, 0, 0);
      setBone('RightHand', 0, 0, 0);
      const w = smooth(restState.w);
      names.forEach((n, i) => {
        const b = mBones[n];
        const s0 = saved[i];
        if (b && s0) b.quaternion.copy(s0.slerp(b.quaternion, w));
      });
    };
    const aimSwivel = { of: null as (typeof LETTER_AIMS)[string] | null, v: 0 };
    const aimState = { w: 0, last: null as (typeof LETTER_AIMS)[string] | null, t: 0 };
    const applyLetterAim = (aim: (typeof LETTER_AIMS)[string] | undefined, now: number) => {
      const dt = aimState.t ? Math.min(0.2, now - aimState.t) : 0;
      aimState.t = now;
      if (aim) aimState.last = aim;
      aimState.w += ((aim ? 1 : 0) - aimState.w) * (1 - Math.exp(-dt * 9));
      const a = aimState.last;
      if (!a || aimState.w < 0.002) return;
      if (!body.ready) measureBody();
      if (!body.ready || !frames.Right.ready) return;
      avatarRoot.updateMatrixWorld(true);
      const fingers = bodyDir(a.fingers);
      const pos = bodyPos(a.pos);
      const palmN = bodyDir(a.palm);
      const rig = armRig('Right');
      if (!rig) return;
      if (aimSwivel.of !== a) {
        aimSwivel.of = a;
        aimSwivel.v = settleArm(rig.build, 'Right', pos, fingers, palmN).swivel;
      }
      const saved = ARM_BONES.map((n) => mBones['Right' + n]?.quaternion.clone());
      applyArm('Right', rig, poseArm(rig.build, 'Right', pos, fingers, palmN, aimSwivel.v));
      const w = smooth(aimState.w);
      ARM_BONES.forEach((n, i) => {
        const b = mBones['Right' + n];
        const s0 = saved[i];
        if (b && s0) b.quaternion.copy(s0.slerp(b.quaternion, w));
      });
    };

    // Fingers follow their next shape through two trailing poses, so they speed up and slow down
    // like real ones instead of setting off at full speed
    const easePose = (cur: HandPose, aims: HandPose[], tgt: HandPose, f: number) => {
      lerpPose(aims[0], tgt, ease(f));
      lerpPose(aims[1], aims[0], ease(f));
      lerpPose(cur, aims[1], ease(f));
    };
    const copyPose = (p: HandPose): HandPose => JSON.parse(JSON.stringify(p));
    const leftAims = [copyPose(leftPose), copyPose(leftPose)];
    const rightAims = [copyPose(currentPoseRef.current), copyPose(currentPoseRef.current)];

    // ---- The rest of his body, moving with his hands ----
    const moveBody = bodyMotion();
    const bodyNow = { headX: 0, headY: 0, headZ: 0, chest: new THREE.Vector3(), head: new THREE.Vector3() };
    const bodyRest = { ready: false, chest: new THREE.Vector3(), head: new THREE.Vector3() };
    // Turns a bone from its built pose, about directions of the avatar rather than of the bone
    const turnBody = (name: string, x: number, y: number, z: number) => {
      const b = mBones[name];
      const r = mRest[name];
      if (!b?.parent || !r) return;
      const p = avatarQuat(b.parent);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'XYZ'));
      b.quaternion.copy(p.clone().invert().multiply(q).multiply(p).multiply(r));
      b.updateMatrixWorld(true);
    };
    const applyBody = (sf: SignFrame | null, now: number) => {
      // His arms and face are measured once, standing still; only then may he move
      if (!body.ready || !armRig('Right') || !armRig('Left') || !mBones.Spine2 || !mBones.Head) return;
      avatarRoot.updateMatrixWorld(true);
      if (!bodyRest.ready) {
        bodyRest.chest.copy(toAvatarSpace(mBones.Spine2));
        bodyRest.head.copy(toAvatarSpace(mBones.Head));
        bodyRest.ready = true;
      }
      const at = (h: HandSample | null | undefined, side: Side): HandAt | null =>
        h && sf?.holding
          ? {
              out: ((h.pos.x - body.origin.x) / body.unit) * (side === 'Right' ? -1 : 1),
              up: (h.pos.y - body.origin.y) / body.unit,
              forward: (h.pos.z - body.origin.z) / body.unit,
            }
          : null;
      const m = moveBody({ Right: at(sf?.R, 'Right'), Left: at(sf?.L, 'Left') }, now, Math.min(0.1, frameDt), motionReduced());
      turnBody('Spine', m.lean * 0.4, m.turn * 0.4, m.tip * 0.4);
      turnBody('Spine1', m.lean * 0.6, m.turn * 0.6, m.tip * 0.6);
      turnBody('RightShoulder', 0, m.shoulder.Right.forward, -m.shoulder.Right.lift);
      turnBody('LeftShoulder', 0, -m.shoulder.Left.forward, m.shoulder.Left.lift);
      // His head stays steadier than his chest, and follows his hands a little
      bodyNow.headX = m.headNod - m.lean * 0.7;
      bodyNow.headY = m.headTurn - m.turn * 0.7;
      bodyNow.headZ = -m.tip * 0.7;
      setBone('LeftEye', m.eyes.y, m.eyes.x, 0);
      setBone('RightEye', m.eyes.y, m.eyes.x, 0);
      bodyNow.chest.copy(toAvatarSpace(mBones.Spine2)).sub(bodyRest.chest);
      bodyNow.head.copy(toAvatarSpace(mBones.Head)).sub(bodyRest.head);
    };
    // How far a spot on or in front of his body has moved with it, so CHIN still lands on his chin
    const bodyShift = (p: THREE.Vector3) => {
      const y = (p.y - body.origin.y) / body.unit;
      const k = smooth((y - REF.shoulderY) / Math.max(0.1, body.chinY - REF.shoulderY));
      return bodyNow.chest.clone().lerp(bodyNow.head, k);
    };
    // His arm, from where his shoulder is now
    const rigNow = (side: Side, rig: ArmRig): ArmRig => ({
      ...rig,
      build: { ...rig.build, shoulder: toAvatarSpace(mBones[`${side}Arm`]!) },
    });

    // Turns a joint from one pose toward another that is itself moving. When they are about half a turn
    // apart the shorter way round can change partway; this keeps to the way it set off.
    const heading: Record<string, { move: number; q: THREE.Quaternion }> = {};
    const turnToward = (name: string, from: THREE.Quaternion, to: THREE.Quaternion, w: number, move: number) => {
      const last = heading[name];
      const q = to.clone();
      if (q.dot(last?.move === move ? last.q : from) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      heading[name] = { move, q };
      const half = Math.acos(Math.min(1, Math.max(-1, from.dot(q))));
      const s = Math.sin(half);
      const [a, b] = s < 1e-3 ? [1 - w, w] : [Math.sin((1 - w) * half) / s, Math.sin(w * half) / s];
      return q
        .set(a * from.x + b * q.x, a * from.y + b * q.y, a * from.z + b * q.z, a * from.w + b * q.w)
        .normalize();
    };

    // Blend the sign's arm poses over the letter pose already set this frame
    const applySign = (sf: SignFrame) => {
      avatarRoot.updateMatrixWorld(true);
      const sides: [Side, HandSample | null][] = [
        ['Right', sf.R],
        ['Left', sf.L],
      ];
      for (const [side, smp] of sides) {
        const rig = armRig(side);
        if (!rig) continue;
        const from = ARM_BONES.map((n) => (sf.entering ? carried(side + n, sf.el) : undefined));
        if (!smp) {
          // An arm this sign doesn't use settles from the last one instead of dropping
          ARM_BONES.forEach((n, i) => {
            const b = mBones[side + n];
            if (b && from[i]) b.quaternion.copy(from[i]!.clone().slerp(b.quaternion, sf.w));
          });
          continue;
        }
        const saved = ARM_BONES.map((n, i) => from[i]?.clone() ?? mBones[side + n]?.quaternion.clone());
        const now = rigNow(side, rig);
        const at = smp.pos.clone().add(bodyShift(smp.pos));
        applyArm(side, now, poseArm(now.build, side, at, fingersOf(side, smp.q), palmOf(side, smp.q), smp.swing, true, true));
        ARM_BONES.forEach((n, i) => {
          const b = mBones[side + n];
          const s0 = saved[i];
          if (b && s0) b.quaternion.copy(turnToward(side + n, s0, b.quaternion, sf.w, play.start + (sf.holding ? 0 : 0.5)));
        });
      }
    };
    // The left hand's shape eases in from his relaxed hand, stays through signs that follow on, and
    // eases back afterwards
    const leftShape = new Follow(13);
    const applyLeftShape = (sf: SignFrame | null) => {
      if (!frames.Left.ready) return;
      const used = !!sf?.L && sf.holding;
      if (sf?.L) easePose(leftPose, leftAims, curledPose(sf.L), 0.34);
      const leftShapeW = leftShape.to(used ? 1 : 0, Math.min(0.1, frameDt));
      if (leftShapeW < 0.002 && !used) {
        if (leftShapeW) for (const n of LEFT_FINGER_BONES) if (mBones[n] && mRest[n]) mBones[n].quaternion.copy(mRest[n]);
        leftShape.rest();
        return;
      }
      poseFingers('Left', leftPose);
      for (const n of LEFT_FINGER_BONES) {
        const b = mBones[n];
        const r = mRest[n];
        if (b && r) b.quaternion.copy(r.clone().slerp(b.quaternion, leftShapeW));
      }
    };

    // 6. Smooth Lerp Animation Loop
    let animationFrameId: number;
    let onScreen = true;
    let lastDrawn = 0;
    let busyUntil = 0;
    let lastTarget = targetPoseRef.current;
    let lastLetter = shownLetterRef.current;
    const signingNow = () => !!play.sign || !modelReady;
    const visibility = new IntersectionObserver((entries) => {
      for (const e of entries) onScreen = e.isIntersecting;
    });
    visibility.observe(container);

    const lerp = (start: number, end: number, factor: number) => start + (end - start) * factor;

    const lerpPose = (cur: HandPose, tgt: HandPose, f: number) => {
      // Fingers don't move as one block: the thumb and index lead, the little finger trails
      const [thumb, index, middle, ring, pinky] = [1.1, 1.1, 1, 0.9, 0.82].map((k) => 1 - Math.pow(1 - f, k));
      // Wrist
      cur.wrist.pitch = lerp(cur.wrist.pitch, tgt.wrist.pitch, f);
      cur.wrist.yaw = lerp(cur.wrist.yaw, tgt.wrist.yaw, f);
      cur.wrist.roll = lerp(cur.wrist.roll, tgt.wrist.roll, f);

      // Thumb
      cur.thumb.cmcSpread = lerp(cur.thumb.cmcSpread, tgt.thumb.cmcSpread, thumb);
      cur.thumb.cmcOpposition = lerp(cur.thumb.cmcOpposition, tgt.thumb.cmcOpposition, thumb);
      cur.thumb.cmcForward = lerp(cur.thumb.cmcForward || 0, tgt.thumb.cmcForward || 0, thumb);
      cur.thumb.mcp = lerp(cur.thumb.mcp, tgt.thumb.mcp, thumb);
      cur.thumb.ip = lerp(cur.thumb.ip, tgt.thumb.ip, thumb);

      // Index
      cur.index.spread = lerp(cur.index.spread, tgt.index.spread, index);
      cur.index.mcp = lerp(cur.index.mcp, tgt.index.mcp, index);
      cur.index.pip = lerp(cur.index.pip, tgt.index.pip, index);
      cur.index.dip = lerp(cur.index.dip, tgt.index.dip, index);
      cur.index.cross = lerp(cur.index.cross || 0, tgt.index.cross || 0, index);

      // Middle
      cur.middle.spread = lerp(cur.middle.spread, tgt.middle.spread, middle);
      cur.middle.mcp = lerp(cur.middle.mcp, tgt.middle.mcp, middle);
      cur.middle.pip = lerp(cur.middle.pip, tgt.middle.pip, middle);
      cur.middle.dip = lerp(cur.middle.dip, tgt.middle.dip, middle);
      cur.middle.cross = lerp(cur.middle.cross || 0, tgt.middle.cross || 0, middle);

      // Ring
      cur.ring.spread = lerp(cur.ring.spread, tgt.ring.spread, ring);
      cur.ring.mcp = lerp(cur.ring.mcp, tgt.ring.mcp, ring);
      cur.ring.pip = lerp(cur.ring.pip, tgt.ring.pip, ring);
      cur.ring.dip = lerp(cur.ring.dip, tgt.ring.dip, ring);

      // Pinky
      cur.pinky.spread = lerp(cur.pinky.spread, tgt.pinky.spread, pinky);
      cur.pinky.mcp = lerp(cur.pinky.mcp, tgt.pinky.mcp, pinky);
      cur.pinky.pip = lerp(cur.pinky.pip, tgt.pinky.pip, pinky);
      cur.pinky.dip = lerp(cur.pinky.dip, tgt.pinky.dip, pinky);
    };

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      // Save the computer's effort: draw nothing while the avatar is off screen, and draw at half
      // speed while he is only standing still (no sign playing, and the glove hasn't changed lately)
      if (!onScreen) return;
      const nowS = performance.now() / 1000;
      if (signingNow() || targetPoseRef.current !== lastTarget || shownLetterRef.current !== lastLetter) {
        lastTarget = targetPoseRef.current;
        lastLetter = shownLetterRef.current;
        busyUntil = nowS + 2;
      }
      if (nowS > busyUntil && nowS - lastDrawn < 1 / 31) return;
      lastDrawn = nowS;
      const frameAt = performance.now() / 1000;
      if (lastFrameAt) frameDt = Math.min(0.25, frameAt - lastFrameAt);
      lastFrameAt = frameAt;
      // If the device stalls for a moment, he carries on from where he was instead of jumping ahead
      if (play.sign && frameDt > 0.12) play.start = Math.min(frameAt * 1000, play.start + (frameDt - 0.034) * 1000);

      // A whole sign in progress takes over the arms and sets the hand shape
      const signFrame = sampleSign(performance.now());
      // Read from the ref: this loop is set up once, so the state itself would never change here
      const atRest = restRef.current.on;
      const shapeTarget =
        signFrame && signFrame.holding && signFrame.R
          ? curledPose(signFrame.R)
          : atRest
            ? shapePose('REST')
            : targetPoseRef.current;

      // Smooth joint interpolation (0.15 = quick, natural fingerspelling transition)
      easePose(currentPoseRef.current, rightAims, shapeTarget, signFrame ? 0.36 : 0.28);
      const pose = currentPoseRef.current;

      // Gentle idle life: a slow head tilt and breathing
      const tNow = performance.now() * 0.001;
      headGroup.rotation.z = Math.sin(tNow * 0.7) * 0.03;
      headGroup.rotation.y = Math.sin(tNow * 0.45) * 0.05;
      torso.scale.y = 1 + Math.sin(tNow * 1.6) * 0.008;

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

      placeUpperArm();
      if (modelReady) {
        applyBody(signFrame, tNow);
        poseMichelle(pose);
        applyRest(atRest, tNow);
        applyLetterAim(signFrame || atRest ? undefined : LETTER_AIMS[shownLetterRef.current ?? ''], tNow);
        if (signFrame) applySign(signFrame);
        applyLeftShape(signFrame);
        updateFace(faceTarget(signFrame), tNow);
        if (mBones.Head) {
          // Idle drift, plus the face's head moves: tilt, a nod for yes, a shake for no
          setBone(
            'Head',
            bodyNow.headX + Math.sin(tNow * 0.5) * 0.03 + face.tilt + face.nod * Math.sin(tNow * 9) * 0.13,
            bodyNow.headY + Math.sin(tNow * 0.45) * 0.05 + face.shake * Math.sin(tNow * 8) * 0.28,
            bodyNow.headZ + Math.sin(tNow * 0.7) * 0.03
          );
        }
        trailArms(tNow);
        prepareNext();
      }
      moveCamera(performance.now() / 1000);
      renderer.render(scene, camera);
    };

    animate();

    // 7. Resize Observer
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: w, height: h } = entry.contentRect;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          // A new panel size is framed at once, not glided to
          shot.z = shot.aimZ = cameraDistance(camera.aspect);
          shot.y = shot.aimY = CAMERA_Y;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          renderer.render(scene, camera); // resizing wipes the picture, and the next frame may be skipped
        }
      }
    });
    resizeObserver.observe(container);

    // Cleanup
    return () => {
      disposed = true;
      unsubscribeSigns();
      unsubscribePrepare();
      unsubscribeMood();
      unsubscribeSteps();
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      visibility.disconnect();

      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      // The graphics context is kept for the next time the avatar box opens
      stagesMounted--;
    };
  }, []);

  // Find descriptive text for active letter
  const activeLetterObj = ASL_RULES.find(
    (r) => r.letter.toLowerCase() === (activeLetterDisplay || '').toLowerCase()
  );

  const lettersAlphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

  // Finger flex bar percentages
  const getPct = (val: number) => Math.min(100, Math.max(0, Math.round((val / 1023) * 100)));

  return (
    <div className="panel flex flex-col overflow-hidden">
      {/* 3D Model Header */}
      <div className="panel-head px-5 pt-4 !pb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="panel-icon" aria-hidden="true">
            <Compass />
          </div>
          <div>
            <h3 className="panel-title">ASL Signing Avatar</h3>
            {activeLetterDisplay && !resting && !signingLabel && activeLetterObj?.description && (
              <p className="panel-sub line-clamp-2">{activeLetterObj.description}</p>
            )}
          </div>
        </div>

      </div>

      {/* 3D WebGL Canvas Viewport */}
      <div
        data-avatar-stage
        className={`relative w-full ${large ? 'h-[380px] sm:h-[480px] lg:h-[560px]' : 'h-[380px]'} bg-white border-y border-slate-200 overflow-hidden`}
      >
        {/* Three.js Mount Container */}
        <div ref={mountRef} className="w-full h-full" />
        {!avatarShown && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none" role="status">
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/90 border border-slate-200 text-[13px] font-semibold text-slate-600">
              <span className="w-4 h-4 rounded-full border-2 border-slate-300 border-t-[#ff5b2e] animate-spin" aria-hidden="true" />
              Loading the avatar…
            </div>
          </div>
        )}

        {/* Floating Active Letter Holographic Badge */}
        <div className="absolute top-3.5 left-4 pointer-events-none" aria-live="polite">
          {signingLabel ? (
            <div className="bg-white/90 backdrop-blur-md border border-signal-200 rounded-2xl px-3 py-2.5 shadow-md">
              <div className="text-[10px] uppercase font-bold text-signal-700 tracking-wider">Signing</div>
              <div className="font-display text-lg font-extrabold text-slate-900 leading-tight">{signingLabel}</div>
            </div>
          ) : activeLetterDisplay && !resting ? (
            <div className="bg-white/90 backdrop-blur-md border border-signal-200 rounded-2xl p-2 shadow-md">
              <div
                data-sign-label
                className={`min-w-10 min-h-10 rounded-xl bg-signal-50 border border-signal-200 flex items-center justify-center text-center font-extrabold text-signal-700 ${
                  activeLetterDisplay.length > 2
                    ? 'max-w-32 sm:max-w-52 px-2 py-1 text-sm sm:text-lg leading-tight [overflow-wrap:anywhere]'
                    : 'text-2xl'
                }`}
              >
                {activeLetterDisplay.toUpperCase()}
              </div>
            </div>
          ) : resting ? null : (
            <div className="bg-white/90 backdrop-blur-md border border-slate-200 rounded-2xl px-3 py-2 text-xs text-slate-600">
              No letter yet
            </div>
          )}
        </div>

      </div>

      {/* Interactive ASL Letter Selector Ribbon to trigger animated transitions */}
      <div data-tour="letters" className="px-4 py-2.5 bg-[#f7f8fa]">
        <div className="text-[12px] font-semibold text-slate-600 mb-1.5">Show a letter</div>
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
                    : 'bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 border border-slate-200'
                }`}
              >
                {char}
              </button>
            );
          })}
        </div>
      </div>

      {/* Hardware Telemetry Bar (A0–A4 flex pins) */}
      {showReadings && <div className="grid grid-cols-5 gap-2 p-3 bg-[#f7f8fa] border-t border-slate-200 text-center">
        {[
          { id: 'thumb', name: 'Thumb', pin: 'A0', var: 'a', val: sensors.a, color: '#0284c7' },
          { id: 'index', name: 'Index', pin: 'A1', var: 'c', val: sensors.c, color: '#0d9488' },
          { id: 'middle', name: 'Middle', pin: 'A2', var: 'd', val: sensors.d, color: '#16a34a' },
          { id: 'ring', name: 'Ring', pin: 'A3', var: 'b', val: sensors.b, color: '#d97706' },
          { id: 'pinky', name: 'Pinky', pin: 'A4', var: 'e', val: sensors.e, color: '#9333ea' },
        ].map((f) => {
          const zone = zoneName(f.val);
          const isHigh = zone !== 'Straight';
          return (
            <div key={f.id} className="bg-white rounded-xl p-1.5 border border-slate-200">
              <div className="text-[10px] font-bold text-slate-700 truncate">
                {f.name} <span className="text-slate-500">({f.pin})</span>
              </div>
              <div className="my-1 h-1 w-full bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="bar-glide h-full rounded-full"
                  style={{
                    width: `${getPct(f.val)}%`,
                    backgroundColor: f.color,
                  }}
                />
              </div>
              <div className="font-mono text-[11px] font-semibold text-slate-900"><AnimatedNumber value={f.val} /></div>
              <div className={`text-[9px] ${isHigh ? 'text-emerald-700' : 'text-slate-500'}`}>
                {zone}
              </div>
            </div>
          );
        })}
      </div>}
    </div>
  );
};
