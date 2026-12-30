import * as THREE from 'three';
import { createGlyphAtlas, type GlyphAtlasResult } from './GlyphAtlas';
import { CharacterRenderer } from './CharacterRenderer';
import { CameraController, type CameraPreset } from './CameraController';
import { FluidSimulation } from '../simulation/FluidSimulation';
import { reconstructNumerals } from './ReconstructionEngine';
import type {
  GlyphRecord,
  QualityLevel,
  ReconstructionConfig,
  ThemePalette,
} from '../types/character';
import type { ImageAnalysisData } from '../types/image';
import type {
  BrushConfig,
  CameraProjectionMode,
  CameraState,
  FluidConfig,
  LightingConfig,
} from '../types/simulation';
import type { EngineStats } from '../types/project';

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _hit = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

export interface EngineCallbacks {
  onStats?: (stats: EngineStats) => void;
  onBrushStroke?: (worldPos: THREE.Vector3, isStart: boolean, isEnd: boolean, shiftKey: boolean) => void;
  onSelectClick?: (worldPos: THREE.Vector3, shiftKey: boolean) => void;
  onContextLost?: (lost: boolean) => void;
}

/**
 * Core WebGL / Three.js orchestrator for Numerical Art Studio.
 * Handles GPU instancing, fluid wake simulation, camera controls,
 * spatial brush/selection raycasting, context recovery, and high-res snapshot exports.
 */
