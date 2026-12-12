import * as THREE from 'three';
import {
  ALL_BONES,
  BONE_MIRROR_MAP,
  MASK_REGION_BONES,
  createNeutralPose,
} from '../data/studioPresets';
import {
  AdjustSettings,
  AnimationClipDef,
  AnimationLayer,
  BodyMaskRegion,
  BoneName,
  BoneTransform,
  KeyframeItem,
  PlaySettings,
  PoseData,
  TimelineStrip,
  TimelineTrack,
} from '../types/studio';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function applyEasing(t: number, easing: KeyframeItem['easing']): number {
  const c = Math.max(0, Math.min(1, t));
  if (easing === 'step') return c >= 1 ? 1 : 0;
  if (easing === 'easeInOut') {
    return c * c * (3 - 2 * c);
  }
  return c;
}

const _eA = new THREE.Euler(0, 0, 0, 'XYZ');
const _eB = new THREE.Euler(0, 0, 0, 'XYZ');
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qId = new THREE.Quaternion();
const _mRef = new THREE.Matrix4();
const _mFlip = new THREE.Matrix4().makeScale(-1, 1, 1);

function degToQuat(rot: [number, number, number], out: THREE.Quaternion): THREE.Quaternion {
  _eA.set(
    THREE.MathUtils.degToRad(rot[0]),
    THREE.MathUtils.degToRad(rot[1]),
    THREE.MathUtils.degToRad(rot[2]),
    'XYZ',
  );
  return out.setFromEuler(_eA);
}

function quatToDeg(q: THREE.Quaternion): [number, number, number] {
  _eB.setFromQuaternion(q, 'XYZ');
  return [
    THREE.MathUtils.radToDeg(_eB.x),
    THREE.MathUtils.radToDeg(_eB.y),
    THREE.MathUtils.radToDeg(_eB.z),
  ];
}

export function mirrorPose(pose: PoseData): PoseData {
  const out = createNeutralPose();
  for (const bone of ALL_BONES) {
    const srcBone = BONE_MIRROR_MAP[bone];
    const src = pose[srcBone];
    degToQuat(src.rot, _qA);
    _mRef.makeRotationFromQuaternion(_qA);
    _mRef.premultiply(_mFlip).multiply(_mFlip);
    _qA.setFromRotationMatrix(_mRef);

    out[bone] = {
      pos: bone === 'Hips' ? [-src.pos[0], src.pos[1], src.pos[2]] : [0, 0, 0],
      rot: quatToDeg(_qA),
      scale: [...src.scale],
    };
  }
  return out;
}

export function evaluateClipAtFrame(
  clip: AnimationClipDef,
  frame: number,
  options?: {
    speed?: number;
    clipIn?: number;
    mirrored?: boolean;
    reversed?: boolean;
    afterEnd?: 'auto' | 'loop' | 'hold';
  },
): PoseData {
  const dur = Math.max(1, clip.durationFrames);
  const speed = options?.speed ?? 1;
  const clipIn = options?.clipIn ?? 0;
  let localFrame = (frame + clipIn) * speed;

  const afterEnd = options?.afterEnd ?? 'auto';
  if (afterEnd === 'hold') {
    localFrame = Math.max(0, Math.min(dur, localFrame));
  } else {
    localFrame = ((localFrame % dur) + dur) % dur;
  }

  let tNorm = localFrame / dur;
  if (options?.reversed) {
    tNorm = 1 - tNorm;
  }

  const partial = clip.evaluate(tNorm);
  const pose = createNeutralPose();
  for (const bone of ALL_BONES) {
    if (partial[bone]) {
      pose[bone] = {
        // Only Hips/Root may drive translation; child bones remain socketed
        pos: bone === 'Hips' ? [...partial[bone]!.pos] : [0, 0, 0],
        rot: [...partial[bone]!.rot],
        scale: [...partial[bone]!.scale],
      };
    }
  }
  return options?.mirrored ? mirrorPose(pose) : pose;
}

function getBoneMaskWeight(track: TimelineTrack, bone: BoneName): number {
  if (track.isBase) return 1;
  let maxW = 0;
  (Object.keys(MASK_REGION_BONES) as BodyMaskRegion[]).forEach((region) => {
    if (MASK_REGION_BONES[region].includes(bone)) {
      const m = track.mask[region];
      if (m.enabled) {
        maxW = Math.max(maxW, m.weight);
      }
    }
  });
  return maxW;
}

