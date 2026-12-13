import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  ACTION_CROUCH_POSE,
  ALL_BONES,
  ANIMATION_CLIPS,
  DEFAULT_CHARACTERS,
  POSE_PRESETS,
  PRIMARY_BONE_COUNT,
  SKELETON_53_BONES,
  SKELETON_CHANNEL_COUNT,
  createNeutralPose,
  mergePose,
} from '../src/data/studioPresets';
import {
  autoSmartBlendStrips,
  clampBoneRotation,
  evaluateFullPoseAtFrame,
  mirrorPose,
  restoreAnimationBackup,
  serializeAnimationBackup,
  solveTwoBoneIK,
} from '../src/engine/animationEngine';
import {
  auditAndRepairFinalSkinWeights,
  inferSkeletonBoneName,
  sanitizeTopologyAndNormals,
  validateAndRemapSkinWeights,
} from '../src/three/characterPreprocessor';
import { createRiggedMannequin } from '../src/three/mannequinBuilder';
import {
  createBatchZipBlob,
  getSharedThreeLoaders,
  inspectBlendFile,
  runRigDeformationSuite,
  validateRigForExport,
  withCleanExportHierarchy,
} from '../src/three/al3dExternalAdapter';
import { getHonestLabel } from '../src/i18n/honestLabels';
import { TRANSLATIONS, translate } from '../src/i18n/translations';
import { deriveStepperState, StepperSignals } from '../src/engine/stepperState';
import {
  TheatreProject,
  bezierEasingValue,
  easingFromPreset,
  formatTimecode,
  types,
} from '../src/theatre/core/AnimationEngine';
import {
  applyRedoSnapshot,
  applyUndoSnapshot,
  commitRevisionForDeformationTests,
  commitRevisionForExport,
  createInitialRevisionState,
  pushHistorySnapshot,
  type StudioHistorySnapshot,
  type UndoRedoStackState,
} from '../src/engine/revisionHistory';
import {
  MotionGenClient,
  MotionGenClientError,
  analyzeSomaBoneMapping,
  detectTargetRigKind,
  retargetSomaMotionWithReport,
} from '../src/services/motionGenClient';
import {
  buildExportChecklistInfo,
  buildBlender53BakeData,
  computeExportUnitScale,
  exportGlbWithVerification,
  exportMoGraphBlender53Zip,
  exportMoGraphGlb,
  generateBlenderPythonScript,
  yUpPosToZUp,
  yUpQuatToZUp,
} from '../src/three/studioExporter';
import { DEFAULT_MOGRAPH_CLONER } from '../src/engine/mographEngine';
import {
  EMBEDDING_MODEL_OPTIONS,
  GEMINI_MODELS,
  IMAGE_MODEL_OPTIONS,
  LEGACY_GEMINI_MODEL_ALIASES,
  TEXT_MODEL_OPTIONS,
  getDefaultModel,
  isKnownGeminiModelId,
  normalizeGeminiModelId,
} from '../src/config/geminiModels';
import {
  buildGeminiGenerateUrl,
  detectActionTrigger,
  resolveGeminiGenerateEndpoint,
  resolveProviderEndpoint,
} from '../src/modules/llm/client';
import { BUILTIN_MOGRAPH_PRESETS } from '../src/library/animationPresets';
import { computeBooleanGeometry } from '../src/engine/booleanEngine';
import { createDefaultSplineConfig, createSplineGeometry } from '../src/engine/vectorSplineEngine';
import { DEFAULT_MOGRAPH_DYNAMICS, WasmPhysicsEngine } from '../src/engine/wasmPhysicsBridge';
import {
  addMotionObjectInState,
  commitPreInteractionSnapshot,
  deleteMotionObjectInState,
  detachMographCloneInState,
  duplicateMotionObjectInState,
  isTextEditingTarget,
  performObjectRedo,
  performObjectUndo,
  resolveKeyboardShortcutAction,
  updateMotionObjectInState,
  type ObjectEditorState,
} from '../src/engine/objectEditorActions';
import type { I18nKey } from '../src/i18n/types';
import type { AdjustSettings, CharacterAsset, PlaySettings, TimelineTrack } from '../src/types/studio';

const DEFAULT_ADJUST: AdjustSettings = {
  armsVertical: 0,
  armsHorizontal: 0,
  posture: 0,
  chestVertical: 0,
  chestHorizontal: 0,
  headVertical: 0,
  headHorizontal: 0,
  speed: 1,
  gravityWeight: 0,
  secondaryMotion: 0,
};

const DEFAULT_PLAY: PlaySettings = {
  loop: true,
  reverse: false,
  mirror: false,
  inPlaceX: false,
  inPlaceY: false,
  inPlaceZ: false,
  inPlaceYaw: false,
  footLock: false,
  followCurrentFrame: false,
  speed: 1,
  reverseOrigin: false,
  frameByFrame: false,
};

const BASE_TRACK: TimelineTrack = {
  id: 'track-base',
  name: 'Base',
  isBase: true,
  muted: false,
  solo: false,
  weight: 1,
  mask: {
    head: { enabled: true, weight: 1 },
    torso: { enabled: true, weight: 1 },
    leftArm: { enabled: true, weight: 1 },
    rightArm: { enabled: true, weight: 1 },
    leftLeg: { enabled: true, weight: 1 },
    rightLeg: { enabled: true, weight: 1 },
  },
};

function testPresetsAndCharacterConfig() {
  assert.equal(DEFAULT_CHARACTERS.length, 1, 'DEFAULT_CHARACTERS must contain only the default UE5 GLB character');
  assert.equal(DEFAULT_CHARACTERS[0].id, 'char-spell-ue5');
  assert.equal(DEFAULT_CHARACTERS[0].glbUrl, '/models/spell_simple_exit_adjusted_inplace.glb');

  const tPose = POSE_PRESETS.find((p) => p.id === 't-pose');
  const aPose = POSE_PRESETS.find((p) => p.id === 'a-pose');
  assert.ok(tPose, 'T-Pose preset must exist');
  assert.ok(aPose, 'A-Pose preset must exist');

  assert.deepEqual(tPose.pose.LeftUpperArm?.rot ?? [0, 0, 0], [0, 0, 0]);
  assert.deepEqual(tPose.pose.RightUpperArm?.rot ?? [0, 0, 0], [0, 0, 0]);

  assert.ok((aPose.pose.LeftUpperArm?.rot[2] ?? 0) > 30, 'A-Pose LeftUpperArm Z must angle arm downward (+)');
  assert.ok((aPose.pose.RightUpperArm?.rot[2] ?? 0) < -30, 'A-Pose RightUpperArm Z must angle arm downward (-)');
  assert.equal(
    aPose.pose.LeftUpperArm?.rot[2],
    -(aPose.pose.RightUpperArm?.rot[2] ?? 0),
    'A-Pose arm Z angles must be mirror-symmetric',
  );

  assert.ok((ACTION_CROUCH_POSE.LeftUpperArm?.rot[2] ?? 0) > 0, 'Crouch LeftUpperArm Z lowers arm');
  assert.ok((ACTION_CROUCH_POSE.RightUpperArm?.rot[2] ?? 0) < 0, 'Crouch RightUpperArm Z lowers arm');

  const walkClip = ANIMATION_CLIPS.find((c) => c.id === 'clip-walk');
  assert.ok(walkClip, 'Walk Loop clip must exist');
  const walkMid = walkClip.evaluate(0.25);
  assert.ok((walkMid.LeftUpperArm?.rot[2] ?? 0) > 40, 'Walk Loop keeps left arm relaxed downward');
  assert.ok((walkMid.RightUpperArm?.rot[2] ?? 0) < -40, 'Walk Loop keeps right arm relaxed downward');
}

function testQuaternionSlerpAndMirror() {
  // Shortest-path SLERP in blendBoneTransform: blending 170° with -170° at weight 0.5 must pass through ±180°, not 0°
  const clip = ANIMATION_CLIPS[0];
  const poseMid = evaluateFullPoseAtFrame({
    frame: 5,
    totalFrames: 10,
    clips: [clip],
    activeClipId: clip.id,
    timelineMode: 'clip',
    tracks: [BASE_TRACK],
    strips: [],
    layers: [
      { id: 'layer-base', name: 'Base', isBase: true, muted: false, solo: false, locked: false, weight: 1, additive: false },
      { id: 'layer-blend', name: 'Blend', isBase: false, muted: false, solo: false, locked: false, weight: 0.5, additive: false },
    ],
    keyframes: [
      { id: 'k1x', layerId: 'layer-base', bone: 'Hips', channel: 'rotX', frame: 5, value: 0, easing: 'linear', handleType: 'auto' },
      { id: 'k1y', layerId: 'layer-base', bone: 'Hips', channel: 'rotY', frame: 5, value: 170, easing: 'linear', handleType: 'auto' },
      { id: 'k1z', layerId: 'layer-base', bone: 'Hips', channel: 'rotZ', frame: 5, value: 0, easing: 'linear', handleType: 'auto' },
      { id: 'k2x', layerId: 'layer-blend', bone: 'Hips', channel: 'rotX', frame: 5, value: 0, easing: 'linear', handleType: 'auto' },
      { id: 'k2y', layerId: 'layer-blend', bone: 'Hips', channel: 'rotY', frame: 5, value: -170, easing: 'linear', handleType: 'auto' },
      { id: 'k2z', layerId: 'layer-blend', bone: 'Hips', channel: 'rotZ', frame: 5, value: 0, easing: 'linear', handleType: 'auto' },
    ],
    adjust: DEFAULT_ADJUST,
    playSettings: DEFAULT_PLAY,
    manualPoseOverride: null,
  });
  const qMid = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(
      THREE.MathUtils.degToRad(poseMid.Hips.rot[0]),
      THREE.MathUtils.degToRad(poseMid.Hips.rot[1]),
      THREE.MathUtils.degToRad(poseMid.Hips.rot[2]),
      'XYZ',
    ),
  );
  const qTarget = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  assert.ok(
    Math.abs(qMid.dot(qTarget)) > 0.999,
    `Expected shortest-path SLERP aligned with 180° Y rotation, got euler=[${poseMid.Hips.rot.map((v) => v.toFixed(1)).join(',')}]`,
  );

  const srcPose = mergePose(ACTION_CROUCH_POSE);
  const mirrored = mirrorPose(srcPose);
  assert.ok(
    Math.abs(mirrored.LeftUpperArm.rot[2] + srcPose.RightUpperArm.rot[2]) < 1.5,
    'mirrorPose flips RightUpperArm Z cleanly into LeftUpperArm Z',
  );
  assert.ok(
    Math.abs(mirrored.RightForearm.rot[1] + srcPose.LeftForearm.rot[1]) < 1.5,
    'mirrorPose flips LeftForearm Y cleanly into RightForearm Y',
  );
  assert.equal(mirrored.Hips.pos[0], -srcPose.Hips.pos[0]);
}

