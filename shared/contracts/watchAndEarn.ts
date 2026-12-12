/**
 * MATINIXX Watch & Earn, Cash Wallet, Advertiser, Strategic Ad Partner & Super Admin ERP Contracts
 *
 * Financial Precision Mandate:
 * - All monetary amounts are stored as exact integer paise (1 INR = 100 paise)
 *   to guarantee zero floating-point rounding drift.
 * - Monthly reward rates are stored as integer micro-paise per eligible minute
 *   (1 INR = 1,000,000 micro-paise, i.e., 1 paise = 10,000 micro-paise) for
 *   deterministic, auditable division with floor/exact remainder accounting.
 */

export const PAISE_PER_INR = 100;
export const MICRO_PAISE_PER_PAISE = 10_000;
export const MICRO_PAISE_PER_INR = PAISE_PER_INR * MICRO_PAISE_PER_PAISE; // 1_000_000
export const MIN_WITHDRAWAL_PAISE = 10_000; // ₹100.00
export const MAX_REWARD_POOL_PERCENT_BPS = 2_500; // 25.00% (basis points: 100 bps = 1%)

export type PlatformRole =
  | 'viewer'
  | 'content_manager'
  | 'advertiser'
  | 'strategic_partner'
  | 'finance_manager'
  | 'finance_admin'
  | 'ad_manager'
  | 'reward_manager'
  | 'payout_manager'
  | 'support_manager'
  | 'auditor'
  | 'super_admin';

export type LegacyStudioRole = 'studio_admin' | 'studio_editor' | 'studio_uploader';

export type AllUserRoles = PlatformRole | LegacyStudioRole;

export type PlaybackEventType =
  | 'start'
  | 'heartbeat'
  | 'pause'
  | 'resume'
  | 'seek'
  | 'buffer_start'
  | 'buffer_end'
  | 'background'
  | 'foreground'
  | 'end';

export interface WatchSessionRecord {
  id: string;
  userId: string;
  profileId: string;
  contentId: string;
  episodeId?: string;
  contentType: string;
  deviceId: string;
  status: 'active' | 'paused' | 'ended' | 'flagged';
  startedAt: string;
  lastEventAt: string;
  endedAt?: string;
  lastPositionSeconds: number;
  durationSeconds: number;
  eligibleSecondsAccrued: number;
  rejectedSeconds: number;
  isForeground: boolean;
  isBuffering: boolean;
  heartbeatCount: number;
  fraudFlags: string[];
  monthKey: string; // YYYY-MM
}

export interface PlaybackEventRecord {
  id: string;
  sessionId: string;
  userId: string;
  contentId: string;
  eventType: PlaybackEventType;
  clientEventId: string;
  positionSeconds: number;
  serverTimestamp: string;
  deltaSecondsAccepted: number;
  deltaSecondsRejected: number;
  rejectionReason?: string;
  isForeground: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
}

export interface EligibleWatchMinuteRecord {
  id: string; // `${monthKey}_${userId}`
  userId: string;
  monthKey: string; // YYYY-MM
  eligibleSeconds: number;
  eligibleMinutes: number;
  sessionCount: number;
  flaggedSessionCount: number;
  updatedAt: string;
}

export type RewardCycleStatus = 'draft' | 'pending_approval' | 'approved' | 'published' | 'distributed';

