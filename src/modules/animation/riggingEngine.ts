import * as THREE from 'three';
import type {
  BoneCollectionSpec,
  BoneNode,
  JointGuideMarker,
  ObjectKeyframe,
  ObjectTransform,
  Scene,
  SceneObject,
} from '../../store/types';

export type RigPreset = 'rigify-human' | 'humanoid' | 'rigify-quadruped' | 'spine' | 'arm';
export type RigifyAnimPreset = 'idle' | 'walk' | 'run' | 'jump' | 'wave';

export const DEFAULT_BONE_COLLECTIONS: BoneCollectionSpec[] = [
  { id: 'col_spine', name: 'Spine / Torso', visible: true },
  { id: 'col_arms', name: 'Arms (IK/FK)', visible: true },
  { id: 'col_legs', name: 'Legs (IK/FK)', visible: true },
  { id: 'col_def', name: 'DEF (Deform)', visible: true },
];

export function inferBoneCollection(boneName: string): string {
  const n = boneName.toLowerCase();
  if (n.includes('arm') || n.includes('shoulder') || n.includes('hand') || n.includes('braco') || n.includes('clav') || n.includes('elbow') || n.includes('wrist')) {
    return 'col_arms';
  }
  if (n.includes('thigh') || n.includes('shin') || n.includes('foot') || n.includes('leg') || n.includes('coxa') || n.includes('canela') || n.includes('knee') || n.includes('ankle')) {
    return 'col_legs';
  }
  if (n.includes('spine') || n.includes('hips') || n.includes('quadril') || n.includes('coluna') || n.includes('peito') || n.includes('head') || n.includes('cabeca') || n.includes('neck') || n.includes('tail')) {
    return 'col_spine';
  }
  return 'col_def';
}

export function generateDefaultJointGuides(geo: THREE.BufferGeometry): JointGuideMarker[] {
  geo.computeBoundingBox();
  const box = geo.boundingBox || new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.3), new THREE.Vector3(0.5, 1.8, 0.3));
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const sx = Math.max(size.x, 0.35);
  const sy = Math.max(size.y, 0.5);
  const minY = box.min.y;
  const cx = center.x;
  const cz = center.z;

  return [
    { id: 'g_hips', label: 'Quadril', boneName: 'DEF-spine', parentGuideId: null, pos: [cx, minY + sy * 0.49, cz], side: 'center', collection: 'col_spine' },
    { id: 'g_chest', label: 'Peito', boneName: 'DEF-spine.003', parentGuideId: 'g_hips', pos: [cx, minY + sy * 0.72, cz], side: 'center', collection: 'col_spine' },
    { id: 'g_head', label: 'Cabeça', boneName: 'DEF-spine.006', parentGuideId: 'g_chest', pos: [cx, minY + sy * 0.9, cz], side: 'center', collection: 'col_spine' },

    { id: 'g_sh_l', label: 'Ombro E', boneName: 'DEF-upper_arm.L', parentGuideId: 'g_chest', pos: [cx - sx * 0.14, minY + sy * 0.78, cz], side: 'L', mirrorId: 'g_sh_r', collection: 'col_arms' },
    { id: 'g_el_l', label: 'Cotovelo E', boneName: 'DEF-forearm.L', parentGuideId: 'g_sh_l', pos: [cx - sx * 0.28, minY + sy * 0.78, cz], side: 'L', mirrorId: 'g_el_r', collection: 'col_arms' },
    { id: 'g_ha_l', label: 'Pulso E', boneName: 'DEF-hand.L', parentGuideId: 'g_el_l', pos: [cx - sx * 0.42, minY + sy * 0.78, cz], side: 'L', mirrorId: 'g_ha_r', collection: 'col_arms' },

    { id: 'g_sh_r', label: 'Ombro D', boneName: 'DEF-upper_arm.R', parentGuideId: 'g_chest', pos: [cx + sx * 0.14, minY + sy * 0.78, cz], side: 'R', mirrorId: 'g_sh_l', collection: 'col_arms' },
    { id: 'g_el_r', label: 'Cotovelo D', boneName: 'DEF-forearm.R', parentGuideId: 'g_sh_r', pos: [cx + sx * 0.28, minY + sy * 0.78, cz], side: 'R', mirrorId: 'g_el_l', collection: 'col_arms' },
    { id: 'g_ha_r', label: 'Pulso D', boneName: 'DEF-hand.R', parentGuideId: 'g_el_r', pos: [cx + sx * 0.42, minY + sy * 0.78, cz], side: 'R', mirrorId: 'g_ha_l', collection: 'col_arms' },

    { id: 'g_th_l', label: 'Coxa E', boneName: 'DEF-thigh.L', parentGuideId: 'g_hips', pos: [cx - sx * 0.09, minY + sy * 0.45, cz], side: 'L', mirrorId: 'g_th_r', collection: 'col_legs' },
    { id: 'g_kn_l', label: 'Joelho E', boneName: 'DEF-shin.L', parentGuideId: 'g_th_l', pos: [cx - sx * 0.09, minY + sy * 0.24, cz], side: 'L', mirrorId: 'g_kn_r', collection: 'col_legs' },
    { id: 'g_ft_l', label: 'Tornozelo E', boneName: 'DEF-foot.L', parentGuideId: 'g_kn_l', pos: [cx - sx * 0.09, minY + sy * 0.05, cz + 0.04], side: 'L', mirrorId: 'g_ft_r', collection: 'col_legs' },

    { id: 'g_th_r', label: 'Coxa D', boneName: 'DEF-thigh.R', parentGuideId: 'g_hips', pos: [cx + sx * 0.09, minY + sy * 0.45, cz], side: 'R', mirrorId: 'g_th_l', collection: 'col_legs' },
    { id: 'g_kn_r', label: 'Joelho D', boneName: 'DEF-shin.R', parentGuideId: 'g_th_r', pos: [cx + sx * 0.09, minY + sy * 0.24, cz], side: 'R', mirrorId: 'g_kn_l', collection: 'col_legs' },
    { id: 'g_ft_r', label: 'Tornozelo D', boneName: 'DEF-foot.R', parentGuideId: 'g_kn_r', pos: [cx + sx * 0.09, minY + sy * 0.05, cz + 0.04], side: 'R', mirrorId: 'g_ft_l', collection: 'col_legs' },
  ];
}

