import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BrandLogo } from './components/BrandLogo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LanguageSwitcherModal } from './components/LanguageSwitcherModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AppProvider, useApp } from './contexts/AppContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { useSpatialNavigation } from './hooks/useSpatialNavigation';
import { MainLayout } from './layouts/MainLayout';
import { HomePage } from './pages/HomePage';
import { hasCompletedLanguageSelection, resolveViewerAuthAccess } from './utilities/languagePreference';

// Route-level code splitting for fast startup on Smart TVs, mobile, and desktop
const AccountSettingsPage = lazy(() =>
  import('./pages/AccountSettingsPage').then((m) => ({ default: m.AccountSettingsPage }))
);
const AdvertiserPortalPage = lazy(() =>
  import('./pages/AdvertiserPortalPage').then((m) => ({ default: m.AdvertiserPortalPage }))
);
const LoginPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage }))
);
const LanguageOnboardingPage = lazy(() =>
  import('./pages/LanguageOnboardingPage').then((m) => ({ default: m.LanguageOnboardingPage }))
);
const BrowseCatalogPage = lazy(() =>
  import('./pages/BrowseCatalogPage').then((m) => ({ default: m.BrowseCatalogPage }))
);
const EpisodeDetailsPage = lazy(() =>
  import('./pages/EpisodeDetailsPage').then((m) => ({ default: m.EpisodeDetailsPage }))
);
const KidsModePage = lazy(() => import('./pages/KidsModePage').then((m) => ({ default: m.KidsModePage })));
const LiveTVPage = lazy(() => import('./pages/LiveTVPage').then((m) => ({ default: m.LiveTVPage })));
const MembershipPage = lazy(() => import('./pages/MembershipPage').then((m) => ({ default: m.MembershipPage })));
const MovieDetailsPage = lazy(() =>
  import('./pages/MovieDetailsPage').then((m) => ({ default: m.MovieDetailsPage }))
);
const MyListPage = lazy(() => import('./pages/MyListPage').then((m) => ({ default: m.MyListPage })));
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const OurKeyMembersPage = lazy(() =>
  import('./pages/OurKeyMembersPage').then((m) => ({ default: m.OurKeyMembersPage }))
);
const ProfileSelectionPage = lazy(() =>
  import('./pages/ProfilesPages').then((m) => ({ default: m.ProfileSelectionPage }))
);
const ProfileManagementPage = lazy(() =>
  import('./pages/ProfilesPages').then((m) => ({ default: m.ProfileManagementPage }))
);
const SearchPage = lazy(() => import('./pages/SearchPage').then((m) => ({ default: m.SearchPage })));
const SeasonDetailsPage = lazy(() =>
  import('./pages/SeasonDetailsPage').then((m) => ({ default: m.SeasonDetailsPage }))
);
const SeriesDetailsPage = lazy(() =>
  import('./pages/SeriesDetailsPage').then((m) => ({ default: m.SeriesDetailsPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('./pages/StaticInfoPages').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() => import('./pages/StaticInfoPages').then((m) => ({ default: m.TermsPage })));
const HelpSupportPage = lazy(() =>
  import('./pages/StaticInfoPages').then((m) => ({ default: m.HelpSupportPage }))
);
const NotFoundPage = lazy(() => import('./pages/StaticInfoPages').then((m) => ({ default: m.NotFoundPage })));
const StrategicPartnerPortalPage = lazy(() =>
  import('./pages/StrategicPartnerPortalPage').then((m) => ({ default: m.StrategicPartnerPortalPage }))
);
const VideoPlayerPage = lazy(() =>
  import('./pages/VideoPlayerPage').then((m) => ({ default: m.VideoPlayerPage }))
);
const ViewerAnalyticsPage = lazy(() =>
  import('./pages/ViewerAnalyticsPage').then((m) => ({ default: m.ViewerAnalyticsPage }))
);
const ViewingHistoryPage = lazy(() =>
  import('./pages/ViewingHistoryPage').then((m) => ({ default: m.ViewingHistoryPage }))
);
const WalletPage = lazy(() => import('./pages/WalletPage').then((m) => ({ default: m.WalletPage })));
const WatchAndEarnPage = lazy(() =>
  import('./pages/WatchAndEarnPage').then((m) => ({ default: m.WatchAndEarnPage }))
);

function RedirectToManagerApp({ targetPath }: { targetPath: string }) {
  useEffect(() => {
    window.location.replace(targetPath);
  }, [targetPath]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 py-20 bg-[#000000]">
      <BrandLogo size="lg" asLink={false} />
      <p className="text-xs text-[#B8BEC6]">Opening standalone MATINIXX MANAGER…</p>
    </div>
  );
}

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 py-20 bg-[#000000]">
      <BrandLogo size="lg" asLink={false} />
      <div className="w-8 h-8 rounded-full border-3 border-white/15 border-t-[#D8006C] animate-spin" />
    </div>
  );
}

function ViewerAuthGate({ children }: { children: ReactNode }) {
  const { user, isGuestSession, viewerUid, authReady } = useApp();
  const location = useLocation();

  if (!authReady) {
    return <RouteLoadingFallback />;
  }

  const decision = resolveViewerAuthAccess({
    hasFirebaseUser: Boolean(user),
    isGuestSession,
    hasCompletedLanguage: hasCompletedLanguageSelection(viewerUid),
  });

  if (decision === 'login') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  if (decision === 'select-language') {
    return (
      <Navigate
        to="/select-language"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  return <>{children}</>;
}

function GlobalTvRemoteController() {
  useSpatialNavigation(true);
  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <LanguageProvider>
          <BrowserRouter>
            <GlobalTvRemoteController />
            <LanguageSwitcherModal />
            <OfflineIndicator />
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                {/* Public Authentication & Onboarding Routes */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/select-language" element={<LanguageOnboardingPage />} />

                {/* Public Legal & Support Info */}
                <Route
                  path="/privacy"
                  element={
                    <MainLayout>
                      <PrivacyPolicyPage />
                    </MainLayout>
                  }
                />
                <Route
                  path="/terms"
                  element={
                    <MainLayout>
                      <TermsPage />
                    </MainLayout>
                  }
                />
                <Route
                  path="/help"
                  element={
                    <MainLayout>
                      <HelpSupportPage />
                    </MainLayout>
                  }
                />

                {/* Legacy Admin / Studio URLs redirect to the standalone MATINIXX MANAGER app */}
                <Route path="/studio/*" element={<RedirectToManagerApp targetPath="/manager/videos/movies" />} />
                <Route path="/admin/*" element={<RedirectToManagerApp targetPath="/manager/revenue/engine" />} />

                {/* Fullscreen Protected Viewer Routes */}
                <Route
                  path="/watch/:type/:id"
                  element={
                    <ViewerAuthGate>
                      <VideoPlayerPage />
                    </ViewerAuthGate>
                  }
                />
                <Route
                  path="/profiles"
                  element={
                    <ViewerAuthGate>
                      <ProfileSelectionPage />
                    </ViewerAuthGate>
                  }
                />

                {/* Standard Protected Viewer & Platform Shell Routes */}
                <Route
                  path="*"
                  element={
                    <ViewerAuthGate>
                      <MainLayout>
                        <Suspense fallback={<RouteLoadingFallback />}>
                          <Routes>
                            <Route path="/" element={<HomePage />} />
                            <Route path="/movies" element={<BrowseCatalogPage mode="movies" />} />
                            <Route path="/tv-shows" element={<BrowseCatalogPage mode="tv_shows" />} />
                            <Route path="/web-series" element={<BrowseCatalogPage mode="web_series" />} />
                            <Route path="/music" element={<BrowseCatalogPage mode="music" />} />
                            <Route path="/originals" element={<BrowseCatalogPage mode="originals" />} />
                            <Route path="/live-tv" element={<LiveTVPage />} />
                            <Route path="/watch-and-earn" element={<WatchAndEarnPage />} />
                            <Route path="/analytics" element={<ViewerAnalyticsPage />} />
                            <Route path="/wallet" element={<WalletPage />} />
                            <Route path="/advertiser" element={<AdvertiserPortalPage />} />
                            <Route path="/partner" element={<StrategicPartnerPortalPage />} />
                            <Route path="/my-list" element={<MyListPage />} />
                            <Route path="/search" element={<SearchPage />} />
                            <Route path="/movie/:slug" element={<MovieDetailsPage />} />
                            <Route path="/series/:slug" element={<SeriesDetailsPage />} />
                            <Route path="/series/:slug/season/:seasonNumber" element={<SeasonDetailsPage />} />
                            <Route
                              path="/series/:slug/season/:seasonNumber/episode/:episodeNumber"
                              element={<EpisodeDetailsPage />}
                            />
                            <Route path="/profiles/manage" element={<ProfileManagementPage />} />
                            <Route path="/kids" element={<KidsModePage />} />
                            <Route path="/notifications" element={<NotificationsPage />} />
                            <Route path="/account" element={<AccountSettingsPage />} />
                            <Route path="/membership" element={<MembershipPage />} />
                            <Route path="/history" element={<ViewingHistoryPage />} />
                            <Route path="/our-key-members" element={<OurKeyMembersPage />} />
                            <Route path="*" element={<NotFoundPage />} />
                          </Routes>
                        </Suspense>
                      </MainLayout>
                    </ViewerAuthGate>
                  }
                />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </LanguageProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
