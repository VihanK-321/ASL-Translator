import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { LoginScreen } from './components/LoginScreen.tsx';
import { Hand3DVisualizer } from './components/Hand3DVisualizer.tsx';
import { SensorControlPanel } from './components/SensorControlPanel.tsx';
import { WebSerialConnector } from './components/WebSerialConnector.tsx';
import { TranslationPanel } from './components/TranslationPanel.tsx';
import { ArduinoCodeViewer } from './components/ArduinoCodeViewer.tsx';
import { TwoWayIntercom } from './components/TwoWayIntercom.tsx';
import { ASLTrainer } from './components/ASLTrainer.tsx';
import { SensorCalibrationStudio } from './components/SensorCalibrationStudio.tsx';
import { AdminConsole } from './components/AdminConsole.tsx';
import { soundFx } from './utils/soundEffects.ts';
import { SensorReading, TranslationToken, ASLRule } from './types.ts';
import {
  DEFAULT_SENSORS,
  evaluateSensors,
  getAllActiveRules,
  subscribeToRulesChange,
} from './utils/aslRules.ts';
import {
  broadcastLiveGloveState,
  subscribeToLiveGloveStream,
} from './utils/firebaseSync.ts';
import {
  Sparkles,
  LogOut,
  User,
  Radio,
  Sliders,
  HelpCircle,
  Trophy,
  Volume2,
  VolumeX,
  Cloud,
  Layers,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';

function ASLTranslatorApp() {
  const { user, logOut, isGuest, isLocalMode, isAdmin, authNotice, clearAuthNotice, signInWithGoogle } =
    useAuth();
  const [sensors, setSensors] = useState<SensorReading>(DEFAULT_SENSORS);
  const [studyLetter, setStudyLetter] = useState<string>('A');
  const [tokens, setTokens] = useState<TranslationToken[]>([]);
  const [lastEmittedLetter, setLastEmittedLetter] = useState<string | null>(null);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [dismissedNotice, setDismissedNotice] = useState(false);
  const [activeTab, setActiveTab] = useState<'glove' | 'intercom' | 'trainer' | 'calibration' | 'admin'>('glove');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [activeRules, setActiveRules] = useState<ASLRule[]>(getAllActiveRules());
  const [isMirrorReceiver, setIsMirrorReceiver] = useState(false);
  const lastEmitTimeRef = useRef<number>(0);
  const lastBroadcastTimeRef = useRef<number>(0);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundFx.enabled = next;
    if (next) soundFx.playLetterBlip();
  };

  // Keep rules synced in real-time
  useEffect(() => {
    setActiveRules(getAllActiveRules());
    const unsub = subscribeToRulesChange(() => {
      setActiveRules(getAllActiveRules());
    });
    return unsub;
  }, []);

  // Cross-device live broadcast (throttled at 120ms to prevent quota exhaustion)
  useEffect(() => {
    if (!user || user.isLocalMode || isMirrorReceiver) return;
    const now = Date.now();
    if (now - lastBroadcastTimeRef.current > 150) {
      lastBroadcastTimeRef.current = now;
      broadcastLiveGloveState(sensors, lastEmittedLetter);
    }
  }, [sensors, lastEmittedLetter, user, isMirrorReceiver]);

  // Mirror receiver mode: listen to glove stream broadcasted from user's primary glove station
  useEffect(() => {
    if (!user || user.isLocalMode || !isMirrorReceiver) return;
    const unsub = subscribeToLiveGloveStream((payload) => {
      updateSensors(payload.sensors);
      if (payload.detectedLetter) {
        setStudyLetter(payload.detectedLetter.toUpperCase());
      }
    });
    return unsub;
  }, [user, isMirrorReceiver]);

  // When a letter arrives already decoded (glove sketch, simulator buttons), that letter
  // is the truth. We still move the sensor view to its sample pose for the 3D hand, but we
  // must NOT re-detect from that sample — several samples also satisfy an earlier rule,
  // which used to add a second, wrong letter and display it instead.
  const [receivedLetter, setReceivedLetter] = useState<string | null>(null);

  // Evaluate current sensor readings against user dictionary
  const { detectedLetter: evaluatedLetter } = evaluateSensors(sensors, activeRules);
  const detectedLetter = receivedLetter ?? evaluatedLetter;

  // Any sensor change that doesn't come from a received letter (raw CSV stream, sliders,
  // trainer, calibration) switches back to live detection.
  const updateSensors = useCallback((next: SensorReading) => {
    setReceivedLetter(null);
    setSensors(next);
  }, []);

  // Raw-sensor mode: add a letter only after the pose is held steady, so transitions
  // between signs don't produce stray letters. While a raw stream keeps arriving, a held
  // sign repeats every 2.5 s, like the sketch's delay(2500).
  const HOLD_MS = 700;
  const REPEAT_MS = 2500;
  const holdRef = useRef<{ letter: string | null; emittedAt: number }>({ letter: null, emittedAt: 0 });

  const emitDetected = useCallback(
    (letter: string, snapshot: SensorReading) => {
      holdRef.current = { letter, emittedAt: Date.now() };
      setStudyLetter(letter.toUpperCase()); // keep the 3D hand on the letter just detected
      setLastEmittedLetter(letter);
      lastEmitTimeRef.current = Date.now();
      soundFx.playLetterBlip();
      setTokens((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random()}`,
          letter,
          timestamp: new Date(),
          source: 'stream',
          sensorSnapshot: { ...snapshot },
        },
      ]);
    },
    []
  );

  const sensorsRef = useRef(sensors);
  sensorsRef.current = sensors;

  useEffect(() => {
    holdRef.current = { letter: evaluatedLetter, emittedAt: 0 };
    if (receivedLetter || !evaluatedLetter) return;
    const t = setTimeout(() => emitDetected(evaluatedLetter, sensorsRef.current), HOLD_MS);
    return () => clearTimeout(t);
  }, [evaluatedLetter, receivedLetter, emitDetected]);

  useEffect(() => {
    const h = holdRef.current;
    if (receivedLetter || !evaluatedLetter || h.letter !== evaluatedLetter || !h.emittedAt) return;
    if (Date.now() - h.emittedAt >= REPEAT_MS) emitDetected(evaluatedLetter, sensors);
  }, [sensors, evaluatedLetter, receivedLetter, emitDetected]);

  // Handle hardware serial or simulated incoming letters
  const handleLetterReceived = useCallback(
    (letter: string, source: 'serial' | 'simulator') => {
      const matchedRule = activeRules.find((r) => r.letter.toLowerCase() === letter.toLowerCase());
      if (matchedRule) {
        setSensors(matchedRule.sampleSensors);
      }
      setReceivedLetter(letter.toLowerCase());
      setStudyLetter(letter.toUpperCase());
      setLastEmittedLetter(letter.toLowerCase());
      lastEmitTimeRef.current = Date.now();
      soundFx.playLetterBlip();

      setTokens((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random()}`,
          letter: letter.toLowerCase(),
          timestamp: new Date(),
          source,
          sensorSnapshot: matchedRule ? matchedRule.sampleSensors : DEFAULT_SENSORS,
        },
      ]);
    },
    [activeRules]
  );

  // Raw CSV readings from the glove: switch to live detection.
  const handleSensorsReceived = updateSensors;

  const handleAddSpace = () => {
    setTokens((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random()}`,
        letter: ' ',
        timestamp: new Date(),
        source: 'simulator',
        sensorSnapshot: { ...sensors },
      },
    ]);
  };

  const handleBackspace = () => {
    setTokens((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setTokens([]);
    setLastEmittedLetter(null);
  };

  const handleManualAddLetter = (char: string) => {
    handleLetterReceived(char, 'simulator');
  };

  const handleEmitLetter = useCallback(
    (letter: string) => {
      handleLetterReceived(letter, 'simulator');
    },
    [handleLetterReceived]
  );

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* Top Application Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-xs">
              <Radio className="w-5 h-5 text-white animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 tracking-tight">
                  ASL Signal Translator
                </h1>
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-100 text-sky-800 border border-sky-200">
                  9600 Baud • 5 ADC Pins
                </span>
                {user && !user.isLocalMode && (
                  <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <Cloud className="w-3 h-3 text-emerald-600" />
                    Cloud Synced
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 hidden sm:block">
                Hardware Flex Glove Interpreter &amp; Cross-Device ASL Studio
              </p>
            </div>
          </div>

          {/* User Account Bar & Quick Controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={toggleSound}
              className={`p-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                soundEnabled
                  ? 'bg-sky-50 border-sky-200 text-sky-700'
                  : 'bg-slate-100 border-slate-200 text-slate-400'
              }`}
              title={soundEnabled ? 'Mute audio' : 'Enable audio'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              onClick={() => setShowGuideModal(true)}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
              title="Help & Arduino Wiring Guide"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <a
              href={typeof window !== 'undefined' ? window.location.href : '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl text-slate-500 hover:text-sky-600 hover:bg-sky-50 border border-slate-200 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
              title="Open in Dedicated Standalone Tab (Full USB Serial Access)"
            >
              <ExternalLink className="w-4 h-4" />
              <span className="hidden sm:inline">Direct Tab</span>
            </a>

            {user ? (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                <div className="w-8 h-8 rounded-full bg-linear-to-tr from-sky-500 to-indigo-600 text-white flex items-center justify-center font-bold text-xs uppercase shadow-xs shrink-0 overflow-hidden">
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    user.displayName?.[0] || user.email?.[0] || <User className="w-4 h-4" />
                  )}
                </div>
                <div className="hidden lg:flex flex-col text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-800 truncate max-w-28">
                      {user.displayName || 'Glove Student'}
                    </span>
                    {isAdmin && (
                      <span className="px-1.5 py-0.5 rounded-md bg-purple-100 text-purple-700 text-[9px] font-black uppercase border border-purple-200">
                        Admin
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono truncate max-w-32">
                    {user.email || (user.isLocalMode ? 'Local Session' : 'Guest Student')}
                  </span>
                </div>

                <button
                  onClick={logOut}
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Tab Navigation Ribbon */}
        <div className="border-t border-slate-100 bg-slate-50/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto py-1.5 scrollbar-none">
            <button
              onClick={() => setActiveTab('glove')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'glove'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Glove Translator Studio</span>
            </button>

            <button
              onClick={() => setActiveTab('intercom')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'intercom'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Two-Way Intercom (Voice &lt;-&gt; Sign)</span>
            </button>

            <button
              onClick={() => setActiveTab('trainer')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'trainer'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>ASL Learning &amp; Speed Trainer</span>
            </button>

            <button
              onClick={() => setActiveTab('calibration')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'calibration'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Calibration &amp; Custom Gestures</span>
            </button>

            <button
              onClick={() => setActiveTab('admin')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'admin'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'text-purple-700 hover:text-purple-900 hover:bg-purple-100/70 bg-purple-50/70 border border-purple-200/60'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
              <span>Admin Console</span>
              {isAdmin && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              )}
            </button>
          </div>
        </div>

        {/* Informational Banner for Local Mode with 1-Click Google Upgrade */}
        {isLocalMode && !dismissedNotice && (
          <div className="bg-sky-50 border-t border-sky-100 px-4 sm:px-6 py-2 flex items-center justify-between text-xs text-sky-800">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse shrink-0" />
              <span>
                Running in <strong>Local Session Mode</strong>. All glove controls, real-time translations, speech synthesis, and local custom gestures are fully active!
              </span>
            </div>
            <div className="flex items-center gap-2 ml-4 shrink-0">
              <button
                onClick={signInWithGoogle}
                className="px-2.5 py-1 bg-white hover:bg-sky-100 text-sky-700 font-bold text-xs rounded-lg border border-sky-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Cloud className="w-3.5 h-3.5 text-sky-600" />
                <span>Sync with Google</span>
              </button>
              <button
                onClick={() => {
                  setDismissedNotice(true);
                  clearAuthNotice();
                }}
                className="text-slate-400 hover:text-slate-700 font-semibold text-xs ml-1"
              >
                ✕
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Workspace Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* VIEW 1: GLOVE TRANSLATOR STUDIO */}
        {activeTab === 'glove' && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column (5 cols): 3D Glove Visualizer & Web Serial Hardware Port */}
              <div className="lg:col-span-5 space-y-6">
                <Hand3DVisualizer
                  sensors={sensors}
                  detectedLetter={detectedLetter}
                  targetLetter={studyLetter}
                  onLetterSelect={handleEmitLetter}
                />
                <WebSerialConnector
                  onLetterReceived={handleLetterReceived}
                  onSensorsReceived={handleSensorsReceived}
                />
              </div>

              {/* Right Column (7 cols): English Translation Transcriber & Analog Sensor Controls */}
              <div className="lg:col-span-7 space-y-6">
                <TranslationPanel
                  currentLetter={detectedLetter}
                  sensorSnapshot={sensors}
                  tokenHistory={tokens}
                  onAddSpace={handleAddSpace}
                  onBackspace={handleBackspace}
                  onClear={handleClear}
                  onAddLetter={handleManualAddLetter}
                />
                <SensorControlPanel
                  sensors={sensors}
                  onChange={updateSensors}
                  detectedLetter={detectedLetter}
                  onEmitLetter={handleEmitLetter}
                />
              </div>
            </div>

            {/* Full Width Bottom Section: User's C++ Arduino Code Inspector */}
            <div className="w-full">
              <ArduinoCodeViewer sensors={sensors} detectedLetter={detectedLetter} />
            </div>
          </>
        )}

        {/* VIEW 2: TWO-WAY INTERCOM (SPEECH -> 3D SIGN) */}
        {activeTab === 'intercom' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-6">
              <Hand3DVisualizer
                sensors={sensors}
                detectedLetter={detectedLetter}
                targetLetter={studyLetter}
                onLetterSelect={handleEmitLetter}
              />
              <WebSerialConnector
                onLetterReceived={handleLetterReceived}
                onSensorsReceived={handleSensorsReceived}
              />
            </div>

            <div className="lg:col-span-7 space-y-6">
              <TwoWayIntercom onFingerspellLetter={handleEmitLetter} />
            </div>
          </div>
        )}

        {/* VIEW 3: ASL LEARNING & SPEED TRAINER */}
        {activeTab === 'trainer' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-6">
              <Hand3DVisualizer
                sensors={sensors}
                detectedLetter={detectedLetter}
                targetLetter={studyLetter}
                onLetterSelect={handleEmitLetter}
              />
              <SensorControlPanel
                sensors={sensors}
                onChange={updateSensors}
                detectedLetter={detectedLetter}
                onEmitLetter={handleEmitLetter}
              />
            </div>

            <div className="lg:col-span-7 space-y-6">
              <ASLTrainer
                currentDetectedLetter={detectedLetter}
                sensors={sensors}
                onSetSensorsToSample={updateSensors}
                onEmitLetter={handleEmitLetter}
                onSelectStudyLetter={setStudyLetter}
              />
            </div>
          </div>
        )}

        {/* VIEW 4: SENSOR CALIBRATION STUDIO */}
        {activeTab === 'calibration' && (
          <div className="space-y-6">
            <SensorCalibrationStudio
              currentSensors={sensors}
              onSetSensors={updateSensors}
              onRulesUpdated={() => setActiveRules(getAllActiveRules())}
            />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6">
                <Hand3DVisualizer
                  sensors={sensors}
                  detectedLetter={detectedLetter}
                  targetLetter={studyLetter}
                  onLetterSelect={handleEmitLetter}
                />
              </div>
              <div className="lg:col-span-6">
                <SensorControlPanel
                  sensors={sensors}
                  onChange={updateSensors}
                  detectedLetter={detectedLetter}
                  onEmitLetter={handleEmitLetter}
                />
              </div>
            </div>
          </div>
        )}

        {/* VIEW 5: ADMIN CONSOLE */}
        {activeTab === 'admin' && (
          <AdminConsole />
        )}
      </main>

      {/* Help / Guide Modal */}
      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-600" />
                How the ASL Translator Works
              </h3>
              <button
                onClick={() => setShowGuideModal(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-semibold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="text-xs text-slate-600 space-y-3 leading-relaxed">
              <p>
                <strong>1. Pin Mapping:</strong> The Arduino loop reads five flex analog inputs:
                <br />
                <code className="text-sky-700 font-mono">A0</code> (Thumb / a),{' '}
                <code className="text-teal-700 font-mono">A1</code> (Index / c),{' '}
                <code className="text-emerald-700 font-mono">A2</code> (Middle / d),{' '}
                <code className="text-amber-700 font-mono">A3</code> (Ring / b),{' '}
                <code className="text-purple-700 font-mono">A4</code> (Pinky / e).
              </p>
              <p>
                <strong>2. Real Hardware &amp; USB Serial:</strong> Click <em>"Connect Arduino Glove via USB"</em> to pipe live serial prints into written English directly using the Web Serial API at 9600 baud.
                <br />
                <span className="text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-medium mt-1 inline-block">
                  Note on "Permissions policy disallowed" error:
                </span>{' '}
                Inside embedded preview iframes, browsers sandbox Web Serial access. Simply click the <strong>"Direct Tab"</strong> button in the top header (or inside the glove panel) to run full-screen where Chrome/Edge allows USB COM ports, or use the <strong>"Local Bridge"</strong> mode.
              </p>
              <p>
                <strong>3. Simulator &amp; Presets:</strong> Click any letter button (A–Z) or custom sign (e.g. ILY) to immediately set the calibrated ADC flex resistance and test the translation.
              </p>
              <p>
                <strong>4. Record Custom Signs:</strong> Open the <em>"Calibration &amp; Custom Gestures"</em> tab to capture custom handshapes and save them to your dictionary.
              </p>
              <p>
                <strong>5. Cross-Device Sync:</strong> Sign in with Google to automatically synchronize your calibration thresholds, custom gestures, and translation history across all devices.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

function AppContent() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-300 gap-3">
        <div className="w-10 h-10 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-mono text-slate-400">Loading ASL Signal Studio...</span>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return <ASLTranslatorApp />;
}