export function generateBonesFromGuides(guides: JointGuideMarker[]): BoneNode[] {
  const byId = new Map(guides.map(g => [g.id, g]));
  const childMap = new Map<string, JointGuideMarker[]>();
  guides.forEach(g => {
    if (g.parentGuideId) {
      const arr = childMap.get(g.parentGuideId) || [];
      arr.push(g);
      childMap.set(g.parentGuideId, arr);
    }
  });

  return guides.map(g => {
    const kids = childMap.get(g.id) || [];
    let length = 0.14;
    if (kids.length > 0) {
      const dx = kids[0].pos[0] - g.pos[0];
      const dy = kids[0].pos[1] - g.pos[1];
      const dz = kids[0].pos[2] - g.pos[2];
      length = Math.max(0.05, Math.hypot(dx, dy, dz));
    } else if (g.parentGuideId && byId.has(g.parentGuideId)) {
      length = 0.1;
    }
    return {
      id: g.id.replace(/^g_/, 'b_'),
      name: g.boneName,
      parentBoneId: g.parentGuideId ? g.parentGuideId.replace(/^g_/, 'b_') : null,
      restPos: [...g.pos] as [number, number, number],
      pos: [0, 0, 0],
      rot: [0, 0, 0],
      scale: [1, 1, 1],
      length,
      collection: g.collection || inferBoneCollection(g.boneName),
    };
  });
}

export type BoneRole =
  | 'hips'
  | 'spine'
  | 'chest'
  | 'head'
  | 'upperArmL'
  | 'forearmL'
  | 'handL'
  | 'upperArmR'
  | 'forearmR'
  | 'handR'
  | 'thighL'
  | 'shinL'
  | 'footL'
  | 'thighR'
  | 'shinR'
  | 'footR';

/** Papéis anatômicos obrigatórios de um rig humanóide completo. */
export const REQUIRED_BONE_ROLES: BoneRole[] = [
  'hips', 'chest', 'head',
  'upperArmL', 'forearmL', 'handL',
  'upperArmR', 'forearmR', 'handR',
  'thighL', 'shinL', 'footL',
  'thighR', 'shinR', 'footR',
];

const BONE_ROLE_PATTERNS: Array<{ role: BoneRole; test: (id: string, name: string) => boolean }> = [
  { role: 'hips', test: (_id, n) => n === 'def-spine' || n.includes('hips') || n.includes('quadril') },
  { role: 'chest', test: (_id, n) => n.includes('spine.003') || n.includes('chest') || n.includes('peito') },
  { role: 'head', test: (_id, n) => n.includes('spine.006') || n.includes('head') || n.includes('cabeca') },
  { role: 'spine', test: (_id, n) => n.includes('spine.001') || n.includes('spine1') },
  { role: 'upperArmL', test: (_id, n) => n.includes('upper_arm.l') || n.includes('upper_arm_l') },
  { role: 'forearmL', test: (_id, n) => n.includes('forearm.l') || n.includes('forearm_l') },
  { role: 'handL', test: (_id, n) => n === 'def-hand.l' || n.includes('hand.l') || n.includes('hand_l') },
  { role: 'upperArmR', test: (_id, n) => n.includes('upper_arm.r') || n.includes('upper_arm_r') },
  { role: 'forearmR', test: (_id, n) => n.includes('forearm.r') || n.includes('forearm_r') },
  { role: 'handR', test: (_id, n) => n === 'def-hand.r' || n.includes('hand.r') || n.includes('hand_r') },
  { role: 'thighL', test: (_id, n) => n.includes('thigh.l') || n.includes('thigh_l') || n.includes('coxa_e') },
  { role: 'shinL', test: (_id, n) => n.includes('shin.l') || n.includes('shin_l') || n.includes('canela_e') },
  { role: 'footL', test: (_id, n) => n.includes('foot.l') || n.includes('foot_l') },
  { role: 'thighR', test: (_id, n) => n.includes('thigh.r') || n.includes('thigh_r') || n.includes('coxa_d') },
  { role: 'shinR', test: (_id, n) => n.includes('shin.r') || n.includes('shin_r') || n.includes('canela_d') },
  { role: 'footR', test: (_id, n) => n.includes('foot.r') || n.includes('foot_r') },
];

/** Mapeia cada papel anatômico para o id do osso correspondente (ou `null`). */
export function resolveBoneRoles(bones: BoneNode[]): Record<BoneRole, string | null> {
  const roles = {} as Record<BoneRole, string | null>;
  for (const { role, test } of BONE_ROLE_PATTERNS) {
    const bone = bones.find(b => test(b.id.toLowerCase(), b.name.toLowerCase()));
    roles[role] = bone ? bone.id : null;
  }
  return roles;
}

export function findBoneForRole(bones: BoneNode[], role: BoneRole): BoneNode | undefined {
  const boneId = resolveBoneRoles(bones)[role];
  return boneId ? bones.find(b => b.id === boneId) : undefined;
}

export interface HumanoidRigValidation {
  ok: boolean;
  issues: string[];
  rolesMissing: string[];
}

/**
 * Valida a coesão de um esqueleto humanóide: ids únicos, exatamente uma raiz,
 * nenhuma referência a pai inexistente, sem ciclos e todos os papéis presentes.
 */
export function validateHumanoidRig(bones: BoneNode[]): HumanoidRigValidation {
  const issues: string[] = [];
  if (!bones || bones.length === 0) {
    return {
      ok: false,
      issues: ['Esqueleto vazio: nenhum osso encontrado.'],
      rolesMissing: [...REQUIRED_BONE_ROLES],
    };
  }

  const byId = new Map<string, BoneNode>();
  for (const b of bones) {
    if (byId.has(b.id)) issues.push(`Osso duplicado: id "${b.id}" repetido.`);
    byId.set(b.id, b);
  }

  for (const b of bones) {
    if (b.parentBoneId && !byId.has(b.parentBoneId)) {
      issues.push(`Hierarquia fragmentada: osso "${b.name}" referencia pai inexistente "${b.parentBoneId}".`);
    }
  }

  const roots = bones.filter(b => !b.parentBoneId);
  if (roots.length !== 1) {
    issues.push(`Hierarquia fragmentada: esperada exatamente 1 raiz, encontrados ${roots.length}.`);
  }

  for (const b of bones) {
    const seen = new Set<string>();
    let cursor: BoneNode | undefined = b;
    while (cursor?.parentBoneId) {
      if (seen.has(cursor.id)) {
        issues.push(`Hierarquia fragmentada: ciclo detectado a partir do osso "${b.name}".`);
        break;
      }
      seen.add(cursor.id);
      cursor = byId.get(cursor.parentBoneId);
      if (!cursor) break;
    }
  }

  const roles = resolveBoneRoles(bones);
  const rolesMissing = REQUIRED_BONE_ROLES.filter(r => !roles[r]);
  for (const role of rolesMissing) {
    issues.push(`Papel obrigatório ausente: ${role}.`);
  }

  return { ok: issues.length === 0, issues, rolesMissing };
}

