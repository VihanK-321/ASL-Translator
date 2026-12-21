/**
 * The glove's USB connection, shared by the whole app. It lives here rather than inside a
 * panel so it stays open when you switch tabs or close the setup pop-up.
 */
import { useEffect, useState } from 'react';
import { serial as usbSerialPolyfill } from 'web-serial-polyfill';
import { getAllActiveRules } from './aslRules.ts';
import { readingsToSensors } from './pinMap.ts';
import type { SensorReading } from '../types.ts';

export type LineSource = 'serial' | 'simulator';

export interface GloveStatus {
  connected: boolean;
  connecting: boolean;
  supported: boolean;
  /** The browser blocks USB here (an embedded preview). */
  blocked: boolean;
  error?: string;
}

interface Handlers {
  onLetter: (letter: string, source: LineSource) => void;
  onSensors: (sensors: SensorReading) => void;
}

/**
 * Which serial API to use. Desktop Chrome/Edge have Web Serial built in. Android Chrome has
 * no USB Web Serial, but it has WebUSB, so there we use Google's web-serial-polyfill, which
 * talks to USB CDC serial boards (like the glove's "USB Serial Device") through WebUSB and
 * offers the same requestPort/open/readable API. iPhone and iPad browsers have neither.
 */
function getSerialApi(): { api: any; viaUsb: boolean } | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as any;
  const isAndroid = /Android/i.test(navigator.userAgent);
  if (nav.serial && !isAndroid) return { api: nav.serial, viaUsb: false };
  if (nav.usb) return { api: usbSerialPolyfill, viaUsb: true };
  if (nav.serial) return { api: nav.serial, viaUsb: false };
  return null;
}

export const isAppleMobile = () =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

let status: GloveStatus = {
  connected: false,
  connecting: false,
  supported: getSerialApi() !== null,
  blocked: false,
};
const statusListeners = new Set<(s: GloveStatus) => void>();
const setStatus = (patch: Partial<GloveStatus>) => {
  status = { ...status, ...patch };
  statusListeners.forEach((f) => f(status));
};

let handlers: Handlers | null = null;
/** The app registers where letters and readings go (once, at the top). */
export function setGloveHandlers(h: Handlers | null): void {
  handlers = h;
}

let port: any = null;
let reader: any = null;
let keepReading = false;
let readLoopDone: Promise<void> | null = null;
let lastSerialLetterAt = 0;

/** One line from the glove (or the simulator): a letter, a word sign, or five raw readings. */
export function handleGloveLine(line: string, source: LineSource): void {
  const trimmed = line.trim();
  if (!trimmed || !handlers) return;
  if (/^[a-zA-Z]$/.test(trimmed)) {
    // Some rules in the sketch overlap (e.g. X and Z are identical, E and S overlap),
    // so one reading can print two letters back-to-back. Lines within 300 ms belong
    // to the same reading: keep the first, ignore the rest.
    const now = Date.now();
    if (source === 'serial' && now - lastSerialLetterAt < 300) {
      lastSerialLetterAt = now;
      return;
    }
    if (source === 'serial') lastSerialLetterAt = now;
    handlers.onLetter(trimmed.toLowerCase(), source);
  } else if (trimmed.includes(',')) {
    // Raw sensor values in pin order A0..A4 (an optional "RAW:" prefix is allowed).
    // Pin order is turned into fingers using the wiring from Finger check.
    const parts = trimmed
      .replace(/^RAW[:,]?\s*/i, '')
      .split(',')
      .map((p) => parseInt(p.trim(), 10));
    if (parts.length === 5 && parts.every((n) => !isNaN(n))) handlers.onSensors(readingsToSensors(parts));
  } else if (
    getAllActiveRules().some((r) => r.letter.length > 1 && r.letter.toLowerCase() === trimmed.toLowerCase())
  ) {
    // A word sign printed by the glove ("i love you", "hi" or a recorded custom word)
    handlers.onLetter(trimmed.toLowerCase(), source);
  } else if (trimmed.length > 1 && /^[a-zA-Z]+$/.test(trimmed)) {
    for (const char of trimmed.split('')) handlers.onLetter(char.toLowerCase(), source);
  }
}

