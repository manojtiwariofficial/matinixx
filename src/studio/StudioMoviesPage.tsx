import { Edit3, Film, Plus, Trash2, UploadCloud } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import type { ContentStatus, VideoProcessingStatus } from '../../shared/contracts';
import { isPlatformSuperAdminRole } from '../authentication/studioRoleService';
import { useApp } from '../contexts/AppContext';
import type { Certification, VideoQuality } from '../types/ott';
import { ALL_GENRES, ALL_LANGUAGES } from '../utilities/ottLogic';
import { studioService, type StudioTitleRecord, type StudioVideoAssetRecord } from './studioService';

const EMPTY_FORM: Omit<StudioTitleRecord, 'id' | 'slug'> = {
  title: '',
  tagline: '',
  description: '',
  contentType: 'movie',
  status: 'draft',
  processingStatus: 'ready',
  posterUrl: '',
  thumbnailUrl: '',
  bannerUrl: '',
  streamRef: 'hls_primary',
  trailerStreamRef: 'hls_primary',
  bunnyVideoId: '',
  trailerBunnyVideoId: '',
  genres: ['Action', 'Thriller'],
  language: 'Hindi',
  releaseYear: new Date().getFullYear(),
  runtimeMinutes: 124,
  certification: 'U/A 13+',
  matinixxRating: 8.6,
  videoQuality: '1080p Full HD',
  isOriginal: false,
  isFeatured: false,
  isTrending: true,
  isPopular: true,
  isNewRelease: true,
  isRegional: false,
  isKidsSafe: false,
  isPremium: false,
};

