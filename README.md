# Easy ASL

Reads your Arduino flex-sensor glove over USB and translates ASL fingerspelling into English.

## Run it (works offline)

1. Double-click **Start ASL Translator.bat**.
2. The app opens at http://localhost:3000 in Chrome or Edge. Keep the black server window open while you use it.
3. With no internet, choose **Continue as Guest** or **Launch Instant Offline Simulator** on the login screen.
4. Plug in the glove, close the Arduino IDE Serial Monitor, then click **Connect glove** and pick it.
   After that it connects by itself when the app opens or the glove is plugged in. Press **Disconnect** before
   uploading new code to the Arduino.

Needs Node.js, installed at `C:\Program Files\nodejs` (get it from https://nodejs.org). The first time,
with internet, run `npm install --ignore-scripts` in this folder; the launcher then builds `dist/`
(it isn't stored in the repo). After that nothing is downloaded at run time.

**Needs the internet:** signing in with Google or email, cloud sync and the leaderboard, and voice input
in the Intercom tab (Chrome sends speech to Google). Everything else, including the glove, translation,
the 3D hand, the trainer, calibration and text-to-speech, works offline.

## Using the glove on a phone

- **Android:** plug the glove in with a USB OTG adapter (USB-C or micro-USB to USB-A), open the site in
  **Chrome**, tap **Connect Arduino Glove via USB** and pick the board. This uses WebUSB, which works with
  boards that have native USB serial (shown on Windows as "USB Serial Device"). Boards with a CH340 or FTDI
  USB chip don't work this way.
- **iPhone / iPad:** not possible in a browser; Safari has no USB access for websites.

## Glove sketch (standard ASL)

Upload **arduino/asl_glove_standard/asl_glove_standard.ino** to the glove (or copy it from the app's
code panel, or download a calibrated copy from the Calibration tab). It sorts each finger into
straight / curved / bent and prints one letter per sign, after the sign is held for about half a second.

For a second glove on the left hand (two-handed signs), upload **arduino/asl_glove_left/asl_glove_left.ino** to
it instead. It is the same sketch, but reports its hand shape sooner and more often.

The glove detects 16 letters: **A B C D E F I K L O S U W X Y Z**. The other 10 have the same finger
bends as one of those and differ only in things flex sensors can't measure, so they're shown in the
learning views but not detected:

| Not detected | Same bends as | Difference |
|---|---|---|
| G, Q | L | hand points sideways / down |
| H | U | hand points sideways |
| V, R | U | fingers spread / crossed |
| P | K | hand points down |
| M, N, T | S | where the thumb is tucked |
| J | I | motion |

### Moving signs

Upload **arduino/asl_glove_moving/asl_glove_moving.ino** to read signs whose fingers move (MILK, NO). It sends the five
finger readings 20 times a second; the app reads letters from them and matches movements against ones you record in
Setup → Tune & my signs → Moving signs. Whole-hand movement (J, Z) can't be felt by flex sensors, so it needs an optional
MPU-6050 motion sensor (GY-521 board): VCC to 5V, GND to GND, SDA to pin 2, SCL to pin 3. Don't use A4 and A5; A4 is the
little finger. The same sketch finds the sensor by itself and adds six numbers to each line (`ax,ay,az,gx,gy,gz`).

If letters don't appear, change `STRAIGHT_MAX` and `BENT_MIN` at the top of the sketch to suit your glove's readings.

## Google / email sign-in

If sign-in says `auth/unauthorized-domain`, add `localhost` under
Firebase console → Authentication → Settings → Authorized domains.

## Changing the code

The launcher serves the ready-built app in `dist/`. After editing anything in `src/`, rebuild:

```
npm install --ignore-scripts   (once, needs internet)
npx vite build
```

`npm run dev` starts a live-reloading development server instead.
