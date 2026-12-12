import type { NextFunction, Response } from 'express';
import type {
  AdPlacementType,
  AdSourceType,
  AdTelemetryEventType,
  AdvertiserPackageTier,
  DividendRecordEntry,
  OperatingExpenseCategory,
} from '../../shared/contracts';
import { adServerService } from '../services/adServerService';
import { getMonthKey } from '../services/playbackTrackingService';
import { platformModulesService } from '../services/platformModulesService';
import { AppHttpError, type AuthenticatedRequest } from '../types/express';

const ALLOWED_PLACEMENTS: ReadonlySet<AdPlacementType> = new Set([
  'banner',
  'pre_roll',
  'mid_roll',
  'post_roll',
  'sponsored_content',
]);
const ALLOWED_EVENT_TYPES: ReadonlySet<AdTelemetryEventType> = new Set(['impression', 'complete', 'skip', 'click', 'error']);
const ALLOWED_SOURCES: ReadonlySet<AdSourceType> = new Set(['direct', 'ad_network']);
const ALLOWED_PACKAGES: ReadonlySet<AdvertiserPackageTier> = new Set(['starter', 'growth', 'premium', 'custom']);
const ALLOWED_EXPENSE_CATEGORIES: ReadonlySet<OperatingExpenseCategory> = new Set([
  'video_cdn_delivery',
  'content_licensing',
  'technology_backend',
  'digital_marketing',
  'operations_support',
  'sales_advertiser_mgmt',
  'legal_administration',
]);
const ALLOWED_DIVIDEND_STATUSES: ReadonlySet<DividendRecordEntry['status']> = new Set([
  'proposed',
  'board_declared',
  'paid',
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

function reqString(val: unknown, field: string, maxLen = 160): string {
  if (typeof val !== 'string' || !val.trim() || val.trim().length > maxLen) {
    throw new AppHttpError(400, 'VALIDATION_ERROR', `${field} must be a non-empty string (max ${maxLen} chars).`);
  }
  return val.trim();
}

function reqNonNegInt(val: unknown, field: string): number {
  if (typeof val !== 'number' || !Number.isInteger(val) || val < 0) {
    throw new AppHttpError(400, 'VALIDATION_ERROR', `${field} must be a non-negative integer.`);
  }
  return val;
}

export const adFinanceController = {
  // Public Ad Serving Endpoint (Home Page Banner + Video Player Pre-Roll, Mid-Roll & Post-Roll)
  serveAd(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const placement = reqString(body.placement, 'placement', 32) as AdPlacementType;
      if (!ALLOWED_PLACEMENTS.has(placement)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported ad placement "${placement}".`);
      }
      const durationSeconds =
        typeof body.durationSeconds === 'number' && Number.isFinite(body.durationSeconds) && body.durationSeconds > 0
          ? Math.floor(body.durationSeconds)
          : undefined;
      const scheduleVersion =
        typeof body.scheduleVersion === 'number' && Number.isInteger(body.scheduleVersion) && body.scheduleVersion >= 0
          ? body.scheduleVersion
          : undefined;
      const breakSource = body.breakSource === 'custom' ? 'custom' : 'automatic';

      const decision = adServerService.serveAd({
        placement,
        contentId: typeof body.contentId === 'string' ? body.contentId.trim().slice(0, 128) : undefined,
        genre: typeof body.genre === 'string' ? body.genre.trim().slice(0, 48) : undefined,
        language: typeof body.language === 'string' ? body.language.trim().slice(0, 48) : undefined,
        durationSeconds,
        adBreakId: typeof body.adBreakId === 'string' ? body.adBreakId.trim().slice(0, 128) : undefined,
        playbackSessionId:
          typeof body.playbackSessionId === 'string' ? body.playbackSessionId.trim().slice(0, 128) : undefined,
        breakSource,
        scheduleVersion,
        userId: req.actor?.uid || null,
      });

      respondOk(res, decision);
    } catch (err) {
      next(err);
    }
  },

  // Public Idempotent Ad Event Telemetry Endpoint (Paid Impression / Complete / Skip / Click / Error)
  recordAdEvent(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const eventId = reqString(body.eventId, 'eventId', 128);
      const campaignId = reqString(body.campaignId, 'campaignId', 128);
      const eventType = reqString(body.eventType, 'eventType', 24) as AdTelemetryEventType;
      if (!ALLOWED_EVENT_TYPES.has(eventType)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported ad eventType "${eventType}".`);
      }
      const placementType =
        body.placementType === 'pre_roll' || body.placementType === 'mid_roll' || body.placementType === 'post_roll'
          ? body.placementType
          : undefined;
      const breakSource = body.breakSource === 'custom' ? 'custom' : 'automatic';

      const result = adServerService.recordAdEvent({
        eventId,
        campaignId,
        eventType,
        contentId: typeof body.contentId === 'string' ? body.contentId.trim().slice(0, 128) : undefined,
        adBreakId: typeof body.adBreakId === 'string' ? body.adBreakId.trim().slice(0, 128) : undefined,
        playbackSessionId:
          typeof body.playbackSessionId === 'string' ? body.playbackSessionId.trim().slice(0, 128) : undefined,
        placementType,
        breakSource,
        userId: req.actor?.uid || null,
        reason: typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : undefined,
      });
      respondOk(res, result);
    } catch (err) {
      next(err);
    }
  },

  // Admin Ad Manager Summary
  getAdManagerSummary(_req: AuthenticatedRequest, res: Response): void {
    respondOk(res, {
      summary: adServerService.getAdManagerSummary(),
      campaigns: platformModulesService.listCampaigns(),
      advertisers: platformModulesService.listAdvertisers(),
    });
  },

  // Admin Direct Campaign Creator (supports Banner, Pre-roll, Mid-roll, Impression Limits & Media URLs)
  async createAdminDirectCampaign(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const placementType = reqString(body.placementType, 'placementType', 32) as AdPlacementType;
      if (!ALLOWED_PLACEMENTS.has(placementType)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Invalid placementType.');
      }
      const adSource = (typeof body.adSource === 'string' ? body.adSource : 'direct') as AdSourceType;
      if (!ALLOWED_SOURCES.has(adSource)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Invalid adSource.');
      }
      const packageTier = (typeof body.packageTier === 'string' ? body.packageTier : 'custom') as AdvertiserPackageTier;
      if (!ALLOWED_PACKAGES.has(packageTier)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Invalid packageTier.');
      }

      const advertisers = platformModulesService.listAdvertisers();
      const advertiserId =
        typeof body.advertiserId === 'string' && body.advertiserId.trim()
          ? body.advertiserId.trim()
          : advertisers[0]?.id;
      if (!advertiserId) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'No advertiser profile available.');
      }

      const impressionLimit =
        typeof body.impressionLimit === 'number' && Number.isInteger(body.impressionLimit) && body.impressionLimit > 0
          ? body.impressionLimit
          : undefined;

      const result = await platformModulesService.createCampaign({
        advertiserId,
        name: reqString(body.name, 'name', 120),
        placementType,
        adSource,
        packageTier,
        budgetPaise: reqNonNegInt(body.budgetPaise, 'budgetPaise'),
        cpmPaise: reqNonNegInt(body.cpmPaise, 'cpmPaise'),
        impressionLimit,
        startDate: reqString(body.startDate, 'startDate', 24),
        endDate: reqString(body.endDate, 'endDate', 24),
        targetLanguages: Array.isArray(body.targetLanguages) ? body.targetLanguages.map(String) : ['Hindi', 'English'],
        targetGenres: Array.isArray(body.targetGenres) ? body.targetGenres.map(String) : ['Drama', 'Action'],
        targetRegions: Array.isArray(body.targetRegions) ? body.targetRegions.map(String) : ['IN'],
        targetContentIds: Array.isArray(body.targetContentIds) ? body.targetContentIds.map(String) : undefined,
        vastTagUrl: typeof body.vastTagUrl === 'string' ? body.vastTagUrl : undefined,
        bannerImageUrl: typeof body.bannerImageUrl === 'string' ? body.bannerImageUrl : undefined,
        videoAdUrl: typeof body.videoAdUrl === 'string' ? body.videoAdUrl : undefined,
        clickThroughUrl: typeof body.clickThroughUrl === 'string' ? body.clickThroughUrl : undefined,
        ctaLabel: typeof body.ctaLabel === 'string' ? body.ctaLabel : undefined,
        adDurationSeconds: typeof body.adDurationSeconds === 'number' ? Math.floor(body.adDurationSeconds) : undefined,
        skipAfterSeconds: typeof body.skipAfterSeconds === 'number' ? Math.floor(body.skipAfterSeconds) : undefined,
        autoActivate: body.autoActivate !== false,
        actorUid: req.actor!.uid,
      });

      platformModulesService.logAudit({
        actorUid: req.actor!.uid,
        actorEmail: req.actor!.email || req.actor!.uid,
        actorRole: req.actor!.role,
        action: 'admin_campaign_created',
        resourceType: 'campaign',
        resourceId: result.campaign.id,
        summary: `Admin created ${result.campaign.adSource} ${result.campaign.placementType} campaign "${result.campaign.name}".`,
      });

      respondOk(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  // Admin Operating Expenses (Blueprint Section 6 & 7)
  listOperatingExpenses(req: AuthenticatedRequest, res: Response): void {
    const monthKey = typeof req.query.monthKey === 'string' ? req.query.monthKey : undefined;
    const expenses = platformModulesService.listOperatingExpenses(monthKey);
    const totalMonthlyBudgetPaise = expenses.reduce((sum, e) => sum + e.monthlyBudgetPaise, 0);
    const totalActualSpentPaise = expenses.reduce((sum, e) => sum + e.actualSpentPaise, 0);
    respondOk(res, {
      monthKey: monthKey || getMonthKey(),
      expenses,
      totalMonthlyBudgetPaise,
      totalActualSpentPaise,
      annualizedBudgetPaise: totalMonthlyBudgetPaise * 12,
    });
  },

  async upsertOperatingExpense(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const category = reqString(body.category, 'category', 40) as OperatingExpenseCategory;
      if (!ALLOWED_EXPENSE_CATEGORIES.has(category)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported expense category "${category}".`);
      }
      const record = await platformModulesService.upsertOperatingExpense({
        id: typeof body.id === 'string' ? body.id : undefined,
        monthKey: typeof body.monthKey === 'string' && body.monthKey.trim() ? body.monthKey.trim().slice(0, 7) : getMonthKey(),
        category,
        departmentLabel: reqString(body.departmentLabel, 'departmentLabel', 120),
        monthlyBudgetPaise: reqNonNegInt(body.monthlyBudgetPaise, 'monthlyBudgetPaise'),
        actualSpentPaise: reqNonNegInt(body.actualSpentPaise, 'actualSpentPaise'),
        notes: typeof body.notes === 'string' ? body.notes : undefined,
        actorUid: req.actor!.uid,
      });

      platformModulesService.logAudit({
        actorUid: req.actor!.uid,
        actorEmail: req.actor!.email || req.actor!.uid,
        actorRole: req.actor!.role,
        action: 'operating_expense_upserted',
        resourceType: 'operating_expense',
        resourceId: record.id,
        summary: `Updated expense "${record.departmentLabel}" (${record.actualSpentPaise} paise actual).`,
      });

      respondOk(res, { expense: record }, 201);
    } catch (err) {
      next(err);
    }
  },

  async deleteOperatingExpense(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = reqString(req.params.id, 'id', 128);
      await platformModulesService.deleteOperatingExpense(id);
      respondOk(res, { deleted: true, id });
    } catch (err) {
      next(err);
    }
  },

  // Admin Strategic Partner Dividend Records (Strictly separated from Ad Revenue & Rewards)
  listDividends(_req: AuthenticatedRequest, res: Response): void {
    respondOk(res, {
      dividends: platformModulesService.listDividends(),
      disclaimer:
        'Dividends are strictly non-guaranteed and may only be declared from distributable net profits upon Board & Shareholder approval under the Companies Act, 2013.',
    });
  },

  async recordDividend(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const status = (typeof body.status === 'string' ? body.status : 'proposed') as DividendRecordEntry['status'];
      if (!ALLOWED_DIVIDEND_STATUSES.has(status)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', `Unsupported dividend status "${status}".`);
      }
      const entry = await platformModulesService.recordDividend({
        financialYear: reqString(body.financialYear, 'financialYear', 16),
        partnerId: reqString(body.partnerId, 'partnerId', 128),
        declaredPoolPaise: reqNonNegInt(body.declaredPoolPaise, 'declaredPoolPaise'),
        boardResolutionRef: reqString(body.boardResolutionRef, 'boardResolutionRef', 80),
        status,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
        actorUid: req.actor!.uid,
      });

      platformModulesService.logAudit({
        actorUid: req.actor!.uid,
        actorEmail: req.actor!.email || req.actor!.uid,
        actorRole: req.actor!.role,
        action: 'partner_dividend_recorded',
        resourceType: 'dividend_record',
        resourceId: entry.id,
        summary: `Recorded ${entry.status} dividend of ${entry.partnerDividendPaise} paise for ${entry.organizationName} (FY ${entry.financialYear}).`,
      });

      respondOk(res, { dividend: entry }, 201);
    } catch (err) {
      next(err);
    }
  },
};
