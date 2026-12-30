import React, { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { askAI, setAIEnabled, useAIEnabled, warmUpAI } from '../utils/ai.ts';

interface Props {
  open: boolean;
  onClose: () => void;
}

type Msg = { from: 'you' | 'ai'; text: string };

const STARTERS = ['How do I sign "thank you"?', 'Why does the glove mix up U and V?', 'How do I connect the glove?'];

/** A small chat: ask about ASL, the app or the glove, answered by AI. */
export const AskAIDialog: React.FC<Props> = ({ open, onClose }) => {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const on = useAIEnabled();
  const dialogRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>('textarea')?.focus({ preventScroll: true });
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

  useEffect(() => {
    if (open) warmUpAI();
  }, [open, on]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [msgs, busy]);

  if (!open) return null;

  const send = async (text = draft) => {
    const q = text.trim();
    if (!q || busy) return;
    const history = msgs;
    setMsgs((m) => [...m, { from: 'you', text: q }]);
    setDraft('');
    setBusy(true);
    const answer = await askAI(q, history);
    setBusy(false);
    setMsgs((m) => [
      ...m,
      {
        from: 'ai',
        text:
          answer ??
          "Sorry, the AI helper isn't available right now. It may not be switched on yet, or you may be offline. The User guide in Setup has the basics.",
      },
    ]);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-[#0d1321]/60" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ask-title"
        className="dialog-in relative w-full sm:max-w-xl max-h-[90vh] flex flex-col bg-white text-[#0d1321] rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 gap-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#ff5b2e] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="ask-title" className="font-display text-xl font-bold">
                AI help
              </h2>
              <p className="text-[13px] text-[#5b6372]">About ASL, the app or the glove. Answers are by AI and can be wrong.</p>
            </div>
          </div>
          <button onClick={onClose} className="icon-btn" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[13px] text-[#5b6372]">
          <span>{on
              ? 'Your questions, signed sentences and spoken sentences, including voice recordings from Dictate, are sent to Google (Gemini) for AI help.'
              : 'AI help is turned off. Nothing is sent to Google.'}</span>
          <button
            onClick={() => setAIEnabled(!on)}
            className={`h-9 px-3 rounded-lg font-semibold cursor-pointer ${on ? 'text-[#c2361a] hover:bg-rose-50' : 'text-[#0d1321] hover:bg-[#eef0f3]'}`}
          >
            {on ? 'Turn off' : 'Turn on'}
          </button>
        </div>

        {on && (
        <div ref={listRef} className="flex-1 min-h-40 overflow-y-auto space-y-3" aria-live="polite">
          {msgs.length === 0 && (
            <div className="space-y-2">
              <p className="text-[14px] text-[#5b6372]">Try one of these, or type your own:</p>
              <div className="flex flex-wrap gap-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="px-3 py-2 rounded-xl border border-[#d9dde3] text-[13px] font-semibold hover:border-[#ff5b2e] cursor-pointer text-left"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={`flex ${m.from === 'you' ? 'justify-end' : 'justify-start'}`}>
              <p
                className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-[15px] leading-relaxed whitespace-pre-wrap ${
                  m.from === 'you' ? 'bg-[#0d1321] text-white' : 'bg-[#f1f3f6] text-[#0d1321]'
                }`}
              >
                {m.text}
              </p>
            </div>
          ))}
          {busy && <p className="text-[14px] text-[#5b6372]">Thinking…</p>}
        </div>
        )}

        {on && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex gap-2"
        >
          <label htmlFor="ask-input" className="sr-only">
            Your question
          </label>
          <textarea
            id="ask-input"
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Type a question…"
            className="flex-1 resize-none h-12 px-4 py-3 rounded-xl border border-[#d9dde3] text-[15px] focus:outline-none focus:border-[#ff5b2e]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || busy}
            className="h-12 px-4 rounded-xl bg-[#ff5b2e] text-white font-bold disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            Ask
          </button>
        </form>
        )}
      </div>
    </div>
  );
};
