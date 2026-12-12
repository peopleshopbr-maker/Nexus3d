import * as THREE from 'three';
import { ALL_BONES, PRIMARY_BONE_COUNT } from '../data/studioPresets';
import { BoneName, MeshSanitizeReport, PoseData } from '../types/studio';
import { RiggedMannequin } from './mannequinBuilder';
import {
  auditAndRepairFinalSkinWeights,
  detectAndNormalizeScaleAndOrientation,
  inferSkeletonBoneName,
  RawPreprocessPart,
  sanitizeTopologyAndNormals,
  validateAndRemapSkinWeights,
  validateRigCompatibility,
} from './characterPreprocessor';
import {
  disposeObject3DResources,
  getSharedThreeLoaders,
  importExternalAnimationClips,
} from './al3dExternalAdapter';
import { validateBvhContent } from '../services/motionGenClient';

export type ModelSourceFormat = 'glb' | 'gltf' | 'fbx' | 'obj';

interface LoadedGlbPart {
  geometry: THREE.BufferGeometry;
  boneName?: BoneName;
  isJoint?: boolean;
}

export interface CachedGlbEntry {
  parts: LoadedGlbPart[];
  jointPivots: Partial<Record<BoneName, THREE.Vector3>>;
  hipsRestY: number;
  report: MeshSanitizeReport;
}

const MODEL_CACHE = new Map<string, Promise<CachedGlbEntry>>();

interface BoneSegmentDef {
  boneIndex: number;
  bone: BoneName;
  a: [number, number, number];
  b: [number, number, number];
  sigma: number;
  region: 'torso' | 'armL' | 'armR' | 'legL' | 'legR' | 'head';
}

const BONE_INDEX_MAP: Record<BoneName, number> = ALL_BONES.reduce(
  (acc, b, idx) => {
    acc[b] = idx;
    return acc;
  },
  {} as Record<BoneName, number>,
);

const BONE_PARENT_MAP: Partial<Record<BoneName, BoneName>> = {
  Spine: 'Hips',
  Chest: 'Spine',
  Neck: 'Chest',
  Head: 'Neck',
  LeftShoulder: 'Chest',
  LeftUpperArm: 'LeftShoulder',
  LeftForearm: 'LeftUpperArm',
  LeftHand: 'LeftForearm',
  RightShoulder: 'Chest',
  RightUpperArm: 'RightShoulder',
  RightForearm: 'RightUpperArm',
  RightHand: 'RightForearm',
  LeftThigh: 'Hips',
  LeftShin: 'LeftThigh',
  LeftFoot: 'LeftShin',
  RightThigh: 'Hips',
  RightShin: 'RightThigh',
  RightFoot: 'RightShin',
};

const DEFAULT_JOINT_PIVOTS: Record<BoneName, [number, number, number]> = {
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

function getBoneRegion(bone: BoneName): BoneSegmentDef['region'] {
  if (bone === 'Neck' || bone === 'Head') return 'head';
  if (bone.startsWith('LeftShoulder') || bone.startsWith('LeftUpperArm') || bone.startsWith('LeftForearm') || bone.startsWith('LeftHand')) {
    return 'armL';
  }
  if (bone.startsWith('RightShoulder') || bone.startsWith('RightUpperArm') || bone.startsWith('RightForearm') || bone.startsWith('RightHand')) {
    return 'armR';
  }
  if (bone.startsWith('LeftThigh') || bone.startsWith('LeftShin') || bone.startsWith('LeftFoot')) {
    return 'legL';
  }
  if (bone.startsWith('RightThigh') || bone.startsWith('RightShin') || bone.startsWith('RightFoot')) {
    return 'legR';
  }
  return 'torso';
}

function buildDynamicSkinSegments(
  pivots: Partial<Record<BoneName, THREE.Vector3>>,
  scaleH: number,
): BoneSegmentDef[] {
  const p = (b: BoneName): [number, number, number] => {
    const v = pivots[b];
    if (v) return [v.x, v.y, v.z];
    const d = DEFAULT_JOINT_PIVOTS[b];
    return [d[0] * scaleH, d[1] * scaleH, d[2] * scaleH];
  };

  const handOffset = 0.16 * scaleH;
  const footFwd = 0.14 * scaleH;
  const headTop = 0.22 * scaleH;

  const definitions: Array<{ bone: BoneName; a: [number, number, number]; b: [number, number, number]; sigma: number }> = [
    { bone: 'Hips', a: [p('Hips')[0], p('Hips')[1] - 0.08 * scaleH, p('Hips')[2]], b: p('Spine'), sigma: 0.14 * scaleH },
    { bone: 'Spine', a: p('Spine'), b: p('Chest'), sigma: 0.13 * scaleH },
    { bone: 'Chest', a: p('Chest'), b: p('Neck'), sigma: 0.14 * scaleH },
    { bone: 'Neck', a: p('Neck'), b: p('Head'), sigma: 0.08 * scaleH },
    { bone: 'Head', a: p('Head'), b: [p('Head')[0], p('Head')[1] + headTop, p('Head')[2]], sigma: 0.12 * scaleH },

    { bone: 'LeftShoulder', a: p('LeftShoulder'), b: p('LeftUpperArm'), sigma: 0.095 * scaleH },
    { bone: 'LeftUpperArm', a: p('LeftUpperArm'), b: p('LeftForearm'), sigma: 0.09 * scaleH },
    { bone: 'LeftForearm', a: p('LeftForearm'), b: p('LeftHand'), sigma: 0.082 * scaleH },
    { bone: 'LeftHand', a: p('LeftHand'), b: [p('LeftHand')[0] - handOffset, p('LeftHand')[1], p('LeftHand')[2]], sigma: 0.09 * scaleH },

    { bone: 'RightShoulder', a: p('RightShoulder'), b: p('RightUpperArm'), sigma: 0.095 * scaleH },
    { bone: 'RightUpperArm', a: p('RightUpperArm'), b: p('RightForearm'), sigma: 0.09 * scaleH },
    { bone: 'RightForearm', a: p('RightForearm'), b: p('RightHand'), sigma: 0.082 * scaleH },
    { bone: 'RightHand', a: p('RightHand'), b: [p('RightHand')[0] + handOffset, p('RightHand')[1], p('RightHand')[2]], sigma: 0.09 * scaleH },

    { bone: 'LeftThigh', a: p('LeftThigh'), b: p('LeftShin'), sigma: 0.11 * scaleH },
    { bone: 'LeftShin', a: p('LeftShin'), b: p('LeftFoot'), sigma: 0.09 * scaleH },
    { bone: 'LeftFoot', a: [p('LeftFoot')[0], p('LeftFoot')[1], p('LeftFoot')[2] - 0.04 * scaleH], b: [p('LeftFoot')[0], Math.max(0.01, p('LeftFoot')[1] - 0.05 * scaleH), p('LeftFoot')[2] + footFwd], sigma: 0.09 * scaleH },

    { bone: 'RightThigh', a: p('RightThigh'), b: p('RightShin'), sigma: 0.11 * scaleH },
    { bone: 'RightShin', a: p('RightShin'), b: p('RightFoot'), sigma: 0.09 * scaleH },
    { bone: 'RightFoot', a: [p('RightFoot')[0], p('RightFoot')[1], p('RightFoot')[2] - 0.04 * scaleH], b: [p('RightFoot')[0], Math.max(0.01, p('RightFoot')[1] - 0.05 * scaleH), p('RightFoot')[2] + footFwd], sigma: 0.09 * scaleH },
  ];

  return definitions.map((d) => ({
    boneIndex: BONE_INDEX_MAP[d.bone],
    bone: d.bone,
    a: d.a,
    b: d.b,
    sigma: Math.max(0.04, d.sigma),
    region: getBoneRegion(d.bone),
  }));
}

function distSqToSegment(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  const t = abLenSq > 1e-6 ? Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / abLenSq)) : 0;
  const cx = ax + abx * t - px;
  const cy = ay + aby * t - py;
  const cz = az + abz * t - pz;
  return cx * cx + cy * cy + cz * cz;
}

