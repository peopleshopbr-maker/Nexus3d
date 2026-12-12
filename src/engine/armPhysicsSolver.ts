import * as THREE from 'three';
import { ArmPhysicsSettings, BoneName, PoseData, ScenePropPiece } from '../types/studio';
import { clampBoneRotation, solveTwoBoneIK } from './animationEngine';

/** Minimal structural rig interface so physics remains decoupled from Viewport3D / mannequinBuilder. */
export interface PhysicsRigTarget {
  root: THREE.Object3D;
  bones: Record<BoneName, THREE.Bone>;
}

export interface CapsuleCollider {
  a: THREE.Vector3;
  b: THREE.Vector3;
  radius: number;
  kind: 'body' | 'arm';
}

interface LocalBox {
  min: THREE.Vector3;
  max: THREE.Vector3;
}

interface SceneBoxCollider {
  invMatrix: THREE.Matrix4;
  worldMatrix: THREE.Matrix4;
  scale: number;
  boxes: LocalBox[];
}

export interface ArmSidePhysicsState {
  initialized: boolean;
  upperRot: THREE.Vector3;
  upperVel: THREE.Vector3;
  forearmRot: THREE.Vector3;
  forearmVel: THREE.Vector3;
  handRot: THREE.Vector3;
  handVel: THREE.Vector3;
  prevShoulderPos: THREE.Vector3;
  prevShoulderVel: THREE.Vector3;
}

export interface ArmPhysicsRuntime {
  left: ArmSidePhysicsState;
  right: ArmSidePhysicsState;
  isSettled: boolean;
  bodyColliders: CapsuleCollider[];
  armColliders: CapsuleCollider[];
}

function makeSideState(): ArmSidePhysicsState {
  return {
    initialized: false,
    upperRot: new THREE.Vector3(),
    upperVel: new THREE.Vector3(),
    forearmRot: new THREE.Vector3(),
    forearmVel: new THREE.Vector3(),
    handRot: new THREE.Vector3(),
    handVel: new THREE.Vector3(),
    prevShoulderPos: new THREE.Vector3(),
    prevShoulderVel: new THREE.Vector3(),
  };
}

export function createArmPhysicsRuntime(): ArmPhysicsRuntime {
  return {
    left: makeSideState(),
    right: makeSideState(),
    isSettled: true,
    bodyColliders: [],
    armColliders: [],
  };
}

export function resetArmPhysicsRuntime(runtime: ArmPhysicsRuntime): void {
  runtime.left.initialized = false;
  runtime.right.initialized = false;
  runtime.left.upperVel.set(0, 0, 0);
  runtime.left.forearmVel.set(0, 0, 0);
  runtime.left.handVel.set(0, 0, 0);
  runtime.right.upperVel.set(0, 0, 0);
  runtime.right.forearmVel.set(0, 0, 0);
  runtime.right.handVel.set(0, 0, 0);
  runtime.isSettled = true;
}

const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _closest = new THREE.Vector3();
const _diff = new THREE.Vector3();
const _ab = new THREE.Vector3();
const _localPt = new THREE.Vector3();
const _localClamped = new THREE.Vector3();
const _localPush = new THREE.Vector3();
const _worldPush = new THREE.Vector3();
const _qRot = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();

function pushOutFromCapsule(
  point: THREE.Vector3,
  pointRadius: number,
  cap: CapsuleCollider,
  outPush: THREE.Vector3,
): boolean {
  _ab.subVectors(cap.b, cap.a);
  const lenSq = _ab.lengthSq();
  let t = 0;
  if (lenSq > 1e-8) {
    t = Math.max(0, Math.min(1, _diff.subVectors(point, cap.a).dot(_ab) / lenSq));
  }
  _closest.copy(cap.a).addScaledVector(_ab, t);
  _diff.subVectors(point, _closest);
  const distSq = _diff.lengthSq();
  const minDist = cap.radius + pointRadius;

  if (distSq >= minDist * minDist) return false;

  const dist = Math.sqrt(distSq);
  if (dist > 1e-5) {
    outPush.copy(_diff).multiplyScalar((minDist - dist) / dist);
  } else {
    // Degenerate center overlap: push laterally away from midline
    outPush.set(point.x >= 0 ? 1 : -1, 0.25, 0.35).normalize().multiplyScalar(minDist);
  }
  return true;
}

