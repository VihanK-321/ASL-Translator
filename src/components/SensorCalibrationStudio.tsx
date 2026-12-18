import React, { useState, useEffect } from 'react';
import { FingerCheck } from './FingerCheck.tsx';
import { usePinMap, type FingerKey } from '../utils/pinMap.ts';
import {
  Sliders,
  Download,
  Copy,
  Check,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  FileCode,
  Hand,
  Activity,
  Plus,
  Trash2,
  Play,
  Save,
  Radio,
  Cloud,
  Layers,
  ChevronRight,
  Info,
  Zap,
} from 'lucide-react';
import { SensorReading, ASLRule } from '../types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { soundFx } from '../utils/soundEffects.ts';
import {
  saveCustomRuleToLocal,
  deleteCustomRuleFromLocal,
  loadCustomRules,
  clearAllCustomRules,
  getAllActiveRules,
  subscribeToRulesChange,
  evaluateSensors,
  STANDARD_ASL_RULES,
  WORD_SIGN_RULES,
} from '../utils/aslRules.ts';
import { generateGloveSketch, zonesFromCalibration } from '../utils/arduinoSketch.ts';
import {
  syncCustomGestureToCloud,
  deleteCustomGestureFromCloud,
  syncCalibrationToCloud,
  subscribeToCloudCustomGestures,
  subscribeToCloudCalibration,
  SyncedCalibration,
} from '../utils/firebaseSync.ts';
import { useAuth } from '../context/AuthContext.tsx';

interface SensorCalibrationStudioProps {
  currentSensors: SensorReading;
  onSetSensors?: (sensors: SensorReading) => void;
  onRulesUpdated?: () => void;
}

// Everyday words to record as custom signs. Hints describe the ASL hand shape; the
// movement and place part of each sign can't be read by flex sensors.
const EVERYDAY_WORDS: { word: string; hint: string }[] = [
  { word: 'hello', hint: 'Flat hand, fingers together, thumb tucked (B shape), as in a salute.' },
  { word: 'yes', hint: 'Closed fist (S shape), as when the fist nods.' },
  { word: 'no', hint: 'Index and middle finger out, closing onto the thumb.' },
  { word: 'thank you', hint: 'Flat hand from the chin (B shape).' },
  { word: 'please', hint: 'Flat open hand on the chest (B shape with thumb out).' },
  { word: 'sorry', hint: 'Fist with thumb on the side (A shape), circling on the chest.' },
  { word: 'help', hint: 'Thumbs-up fist (A shape) resting on the other palm.' },
  { word: 'more', hint: 'Fingertips touching the thumb (flat O shape).' },
  { word: 'water', hint: 'Index, middle and ring finger up (W shape) at the chin.' },
  { word: 'eat', hint: 'Fingertips together on the thumb (flat O shape) at the mouth.' },
  { word: 'bathroom', hint: 'Thumb tucked between index and middle finger (T shape), shaking.' },
  { word: 'stop', hint: 'Flat hand, fingers together (B shape), chopping the other palm.' },
  { word: 'friend', hint: 'Hooked index finger (X shape), linking with the other hand.' },
  { word: 'ok', hint: 'Thumb and index touching in a circle, other fingers up (F shape).' },
  // Phrases are several signs in ASL; record any hand shape you like as a shortcut for them.
  { word: 'nice to meet you', hint: 'A phrase: pick any hand shape you like as its shortcut.' },
  { word: 'how are you', hint: 'A phrase: pick any hand shape you like as its shortcut.' },
  { word: 'see you later', hint: 'A phrase: pick any hand shape you like as its shortcut.' },
  { word: 'i need help', hint: 'A phrase: pick any hand shape you like as its shortcut.' },
  { word: 'where is the bathroom', hint: 'A phrase: pick any hand shape you like as its shortcut.' },
];

interface FingerCalibration {
  pin: string;
  variable: string;
  name: string;
  openVal: number;
  closedVal: number;
  threshold: number;
}

