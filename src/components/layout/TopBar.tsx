import React from 'react';
import {
  FilePlus2,
  FolderOpen,
  Save,
  Undo2,
  Redo2,
  Download,
  SlidersHorizontal,
  PanelLeft,
  PanelRight,
} from 'lucide-react';

interface TopBarProps {
  projectName: string;
  dirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  onRename: (name: string) => void;
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onExport: () => void;
  onSettings: () => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  dirty,
  canUndo,
  canRedo,
  leftOpen,
  rightOpen,
  onRename,
  onNew,
  onOpen,
  onSave,
  onUndo,
  onRedo,
  onExport,
  onSettings,
  onToggleLeft,
  onToggleRight,
}) => {
  return (
    <header className="h-10 shrink-0 flex items-center justify-between gap-4 px-3 border-b border-white/[0.08] bg-[#0e0e10] select-none z-20">
      {/* Brand + Inline editable project title */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className="text-white"
          >
            <rect x="1.5" y="1.5" width="17" height="17" stroke="currentColor" strokeOpacity="0.35" />
            <text
              x="10"
              y="13.5"
              textAnchor="middle"
              fill="currentColor"
              fontSize="10"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              08
            </text>
          </svg>
          <span className="text-[13px] font-semibold tracking-tight text-[#f4f4f5] whitespace-nowrap">
            Numerical Art Studio
          </span>
        </div>

        <span className="text-white/20 hidden sm:inline" aria-hidden="true">/</span>

        <div className="hidden sm:flex items-center min-w-0">
          <input
            type="text"
            value={projectName}
            onChange={(e) => onRename(e.target.value)}
            aria-label="Project name"
            className="bg-transparent text-[12px] text-[#b4b4bc] hover:text-white focus:text-white focus:outline-none border-b border-transparent focus:border-white/40 px-1 py-0.5 truncate max-w-[190px]"
          />
          {dirty && (
            <span className="text-[11px] text-[#888890] ml-1.5 whitespace-nowrap">
              Unsaved
            </span>
          )}
        </div>
      </div>

      {/* Primary File / Edit Actions */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onNew}
          title="New project"
          className="h-8 px-2.5 flex items-center gap-1.5 text-[12px] text-[#c8c8cf] hover:text-white hover:bg-white/[0.06] rounded transition-colors whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">New</span>
        </button>

        <button
          type="button"
          onClick={onOpen}
          title="Open saved project"
          className="h-8 px-2.5 flex items-center gap-1.5 text-[12px] text-[#c8c8cf] hover:text-white hover:bg-white/[0.06] rounded transition-colors whitespace-nowrap shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Open</span>
        </button>

        <button
          type="button"
          onClick={onSave}
          title="Save project (Ctrl+S)"
          className="h-8 px-2.5 flex items-center gap-1.5 text-[12px] text-[#c8c8cf] hover:text-white hover:bg-white/[0.06] rounded transition-colors whitespace-nowrap shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Save</span>
        </button>

        <div className="w-px h-4 bg-white/[0.1] mx-1 hidden sm:block" aria-hidden="true" />

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          className="h-8 w-8 flex items-center justify-center text-[#c8c8cf] hover:text-white hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none rounded transition-colors shrink-0"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Shift+Z)"
          aria-label="Redo"
          className="h-8 w-8 flex items-center justify-center text-[#c8c8cf] hover:text-white hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none rounded transition-colors shrink-0"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-white/[0.1] mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleLeft}
          title="Toggle left panel"
          aria-label="Toggle left panel"
          className={`h-8 w-8 flex items-center justify-center rounded transition-colors shrink-0 ${
            leftOpen ? 'text-white bg-white/[0.08]' : 'text-[#8c8c96] hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <PanelLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleRight}
          title="Toggle right panel"
          aria-label="Toggle right panel"
          className={`h-8 w-8 flex items-center justify-center rounded transition-colors shrink-0 ${
            rightOpen ? 'text-white bg-white/[0.08]' : 'text-[#8c8c96] hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onSettings}
          title="Settings & keyboard shortcuts"
          aria-label="Settings"
          className="h-8 w-8 flex items-center justify-center text-[#c8c8cf] hover:text-white hover:bg-white/[0.06] rounded transition-colors shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onExport}
          className="h-8 ml-1 px-3.5 flex items-center gap-1.5 text-[12px] font-medium bg-[#f4f4f5] text-[#09090b] hover:bg-white rounded transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
};
