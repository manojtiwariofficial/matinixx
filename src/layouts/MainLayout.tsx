import {
  BarChart3,
  Bell,
  Bookmark,
  Briefcase,
  Building2,
  Coins,
  Film,
  Globe,
  Home,
  LogOut,
  Menu,
  Music,
  Search,
  Settings,
  ShieldCheck,
  User as UserIcon,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { signOutViewer } from '../authentication/authService';
import { BrandLogo } from '../components/BrandLogo';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useApp } from '../contexts/AppContext';
import { useLanguage } from '../contexts/LanguageContext';
import { isManagerRole } from '../manager/managerNavigation';
import type { TranslationKey } from '../utilities/i18n';

import { formatSelectedLanguagesLabel, deriveUserDisplayLabel, computeProfileInitials } from '../utilities/languagePreference';

const PRIMARY_NAV: ReadonlyArray<{ labelKey: TranslationKey; to: string }> = [
  { labelKey: 'nav.home', to: '/' },
  { labelKey: 'nav.movies', to: '/movies' },
  { labelKey: 'nav.webSeries', to: '/web-series' },
  { labelKey: 'nav.tvShows', to: '/tv-shows' },
  { labelKey: 'nav.music', to: '/music' },
  { labelKey: 'nav.kids', to: '/kids' },
  { labelKey: 'nav.watchAndEarn', to: '/watch-and-earn' },
  { labelKey: 'nav.myList', to: '/my-list' },
];

