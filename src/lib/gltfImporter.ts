import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { BoneNode, ObjectKeyframe } from '../store/types';
import { inferBoneCollection } from '../modules/animation/riggingEngine';

export interface ImportedMeshPart {
  name: string;
  positions: number[];
  indices?: number[];
  normals?: number[];
  uvs?: number[];
  colors?: number[];
  skinIndices?: number[];
  skinWeights?: number[];
  pos: [number, number, number];
  rot: [number, number, number];
  scale: [number, number, number];
  baseColor: string;
  roughness: number;
  metalness: number;
  emissive: string;
  emissiveIntensity: number;
  opacity: number;
  doubleSided: boolean;
  bakedAlbedoDataUrl?: string;
  bakedNormalDataUrl?: string;
  bakedRoughnessDataUrl?: string;
  bakedMetalnessDataUrl?: string;
  bones?: BoneNode[];
}

export interface ImportedAnimationClipData {
  durationFrames: number;
  fps: number;
  nodeKeyframes: Array<{
    nodeName: string;
    isBone: boolean;
    frame: number;
    pos?: [number, number, number];
    rot?: [number, number, number];
    scale?: [number, number, number];
  }>;
}

export interface ImportedModelBundle {
  parts: ImportedMeshPart[];
  animation?: ImportedAnimationClipData;
}

interface BoneRestMeta {
  canonicalName: string;
  restWorldQuat: THREE.Quaternion;
  restParentWorldQuat: THREE.Quaternion;
  restParentWorldScale: number;
  restLocalPos: THREE.Vector3;
  restLocalScale: THREE.Vector3;
  isRoot: boolean;
}

function createConfiguredGltfLoader(): { loader: GLTFLoader; dispose: () => void } {
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath('/draco/');
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  return {
    loader,
    dispose: () => draco.dispose(),
  };
}

function textureToDataUrl(tex: THREE.Texture | null | undefined, maxDim = 1024): string | undefined {
  if (!tex || !tex.image) return undefined;
  const img = tex.image as { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number };
  const w = img.naturalWidth || img.width || 0;
  const h = img.naturalHeight || img.height || 0;
  if (!w || !h) return undefined;

  const scale = Math.min(1, maxDim / Math.max(w, h));
  const outW = Math.max(1, Math.round(w * scale));
  const outH = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  try {
    if (tex.flipY === false) {
      ctx.translate(0, outH);
      ctx.scale(1, -1);
    }
    ctx.drawImage(tex.image as CanvasImageSource, 0, 0, outW, outH);
    return canvas.toDataURL('image/png');
  } catch {
    return undefined;
  }
}

function extractVecAttribute(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  size: 2 | 3 | 4
): number[] {
  const out = new Array<number>(attr.count * size);
  for (let i = 0; i < attr.count; i++) {
    out[i * size] = attr.getX(i);
    out[i * size + 1] = attr.getY(i);
    if (size >= 3) {
      out[i * size + 2] = attr.getZ(i);
    }
    if (size === 4) {
      out[i * size + 3] = attr.getW(i);
    }
  }
  return out;
}

function extractColorAttribute(attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): number[] {
  const out = new Array<number>(attr.count * 3);
  for (let i = 0; i < attr.count; i++) {
    let r = attr.getX(i);
    let g = attr.getY(i);
    let b = attr.getZ(i);
    if (r > 1 || g > 1 || b > 1) {
      const div = r > 255 || g > 255 || b > 255 ? 65535 : 255;
      r /= div;
      g /= div;
      b /= div;
    }
    out[i * 3] = r;
    out[i * 3 + 1] = g;
    out[i * 3 + 2] = b;
  }
  return out;
}