/**
 * Heuristic check to detect whether an unrigged imported mesh has T-pose / standing humanoid proportions.
 */
export function isHumanoidMeshBounds(geo: THREE.BufferGeometry): boolean {
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  if (!box) return false;
  const size = new THREE.Vector3();
  box.getSize(size);
  if (size.y < 0.3 || size.z <= 0) return false;
  const heightToDepth = size.y / Math.max(0.01, size.z);
  const widthToHeight = size.x / Math.max(0.01, size.y);
  // Standing T-pose / A-pose humanoid: taller than deep, and arm span >= ~55% of height
  return heightToDepth > 1.5 && widthToHeight > 0.55 && widthToHeight < 1.65;
}

/**
 * Generates an aligned Rigify Meta-Rig or simple armature inside the local bounding box of a mesh geometry.
 */
export function generatePresetBones(geo: THREE.BufferGeometry, preset: RigPreset): BoneNode[] {
  geo.computeBoundingBox();
  const box = geo.boundingBox || new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5));
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const sx = Math.max(size.x, 0.2);
  const sy = Math.max(size.y, 0.2);
  const sz = Math.max(size.z, 0.2);
  const minY = box.min.y;
  const cx = center.x;
  const cz = center.z;

  const mkBone = (
    id: string,
    name: string,
    parentBoneId: string | null,
    restPos: [number, number, number],
    length: number
  ): BoneNode => ({
    id,
    name,
    parentBoneId,
    restPos,
    pos: [0, 0, 0],
    rot: [0, 0, 0],
    scale: [1, 1, 1],
    length: Math.max(0.04, length),
  });

  if (preset === 'spine') {
    const segLen = sy / 5;
    return [
      mkBone('b_root', 'DEF-spine', null, [cx, minY + segLen * 0.2, cz], segLen),
      mkBone('b_spine1', 'DEF-spine.001', 'b_root', [cx, minY + segLen * 1.1, cz], segLen),
      mkBone('b_spine2', 'DEF-spine.002', 'b_spine1', [cx, minY + segLen * 2.1, cz], segLen),
      mkBone('b_chest', 'DEF-spine.003', 'b_spine2', [cx, minY + segLen * 3.1, cz], segLen),
      mkBone('b_head', 'DEF-spine.006', 'b_chest', [cx, minY + segLen * 4.1, cz], segLen * 0.9),
    ];
  }

  if (preset === 'arm') {
    const yMid = center.y;
    const xStart = box.min.x + sx * 0.1;
    const xLen = sx * 0.28;
    return [
      mkBone('b_shoulder', 'DEF-upper_arm.L', null, [xStart, yMid, cz], xLen),
      mkBone('b_elbow', 'DEF-forearm.L', 'b_shoulder', [xStart + sx * 0.3, yMid, cz], xLen),
      mkBone('b_wrist', 'DEF-hand.L', 'b_elbow', [xStart + sx * 0.65, yMid, cz], xLen * 0.8),
    ];
  }

  if (preset === 'rigify-quadruped') {
    return [
      mkBone('b_hips', 'DEF-spine', null, [cx, minY + sy * 0.56, cz - sz * 0.22], sz * 0.16),
      mkBone('b_spine1', 'DEF-spine.001', 'b_hips', [cx, minY + sy * 0.58, cz - sz * 0.04], sz * 0.16),
      mkBone('b_chest', 'DEF-spine.003', 'b_spine1', [cx, minY + sy * 0.6, cz + sz * 0.14], sz * 0.16),
      mkBone('b_neck', 'DEF-spine.004', 'b_chest', [cx, minY + sy * 0.7, cz + sz * 0.28], sy * 0.12),
      mkBone('b_head', 'DEF-spine.006', 'b_neck', [cx, minY + sy * 0.82, cz + sz * 0.36], sz * 0.14),
      mkBone('b_tail1', 'DEF-tail', 'b_hips', [cx, minY + sy * 0.54, cz - sz * 0.34], sz * 0.14),
      mkBone('b_tail2', 'DEF-tail.001', 'b_tail1', [cx, minY + sy * 0.5, cz - sz * 0.45], sz * 0.12),

      mkBone('b_f_leg_l', 'DEF-front_thigh.L', 'b_chest', [cx - sx * 0.24, minY + sy * 0.48, cz + sz * 0.16], sy * 0.22),
      mkBone('b_f_shin_l', 'DEF-front_shin.L', 'b_f_leg_l', [cx - sx * 0.24, minY + sy * 0.22, cz + sz * 0.16], sy * 0.2),
      mkBone('b_f_leg_r', 'DEF-front_thigh.R', 'b_chest', [cx + sx * 0.24, minY + sy * 0.48, cz + sz * 0.16], sy * 0.22),
      mkBone('b_f_shin_r', 'DEF-front_shin.R', 'b_f_leg_r', [cx + sx * 0.24, minY + sy * 0.22, cz + sz * 0.16], sy * 0.2),

      mkBone('b_h_leg_l', 'DEF-thigh.L', 'b_hips', [cx - sx * 0.24, minY + sy * 0.48, cz - sz * 0.2], sy * 0.22),
      mkBone('b_h_shin_l', 'DEF-shin.L', 'b_h_leg_l', [cx - sx * 0.24, minY + sy * 0.22, cz - sz * 0.2], sy * 0.2),
      mkBone('b_h_leg_r', 'DEF-thigh.R', 'b_hips', [cx + sx * 0.24, minY + sy * 0.48, cz - sz * 0.2], sy * 0.22),
      mkBone('b_h_shin_r', 'DEF-shin.R', 'b_h_leg_r', [cx + sx * 0.24, minY + sy * 0.22, cz - sz * 0.2], sy * 0.2),
    ];
  }

  if (preset === 'rigify-human') {
    const shoulderW = sx * 0.13;
    const elbowW = sx * 0.27;
    const handW = sx * 0.41;
    const hipW = sx * 0.085;
    return [
      mkBone('b_hips', 'DEF-spine', null, [cx, minY + sy * 0.49, cz], sy * 0.1),
      mkBone('b_spine1', 'DEF-spine.001', 'b_hips', [cx, minY + sy * 0.59, cz], sy * 0.1),
      mkBone('b_chest', 'DEF-spine.003', 'b_spine1', [cx, minY + sy * 0.72, cz], sy * 0.1),
      mkBone('b_neck', 'DEF-spine.004', 'b_chest', [cx, minY + sy * 0.83, cz], sy * 0.06),
      mkBone('b_head', 'DEF-spine.006', 'b_neck', [cx, minY + sy * 0.9, cz], sy * 0.1),

      // Left arm (Rigify DEF naming)
      mkBone('b_clav_l', 'DEF-shoulder.L', 'b_chest', [cx - sx * 0.05, minY + sy * 0.78, cz], sx * 0.08),
      mkBone('b_arm_l', 'DEF-upper_arm.L', 'b_clav_l', [cx - shoulderW, minY + sy * 0.78, cz], sx * 0.14),
      mkBone('b_forearm_l', 'DEF-forearm.L', 'b_arm_l', [cx - elbowW, minY + sy * 0.78, cz], sx * 0.14),
      mkBone('b_hand_l', 'DEF-hand.L', 'b_forearm_l', [cx - handW, minY + sy * 0.78, cz], sx * 0.07),

      // Right arm
      mkBone('b_clav_r', 'DEF-shoulder.R', 'b_chest', [cx + sx * 0.05, minY + sy * 0.78, cz], sx * 0.08),
      mkBone('b_arm_r', 'DEF-upper_arm.R', 'b_clav_r', [cx + shoulderW, minY + sy * 0.78, cz], sx * 0.14),
      mkBone('b_forearm_r', 'DEF-forearm.R', 'b_arm_r', [cx + elbowW, minY + sy * 0.78, cz], sx * 0.14),
      mkBone('b_hand_r', 'DEF-hand.R', 'b_forearm_r', [cx + handW, minY + sy * 0.78, cz], sx * 0.07),

      // Left leg
      mkBone('b_thigh_l', 'DEF-thigh.L', 'b_hips', [cx - hipW, minY + sy * 0.45, cz], sy * 0.2),
      mkBone('b_shin_l', 'DEF-shin.L', 'b_thigh_l', [cx - hipW, minY + sy * 0.24, cz], sy * 0.18),
      mkBone('b_foot_l', 'DEF-foot.L', 'b_shin_l', [cx - hipW, minY + sy * 0.05, cz + sz * 0.05], sy * 0.06),

      // Right leg
      mkBone('b_thigh_r', 'DEF-thigh.R', 'b_hips', [cx + hipW, minY + sy * 0.45, cz], sy * 0.2),
      mkBone('b_shin_r', 'DEF-shin.R', 'b_thigh_r', [cx + hipW, minY + sy * 0.24, cz], sy * 0.18),
      mkBone('b_foot_r', 'DEF-foot.R', 'b_shin_r', [cx + hipW, minY + sy * 0.05, cz + sz * 0.05], sy * 0.06),
    ];
  }

  // Basic Humanoid (12 bones)
  const shoulderW = sx * 0.16;
  const handW = sx * 0.38;
  const hipW = sx * 0.1;
  return [
    mkBone('b_hips', 'Quadril', null, [cx, minY + sy * 0.48, cz], sy * 0.14),
    mkBone('b_spine', 'Coluna', 'b_hips', [cx, minY + sy * 0.62, cz], sy * 0.15),
    mkBone('b_chest', 'Peito', 'b_spine', [cx, minY + sy * 0.77, cz], sy * 0.12),
    mkBone('b_head', 'Cabeca', 'b_chest', [cx, minY + sy * 0.89, cz], sy * 0.11),

    mkBone('b_arm_l', 'Braco_E', 'b_chest', [cx - shoulderW, minY + sy * 0.78, cz], sx * 0.14),
    mkBone('b_forearm_l', 'Antebraco_E', 'b_arm_l', [cx - handW * 0.72, minY + sy * 0.78, cz], sx * 0.14),

    mkBone('b_arm_r', 'Braco_D', 'b_chest', [cx + shoulderW, minY + sy * 0.78, cz], sx * 0.14),
    mkBone('b_forearm_r', 'Antebraco_D', 'b_arm_r', [cx + handW * 0.72, minY + sy * 0.78, cz], sx * 0.14),

    mkBone('b_thigh_l', 'Coxa_E', 'b_hips', [cx - hipW, minY + sy * 0.44, cz], sy * 0.2),
    mkBone('b_shin_l', 'Canela_E', 'b_thigh_l', [cx - hipW, minY + sy * 0.22, cz], sy * 0.2),

    mkBone('b_thigh_r', 'Coxa_D', 'b_hips', [cx + hipW, minY + sy * 0.44, cz], sy * 0.2),
    mkBone('b_shin_r', 'Canela_D', 'b_thigh_r', [cx + hipW, minY + sy * 0.22, cz], sy * 0.2),
  ];
}

