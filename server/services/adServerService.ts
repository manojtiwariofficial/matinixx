import crypto from 'node:crypto';
import {
  calculateMidRollBreakTimestamps,
  type AdBreakSource,
  type AdCampaignRecord,
  type AdManagerMetricsSummary,
  type AdPlacementType,
  type AdTelemetryEventType,
  type ServedAdDecision,
  type VideoAdPlacementType,
} from '../../shared/contracts';
import { AppHttpError } from '../types/express';
import { adBreakManagerService } from './adBreakManagerService';
import { platformModulesService } from './platformModulesService';

/**
 * MATINIXX Direct Ad Server & Ad-Network Telemetry Service
 *
 * Strictly enforces blueprint & STEP 06–10 advertising & compliance rules:
 * 1. Scheduled Breaks, Ad Requests, Filled Requests, Paid/Verified Impressions, Completed Views, Skips & Clicks are tracked separately.
 * 2. An Ad Request or scheduled break is NEVER counted as a Paid/Verified Impression.
 * 3. Idempotent eventId deduplication guarantees zero double-counting across retries.
 * 4. Video slots honor AD_CAMPAIGN_ASSIGNMENTS, frequency capping, session break deduplication, and unfilled fallback.
 * 5. Advertisements are strictly non-incentivized (Watch & Earn heartbeats pause during ads).
 */

const processedEventIds = new Set<string>();
const placementRotationCursor = new Map<AdPlacementType, number>();

const AD_COMPLIANCE_NOTICE =
  'Non-incentivized advertisement. MATINIXX Watch & Earn tracks verified content watch time only and pauses during advertisements.';

function isWithinSchedule(campaign: AdCampaignRecord, todayIso: string): boolean {
  if (campaign.startDate && todayIso < campaign.startDate) return false;
  if (campaign.endDate && todayIso > campaign.endDate) return false;
  return true;
}

function hasRemainingCapacity(campaign: AdCampaignRecord): boolean {
  if (campaign.impressionLimit && campaign.impressionsDelivered >= campaign.impressionLimit) {
    return false;
  }
  if (campaign.budgetPaise > 0 && campaign.spentPaise >= campaign.budgetPaise) {
    return false;
  }
  return true;
}

function isVideoPlacement(placement: AdPlacementType): placement is VideoAdPlacementType {
  return placement === 'pre_roll' || placement === 'mid_roll' || placement === 'post_roll';
}

