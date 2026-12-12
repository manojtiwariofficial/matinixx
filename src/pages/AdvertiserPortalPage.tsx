import {
  AlertCircle,
  BarChart3,
  Building2,
  CheckCircle2,
  FileText,
  Megaphone,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DIRECT_ADVERTISER_PACKAGES,
  type AdPlacementType,
  type AdSourceType,
  type AdvertiserPackageTier,
  type DirectAdvertiserPackageSpec,
} from '../../shared/contracts';
import { useApp } from '../contexts/AppContext';
import {
  formatInrFromPaise,
  platformApiService,
  type AdvertiserOverviewResponse,
} from '../services/platformApiService';

export function AdvertiserPortalPage() {
  const { user, pushToast } = useApp();
  const [data, setData] = useState<AdvertiserOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Advertiser Registration Form
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [gstNumber, setGstNumber] = useState('');
  const [industry, setIndustry] = useState('Consumer Tech');
  const [website, setWebsite] = useState('');

  // Campaign Creation Form
  const [campName, setCampName] = useState('');
  const [placementType, setPlacementType] = useState<AdPlacementType>('pre_roll');
  const [adSource, setAdSource] = useState<AdSourceType>('direct');
  const [packageTier, setPackageTier] = useState<AdvertiserPackageTier>('custom');
  const [budgetRupees, setBudgetRupees] = useState('25000');
  const [cpmRupees, setCpmRupees] = useState('60');
  const [impressionLimit, setImpressionLimit] = useState('150000');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [targetLanguages, setTargetLanguages] = useState('Hindi, English, Tamil');
  const [targetGenres, setTargetGenres] = useState('Action, Drama, Music');
  const [targetRegions, setTargetRegions] = useState('India - Pan India');
  const [creativeUrl, setCreativeUrl] = useState('');
  const [clickThroughUrl, setClickThroughUrl] = useState('');
  const [vastTagUrl, setVastTagUrl] = useState('');

  const handleSelectPackage = (pkg: DirectAdvertiserPackageSpec) => {
    setPackageTier(pkg.id);
    setPlacementType(pkg.recommendedPlacement);
    setBudgetRupees(String(pkg.monthlyPriceInr));
    setCpmRupees(String(pkg.suggestedCpmInr));
    setImpressionLimit(String(pkg.estimatedImpressionsCap));
    setAdSource('direct');
    setCampName((prev) => (prev.trim() ? prev : `${pkg.name} Campaign`));
    setNotice(`Selected "${pkg.name}" (₹${pkg.monthlyPriceInr.toLocaleString('en-IN')}/mo). Complete campaign details below to submit.`);
  };

  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiService.getAdvertiserOverview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Advertiser Portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, user]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!user) {
      setError('Sign in first to register an advertiser organization.');
      return;
    }
    if (!companyName.trim() || !contactName.trim() || !contactEmail.trim()) {
      setError('Company name, contact name, and business email are required.');
      return;
    }
    setSubmitting(true);
    try {
      await platformApiService.registerAdvertiser({
        companyName: companyName.trim(),
        contactName: contactName.trim(),
        contactEmail: contactEmail.trim(),
        gstNumber: gstNumber.trim() || undefined,
        website: website.trim() || undefined,
        industry,
      });
      setNotice('Advertiser organization submitted for admin verification.');
      pushToast('Advertiser profile registered', 'success');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!user) {
      setError('Sign in first to create an ad campaign.');
      return;
    }
    const budgetVal = Number(budgetRupees);
    const cpmVal = Number(cpmRupees);
    if (!campName.trim() || !Number.isFinite(budgetVal) || budgetVal < 1000 || !Number.isFinite(cpmVal) || cpmVal < 10) {
      setError('Enter a campaign name, budget (minimum ₹1,000), and valid CPM rate.');
      return;
    }
    setSubmitting(true);
    try {
      const parsedLimit = Number(impressionLimit);
      const res = await platformApiService.createCampaign({
        name: campName.trim(),
        placementType,
        adSource,
        packageTier,
        budgetPaise: Math.round(budgetVal * 100),
        cpmPaise: Math.round(cpmVal * 100),
        impressionLimit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.floor(parsedLimit) : undefined,
        startDate,
        endDate,
        targetLanguages: targetLanguages.split(',').map((s) => s.trim()).filter(Boolean),
        targetGenres: targetGenres.split(',').map((s) => s.trim()).filter(Boolean),
        targetRegions: targetRegions.split(',').map((s) => s.trim()).filter(Boolean),
        creativeUrl: creativeUrl.trim() || undefined,
        clickThroughUrl: clickThroughUrl.trim() || undefined,
        vastTagUrl: vastTagUrl.trim() || undefined,
      });
      setCampName('');
      setCreativeUrl('');
      setClickThroughUrl('');
      setVastTagUrl('');
      setNotice(`Campaign "${res.campaign.name}" created (Pending Admin Approval) with GST Invoice ${res.invoice.invoiceNumber}.`);
      pushToast('Campaign submitted for approval', 'success');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create campaign.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pt-24 pb-16 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#FF3B9A] mb-1">
            MATINIXX Advertising Network &amp; Direct Sales
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#ECEEF0]">
            Advertiser Portal
          </h1>
          <p className="text-sm text-[#B8BEC6]/80 mt-1 max-w-2xl">
            Reach engaged viewers across free Movies, Web Series, TV Shows, and Music Videos via Pre-Roll, Mid-Roll,
            Banner, and Sponsored Content placements with VAST compatibility and GST invoicing.
          </p>
        </div>

        <Link
          to="/partner"
          className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white self-start lg:self-auto"
        >
          Looking for Strategic Ad Partner Equity? →
        </Link>
      </div>

      {/* Brand Safety & No Incentivized Ad Clicks Policy */}
      <section className="p-4 rounded-xl bg-[#0D0D0F] border border-[#D8006C]/75 flex items-start gap-3 text-xs sm:text-sm text-[#B8BEC6]">
        <ShieldCheck className="w-5 h-5 text-[#FF3B9A] shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-white">Brand Safety &amp; Non-Incentivized Ad Guarantee: </span>
          {data?.policyNotice ||
            'MATINIXX never pays or incentivizes viewers to click, tap, or interact with advertisements. All Watch & Earn rewards are based exclusively on verified content playback time, protecting advertiser ROI and VAST compliance.'}
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Direct Advertiser Rate Card Packages (Blueprint Section 4) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#FF3B9A]">
              Proposed Direct Sponsorship Rate Card
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#ECEEF0]">
              Advertiser Packages
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Select a monthly package to pre-fill the Campaign Builder · 18% GST billed separately
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {DIRECT_ADVERTISER_PACKAGES.map((pkg) => {
            const selected = packageTier === pkg.id;
            return (
              <article
                key={pkg.id}
                className={`p-5 rounded-xl bg-[#0D0D0F] border flex flex-col justify-between gap-4 transition-colors ${
                  selected ? 'border-[#D8006C]' : 'border-white/10 hover:border-white/25'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        {pkg.audienceLabel}
                      </p>
                      <h3 className="font-display text-lg font-bold text-white mt-0.5">{pkg.name}</h3>
                    </div>
                    <span className="text-xs font-mono text-[#FF3B9A] font-semibold whitespace-nowrap">
                      {pkg.id.toUpperCase()}
                    </span>
                  </div>

                  <div className="pb-3 border-b border-white/10 tabular-nums">
                    <span className="font-display text-2xl font-bold text-[#ECEEF0]">
                      ₹{pkg.monthlyPriceInr.toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-zinc-400"> / month (proposed)</span>
                    <p className="text-[11px] text-[#B8BEC6]/70 mt-1">
                      Suggested cap: {pkg.estimatedImpressionsCap.toLocaleString('en-IN')} impressions · ₹{pkg.suggestedCpmInr} eCPM
                    </p>
                  </div>

                  <ul className="space-y-1.5 text-xs text-[#B8BEC6]">
                    {pkg.deliverables.map((d) => (
                      <li key={d} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#FF3B9A] shrink-0 mt-0.5" />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => handleSelectPackage(pkg)}
                  className={`w-full py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    selected
                      ? 'bg-[#D8006C] text-[#ECEEF0]'
                      : 'bg-white/10 hover:bg-white/15 text-white'
                  }`}
                >
                  {selected ? `Selected: ${pkg.name}` : `Select ${pkg.name}`}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Advertiser Registration OR Profile + Campaign Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#FF3B9A]" />
            <h2 className="font-display text-xl font-bold text-white">
              {data?.profile ? 'Advertiser Organization' : 'Register Advertiser Account'}
            </h2>
          </div>

          {data?.profile ? (
            <div className="space-y-3 text-sm">
              <div className="p-4 rounded-xl bg-[#000000] border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-bold text-white">{data.profile.companyName}</span>
                  <span className="text-xs font-semibold uppercase text-[#FF3B9A]">
                    {data.profile.verificationStatus}
                  </span>
                </div>
                <p className="text-xs text-zinc-400">
                  {data.profile.industry} · {data.profile.contactName} ({data.profile.contactEmail})
                </p>
                {data.profile.gstNumber && (
                  <p className="text-xs font-mono text-[#B8BEC6]">GSTIN: {data.profile.gstNumber}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 tabular-nums">
                <div className="p-3.5 rounded-xl bg-[#000000] border border-white/10">
                  <p className="text-xs text-zinc-400">Committed Budget</p>
                  <p className="font-display text-lg font-bold text-white mt-1">
                    {formatInrFromPaise(data.profile.totalCommittedBudgetPaise)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#000000] border border-white/10">
                  <p className="text-xs text-zinc-400">Total Spent</p>
                  <p className="font-display text-lg font-bold text-[#FF3B9A] mt-1">
                    {formatInrFromPaise(data.profile.totalSpentPaise)}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <label htmlFor="adv-company" className="block text-xs text-zinc-300 mb-1">Company / Brand Name</label>
                <input
                  id="adv-company"
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Acme Consumer Brands Pvt Ltd"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="adv-contact" className="block text-xs text-zinc-300 mb-1">Contact Person</label>
                  <input
                    id="adv-contact"
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adv-email" className="block text-xs text-zinc-300 mb-1">Business Email</label>
                  <input
                    id="adv-email"
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="adv-gst" className="block text-xs text-zinc-300 mb-1">GSTIN (Optional)</label>
                  <input
                    id="adv-gst"
                    type="text"
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                    placeholder="27AABCU9603R1ZM"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="adv-industry" className="block text-xs text-zinc-300 mb-1">Industry</label>
                  <input
                    id="adv-industry"
                    type="text"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="adv-web" className="block text-xs text-zinc-300 mb-1">Website</label>
                <input
                  id="adv-web"
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://brand.example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] disabled:opacity-50 cursor-pointer"
              >
                {user ? 'Register Advertiser Account' : 'Sign In Required to Register'}
              </button>
            </form>
          )}
        </section>

        {/* Campaign Builder */}
        <section className="lg:col-span-7 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#FF3B9A]" />
            <h2 className="font-display text-xl font-bold text-white">Launch New Ad Campaign</h2>
          </div>

          <form onSubmit={handleCreateCampaign} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label htmlFor="camp-name" className="block text-xs text-zinc-300 mb-1">Campaign Title</label>
              <input
                id="camp-name"
                type="text"
                value={campName}
                onChange={(e) => setCampName(e.target.value)}
                placeholder="Festive Premiere Pre-Roll Campaign"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="camp-type" className="block text-xs text-zinc-300 mb-1">Placement Format</label>
              <select
                id="camp-type"
                value={placementType}
                onChange={(e) => setPlacementType(e.target.value as AdPlacementType)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              >
                <option value="pre_roll">Pre-Roll Video Ad (VAST)</option>
                <option value="mid_roll">Mid-Roll Video Ad (VAST)</option>
                <option value="banner">Home / Catalog Banner</option>
                <option value="sponsored_content">Sponsored Content Rail</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="camp-budget" className="block text-xs text-zinc-300 mb-1">Budget (₹)</label>
                <input
                  id="camp-budget"
                  type="number"
                  min={1000}
                  value={budgetRupees}
                  onChange={(e) => setBudgetRupees(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                />
              </div>
              <div>
                <label htmlFor="camp-cpm" className="block text-xs text-zinc-300 mb-1">CPM (₹)</label>
                <input
                  id="camp-cpm"
                  type="number"
                  min={10}
                  value={cpmRupees}
                  onChange={(e) => setCpmRupees(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                />
              </div>
            </div>

            <div>
              <label htmlFor="camp-start" className="block text-xs text-zinc-300 mb-1">Start Date</label>
              <input
                id="camp-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="camp-end" className="block text-xs text-zinc-300 mb-1">End Date</label>
              <input
                id="camp-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="camp-langs" className="block text-xs text-zinc-300 mb-1">Target Languages</label>
              <input
                id="camp-langs"
                type="text"
                value={targetLanguages}
                onChange={(e) => setTargetLanguages(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="camp-genres" className="block text-xs text-zinc-300 mb-1">Target Genres</label>
              <input
                id="camp-genres"
                type="text"
                value={targetGenres}
                onChange={(e) => setTargetGenres(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="camp-limit" className="block text-xs text-zinc-300 mb-1">Impression Limit (Auto-Stop Cap)</label>
              <input
                id="camp-limit"
                type="number"
                min={1000}
                value={impressionLimit}
                onChange={(e) => setImpressionLimit(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
              />
            </div>

            <div>
              <label htmlFor="camp-source" className="block text-xs text-zinc-300 mb-1">Ad Inventory Source</label>
              <select
                id="camp-source"
                value={adSource}
                onChange={(e) => setAdSource(e.target.value as AdSourceType)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              >
                <option value="direct">Direct Sponsor Campaign</option>
                <option value="ad_network">Ad Network / Programmatic (VAST)</option>
              </select>
            </div>

            <div>
              <label htmlFor="camp-creative" className="block text-xs text-zinc-300 mb-1">Banner Image / Video Ad URL (Optional)</label>
              <input
                id="camp-creative"
                type="url"
                value={creativeUrl}
                onChange={(e) => setCreativeUrl(e.target.value)}
                placeholder="https://cdn.example.com/ad-creative.mp4"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="camp-cta-url" className="block text-xs text-zinc-300 mb-1">Landing / Click-Through URL (Optional)</label>
              <input
                id="camp-cta-url"
                type="url"
                value={clickThroughUrl}
                onChange={(e) => setClickThroughUrl(e.target.value)}
                placeholder="https://brand.example.com/offer"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="camp-regions" className="block text-xs text-zinc-300 mb-1">Target Regions</label>
              <input
                id="camp-regions"
                type="text"
                value={targetRegions}
                onChange={(e) => setTargetRegions(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="camp-vast" className="block text-xs text-zinc-300 mb-1">VAST Tag URL (Optional)</label>
              <input
                id="camp-vast"
                type="url"
                value={vastTagUrl}
                onChange={(e) => setVastTagUrl(e.target.value)}
                placeholder="https://adserver.example.com/vast.xml"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div className="sm:col-span-2 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Submit Campaign for Approval
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Campaigns & Genuine Analytics Table */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#FF3B9A]" />
            <h2 className="font-display text-xl font-bold text-white">Campaign Performance &amp; Approvals</h2>
          </div>
          <span className="text-xs text-zinc-400">Genuine view-through &amp; impression metrics</span>
        </div>

        {loading ? (
          <p className="text-sm text-zinc-400">Loading campaigns…</p>
        ) : data && data.campaigns.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400 text-xs">
                  <th className="py-2.5 pr-4 font-medium">Campaign</th>
                  <th className="py-2.5 pr-4 font-medium">Placement · Source</th>
                  <th className="py-2.5 pr-4 font-medium">Budget / Spent</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Requests</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Paid Impressions</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Fill Rate</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Completed</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Clicks</th>
                  <th className="py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {data.campaigns.map((c) => {
                  const reqs = Math.max(c.adRequestsCount || 0, c.impressionsDelivered || 0);
                  const fillRate = reqs > 0 ? ((c.impressionsDelivered / reqs) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={c.id}>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-white">
                          {c.name}{' '}
                          {c.isSampleData && (
                            <span className="text-[10px] font-medium text-[#FF3B9A] ml-1">(Sample)</span>
                          )}
                        </p>
                        <p className="text-xs text-zinc-400">
                          {c.companyName} · {c.startDate} → {c.endDate}
                          {c.impressionLimit ? ` · Cap ${c.impressionLimit.toLocaleString('en-IN')}` : ''}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-[#B8BEC6] capitalize">
                        {c.placementType.replace('_', ' ')} · {(c.adSource || 'direct').replace('_', ' ')}
                      </td>
                      <td className="py-3 pr-4 text-white whitespace-nowrap">
                        {formatInrFromPaise(c.budgetPaise)} /{' '}
                        <span className="text-[#FF3B9A]">{formatInrFromPaise(c.spentPaise)}</span>
                      </td>
                      <td className="py-3 pr-4 text-right text-zinc-400">{reqs.toLocaleString('en-IN')}</td>
                      <td className="py-3 pr-4 text-right text-white font-semibold">
                        {c.impressionsDelivered.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 pr-4 text-right text-[#FF3B9A]">{fillRate}%</td>
                      <td className="py-3 pr-4 text-right text-[#B8BEC6]">
                        {c.completedViews.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 pr-4 text-right text-[#B8BEC6]">
                        {(c.clicksCount || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 uppercase text-[11px] font-semibold text-[#FF3B9A]">
                        {c.status.replace('_', ' ')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-zinc-400">No campaigns submitted yet.</p>
        )}
      </section>

      {/* GST Invoices */}
      {data && data.invoices.length > 0 && (
        <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#FF3B9A]" />
            <h2 className="font-display text-xl font-bold text-white">GST Advertising Invoices</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400 text-xs">
                  <th className="py-2.5 pr-4 font-medium">Invoice #</th>
                  <th className="py-2.5 pr-4 font-medium">Organization</th>
                  <th className="py-2.5 pr-4 font-medium">Base Amount</th>
                  <th className="py-2.5 pr-4 font-medium">GST (18%)</th>
                  <th className="py-2.5 pr-4 font-medium">Total</th>
                  <th className="py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {data.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-3 pr-4 font-mono text-white">{inv.invoiceNumber}</td>
                    <td className="py-3 pr-4 text-[#B8BEC6]">{inv.organizationName}</td>
                    <td className="py-3 pr-4 text-[#B8BEC6]">{formatInrFromPaise(inv.amountPaise)}</td>
                    <td className="py-3 pr-4 text-zinc-400">{formatInrFromPaise(inv.gstPaise)}</td>
                    <td className="py-3 pr-4 font-semibold text-white">{formatInrFromPaise(inv.totalPaise)}</td>
                    <td className="py-3 uppercase text-[11px] font-semibold text-emerald-400">{inv.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