function buildSceneColliders(pieces: ScenePropPiece[]): SceneBoxCollider[] {
  const result: SceneBoxCollider[] = [];

  for (const piece of pieces) {
    if (!piece.visible) continue;
    const boxes: LocalBox[] = [];

    if (piece.kind === 'wall') {
      boxes.push({
        min: new THREE.Vector3(-1.3, 0, -0.09),
        max: new THREE.Vector3(1.3, 1.0, 0.09),
      });
    } else if (piece.kind === 'table-chair') {
      boxes.push({
        min: new THREE.Vector3(-0.6, 0.7, -0.35),
        max: new THREE.Vector3(0.6, 0.78, 0.35),
      });
      boxes.push({
        min: new THREE.Vector3(-0.22, 0.42, 0.36),
        max: new THREE.Vector3(0.22, 0.9, 0.8),
      });
    } else if (piece.kind === 'house') {
      const floors = piece.floors ?? 2;
      const w = piece.width ?? 4.2;
      const d = piece.depth ?? 3.6;
      const h = floors * 2.4;
      boxes.push({
        min: new THREE.Vector3(-w / 2, 0, -d / 2),
        max: new THREE.Vector3(w / 2, h, d / 2),
      });
    } else if (piece.kind === 'tree') {
      boxes.push({
        min: new THREE.Vector3(-0.22, 0, -0.22),
        max: new THREE.Vector3(0.22, 1.6, 0.22),
      });
      boxes.push({
        min: new THREE.Vector3(-0.9, 1.4, -0.9),
        max: new THREE.Vector3(0.9, 3.2, 0.9),
      });
    } else {
      boxes.push({
        min: new THREE.Vector3(-1.6, 0, -1.6),
        max: new THREE.Vector3(1.6, 4.5, 1.6),
      });
    }

    const pos = new THREE.Vector3(...piece.position);
    _qRot.setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(piece.rotationY));
    const s = Math.max(0.1, piece.scale || 1);
    _scaleVec.set(s, s, s);
    const worldMatrix = new THREE.Matrix4().compose(pos, _qRot, _scaleVec);
    const invMatrix = worldMatrix.clone().invert();

    result.push({ invMatrix, worldMatrix, scale: s, boxes });
  }

  return result;
}

function pushOutFromSceneBox(
  pointWorld: THREE.Vector3,
  pointRadius: number,
  col: SceneBoxCollider,
  outPush: THREE.Vector3,
): boolean {
  _localPt.copy(pointWorld).applyMatrix4(col.invMatrix);
  const localRadius = pointRadius / col.scale;
  let collided = false;
  outPush.set(0, 0, 0);

  for (const box of col.boxes) {
    _localClamped.set(
      Math.max(box.min.x, Math.min(box.max.x, _localPt.x)),
      Math.max(box.min.y, Math.min(box.max.y, _localPt.y)),
      Math.max(box.min.z, Math.min(box.max.z, _localPt.z)),
    );

    _localPush.subVectors(_localPt, _localClamped);
    const distSq = _localPush.lengthSq();

    if (distSq < localRadius * localRadius) {
      const dist = Math.sqrt(distSq);
      if (dist > 1e-5) {
        _localPush.multiplyScalar((localRadius - dist) / dist);
      } else {
        // Inside box: push along nearest face
        const dxMin = Math.abs(_localPt.x - box.min.x);
        const dxMax = Math.abs(box.max.x - _localPt.x);
        const dyMin = Math.abs(_localPt.y - box.min.y);
        const dyMax = Math.abs(box.max.y - _localPt.y);
        const dzMin = Math.abs(_localPt.z - box.min.z);
        const dzMax = Math.abs(box.max.z - _localPt.z);
        const minPen = Math.min(dxMin, dxMax, dyMin, dyMax, dzMin, dzMax);
        if (minPen === dyMax) _localPush.set(0, dyMax + localRadius, 0);
        else if (minPen === dxMin) _localPush.set(-(dxMin + localRadius), 0, 0);
        else if (minPen === dxMax) _localPush.set(dxMax + localRadius, 0, 0);
        else if (minPen === dzMin) _localPush.set(0, 0, -(dzMin + localRadius));
        else if (minPen === dzMax) _localPush.set(0, 0, dzMax + localRadius);
        else _localPush.set(0, -(dyMin + localRadius), 0);
      }
      _worldPush.copy(_localPush).transformDirection(col.worldMatrix).multiplyScalar(_localPush.length() * col.scale);
      outPush.add(_worldPush);
      collided = true;
    }
  }

  return collided;
}

