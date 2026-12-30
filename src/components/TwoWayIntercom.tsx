import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  Send,
  MessageSquare,
  Sparkles,
  ArrowRight,
  Hand,
  Clock,
} from 'lucide-react';
import { joinNumbers, numberSign } from '../utils/numberSigns.ts';
import { soundFx } from '../utils/soundEffects.ts';
import { PHRASE_VIDEOS } from './PhraseVideoLessons.tsx';
import { toCaption } from './Conversation.tsx';
import { speakAloud, stopSpeaking } from '../utils/speech.ts';
import { AVATAR_SIGNS, AvatarSign, planSigning, playAvatarSign, prepareAvatarSigns, sentenceMood, sentenceStep, setAvatarMood, signDuration, SIGN_EASE_IN, SIGN_EASE_OUT } from '../utils/avatarSigns.ts';
import { travelTime } from '../utils/signMotion.ts';
import { isAppleMobile } from '../utils/gloveLink.ts';
import { HOME_SCREEN_DICTATION, isHomeScreenApp } from '../utils/homeScreen.ts';
import { aiEnabled, toAslOrder, transcribeSpeech, useAIEnabled, warmUpAI } from '../utils/ai.ts';

// One beat of the avatar's script: a whole sign, a fingerspelled letter, or a pause between words
type Step =
  | { kind: 'sign'; sign: AvatarSign; label: string }
  | { kind: 'letter'; char: string }
  | { kind: 'space' };

interface TwoWayIntercomProps {
  /** Show a letter on the avatar (doesn't touch your own sentence) */
  onFingerspellLetter: (letter: string) => void;
  /** Unsent words in the box, kept while you switch pages */
  draft: string;
  onDraftChange: (text: string) => void;
  /** The last thing they said, so it's still here after switching back */
  lastSaid: string;
  onSaid: (text: string) => void;
  /** The microphone started or stopped listening */
  onListeningChange: (listening: boolean) => void;
}

const SPEED_KEY = 'asl_talk_speed';
const SPEEDS = [800, 1200, 1800, 2400];
const savedSpeed = () => {
  try {
    const v = Number(localStorage.getItem(SPEED_KEY));
    return SPEEDS.includes(v) ? v : 1200;
  } catch {
    return 1200;
  }
};

// Phrases with a real-signer clip on Learn: when a sent message matches one, the clip plays too,
// because a whole ASL sign shows movement the fingerspelling avatar can't.
type PhraseClip = (typeof PHRASE_VIDEOS)[number];
const clipKey = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
const findPhraseClip = (text: string): PhraseClip | null =>
  PHRASE_VIDEOS.find((v) => clipKey(v.phrase) === clipKey(text)) ?? null;

const QUICK_PHRASES = [
  'HELLO',
  'THANK YOU',
  'YES',
  'NO',
  'HOW ARE YOU',
  'NICE TO MEET YOU',
  'PLEASE WAIT',
  'GOOD MORNING',
];

