import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  Grid,
  FlipHorizontal,
  FlipVertical,
  RotateCw,
  Maximize,
  Sparkles,
  Plus,
  AlignLeft,
} from 'lucide-react';
import { useProjectStore, getActiveScene } from '../../store/projectStore';
import { buildBufferGeometryFromSpec } from '../../lib/threeMeshBuilder';
import {
  detectUvIslands,
  unwrapGeometry,
  packUvIslands,
  computeTexelDensity,
  equalizeTexelDensity,
  sculptUv,
  transformUvIsland,
  getTriangleList,
  type UnwrapMethod,
} from './uvAlgorithms';
import { Button, Slider, Toggle, Card, SectionHeader } from '../../components/ui';

type UvToolMode = 'select' | 'relax' | 'pinch';
type UvSelGranularity = 'vertex' | 'edge' | 'face' | 'island';

export const UvSpace: React.FC = () => {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const selectedId = useProjectStore(s => s.selectedId);
  const mutateActiveScene = useProjectStore(s => s.mutateActiveScene);
  const pushToast = useProjectStore(s => s.pushToast);

  const meshObjects = Object.values(scene.objects).filter(o => o.type === 'MESH');
  const targetObj = (selectedId && scene.objects[selectedId]?.type === 'MESH' ? scene.objects[selectedId] : meshObjects[0]) || null;
  const targetMat = targetObj?.materialId ? scene.materials[targetObj.materialId] : undefined;

  const [toolMode, setToolMode] = useState<UvToolMode>('select');
  const [selGranularity, setSelGranularity] = useState<UvSelGranularity>('island');
  const [selectedIslandId, setSelectedIslandId] = useState<number>(0);
  const [showChecker, setShowChecker] = useState(true);
  const [showStretch, setShowStretch] = useState(false);
  const [packMargin, setPackMargin] = useState(0.02);
  const [allowRotate, setAllowRotate] = useState(true);
  const [brushRadius, setBrushRadius] = useState(0.12);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isBrushingRef = useRef(false);

  const meshData = useMemo(() => {
    if (!targetObj) return null;
    const geo = buildBufferGeometryFromSpec(targetObj);
    const posAttr = geo.getAttribute('position');
    const uvAttr = geo.getAttribute('uv');
    const idxAttr = geo.getIndex();
    const positions = posAttr ? Array.from(posAttr.array as Float32Array) : [];
    const uvs = targetObj.geometry?.uvs?.length
      ? [...targetObj.geometry.uvs]
      : uvAttr
      ? Array.from(uvAttr.array as Float32Array)
      : new Array((positions.length / 3) * 2).fill(0);
    const indices = idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : undefined;
    geo.dispose();
    const islands = detectUvIslands(positions, uvs, indices);
    const texelDensity = computeTexelDensity(positions, uvs, indices, targetMat?.textureResolution || 1024);

    // Compute per-face UV Stretch (0 = ideal, 1 = severe stretch)
    const triList = getTriangleList(Math.floor(positions.length / 3), indices);
    const faceCount = Math.floor(triList.length / 3);
    let total3d = 0;
    let totalUv = 0;
    const faceAreas3d: number[] = [];
    const faceAreasUv: number[] = [];
    for (let f = 0; f < faceCount; f++) {
      const a = triList[f * 3], b = triList[f * 3 + 1], c = triList[f * 3 + 2];
      const ax = positions[a * 3] || 0, ay = positions[a * 3 + 1] || 0, az = positions[a * 3 + 2] || 0;
      const bx = positions[b * 3] || 0, by = positions[b * 3 + 1] || 0, bz = positions[b * 3 + 2] || 0;
      const cx = positions[c * 3] || 0, cy = positions[c * 3 + 1] || 0, cz = positions[c * 3 + 2] || 0;
      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const acx = cx - ax, acy = cy - ay, acz = cz - az;
      const a3d = 0.5 * Math.hypot(aby * acz - abz * acy, abz * acx - abx * acz, abx * acy - aby * acx);
      const au = uvs[a * 2] ?? 0, av = uvs[a * 2 + 1] ?? 0;
      const bu = uvs[b * 2] ?? 0, bv = uvs[b * 2 + 1] ?? 0;
      const cu = uvs[c * 2] ?? 0, cv = uvs[c * 2 + 1] ?? 0;
      const auv = 0.5 * Math.abs((bu - au) * (cv - av) - (cu - au) * (bv - av));
      faceAreas3d.push(a3d);
      faceAreasUv.push(auv);
      total3d += a3d;
      totalUv += auv;
    }
    const faceStretch = faceAreas3d.map((a3d, f) => {
      if (total3d <= 1e-8 || totalUv <= 1e-8 || a3d <= 1e-8) return 0;
      const ratio = (faceAreasUv[f] / totalUv) / (a3d / total3d);
      return Math.min(1, Math.abs(Math.log2(Math.max(0.05, ratio))) / 2.2);
    });
    const avgStretchPct =
      faceStretch.length > 0
        ? Math.round((faceStretch.reduce((acc, v) => acc + v, 0) / faceStretch.length) * 100)
        : 0;

    return { positions, uvs, indices, islands, texelDensity, faceStretch, avgStretchPct };
  }, [targetObj, targetMat?.textureResolution]);

  const commitUvs = (nextUvs: number[], label: string) => {
    if (!targetObj || !meshData) return;
    mutateActiveScene(
      sc => {
        const obj = sc.objects[targetObj.id];
        if (!obj) return false;
        obj.geometry = {
          ...(obj.geometry || { kind: 'custom' }),
          kind: obj.geometry?.kind || 'custom',
          customPositions: obj.geometry?.customPositions || meshData.positions,
          indices: obj.geometry?.indices || meshData.indices,
          uvs: nextUvs,
        };
      },
      { label }
    );
  };

  // Render 2D UV Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !meshData) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0C0C0D';
    ctx.fillRect(0, 0, w, h);

    const pad = 48;
    const size = Math.min(w, h) - pad * 2;
    const originX = (w - size) * 0.5 + pan.x;
    const originY = (h - size) * 0.5 + pan.y;
    const s = size * zoom;

    const toPx = (u: number, v: number) => [originX + u * s, originY + (1 - v) * s] as const;

    // 0..1 Tile background + Distortion Checker
    if (showChecker) {
      const cells = 16;
      const cellS = s / cells;
      for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#1b1b1e' : '#252529';
          ctx.fillRect(originX + c * cellS, originY + r * cellS, cellS, cellS);
        }
      }
    }

    // Tile Border
    ctx.strokeStyle = '#4169E1';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(originX, originY, s, s);

    // Draw Triangles per Island (or Stretch heat-map)
    const tri = getTriangleList(Math.floor(meshData.positions.length / 3), meshData.indices);
    meshData.islands.forEach(isl => {
      const isSel = isl.id === selectedIslandId;
      ctx.strokeStyle = isSel ? '#4169E1' : '#73737a';
      ctx.lineWidth = isSel ? 1.3 : 0.85;

      for (const f of isl.faceIndices) {
        if (showStretch) {
          const st = meshData.faceStretch[f] ?? 0;
          if (st < 0.25) ctx.fillStyle = 'rgba(59, 130, 246, 0.35)';
          else if (st < 0.55) ctx.fillStyle = 'rgba(48, 164, 108, 0.42)';
          else if (st < 0.8) ctx.fillStyle = 'rgba(224, 169, 59, 0.48)';
          else ctx.fillStyle = 'rgba(229, 72, 77, 0.56)';
        } else {
          ctx.fillStyle = isSel ? 'rgba(65, 105, 225, 0.22)' : 'rgba(138, 138, 138, 0.08)';
        }
        const a = tri[f * 3], b = tri[f * 3 + 1], c = tri[f * 3 + 2];
        const [ax, ay] = toPx(meshData.uvs[a * 2] ?? 0, meshData.uvs[a * 2 + 1] ?? 0);
        const [bx, by] = toPx(meshData.uvs[b * 2] ?? 0, meshData.uvs[b * 2 + 1] ?? 0);
        const [cx, cy] = toPx(meshData.uvs[c * 2] ?? 0, meshData.uvs[c * 2 + 1] ?? 0);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.lineTo(cx, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    });

    // Vertices when vertex mode active
    if (selGranularity === 'vertex') {
      ctx.fillStyle = '#F2F2F2';
      for (let i = 0; i < meshData.uvs.length; i += 2) {
        const [vx, vy] = toPx(meshData.uvs[i], meshData.uvs[i + 1]);
        ctx.fillRect(vx - 1.5, vy - 1.5, 3, 3);
      }
    }
  }, [meshData, selectedIslandId, showChecker, showStretch, zoom, pan, selGranularity]);

  if (!targetObj || !meshData) {
    return (
      <div className="flex-1 bg-[#121212] flex items-center justify-center text-xs text-[#8A8A8A]">
        Selecione uma malha na aba Cena para editar UVs e Texel Density.
      </div>
    );
  }

  const pointerToUv = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const size = (Math.min(canvas.width, canvas.height) - 96) * zoom;
    const originX = (canvas.width - (Math.min(canvas.width, canvas.height) - 96)) * 0.5 + pan.x;
    const originY = (canvas.height - (Math.min(canvas.width, canvas.height) - 96)) * 0.5 + pan.y;
    return { u: (px - originX) / size, v: 1 - (py - originY) / size };
  };

  const applyUnwrap = (method: UnwrapMethod) => {
    const next = unwrapGeometry(meshData.positions, meshData.indices, method);
    commitUvs(next, `UV Unwrap (${method})`);
    pushToast('success', 'Unwrap aplicado', `Projeção ${method} gerada para ${targetObj.name}.`);
  };

  const selectedIsland = meshData.islands[selectedIslandId] || meshData.islands[0];

  return (
    <div className="flex-1 flex bg-[#121212] overflow-hidden min-h-0 text-xs">
      {/* Left UV Controls */}
      <aside className="w-72 shrink-0 bg-[#161617] border-r border-[#414141]/45 p-3 flex flex-col gap-3 overflow-y-auto">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[#F2F2F2] flex items-center gap-1.5">
            <Grid className="w-3.5 h-3.5 text-[#4169E1]" /> {targetObj.name}
          </span>
          <span className="font-mono text-[10px] text-[#4169E1]">{meshData.texelDensity} px/m</span>
        </div>

        <SectionHeader title="Unwrap & Projeções">
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ['box', 'Caixa (Box)'],
                ['angle', 'Ângulo (Smart)'],
                ['planar', 'Planar'],
                ['cylindrical', 'Cilíndrica'],
                ['spherical', 'Esférica'],
              ] as [UnwrapMethod, string][]
            ).map(([m, label]) => (
              <Button key={m} size="xs" variant="secondary" onClick={() => applyUnwrap(m)}>
                {label}
              </Button>
            ))}
          </div>
        </SectionHeader>

        <SectionHeader title="Pack & Texel Density">
          <Slider label="Margem" value={packMargin} min={0.005} max={0.08} step={0.005} onChange={setPackMargin} />
          <Toggle checked={allowRotate} onChange={setAllowRotate} label="Permitir Rotação 90°" />
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              size="xs"
              variant="primary"
              onClick={() => {
                const packed = packUvIslands(meshData.positions, meshData.uvs, meshData.indices, packMargin, allowRotate);
                commitUvs(packed, 'Empacotar Ilhas UV');
              }}
            >
              <Maximize className="w-3 h-3" /> Pack Ilhas
            </Button>
            <Button
              size="xs"
              variant="secondary"
              onClick={() => {
                const eq = equalizeTexelDensity(
                  meshData.positions,
                  meshData.uvs,
                  meshData.indices,
                  targetMat?.textureResolution || 1024
                );
                commitUvs(eq, 'Equalizar Texel Density');
              }}
            >
              <Sparkles className="w-3 h-3 text-[#4169E1]" /> Equalizar TD
            </Button>
          </div>
        </SectionHeader>

        <SectionHeader title={`Transformar Ilha (${meshData.islands.length})`}>
          {selectedIsland && (
            <div className="grid grid-cols-2 gap-1.5">
              <Button size="xs" variant="secondary" onClick={() => commitUvs(transformUvIsland(meshData.uvs, selectedIsland, 'flipU'), 'Flip U')}>
                <FlipHorizontal className="w-3 h-3" /> Espelhar U
              </Button>
              <Button size="xs" variant="secondary" onClick={() => commitUvs(transformUvIsland(meshData.uvs, selectedIsland, 'flipV'), 'Flip V')}>
                <FlipVertical className="w-3 h-3" /> Espelhar V
              </Button>
              <Button size="xs" variant="secondary" onClick={() => commitUvs(transformUvIsland(meshData.uvs, selectedIsland, 'rot90'), 'Rotacionar 90°')}>
                <RotateCw className="w-3 h-3" /> Girar 90°
              </Button>
              <Button size="xs" variant="secondary" onClick={() => commitUvs(transformUvIsland(meshData.uvs, selectedIsland, 'straighten'), 'Straighten UV')}>
                <AlignLeft className="w-3 h-3" /> Endireitar
              </Button>
            </div>
          )}
        </SectionHeader>

        <SectionHeader title="Pincel UV Sculpt">
          <div className="grid grid-cols-3 gap-1">
            {(['select', 'relax', 'pinch'] as UvToolMode[]).map(m => (
              <Button
                key={m}
                size="xs"
                variant={toolMode === m ? 'primary' : 'secondary'}
                onClick={() => setToolMode(m)}
              >
                {m === 'select' ? 'Selecionar' : m === 'relax' ? 'Relaxar' : 'Pinch'}
              </Button>
            ))}
          </div>
          <Slider label="Raio do Pincel UV" value={brushRadius} min={0.04} max={0.35} step={0.02} onChange={setBrushRadius} />
        </SectionHeader>

        <SectionHeader title="UV Sets" defaultOpen={false}>
          <div className="space-y-1">
            {(targetObj.uvSets || ['UVMap']).map(u => (
              <div
                key={u}
                className={`px-2 py-1 rounded text-[11px] font-mono ${
                  (targetObj.activeUvSet || 'UVMap') === u ? 'bg-[#4169E1]/25 text-[#4169E1]' : 'bg-[#0C0C0D] text-[#8A8A8A]'
                }`}
              >
                {u}
              </div>
            ))}
            <Button
              size="xs"
              variant="secondary"
              className="w-full"
              onClick={() =>
                mutateActiveScene(sc => {
                  const o = sc.objects[targetObj.id];
                  if (!o) return false;
                  const nextName = `UVMap_${o.uvSets.length + 1}`;
                  o.uvSets = [...o.uvSets, nextName];
                  o.activeUvSet = nextName;
                })
              }
            >
              <Plus className="w-3 h-3" /> Novo UV Set
            </Button>
          </div>
        </SectionHeader>
      </aside>

      {/* 2D UV Canvas */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-9 px-3 bg-[#161617] border-b border-[#414141]/45 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {(['island', 'face', 'edge', 'vertex'] as UvSelGranularity[]).map(g => (
              <button
                key={g}
                type="button"
                onClick={() => setSelGranularity(g)}
                className={`px-2 py-0.5 rounded-[5px] text-[11px] capitalize cursor-pointer ${
                  selGranularity === g ? 'bg-[#4169E1] text-white' : 'text-[#8A8A8A] hover:text-white'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-[10px] text-[#8A8A8A]">
              Stretch: <span className={meshData.avgStretchPct > 35 ? 'text-[#E0A93B]' : 'text-[#30A46C]'}>{meshData.avgStretchPct}%</span>
            </span>
            <Toggle checked={showStretch} onChange={setShowStretch} label="UV Stretch" />
            <Toggle checked={showChecker} onChange={setShowChecker} label="Checker" />
            <Button size="xs" variant="ghost" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>
              Reset Zoom
            </Button>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center bg-[#0C0C0D] overflow-hidden relative">
          <canvas
            ref={canvasRef}
            width={760}
            height={580}
            className="max-w-full max-h-full cursor-crosshair"
            onWheel={e => {
              e.preventDefault();
              setZoom(z => Math.min(3, Math.max(0.4, z * (e.deltaY < 0 ? 1.1 : 0.9))));
            }}
            onPointerDown={e => {
              const { u, v } = pointerToUv(e);
              if (toolMode === 'select') {
                const hit = meshData.islands.find(
                  isl => u >= isl.bounds.minU && u <= isl.bounds.maxU && v >= isl.bounds.minV && v <= isl.bounds.maxV
                );
                if (hit) setSelectedIslandId(hit.id);
              } else {
                isBrushingRef.current = true;
                const next = sculptUv(meshData.uvs, u, v, brushRadius, toolMode);
                commitUvs(next, `UV Sculpt (${toolMode})`);
              }
            }}
            onPointerMove={e => {
              if (!isBrushingRef.current || toolMode === 'select') return;
              const { u, v } = pointerToUv(e);
              const next = sculptUv(meshData.uvs, u, v, brushRadius, toolMode);
              commitUvs(next, `UV Sculpt (${toolMode})`);
            }}
            onPointerUp={() => {
              isBrushingRef.current = false;
            }}
          />

          <Card className="absolute bottom-3 left-3 px-2.5 py-1.5 text-[10px] font-mono text-[#BDBDBD]">
            Ilhas: {meshData.islands.length} • Vértices: {Math.floor(meshData.positions.length / 3)} • TD: {meshData.texelDensity} px/m
          </Card>
        </div>
      </div>
    </div>
  );
};
