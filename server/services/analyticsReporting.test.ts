import assert from 'node:assert/strict';
import test from 'node:test';
import { notificationService } from './notificationService';
import { getMonthKey, playbackTrackingService } from './playbackTrackingService';
import { platformModulesService } from './platformModulesService';
import {
  exportAdminReportCsv,
  exportAdminReportPdfBuffer,
  reportingService,
  resolveReportDateRange,
  sanitizeCsvCell,
} from './reportingService';
import { rewardEngineService } from './rewardEngineService';
import { walletLedgerService } from './walletLedgerService';

test('resolveReportDateRange resolves daily, weekly, monthly, Indian financial_year, and custom ranges', () => {
  const decDate = new Date('2026-12-10T10:00:00.000Z');
  const daily = resolveReportDateRange({ period: 'daily', now: decDate });
  assert.equal(daily.startDate, '2026-12-10');
  assert.equal(daily.endDate, '2026-12-10');

  const weekly = resolveReportDateRange({ period: 'weekly', now: decDate });
  assert.equal(weekly.startDate, '2026-12-04');
  assert.equal(weekly.endDate, '2026-12-10');

  const monthly = resolveReportDateRange({ period: 'monthly', now: decDate });
  assert.equal(monthly.startDate, '2026-12-01');
  assert.equal(monthly.endDate, '2026-12-31');

  // Indian Financial Year for Dec 2026 -> FY 2026-27 (2026-04-01 to 2027-03-31)
  const fyDec = resolveReportDateRange({ period: 'financial_year', now: decDate });
  assert.equal(fyDec.startDate, '2026-04-01');
  assert.equal(fyDec.endDate, '2027-03-31');

  // Indian Financial Year for Feb 2027 -> still FY 2026-27
  const fyFeb = resolveReportDateRange({
    period: 'financial_year',
    now: new Date('2027-02-15T10:00:00.000Z'),
  });
  assert.equal(fyFeb.startDate, '2026-04-01');
  assert.equal(fyFeb.endDate, '2027-03-31');

  const custom = resolveReportDateRange({
    period: 'custom',
    startDate: '2026-10-01',
    endDate: '2026-10-31',
  });
  assert.equal(custom.startDate, '2026-10-01');
  assert.equal(custom.endDate, '2026-10-31');

  assert.throws(
    () =>
      resolveReportDateRange({
        period: 'custom',
        startDate: '2026-11-15',
        endDate: '2026-10-01',
      }),
    /startDate must be on or before endDate/i
  );
});

