import { FormEvent, useState } from 'react';
import { ArrowRight, Mail, Lock, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BillioLogo } from '@/components/BillioLogo';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { isNativePlatform } from '@/lib/platform';

export function AuthPage() {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail, configured } = useAuth();
  const [showEmail, setShowEmail] = useState(false);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setSubmitting(true);
    const res = await signInWithGoogle();
    if (res.error) setError(res.error);
    setSubmitting(false);
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    if (mode === 'signin') {
      const res = await signInWithEmail(email, password);
      if (res.error) setError(res.error);
    } else {
      const res = await signUpWithEmail(email, password, fullName);
      if (res.error) setError(res.error);
      else setInfo('Account created. Check your email to verify, or sign in.');
    }
    setSubmitting(false);
  };

  const handleResetPassword = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim()) {
      setError('Enter your email address first, then tap Forgot password.');
      return;
    }
    setSubmitting(true);
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/`,
    });
    if (resetErr) setError(resetErr.message);
    else setInfo('Password reset link sent! Check your email inbox.');
    setSubmitting(false);
  };

  return (
    <div className="obsidian-canvas transition-push-left flex min-h-screen flex-col justify-between text-white">
      <div className="flex flex-1 flex-col items-center justify-center px-6 pt-12 pb-8 text-center safe-top">
        <BillioLogo size={80} className="mb-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)]" />
        <h1 className="text-3xl font-semibold tracking-[-0.02em]">Billio</h1>
        <p className="mt-2 max-w-xs text-sm text-zinc-400">
          Direct receipt &amp; dispatch updates between distributor and bookstores.
        </p>

        {!configured && (
          <div className="mt-6 w-full max-w-xs rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 text-left text-xs text-[#F59E0B]">
            Supabase env vars missing. Copy <span className="tabular-mono">.env.example</span> to{' '}
            <span className="tabular-mono">.env.local</span> to enable live auth.
          </div>
        )}
      </div>

      <div className="rounded-t-[32px] bg-white px-6 pb-8 pt-7 text-[#111111] safe-bottom">
        <div className="mx-auto max-w-sm">
          <h2 className="text-xl font-semibold tracking-[-0.02em]">Welcome back</h2>
          <p className="mt-1 text-sm text-zinc-500">Sign in to view your assigned receipts.</p>

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogle}
            className="mt-5 flex w-full items-center justify-center gap-3 rounded-2xl bg-[#09090B] px-5 py-4 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.24-.94 2.29-2 2.99v2.48h3.23c1.89-1.74 2.98-4.3 2.98-7.35 0-.71-.06-1.4-.18-2.1z"
              />
              <path
                fill="#E4E4E7"
                d="M12.17 22c2.7 0 4.96-.9 6.62-2.45l-3.23-2.48c-.9.6-2.05.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H3.23v2.56C4.88 19.74 8.27 22 12.17 22z"
              />
              <path
                fill="#A1A1AA"
                d="M6.56 13.9a5.98 5.98 0 0 1 0-3.8V7.54H3.23a9.99 9.99 0 0 0 0 8.92l3.33-2.56z"
              />
              <path
                fill="#D4D4D8"
                d="M12.17 5.97c1.47 0 2.79.51 3.83 1.5l2.87-2.87C17.13 2.99 14.87 2 12.17 2 8.27 2 4.88 4.26 3.23 7.54l3.33 2.56c.79-2.37 3-4.13 5.61-4.13z"
              />
            </svg>
            Continue with Google
          </button>

          {!showEmail ? (
            <button
              type="button"
              onClick={() => setShowEmail(true)}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F4F4F5] px-5 py-3.5 text-sm font-medium text-[#111111] transition-colors hover:bg-zinc-200"
            >
              <Mail className="h-4 w-4" strokeWidth={1.5} />
              Use Email &amp; Password
            </button>
          ) : (
            <form onSubmit={handleEmailSubmit} className="mt-4 space-y-3">
              {mode === 'signup' && (
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-400" strokeWidth={1.5} />
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    aria-label="Full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full name"
                    className="w-full rounded-2xl bg-[#F4F4F5] py-3 pl-10 pr-4 text-sm text-[#111111] outline-none ring-1 ring-transparent focus:ring-[#09090B]"
                  />
                </div>
              )}
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-400" strokeWidth={1.5} />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  aria-label="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full rounded-2xl bg-[#F4F4F5] py-3 pl-10 pr-4 text-sm text-[#111111] outline-none ring-1 ring-transparent focus:ring-[#09090B]"
                />
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-400" strokeWidth={1.5} />
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  aria-label="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full rounded-2xl bg-[#F4F4F5] py-3 pl-10 pr-4 text-sm text-[#111111] outline-none ring-1 ring-transparent focus:ring-[#09090B]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F4F4F5] px-5 py-3.5 text-sm font-semibold text-[#111111] ring-1 ring-zinc-300 transition-colors hover:bg-zinc-200 disabled:opacity-60"
              >
                {mode === 'signin' ? 'Sign in with Email' : 'Create Account'}
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </button>

              <div className="flex items-center justify-between pt-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
                  className="text-zinc-600 hover:text-[#111111]"
                >
                  {mode === 'signin' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
                </button>
                {mode === 'signin' && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleResetPassword}
                    className="text-zinc-600 hover:text-[#111111] hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
            </form>
          )}

          {error && (
            <p className="mt-3 rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-[#B91C1C]">{error}</p>
          )}
          {info && (
            <p className="mt-3 rounded-xl bg-[#DCFCE7] px-3 py-2 text-xs font-medium text-[#15803D]">{info}</p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] text-zinc-600">
            {!isNativePlatform() && (
              <Link to="/join" className="hover:text-[#111111] hover:underline">
                Install App / APK
              </Link>
            )}
            <Link to="/privacy" className="hover:text-[#111111] hover:underline">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-[#111111] hover:underline">
              Terms
            </Link>
            <Link to="/about" className="hover:text-[#111111] hover:underline">
              Built by Arif
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