function inferBoneFromNodeName(name: string, centerX: number): BoneName | undefined {
  const lower = name.toLowerCase();
  const isNegX = centerX < 0;

  if (
    lower.includes('head') ||
    lower.includes('ear') ||
    lower.includes('eye') ||
    lower.includes('eyelid') ||
    lower.includes('nose')
  ) {
    return 'Head';
  }
  if (lower.includes('neck')) return 'Neck';
  if (lower.includes('chest') || lower.includes('ribcage')) return 'Chest';
  if (lower.includes('belly') || lower.includes('spine') || lower.includes('abdomen')) return 'Spine';
  if (lower.includes('hip') || lower.includes('pelvis') || lower === 'labactions') return 'Hips';

  if (lower.includes('shoulder') || lower.includes('clavicle')) {
    return isNegX ? 'LeftShoulder' : 'RightShoulder';
  }
  if (lower.includes('arm_upper') || lower.includes('upperarm')) {
    return isNegX ? 'LeftUpperArm' : 'RightUpperArm';
  }
  if (lower.includes('arm_lower') || lower.includes('forearm') || lower.includes('lowerarm')) {
    return isNegX ? 'LeftForearm' : 'RightForearm';
  }
  if (lower.includes('hand') || lower.includes('finger') || lower.includes('thumb')) {
    return isNegX ? 'LeftHand' : 'RightHand';
  }
  if (lower.includes('leg_upper') || lower.includes('thigh')) {
    return isNegX ? 'LeftThigh' : 'RightThigh';
  }
  if (lower.includes('leg_lower') || lower.includes('shin') || lower.includes('calf')) {
    return isNegX ? 'LeftShin' : 'RightShin';
  }
  if (lower.includes('foot') || lower.includes('toe') || lower.includes('ball')) {
    return isNegX ? 'LeftFoot' : 'RightFoot';
  }
  return undefined;
}

function isPrimaryPartName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    !lower.includes('finger') &&
    !lower.includes('thumb') &&
    !lower.includes('toe') &&
    !lower.includes('ear') &&
    !lower.includes('eye') &&
    !lower.includes('nose')
  );
}

type RawPart = RawPreprocessPart;

/**
 * Extracts proximal anatomical socket pivots directly from baked bounding boxes
 * rather than unbaked object origins (which often sit at (0,0,0) or mid-bone).
 */
function extractJointPivotsFromBakedParts(
  parts: RawPart[],
  scaleH: number,
): Partial<Record<BoneName, THREE.Vector3>> {
  const partMap = new Map<BoneName, RawPart>();
  parts.forEach((p) => {
    if (!p.boneName || !isPrimaryPartName(p.name)) return;
    if (!partMap.has(p.boneName)) {
      partMap.set(p.boneName, p);
    }
  });

  const pivots: Partial<Record<BoneName, THREE.Vector3>> = {};
  const size = new THREE.Vector3();

  partMap.forEach((part, bone) => {
    const b = part.bbox;
    b.getSize(size);
    const c = part.centroid;

    if (bone === 'LeftUpperArm' || bone === 'LeftForearm' || bone === 'LeftHand' || bone === 'LeftShoulder') {
      // Proximal socket is on the +X (medial) face of the left limb bounding box
      pivots[bone] = new THREE.Vector3(b.max.x - Math.min(0.02, size.x * 0.08), c.y, c.z);
    } else if (bone === 'RightUpperArm' || bone === 'RightForearm' || bone === 'RightHand' || bone === 'RightShoulder') {
      // Proximal socket is on the -X (medial) face of the right limb bounding box
      pivots[bone] = new THREE.Vector3(b.min.x + Math.min(0.02, size.x * 0.08), c.y, c.z);
    } else if (bone === 'LeftThigh' || bone === 'LeftShin' || bone === 'LeftFoot' || bone === 'RightThigh' || bone === 'RightShin' || bone === 'RightFoot') {
      // Proximal leg socket sits near top (+Y) of the limb bounding box
      pivots[bone] = new THREE.Vector3(c.x, b.max.y - Math.min(0.025, size.y * 0.08), c.z);
    } else if (bone === 'Spine' || bone === 'Chest' || bone === 'Neck' || bone === 'Head') {
      // Proximal torso/head socket sits near bottom (-Y) of its bounding box
      pivots[bone] = new THREE.Vector3(c.x, b.min.y + Math.min(0.02, size.y * 0.08), c.z);
    } else if (bone === 'Hips') {
      pivots[bone] = c.clone();
    }
  });

  // Refine interfaces between adjacent parent/child limb sockets to prevent socket drift
  const snapInterface = (parent: BoneName, child: BoneName, axis: 'x' | 'y') => {
    const pPart = partMap.get(parent);
    const cPart = partMap.get(child);
    if (!pPart || !cPart || !pivots[child]) return;
    if (axis === 'x') {
      const isLeft = child.startsWith('Left');
      const pEdge = isLeft ? pPart.bbox.min.x : pPart.bbox.max.x;
      const cEdge = isLeft ? cPart.bbox.max.x : cPart.bbox.min.x;
      pivots[child]!.x = (pEdge + cEdge) * 0.5;
      pivots[child]!.y = (pPart.centroid.y + cPart.centroid.y) * 0.5;
      pivots[child]!.z = (pPart.centroid.z + cPart.centroid.z) * 0.5;
    } else {
      const pBottom = pPart.bbox.min.y;
      const cTop = cPart.bbox.max.y;
      pivots[child]!.y = (pBottom + cTop) * 0.5;
      pivots[child]!.x = (pPart.centroid.x + cPart.centroid.x) * 0.5;
    }
  };

  snapInterface('LeftShoulder', 'LeftUpperArm', 'x');
  snapInterface('LeftUpperArm', 'LeftForearm', 'x');
  snapInterface('LeftForearm', 'LeftHand', 'x');
  snapInterface('RightShoulder', 'RightUpperArm', 'x');
  snapInterface('RightUpperArm', 'RightForearm', 'x');
  snapInterface('RightForearm', 'RightHand', 'x');
  snapInterface('LeftThigh', 'LeftShin', 'y');
  snapInterface('LeftShin', 'LeftFoot', 'y');
  snapInterface('RightThigh', 'RightShin', 'y');
  snapInterface('RightShin', 'RightFoot', 'y');

  // Ensure Hips sits coherently above thighs
  if (!pivots.Hips) {
    const thighY = pivots.LeftThigh?.y ?? pivots.RightThigh?.y ?? 0.91 * scaleH;
    pivots.Hips = new THREE.Vector3(0, thighY + 0.05 * scaleH, 0);
  }

  return pivots;
}

