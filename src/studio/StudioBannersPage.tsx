import { Image as ImageIcon, Plus, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { isPlatformSuperAdminRole } from '../authentication/studioRoleService';
import { useApp } from '../contexts/AppContext';
import { studioService, type StudioBannerRecord, type StudioTitleRecord } from './studioService';

export function StudioBannersPage() {
  const { studioRole, reloadCatalog, pushToast } = useApp();
  const [banners, setBanners] = useState<StudioBannerRecord[]>([]);
  const [titles, setTitles] = useState<StudioTitleRecord[]>([]);
  const [contentId, setContentId] = useState('');
  const [badgeText, setBadgeText] = useState('MATINIXX Premiere');
  const [order, setOrder] = useState(0);

  const loadData = useCallback(async () => {
    try {
      const [bList, mList, sList] = await Promise.all([
        studioService.listCollection<StudioBannerRecord>('banners', 40),
        studioService.listCollection<StudioTitleRecord>('movies', 60),
        studioService.listCollection<StudioTitleRecord>('series', 40),
      ]);
      const combined = [...mList, ...sList];
      setBanners(bList.sort((a, b) => a.order - b.order));
      setTitles(combined);
      if (combined.length > 0 && !contentId) {
        setContentId(combined[0].id);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load banners.', 'error');
    }
  }, [pushToast, contentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = titles.find((t) => t.id === contentId);
    if (!target) {
      pushToast('Publish a Movie or Series first to link a Hero Banner.', 'error');
      return;
    }
    try {
      await studioService.saveBanner(
        {
          contentId: target.id,
          contentType: target.contentType,
          order,
          badgeText,
          bannerUrl: target.bannerUrl,
          status: 'published',
        },
        true
      );
      setOrder((n) => n + 1);
      await Promise.all([loadData(), reloadCatalog()]);
      pushToast('Homepage Hero Banner published.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create banner.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Homepage Hero Banners</h1>
        <p className="text-xs sm:text-sm text-zinc-400 mt-1">
          Control featured cinematic hero carousel slots and ordering on the MATINIXX Viewer homepage.
        </p>
      </div>

      <form onSubmit={handleAddBanner} className="p-5 rounded-2xl bg-[#141417] border border-white/10 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div className="sm:col-span-2">
          <label htmlFor="ban-title" className="block text-xs text-zinc-300 mb-1">Featured Title</label>
          <select
            id="ban-title"
            value={contentId}
            onChange={(e) => setContentId(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
          >
            {titles.length === 0 ? (
              <option value="">No Firestore titles yet</option>
            ) : (
              titles.map((t) => (
                <option key={t.id} value={t.id}>{t.title} ({t.status})</option>
              ))
            )}
          </select>
        </div>
        <div>
          <label htmlFor="ban-badge" className="block text-xs text-zinc-300 mb-1">Highlight Label</label>
          <input
            id="ban-badge"
            value={badgeText}
            onChange={(e) => setBadgeText(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Banner
        </button>
      </form>

      <div className="space-y-3">
        {banners.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#141417] border border-white/10 text-center">
            <ImageIcon className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
            <p className="text-sm text-white font-semibold">No custom hero banners in Firestore</p>
          </div>
        ) : (
          banners.map((b) => {
            const linked = titles.find((t) => t.id === b.contentId);
            return (
              <div key={b.id} className="p-4 rounded-2xl bg-[#141417] border border-white/10 flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-sm text-white">
                    #{b.order + 1} · {linked?.title || b.contentId}
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {b.badgeText || 'Featured'} · Status: <span className="text-emerald-400">{b.status}</span>
                  </p>
                </div>
                {isPlatformSuperAdminRole(studioRole) && (
                  <button
                    type="button"
                    onClick={() => void studioService.deleteBanner(b.id).then(() => Promise.all([loadData(), reloadCatalog()]))}
                    aria-label={`Delete banner ${b.id}`}
                    className="p-2 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
