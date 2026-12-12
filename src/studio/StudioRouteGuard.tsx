import { ArrowLeft, Lock, ShieldAlert } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router-dom';
import { isStudioStaffRole } from '../authentication/studioRoleService';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../contexts/AppContext';

export function StudioRouteGuard({ children }: { children: React.ReactNode }) {
  const { user, authReady, studioRole } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#000000] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4">
          <BrandLogo size="md" asLink={false} />
          <div className="w-9 h-9 rounded-full border-4 border-white/15 border-t-[#D8006C] animate-spin" />
          <p className="text-xs text-zinc-400">Verifying MATINIXX STUDIO credentials…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#000000] flex flex-col items-center justify-center px-4 py-12">
        <div className="mb-8">
          <BrandLogo size="lg" />
        </div>
        <div className="w-full max-w-md rounded-2xl bg-[#141417] border border-white/10 p-7 text-center shadow-2xl">
          <div className="w-12 h-12 rounded-xl bg-[#D8006C]/25 border border-[#D8006C]/75 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-6 h-6 text-[#FF3B9A]" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white mb-2">MATINIXX STUDIO</h1>
          <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
            Sign in with a verified Studio Administrator, Editor, or Uploader account to access content management and Bunny Stream publishing.
          </p>
          <div className="flex flex-col gap-3">
            <Link
              to="/login"
              className="w-full py-3 px-4 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-sm transition-colors"
            >
              Sign In to Studio
            </Link>
            <Link
              to="/"
              className="w-full py-2.5 px-4 rounded-xl bg-white/[0.06] hover:bg-white/10 text-zinc-300 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to MATINIXX Viewer
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isStudioStaffRole(studioRole)) {
    return (
      <div className="min-h-screen bg-[#000000] flex flex-col items-center justify-center px-4 py-12">
        <div className="mb-8">
          <BrandLogo size="lg" />
        </div>
        <div className="w-full max-w-md rounded-2xl bg-[#141417] border border-rose-500/30 p-7 text-center shadow-2xl">
          <div className="w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-6 h-6 text-rose-400" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white mb-2">Access Restricted (403)</h1>
          <p className="text-sm text-zinc-400 mb-4 leading-relaxed">
            Your account (<span className="text-white font-medium">{user.email}</span>) has Viewer privileges only and is not authorized for MATINIXX STUDIO.
          </p>
          <p className="text-xs text-zinc-500 mb-6">
            Studio roles are strictly enforced by Cloud Firestore Security Rules and server-side RBAC.
          </p>
          <Link
            to="/"
            className="w-full py-3 px-4 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to MATINIXX Viewer
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
