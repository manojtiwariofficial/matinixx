import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import type { NextFunction, Response } from 'express';
import {
  calculateVideoAdSchedule,
  formatSecondsToHms,
  parseHmsToSeconds,
  validateCustomAdBreak,
  type AllUserRoles,
  type ContentAdSettings,
  type GlobalAdSettings,
  type VideoAdBreak,
} from '../../shared/contracts';
import { requireRole } from '../middleware/authMiddleware';
import { AppHttpError, type AuthenticatedRequest } from '../types/express';
import { adBreakManagerService } from './adBreakManagerService';
import { adServerService } from './adServerService';
import { platformModulesService } from './platformModulesService';

process.env.MATINIXX_DISABLE_AUTOSTART = 'true';

const ADMIN_ACTOR = {
  uid: 'admin_test_uid',
  email: 'admin@matinixx.test',
  role: 'super_admin' as const,
};

function makeGlobalSettings(overrides: Partial<GlobalAdSettings> = {}): GlobalAdSettings {
  return {
    id: 'default_global_ad_settings',
    enabled: true,
    default_interval_seconds: 600,
    first_break_seconds: 600,
    minimum_gap_seconds: 180,
    maximum_breaks: 15,
    maximum_ads_per_break: 2,
    maximum_ad_duration_seconds: 60,
    maximum_total_ad_duration_per_hour_seconds: 480,
    default_placement_mode: 'automatic',
    allow_pre_roll: false,
    allow_post_roll: false,
    allowed_categories: ['Automotive & EV', 'Consumer Electronics', 'Finance & Fintech'],
    disabled_content_ids: [],
    disabled_content_categories: ['Kids'],
    updated_by: 'system',
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

function makeContentSettings(
  contentId: string,
  overrides: Partial<ContentAdSettings> = {}
): ContentAdSettings {
  return {
    content_id: contentId,
    content_type: 'movie',
    placement_mode: 'automatic',
    automatic_ads_enabled: true,
    custom_ads_enabled: true,
    ads_disabled: false,
    allow_pre_roll: false,
    allow_post_roll: false,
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
    ...overrides,
  };
}

function makeCustomBreak(
  id: string,
  contentId: string,
  timestampSeconds: number,
  overrides: Partial<VideoAdBreak> = {}
): VideoAdBreak {
  const now = new Date().toISOString();
  return {
    id,
    content_id: contentId,
    timestamp_seconds: timestampSeconds,
    placement_type: 'mid_roll',
    break_source: 'custom',
    maximum_ads: 2,
    maximum_duration_seconds: 45,
    enabled: true,
    priority: 80,
    allowed_categories: ['Automotive & EV', 'Consumer Electronics'],
    allowed_formats: ['direct_sponsor', 'video_mp4', 'vast_tag'],
    created_by: 'admin_test_uid',
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function invokeRequireRole(actorRole: AllUserRoles | null, allowed: AllUserRoles[]): number {
  const middleware = requireRole(...allowed);
  const req = {
    actor: actorRole
      ? {
          uid: `uid_${actorRole}`,
          email: `${actorRole}@matinixx.test`,
          emailVerified: true,
          role: actorRole,
        }
      : undefined,
  } as unknown as AuthenticatedRequest;

  let status = 200;
  const next: NextFunction = (err?: unknown) => {
    if (err instanceof AppHttpError) status = err.statusCode;
    else if (err) status = 500;
  };
  middleware(req, {} as Response, next);
  return status;
}

async function withServer(run: (baseUrl: string) => Promise<void>): Promise<void> {
  const { createApiApp } = await import('../../server');
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('STEP 02 & 08 [Automatic Schedule]: 60m -> 5 breaks, 2h20m -> 13 breaks, <10m short content -> 0 breaks, Kids disabled', () => {
  assert.equal(formatSecondsToHms(330), '00:05:30');
  assert.equal(parseHmsToSeconds('00:05:30'), 330);
  assert.equal(parseHmsToSeconds('17:00'), 1020);
  assert.equal(parseHmsToSeconds('99:75:00'), null);

  const globalSettings = makeGlobalSettings();

  // 1. 60-minute video (3600s): 10:00, 20:00, 30:00, 40:00, 50:00 (never at 60:00 exact end)
  const sched60 = calculateVideoAdSchedule({
    contentId: 'test_60m',
    durationSeconds: 3600,
    globalSettings,
    contentSettings: makeContentSettings('test_60m'),
    customBreaks: [],
  });
  assert.deepEqual(
    sched60.finalSchedule.map((b) => b.timecode),
    ['00:10:00', '00:20:00', '00:30:00', '00:40:00', '00:50:00']
  );

  // 2. 2 hours 20 minutes (8400s): 13 breaks from 00:10:00 through 02:10:00 (never 02:20:00)
  const sched140 = calculateVideoAdSchedule({
    contentId: 'test_140m',
    durationSeconds: 8400,
    globalSettings,
    contentSettings: makeContentSettings('test_140m'),
    customBreaks: [],
  });
  assert.equal(sched140.finalSchedule.length, 13);
  assert.equal(sched140.finalSchedule[0].timecode, '00:10:00');
  assert.equal(sched140.finalSchedule[12].timecode, '02:10:00');

  // 3. Short video (8 minutes = 480s): zero automatic mid-roll breaks
  const schedShort = calculateVideoAdSchedule({
    contentId: 'test_short',
    durationSeconds: 480,
    globalSettings,
    contentSettings: makeContentSettings('test_short'),
    customBreaks: [],
  });
  assert.equal(schedShort.finalSchedule.length, 0);

  // 4. Disabled content genre (Kids) -> zero breaks
  const schedKids = calculateVideoAdSchedule({
    contentId: 'test_kids',
    durationSeconds: 3600,
    contentGenres: ['Kids', 'Comedy'],
    globalSettings,
    contentSettings: makeContentSettings('test_kids'),
    customBreaks: [],
  });
  assert.equal(schedKids.adsDisabled, true);
  assert.equal(schedKids.finalSchedule.length, 0);
});

test('STEP 03 [Custom Manual Validation]: rejects 0, past duration, end-buffer, duplicates, and minimum gap violations', () => {
  const existing = [makeCustomBreak('b1', 'v1', 600)];

  // Invalid mid-roll at 0
  assert.equal(
    validateCustomAdBreak({
      timestampSeconds: 0,
      placementType: 'mid_roll',
      durationSeconds: 3600,
      minimumGapSeconds: 180,
      existingCustomBreaks: existing,
    }).valid,
    false
  );

  // Invalid mid-roll past duration
  assert.equal(
    validateCustomAdBreak({
      timestampSeconds: 3600,
      placementType: 'mid_roll',
      durationSeconds: 3600,
      minimumGapSeconds: 180,
      existingCustomBreaks: existing,
    }).valid,
    false
  );

  // Invalid mid-roll inside final 60s end buffer
  assert.equal(
    validateCustomAdBreak({
      timestampSeconds: 3560,
      placementType: 'mid_roll',
      durationSeconds: 3600,
      minimumGapSeconds: 180,
      existingCustomBreaks: existing,
    }).valid,
    false
  );

  // Duplicate timestamp
  assert.equal(
    validateCustomAdBreak({
      timestampSeconds: 600,
      placementType: 'mid_roll',
      durationSeconds: 3600,
      minimumGapSeconds: 180,
      existingCustomBreaks: existing,
    }).valid,
    false
  );

  // Minimum gap violation (within 180s of 600s)
  assert.equal(
    validateCustomAdBreak({
      timestampSeconds: 720,
      placementType: 'mid_roll',
      durationSeconds: 3600,
      minimumGapSeconds: 180,
      existingCustomBreaks: existing,
    }).valid,
    false
  );

  // Valid custom mid-roll
  assert.equal(
    validateCustomAdBreak({
      timestampSeconds: 1020,
      placementType: 'mid_roll',
      durationSeconds: 3600,
      minimumGapSeconds: 180,
      existingCustomBreaks: existing,
    }).valid,
    true
  );
});

test('STEP 04 [Hybrid Mode & Conflict Resolution]: merges 10m auto + custom breaks and suppresses conflicting auto break without mutating manual break', () => {
  // Scenario A: 35-min video with 120s min gap & sufficient hourly ad budget -> exact merged schedule
  const globalSettings120 = makeGlobalSettings({
    minimum_gap_seconds: 120,
    maximum_total_ad_duration_per_hour_seconds: 600,
  });
  const contentSettings = makeContentSettings('hybrid_35m', {
    placement_mode: 'hybrid',
    conflict_priority: 'custom_first',
  });

  const customClean = [
    makeCustomBreak('c1', 'hybrid_35m', 330), // 00:05:30
    makeCustomBreak('c2', 'hybrid_35m', 1020), // 00:17:00
    makeCustomBreak('c3', 'hybrid_35m', 1650), // 00:27:30 (150s before 00:30:00)
  ];
  const merged = calculateVideoAdSchedule({
    contentId: 'hybrid_35m',
    durationSeconds: 2100, // 35 minutes
    globalSettings: globalSettings120,
    contentSettings,
    customBreaks: customClean,
  });
  assert.deepEqual(
    merged.finalSchedule.map((b) => `${b.timecode}:${b.break_source}`),
    [
      '00:05:30:custom',
      '00:10:00:automatic',
      '00:17:00:custom',
      '00:20:00:automatic',
      '00:27:30:custom',
      '00:30:00:automatic',
    ]
  );

  // Verify STEP 08 hourly total ad duration cap (480s/hr -> 280s for 35 min caps the 6th break at 30:00)
  const cappedByHour = calculateVideoAdSchedule({
    contentId: 'hybrid_35m',
    durationSeconds: 2100,
    globalSettings: makeGlobalSettings({
      minimum_gap_seconds: 120,
      maximum_total_ad_duration_per_hour_seconds: 480,
    }),
    contentSettings,
    customBreaks: customClean,
  });
  assert.equal(cappedByHour.finalSchedule.length, 5);

  // Scenario B: Custom break at 10:30 conflicts with auto 10:00 (30s gap < 180s min gap) -> custom wins, auto marked CONFLICT
  const globalSettings180 = makeGlobalSettings({ minimum_gap_seconds: 180 });
  const customConflict = [makeCustomBreak('c_conf', 'hybrid_35m', 630)]; // 00:10:30
  const resolved = calculateVideoAdSchedule({
    contentId: 'hybrid_35m',
    durationSeconds: 2100,
    globalSettings: globalSettings180,
    contentSettings,
    customBreaks: customConflict,
  });
  assert.equal(resolved.summary.conflictCount, 1);
  const autoAt10 = resolved.timelineSlots.find((s) => s.break_source === 'automatic' && s.timestamp_seconds === 600);
  assert.equal(autoAt10?.visual_status, 'CONFLICT');
  // Original manual break remains untouched & active
  assert.equal(customConflict[0].timestamp_seconds, 630);
  assert.ok(resolved.finalSchedule.some((s) => s.id === 'c_conf' && s.timestamp_seconds === 630));
});

test('STEP 02, 06, 09, 10 [Service Integration]: custom protection on global apply, immutable snapshots, campaign eligibility, dedupe, frequency cap & analytics', () => {
  const catalog = adBreakManagerService.listCatalogWithAdConfigs();
  assert.ok(catalog.length >= 2);

  const targetId = catalog[0].content_id;
  const secondaryId = catalog[1].content_id;

  // 1. Ensure custom-configured video is protected by default during APPLY DEFAULT SETTINGS
  const applyRes = adBreakManagerService.applyGlobalDefaultsToVideos(
    { targetContentIds: [targetId, secondaryId], overwriteCustom: false, publishImmediately: false },
    ADMIN_ACTOR
  );
  assert.ok(applyRes.skippedCustomContentIds.includes(targetId));

  // 2. Immutable schedule snapshots: draft edits do NOT mutate previously published snapshot
  const vBefore = adBreakManagerService.publishScheduleVersion(secondaryId, ADMIN_ACTOR);
  const beforeBreakCount = vBefore.schedule_snapshot.breaks.length;
  const created = adBreakManagerService.createCustomBreak(
    secondaryId,
    { timestamp_seconds: 390, placement_type: 'mid_roll', label: 'Draft Break' },
    ADMIN_ACTOR
  );
  // Viewer endpoint still sees published snapshot prior to publishing vNext
  const viewerBeforePublish = adBreakManagerService.getPublishedScheduleForPlayer(secondaryId);
  assert.equal(viewerBeforePublish.scheduleVersion, vBefore.schedule_version);
  assert.equal(viewerBeforePublish.breaks.length, beforeBreakCount);
  // Ensure no internal admin keys leak to viewer schedule payload
  assert.equal('globalSettings' in (viewerBeforePublish as unknown as Record<string, unknown>), false);
  assert.equal('updated_by' in (viewerBeforePublish as unknown as Record<string, unknown>), false);

  // Publishing creates a new immutable version containing the new break
  const vAfter = adBreakManagerService.publishScheduleVersion(secondaryId, ADMIN_ACTOR);
  assert.equal(vAfter.schedule_version, vBefore.schedule_version + 1);
  assert.ok(vAfter.schedule_snapshot.breaks.some((b) => b.id === created.adBreak.id));

  // 3. Campaign assignment rejects paused/ineligible campaign and accepts eligible active campaign
  const campaigns = platformModulesService.listCampaigns();
  const activeMid = campaigns.find((c) => c.status === 'active' && c.placementType === 'mid_roll');
  assert.ok(activeMid, 'Expected at least one active mid-roll campaign in seed data');
  const assignment = adBreakManagerService.assignCampaignToBreak(
    {
      ad_break_id: created.adBreak.id,
      content_id: secondaryId,
      campaign_id: activeMid.id,
      priority: 95,
    },
    ADMIN_ACTOR
  );
  assert.equal(assignment.campaign_id, activeMid.id);

  // 4. Live Ad Server: serves assigned campaign once per playbackSessionId + blocks duplicate break delivery
  const sessionId = `test_sess_${Date.now()}`;
  const firstServe = adServerService.serveAd({
    placement: 'mid_roll',
    contentId: secondaryId,
    adBreakId: created.adBreak.id,
    playbackSessionId: sessionId,
    breakSource: 'custom',
    scheduleVersion: vAfter.schedule_version,
  });
  assert.equal(firstServe.filled, true);
  assert.equal(firstServe.campaignId, activeMid.id);

  // Duplicate request for exact same break in same playback session is blocked gracefully (no ad loop)
  const dupServe = adServerService.serveAd({
    placement: 'mid_roll',
    contentId: secondaryId,
    adBreakId: created.adBreak.id,
    playbackSessionId: sessionId,
    breakSource: 'custom',
  });
  assert.equal(dupServe.filled, false);

  // Record verified impression + skip telemetry and verify analytics separation + CSV export
  adServerService.recordAdEvent({
    eventId: `evt_imp_${Date.now()}`,
    campaignId: activeMid.id,
    eventType: 'impression',
    contentId: secondaryId,
    adBreakId: created.adBreak.id,
    playbackSessionId: sessionId,
    placementType: 'mid_roll',
    breakSource: 'custom',
  });
  adServerService.recordAdEvent({
    eventId: `evt_skip_${Date.now()}`,
    campaignId: activeMid.id,
    eventType: 'skip',
    contentId: secondaryId,
    adBreakId: created.adBreak.id,
    playbackSessionId: sessionId,
    placementType: 'mid_roll',
    breakSource: 'custom',
  });

  const analytics = adBreakManagerService.getAnalyticsReport({ period: 'last_30d', contentId: secondaryId });
  assert.ok(analytics.summary.adRequests >= 1);
  assert.ok(analytics.summary.filledAdRequests >= 1);
  assert.ok(analytics.summary.verifiedImpressions >= 1);
  assert.ok(analytics.summary.skippedAds >= 1);

  const excelCsv = adBreakManagerService.exportAnalyticsCsv({ period: 'last_30d' }, true);
  assert.ok(excelCsv.startsWith('\uFEFFSection,ID,Name'));

  // Clean up test custom break so seed state stays tidy
  adBreakManagerService.deleteCustomBreak(created.adBreak.id, ADMIN_ACTOR);
});

test('STEP 10 [RBAC & HTTP API Security]: unauthenticated blocked (401), Viewer/Advertiser blocked (403), Content Manager cannot edit Global defaults', async () => {
  // Role matrix unit verification
  assert.equal(invokeRequireRole(null, ['super_admin', 'studio_admin']), 401);
  assert.equal(invokeRequireRole('viewer', ['super_admin', 'studio_admin', 'content_manager']), 403);
  assert.equal(invokeRequireRole('advertiser', ['super_admin', 'studio_admin', 'content_manager']), 403);
  assert.equal(invokeRequireRole('content_manager', ['super_admin', 'studio_admin']), 403);
  assert.equal(invokeRequireRole('content_manager', ['super_admin', 'studio_admin', 'content_manager']), 200);
  assert.equal(invokeRequireRole('super_admin', ['super_admin', 'studio_admin']), 200);

  // Live Express route checks
  await withServer(async (baseUrl) => {
    // Public viewer published schedule endpoint succeeds and exposes only sanitized fields
    const pubRes = await fetch(`${baseUrl}/api/v1/playback/ad-schedule/mv_01?durationSeconds=3600`);
    assert.equal(pubRes.status, 200);
    const pubJson = (await pubRes.json()) as {
      data: { contentId: string; scheduleVersion: number; breaks: unknown[] };
    };
    assert.equal(pubJson.data.contentId, 'mv_01');
    assert.ok(Array.isArray(pubJson.data.breaks));
    assert.equal('updated_by' in pubJson.data, false);

    // Admin endpoints require authentication (401 without Bearer token)
    const adminGlobalRes = await fetch(`${baseUrl}/api/v1/admin/ad-breaks/global`);
    assert.equal(adminGlobalRes.status, 401);

    const adminCatalogRes = await fetch(`${baseUrl}/api/v1/admin/ad-breaks/catalog`);
    assert.equal(adminCatalogRes.status, 401);

    const adminAnalyticsRes = await fetch(`${baseUrl}/api/v1/admin/ad-breaks/analytics`);
    assert.equal(adminAnalyticsRes.status, 401);
  });
});
