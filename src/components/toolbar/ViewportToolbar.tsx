import React from 'react';
import {
  MousePointer2,
  Move3d,
  CircleDashed,
  Plus,
  Minus,
  Sparkles,
  Scissors,
  ArrowUpFromLine,
  ArrowDownToLine,
  Maximize2,
  Minimize2,
  RotateCcw,
  Scan,
  ZoomIn,
  ZoomOut,
  Expand,
  Shrink,
} from 'lucide-react';
import type { BrushConfig, CameraProjectionMode, EditorTool } from '../../types/simulation';
import type { CameraPreset } from '../../engine/CameraController';

interface ViewportToolbarProps {
  brush: BrushConfig;
  projectionMode: CameraProjectionMode;
  isFullscreen: boolean;
  diagnosticMode: boolean;
  selectedCount: number;
  onBrushChange: (patch: Partial<BrushConfig>) => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onFitArtwork: () => void;
  onResetCamera: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleProjection: () => void;
  onToggleFullscreen: () => void;
  onToggleDiagnostic: () => void;
}

const TOOL_ITEMS: { id: EditorTool; label: string; icon: React.ReactNode }[] = [
  { id: 'orbit', label: 'Orbit & Fluid', icon: <Move3d className="w-3.5 h-3.5" /> },
  { id: 'select', label: 'Select Digit', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
  { id: 'region-select', label: 'Region Select', icon: <CircleDashed className="w-3.5 h-3.5" /> },
  { id: 'add', label: 'Add Digits', icon: <Plus className="w-3.5 h-3.5" /> },
  { id: 'remove', label: 'Erase Digits', icon: <Minus className="w-3.5 h-3.5" /> },
  { id: 'density-up', label: 'Density +', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: 'density-down', label: 'Density −', icon: <Scissors className="w-3.5 h-3.5" /> },
  { id: 'depth-up', label: 'Raise Depth', icon: <ArrowUpFromLine className="w-3.5 h-3.5" /> },
  { id: 'depth-down', label: 'Lower Depth', icon: <ArrowDownToLine className="w-3.5 h-3.5" /> },
  { id: 'size-up', label: 'Scale +', icon: <Maximize2 className="w-3.5 h-3.5" /> },
  { id: 'size-down', label: 'Scale −', icon: <Minimize2 className="w-3.5 h-3.5" /> },
];

const CAMERA_PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'front', label: 'Front' },
  { id: 'relief-34', label: '3/4' },
  { id: 'side', label: 'Side' },
  { id: 'top', label: 'Top' },
  { id: 'rear', label: 'Rear' },
];

