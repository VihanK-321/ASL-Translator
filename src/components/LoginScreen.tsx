import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { Lock, Mail, User, ShieldCheck, ArrowRight, AlertCircle, Play, Hand, Smartphone } from 'lucide-react';
import { DemoGlove } from './DemoGlove.tsx';
import { canAddToHomeScreen } from '../utils/homeScreen.ts';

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
    <div className="min-h-screen grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] bg-[#eef0f3] text-[#0d1321]">
      {/* Stage side: brand and a live spelling demo */}
      <section className="stage-band text-white flex flex-col justify-between gap-8 px-6 sm:px-10 py-8 lg:py-12">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#ff5b2e] flex items-center justify-center">
            <Hand className="w-6 h-6 text-white" />
          </div>
          <span className="font-display text-lg font-bold">Easy ASL</span>
        </div>

        <div className="max-w-xl">
          <h1 className="font-display text-4xl sm:text-5xl font-bold leading-[1.05]">
            Fingerspell with your glove. Read it in English.
          </h1>
          <p className="mt-4 text-base text-white/70 max-w-md">
            Five flex sensors read your hand, the app turns each held sign into a letter, and your words appear as
            you sign.
          </p>
        </div>

        {/* Sized by the card's own width: beside the form it only gets half the window */}
        <div className="@container" aria-hidden="true">
        <div className="flex items-end gap-4 @[560px]:gap-6 bg-white text-[#0d1321] rounded-3xl px-4 @[560px]:px-6 pt-4 pb-4 shadow-[0_18px_50px_rgba(0,0,0,0.35)]">
          <DemoGlove className="w-28 h-36 @[560px]:w-44 @[560px]:h-60 shrink-0 drop-shadow-[0_10px_20px_rgba(13,19,33,0.18)]" />
          <div className="relative w-24 h-24 @[560px]:w-28 @[560px]:h-28 shrink-0">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full -rotate-90">
              <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(13,19,33,0.1)" strokeWidth="4" />
              <circle cx="50" cy="50" r="46" fill="none" stroke="#ff5b2e" strokeWidth="4" strokeLinecap="round"
                pathLength={100} className="hold-ring demo-ring" />
            </svg>
            <span className="demo-letter absolute inset-0 flex items-center justify-center font-display text-6xl font-bold" />
          </div>
          <div className="hidden @[425px]:flex shrink-0 items-end gap-2 h-24">
            {[46, 78, 86, 80, 64].map((h, i) => (
              <div key={i} className="w-6 rounded-full bg-[#eef0f3] relative overflow-hidden" style={{ height: `${h}px` }}>
                <div className={`demo-bar demo-bar-${i} absolute bottom-0 inset-x-0 rounded-full`} />
              </div>
            ))}
          </div>
          <div className="bg-[#f7f8fa] border border-[#e4e7ec] rounded-2xl px-4 py-3 font-display text-2xl font-bold min-w-0 hidden @[760px]:block">
            <span className="demo-caption" />
            <span className="caret" />
          </div>
        </div>
        </div>
      </section>

      {/* Sign-in side */}
      <section className="flex items-center justify-center px-5 sm:px-10 py-10">
        <div className="w-full max-w-md flex flex-col gap-5">
          <div>
            <h2 className="font-display text-3xl font-bold leading-tight">
              {isSignUp ? 'Create your account' : 'Sign in'}
            </h2>
            <p className="text-[15px] text-[#5b6372] mt-1">
              Sign in to sync your progress, calibration and custom signs across devices.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full min-h-12 flex items-center justify-center gap-3 px-4 rounded-2xl text-[15px] font-semibold bg-[#0d1321] hover:bg-[#1c2539] text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center">
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
            </span>
            Continue with Google
          </button>

          <div className="flex items-center gap-3 text-[13px] text-[#5b6372]">
            <div className="h-px flex-1 bg-[#d9dde3]" />
            or use email
            <div className="h-px flex-1 bg-[#d9dde3]" />
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-[#e1e5ea] rounded-2xl" role="tablist">
            {[
              { up: false, label: 'Sign in' },
              { up: true, label: 'Create account' },
            ].map((t) => (
              <button
                key={t.label}
                type="button"
                role="tab"
                aria-selected={isSignUp === t.up}
                onClick={() => {
                  setIsSignUp(t.up);
                  setError(null);
                }}
                className={`min-h-11 text-[15px] font-semibold rounded-xl transition-colors cursor-pointer ${
                  isSignUp === t.up ? 'bg-white text-[#0d1321] shadow-xs' : 'text-[#5b6372] hover:text-[#0d1321]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="flex flex-col gap-2 p-4 rounded-2xl bg-[#fff1ec] border border-[#ffc9b8] text-[#8a2410] text-[14px]">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => signInLocally(displayName || 'Student User', email)}
                className="self-start inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl bg-white border border-[#ffc9b8] font-semibold cursor-pointer hover:bg-[#fff8f5]"
              >
                <Play className="w-4 h-4" />
                Continue on this computer instead
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {isSignUp && (
              <label className="flex flex-col gap-1.5">
                <span className="text-[14px] font-medium">Your name</span>
                <span className="login-field">
                  <User className="w-5 h-5" />
                  <input
                    id="login-name"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Maya Chen"
                    autoComplete="name"
                  />
                </span>
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-[14px] font-medium">Email</span>
              <span className="login-field">
                <Mail className="w-5 h-5" />
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  autoComplete="email"
                />
              </span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="flex justify-between items-center text-[14px] font-medium">
                Password
                <button
                  type="button"
                  onClick={fillDemoAccount}
                  className="text-[13px] font-semibold text-[#c2361a] hover:underline cursor-pointer"
                >
                  Use demo account
                </button>
              </span>
              <span className="login-field">
                <Lock className="w-5 h-5" />
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                />
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-12 flex items-center justify-center gap-2 px-4 rounded-2xl text-[15px] font-semibold bg-[#ff5b2e] hover:bg-[#ec4a1d] text-white transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                'Signing in…'
              ) : (
                <>
                  {isSignUp ? 'Create account' : 'Sign in with email'}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-[#d9dde3]">
            <p className="text-[13px] text-[#5b6372] mb-2">No account needed</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleGuestSignIn}
                disabled={loading}
                className="min-h-12 flex items-center justify-center gap-2 px-4 rounded-2xl text-[15px] font-semibold bg-white hover:bg-[#f6f7f9] border border-[#d9dde3] transition-colors cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-5 h-5 text-[#1f9d6b]" />
                Continue as Guest
              </button>
              <button
                type="button"
                onClick={() => signInLocally('ASL Lab Researcher')}
                className="min-h-12 flex items-center justify-center gap-2 px-4 rounded-2xl text-[15px] font-semibold bg-white hover:bg-[#f6f7f9] border border-[#d9dde3] transition-colors cursor-pointer"
              >
                <Play className="w-5 h-5 text-[#ff5b2e]" />
                Offline Simulator
              </button>
            </div>
            <p className="text-[13px] text-[#5b6372] mt-2">
              Guest syncs to the cloud when you're online. The simulator works offline and saves on this computer.
            </p>
          </div>

          {canAddToHomeScreen() && (
            <details className="rounded-2xl bg-white border border-[#d9dde3] px-4 py-1">
              <summary className="min-h-11 flex items-center gap-2 text-[15px] font-semibold cursor-pointer list-none">
                <Smartphone className="w-5 h-5 text-[#ff5b2e]" aria-hidden="true" />
                Add Easy ASL to your home screen
              </summary>
              <ol className="list-decimal pl-5 pb-3 space-y-1 text-[14px] text-[#3a4150]">
                <li>Tap your browser's Share button (a square with an arrow pointing up).</li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
                </li>
                <li>Open Easy ASL from its new icon and sign in there once.</li>
              </ol>
            </details>
          )}
        </div>
      </section>
    </div>
  );
};
