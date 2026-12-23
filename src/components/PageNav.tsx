import React, { useEffect, useId, useRef, useState } from 'react';
import { Compass, Search } from 'lucide-react';

export interface SubTab<T extends string> {
  id: T;
  label: string;
}

/** Row of topic buttons that shows one part of a page at a time, so pages stay short. */
export function SubTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly SubTab<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  // Long menus become a drop-down on phones, where the buttons would take several rows
  const asList = tabs.length > 2;
  return (
    <>
    {asList && (
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        aria-label={label}
        className="sm:hidden w-full h-11 px-3 rounded-xl bg-white border border-[#d9dde3] text-[15px] font-semibold text-[#0d1321] cursor-pointer"
      >
        {tabs.map((t) => (
          <option key={t.id} value={t.id}>
            {t.label}
          </option>
        ))}
      </select>
    )}
    <div className={`${asList ? 'hidden sm:flex' : 'flex'} flex-wrap gap-2`} role="group" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          aria-pressed={value === t.id}
          className={`min-h-10 px-4 rounded-full text-[13px] font-semibold border cursor-pointer ${
            value === t.id
              ? 'bg-[#0d1321] text-white border-[#0d1321]'
              : 'bg-white text-[#3a4150] border-[#d9dde3] hover:border-[#8a93a3] hover:text-[#0d1321]'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
    </>
  );
}

export interface Destination {
  id: string;
  label: string;
  /** One line saying what you can do there */
  hint?: string;
  /** Extra words people might search for */
  keywords?: string;
  icon?: React.ComponentType<{ className?: string }>;
}

/**
 * "Go to" in the top bar: a searchable list of every page, topic and quick action, each with a
 * short description. Opens from the button, or with Ctrl+K or "/" anywhere.
 */
export const GoToMenu: React.FC<{
  groups: { label: string; items: Destination[] }[];
  onGo: (id: string) => void;
}> = ({ groups, onGo }) => {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  // Ctrl+K or "/" opens it from anywhere (not while typing in a field)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey)) {
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQ('');
    setActive(0);
    requestAnimationFrame(() => inputRef.current?.focus());
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = groups
    .map((g) => ({
      ...g,
      items: g.items.filter((d) => {
        if (!words.length) return true;
        const hay = `${d.label} ${d.hint ?? ''} ${d.keywords ?? ''} ${g.label}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      }),
    }))
    .filter((g) => g.items.length);
  const flat = shown.flatMap((g) => g.items);

  const go = (d: Destination) => {
    setOpen(false);
    onGo(d.id);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(flat.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (flat[active]) go(flat[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, listId]);

  let n = -1;
  return (
    <div ref={boxRef} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Go to any page or topic (Ctrl+K)"
        className="h-11 px-3 rounded-xl bg-white border border-[#d9dde3] text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer hover:border-[#8a93a3]"
      >
        <Search className="w-4 h-4 text-[#3a4150]" aria-hidden="true" />
        <span className="hidden sm:inline">Go to…</span>
        <span className="sr-only sm:hidden">Go to a page or topic</span>
        <kbd className="hidden 2xl:inline text-[11px] font-semibold text-[#5b6372] border border-[#d9dde3] rounded px-1">Ctrl K</kbd>
      </button>
      {open && (
        <div className="fixed sm:absolute inset-x-3 sm:inset-x-auto top-20 sm:top-12 sm:left-0 z-50 sm:w-[26rem] bg-white rounded-2xl shadow-2xl border border-[#e3e6eb] overflow-hidden">
          <div className="flex items-center gap-2 px-4 border-b border-[#eef0f3]">
            <Search className="w-4 h-4 text-[#5b6372] shrink-0" aria-hidden="true" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="What do you want to do?"
              aria-label="Search pages and topics"
              aria-controls={listId}
              aria-activedescendant={flat[active] ? `${listId}-${active}` : undefined}
              className="flex-1 h-12 text-[15px] outline-none bg-transparent"
            />
          </div>
          <div id={listId} role="listbox" aria-label="Pages and topics" className="max-h-[60vh] overflow-y-auto py-2">
            {shown.length === 0 && (
              <p className="px-4 py-6 text-[14px] text-[#5b6372] text-center">Nothing matches "{q}".</p>
            )}
            {shown.map((g) => (
              <div key={g.label} role="group" aria-label={g.label}>
                <div className="px-4 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-[#8a93a3]">{g.label}</div>
                {g.items.map((d) => {
                  n++;
                  const i = n;
                  const Icon = d.icon;
                  return (
                    <div
                      key={d.id}
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={i === active}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(d)}
                      className={`mx-2 px-2 py-2 rounded-xl flex items-start gap-3 cursor-pointer ${
                        i === active ? 'bg-[#fff3ee]' : ''
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          i === active ? 'bg-[#ff5b2e] text-white' : 'bg-[#eef0f3] text-[#3a4150]'
                        }`}
                      >
                        {Icon ? <Icon className="w-4 h-4" /> : <Compass className="w-4 h-4" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold text-[#0d1321]">{d.label}</span>
                        {d.hint && <span className="block text-[12px] text-[#5b6372] leading-snug">{d.hint}</span>}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="px-4 py-2 border-t border-[#eef0f3] text-[11px] text-[#8a93a3] hidden sm:block">
            ↑ ↓ to move · Enter to open · Esc to close
          </div>
        </div>
      )}
    </div>
  );
};
