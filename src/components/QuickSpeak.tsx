import React, { useState } from 'react';
import { Megaphone, Pencil, Plus, X, RotateCcw } from 'lucide-react';

// One-tap phrases the app says out loud, for the moments when spelling a whole
// sentence takes too long. Saved on this device.
const KEY = 'asl-quick-speak';
const DEFAULTS = [
  "I'm Deaf. Please write it down.",
  'Please speak slowly and face me.',
  'I sign with a glove that turns my signs into text.',
  'Thank you!',
  'Can you help me, please?',
  'Where is the bathroom?',
];
const MAX = 12;

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (Array.isArray(v) && v.every((s) => typeof s === 'string')) return v;
  } catch {
    /* use defaults */
  }
  return [...DEFAULTS];
}

export const QuickSpeak: React.FC<{ onSpeak: (text: string) => void }> = ({ onSpeak }) => {
  const [phrases, setPhrases] = useState<string[]>(load);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [said, setSaid] = useState<string | null>(null);

  const save = (next: string[]) => {
    setPhrases(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const t = draft.trim().replace(/\s+/g, ' ');
    if (!t || phrases.includes(t) || phrases.length >= MAX) return;
    save([...phrases, t]);
    setDraft('');
  };

  return (
    <div className="rounded-2xl border border-[#e4e7ec] bg-[#f7f8fa] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#0d1321] inline-flex items-center gap-1.5" data-jump-label="Quick speak">
          <Megaphone className="w-4 h-4 text-signal-600" aria-hidden="true" />
          Quick speak
          <span className="font-normal text-[#5b6372]">— tap a phrase and the app says it out loud</span>
        </h3>
        <button
          onClick={() => setEditing((v) => !v)}
          aria-pressed={editing}
          className="text-[12px] font-semibold text-[#5b6372] hover:text-signal-700 inline-flex items-center gap-1 cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {phrases.map((p) => (
          <span key={p} className="inline-flex items-stretch">
            <button
              onClick={() => {
                if (editing) return;
                onSpeak(p);
                setSaid(p);
              }}
              disabled={editing}
              className={`px-3 py-1.5 text-[13px] font-semibold border bg-white text-[#0d1321] transition-colors ${
                editing
                  ? 'rounded-l-xl border-[#d9dde3] cursor-default'
                  : 'rounded-xl border-[#d9dde3] hover:border-signal-400 hover:bg-signal-50 cursor-pointer'
              }`}
              title={editing ? undefined : `Say "${p}" out loud`}
            >
              {p}
            </button>
            {editing && (
              <button
                onClick={() => save(phrases.filter((x) => x !== p))}
                className="px-2 rounded-r-xl border border-l-0 border-[#d9dde3] bg-white text-[#5b6372] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                aria-label={`Remove "${p}"`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </span>
        ))}
        {!phrases.length && <span className="text-[13px] text-[#5b6372]">No phrases yet. Add one below.</span>}
      </div>

      {said && !editing && (
        <p className="text-[12px] text-[#5b6372]" aria-live="polite">
          Said: "{said}"
        </p>
      )}

      {editing && (
        <div className="space-y-2">
          <form onSubmit={add} className="flex flex-wrap items-center gap-2">
            <label htmlFor="quick-speak-new" className="sr-only">
              New phrase
            </label>
            <input
              id="quick-speak-new"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={120}
              placeholder="Type a phrase you say often"
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-[#d9dde3] bg-white text-[14px] focus:outline-hidden focus:border-signal-500"
            />
            <button
              type="submit"
              disabled={!draft.trim() || phrases.length >= MAX}
              className="px-3 py-1.5 rounded-xl text-[13px] font-bold bg-signal-600 hover:bg-signal-500 text-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" /> Add
            </button>
          </form>
          <div className="flex items-center justify-between text-[12px] text-[#5b6372]">
            <span>
              {phrases.length} of {MAX} phrases. Saved on this device.
            </span>
            <button
              onClick={() => save([...DEFAULTS])}
              className="inline-flex items-center gap-1 font-semibold hover:text-signal-700 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Restore the starter phrases
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