function testClampsTwoBoneIkAndStrips() {
  const clamped = clampBoneRotation('LeftForearm', [0, 240, 0]);
  assert.ok(clamped[1] <= 148 && clamped[1] >= -8, `LeftForearm Y limit failed: ${clamped[1]}`);

  const ik = solveTwoBoneIK({
    rootPosParentSpace: new THREE.Vector3(0, 0, 0),
    targetPosParentSpace: new THREE.Vector3(-0.35, -0.22, 0.12),
    poleDirParentSpace: new THREE.Vector3(0, 0, -1),
    upperLength: 0.31,
    lowerLength: 0.26,
    restDir: new THREE.Vector3(-1, 0, 0),
    upperBone: 'LeftUpperArm',
    lowerBone: 'LeftForearm',
  });
  for (const v of [...ik.upperRot, ...ik.lowerRot]) {
    assert.ok(Number.isFinite(v), 'Two-bone IK returned non-finite angle');
  }

  const blended = autoSmartBlendStrips([
    {
      id: 's1',
      clipId: 'clip-walk',
      name: 'Walk',
      startFrame: 0,
      endFrame: 30,
      trackId: 'track-base',
      color: '#22c55e',
      blendIn: 0,
      blendOut: 0,
      clipIn: 0,
      mirrored: false,
      reversed: false,
      speed: 1,
      afterEnd: 'loop',
    },
    {
      id: 's2',
      clipId: 'clip-jab',
      name: 'Jab',
      startFrame: 30,
      endFrame: 60,
      trackId: 'track-base',
      color: '#ef4444',
      blendIn: 0,
      blendOut: 0,
      clipIn: 0,
      mirrored: false,
      reversed: false,
      speed: 1,
      afterEnd: 'hold',
    },
  ]);
  assert.ok(blended[0].blendOut > 0 && blended[1].blendIn > 0, 'Touching strips must auto-assign Smart Blend weights');
}

function testBoneSymmetryAndExclusions() {
  // Spatial-first Left (-X) and Right (+X) mapping
  assert.equal(inferSkeletonBoneName('clavicle_l', -0.06), 'LeftShoulder');
  assert.equal(inferSkeletonBoneName('clavicle_r', 0.06), 'RightShoulder');
  assert.equal(inferSkeletonBoneName('upperarm_l', -0.2), 'LeftUpperArm');
  assert.equal(inferSkeletonBoneName('upperarm_r', 0.2), 'RightUpperArm');
  assert.equal(inferSkeletonBoneName('lowerarm_l', -0.45), 'LeftForearm');
  assert.equal(inferSkeletonBoneName('lowerarm_r', 0.45), 'RightForearm');
  assert.equal(inferSkeletonBoneName('hand_l', -0.7), 'LeftHand');
  assert.equal(inferSkeletonBoneName('hand_r', 0.7), 'RightHand');
  assert.equal(inferSkeletonBoneName('thigh_l', -0.1), 'LeftThigh');
  assert.equal(inferSkeletonBoneName('thigh_r', 0.1), 'RightThigh');
  assert.equal(inferSkeletonBoneName('calf_l', -0.1), 'LeftShin');
  assert.equal(inferSkeletonBoneName('calf_r', 0.1), 'RightShin');
  assert.equal(inferSkeletonBoneName('foot_l', -0.1), 'LeftFoot');
  assert.equal(inferSkeletonBoneName('foot_r', 0.1), 'RightFoot');
  assert.equal(inferSkeletonBoneName('pelvis', 0), 'Hips');
  assert.equal(inferSkeletonBoneName('spine_01', 0), 'Spine');
  assert.equal(inferSkeletonBoneName('spine_02', 0), 'Chest');
  assert.equal(inferSkeletonBoneName('neck_01', 0), 'Neck');
  assert.equal(inferSkeletonBoneName('head', 0), 'Head');

  // Helper/auxiliary bones must be excluded
  assert.equal(inferSkeletonBoneName('ik_hand_l', 0.75), undefined);
  assert.equal(inferSkeletonBoneName('ik_foot_r', -0.1), undefined);
  assert.equal(inferSkeletonBoneName('socket_weapon_r', 0.5), undefined);
  assert.equal(inferSkeletonBoneName('upperarm_twist_01_l', -0.3), undefined);
  assert.equal(inferSkeletonBoneName('hand_pole_l', -0.4), undefined);
}

async function testDefaultGlbRigDeformationAndExport() {
  if (typeof (globalThis as { self?: unknown }).self === 'undefined') {
    (globalThis as { self?: unknown }).self = globalThis;
  }
  const glbPath = path.resolve(process.cwd(), 'public/models/spell_simple_exit_adjusted_inplace.glb');
  const buf = await fs.readFile(glbPath);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', 'Default GLB must start with glTF binary magic');

  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    '',
  );

  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      skinnedMeshes.push(obj as THREE.SkinnedMesh);
    }
  });
  assert.ok(skinnedMeshes.length >= 2, `Expected M_Main + M_Joints SkinnedMeshes, found ${skinnedMeshes.length}`);

  const rig = createRiggedMannequin(DEFAULT_CHARACTERS[0]);
  rig.fallbackMeshes.forEach((m) => (m.visible = false));
  rig.outlineMeshes.forEach((m) => (m.visible = false));
  rig.bodyMeshes.length = 0;
  rig.jointMeshes.length = 0;

  const rawParts = skinnedMeshes.map((mesh) => {
    const geo = mesh.geometry.clone();
    const stats = sanitizeTopologyAndNormals(geo, mesh.matrixWorld);
    assert.ok(stats.valid, `Mesh "${mesh.name}" failed topology sanitization`);
    assert.ok(Boolean(geo.getAttribute('uv')), `Mesh "${mesh.name}" must retain or generate TEXCOORD_0`);
    geo.computeBoundingBox();
    const centroid = new THREE.Vector3();
    geo.boundingBox?.getCenter(centroid);
    return {
      geo,
      name: mesh.name || '',
      bbox: geo.boundingBox ? geo.boundingBox.clone() : new THREE.Box3(),
      centroid,
      sourceMesh: mesh,
    };
  });

  rawParts.forEach((part) => {
    const sm = part.sourceMesh as THREE.SkinnedMesh;
    const bonePositions = sm.skeleton.bones.map((b) => {
      const wp = new THREE.Vector3();
      b.getWorldPosition(wp);
      return wp;
    });
    const wRes = validateAndRemapSkinWeights(part, bonePositions, 1, rawParts.length);
    assert.ok(wRes.hasUsableWeights, `Mesh "${part.name}" must have valid remapped skinWeights`);
  });

  auditAndRepairFinalSkinWeights(rawParts);

  rawParts.forEach((part, idx) => {
    const sm = new THREE.SkinnedMesh(part.geo, new THREE.MeshStandardMaterial());
    sm.name = `test_skinned_${idx}`;
    sm.userData.isBodyPart = true;
    sm.bind(rig.skeleton, new THREE.Matrix4());
    rig.root.add(sm);
    if (/joint/i.test(part.name)) rig.jointMeshes.push(sm);
    else rig.bodyMeshes.push(sm);
  });

  const deformationResults = runRigDeformationSuite(rig, createNeutralPose());
  assert.equal(deformationResults.length, 12, 'Deformation validator must run all 12 stages');
  for (const res of deformationResults) {
    assert.ok(res.passed, `Deformation test "${res.label}" failed: ${res.warning ?? 'unknown'}`);
  }

  const exportValidation = await withCleanExportHierarchy(rig, async () =>
    validateRigForExport(rig.root, []),
  );
  assert.ok(exportValidation.valid, `Export validation failed: ${exportValidation.issues.map((i) => i.message).join('; ')}`);
  assert.equal(exportValidation.summary.helperLeakCount, 0, 'No editor helpers may leak into export');
  assert.ok(exportValidation.summary.skinnedMeshCount >= 2);

  rig.dispose();
}

async function testBlendBinaryAuditor() {
  // Synthetic Blender 5.3 format '17' little-endian minimal header + ENDB block
  const header = Buffer.alloc(49);
  header.write('BLENDER17-01v0503', 0, 'ascii');
  header.write('ENDB', 17, 'ascii');
  const ab = header.buffer.slice(header.byteOffset, header.byteOffset + header.byteLength);
  const report = await inspectBlendFile(ab, 'test_blender53.blend');
  assert.equal(report.blenderVersion, '5.3');
  assert.equal(report.pointerSize, 8);
  assert.equal(report.compressed, 'none');

  await assert.rejects(
    () => inspectBlendFile(new ArrayBuffer(16), 'invalid.blend'),
    /Assinatura inválida/,
  );
}

async function testUnifiedLoadersZipAndBackupRoundtrip() {
  const loadersA = getSharedThreeLoaders();
  const loadersB = getSharedThreeLoaders();
  assert.strictEqual(loadersA, loadersB, 'getSharedThreeLoaders must return singleton loaders');
  assert.ok(loadersA.gltf && loadersA.fbx && loadersA.obj && loadersA.bvh);

  const zipBlob = await createBatchZipBlob([
    { name: 'clip.json', content: JSON.stringify({ hello: 'world' }) },
    { name: 'bin.dat', content: new Uint8Array([1, 2, 3, 4]) },
  ]);
  const zipBytes = new Uint8Array(await zipBlob.arrayBuffer());
  assert.equal(zipBytes[0], 0x50, 'JSZip archive must start with PK magic (P)');
  assert.equal(zipBytes[1], 0x4b, 'JSZip archive must start with PK magic (K)');

  const walkClip = ANIMATION_CLIPS.find((c) => c.id === 'clip-walk')!;
  const backupJson = JSON.stringify(serializeAnimationBackup([walkClip]));
  const restored = restoreAnimationBackup(backupJson);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].name, walkClip.name);
  assert.equal(restored[0].durationFrames, walkClip.durationFrames);

  const origMid = walkClip.evaluate(0.25);
  const restMid = restored[0].evaluate(0.25);
  assert.ok(
    Math.abs((origMid.LeftUpperArm?.rot[2] ?? 0) - (restMid.LeftUpperArm?.rot[2] ?? 0)) < 1.0,
    'Restored backup clip must preserve pose orientation at t=0.25',
  );
}

function testI18nDictionaryParity() {
  const ptKeys = Object.keys(TRANSLATIONS['pt-BR']).sort();
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  assert.deepEqual(
    ptKeys,
    enKeys,
    'pt-BR and en translation dictionaries must have identical keys',
  );
  for (const key of ptKeys as I18nKey[]) {
    const ptVal = translate(key, 'pt-BR');
    const enVal = translate(key, 'en');
    assert.ok(ptVal.trim().length > 0, `Empty pt-BR translation for ${key}`);
    assert.ok(enVal.trim().length > 0, `Empty en translation for ${key}`);
  }
  assert.equal(getHonestLabel('badge.comingSoon', 'pt-BR'), translate('badge.comingSoon', 'pt-BR'));
  assert.equal(getHonestLabel('badge.comingSoon', 'en'), translate('badge.comingSoon', 'en'));
  assert.equal(getHonestLabel('honest.shareLink.toast', 'en'), 'Page link copied');
}

