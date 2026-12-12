import crypto from 'node:crypto';
import {
  calculateVideoAdSchedule,
  formatSecondsToHms,
  STANDARD_AD_CATEGORIES,
  validateCustomAdBreak,
  type AdBreakAnalyticsReport,
  type AdBreakCatalogItem,
  type AdBreakFormat,
  type AdBreakPlacementMode,
  type AdBreakSource,
  type AdCampaignAssignment,
  type AdCampaignRecord,
  type AdDeliveryEvent,
  type AdDeliveryEventType,
  type AdDeliveryVerificationStatus,
  type AdScheduleVersion,
  type AllUserRoles,
  type CalculatedAdScheduleResult,
  type ConflictResolutionPriority,
  type ContentAdSettings,
  type GlobalAdSettings,
  type PublishedPlaybackAdSchedule,
  type VideoAdBreak,
  type VideoAdPlacementType,
} from '../../shared/contracts';
import { DEMO_CATALOGUE, DEMO_EPISODES } from '../../src/database/seedCatalogue';
import { getFirestoreAdmin } from '../config/firebaseAdmin';
import { AppHttpError } from '../types/express';
import { platformModulesService } from './platformModulesService';

/**
 * MATINIXX Advanced Video Ad Break Manager Service (STEP 01–10)
 *
 * Manages all 6 canonical collections with optional Firestore mirror + deterministic local persistence:
 * 1. `global_ad_settings` (GLOBAL_AD_SETTINGS)
 * 2. `content_ad_settings` (CONTENT_AD_SETTINGS)
 * 3. `video_ad_breaks` (VIDEO_AD_BREAKS)
 * 4. `ad_campaign_assignments` (AD_CAMPAIGN_ASSIGNMENTS)
 * 5. `ad_delivery_events` (AD_DELIVERY_EVENTS)
 * 6. `ad_schedule_versions` (AD_SCHEDULE_VERSIONS)
 */

interface CatalogMeta {
  content_id: string;
  title: string;
  subtitle: string;
  content_type: 'movie' | 'episode';
  series_id?: string;
  series_title?: string;
  season_number?: number;
  episode_number?: number;
  duration_seconds: number;
  poster_url: string;
  stream_preview_url?: string;
  genres: string[];
  language: string;
}

const DEFAULT_GLOBAL_ID = 'default_global_ad_settings';

let globalAdSettingsStore: GlobalAdSettings = createInitialGlobalSettings();
const contentAdSettingsStore = new Map<string, ContentAdSettings>();
const videoAdBreaksStore = new Map<string, VideoAdBreak>();
const campaignAssignmentsStore = new Map<string, AdCampaignAssignment>();
const deliveryEventsStore: AdDeliveryEvent[] = [];
const scheduleVersionsStore = new Map<string, AdScheduleVersion[]>(); // contentId -> versions (asc)
const sessionDeliveredBreaks = new Map<string, Set<string>>(); // playbackSessionId -> Set<adBreakId>
const sessionCampaignCounts = new Map<string, Map<string, number>>(); // playbackSessionId -> Map<campaignId, count>
const sessionLastCampaign = new Map<string, string>(); // playbackSessionId -> lastCampaignId

let seeded = false;

function createInitialGlobalSettings(): GlobalAdSettings {
  return {
    id: DEFAULT_GLOBAL_ID,
    enabled: true,
    default_interval_seconds: 600, // 10:00 minutes
    first_break_seconds: 600, // 10:00 minutes
    minimum_gap_seconds: 180, // 3:00 minutes minimum gap
    maximum_breaks: 15,
    maximum_ads_per_break: 2,
    maximum_ad_duration_seconds: 60,
    maximum_total_ad_duration_per_hour_seconds: 480, // max 8 mins/hr
    default_placement_mode: 'automatic',
    allow_pre_roll: true,
    allow_post_roll: false,
    allowed_categories: [...STANDARD_AD_CATEGORIES],
    disabled_content_ids: [],
    disabled_content_categories: ['Kids'],
    updated_by: 'system',
    updated_at: new Date().toISOString(),
  };
}

function mirrorDoc(collection: string, docId: string, data: Record<string, unknown>): void {
  const db = getFirestoreAdmin();
  if (!db) return;
  void db
    .collection(collection)
    .doc(docId)
    .set(data, { merge: true })
    .catch(() => {
      // Non-blocking mirror when Firestore IAM is unavailable in local dev
    });
}

function deleteMirroredDoc(collection: string, docId: string): void {
  const db = getFirestoreAdmin();
  if (!db) return;
  void db
    .collection(collection)
    .doc(docId)
    .delete()
    .catch(() => {});
}

function getAllCatalogMetadata(): CatalogMeta[] {
  const items: CatalogMeta[] = [];
  const seriesLookup = new Map<string, (typeof DEMO_CATALOGUE)[number]>();

  for (const item of DEMO_CATALOGUE) {
    if (item.contentType === 'web_series' || item.contentType === 'tv_show') {
      seriesLookup.set(item.id, item);
      continue;
    }
    items.push({
      content_id: item.id,
      title: item.title,
      subtitle: `${item.releaseYear} · ${item.language} · ${item.genres.slice(0, 2).join(', ')}`,
      content_type: 'movie',
      duration_seconds: Math.max(60, item.runtimeMinutes * 60),
      poster_url: item.posterUrl || item.bannerUrl,
      stream_preview_url: item.streamRef,
      genres: item.genres,
      language: item.language,
    });
  }

  for (const ep of DEMO_EPISODES) {
    const parentSeries = seriesLookup.get(ep.seriesId);
    items.push({
      content_id: ep.id,
      title: `${parentSeries ? parentSeries.title : ep.seriesId} · S${ep.seasonNumber}E${ep.episodeNumber} — ${ep.title}`,
      subtitle: `Season ${ep.seasonNumber}, Episode ${ep.episodeNumber} · ${parentSeries?.language || 'Hindi'}`,
      content_type: 'episode',
      series_id: ep.seriesId,
      series_title: parentSeries?.title || ep.seriesId,
      season_number: ep.seasonNumber,
      episode_number: ep.episodeNumber,
      duration_seconds: Math.max(60, ep.runtimeMinutes * 60),
      poster_url: ep.thumbnailUrl || parentSeries?.posterUrl || '',
      stream_preview_url: ep.streamRef,
      genres: parentSeries?.genres || ['Drama'],
      language: parentSeries?.language || 'Hindi',
    });
  }

  return items;
}

function resolveCatalogMeta(contentId: string, fallbackDurationSeconds?: number): CatalogMeta {
  const all = getAllCatalogMetadata();
  const found = all.find((c) => c.content_id === contentId);
  if (found) return found;
  return {
    content_id: contentId,
    title: contentId,
    subtitle: 'MATINIXX Video Asset',
    content_type: 'movie',
    duration_seconds: Math.max(60, fallbackDurationSeconds || 3600),
    poster_url: '',
    genres: ['Drama'],
    language: 'Hindi',
  };
}

function getOrCreateContentSettings(contentId: string, meta?: CatalogMeta): ContentAdSettings {
  const existing = contentAdSettingsStore.get(contentId);
  if (existing) return existing;
  const resolved = meta || resolveCatalogMeta(contentId);
  const created: ContentAdSettings = {
    content_id: contentId,
    content_type: resolved.content_type,
    placement_mode: globalAdSettingsStore.default_placement_mode,
    automatic_ads_enabled: true,
    custom_ads_enabled: true,
    ads_disabled: resolved.genres.some((g) =>
      globalAdSettingsStore.disabled_content_categories.some((d) => d.toLowerCase() === g.toLowerCase())
    ),
    allow_pre_roll: globalAdSettingsStore.allow_pre_roll,
    allow_post_roll: globalAdSettingsStore.allow_post_roll,
    custom_interval_seconds: null,
    first_break_seconds: null,
    minimum_gap_seconds: null,
    maximum_breaks: null,
    maximum_ads_per_break: null,
    maximum_ad_duration_seconds: null,
    conflict_priority: 'custom_first',
    has_custom_override: false,
    settings_version: 1,
    updated_by: 'system',
    updated_at: new Date().toISOString(),
  };
  contentAdSettingsStore.set(contentId, created);
  return created;
}

function getCustomBreaksForContent(contentId: string): VideoAdBreak[] {
  return Array.from(videoAdBreaksStore.values())
    .filter((b) => b.content_id === contentId)
    .sort((a, b) => a.timestamp_seconds - b.timestamp_seconds);
}

