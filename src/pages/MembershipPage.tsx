import { Check, Coins, ShieldCheck, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';

export function MembershipPage() {
  return (
    <div className="pt-24 pb-16 max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#FF3B9A] mb-1">
          100% Free Ad-Supported OTT
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#ECEEF0]">
          No Subscription Fee — Ever
        </h1>
        <p className="text-sm text-[#B8BEC6]/80 mt-2 max-w-2xl leading-relaxed">
          MATINIXX operates as a completely free entertainment platform funded by verified brand advertising.
          Every viewer receives full access to movies, web series, TV shows, and music videos at ₹0/month.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-[#D8006C]/75 space-y-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF3B9A]">
              <ShieldCheck className="w-4 h-4" />
              Active for All Viewers
            </span>
            <span className="font-display text-2xl font-bold text-white tabular-nums">₹0 / mo</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-white">MATINIXX Free Access</h2>
          <ul className="space-y-2.5 text-sm text-[#B8BEC6]">
            {[
              'Unlimited Movies, Web Series, TV Shows & Music Videos',
              'Adaptive HD / Full HD streaming on Web, Mobile, Tablet & Smart TV',
              'Multi-profile households with Kids Mode safety controls',
              'Eligible for the monthly Watch & Earn verified watch-time reward pool',
              'Zero credit card required, zero auto-renewals, zero paywalls',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-[#FF3B9A] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#FF3B9A]">
              <Coins className="w-4 h-4" />
              Watch &amp; Earn Program
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              Verified Content Watch Time Rewards
            </h2>
            <p className="text-sm text-[#B8BEC6]/80 leading-relaxed">
              Signed-in viewers earn dynamic monthly INR rewards solely for server-verified foreground playback
              of licensed content. Reward rates vary each month based on collected net advertising revenue and total
              platform eligible minutes. Rewards are never guaranteed and are never tied to ad clicks.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/watch-and-earn"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E]"
            >
              <Coins className="w-4 h-4" />
              Explore Watch &amp; Earn
            </Link>
            <Link
              to="/wallet"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 text-white font-semibold text-sm hover:bg-white/15"
            >
              <Wallet className="w-4 h-4" />
              Open Cash Wallet
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
