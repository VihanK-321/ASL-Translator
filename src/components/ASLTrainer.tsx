import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Trophy,
  Award,
  Zap,
  Target,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Sparkles,
  ArrowRight,
  HelpCircle,
  Layers,
  Flame,
  Star,
  Shuffle,
  Lightbulb,
  Info,
  Clock,
  Timer,
  Play,
  Pause,
  Heart,
  Eye,
  EyeOff,
  Medal,
  TrendingUp,
  BarChart2,
  Activity,
} from 'lucide-react';
import { ASL_RULES, DETECTABLE_LETTERS } from '../utils/aslRules.ts';
import { SensorReading, TrainingSession } from '../types.ts';
import { soundFx } from '../utils/soundEffects.ts';
import { ASLHandShapeGraphic } from './ASLHandShapeGraphic.tsx';
import { getTechniqueTip } from '../utils/aslTechniqueTips.ts';
import { TrainingProgressWidget } from './TrainingProgressWidget.tsx';
import { ASLLeaderboard } from './ASLLeaderboard.tsx';

interface ASLTrainerProps {
  currentDetectedLetter: string | null;
  sensors: SensorReading;
  onSetSensorsToSample: (sensors: SensorReading) => void;
  onEmitLetter: (letter: string) => void;
  onSelectStudyLetter?: (letter: string) => void;
}

const DEFAULT_SAMPLE_SESSIONS: TrainingSession[] = [
  {
    id: 'sample-1',
    date: '10:00 AM',
    timestamp: Date.now() - 3600000 * 4,
    mode: 'timed',
    modeLabel: '10-Letter Sprint',
    totalAttempts: 10,
    successfulAttempts: 5,
    accuracy: 50,
    avgReactionTime: 3.82,
    bestStreak: 2,
    finalScore: 540,
  },
  {
    id: 'sample-2',
    date: '10:15 AM',
    timestamp: Date.now() - 3600000 * 3,
    mode: 'timed',
    modeLabel: '10-Letter Sprint',
    totalAttempts: 10,
    successfulAttempts: 6,
    accuracy: 60,
    avgReactionTime: 3.15,
    bestStreak: 3,
    finalScore: 780,
  },
  {
    id: 'sample-3',
    date: '10:30 AM',
    timestamp: Date.now() - 3600000 * 2,
    mode: 'timed',
    modeLabel: '3 Strikes Survival',
    totalAttempts: 12,
    successfulAttempts: 9,
    accuracy: 75,
    avgReactionTime: 2.45,
    bestStreak: 5,
    finalScore: 1250,
  },
  {
    id: 'sample-4',
    date: '10:45 AM',
    timestamp: Date.now() - 3600000 * 1,
    mode: 'timed',
    modeLabel: '10-Letter Sprint',
    totalAttempts: 10,
    successfulAttempts: 8,
    accuracy: 80,
    avgReactionTime: 1.95,
    bestStreak: 6,
    finalScore: 1520,
  },
  {
    id: 'sample-5',
    date: '11:00 AM',
    timestamp: Date.now() - 1800000,
    mode: 'timed',
    modeLabel: '10-Letter Sprint',
    totalAttempts: 10,
    successfulAttempts: 9,
    accuracy: 90,
    avgReactionTime: 1.48,
    bestStreak: 8,
    finalScore: 1980,
  },
];

const WORD_CHALLENGES = [
  { word: 'CAT', level: 'Beginner' },
  { word: 'SUN', level: 'Beginner' },
  { word: 'JOY', level: 'Beginner' },
  { word: 'WATER', level: 'Intermediate' },
  { word: 'APPLE', level: 'Intermediate' },
  { word: 'PEACE', level: 'Intermediate' },
  { word: 'ARDUINO', level: 'Advanced' },
  { word: 'GLOVE', level: 'Advanced' },
  { word: 'ROBOT', level: 'Advanced' },
];

