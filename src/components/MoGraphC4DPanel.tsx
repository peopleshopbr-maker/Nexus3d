import React, { useState } from 'react';
import {
  Boxes,
  Code2,
  Copy,
  Download,
  Film,
  Grid3X3,
  Layers,
  RotateCcw,
  Shapes,
  Sparkles,
  Square,
  Video,
  Wand2,
  Waves,
  Zap,
  Palette,
} from 'lucide-react';
import {
  C4D_MATRIX_PALETTE,
  C4D_NEON_PALETTE,
  ClonerDistribution,
  CloneShapeType,
  exportMoGraphToBlenderPython,
  MoGraphClonerConfig,
} from '../engine/mographEngine';
import { StudioSlider } from './StudioSlider';

interface MoGraphC4DPanelProps {
  clonerConfig: MoGraphClonerConfig;
  onUpdateClonerConfig: (patch: Partial<MoGraphClonerConfig>) => void;
  onResetCloner: () => void;
  onOpenPearlShelf?: () => void;
  onQuickRenderVideo?: (durationSeconds: number) => void;
  isRenderingVideo?: boolean;
}

type MoGraphTabId = 'shape' | 'distribution' | 'fillet' | 'effectors' | 'vidoc' | 'blender';

export const MoGraphC4DPanel: React.FC<MoGraphC4DPanelProps> = ({
  clonerConfig,
  onUpdateClonerConfig,
  onResetCloner,
  onOpenPearlShelf,
  onQuickRenderVideo,
  isRenderingVideo = false,
}) => {
  const [activeTab, setActiveTab] = useState<MoGraphTabId>('shape');
  const [vidocDuration, setVidocDuration] = useState<number>(3);
  const [copiedScript, setCopiedScript] = useState(false);

  const handleCopyBlenderScript = () => {
    const py = exportMoGraphToBlenderPython(clonerConfig);
    navigator.clipboard.writeText(py).then(() => {
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    });
  };

  const handleDownloadBlenderScript = () => {
    const py = exportMoGraphToBlenderPython(clonerConfig);
    const blob = new Blob([py], { type: 'text/x-python' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kinetika_mograph_${clonerConfig.distribution}.py`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabItems: Array<{ id: MoGraphTabId; label: string; icon: React.ReactNode }> = [
    { id: 'shape', label: 'Forma', icon: <Shapes className="w-3 h-3" /> },
    { id: 'distribution', label: 'Matriz', icon: <Grid3X3 className="w-3 h-3" /> },
    { id: 'fillet', label: 'Fillet', icon: <Square className="w-3 h-3" /> },
    { id: 'effectors', label: 'Effectors', icon: <Wand2 className="w-3 h-3" /> },
    { id: 'vidoc', label: 'Vídeo MP4', icon: <Film className="w-3 h-3" /> },
    { id: 'blender', label: 'Blender .py', icon: <Code2 className="w-3 h-3" /> },
  ];

  return (
    <div className="flex flex-col h-full bg-[#0b1015] text-[#e2e8f0] text-[11px] overflow-hidden select-none">
      {/* Header */}
      <div className="p-2.5 border-b border-white/[0.08] bg-white/[0.02] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#00D2FF] to-[#3b82f6] flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(0,210,255,0.3)]">
            <Boxes className="w-3.5 h-3.5 text-[#031525]" />
          </span>
          <div className="min-w-0">
            <div className="font-bold text-[12px] text-white tracking-tight flex items-center gap-1.5">
              <span>MoGraph C4D</span>
              <span className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                PRO
              </span>
            </div>
            <div className="text-[10px] text-[#64748b] truncate">
              Cloner procedural + Effectors estilo Cinema 4D
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onOpenPearlShelf && (
            <button
              type="button"
              onClick={onOpenPearlShelf}
              title="Abrir scripts e showcase de Cinema 4D (Pearl Shelf)"
              className="px-2 py-1 rounded bg-[#16202c] hover:bg-[#1e2d3d] border border-cyan-500/40 text-[10px] text-cyan-300 font-medium flex items-center gap-1 transition-colors"
            >
              <Sparkles className="w-3 h-3" />
              <span>Pearl C4D</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onUpdateClonerConfig({ visible: !clonerConfig.visible })}
            title={clonerConfig.visible ? 'Ocultar Cloner na cena' : 'Exibir Cloner na cena'}
            className={`px-2 py-1 rounded text-[10px] font-medium transition-colors border ${
              clonerConfig.visible
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : 'bg-white/[0.04] border-white/[0.1] text-slate-400'
            }`}
          >
            {clonerConfig.visible ? 'Ativo' : 'Pausado'}
          </button>
        </div>
      </div>

      {/* 6 Separated Function Tabs (2 rows x 3 cols) */}
      <div className="grid grid-cols-3 border-b border-white/[0.08] bg-white/[0.015] p-1.5 gap-1 shrink-0">
        {tabItems.map((tab) => (
          <button
            key={tab.id}
            type="button"
            data-testid={`mograph-tab-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
            className={`py-1.5 px-1.5 rounded-lg flex items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${
              activeTab === tab.id
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35 shadow-xs'
                : 'text-[#94a3b8] hover:text-white hover:bg-white/[0.03] border border-transparent'
            }`}
          >
            {tab.icon}
            <span className="truncate">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Contents */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
        {/* TAB 1: FORMA DO CLONE (PROTOTYPE) */}
        {activeTab === 'shape' && (
          <div className="space-y-3">
            {/* Shape Selector */}
            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-2">
              <label className="text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase">
                Forma do Clone (Prototype)
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['fillet-plane', 'Fillet Plane'],
                    ['cube', 'Cubo C4D'],
                    ['sphere', 'Esfera'],
                    ['cylinder', 'Cilindro'],
                    ['torus', 'Torus'],
                    ['pyramid', 'Pirâmide'],
                  ] as Array<[CloneShapeType, string]>
                ).map(([shape, label]) => (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => onUpdateClonerConfig({ shapeType: shape })}
                    className={`px-2 py-1.5 rounded-lg border text-center transition-colors font-medium ${
                      clonerConfig.shapeType === shape
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-[0_0_8px_rgba(0,210,255,0.15)]'
                        : 'bg-[#121820] border-white/[0.06] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {clonerConfig.shapeType === 'fillet-plane' && (
              <button
                type="button"
                onClick={() => setActiveTab('fillet')}
                className="w-full py-1.5 px-2.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 text-[10px] font-semibold flex items-center justify-between transition-colors"
              >
                <span>Ajustar dimensões do Fillet Plane</span>
                <span>Abrir aba Fillet →</span>
              </button>
            )}

            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-[#94a3b8] font-semibold uppercase tracking-wider">Acabamento</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('distribution')}
                  className="text-cyan-300 hover:underline font-medium"
                >
                  Configurar Matriz →
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-300">Cor Base do Protótipo</span>
                <input
                  type="color"
                  aria-label="Cor Base do Cloner"
                  value={clonerConfig.color}
                  onChange={(e) => onUpdateClonerConfig({ color: e.target.value })}
                  className="w-7 h-5 rounded border border-white/10 bg-transparent cursor-pointer"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Rugosidade</span>
                  <span className="font-mono text-cyan-300">{clonerConfig.roughness.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.02"
                  max="1"
                  step="0.02"
                  value={clonerConfig.roughness}
                  onChange={(e) => onUpdateClonerConfig({ roughness: parseFloat(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Metálico</span>
                  <span className="font-mono text-cyan-300">{clonerConfig.metalness.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.02"
                  value={clonerConfig.metalness}
                  onChange={(e) => onUpdateClonerConfig({ metalness: parseFloat(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: DISTRIBUIÇÃO / MATRIZ MOGRAPH */}
        {activeTab === 'distribution' && (
          <div className="space-y-3">
            {/* Distribution Selector */}
            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-2">
              <label className="text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase">
                Distribuição MoGraph
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['grid', 'Grade 3D (Grid Array)'],
                    ['linear', 'Linear'],
                    ['radial', 'Radial'],
                    ['honeycomb', 'Favo de Mel (Hex)'],
                  ] as Array<[ClonerDistribution, string]>
                ).map(([dist, label]) => (
                  <button
                    key={dist}
                    type="button"
                    onClick={() => onUpdateClonerConfig({ distribution: dist })}
                    className={`px-2.5 py-1.5 rounded-lg border text-left font-medium transition-colors ${
                      clonerConfig.distribution === dist
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                        : 'bg-[#121820] border-white/[0.06] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Parameters for Selected Distribution */}
            {clonerConfig.distribution === 'grid' && (
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
                <div className="font-semibold text-white">Contagem da Grade (X × Y × Z)</div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400">Contagem X</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={clonerConfig.gridCount[0]}
                      onChange={(e) =>
                        onUpdateClonerConfig({
                          gridCount: [parseInt(e.target.value) || 1, clonerConfig.gridCount[1], clonerConfig.gridCount[2]],
                        })
                      }
                      className="w-full px-2 py-1 rounded bg-[#0d1217] border border-white/10 text-white font-mono"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Contagem Y</span>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={clonerConfig.gridCount[1]}
                      onChange={(e) =>
                        onUpdateClonerConfig({
                          gridCount: [clonerConfig.gridCount[0], parseInt(e.target.value) || 1, clonerConfig.gridCount[2]],
                        })
                      }
                      className="w-full px-2 py-1 rounded bg-[#0d1217] border border-white/10 text-white font-mono"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Contagem Z</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={clonerConfig.gridCount[2]}
                      onChange={(e) =>
                        onUpdateClonerConfig({
                          gridCount: [clonerConfig.gridCount[0], clonerConfig.gridCount[1], parseInt(e.target.value) || 1],
                        })
                      }
                      className="w-full px-2 py-1 rounded bg-[#0d1217] border border-white/10 text-white font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Espaçamento X</span>
                    <span className="font-mono text-cyan-300">{clonerConfig.gridSpacing[0].toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="2.0"
                    step="0.05"
                    value={clonerConfig.gridSpacing[0]}
                    onChange={(e) =>
                      onUpdateClonerConfig({
                        gridSpacing: [parseFloat(e.target.value), clonerConfig.gridSpacing[1], clonerConfig.gridSpacing[2]],
                      })
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Espaçamento Z</span>
                    <span className="font-mono text-cyan-300">{clonerConfig.gridSpacing[2].toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="2.0"
                    step="0.05"
                    value={clonerConfig.gridSpacing[2]}
                    onChange={(e) =>
                      onUpdateClonerConfig({
                        gridSpacing: [clonerConfig.gridSpacing[0], clonerConfig.gridSpacing[1], parseFloat(e.target.value)],
                      })
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>
            )}

            {clonerConfig.distribution === 'radial' && (
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
                <div className="font-semibold text-white">Parâmetros Radiais</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400">Contagem de Clones</span>
                    <input
                      type="number"
                      min={3}
                      max={36}
                      value={clonerConfig.radialCount}
                      onChange={(e) => onUpdateClonerConfig({ radialCount: parseInt(e.target.value) || 3 })}
                      className="w-full px-2 py-1 rounded bg-[#0d1217] border border-white/10 text-white font-mono"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Plano</span>
                    <select
                      value={clonerConfig.radialPlane}
                      onChange={(e) => onUpdateClonerConfig({ radialPlane: e.target.value as any })}
                      className="w-full px-2 py-1 rounded bg-[#0d1217] border border-white/10 text-white"
                    >
                      <option value="xz">XZ (Piso / Chão)</option>
                      <option value="xy">XY (Frontal)</option>
                      <option value="yz">YZ (Lateral)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Raio do Círculo</span>
                    <span className="font-mono text-cyan-300">{clonerConfig.radialRadius.toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min="0.3"
                    max="4.0"
                    step="0.1"
                    value={clonerConfig.radialRadius}
                    onChange={(e) => onUpdateClonerConfig({ radialRadius: parseFloat(e.target.value) })}
                    className="w-full accent-cyan-400"
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-slate-300 pt-1">
                  <input
                    type="checkbox"
                    checked={clonerConfig.alignToPath}
                    onChange={(e) => onUpdateClonerConfig({ alignToPath: e.target.checked })}
                    className="rounded accent-cyan-400"
                  />
                  <span>Alinhar rotação ao caminho circular</span>
                </label>
              </div>
            )}

            {clonerConfig.distribution === 'linear' && (
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
                <div className="font-semibold text-white">Parâmetros Lineares</div>
                <div>
                  <span className="text-[10px] text-slate-400">Contagem de Clones</span>
                  <input
                    type="number"
                    min={2}
                    max={24}
                    value={clonerConfig.linearCount}
                    onChange={(e) => onUpdateClonerConfig({ linearCount: parseInt(e.target.value) || 2 })}
                    className="w-full px-2 py-1 rounded bg-[#0d1217] border border-white/10 text-white font-mono mt-1"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Passo X</span>
                    <span className="font-mono text-cyan-300">{clonerConfig.linearStepOffset[0].toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min="-1.0"
                    max="1.0"
                    step="0.05"
                    value={clonerConfig.linearStepOffset[0]}
                    onChange={(e) =>
                      onUpdateClonerConfig({
                        linearStepOffset: [parseFloat(e.target.value), clonerConfig.linearStepOffset[1], clonerConfig.linearStepOffset[2]],
                      })
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Passo Rotação Y</span>
                    <span className="font-mono text-cyan-300">{clonerConfig.linearStepRotation[1]}°</span>
                  </div>
                  <input
                    type="range"
                    min="-45"
                    max="45"
                    step="1"
                    value={clonerConfig.linearStepRotation[1]}
                    onChange={(e) =>
                      onUpdateClonerConfig({
                        linearStepRotation: [clonerConfig.linearStepRotation[0], parseInt(e.target.value), clonerConfig.linearStepRotation[2]],
                      })
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>
            )}
            {clonerConfig.distribution === 'honeycomb' && (
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
                <div className="font-semibold text-white">Parâmetros Favo de Mel (Honeycomb)</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400">Colunas X</span>
                    <input
                      type="number"
                      min={2}
                      max={12}
                      value={clonerConfig.honeycombCountX}
                      onChange={(e) =>
                        onUpdateClonerConfig({ honeycombCountX: parseInt(e.target.value) || 2 })
                      }
                      className="w-full px-2 py-1 rounded bg-[#0d1217] border border-white/10 text-white font-mono mt-1"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Linhas Y</span>
                    <input
                      type="number"
                      min={2}
                      max={12}
                      value={clonerConfig.honeycombCountY}
                      onChange={(e) =>
                        onUpdateClonerConfig({ honeycombCountY: parseInt(e.target.value) || 2 })
                      }
                      className="w-full px-2 py-1 rounded bg-[#0d1217] border border-white/10 text-white font-mono mt-1"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Raio / Espaçamento Hex</span>
                    <span className="font-mono text-cyan-300">{clonerConfig.honeycombRadius.toFixed(2)}m</span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1.5"
                    step="0.05"
                    value={clonerConfig.honeycombRadius}
                    onChange={(e) =>
                      onUpdateClonerConfig({ honeycombRadius: parseFloat(e.target.value) })
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: FILLET PLANE PARAMETRIC GENERATOR */}
        {activeTab === 'fillet' && (
          <div className="space-y-4">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-200">
              <div className="font-semibold flex items-center gap-1.5 text-white">
                <Square className="w-3.5 h-3.5 text-cyan-400" />
                <span>Gerador Paramétrico: Fillet Plane (C4D)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-1 leading-relaxed">
                Superfície procedural retangular com cantos boleados (fillet), subdivisão e extrusão com chanfro, ideal para motion design e cartões 3D.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
              <div className="space-y-1.5">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Largura (Width)</span>
                  <span className="font-mono text-cyan-300">{clonerConfig.filletPlane.width.toFixed(2)}m</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="3.0"
                  step="0.05"
                  value={clonerConfig.filletPlane.width}
                  onChange={(e) =>
                    onUpdateClonerConfig({
                      filletPlane: { ...clonerConfig.filletPlane, width: parseFloat(e.target.value) },
                    })
                  }
                  className="w-full accent-cyan-400"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Altura (Height)</span>
                  <span className="font-mono text-cyan-300">{clonerConfig.filletPlane.height.toFixed(2)}m</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="3.0"
                  step="0.05"
                  value={clonerConfig.filletPlane.height}
                  onChange={(e) =>
                    onUpdateClonerConfig({
                      filletPlane: { ...clonerConfig.filletPlane, height: parseFloat(e.target.value) },
                    })
                  }
                  className="w-full accent-cyan-400"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Raio do Canto (Fillet Radius)</span>
                  <span className="font-mono text-cyan-300">{clonerConfig.filletPlane.filletRadius.toFixed(2)}m</span>
                </div>
                <input
                  type="range"
                  min="0.01"
                  max="0.6"
                  step="0.01"
                  value={clonerConfig.filletPlane.filletRadius}
                  onChange={(e) =>
                    onUpdateClonerConfig({
                      filletPlane: { ...clonerConfig.filletPlane, filletRadius: parseFloat(e.target.value) },
                    })
                  }
                  className="w-full accent-cyan-400"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Espessura 3D (Extrude)</span>
                  <span className="font-mono text-cyan-300">{clonerConfig.filletPlane.extrude.toFixed(2)}m</span>
                </div>
                <input
                  type="range"
                  min="0.0"
                  max="0.5"
                  step="0.01"
                  value={clonerConfig.filletPlane.extrude}
                  onChange={(e) =>
                    onUpdateClonerConfig({
                      filletPlane: { ...clonerConfig.filletPlane, extrude: parseFloat(e.target.value) },
                    })
                  }
                  className="w-full accent-cyan-400"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Segmentos do Canto</span>
                  <span className="font-mono text-cyan-300">{clonerConfig.filletPlane.filletSegments}</span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="16"
                  step="1"
                  value={clonerConfig.filletPlane.filletSegments}
                  onChange={(e) =>
                    onUpdateClonerConfig({
                      filletPlane: { ...clonerConfig.filletPlane, filletSegments: parseInt(e.target.value) },
                    })
                  }
                  className="w-full accent-cyan-400"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: EFFECTORS STACK */}
        {activeTab === 'effectors' && (
          <div className="space-y-4">
            {/* 1. Wave Effector */}
            <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <Waves className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Wave Effector (Ondulação)</span>
                </div>
                <input
                  type="checkbox"
                  checked={clonerConfig.waveEffector.enabled}
                  onChange={(e) =>
                    onUpdateClonerConfig({
                      waveEffector: { ...clonerConfig.waveEffector, enabled: e.target.checked },
                    })
                  }
                  className="rounded accent-cyan-400 w-4 h-4 cursor-pointer"
                />
              </div>

              {clonerConfig.waveEffector.enabled && (
                <div className="space-y-2 pt-1 border-t border-white/[0.06]">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Amplitude Y</span>
                      <span className="font-mono text-cyan-300">{clonerConfig.waveEffector.amplitude[1].toFixed(2)}m</span>
                    </div>
                    <input
                      type="range"
                      min="0.0"
                      max="0.5"
                      step="0.02"
                      value={clonerConfig.waveEffector.amplitude[1]}
                      onChange={(e) =>
                        onUpdateClonerConfig({
                          waveEffector: {
                            ...clonerConfig.waveEffector,
                            amplitude: [0, parseFloat(e.target.value), 0],
                          },
                        })
                      }
                      className="w-full accent-cyan-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Velocidade</span>
                      <span className="font-mono text-cyan-300">{clonerConfig.waveEffector.speed.toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min="0.2"
                      max="5.0"
                      step="0.2"
                      value={clonerConfig.waveEffector.speed}
                      onChange={(e) =>
                        onUpdateClonerConfig({
                          waveEffector: { ...clonerConfig.waveEffector, speed: parseFloat(e.target.value) },
                        })
                      }
                      className="w-full accent-cyan-400"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 2. Random Effector */}
            <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  <span>Random Effector (Aleatório)</span>
                </div>
                <input
                  type="checkbox"
                  checked={clonerConfig.randomEffector.enabled}
                  onChange={(e) =>
                    onUpdateClonerConfig({
                      randomEffector: { ...clonerConfig.randomEffector, enabled: e.target.checked },
                    })
                  }
                  className="rounded accent-amber-400 w-4 h-4 cursor-pointer"
                />
              </div>

              {clonerConfig.randomEffector.enabled && (
                <div className="space-y-2 pt-1 border-t border-white/[0.06]">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Deslocamento Y</span>
                      <span className="font-mono text-amber-300">{clonerConfig.randomEffector.position[1].toFixed(2)}m</span>
                    </div>
                    <input
                      type="range"
                      min="0.0"
                      max="0.4"
                      step="0.02"
                      value={clonerConfig.randomEffector.position[1]}
                      onChange={(e) =>
                        onUpdateClonerConfig({
                          randomEffector: {
                            ...clonerConfig.randomEffector,
                            position: [
                              clonerConfig.randomEffector.position[0],
                              parseFloat(e.target.value),
                              clonerConfig.randomEffector.position[2],
                            ],
                          },
                        })
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Rotação Aleatória</span>
                      <span className="font-mono text-amber-300">{clonerConfig.randomEffector.rotation[1]}°</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="90"
                      step="5"
                      value={clonerConfig.randomEffector.rotation[1]}
                      onChange={(e) =>
                        onUpdateClonerConfig({
                          randomEffector: {
                            ...clonerConfig.randomEffector,
                            rotation: [
                              clonerConfig.randomEffector.rotation[0],
                              parseInt(e.target.value),
                              clonerConfig.randomEffector.rotation[2],
                            ],
                          },
                        })
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer text-slate-300 pt-1">
                    <input
                      type="checkbox"
                      checked={clonerConfig.randomEffector.animated}
                      onChange={(e) =>
                        onUpdateClonerConfig({
                          randomEffector: { ...clonerConfig.randomEffector, animated: e.target.checked },
                        })
                      }
                      className="rounded accent-amber-400"
                    />
                    <span>Turbulência animada contínua</span>
                  </label>
                </div>
              )}
            </div>

            {/* 3. Color / Vertex Color (Matrix Preserve C4D style) */}
            <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <Palette className="w-3.5 h-3.5 text-blue-400" />
                  <span>Color / Matrix Preserve</span>
                </div>
                <input
                  type="checkbox"
                  checked={clonerConfig.colorEffector.enabled}
                  onChange={(e) =>
                    onUpdateClonerConfig({
                      colorEffector: { ...clonerConfig.colorEffector, enabled: e.target.checked },
                    })
                  }
                  className="rounded accent-blue-400 w-4 h-4 cursor-pointer"
                />
              </div>

              {clonerConfig.colorEffector.enabled && (
                <div className="space-y-2.5 pt-1 border-t border-white/[0.06]">
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClonerConfig({
                          colorEffector: {
                            ...clonerConfig.colorEffector,
                            mode: 'matrix-c4d',
                            colors: C4D_MATRIX_PALETTE,
                          },
                        })
                      }
                      className={`flex-1 py-1 px-1.5 rounded text-[10px] font-medium border ${
                        clonerConfig.colorEffector.mode === 'matrix-c4d'
                          ? 'bg-blue-600/30 border-blue-400 text-blue-200'
                          : 'bg-[#121820] border-white/10 text-slate-400'
                      }`}
                    >
                      C4D Matrix (Azul/Vermelho)
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClonerConfig({
                          colorEffector: {
                            ...clonerConfig.colorEffector,
                            mode: 'palette-random',
                            colors: C4D_NEON_PALETTE,
                          },
                        })
                      }
                      className={`flex-1 py-1 px-1.5 rounded text-[10px] font-medium border ${
                        clonerConfig.colorEffector.mode === 'palette-random'
                          ? 'bg-purple-600/30 border-purple-400 text-purple-200'
                          : 'bg-[#121820] border-white/10 text-slate-400'
                      }`}
                    >
                      Neon Motion
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-slate-400">Amostra:</span>
                    <div className="flex items-center gap-1">
                      {clonerConfig.colorEffector.colors.map((c, i) => (
                        <span
                          key={i}
                          className="w-4 h-4 rounded-full border border-white/20 shadow-xs"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: MP4 VIDOC QUICK RENDER */}
        {activeTab === 'vidoc' && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200">
              <div className="font-semibold flex items-center gap-1.5 text-white">
                <Video className="w-3.5 h-3.5 text-amber-400" />
                <span>MP4 Vidoc (Estilo C4D Quick Render)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-1 leading-relaxed">
                Renderização rápida e direta da viewport para gravação de prévias em vídeo (.webm / .mp4) sem travar a interface.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-medium">Duração da Gravação</span>
                <span className="font-mono text-cyan-300 font-bold">{vidocDuration} segundos</span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 5].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setVidocDuration(d)}
                    className={`py-1.5 rounded-lg border text-center font-mono font-medium transition-colors ${
                      vidocDuration === d
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                        : 'bg-[#121820] border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {d}s
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isRenderingVideo || !onQuickRenderVideo}
                onClick={() => onQuickRenderVideo?.(vidocDuration)}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold text-[12px] flex items-center justify-center gap-2 shadow-[0_0_16px_rgba(245,158,11,0.25)] transition-all disabled:opacity-50"
              >
                <Film className="w-4 h-4" />
                <span>
                  {isRenderingVideo
                    ? 'Gravando Viewport...'
                    : onQuickRenderVideo
                      ? `Gravar Prévia MP4 (${vidocDuration}s)`
                      : 'Gravação disponível no Export'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 6: BLENDER GEOMETRY NODES EXPORT */}
        {activeTab === 'blender' && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-200">
              <div className="font-semibold flex items-center gap-1.5 text-white">
                <Code2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Script Blender 5.3+ (Geometry Nodes)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-1 leading-relaxed">
                Exporta a configuração atual do Cloner ({clonerConfig.distribution} · {clonerConfig.shapeType}) como modificador Geometry Nodes para Cycles ou Eevee.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-2.5">
              <div className="text-[10px] text-slate-400 space-y-1 font-mono">
                <div>Protótipo: <span className="text-cyan-300">{clonerConfig.shapeType}</span></div>
                <div>Distribuição: <span className="text-cyan-300">{clonerConfig.distribution}</span></div>
                <div>Effector Wave: <span className="text-cyan-300">{clonerConfig.waveEffector.enabled ? 'ON' : 'OFF'}</span></div>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyBlenderScript}
                  className="flex-1 py-2 px-2 rounded-lg bg-[#141b24] hover:bg-[#1a232f] border border-white/10 text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{copiedScript ? 'Copiado!' : 'Copiar Python'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBlenderScript}
                  className="flex-1 py-2 px-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Baixar .py</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-2.5 border-t border-white/[0.08] bg-white/[0.01] flex items-center justify-between text-[10px] text-[#64748b] shrink-0">
        <button
          type="button"
          onClick={onResetCloner}
          className="hover:text-slate-300 flex items-center gap-1 transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Resetar Parâmetros</span>
        </button>
        <span className="font-mono text-cyan-400/80">C4D Engine v2.0</span>
      </div>
    </div>
  );
};
