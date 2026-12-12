import type { MoGraphClonerConfig } from '../engine/mographEngine';

export type TopWorkspace = 'SETUP' | 'ANIMATE' | 'BROWSE' | 'SCENE';

export type LeftTab = 'outliner' | 'setup';
export type SetupSubTab =
  | 'character'
  | 'stage'
  | 'import'
  | 'projects'
  | 'picker'
  | 'mask';

export type RightTopTab = 'animate' | 'library' | 'mograph';
export type RightAnimateTab = 'transform' | 'rig' | 'adjust' | 'material' | 'effect' | 'animations';
export type RightLibraryTab = 'animations' | 'poses';

export type TransformMode = 'translate' | 'rotate' | 'scale';
export type TransformSpace = 'global' | 'local' | 'view' | 'parent';
export type PivotPoint = 'boundingBox' | 'individual' | 'median' | 'active';
export type LookDrawMode = 'colour' | 'grey' | 'matcap' | 'toon' | 'unlit';
export type ViewportVisualMode = 'render' | 'pbr' | 'clay' | 'wire' | 'xray';
export type MatcapPreset = 'clay' | 'chalk' | 'jade' | 'steel' | 'wax' | 'rubber';
export type TimelineViewMode = 'strips' | 'graph' | 'keys';

export type MotionObjectType = 'text3d' | 'shape' | 'light' | 'null' | 'spline';
export type MotionShapeKind = 'cube' | 'sphere' | 'cylinder' | 'torus' | 'fillet-plane' | 'pyramid';
export type MotionLightKind = 'point' | 'spot' | 'directional';
export type PbrMaterialPresetId = 'plastic' | 'gold' | 'glass' | 'neon' | 'metal';

export interface MotionMaterialSettings {
  color: string;
  roughness: number;
  metalness: number;
  opacity: number;
  emissive: string;
  emissiveIntensity: number;
  clearcoat: number;
  ior: number;
  transmission: number;
}

export type MaterialLayerKind = 'base' | 'fresnel' | 'noise' | 'video';

export interface MaterialLayer {
  id: string;
  name: string;
  kind: MaterialLayerKind;
  enabled: boolean;
  blendMode: 'normal' | 'multiply' | 'screen' | 'add';
  color?: string;
  roughness?: number;
  metalness?: number;
  opacity?: number;
  emissive?: string;
  emissiveIntensity?: number;
  clearcoat?: number;
  transmission?: number;
  fresnelColor?: string;
  fresnelIntensity?: number;
  fresnelBias?: number;
  fresnelPower?: number;
  noiseScale?: number;
  noiseStrength?: number;
  noiseDisplacement?: number;
  noiseType?: 'simplex' | 'perlin' | 'voronoi';
  videoUrl?: string;
  videoLoop?: boolean;
  videoMuted?: boolean;
  videoSpeed?: number;
  videoChannel?: 'diffuse' | 'emissive';
}

export interface SplinePoint {
  id: string;
  x: number;
  y: number;
  z: number;
  handleIn?: [number, number, number];
  handleOut?: [number, number, number];
}

export interface SplinePathConfig {
  points: SplinePoint[];
  closed: boolean;
  tension: number;
  extrudeDepth: number;
  bevelEnabled: boolean;
  bevelThickness: number;
  bevelSize: number;
  bevelSegments: number;
  tubeRadius: number;
  isTube: boolean;
}

export type BooleanOpType = 'union' | 'subtract' | 'intersect';

export interface BooleanConfig {
  targetObjectId?: string;
  operation: BooleanOpType;
  active: boolean;
}

export interface ComponentMetadata {
  isMaster?: boolean;
  masterId?: string;
  isInstance?: boolean;
}

export interface ObjectState {
  id: string;
  name: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color?: string;
  roughness?: number;
  metalness?: number;
  opacity?: number;
}

