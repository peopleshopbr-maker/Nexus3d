import * as THREE from 'three';
import { ALL_BONES, createNeutralPose } from '../data/studioPresets';
import type { BoneName, PoseData } from '../types/studio';

/**
 * Interface estrutural mínima para executar a suíte de validação 12-etapas
 * de forma 100% headless (desacoplada de Viewport3D, DOM e mannequinBuilder).
 */
export interface DeformationRigTarget {
  root: THREE.Object3D;
  bones: Record<BoneName, THREE.Bone>;
  skeleton: THREE.Skeleton;
  hipsRestY: number;
}

export type DeformationTestId =
  | 'raise_arms'
  | 'bend_elbows'
  | 'bend_knees'
  | 'rotate_hips'
  | 'tilt_torso'
  | 'arm_forward_reach'
  | 'shoulder_shrug'
  | 'wrist_flexion'
  | 'head_neck_turn'
  | 'deep_squat'
  | 'bilateral_symmetry'
  | 'rest';

export interface DeformationTestResult {
  testId: DeformationTestId;
  label: string;
  passed: boolean;
  warning: string | null;
  maxDisplacementMetric: number;
}

export function applyPoseToDeformationTarget(
  rig: DeformationRigTarget,
  pose: PoseData,
): void {
  for (const name of ALL_BONES) {
    const t = pose[name];
    const bone = rig.bones[name];
    if (!bone || !t) continue;
    if (name === 'Hips') {
      bone.position.set(t.pos[0], rig.hipsRestY + t.pos[1], t.pos[2]);
    }
    bone.rotation.set(
      THREE.MathUtils.degToRad(t.rot[0]),
      THREE.MathUtils.degToRad(t.rot[1]),
      THREE.MathUtils.degToRad(t.rot[2]),
    );
    bone.scale.set(t.scale[0], t.scale[1], t.scale[2]);
  }
  rig.root.updateMatrixWorld(true);
}

/**
 * Executa os 12 testes de deformação anatômica, simetria bilateral L/R e
 * integridade de skinWeight de forma pura/headless e restaura a pose original.
 */