export function StudioMoviesPage() {
  const { user, studioRole, reloadCatalog, pushToast } = useApp();
  const [movies, setMovies] = useState<StudioTitleRecord[]>([]);
  const [videoAssets, setVideoAssets] = useState<StudioVideoAssetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadMovies = useCallback(async () => {
    setLoading(true);
    try {
      const [data, assets] = await Promise.all([
        studioService.listCollection<StudioTitleRecord>('movies', 100),
        studioService.listVideoAssets(100).catch(() => []),
      ]);
      setMovies(data);
      setVideoAssets(assets);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load movies.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadMovies();
  }, [loadMovies]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (item: StudioTitleRecord) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      tagline: item.tagline || '',
      description: item.description,
      contentType: item.contentType,
      status: item.status,
      processingStatus: item.processingStatus || 'ready',
      posterUrl: item.posterUrl || '',
      thumbnailUrl: item.thumbnailUrl || '',
      bannerUrl: item.bannerUrl || '',
      streamRef: item.streamRef || 'hls_primary',
      trailerStreamRef: item.trailerStreamRef || '',
      bunnyVideoId: item.bunnyVideoId || '',
      trailerBunnyVideoId: item.trailerBunnyVideoId || '',
      genres: item.genres?.length ? item.genres : ['Drama'],
      language: item.language || 'Hindi',
      releaseYear: item.releaseYear || new Date().getFullYear(),
      runtimeMinutes: item.runtimeMinutes || 120,
      certification: item.certification || 'U/A 13+',
      matinixxRating: item.matinixxRating || 8.5,
      videoQuality: item.videoQuality || '1080p Full HD',
      isOriginal: Boolean(item.isOriginal),
      isFeatured: Boolean(item.isFeatured),
      isTrending: Boolean(item.isTrending),
      isPopular: Boolean(item.isPopular),
      isNewRelease: Boolean(item.isNewRelease),
      isRegional: Boolean(item.isRegional),
      isKidsSafe: Boolean(item.isKidsSafe),
      isPremium: Boolean(item.isPremium),
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!form.title.trim() || !form.description.trim()) {
      pushToast('Title and synopsis are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      await studioService.saveTitle(
        'movies',
        user,
        editingId ? { ...form, id: editingId } : form,
        !editingId
      );
      setFormOpen(false);
      setEditingId(null);
      await Promise.all([loadMovies(), reloadCatalog()]);
      pushToast(editingId ? 'Movie updated in Cloud Firestore.' : 'Movie created in Cloud Firestore.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save movie.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (item: StudioTitleRecord, nextStatus: ContentStatus) => {
    if (!user) return;
    try {
      await studioService.saveTitle(
        'movies',
        user,
        {
          ...item,
          status: nextStatus,
          processingStatus: nextStatus === 'published' ? 'ready' : item.processingStatus || 'ready',
        },
        false
      );
      await Promise.all([loadMovies(), reloadCatalog()]);
      pushToast(`"${item.title}" marked as ${nextStatus}.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleDelete = async (item: StudioTitleRecord) => {
    if (!isPlatformSuperAdminRole(studioRole)) {
      pushToast('Only Super Admins or Studio Admins can permanently delete movies.', 'error');
      return;
    }
    try {
      await studioService.deleteTitle('movies', item.id);
      await Promise.all([loadMovies(), reloadCatalog()]);
      pushToast(`Deleted "${item.title}".`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to delete movie.', 'error');
    }
  };

  const toggleGenre = (genre: string) => {
    setForm((prev) => {
      const exists = prev.genres.includes(genre);
      const next = exists ? prev.genres.filter((g) => g !== genre) : [...prev.genres, genre].slice(0, 5);
      return { ...prev, genres: next.length > 0 ? next : [genre] };
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Movies, Documentaries & Short Films</h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Published titles with <span className="text-emerald-400 font-semibold">Ready</span> video status appear automatically in MATINIXX Viewer.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs sm:text-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Movie
        </button>
      </div>

      {/* Create / Edit Form */}
      {formOpen && (
        <form onSubmit={handleSave} className="p-6 rounded-2xl bg-[#141417] border border-white/15 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-bold text-white">
              {editingId ? 'Edit Movie Record' : 'Create New Movie'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-xs text-zinc-400 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="st-mov-title" className="block text-xs text-zinc-300 mb-1">Title *</label>
              <input
                id="st-mov-title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Vikram Rana: Beyond the Horizon"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="st-mov-type" className="block text-xs text-zinc-300 mb-1">Content Type</label>
              <select
                id="st-mov-type"
                value={form.contentType}
                onChange={(e) => setForm({ ...form, contentType: e.target.value as StudioTitleRecord['contentType'] })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              >
                <option value="movie">Movie</option>
                <option value="documentary">Documentary</option>
                <option value="short_film">Short Film</option>
                <option value="special">Special</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="st-mov-desc" className="block text-xs text-zinc-300 mb-1">Synopsis *</label>
              <textarea
                id="st-mov-desc"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Write a compelling cinematic description…"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="st-mov-poster" className="block text-xs text-zinc-300 mb-1">Poster Image URL (2:3)</label>
              <input
                id="st-mov-poster"
                value={form.posterUrl}
                onChange={(e) => setForm({ ...form, posterUrl: e.target.value })}
                placeholder="https://cdn.example.com/posters/movie.jpg"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="st-mov-banner" className="block text-xs text-zinc-300 mb-1">Hero Banner URL (16:9)</label>
              <input
                id="st-mov-banner"
                value={form.bannerUrl}
                onChange={(e) => setForm({ ...form, bannerUrl: e.target.value })}
                placeholder="https://cdn.example.com/banners/movie-hero.jpg"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            {videoAssets.length > 0 && (
              <div className="md:col-span-2">
                <label htmlFor="st-mov-asset-picker" className="block text-xs text-zinc-300 mb-1">
                  Link Uploaded Bunny Stream Video Asset
                </label>
                <select
                  id="st-mov-asset-picker"
                  value={form.bunnyVideoId || ''}
                  onChange={(e) => {
                    const selectedId = e.target.value;
                    const asset = videoAssets.find((a) => a.bunnyVideoId === selectedId);
                    if (!asset) {
                      setForm({ ...form, bunnyVideoId: '' });
                      return;
                    }
                    setForm({
                      ...form,
                      bunnyVideoId: asset.bunnyVideoId,
                      streamRef: `bunny:${asset.bunnyVideoId}`,
                      processingStatus: asset.processingStatus,
                      runtimeMinutes:
                        asset.durationSeconds >= 60
                          ? Math.max(1, Math.round(asset.durationSeconds / 60))
                          : form.runtimeMinutes,
                      thumbnailUrl: form.thumbnailUrl || asset.thumbnailUrl || '',
                    });
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                >
                  <option value="">— Select from Bunny Video Library or enter GUID manually —</option>
                  {videoAssets.map((a) => (
                    <option key={a.bunnyVideoId} value={a.bunnyVideoId}>
                      {a.title} ({a.processingStatus} · {a.encodeProgress}%) — {a.bunnyVideoId}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="st-mov-bunny" className="block text-xs text-zinc-300 mb-1">
                Bunny Stream Video GUID (Primary Feature)
              </label>
              <input
                id="st-mov-bunny"
                value={form.bunnyVideoId || ''}
                onChange={(e) => setForm({ ...form, bunnyVideoId: e.target.value })}
                placeholder="e.g. a1b2c3d4-e5f6-7890-abcd-ef1234567890"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="st-mov-trailer-bunny" className="block text-xs text-zinc-300 mb-1">
                Trailer Bunny Stream GUID (optional)
              </label>
              <input
                id="st-mov-trailer-bunny"
                value={form.trailerBunnyVideoId || ''}
                onChange={(e) => setForm({ ...form, trailerBunnyVideoId: e.target.value })}
                placeholder="Optional Bunny GUID for Watch Trailer"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="st-mov-stream" className="block text-xs text-zinc-300 mb-1">Playback Stream Ref</label>
              <input
                id="st-mov-stream"
                value={form.streamRef}
                onChange={(e) => setForm({ ...form, streamRef: e.target.value })}
                placeholder="bunny:<guid> or hls_primary"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="st-mov-lang" className="block text-xs text-zinc-300 mb-1">Primary Language</label>
                <select
                  id="st-mov-lang"
                  value={form.language}
                  onChange={(e) => setForm({ ...form, language: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                >
                  {ALL_LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="st-mov-cert" className="block text-xs text-zinc-300 mb-1">Certification</label>
                <select
                  id="st-mov-cert"
                  value={form.certification}
                  onChange={(e) => setForm({ ...form, certification: e.target.value as Certification })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                >
                  {(['U', 'U/A 7+', 'U/A 13+', 'U/A 16+', 'A'] as Certification[]).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="st-mov-year" className="block text-xs text-zinc-300 mb-1">Year</label>
                <input
                  id="st-mov-year"
                  type="number"
                  value={form.releaseYear}
                  onChange={(e) => setForm({ ...form, releaseYear: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="st-mov-runtime" className="block text-xs text-zinc-300 mb-1">Runtime (m)</label>
                <input
                  id="st-mov-runtime"
                  type="number"
                  value={form.runtimeMinutes}
                  onChange={(e) => setForm({ ...form, runtimeMinutes: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="st-mov-qual" className="block text-xs text-zinc-300 mb-1">Quality</label>
                <select
                  id="st-mov-qual"
                  value={form.videoQuality}
                  onChange={(e) => setForm({ ...form, videoQuality: e.target.value as VideoQuality })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                >
                  {(['720p HD', '1080p Full HD', '1440p', '4K UHD'] as VideoQuality[]).map((q) => (
                    <option key={q} value={q}>{q}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="st-mov-proc" className="block text-xs text-zinc-300 mb-1">Video Processing State</label>
              <select
                id="st-mov-proc"
                value={form.processingStatus}
                onChange={(e) => setForm({ ...form, processingStatus: e.target.value as VideoProcessingStatus })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              >
                <option value="pending">Pending Upload</option>
                <option value="uploading">Uploading</option>
                <option value="processing">Processing / Encoding</option>
                <option value="ready">Ready for Streaming</option>
                <option value="failed">Failed</option>
              </select>
            </div>
            <div>
              <label htmlFor="st-mov-status" className="block text-xs text-zinc-300 mb-1">Publication Workflow</label>
              <select
                id="st-mov-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ContentStatus })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
              >
                <option value="draft">Draft</option>
                <option value="ready">Ready</option>
                <option value="published">Published (Live in Viewer)</option>
                <option value="unpublished">Unpublished</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          {/* Genres Selector */}
          <div>
            <p className="text-xs text-zinc-300 mb-2">Genres (select up to 5)</p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_GENRES.slice(0, 14).map((g) => {
                const active = form.genres.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => toggleGenre(g)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      active ? 'bg-[#D8006C] text-[#ECEEF0]' : 'bg-white/[0.06] text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Flags */}
          <div className="flex flex-wrap gap-4 text-xs text-zinc-300">
            {[
              { key: 'isOriginal', label: 'MATINIXX Original' },
              { key: 'isTrending', label: 'Trending' },
              { key: 'isFeatured', label: 'Featured' },
              { key: 'isKidsSafe', label: 'Kids Safe' },
              { key: 'isPremium', label: 'Premium Tier' },
            ].map((flag) => (
              <label key={flag.key} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form[flag.key as keyof typeof form])}
                  onChange={(e) => setForm({ ...form, [flag.key]: e.target.checked })}
                  className="accent-[#D8006C]"
                />
                {flag.label}
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2.5 rounded-xl bg-white/[0.06] text-xs font-semibold text-zinc-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving to Firestore…' : editingId ? 'Save Changes' : 'Create Movie'}
            </button>
          </div>
        </form>
      )}

      {/* Movies List Table */}
      <div className="rounded-2xl bg-[#141417] border border-white/10 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-zinc-400">Loading Cloud Firestore movies…</div>
        ) : movies.length === 0 ? (
          <div className="p-10 text-center">
            <Film className="w-8 h-8 text-zinc-600 mx-auto mb-3" />
            <p className="text-sm font-semibold text-white">No movies stored in Cloud Firestore yet</p>
            <p className="text-xs text-zinc-400 mt-1">Click &ldquo;Add Movie&rdquo; above to create and publish your first title.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.03] border-b border-white/10 text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Language / Year</th>
                  <th className="px-4 py-3">Video State</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {movies.map((m) => (
                  <tr key={m.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-white text-sm">{m.title}</p>
                      <p className="text-[11px] text-zinc-500">{m.contentType} · {m.certification} · {m.videoQuality}</p>
                    </td>
                    <td className="px-4 py-3.5 text-zinc-300 tabular-nums">
                      {m.language} · {m.releaseYear}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`font-semibold ${m.processingStatus === 'ready' ? 'text-emerald-400' : 'text-[#FF3B9A]'}`}>
                        {m.processingStatus}
                      </span>
                      {m.bunnyVideoId && (
                        <p className="text-[10px] text-zinc-500 flex items-center gap-1 mt-0.5">
                          <UploadCloud className="w-3 h-3" />
                          {m.bunnyVideoId.slice(0, 14)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`font-bold uppercase tracking-wider text-[10px] ${
                          m.status === 'published'
                            ? 'text-emerald-400'
                            : m.status === 'archived'
                              ? 'text-zinc-500'
                              : 'text-[#FF3B9A]'
                        }`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        {m.status === 'published' ? (
                          <button
                            type="button"
                            onClick={() => void handleQuickStatus(m, 'unpublished')}
                            className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-zinc-200 cursor-pointer"
                          >
                            Unpublish
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleQuickStatus(m, 'published')}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-semibold cursor-pointer"
                          >
                            Publish
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          aria-label={`Edit ${m.title}`}
                          className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-zinc-200 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {isPlatformSuperAdminRole(studioRole) && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(m)}
                            aria-label={`Delete ${m.title}`}
                            className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
