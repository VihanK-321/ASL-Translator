/**
 * The gloves' USB connections, shared by the whole app. They live here rather than inside a
 * panel so they stay open when you switch tabs or close the setup pop-up.
 *
 * Up to two gloves: the right glove is your main hand (it fingerspells), and an optional left
 * glove adds two-handed signs. Each has its own Arduino and USB cable.
 */
import { useEffect, useState } from 'react';
import { serial as usbSerialPolyfill } from 'web-serial-polyfill';
import { getAllActiveRules } from './aslRules.ts';
import { readingsToSensors, getPinMap } from './pinMap.ts';
import type { SensorReading } from '../types.ts';

export type LineSource = 'serial' | 'simulator';
export type GloveSide = 'right' | 'left';

export interface GloveStatus {
  connected: boolean;
  connecting: boolean;
  supported: boolean;
  /** The browser blocks USB here (an embedded preview). */
  blocked: boolean;
  error?: string;
}

interface Handlers {
  onLetter: (letter: string, source: LineSource, side: GloveSide) => void;
  /** motion: six more numbers from a glove with a motion sensor (pull x,y,z and turning x,y,z) */
  onSensors: (sensors: SensorReading, side: GloveSide, motion: number[] | null) => void;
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

// One connection per glove
interface Link {
  status: GloveStatus;
  listeners: Set<(s: GloveStatus) => void>;
  port: any;
  reader: any;
  keepReading: boolean;
  readLoopDone: Promise<void> | null;
  lastSerialLetterAt: number;
}
const newLink = (): Link => ({
  status: { connected: false, connecting: false, supported: getSerialApi() !== null, blocked: false },
  listeners: new Set(),
  port: null,
  reader: null,
  keepReading: false,
  readLoopDone: null,
  lastSerialLetterAt: 0,
});
const links: Record<GloveSide, Link> = { right: newLink(), left: newLink() };

const setStatus = (side: GloveSide, patch: Partial<GloveStatus>) => {
  const l = links[side];
  l.status = { ...l.status, ...patch };
  l.listeners.forEach((f) => f(l.status));
};

let handlers: Handlers | null = null;
/** The app registers where letters and readings go (once, at the top). */
export function setGloveHandlers(h: Handlers | null): void {
  handlers = h;
}

/** One line from a glove (or the simulator): a letter, a word sign, or five raw readings. */
export function handleGloveLine(line: string, source: LineSource, side: GloveSide = 'right'): void {
  const trimmed = line.trim();
  if (!trimmed || !handlers) return;
  const l = links[side];
  if (/^[a-zA-Z]$/.test(trimmed)) {
    // Some rules in the sketch overlap (e.g. X and Z are identical, E and S overlap),
    // so one reading can print two letters back-to-back. Lines within 300 ms belong
    // to the same reading: keep the first, ignore the rest.
    const now = Date.now();
    if (source === 'serial' && now - l.lastSerialLetterAt < 300) {
      l.lastSerialLetterAt = now;
      return;
    }
    if (source === 'serial') l.lastSerialLetterAt = now;
    handlers.onLetter(trimmed.toLowerCase(), source, side);
  } else if (trimmed.includes(',')) {
    // Raw sensor values in pin order A0..A4 (an optional "RAW:" prefix is allowed).
    // Pin order is turned into fingers using the wiring from Finger check.
    const parts = trimmed
      .replace(/^RAW[:,]?\s*/i, '')
      .split(',')
      .map((p) => parseInt(p.trim(), 10));
    // Six more numbers follow when the glove has a motion sensor
    if ((parts.length === 5 || parts.length === 11) && parts.every((n) => !isNaN(n)))
      handlers.onSensors(readingsToSensors(parts.slice(0, 5), getPinMap(side)), side, parts.length === 11 ? parts.slice(5) : null);
  } else if (
    getAllActiveRules().some((r) => r.letter.length > 1 && r.letter.toLowerCase() === trimmed.toLowerCase())
  ) {
    // A word sign printed by the glove ("i love you", "hi" or a recorded custom word)
    handlers.onLetter(trimmed.toLowerCase(), source, side);
  } else if (trimmed.length > 1 && /^[a-zA-Z]+$/.test(trimmed)) {
    for (const char of trimmed.split('')) handlers.onLetter(char.toLowerCase(), source, side);
  }
}

// Reads lines until disconnect. Recovers from non-fatal errors (framing/parity/buffer
// overrun), which replace port.readable with a fresh stream.
async function readLoop(side: GloveSide, p: any): Promise<void> {
  const l = links[side];
  const decoder = new TextDecoder();
  let buffer = '';
  while (p.readable && l.keepReading) {
    const r = p.readable.getReader();
    l.reader = r;
    try {
      while (true) {
        const { value, done } = await r.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines) handleGloveLine(line, 'serial', side);
      }
    } catch (err: any) {
      if (l.keepReading) console.warn('Glove read error:', err?.message);
    } finally {
      r.releaseLock();
    }
  }
}