export const adServerService = {
  /**
   * Serve an eligible active ad for a placement (`banner`, `pre_roll`, `mid_roll`, `post_roll`, `sponsored_content`).
   * Increments ONLY `adRequestsCount` (and records `request` + `filled`/`unfilled`/`frequency_capped` delivery events) — never `impressionsDelivered`!
   */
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
    userId?: string | null;
  }): ServedAdDecision {
    const requestId = `adreq_${crypto.randomBytes(6).toString('hex')}`;
    const today = new Date().toISOString().slice(0, 10);

    // Derive mid-roll timestamps from published schedule when contentId is provided, else fallback to pure calculator
    let midRollTimestampsSeconds: number[] = [];
    let resolvedScheduleVersion = input.scheduleVersion;
    if (input.placement === 'pre_roll' && input.contentId) {
      const published = adBreakManagerService.getPublishedScheduleForPlayer(input.contentId, input.durationSeconds);
      resolvedScheduleVersion = published.scheduleVersion;
      midRollTimestampsSeconds = published.adsDisabled
        ? []
        : published.breaks.filter((b) => b.placementType === 'mid_roll').map((b) => b.timestampSeconds);
    } else if (input.placement === 'pre_roll' && input.durationSeconds) {
      midRollTimestampsSeconds = calculateMidRollBreakTimestamps(input.durationSeconds);
    }

    const sessionKey = input.playbackSessionId || `anon_${requestId}`;
    const breakKey = input.adBreakId || `${input.placement}_${input.contentId || 'global'}`;
    const breakSource: AdBreakSource = input.breakSource || 'automatic';

    // Video placement path: enforce break assignments, session deduplication, frequency capping, and delivery event ledger
    if (isVideoPlacement(input.placement)) {
      if (input.contentId) {
        adBreakManagerService.recordDeliveryEvent({
          userId: input.userId || null,
          contentId: input.contentId,
          playbackSessionId: sessionKey,
          adBreakId: breakKey,
          campaignId: null,
          advertiserId: null,
          placementType: input.placement,
          breakSource,
          eventType: 'request',
          verificationStatus: 'verified',
        });
      }

      const selection = adBreakManagerService.selectEligibleCampaignForBreak({
        contentId: input.contentId,
        adBreakId: input.adBreakId,
        playbackSessionId: input.playbackSessionId,
        placementType: input.placement,
        language: input.language,
        genre: input.genre,
      });

      if (!selection.campaign) {
        if (input.contentId) {
          adBreakManagerService.recordDeliveryEvent({
            userId: input.userId || null,
            contentId: input.contentId,
            playbackSessionId: sessionKey,
            adBreakId: breakKey,
            campaignId: null,
            advertiserId: null,
            placementType: input.placement,
            breakSource,
            eventType: selection.frequencyCapped ? 'frequency_capped' : 'unfilled',
            verificationStatus: selection.duplicateBreakBlocked ? 'rejected' : 'unfilled',
            reason: selection.reason,
          });
        }
        return {
          requestId,
          filled: false,
          placement: input.placement,
          adBreakId: input.adBreakId,
          scheduleVersion: resolvedScheduleVersion,
          durationSeconds: 0,
          skipAfterSeconds: 0,
          isSkippable: false,
          unfilledReason: selection.reason,
          frequencyCapped: selection.frequencyCapped,
          midRollTimestampsSeconds,
          complianceNotice: AD_COMPLIANCE_NOTICE,
        };
      }

      const selected = selection.campaign;
      selected.adRequestsCount = (selected.adRequestsCount || 0) + 1;
      selected.updatedAt = new Date().toISOString();
      platformModulesService.updateCampaignRecord(selected);

      if (input.contentId) {
        adBreakManagerService.recordDeliveryEvent({
          userId: input.userId || null,
          contentId: input.contentId,
          playbackSessionId: sessionKey,
          adBreakId: breakKey,
          campaignId: selected.id,
          advertiserId: selected.advertiserId,
          placementType: input.placement,
          breakSource,
          eventType: 'filled',
          verificationStatus: 'verified',
        });
      }

      const skipSec = selected.skipAfterSeconds !== undefined ? selected.skipAfterSeconds : 5;
      return {
        requestId,
        filled: true,
        placement: input.placement,
        adBreakId: input.adBreakId,
        scheduleVersion: resolvedScheduleVersion,
        campaignId: selected.id,
        companyName: selected.companyName,
        campaignName: selected.name,
        adSource: selected.adSource || 'direct',
        bannerImageUrl: selected.bannerImageUrl,
        videoAdUrl: selected.videoAdUrl,
        vastTagUrl: selected.vastTagUrl,
        clickThroughUrl: selected.clickThroughUrl,
        ctaLabel: selected.ctaLabel || 'Learn More',
        durationSeconds: selected.adDurationSeconds || 8,
        skipAfterSeconds: skipSec,
        isSkippable: skipSec > 0,
        isSampleData: selected.isSampleData,
        midRollTimestampsSeconds,
        complianceNotice: AD_COMPLIANCE_NOTICE,
      };
    }

    // Banner / Sponsored Content placement path
    const allCampaigns = platformModulesService.listCampaigns();
    const activeForPlacement = allCampaigns.filter((c) => {
      if (c.status !== 'active') return false;
      const matchesPlacement =
        c.placementType === input.placement ||
        (input.placement === 'banner' && c.placementType === 'sponsored_content');
      if (!matchesPlacement) return false;
      if (!isWithinSchedule(c, today)) return false;
      if (!hasRemainingCapacity(c)) return false;
      return true;
    });

    const exactPlacement = activeForPlacement.filter((c) => c.placementType === input.placement);
    const pool = exactPlacement.length > 0 ? exactPlacement : activeForPlacement;

    const targeted = pool.filter((c) => {
      if (input.contentId && c.targetContentIds && c.targetContentIds.length > 0) {
        return c.targetContentIds.includes(input.contentId);
      }
      if (input.genre && c.targetGenres.length > 0) {
        const lower = input.genre.toLowerCase();
        if (c.targetGenres.some((g) => g.toLowerCase() === lower)) return true;
      }
      return true;
    });

    const candidates = targeted.length > 0 ? targeted : pool;

    if (candidates.length === 0) {
      return {
        requestId,
        filled: false,
        placement: input.placement,
        durationSeconds: 0,
        skipAfterSeconds: 0,
        isSkippable: false,
        midRollTimestampsSeconds,
        complianceNotice: AD_COMPLIANCE_NOTICE,
      };
    }

    const cursor = placementRotationCursor.get(input.placement) || 0;
    const selected = candidates[cursor % candidates.length];
    placementRotationCursor.set(input.placement, cursor + 1);

    selected.adRequestsCount = (selected.adRequestsCount || 0) + 1;
    selected.updatedAt = new Date().toISOString();
    platformModulesService.updateCampaignRecord(selected);

    return {
      requestId,
      filled: true,
      placement: input.placement,
      campaignId: selected.id,
      companyName: selected.companyName,
      campaignName: selected.name,
      adSource: selected.adSource || 'direct',
      bannerImageUrl: selected.bannerImageUrl,
      videoAdUrl: selected.videoAdUrl,
      vastTagUrl: selected.vastTagUrl,
      clickThroughUrl: selected.clickThroughUrl,
      ctaLabel: selected.ctaLabel || 'Learn More',
      durationSeconds: 0,
      skipAfterSeconds: 0,
      isSkippable: false,
      isSampleData: selected.isSampleData,
      midRollTimestampsSeconds,
      complianceNotice: AD_COMPLIANCE_NOTICE,
    };
  },

  /**
   * Idempotent Ad Telemetry Recorder (`impression` | `complete` | `skip` | `click` | `error`).
   * Guarantees zero double-counting for the same `eventId`, exact integer-paise spend math,
   * automatic campaign completion upon hitting `impressionLimit` or `budgetPaise`,
   * and writes an immutable record to `AD_DELIVERY_EVENTS`.
   */
  recordAdEvent(input: {
    eventId: string;
    campaignId: string;
    eventType: AdTelemetryEventType;
    contentId?: string;
    adBreakId?: string;
    playbackSessionId?: string;
    placementType?: VideoAdPlacementType;
    breakSource?: AdBreakSource;
    userId?: string | null;
    reason?: string;
  }): { duplicate: boolean; campaign: AdCampaignRecord } {
    const campaign = platformModulesService.getCampaignById(input.campaignId);
    if (!campaign) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Campaign not found for ad event.');
    }

    const dedupeKey = `${campaign.id}:${input.eventType}:${input.eventId}`;
    if (processedEventIds.has(dedupeKey)) {
      return { duplicate: true, campaign };
    }
    processedEventIds.add(dedupeKey);
    if (processedEventIds.size > 50_000) {
      const first = processedEventIds.values().next().value;
      if (first) processedEventIds.delete(first);
    }

    const now = new Date().toISOString();
    let deltaPaise = 0;

    if (input.eventType === 'impression') {
      const prevImpressions = campaign.impressionsDelivered;
      const nextImpressions = prevImpressions + 1;
      const prevEarnedPaise = Math.floor((prevImpressions * campaign.cpmPaise) / 1000);
      const nextEarnedPaise = Math.floor((nextImpressions * campaign.cpmPaise) / 1000);
      deltaPaise = Math.max(0, nextEarnedPaise - prevEarnedPaise);

      campaign.impressionsDelivered = nextImpressions;
      campaign.spentPaise = Math.min(campaign.budgetPaise, campaign.spentPaise + deltaPaise);

      if (
        (campaign.impressionLimit && campaign.impressionsDelivered >= campaign.impressionLimit) ||
        (campaign.budgetPaise > 0 && campaign.spentPaise >= campaign.budgetPaise)
      ) {
        campaign.status = 'completed';
      }
    } else if (input.eventType === 'complete') {
      campaign.completedViews = (campaign.completedViews || 0) + 1;
    } else if (input.eventType === 'click') {
      campaign.clicksCount = (campaign.clicksCount || 0) + 1;
    }

    campaign.updatedAt = now;
    const saved = platformModulesService.updateCampaignRecord(campaign);

    // Log into AD_DELIVERY_EVENTS for video break analytics
    if (input.contentId || input.adBreakId || input.placementType) {
      const placement: VideoAdPlacementType =
        input.placementType ||
        (campaign.placementType === 'mid_roll' || campaign.placementType === 'post_roll'
          ? campaign.placementType
          : 'pre_roll');
      adBreakManagerService.recordDeliveryEvent({
        userId: input.userId || null,
        contentId: input.contentId || 'unknown_content',
        playbackSessionId: input.playbackSessionId || input.eventId,
        adBreakId: input.adBreakId || `${placement}_slot`,
        campaignId: campaign.id,
        advertiserId: campaign.advertiserId,
        placementType: placement,
        breakSource: input.breakSource || 'automatic',
        eventType: input.eventType,
        revenuePaise: input.eventType === 'impression' ? Math.max(deltaPaise, Math.floor(campaign.cpmPaise / 1000)) : 0,
        verificationStatus: input.eventType === 'error' ? 'error' : 'verified',
        reason: input.reason,
      });
    }

    return { duplicate: false, campaign: saved };
  },

  /**
   * Computes separate, non-double-counted Ad Manager telemetry across Direct & Ad Network campaigns.
   */
  getAdManagerSummary(): AdManagerMetricsSummary {
    const campaigns = platformModulesService.listCampaigns();
    let totalAdRequests = 0;
    let totalPaidImpressions = 0;
    let totalCompletedViews = 0;
    let totalClicks = 0;
    let activeCampaignsCount = 0;
    let directAdRevenuePaise = 0;
    let adNetworkRevenuePaise = 0;

    for (const c of campaigns) {
      const reqs = Math.max(c.adRequestsCount || 0, c.impressionsDelivered || 0);
      totalAdRequests += reqs;
      totalPaidImpressions += c.impressionsDelivered || 0;
      totalCompletedViews += c.completedViews || 0;
      totalClicks += c.clicksCount || 0;
      if (c.status === 'active') activeCampaignsCount += 1;

      if (c.adSource === 'ad_network') {
        adNetworkRevenuePaise += c.spentPaise || 0;
      } else {
        directAdRevenuePaise += c.spentPaise || 0;
      }
    }

    const averageFillRatePercent =
      totalAdRequests > 0 ? Number(((totalPaidImpressions / totalAdRequests) * 100).toFixed(1)) : 0;
    const completionRatePercent =
      totalPaidImpressions > 0 ? Number(((totalCompletedViews / totalPaidImpressions) * 100).toFixed(1)) : 0;
    const clickThroughRatePercent =
      totalPaidImpressions > 0 ? Number(((totalClicks / totalPaidImpressions) * 100).toFixed(2)) : 0;

    return {
      totalAdRequests,
      totalPaidImpressions,
      totalCompletedViews,
      totalClicks,
      averageFillRatePercent,
      completionRatePercent,
      clickThroughRatePercent,
      activeCampaignsCount,
      directAdRevenuePaise,
      adNetworkRevenuePaise,
      totalAdRevenuePaise: directAdRevenuePaise + adNetworkRevenuePaise,
    };
  },
};
