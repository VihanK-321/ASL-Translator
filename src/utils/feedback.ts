import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase.ts';

export type FeedbackKind = 'problem' | 'idea' | 'praise';
export const FEEDBACK_MAX = 2000;

/**
 * Saves one piece of feedback under the sender's own account (users/{uid}/feedback), which the
 * database rules already keep private to them. The app's owner reads it all in the Firebase console:
 * Firestore, Query builder, Collection group "feedback".
 */
export async function sendFeedback(f: {
  kind: FeedbackKind;
  message: string;
  page: string;
  replyTo: string | null;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in');
  // Offline, Firestore would wait silently for a connection, so say so instead
  if (!navigator.onLine) throw new Error('No internet connection');
  await addDoc(collection(db, 'users', user.uid, 'feedback'), {
    kind: f.kind,
    message: f.message.trim().slice(0, FEEDBACK_MAX),
    page: f.page,
    replyTo: f.replyTo,
    browser: navigator.userAgent,
    screen: `${window.innerWidth}x${window.innerHeight}`,
    userId: user.uid,
    createdAt: serverTimestamp(),
  });
}
