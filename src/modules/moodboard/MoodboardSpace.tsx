import React, { useState, useRef, useCallback } from 'react';
import {
  Plus,
  Play,
  Sparkles,
  Image as ImageIcon,
  Video,
  Type,
  StickyNote,
  Box,
  Frame,
  Trash2,
  Copy,
  AlignHorizontalDistributeCenter,
  Grid,
  Maximize2,
  X,
  Workflow,
  Crop,
  Wand2,
} from 'lucide-react';
import { useProjectStore, makeUuid } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { MoodboardNode, MoodboardNodeKind } from '../../store/types';
import { workerAuthHeaders } from '../../lib/workerAuth';
import { GeminiReliefProvider } from '../generation/providers';
import { runMixieTurn } from '../agent/agentLoop';
import { Button, IconButton, Toggle, Card } from '../../components/ui';

const NODE_COLORS: Record<MoodboardNodeKind, string> = {
  image: '#4169E1',
  video: '#3B82F6',
  text: '#BDBDBD',
  frame: '#5A5A5A',
  note: '#E0A93B',
  asset3d: '#4169E1',
  'img-gen': '#A855F7',
  'img-to-3d': '#4169E1',
  lookdev360: '#06B6D4',
  'char-sheet': '#EC4899',
  'scene-gen': '#4169E1',
};

