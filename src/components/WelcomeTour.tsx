import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import type { AppUser } from '../context/AuthContext.tsx';
import { motionReduced } from '../utils/a11y.ts';

export type TourPage = 'glove' | 'intercom' | 'setup' | 'trainer';

/** `at`: what the step points at (the first of these that is on the page) */
const STEPS: { page: TourPage; at?: string[]; title: string; text: string }[] = [
  {
    page: 'glove',
    title: 'Welcome to Easy ASL',
    text: 'Easy ASL helps you talk with people who don\'t sign. Here is a quick look around.',
  },
  {
    page: 'glove',
    at: ['[data-tour="sentence"]'],
    title: 'Your signs become words',
    text: 'Fingerspell with the glove and hold each letter for a moment. Your sentence appears here, and the app can say it out loud.',
  },
  {
    page: 'glove',
    at: ['[data-tour="letters"]'],
    title: 'No glove yet?',
    text: 'Tap a letter to try it. The avatar shows you how to sign it.',
  },
  {
    page: 'intercom',
    at: ['[data-tour="say"]'],
    title: 'The other person talks here',
    text: 'They speak or type, and their words show up as text for you to read.',
  },
  {
    page: 'intercom',
    at: ['[data-avatar-stage]'],
    title: 'The avatar signs it to you',
    text: 'He signs what they said, and spells out any word he has no sign for.',
  },
  {
    page: 'setup',
    at: ['[data-tour="connect"]', '[data-tour="device"]'],
    title: 'Set up your glove',
    text: 'Connect your glove here and check that it reads each finger. This page has the user guide too.',
  },
  {
    page: 'setup',
    at: ['[data-tour="connect"]', '[data-tour="device"]'],
    title: 'Have a second glove?',
    text: 'It\u2019s optional. Connect it here as your left glove, and the app can also read two-handed signs, like HELP.',
  },
  {
    page: 'trainer',
    at: ['[data-tour="lessons"]'],
    title: 'Practice signing',
    text: 'Pick flashcards, a timed challenge, word spelling, phrase videos or the sign dictionary.',
  },
  {
    page: 'trainer',
    at: ['[data-tour="help"]'],
    title: 'Forgot something?',
    text: 'Open this tour again from here, on any page.',
  },
];

const GAP = 14;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));

/** The part of the window that the top bar and the menu leave free. */
function freeArea() {
  const nav = document.querySelector('nav.mode-rail')?.getBoundingClientRect();
  const bar = document.querySelector('.top-bar')?.getBoundingClientRect();
  const side = !!nav && nav.height > nav.width;
  return {
    left: (side ? nav.right : 0) + 12,
    right: document.documentElement.clientWidth - 12,
    top: Math.max(0, bar?.bottom ?? 0) + 12,
    bottom: (nav && !side ? nav.top : window.innerHeight) - 12,
  };
}

/** Where the card goes: beside the feature, else under or over it, else at the bottom. */
function placeCard(t: DOMRect, w: number, h: number) {
  const a = freeArea();
  const midY = clamp(t.top + t.height / 2 - h / 2, a.top, a.bottom - h);
  const midX = clamp(t.left + t.width / 2 - w / 2, a.left, a.right - w);
  if (t.right + GAP + w <= a.right) return { x: t.right + GAP, y: midY };
  if (t.left - GAP - w >= a.left) return { x: t.left - GAP - w, y: midY };
  if (t.bottom + GAP + h <= a.bottom) return { x: midX, y: Math.max(a.top, t.bottom + GAP) };
  if (t.top - GAP - h >= a.top) return { x: midX, y: t.top - GAP - h };
  return { x: midX, y: a.bottom - h };
}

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

/** A short walk through the real pages: each step opens its page, and the card moves beside the feature it talks about. */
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
  const lightRef = useRef<HTMLDivElement>(null);
  const { page, at, title, text } = STEPS[step];
  const glide = motionReduced() ? undefined : (props: string[]) => props.map((p) => `${p} 0.4s cubic-bezier(0.22, 1, 0.36, 1)`).join(', ');
  const last = step === STEPS.length - 1;

  useEffect(() => {
    onPageRef.current(page);
  }, [page]);

  // Follows the feature every frame: pages slide in, and the avatar loads late and moves things
  useLayoutEffect(() => {
    let frame = 0;
    let settleUntil = Infinity; // set once the feature is on the page
    let scrolledFor = NaN;
    const onResize = () => {
      settleUntil = performance.now() + 500;
      scrolledFor = NaN;
    };
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const card = cardRef.current;
      const light = lightRef.current;
      if (!card || !light) return;
      const w = card.offsetWidth;
      const h = card.offsetHeight;
      const target = at
        ?.flatMap((q) => [...document.querySelectorAll<HTMLElement>(q)])
        .find((el) => el.getBoundingClientRect().width > 0);
      if (at && !target) return; // its page is still opening
      let x = (window.innerWidth - w) / 2;
      let y = (window.innerHeight - h) / 2;
      let box = { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
      if (target) {
        let r = target.getBoundingClientRect();
        if (settleUntil === Infinity) settleUntil = performance.now() + 2500;
        // Bring the feature into view once, and again if the page shifts while it opens
        const pageY = r.top + window.scrollY;
        if (!target.closest('.top-bar') && performance.now() < settleUntil && !(Math.abs(pageY - scrolledFor) < 24)) {
          scrolledFor = pageY;
          const a = freeArea();
          const beside = r.right + GAP + w <= a.right || r.left - GAP - w >= a.left;
          const need = beside ? r.height : r.height + GAP + h;
          const spare = Math.max(0, a.bottom - a.top - need) / 2;
          window.scrollTo({ top: pageY - a.top - spare, behavior: 'instant' });
          r = target.getBoundingClientRect();
        }
        ({ x, y } = placeCard(r, w, h));
        box = { left: r.left - 6, top: r.top - 6, width: r.width + 12, height: r.height + 12 };
      }
      card.style.left = `${Math.round(x)}px`;
      card.style.top = `${Math.round(y)}px`;
      light.style.left = `${Math.round(box.left)}px`;
      light.style.top = `${Math.round(box.top)}px`;
      light.style.width = `${Math.round(box.width)}px`;
      light.style.height = `${Math.round(box.height)}px`;
    };
    follow();
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, [at]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // Room to scroll features near the end of a page up, clear of the card
    const padding = document.body.style.paddingBottom;
    document.body.style.paddingBottom = '60vh';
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
      document.body.style.paddingBottom = padding;
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  return (
    <>
      {/* The shadow dims everything but the feature, and not the menu (z-40), where the page's button stands out */}
      <div
        ref={lightRef}
        aria-hidden="true"
        className="fixed z-[35] rounded-2xl pointer-events-none"
        style={{ boxShadow: `0 0 0 ${at ? 4 : 0}px #ff5b2e, 0 0 0 9999px rgba(13, 19, 33, 0.5)`, transition: glide?.(['left', 'top', 'width', 'height']) }}
      />
      <div className="fixed inset-0 z-50">
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tour-title"
          aria-describedby="tour-text"
          style={{ transition: glide?.(['left', 'top']) }}
          className="dialog-in absolute w-[min(360px,calc(100vw-24px))] bg-white text-[#0d1321] rounded-3xl shadow-2xl p-5 space-y-3"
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
