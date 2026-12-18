export interface SensorReading {
  a: number; // A0 - Thumb
  c: number; // A1 - Index
  d: number; // A2 - Middle
  b: number; // A3 - Ring
  e: number; // A4 - Little / Pinky
}

export type FingerKey = 'a' | 'c' | 'd' | 'b' | 'e';

export interface FingerInfo {
  key: FingerKey;
  pin: string;
  variable: string;
  name: string;
  thresholdGuide: string;
}

export interface RuleCriterion {
  label: string;
  passed: boolean;
  actualValue: number;
}

export interface ASLRule {
  letter: string;
  title?: string;
  conditionCode: string;
  sampleSensors: SensorReading;
  description: string;
  aslHandShape: string;
  isCustom?: boolean;
  /** Shown in learning views but never detected (the glove sketch has no rule for it). */
  appOnly?: boolean;
  createdAt?: string;
  evaluator: (s: SensorReading) => boolean;
  matchDetails: (s: SensorReading) => {
    matches: boolean;
    criteria: RuleCriterion[];
  };
}

export interface TranslationToken {
  id: string;
  letter: string;
  timestamp: Date;
  source: 'serial' | 'simulator' | 'preset' | 'stream';
  sensorSnapshot: SensorReading;
}

export interface SerialStatus {
  connected: boolean;
  portName?: string;
  baudRate: number;
  error?: string;
  isSupported: boolean;
}

export interface TrainingSession {
  id: string;
  date: string;
  timestamp: number;
  mode: 'timed' | 'speed' | 'cards' | 'words';
  modeLabel: string;
  totalAttempts: number;
  successfulAttempts: number;
  accuracy: number; // percentage, e.g. 80
  avgReactionTime: number; // in seconds, e.g. 1.75
  bestStreak: number;
  finalScore: number;
}