function assertValidDecisions(state: ReturnType<typeof deriveStepperState>) {
  for (const step of state.steps) {
    assert.ok(step.decisions.length > 0, `Step ${step.step} must record Sim/Não decisions`);
    for (const d of step.decisions) {
      assert.ok(
        d.answer === 'Sim' || d.answer === 'Não',
        `Step ${step.step} decision answer must be Sim/Não, got ${d.answer}`,
      );
    }
  }
}

function testStepperStateDerivation() {
  const demoChar = DEFAULT_CHARACTERS[0];
  const unriggedChar = {
    ...demoChar,
    id: 'char-unrigged',
    status: 'NEEDS RIGGING' as const,
    hasSkeleton: false,
    rigStage: 'dots' as const,
  };
  const walkClip = ANIMATION_CLIPS[0];

  const baseSignals: StepperSignals = {
    activeCharacter: demoChar,
    isRiggingActive: false,
    autoImportProgressActive: false,
    glbLoading: false,
    glbLoadError: null,
    modelImportError: null,
    actionConfirmedForModel: true,
    activeClip: walkClip,
    timelineSourceMode: 'clip',
    tracks: [BASE_TRACK],
    strips: [],
    isImportingAnimation: false,
    animImportError: null,
    isGeneratingMotion: false,
    motionGenError: null,
    hasAdjustEdits: false,
    isDeformationValidating: false,
    deformationTestStatus: 'passed',
    lastDeformationRevision: 1,
    isExporting: false,
    lastExportError: null,
    lastExportValidation: { valid: true },
    lastExportKind: 'animated',
    lastValidatedExportRevision: 1,
    revision: 1,
    committedRevision: 1,
    confirmFailedExport: false,
  };

  // 1. All steps completed / passed
  const allGood = deriveStepperState(baseSignals);
  assertValidDecisions(allGood);
  assert.equal(allGood.steps[0].status, 'concluida');
  assert.equal(allGood.steps[1].status, 'concluida');
  assert.equal(allGood.steps[2].status, 'passou');
  assert.equal(allGood.steps[3].status, 'concluida');
  assert.equal(allGood.canExportRestPose, true);
  assert.equal(allGood.canExportAnimated, true);
  assert.equal(allGood.animatedExportPolicy, 'allowed');

  // 2. Step 1 states: erro, em_andamento, pendente, concluida
  const s1Error = deriveStepperState({
    ...baseSignals,
    glbLoadError: 'Corrupt GLB',
    animImportError: 'Stale BVH error',
    deformationTestStatus: 'failed',
    lastExportError: 'Stale export error',
  });
  assertValidDecisions(s1Error);
  assert.equal(s1Error.steps[0].status, 'erro');
  assert.equal(s1Error.steps[1].status, 'bloqueada', 'Step 2 must be blocked even with stale animImportError');
  assert.equal(s1Error.steps[2].status, 'bloqueada', 'Step 3 must be blocked even with failed test flag');
  assert.equal(s1Error.steps[3].status, 'bloqueada', 'Step 4 must be blocked even with stale export error');
  assert.equal(s1Error.canExportRestPose, false);
  assert.equal(s1Error.canExportAnimated, false);

  const s1Working = deriveStepperState({
    ...baseSignals,
    activeCharacter: unriggedChar,
    isRiggingActive: true,
  });
  assert.equal(s1Working.steps[0].status, 'em_andamento');
  assert.equal(s1Working.steps[1].status, 'bloqueada');

  const s1GlbLoading = deriveStepperState({
    ...baseSignals,
    glbLoading: true,
  });
  assert.equal(s1GlbLoading.steps[0].status, 'em_andamento');
  assert.equal(s1GlbLoading.canExportRestPose, false);

  const s1Pending = deriveStepperState({
    ...baseSignals,
    activeCharacter: null,
  });
  assert.equal(s1Pending.steps[0].status, 'pendente');
  assert.equal(s1Pending.steps[1].status, 'bloqueada');
  assert.equal(s1Pending.steps[2].status, 'bloqueada');
  assert.equal(s1Pending.steps[3].status, 'bloqueada');

  // 3. Step 2 states (with Step 1 concluida): erro, em_andamento, pendente, concluida (strips + clip)
  const s2Pending = deriveStepperState({
    ...baseSignals,
    actionConfirmedForModel: false,
    deformationTestStatus: 'failed',
    isExporting: true,
  });
  assertValidDecisions(s2Pending);
  assert.equal(s2Pending.steps[0].status, 'concluida');
  assert.equal(s2Pending.steps[1].status, 'pendente');
  assert.equal(s2Pending.steps[2].status, 'bloqueada', 'Step 3 blocked when Step 2 is pendente');
  assert.equal(s2Pending.steps[3].status, 'bloqueada', 'Step 4 blocked when Step 2 is pendente');
  assert.equal(s2Pending.canExportRestPose, true, 'Rest pose unlocked right after Step 1 concluida');
  assert.equal(s2Pending.canExportAnimated, false);

  const s2BvhError = deriveStepperState({ ...baseSignals, animImportError: 'Invalid BVH' });
  assert.equal(s2BvhError.steps[1].status, 'erro');
  assert.equal(s2BvhError.steps[2].status, 'bloqueada');

  const s2MotionGenError = deriveStepperState({ ...baseSignals, motionGenError: 'Timeout' });
  assert.equal(s2MotionGenError.steps[1].status, 'erro');

  const s2Importing = deriveStepperState({ ...baseSignals, isImportingAnimation: true });
  assert.equal(s2Importing.steps[1].status, 'em_andamento');

  const s2Generating = deriveStepperState({ ...baseSignals, isGeneratingMotion: true });
  assert.equal(s2Generating.steps[1].status, 'em_andamento');

  const sampleStrip = {
    id: 's1',
    clipId: walkClip.id,
    name: walkClip.name,
    trackId: BASE_TRACK.id,
    startFrame: 0,
    endFrame: 30,
    color: '#00d8f6',
    blendIn: 4,
    blendOut: 4,
    clipIn: 0,
    mirrored: false,
    reversed: false,
    speed: 1,
    afterEnd: 'loop' as const,
  };

  const s2MutedStrip = deriveStepperState({
    ...baseSignals,
    timelineSourceMode: 'strips',
    tracks: [{ ...BASE_TRACK, muted: true }],
    strips: [sampleStrip],
  });
  assert.equal(s2MutedStrip.steps[1].status, 'pendente', 'Muted track strip must not complete Step 2');

  const s2ActiveStrip = deriveStepperState({
    ...baseSignals,
    timelineSourceMode: 'strips',
    tracks: [BASE_TRACK],
    strips: [sampleStrip],
  });
  assert.equal(s2ActiveStrip.steps[1].status, 'concluida', 'Unmuted active strip completes Step 2');

  // 4. Step 3 states (optional by design) & Export policy
  const s3Optional = deriveStepperState({
    ...baseSignals,
    deformationTestStatus: 'idle',
    lastDeformationRevision: null,
    lastExportValidation: null,
    lastExportKind: null,
    lastValidatedExportRevision: null,
    revision: 2,
    committedRevision: 1,
  });
  assertValidDecisions(s3Optional);
  assert.equal(s3Optional.steps[2].status, 'opcional', 'Never-run tests remain opcional even if revisions differ');
  assert.equal(s3Optional.steps[3].status, 'pendente');
  assert.equal(s3Optional.canExportAnimated, true);
  assert.equal(s3Optional.animatedExportPolicy, 'warn_optional_or_outdated');
  assert.equal(s3Optional.requiresWarningContinue, true);

  const s3Running = deriveStepperState({
    ...baseSignals,
    isDeformationValidating: true,
  });
  assert.equal(s3Running.steps[2].status, 'em_andamento');
  assert.equal(s3Running.animatedExportPolicy, 'warn_optional_or_outdated');

  const s3Outdated = deriveStepperState({
    ...baseSignals,
    revision: 3,
    committedRevision: 2,
  });
  assert.equal(s3Outdated.steps[2].status, 'desatualizada', 'Tests for stale revision become desatualizada');
  assert.equal(s3Outdated.steps[3].status, 'pendente');
  assert.equal(s3Outdated.hasPendingReexport, true);
  assert.equal(s3Outdated.canExportAnimated, true);
  assert.equal(s3Outdated.animatedExportPolicy, 'warn_optional_or_outdated');
  assert.equal(s3Outdated.requiresWarningContinue, true);

  const s3FailedBlocked = deriveStepperState({
    ...baseSignals,
    deformationTestStatus: 'failed',
    lastDeformationRevision: 1,
    confirmFailedExport: false,
  });
  assertValidDecisions(s3FailedBlocked);
  assert.equal(s3FailedBlocked.steps[2].status, 'falhou');
  assert.equal(s3FailedBlocked.canExportAnimated, false, 'Failed current-revision test blocks export by default');
  assert.equal(s3FailedBlocked.animatedExportPolicy, 'blocked_failed_needs_confirm');
  assert.equal(s3FailedBlocked.requiresFailureConfirmation, true);

  const s3FailedConfirmed = deriveStepperState({
    ...baseSignals,
    deformationTestStatus: 'failed',
    lastDeformationRevision: 1,
    confirmFailedExport: true,
  });
  assert.equal(s3FailedConfirmed.steps[2].status, 'falhou');
  assert.equal(s3FailedConfirmed.canExportAnimated, true, 'Explicit user confirmation unlocks export');
  assert.equal(s3FailedConfirmed.animatedExportPolicy, 'allowed');

  // 5. Step 4 states: em_andamento, erro, pendente (rest-pose vs never), concluida
  const s4Exporting = deriveStepperState({ ...baseSignals, isExporting: true });
  assert.equal(s4Exporting.steps[3].status, 'em_andamento');

  const s4Error = deriveStepperState({
    ...baseSignals,
    lastExportError: 'GLTFExporter failure',
    lastExportValidation: { valid: false },
  });
  assert.equal(s4Error.steps[3].status, 'erro');

  const s4RestPoseOnly = deriveStepperState({
    ...baseSignals,
    lastExportKind: 'rest-pose',
  });
  assert.equal(s4RestPoseOnly.steps[3].status, 'pendente');
  assert.equal(s4RestPoseOnly.steps[3].detailKey, 'stepper.step4.restPoseDone');
}