export const ASLTrainer: React.FC<ASLTrainerProps> = ({
  currentDetectedLetter,
  sensors,
  onSetSensorsToSample,
  onEmitLetter,
  onSelectStudyLetter,
}) => {
  const [trainerMode, setTrainerMode] = useState<
    'cards' | 'timed' | 'speed' | 'words' | 'analytics' | 'leaderboard'
  >('timed');

  // Training Sessions History (Persistent for Recharts visualization)
  const [trainingSessions, setTrainingSessions] = useState<TrainingSession[]>(() => {
    try {
      const saved = localStorage.getItem('asl_training_sessions');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_SAMPLE_SESSIONS;
  });

  const [showEmbeddedChart, setShowEmbeddedChart] = useState(true);

  // Flashcards state
  const [selectedCardLetter, setSelectedCardLetter] = useState('A');
  const [masteredLetters, setMasteredLetters] = useState<Set<string>>(new Set(['A']));

  // ==========================================
  // TIMED CHALLENGE STATE (5-SECOND LIMIT)
  // ==========================================
  const [timedTargetLetter, setTimedTargetLetter] = useState('A');
  const [timedScore, setTimedScore] = useState(0);
  const [timedHighScore, setTimedHighScore] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('asl_timed_challenge_highscore');
      return saved ? parseInt(saved, 10) : 0;
    } catch {
      return 0;
    }
  });
  const [timedStreak, setTimedStreak] = useState(0);
  const [timedBestStreak, setTimedBestStreak] = useState(0);
  const [timedMsLeft, setTimedMsLeft] = useState(5000); // 5000 ms = 5.0 seconds
  const [timedGameActive, setTimedGameActive] = useState(false);
  const [timedRoundFeedback, setTimedRoundFeedback] = useState<'hit' | 'miss' | null>(null);
  const [lastEarnedPoints, setLastEarnedPoints] = useState<number | null>(null);
  const [showHintInTimed, setShowHintInTimed] = useState(true);
  const [timedGameType, setTimedGameType] = useState<'sprint' | 'survival' | 'endless'>('sprint');
  const [timedRoundCount, setTimedRoundCount] = useState(1);
  const [timedStrikes, setTimedStrikes] = useState(0);
  const [timedGameOver, setTimedGameOver] = useState(false);
  const [timedHistory, setTimedHistory] = useState<
    Array<{ letter: string; success: boolean; timeTaken: number; points: number }>
  >([]);

  const timedTimerRef = useRef<NodeJS.Timeout | null>(null);
  const roundStartTimeRef = useRef<number>(0);
  const timedFeedbackTimerRef = useRef<NodeJS.Timeout | null>(null);


  // Speed challenge state (Classic 12s)
  const [speedTargetLetter, setSpeedTargetLetter] = useState('A');
  const [speedScore, setSpeedScore] = useState(0);
  const [speedStreak, setSpeedStreak] = useState(0);
  const [speedBestStreak, setSpeedBestStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(12);
  const [speedGameActive, setSpeedGameActive] = useState(false);
  const [speedRoundFeedback, setSpeedRoundFeedback] = useState<'hit' | 'miss' | null>(null);
  const speedTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Word practice state
  const [activeWordIndex, setActiveWordIndex] = useState(0);
  const [charInWordIndex, setCharInWordIndex] = useState(0);
  const [completedWordsCount, setCompletedWordsCount] = useState(0);

  const currentChallenge = WORD_CHALLENGES[activeWordIndex];

  // Helper to pick a random letter
  const getRandomLetter = (exclude?: string): string => {
    // Only letters the glove can tell apart, so every round is possible with a real glove.
    const letters = DETECTABLE_LETTERS.map((l) => l.toUpperCase());
    const pool = exclude ? letters.filter((l) => l !== exclude) : letters;
    return pool[Math.floor(Math.random() * pool.length)];
  };

  // ----------------------------------------------------
  // FLASHCARDS MATCHING
  // ----------------------------------------------------
  useEffect(() => {
    if (trainerMode === 'cards') {
      if (
        currentDetectedLetter &&
        currentDetectedLetter.toUpperCase() === selectedCardLetter.toUpperCase()
      ) {
        if (!masteredLetters.has(selectedCardLetter)) {
          setMasteredLetters((prev) => new Set([...prev, selectedCardLetter]));
          soundFx.playSuccessChime();
        }
      }
    }
  }, [currentDetectedLetter, selectedCardLetter, trainerMode, masteredLetters]);

  // ----------------------------------------------------
  // TRAINING SESSIONS PERSISTENCE & HISTORY LOGGING
  // ----------------------------------------------------
  const recordSessionToHistory = useCallback(
    (
      history: Array<{ letter: string; success: boolean; timeTaken: number; points: number }>,
      score: number,
      gameType: 'sprint' | 'survival' | 'endless'
    ) => {
      if (!history || history.length === 0) return;
      const successes = history.filter((h) => h.success).length;
      const total = history.length;
      const accuracy = Math.round((successes / total) * 100);
      const successfulItems = history.filter((h) => h.success);
      const avgReactionTime =
        successfulItems.length > 0
          ? Number(
              (
                successfulItems.reduce((acc, h) => acc + h.timeTaken, 0) / successfulItems.length
              ).toFixed(2)
            )
          : 5.0;

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const modeLabel =
        gameType === 'sprint'
          ? '10-Letter Sprint'
          : gameType === 'survival'
          ? '3 Strikes Survival'
          : 'Endless Reflex';

      const newSession: TrainingSession = {
        id: `sess-${Date.now()}`,
        date: timeStr,
        timestamp: Date.now(),
        mode: 'timed',
        modeLabel,
        totalAttempts: total,
        successfulAttempts: successes,
        accuracy,
        avgReactionTime,
        bestStreak: timedStreak > timedBestStreak ? timedStreak : timedBestStreak,
        finalScore: score,
      };

      setTrainingSessions((prev) => {
        const updated = [...prev, newSession];
        try {
          localStorage.setItem('asl_training_sessions', JSON.stringify(updated));
        } catch {}
        return updated;
      });
    },
    [timedStreak, timedBestStreak]
  );

  const handleClearSessions = useCallback(() => {
    setTrainingSessions([]);
    try {
      localStorage.removeItem('asl_training_sessions');
    } catch {}
  }, []);

  const handleAddSampleSession = useCallback(() => {
    const sample: TrainingSession = {
      id: `sess-${Date.now()}`,
      date: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      timestamp: Date.now(),
      mode: 'timed',
      modeLabel: '10-Letter Sprint',
      totalAttempts: 10,
      successfulAttempts: Math.min(10, Math.floor(Math.random() * 3) + 8),
      accuracy: Math.min(100, 80 + Math.floor(Math.random() * 20)),
      avgReactionTime: Number((1.2 + Math.random() * 0.6).toFixed(2)),
      bestStreak: Math.floor(Math.random() * 4) + 6,
      finalScore: 1600 + Math.floor(Math.random() * 400),
    };
    setTrainingSessions((prev) => {
      const updated = [...prev, sample];
      try {
        localStorage.setItem('asl_training_sessions', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, []);

  // ----------------------------------------------------
  // TIMED CHALLENGE (5 SECONDS) COUNTDOWN & TIMEOUT
  // ----------------------------------------------------
  const handleTimedTimeout = useCallback(() => {
    if (timedTimerRef.current) {
      clearInterval(timedTimerRef.current);
      timedTimerRef.current = null;
    }
    soundFx.playMissSound();
    setTimedRoundFeedback('miss');
    setTimedStreak(0);
    setTimedMsLeft(0);

    const record = {
      letter: timedTargetLetter,
      success: false,
      timeTaken: 5.0,
      points: 0,
    };
    const nextHistory = [...timedHistory, record];
    setTimedHistory(nextHistory);

    let willEndGame = false;
    if (timedGameType === 'survival') {
      const nextStrikes = timedStrikes + 1;
      setTimedStrikes(nextStrikes);
      if (nextStrikes >= 3) {
        willEndGame = true;
      }
    } else if (timedGameType === 'sprint') {
      if (timedRoundCount >= 10) {
        willEndGame = true;
      }
    }

    if (willEndGame) {
      timedFeedbackTimerRef.current = setTimeout(() => {
        setTimedGameOver(true);
        setTimedGameActive(false);
        setTimedRoundFeedback(null);
        recordSessionToHistory(nextHistory, timedScore, timedGameType);
      }, 750);
    } else {
      timedFeedbackTimerRef.current = setTimeout(() => {
        setTimedRoundFeedback(null);
        setTimedRoundCount((r) => r + 1);
        const nextLetter = getRandomLetter(timedTargetLetter);
        setTimedTargetLetter(nextLetter);
        roundStartTimeRef.current = Date.now();
        setTimedMsLeft(5000);
      }, 750);
    }
  }, [
    timedTargetLetter,
    timedGameType,
    timedStrikes,
    timedRoundCount,
    timedHistory,
    timedScore,
    recordSessionToHistory,
  ]);

  useEffect(() => {
    if (trainerMode === 'timed' && timedGameActive && !timedGameOver && timedRoundFeedback === null) {
      timedTimerRef.current = setInterval(() => {
        const elapsed = Date.now() - roundStartTimeRef.current;
        const remaining = Math.max(0, 5000 - elapsed);
        setTimedMsLeft(remaining);

        if (remaining <= 0) {
          handleTimedTimeout();
        }
      }, 50);
    } else {
      if (timedTimerRef.current) {
        clearInterval(timedTimerRef.current);
        timedTimerRef.current = null;
      }
    }

    return () => {
      if (timedTimerRef.current) {
        clearInterval(timedTimerRef.current);
        timedTimerRef.current = null;
      }
    };
  }, [trainerMode, timedGameActive, timedGameOver, timedRoundFeedback, handleTimedTimeout]);

  // ----------------------------------------------------
  // TIMED CHALLENGE MATCHING (5s WINDOW)
  // ----------------------------------------------------
  useEffect(() => {
    if (
      trainerMode === 'timed' &&
      timedGameActive &&
      !timedGameOver &&
      timedRoundFeedback === null &&
      currentDetectedLetter
    ) {
      if (currentDetectedLetter.toUpperCase() === timedTargetLetter.toUpperCase()) {
        if (timedTimerRef.current) {
          clearInterval(timedTimerRef.current);
          timedTimerRef.current = null;
        }

        const elapsedMs = Math.min(5000, Math.max(80, Date.now() - roundStartTimeRef.current));
        const timeTaken = elapsedMs / 1000;
        const secondsRemaining = Math.max(0, (5000 - elapsedMs) / 1000);

        // Point calculation:
        // Base: 100 pts
        // Speed bonus: up to 100 pts proportional to remaining time
        // Streak bonus: +25 pts per streak
        // Blind bonus: +50 pts if reference hint is hidden
        const basePts = 100;
        const speedBonus = Math.round((secondsRemaining / 5.0) * 100);
        const streakBonus = timedStreak * 25;
        const blindBonus = !showHintInTimed ? 50 : 0;
        const totalPoints = basePts + speedBonus + streakBonus + blindBonus;

        soundFx.playSuccessChime();
        setTimedRoundFeedback('hit');
        setLastEarnedPoints(totalPoints);

        const nextScore = timedScore + totalPoints;
        setTimedScore(nextScore);
        if (nextScore > timedHighScore) {
          setTimedHighScore(nextScore);
          try {
            localStorage.setItem('asl_timed_challenge_highscore', String(nextScore));
          } catch {}
        }

        setTimedStreak((st) => {
          const next = st + 1;
          if (next > timedBestStreak) setTimedBestStreak(next);
          return next;
        });

        const record = {
          letter: timedTargetLetter,
          success: true,
          timeTaken: Number(timeTaken.toFixed(2)),
          points: totalPoints,
        };
        const nextHistory = [...timedHistory, record];
        setTimedHistory(nextHistory);

        let willEndGame = false;
        if (timedGameType === 'sprint' && timedRoundCount >= 10) {
          willEndGame = true;
        }

        if (willEndGame) {
          timedFeedbackTimerRef.current = setTimeout(() => {
            setTimedGameOver(true);
            setTimedGameActive(false);
            setTimedRoundFeedback(null);
            recordSessionToHistory(nextHistory, nextScore, timedGameType);
          }, 700);
        } else {
          timedFeedbackTimerRef.current = setTimeout(() => {
            setTimedRoundFeedback(null);
            setLastEarnedPoints(null);
            setTimedRoundCount((r) => r + 1);
            const nextLetter = getRandomLetter(timedTargetLetter);
            setTimedTargetLetter(nextLetter);
            roundStartTimeRef.current = Date.now();
            setTimedMsLeft(5000);
          }, 650);
        }
      }
    }
  }, [
    trainerMode,
    timedGameActive,
    timedGameOver,
    timedRoundFeedback,
    currentDetectedLetter,
    timedTargetLetter,
    timedStreak,
    timedHighScore,
    timedBestStreak,
    showHintInTimed,
    timedGameType,
    timedRoundCount,
    timedScore,
    timedHistory,
    recordSessionToHistory,
  ]);

  const startTimedGame = (type?: 'sprint' | 'survival' | 'endless') => {
    if (type) setTimedGameType(type);
    setTimedScore(0);
    setTimedStreak(0);
    setTimedStrikes(0);
    setTimedRoundCount(1);
    setTimedGameOver(false);
    setTimedHistory([]);
    setTimedRoundFeedback(null);
    setLastEarnedPoints(null);
    const initialLetter = getRandomLetter();
    setTimedTargetLetter(initialLetter);
    setTimedMsLeft(5000);
    roundStartTimeRef.current = Date.now();
    setTimedGameActive(true);
    soundFx.playLetterBlip();
  };

  const stopTimedGame = () => {
    if (timedGameActive && timedHistory.length >= 2) {
      recordSessionToHistory(timedHistory, timedScore, timedGameType);
    }
    setTimedGameActive(false);
    if (timedTimerRef.current) clearInterval(timedTimerRef.current);
    if (timedFeedbackTimerRef.current) clearTimeout(timedFeedbackTimerRef.current);
  };

  const autoSimulateTimedLetter = () => {
    const rule = ASL_RULES.find((r) => r.letter.toLowerCase() === timedTargetLetter.toLowerCase());
    if (rule) {
      onSetSensorsToSample(rule.sampleSensors);
      onEmitLetter(rule.letter);
      soundFx.playLetterBlip();
    }
  };

  // ----------------------------------------------------
  // SPEED CHALLENGE (CLASSIC)
  // ----------------------------------------------------
  useEffect(() => {
    if (trainerMode === 'speed' && speedGameActive) {
      if (
        currentDetectedLetter &&
        currentDetectedLetter.toUpperCase() === speedTargetLetter.toUpperCase()
      ) {
        soundFx.playSuccessChime();
        setSpeedRoundFeedback('hit');
        setSpeedScore((s) => s + 100 + speedStreak * 20);
        setSpeedStreak((str) => {
          const next = str + 1;
          if (next > speedBestStreak) setSpeedBestStreak(next);
          return next;
        });

        setTimeout(() => {
          setSpeedRoundFeedback(null);
          setSpeedTargetLetter(getRandomLetter(speedTargetLetter));
          setTimeLeft(12);
        }, 400);
      }
    }
  }, [currentDetectedLetter, speedTargetLetter, trainerMode, speedGameActive, speedStreak, speedBestStreak]);

  useEffect(() => {
    if (trainerMode === 'speed' && speedGameActive) {
      speedTimerRef.current = setInterval(() => {
        setTimeLeft((t) => {
          if (t <= 1) {
            setSpeedStreak(0);
            setSpeedRoundFeedback('miss');
            setTimeout(() => {
              setSpeedRoundFeedback(null);
              setSpeedTargetLetter(getRandomLetter(speedTargetLetter));
              setTimeLeft(12);
            }, 500);
            return 12;
          }
          return t - 1;
        });
      }, 1000);
    } else {
      if (speedTimerRef.current) {
        clearInterval(speedTimerRef.current);
        speedTimerRef.current = null;
      }
    }

    return () => {
      if (speedTimerRef.current) clearInterval(speedTimerRef.current);
    };
  }, [trainerMode, speedGameActive, speedTargetLetter]);

  const startSpeedGame = () => {
    setSpeedScore(0);
    setSpeedStreak(0);
    setTimeLeft(12);
    setSpeedTargetLetter(getRandomLetter());
    setSpeedGameActive(true);
    soundFx.playLetterBlip();
  };

  const stopSpeedGame = () => {
    setSpeedGameActive(false);
  };

  // ----------------------------------------------------
  // WORD SPELLING MATCHING
  // ----------------------------------------------------
  useEffect(() => {
    if (trainerMode === 'words') {
      const targetChar = currentChallenge.word[charInWordIndex];
      if (
        currentDetectedLetter &&
        currentDetectedLetter.toUpperCase() === targetChar.toUpperCase()
      ) {
        soundFx.playLetterBlip();
        const nextCharIdx = charInWordIndex + 1;
        if (nextCharIdx >= currentChallenge.word.length) {
          soundFx.playSuccessChime();
          setCompletedWordsCount((c) => c + 1);
          setCharInWordIndex(0);
          setActiveWordIndex((w) => (w + 1) % WORD_CHALLENGES.length);
        } else {
          setCharInWordIndex(nextCharIdx);
        }
      }
    }
  }, [currentDetectedLetter, currentChallenge, charInWordIndex, trainerMode]);

  // Synchronize active study letter with the 3D visualizer
  useEffect(() => {
    if (!onSelectStudyLetter) return;
    if (trainerMode === 'cards') {
      onSelectStudyLetter(selectedCardLetter);
    } else if (trainerMode === 'timed') {
      onSelectStudyLetter(timedTargetLetter);
    } else if (trainerMode === 'speed') {
      onSelectStudyLetter(speedTargetLetter);
    } else if (trainerMode === 'words' && currentChallenge) {
      const char = currentChallenge.word[charInWordIndex];
      if (char) onSelectStudyLetter(char);
    }
  }, [
    trainerMode,
    selectedCardLetter,
    timedTargetLetter,
    speedTargetLetter,
    charInWordIndex,
    currentChallenge,
    onSelectStudyLetter,
  ]);

  const activeRule = ASL_RULES.find(
    (r) => r.letter.toLowerCase() === selectedCardLetter.toLowerCase()
  );
  const techniqueTip = getTechniqueTip(selectedCardLetter);

  const applyCardPreset = () => {
    if (activeRule) {
      onSetSensorsToSample(activeRule.sampleSensors);
      onEmitLetter(activeRule.letter);
      soundFx.playLetterBlip();
    }
  };

  const lettersList = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

  // Calculations for Timed Challenge Gauge
  const timedSecondsRemaining = (timedMsLeft / 1000).toFixed(1);
  const timedProgressPercent = Math.max(0, Math.min(100, (timedMsLeft / 5000) * 100));

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-6">
      {/* Top Header & Mode Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-signal-100 text-signal-700 flex items-center justify-center">
            <Trophy className="w-5 h-5 text-signal-600" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Interactive ASL Learning &amp; Trainer Studio
            </h2>
            <p className="text-xs text-slate-500">
              Practice fingerspelling accuracy, test your speed, and master sign vocabulary
            </p>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="flex items-center p-1 bg-slate-100 rounded-2xl overflow-x-auto max-w-full">
          <button
            onClick={() => setTrainerMode('cards')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              trainerMode === 'cards'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Alphabet Flashcards
          </button>
          <button
            onClick={() => setTrainerMode('timed')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              trainerMode === 'timed'
                ? 'bg-signal-500 text-white shadow-xs'
                : 'text-signal-700 hover:text-signal-900 hover:bg-signal-100/60'
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
            <span>Timed Challenge (5s)</span>
          </button>
          <button
            onClick={() => setTrainerMode('speed')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              trainerMode === 'speed'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Speed Challenge
          </button>
          <button
            onClick={() => setTrainerMode('words')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              trainerMode === 'words'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Word Spelling
          </button>
          <button
            onClick={() => setTrainerMode('analytics')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              trainerMode === 'analytics'
                ? 'bg-ink-600 text-white shadow-xs'
                : 'text-ink-700 hover:text-ink-900 hover:bg-ink-100/60'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Reflex Analytics</span>
          </button>
          <button
            onClick={() => setTrainerMode('leaderboard')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              trainerMode === 'leaderboard'
                ? 'bg-signal-500 text-white shadow-xs'
                : 'text-signal-700 hover:text-signal-900 hover:bg-signal-100/60'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Leaderboard</span>
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MODE 1: ALPHABET FLASHCARDS */}
      {/* ========================================================= */}
      {trainerMode === 'cards' && (
        <div className="space-y-4">
          {/* Alphabet Grid */}
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
              <h3
                className="font-semibold uppercase tracking-wider text-[11px] text-slate-400"
                data-jump-label="Alphabet flashcards"
              >
                Choose a letter to study:
              </h3>
              <span className="font-medium text-emerald-600">
                Mastered: {masteredLetters.size} / 26
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {lettersList.map((char) => {
                const isSelected = selectedCardLetter === char;
                const isMastered = masteredLetters.has(char);
                return (
                  <button
                    key={char}
                    onClick={() => setSelectedCardLetter(char)}
                    className={`min-w-[34px] h-9 rounded-xl font-bold text-xs flex items-center justify-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-signal-600 text-white shadow-md scale-105 ring-2 ring-signal-300'
                        : isMastered
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                    }`}
                  >
                    {char}
                    {isMastered && <span className="text-[9px] text-emerald-500 ml-0.5">✓</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Flashcard Detail & Match Test */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 p-5 bg-radial from-slate-50 to-slate-100/70 rounded-3xl border border-slate-200">
            {/* Left Big Sign Display */}
            <div className="md:col-span-4 flex flex-col items-center justify-center p-6 bg-white rounded-2xl border border-slate-200 shadow-xs text-center">
              <div className="mb-2">
                <ASLHandShapeGraphic letter={selectedCardLetter} size={110} />
              </div>
              <div className="text-sm font-bold text-slate-800">
                ASL Letter "{selectedCardLetter}"
              </div>
              <div className="text-xs text-slate-500 mt-1 max-w-[200px]">
                {activeRule?.description || 'ASL Sign'}
              </div>

              <button
                onClick={applyCardPreset}
                className="mt-4 px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-colors cursor-pointer"
              >
                Auto-Simulate Pose
              </button>
            </div>

            {/* Right Instructions & Live Sensor Match Status */}
            <div className="md:col-span-8 flex flex-col justify-between space-y-4">
              {/* Technique Tip Card for currently selected letter */}
              <div className="bg-white rounded-2xl border border-signal-200/90 p-4 shadow-xs space-y-3 bg-gradient-to-br from-signal-50/40 via-white to-signal-50/25">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-signal-100/80 pb-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-signal-100 text-signal-700 flex items-center justify-center shadow-xs">
                      <Lightbulb className="w-4 h-4 text-signal-600" />
                    </div>
                    <div>
                      <div className="text-xs font-black uppercase tracking-wider text-signal-800 flex items-center gap-1.5">
                        Technique Tip
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-signal-200/70 text-signal-900 normal-case">
                          Letter "{selectedCardLetter}"
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 mt-0.5">
                        {techniqueTip.title}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-medium px-2.5 py-1 rounded-lg bg-white text-slate-600 border border-slate-200 shadow-2xs">
                      🧭 {techniqueTip.palmOrientation}
                    </span>
                    {masteredLetters.has(selectedCardLetter) && (
                      <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Mastered
                      </span>
                    )}
                  </div>
                </div>

                {/* Hand Posture Brief Summary */}
                <div className="p-2.5 bg-white/90 rounded-xl border border-signal-100/90 text-xs text-slate-800 leading-relaxed font-medium">
                  {techniqueTip.posture}
                </div>

                {/* Step-by-Step Physical Finger Guidance */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-signal-500"></span>
                    <span>Physical Finger Placement:</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {techniqueTip.steps.map((step, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 bg-signal-50/40 rounded-xl border border-signal-100/80 text-xs text-slate-700 flex flex-col justify-start"
                      >
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="w-4 h-4 rounded-full bg-signal-500 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="text-[10px] font-bold uppercase text-signal-800 tracking-wider">
                            Step {idx + 1}
                          </span>
                        </div>
                        <div className="leading-snug text-[11px] text-slate-600">{step}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5-Finger Placement Breakdown */}
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">
                    Finger-by-Finger Breakdown
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                    {Object.entries(techniqueTip.fingerSummary).map(([finger, desc]) => (
                      <div
                        key={finger}
                        className="p-1.5 rounded-xl bg-white border border-slate-200/90 text-center shadow-2xs"
                      >
                        <div className="text-[10px] font-bold text-slate-500 capitalize">
                          {finger}
                        </div>
                        <div
                          className="text-[10px] font-medium text-slate-800 mt-0.5 leading-tight line-clamp-2"
                          title={desc}
                        >
                          {desc}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Contrast / Common Pitfall Note */}
                {techniqueTip.contrastTip && (
                  <div className="flex items-start gap-2 p-2 bg-signal-100/60 rounded-xl border border-signal-200/70 text-xs text-signal-950">
                    <Info className="w-4 h-4 text-signal-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-signal-900">Technique Key: </span>
                      <span className="text-signal-800 text-[11px] leading-relaxed">
                        {techniqueTip.contrastTip}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Hardware Condition & Live Sensor Match Status */}
              <div className="bg-white p-3 rounded-2xl border border-slate-200 text-xs text-slate-700 space-y-1.5">
                <div className="font-semibold text-slate-900">Arduino Hardware Rule:</div>
                <div className="font-mono text-[11px] text-signal-800 bg-signal-50 p-2 rounded-xl border border-signal-100">
                  {activeRule?.conditionCode || 'Custom rule configuration'}
                </div>
              </div>

              {/* Match Checker */}
              <div className="p-3.5 bg-white rounded-2xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-800">
                    Current Glove / Simulator Detection:
                  </div>
                  <div className="text-sm font-bold text-slate-900 flex items-center gap-2 mt-0.5">
                    {currentDetectedLetter ? (
                      <span className="text-signal-600">
                        Detecting: "{currentDetectedLetter.toUpperCase()}"
                      </span>
                    ) : (
                      <span className="text-slate-400">No discrete ASL match currently</span>
                    )}
                  </div>
                </div>

                {currentDetectedLetter?.toUpperCase() === selectedCardLetter.toUpperCase() ? (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold animate-bounce">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    Exact Match!
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 font-medium">
                    Adjust glove or sliders to match
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODE 2: TIMED CHALLENGE (5-SECOND LIMIT) */}
      {/* ========================================================= */}
      {trainerMode === 'timed' && (
        <div className="space-y-5">
          {!timedGameActive ? (
            <div className="p-8 text-center bg-radial from-slate-50 to-slate-100 rounded-3xl border border-slate-200 space-y-6">
              <div className="w-16 h-16 rounded-3xl bg-signal-500 text-white flex items-center justify-center mx-auto shadow-md">
                <Timer className="w-8 h-8" />
              </div>

              <div>
                <h3 className="text-xl font-black text-slate-900 tracking-tight">
                  5-Second Timed ASL Challenge
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 leading-relaxed">
                  Random letters will flash on screen. You have <strong>strictly 5 seconds</strong> to
                  replicate each letter with your Arduino glove or the simulator to score points, build streaks,
                  and set high scores!
                </p>
              </div>

              {/* Game Mode Selection */}
              <div className="flex flex-wrap justify-center gap-2 max-w-lg mx-auto">
                <button
                  onClick={() => setTimedGameType('sprint')}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-bold border transition-all cursor-pointer ${
                    timedGameType === 'sprint'
                      ? 'bg-signal-500 text-white border-signal-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  ⚡ 10-Letter Sprint (5s each)
                </button>
                <button
                  onClick={() => setTimedGameType('survival')}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-bold border transition-all cursor-pointer ${
                    timedGameType === 'survival'
                      ? 'bg-rose-500 text-white border-rose-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  ❤️ 3 Strikes Survival
                </button>
                <button
                  onClick={() => setTimedGameType('endless')}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-bold border transition-all cursor-pointer ${
                    timedGameType === 'endless'
                      ? 'bg-signal-600 text-white border-signal-700 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  ♾️ Endless Reflex Practice
                </button>
              </div>

              {/* Stats Bar */}
              <div className="grid grid-cols-3 max-w-md mx-auto gap-4 py-2">
                <div className="p-3 bg-white rounded-2xl border border-slate-200 text-center shadow-2xs">
                  <div className="text-[10px] uppercase font-bold text-slate-400">High Score</div>
                  <div className="text-xl font-black text-signal-600 flex items-center justify-center gap-1 mt-0.5">
                    <Trophy className="w-4 h-4 text-signal-500" />
                    {timedHighScore}
                  </div>
                </div>
                <div className="p-3 bg-white rounded-2xl border border-slate-200 text-center shadow-2xs">
                  <div className="text-[10px] uppercase font-bold text-slate-400">Best Streak</div>
                  <div className="text-xl font-black text-slate-800 flex items-center justify-center gap-1 mt-0.5">
                    <Flame className="w-4 h-4 text-signal-500" />
                    {timedBestStreak}
                  </div>
                </div>
                <div className="p-3 bg-white rounded-2xl border border-slate-200 text-center shadow-2xs">
                  <div className="text-[10px] uppercase font-bold text-slate-400">Time / Letter</div>
                  <div className="text-xl font-black text-signal-600 flex items-center justify-center gap-1 mt-0.5">
                    <Clock className="w-4 h-4 text-signal-500" />
                    5.0s
                  </div>
                </div>
              </div>

              {/* Recent Results Recap if game was just finished */}
              {timedGameOver && (
                <div className="max-w-md mx-auto p-4 bg-white rounded-2xl border border-signal-200 shadow-xs text-left space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                      <Medal className="w-4 h-4 text-signal-500" />
                      Round Summary
                    </span>
                    <span className="text-xs font-black text-signal-600">
                      Final Score: {timedScore} pts
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 flex justify-between">
                    <span>
                      Accuracy:{' '}
                      <strong>
                        {timedHistory.filter((h) => h.success).length} / {timedHistory.length} (
                        {timedHistory.length > 0
                          ? Math.round(
                              (timedHistory.filter((h) => h.success).length / timedHistory.length) *
                                100
                            )
                          : 0}
                        %)
                      </strong>
                    </span>
                    <span>
                      Best Streak: <strong>{timedStreak}</strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {timedHistory.map((item, idx) => (
                      <span
                        key={idx}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1 ${
                          item.success
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-100 text-rose-800 border border-rose-200'
                        }`}
                        title={`${item.letter}: ${item.success ? `${item.timeTaken}s (${item.points} pts)` : 'Time expired'}`}
                      >
                        {item.letter}
                        {item.success ? '✓' : '✕'}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2">
                <button
                  onClick={() => startTimedGame()}
                  className="px-8 py-3.5 rounded-2xl font-bold text-sm bg-linear-to-r from-signal-500 to-signal-500 hover:from-signal-600 hover:to-signal-600 text-white shadow-lg shadow-signal-500/20 transition-all cursor-pointer inline-flex items-center gap-2 transform active:scale-95"
                >
                  <Play className="w-4 h-4 fill-white" />
                  {timedGameOver ? 'Play Challenge Again' : 'Start 5-Second Timed Challenge'}
                </button>
              </div>
            </div>
          ) : (
            <div
              className={`p-6 bg-slate-950 text-white rounded-3xl space-y-6 shadow-xl relative overflow-hidden transition-all duration-300 ${
                timedRoundFeedback === 'hit'
                  ? 'ring-4 ring-emerald-400 shadow-[0_0_70px_rgba(16,185,129,0.5)]'
                  : timedRoundFeedback === 'miss'
                  ? 'animate-shake-red ring-4 ring-rose-500 shadow-[0_0_70px_rgba(239,68,68,0.6)]'
                  : ''
              }`}
            >
              {/* Instant Visual Feedback Flashes across Arena */}
              {timedRoundFeedback === 'hit' && (
                <div className="absolute inset-0 bg-emerald-500/25 pointer-events-none rounded-3xl animate-arena-green-flash z-20" />
              )}
              {timedRoundFeedback === 'miss' && (
                <div className="absolute inset-0 bg-rose-600/30 pointer-events-none rounded-3xl animate-arena-red-flash z-20" />
              )}

              {/* Top HUD with Score, Streak, Mode, Timer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4 relative z-10">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-signal-500/20 text-signal-300 border border-signal-500/30 text-xs font-bold">
                    <Flame className="w-4 h-4 text-signal-400" />
                    Streak: {timedStreak}
                  </div>
                  <div className="text-xs font-bold text-slate-300">
                    Score: <span className="text-signal-400 font-mono text-sm">{timedScore}</span>
                  </div>
                  {timedGameType === 'survival' && (
                    <div className="flex items-center gap-1 text-xs pl-2 border-l border-slate-800">
                      {[0, 1, 2].map((i) => (
                        <Heart
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < 3 - timedStrikes
                              ? 'text-rose-500 fill-rose-500'
                              : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                  {timedGameType === 'sprint' && (
                    <div className="text-xs font-semibold text-slate-400 pl-2 border-l border-slate-800">
                      Round: <strong className="text-white">{timedRoundCount} / 10</strong>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setShowHintInTimed(!showHintInTimed)}
                    className="text-xs text-slate-400 hover:text-white px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer"
                    title={
                      showHintInTimed
                        ? 'Hide hint for +50 pts bonus per match'
                        : 'Show reference graphic'
                    }
                  >
                    {showHintInTimed ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Blind Mode (+50 pts)</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Show Reference Hint</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={stopTimedGame}
                    className="text-xs font-semibold text-slate-400 hover:text-rose-400 px-3 py-1 bg-slate-900 rounded-xl border border-slate-800 transition-colors cursor-pointer"
                  >
                    End Challenge
                  </button>
                </div>
              </div>

              {/* 5-SECOND PROGRESS BAR */}
              <div className="space-y-1.5 relative z-10">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <Timer
                      className={`w-4 h-4 ${
                        timedMsLeft <= 1500
                          ? 'text-rose-400 animate-bounce'
                          : timedMsLeft <= 3000
                          ? 'text-signal-400'
                          : 'text-emerald-400'
                      }`}
                    />
                    <span className="font-bold uppercase tracking-wider text-[11px] text-slate-400">
                      Time Remaining:
                    </span>
                  </div>
                  <div
                    className={`font-mono font-black text-sm ${
                      timedMsLeft <= 1500
                        ? 'text-rose-400 animate-pulse'
                        : timedMsLeft <= 3000
                        ? 'text-signal-300'
                        : 'text-emerald-400'
                    }`}
                  >
                    {timedSecondsRemaining}s / 5.0s
                    {timedMsLeft <= 1500 && (
                      <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] bg-rose-500/30 text-rose-300 font-sans uppercase font-bold">
                        HURRY!
                      </span>
                    )}
                  </div>
                </div>

                {/* Smooth Progress Meter */}
                <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-700">
                  <div
                    className={`h-full rounded-full transition-all duration-75 ease-linear ${
                      timedMsLeft <= 1500
                        ? 'bg-rose-500 shadow-md shadow-rose-500/50'
                        : timedMsLeft <= 3000
                        ? 'bg-signal-400 shadow-md shadow-signal-400/50'
                        : 'bg-emerald-500 shadow-md shadow-emerald-500/50'
                    }`}
                    style={{ width: `${timedProgressPercent}%` }}
                  />
                </div>
              </div>

              {/* Central Letter Target Display */}
              <div className="flex flex-col items-center justify-center py-4 text-center relative z-20">
                {/* Floating Points Awarded Pill on Hit */}
                {timedRoundFeedback === 'hit' && lastEarnedPoints && (
                  <div className="absolute -top-3 px-5 py-2 rounded-full bg-linear-to-r from-emerald-500 to-teal-500 text-white font-black text-sm shadow-xl shadow-emerald-500/50 animate-bounce z-30 flex items-center gap-1.5 border border-emerald-300">
                    <Sparkles className="w-4 h-4 text-emerald-100" />
                    <span>CORRECT SIGN! +{lastEarnedPoints} PTS</span>
                  </div>
                )}

                {timedRoundFeedback === 'miss' && (
                  <div className="absolute -top-3 px-5 py-2 rounded-full bg-linear-to-r from-rose-600 to-red-600 text-white font-black text-xs shadow-xl shadow-rose-600/50 animate-bounce z-30 flex items-center gap-1.5 border border-rose-300">
                    <XCircle className="w-4 h-4 text-rose-100" />
                    <span>TIME EXPIRED! (0 PTS)</span>
                  </div>
                )}

                <span className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-2">
                  Replicate This ASL Sign Before 0s:
                </span>

                <div className="relative flex items-center justify-center">
                  {/* Green success burst ripple */}
                  {timedRoundFeedback === 'hit' && (
                    <div className="absolute inset-0 rounded-3xl bg-emerald-400/30 animate-success-burst pointer-events-none" />
                  )}

                  <div
                    className={`w-36 h-36 rounded-3xl bg-slate-900 border-4 flex items-center justify-center text-8xl font-black shadow-2xl transition-all relative ${
                      timedRoundFeedback === 'hit'
                        ? 'animate-green-flash border-emerald-400 text-emerald-300 ring-4 ring-emerald-400/60 shadow-[0_0_50px_rgba(16,185,129,0.7)] scale-110'
                        : timedRoundFeedback === 'miss'
                        ? 'animate-shake-red border-rose-500 text-rose-400 ring-4 ring-rose-500/60 shadow-[0_0_50px_rgba(239,68,68,0.7)] bg-rose-950/40'
                        : timedMsLeft <= 1500
                        ? 'border-rose-500 text-rose-300 animate-pulse'
                        : 'border-signal-400 text-signal-300 shadow-signal-400/20'
                    }`}
                  >
                    {timedTargetLetter}
                  </div>
                </div>

                {/* Real-time Glove Status Feedback */}
                <div className="mt-4 text-xs font-semibold flex items-center gap-2">
                  <span className="text-slate-400">Current Glove Detection:</span>
                  {currentDetectedLetter ? (
                    <span
                      className={`px-2.5 py-1 rounded-xl font-bold flex items-center gap-1.5 ${
                        currentDetectedLetter.toUpperCase() === timedTargetLetter.toUpperCase()
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                          : 'bg-signal-500/20 text-signal-400 border border-signal-500/40'
                      }`}
                    >
                      "{currentDetectedLetter.toUpperCase()}"
                      {currentDetectedLetter.toUpperCase() === timedTargetLetter.toUpperCase() && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                    </span>
                  ) : (
                    <span className="text-slate-500 italic">Adjusting posture...</span>
                  )}
                </div>

                {/* Quick Auto-Simulate Button (for testing without physical hardware) */}
                <button
                  onClick={autoSimulateTimedLetter}
                  className="mt-3 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all border border-slate-700 cursor-pointer flex items-center gap-1.5 active:scale-95 shadow-xs"
                  title="Simulate with Glove: inject the calibrated flex sensor resistance for this letter immediately"
                >
                  <Zap className="w-3.5 h-3.5 text-signal-400" />
                  <span>Auto-Simulate Pose with Glove</span>
                </button>

                {/* Collapsible Reference Hint Card */}
                {showHintInTimed && (
                  <div className="mt-5 max-w-lg w-full p-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-left shadow-inner flex items-center gap-4">
                    <div className="w-16 h-16 rounded-xl bg-white/10 flex items-center justify-center shrink-0 border border-slate-700 overflow-hidden">
                      <ASLHandShapeGraphic letter={timedTargetLetter} size={56} />
                    </div>
                    <div className="flex-1">
                      <div className="font-bold text-signal-300 text-[11px] uppercase tracking-wider flex items-center justify-between">
                        <span>Technique Hint • Letter "{timedTargetLetter}"</span>
                        <span className="text-[10px] text-slate-400 normal-case">
                          {getTechniqueTip(timedTargetLetter).palmOrientation}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 mt-1 leading-snug line-clamp-2">
                        {getTechniqueTip(timedTargetLetter).posture}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* MODE 3: CLASSIC SPEED CHALLENGE */}
      {/* ========================================================= */}
      {trainerMode === 'speed' && (
        <div className="space-y-5">
          {!speedGameActive ? (
            <div className="p-8 text-center bg-radial from-slate-50 to-slate-100 rounded-3xl border border-slate-200 space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-signal-100 text-signal-600 flex items-center justify-center mx-auto shadow-xs">
                <Zap className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Speed Fingerspelling Challenge
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                  Random letters will flash on screen. Sign each letter using your Arduino glove or
                  the simulator before the clock runs out to build your streak!
                </p>
              </div>

              <div className="flex justify-center gap-6 py-2">
                <div className="text-center">
                  <div className="text-xs text-slate-400 font-medium">Best Streak</div>
                  <div className="text-xl font-black text-slate-800">{speedBestStreak}</div>
                </div>
                <div className="text-center">
                  <div className="text-xs text-slate-400 font-medium">High Score</div>
                  <div className="text-xl font-black text-signal-600">{speedScore}</div>
                </div>
              </div>

              <button
                onClick={startSpeedGame}
                className="px-6 py-3 rounded-2xl font-bold text-sm bg-signal-500 hover:bg-signal-600 text-white shadow-md transition-all cursor-pointer inline-flex items-center gap-2"
              >
                <Zap className="w-4 h-4" />
                Start Challenge
              </button>
            </div>
          ) : (
            <div className="p-6 bg-slate-900 text-white rounded-3xl space-y-5">
              {/* Top HUD */}
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1.5 text-signal-400 font-bold text-sm">
                    <Flame className="w-4 h-4 text-signal-500" />
                    Streak: {speedStreak}
                  </div>
                  <div className="text-xs text-slate-400">Score: {speedScore}</div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-xs font-mono font-bold text-signal-400 px-3 py-1 bg-slate-800 rounded-xl">
                    ⏱ {timeLeft}s remaining
                  </div>
                  <button
                    onClick={stopSpeedGame}
                    className="text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    Quit
                  </button>
                </div>
              </div>

              {/* Central Target Display */}
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <span className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-2">
                  Form This Letter Now:
                </span>
                <div
                  className={`w-28 h-28 rounded-3xl bg-slate-800 border-4 flex items-center justify-center text-7xl font-black shadow-2xl transition-all ${
                    speedRoundFeedback === 'hit'
                      ? 'border-emerald-500 text-emerald-400 scale-110'
                      : speedRoundFeedback === 'miss'
                      ? 'border-rose-500 text-rose-400'
                      : 'border-signal-400 text-signal-300 animate-pulse'
                  }`}
                >
                  {speedTargetLetter}
                </div>

                {/* Live Feedback */}
                <div className="mt-4 text-sm font-semibold">
                  {currentDetectedLetter ? (
                    <span>
                      Currently detecting:{' '}
                      <strong className="text-signal-400">
                        "{currentDetectedLetter.toUpperCase()}"
                      </strong>
                    </span>
                  ) : (
                    <span className="text-slate-500">Hold glove pose steady...</span>
                  )}
                </div>

                {/* Compact Technique Tip for Active Speed Target */}
                <div className="mt-4 max-w-md w-full p-3 rounded-2xl bg-slate-800/90 border border-slate-700 text-xs text-left flex items-start gap-2.5 shadow-inner">
                  <Lightbulb className="w-4 h-4 text-signal-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-signal-300 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                      Technique Tip • Letter {speedTargetLetter}: {getTechniqueTip(speedTargetLetter).title}
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                      {getTechniqueTip(speedTargetLetter).posture}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* MODE 4: GUIDED WORD SPELLING */}
      {/* ========================================================= */}
      {trainerMode === 'words' && (
        <div className="space-y-4">
          <div className="p-6 bg-slate-50 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-signal-100 text-signal-800 uppercase">
                  {currentChallenge.level} Challenge
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1" data-jump-label="Spell the word">
                  Spell the Word: "{currentChallenge.word}"
                </h3>
              </div>
              <div className="text-xs font-semibold text-slate-500">
                Completed: {completedWordsCount} words
              </div>
            </div>

            {/* Word Tiles with Progress */}
            <div className="flex gap-2 justify-center py-4">
              {currentChallenge.word.split('').map((letter, idx) => {
                const isCompleted = idx < charInWordIndex;
                const isTarget = idx === charInWordIndex;
                return (
                  <div
                    key={idx}
                    className={`w-14 h-16 rounded-2xl flex flex-col items-center justify-center font-black text-2xl transition-all shadow-xs ${
                      isCompleted
                        ? 'bg-emerald-500 text-white shadow-emerald-200'
                        : isTarget
                        ? 'bg-signal-600 text-white ring-4 ring-signal-200 scale-105 animate-pulse'
                        : 'bg-white text-slate-400 border border-slate-200'
                    }`}
                  >
                    {letter}
                    <span className="text-[9px] font-medium opacity-80">
                      {isCompleted ? '✓' : isTarget ? 'NEXT' : ''}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Word Spelling Technique Tip for Current Letter */}
            {(() => {
              const targetChar = currentChallenge.word[charInWordIndex] || 'A';
              const charTip = getTechniqueTip(targetChar);
              return (
                <div className="p-3 bg-signal-50/80 rounded-2xl border border-signal-200/80 text-xs text-signal-950 flex items-start gap-2.5 max-w-lg mx-auto shadow-2xs">
                  <Lightbulb className="w-4 h-4 text-signal-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-signal-950 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                      Technique Tip • Letter '{targetChar}': {charTip.title}
                    </div>
                    <div className="text-[11px] text-signal-900/90 mt-0.5 leading-snug">
                      {charTip.posture}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Instructions */}
            <div className="text-center text-xs text-slate-600">
              Target next sign:{' '}
              <strong className="text-signal-600 text-sm">
                "{currentChallenge.word[charInWordIndex]}"
              </strong>
              . Sign it on your glove or adjust the simulator sliders!
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODE 5: PERFORMANCE & REFLEX ANALYTICS (RECHARTS) */}
      {/* ========================================================= */}
      {trainerMode === 'analytics' && (
        <div className="space-y-4">
          <TrainingProgressWidget
            sessions={trainingSessions}
            onClearSessions={handleClearSessions}
            onAddSampleSession={handleAddSampleSession}
          />
        </div>
      )}

      {/* ========================================================= */}
      {/* MODE 6: HALL OF FAME LEADERBOARD */}
      {/* ========================================================= */}
      {trainerMode === 'leaderboard' && (
        <div className="space-y-4">
          <ASLLeaderboard
            currentScore={timedScore}
            currentStreak={timedBestStreak}
            currentAccuracy={
              timedHistory.length > 0
                ? Math.round(
                    (timedHistory.filter((h) => h.success).length / timedHistory.length) * 100
                  )
                : 0
            }
            currentReactionTime={
              timedHistory.filter((h) => h.success).length > 0
                ? Number(
                    (
                      timedHistory.filter((h) => h.success).reduce((acc, h) => acc + h.timeTaken, 0) /
                      timedHistory.filter((h) => h.success).length
                    ).toFixed(2)
                  )
                : 2.0
            }
            onPlayChallengeAgain={() => {
              setTrainerMode('timed');
              startTimedGame();
            }}
          />
        </div>
      )}
    </div>
  );
};
