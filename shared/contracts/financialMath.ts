import {
  LOCKED_POLICY_DEFAULTS,
  type AllocationCategory,
  type FinancialExpenseEntry,
  type ProfitAndLossSummary,
  type RevenueAllocationLine,
  type RewardPolicyVersion,
  type AdRevenueReportEntry,
} from './financialEngine';
import { MICRO_PAISE_PER_PAISE } from './watchAndEarn';

/**
 * Pure Decimal-Safe Financial Math Module (Zero Floating-Point Drift)
 *
 * Implements the exact MATINIXX Financial Engine formulas using integer paise
 * (1 INR = 100 paise) and micro-paise rates (1 INR = 1,000,000 micro-paise,
 * 1 paise = 10,000 micro-paise) via BigInt floor/ROUND_DOWN arithmetic.
 */

export interface ContributionRevenueInput {
  grossRevenuePaise: number;
  applicableTaxesPaise: number;
  networkFeesPaise: number;
  refundsAndIvtAdjustmentsPaise: number;
  directDeliveryCostsPaise: number;
}

/**
 * Contribution Revenue =
 *   Gross Advertising Revenue
 *   - Applicable Taxes
 *   - Advertising Network Fees
 *   - Refunds & Invalid Traffic Adjustments
 *   - Direct Streaming & Delivery Costs
 * Floored at 0 paise so negative contribution never funds viewer pools.
 */
export function calculateContributionRevenuePaise(input: ContributionRevenueInput): number {
  const gross = Math.max(0, Math.trunc(input.grossRevenuePaise));
  const taxes = Math.max(0, Math.trunc(input.applicableTaxesPaise));
  const fees = Math.max(0, Math.trunc(input.networkFeesPaise));
  const refunds = Math.max(0, Math.trunc(input.refundsAndIvtAdjustmentsPaise));
  const delivery = Math.max(0, Math.trunc(input.directDeliveryCostsPaise));
  const net = gross - taxes - fees - refunds - delivery;
  return Math.max(0, net);
}

/**
 * Validates that the 6 locked financial policy allocations total EXACTLY 100.00% (10,000 bps)
 * and that Viewer Reward Pool never exceeds the statutory 25.00% cap (2,500 bps).
 */
export function validatePolicyAllocationsBps(policy: {
  viewerPoolPercentBps: number;
  companyOperationsPercentBps: number;
  contentAcquisitionPercentBps: number;
  technologyDevelopmentPercentBps: number;
  companyProfitTargetPercentBps: number;
  emergencyReservePercentBps: number;
}): { valid: boolean; totalBps: number; error?: string } {
  const fields = [
    policy.viewerPoolPercentBps,
    policy.companyOperationsPercentBps,
    policy.contentAcquisitionPercentBps,
    policy.technologyDevelopmentPercentBps,
    policy.companyProfitTargetPercentBps,
    policy.emergencyReservePercentBps,
  ];
  if (fields.some((v) => !Number.isInteger(v) || v < 0)) {
    return { valid: false, totalBps: -1, error: 'All allocation percentages must be non-negative integers in basis points.' };
  }
  if (policy.viewerPoolPercentBps > LOCKED_POLICY_DEFAULTS.viewerPoolPercentBps) {
    return {
      valid: false,
      totalBps: fields.reduce((a, b) => a + b, 0),
      error: 'Viewer Reward Pool cannot exceed the locked 25.00% maximum cap.',
    };
  }
  const totalBps = fields.reduce((a, b) => a + b, 0);
  if (totalBps !== LOCKED_POLICY_DEFAULTS.totalAllocationBps) {
    return {
      valid: false,
      totalBps,
      error: `Revenue allocation percentages must total exactly 100.00% (currently ${(totalBps / 100).toFixed(2)}%).`,
    };
  }
  return { valid: true, totalBps };
}

/**
 * Exact equivalent of Python Decimal:
 *   calculate_daily_reward_pool(contribution_revenue) =
 *     (contribution_revenue * VIEWER_POOL_PERCENT).quantize(Decimal("0.01"), ROUND_DOWN)
 */
export function calculateDailyRewardPoolPaise(
  contributionRevenuePaise: number,
  viewerPoolPercentBps: number = LOCKED_POLICY_DEFAULTS.viewerPoolPercentBps
): number {
  if (!Number.isInteger(contributionRevenuePaise) || contributionRevenuePaise <= 0) return 0;
  if (!Number.isInteger(viewerPoolPercentBps) || viewerPoolPercentBps <= 0) return 0;
  return Number((BigInt(contributionRevenuePaise) * BigInt(viewerPoolPercentBps)) / 10_000n);
}

