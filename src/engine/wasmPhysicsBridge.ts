import * as THREE from 'three';
import type { MotionObjectNode } from '../types/studio';

export interface MographDynamicsSettings {
  enabled: boolean;
  gravityY: number;
  floorCollisionY: number;
  restitution: number;
  friction: number;
  cloneRadius: number;
  fieldEnabled: boolean;
  fieldPosition: [number, number, number];
  fieldRadius: number;
  fieldStrength: number;
  damping: number;
}

export const DEFAULT_MOGRAPH_DYNAMICS: MographDynamicsSettings = {
  enabled: false,
  gravityY: -9.81,
  floorCollisionY: 0,
  restitution: 0.45,
  friction: 0.35,
  cloneRadius: 0.22,
  fieldEnabled: true,
  fieldPosition: [0, 0.8, 0],
  fieldRadius: 1.6,
  fieldStrength: 6.5,
  damping: 0.992,
};

export interface PhysicsBodyState {
  id: string;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  mass: number;
  bodyType: 'static' | 'dynamic';
}

export interface PhysicsBakeCache {
  fps: number;
  totalFrames: number;
  frames: Map<number, PhysicsBodyState[]>;
}

export class WasmPhysicsEngine {
  private cloneBodies: PhysicsBodyState[] = [];
  private objectBodies = new Map<string, PhysicsBodyState>();
  private cache: PhysicsBakeCache | null = null;
  private wasdKeys = new Set<string>();

  public setKeyPressed(key: string, pressed: boolean): void {
    const k = key.toLowerCase();
    if (pressed) this.wasdKeys.add(k);
    else this.wasdKeys.delete(k);
  }

  public initCloneBodies(matrices: THREE.Matrix4[], radius = 0.22): void {
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    this.cloneBodies = matrices.map((mat, idx) => {
      mat.decompose(pos, quat, scl);
      return {
        id: `clone_${idx}`,
        px: pos.x,
        py: pos.y,
        pz: pos.z,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: Math.max(0.05, radius * Math.max(scl.x, scl.y, scl.z)),
        mass: 1,
        bodyType: 'dynamic',
      };
    });
  }

  public syncObjectBodies(objects: MotionObjectNode[]): void {
    const activeIds = new Set<string>();
    for (const obj of objects) {
      if (!obj.physics?.enabled) continue;
      activeIds.add(obj.id);
      if (!this.objectBodies.has(obj.id)) {
        const avgScale = (obj.scale[0] + obj.scale[1] + obj.scale[2]) / 3;
        this.objectBodies.set(obj.id, {
          id: obj.id,
          px: obj.position[0],
          py: obj.position[1],
          pz: obj.position[2],
          vx: 0,
          vy: 0,
          vz: 0,
          radius: Math.max(0.15, 0.24 * avgScale),
          mass: Math.max(0.1, obj.physics.mass || 1),
          bodyType: obj.physics.bodyType,
        });
      } else {
        const body = this.objectBodies.get(obj.id)!;
        body.mass = Math.max(0.1, obj.physics.mass || 1);
        body.bodyType = obj.physics.bodyType;
        if (body.bodyType === 'static') {
          body.px = obj.position[0];
          body.py = obj.position[1];
          body.pz = obj.position[2];
          body.vx = 0;
          body.vy = 0;
          body.vz = 0;
        }
      }
    }
    for (const key of Array.from(this.objectBodies.keys())) {
      if (!activeIds.has(key)) this.objectBodies.delete(key);
    }
  }

  public reset(): void {
    this.cloneBodies = [];
    this.objectBodies.clear();
    this.cache = null;
  }

  public getCloneBody(index: number): PhysicsBodyState | undefined {
    return this.cloneBodies[index];
  }

  public getObjectBody(id: string): PhysicsBodyState | undefined {
    return this.objectBodies.get(id);
  }

  public stepClones(dt: number, settings: MographDynamicsSettings): PhysicsBodyState[] {
    const clampedDt = Math.max(0.001, Math.min(0.033, dt));
    const count = this.cloneBodies.length;
    if (count === 0) return [];

    for (let i = 0; i < count; i++) {
      const b = this.cloneBodies[i];
      if (b.bodyType === 'static') continue;

      b.vy += settings.gravityY * clampedDt;

      if (settings.fieldEnabled && settings.fieldRadius > 0.01) {
        const dx = b.px - settings.fieldPosition[0];
        const dy = b.py - settings.fieldPosition[1];
        const dz = b.pz - settings.fieldPosition[2];
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < settings.fieldRadius * settings.fieldRadius && distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const falloff = 1 - dist / settings.fieldRadius;
          const force = (settings.fieldStrength * falloff * clampedDt) / Math.max(0.1, b.mass);
          b.vx += (dx / dist) * force;
          b.vy += (dy / dist) * force;
          b.vz += (dz / dist) * force;
        }
      }

      b.vx *= settings.damping;
      b.vy *= settings.damping;
      b.vz *= settings.damping;

      b.px += b.vx * clampedDt;
      b.py += b.vy * clampedDt;
      b.pz += b.vz * clampedDt;

      const minY = settings.floorCollisionY + b.radius;
      if (b.py < minY) {
        b.py = minY;
        if (b.vy < 0) {
          b.vy = -b.vy * settings.restitution;
          const frictionMul = Math.max(0.05, 1 - settings.friction * 0.2);
          b.vx *= frictionMul;
          b.vz *= frictionMul;
        }
      }
    }