/**
 * Virtual Mesh Merging & Spatial Volume Skinning:
 * Treats all disconnected sub-meshes as a single unified spatial volume during weight calculation,
 * then runs multi-pass spatial voxel diffusion across mesh islands so limbs never detach at joints.
 */
function virtualMergeAndSkinParts(
  parts: RawPart[],
  pivots: Partial<Record<BoneName, THREE.Vector3>>,
  scaleH: number,
): number {
  const segments = buildDynamicSkinSegments(pivots, scaleH);
  const shoulderY =
    pivots.LeftUpperArm?.y ?? pivots.RightUpperArm?.y ?? 1.42 * scaleH;
  const shoulderX = Math.max(
    0.14 * scaleH,
    Math.min(
      Math.abs(pivots.LeftUpperArm?.x ?? 0.19 * scaleH),
      Math.abs(pivots.RightUpperArm?.x ?? 0.19 * scaleH),
    ) - 0.03 * scaleH,
  );
  const hipY = pivots.LeftThigh?.y ?? pivots.RightThigh?.y ?? 0.91 * scaleH;

  interface VirtualVert {
    partIdx: number;
    vertIdx: number;
    x: number;
    y: number;
    z: number;
    regionTag: 'armL' | 'armR' | 'legL' | 'legR' | 'core';
    w0: number; w1: number; w2: number; w3: number;
    b0: number; b1: number; b2: number; b3: number;
  }

  const virtualVerts: VirtualVert[] = [];
  const cellSize = 0.042 * scaleH;
  const voxelGrid = new Map<string, number[]>();
  const totalUnskinnedVerts = parts.reduce((acc, p) => {
    const g = p.geo;
    if (g.getAttribute('skinIndex') && g.getAttribute('skinWeight')) return acc;
    return acc + (g.getAttribute('position')?.count ?? 0);
  }, 0);
  const enableVoxelDiffusion = totalUnskinnedVerts > 0 && totalUnskinnedVerts <= 160000;

  const voxelKey = (ix: number, iy: number, iz: number) => `${ix},${iy},${iz}`;

  // 1. Virtual Merge: unify vertices from all sub-meshes into a shared spatial volume
  parts.forEach((part, partIdx) => {
    const geo = part.geo;
    if (geo.getAttribute('skinIndex') && geo.getAttribute('skinWeight')) return;
    const pos = geo.getAttribute('position');
    if (!pos) return;

    const hint = part.boneName;
    const hintParent = hint ? BONE_PARENT_MAP[hint] : undefined;
    const hintChildren = hint
      ? ALL_BONES.filter((b) => BONE_PARENT_MAP[b] === hint)
      : [];

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);

      const isLeftArm =
        (hint && getBoneRegion(hint) === 'armL') ||
        (y > shoulderY - 0.18 * scaleH && x < -shoulderX);
      const isRightArm =
        (hint && getBoneRegion(hint) === 'armR') ||
        (y > shoulderY - 0.18 * scaleH && x > shoulderX);
      const isLeg = y < hipY - 0.02 * scaleH;
      const isLeftLeg = (hint && getBoneRegion(hint) === 'legL') || (isLeg && x <= 0.005);
      const isRightLeg = (hint && getBoneRegion(hint) === 'legR') || (isLeg && x > -0.005);

      const regionTag: VirtualVert['regionTag'] = isLeftArm
        ? 'armL'
        : isRightArm
          ? 'armR'
          : isLeftLeg
            ? 'legL'
            : isRightLeg
              ? 'legR'
              : 'core';

      let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
      let w0 = 0, w1 = 0, w2 = 0, w3 = 0;

      for (let s = 0; s < segments.length; s++) {
        const seg = segments[s];

        // Anatomical gating prevents cross-limb or arm-to-torso bleeding on close geometry
        if (isLeftArm && seg.region !== 'armL' && seg.bone !== 'Chest') continue;
        if (isRightArm && seg.region !== 'armR' && seg.bone !== 'Chest') continue;
        if (isLeftLeg && seg.region !== 'legL' && seg.bone !== 'Hips') continue;
        if (isRightLeg && seg.region !== 'legR' && seg.bone !== 'Hips') continue;
        if (!isLeftArm && !isRightArm && (seg.region === 'armL' || seg.region === 'armR')) {
          if (Math.abs(x) < shoulderX * 0.72) continue;
        }
        if (!isLeg && (seg.bone === 'LeftShin' || seg.bone === 'LeftFoot' || seg.bone === 'RightShin' || seg.bone === 'RightFoot')) {
          continue;
        }

        const d2 = distSqToSegment(x, y, z, seg.a[0], seg.a[1], seg.a[2], seg.b[0], seg.b[1], seg.b[2]);
        let w = Math.exp(-d2 / (2 * seg.sigma * seg.sigma));

        // Soft anatomical bias for multi-part meshes while keeping sockets connected across parts
        if (hint) {
          if (seg.bone === hint) w *= 2.4;
          else if (seg.bone === hintParent || hintChildren.includes(seg.bone)) w *= 1.45;
        }

        if (w > w0) {
          b3 = b2; w3 = w2;
          b2 = b1; w2 = w1;
          b1 = b0; w1 = w0;
          b0 = seg.boneIndex; w0 = w;
        } else if (w > w1) {
          b3 = b2; w3 = w2;
          b2 = b1; w2 = w1;
          b1 = seg.boneIndex; w1 = w;
        } else if (w > w2) {
          b3 = b2; w3 = w2;
          b2 = seg.boneIndex; w2 = w;
        } else if (w > w3) {
          b3 = seg.boneIndex; w3 = w;
        }
      }

      const sum = w0 + w1 + w2 + w3;
      if (sum > 1e-6) {
        w0 /= sum; w1 /= sum; w2 /= sum; w3 /= sum;
      } else {
        b0 = hint ? (BONE_INDEX_MAP[hint] ?? 0) : BONE_INDEX_MAP.Hips;
        w0 = 1;
      }

      const vIndex = virtualVerts.length;
      virtualVerts.push({
        partIdx,
        vertIdx: i,
        x, y, z,
        regionTag,
        w0, w1, w2, w3,
        b0, b1, b2, b3,
      });

      if (enableVoxelDiffusion) {
        const ix = Math.floor(x / cellSize);
        const iy = Math.floor(y / cellSize);
        const iz = Math.floor(z / cellSize);
        const key = voxelKey(ix, iy, iz);
        let bucket = voxelGrid.get(key);
        if (!bucket) {
          bucket = [];
          voxelGrid.set(key, bucket);
        }
        bucket.push(vIndex);
      }
    }
  });

  // 2. Spatial Volume Diffusion across neighboring voxels (crosses sub-mesh boundaries)
  if (enableVoxelDiffusion) {
    const smoothRadiusSq = (0.055 * scaleH) * (0.055 * scaleH);
    const passes = 2;
    const blendAlpha = 0.38;

    for (let pass = 0; pass < passes; pass++) {
      const nextStates: Array<{ b0: number; b1: number; b2: number; b3: number; w0: number; w1: number; w2: number; w3: number }> = new Array(virtualVerts.length);
      const accum = new Map<number, number>();

      for (let vIdx = 0; vIdx < virtualVerts.length; vIdx++) {
        const v = virtualVerts[vIdx];
        accum.clear();
        const selfKeep = 1 - blendAlpha;
        if (v.w0 > 0) accum.set(v.b0, (accum.get(v.b0) ?? 0) + v.w0 * selfKeep);
        if (v.w1 > 0) accum.set(v.b1, (accum.get(v.b1) ?? 0) + v.w1 * selfKeep);
        if (v.w2 > 0) accum.set(v.b2, (accum.get(v.b2) ?? 0) + v.w2 * selfKeep);
        if (v.w3 > 0) accum.set(v.b3, (accum.get(v.b3) ?? 0) + v.w3 * selfKeep);

        const ix = Math.floor(v.x / cellSize);
        const iy = Math.floor(v.y / cellSize);
        const iz = Math.floor(v.z / cellSize);

        let neighborTotalWeight = 0;
        const neighborAccum = new Map<number, number>();

        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
              const bucket = voxelGrid.get(voxelKey(ix + dx, iy + dy, iz + dz));
              if (!bucket) continue;
              // Sample up to 6 vertices per cell to keep diffusion O(N) fast
              const step = Math.max(1, Math.floor(bucket.length / 6));
              for (let bi = 0; bi < bucket.length; bi += step) {
                const n = virtualVerts[bucket[bi]];
                if (n === v) continue;
                // Keep left/right leg islands isolated across the midline
                if ((v.regionTag === 'legL' && n.regionTag === 'legR') || (v.regionTag === 'legR' && n.regionTag === 'legL')) {
                  continue;
                }
                const d2 = (n.x - v.x) * (n.x - v.x) + (n.y - v.y) * (n.y - v.y) + (n.z - v.z) * (n.z - v.z);
                if (d2 > smoothRadiusSq) continue;
                const falloff = 1 - Math.sqrt(d2 / smoothRadiusSq);
                neighborTotalWeight += falloff;
                if (n.w0 > 0) neighborAccum.set(n.b0, (neighborAccum.get(n.b0) ?? 0) + n.w0 * falloff);
                if (n.w1 > 0) neighborAccum.set(n.b1, (neighborAccum.get(n.b1) ?? 0) + n.w1 * falloff);
                if (n.w2 > 0) neighborAccum.set(n.b2, (neighborAccum.get(n.b2) ?? 0) + n.w2 * falloff);
                if (n.w3 > 0) neighborAccum.set(n.b3, (neighborAccum.get(n.b3) ?? 0) + n.w3 * falloff);
              }
            }
          }
        }

        if (neighborTotalWeight > 1e-5) {
          const nFactor = blendAlpha / neighborTotalWeight;
          neighborAccum.forEach((val, boneIdx) => {
            accum.set(boneIdx, (accum.get(boneIdx) ?? 0) + val * nFactor);
          });
        } else {
          // Restore full self weight when no neighbors are in range
          nextStates[vIdx] = {
            b0: v.b0, b1: v.b1, b2: v.b2, b3: v.b3,
            w0: v.w0, w1: v.w1, w2: v.w2, w3: v.w3,
          };
          continue;
        }

        const top4 = Array.from(accum.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
        const norm = top4.reduce((s, [, w]) => s + w, 0) || 1;
        nextStates[vIdx] = {
          b0: top4[0]?.[0] ?? v.b0,
          b1: top4[1]?.[0] ?? 0,
          b2: top4[2]?.[0] ?? 0,
          b3: top4[3]?.[0] ?? 0,
          w0: (top4[0]?.[1] ?? 1) / norm,
          w1: (top4[1]?.[1] ?? 0) / norm,
          w2: (top4[2]?.[1] ?? 0) / norm,
          w3: (top4[3]?.[1] ?? 0) / norm,
        };
      }

      for (let vIdx = 0; vIdx < virtualVerts.length; vIdx++) {
        const st = nextStates[vIdx];
        const v = virtualVerts[vIdx];
        v.b0 = st.b0; v.b1 = st.b1; v.b2 = st.b2; v.b3 = st.b3;
        v.w0 = st.w0; v.w1 = st.w1; v.w2 = st.w2; v.w3 = st.w3;
      }
    }
  }

  // 3. Write unified smoothed weights back onto each sub-mesh's BufferGeometry
  const partAttrBuffers = parts.map((p) => {
    const pos = p.geo.getAttribute('position');
    if (!pos || (p.geo.getAttribute('skinIndex') && p.geo.getAttribute('skinWeight'))) return null;
    return {
      skinIndices: new Uint16Array(pos.count * 4),
      skinWeights: new Float32Array(pos.count * 4),
    };
  });

  for (let i = 0; i < virtualVerts.length; i++) {
    const v = virtualVerts[i];
    const buf = partAttrBuffers[v.partIdx];
    if (!buf) continue;
    const base = v.vertIdx * 4;
    buf.skinIndices[base] = v.b0;
    buf.skinIndices[base + 1] = v.b1;
    buf.skinIndices[base + 2] = v.b2;
    buf.skinIndices[base + 3] = v.b3;
    buf.skinWeights[base] = v.w0;
    buf.skinWeights[base + 1] = v.w1;
    buf.skinWeights[base + 2] = v.w2;
    buf.skinWeights[base + 3] = v.w3;
  }

  parts.forEach((p, idx) => {
    const buf = partAttrBuffers[idx];
    if (!buf) return;
    p.geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(buf.skinIndices, 4));
    p.geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(buf.skinWeights, 4));
  });

  return voxelGrid.size;
}

