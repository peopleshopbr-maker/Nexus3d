import React from 'react';
import { Cpu, ArrowRight, Sparkles } from 'lucide-react';
import { useProjectStore, getActiveScene } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import { Card, Button, Slider } from '../../components/ui';

const PBR_PRESETS: Array<{
  label: string;
  baseColor: string;
  roughness: number;
  metalness: number;
  emissive: string;
  emissiveIntensity: number;
  opacity: number;
}> = [
  { label: 'Metal Gasto', baseColor: '#7A828C', roughness: 0.42, metalness: 0.92, emissive: '#000000', emissiveIntensity: 0, opacity: 1 },
  { label: 'Madeira', baseColor: '#7C4F2B', roughness: 0.68, metalness: 0.0, emissive: '#000000', emissiveIntensity: 0, opacity: 1 },
  { label: 'Plástico', baseColor: '#4169E1', roughness: 0.25, metalness: 0.05, emissive: '#000000', emissiveIntensity: 0, opacity: 1 },
  { label: 'Pele', baseColor: '#D99E82', roughness: 0.56, metalness: 0.0, emissive: '#000000', emissiveIntensity: 0, opacity: 1 },
  { label: 'Vidro', baseColor: '#CBE7FF', roughness: 0.06, metalness: 0.1, emissive: '#000000', emissiveIntensity: 0, opacity: 0.35 },
];

