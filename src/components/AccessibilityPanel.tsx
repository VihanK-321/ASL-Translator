import { VoicePicker } from './VoicePicker.tsx';
import { WordPause } from './WordPause.tsx';
import React, { useEffect, useRef } from 'react';
import { X, Volume1, Volume2, VolumeX } from 'lucide-react';
import { useA11y, TextSize } from '../utils/a11y.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  volume: number;
  onVolume: (v: number) => void;
}

const SIZES: { id: TextSize; label: string; sample: string }[] = [
  { id: 'normal', label: 'Normal', sample: 'text-sm' },
  { id: 'large', label: 'Large', sample: 'text-base' },
  { id: 'xlarge', label: 'Extra large', sample: 'text-lg' },
];

/** Switch row: a real checkbox styled as a toggle, so it works with keyboards and screen readers. */
const Toggle: React.FC<{ label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }> = ({
  label,
  hint,
  checked,
  onChange,
}) => (
  <label className="flex items-start justify-between gap-4 py-3 cursor-pointer">
    <span>
      <span className="block font-semibold text-[15px]">{label}</span>
      <span className="block text-[13px] text-[#5b6372] mt-0.5">{hint}</span>
    </span>
    <input
      type="checkbox"
      role="switch"
      className="a11y-switch shrink-0 mt-0.5"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
    />
  </label>
);

