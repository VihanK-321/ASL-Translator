import React, { useState } from 'react';
import { Usb, CheckCircle2, AlertCircle, ExternalLink, HelpCircle, Play, Hand } from 'lucide-react';
import { connectGlove, disconnectAndForget, keepHand, useOtherHand, handleGloveLine, useGloveStatus, type GloveSide } from '../utils/gloveLink.ts';
import { READABLE_TWO_HAND_SIGNS } from '../utils/twoHandSigns.ts';
import { LeftHoldSetting } from './GloveCalibration.tsx';
import { MotionFeed } from './MotionFeed.tsx';

const SIDE_NAME: Record<GloveSide, string> = { right: 'Right glove', left: 'Left glove' };
const SIDE_HINT: Record<GloveSide, string> = {
  right: 'Your main hand: fingerspells and signs',
  left: 'Optional: adds two-handed signs',
};

/** Glove connection panel: plug in one or two gloves by USB, or tap letters when there's no glove. */
export const WebSerialConnector: React.FC = () => {
  const right = useGloveStatus('right');
  const left = useGloveStatus('left');
  const [activeMode, setActiveMode] = useState<'webserial' | 'simulator'>('webserial');
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);
  const both = right.connected && left.connected;

  return (
    <div className="panel panel-pad flex flex-col gap-4">
      <div className="panel-head">
        <div className="flex items-center gap-3">
          <div className="panel-icon" aria-hidden="true">
            <Usb />
          </div>
          <div>
            <h3 className="panel-title">Gloves</h3>
            <p className="panel-sub">One glove to fingerspell, or two for two-handed signs</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <GloveStatusBadge connected={right.connected} label={both ? 'Both connected' : undefined} />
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

      {activeMode === 'webserial' && (
        <div className="space-y-3">
          <GloveRow side="right" />
          <GloveRow side="left" />
        </div>
      )}

      {activeMode === 'simulator' && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">Tap a letter to send it as if the right glove signed it:</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {['a', 'b', 'c', 'd', 'e', 'i', 'l', 'w', 'y'].map((char) => (
              <button
                key={char}
                onClick={() => handleGloveLine(char, 'simulator', 'right')}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-signal-100 text-slate-800 hover:text-signal-700 font-bold text-xs border border-slate-200 transition-colors uppercase cursor-pointer"
              >
                {char}
              </button>
            ))}
            <button
              onClick={() =>
                'hello'.split('').forEach((c, i) => setTimeout(() => handleGloveLine(c, 'simulator', 'right'), i * 300))
              }
              className="px-2.5 py-1 text-xs font-bold rounded-lg bg-signal-50 text-signal-700 border border-signal-200 hover:bg-signal-100 transition-colors cursor-pointer"
            >
              Stream "HELLO"
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Two-handed: tap a <strong>left hand</strong> shape first, then the right letter (for example left B, then
            right A for HELP).
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {[...new Set(READABLE_TWO_HAND_SIGNS.map((s) => s.left))].map((char) => (
              <button
                key={char}
                onClick={() => handleGloveLine(char, 'simulator', 'left')}
                className="h-8 px-2 rounded-lg bg-white hover:bg-signal-50 text-slate-800 font-bold text-xs border border-slate-300 transition-colors cursor-pointer"
                title={`Left hand holds ${char.toUpperCase()}`}
              >
                Left {char.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      )}

      {showTroubleshoot && <ConnectionTips />}
    </div>
  );
};

/** One glove's row: name, what it's for, status and its Connect button */
const GloveRow: React.FC<{ side: GloveSide }> = ({ side }) => {
  const status = useGloveStatus(side);
  return (
    <div className="rounded-2xl border border-slate-200 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Hand className={`w-4 h-4 shrink-0 text-slate-600 ${side === 'left' ? '-scale-x-100' : ''}`} aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-[14px] font-bold text-slate-900">{SIDE_NAME[side]}</div>
            <div className="text-[12px] text-slate-500">{SIDE_HINT[side]}</div>
          </div>
        </div>
        <GloveStatusBadge connected={status.connected} />
      </div>
      <ConnectControls side={side} />
      {side === 'left' && status.connected && <LeftHoldSetting compact />}
    </div>
  );
};

export const GloveStatusBadge: React.FC<{ connected: boolean; label?: string }> = ({ connected, label }) =>
  connected ? (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium shrink-0">
      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
      {label ?? 'Connected'}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium shrink-0">
      <span className="w-2 h-2 rounded-full bg-slate-400" />
      Not connected
    </span>
  );

/** Connect / Disconnect button for one glove, with any error under it. Used by the panel and by setup. */
export const ConnectControls: React.FC<{ big?: boolean; side?: GloveSide }> = ({ big, side: sideProp }) => {
  const side: GloveSide = sideProp ?? 'right';
  const status = useGloveStatus(side);
  const standaloneUrl = typeof window !== 'undefined' ? window.location.href : '';
  const size = big ? 'px-5 py-3 text-sm' : 'px-4 py-2 text-xs';
  const which = side === 'left' ? 'left glove' : 'glove';
  return (
    <div className="space-y-3">
      {status.connected ? (
        <button
          onClick={() => disconnectAndForget(side)}
          className={`${size} rounded-xl font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors cursor-pointer`}
        >
          Disconnect {which}
        </button>
      ) : (
        <button
          onClick={() => connectGlove(side)}
          disabled={status.connecting}
          className={`${size} flex items-center gap-2 rounded-xl font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
            side === 'left'
              ? 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50'
              : 'bg-signal-600 text-white hover:bg-signal-700'
          }`}
        >
          <Usb className="w-4 h-4" />
          {status.connecting ? 'Connecting…' : `Connect ${which}`}
        </button>
      )}
      {status.connected && <MotionFeed side={side} />}
      {status.connected && status.otherHand && (
        <div role="alert" className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[13px] text-amber-900 space-y-2">
          <p className="font-semibold">
            This glove remembers being your {side === 'left' ? 'right' : 'left'} one. Which hand is it for?
          </p>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => useOtherHand(side)} className="panel-btn">
              My {side === 'left' ? 'right' : 'left'} hand
            </button>
            <button onClick={() => keepHand(side)} className="panel-btn">
              My {side} hand now
            </button>
          </div>
        </div>
      )}
      {status.connected && status.remembered && !status.otherHand && (
        <p className="text-[12px] text-slate-500">Connects by itself next time. Disconnect turns that off.</p>
      )}
      {!status.connected && status.pickIt && !status.error && (
        <p className="text-[12px] text-slate-500">
          Your browser can't tell your gloves apart. Press the button and pick this one. With the newest glove code,
          each glove remembers its hand.
        </p>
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
    <li>
      Two gloves: plug both in, press <strong>Connect glove</strong> and pick one, then{' '}
      <strong>Connect left glove</strong> and pick the other. The left glove has its own, quicker code (Setup → User guide → For builders: how the glove works → Arduino code → Left glove), but the standard sketch works on it too.
    </li>
  </ol>
);