export async function inspectModelHasSkeleton(
  file: File,
  preloadedBuffer?: ArrayBuffer,
): Promise<{ hasSkeleton: boolean; boneCount: number; format: ModelSourceFormat }> {
  const lowerName = file.name.toLowerCase();
  const format: ModelSourceFormat = lowerName.endsWith('.fbx')
    ? 'fbx'
    : lowerName.endsWith('.obj')
      ? 'obj'
      : lowerName.endsWith('.gltf')
        ? 'gltf'
        : 'glb';

  try {
    const buf = preloadedBuffer ?? (await file.arrayBuffer());
    if (format === 'glb' && buf.byteLength >= 20) {
      const view = new DataView(buf);
      const magic = view.getUint32(0, true);
      if (magic === 0x46546c67) {
        const chunkLen = view.getUint32(12, true);
        const jsonBytes = new Uint8Array(buf, 20, Math.min(chunkLen, buf.byteLength - 20));
        const json = JSON.parse(new TextDecoder().decode(jsonBytes));
        const skins = Array.isArray(json.skins) ? json.skins : [];
        const joints = skins.reduce(
          (acc: number, s: { joints?: unknown[] }) => acc + (Array.isArray(s.joints) ? s.joints.length : 0),
          0,
        );
        return { hasSkeleton: skins.length > 0 && joints > 0, boneCount: joints, format };
      }
    }
    if (format === 'gltf') {
      const text = new TextDecoder().decode(buf);
      const json = JSON.parse(text);
      const skins = Array.isArray(json.skins) ? json.skins : [];
      const joints = skins.reduce(
        (acc: number, s: { joints?: unknown[] }) => acc + (Array.isArray(s.joints) ? s.joints.length : 0),
        0,
      );
      return { hasSkeleton: skins.length > 0 && joints > 0, boneCount: joints, format };
    }
    if (format === 'fbx') {
      const text = new TextDecoder('latin1').decode(new Uint8Array(buf, 0, Math.min(buf.byteLength, 250000)));
      const limbMatches = text.match(/LimbNode/g);
      const hasSkin = /Deformer|Skin|LimbNode/i.test(text);
      return {
        hasSkeleton: hasSkin,
        boneCount: limbMatches ? Math.min(65, limbMatches.length) : hasSkin ? PRIMARY_BONE_COUNT : 0,
        format,
      };
    }
  } catch {
    // Fallback to static mesh classification
  }
  return { hasSkeleton: false, boneCount: 0, format };
}

