import type {
  AdBreakAnalyticsReport,
  AdBreakCatalogItem,
  AdBreakFormat,
  AdBreakPlacementMode,
  AdBreakSource,
  AdCampaignAssignment,
  AdCampaignRecord,
  AdManagerMetricsSummary,
  AdPlacementType,
  AdScheduleVersion,
  AdSourceType,
  AdTelemetryEventType,
  AdminAnalyticsReport,
  AdvertiserPackageTier,
  AdvertiserProfileRecord,
  AuditLogRecord,
  CalculatedAdScheduleResult,
  CampaignStatus,
  ConflictResolutionPriority,
  ContentAdSettings,
  DividendRecordEntry,
  EligibleWatchMinuteRecord,
  EquityAllotmentStatus,
  EquityRecordEntry,
  FraudAlertRecord,
  GlobalAdSettings,
  InvoiceRecord,
  LegalPolicyRecord,
  MonthlyRewardRateSnapshot,
  OperatingExpenseCategory,
  OperatingExpenseRecord,
  PartnerTier,
  PayoutMethod,
  PayoutTransactionRecord,
  PlatformNotificationRecord,
  PlatformNotificationType,
  PlaybackEventType,
  PublishedPlaybackAdSchedule,
  ReportExportFormat,
  ReportPeriodType,
  RewardBudgetRecord,
  RewardLedgerRecord,
  ServedAdDecision,
  StrategicPartnerRecord,
  SuperAdminKpiSnapshot,
  SupportTicketRecord,
  VideoAdBreak,
  VideoAdPlacementType,
  ViewerAnalyticsSnapshot,
  AdRevenueReportEntry,
  AutomationJobRunRecord,
  DailyRewardCycleRecord,
  DailyViewerRewardTransaction,
  FinancialDashboardPayload,
  FinancialExpenseCategory,
  FinancialExpenseEntry,
  FraudReviewStatus,
  FraudRiskCaseRecord,
  PromotionalBonusTransaction,
  PromotionalWalletRecord,
  RevenueSettlementStatus,
  RewardPolicyVersion,
  WalletBalanceRecord,
  WatchSessionRecord,
  WithdrawalRequestRecord,
  WithdrawalStatus,
} from '../../shared/contracts';
import { auth } from '../database/firebase';

