import * as THREE from 'three';
import { BVHLoader } from 'three/addons/loaders/BVHLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type {
  BoneName,
  BoneTransform,
  PoseData,
  ProjectSnapshot,
} from '../types/studio';
import { inferSkeletonBoneName } from './characterPreprocessor';
import {
  createBatchZipBlob,
  sanitizeFileSegment,
  triggerBlobDownload,
} from './studioExporter';

export * from '../engine/deformationSuite';
export * from './studioExporter';

/* -------------------------------------------------------------------------- */
/* 0. Resource Disposal & Shared Loader Utilities                             */
/* -------------------------------------------------------------------------- */

export function disposeObject3DResources(root: THREE.Object3D): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  const seenTex = new Set<THREE.Texture>();

  const collectTexture = (val: unknown) => {
    if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
      seenTex.add(val as THREE.Texture);
    }
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      seenGeos.add(mesh.geometry);
    }
    const matRaw = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    const mats = Array.isArray(matRaw) ? matRaw : matRaw ? [matRaw] : [];
    for (const mat of mats) {
      if (!mat) continue;
      seenMats.add(mat);
      for (const value of Object.values(mat)) {
        collectTexture(value);
      }
    }
  });

  seenTex.forEach((tex) => tex.dispose());
  seenMats.forEach((mat) => mat.dispose());
  seenGeos.forEach((geo) => geo.dispose());
}

export interface SharedThreeLoaders {
  gltf: GLTFLoader;
  fbx: FBXLoader;
  obj: OBJLoader;
  bvh: BVHLoader;
}

let sharedLoadersSingleton: SharedThreeLoaders | null = null;

export function getSharedThreeLoaders(): SharedThreeLoaders {
  if (sharedLoadersSingleton) return sharedLoadersSingleton;
  const draco = new DRACOLoader();
  draco.setDecoderPath('/draco/');
  const ktx2 = new KTX2Loader();
  ktx2.setTranscoderPath('/basis/');
  ktx2.workerConfig = {
    astcSupported: false,
    astcHDRSupported: false,
    etc1Supported: false,
    etc2Supported: false,
    dxtSupported: false,
    bptcSupported: false,
    pvrtcSupported: false,
  };
  const gltf = new GLTFLoader();
  gltf.setDRACOLoader(draco);
  gltf.setKTX2Loader(ktx2);
  gltf.setMeshoptDecoder(MeshoptDecoder);
  sharedLoadersSingleton = {
    gltf,
    fbx: new FBXLoader(),
    obj: new OBJLoader(),
    bvh: new BVHLoader(),
  };
  return sharedLoadersSingleton;
}

export { createBatchZipBlob, sanitizeFileSegment, triggerBlobDownload };

/* -------------------------------------------------------------------------- */
/* 1. Binary .blend Auditor (Blender 2.x–5.3+ Format 17 + Zstandard)          */
/* -------------------------------------------------------------------------- */

