import { findObjectByNameOrId, ensureUniqueObjectName, makeUuid } from '../../../store/projectStore';
import type { SceneObject, LightKind } from '../../../store/types';
import { buildBufferGeometryFromSpec } from '../../../lib/threeMeshBuilder';
import type { PrimitiveKind } from '../../../utils/meshEditor';
import { packUvIslands, unwrapGeometry, type UnwrapMethod } from '../../uv-editor/uvAlgorithms';
import { errorResult, receiptResult, notFoundErr, clampNum, isFiniteVec3, type ToolContext } from './context';
import type { ExecutedToolResult } from '../executorTypes';

export const VALID_PRIMITIVES = new Set<PrimitiveKind>(['cube', 'sphere', 'cylinder', 'cone', 'torus', 'plane', 'monkey']);
export const VALID_MODIFIERS = new Set<string>(['subdivision', 'mirror', 'array', 'bevel', 'solidify']);
export const VALID_LIGHTS = new Set<LightKind>(['point', 'sun', 'spot', 'area']);
export const MAX_VERTS_LIMIT = 2_000_000;

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function createDefaultPbr(baseColor = '#8E9299') {
  return {
    baseColor,
    roughness: 0.4,
    metalness: 0.25,
    emissive: '#000000',
    emissiveIntensity: 0,
    normalScale: 1,
    opacity: 1,
  };
}

export function handleAddPrimitive(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const kind = String(args.type || 'cube') as PrimitiveKind;
  if (!VALID_PRIMITIVES.has(kind)) {
    const err = `Primitiva inválida '${kind}'.`;
    return { response: { error: err, available: Array.from(VALID_PRIMITIVES) }, summary: err, error: err };
  }
  const pos = isFiniteVec3(args.pos) ? args.pos : [0, 0.6, 0];
  const rot = isFiniteVec3(args.rot) ? args.rot : [0, 0, 0];
  const scale = isFiniteVec3(args.scale) ? args.scale : [1, 1, 1];
  if (scale.some(s => Math.abs(s) < 0.001 || Math.abs(s) > 500)) {
    return errorResult('Escala fora dos limites válidos (0.001..500).');
  }

  let createdId = '';
  let createdName = '';
  let parentNotFound: string | null = null;

  store.mutateActiveScene(
    scene => {
      let parentId: string | null = null;
      if (typeof args.parent === 'string' && args.parent.trim()) {
        const p = findObjectByNameOrId(scene, args.parent);
        if (!p) {
          parentNotFound = args.parent;
          return false;
        }
        parentId = p.id;
      }
      const collection = typeof args.collection === 'string' && args.collection.trim() ? args.collection.trim() : 'Collection';
      if (!scene.collections.includes(collection)) scene.collections.push(collection);

      createdId = `obj_${makeUuid().slice(0, 8)}`;
      createdName = ensureUniqueObjectName(scene, String(args.name || kind));
      const matId = `mat_${makeUuid().slice(0, 8)}`;
      scene.materials[matId] = {
        id: matId,
        name: `${createdName}_Mat`,
        mode: 'pbr',
        pbr: createDefaultPbr(
          typeof args.color === 'string' && HEX_RE.test(args.color) ? args.color : '#8E9299'
        ),
      };
      const obj: SceneObject = {
        id: createdId,
        name: createdName,
        type: 'MESH',
        parentId,
        collection,
        transform: {
          pos: pos as [number, number, number],
          rot: rot as [number, number, number],
          scale: scale as [number, number, number],
        },
        visible: true,
        locked: false,
        geometry: { kind: 'primitive', primitive: kind },
        materialId: matId,
        modifiers: [],
        uvSets: ['UVMap'],
      };
      scene.objects[createdId] = obj;
      if (!parentId) scene.rootIds.push(createdId);
    },
    { label: `Mixie: add ${kind}`, source: 'agent', targetSceneId: targetScene.id }
  );

  if (parentNotFound) {
    const err = `Pai '${parentNotFound}' não encontrado.`;
    return { response: { error: err, available: ctx.availableNames() }, summary: err, error: err };
  }
  store.selectObject(createdId);
  return receiptResult(ctx, [createdId], { changed_ids: [createdId], name: createdName }, `Criado ${createdName} (${kind})`);
}

