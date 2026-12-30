import React, { useCallback, useEffect, useRef, useState } from 'react';
import type * as THREE from 'three';
import { NumericalArtEngine } from './engine/NumericalArtEngine';
import { ImageAnalyzer } from './image/ImageAnalyzer';
import { loadImageFromFile, loadImageFromUrl } from './image/ImageLoader';
import { UndoManager } from './editor/UndoManager';
import { applyBrushStroke } from './editor/BrushEngine';
import {
  applyPatchToSelected,
  clearSelection,
  restoreSelectedGlyphs,
  selectNearestGlyph,
  summarizeSelection,
  type GlyphPatch,
} from './editor/SelectionEngine';
import {
  createProjectId,
  loadPreferences,
  ProjectManager,
  savePreferences,
} from './storage/ProjectManager';
import { exportArtworkPNG } from './export/PNGExporter';
import { exportArtworkSVG } from './export/SVGExporter';
import { exportPortableProject } from './export/ProjectExporter';
import {
  DEFAULT_RECONSTRUCTION_CONFIG,
  THEME_PALETTES,
  type QualityLevel,
  type ReconstructionConfig,
  type ThemePalette,
} from './types/character';
import {
  DEFAULT_IMAGE_TRANSFORM,
  SAMPLE_PHOTOS,
  type AnalysisMapType,
  type AnalysisPreviews,
  type ImageAnalysisData,
  type ImageTransform,
  type LoadedImageAsset,
} from './types/image';
import {
  DEFAULT_BRUSH_CONFIG,
  DEFAULT_CAMERA_STATE,
  DEFAULT_FLUID_CONFIG,
  DEFAULT_LIGHTING_CONFIG,
  type BrushConfig,
  type CameraProjectionMode,
  type FluidConfig,
  type LightingConfig,
} from './types/simulation';
import {
  deserializeGlyphs,
  PROJECT_SCHEMA_VERSION,
  serializeGlyphs,
  type EngineStats,
  type NumericalProject,
  type ProjectSummary,
  type SelectedGlyphSummary,
} from './types/project';
import { TopBar } from './components/layout/TopBar';
import { BottomBar } from './components/layout/BottomBar';
import { LeftPanel } from './components/panels/LeftPanel';
import { RightPanel } from './components/panels/RightPanel';
import { ViewportToolbar } from './components/toolbar/ViewportToolbar';
import {
  ExportDialog,
  ImagePrepDialog,
  ProjectsDialog,
  SettingsDialog,
} from './components/dialogs/StudioDialogs';
import type { CameraPreset } from './engine/CameraController';

const INITIAL_STATS: EngineStats = {
  fps: 0,
  glyphCount: 0,
  selectedCount: 0,
  drawCalls: 0,
  isSoftwareGl: false,
  fluidEnergy: 0,
  contextLost: false,
};

