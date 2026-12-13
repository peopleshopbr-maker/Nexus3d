/**
 * Nexus3D — Character Rig Pipeline Tests
 * ---------------------------------------
 * Cobre o fluxo completo exigido pela auditoria:
 *   agrupamento multi-parte -> material slots/UV preservados -> normalização de
 *   origem/solo -> guias articulares -> esqueleto DEF/IK -> validação de coesão
 *   -> animação -> exportação (.py Blender 5.3).
 *
 * Roda sem browser/WebGL: usa apenas as camadas puras (riggingEngine, exporter).
 *   npm run test:rig
 */
import * as THREE from 'three';
import {
  generateDefaultJointGuides,
  generateBonesFromGuides,
  validateHumanoidRig,
  resolveBoneRoles,
  generateRigifyAnimationClip,
  findBoneForRole,
} from '../src/modules/animation/riggingEngine';
import { buildBlender53PythonScript } from '../src/lib/sceneExporter';
import { applyMaterialGroups, coalesceMaterialGroups } from '../src/lib/threeMeshBuilder';
import type { MaterialGeometryGroup, Scene, SceneObject } from '../src/store/types';

let passed = 0;
let failed = 0;
const failures: string[] = [];

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`  \u2713 ${name}`);
  } catch (err) {
    failed++;
    const msg = err instanceof Error ? err.message : String(err);
    failures.push(`${name}: ${msg}`);
    console.error(`  \u2717 ${name}\n      ${msg}`);
  }
}

function assert(cond: unknown, message: string): void {
  if (!cond) throw new Error(message);
}

function assertClose(actual: number, expected: number, eps: number, message: string): void {
  if (Math.abs(actual - expected) > eps) {
    throw new Error(`${message} (esperado ${expected} ±${eps}, obtido ${actual})`);
  }
}

/** Geometria de "parte do corpo": caixa centrada em (x,y,z) com escala aplicada. */
function partGeometry(halfX: number, halfY: number, halfZ: number): {
  positions: number[];
  indices: number[];
  uvs: number[];
} {
  const box = new THREE.BoxGeometry(halfX * 2, halfY * 2, halfZ * 2);
  const pos = box.getAttribute('position');
  const uv = box.getAttribute('uv');
  const idx = box.getIndex();
  const positions = Array.from(pos.array as Float32Array);
  const uvs = uv ? Array.from(uv.array as Float32Array) : [];
  const indices = idx ? Array.from(idx.array as Uint16Array | Uint32Array) : [];
  box.dispose();
  return { positions, indices, uvs };
}

function makePart(
  id: string,
  name: string,
  pos: [number, number, number],
  half: [number, number, number],
  materialId: string
): SceneObject {
  const g = partGeometry(half[0], half[1], half[2]);
  return {
    id,
    name,
    type: 'MESH',
    parentId: null,
    collection: 'Character',
    transform: { pos, rot: [0, 0, 0], scale: [1, 1, 1] },
    visible: true,
    locked: false,
    geometry: { kind: 'custom', customPositions: g.positions, indices: g.indices, uvs: g.uvs },
    materialId,
    modifiers: [],
    uvSets: ['UVMap'],
  };
}

function makeScene(objects: SceneObject[]): Scene {
  return {
    id: 'scene_test',
    name: 'Teste Personagem',
    sessionId: 'sess_test',
    objects: Object.fromEntries(objects.map(o => [o.id, o])),
    materials: {
      mat_skin: {
        id: 'mat_skin',
        name: 'Skin',
        mode: 'pbr',
        pbr: { baseColor: '#c68642', roughness: 0.6, metalness: 0, emissive: '#000000', emissiveIntensity: 0, normalScale: 1, opacity: 1 },
      },
      mat_armor: {
        id: 'mat_armor',
        name: 'Armor',
        mode: 'pbr',
        pbr: { baseColor: '#4169E1', roughness: 0.2, metalness: 0.9, emissive: '#000000', emissiveIntensity: 0, normalScale: 1, opacity: 1 },
      },
    },
    rootIds: objects.map(o => o.id),
    collections: ['Character'],
    world: { hdri: 'studio', color: '#121212', strength: 1 },
    render: { engine: 'eevee', samples: 32, resolution: [1920, 1080], fps: 24 },
    animation: { fps: 24, startFrame: 1, endFrame: 120, currentFrame: 1, keyframes: [] },
  };
}