function ensureSeeded(): void {
  if (seeded) return;
  seeded = true;
  const now = new Date().toISOString();
  const catalog = getAllCatalogMetadata();
  const heroMovie = catalog[0];

  if (heroMovie) {
    // Seed a realistic Hybrid Mode schedule on the flagship movie (e.g. Vikram Rana)
    // so Admin immediately sees AUTO + CUSTOM + CONFLICT working out of the box!
    const hybridSettings: ContentAdSettings = {
      content_id: heroMovie.content_id,
      content_type: heroMovie.content_type,
      placement_mode: 'hybrid',
      automatic_ads_enabled: true,
      custom_ads_enabled: true,
      ads_disabled: false,
      allow_pre_roll: true,
      allow_post_roll: false,
      custom_interval_seconds: null,
      first_break_seconds: null,
      minimum_gap_seconds: 180,
      maximum_breaks: 15,
      maximum_ads_per_break: 2,
      maximum_ad_duration_seconds: 45,
      conflict_priority: 'custom_first',
      has_custom_override: true,
      settings_version: 1,
      updated_by: 'system_seed',
      updated_at: now,
    };
    contentAdSettingsStore.set(heroMovie.content_id, hybridSettings);

    const sampleBreaks: VideoAdBreak[] = [
      {
        id: `brk_${heroMovie.content_id}_0530`,
        content_id: heroMovie.content_id,
        timestamp_seconds: 330, // 00:05:30
        placement_type: 'mid_roll',
        break_source: 'custom',
        maximum_ads: 1,
        maximum_duration_seconds: 30,
        enabled: true,
        priority: 90,
        allowed_categories: ['Automotive & EV', 'Consumer Electronics', 'Finance & Fintech'],
        allowed_formats: ['direct_sponsor', 'video_mp4', 'vast_tag'],
        label: 'Act 1 Opening Hook Break',
        created_by: 'system_seed',
        created_at: now,
        updated_at: now,
      },
      {
        id: `brk_${heroMovie.content_id}_1700`,
        content_id: heroMovie.content_id,
        timestamp_seconds: 1020, // 00:17:00
        placement_type: 'mid_roll',
        break_source: 'custom',
        maximum_ads: 2,
        maximum_duration_seconds: 45,
        enabled: true,
        priority: 85,
        allowed_categories: ['Automotive & EV', 'FMCG & Beverages', 'E-Commerce & Retail'],
        allowed_formats: ['direct_sponsor', 'video_mp4'],
        label: 'Intermission Cliffhanger',
        created_by: 'system_seed',
        created_at: now,
        updated_at: now,
      },
      {
        id: `brk_${heroMovie.content_id}_2730`,
        content_id: heroMovie.content_id,
        timestamp_seconds: 1650, // 00:27:30
        placement_type: 'mid_roll',
        break_source: 'custom',
        maximum_ads: 1,
        maximum_duration_seconds: 30,
        enabled: true,
        priority: 80,
        allowed_categories: [...STANDARD_AD_CATEGORIES],
        allowed_formats: ['direct_sponsor', 'video_mp4', 'vast_tag'],
        label: 'Climax Build-Up Slot',
        created_by: 'system_seed',
        created_at: now,
        updated_at: now,
      },
    ];
    for (const brk of sampleBreaks) {
      if (brk.timestamp_seconds < heroMovie.duration_seconds - 60) {
        videoAdBreaksStore.set(brk.id, brk);
      }
    }

    // Assign an active sample campaign to the first custom break
    const campaigns = platformModulesService.listCampaigns();
    const midRollCamp = campaigns.find((c) => c.placementType === 'mid_roll' && c.status === 'active') || campaigns[0];
    if (midRollCamp && sampleBreaks[0]) {
      const assignId = `assign_${sampleBreaks[0].id}_${midRollCamp.id}`;
      campaignAssignmentsStore.set(assignId, {
        id: assignId,
        ad_break_id: sampleBreaks[0].id,
        content_id: heroMovie.content_id,
        campaign_id: midRollCamp.id,
        priority: 100,
        status: 'active',
        created_by: 'system_seed',
        created_at: now,
        updated_at: now,
      });
    }

    // Publish initial v1 schedule snapshot for the hero movie
    const calculated = calculateVideoAdSchedule({
      contentId: heroMovie.content_id,
      durationSeconds: heroMovie.duration_seconds,
      contentGenres: heroMovie.genres,
      globalSettings: globalAdSettingsStore,
      contentSettings: hybridSettings,
      customBreaks: getCustomBreaksForContent(heroMovie.content_id),
    });

    const v1: AdScheduleVersion = {
      id: `sched_${heroMovie.content_id}_v1`,
      content_id: heroMovie.content_id,
      schedule_version: 1,
      placement_mode: hybridSettings.placement_mode,
      schedule_snapshot: {
        duration_seconds: heroMovie.duration_seconds,
        ads_disabled: calculated.adsDisabled,
        effective_interval_seconds: calculated.effectiveIntervalSeconds,
        effective_minimum_gap_seconds: calculated.effectiveMinimumGapSeconds,
        breaks: calculated.finalSchedule,
      },
      published_by: 'system_seed',
      published_at: now,
    };
    scheduleVersionsStore.set(heroMovie.content_id, [v1]);

    // Seed truthful sample delivery events so Admin Analytics shows initial baseline separation
    const preRollCamp = campaigns.find((c) => c.placementType === 'pre_roll' && c.status === 'active') || campaigns[0];
    if (preRollCamp) {
      const sampleSession = 'sess_seed_initial_01';
      const seedEvents: AdDeliveryEvent[] = [
        {
          id: 'adevt_seed_1',
          user_id: null,
          content_id: heroMovie.content_id,
          playback_session_id: sampleSession,
          ad_break_id: `auto_${heroMovie.content_id}_preroll`,
          campaign_id: preRollCamp.id,
          advertiser_id: preRollCamp.advertiserId,
          placement_type: 'pre_roll',
          break_source: 'automatic',
          event_type: 'request',
          revenue_paise: 0,
          server_timestamp: now,
          verification_status: 'verified',
        },
        {
          id: 'adevt_seed_2',
          user_id: null,
          content_id: heroMovie.content_id,
          playback_session_id: sampleSession,
          ad_break_id: `auto_${heroMovie.content_id}_preroll`,
          campaign_id: preRollCamp.id,
          advertiser_id: preRollCamp.advertiserId,
          placement_type: 'pre_roll',
          break_source: 'automatic',
          event_type: 'filled',
          revenue_paise: 0,
          server_timestamp: now,
          verification_status: 'verified',
        },
        {
          id: 'adevt_seed_3',
          user_id: null,
          content_id: heroMovie.content_id,
          playback_session_id: sampleSession,
          ad_break_id: `auto_${heroMovie.content_id}_preroll`,
          campaign_id: preRollCamp.id,
          advertiser_id: preRollCamp.advertiserId,
          placement_type: 'pre_roll',
          break_source: 'automatic',
          event_type: 'impression',
          revenue_paise: Math.floor(preRollCamp.cpmPaise / 1000),
          server_timestamp: now,
          verification_status: 'verified',
        },
        {
          id: 'adevt_seed_4',
          user_id: null,
          content_id: heroMovie.content_id,
          playback_session_id: sampleSession,
          ad_break_id: `auto_${heroMovie.content_id}_preroll`,
          campaign_id: preRollCamp.id,
          advertiser_id: preRollCamp.advertiserId,
          placement_type: 'pre_roll',
          break_source: 'automatic',
          event_type: 'complete',
          revenue_paise: 0,
          server_timestamp: now,
          verification_status: 'verified',
        },
      ];
      deliveryEventsStore.push(...seedEvents);
    }
  }
}

export interface ActorIdentity {
  uid: string;
  email: string;
  role: AllUserRoles;
}

function logAdBreakAudit(actor: ActorIdentity, action: string, resourceId: string, summary: string): void {
  platformModulesService.logAudit({
    actorUid: actor.uid,
    actorEmail: actor.email || actor.uid,
    actorRole: actor.role,
    action,
    resourceType: 'video_ad_break_manager',
    resourceId,
    summary,
  });
}

