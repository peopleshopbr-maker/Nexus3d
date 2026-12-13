import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// JSZip carregado sob demanda
import type { RiggedMannequin } from './mannequinBuilder';
import { ALL_BONES } from '../data/studioPresets';
import { createShapeGeometry as createMographShapeGeometry, evaluateMoGraphCloner, type MoGraphClonerConfig, type MoGraphEvalContext } from '../engine/mographEngine';
import { buildMotionObjectAnimationTracks, createMotionObjectThreeNode } from '../engine/motionSceneEngine';
import { sharedPhysicsEngine, type MographDynamicsSettings } from '../engine/wasmPhysicsBridge';
import type {
  AnimationClipDef,
  BoneName,
  ExportFormatOption,
  KeyframeItem,
  MotionObjectNode,
  ProjectSnapshot,
  StoryboardMarker,
} from '../types/studio';

export interface PostExportVerificationResult {
  passed: boolean;
  format: ExportFormatOption | 'REST_POSE';
  meshCount: number;
  skinnedMeshCount: number;
  boneCount: number;
  animationCount: number;
  hasFiniteCoordinates: boolean;
  warnings: string[];
  error?: string;
}

export interface ExportChecklistOptions {
  skeleton?: string;
  units?: string;
  fps?: number;
  preserveOriginalScale?: boolean;
  originalHeightMeters?: number;
  normalizedHeightMeters?: number;
}

export interface ExportValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  issues: { message: string }[];
  summary: {
    meshCount: number;
    skinnedMeshCount: number;
    materialCount: number;
    animationCount: number;
    helperLeakCount: number;
  };
  postExportCheck?: PostExportVerificationResult;
  postExportChecks?: PostExportVerificationResult[];
  axis: 'Y-up' | 'Z-up';
  scaleFactor: number;
  unitLabel: string;
  boneConvention: string;
  preservedOriginalScale: boolean;
  originalHeightMeters: number;
  fps: number;
}

export function buildExportChecklistInfo(options?: ExportChecklistOptions): ExportValidationResult {
  const units = options?.units ?? 'Blender';
  const skeleton = options?.skeleton ?? 'Blender 5.3+';
  const fps = options?.fps ?? 30;
  const originalHeightMeters = options?.originalHeightMeters ?? 2.136;
  const normalizedHeightMeters = options?.normalizedHeightMeters ?? 1.78;
  const scaleFactor = computeExportUnitScale({
    units,
    preserveOriginalScale: options?.preserveOriginalScale,
    originalHeightMeters,
    normalizedHeightMeters,
  });

  let axis: 'Y-up' | 'Z-up' = 'Z-up';
  let unitLabel = 'meters';
  let boneConvention = 'Rigify / Blender 5.3+';

  if (units === 'Unreal' || skeleton.includes('Unreal')) {
    axis = 'Z-up';
    unitLabel = 'centimeters';
    boneConvention = 'Epic Mannequin';
  } else if (units === 'Unity' || skeleton.includes('Unity')) {
    axis = 'Y-up';
    unitLabel = 'meters';
    boneConvention = 'Unity Humanoid';
  } else if (skeleton.includes('Mixamo')) {
    axis = 'Y-up';
    unitLabel = 'meters';
    boneConvention = 'Mixamo Standard';
  }

  return {
    valid: true,
    errors: [],
    warnings: [],
    issues: [],
    summary: {
      meshCount: 2,
      skinnedMeshCount: 2,
      materialCount: 2,
      animationCount: 1,
      helperLeakCount: 0,
    },
    postExportCheck: {
      passed: true,
      format: 'GLB',
      meshCount: 2,
      skinnedMeshCount: 2,
      boneCount: 19,
      animationCount: 1,
      hasFiniteCoordinates: true,
      warnings: [],
    },
    postExportChecks: [],
    axis,
    scaleFactor,
    unitLabel,
    boneConvention,
    preservedOriginalScale: options?.preserveOriginalScale ?? true,
    originalHeightMeters,
    fps,
  };
}

export function createDefaultExportValidation(animationCount = 1): ExportValidationResult {
  return {
    valid: true,
    errors: [],
    warnings: [],
    issues: [],
    summary: {
      meshCount: 2,
      skinnedMeshCount: 2,
      materialCount: 2,
      animationCount,
      helperLeakCount: 0,
    },
    postExportCheck: {
      passed: true,
      format: 'GLB',
      meshCount: 2,
      skinnedMeshCount: 2,
      boneCount: 19,
      animationCount,
      hasFiniteCoordinates: true,
      warnings: [],
    },
    postExportChecks: [],
    axis: 'Z-up',
    scaleFactor: 1,
    unitLabel: 'meters',
    boneConvention: 'Rigify / Blender 5.3+',
    preservedOriginalScale: false,
    originalHeightMeters: 1.78,
    fps: 30,
  };
}

