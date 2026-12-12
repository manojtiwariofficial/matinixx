import type { ConfirmationResult } from 'firebase/auth';
import { AlertCircle, CheckCircle2, Copy, Globe, Mail, Play, Smartphone } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  clearPhoneRecaptcha,
  confirmPhoneOtp,
  mapFirebaseAuthError,
  registerWithEmail,
  requestPasswordReset,
  sendPhoneOtp,
  signInWithEmail,
  signInWithGoogle,
} from '../authentication/authService';
import { BrandLogo } from '../components/BrandLogo';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useApp } from '../contexts/AppContext';
import { useLanguage } from '../contexts/LanguageContext';
import { hasCompletedLanguageSelection } from '../utilities/languagePreference';

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const { languageOption, openSwitcher, t } = useLanguage();
  return (
    <div className="min-h-screen bg-[#000000] flex flex-col items-center justify-center px-4 py-16 relative">
      <div className="absolute top-5 right-5 flex items-center gap-2">
        <PWAInstallButton compact />
        <button
          type="button"
          data-tv-focusable="true"
          onClick={openSwitcher}
          aria-label={`${t('nav.language')}: ${languageOption.label}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] border border-[#B8BEC6]/15 hover:border-[#D8006C]/75 text-xs font-semibold text-[#ECEEF0] hover:text-[#FF3B9A] transition-colors cursor-pointer"
        >
          <Globe className="w-3.5 h-3.5 text-[#FF3B9A]" />
          <span>{languageOption.nativeLabel}</span>
        </button>
      </div>
      <div className="mb-8">
        <BrandLogo size="lg" />
      </div>
      <div className="w-full max-w-md bg-[#141417] border border-white/10 rounded-2xl p-6 sm:p-8 shadow-2xl">
        <h1 className="font-display text-2xl font-bold text-white mb-1">{title}</h1>
        <p className="text-sm text-zinc-400 mb-6">{subtitle}</p>
        {children}
      </div>
      <p className="text-xs text-zinc-500 mt-6 text-center max-w-sm">
        MATINIXX Viewer accounts are strictly for personal streaming. Studio management requires a separate MATINIXX STUDIO portal.
      </p>
    </div>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isGuestSession, enterGuestMode, authReady, pushToast } = useApp();
  const [authMethod, setAuthMethod] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [phoneConfirmation, setPhoneConfirmation] = useState<ConfirmationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isUpgradeMode = new URLSearchParams(location.search).get('upgrade') === '1';

  const requestedFrom =
    typeof (location.state as { from?: string } | null)?.from === 'string' &&
    (location.state as { from: string }).from !== '/login'
      ? (location.state as { from: string }).from
      : '/';

  const routeAfterAuth = (uid: string) => {
    if (hasCompletedLanguageSelection(uid)) {
      navigate(requestedFrom, { replace: true });
    } else {
      navigate('/select-language', { replace: true, state: { from: requestedFrom } });
    }
  };

  useEffect(() => {
    if (!authReady) return;
    if (user) {
      routeAfterAuth(user.uid);
    } else if (isGuestSession && !isUpgradeMode) {
      routeAfterAuth('guest');
    }
  }, [authReady, user, isGuestSession, isUpgradeMode]);

  const handleGuestLogin = () => {
    setError(null);
    enterGuestMode();
    routeAfterAuth('guest');
  };

  useEffect(() => {
    return () => {
      clearPhoneRecaptcha();
    };
  }, []);

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      const signedInUser = await signInWithGoogle();
      pushToast('Signed in with Google', 'success');
      routeAfterAuth(signedInUser.uid);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setLoading(true);
    try {
      const signedInUser = await signInWithEmail(email, password);
      pushToast('Welcome back to MATINIXX', 'success');
      routeAfterAuth(signedInUser.uid);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!phoneNumber.trim()) {
      setError('Please enter your phone number with country code (e.g. +919876543210).');
      return;
    }
    setLoading(true);
    try {
      const confirmation = await sendPhoneOtp(phoneNumber, 'matinixx-phone-recaptcha');
      setPhoneConfirmation(confirmation);
      pushToast('OTP sent via SMS. Enter the 6-digit code.', 'success');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneConfirmation) return;
    setError(null);
    setLoading(true);
    try {
      const signedInUser = await confirmPhoneOtp(phoneConfirmation, otpCode);
      pushToast('Signed in with Phone OTP', 'success');
      routeAfterAuth(signedInUser.uid);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Sign In" subtitle="Sync your profiles, My List, and Continue Watching across devices.">
      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 mb-5" role="alert">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1 space-y-2">
            <p>{error}</p>
            {error.includes('Authorized Domains') && typeof window !== 'undefined' && (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(window.location.hostname);
                  pushToast(`Copied "${window.location.hostname}"`, 'success');
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                Copy domain: {window.location.hostname}
              </button>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        disabled={loading}
        data-tv-initial="true"
        data-tv-focusable="true"
        data-testid="guest-login-btn"
        onClick={handleGuestLogin}
        className="w-full py-3.5 px-4 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] transition-colors disabled:opacity-60 cursor-pointer mb-3 flex items-center justify-center gap-2 shadow-lg shadow-[#D8006C]/25"
      >
        <Play className="w-4 h-4 fill-current" />
        <span>Continue as Guest (No Email / Password)</span>
      </button>

      <button
        type="button"
        disabled={loading}
        data-tv-focusable="true"
        onClick={handleGoogle}
        className="w-full py-3 px-4 rounded-xl bg-white text-[#000000] font-bold text-sm hover:bg-zinc-200 transition-colors disabled:opacity-60 cursor-pointer mb-5"
      >
        Continue with Google
      </button>

      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#000000] border border-white/10 mb-5" role="tablist" aria-label="Sign-in method">
        <button
          type="button"
          role="tab"
          aria-selected={authMethod === 'email'}
          onClick={() => {
            setAuthMethod('email');
            setError(null);
          }}
          className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            authMethod === 'email' ? 'bg-white/15 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Mail className="w-3.5 h-3.5" />
          Email &amp; Password
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={authMethod === 'phone'}
          onClick={() => {
            setAuthMethod('phone');
            setError(null);
          }}
          className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            authMethod === 'phone' ? 'bg-white/15 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          Phone OTP
        </button>
      </div>

      {authMethod === 'email' ? (
        <form onSubmit={handleEmailLogin} className="space-y-4" noValidate>
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white focus:border-[#D8006C]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="text-xs font-medium text-zinc-300">
                Password
              </label>
              <Link to="/forgot-password" className="text-xs text-[#FF3B9A] hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white focus:border-[#D8006C]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            data-tv-focusable="true"
            className="w-full py-3 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      ) : !phoneConfirmation ? (
        <form onSubmit={handleSendOtp} className="space-y-4" noValidate>
          <div>
            <label htmlFor="login-phone" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Mobile Number (with country code)
            </label>
            <input
              id="login-phone"
              type="tel"
              autoComplete="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white focus:border-[#D8006C]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Sending OTP…' : 'Send Verification OTP'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4" noValidate>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-otp" className="text-xs font-medium text-zinc-300">
                6-Digit SMS Code
              </label>
              <button
                type="button"
                onClick={() => {
                  setPhoneConfirmation(null);
                  setOtpCode('');
                  setError(null);
                }}
                className="text-xs text-[#FF3B9A] hover:underline cursor-pointer"
              >
                Change number
              </button>
            </div>
            <input
              id="login-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm tracking-widest text-white focus:border-[#D8006C]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Verifying OTP…' : 'Verify & Sign In'}
          </button>
        </form>
      )}

      <div id="matinixx-phone-recaptcha" />

      <div className="mt-6 pt-5 border-t border-white/10 flex flex-col items-center justify-center gap-2 text-xs text-zinc-400">
        <span>
          New to MATINIXX?{' '}
          <Link to="/register" className="text-[#FF3B9A] font-semibold hover:underline">
            Create account
          </Link>
        </span>
        {isUpgradeMode && isGuestSession && !user && (
          <Link to="/" className="text-zinc-300 hover:text-white underline underline-offset-4">
            Return to watching as Guest
          </Link>
        )}
      </div>
    </AuthShell>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { user, enterGuestMode, authReady, pushToast } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authReady && user) {
      navigate(hasCompletedLanguageSelection(user.uid) ? '/' : '/select-language', { replace: true });
    }
  }, [authReady, user, navigate]);

  const handleGuestContinue = () => {
    enterGuestMode();
    navigate(hasCompletedLanguageSelection('guest') ? '/' : '/select-language', { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Please enter your display name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    setLoading(true);
    try {
      await registerWithEmail(name, email, password);
      pushToast('Account created! Choose your preferred language to start watching.', 'success');
      navigate('/select-language', { replace: true });
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      const signedInUser = await signInWithGoogle();
      pushToast('Signed in with Google', 'success');
      navigate(hasCompletedLanguageSelection(signedInUser.uid) ? '/' : '/select-language', { replace: true });
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Create Viewer Account" subtitle="Set up multi-profile viewing, parental controls, and synced watchlists.">
      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 mb-5" role="alert">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        disabled={loading}
        data-tv-initial="true"
        data-tv-focusable="true"
        onClick={handleGuestContinue}
        className="w-full py-3 px-4 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] transition-colors disabled:opacity-60 cursor-pointer mb-3 flex items-center justify-center gap-2"
      >
        <Play className="w-4 h-4 fill-current" />
        <span>Continue as Guest (No Email / Password)</span>
      </button>

      <button
        type="button"
        disabled={loading}
        data-tv-focusable="true"
        onClick={handleGoogle}
        className="w-full py-3 px-4 rounded-xl bg-white text-[#000000] font-bold text-sm hover:bg-zinc-200 transition-colors disabled:opacity-60 cursor-pointer mb-5"
      >
        Sign Up with Google
      </button>

      <div className="relative flex items-center justify-center mb-5">
        <div className="border-t border-white/10 w-full" />
        <span className="bg-[#141417] px-3 text-xs text-zinc-500 whitespace-nowrap">or use email</span>
        <div className="border-t border-white/10 w-full" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="reg-name" className="block text-xs font-medium text-zinc-300 mb-1.5">
            Full Name
          </label>
          <input
            id="reg-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Aarav Sharma"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white focus:border-[#D8006C]"
          />
        </div>
        <div>
          <label htmlFor="reg-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
            Email Address
          </label>
          <input
            id="reg-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white focus:border-[#D8006C]"
          />
        </div>
        <div>
          <label htmlFor="reg-password" className="block text-xs font-medium text-zinc-300 mb-1.5">
            Password (minimum 6 characters)
          </label>
          <input
            id="reg-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Create a strong password"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white focus:border-[#D8006C]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] transition-colors disabled:opacity-60 cursor-pointer"
        >
          {loading ? 'Creating account…' : 'Create Account'}
        </button>
      </form>

      <p className="mt-6 text-xs text-zinc-400 text-center">
        Already have an account?{' '}
        <Link to="/login" className="text-[#FF3B9A] font-semibold hover:underline">
          Sign In
        </Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid account email address.');
      return;
    }
    setLoading(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Reset Password" subtitle="Enter your account email and we will send a secure password reset link.">
      {sent ? (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-200 mb-6">
          <div className="flex items-center gap-2 font-semibold mb-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Reset Email Sent
          </div>
          <p className="text-xs text-emerald-200/80">
            Check <span className="font-semibold">{email}</span> for instructions to reset your MATINIXX password.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200" role="alert">
              {error}
            </div>
          )}
          <div>
            <label htmlFor="reset-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Account Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reset-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white focus:border-[#D8006C]"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Sending reset link…' : 'Send Reset Link'}
          </button>
        </form>
      )}

      <p className="mt-6 text-xs text-zinc-400 text-center">
        Remembered your password?{' '}
        <Link to="/login" className="text-[#FF3B9A] font-semibold hover:underline">
          Back to Sign In
        </Link>
      </p>
    </AuthShell>
  );
}