export type EventTrigger = 'onStart' | 'onClick' | 'onHover' | 'onKeyDown';
export type EventAction = 'transitionState' | 'playTimeline' | 'continuousRotate' | 'floatLoop' | 'switchCamera';

export interface ObjectEvent {
  id: string;
  trigger: EventTrigger;
  key?: string;
  action: EventAction;
  targetStateId?: string;
  duration?: number;
  easing?: 'linear' | 'easeInOut' | 'elastic';
  spinAxis?: [number, number, number];
  speed?: number;
  targetCameraId?: string;
}

export interface ObjectPhysics {
  enabled: boolean;
  bodyType: 'static' | 'dynamic';
  mass: number;
  gravity: number;
  restitution: number;
  friction: number;
  collider: 'box' | 'sphere' | 'cylinder';
  wasdControl?: boolean;
}

export type EditorMode = 'preview' | 'edit' | 'code';
export type GridPlaneMode = 'off' | 'xz' | 'xy';

export interface SceneAssetSwatch {
  id: string;
  name: string;
  color: string;
}

export interface SceneMaterialAsset {
  id: string;
  name: string;
  presetId: PbrMaterialPresetId;
  color: string;
  roughness: number;
  metalness: number;
}

export interface SceneGlobalSettings {
  frameSize: 'responsive' | '1920x1080' | '1080x1080' | '1080x1920';
  autoZoom: boolean;
  bgColor: string;
  bgOpacity: number;
  lightEnabled: boolean;
  simulationEnabled: boolean;
  effectsEnabled: boolean;
  fogEnabled: boolean;
  skyEnabled: boolean;
  ambientShadowsEnabled: boolean;
  gridPlane: GridPlaneMode;
  snapMode: 'object' | 'grid' | 'off';
  materialAssets: SceneMaterialAsset[];
  colorAssets: SceneAssetSwatch[];
}

export interface VfxSettings {
  enabled: boolean;
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  dofEnabled: boolean;
  dofFocus: number;
  dofAperture: number;
  dofMaxBlur: number;
  chromaticAberration: number;
  vignetteStrength: number;
  filmGrain: number;
}

export interface StoryboardMarker {
  id: string;
  frame: number;
  label: string;
  color: string;
}

export interface BloomSettings {
  enabled: boolean;
  strength: number;
  radius: number;
  threshold: number;
}

export interface DofSettings {
  enabled: boolean;
  focusDistance: number;
  focalLength: number;
  bokehScale: number;
}

export interface PostProcessSettings {
  bloom: BloomSettings;
  dof: DofSettings;
  exposure: number;
  toneMapping: 'aces' | 'cineon' | 'linear';
}

export interface MotionEffectorSettings {
  floatAmplitude: number;
  floatSpeed: number;
  spinSpeed: number;
  pulseAmplitude: number;
  pulseSpeed: number;
}

export interface MotionObjectNode {
  id: string;
  name: string;
  type: MotionObjectType;
  visible: boolean;
  locked: boolean;
  dimensionMode: '2D' | '3D';
  colorTag?: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  anchorPoint: [number, number, number];
  parentId: string | null;
  text: string;
  textDepth: number;
  shapeKind: MotionShapeKind;
  lightKind: MotionLightKind;
  lightColor: string;
  lightIntensity: number;
  lightDistance: number;
  lightAngle: number;
  materialPreset: PbrMaterialPresetId;
  material: MotionMaterialSettings;
  materialLayers?: MaterialLayer[];
  effector: MotionEffectorSettings;
  splineConfig?: SplinePathConfig;
  booleanConfig?: BooleanConfig;
  componentMeta?: ComponentMetadata;
  states?: ObjectState[];
  activeStateId?: string;
  events?: ObjectEvent[];
  physics?: ObjectPhysics;
}