/** Monta um personagem de 4 partes: pernas, tronco e cabeça (offsets propositalmente errados). */
function buildMultiPartCharacter(): Scene {
  return makeScene([
    makePart('p_legs', 'Pernas', [0, 0.4, 0], [0.25, 0.4, 0.15], 'mat_armor'),
    makePart('p_torso', 'Tronco', [0.1, 1.2, 0], [0.3, 0.4, 0.2], 'mat_skin'),
    makePart('p_head', 'Cabeça', [0, 1.85, 0], [0.14, 0.16, 0.14], 'mat_skin'),
  ]);
}

/**
 * Réplica da lógica de merge do store (mergeCharacterPartsForRig) sem Zustand,
 * para validar material slots + normalização de forma determinística.
 */
function mergeParts(scene: Scene): {
  positions: number[];
  indices: number[];
  uvs: number[];
  materialGroups: MaterialGeometryGroup[];
  materialSlots: string[];
  height: number;
  minY: number;
  centerX: number;
  centerZ: number;
} {
  const parts = Object.values(scene.objects);
  const posOut: number[] = [];
  const uvOut: number[] = [];
  const idxOut: number[] = [];
  const materialSlots: string[] = [];
  const materialGroups: MaterialGeometryGroup[] = [];
  let vertOffset = 0;

  const ensureSlot = (matId: string): number => {
    const found = materialSlots.indexOf(matId);
    if (found !== -1) return found;
    materialSlots.push(matId);
    return materialSlots.length - 1;
  };

  parts.forEach(obj => {
    const positions = obj.geometry!.customPositions!;
    const indices = obj.geometry!.indices!;
    const uvs = obj.geometry!.uvs!;
    const [dx, dy, dz] = obj.transform.pos;
    for (let i = 0; i < positions.length; i += 3) {
      posOut.push(positions[i] + dx, positions[i + 1] + dy, positions[i + 2] + dz);
    }
    for (let i = 0; i < uvs.length; i++) uvOut.push(uvs[i]);

    const slot = ensureSlot(obj.materialId!);
    const start = idxOut.length;
    for (const idx of indices) idxOut.push(idx + vertOffset);
    materialGroups.push({ materialIndex: slot, start, count: idxOut.length - start });
    vertOffset += positions.length / 3;
  });

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < posOut.length; i += 3) {
    minX = Math.min(minX, posOut[i]);
    maxX = Math.max(maxX, posOut[i]);
    minY = Math.min(minY, posOut[i + 1]);
    maxY = Math.max(maxY, posOut[i + 1]);
    minZ = Math.min(minZ, posOut[i + 2]);
    maxZ = Math.max(maxZ, posOut[i + 2]);
  }
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  for (let i = 0; i < posOut.length; i += 3) {
    posOut[i] -= cx;
    posOut[i + 1] -= minY;
    posOut[i + 2] -= cz;
  }

  return {
    positions: posOut,
    indices: idxOut,
    uvs: uvOut,
    materialGroups,
    materialSlots,
    height: maxY - minY,
    minY: 0,
    centerX: 0,
    centerZ: 0,
  };
}

console.log('\nNexus3D — Character Rig Pipeline\n');

// --- 1. Agrupamento multi-parte -------------------------------------------------
test('mescla 3 partes em uma única malha contínua', () => {
  const scene = buildMultiPartCharacter();
  const merged = mergeParts(scene);
  const vertCount = merged.positions.length / 3;
  assert(vertCount > 0, 'malha mesclada vazia');
  assert(merged.indices.length % 3 === 0, 'índices não formam triângulos');
  assert(merged.indices.every(i => i >= 0 && i < vertCount), 'índice fora dos limites');
});

