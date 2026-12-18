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
  isAdmin?: boolean;
  role?: 'admin' | 'student' | 'instructor';
}

export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'vihankhetpal@gmail.com',
  'khetpal@gmail.com',
];

export const BOOTSTRAPPED_ADMIN_EMAIL = 'vihankhetpal@gmail.com';

export const isAuthorizedAdminEmail = (email?: string | null): boolean => {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return BOOTSTRAPPED_ADMIN_EMAILS.some((adm) => adm.toLowerCase() === normalized);
};

interface AuthContextType {
  user: AppUser | null;
  loading: boolean;
  isGuest: boolean;
  isLocalMode: boolean;
  isAdmin: boolean;
  authNotice: string | null;
  clearAuthNotice: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (e: string, p: string) => Promise<void>;
  signUpWithEmail: (e: string, p: string, name: string) => Promise<void>;
  signInAsGuest: () => Promise<void>;
  signInLocally: (name?: string, email?: string) => void;
  signInAsAdmin: (customEmail?: string) => void;
  toggleAdminMode: () => void;
  logOut: () => Promise<void>;
}

const LOCAL_STORAGE_KEY = 'asl_translator_local_user';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Validate connection to Firestore on initial boot as required by Firebase skill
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
        const parsed = JSON.parse(saved);
        // Security: vihankhetpal@gmail.com cannot exist in local storage mock sessions
        if (parsed?.email?.toLowerCase().includes('vihankhetpal')) {
          localStorage.removeItem(LOCAL_STORAGE_KEY);
          return null;
        }
        return parsed;
      }
    } catch {
      // Ignore parse errors
    }
    return null;
  };

  const saveLocalSession = (usr: AppUser) => {
    try {
      if (usr.email?.toLowerCase().includes('vihankhetpal')) {
        return; // Never persist mock vihankhetpal@gmail.com sessions
      }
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
        const isVihan = currentUser.email?.toLowerCase() === 'vihankhetpal@gmail.com';
        const isGoogleAuth = currentUser.providerData.some(
          (p) => p.providerId === GoogleAuthProvider.PROVIDER_ID || p.providerId === 'google.com'
        );

        // For vihankhetpal@gmail.com, ONLY Google Firebase provider is accepted
        const isBootstrappedAdmin =
          !currentUser.isAnonymous &&
          isAuthorizedAdminEmail(currentUser.email) &&
          (!isVihan || isGoogleAuth);

        const appUser: AppUser = {
          uid: currentUser.uid,
          email: currentUser.email,
          displayName: currentUser.displayName,
          photoURL: currentUser.photoURL,
          isAnonymous: currentUser.isAnonymous,
          isLocalMode: false,
          isAdmin: isBootstrappedAdmin,
          role: isBootstrappedAdmin ? 'admin' : 'student',
        };
        setUser(appUser);
        clearLocalSession();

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
              role: isBootstrappedAdmin ? 'admin' : 'student',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(
              userDocRef,
              {
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          }

          // If bootstrapped admin, ensure admin record exists in /admins collection
          if (isBootstrappedAdmin) {
            const adminDocRef = doc(db, 'admins', currentUser.uid);
            await setDoc(
              adminDocRef,
              {
                id: currentUser.uid,
                email: currentUser.email,
                role: 'superadmin',
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          } else {
            // Check if user is registered in admins collection
            const adminDocRef = doc(db, 'admins', currentUser.uid);
            const adminSnap = await getDoc(adminDocRef);
            if (adminSnap.exists()) {
              setUser((prev) => (prev ? { ...prev, isAdmin: true, role: 'admin' } : prev));
            }
          }
        } catch (err) {
          console.warn('Firestore user sync notice:', err);
        }
      } else {
        // If not authenticated in Firebase, check for offline / local session
        const local = loadSavedLocalSession();
        if (local) {
          if (local.email?.toLowerCase().includes('vihankhetpal')) {
            clearLocalSession();
            setUser(null);
          } else {
            if (isAuthorizedAdminEmail(local.email) && local.email?.toLowerCase() !== 'vihankhetpal@gmail.com') {
              local.isAdmin = true;
              local.role = 'admin';
            } else {
              local.isAdmin = false;
              local.role = 'student';
            }
            setUser(local);
          }
        } else {
          setUser(null);
        }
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
    if (email.trim().toLowerCase() === 'vihankhetpal@gmail.com') {
      throw new Error(
        'Direct login or password entry for vihankhetpal@gmail.com is restricted. Only Google Firebase sign-in is accepted for this account.'
      );
    }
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
    if (email.trim().toLowerCase() === 'vihankhetpal@gmail.com') {
      throw new Error(
        'Registration or password entry for vihankhetpal@gmail.com is restricted. Only Google Firebase sign-in is accepted.'
      );
    }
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
        setUser(localUser);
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
        err.code === 'auth/admin-restricted-operation'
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
    if (email?.trim().toLowerCase().includes('vihankhetpal')) {
      throw new Error(
        'Offline or simulated login as vihankhetpal@gmail.com is strictly disallowed. Only Google Firebase sign-in is accepted.'
      );
    }
    const isBootstrapped = isAuthorizedAdminEmail(email) && email?.trim().toLowerCase() !== 'vihankhetpal@gmail.com';
    const localUser: AppUser = {
      uid: 'local-' + Math.random().toString(36).substring(2, 9),
      email: email || 'student@glove-lab.local',
      displayName: name,
      isAnonymous: false,
      isLocalMode: true,
      isAdmin: isBootstrapped,
      role: isBootstrapped ? 'admin' : 'student',
    };
    saveLocalSession(localUser);
    setUser(localUser);
  };

  const signInAsAdmin = async () => {
    // Only Google Firebase sign-in is accepted for vihankhetpal@gmail.com
    await signInWithGoogle();
  };

  const toggleAdminMode = () => {
    if (!user) {
      signInAsAdmin();
      return;
    }
    // Only permit toggling for non-vihan accounts or real sessions
    if (user.email?.toLowerCase() === 'vihankhetpal@gmail.com' && user.isLocalMode) {
      return;
    }
    const nextIsAdmin = !user.isAdmin;
    const updated: AppUser = {
      ...user,
      isAdmin: nextIsAdmin,
      role: nextIsAdmin ? 'admin' : 'student',
    };
    saveLocalSession(updated);
    setUser(updated);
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

  const isVihan = user?.email?.toLowerCase() === 'vihankhetpal@gmail.com';
  const isUserAdmin = !!(
    (isVihan ? !user?.isLocalMode && user?.isAdmin : (user?.isAdmin || isAuthorizedAdminEmail(user?.email)))
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isGuest: !!user?.isAnonymous,
        isLocalMode: !!user?.isLocalMode,
        isAdmin: isUserAdmin,
        authNotice,
        clearAuthNotice: () => setAuthNotice(null),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        signInAsGuest,
        signInLocally,
        signInAsAdmin,
        toggleAdminMode,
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
