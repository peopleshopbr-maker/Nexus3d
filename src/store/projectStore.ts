import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import * as THREE from 'three';
import type {
  Project,
  Scene,
  SceneObject,
  Material,
  ObjectTransform,
  ObjectModifier,
  ModifierType,
  LightKind,
  OperationHistoryEntry,
  JobItem,
  PaintLayer,
  MoodboardNode,
  MoodboardEdge,
  CameraShot,
  CameraKeyframe,
  AssetLibraryItem,
  ObjectKeyframe,
  SceneAnimationState,
  RigSpec,
  RigLimbId,
  ActionSlotClip,
  MaterialGeometryGroup,
} from './types';
import type { PrimitiveKind } from '../utils/meshEditor';
import type { ToastItem, ToastKind } from '../components/ui/Toast';
import { buildBufferGeometryFromSpec, coalesceMaterialGroups } from '../lib/threeMeshBuilder';
import {
  mapImportedAnimationsToObjectKeyframes,
  type ImportedModelBundle,
} from '../lib/gltfImporter';
import {
  DEFAULT_BONE_COLLECTIONS,
  generatePresetBones,
  generateDefaultJointGuides,
  generateBonesFromGuides,
  generateRigifyAnimationClip,
  inferBoneCollection,
  isHumanoidMeshBounds,
  solveTwoBoneIK,
  type RigPreset,
  type RigifyAnimPreset,
} from '../modules/animation/riggingEngine';
import { DEFAULT_MOGRAPH_CLONER, type MoGraphClonerConfig } from '../engine/mographEngine';

export type ToolType = 'select' | 'cursor' | 'translate' | 'rotate' | 'scale';
export type InteractionMode = 'OBJECT' | 'EDIT';
export type ShadingMode = 'SOLID' | 'WIREFRAME' | 'MATERIAL' | 'RENDERED';
export type AgentBuildMode = 'sandbox' | 'scene-build';

const PROJECT_IDB_KEY = 'mixar_web_active_project_v1';

export function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function cloneScene(scene: Scene): Scene {
  return JSON.parse(JSON.stringify(scene)) as Scene;
}

export function createDefaultLayer(partial: Partial<PaintLayer> & { name: string }): PaintLayer {
  return {
    id: partial.id || `layer_${makeUuid().slice(0, 6)}`,
    name: partial.name,
    kind: partial.kind || 'raster',
    blendMode: partial.blendMode || 'normal',
    opacity: partial.opacity ?? 1,
    visible: partial.visible ?? true,
    color: partial.color || '#4169E1',
    roughnessValue: partial.roughnessValue,
    metalnessValue: partial.metalnessValue,
    proceduralType: partial.proceduralType,
    proceduralScale: partial.proceduralScale ?? 6,
    imageDataUrl: partial.imageDataUrl,
    maskDataUrl: partial.maskDataUrl,
    maskEnabled: partial.maskEnabled ?? false,
    maskUvIslandFilter: partial.maskUvIslandFilter ?? null,
    channels: partial.channels || {
      color: true,
      roughness: false,
      metalness: false,
      normal: false,
      height: false,
      emissive: false,
    },
    modifiers: partial.modifiers || {
      hue: 0,
      saturation: 1,
      value: 1,
      invert: false,
      blur: 0,
      levelsContrast: 1,
      sharpen: 0,
    },
    groupName: partial.groupName,
  };
}

export function createDefaultShot(name = 'Shot 1'): CameraShot {
  return {
    id: `shot_${makeUuid().slice(0, 6)}`,
    name,
    focalLengthMm: 50,
    aspect: '16:9',
    panoramic360: false,
    interpolation: 'ease',
    speed: 0,
    dof: { enabled: false, aperture: 2.8, focusDistance: 6.5 },
    keys: [
      { id: `key_${makeUuid().slice(0, 5)}`, timeSec: 0, pos: [6, 4.2, 7], target: [0, 0.6, 0] },
      { id: `key_${makeUuid().slice(0, 5)}`, timeSec: 2, pos: [0, 3.2, 8], target: [0, 0.7, 0] },
      { id: `key_${makeUuid().slice(0, 5)}`, timeSec: 4, pos: [-5.5, 4.5, 6], target: [0, 0.6, 0] },
    ],
  };
}

export function createDefaultScene(name = 'Cena Principal', id = 'scene_main'): Scene {
  const mat1Id = 'mat_mixar_green';
  const mat2Id = 'mat_cyber_blue';
  const mat3Id = 'mat_neon_pink';

  const obj1Id = 'obj_cube_1';
  const obj2Id = 'obj_sphere_2';
  const obj3Id = 'obj_ico_3';
  const lightId = 'obj_light_key';
  const camId = 'obj_cam_main';

  const materials: Record<string, Material> = {
    [mat1Id]: {
      id: mat1Id,
      name: 'Mixar_Emerald_PBR',
      mode: 'layered',
      textureResolution: 1024,
      pbr: {
        baseColor: '#4169E1',
        roughness: 0.25,
        metalness: 0.72,
        emissive: '#000000',
        emissiveIntensity: 0,
        normalScale: 1,
        opacity: 1,
      },
      layerStack: [
        createDefaultLayer({
          id: 'l1',
          name: 'Base Emerald',
          kind: 'solid',
          color: '#4169E1',
          channels: { color: true, roughness: true, metalness: true, normal: false, height: false, emissive: false },
          roughnessValue: 0.28,
          metalnessValue: 0.65,
        }),
        createDefaultLayer({
          id: 'l2',
          name: 'Brushed Noise',
          kind: 'procedural',
          proceduralType: 'scratched-metal',
          blendMode: 'overlay',
          opacity: 0.35,
          color: '#9fb3a5',
          channels: { color: true, roughness: true, metalness: false, normal: true, height: true, emissive: false },
          roughnessValue: 0.5,
        }),
      ],
    },
    [mat2Id]: {
      id: mat2Id,
      name: 'Cyber_Cobalt',
      mode: 'pbr',
      textureResolution: 1024,
      pbr: {
        baseColor: '#3B82F6',
        roughness: 0.16,
        metalness: 0.88,
        emissive: '#000000',
        emissiveIntensity: 0,
        normalScale: 1,
        opacity: 1,
      },
      layerStack: [createDefaultLayer({ id: 'l2_base', name: 'Cobalt Base', kind: 'solid', color: '#3B82F6' })],
    },
    [mat3Id]: {
      id: mat3Id,
      name: 'Studio_Magenta',
      mode: 'pbr',
      textureResolution: 1024,
      pbr: {
        baseColor: '#EC4899',
        roughness: 0.34,
        metalness: 0.45,
        emissive: '#000000',
        emissiveIntensity: 0,
        normalScale: 1,
        opacity: 1,
      },
      layerStack: [createDefaultLayer({ id: 'l3_base', name: 'Magenta Base', kind: 'solid', color: '#EC4899' })],
    },
  };

  const objects: Record<string, SceneObject> = {
    [obj1Id]: {
      id: obj1Id,
      name: 'Mixar_Core_Cube',
      type: 'MESH',
      parentId: null,
      collection: 'Collection',
      transform: { pos: [0, 0.6, 0], rot: [0, 0, 0], scale: [1, 1, 1] },
      visible: true,
      locked: false,
      geometry: { kind: 'primitive', primitive: 'cube' },
      materialId: mat1Id,
      modifiers: [],
      uvSets: ['UVMap'],
      activeUvSet: 'UVMap',
    },
    [obj2Id]: {
      id: obj2Id,
      name: 'Cyber_Sphere',
      type: 'MESH',
      parentId: null,
      collection: 'Collection',
      transform: { pos: [2.4, 0.8, 0], rot: [0, 0, 0], scale: [1, 1, 1] },
      visible: true,
      locked: false,
      geometry: { kind: 'primitive', primitive: 'sphere' },
      materialId: mat2Id,
      modifiers: [],
      uvSets: ['UVMap'],
      activeUvSet: 'UVMap',
    },
    [obj3Id]: {
      id: obj3Id,
      name: 'Mixie_Ico',
      type: 'MESH',
      parentId: null,
      collection: 'Collection',
      transform: { pos: [-2.4, 0.75, 0], rot: [0, 0.45, 0], scale: [1, 1, 1] },
      visible: true,
      locked: false,
      geometry: { kind: 'primitive', primitive: 'monkey' },
      materialId: mat3Id,
      modifiers: [],
      uvSets: ['UVMap'],
      activeUvSet: 'UVMap',
    },
    [lightId]: {
      id: lightId,
      name: 'Key_Light',
      type: 'LIGHT',
      parentId: null,
      collection: 'Lighting',
      transform: { pos: [5, 8, 6], rot: [0, 0, 0], scale: [1, 1, 1] },
      visible: true,
      locked: false,
      light: { kind: 'point', color: '#ffffff', intensity: 1.8, distance: 35 },
      modifiers: [],
      uvSets: [],
    },
    [camId]: {
      id: camId,
      name: 'Main_Camera',
      type: 'CAMERA',
      parentId: null,
      collection: 'Cameras',
      transform: { pos: [6, 4.5, 7], rot: [-0.4, 0.6, 0], scale: [1, 1, 1] },
      visible: true,
      locked: false,
      camera: { focalLengthMm: 50, near: 0.1, far: 1000 },
      modifiers: [],
      uvSets: [],
    },
  };

  const shot1 = createDefaultShot('Motion Shot 1');

  return {
    id,
    name,
    sessionId: `sess_${makeUuid().slice(0, 8)}`,
    objects,
    materials,
    rootIds: [obj1Id, obj2Id, obj3Id, lightId, camId],
    collections: ['Collection', 'Lighting', 'Cameras'],
    world: {
      hdri: 'studio',
      color: '#121212',
      strength: 1.0,
    },
    render: {
      engine: 'eevee',
      samples: 32,
      resolution: [1920, 1080],
      fps: 24,
    },
    shots: [shot1],
    activeShotId: shot1.id,
    animation: {
      fps: 24,
      startFrame: 1,
      endFrame: 120,
      currentFrame: 1,
      keyframes: [],
    },
    mographConfig: DEFAULT_MOGRAPH_CLONER,
  };
}

export function createInitialProject(): Project {
  const defaultScene = createDefaultScene();
  return {
    id: 'proj_mixar_default',
    name: 'Motion Studio Project',
    version: '1.0.0',
    scenes: [defaultScene],
    activeSceneId: defaultScene.id,
    assets: [
      {
        id: 'asset_studio_cube',
        name: 'Mixar Core Cube',
        kind: 'glb',
        tags: ['hard-surface', 'base', 'cube'],
        description: 'Cubo metálico esmeralda base do estúdio Mixar',
        geometryPayload: { kind: 'primitive', primitive: 'cube' },
        createdAt: new Date().toISOString(),
      },
      {
        id: 'asset_emerald_mat',
        name: 'Emerald Brushed Metal',
        kind: 'material',
        tags: ['metal', 'pbr', 'verde', 'arranhado'],
        description: 'Material PBR metálico verde escovado com micro-rugosidade',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'asset_studio_hdri',
        name: 'Studio Softbox HDRI',
        kind: 'hdri',
        tags: ['iluminação', 'estúdio', 'hdri'],
        description: 'Ambiente de iluminação de estúdio equilibrado para lookdev',
        createdAt: new Date().toISOString(),
      },
    ],
    proceduralPresets: [],
    moodboard: {
      nodes: [
        {
          id: 'mb_text_1',
          kind: 'text',
          x: 60,
          y: 80,
          w: 240,
          h: 130,
          title: 'Conceito Inicial',
          content: 'Troféu futurista metálico verde esmeralda com base hexagonal',
        },
        {
          id: 'mb_imggen_1',
          kind: 'img-gen',
          x: 360,
          y: 80,
          w: 240,
          h: 220,
          title: 'Gerador de Imagem',
          content: 'Troféu futurista metálico sobre fundo neutro limpo',
          status: 'idle',
        },
        {
          id: 'mb_img3d_1',
          kind: 'img-to-3d',
          x: 660,
          y: 80,
          w: 240,
          h: 190,
          title: 'Imagem → 3D (Relief)',
          status: 'idle',
        },
      ],
      edges: [
        { id: 'edge_1', fromNodeId: 'mb_text_1', toNodeId: 'mb_imggen_1', fromSocket: 'out', toSocket: 'prompt' },
        { id: 'edge_2', fromNodeId: 'mb_imggen_1', toNodeId: 'mb_img3d_1', fromSocket: 'image', toSocket: 'image' },
      ],
    },
    rules: [
      {
        id: 'rule_default_1',
        scope: 'global',
        text: 'Use unidades em metros (eixo Y para cima). Mantenha nomes claros e hierarquia organizada.',
        enabled: true,
      },
    ],
    chatSessions: [],
    updatedAt: new Date().toISOString(),
  };
}

export function ensureUniqueObjectName(scene: Scene, desired: string, excludeId?: string): string {
  const base = desired.trim().replace(/\s+/g, '_') || 'Object';
  const existing = new Set(
    Object.values(scene.objects)
      .filter(o => o.id !== excludeId)
      .map(o => o.name)
  );
  if (!existing.has(base)) return base;
  let counter = 1;
  while (existing.has(`${base}.${String(counter).padStart(3, '0')}`)) {
    counter++;
  }
  return `${base}.${String(counter).padStart(3, '0')}`;
}

export function findObjectByNameOrId(scene: Scene, nameOrId: string): SceneObject | undefined {
  if (scene.objects[nameOrId]) return scene.objects[nameOrId];
  return Object.values(scene.objects).find(o => o.name === nameOrId);
}

interface ProjectStoreState {
  project: Project;
  hydrated: boolean;
  selectedId: string | null;
  selectedIds: string[];
  activeTool: ToolType;
  interactionMode: InteractionMode;
  shadingMode: ShadingMode;
  showGrid: boolean;
  snapEnabled: boolean;
  cursor3D: [number, number, number];
  isolatedIds: string[] | null;
  xrayMode: boolean;
  lastNonWireShading: ShadingMode;
  proportionalEdit: boolean;
  proportionalFalloff: 'smooth' | 'linear' | 'sharp';
  pivotMode: 'median' | 'cursor' | 'individual' | 'active';
  editElementMode: 'vertex' | 'edge' | 'face';
  transformAxisLock: 'none' | 'x' | 'y' | 'z' | 'yz' | 'xz' | 'xy';
  toolbarVisible: boolean;
  lastRenderDataUrl: string | null;
  agentBuildMode: AgentBuildMode;
  renderInProgress: boolean;

