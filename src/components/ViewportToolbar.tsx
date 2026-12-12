import React, { useState } from 'react';
import { getSliderFillStyle } from './StudioSlider';
import {
  Box,
  Camera,
  ChevronDown,
  Contrast,
  Grid,
  Grid2x2,
  Layers2,
  Magnet,
  MoreHorizontal,
  Move,
  Paintbrush,
  Play,
  RotateCw,
  Scale,
  Sparkles,
  Spline,
} from 'lucide-react';
import {
  LookSettings,
  MatcapPreset,
  OnionSkinConfig,
  PickSettings,
  PivotPoint,
  PlaySettings,
  ShowFlags,
  StageCameraSettings,
  TrailsConfig,
  TransformMode,
  TransformSpace,
  ViewportVisualMode,
} from '../types/studio';

interface ViewportToolbarProps {
  transformMode: TransformMode;
  onSetTransformMode: (m: TransformMode) => void;
  transformSpace: TransformSpace;
  onSetTransformSpace: (s: TransformSpace) => void;
  pivotPoint: PivotPoint;
  onSetPivotPoint: (p: PivotPoint) => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  visualMode: ViewportVisualMode;
  onSetVisualMode: (mode: ViewportVisualMode) => void;
  pickSettings: PickSettings;
  onUpdatePickSettings: (patch: Partial<PickSettings>) => void;
  showFlags: ShowFlags;
  onUpdateShowFlags: (patch: Partial<ShowFlags>) => void;
  look: LookSettings;
  onUpdateLook: (patch: Partial<LookSettings>) => void;
  onResetLook: () => void;
  playSettings: PlaySettings;
  onUpdatePlaySettings: (patch: Partial<PlaySettings>) => void;
  onionSkin: OnionSkinConfig;
  onUpdateOnionSkin: (patch: Partial<OnionSkinConfig>) => void;
  onMarkKeyPose: () => void;
  onPinOnionFrame: () => void;
  trails: TrailsConfig;
  onUpdateTrails: (patch: Partial<TrailsConfig>) => void;
  onClearTrailStretch: () => void;
  stageCamera: StageCameraSettings;
  onUpdateStageCamera: (patch: Partial<StageCameraSettings>) => void;
  onReframeCamera: () => void;
  silhouetteOn: boolean;
  onToggleSilhouette: () => void;
  quadView: boolean;
  onToggleQuadView: () => void;
}

const VISUAL_MODES: { id: ViewportVisualMode; label: string; title: string }[] = [
  { id: 'render', label: 'Render', title: 'Render final com materiais e iluminação de estúdio' },
  { id: 'pbr', label: 'PBR', title: 'Realçar reflexos metálicos e rugosidade PBR' },
  { id: 'clay', label: 'Clay', title: 'Sombreamento neutro estilo argila para leitura de silhueta' },
  { id: 'wire', label: 'Wire', title: 'Exibir malha em wireframe' },
  { id: 'xray', label: 'X-Ray', title: 'Transparência raio-X para inspecionar esqueleto e pivôs' },
];

