import { AlertCircle, KeyRound, Lock, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import React, { useState } from 'react';
import {
  mapFirebaseAuthError,
  signInWithEmail,
  signInWithGoogle,
  signOutViewer,
} from '../authentication/authService';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../contexts/AppContext';
import { formatManagerRoleLabel, isManagerRole } from './managerNavigation';

export function ManagerAuthGate({ children }: { children: React.ReactNode }) {
  const { user, authReady, studioRole } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your authorized staff email and password.');
      return;
    }
    setBusy(true);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOutViewer();
    } finally {
      setBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#000000] text-[#ECEEF0] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <BrandLogo size="md" asLink={false} />
          <div className="w-8 h-8 rounded-full border-2 border-[#B8BEC6]/20 border-t-[#D8006C] animate-spin" />
          <p className="text-xs text-[#B8BEC6]">Verifying MATINIXX MANAGER staff session…</p>
        </div>
      </div>
    );
  }

  // Unauthenticated -> Dedicated Admin-Only MATINIXX MANAGER Sign-In Console
  if (!user) {
    return (
      <div className="min-h-screen bg-[#000000] text-[#ECEEF0] flex flex-col justify-between px-4 py-8 sm:px-6">
        <header className="max-w-5xl w-full mx-auto flex items-center justify-between border-b border-[#B8BEC6]/12 pb-4">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" asLink={false} className="-ml-[4px]" />
            <span className="h-5 w-px bg-[#B8BEC6]/20" aria-hidden="true" />
            <span className="font-display text-sm font-bold tracking-[0.14em] text-[#FF3B9A] whitespace-nowrap">
              MANAGER
            </span>
          </div>
          <span className="text-xs text-[#B8BEC6]/75 hidden sm:inline">
            Internal Operations Console · Restricted Access
          </span>
        </header>

        <main className="max-w-5xl w-full mx-auto py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <section className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold text-[#FF3B9A]">
              MATINIXX Entertainment Private Limited · Admin Application
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#ECEEF0] tracking-tight leading-[1.08] text-balance">
              MATINIXX MANAGER
            </h1>
            <p className="text-sm sm:text-base text-[#B8BEC6] leading-relaxed max-w-lg">
              Standalone operations console dedicated exclusively to MATINIXX administrators and department heads. Viewers cannot access or sign up on this application.
            </p>

            <div className="pt-2 grid grid-cols-2 gap-4 border-t border-[#B8BEC6]/12 text-xs text-[#B8BEC6]">
              <div>
                <p className="font-semibold text-[#ECEEF0]">Video &amp; OTT CMS</p>
                <p className="text-[#B8BEC6]/75 mt-0.5">Movies, series, live channels, hero banners, and Bunny Stream library</p>
              </div>
              <div>
                <p className="font-semibold text-[#ECEEF0]">Ad Network Control</p>
                <p className="text-[#B8BEC6]/75 mt-0.5">Direct campaigns, advertiser approvals, VAST &amp; mid-roll ad breaks</p>
              </div>
              <div>
                <p className="font-semibold text-[#ECEEF0]">Revenue &amp; Reward Engine</p>
                <p className="text-[#B8BEC6]/75 mt-0.5">Reconciled ad revenue, 25/30/15/10/15/5 split, daily locked rates</p>
              </div>
              <div>
                <p className="font-semibold text-[#ECEEF0]">Financial ERP &amp; RBAC</p>
                <p className="text-[#B8BEC6]/75 mt-0.5">Viewer payouts, partner equity, fraud monitoring, and staff roles</p>
              </div>
            </div>
          </section>

          <section className="lg:col-span-6">
            <div className="rounded-2xl bg-[#0D0D0F] border border-[#B8BEC6]/15 p-6 sm:p-8 max-w-md lg:ml-auto space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#D8006C]/15 border border-[#D8006C]/60 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5 text-[#FF3B9A]" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-[#ECEEF0]">Staff Sign In</h2>
                  <p className="text-xs text-[#B8BEC6]/80 mt-0.5">
                    Authenticate with a verified MATINIXX administrator account.
                  </p>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleLogin}
                className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] disabled:opacity-60 text-[#ECEEF0] font-bold text-sm inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                {busy ? 'Authenticating…' : 'Sign In with Authorized Google Account'}
              </button>

              <div className="border-t border-[#B8BEC6]/12 pt-4">
                <button
                  type="button"
                  onClick={() => setShowEmailForm((prev) => !prev)}
                  className="w-full text-left text-xs font-semibold text-[#B8BEC6] hover:text-[#ECEEF0] inline-flex items-center justify-between cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <KeyRound className="w-3.5 h-3.5 text-[#FF3B9A]" />
                    Sign in with Staff Email &amp; Password
                  </span>
                  <span>{showEmailForm ? 'Hide' : 'Open'}</span>
                </button>

                {showEmailForm && (
                  <form onSubmit={handleEmailLogin} className="mt-4 space-y-3">
                    <div>
                      <label htmlFor="manager-email" className="block text-xs text-[#B8BEC6] mb-1">
                        Staff Email
                      </label>
                      <input
                        id="manager-email"
                        type="email"
                        required
                        autoComplete="username"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@matinixx.in"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-[#B8BEC6]/20 focus:border-[#D8006C] focus:outline-none text-sm text-[#ECEEF0]"
                      />
                    </div>
                    <div>
                      <label htmlFor="manager-password" className="block text-xs text-[#B8BEC6] mb-1">
                        Password
                      </label>
                      <input
                        id="manager-password"
                        type="password"
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter staff password"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-[#B8BEC6]/20 focus:border-[#D8006C] focus:outline-none text-sm text-[#ECEEF0]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-[#B8BEC6]/20 text-[#ECEEF0] font-semibold text-sm transition-colors cursor-pointer"
                    >
                      {busy ? 'Verifying…' : 'Continue to MATINIXX MANAGER'}
                    </button>
                  </form>
                )}
              </div>

              <p className="text-[11px] text-[#B8BEC6]/65 leading-relaxed pt-1">
                Protected by Firebase Auth token verification, server-side RBAC middleware, and Cloud Firestore security rules. Regular viewer accounts are blocked automatically.
              </p>
            </div>
          </section>
        </main>

        <footer className="max-w-5xl w-full mx-auto pt-4 border-t border-[#B8BEC6]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#B8BEC6]/60">
          <p>MATINIXX Entertainment Private Limited, Andheri West Mumbai -40058</p>
          <p>Authorized Personnel Only · MATINIXX MANAGER</p>
        </footer>
      </div>
    );
  }

  // Signed in, but viewer / non-staff account -> Hard 403 Lockout
  if (!isManagerRole(studioRole)) {
    return (
      <div className="min-h-screen bg-[#000000] text-[#ECEEF0] flex flex-col items-center justify-center px-4 py-12">
        <div className="flex items-center gap-3 mb-8">
          <BrandLogo size="md" asLink={false} />
          <span className="h-6 w-px bg-[#B8BEC6]/20" aria-hidden="true" />
          <span className="font-display text-sm font-bold tracking-[0.14em] text-[#FF3B9A]">MANAGER</span>
        </div>

        <div className="w-full max-w-md rounded-2xl bg-[#0D0D0F] border border-rose-500/35 p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6 text-rose-400" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#ECEEF0]">Access Denied (403)</h1>
          <p className="text-sm text-[#B8BEC6] leading-relaxed">
            <span className="text-[#ECEEF0] font-semibold">{user.email}</span> is registered as{' '}
            <span className="text-[#FF3B9A] font-semibold">{formatManagerRoleLabel(studioRole)}</span> and is not authorized to open MATINIXX MANAGER.
          </p>
          <p className="text-xs text-[#B8BEC6]/70">
            This standalone application is restricted to verified MATINIXX administrators for Video CMS, Ads, Revenue, and ERP operations.
          </p>
          <div className="pt-2 flex flex-col gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={handleSignOut}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out &amp; Switch Admin Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
