import * as THREE from 'three';
import type { FluidConfig, FluidImpulse } from '../types/simulation';

export const MAX_FLUID_IMPULSES = 20;

/**
 * Manages a continuous velocity-coupled wake impulse ring buffer that feeds
 * the GPU fluid displacement vertex shader. Every cursor sweep spawns smooth
 * directional impulses that propagate, swirl, damp with viscosity, and
 * gracefully recover to zero so the underlying photograph stays recognizable.
 */
export class FluidSimulation {
  public readonly posArray: THREE.Vector4[];
  public readonly velArray: THREE.Vector4[];
  private impulses: FluidImpulse[];
  private writeIndex = 0;
  private lastPoint = new THREE.Vector3();
  private hasLastPoint = false;
  private lastSpawnTime = 0;
  public totalEnergy = 0;

  constructor() {
    this.posArray = Array.from({ length: MAX_FLUID_IMPULSES }, () => new THREE.Vector4(0, 0, 0, 1));
    this.velArray = Array.from({ length: MAX_FLUID_IMPULSES }, () => new THREE.Vector4(0, 0, 0, 0));
    this.impulses = Array.from({ length: MAX_FLUID_IMPULSES }, () => ({
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      strength: 0,
      age: 1,
    }));
  }

  public addPointerSample(
    x: number,
    y: number,
    z: number,
    nowSec: number,
    config: FluidConfig
  ): void {
    if (!config.enabled) return;

    if (!this.hasLastPoint) {
      this.lastPoint.set(x, y, z);
      this.hasLastPoint = true;
      this.lastSpawnTime = nowSec;
      return;
    }

    const dx = x - this.lastPoint.x;
    const dy = y - this.lastPoint.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const dt = Math.max(0.008, nowSec - this.lastSpawnTime);

    // Emit wake impulse whenever pointer moves enough (even while orbiting!)
    if (dist < 0.045) return;

    const invDist = 1 / dist;
    const speed = Math.min(22, dist / dt);
    const strength = Math.min(1.65, 0.25 + speed * 0.14);

    const slot = this.impulses[this.writeIndex];
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = dx * invDist;
    slot.vy = dy * invDist;
    slot.strength = strength;
    slot.age = 0;

    this.writeIndex = (this.writeIndex + 1) % MAX_FLUID_IMPULSES;
    this.lastPoint.set(x, y, z);
    this.lastSpawnTime = nowSec;
  }

  public resetPointerTrail(): void {
    this.hasLastPoint = false;
  }

  public step(dt: number, config: FluidConfig): void {
    const recovery = Math.max(0.25, config.recoverySpeed);
    // Viscosity slows decay slightly so wakes feel syrupy and continuous
    const ageRate = (0.38 + recovery * 0.44) * (1.28 - config.viscosity * 0.52);
    let energy = 0;

    for (let i = 0; i < MAX_FLUID_IMPULSES; i++) {
      const imp = this.impulses[i];
      if (imp.age >= 1) {
        this.posArray[i].set(0, 0, 0, 1);
        this.velArray[i].set(0, 0, 0, 0);
        continue;
      }

      // Advect impulse center softly along its momentum direction
      const drift = dt * (0.45 + (1 - config.viscosity) * 0.85) * (1 - imp.age);
      imp.x += imp.vx * drift;
      imp.y += imp.vy * drift;
      imp.age = Math.min(1, imp.age + dt * ageRate);

      const rem = 1 - imp.age;
      energy += rem * imp.strength;

      this.posArray[i].set(imp.x, imp.y, imp.z, imp.age);
      this.velArray[i].set(imp.vx, imp.vy, imp.strength, 0);
    }

    this.totalEnergy = Math.min(1, energy / 4);
  }

  public clear(): void {
    for (let i = 0; i < MAX_FLUID_IMPULSES; i++) {
      this.impulses[i].age = 1;
      this.posArray[i].set(0, 0, 0, 1);
      this.velArray[i].set(0, 0, 0, 0);
    }
    this.hasLastPoint = false;
    this.totalEnergy = 0;
  }

  public hasActiveImpulses(): boolean {
    return this.totalEnergy > 0.002;
  }
}
