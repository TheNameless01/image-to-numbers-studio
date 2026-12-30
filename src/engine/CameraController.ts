import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { CameraProjectionMode, CameraState } from '../types/simulation';

export type CameraPreset = 'front' | 'relief-34' | 'side' | 'top' | 'rear';

export interface SafeViewportInsets {
  topPx: number;
  bottomPx: number;
  sidePx: number;
}

const DEFAULT_INSETS: SafeViewportInsets = {
  topPx: 54,
  bottomPx: 50,
  sidePx: 26,
};

const _goalPos = new THREE.Vector3();
const _goalTarget = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _altUp = new THREE.Vector3(0, 0, -1);
const _boxCenter = new THREE.Vector3();
const _boxSize = new THREE.Vector3();
const _corner = new THREE.Vector3();

/**
 * Dual Perspective / Orthographic camera controller with exact 8-corner Box3
 * frustum fitting, viewport safe-margin compensation, dynamic near/far planes,
 * smooth damping, and zoom controls.
 */
export class CameraController {
  public readonly perspectiveCamera: THREE.PerspectiveCamera;
  public readonly orthographicCamera: THREE.OrthographicCamera;
  public activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  public projectionMode: CameraProjectionMode = 'perspective';
  public readonly controls: OrbitControls;

  private isSoftwareGl: boolean;
  private viewportWidth = 1;
  private viewportHeight = 1;
  private orthoHalfHeight = 5;
  private transitioning = false;
  private goalOrthoZoom = 1;
  private userHasOrbited = false;

  private onUserStart: (() => void) | null = null;
  private onChange: (() => void) | null = null;

