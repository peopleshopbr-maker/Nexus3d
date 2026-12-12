import * as THREE from 'three';
import { ALL_BONES } from '../data/studioPresets';
import { BoneName, MeshSanitizeReport, RigCompatibilityStatus } from '../types/studio';

export interface RawPreprocessPart {
  geo: THREE.BufferGeometry;
  name: string;
  bbox: THREE.Box3;
  centroid: THREE.Vector3;
  boneName?: BoneName;
  sourceMesh?: THREE.Mesh;
}

export interface TopologyRepairStats {
  valid: boolean;
  vertexCount: number;
  triangleCount: number;
  nonFiniteVerticesFixed: number;
  degenerateTrianglesRemoved: number;
  invalidIndicesRemoved: number;
  windingFlipped: number;
  normalsRepaired: number;
  uvsGenerated: number;
}

export interface ScaleOrientationResult {
  scaleFactorApplied: number;
  detectedUnitScale: MeshSanitizeReport['detectedUnitScale'];
  orientationFixed: boolean;
  rawSize: THREE.Vector3;
  originalHeightMeters: number;
}

export interface WeightValidationResult {
  hasUsableWeights: boolean;
  remappedSourceBones: number;
  repairedVertices: number;
}

export interface RigCompatibilityResult {
  rigCompatibility: RigCompatibilityStatus;
  rigWarnings: string[];
}

const BONE_INDEX_MAP: Record<BoneName, number> = ALL_BONES.reduce(
  (acc, b, idx) => {
    acc[b] = idx;
    return acc;
  },
  {} as Record<BoneName, number>,
);

const DEFAULT_JOINT_PIVOTS_LOCAL: Record<BoneName, [number, number, number]> = {
  Hips: [0, 0.96, 0],
  Spine: [0, 1.07, 0],
  Chest: [0, 1.23, 0],
  Neck: [0, 1.47, 0],
  Head: [0, 1.56, 0],
  LeftShoulder: [-0.065, 1.43, -0.01],
  LeftUpperArm: [-0.2, 1.43, -0.01],
  LeftForearm: [-0.51, 1.43, -0.01],
  LeftHand: [-0.77, 1.43, -0.01],
  RightShoulder: [0.065, 1.43, -0.01],
  RightUpperArm: [0.2, 1.43, -0.01],
  RightForearm: [0.51, 1.43, -0.01],
  RightHand: [0.77, 1.43, -0.01],
  LeftThigh: [-0.1, 0.91, 0],
  LeftShin: [-0.1, 0.48, 0],
  LeftFoot: [-0.1, 0.07, 0],
  RightThigh: [0.1, 0.91, 0],
  RightShin: [0.1, 0.48, 0],
  RightFoot: [0.1, 0.07, 0],
};

