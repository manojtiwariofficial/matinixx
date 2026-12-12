import {
  AlertCircle,
  Briefcase,
  Calculator,
  CheckCircle2,
  FileCheck2,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { calculatePartnerEquityAndDividend, type PartnerTier } from '../../shared/contracts';
import { useApp } from '../contexts/AppContext';
import {
  formatInrFromPaise,
  platformApiService,
  type PartnerOverviewResponse,
} from '../services/platformApiService';

const PARTNER_TIERS: Array<{
  tier: PartnerTier;
  label: string;
  range: string;
  internalReserveCap: string;
  highlights: string;
}> = [
  {
    tier: 'associate_partner',
    label: 'Associate Partner',
    range: '₹1 – 4.99 Lakh',
    internalReserveCap: '3% Internal Reserve Cap',
    highlights: 'Regional brand campaigns + strictly separated proposed equity subscription track.',
  },
  {
    tier: 'growth_partner',
    label: 'Growth Partner',
    range: '₹5 – 9.99 Lakh',
    internalReserveCap: '5% Internal Reserve Cap',
    highlights: 'Multi-language OTT ad inventory + quarterly financial & governance reporting.',
  },
  {
    tier: 'strategic_partner',
    label: 'Strategic Partner',
    range: '₹10 – 24.99 Lakh',
    internalReserveCap: '7% Internal Reserve Cap',
    highlights: 'Category sponsorship priority + dedicated ad operations & cap-table visibility.',
  },
  {
    tier: 'founding_corporate_partner',
    label: 'Founding Corporate Partner',
    range: '₹25 Lakh+',
    internalReserveCap: '10% Internal Reserve Cap',
    highlights: 'Anchor sponsorship across Originals + founder-level strategic review sessions.',
  },
];

const LEGAL_AGREEMENTS_CHECKLIST = [
  '1. Private Limited Incorporation & MOA/AOA (Companies Act, 2013)',
  '2. Independent Registered Valuer Report (IBBI Certified)',
  '3. Commercial Advertising Services Agreement (GST Taxable)',
  '4. Share Subscription Agreement (SSA) — Capital Account Only',
  '5. Shareholders Agreement (SHA) — Founder 75% Control & Reserved Matters',
  '6. Private Placement Offer Letter (Form PAS-4)',
  '7. Board Resolution & Special Shareholder Resolution (Section 42 / 62)',
  '8. Formal ROC Return of Allotment Filing (Form PAS-3)',
];

export function StrategicPartnerPortalPage() {
  const { user, pushToast } = useApp();
  const [data, setData] = useState<PartnerOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Proposal form
  const [organizationName, setOrganizationName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [tier, setTier] = useState<PartnerTier>('strategic_partner');
  const [adContributionRupees, setAdContributionRupees] = useState('1000000');
  const [equitySubscriptionRupees, setEquitySubscriptionRupees] = useState('1000000');
  const [proposedEquityPercent, setProposedEquityPercent] = useState('2.44');
  const [valuationBasisInr, setValuationBasisInr] = useState('₹4 Cr Illustrative Pre-Money (Subject to Registered Valuer Report)');
  const [submitting, setSubmitting] = useState(false);

  // Interactive Equity Share & Illustrative Dividend Simulator (Matches Blueprint Worked Example)
  const [simPreMoneyInr, setSimPreMoneyInr] = useState('40000000'); // ₹4 Cr
  const [simTotalContributionInr, setSimTotalContributionInr] = useState('2000000'); // ₹20 Lakh
  const [simAdSplitPercent, setSimAdSplitPercent] = useState('50'); // 50% Ad Services / 50% Equity => ₹10L Equity => 2.44%
  const [simDividendPoolInr, setSimDividendPoolInr] = useState('2000000'); // ₹20 Lakh illustrative annual dividend pool => ₹48,800

  const simResult = useMemo(
    () =>
      calculatePartnerEquityAndDividend({
        preMoneyValuationInr: Number(simPreMoneyInr) || 0,
        totalContributionInr: Number(simTotalContributionInr) || 0,
        adServicesSharePercent: Number(simAdSplitPercent) || 0,
        illustrativeAnnualDividendPoolInr: Number(simDividendPoolInr) || 0,
      }),
    [simPreMoneyInr, simTotalContributionInr, simAdSplitPercent, simDividendPoolInr]
  );

  const applySimulatorToForm = () => {
    setTier(simResult.recommendedTier);
    setAdContributionRupees(String(simResult.adServicesContributionInr));
    setEquitySubscriptionRupees(String(simResult.equitySubscriptionInr));
    setProposedEquityPercent(simResult.partnerEquityPercent.toFixed(2));
    setValuationBasisInr(
      `Illustrative Pre-money ₹${(Number(simPreMoneyInr) || 0).toLocaleString('en-IN')} (Subject to Registered Valuer Report)`
    );
    setNotice('Applied simulated split to the Commercial Partnership Proposal form below.');
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiService.getPartnerOverview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Strategic Partner Portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, user]);

  const totalPreviewPaise =
    Math.max(0, Math.round((Number(adContributionRupees) || 0) * 100)) +
    Math.max(0, Math.round((Number(equitySubscriptionRupees) || 0) * 100));

  const handleProposalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!user) {
      setError('Sign in first to submit a Strategic Advertising Partner commercial proposal.');
      return;
    }

    const adPaise = Math.round((Number(adContributionRupees) || 0) * 100);
    const eqPaise = Math.round((Number(equitySubscriptionRupees) || 0) * 100);
    const bps = Math.round((Number(proposedEquityPercent) || 0) * 100);

    if (!organizationName.trim() || !contactPerson.trim() || !contactEmail.trim()) {
      setError('Organization name, contact person, and email are required.');
      return;
    }
    if (adPaise + eqPaise < 10_000_000) {
      setError('Minimum total commercial commitment is ₹1,00,000 (₹1 Lakh).');
      return;
    }
    if (bps < 0 || bps > 2500) {
      setError('Proposed equity percentage must be within the 25.00% Strategic Partner Equity Reserve.');
      return;
    }

    setSubmitting(true);
    try {
      const { partner } = await platformApiService.submitPartnerProposal({
        organizationName: organizationName.trim(),
        contactPerson: contactPerson.trim(),
        contactEmail: contactEmail.trim(),
        tier,
        advertisingServicesContributionPaise: adPaise,
        equitySubscriptionPaise: eqPaise,
        proposedEquityPercentBps: bps,
        valuationBasisInr: valuationBasisInr.trim(),
      });
      setNotice(
        `Proposal recorded for ${partner.organizationName} with status "Proposed / Reserved". No shares are auto-issued; formal legal execution, Board approval, and ROC filings are mandatory.`
      );
      setOrganizationName('');
      pushToast('Strategic Partner proposal submitted', 'success');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit proposal.');
    } finally {
      setSubmitting(false);
    }
  };

  const reserveCap = data?.equityReserveCapPercent ?? 25;
  const reservedPct = data?.reservedEquityPercent ?? 0;
  const reserveFill = Math.min(100, (reservedPct / reserveCap) * 100);

  return (
    <div className="pt-24 pb-16 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#FF3B9A]">
          Proposed Private Limited Company · Governance &amp; Equity Reserve
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#ECEEF0]">
          Strategic Advertising Partner &amp; Equity Program
        </h1>
        <p className="text-sm text-[#B8BEC6]/80 max-w-3xl leading-relaxed">
          Structured commercial partnership combining dedicated OTT advertising services with a strictly separated
          proposed equity subscription track (minimum ₹1,00,000 total commitment, up to 25% proposed Strategic Partner Equity Reserve).
        </p>
      </div>

      {/* Mandatory Legal & Compliance Disclosure */}
      <section className="p-4 rounded-xl bg-[#D8006C]/20 border border-[#D8006C]/70 flex items-start gap-3 text-xs sm:text-sm text-[#ECEEF0]">
        <ShieldAlert className="w-5 h-5 text-[#FF3B9A] shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-semibold text-[#FF3B9A]">Mandatory Corporate &amp; Legal Disclosure: </span>
          {data?.legalNotice ||
            'MATINIXX does not auto-issue shares online, does not guarantee investment returns, and does not promise fixed dividends. Advertising Services Contribution (taxable GST service revenue) and Equity Subscription (capital account) are strictly separated in all books and agreements. Any equity allotment requires formal Private Limited incorporation, registered valuation, definitive SHA/SSA execution, Board resolution, and ROC filing.'}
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

      {/* Partner Tiers (Founder 75% Control · Strategic Partner Pool 25% Cap = 3% + 5% + 7% + 10%) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {PARTNER_TIERS.map((t) => (
          <article key={t.tier} className="p-5 rounded-xl bg-[#0D0D0F] border border-white/10 space-y-2">
            <p className="text-xs font-semibold text-[#FF3B9A] tabular-nums">{t.range} · {t.internalReserveCap}</p>
            <h2 className="font-display text-lg font-bold text-white">{t.label}</h2>
            <p className="text-xs text-[#B8BEC6]/75 leading-relaxed">{t.highlights}</p>
          </article>
        ))}
      </div>

      {/* Interactive Single-Contribution Split, Equity Allocation & Illustrative Dividend Simulator */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Calculator className="w-5 h-5 text-[#FF3B9A]" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Equity Allocation &amp; Illustrative Dividend Simulator
              </h2>
              <p className="text-xs text-zinc-400">
                Formula: Partner Equity % = Equity Subscription ÷ (Pre-Money Valuation + Equity Subscription) × 100 · Single contribution is never double-counted.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={applySimulatorToForm}
            className="px-4 py-2 rounded-lg bg-[#D8006C] text-[#ECEEF0] font-bold text-xs hover:bg-[#F20A7E] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Apply Split to Proposal Form
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="sim-premoney" className="block text-xs text-zinc-300 mb-1">
                Illustrative Pre-Money Valuation (₹)
              </label>
              <input
                id="sim-premoney"
                type="number"
                min={1000000}
                step={500000}
                value={simPreMoneyInr}
                onChange={(e) => setSimPreMoneyInr(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label htmlFor="sim-total" className="block text-xs text-zinc-300 mb-1">
                Total Single Contribution (₹)
              </label>
              <input
                id="sim-total"
                type="number"
                min={100000}
                step={50000}
                value={simTotalContributionInr}
                onChange={(e) => setSimTotalContributionInr(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label htmlFor="sim-split" className="block text-xs text-zinc-300 mb-1">
                Ad Services Allocation ({simAdSplitPercent}% Ad / {100 - (Number(simAdSplitPercent) || 0)}% Equity)
              </label>
              <input
                id="sim-split"
                type="range"
                min={0}
                max={100}
                step={5}
                value={simAdSplitPercent}
                onChange={(e) => setSimAdSplitPercent(e.target.value)}
                className="w-full accent-[#D8006C] mt-2 cursor-pointer"
              />
            </div>
            <div>
              <label htmlFor="sim-divpool" className="block text-xs text-zinc-300 mb-1">
                Illustrative Annual Declared Dividend Pool (₹)
              </label>
              <input
                id="sim-divpool"
                type="number"
                min={0}
                step={100000}
                value={simDividendPoolInr}
                onChange={(e) => setSimDividendPoolInr(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
              />
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="p-3.5 rounded-xl bg-[#000000] border border-white/10">
              <p className="text-[11px] text-zinc-400">Ad Services Line (GST)</p>
              <p className="font-display text-base font-bold text-white mt-1">
                ₹{simResult.adServicesContributionInr.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#000000] border border-white/10">
              <p className="text-[11px] text-zinc-400">Equity Subscription Line</p>
              <p className="font-display text-base font-bold text-[#FF3B9A] mt-1">
                ₹{simResult.equitySubscriptionInr.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#000000] border border-white/10">
              <p className="text-[11px] text-zinc-400">Post-Money Valuation</p>
              <p className="font-display text-base font-bold text-white mt-1">
                ₹{simResult.postMoneyValuationInr.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#000000] border border-[#D8006C]/75">
              <p className="text-[11px] text-zinc-400">Proposed Partner Equity</p>
              <p className="font-display text-xl font-bold text-[#FF3B9A] mt-1">
                {simResult.partnerEquityPercent.toFixed(2)}%
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#000000] border border-white/10">
              <p className="text-[11px] text-zinc-400">Illustrative Dividend / Yr</p>
              <p className="font-display text-lg font-bold text-emerald-400 mt-1">
                ₹{simResult.illustrativeAnnualDividendInr.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#000000] border border-white/10">
              <p className="text-[11px] text-zinc-400">Matched Category</p>
              <p className="text-xs font-semibold text-white mt-1.5 leading-snug">
                {simResult.recommendedTierLabel}
              </p>
            </div>
          </div>
        </div>
        <p className="text-[11px] text-[#B8BEC6]/80">
          Illustrative model only. Actual share pricing requires an IBBI Registered Valuer Report, and dividends are strictly non-guaranteed, payable only from distributable net profits upon Board &amp; Shareholder approval.
        </p>
      </section>

      {/* Reserve Cap Meter + Proposal Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-5">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-[#FF3B9A]" />
            <h2 className="font-display text-xl font-bold text-white">Proposed Equity Reserve Cap</h2>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="text-zinc-400">Proposed / Reserved Allocation</span>
              <span className="font-semibold text-white">
                {reservedPct.toFixed(2)}% / {reserveCap.toFixed(2)}% Cap
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-[#D8006C]" style={{ width: `${reserveFill}%` }} />
            </div>
            <p className="text-xs text-zinc-400">
              Remaining capacity inside the proposed 25% Strategic Partner Equity Reserve:{' '}
              <span className="text-white font-semibold tabular-nums">
                {Math.max(0, reserveCap - reservedPct).toFixed(2)}%
              </span>
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#000000] border border-white/10 space-y-2 text-xs text-[#B8BEC6]">
            <p className="font-semibold text-white">Strict 3-Column Accounting Separation</p>
            <p>1. <strong className="text-white">Advertising Services Contribution</strong> — Billed as GST advertising revenue; funds OTT inventory &amp; operations.</p>
            <p>2. <strong className="text-white">Equity Subscription</strong> — Strictly separated capital-account subscription subject to Companies Act, 2013 compliance.</p>
            <p>3. <strong className="text-white">Total Commercial Commitment</strong> — Combined summary value (minimum ₹1,00,000).</p>
          </div>
        </section>

        <section className="lg:col-span-7 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
          <div className="flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-[#FF3B9A]" />
            <h2 className="font-display text-xl font-bold text-white">Submit Commercial Partnership Proposal</h2>
          </div>

          <form onSubmit={handleProposalSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="sp-org" className="block text-xs text-zinc-300 mb-1">Organization / Entity Name</label>
              <input
                id="sp-org"
                type="text"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="Horizon Media Holdings Pvt Ltd"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="sp-tier" className="block text-xs text-zinc-300 mb-1">Partner Tier</label>
              <select
                id="sp-tier"
                value={tier}
                onChange={(e) => setTier(e.target.value as PartnerTier)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              >
                {PARTNER_TIERS.map((t) => (
                  <option key={t.tier} value={t.tier}>{t.label} ({t.range})</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sp-person" className="block text-xs text-zinc-300 mb-1">Authorized Signatory</label>
              <input
                id="sp-person"
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="sp-email" className="block text-xs text-zinc-300 mb-1">Official Email</label>
              <input
                id="sp-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="sp-ad" className="block text-xs text-zinc-300 mb-1">
                Advertising Services Contribution (₹)
              </label>
              <input
                id="sp-ad"
                type="number"
                min={0}
                value={adContributionRupees}
                onChange={(e) => setAdContributionRupees(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
              />
            </div>

            <div>
              <label htmlFor="sp-eq" className="block text-xs text-zinc-300 mb-1">
                Equity Subscription Amount (₹)
              </label>
              <input
                id="sp-eq"
                type="number"
                min={0}
                value={equitySubscriptionRupees}
                onChange={(e) => setEquitySubscriptionRupees(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
              />
            </div>

            <div>
              <label htmlFor="sp-pct" className="block text-xs text-zinc-300 mb-1">
                Proposed Equity % (Within 25% Cap)
              </label>
              <input
                id="sp-pct"
                type="number"
                min={0}
                max={25}
                step="0.05"
                value={proposedEquityPercent}
                onChange={(e) => setProposedEquityPercent(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
              />
            </div>

            <div>
              <label htmlFor="sp-val" className="block text-xs text-zinc-300 mb-1">Valuation Basis Note</label>
              <input
                id="sp-val"
                type="text"
                value={valuationBasisInr}
                onChange={(e) => setValuationBasisInr(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div className="sm:col-span-2 p-3.5 rounded-xl bg-[#000000] border border-white/10 flex items-center justify-between text-xs">
              <span className="text-zinc-400">Calculated Total Commercial Commitment (Min ₹1,00,000)</span>
              <span className="font-display text-base font-bold text-[#FF3B9A] tabular-nums">
                {formatInrFromPaise(totalPreviewPaise)}
              </span>
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Submitting…' : 'Submit Non-Binding Proposal for Legal Review'}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Strict 3-Column Commercial Separation Table */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
        <div className="flex items-center gap-2">
          <FileCheck2 className="w-5 h-5 text-[#FF3B9A]" />
          <h2 className="font-display text-xl font-bold text-white">
            Strategic Partner Register (Strictly Separated Commercial Lines)
          </h2>
        </div>

        {loading ? (
          <p className="text-sm text-zinc-400">Loading partner register…</p>
        ) : data && data.partners.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400 text-xs">
                  <th className="py-2.5 pr-4 font-medium">Partner / Tier</th>
                  <th className="py-2.5 pr-4 font-medium">Advertising Services Contribution</th>
                  <th className="py-2.5 pr-4 font-medium">Equity Subscription</th>
                  <th className="py-2.5 pr-4 font-medium">Total Commercial Commitment</th>
                  <th className="py-2.5 pr-4 font-medium">Proposed Equity %</th>
                  <th className="py-2.5 font-medium">Allotment Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {data.partners.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-white">
                        {p.organizationName}{' '}
                        {p.isSampleData && (
                          <span className="text-[10px] font-medium text-[#FF3B9A] ml-1">(Sample)</span>
                        )}
                      </p>
                      <p className="text-xs text-zinc-400 capitalize">{p.tier.replace(/_/g, ' ')}</p>
                    </td>
                    <td className="py-3 pr-4 text-[#B8BEC6]">
                      {formatInrFromPaise(p.advertisingServicesContributionPaise)}
                    </td>
                    <td className="py-3 pr-4 text-[#FF3B9A] font-semibold">
                      {formatInrFromPaise(p.equitySubscriptionPaise)}
                    </td>
                    <td className="py-3 pr-4 text-white font-semibold">
                      {formatInrFromPaise(p.totalCommercialCommitmentPaise)}
                    </td>
                    <td className="py-3 pr-4 text-[#B8BEC6]">
                      {(p.proposedEquityPercentBps / 100).toFixed(2)}%
                    </td>
                    <td className="py-3 uppercase text-[11px] font-semibold text-[#FF3B9A]">
                      {p.equityStatus.replace(/_/g, ' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-zinc-400">No partner records yet.</p>
        )}
      </section>

      {/* Founder Control (75%) & 8 Required Legal Agreements Checklist */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#FF3B9A]" />
            <h2 className="font-display text-lg font-bold text-white">Founder Control &amp; Governance Safeguards</h2>
          </div>
          <ul className="space-y-2 text-xs text-[#B8BEC6] leading-relaxed">
            <li>· <strong className="text-white">75% Founder Equity Retention</strong> — Strategic Partner pool is hard-capped at 25% aggregate across all 4 tiers (3% + 5% + 7% + 10%).</li>
            <li>· <strong className="text-white">Operational &amp; Content Independence</strong> — Brand partners never interfere in editorial curation, licensing, or platform algorithms.</li>
            <li>· <strong className="text-white">Private Placement Compliance</strong> — Strictly private commercial invitation under Companies Act, 2013 Section 42/62 (not a public share offering).</li>
            <li>· <strong className="text-white">Zero Double Counting</strong> — A single partner payment is split clearly into GST Advertising Services vs Capital Account Equity Subscription.</li>
          </ul>
        </div>

        <div className="lg:col-span-7 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
          <h2 className="font-display text-lg font-bold text-white">8 Mandatory Legal &amp; Compliance Documents Before Allotment</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#B8BEC6]">
            {LEGAL_AGREEMENTS_CHECKLIST.map((doc) => (
              <div key={doc} className="p-3 rounded-lg bg-[#000000] border border-white/10">
                {doc}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
