import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Hand, Usb, X } from 'lucide-react';
import { SensorReading } from '../types.ts';
import { useGloveStatus } from '../utils/gloveLink.ts';
import { ConnectControls, ConnectionTips, GloveStatusBadge } from './WebSerialConnector.tsx';
import { FingerCheck } from './FingerCheck.tsx';

const SETUP_DONE_KEY = 'asl_glove_setup_done';
const SETUP_SHOWN_KEY = 'asl_glove_setup_shown';

// Opening the app again offers setup again, even in a tab where it was closed before. Only a
// refresh keeps it closed (that includes the refresh for a new version), not a tab the browser
// restored or had put to sleep.
try {
  const visit = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const asleep = (document as Document & { wasDiscarded?: boolean }).wasDiscarded;
  if (visit?.type !== 'reload' || asleep) sessionStorage.removeItem(SETUP_SHOWN_KEY);
} catch {}

/** Show the setup pop-up on every sign-in and each time the app is opened (not on a refresh), until it is closed. */
export function shouldOfferSetup(): boolean {
  try {
    // Finishing setup doesn't stop it next time
    return sessionStorage.getItem(SETUP_SHOWN_KEY) !== '1';
  } catch {
    return false;
  }
}
export function markSetupOffered(): void {
  try {
    sessionStorage.setItem(SETUP_SHOWN_KEY, '1');
  } catch {}
}
/** A new sign-in should offer setup again (if it isn't finished). */
export function resetSetupOffer(): void {
  try {
    sessionStorage.removeItem(SETUP_SHOWN_KEY);
  } catch {}
}
function markSetupDone(): void {
  try {
    localStorage.setItem(SETUP_DONE_KEY, '1');
  } catch {}
}

type Step = 'connect' | 'fingers' | 'try' | 'done';
const STEPS: { id: Step; label: string }[] = [
  { id: 'connect', label: 'Connect' },
  { id: 'fingers', label: 'Fingers' },
  { id: 'try', label: 'Try it' },
  { id: 'done', label: 'Done' },
];

interface Props {
  sensors: SensorReading;
  /** Readings before calibration, for the finger check */
  rawSensors: SensorReading | null;
  /** The last letter the app got from the glove (or detected), lower case */
  lastLetter: string | null;
  /** How many letters have arrived so far; goes up by one with each letter, even a repeat */
  letterCount: number;
  /** Setup finished: go and use the app */
  onFinish: () => void;
}