function inferFormatFromUrl(url: string, explicitFormat?: ModelSourceFormat): ModelSourceFormat {
  if (explicitFormat) return explicitFormat;
  const lower = url.toLowerCase();
  if (lower.includes('.fbx')) return 'fbx';
  if (lower.includes('.obj')) return 'obj';
  if (lower.includes('.gltf')) return 'gltf';
  return 'glb';
}

async function loadRawSceneByFormat(
  url: string,
  format: ModelSourceFormat,
  arrayBuffer?: ArrayBuffer,
): Promise<THREE.Object3D> {
  const { gltf: gltfLoader, fbx: fbxLoader, obj: objLoader } = getSharedThreeLoaders();
  if (arrayBuffer) {
    if (format === 'fbx') {
      return fbxLoader.parse(arrayBuffer, '');
    }
    if (format === 'obj') {
      const text = new TextDecoder().decode(arrayBuffer);
      return objLoader.parse(text);
    }
    const gltf = await gltfLoader.parseAsync(arrayBuffer, '');
    return gltf.scene;
  }
  if (format === 'fbx') {
    return new Promise((resolve, reject) => {
      fbxLoader.load(url, (obj) => resolve(obj), undefined, reject);
    });
  }
  if (format === 'obj') {
    return new Promise((resolve, reject) => {
      objLoader.load(url, (obj) => resolve(obj), undefined, reject);
    });
  }
  return new Promise((resolve, reject) => {
    gltfLoader.load(url, (gltf) => resolve(gltf.scene), undefined, reject);
  });
}

