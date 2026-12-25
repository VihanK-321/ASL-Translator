/*
 * ASL Smart Glove — moving signs
 * Sends all five finger readings about 20 times a second, so the Easy ASL app can follow signs
 * whose fingers move. The app also reads the still letters from the same readings.
 * Works on the right and the left glove. Wiring is the same as for the other sketches:
 * A0=Thumb, A1=Index, A2=Middle, A3=Ring, A4=Little
 *
 * Each line is: thumb,index,middle,ring,little
 */

// If you changed these two lines in your old sketch, copy your numbers here so letters
// are read the same way. (Set them back to 880 and 920 before you calibrate in the app.)
//                          thumb  index  middle  ring  little
const int STRAIGHT_MAX[5] = { 880, 880, 880, 880, 880 };
const int BENT_MIN[5]     = { 920, 920, 920, 920, 920 };

const int PINS[5] = { A0, A1, A2, A3, A4 };
const unsigned long FRAME_MS = 50; // 20 frames a second

unsigned long nextFrame = 0;

// The average of a few quick reads is steadier than one
int readFinger(int i) {
  int sum = 0;
  for (int n = 0; n < 4; n++) sum += analogRead(PINS[i]);
  return sum / 4;
}

// Your two limits land on 880 and 920, the limits the app uses
int scaled(int value, int i) {
  long span = BENT_MIN[i] - STRAIGHT_MAX[i];
  if (span <= 0) return value;
  long out = 880 + (long)(value - STRAIGHT_MAX[i]) * 40 / span;
  return (int)constrain(out, 0L, 1023L);
}

void setup() {
  for (int i = 0; i < 5; i++) pinMode(PINS[i], INPUT);
  Serial.begin(9600);
}

void loop() {
  unsigned long now = millis();
  if ((long)(now - nextFrame) < 0) return;
  nextFrame = now + FRAME_MS;

  for (int i = 0; i < 5; i++) {
    if (i > 0) Serial.print(',');
    Serial.print(scaled(readFinger(i), i));
  }
  Serial.println();
}
