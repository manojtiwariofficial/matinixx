import crypto from 'node:crypto';
import {
  MAX_REWARD_POOL_PERCENT_BPS,
  MICRO_PAISE_PER_INR,
  MICRO_PAISE_PER_PAISE,
  PAISE_PER_INR,
  type EligibleWatchMinuteRecord,
  type MonthlyRewardRateSnapshot,
  type RewardBudgetRecord,
} from '../../shared/contracts';
import { getFirestoreAdmin } from '../config/firebaseAdmin';
import { AppHttpError } from '../types/express';

const WATCH_AND_EARN_DISCLAIMER =
  'Rewards are dynamic monthly distributions funded strictly from approved collected net advertising revenue. Earnings are not guaranteed and vary each month based on net collected ad revenue and total verified watch time. Ad clicks and ad interactions are never rewarded.';

/**
 * Pure decimal-safe integer calculation:
 * Reward Pool (paise) = floor(collectedNetAdRevenuePaise * rewardPoolPercentBps / 10000)
 */
export function calculateMonthlyRewardPoolPaise(
  collectedNetAdRevenuePaise: number,
  rewardPoolPercentBps: number
): number {
  if (!Number.isInteger(collectedNetAdRevenuePaise) || collectedNetAdRevenuePaise < 0) {
    throw new AppHttpError(400, 'VALIDATION_ERROR', 'Collected net ad revenue must be a non-negative integer in paise.');
  }
  if (
    !Number.isInteger(rewardPoolPercentBps) ||
    rewardPoolPercentBps < 0 ||
    rewardPoolPercentBps > MAX_REWARD_POOL_PERCENT_BPS
  ) {
    throw new AppHttpError(
      400,
      'VALIDATION_ERROR',
      `Reward pool percentage must be between 0% and ${(MAX_REWARD_POOL_PERCENT_BPS / 100).toFixed(2)}% (${MAX_REWARD_POOL_PERCENT_BPS} bps).`
    );
  }
  if (collectedNetAdRevenuePaise === 0 || rewardPoolPercentBps === 0) return 0;
  const result = (BigInt(collectedNetAdRevenuePaise) * BigInt(rewardPoolPercentBps)) / 10_000n;
  return Number(result);
}

/**
 * Pure decimal-safe integer rate calculation (micro-paise per eligible minute):
 * Monthly Reward Rate = floor((rewardPoolPaise * 10_000) / totalEligibleWatchMinutes)
 * Handles zero watch minutes and zero reward pool safely without division by zero.
 */
export function calculateMonthlyRateMicroPaise(
  rewardPoolPaise: number,
  totalEligibleWatchMinutes: number
): number {
  if (!Number.isInteger(rewardPoolPaise) || rewardPoolPaise < 0) {
    throw new AppHttpError(400, 'VALIDATION_ERROR', 'Reward pool must be a non-negative integer in paise.');
  }
  if (!Number.isInteger(totalEligibleWatchMinutes) || totalEligibleWatchMinutes < 0) {
    throw new AppHttpError(400, 'VALIDATION_ERROR', 'Total eligible watch minutes must be a non-negative integer.');
  }
  if (rewardPoolPaise === 0 || totalEligibleWatchMinutes === 0) {
    return 0;
  }
  const numerator = BigInt(rewardPoolPaise) * BigInt(MICRO_PAISE_PER_PAISE);
  const rate = numerator / BigInt(totalEligibleWatchMinutes);
  return Number(rate);
}

/**
 * Pure decimal-safe integer viewer payout:
 * Viewer Reward (paise) = floor((viewerEligibleMinutes * rateMicroPaisePerMinute) / 10_000)
 * Guarantees sum(viewerRewards) <= rewardPoolPaise with zero float drift.
 */
export function calculateViewerRewardPaise(
  viewerEligibleMinutes: number,
  rateMicroPaisePerMinute: number
): number {
  if (!Number.isInteger(viewerEligibleMinutes) || viewerEligibleMinutes <= 0) return 0;
  if (!Number.isInteger(rateMicroPaisePerMinute) || rateMicroPaisePerMinute <= 0) return 0;
  const paise = (BigInt(viewerEligibleMinutes) * BigInt(rateMicroPaisePerMinute)) / BigInt(MICRO_PAISE_PER_PAISE);
  return Number(paise);
}

export function formatPaiseToInr(paise: number): string {
  const negative = paise < 0;
  const abs = Math.abs(Math.trunc(paise));
  const rupees = Math.floor(abs / PAISE_PER_INR);
  const remPaise = abs % PAISE_PER_INR;
  return `${negative ? '-' : ''}₹${rupees.toLocaleString('en-IN')}.${String(remPaise).padStart(2, '0')}`;
}

