import React from 'react';
import { Pause, Play, Waves } from 'lucide-react';
import type { EngineStats } from '../../types/project';
import type { QualityLevel } from '../../types/character';
import type { FluidConfig } from '../../types/simulation';

interface BottomBarProps {
  stats: EngineStats;
  fluid: FluidConfig;
  quality: QualityLevel;
  analyzing: boolean;
  statusMessage: string | null;
  onTogglePlay: () => void;
  onToggleIdle: () => void;
  onToggleFluid: () => void;
  onSpeedChange: (speed: number) => void;
  onQualityChange: (q: QualityLevel) => void;
}

export const BottomBar: React.FC<BottomBarProps> = ({
  stats,
  fluid,
  quality,
  analyzing,
  statusMessage,
  onTogglePlay,
  onToggleIdle,
  onToggleFluid,
  onSpeedChange,
  onQualityChange,
}) => {
  return (
    <footer className="h-9 shrink-0 flex items-center justify-between gap-4 px-3 border-t border-white/[0.08] bg-[#0e0e10] text-[11px] select-none z-20">
      {/* Animation playback controls */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onTogglePlay}
          disabled={!fluid.enabled}
          title="Play / Pause simulation (Space)"
          className="h-6 px-2 flex items-center gap-1.5 rounded border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-35 text-[#f2f2f3] transition-colors whitespace-nowrap shrink-0"
        >
          {fluid.playing && fluid.enabled ? (
            <Pause className="w-3 h-3" />
          ) : (
            <Play className="w-3 h-3" />
          )}
          <span>{fluid.playing && fluid.enabled ? 'Pause' : 'Play'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleFluid}
          title="Toggle fluid simulation"
          className={`h-6 px-2 flex items-center gap-1 rounded border transition-colors whitespace-nowrap shrink-0 ${
            fluid.enabled
              ? 'border-white/[0.16] bg-white/[0.08] text-white'
              : 'border-white/[0.06] text-[#7c7c85] hover:text-white'
          }`}
        >
          <Waves className="w-3 h-3" />
          <span className="hidden sm:inline">Fluid</span>
        </button>

        <button
          type="button"
          onClick={onToggleIdle}
          disabled={!fluid.enabled}
          className={`h-6 px-2 rounded border transition-colors whitespace-nowrap shrink-0 hidden md:inline-flex items-center disabled:opacity-35 ${
            fluid.idleEnabled
              ? 'border-white/[0.16] text-[#f2f2f3]'
              : 'border-white/[0.06] text-[#7c7c85] hover:text-white'
          }`}
        >
          Idle Wave
        </button>

        <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-white/[0.08]">
          <span className="text-[#8e8e98]">Speed</span>
          <input
            type="range"
            className="studio-slider w-20"
            min={0.1}
            max={2.4}
            step={0.05}
            value={fluid.speed}
            disabled={!fluid.enabled}
            onChange={(e) => onSpeedChange(parseFloat(e.target.value))}
          />
          <span className="font-mono-num text-[#b4b4bc] w-7">{fluid.speed.toFixed(1)}×</span>
        </div>

        {(analyzing || statusMessage) && (
          <span className="text-[#b4b4bc] pl-2 border-l border-white/[0.08] truncate max-w-[240px]">
            {analyzing ? 'Analyzing image…' : statusMessage}
          </span>
        )}
      </div>

      {/* Quality & real performance readouts */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="hidden sm:flex items-center gap-1 bg-white/[0.03] p-0.5 rounded border border-white/[0.06]">
          {(['eco', 'balanced', 'high'] as QualityLevel[]).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => onQualityChange(lvl)}
              className={`px-2 py-0.5 text-[10px] capitalize rounded-sm transition-colors whitespace-nowrap shrink-0 ${
                quality === lvl
                  ? 'bg-white text-[#09090b] font-medium'
                  : 'text-[#8e8e98] hover:text-white'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[#8e8e98] font-mono-num">
          <span className="whitespace-nowrap">{stats.glyphCount.toLocaleString()} digits</span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap text-[#c8c8cf]">{stats.fps} FPS</span>
        </div>
      </div>
    </footer>
  );
};