export function buildBodyColliders(rig: PhysicsRigTarget, scaleH: number): CapsuleCollider[] {
  const hipsPos = new THREE.Vector3();
  const spinePos = new THREE.Vector3();
  const chestPos = new THREE.Vector3();
  const headPos = new THREE.Vector3();
  const lThighPos = new THREE.Vector3();
  const lShinPos = new THREE.Vector3();
  const rThighPos = new THREE.Vector3();
  const rShinPos = new THREE.Vector3();

  rig.bones.Hips.getWorldPosition(hipsPos);
  rig.bones.Spine.getWorldPosition(spinePos);
  rig.bones.Chest.getWorldPosition(chestPos);
  rig.bones.Head.getWorldPosition(headPos);
  rig.bones.LeftThigh.getWorldPosition(lThighPos);
  rig.bones.LeftShin.getWorldPosition(lShinPos);
  rig.bones.RightThigh.getWorldPosition(rThighPos);
  rig.bones.RightShin.getWorldPosition(rShinPos);

  const chestTop = chestPos.clone().add(new THREE.Vector3(0, 0.17 * scaleH, 0));
  const headTop = headPos.clone().add(new THREE.Vector3(0, 0.11 * scaleH, 0.01 * scaleH));

  return [
    {
      a: hipsPos.clone().add(new THREE.Vector3(0, -0.02 * scaleH, 0)),
      b: spinePos.clone(),
      radius: 0.145 * scaleH,
      kind: 'body',
    },
    {
      a: spinePos.clone(),
      b: chestPos.clone().add(new THREE.Vector3(0, 0.04 * scaleH, 0)),
      radius: 0.138 * scaleH,
      kind: 'body',
    },
    {
      a: chestPos.clone().add(new THREE.Vector3(-0.045 * scaleH, 0.05 * scaleH, 0)),
      b: chestTop.clone().add(new THREE.Vector3(-0.045 * scaleH, 0, 0)),
      radius: 0.135 * scaleH,
      kind: 'body',
    },
    {
      a: chestPos.clone().add(new THREE.Vector3(0.045 * scaleH, 0.05 * scaleH, 0)),
      b: chestTop.clone().add(new THREE.Vector3(0.045 * scaleH, 0, 0)),
      radius: 0.135 * scaleH,
      kind: 'body',
    },
    {
      a: headPos.clone().add(new THREE.Vector3(0, 0.05 * scaleH, 0)),
      b: headTop,
      radius: 0.112 * scaleH,
      kind: 'body',
    },
    {
      a: lThighPos.clone(),
      b: lShinPos.clone(),
      radius: 0.092 * scaleH,
      kind: 'body',
    },
    {
      a: rThighPos.clone(),
      b: rShinPos.clone(),
      radius: 0.092 * scaleH,
      kind: 'body',
    },
  ];
}