function testRevisionMonotonicityAndUndoRedo() {
  let stack: UndoRedoStackState = {
    past: [],
    future: [],
    revisionState: createInitialRevisionState(1),
  };

  const snap1 = { keyframes: [], strips: [], scenePieces: [], activeClipId: 'clip-idle' };
  const snap2 = { keyframes: [], strips: [], scenePieces: [], activeClipId: 'clip-walk' };

  stack = pushHistorySnapshot(stack, snap1);
  assert.equal(stack.revisionState.revision, 2, 'Edit advances revision monotonically to 2');

  // Commit deformation tests on revision 2
  stack = {
    ...stack,
    revisionState: commitRevisionForDeformationTests(stack.revisionState),
  };
  assert.equal(stack.revisionState.committedRevision, 2);
  assert.equal(stack.revisionState.lastDeformationRevision, 2);

  const demoChar = DEFAULT_CHARACTERS[0];
  const baseSignals: StepperSignals = {
    activeCharacter: demoChar,
    isRiggingActive: false,
    autoImportProgressActive: false,
    glbLoading: false,
    glbLoadError: null,
    modelImportError: null,
    actionConfirmedForModel: true,
    activeClip: ANIMATION_CLIPS[0],
    timelineSourceMode: 'clip',
    tracks: [BASE_TRACK],
    strips: [],
    isImportingAnimation: false,
    animImportError: null,
    isGeneratingMotion: false,
    motionGenError: null,
    hasAdjustEdits: false,
    isDeformationValidating: false,
    deformationTestStatus: 'passed',
    lastDeformationRevision: stack.revisionState.lastDeformationRevision,
    isExporting: false,
    lastExportError: null,
    lastExportValidation: null,
    lastExportKind: null,
    lastValidatedExportRevision: stack.revisionState.lastValidatedExportRevision,
    revision: stack.revisionState.revision,
    committedRevision: stack.revisionState.committedRevision,
    confirmFailedExport: false,
  };

  const beforeUndo = deriveStepperState(baseSignals);
  assert.equal(beforeUndo.steps[2].status, 'passou');

  // Undo advances revision monotonically to 3 -> Step 3 must become desatualizada
  const undoRes = applyUndoSnapshot(stack, snap2);
  assert.ok(undoRes.applied, 'Undo must return previous snapshot');
  assert.equal(undoRes.applied.activeClipId, 'clip-idle');
  stack = undoRes.nextStack;
  assert.equal(stack.revisionState.revision, 3, 'Undo must never rewind revision; advances to 3');
  assert.equal(stack.revisionState.committedRevision, 2);

  const afterUndo = deriveStepperState({
    ...baseSignals,
    revision: stack.revisionState.revision,
    committedRevision: stack.revisionState.committedRevision,
    lastDeformationRevision: stack.revisionState.lastDeformationRevision,
  });
  assert.equal(afterUndo.steps[2].status, 'desatualizada', 'Undo invalidates old deformation pass');

  // Commit export on revision 3, then Redo advances revision to 4 -> hasPendingReexport = true
  stack = {
    ...stack,
    revisionState: commitRevisionForExport(stack.revisionState),
  };
  assert.equal(stack.revisionState.lastValidatedExportRevision, 3);

  const redoRes = applyRedoSnapshot(stack, snap1);
  assert.ok(redoRes.applied, 'Redo must restore snapshot');
  assert.equal(redoRes.applied.activeClipId, 'clip-walk');
  stack = redoRes.nextStack;
  assert.equal(stack.revisionState.revision, 4, 'Redo advances revision monotonically to 4');

  const afterRedo = deriveStepperState({
    ...baseSignals,
    lastExportValidation: { valid: true },
    lastExportKind: 'animated',
    lastDeformationRevision: stack.revisionState.lastDeformationRevision,
    lastValidatedExportRevision: stack.revisionState.lastValidatedExportRevision,
    revision: stack.revisionState.revision,
    committedRevision: stack.revisionState.committedRevision,
  });
  assert.equal(afterRedo.steps[3].status, 'pendente');
  assert.equal(afterRedo.hasPendingReexport, true, 'Redo after export must mark pending re-export');
}

