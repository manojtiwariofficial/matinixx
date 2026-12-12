import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  Coins,
  Download,
  Film,
  Megaphone,
  RefreshCw,
  Scale,
  ShieldCheck,
  Timer,
  UploadCloud,
  Wallet,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../contexts/AppContext';
import {
  formatInrFromPaise,
  formatRateFromMicroPaise,
  platformApiService,
  type AdminDashboardResponse,
} from '../services/platformApiService';
import {
  studioService,
  type StudioBannerRecord,
  type StudioEpisodeRecord,
  type StudioLiveChannelRecord,
  type StudioSystemStatus,
  type StudioTitleRecord,
} from '../studio/studioService';
import { canAccessManagerPath } from './managerNavigation';

interface CatalogueCounts {
  movies: number;
  publishedMovies: number;
  series: number;
  episodes: number;
  banners: number;
  liveChannels: number;
}

export function ManagerCommandCenter() {
  const { user, studioRole, pushToast } = useApp();
  const [erpData, setErpData] = useState<AdminDashboardResponse | null>(null);
  const [counts, setCounts] = useState<CatalogueCounts | null>(null);
  const [systemStatus, setSystemStatus] = useState<StudioSystemStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [erpRes, moviesRes, seriesRes, episodesRes, bannersRes, liveRes, statusRes] =
        await Promise.allSettled([
          platformApiService.getAdminDashboard(),
          studioService.listCollection<StudioTitleRecord>('movies', 100),
          studioService.listCollection<StudioTitleRecord>('series', 100),
          studioService.listCollection<StudioEpisodeRecord>('episodes', 200),
          studioService.listCollection<StudioBannerRecord>('banners', 50),
          studioService.listCollection<StudioLiveChannelRecord>('liveChannels', 50),
          user ? studioService.getSystemStatus(user) : Promise.resolve(null),
        ]);

      if (erpRes.status === 'fulfilled') {
        setErpData(erpRes.value);
      } else {
        setError(erpRes.reason instanceof Error ? erpRes.reason.message : 'Unable to load ERP telemetry.');
      }

      const movies = moviesRes.status === 'fulfilled' ? moviesRes.value : [];
      const series = seriesRes.status === 'fulfilled' ? seriesRes.value : [];
      const episodes = episodesRes.status === 'fulfilled' ? episodesRes.value : [];
      const banners = bannersRes.status === 'fulfilled' ? bannersRes.value : [];
      const liveChannels = liveRes.status === 'fulfilled' ? liveRes.value : [];

      setCounts({
        movies: movies.length,
        publishedMovies: movies.filter((m) => m.status === 'published').length,
        series: series.length,
        episodes: episodes.length,
        banners: banners.length,
        liveChannels: liveChannels.length,
      });

      if (statusRes.status === 'fulfilled' && statusRes.value) {
        setSystemStatus(statusRes.value);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleExport = async (dataset: 'ledger' | 'withdrawals' | 'campaigns' | 'partners' | 'audit') => {
    try {
      await platformApiService.downloadAdminCsv(dataset);
      pushToast(`Downloaded matinixx-${dataset}.csv`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  const kpis = erpData?.kpis;

  const domainCards = [
    {
      title: 'Video & OTT CMS',
      subtitle: 'Catalogue, Series, Live TV & Bunny Stream',
      to: '/videos/movies',
      icon: Film,
      metric: counts ? `${counts.movies + counts.series} Titles` : '—',
      detail: counts
        ? `${counts.publishedMovies} published · ${counts.episodes} episodes · ${counts.liveChannels} live channels`
        : 'Loading catalogue metrics…',
    },
    {
      title: 'Ads & Monetization',
      subtitle: 'Campaigns, Direct Sales & Ad Breaks',
      to: '/ads/campaigns',
      icon: Megaphone,
      metric: kpis ? `${kpis.activeAdCampaigns} Active` : '—',
      detail: kpis
        ? `${formatInrFromPaise(kpis.billedAdRevenuePaise)} billed across pre-roll, mid-roll & banners`
        : 'Loading ad network metrics…',
    },
    {
      title: 'Revenue & Reward Engine',
      subtitle: '25/30/15/10/15/5 Locked Split & P&L',
      to: '/revenue/engine',
      icon: Scale,
      metric: kpis ? formatInrFromPaise(kpis.collectedNetAdRevenuePaise) : '—',
      detail: kpis
        ? `Pool ${formatInrFromPaise(kpis.approvedRewardPoolPaise)} · Rate ${formatRateFromMicroPaise(kpis.currentMonthlyRewardRateMicroPaise)}`
        : 'Loading revenue ledger…',
    },
    {
      title: 'ERP, Payouts & RBAC',
      subtitle: 'Withdrawals, Partners, Fraud & Staff Roles',
      to: '/erp/withdrawals',
      icon: Wallet,
      metric: kpis ? `${kpis.pendingWithdrawalsCount} Pending` : '—',
      detail: kpis
        ? `${formatInrFromPaise(kpis.pendingWithdrawalsPaise)} queued · ${erpData?.fraudAlerts.length ?? 0} fraud alerts`
        : 'Loading ERP governance metrics…',
    },
  ].filter((c) => canAccessManagerPath(studioRole, c.to));

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#B8BEC6]/12">
        <div>
          <p className="text-xs font-semibold text-[#FF3B9A] mb-1">
            MATINIXX MANAGER · Unified Operations Control
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#ECEEF0] tracking-tight">
            Executive Command Center
          </h1>
          <p className="text-sm text-[#B8BEC6] mt-1 max-w-2xl">
            Single source of truth for managing OTT videos, advertiser campaigns, reconciled revenue allocations, viewer reward pools, and company ERP.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-[#D8006C] hover:bg-[#F20A7E] disabled:opacity-60 text-[#ECEEF0] text-xs font-bold inline-flex items-center gap-2 self-start md:self-auto whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Console
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/35 text-sm text-rose-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* 4 Core Management Pillars */}
      <section aria-label="Core Management Modules" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {domainCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.to}
              to={card.to}
              className="group p-5 rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/12 hover:border-[#D8006C]/70 transition-colors flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#B8BEC6]/75">{card.subtitle}</p>
                  <h2 className="font-display text-base font-bold text-[#ECEEF0] mt-0.5 group-hover:text-[#FF3B9A] transition-colors">
                    {card.title}
                  </h2>
                </div>
                <Icon className="w-5 h-5 text-[#FF3B9A] shrink-0" />
              </div>

              <div>
                <p className="font-mono text-2xl font-bold text-[#ECEEF0] tabular-nums">{card.metric}</p>
                <p className="text-xs text-[#B8BEC6]/80 mt-1 leading-relaxed">{card.detail}</p>
              </div>

              <div className="pt-3 border-t border-[#B8BEC6]/10 flex items-center justify-between text-xs font-semibold text-[#FF3B9A]">
                <span>Open Module</span>
                <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
            </Link>
          );
        })}
      </section>

      {/* Financial & Platform KPI Table Strip */}
      {kpis && (
        <section className="rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/12 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#ECEEF0]">Live Platform &amp; Financial Summary</h2>
              <p className="text-xs text-[#B8BEC6]/75">
                Decimal-safe figures reconciled directly from the MATINIXX central ledger
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['ledger', 'withdrawals', 'campaigns', 'audit'] as const).map((ds) => (
                <button
                  key={ds}
                  type="button"
                  onClick={() => void handleExport(ds)}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-[#B8BEC6]/15 text-xs font-medium text-[#ECEEF0] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#FF3B9A]" />
                  Export {ds.charAt(0).toUpperCase() + ds.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-2 border-t border-[#B8BEC6]/10 tabular-nums">
            <div>
              <p className="text-xs text-[#B8BEC6]/70">Total Viewers</p>
              <p className="font-mono text-lg font-bold text-[#ECEEF0] mt-1">
                {kpis.totalUsers.toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] text-[#B8BEC6]/60 mt-0.5">
                DAU {kpis.dailyActiveUsers.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#B8BEC6]/70">Eligible Watch Time</p>
              <p className="font-mono text-lg font-bold text-[#ECEEF0] mt-1">
                {kpis.totalEligibleWatchMinutes.toLocaleString('en-IN')} m
              </p>
              <p className="text-[11px] text-[#B8BEC6]/60 mt-0.5">Verified sessions</p>
            </div>
            <div>
              <p className="text-xs text-[#B8BEC6]/70">Collected Net Revenue</p>
              <p className="font-mono text-lg font-bold text-[#FF3B9A] mt-1">
                {formatInrFromPaise(kpis.collectedNetAdRevenuePaise)}
              </p>
              <p className="text-[11px] text-[#B8BEC6]/60 mt-0.5">Funded cash only</p>
            </div>
            <div>
              <p className="text-xs text-[#B8BEC6]/70">Viewer Reward Pool</p>
              <p className="font-mono text-lg font-bold text-[#ECEEF0] mt-1">
                {formatInrFromPaise(kpis.approvedRewardPoolPaise)}
              </p>
              <p className="text-[11px] text-[#B8BEC6]/60 mt-0.5">25% statutory cap</p>
            </div>
            <div>
              <p className="text-xs text-[#B8BEC6]/70">Rewards Credited</p>
              <p className="font-mono text-lg font-bold text-[#ECEEF0] mt-1">
                {formatInrFromPaise(kpis.totalViewerRewardsDistributedPaise)}
              </p>
              <p className="text-[11px] text-[#B8BEC6]/60 mt-0.5">
                Wallet bal {formatInrFromPaise(kpis.pendingWalletBalancesPaise)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#B8BEC6]/70">Paid Withdrawals</p>
              <p className="font-mono text-lg font-bold text-emerald-400 mt-1">
                {formatInrFromPaise(kpis.paidWithdrawalsPaise)}
              </p>
              <p className="text-[11px] text-[#B8BEC6]/60 mt-0.5">
                {kpis.pendingWithdrawalsCount} awaiting review
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Quick Workflows & Infrastructure Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/12 p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#ECEEF0]">Quick Management Workflows</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { label: 'Upload Video to Bunny Stream', to: '/videos/library', icon: UploadCloud },
              { label: 'Publish Movie or Web Series', to: '/videos/movies', icon: Film },
              { label: 'Configure Video Ad Breaks (10m)', to: '/ads/breaks', icon: Timer },
              { label: 'Approve Advertiser Campaigns', to: '/ads/campaigns', icon: Megaphone },
              { label: 'Record Revenue & Lock Daily Rate', to: '/revenue/engine', icon: Scale },
              { label: 'Calculate Monthly Reward Pool', to: '/revenue/rewards', icon: Coins },
              { label: 'Process Viewer Withdrawals', to: '/erp/withdrawals', icon: Wallet },
              { label: 'Manage Partners & Staff RBAC', to: '/erp/partners', icon: Building2 },
            ]
              .filter((action) => canAccessManagerPath(studioRole, action.to))
              .map(({ label, to, icon: Icon }) => (
                <Link
                  key={to + label}
                  to={to}
                  className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[#000000] border border-[#B8BEC6]/12 hover:border-[#D8006C]/70 text-xs sm:text-sm font-medium text-[#ECEEF0] transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-[#FF3B9A] shrink-0" />
                    <span className="truncate">{label}</span>
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#B8BEC6]/60 shrink-0" />
                </Link>
              ))}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/12 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#ECEEF0]">Platform Infrastructure</h2>
            <ShieldCheck className="w-5 h-5 text-[#FF3B9A]" />
          </div>
          <div className="divide-y divide-[#B8BEC6]/10 text-xs sm:text-sm">
            {[
              {
                label: 'Firestore Studio Database',
                state: systemStatus?.integrations.firebaseClientConfigured ? 'Connected' : 'Configured',
                ok: true,
              },
              {
                label: 'Bunny Stream Video CDN',
                state: systemStatus?.integrations.bunnyStreamConfigured ? 'Connected' : 'Pending Env Keys',
                ok: Boolean(systemStatus?.integrations.bunnyStreamConfigured),
              },
              {
                label: 'Signed Token Playback',
                state: systemStatus?.integrations.bunnyTokenAuthConfigured ? 'Enabled' : 'Standard Mode',
                ok: Boolean(systemStatus?.integrations.bunnyTokenAuthConfigured),
              },
              {
                label: 'Locked Policy Split',
                state: '25 / 30 / 15 / 10 / 15 / 5 (100%)',
                ok: true,
              },
              {
                label: 'Viewer Daily Cash Cap',
                state: '₹100.00 / viewer / day',
                ok: true,
              },
            ].map((row) => (
              <div key={row.label} className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-[#B8BEC6]">{row.label}</span>
                <span
                  className={`font-mono text-xs font-semibold ${
                    row.ok ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {row.state}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
