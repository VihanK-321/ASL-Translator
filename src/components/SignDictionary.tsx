import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Gauge, Play, Repeat, Search, Video, X } from 'lucide-react';
import { AVATAR_SIGNS, DICTIONARY, playAvatarSign, showAvatar, signDuration } from '../utils/avatarSigns.ts';
import { planSignBack, sentenceWords } from '../utils/signBack.ts';
import { PHRASE_VIDEOS } from './PhraseVideoLessons.tsx';
import { SignLibrary, describeSign, loadSignLibrary, signbankUrl } from '../utils/signLibrary.ts';

interface Entry {
  key: string;
  title: string;
  /** Text the avatar is asked to sign */
  text: string;
  /** Other words that use the same sign */
  also: string[];
  /** 'video' words have a description and a real signer's video, but the avatar can only spell them */
  kind: 'sign' | 'phrase' | 'letter' | 'video';
  /** ASL Signbank entry with a video of the sign */
  ref?: number;
  code?: string;
  /** How many hands it takes; 'base' is two hands with the left one holding still */
  hands: 1 | 2 | 'base';
  /** Words with a related meaning, for search */
  related?: string[];
}

const tidy = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// The sign list is stored without apostrophes; put them back for reading
const CONTRACTION =
  /\b(can|don|doesn|didn|isn|won|aren|wasn|couldn|shouldn|haven)(t)\b|\b(what|where|how|who|when|that|it|let|he|she|there)(s)\b|\b(i)(m|ve|ll|d)\b|\b(you|they|we)(ve|ll)\b|\b(you|they)(re)\b/g;
const readable = (text: string) =>
  text
    .replace(CONTRACTION, (m, ...g) => {
      const parts = g.slice(0, 10).filter(Boolean);
      return parts.length === 2 ? `${parts[0]}'${parts[1]}` : m;
    })
    .replace(/\bi\b/g, 'I');
