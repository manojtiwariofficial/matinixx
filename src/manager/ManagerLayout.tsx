import {
  BarChart3,
  Building2,
  Coins,
  Film,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Scale,
  ShieldCheck,
  Ticket,
  Timer,
  Tv,
  UploadCloud,
  Wallet,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { signOutViewer } from '../authentication/authService';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../contexts/AppContext';
import {
  formatManagerRoleLabel,
  getVisibleManagerNavGroups,
  resolveManagerBreadcrumb,
} from './managerNavigation';

const NAV_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  movies: Film,
  series: Tv,
  banners: ImageIcon,
  'live-tv': Radio,
  library: UploadCloud,
  campaigns: Megaphone,
  breaks: Timer,
  analytics: BarChart3,
  'financial-engine': Scale,
  'reward-pools': Coins,
  withdrawals: Wallet,
  partners: Building2,
  operations: Ticket,
  roles: ShieldCheck,
};

export function ManagerLayout({ children }: { children: React.ReactNode }) {
  const { user, studioRole, toasts, dismissToast } = useApp();
  const location = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navGroups = useMemo(() => getVisibleManagerNavGroups(studioRole), [studioRole]);
  const breadcrumb = useMemo(() => resolveManagerBreadcrumb(location.pathname), [location.pathname]);

  const handleSignOut = async () => {
    await signOutViewer();
  };

  const renderSidebarNav = (onItemClick?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="MATINIXX MANAGER Navigation">
      {navGroups.map((group) => (
        <div key={group.id} className="space-y-1">
          {!sidebarCollapsed && (
            <p className="px-3 text-[11px] font-semibold text-[#B8BEC6]/55 tracking-wide mb-1.5">
              {group.label}
            </p>
          )}
          {group.items.map((item) => {
            const Icon = NAV_ICON_MAP[item.id] || LayoutDashboard;
            return (
              <NavLink
                key={item.id}
                to={item.path}
                end={item.end}
                onClick={onItemClick}
                title={sidebarCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#D8006C] text-[#ECEEF0] font-semibold'
                      : 'text-[#B8BEC6] hover:bg-white/[0.06] hover:text-[#ECEEF0]'
                  } ${sidebarCollapsed ? 'justify-center px-2' : ''}`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#000000] text-[#ECEEF0] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex shrink-0 flex-col bg-[#08080A] border-r border-[#B8BEC6]/12 sticky top-0 h-screen transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[264px]'
        }`}
      >
        <div className="h-16 px-4 border-b border-[#B8BEC6]/12 flex items-center justify-between gap-2">
          {!sidebarCollapsed ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo size="xs" to="/" className="-ml-[2px]" />
              <span className="h-4 w-px bg-[#B8BEC6]/20 shrink-0" aria-hidden="true" />
              <span className="font-display text-xs font-bold tracking-[0.14em] text-[#FF3B9A] whitespace-nowrap shrink-0">
                MANAGER
              </span>
            </div>
          ) : (
            <span className="font-display text-sm font-extrabold text-[#FF3B9A] mx-auto">MM</span>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-[#B8BEC6] hover:text-[#ECEEF0] hover:bg-white/[0.06] cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {renderSidebarNav()}

        <div className="p-3 border-t border-[#B8BEC6]/12 space-y-2.5">
          {!sidebarCollapsed && (
            <div className="px-2 py-1">
              <p className="text-xs font-semibold text-[#ECEEF0] truncate">{user?.displayName || 'MATINIXX Staff'}</p>
              <p className="text-[11px] text-[#B8BEC6]/70 truncate">{user?.email}</p>
              <p className="text-[11px] font-semibold text-[#FF3B9A] mt-0.5">
                {formatManagerRoleLabel(studioRole)}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className={`w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-white/[0.05] hover:bg-rose-500/15 hover:text-rose-300 border border-[#B8BEC6]/12 text-xs font-semibold text-[#B8BEC6] transition-colors cursor-pointer whitespace-nowrap ${
              sidebarCollapsed ? 'px-2' : ''
            }`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on Left · Account & Primary Action on Right */}
        <header className="sticky top-0 z-30 h-16 bg-[#08080A]/95 backdrop-blur-md border-b border-[#B8BEC6]/12 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle MATINIXX MANAGER menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#B8BEC6] hover:bg-white/[0.08] cursor-pointer"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs sm:text-sm truncate">
                <span className="text-[#B8BEC6]/70 whitespace-nowrap">MATINIXX MANAGER</span>
                <span className="text-[#B8BEC6]/40" aria-hidden="true">/</span>
                <span className="text-[#B8BEC6] hidden sm:inline whitespace-nowrap">{breadcrumb.groupLabel}</span>
                <span className="text-[#B8BEC6]/40 hidden sm:inline" aria-hidden="true">/</span>
                <span className="font-semibold text-[#ECEEF0] truncate">{breadcrumb.pageLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden md:flex items-center gap-2 text-xs text-[#B8BEC6]">
              <span>{formatManagerRoleLabel(studioRole)}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#ECEEF0] font-medium max-w-[200px] truncate">{user?.email}</span>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="lg:hidden px-3 py-1.5 rounded-lg bg-white/[0.06] border border-[#B8BEC6]/15 text-xs font-semibold text-[#ECEEF0] whitespace-nowrap cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden bg-[#08080A] border-b border-[#B8BEC6]/15 max-h-[75vh] overflow-y-auto">
            {renderSidebarNav(() => setMobileOpen(false))}
          </div>
        )}

        {/* Workspace Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>

        {/* Quiet Admin Footer */}
        <footer className="border-t border-[#B8BEC6]/10 px-4 sm:px-6 lg:px-8 py-4 text-xs text-[#B8BEC6]/55 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>MATINIXX MANAGER · MATINIXX Entertainment Private Limited, Andheri West Mumbai -40058</span>
          <span>Admin &amp; Operations Console</span>
        </footer>
      </div>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 max-w-sm" aria-live="polite">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#0D0D0F] border border-[#D8006C]/70 shadow-2xl text-sm text-[#ECEEF0]"
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-[#B8BEC6] hover:text-[#ECEEF0] cursor-pointer"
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
