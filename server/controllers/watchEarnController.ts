import type { NextFunction, Response } from 'express';
import {
  MIN_WITHDRAWAL_PAISE,
  type AdPlacementType,
  type CampaignStatus,
  type EquityAllotmentStatus,
  type PartnerTier,
  type PayoutMethod,
  type PlaybackEventType,
  type SupportTicketRecord,
  type WithdrawalStatus,
} from '../../shared/contracts';
import { adServerService } from '../services/adServerService';
import { financialEngineService } from '../services/financialEngineService';
import { notificationService } from '../services/notificationService';
import { getMonthKey, playbackTrackingService } from '../services/playbackTrackingService';
import { platformModulesService } from '../services/platformModulesService';
import {
  calculateViewerRewardPaise,
  formatMicroPaiseRateToInr,
  formatPaiseToInr,
  previewMonthlyRewardCalculation,
  rewardEngineService,
} from '../services/rewardEngineService';
import { walletLedgerService } from '../services/walletLedgerService';
import { AppHttpError, type AuthenticatedRequest } from '../types/express';

const ALLOWED_EVENTS: ReadonlySet<PlaybackEventType> = new Set([
  'start',
  'heartbeat',
  'pause',
  'resume',
  'seek',
  'buffer_start',
  'buffer_end',
  'background',
  'foreground',
  'end',
]);

const ALLOWED_PLACEMENTS: ReadonlySet<AdPlacementType> = new Set([
  'banner',
  'pre_roll',
  'mid_roll',
  'sponsored_content',
]);

const ALLOWED_PARTNER_TIERS: ReadonlySet<PartnerTier> = new Set([
  'associate_partner',
  'growth_partner',
  'strategic_partner',
  'founding_corporate_partner',
]);

const ALLOWED_TICKET_CATEGORIES: ReadonlySet<SupportTicketRecord['category']> = new Set([
  'playback',
  'wallet_withdrawal',
  'account_deletion',
  'advertiser',
  'partner',
  'general',
]);

const ALLOWED_WITHDRAWAL_STATUSES: ReadonlySet<WithdrawalStatus> = new Set([
  'pending',
  'under_review',
  'processing',
  'paid',
  'failed',
  'reversed',
  'rejected',
]);

const ALLOWED_ADV_STATUSES = new Set(['pending', 'verified', 'rejected', 'suspended'] as const);
const ALLOWED_CAMPAIGN_STATUSES: ReadonlySet<CampaignStatus> = new Set([
  'draft',
  'pending_approval',
  'active',
  'paused',
  'completed',
  'rejected',
]);
const ALLOWED_EQUITY_STATUSES: ReadonlySet<EquityAllotmentStatus> = new Set([
  'proposed_reserved',
  'pending_legal_approval',
  'board_approved_pending_roc',
  'formally_allotted',
]);
const ALLOWED_TICKET_STATUSES: ReadonlySet<SupportTicketRecord['status']> = new Set([
  'open',
  'in_progress',
  'resolved',
  'closed',
]);

function respondOk<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({
    success: true,
    data,
    meta: {
      dataSource: 'firestore_studio',
      timestamp: new Date().toISOString(),
    },
  });
}

function asNonEmptyString(val: unknown, field: string, maxLen = 160): string {
  if (typeof val !== 'string' || val.trim().length === 0 || val.trim().length > maxLen) {
    throw new AppHttpError(400, 'VALIDATION_ERROR', `${field} must be a non-empty string (max ${maxLen} chars).`);
  }
  return val.trim();
}

function asNonNegInt(val: unknown, field: string): number {
  if (typeof val !== 'number' || !Number.isInteger(val) || val < 0) {
    throw new AppHttpError(400, 'VALIDATION_ERROR', `${field} must be a non-negative integer.`);
  }
  return val;
}

