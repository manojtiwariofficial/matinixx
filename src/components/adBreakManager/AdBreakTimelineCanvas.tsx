import { Plus, ZoomIn, ZoomOut } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { formatSecondsToHms, type ResolvedAdBreakSlot } from '../../../shared/contracts';

interface AdBreakTimelineCanvasProps {
  durationSeconds: number;
  currentTimeSeconds: number;
  slots: ResolvedAdBreakSlot[];
  selectedSlotId: string | null;
  onSeek: (seconds: number) => void;
  onSelectSlot: (slot: ResolvedAdBreakSlot) => void;
  onAddBreakAtTimestamp: (seconds: number) => void;
  onMoveCustomBreak: (breakId: string, nextSeconds: number) => void;
}

const ZOOM_LEVELS = [1, 2, 4, 8] as const;

export function AdBreakTimelineCanvas({
  durationSeconds,
  currentTimeSeconds,
  slots,
  selectedSlotId,
  onSeek,
  onSelectSlot,
  onAddBreakAtTimestamp,
  onMoveCustomBreak,
}: AdBreakTimelineCanvasProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPreviewSec, setDragPreviewSec] = useState<number | null>(null);
  const [hoverSec, setHoverSec] = useState<number | null>(null);
  const [addOnClickMode, setAddOnClickMode] = useState(false);

  const zoom = ZOOM_LEVELS[zoomIndex];
  const safeDuration = Math.max(60, durationSeconds);

  const rulerTicks = useMemo(() => {
    // Choose a clean tick interval based on duration and zoom
    const targetTickCount = 12 * zoom;
    const rawStep = safeDuration / targetTickCount;
    const niceSteps = [15, 30, 60, 120, 300, 600, 900, 1200, 1800];
    const step = niceSteps.find((s) => s >= rawStep) || 1800;
    const ticks: number[] = [];
    for (let t = 0; t <= safeDuration; t += step) {
      ticks.push(t);
    }
    if (ticks[ticks.length - 1] !== safeDuration) {
      ticks.push(safeDuration);
    }
    return ticks;
  }, [safeDuration, zoom]);

  const computeSecondsFromPointer = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.round(ratio * safeDuration);
  };

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingId) return;
    const sec = computeSecondsFromPointer(e.clientX);
    if (addOnClickMode) {
      onAddBreakAtTimestamp(sec);
      setAddOnClickMode(false);
    } else {
      onSeek(sec);
    }
  };

  const handlePointerDownMarker = (e: React.PointerEvent<HTMLButtonElement>, slot: ResolvedAdBreakSlot) => {
    e.stopPropagation();
    onSelectSlot(slot);
    if (slot.break_source !== 'custom' || slot.placement_type !== 'mid_roll') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingId(slot.id);
    setDragPreviewSec(slot.timestamp_seconds);
  };

  const handlePointerMoveMarker = (e: React.PointerEvent<HTMLButtonElement>, slot: ResolvedAdBreakSlot) => {
    if (draggingId !== slot.id) return;
    e.stopPropagation();
    const sec = computeSecondsFromPointer(e.clientX);
    const clamped = Math.max(1, Math.min(safeDuration - 10, sec));
    setDragPreviewSec(clamped);
  };

  const handlePointerUpMarker = (e: React.PointerEvent<HTMLButtonElement>, slot: ResolvedAdBreakSlot) => {
    if (draggingId !== slot.id) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture already released
    }
    const finalSec = dragPreviewSec ?? slot.timestamp_seconds;
    setDraggingId(null);
    setDragPreviewSec(null);
    if (finalSec !== slot.timestamp_seconds) {
      onMoveCustomBreak(slot.id, finalSec);
    }
  };

  const playheadPct = Math.max(0, Math.min(100, (currentTimeSeconds / safeDuration) * 100));

  return (
    <div className="rounded-xl bg-[#000000] border border-white/10 p-4 space-y-3" data-testid="ad-break-timeline">
      {/* Timeline Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-[#B8BEC6]">
          <span className="font-semibold text-white">Video Timeline</span>
          <span className="font-mono tabular-nums text-[#FF3B9A]">{formatSecondsToHms(currentTimeSeconds)}</span>
          <span className="text-zinc-500">/</span>
          <span className="font-mono tabular-nums text-zinc-400">{formatSecondsToHms(safeDuration)}</span>
          {hoverSec !== null && (
            <span className="font-mono tabular-nums text-zinc-400">
              Cursor {formatSecondsToHms(hoverSec)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAddOnClickMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              addOnClickMode
                ? 'bg-[#D8006C] text-[#ECEEF0]'
                : 'bg-white/10 text-white hover:bg-white/15'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            {addOnClickMode ? 'Click Timeline to Place Break' : 'Click-to-Place Mode'}
          </button>

          <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#0D0D0F] overflow-hidden">
            <button
              type="button"
              aria-label="Zoom out timeline"
              disabled={zoomIndex === 0}
              onClick={() => setZoomIndex((z) => Math.max(0, z - 1))}
              className="px-2 py-1.5 text-zinc-300 hover:text-white disabled:opacity-40 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-[11px] font-mono tabular-nums text-[#B8BEC6]">{zoom}x</span>
            <button
              type="button"
              aria-label="Zoom in timeline"
              disabled={zoomIndex === ZOOM_LEVELS.length - 1}
              onClick={() => setZoomIndex((z) => Math.min(ZOOM_LEVELS.length - 1, z + 1))}
              className="px-2 py-1.5 text-zinc-300 hover:text-white disabled:opacity-40 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Legend (Clean typographic status keys with distinct visual markers) */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rotate-45 bg-[#D8006C] inline-block" aria-hidden="true" />
          <strong className="text-[#FF3B9A] font-semibold">AUTO</strong> Global 10-min Candidate
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#D8006C] inline-block" aria-hidden="true" />
          <strong className="text-[#FF3B9A] font-semibold">CUSTOM</strong> Manual (Draggable)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm border border-dashed border-zinc-400 inline-block" aria-hidden="true" />
          <strong className="text-zinc-300 font-semibold">DISABLED</strong> Paused Break
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" aria-hidden="true" />
          <strong className="text-rose-400 font-semibold">CONFLICT</strong> Suppressed by Priority / Gap
        </span>
      </div>

      {/* Scrollable Zoomed Timeline Surface */}
      <div className="overflow-x-auto pb-2">
        <div
          ref={trackRef}
          onClick={handleTrackClick}
          onMouseMove={(e) => setHoverSec(computeSecondsFromPointer(e.clientX))}
          onMouseLeave={() => setHoverSec(null)}
          style={{ width: `${zoom * 100}%`, minWidth: '100%' }}
          className={`relative pt-8 pb-6 px-1 select-none ${addOnClickMode ? 'cursor-crosshair' : 'cursor-pointer'}`}
        >
          {/* Time Ruler Ticks */}
          <div className="relative h-5 border-b border-white/15">
            {rulerTicks.map((tick) => {
              const pct = (tick / safeDuration) * 100;
              return (
                <div
                  key={tick}
                  style={{ left: `${pct}%` }}
                  className="absolute bottom-0 -translate-x-1/2 flex flex-col items-center pointer-events-none"
                >
                  <span className="text-[10px] font-mono tabular-nums text-zinc-400 mb-1 whitespace-nowrap">
                    {formatSecondsToHms(tick)}
                  </span>
                  <span className="w-px h-2 bg-white/25" />
                </div>
              );
            })}
          </div>

          {/* Main Video Track Bar */}
          <div className="relative h-14 mt-2 rounded-lg bg-[#0D0D0F] border border-white/10 overflow-visible">
            {/* Progress Fill */}
            <div
              className="absolute inset-y-0 left-0 bg-[#D8006C]/25 rounded-l-lg pointer-events-none"
              style={{ width: `${playheadPct}%` }}
            />

            {/* End-of-Video Protected Buffer Zone (last 60s) */}
            <div
              className="absolute inset-y-0 right-0 bg-white/[0.04] border-l border-dashed border-white/15 pointer-events-none"
              style={{ width: `${Math.min(12, (60 / safeDuration) * 100)}%` }}
              title="Protected end-of-video buffer (no automatic mid-roll ads)"
            />

            {/* Current Playhead */}
            <div
              style={{ left: `${playheadPct}%` }}
              className="absolute -top-2 -bottom-2 w-0.5 bg-white z-20 pointer-events-none"
            >
              <div className="w-2.5 h-2.5 -ml-[4px] -mt-1 rounded-full bg-white shadow" />
            </div>

            {/* Ad Break Markers */}
            {slots.map((slot) => {
              const effectiveSec = draggingId === slot.id && dragPreviewSec !== null ? dragPreviewSec : slot.timestamp_seconds;
              const pct = Math.max(0.5, Math.min(99.5, (effectiveSec / safeDuration) * 100));
              const isSelected = selectedSlotId === slot.id;
              const isDraggable = slot.break_source === 'custom' && slot.placement_type === 'mid_roll';

              let markerColor = 'bg-[#D8006C] text-[#ECEEF0] border-[#D8006C]';
              let lineColor = 'bg-[#D8006C]/70';
              if (slot.visual_status === 'CUSTOM') {
                markerColor = 'bg-[#D8006C] text-[#ECEEF0] border-[#D8006C]/70';
                lineColor = 'bg-[#D8006C]/80';
              } else if (slot.visual_status === 'DISABLED') {
                markerColor = 'bg-zinc-800 text-zinc-300 border-dashed border-zinc-400';
                lineColor = 'bg-zinc-500/50';
              } else if (slot.visual_status === 'CONFLICT') {
                markerColor = 'bg-rose-500/90 text-white border-rose-300';
                lineColor = 'bg-rose-500/70';
              }

              return (
                <button
                  key={slot.id}
                  type="button"
                  data-testid={`timeline-marker-${slot.visual_status.toLowerCase()}`}
                  aria-label={`${slot.visual_status} ${slot.placement_type.replace('_', ' ')} at ${formatSecondsToHms(effectiveSec)}`}
                  title={`${slot.visual_status} · ${formatSecondsToHms(effectiveSec)}${
                    slot.conflict_reason ? ` — ${slot.conflict_reason}` : isDraggable ? ' (Drag to move)' : ''
                  }`}
                  onPointerDown={(e) => handlePointerDownMarker(e, slot)}
                  onPointerMove={(e) => handlePointerMoveMarker(e, slot)}
                  onPointerUp={(e) => handlePointerUpMarker(e, slot)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectSlot(slot);
                  }}
                  style={{ left: `${pct}%` }}
                  className={`absolute top-1 bottom-1 -translate-x-1/2 z-30 flex flex-col items-center justify-between group ${
                    isDraggable ? 'cursor-ew-resize' : 'cursor-pointer'
                  }`}
                >
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider border whitespace-nowrap transition-transform ${markerColor} ${
                      isSelected ? 'ring-2 ring-white scale-110' : 'hover:scale-105'
                    }`}
                  >
                    {slot.visual_status}
                  </span>
                  <span className={`w-0.5 flex-1 ${lineColor}`} />
                  <span className="text-[9px] font-mono tabular-nums text-zinc-200 bg-[#000000]/90 px-1 rounded">
                    {formatSecondsToHms(effectiveSec).slice(3)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