export interface BlendAuditReport {
  fileName: string;
  fileSizeBytes: number;
  decompressedBytes: number;
  blenderVersion: string;
  compressed: 'zstd' | 'none';
  pointerSize: 4 | 8;
  meshes: string[];
  objects: string[];
  armatures: string[];
  shapeKeys: string[];
  actions: string[];
  materials: string[];
  images: string[];
  cameras: string[];
  lights: string[];
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  const end = Math.min(bytes.byteLength, start + length);
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function extractBlendIdName(
  bytes: Uint8Array,
  payloadStart: number,
  payloadLen: number,
  prefix: string,
): string {
  const sliceEnd = Math.min(bytes.byteLength, payloadStart + Math.min(payloadLen, 256));
  const raw = readAscii(bytes, payloadStart, sliceEnd - payloadStart);
  const idx = raw.indexOf(prefix);
  if (idx >= 0) {
    let name = '';
    for (let i = idx + prefix.length; i < raw.length; i++) {
      const code = raw.charCodeAt(i);
      if (code === 0) break;
      if (code >= 32 && code <= 126) name += raw[i];
    }
    if (name.trim()) return name.trim();
  }
  const fallback = raw
    .replace(/[^\x20-\x7e]+/g, ' ')
    .trim()
    .slice(0, 40);
  return fallback || `${prefix}_bloco`;
}

export async function inspectBlendFile(
  buffer: ArrayBuffer,
  fileName: string,
): Promise<BlendAuditReport> {
  const raw = new Uint8Array(buffer);
  if (raw.byteLength < 12) {
    throw new Error(`Arquivo ${fileName} é muito pequeno para ser um .blend válido.`);
  }

  const isZstd =
    raw[0] === 0x28 && raw[1] === 0xb5 && raw[2] === 0x2f && raw[3] === 0xfd;

  let bytes: Uint8Array = raw;
  if (isZstd) {
    const { decompress } = await import('fzstd');
    bytes = decompress(raw);
  }

  const magic = readAscii(bytes, 0, 7);
  if (magic !== 'BLENDER') {
    throw new Error(`Assinatura inválida em ${fileName}. Esperado arquivo Blender (.blend).`);
  }

  const headerFormat = readAscii(bytes, 7, 2);
  const isBlender5Header = headerFormat === '17';
  if (/^\d{2}$/.test(headerFormat) && !isBlender5Header) {
    throw new Error(
      `Formato binário Blender ${headerFormat} não suportado em ${fileName}.`,
    );
  }

  const headerSize = isBlender5Header ? 17 : 12;
  if (bytes.byteLength < headerSize) {
    throw new Error(`Cabeçalho Blender incompleto em ${fileName}.`);
  }

  const pointerMarker = readAscii(bytes, isBlender5Header ? 9 : 7, 1);
  const endianMarker = readAscii(bytes, isBlender5Header ? 12 : 8, 1);
  if (!['-', '_'].includes(pointerMarker) || !['v', 'V'].includes(endianMarker)) {
    throw new Error(`Cabeçalho Blender inválido em ${fileName}.`);
  }

  const pointerSize: 4 | 8 = pointerMarker === '-' ? 8 : 4;
  const littleEndian = endianMarker === 'v';
  const rawVer = isBlender5Header
    ? readAscii(bytes, 13, 4)
    : readAscii(bytes, 9, 3);
  if (!/^\d+$/.test(rawVer)) {
    throw new Error(`Versão Blender inválida no cabeçalho de ${fileName}.`);
  }

  const blenderVersion =
    rawVer.length === 4
      ? `${Number(rawVer.slice(0, 2))}.${Number(rawVer.slice(2, 4))}`
      : `${rawVer[0] || '3'}.${rawVer.slice(1)}`;

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const bheadSize = isBlender5Header ? 32 : pointerSize === 8 ? 24 : 20;

  const meshes: string[] = [];
  const objects: string[] = [];
  const armatures: string[] = [];
  const shapeKeys: string[] = [];
  const actions: string[] = [];
  const materials: string[] = [];
  const images: string[] = [];
  const cameras: string[] = [];
  const lights: string[] = [];

  let offset = headerSize;
  let foundEndBlock = false;

  while (offset + bheadSize <= bytes.byteLength) {
    const code = readAscii(bytes, offset, 4).replace(/\0/g, '');
    let len = 0;
    if (isBlender5Header) {
      const blockLength = dv.getBigInt64(offset + 16, littleEndian);
      if (blockLength < 0n || blockLength > BigInt(bytes.byteLength - offset - bheadSize)) {
        throw new Error(`Bloco Blender inválido ou truncado em ${fileName}.`);
      }
      len = Number(blockLength);
    } else {
      len = dv.getInt32(offset + 4, littleEndian);
      if (len < 0 || offset + bheadSize + len > bytes.byteLength) {
        throw new Error(`Bloco Blender inválido ou truncado em ${fileName}.`);
      }
    }

    const payloadStart = offset + bheadSize;
    if (len > 0) {
      if (code === 'ME') meshes.push(extractBlendIdName(bytes, payloadStart, len, 'ME'));
      else if (code === 'OB') objects.push(extractBlendIdName(bytes, payloadStart, len, 'OB'));
      else if (code === 'AR') armatures.push(extractBlendIdName(bytes, payloadStart, len, 'AR'));
      else if (code === 'KE') shapeKeys.push(extractBlendIdName(bytes, payloadStart, len, 'KE'));
      else if (code === 'AC') actions.push(extractBlendIdName(bytes, payloadStart, len, 'AC'));
      else if (code === 'MA') materials.push(extractBlendIdName(bytes, payloadStart, len, 'MA'));
      else if (code === 'IM') {
        const imgName = extractBlendIdName(bytes, payloadStart, len, 'IM');
        if (imgName !== 'Render Result' && imgName !== 'Viewer Node') {
          images.push(imgName);
        }
      } else if (code === 'CA') cameras.push(extractBlendIdName(bytes, payloadStart, len, 'CA'));
      else if (code === 'LA') lights.push(extractBlendIdName(bytes, payloadStart, len, 'LA'));
    }

    if (code === 'ENDB') {
      foundEndBlock = true;
      break;
    }
    offset += bheadSize + len;
  }

  if (!foundEndBlock) {
    throw new Error(`Arquivo Blender incompleto ou sem bloco final ENDB: ${fileName}.`);
  }

  return {
    fileName,
    fileSizeBytes: raw.byteLength,
    decompressedBytes: bytes.byteLength,
    blenderVersion,
    compressed: isZstd ? 'zstd' : 'none',
    pointerSize,
    meshes,
    objects,
    armatures,
    shapeKeys,
    actions,
    materials,
    images,
    cameras,
    lights,
  };
}

/* -------------------------------------------------------------------------- */
/* 2. Equirectangular .hdr IBL Environment Loader                             */
/* -------------------------------------------------------------------------- */

export interface LoadedHdrEnvironment {
  texture: THREE.Texture;
  dispose: () => void;
}

export async function loadHdrEnvironmentTexture(
  renderer: THREE.WebGLRenderer,
  buffer: ArrayBuffer,
): Promise<LoadedHdrEnvironment> {
  const rgbeLoader = new RGBELoader();
  const parsed = rgbeLoader.parse(buffer);
  const rawTex = new THREE.DataTexture(
    parsed.data,
    parsed.width,
    parsed.height,
    THREE.RGBAFormat,
    parsed.type,
  );
  rawTex.mapping = THREE.EquirectangularReflectionMapping;
  rawTex.magFilter = THREE.LinearFilter;
  rawTex.minFilter = THREE.LinearFilter;
  rawTex.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRt = pmrem.fromEquirectangular(rawTex);
  rawTex.dispose();
  pmrem.dispose();

  return {
    texture: envRt.texture,
    dispose: () => {
      envRt.texture.dispose();
      envRt.dispose();
    },
  };
}

export interface HdrInspectSummary {
  width: number;
  height: number;
  hexColor: string;
}

export function inspectHdrBuffer(buffer: ArrayBuffer): HdrInspectSummary {
  const parsed = new RGBELoader().parse(buffer);
  const width = parsed.width ?? 1;
  const height = parsed.height ?? 1;
  const data = parsed.data;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let samples = 0;
  if (data) {
    const totalPixels = Math.max(1, width * height);
    const step = Math.max(1, Math.floor(totalPixels / 1024));
    for (let px = 0; px < totalPixels; px += step) {
      const idx = px * 4;
      if (idx + 2 >= data.length) break;
      rSum += Math.min(1, Number(data[idx]) || 0);
      gSum += Math.min(1, Number(data[idx + 1]) || 0);
      bSum += Math.min(1, Number(data[idx + 2]) || 0);
      samples++;
    }
  }
  const c = new THREE.Color(
    samples > 0 ? rSum / samples : 0.12,
    samples > 0 ? gSum / samples : 0.14,
    samples > 0 ? bSum / samples : 0.18,
  );
  return {
    width,
    height,
    hexColor: `#${c.getHexString()}`,
  };
}

let activeHdrBuffer: { name: string; buffer: ArrayBuffer } | null = null;
const hdrListeners = new Set<() => void>();

export function setCustomHdrEnvironmentBuffer(name: string, buffer: ArrayBuffer | null): void {
  activeHdrBuffer = buffer ? { name, buffer } : null;
  hdrListeners.forEach((fn) => fn());
}

export function getCustomHdrEnvironmentBuffer(): { name: string; buffer: ArrayBuffer } | null {
  return activeHdrBuffer;
}

export function subscribeCustomHdrEnvironment(listener: () => void): () => void {
  hdrListeners.add(listener);
  return () => {
    hdrListeners.delete(listener);
  };
}

/* -------------------------------------------------------------------------- */
/* 3. Universal External Animation Importer (.fbx / .glb / .gltf / .bvh)      */
/* -------------------------------------------------------------------------- */

export interface ImportedExternalClipResult {
  kind: 'animation' | 'character';
  name: string;
  durationFrames: number;
  mappedBones: BoneName[];
  evaluate?: (tNorm: number) => Partial<PoseData>;
}

const FINGER_OR_AUX_BONE =
  /(thumb|index|middle|ring|pinky|finger|toe|ball|eye|jaw|tongue|hair|cloth|ik_|pole|socket_|leaf)/i;
const PROJECT_FPS = 30;
const MAX_BAKED_FRAMES = 300;

function makeBakedPoseEvaluator(
  frames: Partial<Record<BoneName, BoneTransform>>[],
): (tNorm: number) => Partial<PoseData> {
  const last = Math.max(0, frames.length - 1);
  return (tNorm: number) => {
    if (frames.length === 0) return {};
    const t = Math.min(1, Math.max(0, tNorm)) * last;
    const i0 = Math.floor(t);
    const i1 = Math.min(last, i0 + 1);
    const a = t - i0;
    const out: Partial<PoseData> = {};
    const f0 = frames[i0];
    const f1 = frames[i1] ?? f0;

    for (const name of Object.keys(f0) as BoneName[]) {
      const A = f0[name];
      if (!A) continue;
      const B = f1[name] ?? A;
      out[name] = {
        pos: [
          A.pos[0] + (B.pos[0] - A.pos[0]) * a,
          A.pos[1] + (B.pos[1] - A.pos[1]) * a,
          A.pos[2] + (B.pos[2] - A.pos[2]) * a,
        ],
        rot: [
          A.rot[0] + (B.rot[0] - A.rot[0]) * a,
          A.rot[1] + (B.rot[1] - A.rot[1]) * a,
          A.rot[2] + (B.rot[2] - A.rot[2]) * a,
        ],
        scale: [1, 1, 1],
      };
    }
    return out;
  };
}

function getDepth(obj: THREE.Object3D): number {
  let d = 0;
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    d++;
    cur = cur.parent;
  }
  return d;
}

