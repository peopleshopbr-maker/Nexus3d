import type { PrimitiveKind } from '../utils/meshEditor';
import type { ImportedModelBundle } from '../lib/gltfImporter';

export type SpaceTab =
  | 'cena'
  | 'pintura'
  | 'uv'
  | 'moodboard'
  | 'rigging'
  | 'camera'
  | 'theatre'
  | 'labactions'
  | 'assets'
  | 'textures'
  | 'codebase';

export type SceneObjectType = 'MESH' | 'EMPTY' | 'LIGHT' | 'CAMERA' | 'CURVE';
export type LightKind = 'point' | 'sun' | 'spot' | 'area';
export type ModifierType = 'subdivision' | 'mirror' | 'array' | 'bevel' | 'solidify';

export interface ObjectTransform {
  pos: [number, number, number];
  rot: [number, number, number]; // radians
  scale: [number, number, number];
}

export interface ObjectModifier {
  id: string;
  type: ModifierType;
  enabled: boolean;
  applied?: boolean;
  params: Record<string, number | boolean | string>;
}

export interface GeometrySpec {
  kind: 'primitive' | 'custom';
  primitive?: PrimitiveKind;
  params?: Record<string, number>;
  /** Flat XYZ position overrides when vertices are edited or imported */
  customPositions?: number[];
  /** Optional raw serialized custom mesh buffers */
  indices?: number[];
  normals?: number[];
  uvs?: number[];
  colors?: number[];
  skinIndices?: number[];
  skinWeights?: number[];
  /** Grupos de faces por material slot (índices no buffer `indices`). */
  materialGroups?: MaterialGeometryGroup[];
}

/** Grupo contíguo de faces associado a um material slot. */
export interface MaterialGeometryGroup {
  materialIndex: number;
  start: number;
  count: number;
}

export interface LightSpec {
  kind: LightKind;
  color: string;
  intensity: number;
  distance?: number;
  angle?: number;
}

export interface CameraSpec {
  focalLengthMm: number;
  near: number;
  far: number;
}

export type RigLimbId = 'armL' | 'armR' | 'legL' | 'legR';

export interface BoneCollectionSpec {
  id: string;
  name: string;
  visible: boolean;
}

export interface JointGuideMarker {
  id: string;
  label: string;
  boneName: string;
  parentGuideId: string | null;
  pos: [number, number, number];
  side: 'center' | 'L' | 'R';
  mirrorId?: string;
  collection: string;
}

export interface BoneNode {
  id: string;
  name: string;
  parentBoneId: string | null;
  restPos: [number, number, number];
  pos: [number, number, number];
  rot: [number, number, number];
  scale: [number, number, number];
  length: number;
  collection?: string;
}

export interface RigSpec {
  preset?: 'rigify-human' | 'rigify-quadruped' | 'humanoid' | 'spine' | 'arm' | 'gltf' | 'guides';
  bones: BoneNode[];
  showBones: boolean;
  boneCollections?: BoneCollectionSpec[];
  jointGuides?: JointGuideMarker[];
  ikFkBlend?: Record<RigLimbId, number>; // 0 = FK, 1 = IK
  ikPoleAngles?: Record<RigLimbId, number>; // degrees
}

export interface SceneObject {
  id: string;
  name: string;
  type: SceneObjectType;
  parentId: string | null;
  collection: string;
  transform: ObjectTransform;
  visible: boolean;
  locked: boolean;
  wireframe?: boolean;
  geometry?: GeometrySpec;
  materialId?: string;
  /** Slots de material da malha (multi-material); `materialId` espelha o slot 0. */
  materialSlots?: string[];
  light?: LightSpec;
  camera?: CameraSpec;
  rig?: RigSpec;
  modifiers: ObjectModifier[];
  uvSets: string[];
  activeUvSet?: string;
}

export interface MaterialPBR {
  baseColor: string;
  roughness: number;
  metalness: number;
  emissive: string;
  emissiveIntensity: number;
  normalScale: number;
  opacity: number;
  doubleSided?: boolean;
  bakedAlbedoDataUrl?: string;
  bakedRoughnessDataUrl?: string;
  bakedMetalnessDataUrl?: string;
  bakedNormalDataUrl?: string;
  bakedHeightDataUrl?: string;
}

