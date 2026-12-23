import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Hand, Play, Square, Trash2, X } from 'lucide-react';
import { ASLHandShapeGraphic } from './ASLHandShapeGraphic.tsx';
import { lookAlikes } from '../utils/wordSuggest.ts';
import { Cue, SentenceWord, hasSign, sentenceWords, signBack } from '../utils/signBack.ts';

/**
 * The sentence so far, as something to touch: tap a letter to swap it for one the glove
 * can't tell apart from it, or tap the button under a word to see the avatar sign it.
 * Words and letters light up as he signs them.
 */

interface Props {
  text: string;
  /** Changes with each new letter, to animate it in. */
  tick: number;
  /** Swap the character at `index` for another, or remove it with ''. */
  onReplaceChar?: (index: number, ch: string) => void;
}

export const LiveSentence: React.FC<Props> = ({ text, tick, onReplaceChar }) => {
  const words = useMemo(() => sentenceWords(text), [text]);
  const [picked, setPicked] = useState<{ index: number; ch: string } | null>(null);
  const [cue, setCue] = useState<Cue | null>(null);
  const [playing, setPlaying] = useState<'all' | number | null>(null);
  const stopRef = useRef<() => void>(() => {});
  const playedTextRef = useRef('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const stop = () => {
    stopRef.current();
    stopRef.current = () => {};
    setCue(null);
    setPlaying(null);
  };
  const play = (what: 'all' | number, part: SentenceWord[]) => {
    stop();
    playedTextRef.current = text;
    setPlaying(what);
    stopRef.current = signBack(part, (c) => {
      setCue(c);
      if (!c) setPlaying(null);
    });
  };
  useEffect(() => () => stopRef.current(), []);

  // New letters go on the end and change nothing here; an edit makes the marks point at the wrong place
  useEffect(() => {
    if (playing !== null && !text.startsWith(playedTextRef.current)) stop();
    setPicked((p) => (p && text[p.index] !== p.ch ? null : p));
    const el = scrollRef.current;
    if (el && !picked) el.scrollTop = el.scrollHeight;
  }, [text]);

  const lit = (index: number) => !!cue && index >= cue.from && index < cue.to;
  const others = picked ? lookAlikes(picked.ch).filter((l) => l !== picked.ch.toLowerCase()) : [];

  if (!words.length) {
    return (
      <p className="font-display text-3xl sm:text-5xl lg:text-4xl font-bold leading-[1.05]">
        <span className="text-white/30">Your words appear here</span>
        <span className="caret" aria-hidden="true" />
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div ref={scrollRef} className="flex flex-wrap items-start gap-x-4 gap-y-2 max-h-44 sm:max-h-64 overflow-y-auto">
        {words.map((w, wi) => {
          const signed = hasSign(w.text);
          return (
            <div key={w.start} className="flex flex-col items-start gap-1 max-w-full" role="group" aria-label={w.text}>
              <div className="flex flex-wrap gap-1">
                {[...w.text].map((ch, i) => {
                  const index = w.start + i;
                  const newest = index === text.length - 1;
                  const isPicked = picked?.index === index;
                  return (
                    <button
                      key={newest ? `${index}-${tick}` : index}
                      type="button"
                      onClick={() => setPicked(isPicked ? null : { index, ch })}
                      aria-expanded={isPicked}
                      aria-label={`Letter ${ch.toUpperCase()}, change it`}
                      className={`min-w-8 h-11 px-1.5 rounded-lg font-display text-2xl font-bold leading-none cursor-pointer transition-colors ${
                        lit(index)
                          ? 'bg-[#ff5b2e] text-[#0d1321]'
                          : isPicked
                          ? 'bg-white text-[#0d1321]'
                          : 'bg-white/8 text-white/90 hover:bg-white/20'
                      } ${newest ? 'caption-new' : ''}`}
                    >
                      {ch.toUpperCase()}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => (playing === wi ? stop() : play(wi, [w]))}
                aria-label={`${playing === wi ? 'Stop' : signed ? 'See the sign for' : 'See the spelling of'} ${w.text}`}
                className="inline-flex items-center gap-1 min-h-8 px-2 rounded-lg text-[13px] font-medium text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                {playing === wi ? (
                  <Square className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Hand className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {playing === wi ? 'Stop' : signed ? 'Sign' : 'Spell'}
              </button>
            </div>
          );
        })}
      </div>

      {picked && (
        <div className="rounded-xl bg-white text-[#0d1321] p-3 flex flex-col gap-2" role="group" aria-label={`Change the letter ${picked.ch.toUpperCase()}`}>
          <div className="flex items-center justify-between gap-2 text-[14px] font-semibold">
            {others.length
              ? `Not ${picked.ch.toUpperCase()}? These feel the same to the glove`
              : `The glove doesn't mix ${picked.ch.toUpperCase()} up with other letters`}
            <button type="button" onClick={() => setPicked(null)} aria-label="Close" className="p-2 -m-1 rounded-lg hover:bg-slate-100 cursor-pointer">
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex flex-wrap items-stretch gap-2">
            {others.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => {
                  onReplaceChar?.(picked.index, l);
                  setPicked(null);
                }}
                aria-label={`Change to ${l.toUpperCase()}`}
                className="flex flex-col items-center gap-1 px-3 py-2 rounded-xl border border-[#d9dde3] hover:border-signal-400 hover:bg-signal-50 cursor-pointer"
              >
                <ASLHandShapeGraphic letter={l} size={44} />
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onReplaceChar?.(picked.index, '');
                setPicked(null);
              }}
              className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl text-[14px] font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Remove
            </button>
          </div>
        </div>
      )}

      {words.length > 1 && (
        <button
          type="button"
          onClick={() => (playing === 'all' ? stop() : play('all', words))}
          className="self-start inline-flex items-center gap-2 min-h-10 px-4 rounded-full bg-white/10 hover:bg-white/20 text-[14px] font-semibold cursor-pointer"
        >
          {playing === 'all' ? <Square className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
          {playing === 'all' ? 'Stop' : 'Sign the whole sentence'}
        </button>
      )}
    </div>
  );
};
