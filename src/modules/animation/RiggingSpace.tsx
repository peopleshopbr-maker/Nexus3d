import React, { useMemo, useState } from 'react';
import {
  Bone,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  Wand2,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Film,
} from 'lucide-react';
import * as THREE from 'three';
import { useProjectStore, getActiveScene } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { BoneNode, RigLimbId, SceneObject } from '../../store/types';
import { buildBufferGeometryFromSpec } from '../../lib/threeMeshBuilder';
import { buildSkinWeights, DEFAULT_BONE_COLLECTIONS, type RigPreset, type RigifyAnimPreset } from './riggingEngine';
import { ALL_BONES, createNeutralPose } from '../../data/studioPresets';
import { inferSkeletonBoneName } from '../../three/characterPreprocessor';
import {
  runRigDeformationSuite,
  type DeformationRigTarget,
  type DeformationTestResult,
} from '../../engine/deformationSuite';
import type { BoneName } from '../../types/studio';
import { Viewport3D } from '../viewport/Viewport3D';
import { AnimationTimelineDock } from './AnimationTimelineDock';
import { Button, Card, ErrorBoundary, Slider, Toggle } from '../../components/ui';

interface PickerJointDef {
  id: string;
  label: string;
  x: number;
  y: number;
  patterns: string[];
}

const HUMAN_PICKER_JOINTS: PickerJointDef[] = [
  { id: 'head', label: 'Cabeça', x: 90, y: 26, patterns: ['spine.006', 'head', 'cabeca'] },
  { id: 'neck', label: 'Pescoço', x: 90, y: 46, patterns: ['spine.004', 'neck'] },
  { id: 'chest', label: 'Peito', x: 90, y: 68, patterns: ['spine.003', 'chest', 'peito'] },
  { id: 'spine', label: 'Coluna', x: 90, y: 92, patterns: ['spine.001', 'spine1', 'coluna'] },
  { id: 'hips', label: 'Quadril', x: 90, y: 118, patterns: ['def-spine', 'hips', 'quadril'] },

  { id: 'clav_l', label: 'Ombro E', x: 64, y: 60, patterns: ['shoulder.l', 'upper_arm.l', 'arm_l', 'braco_e'] },
  { id: 'el_l', label: 'Cotovelo E', x: 42, y: 84, patterns: ['forearm.l', 'antebraco_e', 'elbow.l'] },
  { id: 'ha_l', label: 'Mão E', x: 24, y: 108, patterns: ['hand.l', 'wrist.l'] },

  { id: 'clav_r', label: 'Ombro D', x: 116, y: 60, patterns: ['shoulder.r', 'upper_arm.r', 'arm_r', 'braco_d'] },
  { id: 'el_r', label: 'Cotovelo D', x: 138, y: 84, patterns: ['forearm.r', 'antebraco_d', 'elbow.r'] },
  { id: 'ha_r', label: 'Mão D', x: 156, y: 108, patterns: ['hand.r', 'wrist.r'] },

  { id: 'th_l', label: 'Coxa E', x: 72, y: 134, patterns: ['thigh.l', 'coxa_e'] },
  { id: 'kn_l', label: 'Joelho E', x: 68, y: 176, patterns: ['shin.l', 'canela_e'] },
  { id: 'ft_l', label: 'Pé E', x: 66, y: 218, patterns: ['foot.l', 'ankle.l'] },

  { id: 'th_r', label: 'Coxa D', x: 108, y: 134, patterns: ['thigh.r', 'coxa_d'] },
  { id: 'kn_r', label: 'Joelho D', x: 112, y: 176, patterns: ['shin.r', 'canela_d'] },
  { id: 'ft_r', label: 'Pé D', x: 114, y: 218, patterns: ['foot.r', 'ankle.r'] },
];

const LIMB_META: Array<{ id: RigLimbId; label: string }> = [
  { id: 'armL', label: 'Braço E' },
  { id: 'armR', label: 'Braço D' },
  { id: 'legL', label: 'Perna E' },
  { id: 'legR', label: 'Perna D' },
];

function matchBoneByPatterns(bones: BoneNode[], patterns: string[]): BoneNode | undefined {
  for (const pat of patterns) {
    const found = bones.find(
      b => b.name.toLowerCase() === pat || b.name.toLowerCase().includes(pat) || b.id.toLowerCase().includes(pat)
    );
    if (found) return found;
  }
  return undefined;
}

