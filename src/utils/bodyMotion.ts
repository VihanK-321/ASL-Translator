/**
 * The small movements of the rest of his body while he signs. Nobody signs with only their arms: the
 * shoulders lift and turn with the hands, the head follows a little, and the chest breathes.
 * Everything here is an angle in radians.
 */

/** A value that chases its goal with weight behind it: it starts gently and settles without a bounce */
export class Follow {
  x = 0;
  private v = 0;
  constructor(private speed: number) {}
  to(goal: number, dt: number): number {
    const w = this.speed;
    const e = Math.exp(-w * dt);
    const d = this.x - goal;
    const k = this.v + w * d;
    this.x = goal + (d + k * dt) * e;
    this.v = (this.v - w * k * dt) * e;
    return this.x;
  }
  /** Stops at nothing */
  rest(): void {
    this.x = 0;
    this.v = 0;
  }
}

/** Where a hand is: out to his own side of the middle, up from mid-chest and forward, in half shoulder widths */
export interface HandAt {
  out: number;
  up: number;
  forward: number;
}
export interface BodyPose {
  lean: number; // forward
  turn: number; // to his left
  tip: number; // to his right
  shoulder: Record<'Right' | 'Left', { lift: number; forward: number }>;
  headTurn: number;
  headNod: number;
  eyes: { x: number; y: number };
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function bodyMotion() {
  const chest = { lean: new Follow(6), turn: new Follow(6), tip: new Follow(6) };
  const head = { turn: new Follow(5), nod: new Follow(5) };
  const lift = { Right: new Follow(11), Left: new Follow(11) };
  const forward = { Right: new Follow(11), Left: new Follow(11) };
  const eyes = { x: 0, y: 0, tx: 0, ty: 0, next: 0 };
  return (hands: { Right: HandAt | null; Left: HandAt | null }, now: number, dt: number, still: boolean): BodyPose => {
    const { Right: R, Left: L } = hands;
    const up = (h: HandAt | null) => (h ? clamp((h.up + 0.6) / 2.2, 0, 1) : 0);
    const fwd = (h: HandAt | null) => (h ? clamp((h.forward - 0.9) / 1.4, 0, 1) : 0);
    const on = still ? 0 : 1;
    // Side to side, seen from him: + is his left
    const middle = R && L ? (L.out - R.out) / 2 : R ? -R.out * 0.6 : L ? L.out * 0.6 : 0;
    const used = R || L ? 1 : 0;
    // Slow drifts at rates that never line up, so it never looks like a loop
    const breath = Math.sin(now * 1.45);
    const sway = Math.sin(now * 0.53) * 0.6 + Math.sin(now * 0.31 + 1) * 0.4;
    // Someone looking at you glances about in tiny jumps, never a fixed stare
    if (now > eyes.next) {
      eyes.next = now + 0.7 + Math.random() * 2.2;
      eyes.tx = (Math.random() - 0.5) * 0.05;
      eyes.ty = (Math.random() - 0.5) * 0.03;
    }
    const k = 1 - Math.exp(-dt * 40);
    eyes.x += (eyes.tx * on - eyes.x) * k;
    eyes.y += (eyes.ty * on - eyes.y) * k;
    const side = (s: 'Right' | 'Left', h: HandAt | null) => ({
      lift: lift[s].to(on * (up(h) * 0.11 + breath * 0.008), dt),
      forward: forward[s].to(on * fwd(h) * 0.1, dt),
    });
    return {
      lean: chest.lean.to(on * (0.028 * Math.max(fwd(R), fwd(L)) - 0.01 * breath), dt),
      turn: chest.turn.to(on * (0.055 * (fwd(R) - fwd(L)) + 0.03 * clamp(middle, -1, 1) + 0.008 * sway), dt),
      tip: chest.tip.to(on * (0.03 * (up(L) - up(R)) + 0.01 * sway), dt),
      shoulder: { Right: side('Right', R), Left: side('Left', L) },
      headTurn: head.turn.to(on * 0.07 * clamp(middle, -1, 1), dt),
      headNod: head.nod.to(on * used * 0.035, dt),
      eyes,
    };
  };
}
