import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import {
  LOCKED_POLICY_DEFAULTS,
  calculateContributionRevenuePaise,
  calculateDailyRewardPoolPaise,
  calculateDynamicRewardRateMicroPaise,
  calculateFundedViewerDailyReward,
  computeSixBucketAllocations,
  validatePolicyAllocationsBps,
} from '../../shared/contracts';
import { createApiApp } from '../../server';
import { adBreakManagerService } from './adBreakManagerService';
import { financialEngineService } from './financialEngineService';
import { walletLedgerService } from './walletLedgerService';

const ADMIN_ACTOR = {
  actorUid: 'adm_super_01',
  actorEmail: 'writeme.manoj@gmail.com',
  actorRole: 'super_admin',
};

test('Acceptance 1 & 2: Revenue reconciliation excludes estimated/reported & 6 allocations strictly total 100.00%', () => {
  financialEngineService.__resetForTests(false);
  financialEngineService.__resetForTests(true);

  const policy = financialEngineService.getActivePolicy();
  const valid = validatePolicyAllocationsBps(policy);
  assert.equal(valid.valid, true);
  assert.equal(valid.totalBps, 10_000); // 100.00%
  assert.equal(policy.viewerPoolPercentBps, 2_500); // 25.00%
  assert.equal(policy.companyOperationsPercentBps, 3_000); // 30.00%
  assert.equal(policy.contentAcquisitionPercentBps, 1_500); // 15.00%
  assert.equal(policy.technologyDevelopmentPercentBps, 1_000); // 10.00%
  assert.equal(policy.companyProfitTargetPercentBps, 1_500); // 15.00%
  assert.equal(policy.emergencyReservePercentBps, 500); // 5.00%
  assert.equal(policy.defaultAdIntervalSeconds, 600); // 10 min
  assert.equal(policy.dailyCashLimitPaise, 10_000); // ₹100

  // Invalid total (95%) must be rejected
  const invalidTotal = validatePolicyAllocationsBps({
    viewerPoolPercentBps: 2_500,
    companyOperationsPercentBps: 2_500,
    contentAcquisitionPercentBps: 1_500,
    technologyDevelopmentPercentBps: 1_000,
    companyProfitTargetPercentBps: 1_500,
    emergencyReservePercentBps: 500,
  });
  assert.equal(invalidTotal.valid, false);

  // Viewer pool > 25% must be rejected even if total is 100%
  const overCap = validatePolicyAllocationsBps({
    viewerPoolPercentBps: 3_000,
    companyOperationsPercentBps: 2_500,
    contentAcquisitionPercentBps: 1_500,
    technologyDevelopmentPercentBps: 1_000,
    companyProfitTargetPercentBps: 1_500,
    emergencyReservePercentBps: 500,
  });
  assert.equal(overCap.valid, false);

  // Worked ₹1 Crore Contribution Revenue waterfall test
  const contribution = calculateContributionRevenuePaise({
    grossRevenuePaise: 1_300_000_000, // ₹1.30 Cr
    applicableTaxesPaise: 150_000_000, // ₹15L
    networkFeesPaise: 50_000_000, // ₹5L
    refundsAndIvtAdjustmentsPaise: 20_000_000, // ₹2L
    directDeliveryCostsPaise: 80_000_000, // ₹8L
  });
  assert.equal(contribution, 1_000_000_000); // Exact ₹1 Cr

  const buckets = computeSixBucketAllocations(contribution, policy);
  assert.equal(buckets.reduce((s, b) => s + b.allocatedPaise, 0), contribution);
  assert.equal(buckets.find((b) => b.category === 'viewer_reward_pool')?.allocatedPaise, 250_000_000); // ₹25L
  assert.equal(buckets.find((b) => b.category === 'company_operations')?.allocatedPaise, 300_000_000); // ₹30L
  assert.equal(buckets.find((b) => b.category === 'company_profit_target')?.allocatedPaise, 150_000_000); // ₹15L

  // Estimated revenue must NEVER increase funded contribution revenue
  const beforePnl = financialEngineService.computeProfitAndLoss();
  financialEngineService.recordAdRevenueReport({
    sourceName: 'Unverified Estimated Ad Exchange',
    sourceType: 'ad_network',
    grossRevenuePaise: 50_000_000,
    applicableTaxesPaise: 0,
    networkFeesPaise: 0,
    refundsAndIvtAdjustmentsPaise: 0,
    directDeliveryCostsPaise: 0,
    settlementStatus: 'estimated',
    ...ADMIN_ACTOR,
  });
  const afterEstimatedPnl = financialEngineService.computeProfitAndLoss();
  assert.equal(afterEstimatedPnl.fundedContributionRevenuePaise, beforePnl.fundedContributionRevenuePaise);
  assert.equal(
    afterEstimatedPnl.estimatedGrossAdRevenuePaise,
    beforePnl.estimatedGrossAdRevenuePaise + 50_000_000
  );
});