export type BoneName =
  | 'Hips'
  | 'Spine'
  | 'Chest'
  | 'Neck'
  | 'Head'
  | 'LeftShoulder'
  | 'LeftUpperArm'
  | 'LeftForearm'
  | 'LeftHand'
  | 'RightShoulder'
  | 'RightUpperArm'
  | 'RightForearm'
  | 'RightHand'
  | 'LeftThigh'
  | 'LeftShin'
  | 'LeftFoot'
  | 'RightThigh'
  | 'RightShin'
  | 'RightFoot';

export interface BoneTransform {
  pos: [number, number, number];
  rot: [number, number, number]; // degrees
  scale: [number, number, number];
}

export type PoseData = Record<BoneName, BoneTransform>;

export interface RigDot {
  id: string;
  label: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  color: string;
  pairId?: string;
  autoPlaced?: boolean;
}

export type RigStage = 'dots' | 'skeleton' | 'bound';

export interface MaterialSlot {
  id: string;
  name: string;
  surfaceType: 'opaque' | 'transparent';
  renderFace: 'front' | 'back' | 'both';
  alphaClipping: boolean;
  alphaThreshold: number;
  color: string;
  roughness: number;
  metalness: number;
  normalStrength: number;
  occlusionStrength: number;
  emissionEnabled: boolean;
  emissionColor: string;
  emissionStrength: number;
  opacity: number;
  tiling: [number, number];
  offset: [number, number];
  diffuseMapName: string;
  normalMapName: string;
  roughnessMapName: string;
  missingMaps: string[];
}

export type ModelStyle = 'mannequin' | 'cyborg' | 'runner' | 'unrigged-mesh' | 'glb-mesh';

export type RigCompatibilityStatus = 'compatible' | 'repaired' | 'warning';

export interface MeshSanitizeReport {
  bakedTransforms: boolean;
  recenteredToOrigin: boolean;
  mergedSubMeshes: number;
  virtualVolumeVoxels: number;
  armPoseAligned: boolean;
  boneRollVerified: boolean;
  hipsRestY: number;
  totalVertices: number;
  totalTriangles: number;
  topologyIssuesFixed: number;
  degenerateTrianglesRemoved: number;
  nonFiniteVerticesFixed: number;
  normalsRepaired: number;
  windingFlipped: number;
  weightsRepairedVertices: number;
  remappedSourceBones: number;
  scaleFactorApplied: number;
  detectedUnitScale: 'meters' | 'centimeters' | 'millimeters' | 'tiny';
  orientationFixed: boolean;
  rigCompatibility: RigCompatibilityStatus;
  rigWarnings: string[];
  fixesApplied: string[];
  originalHeightMeters?: number;
  rawBoundingSize?: [number, number, number];
}

export interface CharacterAsset {
  id: string;
  name: string;
  status: 'READY' | 'NEEDS RIGGING';
  hasSkeleton: boolean;
  builtIn?: boolean;
  riggedHere?: boolean;
  skeletonType: 'ActionForge' | 'Mixamo' | 'UE5' | 'UE4' | 'Reallusion' | 'Custom' | 'None';
  heightMeters: number;
  tags: string[];
  createdAt: number;
  modelStyle: ModelStyle;
  clipCount: number;
  materials: MaterialSlot[];
  rigDots: RigDot[];
  rigStage: RigStage;
  fbxSourceName?: string;
  blendSourceName?: string;
  glbUrl?: string;
  sourceFormat?: 'glb' | 'gltf' | 'fbx' | 'obj';
  sanitizeReport?: MeshSanitizeReport;
  originalHeightMeters?: number;
}

export type StudioTheme = 'dark' | 'navy' | 'midnight' | 'ocean' | 'forest' | 'purple' | 'studio-light';

export interface PreferencesState {
  snapSwitchesAtOnce: boolean;
  workflow: 'simple' | 'complex';
  showBothIkFk: boolean;
  fkShapes: 'simple' | 'complex';
  onlySelectedLimb: boolean;
  libraryFolderName: string | null;
  offlineEnabled: boolean;
  offlineLibraryFetched: boolean;
  setupColumnSide: 'left' | 'right';
  theme?: StudioTheme;
  language?: 'pt-BR' | 'en';
}