export function runRigDeformationSuite(
  rig: DeformationRigTarget,
  restorePose: PoseData,
): DeformationTestResult[] {
  const specs: Array<{
    testId: DeformationTestId;
    label: string;
    patch: Partial<Record<BoneName, [number, number, number]>>;
    hipsPos?: [number, number, number];
    checkSymmetry?: boolean;
  }> = [
    {
      testId: 'raise_arms',
      label: '1. Levantar Braços (raise_arms)',
      patch: {
        LeftShoulder: [0, 0, -12],
        LeftUpperArm: [0, 0, -58],
        RightShoulder: [0, 0, 12],
        RightUpperArm: [0, 0, 58],
      },
    },
    {
      testId: 'bend_elbows',
      label: '2. Dobrar Cotovelos (bend_elbows)',
      patch: {
        LeftForearm: [0, 88, 0],
        RightForearm: [0, -88, 0],
      },
    },
    {
      testId: 'bend_knees',
      label: '3. Dobrar Joelhos (bend_knees)',
      patch: {
        LeftThigh: [-38, 0, 0],
        LeftShin: [68, 0, 0],
        RightThigh: [-38, 0, 0],
        RightShin: [68, 0, 0],
      },
    },
    {
      testId: 'rotate_hips',
      label: '4. Girar Quadril (rotate_hips)',
      patch: {
        Hips: [0, 32, 0],
        Spine: [0, -14, 0],
      },
    },
    {
      testId: 'tilt_torso',
      label: '5. Inclinar Tronco (tilt_torso)',
      patch: {
        Spine: [24, 0, 12],
        Chest: [18, 0, 8],
      },
    },
    {
      testId: 'arm_forward_reach',
      label: '6. Alcance Frontal dos Braços (arm_forward_reach)',
      patch: {
        LeftUpperArm: [-25, -75, 18],
        LeftForearm: [0, 35, 0],
        RightUpperArm: [-25, 75, -18],
        RightForearm: [0, -35, 0],
      },
    },
    {
      testId: 'shoulder_shrug',
      label: '7. Elevação de Clavículas/Ombros (shoulder_shrug)',
      patch: {
        LeftShoulder: [0, 0, -18],
        RightShoulder: [0, 0, 18],
      },
    },
    {
      testId: 'wrist_flexion',
      label: '8. Flexão e Torção de Punhos (wrist_flexion)',
      patch: {
        LeftHand: [35, 22, -28],
        RightHand: [35, -22, 28],
      },
    },
    {
      testId: 'head_neck_turn',
      label: '9. Rotação Cervical/Cabeça (head_neck_turn)',
      patch: {
        Neck: [12, 28, -8],
        Head: [8, 22, 6],
      },
    },
    {
      testId: 'deep_squat',
      label: '10. Agachamento Profundo Quadril/Tornozelo (deep_squat)',
      hipsPos: [0, -0.34, -0.05],
      patch: {
        Spine: [16, 0, 0],
        LeftThigh: [-72, 0, -6],
        LeftShin: [110, 0, 0],
        LeftFoot: [-32, 0, 0],
        RightThigh: [-72, 0, 6],
        RightShin: [110, 0, 0],
        RightFoot: [-32, 0, 0],
      },
    },
    {
      testId: 'bilateral_symmetry',
      label: '11. Simetria Bilateral L/R (bilateral_symmetry)',
      checkSymmetry: true,
      patch: {
        LeftUpperArm: [0, 0, 42],
        RightUpperArm: [0, 0, -42],
        LeftForearm: [0, 45, 0],
        RightForearm: [0, -45, 0],
        LeftThigh: [-24, 0, 0],
        RightThigh: [-24, 0, 0],
      },
    },
    {
      testId: 'rest',
      label: '12. Restaurar Pose Neutra (rest)',
      checkSymmetry: true,
      patch: {},
    },
  ];

  const rootPos = new THREE.Vector3();
  const bonePos = new THREE.Vector3();
  const leftPos = new THREE.Vector3();
  const rightPos = new THREE.Vector3();
  const results: DeformationTestResult[] = [];

  try {
    for (const spec of specs) {
      const testPose = createNeutralPose();
      if (spec.hipsPos) testPose.Hips.pos = [...spec.hipsPos];
      for (const bone of Object.keys(spec.patch) as BoneName[]) {
        const rot = spec.patch[bone];
        if (rot) testPose[bone].rot = [...rot];
      }
      applyPoseToDeformationTarget(rig, testPose);
      rig.skeleton.update();
      rig.root.getWorldPosition(rootPos);

      let skinnedMeshes = 0;
      let validWeights = 0;
      let badWeightVertices = 0;
      let nonFiniteBones = 0;
      let maxBoneWorldDelta = 0;

      for (const boneName of ALL_BONES) {
        rig.bones[boneName].getWorldPosition(bonePos);
        if (!Number.isFinite(bonePos.x) || !Number.isFinite(bonePos.y) || !Number.isFinite(bonePos.z)) {
          nonFiniteBones++;
          continue;
        }
        maxBoneWorldDelta = Math.max(maxBoneWorldDelta, bonePos.distanceTo(rootPos));
      }

      rig.root.traverse((obj) => {
        const sm = obj as THREE.SkinnedMesh;
        if (sm.isSkinnedMesh && sm.skeleton) {
          skinnedMeshes++;
          const sw = sm.geometry.getAttribute('skinWeight');
          if (sw && sw.count > 0) {
            validWeights++;
            const stride = Math.max(1, Math.floor(sw.count / 512));
            for (let v = 0; v < sw.count; v += stride) {
              const wSum =
                sw.getComponent(v, 0) +
                sw.getComponent(v, 1) +
                sw.getComponent(v, 2) +
                sw.getComponent(v, 3);
              if (!Number.isFinite(wSum) || Math.abs(wSum - 1) > 0.05) {
                badWeightVertices++;
                break;
              }
            }
          }
        }
      });

      let symmetryIssue: string | null = null;
      if (spec.checkSymmetry) {
        rig.bones.LeftHand.getWorldPosition(leftPos);
        rig.bones.RightHand.getWorldPosition(rightPos);
        const handAsym = Math.abs((leftPos.x - rootPos.x) + (rightPos.x - rootPos.x));
        const handSignOk = leftPos.x < rootPos.x && rightPos.x > rootPos.x;
        rig.bones.LeftFoot.getWorldPosition(leftPos);
        rig.bones.RightFoot.getWorldPosition(rightPos);
        const footAsym = Math.abs((leftPos.x - rootPos.x) + (rightPos.x - rootPos.x));
        if (!handSignOk || handAsym > 0.06 || footAsym > 0.06) {
          symmetryIssue = `Assimetria L/R detectada (mãos Δ=${handAsym.toFixed(3)}m, pés Δ=${footAsym.toFixed(3)}m).`;
        }
      }

      const hasSkinIssue = (skinnedMeshes > 0 && validWeights === 0) || badWeightVertices > 0;
      const passed =
        nonFiniteBones === 0 && !hasSkinIssue && !symmetryIssue && ALL_BONES.length >= 17;
      const warning =
        nonFiniteBones > 0
          ? `${nonFiniteBones} osso(s) com coordenadas NaN/Inf.`
          : hasSkinIssue
            ? 'SkinnedMesh com pesos de influência (skinWeight) ausentes ou desnormalizados.'
            : symmetryIssue;

      results.push({
        testId: spec.testId,
        label: spec.label,
        passed,
        warning,
        maxDisplacementMetric: Number(maxBoneWorldDelta.toFixed(3)),
      });
    }
  } finally {
    applyPoseToDeformationTarget(rig, restorePose);
    rig.skeleton.update();
  }

  return results;
}