async function testMotionGenClientReliability() {
  const originalFetch = globalThis.fetch;
  const demoChar = DEFAULT_CHARACTERS[0];
  const validBvh = `HIERARCHY
ROOT Hips
{
  OFFSET 0 0 0
  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
  JOINT Spine
  {
    OFFSET 0 10 0
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT Head
    {
      OFFSET 0 15 0
      CHANNELS 3 Zrotation Xrotation Yrotation
      End Site
      {
        OFFSET 0 10 0
      }
    }
  }
}
MOTION
Frames: 2
Frame Time: 0.033333
0 90 0 0 0 0 0 0 0 0 0 0
0 91 0 1 0 0 0 0 0 0 0 0
`;

  try {
    // 1. Offline health check throws OFFLINE
    globalThis.fetch = (async () => new Response('down', { status: 503 })) as typeof fetch;
    const offlineClient = new MotionGenClient('http://localhost:8000', { maxRetries: 2, baseBackoffMs: 5 });
    await assert.rejects(
      () =>
        offlineClient.generateMotionClip({
          request: { prompt: 'walk forward' },
          targetCharacter: demoChar,
        }),
      (err: unknown) => err instanceof MotionGenClientError && err.code === 'OFFLINE',
    );

    // 2. Retry transient 503 x2 on POST /jobs, succeed on 3rd attempt, return valid BVH
    let jobPostCalls = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        return new Response(JSON.stringify({ status: 'ok', vramMb: 8192 }), { status: 200 });
      }
      if (url.endsWith('/jobs')) {
        jobPostCalls++;
        if (jobPostCalls < 3) {
          return new Response('busy', { status: 503 });
        }
        return new Response(JSON.stringify({ id: 'job-retry', status: 'queued' }), { status: 200 });
      }
      if (url.endsWith('/jobs/job-retry')) {
        return new Response(JSON.stringify({ id: 'job-retry', status: 'completed', progress: 100 }), {
          status: 200,
        });
      }
      if (url.endsWith('/jobs/job-retry/result')) {
        return new Response(validBvh, { status: 200 });
      }
      return new Response('not found', { status: 404 });
    }) as typeof fetch;

    const retryClient = new MotionGenClient('http://localhost:8000', { maxRetries: 3, baseBackoffMs: 5 });
    const generated = await retryClient.generateMotionClip({
      request: { prompt: 'punch combo' },
      targetCharacter: demoChar,
      pollIntervalMs: 5,
    });
    assert.equal(jobPostCalls, 3, 'createJob must retry transient 503 twice and succeed on 3rd try');
    assert.equal(generated.clip.durationFrames, 2);
    assert.ok(generated.rawBvh?.includes('HIERARCHY'));

    // 3. Cancellation via AbortController throws CANCELLED
    const ac = new AbortController();
    ac.abort();
    await assert.rejects(
      () =>
        retryClient.createJob({ prompt: 'cancelled' }, ac.signal),
      (err: unknown) => err instanceof MotionGenClientError && err.code === 'CANCELLED',
    );

    // 4. Timeout during poll throws TIMEOUT
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }
      if (url.endsWith('/jobs')) {
        return new Response(JSON.stringify({ id: 'job-slow', status: 'queued' }), { status: 200 });
      }
      if (url.endsWith('/jobs/job-slow')) {
        return new Response(JSON.stringify({ id: 'job-slow', status: 'processing', progress: 20 }), {
          status: 200,
        });
      }
      return new Response('', { status: 200 });
    }) as typeof fetch;

    await assert.rejects(
      () =>
        retryClient.generateMotionClip({
          request: { prompt: 'slow job' },
          targetCharacter: demoChar,
          timeoutMs: 30,
          pollIntervalMs: 10,
        }),
      (err: unknown) => err instanceof MotionGenClientError && err.code === 'TIMEOUT',
    );

    // 5. Invalid/corrupt BVH returned from job throws INVALID_BVH
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }
      if (url.endsWith('/jobs')) {
        return new Response(JSON.stringify({ id: 'job-bad-bvh', status: 'queued' }), { status: 200 });
      }
      if (url.endsWith('/jobs/job-bad-bvh')) {
        return new Response(JSON.stringify({ id: 'job-bad-bvh', status: 'completed' }), { status: 200 });
      }
      if (url.endsWith('/jobs/job-bad-bvh/result')) {
        return new Response('CORRUPT NOT A BVH FILE AT ALL', { status: 200 });
      }
      return new Response('', { status: 404 });
    }) as typeof fetch;

    await assert.rejects(
      () =>
        retryClient.generateMotionClip({
          request: { prompt: 'bad bvh' },
          targetCharacter: demoChar,
          pollIntervalMs: 5,
        }),
      (err: unknown) => err instanceof MotionGenClientError && err.code === 'INVALID_BVH',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function testConditionalRetargetAndExportScaling() {
  const mkChar = (partial: Partial<CharacterAsset>): CharacterAsset => ({
    ...DEFAULT_CHARACTERS[0],
    id: 'custom-1',
    name: 'Hero',
    skeletonType: 'Custom',
    ...partial,
  });

  assert.equal(detectTargetRigKind(mkChar({ skeletonType: 'Mixamo', name: 'Bot' })), 'Mixamo');
  assert.equal(detectTargetRigKind(mkChar({ skeletonType: 'Custom', name: 'Unity_Soldier' })), 'Unity');
  assert.equal(detectTargetRigKind(mkChar({ skeletonType: 'Custom', name: 'Blender Rigify' })), 'Blender');
  assert.equal(detectTargetRigKind(mkChar({ skeletonType: 'Custom', name: 'Generic Hero' })), 'Custom');
  assert.equal(detectTargetRigKind(DEFAULT_CHARACTERS[0]), 'UE5');

  const exoticBvh = `HIERARCHY
ROOT jnt_root_x
{
  OFFSET 0 0 0
  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
  JOINT jnt_torso_x
  {
    OFFSET 0 10 0
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT jnt_arm_lx
    {
      OFFSET 10 0 0
      CHANNELS 3 Zrotation Xrotation Yrotation
      End Site
      {
        OFFSET 5 0 0
      }
    }
  }
}
MOTION
Frames: 10
Frame Time: 0.033333
0 90 0 0 0 0 0 0 0 0 0 0
`;
  const lowReport = analyzeSomaBoneMapping(exoticBvh, mkChar({ skeletonType: 'Custom' }));
  assert.equal(lowReport.lowConfidence, true, 'Unrecognized joints must trigger lowConfidence review');
  assert.ok(lowReport.unmappedSourceBones.includes('jnt_root_x'));

  const resolved = retargetSomaMotionWithReport(exoticBvh, mkChar({ skeletonType: 'Custom' }), {
    manualOverrides: {
      jnt_root_x: 'Hips',
      jnt_torso_x: 'Spine',
      jnt_arm_lx: 'LeftUpperArm',
    },
  });
  assert.equal(resolved.report.boneMapping.jnt_root_x, 'Hips');
  assert.equal(resolved.report.boneMapping.jnt_torso_x, 'Spine');
  assert.equal(resolved.report.boneMapping.jnt_arm_lx, 'LeftUpperArm');
  assert.equal(resolved.clip.durationFrames, 10);

  // Unit & original scale calculations (FASE 6)
  assert.equal(computeExportUnitScale({ units: 'Unreal' }), 100);
  assert.equal(computeExportUnitScale({ units: 'Unity' }), 1);
  assert.equal(computeExportUnitScale({ units: 'Blender' }), 1);
  assert.equal(
    computeExportUnitScale({
      units: 'Blender',
      preserveOriginalScale: true,
      originalHeightMeters: 2.136,
      normalizedHeightMeters: 1.78,
    }),
    1.2,
  );
  assert.equal(
    computeExportUnitScale({
      units: 'Unreal',
      preserveOriginalScale: true,
      originalHeightMeters: 2.136,
      normalizedHeightMeters: 1.78,
    }),
    120,
  );
}

async function testCleanExportHierarchyAndGlbVerification() {
  if (typeof (globalThis as { self?: unknown }).self === 'undefined') {
    (globalThis as { self?: unknown }).self = globalThis;
  }
  const origFileReader = (globalThis as { FileReader?: unknown }).FileReader;
  if (typeof origFileReader === 'undefined') {
    (globalThis as { FileReader?: unknown }).FileReader = class NodeFileReaderPolyfill {
      result: ArrayBuffer | string | null = null;
      onload: (() => void) | null = null;
      onloadend: (() => void) | null = null;
      onerror: ((err: unknown) => void) | null = null;
      readAsArrayBuffer(blob: Blob) {
        blob
          .arrayBuffer()
          .then((ab) => {
            this.result = ab;
            this.onload?.();
            this.onloadend?.();
          })
          .catch((err) => {
            this.onerror?.(err);
          });
      }
      readAsDataURL(blob: Blob) {
        blob
          .arrayBuffer()
          .then((ab) => {
            const b64 = Buffer.from(ab).toString('base64');
            this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
            this.onload?.();
            this.onloadend?.();
          })
          .catch((err) => {
            this.onerror?.(err);
          });
      }
    };
  }
  const rig = createRiggedMannequin(DEFAULT_CHARACTERS[0]);
  try {
    // Turn helpers visibly ON before export to assert temporary hide & exact restoration
    rig.boneVisualLines.visible = true;
    if (rig.controlGroups.Hips) rig.controlGroups.Hips.visible = true;
    if (rig.hitboxMeshes[0]) rig.hitboxMeshes[0].visible = true;
    const initialScale = rig.root.scale.clone();

    const exportRes = await exportGlbWithVerification({
      rig,
      filename: 'test-clean.glb',
      animations: [],
      exportScaleMultiplier: 1.5,
      skipDownload: true,
    });

    assert.equal(exportRes.valid, true, `Export failed: ${exportRes.issues.map((i) => i.message).join('; ')}`);
    assert.ok(exportRes.postExportCheck?.passed, 'Post-export GLB verification must pass');
    assert.ok((exportRes.postExportCheck?.meshCount ?? 0) > 0);
    assert.equal(exportRes.postExportCheck?.warnings.length, 0, 'Zero editor helpers may leak into exported GLB');
    assert.equal(exportRes.postExportCheck?.hasFiniteCoordinates, true);

    // Non-mutation invariant: live scene helper visibility & scale restored verbatim
    assert.equal(rig.boneVisualLines.visible, true, 'boneVisualLines visibility must be restored');
    assert.equal(rig.controlGroups.Hips?.visible, true, 'controlGroups.Hips visibility must be restored');
    assert.equal(rig.hitboxMeshes[0]?.visible, true, 'hitboxMeshes[0] visibility must be restored');
    assert.ok(rig.root.scale.distanceTo(initialScale) < 1e-6, 'rig.root.scale must be restored after export');

    // Checklist assertions
    const blenderChecklist = buildExportChecklistInfo({
      skeleton: 'Blender 5.3+',
      units: 'Blender',
      fps: 30,
      preserveOriginalScale: true,
      originalHeightMeters: 2.136,
    });
    assert.equal(blenderChecklist.axis, 'Z-up');
    assert.equal(blenderChecklist.unitLabel, 'meters');
    assert.equal(blenderChecklist.scaleFactor, 1.2);
    assert.equal(blenderChecklist.boneConvention, 'Rigify / Blender 5.3+');

    const unrealChecklist = buildExportChecklistInfo({
      skeleton: 'Unreal Engine 5 (Manny)',
      units: 'Unreal',
      fps: 60,
    });
    assert.equal(unrealChecklist.axis, 'Z-up');
    assert.equal(unrealChecklist.unitLabel, 'centimeters');
    assert.equal(unrealChecklist.scaleFactor, 100);

    const unityChecklist = buildExportChecklistInfo({
      skeleton: 'Unity',
      units: 'Unity',
      fps: 30,
    });
    assert.equal(unityChecklist.axis, 'Y-up');
    assert.equal(unityChecklist.unitLabel, 'meters');
    assert.equal(unityChecklist.scaleFactor, 1);
    assert.equal(unityChecklist.boneConvention, 'Unity Humanoid');
  } finally {
    rig.dispose();
    if (typeof origFileReader === 'undefined') {
      delete (globalThis as { FileReader?: unknown }).FileReader;
    } else {
      (globalThis as { FileReader?: unknown }).FileReader = origFileReader;
    }
  }
}

async function testDynamicBoneAndChannelCounts() {
  assert.equal(SKELETON_CHANNEL_COUNT, SKELETON_53_BONES.length);
  assert.equal(PRIMARY_BONE_COUNT, ALL_BONES.length);
  assert.equal(new Set(SKELETON_53_BONES.map((b) => b.id)).size, SKELETON_CHANNEL_COUNT);
  assert.equal(new Set(ALL_BONES).size, PRIMARY_BONE_COUNT);

  const timelineSrc = await fs.readFile(path.resolve(process.cwd(), 'src/components/TimelineDock.tsx'), 'utf8');
  assert.equal(
    timelineSrc.includes('SKELETON_CHANNEL_COUNT'),
    true,
    'TimelineDock.tsx must reference SKELETON_CHANNEL_COUNT for dynamic channel counts',
  );
  assert.equal(
    /\b53\s+(canais|bones|ossos)|53-bone/i.test(timelineSrc),
    false,
    'TimelineDock.tsx must not contain hardcoded 53-bone / 53 canais labels or comments',
  );

  const loaderSrc = await fs.readFile(path.resolve(process.cwd(), 'src/three/glbCharacterLoader.ts'), 'utf8');
  assert.equal(
    loaderSrc.includes('PRIMARY_BONE_COUNT'),
    true,
    'glbCharacterLoader.ts must reference PRIMARY_BONE_COUNT',
  );
  assert.equal(
    /\brig de 19 ossos\b/i.test(loaderSrc),
    false,
    'glbCharacterLoader.ts must not hardcode "19 ossos" in diagnostics',
  );
}

async function testObjectEditingShortcutsAndMographPipeline() {
  // 1. Add, Update, Duplicate, Delete, Parent-Cycle Guard, Lock Guard & Clone Detach
  let edState: ObjectEditorState = {
    motionObjects: [],
    selectedMotionObjectId: null,
    mographConfig: { ...DEFAULT_MOGRAPH_CLONER, excludedCloneIndices: [] },
    selectedMographInOutliner: false,
    selectedCameraInOutliner: false,
    keyframes: [
      {
        id: 'kf-temp-obj',
        layerId: 'layer-base',
        frame: 10,
        bone: 'Hips',
        targetKind: 'object',
        targetId: 'placeholder',
        targetLabel: 'Transform',
        channel: 'posX',
        value: 0,
        easing: 'easeInOut',
        handleType: 'auto',
      },
    ],
  };

  const addedParent = addMotionObjectInState(edState, 'shape', { shapeKind: 'cube' });
  edState = addedParent.nextState;
  const parentId = addedParent.created.id;
  assert.equal(edState.motionObjects.length, 1);
  assert.equal(edState.selectedMotionObjectId, parentId);

  const addedChild = addMotionObjectInState(edState, 'shape', { shapeKind: 'sphere' });
  edState = addedChild.nextState;
  const childId = addedChild.created.id;

  // Bind child to parent, then verify parenting parent -> child is blocked as cycle
  const bindParent = updateMotionObjectInState(edState, childId, { parentId });
  assert.equal(bindParent.blockedCycle, false);
  edState = bindParent.nextState;
  const cyclicUpdate = updateMotionObjectInState(edState, parentId, { parentId: childId });
  assert.equal(cyclicUpdate.blockedCycle, true, 'Parent cycle must be blocked');
  assert.equal(
    cyclicUpdate.nextState.motionObjects.find((o) => o.id === parentId)?.parentId ?? null,
    null,
  );

  // Lock guard blocks transform updates while allowing unlock toggle
  edState = updateMotionObjectInState(edState, parentId, {
    position: [0, 1, 0],
    locked: true,
  }).nextState;
  const blockedMove = updateMotionObjectInState(edState, parentId, { position: [9, 9, 9] });
  assert.deepEqual(
    blockedMove.nextState.motionObjects.find((o) => o.id === parentId)?.position,
    [0, 1, 0],
    'Locked object must ignore spatial transform edits',
  );
  edState = updateMotionObjectInState(edState, parentId, { locked: false }).nextState;

  // Duplicate selected object offsets position and selects clone
  const dupRes = duplicateMotionObjectInState(edState, parentId);
  assert.ok(dupRes.clone);
  edState = dupRes.nextState;
  assert.equal(edState.selectedMotionObjectId, dupRes.clone.id);
  assert.equal(edState.motionObjects.length, 3);

  // Delete parent clears selection if selected, unparents child, and prunes object keyframes
  edState = {
    ...edState,
    selectedMotionObjectId: parentId,
    keyframes: [
      ...edState.keyframes,
      {
        id: 'kf-parent',
        layerId: 'layer-base',
        frame: 15,
        bone: 'Hips',
        targetKind: 'object',
        targetId: parentId,
        targetLabel: 'Key',
        channel: 'posX',
        value: 1,
        easing: 'easeInOut',
        handleType: 'auto',
      },
    ],
  };
  const delRes = deleteMotionObjectInState(edState, parentId);
  assert.equal(delRes.removed?.id, parentId);
  edState = delRes.nextState;
  assert.equal(edState.selectedMotionObjectId, null, 'Deleting selected object must clear selection');
  assert.equal(
    edState.motionObjects.find((o) => o.id === childId)?.parentId,
    null,
    'Deleting parent must unparent children cleanly',
  );
  assert.equal(
    edState.keyframes.some((k) => k.targetKind === 'object' && k.targetId === parentId),
    false,
    'Deleting object must prune its keyframes',
  );

  // Clone detach extracts single MoGraph instance into motionObjects and excludes index
  const detachRes = detachMographCloneInState(edState, 2, {
    position: [1.2, 0.5, -0.4],
    rotation: [0, 45, 0],
    scale: [1, 1, 1],
    color: '#38bdf8',
    shapeKind: 'cube',
  });
  assert.ok(detachRes.detached);
  edState = detachRes.nextState;
  assert.equal(edState.mographConfig.excludedCloneIndices?.includes(2), true);
  assert.equal(edState.selectedMotionObjectId, detachRes.detached.id);

  // 2. Pre-drag Undo/Redo (Ctrl+Z restores exact pre-drag [0, 1, 0] pose, Ctrl+Shift+Z restores [2.5, 1, 0])
  const objForUndo = edState.motionObjects[0];
  let stack: UndoRedoStackState = {
    past: [],
    future: [],
    revisionState: createInitialRevisionState(1),
  };
  const makeSnap = (pos: [number, number, number]): StudioHistorySnapshot => ({
    keyframes: [],
    strips: [],
    scenePieces: [],
    motionObjects: [{ ...objForUndo, position: pos }],
    selectedMotionObjectId: objForUndo.id,
  });

  const preDrag = makeSnap([0, 1, 0]);
  // Simulated continuous gizmo drag: final pose is [2.5, 1, 0], pre-drag snapshot was [0, 1, 0]
  stack = commitPreInteractionSnapshot(stack, preDrag);
  const revAfterCommit = stack.revisionState.revision;
  assert.ok(revAfterCommit > 1);

  const postDrag = makeSnap([2.5, 1, 0]);
  const undoRes = performObjectUndo(stack, postDrag);
  assert.ok(undoRes.applied);
  assert.deepEqual(undoRes.applied.motionObjects?.[0].position, [0, 1, 0]);
  assert.ok(undoRes.nextStack.revisionState.revision > revAfterCommit, 'Undo must advance revision monotonically');

  const redoRes = performObjectRedo(undoRes.nextStack, undoRes.applied);
  assert.ok(redoRes.applied);
  assert.deepEqual(redoRes.applied.motionObjects?.[0].position, [2.5, 1, 0]);
  assert.ok(
    redoRes.nextStack.revisionState.revision > undoRes.nextStack.revisionState.revision,
    'Redo must advance revision monotonically',
  );

  // 3. Keyboard shortcut resolution & input-type guard
  assert.equal(resolveKeyboardShortcutAction({ key: 'Delete' }).type, 'delete');
  assert.equal(resolveKeyboardShortcutAction({ key: 'Backspace' }).type, 'delete');
  assert.equal(resolveKeyboardShortcutAction({ key: 'z', ctrlKey: true }).type, 'undo');
  assert.equal(resolveKeyboardShortcutAction({ key: 'Z', ctrlKey: true, shiftKey: true }).type, 'redo');
  assert.equal(resolveKeyboardShortcutAction({ key: 'y', ctrlKey: true }).type, 'redo');
  assert.equal(resolveKeyboardShortcutAction({ key: 'd', ctrlKey: true }).type, 'duplicate');
  assert.equal(resolveKeyboardShortcutAction({ key: 'Tab' }).type, 'toggle-panels');
  assert.deepEqual(resolveKeyboardShortcutAction({ key: 'v' }), { type: 'set-tool', tool: 'select' });
  assert.deepEqual(resolveKeyboardShortcutAction({ key: 'w' }), { type: 'set-tool', tool: 'translate' });
  assert.deepEqual(resolveKeyboardShortcutAction({ key: 'e' }), { type: 'set-tool', tool: 'rotate' });
  assert.deepEqual(resolveKeyboardShortcutAction({ key: 'r' }), { type: 'set-tool', tool: 'scale' });
  assert.equal(resolveKeyboardShortcutAction({ key: ' ', code: 'Space' }).type, 'toggle-play');

  // Range sliders must NOT block Delete / Ctrl+Z / W, whereas text inputs and textareas DO block
  assert.equal(isTextEditingTarget({ key: 'w', targetTag: 'INPUT', targetInputType: 'range' }), false);
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'z', ctrlKey: true, targetTag: 'INPUT', targetInputType: 'range' }).type,
    'undo',
  );
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'Delete', targetTag: 'INPUT', targetInputType: 'text' }).type,
    'none',
  );
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'z', ctrlKey: true, targetTag: 'TEXTAREA' }).type,
    'none',
  );

  // 4. Physics (WasmPhysicsEngine TS fallback), Vector Spline, Boolean & Animation Presets
  const physics = new WasmPhysicsEngine();
  const fallMats = [new THREE.Matrix4().makeTranslation(0, 2.0, 0)];
  physics.initCloneBodies(fallMats, 0.22);
  for (let i = 0; i < 60; i++) {
    physics.stepClones(1 / 60, { ...DEFAULT_MOGRAPH_DYNAMICS, enabled: true, gravityY: -9.81, floorCollisionY: 0 });
  }
  const clone0 = physics.getCloneBody(0)!;
  assert.ok(clone0.py >= 0.219 && clone0.py < 2.0, 'Falling clone must drop and respect floor collision');

  const dynObj = addMotionObjectInState(edState, 'shape', { shapeKind: 'cube' }).created;
  dynObj.position = [0, 1.5, 0];
  dynObj.physics = {
    enabled: true,
    bodyType: 'dynamic',
    mass: 1,
    restitution: 0.3,
    friction: 0.4,
    gravity: -9.81,
    collider: 'box',
    wasdControl: true,
  };
  physics.setKeyPressed('d', true);
  const steppedObj = physics.stepObjects(1 / 30, [dynObj], 0);
  const nextPos = steppedObj.get(dynObj.id)!;
  assert.ok(nextPos[0] > 0 && nextPos[1] < 1.5, 'WASD physics must move object on +X and apply gravity');

  const splineGeo = createSplineGeometry(createDefaultSplineConfig());
  assert.ok(splineGeo.getAttribute('position').count > 20, 'Spline tube geometry must contain vertices');
  splineGeo.dispose();

  const boxA = new THREE.BoxGeometry(1, 1, 1);
  const boxB = new THREE.BoxGeometry(0.6, 0.6, 0.6);
  const subGeo = computeBooleanGeometry(boxA, boxB, 'subtract', new THREE.Matrix4().makeTranslation(0.2, 0.2, 0));
  assert.ok(subGeo.getAttribute('position').count > 0, 'Boolean subtract must yield valid triangles');
  boxA.dispose();
  boxB.dispose();
  subGeo.dispose();

  assert.ok(BUILTIN_MOGRAPH_PRESETS.length >= 5, 'Animation library must include 5+ built-in presets');

  // 5. Coordinate Conversion (Y-Up -> Z-Up), Blender 5.3+ Bake/Script & Direct MoGraph GLB
  assert.deepEqual(yUpPosToZUp([1, 2, 3]), [1, -3, 2]);
  const zQuat = yUpQuatToZUp(new THREE.Quaternion());
  assert.equal(zQuat.length, 4);

  const testCloner = {
    ...DEFAULT_MOGRAPH_CLONER,
    enabled: true,
    visible: true,
    distribution: 'linear' as const,
    linearCount: 3,
  };
  const bake = buildBlender53BakeData({
    mographConfig: testCloner,
    motionObjects: [dynObj],
    markers: [{ id: 'm0', frame: 0, label: 'Intro', color: '#38bdf8' }],
    totalFrames: 10,
    fps: 30,
  });
  assert.equal(bake.coordinateSystem, 'Z-Up');
  assert.equal(bake.cloner.instances.length, 3);
  const pyScript = generateBlenderPythonScript(bake);
  assert.ok(pyScript.includes("bpy.data.objects.new") && pyScript.includes("WELD") && pyScript.includes("BEVEL"));
  assert.ok(pyScript.includes("WEIGHTED_NORMAL") && pyScript.includes("Principled BSDF"));

  const zipRes = await exportMoGraphBlender53Zip({
    mographConfig: testCloner,
    motionObjects: [dynObj],
    totalFrames: 6,
    fps: 30,
    skipDownload: true,
  });
  assert.ok(zipRes.blob.size > 100);

  if (typeof (globalThis as { self?: unknown }).self === 'undefined') {
    (globalThis as { self?: unknown }).self = globalThis;
  }
  const origFileReader = (globalThis as { FileReader?: unknown }).FileReader;
  if (typeof origFileReader === 'undefined') {
    (globalThis as { FileReader?: unknown }).FileReader = class NodeFileReaderPolyfill {
      result: ArrayBuffer | string | null = null;
      onload: (() => void) | null = null;
      onloadend: (() => void) | null = null;
      onerror: ((err: unknown) => void) | null = null;
      readAsArrayBuffer(blob: Blob) {
        blob.arrayBuffer().then((ab) => {
          this.result = ab;
          this.onload?.();
          this.onloadend?.();
        }).catch((err) => this.onerror?.(err));
      }
      readAsDataURL(blob: Blob) {
        blob.arrayBuffer().then((ab) => {
          const b64 = Buffer.from(ab).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
          this.onload?.();
          this.onloadend?.();
        }).catch((err) => this.onerror?.(err));
      }
    };
  }
  try {
    const glbRes = await exportMoGraphGlb({
      mographConfig: testCloner,
      motionObjects: [dynObj],
      keyframes: [],
      totalFrames: 10,
      fps: 30,
      skipDownload: true,
    });
    assert.equal(glbRes.cloneCount, 3);
    assert.ok(glbRes.trackCount >= 9);
    const magic = new TextDecoder().decode(new Uint8Array(glbRes.buffer, 0, 4));
    assert.equal(magic, 'glTF', 'Exported MoGraph buffer must start with glTF binary magic header');
  } finally {
    if (typeof origFileReader === 'undefined') {
      delete (globalThis as { FileReader?: unknown }).FileReader;
    } else {
      (globalThis as { FileReader?: unknown }).FileReader = origFileReader;
    }
  }
}

