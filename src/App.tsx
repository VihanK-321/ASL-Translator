import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { LoginScreen } from './components/LoginScreen.tsx';
import { Hand3DVisualizer, prepareAvatarWhileSigningIn } from './components/Hand3DVisualizer.tsx';
import { playPhrase } from './utils/avatarSigns.ts';
import { SensorControlPanel } from './components/SensorControlPanel.tsx';
import { WebSerialConnector } from './components/WebSerialConnector.tsx';
import { TranslationPanel } from './components/TranslationPanel.tsx';
import { ArduinoCodeViewer } from './components/ArduinoCodeViewer.tsx';
import { TwoWayIntercom } from './components/TwoWayIntercom.tsx';
import { useAutoSpeak } from './utils/useAutoSpeak.ts';
import { Conversation, toCaption, type ChatMessage } from './components/Conversation.tsx';
import { ASLTrainer, type PracticePart } from './components/ASLTrainer.tsx';
import { createIdleTracker, isRelaxedShape } from './utils/idleHand.ts';
import { SensorCalibrationStudio, CALIBRATE_PARTS, type CalibratePart } from './components/SensorCalibrationStudio.tsx';
import { SignalStage } from './components/SignalStage.tsx';
import { ScrollMotion } from './components/ScrollMotion.tsx';
import { AccessibilityPanel } from './components/AccessibilityPanel.tsx';
import { FeedbackDialog } from './components/FeedbackDialog.tsx';
import { GoToMenu } from './components/PageNav.tsx';
import { HistoryDialog } from './components/HistoryDialog.tsx';
import { AskAIDialog } from './components/AskAIDialog.tsx';
import { AISentenceHelper } from './components/AISentenceHelper.tsx';
import { addHistory } from './utils/history.ts';
import { GloveGuide, GUIDE_PARTS, type GuidePart } from './components/GloveGuide.tsx';
import { UserGuide } from './components/UserGuide.tsx';
import { UpdateNotice } from './components/UpdateNotice.tsx';
import { LoadTimingPanel } from './components/LoadTimingPanel.tsx';
import { markLoad } from './utils/loadTiming.ts';
import { GloveSetup, GloveSetupDialog, shouldOfferSetup, markSetupOffered, resetSetupOffer } from './components/GloveSetup.tsx';
import { WelcomeTour, shouldShowTour, markTourSeen, type TourPage } from './components/WelcomeTour.tsx';
import { setGloveHandlers, isAppleMobile, useGloveStatus, type GloveSide } from './utils/gloveLink.ts';
import { twoHandWord } from './utils/twoHandSigns.ts';
import { myTwoHandWord } from './utils/myTwoHandSigns.ts';
import { TwoHandRecorder, MyTwoHandSignsList } from './components/MyTwoHandSigns.tsx';
import { getLeftHoldMs } from './utils/leftGlove.ts';
import { calibrateGlove } from './utils/gloveCalibration.ts';
import { addReading, getMovingSigns, matchMovement, onMovement } from './utils/movingSigns.ts';
import { LeftGloveTuning, TuneHandSwitch, type LeftPart, type TuneHand } from './components/LeftGloveTuning.tsx';
import { useA11y } from './utils/a11y.ts';
import { soundFx } from './utils/soundEffects.ts';
import { SensorReading, TranslationToken, ASLRule } from './types.ts';
import {
  DEFAULT_SENSORS,
  evaluateSensors,
  getAllActiveRules,
  subscribeToRulesChange,
  isWordSign,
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
  History,
  Sparkles as AskIcon,
  MessageSquarePlus,
  BookOpen,
  Plug,
  Smartphone,
} from 'lucide-react';

type Tab = 'glove' | 'intercom' | 'trainer' | 'setup';
type SetupPart = 'connect' | 'calibrate' | 'guide';

// Everywhere the "Go to" menu leads: "page", or "page/topic", or "setup/part/topic"
// Every page, topic and quick action, in plain words, for the Go to menu
const CALIBRATE_HINTS: Record<string, { hint: string; keywords: string }> = {
  fingers: { hint: 'Fix sensors that are on the wrong finger', keywords: 'finger check wiring wrong pins right glove' },
  range: { hint: 'Teach the glove your flat hand and fist', keywords: 'calibrate calibration right glove' },
  record: { hint: 'Save your own sign, like a name sign', keywords: 'custom new gesture' },
  moving: { hint: 'Teach the app signs where your fingers move', keywords: 'motion movement frames record gesture milk' },
  signs: { hint: 'See and delete the signs you recorded', keywords: 'custom gestures list' },
};
const GO_TO = [
  {
    label: 'Talk with someone',
    items: [
      { id: 'glove', label: 'Sign to Speech', hint: 'Sign with the glove; your words are written and said aloud', keywords: 'translate glove talk speak', icon: Hand },
      { id: 'intercom', label: 'Speech to Sign', hint: 'They speak or type; the avatar signs it with captions', keywords: 'dictate listen captions avatar', icon: MessageCircle },
    ],
  },
  {
    label: 'Quick actions',
    items: [
      { id: 'action/history', label: 'History', hint: 'See what you signed and heard before', keywords: 'past translations log', icon: History },
      { id: 'action/ask', label: 'Ask a question (AI)', hint: 'Get help with ASL, the app or the glove', keywords: 'ai help chat question', icon: AskIcon },
      { id: 'action/a11y', label: 'Accessibility settings', hint: 'Bigger text, high contrast, less motion, volume, voice', keywords: 'text size contrast motion volume voice speak sound', icon: Accessibility },
    ],
  },
  {
    label: 'Practice',
    items: [
      { id: 'trainer/cards', label: 'Learn the alphabet', hint: 'Flashcards for every letter', keywords: 'flashcards letters', icon: GraduationCap },
      { id: 'trainer/timed', label: 'Timed challenge', hint: 'Sign letters against the clock', keywords: 'game speed quiz', icon: GraduationCap },
      { id: 'trainer/words', label: 'Spell words', hint: 'Practise fingerspelling whole words', keywords: 'word spelling', icon: GraduationCap },
      { id: 'trainer/phrases', label: 'Phrase videos', hint: 'Watch real signers and the avatar sign phrases', keywords: 'videos phrases', icon: GraduationCap },
      { id: 'trainer/twohands', label: 'Two-handed signs', hint: 'Practise signs that need a glove on each hand', keywords: 'both hands left glove second', icon: GraduationCap },
      { id: 'trainer/dictionary', label: 'Sign dictionary', hint: 'Look up how to sign a word', keywords: 'search word lookup', icon: GraduationCap },
      { id: 'trainer/leaderboard', label: 'Leaderboard', hint: 'Top scores from the timed challenge', keywords: 'scores ranking', icon: GraduationCap },
    ],
  },
  {
    label: 'Set up the glove',
    items: [
      { id: 'setup/connect', label: 'Connect the glove', hint: 'Plug in by USB and check it works', keywords: 'usb pair setup iphone', icon: Plug },
      ...CALIBRATE_PARTS.map((p) => ({
        id: `setup/calibrate/${p.id}`,
        label: p.label,
        hint: CALIBRATE_HINTS[p.id]?.hint,
        keywords: `tune calibrate ${CALIBRATE_HINTS[p.id]?.keywords ?? ''}`,
        icon: Plug,
      })),
      { id: 'setup/left/range', label: 'Tune the left glove', hint: 'Flat hand and fist for your second glove, and its timing', keywords: 'calibrate calibration second glove two hands timing', icon: Plug },
      { id: 'setup/left/fingers', label: 'Check left glove fingers', hint: 'Fix sensors on the wrong finger of your second glove', keywords: 'finger check wiring wrong pins second glove calibrate tune', icon: Plug },
    ],
  },
  {
    label: 'Help',
    items: [
      { id: 'setup/guide', label: 'User guide', hint: 'How to use every part of the app, and fixes', keywords: 'help how to troubleshoot', icon: BookOpen },
      ...GUIDE_PARTS.map((p) => ({
        id: `setup/guide/${p.id}`,
        label: `How the glove works: ${p.label}`,
        hint: 'For building or repairing the glove',
        keywords: 'builder technical',
        icon: BookOpen,
      })),
    ],
  },
];