export async function importExternalAnimationClips(
  file: File,
  preloadedBuffer?: ArrayBuffer,
): Promise<ImportedExternalClipResult[]> {
  const lower = file.name.toLowerCase();
  const baseName = file.name.replace(/\.(fbx|glb|gltf|bvh)$/i, '');
  const buffer = preloadedBuffer ?? (await file.arrayBuffer());

  let root: THREE.Object3D | null = null;
  let animations: THREE.AnimationClip[] = [];
  const loaders = getSharedThreeLoaders();

  try {
    if (lower.endsWith('.bvh')) {
      const text = new TextDecoder().decode(buffer);
      const bvh = loaders.bvh.parse(text);
      const group = new THREE.Group();
      const bvhRootBone = bvh.skeleton.bones[0];
      if (bvhRootBone) group.add(bvhRootBone);
      root = group;
      animations = bvh.clip ? [bvh.clip] : [];
    } else if (lower.endsWith('.fbx')) {
      const fbx = loaders.fbx.parse(buffer, '');
      root = fbx;
      animations = fbx.animations ?? [];
    } else if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
      const input: ArrayBuffer | string = lower.endsWith('.gltf')
        ? new TextDecoder().decode(buffer)
        : buffer;
      const gltf = await loaders.gltf.parseAsync(input, '');
      root = gltf.scene;
      animations = gltf.animations ?? [];
    } else {
      throw new Error(`Formato não suportado para animação: ${file.name}`);
    }

    if (!root) return [];

    if (animations.length === 0) {
      let hasMesh = false;
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) hasMesh = true;
      });
      if (hasMesh) {
        return [{ kind: 'character', name: baseName, durationFrames: 60, mappedBones: [] }];
      }
      return [];
    }

    root.updateMatrixWorld(true);
    const boneMap = new Map<BoneName, THREE.Object3D>();
    const candidates: THREE.Object3D[] = [];
    root.traverse((o) => {
      if (
        (o as THREE.Bone).isBone ||
        /hips|pelvis|spine|chest|arm|leg|foot|calf|shin|thigh|hand|neck|head|shoulder|clavicle|joint_/i.test(
          o.name,
        )
      ) {
        candidates.push(o);
      }
    });

    const wp = new THREE.Vector3();
    for (const o of candidates) {
      if (FINGER_OR_AUX_BONE.test(o.name)) continue;
      o.getWorldPosition(wp);
      const mapped = inferSkeletonBoneName(o.name, wp.x);
      if (!mapped) continue;
      const prev = boneMap.get(mapped);
      if (!prev || getDepth(o) < getDepth(prev)) {
        boneMap.set(mapped, o);
      }
    }

    if (boneMap.size < 2) {
      return animations.map((clip, idx) => ({
        kind: 'animation',
        name: clip.name && clip.name !== 'Take 001' ? clip.name : animations.length === 1 ? baseName : `${baseName}_${idx + 1}`,
        durationFrames: Math.max(12, Math.min(MAX_BAKED_FRAMES, Math.round((clip.duration || 1.6) * PROJECT_FPS))),
        mappedBones: [],
      }));
    }

    const rest = new Map<BoneName, { q: THREE.Quaternion; p: THREE.Vector3 }>();
    boneMap.forEach((o, name) => {
      rest.set(name, { q: o.quaternion.clone(), p: o.position.clone() });
    });

    const hips = boneMap.get('Hips');
    const hipsRestY = hips ? Math.abs(hips.position.y) : 1;
    const posScale = hipsRestY > 20 ? 0.01 : lower.endsWith('.bvh') && hipsRestY > 2.5 ? 0.01 : 1;

    const validClips = [...animations]
      .filter((c) => c.duration > 0.02)
      .sort((a, b) => b.duration - a.duration);

    if (validClips.length === 0) {
      return [];
    }

    const mixer = new THREE.AnimationMixer(root);
    const invRest = new THREE.Quaternion();
    const delta = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const results: ImportedExternalClipResult[] = [];

    try {
      validClips.forEach((clip, idx) => {
        const action = mixer.clipAction(clip);
        action.reset().play();

        const durationFrames = Math.max(
          12,
          Math.min(MAX_BAKED_FRAMES, Math.round(clip.duration * PROJECT_FPS)),
        );
        const frames: Partial<Record<BoneName, BoneTransform>>[] = [];

        for (let i = 0; i <= durationFrames; i++) {
          mixer.setTime((i / durationFrames) * clip.duration);
          const f: Partial<Record<BoneName, BoneTransform>> = {};
          boneMap.forEach((o, name) => {
            const r = rest.get(name)!;
            invRest.copy(r.q).invert();
            delta.copy(invRest).multiply(o.quaternion);
            euler.setFromQuaternion(delta, 'XYZ');
            const pos: [number, number, number] =
              name === 'Hips'
                ? [
                    (o.position.x - r.p.x) * posScale,
                    (o.position.y - r.p.y) * posScale,
                    (o.position.z - r.p.z) * posScale,
                  ]
                : [0, 0, 0];
            f[name] = {
              pos,
              rot: [
                THREE.MathUtils.radToDeg(euler.x),
                THREE.MathUtils.radToDeg(euler.y),
                THREE.MathUtils.radToDeg(euler.z),
              ],
              scale: [1, 1, 1],
            };
          });
          frames.push(f);
        }

        action.stop();
        const clipName =
          clip.name && clip.name !== 'Take 001'
            ? clip.name
            : validClips.length === 1
              ? baseName
              : `${baseName}_${idx + 1}`;

        results.push({
          kind: 'animation',
          name: clipName,
          durationFrames,
          mappedBones: [...boneMap.keys()],
          evaluate: makeBakedPoseEvaluator(frames),
        });
      });
    } finally {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    }

    return results;
  } finally {
    if (root) disposeObject3DResources(root);
  }
}