export function flipTriangleWinding(geo: THREE.BufferGeometry): void {
  const index = geo.getIndex();
  if (index) {
    const arr = index.array as Uint16Array | Uint32Array;
    for (let i = 0; i + 2 < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
  } else {
    const attrs = Object.values(geo.attributes);
    for (const attr of attrs) {
      if (!(attr instanceof THREE.BufferAttribute)) continue;
      const itemSize = attr.itemSize;
      const arr = attr.array as Float32Array;
      for (let i = 0; i + 2 < attr.count; i += 3) {
        for (let k = 0; k < itemSize; k++) {
          const i1 = (i + 1) * itemSize + k;
          const i2 = (i + 2) * itemSize + k;
          const tmp = arr[i1];
          arr[i1] = arr[i2];
          arr[i2] = tmp;
        }
      }
      attr.needsUpdate = true;
    }
  }
}

function compactNonIndexedGeometry(
  geo: THREE.BufferGeometry,
  keptTriangles: number[],
): void {
  const newVertexCount = keptTriangles.length * 3;
  for (const attrName of Object.keys(geo.attributes)) {
    const attr = geo.getAttribute(attrName);
    if (!(attr instanceof THREE.BufferAttribute)) continue;
    const itemSize = attr.itemSize;
    const src = attr.array;
    const TypedArrayCtor = src.constructor as new (len: number) => ArrayLike<number> & { [index: number]: number };
    const dst = new TypedArrayCtor(newVertexCount * itemSize);

    let writeTri = 0;
    for (let t = 0; t < keptTriangles.length; t++) {
      const srcTriBase = keptTriangles[t] * 3;
      const dstTriBase = writeTri * 3;
      for (let v = 0; v < 3; v++) {
        const sBase = (srcTriBase + v) * itemSize;
        const dBase = (dstTriBase + v) * itemSize;
        for (let k = 0; k < itemSize; k++) {
          dst[dBase + k] = src[sBase + k];
        }
      }
      writeTri++;
    }

    const nextAttr = new THREE.BufferAttribute(dst as unknown as THREE.TypedArray, itemSize, attr.normalized);
    geo.setAttribute(attrName, nextAttr);
  }
  geo.morphAttributes = {};
}

function normalizeGeometryAttributes(geo: THREE.BufferGeometry): void {
  const index = geo.getIndex();
  if (index && (index as unknown as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) {
    const count = index.count;
    const flatIdx = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    for (let i = 0; i < count; i++) flatIdx[i] = index.getX(i);
    geo.setIndex(new THREE.BufferAttribute(flatIdx, 1));
  }

  const floatAttrNames = new Set(['position', 'normal', 'uv', 'uv1', 'uv2', 'color', 'tangent']);
  for (const attrName of Object.keys(geo.attributes)) {
    const attr = geo.getAttribute(attrName);
    if (!attr) continue;
    const isInterleaved = Boolean((attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute);

    if (floatAttrNames.has(attrName) || attrName === 'skinWeight') {
      if (!isInterleaved && attr.array instanceof Float32Array && !attr.normalized) continue;
      const itemSize = attr.itemSize;
      const count = attr.count;
      const flat = new Float32Array(count * itemSize);
      for (let i = 0; i < count; i++) {
        const base = i * itemSize;
        flat[base] = attr.getX(i);
        if (itemSize > 1) flat[base + 1] = attr.getY(i);
        if (itemSize > 2) flat[base + 2] = attr.getZ(i);
        if (itemSize > 3) flat[base + 3] = attr.getW(i);
      }
      geo.setAttribute(attrName, new THREE.Float32BufferAttribute(flat, itemSize));
      continue;
    }

    if (attrName === 'skinIndex') {
      if (!isInterleaved && attr.array instanceof Uint16Array) continue;
      const itemSize = attr.itemSize;
      const count = attr.count;
      const flat = new Uint16Array(count * itemSize);
      for (let i = 0; i < count; i++) {
        const base = i * itemSize;
        flat[base] = Math.max(0, Math.round(attr.getX(i)));
        if (itemSize > 1) flat[base + 1] = Math.max(0, Math.round(attr.getY(i)));
        if (itemSize > 2) flat[base + 2] = Math.max(0, Math.round(attr.getZ(i)));
        if (itemSize > 3) flat[base + 3] = Math.max(0, Math.round(attr.getW(i)));
      }
      geo.setAttribute(attrName, new THREE.Uint16BufferAttribute(flat, itemSize));
      continue;
    }

    if (isInterleaved) {
      const itemSize = attr.itemSize;
      const count = attr.count;
      const iba = attr as THREE.InterleavedBufferAttribute;
      const srcArr = iba.data.array;
      const TypedArrayCtor = srcArr.constructor as new (len: number) => THREE.TypedArray;
      const flat = new TypedArrayCtor(count * itemSize);
      const stride = iba.data.stride;
      const offset = iba.offset;
      for (let i = 0; i < count; i++) {
        const srcBase = i * stride + offset;
        const dstBase = i * itemSize;
        for (let k = 0; k < itemSize; k++) {
          flat[dstBase + k] = srcArr[srcBase + k];
        }
      }
      geo.setAttribute(attrName, new THREE.BufferAttribute(flat, itemSize, attr.normalized));
    }
  }
}

/**
 * 1. Verifies & auto-repairs mesh topology (NaN/Infinity coordinates, out-of-bounds indices,
 *    degenerate zero-area triangles) and normal/winding consistency before scaling.
 */
export function sanitizeTopologyAndNormals(
  geo: THREE.BufferGeometry,
  worldMatrix: THREE.Matrix4,
): TopologyRepairStats {
  normalizeGeometryAttributes(geo);
  geo.morphAttributes = {};
  const posAttr = geo.getAttribute('position');
  if (!posAttr || posAttr.count < 3) {
    return {
      valid: false,
      vertexCount: 0,
      triangleCount: 0,
      nonFiniteVerticesFixed: 0,
      degenerateTrianglesRemoved: 0,
      invalidIndicesRemoved: 0,
      windingFlipped: 0,
      normalsRepaired: 0,
      uvsGenerated: 0,
    };
  }

  let nonFiniteVerticesFixed = 0;
  let degenerateTrianglesRemoved = 0;
  let invalidIndicesRemoved = 0;
  let windingFlipped = 0;
  let normalsRepaired = 0;

  // Sanitize non-finite vertex positions prior to transform baking
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  let finiteCount = 0;
  const badIndices: number[] = [];

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      sumX += x;
      sumY += y;
      sumZ += z;
      finiteCount++;
    } else {
      badIndices.push(i);
    }
  }

  if (finiteCount === 0) {
    return {
      valid: false,
      vertexCount: 0,
      triangleCount: 0,
      nonFiniteVerticesFixed: posAttr.count,
      degenerateTrianglesRemoved: 0,
      invalidIndicesRemoved: 0,
      windingFlipped: 0,
      normalsRepaired: 0,
      uvsGenerated: 0,
    };
  }

  if (badIndices.length > 0) {
    const fx = sumX / finiteCount;
    const fy = sumY / finiteCount;
    const fz = sumZ / finiteCount;
    for (const idx of badIndices) {
      posAttr.setXYZ(idx, fx, fy, fz);
    }
    posAttr.needsUpdate = true;
    nonFiniteVerticesFixed += badIndices.length;
  }

  // Bake world transforms directly into vertex buffer
  geo.applyMatrix4(worldMatrix);
  geo.computeBoundingBox();
  const rawDiagSq = geo.boundingBox
    ? geo.boundingBox.min.distanceToSquared(geo.boundingBox.max)
    : 1;
  const areaEpsSq = Math.max(1e-22, rawDiagSq * 1e-14);

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const cross = new THREE.Vector3();

  // Topology audit: strip out-of-bounds indices & degenerate zero-area triangles
  const indexAttr = geo.getIndex();
  let finalTriangleCount = 0;

  if (indexAttr) {
    const arr = indexAttr.array;
    const validTris: number[] = [];
    const totalTris = Math.floor(arr.length / 3);

    for (let t = 0; t < totalTris; t++) {
      const i0 = arr[t * 3];
      const i1 = arr[t * 3 + 1];
      const i2 = arr[t * 3 + 2];

      if (
        i0 < 0 || i0 >= posAttr.count ||
        i1 < 0 || i1 >= posAttr.count ||
        i2 < 0 || i2 >= posAttr.count
      ) {
        invalidIndicesRemoved++;
        continue;
      }

      if (i0 === i1 || i1 === i2 || i2 === i0) {
        degenerateTrianglesRemoved++;
        continue;
      }

      v0.fromBufferAttribute(posAttr, i0);
      v1.fromBufferAttribute(posAttr, i1);
      v2.fromBufferAttribute(posAttr, i2);
      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      cross.crossVectors(e1, e2);

      if (cross.lengthSq() <= areaEpsSq) {
        degenerateTrianglesRemoved++;
        continue;
      }

      validTris.push(i0, i1, i2);
    }

    if (degenerateTrianglesRemoved > 0 || invalidIndicesRemoved > 0) {
      if (validTris.length === 0) {
        return {
          valid: false,
          vertexCount: posAttr.count,
          triangleCount: 0,
          nonFiniteVerticesFixed,
          degenerateTrianglesRemoved,
          invalidIndicesRemoved,
          windingFlipped: 0,
          normalsRepaired: 0,
          uvsGenerated: 0,
        };
      }
      const nextIndexArr =
        posAttr.count >= 65535 ? new Uint32Array(validTris) : new Uint16Array(validTris);
      geo.setIndex(new THREE.BufferAttribute(nextIndexArr, 1));
    }
    finalTriangleCount = Math.floor((geo.getIndex()?.count ?? 0) / 3);
  } else {
    const totalTris = Math.floor(posAttr.count / 3);
    const keptTris: number[] = [];

    for (let t = 0; t < totalTris; t++) {
      const i0 = t * 3;
      const i1 = t * 3 + 1;
      const i2 = t * 3 + 2;
      v0.fromBufferAttribute(posAttr, i0);
      v1.fromBufferAttribute(posAttr, i1);
      v2.fromBufferAttribute(posAttr, i2);
      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      cross.crossVectors(e1, e2);

      if (cross.lengthSq() <= areaEpsSq) {
        degenerateTrianglesRemoved++;
      } else {
        keptTris.push(t);
      }
    }

    if (degenerateTrianglesRemoved > 0) {
      if (keptTris.length === 0) {
        return {
          valid: false,
          vertexCount: posAttr.count,
          triangleCount: 0,
          nonFiniteVerticesFixed,
          degenerateTrianglesRemoved,
          invalidIndicesRemoved,
          windingFlipped: 0,
          normalsRepaired: 0,
          uvsGenerated: 0,
        };
      }
      compactNonIndexedGeometry(geo, keptTris);
    }
    finalTriangleCount = keptTris.length;
  }

  // Winding & Normals audit
  if (worldMatrix.determinant() < 0) {
    flipTriangleWinding(geo);
    geo.computeVertexNormals();
    windingFlipped++;
    normalsRepaired++;
  } else {
    const normAttr = geo.getAttribute('normal');
    let needsRecompute = !normAttr || normAttr.count !== geo.getAttribute('position').count;

    if (!needsRecompute && normAttr) {
      const sampleStep = Math.max(1, Math.floor(normAttr.count / 128));
      for (let i = 0; i < normAttr.count; i += sampleStep) {
        const nx = normAttr.getX(i);
        const ny = normAttr.getY(i);
        const nz = normAttr.getZ(i);
        const lenSq = nx * nx + ny * ny + nz * nz;
        if (!Number.isFinite(lenSq) || lenSq < 1e-6) {
          needsRecompute = true;
          break;
        }
      }
    }

    // Check normal alignment against triangle geometric winding
    if (!needsRecompute && normAttr && finalTriangleCount > 0) {
      const idx = geo.getIndex();
      const updatedPos = geo.getAttribute('position');
      const triSampleStep = Math.max(1, Math.floor(finalTriangleCount / 64));
      let sampled = 0;
      let inverted = 0;
      const nVec = new THREE.Vector3();

      for (let t = 0; t < finalTriangleCount; t += triSampleStep) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        v0.fromBufferAttribute(updatedPos, i0);
        v1.fromBufferAttribute(updatedPos, i1);
        v2.fromBufferAttribute(updatedPos, i2);
        e1.subVectors(v1, v0);
        e2.subVectors(v2, v0);
        cross.crossVectors(e1, e2);
        if (cross.lengthSq() <= areaEpsSq) continue;

        nVec.fromBufferAttribute(normAttr, i0);
        sampled++;
        if (nVec.dot(cross) < 0) inverted++;
      }

      if (sampled >= 6 && inverted / sampled > 0.75) {
        needsRecompute = true;
      }
    }

    if (needsRecompute) {
      geo.computeVertexNormals();
      normalsRepaired++;
    }
  }

  let uvsGenerated = 0;
  const existingUv = geo.getAttribute('uv');
  const currentPos = geo.getAttribute('position');
  if (!existingUv || existingUv.count !== currentPos.count) {
    geo.computeBoundingBox();
    const box = geo.boundingBox ?? new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
    const spanX = Math.max(box.max.x - box.min.x, 1e-4);
    const spanY = Math.max(box.max.y - box.min.y, 1e-4);
    const uvArr = new Float32Array(currentPos.count * 2);
    for (let i = 0; i < currentPos.count; i++) {
      uvArr[i * 2] = (currentPos.getX(i) - box.min.x) / spanX;
      uvArr[i * 2 + 1] = (currentPos.getY(i) - box.min.y) / spanY;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    uvsGenerated = 1;
  }

  return {
    valid: finalTriangleCount > 0,
    vertexCount: currentPos.count,
    triangleCount: finalTriangleCount,
    nonFiniteVerticesFixed,
    degenerateTrianglesRemoved,
    invalidIndicesRemoved,
    windingFlipped,
    normalsRepaired,
    uvsGenerated,
  };
}

/**
 * 2. Detects unit scale anomalies & Z-up orientation, rotates to Y-up if needed,
 *    re-centers root XZ to (0,0), grounds feet at Y=0, and normalizes to targetHeight.
 */
export function detectAndNormalizeScaleAndOrientation(
  parts: RawPreprocessPart[],
  targetHeight: number,
  sourceBoneWorldPositions?: THREE.Vector3[],
  hasZUpSkeletonAxis = false,
): ScaleOrientationResult {
  const rootBox = new THREE.Box3();
  parts.forEach((p) => {
    p.geo.computeBoundingBox();
    if (p.geo.boundingBox) rootBox.union(p.geo.boundingBox);
  });

  const rawSize = new THREE.Vector3();
  rootBox.getSize(rawSize);

  let orientationFixed = false;
  const looksZUpByBounds = rawSize.z > rawSize.y * 1.35 && rawSize.z > rawSize.x * 1.1;

  if (hasZUpSkeletonAxis || looksZUpByBounds) {
    const rotX = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    rootBox.makeEmpty();
    parts.forEach((p) => {
      p.geo.applyMatrix4(rotX);
      p.geo.computeBoundingBox();
      if (p.geo.boundingBox) rootBox.union(p.geo.boundingBox);
    });
    if (sourceBoneWorldPositions) {
      sourceBoneWorldPositions.forEach((v) => v.applyMatrix4(rotX));
    }
    orientationFixed = true;
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  rootBox.getSize(size);
  rootBox.getCenter(center);

  const detectedUnitScale: MeshSanitizeReport['detectedUnitScale'] =
    size.y > 50 ? 'millimeters' : size.y > 5 ? 'centimeters' : size.y < 0.25 ? 'tiny' : 'meters';

  const unitToMeters =
    detectedUnitScale === 'millimeters'
      ? 0.001
      : detectedUnitScale === 'centimeters'
        ? 0.01
        : 1.0;
  const originalHeightMeters = Math.max(
    0.05,
    Math.round(size.y * unitToMeters * 1000) / 1000,
  );

  const scaleFactorApplied = size.y > 1e-4 ? targetHeight / size.y : 1;
  const minY = rootBox.min.y;

  parts.forEach((part) => {
    part.geo.translate(-center.x, -minY, -center.z);
    part.geo.scale(scaleFactorApplied, scaleFactorApplied, scaleFactorApplied);
    part.geo.computeBoundingBox();
    if (part.geo.boundingBox) {
      part.bbox.copy(part.geo.boundingBox);
      part.bbox.getCenter(part.centroid);
    }
  });

  if (sourceBoneWorldPositions) {
    sourceBoneWorldPositions.forEach((v) => {
      v.x = (v.x - center.x) * scaleFactorApplied;
      v.y = (v.y - minY) * scaleFactorApplied;
      v.z = (v.z - center.z) * scaleFactorApplied;
    });
  }

  return {
    scaleFactorApplied,
    detectedUnitScale,
    orientationFixed,
    rawSize,
    originalHeightMeters,
  };
}

export function inferSkeletonBoneName(rawName: string, worldX: number): BoneName | undefined {
  const lower = rawName.toLowerCase().replace(/^mixamorig[:_]?/, '');
  if (/^(ik_|socket_)|(_ik$|pole|twist|corrective)/.test(lower)) {
    return undefined;
  }

  const isLeftByX = worldX < -0.004;
  const isRightByX = worldX > 0.004;
  const hasLeftName =
    /(^|[._\-\s])(l|left|lt)($|[._\-\s0-9])/.test(lower) || lower.includes('left');
  const hasRightName =
    /(^|[._\-\s])(r|right|rt)($|[._\-\s0-9])/.test(lower) || lower.includes('right');

  // Prefer world spatial side so external rigs never cross-wire left/right against -X/+X rig
  const side: 'Left' | 'Right' = isLeftByX
    ? 'Left'
    : isRightByX
      ? 'Right'
      : hasRightName && !hasLeftName
        ? 'Right'
        : 'Left';

  if (lower.includes('head') || lower.includes('jaw') || lower.includes('eye') || lower.includes('ear')) {
    return 'Head';
  }
  if (lower.includes('neck')) return 'Neck';
  if (lower.includes('clavicle') || lower.includes('shoulder') || lower.includes('collar')) {
    return `${side}Shoulder`;
  }
  if (
    lower.includes('upperarm') ||
    lower.includes('upper_arm') ||
    lower.includes('arm_upper') ||
    (lower.includes('arm') && !lower.includes('fore') && !lower.includes('lower'))
  ) {
    return `${side}UpperArm`;
  }
  if (lower.includes('forearm') || lower.includes('lowerarm') || lower.includes('lower_arm') || lower.includes('elbow')) {
    return `${side}Forearm`;
  }
  if (
    lower.includes('hand') ||
    lower.includes('wrist') ||
    lower.includes('thumb') ||
    lower.includes('index') ||
    lower.includes('middle') ||
    lower.includes('ring') ||
    lower.includes('pinky') ||
    lower.includes('finger')
  ) {
    return `${side}Hand`;
  }
  if (
    lower.includes('thigh') ||
    lower.includes('upleg') ||
    lower.includes('leg_upper') ||
    lower.includes('upperleg') ||
    lower.includes('upper_leg')
  ) {
    return `${side}Thigh`;
  }
  if (
    lower.includes('shin') ||
    lower.includes('calf') ||
    lower.includes('knee') ||
    lower.includes('leg_lower') ||
    lower.includes('lowerleg') ||
    lower.includes('lower_leg') ||
    (lower.includes('leg') && !lower.includes('up'))
  ) {
    return `${side}Shin`;
  }
  if (lower.includes('foot') || lower.includes('ankle') || lower.includes('toe') || lower.includes('ball') || lower.includes('heel')) {
    return `${side}Foot`;
  }
  if (
    lower.includes('chest') ||
    lower.includes('rib') ||
    lower.includes('upperchest') ||
    lower.includes('spine_02') ||
    lower.includes('spine_03') ||
    lower.includes('spine_04') ||
    lower.includes('spine_05') ||
    lower.includes('spine1') ||
    lower.includes('spine2') ||
    lower.includes('spine3') ||
    lower.includes('spine.002') ||
    lower.includes('spine.003') ||
    lower.includes('spine.004')
  ) {
    return 'Chest';
  }
  if (lower.includes('spine') || lower.includes('waist') || lower.includes('abdomen') || lower.includes('torso')) {
    return 'Spine';
  }
  if (lower.includes('hip') || lower.includes('pelvis') || lower === 'root') {
    return 'Hips';
  }
  return undefined;
}

function findNearestBoneByPosition(pos: THREE.Vector3, scaleH: number): BoneName {
  let bestBone: BoneName = 'Hips';
  let bestDistSq = Infinity;
  for (const b of ALL_BONES) {
    const ref = DEFAULT_JOINT_PIVOTS_LOCAL[b];
    const dx = pos.x - ref[0] * scaleH;
    const dy = pos.y - ref[1] * scaleH;
    const dz = pos.z - ref[2] * scaleH;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestBone = b;
    }
  }
  return bestBone;
}

/**
 * 3. Validates, remaps & repairs vertex skinning weights on existing SkinnedMeshes
 *    to ensure 100% compatibility with our 19-bone ALL_BONES skeleton.
 *    If weights are missing or corrupted beyond repair, strips attributes so voxel skinning takes over.
 */
export function validateAndRemapSkinWeights(
  part: RawPreprocessPart,
  normalizedBonePositions: THREE.Vector3[] | null,
  scaleH: number,
  totalPartsCount: number,
): WeightValidationResult {
  const geo = part.geo;
  const skinIndexAttr = geo.getAttribute('skinIndex');
  const skinWeightAttr = geo.getAttribute('skinWeight');
  const mesh = part.sourceMesh;
  const isSkinned = Boolean(mesh && (mesh as THREE.SkinnedMesh).isSkinnedMesh);

  if (!isSkinned || !skinIndexAttr || !skinWeightAttr) {
    if (skinIndexAttr) geo.deleteAttribute('skinIndex');
    if (skinWeightAttr) geo.deleteAttribute('skinWeight');
    return { hasUsableWeights: false, remappedSourceBones: 0, repairedVertices: 0 };
  }

  const skinned = mesh as THREE.SkinnedMesh;
  const srcBones = skinned.skeleton?.bones ?? [];
  const vertexCount = geo.getAttribute('position')?.count ?? 0;

  if (vertexCount === 0 || skinIndexAttr.count !== vertexCount || skinWeightAttr.count !== vertexCount) {
    geo.deleteAttribute('skinIndex');
    geo.deleteAttribute('skinWeight');
    return { hasUsableWeights: false, remappedSourceBones: 0, repairedVertices: vertexCount };
  }

  // Build mapping from source bone index -> ALL_BONES target index (0..18)
  const srcToTarget: number[] = [];
  let remappedSourceBones = 0;

  if (srcBones.length > 0) {
    for (let s = 0; s < srcBones.length; s++) {
      const bPos = normalizedBonePositions?.[s] ?? new THREE.Vector3();
      const mappedName =
        inferSkeletonBoneName(srcBones[s].name || '', bPos.x) ??
        findNearestBoneByPosition(bPos, scaleH);
      const targetIdx = BONE_INDEX_MAP[mappedName] ?? 0;
      srcToTarget.push(targetIdx);
      if (s !== targetIdx || srcBones[s].name !== mappedName) {
        remappedSourceBones++;
      }
    }
  }

  const newIndices = new Uint16Array(vertexCount * 4);
  const newWeights = new Float32Array(vertexCount * 4);
  const distinctTargets = new Set<number>();
  let repairedVertices = 0;
  let zeroWeightVertices = 0;

  const merged = new Map<number, number>();

  for (let v = 0; v < vertexCount; v++) {
    merged.clear();
    let rawSum = 0;
    let hadInvalid = false;

    for (let k = 0; k < 4; k++) {
      const rawIdx = Math.round(skinIndexAttr.getComponent(v, k));
      let rawW = skinWeightAttr.getComponent(v, k);

      if (!Number.isFinite(rawW) || rawW < 0) {
        rawW = 0;
        hadInvalid = true;
      }
      if (rawW <= 1e-4) continue;

      let targetIdx: number;
      if (srcToTarget.length > 0) {
        if (rawIdx >= 0 && rawIdx < srcToTarget.length) {
          targetIdx = srcToTarget[rawIdx];
        } else {
          targetIdx = BONE_INDEX_MAP[part.boneName ?? 'Hips'] ?? 0;
          hadInvalid = true;
        }
      } else if (rawIdx >= 0 && rawIdx < ALL_BONES.length) {
        targetIdx = rawIdx;
      } else {
        targetIdx = BONE_INDEX_MAP[part.boneName ?? 'Hips'] ?? 0;
        hadInvalid = true;
      }

      rawSum += rawW;
      merged.set(targetIdx, (merged.get(targetIdx) ?? 0) + rawW);
    }

    const base = v * 4;
    if (merged.size === 0 || rawSum <= 1e-6) {
      zeroWeightVertices++;
      repairedVertices++;
      const fallbackBoneIdx = BONE_INDEX_MAP[part.boneName ?? 'Hips'] ?? 0;
      newIndices[base] = fallbackBoneIdx;
      newWeights[base] = 1;
      distinctTargets.add(fallbackBoneIdx);
      continue;
    }

    if (hadInvalid || Math.abs(rawSum - 1) > 1e-3) {
      repairedVertices++;
    }

    const sorted = Array.from(merged.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const norm = sorted.reduce((acc, [, w]) => acc + w, 0) || 1;

    for (let k = 0; k < 4; k++) {
      if (k < sorted.length) {
        newIndices[base + k] = sorted[k][0];
        newWeights[base + k] = sorted[k][1] / norm;
        distinctTargets.add(sorted[k][0]);
      } else {
        newIndices[base + k] = 0;
        newWeights[base + k] = 0;
      }
    }
  }

  // If weights are heavily broken or monolithic on a single full-body mesh, re-skin cleanly via voxel diffusion
  const tooManyZeros = zeroWeightVertices > vertexCount * 0.2;
  const collapsedSingleMesh = totalPartsCount === 1 && vertexCount > 120 && distinctTargets.size < 2;

  if (tooManyZeros || collapsedSingleMesh) {
    geo.deleteAttribute('skinIndex');
    geo.deleteAttribute('skinWeight');
    return {
      hasUsableWeights: false,
      remappedSourceBones: 0,
      repairedVertices: vertexCount,
    };
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(newIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(newWeights, 4));

  return {
    hasUsableWeights: true,
    remappedSourceBones,
    repairedVertices,
  };
}

/**
 * Final invariant audit on every sub-mesh's skinIndex/skinWeight buffers before binding.
 */
export function auditAndRepairFinalSkinWeights(parts: RawPreprocessPart[]): number {
  let repairedCount = 0;

  for (const part of parts) {
    const geo = part.geo;
    const skinIndex = geo.getAttribute('skinIndex');
    const skinWeight = geo.getAttribute('skinWeight');
    const pos = geo.getAttribute('position');
    if (!pos || !skinIndex || !skinWeight) continue;

    let dirtyIndex = false;
    let dirtyWeight = false;
    const fallbackIdx = BONE_INDEX_MAP[part.boneName ?? 'Hips'] ?? 0;

    for (let v = 0; v < pos.count; v++) {
      let sum = 0;
      let needsFix = false;

      for (let k = 0; k < 4; k++) {
        const idx = skinIndex.getComponent(v, k);
        const w = skinWeight.getComponent(v, k);
        if (!Number.isFinite(idx) || idx < 0 || idx >= ALL_BONES.length) {
          skinIndex.setComponent(v, k, fallbackIdx);
          dirtyIndex = true;
          needsFix = true;
        }
        if (!Number.isFinite(w) || w < 0) {
          skinWeight.setComponent(v, k, 0);
          dirtyWeight = true;
          needsFix = true;
        } else {
          sum += w;
        }
      }

      if (sum <= 1e-6) {
        skinIndex.setComponent(v, 0, fallbackIdx);
        skinWeight.setComponent(v, 0, 1);
        skinWeight.setComponent(v, 1, 0);
        skinWeight.setComponent(v, 2, 0);
        skinWeight.setComponent(v, 3, 0);
        dirtyIndex = true;
        dirtyWeight = true;
        repairedCount++;
      } else if (Math.abs(sum - 1) > 1e-3 || needsFix) {
        for (let k = 0; k < 4; k++) {
          skinWeight.setComponent(v, k, Math.max(0, skinWeight.getComponent(v, k)) / sum);
        }
        dirtyWeight = true;
        repairedCount++;
      }
    }

    if (dirtyIndex) skinIndex.needsUpdate = true;
    if (dirtyWeight) skinWeight.needsUpdate = true;
  }

  return repairedCount;
}

/**
 * 4. Validates rig compatibility before scene instantiation:
 *    - Hips height proportions
 *    - Minimum bone chain lengths for IK stability
 *    - Bilateral arm/leg symmetry
 *    - Complete 19-bone skinning attribute presence
 */
export function validateRigCompatibility(
  parts: RawPreprocessPart[],
  pivots: Partial<Record<BoneName, THREE.Vector3>>,
  hipsRestY: number,
  targetHeight: number,
  hadFixesApplied: boolean,
): RigCompatibilityResult {
  const rigWarnings: string[] = [];
  const scaleH = targetHeight / 1.78;

  if (!Number.isFinite(hipsRestY) || hipsRestY < targetHeight * 0.28 || hipsRestY > targetHeight * 0.72) {
    rigWarnings.push(`Altura de quadril (Hips=${hipsRestY.toFixed(2)}m) fora da proporção humanoide padrão.`);
  }

  const p = (b: BoneName): THREE.Vector3 => {
    if (pivots[b]) return pivots[b]!;
    const d = DEFAULT_JOINT_PIVOTS_LOCAL[b];
    return new THREE.Vector3(d[0] * scaleH, d[1] * scaleH, d[2] * scaleH);
  };

  // Validate minimum IK chain lengths
  const chains: Array<[BoneName, BoneName, string]> = [
    ['LeftUpperArm', 'LeftForearm', 'Braço Esq.'],
    ['LeftForearm', 'LeftHand', 'Antebraço Esq.'],
    ['RightUpperArm', 'RightForearm', 'Braço Dir.'],
    ['RightForearm', 'RightHand', 'Antebraço Dir.'],
    ['LeftThigh', 'LeftShin', 'Coxa Esq.'],
    ['LeftShin', 'LeftFoot', 'Canela Esq.'],
    ['RightThigh', 'RightShin', 'Coxa Dir.'],
    ['RightShin', 'RightFoot', 'Canela Dir.'],
  ];

  const minSegLen = 0.06 * scaleH;
  for (const [a, b, label] of chains) {
    const dist = p(a).distanceTo(p(b));
    if (!Number.isFinite(dist) || dist < minSegLen) {
      rigWarnings.push(`Segmento curto ou colapsado em ${label} (${dist.toFixed(3)}m).`);
    }
  }

  // Bilateral symmetry check
  const leftArmSpan = p('LeftUpperArm').distanceTo(p('LeftHand'));
  const rightArmSpan = p('RightUpperArm').distanceTo(p('RightHand'));
  if (Math.max(leftArmSpan, rightArmSpan) > 0.1) {
    const armDiffRatio = Math.abs(leftArmSpan - rightArmSpan) / Math.max(leftArmSpan, rightArmSpan);
    if (armDiffRatio > 0.45) {
      rigWarnings.push('Assimetria acentuada detectada entre braço esquerdo e direito.');
    }
  }

  const leftLegSpan = p('LeftThigh').distanceTo(p('LeftFoot'));
  const rightLegSpan = p('RightThigh').distanceTo(p('RightFoot'));
  if (Math.max(leftLegSpan, rightLegSpan) > 0.1) {
    const legDiffRatio = Math.abs(leftLegSpan - rightLegSpan) / Math.max(leftLegSpan, rightLegSpan);
    if (legDiffRatio > 0.45) {
      rigWarnings.push('Assimetria acentuada detectada entre perna esquerda e direita.');
    }
  }

  // Skinning coverage check
  const unskinnedCount = parts.filter(
    (part) => !part.geo.getAttribute('skinIndex') || !part.geo.getAttribute('skinWeight'),
  ).length;
  if (unskinnedCount > 0) {
    rigWarnings.push(`${unskinnedCount} sub-malha(s) sem pesos de skinning atribuídos.`);
  }

  const rigCompatibility: RigCompatibilityStatus =
    rigWarnings.length > 0 ? 'warning' : hadFixesApplied ? 'repaired' : 'compatible';

  return { rigCompatibility, rigWarnings };
}
