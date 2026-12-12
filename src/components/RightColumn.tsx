import React, { useState } from 'react';
import {
  Activity,
  Anchor,
  Boxes,
  Camera,
  Check,
  ChevronDown,
  Copy,
  Crosshair,
  Diamond,
  Eye,
  Flame,
  GitBranch,
  Layers,
  LayoutGrid,
  Lightbulb,
  List,
  Lock,
  Move,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Shapes,
  Sliders,
  Sparkles,
  Spline as SplineIcon,
  Sun,
  Tag,
  Trash2,
  Type,
  Unlock,
  Zap,
} from 'lucide-react';
import { StudioSlider, getSliderFillStyle } from './StudioSlider';
import { MoGraphC4DPanel } from './MoGraphC4DPanel';
import { ALL_BONES, BONE_LABELS } from '../data/studioPresets';
import { PBR_MATERIAL_PRESETS, wouldCreateParentCycle } from '../engine/motionSceneEngine';
import type { MoGraphClonerConfig } from '../engine/mographEngine';
import { DEFAULT_VFX_SETTINGS } from '../vfx/MographVfxPass';
import { DEFAULT_MOGRAPH_DYNAMICS, type MographDynamicsSettings } from '../engine/wasmPhysicsBridge';
import { BUILTIN_MOGRAPH_PRESETS, type MographAnimationPreset } from '../library/animationPresets';
import {
  AdjustSettings,
  AnimationClipDef,
  AnimationSet,
  BoneName,
  CharacterAsset,
  GridPlaneMode,
  MotionLightKind,
  MotionObjectNode,
  MotionShapeKind,
  PbrMaterialPresetId,
  PoseData,
  PosePreset,
  PreferencesState,
  RigControlVisibility,
  RigSettings,
  RightAnimateTab,
  RightLibraryTab,
  RightTopTab,
  SceneGlobalSettings,
  StageCameraSettings,
  TransformMode,
  TransformSpace,
  VfxSettings,
  WorkspaceLayoutState,
} from '../types/studio';

interface RightColumnProps {
  width: number;
  onResizeWidth: (w: number) => void;
  activeRightTopTab: RightTopTab;
  onSetActiveRightTopTab: (t: RightTopTab) => void;
  activeRightLibTab: RightLibraryTab;
  onSetActiveRightLibTab: (t: RightLibraryTab) => void;
  layout: WorkspaceLayoutState;
  // Transform
  activeBone: BoneName | null;
  pose: PoseData;
  onUpdateBoneTransform: (
    bone: BoneName,
    patch: { pos?: [number, number, number]; rot?: [number, number, number]; scale?: [number, number, number] },
    commit?: boolean,
  ) => void;
  onResetBoneTransform: (bone: BoneName, kind: 'all' | 'pos' | 'rot' | 'scale') => void;
  onKeyBoneTransform: (bone: BoneName) => void;
  transformMode: TransformMode;
  onSetTransformMode: (m: TransformMode) => void;
  transformSpace: TransformSpace;
  onSetTransformSpace: (s: TransformSpace) => void;
  // Rig & Adjust
  rigSettings: RigSettings;
  onUpdateRigSettings: (patch: Partial<RigSettings>) => void;
  onResetAllRig: () => void;
  adjustSettings: AdjustSettings;
  onUpdateAdjustSettings: (patch: Partial<AdjustSettings>) => void;
  onResetAllAdjust: () => void;
  preferences: PreferencesState;
  activeLayerName?: string;
  activeLayerLocked?: boolean;
  // Integrated Animation Sets & Active Clip in Animate
  activeClip?: AnimationClipDef;
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  animationSets: AnimationSet[];
  activeSetId: string;
  characters: CharacterAsset[];
  onSelectSet: (id: string) => void;
  onCreateSet: () => void;
  onUpdateSet: (id: string, patch: Partial<AnimationSet>) => void;
  onDeleteSet: (id: string) => void;
  onAddCurrentClipToSet: () => void;
  onSendSetToStrips: () => void;
  // Library: Animations
  allClips: AnimationClipDef[];
  activeClipId: string;
  onPlayClip: (id: string) => void;
  onHoverPreviewClip?: (clipId: string | null) => void;
  tickedClipIds: string[];
  onToggleTickClip: (id: string) => void;
  onDeleteUserClip: (id: string) => void;
  // Library: Poses
  poses: PosePreset[];
  onApplyPosePreset: (preset: PosePreset) => void;
  onSaveCurrentPose: (kind: 'body' | 'hand') => void;
  // Enhanced Ajustes & Timeline Integration
  appliedClipIds?: string[];
  footLock?: boolean;
  onToggleFootLock?: () => void;
  onAutoSmartBlend?: () => void;
  onApplyAdjustments?: () => void;
  // AL Motion & MoGraph Integration
  motionObjects?: MotionObjectNode[];
  selectedMotionObjectId?: string | null;
  onSelectMotionObject?: (id: string | null) => void;
  onUpdateMotionObject?: (id: string, patch: Partial<MotionObjectNode>, commit?: boolean) => void;
  onDeleteMotionObject?: (id: string) => void;
  onDuplicateMotionObject?: (id: string) => void;
  onBeginSliderScrub?: () => void;
  onEndSliderScrub?: () => void;
  onKeyMotionObject?: (id: string) => void;
  onResetMotionObjectTransform?: (id: string) => void;
  selectedCameraInOutliner?: boolean;
  stageCamera?: StageCameraSettings;
  onUpdateStageCamera?: (patch: Partial<StageCameraSettings>, commit?: boolean) => void;
  onKeyStageCamera?: () => void;
  onResetStageCameraTransform?: () => void;
  selectedMographInOutliner?: boolean;
  mographConfig?: MoGraphClonerConfig;
  onUpdateMographConfig?: (patch: Partial<MoGraphClonerConfig>, commit?: boolean) => void;
  onKeyMograph?: () => void;
  onResetMographTransform?: () => void;
  onResetMographConfig?: () => void;
  onClearSceneSelection?: () => void;
  sceneGlobalSettings?: SceneGlobalSettings;
  onUpdateSceneGlobalSettings?: (patch: Partial<SceneGlobalSettings>) => void;
  vfxSettings?: VfxSettings;
  onUpdateVfxSettings?: (patch: Partial<VfxSettings>) => void;
  dynamicsSettings?: MographDynamicsSettings;
  onUpdateDynamicsSettings?: (patch: Partial<MographDynamicsSettings>) => void;
  presetsList?: MographAnimationPreset[];
  onApplyAnimationPreset?: (preset: MographAnimationPreset) => void;
  onSaveCustomPreset?: (name: string) => void;
  onOpenPearlShelf?: () => void;
  onOpenRigPicker?: () => void;
  requestedAnimateSubTab?: RightAnimateTab | null;
  onClearRequestedAnimateSubTab?: () => void;
}