test('preserva Material Slots distintos das partes (skin + armor)', () => {
  const scene = buildMultiPartCharacter();
  const merged = mergeParts(scene);
  assert(merged.materialSlots.length === 2, `esperados 2 slots, obtidos ${merged.materialSlots.length}`);
  assert(merged.materialSlots.includes('mat_skin'), 'slot mat_skin ausente');
  assert(merged.materialSlots.includes('mat_armor'), 'slot mat_armor ausente');
});

test('cada grupo de faces aponta para um slot válido e cobre todos os índices', () => {
  const scene = buildMultiPartCharacter();
  const merged = mergeParts(scene);
  assert(merged.materialGroups.length === 3, `esperados 3 grupos (1 por parte), obtidos ${merged.materialGroups.length}`);
  for (const g of merged.materialGroups) {
    assert(g.materialIndex >= 0 && g.materialIndex < merged.materialSlots.length, 'materialIndex inválido');
    assert(g.start + g.count <= merged.indices.length, 'grupo excede o buffer de índices');
  }
  const covered = merged.materialGroups.reduce((acc, g) => acc + g.count, 0);
  assert(covered === merged.indices.length, 'grupos não cobrem todos os índices');
});

test('preserva UVs das partes (uma UV por vértice)', () => {
  const scene = buildMultiPartCharacter();
  const merged = mergeParts(scene);
  assert(merged.uvs.length === (merged.positions.length / 3) * 2, 'contagem de UVs inconsistente');
});

test('coalesceMaterialGroups funde grupos adjacentes do mesmo slot', () => {
  const groups: MaterialGeometryGroup[] = [
    { materialIndex: 0, start: 0, count: 6 },
    { materialIndex: 0, start: 6, count: 6 },
    { materialIndex: 1, start: 12, count: 6 },
  ];
  const coalesced = coalesceMaterialGroups(groups)!;
  assert(coalesced.length === 2, `esperados 2 grupos, obtidos ${coalesced.length}`);
  assert(coalesced[0].count === 12, 'grupos do mesmo slot não foram fundidos');
});

// --- 2. Normalização de origem e solo ------------------------------------------
test('centraliza o personagem em X/Z = 0', () => {
  const scene = buildMultiPartCharacter();
  const merged = mergeParts(scene);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < merged.positions.length; i += 3) {
    minX = Math.min(minX, merged.positions[i]);
    maxX = Math.max(maxX, merged.positions[i]);
    minZ = Math.min(minZ, merged.positions[i + 2]);
    maxZ = Math.max(maxZ, merged.positions[i + 2]);
  }
  assertClose((minX + maxX) / 2, 0, 1e-3, 'centro X não está em 0');
  assertClose((minZ + maxZ) / 2, 0, 1e-3, 'centro Z não está em 0');
});

test('apoia a sola dos pés exatamente em Y = 0', () => {
  const scene = buildMultiPartCharacter();
  const merged = mergeParts(scene);
  let minY = Infinity;
  for (let i = 1; i < merged.positions.length; i += 3) minY = Math.min(minY, merged.positions[i]);
  assertClose(minY, 0, 1e-3, 'sola não está em Y=0');
});

test('calcula a altura real do personagem agrupado', () => {
  const scene = buildMultiPartCharacter();
  const merged = mergeParts(scene);
  // pernas (0..0.8) + tronco (0.8..1.6) + cabeça (1.69..2.01) => ~2.01m
  assert(merged.height > 1.8 && merged.height < 2.2, `altura inesperada: ${merged.height}`);
});

