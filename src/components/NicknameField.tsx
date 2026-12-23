import React, { useId } from 'react';
import { NAME_MAX, nameProblem } from '../utils/leaderboard.ts';

/** The name everyone sees on the leaderboard */
export const NicknameField: React.FC<{ value: string; onChange: (name: string) => void }> = ({ value, onChange }) => {
  const id = useId();
  const problem = nameProblem(value);
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] font-semibold text-slate-900 mb-1">
        Name on the leaderboard
      </label>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={NAME_MAX}
        autoComplete="off"
        placeholder="Your nickname"
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!problem}
        aria-describedby={`${id}-hint`}
        className="w-full h-11 px-3 rounded-xl bg-white border border-slate-300 focus:border-slate-900 outline-none text-[16px] text-slate-900"
      />
      <p id={`${id}-hint`} className={`mt-1 text-[13px] ${problem ? 'font-semibold text-[#c2361a]' : 'text-slate-600'}`}>
        {problem ?? 'Everyone can see this. It can be a nickname.'}
      </p>
    </div>
  );
};
