import React, { useEffect, useRef, useState } from 'react';
import { X, Trash2, Copy, Upload, Download } from 'lucide-react';
import type { ProjectSummary } from '../../types/project';
import type { ImageTransform } from '../../types/image';

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}

const ModalShell: React.FC<ModalShellProps> = ({
  title,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidthClass} rounded border border-white/[0.14] bg-[#121215] text-[#f2f2f3] overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-11 flex items-center justify-between px-4 border-b border-white/[0.08]">
          <h3 className="text-[13px] font-semibold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="h-7 w-7 flex items-center justify-center text-[#9898a2] hover:text-white rounded hover:bg-white/[0.08]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 max-h-[80vh] overflow-y-auto studio-scroll">{children}</div>
      </div>
    </div>
  );
};

/* ---------- PROJECTS DIALOG ---------- */
interface ProjectsDialogProps {
  projects: ProjectSummary[];
  onClose: () => void;
  onOpen: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onImportFile: (file: File) => void;
}

export const ProjectsDialog: React.FC<ProjectsDialogProps> = ({
  projects,
  onClose,
  onOpen,
  onDuplicate,
  onDelete,
  onImportFile,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <ModalShell title="Saved Projects" onClose={onClose} maxWidthClass="max-w-xl">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#9898a2]">
            Stored locally in your browser (IndexedDB)
          </span>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="h-7 px-3 flex items-center gap-1.5 text-[11px] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] rounded text-white"
          >
            <Upload className="w-3 h-3" />
            <span>Import JSON</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportFile(f);
              e.target.value = '';
            }}
          />
        </div>

        {projects.length === 0 ? (
          <div className="py-10 text-center text-[12px] text-[#888892] border border-dashed border-white/[0.1] rounded">
            No saved projects yet. Save your current artwork to reopen it anytime offline.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07] border border-white/[0.08] rounded overflow-hidden">
            {projects.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-3 p-2.5 bg-[#151518] hover:bg-[#1a1a1f] transition-colors"
              >
                <div className="w-12 h-12 rounded overflow-hidden bg-black border border-white/[0.08] shrink-0">
                  {p.thumbnailDataUrl ? (
                    <img
                      src={p.thumbnailDataUrl}
                      alt={p.name}
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpen(p.id)}
                    className="text-[12.5px] font-medium text-white hover:underline truncate block max-w-full text-left"
                  >
                    {p.name}
                  </button>
                  <div className="text-[10.5px] text-[#888892] font-mono-num flex items-center gap-1.5 mt-0.5">
                    <span className="capitalize">{p.mode}</span>
                    <span>·</span>
                    <span>{p.glyphCount.toLocaleString()} digits</span>
                    <span>·</span>
                    <span>{new Date(p.updatedAt).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpen(p.id)}
                    className="h-7 px-2.5 text-[11px] bg-white text-[#09090b] font-medium rounded hover:bg-neutral-200"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    title="Duplicate project"
                    onClick={() => onDuplicate(p.id)}
                    className="h-7 w-7 flex items-center justify-center text-[#9898a2] hover:text-white hover:bg-white/[0.08] rounded"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {confirmDeleteId === p.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(p.id);
                        setConfirmDeleteId(null);
                      }}
                      className="h-7 px-2 text-[10.5px] bg-white text-black font-semibold rounded"
                    >
                      Confirm
                    </button>
                  ) : (
                    <button
                      type="button"
                      title="Delete project"
                      onClick={() => setConfirmDeleteId(p.id)}
                      className="h-7 w-7 flex items-center justify-center text-[#9898a2] hover:text-white hover:bg-white/[0.08] rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  );
};

/* ---------- EXPORT DIALOG ---------- */
interface ExportDialogProps {
  defaultAspect: number;
  glyphCount: number;
  onClose: () => void;
  onExportPNG: (w: number, h: number, transparent: boolean) => void;
  onExportSVG: (w: number, h: number, transparent: boolean) => void;
  onExportProject: () => void;
}

export const ExportDialog: React.FC<ExportDialogProps> = ({
  defaultAspect,
  glyphCount,
  onClose,
  onExportPNG,
  onExportSVG,
  onExportProject,
}) => {
  const safeAspect = Math.max(0.4, Math.min(2.5, defaultAspect || 1));
  const [width, setWidth] = useState(2048);
  const [height, setHeight] = useState(Math.round(2048 / safeAspect));
  const [transparent, setTransparent] = useState(false);

  const applyPreset = (baseW: number) => {
    setWidth(baseW);
    setHeight(Math.max(512, Math.round(baseW / safeAspect)));
  };

  return (
    <ModalShell title="Export Artwork" onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-[11px] text-[#b4b4bc]">
            <span>Width (px)</span>
            <input
              type="number"
              min={512}
              max={4096}
              value={width}
              onChange={(e) => setWidth(Math.max(512, Math.min(4096, Number(e.target.value) || 1920)))}
              className="w-full h-8 px-2.5 bg-[#1a1a1e] border border-white/[0.12] rounded font-mono-num text-white"
            />
          </label>
          <label className="space-y-1 text-[11px] text-[#b4b4bc]">
            <span>Height (px)</span>
            <input
              type="number"
              min={512}
              max={4096}
              value={height}
              onChange={(e) => setHeight(Math.max(512, Math.min(4096, Number(e.target.value) || 1080)))}
              className="w-full h-8 px-2.5 bg-[#1a1a1e] border border-white/[0.12] rounded font-mono-num text-white"
            />
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          {[1280, 2048, 3072, 4096].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => applyPreset(preset)}
              className="flex-1 h-7 text-[11px] font-mono-num bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.08] rounded text-[#c8c8cf]"
            >
              {preset}w
            </button>
          ))}
        </div>

        <label className="flex items-center justify-between text-[11.5px] text-[#c8c8cf] cursor-pointer">
          <span>Transparent Background</span>
          <input
            type="checkbox"
            checked={transparent}
            onChange={(e) => setTransparent(e.target.checked)}
            className="accent-white w-3.5 h-3.5"
          />
        </label>

        <div className="h-px bg-white/[0.08]" />

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              onExportPNG(width, height, transparent);
              onClose();
            }}
            className="w-full h-9 flex items-center justify-center gap-2 text-[12px] font-medium bg-[#f4f4f5] text-[#09090b] hover:bg-white rounded transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export High-Res PNG ({width}×{height})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onExportSVG(width, height, transparent);
              onClose();
            }}
            className="w-full h-9 flex items-center justify-center gap-2 text-[12px] text-[#f2f2f3] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] rounded transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Vector SVG ({glyphCount.toLocaleString()} text digits)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onExportProject();
              onClose();
            }}
            className="w-full h-9 flex items-center justify-center gap-2 text-[12px] text-[#c8c8cf] hover:text-white border border-white/[0.08] hover:border-white/[0.2] rounded transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Portable Project (.json)</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