export interface ComputedBoneWorld {
  bone: BoneNode;
  headPos: THREE.Vector3;
  tailPos: THREE.Vector3;
  posedGlobal: THREE.Matrix4;
  skinMatrix: THREE.Matrix4;
}

/**
 * Evaluates hierarchical bone posed transforms & skinning matrices in mesh-local space.
 */
export function evaluateBoneHierarchy(bones: BoneNode[]): ComputedBoneWorld[] {
  const byId = new Map<string, BoneNode>();
  bones.forEach(b => byId.set(b.id, b));

  const childrenMap = new Map<string, BoneNode[]>();
  bones.forEach(b => {
    if (b.parentBoneId) {
      const list = childrenMap.get(b.parentBoneId) || [];
      list.push(b);
      childrenMap.set(b.parentBoneId, list);
    }
  });

  const posedGlobalMap = new Map<string, THREE.Matrix4>();
  const euler = new THREE.Euler();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const t = new THREE.Vector3();

  const resolveBone = (bone: BoneNode, visited = new Set<string>()): THREE.Matrix4 => {
    const cached = posedGlobalMap.get(bone.id);
    if (cached) return cached;
    if (visited.has(bone.id)) return new THREE.Matrix4();
    visited.add(bone.id);

    const parent = bone.parentBoneId ? byId.get(bone.parentBoneId) : undefined;
    const parentMat = parent ? resolveBone(parent, visited) : new THREE.Matrix4();

    const rx = bone.restPos[0] - (parent ? parent.restPos[0] : 0) + bone.pos[0];
    const ry = bone.restPos[1] - (parent ? parent.restPos[1] : 0) + bone.pos[1];
    const rz = bone.restPos[2] - (parent ? parent.restPos[2] : 0) + bone.pos[2];

    t.set(rx, ry, rz);
    euler.set(bone.rot[0], bone.rot[1], bone.rot[2], 'XYZ');
    q.setFromEuler(euler);
    s.set(bone.scale[0] || 1, bone.scale[1] || 1, bone.scale[2] || 1);

    const localMat = new THREE.Matrix4().compose(t, q, s);
    const globalMat = parentMat.clone().multiply(localMat);
    posedGlobalMap.set(bone.id, globalMat);
    return globalMat;
  };

  return bones.map(bone => {
    const posedGlobal = resolveBone(bone);
    const invRest = new THREE.Matrix4().makeTranslation(-bone.restPos[0], -bone.restPos[1], -bone.restPos[2]);
    const skinMatrix = posedGlobal.clone().multiply(invRest);

    const headPos = new THREE.Vector3().setFromMatrixPosition(posedGlobal);
    const kids = childrenMap.get(bone.id) || [];
    let tailLocal: THREE.Vector3;
    if (kids.length === 1) {
      tailLocal = new THREE.Vector3(
        kids[0].restPos[0] - bone.restPos[0],
        kids[0].restPos[1] - bone.restPos[1],
        kids[0].restPos[2] - bone.restPos[2]
      );
      if (tailLocal.lengthSq() < 1e-4) tailLocal.set(0, bone.length, 0);
    } else {
      tailLocal = new THREE.Vector3(0, bone.length, 0);
    }
    const tailPos = tailLocal.applyMatrix4(posedGlobal);

    return { bone, headPos, tailPos, posedGlobal, skinMatrix };
  });
}

