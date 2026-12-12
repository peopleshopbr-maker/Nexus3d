import React, { useState } from 'react';
import {
  Box,
  Boxes,
  Camera,
  ChevronDown,
  Circle,
  Code2,
  Crosshair,
  Download,
  Eye,
  Film,
  Image as ImageIcon,
  Keyboard,
  Lightbulb,
  Magnet,
  MoreHorizontal,
  MousePointer,
  Move,
  Package,
  PanelLeft,
  Pencil,
  Plus,
  Redo2,
  RotateCw,
  Scale,
  Settings,
  SlidersHorizontal,
  Spline,
  Type,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  AnimationClipDef,
  AnimationSet,
  CharacterAsset,
  DownloadSettings,
  EditorMode,
  ExportFormatOption,
  MotionObjectType,
  MotionShapeKind,
  StageCameraSettings,
  TopWorkspace,
  TransformMode,
  ViewportVisualMode,
} from '../types/studio';
import type { DerivedStepperState } from '../engine/stepperState';

export interface TopBarProps {
  activeWorkspace: TopWorkspace;
  onSelectWorkspace: (ws: TopWorkspace) => void;
  currentProjectName?: string;
  projectDirty?: boolean;
  // New Spline-style Editor Mode & Panels
  editorMode?: EditorMode;
  onSetEditorMode?: (mode: EditorMode) => void;
  leftPanelOpen?: boolean;
  onToggleLeftPanel?: () => void;
  // Tool & Creation actions (zero duplication across panels)
  editTool?: 'select' | TransformMode;
  transformMode?: TransformMode;
  onSelectEditTool?: (tool: 'select' | TransformMode) => void;
  onAddMotionObject?: (
    type: MotionObjectType,
    options?: { shapeKind?: MotionShapeKind },
  ) => void;
  onFocusMograph?: () => void;
  // Undo / Redo
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  // Right View / Snap / Camera / Zoom
  visualMode?: ViewportVisualMode;
  onSetVisualMode?: (mode: ViewportVisualMode) => void;
  snapEnabled?: boolean;
  onToggleSnap?: () => void;
  zoomPercent?: number;
  onResetZoom?: () => void;
  stageCamera?: StageCameraSettings;
  onUpdateStageCamera?: (patch: Partial<StageCameraSettings>) => void;
  // Stepper compatibility props (unused in single-row UI)
  activeStep?: 1 | 2 | 3 | 4;
  stepperState?: DerivedStepperState;
  onJumpToStep?: (step: 1 | 2 | 3 | 4) => void;
  // Actions & Modals
  onOpenPreferences: () => void;
  onOpenShortcuts: () => void;
  onOpenNewAnimation: () => void;
  onOpenImportAnimation: () => void;
  onOpenImportCharacter: () => void;
  onOpenImportRigged: () => void;
  onOpenImportUnrigged: () => void;
  onStartActiveRigging: () => void;
  canAdjustRig: boolean;
  isRiggingActive: boolean;
  // Export actions
  activeCharacter?: CharacterAsset;
  fps?: number;
  tickedClipIds: string[];
  allClips: AnimationClipDef[];
  activeClip: AnimationClipDef;
  activeSet: AnimationSet | undefined;
  downloadSettings: DownloadSettings;
  onUpdateDownloadSettings: (patch: Partial<DownloadSettings>) => void;
  onTickAllClips: () => void;
  onClearTickedClips: () => void;
  onExecuteDownload: (
    mode: 'clip' | 'set' | 'rest-pose' | 'save-mine' | 'gltf-zip' | 'studio-zip',
  ) => void;
  onExecuteMultiFormatDownload?: (formats: ExportFormatOption[]) => void;
  onExportMographGlb?: () => void;
  onExportBlender53Zip?: () => void;
  onCapturePng?: () => void;
  isRecordingVideo?: boolean;
  onToggleVideoRecord?: () => void;
  hasExportedOnce?: boolean;
  onQuickExport?: () => void;
  confirmFailedExport?: boolean;
  onChangeConfirmFailedExport?: (confirmed: boolean) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  editorMode = 'edit',
  onSetEditorMode,
  leftPanelOpen = true,
  onToggleLeftPanel,
  editTool = 'translate',
  transformMode = 'translate',
  onSelectEditTool,
  onAddMotionObject,
  onFocusMograph,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  visualMode = 'render',
  onSetVisualMode,
  snapEnabled = false,
  onToggleSnap,
  zoomPercent = 100,
  onResetZoom,
  stageCamera,
  onUpdateStageCamera,
  onOpenPreferences,
  onOpenShortcuts,
  onOpenImportCharacter,
  onOpenImportRigged,
  onOpenImportUnrigged,
  onExecuteDownload,
  onExportMographGlb,
  onExportBlender53Zip,
  onCapturePng,
  isRecordingVideo = false,
  onToggleVideoRecord,
}) => {
  const [openMenu, setOpenMenu] = useState<
    'add-shapes' | 'import' | 'export' | 'camera' | 'more' | null
  >(null);

  const activeTool = editTool === 'select' ? 'select' : transformMode;

  const closeAnd = (fn?: () => void) => {
    setOpenMenu(null);
    fn?.();
  };

  return (
    <header className="relative z-40 h-11 shrink-0 w-full select-none bg-[#1C1C1E] border-b border-white/[0.08] px-2.5 flex items-center justify-between gap-2 text-[11px] text-zinc-200">
      {/* LEFT: Layers Toggle + Preview | Edit | Code pills */}
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={onToggleLeftPanel}
          title="Recolher / Expandir Camadas (Tab)"
          aria-label="Alternar painel de camadas"
          className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
            leftPanelOpen
              ? 'bg-white/[0.08] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <PanelLeft className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center bg-[#121214] p-0.5 rounded-lg border border-white/[0.07]">
          <button
            type="button"
            onClick={() => onSetEditorMode?.('preview')}
            title="Modo Preview (Testar cena em tela cheia)"
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors ${
              editorMode === 'preview'
                ? 'bg-[#2C2C30] text-white shadow-xs'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            onClick={() => onSetEditorMode?.('edit')}
            title="Modo Edit (Edição completa)"
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors ${
              editorMode === 'edit'
                ? 'bg-[#2C2C30] text-white shadow-xs'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Pencil className="w-3 h-3" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={() => onSetEditorMode?.('code')}
            title="Código React / Embed / Blender"
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors ${
              editorMode === 'code'
                ? 'bg-[#2C2C30] text-white shadow-xs'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Code2 className="w-3 h-3" />
            <span>Code</span>
          </button>
        </div>

        {/* Undo / Redo compact buttons */}
        <div className="hidden sm:flex items-center gap-0.5 ml-1">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Desfazer (Ctrl+Z)"
            aria-label="Desfazer"
            className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.07] disabled:opacity-30 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Refazer (Ctrl+Y / Ctrl+Shift+Z)"
            aria-label="Refazer"
            className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.07] disabled:opacity-30 transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* CENTER: Icon-only Transform Tools & Quick-Add Primitives */}
      <div className="hidden md:flex items-center gap-0.5 bg-[#121214] px-1 py-0.5 rounded-lg border border-white/[0.07] relative">
        <button
          type="button"
          onClick={() => onSelectEditTool?.('select')}
          title="Selecionar (V / Q)"
          aria-label="Selecionar"
          className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
            activeTool === 'select'
              ? 'bg-[#2563eb] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <MousePointer className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onSelectEditTool?.('translate')}
          title="Mover (W / G)"
          aria-label="Mover"
          className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
            activeTool === 'translate'
              ? 'bg-[#2563eb] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <Move className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onSelectEditTool?.('rotate')}
          title="Rotacionar (E)"
          aria-label="Rotacionar"
          className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
            activeTool === 'rotate'
              ? 'bg-[#2563eb] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onSelectEditTool?.('scale')}
          title="Escalar (R)"
          aria-label="Escalar"
          className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
            activeTool === 'scale'
              ? 'bg-[#2563eb] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-white/[0.08] mx-1" />

        {/* + Menu */}
        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'add-shapes' ? null : 'add-shapes')}
          title="Adicionar Objeto / Primitiva"
          aria-label="Menu de formas"
          className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onAddMotionObject?.('shape', { shapeKind: 'cube' })}
          title="Adicionar Cubo 3D"
          aria-label="Adicionar Cubo"
          className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          <Box className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onAddMotionObject?.('shape', { shapeKind: 'sphere' })}
          title="Adicionar Esfera 3D"
          aria-label="Adicionar Esfera"
          className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          <Circle className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onAddMotionObject?.('text3d')}
          title="Adicionar Texto 3D (T)"
          aria-label="Adicionar Texto 3D"
          className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          <Type className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onAddMotionObject?.('spline')}
          title="Adicionar Curva Spline 3D"
          aria-label="Adicionar Spline"
          className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          <Spline className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onAddMotionObject?.('light')}
          title="Adicionar Luz"
          aria-label="Adicionar Luz"
          className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          <Lightbulb className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onUpdateStageCamera?.({ showCameraInScene: true })}
          title="Exibir / Selecionar Câmera na Cena"
          aria-label="Câmera na Cena"
          className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          <Camera className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onFocusMograph}
          title="MoGraph Cloner & Effectors"
          aria-label="MoGraph Cloner"
          className="w-7 h-7 rounded-md flex items-center justify-center text-purple-300 hover:text-purple-200 hover:bg-purple-500/15 transition-colors"
        >
          <Boxes className="w-3.5 h-3.5" />
        </button>

        {openMenu === 'add-shapes' && (
          <div className="absolute left-28 top-full mt-1.5 w-52 bg-[#1E1E20] border border-white/10 rounded-xl p-1.5 shadow-2xl z-50 space-y-0.5 text-[11px]">
            <div className="px-2 py-1 flex items-center justify-between text-[10px] font-semibold text-zinc-400">
              <span>Primitivas &amp; Cena</span>
              <button type="button" onClick={() => setOpenMenu(null)} className="hover:text-white">
                <X className="w-3 h-3" />
              </button>
            </div>
            {(
              [
                ['Cubo Chanfrado', 'shape', 'cube'],
                ['Esfera Subdividida', 'shape', 'sphere'],
                ['Cilindro Sextavado', 'shape', 'cylinder'],
                ['Torus', 'shape', 'torus'],
                ['Pirâmide', 'shape', 'pyramid'],
                ['Fillet Plane (C4D)', 'shape', 'fillet-plane'],
              ] as const
            ).map(([label, type, shapeKind]) => (
              <button
                key={shapeKind}
                type="button"
                onClick={() => closeAnd(() => onAddMotionObject?.(type, { shapeKind }))}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-200 flex items-center justify-between"
              >
                <span>{label}</span>
              </button>
            ))}
            <div className="h-px bg-white/[0.08] my-1" />
            <button
              type="button"
              onClick={() => closeAnd(() => onAddMotionObject?.('null'))}
              className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-200 flex items-center gap-2"
            >
              <Crosshair className="w-3.5 h-3.5 text-purple-400" />
              <span>Objeto Nulo (Locator)</span>
            </button>
          </div>
        )}
      </div>

      {/* RIGHT: Shading (PBR/Clay/Wire) + Snap + Zoom + Importar GLB + Exportar + Personal Camera */}
      <div className="flex items-center gap-1.5 shrink-0 relative">
        {/* Visual Mode Segmented */}
        <div className="hidden lg:flex items-center bg-[#121214] p-0.5 rounded-lg border border-white/[0.07]">
          {(
            [
              ['render', 'PBR'],
              ['clay', 'Clay'],
              ['wire', 'Wire'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => onSetVisualMode?.(mode)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors ${
                visualMode === mode
                  ? 'bg-[#2C2C30] text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Snap Toggle */}
        <button
          type="button"
          onClick={onToggleSnap}
          title="Snap de Grade / Rotação"
          className={`hidden sm:flex px-2 py-1 rounded-md text-[10px] font-medium items-center gap-1 border transition-colors ${
            snapEnabled
              ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
              : 'bg-[#121214] border-white/[0.07] text-zinc-400 hover:text-white'
          }`}
        >
          <Magnet className="w-3 h-3" />
          <span>Snap</span>
        </button>

        {/* Zoom readout */}
        <button
          type="button"
          onClick={onResetZoom}
          title="Resetar Zoom / Focar Câmera (F)"
          className="hidden xl:flex px-2 py-1 rounded-md bg-[#121214] border border-white/[0.07] text-[10px] font-mono tabular-nums text-zinc-300 hover:text-white"
        >
          {Math.round(zoomPercent)}%
        </button>

        {/* Importar GLB */}
        <div className="relative flex items-center">
          <button
            type="button"
            onClick={() => closeAnd(onOpenImportCharacter)}
            title="Importar modelo .GLB / .FBX / .OBJ / .BLEND"
            className="px-2.5 py-1 rounded-l-md bg-[#2A2A2E] hover:bg-[#34343A] border border-white/[0.08] text-zinc-100 text-[11px] font-medium flex items-center gap-1.5"
          >
            <Upload className="w-3 h-3 text-zinc-300" />
            <span className="hidden sm:inline">Importar GLB</span>
          </button>
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'import' ? null : 'import')}
            aria-label="Opções de importação"
            className="px-1 py-1.5 rounded-r-md bg-[#2A2A2E] hover:bg-[#34343A] border-y border-r border-white/[0.08] text-zinc-400 hover:text-white"
          >
            <ChevronDown className="w-3 h-3" />
          </button>

          {openMenu === 'import' && (
            <div className="absolute right-0 top-full mt-1.5 w-52 bg-[#1E1E20] border border-white/10 rounded-xl p-1.5 shadow-2xl z-50 space-y-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => closeAnd(onOpenImportCharacter)}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-200"
              >
                Auto-Importar (.glb, .fbx, .obj)
              </button>
              <button
                type="button"
                onClick={() => closeAnd(onOpenImportRigged)}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-200"
              >
                Importar com Rig
              </button>
              <button
                type="button"
                onClick={() => closeAnd(onOpenImportUnrigged)}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-200"
              >
                Importar sem Rig (Auto-Rig)
              </button>
            </div>
          )}
        </div>

        {/* Exportar */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'export' ? null : 'export')}
            className="px-2.5 py-1 rounded-md bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[11px] font-semibold flex items-center gap-1.5 shadow-xs"
          >
            <Download className="w-3 h-3" />
            <span>Exportar</span>
          </button>

          {openMenu === 'export' && (
            <div className="absolute right-0 top-full mt-1.5 w-64 bg-[#1E1E20] border border-white/10 rounded-xl p-1.5 shadow-2xl z-50 space-y-1 text-[11px]">
              <div className="px-2 py-1 text-[10px] font-semibold text-zinc-400">
                Exportação Direta &amp; Pipeline
              </div>
              <button
                type="button"
                onClick={() => closeAnd(onExportMographGlb)}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-100 flex items-center gap-2"
              >
                <Download className="w-3.5 h-3.5 text-sky-400" />
                <span>MoGraph + Cena (.GLB Animado)</span>
              </button>
              <button
                type="button"
                onClick={() => closeAnd(onExportBlender53Zip)}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-100 flex items-center gap-2"
              >
                <Package className="w-3.5 h-3.5 text-amber-400" />
                <span>Blender 5.3+ Pipeline (.ZIP + .py)</span>
              </button>
              <button
                type="button"
                onClick={() => closeAnd(() => onExecuteDownload('clip'))}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-200 flex items-center gap-2"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Personagem + Animação (.GLB)</span>
              </button>
              <button
                type="button"
                onClick={() => closeAnd(() => onExecuteDownload('studio-zip'))}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-200 flex items-center gap-2"
              >
                <Package className="w-3.5 h-3.5 text-purple-400" />
                <span>Pacote Completo Studio (.ZIP)</span>
              </button>
              <div className="h-px bg-white/[0.08]" />
              <div className="grid grid-cols-2 gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => closeAnd(onCapturePng)}
                  className="px-2 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 flex items-center justify-center gap-1.5"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>PNG HD</span>
                </button>
                <button
                  type="button"
                  onClick={() => closeAnd(onToggleVideoRecord)}
                  className={`px-2 py-1.5 rounded-lg flex items-center justify-center gap-1.5 ${
                    isRecordingVideo
                      ? 'bg-rose-500/25 text-rose-300'
                      : 'bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>{isRecordingVideo ? 'Parar' : '.WebM'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Camera Selector aligned over Right Inspector */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'camera' ? null : 'camera')}
            className="px-2.5 py-1 rounded-md bg-[#121214] hover:bg-white/[0.06] border border-white/[0.07] text-zinc-200 text-[11px] flex items-center gap-1.5"
          >
            <Camera className="w-3 h-3 text-sky-400" />
            <span className="max-w-[104px] truncate">
              {stageCamera?.mode === 'shot' ? 'Câmera da Cena' : 'Câmera Pessoal'}
            </span>
            <ChevronDown className="w-3 h-3 text-zinc-500" />
          </button>

          {openMenu === 'camera' && (
            <div className="absolute right-0 top-full mt-1.5 w-48 bg-[#1E1E20] border border-white/10 rounded-xl p-1.5 shadow-2xl z-50 space-y-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => closeAnd(() => onUpdateStageCamera?.({ mode: 'stage' }))}
                className={`w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] ${
                  stageCamera?.mode !== 'shot' ? 'text-white font-semibold bg-white/[0.06]' : 'text-zinc-300'
                }`}
              >
                Câmera Pessoal (Orbital)
              </button>
              <button
                type="button"
                onClick={() => closeAnd(() => onUpdateStageCamera?.({ mode: 'shot', isSet: true }))}
                className={`w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] ${
                  stageCamera?.mode === 'shot' ? 'text-white font-semibold bg-white/[0.06]' : 'text-zinc-300'
                }`}
              >
                Câmera da Cena (Shot)
              </button>
              <button
                type="button"
                onClick={() => closeAnd(() => onUpdateStageCamera?.({ ortho: !stageCamera?.ortho }))}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-300 flex items-center justify-between"
              >
                <span>Projeção</span>
                <span className="font-mono text-[10px] text-sky-400">
                  {stageCamera?.ortho ? 'Ortográfica' : 'Perspectiva'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Preferences / Shortcuts Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'more' ? null : 'more')}
            aria-label="Mais opções"
            className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06]"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
          {openMenu === 'more' && (
            <div className="absolute right-0 top-full mt-1.5 w-48 bg-[#1E1E20] border border-white/10 rounded-xl p-1.5 shadow-2xl z-50 space-y-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => closeAnd(onOpenPreferences)}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-200 flex items-center gap-2"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Preferências</span>
              </button>
              <button
                type="button"
                onClick={() => closeAnd(onOpenShortcuts)}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-200 flex items-center gap-2"
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>Atalhos de Teclado</span>
              </button>
              <button
                type="button"
                onClick={() => closeAnd(() => onUpdateStageCamera?.({ lockViewToCamera: false }))}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/[0.07] text-zinc-200 flex items-center gap-2"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Destravar Câmera</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
