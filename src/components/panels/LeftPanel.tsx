import React, { useRef, useState } from 'react';
import { Upload, Crop, RotateCw } from 'lucide-react';
import { StudioSlider } from '../controls/StudioSlider';
import {
  SAMPLE_PHOTOS,
  type AnalysisMapType,
  type AnalysisPreviews,
  type ImageAnalysisData,
} from '../../types/image';
import type { ArrangementMode, ReconstructionConfig, ReconstructionMode } from '../../types/character';

interface LeftPanelProps {
  width: number;
  imageName: string;
  previews: AnalysisPreviews | null;
  analysis: ImageAnalysisData | null;
  activeMap: AnalysisMapType;
  config: ReconstructionConfig;
  analyzing: boolean;
  onSelectMap: (map: AnalysisMapType) => void;
  onFileSelected: (file: File) => void;
  onLoadSample: (url: string, label: string) => void;
  onOpenImagePrep: () => void;
  onResetImage: () => void;
  onConfigChange: (patch: Partial<ReconstructionConfig>) => void;
  onReconstruct: () => void;
}

const ANALYSIS_MAPS: { id: AnalysisMapType; label: string }[] = [
  { id: 'original', label: 'Orig' },
  { id: 'grayscale', label: 'Gray' },
  { id: 'brightness', label: 'Luma' },
  { id: 'edges', label: 'Edge' },
  { id: 'texture', label: 'Tex' },
  { id: 'depth', label: 'Depth' },
];

const ARRANGEMENTS: { id: ArrangementMode; label: string }[] = [
  { id: 'adaptive', label: 'Adaptive (Importance)' },
  { id: 'regular', label: 'Regular Grid' },
  { id: 'edge-following', label: 'Edge-Following Contours' },
  { id: 'texture-sensitive', label: 'Texture-Sensitive' },
  { id: 'variable-size', label: 'Variable Size' },
  { id: 'variable-rotation', label: 'Variable Rotation Flow' },
  { id: 'custom-sequence', label: 'Custom Digit Sequence' },
];

