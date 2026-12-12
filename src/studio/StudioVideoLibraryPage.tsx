import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileVideo,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isPlatformSuperAdminRole } from '../authentication/studioRoleService';
import { useApp } from '../contexts/AppContext';
import {
  studioService,
  type BunnyTusSession,
  type BunnyVideoItem,
  type StudioSystemStatus,
  type StudioVideoAssetRecord,
} from './studioService';

interface MergedVideoRow {
  videoId: string;
  libraryId: string;
  title: string;
  uploadStatus: StudioVideoAssetRecord['uploadStatus'];
  processingStatus: BunnyVideoItem['processingStatus'];
  encodeProgress: number;
  durationSeconds: number;
  availableResolutions: string[];
  hlsPath: string;
  thumbnailUrl?: string;
  inBunny: boolean;
  inFirestore: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '—';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${secs}s`;
}

export function StudioVideoLibraryPage() {
  const { user, studioRole, pushToast } = useApp();
  const [bunnyVideos, setBunnyVideos] = useState<BunnyVideoItem[]>([]);
  const [firestoreAssets, setFirestoreAssets] = useState<StudioVideoAssetRecord[]>([]);
  const [systemStatus, setSystemStatus] = useState<StudioSystemStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [unconfiguredMsg, setUnconfiguredMsg] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    uploadedBytes: number;
    totalBytes: number;
    percent: number;
  } | null>(null);
  const [tusSession, setTusSession] = useState<BunnyTusSession | null>(null);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadLibrary = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setUnconfiguredMsg(null);

    try {
      const [statusResult, fsResult, bunnyResult] = await Promise.allSettled([
        studioService.getSystemStatus(user),
        studioService.listVideoAssets(100),
        studioService.listBunnyVideos(user, 1, 50),
      ]);

      if (statusResult.status === 'fulfilled') {
        setSystemStatus(statusResult.value);
      }

      const savedAssets = fsResult.status === 'fulfilled' ? fsResult.value : [];
      setFirestoreAssets(savedAssets);

      if (bunnyResult.status === 'fulfilled') {
        const liveItems = bunnyResult.value.items;
        setBunnyVideos(liveItems);

        // Sync live Bunny Stream encoding metadata into shared Firestore /videoAssets
        const savedById = new Map(savedAssets.map((a) => [a.bunnyVideoId, a]));
        const syncPromises = liveItems.slice(0, 25).map((item) => {
          const prev = savedById.get(item.videoId);
          return studioService
            .upsertVideoAsset(user, {
              id: item.videoId,
              bunnyVideoId: item.videoId,
              libraryId: item.libraryId,
              title: item.title,
              uploadStatus: item.processingStatus === 'failed' ? 'failed' : 'uploaded',
              processingStatus: item.processingStatus,
              encodeProgress: item.encodeProgress,
              durationSeconds: item.lengthSeconds,
              availableResolutions: item.availableResolutions,
              hlsPath: item.hlsPath || `/${item.videoId}/playlist.m3u8`,
              thumbnailUrl: item.thumbnailUrl || prev?.thumbnailUrl || '',
              linkedContentId: prev?.linkedContentId,
              linkedContentType: prev?.linkedContentType,
            })
            .catch(() => null);
        });
        if (syncPromises.length > 0) {
          await Promise.allSettled(syncPromises);
          const refreshedFs = await studioService.listVideoAssets(100).catch(() => savedAssets);
          setFirestoreAssets(refreshedFs);
        }
      } else {
        const e = bunnyResult.reason as Error & { code?: string };
        if (e?.code === 'SERVICE_UNCONFIGURED') {
          setUnconfiguredMsg(e.message);
        } else {
          pushToast(e?.message || 'Unable to reach Bunny Stream library.', 'error');
        }
      }
    } finally {
      setLoading(false);
    }
  }, [user, pushToast]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  const mergedVideos = useMemo<MergedVideoRow[]>(() => {
    const map = new Map<string, MergedVideoRow>();

    for (const fs of firestoreAssets) {
      map.set(fs.bunnyVideoId, {
        videoId: fs.bunnyVideoId,
        libraryId: fs.libraryId,
        title: fs.title,
        uploadStatus: fs.uploadStatus,
        processingStatus: fs.processingStatus,
        encodeProgress: fs.encodeProgress,
        durationSeconds: fs.durationSeconds,
        availableResolutions: fs.availableResolutions || [],
        hlsPath: fs.hlsPath,
        thumbnailUrl: fs.thumbnailUrl,
        inBunny: false,
        inFirestore: true,
      });
    }

    for (const live of bunnyVideos) {
      const existing = map.get(live.videoId);
      map.set(live.videoId, {
        videoId: live.videoId,
        libraryId: live.libraryId,
        title: live.title,
        uploadStatus:
          live.processingStatus === 'failed'
            ? 'failed'
            : existing?.uploadStatus === 'initialized' && live.statusCode === 0
              ? 'initialized'
              : 'uploaded',
        processingStatus: live.processingStatus,
        encodeProgress: live.encodeProgress,
        durationSeconds: live.lengthSeconds,
        availableResolutions: live.availableResolutions,
        hlsPath: live.hlsPath || `/${live.videoId}/playlist.m3u8`,
        thumbnailUrl: live.thumbnailUrl || existing?.thumbnailUrl,
        inBunny: true,
        inFirestore: Boolean(existing),
      });
    }

    return Array.from(map.values());
  }, [bunnyVideos, firestoreAssets]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    if (file && !newTitle.trim()) {
      const cleaned = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (cleaned) setNewTitle(cleaned.slice(0, 140));
    }
  };

  const handleCancelUpload = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setUploading(false);
    pushToast('Upload cancelled.', 'info');
  };

  const handleUploadOrInit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newTitle.trim()) {
      pushToast('Enter a video title to initialize a Bunny Stream upload.', 'error');
      return;
    }

    setCreating(true);
    setUploadProgress(null);

    try {
      const session = await studioService.initBunnyUpload(user, newTitle.trim());
      setTusSession(session);

      // Persist initialized video asset in shared Firestore /videoAssets/{videoId}
      await studioService.upsertVideoAsset(user, {
        id: session.videoId,
        bunnyVideoId: session.videoId,
        libraryId: session.libraryId,
        title: session.title,
        uploadStatus: selectedFile ? 'uploading' : 'initialized',
        processingStatus: 'uploading',
        encodeProgress: 0,
        durationSeconds: 0,
        availableResolutions: [],
        hlsPath: session.hlsPath || `/${session.videoId}/playlist.m3u8`,
        thumbnailUrl: session.thumbnailUrl || '',
      });

      if (selectedFile) {
        setCreating(false);
        setUploading(true);
        const controller = new AbortController();
        abortRef.current = controller;

        try {
          await studioService.uploadFileToBunnyTus(
            session,
            selectedFile,
            (progress) => setUploadProgress(progress),
            controller.signal
          );

          await studioService.upsertVideoAsset(user, {
            id: session.videoId,
            bunnyVideoId: session.videoId,
            libraryId: session.libraryId,
            title: session.title,
            uploadStatus: 'uploaded',
            processingStatus: 'processing',
            encodeProgress: 0,
            durationSeconds: 0,
            availableResolutions: [],
            hlsPath: session.hlsPath || `/${session.videoId}/playlist.m3u8`,
            thumbnailUrl: session.thumbnailUrl || '',
          });

          setNewTitle('');
          setSelectedFile(null);
          if (fileInputRef.current) fileInputRef.current.value = '';
          pushToast(`Uploaded "${session.title}" to Bunny Stream. HLS encoding in progress.`, 'success');
          await loadLibrary();
        } catch (uploadErr) {
          await studioService
            .upsertVideoAsset(user, {
              id: session.videoId,
              bunnyVideoId: session.videoId,
              libraryId: session.libraryId,
              title: session.title,
              uploadStatus: 'failed',
              processingStatus: 'failed',
              encodeProgress: 0,
              durationSeconds: 0,
              availableResolutions: [],
              hlsPath: session.hlsPath || `/${session.videoId}/playlist.m3u8`,
              thumbnailUrl: session.thumbnailUrl || '',
            })
            .catch(() => null);

          if ((uploadErr as Error).name !== 'AbortError') {
            pushToast(
              uploadErr instanceof Error ? uploadErr.message : 'Bunny Stream TUS upload failed.',
              'error'
            );
          }
          await loadLibrary();
        } finally {
          abortRef.current = null;
          setUploading(false);
        }
      } else {
        setNewTitle('');
        pushToast(`Signed TUS session created for ${session.videoId} and saved to Firestore.`, 'success');
        await loadLibrary();
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to initialize Bunny upload.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleRefreshSingle = async (videoId: string) => {
    if (!user) return;
    setRefreshingId(videoId);
    try {
      const live = await studioService.getBunnyVideoStatus(user, videoId);
      await studioService.upsertVideoAsset(user, {
        id: live.videoId,
        bunnyVideoId: live.videoId,
        libraryId: live.libraryId,
        title: live.title,
        uploadStatus: live.processingStatus === 'failed' ? 'failed' : 'uploaded',
        processingStatus: live.processingStatus,
        encodeProgress: live.encodeProgress,
        durationSeconds: live.lengthSeconds,
        availableResolutions: live.availableResolutions,
        hlsPath: live.hlsPath || `/${live.videoId}/playlist.m3u8`,
        thumbnailUrl: live.thumbnailUrl || '',
      });
      await loadLibrary();
      pushToast(`Synced status for "${live.title}": ${live.processingStatus} (${live.encodeProgress}%).`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to refresh Bunny video status.', 'error');
    } finally {
      setRefreshingId(null);
    }
  };

  const handleDelete = async (row: MergedVideoRow) => {
    if (!user || !isPlatformSuperAdminRole(studioRole)) return;
    try {
      if (row.inBunny && !unconfiguredMsg) {
        await studioService.deleteBunnyVideo(user, row.videoId);
      }
      if (row.inFirestore) {
        await studioService.deleteVideoAsset(row.videoId);
      }
      pushToast(`Deleted video asset "${row.title}".`, 'info');
      await loadLibrary();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to delete video asset.', 'error');
    }
  };

  const handleCopyGuid = async (videoId: string) => {
    try {
      await navigator.clipboard.writeText(videoId);
      setCopiedId(videoId);
      setTimeout(() => setCopiedId((prev) => (prev === videoId ? null : prev)), 1800);
      pushToast('Copied Bunny Video GUID.', 'success');
    } catch {
      pushToast(`GUID: ${videoId}`, 'info');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Bunny Stream Video Library</h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Direct TUS 1.0.0 video uploads, shared Cloud Firestore asset tracking, HLS encoding sync, and signed CDN URLs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadLibrary()}
          disabled={loading || uploading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Sync Library
        </button>
      </div>

      {/* Security & Integration Readiness Summary (booleans only, never leaks secrets) */}
      {systemStatus && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[#141417] border border-white/10 flex items-center justify-between">
            <span className="text-zinc-400">Bunny Stream API</span>
            <span
              className={
                systemStatus.integrations.bunnyStreamConfigured
                  ? 'text-emerald-400 font-semibold'
                  : 'text-[#FF3B9A] font-semibold'
              }
            >
              {systemStatus.integrations.bunnyStreamConfigured ? 'Connected' : 'Secrets Pending'}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-[#141417] border border-white/10 flex items-center justify-between">
            <span className="text-zinc-400">CDN Token Auth (V2)</span>
            <span
              className={
                systemStatus.integrations.bunnyTokenAuthConfigured
                  ? 'text-emerald-400 font-semibold'
                  : 'text-[#FF3B9A] font-semibold'
              }
            >
              {systemStatus.integrations.bunnyTokenAuthConfigured ? 'Signed HLS Active' : 'Token Key Pending'}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-[#141417] border border-white/10 flex items-center justify-between">
            <span className="text-zinc-400">Webhook Verification</span>
            <span
              className={
                systemStatus.integrations.bunnyWebhookConfigured
                  ? 'text-emerald-400 font-semibold'
                  : 'text-[#FF3B9A] font-semibold'
              }
            >
              {systemStatus.integrations.bunnyWebhookConfigured ? 'HMAC-SHA256 Active' : 'Secret Pending'}
            </span>
          </div>
        </div>
      )}

      {unconfiguredMsg && (
        <div className="p-6 rounded-2xl bg-[#D8006C]/20 border border-[#D8006C]/70 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#FF3B9A] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-base font-bold text-white">Bunny Stream Server Secrets Required</h2>
              <p className="text-xs text-[#ECEEF0]/90 mt-1 leading-relaxed">{unconfiguredMsg}</p>
            </div>
          </div>
          <div className="p-4 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-zinc-300 space-y-1">
            <p>BUNNY_STREAM_LIBRARY_ID=&lt;your_library_id&gt;</p>
            <p>BUNNY_STREAM_API_KEY=&lt;your_stream_api_key&gt;</p>
            <p>BUNNY_STREAM_READ_API_KEY=&lt;your_read_only_api_key&gt;</p>
            <p>BUNNY_STREAM_CDN_HOSTNAME=&lt;vz-xxxx.b-cdn.net&gt;</p>
            <p>BUNNY_STREAM_TOKEN_KEY=&lt;your_token_auth_key&gt;</p>
            <p>BUNNY_STREAM_WEBHOOK_SECRET=&lt;your_webhook_secret_or_read_key&gt;</p>
          </div>
        </div>
      )}

      {/* Upload Video File or Initialize Signed TUS Session */}
      <form onSubmit={handleUploadOrInit} className="p-5 rounded-2xl bg-[#141417] border border-white/10 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-sm font-bold text-white flex items-center gap-2">
            <UploadCloud className="w-4 h-4 text-[#FF3B9A]" />
            Direct TUS 1.0.0 Video Upload to Bunny Stream
          </h2>
          <span className="text-[11px] text-zinc-500">Chunked 5 MB resumable upload · Zero client API keys</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label htmlFor="bunny-upload-title" className="block text-xs text-zinc-300 mb-1">
              Video Asset Title *
            </label>
            <input
              id="bunny-upload-title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              disabled={creating || uploading}
              placeholder="e.g. Vikram Rana Master 4K"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white disabled:opacity-50"
            />
          </div>

          <div>
            <label htmlFor="bunny-upload-file" className="block text-xs text-zinc-300 mb-1">
              Source Video File (optional — omit to sign session only)
            </label>
            <input
              ref={fileInputRef}
              id="bunny-upload-file"
              type="file"
              accept="video/*,.mp4,.mkv,.mov,.webm"
              onChange={handleFileChange}
              disabled={creating || uploading}
              className="w-full px-3 py-2 rounded-xl bg-[#000000] border border-white/15 text-xs text-zinc-300 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-white/10 file:text-white file:text-xs file:font-semibold file:cursor-pointer disabled:opacity-50"
            />
          </div>
        </div>

        {selectedFile && (
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs">
            <div className="flex items-center gap-2 text-zinc-200 min-w-0">
              <FileVideo className="w-4 h-4 text-[#FF3B9A] shrink-0" />
              <span className="truncate font-medium">{selectedFile.name}</span>
              <span className="text-zinc-500 shrink-0">({formatBytes(selectedFile.size)})</span>
            </div>
            {!uploading && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                aria-label="Clear selected video file"
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {uploading && uploadProgress && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300">
                Uploading directly to Bunny Stream TUS… {formatBytes(uploadProgress.uploadedBytes)} /{' '}
                {formatBytes(uploadProgress.totalBytes)}
              </span>
              <span className="font-bold text-white tabular-nums">{uploadProgress.percent}%</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#D8006C] transition-all duration-200"
                style={{ width: `${uploadProgress.percent}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          {uploading && (
            <button
              type="button"
              onClick={handleCancelUpload}
              className="px-4 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/15 text-zinc-200 font-semibold text-xs cursor-pointer"
            >
              Cancel Upload
            </button>
          )}
          <button
            type="submit"
            disabled={creating || uploading || Boolean(unconfiguredMsg)}
            className="px-5 py-2.5 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs cursor-pointer disabled:opacity-50"
          >
            {creating
              ? 'Signing TUS Session…'
              : uploading
                ? `Uploading ${uploadProgress?.percent ?? 0}%…`
                : selectedFile
                  ? 'Upload Video to Bunny Stream'
                  : 'Create Video & Sign TUS Session'}
          </button>
        </div>
      </form>

