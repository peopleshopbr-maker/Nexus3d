import {
  AnimationClipDef,
  AnimationLayer,
  AnimationSet,
  BodyMaskRegion,
  BodyMaskState,
  BoneName,
  BoneTransform,
  CharacterAsset,
  KeyframeItem,
  LookSettings,
  MaterialSlot,
  PoseData,
  PosePreset,
  PreferencesState,
  PropAsset,
  RigDot,
  RigSettings,
  SkeletonBoneEntry,
  StageCameraSettings,
  TimelineStrip,
  TimelineTrack,
  TopWorkspace,
  WorkspaceLayoutState,
} from '../types/studio';

export const SKELETON_53_BONES: SkeletonBoneEntry[] = [
  { id: 'Root', label: 'Root', mappedBone: 'Hips', group: 'root' },
  { id: 'Pelvis', label: 'Pelvis', mappedBone: 'Hips', hasLocation: true, group: 'root' },
  { id: 'Spine 01', label: 'Spine 01', mappedBone: 'Spine', group: 'spine' },
  { id: 'Spine 02', label: 'Spine 02', mappedBone: 'Chest', group: 'spine' },
  { id: 'Spine 03', label: 'Spine 03', mappedBone: 'Chest', group: 'spine' },
  { id: 'Clavicle L', label: 'Clavicle L', mappedBone: 'LeftShoulder', group: 'armL' },
  { id: 'Upperarm L', label: 'Upperarm L', mappedBone: 'LeftUpperArm', group: 'armL' },
  { id: 'Lowerarm L', label: 'Lowerarm L', mappedBone: 'LeftForearm', group: 'armL' },
  { id: 'Hand L', label: 'Hand L', mappedBone: 'LeftHand', group: 'armL' },
  { id: 'Index 01 L', label: 'Index 01 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Index 02 L', label: 'Index 02 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Index 03 L', label: 'Index 03 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Middle 01 L', label: 'Middle 01 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Middle 02 L', label: 'Middle 02 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Middle 03 L', label: 'Middle 03 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Pinky 01 L', label: 'Pinky 01 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Pinky 02 L', label: 'Pinky 02 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Pinky 03 L', label: 'Pinky 03 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Ring 01 L', label: 'Ring 01 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Ring 02 L', label: 'Ring 02 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Ring 03 L', label: 'Ring 03 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Thumb 01 L', label: 'Thumb 01 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Thumb 02 L', label: 'Thumb 02 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Thumb 03 L', label: 'Thumb 03 L', mappedBone: 'LeftHand', group: 'fingersL' },
  { id: 'Clavicle R', label: 'Clavicle R', mappedBone: 'RightShoulder', group: 'armR' },
  { id: 'Upperarm R', label: 'Upperarm R', mappedBone: 'RightUpperArm', group: 'armR' },
  { id: 'Lowerarm R', label: 'Lowerarm R', mappedBone: 'RightForearm', group: 'armR' },
  { id: 'Hand R', label: 'Hand R', mappedBone: 'RightHand', group: 'armR' },
  { id: 'Index 01 R', label: 'Index 01 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Index 02 R', label: 'Index 02 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Index 03 R', label: 'Index 03 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Middle 01 R', label: 'Middle 01 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Middle 02 R', label: 'Middle 02 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Middle 03 R', label: 'Middle 03 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Pinky 01 R', label: 'Pinky 01 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Pinky 02 R', label: 'Pinky 02 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Pinky 03 R', label: 'Pinky 03 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Ring 01 R', label: 'Ring 01 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Ring 02 R', label: 'Ring 02 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Ring 03 R', label: 'Ring 03 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Thumb 01 R', label: 'Thumb 01 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Thumb 02 R', label: 'Thumb 02 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Thumb 03 R', label: 'Thumb 03 R', mappedBone: 'RightHand', group: 'fingersR' },
  { id: 'Neck 01', label: 'Neck 01', mappedBone: 'Neck', group: 'head' },
  { id: 'Head', label: 'Head', mappedBone: 'Head', group: 'head' },
  { id: 'Thigh L', label: 'Thigh L', mappedBone: 'LeftThigh', group: 'legL' },
  { id: 'Calf L', label: 'Calf L', mappedBone: 'LeftShin', group: 'legL' },
  { id: 'Foot L', label: 'Foot L', mappedBone: 'LeftFoot', group: 'legL' },
  { id: 'Ball L', label: 'Ball L', mappedBone: 'LeftFoot', group: 'legL' },
  { id: 'Thigh R', label: 'Thigh R', mappedBone: 'RightThigh', group: 'legR' },
  { id: 'Calf R', label: 'Calf R', mappedBone: 'RightShin', group: 'legR' },
  { id: 'Foot R', label: 'Foot R', mappedBone: 'RightFoot', group: 'legR' },
  { id: 'Ball R', label: 'Ball R', mappedBone: 'RightFoot', group: 'legR' },
];

export const SKELETON_CHANNEL_COUNT = SKELETON_53_BONES.length;

export const ALL_BONES: BoneName[] = [
  'Hips',
  'Spine',
  'Chest',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftUpperArm',
  'LeftForearm',
  'LeftHand',
  'RightShoulder',
  'RightUpperArm',
  'RightForearm',
  'RightHand',
  'LeftThigh',
  'LeftShin',
  'LeftFoot',
  'RightThigh',
  'RightShin',
  'RightFoot',
];

export const PRIMARY_BONE_COUNT = ALL_BONES.length;

export const BONE_LABELS: Record<BoneName, string> = {
  Hips: 'hips',
  Spine: 'spine_01',
  Chest: 'spine_02',
  Neck: 'neck_01',
  Head: 'head',
  LeftShoulder: 'clavicle_l',
  LeftUpperArm: 'upperarm_l',
  LeftForearm: 'lowerarm_l',
  LeftHand: 'hand_l',
  RightShoulder: 'clavicle_r',
  RightUpperArm: 'upperarm_r',
  RightForearm: 'lowerarm_r',
  RightHand: 'hand_r',
  LeftThigh: 'thigh_l',
  LeftShin: 'calf_l',
  LeftFoot: 'foot_l',
  RightThigh: 'thigh_r',
  RightShin: 'calf_r',
  RightFoot: 'foot_r',
};

export const BONE_CHILDREN: Record<BoneName, BoneName[]> = {
  Hips: ['Spine', 'LeftThigh', 'RightThigh'],
  Spine: ['Chest'],
  Chest: ['Neck', 'LeftShoulder', 'RightShoulder'],
  Neck: ['Head'],
  Head: [],
  LeftShoulder: ['LeftUpperArm'],
  LeftUpperArm: ['LeftForearm'],
  LeftForearm: ['LeftHand'],
  LeftHand: [],
  RightShoulder: ['RightUpperArm'],
  RightUpperArm: ['RightForearm'],
  RightForearm: ['RightHand'],
  RightHand: [],
  LeftThigh: ['LeftShin'],
  LeftShin: ['LeftFoot'],
  LeftFoot: [],
  RightThigh: ['RightShin'],
  RightShin: ['RightFoot'],
  RightFoot: [],
};

export const BONE_MIRROR_MAP: Record<BoneName, BoneName> = {
  Hips: 'Hips',
  Spine: 'Spine',
  Chest: 'Chest',
  Neck: 'Neck',
  Head: 'Head',
  LeftShoulder: 'RightShoulder',
  LeftUpperArm: 'RightUpperArm',
  LeftForearm: 'RightForearm',
  LeftHand: 'RightHand',
  RightShoulder: 'LeftShoulder',
  RightUpperArm: 'LeftUpperArm',
  RightForearm: 'LeftForearm',
  RightHand: 'LeftHand',
  LeftThigh: 'RightThigh',
  LeftShin: 'RightShin',
  LeftFoot: 'RightFoot',
  RightThigh: 'LeftThigh',
  RightShin: 'LeftShin',
  RightFoot: 'LeftFoot',
};

export const MASK_REGION_BONES: Record<BodyMaskRegion, BoneName[]> = {
  head: ['Neck', 'Head'],
  torso: ['Spine', 'Chest'],
  leftArm: ['LeftShoulder', 'LeftUpperArm', 'LeftForearm', 'LeftHand'],
  rightArm: ['RightShoulder', 'RightUpperArm', 'RightForearm', 'RightHand'],
  leftLeg: ['Hips', 'LeftThigh', 'LeftShin', 'LeftFoot'],
  rightLeg: ['Hips', 'RightThigh', 'RightShin', 'RightFoot'],
};

export function createDefaultMask(upperOnly = false): BodyMaskState {
  return {
    head: { enabled: true, weight: 1 },
    torso: { enabled: true, weight: 1 },
    leftArm: { enabled: true, weight: 1 },
    rightArm: { enabled: true, weight: 1 },
    leftLeg: { enabled: !upperOnly, weight: upperOnly ? 0 : 1 },
    rightLeg: { enabled: !upperOnly, weight: upperOnly ? 0 : 1 },
  };
}

export const DEFAULT_RIG_DOTS: RigDot[] = [
  { id: 'chin', label: 'Chin', x: 50, y: 17, color: '#f97316' },
  { id: 'l_shoulder', label: 'L Shoulder', x: 39, y: 27, color: '#f97316', pairId: 'r_shoulder' },
  { id: 'r_shoulder', label: 'R Shoulder', x: 61, y: 27, color: '#f97316', pairId: 'l_shoulder' },
  { id: 'l_elbow', label: 'L Elbow', x: 27, y: 27, color: '#f8fafc', pairId: 'r_elbow', autoPlaced: true },
  { id: 'r_elbow', label: 'R Elbow', x: 73, y: 27, color: '#f8fafc', pairId: 'l_elbow', autoPlaced: true },
  { id: 'l_wrist', label: 'L Wrist', x: 16, y: 27, color: '#f97316', pairId: 'r_wrist' },
  { id: 'r_wrist', label: 'R Wrist', x: 84, y: 27, color: '#f97316', pairId: 'l_wrist' },
  { id: 'groin', label: 'Groin', x: 50, y: 51, color: '#f97316' },
  { id: 'l_knee', label: 'L Knee', x: 43, y: 71, color: '#f8fafc', pairId: 'r_knee', autoPlaced: true },
  { id: 'r_knee', label: 'R Knee', x: 57, y: 71, color: '#f8fafc', pairId: 'l_knee', autoPlaced: true },
  { id: 'l_ankle', label: 'L Ankle', x: 42, y: 90, color: '#f97316', pairId: 'r_ankle' },
  { id: 'r_ankle', label: 'R Ankle', x: 58, y: 90, color: '#f97316', pairId: 'l_ankle' },
];