export function handleCreateEmpty(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const pos = isFiniteVec3(args.pos) ? args.pos : [0, 0, 0];
  let createdId = '';
  let createdName = '';
  store.mutateActiveScene(
    scene => {
      createdId = `obj_${makeUuid().slice(0, 8)}`;
      createdName = ensureUniqueObjectName(scene, String(args.name || 'Empty'));
      const collection = typeof args.collection === 'string' && args.collection.trim() ? args.collection.trim() : 'Collection';
      if (!scene.collections.includes(collection)) scene.collections.push(collection);
      scene.objects[createdId] = {
        id: createdId,
        name: createdName,
        type: 'EMPTY',
        parentId: null,
        collection,
        transform: { pos: pos as [number, number, number], rot: [0, 0, 0], scale: [1, 1, 1] },
        visible: true,
        locked: false,
        modifiers: [],
        uvSets: [],
      };
      scene.rootIds.push(createdId);
    },
    { label: 'Mixie: create empty', source: 'agent', targetSceneId: targetScene.id }
  );
  return receiptResult(ctx, [createdId], { changed_ids: [createdId], name: createdName }, `Grupo Empty ${createdName}`);
}

export function handleAddLight(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const kind = String(args.kind || 'point') as LightKind;
  if (!VALID_LIGHTS.has(kind)) {
    return errorResult(`Tipo de luz inválido: ${kind}`);
  }
  const pos = isFiniteVec3(args.pos) ? args.pos : [2, 5, 2];
  let createdId = '';
  let createdName = '';
  store.mutateActiveScene(
    scene => {
      createdId = `obj_${makeUuid().slice(0, 8)}`;
      createdName = ensureUniqueObjectName(scene, String(args.name || `${kind}_Light`));
      if (!scene.collections.includes('Lighting')) scene.collections.push('Lighting');
      scene.objects[createdId] = {
        id: createdId,
        name: createdName,
        type: 'LIGHT',
        parentId: null,
        collection: 'Lighting',
        transform: { pos: pos as [number, number, number], rot: [0, 0, 0], scale: [1, 1, 1] },
        visible: true,
        locked: false,
        light: {
          kind,
          color: typeof args.color === 'string' ? args.color : '#ffffff',
          intensity: clampNum(args.intensity, 0.05, 50, 2.2),
          distance: 35,
        },
        modifiers: [],
        uvSets: [],
      };
      scene.rootIds.push(createdId);
    },
    { label: `Mixie: add light ${kind}`, source: 'agent', targetSceneId: targetScene.id }
  );
  return receiptResult(ctx, [createdId], { changed_ids: [createdId], name: createdName }, `Luz ${createdName} (${kind})`);
}

export function handleAddCamera(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const pos = isFiniteVec3(args.pos) ? args.pos : [5, 3.5, 6];
  const rot = isFiniteVec3(args.rot) ? args.rot : [-0.3, 0.6, 0];
  let createdId = '';
  let createdName = '';
  store.mutateActiveScene(
    scene => {
      createdId = `obj_${makeUuid().slice(0, 8)}`;
      createdName = ensureUniqueObjectName(scene, String(args.name || 'Camera'));
      if (!scene.collections.includes('Cameras')) scene.collections.push('Cameras');
      scene.objects[createdId] = {
        id: createdId,
        name: createdName,
        type: 'CAMERA',
        parentId: null,
        collection: 'Cameras',
        transform: { pos: pos as [number, number, number], rot: rot as [number, number, number], scale: [1, 1, 1] },
        visible: true,
        locked: false,
        camera: { focalLengthMm: clampNum(args.focalLengthMm, 12, 200, 50), near: 0.1, far: 1000 },
        modifiers: [],
        uvSets: [],
      };
      scene.rootIds.push(createdId);
    },
    { label: 'Mixie: add camera', source: 'agent', targetSceneId: targetScene.id }
  );
  return receiptResult(ctx, [createdId], { changed_ids: [createdId], name: createdName }, `Câmera ${createdName}`);
}

