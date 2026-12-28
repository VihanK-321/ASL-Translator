/*
 * ASL Smart Glove — moving signs
 * Sends all five finger readings about 20 times a second, so the Easy ASL app can follow signs
 * whose fingers move. The app also reads the still letters from the same readings.
 * Works on the right and the left glove. Wiring is the same as for the other sketches:
 * A0=Thumb, A1=Index, A2=Middle, A3=Ring, A4=Little
 *
 * Optional: an MPU-6050 motion sensor (GY-521 board), so hand movement counts too. It is found by
 * itself when it is wired like this (NOT to A4 and A5, which most guides show: A4 is the little finger):
 *   VCC = 5V    GND = GND    SDA = pin 2    SCL = pin 3
 * Leave XDA, XCL, AD0 and INT empty.
 *
 * Each line is: thumb,index,middle,ring,little
 * and with a motion sensor also: ,ax,ay,az,gx,gy,gz
 *   a = pull along x, y, z in hundredths of a g; g = turning speed around x, y, z in steps of 4 degrees a second
 */

#include <EEPROM.h>

// If you changed these two lines in your old sketch, copy your numbers here so letters
// are read the same way. (Set them back to 880 and 920 before you calibrate in the app.)
//                          thumb  index  middle  ring  little
const int STRAIGHT_MAX[5] = { 880, 880, 880, 880, 880 };
const int BENT_MIN[5]     = { 920, 920, 920, 920, 920 };

const int PINS[5] = { A0, A1, A2, A3, A4 };
const unsigned long FRAME_MS = 50;        // 20 frames a second
const unsigned long MOTION_FRAME_MS = 66; // 15 a second with motion, so the longer lines fit through

// --- Motion sensor, on two ordinary pins ---
const int SDA_PIN = 2;
const int SCL_PIN = 3;
const byte MPU = 0x68;
bool hasMotion = false;
unsigned long nextLook = 0;
int motion[6];

// A line is only pulled low or let go (with a weak pull-up), so the Uno never drives 5V into the sensor
void letGo(int pin) { pinMode(pin, INPUT); digitalWrite(pin, HIGH); }
void pullLow(int pin) { digitalWrite(pin, LOW); pinMode(pin, OUTPUT); }
void wait() { delayMicroseconds(3); }

void busStart() { letGo(SDA_PIN); letGo(SCL_PIN); wait(); pullLow(SDA_PIN); wait(); pullLow(SCL_PIN); wait(); }
void busStop() { pullLow(SDA_PIN); wait(); letGo(SCL_PIN); wait(); letGo(SDA_PIN); wait(); }

// Sends one byte; true if the sensor answered
bool busWrite(byte value) {
  for (int i = 7; i >= 0; i--) {
    if (value & (1 << i)) letGo(SDA_PIN); else pullLow(SDA_PIN);
    wait(); letGo(SCL_PIN); wait(); pullLow(SCL_PIN);
  }
  letGo(SDA_PIN); wait(); letGo(SCL_PIN); wait();
  bool answered = digitalRead(SDA_PIN) == LOW;
  pullLow(SCL_PIN); wait();
  return answered;
}

byte busRead(bool more) {
  byte value = 0;
  letGo(SDA_PIN);
  for (int i = 0; i < 8; i++) {
    wait(); letGo(SCL_PIN); wait();
    value = (value << 1) | (digitalRead(SDA_PIN) == HIGH ? 1 : 0);
    pullLow(SCL_PIN);
  }
  if (more) pullLow(SDA_PIN);
  wait(); letGo(SCL_PIN); wait(); pullLow(SCL_PIN); wait();
  letGo(SDA_PIN);
  return value;
}

bool setRegister(byte reg, byte value) {
  busStart();
  bool ok = busWrite(MPU << 1) && busWrite(reg) && busWrite(value);
  busStop();
  return ok;
}

bool startMotion() {
  return setRegister(0x6B, 0x01)     // wake up
      && setRegister(0x1A, 0x03)     // smooth out shaking faster than a hand moves
      && setRegister(0x1B, 0x10)     // turning up to 1000 degrees a second
      && setRegister(0x1C, 0x08);    // pull up to 4 g
}

bool readMotion() {
  busStart();
  bool ok = busWrite(MPU << 1) && busWrite(0x3B);
  if (ok) {
    busStart();
    ok = busWrite((MPU << 1) | 1);
  }
  if (!ok) { busStop(); return false; }
  int raw[7]; // pull x,y,z, temperature, turning x,y,z
  for (int i = 0; i < 7; i++) {
    byte high = busRead(true);
    byte low = busRead(i < 6);
    raw[i] = (int)(((unsigned int)high << 8) | low);
  }
  busStop();
  // All zeros: the sensor lost power for a moment and fell asleep, so wake it again
  bool asleep = true;
  for (int i = 0; i < 7; i++) if (raw[i] != 0) asleep = false;
  if (asleep) return false;
  for (int i = 0; i < 3; i++) {
    motion[i] = raw[i] / 82;          // 8192 = 1 g
    motion[i + 3] = raw[i + 4] / 131; // 32.8 = 1 degree a second
  }
  return true;
}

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

// --- Which hand this glove is for ---
// The app tells the glove once ("#R" or "#L"). The glove keeps it when it is unplugged, and
// says it every 2 seconds, so the app can tell two gloves of the same model apart.
unsigned long lastSaid = 0;
char lastByte = 0;

void sayHand() {
  char hand = EEPROM.read(0);
  if (hand != 'L' && hand != 'R') hand = '?'; // not told yet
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
  for (int i = 0; i < 5; i++) pinMode(PINS[i], INPUT);
  Serial.begin(9600);
  sayHand();
  hasMotion = startMotion();
}

void loop() {
  checkHand();
  unsigned long now = millis();
  if ((long)(now - nextFrame) < 0) return;
  nextFrame = now + (hasMotion ? MOTION_FRAME_MS : FRAME_MS);

  // Look for a motion sensor every 2 seconds, in case a wire came loose for a moment
  if (!hasMotion && (long)(now - nextLook) >= 0) {
    hasMotion = startMotion();
    nextLook = now + 2000;
  }
  if (hasMotion) hasMotion = readMotion();

  for (int i = 0; i < 5; i++) {
    if (i > 0) Serial.print(',');
    Serial.print(scaled(readFinger(i), i));
  }
  if (hasMotion) {
    for (int i = 0; i < 6; i++) {
      Serial.print(',');
      Serial.print(motion[i]);
    }
  }
  Serial.println();
}
