import React, { useRef, useState } from 'react';
import { getHonestLabel } from '../i18n/honestLabels';

import {
  ArrowDown,
  ArrowUp,
  Box,
  Boxes,
  Camera,
  ChevronDown,
  ChevronRight,
  Copy,
  Crosshair,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileArchive,
  FolderOpen,
  Layers,
  Lightbulb,
  Lock,
  Map as MapIcon,
  MoreHorizontal,
  MousePointerClick,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shapes,
  Shield,
  Sliders,
  Sparkles,
  Spline,
  Tag,
  Trash2,
  Type,
  Unlock,
  Upload,
  User,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getSliderFillStyle } from './StudioSlider';
import { BONE_CHILDREN, BONE_LABELS, MASK_REGION_BONES } from '../data/studioPresets';
import { PBR_MATERIAL_PRESETS } from '../engine/motionSceneEngine';
import type { MoGraphClonerConfig } from '../engine/mographEngine';
import { useI18n } from '../i18n/I18nContext';
import {
  AnimationLayer,
  BodyMaskRegion,
  BoneName,
  CharacterAsset,
  KeyframeItem,
  LeftTab,
  MotionObjectNode,
  MotionObjectType,
  MotionShapeKind,
  PbrMaterialPresetId,
  ProjectSnapshot,
  RigStage,
  ScenePropPiece,
  SetupSubTab,
  StageCameraSettings,
  TimelineTrack,
  WorkspaceLayoutState,
} from '../types/studio';

interface LeftColumnProps {
  width: number;
  onResizeWidth: (w: number) => void;
  activeLeftTab: LeftTab;
  onSetActiveLeftTab: (t: LeftTab) => void;
  activeSetupSubTab: SetupSubTab;
  onSetActiveSetupSubTab: (s: SetupSubTab) => void;
  layout: WorkspaceLayoutState;
  // Outliner & Layers
  selectedBones: BoneName[];
  activeBone: BoneName | null;
  onSelectBone: (b: BoneName | null, additive?: boolean) => void;
  keyframes: KeyframeItem[];
  layers: AnimationLayer[];
  activeLayerId: string;
  activeClipName?: string;
  onSelectLayer: (id: string) => void;
  onAddLayer: () => void;
  onUpdateLayer: (id: string, patch: Partial<AnimationLayer>) => void;
  onMoveLayer: (id: string, dir: -1 | 1) => void;
  onDeleteLayer: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onFlattenLayers: () => void;
  onMergeLayerDown: (id: string) => void;
  onClearLayerKeys: (id: string) => void;
  // Characters & Rigging
  characters: CharacterAsset[];
  activeCharacterId: string;
  onWearCharacter: (id: string) => void;
  onRenameCharacter: (id: string, name: string) => void;
  onDeleteCharacters: (ids: string[]) => void;
  onUpdateCharacterTags: (id: string, tags: string[]) => void;
  onOpenMaterials: (charId: string) => void;
  isRiggingActive: boolean;
  riggingCharId: string | null;
  rigStage: RigStage;
  onStartRigging: (charId: string, stage?: RigStage) => void;
  onCloseRigging: () => void;
  onSetRigStage: (stage: RigStage) => void;
  onTurnRigModel: (dir: -1 | 1) => void;
  onResetRigDots: () => void;
  onBindAndWear: () => void;
  weightHeatmap?: boolean;
  onToggleWeightHeatmap?: () => void;
  onRunDeformationSuite?: () => void;
  // Stage: Camera & Scene
  stageCamera: StageCameraSettings;
  onUpdateStageCamera: (patch: Partial<StageCameraSettings>) => void;
  onSetStageCameraFromView: () => void;
  onPlayblast: () => void;
  scenePieces: ScenePropPiece[];
  selectedPieceId: string | null;
  sceneEditMode: boolean;
  onToggleSceneEditMode: () => void;
  onAddScenePiece: (kind: ScenePropPiece['kind']) => void;
  onSelectScenePiece: (id: string | null) => void;
  onUpdateScenePiece: (id: string, patch: Partial<ScenePropPiece>) => void;
  onDeleteScenePiece: (id: string) => void;
  onClearScenePieces: () => void;
  mapOpen: boolean;
  onToggleMap: () => void;
  // Import
  onImportAnimationFile: (file: File, rootTravels: boolean) => void;
  onExportBackup: () => void;
  onRestoreBackup: (file: File) => void;
  // Projects
  currentProjectName: string;
  projectDirty: boolean;
  recentProjects: ProjectSnapshot[];
  recoveryProjects: ProjectSnapshot[];
  onNewProject: () => void;
  onSaveProject: () => void;
  onSaveProjectAs: () => void;
  onSaveAlex3dZip?: () => void;
  onOpenProjectFile: (file: File) => void;
  onLoadProjectSnapshot: (snap: ProjectSnapshot) => void;
  onCopySceneLink: () => void;
  // Mask
  tracks: TimelineTrack[];
  selectedTrackId: string;
  onSelectTrack: (id: string) => void;
  onUpdateTrack: (id: string, patch: Partial<TimelineTrack>) => void;
  onAddSelectedClipsToStrips: () => void;
  onClearStrips: () => void;
  onAddTrack?: () => void;
  // Estrutura / Quick Settings
  trailsEnabled?: boolean;
  onToggleTrails?: () => void;
  onionEnabled?: boolean;
  onToggleOnion?: () => void;
  deformationTestStatus?: 'idle' | 'passed' | 'failed';
  onOpenSceneSettings?: () => void;
  onOpenImportCharacter?: () => void;
  // AL Motion Outliner & Scene Creators
  motionObjects?: MotionObjectNode[];
  selectedMotionObjectId?: string | null;
  onSelectMotionObject?: (id: string | null) => void;
  onAddMotionObject?: (
    type: MotionObjectType,
    options?: { shapeKind?: MotionShapeKind; materialPreset?: PbrMaterialPresetId },
  ) => void;
  onUpdateMotionObject?: (id: string, patch: Partial<MotionObjectNode>) => void;
  onDeleteMotionObject?: (id: string) => void;
  activeMaterialPreset?: PbrMaterialPresetId;
  onSelectMaterialPreset?: (preset: PbrMaterialPresetId) => void;
  mographConfig?: MoGraphClonerConfig;
  onUpdateMographConfig?: (patch: Partial<MoGraphClonerConfig>) => void;
  selectedMographInOutliner?: boolean;
  onSelectMographInOutliner?: () => void;
  selectedCameraInOutliner?: boolean;
  onSelectCameraInOutliner?: () => void;
  onOpenEffectsPanel?: () => void;
  onMoveMotionObject?: (id: string, dir: -1 | 1) => void;
  onDuplicateMotionObject?: (id: string) => void;
  onOpenMotionObjectProps?: (id: string) => void;
  characterVisible?: boolean;
  onToggleCharacterVisible?: () => void;
  characterLocked?: boolean;
  onToggleCharacterLocked?: () => void;
  characterDimMode?: '2D' | '3D';
  onToggleCharacterDimMode?: () => void;
  characterColorTag?: string;
  onChangeCharacterColorTag?: (color: string) => void;
}

