import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Check, Ear, Hand, Trash2, Volume2, X, History as HistoryIcon } from 'lucide-react';
import { speakAloud } from '../utils/useAutoSpeak.ts';
import { playPhrase, signsForPhrase } from '../utils/avatarSigns.ts';
import { clearHistory, deleteHistory, HistoryEntry, useHistory } from '../utils/history.ts';
import { toCaption } from './Conversation.tsx';

interface Props {
  open: boolean;
  onClose: () => void;
  user: { uid: string; isLocalMode?: boolean; isAnonymous?: boolean } | null;
}

type Filter = 'all' | 'signed' | 'heard';

const dayLabel = (at: number) => {
  const d = new Date(at);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
};

/** Past translations: what you signed and what you heard, newest first, by day. */
export const HistoryDialog: React.FC<Props> = ({ open, onClose, user }) => {
  const list = useHistory(user);
  const [filter, setFilter] = useState<Filter>('all');
  const [copied, setCopied] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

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
      setConfirmClear(false);
    };
  }, [open]);

  const groups = useMemo(() => {
    const shown = list.filter((e) => filter === 'all' || e.kind === filter);
    const out: { day: string; items: HistoryEntry[] }[] = [];
    for (const e of shown) {
      const day = dayLabel(e.at);
      if (out[out.length - 1]?.day === day) out[out.length - 1].items.push(e);
      else out.push({ day, items: [e] });
    }
    return out;
  }, [list, filter]);

  if (!open) return null;

  const copy = async (e: HistoryEntry) => {
    try {
      await navigator.clipboard.writeText(toCaption(e.text));
      setCopied(e.id);
      setTimeout(() => setCopied(null), 1500);
    } catch {}
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-[#0d1321]/60" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-title"
        className="dialog-in relative w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto bg-white text-[#0d1321] rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#ff5b2e] text-white flex items-center justify-center shrink-0">
              <HistoryIcon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="history-title" className="font-display text-xl font-bold">
                History
              </h2>
              <p className="text-[13px] text-[#5b6372]">
                What you signed and what you heard
                {user && !user.isLocalMode && !user.isAnonymous ? ', on all your devices' : ', on this device'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="icon-btn" aria-label="Close history">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex p-1 rounded-xl bg-[#eef0f3]" role="tablist" aria-label="Show">
            {(
              [
                ['all', 'All'],
                ['signed', 'Signed'],
                ['heard', 'Heard'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={filter === id}
                onClick={() => setFilter(id)}
                className={`h-9 px-3 rounded-lg text-[13px] font-semibold cursor-pointer ${
                  filter === id ? 'bg-white text-[#0d1321] shadow-sm' : 'text-[#5b6372] hover:text-[#0d1321]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {list.length > 0 &&
            (confirmClear ? (
              <span className="flex items-center gap-2 text-[13px]">
                Delete all history?
                <button
                  onClick={() => {
                    clearHistory(user);
                    setConfirmClear(false);
                  }}
                  className="h-9 px-3 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                >
                  Delete all
                </button>
                <button onClick={() => setConfirmClear(false)} className="h-9 px-3 rounded-lg font-semibold cursor-pointer">
                  Cancel
                </button>
              </span>
            ) : (
              <button
                onClick={() => setConfirmClear(true)}
                className="h-9 px-3 rounded-lg text-[13px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                Clear all
              </button>
            ))}
        </div>

        {groups.length === 0 ? (
          <p className="py-10 text-center text-[14px] text-[#5b6372]">
            {list.length === 0
              ? 'Nothing yet. What you sign and what you hear will be saved here.'
              : 'Nothing in this view yet.'}
          </p>
        ) : (
          <div className="space-y-5">
            {groups.map((g) => (
              <section key={g.day}>
                <h3 className="text-[13px] font-bold text-[#5b6372] mb-2">{g.day}</h3>
                <ol className="space-y-2">
                  {g.items.map((e) => (
                    <li key={e.id} className="flex items-start gap-3 p-3 rounded-2xl bg-[#f6f7f9] border border-[#eef0f3]">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          e.kind === 'signed' ? 'bg-[#ff5b2e] text-white' : 'bg-[#0d1321] text-white'
                        }`}
                        title={e.kind === 'signed' ? 'You signed' : 'You heard'}
                      >
                        {e.kind === 'signed' ? <Hand className="w-4 h-4" aria-hidden="true" /> : <Ear className="w-4 h-4" aria-hidden="true" />}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] text-[#5b6372]">
                          {e.kind === 'signed' ? 'You signed' : 'You heard'} ·{' '}
                          {new Date(e.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                        </div>
                        <p className="text-[16px] font-semibold break-words">{toCaption(e.text)}</p>
                      </div>
                      <div className="flex items-center shrink-0">
                        <button onClick={() => speakAloud(e.text.toLowerCase())} className="icon-btn" title="Say it aloud" aria-label="Say it aloud">
                          <Volume2 className="w-4 h-4" />
                        </button>
                        {signsForPhrase(e.text) && (
                          <button
                            onClick={() => {
                              // Close first, so the avatar can be seen signing it
                              onClose();
                              setTimeout(() => playPhrase(e.text, 1, true), 150);
                            }}
                            className="icon-btn"
                            title="Have the avatar sign it"
                            aria-label="Have the avatar sign it"
                          >
                            <Hand className="w-4 h-4" />
                          </button>
                        )}
                        <button onClick={() => copy(e)} className="icon-btn" title="Copy" aria-label="Copy">
                          {copied === e.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => deleteHistory(user, e.id)}
                          className="icon-btn hover:text-rose-700"
                          title="Delete"
                          aria-label="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
