/**
 * Natural arm poses for the signing avatar.
 *
 * Given where a palm should be and which way it should face, this finds an elbow position that
 * keeps the wrist and forearm comfortable, and never bends a joint further than a real one goes:
 * if a hand can't quite face the way it was asked to, it gets as close as a person could.
 *
 * Everything is in the avatar's own space: y up, z toward the viewer, his right side at -x.
 */
import * as THREE from 'three';

export type ArmSide = 'Right' | 'Left';

export interface ArmBuild {
  /** Shoulder joint */
  shoulder: THREE.Vector3;
  upper: number;
  fore: number;
  /** Wrist to the middle of the palm */
  palm: number;
  /** Half his shoulder width, and the middle of his chest: the measure for his body's outline */
  unit: number;
  origin: THREE.Vector3;
  chinY: number;
  faceZ: number;
}

export interface ArmPose {
  elbow: THREE.Vector3;
  wrist: THREE.Vector3;
  /** The axis the elbow bends around */
  hinge: THREE.Vector3;
  /** Where the fingers point and the palm faces, after the joint limits */
  fingers: THREE.Vector3;
  palmN: THREE.Vector3;
  flex: number;
  dev: number;
  pron: number;
  /** How far the elbow is swung out from hanging down, all told (radians) */
  swing: number;
  /** Bend the wrist couldn't manage, left for the knuckles to finish (radians) */
  curl: number;
}

const D = Math.PI / 180;
/** Joint ranges in degrees: comfortable, and the most a hand can do */
export const LIMITS = {
  flex: { soft: 40, max: 72 }, // toward the palm
  ext: { soft: 40, max: 65 }, // toward the back of the hand
  radial: { soft: 12, max: 22 }, // toward the thumb
  ulnar: { soft: 20, max: 35 }, // toward the little finger
  pron: { soft: 60, max: 88 }, // palm turned down / up from thumb-up
};
const CURL_MAX = 50; // how much of a bend straight fingers take over at the knuckles
const ELBOW_OUT = 75 * D; // how far out it swings with the hand straight up
const ELBOW_MIN = 20 * D; // the tightest the elbow folds

const AHEAD = new THREE.Vector3(0, 0, 1);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** +1 / -1: the x direction toward his midline */
const inward = (side: ArmSide) => (side === 'Right' ? 1 : -1);

/** Reaching up, the elbow swings out to his side: how far, for a wrist here (radians) */
function raised(b: ArmBuild, wrist: THREE.Vector3): number {
  const up = clamp((wrist.clone().sub(b.shoulder).normalize().y - 0.35) / 0.65, 0, 1);
  return ELBOW_OUT * up * up * (3 - 2 * up);
}

/** Elbow and wrist for a wrist target, with the elbow swung `swing` radians out from hanging down */
function reach(b: ArmBuild, side: ArmSide, target: THREE.Vector3, swing: number) {
  const m = inward(side);
  const n = target.clone().sub(b.shoulder);
  const min = Math.sqrt(b.upper ** 2 + b.fore ** 2 - 2 * b.upper * b.fore * Math.cos(ELBOW_MIN));
  const d = clamp(n.length(), min, (b.upper + b.fore) * 0.995);
  n.normalize();
  // With the hand straight ahead the elbow hangs down and a little out. For any other direction that
  // is carried round with the arm, so it changes smoothly everywhere a hand can go, over his head
  // included. (Its one undefined direction is straight behind his back.)
  const u = new THREE.Vector3(-m * 0.45, -1, 0).normalize();
  if (n.z > -0.999) u.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(AHEAD, n));
  u.applyAxisAngle(n, -m * swing);
  const cosA = clamp((b.upper ** 2 + d * d - b.fore ** 2) / (2 * b.upper * d), -1, 1);
  const elbow = b.shoulder
    .clone()
    .addScaledVector(n, b.upper * cosA)
    .addScaledVector(u, b.upper * Math.sqrt(1 - cosA * cosA));
  const wrist = b.shoulder.clone().addScaledVector(n, d);
  return { elbow, wrist, hinge: new THREE.Vector3().crossVectors(u, n).normalize() };
}

/** How far the wrist bends and the forearm turns for this hand on this forearm (radians) */
function jointAngles(side: ArmSide, f: THREE.Vector3, hinge: THREE.Vector3, fingers: THREE.Vector3, palmN: THREE.Vector3) {
  const m = inward(side);
  const thumbUp = hinge.clone().multiplyScalar(-m); // palm direction with the thumb up
  const p = palmN.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(fingers, f));
  p.addScaledVector(f, -p.dot(f)).normalize();
  const pron = -m * Math.atan2(new THREE.Vector3().crossVectors(thumbUp, p).dot(f), thumbUp.dot(p));
  const q = new THREE.Vector3().crossVectors(f, p);
  return {
    pron,
    flex: Math.atan2(fingers.dot(p), fingers.dot(f)),
    dev: m * Math.asin(clamp(fingers.dot(q), -1, 1)),
  };
}

