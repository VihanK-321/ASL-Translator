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
  /** This glove will connect by itself next time */
  remembered: boolean;
  /** Both gloves look the same to the browser, so the user has to pick this one */
  pickIt: boolean;
  /** The glove says it belongs on the other hand */
  otherHand: boolean;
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
  /** The device this glove last used since the page opened */
  lastPort: any;
  /** The user chose this hand for the glove, so the glove should learn it */
  chosen: boolean;
  /** Connected with the button, not by itself */
  byHand: boolean;
  lastSerialLetterAt: number;
}
const newLink = (): Link => ({
  status: {
    connected: false,
    connecting: false,
    supported: getSerialApi() !== null,
    blocked: false,
    remembered: false,
    pickIt: false,
    otherHand: false,
  },
  listeners: new Set(),
  port: null,
  reader: null,
  keepReading: false,
  readLoopDone: null,
  lastPort: null,
  chosen: false,
  byHand: false,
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
  if (h) startAutoConnect();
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
        for (const line of lines) {
          const hand = handIn(line);
          if (hand) onHand(side, p, hand);
          else handleGloveLine(line, 'serial', side);
        }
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
  if (p) setStatus(side, { connected: false, otherHand: false });
}

/** The Disconnect button: the glove also stays disconnected until it is connected by hand again. */
export async function disconnectAndForget(side: GloveSide): Promise<void> {
  forgetGlove(side);
  await disconnectGlove(side);
}

export async function connectGlove(side: GloveSide = 'right'): Promise<void> {
  const l = links[side];
  const other = links[otherSide(side)];
  const serialApi = getSerialApi();
  if (!serialApi) {
    setStatus(side, {
      error: isAppleMobile()
        ? "iPhone and iPad browsers can't open USB devices, so the glove can't plug in here. Use Chrome on an Android phone (with a USB OTG adapter) or Chrome/Edge on a computer."
        : 'This browser has no USB access. Use Chrome or Edge on a computer, or Chrome on Android with a USB OTG adapter.',
    });
    return;
  }
  let p: any = null;
  try {
    setStatus(side, { error: undefined, blocked: false, connecting: true });
    stopAsking();
    await opening;
    if (l.port) await disconnectGlove(side);
    p = await serialApi.api.requestPort();
    if (samePort(p, other.port)) {
      setStatus(side, {
        connecting: false,
        error: `That one is already connected as your ${side === 'right' ? 'left' : 'right'} glove. Pick the other glove in the list.`,
      });
      return;
    }
    try {
      await p.open(openOptions(serialApi.viaUsb));
    } catch (err: any) {
      // Port left open by an earlier session of this page: close and retry once.
      if (err.name === 'InvalidStateError') {
        await p.close().catch(() => {});
        await p.open(openOptions(serialApi.viaUsb));
      } else {
        throw err;
      }
    }
    rememberGlove(side, p);
    const done = listenTo(side, p, true);
    // With this glove known, a second one that looks the same must be the other hand
    void autoConnect();
    await done;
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

/** Reads an open port until the glove is disconnected or unplugged. */
async function listenTo(side: GloveSide, p: any, byHand: boolean): Promise<void> {
  const l = links[side];
  l.port = p;
  l.lastPort = p;
  l.keepReading = true;
  l.byHand = byHand;
  l.chosen = false;
  setStatus(side, { connected: true, connecting: false, pickIt: false, error: undefined });
  const done = readLoop(side, p);
  l.readLoopDone = done;
  await done;
  // Loop ended without the user pressing Disconnect: the glove went away.
  if (l.port === p) await disconnectGlove(side);
}

// Room for a few seconds of readings, in case the page is busy (the default holds half a second)
const openOptions = (viaUsb: boolean) =>
  viaUsb ? { baudRate: 9600 } : { baudRate: 9600, bufferSize: 4096 }; // matching Serial.begin(9600)

// --- Connecting by itself: a glove picked once connects again when the app opens or it is plugged in ---

const SIDES = ['right', 'left'] as const;
const otherSide = (side: GloveSide): GloveSide => (side === 'right' ? 'left' : 'right');
const savedKey = (side: GloveSide) => `asl-glove-${side}`;

/** The kind of USB device. Websites can't see COM numbers or which of two equal boards this is. */
function kindOf(p: any): string | null {
  const { usbVendorId: v, usbProductId: d } = p?.getInfo?.() ?? {};
  return v === undefined ? null : `${v}:${d}`;
}
function savedKind(side: GloveSide): string | null {
  try {
    return localStorage.getItem(savedKey(side));
  } catch {
    return null;
  }
}
function rememberGlove(side: GloveSide, p: any): void {
  const kind = kindOf(p);
  if (!kind) return forgetGlove(side);
  try {
    localStorage.setItem(savedKey(side), kind);
    setStatus(side, { remembered: true });
  } catch {
    // Storage is off: connect by hand each time
  }
}
function forgetGlove(side: GloveSide): void {
  try {
    localStorage.removeItem(savedKey(side));
  } catch {
    // Nothing was saved
  }
  links[side].lastPort = null;
  setStatus(side, { remembered: false, pickIt: false });
}

/** The same device? On Android each look at the list makes new objects for the same USB device. */
const samePort = (a: any, b: any) => !!a && !!b && (a === b || (!!a.device_ && a.device_ === b.device_));

/** The one allowed device that must be this glove, or null when it isn't there or can't be told apart */
function findGlove(side: GloveSide, ports: any[]): { port: any; unsure: boolean } {
  const kind = savedKind(side);
  const free = ports.filter((p) => kind && kindOf(p) === kind && !notHere.has(deviceOf(p)) && !SIDES.some((s) => samePort(links[s].port, p)));
  const other = links[otherSide(side)];
  const same = free.find((p) => samePort(p, links[side].lastPort));
  if (same) return { port: same, unsure: false };
  const others = free.filter((p) => !samePort(p, other.lastPort));
  const twin = !other.lastPort && savedKind(otherSide(side)) === kind;
  if (others.length === 1 && !twin) return { port: others[0], unsure: false };
  return { port: null, unsure: others.length > 0 };
}

// --- Which hand a glove is for: newer glove code remembers it and says "HAND:R", "HAND:L" or "HAND:?" ---

type Hand = 'R' | 'L' | '?';
const handOf = (side: GloveSide): Hand => (side === 'right' ? 'R' : 'L');
const handIn = (line: string) => (line.trim().match(/^HAND:([RL?])$/)?.[1] ?? null) as Hand | null;

/** Only sent to a glove that has said its hand, so older glove code never gets anything */
async function tellHand(side: GloveSide, p: any): Promise<void> {
  try {
    const w = p.writable.getWriter();
    try {
      await w.write(new TextEncoder().encode(`#${handOf(side)}`));
    } finally {
      w.releaseLock();
    }
  } catch {
    // The glove repeats its line every 2 seconds, so this is tried again
  }
}

/** A connected glove said which hand it is for. */
function onHand(side: GloveSide, p: any, hand: Hand): void {
  const l = links[side];
  if (l.port !== p) return;
  if (hand === handOf(side)) {
    l.chosen = false;
    if (l.status.otherHand) setStatus(side, { otherHand: false });
  } else if (hand === '?' || l.chosen) {
    void tellHand(side, p);
  } else if (l.byHand || links[otherSide(side)].port) {
    if (!l.status.otherHand) setStatus(side, { otherHand: true });
  } else {
    // Connected by itself to the wrong side: move it, unless that side was turned off
    const to = otherSide(side);
    notHere.add(deviceOf(p));
    inTurn(async () => {
      if (l.port !== p) return;
      await disconnectGlove(side);
      l.lastPort = null;
      if (savedKind(to) && !links[to].port) await openOn(to, p, false);
    });
  }
}

/** "It's my right glove now": the glove learns the hand it is connected as. */
export function keepHand(side: GloveSide): void {
  const l = links[side];
  if (!l.port) return;
  l.chosen = true;
  setStatus(side, { otherHand: false });
  void tellHand(side, l.port);
}

/** "Use it as my left glove": moves the glove to the hand it says, swapping if both are connected. */
export function useOtherHand(side: GloveSide): Promise<unknown> {
  const to = otherSide(side);
  return inTurn(async () => {
    const p = links[side].port;
    const q = links[to].port;
    if (!p) return;
    await Promise.all([disconnectGlove(side), disconnectGlove(to)]);
    forgetGlove(side);
    forgetGlove(to);
    if (await openOn(to, p, true)) rememberGlove(to, p);
    if (q && (await openOn(side, q, true))) rememberGlove(side, q);
  });
}

const deviceOf = (p: any) => p?.device_ ?? p;
/** Gloves that turned out not to be for the side they were tried on, and ones that can't say */
let notHere = new WeakSet<object>();
let cantSay = new WeakSet<object>();

async function openOn(side: GloveSide, p: any, byHand: boolean): Promise<boolean> {
  try {
    await p.open(openOptions(!!getSerialApi()?.viaUsb));
  } catch {
    return false;
  }
  setStatus(side, { remembered: true });
  void listenTo(side, p, byHand);
  return true;
}

let stopAsking: () => void = () => {};

/** Opens a glove and waits for it to say its hand. Leaves it open when it does. */
async function askHand(p: any, stopped: Promise<void>): Promise<Hand | null> {
  await p.open(openOptions(!!getSerialApi()?.viaUsb));
  const r = p.readable.getReader();
  let hand: Hand | null = null;
  let over = false;
  // An Uno restarts when it is opened, and may be pausing after a letter
  const late = new Promise<void>((done) => setTimeout(done, 6000));
  void Promise.race([late, stopped]).then(() => {
    if (over) return;
    over = true;
    r.cancel().catch(() => {});
  });
  const decoder = new TextDecoder();
  let text = '';
  try {
    while (!hand && !over) {
      const { value, done } = await r.read();
      if (done) break;
      const lines = (text + decoder.decode(value, { stream: true })).split(/\r?\n/);
      text = lines.pop() || '';
      for (const line of lines) hand = handIn(line) ?? hand;
    }
  } catch {
    // Unplugged
  }
  const known = !over && (hand === 'R' || hand === 'L') ? hand : null;
  if (!known && !over) await r.cancel().catch(() => {});
  over = true;
  r.releaseLock();
  if (!known) await p.close().catch(() => {});
  return known;
}

let opening: Promise<unknown> = Promise.resolve();

/** Connects the gloves it is sure about. Quiet when it can't: the Connect button is still there. */
function autoConnect(): Promise<boolean> {
  const run = async () => {
    const serialApi = getSerialApi();
    if (!serialApi?.api.getPorts || !handlers) return true;
    // The user may be choosing a glove right now
    const choosing = () => SIDES.some((s) => links[s].status.connecting);
    const allowedPorts = async () => (await serialApi.api.getPorts()).filter((p: any) => p.connected !== false);
    let allOpen = true;
    const unsure = new Set<GloveSide>();
    const openSure = async () => {
      unsure.clear();
      for (const side of SIDES) {
        if (links[side].port || !savedKind(side)) continue;
        const found = findGlove(side, await allowedPorts());
        if (choosing()) return;
        if (found.unsure) unsure.add(side);
        // When it doesn't open it is busy (the Arduino IDE may have it) or not ready yet
        if (found.port && !(await openOn(side, found.port, false))) allOpen = false;
      }
    };
    await openSure();

    // Gloves that look the same: ask each one which hand it is for
    if (unsure.size && !choosing()) {
      const kinds = [...unsure].map(savedKind);
      const ask = (await allowedPorts()).filter(
        (p: any) =>
          kinds.includes(kindOf(p)) && !cantSay.has(deviceOf(p)) && !SIDES.some((s) => samePort(links[s].port, p))
      );
      let stop = false;
      const stopped = new Promise<void>((done) => {
        stopAsking = () => {
          stop = true;
          done();
        };
      });
      await Promise.all(
        ask.map(async (p: any) => {
          try {
            const hand = await askHand(p, stopped);
            if (!hand) {
              if (!stop) cantSay.add(deviceOf(p));
              return;
            }
            const side = hand === 'R' ? 'right' : 'left';
            if (stop || links[side].port || !savedKind(side)) {
              await p.close().catch(() => {});
              return;
            }
            setStatus(side, { remembered: true });
            void listenTo(side, p, false);
          } catch {
            allOpen = false;
          }
        })
      );
      stopAsking = () => {};
      // One glove being known can settle the other
      if (ask.length && !choosing()) await openSure();
    }
    for (const side of SIDES) setStatus(side, { pickIt: unsure.has(side) && !links[side].port });
    return allOpen;
  };
  return inTurn(run).catch(() => true);
}

/** One change to the connections at a time */
function inTurn<T>(run: () => Promise<T>): Promise<T> {
  const result = opening.then(run);
  opening = result.catch(() => {});
  return result;
}

let autoStarted = false;
function startAutoConnect(): void {
  if (autoStarted) return;
  autoStarted = true;
  const nav = navigator as any;
  // Just after it is plugged in a glove may need a moment. Don't keep trying after that: it could
  // take the port while the Arduino IDE is about to upload.
  const arrived = async () => {
    // It may have new code by now
    notHere = new WeakSet();
    cantSay = new WeakSet();
    for (const wait of [300, 1200, 3000]) {
      await new Promise((r) => setTimeout(r, wait));
      if (await autoConnect()) return;
    }
  };
  (getSerialApi()?.viaUsb ? nav.usb : nav.serial)?.addEventListener?.('connect', arrived);
  // Coming back to the app, for example after closing the Serial Monitor
  window.addEventListener('focus', () => void autoConnect());
  void autoConnect();
}

// Notice when a glove is unplugged
if (typeof navigator !== 'undefined') {
  (navigator as any).serial?.addEventListener?.('disconnect', (e: any) => {
    for (const side of SIDES) {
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
