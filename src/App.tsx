import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Box, Film, Layers, X } from 'lucide-react';
import { LeftColumn } from './components/LeftColumn';
import {
  BoneMappingReviewModal,
  ExportReportModal,
  MaterialsModal,
  NewAnimationModal,
  PreferencesModal,
  ShortcutsModal,
} from './components/Modals';
import { CodeExportModal } from './components/CodeExportModal';
import { RightColumn } from './components/RightColumn';
import { TimelineDock } from './components/TimelineDock';
import { TopBar } from './components/TopBar';
import { Viewport3D, Viewport3DHandle } from './components/Viewport3D';
import { I18nProvider } from './i18n/I18nContext';
import { translate } from './i18n/translations';
import {
  ALL_BONES,
  ANIMATION_CLIPS,
  BONE_MIRROR_MAP,
  DEFAULT_ANIMATION_SETS,
  DEFAULT_CHARACTERS,
  DEFAULT_LOOK_SETTINGS,
  DEFAULT_PREFERENCES,
  DEFAULT_PROPS,
  DEFAULT_RIG_DOTS,
  DEFAULT_RIG_SETTINGS,
  DEFAULT_STAGE_CAMERA,
  DEFAULT_TRACKS,
  DEFAULT_WORKSPACE_LAYOUTS,
  INITIAL_KEYFRAMES,
  INITIAL_LAYERS,
  INITIAL_STRIPS,
  POSE_PRESETS,
  createDefaultMask,
  createNeutralPose,
  mergePose,
} from './data/studioPresets';
import {
  EvaluateTimelineParams,
  autoSmartBlendStrips,
  clampBoneRotation,
  evaluateFullPoseAtFrame,
  mirrorPose,
  restoreAnimationBackup,
  serializeAnimationBackup,
} from './engine/animationEngine';
import {
  inspectAndParseGlbAnimation,
  inspectModelHasSkeleton,
  sanitizeAndPreloadModel,
} from './three/glbCharacterLoader';
import {
  createBatchZipBlob,
  importAlex3dProject,
  inspectBlendFile,
} from './three/al3dExternalAdapter';
import {
  buildExportChecklistInfo,
  createDefaultExportValidation,
  exportMoGraphBlender53Zip,
  exportMoGraphGlb,
  ExportValidationResult,
} from './three/studioExporter';
import type { RetargetMappingReport } from './services/motionGenClient';
import {
  createDefaultMotionObject,
  PBR_MATERIAL_PRESETS,
  wouldCreateParentCycle,
} from './engine/motionSceneEngine';
import {
  DEFAULT_MOGRAPH_CLONER,
  MoGraphClonerConfig,
} from './engine/mographEngine';
import {
  BUILTIN_MOGRAPH_PRESETS,
  loadCustomPresets,
  saveCustomPreset,
  type MographAnimationPreset,
} from './library/animationPresets';
import { DEFAULT_VFX_SETTINGS } from './vfx/MographVfxPass';
import {
  DEFAULT_MOGRAPH_DYNAMICS,
  type MographDynamicsSettings,
} from './engine/wasmPhysicsBridge';
import { CanvasVideoRecorder, captureCanvasPng } from './engine/exportEngine';
import {
  commitPreInteractionSnapshot,
  deleteMotionObjectInState,
  duplicateMotionObjectInState,
  isTextEditingTarget,
  performObjectRedo,
  performObjectUndo,
  resolveKeyboardShortcutAction,
} from './engine/objectEditorActions';
import {
  AdjustSettings,
  AnimationClipDef,
  AnimationLayer,
  AnimationSet,
  BoneName,
  CharacterAsset,
  DownloadSettings,
  EditorMode,
  ExportFormatOption,
  FinalExportReport,
  KeyChannel,
  KeyframeItem,
  LeftTab,
  LookSettings,
  MotionObjectNode,
  MotionObjectType,
  MotionShapeKind,
  OnionSkinConfig,
  PbrMaterialPresetId,
  PickSettings,
  PivotPoint,
  PlaySettings,
  PoseData,
  PosePreset,
  PreferencesState,
  ProjectSnapshot,
  RigSettings,
  RigStage,
  RightAnimateTab,
  RightLibraryTab,
  RightTopTab,
  SceneGlobalSettings,
  ScenePropPiece,
  SetupSubTab,
  ShowFlags,
  StageCameraSettings,
  StoryboardMarker,
  StudioPipelineError,
  TimelineStrip,
  TimelineTrack,
  TimelineViewMode,
  TopWorkspace,
  TrailsConfig,
  TransformMode,
  TransformSpace,
  VfxSettings,
  ViewportVisualMode,
  WorkspaceLayoutState,
} from './types/studio';
import { deriveStepperState } from './engine/stepperState';
import {
  advanceRevision,
  cloneHistorySnapshot,
  commitRevisionForDeformationTests,
  commitRevisionForExport,
  createInitialRevisionState,
  pushHistorySnapshot,
  StudioHistorySnapshot,
  UndoRedoStackState,
} from './engine/revisionHistory';

export interface LabActionsStudioProps {
  embedded?: boolean;
}

