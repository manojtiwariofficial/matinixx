import {
  ArrowLeft,
  Film,
  Image as ImageIcon,
  LayoutDashboard,
  Menu,
  Radio,
  ShieldCheck,
  Tv,
  UploadCloud,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../contexts/AppContext';

const STUDIO_NAV = [
  { label: 'Overview', to: '/studio', icon: LayoutDashboard, end: true },
  { label: 'Movies', to: '/studio/movies', icon: Film },
  { label: 'Series & Episodes', to: '/studio/series', icon: Tv },
  { label: 'Hero Banners', to: '/studio/banners', icon: ImageIcon },
  { label: 'Live TV', to: '/studio/live-tv', icon: Radio },
  { label: 'Video Library (Bunny)', to: '/studio/videos', icon: UploadCloud },
  { label: 'Staff Roles', to: '/studio/roles', icon: ShieldCheck },
];

export function StudioLayout({ children }: { children: React.ReactNode }) {
  const { user, studioRole, toasts, dismissToast } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#000000] text-[#ECEEF0] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-[#0D0D12] border-r border-white/[0.08] sticky top-0 h-screen">
        <div className="p-5 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            <BrandLogo size="sm" />
            <span className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">Studio</span>
          </div>
          <p className="text-[11px] text-zinc-500 mt-1.5 truncate">{user?.email}</p>
          <span className="inline-block mt-1.5 text-[10px] font-bold uppercase tracking-wider text-[#FF3B9A]">
            Role: {studioRole.replace('_', ' ')}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="MATINIXX Studio Navigation">
          {STUDIO_NAV.map(({ label, to, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#D8006C] text-[#ECEEF0] font-semibold'
                    : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-white/[0.08]">
          <Link
            to="/"
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white/[0.06] hover:bg-white/10 text-xs font-semibold text-zinc-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Open MATINIXX Viewer
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Header */}
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-[#0D0D12]/95 backdrop-blur-md border-b border-white/10 px-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle Studio menu"
              className="p-2 -ml-2 rounded-lg text-zinc-300 hover:bg-white/10"
            >
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="flex items-center gap-2">
              <BrandLogo size="xs" to="/studio" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Studio</span>
            </div>
          </div>
          <Link to="/" className="text-xs font-semibold text-[#FF3B9A]">
            Viewer
          </Link>
        </header>

        {sidebarOpen && (
          <div className="lg:hidden bg-[#0D0D12] border-b border-white/10 px-4 py-3 space-y-1">
            {STUDIO_NAV.map(({ label, to, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                    isActive ? 'bg-[#D8006C] text-[#ECEEF0] font-semibold' : 'text-zinc-300 hover:bg-white/5'
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                {label}
              </NavLink>
            ))}
          </div>
        )}

        <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 max-w-sm" aria-live="polite">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#16161D] border border-white/15 shadow-2xl text-sm text-white"
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-zinc-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
