import { Plus, Trash2, Tv } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import type { ContentStatus } from '../../shared/contracts';
import { isPlatformSuperAdminRole } from '../authentication/studioRoleService';
import { useApp } from '../contexts/AppContext';
import type { Certification } from '../types/ott';
import {
  studioService,
  type StudioEpisodeRecord,
  type StudioSeasonRecord,
  type StudioTitleRecord,
  type StudioVideoAssetRecord,
} from './studioService';

export function StudioSeriesPage() {
  const { user, studioRole, reloadCatalog, pushToast } = useApp();
  const [seriesList, setSeriesList] = useState<StudioTitleRecord[]>([]);
  const [seasons, setSeasons] = useState<StudioSeasonRecord[]>([]);
  const [episodes, setEpisodes] = useState<StudioEpisodeRecord[]>([]);
  const [videoAssets, setVideoAssets] = useState<StudioVideoAssetRecord[]>([]);
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const [newSeriesTitle, setNewSeriesTitle] = useState('');
  const [newSeriesDesc, setNewSeriesDesc] = useState('');
  const [newSeriesLang, setNewSeriesLang] = useState('Hindi');
  const [newSeriesCert, setNewSeriesCert] = useState<Certification>('U/A 16+');

  const [newSeasonNum, setNewSeasonNum] = useState(1);
  const [newSeasonTitle, setNewSeasonTitle] = useState('Season 1');

  const [epSeasonId, setEpSeasonId] = useState('');
  const [epNum, setEpNum] = useState(1);
  const [epTitle, setEpTitle] = useState('');
  const [epRuntime, setEpRuntime] = useState(44);
  const [epStreamRef, setEpStreamRef] = useState('hls_primary');
  const [epBunnyVideoId, setEpBunnyVideoId] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sList, seaList, epList, assets] = await Promise.all([
        studioService.listCollection<StudioTitleRecord>('series', 60),
        studioService.listCollection<StudioSeasonRecord>('seasons', 120),
        studioService.listCollection<StudioEpisodeRecord>('episodes', 200),
        studioService.listVideoAssets(100).catch(() => []),
      ]);
      setSeriesList(sList);
      setSeasons(seaList);
      setEpisodes(epList);
      setVideoAssets(assets);
      if (sList.length > 0 && !selectedSeriesId) {
        setSelectedSeriesId(sList[0].id);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load series catalog.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast, selectedSeriesId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const seriesSeasons = seasons
    .filter((s) => s.seriesId === selectedSeriesId)
    .sort((a, b) => a.seasonNumber - b.seasonNumber);

  useEffect(() => {
    if (seriesSeasons.length > 0 && !seriesSeasons.some((s) => s.id === epSeasonId)) {
      setEpSeasonId(seriesSeasons[0].id);
    }
  }, [seriesSeasons, epSeasonId]);

  const handleCreateSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newSeriesTitle.trim() || !newSeriesDesc.trim()) {
      pushToast('Series title and synopsis are required.', 'error');
      return;
    }
    try {
      const created = await studioService.saveTitle(
        'series',
        user,
        {
          title: newSeriesTitle,
          description: newSeriesDesc,
          contentType: 'web_series',
          status: 'published',
          processingStatus: 'ready',
          posterUrl: '',
          thumbnailUrl: '',
          bannerUrl: '',
          streamRef: 'hls_primary',
          genres: ['Drama', 'Thriller'],
          language: newSeriesLang,
          releaseYear: new Date().getFullYear(),
          runtimeMinutes: 45,
          certification: newSeriesCert,
          matinixxRating: 8.7,
          videoQuality: '1080p Full HD',
          totalSeasons: 1,
          isOriginal: true,
        },
        true
      );
      setNewSeriesTitle('');
      setNewSeriesDesc('');
      setSelectedSeriesId(created.id);
      await Promise.all([loadAll(), reloadCatalog()]);
      pushToast(`Published series "${created.title}".`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to create series.', 'error');
    }
  };

  const handleCreateSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSeriesId || !newSeasonTitle.trim()) return;
    try {
      await studioService.saveSeason(
        {
          seriesId: selectedSeriesId,
          seasonNumber: newSeasonNum,
          title: newSeasonTitle,
          synopsis: `${newSeasonTitle} of MATINIXX original series.`,
          releaseYear: new Date().getFullYear(),
          status: 'published',
          episodeCount: 0,
        },
        true
      );
      setNewSeasonNum((n) => n + 1);
      setNewSeasonTitle(`Season ${newSeasonNum + 1}`);
      await Promise.all([loadAll(), reloadCatalog()]);
      pushToast('Season added to series.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to add season.', 'error');
    }
  };

  const handleCreateEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSeason = seriesSeasons.find((s) => s.id === epSeasonId);
    if (!selectedSeriesId || !targetSeason || !epTitle.trim()) {
      pushToast('Select a season and provide an episode title.', 'error');
      return;
    }
    try {
      const trimmedBunny = epBunnyVideoId.trim();
      await studioService.saveEpisode(
        {
          seriesId: selectedSeriesId,
          seasonId: targetSeason.id,
          seasonNumber: targetSeason.seasonNumber,
          episodeNumber: epNum,
          title: epTitle,
          synopsis: `Episode ${epNum} — ${epTitle}`,
          runtimeMinutes: epRuntime,
          thumbnailUrl: '',
          streamRef: trimmedBunny ? `bunny:${trimmedBunny}` : epStreamRef,
          bunnyVideoId: trimmedBunny || undefined,
          videoQuality: '1080p Full HD',
          status: 'published',
          processingStatus: 'ready',
        },
        true
      );
      setEpNum((n) => n + 1);
      setEpTitle('');
      setEpBunnyVideoId('');
      await Promise.all([loadAll(), reloadCatalog()]);
      pushToast('Episode published to season.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to add episode.', 'error');
    }
  };

  const handleToggleSeriesStatus = async (item: StudioTitleRecord, status: ContentStatus) => {
    if (!user) return;
    try {
      await studioService.saveTitle('series', user, { ...item, status, processingStatus: 'ready' }, false);
      await Promise.all([loadAll(), reloadCatalog()]);
      pushToast(`Series "${item.title}" updated to ${status}.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update series.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Series, Seasons & Episodes</h1>
        <p className="text-xs sm:text-sm text-zinc-400 mt-1">
          Build multi-season web series hierarchies stored directly in Cloud Firestore (`series`, `seasons`, `episodes`).
        </p>
      </div>

      {/* Create Series Card */}
      <form onSubmit={handleCreateSeries} className="p-5 rounded-2xl bg-[#141417] border border-white/10 space-y-4">
        <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#FF3B9A]" />
          Create Web Series
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            value={newSeriesTitle}
            onChange={(e) => setNewSeriesTitle(e.target.value)}
            placeholder="Series Title"
            className="md:col-span-2 px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
          />
          <input
            value={newSeriesLang}
            onChange={(e) => setNewSeriesLang(e.target.value)}
            placeholder="Language (e.g. Hindi)"
            className="px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
          />
          <select
            value={newSeriesCert}
            onChange={(e) => setNewSeriesCert(e.target.value as Certification)}
            className="px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
          >
            {(['U', 'U/A 7+', 'U/A 13+', 'U/A 16+', 'A'] as Certification[]).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={newSeriesDesc}
            onChange={(e) => setNewSeriesDesc(e.target.value)}
            placeholder="Series synopsis…"
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs whitespace-nowrap cursor-pointer"
          >
            Create & Publish Series
          </button>
        </div>
      </form>

      {/* Series Selector + Seasons/Episodes Manager */}
      {loading ? (
        <p className="text-sm text-zinc-400">Loading series…</p>
      ) : seriesList.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#141417] border border-white/10 text-center">
          <Tv className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
          <p className="text-sm text-white font-semibold">No series in Cloud Firestore yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Series list */}
          <div className="space-y-2">
            {seriesList.map((s) => (
              <div
                key={s.id}
                onClick={() => setSelectedSeriesId(s.id)}
                className={`p-4 rounded-xl border cursor-pointer transition-colors ${
                  selectedSeriesId === s.id
                    ? 'bg-[#16161F] border-[#D8006C]'
                    : 'bg-[#141417] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-sm text-white truncate">{s.title}</p>
                  <span className={`text-[10px] font-bold uppercase ${s.status === 'published' ? 'text-emerald-400' : 'text-[#FF3B9A]'}`}>
                    {s.status}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">{s.language} · {s.certification}</p>
                <div className="flex items-center gap-2 mt-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleToggleSeriesStatus(s, s.status === 'published' ? 'unpublished' : 'published');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white/[0.06] text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer"
                  >
                    {s.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  {isPlatformSuperAdminRole(studioRole) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void studioService.deleteTitle('series', s.id).then(() => Promise.all([loadAll(), reloadCatalog()]));
                      }}
                      className="p-1 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                      aria-label={`Delete series ${s.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Right: Seasons & Episodes for selected series */}
          <div className="lg:col-span-2 space-y-5">
            <form onSubmit={handleCreateSeason} className="p-5 rounded-2xl bg-[#141417] border border-white/10 space-y-3">
              <h3 className="font-display text-sm font-bold text-white">Add Season</h3>
              <div className="flex flex-wrap gap-3">
                <input
                  type="number"
                  min={1}
                  value={newSeasonNum}
                  onChange={(e) => setNewSeasonNum(Number(e.target.value))}
                  className="w-24 px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
                  aria-label="Season number"
                />
                <input
                  value={newSeasonTitle}
                  onChange={(e) => setNewSeasonTitle(e.target.value)}
                  placeholder="Season Title"
                  className="flex-1 px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-xs cursor-pointer"
                >
                  Add Season
                </button>
              </div>
            </form>

            {seriesSeasons.length > 0 && (
              <form onSubmit={handleCreateEpisode} className="p-5 rounded-2xl bg-[#141417] border border-white/10 space-y-3">
                <h3 className="font-display text-sm font-bold text-white">Add Episode</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={epSeasonId}
                    onChange={(e) => setEpSeasonId(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
                  >
                    {seriesSeasons.map((sea) => (
                      <option key={sea.id} value={sea.id}>
                        Season {sea.seasonNumber}: {sea.title}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={epNum}
                    onChange={(e) => setEpNum(Number(e.target.value))}
                    placeholder="Ep #"
                    className="px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    value={epRuntime}
                    onChange={(e) => setEpRuntime(Number(e.target.value))}
                    placeholder="Runtime (m)"
                    className="px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
                  />
                </div>
                {videoAssets.length > 0 && (
                  <select
                    aria-label="Select Bunny Stream video for episode"
                    value={epBunnyVideoId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEpBunnyVideoId(val);
                      const asset = videoAssets.find((a) => a.bunnyVideoId === val);
                      if (asset) {
                        setEpStreamRef(`bunny:${asset.bunnyVideoId}`);
                        if (asset.durationSeconds >= 60) {
                          setEpRuntime(Math.max(1, Math.round(asset.durationSeconds / 60)));
                        }
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
                  >
                    <option value="">— Select Bunny Stream video asset (optional) —</option>
                    {videoAssets.map((a) => (
                      <option key={a.bunnyVideoId} value={a.bunnyVideoId}>
                        {a.title} ({a.processingStatus}) — {a.bunnyVideoId}
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex flex-wrap gap-3">
                  <input
                    value={epTitle}
                    onChange={(e) => setEpTitle(e.target.value)}
                    placeholder="Episode Title"
                    className="flex-1 px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
                  />
                  <input
                    value={epBunnyVideoId}
                    onChange={(e) => setEpBunnyVideoId(e.target.value)}
                    placeholder="Bunny Video GUID (optional)"
                    className="w-52 px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-xs cursor-pointer"
                  >
                    Publish Episode
                  </button>
                </div>
              </form>
            )}

            {/* Existing Seasons & Episodes */}
            <div className="space-y-3">
              {seriesSeasons.map((sea) => {
                const seaEps = episodes
                  .filter((ep) => ep.seasonId === sea.id)
                  .sort((a, b) => a.episodeNumber - b.episodeNumber);
                return (
                  <div key={sea.id} className="p-4 rounded-2xl bg-[#141417] border border-white/10">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-display text-sm font-bold text-white">
                        Season {sea.seasonNumber} · {sea.title}
                      </h4>
                      <span className="text-[11px] text-zinc-400">{seaEps.length} episodes</span>
                    </div>
                    {seaEps.length === 0 ? (
                      <p className="text-xs text-zinc-500">No episodes added yet.</p>
                    ) : (
                      <ul className="space-y-2">
                        {seaEps.map((ep) => (
                          <li key={ep.id} className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#000000] text-xs">
                            <span className="text-zinc-200">
                              <strong className="text-[#FF3B9A] mr-2">E{ep.episodeNumber}</strong>
                              {ep.title} ({ep.runtimeMinutes}m)
                              {ep.bunnyVideoId && (
                                <span className="ml-2 text-[10px] font-mono text-emerald-400">
                                  Bunny: {ep.bunnyVideoId.slice(0, 12)}
                                </span>
                              )}
                            </span>
                            {isPlatformSuperAdminRole(studioRole) && (
                              <button
                                type="button"
                                onClick={() =>
                                  void studioService.deleteEpisode(ep.id).then(() => Promise.all([loadAll(), reloadCatalog()]))
                                }
                                className="text-rose-400 hover:text-rose-300 cursor-pointer"
                                aria-label={`Delete episode ${ep.title}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
