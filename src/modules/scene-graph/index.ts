import type { Scene, SceneObject } from '../../store/types';
import { findObjectByNameOrId } from '../../store/projectStore';

export interface GraphNode {
  id: string;
  name: string;
  type: SceneObject['type'];
  coll: string;
  root: boolean;
}

export type GraphEdge = ['parent_of', string, string];

export function getGraph(scene: Scene): { nodes: GraphNode[]; edges: GraphEdge[]; scene_name: string; session_id: string } {
  const nodes: GraphNode[] = Object.values(scene.objects).map(obj => ({
    id: obj.id,
    name: obj.name,
    type: obj.type,
    coll: obj.collection,
    root: obj.parentId === null,
  }));

  const edges: GraphEdge[] = [];
  for (const obj of Object.values(scene.objects)) {
    if (obj.parentId && scene.objects[obj.parentId]) {
      edges.push(['parent_of', scene.objects[obj.parentId].name, obj.name]);
    }
  }

  return {
    scene_name: scene.name,
    session_id: scene.sessionId,
    nodes,
    edges,
  };
}

export function sceneGraphSummary(scene: Scene) {
  const all = Object.values(scene.objects);
  const byType: Record<string, number> = {};
  for (const o of all) {
    byType[o.type] = (byType[o.type] || 0) + 1;
  }
  return {
    scene_name: scene.name,
    session_id: scene.sessionId,
    total_objects: all.length,
    by_type: byType,
    collections: scene.collections,
    root_names: scene.rootIds.map(id => scene.objects[id]?.name).filter(Boolean),
    materials_count: Object.keys(scene.materials).length,
    world: scene.world,
    render: scene.render,
  };
}

export function getRootNames(scene: Scene): string[] {
  return scene.rootIds.map(id => scene.objects[id]?.name).filter((n): n is string => Boolean(n));
}

export function getChildrenNames(scene: Scene, nameOrId: string): { ok: true; children: string[] } | { ok: false; error: string; available: string[] } {
  const target = findObjectByNameOrId(scene, nameOrId);
  if (!target) {
    return {
      ok: false,
      error: `Objeto '${nameOrId}' não encontrado.`,
      available: Object.values(scene.objects).map(o => o.name),
    };
  }
  const kids = Object.values(scene.objects)
    .filter(o => o.parentId === target.id)
    .map(o => o.name);
  return { ok: true, children: kids };
}

export function getDescendantsNames(scene: Scene, nameOrId: string): { ok: true; descendants: string[] } | { ok: false; error: string; available: string[] } {
  const target = findObjectByNameOrId(scene, nameOrId);
  if (!target) {
    return {
      ok: false,
      error: `Objeto '${nameOrId}' não encontrado.`,
      available: Object.values(scene.objects).map(o => o.name),
    };
  }
  const result: string[] = [];
  const queue: string[] = [target.id];
  const visited = new Set<string>([target.id]);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const obj of Object.values(scene.objects)) {
      if (obj.parentId === cur && !visited.has(obj.id)) {
        visited.add(obj.id);
        result.push(obj.name);
        queue.push(obj.id);
      }
    }
  }
  return { ok: true, descendants: result };
}

export function getAncestorsNames(scene: Scene, nameOrId: string): { ok: true; ancestors: string[] } | { ok: false; error: string; available: string[] } {
  const target = findObjectByNameOrId(scene, nameOrId);
  if (!target) {
    return {
      ok: false,
      error: `Objeto '${nameOrId}' não encontrado.`,
      available: Object.values(scene.objects).map(o => o.name),
    };
  }
  const ancestors: string[] = [];
  let cur: SceneObject | undefined = target.parentId ? scene.objects[target.parentId] : undefined;
  const guard = new Set<string>();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    ancestors.push(cur.name);
    cur = cur.parentId ? scene.objects[cur.parentId] : undefined;
  }
  return { ok: true, ancestors };
}

export function describeObject(scene: Scene, nameOrId: string) {
  const target = findObjectByNameOrId(scene, nameOrId);
  if (!target) {
    return {
      error: `Objeto '${nameOrId}' não encontrado.`,
      available: Object.values(scene.objects).map(o => o.name),
    };
  }
  const mat = target.materialId ? scene.materials[target.materialId] : undefined;
  const children = Object.values(scene.objects)
    .filter(o => o.parentId === target.id)
    .map(o => o.name);
  const parentName = target.parentId ? scene.objects[target.parentId]?.name ?? null : null;

  const [sx, sy, sz] = target.transform.scale;
  const [px, py, pz] = target.transform.pos;
  const half = [0.6 * Math.abs(sx), 0.6 * Math.abs(sy), 0.6 * Math.abs(sz)];

  return {
    id: target.id,
    name: target.name,
    type: target.type,
    collection: target.collection,
    parent: parentName,
    children,
    visible: target.visible,
    locked: target.locked,
    transform: target.transform,
    bounding_box_world: {
      min: [Number((px - half[0]).toFixed(3)), Number((py - half[1]).toFixed(3)), Number((pz - half[2]).toFixed(3))],
      max: [Number((px + half[0]).toFixed(3)), Number((py + half[1]).toFixed(3)), Number((pz + half[2]).toFixed(3))],
    },
    geometry: target.geometry
      ? { kind: target.geometry.kind, primitive: target.geometry.primitive }
      : null,
    material: mat ? { name: mat.name, mode: mat.mode, pbr: mat.pbr } : null,
    light: target.light ?? null,
    camera: target.camera ?? null,
    modifiers: target.modifiers.map(m => ({ id: m.id, type: m.type, enabled: m.enabled, params: m.params })),
  };
}
