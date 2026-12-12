import crypto from 'node:crypto';
import type {
  AdCampaignRecord,
  AdCreativeRecord,
  AdPlacementType,
  AdSourceType,
  AdvertiserPackageTier,
  AdvertiserProfileRecord,
  AllUserRoles,
  AuditLogRecord,
  CampaignStatus,
  DividendRecordEntry,
  EquityAllotmentStatus,
  EquityRecordEntry,
  InvoiceRecord,
  LegalPolicyRecord,
  OperatingExpenseCategory,
  OperatingExpenseRecord,
  PartnerTier,
  StrategicPartnerRecord,
  SuperAdminKpiSnapshot,
  SupportTicketRecord,
} from '../../shared/contracts';
import { getFirestoreAdmin } from '../config/firebaseAdmin';
import { AppHttpError } from '../types/express';
import { catalogRepository } from './catalogRepository';
import { getMonthKey, playbackTrackingService } from './playbackTrackingService';
import { rewardEngineService } from './rewardEngineService';
import { walletLedgerService } from './walletLedgerService';

const PARTNER_LEGAL_DISCLAIMER =
  'Proposed Private Limited Company structure. Up to 25% proposed Strategic Partner Equity Reserve is subject to legal review, board approval, ROC filings, and formal allotment. Advertising Services Contributions are strictly separated from Equity Subscription commitments. No guaranteed investment returns or dividends are promised.';

const MIN_PARTNER_COMMITMENT_PAISE = 10_000_000; // ₹1,00,000 (₹1 Lakh)
const MAX_PARTNER_EQUITY_RESERVE_BPS = 2_500; // 25.00%

const advertisersStore = new Map<string, AdvertiserProfileRecord>();
const campaignsStore = new Map<string, AdCampaignRecord>();
const creativesStore = new Map<string, AdCreativeRecord>();
const partnersStore = new Map<string, StrategicPartnerRecord>();
const equityRecordsStore = new Map<string, EquityRecordEntry>();
const invoicesStore = new Map<string, InvoiceRecord>();
const ticketsStore = new Map<string, SupportTicketRecord>();
const auditLogsStore: AuditLogRecord[] = [];
const legalPoliciesStore = new Map<string, LegalPolicyRecord>();
const operatingExpensesStore = new Map<string, OperatingExpenseRecord>();
const dividendsStore = new Map<string, DividendRecordEntry>();

