import { Plus, Radio, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { isPlatformSuperAdminRole } from '../authentication/studioRoleService';
import { useApp } from '../contexts/AppContext';
import type { Certification } from '../types/ott';
import { studioService, type StudioLiveChannelRecord } from './studioService';

export function StudioLiveTVPage() {
  const { studioRole, reloadCatalog, pushToast } = useApp();
  const [channels, setChannels] = useState<StudioLiveChannelRecord[]>([]);
  const [name, setName] = useState('');
  const [shortCode, setShortCode] = useState('MNX');
  const [category, setCategory] = useState('Movies');
  const [language, setLanguage] = useState('Hindi');
  const [streamRef, setStreamRef] = useState('live_hls');
  const [programTitle, setProgramTitle] = useState('Primetime Cinema Live');
  const [certification, setCertification] = useState<Certification>('U/A 13+');

  const loadChannels = useCallback(async () => {
    try {
      const list = await studioService.listCollection<StudioLiveChannelRecord>('liveChannels', 40);
      setChannels(list);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load Live TV channels.', 'error');
    }
  }, [pushToast]);

  useEffect(() => {
    void loadChannels();
  }, [loadChannels]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      pushToast('Channel name is required.', 'error');
      return;
    }
    try {
      await studioService.saveLiveChannel(
        {
          name,
          shortCode,
          category,
          language,
          logoAccent: '#D8006C',
          bannerUrl: '',
          streamRef,
          isLive: true,
          viewerCountLabel: 'Live HD',
          certification,
          status: 'published',
          currentProgram: {
            title: programTitle,
            timeRange: 'Live Now',
            description: `Streaming live on ${name}.`,
            progressPercent: 50,
          },
          nextProgram: {
            title: 'Up Next on MATINIXX',
            timeRange: 'Following',
          },
        },
        true
      );
      setName('');
      await Promise.all([loadChannels(), reloadCatalog()]);
      pushToast('Live TV channel published to Viewer.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create Live TV channel.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Live TV Channels</h1>
        <p className="text-xs sm:text-sm text-zinc-400 mt-1">
          Configure 24×7 HLS live channels and Electronic Program Guide (EPG) metadata.
        </p>
      </div>

      <form onSubmit={handleCreate} className="p-5 rounded-2xl bg-[#141417] border border-white/10 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Channel Name (e.g. MATINIXX Cinema HD)"
            className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
          />
          <input
            value={shortCode}
            onChange={(e) => setShortCode(e.target.value)}
            placeholder="Code (e.g. MNX1)"
            className="px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
          />
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category (Movies, News, Sports)"
            className="px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            placeholder="Language"
            className="px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
          />
          <input
            value={streamRef}
            onChange={(e) => setStreamRef(e.target.value)}
            placeholder="HLS Stream Ref"
            className="px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
          />
          <input
            value={programTitle}
            onChange={(e) => setProgramTitle(e.target.value)}
            placeholder="Current EPG Program"
            className="px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
          />
          <select
            value={certification}
            onChange={(e) => setCertification(e.target.value as Certification)}
            className="px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-xs text-white"
          >
            {(['U', 'U/A 7+', 'U/A 13+', 'U/A 16+', 'A'] as Certification[]).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Publish Live Channel
        </button>
      </form>

      <div className="space-y-3">
        {channels.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#141417] border border-white/10 text-center">
            <Radio className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
            <p className="text-sm text-white font-semibold">No custom Live TV channels in Firestore</p>
          </div>
        ) : (
          channels.map((ch) => (
            <div key={ch.id} className="p-4 rounded-2xl bg-[#141417] border border-white/10 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-sm text-white">
                  <span className="text-[#FF3B9A] mr-2">[{ch.shortCode}]</span>
                  {ch.name}
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {ch.category} · {ch.language} · {ch.certification} · Now: {ch.currentProgram?.title || 'Live Feed'}
                </p>
              </div>
              {isPlatformSuperAdminRole(studioRole) && (
                <button
                  type="button"
                  onClick={() => void studioService.deleteLiveChannel(ch.id).then(() => Promise.all([loadChannels(), reloadCatalog()]))}
                  aria-label={`Delete live channel ${ch.name}`}
                  className="p-2 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