export function loadNormalizedGlbGeometries(
  modelUrl: string,
  targetHeight = 1.78,
  explicitFormat?: ModelSourceFormat,
  arrayBuffer?: ArrayBuffer,
): Promise<CachedGlbEntry> {
  const format = inferFormatFromUrl(modelUrl, explicitFormat);
  const key = `${modelUrl}::${format}::${targetHeight.toFixed(2)}`;
  const existing = MODEL_CACHE.get(key);
  if (existing) return existing;

  const promise = loadRawSceneByFormat(modelUrl, format, arrayBuffer).then((sceneRoot) => {
    const rawParts: RawPart[] = [];
    const fixesApplied: string[] = [];

    let totalVertices = 0;
    let totalTriangles = 0;
    let nonFiniteVerticesFixed = 0;
    let degenerateTrianglesRemoved = 0;
    let invalidIndicesRemoved = 0;
    let normalsRepaired = 0;
    let windingFlipped = 0;
    let uvsGenerated = 0;

    // 1. Transform Baking, Topology & Normals Verification / Auto-Repair
    sceneRoot.updateMatrixWorld(true);

    const sourceBoneEntries: Array<{ bone: THREE.Bone; worldPos: THREE.Vector3 }> = [];
    const seenBones = new Set<THREE.Bone>();
    const boneEntryByBone = new Map<THREE.Bone, THREE.Vector3>();

    sceneRoot.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        const sm = obj as THREE.SkinnedMesh;
        sm.skeleton?.bones.forEach((b) => {
          if (!seenBones.has(b)) {
            seenBones.add(b);
            const wp = new THREE.Vector3();
            b.getWorldPosition(wp);
            sourceBoneEntries.push({ bone: b, worldPos: wp });
            boneEntryByBone.set(b, wp);
          }
        });
      }

      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const geo = mesh.geometry.clone();
        const bakeMatrix =
          (mesh as THREE.SkinnedMesh).isSkinnedMesh &&
          (mesh as THREE.SkinnedMesh).bindMode === THREE.DetachedBindMode
            ? (mesh as THREE.SkinnedMesh).bindMatrix
            : mesh.matrixWorld;
        const stats = sanitizeTopologyAndNormals(geo, bakeMatrix);
        if (!stats.valid) {
          geo.dispose();
          degenerateTrianglesRemoved += stats.degenerateTrianglesRemoved;
          invalidIndicesRemoved += stats.invalidIndicesRemoved;
          nonFiniteVerticesFixed += stats.nonFiniteVerticesFixed;
          return;
        }

        totalVertices += stats.vertexCount;
        totalTriangles += stats.triangleCount;
        nonFiniteVerticesFixed += stats.nonFiniteVerticesFixed;
        degenerateTrianglesRemoved += stats.degenerateTrianglesRemoved;
        invalidIndicesRemoved += stats.invalidIndicesRemoved;
        normalsRepaired += stats.normalsRepaired;
        windingFlipped += stats.windingFlipped;
        uvsGenerated += stats.uvsGenerated;

        geo.computeBoundingBox();
        const centroid = new THREE.Vector3();
        geo.boundingBox?.getCenter(centroid);

        rawParts.push({
          geo,
          name: mesh.name || '',
          bbox: geo.boundingBox ? geo.boundingBox.clone() : new THREE.Box3(),
          centroid,
          sourceMesh: mesh,
        });
      }
    });

    if (rawParts.length === 0) {
      disposeObject3DResources(sceneRoot);
      throw new Error('Model contains no valid mesh geometry');
    }

    if (nonFiniteVerticesFixed > 0) {
      fixesApplied.push(`${nonFiniteVerticesFixed} vértices NaN/Inf corrigidos`);
    }
    if (degenerateTrianglesRemoved > 0 || invalidIndicesRemoved > 0) {
      fixesApplied.push(
        `${degenerateTrianglesRemoved + invalidIndicesRemoved} triângulos degenerados/inválidos removidos`,
      );
    }
    if (windingFlipped > 0) {
      fixesApplied.push(`Winding invertido corrigido em ${windingFlipped} sub-malha(s)`);
    }
    if (normalsRepaired > 0) {
      fixesApplied.push(`Normais recalculadas em ${normalsRepaired} sub-malha(s)`);
    }
    if (uvsGenerated > 0) {
      fixesApplied.push(`Coordenadas UV planares (TEXCOORD_0) geradas em ${uvsGenerated} sub-malha(s)`);
    }

    // Detect Z-up skeleton axis if source bones indicate head-to-hips along Z
    let hasZUpSkeletonAxis = false;
    if (sourceBoneEntries.length >= 4) {
      let hipsPos: THREE.Vector3 | undefined;
      let headPos: THREE.Vector3 | undefined;
      for (const entry of sourceBoneEntries) {
        const bName = inferSkeletonBoneName(entry.bone.name || '', entry.worldPos.x);
        if (bName === 'Hips' && !hipsPos) hipsPos = entry.worldPos;
        if (bName === 'Head' && !headPos) headPos = entry.worldPos;
      }
      if (hipsPos && headPos) {
        const dz = Math.abs(headPos.z - hipsPos.z);
        const dy = Math.abs(headPos.y - hipsPos.y);
        if (dz > dy * 1.5 && dz > 0.2) {
          hasZUpSkeletonAxis = true;
        }
      }
    }

    // 2. Scale, Unit Detection, Z-Up->Y-Up Orientation & Origin (0,0,0) Grounding
    const scaleOrient = detectAndNormalizeScaleAndOrientation(
      rawParts,
      targetHeight,
      sourceBoneEntries.map((e) => e.worldPos),
      hasZUpSkeletonAxis,
    );

    if (scaleOrient.orientationFixed) {
      fixesApplied.push('Orientação Z-up convertida automaticamente para Y-up');
    }
    if (scaleOrient.detectedUnitScale !== 'meters' || Math.abs(scaleOrient.scaleFactorApplied - 1) > 0.05) {
      fixesApplied.push(
        `Escala normalizada (${scaleOrient.detectedUnitScale}, ${scaleOrient.scaleFactorApplied.toFixed(2)}× → ${targetHeight.toFixed(2)}m)`,
      );
    }

    rawParts.forEach((part) => {
      part.boneName = inferBoneFromNodeName(part.name, part.centroid.x);
    });

    const scaleH = targetHeight / 1.78;

    // 3. Vertex Weights Integrity Check & Source Skeleton Remapping
    let remappedSourceBones = 0;
    let weightsRepairedVertices = 0;

    rawParts.forEach((part) => {
      const sm = part.sourceMesh as THREE.SkinnedMesh | undefined;
      const bonePositions =
        sm && sm.isSkinnedMesh && sm.skeleton?.bones
          ? sm.skeleton.bones.map((b) => boneEntryByBone.get(b) ?? new THREE.Vector3())
          : null;
      const wRes = validateAndRemapSkinWeights(part, bonePositions, scaleH, rawParts.length);
      remappedSourceBones += wRes.remappedSourceBones;
      weightsRepairedVertices += wRes.repairedVertices;
    });

    if (remappedSourceBones > 0) {
      fixesApplied.push(`${remappedSourceBones} ossos externos remapeados para rig de ${PRIMARY_BONE_COUNT} ossos`);
    }

    // 4. Twist-Free A-Pose to T-Pose Arm Alignment (before socket extraction & virtual skinning)
    let armPoseAligned = false;
    const alignArmSide = (side: 'Left' | 'Right') => {
      const shoulderName: BoneName = `${side}Shoulder`;
      const upperName: BoneName = `${side}UpperArm`;
      const forearmName: BoneName = `${side}Forearm`;
      const handName: BoneName = `${side}Hand`;
      const armBones = new Set<BoneName>([shoulderName, upperName, forearmName, handName]);

      const shoulderPart = rawParts.find((p) => p.boneName === shoulderName);
      const upperPart = rawParts.find((p) => p.boneName === upperName);
      const handPart = rawParts.find((p) => p.boneName === handName && isPrimaryPartName(p.name));
      const pivotPart = shoulderPart ?? upperPart;
      if (!pivotPart || !handPart) return;

      // Anchor pivot on medial/proximal face of shoulder/upperarm bbox
      const pivot = pivotPart.centroid.clone();
      if (upperPart && !shoulderPart) {
        pivot.x = side === 'Left' ? upperPart.bbox.max.x : upperPart.bbox.min.x;
      }

      const armDir = new THREE.Vector3().subVectors(handPart.centroid, pivot);
      if (armDir.lengthSq() < 1e-4) return;
      if (armDir.y > -0.1) return;

      // Project into frontal XY plane first to eliminate spurious axial twist along the arm
      const planarDir = new THREE.Vector3(armDir.x, armDir.y, 0).normalize();
      const targetDir = new THREE.Vector3(side === 'Left' ? -1 : 1, 0, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(planarDir, targetDir);

      const xform = new THREE.Matrix4()
        .makeTranslation(pivot.x, pivot.y, pivot.z)
        .multiply(new THREE.Matrix4().makeRotationFromQuaternion(q))
        .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));

      rawParts.forEach((part) => {
        if (part.boneName && armBones.has(part.boneName)) {
          part.geo.applyMatrix4(xform);
          part.geo.computeBoundingBox();
          if (part.geo.boundingBox) {
            part.bbox.copy(part.geo.boundingBox);
            part.bbox.getCenter(part.centroid);
          }
        }
      });
      armPoseAligned = true;
    };

    if (rawParts.length > 4) {
      alignArmSide('Left');
      alignArmSide('Right');
    }
    if (armPoseAligned) {
      fixesApplied.push('Postura A-Pose alinhada para T-Pose neutra');
    }

    // 5. Anatomical Socket Extraction + Virtual Mesh Merging & Spatial Weight Diffusion
    const auxJointRe =
      /(^root$|^ik_|_ik$|pole|socket_|leaf|thumb|index|middle|ring|pinky|finger|toe|ball|twist)/i;
    const sourceBonePivots: Partial<Record<BoneName, THREE.Vector3>> = {};
    sourceBoneEntries.forEach((entry) => {
      const bName = entry.bone.name || '';
      if (auxJointRe.test(bName)) return;
      const mapped = inferSkeletonBoneName(bName, entry.worldPos.x);
      if (mapped && !sourceBonePivots[mapped]) {
        sourceBonePivots[mapped] = entry.worldPos.clone();
      }
    });
    if (!sourceBonePivots.Hips) {
      const pelvisOrHip = sourceBoneEntries.find((e) =>
        /pelvis|hips/i.test(e.bone.name || ''),
      );
      if (pelvisOrHip) {
        sourceBonePivots.Hips = pelvisOrHip.worldPos.clone();
      }
    }

    const bakedPivots =
      rawParts.length > 4
        ? extractJointPivotsFromBakedParts(rawParts, scaleH)
        : {};
    const jointPivots: Partial<Record<BoneName, THREE.Vector3>> = {
      ...sourceBonePivots,
      ...bakedPivots,
    };

    const virtualVolumeVoxels = virtualMergeAndSkinParts(rawParts, jointPivots, scaleH);
    const finalWeightRepairs = auditAndRepairFinalSkinWeights(rawParts);
    weightsRepairedVertices += finalWeightRepairs;

    if (weightsRepairedVertices > 0) {
      fixesApplied.push(`${weightsRepairedVertices} vértices com pesos normalizados/reparados`);
    }

    const parts: LoadedGlbPart[] = rawParts.map((part) => {
      part.geo.computeBoundingBox();
      part.geo.computeBoundingSphere();
      const srcMat = part.sourceMesh?.material;
      const matName = Array.isArray(srcMat) ? srcMat[0]?.name || '' : srcMat?.name || '';
      const isJoint = /joint/i.test(matName) || /joint/i.test(part.name);
      return {
        geometry: part.geo,
        boneName: part.boneName,
        isJoint,
      };
    });

    const hipsRestY = jointPivots.Hips?.y ?? 0.96 * scaleH;
    const topologyIssuesFixed =
      nonFiniteVerticesFixed + degenerateTrianglesRemoved + invalidIndicesRemoved;

    // 6. Rig Compatibility Validation
    const { rigCompatibility, rigWarnings } = validateRigCompatibility(
      rawParts,
      jointPivots,
      hipsRestY,
      targetHeight,
      fixesApplied.length > 0,
    );

    // Release original parsed geometries, materials and embedded textures now that cloned geometries are baked
    disposeObject3DResources(sceneRoot);

    return {
      parts,
      jointPivots,
      hipsRestY,
      report: {
        bakedTransforms: true,
        recenteredToOrigin: true,
        mergedSubMeshes: rawParts.length,
        virtualVolumeVoxels,
        armPoseAligned,
        boneRollVerified: true,
        hipsRestY: Math.round(hipsRestY * 1000) / 1000,
        totalVertices,
        totalTriangles,
        topologyIssuesFixed,
        degenerateTrianglesRemoved,
        nonFiniteVerticesFixed,
        normalsRepaired,
        windingFlipped,
        weightsRepairedVertices,
        remappedSourceBones,
        scaleFactorApplied: Math.round(scaleOrient.scaleFactorApplied * 1000) / 1000,
        detectedUnitScale: scaleOrient.detectedUnitScale,
        orientationFixed: scaleOrient.orientationFixed,
        rigCompatibility,
        rigWarnings,
        fixesApplied,
        originalHeightMeters: scaleOrient.originalHeightMeters,
        rawBoundingSize: [
          Math.round(scaleOrient.rawSize.x * 1000) / 1000,
          Math.round(scaleOrient.rawSize.y * 1000) / 1000,
          Math.round(scaleOrient.rawSize.z * 1000) / 1000,
        ] as [number, number, number],
      },
    };
  }).catch((err) => {
    MODEL_CACHE.delete(key);
    throw err;
  });

  MODEL_CACHE.set(key, promise);
  return promise;
}