export function createNeutralBone(): BoneTransform {
  return { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] };
}

export function createNeutralPose(): PoseData {
  const pose = {} as PoseData;
  for (const b of ALL_BONES) {
    pose[b] = createNeutralBone();
  }
  return pose;
}

export function mergePose(partial: Partial<PoseData>): PoseData {
  const base = createNeutralPose();
  for (const b of ALL_BONES) {
    if (partial[b]) {
      base[b] = {
        pos: [...partial[b]!.pos],
        rot: [...partial[b]!.rot],
        scale: [...partial[b]!.scale],
      };
    }
  }
  return base;
}

export const ACTION_CROUCH_POSE: Partial<PoseData> = {
  Hips: { pos: [0, -0.24, 0.04], rot: [18, -14, 2], scale: [1, 1, 1] },
  Spine: { pos: [0, 0, 0], rot: [22, 6, 0], scale: [1, 1, 1] },
  Chest: { pos: [0, 0, 0], rot: [18, 8, -3], scale: [1, 1, 1] },
  Neck: { pos: [0, 0, 0], rot: [12, 4, 0], scale: [1, 1, 1] },
  Head: { pos: [0, 0, 0], rot: [-14, 10, 0], scale: [1, 1, 1] },
  LeftShoulder: { pos: [0, 0, 0], rot: [0, 0, 6], scale: [1, 1, 1] },
  LeftUpperArm: { pos: [0, 0, 0], rot: [-38, 12, 52], scale: [1, 1, 1] },
  LeftForearm: { pos: [0, 0, 0], rot: [0, 64, 0], scale: [1, 1, 1] },
  LeftHand: { pos: [0, 0, 0], rot: [10, 12, -8], scale: [1, 1, 1] },
  RightShoulder: { pos: [0, 0, 0], rot: [0, 0, -6], scale: [1, 1, 1] },
  RightUpperArm: { pos: [0, 0, 0], rot: [-44, -18, -48], scale: [1, 1, 1] },
  RightForearm: { pos: [0, 0, 0], rot: [0, -72, 0], scale: [1, 1, 1] },
  RightHand: { pos: [0, 0, 0], rot: [12, -10, 6], scale: [1, 1, 1] },
  LeftThigh: { pos: [0, 0, 0], rot: [-56, 8, -8], scale: [1, 1, 1] },
  LeftShin: { pos: [0, 0, 0], rot: [88, 0, 0], scale: [1, 1, 1] },
  LeftFoot: { pos: [0, 0, 0], rot: [-32, 0, 0], scale: [1, 1, 1] },
  RightThigh: { pos: [0, 0, 0], rot: [-46, -12, 10], scale: [1, 1, 1] },
  RightShin: { pos: [0, 0, 0], rot: [76, 0, 0], scale: [1, 1, 1] },
  RightFoot: { pos: [0, 0, 0], rot: [-28, 0, 0], scale: [1, 1, 1] },
};

export const POSE_PRESETS: PosePreset[] = [
  {
    id: 'action-crouch',
    name: 'Action Crouch',
    category: 'Combat',
    kind: 'body',
    pose: ACTION_CROUCH_POSE,
  },
  {
    id: 't-pose',
    name: 'T-Pose (Rest)',
    category: 'Calibration',
    kind: 'body',
    pose: {},
  },
  {
    id: 'a-pose',
    name: 'A-Pose',
    category: 'Calibration',
    kind: 'body',
    pose: {
      LeftUpperArm: { pos: [0, 0, 0], rot: [0, 0, 48], scale: [1, 1, 1] },
      RightUpperArm: { pos: [0, 0, 0], rot: [0, 0, -48], scale: [1, 1, 1] },
      LeftThigh: { pos: [0, 0, 0], rot: [0, 0, -4], scale: [1, 1, 1] },
      RightThigh: { pos: [0, 0, 0], rot: [0, 0, 4], scale: [1, 1, 1] },
    },
  },
  {
    id: 'fighting-stance',
    name: 'Boxing Guard',
    category: 'Combat',
    kind: 'body',
    pose: {
      Hips: { pos: [0, -0.09, 0], rot: [6, -32, 0], scale: [1, 1, 1] },
      Spine: { pos: [0, 0, 0], rot: [8, 12, 0], scale: [1, 1, 1] },
      Chest: { pos: [0, 0, 0], rot: [8, 16, 0], scale: [1, 1, 1] },
      Head: { pos: [0, 0, 0], rot: [4, 14, 0], scale: [1, 1, 1] },
      LeftUpperArm: { pos: [0, 0, 0], rot: [-55, 22, 40], scale: [1, 1, 1] },
      LeftForearm: { pos: [0, 0, 0], rot: [0, 105, 0], scale: [1, 1, 1] },
      RightUpperArm: { pos: [0, 0, 0], rot: [-60, -25, -42], scale: [1, 1, 1] },
      RightForearm: { pos: [0, 0, 0], rot: [0, -110, 0], scale: [1, 1, 1] },
      LeftThigh: { pos: [0, 0, 0], rot: [-28, 10, -8], scale: [1, 1, 1] },
      LeftShin: { pos: [0, 0, 0], rot: [38, 0, 0], scale: [1, 1, 1] },
      LeftFoot: { pos: [0, 0, 0], rot: [-10, 0, 0], scale: [1, 1, 1] },
      RightThigh: { pos: [0, 0, 0], rot: [18, -10, 8], scale: [1, 1, 1] },
      RightShin: { pos: [0, 0, 0], rot: [22, 0, 0], scale: [1, 1, 1] },
      RightFoot: { pos: [0, 0, 0], rot: [-36, 0, 0], scale: [1, 1, 1] },
    },
  },
  {
    id: 'hero-landing',
    name: 'Hero Landing',
    category: 'Action',
    kind: 'body',
    pose: {
      Hips: { pos: [0, -0.44, 0], rot: [14, -18, 0], scale: [1, 1, 1] },
      Spine: { pos: [0, 0, 0], rot: [26, 8, 0], scale: [1, 1, 1] },
      Chest: { pos: [0, 0, 0], rot: [22, 12, 0], scale: [1, 1, 1] },
      Head: { pos: [0, 0, 0], rot: [-24, 10, 0], scale: [1, 1, 1] },
      LeftUpperArm: { pos: [0, 0, 0], rot: [-45, 0, 52], scale: [1, 1, 1] },
      LeftForearm: { pos: [0, 0, 0], rot: [0, 20, 0], scale: [1, 1, 1] },
      RightUpperArm: { pos: [0, 0, 0], rot: [34, -22, -42], scale: [1, 1, 1] },
      RightForearm: { pos: [0, 0, 0], rot: [0, -48, 0], scale: [1, 1, 1] },
      LeftThigh: { pos: [0, 0, 0], rot: [-88, 12, -10], scale: [1, 1, 1] },
      LeftShin: { pos: [0, 0, 0], rot: [96, 0, 0], scale: [1, 1, 1] },
      LeftFoot: { pos: [0, 0, 0], rot: [-8, 0, 0], scale: [1, 1, 1] },
      RightThigh: { pos: [0, 0, 0], rot: [-18, -8, 10], scale: [1, 1, 1] },
      RightShin: { pos: [0, 0, 0], rot: [110, 0, 0], scale: [1, 1, 1] },
      RightFoot: { pos: [0, 0, 0], rot: [-75, 0, 0], scale: [1, 1, 1] },
    },
  },
  {
    id: 'victory',
    name: 'Victory Raise',
    category: 'Emotes',
    kind: 'body',
    pose: {
      Hips: { pos: [0, 0.04, 0], rot: [-4, 0, 0], scale: [1, 1, 1] },
      Chest: { pos: [0, 0, 0], rot: [-10, 0, 0], scale: [1, 1, 1] },
      Head: { pos: [0, 0, 0], rot: [-14, 0, 0], scale: [1, 1, 1] },
      LeftShoulder: { pos: [0, 0, 0], rot: [0, 0, -8], scale: [1, 1, 1] },
      LeftUpperArm: { pos: [0, 0, 0], rot: [-20, 0, -56], scale: [1, 1, 1] },
      LeftForearm: { pos: [0, 0, 0], rot: [0, 22, 0], scale: [1, 1, 1] },
      RightShoulder: { pos: [0, 0, 0], rot: [0, 0, 8], scale: [1, 1, 1] },
      RightUpperArm: { pos: [0, 0, 0], rot: [-20, 0, 56], scale: [1, 1, 1] },
      RightForearm: { pos: [0, 0, 0], rot: [0, -22, 0], scale: [1, 1, 1] },
      LeftThigh: { pos: [0, 0, 0], rot: [0, 0, -6], scale: [1, 1, 1] },
      RightThigh: { pos: [0, 0, 0], rot: [0, 0, 6], scale: [1, 1, 1] },
    },
  },
  {
    id: 'hand-grip',
    name: 'Weapon Grip',
    category: 'Hands',
    kind: 'hand',
    pose: {
      LeftHand: { pos: [0, 0, 0], rot: [12, 8, -18], scale: [1, 1, 1] },
      RightHand: { pos: [0, 0, 0], rot: [12, -8, 18], scale: [1, 1, 1] },
    },
  },
  {
    id: 'hand-open',
    name: 'Open Relaxed',
    category: 'Hands',
    kind: 'hand',
    pose: {
      LeftHand: { pos: [0, 0, 0], rot: [-4, 0, 0], scale: [1, 1, 1] },
      RightHand: { pos: [0, 0, 0], rot: [-4, 0, 0], scale: [1, 1, 1] },
    },
  },
];

const bt = (
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
): BoneTransform => ({ pos, rot, scale: [1, 1, 1] });