  undoStack: OperationHistoryEntry[];
  redoStack: OperationHistoryEntry[];
  agentTurnUndoBase: { turnId: string; label: string; sceneSnapshot: Scene } | null;

  captureViewportFn: ((opts?: { mode?: 'solid' | 'material'; width?: number; height?: number }) => string | null) | null;
  focusSelectedFn: (() => void) | null;
  focusAllFn: (() => void) | null;
  setCameraPresetFn: ((preset: 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom' | 'iso') => void) | null;
  activateCameraViewFn: (() => void) | null;
  invertViewFn: (() => void) | null;
  toggleOrthoFn: (() => void) | null;
  stepOrbitFn: ((dThetaDeg: number, dPhiDeg: number) => void) | null;
  stepZoomFn: ((factor: number) => void) | null;
  toggleWalkModeFn: (() => void) | null;
  startSelectModeFn: ((mode: 'box' | 'circle' | null) => void) | null;
  startModalTransformFn: ((tool: 'translate' | 'rotate' | 'scale') => void) | null;
  openAddMenuFn: (() => void) | null;

  jobs: JobItem[];
  toasts: ToastItem[];

  // Animation Timeline & Rigging runtime state
  selectedBoneId: string | null;
  timelineFrame: number;
  isPlayingTimeline: boolean;
  timelineLoop: boolean;
  autoKeyEnabled: boolean;
  timelineExpanded: boolean;
  weightPaintMode: boolean;
  motionTrailsEnabled: boolean;
  footLockEnabled: boolean;

  hydrateFromIdb: () => Promise<void>;
  newProject: (name?: string) => void;
  loadProjectData: (project: Project) => void;
  setProjectName: (name: string) => void;

  setActiveScene: (sceneId: string) => void;
  createScene: (name: string) => Scene;
  ensureAgentLane: (parentSceneId: string) => Scene;
  mergeAgentLane: (laneSceneId: string) => boolean;

  selectObject: (id: string | null, additive?: boolean) => void;
  selectAllObjects: () => void;
  invertSelection: () => void;
  selectSimilarObjects: () => void;
  hideSelected: () => void;
  unhideAllObjects: () => void;
  hideUnselected: () => void;
  duplicateLinked: () => void;
  joinSelectedMeshes: () => boolean;
  applyObjectTransform: (id: string) => boolean;
  resetObjectTransform: (id: string, kind?: 'all' | 'pos' | 'rot' | 'scale') => boolean;
  mirrorSelectedAxis: (axis: 'x' | 'y' | 'z') => boolean;
  snapSelectedToCursor: () => void;
  snapCursorToSelected: () => void;
  setActiveTool: (tool: ToolType) => void;
  setInteractionMode: (mode: InteractionMode) => void;
  setShadingMode: (mode: ShadingMode) => void;
  toggleWireframeShading: () => void;
  toggleXrayMode: () => void;
  toggleProportionalEdit: () => void;
  cycleProportionalFalloff: () => void;
  setPivotMode: (mode: 'median' | 'cursor' | 'individual' | 'active') => void;
  setEditElementMode: (mode: 'vertex' | 'edge' | 'face') => void;
  setTransformAxisLock: (lock: 'none' | 'x' | 'y' | 'z' | 'yz' | 'xz' | 'xy') => void;
  toggleToolbarVisible: () => void;
  setLastRenderDataUrl: (url: string | null) => void;
  setShowGrid: (show: boolean) => void;
  setSnapEnabled: (snap: boolean) => void;
  setCursor3D: (pos: [number, number, number]) => void;
  toggleIsolateSelected: () => void;
  setAgentBuildMode: (mode: AgentBuildMode) => void;
  setRenderInProgress: (busy: boolean) => void;

  registerViewportActions: (fns: {
    capture: ((opts?: { mode?: 'solid' | 'material'; width?: number; height?: number }) => string | null) | null;
    focus: (() => void) | null;
    focusAll?: (() => void) | null;
    preset: ((preset: 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom' | 'iso') => void) | null;
    cameraView?: (() => void) | null;
    invertView?: (() => void) | null;
    toggleOrtho?: (() => void) | null;
    stepOrbit?: ((dThetaDeg: number, dPhiDeg: number) => void) | null;
    stepZoom?: ((factor: number) => void) | null;
    toggleWalk?: (() => void) | null;
    startSelectMode?: ((mode: 'box' | 'circle' | null) => void) | null;
    startModalTransform?: ((tool: 'translate' | 'rotate' | 'scale') => void) | null;
    openAddMenu?: (() => void) | null;
  }) => void;

  mutateActiveScene: (
    mutator: (scene: Scene) => boolean | void,
    opts?: { label?: string; source?: 'user' | 'agent'; recordUndo?: boolean; targetSceneId?: string }
  ) => boolean;
  beginAgentTurnUndo: (turnId: string, label: string) => void;
  commitAgentTurnUndo: () => void;
  discardAgentTurnUndo: () => void;
  undo: () => void;
  redo: () => void;
  revertToOperation: (opId: string) => void;

  addPrimitiveObject: (kind: PrimitiveKind, atPos?: [number, number, number]) => SceneObject;
  addCustomMeshObject: (opts: {
    name: string;
    positions: number[];
    indices?: number[];
    normals?: number[];
    uvs?: number[];
    colors?: number[];
    textureDataUrl?: string;
  }) => SceneObject;
  importModelBundleIntoScene: (
    bundle: ImportedModelBundle,
    baseName: string
  ) => {
    rootSelectId: string | null;
    meshCount: number;
    rigCount: number;
    autoRiggedCount: number;
    animFrames: number;
  };
  addLightObject: (kind: LightKind) => SceneObject;
  addEmptyObject: () => SceneObject;
  duplicateSelected: () => void;
  deleteSelected: () => void;
  renameObjectById: (id: string, nextName: string) => boolean;
  setParentById: (childId: string, parentId: string | null) => boolean;
  updateTransformById: (id: string, patch: Partial<ObjectTransform>, recordUndo?: boolean) => void;

  groupSelectedInNull: () => void;
  ungroupSelected: () => void;
  resetPSR: (id: string) => void;
  makeSelectedEditable: () => void;
  insertKeyframePSR: () => void;
  applyEasyEase: () => void;
  addMographCloner: (type: 'linear' | 'grid' | 'radial', targetId?: string) => void;
  updateMaterialByObjectId: (objectId: string, patch: Partial<Material['pbr']>, recordUndo?: boolean) => void;
  addModifierByObjectId: (objectId: string, modType: ModifierType) => ObjectModifier | null;
  removeModifierByObjectId: (objectId: string, modId: string) => void;

  // Phase 2: Paint layers & procedural library
  addPaintLayer: (materialId: string, layer: Partial<PaintLayer> & { name: string }) => PaintLayer | null;
  updatePaintLayer: (materialId: string, layerId: string, patch: Partial<PaintLayer>) => void;
  removePaintLayer: (materialId: string, layerId: string) => void;
  saveProceduralPreset: (layer: PaintLayer) => void;

  // Phase 3: Jobs
  addJob: (job: JobItem) => void;
  updateJob: (id: string, patch: Partial<JobItem>) => void;
  clearFinishedJobs: () => void;

  // Phase 4: Moodboard
  addMoodboardNode: (node: MoodboardNode) => void;
  updateMoodboardNode: (id: string, patch: Partial<MoodboardNode>) => void;
  deleteMoodboardNodes: (ids: string[]) => void;
  addMoodboardEdge: (edge: MoodboardEdge) => void;
  deleteMoodboardEdge: (id: string) => void;

  // Phase 6: Director Camera Shots
  addCameraShot: (name?: string) => CameraShot;
  updateCameraShot: (shotId: string, patch: Partial<CameraShot>) => void;
  setActiveCameraShot: (shotId: string) => void;
  deleteCameraShot: (shotId: string) => void;
  addShotKeyframe: (shotId: string, kf: CameraKeyframe) => void;
  updateShotKeyframe: (shotId: string, keyId: string, patch: Partial<CameraKeyframe>) => void;
  deleteShotKeyframe: (shotId: string, keyId: string) => void;

  // MoGraph Cloner
  updateMographConfig: (patch: Partial<MoGraphClonerConfig>, commit?: boolean) => void;
  resetMographConfig: () => void;

  // Phase 7: Asset Library
  addAsset: (asset: AssetLibraryItem) => void;
  removeAsset: (id: string) => void;
  updateAssetEmbedding: (id: string, embedding: number[]) => void;

  // Animation Timeline & Rigging
  setSelectedBoneId: (boneId: string | null) => void;
  setTimelinePlaying: (playing: boolean) => void;
  setTimelineLoop: (loop: boolean) => void;
  setAutoKeyEnabled: (enabled: boolean) => void;
  setTimelineExpanded: (expanded: boolean) => void;
  setAnimationFrame: (frame: number, persistToScene?: boolean) => void;
  setAnimationConfig: (patch: Partial<Pick<SceneAnimationState, 'fps' | 'startFrame' | 'endFrame'>>) => void;
  insertKeyframe: (opts?: {
    targetId?: string;
    boneId?: string;
    frame?: number;
    interpolation?: ObjectKeyframe['interpolation'];
  }) => void;
  deleteKeyframe: (keyId: string) => void;
  deleteKeyframeAtFrame: (targetId: string, frame: number, boneId?: string) => void;
  cycleSelectedCollection: () => string | null;
  updateKeyframeInterpolation: (keyId: string, interpolation: NonNullable<ObjectKeyframe['interpolation']>) => void;
  clearObjectKeyframes: (targetId: string, boneId?: string) => void;
  createRigForObject: (objectId: string, preset: RigPreset) => RigSpec | null;
  setCustomRigForObject: (objectId: string, rig: RigSpec) => void;
  updateBonePose: (
    objectId: string,
    boneId: string,
    patch: { pos?: [number, number, number]; rot?: [number, number, number]; scale?: [number, number, number] },
    recordUndo?: boolean
  ) => void;
  resetObjectRigPose: (objectId: string) => void;
  toggleRigVisibility: (objectId: string, visible?: boolean) => void;
  removeObjectRig: (objectId: string) => void;
  applyRigifyAnimationPreset: (objectId: string, preset: RigifyAnimPreset) => boolean;
  applyTwoBoneIK: (
    objectId: string,
    limb: 'armL' | 'armR' | 'legL' | 'legR',
    targetDelta: [number, number, number]
  ) => boolean;

  toggleWeightPaintMode: () => void;
  toggleMotionTrails: () => void;
  toggleFootLock: () => void;
  toggleBoneCollection: (objectId: string, collectionId: string) => void;
  initJointGuides: (objectId: string) => void;
  updateJointGuidePos: (
    objectId: string,
    guideId: string,
    pos: [number, number, number],
    mirrorX?: boolean
  ) => void;
  generateRigFromGuides: (objectId: string) => boolean;
  mergeCharacterPartsForRig: (opts?: { objectIds?: string[]; name?: string }) => {
    ok: boolean;
    objectId?: string;
    objectName?: string;
    mergedCount: number;
    materialSlotCount: number;
    height: number;
    error?: string;
  };
  setLimbIkFk: (objectId: string, limb: RigLimbId, blend: number, poleDeg?: number) => void;
  addTimelineMarker: (frame: number, label: string) => void;
  removeTimelineMarker: (id: string) => void;
  stretchSelectedKeyframes: (factor: number) => void;
  saveActionSlot: (name: string, objectId: string) => void;
  applyActionSlot: (slotId: string) => boolean;
  reverseSelectedAnimation: () => boolean;

  pushToast: (kind: ToastKind, title: string, detail?: string) => void;
  dismissToast: (id: string) => void;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSave(project: Project) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    idbSet(PROJECT_IDB_KEY, project).catch(() => {});
  }, 350);
}

export function getActiveScene(project: Project): Scene {
  return project.scenes.find(s => s.id === project.activeSceneId) || project.scenes[0];
}

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  project: createInitialProject(),
  hydrated: false,
  selectedId: 'obj_cube_1',
  selectedIds: ['obj_cube_1'],
  activeTool: 'translate',
  interactionMode: 'OBJECT',
  shadingMode: 'MATERIAL',
  showGrid: true,
  snapEnabled: false,
  cursor3D: [0, 0, 0],
  isolatedIds: null,
  xrayMode: false,
  lastNonWireShading: 'MATERIAL',
  proportionalEdit: false,
  proportionalFalloff: 'smooth',
  pivotMode: 'median',
  editElementMode: 'vertex',
  transformAxisLock: 'none',
  toolbarVisible: true,
  lastRenderDataUrl: null,
  agentBuildMode: 'sandbox',
  renderInProgress: false,

  undoStack: [],
  redoStack: [],
  agentTurnUndoBase: null,

  captureViewportFn: null,
  focusSelectedFn: null,
  focusAllFn: null,
  setCameraPresetFn: null,
  activateCameraViewFn: null,
  invertViewFn: null,
  toggleOrthoFn: null,
  stepOrbitFn: null,
  stepZoomFn: null,
  toggleWalkModeFn: null,
  startSelectModeFn: null,
  startModalTransformFn: null,
  openAddMenuFn: null,

  jobs: [],
  toasts: [],

  selectedBoneId: null,
  timelineFrame: 1,
  isPlayingTimeline: false,
  timelineLoop: true,
  autoKeyEnabled: false,
  timelineExpanded: true,
  weightPaintMode: false,
  motionTrailsEnabled: false,
  footLockEnabled: false,

  hydrateFromIdb: async () => {
    try {
      const saved = await idbGet<Project>(PROJECT_IDB_KEY);
      if (saved && Array.isArray(saved.scenes) && saved.scenes.length > 0) {
        const defaults = createInitialProject();
        // Migrate missing shots, animation, materials layerStack fields, and moodboard/assets safely
        const migratedScenes = saved.scenes.map(sc => {
          const migratedMaterials: Record<string, Material> = {};
          for (const [mid, mat] of Object.entries(sc.materials || {})) {
            migratedMaterials[mid] = {
              ...mat,
              layerStack: (mat.layerStack || []).map(l => createDefaultLayer(l)),
            };
          }
          return {
            ...sc,
            materials: migratedMaterials,
            shots: sc.shots && sc.shots.length > 0 ? sc.shots : [createDefaultShot('Motion Shot 1')],
            activeShotId: sc.activeShotId || sc.shots?.[0]?.id,
            animation: sc.animation || {
              fps: 24,
              startFrame: 1,
              endFrame: 120,
              currentFrame: 1,
              keyframes: [],
            },
          };
        });
        const migrated: Project = {
          ...defaults,
          ...saved,
          scenes: migratedScenes,
          moodboard: saved.moodboard || defaults.moodboard,
          assets: saved.assets || defaults.assets,
        };
        const active = getActiveScene(migrated);
        const firstId = active.rootIds[0] ?? Object.keys(active.objects)[0] ?? null;
        set({
          project: migrated,
          hydrated: true,
          selectedId: firstId,
          selectedIds: firstId ? [firstId] : [],
          timelineFrame: active.animation?.currentFrame ?? 1,
        });
        return;
      }
    } catch {
      // Fallback to default
    }
    set({ hydrated: true });
  },

  newProject: (name = 'Novo Projeto Motion Studio') => {
    const fresh = createInitialProject();
    fresh.name = name;
    const active = getActiveScene(fresh);
    const firstId = active.rootIds[0] ?? null;
    scheduleSave(fresh);
    set({
      project: fresh,
      selectedId: firstId,
      selectedIds: firstId ? [firstId] : [],
      undoStack: [],
      redoStack: [],
      isolatedIds: null,
    });
  },

  loadProjectData: project => {
    const defaults = createInitialProject();
    const migratedScenes = (project.scenes || []).map(sc => {
      const migratedMaterials: Record<string, Material> = {};
      for (const [mid, mat] of Object.entries(sc.materials || {})) {
        migratedMaterials[mid] = {
          ...mat,
          layerStack: (mat.layerStack || []).map(l => createDefaultLayer(l)),
        };
      }
      return {
        ...sc,
        materials: migratedMaterials,
        shots: sc.shots && sc.shots.length > 0 ? sc.shots : [createDefaultShot('Mixar Shot 1')],
        activeShotId: sc.activeShotId || sc.shots?.[0]?.id,
        animation: sc.animation || {
          fps: 24,
          startFrame: 1,
          endFrame: 120,
          currentFrame: 1,
          keyframes: [],
        },
      };
    });
    const normalized: Project = {
      ...defaults,
      ...project,
      scenes: migratedScenes.length > 0 ? migratedScenes : defaults.scenes,
      moodboard: project.moodboard || defaults.moodboard,
      assets: project.assets || defaults.assets,
    };
    const active = getActiveScene(normalized);
    const firstId = active.rootIds[0] ?? null;
    scheduleSave(normalized);
    set({
      project: normalized,
      selectedId: firstId,
      selectedIds: firstId ? [firstId] : [],
      selectedBoneId: null,
      timelineFrame: active.animation?.currentFrame ?? 1,
      isPlayingTimeline: false,
      undoStack: [],
      redoStack: [],
      isolatedIds: null,
    });
  },

  setProjectName: name => {
    set(state => {
      const next = { ...state.project, name, updatedAt: new Date().toISOString() };
      scheduleSave(next);
      return { project: next };
    });
  },

  setActiveScene: sceneId => {
    set(state => {
      const target = state.project.scenes.find(s => s.id === sceneId);
      if (!target) return state;
      const firstId = target.rootIds[0] ?? Object.keys(target.objects)[0] ?? null;
      const next = { ...state.project, activeSceneId: sceneId, updatedAt: new Date().toISOString() };
      scheduleSave(next);
      return {
        project: next,
        selectedId: firstId,
        selectedIds: firstId ? [firstId] : [],
        selectedBoneId: null,
        timelineFrame: target.animation?.currentFrame ?? 1,
        isPlayingTimeline: false,
        isolatedIds: null,
      };
    });
  },

  createScene: name => {
    const scene = createDefaultScene(name, `scene_${makeUuid().slice(0, 8)}`);
    set(state => {
      const next: Project = {
        ...state.project,
        scenes: [...state.project.scenes, scene],
        activeSceneId: scene.id,
        updatedAt: new Date().toISOString(),
      };
      scheduleSave(next);
      return { project: next, selectedId: scene.rootIds[0] ?? null, selectedIds: scene.rootIds[0] ? [scene.rootIds[0]] : [] };
    });
    return scene;
  },

  ensureAgentLane: parentSceneId => {
    const state = get();
    const parent = state.project.scenes.find(s => s.id === parentSceneId) || getActiveScene(state.project);
    const existingLanes = state.project.scenes.filter(s => s.isAgentLane && s.parentSceneId === parent.id);
    const laneIndex = existingLanes.length + 1;
    const laneName = `agentlane:${parent.name}:${laneIndex}`;
    const cloned = cloneScene(parent);
    cloned.id = `lane_${makeUuid().slice(0, 8)}`;
    cloned.name = laneName;
    cloned.sessionId = `sess_${makeUuid().slice(0, 8)}`;
    cloned.parentSceneId = parent.id;
    cloned.isAgentLane = true;

    set(s => {
      const next: Project = {
        ...s.project,
        scenes: [...s.project.scenes, cloned],
        activeSceneId: cloned.id,
        updatedAt: new Date().toISOString(),
      };
      scheduleSave(next);
      return { project: next };
    });
    return cloned;
  },

  mergeAgentLane: laneSceneId => {
    const state = get();
    const lane = state.project.scenes.find(s => s.id === laneSceneId && s.isAgentLane);
    if (!lane || !lane.parentSceneId) return false;
    const parentIdx = state.project.scenes.findIndex(s => s.id === lane.parentSceneId);
    if (parentIdx === -1) return false;

    const mergedParent: Scene = {
      ...cloneScene(lane),
      id: lane.parentSceneId,
      name: state.project.scenes[parentIdx].name,
      sessionId: state.project.scenes[parentIdx].sessionId,
      isAgentLane: false,
      parentSceneId: undefined,
    };

    const nextScenes = state.project.scenes
      .filter(s => s.id !== lane.id)
      .map(s => (s.id === mergedParent.id ? mergedParent : s));

    const nextProject: Project = {
      ...state.project,
      scenes: nextScenes,
      activeSceneId: mergedParent.id,
      updatedAt: new Date().toISOString(),
    };
    scheduleSave(nextProject);
    set({ project: nextProject });
    return true;
  },

  selectObject: (id, additive = false) => {
    set(state => {
      if (!id) return { selectedId: null, selectedIds: [], selectedBoneId: null };
      if (!additive) {
        const changed = state.selectedId !== id;
        return { selectedId: id, selectedIds: [id], selectedBoneId: changed ? null : state.selectedBoneId };
      }
      const exists = state.selectedIds.includes(id);
      const nextIds = exists ? state.selectedIds.filter(x => x !== id) : [...state.selectedIds, id];
      return {
        selectedId: nextIds[nextIds.length - 1] ?? null,
        selectedIds: nextIds,
      };
    });
  },

  selectAllObjects: () => {
    const active = getActiveScene(get().project);
    const allIds = Object.values(active.objects).filter(o => o.visible).map(o => o.id);
    set(s => ({
      selectedIds: allIds,
      selectedId: s.selectedId && allIds.includes(s.selectedId) ? s.selectedId : allIds[0] ?? null,
    }));
  },

  invertSelection: () => {
    const active = getActiveScene(get().project);
    const curSet = new Set(get().selectedIds);
    const nextIds = Object.values(active.objects)
      .filter(o => o.visible && !curSet.has(o.id))
      .map(o => o.id);
    set({
      selectedIds: nextIds,
      selectedId: nextIds[0] ?? null,
    });
  },

  selectSimilarObjects: () => {
    const state = get();
    const active = getActiveScene(state.project);
    const base = state.selectedId ? active.objects[state.selectedId] : undefined;
    if (!base) return;
    const matches = Object.values(active.objects)
      .filter(o => o.visible && (o.materialId ? o.materialId === base.materialId : o.type === base.type))
      .map(o => o.id);
    set({ selectedIds: matches, selectedId: base.id });
  },

  hideSelected: () => {
    const ids = get().selectedIds;
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    get().mutateActiveScene(
      sc => {
        Object.values(sc.objects).forEach(o => {
          if (idSet.has(o.id)) o.visible = false;
        });
      },
      { label: 'Ocultar selecionado (H)' }
    );
    set({ selectedId: null, selectedIds: [] });
  },

  unhideAllObjects: () => {
    get().mutateActiveScene(
      sc => {
        Object.values(sc.objects).forEach(o => {
          o.visible = true;
        });
      },
      { label: 'Reexibir tudo (Alt+H)' }
    );
  },

  hideUnselected: () => {
    const ids = get().selectedIds;
    if (ids.length === 0) return;
    const keep = new Set(ids);
    get().mutateActiveScene(
      sc => {
        Object.values(sc.objects).forEach(o => {
          if (!keep.has(o.id)) o.visible = false;
        });
      },
      { label: 'Ocultar não selecionado (Shift+H)' }
    );
  },

  duplicateLinked: () => {
    const { selectedId } = get();
    if (!selectedId) return;
    let newId: string | null = null;
    get().mutateActiveScene(
      sc => {
        const orig = sc.objects[selectedId];
        if (!orig) return false;
        newId = `obj_${makeUuid().slice(0, 8)}`;
        const dup = JSON.parse(JSON.stringify(orig)) as SceneObject;
        dup.id = newId;
        dup.name = ensureUniqueObjectName(sc, `${orig.name}_Linked`);
        dup.transform.pos = [dup.transform.pos[0] + 0.8, dup.transform.pos[1], dup.transform.pos[2]];
        sc.objects[newId] = dup;
        if (!dup.parentId) sc.rootIds.push(newId);
      },
      { label: 'Duplicata vinculada (Alt+D)' }
    );
    if (newId) set({ selectedId: newId, selectedIds: [newId] });
  },

  joinSelectedMeshes: () => {
    const { selectedIds } = get();
    if (selectedIds.length < 2) return false;
    let targetId: string | null = null;
    const ok = get().mutateActiveScene(
      sc => {
        const meshes = selectedIds
          .map(id => sc.objects[id])
          .filter((o): o is SceneObject => Boolean(o && o.type === 'MESH'));
        if (meshes.length < 2) return false;

        const base = meshes[0];
        targetId = base.id;
        const posOut: number[] = [];
        const normOut: number[] = [];
        const uvOut: number[] = [];
        const idxOut: number[] = [];

        let vertOffset = 0;

        // World-bake + offset relative to base.transform.pos
        meshes.forEach(m => {
          const g = buildBufferGeometryFromSpec(m);
          const pAttr = g.getAttribute('position');
          const nAttr = g.getAttribute('normal');
          const uAttr = g.getAttribute('uv');
          const iAttr = g.getIndex();
          if (!pAttr) {
            g.dispose();
            return;
          }
          const dx = m.transform.pos[0] - base.transform.pos[0];
          const dy = m.transform.pos[1] - base.transform.pos[1];
          const dz = m.transform.pos[2] - base.transform.pos[2];
          const sx = m.transform.scale[0] || 1;
          const sy = m.transform.scale[1] || 1;
          const sz = m.transform.scale[2] || 1;
          for (let i = 0; i < pAttr.count; i++) {
            posOut.push(pAttr.getX(i) * sx + dx, pAttr.getY(i) * sy + dy, pAttr.getZ(i) * sz + dz);
            if (nAttr) normOut.push(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));
            if (uAttr) uvOut.push(uAttr.getX(i), uAttr.getY(i));
          }
          if (iAttr) {
            for (let i = 0; i < iAttr.count; i++) {
              idxOut.push(iAttr.getX(i) + vertOffset);
            }
          } else {
            for (let i = 0; i < pAttr.count; i++) idxOut.push(i + vertOffset);
          }
          vertOffset += pAttr.count;
          g.dispose();
        });

        base.geometry = {
          kind: 'custom',
          customPositions: posOut,
          indices: idxOut,
          normals: normOut.length === posOut.length ? normOut : undefined,
          uvs: uvOut.length === (posOut.length / 3) * 2 ? uvOut : undefined,
        };
        base.transform.scale = [1, 1, 1];
        for (let i = 1; i < meshes.length; i++) {
          delete sc.objects[meshes[i].id];
          sc.rootIds = sc.rootIds.filter(rid => rid !== meshes[i].id);
        }
      },
      { label: 'Juntar malhas (Ctrl+J)' }
    );
    if (ok && targetId) {
      set({ selectedId: targetId, selectedIds: [targetId] });
    }
    return ok;
  },

