import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMonthlyRateMicroPaise,
  calculateMonthlyRewardPoolPaise,
  calculateViewerRewardPaise,
  previewMonthlyRewardCalculation,
  rewardEngineService,
} from './rewardEngineService';
import { evaluatePlaybackDelta, playbackTrackingService } from './playbackTrackingService';
import { walletLedgerService } from './walletLedgerService';
import { platformModulesService } from './platformModulesService';
import { AppHttpError } from '../types/express';

test('Reward Engine: decimal-safe integer paise & micro-paise math respects 25% cap and zero safety', () => {
  // ₹10,00,000 net ad revenue (100,000,000 paise) × 20% (2000 bps) = ₹2,00,000 (20,000,000 paise)
  const pool = calculateMonthlyRewardPoolPaise(100_000_000, 2_000);
  assert.equal(pool, 20_000_000);

  // Reject pool percentage > 25% (2500 bps)
  assert.throws(() => calculateMonthlyRewardPoolPaise(100_000_000, 2_501), AppHttpError);

  // Zero-minutes and zero-pool safety (never NaN / Infinity)
  assert.equal(calculateMonthlyRateMicroPaise(20_000_000, 0), 0);
  assert.equal(calculateMonthlyRateMicroPaise(0, 50_000), 0);

  // Exact floor rounding guarantees distributed sum <= reward pool
  const preview = previewMonthlyRewardCalculation({
    monthKey: '2026-10',
    collectedNetAdRevenuePaise: 10_000_000, // ₹1,00,000
    rewardPoolPercentBps: 2_500, // 25% -> ₹25,000 (2,500,000 paise)
    viewerMinutes: [
      { userId: 'u1', eligibleMinutes: 100 },
      { userId: 'u2', eligibleMinutes: 200 },
      { userId: 'u3', eligibleMinutes: 300 },
    ],
  });
  assert.equal(preview.rewardPoolPaise, 2_500_000);
  assert.equal(preview.totalEligibleWatchMinutes, 600);
  assert.ok(preview.estimatedDistributedPaise <= preview.rewardPoolPaise);
  assert.equal(
    preview.estimatedDistributedPaise + preview.undistributedRemainderPaise,
    preview.rewardPoolPaise
  );

  // Viewer reward calculation matches floor((mins * rateMicroPaise) / 10_000)
  const u1Reward = calculateViewerRewardPaise(100, preview.rateMicroPaisePerMinute);
  assert.equal(u1Reward, preview.viewerAllocations[0].rewardPaise);
});

test('Reward Engine: published monthly snapshot is immutable and rejects retroactive edits', async () => {
  rewardEngineService.__resetForTests();

  const { budget } = await rewardEngineService.saveDraftOrSubmitBudget({
    monthKey: '2026-09',
    collectedNetAdRevenuePaise: 50_000_000,
    rewardPoolPercentBps: 2_000,
    viewerMinutes: [
      {
        id: '2026-09_viewer1',
        userId: 'viewer1',
        monthKey: '2026-09',
        eligibleSeconds: 6000,
        eligibleMinutes: 100,
        sessionCount: 2,
        flaggedSessionCount: 0,
        updatedAt: new Date().toISOString(),
      },
    ],
    actorUid: 'finance_admin',
    submitForApproval: true,
  });
  assert.equal(budget.status, 'pending_approval');

  const { snapshot } = await rewardEngineService.approveAndPublishMonth({
    monthKey: '2026-09',
    actorUid: 'super_admin',
    eligibleViewerCount: 1,
  });
  assert.ok(snapshot.immutableHash.length === 64);

  // Retroactive modification must throw 409 conflict
  await assert.rejects(
    () =>
      rewardEngineService.saveDraftOrSubmitBudget({
        monthKey: '2026-09',
        collectedNetAdRevenuePaise: 60_000_000,
        rewardPoolPercentBps: 2_000,
        viewerMinutes: [],
        actorUid: 'super_admin',
      }),
    AppHttpError
  );

  // Duplicate publish must throw
  await assert.rejects(
    () =>
      rewardEngineService.approveAndPublishMonth({
        monthKey: '2026-09',
        actorUid: 'super_admin',
        eligibleViewerCount: 1,
      }),
    AppHttpError
  );
});

