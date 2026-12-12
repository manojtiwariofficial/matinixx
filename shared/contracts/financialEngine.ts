/**
 * MATINIXX Advertisement-Funded Watch & Earn Financial Management System Contracts
 *
 * Canonical Locked Business Policy:
 * - Viewer Reward Pool:        25.00% (2,500 bps)
 * - Company Operations:        30.00% (3,000 bps)
 * - Content Acquisition:       15.00% (1,500 bps)
 * - Technology & Development:  10.00% (1,000 bps)
 * - Company Profit Target:     15.00% (1,500 bps)
 * - Emergency Reserve:          5.00%   (500 bps)
 * - Total Allocation:         100.00% (10,000 bps) — strictly enforced
 * - Default Ad Interval:       600 seconds (10 minutes)
 * - Daily Cash Limit / Viewer: ₹100.00 (10,000 paise)
 *
 * All money math uses exact integer paise (1 INR = 100 paise) and exact
 * integer micro-paise rates (1 INR = 1,000,000 micro-paise) via BigInt.
 */

export const LOCKED_POLICY_DEFAULTS = {
  viewerPoolPercentBps: 2_500, // 25.00%
  companyOperationsPercentBps: 3_000, // 30.00%
  contentAcquisitionPercentBps: 1_500, // 15.00%
  technologyDevelopmentPercentBps: 1_000, // 10.00%
  companyProfitTargetPercentBps: 1_500, // 15.00%
  emergencyReservePercentBps: 500, // 5.00%
  totalAllocationBps: 10_000, // 100.00%
  defaultAdIntervalSeconds: 600, // 10 minutes
  dailyCashLimitPaise: 10_000, // ₹100.00 / viewer / day
  minimumWithdrawalPaise: 10_000, // ₹100.00
  maximumWithdrawalPaise: 1_000_000, // ₹10,000.00
  dailyWithdrawalLimitPaise: 1_000_000, // ₹10,000.00
} as const;

export type RevenueSettlementStatus = 'estimated' | 'reported' | 'reconciled' | 'settled';

export type AllocationCategory =
  | 'viewer_reward_pool'
  | 'company_operations'
  | 'content_acquisition'
  | 'technology_development'
  | 'company_profit_target'
  | 'emergency_reserve';

export type FinancialExpenseCategory =
  | 'cdn_bandwidth'
  | 'cloud_storage'
  | 'video_transcoding'
  | 'content_licensing'
  | 'salaries_operations'
  | 'marketing'
  | 'payment_gateway'
  | 'customer_support'
  | 'technology_maintenance'
  | 'legal_compliance';

export type ExpenseAllocationBucket =
  | 'direct_delivery'
  | 'company_operations'
  | 'content_acquisition'
  | 'technology_development'
  | 'emergency_reserve';

export type FinancialAdminRole =
  | 'super_admin'
  | 'finance_admin'
  | 'ad_manager'
  | 'reward_manager'
  | 'payout_manager'
  | 'content_manager'
  | 'support_manager'
  | 'auditor';

export interface RewardPolicyVersion {
  id: string;
  versionNumber: number;
  viewerPoolPercentBps: number;
  companyOperationsPercentBps: number;
  contentAcquisitionPercentBps: number;
  technologyDevelopmentPercentBps: number;
  companyProfitTargetPercentBps: number;
  emergencyReservePercentBps: number;
  defaultAdIntervalSeconds: number;
  dailyCashLimitPaise: number;
  minimumWithdrawalPaise: number;
  maximumWithdrawalPaise: number;
  dailyWithdrawalLimitPaise: number;
  effectiveFrom: string;
  status: 'draft' | 'pending_approval' | 'active' | 'superseded';
  createdBy: string;
  approvedBy?: string;
  approvedAt?: string;
  mfaVerified?: boolean;
  changeReason: string;
  createdAt: string;
}

