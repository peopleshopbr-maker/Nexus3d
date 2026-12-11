import React, { useState, useMemo } from 'react';
import { Bone, Eye, EyeOff, RotateCcw, KeyRound, Trash2, Sparkles, Play, Sliders } from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import type { SceneObject } from '../../store/types';
import { SectionHeader, Button, Slider } from '../../components/ui';

const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;

type BoneGroupFilter = 'all' | 'spine' | 'arms' | 'legs';
type IkLimb = 'armL' | 'armR' | 'legL' | 'legR';

export const RiggingSection: React.FC<{ obj: SceneObject }> = ({ obj }) => {
  const selectedBoneId = useProjectStore(s => s.selectedBoneId);
  const timelineFrame = useProjectStore(s => s.timelineFrame);

  const setSelectedBoneId = useProjectStore(s => s.setSelectedBoneId);
  const createRigForObject = useProjectStore(s => s.createRigForObject);
  const updateBonePose = useProjectStore(s => s.updateBonePose);
  const resetObjectRigPose = useProjectStore(s => s.resetObjectRigPose);
  const toggleRigVisibility = useProjectStore(s => s.toggleRigVisibility);
  const removeObjectRig = useProjectStore(s => s.removeObjectRig);
  const insertKeyframe = useProjectStore(s => s.insertKeyframe);
  const applyRigifyAnimationPreset = useProjectStore(s => s.applyRigifyAnimationPreset);
  const applyTwoBoneIK = useProjectStore(s => s.applyTwoBoneIK);
  const pushToast = useProjectStore(s => s.pushToast);

  const [boneFilter, setBoneFilter] = useState<BoneGroupFilter>('all');
  const [ikLimb, setIkLimb] = useState<IkLimb>('armR');
  const [ikTarget, setIkTarget] = useState<[number, number, number]>([0, 0, 0]);

  const rig = obj.rig;
  const activeBone = rig?.bones.find(b => b.id === selectedBoneId) || rig?.bones[0];

  const filteredBones = useMemo(() => {
    if (!rig?.bones) return [];
    if (boneFilter === 'all') return rig.bones;
    return rig.bones.filter(b => {
      const n = b.name.toLowerCase();
      if (boneFilter === 'spine') {
        return n.includes('spine') || n.includes('hips') || n.includes('quadril') || n.includes('coluna') || n.includes('peito') || n.includes('cabeca') || n.includes('head') || n.includes('tail');
      }
      if (boneFilter === 'arms') {
        return n.includes('arm') || n.includes('shoulder') || n.includes('hand') || n.includes('braco') || n.includes('clav');
      }
      return n.includes('thigh') || n.includes('shin') || n.includes('foot') || n.includes('leg') || n.includes('coxa') || n.includes('canela');
    });
  }, [rig?.bones, boneFilter]);

  if (obj.type !== 'MESH') return null;

  const handleIkChange = (axis: 0 | 1 | 2, val: number) => {
    const next: [number, number, number] = [...ikTarget] as [number, number, number];
    next[axis] = val;
    setIkTarget(next);
    applyTwoBoneIK(obj.id, ikLimb, next);
  };

  return (
    <SectionHeader title="Rigify Meta-Rig & Armature" icon={<Bone className="w-3.5 h-3.5 text-[#4169E1]" />}>
      {!rig || rig.bones.length === 0 ? (
        <div className="space-y-2">
          <div className="text-[11px] text-[#8A8A8A]">
            Gere um Meta-Rig padrão Blender Rigify ajustado automaticamente aos limites da malha:
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <Button
              size="xs"
              variant="primary"
              onClick={() => {
                createRigForObject(obj.id, 'rigify-human');
                pushToast('success', 'Rigify Human Meta-Rig criado', '19 ossos DEF alinhados à malha.');
              }}
            >
              <Sparkles className="w-3 h-3" /> Rigify Human Meta-Rig (19 DEF)
            </Button>
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                size="xs"
                variant="secondary"
                onClick={() => {
                  createRigForObject(obj.id, 'rigify-quadruped');
                  pushToast('success', 'Rigify Quadrúpede criado', '15 ossos DEF com coluna, patas e cauda.');
                }}
              >
                Quadrúpede (15)
              </Button>
              <Button
                size="xs"
                variant="secondary"
                onClick={() => {
                  createRigForObject(obj.id, 'humanoid');
                  pushToast('success', 'Rig Humanoide criado', '12 ossos básicos.');
                }}
              >
                Humanoide (12)
              </Button>
              <Button
                size="xs"
                variant="secondary"
                onClick={() => {
                  createRigForObject(obj.id, 'spine');
                  pushToast('success', 'Rig Coluna criado', '5 ossos em cadeia.');
                }}
              >
                Coluna (5)
              </Button>
              <Button
                size="xs"
                variant="secondary"
                onClick={() => {
                  createRigForObject(obj.id, 'arm');
                  pushToast('success', 'Rig Braço criado', '3 ossos articulados.');
                }}
              >
                Braço (3)
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Quick rig toolbar */}
          <div className="flex items-center justify-between gap-1">
            <Button
              size="xs"
              variant={rig.showBones ? 'primary' : 'secondary'}
              onClick={() => toggleRigVisibility(obj.id)}
              title="Mostrar/ocultar ossos na viewport"
            >
              {rig.showBones ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              <span>{rig.showBones ? 'Ossos Visíveis' : 'Ocultos'}</span>
            </Button>
            <Button
              size="xs"
              variant="secondary"
              onClick={() => {
                resetObjectRigPose(obj.id);
                setIkTarget([0, 0, 0]);
              }}
              title="Resetar pose para posição de repouso (Rest Pose)"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Rest Pose</span>
            </Button>
            <button
              type="button"
              onClick={() => removeObjectRig(obj.id)}
              title="Remover Armature"
              className="p-1.5 rounded-[6px] text-[#8A8A8A] hover:text-[#E5484D] hover:bg-white/5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Rigify Pose Library / Action Clips */}
          <div className="p-2 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 space-y-1.5">
            <div className="text-[10px] text-[#8A8A8A] flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Play className="w-3 h-3 text-[#4169E1]" /> Ciclos Rigify (Animação)
              </span>
              <span className="font-mono text-[9px] text-[#4169E1] uppercase">{rig.preset || 'rig'}</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['idle', 'Idle'],
                  ['walk', 'Walk Cycle'],
                  ['wave', 'Aceno'],
                ] as const
              ).map(([preset, label]) => (
                <Button
                  key={preset}
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    const ok = applyRigifyAnimationPreset(obj.id, preset);
                    if (ok) {
                      pushToast('success', `Rigify ${label}`, 'Keyframes gravados e timeline reproduzindo.');
                    } else {
                      pushToast('warn', 'Ossos incompatíveis', 'Use Rigify Human ou Humanoide para gerar este ciclo.');
                    }
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>

          {/* Rigify Bone Collections Filter + Bone List */}
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-[10px] text-[#8A8A8A]">Ossos ({rig.bones.length})</span>
              <div className="flex items-center gap-0.5 bg-[#0C0C0D] p-0.5 rounded-[5px] border border-[#414141]/40">
                {(
                  [
                    ['all', 'Todos'],
                    ['spine', 'Coluna'],
                    ['arms', 'Braços'],
                    ['legs', 'Pernas'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setBoneFilter(k)}
                    className={`px-1.5 py-0.5 rounded text-[9px] cursor-pointer ${
                      boneFilter === k ? 'bg-[#4169E1] text-white' : 'text-[#8A8A8A] hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="max-h-28 overflow-y-auto rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 p-1 space-y-0.5">
              {filteredBones.map(b => {
                const isSel = activeBone?.id === b.id;
                const hasDelta =
                  Math.abs(b.rot[0]) > 0.01 ||
                  Math.abs(b.rot[1]) > 0.01 ||
                  Math.abs(b.rot[2]) > 0.01 ||
                  Math.abs(b.pos[0]) > 0.01 ||
                  Math.abs(b.pos[1]) > 0.01 ||
                  Math.abs(b.pos[2]) > 0.01;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBoneId(b.id)}
                    className={`w-full text-left px-2 py-1 rounded-[5px] text-[11px] flex items-center justify-between cursor-pointer ${
                      isSel
                        ? 'bg-[#4169E1]/25 border border-[#4169E1]/50 text-[#F2F2F2]'
                        : 'text-[#BDBDBD] hover:bg-white/5'
                    }`}
                  >
                    <span className="truncate font-mono">
                      {b.parentBoneId ? '↳ ' : ''}
                      {b.name}
                    </span>
                    {hasDelta && <span className="w-1.5 h-1.5 rounded-full bg-[#E0A93B] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rigify 2-Bone Analytical IK Limb Solver */}
          <div className="p-2 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-[#8A8A8A] flex items-center gap-1">
                <Sliders className="w-3 h-3 text-[#4169E1]" /> Rigify IK Solver (2-Bone)
              </span>
              <button
                type="button"
                onClick={() => setIkTarget([0, 0, 0])}
                className="text-[9px] text-[#8A8A8A] hover:text-white cursor-pointer"
              >
                Zerar IK
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ['armL', 'Braço E'],
                  ['armR', 'Braço D'],
                  ['legL', 'Perna E'],
                  ['legR', 'Perna D'],
                ] as const
              ).map(([limb, label]) => (
                <button
                  key={limb}
                  type="button"
                  onClick={() => {
                    setIkLimb(limb);
                    setIkTarget([0, 0, 0]);
                  }}
                  className={`py-1 rounded text-[10px] cursor-pointer ${
                    ikLimb === limb
                      ? 'bg-[#4169E1] text-white font-medium'
                      : 'bg-[#161617] text-[#BDBDBD] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                <Slider
                  key={axis}
                  label={axis}
                  value={ikTarget[idx]}
                  min={-0.8}
                  max={0.8}
                  step={0.02}
                  unit="m"
                  onChange={v => handleIkChange(idx as 0 | 1 | 2, v)}
                />
              ))}
            </div>
          </div>

          {/* Active Bone Pose Controls */}
          {activeBone && (
            <div className="p-2 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#4169E1] truncate">Pose: {activeBone.name}</span>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    insertKeyframe({ targetId: obj.id, boneId: activeBone.id, frame: timelineFrame });
                    pushToast('success', 'Keyframe de Osso', `${activeBone.name} gravado no Frame ${timelineFrame}.`);
                  }}
                >
                  <KeyRound className="w-3 h-3 text-[#E0A93B]" /> Key (F{timelineFrame})
                </Button>
              </div>

              <div>
                <span className="text-[10px] text-[#8A8A8A] block mb-1">Rotação do Osso (°)</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                    <Slider
                      key={axis}
                      label={axis}
                      value={activeBone.rot[idx] * RAD2DEG}
                      min={-160}
                      max={160}
                      step={1}
                      precision={0}
                      unit="°"
                      onChange={deg => {
                        const next = [...activeBone.rot] as [number, number, number];
                        next[idx] = deg * DEG2RAD;
                        updateBonePose(obj.id, activeBone.id, { rot: next }, false);
                      }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] text-[#8A8A8A] block mb-1">Deslocamento Local (m)</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                    <Slider
                      key={axis}
                      label={axis}
                      value={activeBone.pos[idx]}
                      min={-1.5}
                      max={1.5}
                      step={0.02}
                      onChange={v => {
                        const next = [...activeBone.pos] as [number, number, number];
                        next[idx] = v;
                        updateBonePose(obj.id, activeBone.id, { pos: next }, false);
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </SectionHeader>
  );
};
