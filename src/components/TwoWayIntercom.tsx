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

interface TwoWayIntercomProps {
  onFingerspellLetter: (letter: string) => void;
}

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
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Two-Way Intercom (Speech &rarr; 3D ASL Sign)
            </h2>
            <p className="text-xs text-slate-500">
              Speak or type to fingerspell words directly on the 3D Hand for a deaf individual
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            3D Sync Active
          </span>
        </div>
      </div>

      {/* Real-time Fingerspelling Player Bar */}
      {activeWord && (
        <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5 font-semibold text-sky-400">
              <Hand className="w-4 h-4" />
              Now Fingerspelling in 3D:
            </span>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {playbackSpeedMs}ms per letter
              </span>
              <button
                onClick={restartCurrentWord}
                className="hover:text-white transition-colors"
                title="Replay from start"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={togglePlaybackPause}
                className="hover:text-white transition-colors"
                title={isPlaying ? 'Pause' : 'Resume'}
              >
                {isPlaying ? <Pause className="w-4 h-4 text-amber-400" /> : <Play className="w-4 h-4 text-emerald-400" />}
              </button>
            </div>
          </div>

          {/* Letter by Letter Progress Display */}
          <div className="flex flex-wrap gap-1.5 items-center">
            {activeLettersRef.current.map((char, idx) => {
              const isCurrent = currentCharIndex === idx;
              const isPassed = currentCharIndex > idx;
              return (
                <div
                  key={idx}
                  className={`min-w-[32px] h-9 px-2 rounded-xl flex items-center justify-center font-bold text-sm transition-all duration-150 ${
                    char === ' '
                      ? 'w-4 bg-slate-800/40 text-slate-500'
                      : isCurrent
                      ? 'bg-sky-500 text-white shadow-lg scale-110 ring-2 ring-sky-300'
                      : isPassed
                      ? 'bg-slate-800 text-slate-400'
                      : 'bg-slate-800/60 text-slate-500'
                  }`}
                >
                  {char === ' ' ? '•' : char}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Voice & Text Input Box */}
      <div className="space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSendAndPlay();
              }}
              placeholder="Type a sentence or click the microphone to speak..."
              className="w-full pl-4 pr-12 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-sky-500 font-medium placeholder-slate-400 uppercase tracking-wide"
            />
            {inputText && (
              <button
                onClick={() => setInputText('')}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 text-xs font-semibold"
              >
                Clear
              </button>
            )}
          </div>

          {/* Microphone button */}
          <button
            onClick={toggleListening}
            className={`px-4 py-3 rounded-2xl font-semibold text-sm flex items-center gap-2 transition-all shrink-0 cursor-pointer ${
              isListening
                ? 'bg-rose-500 text-white shadow-md animate-pulse ring-2 ring-rose-300'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
            }`}
            title={isListening ? 'Stop listening' : 'Speak into microphone'}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span className="hidden sm:inline">{isListening ? 'Listening...' : 'Speak'}</span>
          </button>

          {/* Send and Sign in 3D Button */}
          <button
            onClick={() => handleSendAndPlay()}
            disabled={!inputText.trim()}
            className="px-5 py-3 rounded-2xl font-bold text-sm bg-sky-600 hover:bg-sky-700 disabled:opacity-40 disabled:hover:bg-sky-600 text-white flex items-center gap-2 shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            <span>Sign in 3D</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Playback speed slider & preset quick phrases */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Speed:</span>
            {[800, 1200, 1800, 2400].map((speed) => (
              <button
                key={speed}
                onClick={() => setPlaybackSpeedMs(speed)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  playbackSpeedMs === speed
                    ? 'bg-sky-100 text-sky-800 border border-sky-300'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {speed === 800 ? 'Fast' : speed === 1200 ? 'Normal' : speed === 1800 ? 'Relaxed' : 'Slow'}
              </button>
            ))}
          </div>

          <span className="text-xs text-slate-400">
            Click a quick reply below to immediately fingerspell it:
          </span>
        </div>

        {/* Quick phrases pills */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              onClick={() => handleSendAndPlay(phrase)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-200 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              {phrase}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation History Stream */}
      <div className="space-y-2 border-t border-slate-100 pt-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Recent Intercom Dialogue
        </h3>
        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
          {messages.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100 hover:bg-slate-100/70 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold text-xs">
                  ASL
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-800">{m.text}</div>
                  <div className="text-[10px] text-slate-400">{m.timestamp}</div>
                </div>
              </div>
              <button
                onClick={() => startFingerspellSequence(m.text)}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white border border-slate-200 hover:border-sky-300 hover:text-sky-700 text-slate-600 transition-colors flex items-center gap-1.5 shadow-2xs"
              >
                <Play className="w-3.5 h-3.5" />
                Replay 3D
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
