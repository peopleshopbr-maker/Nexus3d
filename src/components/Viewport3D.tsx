import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Check,
  Film,
  Type,
  X,
} from 'lucide-react';
import { ALL_BONES, BONE_CHILDREN, BONE_LABELS } from '../data/studioPresets';
import { getHonestLabel } from '../i18n/honestLabels';
import { useI18n } from '../i18n/I18nContext';
import { isTextEditingTarget } from '../engine/objectEditorActions';
import { MographVfxPass, DEFAULT_VFX_SETTINGS } from '../vfx/MographVfxPass';
import {
  DEFAULT_MOGRAPH_DYNAMICS,
  sharedPhysicsEngine,
  type MographDynamicsSettings,
} from '../engine/wasmPhysicsBridge';
import { sharedInteractiveRuntime } from '../engine/interactiveRuntime';

const BONE_PARENT: Partial<Record<BoneName, BoneName>> = {};
(Object.entries(BONE_CHILDREN) as [BoneName, BoneName[]][]).forEach(([parent, children]) => {
  children.forEach((child) => {
    BONE_PARENT[child] = parent;
  });
});

function getBoneBreadcrumb(bone: BoneName | null): BoneName[] {
  if (!bone) return [];
  const chain: BoneName[] = [];
  let cur: BoneName | undefined = bone;
  const guard = new Set<BoneName>();
  while (cur && !guard.has(cur)) {
    guard.add(cur);
    chain.unshift(cur);
    cur = BONE_PARENT[cur];
  }
  return chain;
}
import {
  applyArmPhysicsToRig,
  createArmPhysicsRuntime,
  resetArmPhysicsRuntime,
  syncArmColliderHelpers,
} from '../engine/armPhysicsSolver';
import {
  clampBoneRotation,
  evaluateFullPoseAtFrame,
  EvaluateTimelineParams,
  solveTwoBoneIK,
} from '../engine/animationEngine';
import { attachGlbCharacterToRig } from '../three/glbCharacterLoader';
import {
  DeformationTestResult,
  runRigDeformationSuite,
} from '../engine/deformationSuite';
import {
  buildAnimationClipForRig,
  computeExportUnitScale,
  exportAlex3dProjectZip,
  exportGlbWithVerification,
  exportStudioPackageZip,
  ExportValidationResult,
} from '../three/studioExporter';
import {
  LoadedHdrEnvironment,
  loadHdrEnvironmentTexture,
} from '../three/al3dExternalAdapter';
import {
  applyLookAndMaterials,
  applyPoseToRig,
  createPropMesh,
  createRiggedMannequin,
  createScenePieceMesh,
  RiggedMannequin,
  syncRigBoneVisualLines,
} from '../three/mannequinBuilder';
import {
  applyVisualModeToObject,
  buildMotionObjectAnimationTracks,
  createMotionObjectThreeNode,
  evaluateMotionKeyframeChannel,
  evaluateMotionObjectTransform,
  wouldCreateParentCycle,
} from '../engine/motionSceneEngine';
import {
  createMoGraphInstancedMesh,
  DEFAULT_MOGRAPH_CLONER,
  MoGraphClonerConfig,
  updateMoGraphInstancedMesh,
} from '../engine/mographEngine';
import {
  AnimationClipDef,
  BoneName,
  CameraPreset,
  CharacterAsset,
  DownloadSettings,
  EditorMode,
  KeyframeItem,
  LookSettings,
  MotionObjectNode,
  MotionObjectType,
  MotionShapeKind,
  OnionSkinConfig,
  PbrMaterialPresetId,
  PoseData,
  PreferencesState,
  ProjectSnapshot,
  PropAsset,
  RigDot,
  RigSettings,
  RigStage,
  SceneGlobalSettings,
  ScenePropPiece,
  ShowFlags,
  StageCameraSettings,
  TrailsConfig,
  TransformMode,
  TransformSpace,
  VfxSettings,
  ViewportVisualMode,
} from '../types/studio';

export interface Viewport3DHandle {
  focusCharacter: () => void;
  setCameraPreset: (preset: CameraPreset) => void;
  captureScreenshot: () => string | null;
  getCanvasElement: () => HTMLCanvasElement | null;
  exportGLB: (
    filename: string,
    options?: {
      clip?: AnimationClipDef;
      fps?: number;
      inPlace?: boolean;
      units?: DownloadSettings['units'];
      preserveOriginalScale?: boolean;
      originalHeightMeters?: number;
      skipDownload?: boolean;
    },
  ) => Promise<ExportValidationResult | null>;
  exportPackageZip: (params: {
    mode: 'separated' | 'complete';
    modelName: string;
    clip?: AnimationClipDef;
    fps: number;
    skeleton: DownloadSettings['skeleton'];
    inPlace?: boolean;
    units?: DownloadSettings['units'];
    preserveOriginalScale?: boolean;
    originalHeightMeters?: number;
    snapshot?: ProjectSnapshot;
  }) => Promise<ExportValidationResult | null>;
  exportAlex3dZip: (
    snapshot: ProjectSnapshot,
    clip?: AnimationClipDef,
  ) => Promise<void>;
  applyHdrEnvironment: (file: File) => Promise<void>;
  resetHdrEnvironment: () => void;
  runDeformationValidation: () => DeformationTestResult[] | null;
}

interface Viewport3DProps {
  character: CharacterAsset;
  pose: PoseData;
  currentFrame: number;
  totalFrames: number;
  selectedBones: BoneName[];
  activeBone: BoneName | null;
  onSelectBone: (bone: BoneName | null, additive?: boolean) => void;
  onUpdateBoneTransform: (
    bone: BoneName,
    patch: { pos?: [number, number, number]; rot?: [number, number, number]; scale?: [number, number, number] },
    commit?: boolean,
  ) => void;
  transformMode: TransformMode;
  transformSpace: TransformSpace;
  snapEnabled: boolean;
  showFlags: ShowFlags;
  look: LookSettings;
  silhouetteOn: boolean;
  quadView: boolean;
  onionSkin: OnionSkinConfig;
  trails: TrailsConfig;
  rigSettings: RigSettings;
  preferences: PreferencesState;
  stageCamera: StageCameraSettings;
  scenePieces: ScenePropPiece[];
  selectedPieceId: string | null;
  sceneEditMode: boolean;
  onSelectScenePiece: (id: string | null) => void;
  propsList: PropAsset[];
  evalParams: EvaluateTimelineParams;
  isPlaying: boolean;
  activeHasKeyOnFrame: boolean;
  // Rigging overlay when rigging unrigged character
  isRiggingModalActive: boolean;
  rigStage: RigStage;
  rigDots: RigDot[];
  onMoveRigDot: (id: string, x: number, y: number) => void;
  // Map overlay
  mapOpen: boolean;
  onCloseMap: () => void;
  onMoveScenePiece: (id: string, pos: [number, number, number], rotY?: number) => void;
  onJumpToFrame: (frame: number) => void;
  onSolveLimbIK?: (
    upperBone: BoneName,
    upperRot: [number, number, number],
    lowerBone: BoneName,
    lowerRot: [number, number, number],
    commit: boolean,
  ) => void;
  onRunPieAction?: (
    actionId:
      | 'reset-tpose'
      | 'toggle-onion'
      | 'toggle-footlock'
      | 'toggle-trails'
      | 'mirror-pose'
      | 'smart-blend',
  ) => void;
  hudInsets?: { top: number; left: number; right: number; bottom: number };
  onGlbLoadError?: (message: string) => void;
  onGlbLoadStateChange?: (loading: boolean, error: string | null) => void;
  // AL Motion & MoGraph unified scene props
  motionObjects?: MotionObjectNode[];
  selectedMotionObjectId?: string | null;
  onSelectMotionObject?: (id: string | null) => void;
  onUpdateMotionObject?: (id: string, patch: Partial<MotionObjectNode>, commit?: boolean) => void;
  onAddMotionObject?: (
    type: MotionObjectType,
    options?: { shapeKind?: MotionShapeKind; materialPreset?: PbrMaterialPresetId },
  ) => void;
  onSetTransformMode?: (mode: TransformMode) => void;
  onOpenMoGraphTab?: () => void;
  onOpenAnchorProps?: (id: string) => void;
  characterVisible?: boolean;
  characterLocked?: boolean;
  characterDimMode?: '2D' | '3D';
  mographConfig?: MoGraphClonerConfig;
  selectedMographInOutliner?: boolean;
  onSelectMographInOutliner?: () => void;
  onUpdateMographConfig?: (patch: Partial<MoGraphClonerConfig>, commit?: boolean) => void;
  onDetachMographClone?: (
    instanceId: number,
    transform: {
      position: [number, number, number];
      rotation: [number, number, number];
      scale: [number, number, number];
      color: string;
      shapeKind: MotionShapeKind;
    },
  ) => void;
  selectedCameraInOutliner?: boolean;
  onSelectCameraInOutliner?: () => void;
  onUpdateStageCamera?: (patch: Partial<StageCameraSettings>, commit?: boolean) => void;
  onClearSceneSelection?: () => void;
  visualMode?: ViewportVisualMode;
  fps?: number;
  keyframes?: KeyframeItem[];
  editorMode?: EditorMode;
  editTool?: 'select' | TransformMode;
  sceneGlobalSettings?: SceneGlobalSettings;
  vfxSettings?: VfxSettings;
  dynamicsSettings?: MographDynamicsSettings;
  onBeginTransformDrag?: () => void;
  onEndTransformDrag?: () => void;
  onToggleTimelineExpanded?: () => void;
  timelineExpanded?: boolean;
  onZoomPercentChange?: (pct: number) => void;
  onTriggerEventPlayTimeline?: () => void;
}

const isSoftwareGl = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