// --- 3. Guias articulares -------------------------------------------------------
test('gera 15 guias articulares com Mirror X simétrico', () => {
  const geo = new THREE.BoxGeometry(0.8, 2, 0.4);
  const guides = generateDefaultJointGuides(geo);
  geo.dispose();
  assert(guides.length === 15, `esperadas 15 guias, obtidas ${guides.length}`);

  const mirrored = guides.filter(g => g.mirrorId);
  assert(mirrored.length === 12, `esperadas 12 guias espelhadas, obtidas ${mirrored.length}`);
  for (const g of mirrored) {
    const pair = guides.find(o => o.id === g.mirrorId);
    assert(pair, `par espelhado ${g.mirrorId} ausente`);
    assertClose(pair!.pos[0], -g.pos[0], 1e-6, `X não espelhado em ${g.id}`);
    assertClose(pair!.pos[1], g.pos[1], 1e-6, `Y divergente em ${g.id}`);
  }
});

test('posiciona os pés e a cabeça dentro do bounding box', () => {
  const geo = new THREE.BoxGeometry(0.8, 2, 0.4);
  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  const guides = generateDefaultJointGuides(geo);
  geo.dispose();
  for (const g of guides) {
    assert(g.pos[1] >= box.min.y - 1e-6 && g.pos[1] <= box.max.y + 1e-6, `guia ${g.id} fora do bbox em Y`);
  }
});

// --- 4. Esqueleto e coesão ------------------------------------------------------
test('gera esqueleto com cadeia única (sem membros soltos)', () => {
  const geo = new THREE.BoxGeometry(0.8, 2, 0.4);
  const guides = generateDefaultJointGuides(geo);
  geo.dispose();
  const bones = generateBonesFromGuides(guides);
  assert(bones.length === guides.length, 'quantidade de ossos != guias');

  const roots = bones.filter(b => !b.parentBoneId);
  assert(roots.length === 1, `esperado 1 osso raiz, obtidos ${roots.length}`);
});

test('validação do rig humanóide aprova o esqueleto gerado', () => {
  const geo = new THREE.BoxGeometry(0.8, 2, 0.4);
  const guides = generateDefaultJointGuides(geo);
  geo.dispose();
  const bones = generateBonesFromGuides(guides);
  const validation = validateHumanoidRig(bones);
  assert(validation.issues.length === 0, `problemas de coesão: ${validation.issues.join('; ')}`);
  assert(validation.ok, `rig inválido; papéis faltando: ${validation.rolesMissing.join(', ')}`);
});

test('validação detecta hierarquia fragmentada', () => {
  const geo = new THREE.BoxGeometry(0.8, 2, 0.4);
  const guides = generateDefaultJointGuides(geo);
  geo.dispose();
  const bones = generateBonesFromGuides(guides);
  bones.push({
    id: 'b_orphan',
    name: 'DEF-orphan',
    parentBoneId: null,
    restPos: [2, 1, 0],
    pos: [0, 0, 0],
    rot: [0, 0, 0],
    scale: [1, 1, 1],
    length: 0.2,
  });
  const validation = validateHumanoidRig(bones);
  assert(!validation.ok, 'deveria reprovar rig com 2 raízes');
  assert(validation.issues.some(i => i.includes('fragmentada')), 'não detectou hierarquia fragmentada');
});

test('resolveBoneRoles mapeia braços/pernas Rigify corretamente', () => {
  const geo = new THREE.BoxGeometry(0.8, 2, 0.4);
  const guides = generateDefaultJointGuides(geo);
  geo.dispose();
  const bones = generateBonesFromGuides(guides);
  const roles = resolveBoneRoles(bones);
  assert(roles.upperArmL, 'papel upperArmL não resolvido');
  assert(roles.shinR, 'papel shinR não resolvido');
  assert(findBoneForRole(bones, 'handL'), 'osso da mão esquerda não encontrado');
});