export async function sanitizeAndPreloadModel(
  modelUrl: string,
  targetHeight = 1.78,
  format?: ModelSourceFormat,
  arrayBuffer?: ArrayBuffer,
): Promise<MeshSanitizeReport> {
  const entry = await loadNormalizedGlbGeometries(modelUrl, targetHeight, format, arrayBuffer);
  return entry.report;
}

export interface ParsedAnimationImportResult {
  kind: 'animation' | 'character';
  durationFrames?: number;
  clipName?: string;
  mappedBones?: BoneName[];
  evaluate?: (tNorm: number) => Partial<PoseData>;
}

export async function inspectAndParseGlbAnimation(
  file: File,
): Promise<ParsedAnimationImportResult> {
  const lower = file.name.toLowerCase();
  if (
    !lower.endsWith('.glb') &&
    !lower.endsWith('.gltf') &&
    !lower.endsWith('.fbx') &&
    !lower.endsWith('.bvh')
  ) {
    throw new Error(
      `Formato de animação não suportado ("${file.name}"). Use .bvh, .fbx, .glb ou .gltf.`,
    );
  }

  if (lower.endsWith('.bvh')) {
    const rawText = await file.text();
    const bvhCheck = validateBvhContent(rawText);
    if (!bvhCheck.valid) {
      throw new Error(bvhCheck.error ?? `Arquivo BVH "${file.name}" inválido ou corrompido.`);
    }
  }

  const parsedClips = await importExternalAnimationClips(file);
  if (parsedClips.length === 0) {
    throw new Error(
      `Nenhuma trilha de animação válida encontrada em "${file.name}".`,
    );
  }
  const primary = parsedClips[0];
  if (primary.kind === 'character') {
    return { kind: 'character' };
  }
  if (!primary.evaluate) {
    throw new Error(
      `A animação "${file.name}" não contém ossos humanoides compatíveis mapeados.`,
    );
  }
  return {
    kind: 'animation',
    durationFrames: primary.durationFrames,
    clipName: primary.name,
    mappedBones: primary.mappedBones,
    evaluate: primary.evaluate,
  };
}

