import type {
  AdminAnalyticsReport,
  ReportDateRange,
  ReportPeriodType,
  ViewerAnalyticsSnapshot,
} from '../../shared/contracts';
import { getFirestoreAdmin } from '../config/firebaseAdmin';
import { AppHttpError } from '../types/express';
import { catalogRepository } from './catalogRepository';
import { getMonthKey, playbackTrackingService } from './playbackTrackingService';
import { platformModulesService } from './platformModulesService';
import {
  calculateViewerRewardPaise,
  formatMicroPaiseRateToInr,
  formatPaiseToInr,
  rewardEngineService,
} from './rewardEngineService';
import { walletLedgerService } from './walletLedgerService';

const ALLOWED_PERIODS: ReadonlySet<ReportPeriodType> = new Set([
  'daily',
  'weekly',
  'monthly',
  'financial_year',
  'custom',
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function toIsoDateUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Pure deterministic date range resolver for Daily, Weekly, Monthly, Indian Financial Year (Apr 1 - Mar 31), and Custom ranges.
 */
export function resolveReportDateRange(input: {
  period: ReportPeriodType;
  startDate?: string;
  endDate?: string;
  now?: Date;
}): ReportDateRange {
  if (!ALLOWED_PERIODS.has(input.period)) {
    throw new AppHttpError(
      400,
      'VALIDATION_ERROR',
      'Invalid report period. Supported: daily, weekly, monthly, financial_year, custom.'
    );
  }

  const now = input.now ?? new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth(); // 0-indexed
  const d = now.getUTCDate();

  if (input.period === 'daily') {
    const today = toIsoDateUtc(new Date(Date.UTC(y, m, d)));
    return {
      period: 'daily',
      label: `Daily (${today})`,
      startDate: today,
      endDate: today,
    };
  }

  if (input.period === 'weekly') {
    const end = new Date(Date.UTC(y, m, d));
    const start = new Date(Date.UTC(y, m, d - 6));
    const startStr = toIsoDateUtc(start);
    const endStr = toIsoDateUtc(end);
    return {
      period: 'weekly',
      label: `Last 7 Days (${startStr} to ${endStr})`,
      startDate: startStr,
      endDate: endStr,
    };
  }

  if (input.period === 'monthly') {
    const start = new Date(Date.UTC(y, m, 1));
    const end = new Date(Date.UTC(y, m + 1, 0));
    const startStr = toIsoDateUtc(start);
    const endStr = toIsoDateUtc(end);
    return {
      period: 'monthly',
      label: `Monthly (${y}-${String(m + 1).padStart(2, '0')})`,
      startDate: startStr,
      endDate: endStr,
    };
  }

  if (input.period === 'financial_year') {
    // Indian Financial Year: April 1 to March 31
    const fyStartYear = m >= 3 ? y : y - 1;
    const fyEndYear = fyStartYear + 1;
    const startStr = `${fyStartYear}-04-01`;
    const endStr = `${fyEndYear}-03-31`;
    return {
      period: 'financial_year',
      label: `FY ${fyStartYear}-${String(fyEndYear).slice(2)} (${startStr} to ${endStr})`,
      startDate: startStr,
      endDate: endStr,
    };
  }

  // Custom date range validation
  const startRaw = (input.startDate || '').trim();
  const endRaw = (input.endDate || '').trim();
  if (!ISO_DATE_RE.test(startRaw) || !ISO_DATE_RE.test(endRaw)) {
    throw new AppHttpError(
      400,
      'VALIDATION_ERROR',
      'Custom report period requires valid startDate and endDate in YYYY-MM-DD format.'
    );
  }
  const startMs = Date.parse(`${startRaw}T00:00:00.000Z`);
  const endMs = Date.parse(`${endRaw}T23:59:59.999Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > endMs) {
    throw new AppHttpError(
      400,
      'VALIDATION_ERROR',
      'Custom report startDate must be on or before endDate.'
    );
  }

  return {
    period: 'custom',
    label: `Custom (${startRaw} to ${endRaw})`,
    startDate: startRaw,
    endDate: endRaw,
  };
}

function isWithinDateRange(isoTimestamp: string | undefined, range: ReportDateRange): boolean {
  if (!isoTimestamp) return false;
  const datePart = isoTimestamp.slice(0, 10);
  return datePart >= range.startDate && datePart <= range.endDate;
}

/**
 * Neutralizes spreadsheet formula injection characters (=, +, -, @, tab, CR) and quotes CSV cells safely.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/**
 * Generates CSV or Excel-compatible CSV (with UTF-8 BOM \uFEFF) from an AdminAnalyticsReport,
 * keeping the 3 financial systems strictly separated into distinct sections.
 */
export function exportAdminReportCsv(
  report: AdminAnalyticsReport,
  options: { excelCompatible?: boolean } = {}
): string {
  const rows: Array<[string, string, string, string]> = [
    ['Section', 'Metric', 'Value', 'Notes'],
    ['Report Metadata', 'Period', report.dateRange.label, `${report.dateRange.startDate} to ${report.dateRange.endDate}`],
    ['Report Metadata', 'Generated At', report.generatedAt, report.dataModeLabel],
    ['User Growth', 'Total Registered Viewers', String(report.userGrowth.totalRegisteredViewers), 'Platform accounts'],
    ['User Growth', 'New Users In Period', String(report.userGrowth.newUsersInPeriod), report.dateRange.period],
    ['User Growth', 'Verified KYC Users', String(report.userGrowth.verifiedKycUsers), 'Eligible for cash withdrawals'],
    ['Active Users', 'Daily Active Users (DAU)', String(report.activeUsers.dailyActiveUsers), 'Active watch sessions'],
    ['Active Users', 'Monthly Active Users (MAU)', String(report.activeUsers.monthlyActiveUsers), 'Monthly audience'],
    ['Active Users', 'Watch Sessions In Period', String(report.activeUsers.sessionsInPeriod), 'Server-tracked sessions'],
    ['Content & Watch Time', 'Published Catalogue Items', String(report.contentPerformance.totalPublishedItems), 'Movies + Series'],
    ['Content & Watch Time', 'Verified Watch Minutes (Period)', String(report.watchTime.verifiedWatchMinutesInPeriod), 'Excludes pause/buffer/seek/background'],
    ['Content & Watch Time', 'Rejected Watch Seconds (Period)', String(report.watchTime.rejectedWatchSecondsInPeriod), 'Anti-abuse exclusions'],
    ['[PILLAR 1] Viewer Reward Ledger', 'Approved Reward Pool (INR)', formatPaiseToInr(report.rewardLiability.approvedRewardPoolPaise), 'Capped <= 25% of collected net ad revenue'],
    ['[PILLAR 1] Viewer Reward Ledger', 'Total Rewards Distributed (INR)', formatPaiseToInr(report.rewardLiability.totalDistributedRewardsPaise), 'Posted to viewer reward ledger'],
    ['[PILLAR 1] Viewer Reward Ledger', 'Available Wallet Liability (INR)', formatPaiseToInr(report.rewardLiability.availableWalletLiabilityPaise), 'Unwithdrawn viewer balances'],
    ['[PILLAR 1] Viewer Reward Ledger', 'Reserved Withdrawal Liability (INR)', formatPaiseToInr(report.rewardLiability.reservedWithdrawalLiabilityPaise), 'Locked for pending/processing payouts'],
    ['[PILLAR 1] Viewer Reward Ledger', 'Monthly Reward Rate', formatMicroPaiseRateToInr(report.monthlyRewardRate.rateMicroPaisePerMinute), report.monthlyRewardRate.latestMonthKey || 'None'],
    ['[PILLAR 1] Withdrawal Stats', 'Withdrawal Requests (Period)', String(report.withdrawalStatistics.totalRequests), `Mode: ${report.withdrawalStatistics.payoutMode}`],
    ['[PILLAR 1] Withdrawal Stats', 'Paid Withdrawals (INR)', formatPaiseToInr(report.withdrawalStatistics.paidAmountPaise), `${report.withdrawalStatistics.paidCount} paid`],
    ['[PILLAR 1] Withdrawal Stats', 'Pending Withdrawals (INR)', formatPaiseToInr(report.withdrawalStatistics.pendingAmountPaise), `${report.withdrawalStatistics.pendingCount} pending, ${report.withdrawalStatistics.processingCount} processing`],
    ['[PILLAR 2] Advertiser Accounting', 'Billed Ad Revenue (INR)', formatPaiseToInr(report.advertisingRevenue.billedAdRevenuePaise), 'Separated from equity & viewer ledger'],
    ['[PILLAR 2] Advertiser Accounting', 'Collected Net Ad Revenue (INR)', formatPaiseToInr(report.advertisingRevenue.collectedNetAdRevenuePaise), `${report.advertisingRevenue.paidInvoicesCount} paid invoices`],
    ['[PILLAR 2] Advertiser Accounting', 'GST Collected (INR)', formatPaiseToInr(report.advertisingRevenue.gstCollectedPaise), '18% GST'],
    ['[PILLAR 2] Campaigns', 'Active / Total Campaigns', `${report.campaignPerformance.activeCampaigns} / ${report.campaignPerformance.totalCampaigns}`, `${report.campaignPerformance.totalImpressionsDelivered} impressions`],
    ['[PILLAR 3] Equity & Partner Register', 'Strategic Partners', String(report.partnerActivity.totalPartners), 'Strictly separated from ad ledger'],
    ['[PILLAR 3] Equity & Partner Register', 'Ad Services Contributions (INR)', formatPaiseToInr(report.partnerActivity.adServicesContributionPaise), 'Commercial ad line'],
    ['[PILLAR 3] Equity & Partner Register', 'Proposed Equity Subscriptions (INR)', formatPaiseToInr(report.partnerActivity.proposedEquitySubscriptionPaise), `${(report.partnerActivity.reservedEquityPercentBps / 100).toFixed(2)}% of 25.00% reserve cap`],
    ['Fraud & Trust', 'Fraud Alerts In Period', String(report.fraudAlerts.totalInPeriod), `${report.fraudAlerts.openCount} open, ${report.fraudAlerts.highSeverityCount} high severity`],
  ];

  const csvBody = rows.map((row) => row.map(sanitizeCsvCell).join(',')).join('\r\n');
  return options.excelCompatible ? `\uFEFF${csvBody}` : csvBody;
}

/**
 * Pure, dependency-free minimal valid PDF-1.4 document builder for clean downloadable PDF reports.
 * Uses ASCII-safe INR notation ("INR ") so standard Helvetica Type1 PDF font renders reliably across all viewers.
 */
function escapePdfText(input: string): string {
  const ascii = input
    .replace(/₹/g, 'INR ')
    .replace(/[^\x20-\x7E]/g, ' ');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export function exportAdminReportPdfBuffer(report: AdminAnalyticsReport): Buffer {
  const lines: string[] = [
    'MATINIXX OTT PLATFORM - EXECUTIVE ANALYTICS & FINANCIAL REPORT',
    `Report Period: ${report.dateRange.label}`,
    `Generated UTC: ${report.generatedAt}`,
    `Data Mode: ${report.dataModeLabel}`,
    '--------------------------------------------------------------------------',
    '1. AUDIENCE, WATCH TIME & CONTENT PERFORMANCE',
    `   Total Registered Viewers: ${report.userGrowth.totalRegisteredViewers} | New In Period: ${report.userGrowth.newUsersInPeriod} | KYC Verified: ${report.userGrowth.verifiedKycUsers}`,
    `   DAU: ${report.activeUsers.dailyActiveUsers} | MAU: ${report.activeUsers.monthlyActiveUsers} | Sessions In Period: ${report.activeUsers.sessionsInPeriod}`,
    `   Published Items: ${report.contentPerformance.totalPublishedItems} | Verified Watch Mins (Period): ${report.watchTime.verifiedWatchMinutesInPeriod}`,
    '',
    '2. [PILLAR 1] VIEWER REWARD LEDGER (STRICTLY SEPARATED)',
    `   Latest Published Rate: ${formatMicroPaiseRateToInr(report.monthlyRewardRate.rateMicroPaisePerMinute)} (${report.monthlyRewardRate.latestMonthKey || 'None'})`,
    `   Approved Reward Pool: ${formatPaiseToInr(report.rewardLiability.approvedRewardPoolPaise)} | Distributed: ${formatPaiseToInr(report.rewardLiability.totalDistributedRewardsPaise)}`,
    `   Outstanding Wallet Liability: ${formatPaiseToInr(report.rewardLiability.totalOutstandingLiabilityPaise)} (Available: ${formatPaiseToInr(report.rewardLiability.availableWalletLiabilityPaise)})`,
    `   Withdrawals: ${report.withdrawalStatistics.totalRequests} total | Paid: ${formatPaiseToInr(report.withdrawalStatistics.paidAmountPaise)} | Pending: ${formatPaiseToInr(report.withdrawalStatistics.pendingAmountPaise)}`,
    '',
    '3. [PILLAR 2] ADVERTISER ACCOUNTING (STRICTLY SEPARATED)',
    `   Billed Ad Revenue: ${formatPaiseToInr(report.advertisingRevenue.billedAdRevenuePaise)} | Collected Net: ${formatPaiseToInr(report.advertisingRevenue.collectedNetAdRevenuePaise)}`,
    `   GST Collected: ${formatPaiseToInr(report.advertisingRevenue.gstCollectedPaise)} | Active Campaigns: ${report.campaignPerformance.activeCampaigns}/${report.campaignPerformance.totalCampaigns}`,
    `   Impressions Delivered: ${report.campaignPerformance.totalImpressionsDelivered} | Completed Views: ${report.campaignPerformance.totalCompletedViews}`,
    '',
    '4. [PILLAR 3] STRATEGIC PARTNER & EQUITY REGISTER (STRICTLY SEPARATED)',
    `   Total Partners: ${report.partnerActivity.totalPartners} | Ad Services Line: ${formatPaiseToInr(report.partnerActivity.adServicesContributionPaise)}`,
    `   Proposed Equity Subscriptions: ${formatPaiseToInr(report.partnerActivity.proposedEquitySubscriptionPaise)} (${(report.partnerActivity.reservedEquityPercentBps / 100).toFixed(2)}% / 25.00% Cap)`,
    `   Formally Allotted: ${report.partnerActivity.formallyAllottedCount} | Pending Legal/Board/ROC: ${report.partnerActivity.pendingLegalOrBoardCount}`,
    '',
    '5. FRAUD, SECURITY & COMPLIANCE',
    `   Fraud Alerts In Period: ${report.fraudAlerts.totalInPeriod} | Open: ${report.fraudAlerts.openCount} | High Severity: ${report.fraudAlerts.highSeverityCount}`,
    '   Financial Governance: Viewer Rewards, Advertiser Accounting, and Equity Register',
    '   are strictly separated. Unissued equity is marked Proposed/Reserved only.',
  ];

  const streamLines: string[] = ['BT', '/F1 10 Tf', '42 760 Td', '14 TL'];
  lines.forEach((line, idx) => {
    const escaped = escapePdfText(line);
    if (idx === 0) {
      streamLines.push(`(${escaped}) Tj`);
    } else {
      streamLines.push(`T* (${escaped}) Tj`);
    }
  });
  streamLines.push('ET');
  const contentStream = streamLines.join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream, 'utf8')} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

export const reportingService = {
  buildViewerAnalytics(userId: string): ViewerAnalyticsSnapshot {
    const monthKey = getMonthKey();
    const sessions = playbackTrackingService.listUserSessions(userId, 50);
    const monthSummary = playbackTrackingService.getUserMonthSummary(userId, monthKey);
    const latestRate = rewardEngineService.getLatestPublishedSnapshot();
    const wallet = walletLedgerService.getWallet(userId);
    const ledger = walletLedgerService.listUserLedger(userId, 100);
    const withdrawals = walletLedgerService.listUserWithdrawals(userId);

    const basisRate = latestRate?.rateMicroPaisePerMinute || 0;
    const estimatedPaise = calculateViewerRewardPaise(monthSummary.eligibleMinutes, basisRate);

    const monthlyCredits = ledger
      .filter((entry) => entry.entryType === 'monthly_reward_credit' && entry.status === 'posted')
      .map((entry) => ({
        ledgerId: entry.id,
        monthKey: entry.monthKey || 'N/A',
        amountPaise: entry.amountPaise,
        referenceId: entry.referenceId,
        createdAt: entry.createdAt,
        isSandbox: entry.isSandbox,
      }));

    const totalPublishedCreditedPaise = monthlyCredits.reduce((sum, c) => sum + c.amountPaise, 0);

    return {
      generatedAt: new Date().toISOString(),
      monthKey,
      userId,
      watchHistory: {
        totalSessions: sessions.length,
        totalVerifiedSeconds: sessions.reduce((sum, s) => sum + s.eligibleSecondsAccrued, 0),
        totalRejectedSeconds: sessions.reduce((sum, s) => sum + s.rejectedSeconds, 0),
        recentSessions: sessions.slice(0, 20),
      },
      eligibleWatchMinutes: {
        currentMonthMinutes: monthSummary.eligibleMinutes,
        currentMonthSeconds: monthSummary.eligibleSeconds,
        flaggedSessions: monthSummary.flaggedSessionCount,
      },
      currentMonthlyRewardRate: {
        monthKey: latestRate?.monthKey || null,
        rateMicroPaisePerMinute: basisRate,
        publishedAt: latestRate?.publishedAt || null,
        immutableHash: latestRate?.immutableHash || null,
      },
      estimatedReward: {
        estimatedPaise,
        basisRateMicroPaisePerMinute: basisRate,
        isEstimateOnly: true,
        disclaimer:
          'Illustrative estimate only based on the most recently published monthly rate. Actual rewards are calculated strictly after month-end from approved collected net ad revenue and are never guaranteed.',
      },
      publishedRewards: {
        totalPublishedCreditedPaise,
        monthlyCredits,
      },
      walletBalance: wallet,
      withdrawalHistory: withdrawals,
    };
  },

  buildAdminAnalyticsReport(range: ReportDateRange): AdminAnalyticsReport {
    const publishedMovies = catalogRepository.getPublishedMovies();
    const publishedSeries = catalogRepository.getPublishedSeries();
    const titleIndex = new Map<string, { title: string; contentType: string }>();
    for (const m of publishedMovies) titleIndex.set(m.id, { title: m.title, contentType: 'movie' });
    for (const s of publishedSeries) titleIndex.set(s.id, { title: s.title, contentType: 'series' });

    const allSessions = playbackTrackingService.listAllRecentSessions(500);
    const periodSessions = allSessions.filter((s) => isWithinDateRange(s.startedAt, range));
    const allWallets = walletLedgerService.listAllWallets();
    const allWithdrawals = walletLedgerService.listAllWithdrawals();
    const periodWithdrawals = allWithdrawals.filter((w) => isWithinDateRange(w.createdAt, range));
    const allInvoices = platformModulesService.listInvoices();
    const periodInvoices = allInvoices.filter((i) => isWithinDateRange(i.issuedAt, range));
    const allCampaigns = platformModulesService.listCampaigns();
    const allPartners = platformModulesService.listPartners();
    const allEquity = platformModulesService.listEquityRecords();
    const allFraud = playbackTrackingService.listFraudAlerts();
    const periodFraud = allFraud.filter((f) => isWithinDateRange(f.createdAt, range));
    const latestSnapshot = rewardEngineService.getLatestPublishedSnapshot();

    // Content performance aggregation
    const contentMap = new Map<
      string,
      { contentId: string; title: string; contentType: string; sessions: number; verifiedSeconds: number }
    >();
    for (const s of periodSessions) {
      const meta = titleIndex.get(s.contentId) || { title: s.contentId, contentType: s.contentType };
      const existing = contentMap.get(s.contentId) || {
        contentId: s.contentId,
        title: meta.title,
        contentType: meta.contentType,
        sessions: 0,
        verifiedSeconds: 0,
      };
      existing.sessions += 1;
      existing.verifiedSeconds += s.eligibleSecondsAccrued;
      contentMap.set(s.contentId, existing);
    }
    const topContent = Array.from(contentMap.values())
      .map((item) => ({
        contentId: item.contentId,
        title: item.title,
        contentType: item.contentType,
        sessions: item.sessions,
        verifiedWatchMinutes: Math.floor(item.verifiedSeconds / 60),
      }))
      .sort((a, b) => b.verifiedWatchMinutes - a.verifiedWatchMinutes || b.sessions - a.sessions)
      .slice(0, 10);

    // Fraud breakdown
    const byCategory: Record<string, number> = {};
    for (const f of periodFraud) {
      byCategory[f.category] = (byCategory[f.category] || 0) + 1;
    }

    // Pillar 2: Advertiser Accounting (strictly separated)
    const adInvoices = periodInvoices.filter((i) => i.entityType === 'advertiser');
    const billedAdRevenuePaise = adInvoices.reduce((sum, i) => sum + i.amountPaise, 0);
    const paidAdInvoices = adInvoices.filter((i) => i.status === 'paid');
    const collectedNetAdRevenuePaise =
      paidAdInvoices.reduce((sum, i) => sum + i.amountPaise, 0) +
      (latestSnapshot && isWithinDateRange(latestSnapshot.publishedAt, range)
        ? latestSnapshot.collectedNetAdRevenuePaise
        : 0);
    const gstCollectedPaise = paidAdInvoices.reduce((sum, i) => sum + i.gstPaise, 0);

    // Pillar 1: Viewer Reward Ledger Liability (strictly separated)
    const availableWalletLiabilityPaise = allWallets.reduce((sum, w) => sum + w.availableBalancePaise, 0);
    const reservedWithdrawalLiabilityPaise = allWallets.reduce(
      (sum, w) => sum + w.reservedForWithdrawalPaise,
      0
    );
    const totalDistributedRewardsPaise = allWallets.reduce(
      (sum, w) => sum + w.totalLifetimeRewardsPaise,
      latestSnapshot?.rewardPoolPaise || 0
    );

    // Withdrawals in period
    const pendingList = periodWithdrawals.filter(
      (w) => w.status === 'pending' || w.status === 'under_review'
    );
    const processingList = periodWithdrawals.filter((w) => w.status === 'processing');
    const paidList = periodWithdrawals.filter((w) => w.status === 'paid');
    const failedList = periodWithdrawals.filter(
      (w) => w.status === 'failed' || w.status === 'rejected' || w.status === 'reversed'
    );

    // Pillar 3: Strategic Partner & Equity Register (strictly separated)
    const adServicesContributionPaise = allPartners.reduce(
      (sum, p) => sum + p.advertisingServicesContributionPaise,
      0
    );
    const proposedEquitySubscriptionPaise = allPartners.reduce(
      (sum, p) => sum + p.equitySubscriptionPaise,
      0
    );
    const reservedEquityPercentBps = allPartners.reduce((sum, p) => sum + p.proposedEquityPercentBps, 0);

    const hasFirestoreAdmin = Boolean(getFirestoreAdmin());

    return {
      generatedAt: new Date().toISOString(),
      dateRange: range,
      dataModeLabel: hasFirestoreAdmin
        ? 'Live Firestore + Sandbox Financial Ledger'
        : 'Development Demo & Sandbox Financial Mode (Clearly Labelled)',
      financialSeparationNotice:
        'Three financial systems are strictly separated: (1) Viewer Reward Ledger & Payout Liability, (2) Advertiser Accounting & GST Invoices, and (3) Strategic Partner & Equity Register (Proposed/Reserved until formal ROC allotment).',
      userGrowth: {
        totalRegisteredViewers: Math.max(allWallets.length, latestSnapshot?.eligibleViewerCount || 0),
        newUsersInPeriod: allWallets.filter((w) => isWithinDateRange(w.updatedAt, range)).length,
        verifiedKycUsers: allWallets.filter((w) => w.kycStatus === 'verified').length,
      },
      activeUsers: {
        dailyActiveUsers: Math.max(new Set(periodSessions.map((s) => s.userId)).size, periodSessions.length > 0 ? 1 : 0),
        monthlyActiveUsers: Math.max(allWallets.length, latestSnapshot?.eligibleViewerCount || 0),
        sessionsInPeriod: periodSessions.length,
      },
      contentPerformance: {
        totalPublishedItems: publishedMovies.length + publishedSeries.length,
        topContent,
      },
      watchTime: {
        verifiedWatchMinutesInPeriod: Math.floor(
          periodSessions.reduce((sum, s) => sum + s.eligibleSecondsAccrued, 0) / 60
        ),
        rejectedWatchSecondsInPeriod: periodSessions.reduce((sum, s) => sum + s.rejectedSeconds, 0),
        publishedSnapshotMinutes: latestSnapshot?.totalEligibleWatchMinutes || 0,
      },
      advertisingRevenue: {
        billedAdRevenuePaise,
        collectedNetAdRevenuePaise,
        gstCollectedPaise,
        paidInvoicesCount: paidAdInvoices.length,
        outstandingInvoicesCount: adInvoices.length - paidAdInvoices.length,
      },
      rewardLiability: {
        approvedRewardPoolPaise: latestSnapshot?.rewardPoolPaise || 0,
        totalDistributedRewardsPaise,
        availableWalletLiabilityPaise,
        reservedWithdrawalLiabilityPaise,
        totalOutstandingLiabilityPaise:
          availableWalletLiabilityPaise + reservedWithdrawalLiabilityPaise,
      },
      monthlyRewardRate: {
        latestMonthKey: latestSnapshot?.monthKey || null,
        rateMicroPaisePerMinute: latestSnapshot?.rateMicroPaisePerMinute || 0,
        rewardPoolPercentBps: latestSnapshot?.rewardPoolPercentBps || 0,
        publishedAt: latestSnapshot?.publishedAt || null,
      },
      withdrawalStatistics: {
        totalRequests: periodWithdrawals.length,
        pendingCount: pendingList.length,
        processingCount: processingList.length,
        paidCount: paidList.length,
        failedOrRejectedCount: failedList.length,
        pendingAmountPaise: [...pendingList, ...processingList].reduce((sum, w) => sum + w.amountPaise, 0),
        paidAmountPaise: paidList.reduce((sum, w) => sum + w.amountPaise, 0),
        payoutMode: 'sandbox_test',
      },
      fraudAlerts: {
        totalInPeriod: periodFraud.length,
        openCount: periodFraud.filter((f) => f.status === 'open' || f.status === 'investigating').length,
        highSeverityCount: periodFraud.filter((f) => f.severity === 'high').length,
        byCategory,
      },
      campaignPerformance: {
        totalCampaigns: allCampaigns.length,
        activeCampaigns: allCampaigns.filter((c) => c.status === 'active').length,
        pendingApprovalCampaigns: allCampaigns.filter((c) => c.status === 'pending_approval').length,
        totalImpressionsDelivered: allCampaigns.reduce((sum, c) => sum + c.impressionsDelivered, 0),
        totalCompletedViews: allCampaigns.reduce((sum, c) => sum + c.completedViews, 0),
        totalBudgetPaise: allCampaigns.reduce((sum, c) => sum + c.budgetPaise, 0),
        totalSpentPaise: allCampaigns.reduce((sum, c) => sum + c.spentPaise, 0),
      },
      partnerActivity: {
        totalPartners: allPartners.length,
        adServicesContributionPaise,
        proposedEquitySubscriptionPaise,
        reservedEquityPercentBps,
        equityReserveCapBps: 2_500,
        formallyAllottedCount: allEquity.filter((e) => e.status === 'formally_allotted').length,
        pendingLegalOrBoardCount: allEquity.filter((e) => e.status !== 'formally_allotted').length,
      },
    };
  },
};