function blendBoneTransform(
  a: BoneTransform,
  b: BoneTransform,
  w: number,
  isRoot = false,
): BoneTransform {
  if (w <= 0) return { pos: [...a.pos], rot: [...a.rot], scale: [...a.scale] };
  if (w >= 1) return { pos: isRoot ? [...b.pos] : [0, 0, 0], rot: [...b.rot], scale: [...b.scale] };

  degToQuat(a.rot, _qA);
  _eB.set(
    THREE.MathUtils.degToRad(b.rot[0]),
    THREE.MathUtils.degToRad(b.rot[1]),
    THREE.MathUtils.degToRad(b.rot[2]),
    'XYZ',
  );
  _qB.setFromEuler(_eB);
  if (_qA.dot(_qB) < 0) _qB.set(-_qB.x, -_qB.y, -_qB.z, -_qB.w);
  _qA.slerp(_qB, w);

  return {
    pos: isRoot
      ? [lerp(a.pos[0], b.pos[0], w), lerp(a.pos[1], b.pos[1], w), lerp(a.pos[2], b.pos[2], w)]
      : [0, 0, 0],
    rot: quatToDeg(_qA),
    scale: [lerp(a.scale[0], b.scale[0], w), lerp(a.scale[1], b.scale[1], w), lerp(a.scale[2], b.scale[2], w)],
  };
}

export function evaluateKeyframeChannel(
  keyframes: KeyframeItem[],
  layerId: string,
  bone: BoneName,
  channel: KeyframeItem['channel'],
  frame: number,
): number | null {
  const list = keyframes
    .filter(
      (k) =>
        k.layerId === layerId &&
        (!k.targetKind || k.targetKind === 'bone') &&
        k.bone === bone &&
        k.channel === channel,
    )
    .sort((a, b) => a.frame - b.frame);
  if (list.length === 0) return null;
  if (frame <= list[0].frame) return list[0].value;
  if (frame >= list[list.length - 1].frame) return list[list.length - 1].value;

  for (let i = 0; i < list.length - 1; i++) {
    const k0 = list[i];
    const k1 = list[i + 1];
    if (frame >= k0.frame && frame <= k1.frame) {
      const span = Math.max(0.0001, k1.frame - k0.frame);
      const t = (frame - k0.frame) / span;
      const eased = applyEasing(t, k0.easing);
      return lerp(k0.value, k1.value, eased);
    }
  }
  return null;
}

export interface EvaluateTimelineParams {
  frame: number;
  totalFrames: number;
  clips: AnimationClipDef[];
  activeClipId: string;
  timelineMode: 'clip' | 'strips';
  tracks: TimelineTrack[];
  strips: TimelineStrip[];
  layers: AnimationLayer[];
  keyframes: KeyframeItem[];
  adjust: AdjustSettings;
  playSettings: PlaySettings;
  manualPoseOverride?: PoseData | null;
}

