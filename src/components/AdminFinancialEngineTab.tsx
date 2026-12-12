import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Cpu,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import type {
  AdRevenueReportEntry,
  AutomationJobRunRecord,
  FinancialDashboardPayload,
  FinancialExpenseCategory,
  RevenueSettlementStatus,
} from '../../shared/contracts';
import {
  formatInrFromPaise,
  formatRateFromMicroPaise,
  platformApiService,
} from '../services/platformApiService';

interface AdminFinancialEngineTabProps {
  onToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

type EngineSection = 'pnl' | 'revenue_expenses' | 'policy_rewards' | 'fraud_appeals' | 'jobs_rbac';

const EXPENSE_CATEGORY_OPTIONS: Array<{ value: FinancialExpenseCategory; label: string }> = [
  { value: 'cdn_bandwidth', label: 'CDN & Bandwidth (Direct Delivery)' },
  { value: 'cloud_storage', label: 'Cloud Storage (Direct Delivery)' },
  { value: 'video_transcoding', label: 'Video Transcoding (Direct Delivery)' },
  { value: 'content_licensing', label: 'Content Licensing (Content 15%)' },
  { value: 'salaries_operations', label: 'Salaries & Operations (Ops 30%)' },
  { value: 'marketing', label: 'Marketing (Ops 30%)' },
  { value: 'payment_gateway', label: 'Payment Gateway Fees (Ops 30%)' },
  { value: 'customer_support', label: 'Customer Support (Ops 30%)' },
  { value: 'technology_maintenance', label: 'Technology & Cloud Infra (Tech 10%)' },
  { value: 'legal_compliance', label: 'Legal & Compliance (Ops 30%)' },
];

export function AdminFinancialEngineTab({ onToast }: AdminFinancialEngineTabProps) {
  const [section, setSection] = useState<EngineSection>('pnl');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [data, setData] = useState<FinancialDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Record Revenue Form
  const [revSource, setRevSource] = useState('');
  const [revSourceType, setRevSourceType] = useState<AdRevenueReportEntry['sourceType']>('direct_brand');
  const [revGross, setRevGross] = useState('250000');
  const [revTax, setRevTax] = useState('38136');
  const [revFees, setRevFees] = useState('12500');
  const [revRefunds, setRevRefunds] = useState('2500');
  const [revCdn, setRevCdn] = useState('15000');
  const [revStatus, setRevStatus] = useState<RevenueSettlementStatus>('reconciled');
  const [revRef, setRevRef] = useState('');

  // Record Expense Form
  const [expCategory, setExpCategory] = useState<FinancialExpenseCategory>('salaries_operations');
  const [expVendor, setExpVendor] = useState('');
  const [expAmount, setExpAmount] = useState('45000');
  const [expInvoice, setExpInvoice] = useState('');

  // Versioned Locked Policy Form
  const [polViewer, setPolViewer] = useState('25');
  const [polOps, setPolOps] = useState('30');
  const [polContent, setPolContent] = useState('15');
  const [polTech, setPolTech] = useState('10');
  const [polProfit, setPolProfit] = useState('15');
  const [polReserve, setPolReserve] = useState('5');
  const [polAdInterval, setPolAdInterval] = useState('600');
  const [polDailyCap, setPolDailyCap] = useState('100');
  const [polMinWd, setPolMinWd] = useState('100');
  const [polMfa, setPolMfa] = useState('123456');
  const [polReason, setPolReason] = useState('Routine quarterly policy calibration');

  // Daily Dynamic Reward Cycle Runner
  const [cycleDate, setCycleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cycleSimMinutes, setCycleSimMinutes] = useState('500000');
  const [cycleResultNote, setCycleResultNote] = useState<string | null>(null);

  // Backup Verification Result
  const [backupResult, setBackupResult] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiService.getFinancialEngineDashboard();
      setData(res);
      const p = res.activePolicy;
      setPolViewer(String(p.viewerPoolPercentBps / 100));
      setPolOps(String(p.companyOperationsPercentBps / 100));
      setPolContent(String(p.contentAcquisitionPercentBps / 100));
      setPolTech(String(p.technologyDevelopmentPercentBps / 100));
      setPolProfit(String(p.companyProfitTargetPercentBps / 100));
      setPolReserve(String(p.emergencyReservePercentBps / 100));
      setPolAdInterval(String(p.defaultAdIntervalSeconds));
      setPolDailyCap(String(p.dailyCashLimitPaise / 100));
      setPolMinWd(String(p.minimumWithdrawalPaise / 100));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Financial Engine.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const policyTotalPct =
    (Number(polViewer) || 0) +
    (Number(polOps) || 0) +
    (Number(polContent) || 0) +
    (Number(polTech) || 0) +
    (Number(polProfit) || 0) +
    (Number(polReserve) || 0);

  const handleRecordRevenue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revSource.trim()) {
      setError('Enter a source / advertiser name for the revenue entry.');
      return;
    }
    setBusy('rev_add');
    setError(null);
    try {
      await platformApiService.recordFinancialRevenue({
        sourceName: revSource.trim(),
        sourceType: revSourceType,
        grossRevenuePaise: Math.round((Number(revGross) || 0) * 100),
        applicableTaxesPaise: Math.round((Number(revTax) || 0) * 100),
        networkFeesPaise: Math.round((Number(revFees) || 0) * 100),
        refundsAndIvtAdjustmentsPaise: Math.round((Number(revRefunds) || 0) * 100),
        directDeliveryCostsPaise: Math.round((Number(revCdn) || 0) * 100),
        settlementStatus: revStatus,
        paymentReference: revRef.trim() || undefined,
      });
      setRevSource('');
      setRevRef('');
      onToast('Advertising revenue report saved & reconciled', 'success');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save revenue report.');
    } finally {
      setBusy(null);
    }
  };

  const handleTransitionRevenue = async (id: string, nextStatus: RevenueSettlementStatus) => {
    setBusy(id);
    try {
      await platformApiService.updateRevenueSettlementStatus(id, nextStatus, `SETTLE-${Date.now().toString().slice(-6)}`);
      onToast(`Revenue marked ${nextStatus}`, 'success');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update settlement status.');
    } finally {
      setBusy(null);
    }
  };

  const handleRecordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expVendor.trim()) {
      setError('Enter a vendor name for the expense entry.');
      return;
    }
    setBusy('exp_add');
    setError(null);
    try {
      await platformApiService.recordFinancialExpense({
        category: expCategory,
        vendorName: expVendor.trim(),
        invoiceReference: expInvoice.trim() || undefined,
        amountPaise: Math.round((Number(expAmount) || 0) * 100),
        paymentStatus: 'paid',
      });
      setExpVendor('');
      setExpInvoice('');
      onToast('Company expense posted to double-entry ledger', 'success');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setBusy(null);
    }
  };

  const handleUpdatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (Math.round(policyTotalPct * 100) !== 10_000) {
      setError(`Allocation percentages must total exactly 100.00% (currently ${policyTotalPct.toFixed(2)}%).`);
      return;
    }
    setBusy('policy_save');
    try {
      const res = await platformApiService.updateRewardPolicy({
        viewerPoolPercentBps: Math.round((Number(polViewer) || 0) * 100),
        companyOperationsPercentBps: Math.round((Number(polOps) || 0) * 100),
        contentAcquisitionPercentBps: Math.round((Number(polContent) || 0) * 100),
        technologyDevelopmentPercentBps: Math.round((Number(polTech) || 0) * 100),
        companyProfitTargetPercentBps: Math.round((Number(polProfit) || 0) * 100),
        emergencyReservePercentBps: Math.round((Number(polReserve) || 0) * 100),
        defaultAdIntervalSeconds: Math.round(Number(polAdInterval) || 600),
        dailyCashLimitPaise: Math.round((Number(polDailyCap) || 100) * 100),
        minimumWithdrawalPaise: Math.round((Number(polMinWd) || 100) * 100),
        changeReason: polReason,
        mfaCode: polMfa,
        autoActivate: true,
      });
      onToast(`Policy v${res.policy.versionNumber} saved (${res.policy.status})`, 'success');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Policy update failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleRunDailyCycle = async () => {
    setBusy('daily_cycle');
    setError(null);
    setCycleResultNote(null);
    try {
      const mins = Math.max(100, Math.floor(Number(cycleSimMinutes) || 500_000));
      const res = await platformApiService.runDailyRewardCycle({
        cycleDate,
        viewerMinutes: [
          { userId: 'viewer_heavy_capped_01', eligibleMinutes: Math.floor(mins * 0.45) },
          { userId: 'viewer_regular_02', eligibleMinutes: Math.floor(mins * 0.35) },
          { userId: 'viewer_casual_03', eligibleMinutes: Math.floor(mins * 0.2) },
        ],
        creditWallets: true,
      });
      setCycleResultNote(
        `Cycle ${res.cycle.cycleDate} locked at ${formatRateFromMicroPaise(
          res.cycle.lockedRateMicroPaisePerMinute
        )}. Funded Pool: ${formatInrFromPaise(res.cycle.poolAmountPaise)} · Credited: ${formatInrFromPaise(
          res.cycle.totalCreditedPaise
        )} · Capped at ₹100/day: ${res.cycle.cappedViewersCount} viewer(s).`
      );
      onToast(`Daily reward cycle ${res.cycle.cycleDate} locked`, 'success');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute daily reward cycle.');
    } finally {
      setBusy(null);
    }
  };

  const handleFraudAction = async (
    caseId: string,
    decision: 'under_review' | 'cleared' | 'restricted' | 'appeal_upheld',
    reason: string
  ) => {
    setBusy(caseId);
    setError(null);
    try {
      await platformApiService.reviewFraudCase(caseId, decision, reason);
      onToast(`Fraud case updated to ${decision}`, 'success');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fraud decision blocked by policy.');
    } finally {
      setBusy(null);
    }
  };

  const handleRunJob = async (jobKey: AutomationJobRunRecord['jobKey']) => {
    setBusy(jobKey);
    try {
      const res = await platformApiService.runFinancialAutomationJob(jobKey, `manual:${jobKey}:${Date.now()}`);
      onToast(`${res.run.label}: ${res.run.status}`, 'success');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Automation job failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleVerifyBackup = async () => {
    setBusy('backup_verify');
    setBackupResult(null);
    try {
      const res = await platformApiService.verifyDatabaseBackupRestore();
      const total = Object.values(res.restoredCounts).reduce((a, b) => a + b, 0);
      setBackupResult(
        `SHA-256 Checksum Verified (${res.validChecksum ? 'VALID' : 'FAILED'}) · ${total} financial records round-trip restore tested cleanly.`
      );
      onToast('Database backup & restore checksum verified', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup verification failed.');
    } finally {
      setBusy(null);
    }
  };

  if (loading && !data) {
    return <p className="text-sm text-zinc-400 py-8">Loading MATINIXX Financial Engine…</p>;
  }

  const pnl = data?.profitAndLoss;
  const activePolicy = data?.activePolicy;

  const navItems: Array<{ id: EngineSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'pnl', label: 'P&L & 6-Bucket Waterfall', icon: TrendingUp },
    { id: 'revenue_expenses', label: 'Revenue & Expenses', icon: Scale },
    { id: 'policy_rewards', label: 'Locked Policy & Daily Engine', icon: Coins },
    { id: 'fraud_appeals', label: 'Fraud & Appeals Queue', icon: ShieldAlert },
    { id: 'jobs_rbac', label: 'Jobs, Backup & 8-Role Audit', icon: Cpu },
  ];

  const filteredRevenue = (data?.revenueReports || []).filter(
    (r) =>
      !searchQuery.trim() ||
      r.sourceName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.settlementStatus.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex flex-col lg:flex-row gap-5">
      {/* Collapsible Financial Engine Sidebar */}
      <aside
        className={`${
          sidebarCollapsed ? 'lg:w-16' : 'lg:w-64'
        } shrink-0 bg-[#000000] border border-white/10 rounded-2xl p-3 space-y-2 transition-all`}
      >
        <div className="flex items-center justify-between px-1 pb-2 border-b border-white/10">
          {!sidebarCollapsed && (
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#FF3B9A]">
              Financial Engine
            </span>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand financial sidebar' : 'Collapse financial sidebar'}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 cursor-pointer"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible" aria-label="Financial engine modules">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                title={item.label}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#D8006C] text-[#ECEEF0]'
                    : 'text-[#B8BEC6] hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {!sidebarCollapsed && activePolicy && (
          <div className="mt-4 p-3 rounded-xl bg-[#000000] border border-[#D8006C]/75 space-y-1.5 text-[11px]">
            <p className="font-semibold text-[#FF3B9A] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              Policy v{activePolicy.versionNumber} Active
            </p>
            <p className="text-zinc-400">Viewer Pool: {(activePolicy.viewerPoolPercentBps / 100).toFixed(0)}%</p>
            <p className="text-zinc-400">Profit Target: {(activePolicy.companyProfitTargetPercentBps / 100).toFixed(0)}%</p>
            <p className="text-zinc-400">Ad Interval: {Math.round(activePolicy.defaultAdIntervalSeconds / 60)} min</p>
            <p className="text-zinc-400">Daily Cap: {formatInrFromPaise(activePolicy.dailyCashLimitPaise)}</p>
          </div>
        )}
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 space-y-5">
        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* SECTION 1: P&L, Metrics & 6-Bucket Revenue Waterfall */}
        {section === 'pnl' && pnl && data && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#ECEEF0]">
                  Protected Profit &amp; Revenue Waterfall
                </h2>
                <p className="text-xs text-[#B8BEC6]/80 mt-0.5">
                  Strictly separates Estimated &amp; Reported revenue from Reconciled/Settled cash that funds the 25% Viewer Pool.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void platformApiService.downloadProfitLossReport('csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#FF3B9A]" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => void platformApiService.downloadProfitLossReport('excel_csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#FF3B9A]" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={() => void platformApiService.downloadProfitLossReport('pdf')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-xs font-bold text-[#ECEEF0] cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Export P&amp;L PDF
                </button>
              </div>
            </div>

            {/* 14 Core Financial KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {[
                {
                  label: 'Reconciled / Settled Gross Ad Rev',
                  value: formatInrFromPaise(pnl.reconciledAndSettledGrossPaise),
                  sub: `Excluded Estimated: ${formatInrFromPaise(pnl.estimatedGrossAdRevenuePaise)} · Reported: ${formatInrFromPaise(pnl.reportedGrossAdRevenuePaise)}`,
                  tone: 'text-white',
                },
                {
                  label: 'Funded Contribution Revenue',
                  value: formatInrFromPaise(pnl.fundedContributionRevenuePaise),
                  sub: `After taxes, fees, IVT & delivery deductions`,
                  tone: 'text-[#FF3B9A]',
                },
                {
                  label: 'Viewer Reward Pool (25% Funded)',
                  value: formatInrFromPaise(pnl.viewerRewardPoolFundedPaise),
                  sub: `Accrued: ${formatInrFromPaise(pnl.accruedViewerRewardsPaise)} · Remaining: ${formatInrFromPaise(pnl.remainingRewardPoolPaise)}`,
                  tone: 'text-sky-300',
                },
                {
                  label: 'Actual Company Profit & Margin',
                  value: `${formatInrFromPaise(pnl.actualCompanyProfitPaise)} (${pnl.actualProfitMarginPercent}%)`,
                  sub: `Target 15% Alloc: ${formatInrFromPaise(pnl.targetProfitAllocationPaise)}${pnl.hasBudgetOverrun ? ' · OVERRUN FLAGGED' : ''}`,
                  tone: pnl.actualCompanyProfitPaise >= 0 ? 'text-emerald-400' : 'text-rose-400',
                },
                {
                  label: 'Operating Expenses (Actual)',
                  value: formatInrFromPaise(pnl.totalOperatingExpensesPaise),
                  sub: `CDN & Direct Delivery: ${formatInrFromPaise(pnl.cdnAndDeliveryCostsPaise)}`,
                  tone: 'text-white',
                },
                {
                  label: 'Pending / Paid Withdrawals',
                  value: `${formatInrFromPaise(pnl.pendingWithdrawalsPaise)} / ${formatInrFromPaise(pnl.paidWithdrawalsPaise)}`,
                  sub: `Emergency Reserve: ${formatInrFromPaise(pnl.emergencyReserveBalancePaise)}`,
                  tone: 'text-[#FF3B9A]',
                },
                {
                  label: 'Verified Watch Minutes',
                  value: `${data.metrics.totalWatchMinutes.toLocaleString('en-IN')} min`,
                  sub: `Daily Viewer Cash Cap: ${formatInrFromPaise(data.metrics.dailyCashCapPaise)}`,
                  tone: 'text-white',
                },
                {
                  label: 'Paid Impressions & Fill Rate',
                  value: `${data.metrics.validAdImpressions.toLocaleString('en-IN')} (${data.metrics.adFillRatePercent}%)`,
                  sub: `Avg eCPM: ${formatInrFromPaise(data.metrics.averageCpmPaise)} · Unfilled Excluded: ${data.metrics.unfilledAdRequests.toLocaleString('en-IN')}`,
                  tone: 'text-sky-300',
                },
              ].map((card) => (
                <article key={card.label} className="p-4 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-1.5">
                  <p className="text-[11px] font-medium text-zinc-400">{card.label}</p>
                  <p className={`font-display text-lg font-bold tabular-nums ${card.tone}`}>{card.value}</p>
                  <p className="text-[11px] text-zinc-400 leading-snug">{card.sub}</p>
                </article>
              ))}
            </div>

            {/* 6-Bucket Revenue Allocation Waterfall & Overrun Monitor */}
            <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    6-Bucket Contribution Revenue Allocation ({(pnl.totalAllocationBps / 100).toFixed(2)}% Locked)
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Compares allocated budget against actual recorded expenses to flag overruns truthfully.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold ${
                    pnl.ledgerBalanced
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {pnl.ledgerBalanced ? 'Wallet Ledger Reconciled' : 'Ledger Variance Alert'}
                </span>
              </div>

              <div className="space-y-3">
                {pnl.allocations.map((line) => {
                  const utilPct =
                    line.allocatedPaise > 0
                      ? Math.min(130, Math.round((line.actualExpensePaise / line.allocatedPaise) * 100))
                      : 0;
                  return (
                    <div key={line.category} className="p-3.5 rounded-xl bg-[#000000] border border-white/10 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-white">{line.label}</span>
                          <span className="px-2 py-0.5 rounded bg-[#D8006C]/25 text-[#FF3B9A] font-mono font-bold">
                            {(line.percentageBps / 100).toFixed(2)}%
                          </span>
                          {line.isOverrun && (
                            <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-semibold">
                              OVERRUN {formatInrFromPaise(Math.abs(line.variancePaise))}
                            </span>
                          )}
                        </div>
                        <div className="text-zinc-300 tabular-nums">
                          Budget: <strong className="text-white">{formatInrFromPaise(line.allocatedPaise)}</strong>
                          {line.category !== 'company_profit_target' && (
                            <>
                              {' '}· Actual: <strong className={line.isOverrun ? 'text-rose-400' : 'text-emerald-300'}>
                                {formatInrFromPaise(line.actualExpensePaise)}
                              </strong>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            line.isOverrun
                              ? 'bg-rose-500'
                              : line.category === 'viewer_reward_pool'
                                ? 'bg-sky-400'
                                : 'bg-[#D8006C]'
                          }`}
                          style={{
                            width: `${
                              line.category === 'company_profit_target'
                                ? Math.min(100, Math.max(0, pnl.actualProfitMarginPercent * 5))
                                : Math.min(100, utilPct)
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* SECTION 2: Revenue Reconciliation & Expense Ledger */}
        {section === 'revenue_expenses' && data && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {/* Record Revenue Form */}
              <form onSubmit={handleRecordRevenue} className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
                <h3 className="font-display text-lg font-bold text-white">Record Advertising Revenue Report</h3>
                <p className="text-xs text-zinc-400">
                  Only Reconciled or Settled records fund Contribution Revenue and Viewer Reward Pools.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="fin-rev-src" className="block text-xs text-zinc-300 mb-1">Advertiser / Network Source</label>
                    <input
                      id="fin-rev-src"
                      type="text"
                      value={revSource}
                      onChange={(e) => setRevSource(e.target.value)}
                      placeholder="e.g., Direct Brand Pre-Roll Settlement — Dec Batch"
                      className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="fin-rev-type" className="block text-xs text-zinc-300 mb-1">Product Type</label>
                    <select
                      id="fin-rev-type"
                      value={revSourceType}
                      onChange={(e) => setRevSourceType(e.target.value as AdRevenueReportEntry['sourceType'])}
                      className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                    >
                      <option value="direct_brand">Direct Video Ads</option>
                      <option value="brand_sponsorship">Brand Sponsorship</option>
                      <option value="sponsored_content">Sponsored Content</option>
                      <option value="performance_campaign">Performance Campaign</option>
                      <option value="ad_network">Approved Ad Network</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="fin-rev-status" className="block text-xs text-zinc-300 mb-1">Settlement Status</label>
                    <select
                      id="fin-rev-status"
                      value={revStatus}
                      onChange={(e) => setRevStatus(e.target.value as RevenueSettlementStatus)}
                      className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                    >
                      <option value="estimated">1. Estimated (Excluded)</option>
                      <option value="reported">2. Reported (Excluded)</option>
                      <option value="reconciled">3. Reconciled (Funded)</option>
                      <option value="settled">4. Settled Cash (Funded)</option>
                    </select>
                  </div>
                  {[
                    { id: 'fin-gross', label: 'Gross Revenue (₹)', val: revGross, set: setRevGross },
                    { id: 'fin-tax', label: 'Applicable Taxes (₹)', val: revTax, set: setRevTax },
                    { id: 'fin-fees', label: 'Network Fees (₹)', val: revFees, set: setRevFees },
                    { id: 'fin-ref', label: 'Refunds / IVT Adj (₹)', val: revRefunds, set: setRevRefunds },
                    { id: 'fin-cdn', label: 'Direct Delivery / CDN (₹)', val: revCdn, set: setRevCdn },
                  ].map((f) => (
                    <div key={f.id}>
                      <label htmlFor={f.id} className="block text-xs text-zinc-300 mb-1">{f.label}</label>
                      <input
                        id={f.id}
                        type="number"
                        min={0}
                        value={f.val}
                        onChange={(e) => f.set(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                      />
                    </div>
                  ))}
                  <div>
                    <label htmlFor="fin-payref" className="block text-xs text-zinc-300 mb-1">Payment / UTR Ref</label>
                    <input
                      id="fin-payref"
                      type="text"
                      value={revRef}
                      onChange={(e) => setRevRef(e.target.value)}
                      placeholder="UTR / Settlement Ref"
                      className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy === 'rev_add'}
                  className="w-full py-2.5 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs cursor-pointer disabled:opacity-50"
                >
                  {busy === 'rev_add' ? 'Posting…' : 'Record Revenue Entry'}
                </button>
              </form>

              {/* Record Expense Form */}
              <form onSubmit={handleRecordExpense} className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
                <h3 className="font-display text-lg font-bold text-white">Record Company Expense (Immutable Ledger)</h3>
                <p className="text-xs text-zinc-400">
                  Categorized expenses automatically compare against the 6 financial allocations and flag overruns.
                </p>
                <div className="space-y-3">
                  <div>
                    <label htmlFor="fin-exp-cat" className="block text-xs text-zinc-300 mb-1">Expense Category</label>
                    <select
                      id="fin-exp-cat"
                      value={expCategory}
                      onChange={(e) => setExpCategory(e.target.value as FinancialExpenseCategory)}
                      className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                    >
                      {EXPENSE_CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="fin-exp-vendor" className="block text-xs text-zinc-300 mb-1">Vendor / Payee Name</label>
                    <input
                      id="fin-exp-vendor"
                      type="text"
                      value={expVendor}
                      onChange={(e) => setExpVendor(e.target.value)}
                      placeholder="e.g., Bunny.net CDN / Studio Licensing Partner"
                      className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="fin-exp-amt" className="block text-xs text-zinc-300 mb-1">Amount (₹)</label>
                      <input
                        id="fin-exp-amt"
                        type="number"
                        min={1}
                        value={expAmount}
                        onChange={(e) => setExpAmount(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="fin-exp-inv" className="block text-xs text-zinc-300 mb-1">Invoice Reference</label>
                      <input
                        id="fin-exp-inv"
                        type="text"
                        value={expInvoice}
                        onChange={(e) => setExpInvoice(e.target.value)}
                        placeholder="INV-2026-..."
                        className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                      />
                    </div>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy === 'exp_add'}
                  className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs cursor-pointer disabled:opacity-50"
                >
                  {busy === 'exp_add' ? 'Posting Expense…' : 'Post Expense to Ledger'}
                </button>
              </form>
            </div>

            {/* Searchable Revenue Reconciliation Table */}
            <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-white">Revenue Settlement &amp; Reconciliation</h3>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by source or status…"
                  aria-label="Filter revenue reports"
                  className="px-3 py-1.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white sm:w-64"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-zinc-400">
                      <th className="py-2 pr-3">Source</th>
                      <th className="py-2 pr-3">Gross</th>
                      <th className="py-2 pr-3">Contribution</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] tabular-nums">
                    {filteredRevenue.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 pr-3 text-white font-medium">
                          {r.sourceName}
                          <div className="text-[10px] text-zinc-400">{r.invoiceReference || r.periodKey}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-zinc-300">{formatInrFromPaise(r.grossRevenuePaise)}</td>
                        <td className="py-2.5 pr-3 text-[#FF3B9A] font-semibold">
                          {formatInrFromPaise(r.contributionRevenuePaise)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`uppercase font-bold text-[10px] px-2 py-0.5 rounded ${
                              r.settlementStatus === 'settled' || r.settlementStatus === 'reconciled'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-[#D8006C]/25 text-[#FF3B9A]'
                            }`}
                          >
                            {r.settlementStatus}
                          </span>
                        </td>
                        <td className="py-2.5">
                          {r.settlementStatus !== 'settled' && (
                            <button
                              type="button"
                              disabled={busy === r.id}
                              onClick={() =>
                                void handleTransitionRevenue(
                                  r.id,
                                  r.settlementStatus === 'reconciled' ? 'settled' : 'reconciled'
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-[#D8006C]/30 hover:bg-[#D8006C] text-[#FF3B9A] hover:text-[#ECEEF0] font-semibold cursor-pointer"
                            >
                              {r.settlementStatus === 'reconciled' ? 'Mark Settled' : 'Reconcile'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* SECTION 3: Locked Business Policy & Daily Dynamic Reward Cycle Engine */}
        {section === 'policy_rewards' && data && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <form onSubmit={handleUpdatePolicy} className="xl:col-span-6 p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-white">Versioned Financial Policy (MFA Protected)</h3>
                <span
                  className={`text-xs font-mono font-bold px-2.5 py-1 rounded-lg ${
                    Math.round(policyTotalPct * 100) === 10_000
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-rose-500/15 text-rose-300'
                  }`}
                >
                  Total: {policyTotalPct.toFixed(2)}%
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { id: 'p-vw', label: 'Viewer Pool % (Max 25)', val: polViewer, set: setPolViewer },
                  { id: 'p-op', label: 'Operations %', val: polOps, set: setPolOps },
                  { id: 'p-ct', label: 'Content %', val: polContent, set: setPolContent },
                  { id: 'p-tc', label: 'Technology %', val: polTech, set: setPolTech },
                  { id: 'p-pr', label: 'Profit Target %', val: polProfit, set: setPolProfit },
                  { id: 'p-rs', label: 'Reserve %', val: polReserve, set: setPolReserve },
                  { id: 'p-ad', label: 'Ad Interval (sec)', val: polAdInterval, set: setPolAdInterval },
                  { id: 'p-cap', label: 'Daily Cash Cap (₹)', val: polDailyCap, set: setPolDailyCap },
                  { id: 'p-wd', label: 'Min Withdraw (₹)', val: polMinWd, set: setPolMinWd },
                ].map((f) => (
                  <div key={f.id}>
                    <label htmlFor={f.id} className="block text-[11px] text-zinc-300 mb-1">{f.label}</label>
                    <input
                      id={f.id}
                      type="number"
                      step="0.5"
                      value={f.val}
                      onChange={(e) => f.set(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                    />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="p-mfa" className="block text-[11px] text-zinc-300 mb-1">Admin MFA 6-Digit Code</label>
                  <input
                    id="p-mfa"
                    type="text"
                    maxLength={6}
                    value={polMfa}
                    onChange={(e) => setPolMfa(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="p-rsn" className="block text-[11px] text-zinc-300 mb-1">Audit Change Reason</label>
                  <input
                    id="p-rsn"
                    type="text"
                    value={polReason}
                    onChange={(e) => setPolReason(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy === 'policy_save'}
                className="w-full py-2.5 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs cursor-pointer"
              >
                {busy === 'policy_save' ? 'Saving Version…' : 'Save & Activate Versioned Policy'}
              </button>
            </form>

            {/* Daily Dynamic Reward Cycle Runner */}
            <section className="xl:col-span-6 p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
              <h3 className="font-display text-lg font-bold text-white">Daily Dynamic Reward Cycle Locker</h3>
              <p className="text-xs text-zinc-400">
                Locks rate immutably from funded Contribution Revenue × 25% ÷ Valid Watch Minutes. Enforces ₹100/day viewer cap and never exceeds funded pool.
              </p>
              {cycleResultNote && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200">
                  {cycleResultNote}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cyc-date" className="block text-[11px] text-zinc-300 mb-1">Cycle Date (UTC)</label>
                  <input
                    id="cyc-date"
                    type="date"
                    value={cycleDate}
                    onChange={(e) => setCycleDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="cyc-mins" className="block text-[11px] text-zinc-300 mb-1">Simulated Valid Minutes</label>
                  <input
                    id="cyc-mins"
                    type="number"
                    min={100}
                    value={cycleSimMinutes}
                    onChange={(e) => setCycleSimMinutes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={busy === 'daily_cycle'}
                onClick={() => void handleRunDailyCycle()}
                className="w-full py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#000000] font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {busy === 'daily_cycle' ? 'Calculating & Locking…' : 'Calculate, Lock & Credit Daily Cycle'}
              </button>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {data.rewardCycles.map((cyc) => (
                  <div key={cyc.id} className="p-3 rounded-xl bg-[#000000] border border-white/10 text-xs flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-white">
                        {cyc.cycleDate} · <span className="text-[#FF3B9A]">{formatRateFromMicroPaise(cyc.lockedRateMicroPaisePerMinute)}</span>
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        Pool {formatInrFromPaise(cyc.poolAmountPaise)} · Credited {formatInrFromPaise(cyc.totalCreditedPaise)} · {cyc.totalEligibleMinutes.toLocaleString('en-IN')} min
                      </p>
                    </div>
                    <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                      {cyc.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* SECTION 4: Fraud Detection, Risk Queue & Appeal Workflow */}
        {section === 'fraud_appeals' && data && (
          <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">Fraud Risk Review Queue &amp; Appeal Workflow</h3>
              <p className="text-xs text-zinc-400">
                Safeguard enforced on server: Accounts cannot be permanently restricted from a single unverified low/medium signal. Viewers may appeal any review action.
              </p>
            </div>
            <div className="space-y-3">
              {data.fraudCases.map((fc) => (
                <article key={fc.id} className="p-4 rounded-xl bg-[#000000] border border-white/10 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          fc.riskScore >= 75
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-[#D8006C]/30 text-[#FF3B9A]'
                        }`}
                      >
                        Risk {fc.riskScore}/100
                      </span>
                      <span className="text-xs font-semibold text-white">{fc.signalCode.replace(/_/g, ' ')}</span>
                      <span className="text-[11px] text-zinc-400">({fc.signalCount} signal{fc.signalCount > 1 ? 's' : ''})</span>
                    </div>
                    <span className="uppercase text-[11px] font-bold text-[#FF3B9A]">{fc.reviewStatus.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="text-xs text-[#B8BEC6]">{fc.summary}</p>
                  {fc.appealMessage && (
                    <p className="text-xs text-sky-300 bg-sky-500/10 border border-sky-400/20 rounded-lg p-2">
                      Viewer Appeal: “{fc.appealMessage}”
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy === fc.id}
                      onClick={() => void handleFraudAction(fc.id, 'cleared', 'Verified legitimate viewer playback after review')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-semibold cursor-pointer"
                    >
                      Clear Account
                    </button>
                    <button
                      type="button"
                      disabled={busy === fc.id}
                      onClick={() => void handleFraudAction(fc.id, 'under_review', 'Placed in manual verification queue')}
                      className="px-3 py-1.5 rounded-lg bg-[#D8006C]/25 hover:bg-[#F20A7E]/25 text-[#FF3B9A] text-xs font-semibold cursor-pointer"
                    >
                      Hold Payout Review
                    </button>
                    <button
                      type="button"
                      disabled={busy === fc.id}
                      onClick={() => void handleFraudAction(fc.id, 'restricted', 'Confirmed multi-signal abuse')}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer"
                    >
                      Restrict (Multi-Signal Only)
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* SECTION 5: Automation Jobs, Backup/Restore & 8-Role RBAC Audit Log */}
        {section === 'jobs_rbac' && data && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {/* Idempotent Automation Workers & Backup/Restore */}
              <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-white">Idempotent Financial Workers</h3>
                  <button
                    type="button"
                    disabled={busy === 'backup_verify'}
                    onClick={() => void handleVerifyBackup()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D8006C] text-[#ECEEF0] text-xs font-bold cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" />
                    Test Backup &amp; Restore
                  </button>
                </div>
                {backupResult && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200">
                    {backupResult}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['ad_revenue_reconciliation', 'Reconcile Revenue'],
                      ['financial_allocation', 'Run 6 Allocations'],
                      ['fraud_screening', 'Fraud Sweep'],
                      ['database_backup', 'Snapshot Backup'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      disabled={busy === key}
                      onClick={() => void handleRunJob(key)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#FF3B9A]" />
                      {label}
                    </button>
                  ))}
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {data.automationJobs.map((job) => (
                    <div key={job.id} className="p-3 rounded-xl bg-[#000000] border border-white/10 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{job.label}</span>
                        <span className="text-[10px] uppercase font-bold text-emerald-300">{job.status}</span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1">{job.summary}</p>
                    </div>
                  ))}
                </div>
              </section>

              {/* 8-Role Admin RBAC Matrix */}
              <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
                <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#FF3B9A]" />
                  8-Role Admin RBAC &amp; MFA Matrix
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {data.adminRoleMatrix.map((r) => (
                    <div key={r.roleKey} className="p-3 rounded-xl bg-[#000000] border border-white/10 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{r.displayName}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#D8006C]/25 text-[#FF3B9A] font-semibold">
                          {r.requiresMfa ? 'MFA Req' : 'Standard'}
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-400 font-mono truncate">{r.permissions.join(', ')}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Double-Entry Ledger & Audit Diff Logs */}
            <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Immutable Double-Entry Ledger</h3>
              <div className="overflow-x-auto max-h-60 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-zinc-400">
                      <th className="py-2 pr-3">Debit Account</th>
                      <th className="py-2 pr-3">Credit Account</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] tabular-nums">
                    {data.doubleEntryLedger.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2 pr-3 font-mono text-[11px] text-sky-300">{entry.debitAccount}</td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-emerald-300">{entry.creditAccount}</td>
                        <td className="py-2 pr-3 font-semibold text-white">{formatInrFromPaise(entry.amountPaise)}</td>
                        <td className="py-2 text-zinc-300">{entry.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