export async function attachGlbCharacterToRig(
  rig: RiggedMannequin,
  glbUrl: string,
  hasSkeleton: boolean,
  targetHeight: number,
  isSoftwareGl: boolean,
  sourceFormat?: ModelSourceFormat,
): Promise<MeshSanitizeReport> {
  const { parts, jointPivots, hipsRestY, report } = await loadNormalizedGlbGeometries(
    glbUrl,
    targetHeight,
    sourceFormat,
  );

  // Enforce clean identity root + neutral T-Pose bone rolls before calculateInverses()
  rig.root.position.set(0, 0, 0);
  rig.root.rotation.set(0, 0, 0);
  rig.root.scale.set(1, 1, 1);

  ALL_BONES.forEach((b) => {
    rig.bones[b].rotation.set(0, 0, 0);
    rig.bones[b].quaternion.identity();
    rig.bones[b].scale.set(1, 1, 1);
  });

  rig.hipsRestY = hipsRestY;

  if (hasSkeleton && Object.keys(jointPivots).length >= 6) {
    const worldPosMap: Partial<Record<BoneName, THREE.Vector3>> = {};
    ALL_BONES.forEach((b) => {
      if (b === 'Hips') {
        worldPosMap[b] = new THREE.Vector3(0, hipsRestY, 0);
      } else if (jointPivots[b]) {
        worldPosMap[b] = jointPivots[b]!.clone();
      } else {
        const tmp = new THREE.Vector3();
        rig.bones[b].getWorldPosition(tmp);
        worldPosMap[b] = tmp;
      }
    });

    // Bone Roll & Rest-Pose Alignment Check: keep anatomical clavicle pivot and straighten severely bent arm chains
    const scaleH = targetHeight / 1.78;
    const armPlanarEps = 0.04 * scaleH;
    const enforceArmAxis = (upper: BoneName, forearm: BoneName, hand: BoneName, signX: -1 | 1) => {
      const uPos = worldPosMap[upper];
      const fPos = worldPosMap[forearm];
      const hPos = worldPosMap[hand];
      if (uPos && fPos) {
        if (Math.abs(fPos.y - uPos.y) > armPlanarEps) fPos.y = uPos.y;
        if (Math.abs(fPos.z - uPos.z) > armPlanarEps * 1.5) fPos.z = uPos.z;
        const minUpper = 0.14 * scaleH;
        const defUpper = 0.31 * scaleH;
        if (signX < 0 && fPos.x > uPos.x - minUpper) fPos.x = uPos.x - defUpper;
        if (signX > 0 && fPos.x < uPos.x + minUpper) fPos.x = uPos.x + defUpper;
      }
      if (fPos && hPos) {
        if (Math.abs(hPos.y - fPos.y) > armPlanarEps) hPos.y = fPos.y;
        if (Math.abs(hPos.z - fPos.z) > armPlanarEps * 1.5) hPos.z = fPos.z;
        const minLower = 0.11 * scaleH;
        const defLower = 0.26 * scaleH;
        if (signX < 0 && hPos.x > fPos.x - minLower) hPos.x = fPos.x - defLower;
        if (signX > 0 && hPos.x < fPos.x + minLower) hPos.x = fPos.x + defLower;
      }
    };
    enforceArmAxis('LeftUpperArm', 'LeftForearm', 'LeftHand', -1);
    enforceArmAxis('RightUpperArm', 'RightForearm', 'RightHand', 1);

    rig.bones.Hips.position.copy(worldPosMap.Hips!);
    ALL_BONES.forEach((b) => {
      if (b === 'Hips') return;
      const parent = BONE_PARENT_MAP[b];
      const selfW = worldPosMap[b];
      const parentW = parent ? worldPosMap[parent] : undefined;
      if (selfW && parentW) {
        rig.bones[b].position.copy(selfW).sub(parentW);
      }
    });
  }

  rig.root.updateMatrixWorld(true);
  rig.skeleton.calculateInverses();

  // Hide fallback procedural mannequin capsules
  rig.fallbackMeshes.forEach((m) => {
    m.visible = false;
  });
  rig.outlineMeshes.forEach((m) => {
    m.visible = false;
  });
  rig.bodyMeshes.length = 0;
  rig.jointMeshes.length = 0;

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.45,
    metalness: 0.08,
  });

  parts.forEach((part, idx) => {
    const geo = part.geometry;
    const posCount = geo.getAttribute('position')?.count ?? 0;
    const isJointPart = Boolean(part.isJoint);
    const targetBucket = isJointPart ? rig.jointMeshes : rig.bodyMeshes;

    if (hasSkeleton) {
      const skinned = new THREE.SkinnedMesh(geo, baseMat.clone());
      skinned.name = `glb_skinned_${idx}`;
      skinned.position.set(0, 0, 0);
      skinned.rotation.set(0, 0, 0);
      skinned.scale.set(1, 1, 1);
      skinned.castShadow = !isSoftwareGl && posCount < 250000;
      skinned.receiveShadow = true;
      skinned.frustumCulled = false;
      skinned.userData.isBodyPart = true;
      skinned.userData.isJointPart = isJointPart;
      skinned.userData.sharedGlbGeometry = true;
      if (part.boneName) skinned.userData.boneName = part.boneName;
      skinned.bind(rig.skeleton, new THREE.Matrix4());
      rig.root.add(skinned);
      targetBucket.push(skinned);
    } else {
      const staticMesh = new THREE.Mesh(geo, baseMat.clone());
      staticMesh.name = `glb_unrigged_${idx}`;
      staticMesh.position.set(0, 0, 0);
      staticMesh.rotation.set(0, 0, 0);
      staticMesh.scale.set(1, 1, 1);
      staticMesh.castShadow = !isSoftwareGl && posCount < 250000;
      staticMesh.receiveShadow = true;
      staticMesh.userData.isBodyPart = true;
      staticMesh.userData.isJointPart = isJointPart;
      staticMesh.userData.sharedGlbGeometry = true;
      if (part.boneName) staticMesh.userData.boneName = part.boneName;
      rig.root.add(staticMesh);
      targetBucket.push(staticMesh);
    }
  });

  return report;
}