export const TextureSetsSpace: React.FC = () => {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const selectedId = useProjectStore(s => s.selectedId);
  const selectObject = useProjectStore(s => s.selectObject);
  const updateMaterialByObjectId = useProjectStore(s => s.updateMaterialByObjectId);
  const pushToast = useProjectStore(s => s.pushToast);
  const updateLayout = useSettingsStore(s => s.updateLayout);

  const materials = Object.values(scene.materials);
  const selectedObj = selectedId ? scene.objects[selectedId] : undefined;

  return (
    <div className="flex-1 bg-[#121212] p-5 overflow-y-auto min-w-0">
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2 text-[#F2F2F2]">
              <Cpu className="w-4 h-4 text-[#4169E1]" /> Conjuntos de Textura & Shading PBR ({materials.length})
            </h2>
            <p className="text-xs text-[#8A8A8A]">
              Material Slots e nós Principled BSDF (Base Color, Metallic, Roughness, Emission, Alpha) compatíveis com Blender 5.3+.
            </p>
          </div>
          {selectedObj?.type === 'MESH' && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] font-mono text-[#8A8A8A] mr-1">
                Presets ({selectedObj.name}):
              </span>
              {PBR_PRESETS.map(p => (
                <Button
                  key={p.label}
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    updateMaterialByObjectId(selectedObj.id, {
                      baseColor: p.baseColor,
                      roughness: p.roughness,
                      metalness: p.metalness,
                      emissive: p.emissive,
                      emissiveIntensity: p.emissiveIntensity,
                      opacity: p.opacity,
                    });
                    pushToast('success', `Preset ${p.label}`, `Principled BSDF atualizado em ${selectedObj.name}.`);
                  }}
                >
                  <Sparkles className="w-3 h-3 text-[#4169E1]" /> {p.label}
                </Button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {materials.map(mat => {
            const linkedObj = Object.values(scene.objects).find(o => o.materialId === mat.id);
            const isLinkedSelected = Boolean(linkedObj && linkedObj.id === selectedId);
            const res = mat.textureResolution || 1024;
            const layersCount = mat.layerStack?.length || 1;
            return (
              <Card
                key={mat.id}
                className={`p-4 space-y-3 transition-colors ${
                  isLinkedSelected ? 'ring-1 ring-[#4169E1] bg-[#161617]' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (linkedObj) selectObject(linkedObj.id);
                  }}
                  className="w-full h-24 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 overflow-hidden flex items-center justify-center cursor-pointer hover:border-[#4169E1]/60"
                  title={linkedObj ? `Selecionar ${linkedObj.name} no Viewport 3D` : mat.name}
                >
                  {mat.pbr.bakedAlbedoDataUrl ? (
                    <img
                      src={mat.pbr.bakedAlbedoDataUrl}
                      alt={mat.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-14 h-14 rounded-full border border-white/20 shadow-inner"
                      style={{ backgroundColor: mat.pbr.baseColor, opacity: mat.pbr.opacity ?? 1 }}
                    />
                  )}
                </button>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F2F2F2] truncate">{mat.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {linkedObj && (
                        <span className="px-1.5 py-0.5 rounded bg-[#4169E1]/20 text-[10px] text-[#93C5FD]">
                          {linkedObj.name}
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-[#0C0C0D] font-mono text-[10px] text-[#4169E1]">
                        {res}px
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] text-[#8A8A8A] font-mono">
                    {layersCount} camada(s) • Rough {mat.pbr.roughness.toFixed(2)} • Metal {mat.pbr.metalness.toFixed(2)}
                  </div>

                  {linkedObj && (
                    <div className="space-y-1.5 pt-1.5 border-t border-[#414141]/30">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#BDBDBD]">
                        <span>Base Color</span>
                        <input
                          type="color"
                          value={mat.pbr.baseColor}
                          onChange={e => updateMaterialByObjectId(linkedObj.id, { baseColor: e.target.value }, false)}
                          className="w-8 h-5 rounded bg-transparent cursor-pointer"
                        />
                      </div>
                      <Slider
                        label="Metallic"
                        value={mat.pbr.metalness}
                        min={0}
                        max={1}
                        step={0.02}
                        onChange={metalness => updateMaterialByObjectId(linkedObj.id, { metalness }, false)}
                      />
                      <Slider
                        label="Roughness"
                        value={mat.pbr.roughness}
                        min={0}
                        max={1}
                        step={0.02}
                        onChange={roughness => updateMaterialByObjectId(linkedObj.id, { roughness }, false)}
                      />
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#BDBDBD]">
                        <span>Emission</span>
                        <input
                          type="color"
                          value={mat.pbr.emissive || '#000000'}
                          onChange={e => updateMaterialByObjectId(linkedObj.id, { emissive: e.target.value }, false)}
                          className="w-8 h-5 rounded bg-transparent cursor-pointer"
                        />
                      </div>
                      <Slider
                        label="Emission Strength"
                        value={mat.pbr.emissiveIntensity ?? 0}
                        min={0}
                        max={5}
                        step={0.1}
                        onChange={emissiveIntensity =>
                          updateMaterialByObjectId(linkedObj.id, { emissiveIntensity }, false)
                        }
                      />
                      <Slider
                        label="Alpha / Opacity"
                        value={mat.pbr.opacity ?? 1}
                        min={0.05}
                        max={1}
                        step={0.05}
                        onChange={opacity => updateMaterialByObjectId(linkedObj.id, { opacity }, false)}
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1 pt-1">
                    <span className="px-1.5 py-0.5 rounded bg-[#0C0C0D] text-[10px] text-[#BDBDBD]">Albedo</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#0C0C0D] text-[10px] text-[#BDBDBD]">Roughness</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#0C0C0D] text-[10px] text-[#BDBDBD]">Metalness</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#0C0C0D] text-[10px] text-[#BDBDBD]">Emission</span>
                    {mat.pbr.bakedNormalDataUrl && (
                      <span className="px-1.5 py-0.5 rounded bg-[#4169E1]/20 text-[10px] text-[#4169E1]">Normal</span>
                    )}
                  </div>
                </div>

                <Button
                  size="xs"
                  variant="secondary"
                  className="w-full"
                  onClick={() => {
                    if (linkedObj) selectObject(linkedObj.id);
                    updateLayout({ activeSpace: 'pintura' });
                  }}
                >
                  <span>Abrir na Pintura PBR</span>
                  <ArrowRight className="w-3 h-3" />
                </Button>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
};
