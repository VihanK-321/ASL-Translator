import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import type { AppUser } from '../context/AuthContext.tsx';

export type TourPage = 'glove' | 'intercom' | 'setup' | 'trainer';

const STEPS: { page: TourPage; title: string; text: string }[] = [
  {
    page: 'glove',
    title: 'Welcome to Easy ASL',
    text: 'Easy ASL helps you talk with people who don\'t sign. Here is a quick look at its four pages.',
  },
  {
    page: 'glove',
    title: 'Sign to Speech',
    text: 'Fingerspell with the glove and hold each letter for a moment. Your words are written down, and the app can say them out loud. No glove yet? Tap a letter to try it.',
  },
  {
    page: 'intercom',
    title: 'Speech to Sign',
    text: 'The other person speaks or types here. Their words show up as text, and the avatar signs them to you.',
  },
  {
    page: 'setup',
    title: 'Setup',
    text: 'Connect your glove and check that it reads each finger. The user guide is here too.',
  },
  {
    page: 'trainer',
    title: 'Practice',
    text: 'Learn letters, words and phrases with flashcards, games and a sign dictionary. Forget something later? Open this tour again from the top of any page.',
  },
];

const seenKey = (uid: string) => `asl_tour_seen_${uid}`;

/** Only for an account that was just created, and only until the tour is closed once. */
export function shouldShowTour(user: AppUser | null): boolean {
  if (!user?.isNewAccount) return false;
  try {
    return localStorage.getItem(seenKey(user.uid)) !== '1';
  } catch {
    return false;
  }
}
export function markTourSeen(user: AppUser | null): void {
  if (!user) return;
  try {
    localStorage.setItem(seenKey(user.uid), '1');
  } catch {}
}

/** A short walk through the real pages: each step opens the page it talks about. */
export const WelcomeTour: React.FC<{
  /** Opened again later, rather than for a new account */
  again: boolean;
  onPage: (page: TourPage) => void;
  onClose: () => void;
}> = ({
  again,
  onPage,
  onClose,
}) => {
  const [step, setStep] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onPageRef = useRef(onPage);
  onPageRef.current = onPage;
  const { page, title, text } = STEPS[step];
  const last = step === STEPS.length - 1;

  useEffect(() => {
    onPageRef.current(page);
  }, [page]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    nextRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      } else if (e.key === 'Tab') {
        // Keep Tab inside the card while the page behind it can't be used
        const buttons = [...(cardRef.current?.querySelectorAll<HTMLElement>('button') ?? [])];
        if (!buttons.length) return;
        const at = buttons.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        buttons[(at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  return (
    <>
      {/* Dims the page but not the menu (z-40), so the page's button stands out there */}
      <div className="fixed inset-0 z-[35] bg-[#0d1321]/35" aria-hidden="true" />
      <div className="fixed inset-0 z-50 flex items-end justify-center px-3 pb-24 lg:pl-24 lg:pb-8">
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tour-title"
          aria-describedby="tour-text"
          className="dialog-in w-full max-w-lg bg-white text-[#0d1321] rounded-3xl shadow-2xl p-5 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div aria-live="polite">
              <p className="text-[13px] text-[#5b6372]">
                {step + 1} of {STEPS.length}
              </p>
              <h2 id="tour-title" className="font-display text-xl font-bold">
                {title}
              </h2>
              <p id="tour-text" className="mt-1.5 text-[15px] leading-relaxed text-[#273042]">
                {text}
              </p>
            </div>
            <button onClick={onClose} className="icon-btn shrink-0" aria-label="Skip the tour">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            {step > 0 ? (
              <button onClick={() => { setStep(step - 1); nextRef.current?.focus(); }} className="panel-btn">
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back
              </button>
            ) : (
              <span />
            )}
            <button
              ref={nextRef}
              onClick={() => (last ? onClose() : setStep(step + 1))}
              className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-[#0d1321] text-white text-[15px] font-semibold hover:bg-[#273042] cursor-pointer"
            >
              {!last ? 'Next' : again ? 'Done' : 'Start using the app'}
              {!last && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