export const RightColumn: React.FC<RightColumnProps> = (props) => {
  const {
    width,
    onResizeWidth,
    activeRightTopTab,
    onSetActiveRightTopTab,
    activeRightLibTab,
    onSetActiveRightLibTab,
    layout,
    activeBone,
    pose,
    onUpdateBoneTransform,
    onResetBoneTransform,
    onKeyBoneTransform,
    transformMode,
    onSetTransformMode,
    transformSpace,
    onSetTransformSpace,
    rigSettings,
    onUpdateRigSettings,
    onResetAllRig,
    adjustSettings,
    onUpdateAdjustSettings,
    onResetAllAdjust,
    preferences,
    activeLayerName,
    activeLayerLocked,
    activeClip,
    isPlaying,
    onTogglePlay,
    animationSets,
    activeSetId,
    characters,
    onSelectSet,
    onCreateSet,
    onUpdateSet,
    onDeleteSet,
    onAddCurrentClipToSet,
    onSendSetToStrips,
    allClips,
    activeClipId,
    onPlayClip,
    onHoverPreviewClip,
    tickedClipIds,
    onToggleTickClip,
    onDeleteUserClip,
    poses,
    onApplyPosePreset,
    onSaveCurrentPose,
    appliedClipIds = [],
    footLock = false,
    onToggleFootLock,
    onAutoSmartBlend,
    onApplyAdjustments,
    motionObjects = [],
    selectedMotionObjectId = null,
    onUpdateMotionObject,
    onDeleteMotionObject,
    onDuplicateMotionObject,
    onBeginSliderScrub,
    onEndSliderScrub,
    onKeyMotionObject,
    onResetMotionObjectTransform,
    selectedCameraInOutliner = false,
    stageCamera,
    onUpdateStageCamera,
    onKeyStageCamera,
    onResetStageCameraTransform,
    selectedMographInOutliner = false,
    mographConfig,
    onUpdateMographConfig,
    onKeyMograph,
    onResetMographTransform,
    onResetMographConfig,
    sceneGlobalSettings,
    onUpdateSceneGlobalSettings,
    vfxSettings = DEFAULT_VFX_SETTINGS,
    onUpdateVfxSettings,
    dynamicsSettings = DEFAULT_MOGRAPH_DYNAMICS,
    onUpdateDynamicsSettings,
    presetsList = BUILTIN_MOGRAPH_PRESETS,
    onApplyAnimationPreset,
    onSaveCustomPreset,
    onOpenPearlShelf,
    onOpenRigPicker,
    requestedAnimateSubTab,
    onClearRequestedAnimateSubTab,
  } = props;

  const [midTab, setMidTab] = useState<RightAnimateTab>('transform');
  const [rigMoreOpen, setRigMoreOpen] = useState(false);
  const [setCharGalleryOpen, setSetCharGalleryOpen] = useState(false);
  const [customPresetName, setCustomPresetName] = useState('');
  const [adjustBodyMask, setAdjustBodyMask] = useState<Record<string, boolean>>({
    upper: true,
    lower: true,
    arms: true,
  });
  const activeSet = animationSets.find((s) => s.id === activeSetId) ?? animationSets[0];
  const selectedMotionObj =
    motionObjects.find((m) => m.id === selectedMotionObjectId) ?? null;

  React.useEffect(() => {
    if (requestedAnimateSubTab) {
      setMidTab(requestedAnimateSubTab);
      onClearRequestedAnimateSubTab?.();
    }
  }, [requestedAnimateSubTab, onClearRequestedAnimateSubTab]);

  // Library state
  const [libScope, setLibScope] = useState<'library' | 'recent' | 'mine'>('library');
  const [libSearch, setLibSearch] = useState('');
  const [tagsOpen, setTagsOpen] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [libViewMode, setLibViewMode] = useState<'grid' | 'list'>('grid');
  const [thumbSize, setThumbSize] = useState<number>(2);
  const [poseKind, setPoseKind] = useState<'body' | 'hand'>('body');

  const visibleLibTabs = (
    [
      ['animations', 'MOVIMENTOS'],
      ['poses', 'POSES'],
    ] as [RightLibraryTab, string][]
  ).filter(([k]) => layout.libraryItems[k]);

  const effectiveLibTab = layout.libraryItems[activeRightLibTab]
    ? activeRightLibTab
    : visibleLibTabs[0]?.[0] ?? 'animations';

  const activeBoneTransform = activeBone ? pose[activeBone] : null;

  const recentSeedIds = new Set([
    activeClipId,
    ...appliedClipIds,
    'clip-crouch-idle',
    'clip-jab',
    'clip-chest-open',
    'clip-climb-up',
    'clip-dance-loop',
    'clip-farm-harvest',
  ]);

  const allClipTags = Array.from(new Set(allClips.flatMap((c) => c.tags))).sort();
  const scopedClips = allClips.filter((c) => {
    if (libScope === 'mine') return c.isUserClip;
    if (libScope === 'recent') return c.isUserClip || recentSeedIds.has(c.id);
    return !c.isUserClip;
  });
  const filteredClips = scopedClips.filter((c) => {
    if (
      libSearch &&
      !c.name.toLowerCase().includes(libSearch.toLowerCase()) &&
      !c.category.toLowerCase().includes(libSearch.toLowerCase()) &&
      !c.tags.some((t) => t.toLowerCase().includes(libSearch.toLowerCase()))
    ) {
      return false;
    }
    if (selectedTags.length > 0 && !selectedTags.every((t) => c.tags.includes(t))) {
      return false;
    }
    return true;
  });

  const toggleRigControlVis = (k: keyof RigControlVisibility) => {
    onUpdateRigSettings({
      showControls: { ...rigSettings.showControls, [k]: !rigSettings.showControls[k] },
    });
  };

  const detectedLimb = activeBone?.startsWith('LeftUpperArm') ||
    activeBone?.startsWith('LeftForearm') ||
    activeBone?.startsWith('LeftHand')
    ? 'Left arm'
    : activeBone?.startsWith('RightUpperArm') ||
        activeBone?.startsWith('RightForearm') ||
        activeBone?.startsWith('RightHand')
      ? 'Right arm'
      : activeBone?.startsWith('LeftThigh') ||
          activeBone?.startsWith('LeftShin') ||
          activeBone?.startsWith('LeftFoot')
        ? 'Left leg'
        : activeBone?.startsWith('RightThigh') ||
            activeBone?.startsWith('RightShin') ||
            activeBone?.startsWith('RightFoot')
          ? 'Right leg'
          : null;

  return (
    <aside
      style={{ '--panel-w': `${width}px` } as React.CSSProperties}
      className="relative w-full lg:w-[var(--panel-w)] shrink-0 h-full bg-[#1E1E20] lg:border-l border-white/[0.08] overflow-hidden flex flex-col select-none transition-all duration-200 ease-out"
    >
      {/* Left Resize Edge */}
      <div
        onMouseDown={(e) => {
          const startX = e.clientX;
          const startW = width;
          const onMove = (ev: MouseEvent) => {
            onResizeWidth(Math.max(230, Math.min(420, startW - (ev.clientX - startX))));
          };
          const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
          };
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        }}
        onDoubleClick={() => onResizeWidth(260)}
        title="Arraste para redimensionar · Duplo clique para 260px"
        className="hidden lg:block absolute top-0 left-0 w-1 h-full cursor-col-resize hover:bg-sky-400/50 transition-colors z-10"
      />

      {/* Top Tabs: Inspetor | Biblioteca | MoGraph */}
      <div className="p-1.5 border-b border-white/[0.08] bg-[#1C1C1E] grid grid-cols-3 gap-1 shrink-0">
        {layout.library && (
          <button
            type="button"
            data-testid="right-tab-library"
            onClick={() => onSetActiveRightTopTab('library')}
            className={`h-8 text-[11.5px] font-semibold flex items-center justify-center rounded-xl transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
              activeRightTopTab === 'library'
                ? 'bg-[#141c26] text-white border border-white/[0.1] shadow-sm'
                : 'text-[#64748b] hover:text-[#cbd5e1] hover:bg-white/[0.03] border border-transparent'
            }`}
          >
            <span>Biblioteca</span>
          </button>
        )}
        {layout.animate && (
          <button
            type="button"
            data-testid="right-tab-animate"
            onClick={() => onSetActiveRightTopTab('animate')}
            className={`h-8 text-[11.5px] font-semibold flex items-center justify-center rounded-xl transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
              activeRightTopTab === 'animate'
                ? 'bg-[#141c26] text-white border border-white/[0.1] shadow-sm'
                : 'text-[#64748b] hover:text-[#cbd5e1] hover:bg-white/[0.03] border border-transparent'
            }`}
          >
            <span>Ajustes</span>
          </button>
        )}
        {mographConfig && onUpdateMographConfig && onResetMographConfig && (
          <button
            type="button"
            data-testid="right-tab-mograph"
            onClick={() => onSetActiveRightTopTab('mograph')}
            className={`h-8 text-[11.5px] font-semibold flex items-center justify-center gap-1 rounded-xl transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
              activeRightTopTab === 'mograph'
                ? 'bg-[#0f222d] text-cyan-300 border border-cyan-500/35 shadow-sm'
                : 'text-[#64748b] hover:text-cyan-200 hover:bg-white/[0.03] border border-transparent'
            }`}
          >
            <Boxes className="w-3.5 h-3.5 shrink-0" />
            <span>MoGraph</span>
          </button>
        )}
      </div>

      {/* ANIMATE MODE */}
      {activeRightTopTab === 'animate' && layout.animate && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Active Clip & Animation Set Quick Bridge */}
          {activeClip && (
            <div className="px-2.5 py-1.5 border-b border-border-hairline bg-surface-subtle/50 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                {onTogglePlay && (
                  <button
                    type="button"
                    aria-label={isPlaying ? 'Pausar animação' : 'Reproduzir animação'}
                    onClick={onTogglePlay}
                    title={isPlaying ? 'Pausar animação' : 'Reproduzir animação'}
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      isPlaying
                        ? 'bg-accent-primary text-text-on-accent'
                        : 'bg-surface-hover text-text-primary hover:bg-surface-button'
                    }`}
                  >
                    {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  </button>
                )}
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-text-strong truncate">
                    {activeClip.name}
                  </div>
                  <div className="text-[9px] font-mono text-text-muted">
                    {activeClip.durationFrames}f · {activeClip.travels ? 'Travels' : 'In-place'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onAddCurrentClipToSet}
                  title={`Adicionar "${activeClip.name}" ao set ativo`}
                  className="px-2 py-0.5 rounded-full bg-accent-primary-muted hover:bg-accent-primary/25 border border-accent-primary/35 text-[10px] font-semibold text-accent-primary flex items-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <Plus className="w-3 h-3" />
                  <span>Set</span>
                </button>
                {activeSet && (
                  <button
                    type="button"
                    onClick={() => setMidTab('animations')}
                    title="Abrir Animation Sets integrados no Animate"
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-mono transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      midTab === 'animations'
                        ? 'bg-accent-purple-bg border-accent-purple-border text-accent-purple-text'
                        : 'bg-surface-subtle border-border-subtle text-text-secondary hover:text-text-strong'
                    }`}
                  >
                    {activeSet.name} ({activeSet.items.length})
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex-1 flex flex-col min-h-0 overflow-hidden text-xs">
            {/* 6 Focused Sub-tabs separating Transform, Postura, Rig, Material, Efeito & Sets */}
            {(layout.animateItems.transform !== false ||
              layout.animateItems.adjust ||
              layout.animateItems.rig ||
              layout.animateItems.material !== false ||
              layout.animateItems.effect ||
              layout.animateItems.animations !== false) && (
              <div className="p-2.5 flex-1 flex flex-col min-h-0 overflow-y-auto space-y-2.5 custom-scrollbar">
                <div className="grid grid-cols-3 gap-1 bg-surface-input p-1 rounded-xl border border-border-panel shrink-0">
                  <button
                    type="button"
                    data-testid="right-subtab-transform"
                    onClick={() => setMidTab('transform')}
                    className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      midTab === 'transform'
                        ? 'bg-surface-tab-active text-accent-primary-text shadow-xs'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    <Move className="w-3 h-3 shrink-0" />
                    <span>Transform</span>
                  </button>
                  <button
                    type="button"
                    data-testid="right-subtab-adjust"
                    onClick={() => setMidTab('adjust')}
                    className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      midTab === 'adjust'
                        ? 'bg-surface-tab-active text-accent-primary-text shadow-xs'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    <Sliders className="w-3 h-3 shrink-0" />
                    <span>Postura</span>
                  </button>
                  <button
                    type="button"
                    data-testid="right-subtab-rig"
                    onClick={() => setMidTab('rig')}
                    className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      midTab === 'rig'
                        ? 'bg-surface-tab-active text-accent-primary-text shadow-xs'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    <Crosshair className="w-3 h-3 shrink-0" />
                    <span>Rig</span>
                  </button>
                  <button
                    type="button"
                    data-testid="right-subtab-material"
                    onClick={() => setMidTab('material')}
                    className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      midTab === 'material'
                        ? 'bg-surface-tab-active text-accent-primary-text shadow-xs'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    <Palette className="w-3 h-3 shrink-0" />
                    <span>Material</span>
                  </button>
                  <button
                    type="button"
                    data-testid="right-subtab-effect"
                    onClick={() => setMidTab('effect')}
                    className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      midTab === 'effect'
                        ? 'bg-surface-tab-active text-accent-primary-text shadow-xs'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>Efeito</span>
                  </button>
                  <button
                    type="button"
                    data-testid="right-subtab-animations"
                    onClick={() => setMidTab('animations')}
                    className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      midTab === 'animations'
                        ? 'bg-surface-tab-active text-accent-primary-text shadow-xs'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    <Layers className="w-3 h-3 shrink-0" />
                    <span>Sets</span>
                  </button>
                </div>

                {midTab === 'rig' ? (
                  <div className="space-y-2.5">
                    {onOpenRigPicker && (
                      <button
                        type="button"
                        onClick={onOpenRigPicker}
                        className="w-full py-1.5 px-2.5 rounded-lg bg-[#121a24] hover:bg-[#182433] border border-cyan-500/30 text-cyan-300 text-[11px] font-semibold flex items-center justify-between transition-colors"
                      >
                        <span>Abrir Rig Picker (Mapa do Esqueleto)</span>
                        <span className="text-[10px] font-mono text-cyan-400">71 joints →</span>
                      </button>
                    )}
                    <div>
                      <div className="text-[10px] text-text-muted mb-1">Show Controls</div>
                      <div className="grid grid-cols-3 gap-1 text-[10px]">
                        {(
                          [
                            ['torso', 'Torso'],
                            ['fkRings', 'FK Rings'],
                            ['root', 'Root'],
                            ['leftArmIK', 'L Arm IK'],
                            ['rightArmIK', 'R Arm IK'],
                            ['poles', 'Poles'],
                            ['leftLegIK', 'L Leg IK'],
                            ['rightLegIK', 'R Leg IK'],
                            ['leftFingers', 'Fingers'],
                          ] as [keyof RigControlVisibility, string][]
                        ).map(([k, lbl]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => toggleRigControlVis(k)}
                            className={`py-1 rounded border ${
                              rigSettings.showControls[k]
                                ? 'bg-accent-primary/20 border-accent-primary/40 text-accent-primary-text'
                                : 'bg-surface-elevated border-border-panel text-text-faint'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Limb IK / FK */}
                    <div className="space-y-2 border-t border-border-panel pt-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-text-muted">
                          {preferences.onlySelectedLimb && detectedLimb
                            ? `Selected: ${detectedLimb}`
                            : 'Limbs IK / FK'}
                        </span>
                        <button type="button" onClick={onResetAllRig} className="text-[10px] text-accent-primary-text hover:underline">
                          Reset all
                        </button>
                      </div>

                      {(
                        [
                          ['leftArmIK', 'leftArmBlend', 'leftArmFollow', 'Left Arm'],
                          ['rightArmIK', 'rightArmBlend', 'rightArmFollow', 'Right Arm'],
                          ['leftLegIK', 'leftLegBlend', 'leftLegFollow', 'Left Leg'],
                          ['rightLegIK', 'rightLegBlend', 'rightLegFollow', 'Right Leg'],
                        ] as const
                      )
                        .filter(([, , , lbl]) => {
                          if (!preferences.onlySelectedLimb || !detectedLimb) return true;
                          return lbl.toLowerCase() === detectedLimb.toLowerCase();
                        })
                        .map(([ikKey, blendKey, followKey, label]) => (
                          <div key={ikKey} className="p-1.5 rounded bg-surface-elevated border border-border-panel space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-medium text-text-primary">{label}</span>
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={rigSettings[followKey]}
                                  onChange={(e) =>
                                    onUpdateRigSettings({ [followKey]: e.target.value as 'Root' | 'Hips' })
                                  }
                                  className="px-1 py-0.5 rounded bg-surface-input border border-border-control text-[10px]"
                                >
                                  <option value="Root">Follow: Root</option>
                                  <option value="Hips">Follow: Hips</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateRigSettings({
                                      [ikKey]: !rigSettings[ikKey],
                                      [blendKey]: !rigSettings[ikKey] ? 1 : 0,
                                    })
                                  }
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    rigSettings[ikKey]
                                      ? 'bg-accent-solid text-text-on-accent'
                                      : 'bg-surface-button text-text-secondary'
                                  }`}
                                >
                                  {rigSettings[ikKey] ? 'IK' : 'FK'}
                                </button>
                              </div>
                            </div>
                            {preferences.workflow === 'complex' && (
                              <div className="flex items-center gap-2 text-[10px]">
                                <span className="text-text-faint">FK</span>
                                <input
                                  type="range"
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  value={rigSettings[blendKey]}
                                  style={getSliderFillStyle(rigSettings[blendKey], 0, 1)}
                                  onChange={(e) =>
                                    onUpdateRigSettings({
                                      [blendKey]: Number(e.target.value),
                                      [ikKey]: Number(e.target.value) > 0.5,
                                    })
                                  }
                                  className="studio-slider flex-1"
                                />
                                <span className="text-accent-primary font-mono tabular-nums">
                                  {Math.round(rigSettings[blendKey] * 100)}%
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                    </div>

                    <div className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
                          Física dos Braços
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRigSettings({
                              armPhysics: {
                                ...rigSettings.armPhysics,
                                enabled: !rigSettings.armPhysics.enabled,
                              },
                            })
                          }
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all ${
                            rigSettings.armPhysics.enabled
                              ? 'bg-accent-primary text-text-on-accent'
                              : 'bg-surface-hover text-text-muted'
                          }`}
                        >
                          {rigSettings.armPhysics.enabled ? 'ATIVO' : 'OFF'}
                        </button>
                      </div>

                      {rigSettings.armPhysics.enabled && (
                        <div className="space-y-2 pt-0.5">
                          <StudioSlider
                            label="Rigidez (Stiffness)"
                            value={rigSettings.armPhysics.stiffness}
                            min={0.05}
                            max={1}
                            step={0.05}
                            precision={2}
                            onChange={(v) =>
                              onUpdateRigSettings({
                                armPhysics: { ...rigSettings.armPhysics, stiffness: v },
                              })
                            }
                            onDoubleClick={() =>
                              onUpdateRigSettings({
                                armPhysics: { ...rigSettings.armPhysics, stiffness: 0.62 },
                              })
                            }
                          />
                          <StudioSlider
                            label="Amortecimento"
                            value={rigSettings.armPhysics.damping}
                            min={0.1}
                            max={1}
                            step={0.05}
                            precision={2}
                            onChange={(v) =>
                              onUpdateRigSettings({
                                armPhysics: { ...rigSettings.armPhysics, damping: v },
                              })
                            }
                            onDoubleClick={() =>
                              onUpdateRigSettings({
                                armPhysics: { ...rigSettings.armPhysics, damping: 0.76 },
                              })
                            }
                          />
                          <StudioSlider
                            label="Gravidade Braços"
                            value={rigSettings.armPhysics.gravityScale}
                            min={0}
                            max={1.5}
                            step={0.05}
                            unit="×"
                            precision={2}
                            onChange={(v) =>
                              onUpdateRigSettings({
                                armPhysics: { ...rigSettings.armPhysics, gravityScale: v },
                              })
                            }
                            onDoubleClick={() =>
                              onUpdateRigSettings({
                                armPhysics: { ...rigSettings.armPhysics, gravityScale: 0.35 },
                              })
                            }
                          />

                          <div className="grid grid-cols-2 gap-1.5 pt-0.5 text-[10px]">
                            {(
                              [
                                ['bodyCollision', 'Colisão Corpo'],
                                ['envCollision', 'Colisão Ambiente'],
                                ['jointConstraints', 'Limites Articulares'],
                                ['showColliders', 'Ver Colisores'],
                              ] as const
                            ).map(([field, lbl]) => {
                              const active = rigSettings.armPhysics[field];
                              return (
                                <button
                                  key={field}
                                  onClick={() =>
                                    onUpdateRigSettings({
                                      armPhysics: {
                                        ...rigSettings.armPhysics,
                                        [field]: !active,
                                      },
                                    })
                                  }
                                  className={`px-2 py-1 rounded-lg border text-left transition-all ${
                                    active
                                      ? 'bg-accent-primary-muted border-accent-primary/40 text-accent-primary-text'
                                      : 'bg-surface-subtle border-border-subtle text-text-muted hover:text-text-primary'
                                  }`}
                                >
                                  {lbl}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setRigMoreOpen(!rigMoreOpen)}
                      className="text-[10px] text-text-muted hover:text-text-strong flex items-center gap-1 transition-colors"
                    >
                      <Sliders className="w-3 h-3" />
                      <span>{rigMoreOpen ? '▾ Hide More' : '▸ More (Debug & Reach)'}</span>
                    </button>
                    {rigMoreOpen && (
                      <div className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle space-y-2 text-[11px]">
                        <label className="flex items-center justify-between cursor-pointer">
                          <span>Debug IK chains</span>
                          <input
                            type="checkbox"
                            checked={rigSettings.debugChains}
                            onChange={() =>
                              onUpdateRigSettings({ debugChains: !rigSettings.debugChains })
                            }
                          />
                        </label>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-text-muted">Reach</span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={rigSettings.reach}
                            style={getSliderFillStyle(rigSettings.reach, 0, 1)}
                            onChange={(e) =>
                              onUpdateRigSettings({ reach: Number(e.target.value) })
                            }
                            className="studio-slider flex-1"
                          />
                          <span className="font-mono tabular-nums text-[10px] text-accent-primary">
                            {rigSettings.reach.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                ) : midTab === 'transform' ? (
                  /* TRANSFORM TAB: Bone Controls OR Object / Light / Camera Transform + Ponto Âncora + Parentesco */
                  <div className="space-y-3" data-testid="right-transform-panel">
                    {activeBone && activeBoneTransform ? (
                      <div className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[11px] font-semibold text-text-strong truncate">
                              {BONE_LABELS[activeBone]}
                            </span>
                            {activeLayerName && (
                              <span
                                title="Camada ativa no Outliner"
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-mono border ${
                                  activeLayerLocked
                                    ? 'bg-status-warning-bg border-status-warning-border text-status-warning-text'
                                    : 'bg-accent-primary/10 border-accent-primary/30 text-accent-primary'
                                }`}
                              >
                                {activeLayerLocked && <Lock className="w-2.5 h-2.5" />}
                                {activeLayerName}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label="Key bone"
                              onClick={() => onKeyBoneTransform(activeBone)}
                              title="Marcar Keyframe (K)"
                              className="p-1 rounded bg-surface-control hover:text-accent-primary-text text-status-warning"
                            >
                              <Diamond className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              aria-label="Reset all transforms"
                              onClick={() => onResetBoneTransform(activeBone, 'all')}
                              title="Resetar transform do osso"
                              className="p-1 rounded bg-surface-control hover:text-text-strong text-text-muted"
                            >
                              <RotateCcw className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] text-text-muted">
                            <span>Rotação (°)</span>
                            <button
                              type="button"
                              onClick={() => onResetBoneTransform(activeBone, 'rot')}
                              className="hover:text-accent-primary"
                            >
                              ↺
                            </button>
                          </div>
                          {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                            <StudioSlider
                              key={`rot-${axis}`}
                              label="Rot"
                              accentLabel={axis}
                              labelClassName={`flex items-center gap-1.5 font-medium ${
                                idx === 0 ? 'text-status-danger' : idx === 1 ? 'text-status-success' : 'text-status-info'
                              }`}
                              value={Math.round(activeBoneTransform.rot[idx] * 10) / 10}
                              min={-180}
                              max={180}
                              step={0.5}
                              unit="°"
                              precision={1}
                              onScrubStart={onBeginSliderScrub}
                              onScrubEnd={onEndSliderScrub}
                              onChange={(val) => {
                                const next = [...activeBoneTransform.rot] as [number, number, number];
                                next[idx] = val;
                                onUpdateBoneTransform(activeBone, { rot: next }, false);
                              }}
                              onDoubleClick={() => {
                                const next = [...activeBoneTransform.rot] as [number, number, number];
                                next[idx] = 0;
                                onUpdateBoneTransform(activeBone, { rot: next }, true);
                              }}
                            />
                          ))}
                        </div>

                        <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
                          <div className="flex items-center justify-between text-[10px] text-text-muted">
                            <span>Posição (cm)</span>
                            <button
                              type="button"
                              onClick={() => onResetBoneTransform(activeBone, 'pos')}
                              className="hover:text-accent-primary"
                            >
                              ↺
                            </button>
                          </div>
                          {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                            <StudioSlider
                              key={`pos-${axis}`}
                              label="Pos"
                              accentLabel={axis}
                              labelClassName={`flex items-center gap-1 font-medium ${
                                idx === 0 ? 'text-status-danger' : idx === 1 ? 'text-status-success' : 'text-status-info'
                              }`}
                              value={Math.round(activeBoneTransform.pos[idx] * 1000) / 10}
                              min={-150}
                              max={150}
                              step={0.5}
                              unit=" cm"
                              precision={1}
                              onScrubStart={onBeginSliderScrub}
                              onScrubEnd={onEndSliderScrub}
                              onChange={(val) => {
                                const next = [...activeBoneTransform.pos] as [number, number, number];
                                next[idx] = val / 100;
                                onUpdateBoneTransform(activeBone, { pos: next }, false);
                              }}
                              onDoubleClick={() => {
                                const next = [...activeBoneTransform.pos] as [number, number, number];
                                next[idx] = 0;
                                onUpdateBoneTransform(activeBone, { pos: next }, true);
                              }}
                            />
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => onSetTransformMode('translate')}
                            className={`flex-1 py-1 rounded-full border text-[10px] flex items-center justify-center gap-1 ${
                              transformMode === 'translate'
                                ? 'bg-accent-primary-muted border-accent-primary/50 text-accent-primary'
                                : 'bg-surface-subtle border-border-subtle text-text-secondary hover:bg-surface-hover'
                            }`}
                          >
                            <Move className="w-3 h-3" /> Mover
                          </button>
                          <button
                            type="button"
                            onClick={() => onSetTransformMode('rotate')}
                            className={`flex-1 py-1 rounded-full border text-[10px] flex items-center justify-center gap-1 ${
                              transformMode === 'rotate'
                                ? 'bg-accent-primary-muted border-accent-primary/50 text-accent-primary'
                                : 'bg-surface-subtle border-border-subtle text-text-secondary hover:bg-surface-hover'
                            }`}
                          >
                            <RotateCw className="w-3 h-3" /> Girar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onSetTransformSpace(transformSpace === 'local' ? 'global' : 'local')
                            }
                            className="px-2.5 py-1 rounded-full bg-surface-subtle border border-border-subtle text-[10px] text-text-secondary capitalize hover:bg-surface-hover"
                          >
                            {transformSpace}
                          </button>
                        </div>
                      </div>
                    ) : selectedMotionObj ? (
                      /* AL Motion Object / Light / Null Full Transform + Ponto Âncora + Parentesco */
                      <div className="space-y-2.5" data-testid="right-motion-object-inspector">
                        <div className="p-2.5 rounded-xl bg-surface-recessed border border-white/[0.08] space-y-2.5">
                          {/* Propriedades Header + Interactive 3D/2D + Quick Actions */}
                          <div className="flex items-center justify-between gap-1 pb-1.5 border-b border-white/[0.06]">
                            <span className="text-[12px] font-bold text-white tracking-tight truncate">
                              Propriedades
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                title={
                                  selectedMotionObj.locked
                                    ? 'Destravar camada'
                                    : 'Travar camada'
                                }
                                onClick={() =>
                                  onUpdateMotionObject?.(
                                    selectedMotionObj.id,
                                    { locked: !selectedMotionObj.locked },
                                    true,
                                  )
                                }
                                className="p-1 rounded bg-surface-control text-text-muted hover:text-white shrink-0"
                              >
                                {selectedMotionObj.locked ? (
                                  <Lock className="w-3 h-3 text-amber-400" />
                                ) : (
                                  <Unlock className="w-3 h-3" />
                                )}
                              </button>
                              {onDuplicateMotionObject && (
                                <button
                                  type="button"
                                  data-testid="inspector-duplicate-object"
                                  title="Duplicar Objeto (Ctrl+D)"
                                  onClick={() => onDuplicateMotionObject(selectedMotionObj.id)}
                                  className="p-1 rounded bg-surface-control text-text-muted hover:text-sky-300 shrink-0"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                              )}
                              {onDeleteMotionObject && (
                                <button
                                  type="button"
                                  data-testid="inspector-delete-object"
                                  title="Deletar Objeto (Delete)"
                                  onClick={() => onDeleteMotionObject(selectedMotionObj.id)}
                                  className="p-1 rounded bg-rose-500/15 text-rose-400 hover:bg-rose-500/30 hover:text-rose-200 shrink-0"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                              {onKeyMotionObject && (
                                <button
                                  type="button"
                                  title="Marcar Keyframe no objeto (K)"
                                  onClick={() => onKeyMotionObject(selectedMotionObj.id)}
                                  className="p-1 rounded bg-surface-control text-status-warning hover:text-cyan-300 shrink-0"
                                >
                                  <Diamond className="w-3 h-3" />
                                </button>
                              )}
                              {onResetMotionObjectTransform && (
                                <button
                                  type="button"
                                  title="Resetar Transform do objeto"
                                  onClick={() => onResetMotionObjectTransform(selectedMotionObj.id)}
                                  className="p-1 rounded bg-surface-control text-text-muted hover:text-white shrink-0"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                title={`Alternar modo ${selectedMotionObj.dimensionMode} (2D / 3D)`}
                                onClick={() =>
                                  onUpdateMotionObject?.(
                                    selectedMotionObj.id,
                                    {
                                      dimensionMode:
                                        selectedMotionObj.dimensionMode === '2D' ? '3D' : '2D',
                                    },
                                    true,
                                  )
                                }
                                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border shrink-0 transition-colors ${
                                  selectedMotionObj.dimensionMode === '3D'
                                    ? 'bg-[#2563eb]/25 text-[#60a5fa] border-[#3b82f6]/55 hover:bg-[#2563eb]/35'
                                    : 'bg-white/[0.05] text-[#94a3b8] border-white/[0.1] hover:text-white'
                                }`}
                              >
                                {selectedMotionObj.dimensionMode}
                              </button>
                            </div>
                          </div>

                          {selectedMotionObj.locked && (
                            <div className="px-2 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 flex items-center justify-between gap-2 text-[10px] text-amber-200">
                              <span>Camada travada para edição no viewport</span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateMotionObject?.(selectedMotionObj.id, { locked: false })
                                }
                                className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-100 font-semibold shrink-0"
                              >
                                Destravar
                              </button>
                            </div>
                          )}

                          {/* Layer Name Input */}
                          <div className="flex items-center gap-1.5">
                            {selectedMotionObj.type === 'text3d' ? (
                              <Type className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                            ) : selectedMotionObj.type === 'light' ? (
                              <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            ) : selectedMotionObj.type === 'null' ? (
                              <Crosshair className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                            ) : (
                              <Shapes className="w-3.5 h-3.5 text-[#6ee7b7] shrink-0" />
                            )}
                            <input
                              value={selectedMotionObj.name}
                              onChange={(e) =>
                                onUpdateMotionObject?.(selectedMotionObj.id, { name: e.target.value })
                              }
                              aria-label="Nome da camada"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0f14] border border-white/[0.08] text-[12px] font-semibold text-white focus:outline-none focus:border-[#3b82f6]/60"
                            />
                          </div>

                          {/* Object-specific parameters */}
                          {selectedMotionObj.type === 'text3d' && (
                            <div className="space-y-2 pt-1.5 border-t border-white/[0.06]">
                              <label className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#94a3b8]">
                                TEXTO
                              </label>
                              <textarea
                                rows={3}
                                value={selectedMotionObj.text}
                                placeholder="Digite o texto da camada..."
                                onChange={(e) =>
                                  onUpdateMotionObject?.(selectedMotionObj.id, { text: e.target.value })
                                }
                                className="w-full px-2.5 py-2 rounded-lg bg-[#0a0f14] border border-white/[0.08] text-[12px] text-white resize-y focus:outline-none focus:border-[#3b82f6]/60 leading-snug"
                              />
                              <StudioSlider
                                label="Extrusão"
                                value={selectedMotionObj.textDepth}
                                min={0.02}
                                max={0.45}
                                step={0.01}
                                unit="m"
                                precision={2}
                                onChange={(v) =>
                                  onUpdateMotionObject?.(selectedMotionObj.id, { textDepth: v })
                                }
                              />
                            </div>
                          )}

                          {selectedMotionObj.type === 'shape' && (
                            <div className="flex items-center justify-between pt-1 border-t border-white/[0.06]">
                              <span className="text-[10px] text-text-muted">Geometria</span>
                              <select
                                value={selectedMotionObj.shapeKind}
                                onChange={(e) =>
                                  onUpdateMotionObject?.(selectedMotionObj.id, {
                                    shapeKind: e.target.value as MotionShapeKind,
                                  })
                                }
                                className="px-2 py-1 rounded bg-[#0a0f14] border border-white/[0.08] text-[11px] text-white"
                              >
                                 <option value="cube">Cubo</option>
                                <option value="sphere">Esfera</option>
                                <option value="cylinder">Cilindro</option>
                                <option value="torus">Torus</option>
                                <option value="pyramid">Pirâmide</option>
                                <option value="fillet-plane">Fillet Plane</option>
                              </select>
                            </div>
                          )}

                          {selectedMotionObj.type === 'light' && (
                            <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
                              <div className="flex items-center justify-between gap-2">
                                <select
                                  value={selectedMotionObj.lightKind}
                                  onChange={(e) =>
                                    onUpdateMotionObject?.(selectedMotionObj.id, {
                                      lightKind: e.target.value as MotionLightKind,
                                    })
                                  }
                                  className="flex-1 px-2 py-1 rounded bg-[#0a0f14] border border-white/[0.08] text-[11px] text-white"
                                >
                                  <option value="point">Point Light</option>
                                  <option value="spot">Spot Light</option>
                                  <option value="directional">Direcional</option>
                                </select>
                                <input
                                  type="color"
                                  aria-label="Cor da Luz"
                                  value={selectedMotionObj.lightColor}
                                  onChange={(e) =>
                                    onUpdateMotionObject?.(selectedMotionObj.id, { lightColor: e.target.value })
                                  }
                                  className="w-8 h-6 rounded border border-white/10 bg-transparent cursor-pointer"
                                />
                              </div>
                              <StudioSlider
                                label="Intensidade"
                                value={selectedMotionObj.lightIntensity}
                                min={0}
                                max={12}
                                step={0.1}
                                precision={1}
                                onChange={(v) =>
                                  onUpdateMotionObject?.(selectedMotionObj.id, { lightIntensity: v })
                                }
                              />
                              <StudioSlider
                                label="Alcance"
                                value={selectedMotionObj.lightDistance}
                                min={2}
                                max={30}
                                step={0.5}
                                unit="m"
                                precision={1}
                                onChange={(v) =>
                                  onUpdateMotionObject?.(selectedMotionObj.id, { lightDistance: v })
                                }
                              />
                            </div>
                          )}
                        </div>

                        {/* Position, Rotation, Scale */}
                        <div className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle space-y-2">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
                              Transform
                            </span>
                            <div className="flex items-center gap-1">
                              {(
                                [
                                  ['translate', 'Mover'],
                                  ['rotate', 'Girar'],
                                  ['scale', 'Escalar'],
                                ] as const
                              ).map(([m, lbl]) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => onSetTransformMode(m)}
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-medium border transition-colors ${
                                    transformMode === m
                                      ? 'bg-[#2563eb]/25 border-[#3b82f6]/55 text-[#60a5fa]'
                                      : 'bg-white/[0.04] border-white/[0.08] text-text-muted hover:text-white'
                                  }`}
                                >
                                  {lbl}
                                </button>
                              ))}
                            </div>
                          </div>
                          {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                            <StudioSlider
                              key={`obj-pos-${axis}`}
                              label="Pos"
                              accentLabel={axis}
                              labelClassName={`flex items-center gap-1 font-medium ${
                                idx === 0 ? 'text-status-danger' : idx === 1 ? 'text-status-success' : 'text-status-info'
                              }`}
                              value={Math.round(selectedMotionObj.position[idx] * 100) / 100}
                              min={-8}
                              max={8}
                              step={0.02}
                              unit="m"
                              precision={2}
                              onScrubStart={onBeginSliderScrub}
                              onScrubEnd={onEndSliderScrub}
                              onChange={(v) => {
                                const next = [...selectedMotionObj.position] as [number, number, number];
                                next[idx] = v;
                                onUpdateMotionObject?.(selectedMotionObj.id, { position: next }, false);
                              }}
                              onDoubleClick={() => {
                                const next = [...selectedMotionObj.position] as [number, number, number];
                                next[idx] = idx === 1 ? 1 : 0;
                                onUpdateMotionObject?.(selectedMotionObj.id, { position: next }, true);
                              }}
                            />
                          ))}
                          <div className="pt-1 border-t border-white/[0.06] space-y-1.5">
                            {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                              <StudioSlider
                                key={`obj-rot-${axis}`}
                                label="Rot"
                                accentLabel={axis}
                                labelClassName={`flex items-center gap-1 font-medium ${
                                  idx === 0 ? 'text-status-danger' : idx === 1 ? 'text-status-success' : 'text-status-info'
                                }`}
                                value={Math.round(selectedMotionObj.rotation[idx] * 10) / 10}
                                min={-180}
                                max={180}
                                step={1}
                                unit="°"
                                precision={1}
                                onScrubStart={onBeginSliderScrub}
                                onScrubEnd={onEndSliderScrub}
                                onChange={(v) => {
                                  const next = [...selectedMotionObj.rotation] as [number, number, number];
                                  next[idx] = v;
                                  onUpdateMotionObject?.(selectedMotionObj.id, { rotation: next }, false);
                                }}
                                onDoubleClick={() => {
                                  const next = [...selectedMotionObj.rotation] as [number, number, number];
                                  next[idx] = 0;
                                  onUpdateMotionObject?.(selectedMotionObj.id, { rotation: next }, true);
                                }}
                              />
                            ))}
                          </div>
                          <div className="pt-1 border-t border-white/[0.06] space-y-1.5">
                            {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                              <StudioSlider
                                key={`obj-scl-${axis}`}
                                label="Esc"
                                accentLabel={axis}
                                labelClassName={`flex items-center gap-1 font-medium ${
                                  idx === 0 ? 'text-status-danger' : idx === 1 ? 'text-status-success' : 'text-status-info'
                                }`}
                                value={Math.round(selectedMotionObj.scale[idx] * 100) / 100}
                                min={0.05}
                                max={5}
                                step={0.05}
                                unit="×"
                                precision={2}
                                onScrubStart={onBeginSliderScrub}
                                onScrubEnd={onEndSliderScrub}
                                onChange={(v) => {
                                  const next = [...selectedMotionObj.scale] as [number, number, number];
                                  next[idx] = v;
                                  onUpdateMotionObject?.(selectedMotionObj.id, { scale: next }, false);
                                }}
                                onDoubleClick={() => {
                                  const next = [...selectedMotionObj.scale] as [number, number, number];
                                  next[idx] = 1;
                                  onUpdateMotionObject?.(selectedMotionObj.id, { scale: next }, true);
                                }}
                              />
                            ))}
                          </div>
                        </div>

                        {/* Ponto Âncora (Anchor Point) */}
                        <div className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1">
                              <Anchor className="w-3 h-3 text-rose-300" />
                              <span>Ponto Âncora</span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateMotionObject?.(selectedMotionObj.id, { anchorPoint: [0, 0, 0] }, true)
                              }
                              className="text-[10px] text-cyan-300 hover:underline"
                            >
                              Centralizar
                            </button>
                          </div>
                          {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                            <StudioSlider
                              key={`anc-${axis}`}
                              label="Ânc"
                              accentLabel={axis}
                              value={Math.round(selectedMotionObj.anchorPoint[idx] * 100) / 100}
                              min={-2}
                              max={2}
                              step={0.02}
                              unit="m"
                              precision={2}
                              onScrubStart={onBeginSliderScrub}
                              onScrubEnd={onEndSliderScrub}
                              onChange={(v) => {
                                const next = [...selectedMotionObj.anchorPoint] as [number, number, number];
                                next[idx] = v;
                                onUpdateMotionObject?.(selectedMotionObj.id, { anchorPoint: next }, false);
                              }}
                              onDoubleClick={() => {
                                const next = [...selectedMotionObj.anchorPoint] as [number, number, number];
                                next[idx] = 0;
                                onUpdateMotionObject?.(selectedMotionObj.id, { anchorPoint: next }, true);
                              }}
                            />
                          ))}
                        </div>

                        {/* Parentesco (Hierarchy Link) */}
                        <div className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle space-y-1.5">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1">
                            <GitBranch className="w-3 h-3 text-[#6ee7b7]" />
                            <span>Parentesco (Link)</span>
                          </div>
                          <select
                            data-testid="motion-parent-select"
                            value={selectedMotionObj.parentId ?? ''}
                            onChange={(e) => {
                              const nextParent = e.target.value || null;
                              if (
                                nextParent &&
                                wouldCreateParentCycle(motionObjects, selectedMotionObj.id, nextParent)
                              ) {
                                return;
                              }
                              onUpdateMotionObject?.(
                                selectedMotionObj.id,
                                { parentId: nextParent },
                                true,
                              );
                            }}
                            className="w-full px-2 py-1.5 rounded bg-[#0a0f14] border border-white/[0.08] text-[11px] text-white"
                          >
                            <option value="">Cena (Raiz)</option>
                            <optgroup label="Objetos AL Motion">
                              {motionObjects
                                .filter(
                                  (cand) =>
                                    cand.id !== selectedMotionObj.id &&
                                    !wouldCreateParentCycle(motionObjects, selectedMotionObj.id, cand.id),
                                )
                                .map((cand) => (
                                  <option key={cand.id} value={cand.id}>
                                    {cand.name} ({cand.dimensionMode})
                                  </option>
                                ))}
                            </optgroup>
                            <optgroup label="Ossos do Personagem">
                              {ALL_BONES.map((bone) => (
                                <option key={bone} value={`bone:${bone}`}>
                                  Osso: {BONE_LABELS[bone]}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                        </div>

                        {/* Spline Settings */}
                        {selectedMotionObj.type === 'spline' && selectedMotionObj.splineConfig && (
                          <div className="p-2.5 rounded-xl bg-surface-recessed border border-pink-500/25 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-pink-300 flex items-center gap-1">
                                <SplineIcon className="w-3 h-3" />
                                <span>Curva Vetorial Spline</span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateMotionObject?.(
                                    selectedMotionObj.id,
                                    {
                                      splineConfig: {
                                        ...selectedMotionObj.splineConfig!,
                                        closed: !selectedMotionObj.splineConfig!.closed,
                                      },
                                    },
                                    true,
                                  )
                                }
                                className="px-2 py-0.5 rounded bg-pink-500/20 text-[10px] text-pink-200"
                              >
                                {selectedMotionObj.splineConfig.closed ? 'Fechada' : 'Aberta'}
                              </button>
                            </div>
                            <StudioSlider
                              label="Raio do Tubo"
                              value={selectedMotionObj.splineConfig.tubeRadius}
                              min={0.01}
                              max={0.2}
                              step={0.005}
                              unit="m"
                              precision={3}
                              onScrubStart={onBeginSliderScrub}
                              onScrubEnd={onEndSliderScrub}
                              onChange={(v) =>
                                onUpdateMotionObject?.(
                                  selectedMotionObj.id,
                                  {
                                    splineConfig: {
                                      ...selectedMotionObj.splineConfig!,
                                      tubeRadius: v,
                                    },
                                  },
                                  false,
                                )
                              }
                            />
                          </div>
                        )}

                        {/* Object Physics */}
                        <div className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1">
                              <Flame className="w-3 h-3 text-amber-400" />
                              <span>Física do Objeto</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const cur = selectedMotionObj.physics ?? {
                                  enabled: false,
                                  bodyType: 'dynamic',
                                  mass: 1,
                                  gravity: 9.81,
                                  restitution: 0.45,
                                  friction: 0.4,
                                  collider: 'box',
                                  wasdControl: false,
                                };
                                onUpdateMotionObject?.(
                                  selectedMotionObj.id,
                                  { physics: { ...cur, enabled: !cur.enabled } },
                                  true,
                                );
                              }}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                selectedMotionObj.physics?.enabled
                                  ? 'bg-amber-500/25 text-amber-200'
                                  : 'bg-white/[0.06] text-zinc-400'
                              }`}
                            >
                              {selectedMotionObj.physics?.enabled ? 'ON' : 'OFF'}
                            </button>
                          </div>
                          {selectedMotionObj.physics?.enabled && (
                            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateMotionObject?.(
                                    selectedMotionObj.id,
                                    {
                                      physics: {
                                        ...selectedMotionObj.physics!,
                                        bodyType:
                                          selectedMotionObj.physics!.bodyType === 'dynamic'
                                            ? 'static'
                                            : 'dynamic',
                                      },
                                    },
                                    true,
                                  )
                                }
                                className="px-2 py-1 rounded bg-[#0a0f14] border border-white/10 text-zinc-200 capitalize"
                              >
                                Tipo: {selectedMotionObj.physics.bodyType}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateMotionObject?.(
                                    selectedMotionObj.id,
                                    {
                                      physics: {
                                        ...selectedMotionObj.physics!,
                                        wasdControl: !selectedMotionObj.physics!.wasdControl,
                                      },
                                    },
                                    true,
                                  )
                                }
                                className={`px-2 py-1 rounded border ${
                                  selectedMotionObj.physics.wasdControl
                                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                                    : 'bg-[#0a0f14] border-white/10 text-zinc-400'
                                }`}
                              >
                                WASD: {selectedMotionObj.physics.wasdControl ? 'ON' : 'OFF'}
                              </button>
                            </div>
                          )}
                        </div>

                        {/* States & Interactive Events */}
                        <div className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1">
                              <Zap className="w-3 h-3 text-sky-400" />
                              <span>Estados &amp; Eventos</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const nextStateId = `st-${Date.now()}`;
                                const prevStates = selectedMotionObj.states ?? [];
                                const prevEvents = selectedMotionObj.events ?? [];
                                onUpdateMotionObject?.(
                                  selectedMotionObj.id,
                                  {
                                    states: [
                                      ...prevStates,
                                      {
                                        id: nextStateId,
                                        name: `Estado ${prevStates.length + 1}`,
                                        position: [
                                          selectedMotionObj.position[0],
                                          selectedMotionObj.position[1] + 0.35,
                                          selectedMotionObj.position[2],
                                        ],
                                        rotation: [...selectedMotionObj.rotation],
                                        scale: [...selectedMotionObj.scale],
                                      },
                                    ],
                                    events:
                                      prevEvents.length > 0
                                        ? prevEvents
                                        : [
                                            {
                                              id: `ev-${Date.now()}`,
                                              trigger: 'onClick',
                                              action: 'transitionState',
                                              targetStateId: nextStateId,
                                              duration: 0.5,
                                              easing: 'easeInOut',
                                            },
                                          ],
                                  },
                                  true,
                                );
                              }}
                              className="px-2 py-0.5 rounded bg-sky-500/20 text-[10px] text-sky-200 hover:bg-sky-500/30"
                            >
                              + Estado/Evento
                            </button>
                          </div>
                          {(selectedMotionObj.states?.length ?? 0) > 0 && (
                            <div className="space-y-1 text-[10px]">
                              {selectedMotionObj.states!.map((st) => (
                                <div
                                  key={st.id}
                                  className="px-2 py-1 rounded bg-[#0a0f14] border border-white/[0.06] flex items-center justify-between text-zinc-300"
                                >
                                  <span>{st.name}</span>
                                  <span className="font-mono text-zinc-500">
                                    y={st.position[1].toFixed(2)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : selectedMographInOutliner && mographConfig ? (
                      /* MoGraph Cloner Group Transform & Properties */
                      <div className="space-y-2.5" data-testid="right-mograph-inspector">
                        <div className="p-2.5 rounded-xl bg-surface-recessed border border-purple-500/30 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.06]">
                            <span className="text-[12px] font-bold text-white tracking-tight flex items-center gap-1.5">
                              <Boxes className="w-3.5 h-3.5 text-purple-400" />
                              <span>Propriedades</span>
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                title={mographConfig.locked ? 'Destravar Cloner' : 'Travar Cloner'}
                                onClick={() =>
                                  onUpdateMographConfig?.({ locked: !mographConfig.locked })
                                }
                                className="p-1 rounded bg-surface-control text-text-muted hover:text-white shrink-0"
                              >
                                {mographConfig.locked ? (
                                  <Lock className="w-3 h-3 text-amber-400" />
                                ) : (
                                  <Unlock className="w-3 h-3" />
                                )}
                              </button>
                              {onKeyMograph && (
                                <button
                                  type="button"
                                  title="Marcar Keyframe no MoGraph (K)"
                                  onClick={() => onKeyMograph()}
                                  className="p-1 rounded bg-surface-control text-status-warning hover:text-cyan-300 shrink-0"
                                >
                                  <Diamond className="w-3 h-3" />
                                </button>
                              )}
                              {onResetMographTransform && (
                                <button
                                  type="button"
                                  title="Resetar Transform do MoGraph"
                                  onClick={() => onResetMographTransform()}
                                  className="p-1 rounded bg-surface-control text-text-muted hover:text-white shrink-0"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Alternar MoGraph 2D / 3D"
                                onClick={() =>
                                  onUpdateMographConfig?.({
                                    dimensionMode:
                                      (mographConfig.dimensionMode ?? '3D') === '3D' ? '2D' : '3D',
                                  })
                                }
                                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border shrink-0 transition-colors ${
                                  (mographConfig.dimensionMode ?? '3D') === '3D'
                                    ? 'bg-[#2563eb]/25 text-[#60a5fa] border-[#3b82f6]/55'
                                    : 'bg-white/[0.05] text-[#94a3b8] border-white/[0.1]'
                                }`}
                              >
                                {mographConfig.dimensionMode ?? '3D'}
                              </button>
                            </div>
                          </div>

                          {mographConfig.locked && (
                            <div className="px-2 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 flex items-center justify-between gap-2 text-[10px] text-amber-200">
                              <span>MoGraph travado no viewport</span>
                              <button
                                type="button"
                                onClick={() => onUpdateMographConfig?.({ locked: false })}
                                className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-100 font-semibold shrink-0"
                              >
                                Destravar
                              </button>
                            </div>
                          )}

                          <input
                            value={mographConfig.name}
                            onChange={(e) => onUpdateMographConfig?.({ name: e.target.value })}
                            aria-label="Nome do MoGraph Cloner"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0f14] border border-white/[0.08] text-[12px] font-semibold text-white focus:outline-none focus:border-purple-400/60"
                          />

                          {(mographConfig.excludedCloneIndices?.length ?? 0) > 0 && (
                            <div className="px-2 py-1.5 rounded-lg bg-purple-500/10 border border-purple-400/30 flex items-center justify-between gap-2 text-[10px] text-purple-200">
                              <span>
                                {mographConfig.excludedCloneIndices?.length} clone(s) desvinculado(s)
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateMographConfig?.({ excludedCloneIndices: [] }, true)
                                }
                                className="px-2 py-0.5 rounded bg-purple-500/25 hover:bg-purple-500/40 text-purple-100 font-semibold shrink-0"
                              >
                                Restaurar
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle space-y-2">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
                              Transform
                            </span>
                            <div className="flex items-center gap-1">
                              {(
                                [
                                  ['translate', 'Mover'],
                                  ['rotate', 'Girar'],
                                  ['scale', 'Escalar'],
                                ] as const
                              ).map(([m, lbl]) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => onSetTransformMode(m)}
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-medium border transition-colors ${
                                    transformMode === m
                                      ? 'bg-[#2563eb]/25 border-[#3b82f6]/55 text-[#60a5fa]'
                                      : 'bg-white/[0.04] border-white/[0.08] text-text-muted hover:text-white'
                                  }`}
                                >
                                  {lbl}
                                </button>
                              ))}
                            </div>
                          </div>
                          {(['X', 'Y', 'Z'] as const).map((axis, idx) => {
                            const pos = mographConfig.position ?? [0, 0, 0];
                            return (
                              <StudioSlider
                                key={`mg-pos-${axis}`}
                                label="Pos"
                                accentLabel={axis}
                                labelClassName={`flex items-center gap-1 font-medium ${
                                  idx === 0 ? 'text-status-danger' : idx === 1 ? 'text-status-success' : 'text-status-info'
                                }`}
                                value={Math.round(pos[idx] * 100) / 100}
                                min={-8}
                                max={8}
                                step={0.02}
                                unit="m"
                                precision={2}
                                onChange={(v) => {
                                  const next = [...pos] as [number, number, number];
                                  next[idx] = v;
                                  onUpdateMographConfig?.({ position: next }, true);
                                }}
                                onDoubleClick={() => {
                                  const next = [...pos] as [number, number, number];
                                  next[idx] = 0;
                                  onUpdateMographConfig?.({ position: next }, true);
                                }}
                              />
                            );
                          })}
                          <div className="pt-1 border-t border-white/[0.06] space-y-1.5">
                            {(['X', 'Y', 'Z'] as const).map((axis, idx) => {
                              const rot = mographConfig.rotation ?? [0, 0, 0];
                              return (
                                <StudioSlider
                                  key={`mg-rot-${axis}`}
                                  label="Rot"
                                  accentLabel={axis}
                                  labelClassName={`flex items-center gap-1 font-medium ${
                                    idx === 0 ? 'text-status-danger' : idx === 1 ? 'text-status-success' : 'text-status-info'
                                  }`}
                                  value={Math.round(rot[idx] * 10) / 10}
                                  min={-180}
                                  max={180}
                                  step={1}
                                  unit="°"
                                  precision={1}
                                  onChange={(v) => {
                                    const next = [...rot] as [number, number, number];
                                    next[idx] = v;
                                    onUpdateMographConfig?.({ rotation: next }, true);
                                  }}
                                  onDoubleClick={() => {
                                    const next = [...rot] as [number, number, number];
                                    next[idx] = 0;
                                    onUpdateMographConfig?.({ rotation: next }, true);
                                  }}
                                />
                              );
                            })}
                          </div>
                          <div className="pt-1 border-t border-white/[0.06] space-y-1.5">
                            {(['X', 'Y', 'Z'] as const).map((axis, idx) => {
                              const scl = mographConfig.scale ?? [1, 1, 1];
                              return (
                                <StudioSlider
                                  key={`mg-scl-${axis}`}
                                  label="Esc"
                                  accentLabel={axis}
                                  labelClassName={`flex items-center gap-1 font-medium ${
                                    idx === 0 ? 'text-status-danger' : idx === 1 ? 'text-status-success' : 'text-status-info'
                                  }`}
                                  value={Math.round(scl[idx] * 100) / 100}
                                  min={0.05}
                                  max={5}
                                  step={0.05}
                                  unit="×"
                                  precision={2}
                                  onChange={(v) => {
                                    const next = [...scl] as [number, number, number];
                                    next[idx] = v;
                                    onUpdateMographConfig?.({ scale: next }, true);
                                  }}
                                  onDoubleClick={() => {
                                    const next = [...scl] as [number, number, number];
                                    next[idx] = 1;
                                    onUpdateMographConfig?.({ scale: next }, true);
                                  }}
                                />
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ) : selectedCameraInOutliner && stageCamera && onUpdateStageCamera ? (
                      /* Main Camera Selected in Outliner */
                      <div className="p-2.5 rounded-xl bg-surface-recessed border border-cyan-500/30 space-y-2">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-semibold text-white flex items-center gap-1.5">
                            <Camera className="w-3.5 h-3.5 text-sky-400" />
                            <span>Câmera</span>
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title={
                                stageCamera.lockViewToCamera
                                  ? 'Destravar Câmera'
                                  : 'Travar Câmera'
                              }
                              onClick={() =>
                                onUpdateStageCamera({
                                  lockViewToCamera: !stageCamera.lockViewToCamera,
                                })
                              }
                              className="p-1 rounded bg-surface-control text-text-muted hover:text-white shrink-0"
                            >
                              {stageCamera.lockViewToCamera ? (
                                <Lock className="w-3 h-3 text-amber-400" />
                              ) : (
                                <Unlock className="w-3 h-3" />
                              )}
                            </button>
                            {onKeyStageCamera && (
                              <button
                                type="button"
                                title="Marcar Keyframe na Câmera (K)"
                                onClick={() => onKeyStageCamera()}
                                className="p-1 rounded bg-surface-control text-status-warning hover:text-cyan-300 shrink-0"
                              >
                                <Diamond className="w-3 h-3" />
                              </button>
                            )}
                            {onResetStageCameraTransform && (
                              <button
                                type="button"
                                title="Resetar Câmera"
                                onClick={() => onResetStageCameraTransform()}
                                className="p-1 rounded bg-surface-control text-text-muted hover:text-white shrink-0"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onUpdateStageCamera({ ortho: !stageCamera.ortho })}
                              className="px-1.5 py-0.5 rounded bg-[#2563eb]/20 border border-[#3b82f6]/50 text-[10px] font-mono text-[#60a5fa]"
                            >
                              {stageCamera.ortho ? '2D' : '3D'}
                            </button>
                          </div>
                        </div>
                        <input
                          value={stageCamera.name ?? 'Main Camera'}
                          onChange={(e) => onUpdateStageCamera({ name: e.target.value })}
                          aria-label="Nome da câmera"
                          className="w-full px-2 py-1 rounded-lg bg-[#0a0f14] border border-white/[0.08] text-[12px] font-semibold text-white focus:outline-none focus:border-sky-400/60"
                        />
                        <div className="flex items-center gap-1 pt-0.5">
                          {(
                            [
                              ['translate', 'Mover'],
                              ['rotate', 'Girar'],
                            ] as const
                          ).map(([m, lbl]) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => onSetTransformMode(m)}
                              className={`flex-1 py-0.5 rounded text-[9px] font-medium border transition-colors ${
                                transformMode === m
                                  ? 'bg-[#2563eb]/25 border-[#3b82f6]/55 text-[#60a5fa]'
                                  : 'bg-white/[0.04] border-white/[0.08] text-text-muted hover:text-white'
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                        {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                          <StudioSlider
                            key={`cam-pos-${axis}`}
                            label="Cam Pos"
                            accentLabel={axis}
                            labelClassName={`flex items-center gap-1 font-medium ${
                              idx === 0 ? 'text-status-danger' : idx === 1 ? 'text-status-success' : 'text-status-info'
                            }`}
                            value={Math.round(stageCamera.position[idx] * 100) / 100}
                            min={-12}
                            max={12}
                            step={0.05}
                            unit="m"
                            precision={2}
                            onChange={(v) => {
                              const next = [...stageCamera.position] as [number, number, number];
                              next[idx] = v;
                              onUpdateStageCamera({ position: next, isSet: true }, true);
                            }}
                          />
                        ))}
                        <StudioSlider
                          label="Distância Focal"
                          value={stageCamera.focalLength}
                          min={18}
                          max={135}
                          step={1}
                          unit="mm"
                          onChange={(fl) => {
                            const fov = Math.round((2 * Math.atan(24 / (2 * fl)) * 180) / Math.PI);
                            onUpdateStageCamera({ focalLength: fl, fov: Math.max(15, Math.min(95, fov)) });
                          }}
                        />
                        <StudioSlider
                          label="Roll"
                          value={stageCamera.roll}
                          min={-45}
                          max={45}
                          step={0.5}
                          unit="°"
                          precision={1}
                          onChange={(v) => onUpdateStageCamera({ roll: v }, true)}
                        />
                      </div>
                    ) : sceneGlobalSettings && onUpdateSceneGlobalSettings ? (
                      /* Spline-style Contextual Scene Settings when nothing is selected */
                      <div className="space-y-2.5" data-testid="right-scene-inspector">
                        {/* Frame */}
                        <div className="p-2.5 rounded-xl bg-[#27272A]/75 border border-white/[0.07] space-y-2">
                          <div className="text-[11px] font-semibold text-white">Frame</div>
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-zinc-400">Size</span>
                            <select
                              value={sceneGlobalSettings.frameSize}
                              onChange={(e) =>
                                onUpdateSceneGlobalSettings({
                                  frameSize: e.target.value as SceneGlobalSettings['frameSize'],
                                })
                              }
                              className="px-2 py-1 rounded bg-[#18181B] border border-white/10 text-[11px] text-zinc-200"
                            >
                              <option value="responsive">Responsive</option>
                              <option value="1920x1080">1920 × 1080</option>
                              <option value="1080x1080">1080 × 1080</option>
                              <option value="1080x1920">1080 × 1920</option>
                            </select>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-zinc-400">Auto Zoom</span>
                            <div className="grid grid-cols-2 bg-[#18181B] rounded p-0.5 border border-white/10 text-[10px]">
                              {[true, false].map((flag) => (
                                <button
                                  key={String(flag)}
                                  type="button"
                                  onClick={() => onUpdateSceneGlobalSettings({ autoZoom: flag })}
                                  className={`px-2.5 py-0.5 rounded ${
                                    sceneGlobalSettings.autoZoom === flag
                                      ? 'bg-zinc-700 text-white font-semibold'
                                      : 'text-zinc-400'
                                  }`}
                                >
                                  {flag ? 'Yes' : 'No'}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Scene */}
                        <div className="p-2.5 rounded-xl bg-[#27272A]/75 border border-white/[0.07] space-y-2">
                          <div className="text-[11px] font-semibold text-white">Scene</div>
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-zinc-400">BG Color</span>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={sceneGlobalSettings.bgColor}
                                onChange={(e) =>
                                  onUpdateSceneGlobalSettings({ bgColor: e.target.value })
                                }
                                className="w-5 h-5 rounded border border-white/15 bg-transparent cursor-pointer"
                              />
                              <span className="font-mono text-[10px] text-zinc-300 uppercase">
                                {sceneGlobalSettings.bgColor}
                              </span>
                            </div>
                          </div>
                          <div className="space-y-1 pt-1 border-t border-white/[0.06]">
                            {(
                              [
                                ['lightEnabled', 'Light', Lightbulb],
                                ['simulationEnabled', 'Simulation (WASM)', Flame],
                                ['effectsEnabled', 'Effects (VFX)', Sparkles],
                                ['fogEnabled', 'Fog', Eye],
                                ['skyEnabled', 'Sky / HDRI', Sun],
                                ['ambientShadowsEnabled', 'Ambient Shadows', Activity],
                              ] as const
                            ).map(([field, label, Icon]) => {
                              const on = Boolean(sceneGlobalSettings[field]);
                              return (
                                <button
                                  key={field}
                                  type="button"
                                  onClick={() =>
                                    onUpdateSceneGlobalSettings({ [field]: !on } as Partial<SceneGlobalSettings>)
                                  }
                                  className="w-full py-1 px-1.5 rounded-lg hover:bg-white/[0.04] flex items-center justify-between text-[11px]"
                                >
                                  <span className="flex items-center gap-2 text-zinc-300">
                                    <Icon className="w-3.5 h-3.5 text-zinc-400" />
                                    <span>{label}</span>
                                  </span>
                                  <span
                                    className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                                      on ? 'bg-sky-500 justify-end' : 'bg-zinc-700 justify-start'
                                    }`}
                                  >
                                    <span className="w-3 h-3 rounded-full bg-white shadow" />
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Global Settings */}
                        <div className="p-2.5 rounded-xl bg-[#27272A]/75 border border-white/[0.07] space-y-2">
                          <div className="text-[11px] font-semibold text-white">Global Settings</div>
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-zinc-400">Grid Plane</span>
                            <select
                              value={sceneGlobalSettings.gridPlane}
                              onChange={(e) =>
                                onUpdateSceneGlobalSettings({
                                  gridPlane: e.target.value as GridPlaneMode,
                                })
                              }
                              className="px-2 py-1 rounded bg-[#18181B] border border-white/10 text-[11px] text-zinc-200"
                            >
                              <option value="off">Off</option>
                              <option value="xz">Floor (XZ)</option>
                              <option value="xy">Wall (XY)</option>
                            </select>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-zinc-400">Snapping</span>
                            <div className="grid grid-cols-3 bg-[#18181B] rounded p-0.5 border border-white/10 text-[10px]">
                              {(['object', 'grid', 'off'] as const).map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => onUpdateSceneGlobalSettings({ snapMode: m })}
                                  className={`px-1.5 py-0.5 rounded capitalize ${
                                    sceneGlobalSettings.snapMode === m
                                      ? 'bg-zinc-700 text-white font-semibold'
                                      : 'text-zinc-400'
                                  }`}
                                >
                                  {m}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* VFX Post-Processing Quick Tuning */}
                        {sceneGlobalSettings.effectsEnabled && onUpdateVfxSettings && (
                          <div className="p-2.5 rounded-xl bg-[#27272A]/75 border border-sky-500/25 space-y-2">
                            <div className="text-[11px] font-semibold text-sky-300 flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>VFX &amp; Pós-Processamento</span>
                            </div>
                            <StudioSlider
                              label="Bloom"
                              value={vfxSettings.bloomStrength}
                              min={0}
                              max={2}
                              step={0.05}
                              precision={2}
                              onChange={(v) => onUpdateVfxSettings({ bloomStrength: v })}
                            />
                            <label className="flex items-center justify-between text-[11px] text-zinc-300 cursor-pointer">
                              <span>Depth of Field (DOF)</span>
                              <input
                                type="checkbox"
                                checked={vfxSettings.dofEnabled}
                                onChange={(e) => onUpdateVfxSettings({ dofEnabled: e.target.checked })}
                              />
                            </label>
                            <StudioSlider
                              label="Vinheta"
                              value={vfxSettings.vignetteStrength}
                              min={0}
                              max={1}
                              step={0.05}
                              precision={2}
                              onChange={(v) => onUpdateVfxSettings({ vignetteStrength: v })}
                            />
                          </div>
                        )}

                        {/* Simulation Gravity Quick Tuning */}
                        {sceneGlobalSettings.simulationEnabled && onUpdateDynamicsSettings && (
                          <div className="p-2.5 rounded-xl bg-[#27272A]/75 border border-amber-500/25 space-y-2">
                            <div className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5">
                              <Flame className="w-3.5 h-3.5" />
                              <span>MoGraph Dynamics (WASM)</span>
                            </div>
                            <StudioSlider
                              label="Gravidade Y"
                              value={dynamicsSettings.gravityY}
                              min={-20}
                              max={5}
                              step={0.5}
                              unit="m/s²"
                              precision={1}
                              onChange={(v) => onUpdateDynamicsSettings({ gravityY: v })}
                            />
                            <StudioSlider
                              label="Elasticidade"
                              value={dynamicsSettings.restitution}
                              min={0}
                              max={1}
                              step={0.05}
                              precision={2}
                              onChange={(v) => onUpdateDynamicsSettings({ restitution: v })}
                            />
                          </div>
                        )}

                        {/* Material & Color Assets */}
                        <div className="p-2.5 rounded-xl bg-[#27272A]/75 border border-white/[0.07] space-y-2">
                          <div className="text-[11px] font-semibold text-white">Assets da Cena</div>
                          <div className="space-y-1">
                            {sceneGlobalSettings.materialAssets.map((mat) => (
                              <div
                                key={mat.id}
                                className="px-2 py-1 rounded bg-[#18181B] border border-white/[0.05] flex items-center gap-2 text-[11px] text-zinc-300"
                              >
                                <span
                                  className="w-3 h-3 rounded-full shrink-0 border border-white/20"
                                  style={{ backgroundColor: mat.color }}
                                />
                                <span className="truncate">{mat.name}</span>
                              </div>
                            ))}
                          </div>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {sceneGlobalSettings.colorAssets.map((sw) => (
                              <div
                                key={sw.id}
                                title={sw.name}
                                className="w-5 h-5 rounded-md border border-white/20"
                                style={{ backgroundColor: sw.color }}
                              />
                            ))}
                          </div>
                        </div>

                        {/* Biblioteca MoGraph Presets */}
                        {onApplyAnimationPreset && (
                          <div className="p-2.5 rounded-xl bg-[#27272A]/75 border border-white/[0.07] space-y-2">
                            <div className="text-[11px] font-semibold text-white flex items-center gap-1.5">
                              <Boxes className="w-3.5 h-3.5 text-purple-300" />
                              <span>Biblioteca de Presets</span>
                            </div>
                            <div className="space-y-1">
                              {presetsList.map((pr) => (
                                <button
                                  key={pr.id}
                                  type="button"
                                  onClick={() => onApplyAnimationPreset(pr)}
                                  className="w-full text-left px-2 py-1.5 rounded-lg bg-[#18181B] hover:bg-zinc-800 border border-white/[0.06] transition-colors"
                                >
                                  <div className="text-[11px] font-medium text-zinc-100 truncate">
                                    {pr.name}
                                  </div>
                                  <div className="text-[9.5px] text-zinc-400 truncate">
                                    {pr.category} · {pr.description}
                                  </div>
                                </button>
                              ))}
                            </div>
                            {onSaveCustomPreset && (
                              <div className="flex items-center gap-1 pt-1">
                                <input
                                  value={customPresetName}
                                  onChange={(e) => setCustomPresetName(e.target.value)}
                                  placeholder="Nome do preset..."
                                  className="flex-1 min-w-0 px-2 py-1 rounded bg-[#18181B] border border-white/10 text-[11px] text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSaveCustomPreset(
                                      customPresetName.trim() || `Preset ${presetsList.length + 1}`,
                                    );
                                    setCustomPresetName('');
                                  }}
                                  className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-[10px] font-semibold text-white shrink-0"
                                >
                                  Salvar
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle text-[11px] text-text-faint">
                        Selecione um objeto na cena para editar suas propriedades.
                      </div>
                    )}
                  </div>
                ) : midTab === 'adjust' ? (
                  /* POSTURA / CLIP ADJUSTMENTS TAB */
                  <div className="space-y-3" data-testid="right-adjust-panel">
                    {/* Global Clip & Posture Adjust Sliders */}
                    {activeClip && (
                      <div className="p-2 rounded-xl bg-surface-recessed border border-border-subtle flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-text-strong truncate">
                            {activeClip.name}
                          </div>
                          <div className="text-[10px] font-mono text-status-success-text">
                            Retarget UE5 · Ativo
                          </div>
                        </div>
                        <span className="text-[10px] font-mono text-text-muted shrink-0">
                          {activeClip.durationFrames}f
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-text-muted">Intensidade e postura do clip</span>
                      <button
                        type="button"
                        onClick={onResetAllAdjust}
                        className="text-[10px] text-accent-primary hover:underline"
                      >
                        Resetar
                      </button>
                    </div>
                    {(
                      [
                        ['armsVertical', 'Braços ↕', -45, 45, '°'],
                        ['armsHorizontal', 'Braços ↔', -45, 45, '°'],
                        ['posture', 'Postura', -35, 35, '°'],
                        ['chestHorizontal', 'Tronco ↔', -35, 35, '°'],
                        ['chestVertical', 'Tronco ↕', -35, 35, '°'],
                        ['headVertical', 'Cabeça ↕', -35, 35, '°'],
                        ['headHorizontal', 'Cabeça ↔', -45, 45, '°'],
                        ['speed', 'Velocidade', 0.2, 2.5, '×'],
                        ['gravityWeight', 'Gravidade / Peso', 0, 1, '×'],
                        ['secondaryMotion', 'Mov. Secundário', 0, 1, '×'],
                      ] as const
                    ).map(([k, lbl, min, max, unit]) => {
                      const val = adjustSettings[k] ?? (k === 'speed' ? 1 : 0);
                      const isFloat = k === 'speed' || k === 'gravityWeight' || k === 'secondaryMotion';
                      return (
                        <StudioSlider
                          key={k}
                          label={lbl}
                          value={val}
                          min={min}
                          max={max}
                          step={isFloat ? 0.05 : 1}
                          unit={unit}
                          precision={isFloat ? 2 : 0}
                          onChange={(v) => onUpdateAdjustSettings({ [k]: v })}
                          onDoubleClick={() => onUpdateAdjustSettings({ [k]: k === 'speed' ? 1 : 0 })}
                        />
                      );
                    })}

                    {/* Foot Lock, Smart Blend & Body Mask */}
                    <div className="pt-1.5 border-t border-border-hairline space-y-2">
                      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                        <button
                          type="button"
                          onClick={() => onToggleFootLock?.()}
                          className={`px-2 py-1.5 rounded-lg border font-semibold flex items-center justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                            footLock
                              ? 'bg-accent-primary-muted border-accent-primary/45 text-accent-primary'
                              : 'bg-surface-recessed border-border-subtle text-text-secondary hover:text-text-strong'
                          }`}
                        >
                          <span className="flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            <span>Foot Lock</span>
                          </span>
                          <span className="font-mono text-[9px]">{footLock ? 'ON' : 'OFF'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onAutoSmartBlend?.()}
                          className="px-2 py-1.5 rounded-lg border border-status-success-border bg-status-success-bg/60 text-status-success-text font-semibold flex items-center justify-center gap-1 hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Smart Blend</span>
                        </button>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-text-muted">
                          <span className="flex items-center gap-1">
                            <Layers className="w-3 h-3" />
                            <span>Máscara corporal</span>
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1 text-[10px]">
                          {(
                            [
                              ['upper', 'Tronco'],
                              ['arms', 'Braços'],
                              ['lower', 'Pernas'],
                            ] as const
                          ).map(([key, label]) => {
                            const active = adjustBodyMask[key];
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() =>
                                  setAdjustBodyMask((prev) => ({ ...prev, [key]: !prev[key] }))
                                }
                                className={`py-1 rounded-lg border text-center transition-colors ${
                                  active
                                    ? 'bg-accent-purple-bg border-accent-purple-border text-accent-purple-text font-medium'
                                    : 'bg-surface-recessed border-border-subtle text-text-muted'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (onApplyAdjustments) {
                            onApplyAdjustments();
                          } else {
                            onAutoSmartBlend?.();
                          }
                        }}
                        className="w-full py-2 rounded-lg bg-cta-primary-bg hover:bg-cta-primary-hover text-cta-primary-text font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      >
                        <Activity className="w-3.5 h-3.5" />
                        <span>Aplicar ajustes</span>
                      </button>
                    </div>
                  </div>
                ) : midTab === 'material' ? (
                  /* MATERIAL PBR TAB */
                  <div className="space-y-3" data-testid="right-material-panel">
                    {selectedMotionObj ? (
                      <>
                        {/* PBR Material Properties */}
                        <div className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1">
                              <Palette className="w-3 h-3 text-cyan-300" />
                              <span>Material PBR — {selectedMotionObj.name}</span>
                            </span>
                            <input
                              type="color"
                              aria-label="Cor Base do Material"
                              value={selectedMotionObj.material.color}
                              onChange={(e) =>
                                onUpdateMotionObject?.(selectedMotionObj.id, {
                                  material: { ...selectedMotionObj.material, color: e.target.value },
                                })
                              }
                              className="w-7 h-5 rounded border border-white/10 bg-transparent cursor-pointer"
                            />
                          </div>

                          <div className="grid grid-cols-5 gap-1">
                            {(Object.keys(PBR_MATERIAL_PRESETS) as PbrMaterialPresetId[]).map((presetId) => {
                              const p = PBR_MATERIAL_PRESETS[presetId];
                              const active = selectedMotionObj.materialPreset === presetId;
                              return (
                                <button
                                  key={presetId}
                                  type="button"
                                  onClick={() =>
                                    onUpdateMotionObject?.(selectedMotionObj.id, {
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
                                    })
                                  }
                                  className={`py-1 rounded border text-[9px] font-medium ${
                                    active
                                      ? 'bg-[#102e2a] border-[#34d399]/50 text-[#6ee7b7]'
                                      : 'bg-[#0b1015] border-white/[0.08] text-slate-400 hover:text-white'
                                  }`}
                                >
                                  {p.label}
                                </button>
                              );
                            })}
                          </div>

                          <StudioSlider
                            label="Rugosidade"
                            value={selectedMotionObj.material.roughness}
                            min={0.02}
                            max={1}
                            step={0.02}
                            precision={2}
                            onScrubStart={onBeginSliderScrub}
                            onScrubEnd={onEndSliderScrub}
                            onChange={(v) =>
                              onUpdateMotionObject?.(selectedMotionObj.id, {
                                material: { ...selectedMotionObj.material, roughness: v },
                              }, false)
                            }
                          />
                          <StudioSlider
                            label="Metálico"
                            value={selectedMotionObj.material.metalness}
                            min={0}
                            max={1}
                            step={0.02}
                            precision={2}
                            onScrubStart={onBeginSliderScrub}
                            onScrubEnd={onEndSliderScrub}
                            onChange={(v) =>
                              onUpdateMotionObject?.(selectedMotionObj.id, {
                                material: { ...selectedMotionObj.material, metalness: v },
                              }, false)
                            }
                          />
                          <StudioSlider
                            label="Opacidade"
                            value={selectedMotionObj.material.opacity}
                            min={0.05}
                            max={1}
                            step={0.02}
                            precision={2}
                            onScrubStart={onBeginSliderScrub}
                            onScrubEnd={onEndSliderScrub}
                            onChange={(v) =>
                              onUpdateMotionObject?.(selectedMotionObj.id, {
                                material: { ...selectedMotionObj.material, opacity: v },
                              }, false)
                            }
                          />
                          <StudioSlider
                            label="Emissão"
                            value={selectedMotionObj.material.emissiveIntensity}
                            min={0}
                            max={4}
                            step={0.1}
                            precision={1}
                            onScrubStart={onBeginSliderScrub}
                            onScrubEnd={onEndSliderScrub}
                            onChange={(v) =>
                              onUpdateMotionObject?.(selectedMotionObj.id, {
                                material: {
                                  ...selectedMotionObj.material,
                                  emissive:
                                    selectedMotionObj.material.emissive === '#000000'
                                      ? selectedMotionObj.material.color
                                      : selectedMotionObj.material.emissive,
                                  emissiveIntensity: v,
                                },
                              }, false)
                            }
                          />
                          <StudioSlider
                            label="Verniz (Clearcoat)"
                            value={selectedMotionObj.material.clearcoat}
                            min={0}
                            max={1}
                            step={0.05}
                            precision={2}
                            onScrubStart={onBeginSliderScrub}
                            onScrubEnd={onEndSliderScrub}
                            onChange={(v) =>
                              onUpdateMotionObject?.(selectedMotionObj.id, {
                                material: { ...selectedMotionObj.material, clearcoat: v },
                              }, false)
                            }
                          />
                        </div>
                      </>
                    ) : (
                      <div className="p-3 rounded-xl bg-surface-recessed border border-border-subtle text-[11px] text-text-faint space-y-2">
                        <div>Selecione um Objeto 3D ou Texto 3D na cena para configurar Cor Base, Presets PBR, Rugosidade, Metálico, Opacidade, Emissão e Clearcoat.</div>
                      </div>
                    )}
                  </div>
                ) : midTab === 'effect' ? (
                  /* PROCEDURAL OBJECT EFFECTORS TAB */
                  <div className="space-y-3" data-testid="right-effect-panel">
                    {selectedMotionObj ? (
                      <div className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-[#6ee7b7]" />
                            <span>Efeitos Procedurais — {selectedMotionObj.name}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateMotionObject?.(selectedMotionObj.id, {
                                effector: {
                                  floatAmplitude: 0,
                                  floatSpeed: 1.2,
                                  spinSpeed: 0,
                                  pulseAmplitude: 0,
                                  pulseSpeed: 1.5,
                                },
                              }, true)
                            }
                            className="text-[10px] text-cyan-300 hover:underline"
                          >
                            Zerar
                          </button>
                        </div>
                        <StudioSlider
                          label="Flutuação (Y)"
                          value={selectedMotionObj.effector.floatAmplitude}
                          min={0}
                          max={1}
                          step={0.02}
                          unit="m"
                          precision={2}
                          onScrubStart={onBeginSliderScrub}
                          onScrubEnd={onEndSliderScrub}
                          onChange={(v) =>
                            onUpdateMotionObject?.(selectedMotionObj.id, {
                              effector: { ...selectedMotionObj.effector, floatAmplitude: v },
                            }, false)
                          }
                        />
                        <StudioSlider
                          label="Rotação Contínua"
                          value={selectedMotionObj.effector.spinSpeed}
                          min={-3}
                          max={3}
                          step={0.1}
                          unit="×"
                          precision={1}
                          onScrubStart={onBeginSliderScrub}
                          onScrubEnd={onEndSliderScrub}
                          onChange={(v) =>
                            onUpdateMotionObject?.(selectedMotionObj.id, {
                              effector: { ...selectedMotionObj.effector, spinSpeed: v },
                            }, false)
                          }
                        />
                        <StudioSlider
                          label="Pulsação (Scale)"
                          value={selectedMotionObj.effector.pulseAmplitude}
                          min={0}
                          max={0.6}
                          step={0.02}
                          unit="×"
                          precision={2}
                          onScrubStart={onBeginSliderScrub}
                          onScrubEnd={onEndSliderScrub}
                          onChange={(v) =>
                            onUpdateMotionObject?.(selectedMotionObj.id, {
                              effector: { ...selectedMotionObj.effector, pulseAmplitude: v },
                            }, false)
                          }
                        />
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-surface-recessed border border-border-subtle text-[11px] text-text-faint">
                        Selecione um Objeto 3D ou Texto 3D na árvore Estrutura para aplicar Flutuação, Rotação Contínua e Pulsação individual.
                      </div>
                    )}

                    {/* Shortcut card to dedicated MoGraph C4D top tab */}
                    {mographConfig && onUpdateMographConfig && onResetMographConfig && (
                      <div className="p-3 rounded-xl bg-[#0e1922] border border-cyan-500/25 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Boxes className="w-4 h-4 text-cyan-300 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-white truncate">MoGraph C4D Studio</div>
                              <div className="text-[10px] text-slate-400 truncate">Cloner, Matriz, Fillet Plane, Effectors e Blender</div>
                            </div>
                          </div>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono ${mographConfig.visible ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/[0.06] text-slate-400'}`}>
                            {mographConfig.visible ? 'Ativo' : 'Pausado'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSetActiveRightTopTab('mograph')}
                          className="w-full py-1.5 px-2.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-300 font-semibold text-[11px] transition-colors"
                        >
                          Abrir aba MoGraph C4D →
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  /* 6.4 ANIMATIONS (Sets & Clip Integration via Set Quick Bridge) */
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-text-muted">ANIMATION SETS</span>
                      <button
                        type="button"
                        onClick={onCreateSet}
                        className="px-2 py-0.5 rounded bg-surface-control border border-border-control text-[10px] text-accent-primary-text hover:border-accent-primary/50"
                      >
                        + New set
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {animationSets.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onSelectSet(s.id)}
                          className={`p-2 rounded border text-left transition-colors ${
                            s.id === activeSet?.id
                              ? 'bg-surface-row-selected border-accent-primary text-accent-primary-text'
                              : 'bg-surface-elevated border-border-panel text-text-secondary hover:border-border-strong'
                          }`}
                        >
                          <div className="font-semibold text-[11px] truncate">{s.name}</div>
                          <div className="text-[10px] text-text-muted font-mono">
                            {s.items.length} clips · {s.items.filter((i) => i.ticked).length} ativas
                          </div>
                        </button>
                      ))}
                    </div>

                    {activeSet && (
                      <div className="space-y-2 border-t border-border-panel pt-2">
                        <input
                          value={activeSet.name}
                          onChange={(e) => onUpdateSet(activeSet.id, { name: e.target.value })}
                          className="w-full px-2 py-1 rounded bg-surface-input border border-border-panel text-xs font-mono text-text-strong focus:outline-none focus:border-accent-primary"
                        />

                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setSetCharGalleryOpen(!setCharGalleryOpen)}
                            className="w-full px-2 py-1.5 rounded bg-surface-elevated border border-border-panel flex items-center justify-between text-[11px]"
                          >
                            <span className="truncate">
                              Character:{' '}
                              <strong className="text-accent-primary-text">
                                {characters.find((c) => c.id === activeSet.characterId)?.name ?? 'Missing'}
                              </strong>
                            </span>
                            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                          </button>
                          {setCharGalleryOpen && (
                            <div className="mt-1 p-1.5 rounded bg-surface-control border border-border-modal space-y-1">
                              {characters.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => {
                                    onUpdateSet(activeSet.id, { characterId: c.id });
                                    setSetCharGalleryOpen(false);
                                  }}
                                  className={`w-full text-left px-2 py-1 rounded text-[11px] ${
                                    c.id === activeSet.characterId
                                      ? 'bg-accent-primary/20 text-accent-primary-text'
                                      : 'hover:bg-surface-hover text-text-secondary'
                                  }`}
                                >
                                  {c.name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={onAddCurrentClipToSet}
                            className="py-1.5 px-2 rounded bg-accent-primary/20 border border-accent-primary/50 text-accent-primary-text text-[11px] font-semibold hover:bg-accent-primary/30"
                          >
                            + Add current
                          </button>
                          <button
                            type="button"
                            onClick={onSendSetToStrips}
                            disabled={activeSet.items.every((i) => !i.ticked)}
                            title="Enviar clips marcados do Set para a Timeline (Strips)"
                            className="py-1.5 px-2 rounded bg-accent-purple-bg border border-accent-purple-border text-accent-purple-text text-[11px] font-semibold hover:opacity-90 disabled:opacity-40"
                          >
                            → Send to Strips
                          </button>
                        </div>

                        <div className="space-y-1 max-h-48 overflow-y-auto">
                          {activeSet.items.map((item) => {
                            const clip = allClips.find((c) => c.id === item.clipId);
                            if (!clip) return null;
                            const isCurrent = item.clipId === activeClipId;
                            return (
                              <div
                                key={item.clipId}
                                className={`px-2 py-1.5 rounded border flex items-center justify-between gap-1.5 text-[11px] ${
                                  isCurrent
                                    ? 'bg-surface-row-selected border-accent-primary/50'
                                    : 'bg-surface-elevated border-border-panel'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={item.ticked}
                                  onChange={() =>
                                    onUpdateSet(activeSet.id, {
                                      items: activeSet.items.map((it) =>
                                        it.clipId === item.clipId ? { ...it, ticked: !it.ticked } : it,
                                      ),
                                    })
                                  }
                                  className="shrink-0"
                                />
                                <button
                                  type="button"
                                  onClick={() => onPlayClip(clip.id)}
                                  className="flex-1 text-left truncate text-text-primary hover:text-accent-primary-text flex items-center justify-between gap-1"
                                >
                                  <span className="truncate">{item.exportName || clip.name}</span>
                                  <span className="text-[9px] font-mono text-text-faint shrink-0">
                                    {clip.durationFrames}f
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  aria-label="Remove from set"
                                  onClick={() =>
                                    onUpdateSet(activeSet.id, {
                                      items: activeSet.items.filter((it) => it.clipId !== item.clipId),
                                    })
                                  }
                                  className="text-text-faint hover:text-status-danger shrink-0"
                                >
                                  ✕
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onSetActiveRightTopTab('library');
                              onSetActiveRightLibTab('animations');
                            }}
                            className="flex-1 py-1 rounded bg-surface-subtle border border-border-subtle text-text-secondary hover:text-accent-primary-text text-[10px]"
                          >
                            Explorar Library →
                          </button>
                          {animationSets.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onDeleteSet(activeSet.id)}
                              className="px-2.5 py-1 rounded bg-status-danger-bg text-status-danger-text text-[10px]"
                            >
                              Delete set
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MOGRAPH C4D DEDICATED TOP TAB */}
      {activeRightTopTab === 'mograph' && mographConfig && onUpdateMographConfig && onResetMographConfig && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden" data-testid="right-mograph-panel">
          <MoGraphC4DPanel
            clonerConfig={mographConfig}
            onUpdateClonerConfig={onUpdateMographConfig}
            onResetCloner={onResetMographConfig}
            onOpenPearlShelf={onOpenPearlShelf}
          />
        </div>
      )}

      {/* LIBRARY MODE */}
      {activeRightTopTab === 'library' && layout.library && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Separated Movimentos | Poses Sub-tabs */}
          {visibleLibTabs.length > 1 && (
            <div className="px-3 pt-2.5 pb-1 shrink-0">
              <div className="grid grid-cols-2 gap-1 bg-[#090d12] p-1 rounded-xl border border-white/[0.07]">
                <button
                  type="button"
                  data-testid="right-libtab-animations"
                  onClick={() => onSetActiveRightLibTab('animations')}
                  className={`py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                    effectiveLibTab === 'animations'
                      ? 'bg-[#141c26] text-[#6ee7b7] border border-white/[0.08]'
                      : 'text-[#64748b] hover:text-white border border-transparent'
                  }`}
                >
                  Movimentos ({allClips.length})
                </button>
                <button
                  type="button"
                  data-testid="right-libtab-poses"
                  onClick={() => onSetActiveRightLibTab('poses')}
                  className={`py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                    effectiveLibTab === 'poses'
                      ? 'bg-[#141c26] text-[#6ee7b7] border border-white/[0.08]'
                      : 'text-[#64748b] hover:text-white border border-transparent'
                  }`}
                >
                  Poses ({poses.length})
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 text-xs custom-scrollbar">
            {/* 6.5 ANIMATIONS (Movimentos) */}
            {effectiveLibTab === 'animations' && (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-semibold tracking-[0.14em] text-[#5eead4] uppercase">
                      ANIMAÇÕES
                    </div>
                    <h3 className="text-[17px] font-bold text-white tracking-tight leading-tight mt-0.5">
                      Movimentos
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#111820] border border-white/[0.07] font-mono text-[11px] text-[#94a3b8] tabular-nums shrink-0">
                    {allClips.length} clips
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="library-search-input"
                      value={libSearch}
                      onChange={(e) => setLibSearch(e.target.value)}
                      placeholder="Buscar animações..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#0a0f14] border border-white/[0.08] text-[12px] text-white placeholder:text-[#475569] focus:outline-none focus:border-[#5eead4]/60 transition-colors"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setTagsOpen(!tagsOpen)}
                    title="Filtrar por tags"
                    className={`h-[34px] px-2.5 rounded-xl border text-[11px] font-medium flex items-center gap-1 transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      tagsOpen || selectedTags.length > 0
                        ? 'bg-[#102e2a] border-[#34d399]/40 text-[#6ee7b7]'
                        : 'bg-[#0e141c] border-white/[0.07] text-[#64748b] hover:text-[#cbd5e1]'
                    }`}
                  >
                    <Tag className="w-3 h-3" />
                    {selectedTags.length > 0 && <span>{selectedTags.length}</span>}
                  </button>
                </div>

                {tagsOpen && (
                  <div className="p-2.5 rounded-xl bg-[#0a0f14] border border-white/[0.08] flex flex-wrap gap-1 transition-all duration-200 ease-out">
                    {allClipTags.map((t) => {
                      const on = selectedTags.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() =>
                            setSelectedTags((prev) =>
                              on ? prev.filter((x) => x !== t) : [...prev, t],
                            )
                          }
                          className={`px-2 py-0.5 rounded-md text-[10px] border transition-colors ${
                            on
                              ? 'bg-[#102e2a] border-[#34d399]/50 text-[#6ee7b7]'
                              : 'bg-white/[0.03] border-white/[0.06] text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          {t}
                        </button>
                      );
                    })}
                    {selectedTags.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedTags([])}
                        className="text-[10px] text-[#94a3b8] hover:text-white ml-auto"
                      >
                        ✕ limpar
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['library', 'Todos'],
                        ['recent', 'Recentes'],
                        ['mine', 'Meus clips'],
                      ] as const
                    ).map(([scopeKey, label]) => (
                      <button
                        key={scopeKey}
                        type="button"
                        onClick={() => setLibScope(scopeKey)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                          libScope === scopeKey
                            ? 'bg-[#102e2a] border border-[#34d399]/35 text-[#6ee7b7]'
                            : 'border border-transparent text-[#64748b] hover:text-[#cbd5e1]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setLibViewMode('grid')}
                      title="Visualização em grade"
                      aria-label="Visualização em grade"
                      className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                        libViewMode === 'grid'
                          ? 'bg-[#102e2a] border-[#34d399]/40 text-[#6ee7b7]'
                          : 'bg-[#0e141c] border-white/[0.07] text-[#64748b] hover:text-[#cbd5e1]'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLibViewMode('list')}
                      title="Visualização em lista"
                      aria-label="Visualização em lista"
                      className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                        libViewMode === 'list'
                          ? 'bg-[#102e2a] border-[#34d399]/40 text-[#6ee7b7]'
                          : 'bg-[#0e141c] border-white/[0.07] text-[#64748b] hover:text-[#cbd5e1]'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {filteredClips.length === 0 ? (
                  <div className="p-6 text-center text-[#64748b] border border-dashed border-white/[0.1] rounded-xl">
                    {libScope === 'mine'
                      ? 'Nenhum clip próprio ainda. Use Nova ação ou Importar BVH.'
                      : 'Nenhum movimento corresponde ao filtro.'}
                  </div>
                ) : (
                  <div
                    className={
                      libViewMode === 'list'
                        ? 'space-y-1.5'
                        : thumbSize === 1
                          ? 'grid grid-cols-3 gap-2'
                          : 'grid grid-cols-2 gap-2.5'
                    }
                  >
                    {filteredClips.map((clip) => {
                      const active = clip.id === activeClipId;
                      const ticked = tickedClipIds.includes(clip.id);
                      const inTimeline = appliedClipIds.includes(clip.id);
                      const durationSec = `${(clip.durationFrames / 30).toFixed(1)}s`;
                      const poseSample = clip.evaluate(0.32);
                      const leanX = ((poseSample.Spine?.rot[0] ?? 0) + (poseSample.Hips?.rot[0] ?? 0)) * 0.28;
                      const hipYOffset = -(poseSample.Hips?.pos[1] ?? 0) * 16;
                      const lArmDeg = poseSample.LeftUpperArm?.rot[0] ?? 0;
                      const rArmDeg = poseSample.RightUpperArm?.rot[0] ?? 0;
                      const lLegDeg = poseSample.LeftThigh?.rot[0] ?? 0;
                      const rLegDeg = poseSample.RightThigh?.rot[0] ?? 0;
                      const lKneeDeg = poseSample.LeftShin?.rot[0] ?? 10;
                      const rKneeDeg = poseSample.RightShin?.rot[0] ?? 10;
                      const toRad = (d: number) => (d * Math.PI) / 180;
                      const hipX = 32;
                      const hipY = 35 + Math.max(-8, Math.min(12, hipYOffset));
                      const shX = hipX + Math.sin(toRad(leanX)) * 15;
                      const shY = hipY - Math.cos(toRad(leanX)) * 15;
                      const headX = shX + Math.sin(toRad(leanX)) * 6;
                      const headY = shY - 6;
                      const lHandX = shX - 5 + Math.sin(toRad(lArmDeg)) * 12;
                      const lHandY = shY + Math.cos(toRad(lArmDeg)) * 11;
                      const rHandX = shX + 5 + Math.sin(toRad(rArmDeg)) * 12;
                      const rHandY = shY + Math.cos(toRad(rArmDeg)) * 11;
                      const lKneeX = hipX - 3 + Math.sin(toRad(lLegDeg)) * 10;
                      const lKneeY = hipY + Math.cos(toRad(lLegDeg)) * 10;
                      const lFootX = lKneeX + Math.sin(toRad(lLegDeg + lKneeDeg * 0.7)) * 10;
                      const lFootY = lKneeY + Math.cos(toRad(lLegDeg + lKneeDeg * 0.7)) * 10;
                      const rKneeX = hipX + 3 + Math.sin(toRad(rLegDeg)) * 10;
                      const rKneeY = hipY + Math.cos(toRad(rLegDeg)) * 10;
                      const rFootX = rKneeX + Math.sin(toRad(rLegDeg + rKneeDeg * 0.7)) * 10;
                      const rFootY = rKneeY + Math.cos(toRad(rLegDeg + rKneeDeg * 0.7)) * 10;

                      if (libViewMode === 'list') {
                        return (
                          <div
                            key={clip.id}
                            draggable
                            onDragStart={(e) => e.dataTransfer.setData('text/clip-id', clip.id)}
                            onMouseEnter={() => onHoverPreviewClip?.(clip.id)}
                            onMouseLeave={() => onHoverPreviewClip?.(null)}
                            onClick={() => onPlayClip(clip.id)}
                            title={`${clip.name} · ${clip.category} · ${durationSec}`}
                            className={`group rounded-xl border cursor-pointer transition-all duration-200 ease-out flex items-center justify-between gap-2 px-2.5 py-2 ${
                              active
                                ? 'bg-[#0d1917] border-[#34d399]/65 shadow-[0_0_0_1px_rgba(52,211,153,0.18)]'
                                : 'bg-[#0e141c] border-white/[0.07] hover:border-white/[0.18]'
                            }`}
                          >
                            <button
                              type="button"
                              aria-label="Selecionar clip"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleTickClip(clip.id);
                              }}
                              title="Marcar para exportação em lote"
                              className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                ticked
                                  ? 'bg-[#6ee7b7] border-[#6ee7b7] text-[#052e16]'
                                  : 'bg-[#090d12] border-white/[0.14] text-transparent group-hover:text-[#94a3b8]'
                              }`}
                            >
                              <Check className="w-2.5 h-2.5" />
                            </button>
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: clip.color }}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-[11px] text-white truncate">
                                {clip.name}
                              </div>
                              <div className="text-[9px] text-[#64748b] truncate">
                                {clip.category} · {durationSec}
                              </div>
                            </div>
                            {active && (
                              <span className="w-4 h-4 rounded-full bg-[#6ee7b7] text-[#052e16] flex items-center justify-center shrink-0">
                                <Check className="w-2.5 h-2.5 stroke-[2.5]" />
                              </span>
                            )}
                          </div>
                        );
                      }

                      return (
                        <div
                          key={clip.id}
                          draggable
                          onDragStart={(e) => e.dataTransfer.setData('text/clip-id', clip.id)}
                          onMouseEnter={() => onHoverPreviewClip?.(clip.id)}
                          onMouseLeave={() => onHoverPreviewClip?.(null)}
                          onClick={() => onPlayClip(clip.id)}
                          title={`${clip.name} · ${clip.category} · ${durationSec} · Arraste para a Timeline`}
                          className={`group relative rounded-xl border cursor-pointer transition-all duration-200 ease-out overflow-hidden flex flex-col hover:-translate-y-0.5 ${
                            active
                              ? 'bg-[#0d1917] border-[#34d399]/70 shadow-[0_0_0_1px_rgba(52,211,153,0.22)]'
                              : 'bg-[#0e141c] border-white/[0.07] hover:border-white/[0.18]'
                          }`}
                        >
                          {/* Pose Preview Box with radial color glow */}
                          <div
                            style={{
                              background: `radial-gradient(circle at 50% 45%, ${clip.color}2e 0%, #090d12 78%)`,
                            }}
                            className="relative h-24 flex items-center justify-center overflow-hidden"
                          >
                            <svg
                              viewBox="0 0 64 64"
                              style={{ filter: `drop-shadow(0 0 8px ${clip.color}66)` }}
                              className="w-16 h-16 transition-transform duration-200 ease-out group-hover:scale-105"
                            >
                              <line x1="14" y1="57" x2="50" y2="57" stroke="#1f2b37" strokeWidth="1" />
                              <circle cx={headX} cy={headY} r="3.4" fill={clip.color} />
                              <line x1={shX} y1={shY} x2={hipX} y2={hipY} stroke={clip.color} strokeWidth="4.2" strokeLinecap="round" />
                              <line x1={shX - 3} y1={shY} x2={lHandX} y2={lHandY} stroke={clip.color} strokeWidth="2.5" strokeLinecap="round" opacity="0.88" />
                              <line x1={shX + 3} y1={shY} x2={rHandX} y2={rHandY} stroke={clip.color} strokeWidth="2.5" strokeLinecap="round" />
                              <polyline
                                points={`${hipX - 2},${hipY} ${lKneeX},${lKneeY} ${lFootX},${lFootY}`}
                                fill="none"
                                stroke={clip.color}
                                strokeWidth="2.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                opacity="0.9"
                              />
                              <polyline
                                points={`${hipX + 2},${hipY} ${rKneeX},${rKneeY} ${rFootX},${rFootY}`}
                                fill="none"
                                stroke={clip.color}
                                strokeWidth="2.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>

                            {/* Top-left batch tick box (visible on hover or when ticked) */}
                            <button
                              type="button"
                              aria-label="Selecionar clip"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleTickClip(clip.id);
                              }}
                              title="Marcar para exportação em lote"
                              className={`absolute top-2 left-2 w-4 h-4 rounded border flex items-center justify-center transition-all ${
                                ticked
                                  ? 'bg-[#6ee7b7] border-[#6ee7b7] text-[#052e16] opacity-100'
                                  : 'bg-[#090d12]/80 border-white/[0.16] text-transparent opacity-0 group-hover:opacity-100 group-hover:text-[#94a3b8]'
                              }`}
                            >
                              <Check className="w-2.5 h-2.5" />
                            </button>

                            {/* Active mint check badge matching screenshot */}
                            {active && (
                              <span
                                title="Animação ativa"
                                className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#6ee7b7] text-[#052e16] flex items-center justify-center shadow-sm"
                              >
                                <Check className="w-3 h-3 stroke-[2.75]" />
                              </span>
                            )}

                            {/* Timeline indicator on hover if applied */}
                            {inTimeline && !active && (
                              <span
                                title="Aplicado na Timeline"
                                className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 px-1.5 py-0.5 rounded bg-[#102e2a] border border-[#34d399]/40 text-[#6ee7b7] text-[8px] font-semibold leading-none transition-opacity"
                              >
                                Timeline
                              </span>
                            )}

                            {clip.isUserClip && (
                              <button
                                type="button"
                                aria-label="Excluir clip"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteUserClip(clip.id);
                                }}
                                className="absolute bottom-1.5 left-2 opacity-0 group-hover:opacity-100 text-[#f87171] hover:text-[#fca5a5] transition-opacity"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}

                            {/* Bottom-right duration */}
                            <span className="absolute bottom-1.5 right-2 font-mono text-[10px] text-[#94a3b8] tabular-nums">
                              {durationSec}
                            </span>
                          </div>

                          {/* Clip Name & Category Footer */}
                          <div className="px-2.5 py-2 bg-[#0c1219] border-t border-white/[0.05]">
                            <div className="text-[12px] font-semibold text-white truncate">
                              {clip.name}
                            </div>
                            <div className="text-[10px] text-[#64748b] truncate mt-0.5">
                              {clip.category}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* 6.6 POSES */}
            {effectiveLibTab === 'poses' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="grid grid-cols-2 flex-1 bg-surface-control-deep p-0.5 rounded border border-border-panel">
                    {(['body', 'hand'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setPoseKind(k)}
                        className={`py-1 rounded text-[11px] capitalize ${
                          poseKind === k ? 'bg-surface-tab-active text-accent-primary-text font-semibold' : 'text-text-muted'
                        }`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSaveCurrentPose(poseKind)}
                    className="px-2.5 py-1 rounded bg-accent-primary/20 border border-accent-primary/50 text-accent-primary-text text-[11px] font-semibold"
                  >
                    + Save {poseKind}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {poses
                    .filter((p) => p.kind === poseKind)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onApplyPosePreset(p)}
                        className="p-2.5 rounded-xl bg-surface-recessed border border-border-subtle hover:border-accent-primary/60 hover:-translate-y-0.5 hover:shadow-lg text-left transition-all duration-200 ease-out"
                      >
                        <div className="font-semibold text-[11px] text-text-strong">{p.name}</div>
                        <div className="text-[10px] text-text-muted mt-0.5">
                          {p.category} {p.isUser ? '· Saved' : ''}
                        </div>
                      </button>
                    ))}
                </div>
              </>
            )}

          </div>
        </div>
      )}
    </aside>
  );
};
