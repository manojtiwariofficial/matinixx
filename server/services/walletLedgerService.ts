import crypto from 'node:crypto';
import {
  MIN_WITHDRAWAL_PAISE,
  type PayoutMethod,
  type PayoutTransactionRecord,
  type RewardLedgerRecord,
  type WalletBalanceRecord,
  type WithdrawalRequestRecord,
  type WithdrawalStatus,
} from '../../shared/contracts';
import { getFirestoreAdmin } from '../config/firebaseAdmin';
import { AppHttpError } from '../types/express';

const ledgerStore: RewardLedgerRecord[] = [];
const ledgerIdempotencyIndex = new Map<string, RewardLedgerRecord>();
const walletStore = new Map<string, WalletBalanceRecord>();
const withdrawalStore = new Map<string, WithdrawalRequestRecord>();
const withdrawalIdempotencyIndex = new Map<string, WithdrawalRequestRecord>();
const payoutStore = new Map<string, PayoutTransactionRecord>();

function createDefaultWallet(userId: string): WalletBalanceRecord {
  return {
    userId,
    currency: 'INR',
    totalLifetimeRewardsPaise: 0,
    pendingRewardsPaise: 0,
    availableBalancePaise: 0,
    reservedForWithdrawalPaise: 0,
    withdrawnPaise: 0,
    reversedPaise: 0,
    carryForwardPaise: 0,
    kycStatus: 'verified', // Sandbox test mode defaults verified for demo walkthroughs; live requires KYC provider verification
    payoutMode: 'sandbox_test',
    updatedAt: new Date().toISOString(),
  };
}

function getOrCreateWallet(userId: string): WalletBalanceRecord {
  const existing = walletStore.get(userId);
  if (existing) return existing;
  const created = createDefaultWallet(userId);
  walletStore.set(userId, created);
  return created;
}

function recomputeCarryForward(wallet: WalletBalanceRecord): void {
  wallet.carryForwardPaise =
    wallet.availableBalancePaise > 0 && wallet.availableBalancePaise < MIN_WITHDRAWAL_PAISE
      ? wallet.availableBalancePaise
      : 0;
}

const VALID_WITHDRAWAL_TRANSITIONS: Record<WithdrawalStatus, readonly WithdrawalStatus[]> = {
  pending: ['under_review', 'processing', 'rejected'],
  under_review: ['processing', 'rejected'],
  processing: ['paid', 'failed', 'reversed'],
  paid: ['reversed'],
  failed: [],
  reversed: [],
  rejected: [],
};

