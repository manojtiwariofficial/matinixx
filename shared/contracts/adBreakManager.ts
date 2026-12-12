/**
 * MATINIXX Advanced Video Ad Break Manager — Shared Data Contracts & Pure Schedule Engine
 *
 * Canonical structures matching STEP 01–10:
 * - GLOBAL_AD_SETTINGS
 * - CONTENT_AD_SETTINGS
 * - VIDEO_AD_BREAKS
 * - AD_CAMPAIGN_ASSIGNMENTS
 * - AD_DELIVERY_EVENTS
 * - AD_SCHEDULE_VERSIONS
 *
 * Zero Node-only imports so both frontend (Vite/React) and backend (Express) share identical rules.
 */

export type AdBreakPlacementMode = 'automatic' | 'custom' | 'hybrid';
export type VideoAdPlacementType = 'pre_roll' | 'mid_roll' | 'post_roll';
export type AdBreakSource = 'automatic' | 'custom';
export type ConflictResolutionPriority = 'custom_first' | 'auto_first';
export type AdBreakFormat = 'video_mp4' | 'vast_tag' | 'direct_sponsor';

export type AdDeliveryEventType =
  | 'request'
  | 'filled'
  | 'unfilled'
  | 'impression'
  | 'complete'
  | 'skip'
  | 'click'
  | 'error'
  | 'frequency_capped';

export type AdDeliveryVerificationStatus = 'verified' | 'unfilled' | 'rejected' | 'error';

export const STANDARD_AD_CATEGORIES = [
  'Automotive & EV',
  'Consumer Electronics',
  'Finance & Fintech',
  'FMCG & Beverages',
  'Travel & Hospitality',
  'E-Commerce & Retail',
  'Entertainment & Media',
  'Telecom & Broadband',
  'Education & Career',
  'Health & Wellness',
] as const;

export const STANDARD_CONTENT_CATEGORIES = [
  'Action',
  'Thriller',
  'Drama',
  'Sci-Fi',
  'Comedy',
  'Romance',
  'Documentary',
  'Kids',
  'Music',
  'Crime',
] as const;

/**
 * GLOBAL_AD_SETTINGS (Collection: `global_ad_settings`)
 */
export interface GlobalAdSettings {
  id: string;
  enabled: boolean;
  default_interval_seconds: number;
  first_break_seconds: number;
  minimum_gap_seconds: number;
  maximum_breaks: number;
  maximum_ads_per_break: number;
  maximum_ad_duration_seconds: number;
  maximum_total_ad_duration_per_hour_seconds: number;
  default_placement_mode: AdBreakPlacementMode;
  allow_pre_roll: boolean;
  allow_post_roll: boolean;
  allowed_categories: string[];
  disabled_content_ids: string[];
  disabled_content_categories: string[];
  updated_by: string;
  updated_at: string;
}

/**
 * CONTENT_AD_SETTINGS (Collection: `content_ad_settings`)
 */
export interface ContentAdSettings {
  content_id: string;
  content_type: 'movie' | 'episode' | 'series' | 'music_video' | 'short_film' | 'documentary';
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
  has_custom_override: boolean;
  settings_version: number;
  updated_by: string;
  updated_at: string;
}

/**
 * VIDEO_AD_BREAKS (Collection: `video_ad_breaks`)
 */
