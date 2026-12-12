import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  Film,
  Layers,
  Link2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatSecondsToHms,
  parseHmsToSeconds,
  STANDARD_AD_CATEGORIES,
  type AdBreakCatalogItem,
  type AdBreakFormat,
  type AdBreakPlacementMode,
  type AdCampaignAssignment,
  type AdCampaignRecord,
  type AdScheduleVersion,
  type CalculatedAdScheduleResult,
  type ConflictResolutionPriority,
  type ContentAdSettings,
  type GlobalAdSettings,
  type ResolvedAdBreakSlot,
  type VideoAdBreak,
  type VideoAdPlacementType,
} from '../../../shared/contracts';
import { formatInrFromPaise, platformApiService } from '../../services/platformApiService';
import { AdBreakAnalyticsPanel } from './AdBreakAnalyticsPanel';
import { AdBreakTimelineCanvas } from './AdBreakTimelineCanvas';
import { GlobalAdSettingsPanel } from './GlobalAdSettingsPanel';

interface VideoAdBreakManagerProps {
  canEditGlobal: boolean;
  onToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

type SubView = 'timeline' | 'global' | 'analytics';
type CatalogFilter = 'all' | 'movie' | 'episode';

interface ContentWorkspaceState {
  content: {
    content_id: string;
    title: string;
    subtitle: string;
    content_type: 'movie' | 'episode';
    duration_seconds: number;
    poster_url: string;
    stream_preview_url?: string;
    genres: string[];
    language: string;
  };
  globalSettings: GlobalAdSettings;
  contentSettings: ContentAdSettings;
  customBreaks: VideoAdBreak[];
  calculatedSchedule: CalculatedAdScheduleResult;
  assignments: AdCampaignAssignment[];
  versions: AdScheduleVersion[];
  eligibleCampaigns: AdCampaignRecord[];
}

export function VideoAdBreakManager({ canEditGlobal, onToast }: VideoAdBreakManagerProps) {
  const [subView, setSubView] = useState<SubView>('timeline');
  const [catalog, setCatalog] = useState<AdBreakCatalogItem[]>([]);
  const [globalSettings, setGlobalSettings] = useState<GlobalAdSettings | null>(null);
  const [selectedContentId, setSelectedContentId] = useState<string>('');
  const [workspace, setWorkspace] = useState<ContentWorkspaceState | null>(null);

  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Left Panel filters
  const [searchQuery, setSearchQuery] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('all');

  // Center Panel preview player state
  const [previewTime, setPreviewTime] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [simulatingBreak, setSimulatingBreak] = useState<{
    slot: ResolvedAdBreakSlot;
    countdown: number;
    resumeAt: number;
  } | null>(null);
  const previewTimerRef = useRef<number | null>(null);

  // Add Custom Break Form
  const [newTimecode, setNewTimecode] = useState('00:05:30');
  const [newPlacement, setNewPlacement] = useState<VideoAdPlacementType>('mid_roll');
  const [newLabel, setNewLabel] = useState('');

  // Right Panel Inspector
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [editTimecode, setEditTimecode] = useState('');
  const [editPlacement, setEditPlacement] = useState<VideoAdPlacementType>('mid_roll');
  const [editMaxAds, setEditMaxAds] = useState('2');
  const [editMaxDuration, setEditMaxDuration] = useState('45');
  const [editPriority, setEditPriority] = useState('10');
  const [editEnabled, setEditEnabled] = useState(true);
  const [editLabel, setEditLabel] = useState('');
  const [editCategories, setEditCategories] = useState<string[]>([]);
  const [editFormats, setEditFormats] = useState<AdBreakFormat[]>(['direct_sponsor', 'video_mp4', 'vast_tag']);

  // Campaign assignment state
  const [assignCampaignId, setAssignCampaignId] = useState('');
  const [assignPriority, setAssignPriority] = useState('90');

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setError(null);
    try {
      const res = await platformApiService.listAdBreakCatalog();
      setCatalog(res.items);
      setGlobalSettings(res.globalSettings);
      if (!selectedContentId && res.items.length > 0) {
        setSelectedContentId(res.items[0].content_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load catalog for Ad Break Manager.');
    } finally {
      setLoadingCatalog(false);
    }
  }, [selectedContentId]);

  const loadWorkspace = useCallback(async (contentId: string) => {
    if (!contentId) return;
    setLoadingWorkspace(true);
    setError(null);
    try {
      const ws = await platformApiService.getContentAdWorkspace(contentId);
      setWorkspace(ws);
      setGlobalSettings(ws.globalSettings);
      setPreviewTime(0);
      setPreviewPlaying(false);
      setSimulatingBreak(null);
      const firstSlot = ws.calculatedSchedule.timelineSlots[0] || null;
      setSelectedSlotId((prev) =>
        prev && ws.calculatedSchedule.timelineSlots.some((s) => s.id === prev) ? prev : firstSlot?.id || null
      );
      if (ws.eligibleCampaigns.length > 0 && !assignCampaignId) {
        setAssignCampaignId(ws.eligibleCampaigns[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load video ad schedule workspace.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, [assignCampaignId]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (selectedContentId) {
      void loadWorkspace(selectedContentId);
    }
  }, [selectedContentId, loadWorkspace]);

  // Video preview playback clock
  useEffect(() => {
    if (!previewPlaying || !workspace || simulatingBreak) {
      if (previewTimerRef.current) window.clearInterval(previewTimerRef.current);
      return;
    }
    const maxSec = workspace.content.duration_seconds;
    previewTimerRef.current = window.setInterval(() => {
      setPreviewTime((prev) => {
        const next = prev + 1;
        if (next >= maxSec) {
          setPreviewPlaying(false);
          return maxSec;
        }
        return next;
      });
    }, 1000);
    return () => {
      if (previewTimerRef.current) window.clearInterval(previewTimerRef.current);
    };
  }, [previewPlaying, workspace, simulatingBreak]);

  // Ad break preview simulator countdown
  useEffect(() => {
    if (!simulatingBreak) return;
    if (simulatingBreak.countdown <= 0) {
      const resume = simulatingBreak.resumeAt;
      setSimulatingBreak(null);
      setPreviewTime(resume);
      return;
    }
    const t = window.setTimeout(() => {
      setSimulatingBreak((prev) => (prev ? { ...prev, countdown: prev.countdown - 1 } : null));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [simulatingBreak]);

  const selectedSlot: ResolvedAdBreakSlot | null = useMemo(() => {
    if (!workspace || !selectedSlotId) return null;
    return workspace.calculatedSchedule.timelineSlots.find((s) => s.id === selectedSlotId) || null;
  }, [workspace, selectedSlotId]);

  // Sync inspector fields when selectedSlot changes
  useEffect(() => {
    if (!selectedSlot) return;
    setEditTimecode(formatSecondsToHms(selectedSlot.timestamp_seconds));
    setEditPlacement(selectedSlot.placement_type);
    setEditMaxAds(String(selectedSlot.maximum_ads));
    setEditMaxDuration(String(selectedSlot.maximum_duration_seconds));
    setEditPriority(String(selectedSlot.priority));
    setEditEnabled(selectedSlot.enabled);
    setEditLabel(selectedSlot.label || '');
    setEditCategories(selectedSlot.allowed_categories);
    setEditFormats(selectedSlot.allowed_formats);
  }, [selectedSlot]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((item) => {
      if (catalogFilter !== 'all' && item.content_type !== catalogFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.genres.some((g) => g.toLowerCase().includes(q)) ||
        item.language.toLowerCase().includes(q)
      );
    });
  }, [catalog, searchQuery, catalogFilter]);

  const refreshBoth = async () => {
    await Promise.all([loadCatalog(), selectedContentId ? loadWorkspace(selectedContentId) : Promise.resolve()]);
  };

  const handleModeChange = async (mode: AdBreakPlacementMode) => {
    if (!workspace) return;
    setBusy(`mode_${mode}`);
    setError(null);
    try {
      await platformApiService.updateContentAdSettings(workspace.content.content_id, {
        placement_mode: mode,
        automatic_ads_enabled: mode === 'automatic' || mode === 'hybrid',
        custom_ads_enabled: mode === 'custom' || mode === 'hybrid',
      });
      onToast(`Switched ${workspace.content.title} to ${mode.toUpperCase()} mode`, 'success');
      await refreshBoth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch placement mode.');
    } finally {
      setBusy(null);
    }
  };

  const handleToggleContentFlag = async (
    patch: Partial<{
      ads_disabled: boolean;
      allow_pre_roll: boolean;
      allow_post_roll: boolean;
      conflict_priority: ConflictResolutionPriority;
    }>
  ) => {
    if (!workspace) return;
    setBusy('content_settings');
    setError(null);
    try {
      await platformApiService.updateContentAdSettings(workspace.content.content_id, patch);
      onToast('Updated video ad schedule settings', 'success');
      await refreshBoth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update video ad settings.');
    } finally {
      setBusy(null);
    }
  };

  const handleAddBreakAt = async (seconds: number, placement: VideoAdPlacementType, label?: string) => {
    if (!workspace) return;
    setBusy('add_break');
    setError(null);
    try {
      const targetSec =
        placement === 'pre_roll' ? 0 : placement === 'post_roll' ? workspace.content.duration_seconds : seconds;
      const res = await platformApiService.createVideoAdBreak(workspace.content.content_id, {
        timestamp_seconds: targetSec,
        placement_type: placement,
        label: label?.trim() || undefined,
      });
      setSelectedSlotId(res.adBreak.id);
      setNewLabel('');
      onToast(`Added custom ${placement.replace('_', '-')} break at ${formatSecondsToHms(targetSec)}`, 'success');
      await refreshBoth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add custom ad break.');
    } finally {
      setBusy(null);
    }
  };

  const handleAddBreakForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    if (newPlacement === 'pre_roll') {
      await handleAddBreakAt(0, 'pre_roll', newLabel);
      return;
    }
    if (newPlacement === 'post_roll') {
      await handleAddBreakAt(workspace.content.duration_seconds, 'post_roll', newLabel);
      return;
    }
    const parsed = parseHmsToSeconds(newTimecode);
    if (parsed === null) {
      setError('Enter a valid timestamp in HH:MM:SS or MM:SS format (e.g., 00:05:30).');
      return;
    }
    await handleAddBreakAt(parsed, newPlacement, newLabel);
  };

  const handleMoveCustomBreak = async (breakId: string, nextSeconds: number) => {
    setBusy('move_break');
    setError(null);
    try {
      await platformApiService.updateVideoAdBreak(breakId, { timestamp_seconds: nextSeconds });
      onToast(`Moved custom break to ${formatSecondsToHms(nextSeconds)}`, 'success');
      await refreshBoth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid drag position: minimum gap or duration rule violated.');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveSelectedBreak = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot || selectedSlot.break_source !== 'custom' || !workspace) return;
    const parsed =
      editPlacement === 'pre_roll'
        ? 0
        : editPlacement === 'post_roll'
          ? workspace.content.duration_seconds
          : parseHmsToSeconds(editTimecode);
    if (parsed === null) {
      setError('Enter a valid HH:MM:SS timestamp.');
      return;
    }
    setBusy('save_break');
    setError(null);
    try {
      await platformApiService.updateVideoAdBreak(selectedSlot.id, {
        timestamp_seconds: parsed,
        placement_type: editPlacement,
        maximum_ads: Math.max(1, Number(editMaxAds) || 1),
        maximum_duration_seconds: Math.max(10, Number(editMaxDuration) || 30),
        priority: Math.max(1, Number(editPriority) || 10),
        enabled: editEnabled,
        label: editLabel.trim() || undefined,
        allowed_categories: editCategories,
        allowed_formats: editFormats,
      });
      onToast('Saved custom ad break configuration', 'success');
      await refreshBoth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save ad break changes.');
    } finally {
      setBusy(null);
    }
  };

  const handleQuickToggleBreak = async (slot: ResolvedAdBreakSlot) => {
    if (slot.break_source !== 'custom') return;
    setBusy(`toggle_${slot.id}`);
    setError(null);
    try {
      await platformApiService.updateVideoAdBreak(slot.id, { enabled: !slot.enabled });
      onToast(`${slot.enabled ? 'Disabled' : 'Enabled'} break at ${slot.timecode}`, 'success');
      await refreshBoth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to toggle ad break.');
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteBreak = async (breakId: string) => {
    setBusy(`del_${breakId}`);
    setError(null);
    try {
      await platformApiService.deleteVideoAdBreak(breakId);
      onToast('Deleted custom ad break', 'success');
      await refreshBoth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete ad break.');
    } finally {
      setBusy(null);
    }
  };

  const handlePublishSchedule = async () => {
    if (!workspace) return;
    setBusy('publish');
    setError(null);
    try {
      const res = await platformApiService.publishAdSchedule(workspace.content.content_id);
      onToast(
        `Published immutable schedule v${res.version.schedule_version} (${res.version.schedule_snapshot.breaks.length} active breaks)`,
        'success'
      );
      await refreshBoth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish ad schedule.');
    } finally {
      setBusy(null);
    }
  };

  const handleAssignCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !selectedSlot || !assignCampaignId) return;
    setBusy('assign_campaign');
    setError(null);
    try {
      await platformApiService.assignCampaignToAdBreak(selectedSlot.id, {
        content_id: workspace.content.content_id,
        campaign_id: assignCampaignId,
        priority: Math.max(1, Number(assignPriority) || 1),
      });
      onToast('Campaign assigned to ad break', 'success');
      await loadWorkspace(workspace.content.content_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign campaign to this break.');
    } finally {
      setBusy(null);
    }
  };

  const handleRemoveAssignment = async (assignmentId: string) => {
    if (!workspace) return;
    setBusy(`rm_${assignmentId}`);
    setError(null);
    try {
      await platformApiService.removeCampaignAssignment(assignmentId);
      onToast('Removed campaign assignment', 'success');
      await loadWorkspace(workspace.content.content_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove campaign assignment.');
    } finally {
      setBusy(null);
    }
  };

  const startBreakPreview = (slot: ResolvedAdBreakSlot) => {
    setPreviewPlaying(false);
    setPreviewTime(slot.timestamp_seconds);
    setSimulatingBreak({
      slot,
      countdown: 5,
      resumeAt: slot.timestamp_seconds,
    });
  };

  const selectedSlotAssignments = useMemo(() => {
    if (!workspace || !selectedSlot) return [];
    return workspace.assignments
      .filter((a) => a.ad_break_id === selectedSlot.id)
      .sort((a, b) => b.priority - a.priority);
  }, [workspace, selectedSlot]);

  const campaignMap = useMemo(() => {
    const map = new Map<string, AdCampaignRecord>();
    workspace?.eligibleCampaigns.forEach((c) => map.set(c.id, c));
    return map;
  }, [workspace]);

  const latestVersion = workspace?.versions[0]?.schedule_version || 0;

  return (
    <div className="space-y-5" data-testid="video-ad-break-manager">
      {/* Sub-Navigation Bar: Timeline Editor | Global Default Rules | Ad Break Analytics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-[#0D0D0F] border border-white/10">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[#FF3B9A]">
            Advertising Management · Video Ad Break Manager
          </p>
          <h2 className="font-display text-xl font-bold text-white mt-0.5">
            Automatic, Custom &amp; Hybrid Ad Break Studio
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Video Ad Break Manager views">
          {(
            [
              { id: 'timeline', label: 'Visual Timeline Editor', icon: Film },
              { id: 'global', label: 'Global Default Rules', icon: Settings2 },
              { id: 'analytics', label: 'Break Analytics & Reports', icon: BarChart3 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubView(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#D8006C] text-[#ECEEF0]'
                    : 'bg-[#000000] text-[#B8BEC6] border border-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-200 hover:text-white text-[11px] font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* SUB-VIEW 2: Global Default Rules (STEP 02 & STEP 08) */}
      {subView === 'global' && globalSettings && (
        <GlobalAdSettingsPanel
          settings={globalSettings}
          catalog={catalog}
          canEditGlobal={canEditGlobal}
          onUpdated={refreshBoth}
          onToast={onToast}
        />
      )}

      {/* SUB-VIEW 3: Ad Break Analytics & Reports (STEP 09) */}
      {subView === 'analytics' && <AdBreakAnalyticsPanel catalog={catalog} onToast={onToast} />}

      {/* SUB-VIEW 1: 3-Panel Visual Ad Break Timeline Editor (STEP 03, 04, 05, 06) */}
      {subView === 'timeline' && (
        <div className="space-y-4">
          {/* Top Video Mode & Summary Header Strip */}
          {workspace && (
            <section className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={workspace.content.poster_url}
                    alt={workspace.content.title}
                    className="w-12 h-16 rounded-lg object-cover border border-white/10 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-lg font-bold text-white truncate">
                        {workspace.content.title}
                      </h3>
                      <span className="text-[11px] font-mono tabular-nums text-[#FF3B9A] font-semibold">
                        {formatSecondsToHms(workspace.content.duration_seconds)}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        · Published v{latestVersion}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 truncate mt-0.5">
                      {workspace.content.subtitle} · {workspace.content.language} ·{' '}
                      {workspace.content.genres.join(', ')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#000000] border border-white/10 text-xs text-[#B8BEC6] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={workspace.contentSettings.ads_disabled}
                      disabled={busy !== null}
                      onChange={(e) => void handleToggleContentFlag({ ads_disabled: e.target.checked })}
                      className="accent-rose-500"
                    />
                    Disable Ads on Title
                  </label>

                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handlePublishSchedule()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {busy === 'publish' ? 'Publishing…' : `Publish Schedule v${latestVersion + 1}`}
                  </button>
                </div>
              </div>

              {/* 3 Mode Selector Cards + Schedule Readout */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-3 border-t border-white/10">
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        mode: 'automatic',
                        title: 'Automatic',
                        desc: `Every ${Math.round(workspace.calculatedSchedule.effectiveIntervalSeconds / 60)} min`,
                      },
                      {
                        mode: 'custom',
                        title: 'Custom',
                        desc: 'Manual timestamps only',
                      },
                      {
                        mode: 'hybrid',
                        title: 'Hybrid',
                        desc: 'Global auto + custom merged',
                      },
                    ] as const
                  ).map((card) => {
                    const selected = workspace.contentSettings.placement_mode === card.mode;
                    return (
                      <button
                        key={card.mode}
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void handleModeChange(card.mode)}
                        className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#D8006C]/25 border-[#D8006C] text-white'
                            : 'bg-[#000000] border-white/10 text-[#B8BEC6] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display text-sm font-bold">{card.title}</span>
                          {selected && <span className="text-[10px] font-bold text-[#FF3B9A] uppercase">Active</span>}
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-0.5">{card.desc}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Live Schedule Breakdown + Conflict Priority */}
                <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
                  <div className="p-2.5 rounded-xl bg-[#000000] border border-white/10">
                    <p className="text-[10px] text-zinc-400">Auto Breaks</p>
                    <p className="font-display text-base font-bold text-[#FF3B9A]">
                      {workspace.calculatedSchedule.summary.automaticCount}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#000000] border border-white/10">
                    <p className="text-[10px] text-zinc-400">Custom Breaks</p>
                    <p className="font-display text-base font-bold text-[#FF3B9A]">
                      {workspace.calculatedSchedule.summary.customCount}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#000000] border border-white/10">
                    <p className="text-[10px] text-zinc-400">Final Active</p>
                    <p className="font-display text-base font-bold text-white">
                      {workspace.calculatedSchedule.summary.finalEnabledCount}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#000000] border border-white/10">
                    <p className="text-[10px] text-zinc-400">Conflicts</p>
                    <p className="font-display text-base font-bold text-rose-400">
                      {workspace.calculatedSchedule.summary.conflictCount}
                    </p>
                  </div>
                </div>
              </div>

              {/* Hybrid Conflict Priority & Edge Slot Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2 border-t border-white/[0.06]">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 text-[#B8BEC6] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={workspace.contentSettings.allow_pre_roll}
                      disabled={busy !== null}
                      onChange={(e) => void handleToggleContentFlag({ allow_pre_roll: e.target.checked })}
                      className="accent-[#D8006C]"
                    />
                    Pre-Roll Enabled
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[#B8BEC6] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={workspace.contentSettings.allow_post_roll}
                      disabled={busy !== null}
                      onChange={(e) => void handleToggleContentFlag({ allow_post_roll: e.target.checked })}
                      className="accent-[#D8006C]"
                    />
                    Post-Roll Enabled
                  </label>
                </div>

                {workspace.contentSettings.placement_mode === 'hybrid' && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="ab-conflict-prio" className="text-zinc-400">
                      Conflict Priority:
                    </label>
                    <select
                      id="ab-conflict-prio"
                      value={workspace.contentSettings.conflict_priority}
                      disabled={busy !== null}
                      onChange={(e) =>
                        void handleToggleContentFlag({
                          conflict_priority: e.target.value as ConflictResolutionPriority,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                    >
                      <option value="custom_first">Custom Break Wins (Default)</option>
                      <option value="auto_first">Automatic Interval Wins</option>
                    </select>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 3-Panel Studio Grid (STEP 05) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* LEFT PANEL (3 cols): Content Library Selector */}
            <aside className="lg:col-span-3 p-4 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-white">Content Catalog</h3>
                <span className="text-[11px] text-zinc-400 tabular-nums">{filteredCatalog.length} videos</span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search movies & episodes…"
                  aria-label="Search movies and episodes"
                  className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-1 bg-[#000000] p-1 rounded-lg border border-white/10 text-[11px]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'movie', label: 'Movies' },
                    { id: 'episode', label: 'Episodes' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCatalogFilter(f.id)}
                    className={`py-1 rounded font-semibold cursor-pointer ${
                      catalogFilter === f.id ? 'bg-[#D8006C] text-[#ECEEF0]' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {loadingCatalog ? (
                <p className="text-xs text-zinc-500 py-6 text-center">Loading catalog…</p>
              ) : (
                <div className="space-y-1.5 max-h-[680px] overflow-y-auto pr-1">
                  {filteredCatalog.map((item) => {
                    const active = item.content_id === selectedContentId;
                    return (
                      <button
                        key={item.content_id}
                        type="button"
                        onClick={() => setSelectedContentId(item.content_id)}
                        className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-center gap-2.5 cursor-pointer ${
                          active
                            ? 'bg-[#D8006C]/25 border-[#D8006C] text-white'
                            : 'bg-[#000000] border-white/[0.08] text-[#B8BEC6] hover:border-white/20'
                        }`}
                      >
                        <img
                          src={item.poster_url}
                          alt=""
                          className="w-9 h-12 rounded object-cover shrink-0 border border-white/10"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                          <p className="text-[10px] text-zinc-400 truncate">
                            {formatSecondsToHms(item.duration_seconds)} · {item.placement_mode.toUpperCase()}
                          </p>
                          <p className="text-[10px] text-[#FF3B9A] tabular-nums mt-0.5">
                            {item.ads_disabled
                              ? 'Ads Disabled'
                              : `${item.final_break_count} breaks (v${item.published_version})`}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* CENTER PANEL (6 cols): Video Preview + Interactive Timeline + Add Custom Form + Schedule Table */}
            <main className="lg:col-span-6 space-y-4">
              {loadingWorkspace || !workspace ? (
                <div className="p-10 rounded-2xl bg-[#0D0D0F] border border-white/10 text-center text-xs text-zinc-400">
                  Loading video timeline workspace…
                </div>
              ) : (
                <>
                  {/* Studio Preview Monitor with Ad Break Simulator */}
                  <section className="rounded-2xl bg-[#0D0D0F] border border-white/10 overflow-hidden">
                    <div className="relative aspect-video bg-[#000000] overflow-hidden">
                      <img
                        src={workspace.content.poster_url}
                        alt={workspace.content.title}
                        className="w-full h-full object-cover opacity-55"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#000000] via-[#000000]/30 to-transparent" />

                      {/* Simulated Ad Break Preview Overlay */}
                      {simulatingBreak && (
                        <div
                          data-testid="ad-break-preview-overlay"
                          className="absolute inset-0 z-20 bg-[#000000]/95 flex flex-col justify-between p-5"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="px-2 py-0.5 rounded bg-[#D8006C] text-[#ECEEF0] font-bold uppercase">
                              Ad Break Preview
                            </span>
                            <span className="text-[#FF3B9A] font-mono tabular-nums">
                              Resuming movie at {formatSecondsToHms(simulatingBreak.resumeAt)} in{' '}
                              {simulatingBreak.countdown}s
                            </span>
                          </div>
                          <div className="text-center space-y-2 max-w-md mx-auto">
                            <Sparkles className="w-7 h-7 text-[#FF3B9A] mx-auto" />
                            <h4 className="font-display text-lg font-bold text-white">
                              {simulatingBreak.slot.placement_type.replace('_', '-').toUpperCase()} ·{' '}
                              {simulatingBreak.slot.timecode}
                            </h4>
                            <p className="text-xs text-[#B8BEC6]">
                              Source: {simulatingBreak.slot.break_source.toUpperCase()} · Max{' '}
                              {simulatingBreak.slot.maximum_ads} ads · Limit{' '}
                              {simulatingBreak.slot.maximum_duration_seconds}s
                            </p>
                            <p className="text-[11px] text-zinc-400">
                              Watch &amp; Earn tracking automatically pauses during ad playback and resumes at exact saved position.
                            </p>
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                const resume = simulatingBreak.resumeAt;
                                setSimulatingBreak(null);
                                setPreviewTime(resume);
                              }}
                              className="px-3.5 py-1.5 rounded-lg bg-[#D8006C] text-[#ECEEF0] text-xs font-bold cursor-pointer"
                            >
                              End Preview &amp; Resume
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Transport Controls Overlay */}
                      <div className="absolute bottom-3 inset-x-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewPlaying((p) => !p)}
                            aria-label={previewPlaying ? 'Pause preview' : 'Play preview'}
                            className="w-9 h-9 rounded-full bg-[#D8006C] text-[#ECEEF0] flex items-center justify-center cursor-pointer"
                          >
                            {previewPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewTime((t) => Math.max(0, t - 10))}
                            aria-label="Rewind 10 seconds"
                            className="w-8 h-8 rounded-full bg-black/70 border border-white/15 text-white flex items-center justify-center cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewTime((t) => Math.min(workspace.content.duration_seconds, t + 10))
                            }
                            aria-label="Forward 10 seconds"
                            className="w-8 h-8 rounded-full bg-black/70 border border-white/15 text-white flex items-center justify-center cursor-pointer"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 py-1 rounded bg-black/75 border border-white/10 text-xs font-mono tabular-nums text-white">
                            {formatSecondsToHms(previewTime)} / {formatSecondsToHms(workspace.content.duration_seconds)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setNewTimecode(formatSecondsToHms(previewTime));
                            setNewPlacement('mid_roll');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black border border-white/20 text-[11px] font-semibold text-[#FF3B9A] cursor-pointer whitespace-nowrap"
                        >
                          Use Current Time ({formatSecondsToHms(previewTime)})
                        </button>
                      </div>
                    </div>

                    {/* Visual Timeline Canvas */}
                    <div className="p-4">
                      <AdBreakTimelineCanvas
                        durationSeconds={workspace.content.duration_seconds}
                        currentTimeSeconds={previewTime}
                        slots={workspace.calculatedSchedule.timelineSlots}
                        selectedSlotId={selectedSlotId}
                        onSeek={setPreviewTime}
                        onSelectSlot={(slot) => {
                          setSelectedSlotId(slot.id);
                          setPreviewTime(slot.timestamp_seconds);
                        }}
                        onAddBreakAtTimestamp={(sec) => void handleAddBreakAt(sec, 'mid_roll')}
                        onMoveCustomBreak={(id, nextSec) => void handleMoveCustomBreak(id, nextSec)}
                      />
                    </div>
                  </section>

                  {/* Add Custom Manual Ad Break Bar (STEP 03) */}
                  <section className="p-4 rounded-2xl bg-[#0D0D0F] border border-white/10">
                    <form onSubmit={handleAddBreakForm} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-3">
                        <label htmlFor="ab-new-time" className="block text-[11px] text-zinc-400 mb-1">
                          Timestamp (HH:MM:SS)
                        </label>
                        <input
                          id="ab-new-time"
                          type="text"
                          value={newTimecode}
                          disabled={newPlacement !== 'mid_roll'}
                          onChange={(e) => setNewTimecode(e.target.value)}
                          placeholder="00:05:30"
                          className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono disabled:opacity-50"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label htmlFor="ab-new-place" className="block text-[11px] text-zinc-400 mb-1">
                          Placement
                        </label>
                        <select
                          id="ab-new-place"
                          value={newPlacement}
                          onChange={(e) => setNewPlacement(e.target.value as VideoAdPlacementType)}
                          className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                        >
                          <option value="mid_roll">Mid-Roll</option>
                          <option value="pre_roll">Pre-Roll (00:00:00)</option>
                          <option value="post_roll">Post-Roll (End)</option>
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label htmlFor="ab-new-label" className="block text-[11px] text-zinc-400 mb-1">
                          Scene Cue Label
                        </label>
                        <input
                          id="ab-new-label"
                          type="text"
                          value={newLabel}
                          onChange={(e) => setNewLabel(e.target.value)}
                          placeholder="Act I Cliffhanger"
                          className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="submit"
                          disabled={busy !== null}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add Custom Break
                        </button>
                      </div>
                    </form>
                  </section>

                  {/* Final Calculated Schedule Table (STEP 04 & STEP 05) */}
                  <section className="p-4 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-bold text-white">
                          Resolved Ad Break Schedule ({workspace.calculatedSchedule.timelineSlots.length} markers ·{' '}
                          {workspace.calculatedSchedule.finalSchedule.length} active)
                        </h3>
                        <p className="text-[11px] text-zinc-400">
                          Click any row to inspect settings, assign campaigns, or preview the ad break.
                        </p>
                      </div>
                      {workspace.versions.length > 0 && (
                        <span className="text-[11px] text-zinc-400 font-mono">
                          Latest Published: v{workspace.versions[0].schedule_version}
                        </span>
                      )}
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/10 text-zinc-400">
                            <th className="py-2 pr-2">Timecode</th>
                            <th className="py-2 pr-2">Placement</th>
                            <th className="py-2 pr-2">Status</th>
                            <th className="py-2 pr-2">Limits</th>
                            <th className="py-2 pr-2">Assigned</th>
                            <th className="py-2 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06] tabular-nums">
                          {workspace.calculatedSchedule.timelineSlots.map((slot) => {
                            const isSelected = slot.id === selectedSlotId;
                            const assignedCount = workspace.assignments.filter(
                              (a) => a.ad_break_id === slot.id && a.status === 'active'
                            ).length;
                            const statusStyle =
                              slot.visual_status === 'CUSTOM'
                                ? 'text-[#FF3B9A]'
                                : slot.visual_status === 'AUTO'
                                  ? 'text-[#FF3B9A]'
                                  : slot.visual_status === 'CONFLICT'
                                    ? 'text-rose-400'
                                    : 'text-zinc-400';

                            return (
                              <tr
                                key={slot.id}
                                onClick={() => {
                                  setSelectedSlotId(slot.id);
                                  setPreviewTime(slot.timestamp_seconds);
                                }}
                                className={`cursor-pointer transition-colors ${
                                  isSelected ? 'bg-[#D8006C]/20' : 'hover:bg-white/[0.03]'
                                }`}
                              >
                                <td className="py-2.5 pr-2 font-mono font-semibold text-white">
                                  {slot.timecode}
                                  {slot.label && (
                                    <p className="font-sans text-[10px] font-normal text-zinc-400 truncate max-w-[140px]">
                                      {slot.label}
                                    </p>
                                  )}
                                </td>
                                <td className="py-2.5 pr-2 capitalize text-[#B8BEC6]">
                                  {slot.placement_type.replace('_', '-')}
                                </td>
                                <td className="py-2.5 pr-2">
                                  <span className={`font-bold ${statusStyle}`}>{slot.visual_status}</span>
                                  {slot.conflict_reason && (
                                    <p className="text-[10px] text-rose-300/90 max-w-[180px] leading-snug">
                                      {slot.conflict_reason}
                                    </p>
                                  )}
                                </td>
                                <td className="py-2.5 pr-2 text-zinc-400">
                                  {slot.maximum_ads} ads · {slot.maximum_duration_seconds}s
                                </td>
                                <td className="py-2.5 pr-2 text-[#B8BEC6]">
                                  {assignedCount > 0 ? `${assignedCount} pinned` : 'Auto-fill'}
                                </td>
                                <td
                                  className="py-2.5 text-right space-x-1 whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => startBreakPreview(slot)}
                                    title="Preview ad break"
                                    aria-label={`Preview ad break at ${slot.timecode}`}
                                    className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[11px] cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3 inline" />
                                  </button>
                                  {slot.break_source === 'custom' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => void handleQuickToggleBreak(slot)}
                                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] text-[#B8BEC6] cursor-pointer"
                                      >
                                        {slot.enabled ? 'Disable' : 'Enable'}
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={`Delete custom break at ${slot.timecode}`}
                                        onClick={() => void handleDeleteBreak(slot.id)}
                                        className="px-2 py-1 rounded bg-rose-600/80 hover:bg-rose-600 text-white text-[11px] cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3 inline" />
                                      </button>
                                    </>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                          {workspace.calculatedSchedule.timelineSlots.length === 0 && (
                            <tr>
                              <td colSpan={6} className="py-6 text-center text-zinc-500">
                                No ad breaks scheduled for this video (short-content rule or ads disabled).
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}
            </main>

            {/* RIGHT PANEL (3 cols): Selected Break Inspector & Campaign Assignment (STEP 05 & 06) */}
            <aside className="lg:col-span-3 space-y-4">
              {!workspace || !selectedSlot ? (
                <div className="p-5 rounded-2xl bg-[#0D0D0F] border border-white/10 text-xs text-zinc-400">
                  Select any marker on the timeline or row in the schedule table to inspect properties and assign sponsor campaigns.
                </div>
              ) : (
                <>
                  {/* Break Inspector */}
                  <section className="p-4 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#FF3B9A]">
                          {selectedSlot.visual_status} · {selectedSlot.break_source}
                        </p>
                        <h3 className="font-display text-base font-bold text-white flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-[#FF3B9A]" />
                          {selectedSlot.timecode}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => startBreakPreview(selectedSlot)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#FF3B9A]" />
                        Preview
                      </button>
                    </div>

                    {selectedSlot.conflict_reason && (
                      <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200">
                        {selectedSlot.conflict_reason}
                      </div>
                    )}

                    {selectedSlot.break_source === 'automatic' ? (
                      <div className="space-y-2 text-xs text-[#B8BEC6]">
                        <p className="text-zinc-400 leading-relaxed">
                          Generated automatically from Global Default Rules. To move or customize this slot without altering global defaults, create a Custom Break at your preferred timestamp.
                        </p>
                        <div className="p-3 rounded-xl bg-[#000000] border border-white/10 space-y-1 text-[11px]">
                          <p>
                            Placement:{' '}
                            <strong className="text-white capitalize">
                              {selectedSlot.placement_type.replace('_', '-')}
                            </strong>
                          </p>
                          <p>
                            Max Ads: <strong className="text-white">{selectedSlot.maximum_ads}</strong> · Duration Cap:{' '}
                            <strong className="text-white">{selectedSlot.maximum_duration_seconds}s</strong>
                          </p>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleSaveSelectedBreak} className="space-y-3 text-xs">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label htmlFor="ins-time" className="block text-[11px] text-zinc-400 mb-1">
                              Timestamp
                            </label>
                            <input
                              id="ins-time"
                              type="text"
                              value={editTimecode}
                              disabled={editPlacement !== 'mid_roll'}
                              onChange={(e) => setEditTimecode(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
                            />
                          </div>
                          <div>
                            <label htmlFor="ins-place" className="block text-[11px] text-zinc-400 mb-1">
                              Placement
                            </label>
                            <select
                              id="ins-place"
                              value={editPlacement}
                              onChange={(e) => setEditPlacement(e.target.value as VideoAdPlacementType)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                            >
                              <option value="mid_roll">Mid-Roll</option>
                              <option value="pre_roll">Pre-Roll</option>
                              <option value="post_roll">Post-Roll</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="ins-label" className="block text-[11px] text-zinc-400 mb-1">
                            Break Label
                          </label>
                          <input
                            id="ins-label"
                            type="text"
                            value={editLabel}
                            onChange={(e) => setEditLabel(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                          />
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label htmlFor="ins-maxads" className="block text-[10px] text-zinc-400 mb-1">
                              Max Ads
                            </label>
                            <input
                              id="ins-maxads"
                              type="number"
                              min={1}
                              max={6}
                              value={editMaxAds}
                              onChange={(e) => setEditMaxAds(e.target.value)}
                              className="w-full px-2 py-1.5 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
                            />
                          </div>
                          <div>
                            <label htmlFor="ins-dur" className="block text-[10px] text-zinc-400 mb-1">
                              Limit (s)
                            </label>
                            <input
                              id="ins-dur"
                              type="number"
                              min={10}
                              max={300}
                              value={editMaxDuration}
                              onChange={(e) => setEditMaxDuration(e.target.value)}
                              className="w-full px-2 py-1.5 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
                            />
                          </div>
                          <div>
                            <label htmlFor="ins-prio" className="block text-[10px] text-zinc-400 mb-1">
                              Priority
                            </label>
                            <input
                              id="ins-prio"
                              type="number"
                              min={1}
                              max={100}
                              value={editPriority}
                              onChange={(e) => setEditPriority(e.target.value)}
                              className="w-full px-2 py-1.5 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
                            />
                          </div>
                        </div>

                        <label className="flex items-center justify-between p-2.5 rounded-lg bg-[#000000] border border-white/10 cursor-pointer">
                          <span className="text-[#B8BEC6]">Break Enabled</span>
                          <input
                            type="checkbox"
                            checked={editEnabled}
                            onChange={(e) => setEditEnabled(e.target.checked)}
                            className="accent-[#D8006C]"
                          />
                        </label>

                        <div>
                          <p className="text-[11px] text-zinc-400 mb-1">Allowed Ad Formats</p>
                          <div className="flex flex-wrap gap-1.5">
                            {(['direct_sponsor', 'video_mp4', 'vast_tag'] as const).map((fmt) => {
                              const checked = editFormats.includes(fmt);
                              return (
                                <button
                                  key={fmt}
                                  type="button"
                                  onClick={() =>
                                    setEditFormats((prev) =>
                                      checked ? prev.filter((x) => x !== fmt) : [...prev, fmt]
                                    )
                                  }
                                  className={`px-2 py-1 rounded text-[10px] font-semibold border cursor-pointer ${
                                    checked
                                      ? 'bg-[#D8006C]/30 border-[#D8006C] text-[#FF3B9A]'
                                      : 'bg-[#000000] border-white/10 text-zinc-400'
                                  }`}
                                >
                                  {fmt.replace('_', ' ')}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <p className="text-[11px] text-zinc-400 mb-1">Allowed Categories ({editCategories.length})</p>
                          <div className="max-h-28 overflow-y-auto space-y-1 p-2 rounded-lg bg-[#000000] border border-white/10">
                            {STANDARD_AD_CATEGORIES.map((cat) => (
                              <label key={cat} className="flex items-center gap-2 text-[11px] text-[#B8BEC6] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={editCategories.includes(cat)}
                                  onChange={() =>
                                    setEditCategories((prev) =>
                                      prev.includes(cat) ? prev.filter((x) => x !== cat) : [...prev, cat]
                                    )
                                  }
                                  className="accent-[#D8006C]"
                                />
                                <span className="truncate">{cat}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        <div className="flex gap-2 pt-1">
                          <button
                            type="submit"
                            disabled={busy !== null}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-xs cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            Save Break
                          </button>
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => void handleDeleteBreak(selectedSlot.id)}
                            className="px-3 py-2 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </form>
                    )}
                  </section>

                  {/* STEP 06: Campaign Assignment & Eligibility Engine */}
                  <section className="p-4 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-3">
                    <div className="flex items-center gap-2">
                      <Link2 className="w-4 h-4 text-[#FF3B9A]" />
                      <div>
                        <h4 className="font-display text-sm font-bold text-white">Campaign Assignment</h4>
                        <p className="text-[11px] text-zinc-400">
                          Server verifies active status, schedule, budget &amp; frequency cap before serving.
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleAssignCampaign} className="space-y-2">
                      <div>
                        <label htmlFor="asgn-camp" className="block text-[11px] text-zinc-400 mb-1">
                          Eligible Active Campaign
                        </label>
                        <select
                          id="asgn-camp"
                          value={assignCampaignId}
                          onChange={(e) => setAssignCampaignId(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
                        >
                          {workspace.eligibleCampaigns.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.placementType.replace('_', '-')} · ₹{(c.cpmPaise / 100).toFixed(0)} eCPM)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={assignPriority}
                          onChange={(e) => setAssignPriority(e.target.value)}
                          aria-label="Assignment priority"
                          className="w-20 px-2.5 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
                          title="Priority (1-100, higher wins)"
                        />
                        <button
                          type="submit"
                          disabled={busy !== null || !assignCampaignId}
                          className="flex-1 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                        >
                          Assign to Break
                        </button>
                      </div>
                    </form>

                    {/* Active Assignments List */}
                    <div className="space-y-2 pt-1">
                      {selectedSlotAssignments.length > 0 ? (
                        selectedSlotAssignments.map((asgn) => {
                          const camp = campaignMap.get(asgn.campaign_id);
                          return (
                            <div
                              key={asgn.id}
                              className="p-2.5 rounded-xl bg-[#000000] border border-white/10 text-xs flex items-start justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-white truncate">
                                  P{asgn.priority} · {camp?.name || asgn.campaign_id}
                                </p>
                                {camp && (
                                  <p className="text-[10px] text-zinc-400">
                                    {camp.companyName} · Rem{' '}
                                    {formatInrFromPaise(Math.max(0, camp.budgetPaise - camp.spentPaise))}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleRemoveAssignment(asgn.id)}
                                aria-label={`Remove campaign ${camp?.name || asgn.campaign_id}`}
                                className="text-rose-400 hover:text-rose-300 text-[11px] font-semibold cursor-pointer shrink-0"
                              >
                                Remove
                              </button>
                            </div>
                          );
                        })
                      ) : (
                        <div className="p-2.5 rounded-xl bg-[#000000] border border-white/[0.06] text-[11px] text-zinc-400 flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-[#FF3B9A] shrink-0" />
                          <span>Auto-fill enabled: eligible active campaigns compete by eCPM &amp; targeting rules.</span>
                        </div>
                      )}
                    </div>

                    {/* Published Schedule Version History */}
                    {workspace.versions.length > 0 && (
                      <div className="pt-3 border-t border-white/10 space-y-1.5">
                        <p className="text-[11px] font-semibold text-white flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-[#FF3B9A]" />
                          Published Schedule Snapshots
                        </p>
                        {workspace.versions.slice(0, 3).map((v) => (
                          <div
                            key={v.id}
                            className="flex items-center justify-between text-[11px] text-zinc-400 tabular-nums"
                          >
                            <span className="text-[#B8BEC6] font-mono">
                              v{v.schedule_version} ({v.placement_mode})
                            </span>
                            <span>
                              {v.schedule_snapshot.breaks.length} breaks ·{' '}
                              {new Date(v.published_at).toLocaleDateString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