export class NumericalArtEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  public readonly isSoftwareGl: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly cameraController: CameraController;
  private readonly atlas: GlyphAtlasResult;
  private readonly fluid: FluidSimulation;
  private readonly charRenderer: CharacterRenderer;
  private readonly frameGroup: THREE.Group;
  private readonly frameLine: THREE.LineSegments;
  private readonly diagLine: THREE.LineSegments;
  private readonly brushRing: THREE.LineLoop;

  private records: GlyphRecord[] = [];
  private worldWidth = 6.0;
  private worldHeight = 7.6;
  private maxZ = 1.6;
  private boundingBox = new THREE.Box3(
    new THREE.Vector3(-3, -3.8, -0.8),
    new THREE.Vector3(3, 3.8, 0.8)
  );
  private lastPreset: CameraPreset = 'front';
  private diagnosticEnabled = false;

  private palette: ThemePalette;
  private fluidConfig: FluidConfig;
  private lightingConfig: LightingConfig;
  private brushConfig: BrushConfig;
  private quality: QualityLevel;

  private frameId = 0;
  private simTime = 0;
  private lastWallMs = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private lastStatsEmit = 0;
  private currentFps = 0;
  private contextLost = false;
  private disposed = false;
  private isPointerDown = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private renderBusy = false;
  private renderDirty = false;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialPalette: ThemePalette,
    initialFluid: FluidConfig,
    initialLighting: LightingConfig,
    initialBrush: BrushConfig,
    initialCamera: CameraState,
    initialQuality: QualityLevel,
    callbacks: EngineCallbacks = {}
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.palette = initialPalette;
    this.fluidConfig = { ...initialFluid };
    this.lightingConfig = { ...initialLighting };
    this.brushConfig = { ...initialBrush };
    this.quality = initialQuality;

    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // keep pure silver-gelatin grayscale accurate
    this.applyPixelRatio();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(initialPalette.background);

    this.cameraController = new CameraController(
      container,
      this.renderer.domElement,
      this.isSoftwareGl,
      initialCamera
    );

    this.cameraController.bindCallbacks(
      () => {},
      () => {
        if (!this.shouldRunContinuous()) {
          this.requestRender();
        }
      }
    );

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.atlas = createGlyphAtlas(maxAniso);
    this.fluid = new FluidSimulation();
    this.charRenderer = new CharacterRenderer(
      this.atlas,
      this.fluid,
      this.palette,
      this.fluidConfig,
      this.lightingConfig
    );
    this.scene.add(this.charRenderer.mesh);

    // Subtle monochrome bounding frame & ground axis for 3D depth orientation
    this.frameGroup = new THREE.Group();
    this.frameLine = this.createBackdropFrame(6.2, 7.8, 2.0);
    this.frameGroup.add(this.frameLine);
    this.frameGroup.visible = initialLighting.showBackdropFrame;
    this.scene.add(this.frameGroup);

    // High-contrast diagnostic outline around the complete Box3 boundary
    this.diagLine = this.createDiagFrame(6.0, 7.6, 1.6);
    this.diagLine.visible = false;
    this.scene.add(this.diagLine);

    // Clean monochrome brush/selection cursor ring
    this.brushRing = this.createBrushRing();
    this.brushRing.visible = false;
    this.scene.add(this.brushRing);

    (window as unknown as { __NAS_DIAG__?: () => unknown }).__NAS_DIAG__ = () =>
      this.getDiagnostics();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.cameraController.camera);
    }

    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastWallMs = performance.now();
    this.scheduleNextFrame();
  }

  private applyPixelRatio(): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const maxCap = this.quality === 'eco' ? 1.0 : this.quality === 'balanced' ? 1.5 : 2.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxCap));
  }

  private createBackdropFrame(w: number, h: number, d: number): THREE.LineSegments {
    const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, Math.max(0.4, d)));
    const isLight = this.palette.invertMapping;
    const mat = new THREE.LineBasicMaterial({
      color: isLight ? 0x18181b : 0xffffff,
      transparent: true,
      opacity: isLight ? 0.1 : 0.08,
      depthWrite: false,
    });
    const line = new THREE.LineSegments(geo, mat);
    line.renderOrder = 1;
    return line;
  }

  /**
   * Computes the exact world-space THREE.Box3 encompassing every rendered glyph
   * (including rotated half-scale extents and a small fluid breathing allowance).
   */
  private computeArtworkBoundingBox(): THREE.Box3 {
    const box = new THREE.Box3();
    const n = this.records.length;

    if (n === 0) {
      const hw = Math.max(1, this.worldWidth * 0.5);
      const hh = Math.max(1, this.worldHeight * 0.5);
      const hz = Math.max(0.4, this.maxZ);
      box.set(new THREE.Vector3(-hw, -hh, -hz), new THREE.Vector3(hw, hh, hz));
      return box;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < n; i++) {
      const g = this.records[i];
      // Worst-case rotated square quad half-extent = scale * sqrt(2)/2
      const r = Math.max(0.02, g.scale) * 0.72;
      const gx = g.x;
      const gy = g.y;
      const gz = g.z;
      if (gx - r < minX) minX = gx - r;
      if (gx + r > maxX) maxX = gx + r;
      if (gy - r < minY) minY = gy - r;
      if (gy + r > maxY) maxY = gy + r;
      if (gz - 0.12 < minZ) minZ = gz - 0.12;
      if (gz + 0.12 > maxZ) maxZ = gz + 0.12;
    }

    // Small gentle idle-wave pad so breathing motion stays cleanly unclipped
    const wavePad = this.fluidConfig.enabled && this.fluidConfig.idleEnabled
      ? Math.min(0.28, this.fluidConfig.idleAmplitude * 0.25)
      : 0.06;

    box.min.set(minX - wavePad, minY - wavePad, minZ - wavePad);
    box.max.set(maxX + wavePad, maxY + wavePad, maxZ + wavePad);
    return box;
  }

  private createDiagFrame(w: number, h: number, d: number): THREE.LineSegments {
    const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, Math.max(0.2, d)));
    const isLight = this.palette.invertMapping;
    const mat = new THREE.LineBasicMaterial({
      color: isLight ? 0x09090b : 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthTest: false,
      depthWrite: false,
    });
    const line = new THREE.LineSegments(geo, mat);
    line.renderOrder = 20;
    return line;
  }

  private rebuildBackdropFrame(): void {
    this.frameGroup.remove(this.frameLine);
    this.frameLine.geometry.dispose();
    (this.frameLine.material as THREE.Material).dispose();

    this.scene.remove(this.diagLine);
    this.diagLine.geometry.dispose();
    (this.diagLine.material as THREE.Material).dispose();

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    this.boundingBox.getSize(size);
    this.boundingBox.getCenter(center);

    const newFrame = this.createBackdropFrame(
      Math.max(0.6, size.x + 0.16),
      Math.max(0.6, size.y + 0.16),
      Math.max(0.35, size.z + 0.16)
    );
    newFrame.position.copy(center);
    (this as unknown as { frameLine: THREE.LineSegments }).frameLine = newFrame;
    this.frameGroup.add(newFrame);
    this.frameGroup.visible = this.lightingConfig.showBackdropFrame;

    const newDiag = this.createDiagFrame(
      Math.max(0.4, size.x),
      Math.max(0.4, size.y),
      Math.max(0.15, size.z)
    );
    newDiag.position.copy(center);
    newDiag.visible = this.diagnosticEnabled;
    (this as unknown as { diagLine: THREE.LineSegments }).diagLine = newDiag;
    this.scene.add(newDiag);
  }

  private createBrushRing(): THREE.LineLoop {
    const segs = 48;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: this.palette.invertMapping ? 0x09090b : 0xf4f4f5,
      transparent: true,
      opacity: 0.72,
      depthTest: false,
    });
    const ring = new THREE.LineLoop(geo, mat);
    ring.renderOrder = 10;
    return ring;
  }

  public getSortedDigitWeights(): number[] {
    return this.atlas.sortedByDensity;
  }

  public getRecords(): GlyphRecord[] {
    return this.records;
  }

  public getBounds(): { worldWidth: number; worldHeight: number; maxZ: number } {
    return {
      worldWidth: this.worldWidth,
      worldHeight: this.worldHeight,
      maxZ: this.maxZ,
    };
  }

  public rebuildFromAnalysis(
    analysis: ImageAnalysisData,
    config: ReconstructionConfig,
    fitCamera = false
  ): GlyphRecord[] {
    const result = reconstructNumerals(
      analysis,
      config,
      this.atlas.sortedByDensity,
      this.quality
    );
    this.records = result.records;
    this.worldWidth = result.worldWidth;
    this.worldHeight = result.worldHeight;
    this.maxZ = result.maxZ;

    this.charRenderer.syncRecords(
      this.records,
      this.maxZ,
      config.mode === 'sculpture'
    );
    this.boundingBox = this.computeArtworkBoundingBox();
    this.rebuildBackdropFrame();
    this.cameraController.updateClipPlanes(this.boundingBox);

    if (fitCamera) {
      const targetPreset: CameraPreset = config.mode === 'sculpture' ? 'relief-34' : 'front';
      this.lastPreset = targetPreset;
      this.cameraController.goToPreset(targetPreset, this.boundingBox, true);
    }

    this.emitStats(true);
    this.requestRenderIfIdle();
    return this.records;
  }

  public applyRecords(
    records: GlyphRecord[],
    isSculpture: boolean,
    worldWidth?: number,
    worldHeight?: number
  ): void {
    this.records = records;
    if (worldWidth !== undefined) this.worldWidth = worldWidth;
    if (worldHeight !== undefined) this.worldHeight = worldHeight;

    let maxZ = 0.6;
    for (let i = 0; i < records.length; i++) {
      const az = Math.abs(records[i].originZ);
      if (az > maxZ) maxZ = az;
    }
    this.maxZ = maxZ;
    this.charRenderer.syncRecords(records, maxZ, isSculpture);
    this.boundingBox = this.computeArtworkBoundingBox();
    this.rebuildBackdropFrame();
    this.cameraController.updateClipPlanes(this.boundingBox);
    this.emitStats(true);
    this.requestRenderIfIdle();
  }

  public syncRecordsInPlace(isSculpture: boolean): void {
    let maxZ = 0.6;
    for (let i = 0; i < this.records.length; i++) {
      const az = Math.abs(this.records[i].originZ);
      if (az > maxZ) maxZ = az;
    }
    this.maxZ = maxZ;
    this.charRenderer.syncRecords(this.records, maxZ, isSculpture);
    this.boundingBox = this.computeArtworkBoundingBox();
    this.cameraController.updateClipPlanes(this.boundingBox);
    this.emitStats(true);
    this.requestRenderIfIdle();
  }

  public setPalette(palette: ThemePalette): void {
    this.palette = palette;
    this.scene.background = new THREE.Color(palette.background);
    this.charRenderer.updatePalette(palette);
    const frameMat = this.frameLine.material as THREE.LineBasicMaterial;
    frameMat.color.setHex(palette.invertMapping ? 0x18181b : 0xffffff);
    frameMat.opacity = palette.invertMapping ? 0.1 : 0.08;
    const diagMat = this.diagLine.material as THREE.LineBasicMaterial;
    diagMat.color.setHex(palette.invertMapping ? 0x09090b : 0xffffff);
    const ringMat = this.brushRing.material as THREE.LineBasicMaterial;
    ringMat.color.setHex(palette.invertMapping ? 0x09090b : 0xf4f4f5);
    this.requestRenderIfIdle();
  }

  public setFluidConfig(config: FluidConfig): void {
    const wasContinuous = this.shouldRunContinuous();
    this.fluidConfig = { ...config };
    this.charRenderer.updateFluidConfig(this.fluidConfig);
    if (!config.enabled) {
      this.fluid.clear();
    }
    const nowContinuous = this.shouldRunContinuous();
    if (!wasContinuous && nowContinuous) {
      this.lastWallMs = performance.now();
      this.scheduleNextFrame();
    } else if (!nowContinuous) {
      this.requestRender();
    }
  }

  public setLightingConfig(config: LightingConfig): void {
    this.lightingConfig = { ...config };
    this.charRenderer.updateLighting(config);
    this.cameraController.setFov(config.perspectiveFov);
    this.frameGroup.visible = config.showBackdropFrame;
    this.requestRenderIfIdle();
  }

  public setBrushConfig(config: BrushConfig): void {
    this.brushConfig = { ...config };
    const isOrbit = config.tool === 'orbit';
    this.cameraController.setEnabled(isOrbit);
    if (isOrbit || config.tool === 'select') {
      this.brushRing.visible = false;
    } else {
      this.brushRing.scale.setScalar(config.radius);
    }
    this.renderer.domElement.style.cursor = isOrbit
      ? 'grab'
      : config.tool === 'select'
      ? 'crosshair'
      : 'none';
    this.requestRenderIfIdle();
  }

  public setQuality(quality: QualityLevel): void {
    this.quality = quality;
    this.applyPixelRatio();
    this.handleResize();
  }

  public setCameraPreset(preset: CameraPreset, immediate = false): void {
    this.lastPreset = preset;
    this.cameraController.goToPreset(preset, this.boundingBox, immediate);
    this.requestRenderIfIdle();
  }

  public fitArtwork(immediate = false): void {
    this.boundingBox = this.computeArtworkBoundingBox();
    this.cameraController.fitBox(this.boundingBox, immediate);
    this.requestRenderIfIdle();
  }

  public resetCamera(immediate = false): void {
    this.lastPreset = 'front';
    this.boundingBox = this.computeArtworkBoundingBox();
    this.cameraController.goToPreset('front', this.boundingBox, immediate);
    this.requestRenderIfIdle();
  }

  public zoomIn(): void {
    this.cameraController.zoomBy(0.82);
    this.requestRenderIfIdle();
  }

  public zoomOut(): void {
    this.cameraController.zoomBy(1.22);
    this.requestRenderIfIdle();
  }

  public setProjectionMode(mode: CameraProjectionMode): void {
    this.cameraController.setProjectionMode(mode, this.boundingBox);
    this.requestRenderIfIdle();
  }

  public getProjectionMode(): CameraProjectionMode {
    return this.cameraController.projectionMode;
  }

  public getBoundingBoxInfo(): {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
    center: [number, number, number];
  } {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    this.boundingBox.getSize(size);
    this.boundingBox.getCenter(center);
    return {
      min: [this.boundingBox.min.x, this.boundingBox.min.y, this.boundingBox.min.z],
      max: [this.boundingBox.max.x, this.boundingBox.max.y, this.boundingBox.max.z],
      size: [size.x, size.y, size.z],
      center: [center.x, center.y, center.z],
    };
  }

  public setDiagnosticMode(enabled: boolean): void {
    this.diagnosticEnabled = enabled;
    this.diagLine.visible = enabled;
    this.requestRenderIfIdle();
  }

  public getDiagnostics() {
    const bb = this.getBoundingBoxInfo();
    const camState = this.getCameraState();
    const cam = this.cameraController.camera;
    const attrStats = this.charRenderer.getAttributeStats();
    const projVec = new THREE.Vector3();
    let visibleInFrustum = 0;
    const layerCounts: Record<number, number> = {};
    let yMin = Infinity;
    let yMax = -Infinity;
    let xMin = Infinity;
    let xMax = -Infinity;
    let zMin = Infinity;
    let zMax = -Infinity;
    const yHist = new Array(10).fill(0);

    for (let i = 0; i < this.records.length; i++) {
      const g = this.records[i];
      if (g.x < xMin) xMin = g.x;
      if (g.x > xMax) xMax = g.x;
      if (g.y < yMin) yMin = g.y;
      if (g.y > yMax) yMax = g.y;
      if (g.z < zMin) zMin = g.z;
      if (g.z > zMax) zMax = g.z;
      layerCounts[g.layer] = (layerCounts[g.layer] || 0) + 1;
      projVec.set(g.x, g.y, g.z).project(cam);
      if (
        projVec.x >= -1 &&
        projVec.x <= 1 &&
        projVec.y >= -1 &&
        projVec.y <= 1 &&
        projVec.z >= -1 &&
        projVec.z <= 1
      ) {
        visibleInFrustum++;
      }
    }
    const ySpan = Math.max(0.001, yMax - yMin);
    if (this.records.length > 0) {
      for (let i = 0; i < this.records.length; i++) {
        const bin = Math.min(9, Math.max(0, Math.floor(((this.records[i].y - yMin) / ySpan) * 10)));
        yHist[bin]++;
      }
    }

    const gl = this.renderer.getContext();
    const glError = gl.getError();
    const drawInfo = this.renderer.info.render;

    return {
      totalRecords: this.records.length,
      renderedInstances: attrStats.instanceCount,
      bufferCapacity: attrStats.capacity,
      originCount: attrStats.originCount,
      visibleInFrustum,
      layerCounts,
      yHist,
      recordXRange: this.records.length ? [Number(xMin.toFixed(3)), Number(xMax.toFixed(3))] : [0, 0],
      recordYRange: this.records.length ? [Number(yMin.toFixed(3)), Number(yMax.toFixed(3))] : [0, 0],
      recordZRange: this.records.length ? [Number(zMin.toFixed(3)), Number(zMax.toFixed(3))] : [0, 0],
      scaleRange: [Number(attrStats.scaleMin.toFixed(3)), Number(attrStats.scaleMax.toFixed(3))],
      opacityRange: [Number(attrStats.opacityMin.toFixed(3)), Number(attrStats.opacityMax.toFixed(3))],
      brightnessRange: [Number(attrStats.brightnessMin.toFixed(3)), Number(attrStats.brightnessMax.toFixed(3))],
      worldWidth: Number(this.worldWidth.toFixed(3)),
      worldHeight: Number(this.worldHeight.toFixed(3)),
      maxZ: Number(this.maxZ.toFixed(3)),
      boundingBox: bb,
      camera: {
        ...camState,
        near: cam.near,
        far: cam.far,
      },
      viewport: {
        cssW: this.container.clientWidth,
        cssH: this.container.clientHeight,
        canvasW: this.renderer.domElement.width,
        canvasH: this.renderer.domElement.height,
        pixelRatio: this.renderer.getPixelRatio(),
      },
      glError,
      drawCalls: drawInfo.calls,
      triangles: drawInfo.triangles,
      renderedQuads: Math.round(drawInfo.triangles / 2),
      isSoftwareGl: this.isSoftwareGl,
      // Show top-level sample of WebGL geometry draw state
      drawRange: this.charRenderer.geometry.drawRange,
    };
  }

  public getCameraState(): CameraState {
    return this.cameraController.getState();
  }

  public applyCameraState(state: CameraState): void {
    this.cameraController.applyState(state, this.boundingBox);
    this.requestRenderIfIdle();
  }

  /**
   * Renders a clean high-resolution snapshot directly from WebGL (never a UI screenshot)
   * with optional transparent background.
   */
  public renderSnapshot(width: number, height: number, transparent: boolean): string {
    const prevSize = new THREE.Vector2();
    this.renderer.getSize(prevSize);
    const prevPixelRatio = this.renderer.getPixelRatio();
    const prevBg = this.scene.background;
    const prevFrameVis = this.frameGroup.visible;
    const prevBrushVis = this.brushRing.visible;

    try {
      this.frameGroup.visible = false;
      this.brushRing.visible = false;
      if (transparent) {
        this.scene.background = null;
        this.renderer.setClearAlpha(0);
      }

      this.renderer.setPixelRatio(1);
      this.renderer.setSize(width, height, false);
      this.cameraController.resize(width, height);
      this.renderer.render(this.scene, this.cameraController.camera);
      return this.renderer.domElement.toDataURL('image/png');
    } finally {
      this.scene.background = prevBg;
      this.renderer.setClearAlpha(1);
      this.frameGroup.visible = prevFrameVis;
      this.brushRing.visible = prevBrushVis;
      this.renderer.setPixelRatio(prevPixelRatio);
      this.renderer.setSize(prevSize.x, prevSize.y, false);
      this.cameraController.resize(prevSize.x, prevSize.y);
      this.requestRenderIfIdle();
    }
  }

  private getPointerWorldPoint(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.cameraController.camera);
    // Intersect the plane passing through origin aligned to world Z=0 for natural editing & wakes
    const hit = _raycaster.ray.intersectPlane(_plane, _hit);
    return hit ? hit.clone() : null;
  }

  private onPointerMove = (e: PointerEvent): void => {
    const worldPt = this.getPointerWorldPoint(e.clientX, e.clientY);
    if (!worldPt) return;

    // Fluid interaction ALWAYS works even while orbiting the camera!
    if (this.fluidConfig.enabled && this.fluidConfig.playing && this.brushConfig.tool === 'orbit') {
      this.fluid.addPointerSample(worldPt.x, worldPt.y, 0, this.simTime, this.fluidConfig);
      if (!this.shouldRunContinuous()) {
        this.requestRender();
      }
    }

    if (this.brushConfig.tool !== 'orbit' && this.brushConfig.tool !== 'select') {
      this.brushRing.visible = true;
      this.brushRing.position.set(worldPt.x, worldPt.y, 0.2);
      this.brushRing.scale.setScalar(this.brushConfig.radius);
      this.requestRenderIfIdle();

      if (this.isPointerDown) {
        this.callbacks.onBrushStroke?.(worldPt, false, false, e.shiftKey);
      }
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.isPointerDown = true;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;

    if (this.brushConfig.tool === 'orbit') {
      this.renderer.domElement.style.cursor = 'grabbing';
      return;
    }

    const worldPt = this.getPointerWorldPoint(e.clientX, e.clientY);
    if (!worldPt) return;

    if (this.brushConfig.tool === 'select') {
      this.callbacks.onSelectClick?.(worldPt, e.shiftKey);
    } else {
      this.callbacks.onBrushStroke?.(worldPt, true, false, e.shiftKey);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isPointerDown) return;
    this.isPointerDown = false;

    if (this.brushConfig.tool === 'orbit') {
      this.renderer.domElement.style.cursor = 'grab';
      return;
    }

    const worldPt = this.getPointerWorldPoint(e.clientX, e.clientY);
    if (worldPt && this.brushConfig.tool !== 'select') {
      this.callbacks.onBrushStroke?.(worldPt, false, true, e.shiftKey);
    } else {
      const moved = Math.hypot(e.clientX - this.pointerStartX, e.clientY - this.pointerStartY);
      if (moved < 3 && worldPt && this.brushConfig.tool === 'select') {
        // already handled on pointerDown
      }
    }
  };

  private onPointerLeave = (): void => {
    this.fluid.resetPointerTrail();
    this.brushRing.visible = false;
    this.isPointerDown = false;
    this.requestRenderIfIdle();
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost?.(true);
    this.emitStats(true);
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.atlas.texture.needsUpdate = true;
    this.charRenderer.syncRecords(
      this.records,
      this.maxZ,
      this.charRenderer.material.uniforms.uSculptureMode.value > 0.5
    );
    this.callbacks.onContextLost?.(false);
    this.emitStats(true);
    this.requestRenderIfIdle();
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointerleave', this.onPointerLeave);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.cameraController.resize(width, height);
    // Keep the full artwork centered and unclipped when resizing or toggling panels
    if (!this.cameraController.hasUserMoved()) {
      this.cameraController.goToPreset(this.lastPreset, this.boundingBox, true);
    } else {
      this.cameraController.updateClipPlanes(this.boundingBox);
    }
    this.requestRenderIfIdle();
  }

  private shouldRunContinuous(): boolean {
    if (this.contextLost || this.disposed) return false;
    if (this.fluidConfig.enabled && this.fluidConfig.playing && this.fluidConfig.idleEnabled) {
      return true;
    }
    if (this.fluidConfig.enabled && this.fluidConfig.playing && this.fluid.hasActiveImpulses()) {
      return true;
    }
    if (this.cameraController.isAnimating()) return true;
    return false;
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private requestRenderIfIdle(): void {
    if (!this.shouldRunContinuous()) {
      this.requestRender();
    }
  }

  private requestRender(): void {
    if (this.disposed || this.contextLost) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastWallMs) / 1000));
      this.lastWallMs = now;
      this.cameraController.update(dt);
      this.renderer.render(this.scene, this.cameraController.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty || this.shouldRunContinuous()) {
          if (this.shouldRunContinuous()) {
            this.scheduleNextFrame();
          } else {
            this.requestRender();
          }
        }
      };
      if (this.isSoftwareGl) this.afterDraw(done);
      else done();
    });
  }

  private tick(): void {
    if (this.disposed || this.contextLost) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastWallMs) / 1000));
    this.lastWallMs = now;

    if (this.fluidConfig.enabled && this.fluidConfig.playing) {
      this.simTime += dt;
      this.fluid.step(dt, this.fluidConfig);
      this.charRenderer.setTime(this.simTime);
    }

    this.cameraController.update(dt);
    this.renderer.render(this.scene, this.cameraController.camera);

    this.fpsAccum += dt;
    this.fpsFrames++;
    if (now - this.lastStatsEmit > 450) {
      this.currentFps = this.fpsAccum > 0 ? Math.round(this.fpsFrames / this.fpsAccum) : 0;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
      this.lastStatsEmit = now;
      this.emitStats(false);
    }

    if (this.shouldRunContinuous()) {
      this.scheduleNextFrame();
    }
  }

  private emitStats(force: boolean): void {
    if (!this.callbacks.onStats) return;
    let selectedCount = 0;
    for (let i = 0; i < this.records.length; i++) {
      if (this.records[i].selected) selectedCount++;
    }
    this.callbacks.onStats({
      fps: this.currentFps || (force ? 60 : 0),
      glyphCount: this.records.length,
      selectedCount,
      drawCalls: this.renderer.info.render.calls,
      isSoftwareGl: this.isSoftwareGl,
      fluidEnergy: this.fluid.totalEnergy,
      contextLost: this.contextLost,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointerleave', this.onPointerLeave);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.cameraController.dispose();
    this.charRenderer.dispose();
    this.atlas.dispose();
    this.frameLine.geometry.dispose();
    (this.frameLine.material as THREE.Material).dispose();
    this.diagLine.geometry.dispose();
    (this.diagLine.material as THREE.Material).dispose();
    this.brushRing.geometry.dispose();
    (this.brushRing.material as THREE.Material).dispose();
    delete (window as unknown as { __NAS_DIAG__?: unknown }).__NAS_DIAG__;
    this.renderer.dispose();
    if (dom.parentNode) {
      dom.parentNode.removeChild(dom);
    }
  }
}