/**
 * Exact equivalent of Python Decimal:
 *   calculate_reward_rate(reward_pool, total_valid_minutes)
 * Returns integer micro-paise per eligible minute (1 INR = 1,000,000 micro-paise).
 * Safe when total_valid_minutes <= 0 (returns 0).
 */
export function calculateDynamicRewardRateMicroPaise(
  rewardPoolPaise: number,
  totalValidMinutes: number
): number {
  if (!Number.isInteger(rewardPoolPaise) || rewardPoolPaise <= 0) return 0;
  if (!Number.isInteger(totalValidMinutes) || totalValidMinutes <= 0) return 0;
  return Number((BigInt(rewardPoolPaise) * BigInt(MICRO_PAISE_PER_PAISE)) / BigInt(totalValidMinutes));
}

export interface ViewerDailyRewardInput {
  validMinutes: number;
  lockedRateMicroPaise: number;
  alreadyEarnedTodayPaise: number;
  remainingPoolPaise: number;
  dailyCashLimitPaise?: number;
}

export interface ViewerDailyRewardResult {
  proposedPaise: number;
  fundedPaise: number;
  dailyRemainingBeforePaise: number;
  dailyRemainingAfterPaise: number;
  poolRemainingAfterPaise: number;
  cappedByDailyLimit: boolean;
  cappedByPoolExhaustion: boolean;
}

/**
 * Exact equivalent of Python Decimal:
 *   daily_remaining = max(0, DAILY_CASH_LIMIT - already_earned_today)
 *   proposed = floor(valid_minutes * locked_rate)
 *   funded = min(proposed, daily_remaining, remaining_pool)
 */
export function calculateFundedViewerDailyReward(
  input: ViewerDailyRewardInput
): ViewerDailyRewardResult {
  const dailyLimit = Math.max(
    0,
    Math.trunc(input.dailyCashLimitPaise ?? LOCKED_POLICY_DEFAULTS.dailyCashLimitPaise)
  );
  const alreadyEarned = Math.max(0, Math.trunc(input.alreadyEarnedTodayPaise));
  const remainingPool = Math.max(0, Math.trunc(input.remainingPoolPaise));
  const validMinutes = Math.max(0, Math.trunc(input.validMinutes));
  const lockedRate = Math.max(0, Math.trunc(input.lockedRateMicroPaise));

  const dailyRemainingBeforePaise = Math.max(0, dailyLimit - alreadyEarned);
  const proposedPaise =
    validMinutes > 0 && lockedRate > 0
      ? Number((BigInt(validMinutes) * BigInt(lockedRate)) / BigInt(MICRO_PAISE_PER_PAISE))
      : 0;

  const fundedPaise = Math.min(proposedPaise, dailyRemainingBeforePaise, remainingPool);
  const cappedByDailyLimit = proposedPaise > dailyRemainingBeforePaise && dailyRemainingBeforePaise <= remainingPool;
  const cappedByPoolExhaustion = proposedPaise > remainingPool && remainingPool < dailyRemainingBeforePaise;

  return {
    proposedPaise,
    fundedPaise,
    dailyRemainingBeforePaise,
    dailyRemainingAfterPaise: Math.max(0, dailyRemainingBeforePaise - fundedPaise),
    poolRemainingAfterPaise: Math.max(0, remainingPool - fundedPaise),
    cappedByDailyLimit,
    cappedByPoolExhaustion,
  };
}

/**
 * Computes the 6 canonical financial allocations (guaranteed sum === contributionRevenuePaise
 * with any 1–5 paise rounding dust placed cleanly in Emergency Reserve so allocations
 * reconcile to the exact paise).
 */