export function evaluateFullPoseAtFrame(params: EvaluateTimelineParams): PoseData {
  const {
    frame,
    totalFrames,
    clips,
    activeClipId,
    timelineMode,
    tracks,
    strips,
    layers,
    keyframes,
    adjust,
    playSettings,
    manualPoseOverride,
  } = params;

  const evalFrame = playSettings.reverse
    ? Math.max(0, totalFrames - frame)
    : frame;

  let pose = createNeutralPose();

  if (manualPoseOverride) {
    return mergeDirect(manualPoseOverride);
  }

  if (timelineMode === 'strips' && strips.length > 0) {
    const anySolo = tracks.some((t) => !t.isBase && t.solo);
    let hasBasePose = false;

    for (const track of tracks) {
      if (track.muted) continue;
      if (!track.isBase && anySolo && !track.solo) continue;

      const trackStrips = strips
        .filter((s) => s.trackId === track.id && evalFrame >= s.startFrame && evalFrame <= s.endFrame)
        .sort((a, b) => a.startFrame - b.startFrame);
      if (trackStrips.length === 0) continue;

      // Crossfade across all active strips on this track (prevents snapping to neutral T-pose)
      for (let sIdx = 0; sIdx < trackStrips.length; sIdx++) {
        const strip = trackStrips[sIdx];
        const clip = clips.find((c) => c.id === strip.clipId);
        if (!clip) continue;

        const localFrame = evalFrame - strip.startFrame;
        const stripPose = evaluateClipAtFrame(clip, localFrame, {
          speed: strip.speed,
          clipIn: strip.clipIn,
          mirrored: strip.mirrored,
          reversed: strip.reversed,
          afterEnd: strip.afterEnd,
        });

        let fadeWeight = track.weight;
        if (strip.blendIn > 0 && localFrame < strip.blendIn) {
          fadeWeight *= localFrame / strip.blendIn;
        }
        const distEnd = strip.endFrame - evalFrame;
        if (strip.blendOut > 0 && distEnd < strip.blendOut) {
          fadeWeight *= Math.max(0, distEnd / strip.blendOut);
        }

        // First strip on base track seeds pose directly without blending against T-pose
        const seedDirectly = track.isBase && !hasBasePose && sIdx === 0;
        for (const bone of ALL_BONES) {
          const boneMask = getBoneMaskWeight(track, bone);
          const w = seedDirectly ? track.weight : Math.max(0, Math.min(1, fadeWeight * boneMask));
          if (w > 0) {
            pose[bone] = seedDirectly
              ? blendBoneTransform(pose[bone], stripPose[bone], track.weight, bone === 'Hips')
              : blendBoneTransform(pose[bone], stripPose[bone], w, bone === 'Hips');
          }
        }
        if (track.isBase) hasBasePose = true;
      }
    }
  } else {
    const clip = clips.find((c) => c.id === activeClipId) ?? clips[0];
    if (clip) {
      pose = evaluateClipAtFrame(clip, evalFrame, {
        speed: adjust.speed,
        afterEnd: playSettings.loop ? 'loop' : 'hold',
      });
    }
  }

  // Apply Animation Layers + Keyframes using Quaternion SLERP / Additive Composition
  const isBoneEnabledOnLayer = (layer: AnimationLayer, bone: BoneName): boolean => {
    if (!layer.mask || layer.isBase) return true;
    let matchedRegion = false;
    for (const region of Object.keys(MASK_REGION_BONES) as BodyMaskRegion[]) {
      if (MASK_REGION_BONES[region].includes(bone)) {
        matchedRegion = true;
        if (layer.mask[region] !== false) return true;
      }
    }
    return !matchedRegion;
  };

  const anyLayerSolo = layers.some((l) => !l.isBase && l.solo);
  for (const layer of layers) {
    if (layer.muted) continue;
    if (!layer.isBase && anyLayerSolo && !layer.solo) continue;
    const w = layer.isBase ? 1 : layer.weight;
    if (w <= 0) continue;

    for (const bone of ALL_BONES) {
      if (!isBoneEnabledOnLayer(layer, bone)) continue;
      const rx = evaluateKeyframeChannel(keyframes, layer.id, bone, 'rotX', evalFrame);
      const ry = evaluateKeyframeChannel(keyframes, layer.id, bone, 'rotY', evalFrame);
      const rz = evaluateKeyframeChannel(keyframes, layer.id, bone, 'rotZ', evalFrame);

      if (rx !== null || ry !== null || rz !== null) {
        if (layer.additive) {
          degToQuat(pose[bone].rot, _qA);
          _eB.set(
            THREE.MathUtils.degToRad(rx ?? 0),
            THREE.MathUtils.degToRad(ry ?? 0),
            THREE.MathUtils.degToRad(rz ?? 0),
            'XYZ',
          );
          _qB.setFromEuler(_eB);
          _qB.slerp(_qId, 1 - w);
          _qA.multiply(_qB);
          pose[bone].rot = quatToDeg(_qA);
        } else {
          const targetRot: [number, number, number] = [
            rx ?? pose[bone].rot[0],
            ry ?? pose[bone].rot[1],
            rz ?? pose[bone].rot[2],
          ];
          pose[bone] = blendBoneTransform(
            pose[bone],
            { ...pose[bone], rot: targetRot },
            w,
            bone === 'Hips',
          );
        }
      }

      if (bone === 'Hips') {
        const px = evaluateKeyframeChannel(keyframes, layer.id, bone, 'posX', evalFrame);
        const py = evaluateKeyframeChannel(keyframes, layer.id, bone, 'posY', evalFrame);
        const pz = evaluateKeyframeChannel(keyframes, layer.id, bone, 'posZ', evalFrame);
        if (px !== null) pose[bone].pos[0] = layer.additive ? pose[bone].pos[0] + px * w : lerp(pose[bone].pos[0], px, w);
        if (py !== null) pose[bone].pos[1] = layer.additive ? pose[bone].pos[1] + py * w : lerp(pose[bone].pos[1], py, w);
        if (pz !== null) pose[bone].pos[2] = layer.additive ? pose[bone].pos[2] + pz * w : lerp(pose[bone].pos[2], pz, w);
      }
    }
  }

  // Apply Adjust sliders globally + Procedural Physics (Gravity / Weight & Secondary Motion)
  const grav = adjust.gravityWeight ?? 0;
  const sec = adjust.secondaryMotion ?? 0;
  pose.LeftUpperArm.rot[2] -= adjust.armsVertical;
  pose.RightUpperArm.rot[2] += adjust.armsVertical;
  pose.LeftUpperArm.rot[1] += adjust.armsHorizontal;
  pose.RightUpperArm.rot[1] -= adjust.armsHorizontal;
  pose.Spine.rot[0] += adjust.posture + grav * 4.5;
  pose.Chest.rot[0] += adjust.chestVertical;
  pose.Chest.rot[1] += adjust.chestHorizontal;
  pose.Head.rot[0] += adjust.headVertical;
  pose.Head.rot[1] += adjust.headHorizontal;

  if (grav > 0) {
    pose.Hips.pos[1] -= grav * 0.045;
    pose.LeftThigh.rot[0] -= grav * 6;
    pose.RightThigh.rot[0] -= grav * 6;
    pose.LeftShin.rot[0] += grav * 12;
    pose.RightShin.rot[0] += grav * 12;
  }

  if (sec > 0) {
    const phaseLag = (evalFrame / 30) * Math.PI * 2.4;
    const sway = Math.sin(phaseLag) * sec * 9;
    const bounce = Math.cos(phaseLag * 2) * sec * 5;
    pose.Spine.rot[2] += sway * 0.35;
    pose.Chest.rot[0] += bounce * 0.55;
    pose.Head.rot[0] -= bounce * 0.45;
    pose.Head.rot[2] -= sway * 0.4;
    pose.LeftForearm.rot[1] += Math.abs(sway) * 0.8;
    pose.RightForearm.rot[1] -= Math.abs(sway) * 0.8;
  }

  // Apply Play switches (Mirror, In Place, Foot Locking)
  if (playSettings.mirror) {
    pose = mirrorPose(pose);
  }
  if (playSettings.footLock) {
    // Ground contact stabilizer: prevents hips/feet sinking below floor during blended transitions
    const legLift = Math.max(
      Math.abs(pose.LeftThigh.rot[0]),
      Math.abs(pose.RightThigh.rot[0]),
    );
    const kneeDrop = Math.min(0, -Math.sin((legLift * Math.PI) / 180) * 0.08);
    pose.Hips.pos[1] = Math.max(pose.Hips.pos[1], kneeDrop);
  }
  if (playSettings.inPlaceX) pose.Hips.pos[0] = 0;
  if (playSettings.inPlaceY) pose.Hips.pos[1] = Math.min(0, pose.Hips.pos[1]);
  if (playSettings.inPlaceZ) pose.Hips.pos[2] = 0;
  if (playSettings.inPlaceYaw) pose.Hips.rot[1] = 0;

  return pose;
}

