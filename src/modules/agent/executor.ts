import { applyFootLockClamp } from '../animation/riggingEngine';
import { packUvIslands } from '../uv-editor/uvAlgorithms';
import { buildBlender53PythonScript } from '../../lib/sceneExporter';
import {
  useProjectStore,
  getActiveScene,
  findObjectByNameOrId,
  ensureUniqueObjectName,
  makeUuid,
  createDefaultLayer,
  createDefaultShot,
} from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import type {
  CameraFocalMm,
  LightKind,
  ModifierType,
  PaintBlendMode,
  PaintLayerKind,
  ProceduralPattern,
  RigLimbId,
  SceneObject,
} from '../../store/types';
import type { PrimitiveKind } from '../../utils/meshEditor';
import { bakeMaterialStack } from '../paint/proceduralTextures';
import { GeminiReliefProvider } from '../generation/providers';
import { buildBufferGeometryFromSpec } from '../../lib/threeMeshBuilder';
import { unwrapGeometry, type UnwrapMethod } from '../uv-editor/uvAlgorithms';
import {
  getGraph,
  sceneGraphSummary,
  getRootNames,
  getChildrenNames,
  getDescendantsNames,
  getAncestorsNames,
  describeObject,
} from '../scene-graph';

const READ_ONLY_TOOLS = new Set([
  'get_graph',
  'scene_graph_summary',
  'roots',
  'children',
  'descendants',
  'ancestors',
  'describe_object',
  '_workspace_status',
  'inspect_view',
  'ask_user',
]);

const VALID_PRIMITIVES = new Set<PrimitiveKind>(['cube', 'sphere', 'cylinder', 'cone', 'torus', 'plane', 'monkey']);
const VALID_MODIFIERS = new Set<ModifierType>(['subdivision', 'mirror', 'array', 'bevel', 'solidify']);
const VALID_LIGHTS = new Set<LightKind>(['point', 'sun', 'spot', 'area']);
const MAX_VERTS_LIMIT = 2_000_000;