function seedInitialPlatformRecords(): void {
  if (legalPoliciesStore.size > 0) return;
  const now = new Date().toISOString();

  const policies: LegalPolicyRecord[] = [
    {
      id: 'pol_terms',
      slug: 'terms',
      title: 'MATINIXX Platform Terms of Service',
      version: '2.0-FREE-OTT',
      summary: 'Governs free ad-supported streaming access, viewer conduct, content licensing windows, and device security.',
      updatedBy: 'system',
      updatedAt: now,
    },
    {
      id: 'pol_privacy',
      slug: 'privacy',
      title: 'Privacy & Data Protection Policy',
      version: '2.0',
      summary: 'Explains Firebase Authentication, watch-session verification telemetry, KYC data isolation, and account deletion rights.',
      updatedBy: 'system',
      updatedAt: now,
    },
    {
      id: 'pol_watch_earn',
      slug: 'watch_and_earn_rules',
      title: 'Watch & Earn Program Official Rules',
      version: '1.0',
      summary: 'Rewards verified content watch time only from approved collected net ad revenue (up to 25% pool). Zero ad-click rewards. ₹100 minimum withdrawal. Dynamic monthly rates; no guaranteed earnings.',
      updatedBy: 'system',
      updatedAt: now,
    },
    {
      id: 'pol_advertiser',
      slug: 'advertiser_policy',
      title: 'Advertiser Compliance & Brand Safety Policy',
      version: '1.0',
      summary: 'Prohibits incentivized ad clicking, fraudulent impressions, and misleading creatives. Requires genuine impression accounting and GST-compliant invoicing.',
      updatedBy: 'system',
      updatedAt: now,
    },
    {
      id: 'pol_partner',
      slug: 'partner_disclosure',
      title: 'Strategic Ad Partner & Equity Program Disclosure',
      version: '1.0',
      summary: PARTNER_LEGAL_DISCLAIMER,
      updatedBy: 'system',
      updatedAt: now,
    },
  ];
  for (const p of policies) legalPoliciesStore.set(p.slug, p);

  // Sample labelled advertiser & campaign for initial portal visibility
  const sampleAdv: AdvertiserProfileRecord = {
    id: 'adv_sample_aurora',
    userId: 'sample_advertiser_uid',
    companyName: 'Aurora Mobility India Pvt. Ltd. (Sample)',
    contactName: 'Rohan Deshmukh',
    contactEmail: 'media@aurora-sample.example',
    gstNumber: '27AABCA1234F1Z5',
    website: 'https://aurora-sample.example',
    industry: 'Electric Mobility',
    verificationStatus: 'verified',
    totalCommittedBudgetPaise: 75_000_000, // ₹7,50,000
    totalSpentPaise: 48_500_000, // ₹4,85,000
    createdAt: now,
    updatedAt: now,
  };
  advertisersStore.set(sampleAdv.id, sampleAdv);

  const sampleCamp: AdCampaignRecord = {
    id: 'cmp_sample_ev_launch',
    advertiserId: sampleAdv.id,
    companyName: sampleAdv.companyName,
    name: 'Monsoon EV Cinema Pre-Roll (Sample)',
    placementType: 'pre_roll',
    adSource: 'direct',
    packageTier: 'growth',
    budgetPaise: 50_000_000, // ₹5,00,000
    spentPaise: 1_080_000, // ₹10,800 (180k impressions @ ₹60 eCPM)
    cpmPaise: 6_000, // ₹60 eCPM
    impressionLimit: 500_000,
    startDate: '2026-01-01',
    endDate: '2027-12-31',
    targetLanguages: ['Hindi', 'English', 'Tamil'],
    targetGenres: ['Action', 'Thriller', 'Drama'],
    targetRegions: ['IN-MH', 'IN-KA', 'IN-DL', 'IN-TN'],
    status: 'active',
    adRequestsCount: 300_000,
    impressionsDelivered: 180_000,
    completedViews: 149_400,
    clicksCount: 3_420,
    clickThroughUrl: '/advertiser',
    ctaLabel: 'Explore EV Lineup',
    adDurationSeconds: 8,
    skipAfterSeconds: 5,
    approvedBy: 'system_sandbox_seed',
    approvedAt: now,
    isSampleData: true,
    createdAt: now,
    updatedAt: now,
  };
  campaignsStore.set(sampleCamp.id, sampleCamp);

  const sampleBannerCamp: AdCampaignRecord = {
    id: 'cmp_sample_home_banner',
    advertiserId: sampleAdv.id,
    companyName: sampleAdv.companyName,
    name: 'Aurora EV Zero-Emission Home Spotlight (Sample)',
    placementType: 'banner',
    adSource: 'direct',
    packageTier: 'premium',
    budgetPaise: 5_000_000, // ₹50,000/mo Exclusive Brand Partner
    spentPaise: 320_000, // ₹3,200 (160k impressions @ ₹20 eCPM)
    cpmPaise: 2_000, // ₹20 eCPM
    impressionLimit: 400_000,
    startDate: '2026-01-01',
    endDate: '2027-12-31',
    targetLanguages: ['Hindi', 'English'],
    targetGenres: ['Drama', 'Action', 'Sci-Fi'],
    targetRegions: ['IN'],
    status: 'active',
    adRequestsCount: 320_000,
    impressionsDelivered: 160_000,
    completedViews: 160_000,
    clicksCount: 2_880,
    clickThroughUrl: '/advertiser',
    ctaLabel: 'Advertise on MATINIXX',
    adDurationSeconds: 0,
    skipAfterSeconds: 0,
    approvedBy: 'system_sandbox_seed',
    approvedAt: now,
    isSampleData: true,
    createdAt: now,
    updatedAt: now,
  };
  campaignsStore.set(sampleBannerCamp.id, sampleBannerCamp);

  const sampleMidRollCamp: AdCampaignRecord = {
    id: 'cmp_sample_midroll_meridian',
    advertiserId: sampleAdv.id,
    companyName: 'Meridian Consumer Brands Ltd. (Sample)',
    name: 'Meridian Prime Cinema Mid-Roll Spot (Sample)',
    placementType: 'mid_roll',
    adSource: 'ad_network',
    packageTier: 'growth',
    budgetPaise: 2_500_000, // ₹25,000
    spentPaise: 540_000, // ₹5,400 (90k impressions @ ₹60 eCPM)
    cpmPaise: 6_000, // ₹60 eCPM
    impressionLimit: 300_000,
    startDate: '2026-01-01',
    endDate: '2027-12-31',
    targetLanguages: ['Hindi', 'English', 'Telugu'],
    targetGenres: ['Drama', 'Comedy', 'Thriller'],
    targetRegions: ['IN'],
    status: 'active',
    adRequestsCount: 150_000,
    impressionsDelivered: 90_000,
    completedViews: 76_500,
    clicksCount: 1_260,
    clickThroughUrl: '/partner',
    ctaLabel: 'Partner With Us',
    adDurationSeconds: 7,
    skipAfterSeconds: 5,
    approvedBy: 'system_sandbox_seed',
    approvedAt: now,
    isSampleData: true,
    createdAt: now,
    updatedAt: now,
  };
  campaignsStore.set(sampleMidRollCamp.id, sampleMidRollCamp);

  const samplePartner: StrategicPartnerRecord = {
    id: 'prt_sample_meridian',
    userId: 'sample_partner_uid',
    organizationName: 'Meridian Consumer Brands Ltd. (Sample)',
    contactPerson: 'Ananya Iyer',
    contactEmail: 'strategy@meridian-sample.example',
    tier: 'strategic_partner',
    advertisingServicesContributionPaise: 250_000_000, // ₹25,00,000 Ad Services
    equitySubscriptionPaise: 150_000_000, // ₹15,00,000 Equity Subscription (strictly separated)
    totalCommercialCommitmentPaise: 400_000_000, // ₹40,00,000 Total
    valuationBasisInr: 'Subject to Registered Valuer Report (Proposed Pvt. Ltd.)',
    proposedEquityPercentBps: 150, // 1.50% proposed
    equityStatus: 'proposed_reserved',
    agreementStatus: 'under_legal_review',
    campaignImpressionsDelivered: 420_000,
    legalDisclaimer: PARTNER_LEGAL_DISCLAIMER,
    isSampleData: true,
    createdAt: now,
    updatedAt: now,
  };
  partnersStore.set(samplePartner.id, samplePartner);

  const sampleEq: EquityRecordEntry = {
    id: 'eq_sample_meridian',
    partnerId: samplePartner.id,
    organizationName: samplePartner.organizationName,
    shareClass: 'Equity Shares (Proposed)',
    proposedShareCount: 15_000,
    equitySubscriptionPaise: samplePartner.equitySubscriptionPaise,
    equityPercentBps: samplePartner.proposedEquityPercentBps,
    status: 'proposed_reserved',
    recordedBy: 'system_sandbox_seed',
    notes: 'Sample record: Reserved within proposed 25% Strategic Partner Equity Reserve pending incorporation, valuation report, board resolution & ROC PAS-3 allotment.',
    createdAt: now,
    updatedAt: now,
  };
  equityRecordsStore.set(sampleEq.id, sampleEq);

  const sampleInvoice: InvoiceRecord = {
    id: 'inv_sample_001',
    invoiceNumber: 'MTX-2026-0001',
    entityType: 'advertiser',
    entityId: sampleAdv.id,
    organizationName: sampleAdv.companyName,
    amountPaise: 48_500_000,
    gstPaise: 8_730_000, // 18% GST
    totalPaise: 57_230_000,
    status: 'paid',
    issuedAt: now,
    paidAt: now,
  };
  invoicesStore.set(sampleInvoice.id, sampleInvoice);

  // Seed the exact 7 Blueprint Monthly Operating Expense Departments (Total: ₹6,10,000/month = ₹73.20 Lakh/yr)
  const currentMonth = getMonthKey();
  const baseExpenses: Array<Omit<OperatingExpenseRecord, 'updatedAt'>> = [
    {
      id: `exp_${currentMonth}_video_cdn`,
      monthKey: currentMonth,
      category: 'video_cdn_delivery',
      departmentLabel: 'Video CDN & Delivery (Bunny Stream / Bandwidth)',
      monthlyBudgetPaise: 30_000_000, // ₹3,00,000
      actualSpentPaise: 30_000_000,
      notes: 'Base planning benchmark (~₹0.90/watch hour for 3,20,000 monthly watch hours).',
      isPlanningDefault: true,
      updatedBy: 'system_blueprint_seed',
    },
    {
      id: `exp_${currentMonth}_content_licensing`,
      monthKey: currentMonth,
      category: 'content_licensing',
      departmentLabel: 'Content Licensing & Rights Acquisition',
      monthlyBudgetPaise: 10_000_000, // ₹1,00,000
      actualSpentPaise: 10_000_000,
      notes: 'Licensed movies, web series, and commercial ad-monetizable digital rights.',
      isPlanningDefault: true,
      updatedBy: 'system_blueprint_seed',
    },
    {
      id: `exp_${currentMonth}_tech_backend`,
      monthKey: currentMonth,
      category: 'technology_backend',
      departmentLabel: 'Technology, Cloud & Backend Infrastructure',
      monthlyBudgetPaise: 3_500_000, // ₹35,000
      actualSpentPaise: 3_500_000,
      notes: 'Firebase Firestore, Authentication, API hosting, monitoring & backups.',
      isPlanningDefault: true,
      updatedBy: 'system_blueprint_seed',
    },
    {
      id: `exp_${currentMonth}_digital_marketing`,
      monthKey: currentMonth,
      category: 'digital_marketing',
      departmentLabel: 'Digital Marketing & User Acquisition',
      monthlyBudgetPaise: 7_500_000, // ₹75,000
      actualSpentPaise: 7_500_000,
      notes: 'Performance campaigns, regional outreach, and retention programs.',
      isPlanningDefault: true,
      updatedBy: 'system_blueprint_seed',
    },
    {
      id: `exp_${currentMonth}_ops_support`,
      monthKey: currentMonth,
      category: 'operations_support',
      departmentLabel: 'Operations, Moderation & Customer Support',
      monthlyBudgetPaise: 6_000_000, // ₹60,000
      actualSpentPaise: 6_000_000,
      notes: 'Viewer support desk, fraud review, and content QC operations.',
      isPlanningDefault: true,
      updatedBy: 'system_blueprint_seed',
    },
    {
      id: `exp_${currentMonth}_sales_adv`,
      monthKey: currentMonth,
      category: 'sales_advertiser_mgmt',
      departmentLabel: 'Sales & Direct Advertiser Management',
      monthlyBudgetPaise: 2_000_000, // ₹20,000
      actualSpentPaise: 2_000_000,
      notes: 'Direct sponsor acquisition, rate card proposals, and brand servicing.',
      isPlanningDefault: true,
      updatedBy: 'system_blueprint_seed',
    },
    {
      id: `exp_${currentMonth}_legal_admin`,
      monthKey: currentMonth,
      category: 'legal_administration',
      departmentLabel: 'Legal, CA, ROC Compliance & Administration',
      monthlyBudgetPaise: 2_000_000, // ₹20,000
      actualSpentPaise: 2_000_000,
      notes: 'Companies Act compliance, GST filings, contracts, and registered valuer fees.',
      isPlanningDefault: true,
      updatedBy: 'system_blueprint_seed',
    },
  ];
  for (const exp of baseExpenses) {
    operatingExpensesStore.set(exp.id, { ...exp, updatedAt: now });
  }
}