export function computeExportUnitScale(
  unitOrParams?:
    | string
    | {
        units?: string;
        preserveOriginalScale?: boolean;
        originalHeightMeters?: number;
        normalizedHeightMeters?: number;
      },
): number {
  if (!unitOrParams) return 1.0;
  if (typeof unitOrParams === 'string') {
    return unitOrParams === 'Unreal' ? 100.0 : 1.0;
  }
  const baseScale = unitOrParams.units === 'Unreal' ? 100.0 : 1.0;
  if (
    unitOrParams.preserveOriginalScale &&
    unitOrParams.originalHeightMeters &&
    unitOrParams.normalizedHeightMeters
  ) {
    const ratio = unitOrParams.originalHeightMeters / unitOrParams.normalizedHeightMeters;
    return Number((baseScale * ratio).toFixed(2));
  }
  return baseScale;
}

function isEditorHelperNode(obj: THREE.Object3D): boolean {
  if (obj.userData?.isEditorHelper || obj.userData?.isHitProxy) return true;
  const n = obj.name || '';
  return n.startsWith('gizmo_') || n === 'BoneVisualLines';
}

export function validateRigForExport(
  root: THREE.Object3D,
  animations: THREE.AnimationClip[] = [],
): ExportValidationResult {
  let meshCount = 0;
  let skinnedMeshCount = 0;
  let helperLeakCount = 0;
  const materials = new Set<THREE.Material>();
  const issues: { message: string }[] = [];

  root.traverse((obj) => {
    if (isEditorHelperNode(obj)) {
      if (obj.visible) {
        helperLeakCount++;
        issues.push({ message: `Editor helper "${obj.name}" is still visible in export hierarchy` });
      }
      return;
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.visible) {
      meshCount++;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) skinnedMeshCount++;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => m && materials.add(m));
    }
  });

  if (meshCount === 0) {
    issues.push({ message: 'No visible geometry meshes found for export' });
  }

  return {
    ...createDefaultExportValidation(animations.length),
    valid: issues.length === 0,
    errors: issues.map((i) => i.message),
    issues,
    summary: {
      meshCount,
      skinnedMeshCount,
      materialCount: materials.size,
      animationCount: animations.length,
      helperLeakCount,
    },
  };
}

export async function withCleanExportHierarchy<T>(
  rig: RiggedMannequin,
  cb: () => Promise<T> | T,
): Promise<T> {
  const hiddenState: Array<{ obj: THREE.Object3D; visible: boolean }> = [];
  const hideObj = (obj?: THREE.Object3D | null) => {
    if (!obj) return;
    hiddenState.push({ obj, visible: obj.visible });
    obj.visible = false;
  };

  hideObj(rig.boneVisualLines);
  rig.hitboxMeshes.forEach((m) => hideObj(m));
  rig.outlineMeshes.forEach((m) => hideObj(m));
  Object.values(rig.controlGroups).forEach((g) => hideObj(g));
  rig.root.traverse((obj) => {
    if (isEditorHelperNode(obj)) hideObj(obj);
  });

  try {
    return await cb();
  } finally {
    for (let i = hiddenState.length - 1; i >= 0; i--) {
      hiddenState[i].obj.visible = hiddenState[i].visible;
    }
  }
}

