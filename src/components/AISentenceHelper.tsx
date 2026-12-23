import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { fixSentence, setAIEnabled, useAIEnabled } from '../utils/ai.ts';
import { lookAlikes } from '../utils/wordSuggest.ts';

// Groups of letters the glove can't tell apart (U/V/R/H and so on), for the AI to choose between
const LOOK_ALIKE_GROUPS = (() => {
  const seen = new Set<string>();
  const groups: string[][] = [];
  for (const l of 'abcdefghijklmnopqrstuvwxyz') {
    const g = lookAlikes(l).sort();
    const key = g.join('');
    if (g.length > 1 && !seen.has(key)) {
      seen.add(key);
      groups.push(g);
    }
  }
  return groups;
})();

interface Props {
  /** The sentence so far, as signed */
  sentence: string;
  /** Replace the sentence with the AI's version */
  onUse: (text: string) => void;
}

/**
 * After each finished word, AI reads the whole sentence and, where the glove may have picked the
 * wrong one of two look-alike letters (or a letter slipped), offers the sentence it most likely is.
 */
export const AISentenceHelper: React.FC<Props> = ({ sentence, onUse }) => {
  const [suggestion, setSuggestion] = useState<{ for: string; text: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const lastChecked = useRef('');
  const on = useAIEnabled();

  useEffect(() => {
    if (!on) return;
    const done = sentence.endsWith(' ') ? sentence.trim() : '';
    if (!done || done === lastChecked.current) return;
    // Wait a moment in case another word is on its way
    const t = setTimeout(async () => {
      lastChecked.current = done;
      setChecking(true);
      const fixed = await fixSentence(done, LOOK_ALIKE_GROUPS);
      setChecking(false);
      setSuggestion(fixed ? { for: done, text: fixed } : null);
    }, 700);
    return () => clearTimeout(t);
  }, [sentence, on]);

  // Out of date once the sentence moves on
  const current = suggestion && sentence.trim().startsWith(suggestion.for) ? suggestion : null;

  if (!on) return null;
  if (!current && !checking)
    return (
      <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-white/80 px-1">
        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        AI help is on: your signed sentences are sent to Google to check for wrong letters.
        <button onClick={() => setAIEnabled(false)} className="font-semibold underline underline-offset-2 cursor-pointer">
          Turn off
        </button>
      </p>
    );
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-3 rounded-2xl bg-[#fff6f2] border border-[#ffd9cc]" aria-live="polite">
      <Sparkles className="w-4 h-4 text-[#ec4a1d] shrink-0" aria-hidden="true" />
      {current ? (
        <>
          <span className="text-[14px] text-[#3a4150]">AI suggests:</span>
          <strong className="text-[16px] text-[#0d1321]">{current.text}</strong>
          <button
            onClick={() => {
              onUse(current.text + ' ' + sentence.trim().slice(current.for.length).trimStart());
              setSuggestion(null);
            }}
            className="ml-auto h-9 px-3 rounded-lg bg-[#ff5b2e] text-white text-[13px] font-bold cursor-pointer"
          >
            Use it
          </button>
          <button
            onClick={() => setSuggestion(null)}
            className="h-9 px-3 rounded-lg text-[13px] font-semibold text-[#5b6372] hover:bg-white cursor-pointer"
          >
            Keep mine
          </button>
        </>
      ) : (
        <span className="text-[13px] text-[#5b6372]">Checking the sentence…</span>
      )}
    </div>
  );
};