const evalIdle = (
  t: number,
  opts?: {
    crouch?: number;
    foldArms?: boolean;
    lantern?: boolean;
    torch?: boolean;
    phone?: boolean;
    shield?: boolean;
    sword?: boolean;
    zombie?: boolean;
    sit?: boolean;
    drive?: boolean;
    swim?: boolean;
    pistol?: number; // -20 down, 0 neutral, 20 up
    spell?: boolean;
    talk?: boolean;
    nod?: boolean;
    rail?: boolean;
  },
): Partial<PoseData> => {
  const p = t * Math.PI * 2;
  const b = Math.sin(p);
  const c = Math.cos(p);
  const crouch = opts?.crouch ?? 0;
  if (opts?.sit || opts?.drive) {
    return {
      Hips: bt([0, -0.38, 0], [opts.drive ? 8 : 2, b * 2, 0]),
      Spine: bt([0, 0, 0], [opts.drive ? 12 : 4 + b * 1.5, 0, 0]),
      Chest: bt([0, 0, 0], [b * 2, opts.talk ? b * 6 : 0, 0]),
      Head: bt([0, 0, 0], [-4 + b * 2, opts.talk ? Math.sin(p * 2) * 10 : 0, 0]),
      LeftUpperArm: bt([0, 0, 0], [opts.drive ? -56 : -20 + b * 6, 12, 52]),
      LeftForearm: bt([0, 0, 0], [0, opts.drive ? 52 : 68, 0]),
      RightUpperArm: bt([0, 0, 0], [opts.drive ? -56 : -20 - b * 6, -12, -52]),
      RightForearm: bt([0, 0, 0], [0, opts.drive ? -52 : -68, 0]),
      LeftThigh: bt([0, 0, 0], [-88, 4, -4]),
      LeftShin: bt([0, 0, 0], [88, 0, 0]),
      RightThigh: bt([0, 0, 0], [-88, -4, 4]),
      RightShin: bt([0, 0, 0], [88, 0, 0]),
    };
  }
  if (opts?.swim) {
    return {
      Hips: bt([0, 0.25 + b * 0.04, 0], [72, 0, b * 4]),
      Spine: bt([0, 0, 0], [-10, 0, 0]),
      Head: bt([0, 0, 0], [-42, 0, 0]),
      LeftUpperArm: bt([0, 0, 0], [-30 + b * 22, 0, 45]),
      LeftForearm: bt([0, 0, 0], [0, 40, 0]),
      RightUpperArm: bt([0, 0, 0], [-30 - b * 22, 0, -45]),
      RightForearm: bt([0, 0, 0], [0, -40, 0]),
      LeftThigh: bt([0, 0, 0], [18 + Math.sin(p * 2) * 18, 0, -3]),
      LeftShin: bt([0, 0, 0], [22 - Math.sin(p * 2) * 14, 0, 0]),
      RightThigh: bt([0, 0, 0], [18 - Math.sin(p * 2) * 18, 0, 3]),
      RightShin: bt([0, 0, 0], [22 + Math.sin(p * 2) * 14, 0, 0]),
    };
  }
  if (opts?.zombie) {
    return {
      Hips: bt([0, -0.08 + b * 0.015, 0], [10, c * 4, b * 3]),
      Spine: bt([0, 0, 0], [18 + b * 3, 0, c * 4]),
      Chest: bt([0, 0, 0], [14, b * 6, -c * 4]),
      Head: bt([0, 0, 0], [18 + b * 6, c * 14, 14]),
      LeftUpperArm: bt([0, 0, 0], [-68 + b * 6, 8, 58]),
      LeftForearm: bt([0, 0, 0], [0, 28, 0]),
      RightUpperArm: bt([0, 0, 0], [-64 - b * 6, -8, -58]),
      RightForearm: bt([0, 0, 0], [0, -32, 0]),
      LeftThigh: bt([0, 0, 0], [-14, 6, -6]),
      LeftShin: bt([0, 0, 0], [22, 0, 0]),
      RightThigh: bt([0, 0, 0], [-8, -6, 6]),
      RightShin: bt([0, 0, 0], [16, 0, 0]),
    };
  }
  const pitch = opts?.pistol ?? 0;
  return {
    Hips: bt([0, -crouch * 0.24 + b * 0.014, crouch * 0.03], [crouch * 16, opts?.sword ? -22 : -4 + b * 2, 0]),
    Spine: bt([0, 0, 0], [crouch * 20 + b * 2, opts?.sword ? 10 : 0, 0]),
    Chest: bt([0, 0, 0], [crouch * 14 + b * 2.5, opts?.talk ? b * 6 : 0, 0]),
    Head: bt([0, 0, 0], [
      (opts?.nod ? Math.sin(p * 3) * 16 : -crouch * 14 - b * 2) - pitch * 0.3,
      opts?.talk ? Math.sin(p * 2) * 10 : opts?.sword ? 12 : b * 4,
      0,
    ]),
    LeftUpperArm: bt(
      [0, 0, 0],
      opts?.foldArms
        ? [-44, 34, 36]
        : opts?.shield
          ? [-54, 24, 44]
          : opts?.pistol !== undefined
            ? [-78 + pitch, 24, 44]
            : opts?.spell
              ? [-52 + b * 8, 18, 44]
              : opts?.talk
                ? [-28 + Math.sin(p * 2) * 14, 12, 56]
                : [-crouch * 30 + b * 4, 4, 68 - crouch * 14],
    ),
    LeftForearm: bt(
      [0, 0, 0],
      opts?.foldArms
        ? [0, 96, 0]
        : opts?.shield
          ? [0, 94, 0]
          : opts?.pistol !== undefined
            ? [0, 62, 0]
            : opts?.spell
              ? [0, 64 - c * 10, 0]
              : opts?.talk
                ? [0, 76 + Math.sin(p * 2) * 16, 0]
                : [0, 18 + crouch * 44, 0],
    ),
    RightUpperArm: bt(
      [0, 0, 0],
      opts?.foldArms
        ? [-44, -34, -36]
        : opts?.phone
          ? [-62, -24, -40]
          : opts?.lantern || opts?.torch || opts?.rail
            ? [-68 + b * 4, -10, -52]
            : opts?.pistol !== undefined
              ? [-82 + pitch, -6, -62]
              : opts?.sword
                ? [-42 + b * 6, -18, -46]
                : opts?.spell
                  ? [-52 - b * 8, -18, -44]
                  : [-crouch * 34 - b * 4, -4, -68 + crouch * 14],
    ),
    RightForearm: bt(
      [0, 0, 0],
      opts?.foldArms
        ? [0, -96, 0]
        : opts?.phone
          ? [0, -122, 0]
          : opts?.lantern || opts?.torch || opts?.rail
            ? [0, -64, 0]
            : opts?.pistol !== undefined
              ? [0, -12, 0]
              : opts?.sword
                ? [0, -56, 0]
                : opts?.spell
                  ? [0, -(64 + c * 10), 0]
                  : [0, -(18 + crouch * 48), 0],
    ),
    LeftThigh: bt([0, 0, 0], [-crouch * 52 - 4, 4, -4]),
    LeftShin: bt([0, 0, 0], [crouch * 82 + 8, 0, 0]),
    LeftFoot: bt([0, 0, 0], [-crouch * 30 - 4, 0, 0]),
    RightThigh: bt([0, 0, 0], [-crouch * 46 - 4, -4, 4]),
    RightShin: bt([0, 0, 0], [crouch * 74 + 8, 0, 0]),
    RightFoot: bt([0, 0, 0], [-crouch * 28 - 4, 0, 0]),
  };
};

const evalLocomotion = (
  t: number,
  opts: {
    stride: number;
    travel: number;
    armSwing: number;
    crouch?: number;
    lean?: number;
    carry?: boolean;
    formal?: boolean;
    zombie?: boolean;
    swim?: boolean;
    swordBlock?: boolean;
    push?: boolean;
    slide?: boolean;
  },
): Partial<PoseData> => {
  const p = t * Math.PI * 2;
  const sinP = Math.sin(p);
  const cosP = Math.cos(p);
  if (opts.slide) {
    return {
      Hips: bt([0, -0.46, t * opts.travel], [-24, 18, -8]),
      Spine: bt([0, 0, 0], [-14, -8, 0]),
      Head: bt([0, 0, 0], [24, -10, 0]),
      LeftUpperArm: bt([0, 0, 0], [18, 0, 34]),
      RightUpperArm: bt([0, 0, 0], [-38, -22, -48]),
      LeftThigh: bt([0, 0, 0], [-68, 0, -4]),
      LeftShin: bt([0, 0, 0], [14, 0, 0]),
      RightThigh: bt([0, 0, 0], [-24, 0, 6]),
      RightShin: bt([0, 0, 0], [88, 0, 0]),
    };
  }
  if (opts.swim) {
    return {
      Hips: bt([0, 0.25 + sinP * 0.04, t * opts.travel], [80, 0, sinP * 10]),
      Head: bt([0, 0, 0], [-48, sinP * 14, 0]),
      LeftUpperArm: bt([0, 0, 0], [sinP * 75 - 40, cosP * 25, 52]),
      LeftForearm: bt([0, 0, 0], [0, 36 + Math.max(0, cosP) * 35, 0]),
      RightUpperArm: bt([0, 0, 0], [-sinP * 75 - 40, -cosP * 25, -52]),
      RightForearm: bt([0, 0, 0], [0, -(36 + Math.max(0, -cosP) * 35), 0]),
      LeftThigh: bt([0, 0, 0], [Math.sin(p * 2) * 24, 0, -3]),
      LeftShin: bt([0, 0, 0], [Math.max(0, -Math.cos(p * 2)) * 34, 0, 0]),
      RightThigh: bt([0, 0, 0], [-Math.sin(p * 2) * 24, 0, 3]),
      RightShin: bt([0, 0, 0], [Math.max(0, Math.cos(p * 2)) * 34, 0, 0]),
    };
  }
  const cr = opts.crouch ?? 0;
  const lean = opts.lean ?? 4;
  const hipBob = Math.abs(sinP) * (0.038 + opts.stride * 0.0012) - 0.03 - cr * 0.22;
  return {
    Hips: bt([sinP * 0.025, hipBob, t * opts.travel], [lean + cr * 14, -sinP * 7, sinP * 3]),
    Spine: bt([0, 0, 0], [lean * 0.7 + cr * 18, sinP * 5, -sinP * 2]),
    Chest: bt([0, 0, 0], [lean * 0.6 + cr * 12, sinP * 8, 0]),
    Head: bt([0, 0, 0], [-lean - cr * 14, -sinP * 5, opts.zombie ? 14 : 0]),
    LeftUpperArm: bt(
      [0, 0, 0],
      opts.carry
        ? [-44, 24, 48]
        : opts.push
          ? [-78, 12, 54]
          : opts.swordBlock
            ? [-62, 22, 44]
            : opts.zombie
              ? [-72 + sinP * 10, 6, 60]
              : [sinP * opts.armSwing, 0, opts.formal ? 76 : 68],
    ),
    LeftForearm: bt(
      [0, 0, 0],
      opts.carry
        ? [0, 76, 0]
        : opts.push
          ? [0, 24, 0]
          : opts.swordBlock
            ? [0, 88, 0]
            : [0, 18 + Math.max(0, -sinP) * (opts.armSwing * 0.7), 0],
    ),
    RightUpperArm: bt(
      [0, 0, 0],
      opts.carry
        ? [-44, -24, -48]
        : opts.push
          ? [-78, -12, -54]
          : opts.zombie
            ? [-68 - sinP * 10, -6, -60]
            : [-sinP * opts.armSwing, 0, opts.formal ? -76 : -68],
    ),
    RightForearm: bt(
      [0, 0, 0],
      opts.carry
        ? [0, -76, 0]
        : opts.push
          ? [0, -24, 0]
          : [0, -(18 + Math.max(0, sinP) * (opts.armSwing * 0.7)), 0],
    ),
    LeftThigh: bt([0, 0, 0], [-sinP * opts.stride - cr * 34, 0, -2]),
    LeftShin: bt([0, 0, 0], [Math.max(4, cosP * (opts.stride * 1.35) + 16 + cr * 48), 0, 0]),
    LeftFoot: bt([0, 0, 0], [sinP * 14 - cr * 18, 0, 0]),
    RightThigh: bt([0, 0, 0], [sinP * opts.stride - cr * 34, 0, 2]),
    RightShin: bt([0, 0, 0], [Math.max(4, -cosP * (opts.stride * 1.35) + 16 + cr * 48), 0, 0]),
    RightFoot: bt([0, 0, 0], [-sinP * 14 - cr * 18, 0, 0]),
  };
};