export async function disconnectGlove(side: GloveSide = 'right'): Promise<void> {
  const l = links[side];
  l.keepReading = false;
  const p = l.port;
  l.port = null;
  try {
    // Cancelling the reader ends the read loop; wait for it to release its lock,
    // otherwise port.close() throws and the port stays open (and "busy" on reconnect).
    await l.reader?.cancel().catch(() => {});
    await l.readLoopDone?.catch(() => {});
    await p?.close();
  } catch (err) {
    console.warn('Disconnect error:', err);
  }
  l.reader = null;
  l.readLoopDone = null;
  if (p) setStatus(side, { connected: false });
}

export async function connectGlove(side: GloveSide = 'right'): Promise<void> {
  const l = links[side];
  const other = links[side === 'right' ? 'left' : 'right'];
  const serialApi = getSerialApi();
  if (!serialApi) {
    setStatus(side, {
      error: isAppleMobile()
        ? "iPhone and iPad browsers can't open USB devices, so the glove can't plug in here. Use Chrome on an Android phone (with a USB OTG adapter) or Chrome/Edge on a computer."
        : 'This browser has no USB access. Use Chrome or Edge on a computer, or Chrome on Android with a USB OTG adapter.',
    });
    return;
  }
  // Room for a few seconds of readings, in case the page is busy (the default holds half a second)
  const options = serialApi.viaUsb ? { baudRate: 9600 } : { baudRate: 9600, bufferSize: 4096 }; // matching Serial.begin(9600)
  let p: any = null;
  try {
    setStatus(side, { error: undefined, blocked: false, connecting: true });
    if (l.port) await disconnectGlove(side);
    p = await serialApi.api.requestPort();
    if (other.port && p === other.port) {
      setStatus(side, {
        connecting: false,
        error: `That one is already connected as your ${side === 'right' ? 'left' : 'right'} glove. Pick the other glove in the list.`,
      });
      return;
    }
    try {
      await p.open(options);
    } catch (err: any) {
      // Port left open by an earlier session of this page: close and retry once.
      if (err.name === 'InvalidStateError') {
        await p.close().catch(() => {});
        await p.open(options);
      } else {
        throw err;
      }
    }
    l.port = p;
    l.keepReading = true;
    setStatus(side, { connected: true, connecting: false });
    const done = readLoop(side, p);
    l.readLoopDone = done;
    await done;
    // Loop ended without the user pressing Disconnect: the glove went away.
    if (l.port === p) await disconnectGlove(side);
  } catch (err: any) {
    setStatus(side, { connecting: false });
    if (err.name === 'NotFoundError') {
      // The device picker was closed without choosing
      if (serialApi.viaUsb) {
        setStatus(side, {
          error:
            'No device picked. If the glove is not in the list, check the OTG adapter; only boards with native USB serial (not CH340/FTDI clone chips) work on phones.',
        });
      }
      return;
    }
    if (p && l.port !== p) await p.close().catch(() => {});
    if (err.name === 'NetworkError' || err.name === 'InvalidStateError') {
      setStatus(side, {
        connected: false,
        error:
          'The port is busy. Close the Arduino IDE Serial Monitor (or any other app using it), then try again.',
      });
      return;
    }
    const msg = String(err?.message ?? '').toLowerCase();
    if (err.name === 'SecurityError' || msg.includes('permissions policy') || msg.includes('feature "serial"')) {
      setStatus(side, {
        blocked: true,
        error: 'USB is blocked inside this embedded preview. Open the app in its own browser tab to connect.',
      });
    } else {
      setStatus(side, { connected: false, error: err?.message || 'Could not open the glove connection.' });
    }
  }
}

// Notice when a glove is unplugged
if (typeof navigator !== 'undefined') {
  (navigator as any).serial?.addEventListener?.('disconnect', (e: any) => {
    for (const side of ['right', 'left'] as const) {
      if (links[side].port && e.target === links[side].port) disconnectGlove(side);
    }
  });
}

export function getGloveStatus(side: GloveSide = 'right'): GloveStatus {
  return links[side].status;
}

export function useGloveStatus(side: GloveSide = 'right'): GloveStatus {
  const [s, setS] = useState(links[side].status);
  useEffect(() => {
    const l = links[side];
    l.listeners.add(setS);
    setS(l.status);
    return () => {
      l.listeners.delete(setS);
    };
  }, [side]);
  return s;
}