export interface AdRevenueReportEntry {
  id: string;
  periodKey: string; // YYYY-MM-DD or YYYY-MM
  sourceName: string;
  sourceType: 'direct_brand' | 'ad_network' | 'brand_sponsorship' | 'sponsored_content' | 'performance_campaign';
  advertiserId?: string;
  campaignId?: string;
  grossRevenuePaise: number;
  applicableTaxesPaise: number;
  networkFeesPaise: number;
  refundsAndIvtAdjustmentsPaise: number;
  directDeliveryCostsPaise: number;
  contributionRevenuePaise: number;
  settlementStatus: RevenueSettlementStatus;
  paymentReference?: string;
  invoiceReference?: string;
  verifiedBy?: string;
  reconciledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialExpenseEntry {
  id: string;
  periodKey: string;
  category: FinancialExpenseCategory;
  allocationBucket: ExpenseAllocationBucket;
  vendorName: string;
  invoiceReference: string;
  amountPaise: number;
  paymentStatus: 'pending' | 'approved' | 'paid';
  notes?: string;
  recordedBy: string;
  incurredAt: string;
  createdAt: string;
}

export interface RevenueAllocationLine {
  category: AllocationCategory;
  label: string;
  percentageBps: number;
  allocatedPaise: number;
  actualExpensePaise: number;
  variancePaise: number; // positive = under budget, negative = overrun
  isOverrun: boolean;
}

export interface DailyRewardCycleRecord {
  id: string;
  cycleDate: string; // YYYY-MM-DD (UTC/IST boundary date)
  periodKey: string;
  fundedContributionRevenuePaise: number;
  viewerPoolPercentBps: number;
  poolAmountPaise: number;
  remainingPoolPaise: number;
  totalEligibleMinutes: number;
  lockedRateMicroPaisePerMinute: number;
  totalCreditedPaise: number;
  cappedViewersCount: number;
  status: 'calculated' | 'locked' | 'distributed';
  immutableHash: string;
  lockedBy: string;
  createdAt: string;
}

export interface DailyViewerRewardTransaction {
  id: string;
  cycleId: string;
  cycleDate: string;
  userId: string;
  eligibleMinutes: number;
  lockedRateMicroPaisePerMinute: number;
  proposedPaise: number;
  fundedPaise: number;
  cappedByDailyLimit: boolean;
  cappedByPoolExhaustion: boolean;
  status: 'credited' | 'pending' | 'reversed';
  idempotencyKey: string;
  createdAt: string;
}

export interface PromotionalWalletRecord {
  userId: string;
  currency: 'INR';
  availableBonusPaise: number;
  expiredBonusPaise: number;
  redeemedBonusPaise: number;
  redemptionEligibilityNotice: string;
  updatedAt: string;
}

export interface PromotionalBonusTransaction {
  id: string;
  userId: string;
  type: 'promotional_bonus' | 'promotional_redemption' | 'promotional_expiry';
  amountPaise: number;
  balanceAfterPaise: number;
  description: string;
  redemptionRule: string;
  expiresAt: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface DoubleEntryLedgerLine {
  id: string;
  idempotencyKey: string;
  referenceType: string;
  referenceId: string;
  debitAccount: string;
  creditAccount: string;
  amountPaise: number;
  description: string;
  createdBy: string;
  createdAt: string;
}

export type FraudSignalCode =
  | 'duplicate_watch_events'
  | 'automated_playback'
  | 'suspicious_watch_session'
  | 'fake_impressions'
  | 'multi_account_abuse'
  | 'suspicious_device_pattern'
  | 'unusual_payout_activity'
  | 'abnormal_playback_behavior';

export type FraudReviewStatus =
  | 'open'
  | 'under_review'
  | 'cleared'
  | 'restricted'
  | 'appeal_pending'
  | 'appeal_upheld';

export interface FraudRiskCaseRecord {
  id: string;
  userId: string;
  userEmail?: string;
  signalCode: FraudSignalCode;
  riskScore: number; // 0-100
  severity: 'low' | 'medium' | 'high';
  signalCount: number;
  summary: string;
  reviewStatus: FraudReviewStatus;
  decisionReason?: string;
  appealMessage?: string;
  appealSubmittedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationJobRunRecord {
  id: string;
  jobKey:
    | 'watch_session_verification'
    | 'reward_calculation'
    | 'daily_reward_rate_lock'
    | 'ad_revenue_reconciliation'
    | 'financial_allocation'
    | 'daily_payout_processing'
    | 'fraud_screening'
    | 'daily_financial_report'
    | 'monthly_settlement'
    | 'database_backup';
  label: string;
  schedule: string;
  idempotencyKey: string;
  status: 'completed' | 'skipped_idempotent' | 'failed';
  summary: string;
  recordsProcessed: number;
  executedBy: string;
  executedAt: string;
}

export interface FinancialAuditDiffRecord {
  id: string;
  adminId: string;
  adminEmail: string;
  adminRole: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  createdAt: string;
}

export interface ProfitAndLossSummary {
  periodLabel: string;
  estimatedGrossAdRevenuePaise: number;
  reportedGrossAdRevenuePaise: number;
  reconciledAndSettledGrossPaise: number;
  totalTaxesAndDeductionsPaise: number;
  totalNetworkFeesPaise: number;
  totalRefundsAndIvtPaise: number;
  totalDirectDeliveryCostsPaise: number;
  fundedContributionRevenuePaise: number;
  allocations: RevenueAllocationLine[];
  totalAllocationBps: number;
  viewerRewardPoolFundedPaise: number;
  accruedViewerRewardsPaise: number;
  remainingRewardPoolPaise: number;
  totalOperatingExpensesPaise: number;
  cdnAndDeliveryCostsPaise: number;
  targetProfitAllocationPaise: number;
  actualCompanyProfitPaise: number;
  actualProfitMarginPercent: number;
  budgetOverrunTotalPaise: number;
  hasBudgetOverrun: boolean;
  pendingWithdrawalsPaise: number;
  paidWithdrawalsPaise: number;
  emergencyReserveBalancePaise: number;
  ledgerBalanced: boolean;
  reconciliationNotice: string;
}

export interface FinancialDashboardPayload {
  generatedAt: string;
  activePolicy: RewardPolicyVersion;
  policyVersions: RewardPolicyVersion[];
  profitAndLoss: ProfitAndLossSummary;
  revenueReports: AdRevenueReportEntry[];
  expenses: FinancialExpenseEntry[];
  rewardCycles: DailyRewardCycleRecord[];
  recentRewardTransactions: DailyViewerRewardTransaction[];
  fraudCases: FraudRiskCaseRecord[];
  automationJobs: AutomationJobRunRecord[];
  doubleEntryLedger: DoubleEntryLedgerLine[];
  auditLogs: FinancialAuditDiffRecord[];
  adminRoleMatrix: Array<{
    roleKey: FinancialAdminRole;
    displayName: string;
    requiresMfa: boolean;
    permissions: string[];
  }>;
  metrics: {
    totalWatchMinutes: number;
    validAdImpressions: number;
    unfilledAdRequests: number;
    averageCpmPaise: number;
    adFillRatePercent: number;
    dailyCashCapPaise: number;
  };
}