export interface WorkspaceLayoutState {
  outliner: boolean;
  setup: boolean;
  setupItems: Record<SetupSubTab, boolean>;
  animate: boolean;
  animateItems: Record<RightAnimateTab, boolean>;
  library: boolean;
  libraryItems: Record<RightLibraryTab, boolean>;
  timeline: boolean;
  timelineExpanded: boolean;
  swapOutlinerAndLibrary: boolean;
}

export interface PickSettings {
  xMirror: boolean;
  boxSelect: boolean;
  children: boolean;
  otherSide: boolean;
}

export interface ShowFlags {
  bones: boolean;
  wireframe: boolean;
  rigControls: boolean;
  grid: boolean;
}

export interface LookSettings {
  drawMode: LookDrawMode;
  colourMode: 'own' | 'matte' | 'random';
  matteColor: string;
  matcap: MatcapPreset;
  matcapTurn: number;
  toonBands: 2 | 3;
  toonShadowColor: string;
  inkOutline: boolean;
  inkWidth: number;
  lightDirection: 'above' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';
  lightFixedWorld: boolean;
  lightStrength: number;
  fillStrength: number;
  rimMode: 'off' | 'soft' | 'strong';
  shadowsEnabled: boolean;
  shadowSoftness: number;
  shadowQuality: 'normal' | 'fine';
  groundType: 'dark' | 'paper' | 'own';
  groundColor: string;
  showGrid: boolean;
  showFog: boolean;
  showFloor: boolean;
  showCubes: boolean;
  exposure: number;
  weightHeatmap?: boolean;
}

export interface PlaySettings {
  loop: boolean;
  followCurrentFrame: boolean;
  speed: 0.25 | 0.5 | 1 | 1.5 | 2;
  mirror: boolean;
  reverse: boolean;
  reverseOrigin: boolean;
  inPlaceX: boolean;
  inPlaceY: boolean;
  inPlaceZ: boolean;
  inPlaceYaw: boolean;
  frameByFrame: boolean;
  footLock?: boolean;
}

export interface OnionSkinConfig {
  enabled: boolean;
  mode: 'ba' | 'step' | 'keys';
  beforeFrames: number;
  afterFrames: number;
  stepFrames: number;
  look: 'dither' | 'flat' | 'shaded';
  showMesh: boolean;
  xray: boolean;
  bodyInFront: boolean;
  whilePlaying: boolean;
  teleportToGhost: boolean;
  colourMode: 'sides' | 'speed' | 'perBone' | 'perBoneOwn';
  beforeColor: string;
  afterColor: string;
  keyColor: string;
  nearOpacity: number;
  farOpacity: number;
  pinnedFrames: number[];
  markedKeyPoses: number[];
}

export interface TrailsConfig {
  enabled: boolean;
  alongBone: number; // 0..1.5
  showFrameNumbers: boolean;
  spreadBefore: number;
  spreadAfter: number;
  sameBothSides: boolean;
  fadeMode: 'smooth' | 'sharp' | 'flat';
  pinnedBones: BoneName[];
}

export type CameraPreset = 'perspective' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export interface StageCameraSettings {
  name?: string;
  colorTag?: string;
  isSet: boolean;
  mode: 'stage' | 'shot';
  lockViewToCamera: boolean;
  showCameraInScene: boolean;
  showShotWindow: boolean;
  keepWithAnimation: boolean;
  position: [number, number, number];
  target: [number, number, number];
  ortho: boolean;
  focalLength: number;
  fov: number;
  orthoScale: number;
  aspectRatio: '16:9' | '2.39:1' | '4:5' | '1:1';
  resolution: [number, number];
  passepartout: number;
  clipNear: number;
  clipFar: number;
  shiftX: number;
  shiftY: number;
  roll: number;
  guides: {
    thirds: boolean;
    centre: boolean;
    diagonals: boolean;
    safeAreas: boolean;
  };
  followCharacter: boolean;
}

