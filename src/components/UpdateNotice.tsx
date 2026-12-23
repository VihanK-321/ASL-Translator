import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

const CHECK_EVERY_MS = 5 * 60_000;
const APP_FILE = /assets\/index-[\w-]+\.js/;

/** The app file this page is running (each version has its own name). None while developing. */
const runningVersion = () =>
  document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src.match(APP_FILE)?.[0] ?? null;

/**
 * Says when a newer version of the app has been published since this page was opened. It never
 * refreshes by itself, which could cut off a sentence or a call in progress.
 */
export const UpdateNotice: React.FC = () => {
  const [newest, setNewest] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    if (!runningVersion()) return;
    let stopped = false;
    let last = Date.now();
    const check = async () => {
      last = Date.now();
      try {
        const res = await fetch('/index.html', { cache: 'no-store' });
        const found = res.ok ? (await res.text()).match(APP_FILE)?.[0] : null;
        if (found && !stopped) setNewest(found);
      } catch {
        // No connection: try again next time
      }
    };
    const timer = setInterval(() => {
      if (!document.hidden) check();
    }, CHECK_EVERY_MS);
    // Coming back to a tab left open is when it is most likely to be old
    const onReturn = () => {
      if (!document.hidden && Date.now() - last > 30_000) check();
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
    };
  }, []);

  const show = !!newest && newest !== runningVersion() && newest !== dismissed;
  return (
    <div
      role="status"
      className="fixed z-[45] inset-x-3 bottom-24 lg:bottom-6 lg:left-auto lg:right-6 lg:w-[380px] pointer-events-none"
    >
      {show && (
        <div className="pointer-events-auto rounded-2xl bg-[#0d1321] text-white shadow-2xl border border-white/15 p-3 pl-4 flex items-center gap-3">
          <p className="flex-1 min-w-0 text-[14px] leading-snug">
            <strong className="block">New version available</strong>
            <span className="text-white/75">Refreshing clears what's on this page.</span>
          </p>
          <button
            onClick={() => window.location.reload()}
            className="shrink-0 min-h-11 px-4 rounded-xl bg-white text-[#0d1321] text-[14px] font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Refresh
          </button>
          <button
            onClick={() => setDismissed(newest)}
            className="shrink-0 w-11 h-11 rounded-xl inline-flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Not now"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
};