function stepSpringVec3(
  cur: THREE.Vector3,
  vel: THREE.Vector3,
  target: THREE.Vector3,
  stiffnessNorm: number,
  dampingNorm: number,
  dt: number,
): void {
  const k = 28 + stiffnessNorm * 185;
  const c = 4.5 + dampingNorm * 22;
  const subSteps = dt > 0.016 ? 2 : 1;
  const h = dt / subSteps;

  for (let i = 0; i < subSteps; i++) {
    const ax = k * (target.x - cur.x) - c * vel.x;
    const ay = k * (target.y - cur.y) - c * vel.y;
    const az = k * (target.z - cur.z) - c * vel.z;
    vel.x += ax * h;
    vel.y += ay * h;
    vel.z += az * h;
    cur.x += vel.x * h;
    cur.y += vel.y * h;
    cur.z += vel.z * h;
  }
}

function writeBoneDeg(bone: THREE.Bone, rot: [number, number, number]): void {
  bone.rotation.set(
    THREE.MathUtils.degToRad(rot[0]),
    THREE.MathUtils.degToRad(rot[1]),
    THREE.MathUtils.degToRad(rot[2]),
  );
}

/**
 * Steps arm physics (spring stiffness, damping, gravity sag, inertial follow-through,
 * body/environment collision push-out, and biomechanical joint limits) directly onto the rig.
 * Returns true if the simulation is still moving and requests another frame.
 */
