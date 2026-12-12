import {
  Activity,
  ArrowRight,
  BarChart3,
  Clock,
  Coins,
  FileCheck2,
  Info,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ViewerAnalyticsSnapshot } from '../../shared/contracts';
import { useApp } from '../contexts/AppContext';
import {
  formatInrFromPaise,
  formatRateFromMicroPaise,
  platformApiService,
  type WatchAndEarnOverviewResponse,
} from '../services/platformApiService';

export function ViewerAnalyticsPage() {
  const { user } = useApp();
  const [analytics, setAnalytics] = useState<ViewerAnalyticsSnapshot | null>(null);
  const [publicOverview, setPublicOverview] = useState<WatchAndEarnOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await platformApiService.getWatchAndEarnOverview();
      setPublicOverview(overview);
      if (user) {
        const snap = await platformApiService.getViewerAnalytics();
        setAnalytics(snap);
      } else {
        setAnalytics(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load viewer analytics.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const latestRate = analytics?.currentMonthlyRewardRate ?? (publicOverview?.latestPublishedRate
    ? {
        monthKey: publicOverview.latestPublishedRate.monthKey,
        rateMicroPaisePerMinute: publicOverview.latestPublishedRate.rateMicroPaisePerMinute,
        publishedAt: publicOverview.latestPublishedRate.publishedAt,
        immutableHash: publicOverview.latestPublishedRate.immutableHash,
      }
    : null);

  return (
    <div className="pt-24 pb-16 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#FF3B9A]">
            MATINIXX Viewer Transparency &amp; Telemetry
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#ECEEF0] mt-1">
            Viewer Analytics &amp; Reward Statement
          </h1>
          <p className="text-sm text-[#B8BEC6]/80 mt-1.5 max-w-2xl">
            Verified playback history, eligible watch minutes, published monthly reward rates, illustrative
            estimates, wallet balance, and withdrawal audit records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/watch-and-earn"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.06] border border-[#B8BEC6]/15 hover:border-[#D8006C]/75 text-xs font-semibold text-[#ECEEF0]"
          >
            Watch &amp; Earn Ledger
          </Link>
          <Link
            to="/wallet"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.06] border border-[#B8BEC6]/15 hover:border-[#D8006C]/75 text-xs font-semibold text-[#ECEEF0]"
          >
            <Wallet className="w-3.5 h-3.5 text-[#FF3B9A]" />
            Cash Wallet
          </Link>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-xs hover:bg-[#F20A7E] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Primary KPI Grid — All 7 Viewer Analytics Dimensions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10">
          <div className="flex items-center justify-between text-xs text-[#B8BEC6]/75">
            <span>Eligible Watch Minutes</span>
            <Clock className="w-4 h-4 text-[#FF3B9A]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#ECEEF0] mt-2 tabular-nums">
            {analytics ? `${analytics.eligibleWatchMinutes.currentMonthMinutes.toLocaleString('en-IN')} min` : '—'}
          </p>
          <p className="text-xs text-zinc-400 mt-1 tabular-nums">
            {analytics
              ? `${analytics.eligibleWatchMinutes.currentMonthSeconds} verified sec · ${analytics.monthKey}`
              : 'Sign in to track verified playback minutes'}
          </p>
        </article>

        <article className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10">
          <div className="flex items-center justify-between text-xs text-[#B8BEC6]/75">
            <span>Current Monthly Reward Rate</span>
            <BarChart3 className="w-4 h-4 text-[#FF3B9A]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#FF3B9A] mt-2 tabular-nums">
            {latestRate ? formatRateFromMicroPaise(latestRate.rateMicroPaisePerMinute) : 'Pending'}
          </p>
          <p className="text-xs text-zinc-400 mt-1">
            {latestRate?.monthKey
              ? `Published cycle ${latestRate.monthKey}`
              : 'Awaiting first published monthly snapshot'}
          </p>
        </article>

        <article className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10">
          <div className="flex items-center justify-between text-xs text-[#B8BEC6]/75">
            <span>Estimated Reward (Illustrative)</span>
            <Coins className="w-4 h-4 text-[#FF3B9A]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#ECEEF0] mt-2 tabular-nums">
            {analytics ? formatInrFromPaise(analytics.estimatedReward.estimatedPaise) : '—'}
          </p>
          <p className="text-xs text-[#FF3B9A]/90 mt-1">
            Non-guaranteed estimate · finalized after month-end
          </p>
        </article>

        <article className="p-5 rounded-2xl bg-[#0D0D0F] border border-[#D8006C]/75">
          <div className="flex items-center justify-between text-xs text-[#B8BEC6]/75">
            <span>Wallet Balance &amp; Published Rewards</span>
            <Wallet className="w-4 h-4 text-[#FF3B9A]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#FF3B9A] mt-2 tabular-nums">
            {analytics ? formatInrFromPaise(analytics.walletBalance.availableBalancePaise) : '—'}
          </p>
          <p className="text-xs text-zinc-400 mt-1 tabular-nums">
            {analytics
              ? `Published credited: ${formatInrFromPaise(analytics.publishedRewards.totalPublishedCreditedPaise)}`
              : 'Sign in to view cash wallet balance'}
          </p>
        </article>
      </div>

      {/* Estimate Disclaimer Banner */}
      <div className="p-4 rounded-2xl bg-[#0D0D0F] border border-white/10 flex items-start gap-3 text-xs text-[#B8BEC6]/85">
        <Info className="w-4 h-4 text-[#FF3B9A] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-white">Fair-Play &amp; Dynamic Rate Disclosure:</strong>{' '}
          {analytics?.estimatedReward.disclaimer ||
            'Estimated rewards are illustrative only based on the most recently published monthly rate. Final monthly rewards are computed strictly after month-end from approved collected net ad revenue (capped at 25%) divided by total platform verified watch minutes. Ad clicks are never rewarded.'}
        </p>
      </div>

      {!user ? (
        <section className="p-8 rounded-2xl bg-[#0D0D0F] border border-white/10 text-center space-y-4">
          <ShieldCheck className="w-10 h-10 text-[#FF3B9A] mx-auto" />
          <h2 className="font-display text-xl font-bold text-white">
            Sign In for Personal Verified Watch &amp; Wallet Analytics
          </h2>
          <p className="text-sm text-[#B8BEC6]/80 max-w-lg mx-auto">
            Your individual watch session logs, eligible watch minutes, published monthly credits, and
            withdrawal history are strictly private and authenticated via Firebase Auth.
          </p>
          <div className="flex items-center justify-center gap-3 pt-1">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E]"
            >
              Sign In to Viewer Account
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/movies"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 text-white font-semibold text-sm hover:bg-white/15"
            >
              Browse Free Movies
            </Link>
          </div>
        </section>
      ) : loading ? (
        <p className="text-sm text-zinc-400">Loading verified viewer analytics…</p>
      ) : (
        analytics && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Watch History */}
            <section className="lg:col-span-7 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#FF3B9A]" />
                  <h2 className="font-display text-lg font-bold text-white">
                    Verified Watch History ({analytics.watchHistory.totalSessions} Sessions)
                  </h2>
                </div>
                <span className="text-xs text-zinc-400 tabular-nums">
                  Verified: {Math.floor(analytics.watchHistory.totalVerifiedSeconds / 60)}m · Rejected:{' '}
                  {analytics.watchHistory.totalRejectedSeconds}s
                </span>
              </div>

              {analytics.watchHistory.recentSessions.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-zinc-400">
                        <th className="py-2 pr-3">Content ID</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3">Verified Sec</th>
                        <th className="py-2 pr-3">Excluded Sec</th>
                        <th className="py-2">Started</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] tabular-nums">
                      {analytics.watchHistory.recentSessions.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2.5 pr-3 font-medium text-white">{s.contentId}</td>
                          <td className="py-2.5 pr-3 uppercase text-[#FF3B9A] font-semibold">{s.status}</td>
                          <td className="py-2.5 pr-3 text-emerald-300">{s.eligibleSecondsAccrued}s</td>
                          <td className="py-2.5 pr-3 text-zinc-400">{s.rejectedSeconds}s</td>
                          <td className="py-2.5 text-zinc-400">{new Date(s.startedAt).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-zinc-400">
                  No verified watch sessions recorded yet. Play any movie or series while signed in to accrue
                  server-verified watch minutes.
                </p>
              )}
            </section>

            {/* Published Rewards & Withdrawal History */}
            <div className="lg:col-span-5 space-y-6">
              <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-[#FF3B9A]" />
                  <h2 className="font-display text-lg font-bold text-white">Published Monthly Credits</h2>
                </div>
                {analytics.publishedRewards.monthlyCredits.length > 0 ? (
                  <div className="space-y-2">
                    {analytics.publishedRewards.monthlyCredits.map((c) => (
                      <div
                        key={c.ledgerId}
                        className="p-3 rounded-xl bg-[#000000] border border-white/10 flex items-center justify-between text-xs tabular-nums"
                      >
                        <div>
                          <p className="font-semibold text-white">Cycle {c.monthKey}</p>
                          <p className="text-zinc-400 font-mono">{c.referenceId}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-emerald-400">{formatInrFromPaise(c.amountPaise)}</p>
                          <p className="text-[11px] text-zinc-500">{c.isSandbox ? 'Sandbox' : 'Live'}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-400">
                    No monthly rewards credited yet. Credits appear automatically after month-end publication.
                  </p>
                )}
              </section>

              <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-white">Withdrawal History</h2>
                  <Link to="/wallet" className="text-xs font-semibold text-[#FF3B9A] hover:underline">
                    Manage Wallet →
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                  <div className="p-3 rounded-xl bg-[#000000] border border-white/10">
                    <p className="text-zinc-400">Reserved</p>
                    <p className="font-bold text-white mt-0.5">
                      {formatInrFromPaise(analytics.walletBalance.reservedForWithdrawalPaise)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#000000] border border-white/10">
                    <p className="text-zinc-400">Total Withdrawn</p>
                    <p className="font-bold text-emerald-400 mt-0.5">
                      {formatInrFromPaise(analytics.walletBalance.withdrawnPaise)}
                    </p>
                  </div>
                </div>

                {analytics.withdrawalHistory.length > 0 ? (
                  <div className="space-y-2">
                    {analytics.withdrawalHistory.slice(0, 8).map((w) => (
                      <div
                        key={w.id}
                        className="p-3 rounded-xl bg-[#000000] border border-white/10 flex items-center justify-between text-xs tabular-nums"
                      >
                        <div>
                          <p className="font-semibold text-white">{formatInrFromPaise(w.amountPaise)}</p>
                          <p className="text-zinc-400">
                            {w.method === 'upi' ? w.upiId : `Bank ••••${w.bankAccountLast4}`} ·{' '}
                            {new Date(w.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <span className="uppercase font-semibold text-[#FF3B9A]">{w.status}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-400">No withdrawal requests submitted yet.</p>
                )}
              </section>
            </div>
          </div>
        )
      )}
    </div>
  );
}
