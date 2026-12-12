/**
 * Pure, Deterministic MATINIXX Business, Advertising, P&L, Mid-Roll & Equity Calculators
 *
 * Implements the exact formulas from the finalized MATINIXX Business, Advertising,
 * Strategic Ad Partner Equity, and Watch & Earn Blueprint.
 * Zero side effects — shared between backend APIs, interactive UI dashboards, and node:test suites.
 */

export type FinancialScenarioKey = 'conservative' | 'base' | 'optimistic';

export interface AvodFinancialInputs {
  registeredUsers: number;
  monthlyActiveUsers: number;
  avgViewingHoursPerUser: number;
  videoAdsPerHour: number;
  videoFillRatePercent: number;
  videoEcpmInr: number;
  bannerSessionsPerMau: number;
  bannerOpportunitiesPerSession: number;
  bannerFillRatePercent: number;
  bannerEcpmInr: number;
  directSponsorsPerMonth: number;
  avgDirectCampaignPriceInr: number;
  monthlyOperatingExpensesInr: number;
  rewardPoolPercent: number; // Strictly capped <= 25%
  streamingCostPerHourInr: number;
}

export interface AvodFinancialOutputs {
  totalWatchHours: number;
  totalWatchMinutes: number;
  videoAdRequests: number;
  paidVideoImpressions: number;
  videoAdRevenueInr: number;
  bannerAdRequests: number;
  paidBannerImpressions: number;
  bannerAdRevenueInr: number;
  directSponsorshipRevenueInr: number;
  totalGrossRevenueInr: number;
  monthlyOperatingExpensesInr: number;
  estimatedStreamingCdnCostInr: number;
  estimatedOperatingResultInr: number;
  annualGrossRevenueInr: number;
  annualOperatingExpensesInr: number;
  annualOperatingResultInr: number;
  breakEvenTargetWith15BufferInr: number;
  revenueGapToBreakEvenInr: number;
  cappedRewardPoolPercent: number;
  estimatedWatchEarnPoolInr: number;
  estimatedRewardRateInrPerMin: number;
  isProfitable: boolean;
}

export const AVOD_SCENARIO_PRESETS: Record<FinancialScenarioKey, AvodFinancialInputs> = {
  conservative: {
    registeredUsers: 100_000,
    monthlyActiveUsers: 30_000,
    avgViewingHoursPerUser: 6,
    videoAdsPerHour: 3,
    videoFillRatePercent: 50,
    videoEcpmInr: 45,
    bannerSessionsPerMau: 10,
    bannerOpportunitiesPerSession: 2,
    bannerFillRatePercent: 40,
    bannerEcpmInr: 15,
    directSponsorsPerMonth: 2,
    avgDirectCampaignPriceInr: 25_000,
    monthlyOperatingExpensesInr: 610_000,
    rewardPoolPercent: 10,
    streamingCostPerHourInr: 0.9,
  },
  base: {
    registeredUsers: 100_000,
    monthlyActiveUsers: 40_000,
    avgViewingHoursPerUser: 8,
    videoAdsPerHour: 3,
    videoFillRatePercent: 60,
    videoEcpmInr: 60,
    bannerSessionsPerMau: 12,
    bannerOpportunitiesPerSession: 2,
    bannerFillRatePercent: 50,
    bannerEcpmInr: 20,
    directSponsorsPerMonth: 3,
    avgDirectCampaignPriceInr: 40_000,
    monthlyOperatingExpensesInr: 610_000,
    rewardPoolPercent: 15,
    streamingCostPerHourInr: 0.9,
  },
  optimistic: {
    registeredUsers: 250_000,
    monthlyActiveUsers: 100_000,
    avgViewingHoursPerUser: 10,
    videoAdsPerHour: 3,
    videoFillRatePercent: 75,
    videoEcpmInr: 90,
    bannerSessionsPerMau: 15,
    bannerOpportunitiesPerSession: 2,
    bannerFillRatePercent: 65,
    bannerEcpmInr: 30,
    directSponsorsPerMonth: 8,
    avgDirectCampaignPriceInr: 50_000,
    monthlyOperatingExpensesInr: 750_000,
    rewardPoolPercent: 20,
    streamingCostPerHourInr: 0.85,
  },
};

