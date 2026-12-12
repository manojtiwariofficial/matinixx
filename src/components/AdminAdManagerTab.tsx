import { Clock, Megaphone, Plus } from 'lucide-react';
import React, { useState } from 'react';
import type {
  AdCampaignRecord,
  AdManagerMetricsSummary,
  AdPlacementType,
  AdSourceType,
  AdvertiserProfileRecord,
} from '../../shared/contracts';
import { formatInrFromPaise, platformApiService } from '../services/platformApiService';

interface AdminAdManagerTabProps {
  adSummary?: AdManagerMetricsSummary;
  campaigns: AdCampaignRecord[];
  advertisers: AdvertiserProfileRecord[];
  busyAction: string | null;
  onDecision: (id: string, status: 'active' | 'paused' | 'rejected') => Promise<void>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
  onOpenAdBreakManager?: () => void;
}

export function AdminAdManagerTab({
  adSummary,
  campaigns,
  advertisers,
  busyAction,
  onDecision,
  onRefresh,
  onToast,
  onOpenAdBreakManager,
}: AdminAdManagerTabProps) {
  const [name, setName] = useState('');
  const [advertiserId, setAdvertiserId] = useState(advertisers[0]?.id || '');
  const [placementType, setPlacementType] = useState<AdPlacementType>('pre_roll');
  const [adSource, setAdSource] = useState<AdSourceType>('direct');
  const [budgetRupees, setBudgetRupees] = useState('25000');
  const [cpmRupees, setCpmRupees] = useState('60');
  const [impressionLimit, setImpressionLimit] = useState('150000');
  const [mediaUrl, setMediaUrl] = useState('');
  const [clickThroughUrl, setClickThroughUrl] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Explore Offer');
  const [targetGenres, setTargetGenres] = useState('Action, Drama, Thriller');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [creating, setCreating] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    const budgetVal = Number(budgetRupees);
    const cpmVal = Number(cpmRupees);
    const limitVal = Number(impressionLimit);
    if (!name.trim() || !Number.isFinite(budgetVal) || budgetVal < 5000 || !Number.isFinite(cpmVal) || cpmVal < 10) {
      setFormErr('Enter a campaign name, budget (min ₹5,000), and valid CPM (min ₹10).');
      return;
    }
    setCreating(true);
    try {
      const isBanner = placementType === 'banner' || placementType === 'sponsored_content';
      await platformApiService.createAdminDirectCampaign({
        advertiserId: advertiserId || advertisers[0]?.id,
        name: name.trim(),
        placementType,
        adSource,
        budgetPaise: Math.round(budgetVal * 100),
        cpmPaise: Math.round(cpmVal * 100),
        impressionLimit: Number.isFinite(limitVal) && limitVal > 0 ? Math.floor(limitVal) : undefined,
        startDate,
        endDate,
        targetGenres: targetGenres.split(',').map((g) => g.trim()).filter(Boolean),
        bannerImageUrl: isBanner ? mediaUrl.trim() || undefined : undefined,
        videoAdUrl: !isBanner ? mediaUrl.trim() || undefined : undefined,
        clickThroughUrl: clickThroughUrl.trim() || undefined,
        ctaLabel: ctaLabel.trim() || 'Learn More',
        autoActivate: true,
      });
      setName('');
      setMediaUrl('');
      setClickThroughUrl('');
      onToast('Ad campaign created and activated in live Ad Server', 'success');
      await onRefresh();
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Unable to create campaign.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Advertising Management > Video Ad Break Manager Direct Launch Bar */}
      {onOpenAdBreakManager && (
        <section className="p-4 rounded-2xl bg-[#0D0D0F] border border-[#D8006C]/75 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D8006C]/25 border border-[#D8006C]/75 text-[#FF3B9A] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">Video Ad Break Manager</h2>
              <p className="text-xs text-zinc-400">
                Configure Global 10-minute Automatic intervals, Custom HH:MM:SS timestamps, Hybrid schedules, and break-level campaign assignments.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAdBreakManager}
            className="px-4 py-2 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            Open Video Ad Break Manager
          </button>
        </section>
      )}

      {/* Separate Ad Telemetry Summary (Blueprint Section 5: Requests != Paid Impressions) */}
      {adSummary && (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 tabular-nums">
          <article className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10">
            <p className="text-[11px] text-zinc-400">Total Ad Requests</p>
            <p className="font-display text-lg font-bold text-white mt-1">
              {adSummary.totalAdRequests.toLocaleString('en-IN')}
            </p>
          </article>
          <article className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10">
            <p className="text-[11px] text-zinc-400">Paid Impressions</p>
            <p className="font-display text-lg font-bold text-[#FF3B9A] mt-1">
              {adSummary.totalPaidImpressions.toLocaleString('en-IN')}
            </p>
          </article>
          <article className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10">
            <p className="text-[11px] text-zinc-400">Average Fill Rate</p>
            <p className="font-display text-lg font-bold text-white mt-1">
              {adSummary.averageFillRatePercent.toFixed(1)}%
            </p>
          </article>
          <article className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10">
            <p className="text-[11px] text-zinc-400">Completed Views</p>
            <p className="font-display text-lg font-bold text-white mt-1">
              {adSummary.totalCompletedViews.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">{adSummary.completionRatePercent}% VTR</p>
          </article>
          <article className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10">
            <p className="text-[11px] text-zinc-400">Total Clicks</p>
            <p className="font-display text-lg font-bold text-white mt-1">
              {adSummary.totalClicks.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">{adSummary.clickThroughRatePercent}% CTR</p>
          </article>
          <article className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10">
            <p className="text-[11px] text-zinc-400">Ad Revenue (Direct / Net)</p>
            <p className="font-display text-lg font-bold text-emerald-400 mt-1">
              {formatInrFromPaise(adSummary.totalAdRevenuePaise)}
            </p>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Direct {formatInrFromPaise(adSummary.directAdRevenuePaise)}
            </p>
          </article>
        </section>
      )}

      {/* Admin Direct / Ad-Network Campaign Creator */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
        <div className="flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-[#FF3B9A]" />
          <div>
            <h2 className="font-display text-lg font-bold text-white">Create &amp; Activate Live Ad Campaign</h2>
            <p className="text-xs text-zinc-400">
              Publishes directly into the MATINIXX Ad Server for Home Page Banners, Pre-Roll, and Mid-Roll slots with automatic impression cap enforcement.
            </p>
          </div>
        </div>

        {formErr && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">{formErr}</div>
        )}

        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="adm-ad-name" className="block text-xs text-zinc-300 mb-1">Campaign Title</label>
            <input
              id="adm-ad-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Diwali Cinema Takeover Pre-Roll"
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            />
          </div>

          <div>
            <label htmlFor="adm-ad-placement" className="block text-xs text-zinc-300 mb-1">Placement</label>
            <select
              id="adm-ad-placement"
              value={placementType}
              onChange={(e) => setPlacementType(e.target.value as AdPlacementType)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            >
              <option value="pre_roll">Video Pre-Roll</option>
              <option value="mid_roll">Video Mid-Roll</option>
              <option value="banner">Home Page Banner</option>
              <option value="sponsored_content">Sponsored Content</option>
            </select>
          </div>

          <div>
            <label htmlFor="adm-ad-source" className="block text-xs text-zinc-300 mb-1">Inventory Source</label>
            <select
              id="adm-ad-source"
              value={adSource}
              onChange={(e) => setAdSource(e.target.value as AdSourceType)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            >
              <option value="direct">Direct Sponsor</option>
              <option value="ad_network">Ad Network (VAST/GAM)</option>
            </select>
          </div>

          <div>
            <label htmlFor="adm-ad-budget" className="block text-xs text-zinc-300 mb-1">Budget (₹)</label>
            <input
              id="adm-ad-budget"
              type="number"
              min={5000}
              value={budgetRupees}
              onChange={(e) => setBudgetRupees(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
            />
          </div>

          <div>
            <label htmlFor="adm-ad-cpm" className="block text-xs text-zinc-300 mb-1">eCPM (₹)</label>
            <input
              id="adm-ad-cpm"
              type="number"
              min={10}
              value={cpmRupees}
              onChange={(e) => setCpmRupees(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
            />
          </div>

          <div>
            <label htmlFor="adm-ad-cap" className="block text-xs text-zinc-300 mb-1">Impression Limit</label>
            <input
              id="adm-ad-cap"
              type="number"
              min={1000}
              value={impressionLimit}
              onChange={(e) => setImpressionLimit(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
            />
          </div>

          <div>
            <label htmlFor="adm-ad-adv" className="block text-xs text-zinc-300 mb-1">Advertiser Account</label>
            <select
              id="adm-ad-adv"
              value={advertiserId}
              onChange={(e) => setAdvertiserId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            >
              {advertisers.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.companyName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="adm-ad-start" className="block text-xs text-zinc-300 mb-1">Start Date</label>
            <input
              id="adm-ad-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            />
          </div>

          <div>
            <label htmlFor="adm-ad-end" className="block text-xs text-zinc-300 mb-1">End Date</label>
            <input
              id="adm-ad-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            />
          </div>

          <div>
            <label htmlFor="adm-ad-media" className="block text-xs text-zinc-300 mb-1">Creative URL (MP4 / Banner)</label>
            <input
              id="adm-ad-media"
              type="url"
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              placeholder="https://cdn.example.com/ad.mp4"
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            />
          </div>

          <div>
            <label htmlFor="adm-ad-url" className="block text-xs text-zinc-300 mb-1">Click-Through URL</label>
            <input
              id="adm-ad-url"
              type="text"
              value={clickThroughUrl}
              onChange={(e) => setClickThroughUrl(e.target.value)}
              placeholder="/advertiser or https://..."
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="adm-ad-genres" className="block text-xs text-zinc-300 mb-1">Target Genres</label>
            <input
              id="adm-ad-genres"
              type="text"
              value={targetGenres}
              onChange={(e) => setTargetGenres(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            />
          </div>

          <div>
            <label htmlFor="adm-ad-cta" className="block text-xs text-zinc-300 mb-1">CTA Button Label</label>
            <input
              id="adm-ad-cta"
              type="text"
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#D8006C] text-[#ECEEF0] font-bold text-xs hover:bg-[#F20A7E] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {creating ? 'Creating…' : 'Create & Activate Ad'}
            </button>
          </div>
        </form>
      </section>

      {/* Campaign Queue with Separate Requests / Paid Impressions / Fill Rate / Clicks */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-white">Campaign Inventory &amp; Moderation Queue</h2>
          <p className="text-xs text-zinc-400">
            Requests and Paid Impressions are logged separately · Duplicate events are rejected idempotently
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-zinc-400">
                <th className="py-2 pr-3">Campaign / Brand</th>
                <th className="py-2 pr-3">Placement · Source</th>
                <th className="py-2 pr-3 text-right">Requests</th>
                <th className="py-2 pr-3 text-right">Paid Imp.</th>
                <th className="py-2 pr-3 text-right">Fill %</th>
                <th className="py-2 pr-3 text-right">Clicks</th>
                <th className="py-2 pr-3 text-right">Spent / Budget</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] tabular-nums">
              {campaigns.map((c) => {
                const reqs = Math.max(c.adRequestsCount || 0, c.impressionsDelivered || 0);
                const fill = reqs > 0 ? ((c.impressionsDelivered / reqs) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-white">{c.name}</p>
                      <p className="text-zinc-400">
                        {c.companyName}
                        {c.impressionLimit ? ` · Cap ${c.impressionLimit.toLocaleString('en-IN')}` : ''}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 capitalize text-[#B8BEC6]">
                      {c.placementType.replace('_', ' ')} · {(c.adSource || 'direct').replace('_', ' ')}
                    </td>
                    <td className="py-2.5 pr-3 text-right text-zinc-400">{reqs.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 pr-3 text-right text-white font-semibold">
                      {c.impressionsDelivered.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 pr-3 text-right text-[#FF3B9A]">{fill}%</td>
                    <td className="py-2.5 pr-3 text-right text-[#B8BEC6]">
                      {(c.clicksCount || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 pr-3 text-right text-white whitespace-nowrap">
                      {formatInrFromPaise(c.spentPaise)} / {formatInrFromPaise(c.budgetPaise)}
                    </td>
                    <td className="py-2.5 pr-3 uppercase font-semibold text-[#FF3B9A]">{c.status}</td>
                    <td className="py-2.5 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction === c.id}
                        onClick={() => void onDecision(c.id, 'active')}
                        className="px-2.5 py-1 rounded bg-[#D8006C] text-[#ECEEF0] font-bold cursor-pointer whitespace-nowrap"
                      >
                        Activate
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === c.id}
                        onClick={() => void onDecision(c.id, 'paused')}
                        className="px-2.5 py-1 rounded bg-white/10 text-white cursor-pointer"
                      >
                        Pause
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === c.id}
                        onClick={() => void onDecision(c.id, 'rejected')}
                        className="px-2.5 py-1 rounded bg-rose-600 text-white cursor-pointer"
                      >
                        Reject
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