function testTheatreLikeEngine() {
  const near = (a: number, b: number, eps = 1e-6) =>
    assert.ok(Math.abs(a - b) < eps, `expected ${b}, got ${a}`);

  const project = new TheatreProject('test-project');
  const sheet = project.sheet('Sequence', { length: 6, fps: 30 });
  const target = {
    position: { x: 0, y: 0, z: 0 },
    tint: { r: 0, g: 0, b: 0, a: 1 },
    label: 'a',
  };
  const hero = sheet.object('Hero', {
    position: types.compound({
      x: types.number({ min: -10, max: 10 }),
      y: types.number({ min: -10, max: 10 }),
      z: types.number({ min: -10, max: 10 }),
    }),
    tint: types.rgba(),
    label: types.enum(['a', 'b']),
  }, { target, props: { position: { x: 0, y: 0, z: 0 }, tint: { r: 0, g: 0, b: 0, a: 1 }, label: 'a' } });

  const linear = easingFromPreset('linear');
  hero.upsertKeyframe('position.x', 0, 0, linear);
  hero.upsertKeyframe('position.x', 2, 10, linear);
  hero.upsertKeyframe('tint', 0, { r: 0, g: 0, b: 0, a: 1 }, linear);
  hero.upsertKeyframe('tint', 2, { r: 1, g: 0, b: 0, a: 1 }, linear);

  sheet.seek(1);
  near(target.position.x, 5);
  near(target.tint.r, 0.5);

  /* Bézier easeInOut: endpoints exatos e ponto médio simétrico. */
  const eio = easingFromPreset('easeInOut');
  assert.equal(eio.kind, 'bezier');
  if (eio.kind === 'bezier') {
    near(bezierEasingValue(eio, 0), 0);
    near(bezierEasingValue(eio, 1), 1);
    near(bezierEasingValue(eio, 0.5), 0.5, 1e-4);
  }

  /* Step: segura o valor até o próximo keyframe. */
  const stepper = sheet.object('Stepper', { v: types.number() }, { props: { v: 1 } });
  stepper.upsertKeyframe('v', 0, 1, easingFromPreset('step'));
  stepper.upsertKeyframe('v', 1, 9, linear);
  sheet.seek(0.5);
  near(stepper.valueAt('v', 0.5) as number, 1);
  near(stepper.valueAt('v', 1) as number, 9);

  /* Toggle de keyframe no playhead. */
  assert.equal(hero.hasKeyframeAt('position.x', 0.5), false);
  hero.set('position.x', 7);
  assert.equal(hero.toggleKeyframe('position.x', 0.5), true);
  assert.equal(hero.hasKeyframeAt('position.x', 0.5), true);
  assert.equal(hero.toggleKeyframe('position.x', 0.5), false);

  /* Auto-Key: set() grava no frame atual. */
  sheet.autoKey = true;
  sheet.seek(1);
  hero.set('position.x', 4);
  sheet.autoKey = false;
  assert.equal(hero.hasKeyframeAt('position.x', 1), true);
  near(hero.keyframeAt('position.x', 1)?.value as number, 4);

  /* Props proxy tipado. */
  hero.props.position.x = 9;
  near(hero.get('position.x') as number, 9);

  /* Alvo THREE.Object3D (Vector3/Euler) e THREE.Color via setRGB. */
  const mesh = new THREE.Object3D();
  const rigTarget = { position: mesh.position, rotation: mesh.rotation, color: new THREE.Color(0, 0, 0) };
  const rig = sheet.object('Rig', {
    position: types.compound({ x: types.number(), y: types.number(), z: types.number() }),
    rotation: types.compound({ x: types.number(), y: types.number(), z: types.number() }),
    color: types.rgba(),
  }, { target: rigTarget });
  rig.upsertKeyframe('position.x', 0, 0, linear);
  rig.upsertKeyframe('position.x', 1, 2, linear);
  rig.upsertKeyframe('color', 0, { r: 0, g: 0, b: 0, a: 1 }, linear);
  rig.upsertKeyframe('color', 1, { r: 1, g: 1, b: 1, a: 1 }, linear);
  sheet.seek(0.5);
  near(mesh.position.x, 1);
  near(rigTarget.color.r, 0.5);

  /* Serialização JSON: roundtrip com rebind de alvo. */
  const json = project.toJSON();
  const target2 = { position: { x: 0, y: 0, z: 0 }, tint: { r: 0, g: 0, b: 0, a: 1 }, label: 'a' };
  const restored = TheatreProject.fromJSON(json, (_sheet, obj) =>
    obj.name === 'Hero' ? target2 : undefined,
  );
  const restoredSheet = restored.getSheet('Sequence');
  assert.ok(restoredSheet);
  restoredSheet.seek(1);
  near(target2.position.x, 4);

  /* Timecode MM:SS:FF e loop da sequência. */
  assert.equal(formatTimecode(61.5, 30), '01:01:15');
  const s2 = project.sheet('LoopSeq', { length: 2, fps: 30 });
  s2.loop = true;
  s2.seek(1.9);
  s2.play();
  s2.advance(0.2);
  near(s2.position, 0.1, 1e-9);
  s2.pause();
}

