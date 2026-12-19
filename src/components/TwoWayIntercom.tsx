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
import { soundFx } from '../utils/soundEffects.ts';
import { PHRASE_VIDEOS } from './PhraseVideoLessons.tsx';

interface TwoWayIntercomProps {
  onFingerspellLetter: (letter: string) => void;
}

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

export const TwoWayIntercom: React.FC<TwoWayIntercomProps> = ({ onFingerspellLetter }) => {
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeedMs, setPlaybackSpeedMs] = useState(1200);
  const [currentCharIndex, setCurrentCharIndex] = useState(-1);
  const [activeWord, setActiveWord] = useState('');
  const [clip, setClip] = useState<PhraseClip | null>(null);
  const [messages, setMessages] = useState<
    Array<{ id: string; sender: 'partner' | 'glove'; text: string; timestamp: string }>
  >([
    {
      id: 'welcome',
      sender: 'partner',
      text: 'HELLO',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const recognitionRef = useRef<any>(null);
  const playbackTimerRef = useRef<NodeJS.Timeout | null>(null);
  const activeLettersRef = useRef<string[]>([]);
  const currentIndexRef = useRef<number>(-1);

  // Initialize Web Speech API recognition if supported
  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = () => setIsListening(false);

      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript) {
          setInputText(transcript.toUpperCase());
        }
      };

      recognitionRef.current = recognition;
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
      if (playbackTimerRef.current) {
        clearInterval(playbackTimerRef.current);
      }
    };
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      alert('Speech recognition is not supported in this browser. You can still type phrases below!');
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
    } else {
      try {
        recognitionRef.current.start();
      } catch (err) {
        console.error('Speech recognition start error:', err);
      }
    }
  };

  // Say typed (or last signed) words out loud, at the app volume.
  const sayAloud = () => {
    const text = (inputText.trim() || activeWord).toLowerCase();
    if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
    u.lang = 'en-US';
    u.volume = soundFx.volume;
    window.speechSynthesis.speak(u);
  };

  const handleSendAndPlay = (textToPlay?: string) => {
    const text = (textToPlay || inputText).trim().toUpperCase();
    if (!text) return;

    // Add to message log
    const newMsg = {
      id: Date.now().toString(),
      sender: 'partner' as const,
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, newMsg]);
    setInputText('');
    setClip(findPhraseClip(text));

    startFingerspellSequence(text);
  };

  const startFingerspellSequence = (text: string) => {
    if (playbackTimerRef.current) {
      clearInterval(playbackTimerRef.current);
      playbackTimerRef.current = null;
    }

    const cleanChars = text
      .split('')
      .filter((char) => /[A-Z ]/.test(char));

    if (cleanChars.length === 0) return;

    activeLettersRef.current = cleanChars;
    currentIndexRef.current = 0;
    setCurrentCharIndex(0);
    setActiveWord(text);
    setIsPlaying(true);

    // Immediately trigger first character
    const firstChar = cleanChars[0];
    if (firstChar !== ' ') {
      onFingerspellLetter(firstChar);
      soundFx.playLetterBlip();
    }

    playbackTimerRef.current = setInterval(() => {
      const nextIdx = currentIndexRef.current + 1;
      if (nextIdx >= activeLettersRef.current.length) {
        // Finished sequence
        if (playbackTimerRef.current) {
          clearInterval(playbackTimerRef.current);
          playbackTimerRef.current = null;
        }
        setIsPlaying(false);
        setCurrentCharIndex(-1);
        soundFx.playSuccessChime();
        return;
      }

      currentIndexRef.current = nextIdx;
      setCurrentCharIndex(nextIdx);
      const char = activeLettersRef.current[nextIdx];

      if (char !== ' ') {
        onFingerspellLetter(char);
        soundFx.playLetterBlip();
      }
    }, playbackSpeedMs);
  };

  const togglePlaybackPause = () => {
    if (isPlaying) {
      if (playbackTimerRef.current) {
        clearInterval(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
      setIsPlaying(false);
    } else if (activeLettersRef.current.length > 0) {
      setIsPlaying(true);
      playbackTimerRef.current = setInterval(() => {
        const nextIdx = currentIndexRef.current + 1;
        if (nextIdx >= activeLettersRef.current.length) {
          if (playbackTimerRef.current) {
            clearInterval(playbackTimerRef.current);
            playbackTimerRef.current = null;
          }
          setIsPlaying(false);
          setCurrentCharIndex(-1);
          soundFx.playSuccessChime();
          return;
        }

        currentIndexRef.current = nextIdx;
        setCurrentCharIndex(nextIdx);
        const char = activeLettersRef.current[nextIdx];
        if (char !== ' ') {
          onFingerspellLetter(char);
          soundFx.playLetterBlip();
        }
      }, playbackSpeedMs);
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
              Two-Way Intercom (Speech &rarr; ASL Avatar)
            </h2>
            <p className="panel-sub">
              Speak or type, and the signing avatar fingerspells it for a Deaf person to read
            </p>
          </div>
        </div>
      </div>

      {/* Real-time Fingerspelling Player Bar */}
      {activeWord && (
        <div className="stage-band text-white rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3 text-[13px] text-white/70">
            <span className="flex items-center gap-1.5 font-semibold text-[#ff9e7d]">
              <Hand className="w-4 h-4" aria-hidden="true" />
              Now fingerspelling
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
            aria-label={`Fingerspelling ${activeLettersRef.current.join('')}, letter ${currentCharIndex + 1} of ${activeLettersRef.current.length}`}
          >
            {activeLettersRef.current.map((char, idx) => {
              const isCurrent = currentCharIndex === idx;
              const isPassed = currentCharIndex > idx;
              return (
                <div
                  key={idx}
                  className={`font-display min-w-[40px] h-12 px-2 rounded-xl flex items-center justify-center font-bold text-xl transition-all duration-200 ${
                    char === ' '
                      ? 'w-4 min-w-0 bg-transparent text-white/30'
                      : isCurrent
                      ? 'bg-[#ff5b2e] text-white shadow-[0_0_24px_rgba(255,91,46,0.55)] scale-110'
                      : isPassed
                      ? 'bg-white/12 text-white/85'
                      : 'bg-white/5 text-white/35'
                  }`}
                >
                  {char === ' ' ? '•' : char}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Real-signer clip for a phrase that has one */}
      {clip && (
        <div className="rounded-2xl border border-[#e4e7ec] bg-[#f7f8fa] p-3 sm:p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[13px] font-bold text-[#0d1321]">
              How a person signs "{clip.phrase}"
              <span className="font-normal text-[#5b6372]"> — the whole sign, not spelled</span>
            </div>
            <button
              onClick={() => setClip(null)}
              className="text-[12px] font-semibold text-[#5b6372] hover:text-[#0d1321] px-2 py-1 rounded-lg hover:bg-white cursor-pointer"
              aria-label="Close the signing clip"
            >
              Close
            </button>
          </div>
          <div className="relative w-full max-w-md aspect-video rounded-xl overflow-hidden bg-[#0d1321]">
            <iframe
              key={clip.youtubeId}
              className="absolute inset-0 w-full h-full"
              src={`https://www.youtube-nocookie.com/embed/${clip.youtubeId}?autoplay=1&mute=1&loop=1&playlist=${clip.youtubeId}&rel=0&playsinline=1&cc_load_policy=0`}
              title={`ASL sign for ${clip.phrase}, signed by Dr. Bill Vicars`}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          </div>
          <p className="text-[12px] text-[#5b6372]">
            {clip.how} Signed by Dr. Bill Vicars, ASL University (Lifeprint.com).
          </p>
        </div>
      )}

      {/* Voice & Text Input Box */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[240px]">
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
            title={isListening ? 'Stop listening' : 'Dictate: talk into the microphone to type'}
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

        {/* Playback speed slider & preset quick phrases */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2" role="group" aria-labelledby="intercom-speed-label">
            <span id="intercom-speed-label" className="text-[13px] text-[#5b6372] font-semibold">
              Speed
            </span>
            <div className="flex p-1 rounded-xl bg-[#eef0f3]">
              {[800, 1200, 1800, 2400].map((speed) => (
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

          <span className="text-[13px] text-[#5b6372]">Tap a quick reply to fingerspell it:</span>
        </div>

        {/* Quick phrases pills */}
        <div className="flex flex-wrap gap-1.5 pt-1">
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

      {/* Conversation History Stream */}
      <div className="space-y-2 border-t border-slate-100 pt-4">
        <h3 className="font-display text-[15px] font-bold text-[#0d1321]">Recent Intercom Dialogue</h3>
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {messages.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#f6f7f9] border border-[#eef0f3] hover:bg-[#eef0f3] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-xl bg-[#0d1321] text-white flex items-center justify-center font-bold text-[11px] shrink-0"
                  aria-hidden="true"
                >
                  ASL
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-bold text-[#0d1321] truncate">{m.text}</div>
                  <div className="text-[12px] text-[#5b6372]">{m.timestamp}</div>
                </div>
              </div>
              <button
                onClick={() => startFingerspellSequence(m.text)}
                className="h-10 px-3 rounded-xl text-[13px] font-semibold bg-white border border-[#d9dde3] hover:border-[#ff9e7d] hover:text-[#c2361a] text-[#0d1321] transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                aria-label={`Replay ${m.text} on the avatar`}
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Replay
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