const evalAction = (
  t: number,
  kind:
    | 'chest'
    | 'climb'
    | 'consume'
    | 'dance'
    | 'death'
    | 'farmHarvest'
    | 'farmPlant'
    | 'farmWater'
    | 'kneel'
    | 'hitChest'
    | 'hitHead'
    | 'hitKnock'
    | 'interact'
    | 'jumpStart'
    | 'jumpLoop'
    | 'jumpLand'
    | 'layToIdle'
    | 'hook'
    | 'cross'
    | 'jab'
    | 'ninjaStart'
    | 'ninjaLoop'
    | 'ninjaLand'
    | 'throw'
    | 'pickup'
    | 'pistolReload'
    | 'pistolShoot'
    | 'roll'
    | 'shieldDash'
    | 'shieldHit'
    | 'sitEnter'
    | 'sitExit'
    | 'slideStart'
    | 'slideExit'
    | 'spellEnter'
    | 'spellExit'
    | 'spellShoot'
    | 'swordAttack'
    | 'swordDash'
    | 'swordHeavy'
    | 'swordRegA'
    | 'swordRegB'
    | 'swordRegC'
    | 'swordCombo'
    | 'treeChop'
    | 'zombieScratch',
): Partial<PoseData> => {
  const s = Math.sin(t * Math.PI * 2);
  const c = Math.cos(t * Math.PI * 2);
  const arc = Math.sin(t * Math.PI);
  switch (kind) {
    case 'chest':
    case 'pickup':
    case 'interact':
      return {
        Hips: bt([0, -arc * 0.22, kind === 'interact' ? t * 0.35 : 0], [arc * 18, 0, 0]),
        Spine: bt([0, 0, 0], [arc * 28, 0, 0]),
        RightUpperArm: bt([0, 0, 0], [-30 - arc * 52, -12, -52]),
        RightForearm: bt([0, 0, 0], [0, -40 + arc * 18, 0]),
        LeftUpperArm: bt([0, 0, 0], [-24 - arc * 32, 10, 56]),
        LeftThigh: bt([0, 0, 0], [-arc * 36, 0, -4]),
        LeftShin: bt([0, 0, 0], [arc * 52, 0, 0]),
      };
    case 'climb':
      return {
        Hips: bt([0, t * 0.85, t * 0.45], [10, s * 6, 0]),
        Spine: bt([0, 0, 0], [14, -s * 6, 0]),
        LeftUpperArm: bt([0, 0, 0], [-105 + s * 36, 12, 38]),
        LeftForearm: bt([0, 0, 0], [0, 56 + s * 22, 0]),
        RightUpperArm: bt([0, 0, 0], [-105 - s * 36, -12, -38]),
        RightForearm: bt([0, 0, 0], [0, -56 + s * 22, 0]),
        LeftThigh: bt([0, 0, 0], [-58 - s * 28, 0, -4]),
        LeftShin: bt([0, 0, 0], [72 + c * 24, 0, 0]),
        RightThigh: bt([0, 0, 0], [-58 + s * 28, 0, 4]),
        RightShin: bt([0, 0, 0], [72 - c * 24, 0, 0]),
      };
    case 'consume':
      return {
        Hips: bt([0, c * 0.01, 0], [0, 0, 0]),
        Head: bt([0, 0, 0], [-14 * arc, 0, 0]),
        RightUpperArm: bt([0, 0, 0], [-74 * arc - 14, -18, -44]),
        RightForearm: bt([0, 0, 0], [0, -95 * arc - 18, 0]),
      };
    case 'dance':
      return {
        Hips: bt([s * 0.08, Math.abs(c) * 0.06 - 0.08, t * 0.45], [6, s * 22, c * 10]),
        Spine: bt([0, 0, 0], [8, -s * 18, -c * 8]),
        Chest: bt([0, 0, 0], [c * 10, s * 16, 0]),
        Head: bt([0, 0, 0], [Math.sin(t * Math.PI * 4) * 10, -s * 12, 0]),
        LeftUpperArm: bt([0, 0, 0], [-36 + s * 42, 18, 32 - c * 28]),
        LeftForearm: bt([0, 0, 0], [0, 72 - c * 26, 0]),
        RightUpperArm: bt([0, 0, 0], [-36 - s * 42, -18, -32 + c * 28]),
        RightForearm: bt([0, 0, 0], [0, -72 - c * 26, 0]),
        LeftThigh: bt([0, 0, 0], [-22 + s * 18, 8, -8]),
        LeftShin: bt([0, 0, 0], [34 - c * 18, 0, 0]),
        RightThigh: bt([0, 0, 0], [-22 - s * 18, -8, 8]),
        RightShin: bt([0, 0, 0], [34 + c * 18, 0, 0]),
      };
    case 'death':
      return {
        Hips: bt([0, -0.78 * Math.min(1, t * 1.4), -0.45 * t], [84 * Math.min(1, t * 1.3), 12 * t, 0]),
        Spine: bt([0, 0, 0], [18 * t, 0, 0]),
        Head: bt([0, 0, 0], [-20 * t, 22 * t, 0]),
        LeftUpperArm: bt([0, 0, 0], [-20 * t, 0, 24]),
        RightUpperArm: bt([0, 0, 0], [28 * t, 0, -26]),
        LeftThigh: bt([0, 0, 0], [-14 * t, 8, -8]),
        RightThigh: bt([0, 0, 0], [10 * t, -10, 8]),
      };
    case 'farmHarvest':
    case 'farmPlant':
    case 'kneel':
      return {
        Hips: bt([0, -0.36, 0], [14, -8, 0]),
        Spine: bt([0, 0, 0], [26 + s * 8, 6, 0]),
        LeftUpperArm: bt([0, 0, 0], [-56 + s * 14, 14, 52]),
        LeftForearm: bt([0, 0, 0], [0, 42, 0]),
        RightUpperArm: bt([0, 0, 0], [-62 - s * 14, -14, -52]),
        RightForearm: bt([0, 0, 0], [0, -48, 0]),
        LeftThigh: bt([0, 0, 0], [-82, 8, -6]),
        LeftShin: bt([0, 0, 0], [92, 0, 0]),
        RightThigh: bt([0, 0, 0], [-18, -6, 6]),
        RightShin: bt([0, 0, 0], [96, 0, 0]),
      };
    case 'farmWater':
      return {
        Hips: bt([0, -0.08, 0], [8, s * 10, 0]),
        Spine: bt([0, 0, 0], [14, s * 12, 0]),
        RightUpperArm: bt([0, 0, 0], [-58, -12, -52]),
        RightForearm: bt([0, 0, 0], [0, -48 + s * 14, 0]),
        LeftUpperArm: bt([0, 0, 0], [-42, 12, 56]),
      };
    case 'hitChest':
    case 'hitHead':
    case 'hitKnock':
      return {
        Hips: bt([0, -arc * 0.14, kind === 'hitKnock' ? -arc * 0.35 : -arc * 0.1], [-arc * 24, arc * 14, 0]),
        Spine: bt([0, 0, 0], [-arc * 28, -arc * 12, 0]),
        Head: bt([0, 0, 0], [kind === 'hitHead' ? -arc * 48 : -arc * 20, arc * 18, 0]),
        LeftUpperArm: bt([0, 0, 0], [arc * 24, 0, 46]),
        RightUpperArm: bt([0, 0, 0], [arc * 28, 0, -46]),
      };
    case 'jumpStart':
    case 'ninjaStart':
      return {
        Hips: bt([0, -0.26 * (1 - t) + t * 0.22, 0], [14 * (1 - t), 0, 0]),
        Spine: bt([0, 0, 0], [22 * (1 - t) - 10 * t, 0, 0]),
        LeftUpperArm: bt([0, 0, 0], [-36 * t, 0, 68 - t * 90]),
        RightUpperArm: bt([0, 0, 0], [-36 * t, 0, -68 + t * 90]),
        LeftThigh: bt([0, 0, 0], [-58 * (1 - t) - 18 * t, 0, -4]),
        LeftShin: bt([0, 0, 0], [88 * (1 - t) + 28 * t, 0, 0]),
        RightThigh: bt([0, 0, 0], [-54 * (1 - t), 0, 4]),
        RightShin: bt([0, 0, 0], [84 * (1 - t), 0, 0]),
      };
    case 'jumpLoop':
    case 'ninjaLoop':
      return {
        Hips: bt([0, 0.36 + s * 0.04, 0], [kind === 'ninjaLoop' ? 18 : 6, 0, 0]),
        Spine: bt([0, 0, 0], [kind === 'ninjaLoop' ? 24 : 8, 0, 0]),
        LeftUpperArm: bt([0, 0, 0], [-42, 0, -28 - s * 10]),
        RightUpperArm: bt([0, 0, 0], [kind === 'ninjaLoop' ? 38 : -42, 0, 28 + s * 10]),
        LeftThigh: bt([0, 0, 0], [-48, 0, -6]),
        LeftShin: bt([0, 0, 0], [74, 0, 0]),
        RightThigh: bt([0, 0, 0], [-22, 0, 6]),
        RightShin: bt([0, 0, 0], [42, 0, 0]),
      };
    case 'jumpLand':
    case 'ninjaLand':
      return {
        Hips: bt([0, 0.25 * (1 - arc) - 0.32 * arc, 0], [18 * arc, 0, 0]),
        Spine: bt([0, 0, 0], [24 * arc, 0, 0]),
        LeftUpperArm: bt([0, 0, 0], [-30 * arc, 0, 48]),
        RightUpperArm: bt([0, 0, 0], [-30 * arc, 0, -48]),
        LeftThigh: bt([0, 0, 0], [-68 * arc, 0, -6]),
        LeftShin: bt([0, 0, 0], [98 * arc, 0, 0]),
        RightThigh: bt([0, 0, 0], [-62 * arc, 0, 6]),
        RightShin: bt([0, 0, 0], [92 * arc, 0, 0]),
      };
    case 'layToIdle':
      return {
        Hips: bt([0, -0.68 * (1 - t), t * 0.4], [-72 * (1 - t), 0, 0]),
        Spine: bt([0, 0, 0], [38 * (1 - t), 0, 0]),
        LeftUpperArm: bt([0, 0, 0], [-45 * (1 - t), 0, 60]),
        RightUpperArm: bt([0, 0, 0], [-45 * (1 - t), 0, -60]),
        LeftThigh: bt([0, 0, 0], [-38 * (1 - t), 0, -4]),
        LeftShin: bt([0, 0, 0], [64 * (1 - t), 0, 0]),
      };
    case 'jab':
    case 'cross':
    case 'hook': {
      const punch = Math.pow(Math.max(0, Math.sin(t * Math.PI)), 1.5);
      const isLeft = kind === 'jab';
      return {
        Hips: bt([0, -0.1, isLeft ? punch * 0.14 : punch * 0.04], [8, isLeft ? -26 + punch * 30 : -24 - punch * 36, 0]),
        Spine: bt([0, 0, 0], [8, isLeft ? 12 + punch * 18 : 10 - punch * 26, 0]),
        Chest: bt([0, 0, 0], [8, isLeft ? 14 + punch * 22 : 12 - punch * 30, 0]),
        LeftUpperArm: bt([0, 0, 0], [isLeft ? -88 * punch - 42 : -58, isLeft ? 8 : 20, 42]),
        LeftForearm: bt([0, 0, 0], [0, isLeft ? 105 - punch * 98 : 105, 0]),
        RightUpperArm: bt([0, 0, 0], [isLeft ? -58 : -86 * punch - 44, kind === 'hook' ? -48 * punch : -16, -42]),
        RightForearm: bt([0, 0, 0], [0, isLeft ? -108 : kind === 'hook' ? -88 : -108 + punch * 102, 0]),
        LeftThigh: bt([0, 0, 0], [-28, 8, -8]),
        LeftShin: bt([0, 0, 0], [38, 0, 0]),
        RightThigh: bt([0, 0, 0], [18, -8, 8]),
        RightShin: bt([0, 0, 0], [22, 0, 0]),
      };
    }
    case 'throw':
      return {
        Hips: bt([0, -0.08, 0], [10, -28 + t * 56, 0]),
        Chest: bt([0, 0, 0], [12, -24 + t * 52, 0]),
        RightUpperArm: bt([0, 0, 0], [-140 + t * 110, -18, -22]),
        RightForearm: bt([0, 0, 0], [0, -72 + t * 62, 0]),
        LeftUpperArm: bt([0, 0, 0], [-42, 16, 54]),
      };
    case 'pistolReload':
      return {
        Hips: bt([0, -0.06, 0], [4, -12, 0]),
        LeftUpperArm: bt([0, 0, 0], [-56, 26, 42]),
        LeftForearm: bt([0, 0, 0], [0, 88 - arc * 32, 0]),
        RightUpperArm: bt([0, 0, 0], [-72 + arc * 10, -12, -54]),
        RightForearm: bt([0, 0, 0], [0, -44 - arc * 22, 0]),
      };
    case 'pistolShoot':
      return {
        Hips: bt([0, -0.06, 0], [4, -8, 0]),
        Chest: bt([0, 0, 0], [-arc * 6, 0, 0]),
        LeftUpperArm: bt([0, 0, 0], [-78 - arc * 8, 24, 44]),
        LeftForearm: bt([0, 0, 0], [0, 62, 0]),
        RightUpperArm: bt([0, 0, 0], [-82 - arc * 12, -6, -62]),
        RightForearm: bt([0, 0, 0], [0, -12 - arc * 8, 0]),
      };
    case 'roll':
      return {
        Hips: bt([0, -0.28 + arc * 0.25, t * 2.2], [t * 360, 0, 0]),
        Spine: bt([0, 0, 0], [42, 0, 0]),
        Chest: bt([0, 0, 0], [34, 0, 0]),
        LeftUpperArm: bt([0, 0, 0], [-64, 24, 38]),
        LeftForearm: bt([0, 0, 0], [0, 92, 0]),
        RightUpperArm: bt([0, 0, 0], [-64, -24, -38]),
        RightForearm: bt([0, 0, 0], [0, -92, 0]),
        LeftThigh: bt([0, 0, 0], [-86, 0, -4]),
        LeftShin: bt([0, 0, 0], [110, 0, 0]),
        RightThigh: bt([0, 0, 0], [-86, 0, 4]),
        RightShin: bt([0, 0, 0], [110, 0, 0]),
      };
    case 'shieldDash':
    case 'shieldHit':
      return {
        Hips: bt([0, -0.14, kind === 'shieldDash' ? arc * 0.55 : -arc * 0.12], [18, -16, 0]),
        Spine: bt([0, 0, 0], [18, 12, 0]),
        LeftUpperArm: bt([0, 0, 0], [-72, 34, 40]),
        LeftForearm: bt([0, 0, 0], [0, 86, 0]),
        RightUpperArm: bt([0, 0, 0], [22, -16, -56]),
      };
    case 'sitEnter':
      return evalIdle(t, { sit: true, crouch: t });
    case 'sitExit':
      return evalIdle(1 - t, { sit: true, crouch: 1 - t });
    case 'slideStart':
    case 'slideExit':
      return evalLocomotion(kind === 'slideStart' ? t : 1 - t, {
        stride: 24,
        travel: 1.4,
        armSwing: 20,
        slide: true,
      });
    case 'spellEnter':
    case 'spellExit':
    case 'spellShoot':
      return {
        Hips: bt([0, -0.08, kind === 'spellShoot' ? arc * 0.35 : 0], [8, -14 + arc * 16, 0]),
        Chest: bt([0, 0, 0], [8, -10 + arc * 14, 0]),
        LeftUpperArm: bt([0, 0, 0], [-68 - arc * 18, 20, 44]),
        LeftForearm: bt([0, 0, 0], [0, 58 - arc * 42, 0]),
        RightUpperArm: bt([0, 0, 0], [-74 - arc * 18, -18, -44]),
        RightForearm: bt([0, 0, 0], [0, -62 + arc * 52, 0]),
      };
    case 'swordAttack':
    case 'swordDash':
    case 'swordHeavy':
    case 'swordRegA':
    case 'swordRegB':
    case 'swordRegC':
    case 'swordCombo': {
      const swing = Math.sin(t * Math.PI * 2);
      const travel =
        kind === 'swordDash'
          ? t * 1.4
          : kind === 'swordRegA' || kind === 'swordRegB' || kind === 'swordRegC'
            ? t * 0.55
            : 0;
      const mult = kind === 'swordHeavy' || kind === 'swordCombo' ? 1.3 : 1;
      return {
        Hips: bt([0, -0.15, travel], [12, swing * 40 * mult, 0]),
        Spine: bt([0, 0, 0], [12, swing * 24 * mult, 0]),
        Chest: bt([0, 0, 0], [14, swing * 28 * mult, swing * 10]),
        RightUpperArm: bt([0, 0, 0], [-70 + swing * 56 * mult, swing * 36, -26]),
        RightForearm: bt([0, 0, 0], [0, -44 + Math.abs(swing) * 28, 0]),
        LeftUpperArm: bt([0, 0, 0], [-44, -swing * 20, 56]),
        LeftForearm: bt([0, 0, 0], [0, 58, 0]),
        LeftThigh: bt([0, 0, 0], [-36, 12, -10]),
        LeftShin: bt([0, 0, 0], [48, 0, 0]),
        RightThigh: bt([0, 0, 0], [20, -14, 10]),
        RightShin: bt([0, 0, 0], [26, 0, 0]),
      };
    }
    case 'treeChop':
      return {
        Hips: bt([0, -0.12, t * 0.15], [10, s * 28, 0]),
        Spine: bt([0, 0, 0], [16 + c * 10, s * 22, 0]),
        RightUpperArm: bt([0, 0, 0], [-64 + s * 38, -22, -42]),
        RightForearm: bt([0, 0, 0], [0, -54, 0]),
        LeftUpperArm: bt([0, 0, 0], [-60 + s * 38, 22, 42]),
        LeftForearm: bt([0, 0, 0], [0, 54, 0]),
      };
    case 'zombieScratch':
      return {
        Hips: bt([0, -0.1, t * 0.35], [12, s * 16, 0]),
        Spine: bt([0, 0, 0], [20, s * 14, 0]),
        Head: bt([0, 0, 0], [16, -s * 12, 16]),
        RightUpperArm: bt([0, 0, 0], [-82 + s * 32, -12, -52]),
        RightForearm: bt([0, 0, 0], [0, -48 + c * 22, 0]),
        LeftUpperArm: bt([0, 0, 0], [-74 - s * 28, 12, 52]),
        LeftForearm: bt([0, 0, 0], [0, 44 + c * 20, 0]),
      };
  }
};