function testGeminiModelCatalog() {
  // 1. IDs têm formato da API e nunca incluem rótulos copiados/aspas/espaços
  const idFormat = /^[a-z0-9]+(?:[.\-][a-z0-9]+)*$/;
  for (const m of GEMINI_MODELS) {
    assert.ok(idFormat.test(m.id), `Model ID inválido: "${m.id}"`);
    assert.ok(m.label.trim().length > 0, `Modelo ${m.id} sem label`);
    assert.ok(
      ['agent', 'fast', 'image', 'embeddings'].includes(m.role),
      `Modelo ${m.id} com papel desconhecido: ${m.role}`,
    );
  }

  // 2. IDs únicos (um ID não pode aparecer duas vezes com rótulos diferentes)
  assert.equal(new Set(GEMINI_MODELS.map(m => m.id)).size, GEMINI_MODELS.length, 'IDs Gemini duplicados no catálogo');

  // 3. Padrões: exatamente UM por papel, exceto embeddigs/image que aceitam alternativas
  for (const role of ['agent', 'fast', 'image', 'embeddings'] as const) {
    const defaults = GEMINI_MODELS.filter(m => m.role === role && m.default);
    assert.equal(defaults.length, 1, `Papel "${role}" deve ter exatamente 1 padrão, encontrou ${defaults.length}`);
  }

  // 4. Todos os IDs históricos usados no projeto continuam existindo no catálogo
  const required = ['gemini-4-hydrogen', 'gemini-4-carbon', 'gemini-4-neon', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite-image', 'gemini-embedding-2'];
  for (const id of required) {
    assert.ok(isKnownGeminiModelId(id), `Modelo exigido "${id}" ausente do catálogo`);
  }

  // 5. Alias legados apontam para IDs reais e são normalizados
  for (const [legacy, target] of Object.entries(LEGACY_GEMINI_MODEL_ALIASES)) {
    assert.ok(isKnownGeminiModelId(target), `Alias ${legacy} -> ${target} aponta para ID desconhecido`);
    assert.equal(normalizeGeminiModelId(legacy), target, `normalizeGeminiModelId deve aplicar alias ${legacy}`);
  }

  // 6. IDs desconhecidos vazios/ inválidos caem no padrão do papel
  assert.equal(normalizeGeminiModelId('', 'agent'), getDefaultModel('agent').id);
  assert.equal(normalizeGeminiModelId('   ', 'agent'), getDefaultModel('agent').id);
  assert.equal(normalizeGeminiModelId('modelo-inventado', 'agent'), getDefaultModel('agent').id);
  assert.equal(normalizeGeminiModelId(undefined, 'embeddings'), getDefaultModel('embeddings').id);

  // 7. Seletores de UI não misturam papéis
  for (const m of TEXT_MODEL_OPTIONS) {
    assert.ok(m.role === 'agent' || m.role === 'fast', `Modelo de texto ${m.id} não é agent/fast`);
  }
  for (const m of IMAGE_MODEL_OPTIONS) assert.equal(m.role, 'image');
  for (const m of EMBEDDING_MODEL_OPTIONS) assert.equal(m.role, 'embeddings');

  // 8. O catálogo embutido na UI deve ser o MESMO exportado pelo Worker
  const workerCatalog = functionsGeminiCatalog();
  assert.deepEqual(
    workerCatalog.map(m => `${m.id}:${m.role}:${m.tier}`).sort(),
    GEMINI_MODELS.map(m => `${m.id}:${m.role}:${m.tier}`).sort(),
    'Worker functions/api/llm/models.ts e src/config/geminiModels.ts devem estar sincronizados',
  );
}

/** Lê o catálogo servido por functions/api/llm/models.ts sem depender do runtime do Worker. */
function functionsGeminiCatalog(): { id: string; role: string; tier: string }[] {
  const src = fsSync.readFileSync(path.resolve(process.cwd(), 'functions/api/llm/models.ts'), 'utf8');
  const block = src.match(/GEMINI_CATALOG\s*=\s*\[([\s\S]*?)\n\];/);
  assert.ok(block, 'functions/api/llm/models.ts deve conter um array GEMINI_CATALOG');
  const entries: { id: string; role: string; tier: string }[] = [];
  for (const line of block[1].split('\n')) {
    const id = line.match(/id:\s*'([^']+)'/)?.[1];
    if (!id) continue;
    entries.push({
      id,
      role: line.match(/role:\s*'([^']+)'/)?.[1] ?? '',
      tier: line.match(/tier:\s*'([^']+)'/)?.[1] ?? '',
    });
  }
  return entries;
}

function testByokPersistenceNeverWritesPlaintext() {
  // Guarda de contrato estático no store: nenhuma regressão pode voltar a
  // gravar `JSON.stringify(next)` (que contém chaves BYOK em claro).
  const settingsSource = fsSync.readFileSync(path.resolve(process.cwd(), 'src/store/settingsStore.ts'), 'utf8');
  const normalized = settingsSource.replace(/\s+/g, ' ');
  assert.ok(
    !normalized.includes('localStorage.setItem(LLM_STORAGE_KEY, JSON.stringify(next))'),
    'setLlmModels não pode gravar chaves BYOK em texto puro no localStorage',
  );
  assert.ok(
    normalized.includes('persistLlmWithCrypto(next)'),
    'setLlmModels deve delegar ao caminho criptografado persistLlmWithCrypto',
  );
  assert.ok(normalized.includes('withoutExternalKeys'), 'Persistência deve remover chaves externas antes de gravar');
  assert.ok(settingsSource.includes('pagehide'), 'Persistência BYOK deve flushar em pagehide');
  assert.ok(settingsSource.includes('visibilitychange'), 'Persistência BYOK deve flushar em visibilitychange');
  assert.ok(settingsSource.includes('flushLlmPersist'), 'Store deve expor flushLlmPersist()');
}

