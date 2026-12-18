// WIRING TEST for the ASL glove — upload this, then bend ONE finger at a time.
//
// Prints the five flex-sensor readings 10 times a second as:
//   thumb,index,middle,ring,little      (pins A0,A1,A2,A3,A4)
//
// Check it two ways:
//  * Arduino IDE: Tools > Serial Plotter (9600 baud) shows one line per finger.
//    Bend your thumb: only the 1st value should change. Index: only the 2nd. And so on.
//  * ASL Signal Translator app: connect the glove; the 3D hand and the finger bars
//    move live, so you can see which finger the app thinks you bent.
//
// Each reading should go UP when the finger bends (about 850 straight -> 950 bent).
// A flex sensor's resistance rises as it bends, so for readings to go UP it must sit
// on the GROUND side of the divider:
//     5V ── fixed resistor (10k-47k) ──┬── A pin
//                                     └── flex sensor ── GND
// If a reading goes DOWN instead, that sensor and its resistor are swapped
// (sensor on the 5V side): swap the two parts' 5V and GND ends.
// A reading stuck near 0 or 1023 means a loose wire or missing resistor.
//
// When everything checks out, upload asl_glove_standard.ino again.

void setup() {
  pinMode(A0, INPUT);
  pinMode(A1, INPUT);
  pinMode(A2, INPUT);
  pinMode(A3, INPUT);
  pinMode(A4, INPUT);
  Serial.begin(9600);
}

void loop() {
  Serial.print(analogRead(A0)); Serial.print(',');  // thumb
  Serial.print(analogRead(A1)); Serial.print(',');  // index
  Serial.print(analogRead(A2)); Serial.print(',');  // middle
  Serial.print(analogRead(A3)); Serial.print(',');  // ring
  Serial.println(analogRead(A4));                   // little
  delay(100);
}