export const watchEarnController = {
  // -------------------------------------------------------------------------
  // Public Watch & Earn Program Info & Published Monthly Snapshots
  // -------------------------------------------------------------------------
  getProgramOverview(req: AuthenticatedRequest, res: Response): void {
    const monthKey = getMonthKey();
    const publishedSnapshots = rewardEngineService.listPublishedSnapshots();
    const latestSnapshot = publishedSnapshots[0] || null;
    const viewerSummary = req.actor
      ? playbackTrackingService.getUserMonthSummary(req.actor.uid, monthKey)
      : null;
    const recentSessions = req.actor ? playbackTrackingService.listUserSessions(req.actor.uid, 10) : [];

    respondOk(res, {
      monthKey,
      minimumWithdrawalPaise: MIN_WITHDRAWAL_PAISE,
      maxRewardPoolPercent: 25,
      disclaimer: rewardEngineService.getDisclaimer(),
      latestPublishedRate: latestSnapshot,
      publishedSnapshots,
      viewerCurrentMonth: viewerSummary,
      recentSessions,
      legalPolicies: platformModulesService.listLegalPolicies(),
    });
  },

  // -------------------------------------------------------------------------
  // Step 04: Verified Playback Tracking API (Authenticated)
  // -------------------------------------------------------------------------
  async startWatchSession(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const uid = req.actor!.uid;
      const body = (req.body || {}) as Record<string, unknown>;
      const contentId = asNonEmptyString(body.contentId, 'contentId', 128);
      const profileId = asNonEmptyString(body.profileId || 'profile_main', 'profileId', 128);
      const contentType = asNonEmptyString(body.contentType || 'movie', 'contentType', 40);
      const episodeId = typeof body.episodeId === 'string' && body.episodeId.trim() ? body.episodeId.trim().slice(0, 128) : undefined;
      const deviceId = typeof body.deviceId === 'string' && body.deviceId.trim() ? body.deviceId.trim().slice(0, 80) : 'web_browser';
      const initialPositionSeconds = typeof body.initialPositionSeconds === 'number' && Number.isFinite(body.initialPositionSeconds)
        ? Math.max(0, Math.floor(body.initialPositionSeconds))
        : 0;
      const durationSeconds = typeof body.durationSeconds === 'number' && Number.isFinite(body.durationSeconds)
        ? Math.max(1, Math.floor(body.durationSeconds))
        : 1800;

      const session = await playbackTrackingService.startSession({
        userId: uid,
        profileId,
        contentId,
        episodeId,
        contentType,
        deviceId,
        initialPositionSeconds,
        durationSeconds,
      });

      respondOk(res, { session }, 201);
    } catch (err) {
      next(err);
    }
  },

  async recordPlaybackEvent(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const uid = req.actor!.uid;
      const body = (req.body || {}) as Record<string, unknown>;
      const sessionId = asNonEmptyString(body.sessionId, 'sessionId', 128);
      const eventType = asNonEmptyString(body.eventType, 'eventType', 32) as PlaybackEventType;
      if (!ALLOWED_EVENTS.has(eventType)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported playback eventType "${eventType}".`);
      }
      const clientEventId = asNonEmptyString(body.clientEventId, 'clientEventId', 128);
      const positionSeconds =
        typeof body.positionSeconds === 'number' && Number.isFinite(body.positionSeconds) && body.positionSeconds >= 0
          ? body.positionSeconds
          : 0;
      const durationSeconds =
        typeof body.durationSeconds === 'number' && Number.isFinite(body.durationSeconds) && body.durationSeconds > 0
          ? body.durationSeconds
          : undefined;

      const result = await playbackTrackingService.recordEvent({
        sessionId,
        userId: uid,
        eventType,
        clientEventId,
        positionSeconds,
        durationSeconds,
        isForeground: body.isForeground !== false,
        isPlaying: body.isPlaying !== false,
        isBuffering: body.isBuffering === true,
      });

      respondOk(res, result);
    } catch (err) {
      next(err);
    }
  },

  // -------------------------------------------------------------------------
  // Step 06: Viewer Cash Wallet & Withdrawal API
  // -------------------------------------------------------------------------
  getMyWallet(req: AuthenticatedRequest, res: Response): void {
    const uid = req.actor!.uid;
    const wallet = walletLedgerService.getWallet(uid);
    const ledger = walletLedgerService.listUserLedger(uid, 100);
    const withdrawals = walletLedgerService.listUserWithdrawals(uid);
    const currentMonthWatch = playbackTrackingService.getUserMonthSummary(uid);
    const policy = financialEngineService.getActivePolicy();
    const promo = financialEngineService.getPromotionalWallet(uid);
    const todayEarnedPaise = financialEngineService.getUserDailyEarnedPaise(uid);
    const ledgerReconciliation = walletLedgerService.reconcileWalletLedger(uid);

    respondOk(res, {
      wallet,
      ledger,
      withdrawals,
      currentMonthWatch,
      promotionalWallet: promo.wallet,
      promotionalTransactions: promo.transactions,
      dailyCashLimitPaise: policy.dailyCashLimitPaise,
      todayEarnedPaise,
      minimumWithdrawalPaise: policy.minimumWithdrawalPaise,
      maximumWithdrawalPaise: policy.maximumWithdrawalPaise,
      dailyWithdrawalLimitPaise: policy.dailyWithdrawalLimitPaise,
      ledgerReconciliation,
      payoutModeNotice:
        'Sandbox / Test Payout Mode is active. Withdrawal requests follow real ledger reservation, KYC, fraud, and approval workflows, and no real bank or UPI funds are moved until an approved live payout gateway is connected.',
    });
  },

  async createWithdrawalRequest(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const uid = req.actor!.uid;
      const body = (req.body || {}) as Record<string, unknown>;
      const amountPaise = asNonNegInt(body.amountPaise, 'amountPaise');
      const method = asNonEmptyString(body.method, 'method', 24) as PayoutMethod;
      const idempotencyKey = asNonEmptyString(body.idempotencyKey, 'idempotencyKey', 120);
      const policy = financialEngineService.getActivePolicy();

      const result = await walletLedgerService.createWithdrawalRequest({
        userId: uid,
        amountPaise,
        method,
        upiId: typeof body.upiId === 'string' ? body.upiId : undefined,
        bankAccountHolder: typeof body.bankAccountHolder === 'string' ? body.bankAccountHolder : undefined,
        bankAccountNumber: typeof body.bankAccountNumber === 'string' ? body.bankAccountNumber : undefined,
        bankIfsc: typeof body.bankIfsc === 'string' ? body.bankIfsc : undefined,
        idempotencyKey,
        minWithdrawalPaise: policy.minimumWithdrawalPaise,
        maxWithdrawalPaise: policy.maximumWithdrawalPaise,
        dailyWithdrawalLimitPaise: policy.dailyWithdrawalLimitPaise,
      });

      if (!result.duplicate) {
        await notificationService.emitPayoutNotification({
          userId: uid,
          status: 'withdrawal_received',
          amountLabel: formatPaiseToInr(result.request.amountPaise),
          referenceId: result.request.id,
          providerConfirmed: false,
          isSandbox: result.request.payoutMode === 'sandbox_test',
        });
      }

      platformModulesService.logAudit({
        actorUid: uid,
        actorEmail: req.actor!.email || uid,
        actorRole: req.actor!.role,
        action: 'withdrawal_requested',
        resourceType: 'withdrawal_request',
        resourceId: result.request.id,
        summary: `Viewer requested withdrawal of ${result.request.amountPaise} paise via ${result.request.method}.`,
      });

      respondOk(res, result, result.duplicate ? 200 : 201);
    } catch (err) {
      next(err);
    }
  },

  // -------------------------------------------------------------------------
  // Step 07: Advertiser Portal API
  // -------------------------------------------------------------------------
  getAdvertiserOverview(req: AuthenticatedRequest, res: Response): void {
    const uid = req.actor?.uid;
    const myProfile = uid ? platformModulesService.getAdvertiserByUser(uid) : null;
    const isAdmin = req.actor?.role === 'super_admin' || req.actor?.role === 'studio_admin' || req.actor?.role === 'finance_manager';
    const campaigns = isAdmin
      ? platformModulesService.listCampaigns()
      : myProfile
        ? platformModulesService.listCampaigns(myProfile.id)
        : platformModulesService.listCampaigns().filter((c) => c.isSampleData);
    const invoices = isAdmin
      ? platformModulesService.listInvoices()
      : myProfile
        ? platformModulesService.listInvoices(myProfile.id)
        : platformModulesService.listInvoices().slice(0, 1);

    respondOk(res, {
      profile: myProfile,
      campaigns,
      invoices,
      policyNotice:
        'MATINIXX strictly prohibits incentivized ad clicks or forced ad interactions. Viewer rewards are calculated exclusively from verified content watch time.',
    });
  },

  async registerAdvertiser(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const uid = req.actor!.uid;
      const body = (req.body || {}) as Record<string, unknown>;
      const profile = await platformModulesService.registerAdvertiser({
        userId: uid,
        companyName: asNonEmptyString(body.companyName, 'companyName', 120),
        contactName: asNonEmptyString(body.contactName, 'contactName', 80),
        contactEmail: asNonEmptyString(body.contactEmail || req.actor!.email, 'contactEmail', 140),
        gstNumber: typeof body.gstNumber === 'string' ? body.gstNumber : undefined,
        website: typeof body.website === 'string' ? body.website : undefined,
        industry: asNonEmptyString(body.industry, 'industry', 60),
      });
      platformModulesService.logAudit({
        actorUid: uid,
        actorEmail: req.actor!.email || uid,
        actorRole: req.actor!.role,
        action: 'advertiser_registered',
        resourceType: 'advertiser',
        resourceId: profile.id,
        summary: `Advertiser "${profile.companyName}" submitted profile.`,
      });
      respondOk(res, { profile }, 201);
    } catch (err) {
      next(err);
    }
  },

  async createCampaign(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const uid = req.actor!.uid;
      const body = (req.body || {}) as Record<string, unknown>;
      const myProfile = platformModulesService.getAdvertiserByUser(uid);
      const isAdmin = req.actor!.role === 'super_admin' || req.actor!.role === 'studio_admin';
      const advertiserId =
        isAdmin && typeof body.advertiserId === 'string'
          ? body.advertiserId.trim()
          : myProfile?.id;

      if (!advertiserId) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Register an advertiser company profile before creating a campaign.');
      }

      const placementType = asNonEmptyString(body.placementType, 'placementType', 32) as AdPlacementType;
      if (!ALLOWED_PLACEMENTS.has(placementType)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Invalid placementType.');
      }

      const impressionLimit =
        typeof body.impressionLimit === 'number' && Number.isInteger(body.impressionLimit) && body.impressionLimit > 0
          ? body.impressionLimit
          : undefined;
      const adSource = body.adSource === 'ad_network' ? 'ad_network' : 'direct';
      const packageTier =
        body.packageTier === 'starter' || body.packageTier === 'growth' || body.packageTier === 'premium'
          ? body.packageTier
          : 'custom';

      const result = await platformModulesService.createCampaign({
        advertiserId,
        name: asNonEmptyString(body.name, 'name', 120),
        placementType,
        adSource,
        packageTier,
        budgetPaise: asNonNegInt(body.budgetPaise, 'budgetPaise'),
        cpmPaise: asNonNegInt(body.cpmPaise, 'cpmPaise'),
        impressionLimit,
        startDate: asNonEmptyString(body.startDate, 'startDate', 24),
        endDate: asNonEmptyString(body.endDate, 'endDate', 24),
        targetLanguages: Array.isArray(body.targetLanguages) ? body.targetLanguages.map(String) : ['Hindi', 'English'],
        targetGenres: Array.isArray(body.targetGenres) ? body.targetGenres.map(String) : ['Drama', 'Action'],
        targetRegions: Array.isArray(body.targetRegions) ? body.targetRegions.map(String) : ['IN'],
        targetContentIds: Array.isArray(body.targetContentIds) ? body.targetContentIds.map(String) : undefined,
        vastTagUrl: typeof body.vastTagUrl === 'string' ? body.vastTagUrl : undefined,
        creativeUrl: typeof body.creativeUrl === 'string' ? body.creativeUrl : undefined,
        bannerImageUrl: typeof body.bannerImageUrl === 'string' ? body.bannerImageUrl : undefined,
        videoAdUrl: typeof body.videoAdUrl === 'string' ? body.videoAdUrl : undefined,
        clickThroughUrl: typeof body.clickThroughUrl === 'string' ? body.clickThroughUrl : undefined,
        ctaLabel: typeof body.ctaLabel === 'string' ? body.ctaLabel : undefined,
      });

      platformModulesService.logAudit({
        actorUid: uid,
        actorEmail: req.actor!.email || uid,
        actorRole: req.actor!.role,
        action: 'campaign_created',
        resourceType: 'campaign',
        resourceId: result.campaign.id,
        summary: `Campaign "${result.campaign.name}" created with budget ${result.campaign.budgetPaise} paise.`,
      });
      respondOk(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  // -------------------------------------------------------------------------
  // Step 08: Strategic Ad Partner & Equity Portal API
  // -------------------------------------------------------------------------
  getPartnerOverview(req: AuthenticatedRequest, res: Response): void {
    const uid = req.actor?.uid;
    const isAdminOrFinance =
      req.actor?.role === 'super_admin' ||
      req.actor?.role === 'studio_admin' ||
      req.actor?.role === 'finance_manager';

    const allPartners = platformModulesService.listPartners();
    const partners = isAdminOrFinance
      ? allPartners
      : allPartners.filter((p) => p.userId === uid || p.isSampleData);

    const allEquity = platformModulesService.listEquityRecords();
    const partnerIds = new Set(partners.map((p) => p.id));
    const equityRecords = isAdminOrFinance
      ? allEquity
      : allEquity.filter((e) => partnerIds.has(e.partnerId));

    const totalReservedEquityBps = allPartners.reduce((sum, p) => sum + p.proposedEquityPercentBps, 0);

    respondOk(res, {
      partners,
      equityRecords,
      equityReserveCapPercent: 25,
      reservedEquityPercent: Number((totalReservedEquityBps / 100).toFixed(2)),
      minimumCommitmentPaise: 10_000_000,
      legalNotice:
        'Proposed Private Limited Company structure. Advertising Services Contribution and Equity Subscription are strictly separated. Unissued equity is marked Proposed/Reserved and never auto-issued without legal approval, board resolution, valuation report, and ROC allotment.',
    });
  },

  async submitPartnerProposal(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const uid = req.actor!.uid;
      const body = (req.body || {}) as Record<string, unknown>;
      const tier = asNonEmptyString(body.tier, 'tier', 40) as PartnerTier;
      if (!ALLOWED_PARTNER_TIERS.has(tier)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Invalid partner tier.');
      }

      const partner = await platformModulesService.createOrUpdateStrategicPartner({
        userId: uid,
        organizationName: asNonEmptyString(body.organizationName, 'organizationName', 140),
        contactPerson: asNonEmptyString(body.contactPerson, 'contactPerson', 80),
        contactEmail: asNonEmptyString(body.contactEmail || req.actor!.email, 'contactEmail', 140),
        tier,
        advertisingServicesContributionPaise: asNonNegInt(
          body.advertisingServicesContributionPaise,
          'advertisingServicesContributionPaise'
        ),
        equitySubscriptionPaise: asNonNegInt(body.equitySubscriptionPaise, 'equitySubscriptionPaise'),
        proposedEquityPercentBps: asNonNegInt(body.proposedEquityPercentBps, 'proposedEquityPercentBps'),
        valuationBasisInr: typeof body.valuationBasisInr === 'string' ? body.valuationBasisInr : undefined,
      });

      platformModulesService.logAudit({
        actorUid: uid,
        actorEmail: req.actor!.email || uid,
        actorRole: req.actor!.role,
        action: 'strategic_partner_proposal_submitted',
        resourceType: 'strategic_partner',
        resourceId: partner.id,
        summary: `Partner "${partner.organizationName}" proposed ad services ${partner.advertisingServicesContributionPaise}p + equity ${partner.equitySubscriptionPaise}p (status: proposed_reserved).`,
      });
      respondOk(res, { partner }, 201);
    } catch (err) {
      next(err);
    }
  },

  // -------------------------------------------------------------------------
  // Support Tickets (Viewer + Support Manager / Admin)
  // -------------------------------------------------------------------------
  listMyTickets(req: AuthenticatedRequest, res: Response): void {
    const uid = req.actor!.uid;
    const isSupportOrAdmin =
      req.actor!.role === 'super_admin' ||
      req.actor!.role === 'studio_admin' ||
      req.actor!.role === 'support_manager';
    respondOk(res, {
      tickets: platformModulesService.listSupportTickets(isSupportOrAdmin ? undefined : uid),
    });
  },

  async createTicket(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const uid = req.actor!.uid;
      const body = (req.body || {}) as Record<string, unknown>;
      const category = asNonEmptyString(body.category || 'general', 'category', 32) as SupportTicketRecord['category'];
      if (!ALLOWED_TICKET_CATEGORIES.has(category)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported ticket category "${category}".`);
      }
      const ticket = await platformModulesService.createSupportTicket({
        userId: uid,
        userEmail: req.actor!.email || uid,
        category,
        subject: asNonEmptyString(body.subject, 'subject', 140),
        description: asNonEmptyString(body.description, 'description', 1500),
      });
      respondOk(res, { ticket }, 201);
    } catch (err) {
      next(err);
    }
  },

  // -------------------------------------------------------------------------
  // Step 05 & 09: Super Admin ERP & Finance Manager Endpoints
  // -------------------------------------------------------------------------
  async getAdminDashboard(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const kpis = await platformModulesService.getSuperAdminKpis();
      respondOk(res, {
        kpis,
        budgets: rewardEngineService.listBudgets(),
        publishedSnapshots: rewardEngineService.listPublishedSnapshots(),
        withdrawals: walletLedgerService.listAllWithdrawals(),
        payouts: walletLedgerService.listAllPayouts(),
        wallets: walletLedgerService.listAllWallets(),
        advertisers: platformModulesService.listAdvertisers(),
        campaigns: platformModulesService.listCampaigns(),
        partners: platformModulesService.listPartners(),
        equityRecords: platformModulesService.listEquityRecords(),
        invoices: platformModulesService.listInvoices(),
        supportTickets: platformModulesService.listSupportTickets(),
        fraudAlerts: playbackTrackingService.listFraudAlerts(),
        recentSessions: playbackTrackingService.listAllRecentSessions(30),
        legalPolicies: platformModulesService.listLegalPolicies(),
        auditLogs: platformModulesService.listAuditLogs(80),
        adSummary: adServerService.getAdManagerSummary(),
        expenses: platformModulesService.listOperatingExpenses(),
        dividends: platformModulesService.listDividends(),
      });
    } catch (err) {
      next(err);
    }
  },

  async previewOrSaveRewardBudget(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const monthKey = asNonEmptyString(body.monthKey || getMonthKey(), 'monthKey', 7);
      const collectedNetAdRevenuePaise = asNonNegInt(body.collectedNetAdRevenuePaise, 'collectedNetAdRevenuePaise');
      const rewardPoolPercentBps = asNonNegInt(body.rewardPoolPercentBps, 'rewardPoolPercentBps');
      const previewOnly = body.previewOnly === true;

      const viewerMinutes = playbackTrackingService.listMonthEligibleMinutes(monthKey);

      if (previewOnly) {
        const preview = previewMonthlyRewardCalculation({
          monthKey,
          collectedNetAdRevenuePaise,
          rewardPoolPercentBps,
          viewerMinutes: viewerMinutes.map((m) => ({
            userId: m.userId,
            eligibleMinutes: m.eligibleMinutes,
          })),
        });
        respondOk(res, { preview });
        return;
      }

      const result = await rewardEngineService.saveDraftOrSubmitBudget({
        monthKey,
        collectedNetAdRevenuePaise,
        rewardPoolPercentBps,
        viewerMinutes,
        actorUid: req.actor!.uid,
        submitForApproval: body.submitForApproval === true,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
      });

      platformModulesService.logAudit({
        actorUid: req.actor!.uid,
        actorEmail: req.actor!.email || req.actor!.uid,
        actorRole: req.actor!.role,
        action: 'reward_budget_saved',
        resourceType: 'reward_budget',
        resourceId: result.budget.id,
        summary: `Saved reward budget for ${monthKey}: pool ${result.budget.rewardPoolPaise}p (${(rewardPoolPercentBps / 100).toFixed(2)}%).`,
      });

      respondOk(res, result);
    } catch (err) {
      next(err);
    }
  },

  async approvePublishAndDistributeMonth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const monthKey = asNonEmptyString(body.monthKey, 'monthKey', 7);
      const viewerMinutes = playbackTrackingService.listMonthEligibleMinutes(monthKey);
      const eligibleViewers = viewerMinutes.filter((v) => v.eligibleMinutes > 0);

      const { budget, snapshot } = await rewardEngineService.approveAndPublishMonth({
        monthKey,
        actorUid: req.actor!.uid,
        eligibleViewerCount: eligibleViewers.length,
      });

      let creditedCount = 0;
      let totalCreditedPaise = 0;
      for (const viewer of eligibleViewers) {
        const rewardPaise = calculateViewerRewardPaise(viewer.eligibleMinutes, snapshot.rateMicroPaisePerMinute);
        if (rewardPaise > 0) {
          const { duplicate } = await walletLedgerService.creditMonthlyReward({
            userId: viewer.userId,
            monthKey,
            amountPaise: rewardPaise,
            referenceId: snapshot.id,
            actorUid: req.actor!.uid,
            isSandbox: true,
          });
          if (!duplicate) {
            creditedCount += 1;
            totalCreditedPaise += rewardPaise;
            await notificationService.emitNotification({
              userId: viewer.userId,
              type: 'reward_credited',
              title: `Watch & Earn Reward Credited (${monthKey})`,
              message: `${formatPaiseToInr(rewardPaise)} has been credited to your MATINIXX Cash Wallet for ${viewer.eligibleMinutes} verified minutes watched in ${monthKey}.`,
              actionUrl: '/wallet',
              referenceId: snapshot.id,
              isSandbox: true,
            });
          }
        }
      }

      const finalBudget = (await rewardEngineService.markBudgetDistributed(monthKey)) || budget;

      await notificationService.emitNotification({
        userId: null,
        type: 'reward_rate_published',
        title: `Monthly Reward Rate Published for ${monthKey}`,
        message: `Immutable monthly rate ${formatMicroPaiseRateToInr(snapshot.rateMicroPaisePerMinute)} has been published from approved collected net ad revenue.`,
        actionUrl: '/watch-and-earn',
        referenceId: snapshot.id,
        isSandbox: true,
      });

      platformModulesService.logAudit({
        actorUid: req.actor!.uid,
        actorEmail: req.actor!.email || req.actor!.uid,
        actorRole: req.actor!.role,
        action: 'reward_month_published_and_distributed',
        resourceType: 'monthly_reward_rate',
        resourceId: snapshot.id,
        summary: `Published immutable rate ${snapshot.rateMicroPaisePerMinute} micro-paise/min for ${monthKey}; credited ${creditedCount} viewers (${totalCreditedPaise} paise).`,
      });

      respondOk(res, {
        budget: finalBudget,
        snapshot,
        distribution: { creditedCount, totalCreditedPaise },
      });
    } catch (err) {
      next(err);
    }
  },

  async reviewWithdrawal(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const withdrawalId = asNonEmptyString(req.params.id, 'id', 128);
      const body = (req.body || {}) as Record<string, unknown>;
      const nextStatus = asNonEmptyString(body.status, 'status', 32) as WithdrawalStatus;
      if (!ALLOWED_WITHDRAWAL_STATUSES.has(nextStatus)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported withdrawal status "${nextStatus}".`);
      }
      const reason = typeof body.reason === 'string' ? body.reason : undefined;

      const result = await walletLedgerService.transitionWithdrawal({
        withdrawalId,
        nextStatus,
        actorUid: req.actor!.uid,
        reason,
      });

      // Strictly emit payout_failed on rejection/failure/reversal; NEVER send a false live payout_completed
      // notification from manual clicks—payout_completed is strictly emitted after verified provider webhook confirmation!
      if (nextStatus === 'rejected' || nextStatus === 'failed' || nextStatus === 'reversed') {
        await notificationService.emitPayoutNotification({
          userId: result.request.userId,
          status: 'payout_failed',
          amountLabel: formatPaiseToInr(result.request.amountPaise),
          referenceId: result.request.id,
          providerConfirmed: false,
          isSandbox: result.request.payoutMode === 'sandbox_test',
          reason: reason || nextStatus,
        });
      }

      platformModulesService.logAudit({
        actorUid: req.actor!.uid,
        actorEmail: req.actor!.email || req.actor!.uid,
        actorRole: req.actor!.role,
        action: 'withdrawal_status_updated',
        resourceType: 'withdrawal_request',
        resourceId: withdrawalId,
        summary: `Withdrawal ${withdrawalId} transitioned to ${nextStatus}.`,
      });

      respondOk(res, result);
    } catch (err) {
      next(err);
    }
  },

  async reconcilePayout(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const payoutId = asNonEmptyString(req.params.id, 'id', 128);
      const payout = await walletLedgerService.reconcilePayout(payoutId, req.actor!.uid);
      platformModulesService.logAudit({
        actorUid: req.actor!.uid,
        actorEmail: req.actor!.email || req.actor!.uid,
        actorRole: req.actor!.role,
        action: 'payout_reconciled',
        resourceType: 'payout_transaction',
        resourceId: payout.id,
        summary: `Payout ${payout.providerReference} reconciled by Finance/Admin.`,
      });
      respondOk(res, { payout });
    } catch (err) {
      next(err);
    }
  },

  async reviewAdvertiser(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const advertiserId = asNonEmptyString(req.params.id, 'id', 128);
      const body = (req.body || {}) as Record<string, unknown>;
      const status = asNonEmptyString(body.verificationStatus, 'verificationStatus', 24) as 'pending' | 'verified' | 'rejected' | 'suspended';
      if (!ALLOWED_ADV_STATUSES.has(status)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported advertiser verificationStatus "${status}".`);
      }
      const advertiser = await platformModulesService.verifyAdvertiser(advertiserId, status, req.actor!.uid);
      respondOk(res, { advertiser });
    } catch (err) {
      next(err);
    }
  },

  async reviewCampaign(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const campaignId = asNonEmptyString(req.params.id, 'id', 128);
      const body = (req.body || {}) as Record<string, unknown>;
      const status = asNonEmptyString(body.status, 'status', 24) as CampaignStatus;
      if (!ALLOWED_CAMPAIGN_STATUSES.has(status)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported campaign status "${status}".`);
      }
      const reason = typeof body.reason === 'string' ? body.reason : undefined;
      const campaign = await platformModulesService.reviewCampaign(campaignId, status, req.actor!.uid, reason);
      platformModulesService.logAudit({
        actorUid: req.actor!.uid,
        actorEmail: req.actor!.email || req.actor!.uid,
        actorRole: req.actor!.role,
        action: 'campaign_reviewed',
        resourceType: 'campaign',
        resourceId: campaign.id,
        summary: `Campaign "${campaign.name}" status updated to ${status}.`,
      });
      respondOk(res, { campaign });
    } catch (err) {
      next(err);
    }
  },

  async updateEquityRecord(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const equityId = asNonEmptyString(req.params.id, 'id', 128);
      const body = (req.body || {}) as Record<string, unknown>;
      const status = asNonEmptyString(body.status, 'status', 40) as EquityAllotmentStatus;
      if (!ALLOWED_EQUITY_STATUSES.has(status)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported equity allotment status "${status}".`);
      }
      const record = await platformModulesService.updateEquityRecordStatus({
        equityRecordId: equityId,
        status,
        rocFilingReference: typeof body.rocFilingReference === 'string' ? body.rocFilingReference : undefined,
        boardResolutionDate: typeof body.boardResolutionDate === 'string' ? body.boardResolutionDate : undefined,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
        actorUid: req.actor!.uid,
        actorRole: req.actor!.role,
      });
      platformModulesService.logAudit({
        actorUid: req.actor!.uid,
        actorEmail: req.actor!.email || req.actor!.uid,
        actorRole: req.actor!.role,
        action: 'equity_record_updated',
        resourceType: 'equity_record',
        resourceId: record.id,
        summary: `Equity record for "${record.organizationName}" updated to ${status}.`,
      });
      respondOk(res, { record });
    } catch (err) {
      next(err);
    }
  },

  async updateSupportTicket(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const ticketId = asNonEmptyString(req.params.id, 'id', 128);
      const body = (req.body || {}) as Record<string, unknown>;
      const status = asNonEmptyString(body.status, 'status', 24) as SupportTicketRecord['status'];
      if (!ALLOWED_TICKET_STATUSES.has(status)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported ticket status "${status}".`);
      }
      const ticket = await platformModulesService.updateSupportTicket(ticketId, {
        status,
        resolutionNote: typeof body.resolutionNote === 'string' ? body.resolutionNote : undefined,
        actorUid: req.actor!.uid,
      });
      respondOk(res, { ticket });
    } catch (err) {
      next(err);
    }
  },

  exportAdminCsv(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const dataset = asNonEmptyString(req.params.dataset, 'dataset', 24);
      if (!['ledger', 'withdrawals', 'campaigns', 'partners', 'audit'].includes(dataset)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Unsupported CSV export dataset.');
      }
      const csv = platformModulesService.exportCsv(
        dataset as 'ledger' | 'withdrawals' | 'campaigns' | 'partners' | 'audit'
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="matinixx-${dataset}-${getMonthKey()}.csv"`);
      res.status(200).send(csv);
    } catch (err) {
      next(err);
    }
  },
};