test('Playback Tracking: accepts foreground active playback and strictly excludes pause, buffer, background, seek & concurrent abuse', async () => {
  playbackTrackingService.__resetForTests();

  // Normal foreground heartbeat (20s elapsed, 20s video progression)
  const ok = evaluatePlaybackDelta({
    eventType: 'heartbeat',
    previousPositionSeconds: 100,
    currentPositionSeconds: 120,
    wallClockDeltaSeconds: 20,
    isForeground: true,
    isPlaying: true,
    isBuffering: false,
    wasForeground: true,
    wasBuffering: false,
  });
  assert.equal(ok.acceptedSeconds, 20);
  assert.equal(ok.rejectedSeconds, 0);

  // Backgrounded playback -> 0 accepted
  const bg = evaluatePlaybackDelta({
    eventType: 'heartbeat',
    previousPositionSeconds: 120,
    currentPositionSeconds: 140,
    wallClockDeltaSeconds: 20,
    isForeground: false,
    isPlaying: true,
    isBuffering: false,
    wasForeground: true,
    wasBuffering: false,
  });
  assert.equal(bg.acceptedSeconds, 0);
  assert.ok(bg.rejectedSeconds > 0);

  // Buffering -> 0 accepted
  const buf = evaluatePlaybackDelta({
    eventType: 'heartbeat',
    previousPositionSeconds: 120,
    currentPositionSeconds: 130,
    wallClockDeltaSeconds: 20,
    isForeground: true,
    isPlaying: true,
    isBuffering: true,
    wasForeground: true,
    wasBuffering: false,
  });
  assert.equal(buf.acceptedSeconds, 0);

  // Seek jump (+300s in 15s wall clock) -> 0 accepted + seek_abuse flag
  const seekJump = evaluatePlaybackDelta({
    eventType: 'heartbeat',
    previousPositionSeconds: 100,
    currentPositionSeconds: 400,
    wallClockDeltaSeconds: 15,
    isForeground: true,
    isPlaying: true,
    isBuffering: false,
    wasForeground: true,
    wasBuffering: false,
  });
  assert.equal(seekJump.acceptedSeconds, 0);
  assert.equal(seekJump.fraudFlag, 'seek_abuse');

  // Session lifecycle + clientEventId deduplication + concurrent device flagging
  const t0 = new Date('2026-12-01T10:00:00.000Z');
  const s1 = await playbackTrackingService.startSession({
    userId: 'u_track_1',
    profileId: 'p1',
    contentId: 'mov_vikram_rana',
    contentType: 'movie',
    deviceId: 'device_A',
    initialPositionSeconds: 0,
    durationSeconds: 3600,
    now: t0,
  });

  const t1 = new Date('2026-12-01T10:00:20.000Z');
  const e1 = await playbackTrackingService.recordEvent({
    sessionId: s1.id,
    userId: 'u_track_1',
    eventType: 'heartbeat',
    clientEventId: 'evt_1',
    positionSeconds: 20,
    isForeground: true,
    isPlaying: true,
    isBuffering: false,
    now: t1,
  });
  assert.equal(e1.duplicate, false);
  assert.equal(e1.session.eligibleSecondsAccrued, 20);

  // Duplicate event must not double-count
  const dup = await playbackTrackingService.recordEvent({
    sessionId: s1.id,
    userId: 'u_track_1',
    eventType: 'heartbeat',
    clientEventId: 'evt_1',
    positionSeconds: 20,
    isForeground: true,
    isPlaying: true,
    isBuffering: false,
    now: t1,
  });
  assert.equal(dup.duplicate, true);
  assert.equal(dup.session.eligibleSecondsAccrued, 20);

  // Concurrent session on device_B within 90s triggers fraud alert & flags s1
  const s2 = await playbackTrackingService.startSession({
    userId: 'u_track_1',
    profileId: 'p1',
    contentId: 'mov_vikram_rana',
    contentType: 'movie',
    deviceId: 'device_B',
    now: new Date('2026-12-01T10:00:35.000Z'),
  });
  assert.ok(s2.fraudFlags.includes('concurrent_sessions'));
  assert.ok(playbackTrackingService.listFraudAlerts().some((f) => f.category === 'concurrent_sessions'));
});