function clampNonNegative(n: number): number {
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

export function calculateAvodFinancialProjection(inputs: AvodFinancialInputs): AvodFinancialOutputs {
  const mau = clampNonNegative(inputs.monthlyActiveUsers);
  const hoursPerUser = clampNonNegative(inputs.avgViewingHoursPerUser);
  const adsPerHour = clampNonNegative(inputs.videoAdsPerHour);
  const videoFill = Math.min(100, clampNonNegative(inputs.videoFillRatePercent)) / 100;
  const videoEcpm = clampNonNegative(inputs.videoEcpmInr);

  const bannerSessions = clampNonNegative(inputs.bannerSessionsPerMau);
  const bannerOpps = clampNonNegative(inputs.bannerOpportunitiesPerSession);
  const bannerFill = Math.min(100, clampNonNegative(inputs.bannerFillRatePercent)) / 100;
  const bannerEcpm = clampNonNegative(inputs.bannerEcpmInr);

  const sponsors = clampNonNegative(inputs.directSponsorsPerMonth);
  const avgSponsorPrice = clampNonNegative(inputs.avgDirectCampaignPriceInr);
  const monthlyExpenses = clampNonNegative(inputs.monthlyOperatingExpensesInr);
  const cappedRewardPct = Math.min(25, clampNonNegative(inputs.rewardPoolPercent));
  const streamingCostPerHour = clampNonNegative(inputs.streamingCostPerHourInr);

  const totalWatchHours = Math.round(mau * hoursPerUser);
  const totalWatchMinutes = totalWatchHours * 60;

  const videoAdRequests = Math.round(totalWatchHours * adsPerHour);
  const paidVideoImpressions = Math.round(videoAdRequests * videoFill);
  const videoAdRevenueInr = Math.round((paidVideoImpressions / 1000) * videoEcpm);

  const bannerAdRequests = Math.round(mau * bannerSessions * bannerOpps);
  const paidBannerImpressions = Math.round(bannerAdRequests * bannerFill);
  const bannerAdRevenueInr = Math.round((paidBannerImpressions / 1000) * bannerEcpm);

  const directSponsorshipRevenueInr = Math.round(sponsors * avgSponsorPrice);
  const totalGrossRevenueInr = videoAdRevenueInr + bannerAdRevenueInr + directSponsorshipRevenueInr;
  const estimatedStreamingCdnCostInr = Math.round(totalWatchHours * streamingCostPerHour);
  const estimatedOperatingResultInr = totalGrossRevenueInr - monthlyExpenses;

  const breakEvenTargetWith15BufferInr = Math.round(monthlyExpenses * 1.15);
  const revenueGapToBreakEvenInr = Math.max(0, breakEvenTargetWith15BufferInr - totalGrossRevenueInr);

  const estimatedWatchEarnPoolInr = Math.round(totalGrossRevenueInr * (cappedRewardPct / 100));
  const estimatedRewardRateInrPerMin =
    totalWatchMinutes > 0 ? Number((estimatedWatchEarnPoolInr / totalWatchMinutes).toFixed(6)) : 0;

  return {
    totalWatchHours,
    totalWatchMinutes,
    videoAdRequests,
    paidVideoImpressions,
    videoAdRevenueInr,
    bannerAdRequests,
    paidBannerImpressions,
    bannerAdRevenueInr,
    directSponsorshipRevenueInr,
    totalGrossRevenueInr,
    monthlyOperatingExpensesInr: monthlyExpenses,
    estimatedStreamingCdnCostInr,
    estimatedOperatingResultInr,
    annualGrossRevenueInr: totalGrossRevenueInr * 12,
    annualOperatingExpensesInr: monthlyExpenses * 12,
    annualOperatingResultInr: estimatedOperatingResultInr * 12,
    breakEvenTargetWith15BufferInr,
    revenueGapToBreakEvenInr,
    cappedRewardPoolPercent: cappedRewardPct,
    estimatedWatchEarnPoolInr,
    estimatedRewardRateInrPerMin,
    isProfitable: estimatedOperatingResultInr >= 0,
  };
}

/**
 * Exact MATINIXX Ad-Load Policy for Mid-Roll Break Timestamps:
 * - Short content (< 25 min, e.g., 10-20 min): 1 Pre-roll, 0 Mid-rolls
 * - Medium episode (25-60 min, e.g., 30-45 min): 1 Pre-roll + 1 Mid-roll (at 50%)
 * - Feature film (> 60 min, e.g., 2 hour movie): 1 Pre-roll + 2-3 Mid-rolls
 *   - 60-100 min: 2 Mid-rolls (35%, 70%)
 *   - > 100 min: 3 Mid-rolls (28%, 55%, 80%)
 */
export function calculateMidRollBreakTimestamps(durationSeconds: number): number[] {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return [];
  const minutes = durationSeconds / 60;
  if (minutes < 25) return [];
  if (minutes <= 60) {
    return [Math.round(durationSeconds * 0.5)];
  }
  if (minutes <= 100) {
    return [Math.round(durationSeconds * 0.35), Math.round(durationSeconds * 0.7)];
  }
  return [
    Math.round(durationSeconds * 0.28),
    Math.round(durationSeconds * 0.55),
    Math.round(durationSeconds * 0.8),
  ];
}

export interface PartnerEquitySimulatorInputs {
  preMoneyValuationInr: number;
  totalContributionInr: number;
  /** Portion allocated to Commercial Advertising Services (0-100%); remainder goes to Equity Subscription */
  adServicesSharePercent: number;
  /** Illustrative annual declared dividend pool in INR (subject to board & shareholder approval) */
  illustrativeAnnualDividendPoolInr: number;
}

export interface PartnerEquitySimulatorOutputs {
  adServicesContributionInr: number;
  equitySubscriptionInr: number;
  postMoneyValuationInr: number;
  partnerEquityPercent: number;
  partnerEquityBps: number;
  recommendedTier: 'associate_partner' | 'growth_partner' | 'strategic_partner' | 'founding_corporate_partner';
  recommendedTierLabel: string;
  tierInternalReserveCapPercent: number;
  illustrativeAnnualDividendInr: number;
  exceeds25PercentGlobalCap: boolean;
}

export function calculatePartnerEquityAndDividend(
  inputs: PartnerEquitySimulatorInputs
): PartnerEquitySimulatorOutputs {
  const preMoney = clampNonNegative(inputs.preMoneyValuationInr);
  const total = clampNonNegative(inputs.totalContributionInr);
  const adShare = Math.min(100, clampNonNegative(inputs.adServicesSharePercent));
  const dividendPool = clampNonNegative(inputs.illustrativeAnnualDividendPoolInr);

  const adServicesContributionInr = Math.round((total * adShare) / 100);
  const equitySubscriptionInr = Math.max(0, total - adServicesContributionInr);
  const postMoneyValuationInr = preMoney + equitySubscriptionInr;

  const rawEquityPct =
    postMoneyValuationInr > 0 ? (equitySubscriptionInr / postMoneyValuationInr) * 100 : 0;
  const partnerEquityPercent = Number(rawEquityPct.toFixed(2));
  const partnerEquityBps = Math.round(partnerEquityPercent * 100);

  let recommendedTier: PartnerEquitySimulatorOutputs['recommendedTier'] = 'associate_partner';
  let recommendedTierLabel = 'Associate Partner (₹1–4.99 Lakh)';
  let tierInternalReserveCapPercent = 3;

  if (total >= 2_500_000) {
    recommendedTier = 'founding_corporate_partner';
    recommendedTierLabel = 'Founding Corporate Partner (₹25 Lakh+)';
    tierInternalReserveCapPercent = 10;
  } else if (total >= 1_000_000) {
    recommendedTier = 'strategic_partner';
    recommendedTierLabel = 'Strategic Partner (₹10–24.99 Lakh)';
    tierInternalReserveCapPercent = 7;
  } else if (total >= 500_000) {
    recommendedTier = 'growth_partner';
    recommendedTierLabel = 'Growth Partner (₹5–9.99 Lakh)';
    tierInternalReserveCapPercent = 5;
  }

  const illustrativeAnnualDividendInr = Math.round((dividendPool * partnerEquityPercent) / 100);

  return {
    adServicesContributionInr,
    equitySubscriptionInr,
    postMoneyValuationInr,
    partnerEquityPercent,
    partnerEquityBps,
    recommendedTier,
    recommendedTierLabel,
    tierInternalReserveCapPercent,
    illustrativeAnnualDividendInr,
    exceeds25PercentGlobalCap: partnerEquityPercent > 25,
  };
}

export interface DirectAdvertiserPackageSpec {
  id: 'starter' | 'growth' | 'premium';
  name: string;
  audienceLabel: string;
  monthlyPriceInr: number;
  monthlyPricePaise: number;
  recommendedPlacement: 'banner' | 'pre_roll' | 'sponsored_content';
  estimatedImpressionsCap: number;
  suggestedCpmInr: number;
  deliverables: string[];
}

export const DIRECT_ADVERTISER_PACKAGES: DirectAdvertiserPackageSpec[] = [
  {
    id: 'starter',
    name: 'Local Business Package',
    audienceLabel: 'For local & regional brands',
    monthlyPriceInr: 10_000,
    monthlyPricePaise: 1_000_000,
    recommendedPlacement: 'banner',
    estimatedImpressionsCap: 50_000,
    suggestedCpmInr: 20,
    deliverables: [
      'Home Page Banner Ad placement',
      'Business Logo & Brand Tagline display',
      'Non-incentivized Click-Through link',
      'Monthly Campaign Reporting (Requests vs Paid Impressions)',
    ],
  },
  {
    id: 'growth',
    name: 'Brand Advertising Package',
    audienceLabel: 'For scaling consumer brands',
    monthlyPriceInr: 25_000,
    monthlyPricePaise: 2_500_000,
    recommendedPlacement: 'pre_roll',
    estimatedImpressionsCap: 150_000,
    suggestedCpmInr: 60,
    deliverables: [
      'Pre-Roll & Mid-Roll Video Ad Placement',
      'Home Page Sponsored Banner Placement',
      'Genre / Category Sponsorship targeting',
      'Monthly Analytics (Completed Views, Fill Rate & Clicks)',
    ],
  },
  {
    id: 'premium',
    name: 'Exclusive Brand Partner',
    audienceLabel: 'For national enterprise launches',
    monthlyPriceInr: 50_000,
    monthlyPricePaise: 5_000_000,
    recommendedPlacement: 'sponsored_content',
    estimatedImpressionsCap: 400_000,
    suggestedCpmInr: 90,
    deliverables: [
      'Featured Home Page Hero / Sponsored Branding',
      'Sponsored Movie Section & Category Takeover',
      'Priority Video Ad Campaign (Pre-roll & Mid-roll)',
      'Exclusive GST Invoice & Executive Campaign Reporting',
    ],
  },
];