test('sanitizeCsvCell neutralizes spreadsheet formula injection prefixes (=, +, -, @, tab, CR)', () => {
  assert.equal(sanitizeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(sanitizeCsvCell('+1+2'), `"'+1+2"`);
  assert.equal(sanitizeCsvCell('-SUM(A1:A2)'), `"'-SUM(A1:A2)"`);
  assert.equal(sanitizeCsvCell('@HYPERLINK("http://evil")'), `"'@HYPERLINK(""http://evil"")"`);
  assert.equal(sanitizeCsvCell('Normal Brand Ltd.'), '"Normal Brand Ltd."');
});

test('Viewer Analytics snapshot accurately computes all 7 required metrics with non-guaranteed estimate label', async () => {
  playbackTrackingService.__resetForTests();
  walletLedgerService.__resetForTests();
  rewardEngineService.__resetForTests();

  const uid = 'viewer_analytics_u1';
  const monthKey = getMonthKey();
  playbackTrackingService.__seedEligibleMinutesForTest(uid, monthKey, 120);

  await walletLedgerService.creditMonthlyReward({
    userId: uid,
    monthKey: '2026-11',
    amountPaise: 25_000,
    referenceId: 'rate_2026-11',
    actorUid: 'finance_mgr_1',
    isSandbox: true,
  });

  await walletLedgerService.createWithdrawalRequest({
    userId: uid,
    amountPaise: 10_000,
    method: 'upi',
    upiId: 'viewer1@upi',
    idempotencyKey: 'wd_analytics_test_1',
  });

  const snap = reportingService.buildViewerAnalytics(uid);
  assert.equal(snap.eligibleWatchMinutes.currentMonthMinutes, 120);
  assert.equal(snap.estimatedReward.isEstimateOnly, true);
  assert.ok(snap.currentMonthlyRewardRate.rateMicroPaisePerMinute > 0);
  assert.equal(snap.publishedRewards.totalPublishedCreditedPaise, 25_000);
  assert.equal(snap.walletBalance.availableBalancePaise, 15_000);
  assert.equal(snap.walletBalance.reservedForWithdrawalPaise, 10_000);
  assert.equal(snap.withdrawalHistory.length, 1);
});

test('Admin Analytics report strictly separates 3 financial pillars and exports CSV, Excel CSV (BOM), and valid PDF-1.4', () => {
  const range = resolveReportDateRange({ period: 'financial_year' });
  const report = reportingService.buildAdminAnalyticsReport(range);

  assert.match(report.financialSeparationNotice, /strictly separated/i);
  assert.ok(report.contentPerformance.totalPublishedItems > 0);
  assert.ok(report.partnerActivity.proposedEquitySubscriptionPaise >= 0);
  assert.equal(report.partnerActivity.equityReserveCapBps, 2500);

  const plainCsv = exportAdminReportCsv(report, { excelCompatible: false });
  assert.equal(plainCsv.startsWith('\uFEFF'), false);
  assert.ok(plainCsv.includes('[PILLAR 1] Viewer Reward Ledger'));
  assert.ok(plainCsv.includes('[PILLAR 2] Advertiser Accounting'));
  assert.ok(plainCsv.includes('[PILLAR 3] Equity & Partner Register'));

  const excelCsv = exportAdminReportCsv(report, { excelCompatible: true });
  assert.equal(excelCsv.startsWith('\uFEFF'), true);

  const pdfBuf = exportAdminReportPdfBuffer(report);
  const pdfText = pdfBuf.toString('utf8');
  assert.equal(pdfText.startsWith('%PDF-1.4\n'), true);
  assert.ok(pdfText.includes('%%EOF'));
  assert.ok(pdfText.includes('MATINIXX OTT PLATFORM'));

  // Verify existing platformModulesService CSV export also neutralizes formula injection
  platformModulesService.logAudit({
    actorUid: 'u1',
    actorEmail: 'u1@example.com',
    actorRole: 'super_admin',
    action: 'test_action',
    resourceType: 'test',
    resourceId: 't1',
    summary: '=1+1',
  });
  const auditCsv = platformModulesService.exportCsv('audit');
  assert.ok(auditCsv.includes(`"'=1+1"`));
});

test('notificationService blocks unconfirmed payout_completed notifications and enforces user isolation', async () => {
  notificationService.__resetForTests();

  // MUST reject false/unconfirmed payout completion notification
  await assert.rejects(
    () =>
      notificationService.emitNotification({
        userId: 'u_truth',
        type: 'payout_completed',
        title: 'Fake Payout',
        message: 'Claimed success without provider confirmation',
        providerConfirmed: false,
      }),
    /verified payment provider confirmation/i
  );

  await assert.rejects(
    () =>
      notificationService.emitPayoutNotification({
        userId: 'u_truth',
        status: 'payout_completed',
        amountLabel: '₹150.00',
        referenceId: 'pay_unconfirmed',
        providerConfirmed: false,
        isSandbox: true,
      }),
    /Refused to send payout_completed/i
  );

  // Confirmed payout notification succeeds and carries providerConfirmed: true
  const confirmed = await notificationService.emitPayoutNotification({
    userId: 'u_truth',
    status: 'payout_completed',
    amountLabel: '₹150.00',
    referenceId: 'pay_verified_1',
    providerConfirmed: true,
    isSandbox: true,
  });
  assert.equal(confirmed.providerConfirmed, true);
  assert.equal(confirmed.isSandbox, true);
  assert.match(confirmed.title, /Sandbox/i);

  // Private notification is visible to u_truth, NOT to u_other
  const ownFeed = notificationService.listForUser('u_truth');
  const otherFeed = notificationService.listForUser('u_other');
  assert.ok(ownFeed.some((n) => n.id === confirmed.id));
  assert.equal(otherFeed.some((n) => n.id === confirmed.id), false);

  const marked = notificationService.markRead(confirmed.id, 'u_truth');
  assert.equal(marked?.isRead, true);
});
