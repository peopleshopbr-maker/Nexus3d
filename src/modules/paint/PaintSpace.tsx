import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  Brush,
  Eraser,
  PaintBucket,
  Pipette,
  Layers,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Sparkles,
  Download,
  Package,
  BookmarkPlus,
  Stamp,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { useProjectStore, getActiveScene, makeUuid } from '../../store/projectStore';
import type { PaintBlendMode, PaintLayer, ProceduralPattern } from '../../store/types';
import { buildBufferGeometryFromSpec } from '../../lib/threeMeshBuilder';
import { workerAuthHeaders } from '../../lib/workerAuth';
import { unwrapGeometry, packUvIslands } from '../uv-editor/uvAlgorithms';
import {
  bakeMaterialStack,
  createZipBlob,
  dataUrlToUint8Array,
  type BakedMaps,
} from './proceduralTextures';
import { Button, IconButton, Slider, Select, Toggle, Card, CinemaRow, SectionHeader } from '../../components/ui';

type BrushTool = 'brush' | 'eraser' | 'bucket' | 'eyedropper' | 'decal';

export const PaintSpace: React.FC = () => {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const selectedId = useProjectStore(s => s.selectedId);
  const mutateActiveScene = useProjectStore(s => s.mutateActiveScene);
  const addPaintLayer = useProjectStore(s => s.addPaintLayer);
  const updatePaintLayer = useProjectStore(s => s.updatePaintLayer);
  const removePaintLayer = useProjectStore(s => s.removePaintLayer);
  const saveProceduralPreset = useProjectStore(s => s.saveProceduralPreset);
  const pushToast = useProjectStore(s => s.pushToast);

  const meshObjects = Object.values(scene.objects).filter(o => o.type === 'MESH');
  const targetObj = (selectedId && scene.objects[selectedId]?.type === 'MESH' ? scene.objects[selectedId] : meshObjects[0]) || null;
  const targetMat = targetObj?.materialId ? scene.materials[targetObj.materialId] : undefined;

  // Brush state
  const [tool, setTool] = useState<BrushTool>('brush');
  const [brushColor, setBrushColor] = useState('#4169E1');
  const [brushSize, setBrushSize] = useState(28);
  const [brushHardness, setBrushHardness] = useState(0.75);
  const [brushOpacity, setBrushOpacity] = useState(0.95);
  const [brushFlow, setBrushFlow] = useState(0.85);
  const [stabilizer, setStabilizer] = useState(0.35);
  const [symmetryX, setSymmetryX] = useState(false);
  const [paintMaskMode, setPaintMaskMode] = useState(false);

  // Layer & Bake UI state
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const [bakeRes, setBakeRes] = useState<1024 | 2048 | 4096>(1024);
  const [isBaking, setIsBaking] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [lastBaked, setLastBaked] = useState<BakedMaps | null>(null);

  // Three.js & Canvas painting refs
  const mountRef = useRef<HTMLDivElement>(null);
  const paintCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasTexRef = useRef<THREE.CanvasTexture | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);
  const isPaintingRef = useRef(false);
  const lastUvRef = useRef<{ x: number; y: number } | null>(null);

  const toolRef = useRef(tool);
  toolRef.current = tool;
  const brushColorRef = useRef(brushColor);
  brushColorRef.current = brushColor;
  const brushSizeRef = useRef(brushSize);
  brushSizeRef.current = brushSize;
  const brushHardnessRef = useRef(brushHardness);
  brushHardnessRef.current = brushHardness;
  const brushOpacityRef = useRef(brushOpacity);
  brushOpacityRef.current = brushOpacity;
  const brushFlowRef = useRef(brushFlow);
  brushFlowRef.current = brushFlow;
  const stabilizerRef = useRef(stabilizer);
  stabilizerRef.current = stabilizer;
  const symmetryRef = useRef(symmetryX);
  symmetryRef.current = symmetryX;
  const paintMaskRef = useRef(paintMaskMode);
  paintMaskRef.current = paintMaskMode;

  const layers = targetMat?.layerStack || [];
  const activeLayer = layers.find(l => l.id === activeLayerId) || layers[layers.length - 1] || null;
  const activeLayerRef = useRef(activeLayer);
  activeLayerRef.current = activeLayer;
  const targetMatRef = useRef(targetMat);
  targetMatRef.current = targetMat;

  // Rebuild live composite texture onto the 3D paint canvas whenever layer stack updates
  const refreshCompositePreview = useCallback(async () => {
    if (!targetMat) return;
    const maps = await bakeMaterialStack(targetMat, 512);
    const canvas = paintCanvasRef.current;
    if (!canvas) return;
    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      if (canvasTexRef.current) canvasTexRef.current.needsUpdate = true;
    };
    img.src = maps.albedo;
  }, [targetMat]);

  useEffect(() => {
    refreshCompositePreview();
  }, [refreshCompositePreview]);

  // Setup Three.js Paint Viewport
  useEffect(() => {
    const container = mountRef.current;
    if (!container || !targetObj) return;

    const threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color('#0C0C0D');

    const w = container.clientWidth || 700;
    const h = container.clientHeight || 500;
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.set(2.8, 2.2, 3.2);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = new RoomEnvironment();
    const envRt = pmrem.fromScene(env, 0.04);
    threeScene.environment = envRt.texture;
    env.dispose();
    pmrem.dispose();

    threeScene.add(new THREE.HemisphereLight(0xffffff, 0x222225, 0.8));
    const dir = new THREE.DirectionalLight(0xffffff, 1.2);
    dir.position.set(4, 6, 4);
    threeScene.add(dir);

    const grid = new THREE.GridHelper(8, 16, 0x4169e1, 0x222226);
    grid.position.y = -0.8;
    threeScene.add(grid);

    const paintCanvas = document.createElement('canvas');
    paintCanvas.width = 512;
    paintCanvas.height = 512;
    const pCtx = paintCanvas.getContext('2d')!;
    pCtx.fillStyle = targetMat?.pbr.baseColor || '#4169E1';
    pCtx.fillRect(0, 0, 512, 512);
    paintCanvasRef.current = paintCanvas;

    const tex = new THREE.CanvasTexture(paintCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    canvasTexRef.current = tex;

    const geo = buildBufferGeometryFromSpec(targetObj);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: targetMat?.pbr.roughness ?? 0.35,
      metalness: targetMat?.pbr.metalness ?? 0.35,
    });
    const mesh = new THREE.Mesh(geo, mat);
    threeScene.add(mesh);
    meshRef.current = mesh;

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbitRef.current = orbit;

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    // Offscreen stroke buffer for current raster layer
    const strokeLayerCanvas = document.createElement('canvas');
    strokeLayerCanvas.width = 512;
    strokeLayerCanvas.height = 512;
    const sCtx = strokeLayerCanvas.getContext('2d')!;

    const preloadLayerToBuffer = (src?: string) => {
      sCtx.clearRect(0, 0, 512, 512);
      if (!src) return;
      const im = new Image();
      im.onload = () => sCtx.drawImage(im, 0, 0, 512, 512);
      im.src = src;
    };

    const stampDab = (ux: number, uy: number, isSym = false) => {
      const x = ux * 512;
      const y = (1 - uy) * 512;
      const r = Math.max(2, brushSizeRef.current * 0.5);
      const alpha = brushOpacityRef.current * brushFlowRef.current;

      const drawAt = (ctx: CanvasRenderingContext2D, px: number, py: number, color: string, erase: boolean) => {
        ctx.save();
        if (erase) ctx.globalCompositeOperation = 'destination-out';
        const grad = ctx.createRadialGradient(px, py, r * brushHardnessRef.current * 0.5, px, py, r);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = erase ? '#000000' : grad;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      const isErase = toolRef.current === 'eraser';
      drawAt(pCtx, x, y, isErase ? '#222224' : brushColorRef.current, false);
      drawAt(sCtx, x, y, paintMaskRef.current ? '#ffffff' : brushColorRef.current, isErase);
      tex.needsUpdate = true;

      if (symmetryRef.current && !isSym) {
        stampDab(1 - ux, uy, true);
      }
    };

    const hitUv = (e: PointerEvent): THREE.Vector2 | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(mesh, false);
      if (hits.length === 0 || !hits[0].uv) return null;
      return hits[0].uv;
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || e.altKey) return;
      const uv = hitUv(e);
      if (!uv) return;

      // Eyedropper
      if (toolRef.current === 'eyedropper') {
        const px = pCtx.getImageData(Math.floor(uv.x * 511), Math.floor((1 - uv.y) * 511), 1, 1).data;
        const hex = `#${[px[0], px[1], px[2]].map(v => v.toString(16).padStart(2, '0')).join('')}`;
        setBrushColor(hex);
        setTool('brush');
        return;
      }

      orbit.enabled = false;
      isPaintingRef.current = true;

      const curLayer = activeLayerRef.current;
      preloadLayerToBuffer(paintMaskRef.current ? curLayer?.maskDataUrl : curLayer?.imageDataUrl);

      if (toolRef.current === 'bucket') {
        pCtx.fillStyle = brushColorRef.current;
        pCtx.fillRect(0, 0, 512, 512);
        sCtx.fillStyle = paintMaskRef.current ? '#ffffff' : brushColorRef.current;
        sCtx.fillRect(0, 0, 512, 512);
        tex.needsUpdate = true;
        return;
      }

      lastUvRef.current = { x: uv.x, y: uv.y };
      stampDab(uv.x, uv.y);
    };

    const onMove = (e: PointerEvent) => {
      if (!isPaintingRef.current) return;
      const uv = hitUv(e);
      if (!uv) return;
      const prev = lastUvRef.current || { x: uv.x, y: uv.y };
      const smooth = 1 - stabilizerRef.current * 0.7;
      const nx = prev.x + (uv.x - prev.x) * smooth;
      const ny = prev.y + (uv.y - prev.y) * smooth;
      const steps = Math.max(1, Math.ceil(Math.hypot(nx - prev.x, ny - prev.y) * 140));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        stampDab(prev.x + (nx - prev.x) * t, prev.y + (ny - prev.y) * t);
      }
      lastUvRef.current = { x: nx, y: ny };
    };

    const onUp = () => {
      if (!isPaintingRef.current) return;
      isPaintingRef.current = false;
      orbit.enabled = true;
      lastUvRef.current = null;

      const matSpec = targetMatRef.current;
      const layer = activeLayerRef.current;
      if (matSpec && layer) {
        const dataUrl = strokeLayerCanvas.toDataURL('image/png');
        if (paintMaskRef.current) {
          updatePaintLayer(matSpec.id, layer.id, { maskEnabled: true, maskDataUrl: dataUrl });
        } else {
          updatePaintLayer(matSpec.id, layer.id, { kind: 'raster', imageDataUrl: dataUrl });
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const ro = new ResizeObserver(() => {
      const nw = container.clientWidth;
      const nh = container.clientHeight;
      if (nw <= 0 || nh <= 0) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      orbit.update();
      renderer.render(threeScene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      orbit.dispose();
      geo.dispose();
      mat.dispose();
      tex.dispose();
      envRt.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [targetObj?.id, updatePaintLayer]);

  const hasValidUv = Boolean(
    targetObj &&
      ((targetObj.geometry?.uvs && targetObj.geometry.uvs.length >= 6) ||
        (targetObj.geometry?.kind === 'primitive' && (targetObj.uvSets?.length ?? 0) > 0))
  );
  const hasMaterial = Boolean(targetObj && targetMat);

  const handleAutoFixPaintPrereqs = () => {
    if (!targetObj) return;
    const geo = buildBufferGeometryFromSpec(targetObj);
    const posAttr = geo.getAttribute('position');
    const idxAttr = geo.getIndex();
    const positions = posAttr ? Array.from(posAttr.array as Float32Array) : [];
    const indices = idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : undefined;
    geo.dispose();

    const unwrapped = unwrapGeometry(positions, indices, 'angle');
    const packed = packUvIslands(positions, unwrapped, indices, 0.02, true);

    mutateActiveScene(
      sc => {
        const obj = sc.objects[targetObj.id];
        if (!obj) return false;
        if (!hasValidUv) {
          obj.geometry = {
            ...(obj.geometry || { kind: 'custom' }),
            kind: obj.geometry?.kind || 'custom',
            customPositions: obj.geometry?.customPositions || positions,
            indices: obj.geometry?.indices || indices,
            uvs: packed,
          };
          obj.uvSets = obj.uvSets && obj.uvSets.length > 0 ? obj.uvSets : ['UVMap'];
          obj.activeUvSet = obj.uvSets[0];
        }
        if (!obj.materialId || !sc.materials[obj.materialId]) {
          const newMatId = `mat_${makeUuid().slice(0, 6)}`;
          sc.materials[newMatId] = {
            id: newMatId,
            name: `${obj.name}_PBR`,
            mode: 'pbr',
            textureResolution: 1024,
            pbr: {
              baseColor: '#4169E1',
              roughness: 0.35,
              metalness: 0.25,
              emissive: '#000000',
              emissiveIntensity: 0,
              normalScale: 1,
              opacity: 1,
            },
            layerStack: [
              {
                id: `layer_${makeUuid().slice(0, 5)}`,
                name: 'Base Color',
                kind: 'solid',
                visible: true,
                opacity: 1,
                blendMode: 'normal',
                color: '#4169E1',
                channels: { color: true, roughness: true, metalness: true, normal: false, height: false, emissive: false },
                roughnessValue: 0.35,
                metalnessValue: 0.25,
                modifiers: { hue: 0, saturation: 1, value: 1, invert: false, blur: 0, levelsContrast: 1, sharpen: 0 },
              },
            ],
          };
          obj.materialId = newMatId;
        }
      },
      { label: 'Correção Auto UV + Material PBR' }
    );
    pushToast('success', 'Pronto para Pintar', `UV Map e Material PBR aplicados em ${targetObj.name}.`);
  };

  if (!targetObj) {
    return (
      <div className="flex-1 bg-[#121212] flex items-center justify-center text-xs text-[#8A8A8A]">
        Adicione ou selecione uma malha na aba Cena para pintar texturas em camadas.
      </div>
    );
  }

  if (!hasValidUv || !hasMaterial || !targetMat) {
    return (
      <div className="flex-1 bg-[#121212] flex items-center justify-center p-6">
        <Card className="max-w-md w-full p-5 space-y-3 border border-[#E0A93B]/45 bg-[#161617]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F2F2F2]">
            <ShieldAlert className="w-5 h-5 text-[#E0A93B] shrink-0" />
            <span>Trava de Segurança: Pintura Bloqueada</span>
          </div>
          <p className="text-xs text-[#BDBDBD] leading-relaxed">
            O objeto <strong>{targetObj.name}</strong> precisa de mapeamento UV e Slot de Material PBR configurados antes da pintura:
          </p>
          <ul className="text-xs space-y-1 font-mono text-[#8A8A8A]">
            <li>• UV Map: {hasValidUv ? 'OK' : 'Ausente'}</li>
            <li>• Material PBR: {hasMaterial ? 'OK' : 'Ausente'}</li>
          </ul>
          <Button variant="primary" size="sm" className="w-full" onClick={handleAutoFixPaintPrereqs}>
            <Wrench className="w-3.5 h-3.5" /> Corrigir Automaticamente (Smart UV + Material PBR)
          </Button>
        </Card>
      </div>
    );
  }

  const handleBake = async () => {
    setIsBaking(true);
    try {
      const maps = await bakeMaterialStack(targetMat, bakeRes);
      setLastBaked(maps);
      mutateActiveScene(
        sc => {
          const m = sc.materials[targetMat.id];
          if (!m) return false;
          m.textureResolution = bakeRes;
          m.pbr.bakedAlbedoDataUrl = maps.albedo;
          m.pbr.bakedRoughnessDataUrl = maps.roughness;
          m.pbr.bakedMetalnessDataUrl = maps.metalness;
          m.pbr.bakedNormalDataUrl = maps.normal;
          m.pbr.bakedHeightDataUrl = maps.height;
        },
        { label: `Bake PBR ${bakeRes}px` }
      );
      pushToast('success', 'Bake PBR concluído', `${bakeRes}×${bakeRes} aplicado ao material.`);
    } finally {
      setIsBaking(false);
    }
  };

  const handleExportZip = async () => {
    const maps = lastBaked || (await bakeMaterialStack(targetMat, bakeRes));
    const zipBlob = createZipBlob([
      { name: `${targetMat.name}_albedo.png`, data: dataUrlToUint8Array(maps.albedo) },
      { name: `${targetMat.name}_roughness.png`, data: dataUrlToUint8Array(maps.roughness) },
      { name: `${targetMat.name}_metalness.png`, data: dataUrlToUint8Array(maps.metalness) },
      { name: `${targetMat.name}_normal.png`, data: dataUrlToUint8Array(maps.normal) },
      { name: `${targetMat.name}_ao.png`, data: dataUrlToUint8Array(maps.ao) },
      { name: `${targetMat.name}_height.png`, data: dataUrlToUint8Array(maps.height) },
    ]);
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${targetMat.name}_maps_${bakeRes}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'ZIP Exportado', '6 mapas PBR salvos no arquivo ZIP.');
  };

  const handleExportGlbWithTextures = () => {
    if (!meshRef.current) return;
    new GLTFExporter().parse(
      meshRef.current,
      res => {
        const blob =
          res instanceof ArrayBuffer
            ? new Blob([res], { type: 'model/gltf-binary' })
            : new Blob([JSON.stringify(res)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${targetObj.name}_painted.glb`;
        a.click();
        URL.revokeObjectURL(url);
        pushToast('success', 'GLB com Textura', `${targetObj.name}_painted.glb exportado.`);
      },
      err => pushToast('error', 'Erro GLB', String(err)),
      { binary: true }
    );
  };

  const handleGenerateAiLayer = async () => {
    if (!aiPrompt.trim()) return;
    setAiGenerating(true);
    try {
      const resp = await fetch('/api/llm/image', {
        method: 'POST',
        headers: workerAuthHeaders(),
        body: JSON.stringify({
          prompt: `Seamless PBR tileable material texture: ${aiPrompt}. Flat top-down orthographic studio lighting.`,
          aspectRatio: '1:1',
        }),
      });
      const data = (await resp.json()) as { imageDataUrl?: string; error?: string };
      if (!resp.ok || !data.imageDataUrl) {
        throw new Error(data.error || 'Falha ao gerar textura IA');
      }
      const created = addPaintLayer(targetMat.id, {
        name: `IA: ${aiPrompt.slice(0, 18)}`,
        kind: 'ai-generated',
        imageDataUrl: data.imageDataUrl,
      });
      if (created) setActiveLayerId(created.id);
      setAiPrompt('');
      pushToast('success', 'Textura IA aplicada', 'Camada gerada via Gemini adicionada.');
    } catch (err) {
      pushToast('error', 'Erro na textura IA', err instanceof Error ? err.message : String(err));
    } finally {
      setAiGenerating(false);
    }
  };

  return (
    <div className="flex-1 flex bg-[#121212] overflow-hidden min-h-0">
      {/* Left Brush & Tool Controls */}
      <aside className="w-64 shrink-0 bg-[#161617] border-r border-[#414141]/45 p-3 flex flex-col gap-3 overflow-y-auto text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#BDBDBD]">Pincéis PBR</span>
          <div className="flex items-center gap-1">
            <IconButton active={tool === 'brush'} onClick={() => setTool('brush')} label="Pincel">
              <Brush className="w-3.5 h-3.5" />
            </IconButton>
            <IconButton active={tool === 'eraser'} onClick={() => setTool('eraser')} label="Borracha">
              <Eraser className="w-3.5 h-3.5" />
            </IconButton>
            <IconButton active={tool === 'bucket'} onClick={() => setTool('bucket')} label="Balde de Tinta">
              <PaintBucket className="w-3.5 h-3.5" />
            </IconButton>
            <IconButton active={tool === 'eyedropper'} onClick={() => setTool('eyedropper')} label="Conta-gotas">
              <Pipette className="w-3.5 h-3.5" />
            </IconButton>
            <IconButton active={tool === 'decal'} onClick={() => setTool('decal')} label="Decal / Carimbo">
              <Stamp className="w-3.5 h-3.5" />
            </IconButton>
          </div>
        </div>

        <div className="flex items-center justify-between p-2 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45">
          <span className="text-[#BDBDBD]">Cor do Pincel</span>
          <input
            type="color"
            value={brushColor}
            onChange={e => setBrushColor(e.target.value)}
            className="w-8 h-6 rounded border border-[#414141] bg-transparent cursor-pointer"
          />
        </div>

        <Slider label="Tamanho (px)" value={brushSize} min={4} max={120} step={1} precision={0} onChange={setBrushSize} />
        <Slider label="Dureza" value={brushHardness} min={0.05} max={1} step={0.05} onChange={setBrushHardness} />
        <Slider label="Opacidade" value={brushOpacity} min={0.05} max={1} step={0.05} onChange={setBrushOpacity} />
        <Slider label="Fluxo" value={brushFlow} min={0.05} max={1} step={0.05} onChange={setBrushFlow} />
        <Slider label="Estabilizador" value={stabilizer} min={0} max={0.95} step={0.05} onChange={setStabilizer} />

        <div className="space-y-2 pt-1">
          <Toggle checked={symmetryX} onChange={setSymmetryX} label="Simetria Espelhada U" />
          <Toggle checked={paintMaskMode} onChange={setPaintMaskMode} label="Pintar na Máscara da Camada" />
        </div>

        <SectionHeader title="Gerar Textura IA" icon={<Sparkles className="w-3.5 h-3.5 text-[#4169E1]" />}>
          <input
            type="text"
            placeholder="Ex: madeira carvalho riscada..."
            value={aiPrompt}
            onChange={e => setAiPrompt(e.target.value)}
            className="w-full h-7 px-2 rounded-[6px] bg-[#0C0C0D] border border-[#414141]/60 text-xs focus:outline-none focus:border-[#4169E1]"
          />
          <Button variant="primary" size="xs" className="w-full" disabled={aiGenerating} onClick={handleGenerateAiLayer}>
            <Sparkles className="w-3 h-3" /> {aiGenerating ? 'Gerando...' : 'Gerar Camada Gemini'}
          </Button>
        </SectionHeader>

        {project.proceduralPresets && project.proceduralPresets.length > 0 && (
          <SectionHeader title="Presets Salvos" defaultOpen={false}>
            <div className="space-y-1">
              {project.proceduralPresets.map(pr => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => addPaintLayer(targetMat.id, { ...pr, id: undefined })}
                  className="w-full text-left px-2 py-1 rounded bg-[#0C0C0D] hover:bg-[#1E1E21] text-[11px] text-[#BDBDBD] cursor-pointer"
                >
                  + {pr.name}
                </button>
              ))}
            </div>
          </SectionHeader>
        )}
      </aside>

      {/* Center 3D Painting Canvas */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-9 px-3 bg-[#161617] border-b border-[#414141]/45 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#F2F2F2]">{targetObj.name}</span>
            <span className="font-mono text-[10px] text-[#8A8A8A]">Material: {targetMat.name}</span>
            {paintMaskMode && (
              <span className="px-2 py-0.5 rounded-full bg-[#E0A93B]/20 text-[#E0A93B] text-[10px]">
                Editando Máscara
              </span>
            )}
          </div>
          <span className="text-[11px] text-[#8A8A8A]">Clique e arraste na malha para pintar • Botão direito orbita</span>
        </div>
        <div ref={mountRef} className="flex-1 min-h-0 relative cursor-crosshair" />
      </div>

      {/* Right Layer Stack & Bake Panel */}
      <aside className="w-80 shrink-0 bg-[#161617] border-l border-[#414141]/45 flex flex-col min-h-0 text-xs">
        <div className="px-3 py-2 border-b border-[#414141]/45 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 text-[#BDBDBD]">
            <Layers className="w-3.5 h-3.5 text-[#4169E1]" /> Pilha de Camadas ({layers.length})
          </span>
          <div className="flex items-center gap-1">
            <Button
              size="xs"
              variant="secondary"
              onClick={() => {
                const l = addPaintLayer(targetMat.id, {
                  name: `Pintura ${layers.length + 1}`,
                  kind: 'raster',
                });
                if (l) setActiveLayerId(l.id);
              }}
            >
              <Plus className="w-3 h-3" /> Raster
            </Button>
            <Button
              size="xs"
              variant="secondary"
              onClick={() => {
                const l = addPaintLayer(targetMat.id, {
                  name: `Procedural ${layers.length + 1}`,
                  kind: 'procedural',
                  proceduralType: 'rust',
                  blendMode: 'overlay',
                  color: '#8B4513',
                });
                if (l) setActiveLayerId(l.id);
              }}
            >
              + Proc
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {[...layers].reverse().map(layer => {
            const isSel = activeLayer?.id === layer.id;
            return (
              <Card
                key={layer.id}
                sunken={!isSel}
                className={`p-2.5 space-y-2 cursor-pointer ${isSel ? 'border-[#4169E1]/60' : ''}`}
              >
                <div className="flex items-center justify-between gap-2" onClick={() => setActiveLayerId(layer.id)}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: layer.color }} />
                    <span className="font-medium text-[#F2F2F2] truncate">{layer.name}</span>
                    <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-[#0C0C0D] text-[#8A8A8A]">
                      {layer.kind}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        updatePaintLayer(targetMat.id, layer.id, { visible: !layer.visible });
                      }}
                      className="p-0.5 text-[#8A8A8A] hover:text-white"
                    >
                      {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        removePaintLayer(targetMat.id, layer.id);
                      }}
                      className="p-0.5 text-[#8A8A8A] hover:text-[#E5484D]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isSel && (() => {
                  const channels = layer.channels || {
                    color: true,
                    roughness: false,
                    metalness: false,
                    normal: false,
                    height: false,
                    emissive: false,
                  };
                  const modifiers = layer.modifiers || {
                    hue: 0,
                    saturation: 1,
                    value: 1,
                    invert: false,
                    blur: 0,
                    levelsContrast: 1,
                    sharpen: 0,
                  };
                  return (
                  <div className="pt-2 border-t border-[#414141]/35 space-y-2">
                    <div className="flex items-center gap-2">
                      <Select
                        className="flex-1"
                        value={layer.blendMode || 'normal'}
                        onChange={v => updatePaintLayer(targetMat.id, layer.id, { blendMode: v as PaintBlendMode })}
                        options={[
                          { value: 'normal', label: 'Normal' },
                          { value: 'multiply', label: 'Multiply' },
                          { value: 'screen', label: 'Screen' },
                          { value: 'overlay', label: 'Overlay' },
                          { value: 'add', label: 'Add' },
                          { value: 'soft-light', label: 'Soft Light' },
                        ]}
                      />
                      <input
                        type="color"
                        value={layer.color || '#4169E1'}
                        onChange={e => updatePaintLayer(targetMat.id, layer.id, { color: e.target.value })}
                        className="w-7 h-6 rounded border border-[#414141] bg-transparent cursor-pointer"
                      />
                    </div>

                    <Slider
                      label="Opacidade"
                      value={layer.opacity ?? 1}
                      min={0}
                      max={1}
                      step={0.05}
                      onChange={opacity => updatePaintLayer(targetMat.id, layer.id, { opacity })}
                    />

                    {layer.kind === 'procedural' && (
                      <div className="space-y-2">
                        <Select
                          className="w-full"
                          value={layer.proceduralType || 'noise'}
                          onChange={v =>
                            updatePaintLayer(targetMat.id, layer.id, { proceduralType: v as ProceduralPattern })
                          }
                          options={[
                            { value: 'noise', label: 'Ruído FBM' },
                            { value: 'scratched-metal', label: 'Metal Riscado' },
                            { value: 'rust', label: 'Ferrugem' },
                            { value: 'wood', label: 'Madeira' },
                            { value: 'brick', label: 'Tijolo' },
                            { value: 'fabric', label: 'Tecido' },
                            { value: 'marble', label: 'Mármore' },
                          ]}
                        />
                        <Slider
                          label="Escala Procedural"
                          value={layer.proceduralScale ?? 6}
                          min={1}
                          max={24}
                          step={1}
                          precision={0}
                          onChange={proceduralScale =>
                            updatePaintLayer(targetMat.id, layer.id, { proceduralScale })
                          }
                        />
                        <Button
                          size="xs"
                          variant="secondary"
                          className="w-full"
                          onClick={() => {
                            saveProceduralPreset(layer);
                            pushToast('success', 'Preset salvo', `${layer.name} salvo na biblioteca.`);
                          }}
                        >
                          <BookmarkPlus className="w-3 h-3" /> Salvar Material Procedural
                        </Button>
                      </div>
                    )}

                    {/* Channels affected */}
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-[#8A8A8A]">Canais:</span>
                      <div className="flex gap-1">
                        {(['color', 'roughness', 'metalness', 'normal', 'height'] as const).map(ch => (
                          <button
                            key={ch}
                            type="button"
                            onClick={() =>
                              updatePaintLayer(targetMat.id, layer.id, {
                                channels: { ...channels, [ch]: !channels[ch] },
                              })
                            }
                            className={`px-1.5 py-0.5 rounded uppercase cursor-pointer ${
                              channels[ch]
                                ? 'bg-[#4169E1]/30 text-[#4169E1] border border-[#4169E1]/50'
                                : 'bg-[#0C0C0D] text-[#5E5E5E]'
                            }`}
                          >
                            {ch[0]}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Layer Modifiers */}
                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <Slider
                        label="Hue"
                        value={modifiers.hue}
                        min={-180}
                        max={180}
                        step={5}
                        precision={0}
                        onChange={hue =>
                          updatePaintLayer(targetMat.id, layer.id, { modifiers: { ...modifiers, hue } })
                        }
                      />
                      <Slider
                        label="Contraste"
                        value={modifiers.levelsContrast}
                        min={0.5}
                        max={2}
                        step={0.05}
                        onChange={levelsContrast =>
                          updatePaintLayer(targetMat.id, layer.id, {
                            modifiers: { ...modifiers, levelsContrast },
                          })
                        }
                      />
                    </div>
                  </div>
                  );
                })()}
              </Card>
            );
          })}
        </div>

        {/* Bake & Export Footer */}
        <div className="p-3 border-t border-[#414141]/45 bg-[#0C0C0D]/80 space-y-2">
          <CinemaRow
            label="Resolução Bake"
            value={bakeRes}
            onChange={setBakeRes}
            options={[
              { label: '1K', value: 1024 },
              { label: '2K', value: 2048 },
              { label: '4K', value: 4096 },
            ]}
          />
          <div className="grid grid-cols-2 gap-1.5">
            <Button variant="primary" size="xs" onClick={handleBake} disabled={isBaking}>
              {isBaking ? 'Gerando...' : 'Bake PBR'}
            </Button>
            <Button variant="secondary" size="xs" onClick={handleExportZip}>
              <Package className="w-3 h-3" /> ZIP Mapas
            </Button>
          </div>
          <Button variant="secondary" size="xs" className="w-full" onClick={handleExportGlbWithTextures}>
            <Download className="w-3 h-3" /> Exportar GLB com Texturas
          </Button>
        </div>
      </aside>
    </div>
  );
};