function extractMaterialProps(mat: THREE.Material | undefined) {
  const std = mat as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | undefined;
  const colorHex = std && 'color' in std && std.color ? `#${std.color.getHexString()}` : '#9ca3af';
  const albedoMap = std && 'map' in std ? textureToDataUrl(std.map) : undefined;
  const normalMap = std && 'normalMap' in std ? textureToDataUrl((std as THREE.MeshStandardMaterial).normalMap) : undefined;
  const roughMap = std && 'roughnessMap' in std ? textureToDataUrl((std as THREE.MeshStandardMaterial).roughnessMap) : undefined;
  const metalMap = std && 'metalnessMap' in std ? textureToDataUrl((std as THREE.MeshStandardMaterial).metalnessMap) : undefined;

  const emissiveHex =
    std && 'emissive' in std && (std as THREE.MeshStandardMaterial).emissive
      ? `#${(std as THREE.MeshStandardMaterial).emissive.getHexString()}`
      : '#000000';

  return {
    baseColor: albedoMap ? '#ffffff' : colorHex,
    roughness: std && 'roughness' in std ? (std as THREE.MeshStandardMaterial).roughness ?? 0.45 : 0.45,
    metalness: std && 'metalness' in std ? (std as THREE.MeshStandardMaterial).metalness ?? 0.15 : 0.15,
    emissive: emissiveHex,
    emissiveIntensity:
      std && 'emissiveIntensity' in std ? (std as THREE.MeshStandardMaterial).emissiveIntensity ?? 0 : 0,
    opacity: std?.opacity ?? 1,
    doubleSided: std?.side === THREE.DoubleSide,
    bakedAlbedoDataUrl: albedoMap,
    bakedNormalDataUrl: normalMap,
    bakedRoughnessDataUrl: roughMap,
    bakedMetalnessDataUrl: metalMap,
  };
}

