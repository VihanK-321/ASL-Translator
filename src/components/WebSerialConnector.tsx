import React, { useState, useEffect, useRef } from 'react';
import { SerialStatus, SensorReading } from '../types.ts';
import {
  Usb,
  RefreshCw,
  Terminal,
  CheckCircle2,
  AlertCircle,
  XCircle,
  ExternalLink,
  Copy,
  Check,
  Radio,
  HelpCircle,
  Play,
  Share2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

import { serial as usbSerialPolyfill } from 'web-serial-polyfill';
import { getAllActiveRules } from '../utils/aslRules.ts';
import { readingsToSensors } from '../utils/pinMap.ts';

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

const isAppleMobile = () =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

interface WebSerialConnectorProps {
  onLetterReceived: (letter: string, source: 'serial' | 'simulator') => void;
  onSensorsReceived?: (sensors: SensorReading) => void;
}

export const WebSerialConnector: React.FC<WebSerialConnectorProps> = ({
  onLetterReceived,
  onSensorsReceived,
}) => {
  const [activeMode, setActiveMode] = useState<'webserial' | 'bridge' | 'simulator'>('webserial');
  const [status, setStatus] = useState<SerialStatus>({
    connected: false,
    baudRate: 9600,
    isSupported: getSerialApi() !== null,
  });

  const [permissionsPolicyBlocked, setPermissionsPolicyBlocked] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedScript, setCopiedScript] = useState<'python' | 'node' | null>(null);
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);

  // WebSocket Local Bridge state
  const [wsUrl, setWsUrl] = useState('ws://127.0.0.1:8765');
  const [wsStatus, setWsStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected');
  const [wsError, setWsError] = useState<string | null>(null);

  const [logs, setLogs] = useState<string[]>([]);
  const [manualInput, setManualInput] = useState('');
  
  const portRef = useRef<any>(null);
  const readerRef = useRef<any>(null);
  const keepReadingRef = useRef<boolean>(false);
  const wsRef = useRef<WebSocket | null>(null);

  const standaloneUrl = typeof window !== 'undefined' ? window.location.href : '';

  useEffect(() => {
    // Detect if running inside an iframe (like AI Studio preview)
    const inIframe = typeof window !== 'undefined' && window.self !== window.top;
    setIsInIframe(inIframe);

    // Check if Permissions-Policy blocks serial API if featurePolicy is available
    if (typeof document !== 'undefined') {
      const docWithPolicy = document as any;
      if (docWithPolicy.featurePolicy?.allowsFeature && !docWithPolicy.featurePolicy.allowsFeature('serial')) {
        setPermissionsPolicyBlocked(true);
      }
    }
  }, []);

  const addLog = (msg: string) => {
    setLogs((prev) => [
      `[${new Date().toLocaleTimeString()}] ${msg}`,
      ...prev.slice(0, 49),
    ]);
  };

  const copyToClipboard = (text: string, type: 'url' | 'python' | 'node') => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      if (type === 'url') {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2500);
      } else {
        setCopiedScript(type);
        setTimeout(() => setCopiedScript(null), 2500);
      }
    }
  };

  // The read loop outlives renders, so it must call the LATEST props, not the ones
  // captured when Connect was clicked (stale closure).
  const callbacksRef = useRef({ onLetterReceived, onSensorsReceived });
  callbacksRef.current = { onLetterReceived, onSensorsReceived };
  const readLoopDoneRef = useRef<Promise<void> | null>(null);
  const lastSerialLetterAtRef = useRef(0);

  // --- WEBSERIAL DIRECT (USB) ---
  const disconnectSerial = async (reason = 'Disconnected from USB Serial port.') => {
    keepReadingRef.current = false;
    const port = portRef.current;
    portRef.current = null;
    try {
      // Cancelling the reader ends the read loop; wait for it to release its lock,
      // otherwise port.close() throws and the port stays open (and "busy" on reconnect).
      await readerRef.current?.cancel().catch(() => {});
      await readLoopDoneRef.current?.catch(() => {});
      await port?.close();
    } catch (err: any) {
      console.warn('Disconnect error:', err);
    }
    readerRef.current = null;
    readLoopDoneRef.current = null;
    if (port) {
      setStatus((s) => ({ ...s, connected: false, portName: undefined }));
      addLog(reason);
    }
  };

  // Reads lines until disconnect. Recovers from non-fatal errors (framing/parity/buffer
  // overrun), which replace port.readable with a fresh stream.
  const readLoop = async (port: any) => {
    const decoder = new TextDecoder();
    let buffer = '';
    while (port.readable && keepReadingRef.current) {
      const reader = port.readable.getReader();
      readerRef.current = reader;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed) handleIncomingSerialLine(trimmed, 'serial');
          }
        }
      } catch (err: any) {
        if (keepReadingRef.current) addLog(`Serial read error: ${err.message}`);
      } finally {
        reader.releaseLock();
      }
    }
  };

  const connectSerial = async () => {
    const serialApi = getSerialApi();
    if (!serialApi) {
      setStatus((s) => ({
        ...s,
        error: isAppleMobile()
          ? "iPhone and iPad browsers can't open USB devices, so the glove can't plug in here. Use Chrome on an Android phone (with a USB OTG adapter) or Chrome/Edge on a computer."
          : 'This browser has no USB serial access. Use Chrome or Edge on a computer, or Chrome on Android with a USB OTG adapter.',
      }));
      return;
    }

    let port: any = null;
    try {
      setStatus((s) => ({ ...s, error: undefined }));
      setPermissionsPolicyBlocked(false);
      if (portRef.current) await disconnectSerial('Closed previous port.');

      // Request serial port from user
      port = await serialApi.api.requestPort();
      if (serialApi.viaUsb) addLog('Using USB (WebUSB) connection for this phone or tablet.');
      try {
        await port.open({ baudRate: status.baudRate }); // matching Serial.begin(9600)
      } catch (err: any) {
        // Port left open by an earlier session of this page: close and retry once.
        if (err.name === 'InvalidStateError') {
          await port.close().catch(() => {});
          await port.open({ baudRate: status.baudRate });
        } else {
          throw err;
        }
      }
      portRef.current = port;
      keepReadingRef.current = true;
      setStatus((s) => ({ ...s, connected: true, portName: 'Arduino USB (9600 baud)' }));
      addLog(`Connected to Arduino Serial at ${status.baudRate} baud.`);

      const done = readLoop(port);
      readLoopDoneRef.current = done;
      await done;
      // Loop ended without the user clicking Disconnect: the device went away.
      if (portRef.current === port) await disconnectSerial('Arduino disconnected (cable unplugged or reset).');
    } catch (err: any) {
      if (err.name === 'NotFoundError') {
        // User dismissed the browser port-picker prompt without picking
        if (serialApi.viaUsb) {
          addLog(
            'No device picked. If the glove is not in the list, check the OTG adapter, and note that only boards with native USB serial (not CH340/FTDI clone chips) work on phones.'
          );
        }
        return;
      }
      if (port && portRef.current !== port) await port.close().catch(() => {});
      if (err.name === 'NetworkError' || err.name === 'InvalidStateError') {
        setStatus((s) => ({
          ...s,
          connected: false,
          error:
            'Could not open the port — it is busy. Close the Arduino IDE Serial Monitor (or any other app using the COM port), then try again.',
        }));
        addLog(`Serial Error: ${err.message}`);
        return;
      }

      const isPolicyBlocked =
        err.name === 'SecurityError' ||
        err.message?.toLowerCase().includes('permissions policy') ||
        err.message?.toLowerCase().includes('disallowed by permissions policy') ||
        err.message?.toLowerCase().includes('feature "serial"');

      if (isPolicyBlocked) {
        setPermissionsPolicyBlocked(true);
        setStatus((s) => ({
          ...s,
          error:
            'Access to Web Serial USB is blocked inside this embedded preview iframe by the browser\'s Permissions Policy.',
        }));
        addLog('SecurityError: Browser disallowed "serial" inside embedded preview iframe.');
      } else {
        setStatus((s) => ({
          ...s,
          connected: false,
          error:
            err.message ||
            'Failed to open serial port. Ensure no other program (such as Arduino IDE Serial Monitor) has the port open.',
        }));
        addLog(`Serial Error: ${err.message}`);
      }
    }
  };

  // --- LOCAL WEBSOCKET BRIDGE ---
  const connectWebSocketBridge = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    try {
      setWsStatus('connecting');
      setWsError(null);
      addLog(`Connecting to Local WebSocket Bridge at ${wsUrl}...`);

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsStatus('connected');
        addLog(`WebSocket Bridge connected at ${wsUrl}! Streaming glove data...`);
      };

      ws.onmessage = (event) => {
        const data = typeof event.data === 'string' ? event.data : '';
        const lines = data.split('\n');
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          handleIncomingSerialLine(trimmed, 'serial');
        }
      };

      ws.onerror = () => {
        setWsStatus('error');
        setWsError(`Could not connect to ${wsUrl}. Verify your local bridge script is running in terminal.`);
        addLog(`WebSocket error at ${wsUrl}`);
      };

      ws.onclose = () => {
        setWsStatus('disconnected');
        addLog(`WebSocket Bridge closed.`);
      };
    } catch (err: any) {
      setWsStatus('error');
      setWsError(err.message || 'Failed to initialize WebSocket');
    }
  };

  const disconnectWebSocketBridge = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setWsStatus('disconnected');
    addLog('Disconnected from Local WebSocket Bridge.');
  };

  // Clean up on unmount; also notice when the Arduino is unplugged.
  useEffect(() => {
    const serial = (navigator as any).serial;
    const onUnplug = (e: any) => {
      if (portRef.current && e.target === portRef.current) {
        disconnectSerial('Arduino unplugged.');
      }
    };
    serial?.addEventListener?.('disconnect', onUnplug);
    return () => {
      serial?.removeEventListener?.('disconnect', onUnplug);
      if (wsRef.current) {
        wsRef.current.close();
      }
      disconnectSerial();
    };
  }, []);

  // Shared parser for incoming serial line
  const handleIncomingSerialLine = (trimmed: string, source: 'serial' | 'simulator') => {
    addLog(`RX: ${trimmed}`);
    const { onLetterReceived, onSensorsReceived } = callbacksRef.current;

    // Check if it's a single letter printed by user's code: Serial.println("a");
    if (/^[a-zA-Z]$/.test(trimmed)) {
      // Some rules in the sketch overlap (e.g. X and Z are identical, E and S overlap),
      // so one reading can print two letters back-to-back. Lines within 300 ms belong
      // to the same reading: keep the first, ignore the rest.
      const now = Date.now();
      if (source === 'serial' && now - lastSerialLetterAtRef.current < 300) {
        lastSerialLetterAtRef.current = now;
        addLog(`  ↳ "${trimmed}" also matched the same reading — ignored`);
        return;
      }
      if (source === 'serial') lastSerialLetterAtRef.current = now;
      onLetterReceived(trimmed.toLowerCase(), source);
    } else if (trimmed.includes(',')) {
      // Raw sensor values in pin order A0..A4: "thumb,index,middle,ring,little"
      // e.g. "850,950,950,950,950"  (an optional "RAW:" prefix is allowed)
      const parts = trimmed
        .replace(/^RAW[:,]?\s*/i, '')
        .split(',')
        .map((p) => parseInt(p.trim(), 10));
      if (parts.length === 5 && parts.every((n) => !isNaN(n)) && onSensorsReceived) {
        // Pin order is turned into fingers using the wiring from Finger check (Tune).
        onSensorsReceived(readingsToSensors(parts));
      }
    } else if (
      getAllActiveRules().some((r) => r.letter.length > 1 && r.letter.toLowerCase() === trimmed.toLowerCase())
    ) {
      // A word sign printed by the glove ("i love you", "hi" or a recorded custom word)
      onLetterReceived(trimmed.toLowerCase(), source);
    } else if (trimmed.length > 1 && /^[a-zA-Z]+$/.test(trimmed)) {
      // If a word is printed, emit each letter sequentially
      for (const char of trimmed.split('')) {
        onLetterReceived(char.toLowerCase(), source);
      }
    }
  };

  // Simulate manual incoming line from hardware
  const handleSimulateInput = (e: React.FormEvent) => {
    e.preventDefault();
    const val = manualInput.trim();
    if (!val) return;

    addLog(`Simulated RX: "${val}"`);
    handleIncomingSerialLine(val, 'simulator');
    setManualInput('');
  };

  const pythonScript = `# 1. Install prerequisites in terminal:
# pip install pyserial websockets
#
# 2. Run this Python script (replace COM3 with your Arduino port, or /dev/ttyUSB0 on Mac/Linux):
import asyncio, serial, websockets

PORT = 'COM3'  # Change to your Arduino COM port
BAUD = 9600

async def handler(websocket):
    print("Web client connected from ASL Studio!")
    try:
        with serial.Serial(PORT, BAUD, timeout=1) as ser:
            print(f"Reading from {PORT} at {BAUD} baud...")
            while True:
                line = ser.readline().decode('utf-8', errors='ignore').strip()
                if line:
                    print(f"Glove: {line}")
                    await websocket.send(line)
                await asyncio.sleep(0.01)
    except Exception as e:
        print(f"Serial error: {e}")

async def main():
    print(f"Starting ASL Serial Bridge on ws://127.0.0.1:8765 for {PORT}")
    async with websockets.serve(handler, "127.0.0.1", 8765):
        await asyncio.Future()

if __name__ == "__main__":
    asyncio.run(main())`;

  const nodeScript = `// 1. In terminal, install serialport and ws:
// npm install serialport ws
//
// 2. Run: node bridge.js (adjust COM3 to your Arduino port):
const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const { WebSocketServer } = require('ws');

const port = new SerialPort({ path: 'COM3', baudRate: 9600 });
const parser = port.pipe(new ReadlineParser({ delimiter: '\\r\\n' }));
const wss = new WebSocketServer({ port: 8765 });

console.log('ASL Glove Bridge listening on ws://127.0.0.1:8765');
wss.on('connection', (ws) => {
  console.log('App connected!');
  parser.on('data', (data) => ws.send(data));
});`;

  return (
    <div className="panel panel-pad flex flex-col gap-4">
      {/* Header & Status Indicator */}
      <div className="panel-head">
        <div className="flex items-center gap-3">
          <div className="panel-icon" aria-hidden="true">
            <Usb />
          </div>
          <div>
            <h3 className="panel-title">Hardware Glove Serial Interface</h3>
            <p className="panel-sub">Connect the glove by USB, a local bridge, or try the simulator</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {status.connected ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              USB Connected (9600 bps)
            </span>
          ) : wsStatus === 'connected' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ink-50 text-ink-700 border border-ink-200 text-xs font-medium">
              <Radio className="w-3.5 h-3.5 text-ink-600 animate-pulse" />
              Bridge Connected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              Ready to Connect
            </span>
          )}

          <button
            onClick={() => setShowTroubleshoot(!showTroubleshoot)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            title="USB Connection Help & Troubleshooting"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mode Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl text-xs font-medium">
        <button
          onClick={() => setActiveMode('webserial')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg transition-all cursor-pointer ${
            activeMode === 'webserial'
              ? 'bg-white text-slate-900 shadow-xs font-bold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Usb className="w-3.5 h-3.5 text-signal-600" />
          Web Serial (USB)
        </button>
        <button
          onClick={() => setActiveMode('bridge')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg transition-all cursor-pointer ${
            activeMode === 'bridge'
              ? 'bg-white text-slate-900 shadow-xs font-bold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Radio className="w-3.5 h-3.5 text-ink-600" />
          Local Bridge (Iframe Fix)
        </button>
        <button
          onClick={() => setActiveMode('simulator')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg transition-all cursor-pointer ${
            activeMode === 'simulator'
              ? 'bg-white text-slate-900 shadow-xs font-bold'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Play className="w-3.5 h-3.5 text-emerald-600" />
          Simulator &amp; Test
        </button>
      </div>

      {/* Permissions Policy Alert Callout (If blocked or inside iframe) */}
      {(permissionsPolicyBlocked || (isInIframe && activeMode === 'webserial')) && (
        <div className="p-3.5 bg-amber-50 border border-amber-200/80 rounded-xl space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-amber-900">
                {permissionsPolicyBlocked
                  ? 'Access Disallowed by Browser Permissions Policy'
                  : 'Embedded Preview Detected (Web Serial Iframe Sandbox)'}
              </h4>
              <p className="text-[11px] text-amber-800 leading-relaxed">
                Browsers (Chrome/Edge) disallow the Web Serial API (<code className="font-mono bg-amber-100/70 px-1 py-0.5 rounded text-amber-900">navigator.serial.requestPort</code>) inside embedded sandboxed iframes.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={standaloneUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-xs transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open in Direct Standalone Tab (Full USB Access)
            </a>

            <button
              onClick={() => copyToClipboard(standaloneUrl, 'url')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-amber-900 border border-amber-300 hover:bg-amber-50 transition-colors cursor-pointer"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedUrl ? 'URL Copied!' : 'Copy Direct URL'}
            </button>

            <button
              onClick={() => setActiveMode('bridge')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:text-amber-950 underline underline-offset-2 cursor-pointer"
            >
              Or use Local WebSocket Bridge (works in iframe) →
            </button>
          </div>
        </div>
      )}

      {/* MODE 1: DIRECT WEB SERIAL (USB) */}
      {activeMode === 'webserial' && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500 leading-relaxed">
            Connect your physical Arduino glove running <code className="bg-slate-100 px-1 py-0.5 rounded text-signal-700 font-mono text-[11px]">Serial.begin(9600)</code> via USB to stream live ASL signals into this applet.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {status.connected ? (
              <button
                onClick={() => disconnectSerial()}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                Disconnect Arduino
              </button>
            ) : (
              <button
                onClick={connectSerial}
                disabled={!status.isSupported}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-signal-600 text-white hover:bg-signal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-xs"
              >
                <Usb className="w-3.5 h-3.5" />
                Connect Arduino Glove via USB
              </button>
            )}

            <span className="text-[11px] text-slate-400">
              Streams <code className="font-mono text-slate-600">Serial.println("a")</code> or CSV values
            </span>
          </div>

          {status.error && (
            <div className="flex items-start gap-2 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-semibold block">{status.error}</span>
                <span className="text-[11px] text-rose-700 block">
                  Tip: If using this embedded preview, click <strong>"Open in Direct Standalone Tab"</strong> above or switch to <strong>"Local Bridge"</strong> to connect immediately.
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: LOCAL WEBSOCKET BRIDGE */}
      {activeMode === 'bridge' && (
        <div className="space-y-3">
          <div className="text-xs text-slate-600 leading-relaxed bg-ink-50/60 border border-ink-100 p-3 rounded-xl space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-ink-950">
              <Radio className="w-4 h-4 text-ink-600" />
              Universal Local Bridge (Bypasses Iframe Permissions Policy)
            </div>
            <p className="text-[11px] text-ink-900/80">
              Stream data from your Arduino COM port directly into this preview iframe using a tiny local script. No browser permission hurdles!
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={wsUrl}
              onChange={(e) => setWsUrl(e.target.value)}
              placeholder="ws://127.0.0.1:8765"
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-800 focus:bg-white focus:ring-1 focus:ring-ink-500 w-48"
            />

            {wsStatus === 'connected' ? (
              <button
                onClick={disconnectWebSocketBridge}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                Disconnect Bridge
              </button>
            ) : (
              <button
                onClick={connectWebSocketBridge}
                disabled={wsStatus === 'connecting'}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-ink-600 text-white hover:bg-ink-700 disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${wsStatus === 'connecting' ? 'animate-spin' : ''}`} />
                {wsStatus === 'connecting' ? 'Connecting...' : 'Connect Local Bridge'}
              </button>
            )}

            <button
              onClick={() => copyToClipboard(pythonScript, 'python')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              title="Copy Python serial-to-websocket bridge script"
            >
              {copiedScript === 'python' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedScript === 'python' ? 'Python Script Copied!' : 'Copy Python Bridge'}
            </button>
          </div>

          {wsError && (
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{wsError}</span>
            </div>
          )}

          {/* Quick Script Viewer */}
          <details className="text-xs bg-slate-900 rounded-xl p-3 text-slate-300 font-mono">
            <summary className="cursor-pointer font-sans font-medium text-slate-300 hover:text-white select-none">
              View Python Bridge Script (Click to Expand)
            </summary>
            <pre className="mt-2 text-[10px] leading-tight text-slate-300 overflow-x-auto p-2 bg-slate-950 rounded-lg">
              {pythonScript}
            </pre>
          </details>
        </div>
      )}

      {/* MODE 3: SIMULATOR & TEST */}
      {activeMode === 'simulator' && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">
            Send simulated serial lines to test letter recognition and phrase builder without hardware:
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            {['a', 'b', 'c', 'd', 'e', 'i', 'l', 'w', 'y'].map((char) => (
              <button
                key={char}
                onClick={() => {
                  addLog(`Simulated RX: "${char}"`);
                  onLetterReceived(char, 'simulator');
                }}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-signal-100 text-slate-800 hover:text-signal-700 font-bold text-xs border border-slate-200 transition-colors uppercase cursor-pointer"
              >
                {char}
              </button>
            ))}
            <button
              onClick={() => {
                const word = 'hello';
                addLog(`Simulated RX Word: "${word}"`);
                word.split('').forEach((c, idx) => {
                  setTimeout(() => onLetterReceived(c, 'simulator'), idx * 300);
                });
              }}
              className="px-2.5 py-1 text-xs font-bold rounded-lg bg-signal-50 text-signal-700 border border-signal-200 hover:bg-signal-100 transition-colors cursor-pointer"
            >
              Stream "HELLO"
            </button>
            <button
              onClick={() => {
                if (onSensorsReceived) {
                  // Flat hand ADC snapshot
                  onSensorsReceived({ a: 950, c: 950, d: 950, b: 950, e: 950 });
                  addLog('Simulated RX: "950,950,950,950,950" (Flat Hand)');
                }
              }}
              className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Simulate Flat Hand ADC
            </button>
          </div>
        </div>
      )}

      {/* Manual Terminal Line Injection Form */}
      <form onSubmit={handleSimulateInput} className="flex gap-2 pt-1">
        <div className="relative flex-1">
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Type serial output (e.g. 'a', 'b', or '850,950,950,950,950') to inject..."
            className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-800 focus:bg-white focus:ring-1 focus:ring-signal-500"
          />
        </div>
        <button
          type="submit"
          className="px-3.5 py-1.5 text-xs font-semibold bg-slate-800 text-slate-100 rounded-xl hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
        >
          Inject Line
        </button>
      </form>

      {/* Troubleshooting Checklist Accordion */}
      {showTroubleshoot && (
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 space-y-2">
          <div className="flex items-center justify-between font-bold text-slate-900 border-b border-slate-200 pb-1.5">
            <span>Hardware &amp; Permissions Policy Troubleshooting Checklist</span>
            <button
              onClick={() => setShowTroubleshoot(false)}
              className="text-slate-400 hover:text-slate-600"
            >
              ✕
            </button>
          </div>
          <ol className="list-decimal list-inside space-y-1.5 text-[11px] leading-relaxed text-slate-600">
            <li>
              <strong>Permissions Policy Error:</strong> If you see <em>"Access to the feature 'serial' is disallowed by permissions policy"</em>, it means the current page is embedded inside an iframe. Click <strong>"Open in Direct Standalone Tab"</strong> to run top-level.
            </li>
            <li>
              <strong>Supported Browsers:</strong> Web Serial requires <strong>Google Chrome, Microsoft Edge, or Opera</strong> on desktop. (Safari and Firefox do not currently support Web Serial).
            </li>
            <li>
              <strong>Close Arduino IDE Serial Monitor:</strong> USB COM ports are exclusive. If Arduino IDE's Serial Monitor, Cura, or PuTTY is open, the browser cannot open the port. Close them and retry.
            </li>
            <li>
              <strong>Baud Rate:</strong> Confirm your Arduino code initializes at 9600 baud: <code className="font-mono bg-white px-1 py-0.5 rounded text-signal-700">Serial.begin(9600);</code>
            </li>
            <li>
              <strong>Local Bridge Alternative:</strong> If you prefer staying in the iframe, switch to the <em>"Local Bridge"</em> tab and run the 1-line Python bridge.
            </li>
          </ol>
        </div>
      )}

      {/* Terminal Log Output */}
      <div className="bg-slate-900 rounded-xl p-3 text-slate-300 font-mono text-[11px] h-28 overflow-y-auto border border-slate-800 flex flex-col-reverse">
        {logs.length === 0 ? (
          <div className="text-slate-500 italic">
            Waiting for serial traffic from USB / COM port or Local Bridge...
          </div>
        ) : (
          logs.map((l, i) => (
            <div key={i} className="leading-tight py-0.5 font-mono">
              {l}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

