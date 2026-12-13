import React, { useState } from 'react';
import {
  Sliders,
  Sparkles,
  Wrench,
  Globe,
  Camera,
  History,
  Trash2,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { useProjectStore, getActiveScene } from '../../store/projectStore';
import type { ModifierType } from '../../store/types';
import {
  Slider,
  Select,
  Button,
  CinemaRow,
  Toggle,
  SectionHeader,
  AxisGrid,
} from '../../components/ui';
import { RiggingSection } from '../animation/RiggingSection';

const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;

export const PropertiesPanel: React.FC = () => {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const selectedId = useProjectStore(s => s.selectedId);
  const undoStack = useProjectStore(s => s.undoStack);

  const renameObjectById = useProjectStore(s => s.renameObjectById);
  const updateTransformById = useProjectStore(s => s.updateTransformById);
  const applyObjectTransform = useProjectStore(s => s.applyObjectTransform);
  const resetObjectTransform = useProjectStore(s => s.resetObjectTransform);
  const updateMaterialByObjectId = useProjectStore(s => s.updateMaterialByObjectId);
  const addModifierByObjectId = useProjectStore(s => s.addModifierByObjectId);
  const removeModifierByObjectId = useProjectStore(s => s.removeModifierByObjectId);
  const mutateActiveScene = useProjectStore(s => s.mutateActiveScene);
  const revertToOperation = useProjectStore(s => s.revertToOperation);
  const captureViewportFn = useProjectStore(s => s.captureViewportFn);
  const pushToast = useProjectStore(s => s.pushToast);

  const [subTab, setSubTab] = useState<'object' | 'world' | 'history'>('object');
  const [modDraft, setModDraft] = useState<ModifierType>('bevel');

  const obj = selectedId ? scene.objects[selectedId] : undefined;
  const mat = obj?.materialId ? scene.materials[obj.materialId] : undefined;

  return (
    <div className="flex flex-col h-full">
      <div className="px-2 pt-2 pb-1.5 border-b border-[#414141]/40 flex items-center gap-1">
        {(
          [
            ['object', 'Objeto', Sliders],
            ['world', 'Mundo & Render', Globe],
            ['history', 'Histórico', History],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`flex-1 flex items-center justify-center gap-1 py-1 px-1.5 rounded-[6px] text-[11px] font-medium cursor-pointer transition-colors ${
              subTab === id ? 'bg-[#4169E1]/20 text-[#4169E1] border border-[#4169E1]/40' : 'text-[#8A8A8A] hover:text-[#F2F2F2]'
            }`}
          >
            <Icon className="w-3 h-3" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 text-xs space-y-3">
        {subTab === 'object' && (
          <>
            {!obj ? (
              <div className="text-[#8A8A8A] text-center py-8">
                Selecione um objeto na viewport ou no Outliner para editar.
              </div>
            ) : (
              <>
                <SectionHeader title="Identidade & Transformação" icon={<Sliders className="w-3.5 h-3.5 text-[#4169E1]" />}>
                  <div className="space-y-2">
                    <div>
                      <label className="text-[10px] text-[#8A8A8A] block mb-1">Nome único</label>
                      <input
                        type="text"
                        value={obj.name}
                        onChange={e => renameObjectById(obj.id, e.target.value)}
                        className="w-full h-7 px-2 rounded-[6px] bg-[#0C0C0D] border border-[#414141]/60 text-xs text-[#F2F2F2] focus:outline-none focus:border-[#4169E1]"
                      />
                    </div>

                    <div>
                      <span className="text-[10px] text-[#8A8A8A] block mb-1">Posição (m)</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                          <Slider
                            key={axis}
                            label={axis}
                            value={obj.transform.pos[idx]}
                            min={-20}
                            max={20}
                            step={0.05}
                            onChange={v => {
                              const next = [...obj.transform.pos] as [number, number, number];
                              next[idx] = v;
                              updateTransformById(obj.id, { pos: next }, false);
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] text-[#8A8A8A] block mb-1">Rotação (°)</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                          <Slider
                            key={axis}
                            label={axis}
                            value={obj.transform.rot[idx] * RAD2DEG}
                            min={-180}
                            max={180}
                            step={1}
                            precision={0}
                            unit="°"
                            onChange={deg => {
                              const next = [...obj.transform.rot] as [number, number, number];
                              next[idx] = deg * DEG2RAD;
                              updateTransformById(obj.id, { rot: next }, false);
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] text-[#8A8A8A] block mb-1">Escala</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                          <Slider
                            key={axis}
                            label={axis}
                            value={obj.transform.scale[idx]}
                            min={0.05}
                            max={10}
                            step={0.05}
                            onChange={v => {
                              const next = [...obj.transform.scale] as [number, number, number];
                              next[idx] = Math.max(0.05, v);
                              updateTransformById(obj.id, { scale: next }, false);
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#414141]/35 flex flex-col gap-1.5">
                      <Button
                        size="xs"
                        variant="secondary"
                        className="w-full whitespace-nowrap text-[10px]"
                        disabled={obj.type !== 'MESH'}
                        onClick={() => {
                          applyObjectTransform(obj.id);
                          pushToast('success', 'Escala e Rotação aplicadas', `Geometria de ${obj.name} normalizada.`);
                        }}
                        title="Aplica Escala e Rotação nos vértices da malha (Ctrl+A)"
                      >
                        Aplicar Escala & Rotação (Ctrl+A)
                      </Button>
                      <div className="grid grid-cols-3 gap-1">
                        <Button
                          size="xs"
                          variant="ghost"
                          className="h-6 text-[9px] px-1"
                          onClick={() => resetObjectTransform(obj.id, 'pos')}
                          title="Resetar Posição para [0,0,0] (Alt+G)"
                        >
                          Pos (Alt+G)
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          className="h-6 text-[9px] px-1"
                          onClick={() => resetObjectTransform(obj.id, 'rot')}
                          title="Resetar Rotação para [0,0,0] (Alt+R)"
                        >
                          Rot (Alt+R)
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          className="h-6 text-[9px] px-1"
                          onClick={() => resetObjectTransform(obj.id, 'scale')}
                          title="Resetar Escala para [1,1,1] (Alt+S)"
                        >
                          Escala (Alt+S)
                        </Button>
                      </div>
                    </div>
                  </div>
                </SectionHeader>

                {obj.type === 'MESH' && (
                  <SectionHeader title="Material PBR" icon={<Sparkles className="w-3.5 h-3.5 text-[#4169E1]" />}>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[#BDBDBD]">Cor Base</span>
                        <input
                          type="color"
                          value={mat?.pbr.baseColor || '#4169E1'}
                          onChange={e => updateMaterialByObjectId(obj.id, { baseColor: e.target.value })}
                          className="w-8 h-6 rounded border border-[#414141] bg-transparent cursor-pointer"
                        />
                      </div>
                      <Slider
                        label="Rugosidade"
                        value={mat?.pbr.roughness ?? 0.35}
                        min={0}
                        max={1}
                        step={0.01}
                        onChange={v => updateMaterialByObjectId(obj.id, { roughness: v }, false)}
                      />
                      <Slider
                        label="Metálico"
                        value={mat?.pbr.metalness ?? 0.4}
                        min={0}
                        max={1}
                        step={0.01}
                        onChange={v => updateMaterialByObjectId(obj.id, { metalness: v }, false)}
                      />
                      <div className="flex items-center justify-between">
                        <span className="text-[#BDBDBD]">Emissão</span>
                        <input
                          type="color"
                          value={mat?.pbr.emissive || '#000000'}
                          onChange={e => updateMaterialByObjectId(obj.id, { emissive: e.target.value })}
                          className="w-8 h-6 rounded border border-[#414141] bg-transparent cursor-pointer"
                        />
                      </div>
                      <Slider
                        label="Intensidade Emissão"
                        value={mat?.pbr.emissiveIntensity ?? 0}
                        min={0}
                        max={5}
                        step={0.05}
                        onChange={v => updateMaterialByObjectId(obj.id, { emissiveIntensity: v }, false)}
                      />
                    </div>
                  </SectionHeader>
                )}

                {obj.type === 'MESH' && (
                  <SectionHeader title="Modificadores" icon={<Wrench className="w-3.5 h-3.5 text-[#4169E1]" />}>
                    <div className="flex items-center gap-1.5">
                      <Select
                        value={modDraft}
                        onChange={setModDraft}
                        className="flex-1"
                        options={[
                          { value: 'subdivision', label: 'Subdivision' },
                          { value: 'bevel', label: 'Bevel' },
                          { value: 'mirror', label: 'Mirror' },
                          { value: 'array', label: 'Array' },
                          { value: 'solidify', label: 'Solidify' },
                        ]}
                      />
                      <Button size="xs" variant="primary" onClick={() => addModifierByObjectId(obj.id, modDraft)}>
                        <Plus className="w-3 h-3" /> Add
                      </Button>
                    </div>
                    <div className="space-y-1.5 mt-2">
                      {obj.modifiers.length === 0 ? (
                        <div className="text-[11px] text-[#5E5E5E]">Nenhum modificador ativo.</div>
                      ) : (
                        obj.modifiers.map(mod => (
                          <div
                            key={mod.id}
                            className="p-2 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2">
                              <Toggle
                                checked={mod.enabled}
                                onChange={checked =>
                                  mutateActiveScene(sc => {
                                    const target = sc.objects[obj.id]?.modifiers.find(m => m.id === mod.id);
                                    if (target) target.enabled = checked;
                                  })
                                }
                              />
                              <span className="font-mono text-[11px] capitalize text-[#F2F2F2]">{mod.type}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeModifierByObjectId(obj.id, mod.id)}
                              className="text-[#8A8A8A] hover:text-[#E5484D] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </SectionHeader>
                )}

                {obj.type === 'MESH' && <RiggingSection obj={obj} />}
              </>
            )}
          </>
        )}

        {subTab === 'world' && (
          <div className="space-y-3">
            <SectionHeader title="Ambiente / Mundo" icon={<Globe className="w-3.5 h-3.5 text-[#4169E1]" />}>
              <CinemaRow
                label="HDRI Preset"
                value={scene.world.hdri}
                onChange={hdri =>
                  mutateActiveScene(sc => {
                    sc.world.hdri = hdri;
                  })
                }
                options={[
                  { label: 'Studio', value: 'studio' },
                  { label: 'Noite', value: 'night' },
                  { label: 'Pôr-do-sol', value: 'sunset' },
                  { label: 'Nenhum', value: 'none' },
                ]}
              />
              <div className="flex items-center justify-between">
                <span className="text-[#BDBDBD]">Cor de Fundo</span>
                <input
                  type="color"
                  value={scene.world.color}
                  onChange={e =>
                    mutateActiveScene(sc => {
                      sc.world.color = e.target.value;
                    })
                  }
                  className="w-8 h-6 rounded border border-[#414141] bg-transparent cursor-pointer"
                />
              </div>
              <Slider
                label="Força da Luz Ambiente"
                value={scene.world.strength}
                min={0.1}
                max={3}
                step={0.05}
                onChange={v =>
                  mutateActiveScene(
                    sc => {
                      sc.world.strength = v;
                    },
                    { recordUndo: false }
                  )
                }
              />
            </SectionHeader>

            <SectionHeader title="Configurações de Render" icon={<Camera className="w-3.5 h-3.5 text-[#4169E1]" />}>
              <CinemaRow
                label="Motor"
                value={scene.render.engine}
                onChange={engine =>
                  mutateActiveScene(sc => {
                    sc.render.engine = engine;
                  })
                }
                options={[
                  { label: 'Workbench', value: 'workbench' },
                  { label: 'Eevee', value: 'eevee' },
                  { label: 'Cycles-like', value: 'cycles-like' },
                ]}
              />
              <CinemaRow
                label="Resolução"
                value={`${scene.render.resolution[0]}x${scene.render.resolution[1]}`}
                onChange={val => {
                  const [w, h] = val.split('x').map(Number);
                  mutateActiveScene(sc => {
                    sc.render.resolution = [w, h];
                  });
                }}
                options={[
                  { label: '720p', value: '1280x720' },
                  { label: '1080p', value: '1920x1080' },
                  { label: '4K', value: '3840x2160' },
                ]}
              />
              <Button
                variant="primary"
                className="w-full"
                onClick={() => {
                  const [rw, rh] = scene.render.resolution;
                  const url = captureViewportFn?.({ mode: 'material', width: rw, height: rh });
                  if (!url) return;
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${scene.name.replace(/\s+/g, '_')}.png`;
                  a.click();
                  pushToast('success', 'PNG Renderizado', `${rw}×${rh}`);
                }}
              >
                <Camera className="w-3.5 h-3.5" /> Capturar Render PNG
              </Button>
            </SectionHeader>
          </div>
        )}

        {subTab === 'history' && (
          <div className="space-y-1.5">
            <div className="text-[11px] text-[#8A8A8A] mb-2">
              Clique em uma etapa para restaurar o estado anterior da cena (Ctrl+Z desfaz o turno inteiro do Assistente Motion).
            </div>
            {undoStack.length === 0 ? (
              <div className="text-[#5E5E5E] text-center py-6">Nenhuma operação registrada ainda.</div>
            ) : (
              [...undoStack].reverse().map(entry => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => revertToOperation(entry.id)}
                  className="w-full text-left p-2 rounded-[8px] bg-[#0C0C0D] hover:bg-[#1E1E21] border border-[#414141]/45 flex items-center justify-between cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-[#F2F2F2] truncate">{entry.label}</div>
                    <div className="text-[10px] text-[#8A8A8A] font-mono">
                      {entry.source === 'agent' ? 'Assistente Motion' : 'Manual'} • {entry.timestamp}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