/* Sections 4–6 (Deformation Suite & Studio Exporter) moved to src/engine/deformationSuite.ts and src/three/studioExporter.ts and re-exported above. */

/* -------------------------------------------------------------------------- */
/* 7. .alex3d.zip / .alex3d.json Project Importer                             */
/* -------------------------------------------------------------------------- */

export interface ImportedAlex3dProject {
  projectName: string;
  fps: number;
  activeClipName?: string;
  snapshot?: Partial<ProjectSnapshot>;
  embeddedGlbFile?: File;
}

export async function importAlex3dProject(file: File): Promise<ImportedAlex3dProject> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.alex3d.zip') || lower.endsWith('.zip')) {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const projEntry =
      zip.file('project.alex3d.json') ??
      zip.file('labactions.project.json') ??
      zip.file(/\.alex3d\.json$/i)[0];

    let projectName = file.name.replace(/\.(alex3d\.zip|zip)$/i, '');
    let fps = 30;
    let activeClipName: string | undefined;
    let snapshot: Partial<ProjectSnapshot> | undefined;

    if (projEntry) {
      const parsed = JSON.parse(await projEntry.async('string')) as Record<string, unknown>;
      if (parsed.labActionsSnapshot && typeof parsed.labActionsSnapshot === 'object') {
        snapshot = parsed.labActionsSnapshot as Partial<ProjectSnapshot>;
      } else if (Array.isArray(parsed.keyframes) || Array.isArray(parsed.strips)) {
        snapshot = parsed as Partial<ProjectSnapshot>;
      }
      const tl = parsed.timeline as Record<string, unknown> | undefined;
      if (tl && typeof tl.fps === 'number' && Number.isFinite(tl.fps)) {
        fps = THREE.MathUtils.clamp(tl.fps, 12, 120);
      }
      if (tl && typeof tl.activeClipName === 'string') {
        activeClipName = tl.activeClipName;
      }
      if (snapshot?.name) projectName = snapshot.name;
    }

    const glbEntry = zip.file('modelo.glb') ?? zip.file(/\.glb$/i)[0];
    let embeddedGlbFile: File | undefined;
    if (glbEntry) {
      const glbBytes = await glbEntry.async('arraybuffer');
      embeddedGlbFile = new File([glbBytes], `${sanitizeFileSegment(projectName)}.glb`, {
        type: 'model/gltf-binary',
      });
    }

    return { projectName, fps, activeClipName, snapshot, embeddedGlbFile };
  }

  const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
  if (parsed.labActionsSnapshot && typeof parsed.labActionsSnapshot === 'object') {
    const snap = parsed.labActionsSnapshot as Partial<ProjectSnapshot>;
    return {
      projectName: snap.name || file.name.replace(/\.(alex3d\.json|actionforge|json)$/i, ''),
      fps: snap.fps ?? 30,
      activeClipName: snap.activeClipId,
      snapshot: snap,
    };
  }

  const tl = parsed.timeline as Record<string, unknown> | undefined;
  return {
    projectName:
      (typeof parsed.name === 'string' && parsed.name) ||
      file.name.replace(/\.(alex3d\.json|actionforge|json)$/i, ''),
    fps:
      tl && typeof tl.fps === 'number' && Number.isFinite(tl.fps)
        ? THREE.MathUtils.clamp(tl.fps, 12, 120)
        : typeof parsed.fps === 'number'
          ? THREE.MathUtils.clamp(parsed.fps, 12, 120)
          : 30,
    activeClipName:
      (tl && typeof tl.activeClipName === 'string' && tl.activeClipName) ||
      (typeof parsed.activeClipId === 'string' ? parsed.activeClipId : undefined),
    snapshot: parsed as Partial<ProjectSnapshot>,
  };
}