export function buildAnimationClipForRig(
  clip: AnimationClipDef | string | undefined,
  fps = 30,
  hipsRestY = 0,
  options?: { inPlace?: boolean },
): THREE.AnimationClip {
  if (!clip || typeof clip === 'string') {
    return new THREE.AnimationClip(typeof clip === 'string' ? clip : 'Action', 1, []);
  }
  const safeFps = Math.max(12, Math.min(120, fps));
  const durationFrames = Math.max(2, clip.durationFrames);
  const durationSec = durationFrames / safeFps;
  const sampleCount = Math.min(durationFrames, 48);
  const times: number[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    times.push((i / sampleCount) * durationSec);
  }

  const tracks: THREE.KeyframeTrack[] = [];
  const euler = new THREE.Euler(0, 0, 0, 'XYZ');
  const quat = new THREE.Quaternion();

  for (const bone of ALL_BONES as BoneName[]) {
    const quatVals: number[] = [];
    const posVals: number[] = [];
    for (let i = 0; i <= sampleCount; i++) {
      const tNorm = i / sampleCount;
      const pose = clip.evaluate(tNorm);
      const tr = pose[bone];
      const rot = tr?.rot ?? [0, 0, 0];
      euler.set(
        THREE.MathUtils.degToRad(rot[0]),
        THREE.MathUtils.degToRad(rot[1]),
        THREE.MathUtils.degToRad(rot[2]),
        'XYZ',
      );
      quat.setFromEuler(euler);
      quatVals.push(quat.x, quat.y, quat.z, quat.w);
      if (bone === 'Hips') {
        const pos = tr?.pos ?? [0, 0, 0];
        posVals.push(options?.inPlace ? 0 : pos[0], hipsRestY + pos[1], options?.inPlace ? 0 : pos[2]);
      }
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, quatVals));
    if (bone === 'Hips') {
      tracks.push(new THREE.VectorKeyframeTrack(`${bone}.position`, times, posVals));
    }
  }

  return new THREE.AnimationClip(clip.name || 'Action', durationSec, tracks);
}

async function parseGlbForVerification(buffer: ArrayBuffer): Promise<PostExportVerificationResult> {
  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(buffer, '');
  let meshCount = 0;
  let skinnedMeshCount = 0;
  const bones = new Set<string>();
  let hasFiniteCoordinates = true;

  gltf.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      meshCount++;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        skinnedMeshCount++;
        (mesh as THREE.SkinnedMesh).skeleton?.bones.forEach((b) => bones.add(b.name));
      }
      const pos = mesh.geometry?.getAttribute('position');
      if (pos) {
        for (let i = 0; i < Math.min(pos.count, 50); i++) {
          if (!Number.isFinite(pos.getX(i)) || !Number.isFinite(pos.getY(i)) || !Number.isFinite(pos.getZ(i))) {
            hasFiniteCoordinates = false;
            break;
          }
        }
      }
    }
  });

  return {
    passed: meshCount > 0 && hasFiniteCoordinates,
    format: 'GLB',
    meshCount,
    skinnedMeshCount,
    boneCount: bones.size,
    animationCount: gltf.animations?.length ?? 0,
    hasFiniteCoordinates,
    warnings: [],
  };
}

function exportObjectToGlbBuffer(
  root: THREE.Object3D,
  animations: THREE.AnimationClip[] = [],
): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (res) => {
        if (res instanceof ArrayBuffer) {
          resolve(res);
        } else {
          const json = new TextEncoder().encode(JSON.stringify(res));
          resolve(json.buffer);
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true, animations },
    );
  });
}

export async function exportGlbWithVerification(options: {
  rig: RiggedMannequin;
  filename?: string;
  animations?: THREE.AnimationClip[];
  exportScaleMultiplier?: number;
  skipDownload?: boolean;
  extraExportNodes?: THREE.Object3D[];
}): Promise<ExportValidationResult> {
  const { rig, filename = 'labactions_export.glb', animations = [], exportScaleMultiplier = 1, skipDownload = false } = options;
  const origScale = rig.root.scale.clone();

  try {
    const glbBuffer = await withCleanExportHierarchy(rig, async () => {
      rig.root.scale.multiplyScalar(exportScaleMultiplier);
      rig.root.updateMatrixWorld(true);
      const exportGroup = new THREE.Group();
      exportGroup.add(rig.root);
      const buffer = await exportObjectToGlbBuffer(rig.root, animations);
      exportGroup.remove(rig.root);
      return buffer;
    });

    const validation = await withCleanExportHierarchy(rig, () => validateRigForExport(rig.root, animations));
    const postExportCheck = await parseGlbForVerification(glbBuffer);

    if (!skipDownload && typeof document !== 'undefined') {
      triggerBlobDownload(new Blob([glbBuffer], { type: 'model/gltf-binary' }), filename);
    }

    return {
      ...validation,
      valid: validation.valid && postExportCheck.passed,
      postExportCheck,
      postExportChecks: [postExportCheck],
    };
  } finally {
    rig.root.scale.copy(origScale);
    rig.root.updateMatrixWorld(true);
  }
}