export interface RewardBudgetRecord {
  id: string; // `budget_${monthKey}`
  monthKey: string; // YYYY-MM
  collectedNetAdRevenuePaise: number;
  rewardPoolPercentBps: number; // max 2500 (25.00%)
  rewardPoolPaise: number;
  totalEligibleWatchMinutes: number;
  rateMicroPaisePerMinute: number;
  estimatedDistributedPaise: number;
  undistributedRemainderPaise: number;
  status: RewardCycleStatus;
  notes?: string;
  preparedBy: string;
  approvedBy?: string;
  approvedAt?: string;
  publishedBy?: string;
  publishedAt?: string;
  distributedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** Immutable once published — cannot be altered retroactively */
export interface MonthlyRewardRateSnapshot {
  id: string; // `rate_${monthKey}`
  monthKey: string;
  collectedNetAdRevenuePaise: number;
  rewardPoolPercentBps: number;
  rewardPoolPaise: number;
  totalEligibleWatchMinutes: number;
  rateMicroPaisePerMinute: number;
  eligibleViewerCount: number;
  immutableHash: string;
  publishedBy: string;
  publishedAt: string;
  disclaimer: string;
}

export type RewardLedgerEntryType =
  | 'monthly_reward_credit'
  | 'withdrawal_reservation'
  | 'withdrawal_paid'
  | 'withdrawal_release'
  | 'reward_reversal'
  | 'manual_adjustment';

export interface RewardLedgerRecord {
  id: string;
  userId: string;
  monthKey?: string;
  entryType: RewardLedgerEntryType;
  amountPaise: number; // positive for credits/releases, negative for reservations/reversals
  balanceAfterPaise: number;
  referenceId: string;
  idempotencyKey: string;
  description: string;
  status: 'posted' | 'reversed';
  isSandbox: boolean;
  createdBy: string;
  createdAt: string;
}

export interface WalletBalanceRecord {
  userId: string;
  currency: 'INR';
  totalLifetimeRewardsPaise: number;
  pendingRewardsPaise: number;
  availableBalancePaise: number;
  reservedForWithdrawalPaise: number;
  withdrawnPaise: number;
  reversedPaise: number;
  carryForwardPaise: number;
  kycStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  payoutMode: 'sandbox_test' | 'live_approved';
  updatedAt: string;
}

export type WithdrawalStatus =
  | 'pending'
  | 'under_review'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'reversed'
  | 'rejected';

export type PayoutMethod = 'upi' | 'bank_transfer';

export interface WithdrawalRequestRecord {
  id: string;
  userId: string;
  amountPaise: number;
  currency: 'INR';
  method: PayoutMethod;
  upiId?: string;
  bankAccountHolder?: string;
  bankAccountLast4?: string;
  bankIfsc?: string;
  status: WithdrawalStatus;
  kycVerifiedAtRequest: boolean;
  fraudRiskScore: number;
  fraudFlags: string[];
  idempotencyKey: string;
  payoutMode: 'sandbox_test' | 'live_approved';
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  payoutTransactionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PayoutTransactionRecord {
  id: string;
  withdrawalRequestId: string;
  userId: string;
  amountPaise: number;
  currency: 'INR';
  method: PayoutMethod;
  provider: 'sandbox_payout_simulator' | 'razorpayx' | 'cashfree';
  providerReference: string;
  status: 'processing' | 'paid' | 'failed' | 'reversed';
  isSandbox: boolean;
  reconciled: boolean;
  reconciledBy?: string;
  reconciledAt?: string;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Advertiser Portal Contracts (Step 07)
// ---------------------------------------------------------------------------
export type AdvertiserVerificationStatus = 'pending' | 'verified' | 'rejected' | 'suspended';
export type AdPlacementType = 'banner' | 'pre_roll' | 'mid_roll' | 'post_roll' | 'sponsored_content';
export type CampaignStatus = 'draft' | 'pending_approval' | 'active' | 'paused' | 'completed' | 'rejected';
export type AdSourceType = 'direct' | 'ad_network';
export type AdvertiserPackageTier = 'starter' | 'growth' | 'premium' | 'custom';
export type AdTelemetryEventType = 'impression' | 'complete' | 'skip' | 'click' | 'error';

export interface AdvertiserProfileRecord {
  id: string;
  userId: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  gstNumber?: string;
  website?: string;
  industry: string;
  verificationStatus: AdvertiserVerificationStatus;
  totalCommittedBudgetPaise: number;
  totalSpentPaise: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdCampaignRecord {
  id: string;
  advertiserId: string;
  companyName: string;
  name: string;
  placementType: AdPlacementType;
  adSource: AdSourceType;
  packageTier?: AdvertiserPackageTier;
  budgetPaise: number;
  spentPaise: number;
  cpmPaise: number;
  impressionLimit?: number;
  startDate: string;
  endDate: string;
  targetLanguages: string[];
  targetGenres: string[];
  targetRegions: string[];
  targetContentIds?: string[];
  adCategory?: string;
  frequencyCapPerSession?: number;
  status: CampaignStatus;
  /** Strictly tracked separately — never treat an Ad Request as a Paid Impression */
  adRequestsCount: number;
  impressionsDelivered: number;
  completedViews: number;
  clicksCount: number;
  vastTagUrl?: string;
  bannerImageUrl?: string;
  videoAdUrl?: string;
  clickThroughUrl?: string;
  ctaLabel?: string;
  adDurationSeconds?: number;
  skipAfterSeconds?: number;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  isSampleData?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdCreativeRecord {
  id: string;
  campaignId: string;
  advertiserId: string;
  title: string;
  format: AdPlacementType;
  mediaUrl: string;
  durationSeconds?: number;
  clickThroughUrl?: string;
  status: 'pending_review' | 'approved' | 'rejected';
  createdAt: string;
}

export interface ServedAdDecision {
  requestId: string;
  filled: boolean;
  placement: AdPlacementType;
  adBreakId?: string;
  scheduleVersion?: number;
  campaignId?: string;
  companyName?: string;
  campaignName?: string;
  adSource?: AdSourceType;
  bannerImageUrl?: string;
  videoAdUrl?: string;
  vastTagUrl?: string;
  clickThroughUrl?: string;
  ctaLabel?: string;
  durationSeconds: number;
  skipAfterSeconds: number;
  isSkippable?: boolean;
  unfilledReason?: string;
  frequencyCapped?: boolean;
  isSampleData?: boolean;
  midRollTimestampsSeconds: number[];
  complianceNotice: string;
}

export interface AdManagerMetricsSummary {
  totalAdRequests: number;
  totalPaidImpressions: number;
  totalCompletedViews: number;
  totalClicks: number;
  averageFillRatePercent: number;
  completionRatePercent: number;
  clickThroughRatePercent: number;
  activeCampaignsCount: number;
  directAdRevenuePaise: number;
  adNetworkRevenuePaise: number;
  totalAdRevenuePaise: number;
}

export type OperatingExpenseCategory =
  | 'video_cdn_delivery'
  | 'content_licensing'
  | 'technology_backend'
  | 'digital_marketing'
  | 'operations_support'
  | 'sales_advertiser_mgmt'
  | 'legal_administration';

export interface OperatingExpenseRecord {
  id: string;
  monthKey: string; // YYYY-MM
  category: OperatingExpenseCategory;
  departmentLabel: string;
  monthlyBudgetPaise: number;
  actualSpentPaise: number;
  notes: string;
  isPlanningDefault?: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface DividendRecordEntry {
  id: string;
  financialYear: string;
  partnerId: string;
  organizationName: string;
  equityPercentBps: number;
  declaredPoolPaise: number;
  partnerDividendPaise: number;
  boardResolutionRef: string;
  status: 'proposed' | 'board_declared' | 'paid';
  notes: string;
  recordedBy: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Strategic Ad Partner & Equity Program Contracts (Step 08)
// ---------------------------------------------------------------------------
export type PartnerTier =
  | 'associate_partner'
  | 'growth_partner'
  | 'strategic_partner'
  | 'founding_corporate_partner';

export type EquityAllotmentStatus =
  | 'proposed_reserved'
  | 'pending_legal_approval'
  | 'board_approved_pending_roc'
  | 'formally_allotted';

export interface StrategicPartnerRecord {
  id: string;
  userId: string;
  organizationName: string;
  contactPerson: string;
  contactEmail: string;
  tier: PartnerTier;
  /** Strictly separated commercial lines — never commingled */
  advertisingServicesContributionPaise: number;
  equitySubscriptionPaise: number;
  totalCommercialCommitmentPaise: number;
  valuationBasisInr: string;
  proposedEquityPercentBps: number; // basis points of company (within 25% reserve cap)
  equityStatus: EquityAllotmentStatus;
  agreementStatus: 'draft' | 'under_legal_review' | 'executed';
  campaignImpressionsDelivered: number;
  legalDisclaimer: string;
  approvedBy?: string;
  approvedRole?: string;
  isSampleData?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EquityRecordEntry {
  id: string;
  partnerId: string;
  organizationName: string;
  shareClass: 'Equity Shares (Proposed)' | 'CCPS (Proposed)';
  proposedShareCount: number;
  equitySubscriptionPaise: number;
  equityPercentBps: number;
  status: EquityAllotmentStatus;
  rocFilingReference?: string;
  boardResolutionDate?: string;
  recordedBy: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  entityType: 'advertiser' | 'strategic_partner_ad_services';
  entityId: string;
  organizationName: string;
  amountPaise: number;
  gstPaise: number;
  totalPaise: number;
  status: 'draft' | 'issued' | 'paid' | 'overdue';
  issuedAt: string;
  paidAt?: string;
}

// ---------------------------------------------------------------------------
// Support, Governance, Fraud & Audit Contracts (Step 09 & 10)
// ---------------------------------------------------------------------------
export interface SupportTicketRecord {
  id: string;
  userId: string;
  userEmail: string;
  category: 'playback' | 'wallet_withdrawal' | 'account_deletion' | 'advertiser' | 'partner' | 'general';
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  assignedTo?: string;
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FraudAlertRecord {
  id: string;
  userId: string;
  category: 'concurrent_sessions' | 'seek_abuse' | 'duplicate_heartbeats' | 'rapid_withdrawal' | 'kyc_mismatch';
  severity: 'low' | 'medium' | 'high';
  summary: string;
  sessionId?: string;
  withdrawalRequestId?: string;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: AllUserRoles;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface LegalPolicyRecord {
  id: string;
  slug: 'terms' | 'privacy' | 'watch_and_earn_rules' | 'advertiser_policy' | 'partner_disclosure';
  title: string;
  version: string;
  summary: string;
  updatedBy: string;
  updatedAt: string;
}

export interface SuperAdminKpiSnapshot {
  generatedAt: string;
  dataModeLabel: string;
  totalUsers: number;
  dailyActiveUsers: number;
  monthlyActiveUsers: number;
  totalContentItems: number;
  totalEligibleWatchMinutes: number;
  activeAdCampaigns: number;
  billedAdRevenuePaise: number;
  collectedNetAdRevenuePaise: number;
  approvedRewardPoolPaise: number;
  currentMonthlyRewardRateMicroPaise: number;
  totalViewerRewardsDistributedPaise: number;
  pendingWalletBalancesPaise: number;
  pendingWithdrawalsCount: number;
  pendingWithdrawalsPaise: number;
  paidWithdrawalsPaise: number;
  strategicPartnerAdRevenuePaise: number;
  equityCommitmentsPaise: number;
  fraudAlertsCount: number;
}

// ---------------------------------------------------------------------------
// Step 11: Analytics, Reporting & Truthful Notification Contracts
// ---------------------------------------------------------------------------
export type ReportPeriodType = 'daily' | 'weekly' | 'monthly' | 'financial_year' | 'custom';

export type ReportExportFormat = 'csv' | 'excel_csv' | 'pdf';

export interface ReportDateRange {
  period: ReportPeriodType;
  label: string;
  startDate: string; // YYYY-MM-DD (inclusive UTC)
  endDate: string; // YYYY-MM-DD (inclusive UTC)
}

export interface ViewerAnalyticsSnapshot {
  generatedAt: string;
  monthKey: string;
  userId: string;
  watchHistory: {
    totalSessions: number;
    totalVerifiedSeconds: number;
    totalRejectedSeconds: number;
    recentSessions: WatchSessionRecord[];
  };
  eligibleWatchMinutes: {
    currentMonthMinutes: number;
    currentMonthSeconds: number;
    flaggedSessions: number;
  };
  currentMonthlyRewardRate: {
    monthKey: string | null;
    rateMicroPaisePerMinute: number;
    publishedAt: string | null;
    immutableHash: string | null;
  };
  estimatedReward: {
    estimatedPaise: number;
    basisRateMicroPaisePerMinute: number;
    isEstimateOnly: true;
    disclaimer: string;
  };
  publishedRewards: {
    totalPublishedCreditedPaise: number;
    monthlyCredits: Array<{
      ledgerId: string;
      monthKey: string;
      amountPaise: number;
      referenceId: string;
      createdAt: string;
      isSandbox: boolean;
    }>;
  };
  walletBalance: WalletBalanceRecord;
  withdrawalHistory: WithdrawalRequestRecord[];
}

export interface AdminAnalyticsReport {
  generatedAt: string;
  dateRange: ReportDateRange;
  dataModeLabel: string;
  /** Strictly separated 3-system financial architecture */
  financialSeparationNotice: string;
  userGrowth: {
    totalRegisteredViewers: number;
    newUsersInPeriod: number;
    verifiedKycUsers: number;
  };
  activeUsers: {
    dailyActiveUsers: number;
    monthlyActiveUsers: number;
    sessionsInPeriod: number;
  };
  contentPerformance: {
    totalPublishedItems: number;
    topContent: Array<{
      contentId: string;
      title: string;
      contentType: string;
      sessions: number;
      verifiedWatchMinutes: number;
    }>;
  };
  watchTime: {
    verifiedWatchMinutesInPeriod: number;
    rejectedWatchSecondsInPeriod: number;
    publishedSnapshotMinutes: number;
  };
  /** Pillar 2: Advertiser Accounting (strictly separated from Viewer Rewards & Equity) */
  advertisingRevenue: {
    billedAdRevenuePaise: number;
    collectedNetAdRevenuePaise: number;
    gstCollectedPaise: number;
    paidInvoicesCount: number;
    outstandingInvoicesCount: number;
  };
  /** Pillar 1: Viewer Reward Ledger (strictly separated from Advertiser & Equity accounts) */
  rewardLiability: {
    approvedRewardPoolPaise: number;
    totalDistributedRewardsPaise: number;
    availableWalletLiabilityPaise: number;
    reservedWithdrawalLiabilityPaise: number;
    totalOutstandingLiabilityPaise: number;
  };
  monthlyRewardRate: {
    latestMonthKey: string | null;
    rateMicroPaisePerMinute: number;
    rewardPoolPercentBps: number;
    publishedAt: string | null;
  };
  withdrawalStatistics: {
    totalRequests: number;
    pendingCount: number;
    processingCount: number;
    paidCount: number;
    failedOrRejectedCount: number;
    pendingAmountPaise: number;
    paidAmountPaise: number;
    payoutMode: 'sandbox_test' | 'live_approved';
  };
  fraudAlerts: {
    totalInPeriod: number;
    openCount: number;
    highSeverityCount: number;
    byCategory: Record<string, number>;
  };
  campaignPerformance: {
    totalCampaigns: number;
    activeCampaigns: number;
    pendingApprovalCampaigns: number;
    totalImpressionsDelivered: number;
    totalCompletedViews: number;
    totalBudgetPaise: number;
    totalSpentPaise: number;
  };
  /** Pillar 3: Strategic Partner & Equity Register (strictly separated from Ad Revenue & Rewards) */
  partnerActivity: {
    totalPartners: number;
    adServicesContributionPaise: number;
    proposedEquitySubscriptionPaise: number;
    reservedEquityPercentBps: number;
    equityReserveCapBps: number;
    formallyAllottedCount: number;
    pendingLegalOrBoardCount: number;
  };
}

export type PlatformNotificationType =
  | 'new_content'
  | 'new_episode'
  | 'reward_rate_published'
  | 'reward_credited'
  | 'withdrawal_received'
  | 'payout_completed'
  | 'payout_failed'
  | 'account_verification'
  | 'policy_changes';

export interface PlatformNotificationRecord {
  id: string;
  userId: string | null; // null = global broadcast to all viewers
  type: PlatformNotificationType;
  title: string;
  message: string;
  actionUrl?: string;
  referenceId?: string;
  /** Strictly true only when confirmed by a verified payment provider webhook or official ledger record */
  providerConfirmed?: boolean;
  isSandbox?: boolean;
  isRead: boolean;
  createdAt: string;
}