export function applyArmPhysicsToRig(params: {
  rig: PhysicsRigTarget;
  pose: PoseData;
  settings: ArmPhysicsSettings;
  scenePieces: ScenePropPiece[];
  runtime: ArmPhysicsRuntime;
  dt: number;
  characterHeight: number;
  activeManipulatedBone: BoneName | null;
}): boolean {
  const {
    rig,
    pose,
    settings,
    scenePieces,
    runtime,
    dt,
    characterHeight,
    activeManipulatedBone,
  } = params;

  const scaleH = Math.max(0.4, characterHeight / 1.78);
  const clampedDt = Math.max(0, Math.min(0.05, dt));

  if (!settings.enabled) {
    runtime.isSettled = true;
    runtime.bodyColliders = [];
    runtime.armColliders = [];
    return false;
  }

  rig.root.updateMatrixWorld(true);
  const bodyColliders = settings.bodyCollision ? buildBodyColliders(rig, scaleH) : [];
  const sceneColliders = settings.envCollision ? buildSceneColliders(scenePieces) : [];
  runtime.bodyColliders = bodyColliders;
  runtime.armColliders = [];

  let totalSpeed = 0;

  const processSide = (
    side: 'Left' | 'Right',
    state: ArmSidePhysicsState,
  ) => {
    const signX: -1 | 1 = side === 'Left' ? -1 : 1;
    const shoulderName: BoneName = `${side}Shoulder`;
    const upperName: BoneName = `${side}UpperArm`;
    const forearmName: BoneName = `${side}Forearm`;
    const handName: BoneName = `${side}Hand`;

    const isUserDraggingSide =
      activeManipulatedBone === shoulderName ||
      activeManipulatedBone === upperName ||
      activeManipulatedBone === forearmName ||
      activeManipulatedBone === handName;

    const targetUpper = new THREE.Vector3(...pose[upperName].rot);
    const targetForearm = new THREE.Vector3(...pose[forearmName].rot);
    const targetHand = new THREE.Vector3(...pose[handName].rot);

    const isNeutralArmRest =
      Math.abs(targetUpper.x) < 0.05 &&
      Math.abs(targetUpper.y) < 0.05 &&
      Math.abs(targetUpper.z) < 0.05 &&
      Math.abs(targetForearm.x) < 0.05 &&
      Math.abs(targetForearm.y) < 0.05 &&
      Math.abs(targetForearm.z) < 0.05 &&
      Math.abs(pose.Spine.rot[0]) < 0.05 &&
      Math.abs(pose.Chest.rot[0]) < 0.05;

    // Apply gravity sag when stiffness < 1 (pulls raised arms gently down along Z, keeping neutral T-Pose flat)
    if (settings.gravityScale > 0 && !isUserDraggingSide && !isNeutralArmRest) {
      const looseness = 1 - settings.stiffness;
      const upperZRad = THREE.MathUtils.degToRad(targetUpper.z);
      const horizFactor = Math.max(0.25, Math.abs(Math.cos(upperZRad)));
      const gravityDroopDeg = settings.gravityScale * looseness * 26 * horizFactor;
      targetUpper.z += signX < 0 ? gravityDroopDeg : -gravityDroopDeg;
      targetForearm.z += signX < 0 ? gravityDroopDeg * 0.45 : -gravityDroopDeg * 0.45;
    }

    const shoulderWorld = new THREE.Vector3();
    rig.bones[upperName].getWorldPosition(shoulderWorld);

    if (!state.initialized || isUserDraggingSide) {
      state.upperRot.copy(targetUpper);
      state.forearmRot.copy(targetForearm);
      state.handRot.copy(targetHand);
      state.upperVel.set(0, 0, 0);
      state.forearmVel.set(0, 0, 0);
      state.handVel.set(0, 0, 0);
      state.prevShoulderPos.copy(shoulderWorld);
      state.prevShoulderVel.set(0, 0, 0);
      state.initialized = true;
    } else if (clampedDt > 0) {
      // Inertial follow-through from torso/shoulder acceleration
      const velNow = shoulderWorld
        .clone()
        .sub(state.prevShoulderPos)
        .divideScalar(Math.max(1e-4, clampedDt));
      const accel = velNow.clone().sub(state.prevShoulderVel).divideScalar(Math.max(1e-4, clampedDt));
      accel.clampLength(0, 14);
      state.prevShoulderPos.copy(shoulderWorld);
      state.prevShoulderVel.copy(velNow);

      const looseness = 1 - settings.stiffness;
      if (looseness > 0.02) {
        state.upperVel.y += -accel.z * looseness * 16 * signX * clampedDt;
        state.upperVel.z += -accel.y * looseness * 14 * signX * clampedDt;
        state.forearmVel.y += -accel.z * looseness * 22 * signX * clampedDt;
        state.handVel.z += -accel.y * looseness * 18 * signX * clampedDt;
      }

      stepSpringVec3(state.upperRot, state.upperVel, targetUpper, settings.stiffness, settings.damping, clampedDt);
      stepSpringVec3(state.forearmRot, state.forearmVel, targetForearm, settings.stiffness, settings.damping, clampedDt);
      stepSpringVec3(state.handRot, state.handVel, targetHand, Math.min(1, settings.stiffness + 0.1), settings.damping, clampedDt);
    }

    // Apply biomechanical joint constraints first
    let upperRotArr: [number, number, number] = [state.upperRot.x, state.upperRot.y, state.upperRot.z];
    let forearmRotArr: [number, number, number] = [state.forearmRot.x, state.forearmRot.y, state.forearmRot.z];
    let handRotArr: [number, number, number] = [state.handRot.x, state.handRot.y, state.handRot.z];

    if (settings.jointConstraints) {
      upperRotArr = clampBoneRotation(upperName, upperRotArr);
      forearmRotArr = clampBoneRotation(forearmName, forearmRotArr);
      handRotArr = clampBoneRotation(handName, handRotArr);
    }

    writeBoneDeg(rig.bones[upperName], upperRotArr);
    writeBoneDeg(rig.bones[forearmName], forearmRotArr);
    writeBoneDeg(rig.bones[handName], handRotArr);
    rig.root.updateMatrixWorld(true);

    // Collision Detection & Constrained 2-Bone Deflection
    if (!isUserDraggingSide && (settings.bodyCollision || settings.envCollision)) {
      const upperBone = rig.bones[upperName];
      const forearmBone = rig.bones[forearmName];
      const handBone = rig.bones[handName];

      const pShoulder = new THREE.Vector3();
      const pElbow = new THREE.Vector3();
      const pWrist = new THREE.Vector3();
      const pFingertip = new THREE.Vector3();
      const pMidForearm = new THREE.Vector3();

      upperBone.getWorldPosition(pShoulder);
      forearmBone.getWorldPosition(pElbow);
      handBone.getWorldPosition(pWrist);
      pMidForearm.lerpVectors(pElbow, pWrist, 0.5);
      pFingertip.set(signX * 0.11 * scaleH, 0, 0).applyMatrix4(handBone.matrixWorld);

      const samplePoints: Array<{ pt: THREE.Vector3; radius: number; weight: number; isElbow: boolean }> = [
        { pt: pElbow, radius: 0.046 * scaleH, weight: 0.45, isElbow: true },
        { pt: pMidForearm, radius: 0.040 * scaleH, weight: 0.7, isElbow: false },
        { pt: pWrist, radius: 0.038 * scaleH, weight: 1.0, isElbow: false },
        { pt: pFingertip, radius: 0.030 * scaleH, weight: 0.85, isElbow: false },
      ];

      const wristPushTotal = new THREE.Vector3();
      const elbowPushTotal = new THREE.Vector3();
      const tmpPush = new THREE.Vector3();
      let hadCollision = false;

      for (const sample of samplePoints) {
        if (settings.bodyCollision) {
          for (const cap of bodyColliders) {
            if (pushOutFromCapsule(sample.pt, sample.radius, cap, tmpPush)) {
              hadCollision = true;
              if (sample.isElbow) elbowPushTotal.add(tmpPush);
              else wristPushTotal.addScaledVector(tmpPush, sample.weight);
            }
          }
        }
        if (settings.envCollision) {
          // Floor plane collision (y = 0)
          const minFloorY = sample.radius + 0.008 * scaleH;
          if (sample.pt.y < minFloorY) {
            hadCollision = true;
            const floorPush = minFloorY - sample.pt.y;
            if (sample.isElbow) elbowPushTotal.y = Math.max(elbowPushTotal.y, floorPush);
            else wristPushTotal.y = Math.max(wristPushTotal.y, floorPush);
          }

          for (const boxCol of sceneColliders) {
            if (pushOutFromSceneBox(sample.pt, sample.radius, boxCol, tmpPush)) {
              hadCollision = true;
              if (sample.isElbow) elbowPushTotal.add(tmpPush);
              else wristPushTotal.addScaledVector(tmpPush, sample.weight);
            }
          }
        }
      }

      if (hadCollision && (wristPushTotal.lengthSq() > 1e-6 || elbowPushTotal.lengthSq() > 1e-6)) {
        const correctedTargetWorld = pWrist
          .clone()
          .add(wristPushTotal)
          .addScaledVector(elbowPushTotal, 0.55);

        const parent = upperBone.parent;
        if (parent) {
          const targetParentSpace = parent.worldToLocal(correctedTargetWorld.clone());
          const rootParentSpace = upperBone.position.clone();
          const upperLen = Math.max(0.14 * scaleH, forearmBone.position.length());
          const lowerLen = Math.max(0.12 * scaleH, handBone.position.length());

          // Pole points slightly backward (-Z) and follows any elbow deflection push
          const poleWorld = pElbow
            .clone()
            .sub(pShoulder)
            .addScaledVector(elbowPushTotal, 3.0)
            .add(new THREE.Vector3(0, 0, -0.35 * scaleH));
          const poleLocal = poleWorld.transformDirection(parent.matrixWorld.clone().invert()).normalize();
          if (poleLocal.lengthSq() < 1e-4) poleLocal.set(0, 0, -1);

          const solved = solveTwoBoneIK({
            rootPosParentSpace: rootParentSpace,
            targetPosParentSpace: targetParentSpace,
            poleDirParentSpace: poleLocal,
            upperLength: upperLen,
            lowerLength: lowerLen,
            restDir: new THREE.Vector3(signX, 0, 0),
            upperBone: upperName,
            lowerBone: forearmName,
          });

          upperRotArr = settings.jointConstraints
            ? clampBoneRotation(upperName, solved.upperRot)
            : solved.upperRot;
          forearmRotArr = settings.jointConstraints
            ? clampBoneRotation(forearmName, solved.lowerRot)
            : solved.lowerRot;

          // Keep state synchronized with collision surface to prevent oscillation
          state.upperRot.set(...upperRotArr);
          state.forearmRot.set(...forearmRotArr);
          state.upperVel.multiplyScalar(0.35);
          state.forearmVel.multiplyScalar(0.35);

          writeBoneDeg(upperBone, upperRotArr);
          writeBoneDeg(forearmBone, forearmRotArr);
          rig.root.updateMatrixWorld(true);
        }
      }
    }

    // Record active arm capsule colliders for debug visualization
    rig.bones[upperName].getWorldPosition(_pA);
    rig.bones[forearmName].getWorldPosition(_pB);
    runtime.armColliders.push({
      a: _pA.clone(),
      b: _pB.clone(),
      radius: 0.048 * scaleH,
      kind: 'arm',
    });

    const pWristVis = new THREE.Vector3();
    rig.bones[handName].getWorldPosition(pWristVis);
    runtime.armColliders.push({
      a: _pB.clone(),
      b: pWristVis.clone(),
      radius: 0.04 * scaleH,
      kind: 'arm',
    });

    const pFingerVis = new THREE.Vector3(signX * 0.12 * scaleH, 0, 0).applyMatrix4(
      rig.bones[handName].matrixWorld,
    );
    runtime.armColliders.push({
      a: pWristVis.clone(),
      b: pFingerVis,
      radius: 0.032 * scaleH,
      kind: 'arm',
    });

    totalSpeed +=
      state.upperVel.lengthSq() +
      state.forearmVel.lengthSq() +
      state.handVel.lengthSq() +
      state.upperRot.distanceToSquared(targetUpper) * 4 +
      state.forearmRot.distanceToSquared(targetForearm) * 4;
  };

  processSide('Left', runtime.left);
  processSide('Right', runtime.right);

  runtime.isSettled = totalSpeed < 0.08;
  return !runtime.isSettled;
}