export function formatInrFromPaise(paise: number): string {
  const negative = paise < 0;
  const abs = Math.abs(Math.trunc(paise || 0));
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${negative ? '-' : ''}₹${rupees.toLocaleString('en-IN')}.${String(rem).padStart(2, '0')}`;
}

export function formatRateFromMicroPaise(microPaise: number): string {
  const safe = Math.max(0, Math.trunc(microPaise || 0));
  const rupees = Math.floor(safe / 1_000_000);
  const frac = String(safe % 1_000_000).padStart(6, '0').slice(0, 4);
  return `₹${rupees}.${frac} / min`;
}

async function apiRequest<T>(path: string, options: RequestInit = {}, requireToken = false): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // ignore token lookup errors for public routes
    }
  } else if (requireToken) {
    throw new Error('Please sign in to access this MATINIXX feature.');
  }

  const res = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.success) {
    const message = payload?.error?.message || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return payload.data as T;
}

export interface WatchAndEarnOverviewResponse {
  monthKey: string;
  minimumWithdrawalPaise: number;
  maxRewardPoolPercent: number;
  disclaimer: string;
  latestPublishedRate: MonthlyRewardRateSnapshot | null;
  publishedSnapshots: MonthlyRewardRateSnapshot[];
  viewerCurrentMonth: EligibleWatchMinuteRecord | null;
  recentSessions: WatchSessionRecord[];
  legalPolicies: LegalPolicyRecord[];
}

export interface WalletOverviewResponse {
  wallet: WalletBalanceRecord;
  ledger: RewardLedgerRecord[];
  withdrawals: WithdrawalRequestRecord[];
  currentMonthWatch: EligibleWatchMinuteRecord;
  promotionalWallet?: PromotionalWalletRecord;
  promotionalTransactions?: PromotionalBonusTransaction[];
  dailyCashLimitPaise?: number;
  todayEarnedPaise?: number;
  minimumWithdrawalPaise: number;
  maximumWithdrawalPaise?: number;
  dailyWithdrawalLimitPaise?: number;
  ledgerReconciliation?: {
    balanced: boolean;
    ledgerNetAvailablePaise: number;
    walletAvailablePaise: number;
  };
  payoutModeNotice: string;
}

export interface AdvertiserOverviewResponse {
  profile: AdvertiserProfileRecord | null;
  campaigns: AdCampaignRecord[];
  invoices: InvoiceRecord[];
  policyNotice: string;
}

export interface PartnerOverviewResponse {
  partners: StrategicPartnerRecord[];
  equityRecords: EquityRecordEntry[];
  equityReserveCapPercent: number;
  reservedEquityPercent: number;
  minimumCommitmentPaise: number;
  legalNotice: string;
}

export interface AdminDashboardResponse {
  kpis: SuperAdminKpiSnapshot;
  budgets: RewardBudgetRecord[];
  publishedSnapshots: MonthlyRewardRateSnapshot[];
  withdrawals: WithdrawalRequestRecord[];
  payouts: PayoutTransactionRecord[];
  wallets: WalletBalanceRecord[];
  advertisers: AdvertiserProfileRecord[];
  campaigns: AdCampaignRecord[];
  partners: StrategicPartnerRecord[];
  equityRecords: EquityRecordEntry[];
  invoices: InvoiceRecord[];
  supportTickets: SupportTicketRecord[];
  fraudAlerts: FraudAlertRecord[];
  recentSessions: WatchSessionRecord[];
  legalPolicies: LegalPolicyRecord[];
  auditLogs: AuditLogRecord[];
  adSummary?: AdManagerMetricsSummary;
  expenses?: OperatingExpenseRecord[];
  dividends?: DividendRecordEntry[];
}

export const platformApiService = {
  // Watch & Earn
  getWatchAndEarnOverview(): Promise<WatchAndEarnOverviewResponse> {
    return apiRequest<WatchAndEarnOverviewResponse>('/watch-and-earn/overview');
  },

  // Step 04: Verified Playback Tracking
  startTrackingSession(input: {
    contentId: string;
    profileId: string;
    contentType: string;
    episodeId?: string;
    deviceId?: string;
    initialPositionSeconds?: number;
    durationSeconds?: number;
  }): Promise<{ session: WatchSessionRecord }> {
    return apiRequest<{ session: WatchSessionRecord }>(
      '/playback/tracking/start',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  sendTrackingEvent(input: {
    sessionId: string;
    eventType: PlaybackEventType;
    clientEventId: string;
    positionSeconds: number;
    durationSeconds?: number;
    isForeground: boolean;
    isPlaying: boolean;
    isBuffering: boolean;
  }): Promise<{
    duplicate: boolean;
    session: WatchSessionRecord;
    eligibleMonthSummary: EligibleWatchMinuteRecord;
  }> {
    return apiRequest(
      '/playback/tracking/event',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  // Step 06: Wallet & Withdrawals
  getWallet(): Promise<WalletOverviewResponse> {
    return apiRequest<WalletOverviewResponse>('/wallet', {}, true);
  },

  requestWithdrawal(input: {
    amountPaise: number;
    method: PayoutMethod;
    upiId?: string;
    bankAccountHolder?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    idempotencyKey: string;
  }): Promise<{ request: WithdrawalRequestRecord; duplicate: boolean }> {
    return apiRequest(
      '/wallet/withdrawals',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  // Step 07: Advertiser Portal
  getAdvertiserOverview(): Promise<AdvertiserOverviewResponse> {
    return apiRequest<AdvertiserOverviewResponse>('/advertiser/overview');
  },

  registerAdvertiser(input: {
    companyName: string;
    contactName: string;
    contactEmail: string;
    gstNumber?: string;
    website?: string;
    industry: string;
  }): Promise<{ profile: AdvertiserProfileRecord }> {
    return apiRequest(
      '/advertiser/register',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  createCampaign(input: {
    name: string;
    placementType: AdPlacementType;
    adSource?: AdSourceType;
    packageTier?: AdvertiserPackageTier;
    budgetPaise: number;
    cpmPaise: number;
    impressionLimit?: number;
    startDate: string;
    endDate: string;
    targetLanguages: string[];
    targetGenres: string[];
    targetRegions: string[];
    vastTagUrl?: string;
    creativeUrl?: string;
    bannerImageUrl?: string;
    videoAdUrl?: string;
    clickThroughUrl?: string;
    ctaLabel?: string;
  }): Promise<{ campaign: AdCampaignRecord; invoice: InvoiceRecord }> {
    return apiRequest(
      '/advertiser/campaigns',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  // Live Ad Serving & Event Telemetry (Home Banner + Video Player Pre-Roll, Mid-Roll & Post-Roll)
  getPublishedPlaybackAdSchedule(
    contentId: string,
    durationSeconds?: number
  ): Promise<PublishedPlaybackAdSchedule> {
    const qs = durationSeconds && durationSeconds > 0 ? `?durationSeconds=${Math.floor(durationSeconds)}` : '';
    return apiRequest<PublishedPlaybackAdSchedule>(`/playback/ad-schedule/${encodeURIComponent(contentId)}${qs}`);
  },

  serveAd(input: {
    placement: AdPlacementType;
    contentId?: string;
    genre?: string;
    language?: string;
    durationSeconds?: number;
    adBreakId?: string;
    playbackSessionId?: string;
    breakSource?: AdBreakSource;
    scheduleVersion?: number;
  }): Promise<ServedAdDecision> {
    return apiRequest<ServedAdDecision>('/ads/serve', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  recordAdEvent(input: {
    eventId: string;
    campaignId: string;
    eventType: AdTelemetryEventType;
    contentId?: string;
    adBreakId?: string;
    playbackSessionId?: string;
    placementType?: VideoAdPlacementType;
    breakSource?: AdBreakSource;
    reason?: string;
  }): Promise<{ duplicate: boolean; campaign: AdCampaignRecord }> {
    return apiRequest('/ads/events', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // Step 08: Strategic Ad Partner Portal
  getPartnerOverview(): Promise<PartnerOverviewResponse> {
    return apiRequest<PartnerOverviewResponse>('/partner/overview');
  },

  submitPartnerProposal(input: {
    organizationName: string;
    contactPerson: string;
    contactEmail: string;
    tier: PartnerTier;
    advertisingServicesContributionPaise: number;
    equitySubscriptionPaise: number;
    proposedEquityPercentBps: number;
    valuationBasisInr?: string;
  }): Promise<{ partner: StrategicPartnerRecord }> {
    return apiRequest(
      '/partner/proposals',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  // Support Tickets
  getSupportTickets(): Promise<{ tickets: SupportTicketRecord[] }> {
    return apiRequest('/support/tickets', {}, true);
  },

  createSupportTicket(input: {
    category: SupportTicketRecord['category'];
    subject: string;
    description: string;
  }): Promise<{ ticket: SupportTicketRecord }> {
    return apiRequest(
      '/support/tickets',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  // Step 09: Super Admin ERP
  getAdminDashboard(): Promise<AdminDashboardResponse> {
    return apiRequest<AdminDashboardResponse>('/admin/dashboard', {}, true);
  },

  saveRewardBudget(input: {
    monthKey: string;
    collectedNetAdRevenuePaise: number;
    rewardPoolPercentBps: number;
    previewOnly?: boolean;
    submitForApproval?: boolean;
    notes?: string;
  }): Promise<{ budget?: RewardBudgetRecord; preview: Record<string, unknown> }> {
    return apiRequest(
      '/admin/rewards/budget',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  publishMonthlyRewards(monthKey: string): Promise<{
    budget: RewardBudgetRecord;
    snapshot: MonthlyRewardRateSnapshot;
    distribution: { creditedCount: number; totalCreditedPaise: number };
  }> {
    return apiRequest(
      '/admin/rewards/publish',
      { method: 'POST', body: JSON.stringify({ monthKey }) },
      true
    );
  },

  updateWithdrawalStatus(id: string, status: WithdrawalStatus, reason?: string): Promise<{ request: WithdrawalRequestRecord }> {
    return apiRequest(
      `/admin/withdrawals/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ status, reason }) },
      true
    );
  },

  reconcilePayout(id: string): Promise<{ payout: PayoutTransactionRecord }> {
    return apiRequest(
      `/admin/payouts/${encodeURIComponent(id)}/reconcile`,
      { method: 'POST' },
      true
    );
  },

  reviewAdvertiser(id: string, verificationStatus: 'verified' | 'rejected' | 'suspended'): Promise<{ advertiser: AdvertiserProfileRecord }> {
    return apiRequest(
      `/admin/advertisers/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ verificationStatus }) },
      true
    );
  },

  reviewCampaign(id: string, status: CampaignStatus, reason?: string): Promise<{ campaign: AdCampaignRecord }> {
    return apiRequest(
      `/admin/campaigns/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ status, reason }) },
      true
    );
  },

  updateEquityRecord(
    id: string,
    payload: {
      status: EquityAllotmentStatus;
      rocFilingReference?: string;
      boardResolutionDate?: string;
      notes?: string;
    }
  ): Promise<{ record: EquityRecordEntry }> {
    return apiRequest(
      `/admin/equity/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      true
    );
  },

  updateSupportTicket(id: string, status: SupportTicketRecord['status'], resolutionNote?: string): Promise<{ ticket: SupportTicketRecord }> {
    return apiRequest(
      `/admin/tickets/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ status, resolutionNote }) },
      true
    );
  },

  async downloadAdminCsv(dataset: 'ledger' | 'withdrawals' | 'campaigns' | 'partners' | 'audit'): Promise<void> {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Sign in required for CSV export.');
    const token = await currentUser.getIdToken();
    const res = await fetch(`/api/v1/admin/export/${dataset}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Failed to export CSV.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `matinixx-${dataset}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  // Step 11: Viewer Analytics, Admin Date-Range Analytics, Multi-Format Exports & Notifications
  getViewerAnalytics(): Promise<ViewerAnalyticsSnapshot> {
    return apiRequest<ViewerAnalyticsSnapshot>('/analytics/viewer', {}, true);
  },

  getAdminAnalyticsReport(params: {
    period: ReportPeriodType;
    startDate?: string;
    endDate?: string;
  }): Promise<AdminAnalyticsReport> {
    const qs = new URLSearchParams({ period: params.period });
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    return apiRequest<AdminAnalyticsReport>(`/admin/analytics/report?${qs.toString()}`, {}, true);
  },

  async downloadAdminReport(params: {
    period: ReportPeriodType;
    format: ReportExportFormat;
    startDate?: string;
    endDate?: string;
  }): Promise<void> {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Sign in required to export reports.');
    const token = await currentUser.getIdToken();
    const qs = new URLSearchParams({ period: params.period, format: params.format });
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    const res = await fetch(`/api/v1/admin/reports/export?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      throw new Error(errJson?.error?.message || 'Failed to export report.');
    }
    const blob = await res.blob();
    const ext = params.format === 'pdf' ? 'pdf' : 'csv';
    const suffix = params.format === 'excel_csv' ? '-excel' : '';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `matinixx-analytics-${params.period}${suffix}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  },

  getNotificationsFeed(): Promise<{
    notifications: PlatformNotificationRecord[];
    unreadCount: number;
    truthfulnessNotice: string;
  }> {
    return apiRequest('/notifications/feed');
  },

  markServerNotificationRead(id: string): Promise<{ notification: PlatformNotificationRecord }> {
    return apiRequest(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }, true);
  },

  markAllServerNotificationsRead(): Promise<{ updatedCount: number }> {
    return apiRequest('/notifications/read-all', { method: 'POST' }, true);
  },

  broadcastAdminNotification(input: {
    type: Extract<
      PlatformNotificationType,
      'new_content' | 'new_episode' | 'policy_changes' | 'account_verification'
    >;
    title: string;
    message: string;
    actionUrl?: string;
    targetUserId?: string;
  }): Promise<{ notification: PlatformNotificationRecord }> {
    return apiRequest(
      '/admin/notifications/broadcast',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  // Admin Direct Ad Manager, Operating Expenses & Partner Dividends
  createAdminDirectCampaign(input: {
    advertiserId?: string;
    name: string;
    placementType: AdPlacementType;
    adSource: AdSourceType;
    packageTier?: AdvertiserPackageTier;
    budgetPaise: number;
    cpmPaise: number;
    impressionLimit?: number;
    startDate: string;
    endDate: string;
    targetLanguages?: string[];
    targetGenres?: string[];
    targetRegions?: string[];
    targetContentIds?: string[];
    bannerImageUrl?: string;
    videoAdUrl?: string;
    vastTagUrl?: string;
    clickThroughUrl?: string;
    ctaLabel?: string;
    adDurationSeconds?: number;
    skipAfterSeconds?: number;
    autoActivate?: boolean;
  }): Promise<{ campaign: AdCampaignRecord; invoice: InvoiceRecord }> {
    return apiRequest(
      '/admin/ads/campaigns',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  upsertOperatingExpense(input: {
    id?: string;
    monthKey?: string;
    category: OperatingExpenseCategory;
    departmentLabel: string;
    monthlyBudgetPaise: number;
    actualSpentPaise: number;
    notes?: string;
  }): Promise<{ expense: OperatingExpenseRecord }> {
    return apiRequest(
      '/admin/expenses',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  deleteOperatingExpense(id: string): Promise<{ deleted: boolean; id: string }> {
    return apiRequest(`/admin/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
  },

  recordPartnerDividend(input: {
    financialYear: string;
    partnerId: string;
    declaredPoolPaise: number;
    boardResolutionRef: string;
    status: DividendRecordEntry['status'];
    notes?: string;
  }): Promise<{ dividend: DividendRecordEntry }> {
    return apiRequest(
      '/admin/dividends',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  // Advanced Video Ad Break Manager APIs (STEP 01–10)
  getGlobalAdBreakSettings(): Promise<{ settings: GlobalAdSettings }> {
    return apiRequest('/admin/ad-breaks/global', {}, true);
  },

  updateGlobalAdBreakSettings(
    input: Partial<Omit<GlobalAdSettings, 'id' | 'updated_by' | 'updated_at'>>
  ): Promise<{ settings: GlobalAdSettings }> {
    return apiRequest(
      '/admin/ad-breaks/global',
      { method: 'PUT', body: JSON.stringify(input) },
      true
    );
  },

  applyGlobalAdDefaults(input: {
    targetContentIds: string[];
    overwriteCustom?: boolean;
    publishImmediately?: boolean;
  }): Promise<{
    updatedContentIds: string[];
    skippedCustomContentIds: string[];
    publishedVersions: number;
  }> {
    return apiRequest(
      '/admin/ad-breaks/global/apply',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  listAdBreakCatalog(): Promise<{ items: AdBreakCatalogItem[]; globalSettings: GlobalAdSettings }> {
    return apiRequest('/admin/ad-breaks/catalog', {}, true);
  },

  getContentAdWorkspace(contentId: string): Promise<{
    content: {
      content_id: string;
      title: string;
      subtitle: string;
      content_type: 'movie' | 'episode';
      duration_seconds: number;
      poster_url: string;
      stream_preview_url?: string;
      genres: string[];
      language: string;
    };
    globalSettings: GlobalAdSettings;
    contentSettings: ContentAdSettings;
    customBreaks: VideoAdBreak[];
    calculatedSchedule: CalculatedAdScheduleResult;
    assignments: AdCampaignAssignment[];
    versions: AdScheduleVersion[];
    eligibleCampaigns: AdCampaignRecord[];
  }> {
    return apiRequest(`/admin/ad-breaks/content/${encodeURIComponent(contentId)}`, {}, true);
  },

  updateContentAdSettings(
    contentId: string,
    input: Partial<{
      placement_mode: AdBreakPlacementMode;
      automatic_ads_enabled: boolean;
      custom_ads_enabled: boolean;
      ads_disabled: boolean;
      allow_pre_roll: boolean;
      allow_post_roll: boolean;
      custom_interval_seconds: number | null;
      first_break_seconds: number | null;
      minimum_gap_seconds: number | null;
      maximum_breaks: number | null;
      maximum_ads_per_break: number | null;
      maximum_ad_duration_seconds: number | null;
      conflict_priority: ConflictResolutionPriority;
    }>
  ): Promise<{ contentSettings: ContentAdSettings; calculatedSchedule: CalculatedAdScheduleResult }> {
    return apiRequest(
      `/admin/ad-breaks/content/${encodeURIComponent(contentId)}/settings`,
      { method: 'PUT', body: JSON.stringify(input) },
      true
    );
  },

  createVideoAdBreak(
    contentId: string,
    input: {
      timestamp_seconds: number;
      placement_type: VideoAdPlacementType;
      maximum_ads?: number;
      maximum_duration_seconds?: number;
      enabled?: boolean;
      priority?: number;
      allowed_categories?: string[];
      allowed_formats?: AdBreakFormat[];
      label?: string;
    }
  ): Promise<{ adBreak: VideoAdBreak; calculatedSchedule: CalculatedAdScheduleResult }> {
    return apiRequest(
      `/admin/ad-breaks/content/${encodeURIComponent(contentId)}/breaks`,
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  updateVideoAdBreak(
    breakId: string,
    input: Partial<{
      timestamp_seconds: number;
      placement_type: VideoAdPlacementType;
      maximum_ads: number;
      maximum_duration_seconds: number;
      enabled: boolean;
      priority: number;
      allowed_categories: string[];
      allowed_formats: AdBreakFormat[];
      label: string;
    }>
  ): Promise<{ adBreak: VideoAdBreak; calculatedSchedule: CalculatedAdScheduleResult }> {
    return apiRequest(
      `/admin/ad-breaks/breaks/${encodeURIComponent(breakId)}`,
      { method: 'PATCH', body: JSON.stringify(input) },
      true
    );
  },

  deleteVideoAdBreak(
    breakId: string
  ): Promise<{ deleted: boolean; contentId: string; calculatedSchedule: CalculatedAdScheduleResult }> {
    return apiRequest(`/admin/ad-breaks/breaks/${encodeURIComponent(breakId)}`, { method: 'DELETE' }, true);
  },

  publishAdSchedule(contentId: string): Promise<{ version: AdScheduleVersion }> {
    return apiRequest(`/admin/ad-breaks/content/${encodeURIComponent(contentId)}/publish`, { method: 'POST' }, true);
  },

  assignCampaignToAdBreak(
    breakId: string,
    input: { content_id: string; campaign_id: string; priority?: number; status?: 'active' | 'paused' }
  ): Promise<{ assignment: AdCampaignAssignment }> {
    return apiRequest(
      `/admin/ad-breaks/breaks/${encodeURIComponent(breakId)}/assignments`,
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  removeCampaignAssignment(assignmentId: string): Promise<{ deleted: boolean; id: string }> {
    return apiRequest(`/admin/ad-breaks/assignments/${encodeURIComponent(assignmentId)}`, { method: 'DELETE' }, true);
  },

  getAdBreakAnalytics(params: {
    period?: 'today' | 'yesterday' | 'last_7d' | 'last_30d' | 'custom';
    startDate?: string;
    endDate?: string;
    contentId?: string;
    campaignId?: string;
    advertiserId?: string;
    placementType?: VideoAdPlacementType;
    breakSource?: AdBreakSource;
  }): Promise<AdBreakAnalyticsReport> {
    const qs = new URLSearchParams();
    if (params.period) qs.set('period', params.period);
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    if (params.contentId) qs.set('contentId', params.contentId);
    if (params.campaignId) qs.set('campaignId', params.campaignId);
    if (params.advertiserId) qs.set('advertiserId', params.advertiserId);
    if (params.placementType) qs.set('placementType', params.placementType);
    if (params.breakSource) qs.set('breakSource', params.breakSource);
    return apiRequest<AdBreakAnalyticsReport>(`/admin/ad-breaks/analytics?${qs.toString()}`, {}, true);
  },

  async downloadAdBreakAnalyticsCsv(params: {
    period?: 'today' | 'yesterday' | 'last_7d' | 'last_30d' | 'custom';
    startDate?: string;
    endDate?: string;
    contentId?: string;
    campaignId?: string;
    placementType?: VideoAdPlacementType;
    breakSource?: AdBreakSource;
    format: 'csv' | 'excel_csv';
  }): Promise<void> {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Sign in required to export ad break analytics.');
    const token = await currentUser.getIdToken();
    const qs = new URLSearchParams({ format: params.format });
    if (params.period) qs.set('period', params.period);
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    if (params.contentId) qs.set('contentId', params.contentId);
    if (params.campaignId) qs.set('campaignId', params.campaignId);
    if (params.placementType) qs.set('placementType', params.placementType);
    if (params.breakSource) qs.set('breakSource', params.breakSource);
    const res = await fetch(`/api/v1/admin/ad-breaks/analytics/export?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Failed to export ad break analytics report.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `matinixx-ad-breaks-${params.period || 'last_30d'}${params.format === 'excel_csv' ? '-excel' : ''}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  // -------------------------------------------------------------------------
  // MATINIXX Financial Management Engine (/api/v1/finance-engine/*)
  // -------------------------------------------------------------------------
  getFinancialEngineDashboard(period?: string): Promise<FinancialDashboardPayload> {
    const qs = period ? `?period=${encodeURIComponent(period)}` : '';
    return apiRequest<FinancialDashboardPayload>(`/finance-engine/admin/dashboard${qs}`, {}, true);
  },

  recordFinancialRevenue(input: {
    periodKey?: string;
    sourceName: string;
    sourceType: AdRevenueReportEntry['sourceType'];
    grossRevenuePaise: number;
    applicableTaxesPaise: number;
    networkFeesPaise: number;
    refundsAndIvtAdjustmentsPaise: number;
    directDeliveryCostsPaise: number;
    settlementStatus: RevenueSettlementStatus;
    paymentReference?: string;
    invoiceReference?: string;
  }): Promise<{ report: AdRevenueReportEntry }> {
    return apiRequest(
      '/finance-engine/admin/finance/revenue',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  updateRevenueSettlementStatus(
    revenueId: string,
    settlementStatus: RevenueSettlementStatus,
    paymentReference?: string
  ): Promise<{ report: AdRevenueReportEntry }> {
    return apiRequest(
      `/finance-engine/admin/finance/revenue/${encodeURIComponent(revenueId)}/status`,
      { method: 'PATCH', body: JSON.stringify({ settlementStatus, paymentReference }) },
      true
    );
  },

  recordFinancialExpense(input: {
    periodKey?: string;
    category: FinancialExpenseCategory;
    vendorName: string;
    invoiceReference?: string;
    amountPaise: number;
    paymentStatus?: 'pending' | 'approved' | 'paid';
    notes?: string;
  }): Promise<{ expense: FinancialExpenseEntry }> {
    return apiRequest(
      '/finance-engine/admin/finance/expenses',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  updateRewardPolicy(input: {
    viewerPoolPercentBps: number;
    companyOperationsPercentBps: number;
    contentAcquisitionPercentBps: number;
    technologyDevelopmentPercentBps: number;
    companyProfitTargetPercentBps: number;
    emergencyReservePercentBps: number;
    defaultAdIntervalSeconds: number;
    dailyCashLimitPaise: number;
    minimumWithdrawalPaise: number;
    maximumWithdrawalPaise?: number;
    dailyWithdrawalLimitPaise?: number;
    changeReason: string;
    mfaCode?: string;
    autoActivate?: boolean;
  }): Promise<{ policy: RewardPolicyVersion }> {
    return apiRequest(
      '/finance-engine/admin/rewards/policy',
      { method: 'PUT', body: JSON.stringify(input) },
      true
    );
  },

  approveRewardPolicy(policyId: string, mfaCode: string): Promise<{ policy: RewardPolicyVersion }> {
    return apiRequest(
      `/finance-engine/admin/rewards/policy/${encodeURIComponent(policyId)}/approve`,
      { method: 'POST', body: JSON.stringify({ mfaCode }) },
      true
    );
  },

  runDailyRewardCycle(input: {
    cycleDate: string;
    fundedContributionRevenuePaise?: number;
    viewerMinutes?: Array<{ userId: string; eligibleMinutes: number }>;
    creditWallets?: boolean;
  }): Promise<{
    cycle: DailyRewardCycleRecord;
    transactions: DailyViewerRewardTransaction[];
    alreadyLocked: boolean;
  }> {
    return apiRequest(
      '/finance-engine/admin/rewards/calculate',
      { method: 'POST', body: JSON.stringify(input) },
      true
    );
  },

  reviewFraudCase(
    caseId: string,
    decision: Exclude<FraudReviewStatus, 'open' | 'appeal_pending'>,
    decisionReason: string
  ): Promise<{ fraudCase: FraudRiskCaseRecord }> {
    return apiRequest(
      `/finance-engine/admin/fraud/${encodeURIComponent(caseId)}/decision`,
      { method: 'POST', body: JSON.stringify({ decision, decisionReason }) },
      true
    );
  },

  submitFraudAppeal(caseId: string, appealMessage: string): Promise<{ fraudCase: FraudRiskCaseRecord }> {
    return apiRequest(
      `/finance-engine/admin/fraud/${encodeURIComponent(caseId)}/appeal`,
      { method: 'POST', body: JSON.stringify({ appealMessage }) },
      true
    );
  },

  runFinancialAutomationJob(
    jobKey: AutomationJobRunRecord['jobKey'],
    idempotencyKey?: string
  ): Promise<{ run: AutomationJobRunRecord }> {
    return apiRequest(
      '/finance-engine/admin/jobs/run',
      { method: 'POST', body: JSON.stringify({ jobKey, idempotencyKey }) },
      true
    );
  },

  verifyDatabaseBackupRestore(): Promise<{
    validChecksum: boolean;
    restoredCounts: Record<string, number>;
    appliedToLiveStore: boolean;
  }> {
    return apiRequest(
      '/finance-engine/admin/backup/verify-restore',
      { method: 'POST', body: JSON.stringify({ applyToLiveStore: false }) },
      true
    );
  },

  async downloadProfitLossReport(format: 'csv' | 'excel_csv' | 'pdf', period?: string): Promise<void> {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Sign in required to export Profit & Loss report.');
    const token = await currentUser.getIdToken();
    const qs = new URLSearchParams({ format });
    if (period) qs.set('period', period);
    const res = await fetch(`/api/v1/finance-engine/admin/reports/profit-loss/export?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Failed to export Profit & Loss report.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const ext = format === 'pdf' ? 'pdf' : 'csv';
    a.download = `matinixx-profit-loss-${period || 'current'}${format === 'excel_csv' ? '-excel' : ''}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  },
};