export const Viewport3D = React.forwardRef<Viewport3DHandle, Viewport3DProps>((props, ref) => {
  const {
    character,
    pose,
    currentFrame,
    totalFrames,
    activeBone,
    onSelectBone,
    transformMode,
    transformSpace,
    snapEnabled,
    showFlags,
    look,
    silhouetteOn,
    quadView,
    onionSkin,
    trails,
    rigSettings,
    preferences,
    stageCamera,
    scenePieces,
    selectedPieceId,
    onSelectScenePiece,
    propsList,
    evalParams,
    isPlaying,
    activeHasKeyOnFrame,
    isRiggingModalActive,
    rigStage,
    rigDots,
    onMoveRigDot,
    mapOpen,
    onCloseMap,
    onMoveScenePiece,
    onJumpToFrame,
    onRunPieAction,
    hudInsets = { top: 16, left: 16, right: 16, bottom: 16 },
    motionObjects = [],
    selectedMotionObjectId = null,
    onSelectMotionObject,
    onUpdateMotionObject,
    onAddMotionObject,
    onSetTransformMode,
    onOpenAnchorProps,
    characterVisible = true,
    characterLocked = false,
    characterDimMode = '3D',
    mographConfig = DEFAULT_MOGRAPH_CLONER,
    selectedMographInOutliner = false,
    onSelectMographInOutliner,
    onUpdateMographConfig,
    onDetachMographClone,
    selectedCameraInOutliner = false,
    onSelectCameraInOutliner,
    onUpdateStageCamera,
    onClearSceneSelection,
    visualMode = 'render',
    fps = 30,
    keyframes = [],
    editorMode = 'edit',
    editTool: propEditTool = 'translate',
    sceneGlobalSettings,
    vfxSettings = DEFAULT_VFX_SETTINGS,
    dynamicsSettings = DEFAULT_MOGRAPH_DYNAMICS,
    onToggleTimelineExpanded,
    timelineExpanded = true,
  } = props;

  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState(false);
  const [glbLoadingName, setGlbLoadingName] = useState<string | null>(null);
  const [glbLoadedSeq, setGlbLoadedSeq] = useState(0);
  const [draggingDotId, setDraggingDotId] = useState<string | null>(null);
  const [hoveredBone, setHoveredBone] = useState<BoneName | null>(null);
  const [pieMenuPos, setPieMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [editTool, setEditTool] = useState<'select' | 'hand' | 'zoom' | 'orbit' | 'move' | 'scale' | 'anchor'>('move');
  const [inlineTextEditId, setInlineTextEditId] = useState<string | null>(null);
  const pendingOpenNewTextRef = useRef(false);
  const [mapZoom, setMapZoom] = useState(28); // px per meter
  const [mapPan, setMapPan] = useState<[number, number]>([0, 0]);
  const [dragMapState, setDragMapState] = useState<{
    mode: 'pan' | 'move' | 'rot';
    id?: string;
    startX: number;
    startY: number;
    origPos?: [number, number, number];
    origPan?: [number, number];
  } | null>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orthoCamRef = useRef<THREE.OrthographicCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const vfxPassRef = useRef<MographVfxPass | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const rigRef = useRef<RiggedMannequin | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const floorRef = useRef<THREE.Mesh | null>(null);
  const cubesGroupRef = useRef<THREE.Group | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const onionGroupRef = useRef<THREE.Group | null>(null);
  const trailsGroupRef = useRef<THREE.Group | null>(null);
  const trailArcHandlesRef = useRef<THREE.Mesh[]>([]);
  const scenePiecesGroupRef = useRef<THREE.Group | null>(null);
  const motionObjectsGroupRef = useRef<THREE.Group | null>(null);
  const motionNodeMapRef = useRef<Map<string, THREE.Group>>(new Map());
  const mographMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const colliderGroupRef = useRef<THREE.Group | null>(null);
  const cameraHelperGroupRef = useRef<THREE.Group | null>(null);
  const ghostPoolRef = useRef<RiggedMannequin[]>([]);
  const armPhysicsRuntimeRef = useRef(createArmPhysicsRuntime());
  const prevManualOverrideRef = useRef(props.evalParams.manualPoseOverride);
  const lastPhysicsTickRef = useRef<number>(performance.now());
  const requestRenderRef = useRef<() => void>(() => {});
  const hoveredBoneRef = useRef<BoneName | null>(null);
  const radialBgTexRef = useRef<THREE.CanvasTexture | null>(null);
  const defaultEnvTexRef = useRef<THREE.Texture | null>(null);
  const hdrEnvRef = useRef<LoadedHdrEnvironment | null>(null);

  const latestPropsRef = useRef(props);
  latestPropsRef.current = props;

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || 800, mount.clientHeight || 500);
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();

    // Subtle fallback canvas texture aligned to Figma viewport palette
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = 512;
    bgCanvas.height = 512;
    const bgCtx = bgCanvas.getContext('2d');
    if (bgCtx) {
      const grad = bgCtx.createRadialGradient(256, 215, 16, 256, 256, 360);
      grad.addColorStop(0, '#18262a');
      grad.addColorStop(0.44, '#0a1014');
      grad.addColorStop(0.78, '#070a0d');
      bgCtx.fillStyle = grad;
      bgCtx.fillRect(0, 0, 512, 512);
    }
    const radialBgTex = new THREE.CanvasTexture(bgCanvas);
    radialBgTex.colorSpace = THREE.SRGBColorSpace;
    radialBgTexRef.current = radialBgTex;

    scene.background = null;
    scene.fog = new THREE.FogExp2('#070a0d', 0.065);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const defaultEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    defaultEnvTexRef.current = defaultEnvTex;
    scene.environment = defaultEnvTex;
    pmrem.dispose();

    const aspect = (mount.clientWidth || 800) / Math.max(1, mount.clientHeight || 500);
    const camera = new THREE.PerspectiveCamera(42, aspect, 0.08, 120);
    camera.position.set(1.85, 1.45, 2.55);
    cameraRef.current = camera;

    const ortho = new THREE.OrthographicCamera(-1.8 * aspect, 1.8 * aspect, 1.8, -1.8, 0.08, 120);
    ortho.position.copy(camera.position);
    orthoCamRef.current = ortho;

    // 3-point studio lighting
    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    keyLight.position.set(3.2, 5.2, 3.6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -2.5;
    keyLight.shadow.camera.right = 2.5;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -2.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);
    keyLightRef.current = keyLight;

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.8);
    scene.add(hemi);
    hemiLightRef.current = hemi;

    const rim = new THREE.DirectionalLight(0x7dd3fc, 1.15);
    rim.position.set(-3.0, 2.8, -3.5);
    scene.add(rim);
    rimLightRef.current = rim;

    // Minimalist Studio Grid & Horizon-Fading Floor
    const grid = new THREE.GridHelper(28, 56, 0x2c3a4f, 0x18202c);
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((gm) => {
      gm.transparent = true;
      gm.opacity = 0.52;
      gm.depthWrite = false;
    });
    grid.position.y = 0.001;
    scene.add(grid);
    gridRef.current = grid;

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 48),
      new THREE.MeshStandardMaterial({ color: 0x0e131b, roughness: 0.92, metalness: 0.04 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.visible = false;
    scene.add(floor);
    floorRef.current = floor;

    // Reference staging cubes (Look -> Cubes)
    const cubesGrp = new THREE.Group();
    const cubeMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    [
      [-1.1, 0.25, 0.3],
      [1.1, 0.25, 0.3],
      [0, 0.25, -1.2],
    ].forEach(([x, y, z]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 0.45), cubeMat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      cubesGrp.add(m);
    });
    cubesGrp.visible = false;
    scene.add(cubesGrp);
    cubesGroupRef.current = cubesGrp;

    // Auxiliary groups
    const onionGrp = new THREE.Group();
    scene.add(onionGrp);
    onionGroupRef.current = onionGrp;

    const trailsGrp = new THREE.Group();
    scene.add(trailsGrp);
    trailsGroupRef.current = trailsGrp;

    const piecesGrp = new THREE.Group();
    scene.add(piecesGrp);
    scenePiecesGroupRef.current = piecesGrp;

    const motionGrp = new THREE.Group();
    motionGrp.name = 'ALMotionObjectsRoot';
    scene.add(motionGrp);
    motionObjectsGroupRef.current = motionGrp;

    const colliderGrp = new THREE.Group();
    colliderGrp.visible = false;
    scene.add(colliderGrp);
    colliderGroupRef.current = colliderGrp;

    const camHelperGrp = new THREE.Group();
    camHelperGrp.name = 'MainCameraHelper';
    camHelperGrp.userData.isSceneCameraHelper = true;
    camHelperGrp.userData.isEditorHelper = true;
    const camFrustum = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.ConeGeometry(0.4, 0.7, 4)),
      new THREE.LineBasicMaterial({ color: 0x00d8f6 }),
    );
    camFrustum.rotation.x = Math.PI / 2;
    camFrustum.userData.isSceneCameraHelper = true;
    camFrustum.userData.isEditorHelper = true;
    camHelperGrp.add(camFrustum);

    const camBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.3),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0369a1,
        emissiveIntensity: 0.35,
        roughness: 0.4,
        metalness: 0.3,
      }),
    );
    camBody.position.z = -0.22;
    camBody.userData.isSceneCameraHelper = true;
    camBody.userData.isEditorHelper = true;
    camHelperGrp.add(camBody);

    const camLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.11, 0.14, 12),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.4,
        roughness: 0.25,
        metalness: 0.5,
      }),
    );
    camLens.rotation.x = Math.PI / 2;
    camLens.position.z = -0.02;
    camLens.userData.isSceneCameraHelper = true;
    camLens.userData.isEditorHelper = true;
    camHelperGrp.add(camLens);

    camHelperGrp.visible = false;
    scene.add(camHelperGrp);
    cameraHelperGroupRef.current = camHelperGrp;

    // Orbit & Transform Controls
    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.target.set(0, 0.9, 0);
    orbit.enableDamping = !isSoftwareGl;
    orbit.dampingFactor = 0.08;
    orbit.minDistance = 0.7;
    orbit.maxDistance = 18;
    orbit.update();
    orbitRef.current = orbit;

    const tControls = new TransformControls(camera, renderer.domElement);
    tControls.setSize(0.65);
    scene.add(tControls.getHelper());
    transformRef.current = tControls;

    const vfxPass = new MographVfxPass(
      renderer,
      scene,
      camera,
      mount.clientWidth || 800,
      mount.clientHeight || 500,
      isSoftwareGl,
    );
    vfxPassRef.current = vfxPass;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastZoomPct = 100;

    const getActiveCam = () =>
      latestPropsRef.current.stageCamera.ortho ? orthoCamRef.current! : cameraRef.current!;

    function afterDraw(cb: () => void) {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (!sync) {
          frameId = window.setTimeout(cb, 16);
          return;
        }
        const poll = () => {
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 4);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 16);
          }
        };
        frameId = window.setTimeout(poll, 4);
      } catch {
        frameId = window.setTimeout(cb, 16);
      }
    }

    function renderFrame() {
      const w = mount?.clientWidth || 800;
      const h = mount?.clientHeight || 500;
      const p = latestPropsRef.current;

      if (p.quadView) {
        renderer.setScissorTest(true);
        const hw = Math.floor(w / 2);
        const hh = Math.floor(h / 2);

        // Top-Right: User perspective camera
        renderer.setViewport(hw, hh, w - hw, h - hh);
        renderer.setScissor(hw, hh, w - hw, h - hh);
        camera.aspect = (w - hw) / Math.max(1, h - hh);
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);

        // Top-Left: Top Ortho
        const oCam = ortho;
        const qAspect = hw / Math.max(1, hh);
        oCam.left = -1.6 * qAspect;
        oCam.right = 1.6 * qAspect;
        oCam.top = 1.6;
        oCam.bottom = -1.6;
        oCam.updateProjectionMatrix();

        oCam.position.set(0, 5, 0.01);
        oCam.lookAt(0, 0.85, 0);
        renderer.setViewport(0, hh, hw, h - hh);
        renderer.setScissor(0, hh, hw, h - hh);
        renderer.render(scene, oCam);

        // Bottom-Left: Front Ortho
        oCam.position.set(0, 0.9, 5);
        oCam.lookAt(0, 0.9, 0);
        renderer.setViewport(0, 0, hw, hh);
        renderer.setScissor(0, 0, hw, hh);
        renderer.render(scene, oCam);

        // Bottom-Right: Right Ortho
        oCam.position.set(5, 0.9, 0);
        oCam.lookAt(0, 0.9, 0);
        renderer.setViewport(hw, 0, w - hw, hh);
        renderer.setScissor(hw, 0, w - hw, hh);
        renderer.render(scene, oCam);

        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
      } else {
        const activeCam = getActiveCam();
        if (activeCam === ortho) {
          const asp = w / Math.max(1, h);
          const s = p.stageCamera.orthoScale;
          ortho.left = (-s * asp) / 2;
          ortho.right = (s * asp) / 2;
          ortho.top = s / 2;
          ortho.bottom = -s / 2;
          ortho.position.copy(camera.position);
          ortho.quaternion.copy(camera.quaternion);
          ortho.updateProjectionMatrix();
        }
        const useVfx =
          !isSoftwareGl &&
          Boolean(p.sceneGlobalSettings?.effectsEnabled) &&
          Boolean(p.vfxSettings?.enabled) &&
          Boolean(vfxPassRef.current);
        if (useVfx && vfxPassRef.current && p.vfxSettings) {
          vfxPassRef.current.render(activeCam, p.vfxSettings, p.currentFrame / Math.max(1, p.fps ?? 30));
        } else {
          renderer.render(scene, activeCam);
        }
      }
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        let asyncFlush = false;
        try {
          orbit.update();
          renderFrame();
          if (isSoftwareGl) {
            asyncFlush = true;
            afterDraw(done);
          }
        } finally {
          if (!asyncFlush) done();
        }
      });
    }
    requestRenderRef.current = requestRender;

    orbit.addEventListener('change', () => {
      const dist = camera.position.distanceTo(orbit.target);
      const pct = Math.max(20, Math.min(400, Math.round((3.15 / Math.max(0.25, dist)) * 100)));
      if (Math.abs(pct - lastZoomPct) >= 2) {
        lastZoomPct = pct;
        latestPropsRef.current.onZoomPercentChange?.(pct);
      }
      requestRender();
    });

    let gizmoWasDragging = false;
    let gizmoDragEnded = false;
    let pointerDownOnGizmo = false;

    tControls.addEventListener('dragging-changed', (ev) => {
      orbit.enabled = !ev.value;
      if (ev.value) {
        gizmoWasDragging = true;
        gizmoDragEnded = false;
        latestPropsRef.current.onBeginTransformDrag?.();
      } else if (gizmoWasDragging && !gizmoDragEnded) {
        gizmoDragEnded = true;
        handleGizmoBoneChange(false);
        latestPropsRef.current.onEndTransformDrag?.();
      }
    });

    const handleGizmoBoneChange = (commit: boolean) => {
      const obj = tControls.object;
      if (!obj) return;

      const p = latestPropsRef.current;

      // MoGraph Cloner group manipulation via TransformControls
      if (obj.userData?.isMoGraphCloner && p.onUpdateMographConfig) {
        if (p.mographConfig?.locked) return;
        const pos: [number, number, number] = [
          Math.round(obj.position.x * 1000) / 1000,
          Math.round(obj.position.y * 1000) / 1000,
          (p.mographConfig?.dimensionMode ?? '3D') === '2D'
            ? (p.mographConfig?.position?.[2] ?? 0)
            : Math.round(obj.position.z * 1000) / 1000,
        ];
        const rot: [number, number, number] = [
          Math.round(THREE.MathUtils.radToDeg(obj.rotation.x) * 10) / 10,
          Math.round(THREE.MathUtils.radToDeg(obj.rotation.y) * 10) / 10,
          Math.round(THREE.MathUtils.radToDeg(obj.rotation.z) * 10) / 10,
        ];
        const scale: [number, number, number] = [
          Math.max(0.05, Math.round(obj.scale.x * 100) / 100),
          Math.max(0.05, Math.round(obj.scale.y * 100) / 100),
          (p.mographConfig?.dimensionMode ?? '3D') === '2D'
            ? (p.mographConfig?.scale?.[2] ?? 1)
            : Math.max(0.05, Math.round(obj.scale.z * 100) / 100),
        ];
        p.onUpdateMographConfig({ position: pos, rotation: rot, scale }, commit);
        requestRender();
        return;
      }

      // Stage Camera helper manipulation via TransformControls
      if (obj.userData?.isSceneCameraHelper && p.onUpdateStageCamera) {
        if (p.stageCamera.lockViewToCamera) return;
        const pos: [number, number, number] = [
          Math.round(obj.position.x * 1000) / 1000,
          Math.round(obj.position.y * 1000) / 1000,
          Math.round(obj.position.z * 1000) / 1000,
        ];
        if (tControls.getMode() === 'rotate') {
          const dist = Math.max(
            1.2,
            new THREE.Vector3(...p.stageCamera.position).distanceTo(
              new THREE.Vector3(...p.stageCamera.target),
            ),
          );
          const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(obj.quaternion).normalize();
          const nextTarget: [number, number, number] = [
            Math.round((pos[0] + forward.x * dist) * 1000) / 1000,
            Math.round((pos[1] + forward.y * dist) * 1000) / 1000,
            Math.round((pos[2] + forward.z * dist) * 1000) / 1000,
          ];
          p.onUpdateStageCamera({ position: pos, target: nextTarget, isSet: true }, commit);
        } else {
          p.onUpdateStageCamera({ position: pos, isSet: true }, commit);
        }
        requestRender();
        return;
      }

      // Motion Object manipulation via TransformControls
      const motionId = obj.userData?.motionObjectId as string | undefined;
      if (motionId && p.onUpdateMotionObject) {
        const currentObj = (p.motionObjects ?? []).find((m) => m.id === motionId);
        if (!currentObj || currentObj.locked) return;
        const pos: [number, number, number] = [
          Math.round(obj.position.x * 1000) / 1000,
          Math.round(obj.position.y * 1000) / 1000,
          currentObj.dimensionMode === '2D'
            ? currentObj.position[2]
            : Math.round(obj.position.z * 1000) / 1000,
        ];
        const rot: [number, number, number] =
          currentObj.dimensionMode === '2D'
            ? [0, 0, Math.round(THREE.MathUtils.radToDeg(obj.rotation.z) * 10) / 10]
            : [
                Math.round(THREE.MathUtils.radToDeg(obj.rotation.x) * 10) / 10,
                Math.round(THREE.MathUtils.radToDeg(obj.rotation.y) * 10) / 10,
                Math.round(THREE.MathUtils.radToDeg(obj.rotation.z) * 10) / 10,
              ];
        const scale: [number, number, number] = [
          Math.max(0.05, Math.round(obj.scale.x * 100) / 100),
          Math.max(0.05, Math.round(obj.scale.y * 100) / 100),
          currentObj.dimensionMode === '2D'
            ? currentObj.scale[2]
            : Math.max(0.05, Math.round(obj.scale.z * 100) / 100),
        ];
        p.onUpdateMotionObject(motionId, { position: pos, rotation: rot, scale }, commit);
        requestRender();
        return;
      }

      const rig = rigRef.current;
      if (!rig) return;
      const boneName = obj.name as BoneName;
      if (!ALL_BONES.includes(boneName)) return;

      const mode = tControls.getMode();

      // Two-Bone Analytical IK when translating an IK-enabled Hand or Foot
      const ikLimbMap: Partial<
        Record<
          BoneName,
          {
            enabled: boolean;
            upper: BoneName;
            lower: BoneName;
            restDir: THREE.Vector3;
            poleDir: THREE.Vector3;
          }
        >
      > = {
        LeftHand: {
          enabled: p.rigSettings.leftArmIK,
          upper: 'LeftUpperArm',
          lower: 'LeftForearm',
          restDir: new THREE.Vector3(-1, 0, 0),
          poleDir: new THREE.Vector3(0, 0, -1),
        },
        RightHand: {
          enabled: p.rigSettings.rightArmIK,
          upper: 'RightUpperArm',
          lower: 'RightForearm',
          restDir: new THREE.Vector3(1, 0, 0),
          poleDir: new THREE.Vector3(0, 0, -1),
        },
        LeftFoot: {
          enabled: p.rigSettings.leftLegIK,
          upper: 'LeftThigh',
          lower: 'LeftShin',
          restDir: new THREE.Vector3(0, -1, 0),
          poleDir: new THREE.Vector3(0, 0, 1),
        },
        RightFoot: {
          enabled: p.rigSettings.rightLegIK,
          upper: 'RightThigh',
          lower: 'RightShin',
          restDir: new THREE.Vector3(0, -1, 0),
          poleDir: new THREE.Vector3(0, 0, 1),
        },
      };

      const ikCfg = ikLimbMap[boneName];
      if (mode === 'translate' && ikCfg?.enabled && p.onSolveLimbIK) {
        const upperBoneObj = rig.bones[ikCfg.upper];
        const lowerBoneObj = rig.bones[ikCfg.lower];
        const upperParent = upperBoneObj?.parent;
        if (upperBoneObj && lowerBoneObj && upperParent) {
          rig.root.updateMatrixWorld(true);
          const worldTarget = new THREE.Vector3();
          obj.getWorldPosition(worldTarget);
          const targetParentSpace = upperParent.worldToLocal(worldTarget.clone());
          const rootParentSpace = upperBoneObj.position.clone();
          const upperLen = Math.max(0.15, lowerBoneObj.position.length());
          const lowerLen = Math.max(0.15, obj.position.length());

          const solved = solveTwoBoneIK({
            rootPosParentSpace: rootParentSpace,
            targetPosParentSpace: targetParentSpace,
            poleDirParentSpace: ikCfg.poleDir,
            upperLength: upperLen,
            lowerLength: lowerLen,
            restDir: ikCfg.restDir,
            upperBone: ikCfg.upper,
            lowerBone: ikCfg.lower,
          });

          // Keep hand/foot socketed onto lower limb bone
          const restOffsetLen = lowerLen;
          obj.position.copy(ikCfg.restDir).multiplyScalar(restOffsetLen);
          p.onSolveLimbIK(ikCfg.upper, solved.upperRot, ikCfg.lower, solved.lowerRot, commit);
          requestRender();
          return;
        }
      }

      // Clamp Euler rotation to physiological bounds to prevent joint crushing
      const rawRotDeg: [number, number, number] = [
        Math.round(THREE.MathUtils.radToDeg(obj.rotation.x) * 10) / 10,
        Math.round(THREE.MathUtils.radToDeg(obj.rotation.y) * 10) / 10,
        Math.round(THREE.MathUtils.radToDeg(obj.rotation.z) * 10) / 10,
      ];
      const clampedRot = clampBoneRotation(boneName, rawRotDeg);
      obj.rotation.set(
        THREE.MathUtils.degToRad(clampedRot[0]),
        THREE.MathUtils.degToRad(clampedRot[1]),
        THREE.MathUtils.degToRad(clampedRot[2]),
      );

      const pos: [number, number, number] =
        boneName === 'Hips'
          ? [
              Math.round(obj.position.x * 1000) / 1000,
              Math.round((obj.position.y - rig.hipsRestY) * 1000) / 1000,
              Math.round(obj.position.z * 1000) / 1000,
            ]
          : [0, 0, 0];
      const scale: [number, number, number] = [
        Math.round(obj.scale.x * 100) / 100,
        Math.round(obj.scale.y * 100) / 100,
        Math.round(obj.scale.z * 100) / 100,
      ];

      p.onUpdateBoneTransform(boneName, { pos, rot: clampedRot, scale }, commit);
      requestRender();
    };

    tControls.addEventListener('objectChange', () => handleGizmoBoneChange(false));

    tControls.addEventListener('mouseUp', () => {
      if (gizmoWasDragging && !gizmoDragEnded) {
        gizmoDragEnded = true;
        handleGizmoBoneChange(false);
        latestPropsRef.current.onEndTransformDrag?.();
      }
    });

    // Raycaster for picking bones, hovering proximity gizmos, dragging trail arc handles & pie menu
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPt = { x: 0, y: 0 };
    let lastHoverTime = 0;
    let activeTrailDrag: {
      bone: BoneName;
      startX: number;
      startY: number;
      origRot: [number, number, number];
      origPos: [number, number, number];
    } | null = null;

    const updatePointerNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const extractMographCloneTransform = (
      inst: THREE.InstancedMesh,
      instanceId: number,
      mographCfg: MoGraphClonerConfig,
    ) => {
      inst.updateMatrixWorld(true);
      const localMat = new THREE.Matrix4();
      const worldMat = new THREE.Matrix4();
      const wPos = new THREE.Vector3();
      const wQuat = new THREE.Quaternion();
      const wScale = new THREE.Vector3();
      inst.getMatrixAt(instanceId, localMat);
      worldMat.multiplyMatrices(inst.matrixWorld, localMat);
      worldMat.decompose(wPos, wQuat, wScale);
      const euler = new THREE.Euler().setFromQuaternion(wQuat, 'XYZ');
      const col = new THREE.Color(mographCfg.color || '#38bdf8');
      if (inst.instanceColor) {
        inst.getColorAt(instanceId, col);
      }
      return {
        position: [
          Math.round(wPos.x * 1000) / 1000,
          Math.round(wPos.y * 1000) / 1000,
          Math.round(wPos.z * 1000) / 1000,
        ] as [number, number, number],
        rotation: [
          Math.round(THREE.MathUtils.radToDeg(euler.x) * 10) / 10,
          Math.round(THREE.MathUtils.radToDeg(euler.y) * 10) / 10,
          Math.round(THREE.MathUtils.radToDeg(euler.z) * 10) / 10,
        ] as [number, number, number],
        scale: [
          Math.max(0.05, Math.round(wScale.x * 100) / 100),
          Math.max(0.05, Math.round(wScale.y * 100) / 100),
          Math.max(0.05, Math.round(wScale.z * 100) / 100),
        ] as [number, number, number],
        color: `#${col.getHexString()}`,
        shapeKind: mographCfg.shapeType as MotionShapeKind,
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      downPt = { x: e.clientX, y: e.clientY };
      pointerDownOnGizmo = false;
      if (e.button !== 0) return;

      if (tControls.object && tControls.axis !== null) {
        pointerDownOnGizmo = true;
        orbit.enabled = false;
        return;
      }

      const p = latestPropsRef.current;
      if (p.trails.enabled && trailArcHandlesRef.current.length > 0) {
        updatePointerNdc(e);
        raycaster.layers.set(0);
        raycaster.setFromCamera(pointer, getActiveCam());
        const tHits = raycaster.intersectObjects(trailArcHandlesRef.current, false);
        if (tHits.length > 0) {
          const boneName = tHits[0].object.userData.trailArcHandleBone as BoneName | undefined;
          if (boneName && p.pose[boneName]) {
            orbit.enabled = false;
            p.onSelectBone(boneName, false);
            activeTrailDrag = {
              bone: boneName,
              startX: e.clientX,
              startY: e.clientY,
              origRot: [...p.pose[boneName].rot] as [number, number, number],
              origPos: [...p.pose[boneName].pos] as [number, number, number],
            };
            return;
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const p = latestPropsRef.current;
      if (activeTrailDrag) {
        const dx = e.clientX - activeTrailDrag.startX;
        const dy = e.clientY - activeTrailDrag.startY;
        if (activeTrailDrag.bone === 'Hips') {
          p.onUpdateBoneTransform(
            activeTrailDrag.bone,
            {
              pos: [
                Math.round((activeTrailDrag.origPos[0] + dx * 0.004) * 1000) / 1000,
                Math.round((activeTrailDrag.origPos[1] - dy * 0.004) * 1000) / 1000,
                activeTrailDrag.origPos[2],
              ],
            },
            false,
          );
        } else {
          p.onUpdateBoneTransform(
            activeTrailDrag.bone,
            {
              rot: [
                Math.round((activeTrailDrag.origRot[0] - dy * 0.45) * 10) / 10,
                Math.round((activeTrailDrag.origRot[1] + dx * 0.45) * 10) / 10,
                activeTrailDrag.origRot[2],
              ],
            },
            false,
          );
        }
        requestRender();
        return;
      }

      const now = performance.now();
      if (now - lastHoverTime < 45 || tControls.dragging || p.isPlaying) return;
      lastHoverTime = now;

      updatePointerNdc(e);
      raycaster.layers.set(0);
      raycaster.setFromCamera(pointer, getActiveCam());

      // Hover priority for Scene & Motion objects
      const motionNodes = Array.from(motionNodeMapRef.current.values());
      if (motionNodes.length > 0) {
        const mHits = raycaster.intersectObjects(motionNodes, true);
        const hitMotion = mHits.some((h) => {
          let cur: THREE.Object3D | null = h.object;
          while (cur && !cur.userData.motionObjectId) cur = cur.parent;
          const mId = cur?.userData?.motionObjectId as string | undefined;
          const mDef = mId ? (p.motionObjects ?? []).find((mo) => mo.id === mId) : undefined;
          return Boolean(mDef && mDef.visible && !mDef.locked);
        });
        if (hitMotion) {
          renderer.domElement.style.cursor = 'pointer';
          if (hoveredBoneRef.current !== null) {
            hoveredBoneRef.current = null;
            setHoveredBone(null);
          }
          return;
        }
      }

      if (
        cameraHelperGroupRef.current?.visible &&
        !p.stageCamera.lockViewToCamera &&
        raycaster.intersectObjects(cameraHelperGroupRef.current.children, true).length > 0
      ) {
        renderer.domElement.style.cursor = 'pointer';
        return;
      }

      if (mographMeshRef.current && (p.mographConfig?.visible ?? true) && !p.mographConfig?.locked) {
        const mgHits = raycaster.intersectObject(mographMeshRef.current, false);
        const excluded = p.mographConfig?.excludedCloneIndices ?? [];
        if (mgHits.some((h) => h.instanceId !== undefined && !excluded.includes(h.instanceId))) {
          renderer.domElement.style.cursor = 'pointer';
          return;
        }
      }

      const rig = rigRef.current;
      if (!rig || !p.showFlags.rigControls || p.characterLocked || p.characterVisible === false) {
        renderer.domElement.style.cursor = '';
        if (hoveredBoneRef.current !== null) {
          hoveredBoneRef.current = null;
          setHoveredBone(null);
        }
        return;
      }
      raycaster.layers.enable(1);
      const targets = [...trailArcHandlesRef.current, ...rig.hitboxMeshes];
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0 && hits[0].object.userData.trailArcHandleBone) {
        renderer.domElement.style.cursor = 'grab';
      } else {
        renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : '';
      }
      const b = (hits.find((h) => h.object.userData.boneName)?.object.userData.boneName ??
        null) as BoneName | null;
      if (b !== hoveredBoneRef.current) {
        hoveredBoneRef.current = b;
        setHoveredBone(b);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (activeTrailDrag) {
        const dx = e.clientX - activeTrailDrag.startX;
        const dy = e.clientY - activeTrailDrag.startY;
        const p = latestPropsRef.current;
        if (activeTrailDrag.bone === 'Hips') {
          p.onUpdateBoneTransform(
            activeTrailDrag.bone,
            {
              pos: [
                Math.round((activeTrailDrag.origPos[0] + dx * 0.004) * 1000) / 1000,
                Math.round((activeTrailDrag.origPos[1] - dy * 0.004) * 1000) / 1000,
                activeTrailDrag.origPos[2],
              ],
            },
            true,
          );
        } else {
          p.onUpdateBoneTransform(
            activeTrailDrag.bone,
            {
              rot: [
                Math.round((activeTrailDrag.origRot[0] - dy * 0.45) * 10) / 10,
                Math.round((activeTrailDrag.origRot[1] + dx * 0.45) * 10) / 10,
                activeTrailDrag.origRot[2],
              ],
            },
            true,
          );
        }
        activeTrailDrag = null;
        orbit.enabled = true;
        return;
      }

      if (gizmoWasDragging || pointerDownOnGizmo) {
        gizmoWasDragging = false;
        pointerDownOnGizmo = false;
        orbit.enabled = true;
        return;
      }

      const dist = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
      if (e.button === 2 && dist <= 5) {
        setPieMenuPos({ x: e.clientX, y: e.clientY });
        return;
      }
      if (dist > 5 || tControls.dragging || e.button !== 0) return;

      setPieMenuPos(null);
      updatePointerNdc(e);

      const cam = getActiveCam();
      raycaster.layers.set(0);
      raycaster.setFromCamera(pointer, cam);

      const p = latestPropsRef.current;

      // Priority 1: AL Motion Objects (Text 3D, +3D primitives, Lights, Nulls — including bone-parented)
      const motionNodes = Array.from(motionNodeMapRef.current.values());
      if (motionNodes.length > 0) {
        const motionHits = raycaster.intersectObjects(motionNodes, true);
        const validHit = motionHits.find((h) => {
          let cur: THREE.Object3D | null = h.object;
          while (cur && !cur.userData.motionObjectId) cur = cur.parent;
          const mId = cur?.userData?.motionObjectId as string | undefined;
          if (!mId) return false;
          const mDef = (p.motionObjects ?? []).find((mo) => mo.id === mId);
          return Boolean(mDef && mDef.visible && !mDef.locked);
        });
        if (validHit) {
          let cur: THREE.Object3D | null = validHit.object;
          while (cur && !cur.userData.motionObjectId) cur = cur.parent;
          const mId = cur?.userData?.motionObjectId as string | undefined;
          if (mId) {
            const mDef = (p.motionObjects ?? []).find((mo) => mo.id === mId);
            if (p.editorMode === 'preview' && mDef) {
              sharedInteractiveRuntime.triggerObjectEvent(mDef, 'onClick', undefined, {
                onPlayTimeline: p.onTriggerEventPlayTimeline,
              });
              return;
            }
            p.onSelectMotionObject?.(mId);
            p.onSelectBone(null, false);
            return;
          }
        }
      }

      // Priority 2: Main Camera Helper in Stage mode
      if (cameraHelperGroupRef.current?.visible && !p.stageCamera.lockViewToCamera) {
        const camHits = raycaster.intersectObjects(cameraHelperGroupRef.current.children, true);
        if (camHits.length > 0) {
          p.onSelectCameraInOutliner?.();
          return;
        }
      }

      // Priority 3: Individual MoGraph Cloner Instances -> detach into editable object with gizmo
      const mographCfg = p.mographConfig ?? DEFAULT_MOGRAPH_CLONER;
      if (mographMeshRef.current && mographCfg.visible && !mographCfg.locked) {
        mographMeshRef.current.updateMatrixWorld(true);
        const mgHits = raycaster.intersectObject(mographMeshRef.current, false);
        const excluded = mographCfg.excludedCloneIndices ?? [];
        const validClone = mgHits.find(
          (h) => h.instanceId !== undefined && !excluded.includes(h.instanceId),
        );
        if (validClone && validClone.instanceId !== undefined && p.onDetachMographClone) {
          const cloneTransform = extractMographCloneTransform(
            mographMeshRef.current,
            validClone.instanceId,
            mographCfg,
          );
          p.onDetachMographClone(validClone.instanceId, cloneTransform);
          return;
        }
      }

      // Priority 4: Scene Staging Pieces
      if (p.sceneEditMode && scenePiecesGroupRef.current) {
        const pieceHits = raycaster.intersectObjects(scenePiecesGroupRef.current.children, true);
        if (pieceHits.length > 0) {
          let cur: THREE.Object3D | null = pieceHits[0].object;
          while (cur && !cur.userData.scenePieceId) cur = cur.parent;
          if (cur?.userData.scenePieceId) {
            p.onSelectScenePiece(cur.userData.scenePieceId);
            return;
          }
        }
      }

      // Priority 5: Character Rig (background)
      if (p.editorMode === 'preview') {
        return;
      }
      if (!p.showFlags.rigControls || p.characterLocked || p.characterVisible === false) {
        p.onClearSceneSelection?.();
        return;
      }
      const rig = rigRef.current;
      if (!rig) return;

      raycaster.layers.enable(1);
      const hitTargets = [...rig.hitboxMeshes, ...rig.bodyMeshes, ...rig.jointMeshes];
      const hits = raycaster.intersectObjects(hitTargets, false);
      if (hits.length > 0) {
        const boneName = hits[0].object.userData.boneName as BoneName | undefined;
        if (boneName) {
          p.onSelectMotionObject?.(null);
          p.onSelectBone(boneName, e.shiftKey);
        }
      } else {
        p.onClearSceneSelection?.();
      }
    };

    const onDoubleClick = (e: MouseEvent) => {
      if (tControls.object && tControls.axis !== null) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.layers.set(0);
      raycaster.setFromCamera(pointer, getActiveCam());
      const p = latestPropsRef.current;

      const motionNodes = Array.from(motionNodeMapRef.current.values());
      if (motionNodes.length > 0) {
        const hits = raycaster.intersectObjects(motionNodes, true);
        for (const h of hits) {
          let cur: THREE.Object3D | null = h.object;
          while (cur && !cur.userData.motionObjectId) cur = cur.parent;
          const mId = cur?.userData?.motionObjectId as string | undefined;
          if (!mId) continue;
          const mDef = (p.motionObjects ?? []).find((mo) => mo.id === mId);
          if (mDef && mDef.visible && !mDef.locked) {
            p.onSelectMotionObject?.(mId);
            p.onSelectBone(null, false);
            setEditTool('move');
            p.onSetTransformMode?.('translate');
            if (mDef.type === 'text3d') {
              setInlineTextEditId(mId);
            }
            return;
          }
        }
      }

      if (cameraHelperGroupRef.current?.visible && !p.stageCamera.lockViewToCamera) {
        const camHits = raycaster.intersectObjects(cameraHelperGroupRef.current.children, true);
        if (camHits.length > 0) {
          p.onSelectCameraInOutliner?.();
          setEditTool('move');
          p.onSetTransformMode?.('translate');
          return;
        }
      }

      const mographCfg = p.mographConfig ?? DEFAULT_MOGRAPH_CLONER;
      if (mographMeshRef.current && mographCfg.visible && !mographCfg.locked) {
        mographMeshRef.current.updateMatrixWorld(true);
        const mgHits = raycaster.intersectObject(mographMeshRef.current, false);
        const excluded = mographCfg.excludedCloneIndices ?? [];
        const validClone = mgHits.find(
          (h) => h.instanceId !== undefined && !excluded.includes(h.instanceId),
        );
        if (validClone && validClone.instanceId !== undefined && p.onDetachMographClone) {
          const cloneTransform = extractMographCloneTransform(
            mographMeshRef.current,
            validClone.instanceId,
            mographCfg,
          );
          p.onDetachMographClone(validClone.instanceId, cloneTransform);
          setEditTool('move');
          p.onSetTransformMode?.('translate');
          return;
        }
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onViewportTabKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        isTextEditingTarget({
          key: e.key,
          targetTag: target?.tagName,
          targetInputType: (target as HTMLInputElement | null)?.type,
          isContentEditable: target?.isContentEditable,
        })
      ) {
        return;
      }
      const lower = e.key.toLowerCase();
      if (e.key === 'Escape') {
        setPieMenuPos(null);
        setInlineTextEditId(null);
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (lower === 'h') {
          setEditTool((prev) => (prev === 'hand' ? 'select' : 'hand'));
        } else if (lower === 'z') {
          setEditTool((prev) => (prev === 'zoom' ? 'select' : 'zoom'));
        } else if (lower === 'y') {
          setEditTool('anchor');
          const selId = latestPropsRef.current.selectedMotionObjectId;
          if (selId) latestPropsRef.current.onOpenAnchorProps?.(selId);
        } else if (e.shiftKey && lower === 't') {
          e.preventDefault();
          const p = latestPropsRef.current;
          const sel = (p.motionObjects ?? []).find(
            (m) => m.id === p.selectedMotionObjectId && m.type === 'text3d',
          );
          if (sel) setInlineTextEditId(sel.id);
          else if (p.onAddMotionObject) {
            pendingOpenNewTextRef.current = true;
            p.onAddMotionObject('text3d');
          }
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onViewportTabKey);

    const onResize = () => {
      if (!mount) return;
      const nw = mount.clientWidth || 800;
      const nh = mount.clientHeight || 500;
      camera.aspect = nw / Math.max(1, nh);
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      vfxPass.setSize(nw, nh);
      requestRender();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onViewportTabKey);
      vfxPass.dispose();
      vfxPassRef.current = null;
      orbit.dispose();
      tControls.dispose();
      ghostPoolRef.current.forEach((g) => g.dispose());
      ghostPoolRef.current = [];
      radialBgTexRef.current?.dispose();
      radialBgTexRef.current = null;
      hdrEnvRef.current?.dispose();
      hdrEnvRef.current = null;
      defaultEnvTexRef.current?.dispose();
      defaultEnvTexRef.current = null;
      rigRef.current?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sync Viewport internal cursor tool with TopBar editTool & transformMode
  useEffect(() => {
    setEditTool((cur) => {
      if (cur === 'hand' || cur === 'zoom' || cur === 'anchor') {
        if (propEditTool === 'select' || propEditTool !== transformMode) {
          // Only override hand/zoom/anchor if explicitly changed externally
        }
      }
      if (propEditTool === 'select') return 'select';
      return transformMode === 'rotate' ? 'orbit' : transformMode === 'scale' ? 'scale' : 'move';
    });
  }, [propEditTool, transformMode]);

  // Sync OrbitControls primary mouse tool when Edição bar changes
  useEffect(() => {
    const orbit = orbitRef.current;
    const dom = rendererRef.current?.domElement;
    if (!orbit) return;
    if (editTool === 'hand') {
      orbit.mouseButtons.LEFT = THREE.MOUSE.PAN;
      if (dom) dom.style.cursor = 'grab';
    } else if (editTool === 'zoom') {
      orbit.mouseButtons.LEFT = THREE.MOUSE.DOLLY;
      if (dom) dom.style.cursor = 'zoom-in';
    } else {
      orbit.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      if (dom) dom.style.cursor = '';
    }
  }, [editTool]);

  // Auto-open inline text editor immediately after clicking +Texto (T) in the Edição bar
  useEffect(() => {
    if (!pendingOpenNewTextRef.current || !selectedMotionObjectId) return;
    const obj = motionObjects.find((m) => m.id === selectedMotionObjectId && m.type === 'text3d');
    if (obj) {
      pendingOpenNewTextRef.current = false;
      setInlineTextEditId(obj.id);
    }
  }, [selectedMotionObjectId, motionObjects]);

  // Rebuild Character Rig when active character changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    let cancelled = false;

    if (rigRef.current) {
      transformRef.current?.detach();
      // Detach any motion object currently parented to a bone before disposing the rig
      motionNodeMapRef.current.forEach((node) => {
        if (node.parent && node.parent !== motionObjectsGroupRef.current) {
          motionObjectsGroupRef.current?.add(node);
        }
      });
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
    }

    const newRig = createRiggedMannequin(character);
    scene.add(newRig.root);
    rigRef.current = newRig;
    resetArmPhysicsRuntime(armPhysicsRuntimeRef.current);

    // Reset ghost pool for onion skinning
    ghostPoolRef.current.forEach((g) => {
      onionGroupRef.current?.remove(g.root);
      g.dispose();
    });
    ghostPoolRef.current = [];

    if (character.glbUrl) {
      setGlbLoadingName(character.fbxSourceName || character.name);
      latestPropsRef.current.onGlbLoadStateChange?.(true, null);
      attachGlbCharacterToRig(
        newRig,
        character.glbUrl,
        character.hasSkeleton,
        character.heightMeters || 1.78,
        isSoftwareGl,
        character.sourceFormat,
      )
        .then(() => {
          if (cancelled || rigRef.current !== newRig) return;
          setGlbLoadingName(null);
          latestPropsRef.current.onGlbLoadStateChange?.(false, null);
          setGlbLoadedSeq((n) => n + 1);
          const p = latestPropsRef.current;
          applyLookAndMaterials(
            newRig,
            p.character,
            p.look,
            p.silhouetteOn,
            p.showFlags.wireframe,
            p.activeBone,
            p.showFlags.rigControls,
            p.rigSettings.showControls,
            p.preferences.fkShapes === 'simple',
            hoveredBoneRef.current,
          );
          applyPoseToRig(newRig, p.pose, false);
          resetArmPhysicsRuntime(armPhysicsRuntimeRef.current);
          applyArmPhysicsToRig({
            rig: newRig,
            pose: p.pose,
            settings: p.rigSettings.armPhysics,
            scenePieces: p.scenePieces,
            runtime: armPhysicsRuntimeRef.current,
            dt: 1 / 60,
            characterHeight: p.character.heightMeters || 1.78,
            activeManipulatedBone: null,
          });
          if (p.showFlags.bones) syncRigBoneVisualLines(newRig);
          if (colliderGroupRef.current) {
            syncArmColliderHelpers(
              colliderGroupRef.current,
              armPhysicsRuntimeRef.current,
              Boolean(p.rigSettings.armPhysics?.enabled && p.rigSettings.armPhysics?.showColliders),
            );
          }
          requestRenderRef.current();
        })
        .catch((err) => {
          console.error('Failed to attach GLB character:', err);
          if (!cancelled) {
            setGlbLoadingName(null);
            const msg = err instanceof Error ? err.message : 'Erro ao renderizar GLB';
            latestPropsRef.current.onGlbLoadStateChange?.(false, msg);
            latestPropsRef.current.onGlbLoadError?.(msg);
          }
        });
    } else {
      setGlbLoadingName(null);
      latestPropsRef.current.onGlbLoadStateChange?.(false, null);
    }

    requestRenderRef.current();
    return () => {
      cancelled = true;
    };
  }, [character.id, character.modelStyle, character.hasSkeleton, character.glbUrl, character.sourceFormat]);

  // Lightweight 60fps Pose, Arm Physics/Collisions, Bone Lines & TransformControls Attachment
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;

    rig.root.visible = characterVisible;
    rig.root.scale.z = characterDimMode === '2D' ? 0.08 : 1;
    rig.boneVisualLines.visible = showFlags.bones && characterVisible;

    const runPhysicsStep = (dt: number) => {
      applyPoseToRig(rig, pose, false);
      const needsSettle = applyArmPhysicsToRig({
        rig,
        pose,
        settings: rigSettings.armPhysics,
        scenePieces,
        runtime: armPhysicsRuntimeRef.current,
        dt,
        characterHeight: character.heightMeters || 1.78,
        activeManipulatedBone: transformRef.current?.dragging ? activeBone : null,
      });
      if (showFlags.bones) {
        syncRigBoneVisualLines(rig);
      }
      if (colliderGroupRef.current) {
        syncArmColliderHelpers(
          colliderGroupRef.current,
          armPhysicsRuntimeRef.current,
          Boolean(rigSettings.armPhysics?.enabled && rigSettings.armPhysics?.showColliders),
        );
      }
      return needsSettle;
    };

    if (evalParams.manualPoseOverride !== prevManualOverrideRef.current) {
      prevManualOverrideRef.current = evalParams.manualPoseOverride;
      if (!isPlaying && evalParams.manualPoseOverride && !transformRef.current?.dragging) {
        resetArmPhysicsRuntime(armPhysicsRuntimeRef.current);
      }
    }

    const now = performance.now();
    const dt = Math.max(1 / 120, Math.min(0.05, (now - lastPhysicsTickRef.current) / 1000));
    lastPhysicsTickRef.current = now;
    const needsSettle = runPhysicsStep(dt);

    requestRenderRef.current();

    if (!needsSettle || isPlaying) return;

    let rafId = 0;
    let cancelled = false;
    let settleSteps = 0;
    const tickSettle = () => {
      if (cancelled || settleSteps > 90) return;
      settleSteps++;
      const tNow = performance.now();
      const stepDt = Math.max(1 / 120, Math.min(0.033, (tNow - lastPhysicsTickRef.current) / 1000));
      lastPhysicsTickRef.current = tNow;
      const stillMoving = runPhysicsStep(stepDt);
      requestRenderRef.current();
      if (stillMoving) {
        rafId = requestAnimationFrame(tickSettle);
      }
    };
    rafId = requestAnimationFrame(tickSettle);
    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    pose,
    scenePieces,
    rigSettings.armPhysics,
    character.heightMeters,
    isPlaying,
    showFlags.bones,
    showFlags.rigControls,
    silhouetteOn,
    activeBone,
    selectedMotionObjectId,
    motionObjects,
    transformMode,
    transformSpace,
    snapEnabled,
    evalParams.manualPoseOverride,
    glbLoadedSeq,
    characterVisible,
    characterLocked,
    characterDimMode,
  ]);

  // Look, Materials, Visual Modes & Control Gizmo Highlight
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    applyLookAndMaterials(
      rig,
      character,
      look,
      silhouetteOn,
      showFlags.wireframe || visualMode === 'wire',
      activeBone,
      showFlags.rigControls,
      rigSettings.showControls,
      preferences.fkShapes === 'simple',
      hoveredBone,
    );
    if (!silhouetteOn && visualMode !== 'render') {
      applyVisualModeToObject(rig.root, visualMode, showFlags.wireframe);
    }
    requestRenderRef.current();
  }, [
    character,
    look,
    visualMode,
    silhouetteOn,
    showFlags.wireframe,
    showFlags.rigControls,
    activeBone,
    hoveredBone,
    rigSettings.showControls,
    preferences.fkShapes,
    glbLoadedSeq,
  ]);

  // Build / Rebuild Unified AL Motion Objects Hierarchy (Text3D, Forma, Luz, Nulo + Spline + Boolean)
  // NOTE: Intentionally excludes `selected` and scalar material/light values so selection & slider scrubs never rebuild geometry.
  const motionStructureKey = JSON.stringify(
    motionObjects.map((o) => ({
      id: o.id,
      name: o.name,
      type: o.type,
      visible: o.visible,
      parentId: o.parentId,
      anchorPoint: o.anchorPoint,
      text: o.text,
      textDepth: o.textDepth,
      shapeKind: o.shapeKind,
      lightKind: o.lightKind,
      splineConfig: o.splineConfig,
      booleanConfig: o.booleanConfig,
      materialLayers: o.materialLayers,
    })),
  );

  useEffect(() => {
    const grp = motionObjectsGroupRef.current;
    const rig = rigRef.current;
    if (!grp) return;

    // Detach TransformControls if pointing to a soon-to-be-rebuilt motion node
    if (transformRef.current?.object?.userData?.motionObjectId && !transformRef.current.dragging) {
      transformRef.current.detach();
    }

    // Dispose old nodes cleanly
    motionNodeMapRef.current.forEach((node) => {
      node.parent?.remove(node);
      node.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((mm) => mm.dispose());
          else mesh.material?.dispose();
        }
        const ls = child as THREE.LineSegments;
        if (ls.isLineSegments) {
          ls.geometry?.dispose();
          if (Array.isArray(ls.material)) ls.material.forEach((mm) => mm.dispose());
          else ls.material?.dispose();
        }
      });
    });
    motionNodeMapRef.current.clear();

    // First pass: create each Three.js node
    for (const obj of motionObjects) {
      const node = createMotionObjectThreeNode(obj, {
        selected: obj.id === selectedMotionObjectId,
        allObjects: motionObjects,
      });
      motionNodeMapRef.current.set(obj.id, node);
    }

    // Second pass: parent hierarchically (scene root | motion object | character bone)
    for (const obj of motionObjects) {
      const node = motionNodeMapRef.current.get(obj.id);
      if (!node) continue;
      if (obj.parentId?.startsWith('bone:') && rig) {
        const boneName = obj.parentId.slice(5) as BoneName;
        const targetBone = rig.bones[boneName];
        if (targetBone) {
          targetBone.add(node);
          continue;
        }
      } else if (
        obj.parentId &&
        !wouldCreateParentCycle(motionObjects, obj.id, obj.parentId) &&
        motionNodeMapRef.current.has(obj.parentId)
      ) {
        motionNodeMapRef.current.get(obj.parentId)!.add(node);
        continue;
      }
      grp.add(node);
    }

    if (visualMode !== 'render' || showFlags.wireframe) {
      motionNodeMapRef.current.forEach((n) =>
        applyVisualModeToObject(n, visualMode, showFlags.wireframe),
      );
    }
    requestRenderRef.current();
  }, [motionStructureKey, character.id, glbLoadedSeq, visualMode, showFlags.wireframe]);

  // Lightweight Non-Destructive Material, Light & Selection Helper Sync (zero geometry rebuild)
  useEffect(() => {
    for (const obj of motionObjects) {
      const node = motionNodeMapRef.current.get(obj.id);
      if (!node) continue;
      const isSelected = obj.id === selectedMotionObjectId && editorMode !== 'preview';
      node.traverse((child) => {
        if (child.name === `gizmo_anchor_${obj.id}`) {
          child.visible = isSelected;
        } else if (child.name === `gizmo_motion_light_${obj.id}`) {
          const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
          if (mat) {
            mat.color.set(obj.lightColor || '#fff4dc');
            mat.wireframe = !isSelected;
          }
        } else if (child.name === `gizmo_null_axes_${obj.id}`) {
          if ((child as THREE.LineSegments).material) {
            ((child as THREE.LineSegments).material as THREE.LineBasicMaterial).color.set(
              isSelected ? '#00d8f6' : '#fbbf24',
            );
          }
        } else if (child.name === `gizmo_null_core_${obj.id}`) {
          const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
          if (mat) mat.color.set(isSelected ? '#00d8f6' : '#f59e0b');
        } else if ((child as THREE.Light).isLight) {
          const light = child as THREE.Light;
          light.color.set(obj.lightColor || '#fff4dc');
          light.intensity = obj.lightIntensity;
          if ((light as THREE.PointLight).isPointLight) {
            (light as THREE.PointLight).distance = Math.max(2, obj.lightDistance);
          } else if ((light as THREE.SpotLight).isSpotLight) {
            const spot = light as THREE.SpotLight;
            spot.distance = Math.max(2, obj.lightDistance);
            spot.angle = THREE.MathUtils.degToRad(Math.max(5, Math.min(85, obj.lightAngle)));
          }
        } else if (
          (child as THREE.Mesh).isMesh &&
          !child.userData?.isEditorHelper &&
          !child.name.startsWith('gizmo_') &&
          visualMode === 'render' &&
          !showFlags.wireframe
        ) {
          const mat = (child as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
          if (mat && 'color' in mat && !(obj.materialLayers && obj.materialLayers.length > 0)) {
            mat.color.set(obj.material.color);
            mat.roughness = obj.material.roughness;
            mat.metalness = obj.material.metalness;
            mat.opacity = obj.material.opacity;
            mat.transparent = obj.material.opacity < 0.999;
            mat.clearcoat = obj.material.clearcoat ?? 0;
            if (mat.emissive) {
              mat.emissive.set(obj.material.emissive);
              mat.emissiveIntensity = obj.material.emissiveIntensity;
            }
            mat.needsUpdate = true;
          }
        }
      });
    }
    requestRenderRef.current();
  }, [motionObjects, selectedMotionObjectId, editorMode, visualMode, showFlags.wireframe]);

  // Evaluate Motion Objects on Current Frame / Playback (Keyframes + Effectors + 2D/3D)
  useEffect(() => {
    const tControls = transformRef.current;
    for (const obj of motionObjects) {
      const node = motionNodeMapRef.current.get(obj.id);
      if (!node) continue;
      if (tControls?.dragging && tControls.object === node) continue;
      const tr = evaluateMotionObjectTransform(obj, keyframes, currentFrame, fps);
      node.position.set(...tr.position);
      node.rotation.set(
        THREE.MathUtils.degToRad(tr.rotation[0]),
        THREE.MathUtils.degToRad(tr.rotation[1]),
        THREE.MathUtils.degToRad(tr.rotation[2]),
        'XYZ',
      );
      node.scale.set(...tr.scale);
    }
    requestRenderRef.current();
  }, [motionObjects, motionStructureKey, keyframes, currentFrame, fps]);

  // MoGraph C4D Cloner + Effectors inside Unified Scene
  const mographGeomKey = JSON.stringify({
    visible: mographConfig.visible,
    shapeType: mographConfig.shapeType,
    distribution: mographConfig.distribution,
    gridCount: mographConfig.gridCount,
    linearCount: mographConfig.linearCount,
    radialCount: mographConfig.radialCount,
    honeycombCountX: mographConfig.honeycombCountX,
    honeycombCountY: mographConfig.honeycombCountY,
    filletPlane: mographConfig.filletPlane,
  });

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (mographMeshRef.current) {
      if (transformRef.current?.object === mographMeshRef.current && !transformRef.current.dragging) {
        transformRef.current.detach();
      }
      scene.remove(mographMeshRef.current);
      mographMeshRef.current.geometry?.dispose();
      const mat = mographMeshRef.current.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
      mographMeshRef.current = null;
    }

    const inst = createMoGraphInstancedMesh(mographConfig);
    inst.name = 'MoGraphCloner';
    inst.userData.isMoGraphCloner = true;
    scene.add(inst);
    mographMeshRef.current = inst;
    updateMoGraphInstancedMesh(inst, mographConfig, currentFrame / Math.max(1, fps));
    applyVisualModeToObject(inst, visualMode, showFlags.wireframe);
    requestRenderRef.current();
  }, [mographGeomKey, visualMode, showFlags.wireframe]);

  useEffect(() => {
    const inst = mographMeshRef.current;
    if (!inst) return;
    inst.visible = mographConfig.visible;
    const mat = inst.material as THREE.MeshStandardMaterial | undefined;
    if (mat && visualMode === 'render' && !showFlags.wireframe) {
      mat.roughness = mographConfig.roughness;
      mat.metalness = mographConfig.metalness;
      mat.needsUpdate = true;
    }
    const tControls = transformRef.current;
    if (!(tControls?.dragging && tControls.object === inst)) {
      const basePos = mographConfig.position ?? [0, 0, 0];
      const baseRot = mographConfig.rotation ?? [0, 0, 0];
      const baseScl = mographConfig.scale ?? [1, 1, 1];
      const px = evaluateMotionKeyframeChannel(keyframes, mographConfig.id, 'posX', currentFrame) ?? basePos[0];
      const py = evaluateMotionKeyframeChannel(keyframes, mographConfig.id, 'posY', currentFrame) ?? basePos[1];
      const pz = evaluateMotionKeyframeChannel(keyframes, mographConfig.id, 'posZ', currentFrame) ?? basePos[2];
      const rx = evaluateMotionKeyframeChannel(keyframes, mographConfig.id, 'rotX', currentFrame) ?? baseRot[0];
      const ry = evaluateMotionKeyframeChannel(keyframes, mographConfig.id, 'rotY', currentFrame) ?? baseRot[1];
      const rz = evaluateMotionKeyframeChannel(keyframes, mographConfig.id, 'rotZ', currentFrame) ?? baseRot[2];
      const sx = evaluateMotionKeyframeChannel(keyframes, mographConfig.id, 'scaleX', currentFrame) ?? baseScl[0];
      const sy = evaluateMotionKeyframeChannel(keyframes, mographConfig.id, 'scaleY', currentFrame) ?? baseScl[1];
      const sz = evaluateMotionKeyframeChannel(keyframes, mographConfig.id, 'scaleZ', currentFrame) ?? baseScl[2];
      inst.position.set(px, py, pz);
      inst.rotation.set(
        THREE.MathUtils.degToRad(rx),
        THREE.MathUtils.degToRad(ry),
        THREE.MathUtils.degToRad(rz),
        'XYZ',
      );
      inst.scale.set(
        Math.max(0.05, sx),
        Math.max(0.05, sy),
        (mographConfig.dimensionMode ?? '3D') === '2D' ? 0.05 : Math.max(0.05, sz),
      );
    }
    updateMoGraphInstancedMesh(inst, mographConfig, currentFrame / Math.max(1, fps));
    requestRenderRef.current();
  }, [mographConfig, currentFrame, fps, keyframes, visualMode, showFlags.wireframe]);

  // Attach Props with proper GPU resource disposal
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    const disposeAnchor = (anchor: THREE.Group) => {
      anchor.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material?.dispose();
        }
      });
      anchor.clear();
    };
    disposeAnchor(rig.propAnchorLeft);
    disposeAnchor(rig.propAnchorRight);
    propsList.forEach((p) => {
      if (p.attachBone === 'LeftHand') rig.propAnchorLeft.add(createPropMesh(p));
      if (p.attachBone === 'RightHand') rig.propAnchorRight.add(createPropMesh(p));
    });
    requestRenderRef.current();
  }, [propsList, character.id]);

  // Update Look Environment (Lights, Fog, Background, Grid, Floor, Cubes, Camera, Global Settings)
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!scene || !renderer) return;

    const useGlobalBg = Boolean(sceneGlobalSettings?.bgColor) && !silhouetteOn && look.groundType !== 'paper';
    const useRadialDark = !silhouetteOn && !useGlobalBg && look.groundType === 'dark';
    const bgHex = silhouetteOn
      ? look.groundType === 'dark'
        ? '#f1f5f9'
        : look.groundColor
      : useGlobalBg
        ? sceneGlobalSettings!.bgColor
        : look.groundType === 'paper'
          ? '#e2e8f0'
          : look.groundType === 'own'
            ? look.groundColor
            : '#262626';

    scene.background = useRadialDark ? null : new THREE.Color(bgHex);
    const fogOn = sceneGlobalSettings ? sceneGlobalSettings.fogEnabled : look.showFog;
    scene.fog = fogOn ? new THREE.FogExp2(bgHex, useRadialDark ? 0.065 : 0.042) : null;
    renderer.toneMappingExposure = look.exposure;

    const skyOn = sceneGlobalSettings ? sceneGlobalSettings.skyEnabled : true;
    scene.environment = skyOn ? (hdrEnvRef.current?.texture ?? defaultEnvTexRef.current) : null;

    if (gridRef.current) {
      const gridOn = sceneGlobalSettings
        ? sceneGlobalSettings.gridPlane !== 'off'
        : showFlags.grid && look.showGrid;
      gridRef.current.visible = gridOn && !silhouetteOn && editorMode !== 'preview';
      if (sceneGlobalSettings?.gridPlane === 'xy') {
        gridRef.current.rotation.set(Math.PI / 2, 0, 0);
        gridRef.current.position.set(0, 0, -0.001);
      } else {
        gridRef.current.rotation.set(0, 0, 0);
        gridRef.current.position.set(0, 0.001, 0);
      }
    }
    if (floorRef.current) floorRef.current.visible = look.showFloor;
    if (cubesGroupRef.current) cubesGroupRef.current.visible = look.showCubes;

    const lightEnabled = sceneGlobalSettings ? sceneGlobalSettings.lightEnabled : true;
    const shadowsEnabled =
      (sceneGlobalSettings ? sceneGlobalSettings.ambientShadowsEnabled : look.shadowsEnabled) &&
      !isSoftwareGl;

    if (keyLightRef.current) {
      keyLightRef.current.intensity = lightEnabled ? look.lightStrength : 0;
      keyLightRef.current.castShadow = shadowsEnabled && lightEnabled;
      const dirMap: Record<string, [number, number, number]> = {
        above: [0.3, 6, 0.3],
        n: [0, 4.5, -4],
        ne: [3.2, 5.2, 3.6],
        e: [4.5, 4, 0],
        se: [3.2, 4, -3.2],
        s: [0, 4.5, 4],
        sw: [-3.2, 4, 3.2],
        w: [-4.5, 4, 0],
        nw: [-3.2, 5.2, -3.6],
      };
      const pos = dirMap[look.lightDirection] ?? [3.2, 5.2, 3.6];
      keyLightRef.current.position.set(...pos);
    }
    if (hemiLightRef.current) hemiLightRef.current.intensity = lightEnabled ? look.fillStrength : 0.35;
    if (rimLightRef.current) {
      rimLightRef.current.intensity = !lightEnabled
        ? 0
        : look.rimMode === 'off'
          ? 0
          : look.rimMode === 'strong'
            ? 2.2
            : 1.0;
    }

    if (cameraRef.current) {
      cameraRef.current.fov = stageCamera.fov;
      cameraRef.current.near = stageCamera.clipNear;
      cameraRef.current.far = stageCamera.clipFar;
      cameraRef.current.updateProjectionMatrix();
    }

    if (cameraHelperGroupRef.current) {
      cameraHelperGroupRef.current.visible =
        editorMode !== 'preview' &&
        (stageCamera.showCameraInScene || selectedCameraInOutliner) &&
        stageCamera.mode === 'stage';
      const tControls = transformRef.current;
      if (!(tControls?.dragging && tControls.object === cameraHelperGroupRef.current)) {
        const camPx = evaluateMotionKeyframeChannel(keyframes, '__camera__', 'posX', currentFrame) ?? stageCamera.position[0];
        const camPy = evaluateMotionKeyframeChannel(keyframes, '__camera__', 'posY', currentFrame) ?? stageCamera.position[1];
        const camPz = evaluateMotionKeyframeChannel(keyframes, '__camera__', 'posZ', currentFrame) ?? stageCamera.position[2];
        cameraHelperGroupRef.current.position.set(camPx, camPy, camPz);
        cameraHelperGroupRef.current.lookAt(...stageCamera.target);
      }
    }

    if (stageCamera.followCharacter && orbitRef.current) {
      orbitRef.current.target.set(pose.Hips.pos[0], 0.9 + pose.Hips.pos[1], pose.Hips.pos[2]);
    }

    requestRenderRef.current();
  }, [look, silhouetteOn, showFlags.grid, stageCamera, selectedCameraInOutliner, pose.Hips.pos, keyframes, currentFrame, sceneGlobalSettings, editorMode]);

  // Interactive Preview Runtime & Rigid Body / WASD Physics Simulation Loop
  useEffect(() => {
    const isInteractiveActive =
      editorMode === 'preview' ||
      Boolean(sceneGlobalSettings?.simulationEnabled) ||
      dynamicsSettings.enabled ||
      motionObjects.some((m) => m.physics?.enabled);
    if (!isInteractiveActive) {
      sharedInteractiveRuntime.clear();
      return;
    }

    if (editorMode === 'preview') {
      sharedInteractiveRuntime.triggerStartEvents(motionObjects, {
        onPlayTimeline: latestPropsRef.current.onTriggerEventPlayTimeline,
      });
    }

    const onSimKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (isTextEditingTarget({ key: e.key, targetTag: target?.tagName, targetInputType: (target as HTMLInputElement)?.type })) return;
      sharedPhysicsEngine.setKeyPressed(e.key, true);
      if (editorMode === 'preview') {
        for (const obj of latestPropsRef.current.motionObjects ?? []) {
          sharedInteractiveRuntime.triggerObjectEvent(obj, 'onKeyDown', e.key, {
            onPlayTimeline: latestPropsRef.current.onTriggerEventPlayTimeline,
          });
        }
      }
    };
    const onSimKeyUp = (e: KeyboardEvent) => {
      sharedPhysicsEngine.setKeyPressed(e.key, false);
    };
    window.addEventListener('keydown', onSimKeyDown);
    window.addEventListener('keyup', onSimKeyUp);

    let rafId = 0;
    let prev = performance.now();
    const stepSim = () => {
      const now = performance.now();
      const dt = Math.max(0.004, Math.min(0.033, (now - prev) / 1000));
      prev = now;
      const p = latestPropsRef.current;

      // Step rigid-body & WASD objects
      if (p.sceneGlobalSettings?.simulationEnabled || (p.motionObjects ?? []).some((o) => o.physics?.enabled)) {
        const objPosMap = sharedPhysicsEngine.stepObjects(dt, p.motionObjects ?? [], p.dynamicsSettings?.floorCollisionY ?? 0);
        objPosMap.forEach((pos, id) => {
          const node = motionNodeMapRef.current.get(id);
          if (node && !(transformRef.current?.dragging && transformRef.current.object === node)) {
            node.position.set(pos[0], pos[1], pos[2]);
          }
        });
      }

      // Step interactive runtime (state transitions / continuous spin / float)
      if (p.editorMode === 'preview') {
        const runtimeUpdates = sharedInteractiveRuntime.step(dt);
        runtimeUpdates.forEach((upd, id) => {
          const node = motionNodeMapRef.current.get(id);
          if (!node) return;
          if (upd.position) node.position.set(...upd.position);
          if (upd.rotation) {
            node.rotation.set(
              THREE.MathUtils.degToRad(upd.rotation[0]),
              THREE.MathUtils.degToRad(upd.rotation[1]),
              THREE.MathUtils.degToRad(upd.rotation[2]),
            );
          }
          if (upd.scale) node.scale.set(...upd.scale);
        });
      }

      requestRenderRef.current();
      rafId = requestAnimationFrame(stepSim);
    };
    rafId = requestAnimationFrame(stepSim);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onSimKeyDown);
      window.removeEventListener('keyup', onSimKeyUp);
    };
  }, [editorMode, sceneGlobalSettings?.simulationEnabled, dynamicsSettings.enabled, motionObjects]);

  // Authoritative TransformControls Attachment (stable: excludes per-frame scrubbed fields & detaches in preview/select)
  useEffect(() => {
    const tControls = transformRef.current;
    if (!tControls || tControls.dragging) return;

    const configure2DAxes = (dimMode?: '2D' | '3D') => {
      if (dimMode === '2D') {
        if (transformMode === 'rotate') {
          tControls.showX = false;
          tControls.showY = false;
          tControls.showZ = true;
        } else {
          tControls.showX = true;
          tControls.showY = true;
          tControls.showZ = false;
        }
      } else {
        tControls.showX = true;
        tControls.showY = true;
        tControls.showZ = true;
      }
    };

    const applyControlsSettings = (modeOverride?: TransformMode) => {
      tControls.setMode(modeOverride ?? transformMode);
      tControls.setSpace(transformSpace === 'local' ? 'local' : 'world');
      tControls.setRotationSnap(snapEnabled ? THREE.MathUtils.degToRad(5) : null);
      tControls.setTranslationSnap(snapEnabled ? 0.05 : null);
      requestRenderRef.current();
    };

    if (silhouetteOn || editorMode === 'preview' || propEditTool === 'select') {
      tControls.detach();
      requestRenderRef.current();
      return;
    }

    if (activeBone && showFlags.rigControls && !characterLocked && characterVisible) {
      const boneObj = rigRef.current?.bones[activeBone];
      if (boneObj) {
        configure2DAxes('3D');
        tControls.attach(boneObj);
        applyControlsSettings();
        return;
      }
    }

    if (selectedMotionObjectId) {
      const mDef = motionObjects.find((m) => m.id === selectedMotionObjectId);
      const mNode = motionNodeMapRef.current.get(selectedMotionObjectId);
      if (mDef && !mDef.locked && mDef.visible && mNode) {
        configure2DAxes(mDef.dimensionMode);
        tControls.attach(mNode);
        applyControlsSettings();
        return;
      }
      tControls.detach();
      requestRenderRef.current();
      return;
    }

    if (selectedMographInOutliner) {
      if (mographConfig.visible && !mographConfig.locked && mographMeshRef.current) {
        configure2DAxes(mographConfig.dimensionMode ?? '3D');
        tControls.attach(mographMeshRef.current);
        applyControlsSettings();
        return;
      }
      tControls.detach();
      requestRenderRef.current();
      return;
    }

    if (selectedCameraInOutliner) {
      const camHelper = cameraHelperGroupRef.current;
      if (camHelper && stageCamera.mode === 'stage' && !stageCamera.lockViewToCamera) {
        camHelper.visible = true;
        configure2DAxes('3D');
        tControls.attach(camHelper);
        applyControlsSettings(transformMode === 'scale' ? 'translate' : transformMode);
        return;
      }
      tControls.detach();
      requestRenderRef.current();
      return;
    }

    tControls.detach();
    requestRenderRef.current();
  }, [
    activeBone,
    selectedMotionObjectId,
    motionStructureKey,
    selectedMographInOutliner,
    mographConfig.visible,
    mographConfig.locked,
    mographConfig.dimensionMode,
    mographGeomKey,
    selectedCameraInOutliner,
    stageCamera.mode,
    stageCamera.lockViewToCamera,
    editorMode,
    propEditTool,
    transformMode,
    transformSpace,
    snapEnabled,
    silhouetteOn,
    showFlags.rigControls,
    showFlags.wireframe,
    visualMode,
    character.id,
    glbLoadedSeq,
    characterLocked,
    characterVisible,
  ]);

  // Sync Scene Staging Pieces
  useEffect(() => {
    const grp = scenePiecesGroupRef.current;
    if (!grp) return;
    grp.clear();
    scenePieces.forEach((piece) => {
      const m = createScenePieceMesh(piece);
      if (piece.id === selectedPieceId) {
        const box = new THREE.BoxHelper(m, 0x00d8f6);
        grp.add(box);
      }
      grp.add(m);
    });
    requestRenderRef.current();
  }, [scenePieces, selectedPieceId]);

  // Onion Skinning Ghosts
  useEffect(() => {
    const grp = onionGroupRef.current;
    if (!grp) return;
    grp.clear();

    if (!onionSkin.enabled || (isPlaying && !onionSkin.whilePlaying)) {
      requestRenderRef.current();
      return;
    }

    const frameEntries: { frame: number; color: string; opacity: number }[] = [];

    if (onionSkin.mode === 'ba') {
      for (let i = 1; i <= onionSkin.beforeFrames; i++) {
        const f = Math.round(currentFrame - i * onionSkin.stepFrames);
        if (f >= 0) {
          const t = i / Math.max(1, onionSkin.beforeFrames);
          const op = THREE.MathUtils.lerp(onionSkin.nearOpacity, onionSkin.farOpacity, t) / 100;
          frameEntries.push({ frame: f, color: onionSkin.beforeColor, opacity: op });
        }
      }
      for (let i = 1; i <= onionSkin.afterFrames; i++) {
        const f = Math.round(currentFrame + i * onionSkin.stepFrames);
        if (f <= totalFrames) {
          const t = i / Math.max(1, onionSkin.afterFrames);
          const op = THREE.MathUtils.lerp(onionSkin.nearOpacity, onionSkin.farOpacity, t) / 100;
          frameEntries.push({ frame: f, color: onionSkin.afterColor, opacity: op });
        }
      }
    } else if (onionSkin.mode === 'step') {
      const step = Math.max(2, onionSkin.stepFrames * 3);
      for (let f = 0; f <= totalFrames; f += step) {
        if (Math.abs(f - currentFrame) > 1) {
          frameEntries.push({
            frame: f,
            color: f < currentFrame ? onionSkin.beforeColor : onionSkin.afterColor,
            opacity: onionSkin.nearOpacity / 100,
          });
        }
      }
    } else {
      const keyFrames = Array.from(
        new Set([
          ...evalParams.keyframes.map((k) => k.frame),
          ...onionSkin.markedKeyPoses,
          ...onionSkin.pinnedFrames,
        ]),
      ).slice(0, 8);
      keyFrames.forEach((f) => {
        if (Math.abs(f - currentFrame) > 0) {
          frameEntries.push({
            frame: f,
            color: onionSkin.keyColor,
            opacity: onionSkin.nearOpacity / 100,
          });
        }
      });
    }

    // Ensure enough pooled ghost rigs
    while (ghostPoolRef.current.length < frameEntries.length) {
      ghostPoolRef.current.push(createRiggedMannequin(character));
    }

    frameEntries.forEach((entry, idx) => {
      const ghost = ghostPoolRef.current[idx];
      const ghostPose = evaluateFullPoseAtFrame({
        ...evalParams,
        frame: entry.frame,
        manualPoseOverride: null,
      });
      applyPoseToRig(ghost, ghostPose, false);
      ghost.boneVisualLines.visible = !onionSkin.showMesh;
      (Object.keys(ghost.controlGroups) as (BoneName | 'Root')[]).forEach((k) => {
        if (ghost.controlGroups[k]) ghost.controlGroups[k]!.visible = false;
      });

      const ghostMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(entry.color),
        transparent: true,
        opacity: entry.opacity,
        wireframe: onionSkin.look === 'dither',
        depthTest: !onionSkin.xray,
        depthWrite: false,
      });

      [...ghost.bodyMeshes, ...ghost.jointMeshes].forEach((m) => {
        m.visible = onionSkin.showMesh;
        m.castShadow = false;
        m.receiveShadow = false;
        const old = m.material as THREE.Material;
        m.material = ghostMat;
        if (old && old !== ghostMat) old.dispose();
        m.renderOrder = onionSkin.bodyInFront ? -2 : 5;
      });

      grp.add(ghost.root);
    });

    requestRenderRef.current();
  }, [onionSkin, currentFrame, totalFrames, isPlaying, character, evalParams]);

  // Motion Trails Renderer + Direct 3D Trail Arc Handles
  useEffect(() => {
    const grp = trailsGroupRef.current;
    if (!grp) return;
    grp.clear();
    trailArcHandlesRef.current = [];

    if (!trails.enabled) {
      requestRenderRef.current();
      return;
    }

    const targetBones: BoneName[] =
      trails.pinnedBones.length > 0
        ? trails.pinnedBones
        : activeBone
          ? [activeBone]
          : ['LeftHand', 'RightHand'];

    const tempRig = createRiggedMannequin(character);
    const startF = Math.max(0, Math.round(currentFrame - trails.spreadBefore));
    const endF = Math.min(totalFrames, Math.round(currentFrame + trails.spreadAfter));
    const handleGeo = new THREE.SphereGeometry(0.024, 12, 12);

    targetBones.forEach((bone, bIdx) => {
      const pts: THREE.Vector3[] = [];
      const stretchPts: THREE.Vector3[] = [];

      for (let f = 0; f <= totalFrames; f += 2) {
        const p = evaluateFullPoseAtFrame({ ...evalParams, frame: f, manualPoseOverride: null });
        applyPoseToRig(tempRig, p, false);
        const wp = new THREE.Vector3();
        tempRig.bones[bone].getWorldPosition(wp);
        pts.push(wp);
        if (f >= startF && f <= endF) stretchPts.push(wp.clone());
      }

      if (pts.length > 1) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({
          color: bIdx % 2 === 0 ? 0x00d8f6 : 0xf59e0b,
          transparent: true,
          opacity: 0.72,
        });
        grp.add(new THREE.Line(lineGeo, lineMat));
      }

      if (stretchPts.length > 1) {
        const sGeo = new THREE.BufferGeometry().setFromPoints(stretchPts);
        const sMat = new THREE.LineBasicMaterial({ color: 0xf97316, linewidth: 2 });
        grp.add(new THREE.Line(sGeo, sMat));

        // 3 draggable Bezier/Arc control handles on the active trail
        const sampleIndices = [0, Math.floor(stretchPts.length / 2), stretchPts.length - 1];
        sampleIndices.forEach((sIdx, hIdx) => {
          const pt = stretchPts[sIdx];
          if (!pt) return;
          const hMat = new THREE.MeshBasicMaterial({
            color: hIdx === 1 ? 0x22d3ee : 0xf97316,
            depthTest: false,
          });
          const handle = new THREE.Mesh(handleGeo, hMat);
          handle.position.copy(pt);
          handle.renderOrder = 25;
          handle.userData.trailArcHandleBone = bone;
          grp.add(handle);
          trailArcHandlesRef.current.push(handle);
        });
      }
    });

    tempRig.dispose();
    requestRenderRef.current();
  }, [trails, currentFrame, totalFrames, activeBone, character, evalParams]);

  const setCameraPreset = (preset: CameraPreset) => {
    const cam = cameraRef.current;
    const orbit = orbitRef.current;
    if (!cam || !orbit) return;

    const presets: Record<CameraPreset, [number, number, number]> = {
      perspective: [1.85, 1.45, 2.55],
      front: [0, 0.95, 3.2],
      back: [0, 0.95, -3.2],
      left: [-3.2, 0.95, 0],
      right: [3.2, 0.95, 0],
      top: [0, 4.2, 0.01],
      bottom: [0, -3.0, 0.01],
    };
    cam.position.set(...presets[preset]);
    orbit.target.set(0, 0.9, 0);
    orbit.update();
    requestRenderRef.current();
  };

  useImperativeHandle(ref, () => ({
    focusCharacter: () => setCameraPreset('perspective'),
    setCameraPreset,
    getCanvasElement: () => rendererRef.current?.domElement ?? null,
    captureScreenshot: () => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const cam = cameraRef.current;
      if (!renderer || !scene || !cam) return null;
      renderer.render(scene, cam);
      return renderer.domElement.toDataURL('image/png');
    },
    exportGLB: async (filename, options) => {
      const rig = rigRef.current;
      if (!rig) return null;
      const lp = latestPropsRef.current;
      const rootMotionNodes: THREE.Object3D[] = Array.from(motionNodeMapRef.current.values()).filter(
        (n) => n.parent === motionObjectsGroupRef.current && n.visible,
      );
      if (mographMeshRef.current && mographMeshRef.current.visible) {
        rootMotionNodes.push(mographMeshRef.current);
      }
      const animations = options?.clip
        ? [
            (() => {
              const built = buildAnimationClipForRig(
                options.clip,
                options.fps ?? lp.fps ?? 30,
                rig.hipsRestY,
                { inPlace: options.inPlace },
              );
              const motionTracks = buildMotionObjectAnimationTracks(
                lp.motionObjects ?? [],
                lp.keyframes ?? [],
                options.clip.durationFrames,
                options.fps ?? lp.fps ?? 30,
              );
              return motionTracks.length > 0
                ? new THREE.AnimationClip(built.name, built.duration, [
                    ...built.tracks,
                    ...motionTracks,
                  ])
                : built;
            })(),
          ]
        : [];
      const char = lp.character;
      const exportScaleMultiplier = computeExportUnitScale({
        units: options?.units ?? 'Blender',
        preserveOriginalScale: options?.preserveOriginalScale,
        originalHeightMeters: options?.originalHeightMeters ?? char.originalHeightMeters,
        normalizedHeightMeters: char.heightMeters || 1.78,
      });
      return exportGlbWithVerification({
        rig,
        filename,
        animations,
        exportScaleMultiplier,
        skipDownload: options?.skipDownload,
        extraExportNodes: rootMotionNodes,
      });
    },
    exportPackageZip: async ({
      mode,
      modelName,
      clip,
      fps: expFps,
      skeleton,
      inPlace,
      units,
      preserveOriginalScale,
      originalHeightMeters,
      snapshot,
    }) => {
      const rig = rigRef.current;
      if (!rig) return null;
      const lp = latestPropsRef.current;
      const rootMotionNodes: THREE.Object3D[] = Array.from(motionNodeMapRef.current.values()).filter(
        (n) => n.parent === motionObjectsGroupRef.current && n.visible,
      );
      if (mographMeshRef.current && mographMeshRef.current.visible) {
        rootMotionNodes.push(mographMeshRef.current);
      }
      const animations = clip
        ? [
            (() => {
              const built = buildAnimationClipForRig(clip, expFps, rig.hipsRestY, { inPlace });
              const motionTracks = buildMotionObjectAnimationTracks(
                lp.motionObjects ?? [],
                lp.keyframes ?? [],
                clip.durationFrames,
                expFps,
              );
              return motionTracks.length > 0
                ? new THREE.AnimationClip(built.name, built.duration, [
                    ...built.tracks,
                    ...motionTracks,
                  ])
                : built;
            })(),
          ]
        : [];
      const char = lp.character;
      const exportScaleMultiplier = computeExportUnitScale({
        units: units ?? 'Blender',
        preserveOriginalScale,
        originalHeightMeters: originalHeightMeters ?? char.originalHeightMeters,
        normalizedHeightMeters: char.heightMeters || 1.78,
      });
      return exportStudioPackageZip({
        rig,
        modelName,
        animations,
        fps: expFps,
        skeletonConvention: skeleton,
        includeBinaryGlb: mode === 'complete',
        projectSnapshot: snapshot,
        exportScaleMultiplier,
        extraExportNodes: rootMotionNodes,
      });
    },
    exportAlex3dZip: async (snapshot, clip) => {
      const rig = rigRef.current;
      if (!rig) return;
      const lp = latestPropsRef.current;
      const rootMotionNodes: THREE.Object3D[] = Array.from(motionNodeMapRef.current.values()).filter(
        (n) => n.parent === motionObjectsGroupRef.current && n.visible,
      );
      if (mographMeshRef.current && mographMeshRef.current.visible) {
        rootMotionNodes.push(mographMeshRef.current);
      }
      const animations = clip
        ? [
            (() => {
              const built = buildAnimationClipForRig(clip, snapshot.fps, rig.hipsRestY);
              const motionTracks = buildMotionObjectAnimationTracks(
                lp.motionObjects ?? [],
                lp.keyframes ?? [],
                clip.durationFrames,
                snapshot.fps,
              );
              return motionTracks.length > 0
                ? new THREE.AnimationClip(built.name, built.duration, [
                    ...built.tracks,
                    ...motionTracks,
                  ])
                : built;
            })(),
          ]
        : [];
      await exportAlex3dProjectZip({
        rig,
        snapshot,
        animations,
        extraExportNodes: rootMotionNodes,
      });
    },
    applyHdrEnvironment: async (file: File) => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      if (!renderer || !scene) return;
      const buf = await file.arrayBuffer();
      const loaded = await loadHdrEnvironmentTexture(renderer, buf);
      hdrEnvRef.current?.dispose();
      hdrEnvRef.current = loaded;
      scene.environment = loaded.texture;
      requestRenderRef.current();
    },
    resetHdrEnvironment: () => {
      const scene = sceneRef.current;
      if (!scene) return;
      hdrEnvRef.current?.dispose();
      hdrEnvRef.current = null;
      scene.environment = defaultEnvTexRef.current;
      requestRenderRef.current();
    },
    runDeformationValidation: () => {
      const rig = rigRef.current;
      if (!rig) return null;
      const res = runRigDeformationSuite(rig, latestPropsRef.current.pose);
      requestRenderRef.current();
      return res;
    },
  }));

  const boneChain = getBoneBreadcrumb(activeBone);

  return (
    <div
      style={{
        backgroundColor: sceneGlobalSettings?.bgColor ?? '#262626',
      }}
      className="relative w-full h-full overflow-hidden z-0"
    >
      {/* Three.js Canvas Mount */}
      <div ref={containerRef} className="relative z-[1] w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#1c1c1e] text-text-secondary p-6 text-center">
          <p className="text-sm font-semibold text-accent-primary">WebGL Viewport Unavailable</p>
          <p className="text-xs text-text-muted mt-1 max-w-md">
            Your browser context could not initialize WebGL2. All timeline, rigging, and library controls remain active.
          </p>
        </div>
      )}

      {/* Top-Left Selected Bone / Motion Object Indicator Badge (hidden in Preview mode) */}
      {editorMode !== 'preview' && (
        <div
          style={{ top: `${hudInsets.top}px`, left: `${hudInsets.left}px` }}
          className="pointer-events-none absolute z-10 flex items-center gap-2 text-xs font-mono transition-all duration-200 ease-out"
        >
        {activeBone ? (
          <button
            type="button"
            data-testid="viewport-clear-selection"
            onClick={() => onSelectBone(null, false)}
            title={`Osso selecionado: ${boneChain.map((b) => BONE_LABELS[b]).join(' > ')} (clique para limpar)`}
            className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0d131a]/90 border border-white/[0.08] text-[11px] text-[#e2e8f0] hover:border-[#34d399]/40 transition-colors shadow-md"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                activeHasKeyOnFrame ? 'bg-[#34d399] shadow-[0_0_6px_#34d399]' : 'bg-[#6ee7b7]'
              }`}
            />
            <span className="font-semibold text-white">{BONE_LABELS[activeBone]}</span>
            <span className="text-[#64748b] font-sans">selecionado</span>
          </button>
        ) : selectedMotionObjectId ? (
          (() => {
            const selObj = motionObjects.find((m) => m.id === selectedMotionObjectId);
            if (!selObj) return null;
            return (
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="viewport-clear-selection"
                  onClick={() => onSelectMotionObject?.(null)}
                  title={`Objeto selecionado: ${selObj.name} (${selObj.dimensionMode}) · clique para limpar`}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0d131a]/90 border border-cyan-400/35 text-[11px] text-[#e2e8f0] hover:border-cyan-400/60 transition-colors shadow-md"
                >
                  <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
                  <span className="font-semibold text-white">{selObj.name}</span>
                  <span className="text-cyan-300 font-sans text-[10px]">{selObj.dimensionMode}</span>
                </button>
                {selObj.type === 'text3d' && (
                  <button
                    type="button"
                    data-testid="viewport-edit-text-btn"
                    onClick={() => setInlineTextEditId(selObj.id)}
                    title="Editar texto diretamente no viewport (ou duplo clique no texto)"
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#2563eb]/90 hover:bg-[#3b82f6] border border-[#60a5fa]/50 text-[11px] font-semibold text-white transition-colors shadow-md"
                  >
                    <Type className="w-3 h-3" />
                    <span>Editar texto</span>
                  </button>
                )}
              </div>
            );
          })()
        ) : selectedMographInOutliner ? (
          <button
            type="button"
            data-testid="viewport-clear-selection"
            onClick={() => onClearSceneSelection?.()}
            title={`${mographConfig.name} selecionado · clique para limpar`}
            className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0d131a]/90 border border-purple-400/40 text-[11px] text-[#e2e8f0] hover:border-purple-400/70 transition-colors shadow-md"
          >
            <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-purple-400 shadow-[0_0_6px_#c084fc]" />
            <span className="font-semibold text-white">{mographConfig.name}</span>
            <span className="text-purple-300 font-sans text-[10px]">
              {mographConfig.dimensionMode ?? '3D'}
            </span>
          </button>
        ) : selectedCameraInOutliner ? (
          <button
            type="button"
            data-testid="viewport-clear-selection"
            onClick={() => onClearSceneSelection?.()}
            title={`${stageCamera.name ?? 'Main Camera'} selecionada · clique para limpar`}
            className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0d131a]/90 border border-sky-400/40 text-[11px] text-[#e2e8f0] hover:border-sky-400/70 transition-colors shadow-md"
          >
            <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-sky-400 shadow-[0_0_6px_#38bdf8]" />
            <span className="font-semibold text-white">{stageCamera.name ?? 'Main Camera'}</span>
            <span className="text-sky-300 font-sans text-[10px]">
              {stageCamera.ortho ? '2D' : '3D'}
            </span>
          </button>
        ) : (
          <span className="px-2 py-0.5 rounded bg-[#1c1c1e]/80 border border-white/[0.06] text-[10px] text-[#8e8e93]">
            {Math.round(currentFrame)}f
          </span>
        )}
        </div>
      )}

      {/* Direct Viewport Text Inline Editor (CAMADA EDITAR TEXTO DA VIEWPORT) */}
      {(() => {
        const inlineObj = inlineTextEditId
          ? motionObjects.find((m) => m.id === inlineTextEditId && m.type === 'text3d') ?? null
          : null;
        if (!inlineObj) return null;
        return (
          <div
            data-testid="viewport-inline-text-editor"
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-16 left-1/2 -translate-x-1/2 z-30 w-[340px] max-w-[92%] rounded-xl bg-[#0c1118]/95 backdrop-blur-md border border-white/[0.14] shadow-2xl p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Type className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span className="text-[12px] font-bold text-white truncate">
                  {inlineObj.name}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {inlineObj.locked && (
                  <button
                    type="button"
                    onClick={() => onUpdateMotionObject?.(inlineObj.id, { locked: false })}
                    className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/30"
                  >
                    Destravar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMotionObject?.(inlineObj.id, {
                      dimensionMode: inlineObj.dimensionMode === '2D' ? '3D' : '2D',
                    })
                  }
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                    inlineObj.dimensionMode === '3D'
                      ? 'bg-[#2563eb]/30 border-[#3b82f6]/60 text-[#60a5fa]'
                      : 'bg-white/[0.06] border-white/[0.1] text-[#94a3b8]'
                  }`}
                >
                  {inlineObj.dimensionMode}
                </button>
                <button
                  type="button"
                  onClick={() => setInlineTextEditId(null)}
                  title="Concluir edição (Esc)"
                  className="p-1 rounded hover:bg-white/[0.08] text-[#94a3b8] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[9px] font-semibold tracking-[0.1em] uppercase text-[#94a3b8]">
                TEXTO NO VIEWPORT
              </label>
              <textarea
                autoFocus
                rows={3}
                value={inlineObj.text}
                placeholder="Digite o texto 3D/2D..."
                onChange={(e) =>
                  onUpdateMotionObject?.(inlineObj.id, { text: e.target.value })
                }
                onKeyDown={(e) => {
                  if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
                    e.preventDefault();
                    setInlineTextEditId(null);
                  }
                }}
                className="w-full px-2.5 py-2 rounded-lg bg-[#070a0f] border border-white/[0.12] text-[13px] font-medium text-white resize-y focus:outline-none focus:border-[#3b82f6] leading-snug"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-0.5">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className="text-[10px] text-[#94a3b8] shrink-0">Extrusão</span>
                <input
                  type="range"
                  min={0.02}
                  max={0.45}
                  step={0.01}
                  value={inlineObj.textDepth}
                  onChange={(e) =>
                    onUpdateMotionObject?.(inlineObj.id, { textDepth: Number(e.target.value) })
                  }
                  className="studio-slider flex-1"
                />
                <span className="text-[10px] font-mono text-[#cbd5e1] w-9 text-right">
                  {inlineObj.textDepth.toFixed(2)}m
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInlineTextEditId(null)}
                className="px-2.5 py-1 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] text-[11px] font-semibold text-white flex items-center gap-1 shrink-0"
              >
                <Check className="w-3 h-3" />
                <span>Concluir</span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* Bottom-Right Discreet 3D Axis Orientation Gizmo + Timeline Collapse Toggle */}
      {editorMode !== 'preview' && (
        <div className="absolute bottom-4 right-4 z-10 flex flex-col items-end gap-2 transition-all duration-200 ease-out">
          <div className="relative w-14 h-12">
            <button
              type="button"
              title="Vista Y (Topo)"
              onClick={() => setCameraPreset('top')}
              className="absolute top-0 left-5 w-4 h-4 rounded-full bg-[#4ade80] text-[9px] font-bold text-[#052e16] flex items-center justify-center hover:scale-110 transition-transform shadow-sm"
            >
              Y
            </button>
            <button
              type="button"
              title="Vista X (Direita/Esquerda)"
              onClick={() => setCameraPreset('right')}
              className="absolute top-3.5 right-0 w-4 h-4 rounded-full bg-[#f87171] text-[9px] font-bold text-[#2b0909] flex items-center justify-center hover:scale-110 transition-transform shadow-sm"
            >
              X
            </button>
            <button
              type="button"
              title="Vista Z (Frontal)"
              onClick={() => setCameraPreset('front')}
              className="absolute bottom-0 left-1.5 w-4 h-4 rounded-full bg-[#38bdf8] text-[9px] font-bold text-[#082f49] flex items-center justify-center hover:scale-110 transition-transform shadow-sm"
            >
              Z
            </button>
          </div>
          <div className="flex items-center gap-1">
            {onToggleTimelineExpanded && (
              <button
                type="button"
                data-testid="viewport-toggle-timeline"
                title={timelineExpanded ? 'Recolher Timeline' : 'Abrir Timeline'}
                onClick={onToggleTimelineExpanded}
                className="px-2 py-0.5 rounded bg-[#1c1c1e]/85 border border-white/[0.08] text-[9px] font-medium text-[#a1a1aa] hover:text-white flex items-center gap-1 transition-colors"
              >
                <Film className="w-2.5 h-2.5" />
                <span>{timelineExpanded ? 'Ocultar' : 'Timeline'}</span>
              </button>
            )}
            <button
              type="button"
              title="Alternar Perspectiva / Ortográfica"
              onClick={() => setCameraPreset(stageCamera.ortho ? 'perspective' : 'front')}
              className="px-2 py-0.5 rounded bg-[#1c1c1e]/85 border border-white/[0.08] text-[9px] font-mono text-[#8e8e93] hover:text-[#6ee7b7] transition-colors"
            >
              {stageCamera.ortho ? 'ORTHO' : 'PERSP'}
            </button>
          </div>
        </div>
      )}

      {/* Camera Composition Guides Overlay (when in Shot mode) */}
      {stageCamera.mode === 'shot' && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div className="relative w-[78%] aspect-video border border-cyan-400/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]">
            {stageCamera.guides.thirds && (
              <>
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/20" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/20" />
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/20" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/20" />
              </>
            )}
            {stageCamera.guides.centre && (
              <>
                <div className="absolute inset-y-0 left-1/2 w-px bg-cyan-400/35" />
                <div className="absolute inset-x-0 top-1/2 h-px bg-cyan-400/35" />
              </>
            )}
            {stageCamera.guides.safeAreas && (
              <div className="absolute inset-[8%] border border-amber-400/40" />
            )}
            <span className="absolute bottom-1.5 left-2 text-[10px] font-mono text-cyan-300 bg-black/60 px-1.5 py-0.5 rounded">
              SHOT CAM · {stageCamera.focalLength}mm · {stageCamera.aspectRatio}
            </span>
          </div>
        </div>
      )}

      {/* Shot PIP Window */}
      {stageCamera.showShotWindow && stageCamera.mode === 'stage' && (
        <div
          title={t('honest.shotPip.cardTooltip')}
          aria-label={getHonestLabel('honest.shotPip.cardTooltip')}
          className="absolute bottom-4 right-4 z-20 w-48 aspect-video rounded border border-amber-500/45 bg-[#0d1015] overflow-hidden shadow-xl flex flex-col"
        >
          <div className="px-2 py-0.5 bg-black/70 text-[10px] font-mono text-cyan-300 flex items-center justify-between gap-1">
            <span>SHOT CAM</span>
            <span className="px-1 py-0.2 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[8px] font-sans">
              {getHonestLabel('badge.experimental')}
            </span>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center px-2 text-center text-[10px] text-slate-400 leading-snug">
            <span>{getHonestLabel('honest.shotPip.cardNote')}</span>
            <span className="text-[9px] text-slate-500 font-mono">
              {stageCamera.focalLength}mm · {stageCamera.resolution[0]}×{stageCamera.resolution[1]}
            </span>
          </div>
        </div>
      )}

      {/* Quad View Labels */}
      {glbLoadingName && (
        <div
          style={{ top: `${hudInsets.top + 38}px`, left: `${hudInsets.left}px` }}
          className="pointer-events-none absolute z-20 px-3 py-1 rounded-full studio-glass text-[10px] font-mono text-[#00D2FF] transition-all duration-200 ease-out"
        >
          Loading 3D mesh: {glbLoadingName}…
        </div>
      )}

      {quadView && (
        <div className="pointer-events-none absolute inset-0 z-10">
          <div className="absolute inset-y-0 left-1/2 w-px bg-[#00D2FF]/30" />
          <div className="absolute inset-x-0 top-1/2 h-px bg-[#00D2FF]/30" />
          <span
            style={{ top: `${hudInsets.top + 36}px`, left: `${hudInsets.left}px` }}
            className="absolute text-[10px] font-mono text-slate-300 studio-glass px-2 py-0.5 rounded-full"
          >
            TOP ORTHO
          </span>
          <span
            style={{ top: `${hudInsets.top + 36}px` }}
            className="absolute left-[52%] text-[10px] font-mono text-slate-300 studio-glass px-2 py-0.5 rounded-full"
          >
            PERSP
          </span>
          <span
            style={{ left: `${hudInsets.left}px` }}
            className="absolute top-[52%] text-[10px] font-mono text-slate-300 studio-glass px-2 py-0.5 rounded-full"
          >
            FRONT ORTHO
          </span>
          <span className="absolute top-[52%] left-[52%] text-[10px] font-mono text-slate-300 studio-glass px-2 py-0.5 rounded-full">
            RIGHT ORTHO
          </span>
        </div>
      )}

      {/* Rigging: The Dots Interactive Overlay */}
      {isRiggingModalActive && rigStage === 'dots' && (
        <div
          className="absolute inset-0 z-20 bg-black/20"
          onPointerMove={(e) => {
            if (!draggingDotId) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const x = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
            const y = Math.max(5, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100));
            onMoveRigDot(draggingDotId, Math.round(x * 10) / 10, Math.round(y * 10) / 10);
          }}
          onPointerUp={() => setDraggingDotId(null)}
        >
          <div
            style={{ top: `${hudInsets.top}px` }}
            className="absolute left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full studio-glass border border-amber-500/40 text-xs text-amber-200 pointer-events-none"
          >
            Drag orange markers onto Chin, Shoulders, Wrists, Groin &amp; Ankles — white dots auto-align
          </div>
          {rigDots.map((dot) => (
            <div
              key={dot.id}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingDotId(dot.id);
              }}
              style={{ left: `${dot.x}%`, top: `${dot.y}%`, borderColor: dot.color }}
              title={`${dot.label} (${dot.autoPlaced ? 'Auto' : 'Manual'})`}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 bg-[#0d0f12]/80 cursor-grab active:cursor-grabbing hover:scale-125 transition-transform flex items-center justify-center group"
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: dot.color }}
              />
              <span className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 whitespace-nowrap px-1.5 py-0.5 rounded bg-black/80 text-[10px] text-slate-200 opacity-0 group-hover:opacity-100">
                {dot.label}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Onion Skin Ghost Frame Teleport Bar (quick jump pills when enabled) */}
      {onionSkin.enabled && onionSkin.teleportToGhost && (
        <div
          style={{ bottom: `${hudInsets.bottom + 24}px`, left: `${hudInsets.left}px` }}
          className="absolute z-10 flex items-center gap-1 studio-glass rounded-full px-2.5 py-1 text-[10px] font-mono transition-all duration-200 ease-out"
        >
          <span className="text-slate-400 mr-1">Ghosts:</span>
          {Array.from({ length: onionSkin.beforeFrames }, (_, i) => Math.round(currentFrame - (onionSkin.beforeFrames - i) * onionSkin.stepFrames))
            .filter((f) => f >= 0)
            .map((f) => (
              <button
                key={`b-${f}`}
                onClick={() => onJumpToFrame(f)}
                className="px-2 py-0.5 rounded-full bg-[#00D2FF]/20 text-[#00D2FF] hover:bg-[#00D2FF]/35 transition-colors"
              >
                {f}
              </button>
            ))}
          <span className="px-2 py-0.5 rounded-full bg-white/15 text-white">{Math.round(currentFrame)}</span>
          {Array.from({ length: onionSkin.afterFrames }, (_, i) => Math.round(currentFrame + (i + 1) * onionSkin.stepFrames))
            .filter((f) => f <= totalFrames)
            .map((f) => (
              <button
                key={`a-${f}`}
                onClick={() => onJumpToFrame(f)}
                className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 hover:bg-amber-500/40 transition-colors"
              >
                {f}
              </button>
            ))}
        </div>
      )}

      {/* Minimalist Bottom-Left Hint (hidden in Preview mode) */}
      {editorMode !== 'preview' && (look.weightHeatmap || trails.enabled) && (
        <div
          style={{ bottom: `${hudInsets.bottom}px`, left: `${hudInsets.left}px` }}
          className="pointer-events-none absolute z-10 flex items-center gap-2 text-[10px] tracking-[0.06em] uppercase text-[#6e6e73] font-mono transition-all duration-200 ease-out"
        >
          <div className="min-w-0 truncate">
            {`${look.weightHeatmap ? 'Pesos' : ''}${look.weightHeatmap && trails.enabled ? ' · ' : ''}${trails.enabled ? 'Rastro' : ''}`}
          </div>
        </div>
      )}

      {/* Radial Pie Menu (Tab or Right-Click tap) */}
      {pieMenuPos && (
        <div
          onClick={() => setPieMenuPos(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setPieMenuPos(null);
          }}
          className="fixed inset-0 z-50"
        >
          <div
            style={{
              left: `${Math.max(155, Math.min(window.innerWidth - 155, pieMenuPos.x))}px`,
              top: `${Math.max(155, Math.min(window.innerHeight - 155, pieMenuPos.y))}px`,
            }}
            onClick={(e) => e.stopPropagation()}
            className="fixed -translate-x-1/2 -translate-y-1/2 w-[290px] h-[290px] pointer-events-none"
          >
            {/* Outer guide circle */}
            <div className="absolute inset-8 rounded-full border border-cyan-500/35 bg-[#0f131a]/85 pointer-events-auto shadow-2xl" />
            <button
              onClick={() => setPieMenuPos(null)}
              className="pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full bg-[#151c26] border border-cyan-400/60 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/20 flex flex-col items-center justify-center shadow-lg"
            >
              <span>POSE</span>
              <span className="text-[8px] text-slate-400 font-mono">ESC</span>
            </button>
            {(
              [
                { id: 'reset-tpose', label: 'Reset T-Pose', angle: -90, accent: 'border-cyan-300 text-white' },
                { id: 'toggle-onion', label: onionSkin.enabled ? 'Onion: ON' : 'Onion Skin', angle: -30, accent: 'border-red-400/60 text-red-200' },
                { id: 'toggle-trails', label: trails.enabled ? 'Trails: ON' : 'Trails', angle: 30, accent: 'border-sky-400/60 text-sky-200' },
                { id: 'smart-blend', label: 'Smart Blend', angle: 90, accent: 'border-emerald-400/60 text-emerald-200' },
                { id: 'mirror-pose', label: 'Mirror Pose', angle: 150, accent: 'border-amber-400/60 text-amber-200' },
                { id: 'toggle-footlock', label: 'Foot Lock', angle: 210, accent: 'border-cyan-400/60 text-cyan-200' },
              ] as const
            ).map((item) => {
              const rad = (item.angle * Math.PI) / 180;
              const r = 112;
              const cx = 145 + Math.cos(rad) * r;
              const cy = 145 + Math.sin(rad) * r;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onRunPieAction?.(item.id);
                    setPieMenuPos(null);
                  }}
                  style={{ left: `${cx}px`, top: `${cy}px` }}
                  className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-sm bg-[#141922] hover:bg-[#1e2836] border text-[10px] font-semibold whitespace-nowrap shadow-lg transition-transform hover:scale-105 ${item.accent}`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Scene 2D Top-Down Map Overlay */}
      {mapOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] bg-[var(--bg-canvas)] text-[var(--foreground)] flex flex-col"
            onWheel={(e) => {
              e.preventDefault();
              setMapZoom((z) => Math.max(10, Math.min(80, z - e.deltaY * 0.03)));
            }}
          onPointerMove={(e) => {
            if (!dragMapState) return;
            const dx = e.clientX - dragMapState.startX;
            const dy = e.clientY - dragMapState.startY;
            if (dragMapState.mode === 'pan' && dragMapState.origPan) {
              setMapPan([dragMapState.origPan[0] + dx, dragMapState.origPan[1] + dy]);
            } else if (dragMapState.mode === 'move' && dragMapState.id && dragMapState.origPos) {
              onMoveScenePiece(dragMapState.id, [
                Math.round((dragMapState.origPos[0] + dx / mapZoom) * 100) / 100,
                dragMapState.origPos[1],
                Math.round((dragMapState.origPos[2] + dy / mapZoom) * 100) / 100,
              ]);
            }
          }}
          onPointerUp={() => setDragMapState(null)}
        >
          <div className="h-9 px-3 bg-[#151920] border-b border-[#262b34] flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-cyan-300">Scene Map (Top-Down)</span>
              <span className="text-slate-400 font-mono">1m grid · {Math.round(mapZoom)}px/m</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setMapZoom((z) => Math.max(12, z - 6))}
                className="px-2 py-0.5 rounded bg-[#1f242e] hover:bg-[#2a313e] text-slate-200"
              >
                −
              </button>
              <button
                onClick={() => setMapZoom((z) => Math.min(72, z + 6))}
                className="px-2 py-0.5 rounded bg-[#1f242e] hover:bg-[#2a313e] text-slate-200"
              >
                +
              </button>
              <button
                onClick={() => {
                  setMapZoom(28);
                  setMapPan([0, 0]);
                }}
                className="px-2 py-0.5 rounded bg-[#1f242e] hover:bg-[#2a313e] text-slate-200"
              >
                Fit all
              </button>
              <button
                type="button"
                data-testid="scene-map-close"
                onClick={onCloseMap}
                className="px-2.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 hover:bg-cyan-500/30"
              >
                Back to the view
              </button>
            </div>
          </div>

          <div
            className="relative flex-1 overflow-hidden cursor-grab active:cursor-grabbing"
            style={{
              backgroundImage: `linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)`,
              backgroundSize: `${mapZoom}px ${mapZoom}px`,
              backgroundPosition: `calc(50% + ${mapPan[0]}px) calc(50% + ${mapPan[1]}px)`,
            }}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) {
                setDragMapState({
                  mode: 'pan',
                  startX: e.clientX,
                  startY: e.clientY,
                  origPan: mapPan,
                });
              }
            }}
          >
            {/* Character marker at origin */}
            <div
              style={{
                left: `calc(50% + ${mapPan[0]}px)`,
                top: `calc(50% + ${mapPan[1]}px)`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
            >
              <div className="w-5 h-5 rounded-full bg-amber-400/30 border-2 border-amber-400 flex items-center justify-center">
                <div className="w-0 h-0 border-l-4 border-r-4 border-b-8 border-l-transparent border-r-transparent border-b-amber-300 -mt-2" />
              </div>
              <span className="text-[10px] font-mono text-status-warning-text mt-0.5">{character.name}</span>
            </div>

            {/* Scene Pieces */}
            {scenePieces
              .filter((p) => p.visible)
              .map((piece) => (
                <div
                  key={piece.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (piece.locked) return;
                    onSelectScenePiece(piece.id);
                    setDragMapState({
                      mode: 'move',
                      id: piece.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origPos: piece.position,
                    });
                  }}
                  style={{
                    left: `calc(50% + ${mapPan[0] + piece.position[0] * mapZoom}px)`,
                    top: `calc(50% + ${mapPan[1] + piece.position[2] * mapZoom}px)`,
                    transform: `translate(-50%, -50%) rotate(${piece.rotationY}deg)`,
                    width: `${Math.max(24, (piece.width ?? 1.4) * piece.scale * mapZoom)}px`,
                    height: `${Math.max(20, (piece.depth ?? 1.0) * piece.scale * mapZoom)}px`,
                  }}
                  className={`absolute border flex items-center justify-center text-[10px] font-mono transition-colors ${
                    piece.id === selectedPieceId
                      ? 'border-accent-primary bg-accent-primary-muted text-accent-primary-text'
                      : 'border-border-strong bg-surface-control text-text-primary'
                  } ${piece.locked ? 'opacity-50 cursor-not-allowed' : 'cursor-move'}`}
                >
                  {piece.name}
                </div>
              ))}
          </div>
        </div>,
        document.body,
      )}
      {mapOpen && <EscapeListener onCloseMap={onCloseMap} />}
    </div>
  );
});

function EscapeListener({ onCloseMap }: { onCloseMap: () => void }) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMap();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCloseMap]);
  return null;
}

Viewport3D.displayName = 'Viewport3D';
