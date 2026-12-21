import React, { useState } from 'react';
import { Usb, CheckCircle2, AlertCircle, ExternalLink, HelpCircle, Play } from 'lucide-react';
import { connectGlove, disconnectGlove, handleGloveLine, useGloveStatus } from '../utils/gloveLink.ts';

/** Glove connection panel: plug in by USB, or tap letters when there's no glove. */
export const WebSerialConnector: React.FC = () => {
  const status = useGloveStatus();
  const [activeMode, setActiveMode] = useState<'webserial' | 'simulator'>('webserial');
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);

  return (
    <div className="panel panel-pad flex flex-col gap-4">
      <div className="panel-head">
        <div className="flex items-center gap-3">
          <div className="panel-icon" aria-hidden="true">
            <Usb />
          </div>
          <div>
            <h3 className="panel-title">Glove connection</h3>
            <p className="panel-sub">Plug in by USB, or try it without a glove</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <GloveStatusBadge connected={status.connected} />
          <button
            onClick={() => setShowTroubleshoot(!showTroubleshoot)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            title="Connection help"
            aria-label="Connection help"
            aria-expanded={showTroubleshoot}
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl text-xs font-medium">
        {(
          [
            ['webserial', 'USB'],
            ['simulator', 'No glove'],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            onClick={() => setActiveMode(mode)}
            aria-pressed={activeMode === mode}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg transition-all cursor-pointer ${
              activeMode === mode ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {mode === 'webserial' ? (
              <Usb className="w-3.5 h-3.5 text-signal-600" />
            ) : (
              <Play className="w-3.5 h-3.5 text-emerald-600" />
            )}
            {label}
          </button>
        ))}
      </div>

      {activeMode === 'webserial' && <ConnectControls />}

      {activeMode === 'simulator' && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">Tap a letter to send it as if the glove signed it:</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {['a', 'b', 'c', 'd', 'e', 'i', 'l', 'w', 'y'].map((char) => (
              <button
                key={char}
                onClick={() => handleGloveLine(char, 'simulator')}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-signal-100 text-slate-800 hover:text-signal-700 font-bold text-xs border border-slate-200 transition-colors uppercase cursor-pointer"
              >
                {char}
              </button>
            ))}
            <button
              onClick={() =>
                'hello'.split('').forEach((c, i) => setTimeout(() => handleGloveLine(c, 'simulator'), i * 300))
              }
              className="px-2.5 py-1 text-xs font-bold rounded-lg bg-signal-50 text-signal-700 border border-signal-200 hover:bg-signal-100 transition-colors cursor-pointer"
            >
              Stream "HELLO"
            </button>
          </div>
        </div>
      )}

      {showTroubleshoot && <ConnectionTips />}
    </div>
  );
};

export const GloveStatusBadge: React.FC<{ connected: boolean }> = ({ connected }) =>
  connected ? (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium">
      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
      Connected
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
      <span className="w-2 h-2 rounded-full bg-slate-400" />
      Not connected
    </span>
  );

/** Connect / Disconnect button with any error under it. Used by the panel and by setup. */
export const ConnectControls: React.FC<{ big?: boolean }> = ({ big }) => {
  const status = useGloveStatus();
  const standaloneUrl = typeof window !== 'undefined' ? window.location.href : '';
  const size = big ? 'px-5 py-3 text-sm' : 'px-4 py-2 text-xs';
  return (
    <div className="space-y-3">
      {!big && <p className="text-xs text-slate-500 leading-relaxed">Plug the glove into this device, then press Connect.</p>}
      {status.connected ? (
        <button
          onClick={() => disconnectGlove()}
          className={`${size} rounded-xl font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors cursor-pointer`}
        >
          Disconnect glove
        </button>
      ) : (
        <button
          onClick={() => connectGlove()}
          disabled={status.connecting}
          className={`${size} flex items-center gap-2 rounded-xl font-semibold bg-signal-600 text-white hover:bg-signal-700 disabled:opacity-50 transition-colors cursor-pointer`}
        >
          <Usb className="w-4 h-4" />
          {status.connecting ? 'Connecting…' : 'Connect glove'}
        </button>
      )}
      {status.error && (
        <div className="flex items-start gap-2 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-2">
            <span className="font-semibold block">{status.error}</span>
            {status.blocked && (
              <a
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold bg-rose-600 text-white"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open in its own tab
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/** Short checklist for when Connect doesn't work */
export const ConnectionTips: React.FC = () => (
  <ol className="list-decimal list-inside space-y-1.5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-[12px] leading-relaxed text-slate-600">
    <li>
      Use <strong>Chrome or Edge</strong> on a computer, or Chrome on Android with a USB OTG adapter. iPhone and iPad
      can't connect by USB.
    </li>
    <li>
      Close the <strong>Arduino IDE Serial Monitor</strong> (or any app using the port); only one app can use it at a
      time.
    </li>
    <li>
      The glove sketch must start with <code className="font-mono bg-white px-1 rounded">Serial.begin(9600);</code>
    </li>
  </ol>
);
