import { AlertTriangle, BarChart3, Download, RefreshCw } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import type {
  AdBreakAnalyticsReport,
  AdBreakCatalogItem,
  AdBreakSource,
  VideoAdPlacementType,
} from '../../../shared/contracts';
import { formatInrFromPaise, platformApiService } from '../../services/platformApiService';

interface AdBreakAnalyticsPanelProps {
  catalog: AdBreakCatalogItem[];
  onToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

type DatePeriod = 'today' | 'yesterday' | 'last_7d' | 'last_30d' | 'custom';

export function AdBreakAnalyticsPanel({ catalog, onToast }: AdBreakAnalyticsPanelProps) {
  const [period, setPeriod] = useState<DatePeriod>('last_30d');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [contentId, setContentId] = useState('');
  const [placementType, setPlacementType] = useState<'' | VideoAdPlacementType>('');
  const [breakSource, setBreakSource] = useState<'' | AdBreakSource>('');

  const [report, setReport] = useState<AdBreakAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'csv' | 'excel_csv' | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await platformApiService.getAdBreakAnalytics({
        period,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        contentId: contentId || undefined,
        placementType: placementType || undefined,
        breakSource: breakSource || undefined,
      });
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Video Ad Break analytics.');
    } finally {
      setLoading(false);
    }
  }, [period, startDate, endDate, contentId, placementType, breakSource]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const handleExport = async (format: 'csv' | 'excel_csv') => {
    setExporting(format);
    setError(null);
    try {
      await platformApiService.downloadAdBreakAnalyticsCsv({
        period,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        contentId: contentId || undefined,
        placementType: placementType || undefined,
        breakSource: breakSource || undefined,
        format,
      });
      onToast(
        format === 'excel_csv' ? 'Exported Excel-compatible CSV ad break report' : 'Exported CSV ad break report',
        'success'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export ad break analytics.');
    } finally {
      setExporting(null);
    }
  };

  const s = report?.summary;

  return (
    <div className="space-y-6">
      {/* Filter & Export Controls */}
      <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-5 h-5 text-[#FF3B9A]" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Video Ad Break Delivery &amp; Revenue Reports
              </h2>
              <p className="text-xs text-zinc-400">
                Scheduled Breaks, Ad Requests, Filled Requests, Verified Impressions, Skips, and Revenue are tracked strictly separately.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('csv')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#FF3B9A]" />
              {exporting === 'csv' ? 'Exporting…' : 'Export CSV'}
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('excel_csv')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#D8006C] hover:bg-[#F20A7E] text-xs font-bold text-[#ECEEF0] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting === 'excel_csv' ? 'Exporting…' : 'Export Excel CSV'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label htmlFor="ab-period" className="block text-[11px] text-zinc-400 mb-1">
              Date Range
            </label>
            <select
              id="ab-period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as DatePeriod)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            >
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="last_7d">Last 7 Days</option>
              <option value="last_30d">Last 30 Days</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {period === 'custom' && (
            <>
              <div>
                <label htmlFor="ab-start" className="block text-[11px] text-zinc-400 mb-1">
                  Start Date
                </label>
                <input
                  id="ab-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                />
              </div>
              <div>
                <label htmlFor="ab-end" className="block text-[11px] text-zinc-400 mb-1">
                  End Date
                </label>
                <input
                  id="ab-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                />
              </div>
            </>
          )}

          <div>
            <label htmlFor="ab-content" className="block text-[11px] text-zinc-400 mb-1">
              Video / Episode
            </label>
            <select
              id="ab-content"
              value={contentId}
              onChange={(e) => setContentId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            >
              <option value="">All Catalog Videos</option>
              {catalog.map((c) => (
                <option key={c.content_id} value={c.content_id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ab-placement" className="block text-[11px] text-zinc-400 mb-1">
              Placement Type
            </label>
            <select
              id="ab-placement"
              value={placementType}
              onChange={(e) => setPlacementType(e.target.value as '' | VideoAdPlacementType)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            >
              <option value="">All Placements</option>
              <option value="pre_roll">Pre-Roll</option>
              <option value="mid_roll">Mid-Roll</option>
              <option value="post_roll">Post-Roll</option>
            </select>
          </div>

          <div>
            <label htmlFor="ab-source" className="block text-[11px] text-zinc-400 mb-1">
              Break Source
            </label>
            <select
              id="ab-source"
              value={breakSource}
              onChange={(e) => setBreakSource(e.target.value as '' | AdBreakSource)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            >
              <option value="">Automatic + Custom</option>
              <option value="automatic">Automatic Only</option>
              <option value="custom">Custom Only</option>
            </select>
          </div>
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && <p className="text-xs text-zinc-400">Loading ad break analytics…</p>}

      {!loading && s && report && (
        <>
          {/* Distinct Delivery Funnel & Revenue KPIs (STEP 09) */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 tabular-nums">
            <article className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10">
              <p className="text-[11px] text-zinc-400">Scheduled Breaks</p>
              <p className="font-display text-lg font-bold text-white mt-1">
                {s.scheduledAdBreaks.toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Auto {s.automaticBreakCount} · Custom {s.customBreakCount}
              </p>
            </article>

            <article className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10">
              <p className="text-[11px] text-zinc-400">Ad Requests</p>
              <p className="font-display text-lg font-bold text-white mt-1">
                {s.adRequests.toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Filled {s.filledAdRequests.toLocaleString('en-IN')} ({s.adFillRatePercent.toFixed(1)}%)
              </p>
            </article>

            <article className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10">
              <p className="text-[11px] text-zinc-400">Verified Impressions</p>
              <p className="font-display text-lg font-bold text-[#FF3B9A] mt-1">
                {s.verifiedImpressions.toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Completed {s.completedAds.toLocaleString('en-IN')} ({s.adCompletionRatePercent.toFixed(1)}%)
              </p>
            </article>

            <article className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10">
              <p className="text-[11px] text-zinc-400">Unfilled / Skipped / Errors</p>
              <p className="font-display text-lg font-bold text-[#FF3B9A] mt-1">
                {s.unfilledAdBreaks.toLocaleString('en-IN')} / {s.skippedAds.toLocaleString('en-IN')} / {s.playbackErrors}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Skip Rate {s.skipRatePercent.toFixed(1)}% · Freq Cap {s.frequencyCappedCount}
              </p>
            </article>

            <article className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10">
              <p className="text-[11px] text-zinc-400">Estimated / Collected Rev</p>
              <p className="font-display text-lg font-bold text-emerald-400 mt-1">
                {formatInrFromPaise(s.estimatedRevenuePaise)}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Collected {formatInrFromPaise(s.collectedRevenuePaise)}
              </p>
            </article>
          </section>

          {/* Video-wise Ad Performance Table */}
          <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
            <h3 className="font-display text-base font-bold text-white">Video-Wise Ad Break Performance</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-zinc-400">
                    <th className="py-2 pr-3">Video / Episode</th>
                    <th className="py-2 pr-3">Mode</th>
                    <th className="py-2 pr-3 text-right">Configured Breaks</th>
                    <th className="py-2 pr-3 text-right">Requests</th>
                    <th className="py-2 pr-3 text-right">Filled</th>
                    <th className="py-2 pr-3 text-right">Unfilled</th>
                    <th className="py-2 pr-3 text-right">Verified Imp.</th>
                    <th className="py-2 pr-3 text-right">Completed</th>
                    <th className="py-2 text-right">Est. Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] tabular-nums">
                  {report.contentPerformance.map((row) => (
                    <tr key={row.contentId}>
                      <td className="py-2.5 pr-3 font-medium text-white">{row.title}</td>
                      <td className="py-2.5 pr-3 uppercase text-[#FF3B9A] font-semibold">{row.placementMode}</td>
                      <td className="py-2.5 pr-3 text-right text-[#B8BEC6]">{row.configuredBreaks}</td>
                      <td className="py-2.5 pr-3 text-right text-zinc-300">{row.requests.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 pr-3 text-right text-white">{row.filled.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 pr-3 text-right text-[#FF3B9A]">{row.unfilled.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 pr-3 text-right text-[#FF3B9A] font-semibold">
                        {row.verifiedImpressions.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-zinc-300">{row.completed.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 text-right text-emerald-400 font-semibold">
                        {formatInrFromPaise(row.estimatedRevenuePaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Campaign-wise Ad Performance Table */}
          <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
            <h3 className="font-display text-base font-bold text-white">Campaign-Wise Delivery Telemetry</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-zinc-400">
                    <th className="py-2 pr-3">Campaign</th>
                    <th className="py-2 pr-3">Placement</th>
                    <th className="py-2 pr-3 text-right">Requests</th>
                    <th className="py-2 pr-3 text-right">Filled</th>
                    <th className="py-2 pr-3 text-right">Verified Imp.</th>
                    <th className="py-2 pr-3 text-right">Completed</th>
                    <th className="py-2 pr-3 text-right">Skipped</th>
                    <th className="py-2 pr-3 text-right">Clicks</th>
                    <th className="py-2 text-right">Est. Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] tabular-nums">
                  {report.campaignPerformance.length > 0 ? (
                    report.campaignPerformance.map((row) => (
                      <tr key={row.campaignId}>
                        <td className="py-2.5 pr-3">
                          <p className="font-medium text-white">{row.campaignName}</p>
                          <p className="text-[11px] text-zinc-400">{row.companyName}</p>
                        </td>
                        <td className="py-2.5 pr-3 capitalize text-[#B8BEC6]">{row.placementType.replace('_', ' ')}</td>
                        <td className="py-2.5 pr-3 text-right text-zinc-300">{row.requests.toLocaleString('en-IN')}</td>
                        <td className="py-2.5 pr-3 text-right text-white">{row.filled.toLocaleString('en-IN')}</td>
                        <td className="py-2.5 pr-3 text-right text-[#FF3B9A] font-semibold">
                          {row.verifiedImpressions.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 pr-3 text-right text-zinc-300">{row.completed.toLocaleString('en-IN')}</td>
                        <td className="py-2.5 pr-3 text-right text-[#FF3B9A]">{row.skipped.toLocaleString('en-IN')}</td>
                        <td className="py-2.5 pr-3 text-right text-zinc-300">{row.clicks.toLocaleString('en-IN')}</td>
                        <td className="py-2.5 text-right text-emerald-400 font-semibold">
                          {formatInrFromPaise(row.estimatedRevenuePaise)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={9} className="py-4 text-center text-zinc-500">
                        No campaign delivery events recorded in this filter window.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
