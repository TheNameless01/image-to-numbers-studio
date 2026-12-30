import React, { useState } from 'react';
import { StudioSlider } from '../controls/StudioSlider';
import {
  THEME_PALETTES,
  type ReconstructionConfig,
  type ThemePalette,
  type ThemePaletteId,
} from '../../types/character';
import type { FluidConfig, LightingConfig } from '../../types/simulation';
import type { SelectedGlyphSummary } from '../../types/project';
import type { GlyphPatch } from '../../editor/SelectionEngine';

type RightTab = 'glyphs' | 'spatial' | 'fluid' | 'editor';

interface RightPanelProps {
  width: number;
  config: ReconstructionConfig;
  palette: ThemePalette;
  fluid: FluidConfig;
  lighting: LightingConfig;
  selection: SelectedGlyphSummary | null;
  onConfigChange: (patch: Partial<ReconstructionConfig>) => void;
  onPaletteChange: (palette: ThemePalette) => void;
  onFluidChange: (patch: Partial<FluidConfig>) => void;
  onLightingChange: (patch: Partial<LightingConfig>) => void;
  onPatchSelection: (patch: GlyphPatch) => void;
  onRestoreSelection: () => void;
  onClearSelection: () => void;
  onResetReconstruction: () => void;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  width,
  config,
  palette,
  fluid,
  lighting,
  selection,
  onConfigChange,
  onPaletteChange,
  onFluidChange,
  onLightingChange,
  onPatchSelection,
  onRestoreSelection,
  onClearSelection,
  onResetReconstruction,
}) => {
  const [tab, setTab] = useState<RightTab>('glyphs');

  const selectPresetPalette = (id: Exclude<ThemePaletteId, 'custom'>) => {
    onPaletteChange(THEME_PALETTES[id]);
  };

  return (
    <aside
      style={{ width }}
      className="h-full shrink-0 border-l border-white/[0.08] bg-[#101012] flex flex-col overflow-hidden z-10"
    >
      {/* Inspector Tabs */}
      <div className="shrink-0 grid grid-cols-4 border-b border-white/[0.08] bg-[#0e0e10]">
        {([
          { id: 'glyphs', label: 'Glyphs' },
          { id: 'spatial', label: '3D' },
          { id: 'fluid', label: 'Fluid' },
          { id: 'editor', label: 'Edit' },
        ] as { id: RightTab; label: string }[]).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`h-9 text-[11px] font-medium border-b transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'border-white text-white bg-white/[0.03]'
                : 'border-transparent text-[#888892] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-3 space-y-4">
        {tab === 'glyphs' && (
          <>
            {/* Monochrome Palette */}
            <section className="space-y-2.5">
              <h2 className="text-[12px] font-semibold text-[#f2f2f3]">Monochrome Style</h2>
              <div className="grid grid-cols-3 gap-1.5">
                {(['obsidian', 'gallery', 'graphite'] as const).map((id) => {
                  const p = THEME_PALETTES[id];
                  const active = palette.id === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => selectPresetPalette(id)}
                      className={`p-2 rounded border text-left transition-colors ${
                        active
                          ? 'border-white bg-white/[0.06]'
                          : 'border-white/[0.08] hover:border-white/[0.22]'
                      }`}
                    >
                      <div
                        className="h-4 w-full rounded-sm border border-white/[0.15] mb-1.5 flex items-center justify-center font-mono-num text-[9px] font-semibold"
                        style={{
                          backgroundColor: p.background,
                          color: p.invertMapping ? '#111111' : '#f4f4f5',
                        }}
                      >
                        0 5 8
                      </div>
                      <span className="block text-[10px] text-[#c8c8cf] truncate">{p.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-1 space-y-3">
                <StudioSlider
                  label="Min Digit Tone"
                  value={palette.minDigitGray}
                  min={0}
                  max={0.85}
                  step={0.01}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(minDigitGray) =>
                    onPaletteChange({
                      ...palette,
                      id: 'custom',
                      label: 'Custom Gray',
                      minDigitGray,
                    })
                  }
                />
                <StudioSlider
                  label="Max Digit Tone"
                  value={palette.maxDigitGray}
                  min={0.15}
                  max={1}
                  step={0.01}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(maxDigitGray) =>
                    onPaletteChange({
                      ...palette,
                      id: 'custom',
                      label: 'Custom Gray',
                      maxDigitGray,
                    })
                  }
                />
              </div>
            </section>

            <div className="h-px bg-white/[0.07]" />

            {/* Size & Orientation */}
            <section className="space-y-3.5">
              <h2 className="text-[12px] font-semibold text-[#f2f2f3]">Scale & Orientation</h2>
              <StudioSlider
                label="Min Scale"
                value={config.minScale}
                min={0.25}
                max={1.4}
                step={0.05}
                onChange={(minScale) => onConfigChange({ minScale })}
              />
              <StudioSlider
                label="Max Scale"
                value={config.maxScale}
                min={0.8}
                max={3.0}
                step={0.05}
                onChange={(maxScale) => onConfigChange({ maxScale })}
              />
              <StudioSlider
                label="Rotation Strength"
                value={config.rotationStrength}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(rotationStrength) => onConfigChange({ rotationStrength })}
              />
              <StudioSlider
                label="Spacing Variation"
                value={config.spacingJitter}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(spacingJitter) => onConfigChange({ spacingJitter })}
              />
            </section>

            <div className="h-px bg-white/[0.07]" />

            {/* Tonal Response */}
            <section className="space-y-3.5">
              <h2 className="text-[12px] font-semibold text-[#f2f2f3]">Tonal Curve</h2>
              <StudioSlider
                label="Contrast"
                value={config.contrast}
                min={0.5}
                max={2.2}
                step={0.02}
                onChange={(contrast) => onConfigChange({ contrast })}
              />
              <StudioSlider
                label="Brightness Shift"
                value={config.brightnessShift}
                min={-0.35}
                max={0.35}
                step={0.01}
                onChange={(brightnessShift) => onConfigChange({ brightnessShift })}
              />
              <label className="flex items-center justify-between text-[11px] text-[#c8c8cf] pt-0.5 cursor-pointer">
                <span>Invert Brightness Mapping</span>
                <input
                  type="checkbox"
                  checked={config.invertBrightness}
                  onChange={(e) => onConfigChange({ invertBrightness: e.target.checked })}
                  className="accent-white w-3.5 h-3.5"
                />
              </label>
            </section>
          </>
        )}

        {tab === 'spatial' && (
          <>
            {config.mode === 'relief' ? (
              <section className="space-y-3.5">
                <h2 className="text-[12px] font-semibold text-[#f2f2f3]">Numerical Relief</h2>
                <StudioSlider
                  label="Depth Intensity"
                  value={config.reliefDepth}
                  min={0}
                  max={4.5}
                  step={0.05}
                  onChange={(reliefDepth) => onConfigChange({ reliefDepth })}
                />
                <StudioSlider
                  label="Surface Curvature"
                  value={config.surfaceCurvature}
                  min={-1.0}
                  max={1.0}
                  step={0.02}
                  onChange={(surfaceCurvature) => onConfigChange({ surfaceCurvature })}
                />
              </section>
            ) : (
              <section className="space-y-3.5">
                <h2 className="text-[12px] font-semibold text-[#f2f2f3]">Volumetric Sculpture</h2>
                <StudioSlider
                  label="Thickness"
                  value={config.sculptureThickness}
                  min={0.6}
                  max={6.0}
                  step={0.1}
                  onChange={(sculptureThickness) => onConfigChange({ sculptureThickness })}
                />
                <StudioSlider
                  label="Depth Exaggeration"
                  value={config.depthExaggeration}
                  min={0.4}
                  max={2.8}
                  step={0.05}
                  onChange={(depthExaggeration) => onConfigChange({ depthExaggeration })}
                />
                <StudioSlider
                  label="Strata Layers"
                  value={config.layerCount}
                  min={2}
                  max={6}
                  step={1}
                  format={(v) => `${v}`}
                  onChange={(layerCount) => onConfigChange({ layerCount })}
                />
                <StudioSlider
                  label="Layer Separation"
                  value={config.layerSeparation}
                  min={0.15}
                  max={2.0}
                  step={0.05}
                  onChange={(layerSeparation) => onConfigChange({ layerSeparation })}
                />
                <StudioSlider
                  label="Volume Distribution"
                  value={config.volumeDistribution}
                  min={0.1}
                  max={1.0}
                  step={0.02}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(volumeDistribution) => onConfigChange({ volumeDistribution })}
                />
                <StudioSlider
                  label="Surface Deformation"
                  value={config.surfaceDeformation}
                  min={0}
                  max={1.0}
                  step={0.02}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(surfaceDeformation) => onConfigChange({ surfaceDeformation })}
                />
                <label className="flex items-center justify-between text-[11px] text-[#c8c8cf] cursor-pointer pt-0.5">
                  <span>Procedural Back Shell</span>
                  <input
                    type="checkbox"
                    checked={config.volumeCompletion}
                    onChange={(e) => onConfigChange({ volumeCompletion: e.target.checked })}
                    className="accent-white w-3.5 h-3.5"
                  />
                </label>
              </section>
            )}

            <div className="h-px bg-white/[0.07]" />

            <section className="space-y-3.5">
              <h2 className="text-[12px] font-semibold text-[#f2f2f3]">Lighting & Lens</h2>
              <StudioSlider
                label="Key Azimuth"
                value={lighting.keyAzimuth}
                min={-180}
                max={180}
                step={1}
                format={(v) => `${v}°`}
                onChange={(keyAzimuth) => onLightingChange({ keyAzimuth })}
              />
              <StudioSlider
                label="Key Elevation"
                value={lighting.keyElevation}
                min={-60}
                max={85}
                step={1}
                format={(v) => `${v}°`}
                onChange={(keyElevation) => onLightingChange({ keyElevation })}
              />
              <StudioSlider
                label="Key Intensity"
                value={lighting.keyIntensity}
                min={0}
                max={1.8}
                step={0.02}
                onChange={(keyIntensity) => onLightingChange({ keyIntensity })}
              />
              <StudioSlider
                label="Ambient Fill"
                value={lighting.ambientIntensity}
                min={0.1}
                max={1.0}
                step={0.02}
                onChange={(ambientIntensity) => onLightingChange({ ambientIntensity })}
              />
              <StudioSlider
                label="Rim Highlight"
                value={lighting.rimIntensity}
                min={0}
                max={1.4}
                step={0.02}
                onChange={(rimIntensity) => onLightingChange({ rimIntensity })}
              />
              <StudioSlider
                label="Depth Attenuation"
                value={lighting.depthAttenuation}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(depthAttenuation) => onLightingChange({ depthAttenuation })}
              />
              <StudioSlider
                label="Perspective FOV"
                value={lighting.perspectiveFov}
                min={24}
                max={72}
                step={1}
                format={(v) => `${v}°`}
                onChange={(perspectiveFov) => onLightingChange({ perspectiveFov })}
              />
              <label className="flex items-center justify-between text-[11px] text-[#c8c8cf] cursor-pointer">
                <span>Reference Frame</span>
                <input
                  type="checkbox"
                  checked={lighting.showBackdropFrame}
                  onChange={(e) => onLightingChange({ showBackdropFrame: e.target.checked })}
                  className="accent-white w-3.5 h-3.5"
                />
              </label>
            </section>
          </>
        )}

        {tab === 'fluid' && (
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[12px] font-semibold text-[#f2f2f3]">Fluid Field</h2>
              <label className="flex items-center gap-1.5 text-[11px] text-[#b4b4bc] cursor-pointer">
                <span>Enabled</span>
                <input
                  type="checkbox"
                  checked={fluid.enabled}
                  onChange={(e) => onFluidChange({ enabled: e.target.checked })}
                  className="accent-white w-3.5 h-3.5"
                />
              </label>
            </div>

            <p className="text-[10.5px] leading-relaxed text-[#888892]">
              Sweep across the sculpture to send velocity-coupled wakes through the digits. Fluid forces remain active while orbiting.
            </p>

            <StudioSlider
              label="Fluid Strength"
              value={fluid.strength}
              min={0}
              max={2.4}
              step={0.05}
              disabled={!fluid.enabled}
              onChange={(strength) => onFluidChange({ strength })}
            />
            <StudioSlider
              label="Influence Radius"
              value={fluid.radius}
              min={0.5}
              max={4.5}
              step={0.05}
              disabled={!fluid.enabled}
              onChange={(radius) => onFluidChange({ radius })}
            />
            <StudioSlider
              label="Viscosity"
              value={fluid.viscosity}
              min={0.1}
              max={0.98}
              step={0.02}
              disabled={!fluid.enabled}
              onChange={(viscosity) => onFluidChange({ viscosity })}
            />
            <StudioSlider
              label="Turbulence"
              value={fluid.turbulence}
              min={0}
              max={2.0}
              step={0.04}
              disabled={!fluid.enabled}
              onChange={(turbulence) => onFluidChange({ turbulence })}
            />
            <StudioSlider
              label="Wave Intensity"
              value={fluid.waveIntensity}
              min={0}
              max={2.0}
              step={0.04}
              disabled={!fluid.enabled}
              onChange={(waveIntensity) => onFluidChange({ waveIntensity })}
            />
            <StudioSlider
              label="Recovery Speed"
              value={fluid.recoverySpeed}
              min={0.25}
              max={3.0}
              step={0.05}
              disabled={!fluid.enabled}
              onChange={(recoverySpeed) => onFluidChange({ recoverySpeed })}
            />
            <StudioSlider
              label="Animation Speed"
              value={fluid.speed}
              min={0.1}
              max={2.4}
              step={0.05}
              disabled={!fluid.enabled}
              onChange={(speed) => onFluidChange({ speed })}
            />

            <div className="h-px bg-white/[0.07]" />

            <label className="flex items-center justify-between text-[11px] text-[#c8c8cf] cursor-pointer">
              <span>Idle Breathing Motion</span>
              <input
                type="checkbox"
                checked={fluid.idleEnabled}
                disabled={!fluid.enabled}
                onChange={(e) => onFluidChange({ idleEnabled: e.target.checked })}
                className="accent-white w-3.5 h-3.5"
              />
            </label>
            <StudioSlider
              label="Idle Amplitude"
              value={fluid.idleAmplitude}
              min={0}
              max={1.4}
              step={0.02}
              disabled={!fluid.enabled || !fluid.idleEnabled}
              onChange={(idleAmplitude) => onFluidChange({ idleAmplitude })}
            />
          </section>
        )}

        {tab === 'editor' && (
          <section className="space-y-4">
            <h2 className="text-[12px] font-semibold text-[#f2f2f3]">Character Inspector</h2>

            {!selection ? (
              <div className="space-y-3">
                <p className="text-[11px] leading-relaxed text-[#888892]">
                  Use the Select or Region Select tool in the viewport toolbar to inspect and edit individual digits. Hold Shift to multi-select.
                </p>
                <p className="text-[11px] leading-relaxed text-[#888892]">
                  Brushes in the toolbar directly add, erase, thin, densify, raise, lower, or resize numerals on the 3D artwork.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#c8c8cf] font-mono-num">
                    {selection.count} selected
                  </span>
                  <button
                    type="button"
                    onClick={onClearSelection}
                    className="text-[#8e8e98] hover:text-white transition-colors"
                  >
                    Clear
                  </button>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] text-[#c8c8cf]">Digit Character</span>
                  <div className="grid grid-cols-5 gap-1">
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onPatchSelection({ digit: d })}
                        className={`h-7 rounded border font-mono-num text-[12px] transition-colors ${
                          selection.avgDigit === d
                            ? 'border-white bg-white text-[#09090b] font-semibold'
                            : 'border-white/[0.1] bg-white/[0.03] text-[#c8c8cf] hover:border-white/30'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <StudioSlider
                  label="Scale"
                  value={selection.avgScale}
                  min={0.04}
                  max={0.85}
                  step={0.01}
                  onChange={(scale) => onPatchSelection({ scale })}
                />
                <StudioSlider
                  label="Rotation"
                  value={selection.avgRotationDeg}
                  min={-180}
                  max={180}
                  step={1}
                  format={(v) => `${v}°`}
                  onChange={(rotationDeg) => onPatchSelection({ rotationDeg })}
                />
                <StudioSlider
                  label="Brightness"
                  value={selection.avgBrightness}
                  min={0.05}
                  max={1}
                  step={0.02}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(brightness) => onPatchSelection({ brightness })}
                />
                <StudioSlider
                  label="Opacity"
                  value={selection.avgOpacity}
                  min={0.08}
                  max={1}
                  step={0.02}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(opacity) => onPatchSelection({ opacity })}
                />
                <StudioSlider
                  label="Depth (Z)"
                  value={selection.avgDepth}
                  min={-4.5}
                  max={4.5}
                  step={0.05}
                  onChange={(depth) => onPatchSelection({ depth })}
                />

                <button
                  type="button"
                  onClick={onRestoreSelection}
                  className="w-full h-8 text-[11.5px] text-[#f2f2f3] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] rounded transition-colors"
                >
                  Restore Selected Characters
                </button>
              </div>
            )}

            <div className="h-px bg-white/[0.07]" />

            <button
              type="button"
              onClick={onResetReconstruction}
              className="w-full h-8 text-[11.5px] text-[#c8c8cf] hover:text-white border border-white/[0.1] hover:border-white/25 rounded transition-colors"
            >
              Reset Entire Reconstruction
            </button>
          </section>
        )}
      </div>
    </aside>
  );
};