const nice = (label: string) => {
  const s = readable(label.toLowerCase());
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Reads the hands from the avatar's own movements: left keys mean the left hand is used. */
function handsFor(ids: string[]): Entry['hands'] {
  const signs = ids.map((id) => AVATAR_SIGNS[id]?.keys.flatMap((k) => (k.l ? [k.l] : [])) ?? []);
  if (signs.every((left) => !left.length)) return 1;
  const moves = signs.some((left) => left.some((l) => JSON.stringify(l) !== JSON.stringify(left[0])));
  return moves || ids.length > 1 ? 2 : 'base';
}
// The library's code is shape|hands|…, with hands 1, 2, or anything else for one hand on a still one
const handsInCode = (code: string): Entry['hands'] => {
  const h = code.split('|')[1];
  return h === '1' ? 1 : h === '2' ? 2 : 'base';
};

/** One entry per sign, one per ready-made phrase, and the alphabet. */
function buildEntries(library: SignLibrary | null): Entry[] {
  const words: Record<string, string[]> = {};
  const phrases = new Map<string, string[]>();
  for (const [text, ids] of Object.entries(DICTIONARY)) {
    if (ids.length === 1) (words[ids[0]] ??= []).push(text);
    else phrases.set(ids.join('+'), [...(phrases.get(ids.join('+')) ?? []), text]);
  }
  const out: Entry[] = [];
  for (const [id, texts] of Object.entries(words)) {
    const sign = AVATAR_SIGNS[id];
    if (!sign || id.startsWith('letter-')) continue;
    const own = tidy(sign.label);
    out.push({
      key: id,
      title: nice(sign.label),
      text: texts.includes(own) ? own : texts[0],
      also: texts.filter((t) => t !== own),
      kind: 'sign',
      hands: handsFor([id]),
      ref: library?.known[id],
    });
  }
  for (const [key, texts] of phrases) {
    out.push({ key, title: nice(texts[0]), text: texts[0], also: texts.slice(1), kind: 'phrase', hands: handsFor(key.split('+')) });
  }
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    out.push({ key: `abc-${c}`, title: `Letter ${c}`, text: c, also: [], kind: 'letter', hands: 1 });
  }
  // Skip words the avatar has learned since the library was made
  for (const s of library?.signs ?? []) {
    if (DICTIONARY[tidy(s.word)]) continue;
    out.push({
      key: `lib-${s.word}`,
      title: s.word.charAt(0).toUpperCase() + s.word.slice(1),
      text: s.word,
      also: [],
      kind: 'video',
      hands: handsInCode(s.code),
      ref: s.ref,
      code: s.code,
      related: s.related,
    });
  }
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

/** Lower is better; null when it doesn't match. */
function rank(e: Entry, q: string): number | null {
  const title = tidy(e.title);
  const base = e.kind === 'phrase' ? 0.5 : 0;
  if (title === q || (e.kind === 'letter' && e.text.toLowerCase() === q)) return base;
  if (e.also.includes(q)) return 1 + base;
  if (title.startsWith(q)) return 2 + base;
  if (e.also.some((a) => a.startsWith(q))) return 3 + base;
  if (e.related?.includes(q)) return 3.6;
  if (q.length > 1 && [title, ...e.also].some((a) => a.includes(` ${q}`))) return 4 + base;
  return null;
}

const COMMON = [
  'hello', 'thankyou', 'please', 'sorry', 'yes', 'no', 'help', 'iloveyou', 'nice', 'meet', 'name', 'how',
  'what', 'where', 'who', 'good', 'friend', 'family', 'eat', 'drink', 'water', 'bathroom', 'more', 'stop',
];
const BROWSE = ['Common', 'Phrases', 'Letters', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const HANDS = [
  { id: 'any', label: 'Any' },
  { id: 'one', label: 'One hand' },
  { id: 'two', label: 'Two hands' },
] as const;
const HANDS_TEXT = { 1: 'One hand', 2: 'Two hands', base: 'Two hands: the right one moves, the left one stays still' };
const MAX_RESULTS = 250;

const youtubeSearch = (word: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`ASL sign for ${word} Bill Vicars`)}`;

/** Search for a sign: the avatar shows the ones he knows, and the rest open a real signer's video. */
export const SignDictionary: React.FC = () => {
  const [library, setLibrary] = useState<SignLibrary | null>(null);
  useEffect(() => {
    let on = true;
    loadSignLibrary().then((l) => on && setLibrary(l), () => {});
    return () => {
      on = false;
    };
  }, []);
  const entries = useMemo(() => buildEntries(library), [library]);
  const signCount = useMemo(() => entries.filter((e) => e.kind === 'sign' || e.kind === 'video').length, [entries]);
  const [query, setQuery] = useState('');
  const [browse, setBrowse] = useState('Common');
  const [hands, setHands] = useState<(typeof HANDS)[number]['id']>('any');
  const [picked, setPicked] = useState<Entry | null>(null);
  const [slow, setSlow] = useState(false);
  const [loop, setLoop] = useState(false);
  const [plays, setPlays] = useState(0);
  const [showVideo, setShowVideo] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const q = tidy(query);
  const matches = useMemo(() => {
    if (q) {
      return entries
        .map((e) => ({ e, r: rank(e, q) }))
        .filter((x): x is { e: Entry; r: number } => x.r !== null)
        .sort((a, b) => a.r - b.r || a.e.title.length - b.e.title.length)
        .map((x) => x.e);
    }
    if (browse === 'Common') return COMMON.map((id) => entries.find((e) => e.key === id)).filter((e): e is Entry => !!e);
    if (browse === 'Phrases') return entries.filter((e) => e.kind === 'phrase');
    if (browse === 'Letters') return entries.filter((e) => e.kind === 'letter');
    return entries.filter((e) => (e.kind === 'sign' || e.kind === 'video') && e.title.startsWith(browse));
  }, [entries, q, browse]);
  const results = useMemo(
    () => (hands === 'any' ? matches : matches.filter((e) => (e.hands === 1) === (hands === 'one'))),
    [matches, hands],
  );
  const exact = !!q && matches.some((e) => (rank(e, q) ?? 9) < 2);

  useEffect(() => {
    listRef.current?.scrollTo(0, 0);
  }, [q, browse, hands]);

  // Sign it when picked or replayed, and again and again while Repeat is on
  useEffect(() => {
    if (!picked || picked.kind === 'video') return;
    const plan = planSignBack(sentenceWords(picked.text));
    if (!plan) return;
    const speed = slow ? 0.5 : 1;
    const play = () => playAvatarSign(plan.sign, speed);
    play();
    if (!loop) return;
    const timer = setInterval(play, (signDuration(plan.sign, speed) + 0.6) * 1000);
    return () => clearInterval(timer);
  }, [picked, plays, slow, loop]);

  const pick = (e: Entry) => {
    setPicked(e);
    setPlays((n) => n + 1);
    setShowVideo(false);
    if (e.kind !== 'video') showAvatar();
  };
  const spellOut = () =>
    pick({ key: `typed-${q}`, title: nice(query.trim()), text: q, also: [], kind: q.includes(' ') ? 'phrase' : 'sign', hands: 1 });
  const spellPicked = () => {
    const plan = picked && planSignBack(sentenceWords(picked.text));
    if (!plan) return;
    playAvatarSign(plan.sign, slow ? 0.5 : 1);
    showAvatar();
  };

  const video = picked && PHRASE_VIDEOS.find((v) => tidy(v.phrase) === tidy(picked.title) || picked.also.includes(tidy(v.phrase)));
  const typed = picked?.key.startsWith('typed-');
  const toggle = (on: boolean) =>
    `h-10 px-3 rounded-xl text-[13px] font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
      on
        ? 'bg-[#0d1321] border-[#0d1321] text-white'
        : 'bg-white border-[#d9dde3] text-[#0d1321] hover:border-signal-400 hover:bg-signal-50'
    }`;

  return (
    <div className="space-y-3 min-w-0" data-sign-dictionary>
      {/* Search */}
      <div className="relative">
        <label htmlFor="sign-search" className="sr-only">
          Search for a sign
        </label>
        <Search className="w-5 h-5 absolute left-3.5 top-3.5 text-[#5b6372] pointer-events-none" aria-hidden="true" />
        <input
          id="sign-search"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && q) {
              if (exact) pick(matches[0]);
              else spellOut();
            }
          }}
          placeholder={`Search ${signCount} signs`}
          autoComplete="off"
          maxLength={60}
          className="w-full h-12 pl-11 pr-12 bg-white border border-[#d9dde3] rounded-xl text-base text-[#0d1321] focus:outline-hidden focus:border-[#ff5b2e] focus:ring-4 focus:ring-[#ff5b2e]/20"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="absolute right-1.5 top-1.5 w-9 h-9 rounded-lg flex items-center justify-center text-[#5b6372] hover:bg-[#eef0f3] cursor-pointer"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* What he is signing */}
      {picked && (
        <div className="rounded-2xl border border-[#ffd9cc] bg-[#fff6f2] p-3 sm:p-4 space-y-2">
          <div aria-live="polite">
            <p className="font-display text-xl sm:text-2xl font-bold text-[#0d1321] break-words">{picked.title}</p>
            {picked.also.length > 0 && (
              <p className="text-[13px] text-[#5b6372] truncate" title={picked.also.map(readable).join(', ')}>
                Same sign for: {picked.also.slice(0, 5).map(readable).join(', ')}
              </p>
            )}
            {(picked.kind === 'sign' || picked.kind === 'phrase') && !typed && (
              <p className="text-[13px] font-semibold text-[#3a4150]">{HANDS_TEXT[picked.hands]}</p>
            )}
          </div>
          {picked.kind === 'video' && picked.code && (
            <dl className="text-[14px] leading-snug text-[#3a4150] space-y-0.5">
              {describeSign(picked.code).map((x) => (
                <div key={x.label}>
                  <dt className="inline font-semibold text-[#0d1321]">{x.label}: </dt>
                  <dd className="inline">{x.text}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="flex flex-wrap gap-2">
            {picked.kind === 'video' ? (
              <>
                <a
                  href={picked.ref ? signbankUrl(picked.ref) : youtubeSearch(picked.title)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-10 px-3 rounded-xl text-[13px] font-bold bg-[#ff5b2e] hover:bg-[#ec4a1d] text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Video className="w-4 h-4" aria-hidden="true" />
                  {picked.ref ? 'Watch a real signer' : 'Find a video'}
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
                <button onClick={spellPicked} className={toggle(false)}>
                  <Play className="w-4 h-4" aria-hidden="true" />
                  Fingerspell it
                </button>
              </>
            ) : (
              <>
            <button
              onClick={() => pick(picked)}
              className="h-10 px-3 rounded-xl text-[13px] font-bold bg-[#ff5b2e] hover:bg-[#ec4a1d] text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              Sign again
            </button>
            <button onClick={() => setSlow((s) => !s)} aria-pressed={slow} className={toggle(slow)}>
              <Gauge className="w-4 h-4" aria-hidden="true" />
              Slow
            </button>
            <button onClick={() => setLoop((l) => !l)} aria-pressed={loop} className={toggle(loop)}>
              <Repeat className="w-4 h-4" aria-hidden="true" />
              Repeat
            </button>
            {video ? (
              <button onClick={() => setShowVideo((v) => !v)} aria-pressed={showVideo} className={toggle(showVideo)}>
                <Video className="w-4 h-4" aria-hidden="true" />
                Real signer
              </button>
            ) : (
              !typed && (
                <a
                  href={picked.ref ? signbankUrl(picked.ref) : youtubeSearch(picked.title)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={toggle(false)}
                  title={picked.ref ? 'Opens a video of a real person signing this' : 'Search YouTube for a person signing this'}
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  {picked.ref ? 'Real signer' : 'Find a video'}
                </a>
              )
            )}
              </>
            )}
          </div>
          {video && showVideo && (
            <div>
              <div className="relative rounded-xl overflow-hidden bg-[#0d1321] aspect-video max-w-[440px]">
                <iframe
                  key={video.youtubeId}
                  src={`https://www.youtube-nocookie.com/embed/${video.youtubeId}?autoplay=1&mute=1&loop=1&playlist=${video.youtubeId}&rel=0&playsinline=1`}
                  title={`ASL sign for "${video.phrase}", signed by Dr. Bill Vicars`}
                  className="absolute inset-0 w-full h-full"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
              <p className="text-[12px] text-[#5b6372] mt-1">Video: Dr. Bill Vicars, ASL University (Lifeprint.com), from YouTube.</p>
            </div>
          )}
        </div>
      )}

      {/* Browse when not searching */}
      {!q && (
        <div className="phone-row flex flex-wrap gap-1" role="group" aria-label="Browse signs">
          {BROWSE.map((b) => (
            <button
              key={b}
              onClick={() => setBrowse(b)}
              aria-pressed={browse === b}
              className={`min-w-9 h-9 px-2.5 rounded-lg text-[13px] font-semibold cursor-pointer ${
                browse === b ? 'bg-[#0d1321] text-white' : 'bg-[#eef0f3] text-[#3a4150] hover:text-[#0d1321]'
              }`}
            >
              {b}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Show signs that use">
        {HANDS.map((h) => (
          <button key={h.id} onClick={() => setHands(h.id)} aria-pressed={hands === h.id} className={toggle(hands === h.id)}>
            {h.label}
          </button>
        ))}
      </div>

      {q && !exact && (
        <button
          onClick={spellOut}
          className="w-full text-left px-4 py-3 rounded-xl border border-[#ffd9cc] bg-[#fff6f2] text-[14px] text-[#0d1321] hover:border-signal-400 cursor-pointer"
        >
          {q.includes(' ') ? (
            <>
              Sign <strong>“{query.trim()}”</strong> word by word, spelling any he has no sign for
            </>
          ) : matches.length ? (
            <>
              Fingerspell <strong>“{query.trim()}”</strong>
            </>
          ) : (
            <>
              No sign for <strong>“{query.trim()}”</strong> yet. Tap to see it fingerspelled
            </>
          )}
        </button>
      )}

      <div ref={listRef} className="max-h-60 sm:max-h-80 overflow-y-auto" role="group" aria-label="Signs">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-0.5">
          {results.slice(0, MAX_RESULTS).map((e) => {
            const alias = q && !tidy(e.title).includes(q) ? [...e.also, ...(e.related ?? [])].find((a) => a.includes(q)) : null;
            return (
              <button
                key={e.key}
                onClick={() => pick(e)}
                aria-pressed={picked?.key === e.key}
                className={`min-h-11 px-3 py-2 rounded-xl border text-left text-[14px] font-semibold leading-tight cursor-pointer ${
                  picked?.key === e.key
                    ? 'bg-[#0d1321] border-[#0d1321] text-white'
                    : 'bg-white border-[#d9dde3] text-[#0d1321] hover:border-signal-400 hover:bg-signal-50'
                }`}
              >
                {e.title}
                {e.kind === 'video' && (
                  <>
                    <Video className="w-3.5 h-3.5 inline ml-1.5 -mt-0.5 opacity-60" aria-hidden="true" />
                    <span className="sr-only"> (video)</span>
                  </>
                )}
                {alias && <span className="block text-[12px] font-normal opacity-70">for “{readable(alias)}”</span>}
              </button>
            );
          })}
        </div>
        {!results.length && (!q || matches.length > 0) && (
          <p className="text-[14px] text-[#5b6372] py-3">
            No {hands === 'any' ? '' : hands === 'one' ? 'one-handed ' : 'two-handed '}signs {q ? 'match that search' : `under ${browse}`}
            {hands === 'any' ? ' yet' : ''}.
          </p>
        )}
        {results.length > MAX_RESULTS && (
          <p className="text-[13px] text-[#5b6372] py-2 px-1">
            Showing {MAX_RESULTS} of {results.length}. Search to narrow it down.
          </p>
        )}
      </div>
      <p className="text-[12px] text-[#5b6372]">
        <Video className="w-3.5 h-3.5 inline -mt-0.5 mr-1" aria-hidden="true" />
        opens a real person's video on another site. Descriptions from{' '}
        <a href="https://asl-lex.org" target="_blank" rel="noopener noreferrer" className="underline">ASL-LEX 2.0</a>{' '}
        (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline">CC BY 4.0</a>
        , reworded); videos on{' '}
        <a href="https://aslsignbank.com" target="_blank" rel="noopener noreferrer" className="underline">ASL Signbank</a>.
      </p>
    </div>
  );
};
