import * as THREE from 'three';
import { CHARACTER_VERTEX_SHADER } from '../shaders/character.vert';
import { CHARACTER_FRAGMENT_SHADER } from '../shaders/character.frag';
import type { GlyphRecord, ThemePalette } from '../types/character';
import type { FluidConfig, LightingConfig } from '../types/simulation';
import type { FluidSimulation } from '../simulation/FluidSimulation';
import { updateLightingUniforms } from './LightingController';
import type { GlyphAtlasResult } from './GlyphAtlas';

/**
 * Renders up to tens of thousands of crisp readable numerical characters (0-9)
 * in a SINGLE WebGL draw call using InstancedBufferGeometry and custom GLSL shaders.
 */
export class CharacterRenderer {
  public readonly mesh: THREE.Mesh;
  public readonly geometry: THREE.InstancedBufferGeometry;
  public readonly material: THREE.ShaderMaterial;

  private originArr = new Float32Array(0);
  private scaleArr = new Float32Array(0);
  private rotArr = new Float32Array(0);
  private charArr = new Float32Array(0);
  private brightArr = new Float32Array(0);
  private opacityArr = new Float32Array(0);
  private selectedArr = new Float32Array(0);
  private phaseArr = new Float32Array(0);
  private layerArr = new Float32Array(0);
  private extraArr = new Float32Array(0);

  private capacity = 0;

  constructor(
    atlas: GlyphAtlasResult,
    fluid: FluidSimulation,
    palette: ThemePalette,
    fluidConfig: FluidConfig,
    lighting: LightingConfig
  ) {
    const base = new THREE.PlaneGeometry(1, 1);
    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.index = base.index;
    this.geometry.setAttribute('position', base.getAttribute('position'));
    this.geometry.setAttribute('uv', base.getAttribute('uv'));
    base.dispose();

    this.material = new THREE.ShaderMaterial({
      vertexShader: CHARACTER_VERTEX_SHADER,
      fragmentShader: CHARACTER_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uGlyphAtlas: { value: atlas.texture },
        uTime: { value: 0 },
        uFluidEnabled: { value: fluidConfig.enabled ? 1 : 0 },
        uIdleEnabled: { value: fluidConfig.idleEnabled ? 1 : 0 },
        uFluidStrength: { value: fluidConfig.strength },
        uTurbulence: { value: fluidConfig.turbulence },
        uWaveIntensity: { value: fluidConfig.waveIntensity },
        uFluidRadius: { value: fluidConfig.radius },
        uIdleAmplitude: { value: fluidConfig.idleAmplitude },
        uSpeed: { value: fluidConfig.speed },
        uViscosity: { value: fluidConfig.viscosity },
        uImpulsesPos: { value: fluid.posArray },
        uImpulsesVel: { value: fluid.velArray },
        uMinDigitGray: { value: palette.minDigitGray },
        uMaxDigitGray: { value: palette.maxDigitGray },
        uInvertMapping: { value: palette.invertMapping ? 1 : 0 },
        uKeyLightDir: { value: new THREE.Vector3(0.4, 0.5, 0.75).normalize() },
        uKeyIntensity: { value: lighting.keyIntensity },
        uAmbientIntensity: { value: lighting.ambientIntensity },
        uRimIntensity: { value: lighting.rimIntensity },
        uDepthAttenuation: { value: lighting.depthAttenuation },
        uArtworkMaxZ: { value: 2.0 },
        uSculptureMode: { value: 0.0 },
        uFluidHighlight: { value: 0.85 },
      },
    });

    updateLightingUniforms(this.material.uniforms, lighting);

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false; // dynamic fluid displacement
    this.mesh.renderOrder = 2;

