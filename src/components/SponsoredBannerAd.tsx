import { ArrowUpRight, Megaphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ServedAdDecision } from '../../shared/contracts';
import { platformApiService } from '../services/platformApiService';

interface SponsoredBannerAdProps {
  genre?: string;
  language?: string;
}

export function SponsoredBannerAd({ genre, language }: SponsoredBannerAdProps) {
  const [ad, setAd] = useState<ServedAdDecision | null>(null);
  const impressionFiredRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    platformApiService
      .serveAd({ placement: 'banner', genre, language })
      .then((decision) => {
        if (!active) return;
        if (decision.filled && decision.campaignId) {
          setAd(decision);
          if (impressionFiredRef.current !== decision.requestId) {
            impressionFiredRef.current = decision.requestId;
            void platformApiService
              .recordAdEvent({
                eventId: `${decision.requestId}_imp`,
                campaignId: decision.campaignId,
                eventType: 'impression',
              })
              .catch(() => {});
          }
        }
      })
      .catch(() => {
        // Non-blocking: home page stays clean if ad server is unavailable
      });
    return () => {
      active = false;
    };
  }, [genre, language]);

  if (!ad || !ad.filled || !ad.campaignId) return null;

  const handleSponsorClick = () => {
    if (!ad.campaignId) return;
    void platformApiService
      .recordAdEvent({
        eventId: `${ad.requestId}_clk_${Date.now()}`,
        campaignId: ad.campaignId,
        eventType: 'click',
      })
      .catch(() => {});
  };

  const targetUrl = ad.clickThroughUrl || '/advertiser';
  const isInternal = targetUrl.startsWith('/');

  return (
    <section
      aria-label="Sponsored advertisement"
      data-testid="home-sponsored-banner"
      className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-6 pb-2"
    >
      <div className="relative overflow-hidden rounded-xl bg-[#0D0D0F] border border-white/10 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          {ad.bannerImageUrl ? (
            <img
              src={ad.bannerImageUrl}
              alt={ad.campaignName || 'Sponsored brand banner'}
              className="w-24 h-14 sm:w-32 sm:h-16 rounded-lg object-cover border border-white/10 shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-[#D8006C]/12 border border-[#D8006C]/75 text-[#FF3B9A] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
          )}

          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Advertisement · Sponsored · {ad.adSource === 'ad_network' ? 'Ad Network' : 'Direct Partner'}
              {ad.isSampleData ? ' · Sample' : ''}
            </p>
            <h3 className="font-display text-base sm:text-lg font-bold text-[#ECEEF0] truncate mt-0.5">
              {ad.campaignName}
            </h3>
            <p className="text-xs text-[#B8BEC6]/75 truncate">
              {ad.companyName} · Non-incentivized brand placement supporting 100% Free OTT streaming
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {isInternal ? (
            <Link
              to={targetUrl}
              onClick={handleSponsorClick}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D8006C] text-[#ECEEF0] text-xs font-bold hover:bg-[#F20A7E] transition-colors whitespace-nowrap shrink-0"
            >
              {ad.ctaLabel || 'Learn More'}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          ) : (
            <a
              href={targetUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleSponsorClick}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D8006C] text-[#ECEEF0] text-xs font-bold hover:bg-[#F20A7E] transition-colors whitespace-nowrap shrink-0"
            >
              {ad.ctaLabel || 'Learn More'}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