const MODES: { id: Tab; label: string; hint: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'glove', label: 'Sign to Speech', hint: 'Your signs, written and spoken', icon: Hand },
  { id: 'intercom', label: 'Speech to Sign', hint: 'Their words, signed and captioned', icon: MessageCircle },
  { id: 'setup', label: 'Setup', hint: 'Connect, tune your glove and user guide', icon: Plug },
  { id: 'trainer', label: 'Practice', hint: 'Letters, words and phrases', icon: GraduationCap },
];

/**
 * Text a sign adds to the sentence. A letter adds itself; a word sign (or a recorded
 * custom word) adds the whole word with a space after it, and a space before it if the
 * sentence doesn't already end in one.
 */
function tokenText(prev: TranslationToken[], sign: string): string {
  const s = sign.toLowerCase();
  if (!isWordSign(s)) return s;
  const lastText = prev.map((t) => t.letter).join('');
  const needsLead = lastText.length > 0 && !lastText.endsWith(' ');
  return `${needsLead ? ' ' : ''}${s.trim()} `;
}

function ASLTranslatorApp() {
  const { user, logOut, isGuest, isLocalMode, authNotice, clearAuthNotice, signInWithGoogle } =
    useAuth();
  const [sensors, setSensors] = useState<SensorReading>(DEFAULT_SENSORS);
  const [studyLetter, setStudyLetter] = useState<string>('A');
  const [tokens, setTokens] = useState<TranslationToken[]>([]);
  const [lastEmittedLetter, setLastEmittedLetter] = useState<string | null>(null);
  // The last thing signed on any page, for Practice and the screen reader
  const [lastSigned, setLastSigned] = useState<TranslationToken | null>(null);
  // The conversation, shared by Sign to Speech and Speech to Sign. Your sentence in progress is
  // `tokens`; it joins the finished messages once the other person answers.
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [talkDraft, setTalkDraft] = useState('');
  // Goes up when the avatar spells the other person's words, so repeated letters still show
  const [spelledTick, setSpelledTick] = useState(0);
  // A viewer device gets the glove's whole sentence each time: the part already in the conversation
  const remoteTextRef = useRef('');
  const remoteDoneRef = useRef('');
  const [dismissedNotice, setDismissedNotice] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('glove');
  const [setupPart, setSetupPart] = useState<SetupPart>('connect');
  const [calibratePart, setCalibratePart] = useState<CalibratePart>('range');
  const [tuneHand, setTuneHand] = useState<TuneHand>('right');
  const [leftPart, setLeftPart] = useState<LeftPart>('range');
  const [guidePart, setGuidePart] = useState<GuidePart>('basics');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState<{ part: PracticePart; at: number } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [activeRules, setActiveRules] = useState<ASLRule[]>(getAllActiveRules());
  // This device either has the glove, or shows the glove of another device signed in to the same account
  const [isMirrorReceiver, setIsMirrorReceiverState] = useState(() => {
    try {
      const saved = localStorage.getItem('asl_device_role');
      // iPhone and iPad can't plug the glove in, so they start as viewers
      return saved ? saved === 'viewer' : isAppleMobile();
    } catch {
      return false;
    }
  });
  const setIsMirrorReceiver = (v: boolean) => {
    setIsMirrorReceiverState(v);
    try {
      localStorage.setItem('asl_device_role', v ? 'viewer' : 'glove');
    } catch {}
  };
  const [lastReceivedAt, setLastReceivedAt] = useState<number | null>(null);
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
  const [showFeedback, setShowFeedback] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  // Switch mode: start at the top and put focus on the page title so screen readers
  // and keyboard users land in the new mode.
  const switchMode = useCallback((tab: Tab) => {
    setActiveTab(tab);
    const reduce = document.documentElement.dataset.motion === 'reduce' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    requestAnimationFrame(() => {
      // A pop-up opened in the meantime keeps the focus
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      document.getElementById('page-title')?.focus({ preventScroll: true });
    });
  }, []);

  const goTo = (dest: string) => {
    const [tab, part, topic] = dest.split('/');
    if (tab === 'action') {
      if (part === 'history') setShowHistory(true);
      if (part === 'ask') setShowAsk(true);
      if (part === 'a11y') setShowA11y(true);
      return;
    }
    if (tab === 'trainer') setPracticeOpen({ part: part as PracticePart, at: Date.now() });
    if (tab === 'setup') setSetupPart(part === 'left' ? 'calibrate' : (part as SetupPart));
    if (part === 'left') setLeftPart(topic as LeftPart);
    if (part === 'calibrate') setCalibratePart(topic as CalibratePart);
    if (part === 'left' || part === 'calibrate') setTuneHand(part === 'left' ? 'left' : 'right');
    if (part === 'guide') {
      // A builder topic opens the builders section at it; "Using the app" shows the user guide
      setBuilderOpen(!!topic);
      if (topic) setGuidePart(topic as GuidePart);
    }
    switchMode(tab as Tab);
  };

  // Keyboard shortcuts: 1–4 switch modes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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

  // Share each new letter and the sentence with this account's other devices (iPhone viewer).
  // Saved only when the sentence changes, so a session costs a few saves a minute.
  const sentenceText = tokens.map((t) => t.letter).join('');
  // Letters and words only: a space (added after a pause, or by hand) is nothing for the avatar to sign
  const lettersSigned = tokens.filter((t) => t.letter.trim()).length;

  // Your finished words are said aloud on both Talk pages, but not while the microphone is
  // listening: it would write the app's own voice down as the other person's words.
  const [micOpen, setMicOpen] = useState(false);
  const talking = activeTab === 'glove' || activeTab === 'intercom';
  const voice = useAutoSpeak(sentenceText, talking, micOpen);
  const sensorsForShareRef = useRef(sensors);
  sensorsForShareRef.current = sensors;
  useEffect(() => {
    if (!user || user.isLocalMode || isMirrorReceiver) return;
    lastBroadcastTimeRef.current = Date.now();
    broadcastLiveGloveState(sensorsForShareRef.current, lastEmittedLetter, {
      text: sentenceText,
      seq: lastBroadcastTimeRef.current,
    });
    // lastSigned: a practice sign isn't in the sentence, but the other device still shows its letter
  }, [sentenceText, tokens.length, lastEmittedLetter, lastSigned, user, isMirrorReceiver]);

  // Mirror receiver mode: listen to glove stream broadcasted from user's primary glove station
  useEffect(() => {
    if (!user || user.isLocalMode || !isMirrorReceiver) return;
    let lastSeq = -1;
    const unsub = subscribeToLiveGloveStream((payload) => {
      if (payload.seq === undefined || payload.seq === lastSeq) return;
      const first = lastSeq === -1;
      lastSeq = payload.seq;
      setSensors(payload.sensors);
      if (payload.detectedLetter) {
        setStudyLetter(payload.detectedLetter.toUpperCase());
        setLastEmittedLetter(payload.detectedLetter);
      }
      if (typeof payload.text === 'string') {
        const now = new Date();
        remoteTextRef.current = payload.text;
        if (!payload.text.startsWith(remoteDoneRef.current)) remoteDoneRef.current = '';
        setTokens(
          [...payload.text.slice(remoteDoneRef.current.length)].map((ch, i) => ({
            id: `remote-${payload.seq}-${i}`,
            letter: ch,
            timestamp: now,
            source: 'serial' as const,
            sensorSnapshot: payload.sensors,
          }))
        );
      }
      // Beep for a new letter, not for the state already there when the viewer opened
      if (!first) soundFx.playLetterBlip();
      setLastReceivedAt(Date.now());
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
  // Set in Accessibility settings → Signing speed.
  const HOLD_MS = a11y.holdMs;
  const REPEAT_MS = a11y.repeatMs;
  // After a letter counts, the ring fills again until the next one: the glove's own wait when it
  // sends finished letters, or the time until a sign you keep holding repeats.
  const [nextIn, setNextIn] = useState<{ key: string; ms: number } | null>(null);
  const startNextRing = useCallback((ms: number) => setNextIn({ key: `next-${Date.now()}`, ms }), []);
  useEffect(() => {
    if (!nextIn) return;
    const t = setTimeout(() => setNextIn(null), nextIn.ms + 200);
    return () => clearTimeout(t);
  }, [nextIn]);
  const holdRef = useRef<{ letter: string | null; emittedAt: number }>({ letter: null, emittedAt: 0 });

  // A resting hand writes nothing (see idleHand.ts). Practice still reads every shape.
  const idleRef = useRef<ReturnType<typeof createIdleTracker> | null>(null);
  const idle = (idleRef.current ??= createIdleTracker());
  const [handResting, setHandResting] = useState(false);

  // Left glove (two-handed signs): the shape it holds now, from its letters or its readings
  const leftStatus = useGloveStatus('left');
  const [leftSensors, setLeftSensors] = useState<SensorReading | null>(null);
  const rightStatus = useGloveStatus('right');
  const [rightRaw, setRightRaw] = useState<SensorReading | null>(null);
  const [leftRaw, setLeftRaw] = useState<SensorReading | null>(null);
  const [leftShape, setLeftShape] = useState<string | null>(null);
  // Unplugged: its last readings are no longer what the hand is doing
  useEffect(() => {
    if (leftStatus.connected) return;
    setLeftRaw(null);
    setLeftSensors(null);
  }, [leftStatus.connected]);
  useEffect(() => {
    if (rightStatus.connected) return;
    setRightRaw(null);
    idle.release();
    setHandResting(false);
  }, [rightStatus.connected, idle]);
  const leftShapeRef = useRef<{ letter: string | null; at: number }>({ letter: null, at: 0 });
  const leftClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastLeftRef = useRef<string | null>(null);
  const noteLeftShape = useCallback((letter: string | null) => {
    // A new left-hand shape makes a new sign, even if the right hand kept still
    if (letter && letter !== lastLeftRef.current) {
      lastLeftRef.current = letter;
      idle.release();
    }
    leftShapeRef.current = { letter, at: Date.now() };
    setLeftShape(letter);
    // Forget the shape once the left glove stops reporting it
    if (leftClearRef.current) clearTimeout(leftClearRef.current);
    leftClearRef.current = setTimeout(() => setLeftShape(null), getLeftHoldMs());
  }, [idle]);
  /** A right-hand letter, or the two-handed word it makes with what the left hand holds */
  const withLeftHand = useCallback((rightLetter: string): { sign: string; twoHanded: boolean } => {
    const left = leftShapeRef.current;
    // The left glove's last shape counts for a while (user setting; its sketch repeats a held letter)
    const fresh = left.letter && Date.now() - left.at < getLeftHoldMs() ? left.letter : null;
    // The user's own two-handed signs come first, then the built-in ones (Practice asks for the built-in ones)
    const word = (practisingRef.current ? null : myTwoHandWord(rightLetter, fresh)) ?? twoHandWord(rightLetter, fresh);
    if (!word) return { sign: rightLetter, twoHanded: false };
    playPhrase(word); // the avatar signs the whole word
    return { sign: word, twoHanded: true };
  }, []);
  // A two-handed word is a whole word in the sentence, with spaces around it
  const signToken = (prev: TranslationToken[], sign: string, twoHanded: boolean) => {
    if (!twoHanded) return tokenText(prev, sign);
    const lastText = prev.map((t) => t.letter).join('');
    return `${lastText.length > 0 && !lastText.endsWith(' ') ? ' ' : ''}${sign} `;
  };

  // Signs made on the Practice page, or while recording moving signs, stay out of your sentence
  const practisingRef = useRef(false);
  const recordingMoves = activeTab === 'setup' && setupPart === 'calibrate' && tuneHand === 'right' && calibratePart === 'moving';
  practisingRef.current = activeTab === 'trainer' || recordingMoves;
  const addSigned = useCallback(
    (sign: string, twoHanded: boolean, source: TranslationToken['source'], sensorSnapshot: SensorReading) => {
      const token = { id: `${Date.now()}-${Math.random()}`, letter: sign, timestamp: new Date(), source, sensorSnapshot };
      setLastSigned(token);
      if (practisingRef.current) return;
      setTokens((prev) => [...prev, { ...token, letter: signToken(prev, sign, twoHanded) }]);
    },
    []
  );

  const emitDetected = useCallback(
    (rightLetter: string, snapshot: SensorReading) => {
      if (!practisingRef.current) {
        if (idle.full()) return;
        idle.counted(Date.now());
      }
      const { sign: letter, twoHanded } = withLeftHand(rightLetter);
      holdRef.current = { letter, emittedAt: Date.now() };
      setStudyLetter(letter.toUpperCase()); // keep the 3D hand on the letter just detected
      setLastEmittedLetter(letter);
      lastEmitTimeRef.current = Date.now();
      soundFx.playLetterBlip();
      addSigned(letter, twoHanded, 'stream', { ...snapshot });
      // A hold that has written all it may doesn't repeat again, so there is nothing to wait for
      if (practisingRef.current || !idle.full()) startNextRing(REPEAT_MS);
      else setNextIn(null);
    },
    [withLeftHand, addSigned, idle, startNextRing, REPEAT_MS]
  );

  const sensorsRef = useRef(sensors);
  sensorsRef.current = sensors;

  // Letter being held but not yet counted, shown as a filling ring on the stage.
  const [holding, setHolding] = useState<{ letter: string; key: string } | null>(null);
  // The shape a moving sign ended in is part of that sign, not a letter
  const endOfMoveRef = useRef<string | null>(null);
  const lastMoveAtRef = useRef(0);
  const latestReadingRef = useRef<SensorReading>(DEFAULT_SENSORS);

  // The starting numbers aren't a sign anyone made (they read as an A). Leaving them counts as a
  // change, so a first real A is still held and written even though the letter itself didn't change.
  const atStartPose = sensors === DEFAULT_SENSORS;
  useEffect(() => {
    holdRef.current = { letter: evaluatedLetter, emittedAt: 0 };
    if (!receivedLetter) setNextIn(null); // the hand moved on
    if (receivedLetter || !evaluatedLetter || isMirrorReceiver || atStartPose || handResting) {
      setHolding(null);
      return;
    }
    setHolding({ letter: evaluatedLetter, key: `${evaluatedLetter}-${Date.now()}` });
    const heldFrom = Date.now();
    const t = setTimeout(() => {
      setHolding(null);
      // Part of a moving sign: the shape it ended in, or one it passed through while the page was busy
      if (endOfMoveRef.current === evaluatedLetter || lastMoveAtRef.current >= heldFrom) return;
      emitDetected(evaluatedLetter, sensorsRef.current);
    }, HOLD_MS);
    return () => clearTimeout(t);
  }, [evaluatedLetter, receivedLetter, emitDetected, HOLD_MS, isMirrorReceiver, atStartPose, handResting]);

  useEffect(() => {
    const h = holdRef.current;
    if (isMirrorReceiver || receivedLetter || !evaluatedLetter || h.letter !== evaluatedLetter || !h.emittedAt) return;
    if (Date.now() - h.emittedAt >= REPEAT_MS) emitDetected(evaluatedLetter, sensors);
  }, [sensors, evaluatedLetter, receivedLetter, emitDetected, REPEAT_MS]);

  // Moving signs: the hand moved and came to rest, and it matches one the user recorded
  useEffect(
    () =>
      onMovement((frames, stillSince) => {
        const word = practisingRef.current ? null : matchMovement(frames, getMovingSigns())?.word;
        if (!word) return;
        idle.release();
        lastMoveAtRef.current = Date.now();
        // Read from the glove, not the screen, which can be a moment behind
        endOfMoveRef.current = evaluateSensors(latestReadingRef.current, getAllActiveRules()).detectedLetter;
        holdRef.current = { letter: null, emittedAt: 0 }; // nor does that shape repeat
        setHolding(null);
        setNextIn(null);
        // The shape it started from, and letters it passed through, aren't part of the sentence
        setTokens((prev) => prev.filter((t) => t.source !== 'stream' || t.timestamp.getTime() < stillSince));
        setStudyLetter(word.toUpperCase());
        setLastEmittedLetter(word);
        lastEmitTimeRef.current = Date.now();
        soundFx.playLetterBlip();
        // A letter (J, Z) joins the word being spelled; a word is signed whole
        const wholeWord = word.length > 1;
        if (wholeWord) playPhrase(word);
        addSigned(word, wholeWord, 'stream', { ...sensorsRef.current });
      }),
    [addSigned, idle]
  );

  // Handle hardware serial or simulated incoming letters
  const handleLetterReceived = useCallback(
    (rightLetter: string, source: 'serial' | 'simulator') => {
      if (source === 'serial') {
        const resting = !idle.acceptSerial(rightLetter.toLowerCase(), Date.now()) && !practisingRef.current;
        setHandResting(resting);
        // The glove waits after every letter it sends, also one that isn't written
        startNextRing(GLOVE_LETTER_WAIT_MS);
        if (resting) return;
      }
      const { sign: letter, twoHanded } = withLeftHand(rightLetter.toLowerCase());
      const matchedRule = activeRules.find((r) => r.letter.toLowerCase() === letter.toLowerCase());
      if (matchedRule) {
        setSensors(matchedRule.sampleSensors);
      }
      // The right hand's shape, even when it made a two-handed word with the left hand
      setReceivedLetter(rightLetter.toLowerCase());
      setStudyLetter(letter.toUpperCase());
      setLastEmittedLetter(letter.toLowerCase());
      lastEmitTimeRef.current = Date.now();
      soundFx.playLetterBlip();

      addSigned(letter, twoHanded, source, matchedRule ? matchedRule.sampleSensors : DEFAULT_SENSORS);
    },
    [activeRules, withLeftHand, addSigned, idle, startNextRing]
  );

  // The glove connection is shared by the whole app, so it stays open across tabs and setup.
  const letterHandlerRef = useRef(handleLetterReceived);
  letterHandlerRef.current = handleLetterReceived;
  useEffect(() => {
    setGloveHandlers({
      onLetter: (l, src, side: GloveSide) => {
        // The left glove only holds shapes for two-handed signs; it doesn't type letters itself
        if (side === 'left') noteLeftShape(l.trim() ? l.trim() : null);
        else letterHandlerRef.current(l, src);
      },
      onSensors: (s, side: GloveSide, motion) => {
        if (side === 'left') {
          // Scale the left glove's readings with its own calibration before reading its shape
          const cal = calibrateGlove('left', s);
          setLeftRaw(s);
          setLeftSensors(cal);
          addReading(cal, 'left', motion);
          noteLeftShape(isRelaxedShape('left', cal) ? null : evaluateSensors(cal, getAllActiveRules()).detectedLetter);
        } else {
          const cal = calibrateGlove('right', s);
          setRightRaw(s);
          updateSensors(cal);
          setHandResting(idle.reading(cal, Date.now()) && !practisingRef.current);
          latestReadingRef.current = cal;
          // Once the hand really leaves the shape a moving sign ended in, that shape is a letter again.
          // The screen can still be catching up, so go by the glove.
          if (endOfMoveRef.current && evaluateSensors(cal, getAllActiveRules()).detectedLetter !== endOfMoveRef.current)
            endOfMoveRef.current = null;
          addReading(cal, 'right', motion);
        }
      },
    });
    return () => setGloveHandlers(null);
  }, [updateSensors, noteLeftShape, idle]);

  // Glove setup pop-up, offered right after signing in until setup is finished
  // (marked as offered only once it is closed: sign-in can mount the app twice)
  const [showSetup, setShowSetup] = useState(() => shouldOfferSetup() && !isMirrorReceiver);
  const closeSetup = useCallback(() => {
    markSetupOffered();
    setShowSetup(false);
  }, []);

  // Signing in to another account while the app is open (Sync with Google) is a new sign-in too
  const setupForRef = useRef(user?.uid);
  useEffect(() => {
    if (!user || user.uid === setupForRef.current) return;
    setupForRef.current = user.uid;
    resetSetupOffer();
    setShowSetup(!isMirrorReceiver);
  }, [user, isMirrorReceiver]);

  // A new account gets a short tour first; the glove pop-up waits until it's closed
  const [showTour, setShowTour] = useState(() => shouldShowTour(user));
  const showTourPage = (page: TourPage) => {
    setActiveTab(page);
    if (page === 'setup') setSetupPart('connect');
    window.scrollTo({ top: 0 });
  };
  // Opened again later: closing it goes back to the page they were on
  const tourFromRef = useRef<{ tab: Tab; part: SetupPart } | null>(null);
  const openTour = () => {
    tourFromRef.current = { tab: activeTab, part: setupPart };
    setShowTour(true);
  };
  const closeTour = () => {
    markTourSeen(user);
    setShowTour(false);
    const from = tourFromRef.current;
    tourFromRef.current = null;
    if (from) {
      showTourPage(from.tab);
      setSetupPart(from.part);
      return;
    }
    // The glove pop-up takes the keyboard focus itself; otherwise it goes to the page title
    if (showSetup) showTourPage('glove');
    else switchMode('glove');
  };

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

  // A pause after the last letter finishes a fingerspelled word, as if Space was pressed.
  // It waits while a sign is being held, and on raw sensors for longer than a held letter takes
  // to repeat, so a double letter isn't split. A viewer device leaves this to the glove's device.
  const lastLetterAtRef = useRef(0);
  useEffect(() => {
    lastLetterAtRef.current = Date.now();
  }, [tokens, talking]);
  const signHeld = !!holding;
  useEffect(() => {
    if (!a11y.wordPauseMs || !talking || isMirrorReceiver || signHeld) return;
    const last = tokens[tokens.length - 1];
    if (!last || last.letter.endsWith(' ')) return;
    const pause = last.source === 'stream' ? Math.max(a11y.wordPauseMs, REPEAT_MS + 500) : a11y.wordPauseMs;
    const t = setTimeout(handleAddSpace, Math.max(0, lastLetterAtRef.current + pause - Date.now()));
    return () => clearTimeout(t);
  }, [tokens, talking, signHeld, isMirrorReceiver, a11y.wordPauseMs, REPEAT_MS]);

  const handleBackspace = () => {
    setTokens((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setTokens([]);
    setLastEmittedLetter(null);
  };

  // Suggestion picked: swap the last `replaceChars` characters of the sentence for the
  // full word or phrase, then a space. Tokens can hold whole words (word signs), so trim
  // whole tokens and put back any part of the last one that should stay.
  const handleCompleteWord = (replaceChars: number, text: string) => {
    // A picked phrase with a whole sign ("thank you") is signed back on the avatar
    playPhrase(text);
    const snap = { ...sensors };
    setTokens((prev) => {
      const full = prev.map((t) => t.letter).join('');
      const keepLen = Math.max(0, full.length - replaceChars);
      const kept = [...prev];
      let len = full.length;
      while (kept.length && len > keepLen) {
        len -= kept[kept.length - 1].letter.length;
        kept.pop();
      }
      const restore = full.slice(len, keepLen);
      const added = [...restore, ...text, ' '].map((ch, i) => ({
        id: `${Date.now()}-${i}-${Math.random()}`,
        letter: ch,
        timestamp: new Date(),
        source: 'simulator' as const,
        sensorSnapshot: snap,
      }));
      return [...kept, ...added];
    });
  };

  // A letter tapped in the sentence: swap that one character ('' removes it)
  const handleReplaceChar = (index: number, ch: string) => {
    setTokens((prev) => {
      let at = 0;
      return prev.flatMap((t) => {
        const i = index - at;
        at += t.letter.length;
        if (i < 0 || i >= t.letter.length) return [t];
        const letter = t.letter.slice(0, i) + ch + t.letter.slice(i + 1);
        return letter ? [{ ...t, letter }] : [];
      });
    });
  };

  const handleManualAddLetter = (char: string) => {
    handleLetterReceived(char, 'simulator');
  };

  // Letters tapped on screen, not signed: the leaderboard leaves out rounds that used any
  const [tappedLetters, setTappedLetters] = useState(0);
  const handleEmitLetter = useCallback(
    (letter: string) => {
      setTappedLetters((n) => n + 1);
      handleLetterReceived(letter, 'simulator');
    },
    [handleLetterReceived]
  );

  // The other person said something: your sentence so far becomes a message, then theirs follows.
  const handleTheySaid = (text: string) => {
    const now = new Date();
    const mine = sentenceText.trim();
    voice.flush();
    setMessages((prev) => [
      ...prev,
      ...(mine ? [{ id: `me-${now.getTime()}`, from: 'me' as const, text: mine, at: now }] : []),
      { id: `them-${now.getTime()}`, from: 'them', text, at: now },
    ]);
    remoteDoneRef.current = remoteTextRef.current;
    handleClear();
  };

  // Translation history: every turn of the conversation is kept after it's reset
  const [showHistory, setShowHistory] = useState(false);
  const [showAsk, setShowAsk] = useState(false);
  // The AI's fixed sentence replaces yours (it ends with a space, ready for the next word)
  const replaceSentence = (text: string) => {
    const now = new Date();
    const snap = { ...sensors };
    const full = text.replace(/\s+$/, '') + ' ';
    voice.restart();
    setTokens([...full].map((ch, i) => ({ id: `ai-${now.getTime()}-${i}`, letter: ch, timestamp: now, source: 'simulator' as const, sensorSnapshot: snap })));
  };
  const savedTurnsRef = useRef(new Set<string>());
  useEffect(() => {
    for (const m of messages) {
      if (savedTurnsRef.current.has(m.id)) continue;
      savedTurnsRef.current.add(m.id);
      addHistory(user, m.from === 'me' ? 'signed' : 'heard', m.text, m.at.getTime());
    }
  }, [messages, user]);
  // A sentence you signed and then cleared (no reply yet) is kept too
  const saveUnsentSentence = () => addHistory(user, 'signed', sentenceText);
  const clearSentence = () => {
    saveUnsentSentence();
    handleClear();
  };

  const resetConversation = () => {
    saveUnsentSentence();
    setMessages([]);
    setTalkDraft('');
    remoteDoneRef.current = remoteTextRef.current;
    handleClear();
  };

  // Show a letter of the other person's words on the avatar. It isn't yours, so it must not
  // go into your sentence.
  const handleShowLetter = useCallback((letter: string) => {
    setStudyLetter(letter.toUpperCase());
    setSpelledTick((n) => n + 1);
  }, []);

  // Signing out ends the conversation, so the next person here doesn't see it
  const signedIn = !!user;
  useEffect(() => {
    if (signedIn) return;
    setMessages([]);
    setTalkDraft('');
    setTokens([]);
  }, [signedIn]);

  const lastTheySaid = [...messages].reverse().find((m) => m.from === 'them')?.text ?? '';
  const conversation = (
    <Conversation
      messages={messages}
      signing={sentenceText}
      onReset={resetConversation}
      // Sign to Speech has its own Space button and voice switch, beside the sentence
      voice={activeTab === 'intercom' ? { on: voice.on, setOn: voice.setOn, onFinishWord: handleAddSpace } : undefined}
    />
  );

  // The finger readings under the hand show only on Talk; every other page already has a
  // bend meter (Translate) or the sensor sliders (Learn, Tune) showing the same numbers.
  const renderHand = (showReadings: boolean) => (
    <Hand3DVisualizer
      sensors={sensors}
      detectedLetter={detectedLetter}
      targetLetter={studyLetter}
      onLetterSelect={handleEmitLetter}
      showReadings={showReadings}
      letterTick={lettersSigned + spelledTick * 100000}
    />
  );
  const hand = renderHand(false);
  // On Sign to Speech the avatar is the main part of the page: wider and taller
  const bigHand = (
    <Hand3DVisualizer
      sensors={sensors}
      detectedLetter={detectedLetter}
      targetLetter={studyLetter}
      onLetterSelect={handleEmitLetter}
      showReadings={false}
      letterTick={lettersSigned + spelledTick * 100000}
      large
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
  const canShare = !!user && !user.isLocalMode && !user.isAnonymous;
  const viewerStatus = (
    <section className="panel panel-pad space-y-3" aria-live="polite">
      <div className="flex items-center gap-3">
        <div className="panel-icon" aria-hidden="true">
          <Smartphone />
        </div>
        <div>
          <h3 className="panel-title">Showing your glove from another device</h3>
          <p className="panel-sub">
            {lastReceivedAt
              ? 'Receiving. Letters appear here as the glove signs them.'
              : 'Waiting for your glove. Sign in to this account on the device the glove is plugged into.'}
          </p>
        </div>
      </div>
      <button onClick={() => setIsMirrorReceiver(false)} className="panel-btn">
        This device has the glove instead
      </button>
    </section>
  );
  const roleChooser = (
    <section data-tour="device" className="panel panel-pad space-y-3">
      <div>
        <h3 className="panel-title">Which device is this?</h3>
        <p className="panel-sub">
          The glove plugs into a computer or Android phone. An iPhone or iPad can show it from there.
        </p>
      </div>
      <div className="grid sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Device role">
        {[
          { v: false, title: 'This device has the glove', sub: 'Plugged in here by USB', Icon: Plug },
          { v: true, title: 'Show my glove from another device', sub: 'For iPhone and iPad', Icon: Smartphone },
        ].map(({ v, title, sub, Icon }) => (
          <button
            key={String(v)}
            role="radio"
            aria-checked={isMirrorReceiver === v}
            disabled={v && !canShare}
            onClick={() => setIsMirrorReceiver(v)}
            className={`text-left p-3 rounded-2xl border-2 flex items-start gap-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isMirrorReceiver === v ? 'border-[#ff5b2e] bg-[#fff3ee]' : 'border-[#d9dde3] hover:border-[#8a93a3]'
            }`}
          >
            <Icon className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              <span className="block font-semibold text-[14px]">{title}</span>
              <span className="block text-[13px] text-[#5b6372]">{sub}</span>
            </span>
          </button>
        ))}
      </div>
      {!canShare && (
        <p className="text-[13px] text-[#5b6372]">
          To show your glove on another device, sign in with Google or email on both devices (offline and guest
          sessions stay on one device).
        </p>
      )}
    </section>
  );
  const connector = isMirrorReceiver ? viewerStatus : <WebSerialConnector />;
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
  // Practice signs aren't added to the sentence, so they are announced here
  useEffect(() => {
    if (!lastSigned || !practisingRef.current || !a11y.announceLetters) return;
    setAnnouncement(`Signed ${lastSigned.letter.toUpperCase()}`);
  }, [lastSigned, a11y.announceLetters]);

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
        <div className="hidden lg:flex w-11 h-11 rounded-2xl bg-[#ff5b2e] items-center justify-center mb-4" title="Easy ASL">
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
              className={`rail-btn flex-1 lg:flex-none lg:w-20 min-h-12 flex flex-col items-center justify-center gap-0.5 sm:gap-1 rounded-2xl py-1.5 lg:py-3 text-[13px] font-semibold cursor-pointer transition-colors ${
                on ? 'bg-white text-[#0d1321]' : 'text-white/65 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] sm:text-[13px] leading-[1.15] text-center px-1">{m.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="flex-1 min-w-0 lg:pl-24 pb-20 lg:pb-0 flex flex-col">
        {/* Slim top bar */}
        <header className="top-bar sticky top-0 z-30">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-2 sm:pt-0 sm:h-16 flex flex-col sm:flex-row sm:items-center justify-between sm:gap-3">
            <div className="min-w-0 flex sm:block items-center justify-between gap-3">
              <h1
                id="page-title"
                tabIndex={-1}
                className="font-display text-xl sm:text-2xl font-bold leading-none truncate outline-none"
              >
                {mode.label}
              </h1>
              {/* Phones: beside the title, with the icons on a row of their own */}
              <button
                onClick={openTour}
                aria-haspopup="dialog"
                data-tour="help"
                className="sm:hidden shrink-0 min-h-9 text-[13px] font-semibold text-[#3a4150] underline underline-offset-2 whitespace-nowrap cursor-pointer"
              >
                How to use
              </button>
              <p className="hidden sm:block text-[13px] text-[#5b6372] truncate mt-1">
                {mode.hint}
                {user && !user.isLocalMode ? ' · cloud synced' : ' · saved on this device'}
              </p>
            </div>

            <div className="flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2 -mx-2 sm:mx-0">
              <GoToMenu groups={GO_TO} onGo={goTo} />
              <div className="hidden sm:flex items-center">
                <button
                  onClick={openTour}
                  data-tour="help"
                  className="icon-btn"
                  title="How to use the app: a short tour"
                  aria-label="How to use the app"
                  aria-haspopup="dialog"
                >
                  <HelpCircle className="w-5 h-5" />
                </button>
              </div>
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
              </div>
              <button
                onClick={() => setShowAsk(true)}
                className="icon-btn"
                title="Ask a question (AI)"
                aria-label="Ask a question"
                aria-haspopup="dialog"
              >
                <AskIcon className="w-5 h-5" />
              </button>
              <button
                onClick={() => setShowHistory(true)}
                className="icon-btn"
                title="History: what you signed and heard"
                aria-label="History"
                aria-haspopup="dialog"
              >
                <History className="w-5 h-5" />
              </button>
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
                onClick={() => setShowFeedback(true)}
                className="icon-btn"
                title="Send feedback"
                aria-label="Send feedback"
                aria-haspopup="dialog"
              >
                <MessageSquarePlus className="w-5 h-5" />
              </button>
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
                  <button onClick={() => { resetSetupOffer(); logOut(); }} className="icon-btn hover:text-[#c2361a]" title="Sign out" aria-label="Sign out">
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
                  Working offline<span className="hidden sm:inline"> on this device. Sign in to sync across devices.</span>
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
              leftHand={leftStatus.connected || leftShape ? { sensors: leftSensors, shape: leftShape } : null}
              hand={bigHand}
              sensors={sensors}
              detectedLetter={detectedLetter}
              holdingLetter={holding?.letter ?? null}
              holdKey={holding?.key ?? ''}
              nextIn={nextIn}
              holdMs={HOLD_MS}
              resting={handResting}
              tokens={tokens}
              onReplaceChar={handleReplaceChar}
              tools={
                <>
                  {lastTheySaid && (
                    <p className="text-[15px] text-white/80 break-words">
                      <span className="text-white/60">They said: </span>
                      <strong className="text-white">{toCaption(lastTheySaid)}</strong>
                    </p>
                  )}
                  <TranslationPanel
                    currentLetter={detectedLetter}
                    sensorSnapshot={sensors}
                    tokenHistory={tokens}
                    onAddSpace={handleAddSpace}
                    onBackspace={handleBackspace}
                    onClear={clearSentence}
                    onAddLetter={handleManualAddLetter}
                    onCompleteWord={handleCompleteWord}
                    autoSpeak={voice.on}
                    onAutoSpeakChange={voice.setOn}
                  />
                  <AISentenceHelper sentence={sentenceText} onUse={replaceSentence} />
                </>
              }
            />
            <main className="mode-enter flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-4 space-y-4">
              {conversation}
              <details className="group">
                <summary className="cursor-pointer inline-flex items-center gap-2 min-h-10 px-4 rounded-full bg-white border border-[#d9dde3] text-[14px] font-semibold hover:border-[#8a93a3]">
                  <Plug className="w-4 h-4" aria-hidden="true" />
                  Glove connection
                </summary>
                <div className="pt-4 max-w-[760px]">{connector}</div>
              </details>
            </main>
          </>
        )}

        {/* TALK */}
        {activeTab === 'intercom' && (
          <main className="mode-enter flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[auto_1fr] gap-6">
              {/* The avatar is the main part here too: wider and taller */}
              <div className="lg:col-span-7 min-w-0">
                {bigHand}
              </div>
              <div className="lg:col-span-5 lg:row-span-2 min-w-0">
                <TwoWayIntercom
                  onFingerspellLetter={handleShowLetter}
                  draft={talkDraft}
                  onDraftChange={setTalkDraft}
                  lastSaid={lastTheySaid}
                  onSaid={handleTheySaid}
                  onListeningChange={setMicOpen}
                />
              </div>
              {/* Under the avatar on wide screens, last on phones */}
              <div className="lg:col-span-7 min-w-0">{conversation}</div>
            </div>
          </main>
        )}

        {/* LEARN */}
        {activeTab === 'trainer' && (
          <main className="mode-enter flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Stays in view while the lesson scrolls; on phones the lesson comes first */}
              <div className="lg:col-span-7 space-y-6 min-w-0 order-last lg:order-none lg:sticky lg:top-32 lg:self-start">
                {bigHand}
              </div>
              <div className="lg:col-span-5 space-y-6 min-w-0">
                <ASLTrainer
                  currentDetectedLetter={detectedLetter}
                  sensors={sensors}
                  onSetSensorsToSample={updateSensors}
                  onEmitLetter={handleEmitLetter}
                  onSelectStudyLetter={setStudyLetter}
                  tappedLetters={tappedLetters}
                  leftShape={leftShape}
                  lastSigned={isMirrorReceiver ? (tokens[tokens.length - 1] ?? null) : lastSigned}
                  openPart={practiceOpen}
                />
              </div>
            </div>
          </main>
        )}

        {/* SETUP: connect the glove, calibrate it, and how it works */}
        {activeTab === 'setup' && (
          <main className="mode-enter flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
            <div className="flex p-1 rounded-2xl bg-[#e1e5ea] w-full sm:w-auto sm:inline-flex" role="tablist" aria-label="Setup">
              {(
                [
                  ['connect', 'Connect'],
                  ['calibrate', 'Tune & my signs'],
                  ['guide', 'User guide'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={setupPart === id}
                  onClick={() => setSetupPart(id)}
                  className={`flex-auto sm:flex-none h-11 px-2 sm:px-5 rounded-xl text-[14px] font-semibold cursor-pointer ${
                    setupPart === id ? 'bg-white text-[#0d1321] shadow-sm' : 'text-[#3a4150] hover:text-[#0d1321]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {setupPart === 'connect' && (
              <div className="max-w-[760px] space-y-6">
                {roleChooser}
                {!isMirrorReceiver && (
                  <section data-tour="connect" className="panel panel-pad">
                    <GloveSetup
                      rawSensors={rightRaw}
                      lastLetter={lastEmittedLetter}
                      letterCount={tokens.length}
                      onFinish={() => switchMode('glove')}
                    />
                  </section>
                )}
              </div>
            )}
            {setupPart === 'calibrate' && <TuneHandSwitch value={tuneHand} onChange={setTuneHand} />}
            {setupPart === 'calibrate' && tuneHand === 'left' && (
              <LeftGloveTuning
                part={leftPart}
                onPart={setLeftPart}
                rawSensors={leftRaw}
                sensors={leftSensors}
                leftShape={leftShape}
                rightShape={detectedLetter}
              />
            )}
            {setupPart === 'calibrate' && tuneHand === 'right' && (
              <SensorCalibrationStudio
                currentSensors={sensors}
                rawSensors={rightRaw}
                shape={detectedLetter}
                onSetSensors={(s) => {
                  updateSensors(s);
                  switchMode('glove');
                }}
                onRulesUpdated={() => setActiveRules(getAllActiveRules())}
                part={calibratePart}
                onPart={setCalibratePart}
              />
            )}
            {setupPart === 'calibrate' && tuneHand === 'right' && calibratePart === 'record' && (
              <TwoHandRecorder rightShape={detectedLetter} leftShape={leftShape} />
            )}
            {setupPart === 'calibrate' && tuneHand === 'right' && calibratePart === 'signs' && <MyTwoHandSignsList />}
            {setupPart === 'guide' && (
              <UserGuide
                builderOpen={builderOpen}
                onBuilderOpen={setBuilderOpen}
                onShowTour={openTour}
                builderGuide={
              <GloveGuide
                part={guidePart}
                onPart={setGuidePart}
                holdMs={HOLD_MS}
                repeatMs={REPEAT_MS}
                onTryLetter={(s) => {
                  updateSensors(s);
                  switchMode('glove');
                }}
              />
                }
              />
            )}
          </main>
        )}

        </div>
      </div>

      <GloveSetupDialog
        open={showSetup && !showTour}
        onClose={closeSetup}
        rawSensors={rightRaw}
        lastLetter={lastEmittedLetter}
        letterCount={tokens.length}
        onFinish={() => {
          closeSetup();
          switchMode('glove');
        }}
      />
      {showTour && <WelcomeTour again={!!tourFromRef.current} onPage={showTourPage} onClose={closeTour} />}
      <AskAIDialog open={showAsk} onClose={() => setShowAsk(false)} />
      <HistoryDialog open={showHistory} onClose={() => setShowHistory(false)} user={user} />
      <AccessibilityPanel open={showA11y} onClose={() => setShowA11y(false)} volume={volume} onVolume={setVolume} />
      <FeedbackDialog open={showFeedback} onClose={() => setShowFeedback(false)} page={mode.label} />

    </div>
  );
}

/** LETTER_DELAY_MS in the Letters code: how long the glove waits after sending a letter */
const GLOVE_LETTER_WAIT_MS = 2500;

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
      <LoadTimingPanel />
      <UpdateNotice />
    </AuthProvider>
  );
}

function AppContent() {
  const { user, loading } = useAuth();
  useEffect(() => {
    if (!loading) markLoad(user ? 'Sign-in checked (already signed in)' : 'Sign-in screen shown');
    if (!loading && !user) {
      prepareAvatarWhileSigningIn();
      // Whoever signs in from here is offered setup, however the last session ended
      resetSetupOffer();
    }
  }, [loading, user]);
  useEffect(() => {
    if (user) markLoad('Signed in, app opening');
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-300 gap-3">
        <div className="w-10 h-10 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-mono text-slate-400">Loading Easy ASL…</span>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return <ASLTranslatorApp />;
}