export function computeSixBucketAllocations(
  contributionRevenuePaise: number,
  policy: Pick<
    RewardPolicyVersion,
    | 'viewerPoolPercentBps'
    | 'companyOperationsPercentBps'
    | 'contentAcquisitionPercentBps'
    | 'technologyDevelopmentPercentBps'
    | 'companyProfitTargetPercentBps'
    | 'emergencyReservePercentBps'
  >,
  actualExpensesByBucket: Partial<Record<AllocationCategory, number>> = {}
): RevenueAllocationLine[] {
  const validation = validatePolicyAllocationsBps(policy);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid policy allocation percentages.');
  }

  const contribution = Math.max(0, Math.trunc(contributionRevenuePaise));
  const specs: Array<{ category: AllocationCategory; label: string; bps: number }> = [
    { category: 'viewer_reward_pool', label: 'Viewer Reward Pool', bps: policy.viewerPoolPercentBps },
    { category: 'company_operations', label: 'Company Operations', bps: policy.companyOperationsPercentBps },
    { category: 'content_acquisition', label: 'Content Acquisition', bps: policy.contentAcquisitionPercentBps },
    { category: 'technology_development', label: 'Technology & Development', bps: policy.technologyDevelopmentPercentBps },
    { category: 'company_profit_target', label: 'Company Profit Allocation Target', bps: policy.companyProfitTargetPercentBps },
    { category: 'emergency_reserve', label: 'Emergency Reserve', bps: policy.emergencyReservePercentBps },
  ];

  const baseAmounts = specs.map((s) =>
    Number((BigInt(contribution) * BigInt(s.bps)) / 10_000n)
  );
  const sumAllocated = baseAmounts.reduce((a, b) => a + b, 0);
  const roundingRemainder = Math.max(0, contribution - sumAllocated);
  if (roundingRemainder > 0) {
    baseAmounts[baseAmounts.length - 1] += roundingRemainder;
  }

  return specs.map((s, idx) => {
    const allocatedPaise = baseAmounts[idx];
    const actualExpensePaise = Math.max(0, Math.trunc(actualExpensesByBucket[s.category] ?? 0));
    const variancePaise = allocatedPaise - actualExpensePaise;
    const isOverrun =
      s.category !== 'company_profit_target' &&
      s.category !== 'emergency_reserve' &&
      actualExpensePaise > allocatedPaise;

    return {
      category: s.category,
      label: s.label,
      percentageBps: s.bps,
      allocatedPaise,
      actualExpensePaise,
      variancePaise,
      isOverrun,
    };
  });
}

/**
 * Computes full reconciled Profit & Loss statement separating:
 * - Estimated vs Reported vs Reconciled/Settled revenue
 * - Funded Contribution Revenue (ONLY reconciled + settled)
 * - 6 Allocation Buckets + Budget Overruns
 * - Actual Company Profit vs Target Profit Allocation (never misreporting target as actual)
 */
