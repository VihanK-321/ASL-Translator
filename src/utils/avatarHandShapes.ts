/**
 * Finger shapes fitted to the avatar's own hand.
 *
 * The joint angles in getLetterPose were drawn for a simpler hand, so on this one the thumb sank
 * into the palm and "closed" shapes stopped short of the fingertip. These angles (degrees) were
 * found by measuring the model: the thumb rests on the skin, and pinched fingertips really meet.
 */
type Three = [mcp: number, pip: number, dip: number];
export interface FittedShape {
  /** cmcSpread, cmcOpposition, cmcForward, mcp, ip */
  thumb: [number, number, number, number, number];
  index?: Three;
  middle?: Three;
  ring?: Three;
  pinky?: Three;
}

export const FITTED_SHAPES: Record<string, FittedShape> = {
  A: { thumb: [37, 9, 3, 22, 4] },
  B: { thumb: [-2, 85, 21, 49, 22] },
  BENT: { thumb: [30, 11, 14, 3, 5] },
  BENT_V: { thumb: [8, 36, 14, 65, 42] },
  C: { thumb: [36, 40, 42, 37, 26] },
  D: { thumb: [13, 52, 33, 65, 34], middle: [72, 85, 55], ring: [75, 88, 60] },
  E: { thumb: [2, 82, 26, 50, 57] },
  F: { thumb: [36, 63, 43, 43, 31], index: [59, 76, 50] },
  // Level with the palm, so two flat hands can meet palm to palm (BOOK)
  FLAT: { thumb: [34, 6, 31, 4, 5] },
  FLAT_O: { thumb: [43, 74, 8, 2, 6], index: [63, 27, 11], middle: [63, 27, 11], ring: [63, 27, 11], pinky: [63, 27, 11] },
  FOUR: { thumb: [-2, 85, 21, 47, 35] },
  G: { thumb: [19, 16, 6, 5, 0] },
  H: { thumb: [8, 35, 12, 46, 26] },
  I: { thumb: [66, 82, 60, 24, 67] },
  J: { thumb: [71, 35, -5, 50, 75] },
  K: { thumb: [18, 24, 14, 19, 10] },
  M: { thumb: [17, 56, 55, 58, 51] },
  MIDDLE_SHUT: { thumb: [45, 69, 22, 17, 9], middle: [59, 38, 15] },
  N: { thumb: [17, 56, 55, 58, 51] },
  NO_CLOSED: { thumb: [42, 84, 21, 10, 1], index: [61, 30, 13], middle: [61, 30, 13] },
  O: { thumb: [41, 57, 38, 38, 34], index: [40, 72, 46], middle: [42, 74, 47], ring: [44, 76, 49], pinky: [46, 78, 51] },
  P: { thumb: [18, 25, 15, 20, 10] },
  PINCH: { thumb: [47, 48, 16, 25, 15], index: [57, 31, 11] },
  POINT: { thumb: [36, 35, 3, 43, 31] },
  Q: { thumb: [25, 22, 15, 3, 0] },
  R: { thumb: [8, 36, 12, 63, 43] },
  S: { thumb: [70, 36, 1, 49, 75] },
  SEVEN: { thumb: [31, 71, -5, 19, 24], ring: [64, 44, 19] },
  T: { thumb: [-1, 62, 49, 12, 8] },
  U: { thumb: [9, 34, 14, 57, 36] },
  V: { thumb: [8, 36, 13, 64, 43] },
  W: { thumb: [1, 85, 5, 59, 35], pinky: [89, 94, 80] },
  X: { thumb: [37, 36, 2, 41, 31] },
  Z: { thumb: [39, 41, 4, 40, 34] },
};