type ClipSpec = [
  id: string,
  name: string,
  category: string,
  durationFrames: number,
  travels: boolean,
  color: string,
  tags: string[],
  evaluate: (t: number) => Partial<PoseData>,
];

const CLIP_SPECS: ClipSpec[] = [
  ['clip-chest-open', 'Chest Open', 'Interact', 48, false, '#eab308', ['interact', 'chest'], (t) => evalAction(t, 'chest')],
  ['clip-climbup-1m', 'Climbup 1m', 'Climbing', 52, true, '#22c55e', ['climb', 'traversal'], (t) => evalAction(t, 'climb')],
  ['clip-consume', 'Consume', 'Interact', 44, false, '#38bdf8', ['consume', 'emote'], (t) => evalAction(t, 'consume')],
  ['clip-crouch-fwd', 'Crouch Fwd Loop', 'Locomotion', 44, true, '#00d8f6', ['crouch', 'stealth', 'walk'], (t) => evalLocomotion(t, { stride: 22, travel: 1.0, armSwing: 16, crouch: 0.75 })],
  ['clip-crouch-idle', 'Crouch Idle Loop', 'Crouch', 60, false, '#00d8f6', ['crouch', 'stealth', 'idle'], (t) => evalIdle(t, { crouch: 0.9 })],
  ['clip-dance-loop', 'Dance Loop', 'Emotes', 64, true, '#ec4899', ['dance', 'emote', 'loop'], (t) => evalAction(t, 'dance')],
  ['clip-death01', 'Death01', 'Combat', 54, false, '#ef4444', ['death', 'combat'], (t) => evalAction(t, 'death')],
  ['clip-driving-loop', 'Driving Loop', 'Sitting', 60, false, '#64748b', ['driving', 'sit', 'vehicle'], (t) => evalIdle(t, { drive: true })],
  ['clip-farm-harvest', 'Farm Harvest', 'Work', 52, false, '#84cc16', ['farm', 'work'], (t) => evalAction(t, 'farmHarvest')],
  ['clip-farm-plantseed', 'Farm Plantseed', 'Work', 52, false, '#84cc16', ['farm', 'work'], (t) => evalAction(t, 'farmPlant')],
  ['clip-farm-watering', 'Farm Watering', 'Work', 56, false, '#22d3ee', ['farm', 'work'], (t) => evalAction(t, 'farmWater')],
  ['clip-fixing-kneeling', 'Fixing Kneeling', 'Work', 60, false, '#f59e0b', ['kneel', 'work'], (t) => evalAction(t, 'kneel')],
  ['clip-fps-test', 'Fps Test', 'Combat', 48, false, '#38bdf8', ['fps', 'aim'], (t) => evalIdle(t, { pistol: 0 })],
  ['clip-hit-chest', 'Hit Chest', 'Hit', 28, false, '#f87171', ['hit', 'react'], (t) => evalAction(t, 'hitChest')],
  ['clip-hit-head', 'Hit Head', 'Hit', 30, true, '#f87171', ['hit', 'react'], (t) => evalAction(t, 'hitHead')],
  ['clip-hit-knockback', 'Hit Knockback', 'Hit', 36, false, '#ef4444', ['hit', 'react'], (t) => evalAction(t, 'hitKnock')],
  ['clip-idle-foldarms', 'Idle Foldarms Loop', 'Idle', 72, false, '#38bdf8', ['idle', 'arms'], (t) => evalIdle(t, { foldArms: true })],
  ['clip-idle-lantern', 'Idle Lantern Loop', 'Idle', 72, false, '#f59e0b', ['idle', 'lantern', 'prop'], (t) => evalIdle(t, { lantern: true })],
  ['clip-idle-loop', 'Idle Loop', 'Idle', 72, false, '#38bdf8', ['idle', 'loop'], (t) => evalIdle(t)],
  ['clip-idle-no-loop', 'Idle No Loop', 'Idle', 48, false, '#94a3b8', ['idle'], (t) => evalIdle(t)],
  ['clip-idle-rail-call', 'Idle Rail Call', 'Idle', 60, false, '#38bdf8', ['idle', 'rail'], (t) => evalIdle(t, { rail: true, talk: true })],
  ['clip-idle-rail-loop', 'Idle Rail Loop', 'Idle', 72, false, '#38bdf8', ['idle', 'rail'], (t) => evalIdle(t, { rail: true })],
  ['clip-idle-shield-break', 'Idle Shield Break', 'Shield', 42, false, '#f97316', ['shield', 'hit'], (t) => evalAction(t, 'shieldHit')],
  ['clip-idle-shield-loop', 'Idle Shield Loop', 'Shield', 64, false, '#3b82f6', ['shield', 'idle'], (t) => evalIdle(t, { shield: true })],
  ['clip-talking-idle', 'Idle Talking Loop', 'Idle', 72, false, '#38bdf8', ['idle', 'talk', 'gesture'], (t) => evalIdle(t, { talk: true })],
  ['clip-idle-talkingphone', 'Idle Talkingphone Loop', 'Idle', 72, false, '#06b6d4', ['idle', 'phone', 'talk'], (t) => evalIdle(t, { phone: true, talk: true })],
  ['clip-idle-torch-loop', 'Idle Torch Loop', 'Idle', 72, false, '#f97316', ['idle', 'torch', 'prop'], (t) => evalIdle(t, { torch: true })],
  ['clip-interact', 'Interact', 'Interact', 40, true, '#22c55e', ['interact', 'use'], (t) => evalAction(t, 'interact')],
  ['clip-jog-fwd', 'Jog Fwd Loop', 'Locomotion', 36, true, '#22c55e', ['jog', 'locomotion', 'loop'], (t) => evalLocomotion(t, { stride: 44, travel: 2.2, armSwing: 42, lean: 10 })],
  ['clip-jump-land', 'Jump Land', 'Jump', 24, false, '#f97316', ['jump', 'land'], (t) => evalAction(t, 'jumpLand')],
  ['clip-jump-loop', 'Jump Loop', 'Jump', 32, false, '#f97316', ['jump', 'air'], (t) => evalAction(t, 'jumpLoop')],
  ['clip-jump-start', 'Jump Start', 'Jump', 22, false, '#f97316', ['jump', 'start'], (t) => evalAction(t, 'jumpStart')],
  ['clip-laytoidle', 'Laytoidle', 'Interact', 56, true, '#a855f7', ['getup', 'lay'], (t) => evalAction(t, 'layToIdle')],
  ['clip-melee-hook', 'Melee Hook', 'Combat', 34, false, '#ef4444', ['combat', 'melee', 'punch'], (t) => evalAction(t, 'hook')],
  ['clip-melee-hook-rec', 'Melee Hook Rec', 'Combat', 28, false, '#ef4444', ['combat', 'melee', 'recovery'], (t) => evalAction(1 - t * 0.6, 'hook')],
  ['clip-ninjajump-idle', 'Ninjajump Idle Loop', 'Acrobatics', 36, false, '#a855f7', ['ninja', 'jump', 'air'], (t) => evalAction(t, 'ninjaLoop')],
  ['clip-ninjajump-land', 'Ninjajump Land', 'Acrobatics', 26, false, '#a855f7', ['ninja', 'jump', 'land'], (t) => evalAction(t, 'ninjaLand')],
  ['clip-ninjajump-start', 'Ninjajump Start', 'Acrobatics', 24, false, '#a855f7', ['ninja', 'jump', 'start'], (t) => evalAction(t, 'ninjaStart')],
  ['clip-overhandthrow', 'Overhandthrow', 'Action', 36, false, '#f97316', ['throw', 'action'], (t) => evalAction(t, 'throw')],
  ['clip-pickup-table', 'Pickup Table', 'Interact', 44, false, '#eab308', ['pickup', 'interact'], (t) => evalAction(t, 'pickup')],
  ['clip-pistol-aim-down', 'Pistol Aim Down', 'Pistol', 30, false, '#06b6d4', ['pistol', 'aim'], (t) => evalIdle(t, { pistol: 26 })],
  ['clip-pistol-aim-neutral', 'Pistol Aim Neutral', 'Pistol', 30, false, '#06b6d4', ['pistol', 'aim'], (t) => evalIdle(t, { pistol: 0 })],
  ['clip-pistol-aim-up', 'Pistol Aim Up', 'Pistol', 30, false, '#06b6d4', ['pistol', 'aim'], (t) => evalIdle(t, { pistol: -28 })],
  ['clip-pistol-idle', 'Pistol Idle Loop', 'Pistol', 60, false, '#06b6d4', ['pistol', 'idle'], (t) => evalIdle(t, { pistol: 6 })],
  ['clip-pistol-reload', 'Pistol Reload', 'Pistol', 48, false, '#06b6d4', ['pistol', 'reload'], (t) => evalAction(t, 'pistolReload')],
  ['clip-pistol-shoot', 'Pistol Shoot', 'Pistol', 20, false, '#f97316', ['pistol', 'shoot'], (t) => evalAction(t, 'pistolShoot')],
  ['clip-punch-cross', 'Punch Cross', 'Combat', 30, false, '#ef4444', ['combat', 'punch'], (t) => evalAction(t, 'cross')],
  ['clip-jab', 'Punch Jab', 'Combat', 28, true, '#ef4444', ['combat', 'punch', 'jab'], (t) => evalAction(t, 'jab')],
  ['clip-push-loop', 'Push Loop', 'Work', 48, true, '#f59e0b', ['push', 'locomotion'], (t) => evalLocomotion(t, { stride: 26, travel: 0.9, armSwing: 10, lean: 24, push: true })],
  ['clip-roll', 'Roll', 'Acrobatics', 36, true, '#a855f7', ['roll', 'dodge'], (t) => evalAction(t, 'roll')],
  ['clip-shield-dash', 'Shield Dash', 'Shield', 34, false, '#3b82f6', ['shield', 'dash'], (t) => evalAction(t, 'shieldDash')],
  ['clip-shield-oneshot', 'Shield Oneshot', 'Shield', 32, false, '#3b82f6', ['shield', 'block'], (t) => evalAction(t, 'shieldHit')],
  ['clip-sitting-enter', 'Sitting Enter', 'Sitting', 40, false, '#64748b', ['sit', 'enter'], (t) => evalAction(t, 'sitEnter')],
  ['clip-sitting-exit', 'Sitting Exit', 'Sitting', 40, false, '#64748b', ['sit', 'exit'], (t) => evalAction(t, 'sitExit')],
  ['clip-sitting-idle', 'Sitting Idle Loop', 'Sitting', 72, false, '#64748b', ['sit', 'idle'], (t) => evalIdle(t, { sit: true })],
  ['clip-sitting-talking', 'Sitting Talking Loop', 'Sitting', 72, true, '#38bdf8', ['sit', 'talk'], (t) => evalIdle(t, { sit: true, talk: true })],
  ['clip-slide-exit', 'Slide Exit', 'Slide', 28, true, '#22d3ee', ['slide', 'exit'], (t) => evalAction(t, 'slideExit')],
  ['clip-slide-loop', 'Slide Loop', 'Slide', 32, true, '#22d3ee', ['slide', 'loop'], (t) => evalLocomotion(t, { stride: 20, travel: 2.0, armSwing: 12, slide: true })],
  ['clip-slide-start', 'Slide Start', 'Slide', 24, false, '#22d3ee', ['slide', 'start'], (t) => evalAction(t, 'slideStart')],
  ['clip-spell-enter', 'Spell Simple Enter', 'Spell', 32, false, '#a855f7', ['spell', 'magic'], (t) => evalAction(t, 'spellEnter')],
  ['clip-spell-exit', 'Spell Simple Exit', 'Spell', 32, false, '#a855f7', ['spell', 'magic'], (t) => evalAction(t, 'spellExit')],
  ['clip-spell-idle', 'Spell Simple Idle Loop', 'Spell', 60, false, '#a855f7', ['spell', 'idle'], (t) => evalIdle(t, { spell: true })],
  ['clip-spell-shoot', 'Spell Simple Shoot', 'Spell', 34, true, '#c084fc', ['spell', 'cast'], (t) => evalAction(t, 'spellShoot')],
  ['clip-run', 'Sprint Loop', 'Locomotion', 30, true, '#eab308', ['run', 'sprint', 'locomotion'], (t) => evalLocomotion(t, { stride: 58, travel: 3.1, armSwing: 54, lean: 15 })],
  ['clip-swim-fwd', 'Swim Fwd Loop', 'Swim', 48, true, '#06b6d4', ['swim', 'locomotion'], (t) => evalLocomotion(t, { stride: 24, travel: 1.3, armSwing: 60, swim: true })],
  ['clip-swim-idle', 'Swim Idle Loop', 'Swim', 60, true, '#06b6d4', ['swim', 'idle'], (t) => evalIdle(t, { swim: true })],
  ['clip-sword-attack', 'Sword Attack', 'Sword', 36, false, '#a855f7', ['sword', 'attack'], (t) => evalAction(t, 'swordAttack')],
  ['clip-sword-block', 'Sword Block', 'Sword', 40, true, '#3b82f6', ['sword', 'block'], (t) => evalLocomotion(t, { stride: 18, travel: 0.4, armSwing: 14, swordBlock: true })],
  ['clip-sword-dash', 'Sword Dash', 'Sword', 32, true, '#a855f7', ['sword', 'dash'], (t) => evalAction(t, 'swordDash')],
  ['clip-sword-heavy', 'Sword Heavy Combo', 'Sword', 56, false, '#ec4899', ['sword', 'combo'], (t) => evalAction(t, 'swordHeavy')],
  ['clip-sword-idle', 'Sword Idle', 'Sword', 60, true, '#a855f7', ['sword', 'idle'], (t) => evalIdle(t, { sword: true })],
  ['clip-sword-slash', 'Sword Regular A', 'Sword', 36, true, '#a855f7', ['sword', 'slash', 'weapon'], (t) => evalAction(t, 'swordRegA')],
  ['clip-sword-reg-a-rec', 'Sword Regular A Rec', 'Sword', 28, true, '#a855f7', ['sword', 'recovery'], (t) => evalAction(1 - t * 0.5, 'swordRegA')],
  ['clip-sword-reg-b', 'Sword Regular B', 'Sword', 36, true, '#a855f7', ['sword', 'slash'], (t) => evalAction(1 - t, 'swordRegB')],
  ['clip-sword-reg-b-rec', 'Sword Regular B Rec', 'Sword', 28, true, '#a855f7', ['sword', 'recovery'], (t) => evalAction(t * 0.5, 'swordRegB')],
  ['clip-sword-reg-c', 'Sword Regular C', 'Sword', 38, true, '#a855f7', ['sword', 'slash'], (t) => evalAction(t, 'swordRegC')],
  ['clip-sword-reg-combo', 'Sword Regular Combo', 'Sword', 68, false, '#c084fc', ['sword', 'combo'], (t) => evalAction(t, 'swordCombo')],
  ['clip-treechopping', 'Treechopping Loop', 'Work', 46, true, '#84cc16', ['work', 'chop'], (t) => evalAction(t, 'treeChop')],
  ['clip-walk-carry', 'Walk Carry Loop', 'Locomotion', 48, true, '#22c55e', ['walk', 'carry'], (t) => evalLocomotion(t, { stride: 28, travel: 1.35, armSwing: 10, carry: true })],
  ['clip-walk-formal', 'Walk Formal Loop', 'Locomotion', 48, true, '#22c55e', ['walk', 'formal'], (t) => evalLocomotion(t, { stride: 30, travel: 1.45, armSwing: 20, formal: true, lean: 2 })],
  ['clip-walk', 'Walk Loop', 'Locomotion', 48, true, '#22c55e', ['walk', 'locomotion', 'loop'], (t) => evalLocomotion(t, { stride: 32, travel: 1.6, armSwing: 28 })],
  ['clip-yes', 'Yes', 'Emotes', 36, false, '#22c55e', ['emote', 'yes'], (t) => evalIdle(t, { nod: true })],
  ['clip-zombie-idle', 'Zombie Idle Loop', 'Zombie', 72, false, '#65a30d', ['zombie', 'idle'], (t) => evalIdle(t, { zombie: true })],
  ['clip-zombie-scratch', 'Zombie Scratch', 'Zombie', 42, true, '#84cc16', ['zombie', 'attack'], (t) => evalAction(t, 'zombieScratch')],
  ['clip-zombie-walk', 'Zombie Walk Fwd Loop', 'Zombie', 54, true, '#65a30d', ['zombie', 'walk'], (t) => evalLocomotion(t, { stride: 24, travel: 0.9, armSwing: 12, lean: 18, zombie: true })],
];