function testProviderEndpointsAndActionTrigger() {
  // ---- 0. endpointUrl realmente chega ao fetch ------------------------
  const clientSource = fsSync.readFileSync(path.resolve(process.cwd(), 'src/modules/llm/client.ts'), 'utf8');
  assert.ok(!clientSource.includes("fetch('/api/llm/chat'"), 'client deve respeitar endpointUrl, não hardcodar /api/llm/chat');
  assert.ok(clientSource.includes('endpointUrl'), 'endpointUrl deve ser lido no client');
  // Um proxy configurado sem chave também é uma chamada direta (gateway injeta a chave)
  assert.ok(clientSource.includes('hasCustomEndpoint('), 'proxy sem chave deve ser suportado (hasCustomEndpoint)');

  // ---- 1. endpointUrl respeitado, fallback limpo e barras finais ----------
  assert.equal(resolveProviderEndpoint('openai', ''), 'https://api.openai.com/v1/chat/completions');
  assert.equal(resolveProviderEndpoint('openai', '   '), 'https://api.openai.com/v1/chat/completions');
  assert.equal(resolveProviderEndpoint('local', undefined), 'http://localhost:11434/v1/chat/completions');
  assert.equal(resolveProviderEndpoint('gemini', 'not a url'), '/api/llm/chat');
  // Barras finais removidas (sem `//` na rota)
  assert.equal(
    resolveProviderEndpoint('openai', 'https://gateway.example.com/v1/chat/completions///'),
    'https://gateway.example.com/v1/chat/completions',
  );
  assert.equal(
    resolveProviderEndpoint('openrouter', ' http://127.0.0.1:4000/v1/chat/completions/ '),
    'http://127.0.0.1:4000/v1/chat/completions',
  );
  // Proxy relativo ao próprio site é preservado
  assert.equal(resolveProviderEndpoint('openai', '/api/proxy/openai/v1/chat/completions'), '/api/proxy/openai/v1/chat/completions');

  // ---- 2. URL do Gemini aceita as formas reais de proxy -------------------
  const official = resolveGeminiGenerateEndpoint({ endpointUrl: '', apiKey: 'k' } as never, 'gemini-4-hydrogen', 'abc');
  assert.equal(
    official,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=abc',
  );
  assert.equal(
    buildGeminiGenerateUrl('https://x.dev/v1beta', 'gemini-4-neon'),
    'https://x.dev/v1beta/models/gemini-4-neon:generateContent',
  );
  assert.equal(
    buildGeminiGenerateUrl('https://x.dev/v1beta/models', 'gemini-4-neon'),
    'https://x.dev/v1beta/models/gemini-4-neon:generateContent',
  );
  const fullEndpoint = 'https://x.dev/v1beta/models/gemini-4-neon:generateContent';
  assert.equal(buildGeminiGenerateUrl(fullEndpoint, 'gemini-4-hydrogen'), fullEndpoint);
  // Proxy relativo recebe barra inicial; chave não é duplicada
  const proxied = resolveGeminiGenerateEndpoint({ endpointUrl: '/api/gemini/v1beta/', apiKey: 'k' } as never, 'gemini-4-hydrogen', 'abc');
  assert.equal(proxied, '/api/gemini/v1beta/models/gemini-4-hydrogen:generateContent?key=abc');
  // Proxy que injeta a própria chave: sem chave no cliente → sem `?key=` vazio
  assert.equal(
    resolveGeminiGenerateEndpoint({ endpointUrl: 'https://gw.dev/v1beta', apiKey: '' } as never, 'gemini-4-hydrogen', ''),
    'https://gw.dev/v1beta/models/gemini-4-hydrogen:generateContent',
  );
  assert.equal(
    resolveGeminiGenerateEndpoint({ endpointUrl: 'https://x.dev/g?key=zzz', apiKey: 'k' } as never, 'gemini-4-hydrogen', 'abc'),
    'https://x.dev/g/models/gemini-4-hydrogen:generateContent?key=zzz',
    'Chave já presente na URL não pode ser duplicada (caminho do modelo ainda é aplicado)',
  );

  // ---- 3. mode ANY só com comando real de manipulação --------------------
  // Comandos claros → gatilho
  assert.equal(detectActionTrigger('crie um cubo na origem'), 'create');
  assert.equal(detectActionTrigger('adicionar uma esfera azul'), 'create');
  assert.equal(detectActionTrigger('mova o cubo para 2 no eixo X'), 'transform');
  assert.equal(detectActionTrigger('rotacione a câmera 45 graus'), 'transform');
  assert.equal(detectActionTrigger('delete o objeto que selecionei'), 'delete');
  assert.equal(detectActionTrigger('crie uma animação de caminhada'), 'animate');
  assert.equal(detectActionTrigger('aplique um material metálico nesse objeto'), 'material');
  assert.equal(detectActionTrigger('adicione uma luz pontual'), 'scene');

  // Perguntas e conversa → AUTO (sem gatilho)
  assert.equal(detectActionTrigger('o que é um rig?'), null);
  assert.equal(detectActionTrigger('como funciona a câmera?'), null);
  assert.equal(detectActionTrigger('explique a diferença entre ik e fk'), null);
  assert.equal(detectActionTrigger('qual a melhor luz para retrato'), null);
  assert.equal(detectActionTrigger('me mostrar a cena atual'), null, 'Pedido de visualização não deve forçar ferramenta');
  assert.equal(detectActionTrigger('quero ver o render'), null);
  assert.equal(detectActionTrigger(''), null);
  assert.equal(detectActionTrigger('obrigado!'), null);

  // E o client NÃO pode mais forçar ANY fora do gatilho: só pode existir
  // UMA ocorrência de `'ANY'` e ela deve ser o ternário condicional.
  assert.ok(
    clientSource.includes("mode: forceFunctionCalling ? 'ANY' : 'AUTO'"),
    'client.ts deve usar mode AUTO por padrão e ANY só sob forceFunctionCalling',
  );
  assert.equal(
    (clientSource.match(/'ANY'/g) ?? []).length,
    1,
    "mode ANY só pode aparecer no ternário condicional (nenhum uso incondicional de 'ANY')",
  );
}

function testWorkspaceArchitectureAndShortcuts() {
  const appSource = fsSync.readFileSync(path.resolve(process.cwd(), 'src/app/App.tsx'), 'utf8');
  const hostSource = fsSync.readFileSync(path.resolve(process.cwd(), 'src/app/WorkspaceViewportHost.tsx'), 'utf8');
  const barSource = fsSync.readFileSync(path.resolve(process.cwd(), 'src/components/WorkspacesBar.tsx'), 'utf8');

  // 1. Zero unmount: a Viewport é um filho de `key` ESTÁVEL dentro de um único
  //    contêiner flex — nunca dentro de um ramo condicional de aba.
  assert.ok(
    !/<Viewport3D[\s>]/.test(appSource),
    'App.tsx não pode montar <Viewport3D> diretamente: use WorkspaceViewportHost',
  );
  assert.ok(appSource.includes('viewportHostNode'), 'App deve manter o host num ReactElement memoizado');
  assert.ok(
    /aria-hidden=\{!VIEWPORT_VISIBLE_SPACES\.has\(layout\.activeSpace\)\}/.test(appSource),
    'O slot da Viewport deve continuar montado e apenas oculto por display',
  );
  assert.ok(
    appSource.includes("display: VIEWPORT_VISIBLE_SPACES.has(layout.activeSpace) ? 'flex' : 'none'"),
    'Workspaces não-3D devem ocultar o slot com display:none (não desmontar)',
  );
  // Nenhum `<Viewport3D` pode estar sob `activeSpace === …` em App.
  const viewportBlocks = appSource.match(/activeSpace === '[a-z]+'[\s\S]{0,200}Viewport3D/g) ?? [];
  assert.equal(viewportBlocks.length, 0, 'Nenhum ramo condicional de aba pode montar a Viewport');

  // 2. Host: monta uma vez e troca só display.
  assert.ok(hostSource.includes('mountedRef'), 'Host deve manter o canvas montado após a primeira exibição');
  assert.ok(hostSource.includes("display: visible ? 'flex' : 'none'"), 'Host deve alternar display em vez de desmontar');
  assert.ok(!hostSource.includes('workspaceContext'), 'Host não deve ramificar layout por contexto de aba');

  // 3. Atalhos Ctrl+1..9 com guarda de input e as 9 abas.
  assert.ok(barSource.includes('isTypingTarget'), 'Atalhos devem ignorar campos de digitação');
  assert.ok(appSource.includes('workspaceForDigit'), 'App deve usar workspaceForDigit para Ctrl+1..9');
  const shortcuts = Array.from(barSource.matchAll(/shortcut:\s*'(Ctrl\+[1-9])'/g)).map(m => m[1]);
  assert.equal(shortcuts.length, 9, 'Cada uma das 9 abas deve declarar um atalho Ctrl+1..9');

  // 4. Rótulos curtos, sem sobreposição funcional.
  const tabLabels = Array.from(barSource.matchAll(/label:\s*'([^']+)'/g)).map(m => m[1]);
  assert.deepEqual(tabLabels, [
    'Assets', 'Cena', 'UV', 'Texturas', 'Pintura', 'Rigging', 'Câmera', 'Animação', 'LabActions',
  ], 'Rótulos das abas devem ser curtos e sem sobreposição funcional');
  assert.ok(!tabLabels.some(l => l.includes('&')), 'Nenhum rótulo de aba deve concatenar funções com "&"');

  // 5. Regra de contexto única (timeline/visibilidade) mora em WorkspacesBar.
  assert.ok(barSource.includes('WORKSPACE_CONTEXT'), 'Regra de contexto por aba deve ser centralizada');
  assert.ok(barSource.includes('wantsTimeline'), 'Contexto deve declarar a política de timeline');
}

async function main() {
  const suites: Array<[string, () => void | Promise<void>]> = [
    ['1. Presets, Character Config & Arm Orientation', testPresetsAndCharacterConfig],
    ['2. Quaternion SLERP & Bilateral Pose Mirror', testQuaternionSlerpAndMirror],
    ['3. Anatomical Clamps, Two-Bone IK & Smart Blend', testClampsTwoBoneIkAndStrips],
    ['4. UE5 Bone Symmetry & Auxiliary Exclusion', testBoneSymmetryAndExclusions],
    ['5. Default UE5 GLB Sanitize, 12-Stage Deformation & Export', testDefaultGlbRigDeformationAndExport],
    ['6. Blender 5.3+ Format 17 Binary Auditor', testBlendBinaryAuditor],
    ['7. Unified Loaders, JSZip Batch Export & Backup Roundtrip', testUnifiedLoadersZipAndBackupRoundtrip],
    ['8. i18n Dictionary Key Parity & Compatibility', testI18nDictionaryParity],
    ['9. Stepper State Derivation & Revision Invalidation', testStepperStateDerivation],
    ['10. Monotonic Revision & Undo/Redo Invalidation (FASE 2)', testRevisionMonotonicityAndUndoRedo],
    ['11. MotionGen Client Retry, Cancel, Timeout & Invalid BVH (FASE 5)', testMotionGenClientReliability],
    ['12. Conditional Retarget Confidence & Export Unit Scaling (FASE 6)', testConditionalRetargetAndExportScaling],
    ['13. Clean Export Hierarchy, Non-Mutation & GLB Verification (FASE 7)', testCleanExportHierarchyAndGlbVerification],
    ['14. Dynamic Skeleton Channel & Primary Bone Counts', testDynamicBoneAndChannelCounts],
    ['15. Object Editing, Shortcuts, Pre-Drag Undo/Redo & MoGraph Pipeline', testObjectEditingShortcutsAndMographPipeline],
    ['16. Theatre-like Motion Engine (Project/Sheet/Keyframes/Bezier/JSON)', testTheatreLikeEngine],
    ['17. Gemini Model Catalog (fonte única, aliases legados, sincronia Worker)', testGeminiModelCatalog],
    ['18. BYOK Persistence (sem plaintext, flush em pagehide)', testByokPersistenceNeverWritesPlaintext],
    ['19. Provider Endpoints (endpointUrl/fallback) & Gatilho de Ação (AUTO/ANY)', testProviderEndpointsAndActionTrigger],
    ['20. Workspace Tabs (zero unmount da Viewport, rótulos únicos, Ctrl+1..9)', testWorkspaceArchitectureAndShortcuts],
  ];

  for (const [name, fn] of suites) {
    await fn();
    console.log(`PASS: ${name}`);
  }
  console.log(`\nALL ${suites.length} AUTOMATED SUITES PASSED (${ALL_BONES.length} bones, 12 deformation checks).`);
}

main().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