export interface VideoAdBreak {
  id: string;
  content_id: string;
  timestamp_seconds: number;
  placement_type: VideoAdPlacementType;
  break_source: AdBreakSource;
  maximum_ads: number;
  maximum_duration_seconds: number;
  enabled: boolean;
  priority: number;
  allowed_categories: string[];
  allowed_formats: AdBreakFormat[];
  label?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

/**
 * AD_CAMPAIGN_ASSIGNMENTS (Collection: `ad_campaign_assignments`)
 */
export interface AdCampaignAssignment {
  id: string;
  ad_break_id: string;
  content_id: string;
  campaign_id: string;
  priority: number;
  status: 'active' | 'paused' | 'archived';
  created_by: string;
  created_at: string;
  updated_at: string;
}

/**
 * AD_DELIVERY_EVENTS (Collection: `ad_delivery_events`)
 */
export interface AdDeliveryEvent {
  id: string;
  user_id: string | null;
  content_id: string;
  playback_session_id: string;
  ad_break_id: string;
  campaign_id: string | null;
  advertiser_id: string | null;
  placement_type: VideoAdPlacementType;
  break_source: AdBreakSource;
  event_type: AdDeliveryEventType;
  revenue_paise: number;
  server_timestamp: string;
  verification_status: AdDeliveryVerificationStatus;
  reason?: string;
}

/**
 * Calculated Timeline Entry (used by Visual Timeline Editor & Published Schedule Snapshot)
 */
export interface ResolvedAdBreakSlot {
  id: string;
  content_id: string;
  timestamp_seconds: number;
  timecode: string;
  placement_type: VideoAdPlacementType;
  break_source: AdBreakSource;
  maximum_ads: number;
  maximum_duration_seconds: number;
  enabled: boolean;
  priority: number;
  allowed_categories: string[];
  allowed_formats: AdBreakFormat[];
  visual_status: 'AUTO' | 'CUSTOM' | 'DISABLED' | 'CONFLICT';
  conflict_reason?: string;
  conflicting_with_id?: string;
  label?: string;
}

/**
 * AD_SCHEDULE_VERSIONS (Collection: `ad_schedule_versions`)
 */
export interface AdScheduleVersion {
  id: string;
  content_id: string;
  schedule_version: number;
  placement_mode: AdBreakPlacementMode;
  schedule_snapshot: {
    duration_seconds: number;
    ads_disabled: boolean;
    effective_interval_seconds: number;
    effective_minimum_gap_seconds: number;
    breaks: ResolvedAdBreakSlot[];
  };
  published_by: string;
  published_at: string;
}

/**
 * Viewer-Safe Published Playback Schedule (Strictly stripped of internal admin rules/configs)
 */
export interface PublishedPlaybackAdSchedule {
  contentId: string;
  scheduleVersion: number;
  publishedAt: string;
  adsDisabled: boolean;
  breaks: Array<{
    breakId: string;
    timestampSeconds: number;
    placementType: VideoAdPlacementType;
    breakSource: AdBreakSource;
    maximumAds: number;
    maximumDurationSeconds: number;
    allowedCategories: string[];
  }>;
}

/**
 * Catalog summary item for Left Panel in Video Ad Break Manager
 */
export interface AdBreakCatalogItem {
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
  placement_mode: AdBreakPlacementMode;
  ads_disabled: boolean;
  automatic_break_count: number;
  custom_break_count: number;
  final_break_count: number;
  published_version: number;
  has_custom_override: boolean;
}

export interface AdBreakAnalyticsReport {
  generatedAt: string;
  period: string;
  startDate: string;
  endDate: string;
  summary: {
    totalConfiguredBreaks: number;
    automaticBreakCount: number;
    customBreakCount: number;
    scheduledAdBreaks: number;
    adRequests: number;
    filledAdRequests: number;
    unfilledAdBreaks: number;
    verifiedImpressions: number;
    completedAds: number;
    skippedAds: number;
    clicksCount: number;
    frequencyCappedCount: number;
    playbackErrors: number;
    adFillRatePercent: number;
    adCompletionRatePercent: number;
    skipRatePercent: number;
    estimatedRevenuePaise: number;
    collectedRevenuePaise: number;
  };
  campaignPerformance: Array<{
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
  }>;
  contentPerformance: Array<{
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
  }>;
  recentEvents: AdDeliveryEvent[];
}

export const DEFAULT_END_BUFFER_SECONDS = 60;

/**
 * Formats seconds as HH:MM:SS (e.g., 330 -> "00:05:30", 3600 -> "01:00:00").
 */
export function formatSecondsToHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Parses HH:MM:SS or MM:SS into non-negative integer seconds. Returns null on invalid syntax.
 */
export function parseHmsToSeconds(input: string): number | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  const parts = trimmed.split(':');
  if (parts.length !== 2 && parts.length !== 3) return null;
  const nums = parts.map((p) => {
    if (!/^\d{1,2}$/.test(p)) return Number.NaN;
    return Number(p);
  });
  if (nums.some((n) => !Number.isInteger(n) || n < 0)) return null;
  if (nums.length === 2) {
    const [m, s] = nums;
    if (s >= 60) return null;
    return m * 60 + s;
  }
  const [h, m, s] = nums;
  if (m >= 60 || s >= 60) return null;
  return h * 3600 + m * 60 + s;
}

export interface BreakValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Strictly validates a custom ad break against video duration, placement type, duplicates, and minimum gap.
 */