export default function App({ embedded = false }: LabActionsStudioProps = {}) {
  const viewportRef = useRef<Viewport3DHandle>(null);

  // Preferences & Workspace
  const [preferences, setPreferences] = useState<PreferencesState>(() => {
    try {
      const saved = localStorage.getItem('af_preferences');
      return saved ? { ...DEFAULT_PREFERENCES, ...JSON.parse(saved) } : DEFAULT_PREFERENCES;
    } catch {
      return DEFAULT_PREFERENCES;
    }
  });

  const [activeWorkspace, setActiveWorkspace] = useState<TopWorkspace>('ANIMATE');
  const [workspaceLayouts, setWorkspaceLayouts] = useState<Record<TopWorkspace, WorkspaceLayoutState>>(
    DEFAULT_WORKSPACE_LAYOUTS,
  );

  // Column & Dock Sizing (Spline-style 240px left / 260px right)
  const [leftWidth, setLeftWidth] = useState(240);
  const [rightWidth, setRightWidth] = useState(260);
  const [timelineHeight, setTimelineHeight] = useState(196);
  const [timelineSkillMode, setTimelineSkillMode] = useState<'simple' | 'pro'>('simple');
  const [mobilePanel, setMobilePanel] = useState<'viewport' | 'left' | 'right' | 'timeline'>('viewport');
  const [isDesktopLg, setIsDesktopLg] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );

  // Spline-Style Editor Modes & Clean UI States
  const [editorMode, setEditorMode] = useState<EditorMode>('edit');
  const [editTool, setEditTool] = useState<'select' | TransformMode>('translate');
  const [panelsCollapsed, setPanelsCollapsed] = useState<boolean>(false);
  const [codeModalOpen, setCodeModalOpen] = useState<boolean>(false);
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [isRecordingVideo, setIsRecordingVideo] = useState<boolean>(false);
  const videoRecorderRef = useRef<CanvasVideoRecorder | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktopLg(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Panel Tabs
  const [activeLeftTab, setActiveLeftTab] = useState<LeftTab>('outliner');
  const [activeSetupSubTab, setActiveSetupSubTab] = useState<SetupSubTab>('character');
  const [activeRightTopTab, setActiveRightTopTab] = useState<RightTopTab>('animate');
  const [activeRightLibTab, setActiveRightLibTab] = useState<RightLibraryTab>('animations');

  // Characters & Rigging
  const [characters, setCharacters] = useState<CharacterAsset[]>(DEFAULT_CHARACTERS);
  const [activeCharacterId, setActiveCharacterId] = useState<string>('char-spell-ue5');
  const [isRiggingActive, setIsRiggingActive] = useState(false);
  const [riggingCharId, setRiggingCharId] = useState<string | null>(null);
  const [rigStage, setRigStage] = useState<RigStage>('dots');
  const [materialsCharId, setMaterialsCharId] = useState<string | null>(null);

  // Clips, Poses, Props, Sets
  const [clips, setClips] = useState<AnimationClipDef[]>(ANIMATION_CLIPS);
  const [activeClipId, setActiveClipId] = useState<string>('clip-crouch-idle');
  const [hoverPreviewClipId, setHoverPreviewClipId] = useState<string | null>(null);
  const [tickedClipIds, setTickedClipIds] = useState<string[]>([]);
  const [poses, setPoses] = useState<PosePreset[]>(POSE_PRESETS);
  const [animationSets, setAnimationSets] = useState<AnimationSet[]>(DEFAULT_ANIMATION_SETS);
  const [activeSetId, setActiveSetId] = useState<string>(DEFAULT_ANIMATION_SETS[0].id);

  // Timeline & Playback
  const [currentFrame, setCurrentFrame] = useState<number>(38);
  const [startFrame, setStartFrame] = useState<number>(0);
  const [endFrame, setEndFrame] = useState<number>(120);
  const [fps, setFps] = useState<number>(30);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playDirection, setPlayDirection] = useState<1 | -1>(1);
  const [autoKey, setAutoKey] = useState<boolean>(true);
  const [timelineViewMode, setTimelineViewMode] = useState<TimelineViewMode>('strips');
  const [timelineSourceMode, setTimelineSourceMode] = useState<'clip' | 'strips'>('clip');

  const [tracks, setTracks] = useState<TimelineTrack[]>(DEFAULT_TRACKS);
  const [selectedTrackId, setSelectedTrackId] = useState<string>(DEFAULT_TRACKS[0].id);
  const [strips, setStrips] = useState<TimelineStrip[]>(INITIAL_STRIPS);
  const [selectedStripId, setSelectedStripId] = useState<string | null>(null);
  const [layers, setLayers] = useState<AnimationLayer[]>(INITIAL_LAYERS);
  const [activeLayerId, setActiveLayerId] = useState<string>(INITIAL_LAYERS[0].id);
  const [keyframes, setKeyframes] = useState<KeyframeItem[]>(INITIAL_KEYFRAMES);
  const [selectedKeyIds, setSelectedKeyIds] = useState<string[]>([]);

  // Monotonic Revision & Undo / Redo History (FASE 2)
  const [historyStack, setHistoryStack] = useState<UndoRedoStackState>(() => ({
    past: [],
    future: [],
    revisionState: createInitialRevisionState(1),
  }));
  const {
    revision,
    committedRevision,
    lastDeformationRevision,
    lastValidatedExportRevision,
  } = historyStack.revisionState;

  // Real-time Pipeline Error & Activity Signals (FASE 3, 5, 6, 7)
  const [glbLoading, setGlbLoading] = useState(false);
  const [glbLoadError, setGlbLoadError] = useState<string | null>(null);
  const [modelImportError, setModelImportError] = useState<string | null>(null);
  const [isImportingAnimation, setIsImportingAnimation] = useState(false);
  const [animImportError, setAnimImportError] = useState<string | null>(null);
  const [isGeneratingMotion, setIsGeneratingMotion] = useState(false);
  const [motionGenError, setMotionGenError] = useState<string | null>(null);
  const [isDeformationValidating, setIsDeformationValidating] = useState(false);
  const [deformationTestStatus, setDeformationTestStatus] = useState<'idle' | 'passed' | 'failed'>('idle');
  const [isExporting, setIsExporting] = useState(false);
  const [lastExportError, setLastExportError] = useState<string | null>(null);
  const [lastExportValidation, setLastExportValidation] = useState<ExportValidationResult | null>(null);
  const [lastExportKind, setLastExportKind] = useState<'animated' | 'rest-pose' | null>(null);
  const [actionConfirmedForModel, setActionConfirmedForModel] = useState(true);
  const [confirmFailedExport, setConfirmFailedExport] = useState(false);
  const [pipelineError, setPipelineError] = useState<StudioPipelineError | null>(null);
  const [pendingBoneReview, setPendingBoneReview] = useState<{
    rawBvh: string;
    report: RetargetMappingReport;
    prompt: string;
  } | null>(null);
  const [finalExportReport, setFinalExportReport] = useState<FinalExportReport | null>(null);

  // Selection & Viewport Pose Editing
  const [selectedBones, setSelectedBones] = useState<BoneName[]>(['LeftUpperArm']);
  const [activeBone, setActiveBone] = useState<BoneName | null>('LeftUpperArm');
  const [manualPoseOverride, setManualPoseOverride] = useState<PoseData | null>(() => createNeutralPose());
  const [copiedPose, setCopiedPose] = useState<PoseData | null>(null);

  // View Switches
  const [transformMode, setTransformMode] = useState<TransformMode>('translate');
  const [transformSpace, setTransformSpace] = useState<TransformSpace>('local');
  const [pivotPoint, setPivotPoint] = useState<PivotPoint>('individual');
  const [snapEnabled, setSnapEnabled] = useState(false);
  const [pickSettings, setPickSettings] = useState<PickSettings>({
    xMirror: false,
    boxSelect: false,
    children: false,
    otherSide: false,
  });
  const [showFlags, setShowFlags] = useState<ShowFlags>({
    bones: false,
    wireframe: false,
    rigControls: true,
    grid: false,
  });
  const [look, setLook] = useState<LookSettings>(() => ({
    ...DEFAULT_LOOK_SETTINGS,
    groundType: 'own',
    groundColor: '#262626',
  }));
  const [sceneGlobalSettings, setSceneGlobalSettings] = useState<SceneGlobalSettings>({
    frameSize: 'responsive',
    autoZoom: false,
    bgColor: '#262626',
    bgOpacity: 100,
    lightEnabled: true,
    simulationEnabled: false,
    effectsEnabled: false,
    fogEnabled: false,
    skyEnabled: true,
    ambientShadowsEnabled: true,
    gridPlane: 'off',
    snapMode: 'off',
    materialAssets: [
      { id: 'mat-clay', name: 'Studio Clay', presetId: 'plastic', color: '#e2e8f0', roughness: 0.55, metalness: 0.05 },
      { id: 'mat-chrome', name: 'Polished Metal', presetId: 'metal', color: '#f8fafc', roughness: 0.14, metalness: 0.92 },
    ],
    colorAssets: [
      { id: 'col-sky', name: 'Cyan Glow', color: '#38bdf8' },
      { id: 'col-purple', name: 'MoGraph Purple', color: '#a855f7' },
    ],
  });
  const [vfxSettings, setVfxSettings] = useState<VfxSettings>(() => ({ ...DEFAULT_VFX_SETTINGS }));
  const [dynamicsSettings, setDynamicsSettings] = useState<MographDynamicsSettings>(() => ({
    ...DEFAULT_MOGRAPH_DYNAMICS,
  }));
  const [storyboardMarkers, setStoryboardMarkers] = useState<StoryboardMarker[]>([
    { id: 'mk-intro', frame: 0, label: 'Intro', color: '#38bdf8' },
    { id: 'mk-hero', frame: 30, label: 'Hero Reveal', color: '#34d399' },
  ]);
  const [customPresets, setCustomPresets] = useState<MographAnimationPreset[]>(() =>
    loadCustomPresets(),
  );
  const allPresets = useMemo(
    () => [...BUILTIN_MOGRAPH_PRESETS, ...customPresets],
    [customPresets],
  );
  const [playSettings, setPlaySettings] = useState<PlaySettings>({
    loop: true,
    followCurrentFrame: true,
    speed: 1,
    mirror: false,
    reverse: false,
    reverseOrigin: true,
    inPlaceX: false,
    inPlaceY: false,
    inPlaceZ: false,
    inPlaceYaw: false,
    frameByFrame: false,
    footLock: true,
  });
  // Smart Onion Skin: 2 before in red (#ef4444), 2 after in green (#22c55e)
  const [onionSkin, setOnionSkin] = useState<OnionSkinConfig>({
    enabled: false,
    mode: 'ba',
    beforeFrames: 2,
    afterFrames: 2,
    stepFrames: 2,
    look: 'flat',
    showMesh: true,
    xray: true,
    bodyInFront: true,
    whilePlaying: true,
    teleportToGhost: true,
    colourMode: 'sides',
    beforeColor: '#ef4444',
    afterColor: '#22c55e',
    keyColor: '#eab308',
    nearOpacity: 52,
    farOpacity: 18,
    pinnedFrames: [],
    markedKeyPoses: [],
  });
  const [trails, setTrails] = useState<TrailsConfig>({
    enabled: false,
    alongBone: 0,
    showFrameNumbers: true,
    spreadBefore: 6,
    spreadAfter: 6,
    sameBothSides: true,
    fadeMode: 'smooth',
    pinnedBones: [],
  });
  const [silhouetteOn, setSilhouetteOn] = useState(false);
  const [quadView, setQuadView] = useState(false);

  // Stage: Camera & Scene & AL Motion Unified Scene
  const [stageCamera, setStageCamera] = useState<StageCameraSettings>(DEFAULT_STAGE_CAMERA);
  const [scenePieces, setScenePieces] = useState<ScenePropPiece[]>([]);
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
  const [sceneEditMode, setSceneEditMode] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [motionObjects, setMotionObjects] = useState<MotionObjectNode[]>([]);
  const [selectedMotionObjectId, setSelectedMotionObjectId] = useState<string | null>(null);
  const [selectedCameraInOutliner, setSelectedCameraInOutliner] = useState<boolean>(false);
  const [selectedMographInOutliner, setSelectedMographInOutliner] = useState<boolean>(false);
  const [activeMaterialPreset, setActiveMaterialPreset] = useState<PbrMaterialPresetId>('plastic');
  const [mographConfig, setMographConfig] = useState<MoGraphClonerConfig>(() => ({
    ...DEFAULT_MOGRAPH_CLONER,
    colorEffector: {
      ...DEFAULT_MOGRAPH_CLONER.colorEffector,
      colors: [...DEFAULT_MOGRAPH_CLONER.colorEffector.colors],
    },
  }));
  const [visualMode, setVisualMode] = useState<ViewportVisualMode>('render');
  const [requestedAnimateSubTab, setRequestedAnimateSubTab] = useState<RightAnimateTab | null>(null);
  const [characterVisible, setCharacterVisible] = useState<boolean>(true);
  const [characterLocked, setCharacterLocked] = useState<boolean>(false);
  const [characterDimMode, setCharacterDimMode] = useState<'2D' | '3D'>('3D');
  const [characterColorTag, setCharacterColorTag] = useState<string>('#10b981');

  // Rig & Adjust
  const [rigSettings, setRigSettings] = useState<RigSettings>(DEFAULT_RIG_SETTINGS);
  const [adjustSettings, setAdjustSettings] = useState<AdjustSettings>({
    armsVertical: 0,
    armsHorizontal: 0,
    posture: 0,
    chestHorizontal: 0,
    chestVertical: 0,
    headVertical: 0,
    headHorizontal: 0,
    speed: 1,
    gravityWeight: 0,
    secondaryMotion: 0.15,
  });

  // Download & Projects (persisted export profile + Quick Re-Export state)
  const [downloadSettings, setDownloadSettings] = useState<DownloadSettings>(() => {
    const defaults: DownloadSettings = {
      motionOnly: false,
      inPlace: false,
      onlyRange: false,
      oneFilePerClipZip: false,
      format: 'GLB',
      selectedFormats: ['GLB'],
      preserveOriginalScale: false,
      units: 'Blender',
      skeleton: 'Blender 5.3+',
    };
    try {
      const saved = localStorage.getItem('la_download_settings');
      return saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
    } catch {
      return defaults;
    }
  });
  const [hasExportedOnce, setHasExportedOnce] = useState(false);
  const [lastExportMode, setLastExportMode] = useState<
    'clip' | 'set' | 'rest-pose' | 'save-mine' | 'gltf-zip' | 'studio-zip'
  >('clip');
  const [currentProjectName, setCurrentProjectName] = useState('Untitled_Scene');
  const [projectDirty, setProjectDirty] = useState(false);
  const [recentProjects, setRecentProjects] = useState<ProjectSnapshot[]>([]);
  const [recoveryProjects, setRecoveryProjects] = useState<ProjectSnapshot[]>([]);

  // Global Drag & Drop & AI Auto-Rig Feedback
  const [dragOverlayActive, setDragOverlayActive] = useState(false);
  const [autoImportProgress, setAutoImportProgress] = useState<{
    fileName: string;
    stageLabel: string;
    percent: number;
    hasSkeleton: boolean;
  } | null>(null);
  const [recentlyAutoRiggedId, setRecentlyAutoRiggedId] = useState<string | null>(null);

  // Modals & Toasts
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [newAnimOpen, setNewAnimOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const rigTurnQuarterTurnsRef = useRef<Record<string, number>>({});

  const importInputRef = useRef<HTMLInputElement>(null);
  const importCharacterInputRef = useRef<HTMLInputElement>(null);
  const importRiggedInputRef = useRef<HTMLInputElement>(null);
  const importUnriggedInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  // Persist Preferences, Sync Theme & Export Profile
  useEffect(() => {
    const activeTheme = preferences.theme ?? 'dark';
    document.documentElement.setAttribute('data-theme', activeTheme);
    try {
      localStorage.setItem('af_preferences', JSON.stringify(preferences));
    } catch {
      // ignore storage errors
    }
  }, [preferences]);

  useEffect(() => {
    try {
      localStorage.setItem('la_download_settings', JSON.stringify(downloadSettings));
    } catch {
      // ignore storage errors
    }
  }, [downloadSettings]);

  const currentLayout: WorkspaceLayoutState = useMemo(() => {
    return workspaceLayouts[activeWorkspace] ?? workspaceLayouts.ANIMATE;
  }, [activeWorkspace, workspaceLayouts]);

  const updateCurrentLayout = (patch: Partial<WorkspaceLayoutState>) => {
    setWorkspaceLayouts((prev) => ({
      ...prev,
      [activeWorkspace]: { ...prev[activeWorkspace], ...patch },
    }));
  };

  const historyStackRef = useRef<UndoRedoStackState>(historyStack);
  historyStackRef.current = historyStack;
  const preInteractionSnapshotRef = useRef<StudioHistorySnapshot | null>(null);

  const getCurrentHistorySnapshot = useCallback(
    (): StudioHistorySnapshot => ({
      keyframes,
      strips,
      scenePieces,
      adjustSettings,
      rigSettings,
      layers,
      manualPoseOverride,
      activeClipId,
      motionObjects,
      mographConfig,
      stageCamera,
      selectedMotionObjectId,
      selectedMographInOutliner,
      selectedCameraInOutliner,
    }),
    [
      keyframes,
      strips,
      scenePieces,
      adjustSettings,
      rigSettings,
      layers,
      manualPoseOverride,
      activeClipId,
      motionObjects,
      mographConfig,
      stageCamera,
      selectedMotionObjectId,
      selectedMographInOutliner,
      selectedCameraInOutliner,
    ],
  );

  const bumpRevisionOnly = useCallback(() => {
    setHistoryStack((prev) => {
      const next = {
        ...prev,
        revisionState: advanceRevision(prev.revisionState),
      };
      historyStackRef.current = next;
      return next;
    });
    setConfirmFailedExport(false);
    setLastExportError(null);
    setProjectDirty(true);
  }, []);

  const pushHistory = useCallback(() => {
    const snap = getCurrentHistorySnapshot();
    const next = pushHistorySnapshot(historyStackRef.current, snap, 40);
    historyStackRef.current = next;
    setHistoryStack(next);
    setConfirmFailedExport(false);
    setLastExportError(null);
    setProjectDirty(true);
  }, [getCurrentHistorySnapshot]);

  const handleBeginInteraction = useCallback(() => {
    if (!preInteractionSnapshotRef.current) {
      preInteractionSnapshotRef.current = cloneHistorySnapshot(getCurrentHistorySnapshot());
    }
  }, [getCurrentHistorySnapshot]);

  const handleEndInteraction = useCallback(() => {
    const pre = preInteractionSnapshotRef.current;
    preInteractionSnapshotRef.current = null;
    if (!pre) return;
    const next = commitPreInteractionSnapshot(historyStackRef.current, pre, 40);
    historyStackRef.current = next;
    setHistoryStack(next);
    setConfirmFailedExport(false);
    setLastExportError(null);
    setProjectDirty(true);
  }, []);

  const handleUndo = useCallback(() => {
    const currentSnap = getCurrentHistorySnapshot();
    const res = performObjectUndo(historyStackRef.current, currentSnap);
    if (!res.applied) return;
    const r = res.applied;
    historyStackRef.current = res.nextStack;
    setHistoryStack(res.nextStack);
    setKeyframes(r.keyframes);
    setStrips(r.strips);
    setScenePieces(r.scenePieces);
    if (r.adjustSettings) setAdjustSettings(r.adjustSettings);
    if (r.rigSettings) setRigSettings(r.rigSettings);
    if (r.layers) setLayers(r.layers);
    if (r.manualPoseOverride !== undefined) setManualPoseOverride(r.manualPoseOverride);
    if (r.activeClipId) setActiveClipId(r.activeClipId);
    if (r.motionObjects) setMotionObjects(r.motionObjects);
    if (r.mographConfig) setMographConfig(r.mographConfig as MoGraphClonerConfig);
    if (r.stageCamera) setStageCamera(r.stageCamera);
    if (r.selectedMotionObjectId !== undefined) {
      setSelectedMotionObjectId(r.selectedMotionObjectId);
    }
    if (r.selectedMographInOutliner !== undefined) {
      setSelectedMographInOutliner(r.selectedMographInOutliner);
    }
    if (r.selectedCameraInOutliner !== undefined) {
      setSelectedCameraInOutliner(r.selectedCameraInOutliner);
    }
    setConfirmFailedExport(false);
    showToast('Desfeito (Ctrl+Z)');
  }, [getCurrentHistorySnapshot, showToast]);

  const handleRedo = useCallback(() => {
    const currentSnap = getCurrentHistorySnapshot();
    const res = performObjectRedo(historyStackRef.current, currentSnap);
    if (!res.applied) return;
    const r = res.applied;
    historyStackRef.current = res.nextStack;
    setHistoryStack(res.nextStack);
    setKeyframes(r.keyframes);
    setStrips(r.strips);
    setScenePieces(r.scenePieces);
    if (r.adjustSettings) setAdjustSettings(r.adjustSettings);
    if (r.rigSettings) setRigSettings(r.rigSettings);
    if (r.layers) setLayers(r.layers);
    if (r.manualPoseOverride !== undefined) setManualPoseOverride(r.manualPoseOverride);
    if (r.activeClipId) setActiveClipId(r.activeClipId);
    if (r.motionObjects) setMotionObjects(r.motionObjects);
    if (r.mographConfig) setMographConfig(r.mographConfig as MoGraphClonerConfig);
    if (r.stageCamera) setStageCamera(r.stageCamera);
    if (r.selectedMotionObjectId !== undefined) {
      setSelectedMotionObjectId(r.selectedMotionObjectId);
    }
    if (r.selectedMographInOutliner !== undefined) {
      setSelectedMographInOutliner(r.selectedMographInOutliner);
    }
    if (r.selectedCameraInOutliner !== undefined) {
      setSelectedCameraInOutliner(r.selectedCameraInOutliner);
    }
    setConfirmFailedExport(false);
    showToast('Refeito (Ctrl+Shift+Z)');
  }, [getCurrentHistorySnapshot, showToast]);

  const activeCharacter =
    characters.find((c) => c.id === activeCharacterId) ?? characters[0];
  const effectiveClipId = hoverPreviewClipId ?? activeClipId;
  const activeClip = clips.find((c) => c.id === effectiveClipId) ?? clips[0];
  const totalFrames = Math.max(endFrame, activeClip?.durationFrames ?? 60);

  // Animation evaluation parameters
  const evalParams: EvaluateTimelineParams = useMemo(
    () => ({
      frame: currentFrame,
      totalFrames,
      clips,
      activeClipId: effectiveClipId,
      timelineMode: hoverPreviewClipId ? 'clip' : timelineSourceMode,
      tracks,
      strips,
      layers,
      keyframes,
      adjust: adjustSettings,
      playSettings,
      manualPoseOverride: hoverPreviewClipId ? null : manualPoseOverride,
    }),
    [
      currentFrame,
      totalFrames,
      clips,
      effectiveClipId,
      hoverPreviewClipId,
      timelineSourceMode,
      tracks,
      strips,
      layers,
      keyframes,
      adjustSettings,
      playSettings,
      manualPoseOverride,
    ],
  );

  const currentPose = useMemo(() => evaluateFullPoseAtFrame(evalParams), [evalParams]);

  // Hover Scrubbing: advance playhead subtly while hovering a clip if not already playing
  useEffect(() => {
    if (!hoverPreviewClipId || isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      setCurrentFrame((prev) => (prev + dt * 28) % Math.max(1, endFrame));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hoverPreviewClipId, isPlaying, endFrame]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const rate = fps * playSettings.speed * adjustSettings.speed * playDirection;
      setCurrentFrame((prev) => {
        let next = prev + dt * rate;
        if (next > endFrame) {
          if (playSettings.loop) next = startFrame + ((next - startFrame) % Math.max(1, endFrame - startFrame));
          else {
            next = endFrame;
            setIsPlaying(false);
          }
        } else if (next < startFrame) {
          if (playSettings.loop) next = endFrame;
          else {
            next = startFrame;
            setIsPlaying(false);
          }
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, fps, playSettings.speed, playSettings.loop, adjustSettings.speed, playDirection, startFrame, endFrame]);

  // Clear manual pose override when scrubbing/playing unless keying
  const handleSetFrame = (f: number) => {
    setManualPoseOverride(null);
    setCurrentFrame(f);
  };

  const activeLayer = useMemo(
    () => layers.find((l) => l.id === activeLayerId) ?? layers[0],
    [layers, activeLayerId],
  );

  const upsertKeyframe = useCallback(
    (frame: number, bone: BoneName, channel: KeyChannel, value: number) => {
      if (activeLayer?.locked) return;
      const fRound = Math.round(frame);
      setKeyframes((prev) => {
        const idx = prev.findIndex(
          (k) =>
            k.layerId === activeLayerId &&
            k.frame === fRound &&
            k.bone === bone &&
            k.channel === channel,
        );
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], value };
          return copy;
        }
        return [
          ...prev,
          {
            id: `kf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            layerId: activeLayerId,
            frame: fRound,
            bone,
            channel,
            value,
            easing: 'easeInOut',
            handleType: 'clamped',
          },
        ];
      });
    },
    [activeLayerId, activeLayer?.locked],
  );

  const handleUpdateBoneTransform = useCallback(
    (
      bone: BoneName,
      patch: { pos?: [number, number, number]; rot?: [number, number, number]; scale?: [number, number, number] },
      commit = false,
    ) => {
      const nextPose = mergePose(currentPose);
      const safeRot = patch.rot ? clampBoneRotation(bone, patch.rot) : nextPose[bone].rot;
      nextPose[bone] = {
        pos: patch.pos ?? nextPose[bone].pos,
        rot: safeRot,
        scale: patch.scale ?? nextPose[bone].scale,
      };

      if (pickSettings.xMirror) {
        const twin = BONE_MIRROR_MAP[bone];
        if (twin !== bone) {
          nextPose[twin] = {
            pos: [-nextPose[bone].pos[0], nextPose[bone].pos[1], nextPose[bone].pos[2]],
            rot: clampBoneRotation(twin, [
              nextPose[bone].rot[0],
              -nextPose[bone].rot[1],
              -nextPose[bone].rot[2],
            ]),
            scale: [...nextPose[bone].scale],
          };
        }
      }

      setManualPoseOverride(nextPose);

      if (commit && autoKey) {
        if (activeLayer?.locked) {
          showToast(`Camada "${activeLayer.name}" está bloqueada — desbloqueie para gravar keyframes.`);
          return;
        }
        pushHistory();
        const f = Math.round(currentFrame);
        upsertKeyframe(f, bone, 'rotX', nextPose[bone].rot[0]);
        upsertKeyframe(f, bone, 'rotY', nextPose[bone].rot[1]);
        upsertKeyframe(f, bone, 'rotZ', nextPose[bone].rot[2]);
        if (bone === 'Hips') {
          upsertKeyframe(f, bone, 'posX', nextPose[bone].pos[0]);
          upsertKeyframe(f, bone, 'posY', nextPose[bone].pos[1]);
          upsertKeyframe(f, bone, 'posZ', nextPose[bone].pos[2]);
        }
      }
    },
    [currentPose, pickSettings.xMirror, autoKey, activeLayer?.locked, activeLayer?.name, showToast, pushHistory, currentFrame, upsertKeyframe],
  );

  const handleSolveLimbIK = useCallback(
    (
      upperBone: BoneName,
      upperRot: [number, number, number],
      lowerBone: BoneName,
      lowerRot: [number, number, number],
      commit = false,
    ) => {
      const nextPose = mergePose(currentPose);
      nextPose[upperBone] = {
        ...nextPose[upperBone],
        rot: clampBoneRotation(upperBone, upperRot),
      };
      nextPose[lowerBone] = {
        ...nextPose[lowerBone],
        rot: clampBoneRotation(lowerBone, lowerRot),
      };
      setManualPoseOverride(nextPose);

      if (commit && autoKey) {
        if (activeLayer?.locked) {
          showToast(`Camada "${activeLayer.name}" está bloqueada — desbloqueie para gravar keyframes.`);
          return;
        }
        pushHistory();
        const f = Math.round(currentFrame);
        [upperBone, lowerBone].forEach((b) => {
          upsertKeyframe(f, b, 'rotX', nextPose[b].rot[0]);
          upsertKeyframe(f, b, 'rotY', nextPose[b].rot[1]);
          upsertKeyframe(f, b, 'rotZ', nextPose[b].rot[2]);
        });
      }
    },
    [currentPose, autoKey, activeLayer?.locked, activeLayer?.name, showToast, pushHistory, currentFrame, upsertKeyframe],
  );

  const handleResetTPose = useCallback(() => {
    pushHistory();
    const neutral = createNeutralPose();
    setIsPlaying(false);
    setManualPoseOverride(neutral);
    setRigSettings({
      ...DEFAULT_RIG_SETTINGS,
      showControls: { ...rigSettings.showControls },
    });
    if (autoKey && !activeLayer?.locked) {
      const f = Math.round(currentFrame);
      ALL_BONES.forEach((b) => {
        upsertKeyframe(f, b, 'rotX', 0);
        upsertKeyframe(f, b, 'rotY', 0);
        upsertKeyframe(f, b, 'rotZ', 0);
        if (b === 'Hips') {
          upsertKeyframe(f, b, 'posX', 0);
          upsertKeyframe(f, b, 'posY', 0);
          upsertKeyframe(f, b, 'posZ', 0);
        }
      });
    }
    showToast('Esqueleto restaurado para T-Pose inicial');
  }, [pushHistory, rigSettings.showControls, autoKey, activeLayer?.locked, currentFrame, upsertKeyframe, showToast]);

  const handleKeySelectedBones = useCallback(() => {
    if (activeLayer?.locked) {
      showToast(`Camada "${activeLayer.name}" está bloqueada — desbloqueie para gravar keyframes.`);
      return;
    }
    const targets = selectedBones.length > 0 ? selectedBones : ALL_BONES;
    pushHistory();
    const f = Math.round(currentFrame);
    targets.forEach((b) => {
      const t = currentPose[b];
      upsertKeyframe(f, b, 'rotX', t.rot[0]);
      upsertKeyframe(f, b, 'rotY', t.rot[1]);
      upsertKeyframe(f, b, 'rotZ', t.rot[2]);
      if (b === 'Hips') {
        upsertKeyframe(f, b, 'posY', t.pos[1]);
      }
    });
    setManualPoseOverride(null);
    showToast(`Keyed ${targets.length} bone(s) at frame ${f}`);
  }, [activeLayer?.locked, activeLayer?.name, selectedBones, pushHistory, currentFrame, currentPose, upsertKeyframe, showToast]);

  const selectedMotionObject = useMemo(
    () => motionObjects.find((o) => o.id === selectedMotionObjectId) ?? null,
    [motionObjects, selectedMotionObjectId],
  );

  const upsertMotionKeyframe = useCallback(
    (frame: number, objectId: string, channel: KeyChannel, value: number) => {
      if (activeLayer?.locked) return;
      const fRound = Math.round(frame);
      const objLabel =
        objectId === mographConfig.id
          ? mographConfig.name
          : objectId === '__camera__'
            ? stageCamera.name ?? 'Main Camera'
            : motionObjects.find((m) => m.id === objectId)?.name;
      setKeyframes((prev) => {
        const idx = prev.findIndex(
          (k) =>
            k.layerId === activeLayerId &&
            k.targetKind === 'object' &&
            k.targetId === objectId &&
            k.frame === fRound &&
            k.channel === channel,
        );
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], value, targetLabel: objLabel };
          return copy;
        }
        return [
          ...prev,
          {
            id: `kf-obj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            layerId: activeLayerId,
            frame: fRound,
            bone: 'Hips',
            targetKind: 'object',
            targetId: objectId,
            targetLabel: objLabel,
            channel,
            value,
            easing: 'easeInOut',
            handleType: 'clamped',
          },
        ];
      });
    },
    [activeLayerId, activeLayer?.locked, motionObjects, mographConfig.id, mographConfig.name, stageCamera.name],
  );

  const handleKeyMotionObject = useCallback(
    (objectId: string) => {
      const obj = motionObjects.find((m) => m.id === objectId);
      if (!obj) return;
      if (obj.locked) {
        showToast(`"${obj.name}" está travado — destrave para gravar keyframes.`);
        return;
      }
      if (activeLayer?.locked) {
        showToast(`Camada "${activeLayer.name}" está bloqueada — desbloqueie para gravar keyframes.`);
        return;
      }
      pushHistory();
      const f = Math.round(currentFrame);
      upsertMotionKeyframe(f, obj.id, 'posX', obj.position[0]);
      upsertMotionKeyframe(f, obj.id, 'posY', obj.position[1]);
      upsertMotionKeyframe(f, obj.id, 'posZ', obj.position[2]);
      upsertMotionKeyframe(f, obj.id, 'rotX', obj.rotation[0]);
      upsertMotionKeyframe(f, obj.id, 'rotY', obj.rotation[1]);
      upsertMotionKeyframe(f, obj.id, 'rotZ', obj.rotation[2]);
      upsertMotionKeyframe(f, obj.id, 'scaleX', obj.scale[0]);
      upsertMotionKeyframe(f, obj.id, 'scaleY', obj.scale[1]);
      upsertMotionKeyframe(f, obj.id, 'scaleZ', obj.scale[2]);
      showToast(`Keyframes de ${obj.name} gravados no frame ${f}`);
    },
    [motionObjects, activeLayer?.locked, activeLayer?.name, pushHistory, currentFrame, upsertMotionKeyframe, showToast],
  );

  const handleKeyMograph = useCallback(() => {
    if (mographConfig.locked) {
      showToast(`"${mographConfig.name}" está travado — destrave para gravar keyframes.`);
      return;
    }
    if (activeLayer?.locked) {
      showToast(`Camada "${activeLayer.name}" está bloqueada — desbloqueie para gravar keyframes.`);
      return;
    }
    pushHistory();
    const f = Math.round(currentFrame);
    const pos = mographConfig.position ?? [0, 0, 0];
    const rot = mographConfig.rotation ?? [0, 0, 0];
    const scl = mographConfig.scale ?? [1, 1, 1];
    upsertMotionKeyframe(f, mographConfig.id, 'posX', pos[0]);
    upsertMotionKeyframe(f, mographConfig.id, 'posY', pos[1]);
    upsertMotionKeyframe(f, mographConfig.id, 'posZ', pos[2]);
    upsertMotionKeyframe(f, mographConfig.id, 'rotX', rot[0]);
    upsertMotionKeyframe(f, mographConfig.id, 'rotY', rot[1]);
    upsertMotionKeyframe(f, mographConfig.id, 'rotZ', rot[2]);
    upsertMotionKeyframe(f, mographConfig.id, 'scaleX', scl[0]);
    upsertMotionKeyframe(f, mographConfig.id, 'scaleY', scl[1]);
    upsertMotionKeyframe(f, mographConfig.id, 'scaleZ', scl[2]);
    showToast(`Keyframes de ${mographConfig.name} gravados no frame ${f}`);
  }, [mographConfig, activeLayer?.locked, activeLayer?.name, pushHistory, currentFrame, upsertMotionKeyframe, showToast]);

  const handleKeyStageCamera = useCallback(() => {
    if (stageCamera.lockViewToCamera) {
      showToast('Câmera travada — destrave para gravar keyframes.');
      return;
    }
    if (activeLayer?.locked) {
      showToast(`Camada "${activeLayer.name}" está bloqueada — desbloqueie para gravar keyframes.`);
      return;
    }
    pushHistory();
    const f = Math.round(currentFrame);
    upsertMotionKeyframe(f, '__camera__', 'posX', stageCamera.position[0]);
    upsertMotionKeyframe(f, '__camera__', 'posY', stageCamera.position[1]);
    upsertMotionKeyframe(f, '__camera__', 'posZ', stageCamera.position[2]);
    upsertMotionKeyframe(f, '__camera__', 'rotZ', stageCamera.roll);
    showToast(`Keyframes de ${stageCamera.name ?? 'Main Camera'} gravados no frame ${f}`);
  }, [stageCamera, activeLayer?.locked, activeLayer?.name, pushHistory, currentFrame, upsertMotionKeyframe, showToast]);

  const handleKeyActiveTarget = useCallback(() => {
    if (selectedMotionObjectId) {
      handleKeyMotionObject(selectedMotionObjectId);
      return;
    }
    if (selectedMographInOutliner) {
      handleKeyMograph();
      return;
    }
    if (selectedCameraInOutliner) {
      handleKeyStageCamera();
      return;
    }
    handleKeySelectedBones();
  }, [
    selectedMotionObjectId,
    selectedMographInOutliner,
    selectedCameraInOutliner,
    handleKeyMotionObject,
    handleKeyMograph,
    handleKeyStageCamera,
    handleKeySelectedBones,
  ]);

  const handleSelectMotionObject = useCallback(
    (id: string | null) => {
      setSelectedMotionObjectId(id);
      if (id) {
        setSelectedCameraInOutliner(false);
        setSelectedMographInOutliner(false);
        setActiveBone(null);
        setSelectedBones([]);
        if (activeRightTopTab !== 'animate') {
          setActiveRightTopTab('animate');
          setRequestedAnimateSubTab('transform');
        }
      }
    },
    [activeRightTopTab],
  );

  const handleSelectMographInOutliner = useCallback(() => {
    setSelectedMographInOutliner(true);
    setSelectedCameraInOutliner(false);
    setSelectedMotionObjectId(null);
    setActiveBone(null);
    setSelectedBones([]);
    setActiveRightTopTab('animate');
    setRequestedAnimateSubTab('transform');
  }, []);

  const handleAddMotionObject = useCallback(
    (
      type: MotionObjectType,
      options?: { shapeKind?: MotionShapeKind; materialPreset?: PbrMaterialPresetId },
    ) => {
      pushHistory();
      const created = createDefaultMotionObject(type, motionObjects.length + 1, {
        ...options,
        materialPreset: options?.materialPreset ?? activeMaterialPreset,
      });
      setMotionObjects((prev) => [...prev, created]);
      setSelectedMotionObjectId(created.id);
      setSelectedCameraInOutliner(false);
      setSelectedMographInOutliner(false);
      setActiveBone(null);
      setSelectedBones([]);
      setActionConfirmedForModel(true);
      setActiveRightTopTab('animate');
      setRequestedAnimateSubTab('transform');
      showToast(`Adicionado "${created.name}" à cena`);
    },
    [pushHistory, motionObjects.length, activeMaterialPreset, showToast],
  );

  const handleDetachMographClone = useCallback(
    (
      instanceId: number,
      transform: {
        position: [number, number, number];
        rotation: [number, number, number];
        scale: [number, number, number];
        color: string;
        shapeKind: MotionShapeKind;
      },
    ) => {
      if (mographConfig.locked) return;
      pushHistory();
      setMographConfig((prev) => ({
        ...prev,
        excludedCloneIndices: Array.from(
          new Set([...(prev.excludedCloneIndices ?? []), instanceId]),
        ),
      }));
      const base = createDefaultMotionObject('shape', motionObjects.length + 1, {
        shapeKind: transform.shapeKind,
        materialPreset: activeMaterialPreset,
      });
      const detached: MotionObjectNode = {
        ...base,
        name: `Clone #${instanceId + 1}`,
        colorTag: '#a855f7',
        position: transform.position,
        rotation: transform.rotation,
        scale: transform.scale,
        dimensionMode: mographConfig.dimensionMode ?? '3D',
        material: {
          ...base.material,
          color: transform.color,
          roughness: mographConfig.roughness,
          metalness: mographConfig.metalness,
        },
      };
      setMotionObjects((prev) => [...prev, detached]);
      setSelectedMotionObjectId(detached.id);
      setSelectedMographInOutliner(false);
      setSelectedCameraInOutliner(false);
      setActiveBone(null);
      setSelectedBones([]);
      setActionConfirmedForModel(true);
      setActiveRightTopTab('animate');
      setRequestedAnimateSubTab('transform');
      showToast(`"${detached.name}" desvinculado do MoGraph para edição individual`);
    },
    [mographConfig, pushHistory, motionObjects.length, activeMaterialPreset, showToast],
  );

  const handleUpdateMographTransform = useCallback(
    (patch: Partial<MoGraphClonerConfig>, commit = false) => {
      if (commit) {
        pushHistory();
        const hasKeys = keyframes.some(
          (k) => k.targetKind === 'object' && k.targetId === mographConfig.id,
        );
        if ((autoKey || hasKeys) && !activeLayer?.locked) {
          const f = Math.round(currentFrame);
          const nextPos = patch.position ?? mographConfig.position ?? [0, 0, 0];
          const nextRot = patch.rotation ?? mographConfig.rotation ?? [0, 0, 0];
          const nextScale = patch.scale ?? mographConfig.scale ?? [1, 1, 1];
          if (patch.position) {
            upsertMotionKeyframe(f, mographConfig.id, 'posX', nextPos[0]);
            upsertMotionKeyframe(f, mographConfig.id, 'posY', nextPos[1]);
            upsertMotionKeyframe(f, mographConfig.id, 'posZ', nextPos[2]);
          }
          if (patch.rotation) {
            upsertMotionKeyframe(f, mographConfig.id, 'rotX', nextRot[0]);
            upsertMotionKeyframe(f, mographConfig.id, 'rotY', nextRot[1]);
            upsertMotionKeyframe(f, mographConfig.id, 'rotZ', nextRot[2]);
          }
          if (patch.scale) {
            upsertMotionKeyframe(f, mographConfig.id, 'scaleX', nextScale[0]);
            upsertMotionKeyframe(f, mographConfig.id, 'scaleY', nextScale[1]);
            upsertMotionKeyframe(f, mographConfig.id, 'scaleZ', nextScale[2]);
          }
        }
      } else {
        bumpRevisionOnly();
      }
      setMographConfig((prev) => ({ ...prev, ...patch }));
    },
    [
      pushHistory,
      bumpRevisionOnly,
      keyframes,
      mographConfig.id,
      mographConfig.position,
      mographConfig.rotation,
      mographConfig.scale,
      autoKey,
      activeLayer?.locked,
      currentFrame,
      upsertMotionKeyframe,
    ],
  );

  const handleUpdateMotionObject = useCallback(
    (id: string, patch: Partial<MotionObjectNode>, commit = false) => {
      if (patch.parentId !== undefined && wouldCreateParentCycle(motionObjects, id, patch.parentId)) {
        showToast('Parentesco circular não permitido');
        return;
      }
      const existing = motionObjects.find((m) => m.id === id);
      if (commit) {
        pushHistory();
        const hasKeys = keyframes.some((k) => k.targetKind === 'object' && k.targetId === id);
        if (existing && (autoKey || hasKeys) && !activeLayer?.locked) {
          const f = Math.round(currentFrame);
          const nextPos = patch.position ?? existing.position;
          const nextRot = patch.rotation ?? existing.rotation;
          const nextScale = patch.scale ?? existing.scale;
          if (patch.position) {
            upsertMotionKeyframe(f, id, 'posX', nextPos[0]);
            upsertMotionKeyframe(f, id, 'posY', nextPos[1]);
            upsertMotionKeyframe(f, id, 'posZ', nextPos[2]);
          }
          if (patch.rotation) {
            upsertMotionKeyframe(f, id, 'rotX', nextRot[0]);
            upsertMotionKeyframe(f, id, 'rotY', nextRot[1]);
            upsertMotionKeyframe(f, id, 'rotZ', nextRot[2]);
          }
          if (patch.scale) {
            upsertMotionKeyframe(f, id, 'scaleX', nextScale[0]);
            upsertMotionKeyframe(f, id, 'scaleY', nextScale[1]);
            upsertMotionKeyframe(f, id, 'scaleZ', nextScale[2]);
          }
        }
      }
      setMotionObjects((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    },
    [motionObjects, keyframes, showToast, pushHistory, autoKey, activeLayer?.locked, currentFrame, upsertMotionKeyframe],
  );

  const handleDeleteMotionObject = useCallback(
    (id: string) => {
      const target = motionObjects.find((m) => m.id === id);
      if (!target) return;
      pushHistory();
      const res = deleteMotionObjectInState(
        {
          motionObjects,
          selectedMotionObjectId,
          mographConfig,
          selectedMographInOutliner,
          selectedCameraInOutliner,
          keyframes,
        },
        id,
      );
      setMotionObjects(res.nextState.motionObjects);
      setKeyframes(res.nextState.keyframes);
      setSelectedMotionObjectId(res.nextState.selectedMotionObjectId);
      showToast(`Removido "${target.name}"`);
    },
    [
      motionObjects,
      selectedMotionObjectId,
      mographConfig,
      selectedMographInOutliner,
      selectedCameraInOutliner,
      keyframes,
      pushHistory,
      showToast,
    ],
  );

  const handleMoveMotionObject = useCallback(
    (id: string, dir: -1 | 1) => {
      const idx = motionObjects.findIndex((m) => m.id === id);
      if (idx < 0) return;
      const targetIdx = idx + dir;
      if (targetIdx < 0 || targetIdx >= motionObjects.length) return;
      pushHistory();
      setMotionObjects((prev) => {
        const next = [...prev];
        const [item] = next.splice(idx, 1);
        next.splice(targetIdx, 0, item);
        return next;
      });
    },
    [motionObjects, pushHistory],
  );

  const handleDuplicateMotionObject = useCallback(
    (id: string) => {
      const src = motionObjects.find((m) => m.id === id);
      if (!src) return;
      pushHistory();
      const res = duplicateMotionObjectInState(
        {
          motionObjects,
          selectedMotionObjectId,
          mographConfig,
          selectedMographInOutliner,
          selectedCameraInOutliner,
          keyframes,
        },
        id,
      );
      setMotionObjects(res.nextState.motionObjects);
      setSelectedMotionObjectId(res.nextState.selectedMotionObjectId);
      setSelectedMographInOutliner(false);
      setSelectedCameraInOutliner(false);
      showToast(`Duplicado "${src.name}"`);
    },
    [
      motionObjects,
      selectedMotionObjectId,
      mographConfig,
      selectedMographInOutliner,
      selectedCameraInOutliner,
      keyframes,
      pushHistory,
      showToast,
    ],
  );

  const handleApplyAnimationPreset = useCallback(
    (preset: MographAnimationPreset) => {
      pushHistory();
      setMographConfig((prev) => ({
        ...prev,
        visible: true,
        ...preset.clonerPatch,
        colorEffector: preset.clonerPatch.colorEffector
          ? {
              ...preset.clonerPatch.colorEffector,
              colors: [...preset.clonerPatch.colorEffector.colors],
            }
          : prev.colorEffector,
      }));
      setVfxSettings((prev) => ({ ...prev, ...preset.vfxPatch }));
      setSceneGlobalSettings((prev) => ({
        ...prev,
        effectsEnabled: Boolean(preset.vfxPatch.enabled),
        simulationEnabled: Boolean(preset.dynamicsPatch.enabled),
      }));
      setDynamicsSettings((prev) => ({ ...prev, ...preset.dynamicsPatch }));
      if (preset.markers.length > 0) {
        setStoryboardMarkers(preset.markers.map((m) => ({ ...m })));
      }
      setSelectedMographInOutliner(true);
      setSelectedMotionObjectId(null);
      setSelectedCameraInOutliner(false);
      setActiveBone(null);
      setSelectedBones([]);
      showToast(`Preset "${preset.name}" aplicado!`);
    },
    [pushHistory, showToast],
  );

  const handleSaveCustomPreset = useCallback(
    (name: string) => {
      const nextList = saveCustomPreset({
        id: `custom-preset-${Date.now()}`,
        name,
        category: 'Custom',
        description: 'Preset personalizado salvo do MoGraph Studio.',
        clonerPatch: mographConfig,
        vfxPatch: vfxSettings,
        dynamicsPatch: dynamicsSettings,
        markers: storyboardMarkers,
      });
      setCustomPresets(nextList);
      showToast(`Preset "${name}" salvo na biblioteca!`);
    },
    [mographConfig, vfxSettings, dynamicsSettings, storyboardMarkers, showToast],
  );

  const handleExportMographGlb = useCallback(async () => {
    try {
      const res = await exportMoGraphGlb({
        mographConfig,
        motionObjects,
        keyframes,
        totalFrames,
        fps,
        filename: `${currentProjectName}_mograph.glb`,
      });
      showToast(`GLB MoGraph exportado (${res.cloneCount} clones, ${res.trackCount} tracks)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao exportar GLB MoGraph');
    }
  }, [mographConfig, motionObjects, keyframes, totalFrames, fps, currentProjectName, showToast]);

  const handleExportBlender53Zip = useCallback(async () => {
    try {
      await exportMoGraphBlender53Zip({
        mographConfig,
        motionObjects,
        dynamics: dynamicsSettings,
        markers: storyboardMarkers,
        totalFrames,
        fps,
        filename: `${currentProjectName}_blender53_mograph.zip`,
      });
      showToast(`Pacote Blender 5.3+ (.json Z-Up + .py) exportado!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao exportar pacote Blender 5.3+');
    }
  }, [mographConfig, motionObjects, dynamicsSettings, storyboardMarkers, totalFrames, fps, currentProjectName, showToast]);

  const handleCapturePng = useCallback(() => {
    const ok = captureCanvasPng(
      viewportRef.current?.getCanvasElement() ?? null,
      `${currentProjectName}_f${Math.round(currentFrame)}.png`,
    );
    showToast(ok ? 'Imagem PNG renderizada!' : 'Canvas WebGL indisponível');
  }, [currentProjectName, currentFrame, showToast]);

  const handleToggleVideoRecord = useCallback(async () => {
    if (isRecordingVideo && videoRecorderRef.current) {
      setIsRecordingVideo(false);
      await videoRecorderRef.current.stop(`${currentProjectName}_mograph.webm`);
      videoRecorderRef.current = null;
      showToast('Vídeo WebM salvo!');
      return;
    }
    const canvas = viewportRef.current?.getCanvasElement();
    if (!canvas) {
      showToast('Canvas WebGL indisponível para gravação');
      return;
    }
    const rec = new CanvasVideoRecorder();
    if (rec.start(canvas, fps)) {
      videoRecorderRef.current = rec;
      setIsRecordingVideo(true);
      showToast('Gravando vídeo WebM da cena...');
    } else {
      showToast('Navegador não suporta MediaRecorder WebM');
    }
  }, [isRecordingVideo, currentProjectName, fps, showToast]);

  const handleSelectMaterialPreset = useCallback(
    (presetId: PbrMaterialPresetId) => {
      setActiveMaterialPreset(presetId);
      const p = PBR_MATERIAL_PRESETS[presetId];
      if (selectedMotionObject && !selectedMotionObject.locked) {
        handleUpdateMotionObject(
          selectedMotionObject.id,
          {
            materialPreset: presetId,
            material: {
              color: p.color,
              roughness: p.roughness,
              metalness: p.metalness,
              opacity: p.opacity,
              emissive: p.emissive,
              emissiveIntensity: p.emissiveIntensity,
              clearcoat: p.clearcoat,
              ior: p.ior,
              transmission: p.transmission,
            },
          },
          true,
        );
        showToast(`Material PBR "${p.label}" aplicado em ${selectedMotionObject.name}`);
      } else {
        showToast(`Material PBR padrão: ${p.label}`);
      }
    },
    [selectedMotionObject, handleUpdateMotionObject, showToast],
  );

  const handleApplyEasingToSelectedKeys = useCallback(
    (easing: KeyframeItem['easing']) => {
      if (selectedKeyIds.length === 0) {
        showToast('Selecione um ou mais keyframes na Timeline para alterar a curva');
        return;
      }
      pushHistory();
      setKeyframes((prev) =>
        prev.map((k) => (selectedKeyIds.includes(k.id) ? { ...k, easing } : k)),
      );
      const label = easing === 'easeInOut' ? 'Bezier (F9)' : easing === 'step' ? 'Hold' : 'Linear';
      showToast(`Curva alterada para ${label} (${selectedKeyIds.length} key${selectedKeyIds.length > 1 ? 's' : ''})`);
    },
    [selectedKeyIds, pushHistory, showToast],
  );

  const handleSelectBone = (b: BoneName | null, additive = false) => {
    if (!b) {
      setSelectedBones([]);
      setActiveBone(null);
      return;
    }
    setSelectedMotionObjectId(null);
    setSelectedCameraInOutliner(false);
    setSelectedMographInOutliner(false);
    const target = pickSettings.otherSide ? BONE_MIRROR_MAP[b] : b;
    setActiveBone(target);
    if (additive) {
      setSelectedBones((prev) =>
        prev.includes(target) ? prev.filter((x) => x !== target) : [...prev, target],
      );
    } else {
      setSelectedBones([target]);
    }
  };

  // Global Keyboard Shortcuts (Delete, Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y, Ctrl+D, Tab, V/W/E/R, Space)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const descriptor = {
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        targetTag: target?.tagName,
        targetInputType: (target as HTMLInputElement | null)?.type,
        isContentEditable: target?.isContentEditable,
      };
      if (isTextEditingTarget(descriptor)) {
        if (e.key === 'Escape') {
          setPrefsOpen(false);
          setShortcutsOpen(false);
          setNewAnimOpen(false);
          setCodeModalOpen(false);
          setMaterialsCharId(null);
          setMapOpen(false);
        }
        return;
      }

      const action = resolveKeyboardShortcutAction(descriptor);
      if (action.type === 'undo') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (action.type === 'redo') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (action.type === 'duplicate') {
        e.preventDefault();
        if (selectedMotionObjectId) {
          handleDuplicateMotionObject(selectedMotionObjectId);
        } else if (selectedStripId) {
          const st = strips.find((s) => s.id === selectedStripId);
          if (st) {
            pushHistory();
            const len = st.endFrame - st.startFrame;
            setStrips((prev) => [
              ...prev,
              { ...st, id: `strip-${Date.now()}`, startFrame: st.endFrame, endFrame: st.endFrame + len },
            ]);
          }
        }
        return;
      }
      if (action.type === 'delete') {
        e.preventDefault();
        if (selectedMotionObjectId) {
          handleDeleteMotionObject(selectedMotionObjectId);
        } else if (selectedKeyIds.length > 0) {
          pushHistory();
          setKeyframes((prev) => prev.filter((k) => !selectedKeyIds.includes(k.id)));
          setSelectedKeyIds([]);
          showToast('Keyframes removidos');
        } else if (selectedStripId) {
          pushHistory();
          setStrips((prev) => prev.filter((s) => s.id !== selectedStripId));
          setSelectedStripId(null);
          showToast('Strip removida');
        } else if (selectedPieceId) {
          pushHistory();
          setScenePieces((prev) => prev.filter((p) => p.id !== selectedPieceId));
          setSelectedPieceId(null);
          showToast('Objeto de cenário removido');
        }
        return;
      }
      if (action.type === 'toggle-panels') {
        e.preventDefault();
        setPanelsCollapsed((c) => !c);
        return;
      }
      if (action.type === 'toggle-play') {
        e.preventDefault();
        setPlayDirection(action.reverse ? -1 : 1);
        setManualPoseOverride(null);
        setIsPlaying((p) => !p);
        return;
      }
      if (action.type === 'apply-bezier') {
        e.preventDefault();
        handleApplyEasingToSelectedKeys('easeInOut');
        return;
      }
      if (action.type === 'key-active') {
        e.preventDefault();
        handleKeyActiveTarget();
        return;
      }
      if (action.type === 'set-tool') {
        setEditTool(action.tool);
        if (action.tool !== 'select') setTransformMode(action.tool);
        return;
      }
      if (action.type === 'reset-rotation') {
        e.preventDefault();
        if (selectedMotionObject && !selectedMotionObject.locked) {
          handleUpdateMotionObject(selectedMotionObject.id, { rotation: [0, 0, 0] }, true);
        } else if (activeBone) {
          handleUpdateBoneTransform(activeBone, { rot: [0, 0, 0] }, true);
        } else {
          handleResetTPose();
        }
        return;
      }
      if (action.type === 'reset-position') {
        if (selectedMotionObject && !selectedMotionObject.locked) {
          e.preventDefault();
          handleUpdateMotionObject(selectedMotionObject.id, { position: [0, 1.1, 0] }, true);
        } else if (activeBone) {
          e.preventDefault();
          handleUpdateBoneTransform(activeBone, { pos: [0, 0, 0] }, true);
        }
        return;
      }
      if (action.type === 'reset-scale') {
        if (selectedMotionObject && !selectedMotionObject.locked) {
          e.preventDefault();
          handleUpdateMotionObject(selectedMotionObject.id, { scale: [1, 1, 1] }, true);
        } else if (activeBone) {
          e.preventDefault();
          handleUpdateBoneTransform(activeBone, { scale: [1, 1, 1] }, true);
        }
        return;
      }
      if (action.type === 'focus-camera') {
        viewportRef.current?.focusCharacter();
        return;
      }
      if (action.type === 'frame-step') {
        handleSetFrame(Math.max(startFrame, Math.min(endFrame, currentFrame + action.delta)));
        return;
      }
      if (action.type === 'frame-home') {
        handleSetFrame(startFrame);
        return;
      }
      if (action.type === 'frame-end') {
        handleSetFrame(endFrame);
        return;
      }
      if (action.type === 'escape') {
        setPrefsOpen(false);
        setShortcutsOpen(false);
        setNewAnimOpen(false);
        setCodeModalOpen(false);
        if (editorMode === 'code') setEditorMode('edit');
        setMaterialsCharId(null);
        setMapOpen(false);
        return;
      }

      // Secondary studio shortcuts
      if (e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleResetTPose();
      } else if (e.key.toLowerCase() === 'o' && !e.ctrlKey && !e.metaKey) {
        setOnionSkin((prev) => ({ ...prev, enabled: !prev.enabled }));
      } else if (e.key.toLowerCase() === 't' && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        setTrails((prev) => ({ ...prev, enabled: !prev.enabled }));
      } else if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        setShortcutsOpen((s) => !s);
      } else if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'q') {
        setQuadView((q) => !q);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        setCopiedPose(mergePose(currentPose));
        showToast('Pose copied');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && copiedPose) {
        const pasted = e.shiftKey ? mirrorPose(copiedPose) : copiedPose;
        setManualPoseOverride(pasted);
        showToast(e.shiftKey ? 'Pasted flipped pose' : 'Pasted pose');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeBone,
    copiedPose,
    currentFrame,
    currentPose,
    editorMode,
    endFrame,
    handleApplyEasingToSelectedKeys,
    handleDeleteMotionObject,
    handleDuplicateMotionObject,
    handleKeyActiveTarget,
    handleRedo,
    handleResetTPose,
    handleUndo,
    handleUpdateBoneTransform,
    handleUpdateMotionObject,
    pushHistory,
    selectedKeyIds,
    selectedMotionObject,
    selectedMotionObjectId,
    selectedPieceId,
    selectedStripId,
    showToast,
    startFrame,
    strips,
  ]);

  // Smart Profile Mapping for Export (FASE 6 & 7)
  const getExportProfileMeta = useCallback(() => {
    const checklist = buildExportChecklistInfo({
      skeleton: downloadSettings.skeleton,
      units: downloadSettings.units,
      fps,
      preserveOriginalScale: downloadSettings.preserveOriginalScale,
      originalHeightMeters: activeCharacter.originalHeightMeters,
      normalizedHeightMeters: activeCharacter.heightMeters,
    });
    return {
      axis: checklist.axis,
      scale: checklist.scaleFactor,
      unitLabel: checklist.unitLabel,
      boneConvention: checklist.boneConvention,
      preservedOriginalScale: checklist.preservedOriginalScale,
      originalHeightMeters: checklist.originalHeightMeters,
    };
  }, [
    downloadSettings.skeleton,
    downloadSettings.units,
    downloadSettings.preserveOriginalScale,
    fps,
    activeCharacter.originalHeightMeters,
    activeCharacter.heightMeters,
  ]);

  // Download / Export Handler with Validation Gate & Post-Export Report (FASE 3 & 7)
  const handleDownload = async (
    mode: 'clip' | 'set' | 'rest-pose' | 'save-mine' | 'gltf-zip' | 'studio-zip',
  ) => {
    if (mode === 'save-mine') {
      const baseName = `${activeClip.name}_Custom`;
      const newClip: AnimationClipDef = {
        ...activeClip,
        id: `user-clip-${Date.now()}`,
        name: baseName,
        isUserClip: true,
        source: 'made',
        author: 'You',
        tags: [...activeClip.tags, 'edited'],
      };
      setClips((prev) => [newClip, ...prev]);
      setActiveClipId(newClip.id);
      setActionConfirmedForModel(true);
      bumpRevisionOnly();
      showToast(`Saved "${newClip.name}" to My animations`);
      return;
    }

    setIsExporting(true);
    setLastExportError(null);
    setPipelineError((cur) => (cur?.stage === 'export' ? null : cur));
    const profileMeta = getExportProfileMeta();
    const isRestPose = mode === 'rest-pose';

    const recordExportFailure = (msg: string, validation?: ExportValidationResult | null) => {
      setLastExportError(msg);
      setLastExportValidation(validation ?? null);
      setLastExportKind(isRestPose ? 'rest-pose' : 'animated');
      setHistoryStack((prev) => ({
        ...prev,
        revisionState: commitRevisionForExport(prev.revisionState),
      }));
      setPipelineError({
        code: 'EXPORT_FAILED',
        stage: 'export',
        message: msg,
        timestamp: Date.now(),
        recoverable: true,
      });
      showToast(msg);
    };

    const recordExportSuccess = (
      formats: ExportFormatOption[],
      filesGenerated: string[],
      validation?: ExportValidationResult | null,
    ) => {
      setHasExportedOnce(true);
      setLastExportMode(mode);
      setLastExportKind(isRestPose ? 'rest-pose' : 'animated');
      setLastExportValidation(
        validation ?? createDefaultExportValidation(isRestPose ? 0 : 1),
      );
      setHistoryStack((prev) => ({
        ...prev,
        revisionState: commitRevisionForExport(prev.revisionState),
      }));
      setFinalExportReport({
        id: `exp-${Date.now()}`,
        exportedAt: new Date().toISOString(),
        studioVersion: 'LabActions 2.0',
        characterName: activeCharacter.name,
        clipName: isRestPose ? undefined : activeClip.name,
        exportKind: isRestPose ? 'rest-pose' : 'animated',
        formats,
        axis: profileMeta.axis,
        scaleFactor: profileMeta.scale,
        unitLabel: profileMeta.unitLabel,
        fps,
        boneConvention: profileMeta.boneConvention,
        preservedOriginalScale: profileMeta.preservedOriginalScale,
        originalHeightMeters: profileMeta.originalHeightMeters,
        step3QaStatus: stepperState.steps[2].status,
        helperMutationDetected: (validation?.summary.helperLeakCount ?? 0) > 0,
        postExportChecks: validation?.postExportCheck ? [validation.postExportCheck] : [],
        filesGenerated,
      });
    };

    try {
      if (mode === 'gltf-zip' || mode === 'studio-zip') {
        const snap: ProjectSnapshot = {
          id: `proj-${Date.now()}`,
          name: currentProjectName,
          updatedAt: Date.now(),
          characterId: activeCharacterId,
          activeClipId,
          totalFrames,
          fps,
          pose: currentPose,
          strips,
          keyframes,
          motionObjects,
          visualMode,
          mographConfig,
        };
        const validation = await viewportRef.current?.exportPackageZip({
          mode: mode === 'studio-zip' ? 'complete' : 'separated',
          modelName: activeCharacter.name,
          clip: downloadSettings.motionOnly ? undefined : activeClip,
          fps,
          skeleton: downloadSettings.skeleton,
          inPlace: downloadSettings.inPlace,
          units: downloadSettings.units,
          preserveOriginalScale: downloadSettings.preserveOriginalScale,
          originalHeightMeters: activeCharacter.originalHeightMeters,
          snapshot: mode === 'studio-zip' ? snap : undefined,
        });
        if (validation && !validation.valid) {
          recordExportFailure(
            validation.issues[0]?.message ?? 'Falha na validação de exportação.',
            validation,
          );
          return;
        }
        const fmt: ExportFormatOption = mode === 'studio-zip' ? 'STUDIO_ZIP' : 'GLTF_ZIP';
        recordExportSuccess(
          [fmt],
          [
            mode === 'studio-zip'
              ? `${activeCharacter.name}-pacote-completo.zip`
              : `${activeCharacter.name}-gltf-separado.zip`,
          ],
          validation,
        );
        showToast(
          mode === 'studio-zip'
            ? `Pacote completo .ZIP + Kit Blender 5.3+ exportado (${validation?.summary.meshCount ?? 0} malhas)`
            : `glTF separado (.gltf + .bin + texturas) exportado em .ZIP`,
        );
        return;
      }

      const targetBatchClips =
        mode === 'set' && animationSets.find((s) => s.id === activeSetId)
          ? animationSets
              .find((s) => s.id === activeSetId)!
              .items.filter((i) => i.ticked)
              .map((i) => clips.find((c) => c.id === i.clipId))
              .filter((c): c is AnimationClipDef => Boolean(c))
          : tickedClipIds.length > 0
            ? clips.filter((c) => tickedClipIds.includes(c.id))
            : [activeClip];

      if (
        mode !== 'rest-pose' &&
        (downloadSettings.oneFilePerClipZip || targetBatchClips.length > 1)
      ) {
        const entries = targetBatchClips.map((c) => {
          const takeData = {
            studio: 'LabActions',
            character: activeCharacter.name,
            clip: c.name,
            durationFrames: c.durationFrames,
            fps,
            profile: profileMeta,
            inPlace: downloadSettings.inPlace,
            motionOnly: downloadSettings.motionOnly,
            samples: Array.from({ length: Math.min(c.durationFrames, 60) }, (_, f) =>
              c.evaluate(f / Math.max(1, c.durationFrames)),
            ),
          };
          return {
            name: `${activeCharacter.name}_${c.name.replace(/\s+/g, '_')}.${downloadSettings.format === 'FBX' ? 'fbx.json' : 'gltf.json'}`,
            content: JSON.stringify(takeData, null, 2),
          };
        });
        entries.push({
          name: 'export_manifest.json',
          content: JSON.stringify(
            {
              exportedAt: new Date().toISOString(),
              skeleton: downloadSettings.skeleton,
              profile: profileMeta,
              clipCount: targetBatchClips.length,
            },
            null,
            2,
          ),
        });
        const zipBlob = await createBatchZipBlob(entries);
        const batchZipName = `${activeCharacter.name}_${targetBatchClips.length}clips_${downloadSettings.skeleton.replace(/\s+/g, '_')}.zip`;
        const url = URL.createObjectURL(zipBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = batchZipName;
        a.click();
        URL.revokeObjectURL(url);
        recordExportSuccess(
          [downloadSettings.format === 'FBX' ? 'FBX_JSON' : 'GLB'],
          [batchZipName],
        );
        showToast(
          `Exportado lote ZIP (${targetBatchClips.length} animações · ${downloadSettings.skeleton})`,
        );
        return;
      }

      if (downloadSettings.format === 'GLB') {
        const fname =
          mode === 'rest-pose'
            ? `${activeCharacter.name}_RestPose.glb`
            : `${activeClip.name}_${activeCharacter.name}_${downloadSettings.skeleton.replace(/[^a-zA-Z0-9]+/g, '')}.glb`;
        const validation = await viewportRef.current?.exportGLB(fname, {
          clip: mode === 'rest-pose' ? undefined : activeClip,
          fps,
          inPlace: downloadSettings.inPlace,
          units: downloadSettings.units,
          preserveOriginalScale: downloadSettings.preserveOriginalScale,
          originalHeightMeters: activeCharacter.originalHeightMeters,
        });
        if (validation && !validation.valid) {
          recordExportFailure(
            validation.issues[0]?.message ?? 'Exportação GLB bloqueada pela validação.',
            validation,
          );
          return;
        }
        recordExportSuccess(['GLB'], [fname], validation);
        showToast(`Exportado ${fname} (${profileMeta.axis}, ${profileMeta.unitLabel})`);
      } else {
        const fbxName = `${activeClip.name}_${downloadSettings.skeleton.replace(/\s+/g, '_')}.fbx.json`;
        const payload = {
          format: 'LabActions_FBX_Take_Package',
          profile: profileMeta,
          units: downloadSettings.units,
          skeleton: downloadSettings.skeleton,
          character: activeCharacter.name,
          motionOnly: downloadSettings.motionOnly,
          inPlace: downloadSettings.inPlace,
          fps,
          range: downloadSettings.onlyRange ? [startFrame, endFrame] : [0, totalFrames],
          clips: targetBatchClips.map((c) => c.name),
          keyframes,
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fbxName;
        a.click();
        URL.revokeObjectURL(url);
        recordExportSuccess(['FBX_JSON'], [fbxName]);
        showToast(`Exportado ${downloadSettings.skeleton} (${profileMeta.axis}, scale ${profileMeta.scale}×)`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro inesperado na exportação.';
      recordExportFailure(msg);
    } finally {
      setIsExporting(false);
    }
  };

  // Multi-format Export Handler (FASE 7)
  const handleMultiFormatDownload = async (formats: ExportFormatOption[]) => {
    if (formats.length === 0) return;
    setIsExporting(true);
    setLastExportError(null);
    setPipelineError((cur) => (cur?.stage === 'export' ? null : cur));
    const profileMeta = getExportProfileMeta();
    const generatedFiles: string[] = [];
    const postChecks = [];
    let lastValidRes: ExportValidationResult | null = null;

    try {
      for (const fmt of formats) {
        if (fmt === 'GLB') {
          const fname = `${activeClip.name}_${activeCharacter.name}_${downloadSettings.skeleton.replace(/[^a-zA-Z0-9]+/g, '')}.glb`;
          const val = await viewportRef.current?.exportGLB(fname, {
            clip: activeClip,
            fps,
            inPlace: downloadSettings.inPlace,
            units: downloadSettings.units,
            preserveOriginalScale: downloadSettings.preserveOriginalScale,
            originalHeightMeters: activeCharacter.originalHeightMeters,
          });
          if (val && !val.valid) {
            throw new Error(val.issues[0]?.message ?? 'Falha na exportação GLB.');
          }
          if (val) lastValidRes = val;
          if (val?.postExportCheck) postChecks.push(val.postExportCheck);
          generatedFiles.push(fname);
        } else if (fmt === 'FBX_JSON') {
          const fbxName = `${activeClip.name}_${downloadSettings.skeleton.replace(/\s+/g, '_')}.fbx.json`;
          const payload = {
            format: 'LabActions_FBX_Take_Package',
            profile: profileMeta,
            units: downloadSettings.units,
            skeleton: downloadSettings.skeleton,
            character: activeCharacter.name,
            motionOnly: downloadSettings.motionOnly,
            inPlace: downloadSettings.inPlace,
            fps,
            range: downloadSettings.onlyRange ? [startFrame, endFrame] : [0, totalFrames],
            clips: [activeClip.name],
            keyframes,
          };
          const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fbxName;
          a.click();
          URL.revokeObjectURL(url);
          generatedFiles.push(fbxName);
        } else if (fmt === 'GLTF_ZIP' || fmt === 'STUDIO_ZIP') {
          const snap: ProjectSnapshot = {
            id: `proj-${Date.now()}`,
            name: currentProjectName,
            updatedAt: Date.now(),
            characterId: activeCharacterId,
            activeClipId,
            totalFrames,
            fps,
            pose: currentPose,
            strips,
            keyframes,
            motionObjects,
            visualMode,
            mographConfig,
          };
          const val = await viewportRef.current?.exportPackageZip({
            mode: fmt === 'STUDIO_ZIP' ? 'complete' : 'separated',
            modelName: activeCharacter.name,
            clip: downloadSettings.motionOnly ? undefined : activeClip,
            fps,
            skeleton: downloadSettings.skeleton,
            inPlace: downloadSettings.inPlace,
            units: downloadSettings.units,
            preserveOriginalScale: downloadSettings.preserveOriginalScale,
            originalHeightMeters: activeCharacter.originalHeightMeters,
            snapshot: fmt === 'STUDIO_ZIP' ? snap : undefined,
          });
          if (val && !val.valid) {
            throw new Error(val.issues[0]?.message ?? `Falha na exportação ${fmt}.`);
          }
          if (val) lastValidRes = val;
          if (val?.postExportCheck) postChecks.push(val.postExportCheck);
          generatedFiles.push(
            fmt === 'STUDIO_ZIP'
              ? `${activeCharacter.name}-pacote-completo.zip`
              : `${activeCharacter.name}-gltf-separado.zip`,
          );
        }
      }

      setHasExportedOnce(true);
      setLastExportKind('animated');
      setLastExportValidation(
        lastValidRes ?? createDefaultExportValidation(1),
      );
      setHistoryStack((prev) => ({
        ...prev,
        revisionState: commitRevisionForExport(prev.revisionState),
      }));
      setFinalExportReport({
        id: `exp-multi-${Date.now()}`,
        exportedAt: new Date().toISOString(),
        studioVersion: 'LabActions 2.0',
        characterName: activeCharacter.name,
        clipName: activeClip.name,
        exportKind: 'animated',
        formats,
        axis: profileMeta.axis,
        scaleFactor: profileMeta.scale,
        unitLabel: profileMeta.unitLabel,
        fps,
        boneConvention: profileMeta.boneConvention,
        preservedOriginalScale: profileMeta.preservedOriginalScale,
        originalHeightMeters: profileMeta.originalHeightMeters,
        step3QaStatus: stepperState.steps[2].status,
        helperMutationDetected: (lastValidRes?.summary.helperLeakCount ?? 0) > 0,
        postExportChecks: postChecks,
        filesGenerated: generatedFiles,
      });
      showToast(`Exportação múltipla concluída (${formats.join(' + ')})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro na exportação múltipla.';
      setLastExportError(msg);
      setHistoryStack((prev) => ({
        ...prev,
        revisionState: commitRevisionForExport(prev.revisionState),
      }));
      setPipelineError({
        code: 'MULTI_EXPORT_FAILED',
        stage: 'export',
        message: msg,
        timestamp: Date.now(),
        recoverable: true,
      });
      showToast(msg);
    } finally {
      setIsExporting(false);
    }
  };

  // Pillar 1: Global Drag & Drop Sanitize & Auto-Fix + AL3D (.blend / .hdr / .bvh / .alex3d.zip) Adapter
  const handleGlobalDropFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();

      if (lower.endsWith('.blend')) {
        try {
          const buf = await file.arrayBuffer();
          const audit = await inspectBlendFile(buf, file.name);
          showToast(
            `Blender ${audit.blenderVersion} (${audit.compressed === 'zstd' ? 'Zstd' : 'Raw'}): ${audit.meshes.length} malha(s), ${audit.armatures.length} armadura(s), ${audit.actions.length} ação(ões). Use blender_to_al3d.py para gerar .glb.`,
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Arquivo .blend inválido';
          showToast(`Auditoria .blend: ${msg}`);
        }
        return;
      }

      if (lower.endsWith('.hdr')) {
        try {
          await viewportRef.current?.applyHdrEnvironment(file);
          showToast(`Ambiente HDR/IBL "${file.name}" aplicado à viewport!`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Falha ao decodificar HDR';
          showToast(`Erro no .hdr: ${msg}`);
        }
        return;
      }

      if (lower.endsWith('.alex3d.zip') || lower.endsWith('.alex3d.json')) {
        try {
          const loaded = await importAlex3dProject(file);
          if (loaded.snapshot?.keyframes) setKeyframes(loaded.snapshot.keyframes);
          if (loaded.snapshot?.strips) setStrips(loaded.snapshot.strips);
          if (loaded.snapshot?.motionObjects) setMotionObjects(loaded.snapshot.motionObjects);
          if (loaded.snapshot?.visualMode) setVisualMode(loaded.snapshot.visualMode);
          if (loaded.snapshot?.mographConfig) {
            setMographConfig(loaded.snapshot.mographConfig as MoGraphClonerConfig);
          }
          if (loaded.fps) setFps(loaded.fps);
          if (loaded.snapshot?.activeClipId) setActiveClipId(loaded.snapshot.activeClipId);
          setCurrentProjectName(loaded.projectName);
          setProjectDirty(false);
          if (loaded.embeddedGlbFile) {
            await handleGlobalDropFile(loaded.embeddedGlbFile);
          } else if (loaded.snapshot?.characterId) {
            setActiveCharacterId(loaded.snapshot.characterId);
          }
          showToast(`Projeto AL3D "${loaded.projectName}" carregado (${loaded.fps} FPS)`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Projeto .alex3d inválido';
          showToast(`Erro ao abrir projeto: ${msg}`);
        }
        return;
      }

      if (lower.endsWith('.bvh')) {
        setIsImportingAnimation(true);
        setAnimImportError(null);
        setPipelineError((cur) => (cur?.stage === 'action' ? null : cur));
        try {
          const parsed = await inspectAndParseGlbAnimation(file);
          const clipName = parsed.clipName ?? file.name.replace(/\.bvh$/i, '');
          const imported: AnimationClipDef = {
            ...ANIMATION_CLIPS[0],
            id: `imp-${Date.now()}`,
            name: clipName,
            category: 'Imported',
            durationFrames: parsed.durationFrames ?? ANIMATION_CLIPS[0].durationFrames,
            isUserClip: true,
            source: 'imported',
            author: 'Imported (BVH)',
            travels: true,
            tags: ['imported', 'bvh'],
            evaluate: parsed.evaluate ?? ANIMATION_CLIPS[0].evaluate,
          };
          setClips((prev) => [imported, ...prev]);
          setActiveClipId(imported.id);
          setActionConfirmedForModel(true);
          bumpRevisionOnly();
          showToast(`Animação BVH "${clipName}" importada (${imported.durationFrames}f)`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Arquivo BVH inválido ou corrompido.';
          setAnimImportError(msg);
          setPipelineError({
            code: 'BVH_IMPORT_ERROR',
            stage: 'action',
            message: msg,
            timestamp: Date.now(),
            recoverable: true,
          });
          showToast(`Erro BVH: ${msg}`);
        } finally {
          setIsImportingAnimation(false);
        }
        return;
      }

      const extMatch = /\.(glb|gltf|fbx|obj)$/i.test(file.name);
      if (!extMatch) {
        showToast('Formato não suportado. Solte .glb, .gltf, .fbx, .obj, .bvh, .hdr, .blend ou .alex3d.zip');
        return;
      }
      setModelImportError(null);
      setGlbLoadError(null);
      setPipelineError((cur) => (cur?.stage === 'model' ? null : cur));

      const baseName = file.name.replace(/\.(glb|gltf|fbx|obj)$/i, '');
      const modelObjectUrl = URL.createObjectURL(file);

      setAutoImportProgress({
        fileName: file.name,
        stageLabel: '1/3 Sanitize & Auto-Fix: Lendo arquivo e centralizando em (0,0,0)…',
        percent: 25,
        hasSkeleton: false,
      });

      let fileBuffer: ArrayBuffer;
      try {
        fileBuffer = await file.arrayBuffer();
      } catch (err) {
        URL.revokeObjectURL(modelObjectUrl);
        setAutoImportProgress(null);
        const reason = err instanceof Error ? err.message : 'Falha ao ler arquivo local';
        setModelImportError(reason);
        setPipelineError({
          code: 'MODEL_READ_ERROR',
          stage: 'model',
          message: `Erro ao ler "${baseName}": ${reason}`,
          timestamp: Date.now(),
          recoverable: true,
        });
        showToast(`Erro ao ler "${baseName}": ${reason}`);
        return;
      }

      const { hasSkeleton, boneCount, format } = await inspectModelHasSkeleton(file, fileBuffer);

      setAutoImportProgress({
        fileName: file.name,
        stageLabel: hasSkeleton
          ? `2/3 Virtual Mesh Merge (${boneCount || 'Rigged'} ossos) → Propagação espacial de pesos…`
          : '2/3 Virtual Mesh Merge → Unificando ilhas de malha & marcadores IA…',
        percent: 62,
        hasSkeleton,
      });

      let sanitizeReport;
      try {
        sanitizeReport = await sanitizeAndPreloadModel(modelObjectUrl, 1.78, format, fileBuffer);
      } catch (err) {
        URL.revokeObjectURL(modelObjectUrl);
        setAutoImportProgress(null);
        const reason = err instanceof Error ? err.message : 'Malha inválida ou vazia';
        setModelImportError(reason);
        setPipelineError({
          code: 'MODEL_SANITIZE_ERROR',
          stage: 'model',
          message: `Importação bloqueada para "${baseName}": ${reason}`,
          timestamp: Date.now(),
          recoverable: true,
        });
        showToast(`Importação bloqueada para "${baseName}": ${reason}`);
        return;
      }

      const fixesCount =
        sanitizeReport.topologyIssuesFixed +
        sanitizeReport.normalsRepaired +
        sanitizeReport.windingFlipped +
        sanitizeReport.weightsRepairedVertices +
        sanitizeReport.remappedSourceBones;

      setAutoImportProgress({
        fileName: file.name,
        stageLabel: `3/3 Validação de Rig (${sanitizeReport.rigCompatibility.toUpperCase()} · ${sanitizeReport.mergedSubMeshes} partes · ${fixesCount} reparos)…`,
        percent: 100,
        hasSkeleton,
      });

      await new Promise((r) => setTimeout(r, 220));

      const charId = `char-auto-${Date.now()}`;
      const newChar: CharacterAsset = {
        id: charId,
        name: baseName,
        status: 'READY',
        hasSkeleton: true,
        riggedHere: !hasSkeleton,
        skeletonType: hasSkeleton ? 'Custom' : 'ActionForge',
        heightMeters: 1.78,
        originalHeightMeters: sanitizeReport.originalHeightMeters,
        tags: [hasSkeleton ? 'auto-retarget' : 'ai-rigged', 'sanitized', format],
        createdAt: Date.now(),
        modelStyle: 'glb-mesh',
        clipCount: 85,
        rigStage: 'bound',
        rigDots: DEFAULT_RIG_DOTS,
        fbxSourceName: file.name,
        glbUrl: modelObjectUrl,
        sourceFormat: format,
        sanitizeReport,
        materials: [
          {
            id: 'mat-auto-1',
            name: `${baseName}_Mat`,
            surfaceType: 'opaque',
            renderFace: 'front',
            alphaClipping: false,
            alphaThreshold: 0.5,
            color: hasSkeleton ? '#38bdf8' : '#f1f5f9',
            roughness: 0.45,
            metalness: 0.12,
            normalStrength: 1,
            occlusionStrength: 1,
            emissionEnabled: false,
            emissionColor: '#00d8f6',
            emissionStrength: 1,
            opacity: 1,
            tiling: [1, 1],
            offset: [0, 0],
            diffuseMapName: `${baseName}_D.png`,
            normalMapName: `${baseName}_N.png`,
            roughnessMapName: `${baseName}_R.png`,
            missingMaps: [],
          },
        ],
      };

      setCharacters((prev) => [newChar, ...prev]);
      setActiveCharacterId(charId);
      setIsRiggingActive(false);
      setActionConfirmedForModel(false);
      setAnimImportError(null);
      setMotionGenError(null);
      setDeformationTestStatus('idle');
      bumpRevisionOnly();
      setRecentlyAutoRiggedId(charId);
      window.setTimeout(() => setAutoImportProgress(null), 350);
      showToast(
        sanitizeReport.rigWarnings.length > 0
          ? `"${baseName}" validado com aviso: ${sanitizeReport.rigWarnings[0]}`
          : sanitizeReport.fixesApplied.length > 0
            ? `"${baseName}" reparado (${sanitizeReport.fixesApplied[0]}) e compatível com o rig!`
            : `"${baseName}" validado (${sanitizeReport.mergedSubMeshes} partes) e compatível com o rig!`,
      );
    },
    [showToast, bumpRevisionOnly],
  );

  const handleAutoSmartBlend = useCallback(() => {
    pushHistory();
    setStrips((prev) => autoSmartBlendStrips(prev));
    setTimelineSourceMode('strips');
    setTimelineViewMode('strips');
    showToast('Smart Blend aplicado às tiras adjacentes!');
  }, [pushHistory, showToast]);

  // Workspace switching adjusts sensible default tabs
  const handleSelectWorkspace = (ws: TopWorkspace) => {
    setActiveWorkspace(ws);
    if (ws === 'SETUP') {
      setActiveLeftTab('setup');
      setActiveSetupSubTab('character');
      setActiveRightTopTab('library');
      setActiveRightLibTab('animations');
    } else if (ws === 'BROWSE') {
      setActiveLeftTab('outliner');
      setActiveRightTopTab('library');
      setActiveRightLibTab('animations');
    } else if (ws === 'SCENE') {
      setActiveLeftTab('setup');
      setActiveSetupSubTab('stage');
      setActiveRightTopTab('animate');
    } else if (ws === 'ANIMATE') {
      setActiveLeftTab('outliner');
      setActiveRightTopTab('animate');
    }
  };

  const activeHasKeyOnFrame = useMemo(() => {
    const f = Math.round(currentFrame);
    if (selectedMotionObjectId) {
      return keyframes.some(
        (k) =>
          k.layerId === activeLayerId &&
          k.targetKind === 'object' &&
          k.targetId === selectedMotionObjectId &&
          k.frame === f,
      );
    }
    if (!activeBone) return false;
    return keyframes.some(
      (k) =>
        k.layerId === activeLayerId &&
        (!k.targetKind || k.targetKind === 'bone') &&
        k.bone === activeBone &&
        k.frame === f,
    );
  }, [activeBone, selectedMotionObjectId, currentFrame, keyframes, activeLayerId]);

  const handleAddCharacterFile = useCallback(
    async (file: File, kind: 'rigged' | 'unrigged') => {
      setModelImportError(null);
      setGlbLoadError(null);
      setPipelineError((cur) => (cur?.stage === 'model' ? null : cur));
      const baseName = file.name.replace(/\.(glb|gltf|fbx|obj)$/i, '');
      const lower = file.name.toLowerCase();
      const format = lower.endsWith('.fbx')
        ? 'fbx'
        : lower.endsWith('.obj')
          ? 'obj'
          : lower.endsWith('.gltf')
            ? 'gltf'
            : 'glb';
      const modelObjectUrl = URL.createObjectURL(file);

      setAutoImportProgress({
        fileName: file.name,
        stageLabel: '1/3 Sanitize & Auto-Fix: Lendo e validando malha…',
        percent: 35,
        hasSkeleton: kind === 'rigged',
      });

      let sanitizeReport;
      try {
        const fileBuffer = await file.arrayBuffer();
        sanitizeReport = await sanitizeAndPreloadModel(modelObjectUrl, 1.78, format, fileBuffer);
      } catch (err) {
        URL.revokeObjectURL(modelObjectUrl);
        setAutoImportProgress(null);
        const reason = err instanceof Error ? err.message : 'Malha inválida ou vazia';
        setModelImportError(reason);
        setPipelineError({
          code: 'MODEL_VALIDATE_ERROR',
          stage: 'model',
          message: `Erro ao validar "${baseName}": ${reason}`,
          timestamp: Date.now(),
          recoverable: true,
        });
        showToast(`Erro ao validar "${baseName}": ${reason}`);
        return;
      }
      window.setTimeout(() => setAutoImportProgress(null), 250);

      const newChar: CharacterAsset = {
        id: `char-${Date.now()}`,
        name: baseName,
        status: kind === 'rigged' ? 'READY' : 'NEEDS RIGGING',
        hasSkeleton: kind === 'rigged',
        riggedHere: false,
        skeletonType: kind === 'rigged' ? 'ActionForge' : 'None',
        heightMeters: 1.78,
        originalHeightMeters: sanitizeReport.originalHeightMeters,
        tags: [kind, 'imported', 'sanitized', format],
        createdAt: Date.now(),
        modelStyle: 'glb-mesh',
        clipCount: kind === 'rigged' ? 85 : 0,
        rigStage: kind === 'rigged' ? 'bound' : 'dots',
        rigDots: DEFAULT_RIG_DOTS,
        fbxSourceName: file.name,
        glbUrl: modelObjectUrl,
        sourceFormat: format,
        sanitizeReport,
        materials: [
          {
            id: 'mat-imported-1',
            name: `${baseName}_Mat`,
            surfaceType: 'opaque',
            renderFace: 'front',
            alphaClipping: false,
            alphaThreshold: 0.5,
            color: kind === 'rigged' ? '#f1f5f9' : '#e2e8f0',
            roughness: 0.5,
            metalness: 0.15,
            normalStrength: 1,
            occlusionStrength: 1,
            emissionEnabled: false,
            emissionColor: '#00d8f6',
            emissionStrength: 1,
            opacity: 1,
            tiling: [1, 1],
            offset: [0, 0],
            diffuseMapName: `${baseName}_D.png`,
            normalMapName: `${baseName}_N.png`,
            roughnessMapName: `${baseName}_R.png`,
            missingMaps: file.name.toLowerCase().endsWith('.fbx') ? [`${baseName}_N.tga`] : [],
          },
        ],
      };
      setCharacters((prev) => [newChar, ...prev]);
      setActiveCharacterId(newChar.id);
      setActiveLeftTab('setup');
      setActiveSetupSubTab('character');
      setActionConfirmedForModel(false);
      setAnimImportError(null);
      setMotionGenError(null);
      setDeformationTestStatus('idle');
      bumpRevisionOnly();
      if (kind === 'rigged') {
        setIsRiggingActive(false);
        showToast(
          sanitizeReport.rigWarnings.length > 0
            ? `"${baseName}" validado com aviso: ${sanitizeReport.rigWarnings[0]}`
            : `"${baseName}" validado (${sanitizeReport.mergedSubMeshes} partes) e pronto!`,
        );
      } else {
        setRiggingCharId(newChar.id);
        setRigStage('dots');
        setIsRiggingActive(true);
        showToast(`"${baseName}" pré-processado (${sanitizeReport.mergedSubMeshes} partes) — posicione os marcadores!`);
      }
    },
    [showToast, bumpRevisionOnly],
  );

  const showLeftCol = (currentLayout.outliner || currentLayout.setup) && !panelsCollapsed && editorMode !== 'preview';
  const showRightCol = (currentLayout.animate || currentLayout.library) && !panelsCollapsed && editorMode !== 'preview';

  const leftColNode = showLeftCol && (
      <LeftColumn
        width={leftWidth}
        onResizeWidth={setLeftWidth}
        activeLeftTab={
          currentLayout.outliner && currentLayout.setup
            ? activeLeftTab
            : currentLayout.outliner
              ? 'outliner'
              : 'setup'
        }
        onSetActiveLeftTab={setActiveLeftTab}
        activeSetupSubTab={activeSetupSubTab}
        onSetActiveSetupSubTab={setActiveSetupSubTab}
        layout={currentLayout}
        selectedBones={selectedBones}
        activeBone={activeBone}
        onSelectBone={handleSelectBone}
        keyframes={keyframes}
        layers={layers}
        activeLayerId={activeLayerId}
        activeClipName={activeClip.name}
        onSelectLayer={setActiveLayerId}
        onAddLayer={() => {
          pushHistory();
          const id = `layer-${Date.now()}`;
          setLayers((prev) => [
            ...prev,
            {
              id,
              name: `Layer ${prev.length}`,
              additive: true,
              muted: false,
              solo: false,
              locked: false,
              weight: 1,
            },
          ]);
          setActiveLayerId(id);
        }}
        onUpdateLayer={(id, patch) => {
          bumpRevisionOnly();
          setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
        }}
        onMoveLayer={(id, dir) => {
          bumpRevisionOnly();
          setLayers((prev) => {
            const idx = prev.findIndex((l) => l.id === id);
            if (idx < 0 || prev[idx].isBase) return prev;
            // Visual list renders non-base reversed above Base, so visual UP (-1) increases evaluation index (+1)
            const evalDelta = dir === -1 ? 1 : -1;
            const target = idx + evalDelta;
            if (target < 0 || target >= prev.length || prev[target].isBase) return prev;
            const copy = [...prev];
            const [item] = copy.splice(idx, 1);
            copy.splice(target, 0, item);
            return copy;
          });
        }}
        onDeleteLayer={(id) => {
          pushHistory();
          const baseId = layers.find((l) => l.isBase)?.id ?? 'layer-base';
          setLayers((prev) => prev.filter((l) => l.id !== id || l.isBase));
          setKeyframes((prev) => prev.filter((k) => k.layerId !== id));
          setActiveLayerId(baseId);
        }}
        onDuplicateLayer={(id) => {
          const src = layers.find((l) => l.id === id);
          if (!src) return;
          pushHistory();
          const newId = `layer-${Date.now()}`;
          setLayers((prev) => [
            ...prev,
            {
              ...src,
              id: newId,
              name: `${src.name} Copy`,
              isBase: false,
              mask: src.mask ? { ...src.mask } : undefined,
            },
          ]);
          setKeyframes((prev) => [
            ...prev,
            ...prev
              .filter((k) => k.layerId === id)
              .map((k) => ({ ...k, id: `${k.id}-dup-${Date.now()}`, layerId: newId })),
          ]);
          setActiveLayerId(newId);
        }}
        onFlattenLayers={() => {
          const baseId = layers.find((l) => l.isBase)?.id ?? 'layer-base';
          pushHistory();
          setKeyframes((prev) => prev.map((k) => ({ ...k, layerId: baseId })));
          setLayers((prev) => prev.filter((l) => l.isBase));
          setActiveLayerId(baseId);
          showToast('Todas as camadas mescladas na Base');
        }}
        onMergeLayerDown={(id) => {
          const idx = layers.findIndex((l) => l.id === id);
          const baseId = layers.find((l) => l.isBase)?.id ?? 'layer-base';
          const targetId = idx > 1 ? layers[idx - 1].id : baseId;
          pushHistory();
          setKeyframes((prev) =>
            prev.map((k) => (k.layerId === id ? { ...k, layerId: targetId } : k)),
          );
          setLayers((prev) => prev.filter((l) => l.id !== id));
          setActiveLayerId(targetId);
          showToast('Camada mesclada para baixo');
        }}
        onClearLayerKeys={(id) => {
          const target = layers.find((l) => l.id === id);
          if (target?.locked) {
            showToast(`Camada "${target.name}" bloqueada — desbloqueie para limpar keyframes.`);
            return;
          }
          pushHistory();
          setKeyframes((prev) => prev.filter((k) => k.layerId !== id));
          showToast(`Keyframes de "${target?.name ?? 'camada'}" limpos`);
        }}
        characters={characters}
        activeCharacterId={activeCharacterId}
        onWearCharacter={(id) => {
          setActiveCharacterId(id);
          setIsRiggingActive(false);
          setModelImportError(null);
          setGlbLoadError(null);
          setAnimImportError(null);
          setMotionGenError(null);
          setActionConfirmedForModel(false);
          setDeformationTestStatus('idle');
          bumpRevisionOnly();
          showToast(`Wearing ${characters.find((c) => c.id === id)?.name}`);
        }}
        onRenameCharacter={(id, name) =>
          setCharacters((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)))
        }
        onDeleteCharacters={(ids) => {
          setCharacters((prev) => prev.filter((c) => !ids.includes(c.id) || c.builtIn));
          if (ids.includes(activeCharacterId)) setActiveCharacterId('char-spell-ue5');
        }}
        onUpdateCharacterTags={(id, tags) =>
          setCharacters((prev) => prev.map((c) => (c.id === id ? { ...c, tags } : c)))
        }
        onOpenMaterials={(id) => setMaterialsCharId(id)}
        isRiggingActive={isRiggingActive}
        riggingCharId={riggingCharId}
        rigStage={rigStage}
        onStartRigging={(id, st) => {
          setActiveCharacterId(id);
          setRiggingCharId(id);
          setRigStage(st ?? 'dots');
          setIsRiggingActive(true);
        }}
        onCloseRigging={() => setIsRiggingActive(false)}
        onSetRigStage={setRigStage}
        onTurnRigModel={(dir) => {
          if (!riggingCharId) return;
          const prevTurns = rigTurnQuarterTurnsRef.current[riggingCharId] ?? 0;
          const nextTurns = ((prevTurns + dir) % 4 + 4) % 4;
          rigTurnQuarterTurnsRef.current[riggingCharId] = nextTurns;
          const yawDeg = nextTurns * 90;
          const viewScale = nextTurns % 2 === 0 ? 1 : 0.28;
          const flipX = nextTurns === 2 ? -1 : 1;
          setCharacters((prev) =>
            prev.map((c) => {
              if (c.id !== riggingCharId) return c;
              const baseDots = c.rigDots.length > 0 ? c.rigDots : DEFAULT_RIG_DOTS;
              const nextDots = DEFAULT_RIG_DOTS.map((def, idx) => {
                const cur = baseDots.find((d) => d.id === def.id) ?? def;
                const dx = def.x - 50;
                const profileShift = nextTurns === 1 ? -1.5 : nextTurns === 3 ? 1.5 : 0;
                return {
                  ...cur,
                  x: Math.round((50 + dx * viewScale * flipX + (dx === 0 ? 0 : profileShift * (idx % 2 === 0 ? 1 : -1))) * 10) / 10,
                };
              });
              return { ...c, rigDots: nextDots };
            }),
          );
          showToast(`Orientação do Rig ajustada para ${yawDeg}° (${nextTurns % 2 === 0 ? 'Frontal' : 'Perfil'})`);
        }}
        onResetRigDots={() => {
          if (!riggingCharId) return;
          rigTurnQuarterTurnsRef.current[riggingCharId] = 0;
          setCharacters((prev) =>
            prev.map((c) => (c.id === riggingCharId ? { ...c, rigDots: DEFAULT_RIG_DOTS } : c)),
          );
        }}
        onBindAndWear={() => {
          if (!riggingCharId) return;
          setCharacters((prev) =>
            prev.map((c) =>
              c.id === riggingCharId
                ? {
                    ...c,
                    status: 'READY',
                    hasSkeleton: true,
                    riggedHere: true,
                    skeletonType: 'ActionForge',
                    modelStyle: c.glbUrl ? 'glb-mesh' : 'mannequin',
                    rigStage: 'bound',
                    clipCount: 85,
                  }
                : c,
            ),
          );
          setActiveCharacterId(riggingCharId);
          setIsRiggingActive(false);
          setRigStage('bound');
          setActionConfirmedForModel(false);
          setDeformationTestStatus('idle');
          bumpRevisionOnly();
          showToast('Character rigged, skinned & worn!');
        }}
        weightHeatmap={!!look.weightHeatmap}
        onToggleWeightHeatmap={() =>
          setLook((prev) => ({ ...prev, weightHeatmap: !prev.weightHeatmap }))
        }
        onRunDeformationSuite={() => {
          setIsDeformationValidating(true);
          try {
            const results = viewportRef.current?.runDeformationValidation();
            if (!results) return;
            const passedCount = results.filter((r) => r.passed).length;
            const allPassed = passedCount === results.length;
            setDeformationTestStatus(allPassed ? 'passed' : 'failed');
            setConfirmFailedExport(false);
            setHistoryStack((prev) => ({
              ...prev,
              revisionState: commitRevisionForDeformationTests(prev.revisionState),
            }));
            const firstWarn = results.find((r) => !r.passed || r.warning)?.warning;
            if (!allPassed) {
              const errMsg = firstWarn ?? `Falha em ${results.length - passedCount} de ${results.length} testes de deformação.`;
              setPipelineError({
                code: 'DEFORMATION_TEST_FAILED',
                stage: 'deformation',
                message: errMsg,
                timestamp: Date.now(),
                recoverable: true,
              });
            } else {
              setPipelineError((cur) => (cur?.stage === 'deformation' ? null : cur));
            }
            showToast(
              firstWarn
                ? `Testes de deformação (${passedCount}/${results.length}): ${firstWarn}`
                : `${passedCount}/${results.length} testes de deformação e simetria aprovados (braços, cotovelos, punhos, coluna, joelhos, agachamento, rest)!`,
            );
          } finally {
            setIsDeformationValidating(false);
          }
        }}
        stageCamera={stageCamera}
        onUpdateStageCamera={(patch) => setStageCamera((prev) => ({ ...prev, ...patch }))}
        onSetStageCameraFromView={() => {
          setStageCamera((prev) => ({ ...prev, isSet: true }));
          showToast('Scene camera set from current view');
        }}
        onPlayblast={() => {
          const url = viewportRef.current?.captureScreenshot();
          if (url) {
            const a = document.createElement('a');
            a.href = url;
            a.download = `${activeClip.name}_playblast_f${Math.round(currentFrame)}.png`;
            a.click();
            showToast('Captured Playblast frame');
          }
        }}
        scenePieces={scenePieces}
        selectedPieceId={selectedPieceId}
        sceneEditMode={sceneEditMode}
        onToggleSceneEditMode={() => setSceneEditMode((e) => !e)}
        onAddScenePiece={(kind) => {
          pushHistory();
          const id = `piece-${Date.now()}`;
          const newPiece: ScenePropPiece = {
            id,
            name: kind.replace('-', ' '),
            kind,
            position: [0, 0, kind === 'house' ? -4 : -1.5],
            rotationY: 0,
            scale: 1,
            visible: true,
            locked: false,
            floors: 2,
            width: kind === 'house' ? 4 : 1.5,
            depth: kind === 'house' ? 3.5 : 1.0,
          };
          setScenePieces((prev) => [...prev, newPiece]);
          setSelectedPieceId(id);
        }}
        onSelectScenePiece={setSelectedPieceId}
        onUpdateScenePiece={(id, patch) =>
          setScenePieces((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
        }
        onDeleteScenePiece={(id) => {
          pushHistory();
          setScenePieces((prev) => prev.filter((p) => p.id !== id));
          if (selectedPieceId === id) setSelectedPieceId(null);
        }}
        onClearScenePieces={() => {
          pushHistory();
          setScenePieces([]);
          setSelectedPieceId(null);
        }}
        mapOpen={mapOpen}
        onToggleMap={() => setMapOpen((m) => !m)}
        onImportAnimationFile={async (file, rootTravels) => {
          setIsImportingAnimation(true);
          setAnimImportError(null);
          setPipelineError((cur) => (cur?.stage === 'action' ? null : cur));
          try {
            const parsed = await inspectAndParseGlbAnimation(file);
            if (parsed.kind === 'character') {
              await handleGlobalDropFile(file);
              return;
            }
            const name = parsed.clipName ?? file.name.replace(/\.(fbx|glb|gltf|bvh)$/i, '');
            const imported: AnimationClipDef = {
              ...ANIMATION_CLIPS[0],
              id: `imp-${Date.now()}`,
              name,
              category: 'Imported',
              durationFrames: parsed.durationFrames ?? ANIMATION_CLIPS[0].durationFrames,
              isUserClip: true,
              source: 'imported',
              author: 'Imported',
              travels: rootTravels,
              tags: ['imported', rootTravels ? 'root-motion' : 'hips'],
              evaluate: parsed.evaluate ?? ANIMATION_CLIPS[0].evaluate,
            };
            setClips((prev) => [imported, ...prev]);
            setActiveClipId(imported.id);
            setActionConfirmedForModel(true);
            bumpRevisionOnly();
            showToast(`Imported "${name}" into My animations`);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Falha ao importar animação.';
            setAnimImportError(msg);
            setPipelineError({
              code: 'ANIM_IMPORT_ERROR',
              stage: 'action',
              message: msg,
              timestamp: Date.now(),
              recoverable: true,
            });
            showToast(`Erro ao importar animação: ${msg}`);
          } finally {
            setIsImportingAnimation(false);
          }
        }}
        onExportBackup={() => {
          const mine = clips.filter((c) => c.isUserClip);
          const toBackup = mine.length > 0 ? mine : [activeClip];
          const serialized = serializeAnimationBackup(toBackup);
          const blob = new Blob([JSON.stringify(serialized, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'LabActions_MyAnimations_Backup.json';
          a.click();
          URL.revokeObjectURL(url);
          showToast(`Backup salvo (${serialized.length} animação${serialized.length > 1 ? 'ões' : ''})`);
        }}
        onRestoreBackup={async (file) => {
          try {
            const raw = await file.text();
            const restored = restoreAnimationBackup(raw);
            setClips((prev) => {
              const restoredIds = new Set(restored.map((c) => c.id));
              return [...restored, ...prev.filter((c) => !restoredIds.has(c.id))];
            });
            setActiveClipId(restored[0].id);
            setCurrentFrame(0);
            setEndFrame(restored[0].durationFrames);
            setActionConfirmedForModel(true);
            setAnimImportError(null);
            bumpRevisionOnly();
            showToast(
              `Restauradas ${restored.length} animações de ${file.name}`,
            );
          } catch (err) {
            showToast(
              err instanceof Error
                ? `Falha ao restaurar backup: ${err.message}`
                : 'Arquivo de backup inválido.',
            );
          }
        }}
        currentProjectName={currentProjectName}
        projectDirty={projectDirty}
        recentProjects={recentProjects}
        recoveryProjects={recoveryProjects}
        onNewProject={() => {
          setRecoveryProjects((prev) => [
            {
              id: `rec-${Date.now()}`,
              name: `${currentProjectName} (Recovered)`,
              updatedAt: Date.now(),
              characterId: activeCharacterId,
              activeClipId,
              totalFrames,
              fps,
              pose: currentPose,
              strips,
              keyframes,
              motionObjects,
              visualMode,
              mographConfig,
              isRecovery: true,
            },
            ...prev.slice(0, 4),
          ]);
          setKeyframes([]);
          setStrips([]);
          setMotionObjects([]);
          setSelectedMotionObjectId(null);
          setCurrentProjectName('New_Scene');
          setProjectDirty(false);
          setModelImportError(null);
          setGlbLoadError(null);
          setAnimImportError(null);
          setMotionGenError(null);
          setActionConfirmedForModel(false);
          setDeformationTestStatus('idle');
          bumpRevisionOnly();
          showToast('Started new scene (previous kept in Recover)');
        }}
        onSaveProject={() => {
          const snap: ProjectSnapshot = {
            id: `proj-${Date.now()}`,
            name: currentProjectName,
            updatedAt: Date.now(),
            characterId: activeCharacterId,
            activeClipId,
            totalFrames,
            fps,
            pose: currentPose,
            strips,
            keyframes,
            motionObjects,
            visualMode,
            mographConfig,
          };
          setRecentProjects((prev) => [snap, ...prev.filter((p) => p.name !== snap.name)].slice(0, 6));
          setProjectDirty(false);
          const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${currentProjectName}.actionforge`;
          a.click();
          URL.revokeObjectURL(url);
          showToast(`Saved ${currentProjectName}.actionforge`);
        }}
        onSaveProjectAs={() => {
          const nextName = `${currentProjectName}_v2`;
          setCurrentProjectName(nextName);
          showToast(`Saved as ${nextName}.actionforge`);
        }}
        onSaveAlex3dZip={async () => {
          const snap: ProjectSnapshot = {
            id: `proj-${Date.now()}`,
            name: currentProjectName,
            updatedAt: Date.now(),
            characterId: activeCharacterId,
            activeClipId,
            totalFrames,
            fps,
            pose: currentPose,
            strips,
            keyframes,
            motionObjects,
            visualMode,
            mographConfig,
          };
          await viewportRef.current?.exportAlex3dZip(snap, activeClip);
          setProjectDirty(false);
          showToast(`Projeto "${currentProjectName}.alex3d.zip" exportado!`);
        }}
        onOpenProjectFile={async (file) => {
          try {
            const lower = file.name.toLowerCase();
            if (lower.endsWith('.alex3d.zip') || lower.endsWith('.alex3d.json') || lower.endsWith('.zip')) {
              await handleGlobalDropFile(file);
              return;
            }
            const text = await file.text();
            const parsed = JSON.parse(text) as ProjectSnapshot;
            if (parsed.keyframes) setKeyframes(parsed.keyframes);
            if (parsed.strips) setStrips(parsed.strips);
            if (parsed.motionObjects) setMotionObjects(parsed.motionObjects);
            if (parsed.visualMode) setVisualMode(parsed.visualMode);
            if (parsed.mographConfig) setMographConfig(parsed.mographConfig as MoGraphClonerConfig);
            if (parsed.characterId) setActiveCharacterId(parsed.characterId);
            if (parsed.activeClipId) setActiveClipId(parsed.activeClipId);
            setCurrentProjectName(parsed.name || file.name.replace('.actionforge', ''));
            setProjectDirty(false);
            showToast(`Opened ${file.name}`);
          } catch {
            showToast('Could not parse project file');
          }
        }}
        onLoadProjectSnapshot={(snap) => {
          setKeyframes(snap.keyframes);
          setStrips(snap.strips);
          if (snap.motionObjects) setMotionObjects(snap.motionObjects);
          if (snap.visualMode) setVisualMode(snap.visualMode);
          if (snap.mographConfig) setMographConfig(snap.mographConfig as MoGraphClonerConfig);
          setActiveCharacterId(snap.characterId);
          setActiveClipId(snap.activeClipId);
          setCurrentProjectName(snap.name);
          showToast(`Loaded "${snap.name}"`);
        }}
        onCopySceneLink={() => {
          navigator.clipboard?.writeText(window.location.href);
          showToast(translate('honest.shareLink.toast', preferences.language ?? 'pt-BR'));
        }}
        tracks={tracks}
        selectedTrackId={selectedTrackId}
        onSelectTrack={setSelectedTrackId}
        onUpdateTrack={(id, patch) => {
          setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
          bumpRevisionOnly();
        }}
        onAddSelectedClipsToStrips={() => {
          pushHistory();
          const ids = tickedClipIds.length > 0 ? tickedClipIds : [activeClipId];
          const nextStrips: TimelineStrip[] = ids.map((cid, idx) => {
            const c = clips.find((cl) => cl.id === cid) ?? activeClip;
            return {
              id: `strip-${Date.now()}-${idx}`,
              clipId: c.id,
              name: c.name,
              startFrame: 0,
              endFrame: c.durationFrames,
              trackId: idx === 0 ? tracks[0].id : tracks[1]?.id ?? tracks[0].id,
              color: c.color,
              blendIn: 4,
              blendOut: 4,
              clipIn: 0,
              mirrored: false,
              reversed: false,
              speed: 1,
              afterEnd: 'loop',
            };
          });
          setStrips(nextStrips);
          setActionConfirmedForModel(true);
          setTimelineSourceMode('strips');
          setTimelineViewMode('strips');
          showToast(`Added ${nextStrips.length} clip(s) to Strips`);
        }}
        onClearStrips={() => {
          pushHistory();
          setStrips([]);
          showToast('Cleared all strips');
        }}
        onAddTrack={() => {
          const id = `track-${Date.now()}`;
          const newTrack: TimelineTrack = {
            id,
            name: `Track ${tracks.length + 1}`,
            muted: false,
            solo: false,
            weight: 1,
            mask: createDefaultMask(true),
          };
          setTracks((prev) => [...prev, newTrack]);
          setSelectedTrackId(id);
          bumpRevisionOnly();
          showToast(`Criada ${newTrack.name} com máscara`);
        }}
        trailsEnabled={trails.enabled}
        onToggleTrails={() => setTrails((p) => ({ ...p, enabled: !p.enabled }))}
        onionEnabled={onionSkin.enabled}
        onToggleOnion={() => setOnionSkin((p) => ({ ...p, enabled: !p.enabled }))}
        deformationTestStatus={deformationTestStatus}
        onOpenSceneSettings={() => {
          setActiveLeftTab('setup');
          setActiveSetupSubTab('stage');
        }}
        onOpenImportCharacter={() => importCharacterInputRef.current?.click()}
        motionObjects={motionObjects}
        selectedMotionObjectId={selectedMotionObjectId}
        onSelectMotionObject={handleSelectMotionObject}
        onAddMotionObject={handleAddMotionObject}
        onUpdateMotionObject={(id, patch) => handleUpdateMotionObject(id, patch, true)}
        onDeleteMotionObject={handleDeleteMotionObject}
        onMoveMotionObject={handleMoveMotionObject}
        onDuplicateMotionObject={handleDuplicateMotionObject}
        onOpenMotionObjectProps={(id) => {
          handleSelectMotionObject(id);
          setActiveRightTopTab('animate');
          setRequestedAnimateSubTab('transform');
        }}
        characterVisible={characterVisible}
        onToggleCharacterVisible={() => setCharacterVisible((v) => !v)}
        characterLocked={characterLocked}
        onToggleCharacterLocked={() => setCharacterLocked((l) => !l)}
        characterDimMode={characterDimMode}
        onToggleCharacterDimMode={() => setCharacterDimMode((d) => (d === '3D' ? '2D' : '3D'))}
        characterColorTag={characterColorTag}
        onChangeCharacterColorTag={setCharacterColorTag}
        activeMaterialPreset={activeMaterialPreset}
        onSelectMaterialPreset={handleSelectMaterialPreset}
        mographConfig={mographConfig}
        onUpdateMographConfig={(patch) => handleUpdateMographTransform(patch, true)}
        selectedMographInOutliner={selectedMographInOutliner}
        onSelectMographInOutliner={handleSelectMographInOutliner}
        selectedCameraInOutliner={selectedCameraInOutliner}
        onSelectCameraInOutliner={() => {
          setSelectedCameraInOutliner(true);
          setSelectedMographInOutliner(false);
          setSelectedMotionObjectId(null);
          setActiveBone(null);
          setSelectedBones([]);
          setActiveRightTopTab('animate');
          setRequestedAnimateSubTab('transform');
        }}
        onOpenEffectsPanel={() => {
          setSelectedMographInOutliner(true);
          setSelectedCameraInOutliner(false);
          setSelectedMotionObjectId(null);
          setActiveRightTopTab('mograph');
        }}
      />
  );

  const rightColNode = showRightCol && (
    <RightColumn
      width={rightWidth}
      onResizeWidth={setRightWidth}
      activeRightTopTab={
        activeRightTopTab === 'mograph'
          ? 'mograph'
          : currentLayout.animate && currentLayout.library
            ? activeRightTopTab
            : currentLayout.animate
              ? 'animate'
              : 'library'
      }
      onSetActiveRightTopTab={setActiveRightTopTab}
      activeRightLibTab={activeRightLibTab}
      onSetActiveRightLibTab={setActiveRightLibTab}
      layout={currentLayout}
      activeBone={activeBone}
      pose={currentPose}
      onUpdateBoneTransform={handleUpdateBoneTransform}
      onResetBoneTransform={(bone, kind) => {
        if (kind === 'rot') handleUpdateBoneTransform(bone, { rot: [0, 0, 0] }, true);
        else if (kind === 'pos') handleUpdateBoneTransform(bone, { pos: [0, 0, 0] }, true);
        else
          handleUpdateBoneTransform(
            bone,
            { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] },
            true,
          );
      }}
      onKeyBoneTransform={() => handleKeySelectedBones()}
      transformMode={transformMode}
      onSetTransformMode={setTransformMode}
      transformSpace={transformSpace}
      onSetTransformSpace={setTransformSpace}
      rigSettings={rigSettings}
      onUpdateRigSettings={(patch) => {
        bumpRevisionOnly();
        setRigSettings((prev) => ({ ...prev, ...patch }));
      }}
      onResetAllRig={() => {
        bumpRevisionOnly();
        setRigSettings(DEFAULT_RIG_SETTINGS);
      }}
      adjustSettings={adjustSettings}
      onUpdateAdjustSettings={(patch) => {
        bumpRevisionOnly();
        setAdjustSettings((prev) => ({ ...prev, ...patch }));
      }}
      onResetAllAdjust={() => {
        bumpRevisionOnly();
        setAdjustSettings({
          armsVertical: 0,
          armsHorizontal: 0,
          posture: 0,
          chestHorizontal: 0,
          chestVertical: 0,
          headVertical: 0,
          headHorizontal: 0,
          speed: 1,
          gravityWeight: 0,
          secondaryMotion: 0,
        });
      }}
      preferences={preferences}
      activeLayerName={activeLayer?.name}
      activeLayerLocked={!!activeLayer?.locked}
      activeClip={activeClip}
      isPlaying={isPlaying}
      onTogglePlay={() => {
        setPlayDirection(1);
        setManualPoseOverride(null);
        setIsPlaying((p) => !p);
      }}
      animationSets={animationSets}
      activeSetId={activeSetId}
      characters={characters}
      onSelectSet={setActiveSetId}
      onCreateSet={() => {
        const id = `set-${Date.now()}`;
        setAnimationSets((prev) => [
          ...prev,
          {
            id,
            name: `set${prev.length + 1}`,
            description: '',
            characterId: activeCharacterId,
            items: [],
          },
        ]);
        setActiveSetId(id);
      }}
      onUpdateSet={(id, patch) =>
        setAnimationSets((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
      }
      onDeleteSet={(id) => {
        setAnimationSets((prev) => prev.filter((s) => s.id !== id));
        setActiveSetId(animationSets[0]?.id ?? '');
      }}
      onAddCurrentClipToSet={() => {
        setAnimationSets((prev) =>
          prev.map((s) =>
            s.id === activeSetId && !s.items.some((i) => i.clipId === activeClipId)
              ? {
                  ...s,
                  items: [...s.items, { clipId: activeClipId, ticked: true, exportName: '' }],
                }
              : s,
          ),
        );
        showToast(`Added "${activeClip.name}" to set`);
      }}
      onSendSetToStrips={() => {
        const curSet = animationSets.find((s) => s.id === activeSetId) ?? animationSets[0];
        if (!curSet) return;
        const chosen = curSet.items.filter((i) => i.ticked);
        if (chosen.length === 0) return;
        pushHistory();
        let cursor = 0;
        const nextStrips: TimelineStrip[] = chosen.map((item, idx) => {
          const c = clips.find((cl) => cl.id === item.clipId) ?? activeClip;
          const startF = cursor;
          const endF = cursor + c.durationFrames;
          cursor = endF;
          return {
            id: `strip-${Date.now()}-${idx}`,
            clipId: c.id,
            name: item.exportName || c.name,
            startFrame: startF,
            endFrame: endF,
            trackId: tracks[0]?.id ?? 'track-base',
            color: c.color,
            blendIn: idx === 0 ? 4 : 6,
            blendOut: 6,
            clipIn: 0,
            mirrored: false,
            reversed: false,
            speed: 1,
            afterEnd: 'loop',
          };
        });
        setStrips(nextStrips);
        setEndFrame(Math.max(60, cursor));
        setCurrentFrame(0);
        setTimelineSourceMode('strips');
        setTimelineViewMode('strips');
        setActionConfirmedForModel(true);
        showToast(`Set "${curSet.name}" (${nextStrips.length} clips) enviado para Timeline Strips!`);
      }}
      allClips={clips}
      activeClipId={activeClipId}
      onPlayClip={(id) => {
        setHoverPreviewClipId(null);
        setManualPoseOverride(null);
        setActiveClipId(id);
        setTimelineSourceMode('clip');
        setAnimImportError(null);
        setMotionGenError(null);
        setActionConfirmedForModel(true);
        bumpRevisionOnly();
        setIsPlaying(true);
      }}
      onHoverPreviewClip={(clipId) => setHoverPreviewClipId(clipId)}
      tickedClipIds={tickedClipIds}
      onToggleTickClip={(id) =>
        setTickedClipIds((prev) =>
          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
        )
      }
      onDeleteUserClip={(id) => setClips((prev) => prev.filter((c) => c.id !== id))}
      poses={poses}
      onApplyPosePreset={(preset) => {
        setIsPlaying(false);
        setManualPoseOverride(mergePose(preset.pose));
        showToast(`Applied pose "${preset.name}"`);
      }}
      onSaveCurrentPose={(kind) => {
        const newPose: PosePreset = {
          id: `pose-${Date.now()}`,
          name: `Saved ${kind === 'hand' ? 'Hand' : 'Pose'} ${poses.length + 1}`,
          category: 'My Poses',
          kind,
          isUser: true,
          pose: currentPose,
        };
        setPoses((prev) => [newPose, ...prev]);
        showToast(`Saved "${newPose.name}"`);
      }}
      appliedClipIds={Array.from(new Set(strips.map((s) => s.clipId)))}
      footLock={!!playSettings.footLock}
      onToggleFootLock={() =>
        setPlaySettings((prev) => ({ ...prev, footLock: !prev.footLock }))
      }
      onAutoSmartBlend={handleAutoSmartBlend}
      onApplyAdjustments={() => {
        setActionConfirmedForModel(true);
        bumpRevisionOnly();
        showToast(`Ajustes aplicados a "${activeClip.name}"`);
      }}
      motionObjects={motionObjects}
      selectedMotionObjectId={selectedMotionObjectId}
      onSelectMotionObject={handleSelectMotionObject}
      onUpdateMotionObject={handleUpdateMotionObject}
      onDeleteMotionObject={handleDeleteMotionObject}
      onDuplicateMotionObject={handleDuplicateMotionObject}
      onBeginSliderScrub={handleBeginInteraction}
      onEndSliderScrub={handleEndInteraction}
      onKeyMotionObject={handleKeyMotionObject}
      onResetMotionObjectTransform={(id) =>
        handleUpdateMotionObject(
          id,
          { position: [0, 1.1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
          true,
        )
      }
      selectedCameraInOutliner={selectedCameraInOutliner}
      stageCamera={stageCamera}
      onUpdateStageCamera={(patch) => setStageCamera((prev) => ({ ...prev, ...patch }))}
      onKeyStageCamera={handleKeyStageCamera}
      onResetStageCameraTransform={() => {
        pushHistory();
        setStageCamera((prev) => ({
          ...prev,
          position: [...DEFAULT_STAGE_CAMERA.position],
          target: [...DEFAULT_STAGE_CAMERA.target],
          roll: 0,
        }));
      }}
      selectedMographInOutliner={selectedMographInOutliner}
      mographConfig={mographConfig}
      onUpdateMographConfig={(patch, commit) => handleUpdateMographTransform(patch, Boolean(commit))}
      onKeyMograph={handleKeyMograph}
      onResetMographTransform={() =>
        handleUpdateMographTransform(
          { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
          true,
        )
      }
      onResetMographConfig={() => {
        pushHistory();
        setMographConfig({
          ...DEFAULT_MOGRAPH_CLONER,
          colorEffector: {
            ...DEFAULT_MOGRAPH_CLONER.colorEffector,
            colors: [...DEFAULT_MOGRAPH_CLONER.colorEffector.colors],
          },
        });
      }}
      onClearSceneSelection={() => {
        setSelectedMotionObjectId(null);
        setSelectedMographInOutliner(false);
        setSelectedCameraInOutliner(false);
        setActiveBone(null);
        setSelectedBones([]);
      }}
      sceneGlobalSettings={sceneGlobalSettings}
      onUpdateSceneGlobalSettings={(patch) =>
        setSceneGlobalSettings((prev) => ({ ...prev, ...patch }))
      }
      vfxSettings={vfxSettings}
      onUpdateVfxSettings={(patch) => setVfxSettings((prev) => ({ ...prev, ...patch }))}
      dynamicsSettings={dynamicsSettings}
      onUpdateDynamicsSettings={(patch) => setDynamicsSettings((prev) => ({ ...prev, ...patch }))}
      presetsList={allPresets}
      onApplyAnimationPreset={handleApplyAnimationPreset}
      onSaveCustomPreset={handleSaveCustomPreset}
      onOpenRigPicker={() => {
        setActiveLeftTab('setup');
        setActiveSetupSubTab('character');
      }}
      requestedAnimateSubTab={requestedAnimateSubTab}
      onClearRequestedAnimateSubTab={() => setRequestedAnimateSubTab(null)}
    />
  );

  const activeChar = characters.find((c) => c.id === activeCharacterId) ?? null;
  const activeClipObj = clips.find((c) => c.id === activeClipId) ?? null;

  const stepperState = useMemo(() => {
    return deriveStepperState({
      activeCharacter: activeChar,
      isRiggingActive,
      autoImportProgressActive: Boolean(autoImportProgress),
      glbLoading,
      glbLoadError,
      modelImportError,
      actionConfirmedForModel,
      activeClip: activeClipObj,
      timelineSourceMode,
      tracks,
      strips,
      isImportingAnimation,
      animImportError,
      isGeneratingMotion,
      motionGenError,
      hasAdjustEdits: Object.values(adjustSettings).some((v, idx) => idx < 7 && v !== 0),
      isDeformationValidating,
      deformationTestStatus,
      lastDeformationRevision,
      isExporting,
      lastExportError,
      lastExportValidation,
      lastExportKind,
      lastValidatedExportRevision,
      revision,
      committedRevision,
      confirmFailedExport,
    });
  }, [
    activeChar,
    isRiggingActive,
    autoImportProgress,
    glbLoading,
    glbLoadError,
    modelImportError,
    actionConfirmedForModel,
    activeClipObj,
    timelineSourceMode,
    tracks,
    strips,
    isImportingAnimation,
    animImportError,
    isGeneratingMotion,
    motionGenError,
    adjustSettings,
    isDeformationValidating,
    deformationTestStatus,
    lastDeformationRevision,
    isExporting,
    lastExportError,
    lastExportValidation,
    lastExportKind,
    lastValidatedExportRevision,
    revision,
    committedRevision,
    confirmFailedExport,
  ]);

  const editingMaterialsChar = characters.find((c) => c.id === materialsCharId) ?? null;
  const activePipelineStep: 1 | 2 | 3 | 4 = stepperState.activeStep;

  const leftSideNode = preferences.setupColumnSide === 'left' ? leftColNode : rightColNode;
  const rightSideNode = preferences.setupColumnSide === 'left' ? rightColNode : leftColNode;
  const hudInsets = isDesktopLg
    ? { top: 14, left: 14, right: 14, bottom: 14 }
    : { top: 12, left: 12, right: 12, bottom: 56 };

  const hasDraggedFiles = (dt: DataTransfer | null | undefined): boolean => {
    if (!dt) return false;
    const types = dt.types ? Array.from(dt.types) : [];
    return types.includes('Files') || (dt.files?.length ?? 0) > 0;
  };

  useEffect(() => {
    const onWinDragOver = (e: DragEvent) => {
      if (hasDraggedFiles(e.dataTransfer)) {
        e.preventDefault();
      }
    };
    const onWinDrop = (e: DragEvent) => {
      if (hasDraggedFiles(e.dataTransfer)) {
        e.preventDefault();
      }
      setDragOverlayActive(false);
    };
    const onWinDragEnd = () => setDragOverlayActive(false);
    window.addEventListener('dragover', onWinDragOver);
    window.addEventListener('drop', onWinDrop);
    window.addEventListener('dragend', onWinDragEnd);
    return () => {
      window.removeEventListener('dragover', onWinDragOver);
      window.removeEventListener('drop', onWinDrop);
      window.removeEventListener('dragend', onWinDragEnd);
    };
  }, []);

  return (
    <I18nProvider
      locale={preferences.language ?? 'pt-BR'}
      onChangeLocale={(language) => setPreferences((prev) => ({ ...prev, language }))}
    >
      <div
      onDragEnter={(e) => {
        if (hasDraggedFiles(e.dataTransfer)) {
          e.preventDefault();
          setDragOverlayActive(true);
        }
      }}
      onDragOver={(e) => {
        if (hasDraggedFiles(e.dataTransfer)) {
          e.preventDefault();
          setDragOverlayActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setDragOverlayActive(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverlayActive(false);
        const f = e.dataTransfer?.files?.[0];
        if (f) {
          handleGlobalDropFile(f);
        }
      }}
      className={`flex flex-col bg-[#070a0d] text-text-primary overflow-hidden ${
        embedded ? 'flex-1 min-h-0 w-full h-full relative' : 'h-screen w-screen'
      }`}
    >
      {/* Hidden inputs for Top bar "Import GLB" (Auto, Rigged, Unrigged) */}
      <input
        ref={importCharacterInputRef}
        type="file"
        accept=".glb,.gltf,.fbx,.obj,.blend,.hdr,.alex3d.zip,.alex3d.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            void handleGlobalDropFile(f);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={importRiggedInputRef}
        type="file"
        accept=".glb,.gltf,.fbx"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            void handleAddCharacterFile(f, 'rigged');
          }
          e.target.value = '';
        }}
      />
      <input
        ref={importUnriggedInputRef}
        type="file"
        accept=".glb,.gltf,.fbx,.obj"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            void handleAddCharacterFile(f, 'unrigged');
          }
          e.target.value = '';
        }}
      />

      {/* Hidden input for Top bar "Import animation" */}
      <input
        ref={importInputRef}
        type="file"
        accept=".fbx,.glb,.gltf,.bvh"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            setIsImportingAnimation(true);
            setAnimImportError(null);
            setPipelineError((cur) => (cur?.stage === 'action' ? null : cur));
            try {
              const parsed = await inspectAndParseGlbAnimation(f);
              if (parsed.kind === 'character') {
                await handleGlobalDropFile(f);
              } else {
                const name = parsed.clipName ?? f.name.replace(/\.(fbx|glb|gltf|bvh)$/i, '');
                const imp: AnimationClipDef = {
                  ...ANIMATION_CLIPS[0],
                  id: `imp-${Date.now()}`,
                  name,
                  category: 'Imported',
                  durationFrames: parsed.durationFrames ?? ANIMATION_CLIPS[0].durationFrames,
                  isUserClip: true,
                  source: 'imported',
                  author: 'Imported',
                  travels: true,
                  tags: ['imported'],
                  evaluate: parsed.evaluate ?? ANIMATION_CLIPS[0].evaluate,
                };
                setClips((prev) => [imp, ...prev]);
                setActiveClipId(imp.id);
                setActionConfirmedForModel(true);
                bumpRevisionOnly();
                setActiveRightTopTab('library');
                setActiveRightLibTab('animations');
                showToast(`Imported "${name}" into My animations`);
              }
            } catch (err) {
              const msg = err instanceof Error ? err.message : 'Arquivo de animação inválido.';
              setAnimImportError(msg);
              setPipelineError({
                code: 'ANIM_IMPORT_ERROR',
                stage: 'action',
                message: msg,
                timestamp: Date.now(),
                recoverable: true,
              });
              showToast(`Erro na animação: ${msg}`);
            } finally {
              setIsImportingAnimation(false);
            }
          }
          e.target.value = '';
        }}
      />

      {/* 1. Unified Spline-Style Top Bar (44px, #1C1C1E) */}
      <TopBar
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={handleSelectWorkspace}
        currentProjectName={currentProjectName}
        projectDirty={projectDirty}
        editorMode={editorMode}
        onSetEditorMode={(mode) => {
          setEditorMode(mode);
          if (mode === 'code') setCodeModalOpen(true);
          else setCodeModalOpen(false);
        }}
        leftPanelOpen={!panelsCollapsed && editorMode !== 'preview'}
        onToggleLeftPanel={() => setPanelsCollapsed((c) => !c)}
        editTool={editTool}
        transformMode={transformMode}
        onSelectEditTool={(tool) => {
          setEditTool(tool);
          if (tool !== 'select') setTransformMode(tool);
        }}
        onAddMotionObject={(type, options) => handleAddMotionObject(type, options)}
        onFocusMograph={() => {
          handleSelectMographInOutliner();
          setActiveRightTopTab('mograph');
        }}
        canUndo={historyStack.past.length > 0}
        canRedo={historyStack.future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        visualMode={visualMode}
        onSetVisualMode={setVisualMode}
        snapEnabled={snapEnabled}
        onToggleSnap={() => setSnapEnabled((s) => !s)}
        zoomPercent={zoomPercent}
        onResetZoom={() => {
          viewportRef.current?.focusCharacter();
          setZoomPercent(100);
        }}
        stageCamera={stageCamera}
        onUpdateStageCamera={(patch) => setStageCamera((prev) => ({ ...prev, ...patch }))}
        activeStep={activePipelineStep}
        stepperState={stepperState}
        onJumpToStep={(step) => {
          if (step === 1) {
            handleSelectWorkspace('SETUP');
            setMobilePanel('left');
          } else if (step === 2) {
            handleSelectWorkspace('BROWSE');
            setMobilePanel('right');
          } else if (step === 3) {
            handleSelectWorkspace('ANIMATE');
            setMobilePanel('right');
          }
        }}
        onOpenPreferences={() => setPrefsOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenNewAnimation={() => setNewAnimOpen(true)}
        onOpenImportAnimation={() => importInputRef.current?.click()}
        onOpenImportCharacter={() => importCharacterInputRef.current?.click()}
        onOpenImportRigged={() => importRiggedInputRef.current?.click()}
        onOpenImportUnrigged={() => importUnriggedInputRef.current?.click()}
        canAdjustRig={!(activeCharacter.builtIn && !activeCharacter.glbUrl)}
        isRiggingActive={isRiggingActive}
        onStartActiveRigging={() => {
          if (isRiggingActive) {
            setIsRiggingActive(false);
            return;
          }
          setRiggingCharId(activeCharacter.id);
          setRigStage(activeCharacter.status === 'NEEDS RIGGING' ? 'dots' : 'skeleton');
          setIsRiggingActive(true);
          setActiveLeftTab('setup');
          setActiveSetupSubTab('character');
        }}
        activeCharacter={activeCharacter}
        fps={fps}
        tickedClipIds={tickedClipIds}
        allClips={clips}
        activeClip={activeClip}
        activeSet={animationSets.find((s) => s.id === activeSetId)}
        downloadSettings={downloadSettings}
        onUpdateDownloadSettings={(patch) => {
          bumpRevisionOnly();
          setDownloadSettings((prev) => ({ ...prev, ...patch }));
        }}
        onTickAllClips={() => setTickedClipIds(clips.map((c) => c.id))}
        onClearTickedClips={() => setTickedClipIds([])}
        onExecuteDownload={handleDownload}
        onExecuteMultiFormatDownload={handleMultiFormatDownload}
        onExportMographGlb={handleExportMographGlb}
        onExportBlender53Zip={handleExportBlender53Zip}
        onCapturePng={handleCapturePng}
        isRecordingVideo={isRecordingVideo}
        onToggleVideoRecord={handleToggleVideoRecord}
        hasExportedOnce={hasExportedOnce}
        onQuickExport={() => handleDownload(lastExportMode)}
        confirmFailedExport={confirmFailedExport}
        onChangeConfirmFailedExport={setConfirmFailedExport}
      />

      {/* Main Docked 3-Column Studio Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {leftSideNode && (
          <div className="hidden lg:flex h-full shrink-0">
            {leftSideNode}
          </div>
        )}

        <main className="flex-1 relative min-w-0 h-full overflow-hidden">
          <Viewport3D
            ref={viewportRef}
            character={activeCharacter}
            pose={currentPose}
            currentFrame={currentFrame}
            totalFrames={totalFrames}
            selectedBones={selectedBones}
            activeBone={activeBone}
            onSelectBone={handleSelectBone}
            onUpdateBoneTransform={handleUpdateBoneTransform}
            transformMode={transformMode}
            transformSpace={transformSpace}
            snapEnabled={snapEnabled}
            showFlags={showFlags}
            look={look}
            silhouetteOn={silhouetteOn}
            quadView={quadView}
            onionSkin={onionSkin}
            trails={trails}
            rigSettings={rigSettings}
            preferences={preferences}
            stageCamera={stageCamera}
            scenePieces={scenePieces}
            selectedPieceId={selectedPieceId}
            sceneEditMode={sceneEditMode}
            onSelectScenePiece={setSelectedPieceId}
            propsList={DEFAULT_PROPS}
            evalParams={evalParams}
            isPlaying={isPlaying}
            activeHasKeyOnFrame={activeHasKeyOnFrame}
            isRiggingModalActive={isRiggingActive}
            rigStage={rigStage}
            rigDots={
              characters.find((c) => c.id === riggingCharId)?.rigDots ?? DEFAULT_RIG_DOTS
            }
            onMoveRigDot={(id, x, y) => {
              if (!riggingCharId) return;
              setCharacters((prev) =>
                prev.map((c) =>
                  c.id === riggingCharId
                    ? {
                        ...c,
                        rigDots: c.rigDots.map((d) =>
                          d.id === id ? { ...d, x, y } : d,
                        ),
                      }
                    : c,
                ),
              );
            }}
            mapOpen={mapOpen}
            onCloseMap={() => setMapOpen(false)}
            onMoveScenePiece={(id, pos) =>
              setScenePieces((prev) =>
                prev.map((p) => (p.id === id ? { ...p, position: pos } : p)),
              )
            }
            onJumpToFrame={handleSetFrame}
            onSolveLimbIK={handleSolveLimbIK}
            hudInsets={hudInsets}
            onGlbLoadStateChange={(loading, err) => {
              setGlbLoading(loading);
              setGlbLoadError(err);
              if (err) {
                setPipelineError({
                  code: 'GLB_LOAD_ERROR',
                  stage: 'model',
                  message: err,
                  timestamp: Date.now(),
                  recoverable: true,
                });
              }
            }}
            onGlbLoadError={(msg) => showToast(`Falha ao carregar modelo 3D: ${msg}`)}
            onRunPieAction={(actionId) => {
              if (actionId === 'reset-tpose') {
                handleResetTPose();
              } else if (actionId === 'toggle-onion') {
                setOnionSkin((prev) => ({ ...prev, enabled: !prev.enabled }));
              } else if (actionId === 'toggle-trails') {
                setTrails((prev) => ({ ...prev, enabled: !prev.enabled }));
              } else if (actionId === 'toggle-footlock') {
                setPlaySettings((prev) => ({ ...prev, footLock: !prev.footLock }));
                showToast(`Foot Lock: ${!playSettings.footLock ? 'ON' : 'OFF'}`);
              } else if (actionId === 'smart-blend') {
                handleAutoSmartBlend();
              } else if (actionId === 'mirror-pose') {
                setManualPoseOverride(mirrorPose(mergePose(currentPose)));
                showToast('Pose espelhada');
              }
            }}
            motionObjects={motionObjects}
            selectedMotionObjectId={selectedMotionObjectId}
            onSelectMotionObject={handleSelectMotionObject}
            onUpdateMotionObject={handleUpdateMotionObject}
            onAddMotionObject={handleAddMotionObject}
            onSetTransformMode={setTransformMode}
            onOpenMoGraphTab={() => {
              setSelectedMographInOutliner(true);
              setActiveRightTopTab('mograph');
            }}
            onOpenAnchorProps={(id) => {
              handleSelectMotionObject(id);
              setActiveRightTopTab('animate');
              setRequestedAnimateSubTab('transform');
            }}
            selectedMographInOutliner={selectedMographInOutliner}
            onSelectMographInOutliner={handleSelectMographInOutliner}
            onUpdateMographConfig={handleUpdateMographTransform}
            onDetachMographClone={handleDetachMographClone}
            selectedCameraInOutliner={selectedCameraInOutliner}
            onSelectCameraInOutliner={() => {
              setSelectedCameraInOutliner(true);
              setSelectedMographInOutliner(false);
              setSelectedMotionObjectId(null);
              setActiveBone(null);
              setSelectedBones([]);
              setActiveRightTopTab('animate');
              setRequestedAnimateSubTab('transform');
            }}
            onUpdateStageCamera={(patch, commit) => {
              if (commit) {
                pushHistory();
                const hasKeys = keyframes.some(
                  (k) => k.targetKind === 'object' && k.targetId === '__camera__',
                );
                if ((autoKey || hasKeys) && !activeLayer?.locked) {
                  const f = Math.round(currentFrame);
                  const nextPos = patch.position ?? stageCamera.position;
                  if (patch.position) {
                    upsertMotionKeyframe(f, '__camera__', 'posX', nextPos[0]);
                    upsertMotionKeyframe(f, '__camera__', 'posY', nextPos[1]);
                    upsertMotionKeyframe(f, '__camera__', 'posZ', nextPos[2]);
                  }
                  if (patch.roll !== undefined) {
                    upsertMotionKeyframe(f, '__camera__', 'rotZ', patch.roll);
                  }
                }
              }
              setStageCamera((prev) => ({ ...prev, ...patch }));
            }}
            characterVisible={characterVisible}
            characterLocked={characterLocked}
            characterDimMode={characterDimMode}
            mographConfig={mographConfig}
            visualMode={visualMode}
            fps={fps}
            keyframes={keyframes}
            editorMode={editorMode}
            editTool={editTool}
            sceneGlobalSettings={sceneGlobalSettings}
            vfxSettings={vfxSettings}
            dynamicsSettings={dynamicsSettings}
            onBeginTransformDrag={handleBeginInteraction}
            onEndTransformDrag={handleEndInteraction}
            timelineExpanded={currentLayout.timelineExpanded}
            onToggleTimelineExpanded={() =>
              updateCurrentLayout({ timelineExpanded: !currentLayout.timelineExpanded })
            }
            onZoomPercentChange={setZoomPercent}
            onTriggerEventPlayTimeline={() => {
              setPlayDirection(1);
              setManualPoseOverride(null);
              setIsPlaying(true);
            }}
            onClearSceneSelection={() => {
              setSelectedMotionObjectId(null);
              setSelectedMographInOutliner(false);
              setSelectedCameraInOutliner(false);
              setActiveBone(null);
              setSelectedBones([]);
            }}
          />
        </main>

        {rightSideNode && (
          <div className="hidden lg:flex h-full shrink-0">
            {rightSideNode}
          </div>
        )}
      </div>

      {/* Mobile / Tablet Active Drawer (< lg) */}
      {mobilePanel !== 'viewport' && (
        <div className="lg:hidden fixed inset-x-2 top-[96px] bottom-[62px] z-35 flex flex-col">
          <div className="flex justify-end mb-1">
            <button
              type="button"
              onClick={() => setMobilePanel('viewport')}
              aria-label="Voltar ao viewport 3D"
              className="px-2.5 py-1 rounded-full studio-glass text-[10px] font-semibold text-text-primary flex items-center gap-1 shadow-md"
            >
              <X className="w-3 h-3" />
              <span>Fechar painel</span>
            </button>
          </div>
          <div className="flex-1 min-h-0 flex">
            {mobilePanel === 'left' && leftSideNode}
            {mobilePanel === 'right' && rightSideNode}
            {mobilePanel === 'timeline' && currentLayout.timeline && (
              <TimelineDock
                inMobileDrawer
                height={timelineHeight}
                onResizeHeight={setTimelineHeight}
                expanded={true}
                onToggleExpanded={() => setMobilePanel('viewport')}
                viewMode={timelineViewMode}
                onSetViewMode={setTimelineViewMode}
                timelineSourceMode={timelineSourceMode}
                onSetTimelineSourceMode={setTimelineSourceMode}
                currentFrame={currentFrame}
                totalFrames={totalFrames}
                startFrame={startFrame}
                endFrame={endFrame}
                fps={fps}
                isPlaying={isPlaying}
                autoKey={autoKey}
                playSettings={playSettings}
                onSetCurrentFrame={handleSetFrame}
                onSetStartEnd={(s, e) => {
                  setStartFrame(s);
                  setEndFrame(e);
                }}
                onSetFps={setFps}
                onTogglePlay={() => {
                  setPlayDirection(1);
                  setManualPoseOverride(null);
                  setIsPlaying((p) => !p);
                }}
                onPlayReverse={() => {
                  setPlayDirection(-1);
                  setManualPoseOverride(null);
                  setIsPlaying((p) => !p);
                }}
                onToggleAutoKey={() => setAutoKey((a) => !a)}
                onUpdatePlaySettings={(patch) =>
                  setPlaySettings((prev) => ({ ...prev, ...patch }))
                }
                canUndo={historyStack.past.length > 0}
                canRedo={historyStack.future.length > 0}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onClearAllKeys={() => {
                  pushHistory();
                  setKeyframes([]);
                  showToast('Cleared all keyframes');
                }}
                onMakeMyCopy={() => handleDownload('save-mine')}
                onShareLink={() => {
                  navigator.clipboard?.writeText(window.location.href);
                  showToast(translate('honest.shareLink.toast', preferences.language ?? 'pt-BR'));
                }}
                onInsertKey={handleKeyActiveTarget}
                onDeleteSelectedKeys={() => {
                  if (selectedKeyIds.length === 0) return;
                  pushHistory();
                  setKeyframes((prev) => prev.filter((k) => !selectedKeyIds.includes(k.id)));
                  setSelectedKeyIds([]);
                }}
                onCopyPose={() => {
                  setCopiedPose(mergePose(currentPose));
                  showToast('Pose copied');
                }}
                onPastePose={(flipped) => {
                  if (!copiedPose) return;
                  setManualPoseOverride(flipped ? mirrorPose(copiedPose) : copiedPose);
                  showToast(flipped ? 'Pasted flipped pose' : 'Pasted pose');
                }}
                onMirrorPose={(dir) => {
                  const next = mergePose(currentPose);
                  ALL_BONES.forEach((b) => {
                    if (
                      (dir === 'LtoR' && b.startsWith('Left')) ||
                      (dir === 'RtoL' && b.startsWith('Right'))
                    ) {
                      const target = BONE_MIRROR_MAP[b];
                      next[target] = {
                        pos: [-next[b].pos[0], next[b].pos[1], next[b].pos[2]],
                        rot: [next[b].rot[0], -next[b].rot[1], -next[b].rot[2]],
                        scale: [...next[b].scale],
                      };
                    }
                  });
                  setManualPoseOverride(next);
                  showToast(`Mirrored ${dir === 'LtoR' ? 'L → R' : 'R → L'}`);
                }}
                activeBone={activeBone}
                selectedBones={selectedBones}
                onSelectBone={(b) => handleSelectBone(b, false)}
                activeLayerId={activeLayerId}
                layers={layers}
                activeClip={activeClip}
                keyframes={keyframes}
                selectedKeyIds={selectedKeyIds}
                onSelectKeyIds={setSelectedKeyIds}
                onUpdateKeyframe={(id, patch) =>
                  setKeyframes((prev) => prev.map((k) => (k.id === id ? { ...k, ...patch } : k)))
                }
                onAddKeyframeAt={(frame, bone, channel, value) => {
                  if (activeLayer?.locked) {
                    showToast(`Camada "${activeLayer.name}" está bloqueada — desbloqueie para gravar keyframes.`);
                    return;
                  }
                  pushHistory();
                  upsertKeyframe(frame, bone, channel, value);
                }}
                tracks={tracks}
                strips={strips}
                selectedTrackId={selectedTrackId}
                selectedStripId={selectedStripId}
                onSelectTrack={setSelectedTrackId}
                onSelectStrip={setSelectedStripId}
                onAddTrack={() => {
                  const id = `track-${Date.now()}`;
                  setTracks((prev) => [
                    ...prev,
                    {
                      id,
                      name: `Track ${prev.length + 1}`,
                      muted: false,
                      solo: false,
                      weight: 1,
                      mask: createDefaultMask(true),
                    },
                  ]);
                }}
                onUpdateTrack={(id, patch) =>
                  setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))
                }
                onDeleteTrack={(id) => {
                  setTracks((prev) => prev.filter((t) => t.id !== id || t.isBase));
                  setStrips((prev) => prev.filter((s) => s.trackId !== id));
                  bumpRevisionOnly();
                }}
                onAddStrip={(clipId, trackId, sFrame) => {
                  const c = clips.find((cl) => cl.id === clipId);
                  if (!c) return;
                  pushHistory();
                  const id = `strip-${Date.now()}`;
                  setStrips((prev) => [
                    ...prev,
                    {
                      id,
                      clipId: c.id,
                      name: c.name,
                      startFrame: sFrame,
                      endFrame: sFrame + c.durationFrames,
                      trackId,
                      color: c.color,
                      blendIn: 4,
                      blendOut: 4,
                      clipIn: 0,
                      mirrored: false,
                      reversed: false,
                      speed: 1,
                      afterEnd: 'loop',
                    },
                  ]);
                  setSelectedStripId(id);
                  setActionConfirmedForModel(true);
                  setTimelineSourceMode('strips');
                }}
                onUpdateStrip={(id, patch) => {
                  setStrips((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
                  bumpRevisionOnly();
                }}
                onDeleteStrip={(id) => {
                  pushHistory();
                  setStrips((prev) => prev.filter((s) => s.id !== id));
                  setSelectedStripId(null);
                }}
                onSplitStripAtPlayhead={(id) => {
                  const st = strips.find((s) => s.id === id);
                  if (!st) return;
                  const splitF = Math.round(currentFrame);
                  if (splitF <= st.startFrame + 2 || splitF >= st.endFrame - 2) return;
                  pushHistory();
                  setStrips((prev) => [
                    ...prev.map((s) => (s.id === id ? { ...s, endFrame: splitF } : s)),
                    {
                      ...st,
                      id: `strip-${Date.now()}`,
                      startFrame: splitF,
                      clipIn: st.clipIn + (splitF - st.startFrame),
                    },
                  ]);
                }}
                onDuplicateStrip={(id) => {
                  const st = strips.find((s) => s.id === id);
                  if (!st) return;
                  pushHistory();
                  const len = st.endFrame - st.startFrame;
                  setStrips((prev) => [
                    ...prev,
                    { ...st, id: `strip-${Date.now()}`, startFrame: st.endFrame, endFrame: st.endFrame + len },
                  ]);
                }}
                allClips={clips}
                timelineSkillMode={timelineSkillMode}
                onSetTimelineSkillMode={(m) => {
                  setTimelineSkillMode(m);
                  setTimelineHeight(m === 'pro' ? 265 : 185);
                }}
                onAutoSmartBlend={handleAutoSmartBlend}
                footLock={!!playSettings.footLock}
                onToggleFootLock={() =>
                  setPlaySettings((prev) => ({ ...prev, footLock: !prev.footLock }))
                }
                onOpenShortcuts={() => setShortcutsOpen(true)}
                selectedMotionObject={selectedMotionObject}
                motionObjects={motionObjects}
                onSelectMotionObject={handleSelectMotionObject}
                onAddMotionKeyframeAt={(frame, objectId, channel, value) => {
                  if (activeLayer?.locked) {
                    showToast(`Camada "${activeLayer.name}" está bloqueada — desbloqueie para gravar keyframes.`);
                    return;
                  }
                  pushHistory();
                  upsertMotionKeyframe(frame, objectId, channel, value);
                }}
                onApplyEasingToSelectedKeys={handleApplyEasingToSelectedKeys}
              />
            )}
          </div>
        </div>
      )}

      {/* Mobile / Tablet Bottom Switcher (< lg) */}
      <nav
        aria-label="Alternar painéis móveis"
        className="lg:hidden fixed bottom-2 left-2 right-2 h-11 z-40 rounded-xl studio-glass px-1.5 grid grid-cols-4 gap-1 items-center"
      >
        {(
          [
            ['viewport', 'Viewport', Box],
            ['left', 'Estrutura', Layers],
            ['right', 'Biblioteca', BookOpen],
            ['timeline', 'Timeline', Film],
          ] as const
        ).map(([id, lbl, Icon]) => {
          const active = mobilePanel === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setMobilePanel((cur) => (cur === id && id !== 'viewport' ? 'viewport' : id))}
              className={`h-8 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                active
                  ? 'bg-accent-primary-muted text-accent-primary border border-accent-primary/40'
                  : 'text-text-secondary hover:text-text-strong hover:bg-surface-hover'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{lbl}</span>
            </button>
          );
        })}
      </nav>

      {/* 7. Timeline Dock (Desktop lg+) */}
      {currentLayout.timeline && editorMode !== 'preview' && (
        <div
          className="hidden lg:block shrink-0"
          style={{ '--left-w': `${leftWidth}px` } as React.CSSProperties}
        >
        <TimelineDock
          height={timelineHeight}
          onResizeHeight={setTimelineHeight}
          expanded={currentLayout.timelineExpanded}
          onToggleExpanded={() =>
            updateCurrentLayout({ timelineExpanded: !currentLayout.timelineExpanded })
          }
          viewMode={timelineViewMode}
          onSetViewMode={setTimelineViewMode}
          timelineSourceMode={timelineSourceMode}
          onSetTimelineSourceMode={setTimelineSourceMode}
          currentFrame={currentFrame}
          totalFrames={totalFrames}
          startFrame={startFrame}
          endFrame={endFrame}
          fps={fps}
          isPlaying={isPlaying}
          autoKey={autoKey}
          playSettings={playSettings}
          onSetCurrentFrame={handleSetFrame}
          onSetStartEnd={(s, e) => {
            setStartFrame(s);
            setEndFrame(e);
          }}
          onSetFps={setFps}
          onTogglePlay={() => {
            setPlayDirection(1);
            setManualPoseOverride(null);
            setIsPlaying((p) => !p);
          }}
          onPlayReverse={() => {
            setPlayDirection(-1);
            setManualPoseOverride(null);
            setIsPlaying((p) => !p);
          }}
          onToggleAutoKey={() => setAutoKey((a) => !a)}
          onUpdatePlaySettings={(patch) =>
            setPlaySettings((prev) => ({ ...prev, ...patch }))
          }
          canUndo={historyStack.past.length > 0}
          canRedo={historyStack.future.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onClearAllKeys={() => {
            pushHistory();
            setKeyframes([]);
            showToast('Cleared all keyframes');
          }}
          onMakeMyCopy={() => handleDownload('save-mine')}
          onShareLink={() => {
            navigator.clipboard?.writeText(window.location.href);
            showToast(translate('honest.shareLink.toast', preferences.language ?? 'pt-BR'));
          }}
          onInsertKey={handleKeyActiveTarget}
          onDeleteSelectedKeys={() => {
            if (selectedKeyIds.length === 0) return;
            pushHistory();
            setKeyframes((prev) => prev.filter((k) => !selectedKeyIds.includes(k.id)));
            setSelectedKeyIds([]);
          }}
          onCopyPose={() => {
            setCopiedPose(mergePose(currentPose));
            showToast('Pose copied');
          }}
          onPastePose={(flipped) => {
            if (!copiedPose) return;
            setManualPoseOverride(flipped ? mirrorPose(copiedPose) : copiedPose);
            showToast(flipped ? 'Pasted flipped pose' : 'Pasted pose');
          }}
          onMirrorPose={(dir) => {
            const next = mergePose(currentPose);
            ALL_BONES.forEach((b) => {
              if (
                (dir === 'LtoR' && b.startsWith('Left')) ||
                (dir === 'RtoL' && b.startsWith('Right'))
              ) {
                const target = BONE_MIRROR_MAP[b];
                next[target] = {
                  pos: [-next[b].pos[0], next[b].pos[1], next[b].pos[2]],
                  rot: [next[b].rot[0], -next[b].rot[1], -next[b].rot[2]],
                  scale: [...next[b].scale],
                };
              }
            });
            setManualPoseOverride(next);
            showToast(`Mirrored ${dir === 'LtoR' ? 'L → R' : 'R → L'}`);
          }}
          activeBone={activeBone}
          selectedBones={selectedBones}
          onSelectBone={(b) => handleSelectBone(b, false)}
          activeLayerId={activeLayerId}
          layers={layers}
          activeClip={activeClip}
          keyframes={keyframes}
          selectedKeyIds={selectedKeyIds}
          onSelectKeyIds={setSelectedKeyIds}
          onUpdateKeyframe={(id, patch) =>
            setKeyframes((prev) => prev.map((k) => (k.id === id ? { ...k, ...patch } : k)))
          }
          onAddKeyframeAt={(frame, bone, channel, value) => {
            if (activeLayer?.locked) {
              showToast(`Camada "${activeLayer.name}" está bloqueada — desbloqueie para gravar keyframes.`);
              return;
            }
            pushHistory();
            upsertKeyframe(frame, bone, channel, value);
          }}
          tracks={tracks}
          strips={strips}
          selectedTrackId={selectedTrackId}
          selectedStripId={selectedStripId}
          onSelectTrack={setSelectedTrackId}
          onSelectStrip={setSelectedStripId}
          onAddTrack={() => {
            const id = `track-${Date.now()}`;
            setTracks((prev) => [
              ...prev,
              {
                id,
                name: `Track ${prev.length + 1}`,
                muted: false,
                solo: false,
                weight: 1,
                mask: createDefaultMask(true),
              },
            ]);
          }}
          onUpdateTrack={(id, patch) =>
            setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))
          }
          onDeleteTrack={(id) => {
            setTracks((prev) => prev.filter((t) => t.id !== id || t.isBase));
            setStrips((prev) => prev.filter((s) => s.trackId !== id));
            bumpRevisionOnly();
          }}
          onAddStrip={(clipId, trackId, sFrame) => {
            const c = clips.find((cl) => cl.id === clipId);
            if (!c) return;
            pushHistory();
            const id = `strip-${Date.now()}`;
            setStrips((prev) => [
              ...prev,
              {
                id,
                clipId: c.id,
                name: c.name,
                startFrame: sFrame,
                endFrame: sFrame + c.durationFrames,
                trackId,
                color: c.color,
                blendIn: 4,
                blendOut: 4,
                clipIn: 0,
                mirrored: false,
                reversed: false,
                speed: 1,
                afterEnd: 'loop',
              },
            ]);
            setSelectedStripId(id);
            setActionConfirmedForModel(true);
            setTimelineSourceMode('strips');
          }}
          onUpdateStrip={(id, patch) => {
            setStrips((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
            bumpRevisionOnly();
          }}
          onDeleteStrip={(id) => {
            pushHistory();
            setStrips((prev) => prev.filter((s) => s.id !== id));
            setSelectedStripId(null);
          }}
          onSplitStripAtPlayhead={(id) => {
            const st = strips.find((s) => s.id === id);
            if (!st) return;
            const splitF = Math.round(currentFrame);
            if (splitF <= st.startFrame + 2 || splitF >= st.endFrame - 2) return;
            pushHistory();
            setStrips((prev) => [
              ...prev.map((s) => (s.id === id ? { ...s, endFrame: splitF } : s)),
              {
                ...st,
                id: `strip-${Date.now()}`,
                startFrame: splitF,
                clipIn: st.clipIn + (splitF - st.startFrame),
              },
            ]);
          }}
          onDuplicateStrip={(id) => {
            const st = strips.find((s) => s.id === id);
            if (!st) return;
            pushHistory();
            const len = st.endFrame - st.startFrame;
            setStrips((prev) => [
              ...prev,
              { ...st, id: `strip-${Date.now()}`, startFrame: st.endFrame, endFrame: st.endFrame + len },
            ]);
          }}
          allClips={clips}
          timelineSkillMode={timelineSkillMode}
          onSetTimelineSkillMode={(m) => {
            setTimelineSkillMode(m);
            setTimelineHeight(m === 'pro' ? 265 : 185);
          }}
          onAutoSmartBlend={handleAutoSmartBlend}
          footLock={!!playSettings.footLock}
          onToggleFootLock={() =>
            setPlaySettings((prev) => ({ ...prev, footLock: !prev.footLock }))
          }
          onOpenShortcuts={() => setShortcutsOpen(true)}
          selectedMotionObject={selectedMotionObject}
          motionObjects={motionObjects}
          onSelectMotionObject={handleSelectMotionObject}
          onAddMotionKeyframeAt={(frame, objectId, channel, value) => {
            if (activeLayer?.locked) {
              showToast(`Camada "${activeLayer.name}" está bloqueada — desbloqueie para gravar keyframes.`);
              return;
            }
            pushHistory();
            upsertMotionKeyframe(frame, objectId, channel, value);
          }}
          onApplyEasingToSelectedKeys={handleApplyEasingToSelectedKeys}
          storyboardMarkers={storyboardMarkers}
        />
        </div>
      )}

      {/* Modals */}
      <PreferencesModal
        open={prefsOpen}
        prefs={preferences}
        onUpdate={(patch) => setPreferences((prev) => ({ ...prev, ...patch }))}
        onClose={() => setPrefsOpen(false)}
      />

      <MaterialsModal
        character={editingMaterialsChar}
        onUpdateMaterial={(charId, matId, patch) =>
          setCharacters((prev) =>
            prev.map((c) =>
              c.id === charId
                ? {
                    ...c,
                    materials: c.materials.map((m) =>
                      m.id === matId ? { ...m, ...patch } : m,
                    ),
                  }
                : c,
            ),
          )
        }
        onFindTextures={(charId) => {
          setCharacters((prev) =>
            prev.map((c) =>
              c.id === charId
                ? {
                    ...c,
                    materials: c.materials.map((m) => ({ ...m, missingMaps: [] })),
                  }
                : c,
            ),
          );
          showToast('Matched textures from folder');
        }}
        onResetMaterial={(charId) => {
          const builtInChar = DEFAULT_CHARACTERS.find((dc) => dc.id === charId);
          setCharacters((prev) =>
            prev.map((c) => {
              if (c.id !== charId) return c;
              const resetMats = builtInChar
                ? builtInChar.materials.map((m) => ({
                    ...m,
                    missingMaps: [...m.missingMaps],
                  }))
                : c.materials.map((m, idx) => ({
                    ...m,
                    color: idx === 0 ? '#f1f5f9' : '#6d44b8',
                    roughness: 0.45,
                    metalness: 0.12,
                    surfaceType: 'opaque' as const,
                    renderFace: 'front' as const,
                    emissionEnabled: false,
                    missingMaps: [],
                  }));
              return { ...c, materials: resetMats };
            }),
          );
          showToast('Materiais restaurados ao padrão original do modelo');
        }}
        onClose={() => setMaterialsCharId(null)}
      />

      <NewAnimationModal
        open={newAnimOpen}
        onClose={() => setNewAnimOpen(false)}
        onCreate={(name, frames, startMode) => {
          const basePose = startMode === 'rest' ? createNeutralPose() : mergePose(currentPose);
          const created: AnimationClipDef = {
            id: `my-${Date.now()}`,
            name,
            category: 'Made here',
            durationFrames: frames,
            isUserClip: true,
            source: 'made',
            author: 'You',
            travels: false,
            loops: true,
            tags: ['custom', 'made-here'],
            color: '#00d8f6',
            evaluate: () => basePose,
          };
          setClips((prev) => [created, ...prev]);
          setActiveClipId(created.id);
          setActionConfirmedForModel(true);
          bumpRevisionOnly();
          setActiveRightTopTab('library');
          setActiveRightLibTab('animations');
          setStartFrame(0);
          setEndFrame(frames);
          setCurrentFrame(0);
          setKeyframes([]);
          setActiveLayerId('layer-base');
          showToast(`Created "${name}" (${frames} frames)`);
        }}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <CodeExportModal
        open={codeModalOpen}
        onClose={() => {
          setCodeModalOpen(false);
          setEditorMode('edit');
        }}
        projectName={currentProjectName}
        motionObjects={motionObjects}
        mographConfig={mographConfig}
        globalSettings={sceneGlobalSettings}
        dynamics={dynamicsSettings}
        markers={storyboardMarkers}
        totalFrames={totalFrames}
        fps={fps}
        onExportMographGlb={handleExportMographGlb}
        onExportBlenderZip={handleExportBlender53Zip}
        onCapturePng={handleCapturePng}
        isRecordingVideo={isRecordingVideo}
        onToggleVideoRecord={handleToggleVideoRecord}
      />

      <BoneMappingReviewModal
        open={Boolean(pendingBoneReview)}
        rawBvh={pendingBoneReview?.rawBvh ?? ''}
        report={pendingBoneReview?.report ?? null}
        targetCharacter={activeCharacter}
        promptLabel={pendingBoneReview?.prompt}
        onConfirmClip={(clip) => {
          setPendingBoneReview(null);
          setClips((prev) => [clip, ...prev]);
          setActiveClipId(clip.id);
          setEndFrame(Math.max(clip.durationFrames, 60));
          setCurrentFrame(0);
          setTimelineSourceMode('clip');
          setActionConfirmedForModel(true);
          bumpRevisionOnly();
          showToast(`Retarget revisado e aplicado (${clip.name})`);
        }}
        onCancel={() => setPendingBoneReview(null)}
      />

      <ExportReportModal
        open={Boolean(finalExportReport)}
        report={finalExportReport}
        onClose={() => setFinalExportReport(null)}
      />

      {/* Visible Pipeline Error Alert Banner (FASE 3) */}
      {pipelineError && (
        <div
          role="alert"
          className="fixed top-24 left-1/2 -translate-x-1/2 z-50 max-w-lg w-[92vw] px-3.5 py-2.5 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-xs shadow-xl flex items-start justify-between gap-3"
        >
          <div className="space-y-0.5 min-w-0">
            <div className="font-bold uppercase tracking-wide text-[10px]">
              [{pipelineError.stage} · {pipelineError.code}]
            </div>
            <div className="leading-snug">{pipelineError.message}</div>
          </div>
          <button
            type="button"
            onClick={() => setPipelineError(null)}
            aria-label={translate('pipeline.error.dismiss', preferences.language ?? 'pt-BR')}
            className="px-2 py-0.5 rounded bg-surface-button hover:bg-surface-hover text-text-primary text-[10px] shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {/* Global Drag & Drop Zone Overlay */}
      {dragOverlayActive && (
        <div className="fixed inset-0 z-50 bg-canvas/85 backdrop-blur-md border-2 border-dashed border-accent-primary flex flex-col items-center justify-center pointer-events-none">
          <div className="px-7 py-5 rounded-2xl studio-glass-popover border border-accent-primary/50 text-center max-w-md">
            <div className="text-sm font-bold text-accent-primary">
              Solte seu personagem (.glb, .fbx, .obj), .bvh, .hdr, .blend ou .alex3d.zip
            </div>
            <div className="text-xs text-text-secondary mt-1.5">
              Auto-Detecção de Topologia: esqueleto existente faz Auto-Retargeting; malha estática recebe marcadores IA e skinning instantâneo.
            </div>
          </div>
        </div>
      )}

      {/* Real-Time Auto-Rig & Skinning Progress Bar */}
      {autoImportProgress && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-50 w-96 p-4 rounded-2xl studio-glass-popover border border-accent-primary/50">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-semibold text-text-primary truncate">{autoImportProgress.fileName}</span>
            <span className="font-mono text-accent-primary">{autoImportProgress.percent}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-surface-recessed overflow-hidden">
            <div
              style={{ width: `${autoImportProgress.percent}%` }}
              className="h-full bg-accent-primary transition-all duration-200"
            />
          </div>
          <div className="text-[11px] text-text-secondary mt-2">{autoImportProgress.stageLabel}</div>
        </div>
      )}

      {/* Optional Post-Drop "Ajustar Rig" Banner with Heatmap Shortcut */}
      {recentlyAutoRiggedId && recentlyAutoRiggedId === activeCharacterId && !isRiggingActive && (
        <div className="fixed top-28 right-6 z-40 px-3.5 py-2 rounded-full studio-glass-popover border border-status-success-border flex items-center gap-2.5 text-xs">
          <span className="text-status-success-text font-medium">Auto-Rig pronto!</span>
          <button
            type="button"
            onClick={() => {
              setLook((prev) => ({ ...prev, weightHeatmap: true }));
              setRiggingCharId(recentlyAutoRiggedId);
              setRigStage('skeleton');
              setIsRiggingActive(true);
              setActiveLeftTab('setup');
              setActiveSetupSubTab('character');
            }}
            className="px-2.5 py-0.5 rounded-full bg-accent-primary-muted border border-accent-primary/50 text-accent-primary hover:bg-surface-active font-semibold transition-colors"
          >
            Ajustar Rig (Heatmap)
          </button>
          <button
            type="button"
            onClick={() => setRecentlyAutoRiggedId(null)}
            className="text-text-muted hover:text-text-strong px-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Subtle Toast Feedback */}
      {toastMsg && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded-full studio-glass-popover border border-accent-primary/50 text-xs text-accent-primary font-medium pointer-events-none transition-all duration-200 ease-out">
          {toastMsg}
        </div>
      )}
      </div>
    </I18nProvider>
  );
}
