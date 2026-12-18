import React, { useState, useEffect } from 'react';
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
import { soundFx } from '../utils/soundEffects.ts';
import {
  saveCustomRuleToLocal,
  deleteCustomRuleFromLocal,
  loadCustomRules,
  clearAllCustomRules,
  getAllActiveRules,
  subscribeToRulesChange,
} from '../utils/aslRules.ts';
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

  // Generate full calibrated Arduino Sketch including corrected ASL rules + custom rules
  const generateInoSketch = (): string => {
    const { a, c, d, b, e } = calibration;
    const customRules = loadCustomRules();

    let customCodeBlocks = '';
    if (customRules.length > 0) {
      customCodeBlocks = `
  // ==========================================
  // USER RECORDED CUSTOM GESTURES (${customRules.length} Active)
  // ==========================================
` + customRules.map((cr) => {
        const s = cr.sampleSensors;
        return `  // Custom Sign: ${cr.title || cr.letter}
  if (abs(a - ${s.a}) <= 65 && abs(c - ${s.c}) <= 65 && abs(d - ${s.d}) <= 65 && abs(b - ${s.b}) <= 65 && abs(e - ${s.e}) <= 65) {
    Serial.println("${cr.letter}");
    delay(2000);
    return;
  }`;
      }).join('\n\n');
    }

    return `/*
 * Calibrated ASL Smart Glove Sketch
 * Generated by ASL Signal Translator Studio
 * Hardware Pins: A0=Thumb, A1=Index, A2=Middle, A3=Ring, A4=Little
 * Cross-Device Cloud Sync Enabled
 */

int a = 0; // Thumb  (A0)
int c = 0; // Index  (A1)
int d = 0; // Middle (A2)
int b = 0; // Ring   (A3)
int e = 0; // Little (A4)

// Calibrated Finger Thresholds
const int THRESH_THUMB  = ${a.threshold}; // Open: ${a.openVal}, Flexed: ${a.closedVal}
const int THRESH_INDEX  = ${c.threshold}; // Open: ${c.openVal}, Flexed: ${c.closedVal}
const int THRESH_MIDDLE = ${d.threshold}; // Open: ${d.openVal}, Flexed: ${d.closedVal}
const int THRESH_RING   = ${b.threshold}; // Open: ${b.openVal}, Flexed: ${b.closedVal}
const int THRESH_PINKY  = ${e.threshold}; // Open: ${e.openVal}, Flexed: ${e.closedVal}

void setup() {
  pinMode(A0, INPUT);
  pinMode(A1, INPUT);
  pinMode(A2, INPUT);
  pinMode(A3, INPUT);
  pinMode(A4, INPUT);
  Serial.begin(9600);
}

void loop() {
  a = analogRead(A0); // Thumb
  c = analogRead(A1); // Index
  d = analogRead(A2); // Middle
  b = analogRead(A3); // Ring
  e = analogRead(A4); // Pinky
${customCodeBlocks}

  // ==========================================
  // STANDARD CORRECTED ASL ALPHABET (Verified)
  // ==========================================

  // ASL 'A' (Fist, thumb upright alongside index)
  if (a < THRESH_THUMB && a > 800 && c > THRESH_INDEX && d > THRESH_MIDDLE && b > THRESH_RING && e > THRESH_PINKY) {
    Serial.println("a");
    delay(2000);
  }
  // ASL 'B' (Four fingers flat upright, thumb across palm)
  else if (a > THRESH_THUMB && c < THRESH_INDEX && d < THRESH_MIDDLE && b < THRESH_RING && e < THRESH_PINKY) {
    Serial.println("b");
    delay(2000);
  }
  // ASL 'D' (Index straight up, others meet thumb in loop)
  else if (a > THRESH_THUMB && c < THRESH_INDEX && d > THRESH_MIDDLE && b > THRESH_RING && e > THRESH_PINKY) {
    Serial.println("d");
    delay(2000);
  }
  // ASL 'E' (Clawed fingers resting on tucked thumb)
  else if (a > 920 && c > 920 && d > 920 && b > 920 && e > 920) {
    Serial.println("e");
    delay(2000);
  }
  // ASL 'F' (Thumb & index touching, middle/ring/pinky straight)
  else if (a > THRESH_THUMB && c > THRESH_INDEX && d < THRESH_MIDDLE && b < THRESH_RING && e < THRESH_PINKY) {
    Serial.println("f");
    delay(2000);
  }
  // ASL 'G' (Index & thumb extended horizontally parallel)
  else if (a >= 840 && a < THRESH_THUMB && c < THRESH_INDEX && d > THRESH_MIDDLE && b > THRESH_RING && e > THRESH_PINKY) {
    Serial.println("g");
    delay(2000);
  }
  // ASL 'H' (Index & middle extended horizontally side-by-side)
  else if (a > THRESH_THUMB && c < THRESH_INDEX && d < THRESH_MIDDLE && b > THRESH_RING && e > THRESH_PINKY) {
    Serial.println("h");
    delay(2000);
  }
  // ASL 'I' (Pinky straight up, other fingers in fist)
  else if (a > THRESH_THUMB && c > THRESH_INDEX && d > THRESH_MIDDLE && b > THRESH_RING && e < THRESH_PINKY) {
    Serial.println("i");
    delay(2000);
  }
  // ASL 'L' (Index straight up, thumb at 90 deg forming L)
  else if (a < 820 && c < THRESH_INDEX && d > THRESH_MIDDLE && b > THRESH_RING && e > THRESH_PINKY) {
    Serial.println("l");
    delay(2000);
  }
  // ASL 'Q' (Downward pinching G pointing toward ground)
  else if (a < 840 && c < THRESH_INDEX && d > THRESH_MIDDLE && b > THRESH_RING && e > THRESH_PINKY) {
    Serial.println("q");
    delay(2000);
  }
  // ASL 'R' (Crossed index & middle fingers)
  else if (a > THRESH_THUMB && c >= 860 && c <= 895 && d >= 860 && d <= 895 && b > THRESH_RING && e > THRESH_PINKY) {
    Serial.println("r");
    delay(2000);
  }
  // ASL 'T' (Fist with thumb tucked under index finger only)
  else if (a >= 860 && a <= 915 && c > THRESH_INDEX && d > THRESH_MIDDLE && b > THRESH_RING && e > THRESH_PINKY) {
    Serial.println("t");
    delay(2000);
  }
  // ASL 'U' (Index & middle upright pressed tightly together)
  else if (a > THRESH_THUMB && c >= 835 && c < 860 && d >= 835 && d < 860 && b > THRESH_RING && e > THRESH_PINKY) {
    Serial.println("u");
    delay(2000);
  }
  // ASL 'V' (Index & middle upright in peace sign / spread wide)
  else if (a > THRESH_THUMB && c < 835 && d < 835 && b > THRESH_RING && e > THRESH_PINKY) {
    Serial.println("v");
    delay(2000);
  }
  // ASL 'W' (Index, middle, ring straight up)
  else if (a > THRESH_THUMB && c < THRESH_INDEX && d < THRESH_MIDDLE && b < THRESH_RING && e > THRESH_PINKY) {
    Serial.println("w");
    delay(2000);
  }
  // ASL 'Y' (Thumb & pinky extended wide, others folded)
  else if (a < 850 && c > THRESH_INDEX && d > THRESH_MIDDLE && b > THRESH_RING && e < THRESH_PINKY) {
    Serial.println("y");
    delay(2000);
  }
  // ASL 'Z' (Index pointing stylus tracing Z, others in fist)
  else if (a >= 875 && a <= 925 && c < THRESH_INDEX && d > THRESH_MIDDLE && b > THRESH_RING && e > THRESH_PINKY) {
    Serial.println("z");
    delay(2000);
  }

  delay(50);
}
`;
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
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-6">
      {/* Header with Cross-Device Sync Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Sensor Calibration &amp; Gesture Studio
              </h2>
              {user && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <Cloud className="w-3 h-3 text-emerald-600" />
                  Cloud Sync Active ({user.displayName || 'Google User'})
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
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

      {/* ========================================================================= */}
      {/* SECTION 1: RECORD CUSTOM GESTURE (FEATURE PROMINENTLY POSITIONED) */}
      {/* ========================================================================= */}
      <div className="bg-linear-to-br from-indigo-900 via-slate-900 to-sky-950 text-white rounded-3xl p-5 sm:p-6 shadow-md border border-indigo-800/60 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center border border-sky-500/30">
                <Sparkles className="w-4 h-4 text-sky-300 animate-pulse" />
              </div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Record Custom Glove Gesture
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-400/30">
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
              <Hand className="w-4 h-4 text-sky-400" />
              <span>Snapshot Current Pose</span>
            </button>

            <button
              onClick={handleTimedRecord}
              disabled={isRecording}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white transition-all flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
            >
              <Radio className={`w-4 h-4 ${isRecording ? 'animate-ping' : ''}`} />
              <span>
                {countdown !== null ? `Hold Steady (${countdown}s)...` : '3s Steady Capture'}
              </span>
            </button>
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
                  <span className="font-mono text-sky-400 font-semibold">{f.pin}</span>
                </div>
                <div className="text-xl font-black font-mono text-white">{liveVal}</div>
                {capturedVal !== null && (
                  <div className="text-[10px] text-sky-300 font-mono">
                    Target: <strong>{capturedVal}</strong>
                  </div>
                )}
                <div
                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md ${
                    isFlexed
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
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
          <div className="bg-slate-950/80 rounded-2xl p-4 border border-indigo-500/40 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-xs font-bold text-sky-400">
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
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Gesture Key / Letter
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={gestureToken}
                  onChange={(e) => setGestureToken(e.target.value.toUpperCase())}
                  placeholder="e.g. ILY, CH, OK, HELLO"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold font-mono text-sky-400 focus:outline-hidden focus:border-sky-500"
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
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-hidden focus:border-sky-500"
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
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-hidden focus:border-sky-500"
                />
              </div>
            </div>

            {/* Real-time Match Meter against Live Hand */}
            <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">Live Match Verification:</span>
                <span
                  className={`font-bold font-mono px-2 py-0.5 rounded-full text-[10px] ${
                    liveMatchStatus.matches
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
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
                    liveMatchStatus.matches ? 'bg-emerald-400' : 'bg-amber-400'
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
              <pre className="p-2.5 bg-slate-950 rounded-xl text-[11px] font-mono text-sky-300 border border-slate-800 overflow-x-auto">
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
            <Layers className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Your Custom ASL Gestures ({customRulesList.length})
            </h3>
            {customRulesList.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">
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
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 hover:border-indigo-300 transition-all space-y-3 shadow-2xs"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="px-2.5 py-1 rounded-lg text-xs font-black font-mono bg-indigo-600 text-white uppercase">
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
                    className="w-full py-1.5 px-3 rounded-xl text-xs font-semibold bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3 h-3 text-indigo-600 fill-indigo-600" />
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
                ? 'bg-sky-50/70 border-sky-300 ring-2 ring-sky-200 shadow-sm'
                : 'bg-slate-50 border-slate-200 opacity-80'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 uppercase">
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
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-sky-600 hover:bg-sky-700 text-white shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Hand className="w-4 h-4" />
              Capture Open Hand Readings
            </button>
          </div>

          {/* Step 2: Tight Fist */}
          <div
            className={`p-5 rounded-3xl border transition-all ${
              calibStep === 'fist'
                ? 'bg-indigo-50/70 border-indigo-300 ring-2 ring-indigo-200 shadow-sm'
                : calibStep === 'done'
                ? 'bg-slate-50 border-slate-200'
                : 'bg-slate-50/50 border-slate-200 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 uppercase">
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
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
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
              <FileCode className="w-5 h-5 text-sky-400" />
              <h3 className="text-sm font-bold text-white">
                Export Calibrated Arduino Code (.ino)
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Includes calibrated thresholds, authentic ASL alphabet rules, and your{' '}
              <strong className="text-sky-300">{customRulesList.length} custom gesture(s)</strong>.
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
              className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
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
