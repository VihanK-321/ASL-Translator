import React from 'react';
import { Compass } from 'lucide-react';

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
}

/** "Go to" menu in the top bar: every page and topic in the app, grouped by page. */
export const GoToMenu: React.FC<{
  groups: { label: string; items: Destination[] }[];
  onGo: (id: string) => void;
}> = ({ groups, onGo }) => (
  <label className="relative hidden sm:flex items-center" title="Go to any page or topic">
    <Compass className="w-4 h-4 absolute left-3 pointer-events-none text-[#3a4150]" aria-hidden="true" />
    <span className="sr-only">Go to a page or topic</span>
    <select
      value=""
      onChange={(e) => onGo(e.target.value)}
      className="h-11 pl-9 pr-8 rounded-xl bg-white border border-[#d9dde3] text-sm font-semibold max-w-44 cursor-pointer"
    >
      <option value="" disabled>
        Go to…
      </option>
      {groups.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.items.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  </label>
);
