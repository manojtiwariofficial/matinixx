import type { NextFunction, Response } from 'express';
import type {
  AdBreakFormat,
  AdBreakPlacementMode,
  AdBreakSource,
  ConflictResolutionPriority,
  VideoAdPlacementType,
} from '../../shared/contracts';
import { adBreakManagerService } from '../services/adBreakManagerService';
import { AppHttpError, type AuthenticatedRequest } from '../types/express';

const ALLOWED_MODES: ReadonlySet<AdBreakPlacementMode> = new Set(['automatic', 'custom', 'hybrid']);
const ALLOWED_PLACEMENTS: ReadonlySet<VideoAdPlacementType> = new Set(['pre_roll', 'mid_roll', 'post_roll']);
const ALLOWED_PRIORITIES: ReadonlySet<ConflictResolutionPriority> = new Set(['custom_first', 'auto_first']);
const ALLOWED_FORMATS: ReadonlySet<AdBreakFormat> = new Set(['video_mp4', 'vast_tag', 'direct_sponsor']);
const ALLOWED_PERIODS = new Set(['today', 'yesterday', 'last_7d', 'last_30d', 'custom']);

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

function reqId(val: unknown, field: string): string {
  if (typeof val !== 'string' || !val.trim() || val.trim().length > 128 || !/^[a-zA-Z0-9_\-]+$/.test(val.trim())) {
    throw new AppHttpError(400, 'VALIDATION_ERROR', `${field} must be a valid alphanumeric/underscore/hyphen ID.`);
  }
  return val.trim();
}

function actorFromReq(req: AuthenticatedRequest) {
  return {
    uid: req.actor!.uid,
    email: req.actor!.email || req.actor!.uid,
    role: req.actor!.role,
  };
}