test('Wallet & Withdrawals: idempotent credits, ₹100 min rule, KYC gate, reserve/release, and sandbox payout reconciliation', async () => {
  walletLedgerService.__resetForTests();

  // Credit ₹80 (below ₹100) -> carries forward
  const c1 = await walletLedgerService.creditMonthlyReward({
    userId: 'u_wallet_1',
    monthKey: '2026-10',
    amountPaise: 8_000,
    referenceId: 'rate_2026-10',
    actorUid: 'super_admin',
  });
  assert.equal(c1.duplicate, false);
  assert.equal(walletLedgerService.getWallet('u_wallet_1').carryForwardPaise, 8_000);

  // Duplicate credit for same month + user is idempotent
  const c1Dup = await walletLedgerService.creditMonthlyReward({
    userId: 'u_wallet_1',
    monthKey: '2026-10',
    amountPaise: 8_000,
    referenceId: 'rate_2026-10',
    actorUid: 'super_admin',
  });
  assert.equal(c1Dup.duplicate, true);
  assert.equal(walletLedgerService.getWallet('u_wallet_1').availableBalancePaise, 8_000);

  // Credit another ₹120 in next month -> total ₹200 available, carryForward = 0
  await walletLedgerService.creditMonthlyReward({
    userId: 'u_wallet_1',
    monthKey: '2026-11',
    amountPaise: 12_000,
    referenceId: 'rate_2026-11',
    actorUid: 'super_admin',
  });
  assert.equal(walletLedgerService.getWallet('u_wallet_1').availableBalancePaise, 20_000);
  assert.equal(walletLedgerService.getWallet('u_wallet_1').carryForwardPaise, 0);

  // Reject withdrawal < ₹100
  await assert.rejects(
    () =>
      walletLedgerService.createWithdrawalRequest({
        userId: 'u_wallet_1',
        amountPaise: 9_999,
        method: 'upi',
        upiId: 'viewer@okaxis',
        idempotencyKey: 'wd_too_small',
      }),
    AppHttpError
  );

  // Reject withdrawal when KYC unverified
  await walletLedgerService.setUserKycStatus('u_wallet_1', 'pending');
  await assert.rejects(
    () =>
      walletLedgerService.createWithdrawalRequest({
        userId: 'u_wallet_1',
        amountPaise: 10_000,
        method: 'upi',
        upiId: 'viewer@okaxis',
        idempotencyKey: 'wd_kyc_blocked',
      }),
    AppHttpError
  );

  // Verify KYC -> submit ₹150 withdrawal -> balance atomically reserved
  await walletLedgerService.setUserKycStatus('u_wallet_1', 'verified');
  const wd = await walletLedgerService.createWithdrawalRequest({
    userId: 'u_wallet_1',
    amountPaise: 15_000,
    method: 'upi',
    upiId: 'viewer@okaxis',
    idempotencyKey: 'wd_idem_1',
  });
  assert.equal(wd.duplicate, false);
  assert.equal(walletLedgerService.getWallet('u_wallet_1').availableBalancePaise, 5_000);
  assert.equal(walletLedgerService.getWallet('u_wallet_1').reservedForWithdrawalPaise, 15_000);

  // Same idempotencyKey returns existing request without double-reserving
  const wdDup = await walletLedgerService.createWithdrawalRequest({
    userId: 'u_wallet_1',
    amountPaise: 15_000,
    method: 'upi',
    upiId: 'viewer@okaxis',
    idempotencyKey: 'wd_idem_1',
  });
  assert.equal(wdDup.duplicate, true);
  assert.equal(wdDup.request.id, wd.request.id);

  // Processing -> Paid (Sandbox) -> Reconcile
  const proc = await walletLedgerService.transitionWithdrawal({
    withdrawalId: wd.request.id,
    nextStatus: 'processing',
    actorUid: 'finance_mgr',
  });
  assert.ok(proc.payout?.providerReference.startsWith('SBX-PAY-'));

  const paid = await walletLedgerService.transitionWithdrawal({
    withdrawalId: wd.request.id,
    nextStatus: 'paid',
    actorUid: 'finance_mgr',
  });
  assert.equal(walletLedgerService.getWallet('u_wallet_1').withdrawnPaise, 15_000);
  assert.equal(walletLedgerService.getWallet('u_wallet_1').reservedForWithdrawalPaise, 0);

  const reconciled = await walletLedgerService.reconcilePayout(paid.payout!.id, 'finance_mgr');
  assert.equal(reconciled.reconciled, true);
});

