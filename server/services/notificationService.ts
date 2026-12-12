import crypto from 'node:crypto';
import type {
  PlatformNotificationRecord,
  PlatformNotificationType,
} from '../../shared/contracts';
import { getFirestoreAdmin } from '../config/firebaseAdmin';
import { AppHttpError } from '../types/express';

export const ALLOWED_NOTIFICATION_TYPES: ReadonlySet<PlatformNotificationType> = new Set([
  'new_content',
  'new_episode',
  'reward_rate_published',
  'reward_credited',
  'withdrawal_received',
  'payout_completed',
  'payout_failed',
  'account_verification',
  'policy_changes',
]);

const notificationsStore: PlatformNotificationRecord[] = [];
const userReadBroadcastIds = new Map<string, Set<string>>();

function seedInitialBroadcastNotifications(): void {
  if (notificationsStore.length > 0) return;
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();

  const initial: PlatformNotificationRecord[] = [
    {
      id: 'ntf_seed_new_content',
      userId: null,
      type: 'new_content',
      title: 'Now Streaming on MATINIXX',
      message: 'Watch newly published free ad-supported films and MATINIXX Originals in Full HD.',
      actionUrl: '/movies',
      isSandbox: false,
      isRead: false,
      createdAt: hoursAgo(2),
    },
    {
      id: 'ntf_seed_new_episode',
      userId: null,
      type: 'new_episode',
      title: 'New Web Series Episodes Available',
      message: 'Fresh episodes are live across Drama, Thriller, and Sci-Fi series—free with ads.',
      actionUrl: '/web-series',
      isSandbox: false,
      isRead: false,
      createdAt: hoursAgo(8),
    },
    {
      id: 'ntf_seed_rate_published',
      userId: null,
      type: 'reward_rate_published',
      title: 'Previous Monthly Watch & Earn Rate Published',
      message:
        'The closed cycle monthly reward rate snapshot is published on the Watch & Earn Transparency ledger. Earnings vary monthly from collected net ad revenue.',
      actionUrl: '/watch-and-earn',
      isSandbox: true,
      isRead: false,
      createdAt: hoursAgo(18),
    },
    {
      id: 'ntf_seed_policy',
      userId: null,
      type: 'policy_changes',
      title: 'Watch & Earn Fair-Play & Payout Transparency Policy',
      message:
        'MATINIXX rewards verified watch time only (never ad clicks). Payouts are strictly marked completed only after verified payment provider confirmation.',
      actionUrl: '/terms',
      isSandbox: false,
      isRead: false,
      createdAt: hoursAgo(36),
    },
  ];
  notificationsStore.push(...initial);
}

seedInitialBroadcastNotifications();