/** Settings dialog for text size, contrast, motion, announcements and volume. */
export const AccessibilityPanel: React.FC<Props> = ({ open, onClose, volume, onVolume }) => {
  const [s, set] = useA11y();
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  // Latest onClose without re-running the effect: the app redraws often (glove readings), and
  // re-running it moved focus to the first button each time, jumping the list back to the top.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Move focus into the dialog (once, when it opens), trap Tab inside it, close on Escape,
  // and return focus after.
  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement as HTMLElement;
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      } else if (e.key === 'Tab' && dialog) {
        const items = [...dialog.querySelectorAll<HTMLElement>('button, input, [href], select')].filter(
          (el) => !el.hasAttribute('disabled')
        );
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      returnFocusRef.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;
  const VolIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-[#0d1321]/60" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="a11y-title"
        className="dialog-in relative w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white text-[#0d1321] rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6"
      >
        <div className="flex items-center justify-between mb-2">
          <h2 id="a11y-title" className="font-display text-xl font-bold">
            Accessibility
          </h2>
          <button onClick={onClose} className="icon-btn" aria-label="Close accessibility settings">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-[13px] text-[#5b6372] mb-4">Saved on this device.</p>

        <fieldset className="mb-4">
          <legend className="font-semibold text-[15px] mb-2">Text size</legend>
          <div className="grid grid-cols-3 gap-2">
            {SIZES.map((z) => (
              <label
                key={z.id}
                className={`seg-option flex flex-col items-center justify-center min-h-14 rounded-xl border-2 cursor-pointer ${
                  s.textSize === z.id ? 'border-[#ff5b2e] bg-[#fff3ee]' : 'border-[#d9dde3] hover:border-[#8a93a3]'
                }`}
              >
                <input
                  type="radio"
                  name="text-size"
                  className="sr-only"
                  checked={s.textSize === z.id}
                  onChange={() => set({ textSize: z.id })}
                />
                <span className={`font-display font-bold ${z.sample}`} aria-hidden="true">
                  Aa
                </span>
                <span className="text-[12px] font-semibold">{z.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="divide-y divide-[#eef0f3] border-y border-[#eef0f3]">
          <Toggle
            label="High contrast"
            hint="Darker text, stronger borders and thicker focus outlines."
            checked={s.highContrast}
            onChange={(v) => set({ highContrast: v })}
          />
          <Toggle
            label="Reduce motion"
            hint="Turns off animations and scroll effects. Also follows your device setting."
            checked={s.reduceMotion}
            onChange={(v) => set({ reduceMotion: v })}
          />
          <Toggle
            label="Announce letters"
            hint="Screen readers say each letter as it counts."
            checked={s.announceLetters}
            onChange={(v) => set({ announceLetters: v })}
          />
        </div>

        <fieldset className="pt-4">
          <legend className="font-semibold text-[15px] mb-1">Signing speed</legend>
          <label htmlFor="a11y-hold" className="text-[14px] flex items-center justify-between mt-2">
            <span>Hold a sign for</span>
            <span className="text-[13px] text-[#5b6372] tabular-nums">{(s.holdMs / 1000).toFixed(1)} s</span>
          </label>
          <input
            id="a11y-hold"
            type="range"
            min={300}
            max={2500}
            step={100}
            value={s.holdMs}
            onChange={(e) => set({ holdMs: Number(e.target.value) })}
            className="volume-range w-full mt-1"
            aria-valuetext={`${(s.holdMs / 1000).toFixed(1)} seconds`}
          />
          <label htmlFor="a11y-repeat" className="text-[14px] flex items-center justify-between mt-3">
            <span>Repeat a held letter after</span>
            <span className="text-[13px] text-[#5b6372] tabular-nums">{(s.repeatMs / 1000).toFixed(1)} s</span>
          </label>
          <input
            id="a11y-repeat"
            type="range"
            min={1000}
            max={6000}
            step={250}
            value={s.repeatMs}
            onChange={(e) => set({ repeatMs: Number(e.target.value) })}
            className="volume-range w-full mt-1"
            aria-valuetext={`${(s.repeatMs / 1000).toFixed(1)} seconds`}
          />
          <div className="mt-3">
            <WordPause />
          </div>
          <p className="text-[13px] text-[#5b6372] mt-1">
            Longer holds help if your hand shakes or you sign slowly. Hold and repeat apply to raw sensor readings; the
            standard glove sketch times letters on the glove itself.
          </p>
          {(s.holdMs !== 700 || s.repeatMs !== 2500) && (
            <button
              onClick={() => set({ holdMs: 700, repeatMs: 2500 })}
              className="text-[13px] font-semibold text-[#c2361a] mt-1 cursor-pointer hover:underline"
            >
              Reset to 0.7 s and 2.5 s
            </button>
          )}
        </fieldset>

        <div className="pt-4">
          <label htmlFor="a11y-volume" className="font-semibold text-[15px] flex items-center justify-between">
            <span>App volume</span>
            <span className="text-[13px] text-[#5b6372] tabular-nums">{Math.round(volume * 100)}%</span>
          </label>
          <div className="flex items-center gap-3 mt-2">
            <VolIcon className="w-5 h-5 shrink-0 text-[#3a4150]" aria-hidden="true" />
            <input
              id="a11y-volume"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(volume * 100)}
              onChange={(e) => onVolume(Number(e.target.value) / 100)}
              className="volume-range flex-1"
              aria-valuetext={`${Math.round(volume * 100)} percent`}
            />
          </div>
          <p className="text-[13px] text-[#5b6372] mt-1">Beeps and spoken words. Your device volume still applies.</p>
        </div>

        <VoicePicker />

        <div className="pt-4 mt-4 border-t border-[#eef0f3]">
          <h3 className="font-semibold text-[15px] mb-2">Keyboard shortcuts</h3>
          <ul className="text-[14px] space-y-1.5 text-[#3a4150]">
            <li>
              <kbd className="kbd">1</kbd>–<kbd className="kbd">4</kbd> Switch between Sign to Speech, Speech to Sign, Setup and Practice
            </li>
            <li>
              On Sign to Speech: <kbd className="kbd">Space</kbd> adds a space, <kbd className="kbd">Backspace</kbd> removes
              a letter, <kbd className="kbd">Enter</kbd> speaks the sentence
            </li>
            <li>
              <kbd className="kbd">Tab</kbd> at the top of the page shows <strong>Skip to content</strong>
            </li>
            <li>
              <kbd className="kbd">Esc</kbd> closes this panel
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