function normalizeTrackToken(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function registerBoneRestMeta(
  boneList: THREE.Bone[],
  normMat: THREE.Matrix4,
  boneMetaMap: Map<string, BoneRestMeta>
): BoneNode[] | undefined {
  if (boneList.length === 0) return undefined;

  const normRot = new THREE.Quaternion();
  const normScaleVec = new THREE.Vector3();
  normMat.decompose(new THREE.Vector3(), normRot, normScaleVec);
  const autoScale = (Math.abs(normScaleVec.x) + Math.abs(normScaleVec.y) + Math.abs(normScaleVec.z)) / 3 || 1;

  const boneSet = new Set(boneList);
  const boneIdMap = new Map<THREE.Bone, string>();
  boneList.forEach((b, idx) => {
    boneIdMap.set(b, `bone_${idx}_${(b.name || 'Bone').replace(/\W+/g, '_')}`);
  });

  const nodes: BoneNode[] = [];
  const tmpPos = new THREE.Vector3();
  const tmpWorldMat = new THREE.Matrix4();
  const tmpWorldQuat = new THREE.Quaternion();
  const tmpParentWorldMat = new THREE.Matrix4();
  const tmpParentQuat = new THREE.Quaternion();
  const tmpParentScale = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();

  boneList.forEach((b, idx) => {
    tmpWorldMat.copy(normMat).multiply(b.matrixWorld);
    tmpWorldMat.decompose(tmpPos, tmpWorldQuat, tmpScale);

    const parentBone = b.parent instanceof THREE.Bone && boneSet.has(b.parent) ? b.parent : null;
    const parentBoneId = parentBone ? boneIdMap.get(parentBone) ?? null : null;

    if (parentBone) {
      tmpParentWorldMat.copy(normMat).multiply(parentBone.matrixWorld);
      tmpParentWorldMat.decompose(new THREE.Vector3(), tmpParentQuat, tmpParentScale);
    } else if (b.parent) {
      tmpParentWorldMat.copy(normMat).multiply(b.parent.matrixWorld);
      tmpParentWorldMat.decompose(new THREE.Vector3(), tmpParentQuat, tmpParentScale);
    } else {
      tmpParentQuat.copy(normRot);
      tmpParentScale.set(autoScale, autoScale, autoScale);
    }

    const parentScaleScalar =
      (Math.abs(tmpParentScale.x) + Math.abs(tmpParentScale.y) + Math.abs(tmpParentScale.z)) / 3 || autoScale;

    const boneName = b.name || `Bone_${idx}`;
    const meta: BoneRestMeta = {
      canonicalName: boneName,
      restWorldQuat: tmpWorldQuat.clone().normalize(),
      restParentWorldQuat: tmpParentQuat.clone().normalize(),
      restParentWorldScale: parentScaleScalar,
      restLocalPos: b.position.clone(),
      restLocalScale: b.scale.clone(),
      isRoot: !parentBone,
    };
    boneMetaMap.set(boneName, meta);
    boneMetaMap.set(normalizeTrackToken(boneName), meta);
    if (boneName.includes(':')) {
      const stripped = boneName.split(':').pop()!;
      boneMetaMap.set(stripped, meta);
      boneMetaMap.set(normalizeTrackToken(stripped), meta);
    }

    let length = 0.16;
    const boneChild = b.children.find(c => c instanceof THREE.Bone && boneSet.has(c)) as THREE.Bone | undefined;
    if (boneChild) {
      const cPos = new THREE.Vector3().setFromMatrixPosition(boneChild.matrixWorld).applyMatrix4(normMat);
      const d = tmpPos.distanceTo(cPos);
      if (d > 0.005) length = d;
    }

    nodes.push({
      id: boneIdMap.get(b) || `bone_${idx}`,
      name: boneName,
      parentBoneId,
      restPos: [
        Number(tmpPos.x.toFixed(4)),
        Number(tmpPos.y.toFixed(4)),
        Number(tmpPos.z.toFixed(4)),
      ],
      pos: [0, 0, 0],
      rot: [0, 0, 0],
      scale: [1, 1, 1],
      length: Number(length.toFixed(4)),
      collection: inferBoneCollection(boneName),
    });
  });

  return nodes;
}

function extractAnimationData(
  clips: THREE.AnimationClip[] | undefined,
  boneMetaMap: Map<string, BoneRestMeta>,
  autoScale: number,
  fps = 24
): ImportedAnimationClipData | undefined {
  if (!clips || clips.length === 0) return undefined;
  const clip = clips[0];
  if (!clip || clip.tracks.length === 0) return undefined;

  const durationFrames = Math.max(12, Math.round(clip.duration * fps));
  const stepFrames = Math.max(1, Math.ceil(durationFrames / 18));
  const frameSamples = new Set<number>([0, durationFrames]);
  for (let f = 0; f <= durationFrames; f += stepFrames) frameSamples.add(f);

  const perNodeFrame = new Map<
    string,
    {
      nodeName: string;
      isBone: boolean;
      frame: number;
      pos?: [number, number, number];
      rot?: [number, number, number];
      scale?: [number, number, number];
    }
  >();

  const qAnimLocal = new THREE.Quaternion();
  const qWorldInv = new THREE.Quaternion();
  const qOur = new THREE.Quaternion();
  const eTmp = new THREE.Euler();
  const vDeltaPos = new THREE.Vector3();

  for (const track of clip.tracks) {
    let parsedNode = '';
    let prop = '';
    try {
      const parsed = THREE.PropertyBinding.parseTrackName(track.name);
      parsedNode = parsed.nodeName || '';
      prop = parsed.propertyName || '';
    } catch {
      const dotIdx = track.name.lastIndexOf('.');
      if (dotIdx <= 0) continue;
      parsedNode = track.name.slice(0, dotIdx);
      prop = track.name.slice(dotIdx + 1);
    }
    if (!parsedNode || !prop) continue;

    const leafName = parsedNode.includes('/') ? parsedNode.split('/').pop() || parsedNode : parsedNode;
    const boneMeta = boneMetaMap.get(leafName) || boneMetaMap.get(normalizeTrackToken(leafName));
    const isBone = Boolean(boneMeta);
    const canonicalName = boneMeta ? boneMeta.canonicalName : leafName;

    const times = track.times;
    const values = track.values;
    const stride = track.getValueSize();
    if (!times || times.length === 0 || !values || stride <= 0) continue;

    const sampleAtTime = (tSec: number): number[] => {
      if (tSec <= times[0] || times.length === 1) {
        return Array.from(values.slice(0, stride));
      }
      const lastIdx = times.length - 1;
      if (tSec >= times[lastIdx]) {
        return Array.from(values.slice(lastIdx * stride, (lastIdx + 1) * stride));
      }
      let idx = 0;
      for (let k = 0; k < lastIdx; k++) {
        if (times[k] <= tSec && times[k + 1] >= tSec) {
          idx = k;
          break;
        }
      }
      const span = times[idx + 1] - times[idx];
      const alpha = span > 1e-6 ? (tSec - times[idx]) / span : 0;
      const out = new Array<number>(stride);
      for (let j = 0; j < stride; j++) {
        const a = values[idx * stride + j];
        const b = values[(idx + 1) * stride + j];
        out[j] = a + (b - a) * alpha;
      }
      return out;
    };

    for (const f of frameSamples) {
      const tSec = Math.min(clip.duration, f / fps);
      const val = sampleAtTime(tSec);
      const key = `${canonicalName}::${f}`;
      const existing = perNodeFrame.get(key) || {
        nodeName: canonicalName,
        isBone,
        frame: f,
      };

      if (prop === 'position' && val.length >= 3) {
        if (boneMeta) {
          if (boneMeta.isRoot) {
            vDeltaPos
              .set(val[0], val[1], val[2])
              .sub(boneMeta.restLocalPos)
              .applyQuaternion(boneMeta.restParentWorldQuat)
              .multiplyScalar(boneMeta.restParentWorldScale);
            existing.pos = [
              Number(vDeltaPos.x.toFixed(4)),
              Number(vDeltaPos.y.toFixed(4)),
              Number(vDeltaPos.z.toFixed(4)),
            ];
          }
        } else {
          existing.pos = [
            Number((val[0] * autoScale).toFixed(4)),
            Number((val[1] * autoScale).toFixed(4)),
            Number((val[2] * autoScale).toFixed(4)),
          ];
        }
      } else if (prop === 'quaternion' && val.length >= 4) {
        qAnimLocal.set(val[0], val[1], val[2], val[3]).normalize();
        if (boneMeta) {
          qWorldInv.copy(boneMeta.restWorldQuat).invert();
          qOur.copy(boneMeta.restParentWorldQuat).multiply(qAnimLocal).multiply(qWorldInv).normalize();
          eTmp.setFromQuaternion(qOur, 'XYZ');
        } else {
          eTmp.setFromQuaternion(qAnimLocal, 'XYZ');
        }
        existing.rot = [Number(eTmp.x.toFixed(4)), Number(eTmp.y.toFixed(4)), Number(eTmp.z.toFixed(4))];
      } else if (prop === 'scale' && val.length >= 3) {
        if (boneMeta) {
          const rx = boneMeta.restLocalScale.x || 1;
          const ry = boneMeta.restLocalScale.y || 1;
          const rz = boneMeta.restLocalScale.z || 1;
          existing.scale = [
            Number((val[0] / rx).toFixed(4)),
            Number((val[1] / ry).toFixed(4)),
            Number((val[2] / rz).toFixed(4)),
          ];
        } else {
          existing.scale = [Number(val[0].toFixed(4)), Number(val[1].toFixed(4)), Number(val[2].toFixed(4))];
        }
      }

      perNodeFrame.set(key, existing);
    }
  }

  return {
    durationFrames,
    fps,
    nodeKeyframes: Array.from(perNodeFrame.values()),
  };
}

function swapArrayStride<T>(arr: T[] | undefined, idxA: number, idxB: number, stride: number): void {
  if (!arr) return;
  for (let k = 0; k < stride; k++) {
    const a = arr[idxA * stride + k];
    arr[idxA * stride + k] = arr[idxB * stride + k];
    arr[idxB * stride + k] = a;
  }
}

function extractMeshesFromGroup(
  root: THREE.Object3D,
  fallbackBaseName: string
): { parts: ImportedMeshPart[]; boneMetaMap: Map<string, BoneRestMeta>; autoScale: number } {
  root.updateMatrixWorld(true);
  // Force all skeletons into exact GLTF bind pose before extracting vertex/bone positions
  root.traverse(ch => {
    if (ch instanceof THREE.SkinnedMesh && ch.skeleton) {
      ch.skeleton.pose();
    }
  });
  root.updateMatrixWorld(true);

  const getMeshBindToWorld = (ch: THREE.Mesh): THREE.Matrix4 => {
    if (ch instanceof THREE.SkinnedMesh && ch.bindMode === 'detached' && ch.bindMatrix) {
      return ch.bindMatrix;
    }
    return ch.matrixWorld;
  };

  // Compute global world bounding box across all meshes so cm/mm or tiny exports normalize cleanly to meters
  const sceneBox = new THREE.Box3();
  const tmpV = new THREE.Vector3();
  root.traverse(ch => {
    if (!(ch instanceof THREE.Mesh)) return;
    const posAttr = ch.geometry?.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!posAttr) return;
    const m = getMeshBindToWorld(ch);
    for (let i = 0; i < posAttr.count; i++) {
      tmpV.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(m);
      sceneBox.expandByPoint(tmpV);
    }
  });

  let autoScale = 1;
  const normMat = new THREE.Matrix4();
  if (!sceneBox.isEmpty()) {
    const size = sceneBox.getSize(new THREE.Vector3());
    const center = sceneBox.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 25) {
      // Auto-correct centimeter FBX / CAD exports into Blender meter scale (e.g. 175cm -> 1.75m)
      autoScale = 0.01;
      if (maxDim * autoScale > 12) {
        autoScale = 2.0 / maxDim;
      }
    } else if (maxDim > 18) {
      autoScale = 2.0 / maxDim;
    } else if (maxDim > 1e-5 && maxDim < 0.25) {
      autoScale = 1.8 / maxDim;
    }
    const tx = -center.x * autoScale;
    const ty = -sceneBox.min.y * autoScale;
    const tz = -center.z * autoScale;
    normMat.makeScale(autoScale, autoScale, autoScale);
    normMat.setPosition(tx, ty, tz);
  }

  const parts: ImportedMeshPart[] = [];
  const boneMetaMap = new Map<string, BoneRestMeta>();
  const worldMat = new THREE.Matrix4();
  const normalMat = new THREE.Matrix3();
  const vTmp = new THREE.Vector3();
  const nTmp = new THREE.Vector3();

  // Collect standalone bones in case the file has a Bone hierarchy without a SkinnedMesh
  const standaloneBones: THREE.Bone[] = [];
  root.traverse(ch => {
    if (ch instanceof THREE.Bone) standaloneBones.push(ch);
  });

  let assignedStandaloneBones = false;

  root.traverse(ch => {
    if (!(ch instanceof THREE.Mesh)) return;
    const geo = ch.geometry as THREE.BufferGeometry | undefined;
    if (!geo) return;

    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    if (!posAttr || posAttr.count === 0) return;

    const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    const colorAttr = geo.getAttribute('color') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    const skinIdxAttr = geo.getAttribute('skinIndex') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    const skinWgtAttr = geo.getAttribute('skinWeight') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    const idxAttr = geo.getIndex();

    worldMat.copy(normMat).multiply(getMeshBindToWorld(ch));
    normalMat.getNormalMatrix(worldMat);
    const flipped = worldMat.determinant() < 0;

    const positions = extractVecAttribute(posAttr, 3);
    for (let i = 0; i < positions.length; i += 3) {
      vTmp.set(positions[i], positions[i + 1], positions[i + 2]).applyMatrix4(worldMat);
      positions[i] = vTmp.x;
      positions[i + 1] = vTmp.y;
      positions[i + 2] = vTmp.z;
    }

    let normals = normAttr && normAttr.count === posAttr.count ? extractVecAttribute(normAttr, 3) : undefined;
    if (normals) {
      for (let i = 0; i < normals.length; i += 3) {
        nTmp.set(normals[i], normals[i + 1], normals[i + 2]).applyMatrix3(normalMat).normalize();
        normals[i] = nTmp.x;
        normals[i + 1] = nTmp.y;
        normals[i + 2] = nTmp.z;
      }
    }

    let uvs = uvAttr && uvAttr.count === posAttr.count ? extractVecAttribute(uvAttr, 2) : undefined;
    if (!uvs || uvs.length === 0) {
      uvs = new Array((positions.length / 3) * 2);
      for (let i = 0; i < positions.length / 3; i++) {
        const x = positions[i * 3];
        const y = positions[i * 3 + 1];
        const z = positions[i * 3 + 2];
        const u = 0.5 + Math.atan2(z, x) / (2 * Math.PI);
        const v = 0.5 - Math.asin(Math.max(-1, Math.min(1, y / (Math.hypot(x, y, z) || 1)))) / Math.PI;
        uvs[i * 2] = Number(u.toFixed(4));
        uvs[i * 2 + 1] = Number(v.toFixed(4));
      }
    }
    const colors = colorAttr && colorAttr.count === posAttr.count ? extractColorAttribute(colorAttr) : undefined;
    const skinIndices =
      skinIdxAttr && skinIdxAttr.count === posAttr.count ? extractVecAttribute(skinIdxAttr, 4) : undefined;
    const skinWeights =
      skinWgtAttr && skinWgtAttr.count === posAttr.count ? extractVecAttribute(skinWgtAttr, 4) : undefined;

    let indices: number[] | undefined;
    if (idxAttr) {
      indices = new Array<number>(idxAttr.count);
      for (let i = 0; i < idxAttr.count; i++) {
        indices[i] = idxAttr.getX(i);
      }
      if (flipped) {
        for (let i = 0; i + 2 < indices.length; i += 3) {
          const tmp = indices[i + 1];
          indices[i + 1] = indices[i + 2];
          indices[i + 2] = tmp;
        }
      }
    } else if (flipped) {
      const vertCount = Math.floor(positions.length / 3);
      for (let v = 0; v + 2 < vertCount; v += 3) {
        swapArrayStride(positions, v + 1, v + 2, 3);
        swapArrayStride(normals, v + 1, v + 2, 3);
        swapArrayStride(uvs, v + 1, v + 2, 2);
        swapArrayStride(colors, v + 1, v + 2, 3);
        swapArrayStride(skinIndices, v + 1, v + 2, 4);
        swapArrayStride(skinWeights, v + 1, v + 2, 4);
      }
    }

    const meshName = ch.name || `${fallbackBaseName}_${parts.length + 1}`;
    const matList = Array.isArray(ch.material) ? ch.material : [ch.material];

    let bones: BoneNode[] | undefined;
    if (ch instanceof THREE.SkinnedMesh && ch.skeleton?.bones?.length) {
      bones = registerBoneRestMeta(ch.skeleton.bones, normMat, boneMetaMap);
    } else if (!assignedStandaloneBones && standaloneBones.length > 0) {
      bones = registerBoneRestMeta(standaloneBones, normMat, boneMetaMap);
      assignedStandaloneBones = true;
    }

    if (Array.isArray(ch.material) && geo.groups.length > 1) {
      geo.groups.forEach((grp, gi) => {
        const subMat = matList[grp.materialIndex ?? 0] || matList[0];
        const matProps = extractMaterialProps(subMat);
        const subIndices = indices
          ? indices.slice(grp.start, grp.start + grp.count)
          : Array.from({ length: grp.count }, (_, k) => grp.start + k);
        if (!subIndices || subIndices.length === 0) return;
        parts.push({
          name: `${meshName}_Part${gi + 1}`,
          positions,
          indices: subIndices,
          normals,
          uvs,
          colors,
          skinIndices: gi === 0 ? skinIndices : undefined,
          skinWeights: gi === 0 ? skinWeights : undefined,
          pos: [0, 0, 0],
          rot: [0, 0, 0],
          scale: [1, 1, 1],
          bones: gi === 0 ? bones : undefined,
          ...matProps,
          doubleSided: matProps.doubleSided || flipped,
        });
      });
    } else {
      const matProps = extractMaterialProps(matList[0]);
      parts.push({
        name: meshName,
        positions,
        indices,
        normals,
        uvs,
        colors,
        skinIndices,
        skinWeights,
        pos: [0, 0, 0],
        rot: [0, 0, 0],
        scale: [1, 1, 1],
        bones,
        ...matProps,
        doubleSided: matProps.doubleSided || flipped,
      });
    }
  });

  return { parts, boneMetaMap, autoScale };
}