export const RiggingSpace: React.FC = () => {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const selectedId = useProjectStore(s => s.selectedId);
  const selectedBoneId = useProjectStore(s => s.selectedBoneId);
  const weightPaintMode = useProjectStore(s => s.weightPaintMode);
  const timelineFrame = useProjectStore(s => s.timelineFrame);

  const selectObject = useProjectStore(s => s.selectObject);
  const setSelectedBoneId = useProjectStore(s => s.setSelectedBoneId);
  const createRigForObject = useProjectStore(s => s.createRigForObject);
  const initJointGuides = useProjectStore(s => s.initJointGuides);
  const updateJointGuidePos = useProjectStore(s => s.updateJointGuidePos);
  const generateRigFromGuides = useProjectStore(s => s.generateRigFromGuides);
  const toggleBoneCollection = useProjectStore(s => s.toggleBoneCollection);
  const setLimbIkFk = useProjectStore(s => s.setLimbIkFk);
  const applyTwoBoneIK = useProjectStore(s => s.applyTwoBoneIK);
  const toggleWeightPaintMode = useProjectStore(s => s.toggleWeightPaintMode);
  const toggleRigVisibility = useProjectStore(s => s.toggleRigVisibility);
  const updateBonePose = useProjectStore(s => s.updateBonePose);
  const resetObjectRigPose = useProjectStore(s => s.resetObjectRigPose);
  const removeObjectRig = useProjectStore(s => s.removeObjectRig);
  const insertKeyframe = useProjectStore(s => s.insertKeyframe);
  const applyRigifyAnimationPreset = useProjectStore(s => s.applyRigifyAnimationPreset);
  const pushToast = useProjectStore(s => s.pushToast);

  const [mirrorX, setMirrorX] = useState(true);
  const [activeLimb, setActiveLimb] = useState<RigLimbId>('armR');
  const [ikOffset, setIkOffset] = useState<[number, number, number]>([0, 0.25, 0.15]);
  const [deformReport, setDeformReport] = useState<DeformationTestResult[] | null>(null);
  const updateLayout = useSettingsStore(s => s.updateLayout);

  const meshObjects = useMemo(
    () => Object.values(scene.objects).filter((o): o is SceneObject => o.type === 'MESH'),
    [scene.objects]
  );

  const activeObj = useMemo(() => {
    if (selectedId && scene.objects[selectedId]?.type === 'MESH') {
      return scene.objects[selectedId];
    }
    return meshObjects.find(o => o.rig && o.rig.bones.length > 0) || meshObjects[0] || null;
  }, [selectedId, scene.objects, meshObjects]);

  const rig = activeObj?.rig;
  const bones = rig?.bones || [];
  const boneCollections = rig?.boneCollections || DEFAULT_BONE_COLLECTIONS;
  const guides = rig?.jointGuides || [];
  const selectedBone = bones.find(b => b.id === selectedBoneId) || bones[0] || null;

  const pickerBindings = useMemo(() => {
    return HUMAN_PICKER_JOINTS.map(j => ({
      ...j,
      bone: matchBoneByPatterns(bones, j.patterns),
    }));
  }, [bones]);

  const activeIkBlend = rig?.ikFkBlend?.[activeLimb] ?? 0;
  const activePoleAngle = rig?.ikPoleAngles?.[activeLimb] ?? 0;

  const applyPreset = (preset: RigPreset) => {
    if (!activeObj) {
      pushToast('warn', 'Nenhuma malha na cena', 'Adicione ou importe uma malha 3D primeiro.');
      return;
    }
    selectObject(activeObj.id, false);
    createRigForObject(activeObj.id, preset);
    setDeformReport(null);
    pushToast('success', 'Rig criado', `Esqueleto ${preset} gerado para ${activeObj.name}.`);
  };

  const runDeformationValidation = () => {
    if (!activeObj || !rig || bones.length === 0) {
      pushToast('warn', 'Sem Armature', 'Crie ou selecione uma malha com esqueleto primeiro.');
      return;
    }
    const geo = buildBufferGeometryFromSpec(activeObj);
    try {
      const root = new THREE.Group();
      const threeBones = new Map<string, THREE.Bone>();
      const boneRecord = {} as Record<BoneName, THREE.Bone>;

      for (const b of bones) {
        const tb = new THREE.Bone();
        tb.name = b.name;
        threeBones.set(b.id, tb);
      }
      for (const b of bones) {
        const tb = threeBones.get(b.id)!;
        const parentNode = b.parentBoneId ? bones.find(p => p.id === b.parentBoneId) : undefined;
        const parentTb = b.parentBoneId ? threeBones.get(b.parentBoneId) : undefined;
        if (parentTb && parentNode) {
          tb.position.set(
            b.restPos[0] - parentNode.restPos[0],
            b.restPos[1] - parentNode.restPos[1],
            b.restPos[2] - parentNode.restPos[2],
          );
          parentTb.add(tb);
        } else {
          tb.position.set(b.restPos[0], b.restPos[1], b.restPos[2]);
          root.add(tb);
        }
        const canonical = inferSkeletonBoneName(b.name, b.restPos[0]);
        if (canonical && !boneRecord[canonical]) {
          boneRecord[canonical] = tb;
        }
      }

      const fallbackRoot = boneRecord.Hips || threeBones.get(bones[0].id)!;
      const defaultX: Partial<Record<BoneName, number>> = {
        LeftShoulder: -0.1, LeftUpperArm: -0.22, LeftForearm: -0.42, LeftHand: -0.6,
        RightShoulder: 0.1, RightUpperArm: 0.22, RightForearm: 0.42, RightHand: 0.6,
        LeftThigh: -0.1, LeftShin: -0.1, LeftFoot: -0.1,
        RightThigh: 0.1, RightShin: 0.1, RightFoot: 0.1,
      };
      for (const canonical of ALL_BONES) {
        if (!boneRecord[canonical]) {
          const syn = new THREE.Bone();
          syn.name = canonical;
          syn.position.set(defaultX[canonical] ?? 0, canonical === 'Hips' ? 0.9 : 0.1, 0);
          if (canonical === 'Hips') {
            root.add(syn);
          } else {
            fallbackRoot.add(syn);
          }
          boneRecord[canonical] = syn;
        }
      }

      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
      const restPos = posAttr ? new Float32Array(posAttr.array as Float32Array) : new Float32Array(0);
      const skinCache = buildSkinWeights(
        restPos,
        bones,
        activeObj.geometry?.skinIndices,
        activeObj.geometry?.skinWeights,
      );
      if (posAttr && posAttr.count > 0) {
        geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinCache.boneIndices, skinCache.stride));
        geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinCache.boneWeights, skinCache.stride));
      }

      const skeletonBones = bones.map(b => threeBones.get(b.id)!);
      const skeleton = new THREE.Skeleton(skeletonBones);
      const sm = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
      sm.add(root);
      sm.bind(skeleton);

      const target: DeformationRigTarget = {
        root,
        bones: boneRecord,
        skeleton,
        hipsRestY: boneRecord.Hips.position.y,
      };
      const results = runRigDeformationSuite(target, createNeutralPose());
      setDeformReport(results);
      const passedCount = results.filter(r => r.passed).length;
      pushToast(
        passedCount === results.length ? 'success' : 'warn',
        `Validação AL3D (${passedCount}/${results.length})`,
        passedCount === results.length
          ? 'Skinning, simetria e amplitudes anatômicas aprovados.'
          : 'Algumas verificações reportaram avisos no rig.',
      );
      (sm.material as THREE.Material).dispose();
    } finally {
      geo.dispose();
    }
  };

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden bg-[#121212] text-xs">
      {/* Left Dock: Auto-Rig Presets, Joint Guides, Bone Collections, IK/FK & Weight Paint */}
      <aside className="w-72 shrink-0 bg-[#161617]/95 border-r border-[#414141]/45 flex flex-col min-h-0 overflow-y-auto p-3 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[#F2F2F2] flex items-center gap-1.5">
            <Bone className="w-3.5 h-3.5 text-[#4169E1]" /> Estrutura & Rigging
          </span>
          {activeObj?.rig && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => toggleRigVisibility(activeObj.id)}
                title={activeObj.rig.showBones ? 'Ocultar ossos na viewport' : 'Mostrar ossos na viewport'}
                className="p-1 rounded-[5px] bg-[#0C0C0D] border border-[#414141]/45 text-[#BDBDBD] hover:text-white cursor-pointer"
              >
                {activeObj.rig.showBones ? <Eye className="w-3.5 h-3.5 text-[#4169E1]" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => removeObjectRig(activeObj.id)}
                title="Remover Armature deste objeto"
                className="p-1 rounded-[5px] bg-[#0C0C0D] border border-[#414141]/45 text-[#8A8A8A] hover:text-[#E5484D] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Target Mesh Selector */}
        <div className="space-y-1">
          <label className="text-[10px] uppercase tracking-wider text-[#8A8A8A]">Malha Alvo</label>
          <select
            value={activeObj?.id || ''}
            onChange={e => {
              if (e.target.value) selectObject(e.target.value, false);
            }}
            className="w-full h-7 px-2 rounded-[6px] bg-[#0C0C0D] border border-[#414141]/55 text-xs text-[#F2F2F2] focus:outline-none focus:border-[#4169E1]"
          >
            {meshObjects.length === 0 && <option value="">Nenhuma malha na cena</option>}
            {meshObjects.map(m => (
              <option key={m.id} value={m.id}>
                {m.name} {m.rig ? `(${m.rig.bones.length} ossos)` : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Quick Auto-Rig Presets */}
        <Card sunken className="p-2.5 space-y-2">
          <div className="text-[10px] uppercase tracking-wider text-[#8A8A8A] flex items-center gap-1">
            <Wand2 className="w-3 h-3 text-[#4169E1]" /> Auto-Rig Rápido
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Button size="xs" variant="secondary" disabled={!activeObj} onClick={() => applyPreset('rigify-human')}>
              Rigify Human
            </Button>
            <Button size="xs" variant="secondary" disabled={!activeObj} onClick={() => applyPreset('rigify-quadruped')}>
              Quadrúpede
            </Button>
            <Button size="xs" variant="secondary" disabled={!activeObj} onClick={() => applyPreset('spine')}>
              Coluna
            </Button>
            <Button size="xs" variant="secondary" disabled={!activeObj} onClick={() => applyPreset('arm')}>
              Braço
            </Button>
          </div>
        </Card>

        {/* Auto-Rig Pro Style Joint Guides */}
        <Card sunken className="p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-[#8A8A8A]">Guias de Articulação</span>
            <Toggle checked={mirrorX} onChange={setMirrorX} label="Mirror X" />
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="xs"
              variant="secondary"
              className="flex-1 whitespace-nowrap"
              disabled={!activeObj}
              onClick={() => {
                if (!activeObj) return;
                selectObject(activeObj.id, false);
                initJointGuides(activeObj.id);
                pushToast('info', 'Guias criadas', 'Ajuste as juntas e gere o esqueleto.');
              }}
            >
              Inicializar Guias
            </Button>
            <Button
              size="xs"
              variant="primary"
              className="flex-1 whitespace-nowrap"
              disabled={!activeObj}
              onClick={() => {
                if (!activeObj) return;
                const ok = generateRigFromGuides(activeObj.id);
                if (ok) pushToast('success', 'Esqueleto gerado', 'Ossos e skinning vinculados às guias.');
              }}
            >
              Gerar Rig
            </Button>
          </div>

          {guides.length > 0 && activeObj && (
            <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1 border-t border-[#414141]/35 pt-2">
              {guides.map(g => (
                <div key={g.id} className="grid grid-cols-[1fr_auto] items-center gap-1.5 text-[10px]">
                  <span className="text-[#BDBDBD] truncate" title={g.boneName}>
                    {g.label}
                  </span>
                  <div className="flex items-center gap-1 font-mono">
                    {([0, 1, 2] as const).map((axisIdx, i) => (
                      <input
                        key={i}
                        type="number"
                        step={0.02}
                        value={Number(g.pos[axisIdx].toFixed(2))}
                        onChange={e => {
                          const next: [number, number, number] = [...g.pos];
                          next[axisIdx] = Number(e.target.value) || 0;
                          updateJointGuidePos(activeObj.id, g.id, next, mirrorX);
                        }}
                        title={['X', 'Y', 'Z'][axisIdx]}
                        className="w-11 h-5 px-1 rounded bg-[#161617] border border-[#414141]/45 text-center text-[10px] text-[#F2F2F2] focus:outline-none focus:border-[#4169E1]"
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Blender 5.3+ Bone Collections */}
        {rig && bones.length > 0 && activeObj && (
          <Card sunken className="p-2.5 space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-[#8A8A8A]">
              Bone Collections (Blender 5.3)
            </div>
            <div className="space-y-1">
              {boneCollections.map(col => {
                const count = bones.filter(b => (b.collection || 'col_def') === col.id).length;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => toggleBoneCollection(activeObj.id, col.id)}
                    className="w-full h-7 px-2 rounded-[6px] bg-[#161617] border border-[#414141]/40 hover:border-[#5A5A5A] flex items-center justify-between text-[11px] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 text-[#F2F2F2]">
                      {col.visible ? (
                        <Eye className="w-3 h-3 text-[#4169E1]" />
                      ) : (
                        <EyeOff className="w-3 h-3 text-[#5E5E5E]" />
                      )}
                      <span className={col.visible ? '' : 'text-[#5E5E5E] line-through'}>{col.name}</span>
                    </span>
                    <span className="font-mono text-[10px] text-[#8A8A8A]">{count}</span>
                  </button>
                );
              })}
            </div>
          </Card>
        )}

        {/* IK / FK Switch & Pole Target */}
        {rig && bones.length > 0 && activeObj && (
          <Card sunken className="p-2.5 space-y-2">
            <div className="text-[10px] uppercase tracking-wider text-[#8A8A8A] flex items-center gap-1">
              <Sliders className="w-3 h-3 text-[#4169E1]" /> IK / FK & Pole Angle
            </div>
            <div className="grid grid-cols-2 gap-1">
              {LIMB_META.map(limb => (
                <button
                  key={limb.id}
                  type="button"
                  onClick={() => setActiveLimb(limb.id)}
                  className={`h-6 px-2 rounded-[5px] text-[10px] font-medium cursor-pointer border ${
                    activeLimb === limb.id
                      ? 'bg-[#4169E1] border-[#4169E1] text-white'
                      : 'bg-[#161617] border-[#414141]/45 text-[#BDBDBD] hover:text-white'
                  }`}
                >
                  {limb.label}
                </button>
              ))}
            </div>

            <Slider
              label={`Modo ${activeIkBlend >= 0.5 ? 'IK' : 'FK'} (Blend)`}
              value={activeIkBlend}
              min={0}
              max={1}
              step={0.1}
              precision={1}
              onChange={val => setLimbIkFk(activeObj.id, activeLimb, val, activePoleAngle)}
            />
            <Slider
              label="Pole Angle (Cotovelo / Joelho)"
              value={activePoleAngle}
              min={-180}
              max={180}
              step={1}
              precision={0}
              unit="°"
              onChange={deg => setLimbIkFk(activeObj.id, activeLimb, Math.max(activeIkBlend, 1), deg)}
            />

            <div className="grid grid-cols-3 gap-1 pt-0.5">
              {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                <label key={axis} className="text-[9px] font-mono text-[#8A8A8A] flex flex-col gap-0.5">
                  <span>Δ{axis}</span>
                  <input
                    type="number"
                    step={0.05}
                    value={ikOffset[idx]}
                    onChange={e => {
                      const next: [number, number, number] = [...ikOffset];
                      next[idx] = Number(e.target.value) || 0;
                      setIkOffset(next);
                    }}
                    className="h-6 px-1 rounded bg-[#161617] border border-[#414141]/45 text-[10px] text-[#F2F2F2] text-center focus:outline-none"
                  />
                </label>
              ))}
            </div>

            <Button
              size="xs"
              variant="primary"
              className="w-full"
              onClick={() => {
                setLimbIkFk(activeObj.id, activeLimb, 1, activePoleAngle);
                const ok = applyTwoBoneIK(activeObj.id, activeLimb, ikOffset);
                if (!ok) {
                  pushToast('warn', 'Cadeia IK indisponível', 'Esta malha não possui ossos compatíveis com este membro.');
                }
              }}
            >
              Aplicar IK no Membro
            </Button>
          </Card>
        )}

        {/* Weight Paint Heatmap Toggle */}
        <Button
          size="sm"
          variant={weightPaintMode ? 'primary' : 'secondary'}
          className="w-full"
          disabled={!rig || bones.length === 0}
          onClick={toggleWeightPaintMode}
        >
          <Flame className="w-3.5 h-3.5" />
          <span>{weightPaintMode ? 'Desativar Weight Paint' : 'Weight Paint (Mapa de Calor)'}</span>
        </Button>

        {/* AL3D 12-Stage Rig Deformation Validator + LabActions Handoff */}
        <Card sunken className="p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-[#8A8A8A] flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-[#4169E1]" /> Validador AL3D (12 Etapas)
            </span>
            {deformReport && (
              <span className="font-mono text-[10px] text-[#93C5FD]">
                {deformReport.filter(r => r.passed).length}/{deformReport.length}
              </span>
            )}
          </div>
          <Button
            size="xs"
            variant="secondary"
            className="w-full"
            disabled={!rig || bones.length === 0}
            onClick={runDeformationValidation}
          >
            <ShieldCheck className="w-3 h-3 text-[#4169E1]" /> Executar Suite de Deformação
          </Button>
          {deformReport && (
            <div className="max-h-36 overflow-y-auto space-y-1 pt-1 border-t border-[#414141]/35">
              {deformReport.map(item => (
                <div key={item.testId} className="flex items-start gap-1.5 text-[10px]">
                  {item.passed ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[#E2E8F0] truncate">{item.label}</div>
                    {item.warning && <div className="text-amber-300 text-[9px]">{item.warning}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
          <Button
            size="xs"
            variant="accent"
            className="w-full"
            onClick={() => updateLayout({ activeSpace: 'labactions' })}
          >
            <Film className="w-3 h-3" /> Abrir LabActions Studio
          </Button>
        </Card>
      </aside>

      {/* Center: Interactive 3D Viewport + Timeline */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <ErrorBoundary name="Viewport Rigging">
          <Viewport3D isPt compact />
        </ErrorBoundary>
        <ErrorBoundary name="Timeline Rigging">
          <AnimationTimelineDock />
        </ErrorBoundary>
      </div>

      {/* Right Dock: Interactive 2D Rig Picker + Bone Pose & Action Slots */}
      <aside className="w-72 shrink-0 bg-[#161617]/95 border-l border-[#414141]/45 flex flex-col min-h-0 overflow-y-auto p-3 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[#F2F2F2]">2D Rig Picker</span>
          <span className="font-mono text-[10px] text-[#8A8A8A]">
            {bones.length > 0 ? `${bones.length} ossos` : 'Sem rig'}
          </span>
        </div>

        {/* Synchronized 2D Anatomical SVG Picker */}
        <Card sunken className="p-2 flex flex-col items-center">
          <svg viewBox="0 0 180 245" className="w-full max-w-[180px] h-auto select-none">
            {/* Anatomical reference silhouette lines */}
            <g stroke="#32343A" strokeWidth="2.5" strokeLinecap="round" fill="none">
              <circle cx="90" cy="26" r="13" fill="#18191D" />
              <line x1="90" y1="39" x2="90" y2="120" />
              <line x1="64" y1="60" x2="116" y2="60" />
              <line x1="64" y1="60" x2="42" y2="84" />
              <line x1="42" y1="84" x2="24" y2="108" />
              <line x1="116" y1="60" x2="138" y2="84" />
              <line x1="138" y1="84" x2="156" y2="108" />
              <line x1="72" y1="120" x2="108" y2="120" />
              <line x1="72" y1="134" x2="68" y2="176" />
              <line x1="68" y1="176" x2="66" y2="218" />
              <line x1="108" y1="134" x2="112" y2="176" />
              <line x1="112" y1="176" x2="114" y2="218" />
            </g>

            {pickerBindings.map(j => {
              const isMatched = Boolean(j.bone);
              const isSelected = Boolean(j.bone && selectedBone?.id === j.bone.id);
              return (
                <g
                  key={j.id}
                  onClick={() => {
                    if (j.bone) {
                      if (activeObj) selectObject(activeObj.id, false);
                      setSelectedBoneId(j.bone.id);
                    }
                  }}
                  className={isMatched ? 'cursor-pointer' : 'opacity-25'}
                >
                  <title>{j.bone ? `${j.label} (${j.bone.name})` : `${j.label} — sem osso mapeado`}</title>
                  <circle
                    cx={j.x}
                    cy={j.y}
                    r={isSelected ? 7 : 5.2}
                    fill={isSelected ? '#4169E1' : isMatched ? '#E0A93B' : '#414141'}
                    stroke={isSelected ? '#FFFFFF' : '#0C0C0D'}
                    strokeWidth={1.6}
                  />
                </g>
              );
            })}
          </svg>
          {selectedBone && (
            <div className="text-[11px] font-mono text-[#4169E1] mt-1 truncate max-w-full">
              {selectedBone.name}
            </div>
          )}
        </Card>

        {/* Active Bone Pose Controls */}
        {activeObj && selectedBone ? (
          <Card sunken className="p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#F2F2F2] truncate">{selectedBone.name}</span>
              <button
                type="button"
                onClick={() => resetObjectRigPose(activeObj.id)}
                title="Resetar Pose de todos os ossos"
                className="text-[10px] text-[#8A8A8A] hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" /> Resetar
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-[#8A8A8A]">Rotação (rad)</div>
              {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                <Slider
                  key={`rot_${axis}`}
                  label={`Rot ${axis}`}
                  value={selectedBone.rot[idx]}
                  min={-3.14}
                  max={3.14}
                  step={0.02}
                  precision={2}
                  onChange={val => {
                    const nextRot: [number, number, number] = [...selectedBone.rot];
                    nextRot[idx] = val;
                    updateBonePose(activeObj.id, selectedBone.id, { rot: nextRot }, false);
                  }}
                />
              ))}
            </div>

            <div className="space-y-1.5 pt-1 border-t border-[#414141]/35">
              <div className="text-[10px] uppercase tracking-wider text-[#8A8A8A]">Posição Local (m)</div>
              {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                <Slider
                  key={`pos_${axis}`}
                  label={`Pos ${axis}`}
                  value={selectedBone.pos[idx]}
                  min={-1.5}
                  max={1.5}
                  step={0.01}
                  precision={2}
                  onChange={val => {
                    const nextPos: [number, number, number] = [...selectedBone.pos];
                    nextPos[idx] = val;
                    updateBonePose(activeObj.id, selectedBone.id, { pos: nextPos }, false);
                  }}
                />
              ))}
            </div>

            <Button
              size="xs"
              variant="primary"
              className="w-full"
              onClick={() => {
                insertKeyframe({
                  targetId: activeObj.id,
                  boneId: selectedBone.id,
                  frame: timelineFrame,
                });
                pushToast('success', 'Keyframe gravado', `${selectedBone.name} no frame ${timelineFrame}.`);
              }}
            >
              <KeyRound className="w-3 h-3" /> + Keyframe Osso (I)
            </Button>
          </Card>
        ) : (
          <Card sunken className="p-3 text-[11px] text-[#8A8A8A]">
            Gere um rig ou inicialize as guias de articulação no painel esquerdo para posar os ossos.
          </Card>
        )}

        {/* Quick Bone Hierarchy List (covers quadruped / custom bones too) */}
        {bones.length > 0 && (
          <Card sunken className="p-2.5 space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-[#8A8A8A]">Lista de Ossos</div>
            <div className="max-h-36 overflow-y-auto space-y-0.5 pr-1">
              {bones.map(b => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBoneId(b.id)}
                  className={`w-full px-2 py-1 rounded-[5px] text-left text-[11px] font-mono truncate cursor-pointer ${
                    selectedBone?.id === b.id
                      ? 'bg-[#4169E1] text-white'
                      : 'text-[#BDBDBD] hover:bg-white/6 hover:text-white'
                  }`}
                >
                  {b.name}
                </button>
              ))}
            </div>
          </Card>
        )}

        {/* Quick Action Slots / Rigify Clips */}
        {activeObj && rig && bones.length > 0 && (
          <Card sunken className="p-2.5 space-y-2">
            <div className="text-[10px] uppercase tracking-wider text-[#8A8A8A] flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#4169E1]" /> Action Slots Rápidos
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['idle', 'Idle'],
                  ['walk', 'Walk'],
                  ['run', 'Run'],
                  ['jump', 'Jump'],
                  ['wave', 'Acenar'],
                ] as [RigifyAnimPreset, string][]
              ).map(([preset, label]) => (
                <Button
                  key={preset}
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    const ok = applyRigifyAnimationPreset(activeObj.id, preset);
                    if (ok) {
                      pushToast('success', `Action Slot ${label}`, `Animação aplicada em ${activeObj.name}.`);
                    } else {
                      pushToast('warn', 'Ossos incompatíveis', 'Use o preset Rigify Human para clips automáticos.');
                    }
                  }}
                >
                  <Play className="w-2.5 h-2.5 text-[#4169E1]" />
                  <span>{label}</span>
                </Button>
              ))}
            </div>
          </Card>
        )}
      </aside>
    </div>
  );
};