const over = (x: number, soft: number, max: number) => {
  const a = Math.abs(x) / D;
  return a <= soft ? 0 : ((a - soft) / (max - soft)) ** 2 + (a > max ? ((a - max) / 12) ** 2 : 0);
};

/** Moves a point out of his body (torso and head outlines); returns how far it had to go */
export function clearBody(b: ArmBuild, p: THREE.Vector3, margin: number): number {
  let moved = 0;
  const shapes: [number, number, number, number][] = [
    // centre y, then half-widths x, y, z — in half shoulder widths from mid-chest
    [-0.7, 0.78, 1.35, b.faceZ + 0.04],
    [b.chinY + 0.55, 0.42, 0.72, b.faceZ - 0.04],
  ];
  for (const [cy, rx, ry, rz] of shapes) {
    const x = (p.x - b.origin.x) / b.unit;
    const y = (p.y - b.origin.y) / b.unit - cy;
    const z = (p.z - b.origin.z) / b.unit;
    const k = Math.hypot(x / (rx + margin), y / (ry + margin), z / (rz + margin));
    if (k >= 1 || k < 1e-4) continue;
    // Out through the front, where hands belong
    const front = (rz + margin) * Math.sqrt(Math.max(0, 1 - (x / (rx + margin)) ** 2 - (y / (ry + margin)) ** 2));
    if (front > z) {
      p.z += (front - z) * b.unit;
      moved += front - z;
    }
  }
  return moved;
}

/**
 * The arm for a palm target at a given elbow swing, kept within the joint limits and out of his body.
 * A pose he holds adds the swing of a raised arm to `swivel`. A moving arm (`moving`) gives the whole
 * swing itself: worked out from the hand's height, it would all happen in the instant the hand passes
 * his shoulder.
 */
export function poseArm(
  b: ArmBuild,
  side: ArmSide,
  palmAt: THREE.Vector3,
  fingersWanted: THREE.Vector3,
  palmWanted: THREE.Vector3,
  swivel: number,
  limit = true,
  moving = false,
  before?: number // how far the forearm was turned in the pose before this one
): ArmPose {
  const m = inward(side);
  const target = palmAt.clone();
  const fingers = fingersWanted.clone().normalize();
  const palmN = palmWanted.clone().addScaledVector(fingers, -palmWanted.dot(fingers)).normalize();
  const swingAt = (wrist: THREE.Vector3) => swivel + (moving ? 0 : raised(b, wrist));
  let wrist = target.clone().addScaledVector(fingers, -b.palm);
  let swing = swingAt(wrist);
  let r = reach(b, side, wrist, swing);
  let a = { pron: 0, flex: 0, dev: 0 };
  let curl = 0;
  for (let i = 0; i < 4; i++) {
    const f = r.wrist.clone().sub(r.elbow).normalize();
    a = jointAngles(side, f, r.hinge, fingersWanted.clone().normalize(), palmWanted.clone().addScaledVector(fingersWanted, -palmWanted.dot(fingersWanted) / fingersWanted.lengthSq()).normalize());
    if (!limit) break;
    // Past its limit both ways round, the forearm stays on the side it was already turned to
    if (before !== undefined && Math.abs(a.pron) > 110 * D && Math.abs(before) > 30 * D && a.pron * before < 0) a.pron += 2 * Math.PI * Math.sign(before);
    curl = clamp(a.flex - LIMITS.flex.soft * D * 1.4, 0, CURL_MAX * D);
    a.flex -= curl;
    a.pron = clamp(a.pron, -LIMITS.pron.max * D, LIMITS.pron.max * D);
    a.flex = clamp(a.flex, -LIMITS.ext.max * D, LIMITS.flex.max * D);
    a.dev = clamp(a.dev, -LIMITS.ulnar.max * D, LIMITS.radial.max * D);
    // The hand those joint angles give
    const p0 = r.hinge.clone().multiplyScalar(-m).applyAxisAngle(f, -m * a.pron);
    const q0 = new THREE.Vector3().crossVectors(f, p0);
    fingers
      .copy(f)
      .multiplyScalar(Math.cos(a.dev) * Math.cos(a.flex))
      .addScaledVector(p0, Math.cos(a.dev) * Math.sin(a.flex))
      .addScaledVector(q0, m * Math.sin(a.dev))
      .normalize();
    palmN.copy(p0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(f, fingers));
    // Keep the palm, wrist and fingertips out of his body
    target.copy(palmAt);
    clearBody(b, target, 0.1);
    for (const reachOut of [-b.palm, b.palm * 1.1]) {
      const tip = target.clone().addScaledVector(fingers, reachOut);
      const z = tip.z;
      clearBody(b, tip, 0.06);
      target.z += tip.z - z;
    }
    wrist = target.clone().addScaledVector(fingers, -b.palm);
    swing = swingAt(wrist);
    r = reach(b, side, wrist, swing);
  }
  return { ...r, fingers, palmN, ...a, swing, curl };
}

/** The joint angles of a finished pose, exactly as its arm ended up */
export function jointsOf(side: ArmSide, p: ArmPose) {
  return jointAngles(side, p.wrist.clone().sub(p.elbow).normalize(), p.hinge, p.fingers, p.palmN);
}