export function MainLayout({ children }: { children: React.ReactNode }) {
  const {
    user,
    isGuestSession,
    exitGuestMode,
    studioRole,
    activeProfile,
    contentLanguages,
    kidsMode,
    toggleKidsMode,
    unreadNotificationCount,
    catalogSource,
    toasts,
    dismissToast,
    pushToast,
  } = useApp();
  const { languageOption, openSwitcher, t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const profileBtnRef = useRef<HTMLButtonElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Auto-focus first item inside open Profile Dropdown or Mobile Drawer for seamless Smart TV remote navigation
  useEffect(() => {
    if (profileMenuOpen) {
      const timer = window.setTimeout(() => {
        const first = profileMenuRef.current?.querySelector<HTMLElement>('a[href], button:not(:disabled)');
        first?.focus();
      }, 30);
      return () => window.clearTimeout(timer);
    }
  }, [profileMenuOpen]);

  useEffect(() => {
    if (mobileMenuOpen) {
      const timer = window.setTimeout(() => {
        const first = mobileDrawerRef.current?.querySelector<HTMLElement>('a[href], button:not(:disabled)');
        first?.focus();
      }, 30);
      return () => window.clearTimeout(timer);
    }
  }, [mobileMenuOpen]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleTvBack = (e: Event) => {
      if (profileMenuOpen) {
        e.preventDefault();
        setProfileMenuOpen(false);
        window.requestAnimationFrame(() => profileBtnRef.current?.focus());
      } else if (mobileMenuOpen) {
        e.preventDefault();
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('matinixx:tv-back', handleTvBack);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('matinixx:tv-back', handleTvBack);
    };
  }, [profileMenuOpen, mobileMenuOpen]);

  const handleSignOut = async () => {
    await signOutViewer();
    pushToast('Signed out of MATINIXX', 'info');
    navigate('/login', { replace: true });
  };

  const handleExitGuest = () => {
    exitGuestMode();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#000000] text-[#ECEEF0] flex flex-col">
      {/* Top Navigation Bar */}
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-colors duration-200 bg-[#000000] ${
          scrolled || location.pathname !== '/'
            ? 'border-b border-[#B8BEC6]/12 shadow-lg shadow-black/50'
            : 'border-b border-white/[0.04]'
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="xl:hidden p-2 -ml-2 rounded-lg text-[#B8BEC6] hover:text-[#ECEEF0] hover:bg-white/10"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <BrandLogo />
          </div>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav className="hidden xl:flex items-center gap-5" aria-label="Primary Navigation">
            {PRIMARY_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => {
                  if (item.to === '/kids' && !kidsMode) toggleKidsMode(true);
                }}
                data-tv-focusable="true"
                className={({ isActive }) =>
                  `text-sm font-medium whitespace-nowrap shrink-0 py-1 px-1 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8006C] ${
                    isActive
                      ? 'text-[#ECEEF0] border-[#D8006C]'
                      : 'text-[#B8BEC6] border-transparent hover:text-[#ECEEF0]'
                  }`
                }
              >
                {t(item.labelKey)}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: TV App Install, Language Switcher, Search, Wallet, Notifications, Profile Avatar */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden md:flex items-center">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={openSwitcher}
              aria-label={`${t('nav.language')}: ${languageOption.label}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#ECEEF0] bg-white/[0.06] border border-[#B8BEC6]/15 hover:border-[#D8006C]/75 hover:text-[#FF3B9A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#FF3B9A]" />
              <span>{languageOption.shortLabel}</span>
            </button>

            <Link
              to="/search"
              data-tv-focusable="true"
              aria-label="Search MATINIXX"
              className="p-2 rounded-lg text-[#B8BEC6] hover:text-[#ECEEF0] hover:bg-white/10 transition-colors"
            >
              <Search className="w-5 h-5" />
            </Link>

            <Link
              to="/wallet"
              data-tv-focusable="true"
              aria-label="Cash Wallet"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#ECEEF0] bg-white/[0.06] border border-[#B8BEC6]/15 hover:border-[#D8006C]/75 hover:text-[#FF3B9A] transition-colors whitespace-nowrap shrink-0"
            >
              <Wallet className="w-3.5 h-3.5 text-[#FF3B9A]" />
              {t('nav.wallet')}
            </Link>

            <Link
              to="/notifications"
              data-tv-focusable="true"
              aria-label={`Notifications${unreadNotificationCount > 0 ? `, ${unreadNotificationCount} unread` : ''}`}
              className="relative p-2 rounded-lg text-[#B8BEC6] hover:text-[#ECEEF0] hover:bg-white/10 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D8006C] text-[#ECEEF0] text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                  {unreadNotificationCount}
                </span>
              )}
            </Link>

            {/* Profile & Portal Menu */}
            {(() => {
              const loggedInLabel = user ? deriveUserDisplayLabel(user) : activeProfile.name;
              const isGenericProfileName = ['viewer', 'guest', 'guest viewer'].includes(
                (activeProfile.name || '').trim().toLowerCase()
              );
              const displayedProfileName = activeProfile.isKids
                ? activeProfile.name
                : isGenericProfileName
                  ? loggedInLabel
                  : activeProfile.name;
              const displayedInitials =
                activeProfile.isKids || !isGenericProfileName
                  ? activeProfile.avatarInitials
                  : computeProfileInitials(loggedInLabel);
              const showUserPhoto = Boolean(user?.photoURL && !activeProfile.isKids);

              return (
                <div className="relative" ref={menuRef}>
                  <button
                    ref={profileBtnRef}
                    type="button"
                    data-tv-focusable="true"
                    data-testid="header-profile-button"
                    onClick={() => setProfileMenuOpen((v) => !v)}
                    aria-label={`Open profile menu for ${displayedProfileName}`}
                    aria-expanded={profileMenuOpen}
                    className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg bg-white/[0.04] border border-[#B8BEC6]/15 hover:border-[#D8006C]/70 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    {showUserPhoto ? (
                      <img
                        src={user?.photoURL || ''}
                        alt={displayedProfileName}
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded-md object-cover shrink-0 border border-[#B8BEC6]/20"
                      />
                    ) : (
                      <div
                        className="w-7 h-7 rounded-md flex items-center justify-center text-xs font-extrabold text-[#ECEEF0] shrink-0 border border-[#B8BEC6]/20"
                        style={{ backgroundColor: activeProfile.avatarColor }}
                      >
                        {displayedInitials}
                      </div>
                    )}
                    <span className="hidden sm:inline text-xs font-semibold text-[#ECEEF0] max-w-[116px] truncate">
                      {displayedProfileName}
                    </span>
                  </button>

                  {profileMenuOpen && (
                    <div
                      ref={profileMenuRef}
                      data-tv-scope="true"
                      role="menu"
                      aria-label="Profile and account menu"
                      className="absolute right-0 mt-2 w-68 rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/15 shadow-2xl py-2 z-50"
                    >
                      <div className="px-4 py-2.5 border-b border-[#B8BEC6]/10">
                        <p className="text-sm font-semibold text-[#ECEEF0] truncate">{displayedProfileName}</p>
                        <p className="text-xs text-[#B8BEC6]/75 truncate">
                          {user ? user.email || user.phoneNumber : 'Guest Viewer (Free OTT)'}
                        </p>
                      </div>

                      <div className="py-1">
                        <Link
                          to="/select-language"
                          className="flex items-center justify-between gap-2 px-4 py-2 text-sm text-[#ECEEF0] hover:bg-white/10"
                        >
                          <span className="inline-flex items-center gap-2.5 min-w-0">
                            <Globe className="w-4 h-4 text-[#FF3B9A] shrink-0" />
                            <span className="truncate">Video Languages</span>
                          </span>
                          <span className="text-[11px] text-[#B8BEC6] truncate max-w-[96px]">
                            {formatSelectedLanguagesLabel(contentLanguages, 2)}
                          </span>
                        </Link>
                    <Link
                      to="/watch-and-earn"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#ECEEF0] hover:bg-white/10"
                    >
                      <Coins className="w-4 h-4 text-[#FF3B9A]" />
                      Watch & Earn
                    </Link>
                    <Link
                      to="/wallet"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#ECEEF0] hover:bg-white/10"
                    >
                      <Wallet className="w-4 h-4 text-[#FF3B9A]" />
                      Cash Wallet & Payouts
                    </Link>
                    <Link
                      to="/analytics"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#ECEEF0] hover:bg-white/10"
                    >
                      <BarChart3 className="w-4 h-4 text-[#FF3B9A]" />
                      Viewer Analytics
                    </Link>
                    <Link
                      to="/account"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#B8BEC6] hover:bg-white/10 hover:text-[#ECEEF0]"
                    >
                      <Settings className="w-4 h-4 text-[#B8BEC6]/70" />
                      Profile Dashboard & Settings
                    </Link>
                    <Link
                      to="/profiles"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#B8BEC6] hover:bg-white/10 hover:text-[#ECEEF0]"
                    >
                      <Users className="w-4 h-4 text-[#B8BEC6]/70" />
                      Switch Profile
                    </Link>
                    <Link
                      to="/profiles/manage"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#B8BEC6] hover:bg-white/10 hover:text-[#ECEEF0]"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#B8BEC6]/70" />
                      Manage Profiles & PIN
                    </Link>
                    <Link
                      to="/history"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#B8BEC6] hover:bg-white/10 hover:text-[#ECEEF0]"
                    >
                      <Film className="w-4 h-4 text-[#B8BEC6]/70" />
                      Viewing History
                    </Link>
                  </div>

                  <div className="border-t border-[#B8BEC6]/10 py-1">
                    <Link
                      to="/advertiser"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#B8BEC6] hover:bg-white/10 hover:text-[#ECEEF0]"
                    >
                      <Briefcase className="w-4 h-4 text-[#FF3B9A]" />
                      Advertiser Portal
                    </Link>
                    <Link
                      to="/partner"
                      data-tv-focusable="true"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#B8BEC6] hover:bg-white/10 hover:text-[#ECEEF0]"
                    >
                      <Building2 className="w-4 h-4 text-[#FF3B9A]" />
                      Strategic Ad Partner Portal
                    </Link>
                    <Link
                      to="/our-key-members"
                      data-tv-focusable="true"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#B8BEC6] hover:bg-white/10 hover:text-[#ECEEF0]"
                    >
                      <Users className="w-4 h-4 text-[#FF3B9A]" />
                      Our Key Members
                    </Link>
                  </div>

                  {user && isManagerRole(studioRole) && (
                    <div className="border-t border-[#D8006C]/25 bg-[#D8006C]/[0.07] py-1">
                      <a
                        href="/manager"
                        data-tv-focusable="true"
                        className="flex items-center justify-between gap-2 px-4 py-2 text-sm font-semibold text-[#FF3B9A] hover:bg-[#D8006C]/15 hover:text-white transition-colors"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <ShieldCheck className="w-4 h-4 text-[#FF3B9A]" />
                          MATINIXX MANAGER
                        </span>
                        <span className="text-[10px] uppercase tracking-wider text-[#ECEEF0]/80">Staff</span>
                      </a>
                    </div>
                  )}

                  <div className="border-t border-[#B8BEC6]/10 pt-1">
                    {user ? (
                      <button
                        type="button"
                        data-tv-focusable="true"
                        onClick={handleSignOut}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-rose-400 hover:bg-white/10 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    ) : (
                      <>
                        <Link
                          to="/login?upgrade=1"
                          data-tv-focusable="true"
                          className="flex items-center gap-2.5 px-4 py-2 text-sm font-semibold text-[#FF3B9A] hover:bg-white/10"
                        >
                          <UserIcon className="w-4 h-4" />
                          Sign In / Create Account
                        </Link>
                        {isGuestSession && (
                          <button
                            type="button"
                            data-tv-focusable="true"
                            data-testid="exit-guest-mode-btn"
                            onClick={handleExitGuest}
                            className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-rose-400 hover:bg-white/10 cursor-pointer"
                          >
                            <LogOut className="w-4 h-4" />
                            Exit Guest Mode
                          </button>
                        )}
                      </>
                    )}
                  </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            ref={mobileDrawerRef}
            data-tv-scope="true"
            className="xl:hidden bg-[#0D0D0F] border-b border-[#B8BEC6]/15 px-4 py-4 space-y-1 max-h-[75vh] overflow-y-auto"
          >
            {PRIMARY_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                data-tv-focusable="true"
                className={({ isActive }) =>
                  `block px-3 py-2.5 rounded-lg text-sm font-medium ${
                    isActive
                      ? 'bg-[#D8006C] text-[#ECEEF0] font-bold'
                      : 'text-[#B8BEC6] hover:bg-white/5 hover:text-[#ECEEF0]'
                  }`
                }
              >
                {t(item.labelKey)}
              </NavLink>
            ))}
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => {
                setMobileMenuOpen(false);
                openSwitcher();
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-[#FF3B9A] hover:bg-white/5 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Globe className="w-4 h-4" />
                {t('nav.language')}
              </span>
              <span className="text-xs text-[#B8BEC6]">{languageOption.nativeLabel}</span>
            </button>
            <div className="pt-2 mt-2 border-t border-[#B8BEC6]/10 space-y-1">
              <Link to="/wallet" data-tv-focusable="true" className="block px-3 py-2 rounded-lg text-sm text-[#FF3B9A] hover:bg-white/5">
                Cash Wallet
              </Link>
              <Link to="/analytics" data-tv-focusable="true" className="block px-3 py-2 rounded-lg text-sm text-[#FF3B9A] hover:bg-white/5">
                Viewer Analytics
              </Link>
              <Link to="/advertiser" data-tv-focusable="true" className="block px-3 py-2 rounded-lg text-sm text-[#B8BEC6] hover:bg-white/5">
                Advertiser Portal
              </Link>
              <Link to="/partner" data-tv-focusable="true" className="block px-3 py-2 rounded-lg text-sm text-[#B8BEC6] hover:bg-white/5">
                Strategic Partner Portal
              </Link>
              <Link to="/our-key-members" data-tv-focusable="true" className="block px-3 py-2 rounded-lg text-sm text-[#B8BEC6] hover:bg-white/5">
                Our Key Members
              </Link>
              <Link to="/live-tv" data-tv-focusable="true" className="block px-3 py-2 rounded-lg text-sm text-[#B8BEC6] hover:bg-white/5">
                Live TV
              </Link>
              <div className="px-3 pt-2">
                <PWAInstallButton />
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-20 lg:pb-0">{children}</main>

      {/* Minimal International OTT Footer */}
      <footer className="border-t border-[#B8BEC6]/10 bg-[#000000] mt-16 pb-20 lg:pb-10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-8 pb-8 border-b border-[#B8BEC6]/10">
            <div className="flex flex-col items-start max-w-md shrink-0">
              <div className="flex flex-col items-start">
                <BrandLogo size="md" className="-ml-[4px]" />
                <p
                  data-testid="footer-company-address"
                  className="mt-1 text-xs sm:text-sm font-medium text-[#ECEEF0]/90 tracking-[0.01em] leading-snug"
                >
                  Entertainment Private Limited, Andheri West Mumbai -40058
                </p>
              </div>
              <p className="text-xs sm:text-sm text-[#B8BEC6]/75 mt-2">
                {t('footer.tagline')}
              </p>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={openSwitcher}
                className="mt-3.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.06] border border-[#B8BEC6]/15 hover:border-[#D8006C]/75 text-xs font-semibold text-[#ECEEF0] hover:text-[#FF3B9A] transition-colors cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[#FF3B9A]" />
                {t('nav.language')}: {languageOption.nativeLabel}
              </button>
            </div>

            <nav
              aria-label="Footer Navigation"
              className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-sm text-[#B8BEC6]/85 lg:max-w-2xl lg:justify-end"
            >
              <Link to="/movies" data-tv-focusable="true" className="px-1.5 py-1 rounded-md hover:text-[#FF3B9A] transition-colors whitespace-nowrap">{t('nav.movies')}</Link>
              <Link to="/web-series" data-tv-focusable="true" className="px-1.5 py-1 rounded-md hover:text-[#FF3B9A] transition-colors whitespace-nowrap">{t('nav.webSeries')}</Link>
              <Link to="/tv-shows" data-tv-focusable="true" className="px-1.5 py-1 rounded-md hover:text-[#FF3B9A] transition-colors whitespace-nowrap">{t('nav.tvShows')}</Link>
              <Link to="/music" data-tv-focusable="true" className="px-1.5 py-1 rounded-md hover:text-[#FF3B9A] transition-colors whitespace-nowrap">{t('nav.music')}</Link>
              <Link to="/watch-and-earn" data-tv-focusable="true" className="px-1.5 py-1 rounded-md hover:text-[#FF3B9A] transition-colors whitespace-nowrap">{t('nav.watchAndEarn')}</Link>
              <Link to="/analytics" data-tv-focusable="true" className="px-1.5 py-1 rounded-md hover:text-[#FF3B9A] transition-colors whitespace-nowrap">Viewer Analytics</Link>
              <Link to="/wallet" data-tv-focusable="true" className="px-1.5 py-1 rounded-md hover:text-[#FF3B9A] transition-colors whitespace-nowrap">{t('nav.wallet')}</Link>
              <Link to="/advertiser" data-tv-focusable="true" className="px-1.5 py-1 rounded-md hover:text-[#FF3B9A] transition-colors whitespace-nowrap">Advertise</Link>
              <Link to="/partner" data-tv-focusable="true" className="px-1.5 py-1 rounded-md hover:text-[#FF3B9A] transition-colors whitespace-nowrap">Strategic Partners</Link>
              <Link to="/help" data-tv-focusable="true" className="px-1.5 py-1 rounded-md hover:text-[#FF3B9A] transition-colors whitespace-nowrap">Support</Link>
              <Link to="/privacy" data-tv-focusable="true" className="px-1.5 py-1 rounded-md hover:text-[#FF3B9A] transition-colors whitespace-nowrap">Privacy</Link>
              <Link to="/terms" data-tv-focusable="true" className="px-1.5 py-1 rounded-md hover:text-[#FF3B9A] transition-colors whitespace-nowrap">Terms</Link>
              <Link to="/our-key-members" data-tv-focusable="true" className="px-1.5 py-1 rounded-md font-medium text-[#ECEEF0] hover:text-[#FF3B9A] transition-colors whitespace-nowrap">Our Key Members</Link>
            </nav>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#B8BEC6]/60">
            <p>© {new Date().getFullYear()} MATINIXX Entertainment Private Limited. 100% Free Viewer Access — No Subscription Fee.</p>
            <p>
              {catalogSource === 'studio-firestore'
                ? 'Live Firestore Catalogue · Sandbox Payout Mode'
                : 'Sample Demo Catalogue & Sandbox Financial Mode'}
            </p>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (Strictly compact, <= 56px + safe area inset) */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 min-h-14 pb-[env(safe-area-inset-bottom)] bg-[#000000]/95 backdrop-blur-md border-t border-[#B8BEC6]/15 grid grid-cols-5"
        aria-label="Mobile Navigation"
      >
        {[
          { label: t('nav.home'), to: '/', icon: Home },
          { label: t('nav.movies'), to: '/movies', icon: Film },
          { label: t('nav.music'), to: '/music', icon: Music },
          { label: t('nav.earnShort'), to: '/watch-and-earn', icon: Coins },
          { label: t('nav.myList'), to: '/my-list', icon: Bookmark },
        ].map(({ label, to, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                isActive ? 'text-[#FF3B9A]' : 'text-[#B8BEC6]/75 hover:text-[#ECEEF0]'
              }`
            }
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-16 lg:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm"
          aria-live="polite"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#0D0D0F] border border-[#D8006C]/75 shadow-2xl text-sm text-[#ECEEF0]"
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss message"
                className="text-[#B8BEC6] hover:text-[#ECEEF0]"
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
