import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  getDocs,
  serverTimestamp,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db, auth } from '../firebase.ts';
import { ASLRule, SensorReading, TranslationToken } from '../types.ts';
import {
  inflateCustomRule,
  loadCustomRules,
  saveCustomRuleToLocal,
  deleteCustomRuleFromLocal,
} from './aslRules.ts';
import { handleFirestoreError, OperationType } from './firestoreError.ts';

export interface SyncedCalibration {
  a: { pin: string; variable: string; name: string; openVal: number; closedVal: number; threshold: number };
  c: { pin: string; variable: string; name: string; openVal: number; closedVal: number; threshold: number };
  d: { pin: string; variable: string; name: string; openVal: number; closedVal: number; threshold: number };
  b: { pin: string; variable: string; name: string; openVal: number; closedVal: number; threshold: number };
  e: { pin: string; variable: string; name: string; openVal: number; closedVal: number; threshold: number };
}

export interface LiveStreamPayload {
  sensors: SensorReading;
  detectedLetter: string | null;
  updatedAt: number;
  deviceName?: string;
}

/**
 * Sync custom gestures across devices
 */
export async function syncCustomGestureToCloud(rule: ASLRule): Promise<void> {
  const user = auth.currentUser;
  if (!user) return; // Works locally if not signed into Firebase

  const path = `users/${user.uid}/custom_gestures/${rule.letter.toLowerCase()}`;
  try {
    const docRef = doc(db, 'users', user.uid, 'custom_gestures', rule.letter.toLowerCase());
    await setDoc(
      docRef,
      {
        id: rule.letter.toLowerCase(),
        userId: user.uid,
        letter: rule.letter,
        title: rule.title || `Sign: ${rule.letter.toUpperCase()}`,
        conditionCode: rule.conditionCode,
        description: rule.description,
        aslHandShape: rule.aslHandShape,
        sampleSensors: rule.sampleSensors,
        isCustom: true,
        createdAt: rule.createdAt || new Date().toISOString(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Remove custom gesture from Cloud
 */
export async function deleteCustomGestureFromCloud(letter: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  const path = `users/${user.uid}/custom_gestures/${letter.toLowerCase()}`;
  try {
    const docRef = doc(db, 'users', user.uid, 'custom_gestures', letter.toLowerCase());
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Subscribe to cloud custom gestures and sync down to local dictionary
 */
export function subscribeToCloudCustomGestures(
  onUpdate?: (rules: ASLRule[]) => void
): () => void {
  const user = auth.currentUser;
  if (!user) return () => {};

  const colPath = `users/${user.uid}/custom_gestures`;
  const q = collection(db, 'users', user.uid, 'custom_gestures');

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const cloudRules: ASLRule[] = [];
      snapshot.forEach((d) => {
        const data = d.data();
        if (data.letter && data.sampleSensors) {
          const inflated = inflateCustomRule({
            letter: data.letter,
            title: data.title,
            conditionCode: data.conditionCode,
            sampleSensors: data.sampleSensors,
            description: data.description,
            aslHandShape: data.aslHandShape,
            createdAt: data.createdAt,
            isCustom: true,
          });
          cloudRules.push(inflated);
          // Persist each cloud rule to localStorage
          saveCustomRuleToLocal(inflated);
        }
      });
      if (onUpdate) onUpdate(cloudRules);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, colPath);
    }
  );

  return unsubscribe;
}

/**
 * Sync calibration thresholds across devices
 */
export async function syncCalibrationToCloud(calibration: SyncedCalibration): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  const path = `users/${user.uid}/calibration/current`;
  try {
    const docRef = doc(db, 'users', user.uid, 'calibration', 'current');
    await setDoc(
      docRef,
      {
        id: 'current',
        userId: user.uid,
        calibration,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Subscribe to calibration changes from other devices
 */
export function subscribeToCloudCalibration(
  onCalibrationReceived: (calibration: SyncedCalibration) => void
): () => void {
  const user = auth.currentUser;
  if (!user) return () => {};

  const path = `users/${user.uid}/calibration/current`;
  const docRef = doc(db, 'users', user.uid, 'calibration', 'current');

  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data && data.calibration) {
          onCalibrationReceived(data.calibration as SyncedCalibration);
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

/**
 * Save translation token to cloud history
 */
export async function saveTranslationToCloud(token: TranslationToken): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  const path = `users/${user.uid}/translations/${token.id}`;
  try {
    const docRef = doc(db, 'users', user.uid, 'translations', token.id);
    await setDoc(docRef, {
      id: token.id,
      userId: user.uid,
      text: token.letter,
      source: token.source,
      sensorSnapshot: token.sensorSnapshot,
      timestamp: token.timestamp.toISOString(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Broadcast real-time live glove state to other paired devices
 */
export async function broadcastLiveGloveState(
  sensors: SensorReading,
  detectedLetter: string | null,
  /** The sentence so far, and a number that goes up with every new letter (even a repeat) */
  sentence?: { text: string; seq: number }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  const path = `users/${user.uid}/live_stream/current`;
  try {
    const docRef = doc(db, 'users', user.uid, 'live_stream', 'current');
    await setDoc(
      docRef,
      {
        id: 'current',
        userId: user.uid,
        sensors,
        detectedLetter,
        ...(sentence ? { text: sentence.text, seq: sentence.seq } : {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    // Non-blocking live broadcast
    console.debug('Live broadcast tick notice:', error);
  }
}

/**
 * Subscribe to live broadcast from master glove device
 */
export function subscribeToLiveGloveStream(
  onStreamUpdate: (payload: {
    sensors: SensorReading;
    detectedLetter: string | null;
    text?: string;
    seq?: number;
  }) => void
): () => void {
  const user = auth.currentUser;
  if (!user) return () => {};

  const path = `users/${user.uid}/live_stream/current`;
  const docRef = doc(db, 'users', user.uid, 'live_stream', 'current');

  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data && data.sensors) {
          onStreamUpdate({
            sensors: data.sensors as SensorReading,
            detectedLetter: data.detectedLetter || null,
            text: typeof data.text === 'string' ? data.text : undefined,
            seq: typeof data.seq === 'number' ? data.seq : undefined,
          });
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}