test('Acceptance 3, 4 & 5: Dynamic reward rate, ₹100 daily viewer cap, zero unfunded rewards & immutable cycle locking', async () => {
  financialEngineService.__resetForTests(true);
  walletLedgerService.__resetForTests();

  // Exact worked example: ₹10L contribution -> ₹2.5L pool / 10,000,000 mins = ₹0.025/min (25,000 micro-paise)
  const poolPaise = calculateDailyRewardPoolPaise(100_000_000, LOCKED_POLICY_DEFAULTS.viewerPoolPercentBps);
  assert.equal(poolPaise, 25_000_000);
  const rateMicroPaise = calculateDynamicRewardRateMicroPaise(poolPaise, 10_000_000);
  assert.equal(rateMicroPaise, 25_000);
  assert.equal(calculateDynamicRewardRateMicroPaise(poolPaise, 0), 0); // Safe divide by zero

  // Daily ₹100 cap enforcement across multiple sessions
  const firstSession = calculateFundedViewerDailyReward({
    validMinutes: 3_000, // 3,000 * ₹0.025 = ₹75.00 (7,500 paise)
    lockedRateMicroPaise: 25_000,
    alreadyEarnedTodayPaise: 0,
    remainingPoolPaise: 25_000_000,
  });
  assert.equal(firstSession.fundedPaise, 7_500);
  assert.equal(firstSession.cappedByDailyLimit, false);

  const secondSession = calculateFundedViewerDailyReward({
    validMinutes: 2_000, // Proposed ₹50.00, but only ₹25.00 daily cap left
    lockedRateMicroPaise: 25_000,
    alreadyEarnedTodayPaise: 7_500,
    remainingPoolPaise: 24_992_500,
  });
  assert.equal(secondSession.fundedPaise, 2_500);
  assert.equal(secondSession.cappedByDailyLimit, true);
  assert.equal(secondSession.dailyRemainingAfterPaise, 0);

  // Pool exhaustion guard: never exceeds remaining pool
  const poolCapped = calculateFundedViewerDailyReward({
    validMinutes: 4_000,
    lockedRateMicroPaise: 25_000,
    alreadyEarnedTodayPaise: 0,
    remainingPoolPaise: 400, // Only ₹4.00 left in pool
  });
  assert.equal(poolCapped.fundedPaise, 400);
  assert.equal(poolCapped.cappedByPoolExhaustion, true);

  // Full end-to-end daily reward cycle execution + idempotent re-run guard
  const cycleRes = await financialEngineService.runDailyRewardCycle({
    cycleDate: '2026-12-10',
    fundedContributionRevenuePaise: 400_000, // ₹4,000 contribution -> ₹1,000 pool (100,000 paise)
    viewerMinutes: [
      { userId: 'u_heavy', eligibleMinutes: 800 }, // high share -> hits ₹100 daily cap (10,000 paise)
      { userId: 'u_normal', eligibleMinutes: 200 },
    ],
    creditWallets: true,
    ...ADMIN_ACTOR,
  });

  assert.equal(cycleRes.cycle.poolAmountPaise, 100_000);
  assert.ok(cycleRes.cycle.totalCreditedPaise <= cycleRes.cycle.poolAmountPaise);
  const heavyWallet = walletLedgerService.getWallet('u_heavy');
  assert.equal(heavyWallet.availableBalancePaise, 10_000); // Hard-capped at ₹100/day

  // Re-running same cycleDate is idempotent and never double-credits or reduces accrued rewards
  const duplicateCycle = await financialEngineService.runDailyRewardCycle({
    cycleDate: '2026-12-10',
    fundedContributionRevenuePaise: 100_000, // Lower revenue later cannot retroactively cut locked cycle
    viewerMinutes: [{ userId: 'u_heavy', eligibleMinutes: 800 }],
    creditWallets: true,
    ...ADMIN_ACTOR,
  });
  assert.equal(duplicateCycle.alreadyLocked, true);
  assert.equal(walletLedgerService.getWallet('u_heavy').availableBalancePaise, 10_000);
});