export type PaintLayerKind = 'raster' | 'solid' | 'pbr-image' | 'procedural' | 'decal' | 'ai-generated';
export type PaintBlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'add' | 'soft-light';
export type ProceduralPattern = 'noise' | 'brick' | 'wood' | 'scratched-metal' | 'rust' | 'fabric' | 'marble';

export interface PaintChannelFlags {
  color: boolean;
  roughness: boolean;
  metalness: boolean;
  normal: boolean;
  height: boolean;
  emissive: boolean;
}

export interface PaintLayerModifiers {
  hue: number; // -180..180
  saturation: number; // 0..2
  value: number; // 0..2
  invert: boolean;
  blur: number; // 0..10
  levelsContrast: number; // 0.5..2.0
  sharpen: number; // 0..1
}

export interface PaintLayer {
  id: string;
  name: string;
  kind: PaintLayerKind;
  blendMode: PaintBlendMode;
  opacity: number;
  visible: boolean;
  color: string;
  roughnessValue?: number;
  metalnessValue?: number;
  proceduralType?: ProceduralPattern;
  proceduralScale?: number;
  imageDataUrl?: string;
  maskDataUrl?: string;
  maskEnabled?: boolean;
  maskUvIslandFilter?: number | null;
  channels: PaintChannelFlags;
  modifiers: PaintLayerModifiers;
  groupName?: string;
}

export interface Material {
  id: string;
  name: string;
  mode: 'pbr' | 'layered';
  textureResolution?: 1024 | 2048 | 4096;
  pbr: MaterialPBR;
  layerStack?: PaintLayer[];
}

export interface WorldSettings {
  hdri: 'studio' | 'night' | 'sunset' | 'none';
  color: string;
  strength: number;
}

export interface RenderSettings {
  engine: 'workbench' | 'eevee' | 'cycles-like';
  samples: number;
  resolution: [number, number];
  fps: number;
}

export type CameraFocalMm = 14 | 24 | 35 | 50 | 85 | 135;
export type CameraAspectRatio = '16:9' | '9:16' | '1:1' | '2.39:1';
export type CameraInterpolation = 'linear' | 'ease' | 'bezier';

export interface CameraKeyframe {
  id: string;
  timeSec: number;
  pos: [number, number, number];
  target: [number, number, number];
  preset?: 'dolly' | 'orbit' | 'crane' | 'push-in' | 'pan' | 'handheld';
}

export interface CameraShot {
  id: string;
  name: string;
  focalLengthMm: CameraFocalMm;
  aspect: CameraAspectRatio;
  panoramic360: boolean;
  interpolation: CameraInterpolation;
  speed: number; // -1..1 -> interval scaled by 2^(-speed)
  dof: {
    enabled: boolean;
    aperture: number;
    focusDistance: number;
  };
  keys: CameraKeyframe[];
}