export interface SkinWeightCache {
  stride: 2 | 4;
  boneIndices: Uint16Array; // length = vertCount * stride
  boneWeights: Float32Array; // length = vertCount * stride
  boneCount: number;
}

function distSqPointToSegment(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  let t = abLenSq > 1e-6 ? (apx * abx + apy * aby + apz * abz) / abLenSq : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const dx = apx - abx * t;
  const dy = apy - aby * t;
  const dz = apz - abz * t;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Builds vertex skinning cache either from exact GLB skinIndex/skinWeight buffers or smooth geometric segment binding.
 */
export function buildSkinWeights(
  restPositions: Float32Array,
  bones: BoneNode[],
  explicitSkinIndices?: number[],
  explicitSkinWeights?: number[]
): SkinWeightCache {
  const vertCount = Math.floor(restPositions.length / 3);

  if (
    bones.length > 0 &&
    Array.isArray(explicitSkinIndices) &&
    Array.isArray(explicitSkinWeights) &&
    explicitSkinIndices.length >= vertCount * 4 &&
    explicitSkinWeights.length >= vertCount * 4
  ) {
    const boneIndices = new Uint16Array(vertCount * 4);
    const boneWeights = new Float32Array(vertCount * 4);
    const maxBoneIdx = bones.length - 1;
    for (let v = 0; v < vertCount; v++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        const idx = Math.max(0, Math.min(maxBoneIdx, Math.round(explicitSkinIndices[v * 4 + k] || 0)));
        const w = Math.max(0, explicitSkinWeights[v * 4 + k] || 0);
        boneIndices[v * 4 + k] = idx;
        boneWeights[v * 4 + k] = w;
        sum += w;
      }
      if (sum > 1e-6) {
        for (let k = 0; k < 4; k++) boneWeights[v * 4 + k] /= sum;
      } else {
        boneWeights[v * 4] = 1;
      }
    }
    return { stride: 4, boneIndices, boneWeights, boneCount: bones.length };
  }

  const boneIndices = new Uint16Array(vertCount * 2);
  const boneWeights = new Float32Array(vertCount * 2);

  if (bones.length === 0) {
    return { stride: 2, boneIndices, boneWeights, boneCount: 0 };
  }

  const childrenMap = new Map<string, BoneNode[]>();
  bones.forEach(b => {
    if (b.parentBoneId) {
      const arr = childrenMap.get(b.parentBoneId) || [];
      arr.push(b);
      childrenMap.set(b.parentBoneId, arr);
    }
  });

  const segments = bones.map(b => {
    const kids = childrenMap.get(b.id) || [];
    const ax = b.restPos[0];
    const ay = b.restPos[1];
    const az = b.restPos[2];
    let bx = ax;
    let by = ay + b.length;
    let bz = az;
    if (kids.length === 1) {
      bx = kids[0].restPos[0];
      by = kids[0].restPos[1];
      bz = kids[0].restPos[2];
    }
    return { ax, ay, az, bx, by, bz };
  });

  const eps = 1e-4;
  for (let v = 0; v < vertCount; v++) {
    const px = restPositions[v * 3];
    const py = restPositions[v * 3 + 1];
    const pz = restPositions[v * 3 + 2];

    let best0 = 0;
    let d0 = Infinity;
    let best1 = 0;
    let d1 = Infinity;

    for (let bi = 0; bi < segments.length; bi++) {
      const seg = segments[bi];
      const d = distSqPointToSegment(px, py, pz, seg.ax, seg.ay, seg.az, seg.bx, seg.by, seg.bz);
      if (d < d0) {
        d1 = d0;
        best1 = best0;
        d0 = d;
        best0 = bi;
      } else if (d < d1) {
        d1 = d;
        best1 = bi;
      }
    }

    if (bones.length === 1) {
      boneIndices[v * 2] = 0;
      boneIndices[v * 2 + 1] = 0;
      boneWeights[v * 2] = 1;
      boneWeights[v * 2 + 1] = 0;
    } else {
      const inv0 = 1 / Math.pow(d0 + eps, 1.6);
      const inv1 = 1 / Math.pow(d1 + eps, 1.6);
      const sum = inv0 + inv1;
      boneIndices[v * 2] = best0;
      boneIndices[v * 2 + 1] = best1;
      boneWeights[v * 2] = inv0 / sum;
      boneWeights[v * 2 + 1] = inv1 / sum;
    }
  }

  return {
    stride: 2,
    boneIndices,
    boneWeights,
    boneCount: bones.length,
  };
}

