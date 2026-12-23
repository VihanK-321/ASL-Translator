import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, getDocFromServer } from 'firebase/firestore';
import { auth, db } from '../firebase.ts';

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL?: string | null;
  isAnonymous: boolean;
  isLocalMode?: boolean;
  /** First sign-in of an account made today (guests don't count) */
  isNewAccount?: boolean;
}

/** True until the account signs in a second time, on any device, for up to a day. */
function isNewAccount(u: User): boolean {
  const made = Date.parse(u.metadata.creationTime ?? '');
  const signedIn = Date.parse(u.metadata.lastSignInTime ?? '');
  return !u.isAnonymous && Math.abs(signedIn - made) < 5000 && Date.now() - made < 86400000;
}

interface AuthContextType {
  user: AppUser | null;
  loading: boolean;
  isGuest: boolean;
  isLocalMode: boolean;
  authNotice: string | null;
  clearAuthNotice: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (e: string, p: string) => Promise<void>;
  signUpWithEmail: (e: string, p: string, name: string) => Promise<void>;
  signInAsGuest: () => Promise<void>;
  signInLocally: (name?: string, email?: string) => void;
  logOut: () => Promise<void>;
}

const LOCAL_STORAGE_KEY = 'asl_translator_local_user';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Validate connection to Firestore on initial boot
  useEffect(() => {
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
    testConnection();
  }, []);

  // Load saved local user session if any
  const loadSavedLocalSession = (): AppUser | null => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const { uid, email, displayName, photoURL, isAnonymous, isLocalMode } = JSON.parse(saved);
        return { uid, email, displayName, photoURL, isAnonymous, isLocalMode };
      }
    } catch {
      // Ignore parse errors
    }
    return null;
  };

  const saveLocalSession = (usr: AppUser) => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(usr));
    } catch {
      // Ignore storage errors
    }
  };

  const clearLocalSession = () => {
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        const appUser: AppUser = {
          uid: currentUser.uid,
          email: currentUser.email,
          displayName: currentUser.displayName,
          photoURL: currentUser.photoURL,
          isAnonymous: currentUser.isAnonymous,
          isLocalMode: false,
          isNewAccount: isNewAccount(currentUser),
        };
        setUser(appUser);
        clearLocalSession();
        // Open the app now; the user record below updates in the background. Waiting for those
        // two database round trips kept the screen blank for about two seconds on every visit.
        setLoading(false);

        try {
          const userDocRef = doc(db, 'users', currentUser.uid);
          const userSnap = await getDoc(userDocRef);
          if (!userSnap.exists()) {
            await setDoc(userDocRef, {
              id: currentUser.uid,
              email: currentUser.email || 'user@asl-translator.cloud',
              displayName:
                currentUser.displayName ||
                (currentUser.isAnonymous ? 'Guest Student' : 'ASL User'),
              isAnonymous: currentUser.isAnonymous,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(userDocRef, { updatedAt: serverTimestamp() }, { merge: true });
          }
        } catch (err) {
          console.warn('Firestore user sync notice:', err);
        }
        return;
      } else {
        // If not authenticated in Firebase, check for offline / local session
        setUser(loadSavedLocalSession());
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    setAuthNotice(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      console.error('Google sign in error:', err);
      if (err.code === 'auth/popup-closed-by-user') {
        return;
      }
      throw err;
    }
  };

  const signInWithEmail = async (email: string, pass: string) => {
    try {
      await signInWithEmailAndPassword(auth, email, pass);
    } catch (err: any) {
      if (err.code === 'auth/operation-not-allowed') {
        const localUser: AppUser = {
          uid: 'local-' + btoa(email.toLowerCase()).replace(/=/g, '').slice(0, 12),
          email: email.trim(),
          displayName: email.split('@')[0],
          isAnonymous: false,
          isLocalMode: true,
        };
        saveLocalSession(localUser);
        setUser(localUser);
        setAuthNotice(
          'Firebase Email/Password provider is disabled in Firebase Console (auth/operation-not-allowed). To sync across devices with Firebase, use "Sign in with Google" or enable Email/Password in your Firebase Console.'
        );
        return;
      }
      throw err;
    }
  };

  const signUpWithEmail = async (email: string, pass: string, name: string) => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      if (cred.user) {
        await updateProfile(cred.user, { displayName: name });
        try {
          const userDocRef = doc(db, 'users', cred.user.uid);
          await setDoc(userDocRef, {
            id: cred.user.uid,
            email,
            displayName: name,
            isAnonymous: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (dbErr) {
          console.warn('Firestore user record write notice:', dbErr);
        }
      }
    } catch (err: any) {
      if (err.code === 'auth/operation-not-allowed') {
        const localUser: AppUser = {
          uid: 'local-' + Date.now().toString(36),
          email: email.trim(),
          displayName: name.trim() || email.split('@')[0],
          isAnonymous: false,
          isLocalMode: true,
        };
        saveLocalSession(localUser);
        setUser({ ...localUser, isNewAccount: true });
        setAuthNotice(
          'Firebase Email/Password provider is disabled in Firebase Console (auth/operation-not-allowed). To sync across devices with Firebase, use "Sign in with Google" or enable Email/Password in your Firebase Console.'
        );
        return;
      }
      throw err;
    }
  };

  const signInAsGuest = async () => {
    try {
      const cred = await signInAnonymously(auth);
      if (cred.user) {
        await updateProfile(cred.user, { displayName: 'Guest Student' });
      }
    } catch (err: any) {
      if (
        err.code === 'auth/operation-not-allowed' ||
        err.code === 'auth/admin-restricted-operation' // Firebase error code: anonymous sign-in disabled
      ) {
        const localGuest: AppUser = {
          uid: 'guest-' + Math.random().toString(36).substring(2, 9),
          email: null,
          displayName: 'Guest Student',
          isAnonymous: true,
          isLocalMode: true,
        };
        saveLocalSession(localGuest);
        setUser(localGuest);
        setAuthNotice(
          'Firebase Anonymous sign-in is disabled in Firebase Console. Started in Local Mode. For cross-device sync, use "Sign in with Google".'
        );
        return;
      }
      throw err;
    }
  };

  const signInLocally = (name = 'ASL Student', email?: string) => {
    const localUser: AppUser = {
      uid: 'local-' + Math.random().toString(36).substring(2, 9),
      email: email || 'student@glove-lab.local',
      displayName: name,
      isAnonymous: false,
      isLocalMode: true,
    };
    saveLocalSession(localUser);
    setUser(localUser);
  };

  const logOut = async () => {
    clearLocalSession();
    setUser(null);
    try {
      await signOut(auth);
    } catch (e) {
      console.warn('Sign out notice:', e);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isGuest: !!user?.isAnonymous,
        isLocalMode: !!user?.isLocalMode,
        authNotice,
        clearAuthNotice: () => setAuthNotice(null),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        signInAsGuest,
        signInLocally,
        logOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