export const SensorCalibrationStudio: React.FC<SensorCalibrationStudioProps> = ({
  currentSensors,
  onSetSensors,
  onRulesUpdated,
}) => {
  const { user } = useAuth();
  const pinMap = usePinMap();

  // Calibration baseline
  const [calibration, setCalibration] = useState<Record<string, FingerCalibration>>({
    a: { pin: 'A0', variable: 'a', name: 'Thumb', openVal: 850, closedVal: 950, threshold: 900 },
    c: { pin: 'A1', variable: 'c', name: 'Index', openVal: 840, closedVal: 950, threshold: 900 },
    d: { pin: 'A2', variable: 'd', name: 'Middle', openVal: 840, closedVal: 950, threshold: 900 },
    b: { pin: 'A3', variable: 'b', name: 'Ring', openVal: 840, closedVal: 950, threshold: 900 },
    e: { pin: 'A4', variable: 'e', name: 'Little', openVal: 840, closedVal: 950, threshold: 900 },
  });

  const [calibStep, setCalibStep] = useState<'flat' | 'fist' | 'done'>('flat');
  const [copied, setCopied] = useState(false);

  // Custom Gesture Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [capturedSnapshot, setCapturedSnapshot] = useState<SensorReading | null>(null);
  const [gestureToken, setGestureToken] = useState('ILY');
  const [gestureTitle, setGestureTitle] = useState('I Love You (ASL Sign)');
  const [gestureDescription, setGestureDescription] = useState(
    'Thumb, index, and pinky fingers extended; middle and ring fingers folded flat.'
  );
  const [tolerance, setTolerance] = useState<number>(65);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [customRulesList, setCustomRulesList] = useState<ASLRule[]>([]);
  const [cloudSyncActive, setCloudSyncActive] = useState(false);

  // Load custom rules and subscribe to local & cloud changes
  useEffect(() => {
    setCustomRulesList(loadCustomRules());

    const unsubLocal = subscribeToRulesChange(() => {
      setCustomRulesList(loadCustomRules());
      if (onRulesUpdated) onRulesUpdated();
    });

    // Cross-device Firebase sync
    const unsubCloud = subscribeToCloudCustomGestures(() => {
      setCustomRulesList(loadCustomRules());
      setCloudSyncActive(true);
      if (onRulesUpdated) onRulesUpdated();
    });

    const unsubCalib = subscribeToCloudCalibration((cloudCalib) => {
      setCalibration(cloudCalib);
      setCloudSyncActive(true);
    });

    return () => {
      unsubLocal();
      unsubCloud();
      unsubCalib();
    };
  }, [onRulesUpdated]);

  // Capture open flat hand
  const handleCaptureFlat = () => {
    setCalibration((prev) => ({
      a: { ...prev.a, openVal: currentSensors.a },
      c: { ...prev.c, openVal: currentSensors.c },
      d: { ...prev.d, openVal: currentSensors.d },
      b: { ...prev.b, openVal: currentSensors.b },
      e: { ...prev.e, openVal: currentSensors.e },
    }));
    soundFx.playCalibrationTone(false);
    setCalibStep('fist');
  };

  // Capture tight fist and compute thresholds
  const handleCaptureFist = () => {
    const calcThresh = (open: number, closed: number) => Math.round((open + closed) / 2);
    const updated: Record<string, FingerCalibration> = {
      a: {
        ...calibration.a,
        closedVal: currentSensors.a,
        threshold: calcThresh(calibration.a.openVal, currentSensors.a),
      },
      c: {
        ...calibration.c,
        closedVal: currentSensors.c,
        threshold: calcThresh(calibration.c.openVal, currentSensors.c),
      },
      d: {
        ...calibration.d,
        closedVal: currentSensors.d,
        threshold: calcThresh(calibration.d.openVal, currentSensors.d),
      },
      b: {
        ...calibration.b,
        closedVal: currentSensors.b,
        threshold: calcThresh(calibration.b.openVal, currentSensors.b),
      },
      e: {
        ...calibration.e,
        closedVal: currentSensors.e,
        threshold: calcThresh(calibration.e.openVal, currentSensors.e),
      },
    };

    setCalibration(updated);
    soundFx.playSuccessChime();
    setCalibStep('done');

    // Sync calibration across devices if authenticated
    syncCalibrationToCloud(updated as unknown as SyncedCalibration).catch(() => {});
  };

  const handleResetCalibration = () => {
    setCalibStep('flat');
    setCalibration({
      a: { pin: 'A0', variable: 'a', name: 'Thumb', openVal: 850, closedVal: 950, threshold: 900 },
      c: { pin: 'A1', variable: 'c', name: 'Index', openVal: 840, closedVal: 950, threshold: 900 },
      d: { pin: 'A2', variable: 'd', name: 'Middle', openVal: 840, closedVal: 950, threshold: 900 },
      b: { pin: 'A3', variable: 'b', name: 'Ring', openVal: 840, closedVal: 950, threshold: 900 },
      e: { pin: 'A4', variable: 'e', name: 'Little', openVal: 840, closedVal: 950, threshold: 900 },
    });
  };

  // Instant capture of current glove pose
  const handleInstantCapture = () => {
    setCapturedSnapshot({ ...currentSensors });
    soundFx.playCalibrationTone(true);
  };

  // 3-second steady hold & capture with averaging
  const handleTimedRecord = () => {
    setIsRecording(true);
    setCountdown(3);
    soundFx.playLetterBlip();

    let count = 3;
    const interval = setInterval(() => {
      count -= 1;
      if (count > 0) {
        setCountdown(count);
        soundFx.playLetterBlip();
      } else {
        clearInterval(interval);
        setCountdown(null);
        setIsRecording(false);
        setCapturedSnapshot({ ...currentSensors });
        soundFx.playSuccessChime();
      }
    }, 1000);
  };

  // Generate C++ Arduino condition code for the custom gesture
  const generateConditionCode = (reading: SensorReading, tol: number): string => {
    // Generate readable condition expressions
    return `abs(a - ${reading.a}) <= ${tol} && abs(c - ${reading.c}) <= ${tol} && abs(d - ${reading.d}) <= ${tol} && abs(b - ${reading.b}) <= ${tol} && abs(e - ${reading.e}) <= ${tol}`;
  };

  // Check if live sensors currently match the captured gesture
  const testLiveMatch = (reading: SensorReading | null, live: SensorReading, tol: number) => {
    if (!reading) return { matches: false, matchPercent: 0, criteria: [] };
    const criteria = [
      {
        finger: 'Thumb(A0)',
        diff: Math.abs(live.a - reading.a),
        passed: Math.abs(live.a - reading.a) <= tol,
      },
      {
        finger: 'Index(A1)',
        diff: Math.abs(live.c - reading.c),
        passed: Math.abs(live.c - reading.c) <= tol,
      },
      {
        finger: 'Middle(A2)',
        diff: Math.abs(live.d - reading.d),
        passed: Math.abs(live.d - reading.d) <= tol,
      },
      {
        finger: 'Ring(A3)',
        diff: Math.abs(live.b - reading.b),
        passed: Math.abs(live.b - reading.b) <= tol,
      },
      {
        finger: 'Pinky(A4)',
        diff: Math.abs(live.e - reading.e),
        passed: Math.abs(live.e - reading.e) <= tol,
      },
    ];
    const passedCount = criteria.filter((c) => c.passed).length;
    return {
      matches: passedCount === 5,
      matchPercent: Math.round((passedCount / 5) * 100),
      criteria,
    };
  };

  const liveMatchStatus = testLiveMatch(capturedSnapshot, currentSensors, tolerance);

  // Save new custom rule to local ASL_RULES dictionary & cloud
  const handleSaveCustomRule = async () => {
    if (!capturedSnapshot) return;
    const token = gestureToken.trim().toUpperCase() || 'CUSTOM';
    const condition = generateConditionCode(capturedSnapshot, tolerance);

    const newRule: ASLRule = {
      letter: token.toLowerCase(),
      title: gestureTitle.trim() || `Sign: ${token}`,
      conditionCode: condition,
      sampleSensors: { ...capturedSnapshot },
      description: gestureDescription.trim() || 'Custom recorded sign using ASL Smart Glove.',
      aslHandShape: `${gestureTitle} (${token})`,
      isCustom: true,
      createdAt: new Date().toISOString(),
      evaluator: (s) => {
        return (
          Math.abs(s.a - capturedSnapshot.a) <= tolerance &&
          Math.abs(s.c - capturedSnapshot.c) <= tolerance &&
          Math.abs(s.d - capturedSnapshot.d) <= tolerance &&
          Math.abs(s.b - capturedSnapshot.b) <= tolerance &&
          Math.abs(s.e - capturedSnapshot.e) <= tolerance
        );
      },
      matchDetails: (s) => {
        const criteria = [
          {
            label: `Thumb(a): ${capturedSnapshot.a - tolerance}-${capturedSnapshot.a + tolerance}`,
            passed: Math.abs(s.a - capturedSnapshot.a) <= tolerance,
            actualValue: s.a,
          },
          {
            label: `Index(c): ${capturedSnapshot.c - tolerance}-${capturedSnapshot.c + tolerance}`,
            passed: Math.abs(s.c - capturedSnapshot.c) <= tolerance,
            actualValue: s.c,
          },
          {
            label: `Middle(d): ${capturedSnapshot.d - tolerance}-${capturedSnapshot.d + tolerance}`,
            passed: Math.abs(s.d - capturedSnapshot.d) <= tolerance,
            actualValue: s.d,
          },
          {
            label: `Ring(b): ${capturedSnapshot.b - tolerance}-${capturedSnapshot.b + tolerance}`,
            passed: Math.abs(s.b - capturedSnapshot.b) <= tolerance,
            actualValue: s.b,
          },
          {
            label: `Pinky(e): ${capturedSnapshot.e - tolerance}-${capturedSnapshot.e + tolerance}`,
            passed: Math.abs(s.e - capturedSnapshot.e) <= tolerance,
            actualValue: s.e,
          },
        ];
        return { matches: criteria.every((c) => c.passed), criteria };
      },
    };

    // Save locally
    const updatedRules = saveCustomRuleToLocal(newRule);
    setCustomRulesList(updatedRules);

    // Sync to Firestore if user authenticated
    try {
      await syncCustomGestureToCloud(newRule);
      setCloudSyncActive(true);
    } catch (e) {
      console.warn('Local save active, cloud sync note:', e);
    }

    soundFx.playSuccessChime();
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);

    if (onRulesUpdated) onRulesUpdated();
  };

  const handleDeleteRule = async (letter: string) => {
    const updated = deleteCustomRuleFromLocal(letter);
    setCustomRulesList(updated);
    try {
      await deleteCustomGestureFromCloud(letter);
    } catch {
      // Ignore
    }
    if (onRulesUpdated) onRulesUpdated();
  };

  const handleClearAll = () => {
    if (confirm('Remove all custom gestures and revert to standard 26 ASL alphabet letters?')) {
      clearAllCustomRules();
      setCustomRulesList([]);
      if (onRulesUpdated) onRulesUpdated();
    }
  };

  // Set simulator hand to this gesture
  const handleApplyToSimulator = (rule: ASLRule) => {
    if (onSetSensors) {
      onSetSensors(rule.sampleSensors);
      soundFx.playLetterBlip();
    }
  };

  // Calibrated glove sketch: same standard-ASL letter table as the app, with each
  // finger's straight/curved/bent zones taken from this calibration (thirds of open..fist).
  const generateInoSketch = (): string => {
    const zone = (k: keyof SensorReading) =>
      zonesFromCalibration(calibration[k].openVal, calibration[k].closedVal);
    return generateGloveSketch({
      header: 'ASL Smart Glove — calibrated standard ASL fingerspelling',
      zones: { a: zone('a'), c: zone('c'), d: zone('d'), b: zone('b'), e: zone('e') },
      customRules: loadCustomRules(),
    });
  };

  const handleDownloadIno = () => {
    const code = generateInoSketch();
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ASL_Glove_CustomCalibrated.ino';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    soundFx.playSuccessChime();
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(generateInoSketch());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const fingerKeys = ['a', 'c', 'd', 'b', 'e'] as const;

  return (
    <div className="panel panel-pad space-y-6">
      {/* Header with Cross-Device Sync Badge */}
      <div className="panel-head">
        <div className="flex items-center gap-3">
          <div className="panel-icon" aria-hidden="true">
            <Sliders />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="panel-title">Sensor Calibration &amp; Gesture Studio</h2>
              {user && !user.isLocalMode && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <Cloud className="w-3 h-3 text-emerald-600" />
                  Cloud Sync Active ({user.displayName || 'Google User'})
                </span>
              )}
            </div>
            <p className="panel-sub">
              Record custom glove signs, tune analog flex thresholds, and sync rules across all your devices
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleResetCalibration}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Thresholds
          </button>
        </div>
      </div>

      {/* Finger check: which sensor is on which pin */}
      <FingerCheck currentSensors={currentSensors} />

      {/* ========================================================================= */}
      {/* SECTION 1: RECORD CUSTOM GESTURE (FEATURE PROMINENTLY POSITIONED) */}
      {/* ========================================================================= */}
      <div className="bg-linear-to-br from-ink-900 via-slate-900 to-signal-950 text-white rounded-3xl p-5 sm:p-6 shadow-md border border-ink-800/60 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-signal-500/20 text-signal-400 flex items-center justify-center border border-signal-500/30">
                <Sparkles className="w-4 h-4 text-signal-300 animate-pulse" />
              </div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Record Custom Glove Gesture
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-signal-500/20 text-signal-300 border border-signal-400/30">
                ASL_RULES Dictionary
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              Perform any hand sign with your flex glove, capture the sensor snapshot, and save it as a new rule that triggers translations in real time.
            </p>
          </div>

          {/* Quick Capture Buttons */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={handleInstantCapture}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Hand className="w-4 h-4 text-signal-400" />
              <span>Snapshot Current Pose</span>
            </button>

            <button
              onClick={handleTimedRecord}
              disabled={isRecording}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-signal-600 hover:bg-signal-500 text-white transition-all flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
            >
              <Radio className={`w-4 h-4 ${isRecording ? 'animate-ping' : ''}`} />
              <span>
                {countdown !== null ? `Hold Steady (${countdown}s)...` : '3s Steady Capture'}
              </span>
            </button>
          </div>
        </div>

        {/* Everyday words: pick one to name the sign you're about to record */}
        <div className="rounded-2xl bg-slate-950/60 border border-slate-800 p-3">
          <div className="text-[12px] font-semibold text-slate-200 mb-2">
            Everyday words and phrases to record{' '}
            <span className="font-normal text-slate-400">
              — pick one, make its hand shape, then capture. The glove reads finger bends only, not movement, so a
              phrase gets one hand shape of your choice as its shortcut.
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {EVERYDAY_WORDS.map((w) => (
              <button
                key={w.word}
                onClick={() => {
                  setGestureToken(w.word.toUpperCase());
                  setGestureTitle(`Word sign: ${w.word}`);
                  setGestureDescription(w.hint);
                }}
                title={w.hint}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  gestureToken.toLowerCase() === w.word
                    ? 'bg-signal-600 text-white border-signal-500'
                    : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-signal-500'
                }`}
              >
                {w.word}
              </button>
            ))}
          </div>
        </div>

        {/* Live Glove Sensor Monitor Ribbon */}
        <div className="grid grid-cols-5 gap-2 sm:gap-3 bg-slate-950/60 p-3 rounded-2xl border border-slate-800">
          {fingerKeys.map((k) => {
            const f = calibration[k];
            const liveVal = currentSensors[k as keyof SensorReading];
            const isFlexed = liveVal > f.threshold;
            const capturedVal = capturedSnapshot ? capturedSnapshot[k as keyof SensorReading] : null;

            return (
              <div key={k} className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-center space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-300">{f.name}</span>
                  <span className="font-mono text-signal-400 font-semibold">A{pinMap.indexOf(k as FingerKey)}</span>
                </div>
                <div className="text-xl font-black font-mono text-white"><AnimatedNumber value={liveVal} /></div>
                {capturedVal !== null && (
                  <div className="text-[10px] text-signal-300 font-mono">
                    Target: <strong>{capturedVal}</strong>
                  </div>
                )}
                <div
                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md ${
                    isFlexed
                      ? 'bg-signal-500/20 text-signal-300 border border-signal-500/30'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  {isFlexed ? 'FLEXED' : 'OPEN'}
                </div>
              </div>
            );
          })}
        </div>

        {/* Recording Config & Match Testing */}
        {capturedSnapshot ? (
          <div className="bg-slate-950/80 rounded-2xl p-4 border border-ink-500/40 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-xs font-bold text-signal-400">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Pose Captured! Configure Your ASL_RULES Dictionary Entry:</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400">Tolerance Margin:</span>
                <select
                  value={tolerance}
                  onChange={(e) => setTolerance(Number(e.target.value))}
                  className="bg-slate-900 border border-slate-700 text-white text-xs rounded-lg px-2 py-1 focus:outline-hidden"
                >
                  <option value={40}>Tight (±40 ADC)</option>
                  <option value={65}>Balanced (±65 ADC - Recommended)</option>
                  <option value={90}>Relaxed (±90 ADC)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="gesture-token"
                  className="text-[11px] font-semibold text-slate-300 flex items-center justify-between mb-1"
                >
                  <span>Letter, word or phrase</span>
                  <span className="font-normal text-slate-500 tabular-nums">{gestureToken.length}/40</span>
                </label>
                <input
                  id="gesture-token"
                  type="text"
                  maxLength={40}
                  value={gestureToken}
                  // Letters, numbers, spaces and simple punctuation only: the name is also used in
                  // the glove sketch's Serial.println("...") and as the cloud sync key.
                  onChange={(e) =>
                    setGestureToken(
                      e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9 '!?.,-]/g, '')
                        .replace(/\s{2,}/g, ' ')
                        .slice(0, 40)
                    )
                  }
                  placeholder="e.g. HELLO, NICE TO MEET YOU"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold font-mono text-signal-400 focus:outline-hidden focus:border-signal-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Gesture Title
                </label>
                <input
                  type="text"
                  value={gestureTitle}
                  onChange={(e) => setGestureTitle(e.target.value)}
                  placeholder="e.g. I Love You Sign"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-hidden focus:border-signal-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Physical Finger Description
                </label>
                <input
                  type="text"
                  value={gestureDescription}
                  onChange={(e) => setGestureDescription(e.target.value)}
                  placeholder="e.g. Thumb & pinky wide, index straight"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-hidden focus:border-signal-500"
                />
              </div>
            </div>

            {/* Warn when the recorded hand shape is already a built-in letter or word sign */}
            {(() => {
              const clash = evaluateSensors(capturedSnapshot, [...STANDARD_ASL_RULES, ...WORD_SIGN_RULES]).detectedLetter;
              if (!clash || clash.toLowerCase() === gestureToken.trim().toLowerCase()) return null;
              return (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/40 text-[12px] text-amber-200">
                  This hand shape is already <strong>{clash.toUpperCase()}</strong>. If you save it as{' '}
                  <strong>{gestureToken || 'this sign'}</strong>, the glove will read it instead of {clash.toUpperCase()}.
                  Try a hand shape that isn't a letter, or delete the sign later to get {clash.toUpperCase()} back.
                </div>
              );
            })()}

            {/* Real-time Match Meter against Live Hand */}
            <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">Live Match Verification:</span>
                <span
                  className={`font-bold font-mono px-2 py-0.5 rounded-full text-[10px] ${
                    liveMatchStatus.matches
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-signal-500/20 text-signal-300 border border-signal-500/40'
                  }`}
                >
                  {liveMatchStatus.matches
                    ? 'MATCH CONFIRMED (100%)'
                    : `Matching ${liveMatchStatus.matchPercent}%`}
                </span>
              </div>

              <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    liveMatchStatus.matches ? 'bg-emerald-400' : 'bg-signal-400'
                  }`}
                  style={{ width: `${liveMatchStatus.matchPercent}%` }}
                />
              </div>

              <div className="grid grid-cols-5 gap-1.5 text-[10px]">
                {liveMatchStatus.criteria.map((c) => (
                  <div
                    key={c.finger}
                    className={`px-1.5 py-1 rounded text-center font-mono ${
                      c.passed
                        ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/60'
                        : 'bg-slate-950 text-slate-400 border border-slate-800'
                    }`}
                  >
                    {c.finger}: {c.passed ? '✓' : `Δ${c.diff}`}
                  </div>
                ))}
              </div>
            </div>

            {/* Generated Condition Code Preview */}
            <div className="space-y-1">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                Generated Arduino Condition Code:
              </span>
              <pre className="p-2.5 bg-slate-950 rounded-xl text-[11px] font-mono text-signal-300 border border-slate-800 overflow-x-auto">
                if ({generateConditionCode(capturedSnapshot, tolerance)}) {'{'}
                {'\n'}  Serial.println("{gestureToken.trim().toLowerCase()}");{'\n'}{'}'}
              </pre>
            </div>

            {/* Save Button */}
            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => setCapturedSnapshot(null)}
                className="px-3 py-1.5 rounded-xl text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Cancel / Retake
              </button>

              <button
                onClick={handleSaveCustomRule}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all flex items-center gap-2 cursor-pointer"
              >
                {savedSuccess ? (
                  <>
                    <Check className="w-4 h-4 text-white" />
                    <span>Saved to ASL_RULES Dictionary!</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Save Custom Rule to ASL_RULES &amp; Sync</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 bg-slate-950/40 rounded-2xl border border-slate-800/80 text-center space-y-1.5">
            <p className="text-xs text-slate-300">
              Form your custom sign with the glove or move the simulator sliders, then click{' '}
              <strong>"Snapshot Current Pose"</strong> or <strong>"3s Steady Capture"</strong> above.
            </p>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* SECTION 2: SAVED CUSTOM GESTURES LIBRARY (DICTIONARY MANAGER) */}
      {/* ========================================================================= */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-ink-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Your Custom ASL Gestures ({customRulesList.length})
            </h3>
            {customRulesList.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-ink-100 text-ink-800">
                Active in Translator &amp; 3D Model
              </span>
            )}
          </div>

          {customRulesList.length > 0 && (
            <button
              onClick={handleClearAll}
              className="text-xs text-rose-600 hover:text-rose-700 font-semibold cursor-pointer"
            >
              Clear Custom Gestures
            </button>
          )}
        </div>

        {customRulesList.length === 0 ? (
          <div className="p-6 bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-center space-y-1">
            <p className="text-xs font-semibold text-slate-700">No custom gestures recorded yet.</p>
            <p className="text-[11px] text-slate-500">
              Use the recorder above to add custom signs like "ILY", "OK", "PEACE", or custom letters to your dictionary.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {customRulesList.map((rule) => {
              const s = rule.sampleSensors;
              return (
                <div
                  key={rule.letter}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 hover:border-ink-300 transition-all space-y-3 shadow-2xs"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="px-2.5 py-1 rounded-lg text-xs font-black font-mono bg-ink-600 text-white uppercase">
                        {rule.letter}
                      </span>
                      <h4 className="text-xs font-bold text-slate-900 mt-1.5">
                        {rule.title || `Sign: ${rule.letter}`}
                      </h4>
                    </div>

                    <button
                      onClick={() => handleDeleteRule(rule.letter)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-white transition-colors cursor-pointer"
                      title="Delete rule"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-600 line-clamp-2">
                    {rule.description}
                  </p>

                  <div className="p-2 bg-white rounded-xl border border-slate-200 text-[10px] font-mono text-slate-600 space-y-0.5">
                    <div className="flex justify-between">
                      <span>A0(Thumb): <strong>{s.a}</strong></span>
                      <span>A1(Index): <strong>{s.c}</strong></span>
                      <span>A2(Mid): <strong>{s.d}</strong></span>
                    </div>
                    <div className="flex justify-between">
                      <span>A3(Ring): <strong>{s.b}</strong></span>
                      <span>A4(Pinky): <strong>{s.e}</strong></span>
                    </div>
                  </div>

                  <button
                    onClick={() => handleApplyToSimulator(rule)}
                    className="w-full py-1.5 px-3 rounded-xl text-xs font-semibold bg-white hover:bg-ink-50 text-ink-700 border border-ink-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3 h-3 text-ink-600 fill-ink-600" />
                    <span>Test Pose in 3D Hand</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* SECTION 3: 2-STEP HARDWARE CALIBRATION WIZARD */}
      {/* ========================================================================= */}
      <div className="space-y-4 border-t border-slate-100 pt-5">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Hardware Sensor Range Calibration
          </h3>
          <p className="text-xs text-slate-500">
            Capture your physical hand baseline to calculate personalized flex thresholds.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Step 1: Open Flat Hand */}
          <div
            className={`p-5 rounded-3xl border transition-all ${
              calibStep === 'flat'
                ? 'bg-signal-50/70 border-signal-300 ring-2 ring-signal-200 shadow-sm'
                : 'bg-slate-50 border-slate-200 opacity-80'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-signal-100 text-signal-800 uppercase">
                Step 1: Open Hand Baseline
              </span>
              {calibStep !== 'flat' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
            </div>

            <h3 className="text-sm font-bold text-slate-900">Hold Hand Completely Flat</h3>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Keep fingers straight and unbent so the sensors read their baseline resistance.
            </p>

            <button
              onClick={handleCaptureFlat}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-signal-600 hover:bg-signal-700 text-white shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Hand className="w-4 h-4" />
              Capture Open Hand Readings
            </button>
          </div>

          {/* Step 2: Tight Fist */}
          <div
            className={`p-5 rounded-3xl border transition-all ${
              calibStep === 'fist'
                ? 'bg-ink-50/70 border-ink-300 ring-2 ring-ink-200 shadow-sm'
                : calibStep === 'done'
                ? 'bg-slate-50 border-slate-200'
                : 'bg-slate-50/50 border-slate-200 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-ink-100 text-ink-800 uppercase">
                Step 2: Tight Fist Max Bend
              </span>
              {calibStep === 'done' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
            </div>

            <h3 className="text-sm font-bold text-slate-900">Close Hand into a Tight Fist</h3>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Curl all 5 fingers tightly to measure the maximum flexion resistance on each pin.
            </p>

            <button
              onClick={handleCaptureFist}
              disabled={calibStep === 'flat'}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-ink-600 hover:bg-ink-700 disabled:opacity-40 text-white shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Activity className="w-4 h-4" />
              Capture Fist Readings &amp; Calculate Thresholds
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 4: EXPORT CALIBRATED ARDUINO SKETCH (.INO) */}
      {/* ========================================================================= */}
      <div className="p-5 bg-slate-900 text-white rounded-3xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FileCode className="w-5 h-5 text-signal-400" />
              <h3 className="text-sm font-bold text-white">
                Export Calibrated Arduino Code (.ino)
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Includes calibrated thresholds, authentic ASL alphabet rules, and your{' '}
              <strong className="text-signal-300">{customRulesList.length} custom gesture(s)</strong>.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyCode}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Code'}</span>
            </button>
            <button
              onClick={handleDownloadIno}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-signal-600 hover:bg-signal-500 text-white shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .ino</span>
            </button>
          </div>
        </div>

        <pre className="p-3 bg-slate-950 rounded-2xl text-[11px] font-mono text-slate-300 max-h-48 overflow-y-auto border border-slate-800 scrollbar-thin">
          {generateInoSketch()}
        </pre>
      </div>
    </div>
  );
};
