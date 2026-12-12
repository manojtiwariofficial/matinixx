import { AlertTriangle, CheckCircle2, Layers, Save, ShieldCheck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  STANDARD_AD_CATEGORIES,
  STANDARD_CONTENT_CATEGORIES,
  type AdBreakCatalogItem,
  type AdBreakPlacementMode,
  type GlobalAdSettings,
} from '../../../shared/contracts';
import { platformApiService } from '../../services/platformApiService';

interface GlobalAdSettingsPanelProps {
  settings: GlobalAdSettings;
  catalog: AdBreakCatalogItem[];
  canEditGlobal: boolean;
  onUpdated: () => Promise<void>;
  onToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

export function GlobalAdSettingsPanel({
  settings,
  catalog,
  canEditGlobal,
  onUpdated,
  onToast,
}: GlobalAdSettingsPanelProps) {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [intervalMinutes, setIntervalMinutes] = useState(String(Math.round(settings.default_interval_seconds / 60)));
  const [firstBreakMinutes, setFirstBreakMinutes] = useState(String(Math.round(settings.first_break_seconds / 60)));
  const [minGapSeconds, setMinGapSeconds] = useState(String(settings.minimum_gap_seconds));
  const [maxBreaks, setMaxBreaks] = useState(String(settings.maximum_breaks));
  const [maxAdsPerBreak, setMaxAdsPerBreak] = useState(String(settings.maximum_ads_per_break));
  const [maxAdDuration, setMaxAdDuration] = useState(String(settings.maximum_ad_duration_seconds));
  const [maxHourlyDuration, setMaxHourlyDuration] = useState(String(settings.maximum_total_ad_duration_per_hour_seconds));
  const [defaultMode, setDefaultMode] = useState<AdBreakPlacementMode>(settings.default_placement_mode);
  const [allowPreRoll, setAllowPreRoll] = useState(settings.allow_pre_roll);
  const [allowPostRoll, setAllowPostRoll] = useState(settings.allow_post_roll);
  const [allowedCategories, setAllowedCategories] = useState<string[]>(settings.allowed_categories);
  const [disabledContentCats, setDisabledContentCats] = useState<string[]>(settings.disabled_content_categories);

  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Apply Default Settings Confirmation Modal state (STEP 02: never silently overwrite custom configs)
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [selectedVideoIds, setSelectedVideoIds] = useState<string[]>([]);
  const [overwriteCustom, setOverwriteCustom] = useState(false);
  const [publishAfterApply, setPublishAfterApply] = useState(true);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    setEnabled(settings.enabled);
    setIntervalMinutes(String(Math.round(settings.default_interval_seconds / 60)));
    setFirstBreakMinutes(String(Math.round(settings.first_break_seconds / 60)));
    setMinGapSeconds(String(settings.minimum_gap_seconds));
    setMaxBreaks(String(settings.maximum_breaks));
    setMaxAdsPerBreak(String(settings.maximum_ads_per_break));
    setMaxAdDuration(String(settings.maximum_ad_duration_seconds));
    setMaxHourlyDuration(String(settings.maximum_total_ad_duration_per_hour_seconds));
    setDefaultMode(settings.default_placement_mode);
    setAllowPreRoll(settings.allow_pre_roll);
    setAllowPostRoll(settings.allow_post_roll);
    setAllowedCategories(settings.allowed_categories);
    setDisabledContentCats(settings.disabled_content_categories);
  }, [settings]);

  const toggleItem = (list: string[], value: string, setter: (next: string[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const handleSaveGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditGlobal) return;
    setErr(null);
    setSaving(true);
    try {
      await platformApiService.updateGlobalAdBreakSettings({
        enabled,
        default_interval_seconds: Math.max(60, Math.round((Number(intervalMinutes) || 10) * 60)),
        first_break_seconds: Math.max(60, Math.round((Number(firstBreakMinutes) || 10) * 60)),
        minimum_gap_seconds: Math.max(30, Math.round(Number(minGapSeconds) || 180)),
        maximum_breaks: Math.max(0, Math.round(Number(maxBreaks) || 15)),
        maximum_ads_per_break: Math.max(1, Math.round(Number(maxAdsPerBreak) || 2)),
        maximum_ad_duration_seconds: Math.max(10, Math.round(Number(maxAdDuration) || 60)),
        maximum_total_ad_duration_per_hour_seconds: Math.max(0, Math.round(Number(maxHourlyDuration) || 480)),
        default_placement_mode: defaultMode,
        allow_pre_roll: allowPreRoll,
        allow_post_roll: allowPostRoll,
        allowed_categories: allowedCategories,
        disabled_content_categories: disabledContentCats,
      });
      onToast('Global default ad rules saved', 'success');
      await onUpdated();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Unable to save global ad settings.');
    } finally {
      setSaving(false);
    }
  };

  const openApplyModal = () => {
    setSelectedVideoIds(catalog.filter((c) => !c.has_custom_override).map((c) => c.content_id));
    setOverwriteCustom(false);
    setPublishAfterApply(true);
    setShowApplyModal(true);
  };

  const handleConfirmApply = async () => {
    if (selectedVideoIds.length === 0) {
      setErr('Select at least one video to receive the updated default schedule.');
      return;
    }
    setApplying(true);
    setErr(null);
    try {
      const res = await platformApiService.applyGlobalAdDefaults({
        targetContentIds: selectedVideoIds,
        overwriteCustom,
        publishImmediately: publishAfterApply,
      });
      setShowApplyModal(false);
      onToast(
        `Applied defaults to ${res.updatedContentIds.length} videos (${res.skippedCustomContentIds.length} custom configs preserved).`,
        'success'
      );
      await onUpdated();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Unable to apply default settings.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-6">
      {!canEditGlobal && (
        <div className="p-4 rounded-xl bg-[#D8006C]/20 border border-[#D8006C]/70 text-xs text-[#B8BEC6] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            Read-only view: Only authorized Super Admins can edit or propagate Global Default Ad Settings. Content Managers can edit individual video timelines.
          </span>
        </div>
      )}

      {err && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      <form onSubmit={handleSaveGlobal} className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Global Default Automatic Ad Insertion &amp; Guardrails
            </h2>
            <p className="text-xs text-zinc-400 mt-1 max-w-3xl">
              The 10-minute default interval defines candidate mid-roll break positions (e.g. 10:00, 20:00, 30:00, 40:00, 50:00 for a 60-min movie; never at the exact end and never auto-inserted into short videos under 10 minutes). Actual ad delivery depends on eligible active campaign inventory, frequency caps, and policy compliance.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              disabled={!canEditGlobal}
              onClick={openApplyModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 text-[#FF3B9A]" />
              APPLY DEFAULT SETTINGS
            </button>
            <button
              type="submit"
              disabled={!canEditGlobal || saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] disabled:opacity-40 text-xs font-bold text-[#ECEEF0] cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving…' : 'Save as Global Default'}
            </button>
          </div>
        </div>

        {/* Core Numeric Timing & Experience Caps */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-3.5 rounded-xl bg-[#000000] border border-white/10 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-white">Enable Automatic Ads</p>
              <p className="text-[11px] text-zinc-400">Platform-wide candidate engine</p>
            </div>
            <input
              type="checkbox"
              aria-label="Enable Automatic Ad Breaks"
              disabled={!canEditGlobal}
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#D8006C] cursor-pointer"
            />
          </div>

          <div>
            <label htmlFor="glb-interval" className="block text-xs text-zinc-300 mb-1">
              Default Ad Interval (Minutes)
            </label>
            <input
              id="glb-interval"
              type="number"
              min={1}
              max={120}
              disabled={!canEditGlobal}
              value={intervalMinutes}
              onChange={(e) => setIntervalMinutes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
            />
          </div>

          <div>
            <label htmlFor="glb-first" className="block text-xs text-zinc-300 mb-1">
              First Mid-Roll Position (Minutes)
            </label>
            <input
              id="glb-first"
              type="number"
              min={1}
              max={120}
              disabled={!canEditGlobal}
              value={firstBreakMinutes}
              onChange={(e) => setFirstBreakMinutes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
            />
          </div>

          <div>
            <label htmlFor="glb-mingap" className="block text-xs text-zinc-300 mb-1">
              Minimum Gap Between Breaks (Seconds)
            </label>
            <input
              id="glb-mingap"
              type="number"
              min={30}
              max={3600}
              disabled={!canEditGlobal}
              value={minGapSeconds}
              onChange={(e) => setMinGapSeconds(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
            />
          </div>

          <div>
            <label htmlFor="glb-maxbreaks" className="block text-xs text-zinc-300 mb-1">
              Max Mid-Roll Breaks per Video
            </label>
            <input
              id="glb-maxbreaks"
              type="number"
              min={0}
              max={50}
              disabled={!canEditGlobal}
              value={maxBreaks}
              onChange={(e) => setMaxBreaks(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
            />
          </div>

          <div>
            <label htmlFor="glb-maxads" className="block text-xs text-zinc-300 mb-1">
              Max Ads per Break
            </label>
            <input
              id="glb-maxads"
              type="number"
              min={1}
              max={6}
              disabled={!canEditGlobal}
              value={maxAdsPerBreak}
              onChange={(e) => setMaxAdsPerBreak(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
            />
          </div>

          <div>
            <label htmlFor="glb-maxdur" className="block text-xs text-zinc-300 mb-1">
              Max Break Duration (Seconds)
            </label>
            <input
              id="glb-maxdur"
              type="number"
              min={10}
              max={300}
              disabled={!canEditGlobal}
              value={maxAdDuration}
              onChange={(e) => setMaxAdDuration(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
            />
          </div>

          <div>
            <label htmlFor="glb-hourly" className="block text-xs text-zinc-300 mb-1">
              Max Total Ad Duration / Hour (Seconds)
            </label>
            <input
              id="glb-hourly"
              type="number"
              min={0}
              max={1800}
              disabled={!canEditGlobal}
              value={maxHourlyDuration}
              onChange={(e) => setMaxHourlyDuration(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white font-mono"
            />
          </div>
        </div>

        {/* Default Placement Mode + Pre/Post Roll Toggles */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-white/10">
          <div>
            <label htmlFor="glb-mode" className="block text-xs text-zinc-300 mb-1">
              Default Placement Mode for New Videos
            </label>
            <select
              id="glb-mode"
              disabled={!canEditGlobal}
              value={defaultMode}
              onChange={(e) => setDefaultMode(e.target.value as AdBreakPlacementMode)}
              className="w-full px-3 py-2 rounded-lg bg-[#000000] border border-white/15 text-xs text-white"
            >
              <option value="automatic">Automatic (Global Interval)</option>
              <option value="hybrid">Hybrid (Global + Custom Breaks)</option>
              <option value="custom">Custom (Manual Only)</option>
            </select>
          </div>

          <label className="p-3 rounded-xl bg-[#000000] border border-white/10 flex items-center justify-between cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-white">Allow Pre-Roll Ads</p>
              <p className="text-[11px] text-zinc-400">Before video playback starts</p>
            </div>
            <input
              type="checkbox"
              disabled={!canEditGlobal}
              checked={allowPreRoll}
              onChange={(e) => setAllowPreRoll(e.target.checked)}
              className="w-4 h-4 accent-[#D8006C]"
            />
          </label>

          <label className="p-3 rounded-xl bg-[#000000] border border-white/10 flex items-center justify-between cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-white">Allow Post-Roll Ads</p>
              <p className="text-[11px] text-zinc-400">Optional ad after feature credits</p>
            </div>
            <input
              type="checkbox"
              disabled={!canEditGlobal}
              checked={allowPostRoll}
              onChange={(e) => setAllowPostRoll(e.target.checked)}
              className="w-4 h-4 accent-[#D8006C]"
            />
          </label>
        </div>

        {/* Allowed Advertiser Categories & Disabled Content Categories */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 border-t border-white/10">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-white">Allowed Advertiser Categories</p>
            <div className="grid grid-cols-2 gap-2">
              {STANDARD_AD_CATEGORIES.map((cat) => (
                <label
                  key={cat}
                  className="flex items-center gap-2 text-xs text-[#B8BEC6] p-2 rounded-lg bg-[#000000] border border-white/10 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    disabled={!canEditGlobal}
                    checked={allowedCategories.includes(cat)}
                    onChange={() => toggleItem(allowedCategories, cat, setAllowedCategories)}
                    className="accent-[#D8006C]"
                  />
                  <span className="truncate">{cat}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-white">Disable Ads for Selected Content Genres</p>
            <p className="text-[11px] text-zinc-400">
              Checked genres (such as Kids) have all automatic and mid-roll ad breaks disabled globally.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {STANDARD_CONTENT_CATEGORIES.map((genre) => (
                <label
                  key={genre}
                  className="flex items-center gap-2 text-xs text-[#B8BEC6] p-2 rounded-lg bg-[#000000] border border-white/10 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    disabled={!canEditGlobal}
                    checked={disabledContentCats.includes(genre)}
                    onChange={() => toggleItem(disabledContentCats, genre, setDisabledContentCats)}
                    className="accent-rose-500"
                  />
                  <span className="truncate">{genre}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </form>

      {/* Confirmation Modal for APPLY DEFAULT SETTINGS (STEP 02) */}
      {showApplyModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Apply Default Ad Settings Confirmation"
        >
          <div className="max-w-2xl w-full rounded-2xl bg-[#0D0D0F] border border-white/15 p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div>
              <h3 className="font-display text-lg font-bold text-white">Apply Global Default Settings to Videos</h3>
              <p className="text-xs text-zinc-400 mt-1">
                Select which titles should receive the updated global defaults. Existing custom video configurations are protected by default and will not be overwritten unless you explicitly check the opt-in below.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedVideoIds(catalog.map((c) => c.content_id))}
                  className="px-2.5 py-1 rounded bg-white/10 text-white hover:bg-white/15 cursor-pointer"
                >
                  Select All ({catalog.length})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedVideoIds(catalog.filter((c) => !c.has_custom_override).map((c) => c.content_id))
                  }
                  className="px-2.5 py-1 rounded bg-white/10 text-white hover:bg-white/15 cursor-pointer"
                >
                  Non-Custom Only
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedVideoIds([])}
                  className="px-2.5 py-1 rounded bg-white/10 text-zinc-300 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <span className="text-[#FF3B9A] font-semibold tabular-nums">{selectedVideoIds.length} selected</span>
            </div>

            <div className="overflow-y-auto flex-1 divide-y divide-white/[0.06] border border-white/10 rounded-xl bg-[#000000]">
              {catalog.map((item) => {
                const checked = selectedVideoIds.includes(item.content_id);
                return (
                  <label
                    key={item.content_id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-white/[0.03] cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(selectedVideoIds, item.content_id, setSelectedVideoIds)}
                        className="accent-[#D8006C]"
                      />
                      <div className="min-w-0">
                        <p className="text-white font-medium truncate">{item.title}</p>
                        <p className="text-[11px] text-zinc-400">
                          {item.placement_mode.toUpperCase()} · {item.final_break_count} breaks
                          {item.has_custom_override ? ' · Has Custom Override' : ''}
                        </p>
                      </div>
                    </div>
                    {item.has_custom_override && (
                      <span className="text-[11px] font-semibold text-[#FF3B9A] shrink-0">Custom Protected</span>
                    )}
                  </label>
                );
              })}
            </div>

            <div className="space-y-2 pt-1 text-xs">
              <label className="flex items-center gap-2 text-[#B8BEC6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={overwriteCustom}
                  onChange={(e) => setOverwriteCustom(e.target.checked)}
                  className="accent-[#D8006C]"
                />
                <span>Explicitly overwrite custom video configurations on selected videos</span>
              </label>
              <label className="flex items-center gap-2 text-[#B8BEC6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishAfterApply}
                  onChange={(e) => setPublishAfterApply(e.target.checked)}
                  className="accent-[#D8006C]"
                />
                <span>Publish new immutable schedule version immediately (active playback sessions remain uninterrupted)</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={applying || selectedVideoIds.length === 0}
                onClick={() => void handleConfirmApply()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-xs hover:bg-[#F20A7E] disabled:opacity-40 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {applying ? 'Applying…' : `Confirm & Apply (${selectedVideoIds.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
