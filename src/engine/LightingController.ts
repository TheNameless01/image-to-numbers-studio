import * as THREE from 'three';
import type { LightingConfig } from '../types/simulation';

const _dir = new THREE.Vector3();

/**
 * Computes normalized key light vector from azimuth/elevation angles
 * and updates shader lighting uniforms without creating GC pressure.
 */
export function updateLightingUniforms(
  uniforms: Record<string, THREE.IUniform>,
  lighting: LightingConfig
): void {
  const az = THREE.MathUtils.degToRad(lighting.keyAzimuth);
  const el = THREE.MathUtils.degToRad(lighting.keyElevation);
  const cosEl = Math.cos(el);

  _dir.set(
    Math.sin(az) * cosEl,
    Math.sin(el),
    Math.cos(az) * cosEl
  ).normalize();

  (uniforms.uKeyLightDir.value as THREE.Vector3).copy(_dir);
  uniforms.uKeyIntensity.value = lighting.keyIntensity;
  uniforms.uAmbientIntensity.value = lighting.ambientIntensity;
  uniforms.uRimIntensity.value = lighting.rimIntensity;
  uniforms.uDepthAttenuation.value = lighting.depthAttenuation;
}