    // Clone-to-clone collision solver (mirrors mograph_physics.rs)
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const a = this.cloneBodies[i];
        const b = this.cloneBodies[j];
        const dx = b.px - a.px;
        const dy = b.py - a.py;
        const dz = b.pz - a.pz;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < minDist * minDist && distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.5;
          a.px -= nx * overlap;
          a.py -= ny * overlap;
          a.pz -= nz * overlap;
          b.px += nx * overlap;
          b.py += ny * overlap;
          b.pz += nz * overlap;

          const relVx = b.vx - a.vx;
          const relVy = b.vy - a.vy;
          const relVz = b.vz - a.vz;
          const sepVel = relVx * nx + relVy * ny + relVz * nz;
          if (sepVel < 0) {
            const impulse = -(1 + settings.restitution) * sepVel * 0.5;
            a.vx -= nx * impulse;
            a.vy -= ny * impulse;
            a.vz -= nz * impulse;
            b.vx += nx * impulse;
            b.vy += ny * impulse;
            b.vz += nz * impulse;
          }
        }
      }
    }

    return this.cloneBodies;
  }

  public stepObjects(dt: number, objects: MotionObjectNode[], floorY = 0): Map<string, [number, number, number]> {
    this.syncObjectBodies(objects);
    const clampedDt = Math.max(0.001, Math.min(0.033, dt));
    const updates = new Map<string, [number, number, number]>();
    const list = Array.from(this.objectBodies.values());

    for (const obj of objects) {
      if (!obj.physics?.enabled) continue;
      const b = this.objectBodies.get(obj.id);
      if (!b || b.bodyType === 'static') continue;

      const grav = obj.physics.gravity ?? -9.81;
      b.vy += grav * clampedDt;

      // WASD Play Control
      if (obj.physics.wasdControl) {
        const accel = 9.0;
        if (this.wasdKeys.has('w') || this.wasdKeys.has('arrowup')) b.vz -= accel * clampedDt;
        if (this.wasdKeys.has('s') || this.wasdKeys.has('arrowdown')) b.vz += accel * clampedDt;
        if (this.wasdKeys.has('a') || this.wasdKeys.has('arrowleft')) b.vx -= accel * clampedDt;
        if (this.wasdKeys.has('d') || this.wasdKeys.has('arrowright')) b.vx += accel * clampedDt;
        if (this.wasdKeys.has(' ')) {
          const minY = floorY + b.radius + 0.02;
          if (b.py <= minY) b.vy = 5.2;
        }
      }

      b.vx *= 0.985;
      b.vz *= 0.985;
      b.px += b.vx * clampedDt;
      b.py += b.vy * clampedDt;
      b.pz += b.vz * clampedDt;

      const minY = floorY + b.radius;
      if (b.py < minY) {
        b.py = minY;
        if (b.vy < 0) {
          b.vy = -b.vy * Math.max(0, Math.min(0.95, obj.physics.restitution));
          const fric = Math.max(0.1, 1 - obj.physics.friction * 0.25);
          b.vx *= fric;
          b.vz *= fric;
        }
      }

      // Collide against static/dynamic bodies
      for (const other of list) {
        if (other.id === b.id) continue;
        const dx = b.px - other.px;
        const dy = b.py - other.py;
        const dz = b.pz - other.pz;
        const minDist = b.radius + other.radius;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < minDist * minDist && dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const ny = dy / d;
          const nz = dz / d;
          const overlap = minDist - d;
          if (other.bodyType === 'static') {
            b.px += nx * overlap;
            b.py += ny * overlap;
            b.pz += nz * overlap;
            const vn = b.vx * nx + b.vy * ny + b.vz * nz;
            if (vn < 0) {
              const j = -(1 + obj.physics.restitution) * vn;
              b.vx += nx * j;
              b.vy += ny * j;
              b.vz += nz * j;
            }
          } else {
            b.px += nx * overlap * 0.5;
            b.py += ny * overlap * 0.5;
            b.pz += nz * overlap * 0.5;
            other.px -= nx * overlap * 0.5;
            other.py -= ny * overlap * 0.5;
            other.pz -= nz * overlap * 0.5;
          }
        }
      }

      updates.set(b.id, [b.px, b.py, b.pz]);
    }
    return updates;
  }

  public bakeCloneSimulation(
    initialMatrices: THREE.Matrix4[],
    settings: MographDynamicsSettings,
    totalFrames: number,
    fps: number,
  ): PhysicsBakeCache {
    this.initCloneBodies(initialMatrices, settings.cloneRadius);
    const frames = new Map<number, PhysicsBodyState[]>();
    const dt = 1 / Math.max(12, fps);
    for (let f = 0; f <= totalFrames; f++) {
      if (f > 0) this.stepClones(dt, settings);
      frames.set(
        f,
        this.cloneBodies.map((b) => ({ ...b })),
      );
    }
    this.cache = { fps, totalFrames, frames };
    return this.cache;
  }

  public getBakedFrame(frame: number): PhysicsBodyState[] | null {
    if (!this.cache) return null;
    const f = Math.max(0, Math.min(this.cache.totalFrames, Math.round(frame)));
    return this.cache.frames.get(f) ?? null;
  }
}

export const sharedPhysicsEngine = new WasmPhysicsEngine();
