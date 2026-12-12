import * as THREE from 'three';
import type { BooleanOpType } from '../types/studio';

interface Tri {
  a: THREE.Vector3;
  b: THREE.Vector3;
  c: THREE.Vector3;
}

function geometryToTriangles(geom: THREE.BufferGeometry, matrix?: THREE.Matrix4): Tri[] {
  const nonIndexed = geom.index ? geom.toNonIndexed() : geom;
  const pos = nonIndexed.getAttribute('position');
  const tris: Tri[] = [];
  if (!pos) return tris;
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(pos, i);
    const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
    const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
    if (matrix) {
      a.applyMatrix4(matrix);
      b.applyMatrix4(matrix);
      c.applyMatrix4(matrix);
    }
    tris.push({ a, b, c });
  }
  if (nonIndexed !== geom) nonIndexed.dispose();
  return tris;
}

function isPointInsideBox(p: THREE.Vector3, box: THREE.Box3, eps = 1e-4): boolean {
  return (
    p.x >= box.min.x - eps &&
    p.x <= box.max.x + eps &&
    p.y >= box.min.y - eps &&
    p.y <= box.max.y + eps &&
    p.z >= box.min.z - eps &&
    p.z <= box.max.z + eps
  );
}

/**
 * Lightweight, zero-dependency constructive Boolean geometry combiner for 3D Web Editor
 * supporting 'union', 'subtract', and 'intersect' on closed bounding volumes with clean disposal.
 */
export function computeBooleanGeometry(
  baseGeom: THREE.BufferGeometry,
  cutterGeom: THREE.BufferGeometry,
  operation: BooleanOpType,
  cutterRelativeMatrix?: THREE.Matrix4,
): THREE.BufferGeometry {
  baseGeom.computeBoundingBox();
  cutterGeom.computeBoundingBox();

  const cutterBox = (cutterGeom.boundingBox ?? new THREE.Box3()).clone();
  if (cutterRelativeMatrix) cutterBox.applyMatrix4(cutterRelativeMatrix);
  const baseBox = (baseGeom.boundingBox ?? new THREE.Box3()).clone();

  const baseTris = geometryToTriangles(baseGeom);
  const cutterTris = geometryToTriangles(cutterGeom, cutterRelativeMatrix);

  const kept: Tri[] = [];

  if (operation === 'union') {
    kept.push(...baseTris, ...cutterTris);
  } else if (operation === 'subtract') {
    for (const t of baseTris) {
      const centroid = new THREE.Vector3().add(t.a).add(t.b).add(t.c).multiplyScalar(1 / 3);
      if (!isPointInsideBox(centroid, cutterBox)) {
        kept.push(t);
      }
    }
    for (const t of cutterTris) {
      const centroid = new THREE.Vector3().add(t.a).add(t.b).add(t.c).multiplyScalar(1 / 3);
      if (isPointInsideBox(centroid, baseBox)) {
        // Flip winding so carved cavity faces outward
        kept.push({ a: t.a, b: t.c, c: t.b });
      }
    }
  } else {
    // intersect
    for (const t of baseTris) {
      const centroid = new THREE.Vector3().add(t.a).add(t.b).add(t.c).multiplyScalar(1 / 3);
      if (isPointInsideBox(centroid, cutterBox)) kept.push(t);
    }
    for (const t of cutterTris) {
      const centroid = new THREE.Vector3().add(t.a).add(t.b).add(t.c).multiplyScalar(1 / 3);
      if (isPointInsideBox(centroid, baseBox)) kept.push(t);
    }
  }

  const finalTris = kept.length > 0 ? kept : baseTris;
  const positions = new Float32Array(finalTris.length * 9);
  for (let i = 0; i < finalTris.length; i++) {
    const t = finalTris[i];
    const o = i * 9;
    positions[o] = t.a.x;
    positions[o + 1] = t.a.y;
    positions[o + 2] = t.a.z;
    positions[o + 3] = t.b.x;
    positions[o + 4] = t.b.y;
    positions[o + 5] = t.b.z;
    positions[o + 6] = t.c.x;
    positions[o + 7] = t.c.y;
    positions[o + 8] = t.c.z;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}