export const LeftColumn: React.FC<LeftColumnProps> = (props) => {
  const {
    width,
    onResizeWidth,
    activeLeftTab,
    onSetActiveLeftTab,
    activeSetupSubTab,
    onSetActiveSetupSubTab,
    layout,
    selectedBones,
    activeBone,
    onSelectBone,
    keyframes,
    layers,
    activeLayerId,
    activeClipName,
    onSelectLayer,
    onAddLayer,
    onUpdateLayer,
    onMoveLayer,
    onDeleteLayer,
    onDuplicateLayer,
    onFlattenLayers,
    onMergeLayerDown,
    onClearLayerKeys,
    characters,
    activeCharacterId,
    onWearCharacter,
    onRenameCharacter,
    onDeleteCharacters,
    onUpdateCharacterTags,
    onOpenMaterials,
    isRiggingActive,
    riggingCharId,
    rigStage,
    onStartRigging,
    onCloseRigging,
    onSetRigStage,
    onTurnRigModel,
    onResetRigDots,
    onBindAndWear,
    weightHeatmap,
    onToggleWeightHeatmap,
    onRunDeformationSuite,
    stageCamera,
    onUpdateStageCamera,
    onSetStageCameraFromView,
    onPlayblast,
    scenePieces,
    selectedPieceId,
    sceneEditMode,
    onToggleSceneEditMode,
    onAddScenePiece,
    onSelectScenePiece,
    onUpdateScenePiece,
    onDeleteScenePiece,
    onClearScenePieces,
    mapOpen,
    onToggleMap,
    onImportAnimationFile,
    onExportBackup,
    onRestoreBackup,
    currentProjectName,
    projectDirty,
    recentProjects,
    recoveryProjects,
    onNewProject,
    onSaveProject,
    onSaveProjectAs,
    onSaveAlex3dZip,
    onOpenProjectFile,
    onLoadProjectSnapshot,
    onCopySceneLink,
    tracks,
    selectedTrackId,
    onSelectTrack,
    onUpdateTrack,
    onAddSelectedClipsToStrips,
    onClearStrips,
    onAddTrack,
    trailsEnabled = false,
    onToggleTrails,
    onionEnabled = false,
    onToggleOnion,
    deformationTestStatus = 'idle',
    onOpenSceneSettings,
    onOpenImportCharacter,
    motionObjects = [],
    selectedMotionObjectId = null,
    onSelectMotionObject,
    onAddMotionObject,
    onUpdateMotionObject,
    onDeleteMotionObject,
    activeMaterialPreset = 'plastic',
    onSelectMaterialPreset,
    mographConfig,
    onUpdateMographConfig,
    selectedMographInOutliner = false,
    onSelectMographInOutliner,
    selectedCameraInOutliner = false,
    onSelectCameraInOutliner,
    onOpenEffectsPanel,
    onMoveMotionObject,
    onDuplicateMotionObject,
    onOpenMotionObjectProps,
    characterVisible = true,
    onToggleCharacterVisible,
    characterLocked = false,
    onToggleCharacterLocked,
    characterDimMode = '3D',
    onToggleCharacterDimMode,
    characterColorTag = '#10b981',
    onChangeCharacterColorTag,
  } = props;

  const { t } = useI18n();
  // Outliner & Camadas local state
  const [estruturaMenuOpen, setEstruturaMenuOpen] = useState(false);
  const [armatureExpanded, setArmatureExpanded] = useState(false);
  const [layerSearch, setLayerSearch] = useState('');
  const [renamingSceneItemId, setRenamingSceneItemId] = useState<string | null>(null);
  const [renameSceneItemText, setRenameSceneItemText] = useState('');
  const [selectedNewShapeKind, setSelectedNewShapeKind] = useState<MotionShapeKind>('cube');
  const [showIkRows, setShowIkRows] = useState(true);
  const [showPoleRows, setShowPoleRows] = useState(true);
  const [showFingerRows, setShowFingerRows] = useState(false);
  const [onlyKeyedBones, setOnlyKeyedBones] = useState(false);
  const [layersCollapsed, setLayersCollapsed] = useState(true);
  const [skeletonCollapsed, setSkeletonCollapsed] = useState(true);
  const [layerMaskOpen, setLayerMaskOpen] = useState(false);
  const [renamingLayerId, setRenamingLayerId] = useState<string | null>(null);
  const [renameLayerText, setRenameLayerText] = useState('');
  const [foldedBones, setFoldedBones] = useState<Record<string, boolean>>({});

  // Character browser local state
  const [charSearch, setCharSearch] = useState('');
  const [charSort, setCharSort] = useState<'newest' | 'name' | 'rigging' | 'tag'>('newest');
  const [charFilter, setCharFilter] = useState<'all' | 'ready' | 'needs'>('all');
  const [selectedCharIds, setSelectedCharIds] = useState<string[]>([activeCharacterId]);
  const [activeTagFilters, setActiveTagFilters] = useState<string[]>([]);
  const [editTagsMode, setEditTagsMode] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [litTag, setLitTag] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  // Rigging sub-options
  const [rigFingersCount, setRigFingersCount] = useState<'5' | '4' | '3' | 'mitten'>('5');
  const [rigMirror, setRigMirror] = useState(true);
  const [rigEnvelopes, setRigEnvelopes] = useState(false);
  const [rigClothMode, setRigClothMode] = useState<'body' | 'cloth' | 'prop'>('body');

  // Stage sub-tab
  const [stageTab, setStageTab] = useState<'camera' | 'scene'>('camera');

  // Import motion mode
  const [importRootTravels, setImportRootTravels] = useState(true);

  // Picker local state
  const [pickerMode, setPickerMode] = useState<'body' | 'hand'>('body');
  const [pickerHand, setPickerHand] = useState<'left' | 'right'>('left');

  const animImportFileRef = useRef<HTMLInputElement>(null);
  const projectFileRef = useRef<HTMLInputElement>(null);
  const backupFileRef = useRef<HTMLInputElement>(null);

  const visibleSetupTabs = (
    [
      ['character', 'Character', User],
      ['stage', 'Stage', Video],
      ['import', 'Import', Upload],
      ['projects', 'Projects', FolderOpen],
      ['picker', 'Picker', MousePointerClick],
      ['mask', 'Mask', Shield],
    ] as const
  ).filter(([k]) => layout.setupItems[k]);

  const effectiveSetupTab = layout.setupItems[activeSetupSubTab]
    ? activeSetupSubTab
    : visibleSetupTabs[0]?.[0] ?? 'character';

  const allTags = Array.from(new Set(characters.flatMap((c) => c.tags))).sort();

  const filteredChars = characters
    .filter((c) => {
      if (charSearch && !c.name.toLowerCase().includes(charSearch.toLowerCase())) return false;
      if (charFilter === 'ready' && c.status !== 'READY') return false;
      if (charFilter === 'needs' && c.status !== 'NEEDS RIGGING') return false;
      if (activeTagFilters.length > 0 && !activeTagFilters.every((t) => c.tags.includes(t))) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (charSort === 'name') return a.name.localeCompare(b.name);
      if (charSort === 'rigging') return (a.status === 'NEEDS RIGGING' ? -1 : 1) - (b.status === 'NEEDS RIGGING' ? -1 : 1);
      return b.createdAt - a.createdAt;
    });

  const builtInChars = filteredChars.filter((c) => c.builtIn);
  const myChars = filteredChars.filter((c) => !c.builtIn);

  const primarySelectedChar =
    characters.find((c) => c.id === selectedCharIds[0]) ?? characters[0];

  const riggingChar = characters.find((c) => c.id === riggingCharId);

  const activeLayer = layers.find((l) => l.id === activeLayerId) ?? layers[0];
  const anyLayerSolo = layers.some((l) => !l.isBase && l.solo);

  const isBoneEnabledInLayer = (layer: AnimationLayer | undefined, bone: BoneName): boolean => {
    if (!layer || !layer.mask || layer.isBase) return true;
    let matched = false;
    for (const region of Object.keys(MASK_REGION_BONES) as BodyMaskRegion[]) {
      if (MASK_REGION_BONES[region].includes(bone)) {
        matched = true;
        if (layer.mask[region] !== false) return true;
      }
    }
    return !matched;
  };

  const renderBoneTree = (bone: BoneName, depth = 0): React.ReactNode => {
    const children = BONE_CHILDREN[bone] || [];
    const isFolded = !!foldedBones[bone];
    const isSelected = selectedBones.includes(bone);
    const isActive = activeBone === bone;
    const hasKey = keyframes.some((k) => k.layerId === activeLayerId && k.bone === bone);
    const hasKeyAnyLayer = !hasKey && keyframes.some((k) => k.bone === bone);
    const maskedOut = !isBoneEnabledInLayer(activeLayer, bone);

    const hasDescendantKey = (b: BoneName): boolean =>
      keyframes.some((k) => k.layerId === activeLayerId && k.bone === b) ||
      (BONE_CHILDREN[b] || []).some((ch) => hasDescendantKey(ch));

    if (onlyKeyedBones && !hasDescendantKey(bone)) {
      return null;
    }

    const ikLabel =
      bone === 'LeftHand'
        ? 'IK: Left hand'
        : bone === 'RightHand'
          ? 'IK: Right hand'
          : bone === 'LeftFoot'
            ? 'IK: Left foot'
            : bone === 'RightFoot'
              ? 'IK: Right foot'
              : null;

    const poleLabel =
      bone === 'LeftForearm'
        ? 'Pole: Left elbow'
        : bone === 'RightForearm'
          ? 'Pole: Right elbow'
          : bone === 'LeftShin'
            ? 'Pole: Left knee'
            : bone === 'RightShin'
              ? 'Pole: Right knee'
              : null;

    return (
      <div key={bone}>
        <div
          onClick={(e) => onSelectBone(isSelected && !e.shiftKey ? null : bone, e.shiftKey)}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
          className={`h-6 pr-2 flex items-center justify-between text-[11px] cursor-pointer transition-colors ${
            isActive
              ? 'bg-surface-row-active text-accent-primary-text border-r-2 border-accent-primary'
              : isSelected
                ? 'bg-surface-button text-text-strong'
                : 'text-text-secondary hover:bg-surface-control-alt'
          } ${maskedOut ? 'opacity-45' : ''}`}
        >
          <div className="flex items-center gap-1 min-w-0">
            {children.length > 0 ? (
              <button
                type="button"
                aria-label={isFolded ? `Expand ${BONE_LABELS[bone]}` : `Collapse ${BONE_LABELS[bone]}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setFoldedBones((prev) => ({ ...prev, [bone]: !prev[bone] }));
                }}
                className="w-3.5 h-3.5 flex items-center justify-center text-text-faint hover:text-text-primary rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                {isFolded ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            ) : (
              <span className="w-3.5 inline-block" />
            )}
            <span className={`truncate font-mono ${hasKey ? 'text-accent-primary-text' : ''}`}>
              {hasKey ? (
                <span className="mr-1 text-status-warning" title="Keyed nesta camada">◆</span>
              ) : hasKeyAnyLayer ? (
                <span className="mr-1 text-text-faint" title="Keyed em outra camada">◇</span>
              ) : null}
              {BONE_LABELS[bone]}
            </span>
          </div>
          {maskedOut && (
            <span className="text-[8px] font-mono uppercase text-text-faint shrink-0">masked</span>
          )}
        </div>

        {!isFolded && (
          <>
            {showIkRows && ikLabel && (
              <div
                onClick={() => onSelectBone(bone)}
                style={{ paddingLeft: `${24 + depth * 12}px` }}
                className="h-5 flex items-center text-[10px] text-status-warning-text/80 hover:bg-surface-control-alt cursor-pointer font-mono"
              >
                ◆ {ikLabel}
              </div>
            )}
            {showPoleRows && poleLabel && (
              <div
                onClick={() => onSelectBone(bone)}
                style={{ paddingLeft: `${24 + depth * 12}px` }}
                className="h-5 flex items-center text-[10px] text-status-info/75 hover:bg-surface-control-alt cursor-pointer font-mono"
              >
                ◇ {poleLabel}
              </div>
            )}
            {showFingerRows && (bone === 'LeftHand' || bone === 'RightHand') && (
              <div
                style={{ paddingLeft: `${24 + depth * 12}px` }}
                className="h-5 flex items-center text-[10px] text-text-faint font-mono"
              >
                {t('honest.outlinerFingers.placeholder')}
              </div>
            )}
            {children.map((ch) => renderBoneTree(ch, depth + 1))}
          </>
        )}
      </div>
    );
  };

  const selectedTrack = tracks.find((t) => t.id === selectedTrackId) ?? tracks[0];

  const renderCharacterTile = (c: CharacterAsset) => {
    const isWorn = c.id === activeCharacterId;
    const isSelected = selectedCharIds.includes(c.id);
    const hasLitTag = litTag ? c.tags.includes(litTag) : false;

    return (
      <div
        key={c.id}
        onClick={(e) => {
          if (editTagsMode && litTag) {
            const has = c.tags.includes(litTag);
            onUpdateCharacterTags(
              c.id,
              has ? c.tags.filter((t) => t !== litTag) : [...c.tags, litTag],
            );
            return;
          }
          if (e.ctrlKey || e.metaKey) {
            setSelectedCharIds((prev) =>
              prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id],
            );
          } else {
            setSelectedCharIds([c.id]);
          }
        }}
        onDoubleClick={() => {
          if (editTagsMode) return;
          if (c.status === 'NEEDS RIGGING') onStartRigging(c.id, 'dots');
          else onWearCharacter(c.id);
        }}
        className={`group relative rounded-xl overflow-hidden border cursor-pointer transition-all duration-200 ease-out bg-surface-recessed hover:-translate-y-0.5 hover:shadow-lg ${
          isSelected ? 'ring-1 ring-accent-primary shadow-[0_0_16px_var(--accent-primary-muted)]' : ''
        } ${
          c.status === 'READY'
            ? 'border-status-success-border hover:border-accent-primary/60'
            : 'border-status-warning-border hover:border-status-warning'
        }`}
      >
        <div className="h-24 flex items-center justify-center bg-gradient-to-b from-surface-subtle to-surface-recessed relative">
          {/* Stylized silhouette preview */}
          <svg viewBox="0 0 64 80" className="w-14 h-20 transition-transform duration-200 ease-out group-hover:scale-105">
            <circle
              cx="32"
              cy="14"
              r="7"
              fill={c.materials[0]?.color ?? '#f1f5f9'}
            />
            <path
              d="M22 24 L42 24 L56 26 L56 30 L42 30 L40 46 L44 74 L37 74 L33 50 L31 50 L27 74 L20 74 L24 46 L22 30 L8 30 L8 26 Z"
              fill={c.materials[0]?.color ?? '#f1f5f9'}
            />
            <circle cx="32" cy="24" r="3" fill={c.materials[1]?.color ?? '#6d44b8'} />
            <circle cx="22" cy="28" r="2.5" fill={c.materials[1]?.color ?? '#6d44b8'} />
            <circle cx="42" cy="28" r="2.5" fill={c.materials[1]?.color ?? '#6d44b8'} />
            <circle cx="25" cy="58" r="2.5" fill={c.materials[1]?.color ?? '#6d44b8'} />
            <circle cx="39" cy="58" r="2.5" fill={c.materials[1]?.color ?? '#6d44b8'} />
          </svg>
          {c.riggedHere && (
            <span className="absolute top-1.5 left-1.5 text-[9px] font-mono bg-surface-recessed-strong backdrop-blur-sm text-status-success-text px-1.5 py-0.5 rounded-full border border-status-success-border">
              Rigged
            </span>
          )}
          {editTagsMode && litTag && (
            <span
              className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 text-[9px] rounded-full transition-colors ${
                hasLitTag ? 'bg-accent-primary text-text-on-accent font-bold' : 'bg-surface-recessed-strong text-text-muted'
              }`}
            >
              {hasLitTag ? '✓' : '+'}
            </span>
          )}
        </div>
        <div
          className={`px-2.5 py-1.5 text-[11px] font-medium truncate flex items-center justify-between transition-colors ${
            isWorn ? 'bg-accent-primary text-text-on-accent font-bold' : 'bg-surface-subtle text-text-primary border-t border-border-hairline'
          }`}
        >
          <span className="truncate">{c.name}</span>
          {c.status === 'NEEDS RIGGING' && (
            <span className="text-[9px] font-mono text-status-warning-text ml-1">RIG</span>
          )}
        </div>
      </div>
    );
  };

  const activeCharacter = characters.find((c) => c.id === activeCharacterId) ?? characters[0];
  const shortCharName = activeCharacter
    ? activeCharacter.name.startsWith('spell_simple')
      ? 'spell_simple'
      : activeCharacter.name
    : 'spell_simple';
  const charHeightLabel = `${(activeCharacter?.heightMeters ?? 1.78).toFixed(2).replace('.', ',')} m`;
  const charFormatLabel = (activeCharacter?.sourceFormat ?? 'glb').toUpperCase();
  const cameraGuidesOn = stageCamera.guides.thirds || stageCamera.guides.safeAreas;
  const motionGuidesOn = trailsEnabled || onionEnabled;

  return (
    <aside
      style={{ '--panel-w': `${width}px` } as React.CSSProperties}
      className="relative w-full lg:w-[var(--panel-w)] shrink-0 h-full bg-[#18181b] lg:border-r border-white/[0.08] overflow-hidden flex flex-col select-none transition-colors duration-200 text-[11px]"
    >
      {/* Setup mode compact header switcher */}
      {activeLeftTab === 'setup' && layout.setup && (
        <div className="h-9 grid grid-cols-2 border-b border-white/[0.08] bg-[#1C1C1E] p-1 gap-1 shrink-0">
          {layout.outliner && (
            <button
              type="button"
              data-testid="left-tab-outliner"
              onClick={() => onSetActiveLeftTab('outliner')}
              className="text-[11px] font-semibold flex items-center justify-center gap-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.05] transition-colors"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Estrutura</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onSetActiveLeftTab('setup')}
            className="text-[11px] font-semibold flex items-center justify-center gap-1.5 rounded-md bg-[#2C2C30] text-white"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Setup</span>
          </button>
        </div>
      )}

      {/* 3.1 ESTRUTURA (240px Minimal Spline Outliner with Hero_Layer, Cloners_Layer, Guides_Layer) */}
      {activeLeftTab === 'outliner' && layout.outliner && (
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto custom-scrollbar">
          {/* Header */}
          <div className="px-3 pt-2.5 pb-2 flex items-center justify-between relative shrink-0 border-b border-white/[0.06]">
            <div>
              <div className="text-[9px] font-semibold tracking-[0.12em] uppercase text-zinc-500">
                Coleções 3D
              </div>
              <h2 className="text-[13px] font-semibold text-white leading-tight">
                Estrutura da Cena
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setEstruturaMenuOpen((o) => !o)}
              title="Opções da estrutura"
              aria-label="Opções da estrutura"
              className="p-1.5 rounded-lg text-[#7c8ca1] hover:text-white hover:bg-white/[0.05] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {estruturaMenuOpen && (
              <div className="absolute right-3 top-12 w-52 studio-glass-popover rounded-2xl p-1.5 z-50 text-xs space-y-0.5 shadow-xl">
                {layout.setup && (
                  <button
                    type="button"
                    onClick={() => {
                      setEstruturaMenuOpen(false);
                      onSetActiveLeftTab('setup');
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-surface-hover flex items-center gap-2 text-text-secondary"
                  >
                    <Sliders className="w-3.5 h-3.5 text-[#6ee7b7]" />
                    <span>Setup de personagens</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEstruturaMenuOpen(false);
                    setLayersCollapsed((c) => !c);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-surface-hover flex items-center justify-between text-text-secondary"
                >
                  <span className="flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 text-[#6ee7b7]" />
                    <span>Camadas (Layers)</span>
                  </span>
                  <span className="text-[10px] font-mono text-text-faint">{layers.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEstruturaMenuOpen(false);
                    setSkeletonCollapsed((c) => !c);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-surface-hover flex items-center gap-2 text-text-secondary"
                >
                  <Box className="w-3.5 h-3.5 text-[#6ee7b7]" />
                  <span>Árvore do esqueleto</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEstruturaMenuOpen(false);
                    if (onOpenSceneSettings) onOpenSceneSettings();
                    else {
                      onSetActiveLeftTab('setup');
                      onSetActiveSetupSubTab('stage');
                    }
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-surface-hover flex items-center gap-2 text-text-secondary"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Configurações da cena</span>
                </button>
              </div>
            )}
          </div>

          {/* CAMADAS (After Effects / Motion Layer Stack - 100% editável) */}
          {(() => {
            const LAYER_TAG_PALETTE = [
              '#38bdf8',
              '#eab308',
              '#f97316',
              '#3b82f6',
              '#a855f7',
              '#10b981',
              '#64748b',
            ];
            const cycleColorTag = (cur?: string) => {
              const idx = LAYER_TAG_PALETTE.indexOf(cur ?? '');
              return LAYER_TAG_PALETTE[(idx + 1) % LAYER_TAG_PALETTE.length];
            };
            const q = layerSearch.trim().toLowerCase();
            const camName = stageCamera.name?.trim() || 'Main Camera';
            const charName = activeCharacter?.name || 'Personagem';
            const mographName = mographConfig?.name?.trim() || 'MoGraph Cloner';
            const totalLayerCount = 2 + (mographConfig ? 1 : 0) + motionObjects.length;
            const selMotionIdx = selectedMotionObjectId
              ? motionObjects.findIndex((m) => m.id === selectedMotionObjectId)
              : -1;
            const showCam = !q || camName.toLowerCase().includes(q) || 'camera'.includes(q);
            const showChar = !q || charName.toLowerCase().includes(q) || 'armature'.includes(q);
            const showMograph =
              Boolean(mographConfig) &&
              (!q ||
                mographName.toLowerCase().includes(q) ||
                mographConfig!.shapeType.toLowerCase().includes(q));
            const filteredMotionObjects = q
              ? motionObjects.filter(
                  (o) =>
                    o.name.toLowerCase().includes(q) ||
                    o.text.toLowerCase().includes(q) ||
                    o.type.toLowerCase().includes(q),
                )
              : motionObjects;

            const startSceneRename = (id: string, currentName: string) => {
              setRenamingSceneItemId(id);
              setRenameSceneItemText(currentName);
            };
            const commitSceneRename = (onCommit: (nextName: string) => void) => {
              const trimmed = renameSceneItemText.trim();
              if (trimmed) onCommit(trimmed);
              setRenamingSceneItemId(null);
            };

            return (
              <div className="px-2.5 pb-3 pt-2 space-y-1.5 border-b border-white/[0.06]" data-testid="camadas-panel">
                {/* Camadas Header + Reorder Actions (Creation buttons live exclusively in TopBar) */}
                <div className="flex items-center justify-between gap-1">
                  <div className="text-[11px] font-semibold text-zinc-200 tracking-tight">
                    Camadas ({totalLayerCount})
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={selMotionIdx <= 0}
                      onClick={() =>
                        selectedMotionObjectId && onMoveMotionObject?.(selectedMotionObjectId, -1)
                      }
                      title="Mover camada selecionada para cima"
                      aria-label="Mover camada para cima"
                      className="p-1 rounded hover:bg-white/[0.07] text-zinc-400 hover:text-white disabled:opacity-25 transition-colors"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={selMotionIdx < 0 || selMotionIdx >= motionObjects.length - 1}
                      onClick={() =>
                        selectedMotionObjectId && onMoveMotionObject?.(selectedMotionObjectId, 1)
                      }
                      title="Mover camada selecionada para baixo"
                      aria-label="Mover camada para baixo"
                      className="p-1 rounded hover:bg-white/[0.07] text-zinc-400 hover:text-white disabled:opacity-25 transition-colors"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-[9px] text-zinc-500 font-medium px-0.5">
                  <span className="text-sky-400">Hero_Layer</span>
                  <span>·</span>
                  <span className="text-purple-400">Cloners_Layer</span>
                  <span>·</span>
                  <span className="text-pink-400">Guides_Layer</span>
                </div>

                {/* Filter Input */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={layerSearch}
                    onChange={(e) => setLayerSearch(e.target.value)}
                    placeholder="Filtrar camadas..."
                    aria-label="Filtrar camadas"
                    className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-[#0d1218] border border-white/[0.08] text-[11px] text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#3b82f6]/60"
                  />
                  {layerSearch && (
                    <button
                      type="button"
                      onClick={() => setLayerSearch('')}
                      title="Limpar filtro"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Column Header */}
                <div className="px-1.5 pt-0.5 flex items-center text-[9px] font-semibold tracking-[0.08em] uppercase text-[#64748b]">
                  <span className="flex-1 min-w-0">NOME / VÍNCULO</span>
                  <span className="w-6 text-center">VIS</span>
                  <span className="w-6 text-center">TRV</span>
                  <span className="w-7 text-center">3D</span>
                </div>

                {/* Camadas Stack */}
                <div className="space-y-1">
                  {/* Main Camera Row */}
                  {showCam && (
                    <div
                      className={`group px-1.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors border ${
                        selectedCameraInOutliner
                          ? 'bg-[#11243d]/80 border-[#3b82f6]/55 text-white'
                          : 'hover:bg-white/[0.04] border-transparent text-[#e2e8f0]'
                      }`}
                    >
                      <button
                        type="button"
                        title="Alternar etiqueta de cor"
                        onClick={() =>
                          onUpdateStageCamera({
                            colorTag: cycleColorTag(stageCamera.colorTag ?? '#38bdf8'),
                          })
                        }
                        style={{ backgroundColor: stageCamera.colorTag ?? '#38bdf8' }}
                        className="w-1 h-5 rounded-full shrink-0 opacity-90 hover:opacity-100"
                      />
                      <Camera className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <div className="min-w-0 flex-1 flex items-center gap-1">
                        {renamingSceneItemId === '__camera__' ? (
                          <input
                            autoFocus
                            value={renameSceneItemText}
                            onChange={(e) => setRenameSceneItemText(e.target.value)}
                            onBlur={() =>
                              commitSceneRename((next) => onUpdateStageCamera({ name: next }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                commitSceneRename((next) => onUpdateStageCamera({ name: next }));
                              } else if (e.key === 'Escape') {
                                setRenamingSceneItemId(null);
                              }
                            }}
                            className="w-full px-1.5 py-0.5 rounded bg-[#080c11] border border-[#3b82f6] text-[11px] text-white focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectMotionObject?.(null);
                              onSelectBone(null, false);
                              if (onSelectCameraInOutliner) onSelectCameraInOutliner();
                              else onUpdateStageCamera({ showShotWindow: !stageCamera.showShotWindow });
                            }}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              startSceneRename('__camera__', camName);
                            }}
                            title="Clique para editar lente · Duplo clique para renomear"
                            className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                          >
                            <span className="text-[12px] font-medium truncate">{camName}</span>
                            <span className="px-1 py-0.2 rounded bg-sky-500/20 text-sky-300 text-[8px] font-mono font-bold shrink-0">
                              ATIV
                            </span>
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        title={
                          stageCamera.showCameraInScene
                            ? 'Ocultar câmera na cena'
                            : 'Mostrar câmera na cena'
                        }
                        onClick={() =>
                          onUpdateStageCamera({ showCameraInScene: !stageCamera.showCameraInScene })
                        }
                        className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/[0.06] text-[#94a3b8] hover:text-white shrink-0"
                      >
                        {stageCamera.showCameraInScene ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-[#475569]" />
                        )}
                      </button>
                      <button
                        type="button"
                        title={
                          stageCamera.lockViewToCamera
                            ? 'Destravar visão da câmera'
                            : 'Travar visão na câmera'
                        }
                        onClick={() =>
                          onUpdateStageCamera({ lockViewToCamera: !stageCamera.lockViewToCamera })
                        }
                        className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/[0.06] text-[#94a3b8] hover:text-white shrink-0"
                      >
                        {stageCamera.lockViewToCamera ? (
                          <Lock className="w-3.5 h-3.5 text-amber-400" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5 text-[#475569]" />
                        )}
                      </button>
                      <button
                        type="button"
                        title="Alternar Câmera 2D (Orto) / 3D (Persp)"
                        onClick={() => onUpdateStageCamera({ ortho: !stageCamera.ortho })}
                        className={`w-7 h-6 flex items-center justify-center rounded text-[9px] font-mono font-bold border shrink-0 transition-colors ${
                          !stageCamera.ortho
                            ? 'bg-[#2563eb]/20 border-[#3b82f6]/50 text-[#60a5fa]'
                            : 'bg-white/[0.03] border-white/[0.08] text-[#64748b]'
                        }`}
                      >
                        {stageCamera.ortho ? '2D' : '3D'}
                      </button>
                    </div>
                  )}

                  {/* Character Layer Row */}
                  {showChar && (
                    <div>
                      <div
                        className={`group px-1.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors border ${
                          activeBone
                            ? 'bg-[#102926]/80 border-[#34d399]/40 text-white'
                            : 'hover:bg-white/[0.04] border-transparent text-[#e2e8f0]'
                        }`}
                      >
                        <button
                          type="button"
                          title="Alternar etiqueta de cor"
                          onClick={() =>
                            onChangeCharacterColorTag?.(cycleColorTag(characterColorTag))
                          }
                          style={{ backgroundColor: characterColorTag }}
                          className="w-1 h-5 rounded-full shrink-0 opacity-90 hover:opacity-100"
                        />
                        <User className="w-3.5 h-3.5 text-[#6ee7b7] shrink-0" />
                        <div className="min-w-0 flex-1">
                          {renamingSceneItemId === '__character__' ? (
                            <input
                              autoFocus
                              value={renameSceneItemText}
                              onChange={(e) => setRenameSceneItemText(e.target.value)}
                              onBlur={() =>
                                commitSceneRename(
                                  (next) => activeCharacter && onRenameCharacter(activeCharacter.id, next),
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  commitSceneRename(
                                    (next) =>
                                      activeCharacter && onRenameCharacter(activeCharacter.id, next),
                                  );
                                } else if (e.key === 'Escape') {
                                  setRenamingSceneItemId(null);
                                }
                              }}
                              className="w-full px-1.5 py-0.5 rounded bg-[#080c11] border border-[#34d399] text-[11px] text-white focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => setArmatureExpanded((s) => !s)}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                startSceneRename('__character__', charName);
                              }}
                              title="Clique para expandir Armature · Duplo clique para renomear"
                              className="w-full text-left flex items-center gap-1 min-w-0"
                            >
                              <span className="text-[12px] font-medium truncate">{charName}</span>
                              <span className="text-[9px] text-[#64748b] shrink-0">
                                ({activeCharacter?.status === 'READY' ? 'Rig' : 'Mesh'})
                              </span>
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          title={characterVisible ? 'Ocultar personagem' : 'Mostrar personagem'}
                          onClick={() => onToggleCharacterVisible?.()}
                          className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/[0.06] text-[#94a3b8] hover:text-white shrink-0"
                        >
                          {characterVisible ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-[#475569]" />
                          )}
                        </button>
                        <button
                          type="button"
                          title={
                            characterLocked ? 'Destravar personagem' : 'Travar seleção do personagem'
                          }
                          onClick={() => onToggleCharacterLocked?.()}
                          className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/[0.06] text-[#94a3b8] hover:text-white shrink-0"
                        >
                          {characterLocked ? (
                            <Lock className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5 text-[#475569]" />
                          )}
                        </button>
                        <button
                          type="button"
                          title="Alternar personagem 3D / 2D"
                          onClick={() => onToggleCharacterDimMode?.()}
                          className={`w-7 h-6 flex items-center justify-center rounded text-[9px] font-mono font-bold border shrink-0 transition-colors ${
                            characterDimMode === '3D'
                              ? 'bg-[#2563eb]/20 border-[#3b82f6]/50 text-[#60a5fa]'
                              : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                          }`}
                        >
                          {characterDimMode}
                        </button>
                      </div>

                      {armatureExpanded && (
                        <button
                          type="button"
                          onClick={() => setSkeletonCollapsed((c) => !c)}
                          className="ml-4 mt-0.5 w-[calc(100%-1rem)] px-2 py-1 rounded-lg hover:bg-white/[0.04] flex items-center justify-between text-[11px] text-[#94a3b8]"
                        >
                          <span className="flex items-center gap-1.5">
                            <Layers className="w-3 h-3 text-[#6ee7b7]" />
                            <span>Armature (71 ossos)</span>
                          </span>
                          <span className="text-[9px] font-mono text-[#64748b]">
                            {skeletonCollapsed ? 'Abrir' : 'Ocultar'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* MoGraph Cloner Layer Row */}
                  {showMograph && mographConfig && (
                    <div
                      data-testid="outliner-mograph-cloner"
                      className={`group px-1.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors border ${
                        selectedMographInOutliner
                          ? 'bg-[#2563eb]/16 border-[#3b82f6]/55 text-white'
                          : 'border-transparent hover:bg-white/[0.04] text-[#e2e8f0]'
                      }`}
                    >
                      <button
                        type="button"
                        title="Alternar etiqueta de cor"
                        onClick={() =>
                          onUpdateMographConfig?.({
                            colorTag: cycleColorTag(mographConfig.colorTag ?? '#a855f7'),
                          })
                        }
                        style={{ backgroundColor: mographConfig.colorTag ?? '#a855f7' }}
                        className="w-1 h-5 rounded-full shrink-0 opacity-90 hover:opacity-100"
                      />
                      <Boxes className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                      <div className="min-w-0 flex-1">
                        {renamingSceneItemId === '__mograph__' ? (
                          <input
                            autoFocus
                            value={renameSceneItemText}
                            onChange={(e) => setRenameSceneItemText(e.target.value)}
                            onBlur={() =>
                              commitSceneRename((next) => onUpdateMographConfig?.({ name: next }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                commitSceneRename((next) => onUpdateMographConfig?.({ name: next }));
                              } else if (e.key === 'Escape') {
                                setRenamingSceneItemId(null);
                              }
                            }}
                            className="w-full px-1.5 py-0.5 rounded bg-[#080c11] border border-purple-400 text-[11px] text-white focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectMographInOutliner?.()}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              startSceneRename('__mograph__', mographName);
                            }}
                            title="Clique para selecionar Cloner no Viewport · Duplo clique para renomear"
                            className="w-full text-left truncate"
                          >
                            <div className="text-[12px] font-medium truncate">{mographName}</div>
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        title="Abrir painel MoGraph C4D"
                        onClick={() => onOpenEffectsPanel?.()}
                        className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/[0.08] text-purple-300/80 hover:text-purple-200 shrink-0 opacity-75 group-hover:opacity-100 transition-opacity"
                      >
                        <Sliders className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title={mographConfig.visible ? 'Ocultar MoGraph' : 'Exibir MoGraph'}
                        onClick={() => onUpdateMographConfig?.({ visible: !mographConfig.visible })}
                        className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/[0.06] text-[#94a3b8] hover:text-white shrink-0"
                      >
                        {mographConfig.visible ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-[#475569]" />
                        )}
                      </button>
                      <button
                        type="button"
                        title={mographConfig.locked ? 'Destravar MoGraph' : 'Travar MoGraph'}
                        onClick={() => onUpdateMographConfig?.({ locked: !mographConfig.locked })}
                        className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/[0.06] text-[#94a3b8] hover:text-white shrink-0"
                      >
                        {mographConfig.locked ? (
                          <Lock className="w-3.5 h-3.5 text-amber-400" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5 text-[#475569]" />
                        )}
                      </button>
                      <button
                        type="button"
                        title="Alternar MoGraph 2D / 3D"
                        onClick={() =>
                          onUpdateMographConfig?.({
                            dimensionMode:
                              (mographConfig.dimensionMode ?? '3D') === '3D' ? '2D' : '3D',
                          })
                        }
                        className={`w-7 h-6 flex items-center justify-center rounded text-[9px] font-mono font-bold border shrink-0 transition-colors ${
                          (mographConfig.dimensionMode ?? '3D') === '3D'
                            ? 'bg-[#2563eb]/20 border-[#3b82f6]/50 text-[#60a5fa]'
                            : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                        }`}
                      >
                        {mographConfig.dimensionMode ?? '3D'}
                      </button>
                    </div>
                  )}

                  {/* Motion Objects Layers (Texto, Forma, Luz, Nulo) */}
                  {filteredMotionObjects.map((obj) => {
                    const isChild = Boolean(obj.parentId);
                    const isSel = obj.id === selectedMotionObjectId;
                    const defaultTag =
                      obj.type === 'text3d'
                        ? '#f97316'
                        : obj.type === 'light'
                          ? '#eab308'
                          : obj.type === 'null'
                            ? '#a855f7'
                            : obj.type === 'spline'
                              ? '#ec4899'
                              : '#10b981';
                    const tagColor = obj.colorTag ?? defaultTag;
                    const TypeIcon =
                      obj.type === 'text3d'
                        ? Type
                        : obj.type === 'light'
                          ? Lightbulb
                          : obj.type === 'null'
                            ? Crosshair
                            : obj.type === 'spline'
                              ? Spline
                              : Shapes;
                    const iconColor =
                      obj.type === 'text3d'
                        ? 'text-orange-400'
                        : obj.type === 'light'
                          ? 'text-amber-400'
                          : obj.type === 'null'
                            ? 'text-purple-400'
                            : obj.type === 'spline'
                              ? 'text-pink-400'
                              : 'text-emerald-400';

                    return (
                      <div
                        key={obj.id}
                        data-testid={`outliner-motion-${obj.id}`}
                        style={isChild ? { marginLeft: '10px' } : undefined}
                        className={`group px-1.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors border ${
                          isSel
                            ? 'bg-[#11243d]/80 border-[#3b82f6]/60 text-white'
                            : 'hover:bg-white/[0.04] border-transparent text-[#e2e8f0]'
                        } ${!obj.visible ? 'opacity-55' : ''}`}
                      >
                        <button
                          type="button"
                          title="Alternar etiqueta de cor"
                          onClick={() =>
                            onUpdateMotionObject?.(obj.id, { colorTag: cycleColorTag(tagColor) })
                          }
                          style={{ backgroundColor: tagColor }}
                          className="w-1 h-5 rounded-full shrink-0 opacity-90 hover:opacity-100"
                        />

                        <TypeIcon className={`w-3.5 h-3.5 shrink-0 ${iconColor}`} />

                        <div className="min-w-0 flex-1">
                          {renamingSceneItemId === obj.id ? (
                            <input
                              autoFocus
                              value={renameSceneItemText}
                              onChange={(e) => setRenameSceneItemText(e.target.value)}
                              onBlur={() =>
                                commitSceneRename((next) =>
                                  onUpdateMotionObject?.(obj.id, { name: next }),
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  commitSceneRename((next) =>
                                    onUpdateMotionObject?.(obj.id, { name: next }),
                                  );
                                } else if (e.key === 'Escape') {
                                  setRenamingSceneItemId(null);
                                }
                              }}
                              className="w-full px-1.5 py-0.5 rounded bg-[#080c11] border border-[#3b82f6] text-[11px] text-white focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectBone(null, false);
                                onSelectMotionObject?.(obj.id);
                              }}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                startSceneRename(obj.id, obj.name);
                              }}
                              title="Clique para selecionar · Duplo clique para renomear"
                              className="w-full text-left min-w-0"
                            >
                              <div className="text-[12px] font-medium truncate flex items-center gap-1">
                                {(obj.componentMeta?.isMaster || obj.componentMeta?.isInstance) && (
                                  <span
                                    title={obj.componentMeta?.isMaster ? 'Master Component' : 'Component Instance'}
                                    className="text-purple-400 text-[10px] shrink-0"
                                  >
                                    ❖
                                  </span>
                                )}
                                <span className="truncate">{obj.name}</span>
                              </div>
                              {obj.parentId && (
                                <div className="text-[9px] text-[#64748b] truncate">
                                  ↳{' '}
                                  {obj.parentId.startsWith('bone:')
                                    ? BONE_LABELS[obj.parentId.slice(5) as BoneName] ??
                                      obj.parentId.slice(5)
                                    : motionObjects.find((p) => p.id === obj.parentId)?.name ??
                                      'Vínculo'}
                                </div>
                              )}
                            </button>
                          )}
                        </div>

                        {/* Quick Hover or Selected Edit / Duplicate / Delete */}
                        <div className={`${isSel ? 'flex' : 'hidden group-hover:flex'} items-center gap-0.5 shrink-0`}>
                          {onOpenMotionObjectProps && (
                            <button
                              type="button"
                              title="Editar propriedades"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenMotionObjectProps(obj.id);
                              }}
                              className="p-0.5 rounded hover:bg-white/[0.08] text-[#94a3b8] hover:text-white"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          )}
                          {onDuplicateMotionObject && (
                            <button
                              type="button"
                              title="Duplicar camada (Ctrl+D)"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDuplicateMotionObject(obj.id);
                              }}
                              className="p-0.5 rounded hover:bg-white/[0.08] text-[#94a3b8] hover:text-white"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          )}
                          {onDeleteMotionObject && (
                            <button
                              type="button"
                              data-testid={`outliner-delete-${obj.id}`}
                              title="Excluir camada (Del)"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteMotionObject(obj.id);
                              }}
                              className="p-0.5 rounded hover:bg-red-500/20 text-[#94a3b8] hover:text-red-400"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* VIS / TRV / 3D Columns */}
                        <button
                          type="button"
                          title={obj.visible ? 'Ocultar camada' : 'Mostrar camada'}
                          onClick={() =>
                            onUpdateMotionObject?.(obj.id, { visible: !obj.visible })
                          }
                          className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/[0.06] text-[#94a3b8] hover:text-white shrink-0"
                        >
                          {obj.visible ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-[#475569]" />
                          )}
                        </button>
                        <button
                          type="button"
                          title={obj.locked ? 'Destravar camada' : 'Travar camada'}
                          onClick={() => onUpdateMotionObject?.(obj.id, { locked: !obj.locked })}
                          className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/[0.06] text-[#94a3b8] hover:text-white shrink-0"
                        >
                          {obj.locked ? (
                            <Lock className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5 text-[#475569]" />
                          )}
                        </button>
                        <button
                          type="button"
                          data-testid={`outliner-dim-${obj.id}`}
                          title={`Modo ${obj.dimensionMode} — clique para alternar 2D/3D`}
                          onClick={() =>
                            onUpdateMotionObject?.(obj.id, {
                              dimensionMode: obj.dimensionMode === '2D' ? '3D' : '2D',
                            })
                          }
                          className={`w-7 h-6 flex items-center justify-center rounded text-[9px] font-mono font-bold border shrink-0 transition-colors ${
                            obj.dimensionMode === '3D'
                              ? 'bg-[#2563eb]/25 border-[#3b82f6]/60 text-[#60a5fa]'
                              : 'bg-white/[0.03] border-white/[0.08] text-[#64748b]'
                          }`}
                        >
                          {obj.dimensionMode}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* PERSONAGEM Section */}
          <div className="px-4 py-4 space-y-3 border-b border-white/[0.06]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#64748b]">
                Personagem
              </span>
              <button
                type="button"
                onClick={() =>
                  onOpenImportCharacter ? onOpenImportCharacter() : onSetActiveLeftTab('setup')
                }
                title="Importar ou trocar personagem"
                aria-label="Importar ou trocar personagem"
                className="p-1 rounded-md text-[#7c8ca1] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="rounded-xl bg-[#0e141c] border border-white/[0.07] p-2.5 flex items-center gap-3">
              {/* Thumbnail Stage */}
              <div className="relative w-14 h-16 rounded-lg bg-[#080c11] border border-white/[0.07] flex items-center justify-center shrink-0 overflow-hidden">
                <svg viewBox="0 0 48 56" className="w-10 h-12">
                  <circle cx="24" cy="12" r="4" fill="#6ee7b7" />
                  <line x1="24" y1="16" x2="24" y2="31" stroke="#6ee7b7" strokeWidth="3" strokeLinecap="round" />
                  <line x1="24" y1="19" x2="14" y2="27" stroke="#5eead4" strokeWidth="2.4" strokeLinecap="round" />
                  <line x1="24" y1="19" x2="34" y2="27" stroke="#5eead4" strokeWidth="2.4" strokeLinecap="round" />
                  <line x1="24" y1="31" x2="18" y2="45" stroke="#5eead4" strokeWidth="2.6" strokeLinecap="round" />
                  <line x1="24" y1="31" x2="30" y2="45" stroke="#5eead4" strokeWidth="2.6" strokeLinecap="round" />
                </svg>
                <span
                  className={`absolute top-1 right-1 px-1 py-0.5 rounded-[4px] text-[7px] font-bold tracking-wider uppercase leading-none ${
                    activeCharacter?.status === 'READY'
                      ? 'bg-[#6ee7b7] text-[#052e16]'
                      : 'bg-amber-400 text-black'
                  }`}
                >
                  {activeCharacter?.status === 'READY' ? 'READY' : 'RIG'}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-white truncate">
                  {shortCharName}
                </div>
                <div className="text-[11px] font-mono text-[#7c8ca1] truncate mt-0.5">
                  {charHeightLabel} · {charFormatLabel}
                </div>
                <div className="flex items-center gap-1.5 mt-2">
                  <span className="px-2 py-0.5 rounded bg-[#151e28] border border-white/[0.07] text-[10px] font-medium text-[#cbd5e1]">
                    {activeCharacter?.status === 'READY' ? 'Rigged' : 'Unrigged'}
                  </span>
                  {onRunDeformationSuite && (
                    <button
                      type="button"
                      onClick={onRunDeformationSuite}
                      title="Executar os 12 testes de deformação"
                      className={`px-2 py-0.5 rounded border text-[10px] font-medium transition-colors ${
                        deformationTestStatus === 'passed'
                          ? 'bg-[#102926] border-[#34d399]/40 text-[#6ee7b7]'
                          : deformationTestStatus === 'failed'
                            ? 'bg-red-500/15 border-red-400/40 text-red-300'
                            : 'bg-[#151e28] border-white/[0.07] text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      12 testes
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* VISUALIZAÇÃO Section */}
          <div className="px-4 py-4 space-y-3.5 border-b border-white/[0.06]">
            <div className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#64748b]">
              Visualização
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[#e2e8f0] truncate">
                    Guias de câmera
                  </div>
                  <div className="text-[11px] text-[#64748b] truncate">
                    Terços e área segura
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={cameraGuidesOn}
                  aria-label="Guias de câmera"
                  onClick={() => {
                    const next = !cameraGuidesOn;
                    onUpdateStageCamera({
                      guides: { ...stageCamera.guides, thirds: next, safeAreas: next },
                    });
                  }}
                  className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
                    cameraGuidesOn ? 'bg-[#34d399]' : 'bg-[#1e293b]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                      cameraGuidesOn ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[#e2e8f0] truncate">
                    Rastro de movimento
                  </div>
                  <div className="text-[11px] text-[#64748b] truncate">
                    Onion skin
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={motionGuidesOn}
                  aria-label="Rastro de movimento e Onion skin"
                  onClick={() => {
                    onToggleTrails?.();
                    onToggleOnion?.();
                  }}
                  className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
                    motionGuidesOn ? 'bg-[#34d399]' : 'bg-[#1e293b]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                      motionGuidesOn ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onOpenSceneSettings
                  ? onOpenSceneSettings()
                  : (onSetActiveLeftTab('setup'), onSetActiveSetupSubTab('stage'))
              }
              className="w-full py-2 px-3 rounded-xl bg-[#0f161f] hover:bg-[#151f2b] border border-white/[0.08] text-[12px] font-medium text-[#cbd5e1] hover:text-white flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <Settings className="w-3.5 h-3.5 text-[#7c8ca1]" />
              <span>Configurações da cena</span>
            </button>
          </div>

          {/* Section A: Animation Layers (Top-to-bottom stack: Overrides -> Base -> Source Clip) */}
          <div className="shrink-0 border-b border-border-subtle bg-surface-subtle/50 flex flex-col max-h-[38%]">
            <div className="px-2.5 py-2 flex items-center justify-between gap-1 border-b border-border-hairline">
              <button
                type="button"
                onClick={() => setLayersCollapsed((c) => !c)}
                className="flex items-center gap-1.5 text-[11px] font-semibold text-text-strong hover:text-accent-primary transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                {layersCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5 text-text-muted" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
                )}
                <Layers className="w-3.5 h-3.5 text-accent-primary" />
                <span>Layers</span>
                <span className="px-1.5 py-0.2 rounded-full bg-surface-hover text-[9px] font-mono text-text-secondary">
                  {layers.length}
                </span>
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onAddLayer}
                  title="Adicionar nova camada de animação"
                  aria-label="Adicionar nova camada de animação"
                  className="px-2 py-0.5 rounded-full bg-accent-primary-muted hover:bg-accent-primary/25 border border-accent-primary/35 text-[10px] font-semibold text-accent-primary flex items-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <Plus className="w-3 h-3" />
                  <span>Layer</span>
                </button>
                <button
                  type="button"
                  onClick={() => activeLayer && onMoveLayer(activeLayer.id, -1)}
                  disabled={!activeLayer || activeLayer.isBase}
                  title="Mover camada para cima"
                  aria-label="Mover camada para cima"
                  className="p-1 rounded-full bg-surface-pill text-text-secondary hover:text-text-strong disabled:opacity-30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => activeLayer && onMoveLayer(activeLayer.id, 1)}
                  disabled={!activeLayer || activeLayer.isBase}
                  title="Mover camada para baixo"
                  aria-label="Mover camada para baixo"
                  className="p-1 rounded-full bg-surface-pill text-text-secondary hover:text-text-strong disabled:opacity-30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              </div>
            </div>

            {!layersCollapsed && (
              <div className="overflow-y-auto p-2 space-y-1.5 text-xs">
                <div className="space-y-1">
                  {[
                    ...layers.filter((l) => !l.isBase).reverse(),
                    ...layers.filter((l) => l.isBase),
                  ].map((layer) => {
                    const isSelected = layer.id === activeLayerId;
                    const layerKeyCount = keyframes.filter((k) => k.layerId === layer.id).length;
                    const layerBoneCount = new Set(
                      keyframes.filter((k) => k.layerId === layer.id).map((k) => k.bone),
                    ).size;
                    const dimmedBySolo = anyLayerSolo && !layer.isBase && !layer.solo;
                    const hasCustomMask =
                      !layer.isBase &&
                      layer.mask &&
                      Object.values(layer.mask).some((v) => v === false);

                    return (
                      <div
                        key={layer.id}
                        onClick={() => onSelectLayer(layer.id)}
                        className={`relative overflow-hidden px-2.5 py-1.5 rounded-xl border cursor-pointer transition-all duration-150 ${
                          isSelected
                            ? 'bg-[#00D2FF]/15 border-[#00D2FF]/50 text-cyan-100 shadow-[0_0_12px_rgba(0,210,255,0.12)]'
                            : 'bg-black/30 border-white/[0.07] text-slate-300 hover:bg-white/[0.04]'
                        } ${layer.muted || dimmedBySolo ? 'opacity-55' : ''}`}
                      >
                        {/* Weight indicator bar along bottom */}
                        {!layer.isBase && (
                          <div
                            style={{ width: `${Math.round(layer.weight * 100)}%` }}
                            className={`absolute left-0 bottom-0 h-[2px] transition-all ${
                              layer.additive ? 'bg-[#00D2FF]/70' : 'bg-purple-400/75'
                            }`}
                          />
                        )}

                        <div className="flex items-center justify-between gap-1.5">
                          <div className="min-w-0 flex-1 flex items-center gap-1.5">
                            {renamingLayerId === layer.id ? (
                              <input
                                autoFocus
                                value={renameLayerText}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => setRenameLayerText(e.target.value)}
                                onBlur={() => {
                                  if (renameLayerText.trim()) {
                                    onUpdateLayer(layer.id, { name: renameLayerText.trim() });
                                  }
                                  setRenamingLayerId(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    if (renameLayerText.trim()) {
                                      onUpdateLayer(layer.id, { name: renameLayerText.trim() });
                                    }
                                    setRenamingLayerId(null);
                                  } else if (e.key === 'Escape') {
                                    setRenamingLayerId(null);
                                  }
                                }}
                                className="w-full px-1.5 py-0.5 rounded bg-[#0d1014] border border-[#00D2FF] text-[11px] text-white focus:outline-none"
                              />
                            ) : (
                              <>
                                <span
                                  onDoubleClick={(e) => {
                                    e.stopPropagation();
                                    setRenamingLayerId(layer.id);
                                    setRenameLayerText(layer.name);
                                  }}
                                  title="Duplo clique para renomear camada"
                                  className="truncate text-[11px] font-semibold"
                                >
                                  {layer.name}
                                </span>
                                {layerKeyCount > 0 && (
                                  <span
                                    title={`${layerKeyCount} keyframes em ${layerBoneCount} ossos`}
                                    className="px-1.5 py-0.2 rounded-full bg-amber-500/15 text-amber-300 text-[9px] font-mono shrink-0"
                                  >
                                    ◆{layerKeyCount}
                                  </span>
                                )}
                                {hasCustomMask && (
                                  <span
                                    title="Camada com máscara de região ativa"
                                    className="px-1 py-0.2 rounded bg-purple-500/20 text-purple-300 text-[8px] font-mono shrink-0"
                                  >
                                    MSK
                                  </span>
                                )}
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            {!layer.isBase ? (
                              <button
                                title={
                                  layer.additive
                                    ? 'Modo Additive (soma sobre camadas inferiores) — clique para Override'
                                    : 'Modo Override (substitui pelo peso) — clique para Additive'
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateLayer(layer.id, { additive: !layer.additive });
                                }}
                                className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold transition-colors ${
                                  layer.additive
                                    ? 'bg-[#00D2FF]/20 text-[#00D2FF]'
                                    : 'bg-purple-500/25 text-purple-200'
                                }`}
                              >
                                {layer.additive ? 'ADD' : 'OVR'}
                              </button>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[8px] font-mono text-slate-400">
                                BASE
                              </span>
                            )}
                            <button
                              title={layer.muted ? 'Ativar camada' : 'Mutar camada'}
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateLayer(layer.id, { muted: !layer.muted });
                              }}
                              className={`p-0.5 rounded transition-colors ${
                                layer.muted ? 'text-red-400' : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              {layer.muted ? (
                                <VolumeX className="w-3 h-3" />
                              ) : (
                                <Volume2 className="w-3 h-3" />
                              )}
                            </button>
                            {!layer.isBase && (
                              <button
                                title="Solo (isolar esta camada)"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateLayer(layer.id, { solo: !layer.solo });
                                }}
                                className={`px-1 rounded text-[9px] font-mono transition-colors ${
                                  layer.solo
                                    ? 'bg-amber-500 text-black font-bold'
                                    : 'text-slate-500 hover:text-slate-200'
                                }`}
                              >
                                S
                              </button>
                            )}
                            <button
                              title={layer.locked ? 'Desbloquear camada' : 'Bloquear camada contra edição'}
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateLayer(layer.id, { locked: !layer.locked });
                              }}
                              className="p-0.5 text-slate-400 hover:text-white"
                            >
                              {layer.locked ? (
                                <Lock className="w-3 h-3 text-amber-400" />
                              ) : (
                                <Unlock className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Bottom Reference: Source Clip */}
                  <div className="px-2.5 py-1 rounded-xl bg-black/20 border border-white/[0.05] flex items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span className="truncate">
                      Source clip{activeClipName ? `: ${activeClipName}` : ''}
                    </span>
                    <Lock className="w-3 h-3 shrink-0" />
                  </div>
                </div>

                {/* Active Layer Controls & Body Mask */}
                {activeLayer && (
                  <div className="p-2 rounded-xl bg-black/30 border border-white/[0.08] space-y-2">
                    {!activeLayer.isBase && (
                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="text-slate-400 shrink-0">Peso</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={activeLayer.weight}
                          style={getSliderFillStyle(activeLayer.weight, 0, 1)}
                          onChange={(e) =>
                            onUpdateLayer(activeLayer.id, { weight: Number(e.target.value) })
                          }
                          className="studio-slider flex-1"
                        />
                        <span className="font-mono tabular-nums text-[#00D2FF] w-8 text-right">
                          {Math.round(activeLayer.weight * 100)}%
                        </span>
                      </div>
                    )}

                    {/* Action strip */}
                    <div className="flex flex-wrap items-center gap-1 text-[10px]">
                      <button
                        onClick={() => {
                          setRenamingLayerId(activeLayer.id);
                          setRenameLayerText(activeLayer.name);
                        }}
                        title="Renomear camada"
                        className="p-1 rounded bg-white/[0.05] hover:bg-white/[0.1] text-slate-300"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      {!activeLayer.isBase && (
                        <>
                          <button
                            onClick={() => setLayerMaskOpen((o) => !o)}
                            title="Definir regiões do corpo desta camada"
                            className={`px-2 py-0.5 rounded border text-[10px] transition-colors ${
                              layerMaskOpen
                                ? 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                                : 'bg-white/[0.05] border-white/[0.08] text-slate-300 hover:text-white'
                            }`}
                          >
                            Máscara
                          </button>
                          <button
                            onClick={() => onMergeLayerDown(activeLayer.id)}
                            title="Mesclar camada selecionada na Base"
                            className="px-2 py-0.5 rounded bg-white/[0.05] hover:bg-white/[0.1] text-slate-200"
                          >
                            Merge ↓
                          </button>
                          <button
                            onClick={() => onDuplicateLayer(activeLayer.id)}
                            title="Duplicar camada"
                            className="p-1 rounded bg-white/[0.05] hover:bg-white/[0.1] text-slate-300"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </>
                      )}
                      {layers.length > 1 && (
                        <button
                          onClick={onFlattenLayers}
                          title="Mesclar todas as camadas na Base"
                          className="px-2 py-0.5 rounded bg-white/[0.05] hover:bg-white/[0.1] text-slate-200"
                        >
                          Flatten
                        </button>
                      )}
                      <button
                        onClick={() => onClearLayerKeys(activeLayer.id)}
                        title="Limpar todos os keyframes desta camada"
                        className="px-2 py-0.5 rounded bg-white/[0.05] hover:bg-amber-500/20 text-slate-300 hover:text-amber-200"
                      >
                        Limpar Keys
                      </button>
                      {!activeLayer.isBase && (
                        <button
                          onClick={() => onDeleteLayer(activeLayer.id)}
                          title="Excluir camada"
                          className="ml-auto p-1 rounded bg-red-500/20 hover:bg-red-500/35 text-red-300"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {/* Per-Layer Body Region Mask */}
                    {!activeLayer.isBase && layerMaskOpen && (
                      <div className="pt-1.5 border-t border-white/[0.08] space-y-1.5">
                        <div className="flex items-center justify-between text-[9px] text-slate-400">
                          <span>Regiões afetadas</span>
                          <div className="flex gap-1">
                            <button
                              onClick={() =>
                                onUpdateLayer(activeLayer.id, {
                                  mask: {
                                    head: true,
                                    torso: true,
                                    leftArm: true,
                                    rightArm: true,
                                    leftLeg: true,
                                    rightLeg: true,
                                  },
                                })
                              }
                              className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:text-white"
                            >
                              Full
                            </button>
                            <button
                              onClick={() =>
                                onUpdateLayer(activeLayer.id, {
                                  mask: {
                                    head: true,
                                    torso: true,
                                    leftArm: true,
                                    rightArm: true,
                                    leftLeg: false,
                                    rightLeg: false,
                                  },
                                })
                              }
                              className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:text-white"
                            >
                              Upper
                            </button>
                            <button
                              onClick={() =>
                                onUpdateLayer(activeLayer.id, {
                                  mask: {
                                    head: false,
                                    torso: false,
                                    leftArm: false,
                                    rightArm: false,
                                    leftLeg: true,
                                    rightLeg: true,
                                  },
                                })
                              }
                              className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:text-white"
                            >
                              Lower
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-1 text-[10px]">
                          {(
                            [
                              ['head', 'Head'],
                              ['torso', 'Torso'],
                              ['leftArm', 'L.Arm'],
                              ['rightArm', 'R.Arm'],
                              ['leftLeg', 'L.Leg'],
                              ['rightLeg', 'R.Leg'],
                            ] as [BodyMaskRegion, string][]
                          ).map(([reg, lbl]) => {
                            const on = activeLayer.mask?.[reg] !== false;
                            return (
                              <button
                                key={reg}
                                onClick={() =>
                                  onUpdateLayer(activeLayer.id, {
                                    mask: {
                                      head: activeLayer.mask?.head ?? true,
                                      torso: activeLayer.mask?.torso ?? true,
                                      leftArm: activeLayer.mask?.leftArm ?? true,
                                      rightArm: activeLayer.mask?.rightArm ?? true,
                                      leftLeg: activeLayer.mask?.leftLeg ?? true,
                                      rightLeg: activeLayer.mask?.rightLeg ?? true,
                                      [reg]: !on,
                                    },
                                  })
                                }
                                className={`py-0.5 rounded border text-center transition-colors ${
                                  on
                                    ? 'bg-[#00D2FF]/15 border-[#00D2FF]/40 text-cyan-200'
                                    : 'bg-black/30 border-white/[0.06] text-slate-500'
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
                )}
              </div>
            )}
          </div>

          {/* Section B: Skeleton Outliner */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="px-2 py-1.5 border-b border-white/[0.06] flex items-center justify-between gap-1 text-[10px] text-slate-400 whitespace-nowrap">
              <button
                onClick={() => setSkeletonCollapsed((c) => !c)}
                className="flex items-center gap-0.5 font-semibold text-slate-200 hover:text-[#00D2FF] transition-colors shrink-0"
              >
                {skeletonCollapsed ? (
                  <ChevronRight className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
                <span>Skeleton</span>
              </button>
              <div className="flex items-center gap-1.5 shrink-0">
                <label className="flex items-center gap-0.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showIkRows}
                    onChange={() => setShowIkRows(!showIkRows)}
                    className="accent-cyan-400"
                  />
                  <span>IK</span>
                </label>
                <label className="flex items-center gap-0.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPoleRows}
                    onChange={() => setShowPoleRows(!showPoleRows)}
                    className="accent-cyan-400"
                  />
                  <span>Poles</span>
                </label>
                <label
                  title={getHonestLabel('honest.outlinerFingers.tooltip')}
                  className="flex items-center gap-0.5 opacity-55 cursor-not-allowed"
                >
                  <input
                    type="checkbox"
                    disabled
                    aria-disabled="true"
                    aria-label={getHonestLabel('honest.outlinerFingers.tooltip')}
                    checked={false}
                    onChange={() => {}}
                    className="accent-cyan-400 cursor-not-allowed"
                  />
                  <span>Fingers</span>
                  <span className="px-1 py-0.5 leading-none rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[7px]">
                    {getHonestLabel('badge.comingSoon')}
                  </span>
                </label>
                <button
                  onClick={() => setOnlyKeyedBones((v) => !v)}
                  title="Mostrar apenas ossos com keyframe na camada ativa"
                  className={`px-1.5 py-0.5 rounded text-[9px] font-mono border transition-colors ${
                    onlyKeyedBones
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                      : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  ◆ Keys
                </button>
              </div>
            </div>

            {!skeletonCollapsed && (
              <div className="flex-1 overflow-y-auto py-1">
                {renderBoneTree('Hips', 0) ?? (
                  <div className="px-3 py-4 text-center text-[11px] text-slate-500">
                    Nenhum osso com keyframe em &ldquo;{activeLayer?.name}&rdquo;.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SETUP PANEL */}
      {activeLeftTab === 'setup' && layout.setup && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Setup 7 sub-tabs */}
          <div className="flex flex-wrap border-b border-white/[0.08] bg-white/[0.02] p-1 gap-0.5">
            {visibleSetupTabs.map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => onSetActiveSetupSubTab(id)}
                className={`flex-1 min-w-[64px] py-1.5 px-1 text-[10px] font-medium flex flex-col items-center gap-0.5 rounded-lg transition-all duration-200 ease-out ${
                  effectiveSetupTab === id
                    ? 'bg-[#00D2FF]/15 text-[#00D2FF] border border-[#00D2FF]/30'
                    : 'border border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
            {/* 3.2 CHARACTER */}
            {effectiveSetupTab === 'character' && !isRiggingActive && (
              <>
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={charSearch}
                      onChange={(e) => setCharSearch(e.target.value)}
                      placeholder="Search by name"
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-black/30 border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-[#00D2FF] transition-colors"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={charSort}
                      onChange={(e) => setCharSort(e.target.value as typeof charSort)}
                      className="px-2.5 py-1 rounded-xl bg-black/30 border border-white/10 text-[11px] text-slate-200 focus:outline-none focus:border-[#00D2FF]"
                    >
                      <option value="newest">Sort: Newest</option>
                      <option value="name">Sort: Name</option>
                      <option value="rigging">Sort: Needs rigging first</option>
                      <option value="tag">Sort: Tag</option>
                    </select>
                    <button
                      onClick={() => {
                        setEditTagsMode(!editTagsMode);
                        if (!litTag && allTags.length > 0) setLitTag(allTags[0]);
                      }}
                      className={`px-2 py-1 rounded-sm text-[10px] font-semibold border ${
                        editTagsMode
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                          : 'bg-[#191d24] border-[#2a303c] text-slate-300'
                      }`}
                    >
                      {editTagsMode ? 'DONE TAGS' : 'EDIT TAGS'}
                    </button>
                  </div>

                  {/* Status Filters */}
                  <div className="flex flex-wrap gap-1 text-[10px] font-mono">
                    <button
                      onClick={() => setCharFilter('all')}
                      className={`px-2 py-0.5 rounded-sm border ${
                        charFilter === 'all'
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-300'
                          : 'border-[#262b34] bg-[#161920] text-slate-400'
                      }`}
                    >
                      ALL {characters.length}
                    </button>
                    <button
                      onClick={() => setCharFilter('ready')}
                      className={`px-2 py-0.5 rounded-sm border ${
                        charFilter === 'ready'
                          ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                          : 'border-[#262b34] bg-[#161920] text-slate-400'
                      }`}
                    >
                      ■ READY {characters.filter((c) => c.status === 'READY').length}
                    </button>
                    <button
                      onClick={() => setCharFilter('needs')}
                      className={`px-2 py-0.5 rounded-sm border ${
                        charFilter === 'needs'
                          ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                          : 'border-[#262b34] bg-[#161920] text-slate-400'
                      }`}
                    >
                      ■ NEEDS RIGGING {characters.filter((c) => c.status === 'NEEDS RIGGING').length}
                    </button>
                  </div>

                  {/* Tags bar / Edit Tags bar */}
                  {editTagsMode ? (
                    <div className="p-2 rounded bg-[#161a21] border border-cyan-500/40 space-y-2">
                      <div className="flex gap-1">
                        <input
                          value={newTagInput}
                          onChange={(e) => setNewTagInput(e.target.value)}
                          placeholder="New tag..."
                          className="flex-1 px-2 py-1 rounded bg-[#0d1014] border border-[#2a303c] text-[11px]"
                        />
                        <button
                          onClick={() => {
                            const t = newTagInput.trim().toLowerCase();
                            if (!t) return;
                            setLitTag(t);
                            if (primarySelectedChar && !primarySelectedChar.tags.includes(t)) {
                              onUpdateCharacterTags(primarySelectedChar.id, [...primarySelectedChar.tags, t]);
                            }
                            setNewTagInput('');
                          }}
                          className="px-2 py-1 rounded bg-cyan-500/20 text-cyan-300 text-[11px]"
                        >
                          Add
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {allTags.map((t) => (
                          <button
                            key={t}
                            onClick={() => setLitTag(t)}
                            className={`px-1.5 py-0.5 rounded text-[10px] border ${
                              litTag === t
                                ? 'bg-cyan-500 text-black font-bold border-cyan-400'
                                : 'bg-[#0e1116] border-[#262b34] text-slate-300'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Click a character tile below to toggle the lit tag.
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1 text-[10px]">
                      <Tag className="w-3 h-3 text-slate-500 mr-0.5" />
                      {allTags.map((t) => {
                        const on = activeTagFilters.includes(t);
                        return (
                          <button
                            key={t}
                            onClick={() =>
                              setActiveTagFilters((prev) =>
                                on ? prev.filter((x) => x !== t) : [...prev, t],
                              )
                            }
                            className={`px-1.5 py-0.5 rounded border ${
                              on
                                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                                : 'bg-[#161920] border-[#262b34] text-slate-400'
                            }`}
                          >
                            {t}
                          </button>
                        );
                      })}
                      {activeTagFilters.length > 0 && (
                        <button
                          onClick={() => setActiveTagFilters([])}
                          className="text-slate-400 hover:text-white ml-1"
                        >
                          ✕ clear
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Characters Grid */}
                <div>
                  <div className="text-[10px] font-semibold tracking-wider text-slate-400 mb-1.5">
                    CHARACTERS
                  </div>
                  <div className="grid grid-cols-2 gap-2">{builtInChars.map(renderCharacterTile)}</div>
                </div>

                {/* My Characters Grid */}
                {myChars.length > 0 && (
                  <div>
                    <div className="text-[10px] font-semibold tracking-wider text-slate-400 mb-1.5">
                      MY CHARACTERS
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {myChars.map(renderCharacterTile)}
                    </div>
                  </div>
                )}

                {/* Selected Character Action Bar */}
                {primarySelectedChar && !editTagsMode && (
                  <div className="p-2 rounded bg-[#161920] border border-[#272d38] space-y-2">
                    {selectedCharIds.length > 1 ? (
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-200 font-semibold">
                          {selectedCharIds.length} picked
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() =>
                              onDeleteCharacters(
                                selectedCharIds.filter(
                                  (id) => !characters.find((c) => c.id === id)?.builtIn,
                                ),
                              )
                            }
                            className="px-2 py-1 rounded bg-red-500/20 text-red-300 text-[10px]"
                          >
                            Delete {selectedCharIds.length}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          {renamingId === primarySelectedChar.id ? (
                            <div className="flex gap-1 w-full">
                              <input
                                value={renameText}
                                onChange={(e) => setRenameText(e.target.value)}
                                className="flex-1 min-w-0 px-1.5 py-0.5 bg-[#0d1014] border border-cyan-400 rounded text-xs"
                              />
                              <button
                                onClick={() => {
                                  if (renameText.trim()) {
                                    onRenameCharacter(primarySelectedChar.id, renameText.trim());
                                  }
                                  setRenamingId(null);
                                }}
                                className="px-2 py-0.5 bg-cyan-500/20 text-cyan-300 rounded text-[10px] shrink-0"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="min-w-0 flex-1">
                                <div
                                  title={primarySelectedChar.name}
                                  className="font-semibold text-slate-100 truncate"
                                >
                                  {primarySelectedChar.name}
                                </div>
                                <div className="text-[10px] text-slate-400 font-mono truncate">
                                  {primarySelectedChar.skeletonType} · {primarySelectedChar.heightMeters}m
                                  {primarySelectedChar.blendSourceName
                                    ? ` · ${primarySelectedChar.blendSourceName}`
                                    : ''}
                                </div>
                              </div>
                              <button
                                onClick={() => onWearCharacter(primarySelectedChar.id)}
                                className="px-2.5 py-1 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 font-semibold text-[11px] shrink-0"
                              >
                                Wear
                              </button>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-1 pt-1 border-t border-[#252a33]">
                          <button
                            onClick={() =>
                              onStartRigging(
                                primarySelectedChar.id,
                                primarySelectedChar.status === 'NEEDS RIGGING' ? 'dots' : 'skeleton',
                              )
                            }
                            disabled={primarySelectedChar.builtIn && !primarySelectedChar.glbUrl}
                            title="Ajustar Rig / Pontos e Esqueleto"
                            className="flex-1 py-1 rounded bg-[#1e232c] hover:bg-[#282f3b] text-slate-200 disabled:opacity-35 flex items-center justify-center gap-1 text-[10px]"
                          >
                            <Settings className="w-3 h-3" />
                            <span>Ajustar Rig</span>
                          </button>
                          {onToggleWeightHeatmap && primarySelectedChar.hasSkeleton && (
                            <button
                              onClick={onToggleWeightHeatmap}
                              title="Visualizar Mapa de Calor de Pesos (Skin Weights)"
                              className={`px-2 py-1 rounded text-[10px] font-medium border ${
                                weightHeatmap
                                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                                  : 'bg-[#1e232c] border-transparent text-slate-300 hover:bg-[#282f3b]'
                              }`}
                            >
                              Pesos
                            </button>
                          )}
                          {onRunDeformationSuite && primarySelectedChar.hasSkeleton && (
                            <button
                              onClick={onRunDeformationSuite}
                              title="Executar os 12 Testes de Deformação, Simetria L/R e Integridade de Pesos (skinWeight)"
                              className="px-2 py-1 rounded text-[10px] font-medium bg-[#1e232c] text-cyan-300 hover:bg-[#282f3b]"
                            >
                              12 Testes
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setRenamingId(primarySelectedChar.id);
                              setRenameText(primarySelectedChar.name);
                            }}
                            disabled={primarySelectedChar.builtIn}
                            title="Rename"
                            className="p-1.5 rounded bg-[#1e232c] hover:bg-[#282f3b] text-slate-200 disabled:opacity-35"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            data-testid="setup-materials-button"
                            onClick={() => onOpenMaterials(primarySelectedChar.id)}
                            title="Materials & FBX Textures"
                            className="p-1.5 rounded bg-[#1e232c] hover:bg-[#282f3b] text-cyan-300"
                          >
                            <Box className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => onDeleteCharacters([primarySelectedChar.id])}
                            disabled={primarySelectedChar.builtIn}
                            title="Delete"
                            className="p-1.5 rounded bg-[#1e232c] hover:bg-red-500/20 text-red-300 disabled:opacity-35"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </>
            )}

            {/* RIGGING WIZARD (1: Dots, 2: Skeleton, 3: Bound) */}
            {effectiveSetupTab === 'character' && isRiggingActive && riggingChar && (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-[#252a33] pb-2">
                  <div>
                    <div className="font-semibold text-amber-300">
                      Auto-Rigging: {riggingChar.name}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Step {rigStage === 'dots' ? '1 — The Dots' : rigStage === 'skeleton' ? '2 — The Skeleton' : '3 — Bound & Ready'}
                    </div>
                  </div>
                  <button
                    onClick={onCloseRigging}
                    className="px-2 py-1 rounded bg-[#1e232c] text-slate-300 hover:text-white text-[10px]"
                  >
                    Close
                  </button>
                </div>

                {rigStage === 'dots' && (
                  <div className="space-y-2.5">
                    <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300">
                      Dots placed · press Rig to build skeleton
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => onTurnRigModel(-1)}
                        className="py-1.5 rounded bg-[#1a1e26] border border-[#2a303c] hover:border-slate-500"
                      >
                        ↺ Turn left 90°
                      </button>
                      <button
                        onClick={() => onTurnRigModel(1)}
                        className="py-1.5 rounded bg-[#1a1e26] border border-[#2a303c] hover:border-slate-500"
                      >
                        ↻ Turn right 90°
                      </button>
                    </div>
                    <div
                      title={getHonestLabel('honest.rigFingers.tooltip')}
                      className="flex items-center justify-between gap-2 opacity-60"
                    >
                      <span className="text-slate-400 flex items-center gap-1.5">
                        <span>Fingers</span>
                        <span className="px-1 py-0.2 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[9px]">
                          {getHonestLabel('badge.comingSoon')}
                        </span>
                      </span>
                      <select
                        disabled
                        aria-disabled="true"
                        aria-label={getHonestLabel('honest.rigFingers.tooltip')}
                        value={rigFingersCount}
                        onChange={(e) => setRigFingersCount(e.target.value as typeof rigFingersCount)}
                        className="px-2 py-1 rounded bg-[#0d1014] border border-[#2a303c] cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                      >
                        <option value="5">Five fingers</option>
                        <option value="4">Four (no pinky)</option>
                        <option value="3">Three</option>
                        <option value="mitten">Mitten</option>
                      </select>
                    </div>
                    <label
                      title={getHonestLabel('honest.rigMirror.tooltip')}
                      className="flex items-center justify-between gap-2 opacity-60 cursor-not-allowed"
                    >
                      <span className="text-slate-300 flex items-center gap-1.5">
                        <span>Mirror left and right</span>
                        <span className="px-1 py-0.2 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[9px]">
                          {getHonestLabel('badge.comingSoon')}
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        disabled
                        aria-disabled="true"
                        aria-label={getHonestLabel('honest.rigMirror.tooltip')}
                        checked={rigMirror}
                        onChange={() => {}}
                        className="accent-cyan-400 cursor-not-allowed"
                      />
                    </label>
                    <div className="flex gap-2 pt-2">
                      <button
                        onClick={onResetRigDots}
                        className="flex-1 py-1.5 rounded bg-[#1a1e26] border border-[#2a303c] text-slate-300"
                      >
                        Reset dots
                      </button>
                      <button
                        onClick={() => onSetRigStage('skeleton')}
                        className="flex-1 py-1.5 rounded bg-cyan-500 text-black font-bold"
                      >
                        Rig →
                      </button>
                    </div>
                  </div>
                )}

                {rigStage === 'skeleton' && (
                  <div className="space-y-2.5">
                    <div className="p-2 rounded bg-cyan-500/10 border border-cyan-500/30 text-[11px] text-cyan-300">
                      Skeleton built: middle yellow, left blue, right red
                    </div>
                    <div title={getHonestLabel('honest.rigCloth.tooltip')} className="opacity-60">
                      <div className="text-[10px] text-slate-400 mb-1 flex items-center gap-1.5">
                        <span>Cloth &amp; Props Tagging</span>
                        <span className="px-1 py-0.2 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[9px]">
                          {getHonestLabel('badge.comingSoon')}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(['body', 'cloth', 'prop'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            disabled
                            aria-disabled="true"
                            aria-label={getHonestLabel('honest.rigCloth.tooltip')}
                            className={`py-1 rounded capitalize border text-[10px] cursor-not-allowed ${
                              rigClothMode === m
                                ? 'bg-[#161920] border-[#262b34] text-slate-400'
                                : 'bg-[#161920] border-[#262b34] text-slate-500'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>
                    <label
                      title={getHonestLabel('honest.rigEnvelopes.tooltip')}
                      className="flex items-center justify-between gap-2 opacity-60 cursor-not-allowed"
                    >
                      <span className="text-slate-300 flex items-center gap-1.5">
                        <span>Show envelopes</span>
                        <span className="px-1 py-0.2 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[9px]">
                          {getHonestLabel('badge.comingSoon')}
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        disabled
                        aria-disabled="true"
                        aria-label={getHonestLabel('honest.rigEnvelopes.tooltip')}
                        checked={false}
                        onChange={() => {}}
                        className="accent-cyan-400 cursor-not-allowed"
                      />
                    </label>
                    <div className="flex gap-2 pt-2">
                      <button
                        onClick={() => onSetRigStage('dots')}
                        className="flex-1 py-1.5 rounded bg-[#1a1e26] border border-[#2a303c] text-slate-300"
                      >
                        ◂ Back to dots
                      </button>
                      <button
                        onClick={onBindAndWear}
                        className="flex-1 py-1.5 rounded bg-emerald-500 text-black font-bold"
                      >
                        Bind &amp; wear ✓
                      </button>
                    </div>
                  </div>
                )}

                {rigStage === 'bound' && (
                  <div className="space-y-2.5">
                    <div className="p-2 rounded bg-emerald-500/15 border border-emerald-500/40 text-[11px] text-emerald-300">
                      Bound &amp; worn! Ready for all animations and Unreal/Unity export.
                    </div>
                    <button
                      onClick={() => onSetRigStage('skeleton')}
                      className="w-full py-1.5 rounded bg-[#1a1e26] border border-[#2a303c] text-slate-200"
                    >
                      ⚙ Adjust skeleton
                    </button>
                    <button
                      onClick={onCloseRigging}
                      className="w-full py-1.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 font-semibold"
                    >
                      Done
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 3.3 STAGE (Camera & Scene) */}
            {effectiveSetupTab === 'stage' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-1 bg-[#0e1116] p-1 rounded border border-[#252a33]">
                  <button
                    onClick={() => setStageTab('camera')}
                    className={`py-1 rounded text-[11px] font-semibold flex items-center justify-center gap-1 ${
                      stageTab === 'camera' ? 'bg-[#1b2730] text-cyan-300' : 'text-slate-400'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Camera</span>
                  </button>
                  <button
                    type="button"
                    data-testid="stage-tab-scene"
                    onClick={() => setStageTab('scene')}
                    className={`py-1 rounded text-[11px] font-semibold flex items-center justify-center gap-1 ${
                      stageTab === 'scene' ? 'bg-[#1b2730] text-cyan-300' : 'text-slate-400'
                    }`}
                  >
                    <Box className="w-3.5 h-3.5" />
                    <span>Scene</span>
                  </button>
                </div>

                {stageTab === 'camera' ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={onSetStageCameraFromView}
                        className="py-1.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 font-semibold"
                      >
                        Set camera
                      </button>
                      <div className="grid grid-cols-2 rounded bg-[#0e1116] border border-[#262b34] p-0.5">
                        {(['stage', 'shot'] as const).map((m) => (
                          <button
                            key={m}
                            onClick={() => onUpdateStageCamera({ mode: m })}
                            className={`rounded text-[10px] capitalize ${
                              stageCamera.mode === m ? 'bg-cyan-500 text-black font-bold' : 'text-slate-400'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      {(
                        [
                          ['lockViewToCamera', 'Lock view to camera'],
                          ['showCameraInScene', 'Show camera in scene'],
                          ['showShotWindow', 'Show shot window (PIP)'],
                          ['keepWithAnimation', 'Keep view with animation'],
                        ] as const
                      ).map(([k, lbl]) => {
                        return (
                          <label
                            key={k}
                            className="flex items-center justify-between py-0.5 cursor-pointer"
                          >
                            <span className="text-slate-300 flex items-center gap-1.5">
                              <span>{lbl}</span>
                            </span>
                            <input
                              type="checkbox"
                              checked={stageCamera[k]}
                              onChange={() => {
                                onUpdateStageCamera({ [k]: !stageCamera[k] });
                              }}
                              className="accent-cyan-400"
                            />
                          </label>
                        );
                      })}
                    </div>

                    <button
                      disabled={!stageCamera.isSet}
                      onClick={onPlayblast}
                      className="w-full py-1.5 rounded bg-[#1b222c] border border-[#2c3544] text-slate-200 hover:border-cyan-400/50 disabled:opacity-40 flex items-center justify-center gap-1.5"
                    >
                      <Video className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Playblast Frame / Video</span>
                    </button>

                    <div className="space-y-1.5 border-t border-white/[0.08] pt-2.5">
                      <div className="flex justify-between items-center text-[11px]">
                        <span className="text-slate-400">Focal length</span>
                        <span className="font-mono tabular-nums text-[#00D2FF] bg-[#00D2FF]/10 px-2 py-0.5 rounded-full text-[10px]">
                          {stageCamera.focalLength} mm
                        </span>
                      </div>
                      <input
                        type="range"
                        min={18}
                        max={135}
                        value={stageCamera.focalLength}
                        style={getSliderFillStyle(stageCamera.focalLength, 18, 135)}
                        onChange={(e) => {
                          const fl = Number(e.target.value);
                          const fov = Math.round((2 * Math.atan(24 / (2 * fl)) * 180) / Math.PI);
                          onUpdateStageCamera({ focalLength: fl, fov: Math.max(15, Math.min(95, fov)) });
                        }}
                        className="studio-slider w-full"
                      />
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Aspect</span>
                        <select
                          value={stageCamera.aspectRatio}
                          onChange={(e) =>
                            onUpdateStageCamera({
                              aspectRatio: e.target.value as StageCameraSettings['aspectRatio'],
                            })
                          }
                          className="px-2 py-0.5 rounded bg-[#0d1014] border border-[#262b34]"
                        >
                          <option value="16:9">16:9 (1920×1080)</option>
                          <option value="2.39:1">2.39:1 Scope</option>
                          <option value="4:5">4:5 Portrait</option>
                          <option value="1:1">1:1 Square</option>
                        </select>
                      </div>
                    </div>

                    <div className="border-t border-[#252a33] pt-2">
                      <div className="text-[10px] text-slate-400 mb-1">Composition Guides</div>
                      <div className="grid grid-cols-2 gap-1 text-[11px]">
                        {(
                          [
                            ['thirds', 'Thirds'],
                            ['centre', 'Centre'],
                            ['diagonals', 'Diagonals'],
                            ['safeAreas', 'Safe areas'],
                          ] as const
                        ).map(([g, lbl]) => (
                          <label key={g} className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={stageCamera.guides[g]}
                              onChange={() =>
                                onUpdateStageCamera({
                                  guides: {
                                    ...stageCamera.guides,
                                    [g]: !stageCamera.guides[g],
                                  },
                                })
                              }
                              className="accent-cyan-400"
                            />
                            <span>{lbl}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* AL Motion Object Creators (+ Texto 3D, + Forma, + Luz, + Nulo) */}
                    <div className="rounded-xl bg-[#10161f] border border-white/[0.07] p-2.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#94a3b8]">
                          Criar Objeto 3D / Motion
                        </span>
                        <select
                          aria-label="Tipo de Forma 3D"
                          value={selectedNewShapeKind}
                          onChange={(e) => setSelectedNewShapeKind(e.target.value as MotionShapeKind)}
                          className="px-1.5 py-0.5 rounded bg-[#0b1015] border border-white/[0.08] text-[10px] text-slate-300"
                        >
                          <option value="cube">Cubo</option>
                          <option value="sphere">Esfera</option>
                          <option value="cylinder">Cilindro</option>
                          <option value="torus">Torus</option>
                          <option value="fillet-plane">Fillet Plane</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          data-testid="scene-add-text3d"
                          onClick={() =>
                            onAddMotionObject?.('text3d', { materialPreset: activeMaterialPreset })
                          }
                          className="py-1.5 px-2 rounded-lg bg-[#16202b] hover:bg-[#1c2b3a] border border-white/[0.08] text-[#e2e8f0] font-medium text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Type className="w-3.5 h-3.5 text-cyan-300" />
                          <span>+ Texto 3D</span>
                        </button>
                        <button
                          type="button"
                          data-testid="scene-add-shape"
                          onClick={() =>
                            onAddMotionObject?.('shape', {
                              shapeKind: selectedNewShapeKind,
                              materialPreset: activeMaterialPreset,
                            })
                          }
                          className="py-1.5 px-2 rounded-lg bg-[#16202b] hover:bg-[#1c2b3a] border border-white/[0.08] text-[#e2e8f0] font-medium text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Shapes className="w-3.5 h-3.5 text-[#6ee7b7]" />
                          <span>+ Forma</span>
                        </button>
                        <button
                          type="button"
                          data-testid="scene-add-light"
                          onClick={() =>
                            onAddMotionObject?.('light', { materialPreset: activeMaterialPreset })
                          }
                          className="py-1.5 px-2 rounded-lg bg-[#16202b] hover:bg-[#1c2b3a] border border-white/[0.08] text-[#e2e8f0] font-medium text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
                          <span>+ Luz</span>
                        </button>
                        <button
                          type="button"
                          data-testid="scene-add-null"
                          onClick={() =>
                            onAddMotionObject?.('null', { materialPreset: activeMaterialPreset })
                          }
                          className="py-1.5 px-2 rounded-lg bg-[#16202b] hover:bg-[#1c2b3a] border border-white/[0.08] text-[#e2e8f0] font-medium text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Crosshair className="w-3.5 h-3.5 text-rose-300" />
                          <span>+ Nulo</span>
                        </button>
                      </div>

                      {/* Compact PBR Material Preset Selector */}
                      <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-[#94a3b8] font-semibold">Material PBR</span>
                          <span className="text-[#6ee7b7] font-mono">
                            {PBR_MATERIAL_PRESETS[activeMaterialPreset].label}
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1">
                          {(Object.keys(PBR_MATERIAL_PRESETS) as PbrMaterialPresetId[]).map((presetKey) => {
                            const preset = PBR_MATERIAL_PRESETS[presetKey];
                            const isActive = activeMaterialPreset === presetKey;
                            return (
                              <button
                                key={presetKey}
                                type="button"
                                data-testid={`pbr-preset-${presetKey}`}
                                title={`Aplicar material ${preset.label}`}
                                onClick={() => onSelectMaterialPreset?.(presetKey)}
                                className={`py-1.5 px-1 rounded-lg border flex flex-col items-center gap-1 text-[9px] font-medium transition-colors ${
                                  isActive
                                    ? 'bg-[#102e2a] border-[#34d399]/50 text-[#6ee7b7]'
                                    : 'bg-[#0b1015] border-white/[0.07] text-[#94a3b8] hover:text-white'
                                }`}
                              >
                                <span
                                  className="w-3.5 h-3.5 rounded-full border border-white/25"
                                  style={{ backgroundColor: preset.swatch }}
                                />
                                <span className="truncate max-w-full">{preset.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        data-testid="stage-map-button"
                        onClick={onToggleMap}
                        className={`flex-1 py-1.5 rounded border flex items-center justify-center gap-1 ${
                          mapOpen
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                            : 'bg-[#191d24] border-[#2a303c] text-slate-200'
                        }`}
                      >
                        <MapIcon className="w-3.5 h-3.5" />
                        <span>Map</span>
                      </button>
                      <button
                        onClick={onToggleSceneEditMode}
                        className={`flex-1 py-1.5 rounded border ${
                          sceneEditMode
                            ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                            : 'bg-[#191d24] border-[#2a303c] text-slate-200'
                        }`}
                      >
                        Edit: {sceneEditMode ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    <div className="border-t border-[#252a33] pt-2">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] text-slate-400">
                          In the scene ({scenePieces.length})
                        </span>
                        {scenePieces.length > 0 && (
                          <button
                            onClick={onClearScenePieces}
                            className="text-[10px] text-red-400 hover:underline"
                          >
                            Clear scene
                          </button>
                        )}
                      </div>
                      <div className="space-y-1 max-h-40 overflow-y-auto">
                        {scenePieces.map((p) => (
                          <div
                            key={p.id}
                            onClick={() => onSelectScenePiece(p.id)}
                            className={`px-2 py-1 rounded flex items-center justify-between cursor-pointer border ${
                              p.id === selectedPieceId
                                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200'
                                : 'bg-[#161920] border-[#252a33] text-slate-300'
                            }`}
                          >
                            <span className="truncate text-[11px]">{p.name}</span>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateScenePiece(p.id, { visible: !p.visible });
                                }}
                              >
                                {p.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-slate-500" />}
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateScenePiece(p.id, { locked: !p.locked });
                                }}
                              >
                                {p.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3 text-slate-500" />}
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteScenePiece(p.id);
                                }}
                                className="text-red-400"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 3.4 IMPORT */}
            {effectiveSetupTab === 'import' && (
              <div className="space-y-3">
                <input
                  ref={animImportFileRef}
                  type="file"
                  accept=".fbx,.glb,.gltf,.bvh"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImportAnimationFile(f, importRootTravels);
                    e.target.value = '';
                  }}
                />

                <div>
                  <div className="text-[10px] text-slate-400 mb-1">Motion Handling</div>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      onClick={() => setImportRootTravels(true)}
                      className={`py-1.5 rounded border text-[11px] ${
                        importRootTravels
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                          : 'bg-[#161920] border-[#262b34] text-slate-400'
                      }`}
                    >
                      Root travels
                    </button>
                    <button
                      onClick={() => setImportRootTravels(false)}
                      className={`py-1.5 rounded border text-[11px] ${
                        !importRootTravels
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                          : 'bg-[#161920] border-[#262b34] text-slate-400'
                      }`}
                    >
                      Hips carry it
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">
                    {importRootTravels
                      ? 'Walks, runs & turns extract ground travel to root for In-place.'
                      : 'Jumps & flips keep full vertical travel on hips.'}
                  </p>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const f = e.dataTransfer.files?.[0];
                    if (f) onImportAnimationFile(f, importRootTravels);
                  }}
                  onClick={() => animImportFileRef.current?.click()}
                  className="h-24 rounded border border-dashed border-[#343c4a] hover:border-cyan-400/60 bg-[#0e1116] flex flex-col items-center justify-center text-center p-3 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-slate-400 mb-1" />
                  <span className="text-slate-300">Drop an FBX or GLB here</span>
                  <span className="text-[10px] text-slate-500">
                    LabActions, Mixamo, UE4/UE5, Reallusion · kept locally
                  </span>
                </div>

                <div className="border-t border-[#252a33] pt-2 space-y-1.5">
                  <div className="text-[10px] text-slate-400">Backup My Animations</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={onExportBackup}
                      className="py-1.5 rounded bg-[#1a1e26] border border-[#2a303c] text-slate-200 flex items-center justify-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>Save…</span>
                    </button>
                    <button
                      onClick={() => backupFileRef.current?.click()}
                      className="py-1.5 rounded bg-[#1a1e26] border border-[#2a303c] text-slate-200 flex items-center justify-center gap-1"
                    >
                      <FileArchive className="w-3 h-3" />
                      <span>Restore…</span>
                    </button>
                  </div>
                  <input
                    ref={backupFileRef}
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onRestoreBackup(f);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>
            )}

            {/* 3.5 PROJECTS */}
            {effectiveSetupTab === 'projects' && (
              <div className="space-y-3">
                <div className="p-2 rounded bg-[#161920] border border-[#252a33]">
                  <div className="text-[10px] text-slate-400">Open Project</div>
                  <div className="font-semibold text-slate-100 flex items-center justify-between">
                    <span>{currentProjectName}.actionforge</span>
                    <span className="text-[10px] font-mono text-amber-300">
                      {projectDirty ? 'unsaved' : 'saved'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={onNewProject}
                    className="py-1.5 rounded bg-[#191d24] border border-[#2a303c] hover:border-slate-500"
                  >
                    New
                  </button>
                  <button
                    onClick={() => projectFileRef.current?.click()}
                    className="py-1.5 rounded bg-[#191d24] border border-[#2a303c] hover:border-slate-500"
                  >
                    Open…
                  </button>
                  <button
                    onClick={onSaveProject}
                    className="py-1.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 font-semibold flex items-center justify-center gap-1"
                  >
                    <Save className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                  <button
                    onClick={onSaveProjectAs}
                    className="py-1.5 rounded bg-[#191d24] border border-[#2a303c] hover:border-slate-500"
                  >
                    Save As…
                  </button>
                </div>
                <input
                  ref={projectFileRef}
                  type="file"
                  accept=".actionforge,.alex3d.zip,.alex3d.json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onOpenProjectFile(f);
                    e.target.value = '';
                  }}
                />

                {onSaveAlex3dZip && (
                  <button
                    onClick={onSaveAlex3dZip}
                    className="w-full py-1.5 rounded bg-[#161b23] border border-cyan-500/35 hover:border-cyan-400 text-cyan-300 flex items-center justify-center gap-1.5 text-[11px]"
                  >
                    <FileArchive className="w-3 h-3" />
                    <span>Salvar Projeto .alex3d.zip</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onCopySceneLink}
                  title={getHonestLabel('honest.shareLink.tooltip')}
                  aria-label={getHonestLabel('honest.shareLink.tooltip')}
                  className="w-full py-1.5 px-2 rounded bg-[#191d24] border border-[#2a303c] hover:border-cyan-400/50 text-slate-200 flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                >
                  <Copy className="w-3 h-3" />
                  <span>{getHonestLabel('honest.shareLink.button')}</span>
                </button>

                {recentProjects.length > 0 && (
                  <div className="border-t border-[#252a33] pt-2">
                    <div className="text-[10px] text-slate-400 mb-1">Open Recent</div>
                    <div className="space-y-1">
                      {recentProjects.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => onLoadProjectSnapshot(p)}
                          className="w-full text-left px-2 py-1 rounded bg-[#161920] hover:bg-[#1e232c] flex items-center justify-between text-[11px]"
                        >
                          <span className="truncate">{p.name}.actionforge</span>
                          <span className="text-[9px] text-slate-500 font-mono">
                            {new Date(p.updatedAt).toLocaleTimeString()}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {recoveryProjects.length > 0 && (
                  <div className="border-t border-[#252a33] pt-2">
                    <div className="text-[10px] text-amber-300 mb-1 flex items-center gap-1">
                      <RotateCcw className="w-3 h-3" />
                      <span>Recover (Autosaved)</span>
                    </div>
                    <div className="space-y-1">
                      {recoveryProjects.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => onLoadProjectSnapshot(p)}
                          className="w-full text-left px-2 py-1 rounded bg-[#191d24] hover:bg-[#232934] flex items-center justify-between text-[11px]"
                        >
                          <span className="truncate">{p.name}</span>
                          <span className="text-[9px] text-cyan-300">Restore</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 3.6 PICKER */}
            {effectiveSetupTab === 'picker' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="grid grid-cols-2 flex-1 bg-[#0e1116] p-0.5 rounded border border-[#252a33]">
                    {(['body', 'hand'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        title={m === 'hand' ? getHonestLabel('honest.pickerHand.tooltip') : undefined}
                        aria-label={m === 'hand' ? getHonestLabel('honest.pickerHand.tooltip') : m}
                        onClick={() => setPickerMode(m)}
                        className={`py-1 rounded text-[11px] capitalize flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                          pickerMode === m ? 'bg-[#1b2730] text-cyan-300 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        <span>{m}</span>
                        {m === 'hand' && (
                          <span className="px-1 py-0.2 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[8px] font-medium">
                            {getHonestLabel('badge.experimental')}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                  {pickerMode === 'hand' && (
                    <div className="grid grid-cols-2 bg-[#0e1116] p-0.5 rounded border border-[#252a33]">
                      {(['left', 'right'] as const).map((h) => (
                        <button
                          key={h}
                          onClick={() => setPickerHand(h)}
                          className={`px-2 py-1 rounded text-[10px] capitalize ${
                            pickerHand === h ? 'bg-cyan-500 text-black font-bold' : 'text-slate-400'
                          }`}
                        >
                          {h}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {pickerMode === 'body' ? (
                  <div className="relative bg-[#0d1015] border border-[#252a33] rounded p-2">
                    <svg viewBox="0 0 200 320" className="w-full h-72">
                      {/* Human silhouette outline */}
                      <path
                        d="M100 18 C111 18 118 27 118 39 C118 48 113 55 107 58 L112 68 L142 74 L176 92 L172 103 L140 90 L132 145 L125 182 L134 295 L118 295 L106 196 L94 196 L82 295 L66 295 L75 182 L68 145 L60 90 L28 103 L24 92 L58 74 L88 68 L93 58 C87 55 82 48 82 39 C82 27 89 18 100 18 Z"
                        fill="#1a1f28"
                        stroke="#2d3544"
                        strokeWidth="1.5"
                      />
                      {(
                        [
                          ['Head', 100, 36, '#ef4444'],
                          ['Neck', 100, 61, '#eab308'],
                          ['Chest', 100, 96, '#eab308'],
                          ['Spine', 100, 134, '#eab308'],
                          ['Hips', 100, 170, '#eab308'],
                          ['LeftShoulder', 78, 76, '#3b82f6'],
                          ['LeftUpperArm', 54, 86, '#3b82f6'],
                          ['LeftForearm', 36, 94, '#3b82f6'],
                          ['LeftHand', 22, 99, '#3b82f6'],
                          ['RightShoulder', 122, 76, '#3b82f6'],
                          ['RightUpperArm', 146, 86, '#3b82f6'],
                          ['RightForearm', 164, 94, '#3b82f6'],
                          ['RightHand', 178, 99, '#3b82f6'],
                          ['LeftThigh', 82, 208, '#ef4444'],
                          ['LeftShin', 78, 250, '#3b82f6'],
                          ['LeftFoot', 74, 292, '#3b82f6'],
                          ['RightThigh', 118, 208, '#ef4444'],
                          ['RightShin', 122, 250, '#3b82f6'],
                          ['RightFoot', 126, 292, '#3b82f6'],
                        ] as [BoneName, number, number, string][]
                      ).map(([bName, cx, cy, col]) => {
                        const sel = selectedBones.includes(bName);
                        return (
                          <g
                            key={bName}
                            onClick={(e) => onSelectBone(bName, e.shiftKey)}
                            className="cursor-pointer"
                          >
                            <circle
                              cx={cx}
                              cy={cy}
                              r={sel ? 8 : 6}
                              fill={sel ? '#00d8f6' : col}
                              stroke={sel ? '#ffffff' : '#0d1015'}
                              strokeWidth={sel ? 2 : 1.5}
                            />
                            <title>{BONE_LABELS[bName]}</title>
                          </g>
                        );
                      })}
                    </svg>
                    <div className="text-[10px] text-center text-slate-400">
                      Click joint · Shift+click to add · R in view to rotate
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded bg-[#0d1015] border border-[#252a33] text-center space-y-2">
                    <div className="text-xs font-semibold text-cyan-300 capitalize flex items-center justify-center gap-1.5">
                      <span>{pickerHand} Hand Joint Picker</span>
                      <span className="px-1 py-0.2 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[9px] font-medium">
                        {getHonestLabel('badge.experimental')}
                      </span>
                    </div>
                    <p className="text-[10px] text-amber-300/85 leading-snug">
                      {getHonestLabel('honest.pickerHand.note')}
                    </p>
                    <button
                      type="button"
                      onClick={() => onSelectBone(pickerHand === 'left' ? 'LeftHand' : 'RightHand')}
                      className="px-4 py-2 rounded bg-[#1b222c] border border-cyan-400/50 text-cyan-200 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                    >
                      Select {pickerHand === 'left' ? 'hand_l' : 'hand_r'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 3.7 MASK */}
            {effectiveSetupTab === 'mask' && (
              <div className="space-y-3">
                {/* Informative Header explaining what Mask does */}
                <div className="p-2.5 rounded-xl bg-surface-subtle border border-border-subtle text-[11px] leading-relaxed space-y-1">
                  <div className="font-semibold text-text-strong flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-accent-primary" />
                    <span>Máscara de Membros (Track Masking)</span>
                  </div>
                  <p className="text-text-muted text-[10px]">
                    Isola e combina partes do corpo entre trilhas na Timeline. Exemplo: pernas andando na trilha Base + tronco e braços socando ou acenando na trilha secundária.
                  </p>
                </div>

                <div className="flex gap-1.5">
                  <button
                    onClick={onAddSelectedClipsToStrips}
                    className="flex-1 py-1.5 rounded-lg bg-accent-primary-muted hover:bg-surface-active border border-accent-primary/50 text-accent-primary font-semibold text-[11px] transition-all"
                  >
                    + Add selected
                  </button>
                  <button
                    onClick={onClearStrips}
                    className="px-3 py-1.5 rounded-lg bg-surface-button hover:bg-surface-hover border border-border-control text-text-secondary text-[11px] transition-all"
                  >
                    Clear
                  </button>
                </div>

                <div>
                  <div className="text-[10px] text-text-muted mb-1 flex items-center justify-between">
                    <span>Trilha na Timeline (Track)</span>
                    {onAddTrack && (
                      <button
                        type="button"
                        onClick={onAddTrack}
                        className="text-[10px] text-accent-primary hover:underline font-semibold flex items-center gap-0.5"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Nova Trilha</span>
                      </button>
                    )}
                  </div>
                  <select
                    value={selectedTrack?.id}
                    onChange={(e) => onSelectTrack(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-surface-input border border-border-control text-xs text-text-strong"
                  >
                    {tracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} {t.isBase ? '(Base — Corpo Inteiro)' : '(Camada c/ Máscara)'}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedTrack && (
                  <>
                    {/* Guidance banner when Base track is selected */}
                    {selectedTrack.isBase && (
                      <div className="p-2.5 rounded-xl bg-accent-primary-muted border border-accent-primary/40 text-[11px] space-y-2">
                        <div className="flex items-start gap-2">
                          <Sparkles className="w-4 h-4 text-accent-primary shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-text-strong">Trilha Base (100% Corpo Inteiro)</div>
                            <div className="text-[10px] text-text-muted mt-0.5">
                              A trilha Base por padrão comanda todos os ossos. Para isolar movimentos (ex: apenas braços ou tronco), selecione uma trilha secundária ou clique nos atalhos abaixo:
                            </div>
                          </div>
                        </div>
                        {tracks.find((t) => !t.isBase) && (
                          <button
                            type="button"
                            onClick={() => {
                              const secondary = tracks.find((t) => !t.isBase);
                              if (secondary) onSelectTrack(secondary.id);
                            }}
                            className="w-full py-1.5 px-2.5 rounded-lg bg-accent-primary text-text-on-accent font-semibold text-[10px] flex items-center justify-center gap-1.5 shadow-xs hover:bg-accent-primary-hover transition-colors"
                          >
                            <span>Editar Máscara em &quot;{tracks.find((t) => !t.isBase)?.name}&quot;</span>
                            <span>→</span>
                          </button>
                        )}
                      </div>
                    )}

                    <div>
                      <div className="flex justify-between items-center text-[11px] mb-1.5">
                        <span className="text-text-muted">Track Weight</span>
                        <span className="font-mono tabular-nums text-accent-primary bg-accent-primary-muted px-2 py-0.5 rounded-full text-[10px] font-semibold">
                          {Math.round(selectedTrack.weight * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={selectedTrack.weight}
                        style={getSliderFillStyle(selectedTrack.weight, 0, 1)}
                        onChange={(e) =>
                          onUpdateTrack(selectedTrack.id, { weight: Number(e.target.value) })
                        }
                        className="studio-slider w-full"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                      {(
                        [
                          ['upper', 'Upper body', { head: { enabled: true, weight: 1 }, torso: { enabled: true, weight: 1 }, leftArm: { enabled: true, weight: 1 }, rightArm: { enabled: true, weight: 1 }, leftLeg: { enabled: false, weight: 0 }, rightLeg: { enabled: false, weight: 0 } }],
                          ['lower', 'Lower body', { head: { enabled: false, weight: 0 }, torso: { enabled: false, weight: 0 }, leftArm: { enabled: false, weight: 0 }, rightArm: { enabled: false, weight: 0 }, leftLeg: { enabled: true, weight: 1 }, rightLeg: { enabled: true, weight: 1 } }],
                          ['head', 'Head only', { head: { enabled: true, weight: 1 }, torso: { enabled: false, weight: 0 }, leftArm: { enabled: false, weight: 0 }, rightArm: { enabled: false, weight: 0 }, leftLeg: { enabled: false, weight: 0 }, rightLeg: { enabled: false, weight: 0 } }],
                          ['arms', 'Arms only', { head: { enabled: false, weight: 0 }, torso: { enabled: false, weight: 0 }, leftArm: { enabled: true, weight: 1 }, rightArm: { enabled: true, weight: 1 }, leftLeg: { enabled: false, weight: 0 }, rightLeg: { enabled: false, weight: 0 } }],
                        ] as const
                      ).map(([key, label, mask]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            let targetId = selectedTrack.id;
                            if (selectedTrack.isBase) {
                              const secondary = tracks.find((t) => !t.isBase);
                              if (secondary) {
                                targetId = secondary.id;
                                onSelectTrack(secondary.id);
                              } else if (onAddTrack) {
                                onAddTrack();
                                return;
                              }
                            }
                            onUpdateTrack(targetId, { mask });
                          }}
                          className="py-1.5 px-2 rounded-lg bg-surface-button hover:bg-surface-hover border border-border-control hover:border-accent-primary text-text-primary font-medium transition-colors"
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2 border-t border-border-panel pt-2.5">
                      {(
                        [
                          ['head', 'Head'],
                          ['torso', 'Torso / Spine'],
                          ['leftArm', 'Left Arm'],
                          ['rightArm', 'Right Arm'],
                          ['leftLeg', 'Left Leg & Hips'],
                          ['rightLeg', 'Right Leg'],
                        ] as [BodyMaskRegion, string][]
                      ).map(([reg, lbl]) => {
                        const val = selectedTrack.mask[reg];
                        return (
                          <div key={reg} className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={val.enabled}
                              onChange={() => {
                                let targetId = selectedTrack.id;
                                if (selectedTrack.isBase) {
                                  const secondary = tracks.find((t) => !t.isBase);
                                  if (secondary) {
                                    targetId = secondary.id;
                                    onSelectTrack(secondary.id);
                                  }
                                }
                                onUpdateTrack(targetId, {
                                  mask: {
                                    ...selectedTrack.mask,
                                    [reg]: { ...val, enabled: !val.enabled },
                                  },
                                });
                              }}
                              className="accent-accent-primary rounded cursor-pointer"
                            />
                            <span className="w-24 text-[11px] text-text-secondary select-none">{lbl}</span>
                            <input
                              type="range"
                              min={0}
                              max={1}
                              step={0.05}
                              value={val.weight}
                              style={getSliderFillStyle(val.weight, 0, 1)}
                              onChange={(e) => {
                                let targetId = selectedTrack.id;
                                if (selectedTrack.isBase) {
                                  const secondary = tracks.find((t) => !t.isBase);
                                  if (secondary) {
                                    targetId = secondary.id;
                                    onSelectTrack(secondary.id);
                                  }
                                }
                                onUpdateTrack(targetId, {
                                  mask: {
                                    ...selectedTrack.mask,
                                    [reg]: { ...val, weight: Number(e.target.value) },
                                  },
                                });
                              }}
                              className="studio-slider flex-1"
                            />
                            <span className="font-mono tabular-nums text-[10px] text-accent-primary w-8 text-right font-medium">
                              {Math.round(val.weight * 100)}%
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Draggable Right Resize Edge */}
      <div
        onMouseDown={(e) => {
          const startX = e.clientX;
          const startW = width;
          const onMove = (ev: MouseEvent) => {
            onResizeWidth(Math.max(200, Math.min(340, startW + (ev.clientX - startX))));
          };
          const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
          };
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        }}
        onDoubleClick={() => onResizeWidth(240)}
        title="Drag to resize · Double-click to reset"
        className="absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-cyan-400/50 transition-colors"
      />
    </aside>
  );
};