export function formatMicroPaiseRateToInr(rateMicroPaise: number): string {
  const safe = Math.max(0, Math.trunc(rateMicroPaise));
  const rupees = Math.floor(safe / MICRO_PAISE_PER_INR);
  const frac = String(safe % MICRO_PAISE_PER_INR).padStart(6, '0').slice(0, 4);
  return `₹${rupees}.${frac}/min`;
}

export interface MonthlyCalculationPreview {
  monthKey: string;
  collectedNetAdRevenuePaise: number;
  rewardPoolPercentBps: number;
  rewardPoolPaise: number;
  totalEligibleWatchMinutes: number;
  rateMicroPaisePerMinute: number;
  eligibleViewerCount: number;
  estimatedDistributedPaise: number;
  undistributedRemainderPaise: number;
  viewerAllocations: Array<{
    userId: string;
    eligibleMinutes: number;
    rewardPaise: number;
  }>;
}

export function previewMonthlyRewardCalculation(input: {
  monthKey: string;
  collectedNetAdRevenuePaise: number;
  rewardPoolPercentBps: number;
  viewerMinutes: Array<{ userId: string; eligibleMinutes: number }>;
}): MonthlyCalculationPreview {
  const rewardPoolPaise = calculateMonthlyRewardPoolPaise(
    input.collectedNetAdRevenuePaise,
    input.rewardPoolPercentBps
  );

  const normalizedViewers = input.viewerMinutes
    .filter((v) => Number.isInteger(v.eligibleMinutes) && v.eligibleMinutes > 0)
    .map((v) => ({ userId: v.userId, eligibleMinutes: v.eligibleMinutes }));

  const totalEligibleWatchMinutes = normalizedViewers.reduce((sum, v) => sum + v.eligibleMinutes, 0);
  const rateMicroPaisePerMinute = calculateMonthlyRateMicroPaise(rewardPoolPaise, totalEligibleWatchMinutes);

  const viewerAllocations = normalizedViewers.map((v) => ({
    userId: v.userId,
    eligibleMinutes: v.eligibleMinutes,
    rewardPaise: calculateViewerRewardPaise(v.eligibleMinutes, rateMicroPaisePerMinute),
  }));

  const estimatedDistributedPaise = viewerAllocations.reduce((sum, v) => sum + v.rewardPaise, 0);
  const undistributedRemainderPaise = Math.max(0, rewardPoolPaise - estimatedDistributedPaise);

  return {
    monthKey: input.monthKey,
    collectedNetAdRevenuePaise: input.collectedNetAdRevenuePaise,
    rewardPoolPercentBps: input.rewardPoolPercentBps,
    rewardPoolPaise,
    totalEligibleWatchMinutes,
    rateMicroPaisePerMinute,
    eligibleViewerCount: normalizedViewers.length,
    estimatedDistributedPaise,
    undistributedRemainderPaise,
    viewerAllocations,
  };
}

function buildSnapshotHash(snapshot: Omit<MonthlyRewardRateSnapshot, 'immutableHash'>): string {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        monthKey: snapshot.monthKey,
        collectedNetAdRevenuePaise: snapshot.collectedNetAdRevenuePaise,
        rewardPoolPercentBps: snapshot.rewardPoolPercentBps,
        rewardPoolPaise: snapshot.rewardPoolPaise,
        totalEligibleWatchMinutes: snapshot.totalEligibleWatchMinutes,
        rateMicroPaisePerMinute: snapshot.rateMicroPaisePerMinute,
        eligibleViewerCount: snapshot.eligibleViewerCount,
        publishedAt: snapshot.publishedAt,
      })
    )
    .digest('hex');
}

// ---------------------------------------------------------------------------
// Stateful Authoritative Reward Engine Store (Firestore Admin + Sample Seed)
// ---------------------------------------------------------------------------
const rewardBudgetsStore = new Map<string, RewardBudgetRecord>();
const publishedSnapshotsStore = new Map<string, MonthlyRewardRateSnapshot>();