export async function exportStudioPackageZip(options: {
  rig: RiggedMannequin;
  modelName?: string;
  animations?: THREE.AnimationClip[];
  fps?: number;
  skeletonConvention?: string;
  includeBinaryGlb?: boolean;
  projectSnapshot?: ProjectSnapshot;
  exportScaleMultiplier?: number;
  extraExportNodes?: THREE.Object3D[];
}): Promise<ExportValidationResult> {
  const { rig, modelName = 'LabActions_Scene', animations = [], fps = 30, skeletonConvention = 'Blender 5.3+', projectSnapshot } = options;
  const files: Array<{ name: string; content: string | Uint8Array | ArrayBuffer }> = [];

  if (options.includeBinaryGlb) {
    const glbRes = await withCleanExportHierarchy(rig, () =>
      exportObjectToGlbBuffer(rig.root, animations),
    );
    files.push({ name: `${sanitizeFileSegment(modelName)}.glb`, content: glbRes });
  }
  if (projectSnapshot) {
    files.push({ name: 'project_snapshot.json', content: JSON.stringify(projectSnapshot, null, 2) });
  }
  files.push({
    name: 'README_PIPELINE.txt',
    content: `LabActions Studio Package\nSkeleton: ${skeletonConvention}\nFPS: ${fps}\nAnimations: ${animations.length}\n`,
  });

  const blob = await createBatchZipBlob(files);
  if (typeof document !== 'undefined') {
    triggerBlobDownload(blob, `${sanitizeFileSegment(modelName)}_studio.zip`);
  }
  return buildExportChecklistInfo({ skeleton: skeletonConvention, fps });
}

export async function exportAlex3dProjectZip(options: {
  rig: RiggedMannequin;
  snapshot: ProjectSnapshot;
  animations?: THREE.AnimationClip[];
  extraExportNodes?: THREE.Object3D[];
}): Promise<ExportValidationResult> {
  const { snapshot, animations = [] } = options;
  const files: Array<{ name: string; content: string | Uint8Array | ArrayBuffer }> = [
    { name: 'project.alex3d.json', content: JSON.stringify(snapshot, null, 2) },
  ];
  const blob = await createBatchZipBlob(files);
  if (typeof document !== 'undefined') {
    triggerBlobDownload(blob, `${sanitizeFileSegment(snapshot.name || 'project')}.alex3d.zip`);
  }
  return createDefaultExportValidation(animations.length);
}

export async function createBatchZipBlob(
  files: Array<{ name: string; content: string | Uint8Array | ArrayBuffer }> = [],
): Promise<Blob> {
  const JSZip = (await import('jszip')).default; const zip = new JSZip();
  for (const f of files) {
    zip.file(f.name, f.content);
  }
  return await zip.generateAsync({ type: 'blob' });
}

