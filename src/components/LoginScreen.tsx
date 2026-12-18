import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  Lock,
  Mail,
  User,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  AlertCircle,
  Play,
  HelpCircle,
  Cloud,
  CheckCircle2,
} from 'lucide-react';

export const LoginScreen: React.FC = () => {
  const {
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    signInAsGuest,
    signInLocally,
  } = useAuth();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showConfigHelp, setShowConfigHelp] = useState(false);

  // Firebase only allows sign-in from domains listed in the project's Auth settings.
  const unauthorizedDomainMessage = () =>
    `Firebase won't allow sign-in from "${window.location.hostname}". In the Firebase console, open ` +
    `Authentication → Settings → Authorized domains, click "Add domain", enter ` +
    `"${window.location.hostname}", save, then try again.`;

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      console.error('Google sign in error:', err);
      setError(
        err.code === 'auth/unauthorized-domain'
          ? unauthorizedDomainMessage()
          : err.code === 'auth/network-request-failed'
          ? "You're offline, so Google sign-in isn't available. Use \"Continue as Guest\" or \"Launch Instant Offline Simulator\" instead."
          : err.message || 'Google sign-in failed. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (email.trim().toLowerCase() === 'vihankhetpal@gmail.com') {
      setError(
        'Direct login or password entry for vihankhetpal@gmail.com is blocked. Only Google Firebase sign-in is accepted for this administrator account.'
      );
      setLoading(false);
      return;
    }

    try {
      if (isSignUp) {
        if (!displayName.trim()) {
          throw new Error('Please provide your name.');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        await signUpWithEmail(email, password, displayName);
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err: any) {
      let msg = err.message || 'Authentication failed.';
      if (err.code === 'auth/operation-not-allowed') {
        signInLocally(displayName || email.split('@')[0], email);
        return;
      } else if (
        err.code === 'auth/user-not-found' ||
        err.code === 'auth/wrong-password' ||
        err.code === 'auth/invalid-credential'
      ) {
        msg = 'Invalid email or password. Check your credentials or sign up.';
      } else if (err.code === 'auth/email-already-in-use') {
        msg = 'An account with this email already exists. Please sign in instead.';
      } else if (err.code === 'auth/weak-password') {
        msg = 'Password should be at least 6 characters.';
      } else if (err.code === 'auth/unauthorized-domain') {
        msg = unauthorizedDomainMessage();
      } else if (err.code === 'auth/network-request-failed') {
        msg = "You're offline, so accounts can't be checked. Use \"Continue as Guest\" or \"Launch Instant Offline Simulator\" to keep working on this computer.";
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleGuestSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInAsGuest();
    } catch (err: any) {
      // No internet (or anonymous sign-in disabled): continue as a local guest on this computer.
      if (err.code === 'auth/operation-not-allowed' || err.code === 'auth/network-request-failed') {
        signInLocally('Guest Student');
        return;
      }
      setError(err.message || 'Guest access failed.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemoAccount = () => {
    setEmail('student@asl-glove.com');
    setPassword('asl123456');
    setDisplayName('ASL Researcher');
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4 sm:p-6 text-slate-100">
      {/* Decorative background glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col gap-6">
        {/* Header Branding */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-sky-600/10 border border-sky-500/30 text-sky-400 mb-1">
            <Sparkles className="w-6 h-6 text-sky-400" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            ASL Signal Translator
          </h1>
          <p className="text-xs text-slate-400 max-w-xs mx-auto">
            Cross-device smart glove interpreter, gesture recorder &amp; translation studio
          </p>
        </div>

        {/* PRIMARY ACTION: Sign in with Google (Firebase Native Provider) */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-2xl text-xs font-bold bg-white hover:bg-slate-100 text-slate-900 transition-all shadow-md active:scale-[0.99] cursor-pointer disabled:opacity-50"
          >
            {/* Google Colorful G Icon */}
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>Continue with Google (Sync Across Devices)</span>
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Pre-configured &amp; active for seamless cross-device sync</span>
          </div>
        </div>

        {/* Divider */}
        <div className="relative flex items-center justify-center">
          <div className="border-t border-slate-800 w-full" />
          <span className="bg-slate-900 px-3 text-[11px] text-slate-500 uppercase tracking-wider">
            or email sign in
          </span>
        </div>

        {/* Informational Banner about Firebase Email Provider Config */}
        <div className="bg-sky-950/40 border border-sky-800/60 rounded-2xl p-3 text-xs text-sky-200/90 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sky-300 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
              <Cloud className="w-3.5 h-3.5 text-sky-400" />
              Cross-Device Cloud Sync
            </span>
            <button
              onClick={() => setShowConfigHelp(!showConfigHelp)}
              className="text-[11px] text-sky-400 hover:text-sky-300 underline inline-flex items-center gap-1 cursor-pointer"
            >
              <HelpCircle className="w-3 h-3" />
              {showConfigHelp ? 'Hide info' : 'Provider details'}
            </button>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            Google Sign-in is ready out of the box. Email/Password can also be used; if disabled in your Firebase console, the app runs locally without interruption!
          </p>

          {showConfigHelp && (
            <div className="pt-2 border-t border-sky-800/40 text-[11px] text-slate-300 space-y-1.5">
              <p className="font-medium text-amber-300">
                To enable custom Email/Password in Firebase:
              </p>
              <ol className="list-decimal list-inside space-y-1 text-slate-300 pl-1">
                <li>Go to <strong>Firebase Console &gt; Authentication</strong></li>
                <li>Select the <strong>Sign-in method</strong> tab</li>
                <li>Enable <strong>Email/Password</strong> and click Save</li>
              </ol>
            </div>
          )}
        </div>

        {/* Tab Toggle: Sign In vs Sign Up */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950/80 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => {
              setIsSignUp(false);
              setError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              !isSignUp
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Email Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setIsSignUp(true);
              setError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              isSignUp
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="flex flex-col gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => signInLocally(displayName || 'Student User', email)}
              className="mt-1 self-start inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 rounded-lg text-rose-200 text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <Play className="w-3 h-3" />
              Bypass &amp; Continue in Instant Session
            </button>
          </div>
        )}

        {/* Email/Password Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignUp && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Display Name</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Maya Chen"
                  className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-hidden focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Email Address</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-hidden focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-xs font-medium text-slate-300">Password</label>
              <button
                type="button"
                onClick={fillDemoAccount}
                className="text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                Use Demo Student Account
              </button>
            </div>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-hidden focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white transition-all disabled:opacity-50 shadow-md cursor-pointer"
          >
            {loading ? (
              <span>Authenticating...</span>
            ) : (
              <>
                <span>{isSignUp ? 'Create Firebase Account' : 'Sign In with Email'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </form>

        {/* Quick Launch / Fallback Buttons */}
        <div className="space-y-2 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={handleGuestSignIn}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700/80 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Continue as Guest</span>
          </button>

          <button
            type="button"
            onClick={() => signInLocally('ASL Lab Researcher')}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold bg-sky-950/60 hover:bg-sky-900/60 text-sky-300 border border-sky-800/80 transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-sky-400 fill-sky-400" />
            <span>Launch Instant Offline Simulator</span>
          </button>
        </div>

        {/* Backend status footer */}
        <div className="pt-2 text-center border-t border-slate-800/80 text-[11px] text-slate-500 flex items-center justify-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span>Firebase Firestore &amp; Cross-Device Sync Ready</span>
        </div>
      </div>
    </div>
  );
};
