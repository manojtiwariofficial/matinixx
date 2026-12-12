import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import {
  AVOD_SCENARIO_PRESETS,
  calculateAvodFinancialProjection,
  calculateMidRollBreakTimestamps,
  calculatePartnerEquityAndDividend,
} from '../../shared/contracts';
import { adServerService } from './adServerService';
import { platformModulesService } from './platformModulesService';

process.env.MATINIXX_DISABLE_AUTOSTART = 'true';

test('AVOD Financial Projection matches exact MATINIXX Blueprint Base Scenario numbers', () => {
  const out = calculateAvodFinancialProjection(AVOD_SCENARIO_PRESETS.base);
  assert.equal(out.totalWatchHours, 320_000);
  assert.equal(out.videoAdRequests, 960_000);
  assert.equal(out.paidVideoImpressions, 576_000);
  assert.equal(out.videoAdRevenueInr, 34_560);
  assert.equal(out.bannerAdRequests, 960_000);
  assert.equal(out.paidBannerImpressions, 480_000);
  assert.equal(out.bannerAdRevenueInr, 9_600);
  assert.equal(out.directSponsorshipRevenueInr, 120_000);
  assert.equal(out.totalGrossRevenueInr, 164_160);
  assert.equal(out.monthlyOperatingExpensesInr, 610_000);
  assert.equal(out.estimatedOperatingResultInr, -445_840);
  assert.equal(out.isProfitable, false);
  assert.equal(out.breakEvenTargetWith15BufferInr, 701_500);
  assert.equal(out.estimatedStreamingCdnCostInr, 288_000);

  // Reward pool must hard-cap at 25% even if caller supplies 40%
  const capped = calculateAvodFinancialProjection({
    ...AVOD_SCENARIO_PRESETS.base,
    rewardPoolPercent: 40,
  });
  assert.equal(capped.cappedRewardPoolPercent, 25);
});

test('Mid-Roll Break Scheduler follows blueprint content-length ad load policy', () => {
  // 15 minute short: 0 mid-rolls
  assert.deepEqual(calculateMidRollBreakTimestamps(15 * 60), []);
  // 40 minute episode: 1 mid-roll at 50%
  assert.deepEqual(calculateMidRollBreakTimestamps(40 * 60), [1200]);
  // 90 minute film: 2 mid-rolls
  assert.equal(calculateMidRollBreakTimestamps(90 * 60).length, 2);
  // 120 minute feature movie: 3 mid-rolls
  assert.equal(calculateMidRollBreakTimestamps(120 * 60).length, 3);
});

test('Strategic Partner Equity & Illustrative Dividend Calculator matches exact blueprint worked example', () => {
  // ₹4 Cr Pre-money + ₹20L total contribution split 50/50 => ₹10L Ad Services + ₹10L Equity
  // Equity % = 10,00,000 / 4,10,00,000 * 100 = 2.44%
  // Illustrative Dividend on ₹20,00,000 pool = ₹48,800
  const result = calculatePartnerEquityAndDividend({
    preMoneyValuationInr: 40_000_000,
    totalContributionInr: 2_000_000,
    adServicesSharePercent: 50,
    illustrativeAnnualDividendPoolInr: 2_000_000,
  });
  assert.equal(result.adServicesContributionInr, 1_000_000);
  assert.equal(result.equitySubscriptionInr, 1_000_000);
  assert.equal(result.postMoneyValuationInr, 41_000_000);
  assert.equal(result.partnerEquityPercent, 2.44);
  assert.equal(result.illustrativeAnnualDividendInr, 48_800);
  assert.equal(result.recommendedTier, 'strategic_partner');
  assert.equal(result.tierInternalReserveCapPercent, 7);
});