/**
 * Updates wireframe debug capsules for body & arm colliders when showColliders is enabled.
 */
export function syncArmColliderHelpers(
  group: THREE.Group,
  runtime: ArmPhysicsRuntime,
  visible: boolean,
): void {
  // Dispose previous helper geometries/materials safely
  group.children.forEach((child) => {
    const m = child as THREE.Mesh;
    m.geometry?.dispose();
    if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
    else (m.material as THREE.Material | undefined)?.dispose();
  });
  group.clear();

  if (!visible) {
    group.visible = false;
    return;
  }
  group.visible = true;

  const allCols = [...runtime.bodyColliders, ...runtime.armColliders];
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();

  for (const col of allCols) {
    const len = col.a.distanceTo(col.b);
    const geo = new THREE.CapsuleGeometry(col.radius, Math.max(0.001, len), 4, 10);
    const mat = new THREE.MeshBasicMaterial({
      color: col.kind === 'arm' ? 0x00d2ff : 0xf59e0b,
      wireframe: true,
      transparent: true,
      opacity: col.kind === 'arm' ? 0.55 : 0.3,
      depthTest: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mid.addVectors(col.a, col.b).multiplyScalar(0.5);
    mesh.position.copy(mid);
    if (len > 1e-4) {
      dir.subVectors(col.b, col.a).normalize();
      mesh.quaternion.setFromUnitVectors(up, dir);
    }
    group.add(mesh);
  }
}
