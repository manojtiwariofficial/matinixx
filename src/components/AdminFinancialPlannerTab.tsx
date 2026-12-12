import { Calculator, Plus, RotateCcw, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  AVOD_SCENARIO_PRESETS,
  calculateAvodFinancialProjection,
  type AvodFinancialInputs,
  type FinancialScenarioKey,
  type OperatingExpenseCategory,
  type OperatingExpenseRecord,
} from '../../shared/contracts';
import { formatInrFromPaise, platformApiService } from '../services/platformApiService';

interface AdminFinancialPlannerTabProps {
  expenses: OperatingExpenseRecord[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

const EXPENSE_CATEGORIES: Array<{ value: OperatingExpenseCategory; label: string }> = [
  { value: 'video_cdn_delivery', label: 'Video CDN & Delivery' },
  { value: 'content_licensing', label: 'Content Licensing & Rights' },
  { value: 'technology_backend', label: 'Technology & Backend' },
  { value: 'digital_marketing', label: 'Digital Marketing' },
  { value: 'operations_support', label: 'Operations & Support' },
  { value: 'sales_advertiser_mgmt', label: 'Sales & Advertiser Mgmt' },
  { value: 'legal_administration', label: 'Legal & Administration' },
];

export function AdminFinancialPlannerTab({
  expenses,
  onRefresh,
  onToast,
}: AdminFinancialPlannerTabProps) {
  const [scenario, setScenario] = useState<FinancialScenarioKey>('base');
  const [inputs, setInputs] = useState<AvodFinancialInputs>({ ...AVOD_SCENARIO_PRESETS.base });

  // Add/Update Expense Form
  const [expCategory, setExpCategory] = useState<OperatingExpenseCategory>('video_cdn_delivery');
  const [expLabel, setExpLabel] = useState('');
  const [expBudgetRupees, setExpBudgetRupees] = useState('50000');
  const [expActualRupees, setExpActualRupees] = useState('50000');
  const [expNotes, setExpNotes] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const projection = useMemo(() => calculateAvodFinancialProjection(inputs), [inputs]);

  const totalActualMonthlyPaise = useMemo(
    () => expenses.reduce((sum, e) => sum + e.actualSpentPaise, 0),
    [expenses]
  );
  const totalBudgetMonthlyPaise = useMemo(
    () => expenses.reduce((sum, e) => sum + e.monthlyBudgetPaise, 0),
    [expenses]
  );

  const applyScenario = (key: FinancialScenarioKey) => {
    setScenario(key);
    setInputs({ ...AVOD_SCENARIO_PRESETS[key] });
  };

  const syncExpensesToCalculator = () => {
    const rupees = Math.round(totalActualMonthlyPaise / 100);
    setInputs((prev) => ({ ...prev, monthlyOperatingExpensesInr: rupees }));
    onToast(`Synced ₹${rupees.toLocaleString('en-IN')}/mo operating expenses into P&L Calculator`, 'info');
  };

  const updateField = (key: keyof AvodFinancialInputs, raw: string) => {
    const val = Number(raw);
    setInputs((prev) => ({ ...prev, [key]: Number.isFinite(val) ? val : 0 }));
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = expLabel.trim() || EXPENSE_CATEGORIES.find((c) => c.value === expCategory)?.label || 'Operating Cost';
    const budgetPaise = Math.max(0, Math.round((Number(expBudgetRupees) || 0) * 100));
    const actualPaise = Math.max(0, Math.round((Number(expActualRupees) || 0) * 100));
    setSavingExp(true);
    try {
      await platformApiService.upsertOperatingExpense({
        category: expCategory,
        departmentLabel: label,
        monthlyBudgetPaise: budgetPaise,
        actualSpentPaise: actualPaise,
        notes: expNotes.trim() || undefined,
      });
      setExpLabel('');
      setExpNotes('');
      onToast('Operating expense saved', 'success');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save expense', 'error');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await platformApiService.deleteOperatingExpense(id);
      onToast('Expense entry removed', 'info');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to delete expense', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Interactive MATINIXX AVOD Revenue, P&L & Watch-and-Earn Calculator */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Calculator className="w-5 h-5 text-[#FF3B9A] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                MATINIXX AVOD Revenue, Operating P&amp;L &amp; Watch-and-Earn Calculator
              </h2>
              <p className="text-xs text-zinc-400">
                Real-time deterministic planning model (Conservative / Base / Optimistic). Planning assumptions only — not guaranteed revenue or payout rates.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(['conservative', 'base', 'optimistic'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => applyScenario(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer whitespace-nowrap ${
                  scenario === key
                    ? 'bg-[#D8006C] text-[#ECEEF0]'
                    : 'bg-white/10 text-[#B8BEC6] hover:text-white'
                }`}
              >
                {key}
              </button>
            ))}
            <button
              type="button"
              onClick={() => applyScenario('base')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-zinc-300 hover:text-white cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Base
            </button>
          </div>
        </div>

        {/* Inputs Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { key: 'monthlyActiveUsers', label: 'Monthly Active Users (MAU)' },
            { key: 'avgViewingHoursPerUser', label: 'Viewing Hrs / User' },
            { key: 'videoAdsPerHour', label: 'Video Ads / Hour' },
            { key: 'videoFillRatePercent', label: 'Video Fill Rate (%)' },
            { key: 'videoEcpmInr', label: 'Video eCPM (₹)' },
            { key: 'bannerFillRatePercent', label: 'Banner Fill Rate (%)' },
            { key: 'bannerEcpmInr', label: 'Banner eCPM (₹)' },
            { key: 'directSponsorsPerMonth', label: 'Direct Sponsors / Mo' },
            { key: 'avgDirectCampaignPriceInr', label: 'Avg Sponsor Price (₹)' },
            { key: 'monthlyOperatingExpensesInr', label: 'Monthly Expenses (₹)' },
            { key: 'rewardPoolPercent', label: 'Watch & Earn Pool (<=25%)' },
            { key: 'streamingCostPerHourInr', label: 'CDN Cost / Watch Hr (₹)' },
          ].map((f) => (
            <div key={f.key}>
              <label htmlFor={`calc-${f.key}`} className="block text-[11px] text-zinc-400 mb-1 truncate">
                {f.label}
              </label>
              <input
                id={`calc-${f.key}`}
                type="number"
                step={f.key === 'streamingCostPerHourInr' ? '0.05' : '1'}
                min={0}
                max={f.key === 'rewardPoolPercent' ? 25 : undefined}
                value={inputs[f.key as keyof AvodFinancialInputs]}
                onChange={(e) => updateField(f.key as keyof AvodFinancialInputs, e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono tabular-nums"
              />
            </div>
          ))}
        </div>

        {/* Live Outputs Matrix */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums pt-2">
          <div className="p-4 rounded-xl bg-[#000000] border border-white/10">
            <p className="text-[11px] text-zinc-400">Video Ad Revenue ({projection.paidVideoImpressions.toLocaleString('en-IN')} imp.)</p>
            <p className="font-display text-lg font-bold text-white mt-1">
              ₹{projection.videoAdRevenueInr.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              From {projection.videoAdRequests.toLocaleString('en-IN')} requests
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#000000] border border-white/10">
            <p className="text-[11px] text-zinc-400">Banner Ad Revenue ({projection.paidBannerImpressions.toLocaleString('en-IN')} imp.)</p>
            <p className="font-display text-lg font-bold text-white mt-1">
              ₹{projection.bannerAdRevenueInr.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              From {projection.bannerAdRequests.toLocaleString('en-IN')} requests
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#000000] border border-white/10">
            <p className="text-[11px] text-zinc-400">Direct Sponsorship Revenue</p>
            <p className="font-display text-lg font-bold text-[#FF3B9A] mt-1">
              ₹{projection.directSponsorshipRevenueInr.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Total Gross: ₹{projection.totalGrossRevenueInr.toLocaleString('en-IN')}/mo
            </p>
          </div>

          <div
            className={`p-4 rounded-xl bg-[#000000] border ${
              projection.isProfitable ? 'border-emerald-500/40' : 'border-rose-500/40'
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-zinc-400">Estimated Monthly Operating Result</p>
              {projection.isProfitable ? (
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              ) : (
                <TrendingDown className="w-4 h-4 text-rose-400" />
              )}
            </div>
            <p
              className={`font-display text-xl font-bold mt-1 ${
                projection.isProfitable ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {projection.estimatedOperatingResultInr < 0 ? '-' : '+'}₹
              {Math.abs(projection.estimatedOperatingResultInr).toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {projection.isProfitable ? 'Operating Surplus' : 'Operating Loss'} · Annual{' '}
              {projection.annualOperatingResultInr < 0 ? '-' : '+'}₹
              {Math.abs(projection.annualOperatingResultInr).toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {/* Break-Even, Streaming CDN Benchmark & Watch & Earn Rate Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 tabular-nums">
          <div className="p-4 rounded-xl bg-[#000000] border border-white/10">
            <p className="text-[11px] text-zinc-400">Break-Even Target (+15% Safety Buffer)</p>
            <p className="font-display text-base font-bold text-white mt-1">
              ₹{projection.breakEvenTargetWith15BufferInr.toLocaleString('en-IN')} / mo
            </p>
            <p className="text-[11px] text-[#FF3B9A] mt-0.5">
              {projection.revenueGapToBreakEvenInr > 0
                ? `Gap to break-even: ₹${projection.revenueGapToBreakEvenInr.toLocaleString('en-IN')}`
                : 'Above break-even threshold'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#000000] border border-white/10">
            <p className="text-[11px] text-zinc-400">Streaming Cost Benchmark</p>
            <p className="font-display text-base font-bold text-white mt-1">
              ₹{projection.estimatedStreamingCdnCostInr.toLocaleString('en-IN')} / mo
            </p>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {projection.totalWatchHours.toLocaleString('en-IN')} watch hrs × ₹{inputs.streamingCostPerHourInr}/hr
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#000000] border border-white/10">
            <p className="text-[11px] text-zinc-400">
              Watch &amp; Earn Dynamic Pool ({projection.cappedRewardPoolPercent}% Cap)
            </p>
            <p className="font-display text-base font-bold text-[#FF3B9A] mt-1">
              ₹{projection.estimatedWatchEarnPoolInr.toLocaleString('en-IN')} / mo
            </p>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Est. Rate: ₹{projection.estimatedRewardRateInrPerMin.toFixed(6)} / eligible min
            </p>
          </div>
        </div>
      </section>

      {/* Monthly Operating Expenses Manager (7 Blueprint Departments) */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Monthly Operating Expenses Ledger (7 Blueprint Departments)
            </h2>
            <p className="text-xs text-zinc-400 tabular-nums mt-0.5">
              Budgeted: <span className="text-white font-semibold">{formatInrFromPaise(totalBudgetMonthlyPaise)}/mo</span> ·
              Actual Logged: <span className="text-[#FF3B9A] font-semibold">{formatInrFromPaise(totalActualMonthlyPaise)}/mo</span> ·
              Annualized: <span className="text-white font-semibold">{formatInrFromPaise(totalActualMonthlyPaise * 12)}/yr</span>
            </p>
          </div>
          <button
            type="button"
            onClick={syncExpensesToCalculator}
            className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            Sync Actuals to P&amp;L Calculator
          </button>
        </div>

        {/* Add Expense Row */}
        <form onSubmit={handleSaveExpense} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div>
            <label htmlFor="exp-cat" className="block text-[11px] text-zinc-400 mb-1">Department</label>
            <select
              id="exp-cat"
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as OperatingExpenseCategory)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="exp-label" className="block text-[11px] text-zinc-400 mb-1">Line Item Description</label>
            <input
              id="exp-label"
              type="text"
              value={expLabel}
              onChange={(e) => setExpLabel(e.target.value)}
              placeholder="Bunny Stream CDN Overage"
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            />
          </div>
          <div>
            <label htmlFor="exp-budget" className="block text-[11px] text-zinc-400 mb-1">Monthly Budget (₹)</label>
            <input
              id="exp-budget"
              type="number"
              min={0}
              value={expBudgetRupees}
              onChange={(e) => setExpBudgetRupees(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
            />
          </div>
          <div>
            <label htmlFor="exp-actual" className="block text-[11px] text-zinc-400 mb-1">Actual Spent (₹)</label>
            <input
              id="exp-actual"
              type="number"
              min={0}
              value={expActualRupees}
              onChange={(e) => setExpActualRupees(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
            />
          </div>
          <div>
            <label htmlFor="exp-notes" className="block text-[11px] text-zinc-400 mb-1">Audit Note</label>
            <input
              id="exp-notes"
              type="text"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              placeholder="Invoice ref / notes"
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={savingExp}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#D8006C] text-[#ECEEF0] font-bold text-xs hover:bg-[#F20A7E] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Expense
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-zinc-400">
                <th className="py-2 pr-3">Department / Line Item</th>
                <th className="py-2 pr-3">Month</th>
                <th className="py-2 pr-3 text-right">Budget</th>
                <th className="py-2 pr-3 text-right">Actual Spent</th>
                <th className="py-2 pr-3">Notes</th>
                <th className="py-2 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] tabular-nums">
              {expenses.map((exp) => (
                <tr key={exp.id}>
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-white">{exp.departmentLabel}</p>
                    <p className="text-[11px] text-zinc-500">
                      {exp.category.replace(/_/g, ' ')}
                      {exp.isPlanningDefault ? ' · Blueprint Base Assumption' : ''}
                    </p>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-zinc-400">{exp.monthKey}</td>
                  <td className="py-2.5 pr-3 text-right text-[#B8BEC6]">{formatInrFromPaise(exp.monthlyBudgetPaise)}</td>
                  <td className="py-2.5 pr-3 text-right text-white font-semibold">{formatInrFromPaise(exp.actualSpentPaise)}</td>
                  <td className="py-2.5 pr-3 text-zinc-400 max-w-xs truncate">{exp.notes}</td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      aria-label={`Delete expense ${exp.departmentLabel}`}
                      onClick={() => void handleDeleteExpense(exp.id)}
                      className="p-1.5 rounded bg-white/5 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