export const ANIMATION_CLIPS: AnimationClipDef[] = CLIP_SPECS.map(
  ([id, name, category, durationFrames, travels, color, tags, evaluate]) => ({
    id,
    name,
    category,
    durationFrames,
    source: 'library',
    author: 'Quaternius',
    travels,
    travelDistanceMeters: travels ? 1.5 : 0,
    loops: name.toLowerCase().includes('loop'),
    tags,
    color,
    evaluate,
  }),
);

function makeMat(
  id: string,
  name: string,
  color: string,
  roughness: number,
  metalness: number,
  diffuseMapName: string,
  normalMapName: string,
  roughnessMapName: string,
  missingMaps: string[] = [],
): MaterialSlot {
  return {
    id,
    name,
    surfaceType: 'opaque',
    renderFace: 'front',
    alphaClipping: false,
    alphaThreshold: 0.5,
    color,
    roughness,
    metalness,
    normalStrength: 1.0,
    occlusionStrength: 1.0,
    emissionEnabled: false,
    emissionColor: color,
    emissionStrength: 1.0,
    opacity: 1.0,
    tiling: [1, 1],
    offset: [0, 0],
    diffuseMapName,
    normalMapName,
    roughnessMapName,
    missingMaps,
  };
}

export const DEFAULT_CHARACTERS: CharacterAsset[] = [
  {
    id: 'char-spell-ue5',
    name: 'spell_simple_exit_adjusted_inplace',
    status: 'READY',
    hasSkeleton: true,
    builtIn: true,
    riggedHere: true,
    skeletonType: 'UE5',
    heightMeters: 1.78,
    tags: ['ue5', 'default', 'glb', '71-bones'],
    createdAt: 1732970000000,
    modelStyle: 'glb-mesh',
    clipCount: 85,
    rigStage: 'bound',
    rigDots: DEFAULT_RIG_DOTS,
    fbxSourceName: 'spell_simple_exit_adjusted_inplace.glb',
    glbUrl: '/models/spell_simple_exit_adjusted_inplace.glb',
    sourceFormat: 'glb',
    materials: [
      makeMat('mat-spell-main', 'M_Main', '#f1f5f9', 0.44, 0.08, 'Spell_Main_D.png', 'Spell_Main_N.png', 'Spell_Main_R.png'),
      makeMat('mat-spell-joints', 'M_Joints', '#6d44b8', 0.36, 0.16, 'Spell_Joints_D.png', 'Spell_Joints_N.png', 'Spell_Joints_R.png'),
    ],
  },
];

