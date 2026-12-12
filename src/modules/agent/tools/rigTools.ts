import { findObjectByNameOrId } from '../../../store/projectStore';
import type { RigLimbId } from '../../../store/types';
import { buildBufferGeometryFromSpec } from '../../../lib/threeMeshBuilder';
import { applyFootLockClamp, validateHumanoidRig } from '../../animation/riggingEngine';
import { packUvIslands, unwrapGeometry } from '../../uv-editor/uvAlgorithms';
import { errorResult, receiptResult, notFoundErr, clampNum, isFiniteVec3, type ToolContext } from './context';
import type { ExecutedToolResult } from '../executorTypes';

/**
 * Agrupa & Prepara Personagem para Rig: mescla as partes multi-parte em uma malha
 * contínua (Material Slots + UVs preservados), normaliza origem/solo e prepara
 * guias + esqueleto DEF com Bone Collections para animação coesa.
 */
export function handlePrepareCharacterForRig(ctx: ToolContext): ExecutedToolResult {
  const { args, store } = ctx;

  const requested = Array.isArray(args.object_names)
    ? args.object_names.map(String).filter(Boolean)
    : undefined;
  const objectIds = requested
    ?.map(name => findObjectByNameOrId(ctx.targetScene, name)?.id)
    .filter((id): id is string => Boolean(id));

  const merged = store.mergeCharacterPartsForRig({ objectIds });
  if (!merged.ok || !merged.objectId) {
    return errorResult(merged.error || 'Falha ao agrupar as partes do personagem.');
  }

  const objectId = merged.objectId;
  const finalName = typeof args.name === 'string' && args.name.trim() ? args.name.trim() : null;
  if (finalName && finalName !== merged.objectName) {
    store.renameObjectById(objectId, finalName);
  }

  store.initJointGuides(objectId);

  const generateRig = args.generate_rig === undefined ? true : Boolean(args.generate_rig);
  let rigInfo: { ok: boolean; issues: string[]; rolesMissing: string[] } | null = null;
  if (generateRig) {
    store.generateRigFromGuides(objectId);
    const obj = store.project.scenes
      .find(s => s.id === ctx.targetScene.id)
      ?.objects[objectId];
    if (obj?.rig) {
      const validation = validateHumanoidRig(obj.rig.bones);
      rigInfo = {
        ok: validation.ok,
        issues: validation.issues,
        rolesMissing: validation.rolesMissing,
      };
    }
  }

  const finalNameForSummary = finalName || merged.objectName || objectId;
  const summary = rigInfo
    ? `Personagem '${finalNameForSummary}' preparado: ${merged.mergedCount} partes mescladas, ${merged.materialSlotCount} material slots, esqueleto ${rigInfo.ok ? 'validado' : 'com avisos'}.`
    : `Personagem '${finalNameForSummary}' mesclado em malha única (${merged.materialSlotCount} material slots) e normalizado para rig.`;

  if (rigInfo && !rigInfo.ok) {
    return {
      receiptId: ctx.receiptId,
      changedIds: [objectId],
      response: {
        receipt_id: ctx.receiptId,
        ok: true,
        object_id: objectId,
        merged_parts: merged.mergedCount,
        material_slots: merged.materialSlotCount,
        height: merged.height,
        rig_valid: false,
        rig_issues: rigInfo.issues,
        roles_missing: rigInfo.rolesMissing,
      },
      summary,
      error: rigInfo.issues.join(' ') || 'Rig incompleto.',
    };
  }

  return receiptResult(
    ctx,
    [objectId],
    {
      object_id: objectId,
      merged_parts: merged.mergedCount,
      material_slots: merged.materialSlotCount,
      height: merged.height,
      rig_valid: rigInfo?.ok ?? false,
    },
    summary
  );
}

export function handleSetupRigGuides(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.object_name || '');
  const obj = findObjectByNameOrId(targetScene, name);
  if (!obj || obj.type !== 'MESH') {
    return errorResult(`Malha '${name}' não encontrada.`);
  }
  store.initJointGuides(obj.id);
  return receiptResult(ctx, [obj.id], { object: obj.name }, `Guias de articulação criadas em ${obj.name}`);
}

export function handleGenerateRigFromGuides(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.object_name || '');
  const obj = findObjectByNameOrId(targetScene, name);
  if (!obj || obj.type !== 'MESH') {
    return errorResult(`Malha '${name}' não encontrada.`);
  }
  const ok = store.generateRigFromGuides(obj.id);
  if (!ok) {
    return errorResult(`Não foi possível gerar esqueleto para '${obj.name}'.`);
  }
  return receiptResult(ctx, [obj.id], { object: obj.name }, `Esqueleto e Bone Collections gerados em ${obj.name}`);
}

export function handleSetIkTarget(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.object_name || '');
  const limb = String(args.limb || '') as RigLimbId;
  if (!['armL', 'armR', 'legL', 'legR'].includes(limb)) {
    return errorResult(`Membro inválido '${limb}'. Use armL, armR, legL ou legR.`);
  }
  if (!isFiniteVec3(args.target_delta)) {
    return errorResult('target_delta deve ser [x, y, z] finito.');
  }
  const obj = findObjectByNameOrId(targetScene, name);
  if (!obj || !obj.rig) {
    return notFoundErr(ctx, name);
  }
  const poleDeg = args.pole_angle_deg !== undefined ? clampNum(args.pole_angle_deg, -180, 180, 0) : undefined;
  store.setLimbIkFk(obj.id, limb, 1, poleDeg);
  const ok = store.applyTwoBoneIK(obj.id, limb, args.target_delta);
  if (!ok) {
    return errorResult(`Ossos do membro '${limb}' não encontrados em '${obj.name}'.`);
  }
  return receiptResult(ctx, [obj.id], { limb, target_delta: args.target_delta, pole_angle_deg: poleDeg }, `IK aplicado em ${obj.name} (${limb})`);
}

export function handleApplyRigifyPreset(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.object_name || '');
  const preset = String(args.preset || 'walk') as 'idle' | 'walk' | 'run' | 'jump';
  const obj = findObjectByNameOrId(targetScene, name);
  if (!obj || !obj.rig) {
    return notFoundErr(ctx, name);
  }
  store.applyRigifyAnimationPreset(obj.id, preset);
  return receiptResult(ctx, [obj.id], { preset }, `Ciclo '${preset}' aplicado em ${obj.name} (Action Slot Blender 5.3)`);
}

export function handleApplyFootLock(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  const name = String(args.object_name || '');
  const obj = findObjectByNameOrId(targetScene, name);
  if (!obj || obj.type !== 'MESH') {
    return errorResult(`Malha '${name}' não encontrada.`);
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

  return receiptResult(ctx, [obj.id], { floor_y: floorY }, `Foot Lock aplicado em ${obj.name} (Y=${floorY})`);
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

  return receiptResult(ctx, [obj.id], { margin }, `Ilhas UV empacotadas em ${obj.name} (margem ${margin})`);
}