export function computeReconciledProfitAndLoss(input: {
  periodLabel: string;
  policy: RewardPolicyVersion;
  revenueReports: AdRevenueReportEntry[];
  expenses: FinancialExpenseEntry[];
  accruedViewerRewardsPaise: number;
  pendingWithdrawalsPaise: number;
  paidWithdrawalsPaise: number;
  ledgerBalanced: boolean;
}): ProfitAndLossSummary {
  let estimatedGrossAdRevenuePaise = 0;
  let reportedGrossAdRevenuePaise = 0;
  let reconciledAndSettledGrossPaise = 0;
  let totalTaxesAndDeductionsPaise = 0;
  let totalNetworkFeesPaise = 0;
  let totalRefundsAndIvtPaise = 0;
  let totalDirectDeliveryCostsPaise = 0;
  let fundedContributionRevenuePaise = 0;

  for (const r of input.revenueReports) {
    if (r.settlementStatus === 'estimated') {
      estimatedGrossAdRevenuePaise += r.grossRevenuePaise;
      continue;
    }
    if (r.settlementStatus === 'reported') {
      reportedGrossAdRevenuePaise += r.grossRevenuePaise;
      continue;
    }
    // Only reconciled and settled records are funded and eligible for contribution waterfall
    reconciledAndSettledGrossPaise += r.grossRevenuePaise;
    totalTaxesAndDeductionsPaise += r.applicableTaxesPaise;
    totalNetworkFeesPaise += r.networkFeesPaise;
    totalRefundsAndIvtPaise += r.refundsAndIvtAdjustmentsPaise;
    totalDirectDeliveryCostsPaise += r.directDeliveryCostsPaise;
    fundedContributionRevenuePaise += calculateContributionRevenuePaise({
      grossRevenuePaise: r.grossRevenuePaise,
      applicableTaxesPaise: r.applicableTaxesPaise,
      networkFeesPaise: r.networkFeesPaise,
      refundsAndIvtAdjustmentsPaise: r.refundsAndIvtAdjustmentsPaise,
      directDeliveryCostsPaise: r.directDeliveryCostsPaise,
    });
  }

  let directDeliveryExpensesPaise = 0;
  let operationsActualPaise = 0;
  let contentActualPaise = 0;
  let techActualPaise = 0;
  let reserveDrawdownPaise = 0;

  for (const e of input.expenses) {
    if (e.allocationBucket === 'direct_delivery') directDeliveryExpensesPaise += e.amountPaise;
    else if (e.allocationBucket === 'company_operations') operationsActualPaise += e.amountPaise;
    else if (e.allocationBucket === 'content_acquisition') contentActualPaise += e.amountPaise;
    else if (e.allocationBucket === 'technology_development') techActualPaise += e.amountPaise;
    else if (e.allocationBucket === 'emergency_reserve') reserveDrawdownPaise += e.amountPaise;
  }

  const accruedRewards = Math.max(0, Math.trunc(input.accruedViewerRewardsPaise));

  const allocations = computeSixBucketAllocations(fundedContributionRevenuePaise, input.policy, {
    viewer_reward_pool: accruedRewards,
    company_operations: operationsActualPaise,
    content_acquisition: contentActualPaise,
    technology_development: techActualPaise,
    company_profit_target: 0,
    emergency_reserve: reserveDrawdownPaise,
  });

  const viewerPoolLine = allocations.find((a) => a.category === 'viewer_reward_pool')!;
  const profitTargetLine = allocations.find((a) => a.category === 'company_profit_target')!;
  const reserveLine = allocations.find((a) => a.category === 'emergency_reserve')!;

  const totalOperatingExpensesPaise = operationsActualPaise + contentActualPaise + techActualPaise;
  const cdnAndDeliveryCostsPaise = totalDirectDeliveryCostsPaise + directDeliveryExpensesPaise;

  // Actual Company Profit = Funded Contribution Revenue - Accrued Viewer Rewards - Actual Operating/Content/Tech Expenses - Reserve Drawdowns
  const actualCompanyProfitPaise =
    fundedContributionRevenuePaise - accruedRewards - totalOperatingExpensesPaise - reserveDrawdownPaise;

  const actualProfitMarginPercent =
    fundedContributionRevenuePaise > 0
      ? Number(((actualCompanyProfitPaise / fundedContributionRevenuePaise) * 100).toFixed(2))
      : 0;

  const budgetOverrunTotalPaise = allocations.reduce(
    (sum, line) => sum + (line.isOverrun ? Math.abs(line.variancePaise) : 0),
    0
  );

  return {
    periodLabel: input.periodLabel,
    estimatedGrossAdRevenuePaise,
    reportedGrossAdRevenuePaise,
    reconciledAndSettledGrossPaise,
    totalTaxesAndDeductionsPaise,
    totalNetworkFeesPaise,
    totalRefundsAndIvtPaise,
    totalDirectDeliveryCostsPaise,
    fundedContributionRevenuePaise,
    allocations,
    totalAllocationBps: allocations.reduce((s, a) => s + a.percentageBps, 0),
    viewerRewardPoolFundedPaise: viewerPoolLine.allocatedPaise,
    accruedViewerRewardsPaise: accruedRewards,
    remainingRewardPoolPaise: Math.max(0, viewerPoolLine.allocatedPaise - accruedRewards),
    totalOperatingExpensesPaise,
    cdnAndDeliveryCostsPaise,
    targetProfitAllocationPaise: profitTargetLine.allocatedPaise,
    actualCompanyProfitPaise,
    actualProfitMarginPercent,
    budgetOverrunTotalPaise,
    hasBudgetOverrun: budgetOverrunTotalPaise > 0,
    pendingWithdrawalsPaise: Math.max(0, Math.trunc(input.pendingWithdrawalsPaise)),
    paidWithdrawalsPaise: Math.max(0, Math.trunc(input.paidWithdrawalsPaise)),
    emergencyReserveBalancePaise: Math.max(0, reserveLine.allocatedPaise - reserveDrawdownPaise),
    ledgerBalanced: input.ledgerBalanced,
    reconciliationNotice:
      'Only Reconciled and Settled advertising revenue funds Contribution Revenue and the 25% Viewer Reward Pool. Estimated and Reported revenue never generate cash reward liabilities. Actual Company Profit reflects real expenses and exposes any budget overruns.',
  };
}