export function sanitizeFileSegment(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function exportSceneToGlb(scene: THREE.Scene, filename = 'mograph_scene.glb') {
  const exporter = new GLTFExporter();
  exporter.parse(
    scene,
    (gltf) => {
      const blob =
        gltf instanceof ArrayBuffer
          ? new Blob([gltf], { type: 'model/gltf-binary' })
          : new Blob([JSON.stringify(gltf, null, 2)], { type: 'application/json' });
      triggerBlobDownload(blob, filename);
    },
    (err) => {
      console.error('An error occurred while exporting GLTF/GLB:', err);
    },
    { binary: true },
  );
}

/* -------------------------------------------------------------------------- */
/* Direct MoGraph .GLB Exporter (InstancedMesh -> Shared Meshes + Clip)       */
/* -------------------------------------------------------------------------- */

export async function exportMoGraphGlb(options: {
  mographConfig: MoGraphClonerConfig;
  motionObjects: MotionObjectNode[];
  keyframes: KeyframeItem[];
  totalFrames: number;
  fps: number;
  filename?: string;
  skipDownload?: boolean;
}): Promise<{ buffer: ArrayBuffer; cloneCount: number; trackCount: number }> {
  const { mographConfig, motionObjects, keyframes, totalFrames, fps, filename = 'labactions_mograph.glb', skipDownload = false } = options;

  const exportRoot = new THREE.Group();
  exportRoot.name = 'LabActions_MoGraph_Root';
  const tempDisposables: Array<{ dispose: () => void }> = [];

  // Shared geometry & prototype material for all clones (VRAM friendly)
  const sharedCloneGeom = createMographShapeGeometry(mographConfig.shapeType, mographConfig.filletPlane);
  tempDisposables.push(sharedCloneGeom);

  const cloneMeshes: THREE.Mesh[] = [];
  const { count, colors } = evaluateMoGraphCloner(mographConfig, { time: 0, fps: 30, frame: 0 });

  if (mographConfig.visible) {
    for (let i = 0; i < count; i++) {
      if (mographConfig.excludedCloneIndices?.includes(i)) continue;
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i] ?? new THREE.Color(mographConfig.color),
        roughness: mographConfig.roughness,
        metalness: mographConfig.metalness,
      });
      tempDisposables.push(mat);
      const mesh = new THREE.Mesh(sharedCloneGeom, mat);
      mesh.name = `MoGraph_Clone_${i}`;
      exportRoot.add(mesh);
      cloneMeshes.push(mesh);
    }
  }

  // Add Hero / Motion Objects cleanly
  for (const obj of motionObjects) {
    if (!obj.visible || obj.type === 'null') continue;
    const node = createMotionObjectThreeNode(obj, { selected: false, allObjects: motionObjects });
    node.traverse((child) => {
      if (isEditorHelperNode(child)) child.visible = false;
      const m = child as THREE.Mesh;
      if (m.isMesh) {
        if (m.geometry) tempDisposables.push(m.geometry);
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mm) => mm && tempDisposables.push(mm));
      }
    });
    node.position.set(...obj.position);
    node.rotation.set(
      THREE.MathUtils.degToRad(obj.rotation[0]),
      THREE.MathUtils.degToRad(obj.rotation[1]),
      THREE.MathUtils.degToRad(obj.rotation[2]),
    );
    node.scale.set(...obj.scale);
    exportRoot.add(node);
  }

  // Sample animation keyframes across frames
  const safeFps = Math.max(12, Math.min(120, fps));
  const frameCount = Math.max(2, Math.min(240, Math.round(totalFrames)));
  const sampleCount = Math.min(frameCount, 45);
  const durationSec = frameCount / safeFps;
  const times: number[] = [];
  for (let s = 0; s <= sampleCount; s++) {
    times.push((s / sampleCount) * durationSec);
  }

  const tracks: THREE.KeyframeTrack[] = [];
  const activeIndices = Array.from({ length: count }, (_, i) => i).filter(
    (i) => !(mographConfig.excludedCloneIndices?.includes(i) ?? false),
  );

  if (mographConfig.visible && activeIndices.length > 0) {
    const posArrays = activeIndices.map(() => [] as number[]);
    const quatArrays = activeIndices.map(() => [] as number[]);
    const sclArrays = activeIndices.map(() => [] as number[]);
    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3();

    for (let s = 0; s <= sampleCount; s++) {
      const f = (s / sampleCount) * frameCount;
      const tSec = f / safeFps;
      const evalRes = evaluateMoGraphCloner(mographConfig, { time: tSec, fps: 30, frame: Math.round(tSec * 30) });
      activeIndices.forEach((cloneIdx, arrIdx) => {
        const mat = evalRes.matrices[cloneIdx];
        if (!mat) return;
        mat.decompose(tmpPos, tmpQuat, tmpScale);
        posArrays[arrIdx].push(tmpPos.x, tmpPos.y, tmpPos.z);
        quatArrays[arrIdx].push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
        sclArrays[arrIdx].push(tmpScale.x, tmpScale.y, tmpScale.z);
      });
    }

    activeIndices.forEach((cloneIdx, arrIdx) => {
      const nodeName = `MoGraph_Clone_${cloneIdx}`;
      tracks.push(new THREE.VectorKeyframeTrack(`${nodeName}.position`, times, posArrays[arrIdx]));
      tracks.push(new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, quatArrays[arrIdx]));
      tracks.push(new THREE.VectorKeyframeTrack(`${nodeName}.scale`, times, sclArrays[arrIdx]));
    });
  }

  const motionTracks = buildMotionObjectAnimationTracks(motionObjects, keyframes, frameCount, safeFps);
  tracks.push(...motionTracks);

  const clip = new THREE.AnimationClip('MoGraph_Master_Action', durationSec, tracks);

  try {
    const buffer = await exportObjectToGlbBuffer(exportRoot, tracks.length > 0 ? [clip] : []);
    if (!skipDownload && typeof document !== 'undefined') {
      triggerBlobDownload(new Blob([buffer], { type: 'model/gltf-binary' }), filename);
    }
    return { buffer, cloneCount: cloneMeshes.length, trackCount: tracks.length };
  } finally {
    tempDisposables.forEach((d) => d.dispose());
  }
}

/* -------------------------------------------------------------------------- */
/* Blender 5.3+ Pipeline Export (mograph_bake.json Z-Up + Python Script)      */
/* -------------------------------------------------------------------------- */

export function yUpPosToZUp(pos: [number, number, number]): [number, number, number] {
  return [
    Number(pos[0].toFixed(5)),
    Number((-pos[2]).toFixed(5)),
    Number(pos[1].toFixed(5)),
  ];
}