export const TwoWayIntercom: React.FC<TwoWayIntercomProps> = ({
  onFingerspellLetter,
  draft: inputText,
  onDraftChange: setInputText,
  lastSaid,
  onSaid,
  onListeningChange,
}) => {
  const [isListening, setIsListening] = useState(false);
  useEffect(() => {
    onListeningChange(isListening);
    return () => onListeningChange(false);
  }, [isListening, onListeningChange]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeedMs, setPlaybackSpeedState] = useState(savedSpeed);
  const setPlaybackSpeedMs = (v: number) => {
    setPlaybackSpeedState(v);
    try {
      localStorage.setItem(SPEED_KEY, String(v));
    } catch {}
  };
  const [currentCharIndex, setCurrentCharIndex] = useState(-1);
  const [activeWord, setActiveWord] = useState(lastSaid);
  const [clip, setClip] = useState<PhraseClip | null>(null);

  const recognitionRef = useRef<any>(null);
  const playbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stepsRef = useRef<Step[]>([]);
  const currentIndexRef = useRef<number>(-1);

  // What the microphone is doing, shown under the text box
  const [micNote, setMicNote] = useState<{ text: string; error: boolean } | null>(null);
  const sendRef = useRef<(t?: string) => void>(() => {});
  const stopRecorderRef = useRef<(() => void) | null>(null);
  // Dictate is starting up, or AI is checking the last words: ignore another press until it's done
  const dictateBusyRef = useRef(false);
  const onPageRef = useRef(true);
  const inputTextRef = useRef('');
  inputTextRef.current = inputText;

  // Stop listening and tidy up when leaving Talk
  useEffect(() => {
    onPageRef.current = true;
    return () => {
      onPageRef.current = false;
      setAvatarMood(null);
      // Words heard so far stay in the box; don't send them after the page is gone
      if (recognitionRef.current) recognitionRef.current.onend = null;
      recognitionRef.current?.abort?.();
      stopRecorderRef.current?.();
      if (playbackTimerRef.current) clearTimeout(playbackTimerRef.current);
    };
  }, []);

  const MIC_ERRORS: Record<string, string> = {
    'not-allowed':
      'The microphone is blocked. Click the lock (or tune) icon next to the web address, allow the microphone, then try again.',
    'service-not-allowed':
      "This browser won't let the page use speech recognition. Try Chrome or Edge.",
    'audio-capture': 'No microphone was found. Plug one in or check your sound settings, then try again.',
    network:
      "Dictation couldn't reach the speech service. It needs an internet connection; some browsers (like Brave) don't support it. Try Chrome or Edge.",
    'no-speech': "Didn't hear anything. Press Dictate and start speaking.",
    'language-not-supported': "Speech recognition doesn't support English (US) in this browser.",
  };

  // Dictate: listen once, put the words in the box, and sign them when you stop talking.
  // A fresh recogniser each time, so a stuck one can't block the next try.
  const toggleListening = async () => {
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }
    if (dictateBusyRef.current) return;
    const homeScreen = isAppleMobile() && isHomeScreenApp();
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setMicNote({
        text: homeScreen
          ? HOME_SCREEN_DICTATION
          : "This browser can't turn speech into text. Use Chrome, Edge or Safari, or type instead.",
        error: true,
      });
      return;
    }
    recognitionRef.current?.abort?.();
    stopSpeaking(); // the microphone would hear the app talking
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    // Offline: use the speech pack saved on this device (newer Chrome). Online, keep the cloud service
    // and save the pack in the background so dictation works next time there's no internet.
    const offline = !navigator.onLine;
    let recorder: Recorder | null = null;
    if (!offline) void onDeviceSpeech(SpeechRecognition, false);
    dictateBusyRef.current = true;
    try {
      // iPhones and iPads have their own speech recognition, which may work offline, so let them try
      if (offline && !isAppleMobile()) {
        if (!(await onDeviceSpeech(SpeechRecognition, true))) {
          setMicNote({
            text: "Dictation isn't saved on this device yet, so it needs the internet. In Chrome on a computer, press Dictate once while online to save it. Type instead for now.",
            error: true,
          });
          return;
        }
        recognition.processLocally = true;
      }
      // Online with AI on: also record, so Gemini can check the words afterwards
      if (!offline && aiEnabled() && canRecordWhileListening()) recorder = await startRecorder();
    } finally {
      dictateBusyRef.current = false;
    }
    if (!onPageRef.current) {
      void recorder?.stop(); // left the page while the microphone was opening
      return;
    }
    stopRecorderRef.current = () => void recorder?.stop();
    let finalText = '';
    let failed = false;
    // How far this try got, so a stuck try can say where it stuck
    const stage = { audio: false, sound: false, speech: false, result: false };
    let watchdog: ReturnType<typeof setTimeout> | null = null;
    const fail = (text: string) => {
      failed = true;
      setMicNote({ text: homeScreen ? HOME_SCREEN_DICTATION : text, error: true });
      try {
        recognition.abort();
      } catch {}
    };
    const check = () => {
      if (stage.result || failed) return;
      if (!stage.audio) {
        fail(
          "Chrome didn't open your microphone. Check it's allowed for this site (icon next to the address) and that no other app is using it."
        );
      } else if (!stage.sound) {
        fail(
          "Your microphone isn't picking up any sound. In Chrome, open Settings → Privacy and security → Site settings → Microphone and pick the right microphone, and check it isn't muted on your device."
        );
      } else if (!stage.speech) {
        fail("Chrome hears sound but no speech. Speak a little louder or closer to the microphone, then try again.");
      } else {
        fail(
          "Chrome heard you, but its online speech service didn't send any words back. Check your internet connection, or try Microsoft Edge."
        );
      }
    };
    recognition.onaudiostart = () => (stage.audio = true);
    recognition.onsoundstart = () => (stage.sound = true);
    recognition.onspeechstart = () => (stage.speech = true);

    recognition.onstart = () => {
      setIsListening(true);
      setMicNote({
        text: recorder ? 'Listening… speak now. The recording goes to Google so AI can check the words.' : 'Listening… speak now.',
        error: false,
      });
      // Give up after 8 s with no words, and say why
      watchdog = setTimeout(check, 8000);
    };
    recognition.onresult = (event: any) => {
      stage.result = true;
      let interim = '';
      finalText = '';
      for (let i = 0; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += t;
        else interim += t;
      }
      const shown = (finalText + interim).trim();
      if (shown) setInputText(shown.toUpperCase());
    };
    recognition.onerror = (e: any) => {
      if (e.error === 'aborted' || failed) return;
      failed = true;
      if (homeScreen && e.error !== 'no-speech') {
        setMicNote({ text: HOME_SCREEN_DICTATION, error: true });
        return;
      }
      setMicNote({ text: MIC_ERRORS[e.error] ?? `Dictation stopped (${e.error}). Try again or type instead.`, error: true });
    };
    recognition.onend = () => {
      if (watchdog) clearTimeout(watchdog);
      if (!failed && !finalText.trim() && !stage.result) check();
      setIsListening(false);
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      const said = finalText.trim();
      // However this try ended, let go of the microphone
      const recording = recorder?.stop();
      stopRecorderRef.current = null;
      if (said && recording && navigator.onLine) {
        const heard = said.toUpperCase();
        setInputText(heard);
        setMicNote({ text: 'Checking the words with AI…', error: false });
        dictateBusyRef.current = true;
        void recording
          .then((audio) => (audio ? transcribeSpeech(audio, said) : null))
          .catch(() => null)
          .then((better) => {
            dictateBusyRef.current = false;
            if (!onPageRef.current) return;
            setMicNote(null);
            // They changed the words or pressed Sign it while waiting: theirs wins
            if (inputTextRef.current === heard) sendRef.current(better || said);
          });
      } else if (said) {
        setMicNote(null);
        sendRef.current(said);
      } else if (!failed) {
        setMicNote((n) => (n && !n.error ? { text: "Didn't catch that. Press Dictate and try again.", error: true } : n));
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      void recorder?.stop();
      stopRecorderRef.current = null;
      setMicNote({ text: 'Dictation is busy. Wait a second and press Dictate again.', error: true });
    }
  };

  // Say typed (or last signed) words out loud, at the app volume.
  const sayAloud = () => {
    speakAloud((inputText.trim() || activeWord).toLowerCase());
  };

  // Natural ASL order: AI rewrites their English into ASL word order before the avatar signs it
  // (captions still show exactly what they said). Remembered on this device.
  const [aslOrder, setAslOrderState] = useState(() => {
    try {
      return localStorage.getItem('asl_ai_order') === 'on';
    } catch {
      return false;
    }
  });
  const setAslOrder = (v: boolean) => {
    setAslOrderState(v);
    try {
      localStorage.setItem('asl_ai_order', v ? 'on' : 'off');
    } catch {}
  };
  const [reordering, setReordering] = useState(false);
  const aiOn = useAIEnabled();
  useEffect(warmUpAI, [aiOn]);

  const handleSendAndPlay = async (textToPlay?: string) => {
    const text = (textToPlay || inputText).trim().toUpperCase();
    if (!text) return;

    onSaid(text);
    setInputText('');
    setClip(findPhraseClip(text));

    let toSign = text;
    if (aiOn && aslOrder && text.includes(' ')) {
      setReordering(true);
      toSign = (await toAslOrder(text)) ?? text; // falls back to their words if AI is unavailable
      setReordering(false);
    }
    startFingerspellSequence(toSign);
  };
  sendRef.current = handleSendAndPlay;

  // The avatar's script for a message: whole signs where it knows them, fingerspelling for the rest
  const buildSteps = (text: string): Step[] => {
    const steps: Step[] = [];
    const add = (sign: AvatarSign | null, word: string) => {
      if (steps.length) steps.push({ kind: 'space' });
      if (sign) steps.push({ kind: 'sign', sign, label: sign.label });
      else for (const ch of word) steps.push({ kind: 'letter', char: ch });
    };
    // Numbers have signs of their own; the words between them are looked up as usual
    for (const chunk of joinNumbers(text).split(/(\S*\d\S*)/)) {
      if (/\d/.test(chunk)) {
        const whole = numberSign(chunk);
        // "3:30" or "B2": each run of digits is a number, the letters are spelled
        if (whole) add(whole, chunk);
        else for (const bit of chunk.match(/\d+|[A-Z]+/g) ?? []) add(numberSign(bit), bit);
      } else {
        for (const part of planSigning(chunk)) add(part.kind === 'sign' ? part.sign : numberSign(part.text), part.text);
      }
    }
    return steps;
  };

  // Switched back here with words already said: fill in their steps without playing them
  if (activeWord && !stepsRef.current.length) stepsRef.current = buildSteps(activeWord);

  // How long each step stays up. Speed buttons scale whole signs too (Normal = 1200 ms per letter).
  // Signs flow into each other: the hands stay up between words and travel straight to the next one.
  const pace = playbackSpeedMs / 1200;
  const flowInto = (idx: number) => {
    const steps = stepsRef.current;
    const [last, next] = [steps[idx - 2], steps[idx]];
    return {
      lead:
        next?.kind === 'sign' && (last?.kind === 'sign' || !idx)
          ? Math.min(0.95, Math.max(0.36, travelTime(last?.kind === 'sign' ? last.sign : null, next.sign) * pace))
          : SIGN_EASE_IN,
      more: idx < steps.length - 1,
    };
  };
  const stepMs = (idx: number) => {
    const step = stepsRef.current[idx];
    if (step.kind === 'sign') {
      const { lead, more } = flowInto(idx);
      const whole = signDuration(step.sign, 1 / pace) - SIGN_EASE_IN + lead;
      return (more ? whole - SIGN_EASE_OUT : whole + 0.15) * 1000;
    }
    // Next to a whole sign the gap is a short beat, not the pause between two spelled words
    if (step.kind === 'space') {
      if (stepsRef.current[idx - 1]?.kind === 'sign') {
        // Straight on from one whole sign to the next
        return stepsRef.current[idx + 1]?.kind === 'sign' ? 0 : Math.min(500, 180 * pace);
      }
      if (stepsRef.current[idx + 1]?.kind === 'sign') return Math.min(playbackSpeedMs, 350 * pace);
    }
    // J and Z are drawn in the air: wait until the drawing is done before the next letter
    const drawn = step.kind === 'letter' ? AVATAR_SIGNS[`letter-${step.char.toLowerCase()}`] : undefined;
    return drawn ? Math.max(playbackSpeedMs, (signDuration(drawn) - SIGN_EASE_OUT) * 1000) : playbackSpeedMs;
  };

  const showStep = (idx: number) => {
    const step = stepsRef.current[idx];
    currentIndexRef.current = idx;
    setCurrentCharIndex(idx);
    if (step.kind === 'letter') {
      onFingerspellLetter(step.char);
      soundFx.playLetterBlip();
    } else if (step.kind === 'sign') {
      playAvatarSign(step.sign, 1 / pace, flowInto(idx));
      soundFx.playLetterBlip();
    }
  };

  // Back on this page: their last words are ready to replay. After "Start over", nothing is left.
  useEffect(() => {
    if (lastSaid === activeWord) return;
    if (!lastSaid) {
      stopTimer();
      stepsRef.current = [];
      currentIndexRef.current = -1;
      setIsPlaying(false);
      setCurrentCharIndex(-1);
      setActiveWord('');
      setAvatarMood(null);
    }
  }, [lastSaid]);

  const stopTimer = () => {
    if (playbackTimerRef.current) {
      clearTimeout(playbackTimerRef.current);
      playbackTimerRef.current = null;
    }
  };

  // Show the current step, then move on when its time is up
  const runFrom = (idx: number) => {
    stopTimer();
    if (idx >= stepsRef.current.length) {
      setIsPlaying(false);
      setCurrentCharIndex(-1);
      setAvatarMood(null);
      soundFx.playSuccessChime();
      return;
    }
    showStep(idx);
    const ms = stepMs(idx);
    sentenceStep(ms / 1000);
    playbackTimerRef.current = setTimeout(() => runFrom(idx + 1), ms);
  };

  const startFingerspellSequence = (text: string) => {
    stopTimer();
    const steps = buildSteps(text);
    if (steps.length === 0) return;
    stepsRef.current = steps;
    // A question shows on her face for the whole sentence
    setAvatarMood(sentenceMood(text));
    setActiveWord(text);
    setIsPlaying(true);
    runFrom(0);
    prepareAvatarSigns(steps.flatMap((s) => (s.kind === 'sign' ? [s.sign] : [])));
  };

  const togglePlaybackPause = () => {
    if (isPlaying) {
      stopTimer();
      setIsPlaying(false);
    } else if (stepsRef.current.length > 0) {
      setIsPlaying(true);
      runFrom(currentIndexRef.current + 1);
    }
  };

  const restartCurrentWord = () => {
    if (activeWord) {
      startFingerspellSequence(activeWord);
    }
  };

  return (
    <div className="panel panel-pad space-y-5">
      {/* Header */}
      <div className="panel-head">
        <div className="flex items-center gap-3">
          <div className="panel-icon">
            <MessageSquare className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="panel-title">
              Say something to sign
            </h2>
            <p className="panel-sub">
              Speak or type, and the avatar signs it
            </p>
          </div>
        </div>
      </div>

      {/* Real-time Fingerspelling Player Bar */}
      {/* Big captions: what the hearing person said, easy to read at a glance */}
      {(isListening || activeWord) && (
        <div className="rounded-2xl border-2 border-[#d9dde3] bg-white p-4 sm:p-5" aria-live="polite">
          <div className="text-[13px] font-semibold text-[#5b6372] mb-1">{isListening ? 'Hearing…' : 'They said'}</div>
          <p className="font-display text-3xl sm:text-4xl font-bold leading-tight text-[#0d1321] break-words">
            {isListening ? toCaption(inputText) || '…' : toCaption(activeWord)}
          </p>
        </div>
      )}

      {activeWord && (
        <div className="stage-band text-white rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3 text-[13px] text-white/70">
            <span className="flex items-center gap-1.5 font-semibold text-[#ff9e7d]">
              <Hand className="w-4 h-4" aria-hidden="true" />
              Now signing
            </span>
            <div className="flex items-center gap-1">
              <span className="flex items-center gap-1 mr-1">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                {playbackSpeedMs} ms per letter
              </span>
              <button
                onClick={restartCurrentWord}
                className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-white/10 hover:text-white cursor-pointer"
                title="Replay from start"
                aria-label="Replay from start"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={togglePlaybackPause}
                className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-white/10 hover:text-white cursor-pointer"
                title={isPlaying ? 'Pause' : 'Resume'}
                aria-label={isPlaying ? 'Pause' : 'Resume'}
              >
                {isPlaying ? <Pause className="w-4 h-4 text-[#ffc24b]" /> : <Play className="w-4 h-4 text-[#3ddc97]" />}
              </button>
            </div>
          </div>

          {/* Letter by Letter Progress Display */}
          <div
            className="flex flex-wrap gap-2 items-center"
            role="img"
            aria-label={`Signing ${activeWord}, step ${currentCharIndex + 1} of ${stepsRef.current.length}`}
          >
            {stepsRef.current.map((step, idx) => {
              const isCurrent = currentCharIndex === idx;
              const isPassed = currentCharIndex > idx;
              return (
                <div
                  key={idx}
                  title={step.kind === 'sign' ? 'A whole sign' : step.kind === 'letter' ? 'Fingerspelled' : undefined}
                  className={`font-display min-w-[40px] h-12 px-2 rounded-xl flex items-center justify-center gap-1.5 font-bold transition-all duration-200 ${
                    step.kind === 'sign' ? 'text-[15px] px-3' : 'text-xl'
                  } ${
                    step.kind === 'space'
                      ? 'w-4 min-w-0 bg-transparent text-white/30'
                      : isCurrent
                      ? 'bg-[#ff5b2e] text-white shadow-[0_0_24px_rgba(255,91,46,0.55)] scale-110'
                      : isPassed
                      ? 'bg-white/12 text-white/85'
                      : 'bg-white/5 text-white/35'
                  }`}
                >
                  {step.kind === 'sign' && <Hand className="w-4 h-4" aria-hidden="true" />}
                  {step.kind === 'space' ? '•' : step.kind === 'sign' ? step.label : step.char}
                </div>
              );
            })}
          </div>
        </div>
      )}


      {/* Voice & Text Input Box */}
      <div className="space-y-3">
        <div data-tour="say" className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[240px] max-sm:basis-full">
            <label htmlFor="intercom-input" className="sr-only">
              Words to fingerspell
            </label>
            <input
              id="intercom-input"
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSendAndPlay();
              }}
              placeholder="Type a sentence or click the microphone to speak..."
              className="w-full h-12 pl-4 pr-16 bg-white border border-[#d9dde3] rounded-xl text-base text-[#0d1321] focus:outline-hidden focus:border-[#ff5b2e] focus:ring-4 focus:ring-[#ff5b2e]/20 font-semibold placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder-[#8a93a3] uppercase tracking-wide"
            />
            {inputText && (
              <button
                onClick={() => setInputText('')}
                className="absolute right-2 top-1.5 h-9 px-2 rounded-lg text-[#5b6372] hover:text-[#0d1321] hover:bg-[#eef0f3] text-[13px] font-semibold cursor-pointer"
                aria-label="Clear text"
              >
                Clear
              </button>
            )}
          </div>

          {/* Microphone button */}
          <button
            onClick={toggleListening}
            className={`h-12 px-4 rounded-xl font-semibold text-sm flex items-center gap-2 transition-colors shrink-0 cursor-pointer ${
              isListening
                ? 'bg-[#0d1321] text-white ring-4 ring-[#ff5b2e]/40 mic-live'
                : 'bg-white hover:bg-[#eef0f3] text-[#0d1321] border border-[#d9dde3]'
            }`}
            title={isListening ? 'Stop listening' : 'Dictate: say something and the avatar signs it'}
            aria-label={isListening ? 'Stop listening' : 'Dictate into the microphone'}
            aria-pressed={isListening}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span className="hidden sm:inline">{isListening ? 'Listening...' : 'Dictate'}</span>
          </button>

          {/* Say the typed words out loud */}
          <button
            onClick={sayAloud}
            disabled={!inputText.trim() && !activeWord}
            className="h-12 px-4 rounded-xl font-semibold text-sm flex items-center gap-2 transition-colors shrink-0 cursor-pointer bg-white hover:bg-[#eef0f3] text-[#0d1321] border border-[#d9dde3] disabled:opacity-40 disabled:cursor-not-allowed"
            title="Say the typed words out loud"
            aria-label="Say aloud"
          >
            <Volume2 className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Say aloud</span>
          </button>

          {/* Send and sign button */}
          <button
            onClick={() => handleSendAndPlay()}
            disabled={!inputText.trim()}
            className="h-12 px-5 rounded-xl font-bold text-sm bg-[#ff5b2e] hover:bg-[#ec4a1d] disabled:opacity-40 disabled:hover:bg-[#ff5b2e] disabled:cursor-not-allowed text-white flex items-center gap-2 transition-colors shrink-0 cursor-pointer"
          >
            <span>Sign it</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {micNote && (
          <p
            role={micNote.error ? 'alert' : 'status'}
            className={`text-[13px] font-semibold ${micNote.error ? 'text-[#c2361a]' : 'text-emerald-700'}`}
          >
            {micNote.text}
          </p>
        )}

        {aiOn && (
        <label className="flex items-center gap-2 text-[13px] font-semibold text-[#3a4150] cursor-pointer">
          <input
            type="checkbox"
            className="a11y-switch scale-75 -mx-1.5"
            checked={aslOrder}
            onChange={(e) => setAslOrder(e.target.checked)}
          />
          Natural ASL order (AI)
          {reordering && <span className="font-normal text-[#5b6372]">· arranging…</span>}
          {aslOrder && <span className="font-normal text-[#5b6372]">· what they say is sent to Google</span>}
        </label>
        )}

        {/* Playback speed slider & preset quick phrases */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2" role="group" aria-labelledby="intercom-speed-label">
            <span id="intercom-speed-label" className="text-[13px] text-[#5b6372] font-semibold">
              Speed
            </span>
            <div className="flex p-1 rounded-xl bg-[#eef0f3]">
              {SPEEDS.map((speed) => (
                <button
                  key={speed}
                  onClick={() => setPlaybackSpeedMs(speed)}
                  aria-pressed={playbackSpeedMs === speed}
                  className={`h-9 px-3 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                    playbackSpeedMs === speed
                      ? 'bg-white text-[#0d1321] shadow-sm'
                      : 'text-[#5b6372] hover:text-[#0d1321]'
                  }`}
                >
                  {speed === 800 ? 'Fast' : speed === 1200 ? 'Normal' : speed === 1800 ? 'Relaxed' : 'Slow'}
                </button>
              ))}
            </div>
          </div>

          <span className="hidden sm:inline text-[13px] text-[#5b6372]">Tap a quick reply to sign it:</span>
        </div>

        {/* Quick phrases pills */}
        <div className="phone-row flex flex-wrap gap-1.5 pt-1">
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              onClick={() => handleSendAndPlay(phrase)}
              className="min-h-10 px-4 rounded-full bg-white hover:bg-[#fff3ee] hover:text-[#c2361a] hover:border-[#ff9e7d] border border-[#d9dde3] text-[13px] font-semibold text-[#0d1321] transition-colors cursor-pointer"
            >
              {phrase}
            </button>
          ))}
        </div>
      </div>

    </div>
  );
};