test('Strategic Partner & Advertiser Modules: enforces ₹1L min, 25% reserve cap, strict ad vs equity split, and 18% GST invoicing', async () => {
  // Reject < ₹1 Lakh total commitment
  await assert.rejects(
    () =>
      platformModulesService.createOrUpdateStrategicPartner({
        userId: 'sp_small',
        organizationName: 'Small Corp',
        contactPerson: 'A',
        contactEmail: 'a@small.example',
        tier: 'associate_partner',
        advertisingServicesContributionPaise: 5_000_000,
        equitySubscriptionPaise: 4_000_000,
        proposedEquityPercentBps: 50,
      }),
    AppHttpError
  );

  // Reject exceeding 25% reserve cap
  await assert.rejects(
    () =>
      platformModulesService.createOrUpdateStrategicPartner({
        userId: 'sp_over',
        organizationName: 'Overcap Holdings',
        contactPerson: 'B',
        contactEmail: 'b@over.example',
        tier: 'founding_corporate_partner',
        advertisingServicesContributionPaise: 50_000_000,
        equitySubscriptionPaise: 50_000_000,
        proposedEquityPercentBps: 2_600,
      }),
    AppHttpError
  );

  // Valid partner keeps ad & equity strictly separated and NEVER auto-issues shares
  const partner = await platformModulesService.createOrUpdateStrategicPartner({
    userId: 'sp_valid',
    organizationName: 'Apex Retail Pvt Ltd',
    contactPerson: 'Priya Menon',
    contactEmail: 'priya@apex.example',
    tier: 'growth_partner',
    advertisingServicesContributionPaise: 12_000_000, // ₹1,20,000
    equitySubscriptionPaise: 8_000_000, // ₹80,000
    proposedEquityPercentBps: 100, // 1.00%
  });
  assert.equal(partner.totalCommercialCommitmentPaise, 20_000_000);
  assert.equal(partner.equityStatus, 'proposed_reserved');

  // Advertiser campaign computes exact integer 18% GST without BigInt errors
  const adv = await platformModulesService.registerAdvertiser({
    userId: 'adv_test_1',
    companyName: 'Test Brand India',
    contactName: 'Karan',
    contactEmail: 'karan@brand.example',
    industry: 'FMCG',
  });
  const { campaign, invoice } = await platformModulesService.createCampaign({
    advertiserId: adv.id,
    name: 'Diwali Pre-Roll',
    placementType: 'pre_roll',
    budgetPaise: 1_000_000, // ₹10,000
    cpmPaise: 15_000,
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    targetLanguages: ['Hindi'],
    targetGenres: ['Drama'],
    targetRegions: ['India'],
  });
  assert.equal(campaign.status, 'pending_approval');
  assert.equal(invoice.gstPaise, 180_000); // exact 18% of ₹10,000
  assert.equal(invoice.totalPaise, 1_180_000);
});
