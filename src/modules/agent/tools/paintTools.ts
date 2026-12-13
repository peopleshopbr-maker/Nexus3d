import { findObjectByNameOrId, makeUuid, createDefaultLayer, createDefaultShot } from '../../../store/projectStore';
import type { PaintBlendMode, PaintLayerKind, ProceduralPattern, CameraFocalMm } from '../../../store/types';
import { bakeMaterialStack } from '../../paint/proceduralTextures';
import { buildBlender53PythonScript } from '../../../lib/sceneExporter';
import { errorResult, receiptResult, notFoundErr, clampNum, isFiniteVec3, type ToolContext } from './context';
import type { ExecutedToolResult } from '../executorTypes';
import { workerAuthHeaders } from '../../../lib/workerAuth';

export function handleCreateLayeredMaterial(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const objName = String(args.object_name || '');
  const res = ([1024, 2048, 4096].includes(Number(args.resolution)) ? Number(args.resolution) : 1024) as 1024 | 2048 | 4096;
  let objId = '';
  const ok = store.mutateActiveScene(
    sc => {
      const obj = findObjectByNameOrId(sc, objName);
      if (!obj) return false;
      objId = obj.id;
      let matId = obj.materialId;
      if (!matId || !sc.materials[matId]) {
        matId = `mat_${makeUuid().slice(0, 8)}`;
        sc.materials[matId] = {
          id: matId,
          name: `${obj.name}_Layered`,
          mode: 'layered',
          textureResolution: res,
          pbr: {
            baseColor: '#4169E1',
            roughness: 0.35,
            metalness: 0.4,
            emissive: '#000000',
            emissiveIntensity: 0,
            normalScale: 1,
            opacity: 1,
          },
          layerStack: [createDefaultLayer({ name: 'Base', kind: 'solid', color: '#4169E1' })],
        };
        obj.materialId = matId;
      } else {
        const mat = sc.materials[matId];
        mat.mode = 'layered';
        mat.textureResolution = res;
        if (!mat.layerStack || mat.layerStack.length === 0) {
          mat.layerStack = [createDefaultLayer({ name: 'Base', kind: 'solid', color: mat.pbr.baseColor })];
        }
      }
    },
    { label: `Mixie: layered material ${objName}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) {
    const err = `Objeto '${objName}' não encontrado.`;
    return { response: { error: err, available: ctx.availableNames() }, summary: err, error: err };
  }
  return receiptResult(ctx, [objId], { changed_ids: [objId], resolution: res }, `Material em camadas (${res}px) em ${objName}`);
}

export function handlePaintLayerAdd(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const objName = String(args.object_name || '');
  const layerName = String(args.layer_name || 'Nova Camada');
  let matId = '';
  let objId = '';
  const ok = store.mutateActiveScene(
    sc => {
      const obj = findObjectByNameOrId(sc, objName);
      if (!obj || !obj.materialId || !sc.materials[obj.materialId]) return false;
      objId = obj.id;
      matId = obj.materialId;
      const mat = sc.materials[matId];
      mat.mode = 'layered';
      if (!mat.layerStack) mat.layerStack = [];
      mat.layerStack.push(
        createDefaultLayer({
          name: layerName,
          kind: (args.kind as PaintLayerKind) || (args.procedural_type ? 'procedural' : 'solid'),
          color: typeof args.color === 'string' ? args.color : '#4169E1',
          proceduralType: args.procedural_type as ProceduralPattern | undefined,
          blendMode: (args.blend_mode as PaintBlendMode) || 'normal',
          opacity: clampNum(args.opacity, 0, 1, 0.85),
        })
      );
    },
    { label: `Mixie: paint layer ${layerName}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) {
    const err = `Objeto/material '${objName}' não encontrado.`;
    return { response: { error: err, available: ctx.availableNames() }, summary: err, error: err };
  }
  return receiptResult(ctx, [objId], { changed_ids: [objId], material_id: matId }, `Camada '${layerName}' adicionada em ${objName}`);
}

export function handlePaintLayerUpdate(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const objName = String(args.object_name || '');
  const layerName = String(args.layer_name || '');
  let objId = '';
  const ok = store.mutateActiveScene(
    sc => {
      const obj = findObjectByNameOrId(sc, objName);
      const mat = obj?.materialId ? sc.materials[obj.materialId] : undefined;
      const layer = mat?.layerStack?.find(l => l.name === layerName);
      if (!obj || !layer) return false;
      objId = obj.id;
      if (typeof args.color === 'string') layer.color = args.color;
      if (args.opacity !== undefined) layer.opacity = clampNum(args.opacity, 0, 1, layer.opacity);
      if (args.visible !== undefined) layer.visible = Boolean(args.visible);
      if (typeof args.blend_mode === 'string') layer.blendMode = args.blend_mode as PaintBlendMode;
    },
    { label: `Mixie: update layer ${layerName}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) {
    return errorResult(`Camada '${layerName}' em '${objName}' não encontrada.`);
  }
  return receiptResult(ctx, [objId], { changed_ids: [objId] }, `Camada '${layerName}' atualizada`);
}

export function handlePaintLayerRemove(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const objName = String(args.object_name || '');
  const layerName = String(args.layer_name || '');
  let objId = '';
  const ok = store.mutateActiveScene(
    sc => {
      const obj = findObjectByNameOrId(sc, objName);
      const mat = obj?.materialId ? sc.materials[obj.materialId] : undefined;
      if (!obj || !mat?.layerStack) return false;
      objId = obj.id;
      mat.layerStack = mat.layerStack.filter(l => l.name !== layerName);
    },
    { label: `Mixie: remove layer ${layerName}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) {
    return errorResult(`Camada '${layerName}' não encontrada.`);
  }
  return receiptResult(ctx, [objId], { changed_ids: [objId] }, `Camada '${layerName}' removida`);
}

export async function handleBakeMaterial(ctx: ToolContext): Promise<ExecutedToolResult> {
  const { args, store, targetScene } = ctx;
  const objName = String(args.object_name || '');
  const res = ([1024, 2048, 4096].includes(Number(args.resolution)) ? Number(args.resolution) : 1024) as 1024 | 2048 | 4096;
  const target = findObjectByNameOrId(targetScene, objName);
  const mat = target?.materialId ? targetScene.materials[target.materialId] : undefined;
  if (!target || !mat) {
    return errorResult(`Objeto/material '${objName}' não encontrado.`);
  }
  const maps = await bakeMaterialStack(mat, res);
  store.mutateActiveScene(
    sc => {
      const m = sc.materials[mat.id];
      if (!m) return false;
      m.textureResolution = res;
      m.pbr.bakedAlbedoDataUrl = maps.albedo;
      m.pbr.bakedRoughnessDataUrl = maps.roughness;
      m.pbr.bakedMetalnessDataUrl = maps.metalness;
      m.pbr.bakedNormalDataUrl = maps.normal;
      m.pbr.bakedHeightDataUrl = maps.height;
    },
    { label: `Mixie: bake ${objName}`, source: 'agent', targetSceneId: targetScene.id }
  );
  return receiptResult(ctx, [target.id], { changed_ids: [target.id], resolution: res }, `Bake PBR ${res}px concluído em ${objName}`);
}

export async function handleGenerateImage(ctx: ToolContext): Promise<ExecutedToolResult> {
  const { args, store, settings } = ctx;
  const prompt = String(args.prompt || '');
  const resp = await fetch('/api/llm/image', {
    method: 'POST',
    headers: workerAuthHeaders(),
    body: JSON.stringify({ prompt, model: settings.llm.imageModel, aspectRatio: '1:1' }),
  });
  const data = (await resp.json()) as { imageDataUrl?: string; error?: string };
  if (!resp.ok || !data.imageDataUrl) {
    const err = data.error || 'Falha ao gerar imagem';
    return errorResult(err);
  }
  const changed: string[] = [];
  if (typeof args.apply_to_object === 'string' && args.apply_to_object.trim()) {
    const obj = findObjectByNameOrId(ctx.targetScene, args.apply_to_object);
    if (obj?.materialId) {
      store.addPaintLayer(obj.materialId, {
        name: `IA: ${prompt.slice(0, 16)}`,
        kind: 'ai-generated',
        imageDataUrl: data.imageDataUrl,
      });
      changed.push(obj.id);
    }
  }
  store.addMoodboardNode({
    id: `mb_${makeUuid().slice(0, 6)}`,
    kind: 'image',
    x: 140,
    y: 260,
    w: 220,
    h: 200,
    title: prompt.slice(0, 22),
    imageUrl: data.imageDataUrl,
  });
  return receiptResult(ctx, changed, { changed_ids: changed, image_data_url: data.imageDataUrl }, `Imagem gerada e adicionada ao Moodboard`);
}

export async function handleGenerate3DFromText(ctx: ToolContext): Promise<ExecutedToolResult> {
  const { args, store } = ctx;
  const prompt = String(args.prompt || '');
  const { GeminiReliefProvider } = await import('../../generation/providers');
  const payload = await GeminiReliefProvider.textTo3D!(prompt);
  const created = store.addCustomMeshObject({
    ...payload,
    name: typeof args.name === 'string' && args.name.trim() ? args.name.trim() : payload.name,
  });
  return receiptResult(ctx, [created.id], { changed_ids: [created.id], name: created.name, note: payload.note }, `Malha 2.5D '${created.name}' gerada na cena`);
}

export async function handleGenerate3DFromImage(ctx: ToolContext): Promise<ExecutedToolResult> {
  const { args, store } = ctx;
  const imgUrl = String(args.image_data_url || '');
  const { GeminiReliefProvider } = await import('../../generation/providers');
  const payload = await GeminiReliefProvider.imageTo3D!([imgUrl], {
    prompt: typeof args.name === 'string' ? args.name : undefined,
  });
  const created = store.addCustomMeshObject({
    ...payload,
    name: typeof args.name === 'string' && args.name.trim() ? args.name.trim() : payload.name,
  });
  return receiptResult(ctx, [created.id], { changed_ids: [created.id], name: created.name }, `Malha 2.5D '${created.name}' extraída da imagem`);
}

export function handleRenderPreview(ctx: ToolContext): ExecutedToolResult {
  const { store } = ctx;
  store.setRenderInProgress(true);
  const dataUrl = store.captureViewportFn?.({ mode: 'material', width: 1280, height: 720 }) ?? null;
  store.setRenderInProgress(false);
  return receiptResult(ctx, [], { captured: Boolean(dataUrl) }, dataUrl ? 'Preview PNG renderizado' : 'Preview concluído');
}

export function handleRenderShot(ctx: ToolContext): ExecutedToolResult {
  const { store } = ctx;
  store.setRenderInProgress(true);
  const dataUrl = store.captureViewportFn?.({ mode: 'material', width: 1280, height: 720 }) ?? null;
  store.setRenderInProgress(false);
  return receiptResult(ctx, [], { captured: Boolean(dataUrl) }, 'Render do shot concluído');
}

export function handleExportBlender53(ctx: ToolContext): ExecutedToolResult {
  const { targetScene } = ctx;
  const pyScript = buildBlender53PythonScript(targetScene);
  if (typeof window !== 'undefined') {
    const blob = new Blob([pyScript], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${targetScene.name.replace(/\s+/g, '_').toLowerCase()}_blender53.py`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return receiptResult(ctx, [], { script_bytes: pyScript.length }, `Script Python Blender 5.3+ exportado (${pyScript.length} bytes)`);
}

// ---- Director camera tools ----

export function handleAddShot(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.name || 'Shot Mixie');
  const focal = ([14, 24, 35, 50, 85, 135].includes(Number(args.focal_length_mm))
    ? Number(args.focal_length_mm)
    : 50) as CameraFocalMm;
  const shot = createDefaultShot(name);
  shot.focalLengthMm = focal;
  store.mutateActiveScene(
    sc => {
      if (!sc.shots) sc.shots = [];
      sc.shots.push(shot);
      sc.activeShotId = shot.id;
    },
    { label: `Mixie: add shot ${name}`, source: 'agent', targetSceneId: targetScene.id }
  );
  return receiptResult(ctx, [shot.id], { changed_ids: [shot.id], focal_length_mm: focal }, `Shot '${name}' (${focal}mm) criado`);
}

export function handleSetFocalLength(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const focal = ([14, 24, 35, 50, 85, 135].includes(Number(args.focal_length_mm))
    ? Number(args.focal_length_mm)
    : 50) as CameraFocalMm;
  let shotId = '';
  store.mutateActiveScene(
    sc => {
      const shot = sc.shots?.find(s => s.id === sc.activeShotId) || sc.shots?.[0];
      if (!shot) return false;
      shotId = shot.id;
      shot.focalLengthMm = focal;
    },
    { label: `Mixie: focal ${focal}mm`, source: 'agent', targetSceneId: targetScene.id }
  );
  return receiptResult(ctx, shotId ? [shotId] : [], { focal_length_mm: focal }, `Lente ajustada para ${focal}mm`);
}

export function handleAddCameraMove(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const timeSec = clampNum(args.time_sec, 0, 60, 2);
  const pos: [number, number, number] = isFiniteVec3(args.pos) ? args.pos : [4, 3, 6];
  const target: [number, number, number] = isFiniteVec3(args.target) ? args.target : [0, 0.6, 0];
  let keyId = '';
  store.mutateActiveScene(
    sc => {
      const shot = sc.shots?.find(s => s.id === sc.activeShotId) || sc.shots?.[0];
      if (!shot) return false;
      keyId = `key_${makeUuid().slice(0, 5)}`;
      shot.keys = [...shot.keys, { id: keyId, timeSec, pos, target }].sort((a, b) => a.timeSec - b.timeSec);
    },
    { label: `Mixie: camera move @ ${timeSec}s`, source: 'agent', targetSceneId: targetScene.id }
  );
  return receiptResult(ctx, keyId ? [keyId] : [], { time_sec: timeSec }, `Keyframe de câmera adicionado em ${timeSec}s`);
}

export function handleSetDof(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const enabled = Boolean(args.enabled);
  const aperture = clampNum(args.aperture, 1.4, 16, 2.8);
  const focusDistance = clampNum(args.focus_distance, 0.5, 50, 6.0);
  store.mutateActiveScene(
    sc => {
      const shot = sc.shots?.find(s => s.id === sc.activeShotId) || sc.shots?.[0];
      if (!shot) return false;
      shot.dof = { enabled, aperture, focusDistance };
    },
    { label: 'Mixie: configurar DOF', source: 'agent', targetSceneId: targetScene.id }
  );
  return receiptResult(ctx, ['dof'], { enabled, aperture, focus_distance: focusDistance }, `DOF ${enabled ? `ativo (f/${aperture})` : 'desativado'}`);
}

export function handleCreateAnimation(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.object_name || '');
  const preset = String(args.preset || 'rotate');
  const dur = Math.max(24, Math.min(240, Number(args.duration_frames) || 96));
  const obj = findObjectByNameOrId(targetScene, name);
  if (!obj) return notFoundErr(ctx, name);

  const basePos = [...obj.transform.pos] as [number, number, number];
  const baseRot = [...obj.transform.rot] as [number, number, number];
  const baseScale = [...obj.transform.scale] as [number, number, number];

  const keyframes =
    preset === 'float'
      ? [
        { frame: 1, pos: basePos, rot: baseRot, scale: baseScale },
        { frame: Math.round(dur / 2), pos: [basePos[0], basePos[1] + 0.45, basePos[2]] as [number, number, number], rot: baseRot, scale: baseScale },
        { frame: dur, pos: basePos, rot: baseRot, scale: baseScale },
      ]
      : preset === 'orbit'
        ? [
          { frame: 1, pos: [2.5, basePos[1], 0] as [number, number, number], rot: [baseRot[0], 0, baseRot[2]] as [number, number, number], scale: baseScale },
          { frame: Math.round(dur * 0.25), pos: [0, basePos[1], 2.5] as [number, number, number], rot: [baseRot[0], Math.PI * 0.5, baseRot[2]] as [number, number, number], scale: baseScale },
          { frame: Math.round(dur * 0.5), pos: [-2.5, basePos[1], 0] as [number, number, number], rot: [baseRot[0], Math.PI, baseRot[2]] as [number, number, number], scale: baseScale },
          { frame: Math.round(dur * 0.75), pos: [0, basePos[1], -2.5] as [number, number, number], rot: [baseRot[0], Math.PI * 1.5, baseRot[2]] as [number, number, number], scale: baseScale },
          { frame: dur, pos: [2.5, basePos[1], 0] as [number, number, number], rot: [baseRot[0], Math.PI * 2, baseRot[2]] as [number, number, number], scale: baseScale },
        ]
        : [
          { frame: 1, pos: basePos, rot: baseRot, scale: baseScale },
          { frame: Math.round(dur / 2), pos: basePos, rot: [baseRot[0], baseRot[1] + Math.PI, baseRot[2]] as [number, number, number], scale: baseScale },
          { frame: dur, pos: basePos, rot: [baseRot[0], baseRot[1] + Math.PI * 2, baseRot[2]] as [number, number, number], scale: baseScale },
        ];

  store.mutateActiveScene(
    sc => {
      const curAnim = sc.animation || { fps: 24, startFrame: 1, endFrame: dur, currentFrame: 1, keyframes: [] };
      const kept = curAnim.keyframes.filter(k => !(k.targetId === obj.id && !k.boneId));
      const added = keyframes.map(k => ({
        id: `kf_${makeUuid().slice(0, 7)}`,
        targetId: obj.id,
        frame: k.frame,
        pos: k.pos,
        rot: k.rot,
        scale: k.scale,
        interpolation: 'bezier' as const,
      }));
      sc.animation = {
        ...curAnim,
        endFrame: Math.max(curAnim.endFrame, dur),
        keyframes: [...kept, ...added],
      };
    },
    { label: `Mixie: animar ${obj.name} (${preset})`, source: 'agent', targetSceneId: targetScene.id }
  );
  store.setAnimationFrame(1);
  store.setTimelinePlaying(true);

  return receiptResult(ctx, [obj.id], { preset, keyframes: keyframes.length, duration_frames: dur }, `Animação '${preset}' criada em ${obj.name} (${dur} frames)`);
}