function seedInitialPublishedSnapshotIfEmpty(): void {
  if (publishedSnapshotsStore.size > 0) return;

  const prevDate = new Date();
  prevDate.setUTCMonth(prevDate.getUTCMonth() - 1);
  const prevMonthKey = `${prevDate.getUTCFullYear()}-${String(prevDate.getUTCMonth() + 1).padStart(2, '0')}`;
  const publishedAt = new Date(Date.UTC(prevDate.getUTCFullYear(), prevDate.getUTCMonth() + 1, 2, 10, 0, 0)).toISOString();

  // Clearly labelled sample closed cycle for preview clarity:
  // ₹12,50,000 net ad revenue × 20% = ₹2,50,000 pool / 250,000 verified mins = ₹1.00/min
  const collectedNetAdRevenuePaise = 125_000_000;
  const rewardPoolPercentBps = 2_000; // 20.00%
  const rewardPoolPaise = calculateMonthlyRewardPoolPaise(collectedNetAdRevenuePaise, rewardPoolPercentBps);
  const totalEligibleWatchMinutes = 250_000;
  const rateMicroPaisePerMinute = calculateMonthlyRateMicroPaise(rewardPoolPaise, totalEligibleWatchMinutes);

  const baseSnapshot: Omit<MonthlyRewardRateSnapshot, 'immutableHash'> = {
    id: `rate_${prevMonthKey}`,
    monthKey: prevMonthKey,
    collectedNetAdRevenuePaise,
    rewardPoolPercentBps,
    rewardPoolPaise,
    totalEligibleWatchMinutes,
    rateMicroPaisePerMinute,
    eligibleViewerCount: 1_840,
    publishedBy: 'system_sandbox_seed',
    publishedAt,
    disclaimer: WATCH_AND_EARN_DISCLAIMER,
  };
  publishedSnapshotsStore.set(prevMonthKey, {
    ...baseSnapshot,
    immutableHash: buildSnapshotHash(baseSnapshot),
  });

  rewardBudgetsStore.set(prevMonthKey, {
    id: `budget_${prevMonthKey}`,
    monthKey: prevMonthKey,
    collectedNetAdRevenuePaise,
    rewardPoolPercentBps,
    rewardPoolPaise,
    totalEligibleWatchMinutes,
    rateMicroPaisePerMinute,
    estimatedDistributedPaise: rewardPoolPaise,
    undistributedRemainderPaise: 0,
    status: 'distributed',
    notes: 'Sample sandbox closed monthly cycle (demonstrates immutable published calculation).',
    preparedBy: 'system_sandbox_seed',
    approvedBy: 'system_sandbox_seed',
    approvedAt: publishedAt,
    publishedBy: 'system_sandbox_seed',
    publishedAt,
    distributedAt: publishedAt,
    createdAt: publishedAt,
    updatedAt: publishedAt,
  });
}

seedInitialPublishedSnapshotIfEmpty();

