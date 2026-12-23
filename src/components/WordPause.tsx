import React, { useId } from 'react';
import { useA11y } from '../utils/a11y.ts';

// The glove sends a letter every 2.5 s at most, so anything shorter than 3 would split words
const CHOICES = [3, 4, 5, 6, 8, 10, 15];

/** How long to wait after the last letter before a fingerspelled word counts as finished. */
export const WordPause: React.FC = () => {
  const [s, set] = useA11y();
  const id = useId();
  return (
    <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#3a4150]">
      <label htmlFor={id}>Finish words after</label>
      <select
        id={id}
        value={s.wordPauseMs}
        onChange={(e) => set({ wordPauseMs: Number(e.target.value) })}
        title="How long to pause after the last letter before the word is finished"
        className="min-h-10 px-2 rounded-xl border border-[#d9dde3] bg-white text-[#0d1321] cursor-pointer"
      >
        {CHOICES.map((n) => (
          <option key={n} value={n * 1000}>
            {n} seconds
          </option>
        ))}
        <option value={0}>Never</option>
      </select>
    </span>
  );
};