export function isRigNonIdentity(bones: BoneNode[]): boolean {
  return bones.some(
    b =>
      Math.abs(b.pos[0]) > 1e-4 ||
      Math.abs(b.pos[1]) > 1e-4 ||
      Math.abs(b.pos[2]) > 1e-4 ||
      Math.abs(b.rot[0]) > 1e-4 ||
      Math.abs(b.rot[1]) > 1e-4 ||
      Math.abs(b.rot[2]) > 1e-4 ||
      Math.abs(b.scale[0] - 1) > 1e-4 ||
      Math.abs(b.scale[1] - 1) > 1e-4 ||
      Math.abs(b.scale[2] - 1) > 1e-4
  );
}

/**
 * Applies Linear Blend Skinning onto a Three.js BufferGeometry using cached rest positions & skin weights.
 */
export function applySkinningToGeometry(
  geo: THREE.BufferGeometry,
  restPositions: Float32Array,
  restNormals: Float32Array | null,
  cache: SkinWeightCache,
  bones: BoneNode[]
): void {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || bones.length === 0) return;

  if (!isRigNonIdentity(bones)) {
    (posAttr.array as Float32Array).set(restPositions);
    posAttr.needsUpdate = true;
    const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
    if (normAttr && restNormals) {
      (normAttr.array as Float32Array).set(restNormals);
      normAttr.needsUpdate = true;
    }
    return;
  }

  const evaluated = evaluateBoneHierarchy(bones);
  const mats = evaluated.map(e => e.skinMatrix.elements);
  const outPos = posAttr.array as Float32Array;
  const vertCount = Math.min(posAttr.count, Math.floor(restPositions.length / 3));
  const stride = cache.stride;

  for (let v = 0; v < vertCount; v++) {
    const px = restPositions[v * 3];
    const py = restPositions[v * 3 + 1];
    const pz = restPositions[v * 3 + 2];

    let rx = 0;
    let ry = 0;
    let rz = 0;
    for (let k = 0; k < stride; k++) {
      const w = cache.boneWeights[v * stride + k];
      if (w <= 1e-5) continue;
      const m = mats[cache.boneIndices[v * stride + k]];
      if (!m) continue;
      rx += (m[0] * px + m[4] * py + m[8] * pz + m[12]) * w;
      ry += (m[1] * px + m[5] * py + m[9] * pz + m[13]) * w;
      rz += (m[2] * px + m[6] * py + m[10] * pz + m[14]) * w;
    }

    outPos[v * 3] = rx;
    outPos[v * 3 + 1] = ry;
    outPos[v * 3 + 2] = rz;
  }

  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

/**
 * Rigify 2-Bone Analytical IK Solver: aims an upper+lower limb chain toward an effector offset delta.
 */
export function solveTwoBoneIK(
  upperBone: BoneNode,
  lowerBone: BoneNode,
  targetDelta: [number, number, number],
  poleAngleDeg = 0
): { upperRot: [number, number, number]; lowerRot: [number, number, number] } {
  const r0 = new THREE.Vector3(...upperBone.restPos);
  const r1 = new THREE.Vector3(...lowerBone.restPos);
  const restDir = r1.clone().sub(r0);
  const l1 = Math.max(0.05, restDir.length());
  const l2 = Math.max(0.05, lowerBone.length);

  const restTip = r1.clone().add(restDir.clone().normalize().multiplyScalar(l2));
  const goal = restTip.clone().add(new THREE.Vector3(...targetDelta));
  const toGoal = goal.clone().sub(r0);
  const maxReach = (l1 + l2) * 0.995;
  const minReach = Math.abs(l1 - l2) + 0.02;
  const dist = Math.max(minReach, Math.min(maxReach, toGoal.length()));

  // Law of cosines for knee/elbow bend angle
  const cosBend = THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2), -1, 1);
  const interiorAngle = Math.acos(cosBend);
  const lowerBendAngle = Math.PI - interiorAngle;

  const cosUpperOffset = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  const upperLiftAngle = Math.acos(cosUpperOffset);

  const curDir = restDir.clone().normalize();
  const desiredDir = toGoal.clone().normalize();
  const alignQuat = new THREE.Quaternion().setFromUnitVectors(curDir, desiredDir);

  // Bend axis perpendicular to limb direction rotated by pole target angle
  const poleAxis = new THREE.Vector3(0, 0, 1).cross(curDir);
  if (poleAxis.lengthSq() < 1e-4) poleAxis.set(1, 0, 0);
  else poleAxis.normalize();
  if (Math.abs(poleAngleDeg) > 0.01) {
    poleAxis.applyAxisAngle(desiredDir, THREE.MathUtils.degToRad(poleAngleDeg)).normalize();
  }

  const liftQuat = new THREE.Quaternion().setFromAxisAngle(poleAxis, -upperLiftAngle);
  const upperQuat = alignQuat.multiply(liftQuat);
  const upperEuler = new THREE.Euler().setFromQuaternion(upperQuat, 'XYZ');

  const lowerQuat = new THREE.Quaternion().setFromAxisAngle(poleAxis, lowerBendAngle);
  const lowerEuler = new THREE.Euler().setFromQuaternion(lowerQuat, 'XYZ');

  return {
    upperRot: [
      Number(upperEuler.x.toFixed(4)),
      Number(upperEuler.y.toFixed(4)),
      Number(upperEuler.z.toFixed(4)),
    ],
    lowerRot: [
      Number(lowerEuler.x.toFixed(4)),
      Number(lowerEuler.y.toFixed(4)),
      Number(lowerEuler.z.toFixed(4)),
    ],
  };
}

/**
 * Generates ready-to-play Rigify Pose Library keyframes for any rigged object.
 */