export const notificationService = {
  /**
   * Creates a server-verified notification for a specific user (userId) or global broadcast (userId: null).
   *
   * CRITICAL INTEGRITY RULE:
   * Never send false notifications or claim a payout succeeded until confirmed by the payment provider.
   * Calling this with type === 'payout_completed' without providerConfirmed === true is strictly rejected.
   */
  async emitNotification(input: {
    userId: string | null;
    type: PlatformNotificationType;
    title: string;
    message: string;
    actionUrl?: string;
    referenceId?: string;
    providerConfirmed?: boolean;
    isSandbox?: boolean;
  }): Promise<PlatformNotificationRecord> {
    if (!ALLOWED_NOTIFICATION_TYPES.has(input.type)) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported notification type "${input.type}".`);
    }

    if (input.type === 'payout_completed' && input.providerConfirmed !== true) {
      throw new AppHttpError(
        409,
        'VALIDATION_ERROR',
        'Payout completion notifications can only be emitted after verified payment provider confirmation.'
      );
    }

    const title = input.title.trim().slice(0, 140);
    const message = input.message.trim().slice(0, 500);
    if (!title || !message) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'Notification title and message are required.');
    }

    const record: PlatformNotificationRecord = {
      id: `ntf_${crypto.randomBytes(8).toString('hex')}`,
      userId: input.userId,
      type: input.type,
      title,
      message,
      actionUrl: input.actionUrl?.trim().slice(0, 200),
      referenceId: input.referenceId?.trim().slice(0, 120),
      providerConfirmed: input.type === 'payout_completed' ? true : input.providerConfirmed,
      isSandbox: input.isSandbox ?? false,
      isRead: false,
      createdAt: new Date().toISOString(),
    };

    notificationsStore.unshift(record);
    if (notificationsStore.length > 500) notificationsStore.pop();

    const db = getFirestoreAdmin();
    if (db) {
      if (record.userId) {
        await db
          .collection('users')
          .doc(record.userId)
          .collection('notifications')
          .doc(record.id)
          .set(record)
          .catch(() => {});
      } else {
        await db.collection('platform_notifications').doc(record.id).set(record).catch(() => {});
      }
    }

    return { ...record };
  },

  /**
   * Safe helper specifically for payout lifecycle notifications.
   * Ensures sandbox payouts are always labelled explicitly as Sandbox Test Mode and live payouts require provider confirmation.
   */
  async emitPayoutNotification(input: {
    userId: string;
    status: 'withdrawal_received' | 'payout_completed' | 'payout_failed';
    amountLabel: string;
    referenceId: string;
    providerConfirmed: boolean;
    isSandbox: boolean;
    reason?: string;
  }): Promise<PlatformNotificationRecord> {
    if (input.status === 'payout_completed') {
      if (!input.providerConfirmed) {
        throw new AppHttpError(
          409,
          'VALIDATION_ERROR',
          'Refused to send payout_completed notification without verified payment provider confirmation.'
        );
      }
      return this.emitNotification({
        userId: input.userId,
        type: 'payout_completed',
        title: input.isSandbox
          ? 'Sandbox Payout Confirmed (Test Mode Only)'
          : 'Payout Confirmed by Payment Provider',
        message: input.isSandbox
          ? `Sandbox payout ${input.referenceId} (${input.amountLabel}) confirmed via verified webhook/reconciliation in Sandbox Test Mode. No real bank transfer occurred.`
          : `Your payout of ${input.amountLabel} (Ref: ${input.referenceId}) has been confirmed as completed by our payment provider.`,
        actionUrl: '/wallet',
        referenceId: input.referenceId,
        providerConfirmed: true,
        isSandbox: input.isSandbox,
      });
    }

    if (input.status === 'payout_failed') {
      return this.emitNotification({
        userId: input.userId,
        type: 'payout_failed',
        title: 'Withdrawal Could Not Be Completed — Balance Restored',
        message: `Withdrawal ${input.referenceId} (${input.amountLabel}) did not succeed${
          input.reason ? ` (${input.reason})` : ''
        }. Reserved funds have been returned to your available wallet balance.`,
        actionUrl: '/wallet',
        referenceId: input.referenceId,
        providerConfirmed: input.providerConfirmed,
        isSandbox: input.isSandbox,
      });
    }

    return this.emitNotification({
      userId: input.userId,
      type: 'withdrawal_received',
      title: 'Withdrawal Request Received',
      message: `Your withdrawal request for ${input.amountLabel} (Ref: ${input.referenceId}) is queued for compliance review${
        input.isSandbox ? ' (Sandbox Test Mode)' : ''
      }.`,
      actionUrl: '/wallet',
      referenceId: input.referenceId,
      isSandbox: input.isSandbox,
    });
  },

  listForUser(userId: string | null, limit = 100): PlatformNotificationRecord[] {
    seedInitialBroadcastNotifications();
    const readBroadcastSet = userId ? userReadBroadcastIds.get(userId) : undefined;
    return notificationsStore
      .filter((n) => n.userId === null || (userId !== null && n.userId === userId))
      .slice(0, limit)
      .map((n) => ({
        ...n,
        isRead: n.userId === null ? Boolean(readBroadcastSet?.has(n.id)) : n.isRead,
      }));
  },

  markRead(notificationId: string, userId: string): PlatformNotificationRecord | null {
    const target = notificationsStore.find(
      (n) => n.id === notificationId && (n.userId === userId || n.userId === null)
    );
    if (!target) return null;

    if (target.userId === null) {
      const set = userReadBroadcastIds.get(userId) || new Set<string>();
      set.add(target.id);
      userReadBroadcastIds.set(userId, set);
      return { ...target, isRead: true };
    }

    target.isRead = true;
    return { ...target };
  },

  markAllRead(userId: string): number {
    let count = 0;
    const set = userReadBroadcastIds.get(userId) || new Set<string>();
    for (const n of notificationsStore) {
      if (n.userId === userId && !n.isRead) {
        n.isRead = true;
        count += 1;
      } else if (n.userId === null && !set.has(n.id)) {
        set.add(n.id);
        count += 1;
      }
    }
    userReadBroadcastIds.set(userId, set);
    return count;
  },

  __resetForTests(): void {
    notificationsStore.length = 0;
    userReadBroadcastIds.clear();
  },
};