export function autoSmartBlendStrips(strips: TimelineStrip[]): TimelineStrip[] {
  const sorted = [...strips].sort((a, b) => a.startFrame - b.startFrame);
  return sorted.map((s, idx) => {
    const prev = sorted[idx - 1];
    const next = sorted[idx + 1];
    const hasPrevTouch = prev && prev.trackId === s.trackId && Math.abs(s.startFrame - prev.endFrame) <= 6;
    const hasNextTouch = next && next.trackId === s.trackId && Math.abs(next.startFrame - s.endFrame) <= 6;
    const span = Math.max(4, s.endFrame - s.startFrame);
    return {
      ...s,
      blendIn: hasPrevTouch ? Math.min(8, Math.floor(span * 0.22)) : Math.min(4, s.blendIn),
      blendOut: hasNextTouch ? Math.min(8, Math.floor(span * 0.22)) : Math.min(4, s.blendOut),
    };
  });
}

function mergeDirect(src: PoseData): PoseData {
  const out = createNeutralPose();
  for (const b of ALL_BONES) {
    out[b] = {
      pos: [...src[b].pos],
      rot: [...src[b].rot],
      scale: [...src[b].scale],
    };
  }
  return out;
}

export function computeQuaternionW(rotDeg: [number, number, number]): number {
  degToQuat(rotDeg, _qA);
  return Math.round(_qA.w * 1000) / 1000;
}

