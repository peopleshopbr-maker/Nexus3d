/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';

export type PrimitiveKind = 'cube' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'plane' | 'monkey';

export interface VertexCluster {
  id: number;
  position: [number, number, number];
  indices: number[];
}

export function createPrimitiveGeometry(kind: PrimitiveKind): THREE.BufferGeometry {
  switch (kind) {
    case 'sphere':
      return new THREE.SphereGeometry(0.75, 16, 12);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.55, 0.55, 1.4, 16);
    case 'cone':
      return new THREE.ConeGeometry(0.7, 1.4, 16);
    case 'torus':
      return new THREE.TorusGeometry(0.65, 0.24, 12, 24);
    case 'plane':
      return new THREE.PlaneGeometry(2, 2, 2, 2);
    case 'monkey':
      // Stylized low-poly organic polyhedron (Icosahedron detail=1)
      return new THREE.IcosahedronGeometry(0.75, 1);
    case 'cube':
    default:
      return new THREE.BoxGeometry(1.2, 1.2, 1.2, 1, 1, 1);
  }
}

export function extractVertexClusters(geometry: THREE.BufferGeometry): VertexCluster[] {
  const posAttr = geometry.getAttribute('position');
  if (!posAttr) return [];

  const map = new Map<string, { position: [number, number, number]; indices: number[] }>();
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const key = `${x.toFixed(4)}_${y.toFixed(4)}_${z.toFixed(4)}`;
    const existing = map.get(key);
    if (existing) {
      existing.indices.push(i);
    } else {
      map.set(key, { position: [x, y, z], indices: [i] });
    }
  }

  let id = 0;
  const clusters: VertexCluster[] = [];
  map.forEach(val => {
    clusters.push({ id: id++, position: val.position, indices: val.indices });
  });
  return clusters;
}

export function updateClusterPosition(
  geometry: THREE.BufferGeometry,
  indices: number[],
  nextLocalPos: [number, number, number]
): number[] {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  if (!posAttr) return [];

  for (const idx of indices) {
    posAttr.setXYZ(idx, nextLocalPos[0], nextLocalPos[1], nextLocalPos[2]);
  }
  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return Array.from(posAttr.array as Float32Array);
}

export function applyFlatPositions(geometry: THREE.BufferGeometry, flat: number[]): void {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  if (!posAttr || posAttr.array.length !== flat.length) return;
  for (let i = 0; i < flat.length; i++) {
    (posAttr.array as Float32Array)[i] = flat[i];
  }
  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

export function countGeometryStats(geometry: THREE.BufferGeometry): { vertices: number; faces: number } {
  const pos = geometry.getAttribute('position');
  const idx = geometry.getIndex();
  const vertices = pos ? pos.count : 0;
  const faces = idx ? Math.floor(idx.count / 3) : Math.floor(vertices / 3);
  return { vertices, faces };
}
