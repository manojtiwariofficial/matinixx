import { AlertCircle, CheckCircle2, Database, Film, Image as ImageIcon, Radio, RefreshCw, Tv, UploadCloud } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { isPlatformSuperAdminRole } from '../authentication/studioRoleService';
import { useApp } from '../contexts/AppContext';
import { DEMO_CATALOGUE, DEMO_LIVE_CHANNELS } from '../database/seedCatalogue';
import {
  studioService,
  type StudioBannerRecord,
  type StudioEpisodeRecord,
  type StudioLiveChannelRecord,
  type StudioSystemStatus,
  type StudioTitleRecord,
} from './studioService';

export function StudioDashboardPage() {
  const { user, studioRole, reloadCatalog, pushToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [status, setStatus] = useState<StudioSystemStatus | null>(null);
  const [counts, setCounts] = useState({
    movies: 0,
    publishedMovies: 0,
    series: 0,
    episodes: 0,
    banners: 0,
    liveChannels: 0,
  });

  const loadOverview = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [sys, movies, series, episodes, banners, liveChannels] = await Promise.all([
        studioService.getSystemStatus(user),
        studioService.listCollection<StudioTitleRecord>('movies', 100),
        studioService.listCollection<StudioTitleRecord>('series', 100),
        studioService.listCollection<StudioEpisodeRecord>('episodes', 200),
        studioService.listCollection<StudioBannerRecord>('banners', 50),
        studioService.listCollection<StudioLiveChannelRecord>('liveChannels', 50),
      ]);
      setStatus(sys);
      setCounts({
        movies: movies.length,
        publishedMovies: movies.filter((m) => m.status === 'published').length,
        series: series.length,
        episodes: episodes.length,
        banners: banners.length,
        liveChannels: liveChannels.length,
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load Studio overview.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, pushToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleBootstrapStarterCatalogue = async () => {
    if (!user || !isPlatformSuperAdminRole(studioRole)) return;
    setSeeding(true);
    try {
      const starterMovies = DEMO_CATALOGUE.filter((i) => i.contentType === 'movie').slice(0, 4);
      for (const [idx, item] of starterMovies.entries()) {
        const saved = await studioService.saveTitle(
          'movies',
          user,
          {
            id: item.id,
            slug: item.slug,
            title: item.title,
            tagline: item.tagline,
            description: item.description,
            contentType: 'movie',
            status: 'published',
            processingStatus: 'ready',
            posterUrl: item.posterUrl,
            thumbnailUrl: item.thumbnailUrl,
            bannerUrl: item.bannerUrl,
            streamRef: item.streamRef,
            trailerStreamRef: item.trailerStreamRef,
            genres: item.genres,
            language: item.language,
            releaseYear: item.releaseYear,
            runtimeMinutes: item.runtimeMinutes,
            certification: item.certification,
            matinixxRating: item.matinixxRating,
            videoQuality: item.videoQuality,
            isOriginal: item.isOriginal,
            isFeatured: item.isFeatured,
            isTrending: item.isTrending,
            isPopular: item.isPopular,
            isNewRelease: item.isNewRelease,
            isRegional: item.isRegional,
            isKidsSafe: item.isKidsSafe,
            artPalette: item.artPalette,
            artMotif: item.artMotif,
          },
          true
        );
        if (idx < 2) {
          await studioService.saveBanner(
            {
              id: `ban_${saved.id}`,
              contentId: saved.id,
              contentType: 'movie',
              order: idx,
              badgeText: idx === 0 ? 'MATINIXX Premiere' : 'Studio Featured',
              bannerUrl: saved.bannerUrl,
              status: 'published',
            },
            true
          );
        }
      }
      for (const ch of DEMO_LIVE_CHANNELS.slice(0, 2)) {
        await studioService.saveLiveChannel(
          {
            id: ch.id,
            slug: ch.slug,
            name: ch.name,
            shortCode: ch.shortCode,
            category: ch.category,
            language: ch.language,
            logoAccent: ch.logoAccent,
            bannerUrl: ch.bannerUrl,
            streamRef: ch.streamRef,
            isLive: ch.isLive,
            viewerCountLabel: ch.viewerCountLabel,
            certification: ch.certification,
            status: 'published',
            currentProgram: ch.currentProgram,
            nextProgram: ch.nextProgram,
          },
          true
        );
      }
      await Promise.all([loadOverview(), reloadCatalog()]);
      pushToast('Published starter titles to live Cloud Firestore!', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to publish starter titles.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#FF3B9A] uppercase tracking-wider mb-1">
            MATINIXX STUDIO · Live Firestore CMS
          </p>
          <h1 className="font-display text-3xl font-bold text-white">Studio Overview</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Publish movies, series, hero banners, and live channels directly to the shared Cloud Firestore catalogue.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-white cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Metrics
        </button>
      </div>

      {/* Live Firestore Catalogue Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Movies', value: counts.movies, sub: `${counts.publishedMovies} published`, icon: Film, to: '/studio/movies' },
          { label: 'Series', value: counts.series, sub: 'Multi-season', icon: Tv, to: '/studio/series' },
          { label: 'Episodes', value: counts.episodes, sub: 'HLS ready', icon: UploadCloud, to: '/studio/series' },
          { label: 'Hero Banners', value: counts.banners, sub: 'Homepage slots', icon: ImageIcon, to: '/studio/banners' },
          { label: 'Live Channels', value: counts.liveChannels, sub: '24x7 streams', icon: Radio, to: '/studio/live-tv' },
        ].map((card) => (
          <Link
            key={card.label}
            to={card.to}
            className="p-5 rounded-2xl bg-[#141417] border border-white/10 hover:border-[#D8006C]/75 transition-colors"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-zinc-400">{card.label}</span>
              <card.icon className="w-4 h-4 text-[#FF3B9A]" />
            </div>
            <p className="font-display text-3xl font-bold text-white tabular-nums">{card.value}</p>
            <p className="text-[11px] text-zinc-500 mt-1">{card.sub}</p>
          </Link>
        ))}
      </div>

      {/* Optional Empty Firestore Starter Action (Admin Only, Explicit Click) */}
      {!loading && counts.movies === 0 && counts.series === 0 && isPlatformSuperAdminRole(studioRole) && (
        <div className="p-6 rounded-2xl bg-[#13131A] border border-[#D8006C]/75 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Database className="w-5 h-5 text-[#FF3B9A]" />
              Cloud Firestore Catalogue Is Empty
            </h2>
            <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
              Viewer is currently displaying the Development Demo Catalogue. Publish a title in Movies/Series or click below to populate 4 starter movies, 2 hero banners, and 2 live channels into live Firestore.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleBootstrapStarterCatalogue}
            className="px-5 py-2.5 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            {seeding ? 'Publishing to Firestore…' : 'Publish Starter Catalogue'}
          </button>
        </div>
      )}

      {/* Backend Integration Readiness Matrix */}
      <section className="rounded-2xl bg-[#141417] border border-white/10 p-6">
        <h2 className="font-display text-lg font-bold text-white mb-4">Connected Backend & Infrastructure Status</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              name: 'Firebase Auth & Cloud Firestore',
              ready: Boolean(status?.integrations.firebaseClientConfigured),
              detail: status?.integrations.firebaseProjectId
                ? `Connected to project: ${status.integrations.firebaseProjectId}`
                : 'Not configured',
            },
            {
              name: 'Bunny Stream Video Infrastructure',
              ready: Boolean(status?.integrations.bunnyStreamConfigured),
              detail: status?.integrations.bunnyStreamConfigured
                ? 'Server API key & CDN hostname configured for TUS upload and signed HLS.'
                : 'Pending server secrets: BUNNY_STREAM_LIBRARY_ID, BUNNY_STREAM_API_KEY, BUNNY_STREAM_CDN_HOSTNAME',
            },
            {
              name: 'Bunny Storage & Image CDN',
              ready: Boolean(status?.integrations.bunnyStorageConfigured),
              detail: status?.integrations.bunnyStorageConfigured
                ? 'Storage zone & CDN active for posters and banners.'
                : 'Optional server secrets: BUNNY_STORAGE_ZONE, BUNNY_STORAGE_API_KEY, BUNNY_STORAGE_CDN_BASE_URL',
            },
            {
              name: 'Subscription Payment Gateway',
              ready: Boolean(status?.integrations.billingGatewayConfigured),
              detail: status?.integrations.billingGatewayConfigured
                ? 'Server payment verification configured.'
                : 'Pending server secrets: PAYMENT_GATEWAY_PROVIDER, PAYMENT_GATEWAY_SECRET_KEY',
            },
          ].map((item) => (
            <div key={item.name} className="p-4 rounded-xl bg-[#000000] border border-white/[0.08] flex items-start gap-3">
              {item.ready ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-[#FF3B9A] shrink-0 mt-0.5" />
              )}
              <div>
                <p className="text-sm font-semibold text-white">{item.name}</p>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
