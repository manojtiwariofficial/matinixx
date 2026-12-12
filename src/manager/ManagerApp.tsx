import { ShieldAlert } from 'lucide-react';
import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { AppProvider, useApp } from '../contexts/AppContext';
import { LanguageProvider } from '../contexts/LanguageContext';
import { ManagerAuthGate } from './ManagerAuthGate';
import { ManagerCommandCenter } from './ManagerCommandCenter';
import {
  ManagerAdsCampaignsConsole,
  ManagerOperationsConsole,
  ManagerPartnersConsole,
  ManagerRewardPoolsConsole,
  ManagerWithdrawalsConsole,
} from './ManagerErpConsoles';
import { ManagerLayout } from './ManagerLayout';
import { canAccessManagerPath, formatManagerRoleLabel } from './managerNavigation';

// Lazy-loaded domain consoles for crisp startup
const StudioMoviesPage = lazy(() =>
  import('../studio/StudioMoviesPage').then((m) => ({ default: m.StudioMoviesPage }))
);
const StudioSeriesPage = lazy(() =>
  import('../studio/StudioSeriesPage').then((m) => ({ default: m.StudioSeriesPage }))
);
const StudioBannersPage = lazy(() =>
  import('../studio/StudioBannersPage').then((m) => ({ default: m.StudioBannersPage }))
);
const StudioLiveTVPage = lazy(() =>
  import('../studio/StudioLiveTVPage').then((m) => ({ default: m.StudioLiveTVPage }))
);
const StudioVideoLibraryPage = lazy(() =>
  import('../studio/StudioVideoLibraryPage').then((m) => ({ default: m.StudioVideoLibraryPage }))
);
const StudioRolesPage = lazy(() =>
  import('../studio/StudioRolesPage').then((m) => ({ default: m.StudioRolesPage }))
);
const AdminFinancialEngineTab = lazy(() =>
  import('../components/AdminFinancialEngineTab').then((m) => ({ default: m.AdminFinancialEngineTab }))
);
const AdminAnalyticsReportsTab = lazy(() =>
  import('../components/AdminAnalyticsReportsTab').then((m) => ({ default: m.AdminAnalyticsReportsTab }))
);
const VideoAdBreakManager = lazy(() =>
  import('../components/adBreakManager/VideoAdBreakManager').then((m) => ({
    default: m.VideoAdBreakManager,
  }))
);

function ManagerLoadingFallback() {
  return (
    <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 py-16">
      <BrandLogo size="md" asLink={false} />
      <div className="w-7 h-7 rounded-full border-2 border-[#B8BEC6]/20 border-t-[#D8006C] animate-spin" />
    </div>
  );
}

function ManagerRoleGuard({ children }: { children: React.ReactNode }) {
  const { studioRole } = useApp();
  const location = useLocation();

  if (!canAccessManagerPath(studioRole, location.pathname)) {
    return (
      <div className="max-w-lg mx-auto my-12 p-7 rounded-2xl bg-[#0D0D0F] border border-rose-500/35 text-center space-y-4">
        <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-5 h-5 text-rose-400" />
        </div>
        <h2 className="font-display text-xl font-bold text-[#ECEEF0]">Module Restricted for Your Role</h2>
        <p className="text-sm text-[#B8BEC6]">
          Your active role (<span className="text-[#FF3B9A] font-semibold">{formatManagerRoleLabel(studioRole)}</span>) does not include permissions for this module.
        </p>
        <Link
          to="/"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#D8006C] hover:bg-[#F20A7E] text-xs font-bold text-[#ECEEF0]"
        >
          Back to Executive Overview
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}

function ManagerRoutes() {
  const { studioRole, pushToast } = useApp();

  return (
    <ManagerRoleGuard>
      <Suspense fallback={<ManagerLoadingFallback />}>
        <Routes>
          <Route path="/" element={<ManagerCommandCenter />} />

          {/* Video & OTT Content Management */}
          <Route path="/videos/movies" element={<StudioMoviesPage />} />
          <Route path="/videos/series" element={<StudioSeriesPage />} />
          <Route path="/videos/banners" element={<StudioBannersPage />} />
          <Route path="/videos/live-tv" element={<StudioLiveTVPage />} />
          <Route path="/videos/library" element={<StudioVideoLibraryPage />} />

          {/* Ads & Monetization Management */}
          <Route path="/ads/campaigns" element={<ManagerAdsCampaignsConsole />} />
          <Route
            path="/ads/breaks"
            element={
              <VideoAdBreakManager
                canEditGlobal={studioRole === 'super_admin' || studioRole === 'studio_admin'}
                onToast={pushToast}
              />
            }
          />
          <Route path="/ads/analytics" element={<AdminAnalyticsReportsTab onToast={pushToast} />} />

          {/* Revenue & Dynamic Reward Engine */}
          <Route path="/revenue/engine" element={<AdminFinancialEngineTab onToast={pushToast} />} />
          <Route path="/revenue/rewards" element={<ManagerRewardPoolsConsole />} />

          {/* ERP, Payouts & Governance */}
          <Route path="/erp/withdrawals" element={<ManagerWithdrawalsConsole />} />
          <Route path="/erp/partners" element={<ManagerPartnersConsole />} />
          <Route path="/erp/operations" element={<ManagerOperationsConsole />} />
          <Route path="/erp/roles" element={<StudioRolesPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ManagerRoleGuard>
  );
}

export function ManagerApp() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <LanguageProvider>
          <BrowserRouter basename="/manager">
            <ManagerAuthGate>
              <ManagerLayout>
                <ManagerRoutes />
              </ManagerLayout>
            </ManagerAuthGate>
          </BrowserRouter>
        </LanguageProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