      {tusSession && (
        <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-3">
            <p className="font-semibold text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              Bunny Stream Asset Ready — Video GUID: {tusSession.videoId}
            </p>
            <button
              type="button"
              onClick={() => void handleCopyGuid(tusSession.videoId)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 font-semibold cursor-pointer"
            >
              {copiedId === tusSession.videoId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              Copy GUID
            </button>
          </div>
          <p className="text-zinc-300 font-mono break-all">TUS Endpoint: {tusSession.tusUploadEndpoint}</p>
          <p className="text-zinc-300 font-mono break-all">HLS Path: {tusSession.hlsPath}</p>
        </div>
      )}

      {/* Unified Bunny Stream + Firestore Video Assets Table */}
      <div className="rounded-2xl bg-[#141417] border border-white/10 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-zinc-400">Syncing Bunny Stream & Cloud Firestore assets…</div>
        ) : mergedVideos.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-400">
            No Bunny Stream video assets recorded yet. Upload a video above once server secrets are configured.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.03] border-b border-white/10 text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Title & Bunny GUID</th>
                  <th className="px-4 py-3">Upload</th>
                  <th className="px-4 py-3">Encoding</th>
                  <th className="px-4 py-3">Duration / Resolutions</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {mergedVideos.map((v) => (
                  <tr key={v.videoId} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{v.title}</p>
                      <p className="text-[11px] text-zinc-500 font-mono">{v.videoId}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`uppercase text-[10px] font-bold tracking-wider ${
                          v.uploadStatus === 'uploaded'
                            ? 'text-emerald-400'
                            : v.uploadStatus === 'failed'
                              ? 'text-rose-400'
                              : 'text-[#FF3B9A]'
                        }`}
                      >
                        {v.uploadStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          v.processingStatus === 'ready'
                            ? 'text-emerald-400 font-semibold'
                            : v.processingStatus === 'failed'
                              ? 'text-rose-400 font-semibold'
                              : 'text-[#FF3B9A]'
                        }
                      >
                        {v.processingStatus} ({v.encodeProgress}%)
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-300 tabular-nums">
                      <span>{formatDuration(v.durationSeconds)}</span>
                      {v.availableResolutions.length > 0 && (
                        <p className="text-[11px] text-zinc-500">{v.availableResolutions.join(', ')}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyGuid(v.videoId)}
                          aria-label={`Copy GUID for ${v.title}`}
                          className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-zinc-200 cursor-pointer"
                        >
                          {copiedId === v.videoId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        {!unconfiguredMsg && (
                          <button
                            type="button"
                            onClick={() => void handleRefreshSingle(v.videoId)}
                            disabled={refreshingId === v.videoId}
                            aria-label={`Refresh status for ${v.title}`}
                            className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-zinc-200 cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${refreshingId === v.videoId ? 'animate-spin' : ''}`} />
                          </button>
                        )}
                        {isPlatformSuperAdminRole(studioRole) && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(v)}
                            className="p-1.5 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                            aria-label={`Delete Bunny video ${v.title}`}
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