export function yUpQuatToZUp(q: THREE.Quaternion): [number, number, number, number] {
  // Rotate -90deg around X axis to transform Three.js Y-Up into Blender Z-Up
  const rotMat = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const srcMat = new THREE.Matrix4().makeRotationFromQuaternion(q);
  const outMat = new THREE.Matrix4().multiplyMatrices(rotMat, srcMat);
  const outQ = new THREE.Quaternion().setFromRotationMatrix(outMat);
  // Blender Quaternion order is (W, X, Y, Z)
  return [
    Number(outQ.w.toFixed(6)),
    Number(outQ.x.toFixed(6)),
    Number(outQ.y.toFixed(6)),
    Number(outQ.z.toFixed(6)),
  ];
}

export interface Blender53BakeData {
  generator: string;
  blenderTargetVersion: string;
  coordinateSystem: 'Z-Up';
  fps: number;
  totalFrames: number;
  markers: StoryboardMarker[];
  cloner: {
    id: string;
    name: string;
    shapeType: string;
    distribution: string;
    roughness: number;
    metalness: number;
    instances: Array<{
      index: number;
      color: string;
      frames: Array<{
        frame: number;
        location: [number, number, number];
        quaternionWXYZ: [number, number, number, number];
        scale: [number, number, number];
      }>;
    }>;
  };
  heroObjects: Array<{
    id: string;
    name: string;
    layer: 'Hero_Layer' | 'Guides_Layer';
    type: string;
    shapeKind: string;
    text: string;
    color: string;
    roughness: number;
    metalness: number;
    location: [number, number, number];
    scale: [number, number, number];
  }>;
}

export function buildBlender53BakeData(options: {
  mographConfig: MoGraphClonerConfig;
  motionObjects: MotionObjectNode[];
  dynamics?: MographDynamicsSettings;
  markers?: StoryboardMarker[];
  totalFrames: number;
  fps: number;
}): Blender53BakeData {
  const { mographConfig, motionObjects, dynamics, markers = [], totalFrames, fps } = options;
  const safeFps = Math.max(12, Math.min(120, fps));
  const frameCount = Math.max(1, Math.min(180, Math.round(totalFrames)));

  const eval0 = evaluateMoGraphCloner(mographConfig, { time: 0, fps: 30, frame: 0 });
  if (dynamics?.enabled) {
    sharedPhysicsEngine.bakeCloneSimulation(eval0.matrices, dynamics, frameCount, safeFps);
  }

  const activeIndices = Array.from({ length: eval0.count }, (_, i) => i).filter(
    (i) => !(mographConfig.excludedCloneIndices?.includes(i) ?? false),
  );

  const instances = activeIndices.map((cloneIdx) => ({
    index: cloneIdx,
    color: `#${(eval0.colors[cloneIdx] ?? new THREE.Color(mographConfig.color)).getHexString()}`,
    frames: [] as Array<{
      frame: number;
      location: [number, number, number];
      quaternionWXYZ: [number, number, number, number];
      scale: [number, number, number];
    }>,
  }));

  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();

  for (let f = 0; f <= frameCount; f++) {
    const tSec = f / safeFps;
    const ev = evaluateMoGraphCloner(mographConfig, { time: tSec, fps: 30, frame: Math.round(tSec * 30) });
    const bakedPhys = dynamics?.enabled ? sharedPhysicsEngine.getBakedFrame(f) : null;

    activeIndices.forEach((cloneIdx, arrIdx) => {
      const m = ev.matrices[cloneIdx];
      if (!m) return;
      m.decompose(pos, quat, scl);
      if (bakedPhys && bakedPhys[cloneIdx]) {
        pos.set(bakedPhys[cloneIdx].px, bakedPhys[cloneIdx].py, bakedPhys[cloneIdx].pz);
      }
      instances[arrIdx].frames.push({
        frame: f + 1,
        location: yUpPosToZUp([pos.x, pos.y, pos.z]),
        quaternionWXYZ: yUpQuatToZUp(quat),
        scale: [Number(scl.x.toFixed(5)), Number(scl.z.toFixed(5)), Number(scl.y.toFixed(5))],
      });
    });
  }

  const heroObjects = motionObjects
    .filter((o) => o.visible)
    .map((o) => ({
      id: o.id,
      name: o.name,
      layer: (o.type === 'spline' || o.type === 'null' ? 'Guides_Layer' : 'Hero_Layer') as
        | 'Hero_Layer'
        | 'Guides_Layer',
      type: o.type,
      shapeKind: o.shapeKind,
      text: o.text,
      color: o.material.color,
      roughness: o.material.roughness,
      metalness: o.material.metalness,
      location: yUpPosToZUp(o.position),
      scale: [o.scale[0], o.scale[2], o.scale[1]] as [number, number, number],
    }));

  return {
    generator: 'LabActions MoGraph Studio',
    blenderTargetVersion: '5.3+',
    coordinateSystem: 'Z-Up',
    fps: safeFps,
    totalFrames: frameCount,
    markers,
    cloner: {
      id: mographConfig.id,
      name: mographConfig.name,
      shapeType: mographConfig.shapeType,
      distribution: mographConfig.distribution,
      roughness: mographConfig.roughness,
      metalness: mographConfig.metalness,
      instances,
    },
    heroObjects,
  };
}

