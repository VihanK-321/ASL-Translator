import React, { useEffect, useRef, useState } from 'react';
import { X, Bug, Lightbulb, Heart, Send, CheckCircle2, Cloud } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { sendFeedback, FEEDBACK_MAX, type FeedbackKind } from '../utils/feedback.ts';

const KINDS: {
  id: FeedbackKind;
  label: string;
  ask: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'problem', label: 'Problem', ask: 'What went wrong?', hint: 'What did you do, and what happened?', icon: Bug },
  { id: 'idea', label: 'Idea', ask: "What's your idea?", hint: 'What would make the app better for you?', icon: Lightbulb },
  { id: 'praise', label: 'I like this', ask: 'What do you like?', hint: 'What works well and should stay?', icon: Heart },
];

/** Lets anyone signed in report a problem or suggest an idea, saved to the cloud for the app's owner. */
export const FeedbackDialog: React.FC<{ open: boolean; onClose: () => void; page: string }> = ({
  open,
  onClose,
  page,
}) => {
  const { user, signInWithGoogle } = useAuth();
  // The draft stays if the dialog is closed by accident, until it is sent
  const [kind, setKind] = useState<FeedbackKind>('problem');
  const [message, setMessage] = useState('');
  const [mayReply, setMayReply] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const dialogRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Runs once when it opens, so app redraws don't move focus while someone is typing
  useEffect(() => {
    if (!open) return;
    setState((s) => (s === 'sending' ? s : 'idle'));
    const before = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      } else if (e.key === 'Tab' && dialog) {
        const items = [...dialog.querySelectorAll<HTMLElement>('button, input, textarea')].filter(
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
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (state === 'sent') doneRef.current?.focus({ preventScroll: true });
  }, [state]);

  if (!open) return null;
  const chosen = KINDS.find((k) => k.id === kind)!;
  const canSend = !!user && !user.isLocalMode;
  const email = canSend ? user.email : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend || !message.trim() || state === 'sending') return;
    setState('sending');
    try {
      await sendFeedback({ kind, message, page, replyTo: mayReply ? email : null });
      setMessage('');
      setMayReply(false);
      setState('sent');
    } catch (err) {
      console.warn('Feedback not sent:', err);
      setState('error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-[#0d1321]/60" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-title"
        className="dialog-in relative w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white text-[#0d1321] rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6"
      >
        <div className="flex items-center justify-between mb-2">
          <h2 id="feedback-title" className="font-display text-xl font-bold">
            Send feedback
          </h2>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="Close feedback">
            <X className="w-5 h-5" />
          </button>
        </div>

        {state === 'sent' ? (
          <div className="text-center py-6 space-y-3" role="status">
            <CheckCircle2 className="w-12 h-12 mx-auto text-[#1a7f4b]" aria-hidden="true" />
            <p className="font-display text-lg font-bold">Thank you, it's sent</p>
            <p className="text-[14px] text-[#5b6372]">Your feedback helps make the app better.</p>
            <div className="flex justify-center gap-2 pt-2">
              <button ref={doneRef} type="button" onClick={onClose} className="panel-btn">
                Done
              </button>
              <button type="button" onClick={() => setState('idle')} className="panel-btn">
                Send more
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <fieldset>
              <legend className="font-semibold text-[15px] mb-2">What kind?</legend>
              <div className="grid grid-cols-3 gap-2">
                {KINDS.map(({ id, label, icon: Icon }) => (
                  <label
                    key={id}
                    className={`seg-option flex flex-col items-center justify-center gap-1 min-h-16 rounded-xl border-2 cursor-pointer ${
                      kind === id ? 'border-[#ff5b2e] bg-[#fff3ee]' : 'border-[#d9dde3] hover:border-[#8a93a3]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="feedback-kind"
                      className="sr-only"
                      checked={kind === id}
                      onChange={() => setKind(id)}
                    />
                    <Icon className="w-5 h-5" aria-hidden="true" />
                    <span className="text-[13px] font-semibold">{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="feedback-message" className="block font-semibold text-[15px] mb-2">
                {chosen.ask}
              </label>
              <textarea
                id="feedback-message"
                rows={5}
                required
                maxLength={FEEDBACK_MAX}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={chosen.hint}
                className="w-full rounded-xl border-2 border-[#d9dde3] focus:border-[#0d1321] outline-none p-3 text-[16px] leading-snug resize-y"
              />
              {message.length > FEEDBACK_MAX - 200 && (
                <p className="text-[13px] text-[#5b6372]">{FEEDBACK_MAX - message.length} characters left</p>
              )}
            </div>

            {email && (
              <label className="flex items-start gap-3 cursor-pointer text-[14px]">
                <input
                  type="checkbox"
                  className="mt-0.5 w-5 h-5 shrink-0 accent-[#ff5b2e]"
                  checked={mayReply}
                  onChange={(e) => setMayReply(e.target.checked)}
                />
                <span className="min-w-0 break-words">You can reply to me at {email}</span>
              </label>
            )}

            {state === 'error' && (
              <p role="alert" className="text-[14px] font-semibold text-[#c2361a]">
                That didn't send. Check your internet connection and try again. Your message is still here.
              </p>
            )}

            {canSend ? (
              <button
                type="submit"
                disabled={!message.trim() || state === 'sending'}
                className="w-full min-h-12 rounded-xl bg-[#0d1321] text-white font-semibold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                {state === 'sending' ? 'Sending…' : 'Send feedback'}
              </button>
            ) : (
              <div className="space-y-2">
                <p className="text-[14px] text-[#3a4150]">You're working offline. Sign in to send this; what you wrote stays here.</p>
                <button
                  type="button"
                  onClick={() => signInWithGoogle().catch(() => setState('error'))}
                  className="w-full min-h-12 rounded-xl bg-[#0d1321] text-white font-semibold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Cloud className="w-4 h-4" aria-hidden="true" />
                  Sign in with Google
                </button>
              </div>
            )}
            <p className="text-[13px] text-[#5b6372]">
              Sent with your account, plus the page you're on and your browser type, to help find problems.
            </p>
          </form>
        )}
      </div>
    </div>
  );
};