function isCampaignCurrentlyEligible(
  campaign: AdCampaignRecord,
  options: {
    placementType: VideoAdPlacementType;
    contentId?: string;
    language?: string;
    allowedCategories?: string[];
    maxDurationSeconds?: number;
  }
): { eligible: boolean; reason?: string } {
  const today = new Date().toISOString().slice(0, 10);
  if (campaign.status !== 'active') {
    return { eligible: false, reason: `Campaign status is "${campaign.status}" (must be active).` };
  }
  if (campaign.startDate && today < campaign.startDate) {
    return { eligible: false, reason: 'Campaign has not started yet.' };
  }
  if (campaign.endDate && today > campaign.endDate) {
    return { eligible: false, reason: 'Campaign schedule has expired.' };
  }
  if (campaign.impressionLimit && campaign.impressionsDelivered >= campaign.impressionLimit) {
    return { eligible: false, reason: 'Campaign impression cap reached.' };
  }
  if (campaign.budgetPaise > 0 && campaign.spentPaise >= campaign.budgetPaise) {
    return { eligible: false, reason: 'Campaign budget exhausted.' };
  }

  const videoCompatible =
    campaign.placementType === options.placementType ||
    (options.placementType === 'mid_roll' && campaign.placementType === 'pre_roll') ||
    (options.placementType === 'post_roll' &&
      (campaign.placementType === 'pre_roll' || campaign.placementType === 'mid_roll'));
  if (!videoCompatible) {
    return { eligible: false, reason: `Campaign placement "${campaign.placementType}" is incompatible with "${options.placementType}".` };
  }

  if (options.maxDurationSeconds && (campaign.adDurationSeconds || 8) > options.maxDurationSeconds) {
    return { eligible: false, reason: 'Campaign ad duration exceeds break duration limit.' };
  }

  if (
    options.allowedCategories &&
    options.allowedCategories.length > 0 &&
    campaign.adCategory &&
    !options.allowedCategories.some((c) => c.toLowerCase() === campaign.adCategory!.toLowerCase())
  ) {
    return { eligible: false, reason: `Ad category "${campaign.adCategory}" is not allowed on this break.` };
  }

  if (
    options.contentId &&
    campaign.targetContentIds &&
    campaign.targetContentIds.length > 0 &&
    !campaign.targetContentIds.includes(options.contentId)
  ) {
    return { eligible: false, reason: 'Campaign targets different content IDs.' };
  }

  if (
    options.language &&
    campaign.targetLanguages &&
    campaign.targetLanguages.length > 0 &&
    !campaign.targetLanguages.some(
      (l) => l.toLowerCase() === 'all' || l.toLowerCase() === options.language!.toLowerCase()
    )
  ) {
    // Soft match: allow Pan-India / Hindi+English campaigns if language list isn't strictly exclusive
    const isMajorMultiLang = campaign.targetLanguages.length >= 2;
    if (!isMajorMultiLang) {
      return { eligible: false, reason: `Language "${options.language}" not targeted.` };
    }
  }

  return { eligible: true };
}