test('Acceptance 6, 7 & 8: Cash vs Promotional separation, ledger reconciliation, withdrawal idempotency, concurrency & failed payout release', async () => {
  financialEngineService.__resetForTests(true);
  walletLedgerService.__resetForTests();

  // Credit ₹300 cash + check strictly separated Promotional Bonus Wallet
  await walletLedgerService.creditDailyReward({
    userId: 'u_wallet_test',
    cycleDate: '2026-12-11',
    cycleId: 'cyc_2026-12-11',
    amountPaise: 30_000, // ₹300.00
    idempotencyKey: 'cash_credit_01',
    actorUid: 'adm_super_01',
  });

  const promo = financialEngineService.getPromotionalWallet('u_wallet_test');
  assert.ok(promo.wallet.availableBonusPaise > 0); // ₹500 welcome non-cash bonus
  const cashBefore = walletLedgerService.getWallet('u_wallet_test');
  assert.equal(cashBefore.availableBalancePaise, 30_000); // Promo bonus NEVER inflates cash balance

  // Idempotent withdrawal request (calling twice with same idempotencyKey reserves ONLY ONCE)
  const [wd1, wd2] = await Promise.all([
    walletLedgerService.createWithdrawalRequest({
      userId: 'u_wallet_test',
      amountPaise: 20_000, // ₹200
      method: 'upi',
      upiId: 'viewer@upi',
      idempotencyKey: 'wd_idem_same_001',
    }),
    walletLedgerService.createWithdrawalRequest({
      userId: 'u_wallet_test',
      amountPaise: 20_000,
      method: 'upi',
      upiId: 'viewer@upi',
      idempotencyKey: 'wd_idem_same_001',
    }),
  ]);
  assert.equal(wd1.request.id, wd2.request.id);
  assert.equal(wd2.duplicate, true);
  assert.equal(walletLedgerService.getWallet('u_wallet_test').availableBalancePaise, 10_000);
  assert.equal(walletLedgerService.getWallet('u_wallet_test').reservedForWithdrawalPaise, 20_000);

  // Concurrent overdraft attempt with DIFFERENT idempotency key must fail cleanly
  await assert.rejects(
    () =>
      walletLedgerService.createWithdrawalRequest({
        userId: 'u_wallet_test',
        amountPaise: 15_000, // Only ₹100 left available
        method: 'upi',
        upiId: 'viewer@upi',
        idempotencyKey: 'wd_overdraft_002',
      }),
    /Insufficient available cash balance/
  );

  // Move to processing then FAIL payout -> reserved ₹200 must release back to available ₹300!
  await walletLedgerService.transitionWithdrawal({
    withdrawalId: wd1.request.id,
    nextStatus: 'processing',
    actorUid: 'adm_payout_01',
  });
  await walletLedgerService.transitionWithdrawal({
    withdrawalId: wd1.request.id,
    nextStatus: 'failed',
    actorUid: 'adm_payout_01',
    reason: 'UPI switch timeout',
  });

  const cashAfterFail = walletLedgerService.getWallet('u_wallet_test');
  assert.equal(cashAfterFail.availableBalancePaise, 30_000);
  assert.equal(cashAfterFail.reservedForWithdrawalPaise, 0);

  // Ledger reconciliation must be 100% balanced
  const reconciliation = walletLedgerService.reconcileWalletLedger('u_wallet_test');
  assert.equal(reconciliation.balanced, true);
  assert.equal(reconciliation.ledgerNetAvailablePaise, 30_000);
});