export function validateCustomAdBreak(params: {
  timestampSeconds: number;
  placementType: VideoAdPlacementType;
  durationSeconds: number;
  minimumGapSeconds: number;
  existingCustomBreaks: VideoAdBreak[];
  excludeBreakId?: string;
  endBufferSeconds?: number;
}): BreakValidationResult {
  const {
    timestampSeconds,
    placementType,
    durationSeconds,
    minimumGapSeconds,
    existingCustomBreaks,
    excludeBreakId,
    endBufferSeconds = DEFAULT_END_BUFFER_SECONDS,
  } = params;

  if (!Number.isFinite(timestampSeconds) || !Number.isInteger(timestampSeconds) || timestampSeconds < 0) {
    return { valid: false, error: 'Timestamp must be a non-negative integer in seconds.' };
  }

  if (durationSeconds <= 0) {
    return { valid: false, error: 'Video duration must be greater than zero.' };
  }

  const others = existingCustomBreaks.filter((b) => b.id !== excludeBreakId);

  if (placementType === 'pre_roll') {
    if (timestampSeconds !== 0) {
      return { valid: false, error: 'Pre-roll ad breaks must be placed at timestamp 00:00:00.' };
    }
    if (others.some((b) => b.placement_type === 'pre_roll')) {
      return { valid: false, error: 'A custom pre-roll ad break already exists for this video.' };
    }
    return { valid: true };
  }

  if (placementType === 'post_roll') {
    if (others.some((b) => b.placement_type === 'post_roll')) {
      return { valid: false, error: 'A custom post-roll ad break already exists for this video.' };
    }
    if (timestampSeconds > durationSeconds) {
      return { valid: false, error: 'Post-roll timestamp cannot exceed video duration.' };
    }
    return { valid: true };
  }

  // Mid-roll strict rules (STEP 03 & STEP 10)
  if (timestampSeconds <= 0) {
    return { valid: false, error: 'Mid-roll timestamps must be greater than 00:00:00.' };
  }

  if (timestampSeconds >= durationSeconds) {
    return { valid: false, error: 'Mid-roll timestamp cannot be at or past the exact end of the video.' };
  }

  const effectiveEndBuffer = Math.min(endBufferSeconds, Math.max(10, Math.floor(durationSeconds * 0.05)));
  if (timestampSeconds > durationSeconds - effectiveEndBuffer) {
    return {
      valid: false,
      error: `Mid-roll timestamp must leave at least ${effectiveEndBuffer}s before the end of the video.`,
    };
  }

  for (const existing of others) {
    if (existing.placement_type !== 'mid_roll') continue;
    if (existing.timestamp_seconds === timestampSeconds) {
      return {
        valid: false,
        error: `Duplicate ad break: a break already exists at ${formatSecondsToHms(timestampSeconds)}.`,
      };
    }
    const gap = Math.abs(existing.timestamp_seconds - timestampSeconds);
    if (gap < minimumGapSeconds) {
      return {
        valid: false,
        error: `Minimum gap violation: ${formatSecondsToHms(timestampSeconds)} is within ${gap}s of ${formatSecondsToHms(
          existing.timestamp_seconds
        )} (minimum gap is ${minimumGapSeconds}s).`,
      };
    }
  }

  return { valid: true };
}

export interface CalculatedAdScheduleResult {
  contentId: string;
  durationSeconds: number;
  placementMode: AdBreakPlacementMode;
  adsDisabled: boolean;
  effectiveIntervalSeconds: number;
  effectiveFirstBreakSeconds: number;
  effectiveMinimumGapSeconds: number;
  effectiveMaximumBreaks: number;
  effectiveMaxAdsPerBreak: number;
  effectiveMaxAdDurationSeconds: number;
  automaticCandidates: ResolvedAdBreakSlot[];
  customSlots: ResolvedAdBreakSlot[];
  /** All markers for the visual timeline (includes AUTO, CUSTOM, DISABLED, CONFLICT) */
  timelineSlots: ResolvedAdBreakSlot[];
  /** Final executable schedule (enabled, non-conflicting, capped by max breaks & hourly duration) */
  finalSchedule: ResolvedAdBreakSlot[];
  summary: {
    automaticCount: number;
    customCount: number;
    conflictCount: number;
    disabledCount: number;
    finalEnabledCount: number;
  };
}

