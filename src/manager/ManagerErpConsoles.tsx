import {
  AlertCircle,
  Calculator,
  Download,
  RefreshCw,
  ShieldAlert,
  Ticket,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { DividendRecordEntry, EquityAllotmentStatus, WithdrawalStatus } from '../../shared/contracts';
import { AdminAdManagerTab } from '../components/AdminAdManagerTab';
import { AdminFinancialPlannerTab } from '../components/AdminFinancialPlannerTab';
import { useApp } from '../contexts/AppContext';
import {
  formatInrFromPaise,
  formatRateFromMicroPaise,
  platformApiService,
  type AdminDashboardResponse,
} from '../services/platformApiService';

function useAdminErpData() {
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiService.getAdminDashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load MATINIXX ERP data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, loading, error, setError, reload };
}

function ConsoleLoadingState({ label }: { label: string }) {
  return (
    <div className="p-10 rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/12 flex items-center justify-center gap-3 text-sm text-[#B8BEC6]">
      <RefreshCw className="w-4 h-4 text-[#FF3B9A] animate-spin" />
      <span>{label}</span>
    </div>
  );
}

/**
 * 1. Ads & Campaign Operations Console (/manager/ads/campaigns)
 */
export function ManagerAdsCampaignsConsole() {
  const { pushToast } = useApp();
  const navigate = useNavigate();
  const { data, loading, error, setError, reload } = useAdminErpData();
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const handleDecision = async (id: string, status: 'active' | 'paused' | 'rejected') => {
    setBusyAction(id);
    try {
      await platformApiService.reviewCampaign(id, status);
      pushToast(`Campaign updated to ${status}`, 'success');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update campaign.');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) return <ConsoleLoadingState label="Loading Ad Campaigns & Advertisers…" />;

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {data && (
        <AdminAdManagerTab
          adSummary={data.adSummary}
          campaigns={data.campaigns}
          advertisers={data.advertisers}
          busyAction={busyAction}
          onDecision={handleDecision}
          onRefresh={reload}
          onToast={pushToast}
          onOpenAdBreakManager={() => navigate('/ads/breaks')}
        />
      )}
    </div>
  );
}

/**
 * 2. Monthly Reward Pools & Financial Modeling Console (/manager/revenue/rewards)
 */
export function ManagerRewardPoolsConsole() {
  const { pushToast } = useApp();
  const { data, loading, error, setError, reload } = useAdminErpData();
  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [netAdRevenueRupees, setNetAdRevenueRupees] = useState('500000');
  const [poolPercent, setPoolPercent] = useState('25');
  const [budgetNotes, setBudgetNotes] = useState('Verified collected net advertising revenue for monthly pool.');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [calcResult, setCalcResult] = useState<string | null>(null);

  const handleBudgetAction = async (mode: 'preview' | 'save' | 'publish') => {
    setError(null);
    setCalcResult(null);
    const revPaise = Math.round((Number(netAdRevenueRupees) || 0) * 100);
    const bps = Math.round((Number(poolPercent) || 0) * 100);
    if (bps < 0 || bps > 2500) {
      setError('Reward Pool % cannot exceed the statutory 25.00% platform cap.');
      return;
    }
    setBusyAction(mode);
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
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reward engine action failed.');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) return <ConsoleLoadingState label="Loading Reward Pools & Financial Planner…" />;

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <section className="p-6 rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/12 space-y-5">
        <div className="flex items-center gap-2.5">
          <Calculator className="w-5 h-5 text-[#FF3B9A]" />
          <div>
            <h2 className="font-display text-lg font-bold text-[#ECEEF0]">
              Monthly Viewer Reward Pool &amp; Rate Publisher
            </h2>
            <p className="text-xs text-[#B8BEC6]/75">
              Hard-capped at 25.00% of reconciled collected net advertising revenue.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label htmlFor="mgr-month" className="block text-xs text-[#B8BEC6] mb-1">Month (YYYY-MM)</label>
            <input
              id="mgr-month"
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#B8BEC6]/20 text-sm text-[#ECEEF0] font-mono"
            />
          </div>
          <div>
            <label htmlFor="mgr-net-rev" className="block text-xs text-[#B8BEC6] mb-1">
              Collected Net Ad Revenue (₹)
            </label>
            <input
              id="mgr-net-rev"
              type="number"
              min={0}
              value={netAdRevenueRupees}
              onChange={(e) => setNetAdRevenueRupees(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#B8BEC6]/20 text-sm text-[#ECEEF0] font-mono"
            />
          </div>
          <div>
            <label htmlFor="mgr-pool-pct" className="block text-xs text-[#B8BEC6] mb-1">
              Reward Pool % (Max 25%)
            </label>
            <input
              id="mgr-pool-pct"
              type="number"
              min={0}
              max={25}
              step="0.5"
              value={poolPercent}
              onChange={(e) => setPoolPercent(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#B8BEC6]/20 text-sm text-[#ECEEF0] font-mono"
            />
          </div>
          <div>
            <label htmlFor="mgr-notes" className="block text-xs text-[#B8BEC6] mb-1">Reconciliation Notes</label>
            <input
              id="mgr-notes"
              type="text"
              value={budgetNotes}
              onChange={(e) => setBudgetNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#B8BEC6]/20 text-sm text-[#ECEEF0]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleBudgetAction('preview')}
            className="px-4 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-[#B8BEC6]/20 text-xs font-semibold text-[#ECEEF0] cursor-pointer whitespace-nowrap"
          >
            Preview Rate
          </button>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleBudgetAction('save')}
            className="px-4 py-2 rounded-lg bg-[#D8006C]/25 hover:bg-[#D8006C]/40 border border-[#D8006C]/60 text-xs font-bold text-[#FF3B9A] cursor-pointer whitespace-nowrap"
          >
            Save Approved Budget
          </button>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleBudgetAction('publish')}
            className="px-4 py-2 rounded-lg bg-[#D8006C] hover:bg-[#F20A7E] text-xs font-bold text-[#ECEEF0] cursor-pointer whitespace-nowrap"
          >
            Publish Immutable Monthly Rate
          </button>
        </div>

        {calcResult && (
          <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 font-mono">
            {calcResult}
          </div>
        )}

        {data && data.publishedSnapshots.length > 0 && (
          <div className="overflow-x-auto pt-2 border-t border-[#B8BEC6]/10">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#B8BEC6]/12 text-[#B8BEC6]/75">
                  <th className="py-2 pr-3">Month</th>
                  <th className="py-2 pr-3 text-right">Collected Net Rev</th>
                  <th className="py-2 pr-3 text-right">Reward Pool</th>
                  <th className="py-2 pr-3 text-right">Eligible Minutes</th>
                  <th className="py-2 pr-3 text-right">Locked Rate</th>
                  <th className="py-2">Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B8BEC6]/8 tabular-nums">
                {data.publishedSnapshots.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-3 font-semibold text-[#ECEEF0]">{s.monthKey}</td>
                    <td className="py-2.5 pr-3 text-right text-[#B8BEC6]">{formatInrFromPaise(s.collectedNetAdRevenuePaise)}</td>
                    <td className="py-2.5 pr-3 text-right text-[#ECEEF0]">{formatInrFromPaise(s.rewardPoolPaise)}</td>
                    <td className="py-2.5 pr-3 text-right text-[#B8BEC6]">{s.totalEligibleWatchMinutes.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 pr-3 text-right text-[#FF3B9A] font-semibold">
                      {formatRateFromMicroPaise(s.rateMicroPaisePerMinute)}
                    </td>
                    <td className="py-2.5 font-mono text-[#B8BEC6]/60">{s.immutableHash.slice(0, 10)}…</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {data && (
        <AdminFinancialPlannerTab
          expenses={data.expenses || []}
          onRefresh={reload}
          onToast={pushToast}
        />
      )}
    </div>
  );
}

/**
 * 3. Withdrawals & Payout Reconciliation Desk (/manager/erp/withdrawals)
 */
export function ManagerWithdrawalsConsole() {
  const { pushToast } = useApp();
  const { data, loading, error, setError, reload } = useAdminErpData();
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const handleTransition = async (id: string, status: WithdrawalStatus) => {
    setBusyAction(id);
    try {
      await platformApiService.updateWithdrawalStatus(id, status);
      pushToast(`Withdrawal ${id} marked ${status}`, 'success');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update withdrawal.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReconcile = async (id: string) => {
    setBusyAction(id);
    try {
      await platformApiService.reconcilePayout(id);
      pushToast(`Payout ${id} reconciled`, 'success');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reconcile payout.');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) return <ConsoleLoadingState label="Loading Withdrawals & Payout Queue…" />;

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <>
          <section className="p-6 rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/12 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#ECEEF0]">Withdrawal Approval Queue</h2>
                <p className="text-xs text-[#B8BEC6]/75">
                  Review viewer UPI &amp; bank payouts against fraud risk scores before releasing funds.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void platformApiService.downloadAdminCsv('withdrawals')}
                className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-[#B8BEC6]/15 text-xs font-semibold text-[#ECEEF0] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#FF3B9A]" />
                Export Withdrawals CSV
              </button>
            </div>

            {data.withdrawals.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#B8BEC6]/12 text-[#B8BEC6]/75">
                      <th className="py-2 pr-3">ID / Viewer</th>
                      <th className="py-2 pr-3 text-right">Amount</th>
                      <th className="py-2 pr-3">Method</th>
                      <th className="py-2 pr-3 text-right">Risk Score</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B8BEC6]/8 tabular-nums">
                    {data.withdrawals.map((w) => (
                      <tr key={w.id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-mono text-[#ECEEF0]">{w.id}</p>
                          <p className="text-[#B8BEC6]/60">{w.userId}</p>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-semibold text-[#ECEEF0]">
                          {formatInrFromPaise(w.amountPaise)}
                        </td>
                        <td className="py-2.5 pr-3 text-[#B8BEC6]">
                          {w.method === 'upi' ? w.upiId : `Bank ••••${w.bankAccountLast4}`}
                        </td>
                        <td className="py-2.5 pr-3 text-right text-[#FF3B9A] font-mono">{w.fraudRiskScore}</td>
                        <td className="py-2.5 pr-3 uppercase font-semibold text-[#FF3B9A]">{w.status}</td>
                        <td className="py-2.5 flex flex-wrap gap-1.5">
                          {(w.status === 'pending' || w.status === 'under_review') && (
                            <>
                              <button
                                type="button"
                                disabled={busyAction === w.id}
                                onClick={() => void handleTransition(w.id, 'processing')}
                                className="px-2.5 py-1 rounded bg-[#D8006C] text-[#ECEEF0] font-bold cursor-pointer"
                              >
                                Approve &amp; Process
                              </button>
                              <button
                                type="button"
                                disabled={busyAction === w.id}
                                onClick={() => void handleTransition(w.id, 'rejected')}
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
                              onClick={() => void handleTransition(w.id, 'paid')}
                              className="px-2.5 py-1 rounded bg-emerald-500 text-[#000000] font-bold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-[#B8BEC6]/75">No withdrawal requests in queue.</p>
            )}
          </section>

          <section className="p-6 rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/12 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#ECEEF0]">
              Payout Transactions &amp; Settlement Reconciliation
            </h2>
            {data.payouts.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#B8BEC6]/12 text-[#B8BEC6]/75">
                      <th className="py-2 pr-3">Provider Ref</th>
                      <th className="py-2 pr-3 text-right">Amount</th>
                      <th className="py-2 pr-3">Provider</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Reconciliation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B8BEC6]/8 tabular-nums">
                    {data.payouts.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-3 font-mono text-[#ECEEF0]">{p.providerReference}</td>
                        <td className="py-2.5 pr-3 text-right font-semibold text-[#ECEEF0]">
                          {formatInrFromPaise(p.amountPaise)}
                        </td>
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
                              className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-[#ECEEF0] font-semibold cursor-pointer"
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
              <p className="text-sm text-[#B8BEC6]/75">No payout dispatches recorded yet.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/**
 * 4. Strategic Partners, Equity Governance & Dividends (/manager/erp/partners)
 */
export function ManagerPartnersConsole() {
  const { pushToast } = useApp();
  const { data, loading, error, setError, reload } = useAdminErpData();
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [divPartnerId, setDivPartnerId] = useState('');
  const [divFy, setDivFy] = useState('FY 2026-27');
  const [divPoolRupees, setDivPoolRupees] = useState('2000000');
  const [divBoardRef, setDivBoardRef] = useState('BR-2026-DIV-01');
  const [divStatus, setDivStatus] = useState<DividendRecordEntry['status']>('proposed');

  const handleEquityTransition = async (id: string, status: EquityAllotmentStatus) => {
    setBusyAction(id);
    try {
      await platformApiService.updateEquityRecord(id, { status });
      pushToast(`Equity record updated to ${status}`, 'success');
      await reload();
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
      setError('Select a partner, enter a positive declared pool, and provide a Board Resolution ref.');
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
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record dividend.');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) return <ConsoleLoadingState label="Loading Strategic Partners & Equity Governance…" />;

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <section className="p-6 rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/12 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#ECEEF0]">
                Equity Governance &amp; ROC Allotment Register
              </h2>
              <p className="text-xs text-[#B8BEC6]/75">
                Manual Board &amp; ROC compliance workflow isolated from viewer reward ledgers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void platformApiService.downloadAdminCsv('partners')}
              className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-[#B8BEC6]/15 text-xs font-semibold text-[#ECEEF0] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#FF3B9A]" />
              Export Partners CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#B8BEC6]/12 text-[#B8BEC6]/75">
                  <th className="py-2 pr-3">Organization</th>
                  <th className="py-2 pr-3 text-right">Equity Subscription</th>
                  <th className="py-2 pr-3 text-right">Proposed %</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Governance Step</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B8BEC6]/8 tabular-nums">
                {data.equityRecords.map((rec) => (
                  <tr key={rec.id}>
                    <td className="py-2.5 pr-3 font-semibold text-[#ECEEF0]">{rec.organizationName}</td>
                    <td className="py-2.5 pr-3 text-right text-[#FF3B9A] font-semibold">
                      {formatInrFromPaise(rec.equitySubscriptionPaise)}
                    </td>
                    <td className="py-2.5 pr-3 text-right text-[#B8BEC6]">
                      {(rec.equityPercentBps / 100).toFixed(2)}%
                    </td>
                    <td className="py-2.5 pr-3 uppercase font-semibold text-[#FF3B9A]">
                      {rec.status.replace(/_/g, ' ')}
                    </td>
                    <td className="py-2.5 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction === rec.id}
                        onClick={() => void handleEquityTransition(rec.id, 'pending_legal_approval')}
                        className="px-2.5 py-1 rounded bg-white/10 text-[#ECEEF0] cursor-pointer"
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

          <div className="pt-6 border-t border-[#B8BEC6]/12 space-y-4">
            <h3 className="font-display text-base font-bold text-[#ECEEF0]">
              Board-Declared Dividend Register
            </h3>
            <form onSubmit={handleRecordDividend} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div>
                <label htmlFor="mgr-div-partner" className="block text-[11px] text-[#B8BEC6] mb-1">Partner</label>
                <select
                  id="mgr-div-partner"
                  value={divPartnerId || data.partners[0]?.id || ''}
                  onChange={(e) => setDivPartnerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#B8BEC6]/20 text-xs text-[#ECEEF0]"
                >
                  {data.partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.organizationName} ({(p.proposedEquityPercentBps / 100).toFixed(2)}%)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="mgr-div-fy" className="block text-[11px] text-[#B8BEC6] mb-1">Financial Year</label>
                <input
                  id="mgr-div-fy"
                  type="text"
                  value={divFy}
                  onChange={(e) => setDivFy(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#B8BEC6]/20 text-xs text-[#ECEEF0]"
                />
              </div>
              <div>
                <label htmlFor="mgr-div-pool" className="block text-[11px] text-[#B8BEC6] mb-1">Declared Pool (₹)</label>
                <input
                  id="mgr-div-pool"
                  type="number"
                  min={1000}
                  value={divPoolRupees}
                  onChange={(e) => setDivPoolRupees(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#B8BEC6]/20 text-xs text-[#ECEEF0] font-mono"
                />
              </div>
              <div>
                <label htmlFor="mgr-div-ref" className="block text-[11px] text-[#B8BEC6] mb-1">Board Resolution</label>
                <input
                  id="mgr-div-ref"
                  type="text"
                  value={divBoardRef}
                  onChange={(e) => setDivBoardRef(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#B8BEC6]/20 text-xs text-[#ECEEF0] font-mono"
                />
              </div>
              <div>
                <label htmlFor="mgr-div-status" className="block text-[11px] text-[#B8BEC6] mb-1">Status</label>
                <select
                  id="mgr-div-status"
                  value={divStatus}
                  onChange={(e) => setDivStatus(e.target.value as DividendRecordEntry['status'])}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-[#B8BEC6]/20 text-xs text-[#ECEEF0]"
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
                  className="w-full px-3 py-2 rounded-lg bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs cursor-pointer whitespace-nowrap"
                >
                  Record Dividend
                </button>
              </div>
            </form>

            {data.dividends && data.dividends.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#B8BEC6]/12 text-[#B8BEC6]/75">
                      <th className="py-2 pr-3">FY</th>
                      <th className="py-2 pr-3">Partner</th>
                      <th className="py-2 pr-3 text-right">Equity %</th>
                      <th className="py-2 pr-3 text-right">Partner Share</th>
                      <th className="py-2 pr-3">Board Ref</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B8BEC6]/8 tabular-nums">
                    {data.dividends.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2 pr-3 font-semibold text-[#ECEEF0]">{d.financialYear}</td>
                        <td className="py-2 pr-3 text-[#B8BEC6]">{d.organizationName}</td>
                        <td className="py-2 pr-3 text-right text-[#B8BEC6]">{(d.equityPercentBps / 100).toFixed(2)}%</td>
                        <td className="py-2 pr-3 text-right text-emerald-400 font-semibold">
                          {formatInrFromPaise(d.partnerDividendPaise)}
                        </td>
                        <td className="py-2 pr-3 font-mono text-[#B8BEC6]/70">{d.boardResolutionRef}</td>
                        <td className="py-2 uppercase font-semibold text-[#FF3B9A]">{d.status.replace('_', ' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * 5. Support Desk, Fraud Alerts & Immutable Audit Log Console (/manager/erp/operations)
 */
export function ManagerOperationsConsole() {
  const { pushToast } = useApp();
  const { data, loading, error, setError, reload } = useAdminErpData();
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const handleResolve = async (id: string) => {
    setBusyAction(id);
    try {
      await platformApiService.updateSupportTicket(id, 'resolved', 'Resolved via MATINIXX MANAGER');
      pushToast('Support ticket resolved', 'success');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resolve ticket.');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) return <ConsoleLoadingState label="Loading Fraud Alerts, Support Desk & Audit Trail…" />;

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="p-6 rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/12 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#FF3B9A]" />
              <h2 className="font-display text-lg font-bold text-[#ECEEF0]">Fraud &amp; Invalid Traffic Alerts</h2>
            </div>
            {data.fraudAlerts.length > 0 ? (
              <div className="space-y-2">
                {data.fraudAlerts.map((f) => (
                  <div key={f.id} className="p-3 rounded-lg bg-[#000000] border border-[#B8BEC6]/10 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#FF3B9A] uppercase">{f.category.replace('_', ' ')}</span>
                      <span className="text-[#B8BEC6]/60 tabular-nums">{new Date(f.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-[#B8BEC6] mt-1">{f.summary}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#B8BEC6]/75">No open fraud alerts detected.</p>
            )}
          </section>

          <section className="p-6 rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/12 space-y-3">
            <div className="flex items-center gap-2">
              <Ticket className="w-5 h-5 text-[#FF3B9A]" />
              <h2 className="font-display text-lg font-bold text-[#ECEEF0]">Support Tickets</h2>
            </div>
            {data.supportTickets.length > 0 ? (
              <div className="space-y-2">
                {data.supportTickets.map((t) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-lg bg-[#000000] border border-[#B8BEC6]/10 text-xs flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#ECEEF0] truncate">{t.subject}</p>
                      <p className="text-[#B8BEC6]/70">
                        {t.userEmail} · {t.status}
                      </p>
                    </div>
                    {t.status !== 'resolved' && (
                      <button
                        type="button"
                        disabled={busyAction === t.id}
                        onClick={() => void handleResolve(t.id)}
                        className="px-2.5 py-1 rounded bg-[#D8006C] text-[#ECEEF0] font-bold cursor-pointer shrink-0"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#B8BEC6]/75">No open support tickets.</p>
            )}
          </section>

          <section className="lg:col-span-2 p-6 rounded-xl bg-[#0D0D0F] border border-[#B8BEC6]/12 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-[#ECEEF0]">Immutable Admin Audit Trail</h2>
              <button
                type="button"
                onClick={() => void platformApiService.downloadAdminCsv('audit')}
                className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-[#B8BEC6]/15 text-xs font-semibold text-[#ECEEF0] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#FF3B9A]" />
                Export Audit CSV
              </button>
            </div>
            {data.auditLogs.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#B8BEC6]/12 text-[#B8BEC6]/75">
                      <th className="py-2 pr-3">Actor</th>
                      <th className="py-2 pr-3">Action</th>
                      <th className="py-2 pr-3">Summary</th>
                      <th className="py-2">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B8BEC6]/8">
                    {data.auditLogs.slice(0, 30).map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 pr-3 text-[#ECEEF0]">
                          {log.actorEmail} ({log.actorRole})
                        </td>
                        <td className="py-2 pr-3 font-mono text-[#FF3B9A]">{log.action}</td>
                        <td className="py-2 pr-3 text-[#B8BEC6]">{log.summary}</td>
                        <td className="py-2 text-[#B8BEC6]/60 tabular-nums">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-[#B8BEC6]/75">No audit entries recorded yet.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