export const adBreakManagerController = {
  // Public viewer-safe playback schedule (returns ONLY published immutable snapshot — zero internal admin config)
  getPublishedPlaybackSchedule(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const contentId = reqId(req.params.contentId, 'contentId');
      const durQuery = Number(req.query.durationSeconds);
      const durationOverride = Number.isFinite(durQuery) && durQuery > 0 ? Math.floor(durQuery) : undefined;
      const schedule = adBreakManagerService.getPublishedScheduleForPlayer(contentId, durationOverride);
      respondOk(res, schedule);
    } catch (err) {
      next(err);
    }
  },

  // Global Default Ad Settings (Read: Admin/Content Manager; Write/Apply: Admin ONLY)
  getGlobalSettings(_req: AuthenticatedRequest, res: Response): void {
    respondOk(res, { settings: adBreakManagerService.getGlobalSettings() });
  },

  updateGlobalSettings(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      if (body.default_placement_mode !== undefined) {
        if (typeof body.default_placement_mode !== 'string' || !ALLOWED_MODES.has(body.default_placement_mode as AdBreakPlacementMode)) {
          throw new AppHttpError(400, 'VALIDATION_ERROR', 'Invalid default_placement_mode.');
        }
      }
      const updated = adBreakManagerService.updateGlobalSettings(
        {
          enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
          default_interval_seconds:
            typeof body.default_interval_seconds === 'number' ? body.default_interval_seconds : undefined,
          first_break_seconds: typeof body.first_break_seconds === 'number' ? body.first_break_seconds : undefined,
          minimum_gap_seconds: typeof body.minimum_gap_seconds === 'number' ? body.minimum_gap_seconds : undefined,
          maximum_breaks: typeof body.maximum_breaks === 'number' ? body.maximum_breaks : undefined,
          maximum_ads_per_break:
            typeof body.maximum_ads_per_break === 'number' ? body.maximum_ads_per_break : undefined,
          maximum_ad_duration_seconds:
            typeof body.maximum_ad_duration_seconds === 'number' ? body.maximum_ad_duration_seconds : undefined,
          maximum_total_ad_duration_per_hour_seconds:
            typeof body.maximum_total_ad_duration_per_hour_seconds === 'number'
              ? body.maximum_total_ad_duration_per_hour_seconds
              : undefined,
          default_placement_mode: body.default_placement_mode as AdBreakPlacementMode | undefined,
          allow_pre_roll: typeof body.allow_pre_roll === 'boolean' ? body.allow_pre_roll : undefined,
          allow_post_roll: typeof body.allow_post_roll === 'boolean' ? body.allow_post_roll : undefined,
          allowed_categories: Array.isArray(body.allowed_categories) ? body.allowed_categories.map(String) : undefined,
          disabled_content_ids: Array.isArray(body.disabled_content_ids)
            ? body.disabled_content_ids.map(String)
            : undefined,
          disabled_content_categories: Array.isArray(body.disabled_content_categories)
            ? body.disabled_content_categories.map(String)
            : undefined,
        },
        actorFromReq(req)
      );
      respondOk(res, { settings: updated });
    } catch (err) {
      next(err);
    }
  },

  applyGlobalDefaults(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      if (!Array.isArray(body.targetContentIds) || body.targetContentIds.length === 0) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Select at least one targetContentId to apply default settings.');
      }
      const targetContentIds = body.targetContentIds.map((id) => reqId(id, 'targetContentId'));
      const result = adBreakManagerService.applyGlobalDefaultsToVideos(
        {
          targetContentIds,
          overwriteCustom: body.overwriteCustom === true,
          publishImmediately: body.publishImmediately === true,
        },
        actorFromReq(req)
      );
      respondOk(res, result);
    } catch (err) {
      next(err);
    }
  },

  // Catalog & Individual Video Ad Workspace
  listCatalog(_req: AuthenticatedRequest, res: Response): void {
    respondOk(res, {
      items: adBreakManagerService.listCatalogWithAdConfigs(),
      globalSettings: adBreakManagerService.getGlobalSettings(),
    });
  },

  getContentWorkspace(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const contentId = reqId(req.params.contentId, 'contentId');
      const workspace = adBreakManagerService.getContentAdWorkspace(contentId);
      respondOk(res, workspace);
    } catch (err) {
      next(err);
    }
  },

  updateContentSettings(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const contentId = reqId(req.params.contentId, 'contentId');
      const body = (req.body || {}) as Record<string, unknown>;
      if (body.placement_mode !== undefined && !ALLOWED_MODES.has(body.placement_mode as AdBreakPlacementMode)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Invalid placement_mode.');
      }
      if (body.conflict_priority !== undefined && !ALLOWED_PRIORITIES.has(body.conflict_priority as ConflictResolutionPriority)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Invalid conflict_priority.');
      }

      const result = adBreakManagerService.updateContentSettings(
        contentId,
        {
          placement_mode: body.placement_mode as AdBreakPlacementMode | undefined,
          automatic_ads_enabled: typeof body.automatic_ads_enabled === 'boolean' ? body.automatic_ads_enabled : undefined,
          custom_ads_enabled: typeof body.custom_ads_enabled === 'boolean' ? body.custom_ads_enabled : undefined,
          ads_disabled: typeof body.ads_disabled === 'boolean' ? body.ads_disabled : undefined,
          allow_pre_roll: typeof body.allow_pre_roll === 'boolean' ? body.allow_pre_roll : undefined,
          allow_post_roll: typeof body.allow_post_roll === 'boolean' ? body.allow_post_roll : undefined,
          custom_interval_seconds:
            body.custom_interval_seconds === null || typeof body.custom_interval_seconds === 'number'
              ? (body.custom_interval_seconds as number | null)
              : undefined,
          first_break_seconds:
            body.first_break_seconds === null || typeof body.first_break_seconds === 'number'
              ? (body.first_break_seconds as number | null)
              : undefined,
          minimum_gap_seconds:
            body.minimum_gap_seconds === null || typeof body.minimum_gap_seconds === 'number'
              ? (body.minimum_gap_seconds as number | null)
              : undefined,
          maximum_breaks:
            body.maximum_breaks === null || typeof body.maximum_breaks === 'number'
              ? (body.maximum_breaks as number | null)
              : undefined,
          maximum_ads_per_break:
            body.maximum_ads_per_break === null || typeof body.maximum_ads_per_break === 'number'
              ? (body.maximum_ads_per_break as number | null)
              : undefined,
          maximum_ad_duration_seconds:
            body.maximum_ad_duration_seconds === null || typeof body.maximum_ad_duration_seconds === 'number'
              ? (body.maximum_ad_duration_seconds as number | null)
              : undefined,
          conflict_priority: body.conflict_priority as ConflictResolutionPriority | undefined,
        },
        actorFromReq(req)
      );
      respondOk(res, result);
    } catch (err) {
      next(err);
    }
  },

  createCustomBreak(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const contentId = reqId(req.params.contentId, 'contentId');
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.timestamp_seconds !== 'number' || !Number.isFinite(body.timestamp_seconds)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'timestamp_seconds must be a number.');
      }
      const placementType = (typeof body.placement_type === 'string' ? body.placement_type : 'mid_roll') as VideoAdPlacementType;
      if (!ALLOWED_PLACEMENTS.has(placementType)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', `Invalid placement_type "${placementType}".`);
      }

      const formats = Array.isArray(body.allowed_formats)
        ? body.allowed_formats.filter((f): f is AdBreakFormat => typeof f === 'string' && ALLOWED_FORMATS.has(f as AdBreakFormat))
        : undefined;

      const result = adBreakManagerService.createCustomBreak(
        contentId,
        {
          timestamp_seconds: body.timestamp_seconds,
          placement_type: placementType,
          maximum_ads: typeof body.maximum_ads === 'number' ? body.maximum_ads : undefined,
          maximum_duration_seconds:
            typeof body.maximum_duration_seconds === 'number' ? body.maximum_duration_seconds : undefined,
          enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
          priority: typeof body.priority === 'number' ? body.priority : undefined,
          allowed_categories: Array.isArray(body.allowed_categories) ? body.allowed_categories.map(String) : undefined,
          allowed_formats: formats,
          label: typeof body.label === 'string' ? body.label : undefined,
        },
        actorFromReq(req)
      );
      respondOk(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  updateCustomBreak(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const breakId = reqId(req.params.breakId, 'breakId');
      const body = (req.body || {}) as Record<string, unknown>;
      if (body.placement_type !== undefined && !ALLOWED_PLACEMENTS.has(body.placement_type as VideoAdPlacementType)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Invalid placement_type.');
      }
      const formats = Array.isArray(body.allowed_formats)
        ? body.allowed_formats.filter((f): f is AdBreakFormat => typeof f === 'string' && ALLOWED_FORMATS.has(f as AdBreakFormat))
        : undefined;

      const result = adBreakManagerService.updateCustomBreak(
        breakId,
        {
          timestamp_seconds: typeof body.timestamp_seconds === 'number' ? body.timestamp_seconds : undefined,
          placement_type: body.placement_type as VideoAdPlacementType | undefined,
          maximum_ads: typeof body.maximum_ads === 'number' ? body.maximum_ads : undefined,
          maximum_duration_seconds:
            typeof body.maximum_duration_seconds === 'number' ? body.maximum_duration_seconds : undefined,
          enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
          priority: typeof body.priority === 'number' ? body.priority : undefined,
          allowed_categories: Array.isArray(body.allowed_categories) ? body.allowed_categories.map(String) : undefined,
          allowed_formats: formats,
          label: typeof body.label === 'string' ? body.label : undefined,
        },
        actorFromReq(req)
      );
      respondOk(res, result);
    } catch (err) {
      next(err);
    }
  },

  deleteCustomBreak(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const breakId = reqId(req.params.breakId, 'breakId');
      const result = adBreakManagerService.deleteCustomBreak(breakId, actorFromReq(req));
      respondOk(res, result);
    } catch (err) {
      next(err);
    }
  },

  publishSchedule(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const contentId = reqId(req.params.contentId, 'contentId');
      const version = adBreakManagerService.publishScheduleVersion(contentId, actorFromReq(req));
      respondOk(res, { version }, 201);
    } catch (err) {
      next(err);
    }
  },

  assignCampaign(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const adBreakId = reqId(req.params.breakId, 'breakId');
      const body = (req.body || {}) as Record<string, unknown>;
      const contentId = reqId(body.content_id, 'content_id');
      const campaignId = reqId(body.campaign_id, 'campaign_id');
      const assignment = adBreakManagerService.assignCampaignToBreak(
        {
          ad_break_id: adBreakId,
          content_id: contentId,
          campaign_id: campaignId,
          priority: typeof body.priority === 'number' ? body.priority : undefined,
          status: body.status === 'paused' ? 'paused' : 'active',
        },
        actorFromReq(req)
      );
      respondOk(res, { assignment }, 201);
    } catch (err) {
      next(err);
    }
  },

  removeCampaignAssignment(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const assignmentId = reqId(req.params.assignmentId, 'assignmentId');
      const result = adBreakManagerService.removeCampaignAssignment(assignmentId, actorFromReq(req));
      respondOk(res, result);
    } catch (err) {
      next(err);
    }
  },

  getAnalytics(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const q = req.query;
      const period = typeof q.period === 'string' && ALLOWED_PERIODS.has(q.period) ? q.period : 'last_30d';
      const placementType =
        typeof q.placementType === 'string' && ALLOWED_PLACEMENTS.has(q.placementType as VideoAdPlacementType)
          ? (q.placementType as VideoAdPlacementType)
          : undefined;
      const breakSource =
        q.breakSource === 'automatic' || q.breakSource === 'custom' ? (q.breakSource as AdBreakSource) : undefined;

      const report = adBreakManagerService.getAnalyticsReport({
        period: period as 'today' | 'yesterday' | 'last_7d' | 'last_30d' | 'custom',
        startDate: typeof q.startDate === 'string' ? q.startDate : undefined,
        endDate: typeof q.endDate === 'string' ? q.endDate : undefined,
        contentId: typeof q.contentId === 'string' && q.contentId.trim() ? q.contentId.trim() : undefined,
        campaignId: typeof q.campaignId === 'string' && q.campaignId.trim() ? q.campaignId.trim() : undefined,
        advertiserId: typeof q.advertiserId === 'string' && q.advertiserId.trim() ? q.advertiserId.trim() : undefined,
        placementType,
        breakSource,
      });
      respondOk(res, report);
    } catch (err) {
      next(err);
    }
  },

  exportAnalytics(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const q = req.query;
      const period = typeof q.period === 'string' && ALLOWED_PERIODS.has(q.period) ? q.period : 'last_30d';
      const excel = q.format === 'excel_csv';
      const placementType =
        typeof q.placementType === 'string' && ALLOWED_PLACEMENTS.has(q.placementType as VideoAdPlacementType)
          ? (q.placementType as VideoAdPlacementType)
          : undefined;
      const breakSource =
        q.breakSource === 'automatic' || q.breakSource === 'custom' ? (q.breakSource as AdBreakSource) : undefined;

      const csv = adBreakManagerService.exportAnalyticsCsv(
        {
          period: period as 'today' | 'yesterday' | 'last_7d' | 'last_30d' | 'custom',
          startDate: typeof q.startDate === 'string' ? q.startDate : undefined,
          endDate: typeof q.endDate === 'string' ? q.endDate : undefined,
          contentId: typeof q.contentId === 'string' && q.contentId.trim() ? q.contentId.trim() : undefined,
          campaignId: typeof q.campaignId === 'string' && q.campaignId.trim() ? q.campaignId.trim() : undefined,
          advertiserId: typeof q.advertiserId === 'string' && q.advertiserId.trim() ? q.advertiserId.trim() : undefined,
          placementType,
          breakSource,
        },
        excel
      );

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="matinixx-ad-breaks-${period}${excel ? '-excel' : ''}.csv"`
      );
      res.status(200).send(csv);
    } catch (err) {
      next(err);
    }
  },
};
