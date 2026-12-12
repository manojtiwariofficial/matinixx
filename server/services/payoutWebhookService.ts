import crypto from 'node:crypto';
import { AppHttpError } from '../types/express';
import { notificationService } from './notificationService';
import { platformModulesService } from './platformModulesService';
import { formatPaiseToInr } from './rewardEngineService';
import { walletLedgerService } from './walletLedgerService';

const MAX_WEBHOOK_AGE_SECONDS = 300; // 5-minute replay window
const processedWebhookEvents = new Set<string>();

export interface PayoutWebhookPayload {
  eventId: string;
  eventType: 'payout.processed' | 'payout.failed' | 'payout.reversed';
  withdrawalRequestId: string;
  providerReference: string;
  timestampSeconds: number;
  reason?: string;
}

/**
 * Generates an HMAC-SHA256 signature over `${timestampSeconds}.${rawBody}` using the configured webhook secret.
 */
export function computePayoutWebhookSignature(
  rawBody: string,
  timestampSeconds: number | string,
  secret: string
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestampSeconds}.${rawBody}`)
    .digest('hex');
}

/**
 * Verifies an incoming payment provider payout webhook signature in constant time and guards against replay attacks.
 */
export function verifyPayoutWebhookSignature(input: {
  rawBody: string;
  signatureHeader: string | undefined;
  timestampHeader: string | undefined;
  nowMs?: number;
}): void {
  const secret = process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET?.trim() || '';
  if (!secret) {
    throw new AppHttpError(
      503,
      'SERVICE_UNCONFIGURED',
      'PAYMENT_GATEWAY_WEBHOOK_SECRET is not configured on the server.'
    );
  }

  const sig = (input.signatureHeader || '').trim().replace(/^sha256=/i, '');
  const tsRaw = (input.timestampHeader || '').trim();
  const tsSec = Number(tsRaw);
  if (!sig || !Number.isFinite(tsSec) || tsSec <= 0) {
    throw new AppHttpError(401, 'UNAUTHORIZED', 'Missing payout webhook signature or timestamp header.');
  }

  const nowSec = Math.floor((input.nowMs ?? Date.now()) / 1000);
  if (Math.abs(nowSec - tsSec) > MAX_WEBHOOK_AGE_SECONDS) {
    throw new AppHttpError(
      401,
      'UNAUTHORIZED',
      'Payout webhook timestamp is outside the allowed 5-minute anti-replay window.'
    );
  }

  const expected = computePayoutWebhookSignature(input.rawBody, tsRaw, secret);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');

  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw new AppHttpError(401, 'UNAUTHORIZED', 'Invalid payout webhook HMAC signature.');
  }
}

export const payoutWebhookService = {
  async processVerifiedWebhook(payload: PayoutWebhookPayload): Promise<{
    duplicate: boolean;
    withdrawalId: string;
    status: string;
    notificationSent: boolean;
  }> {
    if (!payload.eventId || typeof payload.eventId !== 'string') {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'Webhook payload requires a valid eventId.');
    }
    if (
      payload.eventType !== 'payout.processed' &&
      payload.eventType !== 'payout.failed' &&
      payload.eventType !== 'payout.reversed'
    ) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported payout webhook eventType "${payload.eventType}".`);
    }

    // Strict event-ID replay protection
    if (processedWebhookEvents.has(payload.eventId)) {
      return {
        duplicate: true,
        withdrawalId: payload.withdrawalRequestId,
        status: 'replayed_ignored',
        notificationSent: false,
      };
    }

    const nextStatus =
      payload.eventType === 'payout.processed'
        ? 'paid'
        : payload.eventType === 'payout.reversed'
          ? 'reversed'
          : 'failed';

    const { request, payout } = await walletLedgerService.transitionWithdrawal({
      withdrawalId: payload.withdrawalRequestId,
      nextStatus,
      actorUid: 'payment_provider_webhook',
      reason: payload.reason,
    });

    if (payout && nextStatus === 'paid') {
      await walletLedgerService.reconcilePayout(payout.id, 'payment_provider_webhook');
    }

    processedWebhookEvents.add(payload.eventId);

    // Only emit payout_completed after verified provider webhook confirmation!
    await notificationService.emitPayoutNotification({
      userId: request.userId,
      status: nextStatus === 'paid' ? 'payout_completed' : 'payout_failed',
      amountLabel: formatPaiseToInr(request.amountPaise),
      referenceId: payload.providerReference || payout?.providerReference || request.id,
      providerConfirmed: true,
      isSandbox: request.payoutMode === 'sandbox_test',
      reason: payload.reason,
    });

    platformModulesService.logAudit({
      actorUid: 'payment_provider_webhook',
      actorEmail: 'webhook@provider',
      actorRole: 'finance_manager',
      action: `webhook_${payload.eventType.replace('.', '_')}`,
      resourceType: 'withdrawal_request',
      resourceId: request.id,
      summary: `Verified provider webhook (${payload.eventId}) transitioned withdrawal ${request.id} to ${nextStatus}.`,
    });

    return {
      duplicate: false,
      withdrawalId: request.id,
      status: request.status,
      notificationSent: true,
    };
  },

  __resetForTests(): void {
    processedWebhookEvents.clear();
  },
};