export const DEFAULT_PROPS: PropAsset[] = [
  { id: 'prop-katana', name: 'Katana', type: 'katana', rigged: false, attachBone: 'None', offset: [0, 0, 0.04], scale: 1 },
  { id: 'prop-shield', name: 'Shield', type: 'shield', rigged: false, attachBone: 'None', offset: [0, 0, 0], scale: 1 },
  { id: 'prop-staff', name: 'Bo Staff', type: 'staff', rigged: false, attachBone: 'None', offset: [0, 0, 0], scale: 1 },
  { id: 'prop-mic', name: 'Microphone', type: 'mic', rigged: false, attachBone: 'None', offset: [0, 0.04, 0.04], scale: 1 },
  { id: 'prop-crate', name: 'Prop Crate', type: 'crate', rigged: false, attachBone: 'None', offset: [0, 0, 0], scale: 1 },
  { id: 'prop-orb', name: 'Energy Orb', type: 'orb', rigged: true, attachBone: 'None', offset: [0, 0.06, 0], scale: 1 },
];

export const DEFAULT_TRACKS: TimelineTrack[] = [
  {
    id: 'track-base',
    name: 'Base',
    isBase: true,
    muted: false,
    solo: false,
    weight: 1,
    mask: createDefaultMask(false),
  },
  {
    id: 'track-upper',
    name: 'Upper body',
    isBase: false,
    muted: false,
    solo: false,
    weight: 0.75,
    mask: createDefaultMask(true),
  },
];

