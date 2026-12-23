import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Gauge, Hand, PlayCircle, Repeat, WifiOff } from 'lucide-react';
import { SubTabs } from './PageNav.tsx';
import { playPhrase, signsForPhrase } from '../utils/avatarSigns.ts';
import { motionReduced } from '../utils/a11y.ts';
import { soundFx } from '../utils/soundEffects.ts';

// Real signers, not AI: short clips from Dr. Bill Vicars' ASL University ("Signs" channel,
// youtube.com/@aslu, Lifeprint.com), played through YouTube's own embedded player.
// The "how to sign it" notes are our own short descriptions.
interface PhraseVideo {
  phrase: string;
  /** ASL word order, as signed. */
  gloss: string;
  youtubeId: string;
  how: string;
  group: 'Greetings' | 'Polite words' | 'Everyday needs';
}

export const PHRASE_VIDEOS: PhraseVideo[] = [
  { group: 'Greetings', phrase: 'Hello', gloss: 'HELLO', youtubeId: 'FVjpLa8GqeM',
    how: 'Flat hand, fingers together, starts at the side of your forehead and moves out and away, like a small salute.' },
  { group: 'Greetings', phrase: 'How are you?', gloss: 'HOW YOU?', youtubeId: 'pmL1k0jsLD4',
    how: 'Bent hands start back to back and roll forward and up (HOW), then point to the person (YOU). Raise your eyebrows: it is a question.' },
  { group: 'Greetings', phrase: 'Nice to meet you', gloss: 'NICE MEET YOU', youtubeId: 'R-Xyy8iJEsU',
    how: 'One flat palm slides across the other (NICE), then two upright index fingers come together (MEET), then point to the person.' },
  { group: 'Greetings', phrase: "What's your name?", gloss: 'YOU NAME WHAT?', youtubeId: 'FHPszRvL9pg',
    how: 'Point to the person, then tap the middle and index fingers of one hand onto the other two fingers twice (NAME), with a questioning face.' },
  { group: 'Greetings', phrase: "My name is … What's yours?", gloss: 'MY NAME … YOU NAME?', youtubeId: 'eyS1Mkrh5DQ',
    how: 'Flat hand on your chest (MY), NAME with two tapping fingers, then fingerspell your name. Turn it around with a point and NAME to ask theirs.' },
  { group: 'Greetings', phrase: 'Good morning', gloss: 'GOOD MORNING', youtubeId: 'a_cOfWxLiRw',
    how: 'Flat hand from the chin forward and down (GOOD), then a flat hand rises in front of the other arm, like the sun coming up (MORNING).' },
  { group: 'Greetings', phrase: 'Good night', gloss: 'GOOD NIGHT', youtubeId: 'ePQ55VvXqy8',
    how: 'GOOD from the chin, then a bent hand arches down over the other wrist, like the sun going down (NIGHT).' },
  { group: 'Greetings', phrase: 'See you later', gloss: 'SEE-YOU-LATER', youtubeId: '3n81DT4NTOw',
    how: 'A V-hand moves from your eyes toward the person (SEE YOU), then an L-hand tips forward on its thumb (LATER).' },

  { group: 'Polite words', phrase: 'Thank you', gloss: 'THANK-YOU', youtubeId: 'IvRwNLNR4_w',
    how: 'Fingertips of a flat hand touch your chin or lips, then the hand moves forward and down toward the person, ending palm up.' },
  { group: 'Polite words', phrase: 'Please', gloss: 'PLEASE', youtubeId: 'rnb9FxPO7is',
    how: 'Flat hand on your chest, rubbing in a small circle.' },
  { group: 'Polite words', phrase: 'Sorry', gloss: 'SORRY', youtubeId: 'jRHDjxWJma0',
    how: 'A closed fist (A-hand) on your chest, rubbing in a small circle. Your face shows you mean it.' },
  { group: 'Polite words', phrase: 'Excuse me', gloss: 'EXCUSE-ME', youtubeId: 'wgb7pcdTIy8',
    how: 'Fingertips of one hand brush forward across the other flat palm, a couple of times.' },
  { group: 'Polite words', phrase: 'I love you', gloss: 'I-LOVE-YOU', youtubeId: 'gDpF6Kk3920',
    how: 'Thumb, index and little finger up, middle and ring fingers down, palm toward the person. Your glove reads this one too.' },

  { group: 'Everyday needs', phrase: 'Yes', gloss: 'YES', youtubeId: '0usayvOXzHo',
    how: 'A fist nods up and down at the wrist, like a head nodding yes.' },
  { group: 'Everyday needs', phrase: 'No', gloss: 'NO', youtubeId: 'QJXKaOSyl4o',
    how: 'Index and middle fingers snap down onto the thumb.' },
  { group: 'Everyday needs', phrase: 'Help', gloss: 'HELP', youtubeId: 'ayUFc8Wif0o',
    how: 'A thumbs-up fist rests on the other flat palm, and both hands lift up together.' },
  { group: 'Everyday needs', phrase: 'Water', gloss: 'WATER', youtubeId: '-SdOfxGhb0A',
    how: 'A W-hand (three fingers up) taps the index finger on your chin.' },
  { group: 'Everyday needs', phrase: 'Bathroom', gloss: 'BATHROOM', youtubeId: '2xdhyJEgXdI',
    how: 'A T-hand (thumb tucked between index and middle fingers) shakes side to side.' },
  { group: 'Everyday needs', phrase: 'I understand', gloss: 'UNDERSTAND', youtubeId: '5N10dIavSYc',
    how: 'A fist beside your forehead flicks the index finger up, like a light coming on.' },
  { group: 'Everyday needs', phrase: 'Friend', gloss: 'FRIEND', youtubeId: '6RRmIyhkMx0',
    how: 'Hook your index fingers together, then flip them over and hook them again.' },
];