  applyObjectTransform: id => {
    return get().mutateActiveScene(
      sc => {
        const obj = sc.objects[id];
        if (!obj || obj.type !== 'MESH') return false;
        const geo = buildBufferGeometryFromSpec(obj);
        const posAttr = geo.getAttribute('position');
        if (!posAttr) {
          geo.dispose();
          return false;
        }

        const [sx, sy, sz] = obj.transform.scale;
        const [rx, ry, rz] = obj.transform.rot;
        const euler = new THREE.Euler(rx, ry, rz, 'XYZ');
        const quat = new THREE.Quaternion().setFromEuler(euler);
        const matrix = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, 0), quat, new THREE.Vector3(sx, sy, sz));
        const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);

        const v = new THREE.Vector3();
        const nextPos: number[] = [];
        for (let i = 0; i < posAttr.count; i++) {
          v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(matrix);
          nextPos.push(Number(v.x.toFixed(4)), Number(v.y.toFixed(4)), Number(v.z.toFixed(4)));
        }

        const normAttr = geo.getAttribute('normal');
        let nextNorm: number[] | undefined;
        if (normAttr) {
          nextNorm = [];
          const n = new THREE.Vector3();
          for (let i = 0; i < normAttr.count; i++) {
            n.set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i)).applyMatrix3(normalMatrix).normalize();
            nextNorm.push(Number(n.x.toFixed(4)), Number(n.y.toFixed(4)), Number(n.z.toFixed(4)));
          }
        }

        if (obj.rig && obj.rig.bones) {
          obj.rig.bones = obj.rig.bones.map(b => {
            const rp = new THREE.Vector3(...b.restPos).applyMatrix4(matrix);
            const p = new THREE.Vector3(...b.pos).applyMatrix4(matrix);
            return {
              ...b,
              restPos: [Number(rp.x.toFixed(4)), Number(rp.y.toFixed(4)), Number(rp.z.toFixed(4))],
              pos: [Number(p.x.toFixed(4)), Number(p.y.toFixed(4)), Number(p.z.toFixed(4))],
            };
          });
        }

        if (obj.rig?.jointGuides) {
          obj.rig.jointGuides = obj.rig.jointGuides.map(g => {
            const p = new THREE.Vector3(...g.pos).applyMatrix4(matrix);
            return {
              ...g,
              pos: [Number(p.x.toFixed(4)), Number(p.y.toFixed(4)), Number(p.z.toFixed(4))],
            };
          });
        }

        const idxAttr = geo.getIndex();
        const uAttr = geo.getAttribute('uv');
        obj.geometry = {
          ...(obj.geometry || { kind: 'custom' }),
          kind: 'custom',
          customPositions: nextPos,
          normals: nextNorm || obj.geometry?.normals,
          indices: obj.geometry?.indices || (idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : undefined),
          uvs: obj.geometry?.uvs || (uAttr ? Array.from(uAttr.array as Float32Array) : undefined),
          colors: obj.geometry?.colors,
          skinIndices: obj.geometry?.skinIndices,
          skinWeights: obj.geometry?.skinWeights,
        };
        geo.dispose();
        obj.transform.scale = [1, 1, 1];
        obj.transform.rot = [0, 0, 0];
      },
      { label: 'Aplicar Escala e Rotação (Ctrl+A)' }
    );
  },

  resetObjectTransform: (id, kind = 'all') => {
    return get().mutateActiveScene(
      sc => {
        const obj = sc.objects[id];
        if (!obj) return false;
        if (kind === 'all' || kind === 'pos') obj.transform.pos = [0, 0, 0];
        if (kind === 'all' || kind === 'rot') obj.transform.rot = [0, 0, 0];
        if (kind === 'all' || kind === 'scale') obj.transform.scale = [1, 1, 1];
      },
      { label: `Resetar ${kind === 'all' ? 'Transformação' : kind} (Alt+G/R/S)` }
    );
  },

  mirrorSelectedAxis: axis => {
    const ids = get().selectedIds;
    if (ids.length === 0) return false;
    const idx = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    return get().mutateActiveScene(
      sc => {
        ids.forEach(id => {
          const o = sc.objects[id];
          if (o) {
            o.transform.scale[idx] = -(o.transform.scale[idx] || 1);
          }
        });
      },
      { label: `Espelhar eixo ${axis.toUpperCase()} (Ctrl+M)` }
    );
  },

  snapSelectedToCursor: () => {
    const { selectedIds, cursor3D } = get();
    if (selectedIds.length === 0) return;
    get().mutateActiveScene(
      sc => {
        selectedIds.forEach(id => {
          const o = sc.objects[id];
          if (o) o.transform.pos = [...cursor3D];
        });
      },
      { label: 'Seleção para o Cursor (Shift+S)' }
    );
  },

  snapCursorToSelected: () => {
    const state = get();
    const active = getActiveScene(state.project);
    const obj = state.selectedId ? active.objects[state.selectedId] : undefined;
    if (!obj) return;
    set({ cursor3D: [...obj.transform.pos] });
  },

  setActiveTool: activeTool => set({ activeTool }),
  setInteractionMode: interactionMode => set({ interactionMode }),
  setShadingMode: shadingMode =>
    set(s => ({
      shadingMode,
      lastNonWireShading: shadingMode !== 'WIREFRAME' ? shadingMode : s.lastNonWireShading,
    })),
  toggleWireframeShading: () =>
    set(s => ({
      shadingMode: s.shadingMode === 'WIREFRAME' ? s.lastNonWireShading : 'WIREFRAME',
    })),
  toggleXrayMode: () => set(s => ({ xrayMode: !s.xrayMode })),
  toggleProportionalEdit: () => set(s => ({ proportionalEdit: !s.proportionalEdit })),
  cycleProportionalFalloff: () =>
    set(s => {
      const order: Array<'smooth' | 'linear' | 'sharp'> = ['smooth', 'linear', 'sharp'];
      const idx = order.indexOf(s.proportionalFalloff);
      return { proportionalFalloff: order[(idx + 1) % order.length] };
    }),
  setPivotMode: pivotMode => set({ pivotMode }),
  setEditElementMode: editElementMode => set({ editElementMode }),
  setTransformAxisLock: transformAxisLock => set({ transformAxisLock }),
  toggleToolbarVisible: () => set(s => ({ toolbarVisible: !s.toolbarVisible })),
  setLastRenderDataUrl: lastRenderDataUrl => set({ lastRenderDataUrl }),
  setShowGrid: showGrid => set({ showGrid }),
  setSnapEnabled: snapEnabled => set({ snapEnabled }),
  setCursor3D: cursor3D => set({ cursor3D }),

  toggleIsolateSelected: () => {
    set(state => {
      if (state.isolatedIds) return { isolatedIds: null };
      if (state.selectedIds.length === 0) return state;
      return { isolatedIds: [...state.selectedIds] };
    });
  },

  setAgentBuildMode: agentBuildMode => set({ agentBuildMode }),
  setRenderInProgress: renderInProgress => set({ renderInProgress }),

  registerViewportActions: fns =>
    set({
      captureViewportFn: fns.capture,
      focusSelectedFn: fns.focus,
      focusAllFn: fns.focusAll ?? null,
      setCameraPresetFn: fns.preset,
      activateCameraViewFn: fns.cameraView ?? null,
      invertViewFn: fns.invertView ?? null,
      toggleOrthoFn: fns.toggleOrtho ?? null,
      stepOrbitFn: fns.stepOrbit ?? null,
      stepZoomFn: fns.stepZoom ?? null,
      toggleWalkModeFn: fns.toggleWalk ?? null,
      startSelectModeFn: fns.startSelectMode ?? null,
      startModalTransformFn: fns.startModalTransform ?? null,
      openAddMenuFn: fns.openAddMenu ?? null,
    }),

  mutateActiveScene: (mutator, opts) => {
    const state = get();
    const targetId = opts?.targetSceneId || state.project.activeSceneId;
    const sceneIdx = state.project.scenes.findIndex(s => s.id === targetId);
    if (sceneIdx === -1) return false;

    const currentScene = state.project.scenes[sceneIdx];
    const snapshotBefore = cloneScene(currentScene);
    const working = cloneScene(currentScene);

    const outcome = mutator(working);
    if (outcome === false) return false;

    const recordUndo = opts?.recordUndo !== false;
    const isInsideAgentTurn = state.agentTurnUndoBase !== null && opts?.source === 'agent';

    let nextUndo = state.undoStack;
    if (recordUndo && !isInsideAgentTurn) {
      nextUndo = [
        ...state.undoStack.slice(-39),
        {
          id: makeUuid(),
          label: opts?.label || 'Edição na cena',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          source: opts?.source || 'user',
          sceneSnapshot: snapshotBefore,
        },
      ];
    }

    const nextScenes = state.project.scenes.map((s, idx) => (idx === sceneIdx ? working : s));
    const nextProject: Project = {
      ...state.project,
      scenes: nextScenes,
      updatedAt: new Date().toISOString(),
    };
    scheduleSave(nextProject);

    set({
      project: nextProject,
      undoStack: nextUndo,
      redoStack: recordUndo && !isInsideAgentTurn ? [] : state.redoStack,
    });
    return true;
  },

  beginAgentTurnUndo: (turnId, label) => {
    const active = getActiveScene(get().project);
    set({
      agentTurnUndoBase: {
        turnId,
        label,
        sceneSnapshot: cloneScene(active),
      },
    });
  },

  commitAgentTurnUndo: () => {
    const state = get();
    if (!state.agentTurnUndoBase) return;
    const base = state.agentTurnUndoBase;
    const current = getActiveScene(state.project);
    if (JSON.stringify(base.sceneSnapshot) === JSON.stringify(current)) {
      set({ agentTurnUndoBase: null });
      return;
    }
    set({
      agentTurnUndoBase: null,
      undoStack: [
        ...state.undoStack.slice(-39),
        {
          id: makeUuid(),
          label: base.label,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          source: 'agent',
          turnId: base.turnId,
          sceneSnapshot: base.sceneSnapshot,
        },
      ],
      redoStack: [],
    });
  },

  discardAgentTurnUndo: () => set({ agentTurnUndoBase: null }),

  undo: () => {
    const state = get();
    if (state.undoStack.length === 0) return;
    const entry = state.undoStack[state.undoStack.length - 1];
    const currentScene = getActiveScene(state.project);
    const redoEntry: OperationHistoryEntry = {
      id: makeUuid(),
      label: entry.label,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      source: entry.source,
      turnId: entry.turnId,
      sceneSnapshot: cloneScene(currentScene),
    };

    const nextScenes = state.project.scenes.map(s =>
      s.id === entry.sceneSnapshot.id ? cloneScene(entry.sceneSnapshot) : s
    );
    const nextProject = { ...state.project, scenes: nextScenes, updatedAt: new Date().toISOString() };
    scheduleSave(nextProject);
    set({
      project: nextProject,
      undoStack: state.undoStack.slice(0, -1),
      redoStack: [...state.redoStack, redoEntry],
    });
  },

  redo: () => {
    const state = get();
    if (state.redoStack.length === 0) return;
    const entry = state.redoStack[state.redoStack.length - 1];
    const currentScene = getActiveScene(state.project);
    const undoEntry: OperationHistoryEntry = {
      id: makeUuid(),
      label: entry.label,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      source: entry.source,
      turnId: entry.turnId,
      sceneSnapshot: cloneScene(currentScene),
    };

    const nextScenes = state.project.scenes.map(s =>
      s.id === entry.sceneSnapshot.id ? cloneScene(entry.sceneSnapshot) : s
    );
    const nextProject = { ...state.project, scenes: nextScenes, updatedAt: new Date().toISOString() };
    scheduleSave(nextProject);
    set({
      project: nextProject,
      redoStack: state.redoStack.slice(0, -1),
      undoStack: [...state.undoStack, undoEntry],
    });
  },

  revertToOperation: opId => {
    const state = get();
    const idx = state.undoStack.findIndex(e => e.id === opId);
    if (idx === -1) return;
    const entry = state.undoStack[idx];
    const nextScenes = state.project.scenes.map(s =>
      s.id === entry.sceneSnapshot.id ? cloneScene(entry.sceneSnapshot) : s
    );
    const nextProject = { ...state.project, scenes: nextScenes, updatedAt: new Date().toISOString() };
    scheduleSave(nextProject);
    set({
      project: nextProject,
      undoStack: state.undoStack.slice(0, idx),
      redoStack: [],
    });
  },

  addPrimitiveObject: (kind, atPos) => {
    const state = get();
    const id = `obj_${makeUuid().slice(0, 8)}`;
    const matId = `mat_${makeUuid().slice(0, 8)}`;
    const pos = atPos ?? state.cursor3D;
    let createdObj!: SceneObject;

    get().mutateActiveScene(
      scene => {
        const name = ensureUniqueObjectName(scene, kind.charAt(0).toUpperCase() + kind.slice(1));
        scene.materials[matId] = {
          id: matId,
          name: `${name}_Mat`,
          mode: 'pbr',
          textureResolution: 1024,
          pbr: {
            baseColor: '#4169E1',
            roughness: 0.35,
            metalness: 0.4,
            emissive: '#000000',
            emissiveIntensity: 0,
            normalScale: 1,
            opacity: 1,
          },
          layerStack: [createDefaultLayer({ name: 'Base Color', kind: 'solid', color: '#4169E1' })],
        };
        createdObj = {
          id,
          name,
          type: 'MESH',
          parentId: null,
          collection: 'Collection',
          transform: {
            pos: [pos[0], Math.max(0.6, pos[1]), pos[2]],
            rot: [0, 0, 0],
            scale: [1, 1, 1],
          },
          visible: true,
          locked: false,
          geometry: { kind: 'primitive', primitive: kind },
          materialId: matId,
          modifiers: [],
          uvSets: ['UVMap'],
          activeUvSet: 'UVMap',
        };
        scene.objects[id] = createdObj;
        scene.rootIds.push(id);
      },
      { label: `Adicionar ${kind}` }
    );
    set({ selectedId: id, selectedIds: [id], interactionMode: 'OBJECT' });
    return createdObj;
  },

  addCustomMeshObject: opts => {
    const state = get();
    const id = `obj_${makeUuid().slice(0, 8)}`;
    const matId = `mat_${makeUuid().slice(0, 8)}`;
    const pos = state.cursor3D;
    let createdObj!: SceneObject;

    get().mutateActiveScene(
      scene => {
        const name = ensureUniqueObjectName(scene, opts.name);
        scene.materials[matId] = {
          id: matId,
          name: `${name}_Mat`,
          mode: opts.textureDataUrl ? 'layered' : 'pbr',
          textureResolution: 1024,
          pbr: {
            baseColor: opts.textureDataUrl ? '#ffffff' : '#8E9299',
            roughness: 0.45,
            metalness: 0.15,
            emissive: '#000000',
            emissiveIntensity: 0,
            normalScale: 1,
            opacity: 1,
            bakedAlbedoDataUrl: opts.textureDataUrl,
          },
          layerStack: opts.textureDataUrl
            ? [
                createDefaultLayer({
                  name: 'Albedo Gerado',
                  kind: 'ai-generated',
                  imageDataUrl: opts.textureDataUrl,
                }),
              ]
            : [createDefaultLayer({ name: 'Base', kind: 'solid', color: '#8E9299' })],
        };
        createdObj = {
          id,
          name,
          type: 'MESH',
          parentId: null,
          collection: 'Generated_3D',
          transform: {
            pos: [pos[0], Math.max(0.8, pos[1]), pos[2]],
            rot: [0, 0, 0],
            scale: [1, 1, 1],
          },
          visible: true,
          locked: false,
          geometry: {
            kind: 'custom',
            customPositions: opts.positions,
            indices: opts.indices,
            normals: opts.normals,
            uvs: opts.uvs,
            colors: opts.colors,
          },
          materialId: matId,
          modifiers: [],
          uvSets: ['UVMap'],
          activeUvSet: 'UVMap',
        };
        if (!scene.collections.includes('Generated_3D')) scene.collections.push('Generated_3D');
        scene.objects[id] = createdObj;
        scene.rootIds.push(id);
      },
      { label: `Gerar 3D: ${opts.name}` }
    );
    set({ selectedId: id, selectedIds: [id], interactionMode: 'OBJECT' });
    return createdObj;
  },

  importModelBundleIntoScene: (bundle, baseName) => {
    let rootSelectId: string | null = null;
    let rigCount = 0;
    let autoRiggedCount = 0;
    const animFrames = bundle.animation?.durationFrames ?? 0;

    get().mutateActiveScene(
      sc => {
        let parentId: string | null = null;
        if (bundle.parts.length > 1) {
          const grpId = `obj_${makeUuid().slice(0, 8)}`;
          sc.objects[grpId] = {
            id: grpId,
            name: ensureUniqueObjectName(sc, baseName),
            type: 'EMPTY',
            parentId: null,
            collection: 'Collection',
            transform: { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] },
            visible: true,
            locked: false,
            modifiers: [],
            uvSets: [],
          };
          sc.rootIds.push(grpId);
          parentId = grpId;
          rootSelectId = grpId;
        }

        const createdObjects: Array<{ id: string; name: string; bones?: typeof bundle.parts[0]['bones'] }> = [];

        bundle.parts.forEach((part, idx) => {
          const id = `obj_${makeUuid().slice(0, 8)}`;
          const matId = `mat_${makeUuid().slice(0, 8)}`;
          const defaultLayerId = `layer_${makeUuid().slice(0, 6)}`;
          sc.materials[matId] = {
            id: matId,
            name: `${part.name || baseName}_Mat_${idx + 1}`,
            mode: part.bakedAlbedoDataUrl ? 'layered' : 'pbr',
            textureResolution: 1024,
            pbr: {
              baseColor: part.baseColor,
              roughness: part.roughness,
              metalness: part.metalness,
              emissive: part.emissive,
              emissiveIntensity: part.emissiveIntensity,
              normalScale: 1,
              opacity: part.opacity,
              doubleSided: part.doubleSided,
              bakedAlbedoDataUrl: part.bakedAlbedoDataUrl,
              bakedNormalDataUrl: part.bakedNormalDataUrl,
              bakedRoughnessDataUrl: part.bakedRoughnessDataUrl,
              bakedMetalnessDataUrl: part.bakedMetalnessDataUrl,
            },
            layerStack: [
              {
                id: defaultLayerId,
                name: 'Base Color',
                kind: 'solid',
                visible: true,
                opacity: 1,
                blendMode: 'normal',
                color: part.baseColor || '#4169E1',
                channels: { color: true, roughness: true, metalness: true, normal: false, height: false, emissive: false },
                roughnessValue: part.roughness ?? 0.35,
                metalnessValue: part.metalness ?? 0.15,
                modifiers: { hue: 0, saturation: 1, value: 1, invert: false, blur: 0, levelsContrast: 1, sharpen: 0 },
              },
            ],
          };

          let finalUvs = part.uvs;
          if ((!finalUvs || finalUvs.length === 0) && part.positions.length > 0) {
            const vCount = Math.floor(part.positions.length / 3);
            finalUvs = new Array(vCount * 2);
            for (let i = 0; i < vCount; i++) {
              const x = part.positions[i * 3];
              const y = part.positions[i * 3 + 1];
              const z = part.positions[i * 3 + 2];
              const u = 0.5 + Math.atan2(z, x) / (2 * Math.PI);
              const v = 0.5 - Math.asin(Math.max(-1, Math.min(1, y / (Math.hypot(x, y, z) || 1)))) / Math.PI;
              finalUvs[i * 2] = Number(u.toFixed(4));
              finalUvs[i * 2 + 1] = Number(v.toFixed(4));
            }
          }

          const uniqueName = ensureUniqueObjectName(sc, part.name || `${baseName}_${idx + 1}`);
          const meshObj: SceneObject = {
            id,
            name: uniqueName,
            type: 'MESH',
            parentId,
            collection: 'Collection',
            transform: {
              pos: part.pos,
              rot: part.rot,
              scale: part.scale,
            },
            visible: true,
            locked: false,
            geometry: {
              kind: 'custom',
              customPositions: part.positions,
              indices: part.indices,
              normals: part.normals,
              uvs: finalUvs,
              colors: part.colors,
              skinIndices: part.skinIndices,
              skinWeights: part.skinWeights,
            },
            materialId: matId,
            modifiers: [],
            uvSets: ['UVMap'],
            activeUvSet: 'UVMap',
          };

          if (part.bones && part.bones.length > 0) {
            const taggedBones = part.bones.map(b => ({
              ...b,
              collection: b.collection || inferBoneCollection(b.name),
            }));
            meshObj.rig = {
              preset: 'gltf',
              bones: taggedBones,
              showBones: true,
              boneCollections: DEFAULT_BONE_COLLECTIONS.map(c => ({ ...c })),
              ikFkBlend: { armL: 0, armR: 0, legL: 0, legR: 0 },
              ikPoleAngles: { armL: 0, armR: 0, legL: 0, legR: 0 },
            };
            rigCount++;
          } else {
            const tempGeo = buildBufferGeometryFromSpec(meshObj);
            if (isHumanoidMeshBounds(tempGeo)) {
              const autoBones = generatePresetBones(tempGeo, 'rigify-human').map(b => ({
                ...b,
                collection: b.collection || inferBoneCollection(b.name),
              }));
              meshObj.rig = {
                preset: 'rigify-human',
                bones: autoBones,
                showBones: true,
                boneCollections: DEFAULT_BONE_COLLECTIONS.map(c => ({ ...c })),
                ikFkBlend: { armL: 0, armR: 0, legL: 0, legR: 0 },
                ikPoleAngles: { armL: 0, armR: 0, legL: 0, legR: 0 },
              };
              rigCount++;
              autoRiggedCount++;
            }
            tempGeo.dispose();
          }

          sc.objects[id] = meshObj;
          if (!parentId) sc.rootIds.push(id);
          if (!rootSelectId) rootSelectId = id;
          createdObjects.push({ id, name: part.name || uniqueName, bones: meshObj.rig?.bones });
        });

        let totalAnimEnd = bundle.animation?.durationFrames ?? 0;
        const curAnim = sc.animation || { fps: 24, startFrame: 1, endFrame: 120, currentFrame: 1, keyframes: [] };
        let nextKeys = [...curAnim.keyframes];

        if (bundle.animation) {
          const importedKfs = mapImportedAnimationsToObjectKeyframes(
            bundle,
            createdObjects,
            () => `kf_${makeUuid().slice(0, 7)}`
          );
          if (importedKfs.length > 0) {
            nextKeys = [...nextKeys, ...importedKfs];
          }
        }

        // If the imported model has a skeletal rig (Rigify or GLTF) but zero animation keyframes, attach subtle idle pose/breathing so it moves right away
        const hadBoneTracks = nextKeys.length > curAnim.keyframes.length;
        if (!hadBoneTracks) {
          createdObjects.forEach(co => {
            if (co.bones && co.bones.length >= 4) {
              const idleClip = generateRigifyAnimationClip(
                co.id,
                co.bones,
                'idle',
                () => `kf_${makeUuid().slice(0, 7)}`
              );
              if (idleClip.keyframes.length > 0) {
                nextKeys.push(...idleClip.keyframes);
                totalAnimEnd = Math.max(totalAnimEnd, idleClip.endFrame);
              }
            }
          });
        }

        if (nextKeys.length > curAnim.keyframes.length) {
          sc.animation = {
            ...curAnim,
            fps: bundle.animation?.fps || curAnim.fps || 24,
            endFrame: Math.max(curAnim.endFrame, totalAnimEnd),
            keyframes: nextKeys,
          };
        }
      },
      { label: `Importar ${baseName}` }
    );

    const hasRigOrAnim = animFrames > 0 || rigCount > 0;
    if (rootSelectId) {
      set({
        selectedId: rootSelectId,
        selectedIds: [rootSelectId],
        interactionMode: 'OBJECT',
        ...(hasRigOrAnim ? { timelineFrame: 1, isPlayingTimeline: true } : {}),
      });
    }

    return {
      rootSelectId,
      meshCount: bundle.parts.length,
      rigCount,
      autoRiggedCount,
      animFrames,
    };
  },

  addLightObject: kind => {
    const id = `obj_${makeUuid().slice(0, 8)}`;
    let created!: SceneObject;
    get().mutateActiveScene(
      scene => {
        const name = ensureUniqueObjectName(scene, `${kind}_Light`);
        if (!scene.collections.includes('Lighting')) scene.collections.push('Lighting');
        created = {
          id,
          name,
          type: 'LIGHT',
          parentId: null,
          collection: 'Lighting',
          transform: { pos: [2, 4, 2], rot: [0, 0, 0], scale: [1, 1, 1] },
          visible: true,
          locked: false,
          light: { kind, color: '#ffffff', intensity: 2.0, distance: 30, angle: Math.PI / 5 },
          modifiers: [],
          uvSets: [],
        };
        scene.objects[id] = created;
        scene.rootIds.push(id);
      },
      { label: `Adicionar luz ${kind}` }
    );
    set({ selectedId: id, selectedIds: [id] });
    return created;
  },

  addEmptyObject: () => {
    const id = `obj_${makeUuid().slice(0, 8)}`;
    let created!: SceneObject;
    get().mutateActiveScene(
      scene => {
        const name = ensureUniqueObjectName(scene, 'Empty');
        created = {
          id,
          name,
          type: 'EMPTY',
          parentId: null,
          collection: 'Collection',
          transform: { pos: [...get().cursor3D], rot: [0, 0, 0], scale: [1, 1, 1] },
          visible: true,
          locked: false,
          modifiers: [],
          uvSets: [],
        };
        scene.objects[id] = created;
        scene.rootIds.push(id);
      },
      { label: 'Adicionar Empty' }
    );
    set({ selectedId: id, selectedIds: [id] });
    return created;
  },

  duplicateSelected: () => {
    const { selectedId } = get();
    if (!selectedId) return;
    let newId: string | null = null;
    get().mutateActiveScene(
      scene => {
        const orig = scene.objects[selectedId];
        if (!orig) return false;
        newId = `obj_${makeUuid().slice(0, 8)}`;
        const dup = JSON.parse(JSON.stringify(orig)) as SceneObject;
        dup.id = newId;
        dup.name = ensureUniqueObjectName(scene, `${orig.name}_Copy`);
        dup.transform.pos = [dup.transform.pos[0] + 0.8, dup.transform.pos[1], dup.transform.pos[2] + 0.8];
        if (orig.materialId && scene.materials[orig.materialId]) {
          const newMatId = `mat_${makeUuid().slice(0, 8)}`;
          scene.materials[newMatId] = {
            ...JSON.parse(JSON.stringify(scene.materials[orig.materialId])),
            id: newMatId,
            name: `${dup.name}_Mat`,
          };
          dup.materialId = newMatId;
        }
        scene.objects[newId] = dup;
        if (!dup.parentId) scene.rootIds.push(newId);
      },
      { label: 'Duplicar objeto' }
    );
    if (newId) set({ selectedId: newId, selectedIds: [newId] });
  },

  deleteSelected: () => {
    const { selectedIds } = get();
    if (selectedIds.length === 0) return;
    get().mutateActiveScene(
      scene => {
        const toDelete = new Set<string>(selectedIds);
        let added = true;
        while (added) {
          added = false;
          for (const obj of Object.values(scene.objects)) {
            if (obj.parentId && toDelete.has(obj.parentId) && !toDelete.has(obj.id)) {
              toDelete.add(obj.id);
              added = true;
            }
          }
        }
        for (const id of toDelete) {
          delete scene.objects[id];
        }
        scene.rootIds = scene.rootIds.filter(id => !toDelete.has(id));
      },
      { label: 'Apagar seleção' }
    );
    const active = getActiveScene(get().project);
    const nextId = active.rootIds[0] ?? Object.keys(active.objects)[0] ?? null;
    set({ selectedId: nextId, selectedIds: nextId ? [nextId] : [], interactionMode: 'OBJECT' });
  },

  renameObjectById: (id, nextName) => {
    const trimmed = nextName.trim();
    if (!trimmed) return false;
    return get().mutateActiveScene(
      scene => {
        const obj = scene.objects[id];
        if (!obj) return false;
        obj.name = ensureUniqueObjectName(scene, trimmed, id);
      },
      { label: `Renomear para ${trimmed}` }
    );
  },

  setParentById: (childId, parentId) => {
    if (childId === parentId) return false;
    return get().mutateActiveScene(
      scene => {
        const child = scene.objects[childId];
        if (!child) return false;
        if (parentId) {
          const parent = scene.objects[parentId];
          if (!parent) return false;
          let cursor: SceneObject | undefined = parent;
          while (cursor) {
            if (cursor.id === childId) return false;
            cursor = cursor.parentId ? scene.objects[cursor.parentId] : undefined;
          }
        }
        child.parentId = parentId;
        scene.rootIds = Object.values(scene.objects)
          .filter(o => !o.parentId)
          .map(o => o.id);
      },
      { label: 'Alterar hierarquia' }
    );
  },

  updateTransformById: (id, patch, recordUndo = true) => {
    get().mutateActiveScene(
      scene => {
        const obj = scene.objects[id];
        if (!obj) return false;
        obj.transform = {
          pos: patch.pos ?? obj.transform.pos,
          rot: patch.rot ?? obj.transform.rot,
          scale: patch.scale ?? obj.transform.scale,
        };
      },
      { label: 'Transformar objeto', recordUndo }
    );
    if (get().autoKeyEnabled && !get().isPlayingTimeline) {
      get().insertKeyframe({ targetId: id, frame: get().timelineFrame });
    }
  },

  updateMaterialByObjectId: (objectId, patch, recordUndo = true) => {
    get().mutateActiveScene(
      scene => {
        const obj = scene.objects[objectId];
        if (!obj) return false;
        let matId = obj.materialId;
        if (!matId || !scene.materials[matId]) {
          matId = `mat_${makeUuid().slice(0, 8)}`;
          scene.materials[matId] = {
            id: matId,
            name: `${obj.name}_Mat`,
            mode: 'pbr',
            textureResolution: 1024,
            pbr: {
              baseColor: '#4169E1',
              roughness: 0.35,
              metalness: 0.4,
              emissive: '#000000',
              emissiveIntensity: 0,
              normalScale: 1,
              opacity: 1,
            },
            layerStack: [createDefaultLayer({ name: 'Base', kind: 'solid', color: '#4169E1' })],
          };
          obj.materialId = matId;
        }
        scene.materials[matId].pbr = { ...scene.materials[matId].pbr, ...patch };
      },
      { label: 'Editar material', recordUndo }
    );
  },

  addModifierByObjectId: (objectId, modType) => {
    let created: ObjectModifier | null = null;
    get().mutateActiveScene(
      scene => {
        const obj = scene.objects[objectId];
        if (!obj) return false;
        const defaults: Record<ModifierType, Record<string, number | boolean | string>> = {
          subdivision: { levels: 1 },
          bevel: { width: 0.08, segments: 2 },
          mirror: { axisX: true, axisY: false, axisZ: false, offset: 1.5 },
          array: { count: 3, offsetX: 1.4, offsetY: 0, offsetZ: 0 },
          solidify: { thickness: 0.06 },
        };
        created = {
          id: `mod_${makeUuid().slice(0, 6)}`,
          type: modType,
          enabled: true,
          params: defaults[modType],
        };
        obj.modifiers.push(created);
      },
      { label: `Adicionar modificador ${modType}` }
    );
    return created;
  },

  removeModifierByObjectId: (objectId, modId) => {
    get().mutateActiveScene(
      scene => {
        const obj = scene.objects[objectId];
        if (!obj) return false;
        obj.modifiers = obj.modifiers.filter(m => m.id !== modId);
      },
      { label: 'Remover modificador' }
    );
  },

  groupSelectedInNull: () => {
    const { selectedIds } = get();
    if (selectedIds.length === 0) return;
    get().mutateActiveScene(
      scene => {
        const selectedObjects = selectedIds.map(id => scene.objects[id]).filter(Boolean) as SceneObject[];
        if (selectedObjects.length === 0) return false;

        // Calculate world center of selected objects
        let worldCenter: [number, number, number] = [0, 0, 0];
        selectedObjects.forEach(obj => {
          // Get world position (simplified - using local pos since we don't have full matrix here)
          worldCenter[0] += obj.transform.pos[0];
          worldCenter[1] += obj.transform.pos[1];
          worldCenter[2] += obj.transform.pos[2];
        });
        worldCenter[0] /= selectedObjects.length;
        worldCenter[1] /= selectedObjects.length;
        worldCenter[2] /= selectedObjects.length;

        // Create Null object
        const nullId = `obj_${makeUuid().slice(0, 8)}`;
        const nullName = ensureUniqueObjectName(scene, 'Null');
        scene.objects[nullId] = {
          id: nullId,
          name: nullName,
          type: 'EMPTY',
          parentId: null,
          collection: 'Collection',
          transform: { pos: worldCenter, rot: [0, 0, 0], scale: [1, 1, 1] },
          visible: true,
          locked: false,
          modifiers: [],
          uvSets: [],
        };
        scene.rootIds.push(nullId);

        // Reparent selected objects to the Null, preserving world transforms
        selectedObjects.forEach(obj => {
          // Calculate offset from null's world position
          const offsetX = obj.transform.pos[0] - worldCenter[0];
          const offsetY = obj.transform.pos[1] - worldCenter[1];
          const offsetZ = obj.transform.pos[2] - worldCenter[2];
          obj.parentId = nullId;
          obj.transform.pos = [offsetX, offsetY, offsetZ];
        });

        // Update rootIds
        scene.rootIds = scene.rootIds.filter(id => !selectedIds.includes(id));
      },
      { label: 'Agrupar em Null (Alt+G)' }
    );
    set({ selectedId: null, selectedIds: [] });
  },

  ungroupSelected: () => {
    const { selectedIds } = get();
    if (selectedIds.length === 0) return;
    get().mutateActiveScene(
      scene => {
        const toUngroup: SceneObject[] = [];
        selectedIds.forEach(id => {
          const obj = scene.objects[id];
          if (obj && obj.type === 'EMPTY') {
            // Find children of this Null
            Object.values(scene.objects).forEach(child => {
              if (child.parentId === id) {
                toUngroup.push(child);
              }
            });
          }
        });

        if (toUngroup.length === 0) return false;

        toUngroup.forEach(child => {
          const parent = child.parentId ? scene.objects[child.parentId] : null;
          if (parent) {
            // Convert local to world position relative to parent
            child.transform.pos = [
              parent.transform.pos[0] + child.transform.pos[0],
              parent.transform.pos[1] + child.transform.pos[1],
              parent.transform.pos[2] + child.transform.pos[2],
            ];
          }
          child.parentId = null;
          scene.rootIds.push(child.id);
        });

        // Remove the Null objects that are now empty
        selectedIds.forEach(id => {
          const obj = scene.objects[id];
          if (obj && obj.type === 'EMPTY') {
            const hasChildren = Object.values(scene.objects).some(child => child.parentId === id);
            if (!hasChildren) {
              delete scene.objects[id];
              scene.rootIds = scene.rootIds.filter(rid => rid !== id);
            }
          }
        });
      },
      { label: 'Desagrupar (Shift+G)' }
    );
  },

  resetPSR: (id: string) => {
    get().mutateActiveScene(
      scene => {
        const obj = scene.objects[id];
        if (!obj) return false;
        obj.transform.pos = [0, 0, 0];
        obj.transform.rot = [0, 0, 0];
        obj.transform.scale = [1, 1, 1];
      },
      { label: 'Resetar PSR (Alt+R)' }
    );
  },

  makeSelectedEditable: () => {
    const { selectedId } = get();
    if (!selectedId) return;
    get().mutateActiveScene(
      scene => {
        const obj = scene.objects[selectedId];
        if (!obj) return false;
        // Convert parametric primitives to custom geometry
        if (obj.geometry?.kind === 'primitive') {
          const geo = buildBufferGeometryFromSpec(obj);
          const posAttr = geo.getAttribute('position');
          const normAttr = geo.getAttribute('normal');
          const uvAttr = geo.getAttribute('uv');
          const idxAttr = geo.getIndex();

          const positions: number[] = [];
          const normals: number[] = [];
          const uvs: number[] = [];
          const indices: number[] = [];

          if (posAttr) {
            for (let i = 0; i < posAttr.count; i++) {
              positions.push(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
            }
          }
          if (normAttr) {
            for (let i = 0; i < normAttr.count; i++) {
              normals.push(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
            }
          }
          if (uvAttr) {
            for (let i = 0; i < uvAttr.count; i++) {
              uvs.push(uvAttr.getX(i), uvAttr.getY(i));
            }
          }
          if (idxAttr) {
            indices.push(...Array.from(idxAttr.array as Uint16Array | Uint32Array));
          }

          geo.dispose();

          obj.geometry = {
            kind: 'custom',
            customPositions: positions,
            indices: indices.length > 0 ? indices : undefined,
            normals: normals.length > 0 ? normals : undefined,
            uvs: uvs.length > 0 ? uvs : undefined,
          };
          obj.name = ensureUniqueObjectName(scene, `${obj.name}_Editable`);
        }
        // If it's a MoGraph cloner source, we'd convert instances to individual objects
        // This is a placeholder for future MoGraph integration
      },
      { label: 'Tornar Editável (C)' }
    );
  },

  insertKeyframePSR: () => {
    const state = get();
    const targetId = state.selectedId;
    if (!targetId) return;
    get().insertKeyframe({
      targetId,
      frame: state.timelineFrame,
    });
  },

  applyEasyEase: () => {
    const state = get();
    const targetId = state.selectedId;
    if (!targetId) return;
    get().mutateActiveScene(
      sc => {
        if (!sc.animation) return false;
        sc.animation.keyframes = sc.animation.keyframes.map(kf => {
          if (kf.targetId !== targetId) return kf;
          return { ...kf, interpolation: 'bezier' };
        });
      },
      { label: 'Easy Ease / Suavizar Curva (F9)' }
    );
  },

  addMographCloner: (type: 'linear' | 'grid' | 'radial', targetId?: string) => {
    const state = get();
    const objId = targetId || state.selectedId;
    if (!objId) return;
    get().mutateActiveScene(
      scene => {
        const obj = scene.objects[objId];
        if (!obj) return false;
        if (!scene.mographConfig) {
          scene.mographConfig = DEFAULT_MOGRAPH_CLONER;
        }
        scene.mographConfig.distribution = type;
        scene.mographConfig.sourceObjectId = objId;
        scene.mographConfig.visible = true;
      },
      { label: `Criar Cloner MoGraph (${type})` }
    );
  },

  addPaintLayer: (materialId, layerPartial) => {
    let created: PaintLayer | null = null;
    get().mutateActiveScene(
      scene => {
        const mat = scene.materials[materialId];
        if (!mat) return false;
        mat.mode = 'layered';
        if (!mat.layerStack) mat.layerStack = [];
        created = createDefaultLayer(layerPartial);
        mat.layerStack.push(created);
      },
      { label: `Nova camada: ${layerPartial.name}` }
    );
    return created;
  },

  updatePaintLayer: (materialId, layerId, patch) => {
    get().mutateActiveScene(
      scene => {
        const mat = scene.materials[materialId];
        if (!mat || !mat.layerStack) return false;
        mat.layerStack = mat.layerStack.map(l => (l.id === layerId ? { ...l, ...patch } : l));
      },
      { label: 'Atualizar camada de pintura', recordUndo: false }
    );
  },

  removePaintLayer: (materialId, layerId) => {
    get().mutateActiveScene(
      scene => {
        const mat = scene.materials[materialId];
        if (!mat || !mat.layerStack) return false;
        mat.layerStack = mat.layerStack.filter(l => l.id !== layerId);
      },
      { label: 'Remover camada de pintura' }
    );
  },

  saveProceduralPreset: layer => {
    set(state => {
      const copy = { ...JSON.parse(JSON.stringify(layer)), id: `preset_${makeUuid().slice(0, 6)}` } as PaintLayer;
      const next: Project = {
        ...state.project,
        proceduralPresets: [...(state.project.proceduralPresets || []), copy],
        updatedAt: new Date().toISOString(),
      };
      scheduleSave(next);
      return { project: next };
    });
  },

  addJob: job => set(s => ({ jobs: [job, ...s.jobs.slice(0, 19)] })),
  updateJob: (id, patch) =>
    set(s => ({
      jobs: s.jobs.map(j => (j.id === id ? { ...j, ...patch } : j)),
    })),
  clearFinishedJobs: () =>
    set(s => ({
      jobs: s.jobs.filter(j => j.status === 'queued' || j.status === 'running'),
    })),

  addMoodboardNode: node => {
    set(state => {
      const next: Project = {
        ...state.project,
        moodboard: {
          ...state.project.moodboard,
          nodes: [...state.project.moodboard.nodes, node],
        },
        updatedAt: new Date().toISOString(),
      };
      scheduleSave(next);
      return { project: next };
    });
  },

  updateMoodboardNode: (id, patch) => {
    set(state => {
      const next: Project = {
        ...state.project,
        moodboard: {
          ...state.project.moodboard,
          nodes: state.project.moodboard.nodes.map(n => (n.id === id ? { ...n, ...patch } : n)),
        },
        updatedAt: new Date().toISOString(),
      };
      scheduleSave(next);
      return { project: next };
    });
  },

  deleteMoodboardNodes: ids => {
    const idSet = new Set(ids);
    set(state => {
      const next: Project = {
        ...state.project,
        moodboard: {
          nodes: state.project.moodboard.nodes.filter(n => !idSet.has(n.id)),
          edges: state.project.moodboard.edges.filter(
            e => !idSet.has(e.fromNodeId) && !idSet.has(e.toNodeId)
          ),
        },
        updatedAt: new Date().toISOString(),
      };
      scheduleSave(next);
      return { project: next };
    });
  },

  addMoodboardEdge: edge => {
    set(state => {
      const next: Project = {
        ...state.project,
        moodboard: {
          ...state.project.moodboard,
          edges: [...state.project.moodboard.edges, edge],
        },
        updatedAt: new Date().toISOString(),
      };
      scheduleSave(next);
      return { project: next };
    });
  },

  deleteMoodboardEdge: id => {
    set(state => {
      const next: Project = {
        ...state.project,
        moodboard: {
          ...state.project.moodboard,
          edges: state.project.moodboard.edges.filter(e => e.id !== id),
        },
        updatedAt: new Date().toISOString(),
      };
      scheduleSave(next);
      return { project: next };
    });
  },

  addCameraShot: name => {
    let created!: CameraShot;
    get().mutateActiveScene(
      scene => {
        if (!scene.shots) scene.shots = [];
        created = createDefaultShot(name || `Shot ${scene.shots.length + 1}`);
        scene.shots.push(created);
        scene.activeShotId = created.id;
      },
      { label: 'Novo Shot de Câmera' }
    );
    return created;
  },

  updateCameraShot: (shotId, patch) => {
    get().mutateActiveScene(
      scene => {
        if (!scene.shots) return false;
        scene.shots = scene.shots.map(sh => (sh.id === shotId ? { ...sh, ...patch } : sh));
      },
      { label: 'Atualizar Shot', recordUndo: false }
    );
  },

  setActiveCameraShot: shotId => {
    get().mutateActiveScene(
      scene => {
        scene.activeShotId = shotId;
      },
      { recordUndo: false }
    );
  },

  deleteCameraShot: shotId => {
    get().mutateActiveScene(
      scene => {
        if (!scene.shots || scene.shots.length <= 1) return false;
        scene.shots = scene.shots.filter(sh => sh.id !== shotId);
        if (scene.activeShotId === shotId) {
          scene.activeShotId = scene.shots[0]?.id;
        }
      },
      { label: 'Remover Shot' }
    );
  },

  addShotKeyframe: (shotId, kf) => {
    get().mutateActiveScene(
      scene => {
        const shot = scene.shots?.find(s => s.id === shotId);
        if (!shot) return false;
        shot.keys = [...shot.keys, kf].sort((a, b) => a.timeSec - b.timeSec);
      },
      { label: 'Adicionar Keyframe de Câmera' }
    );
  },

  updateShotKeyframe: (shotId, keyId, patch) => {
    get().mutateActiveScene(
      scene => {
        const shot = scene.shots?.find(s => s.id === shotId);
        if (!shot) return false;
        shot.keys = shot.keys
          .map(k => (k.id === keyId ? { ...k, ...patch } : k))
          .sort((a, b) => a.timeSec - b.timeSec);
      },
      { recordUndo: false }
    );
  },

  deleteShotKeyframe: (shotId, keyId) => {
    get().mutateActiveScene(
      scene => {
        const shot = scene.shots?.find(s => s.id === shotId);
        if (!shot) return false;
        shot.keys = shot.keys.filter(k => k.id !== keyId);
      },
      { label: 'Remover Keyframe' }
    );
  },

  updateMographConfig: (patch, commit = true) => {
    get().mutateActiveScene(
      scene => {
        if (!scene.mographConfig) {
          scene.mographConfig = DEFAULT_MOGRAPH_CLONER;
        }
        scene.mographConfig = { ...scene.mographConfig, ...patch };
      },
      { label: 'Atualizar MoGraph Cloner', recordUndo: commit }
    );
  },

  resetMographConfig: () => {
    get().mutateActiveScene(
      scene => {
        scene.mographConfig = DEFAULT_MOGRAPH_CLONER;
      },
      { label: 'Resetar MoGraph Cloner' }
    );
  },

  addAsset: asset => {
    set(state => {
      const next: Project = {
        ...state.project,
        assets: [asset, ...state.project.assets],
        updatedAt: new Date().toISOString(),
      };
      scheduleSave(next);
      return { project: next };
    });
  },

  removeAsset: id => {
    set(state => {
      const next: Project = {
        ...state.project,
        assets: state.project.assets.filter(a => a.id !== id),
        updatedAt: new Date().toISOString(),
      };
      scheduleSave(next);
      return { project: next };
    });
  },

  updateAssetEmbedding: (id, embedding) => {
    set(state => {
      const next: Project = {
        ...state.project,
        assets: state.project.assets.map(a => (a.id === id ? { ...a, embedding } : a)),
      };
      scheduleSave(next);
      return { project: next };
    });
  },

  setSelectedBoneId: selectedBoneId => set({ selectedBoneId }),
  setTimelinePlaying: isPlayingTimeline => set({ isPlayingTimeline }),
  setTimelineLoop: timelineLoop => set({ timelineLoop }),
  setAutoKeyEnabled: autoKeyEnabled => set({ autoKeyEnabled }),
  setTimelineExpanded: timelineExpanded => set({ timelineExpanded }),

  setAnimationFrame: (frame, persistToScene = false) => {
    const active = getActiveScene(get().project);
    const anim = active.animation || { fps: 24, startFrame: 1, endFrame: 120, currentFrame: 1, keyframes: [] };
    const snappedSubframe = Math.round(frame * 2) / 2;
    const clamped = Math.max(anim.startFrame, Math.min(anim.endFrame, snappedSubframe));
    set({ timelineFrame: clamped });
    if (persistToScene) {
      get().mutateActiveScene(
        sc => {
          if (!sc.animation) {
            sc.animation = { fps: 24, startFrame: 1, endFrame: 120, currentFrame: clamped, keyframes: [] };
          } else {
            sc.animation.currentFrame = clamped;
          }
        },
        { recordUndo: false }
      );
    }
  },

  setAnimationConfig: patch => {
    get().mutateActiveScene(
      sc => {
        const cur = sc.animation || { fps: 24, startFrame: 1, endFrame: 120, currentFrame: 1, keyframes: [] };
        const startFrame = patch.startFrame ?? cur.startFrame;
        const endFrame = Math.max(startFrame + 1, patch.endFrame ?? cur.endFrame);
        sc.animation = {
          ...cur,
          fps: patch.fps ?? cur.fps,
          startFrame,
          endFrame,
          currentFrame: Math.max(startFrame, Math.min(endFrame, cur.currentFrame)),
        };
      },
      { label: 'Configurar Timeline' }
    );
  },

  insertKeyframe: opts => {
    const state = get();
    const targetId = opts?.targetId ?? state.selectedId;
    if (!targetId) return;
    const boneId = opts?.boneId;
    const frame = Math.round(opts?.frame ?? state.timelineFrame);

    get().mutateActiveScene(
      sc => {
        const obj = sc.objects[targetId];
        if (!obj) return false;
        if (!sc.animation) {
          sc.animation = { fps: 24, startFrame: 1, endFrame: 120, currentFrame: frame, keyframes: [] };
        }
        const keys = sc.animation.keyframes;
        const existingIdx = keys.findIndex(
          k => k.targetId === targetId && (k.boneId || undefined) === (boneId || undefined) && k.frame === frame
        );

        let payload: ObjectKeyframe;
        if (boneId) {
          const bone = obj.rig?.bones.find(b => b.id === boneId);
          if (!bone) return false;
          payload = {
            id: existingIdx >= 0 ? keys[existingIdx].id : `kf_${makeUuid().slice(0, 7)}`,
            frame,
            targetId,
            boneId,
            interpolation: opts?.interpolation || keys[existingIdx]?.interpolation || 'bezier',
            pos: [...bone.pos],
            rot: [...bone.rot],
            scale: [...bone.scale],
          };
        } else {
          payload = {
            id: existingIdx >= 0 ? keys[existingIdx].id : `kf_${makeUuid().slice(0, 7)}`,
            frame,
            targetId,
            interpolation: opts?.interpolation || keys[existingIdx]?.interpolation || 'bezier',
            pos: [...obj.transform.pos],
            rot: [...obj.transform.rot],
            scale: [...obj.transform.scale],
          };
        }

        if (existingIdx >= 0) {
          keys[existingIdx] = payload;
        } else {
          keys.push(payload);
        }
        keys.sort((a, b) => a.frame - b.frame);
      },
      { label: boneId ? `Keyframe Osso (F${frame})` : `Keyframe Objeto (F${frame})` }
    );
  },

  deleteKeyframe: keyId => {
    get().mutateActiveScene(
      sc => {
        if (!sc.animation) return false;
        sc.animation.keyframes = sc.animation.keyframes.filter(k => k.id !== keyId);
      },
      { label: 'Remover Keyframe' }
    );
  },

  deleteKeyframeAtFrame: (targetId, frame, boneId) => {
    const targetFrame = Math.round(frame);
    get().mutateActiveScene(
      sc => {
        if (!sc.animation) return false;
        const before = sc.animation.keyframes.length;
        sc.animation.keyframes = sc.animation.keyframes.filter(k => {
          if (k.targetId !== targetId || k.frame !== targetFrame) return true;
          if (boneId && k.boneId !== boneId) return true;
          return false;
        });
        if (sc.animation.keyframes.length === before) return false;
      },
      { label: `Limpar Keyframe (F${targetFrame})` }
    );
  },

  cycleSelectedCollection: () => {
    const ids = get().selectedIds;
    if (ids.length === 0) return null;
    let movedTo: string | null = null;
    get().mutateActiveScene(
      sc => {
        const cols = sc.collections.length > 0 ? sc.collections : ['Collection'];
        const first = sc.objects[ids[0]];
        if (!first) return false;
        const idx = cols.indexOf(first.collection);
        const nextCol = cols[(idx + 1) % cols.length];
        movedTo = nextCol;
        ids.forEach(id => {
          if (sc.objects[id]) sc.objects[id].collection = nextCol;
        });
      },
      { label: 'Mover para Coleção (M)' }
    );
    return movedTo;
  },

  updateKeyframeInterpolation: (keyId, interpolation) => {
    get().mutateActiveScene(
      sc => {
        const kf = sc.animation?.keyframes.find(k => k.id === keyId);
        if (!kf) return false;
        kf.interpolation = interpolation;
      },
      { label: `Interpolação ${interpolation}` }
    );
  },

  clearObjectKeyframes: (targetId, boneId) => {
    get().mutateActiveScene(
      sc => {
        if (!sc.animation) return false;
        sc.animation.keyframes = sc.animation.keyframes.filter(k => {
          if (k.targetId !== targetId) return true;
          if (boneId && k.boneId !== boneId) return true;
          return false;
        });
      },
      { label: 'Limpar Keyframes' }
    );
  },

  createRigForObject: (objectId, preset) => {
    let created: RigSpec | null = null;
    get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        if (!obj || obj.type !== 'MESH') return false;
        const geo = buildBufferGeometryFromSpec(obj);
        const bones = generatePresetBones(geo, preset).map(b => ({
          ...b,
          collection: b.collection || inferBoneCollection(b.name),
        }));
        geo.dispose();
        created = {
          preset,
          bones,
          showBones: true,
          boneCollections: DEFAULT_BONE_COLLECTIONS.map(c => ({ ...c })),
          ikFkBlend: { armL: 0, armR: 0, legL: 0, legR: 0 },
          ikPoleAngles: { armL: 0, armR: 0, legL: 0, legR: 0 },
        };
        obj.rig = created;
      },
      { label: `Criar Rig (${preset})` }
    );
    const firstBoneId = created ? (created as RigSpec).bones[0]?.id ?? null : null;
    if (firstBoneId) set({ selectedBoneId: firstBoneId });
    return created;
  },

  setCustomRigForObject: (objectId, rig) => {
    get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        if (!obj) return false;
        obj.rig = rig;
      },
      { label: 'Aplicar Esqueleto' }
    );
  },

  updateBonePose: (objectId, boneId, patch, recordUndo = false) => {
    get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        const bone = obj?.rig?.bones.find(b => b.id === boneId);
        if (!bone) return false;
        if (patch.pos) bone.pos = patch.pos;
        if (patch.rot) bone.rot = patch.rot;
        if (patch.scale) bone.scale = patch.scale;
      },
      { label: 'Pose de Osso', recordUndo }
    );
    if (get().autoKeyEnabled && !get().isPlayingTimeline) {
      get().insertKeyframe({ targetId: objectId, boneId, frame: get().timelineFrame });
    }
  },

  resetObjectRigPose: objectId => {
    get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        if (!obj?.rig) return false;
        obj.rig.bones.forEach(b => {
          b.pos = [0, 0, 0];
          b.rot = [0, 0, 0];
          b.scale = [1, 1, 1];
        });
      },
      { label: 'Resetar Pose do Rig' }
    );
  },

  toggleRigVisibility: (objectId, visible) => {
    get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        if (!obj?.rig) return false;
        obj.rig.showBones = visible ?? !obj.rig.showBones;
      },
      { recordUndo: false }
    );
  },

  removeObjectRig: objectId => {
    get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        if (!obj?.rig) return false;
        delete obj.rig;
      },
      { label: 'Remover Rig' }
    );
    set({ selectedBoneId: null });
  },

  applyRigifyAnimationPreset: (objectId, preset) => {
    let ok = false;
    get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        if (!obj?.rig || obj.rig.bones.length === 0) return false;
        const clip = generateRigifyAnimationClip(
          objectId,
          obj.rig.bones,
          preset,
          () => `kf_${makeUuid().slice(0, 7)}`
        );
        if (clip.keyframes.length === 0) return false;
        const curAnim = sc.animation || { fps: 24, startFrame: 1, endFrame: 120, currentFrame: 1, keyframes: [] };
        const kept = curAnim.keyframes.filter(k => !(k.targetId === objectId && k.boneId));
        sc.animation = {
          ...curAnim,
          startFrame: 1,
          endFrame: Math.max(curAnim.endFrame, clip.endFrame),
          currentFrame: 1,
          keyframes: [...kept, ...clip.keyframes],
        };
        ok = true;
      },
      { label: `Rigify Pose: ${preset}` }
    );
    if (ok) {
      set({ timelineFrame: 1, isPlayingTimeline: true });
    }
    return ok;
  },

  applyTwoBoneIK: (objectId, limb, targetDelta) => {
    const patterns: Record<'armL' | 'armR' | 'legL' | 'legR', [string[], string[]]> = {
      armL: [['upper_arm.l', 'arm_l', 'braco_e'], ['forearm.l', 'antebraco_e']],
      armR: [['upper_arm.r', 'arm_r', 'braco_d'], ['forearm.r', 'antebraco_d']],
      legL: [['thigh.l', 'front_thigh.l', 'coxa_e'], ['shin.l', 'front_shin.l', 'canela_e']],
      legR: [['thigh.r', 'front_thigh.r', 'coxa_d'], ['shin.r', 'front_shin.r', 'canela_d']],
    };
    const [upperPats, lowerPats] = patterns[limb];
    let updatedUpperId: string | undefined;
    let updatedLowerId: string | undefined;

    const ok = get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        if (!obj?.rig) return false;
        const findBone = (pats: string[]) =>
          obj.rig!.bones.find(b =>
            pats.some(p => b.name.toLowerCase().includes(p) || b.id.toLowerCase().includes(p))
          );
        const upper = findBone(upperPats);
        const lower = findBone(lowerPats);
        if (!upper || !lower) return false;
        const poleDeg = obj.rig.ikPoleAngles?.[limb] ?? 0;
        const solved = solveTwoBoneIK(upper, lower, targetDelta, poleDeg);
        upper.rot = solved.upperRot;
        lower.rot = solved.lowerRot;
        updatedUpperId = upper.id;
        updatedLowerId = lower.id;
      },
      { label: `IK ${limb}`, recordUndo: false }
    );

    if (ok && get().autoKeyEnabled && !get().isPlayingTimeline) {
      const frame = get().timelineFrame;
      if (updatedUpperId) get().insertKeyframe({ targetId: objectId, boneId: updatedUpperId, frame });
      if (updatedLowerId) get().insertKeyframe({ targetId: objectId, boneId: updatedLowerId, frame });
    }
    return ok;
  },

  toggleWeightPaintMode: () => set(s => ({ weightPaintMode: !s.weightPaintMode })),
  toggleMotionTrails: () => set(s => ({ motionTrailsEnabled: !s.motionTrailsEnabled })),
  toggleFootLock: () => set(s => ({ footLockEnabled: !s.footLockEnabled })),

  toggleBoneCollection: (objectId, collectionId) => {
    get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        if (!obj?.rig) return false;
        const cols = obj.rig.boneCollections || DEFAULT_BONE_COLLECTIONS.map(c => ({ ...c }));
        obj.rig.boneCollections = cols.map(c => (c.id === collectionId ? { ...c, visible: !c.visible } : c));
      },
      { recordUndo: false }
    );
  },

  initJointGuides: objectId => {
    get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        if (!obj || obj.type !== 'MESH') return false;
        const geo = buildBufferGeometryFromSpec(obj);
        const guides = generateDefaultJointGuides(geo);
        geo.dispose();
        if (!obj.rig) {
          obj.rig = {
            preset: 'guides',
            bones: [],
            showBones: true,
            boneCollections: DEFAULT_BONE_COLLECTIONS.map(c => ({ ...c })),
            jointGuides: guides,
            ikFkBlend: { armL: 0, armR: 0, legL: 0, legR: 0 },
            ikPoleAngles: { armL: 0, armR: 0, legL: 0, legR: 0 },
          };
        } else {
          obj.rig.jointGuides = guides;
        }
      },
      { label: 'Inicializar Guias de Auto-Rig' }
    );
  },

  updateJointGuidePos: (objectId, guideId, pos, mirrorX = true) => {
    get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        const guides = obj?.rig?.jointGuides;
        if (!guides) return false;
        const target = guides.find(g => g.id === guideId);
        if (!target) return false;
        target.pos = [...pos];
        if (mirrorX && target.mirrorId) {
          const mirror = guides.find(g => g.id === target.mirrorId);
          if (mirror) {
            mirror.pos = [-pos[0], pos[1], pos[2]];
          }
        }
      },
      { label: 'Mover Guia de Articulação', recordUndo: false }
    );
  },

  generateRigFromGuides: objectId => {
    let firstBone: string | null = null;
    const ok = get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        if (!obj || obj.type !== 'MESH') return false;
        let guides = obj.rig?.jointGuides;
        if (!guides || guides.length === 0) {
          const geo = buildBufferGeometryFromSpec(obj);
          guides = generateDefaultJointGuides(geo);
          geo.dispose();
        }
        const bones = generateBonesFromGuides(guides);
        firstBone = bones[0]?.id ?? null;
        obj.rig = {
          preset: 'guides',
          bones,
          showBones: true,
          boneCollections: obj.rig?.boneCollections || DEFAULT_BONE_COLLECTIONS.map(c => ({ ...c })),
          jointGuides: guides,
          ikFkBlend: obj.rig?.ikFkBlend || { armL: 0, armR: 0, legL: 0, legR: 0 },
          ikPoleAngles: obj.rig?.ikPoleAngles || { armL: 0, armR: 0, legL: 0, legR: 0 },
        };
      },
      { label: 'Gerar Esqueleto das Guias' }
    );
    if (ok && firstBone) set({ selectedBoneId: firstBone });
    return ok;
  },

  /**
   * Mescla as partes do personagem em uma malha única pronta para rig:
   * aplica o transform de cada parte, preserva material slots (grupos de
   * faces) e UVs, centraliza X/Z em 0 e apoia a sola em Y=0. As partes
   * removidas têm seus filhos reparentizados para a malha mesclada.
   * Sem `objectIds`, mescla todas as malhas com geometria custom da cena ativa.
   */
  mergeCharacterPartsForRig: opts => {
    const state = get();
    const scene = getActiveScene(state.project);
    const requested = opts?.objectIds && opts.objectIds.length > 0 ? opts.objectIds : undefined;
    const parts = Object.values(scene.objects).filter(obj => {
      if (obj.type !== 'MESH') return false;
      if (requested && !requested.includes(obj.id)) return false;
      const spec = obj.geometry;
      return Boolean(spec?.customPositions && spec.customPositions.length >= 9 && spec.indices && spec.indices.length >= 3);
    });

    if (parts.length === 0) {
      return {
        ok: false,
        mergedCount: 0,
        materialSlotCount: 0,
        height: 0,
        error: 'Nenhuma parte com malha customizada encontrada para mesclar.',
      };
    }

    const posOut: number[] = [];
    const uvOut: number[] = [];
    const idxOut: number[] = [];
    const materialSlots: string[] = [];
    const materialGroups: MaterialGeometryGroup[] = [];
    let vertOffset = 0;

    const ensureSlot = (matId: string): number => {
      const found = materialSlots.indexOf(matId);
      if (found !== -1) return found;
      materialSlots.push(matId);
      return materialSlots.length - 1;
    };

    const v = new THREE.Vector3();
    for (const part of parts) {
      const spec = part.geometry!;
      const positions = spec.customPositions!;
      const indices = spec.indices!;
      const uvs = spec.uvs && spec.uvs.length === (positions.length / 3) * 2
        ? spec.uvs
        : new Array((positions.length / 3) * 2).fill(0);
      const t = part.transform;
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(t.pos[0], t.pos[1], t.pos[2]),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rot[0], t.rot[1], t.rot[2])),
        new THREE.Vector3(t.scale[0], t.scale[1], t.scale[2]),
      );
      for (let i = 0; i < positions.length; i += 3) {
        v.set(positions[i], positions[i + 1], positions[i + 2]).applyMatrix4(matrix);
        posOut.push(v.x, v.y, v.z);
      }
      for (let i = 0; i < uvs.length; i++) uvOut.push(uvs[i]);

      const slot = ensureSlot(part.materialId || materialSlots[0] || 'mat_default');
      const start = idxOut.length;
      for (const idx of indices) idxOut.push(idx + vertOffset);
      materialGroups.push({ materialIndex: slot, start, count: idxOut.length - start });
      vertOffset += positions.length / 3;
    }

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < posOut.length; i += 3) {
      minX = Math.min(minX, posOut[i]);
      maxX = Math.max(maxX, posOut[i]);
      minY = Math.min(minY, posOut[i + 1]);
      maxY = Math.max(maxY, posOut[i + 1]);
      minZ = Math.min(minZ, posOut[i + 2]);
      maxZ = Math.max(maxZ, posOut[i + 2]);
    }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    for (let i = 0; i < posOut.length; i += 3) {
      posOut[i] -= cx;
      posOut[i + 1] -= minY;
      posOut[i + 2] -= cz;
    }

    const mergedId = parts[0].id;
    const mergedName = opts?.name?.trim() ? opts.name.trim() : parts[0].name;
    const removedIds = new Set(parts.slice(1).map(p => p.id));
    const coalesced = coalesceMaterialGroups(materialGroups);

    const ok = get().mutateActiveScene(
      sc => {
        const anchor = sc.objects[mergedId];
        if (!anchor) return false;
        anchor.name = mergedName;
        anchor.transform = { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] };
        anchor.geometry = {
          kind: 'custom',
          customPositions: posOut,
          indices: idxOut,
          uvs: uvOut,
          ...(coalesced ? { materialGroups: coalesced } : {}),
        };
        anchor.materialSlots = materialSlots;
        anchor.materialId = materialSlots[0];
        anchor.modifiers = [];
        for (const removedId of removedIds) {
          delete sc.objects[removedId];
          sc.rootIds = sc.rootIds.filter(id => id !== removedId);
        }
        for (const obj of Object.values(sc.objects)) {
          if (obj.parentId && removedIds.has(obj.parentId)) obj.parentId = mergedId;
        }
        if (!sc.rootIds.includes(mergedId) && !anchor.parentId) sc.rootIds.push(mergedId);
      },
      { label: 'Mesclar partes do personagem (rig)', source: 'agent' },
    );

    if (!ok) {
      return {
        ok: false,
        mergedCount: 0,
        materialSlotCount: materialSlots.length,
        height: maxY - minY,
        error: 'Falha ao aplicar a mesclagem na cena.',
      };
    }

    set({ selectedId: mergedId });
    return {
      ok: true,
      objectId: mergedId,
      objectName: mergedName,
      mergedCount: parts.length,
      materialSlotCount: materialSlots.length,
      height: maxY - minY,
    };
  },

  setLimbIkFk: (objectId, limb, blend, poleDeg) => {
    get().mutateActiveScene(
      sc => {
        const obj = sc.objects[objectId];
        if (!obj?.rig) return false;
        obj.rig.ikFkBlend = {
          armL: 0,
          armR: 0,
          legL: 0,
          legR: 0,
          ...(obj.rig.ikFkBlend || {}),
          [limb]: Math.max(0, Math.min(1, blend)),
        };
        if (poleDeg !== undefined) {
          obj.rig.ikPoleAngles = {
            armL: 0,
            armR: 0,
            legL: 0,
            legR: 0,
            ...(obj.rig.ikPoleAngles || {}),
            [limb]: poleDeg,
          };
        }
      },
      { label: `IK/FK ${limb}`, recordUndo: false }
    );
  },

  addTimelineMarker: (frame, label) => {
    get().mutateActiveScene(
      sc => {
        if (!sc.animation) {
          sc.animation = { fps: 24, startFrame: 1, endFrame: 120, currentFrame: 1, keyframes: [] };
        }
        if (!sc.animation.markers) sc.animation.markers = [];
        sc.animation.markers.push({
          id: `mrk_${makeUuid().slice(0, 6)}`,
          frame: Math.round(frame * 2) / 2,
          label: label.trim() || `Marcador F${frame}`,
        });
        sc.animation.markers.sort((a, b) => a.frame - b.frame);
      },
      { label: `Adicionar Marcador (${label})` }
    );
  },

  removeTimelineMarker: id => {
    get().mutateActiveScene(
      sc => {
        if (!sc.animation?.markers) return false;
        sc.animation.markers = sc.animation.markers.filter(m => m.id !== id);
      },
      { label: 'Remover Marcador' }
    );
  },

  stretchSelectedKeyframes: factor => {
    if (!Number.isFinite(factor) || factor <= 0.1 || factor > 5) return;
    const { selectedId } = get();
    get().mutateActiveScene(
      sc => {
        if (!sc.animation || sc.animation.keyframes.length === 0) return false;
        const start = sc.animation.startFrame;
        let maxF = sc.animation.endFrame;
        sc.animation.keyframes = sc.animation.keyframes.map(k => {
          if (selectedId && k.targetId !== selectedId) return k;
          const nextF = Math.max(start, Math.round((start + (k.frame - start) * factor) * 2) / 2);
          if (nextF > maxF) maxF = Math.ceil(nextF);
          return { ...k, frame: nextF };
        });
        sc.animation.endFrame = maxF;
      },
      { label: `Escalar Keyframes (${factor}x)` }
    );
  },

  saveActionSlot: (name, objectId) => {
    get().mutateActiveScene(
      sc => {
        if (!sc.animation) return false;
        const targetKeys = sc.animation.keyframes.filter(k => k.targetId === objectId);
        if (targetKeys.length === 0) return false;
        if (!sc.animation.actionSlots) sc.animation.actionSlots = [];
        const slot: ActionSlotClip = {
          id: `slot_${makeUuid().slice(0, 6)}`,
          name: name.trim() || `Action_${sc.animation.actionSlots.length + 1}`,
          targetId: objectId,
          keyframes: JSON.parse(JSON.stringify(targetKeys)),
        };
        sc.animation.actionSlots.push(slot);
      },
      { label: `Salvar Action Slot (${name})` }
    );
  },

  applyActionSlot: slotId => {
    let applied = false;
    get().mutateActiveScene(
      sc => {
        const slot = sc.animation?.actionSlots?.find(s => s.id === slotId);
        if (!slot || !sc.animation) return false;
        const kept = sc.animation.keyframes.filter(k => k.targetId !== slot.targetId);
        const cloned = slot.keyframes.map(k => ({ ...k, id: `kf_${makeUuid().slice(0, 7)}` }));
        const maxFrame = cloned.reduce((acc, k) => Math.max(acc, k.frame), sc.animation.endFrame);
        sc.animation.keyframes = [...kept, ...cloned];
        sc.animation.endFrame = maxFrame;
        applied = true;
      },
      { label: 'Aplicar Action Slot' }
    );
    if (applied) set({ timelineFrame: 1, isPlayingTimeline: true });
    return applied;
  },

  reverseSelectedAnimation: () => {
    const { selectedId } = get();
    if (!selectedId) return false;
    let ok = false;
    get().mutateActiveScene(
      sc => {
        if (!sc.animation) return false;
        const targetKeys = sc.animation.keyframes.filter(k => k.targetId === selectedId);
        if (targetKeys.length < 2) return false;
        const minF = Math.min(...targetKeys.map(k => k.frame));
        const maxF = Math.max(...targetKeys.map(k => k.frame));
        sc.animation.keyframes = sc.animation.keyframes
          .map(k => {
            if (k.targetId !== selectedId) return k;
            return { ...k, frame: minF + (maxF - k.frame) };
          })
          .sort((a, b) => a.frame - b.frame);
        ok = true;
      },
      { label: 'Inverter Animação' }
    );
    return ok;
  },

  pushToast: (kind, title, detail) => {
    const id = makeUuid();
    set(s => ({ toasts: [...s.toasts.slice(-3), { id, kind, title, detail }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4500);
  },

  dismissToast: id => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),
}));