export const LeftPanel: React.FC<LeftPanelProps> = ({
  width,
  imageName,
  previews,
  analysis,
  activeMap,
  config,
  analyzing,
  onSelectMap,
  onFileSelected,
  onLoadSample,
  onOpenImagePrep,
  onResetImage,
  onConfigChange,
  onReconstruct,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  const previewSrc = previews ? previews[activeMap] : '';

  return (
    <aside
      style={{ width }}
      className="h-full shrink-0 border-r border-white/[0.08] bg-[#101012] flex flex-col overflow-hidden z-10"
    >
      <div className="flex-1 overflow-y-auto studio-scroll p-3 space-y-4">
        {/* Source Image Upload */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[12px] font-semibold text-[#f2f2f3]">Source Image</h2>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="text-[11px] text-[#a6a6b0] hover:text-white transition-colors"
            >
              Replace
            </button>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFileSelected(file);
              e.target.value = '';
            }}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={`relative aspect-[4/3] w-full rounded overflow-hidden border transition-colors cursor-pointer bg-[#09090b] ${
              dragging
                ? 'border-white bg-white/[0.06]'
                : 'border-white/[0.1] hover:border-white/[0.25]'
            }`}
          >
            {previewSrc ? (
              <img
                src={previewSrc}
                alt={`${imageName} — ${activeMap} analysis preview`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#888890] p-4 text-center">
                <Upload className="w-4 h-4" />
                <span className="text-[11px]">Drop PNG, JPG, or WEBP</span>
              </div>
            )}

            {analyzing && (
              <div className="absolute inset-0 bg-black/65 flex items-center justify-center text-[11px] text-white">
                Analyzing maps…
              </div>
            )}
          </div>

          {/* Analysis Map Switcher */}
          <div className="grid grid-cols-6 gap-1 bg-white/[0.03] p-0.5 rounded border border-white/[0.06]">
            {ANALYSIS_MAPS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMap(m.id)}
                className={`py-1 text-[10px] rounded-sm transition-colors whitespace-nowrap ${
                  activeMap === m.id
                    ? 'bg-white text-[#09090b] font-medium'
                    : 'text-[#8e8e98] hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {analysis && (
            <div className="flex items-center justify-between text-[10px] text-[#7e7e88] font-mono-num">
              <span>{analysis.width}×{analysis.height}</span>
              <span aria-hidden="true">·</span>
              <span>Luma {Math.round(analysis.meanLuminance * 100)}%</span>
              <span aria-hidden="true">·</span>
              <span>Edges {Math.round(analysis.edgeDensity * 100)}%</span>
            </div>
          )}

          {/* Prep Actions */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenImagePrep}
              className="flex-1 h-7 flex items-center justify-center gap-1.5 text-[11px] text-[#c8c8cf] hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded transition-colors"
            >
              <Crop className="w-3 h-3" />
              <span>Crop & Rotate</span>
            </button>
            <button
              type="button"
              onClick={onResetImage}
              title="Reset image transform"
              className="h-7 px-2.5 flex items-center justify-center text-[11px] text-[#a0a0aa] hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded transition-colors"
            >
              <RotateCw className="w-3 h-3" />
            </button>
          </div>

          {/* Sample Studies */}
          <div className="space-y-1.5 pt-1">
            <span className="text-[11px] text-[#8e8e98]">Sample Studies</span>
            <div className="grid grid-cols-3 gap-1.5">
              {SAMPLE_PHOTOS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onLoadSample(s.url, s.label)}
                  title={s.subject}
                  className="group flex flex-col gap-1 text-left focus:outline-none"
                >
                  <div className="aspect-square w-full rounded overflow-hidden border border-white/[0.1] group-hover:border-white/40 transition-colors bg-[#09090b]">
                    <img
                      src={s.url}
                      alt={s.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <span className="text-[10px] text-[#8e8e98] group-hover:text-white truncate">
                    {s.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="h-px bg-white/[0.07]" />

        {/* Reconstruction Mode */}
        <section className="space-y-3">
          <h2 className="text-[12px] font-semibold text-[#f2f2f3]">Reconstruction Mode</h2>
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded bg-white/[0.04] border border-white/[0.08]">
            {([
              { id: 'relief', label: 'Numerical Relief' },
              { id: 'sculpture', label: 'Sculpture' },
            ] as { id: ReconstructionMode; label: string }[]).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onConfigChange({ mode: m.id })}
                className={`py-1.5 text-[11px] rounded-sm transition-colors whitespace-nowrap ${
                  config.mode === m.id
                    ? 'bg-[#f4f4f5] text-[#09090b] font-medium'
                    : 'text-[#9e9ea8] hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {config.mode === 'sculpture' && (
            <p className="text-[10.5px] leading-relaxed text-[#888892]">
              Artistic volumetric interpretation built from multi-layer strata and depth cues extracted from the front photograph.
            </p>
          )}
        </section>

        <div className="h-px bg-white/[0.07]" />

        {/* Adaptive Reconstruction Controls */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[12px] font-semibold text-[#f2f2f3]">Arrangement</h2>
            <button
              type="button"
              onClick={onReconstruct}
              className="text-[11px] text-[#d4d4da] hover:text-white underline underline-offset-2"
            >
              Rebuild
            </button>
          </div>

          <select
            value={config.arrangement}
            onChange={(e) => onConfigChange({ arrangement: e.target.value as ArrangementMode })}
            aria-label="Character arrangement mode"
            className="w-full h-8 px-2.5 text-[11.5px] bg-[#161619] border border-white/[0.12] rounded text-[#f2f2f3] focus:outline-none focus:border-white/40"
          >
            {ARRANGEMENTS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>

          {config.arrangement === 'custom-sequence' && (
            <div className="space-y-1">
              <label className="text-[11px] text-[#b4b4bc]">Digit Sequence</label>
              <input
                type="text"
                value={config.customSequence}
                onChange={(e) =>
                  onConfigChange({ customSequence: e.target.value.replace(/[^0-9]/g, '') })
                }
                placeholder="0123456789"
                className="w-full h-8 px-2.5 text-[12px] font-mono-num bg-[#161619] border border-white/[0.12] rounded text-white focus:outline-none focus:border-white/40"
              />
            </div>
          )}

          <StudioSlider
            label="Character Density"
            value={config.density}
            min={0.2}
            max={1.0}
            step={0.02}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(density) => onConfigChange({ density })}
          />
          <StudioSlider
            label="Fidelity vs Freedom"
            value={config.fidelity}
            min={0}
            max={1}
            step={0.02}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(fidelity) => onConfigChange({ fidelity })}
          />
          <StudioSlider
            label="Edge & Detail Bias"
            value={config.detailBias}
            min={0}
            max={1}
            step={0.02}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(detailBias) => onConfigChange({ detailBias })}
          />
          <StudioSlider
            label="Readability"
            value={config.readability}
            min={0}
            max={1}
            step={0.02}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(readability) => onConfigChange({ readability })}
          />
          <StudioSlider
            label="Threshold Cutoff"
            value={config.threshold}
            min={0}
            max={0.42}
            step={0.01}
            format={(v) => v.toFixed(2)}
            onChange={(threshold) => onConfigChange({ threshold })}
          />
        </section>
      </div>
    </aside>
  );
};