export const MoodboardSpace: React.FC = () => {
  const nodes = useProjectStore(s => s.project.moodboard.nodes);
  const edges = useProjectStore(s => s.project.moodboard.edges);
  const addMoodboardNode = useProjectStore(s => s.addMoodboardNode);
  const updateMoodboardNode = useProjectStore(s => s.updateMoodboardNode);
  const deleteMoodboardNodes = useProjectStore(s => s.deleteMoodboardNodes);
  const addMoodboardEdge = useProjectStore(s => s.addMoodboardEdge);
  const deleteMoodboardEdge = useProjectStore(s => s.deleteMoodboardEdge);
  const addCustomMeshObject = useProjectStore(s => s.addCustomMeshObject);
  const pushToast = useProjectStore(s => s.pushToast);
  const updateLayout = useSettingsStore(s => s.updateLayout);
  const imageModel = useSettingsStore(s => s.llm.imageModel);

  const [pan, setPan] = useState({ x: 40, y: 40 });
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(true);
  const [graphMode, setGraphMode] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [tutorialOpen, setTutorialOpen] = useState(true);
  const [isExecutingGraph, setIsExecutingGraph] = useState(false);
  const [detachedVideoUrl, setDetachedVideoUrl] = useState<string | null>(null);
  const [connectFrom, setConnectFrom] = useState<{ nodeId: string; socket: string; x: number; y: number } | null>(null);
  const [pointerWorld, setPointerWorld] = useState({ x: 0, y: 0 });

  const canvasRef = useRef<HTMLDivElement>(null);
  const panDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const nodeDragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizeDragRef = useRef<{ id: string; startX: number; startY: number; origW: number; origH: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const toWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan.x, pan.y, zoom]
  );

  const spawnNode = (kind: MoodboardNodeKind, extra?: Partial<MoodboardNode>) => {
    const center = toWorld(window.innerWidth * 0.5, window.innerHeight * 0.45);
    const titleMap: Record<MoodboardNodeKind, string> = {
      image: 'Imagem de Referência',
      video: 'Vídeo de Referência',
      text: 'Prompt / Conceito',
      frame: 'Frame de Grupo',
      note: 'Nota Rápida',
      asset3d: 'Asset 3D',
      'img-gen': 'Gerador de Imagem',
      'img-to-3d': 'Imagem → 3D',
      lookdev360: 'Lookdev 360°',
      'char-sheet': 'Character Sheet',
      'scene-gen': 'Gerador de Cena',
    };
    const node: MoodboardNode = {
      id: `mb_${makeUuid().slice(0, 6)}`,
      kind,
      x: Math.round(center.x - 110 + (Math.random() - 0.5) * 60),
      y: Math.round(center.y - 70 + (Math.random() - 0.5) * 60),
      w: kind === 'frame' ? 420 : 240,
      h: kind === 'frame' ? 300 : kind === 'text' || kind === 'note' ? 140 : 200,
      title: titleMap[kind],
      content: kind === 'text' || kind === 'img-gen' || kind === 'scene-gen' ? 'Objeto sci-fi metálico verde esmeralda' : '',
      status: 'idle',
      ...extra,
    };
    addMoodboardNode(node);
    setSelectedIds([node.id]);
  };

  const applyTemplate = (tpl: 'concept-to-3d' | 'lookdev' | 'charsheet') => {
    const base = { x: Math.round((-pan.x + 120) / zoom), y: Math.round((-pan.y + 100) / zoom) };
    if (tpl === 'concept-to-3d') {
      const n1: MoodboardNode = {
        id: `mb_${makeUuid().slice(0, 6)}`,
        kind: 'text',
        x: base.x,
        y: base.y,
        w: 230,
        h: 135,
        title: 'Conceito de Produto',
        content: 'Capacete espacial minimalista grafite com visor esmeralda',
      };
      const n2: MoodboardNode = {
        id: `mb_${makeUuid().slice(0, 6)}`,
        kind: 'img-gen',
        x: base.x + 290,
        y: base.y,
        w: 240,
        h: 210,
        title: 'Gerar Conceito 2D',
        content: n1.content,
        status: 'idle',
      };
      const n3: MoodboardNode = {
        id: `mb_${makeUuid().slice(0, 6)}`,
        kind: 'img-to-3d',
        x: base.x + 590,
        y: base.y,
        w: 240,
        h: 190,
        title: 'Converter para Malha 3D',
        status: 'idle',
      };
      addMoodboardNode(n1);
      addMoodboardNode(n2);
      addMoodboardNode(n3);
      addMoodboardEdge({ id: `e_${makeUuid().slice(0, 6)}`, fromNodeId: n1.id, toNodeId: n2.id, fromSocket: 'out', toSocket: 'prompt' });
      addMoodboardEdge({ id: `e_${makeUuid().slice(0, 6)}`, fromNodeId: n2.id, toNodeId: n3.id, fromSocket: 'image', toSocket: 'image' });
    } else if (tpl === 'lookdev') {
      spawnNode('lookdev360', { x: base.x, y: base.y, content: 'Estúdio 360° Lookdev neutro para asset 3D' });
    } else {
      spawnNode('char-sheet', { x: base.x, y: base.y, content: 'Turnaround frente, perfil e costas de personagem estilizado' });
    }
    pushToast('info', 'Template inserido', 'Nós adicionados ao canvas do Moodboard.');
  };

  const handleFiles = (files: FileList | null, atWorld?: { x: number; y: number }) => {
    if (!files) return;
    Array.from(files).forEach((f, idx) => {
      const isVid = f.type.startsWith('video/');
      const isImg = f.type.startsWith('image/');
      if (!isVid && !isImg) return;
      const reader = new FileReader();
      reader.onload = () => {
        const url = String(reader.result || '');
        if (!url) return;
        const pos = atWorld || { x: (-pan.x + 160) / zoom, y: (-pan.y + 120) / zoom };
        spawnNode(isVid ? 'video' : 'image', {
          title: f.name.slice(0, 26),
          x: Math.round(pos.x + idx * 28),
          y: Math.round(pos.y + idx * 28),
          imageUrl: isImg ? url : undefined,
          videoUrl: isVid ? url : undefined,
        });
      };
      reader.readAsDataURL(f);
    });
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          const dt = new DataTransfer();
          dt.items.add(file);
          handleFiles(dt.files);
        }
      }
    }
  };

  // Topological Graph Execution (upstream -> downstream)
  const executeGraph = async () => {
    if (isExecutingGraph) return;
    setIsExecutingGraph(true);

    try {
      const inDegree = new Map<string, number>();
      const nodeMap = new Map<string, MoodboardNode>();
      nodes.forEach(n => {
        nodeMap.set(n.id, n);
        inDegree.set(n.id, 0);
      });
      edges.forEach(e => {
        if (nodeMap.has(e.fromNodeId) && nodeMap.has(e.toNodeId)) {
          inDegree.set(e.toNodeId, (inDegree.get(e.toNodeId) || 0) + 1);
        }
      });

      const queue: string[] = [];
      inDegree.forEach((deg, id) => {
        if (deg === 0) queue.push(id);
      });
      const ordered: MoodboardNode[] = [];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        const n = nodeMap.get(cur);
        if (n) ordered.push(n);
        edges
          .filter(e => e.fromNodeId === cur)
          .forEach(e => {
            const nextDeg = (inDegree.get(e.toNodeId) || 1) - 1;
            inDegree.set(e.toNodeId, nextDeg);
            if (nextDeg === 0) queue.push(e.toNodeId);
          });
      }
      // Fallback for any cycles/disconnected nodes
      nodes.forEach(n => {
        if (!ordered.some(o => o.id === n.id)) ordered.push(n);
      });

      const runtimeOutputs = new Map<string, { text?: string; imageUrl?: string }>();
      ordered.forEach(n => {
        runtimeOutputs.set(n.id, { text: n.content, imageUrl: n.imageUrl });
      });

      for (const n of ordered) {
        const incoming = edges.filter(e => e.toNodeId === n.id);
        const upstreamTexts = incoming
          .map(e => runtimeOutputs.get(e.fromNodeId)?.text)
          .filter(Boolean) as string[];
        const upstreamImages = incoming
          .map(e => runtimeOutputs.get(e.fromNodeId)?.imageUrl)
          .filter(Boolean) as string[];

        if (n.kind === 'img-gen' || n.kind === 'lookdev360' || n.kind === 'char-sheet') {
          const prompt = [
            upstreamTexts.join('. '),
            n.content,
            n.kind === 'lookdev360' ? '360 turnaround studio lookdev lighting on neutral gray' : '',
            n.kind === 'char-sheet' ? 'character turnaround sheet front side back clean background' : '',
          ]
            .filter(Boolean)
            .join(' — ');
          if (!prompt.trim()) continue;

          updateMoodboardNode(n.id, { status: 'running' });
          const resp = await fetch('/api/llm/image', {
            method: 'POST',
            headers: workerAuthHeaders(),
            body: JSON.stringify({
              prompt,
              model: imageModel,
              aspectRatio: '1:1',
              referenceImages: upstreamImages.slice(0, 2),
            }),
          });
          const data = (await resp.json()) as { imageDataUrl?: string; error?: string };
          if (!resp.ok || !data.imageDataUrl) {
            updateMoodboardNode(n.id, { status: 'error' });
            throw new Error(data.error || `Falha no nó ${n.title}`);
          }
          updateMoodboardNode(n.id, { status: 'done', imageUrl: data.imageDataUrl });
          runtimeOutputs.set(n.id, { text: prompt, imageUrl: data.imageDataUrl });
        } else if (n.kind === 'img-to-3d') {
          const srcImg = upstreamImages[0] || n.imageUrl;
          if (!srcImg) continue;
          updateMoodboardNode(n.id, { status: 'running' });
          const payload = await GeminiReliefProvider.imageTo3D!([srcImg], {
            prompt: upstreamTexts[0] || n.title,
          });
          const created = addCustomMeshObject(payload);
          updateMoodboardNode(n.id, { status: 'done', imageUrl: srcImg, objectId: created.id });
          runtimeOutputs.set(n.id, { text: created.name, imageUrl: srcImg });
        } else if (n.kind === 'scene-gen') {
          const prompt = [upstreamTexts.join('. '), n.content].filter(Boolean).join('. ');
          if (prompt) {
            updateMoodboardNode(n.id, { status: 'running' });
            await runMixieTurn(`Crie na cena 3D com base no moodboard: ${prompt}`);
            updateMoodboardNode(n.id, { status: 'done' });
          }
        }
      }

      pushToast('success', 'Grafo executado', 'Fluxo de nós do Moodboard concluído.');
    } catch (err) {
      pushToast('error', 'Erro no Grafo', err instanceof Error ? err.message : String(err));
    } finally {
      setIsExecutingGraph(false);
    }
  };

  const generateSceneFromBoard = async () => {
    const targetNodes = selectedIds.length > 0 ? nodes.filter(n => selectedIds.includes(n.id)) : nodes;
    const textParts = targetNodes
      .map(n => `${n.title}: ${n.content || ''}`.trim())
      .filter(Boolean)
      .join('\n');
    const images = targetNodes
      .filter(n => n.imageUrl && n.imageUrl.includes(','))
      .slice(0, 3)
      .map(n => ({
        id: makeUuid(),
        kind: 'image' as const,
        label: n.title,
        mimeType: 'image/png',
        dataBase64: n.imageUrl!.split(',')[1],
      }));

    if (!textParts && images.length === 0) {
      pushToast('warn', 'Board vazio', 'Adicione textos ou imagens ao Moodboard antes de gerar a cena.');
      return;
    }

    updateLayout({ activeSpace: 'cena', mixieOpen: true });
    await runMixieTurn(
      `Monte uma cena 3D completa e estilizada na aba Cena inspirada neste Moodboard:\n${textParts}`,
      images
    );
  };

  const duplicateSelectedNodes = () => {
    const picked = nodes.filter(n => selectedIds.includes(n.id));
    const nextIds: string[] = [];
    picked.forEach(n => {
      const id = `mb_${makeUuid().slice(0, 6)}`;
      nextIds.push(id);
      addMoodboardNode({ ...n, id, x: n.x + 36, y: n.y + 36, title: `${n.title} (Cópia)` });
    });
    if (nextIds.length > 0) setSelectedIds(nextIds);
  };

  const alignSelectedNodes = () => {
    const picked = nodes.filter(n => selectedIds.includes(n.id));
    if (picked.length < 2) return;
    const minY = Math.min(...picked.map(p => p.y));
    const sorted = [...picked].sort((a, b) => a.x - b.x);
    let cursorX = sorted[0].x;
    sorted.forEach(n => {
      updateMoodboardNode(n.id, { x: cursorX, y: minY });
      cursorX += n.w + 32;
    });
  };

  return (
    <div className="flex-1 flex flex-col bg-[#121212] overflow-hidden min-h-0" onPaste={handlePaste} tabIndex={0}>
      {/* Top Toolbar */}
      <div className="h-11 px-3 bg-[#161617] border-b border-[#414141]/45 flex items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <Button size="xs" variant="secondary" onClick={() => spawnNode('text')}>
            <Type className="w-3 h-3" /> Texto
          </Button>
          <Button size="xs" variant="secondary" onClick={() => spawnNode('note')}>
            <StickyNote className="w-3 h-3 text-[#E0A93B]" /> Nota
          </Button>
          <Button size="xs" variant="secondary" onClick={() => fileInputRef.current?.click()}>
            <ImageIcon className="w-3 h-3 text-[#4169E1]" /> Imagem/Vídeo
          </Button>
          <Button size="xs" variant="secondary" onClick={() => spawnNode('frame')}>
            <Frame className="w-3 h-3" /> Frame
          </Button>
          <Button size="xs" variant="secondary" onClick={() => spawnNode('img-gen')}>
            <Sparkles className="w-3 h-3 text-purple-400" /> Gerar Imagem
          </Button>
          <Button size="xs" variant="secondary" onClick={() => spawnNode('img-to-3d')}>
            <Box className="w-3 h-3 text-[#4169E1]" /> Img → 3D
          </Button>
          <Button size="xs" variant="secondary" onClick={() => applyTemplate('concept-to-3d')}>
            <Workflow className="w-3 h-3 text-[#4169E1]" /> Template Fluxo
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            onChange={e => handleFiles(e.target.files)}
            className="hidden"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedIds.length > 0 && (
            <>
              <IconButton onClick={duplicateSelectedNodes} label="Duplicar nós">
                <Copy className="w-3.5 h-3.5" />
              </IconButton>
              {selectedIds.length > 1 && (
                <IconButton onClick={alignSelectedNodes} label="Alinhar nós">
                  <AlignHorizontalDistributeCenter className="w-3.5 h-3.5" />
                </IconButton>
              )}
              <IconButton
                onClick={() => {
                  deleteMoodboardNodes(selectedIds);
                  setSelectedIds([]);
                }}
                label="Apagar selecionados"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#E5484D]" />
              </IconButton>
            </>
          )}

          <IconButton active={showGrid} onClick={() => setShowGrid(g => !g)} label="Grade do Moodboard">
            <Grid className="w-3.5 h-3.5" />
          </IconButton>
          <Toggle checked={graphMode} onChange={setGraphMode} label="Modo Grafo" />

          <Button size="xs" variant="secondary" disabled={isExecutingGraph} onClick={executeGraph}>
            <Play className="w-3 h-3 text-[#4169E1]" /> {isExecutingGraph ? 'Executando...' : 'Executar Grafo'}
          </Button>
          <Button size="xs" variant="primary" onClick={generateSceneFromBoard}>
            <Wand2 className="w-3 h-3" /> Gerar cena a partir do board
          </Button>
        </div>
      </div>

      {/* Infinite Canvas */}
      <div
        ref={canvasRef}
        className="flex-1 relative overflow-hidden bg-[#0C0C0D]"
        style={{
          backgroundImage: showGrid
            ? 'radial-gradient(#26262a 1px, transparent 1px)'
            : undefined,
          backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
        onWheel={e => {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.08 : 0.92;
          setZoom(z => Math.min(2.4, Math.max(0.28, Number((z * factor).toFixed(3)))));
        }}
        onDragOver={e => e.preventDefault()}
        onDrop={e => {
          e.preventDefault();
          handleFiles(e.dataTransfer.files, toWorld(e.clientX, e.clientY));
        }}
        onMouseDown={e => {
          if (e.target === canvasRef.current || e.button === 1) {
            if (e.button === 0 && !e.shiftKey) setSelectedIds([]);
            panDragRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
          }
        }}
        onMouseMove={e => {
          setPointerWorld(toWorld(e.clientX, e.clientY));
          if (panDragRef.current) {
            setPan({
              x: panDragRef.current.origX + (e.clientX - panDragRef.current.startX),
              y: panDragRef.current.origY + (e.clientY - panDragRef.current.startY),
            });
          } else if (nodeDragRef.current) {
            const dx = (e.clientX - nodeDragRef.current.startX) / zoom;
            const dy = (e.clientY - nodeDragRef.current.startY) / zoom;
            updateMoodboardNode(nodeDragRef.current.id, {
              x: Math.round(nodeDragRef.current.origX + dx),
              y: Math.round(nodeDragRef.current.origY + dy),
            });
          } else if (resizeDragRef.current) {
            const dx = (e.clientX - resizeDragRef.current.startX) / zoom;
            const dy = (e.clientY - resizeDragRef.current.startY) / zoom;
            updateMoodboardNode(resizeDragRef.current.id, {
              w: Math.max(160, Math.round(resizeDragRef.current.origW + dx)),
              h: Math.max(100, Math.round(resizeDragRef.current.origH + dy)),
            });
          }
        }}
        onMouseUp={() => {
          panDragRef.current = null;
          nodeDragRef.current = null;
          resizeDragRef.current = null;
          setConnectFrom(null);
        }}
      >
        {/* First-use tutorial banner */}
        {tutorialOpen && (
          <div className="absolute top-3 left-3 z-20 mixar-glass rounded-[10px] px-3 py-2 flex items-center gap-3 text-[11px] max-w-lg">
            <Sparkles className="w-4 h-4 text-[#4169E1] shrink-0" />
            <span className="text-[#BDBDBD]">
              Arraste imagens/vídeos ou cole (Ctrl+V). Conecte portas para montar fluxos <b>Texto → Imagem → 3D</b> ou clique em <b>Gerar cena a partir do board</b>.
            </span>
            <button type="button" onClick={() => setTutorialOpen(false)} className="text-[#8A8A8A] hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* World Transform Layer */}
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
          className="absolute inset-0 pointer-events-none"
        >
          {/* SVG Graph Edges */}
          {graphMode && (
            <svg className="overflow-visible absolute top-0 left-0 w-[1px] h-[1px] pointer-events-auto">
              {edges.map(edge => {
                const from = nodes.find(n => n.id === edge.fromNodeId);
                const to = nodes.find(n => n.id === edge.toNodeId);
                if (!from || !to) return null;
                const x1 = from.x + from.w;
                const y1 = from.y + from.h * 0.5;
                const x2 = to.x;
                const y2 = to.y + to.h * 0.5;
                const cx = Math.max(50, Math.abs(x2 - x1) * 0.5);
                const path = `M ${x1} ${y1} C ${x1 + cx} ${y1}, ${x2 - cx} ${y2}, ${x2} ${y2}`;
                return (
                  <g key={edge.id} onClick={() => deleteMoodboardEdge(edge.id)} className="cursor-pointer group">
                    <path d={path} fill="none" stroke="transparent" strokeWidth={12} />
                    <path
                      d={path}
                      fill="none"
                      stroke="#4169E1"
                      strokeWidth={2.2}
                      className="group-hover:stroke-[#E5484D] transition-colors"
                    />
                  </g>
                );
              })}

              {connectFrom && (
                <path
                  d={`M ${connectFrom.x} ${connectFrom.y} C ${connectFrom.x + 60} ${connectFrom.y}, ${pointerWorld.x - 60} ${pointerWorld.y}, ${pointerWorld.x} ${pointerWorld.y}`}
                  fill="none"
                  stroke="#E0A93B"
                  strokeDasharray="5 4"
                  strokeWidth={2}
                />
              )}
            </svg>
          )}

          {/* Nodes */}
          {nodes.map(node => {
            const isSel = selectedIds.includes(node.id);
            const accent = NODE_COLORS[node.kind] || '#4169E1';
            return (
              <div
                key={node.id}
                style={{
                  left: `${node.x}px`,
                  top: `${node.y}px`,
                  width: `${node.w}px`,
                  height: `${node.h}px`,
                  zIndex: node.kind === 'frame' ? 1 : isSel ? 15 : 5,
                }}
                onMouseDown={e => {
                  e.stopPropagation();
                  setSelectedIds(prev => (e.shiftKey ? [...new Set([...prev, node.id])] : [node.id]));
                  nodeDragRef.current = {
                    id: node.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: node.x,
                    origY: node.y,
                  };
                }}
                className={`pointer-events-auto absolute rounded-[10px] flex flex-col overflow-visible transition-shadow ${
                  node.kind === 'frame'
                    ? 'bg-[#18181b]/45 border border-dashed border-[#5A5A5A]'
                    : 'bg-[#161617]/95 border border-[#414141]/70 shadow-lg'
                } ${isSel ? 'ring-2 ring-[#4169E1]' : ''}`}
              >
                {/* Node Header */}
                <div className="h-7 px-2.5 border-b border-[#414141]/45 flex items-center justify-between gap-1 cursor-grab bg-[#1b1b1e]/90 rounded-t-[10px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: accent }} />
                    <input
                      value={node.title}
                      onChange={e => updateMoodboardNode(node.id, { title: e.target.value })}
                      onMouseDown={e => e.stopPropagation()}
                      className="bg-transparent text-[11px] font-medium text-[#F2F2F2] focus:outline-none truncate w-full"
                    />
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {node.status === 'running' && (
                      <span className="text-[9px] font-mono text-[#E0A93B]">RUN</span>
                    )}
                    {node.status === 'done' && (
                      <span className="text-[9px] font-mono text-[#4169E1]">OK</span>
                    )}
                    {node.imageUrl && (
                      <button
                        type="button"
                        title="Alternar Máscara / Crop"
                        onClick={e => {
                          e.stopPropagation();
                          const next = node.maskShape === 'circle' ? 'none' : node.maskShape === 'rounded' ? 'circle' : 'rounded';
                          updateMoodboardNode(node.id, { maskShape: next });
                        }}
                        className="text-[#8A8A8A] hover:text-white cursor-pointer"
                      >
                        <Crop className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Node Body */}
                <div className="flex-1 p-2 min-h-0 flex flex-col gap-1.5 overflow-hidden">
                  {node.imageUrl && (
                    <img
                      src={node.imageUrl}
                      alt={node.title}
                      draggable={false}
                      className={`w-full flex-1 min-h-0 object-cover bg-[#0C0C0D] ${
                        node.maskShape === 'circle'
                          ? 'rounded-full'
                          : node.maskShape === 'rounded'
                          ? 'rounded-[14px]'
                          : 'rounded-[6px]'
                      }`}
                    />
                  )}
                  {node.videoUrl && (
                    <div className="flex-1 min-h-0 relative flex flex-col">
                      <video src={node.videoUrl} controls className="w-full flex-1 min-h-0 rounded-[6px] bg-black" />
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          setDetachedVideoUrl(node.videoUrl!);
                        }}
                        className="absolute top-1 right-1 p-1 rounded bg-black/70 text-white hover:text-[#4169E1] cursor-pointer"
                        title="Destacar player de vídeo"
                      >
                        <Maximize2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {(node.kind === 'text' || node.kind === 'note' || node.kind === 'img-gen' || node.kind === 'lookdev360' || node.kind === 'char-sheet' || node.kind === 'scene-gen') && (
                    <textarea
                      value={node.content || ''}
                      onChange={e => updateMoodboardNode(node.id, { content: e.target.value })}
                      onMouseDown={e => e.stopPropagation()}
                      placeholder="Digite prompt ou anotação..."
                      className={`w-full ${node.imageUrl ? 'h-12' : 'flex-1'} resize-none bg-[#0C0C0D] border border-[#414141]/45 rounded-[6px] p-1.5 text-[11px] text-[#F2F2F2] focus:outline-none focus:border-[#4169E1]`}
                    />
                  )}
                  {node.kind === 'img-to-3d' && !node.imageUrl && (
                    <div className="flex-1 rounded-[6px] bg-[#0C0C0D] border border-dashed border-[#414141]/50 flex items-center justify-center text-[10px] text-[#8A8A8A] text-center px-2">
                      Conecte um nó de Imagem à esquerda e clique em Executar Grafo
                    </div>
                  )}
                </div>

                {/* Graph Sockets */}
                {graphMode && node.kind !== 'frame' && (
                  <>
                    <div
                      title="Entrada"
                      onMouseUp={e => {
                        e.stopPropagation();
                        if (connectFrom && connectFrom.nodeId !== node.id) {
                          addMoodboardEdge({
                            id: `edge_${makeUuid().slice(0, 6)}`,
                            fromNodeId: connectFrom.nodeId,
                            toNodeId: node.id,
                            fromSocket: connectFrom.socket,
                            toSocket: 'in',
                          });
                          setConnectFrom(null);
                        }
                      }}
                      className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#161617] border-2 border-[#4169E1] hover:scale-125 transition-transform cursor-crosshair"
                    />
                    <div
                      title="Saída (arraste para conectar)"
                      onMouseDown={e => {
                        e.stopPropagation();
                        setConnectFrom({
                          nodeId: node.id,
                          socket: node.imageUrl || node.kind === 'img-gen' ? 'image' : 'out',
                          x: node.x + node.w,
                          y: node.y + node.h * 0.5,
                        });
                      }}
                      className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#4169E1] border-2 border-[#161617] hover:scale-125 transition-transform cursor-crosshair"
                    />
                  </>
                )}

                {/* Bottom-Right Resize Handle */}
                <div
                  onMouseDown={e => {
                    e.stopPropagation();
                    resizeDragRef.current = {
                      id: node.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origW: node.w,
                      origH: node.h,
                    };
                  }}
                  className="absolute right-0.5 bottom-0.5 w-3 h-3 cursor-nwse-resize rounded-br-[8px] border-r-2 border-b-2 border-[#5A5A5A] hover:border-[#4169E1]"
                />
              </div>
            );
          })}
        </div>

        {/* Corner Minimap */}
        <Card className="absolute bottom-3 right-3 w-36 h-24 p-1.5 z-20 bg-[#161617]/90">
          <div className="text-[9px] font-mono text-[#8A8A8A] flex items-center justify-between mb-1">
            <span>MINIMAP</span>
            <span>{Math.round(zoom * 100)}%</span>
          </div>
          <div className="relative flex-1 h-16 bg-[#0C0C0D] rounded overflow-hidden">
            {nodes.map(n => (
              <div
                key={n.id}
                style={{
                  left: `${Math.max(0, Math.min(92, (n.x + 200) / 14))}%`,
                  top: `${Math.max(0, Math.min(86, (n.y + 150) / 10))}%`,
                  width: `${Math.max(6, n.w / 16)}px`,
                  height: `${Math.max(4, n.h / 16)}px`,
                  backgroundColor: selectedIds.includes(n.id) ? '#4169E1' : '#5A5A5A',
                }}
                className="absolute rounded-[1px]"
              />
            ))}
          </div>
        </Card>

        {/* Detached Video Modal */}
        {detachedVideoUrl && (
          <div className="fixed bottom-12 left-6 w-80 mixar-glass rounded-[12px] p-2 z-50 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-medium"><Video className="w-3.5 h-3.5 text-[#4169E1]" /> Vídeo Destacado</span>
              <button type="button" onClick={() => setDetachedVideoUrl(null)} className="text-[#8A8A8A] hover:text-white cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <video src={detachedVideoUrl} controls autoPlay className="w-full rounded-[8px] bg-black" />
          </div>
        )}
      </div>
    </div>
  );
};
