import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  Calculator,
  CheckCircle2,
  Clock,
  Coins,
  Download,
  Film,
  LayoutDashboard,
  Megaphone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Users,
  Wallet,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { DividendRecordEntry, EquityAllotmentStatus, WithdrawalStatus } from '../../shared/contracts';
import { isAdminErpRole } from '../authentication/studioRoleService';
import { AdminAdManagerTab } from '../components/AdminAdManagerTab';
import { AdminAnalyticsReportsTab } from '../components/AdminAnalyticsReportsTab';
import { AdminFinancialEngineTab } from '../components/AdminFinancialEngineTab';
import { AdminFinancialPlannerTab } from '../components/AdminFinancialPlannerTab';
import { VideoAdBreakManager } from '../components/adBreakManager/VideoAdBreakManager';
import { useApp } from '../contexts/AppContext';
import {
  formatInrFromPaise,
  formatRateFromMicroPaise,
  platformApiService,
  type AdminDashboardResponse,
} from '../services/platformApiService';

type AdminTab =
  | 'overview'
  | 'financial_engine'
  | 'analytics'
  | 'finance'
  | 'rewards'
  | 'withdrawals'
  | 'advertisers'
  | 'ad_breaks'
  | 'partners'
  | 'operations';

export function SuperAdminErpPage() {
  const { user, studioRole, pushToast } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const hasAdminAccess = Boolean(user && isAdminErpRole(studioRole));

  const initialTabParam = searchParams.get('tab');
  const [tab, setTab] = useState<AdminTab>(() => {
    if (initialTabParam === 'ad-breaks' || initialTabParam === 'ad_breaks') return 'ad_breaks';
    if (initialTabParam === 'financial-engine' || initialTabParam === 'financial_engine') return 'financial_engine';
    return 'financial_engine';
  });
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Reward Calculator Form
  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [netAdRevenueRupees, setNetAdRevenueRupees] = useState('500000');
  const [poolPercent, setPoolPercent] = useState('20');
  const [budgetNotes, setBudgetNotes] = useState('Verified collected net advertising revenue for monthly pool.');
  const [calcResult, setCalcResult] = useState<string | null>(null);

  // Dividend Declaration Form (Partners Tab)
  const [divPartnerId, setDivPartnerId] = useState('');
  const [divFy, setDivFy] = useState('FY 2026-27');
  const [divPoolRupees, setDivPoolRupees] = useState('2000000');
  const [divBoardRef, setDivBoardRef] = useState('BR-2026-DIV-01');
  const [divStatus, setDivStatus] = useState<DividendRecordEntry['status']>('proposed');

  const loadDashboard = useCallback(async () => {
    if (!hasAdminAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiService.getAdminDashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Super Admin ERP dashboard.');
    } finally {
      setLoading(false);
    }
  }, [hasAdminAccess]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleBudgetAction = async (mode: 'preview' | 'save' | 'publish') => {
    setError(null);
    setCalcResult(null);
    const revPaise = Math.round((Number(netAdRevenueRupees) || 0) * 100);
    const bps = Math.round((Number(poolPercent) || 0) * 100);
    if (bps < 0 || bps > 2500) {
      setError('Reward Pool % cannot exceed the statutory 25.00% platform cap.');
      return;
    }
    setBusyAction(`budget_${mode}`);
    try {
      if (mode === 'publish') {
        const res = await platformApiService.publishMonthlyRewards(monthKey);
        setCalcResult(
          `Published immutable rate snapshot for ${res.snapshot.monthKey} (${formatRateFromMicroPaise(
            res.snapshot.rateMicroPaisePerMinute
          )}). Distributed ${formatInrFromPaise(res.distribution.totalCreditedPaise)} across ${res.distribution.creditedCount} viewers.`
        );
        pushToast(`Monthly rewards published for ${monthKey}`, 'success');
      } else {
        const res = await platformApiService.saveRewardBudget({
          monthKey,
          collectedNetAdRevenuePaise: revPaise,
          rewardPoolPercentBps: bps,
          previewOnly: mode === 'preview',
          submitForApproval: mode === 'save',
          notes: budgetNotes,
        });
        const preview = res.preview as {
          rewardPoolPaise?: number;
          totalEligibleWatchMinutes?: number;
          rateMicroPaisePerMinute?: number;
        };
        setCalcResult(
          `${mode === 'preview' ? 'Dry-Run Preview' : 'Approved Budget Saved'} (${monthKey}): Pool ${formatInrFromPaise(
            preview.rewardPoolPaise || 0
          )} ÷ ${(preview.totalEligibleWatchMinutes || 0).toLocaleString('en-IN')} min = ${formatRateFromMicroPaise(
            preview.rateMicroPaisePerMinute || 0
          )}`
        );
        if (mode === 'save') pushToast('Reward budget saved', 'success');
      }
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reward engine action failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleWithdrawalTransition = async (id: string, status: WithdrawalStatus) => {
    setBusyAction(id);
    try {
      await platformApiService.updateWithdrawalStatus(id, status);
      pushToast(`Withdrawal ${id} marked ${status}`, 'success');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update withdrawal status.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReconcile = async (id: string) => {
    setBusyAction(id);
    try {
      await platformApiService.reconcilePayout(id);
      pushToast(`Payout ${id} reconciled`, 'success');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reconcile payout.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCampaignDecision = async (id: string, status: 'active' | 'paused' | 'rejected') => {
    setBusyAction(id);
    try {
      await platformApiService.reviewCampaign(id, status);
      pushToast(`Campaign updated to ${status}`, 'success');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to review campaign.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleEquityTransition = async (id: string, status: EquityAllotmentStatus) => {
    setBusyAction(id);
    try {
      await platformApiService.updateEquityRecord(id, { status });
      pushToast(`Equity record updated to ${status}`, 'success');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update equity record.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRecordDividend = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPartnerId = divPartnerId || data?.partners[0]?.id;
    const poolPaise = Math.round((Number(divPoolRupees) || 0) * 100);
    if (!targetPartnerId || poolPaise <= 0 || !divBoardRef.trim()) {
      setError('Select a partner, enter a positive declared dividend pool, and specify a Board Resolution reference.');
      return;
    }
    setBusyAction('dividend_add');
    try {
      await platformApiService.recordPartnerDividend({
        financialYear: divFy.trim(),
        partnerId: targetPartnerId,
        declaredPoolPaise: poolPaise,
        boardResolutionRef: divBoardRef.trim(),
        status: divStatus,
      });
      pushToast('Strategic Partner dividend record saved', 'success');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record dividend.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleTicketResolve = async (id: string) => {
    setBusyAction(id);
    try {
      await platformApiService.updateSupportTicket(id, 'resolved', 'Resolved by MATINIXX Support Desk');
      pushToast('Support ticket resolved', 'success');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resolve ticket.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCsvExport = async (dataset: 'ledger' | 'withdrawals' | 'campaigns' | 'partners' | 'audit') => {
    try {
      await platformApiService.downloadAdminCsv(dataset);
      pushToast(`Exported matinixx-${dataset}.csv`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  if (!hasAdminAccess) {
    return (
      <div className="pt-28 pb-20 max-w-3xl mx-auto px-4 sm:px-6 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#D8006C]/25 border border-[#D8006C]/75 text-[#FF3B9A] flex items-center justify-center mx-auto">
          <ShieldCheck className="w-7 h-7" />
        </div>
        <h1 className="font-display text-3xl font-bold text-white">MATINIXX Super Admin ERP</h1>
        <p className="text-sm text-[#B8BEC6]/80 max-w-xl mx-auto leading-relaxed">
          Role-Based Access Control (RBAC) restricts the ERP Console to verified{' '}
          <span className="text-white font-semibold">Super Admin</span>,{' '}
          <span className="text-white font-semibold">Finance Admin</span>,{' '}
          <span className="text-white font-semibold">Ad Manager</span>,{' '}
          <span className="text-white font-semibold">Reward Manager</span>,{' '}
          <span className="text-white font-semibold">Payout Manager</span>,{' '}
          <span className="text-white font-semibold">Content Manager</span>,{' '}
          <span className="text-white font-semibold">Support Manager</span>, and read-only{' '}
          <span className="text-white font-semibold">Auditor</span> accounts.
        </p>
        <div className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10 text-xs text-zinc-400 max-w-lg mx-auto">
          Current session: <span className="text-white font-semibold">{user?.email || 'Guest'}</span> · Role:{' '}
          <span className="text-[#FF3B9A] font-semibold uppercase">{studioRole}</span>
        </div>
        <div className="flex items-center justify-center gap-3 pt-1">
          {!user ? (
            <Link
              to="/login"
              className="px-6 py-3 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E]"
            >
              Sign In with Admin Account
            </Link>
          ) : (
            <Link
              to="/"
              className="px-6 py-3 rounded-xl bg-white/10 text-white font-semibold text-sm hover:bg-white/15"
            >
              Return to Viewer Home
            </Link>
          )}
        </div>
      </div>
    );
  }

  const kpis = data?.kpis;

  const kpiCards = kpis
    ? [
        { label: 'Total Users', value: kpis.totalUsers.toLocaleString('en-IN') },
        { label: 'Daily Active Users', value: kpis.dailyActiveUsers.toLocaleString('en-IN') },
        { label: 'Monthly Active Users', value: kpis.monthlyActiveUsers.toLocaleString('en-IN') },
        { label: 'Total Content Items', value: kpis.totalContentItems.toLocaleString('en-IN') },
        { label: 'Eligible Watch Minutes', value: `${kpis.totalEligibleWatchMinutes.toLocaleString('en-IN')} min` },
        { label: 'Active Ad Campaigns', value: kpis.activeAdCampaigns.toLocaleString('en-IN') },
        { label: 'Billed Ad Revenue', value: formatInrFromPaise(kpis.billedAdRevenuePaise) },
        { label: 'Collected Net Ad Revenue', value: formatInrFromPaise(kpis.collectedNetAdRevenuePaise), highlight: true },
        { label: 'Approved Reward Pool', value: formatInrFromPaise(kpis.approvedRewardPoolPaise), highlight: true },
        { label: 'Monthly Reward Rate', value: formatRateFromMicroPaise(kpis.currentMonthlyRewardRateMicroPaise), highlight: true },
        { label: 'Viewer Rewards Distributed', value: formatInrFromPaise(kpis.totalViewerRewardsDistributedPaise) },
        { label: 'Pending Wallet Balances', value: formatInrFromPaise(kpis.pendingWalletBalancesPaise) },
        { label: 'Pending Withdrawals', value: `${kpis.pendingWithdrawalsCount} (${formatInrFromPaise(kpis.pendingWithdrawalsPaise)})` },
        { label: 'Paid Withdrawals', value: formatInrFromPaise(kpis.paidWithdrawalsPaise) },
        { label: 'Strategic Partner Ad Rev', value: formatInrFromPaise(kpis.strategicPartnerAdRevenuePaise) },
        { label: 'Proposed Equity Commitments', value: formatInrFromPaise(kpis.equityCommitmentsPaise) },
        { label: 'Open Fraud Alerts', value: kpis.fraudAlertsCount.toLocaleString('en-IN') },
      ]
    : [];

  return (
    <div className="pt-24 pb-16 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#FF3B9A]">
            MATINIXX Unified ERP Console · Role: {studioRole.replace('_', ' ')}
          </p>
          <h1 className="font-display text-3xl font-bold text-[#ECEEF0] mt-0.5">
            Super Admin Control Center
          </h1>
          {kpis && (
            <p className="text-xs text-zinc-400 mt-1">
              Data Source: <span className="text-[#B8BEC6]">{kpis.dataModeLabel}</span> · Updated{' '}
              {new Date(kpis.generatedAt).toLocaleTimeString()}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/studio"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
          >
            <Film className="w-3.5 h-3.5 text-[#FF3B9A]" />
            Content CMS &amp; Bunny Studio
          </Link>
          <Link
            to="/studio/roles"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
          >
            <Users className="w-3.5 h-3.5 text-[#FF3B9A]" />
            Role Access
          </Link>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-xs hover:bg-[#F20A7E] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3" role="tablist">
        {(
          [
            { id: 'financial_engine', label: 'Financial Engine (25/30/15/10/15/5)', icon: ShieldCheck },
            { id: 'overview', label: '17 KPIs & Exports', icon: LayoutDashboard },
            { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
            { id: 'finance', label: 'P&L Scenario Planner', icon: Calculator },
            { id: 'rewards', label: 'Monthly Rewards', icon: Coins },
            { id: 'withdrawals', label: 'Withdrawals & Payouts', icon: Wallet },
            { id: 'advertisers', label: 'Ad Manager', icon: Megaphone },
            { id: 'ad_breaks', label: 'Video Ad Break Manager', icon: Clock },
            { id: 'partners', label: 'Partners & Equity', icon: Briefcase },
            { id: 'operations', label: 'Fraud, Support & Audit', icon: Ticket },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setTab(item.id);
                if (item.id === 'ad_breaks') {
                  setSearchParams({ tab: 'ad-breaks' }, { replace: true });
                } else if (searchParams.has('tab')) {
                  setSearchParams({}, { replace: true });
                }
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#D8006C] text-[#ECEEF0]'
                  : 'bg-[#0D0D0F] text-[#B8BEC6] border border-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && <p className="text-sm text-zinc-400">Loading ERP telemetry…</p>}

      {/* TAB 1: 17 KPIs & CSV Exports */}
      {!loading && data && tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
            {kpiCards.map((k) => (
              <article key={k.label} className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10">
                <p className="text-[11px] text-zinc-400">{k.label}</p>
                <p
                  className={`font-display text-lg font-bold mt-1.5 tabular-nums ${
                    k.highlight ? 'text-[#FF3B9A]' : 'text-white'
                  }`}
                >
                  {k.value}
                </p>
              </article>
            ))}
          </div>

          <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-white">Audit-Ready CSV Financial Exports</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Download live server records for accounting reconciliation, GST filing, and board reviews.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['ledger', 'withdrawals', 'campaigns', 'partners', 'audit'] as const).map((ds) => (
                <button
                  key={ds}
                  type="button"
                  onClick={() => void handleCsvExport(ds)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white capitalize cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#FF3B9A]" />
                  {ds}.csv
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 0: Canonical MATINIXX Financial Engine */}
      {tab === 'financial_engine' && (
        <AdminFinancialEngineTab onToast={pushToast} />
      )}

      {/* TAB 1B: Date-Range Analytics, Multi-Format Exports & Broadcasts */}
      {!loading && tab === 'analytics' && (
        <AdminAnalyticsReportsTab onToast={pushToast} />
      )}

      {/* TAB 1C: AVOD Revenue, P&L Calculator & 7-Department Operating Expenses */}
      {!loading && data && tab === 'finance' && (
        <AdminFinancialPlannerTab
          expenses={data.expenses || []}
          onRefresh={loadDashboard}
          onToast={pushToast}
        />
      )}

      {/* TAB 2: Monthly Reward Engine */}
      {!loading && data && tab === 'rewards' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">Monthly Reward Calculator &amp; Publisher</h2>
            <p className="text-xs text-zinc-400">
              Uses exact integer paise &amp; micro-paise arithmetic. Reward pool percentage is hard-capped at 25.00%.
              Publishing creates an immutable SHA-256 snapshot and idempotently credits viewer wallets.
            </p>

            {calcResult && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{calcResult}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label htmlFor="adm-month" className="block text-xs text-zinc-300 mb-1">Month Key (YYYY-MM)</label>
                <input
                  id="adm-month"
                  type="month"
                  value={monthKey}
                  onChange={(e) => setMonthKey(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                />
              </div>
              <div>
                <label htmlFor="adm-rev" className="block text-xs text-zinc-300 mb-1">
                  Approved Collected Net Ad Revenue (₹)
                </label>
                <input
                  id="adm-rev"
                  type="number"
                  min={0}
                  value={netAdRevenueRupees}
                  onChange={(e) => setNetAdRevenueRupees(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                />
              </div>
              <div>
                <label htmlFor="adm-pct" className="block text-xs text-zinc-300 mb-1">
                  Reward Pool % (Max 25.00%)
                </label>
                <input
                  id="adm-pct"
                  type="number"
                  min={0}
                  max={25}
                  step="0.25"
                  value={poolPercent}
                  onChange={(e) => setPoolPercent(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                />
              </div>
              <div>
                <label htmlFor="adm-notes" className="block text-xs text-zinc-300 mb-1">Finance Audit Notes</label>
                <input
                  id="adm-notes"
                  type="text"
                  value={budgetNotes}
                  onChange={(e) => setBudgetNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                />
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleBudgetAction('preview')}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  Preview Formula
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleBudgetAction('save')}
                  className="px-4 py-2 rounded-xl bg-[#D8006C]/30 border border-[#D8006C]/75 text-xs font-semibold text-[#FF3B9A] cursor-pointer"
                >
                  Save &amp; Approve Budget
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleBudgetAction('publish')}
                  className="px-4 py-2 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-xs hover:bg-[#F20A7E] cursor-pointer"
                >
                  Publish Snapshot &amp; Credit Wallets
                </button>
              </div>
            </div>
          </section>

          <section className="lg:col-span-7 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">Published Monthly Snapshots</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-zinc-400">
                    <th className="py-2 pr-3">Month</th>
                    <th className="py-2 pr-3">Net Ad Rev</th>
                    <th className="py-2 pr-3">Pool</th>
                    <th className="py-2 pr-3">Minutes</th>
                    <th className="py-2 pr-3">Rate</th>
                    <th className="py-2">Hash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] tabular-nums">
                  {data.publishedSnapshots.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3 font-semibold text-white">{s.monthKey}</td>
                      <td className="py-2.5 pr-3 text-[#B8BEC6]">{formatInrFromPaise(s.collectedNetAdRevenuePaise)}</td>
                      <td className="py-2.5 pr-3 text-white">{formatInrFromPaise(s.rewardPoolPaise)}</td>
                      <td className="py-2.5 pr-3 text-[#B8BEC6]">{s.totalEligibleWatchMinutes.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 pr-3 text-[#FF3B9A] font-semibold">{formatRateFromMicroPaise(s.rateMicroPaisePerMinute)}</td>
                      <td className="py-2.5 font-mono text-zinc-500">{s.immutableHash.slice(0, 10)}…</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: Withdrawals & Payout Reconciliation */}
      {!loading && data && tab === 'withdrawals' && (
        <div className="space-y-6">
          <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">Withdrawal Approval Queue</h2>
            {data.withdrawals.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-zinc-400">
                      <th className="py-2 pr-3">ID / User</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2 pr-3">Method</th>
                      <th className="py-2 pr-3">Risk Score</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] tabular-nums">
                    {data.withdrawals.map((w) => (
                      <tr key={w.id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-mono text-white">{w.id}</p>
                          <p className="text-zinc-500">{w.userId}</p>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-white">{formatInrFromPaise(w.amountPaise)}</td>
                        <td className="py-2.5 pr-3 text-[#B8BEC6]">
                          {w.method === 'upi' ? w.upiId : `Bank ••••${w.bankAccountLast4}`}
                        </td>
                        <td className="py-2.5 pr-3 text-[#FF3B9A]">{w.fraudRiskScore}</td>
                        <td className="py-2.5 pr-3 uppercase font-semibold text-[#FF3B9A]">{w.status}</td>
                        <td className="py-2.5 flex flex-wrap gap-1.5">
                          {(w.status === 'pending' || w.status === 'under_review') && (
                            <>
                              <button
                                type="button"
                                disabled={busyAction === w.id}
                                onClick={() => void handleWithdrawalTransition(w.id, 'processing')}
                                className="px-2.5 py-1 rounded bg-[#D8006C] text-[#ECEEF0] font-bold cursor-pointer"
                              >
                                Approve &amp; Process
                              </button>
                              <button
                                type="button"
                                disabled={busyAction === w.id}
                                onClick={() => void handleWithdrawalTransition(w.id, 'rejected')}
                                className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {w.status === 'processing' && (
                            <button
                              type="button"
                              disabled={busyAction === w.id}
                              onClick={() => void handleWithdrawalTransition(w.id, 'paid')}
                              className="px-2.5 py-1 rounded bg-emerald-500 text-[#000000] font-bold cursor-pointer"
                            >
                              Mark Paid (Sandbox)
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-zinc-400">No withdrawal requests in queue.</p>
            )}
          </section>

          <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">Payout Transactions &amp; Reconciliation</h2>
            {data.payouts.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-zinc-400">
                      <th className="py-2 pr-3">Provider Ref</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2 pr-3">Provider</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Reconciliation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] tabular-nums">
                    {data.payouts.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-3 font-mono text-white">{p.providerReference}</td>
                        <td className="py-2.5 pr-3 text-white font-semibold">{formatInrFromPaise(p.amountPaise)}</td>
                        <td className="py-2.5 pr-3 text-[#FF3B9A]">{p.provider}</td>
                        <td className="py-2.5 pr-3 uppercase text-emerald-400 font-semibold">{p.status}</td>
                        <td className="py-2.5">
                          {p.reconciled ? (
                            <span className="text-emerald-400 font-semibold">Reconciled</span>
                          ) : (
                            <button
                              type="button"
                              disabled={busyAction === p.id}
                              onClick={() => void handleReconcile(p.id)}
                              className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-white font-semibold cursor-pointer"
                            >
                              Mark Reconciled
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-zinc-400">No payout dispatches yet.</p>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: Ad Manager (Separate Metrics, Direct Campaign Creator & Approvals) */}
      {!loading && data && tab === 'advertisers' && (
        <AdminAdManagerTab
          adSummary={data.adSummary}
          campaigns={data.campaigns}
          advertisers={data.advertisers}
          busyAction={busyAction}
          onDecision={handleCampaignDecision}
          onRefresh={loadDashboard}
          onToast={pushToast}
          onOpenAdBreakManager={() => {
            setTab('ad_breaks');
            setSearchParams({ tab: 'ad-breaks' }, { replace: true });
          }}
        />
      )}

      {/* TAB 4B: Advanced Video Ad Break Manager (Automatic, Custom & Hybrid Timeline Studio) */}
      {!loading && tab === 'ad_breaks' && (
        <VideoAdBreakManager
          canEditGlobal={studioRole === 'super_admin' || studioRole === 'studio_admin'}
          onToast={pushToast}
        />
      )}

      {/* TAB 5: Strategic Partners & Equity Governance */}
      {!loading && data && tab === 'partners' && (
        <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">Equity Governance Records (Manual Board &amp; ROC Workflow)</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400">
                  <th className="py-2 pr-3">Organization</th>
                  <th className="py-2 pr-3">Equity Subscription</th>
                  <th className="py-2 pr-3">Proposed %</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Governance Step</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {data.equityRecords.map((rec) => (
                  <tr key={rec.id}>
                    <td className="py-2.5 pr-3 font-semibold text-white">{rec.organizationName}</td>
                    <td className="py-2.5 pr-3 text-[#FF3B9A] font-semibold">
                      {formatInrFromPaise(rec.equitySubscriptionPaise)}
                    </td>
                    <td className="py-2.5 pr-3 text-[#B8BEC6]">{(rec.equityPercentBps / 100).toFixed(2)}%</td>
                    <td className="py-2.5 pr-3 uppercase font-semibold text-[#FF3B9A]">
                      {rec.status.replace(/_/g, ' ')}
                    </td>
                    <td className="py-2.5 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction === rec.id}
                        onClick={() => void handleEquityTransition(rec.id, 'pending_legal_approval')}
                        className="px-2.5 py-1 rounded bg-white/10 text-white cursor-pointer"
                      >
                        Legal Review
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === rec.id}
                        onClick={() => void handleEquityTransition(rec.id, 'board_approved_pending_roc')}
                        className="px-2.5 py-1 rounded bg-[#D8006C]/30 text-[#FF3B9A] cursor-pointer"
                      >
                        Board Approved
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === rec.id}
                        onClick={() => void handleEquityTransition(rec.id, 'formally_allotted')}
                        className="px-2.5 py-1 rounded bg-emerald-500 text-[#000000] font-bold cursor-pointer"
                      >
                        Record ROC Allotment
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Strictly Separated Strategic Partner Dividend Records */}
          <div className="pt-6 border-t border-white/10 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Strategic Partner Dividend Register (Board-Declared Only)
              </h3>
              <p className="text-xs text-zinc-400">
                Strictly isolated from Ad Revenue and Viewer Watch &amp; Earn ledgers. Dividends are non-guaranteed and require Board &amp; Shareholder approval from distributable net profits.
              </p>
            </div>

            <form onSubmit={handleRecordDividend} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div>
                <label htmlFor="div-partner" className="block text-[11px] text-zinc-400 mb-1">Partner</label>
                <select
                  id="div-partner"
                  value={divPartnerId || data.partners[0]?.id || ''}
                  onChange={(e) => setDivPartnerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                >
                  {data.partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.organizationName} ({(p.proposedEquityPercentBps / 100).toFixed(2)}%)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="div-fy" className="block text-[11px] text-zinc-400 mb-1">Financial Year</label>
                <input
                  id="div-fy"
                  type="text"
                  value={divFy}
                  onChange={(e) => setDivFy(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                />
              </div>
              <div>
                <label htmlFor="div-pool" className="block text-[11px] text-zinc-400 mb-1">Declared Pool (₹)</label>
                <input
                  id="div-pool"
                  type="number"
                  min={1000}
                  value={divPoolRupees}
                  onChange={(e) => setDivPoolRupees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
                />
              </div>
              <div>
                <label htmlFor="div-ref" className="block text-[11px] text-zinc-400 mb-1">Board Resolution Ref</label>
                <input
                  id="div-ref"
                  type="text"
                  value={divBoardRef}
                  onChange={(e) => setDivBoardRef(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
                />
              </div>
              <div>
                <label htmlFor="div-status" className="block text-[11px] text-zinc-400 mb-1">Status</label>
                <select
                  id="div-status"
                  value={divStatus}
                  onChange={(e) => setDivStatus(e.target.value as DividendRecordEntry['status'])}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                >
                  <option value="proposed">Proposed</option>
                  <option value="board_declared">Board Declared</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={busyAction === 'dividend_add'}
                  className="w-full px-3 py-2 rounded-lg bg-[#D8006C] text-[#ECEEF0] font-bold text-xs hover:bg-[#F20A7E] cursor-pointer whitespace-nowrap"
                >
                  Record Dividend
                </button>
              </div>
            </form>

            {data.dividends && data.dividends.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-zinc-400">
                      <th className="py-2 pr-3">FY</th>
                      <th className="py-2 pr-3">Partner</th>
                      <th className="py-2 pr-3 text-right">Equity %</th>
                      <th className="py-2 pr-3 text-right">Declared Pool</th>
                      <th className="py-2 pr-3 text-right">Partner Share</th>
                      <th className="py-2 pr-3">Board Ref</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] tabular-nums">
                    {data.dividends.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2 pr-3 text-white font-semibold">{d.financialYear}</td>
                        <td className="py-2 pr-3 text-[#B8BEC6]">{d.organizationName}</td>
                        <td className="py-2 pr-3 text-right text-[#B8BEC6]">{(d.equityPercentBps / 100).toFixed(2)}%</td>
                        <td className="py-2 pr-3 text-right text-zinc-400">{formatInrFromPaise(d.declaredPoolPaise)}</td>
                        <td className="py-2 pr-3 text-right text-emerald-400 font-semibold">
                          {formatInrFromPaise(d.partnerDividendPaise)}
                        </td>
                        <td className="py-2 pr-3 font-mono text-zinc-400">{d.boardResolutionRef}</td>
                        <td className="py-2 uppercase font-semibold text-[#FF3B9A]">{d.status.replace('_', ' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-zinc-400">No board-declared dividends recorded yet.</p>
            )}
          </div>
        </section>
      )}

      {/* TAB 6: Fraud Monitoring, Support Tickets & Audit Logs */}
      {!loading && data && tab === 'operations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#FF3B9A]" />
              <h2 className="font-display text-lg font-bold text-white">Fraud &amp; Abuse Alerts</h2>
            </div>
            {data.fraudAlerts.length > 0 ? (
              <div className="space-y-2">
                {data.fraudAlerts.map((f) => (
                  <div key={f.id} className="p-3 rounded-xl bg-[#000000] border border-white/10 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#FF3B9A] uppercase">{f.category.replace('_', ' ')}</span>
                      <span className="text-zinc-500">{new Date(f.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-[#B8BEC6] mt-1">{f.summary}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-400">No open fraud alerts detected.</p>
            )}
          </section>

          <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
            <div className="flex items-center gap-2">
              <Ticket className="w-5 h-5 text-[#FF3B9A]" />
              <h2 className="font-display text-lg font-bold text-white">Support Tickets</h2>
            </div>
            {data.supportTickets.length > 0 ? (
              <div className="space-y-2">
                {data.supportTickets.map((t) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-xl bg-[#000000] border border-white/10 text-xs flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-semibold text-white">{t.subject}</p>
                      <p className="text-zinc-400">
                        {t.userEmail} · {t.status}
                      </p>
                    </div>
                    {t.status !== 'resolved' && (
                      <button
                        type="button"
                        disabled={busyAction === t.id}
                        onClick={() => void handleTicketResolve(t.id)}
                        className="px-2.5 py-1 rounded bg-[#D8006C] text-[#ECEEF0] font-bold cursor-pointer"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-400">No support tickets logged.</p>
            )}
          </section>

          <section className="lg:col-span-2 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
            <h2 className="font-display text-lg font-bold text-white">Immutable Admin Audit Trail</h2>
            {data.auditLogs.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-zinc-400">
                      <th className="py-2 pr-3">Actor</th>
                      <th className="py-2 pr-3">Action</th>
                      <th className="py-2 pr-3">Summary</th>
                      <th className="py-2">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {data.auditLogs.slice(0, 20).map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 pr-3 text-white">{log.actorEmail} ({log.actorRole})</td>
                        <td className="py-2 pr-3 font-mono text-[#FF3B9A]">{log.action}</td>
                        <td className="py-2 pr-3 text-[#B8BEC6]">{log.summary}</td>
                        <td className="py-2 text-zinc-500 tabular-nums">{new Date(log.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-zinc-400">No audit entries recorded yet.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