export async function parseGlbBufferBundle(
  bufferOrText: ArrayBuffer | string,
  fallbackBaseName = 'Imported_GLB'
): Promise<ImportedModelBundle> {
  const { loader, dispose } = createConfiguredGltfLoader();
  try {
    const gltf = await new Promise<{ scene: THREE.Group; animations?: THREE.AnimationClip[] }>((resolve, reject) => {
      loader.parse(bufferOrText, '', resolve, reject);
    });
    const { parts, boneMetaMap, autoScale } = extractMeshesFromGroup(gltf.scene, fallbackBaseName);
    const animation = extractAnimationData(gltf.animations, boneMetaMap, autoScale);
    return { parts, animation };
  } finally {
    dispose();
  }
}

export async function parseGlbBuffer(
  bufferOrText: ArrayBuffer | string,
  fallbackBaseName = 'Imported_GLB'
): Promise<ImportedMeshPart[]> {
  const bundle = await parseGlbBufferBundle(bufferOrText, fallbackBaseName);
  return bundle.parts;
}

export async function parse3DModelFileBundle(file: File): Promise<ImportedModelBundle> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'Model';

  if (ext === 'glb') {
    const buf = await file.arrayBuffer();
    return parseGlbBufferBundle(buf, baseName);
  }
  if (ext === 'gltf') {
    const txt = await file.text();
    return parseGlbBufferBundle(txt, baseName);
  }
  if (ext === 'fbx') {
    const buf = await file.arrayBuffer();
    const fbxGroup = new FBXLoader().parse(buf, '');
    const { parts, boneMetaMap, autoScale } = extractMeshesFromGroup(fbxGroup, baseName);
    const clips = (fbxGroup as unknown as { animations?: THREE.AnimationClip[] }).animations;
    const animation = extractAnimationData(clips, boneMetaMap, autoScale);
    return { parts, animation };
  }
  if (ext === 'obj') {
    const txt = await file.text();
    const grp = new OBJLoader().parse(txt);
    const { parts } = extractMeshesFromGroup(grp, baseName);
    return { parts };
  }
  throw new Error('Formato não suportado. Use .glb, .gltf, .fbx ou .obj');
}