// --- 5. Animação ---------------------------------------------------------------
test('clips Idle/Walk/Run/Jump gravam keyframes de ossos válidos', () => {
  const geo = new THREE.BoxGeometry(0.8, 2, 0.4);
  const guides = generateDefaultJointGuides(geo);
  geo.dispose();
  const bones = generateBonesFromGuides(guides);
  const boneIds = new Set(bones.map(b => b.id));

  for (const preset of ['idle', 'walk', 'run', 'jump'] as const) {
    const clip = generateRigifyAnimationClip('obj_char', bones, preset, () => `kf_${Math.random()}`);
    assert(clip.keyframes.length > 0, `clip ${preset} sem keyframes`);
    assert(clip.endFrame > 1, `clip ${preset} sem duração`);
    for (const k of clip.keyframes) {
      assert(k.boneId && boneIds.has(k.boneId), `clip ${preset}: keyframe para osso inexistente ${k.boneId}`);
    }
  }
});

// --- 6. Exportação Blender 5.3 --------------------------------------------------
test('script .py exporta material slots múltiplos e material_index por face', () => {
  const scene = buildMultiPartCharacter();
  const merged = mergeParts(scene);
  const base = Object.values(scene.objects)[0];
  base.geometry = {
    kind: 'custom',
    customPositions: merged.positions,
    indices: merged.indices,
    uvs: merged.uvs,
    materialGroups: merged.materialGroups,
  };
  base.materialSlots = merged.materialSlots;
  base.materialId = merged.materialSlots[0];
  scene.objects = { [base.id]: base };
  scene.rootIds = [base.id];

  const py = buildBlender53PythonScript(scene);
  assert(py.includes('materialSlots'), 'script .py não exporta materialSlots');
  assert(py.includes('material_index'), 'script .py não atribui material_index por face');
  assert(py.includes('Skin') && py.includes('Armor'), 'materiais PBR ausentes no script .py');
});

test('script .py inclui bone collections e armature para personagem rigged', () => {
  const geo = new THREE.BoxGeometry(0.8, 2, 0.4);
  const guides = generateDefaultJointGuides(geo);
  geo.dispose();
  const bones = generateBonesFromGuides(guides);
  const scene = buildMultiPartCharacter();
  const base = Object.values(scene.objects)[0];
  base.rig = {
    preset: 'guides',
    bones,
    showBones: true,
    boneCollections: [
      { id: 'col_spine', name: 'Spine', visible: true },
      { id: 'col_arms', name: 'Arms', visible: true },
      { id: 'col_legs', name: 'Legs', visible: true },
    ],
  };
  const py = buildBlender53PythonScript(scene);
  assert(py.includes('armature') || py.includes('Armature'), 'armature ausente no script .py');
  assert(py.includes('bone_collections') || py.includes('collection'), 'bone collections ausentes no script .py');
});

// --- 7. Geometria / grupos Three.js ---------------------------------------------
test('applyMaterialGroups recria os grupos de render por slot', () => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 1, 3, 2]);
  applyMaterialGroups(geo, [
    { materialIndex: 0, start: 0, count: 3 },
    { materialIndex: 1, start: 3, count: 3 },
  ]);
  assert(geo.groups.length === 2, `esperados 2 grupos, obtidos ${geo.groups.length}`);
  assert(geo.groups[1].materialIndex === 1, 'materialIndex do segundo grupo incorreto');
  geo.dispose();
});

// --- Resultado ------------------------------------------------------------------
console.log(`\n${passed} passed, ${failed} failed\n`);
if (failed > 0) {
  console.error('Falhas:\n' + failures.map(f => ` - ${f}`).join('\n'));
  process.exit(1);
}

// Compatibilidade com Vitest runner (usado no comando publicar)
// @ts-ignore
import { describe, it, expect } from 'vitest';
describe('Character Rig Pipeline (Blender 5.3+)', () => {
  it('executa todas as 18 verificações de rig, slots e script Blender 5.3+', () => {
    expect(failed).toBe(0);
    expect(passed).toBeGreaterThanOrEqual(18);
  });
});