export function sampleChannelFromPose(
  pose: PoseData,
  bone: BoneName,
  channel: KeyframeItem['channel'],
): number {
  const t = pose[bone];
  if (!t) return 0;
  if (channel === 'rotW') return computeQuaternionW(t.rot) * 45;
  if (channel === 'rotX') return t.rot[0];
  if (channel === 'rotY') return t.rot[1];
  if (channel === 'rotZ') return t.rot[2];
  if (channel === 'posX') return t.pos[0] * 100;
  if (channel === 'posY') return t.pos[1] * 100;
  if (channel === 'posZ') return t.pos[2] * 100;
  if (channel === 'scaleX') return t.scale[0] * 100;
  if (channel === 'scaleY') return t.scale[1] * 100;
  return t.scale[2] * 100;
}

export interface BoneAngleLimit {
  min: [number, number, number];
  max: [number, number, number];
}

export const BONE_ANGLE_LIMITS: Partial<Record<BoneName, BoneAngleLimit>> = {
  Spine: { min: [-35, -45, -30], max: [55, 45, 30] },
  Chest: { min: [-35, -45, -30], max: [50, 45, 30] },
  Neck: { min: [-40, -50, -35], max: [45, 50, 35] },
  Head: { min: [-45, -70, -35], max: [45, 70, 35] },
  LeftShoulder: { min: [-18, -24, -22], max: [18, 24, 32] },
  RightShoulder: { min: [-18, -24, -32], max: [18, 24, 22] },
  LeftUpperArm: { min: [-160, -90, -100], max: [130, 115, 85] },
  RightUpperArm: { min: [-160, -115, -85], max: [130, 90, 100] },
  LeftForearm: { min: [-85, -8, -10], max: [85, 148, 12] },
  RightForearm: { min: [-85, -148, -12], max: [85, 8, 10] },
  LeftHand: { min: [-70, -40, -75], max: [70, 40, 75] },
  RightHand: { min: [-70, -40, -75], max: [70, 40, 75] },
  LeftThigh: { min: [-125, -45, -55], max: [55, 45, 35] },
  RightThigh: { min: [-125, -45, -35], max: [55, 45, 55] },
  LeftShin: { min: [-5, -15, -10], max: [148, 15, 10] },
  RightShin: { min: [-5, -15, -10], max: [148, 15, 10] },
  LeftFoot: { min: [-65, -35, -35], max: [55, 35, 35] },
  RightFoot: { min: [-65, -35, -35], max: [55, 35, 35] },
};

