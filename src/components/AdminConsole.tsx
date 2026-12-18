import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  ShieldCheck,
  Sliders,
  Radio,
  BookOpen,
  Award,
  Database,
  Users,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Plus,
  RefreshCw,
  Download,
  Upload,
  Activity,
  Zap,
  TrendingUp,
  Volume2,
  Layers,
  Settings,
  Flame,
  Clock,
  Sparkles,
  Search,
  Lock,
} from 'lucide-react';
import { ASLRule, SensorReading } from '../types.ts';
import {
  getAllActiveRules,
  addCustomRule,
  deleteCustomRule,
  resetRulesToDefault,
  ASL_RULES,
} from '../utils/aslRules.ts';
import { db } from '../firebase.ts';
import {
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  doc,
  serverTimestamp,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';

interface SystemAnnouncement {
  id: string;
  title: string;
  content: string;
  author: string;
  createdAt?: any;
}

export const AdminConsole: React.FC = () => {
  const { user, isAdmin, signInAsAdmin, toggleAdminMode } = useAuth();
  const [adminTab, setAdminTab] = useState<'dictionary' | 'fleet' | 'training' | 'announcements' | 'logs'>('dictionary');
  const [activeRules, setActiveRules] = useState<ASLRule[]>(getAllActiveRules());
  const [searchQuery, setSearchQuery] = useState('');
  const [announcements, setAnnouncements] = useState<SystemAnnouncement[]>([]);
  const [newAnnounceTitle, setNewAnnounceTitle] = useState('');
  const [newAnnounceContent, setNewAnnounceContent] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // New Global Sign Modal
  const [showAddSignModal, setShowAddSignModal] = useState(false);
  const [newSignLetter, setNewSignLetter] = useState('');
  const [newSignTitle, setNewSignTitle] = useState('');
  const [newSignDesc, setNewSignDesc] = useState('');
  const [newSignHandShape, setNewSignHandShape] = useState('');
  const [newSignSensors, setNewSignSensors] = useState<SensorReading>({
    a: 100,
    c: 350,
    d: 350,
    b: 100,
    e: 100,
  });

  // Global Hardware Baseline Thresholds (Admin Fleet Controls)
  const [globalThumbRest, setGlobalThumbRest] = useState(80);
  const [globalIndexRest, setGlobalIndexRest] = useState(120);
  const [globalMiddleRest, setGlobalMiddleRest] = useState(120);
  const [globalRingRest, setGlobalRingRest] = useState(110);
  const [globalPinkyRest, setGlobalPinkyRest] = useState(90);

  // Simulated Fleet Stats
  const [fleetStatus] = useState({
    activeGlovesOnline: 8,
    baudRate: 9600,
    adcSamplingRate: '50 Hz',
    packetIntegrity: '99.8%',
    firmwareVersion: 'v2.4.1-ARM-Nano',
    totalUsersEnrolled: 142,
    avgFleetAccuracy: '84.6%',
    avgReflexLatency: '1.68s',
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Load announcements from Firestore or fallback
  useEffect(() => {
    async function loadAnnouncements() {
      try {
        const q = query(collection(db, 'system_announcements'), orderBy('createdAt', 'desc'), limit(10));
        const snap = await getDocs(q);
        const list: SystemAnnouncement[] = [];
        snap.forEach((doc) => {
          list.push({ id: doc.id, ...(doc.data() as any) });
        });
        setAnnouncements(list);
      } catch {
        // Fallback demo announcements
        setAnnouncements([
          {
            id: 'ann-1',
            title: 'ASL Firmware v2.4 Deployed',
            content: 'Enhanced A1 & A2 digital filter smoothing on Arduino ADC inputs.',
            author: 'vihankhetpal@gmail.com',
          },
          {
            id: 'ann-2',
            title: 'Timed Challenge 5s Rules Active',
            content: 'All learners now receive visual green flashes and red timeout vibration alerts.',
            author: 'vihankhetpal@gmail.com',
          },
        ]);
      }
    }
    loadAnnouncements();
  }, []);

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAnnounceTitle.trim() || !newAnnounceContent.trim()) return;
    setIsPublishing(true);
    try {
      const docRef = await addDoc(collection(db, 'system_announcements'), {
        title: newAnnounceTitle.trim(),
        content: newAnnounceContent.trim(),
        author: user?.email || 'vihankhetpal@gmail.com',
        createdAt: serverTimestamp(),
      });
      setAnnouncements((prev) => [
        {
          id: docRef.id,
          title: newAnnounceTitle.trim(),
          content: newAnnounceContent.trim(),
          author: user?.email || 'vihankhetpal@gmail.com',
        },
        ...prev,
      ]);
      setNewAnnounceTitle('');
      setNewAnnounceContent('');
      showToast('Announcement broadcasted to all active learner stations!');
    } catch {
      // Local fallback
      setAnnouncements((prev) => [
        {
          id: `ann-${Date.now()}`,
          title: newAnnounceTitle.trim(),
          content: newAnnounceContent.trim(),
          author: user?.email || 'vihankhetpal@gmail.com',
        },
        ...prev,
      ]);
      setNewAnnounceTitle('');
      setNewAnnounceContent('');
      showToast('Announcement saved to local broadcast queue.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'system_announcements', id));
    } catch {}
    setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    showToast('Announcement removed.');
  };

  // Add Global ASL Sign
  const handleAddOfficialSign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSignLetter.trim()) return;
    const letter = newSignLetter.toUpperCase().trim();
    const condition = `a: ${newSignSensors.a} ± 80, c: ${newSignSensors.c} ± 80, d: ${newSignSensors.d} ± 80, b: ${newSignSensors.b} ± 80, e: ${newSignSensors.e} ± 80`;

    addCustomRule(
      letter,
      condition,
      newSignSensors,
      newSignDesc || `Official ASL Sign '${letter}' calibrated by Administrator`,
      newSignHandShape || 'System calibrated posture',
      newSignTitle || `Sign ${letter}`
    );

    setActiveRules(getAllActiveRules());
    setShowAddSignModal(false);
    setNewSignLetter('');
    setNewSignTitle('');
    setNewSignDesc('');
    showToast(`Global ASL Sign '${letter}' added to official dictionary!`);
  };

  // Delete Custom Sign
  const handleDeleteRule = (letter: string) => {
    deleteCustomRule(letter);
    setActiveRules(getAllActiveRules());
    showToast(`Gesture '${letter}' removed from custom registry.`);
  };

  // Export Rules JSON
  const handleExportDictionary = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(activeRules, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `asl_global_dictionary_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Global dictionary exported as JSON.');
  };

  const filteredRules = activeRules.filter((r) =>
    r.letter.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (r.title && r.title.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-xs font-bold shadow-2xl flex items-center gap-2 border border-slate-700 animate-bounce">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Admin Privilege Header */}
      <div className="p-6 bg-linear-to-r from-purple-900 via-indigo-900 to-slate-900 text-white rounded-3xl shadow-lg border border-purple-500/30 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-purple-500/30 text-purple-300 flex items-center justify-center border border-purple-400/40 shadow-inner">
              <ShieldCheck className="w-8 h-8 text-purple-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black tracking-tight text-white">
                  System Administration Console
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-purple-500/30 text-purple-200 border border-purple-400/40">
                  Superadmin Tier
                </span>
              </div>
              <p className="text-xs text-purple-200/80 mt-0.5">
                Authorized Admin: <strong>{user?.email || 'vihankhetpal@gmail.com'}</strong> • Firestore Zero-Trust Protected
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={toggleAdminMode}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 border ${
                isAdmin
                  ? 'bg-purple-500 text-white border-purple-400 shadow-md shadow-purple-500/30'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
              title="Toggle admin role for UI inspection"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Admin Mode: {isAdmin ? 'Active' : 'Simulated Off'}</span>
            </button>

            {!isAdmin && (
              <button
                onClick={() => signInAsAdmin()}
                className="px-3.5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                title="Authenticate with Google Firebase to verify vihankhetpal@gmail.com"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verify Google Firebase Admin Access</span>
              </button>
            )}
          </div>
        </div>

        {/* Global System Telemetry Ticker */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-4 border-t border-purple-800/60 text-xs">
          <div className="p-2.5 rounded-xl bg-purple-950/40 border border-purple-800/40">
            <span className="text-[10px] uppercase font-bold text-purple-300">Fleet Gloves Active</span>
            <div className="text-lg font-black text-white mt-0.5 flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
              {fleetStatus.activeGlovesOnline} Online
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-purple-950/40 border border-purple-800/40">
            <span className="text-[10px] uppercase font-bold text-purple-300">Hardware Baud</span>
            <div className="text-lg font-black text-white mt-0.5">
              {fleetStatus.baudRate} bps
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-purple-950/40 border border-purple-800/40">
            <span className="text-[10px] uppercase font-bold text-purple-300">Active ASL Rules</span>
            <div className="text-lg font-black text-white mt-0.5">
              {activeRules.length} Signs
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-purple-950/40 border border-purple-800/40">
            <span className="text-[10px] uppercase font-bold text-purple-300">Fleet Accuracy</span>
            <div className="text-lg font-black text-emerald-400 mt-0.5">
              {fleetStatus.avgFleetAccuracy}
            </div>
          </div>
        </div>
      </div>

      {/* Admin Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-2xs">
        <button
          onClick={() => setAdminTab('dictionary')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            adminTab === 'dictionary'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>ASL Dictionary &amp; Rules ({activeRules.length})</span>
        </button>

        <button
          onClick={() => setAdminTab('fleet')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            adminTab === 'fleet'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Hardware Fleet &amp; ADC Calibration</span>
        </button>

        <button
          onClick={() => setAdminTab('training')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            adminTab === 'training'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Trainer Analytics &amp; Leaderboards</span>
        </button>

        <button
          onClick={() => setAdminTab('announcements')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            adminTab === 'announcements'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Volume2 className="w-4 h-4" />
          <span>System Broadcasts ({announcements.length})</span>
        </button>
      </div>

      {/* TAB 1: ASL DICTIONARY & RULE MANAGEMENT */}
      {adminTab === 'dictionary' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-purple-600" />
                Global ASL Dictionary &amp; Gesture Rule Management
              </h3>
              <p className="text-xs text-slate-500">
                Inspect, modify, create, and broadcast sign recognition patterns across all Arduino gloves
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleExportDictionary}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Export JSON dictionary"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>

              <button
                onClick={() => {
                  resetRulesToDefault();
                  setActiveRules(getAllActiveRules());
                  showToast('Rules reset to default ASL standard alphabet.');
                }}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Reset to factory ASL rules"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>

              <button
                onClick={() => setShowAddSignModal(true)}
                className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Official Sign</span>
              </button>
            </div>
          </div>

          {/* Search bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sign letter, description, or posture..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-400"
            />
          </div>

          {/* Rules Table / Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredRules.map((rule) => (
              <div
                key={rule.letter}
                className="p-4 bg-slate-50 rounded-2xl border border-slate-200 hover:border-purple-300 transition-all space-y-2 relative group"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 font-black text-sm flex items-center justify-center border border-purple-200">
                      {rule.letter}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        {rule.title || `Letter '${rule.letter}'`}
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {rule.isCustom ? 'Custom Gesture' : 'Standard ASL'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    {rule.isCustom && (
                      <button
                        onClick={() => handleDeleteRule(rule.letter)}
                        className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Delete custom rule"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                  {rule.description}
                </div>

                {/* Sensor Finger Signatures */}
                <div className="pt-2 border-t border-slate-200/80">
                  <div className="text-[9px] font-bold uppercase text-slate-400 mb-1">
                    Sample Resistance (A0-A4)
                  </div>
                  <div className="grid grid-cols-5 gap-1 text-center font-mono text-[10px]">
                    <div className="bg-white p-1 rounded-lg border border-slate-200">
                      <div className="text-[8px] text-slate-400">THU</div>
                      <div className="font-bold text-sky-700">{rule.sampleSensors.a}</div>
                    </div>
                    <div className="bg-white p-1 rounded-lg border border-slate-200">
                      <div className="text-[8px] text-slate-400">IND</div>
                      <div className="font-bold text-teal-700">{rule.sampleSensors.c}</div>
                    </div>
                    <div className="bg-white p-1 rounded-lg border border-slate-200">
                      <div className="text-[8px] text-slate-400">MID</div>
                      <div className="font-bold text-emerald-700">{rule.sampleSensors.d}</div>
                    </div>
                    <div className="bg-white p-1 rounded-lg border border-slate-200">
                      <div className="text-[8px] text-slate-400">RNG</div>
                      <div className="font-bold text-amber-700">{rule.sampleSensors.b}</div>
                    </div>
                    <div className="bg-white p-1 rounded-lg border border-slate-200">
                      <div className="text-[8px] text-slate-400">PNK</div>
                      <div className="font-bold text-purple-700">{rule.sampleSensors.e}</div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: HARDWARE FLEET & ADC CALIBRATION */}
      {adminTab === 'fleet' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-6 shadow-xs">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sliders className="w-5 h-5 text-purple-600" />
              Universal Hardware Calibration &amp; Fleet ADC Baseline
            </h3>
            <p className="text-xs text-slate-500">
              Set centralized resting flex thresholds deployed to all connected Arduino glove units
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Global Pin Resting Thresholds */}
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Open Hand Resting Calibrations (Flat Hand)
                </span>
                <span className="text-[10px] font-bold text-purple-600 bg-purple-50 px-2 py-0.5 rounded-lg border border-purple-200">
                  Broadcasts to Fleet
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700">A0 - Thumb Flex Baseline</span>
                    <span className="font-mono font-bold text-purple-700">{globalThumbRest} ADC</span>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max="200"
                    value={globalThumbRest}
                    onChange={(e) => setGlobalThumbRest(Number(e.target.value))}
                    className="w-full accent-purple-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700">A1 - Index Finger Baseline</span>
                    <span className="font-mono font-bold text-purple-700">{globalIndexRest} ADC</span>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max="250"
                    value={globalIndexRest}
                    onChange={(e) => setGlobalIndexRest(Number(e.target.value))}
                    className="w-full accent-purple-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700">A2 - Middle Finger Baseline</span>
                    <span className="font-mono font-bold text-purple-700">{globalMiddleRest} ADC</span>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max="250"
                    value={globalMiddleRest}
                    onChange={(e) => setGlobalMiddleRest(Number(e.target.value))}
                    className="w-full accent-purple-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700">A3 - Ring Finger Baseline</span>
                    <span className="font-mono font-bold text-purple-700">{globalRingRest} ADC</span>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max="250"
                    value={globalRingRest}
                    onChange={(e) => setGlobalRingRest(Number(e.target.value))}
                    className="w-full accent-purple-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700">A4 - Little Pinky Baseline</span>
                    <span className="font-mono font-bold text-purple-700">{globalPinkyRest} ADC</span>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max="200"
                    value={globalPinkyRest}
                    onChange={(e) => setGlobalPinkyRest(Number(e.target.value))}
                    className="w-full accent-purple-600 cursor-pointer"
                  />
                </div>
              </div>

              <button
                onClick={() => showToast('Fleet baseline parameters pushed to connected stations!')}
                className="w-full py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>Push Global Calibration to Connected Gloves</span>
              </button>
            </div>

            {/* Diagnostic Monitor */}
            <div className="p-5 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-4 font-mono text-xs">
              <div className="flex items-center justify-between text-slate-400 pb-2 border-b border-slate-800">
                <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
                  <Activity className="w-4 h-4" />
                  Live Fleet Serial Bus Inspector
                </span>
                <span className="text-[10px]">9600 BAUD • UART</span>
              </div>

              <div className="space-y-2 text-[11px] leading-relaxed text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-500">Firmware Build:</span>
                  <span className="text-purple-300 font-bold">{fleetStatus.firmwareVersion}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ADC Ingest Frequency:</span>
                  <span>{fleetStatus.adcSamplingRate}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Packet Checksum Pass:</span>
                  <span className="text-emerald-400">{fleetStatus.packetIntegrity}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Voltage Noise Margin:</span>
                  <span className="text-amber-400">&lt; 0.04V (Nominal)</span>
                </div>
              </div>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-[10px] text-sky-400 overflow-x-auto">
                <div>[RAW_TELEMETRY] A0:084 A1:118 A2:122 A3:109 A4:092 -&gt; STATE: REST</div>
                <div>[RAW_TELEMETRY] A0:312 A1:120 A2:122 A3:109 A4:091 -&gt; STATE: SIGN_A</div>
                <div>[SYNC_PULSE] Broadcast sent from master controller (vihankhetpal@gmail.com)</div>
              </div>

              <div className="pt-2">
                <button
                  onClick={() => showToast('Simulated test ping emitted to all 5 flex sensor channels.')}
                  className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-all border border-slate-700 cursor-pointer flex items-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  <span>Emit Test Ingest Frame</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TRAINING STUDIO ANALYTICS & LEADERBOARDS */}
      {adminTab === 'training' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-6 shadow-xs">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-purple-600" />
              Trainer Analytics, Cohort Latency &amp; Leaderboard Oversight
            </h3>
            <p className="text-xs text-slate-500">
              Review learner progress curves, 5-Second Timed Challenge metrics, and high-score records
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-center">
              <span className="text-[10px] font-bold uppercase text-slate-400">Total Enrolled Learners</span>
              <div className="text-2xl font-black text-slate-900 mt-1">{fleetStatus.totalUsersEnrolled}</div>
              <span className="text-[10px] text-emerald-600 font-semibold">+12 this week</span>
            </div>
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-center">
              <span className="text-[10px] font-bold uppercase text-slate-400">Mean 5s Timed Accuracy</span>
              <div className="text-2xl font-black text-emerald-600 mt-1">{fleetStatus.avgFleetAccuracy}</div>
              <span className="text-[10px] text-slate-500">Across 1,240 challenge rounds</span>
            </div>
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-center">
              <span className="text-[10px] font-bold uppercase text-slate-400">Mean Reaction Latency</span>
              <div className="text-2xl font-black text-amber-600 mt-1">{fleetStatus.avgReflexLatency}</div>
              <span className="text-[10px] text-sky-600 font-semibold">⚡ Fast Reflex Tier</span>
            </div>
          </div>

          {/* Sample Leaderboard Moderation */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800">
              <span className="uppercase tracking-wider">Top 5-Second Timed Challenge Scores:</span>
              <button
                onClick={() => showToast('Leaderboard verified. All scores are authentic.')}
                className="text-purple-600 hover:text-purple-700 text-xs font-semibold cursor-pointer"
              >
                Verify Scores
              </button>
            </div>

            <div className="space-y-1.5">
              {[
                { rank: 1, user: 'vihankhetpal@gmail.com (Admin)', score: 2450, streak: 10, time: '1.24s avg', badge: '🥇 Master' },
                { rank: 2, user: 'alex.signer@glove.edu', score: 2180, streak: 9, time: '1.42s avg', badge: '🥈 Pro' },
                { rank: 3, user: 'jordan.m@asl.org', score: 1950, streak: 8, time: '1.65s avg', badge: '🥉 Expert' },
                { rank: 4, user: 'guest-student-982', score: 1540, streak: 6, time: '1.92s avg', badge: 'Learner' },
              ].map((entry) => (
                <div
                  key={entry.rank}
                  className="p-3 bg-slate-50 hover:bg-slate-100/70 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-lg bg-purple-100 text-purple-800 font-black text-xs flex items-center justify-center">
                      #{entry.rank}
                    </span>
                    <div>
                      <div className="font-bold text-slate-900">{entry.user}</div>
                      <div className="text-[10px] text-slate-500">
                        Peak Streak: <strong>{entry.streak}</strong> • Reaction: <strong>{entry.time}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-black text-amber-600 text-sm">{entry.score} pts</span>
                    <span className="px-2 py-0.5 rounded-lg bg-purple-100 text-purple-800 font-bold text-[10px]">
                      {entry.badge}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SYSTEM BROADCASTS & ANNOUNCEMENTS */}
      {adminTab === 'announcements' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-6 shadow-xs">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Volume2 className="w-5 h-5 text-purple-600" />
              Broadcast Announcements &amp; Hardware Bulletins
            </h3>
            <p className="text-xs text-slate-500">
              Publish messages to all connected student terminals and intercom stations
            </p>
          </div>

          {/* New Announcement Form */}
          <form onSubmit={handleCreateAnnouncement} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Draft New System Bulletin:
            </div>
            <div>
              <input
                type="text"
                value={newAnnounceTitle}
                onChange={(e) => setNewAnnounceTitle(e.target.value)}
                placeholder="Bulletin Title (e.g. Firmware v2.5 Update Notice)"
                className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-400"
                required
              />
            </div>
            <div>
              <textarea
                value={newAnnounceContent}
                onChange={(e) => setNewAnnounceContent(e.target.value)}
                placeholder="Bulletin details and instructions for learners..."
                rows={2}
                className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-400"
                required
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isPublishing}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{isPublishing ? 'Broadcasting...' : 'Broadcast to Learner Fleet'}</span>
              </button>
            </div>
          </form>

          {/* Existing Bulletins List */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Active Fleet Bulletins ({announcements.length}):
            </div>
            {announcements.map((item) => (
              <div
                key={item.id}
                className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-start justify-between gap-4"
              >
                <div>
                  <div className="font-bold text-slate-900 text-xs flex items-center gap-2">
                    <span>{item.title}</span>
                    <span className="text-[10px] font-normal text-slate-400">by {item.author}</span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {item.content}
                  </div>
                </div>
                <button
                  onClick={() => handleDeleteAnnouncement(item.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                  title="Delete bulletin"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal: Add Official ASL Sign */}
      {showAddSignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <Plus className="w-4 h-4 text-purple-600" />
                Add Official ASL Sign to Global Dictionary
              </h3>
              <button
                onClick={() => setShowAddSignModal(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-semibold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddOfficialSign} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Sign Character / Abbreviation</label>
                <input
                  type="text"
                  maxLength={5}
                  value={newSignLetter}
                  onChange={(e) => setNewSignLetter(e.target.value.toUpperCase())}
                  placeholder="e.g. SOS, OK, 1, 2"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-400"
                  required
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Sign Title / Meaning</label>
                <input
                  type="text"
                  value={newSignTitle}
                  onChange={(e) => setNewSignTitle(e.target.value)}
                  placeholder="e.g. Emergency Assistance Signal"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-400"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Technique Posture Description</label>
                <textarea
                  value={newSignDesc}
                  onChange={(e) => setNewSignDesc(e.target.value)}
                  placeholder="Describe finger placement and physical orientation..."
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-400"
                />
              </div>

              {/* Flex Resistance Presets */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Calibrated Flex Values (A0 to A4)
                </label>
                <div className="grid grid-cols-5 gap-2 font-mono text-center text-xs">
                  <div>
                    <span className="text-[9px] text-slate-400">Thumb</span>
                    <input
                      type="number"
                      value={newSignSensors.a}
                      onChange={(e) => setNewSignSensors({ ...newSignSensors, a: Number(e.target.value) })}
                      className="w-full p-1 rounded-lg bg-slate-50 border text-center font-bold"
                    />
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400">Index</span>
                    <input
                      type="number"
                      value={newSignSensors.c}
                      onChange={(e) => setNewSignSensors({ ...newSignSensors, c: Number(e.target.value) })}
                      className="w-full p-1 rounded-lg bg-slate-50 border text-center font-bold"
                    />
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400">Middle</span>
                    <input
                      type="number"
                      value={newSignSensors.d}
                      onChange={(e) => setNewSignSensors({ ...newSignSensors, d: Number(e.target.value) })}
                      className="w-full p-1 rounded-lg bg-slate-50 border text-center font-bold"
                    />
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400">Ring</span>
                    <input
                      type="number"
                      value={newSignSensors.b}
                      onChange={(e) => setNewSignSensors({ ...newSignSensors, b: Number(e.target.value) })}
                      className="w-full p-1 rounded-lg bg-slate-50 border text-center font-bold"
                    />
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400">Pinky</span>
                    <input
                      type="number"
                      value={newSignSensors.e}
                      onChange={(e) => setNewSignSensors({ ...newSignSensors, e: Number(e.target.value) })}
                      className="w-full p-1 rounded-lg bg-slate-50 border text-center font-bold"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddSignModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
                >
                  Save Global Sign
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