export function generateRigifyAnimationClip(
  objectId: string,
  bones: BoneNode[],
  preset: RigifyAnimPreset,
  makeId: () => string
): { endFrame: number; keyframes: ObjectKeyframe[] } {
  const findBone = (patterns: string[]) =>
    bones.find(b => patterns.some(p => b.name.toLowerCase().includes(p) || b.id.toLowerCase().includes(p)));

  const hips = findBone(['hips', 'quadril', 'def-spine']);
  const spine = findBone(['spine.001', 'spine1', 'coluna']);
  const chest = findBone(['spine.003', 'chest', 'peito']);
  const head = findBone(['spine.006', 'head', 'cabeca']);
  const armL = findBone(['upper_arm.l', 'arm_l', 'braco_e']);
  const forearmL = findBone(['forearm.l', 'antebraco_e']);
  const armR = findBone(['upper_arm.r', 'arm_r', 'braco_d']);
  const forearmR = findBone(['forearm.r', 'antebraco_d']);
  const thighL = findBone(['thigh.l', 'coxa_e']);
  const shinL = findBone(['shin.l', 'canela_e']);
  const thighR = findBone(['thigh.r', 'coxa_d']);
  const shinR = findBone(['shin.r', 'canela_d']);

  const keys: ObjectKeyframe[] = [];
  const pushKey = (
    bone: BoneNode | undefined,
    frame: number,
    rot: [number, number, number],
    pos: [number, number, number] = [0, 0, 0]
  ) => {
    if (!bone) return;
    keys.push({
      id: makeId(),
      frame,
      targetId: objectId,
      boneId: bone.id,
      interpolation: 'bezier',
      pos,
      rot,
      scale: [1, 1, 1],
    });
  };

  if (preset === 'idle') {
    for (const [f, s] of [
      [1, 0],
      [15, 1],
      [30, 0],
      [45, -1],
      [60, 0],
    ] as const) {
      pushKey(hips, f, [0, 0.04 * s, 0], [0, 0.015 * Math.abs(s), 0]);
      pushKey(chest, f, [0.05 * s, 0, 0]);
      pushKey(head, f, [-0.04 * s, 0.06 * s, 0]);
      pushKey(armL, f, [0, 0, 0.48 + 0.05 * s]);
      pushKey(armR, f, [0, 0, -0.48 - 0.05 * s]);
    }
    return { endFrame: 60, keyframes: keys };
  }

  if (preset === 'wave') {
    for (const [f, phase] of [
      [1, 0],
      [12, 1],
      [22, -1],
      [32, 1],
      [42, -1],
      [54, 0],
    ] as const) {
      pushKey(armR, f, [0, 0, phase === 0 ? -0.45 : 0.72]);
      pushKey(forearmR, f, [0, 0, phase === 0 ? 0 : 0.65 + phase * 0.35]);
      pushKey(armL, f, [0, 0, 0.5]);
      pushKey(head, f, [0, phase * 0.08, -0.05 * Math.abs(phase)]);
      pushKey(chest, f, [0, phase * 0.05, 0]);
    }
    return { endFrame: 54, keyframes: keys };
  }

  if (preset === 'run') {
    for (const [f, p] of [
      [1, 0],
      [7, 1],
      [14, 0],
      [21, -1],
      [28, 0],
    ] as const) {
      pushKey(hips, f, [0.14, p * 0.16, 0], [0, p === 0 ? -0.02 : 0.08, 0]);
      pushKey(spine, f, [0.16, -p * 0.14, 0]);
      pushKey(thighL, f, [p * 0.85, 0, 0]);
      pushKey(shinL, f, [p > 0 ? -0.22 : -1.05, 0, 0]);
      pushKey(thighR, f, [-p * 0.85, 0, 0]);
      pushKey(shinR, f, [p < 0 ? -0.22 : -1.05, 0, 0]);
      pushKey(armL, f, [-p * 0.82, 0, 0.42]);
      pushKey(forearmL, f, [-0.85, 0, 0]);
      pushKey(armR, f, [p * 0.82, 0, -0.42]);
      pushKey(forearmR, f, [-0.85, 0, 0]);
    }
    return { endFrame: 28, keyframes: keys };
  }

  if (preset === 'jump') {
    // Frame 1 rest -> 10 crouch -> 20 apex -> 32 landing -> 42 recover
    pushKey(hips, 1, [0, 0, 0], [0, 0, 0]);
    pushKey(hips, 10, [0.18, 0, 0], [0, -0.18, 0]);
    pushKey(thighL, 10, [-0.65, 0, 0]);
    pushKey(shinL, 10, [1.1, 0, 0]);
    pushKey(thighR, 10, [-0.65, 0, 0]);
    pushKey(shinR, 10, [1.1, 0, 0]);
    pushKey(armL, 10, [0.5, 0, 0.3]);
    pushKey(armR, 10, [0.5, 0, -0.3]);

    pushKey(hips, 20, [-0.1, 0, 0], [0, 0.55, 0]);
    pushKey(thighL, 20, [0.35, 0, 0]);
    pushKey(shinL, 20, [0.45, 0, 0]);
    pushKey(thighR, 20, [-0.2, 0, 0]);
    pushKey(shinR, 20, [0.6, 0, 0]);
    pushKey(armL, 20, [-0.8, 0, 0.85]);
    pushKey(armR, 20, [-0.8, 0, -0.85]);

    pushKey(hips, 32, [0.16, 0, 0], [0, -0.14, 0]);
    pushKey(thighL, 32, [-0.5, 0, 0]);
    pushKey(shinL, 32, [0.9, 0, 0]);
    pushKey(thighR, 32, [-0.5, 0, 0]);
    pushKey(shinR, 32, [0.9, 0, 0]);

    pushKey(hips, 42, [0, 0, 0], [0, 0, 0]);
    pushKey(thighL, 42, [0, 0, 0]);
    pushKey(shinL, 42, [0, 0, 0]);
    pushKey(thighR, 42, [0, 0, 0]);
    pushKey(shinR, 42, [0, 0, 0]);
    pushKey(armL, 42, [0, 0, 0.45]);
    pushKey(armR, 42, [0, 0, -0.45]);
    return { endFrame: 42, keyframes: keys };
  }

  // Walk cycle (frames 1..48)
  for (const [f, p] of [
    [1, 0],
    [12, 1],
    [24, 0],
    [36, -1],
    [48, 0],
  ] as const) {
    pushKey(hips, f, [0, p * 0.1, 0], [0, p === 0 ? 0 : 0.04, 0]);
    pushKey(spine, f, [0.05, -p * 0.08, 0]);
    pushKey(thighL, f, [p * 0.55, 0, 0]);
    pushKey(shinL, f, [p > 0 ? -0.15 : -0.55, 0, 0]);
    pushKey(thighR, f, [-p * 0.55, 0, 0]);
    pushKey(shinR, f, [p < 0 ? -0.15 : -0.55, 0, 0]);
    pushKey(armL, f, [-p * 0.45, 0, 0.55]);
    pushKey(forearmL, f, [-0.25, 0, 0]);
    pushKey(armR, f, [p * 0.45, 0, -0.55]);
    pushKey(forearmR, f, [-0.25, 0, 0]);
  }
  return { endFrame: 48, keyframes: keys };
}