function isFiniteVec3(v: unknown): v is [number, number, number] {
  return Array.isArray(v) && v.length === 3 && v.every(n => typeof n === 'number' && Number.isFinite(n));
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

export interface ExecutedToolResult {
  response: Record<string, unknown>;
  receiptId?: string;
  changedIds?: string[];
  summary: string;
  error?: string;
}

export interface AgentContextCallbacks {
  askUser: (question: string, options: string[]) => Promise<string>;
}

// 50ms execution gate so React commits PLANNING pill before running tool
export function executionGateDelay(ms = 50): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function executeAgentTool(
  toolName: string,
  args: Record<string, unknown>,
  expectedSceneId: string,
  callbacks: AgentContextCallbacks
): Promise<ExecutedToolResult> {
  const store = useProjectStore.getState();
  const settings = useSettingsStore.getState();

  const sessionArg = typeof args.scene_session_id === 'string' ? args.scene_session_id : '';
  const targetScene =
    store.project.scenes.find(s => s.sessionId === sessionArg) ||
    (sessionArg === '' ? store.project.scenes.find(s => s.id === expectedSceneId) : undefined);

  if (!targetScene) {
    const err = `no scene for session ${sessionArg || '<empty>'}`;
    return { response: { error: err }, summary: err, error: err };
  }

  // Render gate: block write tools while rendering
  if (!READ_ONLY_TOOLS.has(toolName) && store.renderInProgress) {
    const err = 'render_in_progress';
    return { response: { error: err }, summary: 'Bloqueado: render em andamento', error: err };
  }

  const availableNames = () => Object.values(targetScene.objects).map(o => o.name);

  // READ TOOLS
  if (toolName === 'get_graph') {
    const g = getGraph(targetScene);
    return { response: g, summary: `${g.nodes.length} nós, ${g.edges.length} ligações` };
  }

  if (toolName === 'scene_graph_summary') {
    const sum = sceneGraphSummary(targetScene);
    return { response: sum, summary: `${sum.total_objects} objetos em ${sum.collections.length} coleções` };
  }

  if (toolName === 'roots') {
    const r = getRootNames(targetScene);
    return { response: { roots: r }, summary: `${r.length} raízes` };
  }

  if (toolName === 'children') {
    const res = getChildrenNames(targetScene, String(args.name || ''));
    if (!res.ok) return { response: res, summary: res.error, error: res.error };
    return { response: { children: res.children }, summary: `${res.children.length} filhos` };
  }

  if (toolName === 'descendants') {
    const res = getDescendantsNames(targetScene, String(args.name || ''));
    if (!res.ok) return { response: res, summary: res.error, error: res.error };
    return { response: { descendants: res.descendants }, summary: `${res.descendants.length} descendentes` };
  }

  if (toolName === 'ancestors') {
    const res = getAncestorsNames(targetScene, String(args.name || ''));
    if (!res.ok) return { response: res, summary: res.error, error: res.error };
    return { response: { ancestors: res.ancestors }, summary: `${res.ancestors.length} ancestrais` };
  }

  if (toolName === 'describe_object') {
    const desc = describeObject(targetScene, String(args.name || ''));
    if ('error' in desc && typeof desc.error === 'string') {
      return { response: desc, summary: desc.error, error: desc.error };
    }
    return { response: desc, summary: `Inspecionado ${desc.name}` };
  }

  if (toolName === '_workspace_status') {
    const selObj = store.selectedId ? targetScene.objects[store.selectedId] : null;
    const status = {
      active_space: settings.layout.activeSpace,
      scene_name: targetScene.name,
      scene_session_id: targetScene.sessionId,
      selected_object: selObj?.name ?? null,
      interaction_mode: store.interactionMode,
      render_in_progress: store.renderInProgress,
      agent_build_mode: store.agentBuildMode,
    };
    return { response: status, summary: `Aba ${status.active_space} (${status.selected_object || 'sem seleção'})` };
  }

  if (toolName === 'inspect_view') {
    if (typeof args.focus === 'string' && args.focus.trim()) {
      const target = findObjectByNameOrId(targetScene, args.focus);
      if (target) {
        store.selectObject(target.id);
        await executionGateDelay(40);
        store.focusSelectedFn?.();
        await executionGateDelay(60);
      }
    }
    const mode = args.mode === 'solid' ? 'solid' : 'material';
    const dataUrl = store.captureViewportFn?.({ mode, width: 768, height: 480 }) ?? null;
    if (!dataUrl) {
      return {
        response: { ok: true, note: 'Viewport em atualização; gráfico da cena disponível via get_graph.' },
        summary: 'Captura indisponível fora da aba Cena',
      };
    }
    const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    return {
      response: {
        ok: true,
        mode,
        scene_name: targetScene.name,
        screenshotBase64: b64,
      },
      summary: `Viewport capturado (${mode})`,
    };
  }

  if (toolName === 'ask_user') {
    const question = String(args.question || 'Confirma a operação?');
    const options = Array.isArray(args.options)
      ? args.options.map(String).slice(0, 5)
      : ['Sim, continuar', 'Cancelar'];
    const answer = await callbacks.askUser(question, options);
    return {
      response: { ok: true, answer },
      summary: `Resposta do usuário: ${answer}`,
    };
  }

  // WRITE TOOLS
  const receiptId = makeUuid();

  if (toolName === 'add_primitive') {
    const kind = String(args.type || 'cube') as PrimitiveKind;
    if (!VALID_PRIMITIVES.has(kind)) {
      const err = `Primitiva inválida '${kind}'.`;
      return { response: { error: err, available: Array.from(VALID_PRIMITIVES) }, summary: err, error: err };
    }
    const pos = isFiniteVec3(args.pos) ? args.pos : [0, 0.6, 0];
    const rot = isFiniteVec3(args.rot) ? args.rot : [0, 0, 0];
    const scale = isFiniteVec3(args.scale) ? args.scale : [1, 1, 1];
    if (scale.some(s => Math.abs(s) < 0.001 || Math.abs(s) > 500)) {
      const err = 'Escala fora dos limites válidos (0.001..500).';
      return { response: { error: err }, summary: err, error: err };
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
          pbr: {
            baseColor: typeof args.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(args.color) ? args.color : '#8E9299',
            roughness: 0.4,
            metalness: 0.25,
            emissive: '#000000',
            emissiveIntensity: 0,
            normalScale: 1,
            opacity: 1,
          },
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
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    store.selectObject(createdId);
    return {
      receiptId,
      changedIds: [createdId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [createdId], name: createdName },
      summary: `Criado ${createdName} (${kind})`,
    };
  }

  if (toolName === 'create_empty') {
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
    return {
      receiptId,
      changedIds: [createdId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [createdId], name: createdName },
      summary: `Grupo Empty ${createdName}`,
    };
  }

  if (toolName === 'add_light') {
    const kind = String(args.kind || 'point') as LightKind;
    if (!VALID_LIGHTS.has(kind)) {
      const err = `Tipo de luz inválido: ${kind}`;
      return { response: { error: err }, summary: err, error: err };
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
    return {
      receiptId,
      changedIds: [createdId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [createdId], name: createdName },
      summary: `Luz ${createdName} (${kind})`,
    };
  }

  if (toolName === 'add_camera') {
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
    return {
      receiptId,
      changedIds: [createdId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [createdId], name: createdName },
      summary: `Câmera ${createdName}`,
    };
  }

  if (toolName === 'delete_object') {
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
    if (!ok) {
      const err = `Objeto '${targetName}' não encontrado.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: removedIds,
      response: { receipt_id: receiptId, ok: true, changed_ids: removedIds },
      summary: `Removido ${targetName}`,
    };
  }

  if (toolName === 'rename_object') {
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
    if (!ok) {
      const err = `Objeto '${oldName}' não encontrado.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [objId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [objId], name: finalName },
      summary: `${oldName} → ${finalName}`,
    };
  }

  if (toolName === 'set_parent') {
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
      return { response: { error: errMsg, available: availableNames() }, summary: errMsg, error: errMsg };
    }
    return {
      receiptId,
      changedIds: [childId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [childId] },
      summary: `${childName} → pai ${parentName || 'Raiz'}`,
    };
  }

  if (toolName === 'set_transform') {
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
      return { response: { error: errMsg, available: availableNames() }, summary: errMsg, error: errMsg };
    }
    return {
      receiptId,
      changedIds: [objId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [objId] },
      summary: `Transformado ${name}`,
    };
  }

  if (toolName === 'duplicate_object') {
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
    if (!ok) {
      const err = `Objeto '${name}' não encontrado.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [createdId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [createdId], name: createdName },
      summary: `Duplicado como ${createdName}`,
    };
  }

  if (toolName === 'group_into_collection') {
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
    return {
      receiptId,
      changedIds,
      response: { receipt_id: receiptId, ok: true, changed_ids: changedIds, collection },
      summary: `${changedIds.length} objetos → ${collection}`,
    };
  }

  if (toolName === 'set_visibility') {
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
    if (!ok) {
      const err = `Objeto '${name}' não encontrado.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [objId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [objId], visible },
      summary: `${name}: ${visible ? 'visível' : 'oculto'}`,
    };
  }

  if (toolName === 'add_modifier') {
    const name = String(args.name || '');
    const modType = String(args.type || '') as ModifierType;
    if (!VALID_MODIFIERS.has(modType)) {
      const err = `Modificador inválido '${modType}'.`;
      return { response: { error: err, available: Array.from(VALID_MODIFIERS) }, summary: err, error: err };
    }
    const levels = clampNum(args.levels, 1, 3, 1);
    const count = clampNum(args.count, 1, 12, 3);
    // Vertex explosion check (< 2M vertices)
    if (modType === 'subdivision' && Math.pow(4, levels) * 100 > MAX_VERTS_LIMIT) {
      const err = 'Limite de 2 milhões de vértices excedido.';
      return { response: { error: err }, summary: err, error: err };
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
    if (!ok) {
      const err = `Objeto '${name}' não encontrado.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [objId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [objId] },
      summary: `Modificador ${modType} em ${name}`,
    };
  }

  if (toolName === 'apply_modifier') {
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
    if (!ok) {
      const err = `Objeto '${name}' não encontrado.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [objId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [objId] },
      summary: `Modificador ${modType} aplicado`,
    };
  }

  if (toolName === 'set_material') {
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
            pbr: {
              baseColor: '#8E9299',
              roughness: 0.4,
              metalness: 0.25,
              emissive: '#000000',
              emissiveIntensity: 0,
              normalScale: 1,
              opacity: 1,
            },
          };
          obj.materialId = matId;
        }
        const pbr = scene.materials[matId].pbr;
        if (typeof args.baseColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(args.baseColor)) {
          pbr.baseColor = args.baseColor;
        }
        if (args.roughness !== undefined) pbr.roughness = clampNum(args.roughness, 0, 1, pbr.roughness);
        if (args.metalness !== undefined) pbr.metalness = clampNum(args.metalness, 0, 1, pbr.metalness);
        if (typeof args.emissive === 'string' && /^#[0-9a-fA-F]{6}$/.test(args.emissive)) {
          pbr.emissive = args.emissive;
        }
        if (args.emissiveIntensity !== undefined) {
          pbr.emissiveIntensity = clampNum(args.emissiveIntensity, 0, 10, pbr.emissiveIntensity);
        }
      },
      { label: `Mixie: material ${name}`, source: 'agent', targetSceneId: targetScene.id }
    );
    if (!ok) {
      const err = `Objeto '${name}' não encontrado.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [objId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [objId] },
      summary: `Material atualizado em ${name}`,
    };
  }

  if (toolName === 'set_world') {
    store.mutateActiveScene(
      scene => {
        if (args.hdri && ['studio', 'night', 'sunset', 'none'].includes(String(args.hdri))) {
          scene.world.hdri = args.hdri as 'studio' | 'night' | 'sunset' | 'none';
        }
        if (typeof args.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(args.color)) {
          scene.world.color = args.color;
        }
        if (args.strength !== undefined) {
          scene.world.strength = clampNum(args.strength, 0.1, 4, scene.world.strength);
        }
      },
      { label: 'Mixie: configurar Mundo', source: 'agent', targetSceneId: targetScene.id }
    );
    return {
      receiptId,
      changedIds: ['world'],
      response: { receipt_id: receiptId, ok: true, changed_ids: ['world'] },
      summary: 'Mundo atualizado',
    };
  }

  if (toolName === 'render_preview') {
    store.setRenderInProgress(true);
    await executionGateDelay(120);
    const dataUrl = store.captureViewportFn?.({ mode: 'material', width: 1280, height: 720 }) ?? null;
    store.setRenderInProgress(false);
    return {
      receiptId,
      changedIds: [],
      response: {
        receipt_id: receiptId,
        ok: true,
        captured: Boolean(dataUrl),
      },
      summary: dataUrl ? 'Preview PNG renderizado' : 'Preview concluído',
    };
  }

  if (toolName === 'undo_last_agent_action') {
    store.undo();
    return {
      receiptId,
      changedIds: [],
      response: { receipt_id: receiptId, ok: true },
      summary: 'Última ação desfeita',
    };
  }

  // PHASE 2: PAINT & BAKE TOOLS
  if (toolName === 'create_layered_material') {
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
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [objId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [objId], resolution: res },
      summary: `Material em camadas (${res}px) em ${objName}`,
    };
  }

  if (toolName === 'paint_layer_add') {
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
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [objId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [objId], material_id: matId },
      summary: `Camada '${layerName}' adicionada em ${objName}`,
    };
  }

  if (toolName === 'paint_layer_update') {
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
      const err = `Camada '${layerName}' em '${objName}' não encontrada.`;
      return { response: { error: err }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [objId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [objId] },
      summary: `Camada '${layerName}' atualizada`,
    };
  }

  if (toolName === 'paint_layer_remove') {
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
      const err = `Camada '${layerName}' não encontrada.`;
      return { response: { error: err }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [objId],
      response: { receipt_id: receiptId, ok: true, changed_ids: [objId] },
      summary: `Camada '${layerName}' removida`,
    };
  }

  if (toolName === 'bake_material') {
    const objName = String(args.object_name || '');
    const res = ([1024, 2048, 4096].includes(Number(args.resolution)) ? Number(args.resolution) : 1024) as 1024 | 2048 | 4096;
    const target = findObjectByNameOrId(targetScene, objName);
    const mat = target?.materialId ? targetScene.materials[target.materialId] : undefined;
    if (!target || !mat) {
      const err = `Objeto/material '${objName}' não encontrado.`;
      return { response: { error: err }, summary: err, error: err };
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
    return {
      receiptId,
      changedIds: [target.id],
      response: { receipt_id: receiptId, ok: true, changed_ids: [target.id], resolution: res },
      summary: `Bake PBR ${res}px concluído em ${objName}`,
    };
  }

  // PHASE 3 & 4: IMAGE & 3D GENERATION TOOLS
  if (toolName === 'generate_image') {
    const prompt = String(args.prompt || '');
    const resp = await fetch('/api/llm/image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, model: settings.llm.imageModel, aspectRatio: '1:1' }),
    });
    const data = (await resp.json()) as { imageDataUrl?: string; error?: string };
    if (!resp.ok || !data.imageDataUrl) {
      const err = data.error || 'Falha ao gerar imagem';
      return { response: { error: err }, summary: err, error: err };
    }
    const changed: string[] = [];
    if (typeof args.apply_to_object === 'string' && args.apply_to_object.trim()) {
      const obj = findObjectByNameOrId(targetScene, args.apply_to_object);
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
    return {
      receiptId,
      changedIds: changed,
      response: { receipt_id: receiptId, ok: true, changed_ids: changed, image_data_url: data.imageDataUrl },
      summary: `Imagem gerada e adicionada ao Moodboard`,
    };
  }

  if (toolName === 'generate_3d_from_text') {
    const prompt = String(args.prompt || '');
    const payload = await GeminiReliefProvider.textTo3D!(prompt);
    const created = store.addCustomMeshObject({
      ...payload,
      name: typeof args.name === 'string' && args.name.trim() ? args.name.trim() : payload.name,
    });
    return {
      receiptId,
      changedIds: [created.id],
      response: { receipt_id: receiptId, ok: true, changed_ids: [created.id], name: created.name, note: payload.note },
      summary: `Malha 2.5D '${created.name}' gerada na cena`,
    };
  }

  if (toolName === 'generate_3d_from_image') {
    const imgUrl = String(args.image_data_url || '');
    const payload = await GeminiReliefProvider.imageTo3D!([imgUrl], {
      prompt: typeof args.name === 'string' ? args.name : undefined,
    });
    const created = store.addCustomMeshObject({
      ...payload,
      name: typeof args.name === 'string' && args.name.trim() ? args.name.trim() : payload.name,
    });
    return {
      receiptId,
      changedIds: [created.id],
      response: { receipt_id: receiptId, ok: true, changed_ids: [created.id], name: created.name },
      summary: `Malha 2.5D '${created.name}' extraída da imagem`,
    };
  }

  // PHASE 5: UV TOOL
  if (toolName === 'unwrap_uv') {
    const objName = String(args.object_name || '');
    const method = (['box', 'angle', 'planar', 'cylindrical', 'spherical'].includes(String(args.method))
      ? String(args.method)
      : 'box') as UnwrapMethod;
    const obj = findObjectByNameOrId(targetScene, objName);
    if (!obj || obj.type !== 'MESH') {
      const err = `Malha '${objName}' não encontrada.`;
      return { response: { error: err }, summary: err, error: err };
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
    return {
      receiptId,
      changedIds: [obj.id],
      response: { receipt_id: receiptId, ok: true, changed_ids: [obj.id], method },
      summary: `UV Unwrap (${method}) aplicado em ${objName}`,
    };
  }

  // PHASE 6: DIRECTOR CAMERA TOOLS
  if (toolName === 'add_shot') {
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
    return {
      receiptId,
      changedIds: [shot.id],
      response: { receipt_id: receiptId, ok: true, changed_ids: [shot.id], focal_length_mm: focal },
      summary: `Shot '${name}' (${focal}mm) criado`,
    };
  }

  if (toolName === 'set_focal_length') {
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
    return {
      receiptId,
      changedIds: shotId ? [shotId] : [],
      response: { receipt_id: receiptId, ok: true, focal_length_mm: focal },
      summary: `Lente ajustada para ${focal}mm`,
    };
  }

  if (toolName === 'add_camera_move') {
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
    return {
      receiptId,
      changedIds: keyId ? [keyId] : [],
      response: { receipt_id: receiptId, ok: true, time_sec: timeSec },
      summary: `Keyframe de câmera adicionado em ${timeSec}s`,
    };
  }

  if (toolName === 'set_dof') {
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
    return {
      receiptId,
      changedIds: ['dof'],
      response: { receipt_id: receiptId, ok: true, enabled, aperture, focus_distance: focusDistance },
      summary: `DOF ${enabled ? `ativo (f/${aperture})` : 'desativado'}`,
    };
  }

  if (toolName === 'render_shot') {
    store.setRenderInProgress(true);
    await executionGateDelay(100);
    const dataUrl = store.captureViewportFn?.({ mode: 'material', width: 1280, height: 720 }) ?? null;
    store.setRenderInProgress(false);
    return {
      receiptId,
      changedIds: [],
      response: { receipt_id: receiptId, ok: true, captured: Boolean(dataUrl) },
      summary: 'Render do shot concluído',
    };
  }

  if (toolName === 'apply_transform') {
    const name = String(args.name || '');
    const obj = findObjectByNameOrId(targetScene, name);
    if (!obj) {
      const err = `Objeto '${name}' não encontrado.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    const ok = store.applyObjectTransform(obj.id);
    if (!ok) {
      const err = `Não foi possível aplicar transformações em '${name}'.`;
      return { response: { error: err }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [obj.id],
      response: { receipt_id: receiptId, ok: true, changed_ids: [obj.id] },
      summary: `Escala/Rotação aplicadas em ${obj.name}`,
    };
  }

  if (toolName === 'create_animation') {
    const name = String(args.object_name || '');
    const preset = String(args.preset || 'rotate');
    const dur = Math.max(24, Math.min(240, Number(args.duration_frames) || 96));
    const obj = findObjectByNameOrId(targetScene, name);
    if (!obj) {
      const err = `Objeto '${name}' não encontrado.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }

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

    return {
      receiptId,
      changedIds: [obj.id],
      response: { receipt_id: receiptId, ok: true, preset, keyframes: keyframes.length, duration_frames: dur },
      summary: `Animação '${preset}' criada em ${obj.name} (${dur} frames)`,
    };
  }

  if (toolName === 'setup_rig_guides') {
    const name = String(args.object_name || '');
    const obj = findObjectByNameOrId(targetScene, name);
    if (!obj || obj.type !== 'MESH') {
      const err = `Malha '${name}' não encontrada.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    store.initJointGuides(obj.id);
    return {
      receiptId,
      changedIds: [obj.id],
      response: { receipt_id: receiptId, ok: true, object: obj.name },
      summary: `Guias de articulação criadas em ${obj.name}`,
    };
  }

  if (toolName === 'generate_rig_from_guides') {
    const name = String(args.object_name || '');
    const obj = findObjectByNameOrId(targetScene, name);
    if (!obj || obj.type !== 'MESH') {
      const err = `Malha '${name}' não encontrada.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    const ok = store.generateRigFromGuides(obj.id);
    if (!ok) {
      const err = `Não foi possível gerar esqueleto para '${obj.name}'.`;
      return { response: { error: err }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [obj.id],
      response: { receipt_id: receiptId, ok: true, object: obj.name },
      summary: `Esqueleto e Bone Collections gerados em ${obj.name}`,
    };
  }

  if (toolName === 'set_ik_target') {
    const name = String(args.object_name || '');
    const limb = String(args.limb || '') as RigLimbId;
    if (!['armL', 'armR', 'legL', 'legR'].includes(limb)) {
      const err = `Membro inválido '${limb}'. Use armL, armR, legL ou legR.`;
      return { response: { error: err }, summary: err, error: err };
    }
    if (!isFiniteVec3(args.target_delta)) {
      const err = 'target_delta deve ser [x, y, z] finito.';
      return { response: { error: err }, summary: err, error: err };
    }
    const obj = findObjectByNameOrId(targetScene, name);
    if (!obj || !obj.rig) {
      const err = `Objeto rigged '${name}' não encontrado.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    const poleDeg = args.pole_angle_deg !== undefined ? clampNum(args.pole_angle_deg, -180, 180, 0) : undefined;
    store.setLimbIkFk(obj.id, limb, 1, poleDeg);
    const ok = store.applyTwoBoneIK(obj.id, limb, args.target_delta);
    if (!ok) {
      const err = `Ossos do membro '${limb}' não encontrados em '${obj.name}'.`;
      return { response: { error: err }, summary: err, error: err };
    }
    return {
      receiptId,
      changedIds: [obj.id],
      response: { receipt_id: receiptId, ok: true, limb, target_delta: args.target_delta, pole_angle_deg: poleDeg },
      summary: `IK aplicado em ${obj.name} (${limb})`,
    };
  }

    if (toolName === 'pack_uv_islands') {
    const name = String(args.object_name || '');
    const obj = findObjectByNameOrId(targetScene, name);
    if (!obj || obj.type !== 'MESH') {
      const err = `Malha '${name}' não encontrada.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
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

    return {
      receiptId,
      changedIds: [obj.id],
      response: { receipt_id: receiptId, ok: true, margin },
      summary: `Ilhas UV empacotadas em ${obj.name} (margem ${margin})`,
    };
  }

  if (toolName === 'apply_rigify_preset') {
    const name = String(args.object_name || '');
    const preset = String(args.preset || 'walk') as 'idle' | 'walk' | 'run' | 'jump';
    const obj = findObjectByNameOrId(targetScene, name);
    if (!obj || !obj.rig) {
      const err = `Objeto rigged '${name}' não encontrado.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    store.applyRigifyAnimationPreset(obj.id, preset);
    return {
      receiptId,
      changedIds: [obj.id],
      response: { receipt_id: receiptId, ok: true, preset },
      summary: `Ciclo '${preset}' aplicado em ${obj.name} (Action Slot Blender 5.3)`,
    };
  }

  if (toolName === 'apply_foot_lock') {
    const name = String(args.object_name || '');
    const obj = findObjectByNameOrId(targetScene, name);
    if (!obj || obj.type !== 'MESH') {
      const err = `Malha '${name}' não encontrada.`;
      return { response: { error: err, available: availableNames() }, summary: err, error: err };
    }
    const floorY = clampNum(args.floor_y, -100, 100, 0);
    const geo = buildBufferGeometryFromSpec(obj);
    applyFootLockClamp(geo, floorY);
    const pos = Array.from((geo.getAttribute('position')?.array as Float32Array) || []);
    const idxAttr = geo.getIndex();
    const idx = idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : undefined;
    geo.dispose();

    store.mutateActiveScene(
      sc => {
        const o = sc.objects[obj.id];
        if (!o) return false;
        o.geometry = {
          ...(o.geometry || { kind: 'custom' }),
          kind: o.geometry?.kind || 'custom',
          customPositions: pos,
          indices: o.geometry?.indices || idx,
        };
      },
      { label: `Mixie: foot lock (Y=${floorY})`, source: 'agent', targetSceneId: targetScene.id }
    );

    return {
      receiptId,
      changedIds: [obj.id],
      response: { receipt_id: receiptId, ok: true, floor_y: floorY },
      summary: `Foot Lock aplicado em ${obj.name} (Y=${floorY})`,
    };
  }

  if (toolName === 'export_blender_53') {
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
    return {
      receiptId,
      changedIds: [],
      response: { receipt_id: receiptId, ok: true, script_bytes: pyScript.length },
      summary: `Script Python Blender 5.3+ exportado (${pyScript.length} bytes)`,
    };
  }

  const unknownErr = `Ferramenta desconhecida: ${toolName}`;
  return { response: { error: unknownErr }, summary: unknownErr, error: unknownErr };
}

export function resolveCurrentAgentScene() {
  return getActiveScene(useProjectStore.getState().project);
}