export async function parse3DModelFile(file: File): Promise<ImportedMeshPart[]> {
  const bundle = await parse3DModelFileBundle(file);
  return bundle.parts;
}

export function mapImportedAnimationsToObjectKeyframes(
  bundle: ImportedModelBundle,
  createdObjects: Array<{ id: string; name: string; bones?: BoneNode[] }>,
  makeId: () => string
): ObjectKeyframe[] {
  if (!bundle.animation) return [];
  const out: ObjectKeyframe[] = [];

  for (const nk of bundle.animation.nodeKeyframes) {
    if (nk.isBone) {
      const nkNorm = normalizeTrackToken(nk.nodeName);
      const nkShort = nk.nodeName.includes(':') ? nk.nodeName.split(':').pop()! : nk.nodeName;
      const nkShortNorm = normalizeTrackToken(nkShort);
      for (const obj of createdObjects) {
        const bone = obj.bones?.find(b => {
          const bShort = b.name.includes(':') ? b.name.split(':').pop()! : b.name;
          return (
            b.name === nk.nodeName ||
            normalizeTrackToken(b.name) === nkNorm ||
            normalizeTrackToken(bShort) === nkShortNorm
          );
        });
        if (bone && (nk.rot || nk.pos || nk.scale)) {
          out.push({
            id: makeId(),
            frame: nk.frame,
            targetId: obj.id,
            boneId: bone.id,
            interpolation: 'bezier',
            pos: nk.pos,
            rot: nk.rot,
            scale: nk.scale,
          });
        }
      }
    } else {
      const nkNorm = normalizeTrackToken(nk.nodeName);
      const matchedObj =
        createdObjects.find(o => o.name === nk.nodeName || normalizeTrackToken(o.name) === nkNorm) ||
        (createdObjects.length === 1 && !createdObjects[0].bones?.length ? createdObjects[0] : undefined);
      if (matchedObj) {
        out.push({
          id: makeId(),
          frame: nk.frame,
          targetId: matchedObj.id,
          interpolation: 'bezier',
          pos: nk.pos,
          rot: nk.rot,
          scale: nk.scale,
        });
      }
    }
  }
  return out;
}