// ---- Dictation helpers ----

/** Whether English speech can be turned into text on this device; online, saves it for later. */
async function onDeviceSpeech(SR: any, offline: boolean): Promise<boolean> {
  if (typeof SR?.available !== 'function') return false;
  try {
    const state = await SR.available({ langs: ['en-US'], processLocally: true });
    if (state === 'available') return true;
    if (!offline && (state === 'downloadable' || state === 'downloading') && typeof SR.install === 'function') {
      SR.install({ langs: ['en-US'], processLocally: true }).catch(() => {});
    }
  } catch {}
  return false;
}

type Recorder = { stop: () => Promise<Blob | null> };

/** Phones and Safari give the microphone to one listener at a time, so recording would break dictation there. */
const canRecordWhileListening = () => 'userAgentData' in navigator && !/Android|Mobile/i.test(navigator.userAgent);

/** Record the microphone; stop() gives back the audio (or null). */
async function startRecorder(): Promise<Recorder | null> {
  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;
  let stream: MediaStream | null = null;
  const letGo = () => stream?.getTracks().forEach((t) => t.stop());
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    rec.start();
    // Never record longer than a minute
    const limit = setTimeout(() => rec.state !== 'inactive' && rec.stop(), 60000);
    let done: Promise<Blob | null> | null = null;
    return {
      stop: () =>
        (done ??= new Promise((resolve) => {
          clearTimeout(limit);
          const finish = () => {
            letGo();
            resolve(chunks.length ? new Blob(chunks, { type: rec.mimeType }) : null);
          };
          if (rec.state === 'inactive') finish();
          else {
            rec.onstop = finish;
            rec.stop();
          }
        })),
    };
  } catch {
    letGo();
    return null;
  }
}