export const walletLedgerService = {
  getWallet(userId: string): WalletBalanceRecord {
    const wallet = getOrCreateWallet(userId);
    recomputeCarryForward(wallet);
    return { ...wallet };
  },

  listAllWallets(): WalletBalanceRecord[] {
    return Array.from(walletStore.values()).map((w) => ({ ...w }));
  },

  listUserLedger(userId: string, limit = 100): RewardLedgerRecord[] {
    return ledgerStore
      .filter((e) => e.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  },

  listAllLedger(limit = 200): RewardLedgerRecord[] {
    return [...ledgerStore]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  },

  async setUserKycStatus(userId: string, kycStatus: WalletBalanceRecord['kycStatus']): Promise<WalletBalanceRecord> {
    const wallet = getOrCreateWallet(userId);
    wallet.kycStatus = kycStatus;
    wallet.updatedAt = new Date().toISOString();
    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('wallet_balances').doc(userId).set(wallet, { merge: true }).catch(() => {});
    }
    return { ...wallet };
  },

  /**
   * Idempotently posts a monthly reward credit into the immutable ledger and updates wallet balances.
   */
  async creditMonthlyReward(input: {
    userId: string;
    monthKey: string;
    amountPaise: number;
    referenceId: string;
    actorUid: string;
    isSandbox?: boolean;
  }): Promise<{ entry: RewardLedgerRecord; duplicate: boolean }> {
    if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'Reward credit amount must be a positive integer in paise.');
    }

    const idempotencyKey = `reward_credit:${input.monthKey}:${input.userId}`;
    const existing = ledgerIdempotencyIndex.get(idempotencyKey);
    if (existing) {
      return { entry: existing, duplicate: true };
    }

    const wallet = getOrCreateWallet(input.userId);
    wallet.totalLifetimeRewardsPaise += input.amountPaise;
    wallet.availableBalancePaise += input.amountPaise;
    recomputeCarryForward(wallet);
    wallet.updatedAt = new Date().toISOString();

    const entry: RewardLedgerRecord = {
      id: `rl_${crypto.randomBytes(8).toString('hex')}`,
      userId: input.userId,
      monthKey: input.monthKey,
      entryType: 'monthly_reward_credit',
      amountPaise: input.amountPaise,
      balanceAfterPaise: wallet.availableBalancePaise,
      referenceId: input.referenceId,
      idempotencyKey,
      description: `Verified Watch & Earn monthly reward for ${input.monthKey}`,
      status: 'posted',
      isSandbox: input.isSandbox ?? true,
      createdBy: input.actorUid,
      createdAt: wallet.updatedAt,
    };

    ledgerStore.unshift(entry);
    ledgerIdempotencyIndex.set(idempotencyKey, entry);

    const db = getFirestoreAdmin();
    if (db) {
      await Promise.all([
        db.collection('reward_ledger').doc(entry.id).create(entry).catch(() => {}),
        db.collection('wallet_balances').doc(wallet.userId).set(wallet, { merge: true }).catch(() => {}),
      ]);
    }

    return { entry, duplicate: false };
  },

  /**
   * Idempotently posts a funded daily reward credit (enforcing daily cap externally and atomically updating Cash Wallet).
   */
  async creditDailyReward(input: {
    userId: string;
    cycleDate: string;
    cycleId: string;
    amountPaise: number;
    idempotencyKey: string;
    actorUid: string;
    description?: string;
    isSandbox?: boolean;
  }): Promise<{ entry: RewardLedgerRecord; duplicate: boolean }> {
    if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'Daily reward credit must be a positive integer in paise.');
    }
    const cleanKey = input.idempotencyKey.trim();
    const existing = ledgerIdempotencyIndex.get(cleanKey);
    if (existing) {
      return { entry: existing, duplicate: true };
    }

    const wallet = getOrCreateWallet(input.userId);
    wallet.totalLifetimeRewardsPaise += input.amountPaise;
    wallet.availableBalancePaise += input.amountPaise;
    recomputeCarryForward(wallet);
    wallet.updatedAt = new Date().toISOString();

    const entry: RewardLedgerRecord = {
      id: `rl_${crypto.randomBytes(8).toString('hex')}`,
      userId: input.userId,
      monthKey: input.cycleDate.slice(0, 7),
      entryType: 'monthly_reward_credit',
      amountPaise: input.amountPaise,
      balanceAfterPaise: wallet.availableBalancePaise,
      referenceId: input.cycleId,
      idempotencyKey: cleanKey,
      description:
        input.description || `Funded Watch & Earn daily cycle reward (${input.cycleDate})`,
      status: 'posted',
      isSandbox: input.isSandbox ?? true,
      createdBy: input.actorUid,
      createdAt: wallet.updatedAt,
    };

    ledgerStore.unshift(entry);
    ledgerIdempotencyIndex.set(cleanKey, entry);

    const db = getFirestoreAdmin();
    if (db) {
      await Promise.all([
        db.collection('reward_ledger').doc(entry.id).create(entry).catch(() => {}),
        db.collection('wallet_balances').doc(wallet.userId).set(wallet, { merge: true }).catch(() => {}),
      ]);
    }

    return { entry, duplicate: false };
  },

  /**
   * Reconciles a viewer's Cash Wallet against their immutable transaction ledger.
   * Formula: sum(ledger.amountPaise) === availableBalancePaise
   * and totalLifetimeRewardsPaise === available + reserved + withdrawn + reversed
   */
  reconcileWalletLedger(userId: string): {
    userId: string;
    ledgerNetAvailablePaise: number;
    walletAvailablePaise: number;
    walletReservedPaise: number;
    walletWithdrawnPaise: number;
    walletLifetimePaise: number;
    balanced: boolean;
  } {
    const wallet = getOrCreateWallet(userId);
    const userEntries = ledgerStore.filter((e) => e.userId === userId && e.status === 'posted');
    const ledgerNetAvailablePaise = userEntries.reduce((sum, e) => sum + e.amountPaise, 0);
    const accountingTotal =
      wallet.availableBalancePaise +
      wallet.reservedForWithdrawalPaise +
      wallet.withdrawnPaise +
      wallet.reversedPaise;
    const balanced =
      ledgerNetAvailablePaise === wallet.availableBalancePaise &&
      accountingTotal === wallet.totalLifetimeRewardsPaise;

    return {
      userId,
      ledgerNetAvailablePaise,
      walletAvailablePaise: wallet.availableBalancePaise,
      walletReservedPaise: wallet.reservedForWithdrawalPaise,
      walletWithdrawnPaise: wallet.withdrawnPaise,
      walletLifetimePaise: wallet.totalLifetimeRewardsPaise,
      balanced,
    };
  },

  async createWithdrawalRequest(input: {
    userId: string;
    amountPaise: number;
    method: PayoutMethod;
    upiId?: string;
    bankAccountHolder?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    idempotencyKey: string;
    minWithdrawalPaise?: number;
    maxWithdrawalPaise?: number;
    dailyWithdrawalLimitPaise?: number;
  }): Promise<{ request: WithdrawalRequestRecord; duplicate: boolean }> {
    const cleanIdem = input.idempotencyKey.trim();
    if (!cleanIdem || cleanIdem.length > 120) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'A valid idempotencyKey is required for withdrawal requests.');
    }

    const existingReq = withdrawalIdempotencyIndex.get(`${input.userId}:${cleanIdem}`);
    if (existingReq) {
      return { request: existingReq, duplicate: true };
    }

    const minLimit = input.minWithdrawalPaise ?? MIN_WITHDRAWAL_PAISE;
    const maxLimit = input.maxWithdrawalPaise ?? 1_000_000; // ₹10,000 default
    const dailyLimit = input.dailyWithdrawalLimitPaise ?? 1_000_000;

    if (!Number.isInteger(input.amountPaise) || input.amountPaise < minLimit) {
      throw new AppHttpError(
        400,
        'VALIDATION_ERROR',
        `Minimum withdrawal amount is ₹${(minLimit / 100).toFixed(2)} (${minLimit} paise). Balances below minimum carry forward automatically.`
      );
    }

    if (input.amountPaise > maxLimit) {
      throw new AppHttpError(
        400,
        'VALIDATION_ERROR',
        `Single withdrawal cannot exceed configured maximum of ₹${(maxLimit / 100).toFixed(2)}.`
      );
    }

    const todayKey = new Date().toISOString().slice(0, 10);
    const requestedTodayPaise = Array.from(withdrawalStore.values())
      .filter(
        (w) =>
          w.userId === input.userId &&
          w.createdAt.slice(0, 10) === todayKey &&
          w.status !== 'failed' &&
          w.status !== 'rejected' &&
          w.status !== 'reversed'
      )
      .reduce((sum, w) => sum + w.amountPaise, 0);

    if (requestedTodayPaise + input.amountPaise > dailyLimit) {
      throw new AppHttpError(
        400,
        'VALIDATION_ERROR',
        `Daily withdrawal limit of ₹${(dailyLimit / 100).toFixed(2)} exceeded.`
      );
    }

    const wallet = getOrCreateWallet(input.userId);
    if (wallet.kycStatus !== 'verified') {
      throw new AppHttpError(
        403,
        'FORBIDDEN',
        `KYC verification is required before requesting cash withdrawals (current status: ${wallet.kycStatus}).`
      );
    }

    if (wallet.availableBalancePaise < input.amountPaise) {
      throw new AppHttpError(
        400,
        'VALIDATION_ERROR',
        'Insufficient available cash balance for this withdrawal request.'
      );
    }

    let upiId: string | undefined;
    let bankAccountHolder: string | undefined;
    let bankAccountLast4: string | undefined;
    let bankIfsc: string | undefined;

    if (input.method === 'upi') {
      const cleanedUpi = (input.upiId || '').trim();
      if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,40}$/.test(cleanedUpi)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Provide a valid UPI ID (e.g., viewer@upi).');
      }
      upiId = cleanedUpi;
    } else if (input.method === 'bank_transfer') {
      bankAccountHolder = (input.bankAccountHolder || '').trim();
      const digits = (input.bankAccountNumber || '').replace(/\s+/g, '');
      bankIfsc = (input.bankIfsc || '').trim().toUpperCase();
      if (bankAccountHolder.length < 2 || bankAccountHolder.length > 100) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Provide the bank account holder name.');
      }
      if (!/^\d{9,18}$/.test(digits)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Bank account number must be 9 to 18 digits.');
      }
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankIfsc)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Provide a valid 11-character Indian IFSC code.');
      }
      // Never store raw full bank account numbers in client-readable request documents
      bankAccountLast4 = digits.slice(-4);
    } else {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'Payout method must be upi or bank_transfer.');
    }

    // Reserve balance atomically before creating request (synchronous before any await to guarantee single-threaded atomicity)
    const now = new Date().toISOString();
    wallet.availableBalancePaise -= input.amountPaise;
    wallet.reservedForWithdrawalPaise += input.amountPaise;
    recomputeCarryForward(wallet);
    wallet.updatedAt = now;

    // Simple fraud heuristic: rapid multiple pending withdrawals
    const recentPending = Array.from(withdrawalStore.values()).filter(
      (w) => w.userId === input.userId && (w.status === 'pending' || w.status === 'under_review')
    ).length;
    const fraudFlags = recentPending >= 2 ? ['rapid_withdrawal'] : [];
    const fraudRiskScore = recentPending >= 2 ? 65 : 10;

    const request: WithdrawalRequestRecord = {
      id: `wd_${crypto.randomBytes(8).toString('hex')}`,
      userId: input.userId,
      amountPaise: input.amountPaise,
      currency: 'INR',
      method: input.method,
      upiId,
      bankAccountHolder,
      bankAccountLast4,
      bankIfsc,
      status: fraudRiskScore >= 50 ? 'under_review' : 'pending',
      kycVerifiedAtRequest: true,
      fraudRiskScore,
      fraudFlags,
      idempotencyKey: cleanIdem,
      payoutMode: wallet.payoutMode,
      createdAt: now,
      updatedAt: now,
    };

    const ledgerEntry: RewardLedgerRecord = {
      id: `rl_${crypto.randomBytes(8).toString('hex')}`,
      userId: input.userId,
      entryType: 'withdrawal_reservation',
      amountPaise: -input.amountPaise,
      balanceAfterPaise: wallet.availableBalancePaise,
      referenceId: request.id,
      idempotencyKey: `wd_reserve:${request.id}`,
      description: `Balance reserved for ${input.method === 'upi' ? 'UPI' : 'Bank'} withdrawal (${wallet.payoutMode === 'sandbox_test' ? 'Sandbox Test Mode' : 'Live'})`,
      status: 'posted',
      isSandbox: wallet.payoutMode === 'sandbox_test',
      createdBy: input.userId,
      createdAt: now,
    };

    withdrawalStore.set(request.id, request);
    withdrawalIdempotencyIndex.set(`${input.userId}:${cleanIdem}`, request);
    ledgerStore.unshift(ledgerEntry);
    ledgerIdempotencyIndex.set(ledgerEntry.idempotencyKey, ledgerEntry);

    const db = getFirestoreAdmin();
    if (db) {
      await Promise.all([
        db.collection('withdrawal_requests').doc(request.id).set(request).catch(() => {}),
        db.collection('reward_ledger').doc(ledgerEntry.id).create(ledgerEntry).catch(() => {}),
        db.collection('wallet_balances').doc(wallet.userId).set(wallet, { merge: true }).catch(() => {}),
      ]);
    }

    return { request, duplicate: false };
  },

  async transitionWithdrawal(input: {
    withdrawalId: string;
    nextStatus: WithdrawalStatus;
    actorUid: string;
    reason?: string;
  }): Promise<{ request: WithdrawalRequestRecord; payout?: PayoutTransactionRecord }> {
    const req = withdrawalStore.get(input.withdrawalId);
    if (!req) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Withdrawal request not found.');
    }

    const allowed = VALID_WITHDRAWAL_TRANSITIONS[req.status];
    if (!allowed.includes(input.nextStatus)) {
      throw new AppHttpError(
        409,
        'VALIDATION_ERROR',
        `Invalid withdrawal status transition from "${req.status}" to "${input.nextStatus}".`
      );
    }

    const wallet = getOrCreateWallet(req.userId);
    const now = new Date().toISOString();
    req.status = input.nextStatus;
    req.reviewedBy = input.actorUid;
    req.reviewedAt = now;
    req.updatedAt = now;
    if (input.reason) {
      req.rejectionReason = input.reason.slice(0, 300);
    }

    let payout: PayoutTransactionRecord | undefined;

    if (input.nextStatus === 'processing' || input.nextStatus === 'paid') {
      const existingPayout = req.payoutTransactionId ? payoutStore.get(req.payoutTransactionId) : undefined;
      if (!existingPayout) {
        payout = {
          id: `pay_${crypto.randomBytes(8).toString('hex')}`,
          withdrawalRequestId: req.id,
          userId: req.userId,
          amountPaise: req.amountPaise,
          currency: 'INR',
          method: req.method,
          provider: 'sandbox_payout_simulator',
          providerReference: `SBX-PAY-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
          status: input.nextStatus === 'paid' ? 'paid' : 'processing',
          isSandbox: true,
          reconciled: false,
          createdAt: now,
          updatedAt: now,
        };
        req.payoutTransactionId = payout.id;
        payoutStore.set(payout.id, payout);
      } else {
        existingPayout.status = input.nextStatus === 'paid' ? 'paid' : 'processing';
        existingPayout.updatedAt = now;
        payout = existingPayout;
      }

      if (input.nextStatus === 'paid') {
        wallet.reservedForWithdrawalPaise = Math.max(0, wallet.reservedForWithdrawalPaise - req.amountPaise);
        wallet.withdrawnPaise += req.amountPaise;
        wallet.updatedAt = now;

        const paidEntry: RewardLedgerRecord = {
          id: `rl_${crypto.randomBytes(8).toString('hex')}`,
          userId: req.userId,
          entryType: 'withdrawal_paid',
          amountPaise: 0,
          balanceAfterPaise: wallet.availableBalancePaise,
          referenceId: payout.id,
          idempotencyKey: `wd_paid:${req.id}`,
          description: `Sandbox test payout completed (${payout.providerReference}) — no real bank funds transferred in sandbox mode`,
          status: 'posted',
          isSandbox: true,
          createdBy: input.actorUid,
          createdAt: now,
        };
        if (!ledgerIdempotencyIndex.has(paidEntry.idempotencyKey)) {
          ledgerStore.unshift(paidEntry);
          ledgerIdempotencyIndex.set(paidEntry.idempotencyKey, paidEntry);
        }
      }
    } else if (input.nextStatus === 'rejected' || input.nextStatus === 'failed' || input.nextStatus === 'reversed') {
      // Release reserved funds back to available balance (or reverse paid withdrawal)
      if (wallet.reservedForWithdrawalPaise >= req.amountPaise) {
        wallet.reservedForWithdrawalPaise -= req.amountPaise;
      } else if (input.nextStatus === 'reversed' && wallet.withdrawnPaise >= req.amountPaise) {
        wallet.withdrawnPaise -= req.amountPaise;
        wallet.reversedPaise += req.amountPaise;
      }
      wallet.availableBalancePaise += req.amountPaise;
      recomputeCarryForward(wallet);
      wallet.updatedAt = now;

      const releaseEntry: RewardLedgerRecord = {
        id: `rl_${crypto.randomBytes(8).toString('hex')}`,
        userId: req.userId,
        entryType: 'withdrawal_release',
        amountPaise: req.amountPaise,
        balanceAfterPaise: wallet.availableBalancePaise,
        referenceId: req.id,
        idempotencyKey: `wd_release:${req.id}:${input.nextStatus}`,
        description: `Reserved funds returned to available balance (${input.nextStatus}${input.reason ? `: ${input.reason}` : ''})`,
        status: 'posted',
        isSandbox: true,
        createdBy: input.actorUid,
        createdAt: now,
      };
      if (!ledgerIdempotencyIndex.has(releaseEntry.idempotencyKey)) {
        ledgerStore.unshift(releaseEntry);
        ledgerIdempotencyIndex.set(releaseEntry.idempotencyKey, releaseEntry);
      }

      if (req.payoutTransactionId) {
        const existingPayout = payoutStore.get(req.payoutTransactionId);
        if (existingPayout) {
          existingPayout.status = input.nextStatus === 'reversed' ? 'reversed' : 'failed';
          existingPayout.updatedAt = now;
          payout = existingPayout;
        }
      }
    }

    const db = getFirestoreAdmin();
    if (db) {
      await Promise.all([
        db.collection('withdrawal_requests').doc(req.id).set(req, { merge: true }).catch(() => {}),
        db.collection('wallet_balances').doc(wallet.userId).set(wallet, { merge: true }).catch(() => {}),
        ...(payout ? [db.collection('payout_transactions').doc(payout.id).set(payout, { merge: true }).catch(() => {})] : []),
      ]);
    }

    return { request: { ...req }, payout: payout ? { ...payout } : undefined };
  },

  async reconcilePayout(payoutId: string, actorUid: string): Promise<PayoutTransactionRecord> {
    const payout = payoutStore.get(payoutId);
    if (!payout) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Payout transaction not found.');
    }
    const now = new Date().toISOString();
    payout.reconciled = true;
    payout.reconciledBy = actorUid;
    payout.reconciledAt = now;
    payout.updatedAt = now;
    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('payout_transactions').doc(payout.id).set(payout, { merge: true }).catch(() => {});
    }
    return { ...payout };
  },

  listUserWithdrawals(userId: string): WithdrawalRequestRecord[] {
    return Array.from(withdrawalStore.values())
      .filter((w) => w.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  listAllWithdrawals(): WithdrawalRequestRecord[] {
    return Array.from(withdrawalStore.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  listAllPayouts(): PayoutTransactionRecord[] {
    return Array.from(payoutStore.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  __resetForTests(): void {
    ledgerStore.length = 0;
    ledgerIdempotencyIndex.clear();
    walletStore.clear();
    withdrawalStore.clear();
    withdrawalIdempotencyIndex.clear();
    payoutStore.clear();
  },
};