export const INITIAL_STRIPS: TimelineStrip[] = [
  {
    id: 'strip-1',
    clipId: 'clip-crouch-idle',
    name: 'Crouch Idle',
    startFrame: 0,
    endFrame: 60,
    trackId: 'track-base',
    color: '#34d399',
    blendIn: 6,
    blendOut: 6,
    clipIn: 0,
    mirrored: false,
    reversed: false,
    speed: 1,
    afterEnd: 'loop',
  },
  {
    id: 'strip-2',
    clipId: 'clip-jab',
    name: 'Punch Jab',
    startFrame: 60,
    endFrame: 120,
    trackId: 'track-base',
    color: '#ef4444',
    blendIn: 8,
    blendOut: 6,
    clipIn: 0,
    mirrored: false,
    reversed: false,
    speed: 1,
    afterEnd: 'auto',
  },
];

export const INITIAL_LAYERS: AnimationLayer[] = [
  {
    id: 'layer-base',
    name: 'Base',
    isBase: true,
    additive: true,
    muted: false,
    solo: false,
    locked: false,
    weight: 1,
  },
  {
    id: 'layer-detail',
    name: 'Upper Polish',
    isBase: false,
    additive: true,
    muted: false,
    solo: false,
    locked: false,
    weight: 0.85,
  },
];

export const INITIAL_KEYFRAMES: KeyframeItem[] = [
  { id: 'kf-1', layerId: 'layer-base', frame: 1, bone: 'LeftUpperArm', channel: 'rotX', value: -6, easing: 'easeInOut', handleType: 'clamped' },
  { id: 'kf-2', layerId: 'layer-base', frame: 19, bone: 'LeftUpperArm', channel: 'rotX', value: -6, easing: 'easeInOut', handleType: 'clamped' },
  { id: 'kf-3', layerId: 'layer-base', frame: 41, bone: 'LeftUpperArm', channel: 'rotX', value: -3, easing: 'easeInOut', handleType: 'auto' },
  { id: 'kf-4', layerId: 'layer-base', frame: 1, bone: 'LeftUpperArm', channel: 'rotZ', value: 8, easing: 'easeInOut', handleType: 'clamped' },
  { id: 'kf-5', layerId: 'layer-base', frame: 19, bone: 'LeftUpperArm', channel: 'rotZ', value: 8, easing: 'easeInOut', handleType: 'clamped' },
  { id: 'kf-6', layerId: 'layer-base', frame: 41, bone: 'LeftUpperArm', channel: 'rotZ', value: 4, easing: 'easeInOut', handleType: 'auto' },
  { id: 'kf-7', layerId: 'layer-base', frame: 19, bone: 'Hips', channel: 'posY', value: -0.02, easing: 'easeInOut', handleType: 'clamped' },
  { id: 'kf-8', layerId: 'layer-base', frame: 60, bone: 'Hips', channel: 'posY', value: 0, easing: 'easeInOut', handleType: 'clamped' },
  { id: 'kf-9', layerId: 'layer-detail', frame: 19, bone: 'Spine', channel: 'rotX', value: 4, easing: 'easeInOut', handleType: 'clamped' },
  { id: 'kf-10', layerId: 'layer-detail', frame: 60, bone: 'Spine', channel: 'rotX', value: 2, easing: 'easeInOut', handleType: 'clamped' },
];

export const DEFAULT_ANIMATION_SETS: AnimationSet[] = [
  {
    id: 'set-hero',
    name: 'hero_set',
    description: 'Core locomotion & combat takes for hero character.',
    characterId: 'char-spell-ue5',
    items: [
      { clipId: 'clip-walk', ticked: true, exportName: 'hero_walk' },
      { clipId: 'clip-crouch-idle', ticked: true, exportName: '' },
      { clipId: 'clip-jab', ticked: false, exportName: 'hero_jab' },
    ],
  },
];

export const DEFAULT_PREFERENCES: PreferencesState = {
  snapSwitchesAtOnce: true,
  workflow: 'complex',
  showBothIkFk: true,
  fkShapes: 'complex',
  onlySelectedLimb: true,
  libraryFolderName: null,
  offlineEnabled: false,
  offlineLibraryFetched: false,
  setupColumnSide: 'left',
  theme: 'dark',
  language: 'pt-BR',
};

export const DEFAULT_LOOK_SETTINGS: LookSettings = {
  drawMode: 'colour',
  colourMode: 'own',
  matteColor: '#f1f5f9',
  matcap: 'clay',
  matcapTurn: 0,
  toonBands: 3,
  toonShadowColor: '#262b38',
  inkOutline: false,
  inkWidth: 2,
  lightDirection: 'ne',
  lightFixedWorld: true,
  lightStrength: 2.2,
  fillStrength: 0.75,
  rimMode: 'soft',
  shadowsEnabled: false,
  shadowSoftness: 4,
  shadowQuality: 'normal',
  groundType: 'dark',
  groundColor: '#13161c',
  showGrid: true,
  showFog: true,
  showFloor: false,
  showCubes: false,
  exposure: 1.1,
  weightHeatmap: false,
};

export const DEFAULT_STAGE_CAMERA: StageCameraSettings = {
  name: 'Main Camera',
  colorTag: '#38bdf8',
  isSet: false,
  mode: 'stage',
  lockViewToCamera: false,
  showCameraInScene: true,
  showShotWindow: false,
  keepWithAnimation: false,
  position: [2.2, 1.55, 2.8],
  target: [0, 0.85, 0],
  ortho: false,
  focalLength: 50,
  fov: 42,
  orthoScale: 2.6,
  aspectRatio: '16:9',
  resolution: [1920, 1080],
  passepartout: 0.65,
  clipNear: 0.1,
  clipFar: 120,
  shiftX: 0,
  shiftY: 0,
  roll: 0,
  guides: {
    thirds: true,
    centre: false,
    diagonals: false,
    safeAreas: false,
  },
  followCharacter: false,
};

export const DEFAULT_RIG_SETTINGS: RigSettings = {
  showControls: {
    torso: true,
    leftFingers: false,
    rightFingers: false,
    leftArmIK: true,
    rightArmIK: true,
    leftLegIK: true,
    rightLegIK: true,
    fkRings: true,
    poles: true,
    root: true,
  },
  leftArmIK: false,
  rightArmIK: false,
  leftLegIK: true,
  rightLegIK: true,
  leftArmBlend: 0,
  rightArmBlend: 0,
  leftLegBlend: 1,
  rightLegBlend: 1,
  leftArmFollow: 'Root',
  rightArmFollow: 'Root',
  leftLegFollow: 'Root',
  rightLegFollow: 'Root',
  leftArmPoleFollow: 'Root',
  rightArmPoleFollow: 'Root',
  leftLegPoleFollow: 'Root',
  rightLegPoleFollow: 'Root',
  leftArmPole: 0,
  rightArmPole: 0,
  leftLegPole: 0,
  rightLegPole: 0,
  reach: 1.0,
  debugChains: false,
  armPhysics: {
    enabled: true,
    stiffness: 0.62,
    damping: 0.76,
    gravityScale: 0.35,
    bodyCollision: true,
    envCollision: true,
    jointConstraints: true,
    showColliders: false,
  },
};

const FULL_WORKSPACE_LAYOUT: WorkspaceLayoutState = {
  outliner: true,
  setup: true,
  setupItems: {
    character: true,
    stage: true,
    import: true,
    projects: true,
    picker: true,
    mask: true,
  },
  animate: true,
  animateItems: { transform: true, rig: true, adjust: true, material: true, effect: true, animations: true },
  library: true,
  libraryItems: { animations: true, poses: true },
  timeline: true,
  timelineExpanded: true,
  swapOutlinerAndLibrary: false,
};

export const DEFAULT_WORKSPACE_LAYOUTS: Record<TopWorkspace, WorkspaceLayoutState> = {
  SETUP: { ...FULL_WORKSPACE_LAYOUT },
  ANIMATE: { ...FULL_WORKSPACE_LAYOUT },
  BROWSE: { ...FULL_WORKSPACE_LAYOUT },
  SCENE: { ...FULL_WORKSPACE_LAYOUT },
};

export interface ShortcutEntry {
  keys: string;
  action: string;
  category: 'Anywhere' | 'Playhead' | 'The view' | 'Timeline' | 'The Map';
}

export const STUDIO_SHORTCUTS: ShortcutEntry[] = [
  { keys: 'Space', action: 'Play or pause', category: 'Anywhere' },
  { keys: 'Shift+Ctrl+Space', action: 'Play backwards', category: 'Anywhere' },
  { keys: 'Ctrl+Z / Shift+Ctrl+Z', action: 'Undo / Redo', category: 'Anywhere' },
  { keys: 'K', action: 'Key what is picked, here', category: 'Anywhere' },
  { keys: '/', action: 'Focus Library search', category: 'Anywhere' },
  { keys: 'Esc', action: 'Close Preferences, Map, Gallery, or Materials', category: 'Anywhere' },
  { keys: '← / →', action: 'Step 1 frame back / forward (Shift: 10)', category: 'Playhead' },
  { keys: '↑ / ↓', action: 'Jump to key before / after', category: 'Playhead' },
  { keys: 'Home / End', action: 'Jump to start / end (or Fit graph)', category: 'Playhead' },
  { keys: 'W / E / S', action: 'Move / Rotate / Scale gizmo', category: 'The view' },
  { keys: 'G / R / S', action: 'Modal Move / Rotate / Scale', category: 'The view' },
  { keys: 'Alt+G / Alt+R / Alt+S', action: 'Reset location / rotation / scale', category: 'The view' },
  { keys: 'Ctrl+C / Ctrl+V / Shift+Ctrl+V', action: 'Copy / Paste / Paste flipped pose', category: 'The view' },
  { keys: 'B', action: 'Box select joints', category: 'The view' },
  { keys: 'Ctrl+Alt+Q', action: 'Toggle Quad view (1 or 4 views)', category: 'The view' },
  { keys: 'A / Alt+A / Ctrl+I', action: 'Select all / none / invert keys', category: 'Timeline' },
  { keys: 'F9', action: 'Switch picked keys to Bezier (Easy Ease)', category: 'Timeline' },
  { keys: 'Shift+D', action: 'Duplicate picked keys or strip', category: 'Timeline' },
  { keys: 'Delete / X', action: 'Delete picked keys, strip, or scene piece', category: 'Timeline' },
  { keys: 'Wheel', action: 'Zoom about pointer on Map / Graph', category: 'The Map' },
];