export const adBreakManagerService = {
  /** Reset stores strictly for deterministic unit tests */
  _resetForTests(): void {
    globalAdSettingsStore = createInitialGlobalSettings();
    contentAdSettingsStore.clear();
    videoAdBreaksStore.clear();
    campaignAssignmentsStore.clear();
    deliveryEventsStore.length = 0;
    scheduleVersionsStore.clear();
    sessionDeliveredBreaks.clear();
    sessionCampaignCounts.clear();
    sessionLastCampaign.clear();
    seeded = false;
  },

  // -------------------------------------------------------------------------
  // STEP 02 & STEP 08: Global Default Ad Settings
  // -------------------------------------------------------------------------
  getGlobalSettings(): GlobalAdSettings {
    ensureSeeded();
    return { ...globalAdSettingsStore };
  },

  updateGlobalSettings(
    input: Partial<Omit<GlobalAdSettings, 'id' | 'updated_by' | 'updated_at'>>,
    actor: ActorIdentity
  ): GlobalAdSettings {
    ensureSeeded();
    const nextInterval =
      input.default_interval_seconds !== undefined
        ? Math.floor(input.default_interval_seconds)
        : globalAdSettingsStore.default_interval_seconds;
    const nextFirst =
      input.first_break_seconds !== undefined
        ? Math.floor(input.first_break_seconds)
        : globalAdSettingsStore.first_break_seconds;
    const nextMinGap =
      input.minimum_gap_seconds !== undefined
        ? Math.floor(input.minimum_gap_seconds)
        : globalAdSettingsStore.minimum_gap_seconds;
    const nextMaxBreaks =
      input.maximum_breaks !== undefined
        ? Math.floor(input.maximum_breaks)
        : globalAdSettingsStore.maximum_breaks;
    const nextMaxAds =
      input.maximum_ads_per_break !== undefined
        ? Math.floor(input.maximum_ads_per_break)
        : globalAdSettingsStore.maximum_ads_per_break;
    const nextMaxDur =
      input.maximum_ad_duration_seconds !== undefined
        ? Math.floor(input.maximum_ad_duration_seconds)
        : globalAdSettingsStore.maximum_ad_duration_seconds;
    const nextMaxHourly =
      input.maximum_total_ad_duration_per_hour_seconds !== undefined
        ? Math.floor(input.maximum_total_ad_duration_per_hour_seconds)
        : globalAdSettingsStore.maximum_total_ad_duration_per_hour_seconds;

    if (nextInterval < 60 || nextInterval > 7200) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'default_interval_seconds must be between 60 and 7200.');
    }
    if (nextFirst < 60 || nextFirst > 7200) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'first_break_seconds must be between 60 and 7200.');
    }
    if (nextMinGap < 30 || nextMinGap > 3600) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'minimum_gap_seconds must be between 30 and 3600.');
    }
    if (nextMaxBreaks < 0 || nextMaxBreaks > 50) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'maximum_breaks must be between 0 and 50.');
    }
    if (nextMaxAds < 1 || nextMaxAds > 6) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'maximum_ads_per_break must be between 1 and 6.');
    }
    if (nextMaxDur < 10 || nextMaxDur > 300) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'maximum_ad_duration_seconds must be between 10 and 300.');
    }
    if (nextMaxHourly < 0 || nextMaxHourly > 1800) {
      throw new AppHttpError(
        400,
        'VALIDATION_ERROR',
        'maximum_total_ad_duration_per_hour_seconds must be between 0 and 1800.'
      );
    }

    const updated: GlobalAdSettings = {
      ...globalAdSettingsStore,
      enabled: input.enabled ?? globalAdSettingsStore.enabled,
      default_interval_seconds: nextInterval,
      first_break_seconds: nextFirst,
      minimum_gap_seconds: nextMinGap,
      maximum_breaks: nextMaxBreaks,
      maximum_ads_per_break: nextMaxAds,
      maximum_ad_duration_seconds: nextMaxDur,
      maximum_total_ad_duration_per_hour_seconds: nextMaxHourly,
      default_placement_mode: input.default_placement_mode ?? globalAdSettingsStore.default_placement_mode,
      allow_pre_roll: input.allow_pre_roll ?? globalAdSettingsStore.allow_pre_roll,
      allow_post_roll: input.allow_post_roll ?? globalAdSettingsStore.allow_post_roll,
      allowed_categories: Array.isArray(input.allowed_categories)
        ? input.allowed_categories.map(String).slice(0, 30)
        : globalAdSettingsStore.allowed_categories,
      disabled_content_ids: Array.isArray(input.disabled_content_ids)
        ? input.disabled_content_ids.map(String).slice(0, 200)
        : globalAdSettingsStore.disabled_content_ids,
      disabled_content_categories: Array.isArray(input.disabled_content_categories)
        ? input.disabled_content_categories.map(String).slice(0, 30)
        : globalAdSettingsStore.disabled_content_categories,
      updated_by: actor.uid,
      updated_at: new Date().toISOString(),
    };

    globalAdSettingsStore = updated;
    mirrorDoc('global_ad_settings', updated.id, updated as unknown as Record<string, unknown>);
    logAdBreakAudit(
      actor,
      'global_ad_settings_updated',
      updated.id,
      `Updated Global Ad Settings (interval=${updated.default_interval_seconds}s, first=${updated.first_break_seconds}s, minGap=${updated.minimum_gap_seconds}s, mode=${updated.default_placement_mode}).`
    );
    return { ...updated };
  },

  /**
   * STEP 02: APPLY DEFAULT SETTINGS
   * Never silently overwrites existing custom video configurations unless `overwriteCustom` is explicitly true
   * and the admin selected those specific target content IDs.
   */
  applyGlobalDefaultsToVideos(
    input: {
      targetContentIds: string[];
      overwriteCustom?: boolean;
      publishImmediately?: boolean;
    },
    actor: ActorIdentity
  ): {
    updatedContentIds: string[];
    skippedCustomContentIds: string[];
    publishedVersions: number;
  } {
    ensureSeeded();
    const updatedContentIds: string[] = [];
    const skippedCustomContentIds: string[] = [];
    let publishedVersions = 0;
    const now = new Date().toISOString();

    for (const contentId of input.targetContentIds) {
      const meta = resolveCatalogMeta(contentId);
      const current = getOrCreateContentSettings(contentId, meta);
      const customBreaks = getCustomBreaksForContent(contentId);
      const hasCustomConfig =
        current.has_custom_override || current.placement_mode !== 'automatic' || customBreaks.length > 0;

      if (hasCustomConfig && !input.overwriteCustom) {
        skippedCustomContentIds.push(contentId);
        continue;
      }

      const nextSettings: ContentAdSettings = {
        ...current,
        placement_mode: globalAdSettingsStore.default_placement_mode,
        automatic_ads_enabled: globalAdSettingsStore.enabled,
        allow_pre_roll: globalAdSettingsStore.allow_pre_roll,
        allow_post_roll: globalAdSettingsStore.allow_post_roll,
        custom_interval_seconds: null,
        first_break_seconds: null,
        minimum_gap_seconds: null,
        maximum_breaks: null,
        maximum_ads_per_break: null,
        maximum_ad_duration_seconds: null,
        has_custom_override: false,
        settings_version: current.settings_version + 1,
        updated_by: actor.uid,
        updated_at: now,
      };

      contentAdSettingsStore.set(contentId, nextSettings);
      mirrorDoc('content_ad_settings', contentId, nextSettings as unknown as Record<string, unknown>);
      updatedContentIds.push(contentId);

      if (input.publishImmediately) {
        this.publishScheduleVersion(contentId, actor);
        publishedVersions += 1;
      }
    }

    logAdBreakAudit(
      actor,
      'global_ad_defaults_applied',
      DEFAULT_GLOBAL_ID,
      `Applied global ad defaults to ${updatedContentIds.length} videos (skipped ${skippedCustomContentIds.length} custom configs; overwriteCustom=${Boolean(
        input.overwriteCustom
      )}).`
    );

    return { updatedContentIds, skippedCustomContentIds, publishedVersions };
  },

  // -------------------------------------------------------------------------
  // STEP 03, 04, 05: Catalog Listing, Content Settings & Custom Ad Breaks
  // -------------------------------------------------------------------------
  listCatalogWithAdConfigs(): AdBreakCatalogItem[] {
    ensureSeeded();
    const all = getAllCatalogMetadata();
    return all.map((meta) => {
      const settings = getOrCreateContentSettings(meta.content_id, meta);
      const customBreaks = getCustomBreaksForContent(meta.content_id);
      const calc = calculateVideoAdSchedule({
        contentId: meta.content_id,
        durationSeconds: meta.duration_seconds,
        contentGenres: meta.genres,
        globalSettings: globalAdSettingsStore,
        contentSettings: settings,
        customBreaks,
      });
      const versions = scheduleVersionsStore.get(meta.content_id) || [];
      const latestVersion = versions.length > 0 ? versions[versions.length - 1].schedule_version : 0;

      return {
        content_id: meta.content_id,
        title: meta.title,
        subtitle: meta.subtitle,
        content_type: meta.content_type,
        series_id: meta.series_id,
        series_title: meta.series_title,
        season_number: meta.season_number,
        episode_number: meta.episode_number,
        duration_seconds: meta.duration_seconds,
        poster_url: meta.poster_url,
        stream_preview_url: meta.stream_preview_url,
        genres: meta.genres,
        language: meta.language,
        placement_mode: settings.placement_mode,
        ads_disabled: calc.adsDisabled,
        automatic_break_count: calc.summary.automaticCount,
        custom_break_count: customBreaks.length,
        final_break_count: calc.summary.finalEnabledCount,
        published_version: latestVersion,
        has_custom_override: settings.has_custom_override || customBreaks.length > 0,
      };
    });
  },

  getContentAdWorkspace(contentId: string, overrideDurationSeconds?: number): {
    content: CatalogMeta;
    globalSettings: GlobalAdSettings;
    contentSettings: ContentAdSettings;
    customBreaks: VideoAdBreak[];
    calculatedSchedule: CalculatedAdScheduleResult;
    assignments: AdCampaignAssignment[];
    versions: AdScheduleVersion[];
    eligibleCampaigns: AdCampaignRecord[];
  } {
    ensureSeeded();
    const content = resolveCatalogMeta(contentId, overrideDurationSeconds);
    const contentSettings = getOrCreateContentSettings(contentId, content);
    const customBreaks = getCustomBreaksForContent(contentId);
    const calculatedSchedule = calculateVideoAdSchedule({
      contentId,
      durationSeconds: content.duration_seconds,
      contentGenres: content.genres,
      globalSettings: globalAdSettingsStore,
      contentSettings,
      customBreaks,
    });
    const assignments = Array.from(campaignAssignmentsStore.values())
      .filter((a) => a.content_id === contentId && a.status !== 'archived')
      .sort((a, b) => b.priority - a.priority);
    const versions = [...(scheduleVersionsStore.get(contentId) || [])].reverse();

    const allCampaigns = platformModulesService.listCampaigns();
    const eligibleCampaigns = allCampaigns.filter(
      (c) =>
        isCampaignCurrentlyEligible(c, { placementType: 'mid_roll', contentId, language: content.language }).eligible ||
        isCampaignCurrentlyEligible(c, { placementType: 'pre_roll', contentId, language: content.language }).eligible
    );

    return {
      content,
      globalSettings: { ...globalAdSettingsStore },
      contentSettings: { ...contentSettings },
      customBreaks,
      calculatedSchedule,
      assignments,
      versions,
      eligibleCampaigns,
    };
  },

  updateContentSettings(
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
    }>,
    actor: ActorIdentity
  ): { contentSettings: ContentAdSettings; calculatedSchedule: CalculatedAdScheduleResult } {
    ensureSeeded();
    const content = resolveCatalogMeta(contentId);
    const current = getOrCreateContentSettings(contentId, content);

    if (input.custom_interval_seconds !== undefined && input.custom_interval_seconds !== null) {
      if (!Number.isInteger(input.custom_interval_seconds) || input.custom_interval_seconds < 60 || input.custom_interval_seconds > 7200) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'custom_interval_seconds must be an integer between 60 and 7200.');
      }
    }
    if (input.minimum_gap_seconds !== undefined && input.minimum_gap_seconds !== null) {
      if (!Number.isInteger(input.minimum_gap_seconds) || input.minimum_gap_seconds < 30 || input.minimum_gap_seconds > 3600) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'minimum_gap_seconds must be an integer between 30 and 3600.');
      }
    }
    if (input.maximum_breaks !== undefined && input.maximum_breaks !== null) {
      if (!Number.isInteger(input.maximum_breaks) || input.maximum_breaks < 0 || input.maximum_breaks > 50) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'maximum_breaks must be an integer between 0 and 50.');
      }
    }

    const updated: ContentAdSettings = {
      ...current,
      placement_mode: input.placement_mode ?? current.placement_mode,
      automatic_ads_enabled: input.automatic_ads_enabled ?? current.automatic_ads_enabled,
      custom_ads_enabled: input.custom_ads_enabled ?? current.custom_ads_enabled,
      ads_disabled: input.ads_disabled ?? current.ads_disabled,
      allow_pre_roll: input.allow_pre_roll ?? current.allow_pre_roll,
      allow_post_roll: input.allow_post_roll ?? current.allow_post_roll,
      custom_interval_seconds:
        input.custom_interval_seconds !== undefined ? input.custom_interval_seconds : current.custom_interval_seconds,
      first_break_seconds:
        input.first_break_seconds !== undefined ? input.first_break_seconds : current.first_break_seconds,
      minimum_gap_seconds:
        input.minimum_gap_seconds !== undefined ? input.minimum_gap_seconds : current.minimum_gap_seconds,
      maximum_breaks: input.maximum_breaks !== undefined ? input.maximum_breaks : current.maximum_breaks,
      maximum_ads_per_break:
        input.maximum_ads_per_break !== undefined ? input.maximum_ads_per_break : current.maximum_ads_per_break,
      maximum_ad_duration_seconds:
        input.maximum_ad_duration_seconds !== undefined
          ? input.maximum_ad_duration_seconds
          : current.maximum_ad_duration_seconds,
      conflict_priority: input.conflict_priority ?? current.conflict_priority,
      has_custom_override: true,
      settings_version: current.settings_version + 1,
      updated_by: actor.uid,
      updated_at: new Date().toISOString(),
    };

    contentAdSettingsStore.set(contentId, updated);
    mirrorDoc('content_ad_settings', contentId, updated as unknown as Record<string, unknown>);

    const calculatedSchedule = calculateVideoAdSchedule({
      contentId,
      durationSeconds: content.duration_seconds,
      contentGenres: content.genres,
      globalSettings: globalAdSettingsStore,
      contentSettings: updated,
      customBreaks: getCustomBreaksForContent(contentId),
    });

    logAdBreakAudit(
      actor,
      'content_ad_settings_updated',
      contentId,
      `Updated ad settings for "${content.title}" (mode=${updated.placement_mode}, disabled=${updated.ads_disabled}, priority=${updated.conflict_priority}).`
    );

    return { contentSettings: updated, calculatedSchedule };
  },

  createCustomBreak(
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
      duration_seconds_override?: number;
    },
    actor: ActorIdentity
  ): { adBreak: VideoAdBreak; calculatedSchedule: CalculatedAdScheduleResult } {
    ensureSeeded();
    const content = resolveCatalogMeta(contentId, input.duration_seconds_override);
    const settings = getOrCreateContentSettings(contentId, content);
    const existingBreaks = getCustomBreaksForContent(contentId);
    const minGap = settings.minimum_gap_seconds ?? globalAdSettingsStore.minimum_gap_seconds;

    const timestampSeconds = Math.floor(input.timestamp_seconds);
    const validation = validateCustomAdBreak({
      timestampSeconds,
      placementType: input.placement_type,
      durationSeconds: content.duration_seconds,
      minimumGapSeconds: minGap,
      existingCustomBreaks: existingBreaks,
    });

    if (!validation.valid) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', validation.error || 'Invalid ad break placement.');
    }

    const maxAds = Math.max(1, Math.min(6, Math.floor(input.maximum_ads ?? globalAdSettingsStore.maximum_ads_per_break)));
    const maxDur = Math.max(
      10,
      Math.min(300, Math.floor(input.maximum_duration_seconds ?? globalAdSettingsStore.maximum_ad_duration_seconds))
    );
    const priority = Math.max(1, Math.min(100, Math.floor(input.priority ?? 80)));
    const now = new Date().toISOString();

    const record: VideoAdBreak = {
      id: `brk_${crypto.randomBytes(5).toString('hex')}`,
      content_id: contentId,
      timestamp_seconds: timestampSeconds,
      placement_type: input.placement_type,
      break_source: 'custom',
      maximum_ads: maxAds,
      maximum_duration_seconds: maxDur,
      enabled: input.enabled !== false,
      priority,
      allowed_categories:
        Array.isArray(input.allowed_categories) && input.allowed_categories.length > 0
          ? input.allowed_categories.map(String).slice(0, 20)
          : [...globalAdSettingsStore.allowed_categories],
      allowed_formats:
        Array.isArray(input.allowed_formats) && input.allowed_formats.length > 0
          ? input.allowed_formats
          : ['direct_sponsor', 'video_mp4', 'vast_tag'],
      label: input.label?.trim().slice(0, 80) || undefined,
      created_by: actor.uid,
      created_at: now,
      updated_at: now,
    };

    videoAdBreaksStore.set(record.id, record);
    mirrorDoc('video_ad_breaks', record.id, record as unknown as Record<string, unknown>);

    // Mark content as having custom override; if still in pure automatic mode, switch to hybrid so custom break is active
    if (!settings.has_custom_override || settings.placement_mode === 'automatic') {
      settings.has_custom_override = true;
      if (settings.placement_mode === 'automatic') {
        settings.placement_mode = 'hybrid';
      }
      settings.updated_by = actor.uid;
      settings.updated_at = now;
      contentAdSettingsStore.set(contentId, settings);
      mirrorDoc('content_ad_settings', contentId, settings as unknown as Record<string, unknown>);
    }

    const calculatedSchedule = calculateVideoAdSchedule({
      contentId,
      durationSeconds: content.duration_seconds,
      contentGenres: content.genres,
      globalSettings: globalAdSettingsStore,
      contentSettings: settings,
      customBreaks: getCustomBreaksForContent(contentId),
    });

    logAdBreakAudit(
      actor,
      'video_ad_break_created',
      record.id,
      `Added custom ${record.placement_type} break at ${formatSecondsToHms(record.timestamp_seconds)} for "${content.title}".`
    );

    return { adBreak: record, calculatedSchedule };
  },

  updateCustomBreak(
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
    }>,
    actor: ActorIdentity
  ): { adBreak: VideoAdBreak; calculatedSchedule: CalculatedAdScheduleResult } {
    ensureSeeded();
    const existing = videoAdBreaksStore.get(breakId);
    if (!existing) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Video ad break not found.');
    }

    const content = resolveCatalogMeta(existing.content_id);
    const settings = getOrCreateContentSettings(existing.content_id, content);
    const existingBreaks = getCustomBreaksForContent(existing.content_id);
    const minGap = settings.minimum_gap_seconds ?? globalAdSettingsStore.minimum_gap_seconds;

    const nextTimestamp =
      input.timestamp_seconds !== undefined ? Math.floor(input.timestamp_seconds) : existing.timestamp_seconds;
    const nextPlacement = input.placement_type ?? existing.placement_type;

    const validation = validateCustomAdBreak({
      timestampSeconds: nextTimestamp,
      placementType: nextPlacement,
      durationSeconds: content.duration_seconds,
      minimumGapSeconds: minGap,
      existingCustomBreaks: existingBreaks,
      excludeBreakId: breakId,
    });

    if (!validation.valid) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', validation.error || 'Invalid ad break update.');
    }

    const updated: VideoAdBreak = {
      ...existing,
      timestamp_seconds: nextTimestamp,
      placement_type: nextPlacement,
      maximum_ads:
        input.maximum_ads !== undefined
          ? Math.max(1, Math.min(6, Math.floor(input.maximum_ads)))
          : existing.maximum_ads,
      maximum_duration_seconds:
        input.maximum_duration_seconds !== undefined
          ? Math.max(10, Math.min(300, Math.floor(input.maximum_duration_seconds)))
          : existing.maximum_duration_seconds,
      enabled: input.enabled !== undefined ? Boolean(input.enabled) : existing.enabled,
      priority:
        input.priority !== undefined ? Math.max(1, Math.min(100, Math.floor(input.priority))) : existing.priority,
      allowed_categories:
        Array.isArray(input.allowed_categories) && input.allowed_categories.length > 0
          ? input.allowed_categories.map(String).slice(0, 20)
          : existing.allowed_categories,
      allowed_formats:
        Array.isArray(input.allowed_formats) && input.allowed_formats.length > 0
          ? input.allowed_formats
          : existing.allowed_formats,
      label: input.label !== undefined ? input.label.trim().slice(0, 80) || undefined : existing.label,
      updated_at: new Date().toISOString(),
    };

    videoAdBreaksStore.set(breakId, updated);
    mirrorDoc('video_ad_breaks', breakId, updated as unknown as Record<string, unknown>);

    const calculatedSchedule = calculateVideoAdSchedule({
      contentId: existing.content_id,
      durationSeconds: content.duration_seconds,
      contentGenres: content.genres,
      globalSettings: globalAdSettingsStore,
      contentSettings: settings,
      customBreaks: getCustomBreaksForContent(existing.content_id),
    });

    logAdBreakAudit(
      actor,
      'video_ad_break_updated',
      breakId,
      `Updated custom ${updated.placement_type} break at ${formatSecondsToHms(updated.timestamp_seconds)} (enabled=${updated.enabled}).`
    );

    return { adBreak: updated, calculatedSchedule };
  },

  deleteCustomBreak(
    breakId: string,
    actor: ActorIdentity
  ): { deleted: boolean; contentId: string; calculatedSchedule: CalculatedAdScheduleResult } {
    ensureSeeded();
    const existing = videoAdBreaksStore.get(breakId);
    if (!existing) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Video ad break not found.');
    }

    videoAdBreaksStore.delete(breakId);
    deleteMirroredDoc('video_ad_breaks', breakId);

    // Clean up linked campaign assignments
    for (const [id, assign] of campaignAssignmentsStore.entries()) {
      if (assign.ad_break_id === breakId) {
        campaignAssignmentsStore.delete(id);
        deleteMirroredDoc('ad_campaign_assignments', id);
      }
    }

    const content = resolveCatalogMeta(existing.content_id);
    const settings = getOrCreateContentSettings(existing.content_id, content);
    const calculatedSchedule = calculateVideoAdSchedule({
      contentId: existing.content_id,
      durationSeconds: content.duration_seconds,
      contentGenres: content.genres,
      globalSettings: globalAdSettingsStore,
      contentSettings: settings,
      customBreaks: getCustomBreaksForContent(existing.content_id),
    });

    logAdBreakAudit(
      actor,
      'video_ad_break_deleted',
      breakId,
      `Deleted custom ad break at ${formatSecondsToHms(existing.timestamp_seconds)} from "${content.title}".`
    );

    return { deleted: true, contentId: existing.content_id, calculatedSchedule };
  },

  // -------------------------------------------------------------------------
  // STEP 10: Immutable Published Schedule Versions (Protects Active Playback)
  // -------------------------------------------------------------------------
  publishScheduleVersion(contentId: string, actor: ActorIdentity): AdScheduleVersion {
    ensureSeeded();
    const content = resolveCatalogMeta(contentId);
    const settings = getOrCreateContentSettings(contentId, content);
    const customBreaks = getCustomBreaksForContent(contentId);

    const calculated = calculateVideoAdSchedule({
      contentId,
      durationSeconds: content.duration_seconds,
      contentGenres: content.genres,
      globalSettings: globalAdSettingsStore,
      contentSettings: settings,
      customBreaks,
    });

    const history = scheduleVersionsStore.get(contentId) || [];
    const nextVersionNumber = history.length > 0 ? history[history.length - 1].schedule_version + 1 : 1;
    const now = new Date().toISOString();

    const snapshot: AdScheduleVersion = {
      id: `sched_${contentId}_v${nextVersionNumber}`,
      content_id: contentId,
      schedule_version: nextVersionNumber,
      placement_mode: settings.placement_mode,
      schedule_snapshot: {
        duration_seconds: content.duration_seconds,
        ads_disabled: calculated.adsDisabled,
        effective_interval_seconds: calculated.effectiveIntervalSeconds,
        effective_minimum_gap_seconds: calculated.effectiveMinimumGapSeconds,
        // Deep clone so future draft edits can NEVER mutate published versions
        breaks: calculated.finalSchedule.map((b) => ({
          ...b,
          allowed_categories: [...b.allowed_categories],
          allowed_formats: [...b.allowed_formats],
        })),
      },
      published_by: actor.uid,
      published_at: now,
    };

    history.push(snapshot);
    scheduleVersionsStore.set(contentId, history);
    mirrorDoc('ad_schedule_versions', snapshot.id, snapshot as unknown as Record<string, unknown>);

    logAdBreakAudit(
      actor,
      'ad_schedule_published',
      snapshot.id,
      `Published immutable ad schedule v${nextVersionNumber} for "${content.title}" (${snapshot.schedule_snapshot.breaks.length} active breaks, mode=${snapshot.placement_mode}).`
    );

    return snapshot;
  },

  /**
   * Viewer-safe endpoint payload (STEP 07 & STEP 10).
   * Returns ONLY the latest published immutable schedule snapshot — zero internal admin config!
   * If a content item has not yet been explicitly published, derives from global defaults without exposing global config.
   */
  getPublishedScheduleForPlayer(contentId: string, durationSecondsOverride?: number): PublishedPlaybackAdSchedule {
    ensureSeeded();
    const history = scheduleVersionsStore.get(contentId);
    if (history && history.length > 0) {
      const latest = history[history.length - 1];
      return {
        contentId,
        scheduleVersion: latest.schedule_version,
        publishedAt: latest.published_at,
        adsDisabled: latest.schedule_snapshot.ads_disabled,
        breaks: latest.schedule_snapshot.breaks.map((b) => ({
          breakId: b.id,
          timestampSeconds: b.timestamp_seconds,
          placementType: b.placement_type,
          breakSource: b.break_source,
          maximumAds: b.maximum_ads,
          maximumDurationSeconds: b.maximum_duration_seconds,
          allowedCategories: [...b.allowed_categories],
        })),
      };
    }

    // Fallback: compute default published schedule cleanly without exposing global config fields
    const content = resolveCatalogMeta(contentId, durationSecondsOverride);
    const settings = getOrCreateContentSettings(contentId, content);
    const calculated = calculateVideoAdSchedule({
      contentId,
      durationSeconds: durationSecondsOverride && durationSecondsOverride > 0 ? durationSecondsOverride : content.duration_seconds,
      contentGenres: content.genres,
      globalSettings: globalAdSettingsStore,
      contentSettings: settings,
      customBreaks: getCustomBreaksForContent(contentId),
    });

    return {
      contentId,
      scheduleVersion: 0,
      publishedAt: globalAdSettingsStore.updated_at,
      adsDisabled: calculated.adsDisabled,
      breaks: calculated.finalSchedule.map((b) => ({
        breakId: b.id,
        timestampSeconds: b.timestamp_seconds,
        placementType: b.placement_type,
        breakSource: b.break_source,
        maximumAds: b.maximum_ads,
        maximumDurationSeconds: b.maximum_duration_seconds,
        allowedCategories: [...b.allowed_categories],
      })),
    };
  },

  // -------------------------------------------------------------------------
  // STEP 06: Ad Campaign Assignment to Video Breaks (Server-Side Eligibility)
  // -------------------------------------------------------------------------
  assignCampaignToBreak(
    input: {
      ad_break_id: string;
      content_id: string;
      campaign_id: string;
      priority?: number;
      status?: 'active' | 'paused';
    },
    actor: ActorIdentity
  ): AdCampaignAssignment {
    ensureSeeded();
    const campaign = platformModulesService.getCampaignById(input.campaign_id);
    if (!campaign) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Campaign not found.');
    }

    const customBreak = videoAdBreaksStore.get(input.ad_break_id);
    const placementType: VideoAdPlacementType = customBreak
      ? customBreak.placement_type
      : input.ad_break_id.includes('preroll')
        ? 'pre_roll'
        : input.ad_break_id.includes('postroll')
          ? 'post_roll'
          : 'mid_roll';

    const eligibility = isCampaignCurrentlyEligible(campaign, {
      placementType,
      contentId: input.content_id,
      allowedCategories: customBreak?.allowed_categories,
      maxDurationSeconds: customBreak?.maximum_duration_seconds,
    });

    if (!eligibility.eligible) {
      throw new AppHttpError(
        400,
        'VALIDATION_ERROR',
        eligibility.reason || 'Campaign is not eligible for assignment to this ad break.'
      );
    }

    // Prevent duplicate active assignment of the same campaign on the same break
    const existing = Array.from(campaignAssignmentsStore.values()).find(
      (a) => a.ad_break_id === input.ad_break_id && a.campaign_id === input.campaign_id && a.status !== 'archived'
    );
    const now = new Date().toISOString();
    if (existing) {
      existing.priority = Math.max(1, Math.min(100, Math.floor(input.priority ?? existing.priority)));
      existing.status = input.status ?? existing.status;
      existing.updated_at = now;
      campaignAssignmentsStore.set(existing.id, existing);
      mirrorDoc('ad_campaign_assignments', existing.id, existing as unknown as Record<string, unknown>);
      return existing;
    }

    const record: AdCampaignAssignment = {
      id: `assign_${crypto.randomBytes(5).toString('hex')}`,
      ad_break_id: input.ad_break_id,
      content_id: input.content_id,
      campaign_id: input.campaign_id,
      priority: Math.max(1, Math.min(100, Math.floor(input.priority ?? 90))),
      status: input.status ?? 'active',
      created_by: actor.uid,
      created_at: now,
      updated_at: now,
    };

    campaignAssignmentsStore.set(record.id, record);
    mirrorDoc('ad_campaign_assignments', record.id, record as unknown as Record<string, unknown>);

    logAdBreakAudit(
      actor,
      'ad_campaign_assigned_to_break',
      record.id,
      `Assigned campaign "${campaign.name}" to break ${record.ad_break_id} (priority ${record.priority}).`
    );

    return record;
  },

  removeCampaignAssignment(assignmentId: string, actor: ActorIdentity): { deleted: boolean; id: string } {
    ensureSeeded();
    const existing = campaignAssignmentsStore.get(assignmentId);
    if (!existing) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Campaign assignment not found.');
    }
    campaignAssignmentsStore.delete(assignmentId);
    deleteMirroredDoc('ad_campaign_assignments', assignmentId);
    logAdBreakAudit(
      actor,
      'ad_campaign_assignment_removed',
      assignmentId,
      `Removed campaign ${existing.campaign_id} from break ${existing.ad_break_id}.`
    );
    return { deleted: true, id: assignmentId };
  },

  /**
   * Server-Side Break Eligibility, Assignment Priority, Session Deduplication & Frequency Cap Selector.
   * Called by `adServerService.serveAd` for video slots (`pre_roll`, `mid_roll`, `post_roll`).
   */
  selectEligibleCampaignForBreak(input: {
    contentId?: string;
    adBreakId?: string;
    playbackSessionId?: string;
    placementType: VideoAdPlacementType;
    language?: string;
    genre?: string;
  }): {
    campaign: AdCampaignRecord | null;
    reason?: string;
    frequencyCapped?: boolean;
    duplicateBreakBlocked?: boolean;
  } {
    ensureSeeded();

    // 1. Prevent duplicate ad delivery for the exact same (playbackSessionId, adBreakId)
    if (input.playbackSessionId && input.adBreakId) {
      const deliveredSet = sessionDeliveredBreaks.get(input.playbackSessionId);
      if (deliveredSet?.has(input.adBreakId)) {
        return {
          campaign: null,
          duplicateBreakBlocked: true,
          reason: 'Ad break already delivered in this playback session.',
        };
      }
    }

    const customBreak = input.adBreakId ? videoAdBreaksStore.get(input.adBreakId) : undefined;
    const allowedCategories = customBreak?.allowed_categories;
    const maxDurationSeconds = customBreak?.maximum_duration_seconds;

    // 2. Gather prioritized candidate campaigns: explicit AD_CAMPAIGN_ASSIGNMENTS first, then eligible active inventory
    const allCampaigns = platformModulesService.listCampaigns();
    const assignedIds = input.adBreakId
      ? Array.from(campaignAssignmentsStore.values())
          .filter((a) => a.ad_break_id === input.adBreakId && a.status === 'active')
          .sort((a, b) => b.priority - a.priority)
          .map((a) => a.campaign_id)
      : [];

    const assignedCampaigns = assignedIds
      .map((id) => allCampaigns.find((c) => c.id === id))
      .filter((c): c is AdCampaignRecord => Boolean(c));

    const otherCampaigns = allCampaigns.filter((c) => !assignedIds.includes(c.id));
    const orderedPool = [...assignedCampaigns, ...otherCampaigns];

    const eligiblePool = orderedPool.filter(
      (c) =>
        isCampaignCurrentlyEligible(c, {
          placementType: input.placementType,
          contentId: input.contentId,
          language: input.language,
          allowedCategories,
          maxDurationSeconds,
        }).eligible
    );

    if (eligiblePool.length === 0) {
      return { campaign: null, reason: 'No approved, in-budget active campaign available for this break.' };
    }

    // 3. Apply session frequency capping & consecutive-repeat avoidance (STEP 08)
    let hitFrequencyCap = false;
    const sessionCounts = input.playbackSessionId ? sessionCampaignCounts.get(input.playbackSessionId) : undefined;
    const lastPlayedId = input.playbackSessionId ? sessionLastCampaign.get(input.playbackSessionId) : undefined;

    const withinCap = eligiblePool.filter((c) => {
      const cap = c.frequencyCapPerSession ?? 3;
      const seenCount = sessionCounts?.get(c.id) || 0;
      if (seenCount >= cap) {
        hitFrequencyCap = true;
        return false;
      }
      return true;
    });

    if (withinCap.length === 0) {
      return {
        campaign: null,
        frequencyCapped: hitFrequencyCap,
        reason: 'All eligible campaigns reached their session frequency cap.',
      };
    }

    // Avoid repeating the exact same ad back-to-back if an alternative exists
    const nonConsecutive = withinCap.filter((c) => c.id !== lastPlayedId);
    const chosen = nonConsecutive.length > 0 ? nonConsecutive[0] : withinCap[0];

    // Record session break & frequency counters
    if (input.playbackSessionId) {
      if (input.adBreakId) {
        let delivered = sessionDeliveredBreaks.get(input.playbackSessionId);
        if (!delivered) {
          delivered = new Set();
          sessionDeliveredBreaks.set(input.playbackSessionId, delivered);
        }
        delivered.add(input.adBreakId);
      }
      let counts = sessionCampaignCounts.get(input.playbackSessionId);
      if (!counts) {
        counts = new Map();
        sessionCampaignCounts.set(input.playbackSessionId, counts);
      }
      counts.set(chosen.id, (counts.get(chosen.id) || 0) + 1);
      sessionLastCampaign.set(input.playbackSessionId, chosen.id);
    }

    return { campaign: chosen };
  },

  // -------------------------------------------------------------------------
  // STEP 09 & 10: Delivery Events Store & Video Ad Break Analytics + Exports
  // -------------------------------------------------------------------------
  recordDeliveryEvent(input: {
    userId?: string | null;
    contentId: string;
    playbackSessionId: string;
    adBreakId: string;
    campaignId?: string | null;
    advertiserId?: string | null;
    placementType: VideoAdPlacementType;
    breakSource: AdBreakSource;
    eventType: AdDeliveryEventType;
    revenuePaise?: number;
    verificationStatus: AdDeliveryVerificationStatus;
    reason?: string;
  }): AdDeliveryEvent {
    ensureSeeded();
    const record: AdDeliveryEvent = {
      id: `adevt_${crypto.randomBytes(6).toString('hex')}`,
      user_id: input.userId || null,
      content_id: input.contentId,
      playback_session_id: input.playbackSessionId,
      ad_break_id: input.adBreakId,
      campaign_id: input.campaignId || null,
      advertiser_id: input.advertiserId || null,
      placement_type: input.placementType,
      break_source: input.breakSource,
      event_type: input.eventType,
      revenue_paise: Math.max(0, Math.floor(input.revenuePaise || 0)),
      server_timestamp: new Date().toISOString(),
      verification_status: input.verificationStatus,
      reason: input.reason,
    };
    deliveryEventsStore.push(record);
    if (deliveryEventsStore.length > 25_000) {
      deliveryEventsStore.shift();
    }
    mirrorDoc('ad_delivery_events', record.id, record as unknown as Record<string, unknown>);
    return record;
  },

  getAnalyticsReport(filters: {
    period?: 'today' | 'yesterday' | 'last_7d' | 'last_30d' | 'custom';
    startDate?: string;
    endDate?: string;
    contentId?: string;
    campaignId?: string;
    advertiserId?: string;
    placementType?: VideoAdPlacementType;
    breakSource?: AdBreakSource;
  }): AdBreakAnalyticsReport {
    ensureSeeded();
    const now = new Date();
    const period = filters.period || 'last_30d';
    let start = new Date(now);
    let end = new Date(now);

    if (period === 'today') {
      start.setUTCHours(0, 0, 0, 0);
      end.setUTCHours(23, 59, 59, 999);
    } else if (period === 'yesterday') {
      start.setUTCDate(start.getUTCDate() - 1);
      start.setUTCHours(0, 0, 0, 0);
      end = new Date(start);
      end.setUTCHours(23, 59, 59, 999);
    } else if (period === 'last_7d') {
      start.setUTCDate(start.getUTCDate() - 7);
    } else if (period === 'custom' && filters.startDate) {
      start = new Date(`${filters.startDate}T00:00:00.000Z`);
      end = filters.endDate ? new Date(`${filters.endDate}T23:59:59.999Z`) : new Date(now);
    } else {
      start.setUTCDate(start.getUTCDate() - 30);
    }

    const startMs = start.getTime();
    const endMs = end.getTime();

    const catalogItems = this.listCatalogWithAdConfigs();
    const filteredCatalog = filters.contentId
      ? catalogItems.filter((c) => c.content_id === filters.contentId)
      : catalogItems;

    const totalConfiguredBreaks = filteredCatalog.reduce((sum, c) => sum + c.final_break_count, 0);
    const automaticBreakCount = filteredCatalog.reduce((sum, c) => sum + c.automatic_break_count, 0);
    const customBreakCount = filteredCatalog.reduce((sum, c) => sum + c.custom_break_count, 0);

    const events = deliveryEventsStore.filter((ev) => {
      const ts = new Date(ev.server_timestamp).getTime();
      if (ts < startMs || ts > endMs) return false;
      if (filters.contentId && ev.content_id !== filters.contentId) return false;
      if (filters.campaignId && ev.campaign_id !== filters.campaignId) return false;
      if (filters.advertiserId && ev.advertiser_id !== filters.advertiserId) return false;
      if (filters.placementType && ev.placement_type !== filters.placementType) return false;
      if (filters.breakSource && ev.break_source !== filters.breakSource) return false;
      return true;
    });

    let adRequests = 0;
    let filledAdRequests = 0;
    let unfilledAdBreaks = 0;
    let verifiedImpressions = 0;
    let completedAds = 0;
    let skippedAds = 0;
    let clicksCount = 0;
    let frequencyCappedCount = 0;
    let playbackErrors = 0;
    let estimatedRevenuePaise = 0;

    const campaigns = platformModulesService.listCampaigns();
    const campaignMap = new Map<string, AdCampaignRecord>(campaigns.map((c) => [c.id, c]));
    const campAgg = new Map<
      string,
      {
        campaignId: string;
        campaignName: string;
        companyName: string;
        placementType: string;
        requests: number;
        filled: number;
        verifiedImpressions: number;
        completed: number;
        skipped: number;
        clicks: number;
        estimatedRevenuePaise: number;
        collectedRevenuePaise: number;
      }
    >();

    for (const c of campaigns) {
      if (filters.campaignId && c.id !== filters.campaignId) continue;
      if (filters.advertiserId && c.advertiserId !== filters.advertiserId) continue;
      campAgg.set(c.id, {
        campaignId: c.id,
        campaignName: c.name,
        companyName: c.companyName,
        placementType: c.placementType,
        requests: 0,
        filled: 0,
        verifiedImpressions: 0,
        completed: 0,
        skipped: 0,
        clicks: 0,
        estimatedRevenuePaise: 0,
        collectedRevenuePaise: c.spentPaise,
      });
    }

    const contentAgg = new Map<
      string,
      {
        contentId: string;
        title: string;
        contentType: string;
        placementMode: AdBreakPlacementMode;
        configuredBreaks: number;
        requests: number;
        filled: number;
        unfilled: number;
        verifiedImpressions: number;
        completed: number;
        estimatedRevenuePaise: number;
      }
    >();

    for (const item of filteredCatalog) {
      contentAgg.set(item.content_id, {
        contentId: item.content_id,
        title: item.title,
        contentType: item.content_type,
        placementMode: item.placement_mode,
        configuredBreaks: item.final_break_count,
        requests: 0,
        filled: 0,
        unfilled: 0,
        verifiedImpressions: 0,
        completed: 0,
        estimatedRevenuePaise: 0,
      });
    }

    for (const ev of events) {
      const cRow = ev.campaign_id ? campAgg.get(ev.campaign_id) : undefined;
      const vRow = contentAgg.get(ev.content_id);

      if (ev.event_type === 'request') {
        adRequests += 1;
        if (cRow) cRow.requests += 1;
        if (vRow) vRow.requests += 1;
      } else if (ev.event_type === 'filled') {
        filledAdRequests += 1;
        if (cRow) cRow.filled += 1;
        if (vRow) vRow.filled += 1;
      } else if (ev.event_type === 'unfilled') {
        unfilledAdBreaks += 1;
        if (vRow) vRow.unfilled += 1;
      } else if (ev.event_type === 'frequency_capped') {
        frequencyCappedCount += 1;
        unfilledAdBreaks += 1;
        if (vRow) vRow.unfilled += 1;
      } else if (ev.event_type === 'impression' && ev.verification_status === 'verified') {
        verifiedImpressions += 1;
        estimatedRevenuePaise += ev.revenue_paise;
        if (cRow) {
          cRow.verifiedImpressions += 1;
          cRow.estimatedRevenuePaise += ev.revenue_paise;
        }
        if (vRow) {
          vRow.verifiedImpressions += 1;
          vRow.estimatedRevenuePaise += ev.revenue_paise;
        }
      } else if (ev.event_type === 'complete') {
        completedAds += 1;
        if (cRow) cRow.completed += 1;
        if (vRow) vRow.completed += 1;
      } else if (ev.event_type === 'skip') {
        skippedAds += 1;
        if (cRow) cRow.skipped += 1;
      } else if (ev.event_type === 'click') {
        clicksCount += 1;
        if (cRow) cRow.clicks += 1;
      } else if (ev.event_type === 'error') {
        playbackErrors += 1;
      }
    }

    const collectedRevenuePaise = Array.from(campAgg.values()).reduce(
      (sum, row) => sum + (campaignMap.get(row.campaignId)?.spentPaise || 0),
      0
    );

    const adFillRatePercent = adRequests > 0 ? Number(((filledAdRequests / adRequests) * 100).toFixed(1)) : 0;
    const adCompletionRatePercent =
      verifiedImpressions > 0 ? Number(((completedAds / verifiedImpressions) * 100).toFixed(1)) : 0;
    const skipRatePercent =
      verifiedImpressions > 0 ? Number(((skippedAds / verifiedImpressions) * 100).toFixed(1)) : 0;

    return {
      generatedAt: now.toISOString(),
      period,
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      summary: {
        totalConfiguredBreaks,
        automaticBreakCount,
        customBreakCount,
        scheduledAdBreaks: totalConfiguredBreaks,
        adRequests,
        filledAdRequests,
        unfilledAdBreaks,
        verifiedImpressions,
        completedAds,
        skippedAds,
        clicksCount,
        frequencyCappedCount,
        playbackErrors,
        adFillRatePercent,
        adCompletionRatePercent,
        skipRatePercent,
        estimatedRevenuePaise,
        collectedRevenuePaise,
      },
      campaignPerformance: Array.from(campAgg.values()),
      contentPerformance: Array.from(contentAgg.values()).sort(
        (a, b) => b.verifiedImpressions - a.verifiedImpressions || b.configuredBreaks - a.configuredBreaks
      ),
      recentEvents: [...events].reverse().slice(0, 50),
    };
  },

  exportAnalyticsCsv(
    filters: {
      period?: 'today' | 'yesterday' | 'last_7d' | 'last_30d' | 'custom';
      startDate?: string;
      endDate?: string;
      contentId?: string;
      campaignId?: string;
      advertiserId?: string;
      placementType?: VideoAdPlacementType;
      breakSource?: AdBreakSource;
    },
    excelBom = false
  ): string {
    const report = this.getAnalyticsReport(filters);
    const esc = (v: string | number | null | undefined) => {
      const s = String(v ?? '');
      // Formula injection guard for CSV/Excel exports
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };

    const lines: string[] = [
      'Section,ID,Name,ModeOrPlacement,ConfiguredBreaks,AdRequests,FilledRequests,UnfilledBreaks,VerifiedImpressions,CompletedAds,SkippedAds,EstimatedRevenueINR,CollectedRevenueINR',
      [
        'SUMMARY',
        report.period,
        `${report.startDate} to ${report.endDate}`,
        'ALL',
        report.summary.scheduledAdBreaks,
        report.summary.adRequests,
        report.summary.filledAdRequests,
        report.summary.unfilledAdBreaks,
        report.summary.verifiedImpressions,
        report.summary.completedAds,
        report.summary.skippedAds,
        (report.summary.estimatedRevenuePaise / 100).toFixed(2),
        (report.summary.collectedRevenuePaise / 100).toFixed(2),
      ]
        .map(esc)
        .join(','),
    ];

    for (const c of report.campaignPerformance) {
      lines.push(
        [
          'CAMPAIGN',
          c.campaignId,
          `${c.campaignName} (${c.companyName})`,
          c.placementType,
          '',
          c.requests,
          c.filled,
          '',
          c.verifiedImpressions,
          c.completed,
          c.skipped,
          (c.estimatedRevenuePaise / 100).toFixed(2),
          (c.collectedRevenuePaise / 100).toFixed(2),
        ]
          .map(esc)
          .join(',')
      );
    }

    for (const v of report.contentPerformance) {
      lines.push(
        [
          'CONTENT',
          v.contentId,
          v.title,
          v.placementMode,
          v.configuredBreaks,
          v.requests,
          v.filled,
          v.unfilled,
          v.verifiedImpressions,
          v.completed,
          '',
          (v.estimatedRevenuePaise / 100).toFixed(2),
          '',
        ]
          .map(esc)
          .join(',')
      );
    }

    const csv = lines.join('\n');
    return excelBom ? `\uFEFF${csv}` : csv;
  },
};
