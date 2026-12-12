import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import type { NextFunction, Response } from 'express';
import type { PlatformRole } from '../shared/contracts';
import { requireRole, resolveVerifiedRole } from './middleware/authMiddleware';
import { notificationService } from './services/notificationService';
import {
  computePayoutWebhookSignature,
  payoutWebhookService,
} from './services/payoutWebhookService';
import { playbackTrackingService } from './services/playbackTrackingService';
import { rewardEngineService } from './services/rewardEngineService';
import { walletLedgerService } from './services/walletLedgerService';
import { AppHttpError, type AuthenticatedRequest } from './types/express';

process.env.MATINIXX_DISABLE_AUTOSTART = 'true';

async function withServer(run: (baseUrl: string) => Promise<void>): Promise<void> {
  const { createApiApp } = await import('../server');
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function invokeRequireRole(actorRole: PlatformRole | null, allowed: PlatformRole[]): number {
  const middleware = requireRole(...allowed);
  const req = {
    actor: actorRole
      ? {
          uid: `uid_${actorRole}`,
          email: `${actorRole}@matinixx.test`,
          emailVerified: true,
          role: actorRole,
        }
      : undefined,
  } as unknown as AuthenticatedRequest;

  let status = 200;
  const next: NextFunction = (err?: unknown) => {
    if (err instanceof AppHttpError) {
      status = err.statusCode;
    } else if (err) {
      status = 500;
    }
  };
  middleware(req, {} as Response, next);
  return status;
}

test('Security Audit [RBAC & Privilege Escalation]: All 7 roles enforce least-privilege access without client role tampering', () => {
  // Unverified email claiming admin email + UID cannot gain super_admin
  assert.equal(
    resolveVerifiedRole({
      uid: 'EmACynd4BEYiJDKAxvKQArHWt4P2',
      email: 'writeme.manoj@gmail.com',
      email_verified: false,
    }),
    'viewer'
  );
  // Correct email with WRONG UID cannot gain super_admin
  assert.equal(
    resolveVerifiedRole({
      uid: 'spoofed_other_uid',
      email: 'writeme.manoj@gmail.com',
      email_verified: true,
    }),
    'viewer'
  );
  // Correct UID with WRONG email cannot gain super_admin
  assert.equal(
    resolveVerifiedRole({
      uid: 'EmACynd4BEYiJDKAxvKQArHWt4P2',
      email: 'other@matinixx.com',
      email_verified: true,
    }),
    'viewer'
  );
  // Exact owner UID + verified owner email resolves strictly to super_admin
  assert.equal(
    resolveVerifiedRole({
      uid: 'EmACynd4BEYiJDKAxvKQArHWt4P2',
      email: 'writeme.manoj@gmail.com',
      email_verified: true,
    }),
    'super_admin'
  );
  // Unknown / injected custom claim falls back strictly to viewer
  assert.equal(
    resolveVerifiedRole({ email: 'attacker@example.com', email_verified: true, matinixxRole: 'root_god' }),
    'viewer'
  );
  // Valid signed custom claims resolve cleanly
  const allRoles: PlatformRole[] = [
    'viewer',
    'content_manager',
    'advertiser',
    'strategic_partner',
    'finance_manager',
    'support_manager',
    'super_admin',
  ];
  for (const role of allRoles) {
    assert.equal(
      resolveVerifiedRole({ email: `${role}@example.com`, email_verified: true, matinixxRole: role }),
      role
    );
  }

  // Privilege escalation matrix on financial & admin routes
  assert.equal(invokeRequireRole(null, ['super_admin', 'finance_manager']), 401);
  assert.equal(invokeRequireRole('viewer', ['super_admin', 'finance_manager']), 403);
  assert.equal(invokeRequireRole('advertiser', ['super_admin', 'finance_manager']), 403);
  assert.equal(invokeRequireRole('strategic_partner', ['super_admin', 'finance_manager']), 403);
  assert.equal(invokeRequireRole('content_manager', ['super_admin', 'finance_manager']), 403);
  assert.equal(invokeRequireRole('support_manager', ['super_admin', 'finance_manager']), 403);
  assert.equal(invokeRequireRole('finance_manager', ['super_admin', 'finance_manager']), 200);
  assert.equal(invokeRequireRole('super_admin', ['super_admin', 'finance_manager']), 200);

  // Support routes permit support_manager + super_admin only
  assert.equal(invokeRequireRole('viewer', ['super_admin', 'support_manager']), 403);
  assert.equal(invokeRequireRole('support_manager', ['super_admin', 'support_manager']), 200);

  // Content studio routes permit content_manager + super_admin only
  assert.equal(invokeRequireRole('advertiser', ['super_admin', 'content_manager']), 403);
  assert.equal(invokeRequireRole('content_manager', ['super_admin', 'content_manager']), 200);
});

test('Security Audit [Unauthorized API Access & Data Leakage]: Protected routes return 401 and public responses leak zero secrets', async () => {
  await withServer(async (baseUrl) => {
    const protectedEndpoints: Array<{ method: string; path: string }> = [
      { method: 'GET', path: '/api/v1/wallet' },
      { method: 'POST', path: '/api/v1/wallet/withdrawals' },
      { method: 'GET', path: '/api/v1/analytics/viewer' },
      { method: 'GET', path: '/api/v1/admin/dashboard' },
      { method: 'GET', path: '/api/v1/admin/analytics/report?period=monthly' },
      { method: 'GET', path: '/api/v1/admin/reports/export?period=monthly&format=pdf' },
      { method: 'POST', path: '/api/v1/admin/rewards/publish' },
      { method: 'POST', path: '/api/v1/admin/notifications/broadcast' },
      { method: 'GET', path: '/api/v1/studio/status' },
      { method: 'POST', path: '/api/v1/studio/storage/upload' },
      { method: 'POST', path: '/api/v1/playback/tracking/start' },
    ];

    for (const ep of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${ep.path}`, {
        method: ep.method,
        headers: { 'Content-Type': 'application/json' },
        body: ep.method === 'POST' ? '{}' : undefined,
      });
      assert.equal(res.status, 401, `Expected 401 on ${ep.method} ${ep.path}, got ${res.status}`);
    }

    // Verify public status & health responses leak zero secrets/keys
    const statusRes = await fetch(`${baseUrl}/api/v1/system/status`);
    assert.equal(statusRes.status, 200);
    const statusText = await statusRes.text();
    assert.equal(/apiKey|storagePassword|tokenKey|serviceAccount|BEGIN PRIVATE KEY|WEBHOOK_SECRET/i.test(statusText), false);
  });
});

test('Security Audit [Payment Webhook Forgery, Replay Attacks & Failed Payout Recovery]', async () => {
  walletLedgerService.__resetForTests();
  notificationService.__resetForTests();
  payoutWebhookService.__resetForTests();

  const uid = 'viewer_webhook_sec';
  await walletLedgerService.creditMonthlyReward({
    userId: uid,
    monthKey: '2026-11',
    amountPaise: 30_000,
    referenceId: 'rate_2026-11',
    actorUid: 'finance_admin',
  });

  // Create two withdrawals: one to succeed via signed webhook, one to fail & recover balance
  const wdSuccess = await walletLedgerService.createWithdrawalRequest({
    userId: uid,
    amountPaise: 12_000,
    method: 'bank_transfer',
    bankAccountHolder: 'Aarav Sharma',
    bankAccountNumber: '12345678901234',
    bankIfsc: 'HDFC0001234',
    idempotencyKey: 'sec_wd_1',
  });
  // Data leakage check: raw full account number MUST NOT appear on stored request
  assert.equal(wdSuccess.request.bankAccountLast4, '1234');
  assert.equal(JSON.stringify(wdSuccess.request).includes('12345678901234'), false);

  // Duplicate withdrawal with same idempotencyKey returns existing request without double-deducting
  const wdDup = await walletLedgerService.createWithdrawalRequest({
    userId: uid,
    amountPaise: 12_000,
    method: 'bank_transfer',
    bankAccountHolder: 'Aarav Sharma',
    bankAccountNumber: '12345678901234',
    bankIfsc: 'HDFC0001234',
    idempotencyKey: 'sec_wd_1',
  });
  assert.equal(wdDup.duplicate, true);
  assert.equal(walletLedgerService.getWallet(uid).availableBalancePaise, 18_000);

  const wdFail = await walletLedgerService.createWithdrawalRequest({
    userId: uid,
    amountPaise: 10_000,
    method: 'upi',
    upiId: 'aarav@upi',
    idempotencyKey: 'sec_wd_2',
  });
  assert.equal(walletLedgerService.getWallet(uid).availableBalancePaise, 8_000);

  // Move both to processing (approved for dispatch)
  await walletLedgerService.transitionWithdrawal({
    withdrawalId: wdSuccess.request.id,
    nextStatus: 'processing',
    actorUid: 'finance_admin',
  });
  await walletLedgerService.transitionWithdrawal({
    withdrawalId: wdFail.request.id,
    nextStatus: 'processing',
    actorUid: 'finance_admin',
  });

  const prevSecret = process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET;
  try {
    await withServer(async (baseUrl) => {
      // 1. Secret unset -> 503 fail-closed
      delete process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET;
      const unconfigured = await fetch(`${baseUrl}/api/v1/webhooks/payouts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId: 'evt_0', eventType: 'payout.processed', withdrawalRequestId: wdSuccess.request.id }),
      });
      assert.equal(unconfigured.status, 503);

      // 2. Configure secret -> Forged HMAC signature rejected with 401
      const secret = 'test_payout_webhook_hmac_secret_2026';
      process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET = secret;
      const nowSec = Math.floor(Date.now() / 1000);
      const validPayload = JSON.stringify({
        eventId: 'evt_paid_001',
        eventType: 'payout.processed',
        withdrawalRequestId: wdSuccess.request.id,
        providerReference: 'RZP-UTRN-998877',
        timestampSeconds: nowSec,
      });

      const forgedRes = await fetch(`${baseUrl}/api/v1/webhooks/payouts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-matinixx-payout-timestamp': String(nowSec),
          'x-matinixx-payout-signature': 'deadbeef00000000000000000000000000000000000000000000000000000000',
        },
        body: validPayload,
      });
      assert.equal(forgedRes.status, 401);

      // 3. Stale timestamp (> 5 min old) replay attack rejected with 401
      const staleTs = nowSec - 600;
      const staleSig = computePayoutWebhookSignature(validPayload, staleTs, secret);
      const staleRes = await fetch(`${baseUrl}/api/v1/webhooks/payouts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-matinixx-payout-timestamp': String(staleTs),
          'x-matinixx-payout-signature': staleSig,
        },
        body: validPayload,
      });
      assert.equal(staleRes.status, 401);

      // 4. Valid HMAC-SHA256 webhook transitions withdrawal to paid & emits verified payout_completed notification
      const goodSig = computePayoutWebhookSignature(validPayload, nowSec, secret);
      const okRes = await fetch(`${baseUrl}/api/v1/webhooks/payouts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-matinixx-payout-timestamp': String(nowSec),
          'x-matinixx-payout-signature': goodSig,
        },
        body: validPayload,
      });
      assert.equal(okRes.status, 200);
      const okJson = (await okRes.json()) as { data: { status: string; duplicate: boolean } };
      assert.equal(okJson.data.status, 'paid');
      assert.equal(okJson.data.duplicate, false);

      // 5. Replaying same eventId is safely ignored (idempotent replay protection)
      const replayRes = await fetch(`${baseUrl}/api/v1/webhooks/payouts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-matinixx-payout-timestamp': String(nowSec),
          'x-matinixx-payout-signature': goodSig,
        },
        body: validPayload,
      });
      assert.equal(replayRes.status, 200);
      const replayJson = (await replayRes.json()) as { data: { duplicate: boolean } };
      assert.equal(replayJson.data.duplicate, true);

      // 6. Failed payout webhook atomically restores reserved balance to viewer wallet
      const failPayload = JSON.stringify({
        eventId: 'evt_fail_002',
        eventType: 'payout.failed',
        withdrawalRequestId: wdFail.request.id,
        providerReference: 'RZP-FAIL-1122',
        timestampSeconds: nowSec,
        reason: 'Beneficiary bank timeout',
      });
      const failSig = computePayoutWebhookSignature(failPayload, nowSec, secret);
      const failRes = await fetch(`${baseUrl}/api/v1/webhooks/payouts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-matinixx-payout-timestamp': String(nowSec),
          'x-matinixx-payout-signature': failSig,
        },
        body: failPayload,
      });
      assert.equal(failRes.status, 200);

      // Wallet balance recovered: 8,000 + 10,000 restored = 18,000 available; 12,000 withdrawn; 0 reserved
      const finalWallet = walletLedgerService.getWallet(uid);
      assert.equal(finalWallet.availableBalancePaise, 18_000);
      assert.equal(finalWallet.reservedForWithdrawalPaise, 0);
      assert.equal(finalWallet.withdrawnPaise, 12_000);

      // Verify both truthful notifications were recorded
      const userFeed = notificationService.listForUser(uid);
      assert.ok(userFeed.some((n) => n.type === 'payout_completed' && n.providerConfirmed === true));
      assert.ok(userFeed.some((n) => n.type === 'payout_failed'));
    });
  } finally {
    if (prevSecret === undefined) {
      delete process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET;
    } else {
      process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET = prevSecret;
    }
  }
});

test('Security Audit [Reward Manipulation & Playback Replay Defense]', async () => {
  rewardEngineService.__resetForTests();
  playbackTrackingService.__resetForTests();

  const uid = 'viewer_tamper_1';
  const session = await playbackTrackingService.startSession({
    userId: uid,
    profileId: 'p1',
    contentId: 'movie_1',
    contentType: 'movie',
    durationSeconds: 3600,
    now: new Date('2026-12-10T12:00:00.000Z'),
  });

  // Legitimate 20s heartbeat
  const h1 = await playbackTrackingService.recordEvent({
    sessionId: session.id,
    userId: uid,
    eventType: 'heartbeat',
    clientEventId: 'replay_evt_1',
    positionSeconds: 20,
    isForeground: true,
    isPlaying: true,
    isBuffering: false,
    now: new Date('2026-12-10T12:00:20.000Z'),
  });
  assert.equal(h1.duplicate, false);
  assert.equal(h1.session.eligibleSecondsAccrued, 20);

  // Replay exact same clientEventId -> rejected as duplicate, zero extra time
  const h1Replay = await playbackTrackingService.recordEvent({
    sessionId: session.id,
    userId: uid,
    eventType: 'heartbeat',
    clientEventId: 'replay_evt_1',
    positionSeconds: 40,
    isForeground: true,
    isPlaying: true,
    isBuffering: false,
    now: new Date('2026-12-10T12:00:40.000Z'),
  });
  assert.equal(h1Replay.duplicate, true);
  assert.equal(h1Replay.session.eligibleSecondsAccrued, 20);

  // Cross-user playback hijacking attempt -> 403 FORBIDDEN
  await assert.rejects(
    () =>
      playbackTrackingService.recordEvent({
        sessionId: session.id,
        userId: 'other_attacker_uid',
        eventType: 'heartbeat',
        clientEventId: 'hijack_evt',
        positionSeconds: 40,
        isForeground: true,
        isPlaying: true,
        isBuffering: false,
        now: new Date('2026-12-10T12:00:40.000Z'),
      }),
    /another viewer session/i
  );

  // Reward pool cap > 25% strictly blocked
  await assert.rejects(
    () =>
      rewardEngineService.saveDraftOrSubmitBudget({
        monthKey: '2026-12',
        collectedNetAdRevenuePaise: 100_000_000,
        rewardPoolPercentBps: 2_600,
        viewerMinutes: [],
        actorUid: 'finance_1',
      }),
    /25\.00%/
  );
});