// Reads lines until disconnect. Recovers from non-fatal errors (framing/parity/buffer
// overrun), which replace port.readable with a fresh stream.
async function readLoop(p: any): Promise<void> {
  const decoder = new TextDecoder();
  let buffer = '';
  while (p.readable && keepReading) {
    const r = p.readable.getReader();
    reader = r;
    try {
      while (true) {
        const { value, done } = await r.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const l of lines) handleGloveLine(l, 'serial');
      }
    } catch (err: any) {
      if (keepReading) console.warn('Glove read error:', err?.message);
    } finally {
      r.releaseLock();
    }
  }
}

export async function disconnectGlove(): Promise<void> {
  keepReading = false;
  const p = port;
  port = null;
  try {
    // Cancelling the reader ends the read loop; wait for it to release its lock,
    // otherwise port.close() throws and the port stays open (and "busy" on reconnect).
    await reader?.cancel().catch(() => {});
    await readLoopDone?.catch(() => {});
    await p?.close();
  } catch (err) {
    console.warn('Disconnect error:', err);
  }
  reader = null;
  readLoopDone = null;
  if (p) setStatus({ connected: false });
}

export async function connectGlove(): Promise<void> {
  const serialApi = getSerialApi();
  if (!serialApi) {
    setStatus({
      error: isAppleMobile()
        ? "iPhone and iPad browsers can't open USB devices, so the glove can't plug in here. Use Chrome on an Android phone (with a USB OTG adapter) or Chrome/Edge on a computer."
        : 'This browser has no USB access. Use Chrome or Edge on a computer, or Chrome on Android with a USB OTG adapter.',
    });
    return;
  }
  let p: any = null;
  try {
    setStatus({ error: undefined, blocked: false, connecting: true });
    if (port) await disconnectGlove();
    p = await serialApi.api.requestPort();
    try {
      await p.open({ baudRate: 9600 }); // matching Serial.begin(9600)
    } catch (err: any) {
      // Port left open by an earlier session of this page: close and retry once.
      if (err.name === 'InvalidStateError') {
        await p.close().catch(() => {});
        await p.open({ baudRate: 9600 });
      } else {
        throw err;
      }
    }
    port = p;
    keepReading = true;
    setStatus({ connected: true, connecting: false });
    const done = readLoop(p);
    readLoopDone = done;
    await done;
    // Loop ended without the user pressing Disconnect: the glove went away.
    if (port === p) await disconnectGlove();
  } catch (err: any) {
    setStatus({ connecting: false });
    if (err.name === 'NotFoundError') {
      // The device picker was closed without choosing
      if (serialApi.viaUsb) {
        setStatus({
          error:
            'No device picked. If the glove is not in the list, check the OTG adapter; only boards with native USB serial (not CH340/FTDI clone chips) work on phones.',
        });
      }
      return;
    }
    if (p && port !== p) await p.close().catch(() => {});
    if (err.name === 'NetworkError' || err.name === 'InvalidStateError') {
      setStatus({
        connected: false,
        error:
          'The port is busy. Close the Arduino IDE Serial Monitor (or any other app using it), then try again.',
      });
      return;
    }
    const msg = String(err?.message ?? '').toLowerCase();
    if (err.name === 'SecurityError' || msg.includes('permissions policy') || msg.includes('feature "serial"')) {
      setStatus({
        blocked: true,
        error: 'USB is blocked inside this embedded preview. Open the app in its own browser tab to connect.',
      });
    } else {
      setStatus({ connected: false, error: err?.message || 'Could not open the glove connection.' });
    }
  }
}

// Notice when the glove is unplugged
if (typeof navigator !== 'undefined') {
  (navigator as any).serial?.addEventListener?.('disconnect', (e: any) => {
    if (port && e.target === port) disconnectGlove();
  });
}

export function getGloveStatus(): GloveStatus {
  return status;
}

export function useGloveStatus(): GloveStatus {
  const [s, setS] = useState(status);
  useEffect(() => {
    statusListeners.add(setS);
    setS(status);
    return () => {
      statusListeners.delete(setS);
    };
  }, []);
  return s;
}