type ActiveModal = 'none' | 'projects' | 'export' | 'prep' | 'settings';

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<NumericalArtEngine | null>(null);
  const analyzerRef = useRef<ImageAnalyzer | null>(null);
  const undoRef = useRef<UndoManager>(new UndoManager(24));
  const analysisRef = useRef<ImageAnalysisData | null>(null);
  const configRef = useRef<ReconstructionConfig>(DEFAULT_RECONSTRUCTION_CONFIG);
  const brushRef = useRef<BrushConfig>(DEFAULT_BRUSH_CONFIG);
  const strokeSnapPushedRef = useRef(false);
  const rebuildTimerRef = useRef<number | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  const initPrefs = useRef(loadPreferences()).current;
  const [leftOpen, setLeftOpen] = useState(initPrefs.leftPanelOpen);
  const [rightOpen, setRightOpen] = useState(initPrefs.rightPanelOpen);
  const [leftWidth, setLeftWidth] = useState(initPrefs.leftPanelWidth);
  const [rightWidth, setRightWidth] = useState(initPrefs.rightPanelWidth);

  const [projectId, setProjectId] = useState<string>(() => createProjectId());
  const [projectName, setProjectName] = useState('Classical Bust Study');
  const [dirty, setDirty] = useState(false);

  const [asset, setAsset] = useState<LoadedImageAsset | null>(null);
  const [analysis, setAnalysis] = useState<ImageAnalysisData | null>(null);
  const [previews, setPreviews] = useState<AnalysisPreviews | null>(null);
  const [activeMap, setActiveMap] = useState<AnalysisMapType>('original');
  const [analyzing, setAnalyzing] = useState(false);

  const [config, setConfig] = useState<ReconstructionConfig>(DEFAULT_RECONSTRUCTION_CONFIG);
  const [palette, setPalette] = useState<ThemePalette>(THEME_PALETTES.obsidian);
  const [fluid, setFluid] = useState<FluidConfig>(DEFAULT_FLUID_CONFIG);
  const [lighting, setLighting] = useState<LightingConfig>(DEFAULT_LIGHTING_CONFIG);
  const [brush, setBrush] = useState<BrushConfig>(DEFAULT_BRUSH_CONFIG);
  const [quality, setQuality] = useState<QualityLevel>('balanced');

  const [stats, setStats] = useState<EngineStats>(INITIAL_STATS);
  const [selection, setSelection] = useState<SelectedGlyphSummary | null>(null);
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });
  const [modal, setModal] = useState<ActiveModal>('none');
  const [savedProjects, setSavedProjects] = useState<ProjectSummary[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [projectionMode, setProjectionMode] = useState<CameraProjectionMode>('perspective');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [diagnosticMode, setDiagnosticMode] = useState(false);
  const [diagSnapshot, setDiagSnapshot] = useState<ReturnType<NumericalArtEngine['getDiagnostics']> | null>(null);

  configRef.current = config;
  brushRef.current = brush;
  analysisRef.current = analysis;

  const showToast = useCallback((msg: string) => {
    setStatusMessage(msg);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMessage(null), 2800);
  }, []);

  const syncHistoryCounts = useCallback(() => {
    setHistoryCounts(undoRef.current.getCounts());
  }, []);

  const refreshSelectionSummary = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setSelection(summarizeSelection(engine.getRecords()));
  }, []);

  // Persist panel layout preferences
  useEffect(() => {
    savePreferences({
      leftPanelOpen: leftOpen,
      rightPanelOpen: rightOpen,
      leftPanelWidth: leftWidth,
      rightPanelWidth: rightWidth,
    });
  }, [leftOpen, rightOpen, leftWidth, rightWidth]);

  // Run image analysis and rebuild 3D numerical artwork
  const analyzeAndBuild = useCallback(
    async (
      loaded: LoadedImageAsset,
      cfg: ReconstructionConfig,
      fitCamera: boolean,
      skipRebuildWithGlyphs?: NumericalProject['editedGlyphs']
    ) => {
      if (!analyzerRef.current) {
        analyzerRef.current = new ImageAnalyzer();
      }
      setAnalyzing(true);
      try {
        const { analysis: nextAnalysis, previews: nextPreviews } =
          await analyzerRef.current.analyze(loaded.dataUrl, loaded.transform);
        setAsset(loaded);
        setAnalysis(nextAnalysis);
        setPreviews(nextPreviews);
        analysisRef.current = nextAnalysis;

        const engine = engineRef.current;
        if (engine) {
          undoRef.current.clear();
          syncHistoryCounts();
          if (skipRebuildWithGlyphs && skipRebuildWithGlyphs.count > 0) {
            const restored = deserializeGlyphs(skipRebuildWithGlyphs);
            engine.applyRecords(restored, cfg.mode === 'sculpture');
          } else {
            engine.rebuildFromAnalysis(nextAnalysis, cfg, fitCamera);
          }
          setSelection(null);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Image analysis failed.');
      } finally {
        setAnalyzing(false);
      }
    },
    [showToast, syncHistoryCounts]
  );

  // Initialize WebGL Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const handleBrushStroke = (
      worldPos: THREE.Vector3,
      isStart: boolean,
      isEnd: boolean,
      shiftKey: boolean
    ) => {
      const engine = engineRef.current;
      if (!engine) return;
      const activeBrush = brushRef.current;

      if (isStart) {
        strokeSnapPushedRef.current = false;
        if (activeBrush.tool !== 'region-select') {
          undoRef.current.push(engine.getRecords());
          strokeSnapPushedRef.current = true;
        }
      }

      if (isEnd) {
        if (strokeSnapPushedRef.current) {
          syncHistoryCounts();
          strokeSnapPushedRef.current = false;
        }
        return;
      }

      const result = applyBrushStroke(
        engine.getRecords(),
        worldPos.x,
        worldPos.y,
        activeBrush,
        shiftKey
      );
      if (result.changed) {
        engine.applyRecords(result.records, configRef.current.mode === 'sculpture');
        if (activeBrush.tool === 'region-select') {
          refreshSelectionSummary();
        } else {
          setDirty(true);
        }
      }
    };

    const handleSelectClick = (worldPos: THREE.Vector3, shiftKey: boolean) => {
      const engine = engineRef.current;
      if (!engine) return;
      const changed = selectNearestGlyph(engine.getRecords(), worldPos.x, worldPos.y, shiftKey);
      if (changed) {
        engine.syncRecordsInPlace(configRef.current.mode === 'sculpture');
        refreshSelectionSummary();
      }
    };

    const engine = new NumericalArtEngine(
      container,
      palette,
      fluid,
      lighting,
      brush,
      DEFAULT_CAMERA_STATE,
      quality,
      {
        onStats: setStats,
        onBrushStroke: handleBrushStroke,
        onSelectClick: handleSelectClick,
        onContextLost: (lost) => {
          showToast(lost ? 'WebGL context lost — restoring…' : 'WebGL context restored.');
        },
      }
    );
    engineRef.current = engine;

    // Immediately load the bundled Classical Bust studio study so launch is breathtaking
    const firstSample = SAMPLE_PHOTOS[0];
    loadImageFromUrl(firstSample.url, firstSample.label)
      .then((loaded) => analyzeAndBuild(loaded, configRef.current, true))
      .catch(() => showToast('Upload a photograph to begin.'));

    return () => {
      if (rebuildTimerRef.current) window.clearTimeout(rebuildTimerRef.current);
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
      analyzerRef.current?.dispose();
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced reconstruction when config sliders/modes change
  const scheduleRebuild = useCallback(
    (nextCfg: ReconstructionConfig, fitCamera = false) => {
      if (rebuildTimerRef.current) window.clearTimeout(rebuildTimerRef.current);
      rebuildTimerRef.current = window.setTimeout(() => {
        const engine = engineRef.current;
        const a = analysisRef.current;
        if (!engine || !a) return;
        engine.rebuildFromAnalysis(a, nextCfg, fitCamera);
        setSelection(null);
      }, 45);
    },
    []
  );

  const handleConfigChange = useCallback(
    (patch: Partial<ReconstructionConfig>) => {
      setConfig((prev) => {
        const next = { ...prev, ...patch };
        const modeChanged = patch.mode !== undefined && patch.mode !== prev.mode;
        scheduleRebuild(next, modeChanged);
        return next;
      });
      setDirty(true);
    },
    [scheduleRebuild]
  );

  const handlePaletteChange = useCallback((nextPalette: ThemePalette) => {
    setPalette(nextPalette);
    engineRef.current?.setPalette(nextPalette);
    setDirty(true);
  }, []);

  const handleFluidChange = useCallback((patch: Partial<FluidConfig>) => {
    setFluid((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.setFluidConfig(next);
      return next;
    });
  }, []);

  const handleLightingChange = useCallback((patch: Partial<LightingConfig>) => {
    setLighting((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.setLightingConfig(next);
      return next;
    });
  }, []);

  const handleBrushChange = useCallback((patch: Partial<BrushConfig>) => {
    setBrush((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.setBrushConfig(next);
      return next;
    });
  }, []);

  const handleQualityChange = useCallback((nextQ: QualityLevel) => {
    setQuality(nextQ);
    const engine = engineRef.current;
    if (engine) {
      engine.setQuality(nextQ);
      if (analysisRef.current) {
        engine.rebuildFromAnalysis(analysisRef.current, configRef.current, false);
      }
    }
    showToast(`Quality set to ${nextQ}`);
  }, [showToast]);

  const handleFileSelected = useCallback(
    async (file: File) => {
      try {
        const loaded = await loadImageFromFile(file);
        setProjectName(loaded.name);
        setDirty(true);
        await analyzeAndBuild(loaded, configRef.current, true);
        showToast(`Loaded ${loaded.name}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not load image.');
      }
    },
    [analyzeAndBuild, showToast]
  );

  const handleLoadSample = useCallback(
    async (url: string, label: string) => {
      try {
        const loaded = await loadImageFromUrl(url, label);
        setProjectName(`${label} Study`);
        setDirty(true);
        await analyzeAndBuild(loaded, configRef.current, true);
      } catch {
        showToast('Failed to load sample photograph.');
      }
    },
    [analyzeAndBuild, showToast]
  );

  const handleApplyTransform = useCallback(
    async (transform: ImageTransform) => {
      if (!asset) return;
      const updated = { ...asset, transform };
      await analyzeAndBuild(updated, configRef.current, true);
      setDirty(true);
      showToast('Source transform applied.');
    },
    [asset, analyzeAndBuild, showToast]
  );

  const handleResetImage = useCallback(async () => {
    if (!asset) return;
    const resetAsset = { ...asset, transform: { ...DEFAULT_IMAGE_TRANSFORM } };
    await analyzeAndBuild(resetAsset, configRef.current, true);
    showToast('Source transform reset.');
  }, [asset, analyzeAndBuild, showToast]);

  const handleUndo = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const prev = undoRef.current.undo(engine.getRecords());
    if (prev) {
      engine.applyRecords(prev, configRef.current.mode === 'sculpture');
      syncHistoryCounts();
      refreshSelectionSummary();
      showToast('Undid last edit');
    }
  }, [refreshSelectionSummary, showToast, syncHistoryCounts]);

  const handleRedo = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = undoRef.current.redo(engine.getRecords());
    if (next) {
      engine.applyRecords(next, configRef.current.mode === 'sculpture');
      syncHistoryCounts();
      refreshSelectionSummary();
      showToast('Redid edit');
    }
  }, [refreshSelectionSummary, showToast, syncHistoryCounts]);

  const handlePatchSelection = useCallback(
    (patch: GlyphPatch) => {
      const engine = engineRef.current;
      if (!engine) return;
      undoRef.current.push(engine.getRecords());
      if (applyPatchToSelected(engine.getRecords(), patch)) {
        engine.syncRecordsInPlace(configRef.current.mode === 'sculpture');
        refreshSelectionSummary();
        syncHistoryCounts();
        setDirty(true);
      }
    },
    [refreshSelectionSummary, syncHistoryCounts]
  );

  const handleRestoreSelection = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    undoRef.current.push(engine.getRecords());
    if (restoreSelectedGlyphs(engine.getRecords())) {
      engine.syncRecordsInPlace(configRef.current.mode === 'sculpture');
      refreshSelectionSummary();
      syncHistoryCounts();
      setDirty(true);
      showToast('Selected characters restored.');
    }
  }, [refreshSelectionSummary, showToast, syncHistoryCounts]);

  const handleClearSelection = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (clearSelection(engine.getRecords())) {
      engine.syncRecordsInPlace(configRef.current.mode === 'sculpture');
      setSelection(null);
    }
  }, []);

  const handleResetReconstruction = useCallback(() => {
    const engine = engineRef.current;
    const a = analysisRef.current;
    if (!engine || !a) return;
    undoRef.current.push(engine.getRecords());
    engine.rebuildFromAnalysis(a, configRef.current, false);
    setSelection(null);
    syncHistoryCounts();
    showToast('Reconstruction reset.');
  }, [showToast, syncHistoryCounts]);

  const buildCurrentProjectObject = useCallback((): NumericalProject | null => {
    const engine = engineRef.current;
    if (!engine || !asset) return null;
    const now = Date.now();
    let thumbnailDataUrl: string | undefined;
    try {
      thumbnailDataUrl = engine.renderSnapshot(240, 240, false);
    } catch {
      thumbnailDataUrl = asset.dataUrl;
    }
    return {
      version: PROJECT_SCHEMA_VERSION,
      id: projectId,
      name: projectName.trim() || 'Untitled Study',
      createdAt: now,
      updatedAt: now,
      imageName: asset.name,
      imageDataUrl: asset.dataUrl,
      imageWidth: asset.width,
      imageHeight: asset.height,
      imageTransform: asset.transform,
      reconstruction: config,
      palette,
      fluid,
      lighting,
      camera: engine.getCameraState(),
      quality,
      editedGlyphs: serializeGlyphs(engine.getRecords()),
      thumbnailDataUrl,
    };
  }, [asset, config, fluid, lighting, palette, projectId, projectName, quality]);

  const handleSaveProject = useCallback(async () => {
    const proj = buildCurrentProjectObject();
    if (!proj) return;
    try {
      await ProjectManager.save(proj);
      setDirty(false);
      showToast('Project saved locally.');
    } catch {
      showToast('Could not save project to IndexedDB.');
    }
  }, [buildCurrentProjectObject, showToast]);

  const refreshProjectList = useCallback(async () => {
    try {
      const list = await ProjectManager.list();
      setSavedProjects(list);
    } catch {
      setSavedProjects([]);
    }
  }, []);

  const handleOpenProjectsModal = useCallback(async () => {
    await refreshProjectList();
    setModal('projects');
  }, [refreshProjectList]);

  const handleOpenProject = useCallback(
    async (id: string) => {
      try {
        const proj = await ProjectManager.open(id);
        if (!proj) {
          showToast('Project not found.');
          return;
        }
        setProjectId(proj.id);
        setProjectName(proj.name);
        setConfig(proj.reconstruction);
        setPalette(proj.palette);
        setFluid(proj.fluid);
        setLighting(proj.lighting);
        setQuality(proj.quality);
        engineRef.current?.setPalette(proj.palette);
        engineRef.current?.setFluidConfig(proj.fluid);
        engineRef.current?.setLightingConfig(proj.lighting);
        engineRef.current?.setQuality(proj.quality);
        await analyzeAndBuild(
          {
            name: proj.imageName,
            dataUrl: proj.imageDataUrl,
            width: proj.imageWidth,
            height: proj.imageHeight,
            transform: proj.imageTransform,
          },
          proj.reconstruction,
          false,
          proj.editedGlyphs
        );
        engineRef.current?.applyCameraState(proj.camera);
        setProjectionMode(proj.camera.projection === 'orthographic' ? 'orthographic' : 'perspective');
        setDirty(false);
        setModal('none');
        showToast(`Opened "${proj.name}"`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to open project.');
      }
    },
    [analyzeAndBuild, showToast]
  );

  const handleNewProject = useCallback(async () => {
    const newId = createProjectId();
    setProjectId(newId);
    setProjectName('Untitled Study');
    setConfig(DEFAULT_RECONSTRUCTION_CONFIG);
    setPalette(THEME_PALETTES.obsidian);
    setFluid(DEFAULT_FLUID_CONFIG);
    setLighting(DEFAULT_LIGHTING_CONFIG);
    setBrush(DEFAULT_BRUSH_CONFIG);
    engineRef.current?.setPalette(THEME_PALETTES.obsidian);
    engineRef.current?.setFluidConfig(DEFAULT_FLUID_CONFIG);
    engineRef.current?.setLightingConfig(DEFAULT_LIGHTING_CONFIG);
    engineRef.current?.setBrushConfig(DEFAULT_BRUSH_CONFIG);
    const sample = SAMPLE_PHOTOS[Math.floor(Math.random() * SAMPLE_PHOTOS.length)];
    await handleLoadSample(sample.url, sample.label);
    setDirty(false);
    showToast('Started new project.');
  }, [handleLoadSample, showToast]);

  const handleImportProjectFile = useCallback(
    async (file: File) => {
      try {
        const proj = await ProjectManager.importJson(file);
        await refreshProjectList();
        await handleOpenProject(proj.id);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Invalid project file.');
      }
    },
    [handleOpenProject, refreshProjectList, showToast]
  );

  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    engineRef.current?.setCameraPreset(preset);
  }, []);

  const handleFitArtwork = useCallback(() => {
    engineRef.current?.fitArtwork(false);
    showToast('Fitted artwork to viewport.');
  }, [showToast]);

  const handleResetCamera = useCallback(() => {
    engineRef.current?.resetCamera(false);
  }, []);

  const handleZoomIn = useCallback(() => {
    engineRef.current?.zoomIn();
  }, []);

  const handleZoomOut = useCallback(() => {
    engineRef.current?.zoomOut();
  }, []);

  const handleToggleProjection = useCallback(() => {
    setProjectionMode((prev) => {
      const next: CameraProjectionMode = prev === 'perspective' ? 'orthographic' : 'perspective';
      engineRef.current?.setProjectionMode(next);
      showToast(next === 'orthographic' ? 'Orthographic camera' : 'Perspective camera');
      return next;
    });
  }, [showToast]);

  const handleToggleDiagnostic = useCallback(() => {
    setDiagnosticMode((prev) => {
      const next = !prev;
      engineRef.current?.setDiagnosticMode(next);
      if (next && engineRef.current) {
        setDiagSnapshot(engineRef.current.getDiagnostics());
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!diagnosticMode) return;
    const refresh = () => {
      if (engineRef.current) {
        setDiagSnapshot(engineRef.current.getDiagnostics());
      }
    };
    refresh();
    const timer = window.setInterval(refresh, 400);
    return () => window.clearInterval(timer);
  }, [diagnosticMode, stats.glyphCount, config.mode]);

  const handleToggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      try {
        if (next && document.documentElement.requestFullscreen && !document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else if (!next && document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      } catch {
        // Sandboxed iframe fallback relies on CSS fullscreen expansion
      }
      return next;
    });
  }, []);

  // Keep CSS fullscreen state in sync if user exits native fullscreen with browser UI
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen((prev) => (prev ? false : prev));
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Auto-collapse side panels on narrow screens so viewport stays unobstructed
  useEffect(() => {
    if (window.innerWidth < 960) {
      setLeftOpen(false);
      setRightOpen(false);
    }
  }, []);

  // Resizable panel drag handlers
  const startPanelResize = useCallback(
    (side: 'left' | 'right', e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startW = side === 'left' ? leftWidth : rightWidth;
      const onMove = (ev: MouseEvent) => {
        const dx = ev.clientX - startX;
        const nextW = side === 'left' ? startW + dx : startW - dx;
        if (side === 'left') {
          setLeftWidth(Math.max(200, Math.min(360, nextW)));
        } else {
          setRightWidth(Math.max(220, Math.min(380, nextW)));
        }
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [leftWidth, rightWidth]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveProject();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (isTyping) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (isTyping) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleFluidChange({ playing: !fluid.playing });
      } else if (e.key.toLowerCase() === 'r') {
        handleResetCamera();
      } else if (e.key.toLowerCase() === 'f' && e.shiftKey) {
        e.preventDefault();
        handleToggleFullscreen();
      } else if (e.key.toLowerCase() === 'f') {
        handleFitArtwork();
      } else if (e.key.toLowerCase() === 'p') {
        handleToggleProjection();
      } else if (e.key === '+' || e.key === '=') {
        handleZoomIn();
      } else if (e.key === '-' || e.key === '_') {
        handleZoomOut();
      } else if (e.key.toLowerCase() === 'h') {
        const next = !(leftOpen || rightOpen);
        setLeftOpen(next);
        setRightOpen(next);
      } else if (e.key === 'Escape') {
        if (modal !== 'none') {
          setModal('none');
        } else if (isFullscreen) {
          handleToggleFullscreen();
        } else {
          handleBrushChange({ tool: 'orbit' });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    fluid.playing,
    handleBrushChange,
    handleFitArtwork,
    handleFluidChange,
    handleRedo,
    handleResetCamera,
    handleSaveProject,
    handleToggleFullscreen,
    handleToggleProjection,
    handleUndo,
    handleZoomIn,
    handleZoomOut,
    isFullscreen,
    leftOpen,
    modal,
    rightOpen,
  ]);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#080809] text-[#f2f2f3]">
      {!isFullscreen && (
        <TopBar
          projectName={projectName}
          dirty={dirty}
          canUndo={historyCounts.undo > 0}
          canRedo={historyCounts.redo > 0}
          leftOpen={leftOpen}
          rightOpen={rightOpen}
          onRename={(name) => {
            setProjectName(name);
            setDirty(true);
          }}
          onNew={handleNewProject}
          onOpen={handleOpenProjectsModal}
          onSave={handleSaveProject}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onExport={() => setModal('export')}
          onSettings={() => setModal('settings')}
          onToggleLeft={() => setLeftOpen((o) => !o)}
          onToggleRight={() => setRightOpen((o) => !o)}
        />
      )}

      {/* Main 3-Column Creative Laboratory Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {!isFullscreen && leftOpen && (
          <>
            <LeftPanel
              width={leftWidth}
              imageName={asset?.name || 'Source'}
              previews={previews}
              analysis={analysis}
              activeMap={activeMap}
              config={config}
              analyzing={analyzing}
              onSelectMap={setActiveMap}
              onFileSelected={handleFileSelected}
              onLoadSample={handleLoadSample}
              onOpenImagePrep={() => setModal('prep')}
              onResetImage={handleResetImage}
              onConfigChange={handleConfigChange}
              onReconstruct={() => {
                if (analysisRef.current && engineRef.current) {
                  undoRef.current.push(engineRef.current.getRecords());
                  engineRef.current.rebuildFromAnalysis(analysisRef.current, configRef.current, true);
                  syncHistoryCounts();
                  showToast('Reconstructed & fitted.');
                }
              }}
            />
            <div
              role="separator"
              aria-orientation="vertical"
              onMouseDown={(e) => startPanelResize('left', e)}
              className="w-1 shrink-0 cursor-col-resize hover:bg-white/20 transition-colors bg-transparent"
            />
          </>
        )}

        {/* Dominant Central WebGL Viewport */}
        <main
          className={
            isFullscreen
              ? 'fixed inset-0 z-40 overflow-hidden bg-[#050506]'
              : 'relative flex-1 min-w-0 h-full overflow-hidden bg-[#050506]'
          }
        >
          <div ref={mountRef} className="absolute inset-0 w-full h-full" />

          {/* Floating Viewport Tool Overlay */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between p-2.5 z-10">
            <ViewportToolbar
              brush={brush}
              projectionMode={projectionMode}
              isFullscreen={isFullscreen}
              diagnosticMode={diagnosticMode}
              selectedCount={selection?.count || 0}
              onBrushChange={handleBrushChange}
              onCameraPreset={handleCameraPreset}
              onFitArtwork={handleFitArtwork}
              onResetCamera={handleResetCamera}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
              onToggleProjection={handleToggleProjection}
              onToggleFullscreen={handleToggleFullscreen}
              onToggleDiagnostic={handleToggleDiagnostic}
            />
          </div>

          {diagnosticMode && diagSnapshot && (
            <>
              <div className="pointer-events-none absolute top-14 left-3 z-20 w-[264px] rounded border border-white/25 bg-[#0c0c0e]/95 p-2.5 text-[10px] leading-[1.45] font-mono-num text-[#e6e6ea]">
                <div className="text-[10.5px] font-semibold text-white border-b border-white/15 pb-1 mb-1.5">
                  Diagnostics · {config.mode === 'sculpture' ? 'Sculpture' : 'Relief'}
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
                  <span className="text-[#8e8e98]">Original img</span>
                  <span className="text-right">{asset ? `${asset.width}×${asset.height}` : '—'}</span>
                  <span className="text-[#8e8e98]">Processed img</span>
                  <span className="text-right">{analysis ? `${analysis.width}×${analysis.height}` : '—'}</span>
                  <span className="text-[#8e8e98]">Generated</span>
                  <span className="text-right">{diagSnapshot.totalRecords.toLocaleString()}</span>
                  <span className="text-[#8e8e98]">GPU drawn</span>
                  <span className="text-right">{diagSnapshot.renderedQuads.toLocaleString()} ({diagSnapshot.triangles.toLocaleString()} tri)</span>
                  <span className="text-[#8e8e98]">Buffer cap</span>
                  <span className="text-right">{diagSnapshot.bufferCapacity.toLocaleString()}</span>
                  <span className="text-[#8e8e98]">In frustum</span>
                  <span className="text-right">{diagSnapshot.visibleInFrustum.toLocaleString()}</span>
                  <span className="text-[#8e8e98]">Box3 size</span>
                  <span className="text-right">
                    {diagSnapshot.boundingBox.size.map((v) => v.toFixed(2)).join(' × ')}
                  </span>
                  <span className="text-[#8e8e98]">Y range</span>
                  <span className="text-right">
                    {diagSnapshot.recordYRange[0].toFixed(2)}..{diagSnapshot.recordYRange[1].toFixed(2)}
                  </span>
                  <span className="text-[#8e8e98]">Z range</span>
                  <span className="text-right">
                    {diagSnapshot.recordZRange[0].toFixed(2)}..{diagSnapshot.recordZRange[1].toFixed(2)}
                  </span>
                  <span className="text-[#8e8e98]">Cam pos</span>
                  <span className="text-right">
                    {diagSnapshot.camera.position.map((v) => v.toFixed(1)).join(', ')}
                  </span>
                  <span className="text-[#8e8e98]">Cam target</span>
                  <span className="text-right">
                    {diagSnapshot.camera.target.map((v) => v.toFixed(1)).join(', ')}
                  </span>
                  <span className="text-[#8e8e98]">GL error</span>
                  <span className="text-right">{diagSnapshot.glError}</span>
                </div>
                <div className="mt-1.5 pt-1 border-t border-white/15 text-[9.5px] text-[#a0a0aa]">
                  Y bins (bot→top): {diagSnapshot.yHist.join(' ')}
                </div>
              </div>

              {asset && (
                <div className="pointer-events-none absolute top-14 right-3 z-20 w-[164px] rounded border border-white/25 bg-[#0c0c0e]/95 p-1.5">
                  <div className="text-[9.5px] font-mono-num text-[#c8c8cf] mb-1 flex justify-between">
                    <span>Original</span>
                    <span>{asset.width}×{asset.height}</span>
                  </div>
                  <div className="w-full max-h-[210px] overflow-hidden rounded-sm bg-black flex items-center justify-center">
                    <img
                      src={previews?.original || asset.dataUrl}
                      alt="Diagnostic complete source reference"
                      className="max-w-full max-h-[210px] object-contain"
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {stats.contextLost && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 text-[13px] text-white">
              WebGL rendering context suspended — waiting for GPU recovery…
            </div>
          )}
        </main>

        {!isFullscreen && rightOpen && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              onMouseDown={(e) => startPanelResize('right', e)}
              className="w-1 shrink-0 cursor-col-resize hover:bg-white/20 transition-colors bg-transparent"
            />
            <RightPanel
              width={rightWidth}
              config={config}
              palette={palette}
              fluid={fluid}
              lighting={lighting}
              selection={selection}
              onConfigChange={handleConfigChange}
              onPaletteChange={handlePaletteChange}
              onFluidChange={handleFluidChange}
              onLightingChange={handleLightingChange}
              onPatchSelection={handlePatchSelection}
              onRestoreSelection={handleRestoreSelection}
              onClearSelection={handleClearSelection}
              onResetReconstruction={handleResetReconstruction}
            />
          </>
        )}
      </div>

      {!isFullscreen && (
        <BottomBar
          stats={stats}
          fluid={fluid}
          quality={quality}
          analyzing={analyzing}
          statusMessage={statusMessage}
          onTogglePlay={() => handleFluidChange({ playing: !fluid.playing })}
          onToggleIdle={() => handleFluidChange({ idleEnabled: !fluid.idleEnabled })}
          onToggleFluid={() => handleFluidChange({ enabled: !fluid.enabled })}
          onSpeedChange={(speed) => handleFluidChange({ speed })}
          onQualityChange={handleQualityChange}
        />
      )}

      {/* Dialogs */}
      {modal === 'projects' && (
        <ProjectsDialog
          projects={savedProjects}
          onClose={() => setModal('none')}
          onOpen={handleOpenProject}
          onDuplicate={async (id) => {
            await ProjectManager.duplicate(id);
            await refreshProjectList();
            showToast('Project duplicated.');
          }}
          onDelete={async (id) => {
            await ProjectManager.delete(id);
            await refreshProjectList();
            showToast('Project deleted.');
          }}
          onImportFile={handleImportProjectFile}
        />
      )}

      {modal === 'export' && (
        <ExportDialog
          defaultAspect={analysis?.aspectRatio || 0.75}
          glyphCount={stats.glyphCount}
          onClose={() => setModal('none')}
          onExportPNG={(w, h, transparent) => {
            if (!engineRef.current) return;
            exportArtworkPNG(engineRef.current, {
              width: w,
              height: h,
              transparent,
              filename: projectName,
            });
            showToast(`Exported PNG (${w}×${h})`);
          }}
          onExportSVG={(w, h, transparent) => {
            const engine = engineRef.current;
            if (!engine) return;
            const bounds = engine.getBounds();
            exportArtworkSVG(engine.getRecords(), {
              width: w,
              height: h,
              transparent,
              filename: projectName,
              worldWidth: bounds.worldWidth,
              worldHeight: bounds.worldHeight,
              palette,
            });
            showToast('Exported vector SVG');
          }}
          onExportProject={() => {
            const proj = buildCurrentProjectObject();
            if (!proj) return;
            exportPortableProject(proj);
            showToast('Exported project JSON');
          }}
        />
      )}

      {modal === 'prep' && asset && (
        <ImagePrepDialog
          dataUrl={asset.dataUrl}
          transform={asset.transform}
          onClose={() => setModal('none')}
          onApply={handleApplyTransform}
        />
      )}

      {modal === 'settings' && (
        <SettingsDialog
          isSoftwareGl={stats.isSoftwareGl}
          onClose={() => setModal('none')}
        />
      )}
    </div>
  );
}