/**
 * Which way the fingers point and the palm faces for a palm at this spot with these joint angles.
 * Moving between two poses by their joint angles is how a real arm does it. Turning the hand in space
 * instead can ask the wrist to twist past its limit halfway, where it would snap round the other way.
 */
export function handFromJoints(b: ArmBuild, side: ArmSide, palmAt: THREE.Vector3, j: { pron: number; flex: number; dev: number }, swing: number) {
  const m = inward(side);
  const fingers = palmAt.clone().sub(b.shoulder).normalize();
  const palmN = new THREE.Vector3();
  for (let i = 0; i < 8; i++) {
    const r = reach(b, side, palmAt.clone().addScaledVector(fingers, -b.palm), swing);
    const f = r.wrist.sub(r.elbow).normalize();
    const p0 = r.hinge.multiplyScalar(-m).applyAxisAngle(f, -m * j.pron);
    const q0 = new THREE.Vector3().crossVectors(f, p0);
    fingers
      .copy(f)
      .multiplyScalar(Math.cos(j.dev) * Math.cos(j.flex))
      .addScaledVector(p0, Math.cos(j.dev) * Math.sin(j.flex))
      .addScaledVector(q0, m * Math.sin(j.dev))
      .normalize();
    palmN.copy(p0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(f, fingers));
  }
  return { fingers, palmN };
}

/**
 * The elbow swing and palm turn that feel most natural for a hand target. The palm may turn a
 * little from what was asked if that saves the wrist; if it was asked to face along the fingers
 * (which no palm can), it turns freely.
 */
export function settleArm(b: ArmBuild, side: ArmSide, palmAt: THREE.Vector3, fingersIn: THREE.Vector3, palmIn: THREE.Vector3): { swivel: number; palmN: THREE.Vector3 } {
  const fingers = fingersIn.clone().normalize();
  const base = palmIn.clone().normalize();
  const free = Math.abs(base.dot(fingers)) > 0.93;
  if (free) base.set(0, Math.abs(fingers.y) > 0.8 ? 0 : -1, Math.abs(fingers.y) > 0.8 ? -1 : 0);
  base.addScaledVector(fingers, -base.dot(fingers)).normalize();
  // The elbow is in the same place however the palm turns, so each swing is worked out once
  const wrist = palmAt.clone().addScaledVector(fingers, -b.palm);
  const lift = raised(b, wrist);
  const arms = new Map<number, ReturnType<typeof reach> & { f: THREE.Vector3 }>();
  const armAt = (s: number) => {
    let r = arms.get(s);
    if (!r) {
      const at = reach(b, side, wrist, s + lift);
      arms.set(s, (r = { ...at, f: at.wrist.clone().sub(at.elbow).normalize() }));
    }
    return r;
  };
  const cost = (s: number, palmN: THREE.Vector3) => {
    const { elbow, hinge, f } = armAt(s);
    const p = { elbow, ...jointAngles(side, f, hinge, fingers, palmN) };
    // The knuckles can finish a bend toward the palm
    if (p.flex > 0) p.flex = Math.max(Math.min(p.flex, LIMITS.flex.soft * D * 1.2), p.flex - CURL_MAX * D);
    let c =
      over(p.flex, p.flex > 0 ? LIMITS.flex.soft : LIMITS.ext.soft, p.flex > 0 ? LIMITS.flex.max : LIMITS.ext.max) +
      over(p.dev, p.dev > 0 ? LIMITS.radial.soft : LIMITS.ulnar.soft, p.dev > 0 ? LIMITS.radial.max : LIMITS.ulnar.max) +
      over(p.pron, LIMITS.pron.soft, LIMITS.pron.max);
    c += 1.4 * s * s; // elbows hang low unless there is a reason
    // An elbow above the shoulder is tiring; one inside the ribs is impossible
    const ey = (p.elbow.y - b.shoulder.y) / b.unit;
    if (ey > -0.4) c += 7 * (ey + 0.4) ** 2;
    const ex = ((p.elbow.x - b.origin.x) * -inward(side)) / b.unit;
    const ez = (p.elbow.z - b.origin.z) / b.unit;
    if (ex < 1.05 && ez < b.faceZ + 0.15) c += 12 * (1.05 - ex) ** 2;
    if (ez < -0.9) c += 4 * (-0.9 - ez) ** 2;
    return c;
  };
  let bestC = Infinity;
  let best = { swivel: 0, palmN: base };
  const most = free ? 180 : 45;
  for (let roll = -most; roll <= most; roll += 15) {
    const palmN = base.clone().applyAxisAngle(fingers, roll * D);
    const rollCost = (free ? 0.05 : 1.2) * (roll * D) ** 2;
    for (let deg = -40; deg <= 110; deg += 10) {
      const c = cost(deg * D, palmN) + rollCost;
      if (c < bestC) {
        bestC = c;
        best = { swivel: deg * D, palmN };
      }
    }
  }
  return best;
}