/** Three short steps: plug the glove in, check which finger is on which pin, sign a letter. */
export const GloveSetup: React.FC<Props> = ({ sensors, rawSensors, lastLetter, letterCount, onFinish }) => {
  const status = useGloveStatus();
  const [step, setStep] = useState<Step>('connect');
  const [showTips, setShowTips] = useState(false);
  const idx = STEPS.findIndex((s) => s.id === step);
  const go = (d: number) => setStep(STEPS[Math.max(0, Math.min(STEPS.length - 1, idx + d))].id);

  // "Try it": wait for a fresh letter, ignoring whatever came before this step
  const [seen, setSeen] = useState<string | null>(null);
  const prevCount = useRef(letterCount);
  useEffect(() => {
    if (step === 'try') {
      setSeen(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  useEffect(() => {
    if (step === 'try' && lastLetter && letterCount > prevCount.current) setSeen(lastLetter);
    prevCount.current = letterCount;
  }, [letterCount, lastLetter, step]);

  const finish = () => {
    markSetupDone();
    onFinish();
  };

  return (
    <div className="space-y-5">
      {/* Progress */}
      <ol className="flex items-center gap-2" aria-label="Setup steps">
        {STEPS.map((s, i) => (
          <li key={s.id} className="flex items-center gap-2 flex-1 min-w-0" aria-current={s.id === step ? 'step' : undefined}>
            <span
              className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-[13px] font-bold ${
                i < idx ? 'bg-[#0d1321] text-white' : i === idx ? 'bg-[#ff5b2e] text-white' : 'bg-[#eef0f3] text-[#5b6372]'
              }`}
            >
              {i < idx ? <Check className="w-4 h-4" aria-hidden="true" /> : i + 1}
            </span>
            <span className={`text-[13px] truncate ${i === idx ? 'font-bold text-[#0d1321]' : 'text-[#5b6372]'}`}>
              {s.label}
            </span>
          </li>
        ))}
      </ol>

      {step === 'connect' && (
        <section className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0d1321]">Plug in your glove</h3>
              <p className="text-[14px] text-[#3a4150] mt-1">
                Connect the glove to this device with its USB cable, then press <strong>Connect glove</strong> and pick
                it from the list.
              </p>
            </div>
            <GloveStatusBadge connected={status.connected} />
          </div>
          <ConnectControls big />
          <div className="rounded-2xl border border-[#e3e6eb] bg-[#f7f8fa] p-3 space-y-2">
            <p className="text-[14px] text-[#3a4150]">
              <strong>Have a second glove?</strong> Connect it as your left glove to add two-handed signs, like HELP and
              SCHOOL. This is optional.
            </p>
            <ConnectControls side="left" />
          </div>
          {status.connected && (
            <p className="text-[14px] font-semibold text-emerald-700 flex items-center gap-1.5">
              <Check className="w-4 h-4" aria-hidden="true" /> The glove is connected.
            </p>
          )}
          <button
            onClick={() => setShowTips(!showTips)}
            className="text-[13px] font-semibold text-[#5b6372] hover:text-[#0d1321] underline underline-offset-2 cursor-pointer"
            aria-expanded={showTips}
          >
            {showTips ? 'Hide help' : "It won't connect"}
          </button>
          {showTips && <ConnectionTips />}
        </section>
      )}

      {step === 'fingers' && (
        <section className="space-y-3">
          <div>
            <h3 className="font-display text-lg font-bold text-[#0d1321]">Check your fingers</h3>
            <p className="text-[14px] text-[#3a4150] mt-1">
              This makes sure each sensor is read as the right finger. It needs the glove to send raw readings; if
              your glove sends letters, you can skip this.
            </p>
          </div>
          <FingerCheck currentSensors={rawSensors ?? sensors} />
        </section>
      )}

      {step === 'try' && (
        <section className="space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#0d1321]">Sign a letter</h3>
            <p className="text-[14px] text-[#3a4150] mt-1">
              Make any letter with the glove, like <strong>A</strong> (a fist with the thumb at the side), and hold it
              still for a moment.
            </p>
          </div>
          <div
            className={`rounded-2xl border-2 p-6 flex flex-col items-center gap-2 ${
              seen ? 'border-emerald-300 bg-emerald-50' : 'border-dashed border-[#d9dde3] bg-[#f7f8fa]'
            }`}
            aria-live="polite"
          >
            {seen ? (
              <>
                <span className="font-display text-5xl font-bold text-[#0d1321]">{seen.toUpperCase()}</span>
                <span className="text-[14px] font-semibold text-emerald-700">The app read your letter. It works!</span>
              </>
            ) : (
              <>
                <Hand className="w-10 h-10 text-[#8a93a3]" aria-hidden="true" />
                <span className="text-[14px] text-[#5b6372]">Waiting for a letter…</span>
              </>
            )}
          </div>
          {!status.connected && !seen && (
            <p className="text-[13px] text-[#5b6372]">The glove isn't connected, so no letters will arrive yet.</p>
          )}
        </section>
      )}

      {step === 'done' && (
        <section className="space-y-3 text-center py-2">
          <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <Check className="w-7 h-7" aria-hidden="true" />
          </div>
          <h3 className="font-display text-xl font-bold text-[#0d1321]">You're set up</h3>
          <p className="text-[14px] text-[#3a4150]">
            {status.connected
              ? 'Sign with the glove on Sign to Speech and your words are written and said aloud.'
              : "The glove isn't connected yet. You can connect it any time from Setup or Sign to Speech."}
          </p>
        </section>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#eef0f3]">
        <button
          onClick={() => go(-1)}
          disabled={idx === 0}
          className="h-11 px-4 rounded-xl text-[14px] font-semibold text-[#3a4150] hover:bg-[#eef0f3] disabled:opacity-0 flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back
        </button>
        {step === 'done' ? (
          <button
            onClick={finish}
            className="h-11 px-5 rounded-xl text-[14px] font-bold bg-[#ff5b2e] hover:bg-[#ec4a1d] text-white flex items-center gap-1.5 cursor-pointer"
          >
            Start translating <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            onClick={() => go(1)}
            className="h-11 px-5 rounded-xl text-[14px] font-bold bg-[#0d1321] hover:bg-[#273042] text-white flex items-center gap-1.5 cursor-pointer"
          >
            {step === 'connect' && !status.connected ? 'Skip' : step === 'try' && !seen ? 'Skip' : 'Next'}
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};

/** The setup shown as a pop-up right after signing in, with a way out. */
export const GloveSetupDialog: React.FC<Props & { open: boolean; onClose: () => void }> = ({
  open,
  onClose,
  ...rest
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Runs once when it opens, so app redraws don't jump focus (and the scroll) back to the top
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-[#0d1321]/60" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-title"
        className="dialog-in relative w-full sm:max-w-xl max-h-[92vh] overflow-y-auto bg-white text-[#0d1321] rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#ff5b2e] text-white flex items-center justify-center shrink-0">
              <Usb className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="setup-title" className="font-display text-xl font-bold">
                Set up your glove
              </h2>
              <p className="text-[13px] text-[#5b6372]">Takes about a minute</p>
            </div>
          </div>
          <button onClick={onClose} className="icon-btn" aria-label="Close setup">
            <X className="w-5 h-5" />
          </button>
        </div>
        <GloveSetup {...rest} />
        <div className="text-center">
          <button
            onClick={onClose}
            className="text-[13px] font-semibold text-[#5b6372] hover:text-[#0d1321] underline underline-offset-2 cursor-pointer"
          >
            Set up later
          </button>
          <p className="text-[12px] text-[#8a93a3] mt-1">You can come back to this from Setup in the bottom bar.</p>
        </div>
      </div>
    </div>
  );
};