function clampVal(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function clampBoneRotation(
  bone: BoneName,
  rot: [number, number, number],
): [number, number, number] {
  const lim = BONE_ANGLE_LIMITS[bone];
  if (!lim) return rot;
  return [
    Math.round(clampVal(rot[0], lim.min[0], lim.max[0]) * 10) / 10,
    Math.round(clampVal(rot[1], lim.min[1], lim.max[1]) * 10) / 10,
    Math.round(clampVal(rot[2], lim.min[2], lim.max[2]) * 10) / 10,
  ];
}

const _ikToTarget = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikBend = new THREE.Vector3();
const _ikElbow = new THREE.Vector3();
const _ikUpperDir = new THREE.Vector3();
const _ikLowerDir = new THREE.Vector3();
const _ikTargetClamped = new THREE.Vector3();
const _ikRestNorm = new THREE.Vector3();
const _ikSide = new THREE.Vector3();
const _ikUp = new THREE.Vector3();
const _ikBasisRest = new THREE.Matrix4();
const _ikBasisTarget = new THREE.Matrix4();
const _ikQUpper = new THREE.Quaternion();
const _ikQLower = new THREE.Quaternion();
const _ikInvUpper = new THREE.Quaternion();
const _ikLowerLocal = new THREE.Vector3();
const _ikEul = new THREE.Euler(0, 0, 0, 'XYZ');

function buildAimBasis(dir: THREE.Vector3, poleHint: THREE.Vector3, out: THREE.Matrix4) {
  _ikSide.crossVectors(poleHint, dir);
  if (_ikSide.lengthSq() < 1e-6) _ikSide.set(0, 0, 1);
  else _ikSide.normalize();
  _ikUp.crossVectors(dir, _ikSide).normalize();
  return out.makeBasis(dir, _ikUp, _ikSide);
}

/**
 * Analytical Two-Bone Law-of-Cosines IK Solver in Parent-Local Space
 * using a pole-aligned orthonormal basis to prevent axial twist and limb detachment.
 */
export function solveTwoBoneIK(params: {
  rootPosParentSpace: THREE.Vector3;
  targetPosParentSpace: THREE.Vector3;
  poleDirParentSpace: THREE.Vector3;
  upperLength: number;
  lowerLength: number;
  restDir: THREE.Vector3;
  upperBone: BoneName;
  lowerBone: BoneName;
}): {
  upperRot: [number, number, number];
  lowerRot: [number, number, number];
} {
  const {
    rootPosParentSpace,
    targetPosParentSpace,
    poleDirParentSpace,
    upperLength,
    lowerLength,
    restDir,
    upperBone,
    lowerBone,
  } = params;

  _ikToTarget.subVectors(targetPosParentSpace, rootPosParentSpace);
  const minReach = Math.abs(upperLength - lowerLength) + 0.02;
  const maxReach = (upperLength + lowerLength) * 0.995;
  const dist = clampVal(_ikToTarget.length(), minReach, maxReach);

  _ikRestNorm.copy(restDir).normalize();
  if (_ikToTarget.lengthSq() > 1e-6) _ikDir.copy(_ikToTarget).normalize();
  else _ikDir.copy(_ikRestNorm);

  const cosUpper = clampVal(
    (upperLength * upperLength + dist * dist - lowerLength * lowerLength) / (2 * upperLength * dist),
    -1,
    1,
  );
  const sinUpper = Math.sqrt(Math.max(0, 1 - cosUpper * cosUpper));

  _ikBend.copy(poleDirParentSpace).addScaledVector(_ikDir, -poleDirParentSpace.dot(_ikDir));
  if (_ikBend.lengthSq() < 1e-5) _ikBend.set(0, 0, 1);
  else _ikBend.normalize();

  _ikElbow
    .copy(rootPosParentSpace)
    .addScaledVector(_ikDir, upperLength * cosUpper)
    .addScaledVector(_ikBend, upperLength * sinUpper);

  _ikUpperDir.subVectors(_ikElbow, rootPosParentSpace).normalize();
  _ikTargetClamped.copy(rootPosParentSpace).addScaledVector(_ikDir, dist);
  _ikLowerDir.subVectors(_ikTargetClamped, _ikElbow).normalize();

  buildAimBasis(_ikRestNorm, poleDirParentSpace, _ikBasisRest);
  buildAimBasis(_ikUpperDir, _ikBend, _ikBasisTarget);
  _ikBasisRest.invert();
  _ikBasisTarget.multiply(_ikBasisRest);
  _ikQUpper.setFromRotationMatrix(_ikBasisTarget);

  _ikInvUpper.copy(_ikQUpper).invert();
  _ikLowerLocal.copy(_ikLowerDir).applyQuaternion(_ikInvUpper).normalize();
  _ikQLower.setFromUnitVectors(_ikRestNorm, _ikLowerLocal);

  _ikEul.setFromQuaternion(_ikQUpper, 'XYZ');
  const upperRot = clampBoneRotation(upperBone, [
    THREE.MathUtils.radToDeg(_ikEul.x),
    THREE.MathUtils.radToDeg(_ikEul.y),
    THREE.MathUtils.radToDeg(_ikEul.z),
  ]);

  _ikEul.setFromQuaternion(_ikQLower, 'XYZ');
  const lowerRot = clampBoneRotation(lowerBone, [
    THREE.MathUtils.radToDeg(_ikEul.x),
    THREE.MathUtils.radToDeg(_ikEul.y),
    THREE.MathUtils.radToDeg(_ikEul.z),
  ]);

  return { upperRot, lowerRot };
}

export interface SerializedAnimationClipBackup {
  id: string;
  name: string;
  category: string;
  durationFrames: number;
  travels: boolean;
  loops: boolean;
  tags: string[];
  color: string;
  source?: AnimationClipDef['source'];
  author?: string;
  frames: Array<Partial<Record<BoneName, BoneTransform>>>;
}

export function serializeAnimationBackup(clips: AnimationClipDef[]): SerializedAnimationClipBackup[] {
  return clips.map((clip) => {
    const dur = Math.max(2, Math.min(240, Math.round(clip.durationFrames || 60)));
    const frames: Array<Partial<Record<BoneName, BoneTransform>>> = [];
    for (let f = 0; f <= dur; f++) {
      const evaluated = clip.evaluate(f / dur);
      const frameEntry: Partial<Record<BoneName, BoneTransform>> = {};
      for (const bone of ALL_BONES) {
        const tr = evaluated[bone];
        if (tr) {
          frameEntry[bone] = {
            pos: [...tr.pos] as [number, number, number],
            rot: [...tr.rot] as [number, number, number],
            scale: [...tr.scale] as [number, number, number],
          };
        }
      }
      frames.push(frameEntry);
    }
    return {
      id: clip.id,
      name: clip.name,
      category: clip.category,
      durationFrames: dur,
      travels: Boolean(clip.travels),
      loops: clip.loops ?? true,
      tags: Array.isArray(clip.tags) ? [...clip.tags] : ['backup'],
      color: clip.color || '#00d8f6',
      source: clip.source ?? 'made',
      author: clip.author ?? 'You',
      frames,
    };
  });
}

function makeBackupClipEvaluator(
  frames: Array<Partial<Record<BoneName, BoneTransform>>>,
): (tNorm: number) => Partial<PoseData> {
  const safeFrames = frames.length > 0 ? frames : [{}];
  return (tNorm: number): Partial<PoseData> => {
    if (safeFrames.length === 1) return safeFrames[0];
    const clamped = Math.max(0, Math.min(1, tNorm));
    const scaled = clamped * (safeFrames.length - 1);
    const i0 = Math.floor(scaled);
    const i1 = Math.min(safeFrames.length - 1, i0 + 1);
    const alpha = scaled - i0;
    const f0 = safeFrames[i0];
    const f1 = safeFrames[i1];
    const out: Partial<PoseData> = {};
    const neutral = createNeutralPose();
    for (const bone of ALL_BONES) {
      const a = f0[bone];
      const b = f1[bone];
      if (!a && !b) continue;
      const trA = a ?? neutral[bone];
      const trB = b ?? neutral[bone];
      out[bone] = blendBoneTransform(trA, trB, alpha, bone === 'Hips');
    }
    return out;
  };
}

export function restoreAnimationBackup(rawJson: string): AnimationClipDef[] {
  const parsed: unknown = JSON.parse(rawJson);
  const items = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { clips?: unknown }).clips)
      ? (parsed as { clips: unknown[] }).clips
      : null;

  if (!items) {
    throw new Error('Formato de backup inválido: esperado array JSON de clipes.');
  }

  const restored: AnimationClipDef[] = [];
  items.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const rec = raw as Record<string, unknown>;
    const name = typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : `Restored_${idx + 1}`;
    const durationFrames =
      typeof rec.durationFrames === 'number' && Number.isFinite(rec.durationFrames)
        ? Math.max(2, Math.min(240, Math.round(rec.durationFrames)))
        : 60;
    const rawFrames = Array.isArray(rec.frames)
      ? (rec.frames as Array<Partial<Record<BoneName, BoneTransform>>>)
      : [{}];

    restored.push({
      id:
        typeof rec.id === 'string' && rec.id.trim()
          ? rec.id.trim()
          : `restored-${Date.now()}-${idx}`,
      name,
      category: typeof rec.category === 'string' && rec.category ? rec.category : 'Restored',
      durationFrames,
      isUserClip: true,
      source: 'imported',
      author: typeof rec.author === 'string' ? rec.author : 'Backup',
      travels: Boolean(rec.travels),
      loops: typeof rec.loops === 'boolean' ? rec.loops : true,
      tags: Array.isArray(rec.tags)
        ? rec.tags.filter((t): t is string => typeof t === 'string')
        : ['restored'],
      color: typeof rec.color === 'string' && rec.color ? rec.color : '#00d8f6',
      evaluate: makeBackupClipEvaluator(rawFrames),
    });
  });

  if (restored.length === 0) {
    throw new Error('Nenhuma animação válida encontrada no backup.');
  }

  return restored;
}


