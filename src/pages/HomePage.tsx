import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ContentCarousel } from '../components/ContentCarousel';
import { HeroBanner } from '../components/HeroBanner';
import { SponsoredBannerAd } from '../components/SponsoredBannerAd';
import { useApp } from '../contexts/AppContext';
import { useLanguage } from '../contexts/LanguageContext';
import { bannerService } from '../services/catalogService';
import type { ContentItem, ContinueWatchingEntry } from '../types/ott';
import {
  formatSelectedLanguagesLabel,
  getLanguageMatchScore,
  prioritizeCatalogByLanguage,
  prioritizeHeroSlidesByLanguage,
} from '../utilities/languagePreference';
import { getTopTenItems, type OttCardVariant } from '../utilities/ottCardStandards';
import { getPersonalizedRecommendations, getSimilarContent } from '../utilities/ottLogic';

interface HomeRowConfig {
  title: string;
  subtitle?: string;
  items: ContentItem[];
  seeAllTo?: string;
  variant: OttCardVariant;
}

export function HomePage() {
  const {
    catalog,
    banners,
    catalogLoading,
    continueWatching,
    removeContinueWatching,
    watchHistory,
    ratings,
    preferences,
    contentLanguages,
    activeProfile,
  } = useApp();
  const { t } = useLanguage();
  const [searchParams] = useSearchParams();
  const [selectedHeroContent, setSelectedHeroContent] = useState<ContentItem | null>(null);
  const [heroFocusNonce, setHeroFocusNonce] = useState(0);
  const lastHeroQueryRef = useRef<string | null>(null);

  const handleLoadCardToHero = useCallback((item: ContentItem) => {
    setSelectedHeroContent(item);
    setHeroFocusNonce((n) => n + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Support staging any card from Browse / Search / My List / Kids into Home Hero via /?hero=<contentId>
  const heroQueryId = searchParams.get('hero');
  useEffect(() => {
    if (!heroQueryId || catalog.length === 0) return;
    if (lastHeroQueryRef.current === heroQueryId) return;
    const match = catalog.find((c) => c.id === heroQueryId);
    if (match) {
      lastHeroQueryRef.current = heroQueryId;
      setSelectedHeroContent(match);
      setHeroFocusNonce((n) => n + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [heroQueryId, catalog]);

  const preferredLangs = useMemo(
    () => (contentLanguages.length > 0 ? contentLanguages : [preferences.preferredLanguage || 'Hindi']),
    [contentLanguages, preferences.preferredLanguage]
  );
  const primaryContentLang = preferredLangs[0] || 'Hindi';
  const preferredLangsLabel = useMemo(
    () => formatSelectedLanguagesLabel(preferredLangs, 3),
    [preferredLangs]
  );

  const prioritizedCatalog = useMemo(
    () => prioritizeCatalogByLanguage(catalog, preferredLangs),
    [catalog, preferredLangs]
  );

  const heroSlides = useMemo(() => {
    const resolved = bannerService.resolveHeroItems(banners, prioritizedCatalog);
    if (resolved.length > 0) {
      return prioritizeHeroSlidesByLanguage(resolved, preferredLangs);
    }
    return prioritizedCatalog.slice(0, 6).map((content, idx) => ({
      banner: {
        id: `auto_${content.id}`,
        contentId: content.id,
        contentType: content.contentType,
        order: idx + 1,
        status: 'published' as const,
      },
      content,
    }));
  }, [banners, prioritizedCatalog, preferredLangs]);

  const topTenItems = useMemo(
    () => prioritizeCatalogByLanguage(getTopTenItems(prioritizedCatalog, 10), preferredLangs),
    [prioritizedCatalog, preferredLangs]
  );

  const continueMap = useMemo(() => {
    const map = new Map<string, ContinueWatchingEntry>();
    for (const entry of continueWatching) {
      map.set(entry.contentId, entry);
    }
    return map;
  }, [continueWatching]);

  const continueItems = useMemo(
    () =>
      continueWatching
        .map((cw) => catalog.find((c) => c.id === cw.contentId))
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [continueWatching, catalog]
  );

  const watchAgainItems = useMemo(
    () =>
      watchHistory
        .filter((h) => h.completed)
        .map((h) => catalog.find((c) => c.id === h.contentId))
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [watchHistory, catalog]
  );

  const recommendedItems = useMemo(
    () =>
      getPersonalizedRecommendations(
        prioritizedCatalog,
        watchHistory,
        continueWatching,
        ratings,
        preferredLangs,
        preferences.searchHistory,
        12
      ),
    [prioritizedCatalog, watchHistory, continueWatching, ratings, preferredLangs, preferences.searchHistory]
  );

  const becauseYouWatched = useMemo(() => {
    const latest = watchHistory[0];
    if (!latest) return null;
    const source = catalog.find((c) => c.id === latest.contentId);
    if (!source) return null;
    const similar = prioritizeCatalogByLanguage(getSimilarContent(source, catalog, 8), preferredLangs);
    if (similar.length === 0) return null;
    return { title: `Because You Watched ${source.title}`, items: similar };
  }, [watchHistory, catalog, preferredLangs]);

  const rows = useMemo<HomeRowConfig[]>(() => {
    const movies = prioritizedCatalog.filter((i) => i.contentType !== 'web_series' && i.contentType !== 'tv_show');
    const series = prioritizedCatalog.filter((i) => i.contentType === 'web_series' || i.contentType === 'tv_show');
    const music = prioritizedCatalog.filter(
      (i) => i.contentType === 'music_video' || i.genres.some((g) => g.toLowerCase().includes('music'))
    );
    const shortPreviews = prioritizedCatalog.filter((i) =>
      Boolean(i.trailerStreamRef || i.trailerBunnyVideoId || (i.promos && i.promos.length > 0))
    );
    const byGenre = (g: string) => prioritizedCatalog.filter((i) => i.genres.includes(g));
    const preferredLanguageItems = prioritizedCatalog.filter((i) => getLanguageMatchScore(i, preferredLangs) <= 1);

    return [
      // 1. MATINIXX Top 10 (Netflix-style 1 to 10 numerals + 2:3 Vertical Posters, preferred languages first)
      {
        title: 'Top 10 on MATINIXX Today',
        subtitle: `Prioritized for ${preferredLangsLabel} · Most watched movies, originals & series`,
        items: topTenItems,
        seeAllTo: '/movies?sort=popular',
        variant: 'top10',
      },
      // 2. Viewer Preferred Video Content Languages Spotlight right at the top
      ...(preferredLanguageItems.length > 0
        ? [
            {
              title: `${t('home.trendingIn')} ${preferredLangsLabel}`,
              subtitle: `Curated cinema & shows matching your selected video languages`,
              items: preferredLanguageItems,
              seeAllTo:
                preferredLangs.length === 1
                  ? `/movies?language=${encodeURIComponent(primaryContentLang)}`
                  : '/movies',
              variant: 'poster' as const,
            },
          ]
        : []),
      // 3. Vertical Poster (2:3) — Trending Movies & Series
      {
        title: t('home.trendingNow'),
        items: prioritizedCatalog.filter((i) => i.isTrending),
        seeAllTo: '/movies?sort=popular',
        variant: 'poster',
      },
      // 4. Vertical Short / Clip (9:16) — Trailers & Vertical Previews
      {
        title: 'Trailers & Vertical Shorts',
        subtitle: 'Tap any 9:16 vertical clip to load its trailer in the Hero',
        items: (shortPreviews.length > 0 ? shortPreviews : prioritizedCatalog).slice(0, 10),
        seeAllTo: '/movies?sort=recent',
        variant: 'short',
      },
      // 5. Square Card (1:1) — Music Videos, Audio & Live Spotlights
      {
        title: t('home.musicVideos'),
        subtitle: 'Square album covers, music videos & live studio sessions',
        items: music.length > 0 ? music : prioritizedCatalog.slice(0, 8),
        seeAllTo: '/music',
        variant: 'square',
      },
      // 6. Landscape Thumbnail (16:9) — Personalized TV & Web Grid
      {
        title: t('home.recommendedForYou'),
        items: recommendedItems,
        subtitle: `Personalized for ${activeProfile.name} (${preferredLangsLabel})`,
        variant: 'landscape',
      },
      ...(becauseYouWatched
        ? [{ title: becauseYouWatched.title, items: becauseYouWatched.items, variant: 'landscape' as const }]
        : []),
      // 7. Vertical Poster (2:3) — Popular Web Series
      {
        title: t('home.popularWebSeries'),
        items: series,
        seeAllTo: '/web-series',
        variant: 'poster',
      },
      // 8. Vertical Poster (2:3) — New Releases
      {
        title: t('home.newReleases'),
        items: prioritizedCatalog.filter((i) => i.isNewRelease),
        seeAllTo: '/movies?sort=recent',
        variant: 'poster',
      },
      // 9. Square Card (1:1) — Popular on MATINIXX / Channels & Spotlights
      {
        title: t('home.popularOnMatinixx'),
        items: prioritizedCatalog.filter((i) => i.isPopular),
        seeAllTo: '/live-tv',
        variant: 'square',
      },
      // 10. Vertical Poster (2:3) — MATINIXX Originals
      {
        title: t('home.originals'),
        items: prioritizedCatalog.filter((i) => i.isOriginal),
        seeAllTo: '/originals',
        variant: 'poster',
      },
      // 11. Vertical Poster (2:3) — Latest Movies
      {
        title: t('home.latestMovies'),
        items: prioritizeCatalogByLanguage(
          [...movies].sort((a, b) => b.publishDate.localeCompare(a.publishDate)),
          preferredLangs
        ),
        seeAllTo: '/movies',
        variant: 'poster',
      },
      // 12. Vertical Poster (2:3) — Top Rated
      {
        title: t('home.topRated'),
        items: prioritizeCatalogByLanguage(
          [...movies].sort((a, b) => (b.imdbRating ?? b.matinixxRating) - (a.imdbRating ?? a.matinixxRating)),
          preferredLangs
        ),
        seeAllTo: '/movies?sort=rating',
        variant: 'poster',
      },
      // 13. Vertical Poster (2:3) — Action & Thriller
      {
        title: t('home.actionThriller'),
        items: prioritizedCatalog.filter((i) => i.genres.includes('Action') || i.genres.includes('Thriller')),
        seeAllTo: '/movies?genre=Action',
        variant: 'poster',
      },
      // 14. Vertical Poster (2:3) — Drama & Family
      {
        title: t('home.dramaFamily'),
        items: prioritizedCatalog.filter((i) => i.genres.includes('Drama') || i.genres.includes('Family')),
        seeAllTo: '/movies?genre=Drama',
        variant: 'poster',
      },
      // 15. Landscape Thumbnail (16:9) — Documentary
      {
        title: t('home.documentary'),
        items: byGenre('Documentary'),
        seeAllTo: '/movies?genre=Documentary',
        variant: 'landscape',
      },
      // 16. Vertical Poster (2:3) — Regional Cinema
      {
        title: t('home.regionalCinema'),
        items: prioritizedCatalog.filter((i) => i.isRegional),
        seeAllTo: '/movies',
        variant: 'poster',
      },
      // 17. Landscape Thumbnail (16:9) — Watch Again
      {
        title: t('home.watchAgain'),
        items: watchAgainItems,
        variant: 'landscape',
      },
    ];
  }, [prioritizedCatalog, topTenItems, recommendedItems, activeProfile.name, becauseYouWatched, preferredLangs, preferredLangsLabel, primaryContentLang, watchAgainItems, t]);

  if (catalogLoading) {
    return (
      <div className="pt-20 px-4 sm:px-6 lg:px-10 max-w-[1440px] mx-auto space-y-10">
        <div className="h-[520px] rounded-2xl bg-[#0D0D0F] animate-pulse" />
        <div className="space-y-4">
          <div className="h-7 w-48 rounded bg-[#141417] animate-pulse" />
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] rounded-xl bg-[#0D0D0F] animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const [topTenRow, ...remainingRows] = rows;

  return (
    <div>
      <HeroBanner
        slides={heroSlides}
        selectedContent={selectedHeroContent}
        onSelectContent={setSelectedHeroContent}
        focusTrigger={heroFocusNonce}
      />

      {/* Live Home Page Banner Ad positioned cleanly directly below the Hero section */}
      <SponsoredBannerAd language={primaryContentLang} />

      <div className="pt-2">
        {continueItems.length > 0 && (
          <ContentCarousel
            title={t('home.continueWatching')}
            subtitle={`Pick up right where ${activeProfile.name} left off`}
            items={continueItems}
            continueMap={continueMap}
            onRemoveContinue={removeContinueWatching}
            variant="landscape"
            onLoadToHero={handleLoadCardToHero}
            activePreviewId={selectedHeroContent?.id ?? null}
          />
        )}

        {topTenRow && (
          <ContentCarousel
            key={topTenRow.title}
            title={topTenRow.title}
            subtitle={topTenRow.subtitle}
            items={topTenRow.items}
            seeAllTo={topTenRow.seeAllTo}
            variant={topTenRow.variant}
            onLoadToHero={handleLoadCardToHero}
            activePreviewId={selectedHeroContent?.id ?? null}
          />
        )}

        {/* Free OTT & Watch & Earn Transparent Banner */}
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-4">
          <div className="rounded-2xl bg-[#0D0D0F] border border-[#B8BEC6]/12 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#FF3B9A] mb-1">{t('home.freeOttBadge')}</p>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#ECEEF0]">
                {t('home.freeOttHeading')}
              </h2>
              <p className="text-xs sm:text-sm text-[#B8BEC6]/80 mt-1 max-w-2xl">
                Zero subscription fees. Monthly cash rewards are funded strictly from approved collected net advertising revenue (up to 25% pool) based on verified viewing minutes. Ad clicks are never rewarded; monthly earnings vary and are not guaranteed.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                to="/watch-and-earn"
                className="px-4 py-2.5 rounded-lg bg-[#D8006C] text-[#ECEEF0] text-xs font-bold hover:bg-[#F20A7E] transition-colors whitespace-nowrap"
              >
                {t('home.exploreWatchEarn')}
              </Link>
              <Link
                to="/wallet"
                className="px-4 py-2.5 rounded-lg bg-white/[0.06] border border-[#B8BEC6]/20 text-[#ECEEF0] text-xs font-semibold hover:border-[#D8006C]/75 transition-colors whitespace-nowrap"
              >
                {t('home.openCashWallet')}
              </Link>
            </div>
          </div>
        </section>

        {remainingRows.map((row) => (
          <ContentCarousel
            key={row.title}
            title={row.title}
            subtitle={row.subtitle}
            items={row.items}
            seeAllTo={row.seeAllTo}
            variant={row.variant}
            onLoadToHero={handleLoadCardToHero}
            activePreviewId={selectedHeroContent?.id ?? null}
          />
        ))}
      </div>
    </div>
  );
}