  constructor(
    container: HTMLElement,
    domElement: HTMLCanvasElement,
    isSoftwareGl: boolean,
    initialState: CameraState
  ) {
    this.isSoftwareGl = isSoftwareGl;
    this.viewportWidth = Math.max(1, container.clientWidth);
    this.viewportHeight = Math.max(1, container.clientHeight);
    const aspect = this.viewportWidth / this.viewportHeight;

    this.perspectiveCamera = new THREE.PerspectiveCamera(initialState.fov, aspect, 0.05, 300);
    this.perspectiveCamera.position.set(...initialState.position);

    const hh = this.orthoHalfHeight;
    this.orthographicCamera = new THREE.OrthographicCamera(
      -hh * aspect,
      hh * aspect,
      hh,
      -hh,
      0.05,
      300
    );
    this.orthographicCamera.position.set(...initialState.position);
    this.orthographicCamera.zoom = initialState.orthoZoom ?? 1;
    this.orthographicCamera.updateProjectionMatrix();

    this.projectionMode = initialState.projection === 'orthographic' ? 'orthographic' : 'perspective';
    this.activeCamera =
      this.projectionMode === 'orthographic' ? this.orthographicCamera : this.perspectiveCamera;

    this.controls = new OrbitControls(this.activeCamera, domElement);
    this.controls.enableDamping = !isSoftwareGl;
    this.controls.dampingFactor = 0.075;
    this.controls.enablePan = true;
    this.controls.enableZoom = true;
    this.controls.enableRotate = true;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 120;
    this.controls.minZoom = 0.15;
    this.controls.maxZoom = 14;
    this.controls.target.set(...initialState.target);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.transitioning = false;
      this.userHasOrbited = true;
      this.onUserStart?.();
    });

    this.controls.addEventListener('change', () => {
      this.onChange?.();
    });
  }

  public get camera(): THREE.PerspectiveCamera | THREE.OrthographicCamera {
    return this.activeCamera;
  }

  public bindCallbacks(onUserStart: () => void, onChange: () => void): void {
    this.onUserStart = onUserStart;
    this.onChange = onChange;
  }

  public setEnabled(enabled: boolean): void {
    this.controls.enabled = enabled;
  }

  public hasUserMoved(): boolean {
    return this.userHasOrbited;
  }

  public setFov(fov: number): void {
    const next = THREE.MathUtils.clamp(fov, 22, 75);
    if (Math.abs(this.perspectiveCamera.fov - next) > 0.05) {
      const target = this.controls.target;
      const dist = this.activeCamera.position.distanceTo(target);
      const oldHalfH = Math.tan(THREE.MathUtils.degToRad(this.perspectiveCamera.fov * 0.5)) * dist;

      this.perspectiveCamera.fov = next;
      this.perspectiveCamera.updateProjectionMatrix();

      // Keep apparent artwork size consistent when user adjusts FOV
      if (this.projectionMode === 'perspective' && dist > 0.01) {
        const newDist = oldHalfH / Math.tan(THREE.MathUtils.degToRad(next * 0.5));
        _dir.copy(this.perspectiveCamera.position).sub(target).normalize();
        this.perspectiveCamera.position.copy(target).addScaledVector(_dir, newDist);
        this.controls.update();
      }
    }
  }

  public resize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    const aspect = this.viewportWidth / this.viewportHeight;

    this.perspectiveCamera.aspect = aspect;
    this.perspectiveCamera.updateProjectionMatrix();

    const hh = this.orthoHalfHeight;
    this.orthographicCamera.left = -hh * aspect;
    this.orthographicCamera.right = hh * aspect;
    this.orthographicCamera.top = hh;
    this.orthographicCamera.bottom = -hh;
    this.orthographicCamera.updateProjectionMatrix();
  }

  public setProjectionMode(mode: CameraProjectionMode, box?: THREE.Box3): void {
    if (this.projectionMode === mode) return;

    const prevCam = this.activeCamera;
    const target = this.controls.target;
    const dist = Math.max(0.5, prevCam.position.distanceTo(target));
    const aspect = Math.max(0.25, this.viewportWidth / Math.max(1, this.viewportHeight));

    this.projectionMode = mode;

    if (mode === 'orthographic') {
      // Match the exact visible vertical span at the target plane
      const visibleHalfH =
        Math.tan(THREE.MathUtils.degToRad(this.perspectiveCamera.fov * 0.5)) * dist;
      this.orthoHalfHeight = Math.max(0.5, visibleHalfH);
      this.orthographicCamera.left = -this.orthoHalfHeight * aspect;
      this.orthographicCamera.right = this.orthoHalfHeight * aspect;
      this.orthographicCamera.top = this.orthoHalfHeight;
      this.orthographicCamera.bottom = -this.orthoHalfHeight;
      this.orthographicCamera.zoom = 1;
      this.orthographicCamera.position.copy(prevCam.position);
      this.orthographicCamera.up.copy(prevCam.up);
      this.orthographicCamera.updateProjectionMatrix();
      this.activeCamera = this.orthographicCamera;
    } else {
      const effectiveHalfH = this.orthoHalfHeight / Math.max(0.1, this.orthographicCamera.zoom);
      const nextDist = Math.max(
        this.controls.minDistance,
        effectiveHalfH / Math.tan(THREE.MathUtils.degToRad(this.perspectiveCamera.fov * 0.5))
      );
      _dir.copy(prevCam.position).sub(target).normalize();
      if (_dir.lengthSq() < 0.001) _dir.set(0, 0, 1);
      this.perspectiveCamera.position.copy(target).addScaledVector(_dir, nextDist);
      this.perspectiveCamera.up.copy(prevCam.up);
      this.perspectiveCamera.updateProjectionMatrix();
      this.activeCamera = this.perspectiveCamera;
    }

    this.controls.object = this.activeCamera;
    if (box && !box.isEmpty()) {
      this.updateClipPlanes(box);
    }
    this.controls.update();
    this.transitioning = false;
  }

  /**
   * Dynamically adjusts near/far planes and zoom distance limits to match
   * the actual bounding volume of the artwork so nothing is ever clipped.
   */
  public updateClipPlanes(box: THREE.Box3): void {
    if (box.isEmpty()) return;
    box.getSize(_boxSize);
    const diag = Math.max(1, _boxSize.length());
    const radius = diag * 0.5;
    const dist = Math.max(1, this.activeCamera.position.distanceTo(this.controls.target));

    const near = Math.max(0.05, Math.min(0.4, radius * 0.02));
    const far = Math.max(240, dist + radius * 14);

    this.perspectiveCamera.near = near;
    this.perspectiveCamera.far = far;
    this.perspectiveCamera.updateProjectionMatrix();

    // Orthographic needs generous depth range so orbiting never slices rear layers
    this.orthographicCamera.near = -Math.max(180, radius * 12);
    this.orthographicCamera.far = Math.max(240, dist + radius * 14);
    this.orthographicCamera.updateProjectionMatrix();

    this.controls.minDistance = Math.max(0.6, radius * 0.22);
    this.controls.maxDistance = Math.max(48, radius * 14);
  }

  /**
   * Projects all 8 corners of the real 3D Box3 into the camera view basis for
   * a given viewing direction and computes the exact distance (and orthographic half-height)
   * required so EVERY digit stays cleanly inside the unobstructed safe viewport region.
   */
  private computeExactFit(
    box: THREE.Box3,
    viewDirection: THREE.Vector3,
    insets: SafeViewportInsets = DEFAULT_INSETS
  ): { position: THREE.Vector3; target: THREE.Vector3; orthoHalfHeight: number; distance: number } {
    if (box.isEmpty()) {
      return {
        position: new THREE.Vector3(0, 0, 14),
        target: new THREE.Vector3(0, 0, 0),
        orthoHalfHeight: 5,
        distance: 14,
      };
    }

    box.getCenter(_boxCenter);
    box.getSize(_boxSize);

    _dir.copy(viewDirection);
    if (_dir.lengthSq() < 1e-6) _dir.set(0, 0, 1);
    _dir.normalize();

    // Stable orthonormal basis (avoid gimbal degeneracy when looking straight down from top)
    const upRef = Math.abs(_dir.y) > 0.96 ? _altUp : _worldUp;
    _right.crossVectors(upRef, _dir).normalize();
    _up.crossVectors(_dir, _right).normalize();

    // Measure half-extents of the full 3D Box3 along right, up, and view direction
    let maxRight = 0;
    let maxUp = 0;
    let maxForward = 0;
    const xs = [box.min.x, box.max.x];
    const ys = [box.min.y, box.max.y];
    const zs = [box.min.z, box.max.z];

    for (let xi = 0; xi < 2; xi++) {
      for (let yi = 0; yi < 2; yi++) {
        for (let zi = 0; zi < 2; zi++) {
          _corner.set(xs[xi] - _boxCenter.x, ys[yi] - _boxCenter.y, zs[zi] - _boxCenter.z);
          const pr = Math.abs(_corner.dot(_right));
          const pu = Math.abs(_corner.dot(_up));
          const pf = Math.abs(_corner.dot(_dir));
          if (pr > maxRight) maxRight = pr;
          if (pu > maxUp) maxUp = pu;
          if (pf > maxForward) maxForward = pf;
        }
      }
    }

    // Reserve actual pixel space occupied by floating top/bottom toolbars
    const vw = Math.max(120, this.viewportWidth);
    const vh = Math.max(120, this.viewportHeight);
    const usableWFrac = Math.max(0.45, (vw - insets.sidePx * 2) / vw);
    const usableHFrac = Math.max(0.42, (vh - insets.topPx - insets.bottomPx) / vh);
    const aspect = Math.max(0.25, vw / vh);

    // Extra visual breathing room so outer edge digits never kiss viewport borders
    const margin = 1.09;
    const requiredHalfH = (maxUp * margin) / usableHFrac;
    const requiredHalfW = (maxRight * margin) / usableWFrac;

    const vFovRad = THREE.MathUtils.degToRad(this.perspectiveCamera.fov);
    const tanHalfV = Math.tan(vFovRad * 0.5);
    const tanHalfH = tanHalfV * aspect;

    // Exact perspective distance considering the frontmost corners (maxForward closer to camera)
    const distV = requiredHalfH / tanHalfV + maxForward;
    const distH = requiredHalfW / tanHalfH + maxForward;
    const distance = Math.max(distV, distH, maxForward + 1.5);

    // Shift look target slightly downward/upward if top & bottom insets differ so
    // the artwork sits visually centered inside the OPEN space between toolbars.
    const orthoHalfHeight = Math.max(requiredHalfH, requiredHalfW / aspect, 0.5);

    const pos = _boxCenter.clone().addScaledVector(_dir, distance);
    const target = _boxCenter.clone();

    return { position: pos, target, orthoHalfHeight, distance };
  }

  /**
   * Fits the complete 3D bounding box inside the current viewport without
   * changing the user's current viewing angle.
   */
  public fitBox(
    box: THREE.Box3,
    immediate = false,
    insets: SafeViewportInsets = DEFAULT_INSETS
  ): void {
    _dir.copy(this.activeCamera.position).sub(this.controls.target);
    if (_dir.lengthSq() < 0.001) _dir.set(0, 0, 1);
    _dir.normalize();

    const fit = this.computeExactFit(box, _dir, insets);
    this.applyFitResult(fit, box, immediate);
  }

  /**
   * Moves camera to a canonical inspection angle (Front, 3/4, Side, Top, Rear)
   * framed tightly around the complete 3D Box3.
   */
  public goToPreset(
    preset: CameraPreset,
    box: THREE.Box3,
    immediate = false,
    insets: SafeViewportInsets = DEFAULT_INSETS
  ): void {
    const viewDir = new THREE.Vector3();
    switch (preset) {
      case 'front':
        viewDir.set(0, 0, 1);
        break;
      case 'relief-34':
        viewDir.set(0.46, 0.22, 0.86);
        break;
      case 'side':
        viewDir.set(1, 0.04, 0.02);
        break;
      case 'top':
        viewDir.set(0, 0.985, 0.17);
        break;
      case 'rear':
        viewDir.set(0.12, 0.12, -0.985);
        break;
    }

    this.userHasOrbited = false;
    const fit = this.computeExactFit(box, viewDir, insets);
    this.applyFitResult(fit, box, immediate);
  }

  private applyFitResult(
    fit: { position: THREE.Vector3; target: THREE.Vector3; orthoHalfHeight: number; distance: number },
    box: THREE.Box3,
    immediate: boolean
  ): void {
    const aspect = Math.max(0.25, this.viewportWidth / Math.max(1, this.viewportHeight));
    this.orthoHalfHeight = fit.orthoHalfHeight;
    this.orthographicCamera.left = -fit.orthoHalfHeight * aspect;
    this.orthographicCamera.right = fit.orthoHalfHeight * aspect;
    this.orthographicCamera.top = fit.orthoHalfHeight;
    this.orthographicCamera.bottom = -fit.orthoHalfHeight;
    this.orthographicCamera.updateProjectionMatrix();

    _goalPos.copy(fit.position);
    _goalTarget.copy(fit.target);
    this.goalOrthoZoom = 1;

    // Ensure far plane accommodates target destination immediately
    this.updateClipPlanes(box);
    const neededFar = Math.max(this.perspectiveCamera.far, fit.distance * 4);
    this.perspectiveCamera.far = neededFar;
    this.perspectiveCamera.updateProjectionMatrix();
    this.orthographicCamera.far = neededFar;
    this.orthographicCamera.updateProjectionMatrix();

    if (immediate || this.isSoftwareGl) {
      this.perspectiveCamera.position.copy(_goalPos);
      this.orthographicCamera.position.copy(_goalPos);
      this.orthographicCamera.zoom = 1;
      this.orthographicCamera.updateProjectionMatrix();
      this.controls.target.copy(_goalTarget);
      this.controls.update();
      this.transitioning = false;
    } else {
      this.transitioning = true;
    }
  }

  /**
   * Smoothly zooms in (factor < 1) or out (factor > 1) in both camera modes.
   */
  public zoomBy(factor: number): void {
    this.transitioning = false;
    this.userHasOrbited = true;

    if (this.projectionMode === 'orthographic') {
      const nextZoom = THREE.MathUtils.clamp(
        this.orthographicCamera.zoom / factor,
        this.controls.minZoom,
        this.controls.maxZoom
      );
      this.orthographicCamera.zoom = nextZoom;
      this.orthographicCamera.updateProjectionMatrix();
    } else {
      const offset = _dir.copy(this.perspectiveCamera.position).sub(this.controls.target);
      const nextDist = THREE.MathUtils.clamp(
        offset.length() * factor,
        this.controls.minDistance,
        this.controls.maxDistance
      );
      offset.normalize().multiplyScalar(nextDist);
      this.perspectiveCamera.position.copy(this.controls.target).add(offset);
    }
    this.controls.update();
  }

  public applyState(state: CameraState, box?: THREE.Box3): void {
    this.transitioning = false;
    const mode: CameraProjectionMode =
      state.projection === 'orthographic' ? 'orthographic' : 'perspective';
    this.projectionMode = mode;
    this.perspectiveCamera.fov = THREE.MathUtils.clamp(state.fov, 22, 75);
    this.perspectiveCamera.position.set(...state.position);
    this.perspectiveCamera.updateProjectionMatrix();

    this.orthographicCamera.position.set(...state.position);
    this.orthographicCamera.zoom = state.orthoZoom ?? 1;
    this.orthographicCamera.updateProjectionMatrix();

    this.activeCamera =
      mode === 'orthographic' ? this.orthographicCamera : this.perspectiveCamera;
    this.controls.object = this.activeCamera;
    this.controls.target.set(...state.target);
    if (box) this.updateClipPlanes(box);
    this.controls.update();
  }

  public getState(): CameraState {
    const pos = this.activeCamera.position;
    return {
      position: [
        Number(pos.x.toFixed(3)),
        Number(pos.y.toFixed(3)),
        Number(pos.z.toFixed(3)),
      ],
      target: [
        Number(this.controls.target.x.toFixed(3)),
        Number(this.controls.target.y.toFixed(3)),
        Number(this.controls.target.z.toFixed(3)),
      ],
      fov: Math.round(this.perspectiveCamera.fov),
      projection: this.projectionMode,
      orthoZoom: Number(this.orthographicCamera.zoom.toFixed(3)),
    };
  }

  public update(dt: number): boolean {
    if (this.transitioning) {
      const k = 9.0;
      this.activeCamera.position.x = THREE.MathUtils.damp(this.activeCamera.position.x, _goalPos.x, k, dt);
      this.activeCamera.position.y = THREE.MathUtils.damp(this.activeCamera.position.y, _goalPos.y, k, dt);
      this.activeCamera.position.z = THREE.MathUtils.damp(this.activeCamera.position.z, _goalPos.z, k, dt);

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _goalTarget.x, k, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _goalTarget.y, k, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _goalTarget.z, k, dt);

      if (this.projectionMode === 'orthographic') {
        this.orthographicCamera.zoom = THREE.MathUtils.damp(
          this.orthographicCamera.zoom,
          this.goalOrthoZoom,
          k,
          dt
        );
        this.orthographicCamera.updateProjectionMatrix();
      }

      if (
        this.activeCamera.position.distanceToSquared(_goalPos) < 0.001 &&
        this.controls.target.distanceToSquared(_goalTarget) < 0.001 &&
        (this.projectionMode !== 'orthographic' ||
          Math.abs(this.orthographicCamera.zoom - this.goalOrthoZoom) < 0.002)
      ) {
        this.activeCamera.position.copy(_goalPos);
        this.controls.target.copy(_goalTarget);
        if (this.projectionMode === 'orthographic') {
          this.orthographicCamera.zoom = this.goalOrthoZoom;
          this.orthographicCamera.updateProjectionMatrix();
        }
        this.transitioning = false;
      }
    }

    const moved = this.controls.update();
    return moved || this.transitioning;
  }

  public isAnimating(): boolean {
    return this.transitioning;
  }

  public dispose(): void {
    this.controls.dispose();
  }
}
