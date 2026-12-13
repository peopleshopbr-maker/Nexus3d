import React from 'react';
import {
  Layers,
  Grid,
  Image as ImageIcon,
  Video,
  Compass,
  Cpu,
  FileCode,
  Play,
  Box,
} from 'lucide-react';
import { useProjectStore, getActiveScene } from '../../store/projectStore';
import { Card, Button } from '../../components/ui';

export const PaintSpaceStub: React.FC = () => {
  const scene = getActiveScene(useProjectStore(s => s.project));
  const selectedId = useProjectStore(s => s.selectedId);
  const obj = selectedId ? scene.objects[selectedId] : undefined;
  const mat = obj?.materialId ? scene.materials[obj.materialId] : undefined;

  return (
    <div className="flex-1 bg-[#121212] p-5 flex gap-5 overflow-hidden">
      <Card className="w-80 p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#4169E1]" /> Camadas de Pintura PBR
          </h3>
          <span className="px-2 py-0.5 rounded-full bg-[#E0A93B]/20 text-[#E0A93B] text-[10px] font-mono">
            Em breve (Fase 2)
          </span>
        </div>
        <div className="space-y-1.5 flex-1 overflow-y-auto">
          {(mat?.layerStack || [
            { id: 'd1', name: 'Base Albedo', blendMode: 'normal', opacity: 1, visible: true, color: mat?.pbr.baseColor || '#4169E1' },
          ]).map(layer => (
            <div
              key={layer.id}
              className="p-2.5 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 flex items-center justify-between text-xs"
            >
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: layer.color }} />
                <span>{layer.name}</span>
              </div>
              <span className="font-mono text-[10px] text-[#8A8A8A]">{layer.blendMode}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card sunken className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2">
        <Layers className="w-10 h-10 text-[#4169E1]/50" />
        <h2 className="text-sm font-semibold">Pintura de Texturas em Camadas</h2>
        <p className="text-xs text-[#8A8A8A] max-w-md">
          Estrutura de pilha de camadas por material pronta no estado do projeto. Pintura direta UV→Canvas e Bake 1K–4K entram na Fase 2.
        </p>
      </Card>
    </div>
  );
};

export const UvSpaceStub: React.FC = () => (
  <div className="flex-1 bg-[#121212] p-6 flex items-center justify-center">
    <Card className="p-6 max-w-md text-center space-y-2">
      <Grid className="w-9 h-9 text-[#4169E1] mx-auto" />
      <div className="text-[10px] font-mono text-[#E0A93B]">Em breve (Fase 5)</div>
      <h2 className="text-sm font-semibold">Editor de UV & Texel Density</h2>
      <p className="text-xs text-[#8A8A8A]">
        Viewport 2D de ilhas UV, empacotamento automático, checker de distorção e equalização de densidade texel.
      </p>
    </Card>
  </div>
);

export const MoodboardSpaceStub: React.FC = () => (
  <div className="flex-1 bg-[#121212] relative flex items-center justify-center p-6 overflow-hidden">
    <div className="absolute inset-0 bg-[radial-gradient(#242428_1px,transparent_1px)] [background-size:22px_22px] opacity-60" />
    <Card className="relative p-6 max-w-md text-center space-y-2">
      <ImageIcon className="w-9 h-9 text-[#4169E1] mx-auto" />
      <div className="text-[10px] font-mono text-[#E0A93B]">Em breve (Fase 4)</div>
      <h2 className="text-sm font-semibold">Moodboard Infinito & Grafo de Nós</h2>
      <p className="text-xs text-[#8A8A8A]">
        Canvas infinito com nós de imagem, vídeo, geração 3D e cadeias Texto → Imagem → 3D integradas à cena.
      </p>
    </Card>
  </div>
);

export const CameraSpaceStub: React.FC = () => (
  <div className="flex-1 bg-[#121212] flex flex-col">
    <div className="flex-1 flex items-center justify-center p-6">
      <Card className="p-6 max-w-md text-center space-y-2">
        <Video className="w-9 h-9 text-[#4169E1] mx-auto" />
        <div className="text-[10px] font-mono text-[#E0A93B]">Em breve (Fase 6)</div>
        <h2 className="text-sm font-semibold">Câmera / Director Mode</h2>
        <p className="text-xs text-[#8A8A8A]">
          Planos com focais em mm (14/24/35/50/85/135), beat strip esparso, speed slider e exportação WebM.
        </p>
      </Card>
    </div>
    <div className="h-12 px-4 bg-[#161617] border-t border-[#414141]/45 flex items-center justify-between text-xs">
      <div className="flex items-center gap-2">
        <Button size="xs" variant="secondary" disabled><Play className="w-3 h-3" /> Play</Button>
        <span className="font-mono text-[#8A8A8A]">Shot 01 • 50mm • 24 FPS</span>
      </div>
      <span className="font-mono text-[11px] text-[#5E5E5E]">Timeline pronta na Fase 6</span>
    </div>
  </div>
);

export const AssetsSpaceStub: React.FC = () => {
  const assets = useProjectStore(s => s.project.assets);
  return (
    <div className="flex-1 bg-[#121212] p-6 overflow-y-auto">
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#4169E1]" /> Biblioteca de Assets & Busca Neural
          </h2>
          <span className="px-2 py-0.5 rounded-full bg-[#E0A93B]/20 text-[#E0A93B] text-[10px] font-mono">
            Em breve (Fase 7)
          </span>
        </div>
        <div className="grid grid-cols-3 gap-4">
          {(assets.length > 0
            ? assets
            : [
                { id: 'a1', name: 'Studio_HDRI', kind: 'hdri', tags: ['iluminação'] },
                { id: 'a2', name: 'Mixar_Crate_Base', kind: 'glb', tags: ['prop'] },
                { id: 'a3', name: 'Emerald_Metal', kind: 'material', tags: ['pbr'] },
              ]
          ).map(a => (
            <Card key={a.id} className="p-3 space-y-2">
              <div className="h-24 rounded-[8px] bg-[#0C0C0D] flex items-center justify-center">
                <Box className="w-7 h-7 text-[#4169E1]/50" />
              </div>
              <div className="text-xs font-medium">{a.name}</div>
              <div className="text-[10px] font-mono text-[#8A8A8A] uppercase">{a.kind}</div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};

export const TextureSetsSpaceStub: React.FC = () => {
  const scene = getActiveScene(useProjectStore(s => s.project));
  const mats = Object.values(scene.materials);
  return (
    <div className="flex-1 bg-[#121212] p-6 overflow-y-auto">
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#4169E1]" /> Texture Sets da Cena ({mats.length})
          </h2>
          <span className="px-2 py-0.5 rounded-full bg-[#E0A93B]/20 text-[#E0A93B] text-[10px] font-mono">
            Em breve (Fase 2)
          </span>
        </div>
        <div className="grid grid-cols-3 gap-4">
          {mats.map(m => (
            <Card key={m.id} className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium">{m.name}</span>
                <span className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: m.pbr.baseColor }} />
              </div>
              <div className="text-[10px] font-mono text-[#8A8A8A]">
                Roughness {m.pbr.roughness.toFixed(2)} • Metal {m.pbr.metalness.toFixed(2)}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};

export const CodebaseSpace: React.FC = () => (
  <div className="flex-1 bg-[#121212] p-6 overflow-y-auto">
    <div className="max-w-4xl mx-auto space-y-4">
      <h1 className="text-base font-semibold flex items-center gap-2">
        <FileCode className="w-4 h-4 text-[#4169E1]" /> Motion Studio • Blender 5.3 Overlay & Build
      </h1>
      <Card className="p-4 space-y-2 text-xs">
        <p className="text-[#BDBDBD]">
          Os scripts nativos para Blender 5.3+ (CUDA/OptiX RTX 3050) e o instalador automático para Windows estão preservados no repositório.
        </p>
        <pre className="p-3 rounded-[8px] bg-[#0C0C0D] font-mono text-[11px] text-[#4169E1] border border-[#414141]/45">
          python instalar_nexus3d.py
        </pre>
      </Card>
    </div>
  </div>
);