export const ViewportToolbar: React.FC<ViewportToolbarProps> = ({
  brush,
  projectionMode,
  isFullscreen,
  diagnosticMode,
  selectedCount,
  onBrushChange,
  onCameraPreset,
  onFitArtwork,
  onResetCamera,
  onZoomIn,
  onZoomOut,
  onToggleProjection,
  onToggleFullscreen,
  onToggleDiagnostic,
}) => {
  const showBrushParams = brush.tool !== 'orbit' && brush.tool !== 'select';

  return (
    <>
      {/* Top-center compact editing toolbar — solid dark backing (no backdrop-blur over WebGL) */}
      <div className="pointer-events-auto flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-0.5 p-1 rounded border border-white/[0.1] bg-[#101012]/95">
          {TOOL_ITEMS.map((t) => {
            const active = brush.tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                title={t.label}
                aria-label={t.label}
                onClick={() => onBrushChange({ tool: t.id })}
                className={`h-6 w-6 flex items-center justify-center rounded-sm transition-colors ${
                  active
                    ? 'bg-[#f4f4f5] text-[#09090b]'
                    : 'text-[#a2a2ac] hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                {t.icon}
              </button>
            );
          })}
        </div>

        {/* Contextual brush controls */}
        {showBrushParams && (
          <div className="flex items-center gap-3 px-3 py-1.5 rounded border border-white/[0.1] bg-[#101012]/95 text-[11px]">
            <label className="flex items-center gap-2 text-[#b4b4bc]">
              <span>Size</span>
              <input
                type="range"
                className="studio-slider w-20"
                min={0.25}
                max={2.6}
                step={0.05}
                value={brush.radius}
                onChange={(e) => onBrushChange({ radius: parseFloat(e.target.value) })}
              />
              <span className="font-mono-num w-8">{brush.radius.toFixed(1)}</span>
            </label>

            <label className="flex items-center gap-2 text-[#b4b4bc]">
              <span>Strength</span>
              <input
                type="range"
                className="studio-slider w-20"
                min={0.05}
                max={1.0}
                step={0.05}
                value={brush.strength}
                onChange={(e) => onBrushChange({ strength: parseFloat(e.target.value) })}
              />
              <span className="font-mono-num w-8">{Math.round(brush.strength * 100)}%</span>
            </label>

            {brush.tool === 'add' && (
              <label className="flex items-center gap-1.5 text-[#b4b4bc]">
                <span>Digit</span>
                <select
                  value={brush.digitValue}
                  onChange={(e) => onBrushChange({ digitValue: Number(e.target.value) })}
                  className="bg-[#1b1b1f] border border-white/[0.12] rounded px-1.5 py-0.5 text-white font-mono-num focus:outline-none"
                >
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
      </div>

      {/* Bottom-center complete camera inspection bar */}
      <div className="pointer-events-auto flex items-center gap-0.5 p-1 rounded border border-white/[0.1] bg-[#101012]/95 text-[11px] max-w-[96%] overflow-x-auto">
        {CAMERA_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onCameraPreset(p.id)}
            className="h-6 px-2 text-[#b4b4bc] hover:text-white hover:bg-white/[0.08] rounded-sm transition-colors whitespace-nowrap shrink-0"
          >
            {p.label}
          </button>
        ))}

        <div className="w-px h-3.5 bg-white/[0.12] mx-1 shrink-0" aria-hidden="true" />

        <button
          type="button"
          title="Zoom out (−)"
          aria-label="Zoom out"
          onClick={onZoomOut}
          className="h-6 w-6 flex items-center justify-center text-[#b4b4bc] hover:text-white hover:bg-white/[0.08] rounded-sm transition-colors shrink-0"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Zoom in (+)"
          aria-label="Zoom in"
          onClick={onZoomIn}
          className="h-6 w-6 flex items-center justify-center text-[#b4b4bc] hover:text-white hover:bg-white/[0.08] rounded-sm transition-colors shrink-0"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-3.5 bg-white/[0.12] mx-1 shrink-0" aria-hidden="true" />

        <button
          type="button"
          title="Fit complete artwork in viewport (F)"
          onClick={onFitArtwork}
          className="h-6 px-2 flex items-center gap-1 text-[#f2f2f3] bg-white/[0.08] hover:bg-white/[0.16] rounded-sm transition-colors whitespace-nowrap shrink-0"
        >
          <Scan className="w-3 h-3" />
          <span>Fit Artwork</span>
        </button>

        <button
          type="button"
          title="Reset camera to front view (R)"
          aria-label="Reset camera"
          onClick={onResetCamera}
          className="h-6 w-6 flex items-center justify-center text-[#b4b4bc] hover:text-white hover:bg-white/[0.08] rounded-sm transition-colors shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
        </button>

        <div className="w-px h-3.5 bg-white/[0.12] mx-1 shrink-0" aria-hidden="true" />

        <button
          type="button"
          title="Switch between Perspective and Orthographic projection (P)"
          onClick={onToggleProjection}
          className="h-6 px-2 text-[#b4b4bc] hover:text-white hover:bg-white/[0.08] rounded-sm transition-colors whitespace-nowrap shrink-0 font-mono-num text-[10px]"
        >
          {projectionMode === 'perspective' ? 'Persp' : 'Ortho'}
        </button>

        <button
          type="button"
          title={isFullscreen ? 'Exit fullscreen viewport' : 'Fullscreen viewport'}
          aria-label={isFullscreen ? 'Exit fullscreen viewport' : 'Enter fullscreen viewport'}
          onClick={onToggleFullscreen}
          className={`h-6 w-6 flex items-center justify-center rounded-sm transition-colors shrink-0 ${
            isFullscreen
              ? 'bg-white text-[#09090b]'
              : 'text-[#b4b4bc] hover:text-white hover:bg-white/[0.08]'
          }`}
        >
          {isFullscreen ? <Shrink className="w-3 h-3" /> : <Expand className="w-3 h-3" />}
        </button>

        <button
          type="button"
          title="Toggle reconstruction diagnostics & source comparison"
          onClick={onToggleDiagnostic}
          className={`h-6 px-2 rounded-sm transition-colors whitespace-nowrap shrink-0 font-mono-num text-[10px] ${
            diagnosticMode
              ? 'bg-white text-[#09090b] font-medium'
              : 'text-[#b4b4bc] hover:text-white hover:bg-white/[0.08]'
          }`}
        >
          Diag
        </button>

        {selectedCount > 0 && (
          <>
            <div className="w-px h-3.5 bg-white/[0.12] mx-1 shrink-0" aria-hidden="true" />
            <span className="px-2 font-mono-num text-[#f4f4f5] whitespace-nowrap shrink-0">
              {selectedCount} selected
            </span>
          </>
        )}
      </div>
    </>
  );
};