export function handleDeleteObject(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const targetName = String(args.name || '');
  const removedIds: string[] = [];
  const ok = store.mutateActiveScene(
    scene => {
      const target = findObjectByNameOrId(scene, targetName);
      if (!target) return false;
      const toDelete = new Set<string>([target.id]);
      let added = true;
      while (added) {
        added = false;
        for (const o of Object.values(scene.objects)) {
          if (o.parentId && toDelete.has(o.parentId) && !toDelete.has(o.id)) {
            toDelete.add(o.id);
            added = true;
          }
        }
      }
      toDelete.forEach(id => {
        removedIds.push(id);
        delete scene.objects[id];
      });
      scene.rootIds = scene.rootIds.filter(id => !toDelete.has(id));
    },
    { label: `Mixie: delete ${targetName}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) return notFoundErr(ctx, targetName);
  return receiptResult(ctx, removedIds, { changed_ids: removedIds }, `Removido ${targetName}`);
}

export function handleRenameObject(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const oldName = String(args.name || '');
  const desired = String(args.new_name || '').trim();
  let finalName = desired;
  let objId = '';
  const ok = store.mutateActiveScene(
    scene => {
      const obj = findObjectByNameOrId(scene, oldName);
      if (!obj || !desired) return false;
      objId = obj.id;
      finalName = ensureUniqueObjectName(scene, desired, obj.id);
      obj.name = finalName;
    },
    { label: `Mixie: rename ${oldName}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) return notFoundErr(ctx, oldName);
  return receiptResult(ctx, [objId], { changed_ids: [objId], name: finalName }, `${oldName} → ${finalName}`);
}

export function handleSetParent(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const childName = String(args.child || '');
  const parentName = args.parent ? String(args.parent) : '';
  let childId = '';
  let errMsg = '';
  const ok = store.mutateActiveScene(
    scene => {
      const child = findObjectByNameOrId(scene, childName);
      if (!child) {
        errMsg = `Filho '${childName}' não encontrado.`;
        return false;
      }
      let parentId: string | null = null;
      if (parentName) {
        const parent = findObjectByNameOrId(scene, parentName);
        if (!parent) {
          errMsg = `Pai '${parentName}' não encontrado.`;
          return false;
        }
        let cur: SceneObject | undefined = parent;
        while (cur) {
          if (cur.id === child.id) {
            errMsg = 'Ciclo de hierarquia detectado.';
            return false;
          }
          cur = cur.parentId ? scene.objects[cur.parentId] : undefined;
        }
        parentId = parent.id;
      }
      childId = child.id;
      child.parentId = parentId;
      scene.rootIds = Object.values(scene.objects)
        .filter(o => !o.parentId)
        .map(o => o.id);
    },
    { label: `Mixie: parent ${childName}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) {
    return { response: { error: errMsg, available: ctx.availableNames() }, summary: errMsg, error: errMsg };
  }
  return receiptResult(ctx, [childId], { changed_ids: [childId] }, `${childName} → pai ${parentName || 'Raiz'}`);
}

export function handleSetTransform(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.name || '');
  let objId = '';
  let errMsg = '';
  const ok = store.mutateActiveScene(
    scene => {
      const obj = findObjectByNameOrId(scene, name);
      if (!obj) {
        errMsg = `Objeto '${name}' não encontrado.`;
        return false;
      }
      if (args.pos !== undefined && !isFiniteVec3(args.pos)) {
        errMsg = 'pos deve ser [x,y,z] finito.';
        return false;
      }
      if (args.rot !== undefined && !isFiniteVec3(args.rot)) {
        errMsg = 'rot deve ser [x,y,z] finito.';
        return false;
      }
      if (args.scale !== undefined && (!isFiniteVec3(args.scale) || args.scale.some(s => Math.abs(s) < 0.001))) {
        errMsg = 'scale deve ser [x,y,z] não-nulo.';
        return false;
      }
      objId = obj.id;
      obj.transform = {
        pos: isFiniteVec3(args.pos) ? args.pos : obj.transform.pos,
        rot: isFiniteVec3(args.rot) ? args.rot : obj.transform.rot,
        scale: isFiniteVec3(args.scale) ? args.scale : obj.transform.scale,
      };
    },
    { label: `Mixie: transform ${name}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) {
    return { response: { error: errMsg, available: ctx.availableNames() }, summary: errMsg, error: errMsg };
  }
  return receiptResult(ctx, [objId], { changed_ids: [objId] }, `Transformado ${name}`);
}

export function handleDuplicateObject(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.name || '');
  let createdId = '';
  let createdName = '';
  const ok = store.mutateActiveScene(
    scene => {
      const orig = findObjectByNameOrId(scene, name);
      if (!orig) return false;
      createdId = `obj_${makeUuid().slice(0, 8)}`;
      const copy = JSON.parse(JSON.stringify(orig)) as SceneObject;
      copy.id = createdId;
      createdName = ensureUniqueObjectName(scene, String(args.new_name || `${orig.name}_Copy`));
      copy.name = createdName;
      if (isFiniteVec3(args.pos)) copy.transform.pos = args.pos;
      if (orig.materialId && scene.materials[orig.materialId]) {
        const matId = `mat_${makeUuid().slice(0, 8)}`;
        scene.materials[matId] = {
          ...JSON.parse(JSON.stringify(scene.materials[orig.materialId])),
          id: matId,
          name: `${createdName}_Mat`,
        };
        copy.materialId = matId;
      }
      scene.objects[createdId] = copy;
      if (!copy.parentId) scene.rootIds.push(createdId);
    },
    { label: `Mixie: duplicate ${name}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) return notFoundErr(ctx, name);
  return receiptResult(ctx, [createdId], { changed_ids: [createdId], name: createdName }, `Duplicado como ${createdName}`);
}

export function handleGroupIntoCollection(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const collection = String(args.collection || 'Collection').trim() || 'Collection';
  const names = Array.isArray(args.objects) ? args.objects.map(String) : [];
  const changedIds: string[] = [];
  store.mutateActiveScene(
    scene => {
      if (!scene.collections.includes(collection)) scene.collections.push(collection);
      for (const n of names) {
        const obj = findObjectByNameOrId(scene, n);
        if (obj) {
          obj.collection = collection;
          changedIds.push(obj.id);
        }
      }
    },
    { label: `Mixie: collection ${collection}`, source: 'agent', targetSceneId: targetScene.id }
  );
  return receiptResult(ctx, changedIds, { changed_ids: changedIds, collection }, `${changedIds.length} objetos → ${collection}`);
}

export function handleSetVisibility(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.name || '');
  const visible = Boolean(args.visible);
  let objId = '';
  const ok = store.mutateActiveScene(
    scene => {
      const obj = findObjectByNameOrId(scene, name);
      if (!obj) return false;
      objId = obj.id;
      obj.visible = visible;
    },
    { label: `Mixie: visibility ${name}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) return notFoundErr(ctx, name);
  return receiptResult(ctx, [objId], { changed_ids: [objId], visible }, `${name}: ${visible ? 'visível' : 'oculto'}`);
}

export function handleAddModifier(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.name || '');
  const modType = String(args.type || '') as import('../../../store/types').ModifierType;
  if (!VALID_MODIFIERS.has(modType)) {
    const err = `Modificador inválido '${modType}'.`;
    return { response: { error: err, available: Array.from(VALID_MODIFIERS) }, summary: err, error: err };
  }
  const levels = clampNum(args.levels, 1, 3, 1);
  const count = clampNum(args.count, 1, 12, 3);
  if (modType === 'subdivision' && Math.pow(4, levels) * 100 > MAX_VERTS_LIMIT) {
    return errorResult('Limite de 2 milhões de vértices excedido.');
  }
  let objId = '';
  const ok = store.mutateActiveScene(
    scene => {
      const obj = findObjectByNameOrId(scene, name);
      if (!obj) return false;
      objId = obj.id;
      obj.modifiers.push({
        id: `mod_${makeUuid().slice(0, 6)}`,
        type: modType,
        enabled: true,
        params: {
          levels,
          count,
          offsetX: clampNum(args.offsetX, -20, 20, 1.4),
          width: clampNum(args.width, 0.01, 1, 0.08),
        },
      });
    },
    { label: `Mixie: modifier ${modType}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) return notFoundErr(ctx, name);
  return receiptResult(ctx, [objId], { changed_ids: [objId] }, `Modificador ${modType} em ${name}`);
}

export function handleApplyModifier(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.name || '');
  const modType = String(args.modifier_type || '');
  let objId = '';
  const ok = store.mutateActiveScene(
    scene => {
      const obj = findObjectByNameOrId(scene, name);
      if (!obj) return false;
      objId = obj.id;
      obj.modifiers = obj.modifiers.map(m => (m.type === modType ? { ...m, applied: true } : m));
    },
    { label: `Mixie: apply modifier ${modType}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) return notFoundErr(ctx, name);
  return receiptResult(ctx, [objId], { changed_ids: [objId] }, `Modificador ${modType} aplicado`);
}

export function handleSetMaterial(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.name || '');
  let objId = '';
  const ok = store.mutateActiveScene(
    scene => {
      const obj = findObjectByNameOrId(scene, name);
      if (!obj) return false;
      objId = obj.id;
      let matId = obj.materialId;
      if (!matId || !scene.materials[matId]) {
        matId = `mat_${makeUuid().slice(0, 8)}`;
        scene.materials[matId] = {
          id: matId,
          name: `${obj.name}_Mat`,
          mode: 'pbr',
          pbr: createDefaultPbr(),
        };
        obj.materialId = matId;
      }
      const pbr = scene.materials[matId].pbr;
      if (typeof args.baseColor === 'string' && HEX_RE.test(args.baseColor)) {
        pbr.baseColor = args.baseColor;
      }
      if (args.roughness !== undefined) pbr.roughness = clampNum(args.roughness, 0, 1, pbr.roughness);
      if (args.metalness !== undefined) pbr.metalness = clampNum(args.metalness, 0, 1, pbr.metalness);
      if (typeof args.emissive === 'string' && HEX_RE.test(args.emissive)) {
        pbr.emissive = args.emissive;
      }
      if (args.emissiveIntensity !== undefined) {
        pbr.emissiveIntensity = clampNum(args.emissiveIntensity, 0, 10, pbr.emissiveIntensity);
      }
    },
    { label: `Mixie: material ${name}`, source: 'agent', targetSceneId: targetScene.id }
  );
  if (!ok) return notFoundErr(ctx, name);
  return receiptResult(ctx, [objId], { changed_ids: [objId] }, `Material atualizado em ${name}`);
}

export function handleSetWorld(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  store.mutateActiveScene(
    scene => {
      if (args.hdri && ['studio', 'night', 'sunset', 'none'].includes(String(args.hdri))) {
        scene.world.hdri = args.hdri as 'studio' | 'night' | 'sunset' | 'none';
      }
      if (typeof args.color === 'string' && HEX_RE.test(args.color)) {
        scene.world.color = args.color;
      }
      if (args.strength !== undefined) {
        scene.world.strength = clampNum(args.strength, 0.1, 4, scene.world.strength);
      }
    },
    { label: 'Mixie: configurar Mundo', source: 'agent', targetSceneId: targetScene.id }
  );
  return receiptResult(ctx, ['world'], { changed_ids: ['world'] }, 'Mundo atualizado');
}

export function handleApplyTransform(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.name || '');
  const obj = findObjectByNameOrId(targetScene, name);
  if (!obj) return notFoundErr(ctx, name);
  const ok = store.applyObjectTransform(obj.id);
  if (!ok) {
    return errorResult(`Não foi possível aplicar transformações em '${name}'.`);
  }
  return receiptResult(ctx, [obj.id], { changed_ids: [obj.id] }, `Escala/Rotação aplicadas em ${obj.name}`);
}