seedInitialPlatformRecords();

export const platformModulesService = {
  // -------------------------------------------------------------------------
  // Audit Logs
  // -------------------------------------------------------------------------
  logAudit(entry: Omit<AuditLogRecord, 'id' | 'createdAt'>): AuditLogRecord {
    const record: AuditLogRecord = {
      ...entry,
      id: `aud_${crypto.randomBytes(8).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    auditLogsStore.unshift(record);
    if (auditLogsStore.length > 500) auditLogsStore.pop();
    const db = getFirestoreAdmin();
    if (db) {
      db.collection('audit_logs').doc(record.id).create(record).catch(() => {});
    }
    return record;
  },

  listAuditLogs(limit = 100): AuditLogRecord[] {
    return auditLogsStore.slice(0, limit);
  },

  // -------------------------------------------------------------------------
  // Advertiser Portal (Step 07)
  // -------------------------------------------------------------------------
  listAdvertisers(): AdvertiserProfileRecord[] {
    return Array.from(advertisersStore.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  getAdvertiserByUser(userId: string): AdvertiserProfileRecord | null {
    return Array.from(advertisersStore.values()).find((a) => a.userId === userId) || null;
  },

  async registerAdvertiser(input: {
    userId: string;
    companyName: string;
    contactName: string;
    contactEmail: string;
    gstNumber?: string;
    website?: string;
    industry: string;
  }): Promise<AdvertiserProfileRecord> {
    const now = new Date().toISOString();
    const existing = this.getAdvertiserByUser(input.userId);
    const record: AdvertiserProfileRecord = {
      id: existing?.id || `adv_${crypto.randomBytes(6).toString('hex')}`,
      userId: input.userId,
      companyName: input.companyName.trim().slice(0, 120),
      contactName: input.contactName.trim().slice(0, 80),
      contactEmail: input.contactEmail.trim().slice(0, 140),
      gstNumber: input.gstNumber?.trim().toUpperCase().slice(0, 20),
      website: input.website?.trim().slice(0, 200),
      industry: input.industry.trim().slice(0, 60),
      verificationStatus: existing?.verificationStatus || 'pending',
      totalCommittedBudgetPaise: existing?.totalCommittedBudgetPaise || 0,
      totalSpentPaise: existing?.totalSpentPaise || 0,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    advertisersStore.set(record.id, record);
    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('advertisers').doc(record.id).set(record, { merge: true }).catch(() => {});
    }
    return record;
  },

  async verifyAdvertiser(
    advertiserId: string,
    status: AdvertiserProfileRecord['verificationStatus'],
    actorUid: string
  ): Promise<AdvertiserProfileRecord> {
    const adv = advertisersStore.get(advertiserId);
    if (!adv) throw new AppHttpError(404, 'NOT_FOUND', 'Advertiser profile not found.');
    adv.verificationStatus = status;
    adv.updatedAt = new Date().toISOString();
    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('advertisers').doc(adv.id).set(adv, { merge: true }).catch(() => {});
    }
    this.logAudit({
      actorUid,
      actorEmail: actorUid,
      actorRole: 'super_admin',
      action: 'advertiser_verification_updated',
      resourceType: 'advertiser',
      resourceId: adv.id,
      summary: `Advertiser "${adv.companyName}" verification set to ${status}.`,
    });
    return { ...adv };
  },

  listCampaigns(advertiserId?: string): AdCampaignRecord[] {
    const all = Array.from(campaignsStore.values());
    return (advertiserId ? all.filter((c) => c.advertiserId === advertiserId) : all).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  },

  getCampaignById(campaignId: string): AdCampaignRecord | null {
    const camp = campaignsStore.get(campaignId);
    return camp ? { ...camp } : null;
  },

  updateCampaignRecord(campaign: AdCampaignRecord): AdCampaignRecord {
    campaignsStore.set(campaign.id, { ...campaign });
    const db = getFirestoreAdmin();
    if (db) {
      db.collection('campaigns').doc(campaign.id).set(campaign, { merge: true }).catch(() => {});
    }
    return { ...campaign };
  },

  async createCampaign(input: {
    advertiserId: string;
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
    targetContentIds?: string[];
    vastTagUrl?: string;
    creativeUrl?: string;
    bannerImageUrl?: string;
    videoAdUrl?: string;
    clickThroughUrl?: string;
    ctaLabel?: string;
    adDurationSeconds?: number;
    skipAfterSeconds?: number;
    autoActivate?: boolean;
    actorUid?: string;
  }): Promise<{ campaign: AdCampaignRecord; creative?: AdCreativeRecord; invoice: InvoiceRecord }> {
    const adv = advertisersStore.get(input.advertiserId);
    if (!adv) throw new AppHttpError(404, 'NOT_FOUND', 'Advertiser account not found. Register company profile first.');
    if (!Number.isInteger(input.budgetPaise) || input.budgetPaise < 500_000) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'Minimum campaign budget is ₹5,000 (500,000 paise).');
    }
    if (!Number.isInteger(input.cpmPaise) || input.cpmPaise < 1_000) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'CPM must be at least ₹10.00 (1,000 paise).');
    }

    const now = new Date().toISOString();
    const isBanner = input.placementType === 'banner' || input.placementType === 'sponsored_content';
    const campaign: AdCampaignRecord = {
      id: `cmp_${crypto.randomBytes(6).toString('hex')}`,
      advertiserId: adv.id,
      companyName: adv.companyName,
      name: input.name.trim().slice(0, 120),
      placementType: input.placementType,
      adSource: input.adSource || 'direct',
      packageTier: input.packageTier || 'custom',
      budgetPaise: input.budgetPaise,
      spentPaise: 0,
      cpmPaise: input.cpmPaise,
      impressionLimit:
        typeof input.impressionLimit === 'number' && Number.isInteger(input.impressionLimit) && input.impressionLimit > 0
          ? input.impressionLimit
          : undefined,
      startDate: input.startDate,
      endDate: input.endDate,
      targetLanguages: input.targetLanguages.slice(0, 10),
      targetGenres: input.targetGenres.slice(0, 10),
      targetRegions: input.targetRegions.slice(0, 15),
      targetContentIds: input.targetContentIds?.slice(0, 30),
      status: input.autoActivate ? 'active' : 'pending_approval',
      adRequestsCount: 0,
      impressionsDelivered: 0,
      completedViews: 0,
      clicksCount: 0,
      vastTagUrl: input.vastTagUrl?.trim().slice(0, 500) || undefined,
      bannerImageUrl: (input.bannerImageUrl || (isBanner ? input.creativeUrl : undefined))?.trim().slice(0, 500) || undefined,
      videoAdUrl: (input.videoAdUrl || (!isBanner ? input.creativeUrl : undefined))?.trim().slice(0, 500) || undefined,
      clickThroughUrl: input.clickThroughUrl?.trim().slice(0, 500) || undefined,
      ctaLabel: input.ctaLabel?.trim().slice(0, 48) || 'Learn More',
      adDurationSeconds: isBanner ? 0 : Math.max(5, Math.min(30, input.adDurationSeconds || 8)),
      skipAfterSeconds: isBanner ? 0 : Math.max(3, Math.min(15, input.skipAfterSeconds || 5)),
      approvedBy: input.autoActivate ? input.actorUid || 'admin' : undefined,
      approvedAt: input.autoActivate ? now : undefined,
      createdAt: now,
      updatedAt: now,
    };
    campaignsStore.set(campaign.id, campaign);
    adv.totalCommittedBudgetPaise += campaign.budgetPaise;
    adv.updatedAt = now;

    let creative: AdCreativeRecord | undefined;
    const mediaUrl = input.creativeUrl || input.bannerImageUrl || input.videoAdUrl;
    if (mediaUrl) {
      creative = {
        id: `crt_${crypto.randomBytes(6).toString('hex')}`,
        campaignId: campaign.id,
        advertiserId: adv.id,
        title: `${campaign.name} Primary Creative`,
        format: input.placementType,
        mediaUrl: mediaUrl.trim().slice(0, 500),
        clickThroughUrl: campaign.clickThroughUrl,
        durationSeconds: campaign.adDurationSeconds,
        status: input.autoActivate ? 'approved' : 'pending_review',
        createdAt: now,
      };
      creativesStore.set(creative.id, creative);
    }

    const gstPaise = Number((BigInt(campaign.budgetPaise) * 18n) / 100n);
    const invoice: InvoiceRecord = {
      id: `inv_${crypto.randomBytes(6).toString('hex')}`,
      invoiceNumber: `MTX-${new Date().getUTCFullYear()}-${String(invoicesStore.size + 1).padStart(4, '0')}`,
      entityType: 'advertiser',
      entityId: adv.id,
      organizationName: adv.companyName,
      amountPaise: campaign.budgetPaise,
      gstPaise,
      totalPaise: campaign.budgetPaise + gstPaise,
      status: 'issued',
      issuedAt: now,
    };
    invoicesStore.set(invoice.id, invoice);

    const db = getFirestoreAdmin();
    if (db) {
      await Promise.all([
        db.collection('campaigns').doc(campaign.id).set(campaign).catch(() => {}),
        db.collection('invoices').doc(invoice.id).set(invoice).catch(() => {}),
        ...(creative ? [db.collection('ad_creatives').doc(creative.id).set(creative).catch(() => {})] : []),
      ]);
    }

    return { campaign, creative, invoice };
  },

  async reviewCampaign(
    campaignId: string,
    status: CampaignStatus,
    actorUid: string,
    reason?: string
  ): Promise<AdCampaignRecord> {
    const camp = campaignsStore.get(campaignId);
    if (!camp) throw new AppHttpError(404, 'NOT_FOUND', 'Campaign not found.');
    const now = new Date().toISOString();
    camp.status = status;
    camp.approvedBy = actorUid;
    camp.approvedAt = now;
    camp.updatedAt = now;
    if (reason) camp.rejectionReason = reason.slice(0, 300);
    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('campaigns').doc(camp.id).set(camp, { merge: true }).catch(() => {});
    }
    return { ...camp };
  },

  listInvoices(entityId?: string): InvoiceRecord[] {
    const all = Array.from(invoicesStore.values());
    return (entityId ? all.filter((i) => i.entityId === entityId) : all).sort((a, b) =>
      b.issuedAt.localeCompare(a.issuedAt)
    );
  },

  // -------------------------------------------------------------------------
  // Strategic Ad Partner & Equity Portal (Step 08)
  // -------------------------------------------------------------------------
  listPartners(): StrategicPartnerRecord[] {
    return Array.from(partnersStore.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  listEquityRecords(): EquityRecordEntry[] {
    return Array.from(equityRecordsStore.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async createOrUpdateStrategicPartner(input: {
    userId: string;
    organizationName: string;
    contactPerson: string;
    contactEmail: string;
    tier: PartnerTier;
    advertisingServicesContributionPaise: number;
    equitySubscriptionPaise: number;
    proposedEquityPercentBps: number;
    valuationBasisInr?: string;
  }): Promise<StrategicPartnerRecord> {
    if (
      !Number.isInteger(input.advertisingServicesContributionPaise) ||
      input.advertisingServicesContributionPaise < 0
    ) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'Advertising Services Contribution must be a non-negative integer in paise.');
    }
    if (!Number.isInteger(input.equitySubscriptionPaise) || input.equitySubscriptionPaise < 0) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'Equity Subscription must be a non-negative integer in paise.');
    }
    const totalCommercialCommitmentPaise =
      input.advertisingServicesContributionPaise + input.equitySubscriptionPaise;
    if (totalCommercialCommitmentPaise < MIN_PARTNER_COMMITMENT_PAISE) {
      throw new AppHttpError(
        400,
        'VALIDATION_ERROR',
        'Minimum proposed Strategic Partner total commercial commitment is ₹1,00,000 (₹1 Lakh).'
      );
    }

    // Check 25% Strategic Partner Equity Reserve cap across all partners
    const existingAllocatedBps = Array.from(partnersStore.values())
      .filter((p) => p.userId !== input.userId)
      .reduce((sum, p) => sum + p.proposedEquityPercentBps, 0);
    if (
      !Number.isInteger(input.proposedEquityPercentBps) ||
      input.proposedEquityPercentBps < 0 ||
      existingAllocatedBps + input.proposedEquityPercentBps > MAX_PARTNER_EQUITY_RESERVE_BPS
    ) {
      throw new AppHttpError(
        400,
        'VALIDATION_ERROR',
        'Proposed equity exceeds the 25.00% Strategic Partner Equity Reserve cap.'
      );
    }

    const now = new Date().toISOString();
    const partner: StrategicPartnerRecord = {
      id: `prt_${crypto.randomBytes(6).toString('hex')}`,
      userId: input.userId,
      organizationName: input.organizationName.trim().slice(0, 140),
      contactPerson: input.contactPerson.trim().slice(0, 80),
      contactEmail: input.contactEmail.trim().slice(0, 140),
      tier: input.tier,
      advertisingServicesContributionPaise: input.advertisingServicesContributionPaise,
      equitySubscriptionPaise: input.equitySubscriptionPaise,
      totalCommercialCommitmentPaise,
      valuationBasisInr: (input.valuationBasisInr || 'Pending Registered Valuer Report').trim().slice(0, 160),
      proposedEquityPercentBps: input.proposedEquityPercentBps,
      // Never auto-issue shares
      equityStatus: 'proposed_reserved',
      agreementStatus: 'draft',
      campaignImpressionsDelivered: 0,
      legalDisclaimer: PARTNER_LEGAL_DISCLAIMER,
      createdAt: now,
      updatedAt: now,
    };

    partnersStore.set(partner.id, partner);

    if (partner.equitySubscriptionPaise > 0) {
      const eqRecord: EquityRecordEntry = {
        id: `eq_${crypto.randomBytes(6).toString('hex')}`,
        partnerId: partner.id,
        organizationName: partner.organizationName,
        shareClass: 'Equity Shares (Proposed)',
        proposedShareCount: Math.max(0, Math.floor(partner.equitySubscriptionPaise / 10_000)),
        equitySubscriptionPaise: partner.equitySubscriptionPaise,
        equityPercentBps: partner.proposedEquityPercentBps,
        status: 'proposed_reserved',
        recordedBy: input.userId,
        notes: 'Initial proposed reservation. Strictly subject to legal approval, board resolution, valuation, and ROC allotment.',
        createdAt: now,
        updatedAt: now,
      };
      equityRecordsStore.set(eqRecord.id, eqRecord);
      const db = getFirestoreAdmin();
      if (db) {
        await db.collection('equity_records').doc(eqRecord.id).set(eqRecord).catch(() => {});
      }
    }

    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('strategic_partners').doc(partner.id).set(partner).catch(() => {});
    }

    return partner;
  },

  async updateEquityRecordStatus(input: {
    equityRecordId: string;
    status: EquityAllotmentStatus;
    rocFilingReference?: string;
    boardResolutionDate?: string;
    notes?: string;
    actorUid: string;
    actorRole: AllUserRoles;
  }): Promise<EquityRecordEntry> {
    const rec = equityRecordsStore.get(input.equityRecordId);
    if (!rec) throw new AppHttpError(404, 'NOT_FOUND', 'Equity record not found.');
    const now = new Date().toISOString();
    rec.status = input.status;
    if (input.rocFilingReference) rec.rocFilingReference = input.rocFilingReference.trim().slice(0, 80);
    if (input.boardResolutionDate) rec.boardResolutionDate = input.boardResolutionDate.trim().slice(0, 40);
    if (input.notes) rec.notes = input.notes.trim().slice(0, 500);
    rec.updatedAt = now;

    const partner = partnersStore.get(rec.partnerId);
    if (partner) {
      partner.equityStatus = input.status;
      partner.approvedBy = input.actorUid;
      partner.approvedRole = input.actorRole;
      partner.updatedAt = now;
    }

    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('equity_records').doc(rec.id).set(rec, { merge: true }).catch(() => {});
    }
    return { ...rec };
  },

  // -------------------------------------------------------------------------
  // Support Tickets & Legal Policies
  // -------------------------------------------------------------------------
  listSupportTickets(userId?: string): SupportTicketRecord[] {
    const all = Array.from(ticketsStore.values());
    return (userId ? all.filter((t) => t.userId === userId) : all).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  },

  async createSupportTicket(input: {
    userId: string;
    userEmail: string;
    category: SupportTicketRecord['category'];
    subject: string;
    description: string;
  }): Promise<SupportTicketRecord> {
    const now = new Date().toISOString();
    const ticket: SupportTicketRecord = {
      id: `tkt_${crypto.randomBytes(6).toString('hex')}`,
      userId: input.userId,
      userEmail: input.userEmail,
      category: input.category,
      subject: input.subject.trim().slice(0, 140),
      description: input.description.trim().slice(0, 1500),
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };
    ticketsStore.set(ticket.id, ticket);
    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('support_tickets').doc(ticket.id).set(ticket).catch(() => {});
    }
    return ticket;
  },

  async updateSupportTicket(
    ticketId: string,
    patch: { status: SupportTicketRecord['status']; resolutionNote?: string; actorUid: string }
  ): Promise<SupportTicketRecord> {
    const tkt = ticketsStore.get(ticketId);
    if (!tkt) throw new AppHttpError(404, 'NOT_FOUND', 'Support ticket not found.');
    tkt.status = patch.status;
    tkt.assignedTo = patch.actorUid;
    if (patch.resolutionNote) tkt.resolutionNote = patch.resolutionNote.trim().slice(0, 600);
    tkt.updatedAt = new Date().toISOString();
    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('support_tickets').doc(tkt.id).set(tkt, { merge: true }).catch(() => {});
    }
    return { ...tkt };
  },

  listLegalPolicies(): LegalPolicyRecord[] {
    return Array.from(legalPoliciesStore.values());
  },

  // -------------------------------------------------------------------------
  // Operating Expenses (Blueprint Section 6 & 7: Monthly P&L & Department Budgets)
  // -------------------------------------------------------------------------
  listOperatingExpenses(monthKey?: string): OperatingExpenseRecord[] {
    const all = Array.from(operatingExpensesStore.values());
    const filtered = monthKey ? all.filter((e) => e.monthKey === monthKey) : all;
    return filtered.sort((a, b) => b.monthlyBudgetPaise - a.monthlyBudgetPaise);
  },

  async upsertOperatingExpense(input: {
    id?: string;
    monthKey: string;
    category: OperatingExpenseCategory;
    departmentLabel: string;
    monthlyBudgetPaise: number;
    actualSpentPaise: number;
    notes?: string;
    actorUid: string;
  }): Promise<OperatingExpenseRecord> {
    if (!Number.isInteger(input.monthlyBudgetPaise) || input.monthlyBudgetPaise < 0) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'monthlyBudgetPaise must be a non-negative integer.');
    }
    if (!Number.isInteger(input.actualSpentPaise) || input.actualSpentPaise < 0) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'actualSpentPaise must be a non-negative integer.');
    }
    const now = new Date().toISOString();
    const record: OperatingExpenseRecord = {
      id: input.id?.trim() || `exp_${input.monthKey}_${input.category}_${crypto.randomBytes(3).toString('hex')}`,
      monthKey: input.monthKey,
      category: input.category,
      departmentLabel: input.departmentLabel.trim().slice(0, 120),
      monthlyBudgetPaise: input.monthlyBudgetPaise,
      actualSpentPaise: input.actualSpentPaise,
      notes: (input.notes || '').trim().slice(0, 300),
      isPlanningDefault: false,
      updatedBy: input.actorUid,
      updatedAt: now,
    };
    operatingExpensesStore.set(record.id, record);
    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('operating_expenses').doc(record.id).set(record, { merge: true }).catch(() => {});
    }
    return { ...record };
  },

  async deleteOperatingExpense(expenseId: string): Promise<boolean> {
    const existed = operatingExpensesStore.delete(expenseId);
    if (!existed) throw new AppHttpError(404, 'NOT_FOUND', 'Operating expense record not found.');
    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('operating_expenses').doc(expenseId).delete().catch(() => {});
    }
    return true;
  },

  // -------------------------------------------------------------------------
  // Strategic Partner Dividend Records (Strictly separated from Ad Revenue & Rewards)
  // -------------------------------------------------------------------------
  listDividends(): DividendRecordEntry[] {
    return Array.from(dividendsStore.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async recordDividend(input: {
    financialYear: string;
    partnerId: string;
    declaredPoolPaise: number;
    boardResolutionRef: string;
    status: DividendRecordEntry['status'];
    notes?: string;
    actorUid: string;
  }): Promise<DividendRecordEntry> {
    const partner = partnersStore.get(input.partnerId);
    if (!partner) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Strategic partner not found for dividend record.');
    }
    if (!Number.isInteger(input.declaredPoolPaise) || input.declaredPoolPaise <= 0) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'declaredPoolPaise must be a positive integer.');
    }
    const partnerDividendPaise = Number(
      (BigInt(input.declaredPoolPaise) * BigInt(partner.proposedEquityPercentBps)) / 10_000n
    );
    const entry: DividendRecordEntry = {
      id: `div_${crypto.randomBytes(6).toString('hex')}`,
      financialYear: input.financialYear.trim().slice(0, 16),
      partnerId: partner.id,
      organizationName: partner.organizationName,
      equityPercentBps: partner.proposedEquityPercentBps,
      declaredPoolPaise: input.declaredPoolPaise,
      partnerDividendPaise,
      boardResolutionRef: input.boardResolutionRef.trim().slice(0, 80),
      status: input.status,
      notes: (input.notes || '').trim().slice(0, 300),
      recordedBy: input.actorUid,
      createdAt: new Date().toISOString(),
    };
    dividendsStore.set(entry.id, entry);
    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('dividend_records').doc(entry.id).set(entry).catch(() => {});
    }
    return { ...entry };
  },

  // -------------------------------------------------------------------------
  // Super Admin ERP 17-KPI Snapshot & CSV Export (Step 09)
  // -------------------------------------------------------------------------
  async getSuperAdminKpis(): Promise<SuperAdminKpiSnapshot> {
    const monthKey = getMonthKey();
    const publishedMovies = catalogRepository.getPublishedMovies();
    const publishedSeries = catalogRepository.getPublishedSeries();
    const latestSnapshot = rewardEngineService.getLatestPublishedSnapshot();
    const campaigns = this.listCampaigns();
    const partners = this.listPartners();
    const wallets = walletLedgerService.listAllWallets();
    const withdrawals = walletLedgerService.listAllWithdrawals();
    const invoices = this.listInvoices();
    const fraudAlerts = playbackTrackingService.listFraudAlerts();
    const liveMinutes = playbackTrackingService.getTotalEligibleMinutesForMonth(monthKey);

    const activeAdCampaigns = campaigns.filter((c) => c.status === 'active').length;
    const billedAdRevenuePaise = invoices
      .filter((i) => i.entityType === 'advertiser')
      .reduce((sum, i) => sum + i.amountPaise, 0);
    const collectedNetAdRevenuePaise =
      invoices
        .filter((i) => i.status === 'paid')
        .reduce((sum, i) => sum + i.amountPaise, 0) +
      (latestSnapshot?.collectedNetAdRevenuePaise || 0);

    const pendingWithdrawals = withdrawals.filter(
      (w) => w.status === 'pending' || w.status === 'under_review' || w.status === 'processing'
    );
    const paidWithdrawalsPaise = withdrawals
      .filter((w) => w.status === 'paid')
      .reduce((sum, w) => sum + w.amountPaise, 0);

    const totalViewerRewardsDistributedPaise = wallets.reduce(
      (sum, w) => sum + w.totalLifetimeRewardsPaise,
      latestSnapshot?.rewardPoolPaise || 0
    );
    const pendingWalletBalancesPaise = wallets.reduce(
      (sum, w) => sum + w.availableBalancePaise + w.reservedForWithdrawalPaise,
      0
    );

    const strategicPartnerAdRevenuePaise = partners.reduce(
      (sum, p) => sum + p.advertisingServicesContributionPaise,
      0
    );
    const equityCommitmentsPaise = partners.reduce((sum, p) => sum + p.equitySubscriptionPaise, 0);

    const hasFirestoreAdmin = Boolean(getFirestoreAdmin());

    return {
      generatedAt: new Date().toISOString(),
      dataModeLabel: hasFirestoreAdmin
        ? 'Live Firestore + Sandbox Financial Ledger'
        : 'Development Demo & Sandbox Financial Mode (Clearly Labelled)',
      totalUsers: Math.max(wallets.length, latestSnapshot?.eligibleViewerCount || 0),
      dailyActiveUsers: Math.max(playbackTrackingService.listAllRecentSessions(100).length, 1),
      monthlyActiveUsers: Math.max(wallets.length, latestSnapshot?.eligibleViewerCount || 0),
      totalContentItems: publishedMovies.length + publishedSeries.length,
      totalEligibleWatchMinutes: liveMinutes + (latestSnapshot?.totalEligibleWatchMinutes || 0),
      activeAdCampaigns,
      billedAdRevenuePaise,
      collectedNetAdRevenuePaise,
      approvedRewardPoolPaise: latestSnapshot?.rewardPoolPaise || 0,
      currentMonthlyRewardRateMicroPaise: latestSnapshot?.rateMicroPaisePerMinute || 0,
      totalViewerRewardsDistributedPaise,
      pendingWalletBalancesPaise,
      pendingWithdrawalsCount: pendingWithdrawals.length,
      pendingWithdrawalsPaise: pendingWithdrawals.reduce((sum, w) => sum + w.amountPaise, 0),
      paidWithdrawalsPaise,
      strategicPartnerAdRevenuePaise,
      equityCommitmentsPaise,
      fraudAlertsCount: fraudAlerts.filter((f) => f.status === 'open' || f.status === 'investigating').length,
    };
  },

  exportCsv(dataset: 'ledger' | 'withdrawals' | 'campaigns' | 'partners' | 'audit'): string {
    const escape = (v: unknown) => {
      const raw = String(v ?? '');
      const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    if (dataset === 'ledger') {
      const rows = walletLedgerService.listAllLedger(500);
      return [
        'id,userId,monthKey,entryType,amountPaise,balanceAfterPaise,referenceId,status,isSandbox,createdAt',
        ...rows.map((r) =>
          [r.id, r.userId, r.monthKey || '', r.entryType, r.amountPaise, r.balanceAfterPaise, r.referenceId, r.status, r.isSandbox, r.createdAt]
            .map(escape)
            .join(',')
        ),
      ].join('\n');
    }
    if (dataset === 'withdrawals') {
      const rows = walletLedgerService.listAllWithdrawals();
      return [
        'id,userId,amountPaise,method,status,payoutMode,fraudRiskScore,createdAt',
        ...rows.map((r) =>
          [r.id, r.userId, r.amountPaise, r.method, r.status, r.payoutMode, r.fraudRiskScore, r.createdAt]
            .map(escape)
            .join(',')
        ),
      ].join('\n');
    }
    if (dataset === 'campaigns') {
      const rows = this.listCampaigns();
      return [
        'id,companyName,name,placementType,budgetPaise,spentPaise,impressionsDelivered,status,startDate,endDate',
        ...rows.map((r) =>
          [r.id, r.companyName, r.name, r.placementType, r.budgetPaise, r.spentPaise, r.impressionsDelivered, r.status, r.startDate, r.endDate]
            .map(escape)
            .join(',')
        ),
      ].join('\n');
    }
    if (dataset === 'partners') {
      const rows = this.listPartners();
      return [
        'id,organizationName,tier,advertisingServicesContributionPaise,equitySubscriptionPaise,totalCommercialCommitmentPaise,proposedEquityPercentBps,equityStatus',
        ...rows.map((r) =>
          [
            r.id,
            r.organizationName,
            r.tier,
            r.advertisingServicesContributionPaise,
            r.equitySubscriptionPaise,
            r.totalCommercialCommitmentPaise,
            r.proposedEquityPercentBps,
            r.equityStatus,
          ]
            .map(escape)
            .join(',')
        ),
      ].join('\n');
    }
    const rows = this.listAuditLogs(500);
    return [
      'id,actorUid,actorRole,action,resourceType,resourceId,summary,createdAt',
      ...rows.map((r) =>
        [r.id, r.actorUid, r.actorRole, r.action, r.resourceType, r.resourceId, r.summary, r.createdAt]
          .map(escape)
          .join(',')
      ),
    ].join('\n');
  },
};