const GROUPS: PhraseVideo['group'][] = ['Greetings', 'Polite words', 'Everyday needs'];

interface QuizQuestion {
  answer: number;
  options: number[];
  picked: number | null;
}

// A random clip and four choices: the right phrase and three others, in random order.
function newQuestion(previous?: number): QuizQuestion {
  let answer = Math.floor(Math.random() * PHRASE_VIDEOS.length);
  if (answer === previous) answer = (answer + 1 + Math.floor(Math.random() * (PHRASE_VIDEOS.length - 1))) % PHRASE_VIDEOS.length;
  const others = PHRASE_VIDEOS.map((_, i) => i)
    .filter((i) => i !== answer)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  const options = [answer, ...others].sort(() => Math.random() - 0.5);
  return { answer, options, picked: null };
}

export const PhraseVideoLessons: React.FC = () => {
  const [index, setIndex] = useState(0);
  // The list shows one kind of phrase at a time, following the phrase on screen
  const [group, setGroup] = useState<string>(PHRASE_VIDEOS[0].group);
  useEffect(() => setGroup(PHRASE_VIDEOS[index].group), [index]);
  const [slow, setSlow] = useState(false);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [quiz, setQuiz] = useState(false);
  const [question, setQuestion] = useState<QuizQuestion>(() => newQuestion());
  const [score, setScore] = useState({ right: 0, total: 0 });
  const frameRef = useRef<HTMLIFrameElement>(null);
  const video = PHRASE_VIDEOS[quiz ? question.answer : index];
  // While a quiz answer is still open, the clip's name must not show anywhere.
  const hideName = quiz && question.picked === null;

  const pick = (i: number) => {
    if (question.picked !== null) return;
    setQuestion({ ...question, picked: i });
    setScore((s) => ({ right: s.right + (i === question.answer ? 1 : 0), total: s.total + 1 }));
    soundFx.playLetterBlip();
  };

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  // Tell YouTube's player the speed; it also needs telling again once a new clip has loaded.
  const sendRate = (rate: number) => {
    frameRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func: 'setPlaybackRate', args: [rate] }),
      'https://www.youtube-nocookie.com'
    );
  };
  // The player reports its state once we say we're listening. Whenever it reports a speed other
  // than the chosen one (a freshly loaded clip starts at normal speed), set it again.
  useEffect(() => {
    const want = slow ? 0.5 : 1;
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frameRef.current?.contentWindow || typeof e.data !== 'string') return;
      try {
        const rate = JSON.parse(e.data)?.info?.playbackRate;
        if (typeof rate === 'number' && rate !== want) sendRate(want);
      } catch {
        /* not a player message */
      }
    };
    window.addEventListener('message', onMessage);
    sendRate(want);
    // Keep asking for updates for a few seconds while the clip loads.
    let tries = 0;
    const ping = window.setInterval(() => {
      const win = frameRef.current?.contentWindow;
      win?.postMessage(JSON.stringify({ event: 'listening', id: 'phrase-video' }), 'https://www.youtube-nocookie.com');
      // Quiz: turn captions off too, since they would name the sign.
      if (quiz) {
        win?.postMessage(
          JSON.stringify({ event: 'command', func: 'unloadModule', args: ['captions'] }),
          'https://www.youtube-nocookie.com'
        );
      }
      if (++tries > 12) window.clearInterval(ping);
    }, 500);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(ping);
    };
  }, [slow, video.youtubeId, quiz]);

  const go = (step: number) => setIndex((i) => (i + step + PHRASE_VIDEOS.length) % PHRASE_VIDEOS.length);

  // Silent, looping clip, like a sign dictionary: muted autoplay (off when motion is reduced).
  const autoplay = motionReduced() ? 0 : 1;
  const src =
    `https://www.youtube-nocookie.com/embed/${video.youtubeId}` +
    `?autoplay=${autoplay}&mute=1&loop=1&playlist=${video.youtubeId}&rel=0&playsinline=1&cc_load_policy=0` +
    (quiz ? '&controls=0&disablekb=1' : '') +
    `&modestbranding=1&iv_load_policy=3&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="hidden sm:block">
          <h3 className="text-base font-bold text-[#0d1321]" data-jump-label="Phrase videos">
            Learn basic phrases from real signers
          </h3>
          <p className="text-[13px] text-[#5b6372] max-w-2xl">
            Pick a phrase, watch it loop, then copy it. The glove can't check movement, so these are just for learning.
          </p>
        </div>
        <div className="flex p-1 bg-slate-100 rounded-2xl" role="group" aria-label="Phrase video mode">
          {[
            { on: false, label: 'Learn' },
            { on: true, label: 'Quiz me' },
          ].map((m) => (
            <button
              key={m.label}
              onClick={() => {
                if (m.on && !quiz) setQuestion((q) => newQuestion(q.answer));
                setQuiz(m.on);
              }}
              aria-pressed={quiz === m.on}
              className={`px-3 py-1.5 rounded-xl text-sm font-bold cursor-pointer ${
                quiz === m.on ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {/* Video and caption */}
        <div className="space-y-3">
          <div className="relative rounded-2xl overflow-hidden bg-[#0d1321] aspect-video max-w-[440px] shadow-sm">
            {online ? (
              <iframe
                key={video.youtubeId}
                ref={frameRef}
                src={src}
                title={hideName ? 'ASL quiz clip, signed by Dr. Bill Vicars' : `ASL sign for "${video.phrase}", signed by Dr. Bill Vicars`}
                className="absolute inset-0 w-full h-full"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={() =>
                  frameRef.current?.contentWindow?.postMessage(
                    JSON.stringify({ event: 'listening', id: 'phrase-video' }),
                    'https://www.youtube-nocookie.com'
                  )
                }
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center p-6 text-slate-200">
                <WifiOff className="w-8 h-8 text-signal-400" aria-hidden="true" />
                <p className="font-semibold">Phrase videos need an internet connection.</p>
                <p className="text-sm text-slate-400">Everything else in the app keeps working offline.</p>
              </div>
            )}
            {/* Quiz: cover the player's title bar, which names the sign */}
            {online && hideName && (
              <div className="absolute inset-x-0 top-0 h-[14%] bg-[#0d1321] flex items-center px-3 text-white font-bold text-xs sm:text-sm">
                Which phrase is this?
              </div>
            )}
          </div>

          {quiz && (
            <div className="rounded-2xl border border-[#e4e7ec] bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[15px] font-bold text-[#0d1321]">Watch the clip. Which phrase is it?</p>
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold text-[#5b6372] tabular-nums" aria-live="polite">
                    {score.right} of {score.total} right
                  </span>
                  <button
                    onClick={() => setSlow((s) => !s)}
                    aria-pressed={slow}
                    className={`px-3 py-1.5 rounded-xl text-sm font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                      slow
                        ? 'bg-signal-500 border-signal-500 text-white'
                        : 'border-[#d9dde3] text-[#0d1321] hover:border-signal-400 hover:bg-signal-50'
                    }`}
                    title="Play the video at half speed"
                  >
                    <Gauge className="w-4 h-4" aria-hidden="true" />
                    {slow ? 'Half speed' : 'Normal speed'}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {question.options.map((i) => {
                  const done = question.picked !== null;
                  const isAnswer = i === question.answer;
                  const isPicked = i === question.picked;
                  return (
                    <button
                      key={i}
                      onClick={() => pick(i)}
                      disabled={done}
                      className={`px-3 py-2.5 rounded-xl text-[15px] font-semibold border text-left transition-colors ${
                        !done
                          ? 'bg-white border-[#d9dde3] text-[#0d1321] hover:border-signal-400 hover:bg-signal-50 cursor-pointer'
                          : isAnswer
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                            : isPicked
                              ? 'bg-red-50 border-red-300 text-red-800'
                              : 'bg-white border-[#e4e7ec] text-[#8a92a0]'
                      }`}
                    >
                      {PHRASE_VIDEOS[i].phrase}
                      {done && isAnswer && ' ✓'}
                    </button>
                  );
                })}
              </div>
              {question.picked !== null && (
                <div className="space-y-3" aria-live="polite">
                  <p className="text-[15px] font-bold text-[#0d1321]">
                    {question.picked === question.answer
                      ? 'Right!'
                      : `Not quite: it's "${PHRASE_VIDEOS[question.answer].phrase}".`}
                  </p>
                  <p className="text-[15px] text-[#26303f] leading-relaxed">
                    <strong className="text-[#0d1321]">How to sign it: </strong>
                    {PHRASE_VIDEOS[question.answer].how}
                  </p>
                  <button
                    onClick={() => setQuestion(newQuestion(question.answer))}
                    className="px-4 py-2 rounded-xl text-sm font-bold bg-signal-600 hover:bg-signal-500 text-white cursor-pointer inline-flex items-center gap-1.5"
                  >
                    Next clip <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )}

          <div className={`rounded-2xl border border-[#e4e7ec] bg-white p-3 sm:p-4 ${quiz ? 'hidden' : ''}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="hidden sm:block text-[12px] font-semibold uppercase tracking-wide text-signal-600">{video.group}</p>
                <p className="text-2xl font-bold text-[#0d1321]" aria-live="polite">
                  {video.phrase}
                </p>
                <p className="text-[13px] font-mono text-[#5b6372]">Signed as: {video.gloss}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => go(-1)}
                  className="p-2 rounded-xl border border-[#d9dde3] hover:border-signal-400 hover:bg-signal-50 cursor-pointer"
                  aria-label="Previous phrase"
                  title="Previous phrase"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setSlow((s) => !s)}
                  aria-pressed={slow}
                  className={`px-3 py-2 rounded-xl text-sm font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                    slow
                      ? 'bg-signal-500 border-signal-500 text-white'
                      : 'border-[#d9dde3] text-[#0d1321] hover:border-signal-400 hover:bg-signal-50'
                  }`}
                  title="Play the video at half speed"
                >
                  <Gauge className="w-4 h-4" aria-hidden="true" />
                  {slow ? 'Half speed' : 'Normal speed'}
                </button>
                {signsForPhrase(video.phrase) && (
                  <button
                    onClick={() => playPhrase(video.phrase, slow ? 0.5 : 1, true)}
                    className="px-3 py-2 rounded-xl text-sm font-bold bg-signal-600 hover:bg-signal-500 text-white inline-flex items-center gap-1.5 cursor-pointer"
                    title="The signing avatar on this page signs the phrase"
                  >
                    <Hand className="w-4 h-4" aria-hidden="true" />
                    Avatar signs it
                  </button>
                )}
                <button
                  onClick={() => go(1)}
                  className="p-2 rounded-xl border border-[#d9dde3] hover:border-signal-400 hover:bg-signal-50 cursor-pointer"
                  aria-label="Next phrase"
                  title="Next phrase"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
            <p className="mt-2 sm:mt-3 text-[14px] sm:text-[15px] text-[#26303f] leading-relaxed">
              <strong className="text-[#0d1321]">How to sign it: </strong>
              {video.how}
            </p>
            <p className="mt-2 sm:mt-3 text-[12px] text-[#5b6372] flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
              Video: Dr. Bill Vicars, ASL University (Lifeprint.com), played from YouTube.
              <a
                href={`https://www.youtube.com/watch?v=${video.youtubeId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-signal-700 hover:underline"
              >
                Watch on YouTube <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </p>
          </div>
        </div>

        {quiz && (
          <aside className="rounded-2xl border border-[#e4e7ec] bg-[#f7f8fa] p-4 space-y-2 text-[13px] text-[#5b6372] self-start">
            <h4 className="text-[12px] font-bold uppercase tracking-wide text-[#5b6372]">How the quiz works</h4>
            <p>A random clip from the {PHRASE_VIDEOS.length} phrases plays with its name hidden.</p>
            <p>Watch the hand shape, where the hand is and how it moves, then pick the phrase.</p>
            <p>Stuck? Turn on half speed, or switch back to Learn to study the list.</p>
          </aside>
        )}

        {/* Phrase list */}
        <nav
          aria-label="Phrases"
          className={`order-first space-y-3 ${quiz ? 'hidden' : ''}`}
        >
          <SubTabs label="Kind of phrase" tabs={GROUPS.map((g) => ({ id: g as string, label: g }))} value={group} onChange={setGroup} />
          {GROUPS.filter((g) => g === group).map((g) => (
            <div key={g}>
              <div className="phone-row flex flex-wrap gap-1.5">
                {PHRASE_VIDEOS.map((p, i) =>
                  p.group !== g ? null : (
                    <button
                      key={p.youtubeId}
                      onClick={() => setIndex(i)}
                      aria-current={i === index ? 'true' : undefined}
                      className={`px-2.5 py-1.5 rounded-xl text-[13px] font-semibold border inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        i === index
                          ? 'bg-[#0d1321] border-[#0d1321] text-white'
                          : 'bg-white border-[#d9dde3] text-[#0d1321] hover:border-signal-400 hover:bg-signal-50'
                      }`}
                    >
                      {i === index && <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />}
                      {p.phrase}
                    </button>
                  )
                )}
              </div>
            </div>
          ))}
        </nav>
      </div>
    </div>
  );
};
