/*
 * ASL Smart Glove — LEFT glove (the second glove, for two-handed signs)
 * Same as the right glove, except it reports its hand shape sooner and more often.
 * Pins: A0=Thumb, A1=Index, A2=Middle, A3=Ring, A4=Little
 *
 * Each finger reading is sorted into a zone:
 *   'S' straight (below STRAIGHT_MAX), 'C' curved (between), 'B' bent (above BENT_MIN)
 * and the 5 zones (thumb, index, middle, ring, little) are looked up in the table below.
 * Every letter has its own pattern, so one hand shape prints exactly one letter.
 * Word signs (I love you, hi) print the whole word.
 *
 * Not detected (same finger bends as another letter; they differ only in hand
 * direction, finger spreading/crossing, thumb position or motion): G, H, J, M, N, P, Q, R, T, V
 */

#include <EEPROM.h>

int a = 0; // Thumb  (A0)
int c = 0; // Index  (A1)
int d = 0; // Middle (A2)
int b = 0; // Ring   (A3)
int e = 0; // Little (A4)

// Zone limits per finger (higher reading = more bent). Tune these for your glove.
//                          thumb  index  middle  ring  little
const int STRAIGHT_MAX[5] = { 880, 880, 880, 880, 880 };
const int BENT_MIN[5]     = { 920, 920, 920, 920, 920 };

// Bending one finger drags the finger next to it along. This is the most a straight finger
// may bend, in percent, when its neighbour is fully bent (the thumb moves on its own).
//                            thumb index middle ring little
const int NEIGHBOUR_PULL[5] = { 0, 45, 50, 60, 60 };

const int HOLD_READS = 3;          // steady for 3 reads (~0.3 s), so it arrives before the right hand
const int READ_INTERVAL_MS = 100;
const int LETTER_DELAY_MS = 400;   // keep reporting while the shape is held

struct Sign { const char* letter; const char* pattern; };

// pattern = thumb, index, middle, ring, little
const Sign SIGNS[] = {
  { "a", "SBBBB" }, // Fist with thumb straight up along the side.
  { "b", "BSSSS" }, // Flat hand, fingers together, thumb across palm.
  { "c", "CCCCC" }, // Fingers and thumb curved in an open C arc.
  { "d", "CSCCC" }, // Index up, other fingers curved to meet the thumb.
  { "e", "BCCCC" }, // Curled fingertips resting on the tucked thumb.
  { "f", "CCSSS" }, // Index and thumb circle, three fingers straight up.
  { "i", "BBBBS" }, // Little finger up, thumb across the fist.
  { "k", "SSCBB" }, // Index up, middle angled forward, thumb between them.
  { "l", "SSBBB" }, // Index up and thumb out at a right angle.
  { "o", "CBBBB" }, // Fingers and thumb meeting in a closed O.
  { "s", "BBBBB" }, // Fist with thumb across the front.
  { "u", "BSSBB" }, // Two fingers up, together.
  { "w", "BSSSB" }, // Three fingers up and spread, thumb on little finger.
  { "x", "BCBBB" }, // Fist with the index finger hooked.
  { "y", "SBBBS" }, // Thumb and little finger out.
  { "z", "BSBBB" }, // Index finger pointing, tracing a Z.
  { "i love you", "SSBBS" }, // Word sign: thumb, index and little finger out.
  { "hi", "SSSSS" },         // Word sign: open hand, all fingers straight.
};
const int SIGN_COUNT = sizeof(SIGNS) / sizeof(SIGNS[0]);

char zone(int value, int finger) {
  if (value < STRAIGHT_MAX[finger]) return 'S';
  if (value > BENT_MIN[finger]) return 'B';
  return 'C';
}

const char* findSign(const char* shape) {
  for (int i = 0; i < SIGN_COUNT; i++) {
    if (strcmp(shape, SIGNS[i].pattern) == 0) return SIGNS[i].letter;
  }
  return NULL;
}

// How bent a finger is: 0 = flat hand, 100 = fist
int bendPercent(int value, int finger) {
  long p = (long)(value - STRAIGHT_MAX[finger]) * 40 / (BENT_MIN[finger] - STRAIGHT_MAX[finger]) + 30;
  return constrain(p, 0, 100);
}

// True if a neighbour that is bent further explains this finger's bend
bool isPulled(const int* values, int finger) {
  long own = bendPercent(values[finger], finger);
  long neighbour = 0;
  if (finger > 1) neighbour = bendPercent(values[finger - 1], finger - 1);
  if (finger < 4) {
    long other = bendPercent(values[finger + 1], finger + 1);
    if (other > neighbour) neighbour = other;
  }
  return neighbour > own && own * 100 <= NEIGHBOUR_PULL[finger] * neighbour;
}

const char* matchLetter() {
  char shape[6] = { zone(a, 0), zone(c, 1), zone(d, 2), zone(b, 3), zone(e, 4), '\0' };
  const char* exact = findSign(shape);
  if (exact != NULL) return exact;

  // No sign: count fingers that a bent neighbour pulled along as straight. Straighten as few
  // as possible, and send nothing if that could mean two signs.
  int values[5] = { a, c, d, b, e };
  for (int count = 1; count <= 4; count++) {
    const char* found = NULL;
    for (int mask = 1; mask < 16; mask++) {
      char tryShape[6];
      strcpy(tryShape, shape);
      int used = 0;
      bool ok = true;
      for (int i = 1; i < 5; i++) {
        if (!(mask & (1 << (i - 1)))) continue;
        if (shape[i] != 'C' || !isPulled(values, i)) ok = false;
        tryShape[i] = 'S';
        used++;
      }
      if (!ok || used != count) continue;
      const char* sign = findSign(tryShape);
      if (sign == NULL) continue;
      if (found != NULL) return NULL;
      found = sign;
    }
    if (found != NULL) return found;
  }
  return NULL;
}

const char* lastSeen = NULL;
int steadyReads = 0;

// --- Which hand this glove is for ---
// The app tells the glove once ("#R" or "#L"). The glove keeps it when it is unplugged, and
// says it every 2 seconds, so the app can tell two gloves of the same model apart.
unsigned long lastSaid = 0;
char lastByte = 0;

void sayHand() {
  char hand = EEPROM.read(0);
  if (hand != 'L' && hand != 'R') hand = 'L'; // this is the left glove's code
  Serial.print(F("HAND:"));
  Serial.println(hand);
  lastSaid = millis();
}

void checkHand() {
  while (Serial.available()) {
    char x = Serial.read();
    if (lastByte == '#' && (x == 'L' || x == 'R')) {
      EEPROM.update(0, x);
      sayHand();
    }
    lastByte = x;
  }
  if (millis() - lastSaid >= 2000) sayHand();
}

void setup() {
  pinMode(A0, INPUT);
  pinMode(A1, INPUT);
  pinMode(A2, INPUT);
  pinMode(A3, INPUT);
  pinMode(A4, INPUT);
  Serial.begin(9600);
  sayHand();
}

void loop() {
  checkHand();
  a = analogRead(A0); // Thumb
  c = analogRead(A1); // Index
  d = analogRead(A2); // Middle
  b = analogRead(A3); // Ring
  e = analogRead(A4); // Little

  const char* letter = matchLetter();
  if (letter != NULL && letter == lastSeen) {
    steadyReads++;
  } else {
    lastSeen = letter;
    steadyReads = 1;
  }

  if (letter != NULL && steadyReads >= HOLD_READS) {
    Serial.println(letter);
    lastSeen = NULL;
    steadyReads = 0;
    delay(LETTER_DELAY_MS);
  } else {
    delay(READ_INTERVAL_MS);
  }
}