export interface ObjectKeyframe {
  id: string;
  frame: number;
  targetId: string;
  boneId?: string;
  interpolation?: 'bezier' | 'linear' | 'constant';
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

export interface SceneMarker {
  id: string;
  frame: number;
  label: string;
}

export interface ActionSlotClip {
  id: string;
  name: string;
  targetId: string;
  preset?: string;
  keyframes: ObjectKeyframe[];
}

export interface SceneAnimationState {
  fps: number;
  startFrame: number;
  endFrame: number;
  currentFrame: number;
  keyframes: ObjectKeyframe[];
  markers?: SceneMarker[];
  actionSlots?: ActionSlotClip[];
}

import type { MoGraphClonerConfig } from '../engine/mographEngine';

export interface Scene {
  id: string;
  name: string;
  sessionId: string;
  parentSceneId?: string;
  isAgentLane?: boolean;
  objects: Record<string, SceneObject>;
  materials: Record<string, Material>;
  rootIds: string[];
  collections: string[];
  world: WorldSettings;
  render: RenderSettings;
  shots?: CameraShot[];
  activeShotId?: string;
  animation?: SceneAnimationState;
  mographConfig?: MoGraphClonerConfig;
}

export interface RuleItem {
  id: string;
  scope: 'global' | 'project';
  text: string;
  enabled: boolean;
}

export interface ChatAttachment {
  id: string;
  kind: 'object' | 'image' | 'scribble' | 'asset';
  label: string;
  objectId?: string;
  mimeType?: string;
  dataBase64?: string;
}

export type ToolStepStatus = 'PLANNING' | 'RUNNING' | 'DONE' | 'ERROR';

export interface ToolStep {
  id: string;
  turnId: string;
  name: string;
  args: Record<string, unknown>;
  status: ToolStepStatus;
  resultSummary?: string;
  error?: string;
  durationMs?: number;
  receiptId?: string;
  changedIds?: string[];
}

export interface AskUserPrompt {
  id: string;
  question: string;
  options: string[];
  resolvedAnswer?: string;
}

export interface ChatMessage {
  id: string;
  turnId?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  interrupted?: boolean;
  steps?: ToolStep[];
  attachments?: ChatAttachment[];
  askUser?: AskUserPrompt;
  feedback?: 'up' | 'down' | null;
  tokenCount?: number;
}

export interface ChatSession {
  id: string;
  sceneId: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export type MoodboardNodeKind =
  | 'image'
  | 'video'
  | 'text'
  | 'frame'
  | 'note'
  | 'asset3d'
  | 'img-gen'
  | 'img-to-3d'
  | 'lookdev360'
  | 'char-sheet'
  | 'scene-gen';

export interface MoodboardNode {
  id: string;
  kind: MoodboardNodeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  content?: string;
  imageUrl?: string;
  videoUrl?: string;
  assetId?: string;
  objectId?: string;
  crop?: { x: number; y: number; w: number; h: number };
  maskShape?: 'none' | 'rounded' | 'circle';
  status?: 'idle' | 'running' | 'done' | 'error';
  parentFrameId?: string;
  params?: Record<string, string | number | boolean>;
}

export interface MoodboardEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  fromSocket: string;
  toSocket: string;
}

export interface AssetLibraryItem {
  id: string;
  name: string;
  kind: 'glb' | 'image' | 'material' | 'hdri';
  tags: string[];
  description?: string;
  thumbnailUrl?: string;
  dataBase64?: string;
  geometryPayload?: GeometrySpec;
  materialPayload?: Material;
  importedBundle?: ImportedModelBundle;
  embedding?: number[];
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  version: string;
  scenes: Scene[];
  activeSceneId: string;
  assets: AssetLibraryItem[];
  proceduralPresets?: PaintLayer[];
  moodboard: {
    nodes: MoodboardNode[];
    edges: MoodboardEdge[];
  };
  rules: RuleItem[];
  chatSessions: ChatSession[];
  updatedAt: string;
}

export interface OperationHistoryEntry {
  id: string;
  label: string;
  timestamp: string;
  source: 'user' | 'agent';
  turnId?: string;
  sceneSnapshot: Scene;
}

export type LLMProviderId = 'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'local';

export interface LLMProviderConfig {
  id: LLMProviderId;
  label: string;
  endpointUrl: string;
  apiKey?: string;
  selectedModel: string;
  availableModels: string[];
}

export interface LLMSettings {
  activeProvider: LLMProviderId;
  textModel: string;
  imageModel: string;
  embeddingModel: string;
  custom3DEndpointUrl?: string;
  custom3DAuthHeader?: string;
  providers: Record<LLMProviderId, LLMProviderConfig>;
}

export interface JobItem {
  id: string;
  title: string;
  kind: 'text-to-3d' | 'image-to-3d' | 'retopology' | 'auto-uv' | 'segment' | 'rig-animate' | 'image-gen';
  providerId: string;
  status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
  progress: number;
  resultObjectId?: string;
  error?: string;
  createdAt: string;
}