export function handleUnwrapUv(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const objName = String(args.object_name || '');
  const method = (['box', 'angle', 'planar', 'cylindrical', 'spherical'].includes(String(args.method))
    ? String(args.method)
    : 'box') as UnwrapMethod;
  const obj = findObjectByNameOrId(targetScene, objName);
  if (!obj || obj.type !== 'MESH') {
    return errorResult(`Malha '${objName}' não encontrada.`);
  }
  const geo = buildBufferGeometryFromSpec(obj);
  const pos = Array.from((geo.getAttribute('position')?.array as Float32Array) || []);
  const idxAttr = geo.getIndex();
  const idx = idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : undefined;
  geo.dispose();

  const uvs = unwrapGeometry(pos, idx, method);
  store.mutateActiveScene(
    sc => {
      const o = sc.objects[obj.id];
      if (!o) return false;
      o.geometry = {
        ...(o.geometry || { kind: 'custom' }),
        kind: o.geometry?.kind || 'custom',
        customPositions: o.geometry?.customPositions || pos,
        indices: o.geometry?.indices || idx,
        uvs,
      };
    },
    { label: `Mixie: unwrap UV (${method})`, source: 'agent', targetSceneId: targetScene.id }
  );
  return receiptResult(ctx, [obj.id], { changed_ids: [obj.id], method }, `UV Unwrap (${method}) aplicado em ${objName}`);
}