export const rewardEngineService = {
  getDisclaimer(): string {
    return WATCH_AND_EARN_DISCLAIMER;
  },

  listBudgets(): RewardBudgetRecord[] {
    seedInitialPublishedSnapshotIfEmpty();
    return Array.from(rewardBudgetsStore.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  },

  listPublishedSnapshots(): MonthlyRewardRateSnapshot[] {
    seedInitialPublishedSnapshotIfEmpty();
    return Array.from(publishedSnapshotsStore.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  },

  getLatestPublishedSnapshot(): MonthlyRewardRateSnapshot | null {
    const all = this.listPublishedSnapshots();
    return all[0] || null;
  },

  getSnapshotByMonth(monthKey: string): MonthlyRewardRateSnapshot | null {
    seedInitialPublishedSnapshotIfEmpty();
    return publishedSnapshotsStore.get(monthKey) || null;
  },

  async saveDraftOrSubmitBudget(input: {
    monthKey: string;
    collectedNetAdRevenuePaise: number;
    rewardPoolPercentBps: number;
    viewerMinutes: EligibleWatchMinuteRecord[];
    actorUid: string;
    submitForApproval?: boolean;
    notes?: string;
  }): Promise<{ budget: RewardBudgetRecord; preview: MonthlyCalculationPreview }> {
    if (!/^\d{4}-\d{2}$/.test(input.monthKey)) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'monthKey must use YYYY-MM format.');
    }

    // Immutability guard: published months can NEVER be altered retroactively
    if (publishedSnapshotsStore.has(input.monthKey)) {
      throw new AppHttpError(
        409,
        'VALIDATION_ERROR',
        `Month ${input.monthKey} already has an immutable published reward rate snapshot and cannot be modified retroactively.`
      );
    }

    const preview = previewMonthlyRewardCalculation({
      monthKey: input.monthKey,
      collectedNetAdRevenuePaise: input.collectedNetAdRevenuePaise,
      rewardPoolPercentBps: input.rewardPoolPercentBps,
      viewerMinutes: input.viewerMinutes.map((m) => ({
        userId: m.userId,
        eligibleMinutes: m.eligibleMinutes,
      })),
    });

    const now = new Date().toISOString();
    const existing = rewardBudgetsStore.get(input.monthKey);
    const budget: RewardBudgetRecord = {
      id: `budget_${input.monthKey}`,
      monthKey: input.monthKey,
      collectedNetAdRevenuePaise: preview.collectedNetAdRevenuePaise,
      rewardPoolPercentBps: preview.rewardPoolPercentBps,
      rewardPoolPaise: preview.rewardPoolPaise,
      totalEligibleWatchMinutes: preview.totalEligibleWatchMinutes,
      rateMicroPaisePerMinute: preview.rateMicroPaisePerMinute,
      estimatedDistributedPaise: preview.estimatedDistributedPaise,
      undistributedRemainderPaise: preview.undistributedRemainderPaise,
      status: input.submitForApproval ? 'pending_approval' : 'draft',
      notes: input.notes?.slice(0, 500),
      preparedBy: existing?.preparedBy || input.actorUid,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    rewardBudgetsStore.set(input.monthKey, budget);

    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('reward_budgets').doc(budget.id).set(budget, { merge: true }).catch(() => {});
    }

    return { budget, preview };
  },

  async approveAndPublishMonth(input: {
    monthKey: string;
    actorUid: string;
    eligibleViewerCount: number;
  }): Promise<{ budget: RewardBudgetRecord; snapshot: MonthlyRewardRateSnapshot }> {
    if (publishedSnapshotsStore.has(input.monthKey)) {
      throw new AppHttpError(
        409,
        'VALIDATION_ERROR',
        `Reward snapshot for ${input.monthKey} is already published and immutable.`
      );
    }

    const budget = rewardBudgetsStore.get(input.monthKey);
    if (!budget) {
      throw new AppHttpError(404, 'NOT_FOUND', `No reward budget found for month ${input.monthKey}.`);
    }

    const now = new Date().toISOString();
    const baseSnapshot: Omit<MonthlyRewardRateSnapshot, 'immutableHash'> = {
      id: `rate_${input.monthKey}`,
      monthKey: input.monthKey,
      collectedNetAdRevenuePaise: budget.collectedNetAdRevenuePaise,
      rewardPoolPercentBps: budget.rewardPoolPercentBps,
      rewardPoolPaise: budget.rewardPoolPaise,
      totalEligibleWatchMinutes: budget.totalEligibleWatchMinutes,
      rateMicroPaisePerMinute: budget.rateMicroPaisePerMinute,
      eligibleViewerCount: input.eligibleViewerCount,
      publishedBy: input.actorUid,
      publishedAt: now,
      disclaimer: WATCH_AND_EARN_DISCLAIMER,
    };

    const snapshot: MonthlyRewardRateSnapshot = {
      ...baseSnapshot,
      immutableHash: buildSnapshotHash(baseSnapshot),
    };

    const updatedBudget: RewardBudgetRecord = {
      ...budget,
      status: 'published',
      approvedBy: input.actorUid,
      approvedAt: now,
      publishedBy: input.actorUid,
      publishedAt: now,
      updatedAt: now,
    };

    publishedSnapshotsStore.set(input.monthKey, snapshot);
    rewardBudgetsStore.set(input.monthKey, updatedBudget);

    const db = getFirestoreAdmin();
    if (db) {
      await Promise.all([
        db.collection('monthly_reward_rates').doc(snapshot.id).create(snapshot).catch(() => {}),
        db.collection('reward_budgets').doc(updatedBudget.id).set(updatedBudget, { merge: true }).catch(() => {}),
      ]);
    }

    return { budget: updatedBudget, snapshot };
  },

  async markBudgetDistributed(monthKey: string): Promise<RewardBudgetRecord | null> {
    const budget = rewardBudgetsStore.get(monthKey);
    if (!budget) return null;
    const now = new Date().toISOString();
    const updated: RewardBudgetRecord = {
      ...budget,
      status: 'distributed',
      distributedAt: now,
      updatedAt: now,
    };
    rewardBudgetsStore.set(monthKey, updated);
    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('reward_budgets').doc(updated.id).set(updated, { merge: true }).catch(() => {});
    }
    return updated;
  },

  /** Exposed strictly for deterministic unit tests */
  __resetForTests(): void {
    rewardBudgetsStore.clear();
    publishedSnapshotsStore.clear();
  },
};