export interface ScenePropPiece {
  id: string;
  name: string;
  kind: 'wall' | 'table-chair' | 'house' | 'tree' | 'city-block' | 'village' | 'forest';
  position: [number, number, number]; // meters
  rotationY: number; // degrees
  scale: number;
  visible: boolean;
  locked: boolean;
  floors?: number;
  width?: number;
  depth?: number;
}

export interface RigControlVisibility {
  torso: boolean;
  leftFingers: boolean;
  rightFingers: boolean;
  leftArmIK: boolean;
  rightArmIK: boolean;
  leftLegIK: boolean;
  rightLegIK: boolean;
  fkRings: boolean;
  poles: boolean;
  root: boolean;
}

export interface ArmPhysicsSettings {
  enabled: boolean;
  stiffness: number;
  damping: number;
  gravityScale: number;
  bodyCollision: boolean;
  envCollision: boolean;
  jointConstraints: boolean;
  showColliders: boolean;
}

export interface RigSettings {
  showControls: RigControlVisibility;
  leftArmIK: boolean;
  rightArmIK: boolean;
  leftLegIK: boolean;
  rightLegIK: boolean;
  leftArmBlend: number;
  rightArmBlend: number;
  leftLegBlend: number;
  rightLegBlend: number;
  leftArmFollow: 'Root' | 'Hips';
  rightArmFollow: 'Root' | 'Hips';
  leftLegFollow: 'Root' | 'Hips';
  rightLegFollow: 'Root' | 'Hips';
  leftArmPoleFollow: 'Root' | 'Hand';
  rightArmPoleFollow: 'Root' | 'Hand';
  leftLegPoleFollow: 'Root' | 'Foot';
  rightLegPoleFollow: 'Root' | 'Foot';
  leftArmPole: number;
  rightArmPole: number;
  leftLegPole: number;
  rightLegPole: number;
  reach: number;
  debugChains: boolean;
  armPhysics: ArmPhysicsSettings;
}

export interface AdjustSettings {
  armsVertical: number;
  armsHorizontal: number;
  posture: number;
  chestHorizontal: number;
  chestVertical: number;
  headVertical: number;
  headHorizontal: number;
  speed: number;
  gravityWeight?: number;
  secondaryMotion?: number;
}

export interface AnimationLayer {
  id: string;
  name: string;
  isBase?: boolean;
  additive: boolean;
  muted: boolean;
  solo: boolean;
  locked: boolean;
  weight: number;
  mask?: Partial<Record<BodyMaskRegion, boolean>>;
}

export type BodyMaskRegion =
  | 'head'
  | 'torso'
  | 'leftArm'
  | 'rightArm'
  | 'leftLeg'
  | 'rightLeg';

export interface MaskRegionValue {
  enabled: boolean;
  weight: number;
}

export type BodyMaskState = Record<BodyMaskRegion, MaskRegionValue>;

export interface PosePreset {
  id: string;
  name: string;
  category: string;
  kind: 'body' | 'hand';
  isUser?: boolean;
  pose: Partial<PoseData>;
}

export interface AnimationClipDef {
  id: string;
  name: string;
  category: string;
  durationFrames: number;
  isUserClip?: boolean;
  source?: 'library' | 'made' | 'imported' | 'lab';
  author: string;
  travels: boolean;
  travelDistanceMeters?: number;
  loops: boolean;
  tags: string[];
  color: string;
  evaluate: (tNorm: number) => Partial<PoseData>;
}

export interface AnimationSet {
  id: string;
  name: string;
  description: string;
  characterId: string;
  items: { clipId: string; ticked: boolean; exportName: string }[];
}

export interface PropAsset {
  id: string;
  name: string;
  type: 'katana' | 'shield' | 'staff' | 'crate' | 'mic' | 'orb';
  rigged: boolean;
  attachBone: 'LeftHand' | 'RightHand' | 'None';
  offset: [number, number, number];
  scale: number;
}