export function handlePackUvIslands(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.object_name || '');
  const obj = findObjectByNameOrId(targetScene, name);
  if (!obj || obj.type !== 'MESH') {
    return errorResult(`Malha '${name}' não encontrada.`);
  }
  const margin = clampNum(args.margin, 0.001, 0.2, 0.02);
  const geo = buildBufferGeometryFromSpec(obj);
  const pos = Array.from((geo.getAttribute('position')?.array as Float32Array) || []);
  const uvAttr = geo.getAttribute('uv');
  const curUvs = uvAttr ? Array.from(uvAttr.array as Float32Array) : [];
  const idxAttr = geo.getIndex();
  const idx = idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : undefined;
  geo.dispose();

  const baseUvs = curUvs.length > 0 ? curUvs : unwrapGeometry(pos, idx, 'box');
  const packedUvs = packUvIslands(baseUvs, pos, idx, margin);

  store.mutateActiveScene(
    sc => {
      const o = sc.objects[obj.id];
      if (!o) return false;
      o.geometry = {
        ...(o.geometry || { kind: 'custom' }),
        kind: o.geometry?.kind || 'custom',
        customPositions: o.geometry?.customPositions || pos,
        indices: o.geometry?.indices || idx,
        uvs: packedUvs,
      };
    },
    { label: `Mixie: pack UV islands (${margin})`, source: 'agent', targetSceneId: targetScene.id }
  );

  return receiptResult(ctx, [obj.id], { changed_ids: [obj.id], margin }, `Ilhas UV empacotadas em ${obj.name} (margem ${margin})`);
}