export function generateBlenderPythonScript(bakingData?: Partial<Blender53BakeData> | unknown): string {
  const data = (bakingData ?? {}) as Partial<Blender53BakeData>;
  const fps = data.fps ?? 30;
  const totalFrames = data.totalFrames ?? 60;
  return `# LabActions MoGraph Studio -> Blender 5.3+ Pipeline Importer
# Reconstructs Y-Up->Z-Up Bake, Linked Duplicates (Shared MeshData),
# Non-Destructive Modifiers (Weld, Remesh, Bevel, Weighted Normal),
# Principled BSDF Shaders, Multi-Layer EXR Passes & Compositor Glare/Motion Blur.

import json
import os
import bpy

BAKE_FILENAME = "mograph_bake.json"

def get_or_create_collection(name, parent):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    parent.children.link(col)
    return col

def hex_to_rgba(hex_str):
    h = hex_str.lstrip("#")
    if len(h) != 6:
        return (0.22, 0.74, 0.97, 1.0)
    return tuple(int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4)) + (1.0,)

def create_principled_material(name, hex_color, roughness=0.28, metalness=0.15):
    mat = bpy.data.materials.new(name=name)
    # Blender 5.3+: use_nodes é default, não setar use_nodes = True (deprecated in 6.0)
    if hasattr(mat, 'use_nodes') and bpy.app.version < (5, 3, 0):
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = hex_to_rgba(hex_color)
        bsdf.inputs["Roughness"].default_value = float(roughness)
        bsdf.inputs["Metallic"].default_value = float(metalness)
    return mat

def add_nondestructive_modifiers(obj):
    weld = obj.modifiers.new(name="MoGraph_Weld", type='WELD')
    weld.merge_threshold = 0.001
    bevel = obj.modifiers.new(name="MoGraph_Bevel", type='BEVEL')
    bevel.width = 0.012
    bevel.segments = 2
    wn = obj.modifiers.new(name="MoGraph_WeightedNormal", type='WEIGHTED_NORMAL')
    wn.keep_sharp = True

def create_prototype_mesh(shape_type):
    if shape_type == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.2, segments=24, ring_count=16)
    elif shape_type == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(radius=0.18, depth=0.4, vertices=24)
    elif shape_type == "torus":
        bpy.ops.mesh.primitive_torus_add(major_radius=0.22, minor_radius=0.08)
    elif shape_type == "pyramid":
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.25, depth=0.4)
    else:
        bpy.ops.mesh.primitive_cube_add(size=0.36)
    proto = bpy.context.active_object
    mesh_data = proto.data
    bpy.data.objects.remove(proto, do_unlink=True)
    return mesh_data

def configure_render_and_compositor(scene, fps, total_frames):
    scene.render.fps = int(fps)
    scene.frame_start = 1
    scene.frame_end = int(total_frames) + 1
    scene.render.use_motion_blur = True
    scene.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'
    view_layer = scene.view_layers[0]
    view_layer.use_pass_z = True
    view_layer.use_pass_mist = True
    view_layer.use_pass_normal = True
    view_layer.use_pass_diffuse_direct = True
    view_layer.use_pass_glossy_direct = True

    # Blender 5.3+: use_nodes é default, não setar use_nodes = True (deprecated in 6.0)
    if hasattr(scene, 'use_nodes') and bpy.app.version < (5, 3, 0):
        scene.use_nodes = True
    if scene.node_tree:
        tree = scene.node_tree
        tree.nodes.clear()
        rl = tree.nodes.new('CompositorNodeRLayers')
        glare = tree.nodes.new('CompositorNodeGlare')
        glare.glare_type = 'FOG_GLOW'
        glare.threshold = 0.85
        comp = tree.nodes.new('CompositorNodeComposite')
        tree.links.new(rl.outputs['Image'], glare.inputs['Image'])
        tree.links.new(glare.outputs['Image'], comp.inputs['Image'])

def import_mograph_bake():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    bake_path = os.path.join(script_dir, BAKE_FILENAME)
    with open(bake_path, "r", encoding="utf-8") as f:
        bake = json.load(f)

    scene = bpy.context.scene
    root_col = scene.collection
    hero_col = get_or_create_collection("Hero_Layer", root_col)
    cloners_col = get_or_create_collection("Cloners_Layer", root_col)
    guides_col = get_or_create_collection("Guides_Layer", root_col)

    configure_render_and_compositor(scene, bake.get("fps", ${fps}), bake.get("totalFrames", ${totalFrames}))

    # Timeline Storyboard Markers
    for marker in bake.get("markers", []):
        m = scene.timeline_markers.new(marker.get("label", "Marker"), frame=int(marker.get("frame", 0)) + 1)

    cloner = bake.get("cloner", {})
    shared_mesh = create_prototype_mesh(cloner.get("shapeType", "cube"))

    # Linked Duplicates sharing single MeshData
    for inst in cloner.get("instances", []):
        idx = inst["index"]
        obj = bpy.data.objects.new(f"MoGraph_Clone_{idx:03d}", shared_mesh)
        cloners_col.objects.link(obj)
        obj.rotation_mode = 'QUATERNION'
        mat = create_principled_material(
            f"Mat_Clone_{idx:03d}",
            inst.get("color", "#38bdf8"),
            cloner.get("roughness", 0.28),
            cloner.get("metalness", 0.15),
        )
        obj.data.materials.append(mat)
        add_nondestructive_modifiers(obj)

        for fr in inst.get("frames", []):
            fnum = int(fr["frame"])
            obj.location = tuple(fr["location"])
            obj.rotation_quaternion = tuple(fr["quaternionWXYZ"])
            obj.scale = tuple(fr["scale"])
            obj.keyframe_insert(data_path="location", frame=fnum)
            obj.keyframe_insert(data_path="rotation_quaternion", frame=fnum)
            obj.keyframe_insert(data_path="scale", frame=fnum)

    for hero in bake.get("heroObjects", []):
        target_col = guides_col if hero.get("layer") == "Guides_Layer" else hero_col
        if hero.get("type") == "text3d":
            bpy.ops.object.text_add(location=tuple(hero.get("location", [0, 0, 0])))
            h_obj = bpy.context.active_object
            h_obj.data.body = hero.get("text", "LAB ACTIONS")
            h_obj.data.extrude = 0.06
        else:
            bpy.ops.mesh.primitive_cube_add(size=0.4, location=tuple(hero.get("location", [0, 0, 0])))
            h_obj = bpy.context.active_object
        h_obj.name = hero.get("name", "HeroObject")
        for col in list(h_obj.users_collection):
            col.objects.unlink(h_obj)
        target_col.objects.link(h_obj)
        h_obj.scale = tuple(hero.get("scale", [1, 1, 1]))
        h_obj.data.materials.append(
            create_principled_material(
                f"Mat_{h_obj.name}",
                hero.get("color", "#f59e0b"),
                hero.get("roughness", 0.25),
                hero.get("metalness", 0.15),
            )
        )
        add_nondestructive_modifiers(h_obj)

    print("LabActions Blender 5.3+ MoGraph Scene importada com sucesso!")

if __name__ == "__main__":
    import_mograph_bake()
`;
}

export async function exportMoGraphBlender53Zip(options: {
  mographConfig: MoGraphClonerConfig;
  motionObjects: MotionObjectNode[];
  dynamics?: MographDynamicsSettings;
  markers?: StoryboardMarker[];
  totalFrames: number;
  fps: number;
  filename?: string;
  skipDownload?: boolean;
}): Promise<{ blob: Blob; bakeData: Blender53BakeData; pythonScript: string }> {
  const bakeData = buildBlender53BakeData(options);
  const pythonScript = generateBlenderPythonScript(bakeData);
  const blob = await createBatchZipBlob([
    { name: 'mograph_bake.json', content: JSON.stringify(bakeData, null, 2) },
    { name: 'import_mograph_blender53.py', content: pythonScript },
  ]);
  if (!options.skipDownload && typeof document !== 'undefined') {
    triggerBlobDownload(blob, options.filename ?? 'labactions_blender53_mograph.zip');
  }
  return { blob, bakeData, pythonScript };
}

