import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  Clock,
  Coins,
  FileText,
  Lock,
  Play,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../contexts/AppContext';
import {
  formatInrFromPaise,
  formatRateFromMicroPaise,
  platformApiService,
  type WatchAndEarnOverviewResponse,
} from '../services/platformApiService';

export function WatchAndEarnPage() {
  const { user } = useApp();
  const [data, setData] = useState<WatchAndEarnOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Interactive transparent formula explorer (client-side educational calculator only)
  const [simMinutes, setSimMinutes] = useState<number>(300);

  useEffect(() => {
    let active = true;
    setLoading(true);
    platformApiService
      .getWatchAndEarnOverview()
      .then((res) => {
        if (!active) return;
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load Watch & Earn program data.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const latestRateMicroPaise = data?.latestPublishedRate?.rateMicroPaisePerMinute ?? 0;

  const estimatedSimPaise = useMemo(() => {
    if (!latestRateMicroPaise || simMinutes <= 0) return 0;
    return Math.floor((simMinutes * latestRateMicroPaise) / 10_000);
  }, [simMinutes, latestRateMicroPaise]);

  return (
    <div className="pt-24 pb-16 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#FF3B9A]">
            MATINIXX Watch &amp; Earn Program
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#ECEEF0] tracking-tight">
            Verified Content Watch-Time Rewards
          </h1>
          <p className="text-sm text-[#B8BEC6]/80 max-w-2xl leading-relaxed">
            Stream movies, web series, TV shows, and music videos 100% free. Eligible signed-in viewers share
            a monthly cash reward pool funded strictly by approved, collected net advertising revenue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/wallet"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] transition-colors"
          >
            <Wallet className="w-4 h-4" />
            Open Cash Wallet
          </Link>
          <Link
            to="/movies"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 text-white font-semibold text-sm hover:bg-white/15 transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            Start Watching Free
          </Link>
        </div>
      </div>

      {/* Compliance & Honesty Banner */}
      <section className="p-4 rounded-xl bg-[#0D0D0F] border border-[#D8006C]/75 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#FF3B9A] shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-[#B8BEC6] leading-relaxed">
          <span className="font-semibold text-white">Strict Policy: </span>
          {data?.disclaimer ||
            'Watch & Earn rewards are dynamic, calculated strictly from approved collected net advertising revenue (capped at 25% of net collected ad revenue) divided by total verified eligible watch minutes. Rewards are NEVER paid for ad clicks, ad impressions, or ad interactions, and earnings are never guaranteed.'}
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10">
          <p className="text-xs text-zinc-400">Your Verified Minutes ({data?.monthKey || 'Current Month'})</p>
          <p className="font-display text-3xl font-bold text-white mt-2 tabular-nums">
            {loading ? '—' : (data?.viewerCurrentMonth?.eligibleMinutes ?? 0).toLocaleString('en-IN')}
            <span className="text-sm font-normal text-zinc-400 ml-1.5">min</span>
          </p>
          <p className="text-xs text-[#B8BEC6]/70 mt-1.5">
            {user ? 'Unlimited daily eligible watch time' : 'Sign in to accrue verified watch minutes'}
          </p>
        </article>

        <article className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10">
          <p className="text-xs text-zinc-400">Latest Published Monthly Rate</p>
          <p className="font-display text-3xl font-bold text-[#FF3B9A] mt-2 tabular-nums">
            {loading
              ? '—'
              : data?.latestPublishedRate
                ? formatRateFromMicroPaise(data.latestPublishedRate.rateMicroPaisePerMinute)
                : 'Pending Cycle'}
          </p>
          <p className="text-xs text-[#B8BEC6]/70 mt-1.5">
            {data?.latestPublishedRate
              ? `Published snapshot for ${data.latestPublishedRate.monthKey} · Dynamic`
              : 'Published after Finance approval each month'}
          </p>
        </article>

        <article className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10">
          <p className="text-xs text-zinc-400">Latest Approved Reward Pool</p>
          <p className="font-display text-3xl font-bold text-white mt-2 tabular-nums">
            {loading
              ? '—'
              : data?.latestPublishedRate
                ? formatInrFromPaise(data.latestPublishedRate.rewardPoolPaise)
                : '₹0.00'}
          </p>
          <p className="text-xs text-[#B8BEC6]/70 mt-1.5">
            Capped at {data?.maxRewardPoolPercent ?? 25}% of collected net ad revenue
          </p>
        </article>

        <article className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10">
          <p className="text-xs text-zinc-400">Minimum Cash Withdrawal</p>
          <p className="font-display text-3xl font-bold text-white mt-2 tabular-nums">
            {formatInrFromPaise(data?.minimumWithdrawalPaise ?? 10_000)}
          </p>
          <p className="text-xs text-[#B8BEC6]/70 mt-1.5">
            UPI or Bank Transfer · Balances under ₹100 carry forward
          </p>
        </article>
      </div>

      {/* Transparent Formula & Interactive Estimator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-5">
          <div className="flex items-center gap-2">
            <Coins className="w-5 h-5 text-[#FF3B9A]" />
            <h2 className="font-display text-xl font-bold text-white">
              How Monthly Rewards Are Calculated
            </h2>
          </div>

          <div className="space-y-3 text-sm">
            <div className="p-4 rounded-xl bg-[#000000] border border-white/10">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#FF3B9A]">Step 1 · Monthly Reward Pool</p>
              <p className="font-mono text-xs sm:text-sm text-white mt-1">
                Reward Pool = Approved Collected Net Ad Revenue × Approved Pool % (≤ 25%)
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#000000] border border-white/10">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#FF3B9A]">Step 2 · Dynamic Monthly Rate</p>
              <p className="font-mono text-xs sm:text-sm text-white mt-1">
                Monthly Reward Rate = Reward Pool ÷ Total Platform Eligible Watch Minutes
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#000000] border border-white/10">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#FF3B9A]">Step 3 · Viewer Cash Credit</p>
              <p className="font-mono text-xs sm:text-sm text-white mt-1">
                Viewer Reward = Your Verified Watch Minutes × Monthly Reward Rate
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs text-[#B8BEC6]">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>Counts active foreground content playback verified via server heartbeats.</span>
            </div>
            <div className="flex items-start gap-2">
              <Lock className="w-4 h-4 text-[#FF3B9A] shrink-0 mt-0.5" />
              <span>Excludes paused, buffering, backgrounded, seek-skipped, and duplicate sessions.</span>
            </div>
          </div>
        </section>

        {/* Illustrative Calculator */}
        <section className="lg:col-span-5 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-[#FF3B9A]" />
              <h2 className="font-display text-xl font-bold text-white">Illustrative Formula Explorer</h2>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              See how the formula applies using the latest published historical rate
              {data?.latestPublishedRate ? ` (${data.latestPublishedRate.monthKey})` : ''}. Future monthly rates fluctuate with real ad collections and platform watch volume.
            </p>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="sim-minutes" className="text-[#B8BEC6] font-medium">
                  Hypothetical Verified Minutes / Month
                </label>
                <span className="font-mono font-semibold text-white tabular-nums">
                  {simMinutes.toLocaleString('en-IN')} min ({(simMinutes / 60).toFixed(1)} hrs)
                </span>
              </div>
              <input
                id="sim-minutes"
                type="range"
                min={30}
                max={3000}
                step={30}
                value={simMinutes}
                onChange={(e) => setSimMinutes(Number(e.target.value))}
                className="w-full accent-[#D8006C] cursor-pointer"
              />
            </div>

            <div className="p-4 rounded-xl bg-[#000000] border border-white/10 space-y-1">
              <p className="text-xs text-zinc-400">Illustrative Output at Historical Rate</p>
              <p className="font-display text-2xl font-bold text-[#FF3B9A] tabular-nums">
                {formatInrFromPaise(estimatedSimPaise)}
              </p>
              <p className="text-[11px] text-zinc-500">
                Not a guarantee or projection. Actual payout depends on approved monthly revenue pool.
              </p>
            </div>
          </div>

          {!user && (
            <Link
              to="/login"
              className="block w-full text-center py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E]"
            >
              Sign In to Track Verified Watch Time
            </Link>
          )}
        </section>
      </div>

      {/* Immutable Published Monthly Snapshots */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#FF3B9A]" />
            <h2 className="font-display text-xl font-bold text-white">
              Published Monthly Reward Rate Snapshots (Immutable)
            </h2>
          </div>
          <span className="text-xs text-zinc-400">SHA-256 locked upon Finance publication</span>
        </div>

        {data && data.publishedSnapshots.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400 text-xs">
                  <th className="py-2.5 pr-4 font-medium">Month</th>
                  <th className="py-2.5 pr-4 font-medium">Collected Net Ad Revenue</th>
                  <th className="py-2.5 pr-4 font-medium">Pool %</th>
                  <th className="py-2.5 pr-4 font-medium">Approved Pool</th>
                  <th className="py-2.5 pr-4 font-medium">Eligible Minutes</th>
                  <th className="py-2.5 pr-4 font-medium">Published Rate</th>
                  <th className="py-2.5 font-medium">Audit Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {data.publishedSnapshots.map((snap) => (
                  <tr key={snap.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 font-semibold text-white">{snap.monthKey}</td>
                    <td className="py-3 pr-4 text-[#B8BEC6]">
                      {formatInrFromPaise(snap.collectedNetAdRevenuePaise)}
                    </td>
                    <td className="py-3 pr-4 text-[#B8BEC6]">
                      {(snap.rewardPoolPercentBps / 100).toFixed(2)}%
                    </td>
                    <td className="py-3 pr-4 font-semibold text-white">
                      {formatInrFromPaise(snap.rewardPoolPaise)}
                    </td>
                    <td className="py-3 pr-4 text-[#B8BEC6]">
                      {snap.totalEligibleWatchMinutes.toLocaleString('en-IN')} min
                    </td>
                    <td className="py-3 pr-4 font-semibold text-[#FF3B9A]">
                      {formatRateFromMicroPaise(snap.rateMicroPaisePerMinute)}
                    </td>
                    <td className="py-3 font-mono text-xs text-zinc-500">
                      {snap.immutableHash.slice(0, 12)}…
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-zinc-400">
            No monthly reward snapshot has been published yet.
          </p>
        )}
      </section>

      {/* Recent Verified Watch Sessions (Signed-In Viewer) */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="w-5 h-5 text-[#FF3B9A]" />
          <h2 className="font-display text-xl font-bold text-white">Your Recent Verified Watch Sessions</h2>
        </div>

        {!user ? (
          <p className="text-sm text-zinc-400">
            Sign in to your free MATINIXX viewer account to record server-verified playback sessions.
          </p>
        ) : data && data.recentSessions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400 text-xs">
                  <th className="py-2.5 pr-4 font-medium">Content ID</th>
                  <th className="py-2.5 pr-4 font-medium">Type</th>
                  <th className="py-2.5 pr-4 font-medium">Verified Time</th>
                  <th className="py-2.5 pr-4 font-medium">Rejected Time</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 font-medium">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {data.recentSessions.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 pr-4 font-medium text-white">{s.contentId}</td>
                    <td className="py-3 pr-4 text-zinc-400 capitalize">{s.contentType.replace('_', ' ')}</td>
                    <td className="py-3 pr-4 text-emerald-400 font-semibold">
                      {(s.eligibleSecondsAccrued / 60).toFixed(1)} min
                    </td>
                    <td className="py-3 pr-4 text-zinc-400">{s.rejectedSeconds}s</td>
                    <td className="py-3 pr-4 capitalize text-[#B8BEC6]">{s.status}</td>
                    <td className="py-3 text-zinc-400">{new Date(s.startedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-zinc-400">
            No verified watch sessions recorded yet this month. Watch any movie, series, or music video to start accruing verified minutes.
          </p>
        )}
      </section>
    </div>
  );
}