export const ViewportToolbar: React.FC<ViewportToolbarProps> = ({
  transformMode,
  onSetTransformMode,
  transformSpace,
  onSetTransformSpace,
  pivotPoint,
  onSetPivotPoint,
  snapEnabled,
  onToggleSnap,
  visualMode,
  onSetVisualMode,
  pickSettings,
  onUpdatePickSettings,
  showFlags,
  onUpdateShowFlags,
  look,
  onUpdateLook,
  onResetLook,
  playSettings,
  onUpdatePlaySettings,
  onionSkin,
  onUpdateOnionSkin,
  onMarkKeyPose,
  onPinOnionFrame,
  trails,
  onUpdateTrails,
  onClearTrailStretch,
  stageCamera,
  onUpdateStageCamera,
  onReframeCamera,
  silhouetteOn,
  onToggleSilhouette,
  quadView,
  onToggleQuadView,
}) => {
  const [openPop, setOpenPop] = useState<'tools' | 'show' | 'camera' | 'more' | null>(null);
  const [moreSection, setMoreSection] = useState<'general' | 'look' | 'onion' | 'trails'>('general');

  const toggle = (k: typeof openPop) => setOpenPop(openPop === k ? null : k);

  const modeLabel =
    transformMode === 'translate'
      ? 'Mover'
      : transformMode === 'scale'
        ? 'Escalar'
        : 'Selecionar';

  return (
    <div className="relative z-30 w-full flex items-center justify-between gap-2 text-[12px] pointer-events-none select-none">
      {/* Left Pill: Selecionar / Transform Mode + Transform Space */}
      <div className="pointer-events-auto relative flex items-center gap-1 p-1 rounded-2xl bg-[#0d131a]/92 border border-white/[0.08] shadow-lg backdrop-blur-md shrink-0">
        <button
          type="button"
          onClick={() => toggle('tools')}
          title="Ferramenta de transformação (W mover · E rotacionar · S escalar)"
          className="px-3 py-1.5 rounded-xl bg-[#102e2a] border border-[#34d399]/35 text-[#6ee7b7] font-semibold flex items-center gap-1.5 transition-colors hover:bg-[#143934] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{modeLabel}</span>
        </button>

        <div className="relative flex items-center">
          <select
            aria-label="Espaço de transformação"
            value={transformSpace}
            onChange={(e) => onSetTransformSpace(e.target.value as TransformSpace)}
            className="h-8 pl-2.5 pr-6 rounded-xl bg-transparent hover:bg-white/[0.04] text-[#cbd5e1] text-[12px] font-medium appearance-none cursor-pointer focus:outline-none"
          >
            <option value="local" className="bg-[#0e141b]">Local</option>
            <option value="global" className="bg-[#0e141b]">Global</option>
            <option value="view" className="bg-[#0e141b]">View</option>
            <option value="parent" className="bg-[#0e141b]">Parent</option>
          </select>
          <ChevronDown className="w-3 h-3 text-[#64748b] pointer-events-none absolute right-2" />
        </div>

        {openPop === 'tools' && (
          <div className="absolute left-0 top-full mt-2 w-52 studio-glass-popover rounded-2xl p-1.5 z-50 space-y-0.5 text-xs shadow-xl">
            {(
              [
                ['rotate', 'Selecionar / Rotacionar (E)', RotateCw],
                ['translate', 'Mover (W / G)', Move],
                ['scale', 'Escalar (S)', Scale],
              ] as const
            ).map(([m, lbl, Icon]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  onSetTransformMode(m);
                  setOpenPop(null);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-center gap-2 transition-colors ${
                  transformMode === m
                    ? 'bg-[#102e2a] text-[#6ee7b7] font-semibold'
                    : 'text-text-secondary hover:bg-surface-hover'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{lbl}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Center Pill: Mostrar ▾ + Modos de Visualização (Render/PBR/Clay/Wire/X-Ray) + Snap / Grade 3D + Câmera */}
      <div className="pointer-events-auto relative flex items-center gap-1 p-1 rounded-2xl bg-[#0d131a]/92 border border-white/[0.08] shadow-lg backdrop-blur-md overflow-x-auto max-w-[74%]">
        <div className="relative shrink-0">
          <button
            type="button"
            data-testid="viewport-show-menu"
            onClick={() => toggle('show')}
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
              openPop === 'show' || showFlags.bones
                ? 'bg-white/[0.07] text-white'
                : 'text-[#cbd5e1] hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <span>Mostrar</span>
            <ChevronDown className="w-3 h-3 text-[#64748b]" />
          </button>

          {openPop === 'show' && (
            <div className="absolute left-0 top-full mt-2 w-48 studio-glass-popover rounded-2xl p-2 z-50 space-y-1 text-xs shadow-xl">
              {(
                [
                  ['rigControls', 'Controles do Rig'],
                  ['bones', 'Ossos (Skeleton)'],
                ] as const
              ).map(([k, lbl]) => (
                <label
                  key={k}
                  data-testid={`show-flag-${k}`}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-surface-hover cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={showFlags[k]}
                    onChange={() => onUpdateShowFlags({ [k]: !showFlags[k] })}
                    className="accent-accent-primary"
                  />
                  <span className="text-text-primary">{lbl}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="w-px h-4 bg-white/[0.08] shrink-0" />

        {/* AL Motion Visual Modes: Render | PBR | Clay | Wire | X-Ray */}
        <div
          className="flex items-center gap-0.5 bg-white/[0.03] p-0.5 rounded-xl border border-white/[0.06] shrink-0"
          role="group"
          aria-label="Modo de visualização"
        >
          {VISUAL_MODES.map((m) => {
            const active = visualMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-testid={`visual-mode-${m.id}`}
                title={m.title}
                onClick={() => onSetVisualMode(m.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[#102e2a] text-[#6ee7b7] border border-[#34d399]/35 font-semibold'
                    : 'text-[#94a3b8] hover:text-white hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="w-px h-4 bg-white/[0.08] shrink-0" />

        {/* Snap & Grade 3D Toggles */}
        <button
          type="button"
          data-testid="viewport-snap-toggle"
          onClick={onToggleSnap}
          title="Snap de grade (5° / 0.05m)"
          className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 text-[11px] font-medium transition-colors shrink-0 ${
            snapEnabled
              ? 'bg-[#102e2a] border border-[#34d399]/40 text-[#6ee7b7]'
              : 'text-[#cbd5e1] hover:text-white hover:bg-white/[0.04] border border-transparent'
          }`}
        >
          <Magnet className="w-3.5 h-3.5" />
          <span>Snap</span>
        </button>

        <button
          type="button"
          data-testid="viewport-grid3d-toggle"
          onClick={() => {
            const next = !showFlags.grid;
            onUpdateShowFlags({ grid: next });
            onUpdateLook({ showGrid: next });
          }}
          title="Alternar Grade 3D da cena"
          className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 text-[11px] font-medium transition-colors shrink-0 ${
            showFlags.grid && look.showGrid
              ? 'bg-[#102e2a] border border-[#34d399]/40 text-[#6ee7b7]'
              : 'text-[#cbd5e1] hover:text-white hover:bg-white/[0.04] border border-transparent'
          }`}
        >
          <Grid className="w-3.5 h-3.5" />
          <span>Grade 3D</span>
        </button>

        <div className="w-px h-4 bg-white/[0.08] shrink-0" />

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => toggle('camera')}
            className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
              stageCamera.followCharacter || openPop === 'camera'
                ? 'bg-white/[0.07] text-[#6ee7b7]'
                : 'text-[#cbd5e1] hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Camera className="w-3.5 h-3.5 text-[#7c8ca1]" />
            <span>Câmera</span>
          </button>

          {openPop === 'camera' && (
            <div className="absolute right-0 top-full mt-2 w-48 studio-glass-popover rounded-2xl p-2 z-50 space-y-1 text-xs shadow-xl">
              <label className="flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-surface-hover cursor-pointer">
                <input
                  type="checkbox"
                  checked={stageCamera.followCharacter}
                  onChange={() =>
                    onUpdateStageCamera({ followCharacter: !stageCamera.followCharacter })
                  }
                  className="accent-accent-primary"
                />
                <span>Seguir personagem</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  onReframeCamera();
                  setOpenPop(null);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-xl bg-surface-subtle hover:bg-surface-hover text-text-primary transition-colors"
              >
                Enquadrar (F)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right Pill: ··· Viewport Tools Overflow */}
      <div className="pointer-events-auto relative shrink-0">
        <button
          type="button"
          onClick={() => toggle('more')}
          aria-label="Mais ferramentas de viewport"
          title="Look, Onion Skin, Motion Trails, Playback, Pivot, Silhueta e Quad View"
          className={`w-9 h-9 rounded-2xl border flex items-center justify-center transition-colors shadow-lg backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
            openPop === 'more' || silhouetteOn || quadView || onionSkin.enabled || trails.enabled
              ? 'bg-[#102e2a] border-[#34d399]/40 text-[#6ee7b7]'
              : 'bg-[#0d131a]/92 border-white/[0.08] text-[#94a3b8] hover:text-white'
          }`}
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>

        {openPop === 'more' && (
          <div className="absolute right-0 top-full mt-2 w-80 studio-glass-popover rounded-2xl p-3 z-50 space-y-3 text-xs shadow-2xl max-h-[75vh] overflow-y-auto">
            {/* Section Switcher */}
            <div className="grid grid-cols-4 gap-1 bg-surface-recessed p-1 rounded-xl border border-white/[0.06] text-[10px]">
              {(
                [
                  ['general', 'Geral'],
                  ['look', 'Look'],
                  ['onion', 'Onion'],
                  ['trails', 'Trails'],
                ] as const
              ).map(([sec, lbl]) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setMoreSection(sec)}
                  className={`py-1 rounded-lg font-semibold transition-colors ${
                    moreSection === sec
                      ? 'bg-[#17212b] text-[#6ee7b7]'
                      : 'text-[#7c8ca1] hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {moreSection === 'general' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleSilhouette}
                    className={`py-1.5 px-2 rounded-xl border text-[10px] font-medium flex items-center justify-center gap-1 ${
                      silhouetteOn
                        ? 'bg-white text-black border-white font-semibold'
                        : 'bg-surface-subtle border-border-subtle text-text-secondary'
                    }`}
                  >
                    <Contrast className="w-3 h-3" />
                    <span>Silhueta</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleQuadView}
                    className={`py-1.5 px-2 rounded-xl border text-[10px] font-medium flex items-center justify-center gap-1 ${
                      quadView
                        ? 'bg-[#102e2a] border-[#34d399]/45 text-[#6ee7b7]'
                        : 'bg-surface-subtle border-border-subtle text-text-secondary'
                    }`}
                  >
                    <Grid2x2 className="w-3 h-3" />
                    <span>Quad</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateLook({ showFloor: !look.showFloor })}
                    className={`py-1.5 px-2 rounded-xl border text-[10px] font-medium flex items-center justify-center gap-1 ${
                      look.showFloor
                        ? 'bg-[#102e2a] border-[#34d399]/45 text-[#6ee7b7]'
                        : 'bg-surface-subtle border-border-subtle text-text-secondary'
                    }`}
                  >
                    <Box className="w-3 h-3" />
                    <span>Piso</span>
                  </button>
                </div>

                <div>
                  <div className="text-[10px] text-text-muted mb-1">Pivot Point</div>
                  <div className="grid grid-cols-2 gap-1 text-[10px]">
                    {(
                      [
                        ['individual', 'Individual Origins'],
                        ['boundingBox', 'Bounding Box'],
                        ['median', 'Median Point'],
                        ['active', 'Active Element'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => onSetPivotPoint(k)}
                        className={`px-2 py-1 rounded-lg text-left ${
                          pivotPoint === k
                            ? 'bg-[#102e2a] text-[#6ee7b7]'
                            : 'bg-surface-subtle text-text-secondary hover:bg-surface-hover'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-text-muted mb-1">Seleção (Pick)</div>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        ['xMirror', 'Espelho X'],
                        ['boxSelect', 'Box select (B)'],
                        ['children', 'Incluir filhos'],
                        ['otherSide', 'Outro lado'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <label key={k} className="flex items-center gap-1.5 px-1.5 py-1 rounded hover:bg-surface-hover cursor-pointer text-[11px]">
                        <input
                          type="checkbox"
                          checked={pickSettings[k]}
                          onChange={() => onUpdatePickSettings({ [k]: !pickSettings[k] })}
                          className="accent-accent-primary"
                        />
                        <span>{lbl}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-text-muted mb-1 flex items-center gap-1">
                    <Play className="w-3 h-3" />
                    <span>Playback &amp; Root</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        ['footLock', 'Foot Locking'],
                        ['mirror', 'Mirror L ↔ R'],
                        ['reverse', 'Reverso'],
                        ['inPlaceX', 'Lock X'],
                        ['inPlaceY', 'Lock Y'],
                        ['inPlaceZ', 'Lock Z'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <label key={k} className="flex items-center gap-1.5 px-1.5 py-1 rounded hover:bg-surface-hover cursor-pointer text-[11px]">
                        <input
                          type="checkbox"
                          checked={!!playSettings[k]}
                          onChange={() => onUpdatePlaySettings({ [k]: !playSettings[k] })}
                          className="accent-accent-primary"
                        />
                        <span>{lbl}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {moreSection === 'look' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-border-subtle pb-1">
                  <span className="font-semibold text-text-primary flex items-center gap-1.5">
                    <Paintbrush className="w-3.5 h-3.5 text-[#6ee7b7]" />
                    <span>Iluminação &amp; Acabamento</span>
                  </span>
                  <button type="button" onClick={onResetLook} className="text-[10px] text-[#6ee7b7] hover:underline">
                    Reset
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {(['colour', 'matcap', 'toon', 'unlit'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onUpdateLook({ drawMode: m })}
                      className={`py-1 rounded-lg text-[10px] capitalize border ${
                        look.drawMode === m
                          ? 'bg-[#102e2a] border-[#34d399]/50 text-[#6ee7b7]'
                          : 'bg-surface-subtle border-border-subtle text-text-secondary'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                {look.drawMode === 'matcap' && (
                  <div className="grid grid-cols-3 gap-1">
                    {(['clay', 'chalk', 'jade', 'steel', 'wax', 'rubber'] as MatcapPreset[]).map((mc) => (
                      <button
                        key={mc}
                        type="button"
                        onClick={() => onUpdateLook({ matcap: mc })}
                        className={`py-0.5 rounded-lg text-[10px] capitalize ${
                          look.matcap === mc ? 'bg-[#102e2a] text-[#6ee7b7]' : 'bg-surface-subtle text-text-muted'
                        }`}
                      >
                        {mc}
                      </button>
                    ))}
                  </div>
                )}

                <label className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-surface-subtle border border-border-subtle cursor-pointer">
                  <span className="text-text-primary">Mapa de Calor (Skin Weights)</span>
                  <input
                    type="checkbox"
                    checked={!!look.weightHeatmap}
                    onChange={() => onUpdateLook({ weightHeatmap: !look.weightHeatmap })}
                    className="accent-accent-primary"
                  />
                </label>

                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-text-muted">
                    <span>Intensidade da Luz</span>
                    <span className="font-mono text-[#6ee7b7]">{look.lightStrength.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={4}
                    step={0.1}
                    value={look.lightStrength}
                    onChange={(e) => onUpdateLook({ lightStrength: Number(e.target.value) })}
                    style={getSliderFillStyle(look.lightStrength, 0.2, 4)}
                    className="studio-slider w-full"
                  />
                </div>

                <div className="flex justify-between items-center gap-2">
                  <span className="text-[10px] text-text-muted">Exposure</span>
                  <input
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.05}
                    value={look.exposure}
                    onChange={(e) => onUpdateLook({ exposure: Number(e.target.value) })}
                    style={getSliderFillStyle(look.exposure, 0.5, 2)}
                    className="studio-slider flex-1"
                  />
                  <span className="font-mono text-[10px] text-[#6ee7b7]">{look.exposure.toFixed(2)}</span>
                </div>
              </div>
            )}

            {moreSection === 'onion' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Layers2 className="w-3.5 h-3.5 text-[#6ee7b7]" />
                    <span>Onion Skinning</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateOnionSkin({ enabled: !onionSkin.enabled })}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      onionSkin.enabled ? 'bg-[#6ee7b7] text-[#052e16]' : 'bg-surface-subtle text-text-muted'
                    }`}
                  >
                    {onionSkin.enabled ? 'ATIVO' : 'OFF'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[10px]">
                  <label>
                    <span className="text-text-muted block">Before</span>
                    <input
                      type="number"
                      min={0}
                      max={8}
                      value={onionSkin.beforeFrames}
                      onChange={(e) => onUpdateOnionSkin({ beforeFrames: Number(e.target.value) })}
                      className="w-full px-1.5 py-1 bg-surface-input border border-border-control rounded font-mono text-text-primary"
                    />
                  </label>
                  <label>
                    <span className="text-text-muted block">After</span>
                    <input
                      type="number"
                      min={0}
                      max={8}
                      value={onionSkin.afterFrames}
                      onChange={(e) => onUpdateOnionSkin({ afterFrames: Number(e.target.value) })}
                      className="w-full px-1.5 py-1 bg-surface-input border border-border-control rounded font-mono text-text-primary"
                    />
                  </label>
                  <label>
                    <span className="text-text-muted block">Step</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={onionSkin.stepFrames}
                      onChange={(e) => onUpdateOnionSkin({ stepFrames: Number(e.target.value) })}
                      className="w-full px-1.5 py-1 bg-surface-input border border-border-control rounded font-mono text-text-primary"
                    />
                  </label>
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={onPinOnionFrame}
                    className="flex-1 py-1 rounded-lg bg-surface-button hover:bg-surface-hover text-[10px]"
                  >
                    Fixar frame
                  </button>
                  <button
                    type="button"
                    onClick={onMarkKeyPose}
                    className="flex-1 py-1 rounded-lg bg-surface-button hover:bg-surface-hover text-[10px]"
                  >
                    Marcar pose
                  </button>
                </div>
              </div>
            )}

            {moreSection === 'trails' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Spline className="w-3.5 h-3.5 text-[#6ee7b7]" />
                    <span>Motion Trails</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateTrails({ enabled: !trails.enabled })}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      trails.enabled ? 'bg-[#6ee7b7] text-[#052e16]' : 'bg-surface-subtle text-text-muted'
                    }`}
                  >
                    {trails.enabled ? 'ATIVO' : 'OFF'}
                  </button>
                </div>

                <div className="space-y-2 text-[10px]">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-text-muted">Spread Before</span>
                      <span className="font-mono text-[#6ee7b7]">{trails.spreadBefore}f</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={30}
                      step={1}
                      value={trails.spreadBefore}
                      onChange={(e) => onUpdateTrails({ spreadBefore: Number(e.target.value) })}
                      style={getSliderFillStyle(trails.spreadBefore, 1, 30)}
                      className="studio-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-text-muted">Spread After</span>
                      <span className="font-mono text-[#6ee7b7]">{trails.spreadAfter}f</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={30}
                      step={1}
                      value={trails.spreadAfter}
                      onChange={(e) => onUpdateTrails({ spreadAfter: Number(e.target.value) })}
                      style={getSliderFillStyle(trails.spreadAfter, 1, 30)}
                      className="studio-slider w-full"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClearTrailStretch}
                  className="w-full py-1.5 rounded-xl bg-surface-subtle hover:bg-surface-hover text-[11px] text-text-primary transition-colors"
                >
                  Limpar edições do rastro
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