/**
 * Pure deterministic Hybrid Video Ad Break Schedule Engine (STEP 02, 03, 04, 08).
 *
 * - AUTOMATIC: Generates candidates from global/content interval starting at `first_break_seconds`
 *   (default 10:00 -> 20:00 -> 30:00 ...) strictly stopping before `durationSeconds - endBuffer`.
 *   Short videos (< `first_break_seconds`, e.g. < 10 min) get ZERO automatic mid-rolls.
 * - CUSTOM: Uses only custom breaks defined for the video.
 * - HYBRID: Merges automatic candidates with custom manual breaks, enforcing `minimum_gap_seconds`
 *   with configurable conflict priority (`custom_first` default: custom breaks win and conflicting
 *   auto candidates are labeled `CONFLICT` and suppressed without ever mutating the manual breaks).
 */
export function calculateVideoAdSchedule(params: {
  contentId: string;
  durationSeconds: number;
  contentGenres?: string[];
  globalSettings: GlobalAdSettings;
  contentSettings: ContentAdSettings;
  customBreaks: VideoAdBreak[];
  endBufferSeconds?: number;
}): CalculatedAdScheduleResult {
  const {
    contentId,
    durationSeconds,
    contentGenres = [],
    globalSettings,
    contentSettings,
    customBreaks,
    endBufferSeconds = DEFAULT_END_BUFFER_SECONDS,
  } = params;

  const effectiveIntervalSeconds = Math.max(
    60,
    contentSettings.custom_interval_seconds ?? globalSettings.default_interval_seconds
  );
  const effectiveFirstBreakSeconds = Math.max(
    60,
    contentSettings.first_break_seconds ?? globalSettings.first_break_seconds
  );
  const effectiveMinimumGapSeconds = Math.max(
    30,
    contentSettings.minimum_gap_seconds ?? globalSettings.minimum_gap_seconds
  );
  const effectiveMaximumBreaks = Math.max(
    0,
    contentSettings.maximum_breaks ?? globalSettings.maximum_breaks
  );
  const effectiveMaxAdsPerBreak = Math.max(
    1,
    contentSettings.maximum_ads_per_break ?? globalSettings.maximum_ads_per_break
  );
  const effectiveMaxAdDurationSeconds = Math.max(
    10,
    contentSettings.maximum_ad_duration_seconds ?? globalSettings.maximum_ad_duration_seconds
  );

  const disabledByGlobalContent = globalSettings.disabled_content_ids.includes(contentId);
  const disabledByGlobalCategory = contentGenres.some((g) =>
    globalSettings.disabled_content_categories.some((d) => d.toLowerCase() === g.toLowerCase())
  );
  const adsDisabled =
    !globalSettings.enabled || contentSettings.ads_disabled || disabledByGlobalContent || disabledByGlobalCategory;

  const placementMode = contentSettings.placement_mode;

  // 1. Convert manual custom breaks into ResolvedAdBreakSlots (never mutate originals)
  const sortedCustom = [...customBreaks].sort((a, b) => a.timestamp_seconds - b.timestamp_seconds);
  const customSlots: ResolvedAdBreakSlot[] = sortedCustom.map((b) => ({
    id: b.id,
    content_id: contentId,
    timestamp_seconds: b.timestamp_seconds,
    timecode: formatSecondsToHms(b.timestamp_seconds),
    placement_type: b.placement_type,
    break_source: 'custom',
    maximum_ads: b.maximum_ads,
    maximum_duration_seconds: b.maximum_duration_seconds,
    enabled: b.enabled,
    priority: b.priority,
    allowed_categories: [...b.allowed_categories],
    allowed_formats: [...b.allowed_formats],
    visual_status: b.enabled ? 'CUSTOM' : 'DISABLED',
    label: b.label,
  }));

  // 2. Generate automatic candidates when mode is 'automatic' or 'hybrid' and automatic_ads_enabled
  const automaticCandidates: ResolvedAdBreakSlot[] = [];
  const shouldGenerateAuto =
    !adsDisabled &&
    (placementMode === 'automatic' || placementMode === 'hybrid') &&
    contentSettings.automatic_ads_enabled;

  if (shouldGenerateAuto && durationSeconds > 0) {
    // Optional automatic pre-roll
    if (globalSettings.allow_pre_roll && contentSettings.allow_pre_roll) {
      automaticCandidates.push({
        id: `auto_${contentId}_preroll`,
        content_id: contentId,
        timestamp_seconds: 0,
        timecode: '00:00:00',
        placement_type: 'pre_roll',
        break_source: 'automatic',
        maximum_ads: 1,
        maximum_duration_seconds: Math.min(30, effectiveMaxAdDurationSeconds),
        enabled: true,
        priority: 50,
        allowed_categories: [...globalSettings.allowed_categories],
        allowed_formats: ['direct_sponsor', 'video_mp4', 'vast_tag'],
        visual_status: 'AUTO',
        label: 'Auto Pre-Roll',
      });
    }

    // Short content rule (STEP 08): Do not auto-insert a 10-minute mid-roll into videos shorter than first_break_seconds
    const effectiveEndCutoff = durationSeconds - Math.min(endBufferSeconds, Math.max(10, Math.floor(durationSeconds * 0.05)));
    if (durationSeconds >= effectiveFirstBreakSeconds + 30) {
      let cursor = effectiveFirstBreakSeconds;
      let idx = 1;
      while (cursor <= effectiveEndCutoff && cursor < durationSeconds) {
        automaticCandidates.push({
          id: `auto_${contentId}_mid_${cursor}`,
          content_id: contentId,
          timestamp_seconds: cursor,
          timecode: formatSecondsToHms(cursor),
          placement_type: 'mid_roll',
          break_source: 'automatic',
          maximum_ads: effectiveMaxAdsPerBreak,
          maximum_duration_seconds: effectiveMaxAdDurationSeconds,
          enabled: true,
          priority: 50,
          allowed_categories: [...globalSettings.allowed_categories],
          allowed_formats: ['direct_sponsor', 'video_mp4', 'vast_tag'],
          visual_status: 'AUTO',
          label: `Auto Mid-Roll #${idx}`,
        });
        cursor += effectiveIntervalSeconds;
        idx += 1;
      }
    }

    // Optional automatic post-roll
    if (globalSettings.allow_post_roll && contentSettings.allow_post_roll) {
      automaticCandidates.push({
        id: `auto_${contentId}_postroll`,
        content_id: contentId,
        timestamp_seconds: durationSeconds,
        timecode: formatSecondsToHms(durationSeconds),
        placement_type: 'post_roll',
        break_source: 'automatic',
        maximum_ads: 1,
        maximum_duration_seconds: Math.min(30, effectiveMaxAdDurationSeconds),
        enabled: true,
        priority: 40,
        allowed_categories: [...globalSettings.allowed_categories],
        allowed_formats: ['direct_sponsor', 'video_mp4', 'vast_tag'],
        visual_status: 'AUTO',
        label: 'Auto Post-Roll',
      });
    }
  }

  // 3. Merge according to mode & resolve conflicts without modifying original custom breaks
  const activeCustomSlots =
    !adsDisabled && (placementMode === 'custom' || placementMode === 'hybrid') && contentSettings.custom_ads_enabled
      ? customSlots
      : [];

  const resolvedAuto: ResolvedAdBreakSlot[] = automaticCandidates.map((autoSlot) => ({ ...autoSlot }));
  const resolvedCustom: ResolvedAdBreakSlot[] = activeCustomSlots.map((cSlot) => ({ ...cSlot }));

  if (placementMode === 'hybrid') {
    const customFirst = contentSettings.conflict_priority !== 'auto_first';

    for (const autoSlot of resolvedAuto) {
      for (const cSlot of resolvedCustom) {
        if (!cSlot.enabled) continue;

        const sameEdgeSlot =
          (autoSlot.placement_type === 'pre_roll' && cSlot.placement_type === 'pre_roll') ||
          (autoSlot.placement_type === 'post_roll' && cSlot.placement_type === 'post_roll');

        const midRollConflict =
          autoSlot.placement_type === 'mid_roll' &&
          cSlot.placement_type === 'mid_roll' &&
          Math.abs(autoSlot.timestamp_seconds - cSlot.timestamp_seconds) < effectiveMinimumGapSeconds;

        if (sameEdgeSlot || midRollConflict) {
          const gapSec = Math.abs(autoSlot.timestamp_seconds - cSlot.timestamp_seconds);
          if (customFirst) {
            autoSlot.visual_status = 'CONFLICT';
            autoSlot.enabled = false;
            autoSlot.conflicting_with_id = cSlot.id;
            autoSlot.conflict_reason = sameEdgeSlot
              ? `Suppressed by custom ${cSlot.placement_type.replace('_', '-')} break.`
              : `Within ${gapSec}s of custom break at ${cSlot.timecode} (min gap ${effectiveMinimumGapSeconds}s). Custom priority applied.`;
          } else {
            cSlot.visual_status = 'CONFLICT';
            cSlot.conflicting_with_id = autoSlot.id;
            cSlot.conflict_reason = `Conflicts with automatic candidate at ${autoSlot.timecode} (Auto priority applied).`;
          }
        }
      }
    }
  }

  // Filter out pre/post roll if globally or content-disabled
  const allTimeline = [...resolvedAuto, ...resolvedCustom].sort((a, b) => {
    if (a.timestamp_seconds !== b.timestamp_seconds) return a.timestamp_seconds - b.timestamp_seconds;
    // Custom comes first if equal
    return a.break_source === 'custom' ? -1 : 1;
  });

  // 4. Build final executable schedule applying maximum_breaks & max hourly ad duration cap
  const maxDurationForContent =
    globalSettings.maximum_total_ad_duration_per_hour_seconds > 0
      ? Math.max(
          effectiveMaxAdDurationSeconds,
          Math.floor((durationSeconds / 3600) * globalSettings.maximum_total_ad_duration_per_hour_seconds)
        )
      : Number.POSITIVE_INFINITY;

  const finalSchedule: ResolvedAdBreakSlot[] = [];
  let accumulatedAdDuration = 0;
  let midRollCount = 0;

  if (!adsDisabled) {
    for (const slot of allTimeline) {
      if (!slot.enabled || slot.visual_status === 'CONFLICT' || slot.visual_status === 'DISABLED') continue;
      if (slot.placement_type === 'pre_roll' && (!globalSettings.allow_pre_roll || !contentSettings.allow_pre_roll)) {
        continue;
      }
      if (slot.placement_type === 'post_roll' && (!globalSettings.allow_post_roll || !contentSettings.allow_post_roll)) {
        continue;
      }

      if (slot.placement_type === 'mid_roll') {
        if (midRollCount >= effectiveMaximumBreaks) {
          slot.visual_status = 'CONFLICT';
          slot.conflict_reason = `Exceeds maximum ${effectiveMaximumBreaks} mid-roll breaks configured for this video.`;
          continue;
        }
      }

      if (accumulatedAdDuration + slot.maximum_duration_seconds > maxDurationForContent && slot.placement_type === 'mid_roll') {
        slot.visual_status = 'CONFLICT';
        slot.conflict_reason = `Exceeds hourly total ad duration cap (${globalSettings.maximum_total_ad_duration_per_hour_seconds}s/hr).`;
        continue;
      }

      // Guard against consecutive mid-roll spacing even across mixed sources
      if (slot.placement_type === 'mid_roll') {
        const lastMid = [...finalSchedule].reverse().find((s) => s.placement_type === 'mid_roll');
        if (lastMid && slot.timestamp_seconds - lastMid.timestamp_seconds < effectiveMinimumGapSeconds) {
          slot.visual_status = 'CONFLICT';
          slot.conflict_reason = `Too close to previous break at ${lastMid.timecode} (min gap ${effectiveMinimumGapSeconds}s).`;
          continue;
        }
        midRollCount += 1;
      }

      accumulatedAdDuration += slot.maximum_duration_seconds;
      finalSchedule.push(slot);
    }
  }

  return {
    contentId,
    durationSeconds,
    placementMode,
    adsDisabled,
    effectiveIntervalSeconds,
    effectiveFirstBreakSeconds,
    effectiveMinimumGapSeconds,
    effectiveMaximumBreaks,
    effectiveMaxAdsPerBreak,
    effectiveMaxAdDurationSeconds,
    automaticCandidates: resolvedAuto,
    customSlots: resolvedCustom,
    timelineSlots: allTimeline,
    finalSchedule,
    summary: {
      automaticCount: finalSchedule.filter((s) => s.break_source === 'automatic').length,
      customCount: finalSchedule.filter((s) => s.break_source === 'custom').length,
      conflictCount: allTimeline.filter((s) => s.visual_status === 'CONFLICT').length,
      disabledCount: allTimeline.filter((s) => s.visual_status === 'DISABLED').length,
      finalEnabledCount: finalSchedule.length,
    },
  };
}