test('Acceptance 9, 10, 11, 12 & 13: Custom ad timelines, Fraud single-signal safeguard + appeal, RBAC/Auditor lock, P&L overruns & Backup/Restore', async () => {
  financialEngineService.__resetForTests(true);

  // 9. Custom Video Ad Timeline (default 10-min + custom break)
  adBreakManagerService._resetForTests();
  const catalog = adBreakManagerService.listCatalogWithAdConfigs();
  assert.ok(catalog.length > 0);
  const sampleContentId = catalog[0].content_id;
  adBreakManagerService.createCustomBreak(
    sampleContentId,
    { timestamp_seconds: 690, placement_type: 'mid_roll', maximum_ads: 1, maximum_duration_seconds: 30, enabled: true },
    { uid: 'adm_1', email: 'writeme.manoj@gmail.com', role: 'super_admin' }
  );
  const publishedSchedule = adBreakManagerService.publishScheduleVersion(sampleContentId, {
    uid: 'adm_1',
    email: 'writeme.manoj@gmail.com',
    role: 'super_admin',
  });
  assert.ok(publishedSchedule.schedule_version >= 1);

  // 10. Fraud Detection: cannot permanently restrict on 1 unverified signal; appeal workflow works
  const singleSignal = financialEngineService.flagFraudSignal({
    userId: 'u_legit_01',
    signalCode: 'abnormal_playback_behavior',
    riskScore: 55,
    signalCount: 1,
    summary: 'Single unverified seek spike.',
  });
  assert.throws(
    () =>
      financialEngineService.reviewFraudCase({
        caseId: singleSignal.id,
        decision: 'restricted',
        decisionReason: 'Premature block attempt',
        ...ADMIN_ACTOR,
      }),
    /single unverified/i
  );
  const appealed = financialEngineService.submitFraudAppeal({
    caseId: singleSignal.id,
    appealMessage: 'My TV remote skipped forward accidentally while reconnecting Wi-Fi.',
    actorUid: 'u_legit_01',
  });
  assert.equal(appealed.reviewStatus, 'appeal_pending');
  const upheld = financialEngineService.reviewFraudCase({
    caseId: singleSignal.id,
    decision: 'appeal_upheld',
    decisionReason: 'Verified legitimate viewer device.',
    ...ADMIN_ACTOR,
  });
  assert.equal(upheld.reviewStatus, 'appeal_upheld');

  // 11. Auditor read-only RBAC enforcement
  await assert.rejects(
    () =>
      financialEngineService.proposeOrUpdatePolicy({
        viewerPoolPercentBps: 2_500,
        companyOperationsPercentBps: 3_000,
        contentAcquisitionPercentBps: 1_500,
        technologyDevelopmentPercentBps: 1_000,
        companyProfitTargetPercentBps: 1_500,
        emergencyReservePercentBps: 500,
        defaultAdIntervalSeconds: 600,
        dailyCashLimitPaise: 10_000,
        minimumWithdrawalPaise: 10_000,
        changeReason: 'Unauthorized auditor write',
        actorUid: 'aud_01',
        actorEmail: 'auditor@matinixx.in',
        actorRole: 'auditor',
      }),
    /read-only/i
  );

  // 12. P&L Overrun Detection (actual expenses > 30% Operations budget must expose overrun & reduce Actual Profit)
  financialEngineService.recordExpense({
    category: 'salaries_operations',
    vendorName: 'Extra Operations Surge Vendor',
    amountPaise: 50_000_000, // ₹5L extra ops cost -> forces budget overrun
    ...ADMIN_ACTOR,
  });
  const overrunPnl = financialEngineService.computeProfitAndLoss();
  assert.equal(overrunPnl.hasBudgetOverrun, true);
  assert.ok(overrunPnl.budgetOverrunTotalPaise > 0);
  assert.ok(overrunPnl.actualCompanyProfitPaise < overrunPnl.targetProfitAllocationPaise);

  // 13. Database Snapshot Backup & Checksummed Restore Verification
  const snapshot = financialEngineService.createDatabaseBackupSnapshot();
  assert.ok(snapshot.checksumSha256.length === 64);
  const originalExpenseCount = snapshot.counts.expenses;

  // Tamper checksum must fail
  assert.throws(
    () =>
      financialEngineService.verifyAndRestoreBackupSnapshot({
        ...snapshot,
        checksumSha256: '0'.repeat(64),
      }),
    /checksum mismatch/i
  );

  // Clear store & restore cleanly from verified backup
  financialEngineService.__resetForTests(false);
  const restored = financialEngineService.verifyAndRestoreBackupSnapshot(snapshot, true);
  assert.equal(restored.validChecksum, true);
  assert.equal(restored.restoredCounts.expenses, originalExpenseCount);
  assert.equal(financialEngineService.listExpenses().length, originalExpenseCount);
});

test('Acceptance 14: Canonical Financial REST APIs enforce server-side authentication on /api/admin/* and /api/wallet/*', async () => {
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const adminRes = await fetch(`${baseUrl}/api/admin/dashboard`);
    assert.equal(adminRes.status, 401);

    const walletRes = await fetch(`${baseUrl}/api/wallet/balance`);
    assert.equal(walletRes.status, 401);

    const pnlRes = await fetch(`${baseUrl}/api/admin/reports/profit-loss`);
    assert.equal(pnlRes.status, 401);

    const policyRes = await fetch(`${baseUrl}/api/admin/rewards/policy`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ viewerPoolPercentBps: 5000 }),
    });
    assert.equal(policyRes.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