    this.allocate(36000);
    this.geometry.instanceCount = 0;
  }

  private allocate(needed: number): void {
    const cap = Math.max(36000, Math.ceil(needed * 1.25));
    this.capacity = cap;

    this.originArr = new Float32Array(cap * 3);
    this.scaleArr = new Float32Array(cap);
    this.rotArr = new Float32Array(cap);
    this.charArr = new Float32Array(cap);
    this.brightArr = new Float32Array(cap);
    this.opacityArr = new Float32Array(cap);
    this.selectedArr = new Float32Array(cap);
    this.phaseArr = new Float32Array(cap);
    this.layerArr = new Float32Array(cap);
    this.extraArr = new Float32Array(cap * 3);

    this.geometry.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(this.originArr, 3));
    this.geometry.setAttribute('aScale', new THREE.InstancedBufferAttribute(this.scaleArr, 1));
    this.geometry.setAttribute('aRotation', new THREE.InstancedBufferAttribute(this.rotArr, 1));
    this.geometry.setAttribute('aCharIndex', new THREE.InstancedBufferAttribute(this.charArr, 1));
    this.geometry.setAttribute('aBrightness', new THREE.InstancedBufferAttribute(this.brightArr, 1));
    this.geometry.setAttribute('aOpacity', new THREE.InstancedBufferAttribute(this.opacityArr, 1));
    this.geometry.setAttribute('aSelected', new THREE.InstancedBufferAttribute(this.selectedArr, 1));
    this.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(this.phaseArr, 1));
    this.geometry.setAttribute('aLayer', new THREE.InstancedBufferAttribute(this.layerArr, 1));
    this.geometry.setAttribute('aExtraOffset', new THREE.InstancedBufferAttribute(this.extraArr, 3));

    // Three.js 0.188+ caches _maxInstanceCount on InstancedBufferGeometry during first render
    // and only deletes it inside onGeometryDispose() — clear it so resized attributes draw fully.
    delete (this.geometry as unknown as { _maxInstanceCount?: number })._maxInstanceCount;
  }

  private markAttrDirty(attr: THREE.InstancedBufferAttribute, count: number): void {
    attr.clearUpdateRanges();
    if (count > 0) {
      attr.addUpdateRange(0, count * attr.itemSize);
    }
    attr.needsUpdate = true;
  }

  public syncRecords(records: GlyphRecord[], maxZ: number, isSculpture: boolean): void {
    const n = records.length;
    if (n > this.capacity) {
      this.allocate(n);
    }

    for (let i = 0; i < n; i++) {
      const g = records[i];
      const o3 = i * 3;
      this.originArr[o3] = g.originX;
      this.originArr[o3 + 1] = g.originY;
      this.originArr[o3 + 2] = g.originZ;

      this.extraArr[o3] = g.x - g.originX;
      this.extraArr[o3 + 1] = g.y - g.originY;
      this.extraArr[o3 + 2] = g.z - g.originZ;

      this.scaleArr[i] = g.scale;
      this.rotArr[i] = g.rotation;
      this.charArr[i] = g.digit;
      this.brightArr[i] = g.brightness;
      this.opacityArr[i] = g.opacity;
      this.selectedArr[i] = g.selected ? 1 : 0;
      this.phaseArr[i] = g.phase;
      this.layerArr[i] = g.layer;
    }

    this.geometry.instanceCount = n;
    const attrs = this.geometry.attributes;
    this.markAttrDirty(attrs.aOrigin as THREE.InstancedBufferAttribute, n);
    this.markAttrDirty(attrs.aExtraOffset as THREE.InstancedBufferAttribute, n);
    this.markAttrDirty(attrs.aScale as THREE.InstancedBufferAttribute, n);
    this.markAttrDirty(attrs.aRotation as THREE.InstancedBufferAttribute, n);
    this.markAttrDirty(attrs.aCharIndex as THREE.InstancedBufferAttribute, n);
    this.markAttrDirty(attrs.aBrightness as THREE.InstancedBufferAttribute, n);
    this.markAttrDirty(attrs.aOpacity as THREE.InstancedBufferAttribute, n);
    this.markAttrDirty(attrs.aSelected as THREE.InstancedBufferAttribute, n);
    this.markAttrDirty(attrs.aPhase as THREE.InstancedBufferAttribute, n);
    this.markAttrDirty(attrs.aLayer as THREE.InstancedBufferAttribute, n);

    this.material.uniforms.uArtworkMaxZ.value = Math.max(1.0, maxZ);
    this.material.uniforms.uSculptureMode.value = isSculpture ? 1.0 : 0.0;
  }

  public updatePalette(palette: ThemePalette): void {
    this.material.uniforms.uMinDigitGray.value = palette.minDigitGray;
    this.material.uniforms.uMaxDigitGray.value = palette.maxDigitGray;
    this.material.uniforms.uInvertMapping.value = palette.invertMapping ? 1 : 0;
  }

  public updateFluidConfig(config: FluidConfig): void {
    const u = this.material.uniforms;
    u.uFluidEnabled.value = config.enabled ? 1 : 0;
    u.uIdleEnabled.value = config.idleEnabled ? 1 : 0;
    u.uFluidStrength.value = config.strength;
    u.uTurbulence.value = config.turbulence;
    u.uWaveIntensity.value = config.waveIntensity;
    u.uFluidRadius.value = config.radius;
    u.uIdleAmplitude.value = config.idleAmplitude;
    u.uSpeed.value = config.speed;
    u.uViscosity.value = config.viscosity;
  }

  public updateLighting(lighting: LightingConfig): void {
    updateLightingUniforms(this.material.uniforms, lighting);
  }

  public setTime(time: number): void {
    this.material.uniforms.uTime.value = time;
  }

  public getCapacity(): number {
    return this.capacity;
  }

  public getAttributeStats(): {
    instanceCount: number;
    capacity: number;
    originCount: number;
    originMinY: number;
    originMaxY: number;
    originMinX: number;
    originMaxX: number;
    scaleMin: number;
    scaleMax: number;
    opacityMin: number;
    opacityMax: number;
    brightnessMin: number;
    brightnessMax: number;
  } {
    const n = this.geometry.instanceCount;
    const aOrigin = this.geometry.attributes.aOrigin as THREE.InstancedBufferAttribute | undefined;
    let originMinY = Infinity;
    let originMaxY = -Infinity;
    let originMinX = Infinity;
    let originMaxX = -Infinity;
    let scaleMin = Infinity;
    let scaleMax = -Infinity;
    let opacityMin = Infinity;
    let opacityMax = -Infinity;
    let brightnessMin = Infinity;
    let brightnessMax = -Infinity;
    for (let i = 0; i < n; i++) {
      const ox = this.originArr[i * 3] + this.extraArr[i * 3];
      const oy = this.originArr[i * 3 + 1] + this.extraArr[i * 3 + 1];
      if (ox < originMinX) originMinX = ox;
      if (ox > originMaxX) originMaxX = ox;
      if (oy < originMinY) originMinY = oy;
      if (oy > originMaxY) originMaxY = oy;
      if (this.scaleArr[i] < scaleMin) scaleMin = this.scaleArr[i];
      if (this.scaleArr[i] > scaleMax) scaleMax = this.scaleArr[i];
      if (this.opacityArr[i] < opacityMin) opacityMin = this.opacityArr[i];
      if (this.opacityArr[i] > opacityMax) opacityMax = this.opacityArr[i];
      if (this.brightArr[i] < brightnessMin) brightnessMin = this.brightArr[i];
      if (this.brightArr[i] > brightnessMax) brightnessMax = this.brightArr[i];
    }
    return {
      instanceCount: n,
      capacity: this.capacity,
      originCount: aOrigin ? aOrigin.count : 0,
      originMinY: n ? originMinY : 0,
      originMaxY: n ? originMaxY : 0,
      originMinX: n ? originMinX : 0,
      originMaxX: n ? originMaxX : 0,
      scaleMin: n ? scaleMin : 0,
      scaleMax: n ? scaleMax : 0,
      opacityMin: n ? opacityMin : 0,
      opacityMax: n ? opacityMax : 0,
      brightnessMin: n ? brightnessMin : 0,
      brightnessMax: n ? brightnessMax : 0,
    };
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