/* ---------- IMAGE PREP (CROP / ROTATE / RESIZE) DIALOG ---------- */
interface ImagePrepDialogProps {
  dataUrl: string;
  transform: ImageTransform;
  onClose: () => void;
  onApply: (transform: ImageTransform) => void;
}

export const ImagePrepDialog: React.FC<ImagePrepDialogProps> = ({
  dataUrl,
  transform,
  onClose,
  onApply,
}) => {
  const [draft, setDraft] = useState<ImageTransform>({ ...transform });
  const [aspectHint, setAspectHint] = useState<'full' | 'square' | 'center'>('full');

  useEffect(() => {
    setDraft({ ...transform });
  }, [transform]);

  const applyCropPreset = (preset: 'full' | 'square' | 'center') => {
    setAspectHint(preset);
    if (preset === 'full') {
      setDraft((d) => ({ ...d, cropX: 0, cropY: 0, cropW: 1, cropH: 1 }));
    } else if (preset === 'square') {
      setDraft((d) => ({ ...d, cropX: 0.1, cropY: 0.1, cropW: 0.8, cropH: 0.8 }));
    } else {
      setDraft((d) => ({ ...d, cropX: 0.18, cropY: 0.12, cropW: 0.64, cropH: 0.72 }));
    }
  };

  return (
    <ModalShell title="Crop, Rotate & Resize Source" onClose={onClose}>
      <div className="space-y-4">
        <div className="relative h-56 w-full rounded border border-white/[0.1] bg-[#08080a] overflow-hidden flex items-center justify-center">
          <img
            src={dataUrl}
            alt="Transform preview"
            style={{
              transform: `rotate(${draft.rotation}deg) scaleX(${draft.flipX ? -1 : 1}) scaleY(${draft.flipY ? -1 : 1})`,
            }}
            className="max-h-full max-w-full object-contain transition-transform duration-150"
          />
          <div
            className="absolute border border-white/80 pointer-events-none"
            style={{
              left: `${draft.cropX * 100}%`,
              top: `${draft.cropY * 100}%`,
              width: `${draft.cropW * 100}%`,
              height: `${draft.cropH * 100}%`,
            }}
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, rotation: (d.rotation + 90) % 360 }))}
            className="h-8 text-[11px] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] rounded"
          >
            Rotate 90° ({draft.rotation}°)
          </button>
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, flipX: !d.flipX }))}
            className={`h-8 text-[11px] border rounded ${
              draft.flipX
                ? 'bg-white text-black border-white font-medium'
                : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1]'
            }`}
          >
            Flip Horizontal
          </button>
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, flipY: !d.flipY }))}
            className={`h-8 text-[11px] border rounded ${
              draft.flipY
                ? 'bg-white text-black border-white font-medium'
                : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1]'
            }`}
          >
            Flip Vertical
          </button>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] text-[#b4b4bc]">Crop Framing</span>
          <div className="grid grid-cols-3 gap-1.5">
            {([
              { id: 'full', label: 'Full Frame' },
              { id: 'square', label: 'Tight 80%' },
              { id: 'center', label: 'Subject Focus' },
            ] as const).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyCropPreset(p.id)}
                className={`h-7 text-[11px] border rounded ${
                  aspectHint === p.id
                    ? 'border-white bg-white/[0.12] text-white'
                    : 'border-white/[0.08] text-[#9898a2] hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <label className="space-y-1 block text-[11px] text-[#b4b4bc]">
          <div className="flex justify-between">
            <span>Analysis Resolution Limit</span>
            <span className="font-mono-num">{draft.maxDimension}px</span>
          </div>
          <input
            type="range"
            className="studio-slider"
            min={192}
            max={720}
            step={32}
            value={draft.maxDimension}
            onChange={(e) => setDraft((d) => ({ ...d, maxDimension: Number(e.target.value) }))}
          />
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 text-[11.5px] text-[#c8c8cf] hover:text-white border border-white/[0.1] rounded"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="h-8 px-4 text-[11.5px] font-medium bg-[#f4f4f5] text-[#09090b] hover:bg-white rounded"
          >
            Apply & Reanalyze
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

/* ---------- SETTINGS & SHORTCUTS DIALOG ---------- */
interface SettingsDialogProps {
  isSoftwareGl: boolean;
  onClose: () => void;
}

export const SettingsDialog: React.FC<SettingsDialogProps> = ({ isSoftwareGl, onClose }) => {
  const shortcuts = [
    ['Ctrl / Cmd + S', 'Save project to browser storage'],
    ['Ctrl / Cmd + Z', 'Undo last edit'],
    ['Ctrl / Cmd + Shift + Z', 'Redo edit'],
    ['Space', 'Pause / resume fluid simulation'],
    ['R', 'Reset camera to front view'],
    ['F', 'Fit complete artwork to viewport'],
    ['P', 'Toggle Perspective / Orthographic camera'],
    ['+ / −', 'Zoom in / Zoom out'],
    ['Shift + F', 'Toggle fullscreen viewport'],
    ['H', 'Toggle side panels'],
    ['Escape', 'Exit fullscreen or return to Orbit tool'],
  ];

  return (
    <ModalShell title="Studio Settings & Shortcuts" onClose={onClose}>
      <div className="space-y-4">
        <div className="text-[11.5px] text-[#b4b4bc] space-y-1.5">
          <p>
            All image analysis, adaptive 0–9 glyph reconstruction, WebGL rendering, fluid displacement, IndexedDB storage, and vector SVG/PNG exports execute locally inside your browser.
          </p>
          <p className="text-[#888892] font-mono-num text-[10.5px]">
            Renderer path: {isSoftwareGl ? 'Software WebGL (paced rendering active)' : 'Hardware-accelerated WebGL'}
          </p>
        </div>

        <div className="h-px bg-white/[0.08]" />

        <div className="space-y-1.5">
          <h4 className="text-[11.5px] font-semibold text-white">Keyboard Shortcuts</h4>
          <div className="divide-y divide-white/[0.06] border border-white/[0.08] rounded">
            {shortcuts.map(([key, desc]) => (
              <div key={key} className="flex items-center justify-between px-3 py-1.5 text-[11px]">
                <span className="text-[#b4b4bc]">{desc}</span>
                <kbd className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.1] text-white">
                  {key}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ModalShell>
  );
};