test('Ad Server separates Requests from Paid Impressions, prevents double-counting, and enforces impressionLimit', async () => {
  const advertisers = platformModulesService.listAdvertisers();
  const { campaign } = await platformModulesService.createCampaign({
    advertiserId: advertisers[0].id,
    name: 'Test Cap Banner Campaign',
    placementType: 'banner',
    adSource: 'direct',
    budgetPaise: 1_000_000,
    cpmPaise: 2_000,
    impressionLimit: 2,
    startDate: '2026-01-01',
    endDate: '2027-12-31',
    targetLanguages: ['Hindi'],
    targetGenres: ['Action'],
    targetRegions: ['IN'],
    targetContentIds: ['test_only_cap_movie'],
    autoActivate: true,
    actorUid: 'test_admin',
  });

  // Requesting an ad increments adRequestsCount ONLY (paid impressions stays 0)
  const decision = adServerService.serveAd({
    placement: 'banner',
    contentId: 'test_only_cap_movie',
  });
  assert.equal(decision.filled, true);
  assert.equal(decision.campaignId, campaign.id);
  const afterRequest = platformModulesService.getCampaignById(campaign.id)!;
  assert.equal(afterRequest.adRequestsCount, 1);
  assert.equal(afterRequest.impressionsDelivered, 0);

  // First impression increments impressionsDelivered to 1
  const imp1 = adServerService.recordAdEvent({
    eventId: 'evt_unique_1',
    campaignId: campaign.id,
    eventType: 'impression',
  });
  assert.equal(imp1.duplicate, false);
  assert.equal(imp1.campaign.impressionsDelivered, 1);

  // Duplicate eventId MUST NOT double-count!
  const dup = adServerService.recordAdEvent({
    eventId: 'evt_unique_1',
    campaignId: campaign.id,
    eventType: 'impression',
  });
  assert.equal(dup.duplicate, true);
  assert.equal(dup.campaign.impressionsDelivered, 1);

  // Second unique impression hits impressionLimit=2 and auto-completes campaign
  const imp2 = adServerService.recordAdEvent({
    eventId: 'evt_unique_2',
    campaignId: campaign.id,
    eventType: 'impression',
  });
  assert.equal(imp2.campaign.impressionsDelivered, 2);
  assert.equal(imp2.campaign.status, 'completed');

  // Seeded Operating Expenses match exact ₹6,10,000/month blueprint base
  const expenses = platformModulesService.listOperatingExpenses();
  const totalBudgetPaise = expenses.reduce((sum, e) => sum + e.monthlyBudgetPaise, 0);
  assert.equal(expenses.length, 7);
  assert.equal(totalBudgetPaise, 61_000_000);
});

test('HTTP API: Public Ad Serve & Event routes work, and Admin Ad/Expense/Dividend routes enforce 401 RBAC', async () => {
  const { createApiApp } = await import('../../server');
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Public Pre-Roll Ad Serve returns filled sample ad + midRollTimestampsSeconds for 2hr movie
    const serveRes = await fetch(`${baseUrl}/api/v1/ads/serve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ placement: 'pre_roll', durationSeconds: 7200 }),
    });
    assert.equal(serveRes.status, 200);
    const serveJson = (await serveRes.json()) as {
      success: boolean;
      data: { filled: boolean; campaignId?: string; midRollTimestampsSeconds: number[] };
    };
    assert.equal(serveJson.success, true);
    assert.equal(serveJson.data.filled, true);
    assert.ok(serveJson.data.campaignId);
    assert.equal(serveJson.data.midRollTimestampsSeconds.length, 3);

    // 2. Public Ad Event Telemetry accepts impression idempotently
    const evtRes = await fetch(`${baseUrl}/api/v1/ads/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'http_test_evt_001',
        campaignId: serveJson.data.campaignId,
        eventType: 'impression',
      }),
    });
    assert.equal(evtRes.status, 200);

    // 3. Unauthenticated access to Admin Ad Summary, Operating Expenses, and Dividends MUST return 401
    for (const path of ['/api/v1/admin/ads/summary', '/api/v1/admin/expenses', '/api/v1/admin/dividends']) {
      const r = await fetch(`${baseUrl}${path}`);
      assert.equal(r.status, 401, `Expected 401 on unauthenticated ${path}`);
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
