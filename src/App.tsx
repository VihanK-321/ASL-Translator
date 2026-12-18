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
import { SignalStage } from './components/SignalStage.tsx';
import { ScrollMotion } from './components/ScrollMotion.tsx';
import { AccessibilityPanel } from './components/AccessibilityPanel.tsx';
import { JumpMenu, BackToTop } from './components/PageNav.tsx';
import { useA11y } from './utils/a11y.ts';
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
  ExternalLink,
  Hand,
  MessageCircle,
  GraduationCap,
  Accessibility,
} from 'lucide-react';

type Tab = 'glove' | 'intercom' | 'trainer' | 'calibration';

const MODES: { id: Tab; label: string; hint: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'glove', label: 'Translate', hint: 'Glove to English', icon: Hand },
  { id: 'intercom', label: 'Talk', hint: 'Voice and sign', icon: MessageCircle },
  { id: 'trainer', label: 'Learn', hint: 'Practice letters', icon: GraduationCap },
  { id: 'calibration', label: 'Tune', hint: 'Calibrate and record', icon: Sliders },
];

function ASLTranslatorApp() {
  const { user, logOut, isGuest, isLocalMode, authNotice, clearAuthNotice, signInWithGoogle } =
    useAuth();
  const [sensors, setSensors] = useState<SensorReading>(DEFAULT_SENSORS);
  const [studyLetter, setStudyLetter] = useState<string>('A');
  const [tokens, setTokens] = useState<TranslationToken[]>([]);
  const [lastEmittedLetter, setLastEmittedLetter] = useState<string | null>(null);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [dismissedNotice, setDismissedNotice] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('glove');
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

  // App volume (beeps and spoken words), saved between visits.
  const [volume, setVolumeState] = useState(soundFx.volume);
  const previewTimerRef = useRef<number | null>(null);
  const setVolume = (v: number) => {
    soundFx.volume = v;
    setVolumeState(v);
    if (v > 0 && !soundEnabled) {
      setSoundEnabled(true);
      soundFx.enabled = true;
    }
    // Short preview beep once the slider settles, so you can hear the new level.
    if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = window.setTimeout(() => soundFx.playLetterBlip(), 180);
  };

  const [a11y] = useA11y();
  const [showA11y, setShowA11y] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  // Switch mode: start at the top and put focus on the page title so screen readers
  // and keyboard users land in the new mode.
  const switchMode = useCallback((tab: Tab) => {
    setActiveTab(tab);
    const reduce = document.documentElement.dataset.motion === 'reduce' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    requestAnimationFrame(() => document.getElementById('page-title')?.focus({ preventScroll: true }));
  }, []);

  // Keyboard shortcuts: 1–4 switch modes, Esc closes the help guide.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGuideModal(false);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const i = ['1', '2', '3', '4'].indexOf(e.key);
      if (i >= 0) {
        e.preventDefault();
        switchMode(MODES[i].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [switchMode]);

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

  // Letter being held but not yet counted, shown as a filling ring on the stage.
  const [holding, setHolding] = useState<{ letter: string; key: string } | null>(null);

  useEffect(() => {
    holdRef.current = { letter: evaluatedLetter, emittedAt: 0 };
    if (receivedLetter || !evaluatedLetter) {
      setHolding(null);
      return;
    }
    setHolding({ letter: evaluatedLetter, key: `${evaluatedLetter}-${Date.now()}` });
    const t = setTimeout(() => {
      setHolding(null);
      emitDetected(evaluatedLetter, sensorsRef.current);
    }, HOLD_MS);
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

  const hand = (
    <Hand3DVisualizer
      sensors={sensors}
      detectedLetter={detectedLetter}
      targetLetter={studyLetter}
      onLetterSelect={handleEmitLetter}
    />
  );
  const sensorPanel = (
    <SensorControlPanel
      sensors={sensors}
      onChange={updateSensors}
      detectedLetter={detectedLetter}
      onEmitLetter={handleEmitLetter}
    />
  );
  const connector = (
    <WebSerialConnector onLetterReceived={handleLetterReceived} onSensorsReceived={handleSensorsReceived} />
  );
  const mode = MODES.find((m) => m.id === activeTab)!;

  // Screen reader announcement each time a letter (or space) is added.
  const prevTokenCountRef = useRef(tokens.length);
  useEffect(() => {
    const grew = tokens.length > prevTokenCountRef.current;
    prevTokenCountRef.current = tokens.length;
    if (!grew || !a11y.announceLetters) return;
    const ch = tokens[tokens.length - 1]?.letter ?? '';
    setAnnouncement(ch === ' ' ? 'Space' : `Signed ${ch.toUpperCase()}`);
  }, [tokens, a11y.announceLetters]);

  return (
    <div className="app-shell min-h-screen flex">
      <ScrollMotion />
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      {/* Spoken by screen readers when a letter counts */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      {/* Mode rail: side on wide screens, bottom bar on phones */}
      <nav
        aria-label="Modes"
        className="mode-rail fixed z-40 bottom-0 inset-x-0 lg:inset-x-auto lg:top-0 lg:left-0 lg:h-screen lg:w-24 flex lg:flex-col items-stretch lg:items-center justify-around lg:justify-start gap-1 lg:gap-2 px-2 lg:px-0 py-1.5 lg:py-5"
      >
        <div className="hidden lg:flex w-11 h-11 rounded-2xl bg-[#ff5b2e] items-center justify-center mb-4" title="ASL Signal Translator">
          <Hand className="w-6 h-6 text-white" />
        </div>
        {MODES.map((m, i) => {
          const Icon = m.icon;
          const on = activeTab === m.id;
          return (
            <button
              key={m.id}
              onClick={() => switchMode(m.id)}
              aria-current={on ? 'page' : undefined}
              aria-keyshortcuts={String(i + 1)}
              title={`${m.label}: ${m.hint} (press ${i + 1})`}
              className={`rail-btn flex-1 lg:flex-none lg:w-20 min-h-12 flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 lg:py-3 text-[13px] font-semibold cursor-pointer transition-colors ${
                on ? 'bg-white text-[#0d1321]' : 'text-white/65 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span>{m.label}</span>
              <span className="rail-key hidden lg:block" aria-hidden="true">
                {i + 1}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="flex-1 min-w-0 lg:pl-24 pb-20 lg:pb-0 flex flex-col">
        {/* Slim top bar */}
        <header className="top-bar sticky top-0 z-30">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1
                id="page-title"
                tabIndex={-1}
                className="font-display text-xl sm:text-2xl font-bold leading-none truncate outline-none"
              >
                {mode.label}
              </h1>
              <p className="text-[13px] text-[#5b6372] truncate mt-1">
                {mode.hint}
                {user && !user.isLocalMode ? ' · cloud synced' : ' · saved on this computer'}
              </p>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <JumpMenu modeKey={activeTab} />
              <div className="flex items-center">
                <button
                  onClick={toggleSound}
                  className="icon-btn"
                  title={soundEnabled ? 'Mute sounds' : 'Turn sounds on'}
                  aria-label={soundEnabled ? 'Mute sounds' : 'Turn sounds on'}
                  aria-pressed={!soundEnabled}
                >
                  {soundEnabled && volume > 0 ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={soundEnabled ? Math.round(volume * 100) : 0}
                  onChange={(e) => setVolume(Number(e.target.value) / 100)}
                  className="volume-range hidden md:block w-24 mr-1"
                  aria-label="App volume"
                  aria-valuetext={`${soundEnabled ? Math.round(volume * 100) : 0} percent`}
                  title={`Volume ${soundEnabled ? Math.round(volume * 100) : 0}%`}
                />
              </div>
              <button
                onClick={() => setShowA11y(true)}
                className="icon-btn"
                title="Accessibility settings"
                aria-label="Accessibility settings"
                aria-haspopup="dialog"
              >
                <Accessibility className="w-5 h-5" />
              </button>
              <button
                onClick={() => setShowGuideModal(true)}
                className="icon-btn"
                title="How it works"
                aria-label="How it works"
              >
                <HelpCircle className="w-5 h-5" />
              </button>
              <a
                href={typeof window !== 'undefined' ? window.location.href : '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="icon-btn max-sm:!hidden"
                title="Open in its own tab (needed for USB in embedded previews)"
                aria-label="Open in its own tab"
              >
                <ExternalLink className="w-5 h-5" />
              </a>
              {user && (
                <div className="flex items-center gap-2 sm:pl-2 sm:ml-1 sm:border-l border-[#d9dde3]">
                  <div className="w-9 h-9 rounded-full bg-[#0d1321] text-white hidden sm:flex items-center justify-center font-bold text-sm uppercase shrink-0 overflow-hidden">
                    {user.photoURL ? (
                      <img src={user.photoURL} alt="" className="w-full h-full object-cover" />
                    ) : (
                      user.displayName?.[0] || user.email?.[0] || <User className="w-4 h-4" />
                    )}
                  </div>
                  <div className="hidden md:flex flex-col leading-tight">
                    <span className="text-sm font-semibold truncate max-w-32">{user.displayName || 'Glove Student'}</span>
                    <span className="text-[13px] text-[#5b6372] truncate max-w-32">
                      {user.email || (user.isLocalMode ? 'Local session' : 'Guest')}
                    </span>
                  </div>
                  <button onClick={logOut} className="icon-btn hover:text-[#c2361a]" title="Sign out" aria-label="Sign out">
                    <LogOut className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {isLocalMode && !dismissedNotice && (
            <div className="border-t border-[#d9dde3] bg-white">
              <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-[13px]">
                <span className="text-[#3a4150]">
                  Working offline on this computer. Everything works; sign in to sync across devices.
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={signInWithGoogle} className="px-3 py-1.5 rounded-lg font-semibold text-[#0d1321] hover:bg-[#eef0f3] cursor-pointer">
                    <Cloud className="w-4 h-4 inline -mt-0.5 mr-1" />
                    Sync with Google
                  </button>
                  <button
                    onClick={() => {
                      setDismissedNotice(true);
                      clearAuthNotice();
                    }}
                    className="icon-btn"
                    aria-label="Dismiss"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          )}
        </header>

        <div id="main-content" tabIndex={-1} className="flex-1 flex flex-col outline-none">
        {/* TRANSLATE: live stage, then the tools */}
        {activeTab === 'glove' && (
          <>
            <SignalStage
              hand={hand}
              sensors={sensors}
              detectedLetter={detectedLetter}
              holdingLetter={holding?.letter ?? null}
              holdKey={holding?.key ?? ''}
              holdMs={HOLD_MS}
              tokens={tokens}
            />
            <main className="mode-enter flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 space-y-6 min-w-0">{connector}</div>
                <div className="lg:col-span-7 space-y-6 min-w-0">
                  <TranslationPanel
                    currentLetter={detectedLetter}
                    sensorSnapshot={sensors}
                    tokenHistory={tokens}
                    onAddSpace={handleAddSpace}
                    onBackspace={handleBackspace}
                    onClear={handleClear}
                    onAddLetter={handleManualAddLetter}
                  />
                </div>
              </div>
              {sensorPanel}
              <ArduinoCodeViewer sensors={sensors} detectedLetter={detectedLetter} />
            </main>
          </>
        )}

        {/* TALK */}
        {activeTab === 'intercom' && (
          <main className="mode-enter flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-6 min-w-0">
                {hand}
                {connector}
              </div>
              <div className="lg:col-span-7 space-y-6 min-w-0">
                <TwoWayIntercom onFingerspellLetter={handleEmitLetter} />
              </div>
            </div>
          </main>
        )}

        {/* LEARN */}
        {activeTab === 'trainer' && (
          <main className="mode-enter flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-6 min-w-0">
                {hand}
                {sensorPanel}
              </div>
              <div className="lg:col-span-7 space-y-6 min-w-0">
                <ASLTrainer
                  currentDetectedLetter={detectedLetter}
                  sensors={sensors}
                  onSetSensorsToSample={updateSensors}
                  onEmitLetter={handleEmitLetter}
                  onSelectStudyLetter={setStudyLetter}
                />
              </div>
            </div>
          </main>
        )}

        {/* TUNE */}
        {activeTab === 'calibration' && (
          <main className="mode-enter flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
            <SensorCalibrationStudio
              currentSensors={sensors}
              onSetSensors={updateSensors}
              onRulesUpdated={() => setActiveRules(getAllActiveRules())}
            />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 min-w-0">{hand}</div>
              <div className="lg:col-span-6 min-w-0">{sensorPanel}</div>
            </div>
          </main>
        )}
        </div>
      </div>

      <BackToTop />
      <AccessibilityPanel open={showA11y} onClose={() => setShowA11y(false)} volume={volume} onVolume={setVolume} />

      {/* Help / Guide Modal */}
      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="guide-title"
            className="dialog-in bg-white rounded-3xl p-6 max-w-md w-full border border-slate-200 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 id="guide-title" className="font-bold text-slate-900 text-base flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-600" />
                How the ASL Translator Works
              </h3>
              <button
                onClick={() => setShowGuideModal(false)}
                className="icon-btn text-slate-500 hover:text-slate-800"
                aria-label="Close guide"
                autoFocus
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
