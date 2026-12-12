import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  Megaphone,
  Send,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import type {
  AdminAnalyticsReport,
  PlatformNotificationType,
  ReportExportFormat,
  ReportPeriodType,
} from '../../shared/contracts';
import {
  formatInrFromPaise,
  formatRateFromMicroPaise,
  platformApiService,
} from '../services/platformApiService';

interface AdminAnalyticsReportsTabProps {
  onToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const PERIOD_OPTIONS: Array<{ id: ReportPeriodType; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'financial_year', label: 'Financial Year' },
  { id: 'custom', label: 'Custom Range' },
];

export function AdminAnalyticsReportsTab({ onToast }: AdminAnalyticsReportsTabProps) {
  const [period, setPeriod] = useState<ReportPeriodType>('monthly');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setUTCDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<AdminAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<ReportExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Admin Broadcast Notification Composer
  const [notifType, setNotifType] = useState<
    Extract<
      PlatformNotificationType,
      'new_content' | 'new_episode' | 'policy_changes' | 'account_verification'
    >
  >('new_content');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifActionUrl, setNotifActionUrl] = useState('/movies');
  const [sendingNotif, setSendingNotif] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await platformApiService.getAdminAnalyticsReport({
        period,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
      });
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate analytics report.');
    } finally {
      setLoading(false);
    }
  }, [period, startDate, endDate]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleExport = async (format: ReportExportFormat) => {
    setExporting(format);
    setError(null);
    try {
      await platformApiService.downloadAdminReport({
        period,
        format,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
      });
      onToast(`Downloaded ${format.toUpperCase()} report for ${period.replace('_', ' ')}`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report export failed.');
    } finally {
      setExporting(null);
    }
  };

  const handleBroadcastSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMessage.trim()) {
      setError('Notification title and message are required.');
      return;
    }
    setSendingNotif(true);
    setError(null);
    try {
      await platformApiService.broadcastAdminNotification({
        type: notifType,
        title: notifTitle.trim(),
        message: notifMessage.trim(),
        actionUrl: notifActionUrl.trim() || undefined,
      });
      setNotifTitle('');
      setNotifMessage('');
      onToast('Platform notification published to viewers', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send notification.');
    } finally {
      setSendingNotif(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Period Selector & Multi-Format Export Toolbar */}
      <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#FF3B9A]" />
              <h2 className="font-display text-lg font-bold text-white">
                Executive Analytics &amp; Date-Range Reporting
              </h2>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              {report ? `${report.dateRange.label} · ${report.dataModeLabel}` : 'Select reporting period'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('csv')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#FF3B9A]" />
              {exporting === 'csv' ? 'Exporting…' : 'Export CSV'}
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('excel_csv')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              {exporting === 'excel_csv' ? 'Exporting…' : 'Excel CSV'}
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('pdf')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#D8006C] text-[#ECEEF0] hover:bg-[#F20A7E] text-xs font-bold cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              {exporting === 'pdf' ? 'Building PDF…' : 'Export PDF Report'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                period === opt.id
                  ? 'bg-[#D8006C] text-[#ECEEF0]'
                  : 'bg-[#000000] text-[#B8BEC6] border border-white/10 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}

          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 ml-1">
              <label className="text-xs text-zinc-400 flex items-center gap-1.5">
                From
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                />
              </label>
              <label className="text-xs text-zinc-400 flex items-center gap-1.5">
                To
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                />
              </label>
              <button
                type="button"
                onClick={() => void loadReport()}
                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
              >
                Apply Range
              </button>
            </div>
          )}
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-zinc-400">Generating analytics report…</p>
      ) : (
        report && (
          <>
            {/* Strict 3-System Financial Separation Notice */}
            <div className="p-4 rounded-xl bg-[#D8006C]/20 border border-[#D8006C]/75 text-xs text-[#B8BEC6]">
              <strong className="text-white">Financial Ledger Separation Verified:</strong>{' '}
              {report.financialSeparationNotice}
            </div>

            {/* Audience, Watch Time & Fraud Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <article className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#FF3B9A]">
                  <Users className="w-4 h-4" />
                  User Growth &amp; Active Users
                </div>
                <p className="font-display text-2xl font-bold text-white tabular-nums">
                  {report.userGrowth.totalRegisteredViewers.toLocaleString('en-IN')}
                </p>
                <p className="text-xs text-zinc-400 tabular-nums">
                  DAU: {report.activeUsers.dailyActiveUsers} · MAU: {report.activeUsers.monthlyActiveUsers} · KYC
                  Verified: {report.userGrowth.verifiedKycUsers}
                </p>
              </article>

              <article className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#FF3B9A]">
                  <BarChart3 className="w-4 h-4" />
                  Watch Time &amp; Content
                </div>
                <p className="font-display text-2xl font-bold text-white tabular-nums">
                  {report.watchTime.verifiedWatchMinutesInPeriod.toLocaleString('en-IN')} min
                </p>
                <p className="text-xs text-zinc-400 tabular-nums">
                  Published items: {report.contentPerformance.totalPublishedItems} · Excluded:{' '}
                  {report.watchTime.rejectedWatchSecondsInPeriod}s
                </p>
              </article>

              <article className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <Megaphone className="w-4 h-4" />
                  Campaign Performance
                </div>
                <p className="font-display text-2xl font-bold text-white tabular-nums">
                  {report.campaignPerformance.totalImpressionsDelivered.toLocaleString('en-IN')}
                </p>
                <p className="text-xs text-zinc-400 tabular-nums">
                  Active: {report.campaignPerformance.activeCampaigns}/{report.campaignPerformance.totalCampaigns}{' '}
                  · Completed Views: {report.campaignPerformance.totalCompletedViews.toLocaleString('en-IN')}
                </p>
              </article>

              <article className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#FF3B9A]">
                  <ShieldAlert className="w-4 h-4" />
                  Fraud Alerts ({report.dateRange.period})
                </div>
                <p className="font-display text-2xl font-bold text-white tabular-nums">
                  {report.fraudAlerts.totalInPeriod}
                </p>
                <p className="text-xs text-zinc-400 tabular-nums">
                  Open: {report.fraudAlerts.openCount} · High Severity: {report.fraudAlerts.highSeverityCount}
                </p>
              </article>
            </div>

            {/* 3 Strictly Separated Financial Systems */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Pillar 1: Viewer Reward Ledger */}
              <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-[#D8006C]/75 space-y-3">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#FF3B9A]" />
                  <h3 className="font-display text-base font-bold text-white">
                    Pillar 1: Viewer Reward Liability
                  </h3>
                </div>
                <dl className="space-y-2 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Latest Monthly Rate</dt>
                    <dd className="font-semibold text-[#FF3B9A]">
                      {formatRateFromMicroPaise(report.monthlyRewardRate.rateMicroPaisePerMinute)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Approved Pool</dt>
                    <dd className="text-white font-semibold">
                      {formatInrFromPaise(report.rewardLiability.approvedRewardPoolPaise)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Outstanding Wallet Liability</dt>
                    <dd className="text-white font-semibold">
                      {formatInrFromPaise(report.rewardLiability.totalOutstandingLiabilityPaise)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Withdrawals (Pending / Paid)</dt>
                    <dd className="text-[#B8BEC6]">
                      {formatInrFromPaise(report.withdrawalStatistics.pendingAmountPaise)} /{' '}
                      {formatInrFromPaise(report.withdrawalStatistics.paidAmountPaise)}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Pillar 2: Advertiser Accounting */}
              <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-emerald-500/25 space-y-3">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-emerald-400" />
                  <h3 className="font-display text-base font-bold text-white">
                    Pillar 2: Advertiser Accounting
                  </h3>
                </div>
                <dl className="space-y-2 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Billed Ad Revenue</dt>
                    <dd className="text-white font-semibold">
                      {formatInrFromPaise(report.advertisingRevenue.billedAdRevenuePaise)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Collected Net Ad Revenue</dt>
                    <dd className="text-emerald-400 font-semibold">
                      {formatInrFromPaise(report.advertisingRevenue.collectedNetAdRevenuePaise)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">GST Collected (18%)</dt>
                    <dd className="text-[#B8BEC6]">
                      {formatInrFromPaise(report.advertisingRevenue.gstCollectedPaise)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Invoices (Paid / Open)</dt>
                    <dd className="text-[#B8BEC6]">
                      {report.advertisingRevenue.paidInvoicesCount} /{' '}
                      {report.advertisingRevenue.outstandingInvoicesCount}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Pillar 3: Strategic Partner & Equity Register */}
              <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-[#D8006C]/70 space-y-3">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#FF3B9A]" />
                  <h3 className="font-display text-base font-bold text-white">
                    Pillar 3: Partner &amp; Equity Register
                  </h3>
                </div>
                <dl className="space-y-2 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Ad Services Line</dt>
                    <dd className="text-white font-semibold">
                      {formatInrFromPaise(report.partnerActivity.adServicesContributionPaise)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Proposed Equity Subscriptions</dt>
                    <dd className="text-[#FF3B9A] font-semibold">
                      {formatInrFromPaise(report.partnerActivity.proposedEquitySubscriptionPaise)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Reserved % / 25% Cap</dt>
                    <dd className="text-[#B8BEC6]">
                      {(report.partnerActivity.reservedEquityPercentBps / 100).toFixed(2)}% / 25.00%
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">ROC Allotted / Pending</dt>
                    <dd className="text-[#B8BEC6]">
                      {report.partnerActivity.formallyAllottedCount} /{' '}
                      {report.partnerActivity.pendingLegalOrBoardCount}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            {/* Content Performance + Admin Notification Broadcast */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-6 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
                <h3 className="font-display text-lg font-bold text-white">Top Content Performance</h3>
                {report.contentPerformance.topContent.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-zinc-400">
                          <th className="py-2 pr-3">Title</th>
                          <th className="py-2 pr-3">Type</th>
                          <th className="py-2 pr-3">Sessions</th>
                          <th className="py-2">Verified Min</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06] tabular-nums">
                        {report.contentPerformance.topContent.map((item) => (
                          <tr key={item.contentId}>
                            <td className="py-2 pr-3 font-medium text-white">{item.title}</td>
                            <td className="py-2 pr-3 capitalize text-[#B8BEC6]">{item.contentType}</td>
                            <td className="py-2 pr-3 text-[#B8BEC6]">{item.sessions}</td>
                            <td className="py-2 text-[#FF3B9A] font-semibold">{item.verifiedWatchMinutes}m</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-zinc-400">
                    No playback sessions recorded in the selected date period.
                  </p>
                )}
              </section>

              <section className="lg:col-span-6 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#FF3B9A]" />
                  <h3 className="font-display text-lg font-bold text-white">
                    Broadcast Platform Announcement
                  </h3>
                </div>
                <p className="text-xs text-zinc-400">
                  Publish content, episode, policy, or verification updates. Reward credit and payout
                  completion notifications are strictly automated and require verified ledger/provider
                  confirmation.
                </p>

                <form onSubmit={handleBroadcastSubmit} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="bc-type" className="block text-xs text-zinc-300 mb-1">
                        Category
                      </label>
                      <select
                        id="bc-type"
                        value={notifType}
                        onChange={(e) =>
                          setNotifType(
                            e.target.value as Extract<
                              PlatformNotificationType,
                              'new_content' | 'new_episode' | 'policy_changes' | 'account_verification'
                            >
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
                      >
                        <option value="new_content">New Content</option>
                        <option value="new_episode">New Episode</option>
                        <option value="policy_changes">Policy Changes</option>
                        <option value="account_verification">Account Verification</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="bc-url" className="block text-xs text-zinc-300 mb-1">
                        Destination Path
                      </label>
                      <input
                        id="bc-url"
                        type="text"
                        value={notifActionUrl}
                        onChange={(e) => setNotifActionUrl(e.target.value)}
                        placeholder="/movies"
                        className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="bc-title" className="block text-xs text-zinc-300 mb-1">
                      Notification Title
                    </label>
                    <input
                      id="bc-title"
                      type="text"
                      value={notifTitle}
                      onChange={(e) => setNotifTitle(e.target.value)}
                      placeholder="New MATINIXX Original Premiere"
                      className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="bc-msg" className="block text-xs text-zinc-300 mb-1">
                      Message
                    </label>
                    <textarea
                      id="bc-msg"
                      rows={2}
                      value={notifMessage}
                      onChange={(e) => setNotifMessage(e.target.value)}
                      placeholder="Clear, accurate announcement for viewers..."
                      className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sendingNotif}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-xs hover:bg-[#F20A7E] cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sendingNotif ? 'Sending…' : 'Send Verified Notification'}
                  </button>
                </form>
              </section>
            </div>
          </>
        )
      )}
    </div>
  );
}
