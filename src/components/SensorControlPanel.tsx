import React, { useState, useEffect, useRef } from 'react';
import { SensorReading, FingerKey, ASLRule } from '../types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { getAllActiveRules, subscribeToRulesChange, zoneName, STRAIGHT_MAX, BENT_MIN } from '../utils/aslRules.ts';
import { Play, Pause, RotateCcw, Sparkles } from 'lucide-react';

interface SensorControlPanelProps {
  sensors: SensorReading;
  onChange: (sensors: SensorReading) => void;
  detectedLetter: string | null;
  onEmitLetter?: (letter: string) => void;
}

export const SensorControlPanel: React.FC<SensorControlPanelProps> = ({
  sensors,
  onChange,
  detectedLetter,
  onEmitLetter,
}) => {
  const [isPlayingSequence, setIsPlayingSequence] = useState(false);
  const [sequenceText, setSequenceText] = useState('HELLO');
  const [sequenceIndex, setSequenceIndex] = useState(0);
  const [streamDelayMs, setStreamDelayMs] = useState(2500); // matching delay(2500) from Arduino code
  const [activeRules, setActiveRules] = useState<ASLRule[]>(getAllActiveRules());
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const sequenceIndexRef = useRef<number>(0);

  useEffect(() => {
    setActiveRules(getAllActiveRules());
    const unsub = subscribeToRulesChange(() => {
      setActiveRules(getAllActiveRules());
    });
    return unsub;
  }, []);

  const fingerSliders: {
    key: FingerKey;
    pin: string;
    label: string;
    variable: string;
    description: string;
  }[] = [
    { key: 'a', pin: 'A0', label: 'Thumb', variable: 'a', description: 'Thumb flex sensor' },
    { key: 'c', pin: 'A1', label: 'Index', variable: 'c', description: 'Index flex sensor' },
    { key: 'd', pin: 'A2', label: 'Middle', variable: 'd', description: 'Middle flex sensor' },
    { key: 'b', pin: 'A3', label: 'Ring', variable: 'b', description: 'Ring flex sensor' },
    { key: 'e', pin: 'A4', label: 'Little / Pinky', variable: 'e', description: 'Pinky flex sensor' },
  ];

  const handleSliderChange = (key: FingerKey, value: number) => {
    onChange({
      ...sensors,
      [key]: value,
    });
  };

  const applyRulePreset = (ruleLetter: string) => {
    const rule = activeRules.find((r) => r.letter.toLowerCase() === ruleLetter.toLowerCase());
    if (rule) {
      if (onEmitLetter) {
        onEmitLetter(rule.letter);
      } else {
        onChange(rule.sampleSensors);
      }
    }
  };

  const resetSensors = () => {
    onChange({ a: 850, c: 950, d: 950, b: 950, e: 950 });
  };

  // Automated sequence playback
  useEffect(() => {
    if (!isPlayingSequence) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    const cleanChars = sequenceText
      .toLowerCase()
      .replace(/[^a-z]/g, '')
      .split('');

    if (cleanChars.length === 0) {
      setIsPlayingSequence(false);
      return;
    }

    timerRef.current = setInterval(() => {
      const nextIdx = (sequenceIndexRef.current + 1) % cleanChars.length;
      sequenceIndexRef.current = nextIdx;
      setSequenceIndex(nextIdx);

      const char = cleanChars[nextIdx];
      const matchedRule = activeRules.find((r) => r.letter === char);
      if (matchedRule) {
        if (onEmitLetter) {
          onEmitLetter(matchedRule.letter);
        } else {
          onChange(matchedRule.sampleSensors);
        }
      }
    }, streamDelayMs);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isPlayingSequence, sequenceText, streamDelayMs, onChange, onEmitLetter, activeRules]);

  const togglePlayback = () => {
    if (!isPlayingSequence) {
      const cleanChars = sequenceText
        .toLowerCase()
        .replace(/[^a-z]/g, '')
        .split('');
      if (cleanChars.length > 0) {
        sequenceIndexRef.current = 0;
        setSequenceIndex(0);
        const firstChar = cleanChars[0];
        const matched = activeRules.find((r) => r.letter === firstChar);
        if (matched) {
          if (onEmitLetter) {
            onEmitLetter(matched.letter);
          } else {
            onChange(matched.sampleSensors);
          }
        }
      }
      setIsPlayingSequence(true);
    } else {
      setIsPlayingSequence(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">Analog Flex Sensor Inputs</h2>
          <p className="text-xs text-slate-500">
            Simulate 10-bit ADC values (0–1023) or monitor live Arduino hardware
          </p>
        </div>
        <button
          onClick={resetSensors}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Defaults
        </button>
      </div>

      {/* 5 Finger Sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {fingerSliders.map((f) => {
          const val = sensors[f.key];
          const zone = zoneName(val);
          return (
            <div key={f.key} className="flex flex-col gap-1.5 p-3 rounded-xl bg-slate-50/70 border border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">{f.label}</span>
                <span className="text-[11px] font-mono font-medium px-1.5 py-0.5 rounded bg-signal-100 text-signal-800">
                  {f.pin}
                </span>
              </div>

              <div className="flex items-baseline justify-between">
                <AnimatedNumber value={val} duration={220} className="text-lg font-bold font-mono text-slate-900" />
                <span
                  className={`text-[10px] font-semibold uppercase ${
                    zone === 'Bent' ? 'text-amber-600' : zone === 'Curved' ? 'text-signal-600' : 'text-emerald-600'
                  }`}
                >
                  {zone === 'Bent' ? `Bent (>${BENT_MIN})` : zone === 'Curved' ? 'Curved' : `Straight (<${STRAIGHT_MAX})`}
                </span>
              </div>

              <div className="relative flex items-center">
                <input
                  type="range"
                  min="500"
                  max="1023"
                  value={val}
                  onChange={(e) => handleSliderChange(f.key, parseInt(e.target.value, 10))}
                  className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-signal-600 focus:outline-hidden"
                />
                {/* Zone markers: straight | curved | bent */}
                {[STRAIGHT_MAX, BENT_MIN].map((t) => (
                  <div
                    key={t}
                    className="absolute pointer-events-none top-0 bottom-0 w-0.5 bg-amber-500/70"
                    style={{ left: `${((t - 500) / (1023 - 500)) * 100}%` }}
                    title={`${t} zone boundary`}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* ASL Letter & Custom Pose Presets */}
      <div>
        <div className="flex justify-between items-center mb-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Quick ASL Pose Presets ({activeRules.length} Available)
          </label>
          <span className="text-[11px] text-slate-400">Click any sign to load pose</span>
        </div>
        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
          {activeRules.map((rule) => {
            const isCurrent = detectedLetter?.toLowerCase() === rule.letter.toLowerCase();
            return (
              <button
                key={rule.letter}
                onClick={() => applyRulePreset(rule.letter)}
                className={`py-1.5 px-2.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                  isCurrent
                    ? 'bg-signal-600 text-white shadow-xs scale-105 ring-2 ring-signal-300'
                    : rule.isCustom
                    ? 'bg-ink-50 text-ink-700 border border-ink-200 hover:bg-ink-100'
                    : 'bg-slate-100 text-slate-700 hover:bg-signal-50 hover:text-signal-700 border border-slate-200/80'
                }`}
                title={`${rule.title || rule.letter.toUpperCase()}: ${rule.description}`}
              >
                {rule.letter.toUpperCase()}
                {rule.isCustom && <span className="ml-1 text-[9px] text-ink-500">★</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Auto Speller / Word Streamer */}
      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex-1 w-full sm:w-auto">
          <div className="text-xs font-semibold text-slate-700 mb-1">
            Loop Streamer (delay {streamDelayMs}ms)
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={sequenceText}
              onChange={(e) => setSequenceText(e.target.value.toUpperCase())}
              placeholder="e.g. HELLO"
              maxLength={20}
              className="w-full sm:w-36 px-2.5 py-1 text-xs uppercase font-mono font-bold border border-slate-300 rounded-lg bg-white text-slate-800 focus:ring-1 focus:ring-signal-500"
            />
            <select
              value={streamDelayMs}
              onChange={(e) => setStreamDelayMs(Number(e.target.value))}
              className="px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
            >
              <option value="2500">2.5s (Arduino loop)</option>
              <option value="1500">1.5s (Fast)</option>
              <option value="3500">3.5s (Slow)</option>
            </select>
          </div>
        </div>

        <button
          onClick={togglePlayback}
          className={`w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            isPlayingSequence
              ? 'bg-amber-600 text-white hover:bg-amber-700'
              : 'bg-signal-600 text-white hover:bg-signal-700'
          }`}
        >
          {isPlayingSequence ? (
            <>
              <Pause className="w-3.5 h-3.5" />
              Stop Stream
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" />
              Simulate Stream
            </>
          )}
        </button>
      </div>
    </div>
  );
};