function lerpVec3(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function sampleKeyframesForTrack(
  keys: ObjectKeyframe[],
  frame: number,
  fallback: ObjectTransform
): ObjectTransform {
  if (keys.length === 0) return fallback;
  const sorted = keys.length > 1 ? [...keys].sort((a, b) => a.frame - b.frame) : keys;

  if (frame <= sorted[0].frame) {
    return {
      pos: sorted[0].pos ?? fallback.pos,
      rot: sorted[0].rot ?? fallback.rot,
      scale: sorted[0].scale ?? fallback.scale,
    };
  }
  const last = sorted[sorted.length - 1];
  if (frame >= last.frame) {
    return {
      pos: last.pos ?? fallback.pos,
      rot: last.rot ?? fallback.rot,
      scale: last.scale ?? fallback.scale,
    };
  }

  let prev = sorted[0];
  let next = last;
  for (let i = 0; i < sorted.length - 1; i++) {
    if (sorted[i].frame <= frame && sorted[i + 1].frame >= frame) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }

  const span = next.frame - prev.frame;
  const rawT = span > 0 ? (frame - prev.frame) / span : 0;
  const mode = prev.interpolation || 'bezier';
  const t = mode === 'constant' ? 0 : mode === 'linear' ? rawT : rawT * rawT * (3 - 2 * rawT);

  return {
    pos: lerpVec3(prev.pos ?? fallback.pos, next.pos ?? fallback.pos, t),
    rot: lerpVec3(prev.rot ?? fallback.rot, next.rot ?? fallback.rot, t),
    scale: lerpVec3(prev.scale ?? fallback.scale, next.scale ?? fallback.scale, t),
  };
}

export interface EvaluatedObjectFrame {
  transform: ObjectTransform;
  bones?: BoneNode[];
}

/**
 * Evaluates the animated transform and posed bones for a SceneObject at a given timeline frame.
 */
export function evaluateObjectAtFrame(obj: SceneObject, scene: Scene, frame: number): EvaluatedObjectFrame {
  const keyframes = scene.animation?.keyframes || [];
  if (keyframes.length === 0) {
    return { transform: obj.transform, bones: obj.rig?.bones };
  }

  const objKeys = keyframes.filter(k => k.targetId === obj.id && !k.boneId);
  const transform = objKeys.length > 0 ? sampleKeyframesForTrack(objKeys, frame, obj.transform) : obj.transform;

  let bones = obj.rig?.bones;
  if (obj.rig && obj.rig.bones.length > 0) {
    const boneKeysById = new Map<string, ObjectKeyframe[]>();
    keyframes.forEach(k => {
      if (k.targetId === obj.id && k.boneId) {
        const arr = boneKeysById.get(k.boneId) || [];
        arr.push(k);
        boneKeysById.set(k.boneId, arr);
      }
    });
    if (boneKeysById.size > 0) {
      bones = obj.rig.bones.map(b => {
        const bk = boneKeysById.get(b.id);
        if (!bk || bk.length === 0) return b;
        const sampled = sampleKeyframesForTrack(bk, frame, { pos: b.pos, rot: b.rot, scale: b.scale });
        return {
          ...b,
          pos: sampled.pos,
          rot: sampled.rot,
          scale: sampled.scale,
        };
      });
    }
  }

  return { transform, bones };
}

/**
 * Generates vertex RGB heat-map colors for a selected bone's SkinWeightCache influences (Blender Weight Paint style).
 */
export function computeWeightHeatmapColors(cache: SkinWeightCache, boneIndex: number): Float32Array {
  const vertCount = Math.floor(cache.boneIndices.length / cache.stride);
  const colors = new Float32Array(vertCount * 3);
  for (let v = 0; v < vertCount; v++) {
    let w = 0;
    for (let k = 0; k < cache.stride; k++) {
      if (cache.boneIndices[v * cache.stride + k] === boneIndex) {
        w += cache.boneWeights[v * cache.stride + k];
      }
    }
    w = Math.min(1, Math.max(0, w));
    // Heatmap: 0.0 Blue (#102568) -> 0.25 Cyan -> 0.5 Green -> 0.75 Yellow -> 1.0 Red
    let r = 0.06, g = 0.15, b = 0.42;
    if (w > 0.01) {
      if (w < 0.25) {
        const t = w / 0.25;
        r = 0.06;
        g = 0.15 + t * 0.65;
        b = 0.42 + t * 0.55;
      } else if (w < 0.5) {
        const t = (w - 0.25) / 0.25;
        r = 0.06;
        g = 0.8 + t * 0.15;
        b = 0.97 - t * 0.75;
      } else if (w < 0.75) {
        const t = (w - 0.5) / 0.25;
        r = 0.06 + t * 0.9;
        g = 0.95;
        b = 0.22 - t * 0.22;
      } else {
        const t = (w - 0.75) / 0.25;
        r = 0.96;
        g = 0.95 - t * 0.78;
        b = 0.05;
      }
    }
    colors[v * 3] = r;
    colors[v * 3 + 1] = g;
    colors[v * 3 + 2] = b;
  }
  return colors;
}

/**
 * Foot Locking pass: prevents feet/mesh vertices from sinking below local floor height during walk/run cycles.
 */
export function applyFootLockClamp(geo: THREE.BufferGeometry, floorY = 0): void {
  const posAttr = geo.getAttribute('position');
  if (!posAttr) return;
  let minY = Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    if (y < minY) minY = y;
  }
  if (minY < floorY) {
    const lift = floorY - minY;
    for (let i = 0; i < posAttr.count; i++) {
      posAttr.setY(i, posAttr.getY(i) + lift);
    }
    posAttr.needsUpdate = true;
    geo.computeBoundingSphere();
  }
}