export interface TimelineTrack {
  id: string;
  name: string;
  isBase?: boolean;
  muted: boolean;
  solo: boolean;
  weight: number;
  mask: BodyMaskState;
}

export interface TimelineStrip {
  id: string;
  clipId: string;
  name: string;
  startFrame: number;
  endFrame: number;
  trackId: string;
  color: string;
  blendIn: number;
  blendOut: number;
  clipIn: number;
  mirrored: boolean;
  reversed: boolean;
  speed: number;
  afterEnd: 'auto' | 'loop' | 'hold';
}

export type KeyChannel =
  | 'rotW'
  | 'rotX'
  | 'rotY'
  | 'rotZ'
  | 'posX'
  | 'posY'
  | 'posZ'
  | 'scaleX'
  | 'scaleY'
  | 'scaleZ';
export type KeyEasing = 'linear' | 'easeInOut' | 'step';
export type HandleType = 'clamped' | 'auto' | 'aligned' | 'vector' | 'free';

export interface SkeletonBoneEntry {
  id: string;
  label: string;
  mappedBone: BoneName;
  hasLocation?: boolean;
  group: 'root' | 'spine' | 'armL' | 'fingersL' | 'armR' | 'fingersR' | 'head' | 'legL' | 'legR';
}

export interface KeyframeItem {
  id: string;
  layerId: string;
  frame: number;
  bone: BoneName;
  targetKind?: 'bone' | 'object';
  targetId?: string;
  targetLabel?: string;
  channel: KeyChannel;
  value: number;
  easing: KeyEasing;
  handleType: HandleType;
}

export interface ProjectSnapshot {
  id: string;
  name: string;
  updatedAt: number;
  characterId: string;
  activeClipId: string;
  totalFrames: number;
  fps: number;
  pose: PoseData;
  strips: TimelineStrip[];
  keyframes: KeyframeItem[];
  motionObjects?: MotionObjectNode[];
  visualMode?: ViewportVisualMode;
  mographConfig?: MoGraphClonerConfig;
  isRecovery?: boolean;
}

export type ExportFormatOption = 'GLB' | 'FBX_JSON' | 'GLTF_ZIP' | 'STUDIO_ZIP';

export interface StudioPipelineError {
  code: string;
  message: string;
  stage: 'model' | 'action' | 'deformation' | 'export' | 'motion-gen';
  detail?: string;
  recoverable?: boolean;
  timestamp: number;
}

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

export interface FinalExportReport {
  id: string;
  exportedAt: string;
  studioVersion: string;
  characterName: string;
  clipName?: string;
  exportKind: 'animated' | 'rest-pose';
  formats: ExportFormatOption[];
  axis: 'Y-up' | 'Z-up';
  scaleFactor: number;
  unitLabel: string;
  fps: number;
  boneConvention: string;
  preservedOriginalScale: boolean;
  originalHeightMeters: number;
  step3QaStatus:
    | 'opcional'
    | 'passou'
    | 'falhou'
    | 'desatualizada'
    | 'em_andamento'
    | 'bloqueada'
    | 'pendente'
    | 'erro'
    | 'concluida';
  step3Summary?: string;
  helperMutationDetected: boolean;
  postExportChecks: PostExportVerificationResult[];
  filesGenerated: string[];
}

export interface DownloadSettings {
  motionOnly: boolean;
  inPlace: boolean;
  onlyRange: boolean;
  oneFilePerClipZip: boolean;
  format: 'GLB' | 'FBX';
  selectedFormats?: ExportFormatOption[];
  preserveOriginalScale?: boolean;
  units: 'Blender' | 'Unreal' | 'Unity';
  skeleton:
    | 'Default'
    | 'Blender 5.3+'
    | 'Unity'
    | 'Unreal Engine 5 (Manny)'
    | 'Unreal Engine 5 (Quinn)'
    | 'Unreal Engine 4'
    | 'Reallusion'
    | 'Mixamo';
}
