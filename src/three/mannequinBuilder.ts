import * as THREE from 'three';
import { ALL_BONES } from '../data/studioPresets';
import {
  BoneName,
  CharacterAsset,
  LookSettings,
  MatcapPreset,
  PoseData,
  PropAsset,
  RigControlVisibility,
  ScenePropPiece,
} from '../types/studio';

export interface RiggedMannequin {
  root: THREE.Group;
  bones: Record<BoneName, THREE.Bone>;
  skeleton: THREE.Skeleton;
  bodyMeshes: THREE.Mesh[];
  jointMeshes: THREE.Mesh[];
  fallbackMeshes: THREE.Mesh[];
  outlineMeshes: THREE.Mesh[];
  controlGroups: Partial<Record<BoneName | 'Root', THREE.Group>>;
  boneVisualLines: THREE.Group;
  hitboxMeshes: THREE.Mesh[];
  propAnchorLeft: THREE.Group;
  propAnchorRight: THREE.Group;
  hipsRestY: number;
  dispose: () => void;
}

const MATCAP_CACHE = new Map<string, THREE.CanvasTexture>();

function getMatcapTexture(preset: MatcapPreset, turnDeg = 0): THREE.CanvasTexture {
  const key = `${preset}-${Math.round(turnDeg / 15)}`;
  if (MATCAP_CACHE.has(key)) return MATCAP_CACHE.get(key)!;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const palettes: Record<MatcapPreset, [string, string, string]> = {
    clay: ['#f2c4a2', '#b26b4a', '#2b1912'],
    chalk: ['#ffffff', '#cbd5e1', '#475569'],
    jade: ['#a7f3d0', '#059669', '#062c22'],
    steel: ['#f8fafc', '#64748b', '#0f172a'],
    wax: ['#fef3c7', '#d97706', '#451a03'],
    rubber: ['#94a3b8', '#334155', '#090d16'],
  };
  const [hi, mid, lo] = palettes[preset];
  const rad = (turnDeg * Math.PI) / 180;
  const hx = size * (0.5 + Math.cos(rad - 0.8) * 0.22);
  const hy = size * (0.5 + Math.sin(rad - 0.8) * 0.22);

  const grad = ctx.createRadialGradient(hx, hy, 4, size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0, hi);
  grad.addColorStop(0.45, mid);
  grad.addColorStop(1, lo);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  MATCAP_CACHE.set(key, tex);
  return tex;
}

const TOON_GRADIENT_CACHE = new Map<number, THREE.DataTexture>();
function getToonGradient(bands: 2 | 3): THREE.DataTexture {
  if (TOON_GRADIENT_CACHE.has(bands)) return TOON_GRADIENT_CACHE.get(bands)!;
  const data = bands === 2 ? new Uint8Array([90, 255]) : new Uint8Array([70, 165, 255]);
  const tex = new THREE.DataTexture(data, bands, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  TOON_GRADIENT_CACHE.set(bands, tex);
  return tex;
}

function makeControlRing(
  radius: number,
  color: number,
  withArrows = false,
  tube = 0.006,
): THREE.Group {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color,
    depthTest: true,
    transparent: true,
    opacity: 0.92,
  });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 40), mat);
  torus.rotation.x = Math.PI / 2;
  grp.add(torus);

  if (withArrows) {
    const arrowGeo = new THREE.ConeGeometry(tube * 3.2, tube * 8.5, 6);
    const dirs: [number, number, number, number][] = [
      [radius + tube * 4, 0, 0, -Math.PI / 2],
      [-(radius + tube * 4), 0, 0, Math.PI / 2],
      [0, 0, radius + tube * 4, Math.PI / 2],
      [0, 0, -(radius + tube * 4), -Math.PI / 2],
    ];
    dirs.forEach(([x, y, z, rot], idx) => {
      const cone = new THREE.Mesh(arrowGeo, mat);
      cone.position.set(x, y, z);
      if (idx < 2) cone.rotation.z = rot;
      else cone.rotation.x = rot;
      grp.add(cone);
    });
  }
  return grp;
}

function makeControlBox(size: number, color: number): THREE.Group {
  const grp = new THREE.Group();
  const geo = new THREE.BoxGeometry(size, size, size);
  const edges = new THREE.EdgesGeometry(geo);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 }),
  );
  grp.add(line);
  geo.dispose();
  return grp;
}

function makePoleDiamond(size: number, color: number): THREE.Group {
  const grp = new THREE.Group();
  const geo = new THREE.OctahedronGeometry(size, 0);
  const mat = new THREE.MeshBasicMaterial({ color, wireframe: true });
  grp.add(new THREE.Mesh(geo, mat));
  return grp;
}

function createTaperedLimb(
  rTop: number,
  rBottom: number,
  length: number,
  radialSegs = 18,
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const bulge = Math.sin(t * Math.PI) * 0.012;
    const r = THREE.MathUtils.lerp(rBottom, rTop, t) + bulge;
    pts.push(new THREE.Vector2(Math.max(0.005, r), t * length));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  return geo;
}

export function createRiggedMannequin(character: CharacterAsset): RiggedMannequin {
  const root = new THREE.Group();
  root.name = character.name;

  const bodyMatSpec = character.materials[0];
  const jointMatSpec = character.materials[1] ?? character.materials[0];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bodyMatSpec?.color ?? '#f1f5f9'),
    roughness: bodyMatSpec?.roughness ?? 0.42,
    metalness: bodyMatSpec?.metalness ?? 0.08,
  });

  const jointMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(jointMatSpec?.color ?? '#6d44b8'),
    roughness: jointMatSpec?.roughness ?? 0.35,
    metalness: jointMatSpec?.metalness ?? 0.16,
  });

  const bodyMeshes: THREE.Mesh[] = [];
  const jointMeshes: THREE.Mesh[] = [];
  const fallbackMeshes: THREE.Mesh[] = [];
  const outlineMeshes: THREE.Mesh[] = [];
  const hitboxMeshes: THREE.Mesh[] = [];
  const bones = {} as Record<BoneName, THREE.Bone>;
  const controlGroups: Partial<Record<BoneName | 'Root', THREE.Group>> = {};

  for (const name of ALL_BONES) {
    const b = new THREE.Bone();
    b.name = name;
    bones[name] = b;
  }

  // Bone hierarchy & anatomical proportions (~1.78m tall)
  bones.Hips.position.set(0, 0.96, 0);
  root.add(bones.Hips);

  bones.Spine.position.set(0, 0.11, 0);
  bones.Hips.add(bones.Spine);

  bones.Chest.position.set(0, 0.16, 0);
  bones.Spine.add(bones.Chest);

  bones.Neck.position.set(0, 0.24, 0);
  bones.Chest.add(bones.Neck);

  bones.Head.position.set(0, 0.09, 0);
  bones.Neck.add(bones.Head);

  // Arms (anatomical proportions for 1.78m stature: biacromial ±0.20m, humerus 0.31m, forearm 0.26m)
  bones.LeftShoulder.position.set(-0.065, 0.2, -0.01);
  bones.Chest.add(bones.LeftShoulder);
  bones.LeftUpperArm.position.set(-0.135, 0, 0);
  bones.LeftShoulder.add(bones.LeftUpperArm);
  bones.LeftForearm.position.set(-0.31, 0, 0);
  bones.LeftUpperArm.add(bones.LeftForearm);
  bones.LeftHand.position.set(-0.26, 0, 0);
  bones.LeftForearm.add(bones.LeftHand);

  bones.RightShoulder.position.set(0.065, 0.2, -0.01);
  bones.Chest.add(bones.RightShoulder);
  bones.RightUpperArm.position.set(0.135, 0, 0);
  bones.RightShoulder.add(bones.RightUpperArm);
  bones.RightForearm.position.set(0.31, 0, 0);
  bones.RightUpperArm.add(bones.RightForearm);
  bones.RightHand.position.set(0.26, 0, 0);
  bones.RightForearm.add(bones.RightHand);

  // Legs
  bones.LeftThigh.position.set(-0.1, -0.05, 0);
  bones.Hips.add(bones.LeftThigh);
  bones.LeftShin.position.set(0, -0.43, 0);
  bones.LeftThigh.add(bones.LeftShin);
  bones.LeftFoot.position.set(0, -0.42, 0);
  bones.LeftShin.add(bones.LeftFoot);

  bones.RightThigh.position.set(0.1, -0.05, 0);
  bones.Hips.add(bones.RightThigh);
  bones.RightShin.position.set(0, -0.43, 0);
  bones.RightThigh.add(bones.RightShin);
  bones.RightFoot.position.set(0, -0.42, 0);
  bones.RightShin.add(bones.RightFoot);

  const outlineMat = new THREE.MeshBasicMaterial({
    color: 0x05070a,
    side: THREE.BackSide,
    visible: false,
  });

  function addPart(
    boneName: BoneName,
    geo: THREE.BufferGeometry,
    isJoint: boolean,
    pos: [number, number, number] = [0, 0, 0],
    rot: [number, number, number] = [0, 0, 0],
  ) {
    const mat = isJoint ? jointMat : bodyMat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.boneName = boneName;
    mesh.userData.isBodyPart = true;
    mesh.userData.isJointCap = isJoint;
    bones[boneName].add(mesh);
    fallbackMeshes.push(mesh);
    if (isJoint) jointMeshes.push(mesh);
    else bodyMeshes.push(mesh);

    const out = new THREE.Mesh(geo, outlineMat);
    out.position.copy(mesh.position);
    out.rotation.copy(mesh.rotation);
    out.scale.setScalar(1.045);
    bones[boneName].add(out);
    outlineMeshes.push(out);
    return mesh;
  }

  function addHitbox(boneName: BoneName, radius: number, pos: [number, number, number] = [0, 0, 0]) {
    const hb = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 8, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hb.position.set(...pos);
    hb.userData.boneName = boneName;
    hb.layers.set(1);
    bones[boneName].add(hb);
    hitboxMeshes.push(hb);
  }

  const isCyborg = character.modelStyle === 'cyborg';
  const segs = isCyborg ? 8 : 20;

  // Pelvis / Hips
  addPart('Hips', new THREE.CapsuleGeometry(0.115, 0.08, 8, segs), false, [0, 0.02, 0], [0, 0, Math.PI / 2]);
  addPart('Hips', new THREE.SphereGeometry(0.088, segs, segs), true, [0, 0.08, 0]);
  addHitbox('Hips', 0.16, [0, 0.02, 0]);

  // Abdomen / Spine
  addPart('Spine', createTaperedLimb(0.125, 0.1, 0.15, segs), false, [0, 0, 0]);
  addPart('Spine', new THREE.CylinderGeometry(0.095, 0.095, 0.05, segs), true, [0, 0.15, 0]);
  addHitbox('Spine', 0.14, [0, 0.08, 0]);

  // Ribcage / Chest
  const chestMesh = addPart('Chest', new THREE.SphereGeometry(0.155, segs, segs), false, [0, 0.12, 0.01]);
  chestMesh.scale.set(1.05, 1.12, 0.78);
  addHitbox('Chest', 0.17, [0, 0.12, 0]);

  // Neck & Head
  addPart('Neck', new THREE.CylinderGeometry(0.044, 0.052, 0.09, segs), true, [0, 0.04, 0]);
  const headMesh = addPart('Head', new THREE.CapsuleGeometry(0.088, 0.075, 10, segs), false, [0, 0.11, 0.01]);
  headMesh.scale.set(0.92, 1.04, 1.02);
  addHitbox('Head', 0.13, [0, 0.11, 0]);

  // Left Arm (note: rotZ = +PI/2 maps y=0 to proximal socket and y=+length to distal end -> rBottom is proximal)
  addPart('LeftShoulder', createTaperedLimb(0.046, 0.052, 0.135, segs), true, [0, 0, 0], [0, 0, Math.PI / 2]);
  addPart('LeftUpperArm', new THREE.SphereGeometry(0.055, segs, segs), true, [0, 0, 0]);
  addPart('LeftUpperArm', createTaperedLimb(0.041, 0.053, 0.31, segs), false, [0, 0, 0], [0, 0, Math.PI / 2]);
  addPart('LeftForearm', new THREE.SphereGeometry(0.042, segs, segs), true, [0, 0, 0]);
  addPart('LeftForearm', createTaperedLimb(0.03, 0.042, 0.26, segs), false, [0, 0, 0], [0, 0, Math.PI / 2]);
  addPart('LeftHand', new THREE.SphereGeometry(0.031, segs, segs), true, [0, 0, 0]);
  addPart('LeftHand', new THREE.BoxGeometry(0.095, 0.026, 0.072), false, [-0.048, 0, 0]);
  addPart('LeftHand', new THREE.BoxGeometry(0.075, 0.02, 0.062), false, [-0.125, -0.004, 0]);
  addHitbox('LeftUpperArm', 0.082, [-0.155, 0, 0]);
  addHitbox('LeftForearm', 0.074, [-0.13, 0, 0]);
  addHitbox('LeftHand', 0.075, [-0.075, 0, 0]);

  // Right Arm (rotZ = -PI/2 maps y=0 to proximal socket and y=+length to distal end -> rBottom is proximal)
  addPart('RightShoulder', createTaperedLimb(0.046, 0.052, 0.135, segs), true, [0, 0, 0], [0, 0, -Math.PI / 2]);
  addPart('RightUpperArm', new THREE.SphereGeometry(0.055, segs, segs), true, [0, 0, 0]);
  addPart('RightUpperArm', createTaperedLimb(0.041, 0.053, 0.31, segs), false, [0, 0, 0], [0, 0, -Math.PI / 2]);
  addPart('RightForearm', new THREE.SphereGeometry(0.042, segs, segs), true, [0, 0, 0]);
  addPart('RightForearm', createTaperedLimb(0.03, 0.042, 0.26, segs), false, [0, 0, 0], [0, 0, -Math.PI / 2]);
  addPart('RightHand', new THREE.SphereGeometry(0.031, segs, segs), true, [0, 0, 0]);
  addPart('RightHand', new THREE.BoxGeometry(0.095, 0.026, 0.072), false, [0.048, 0, 0]);
  addPart('RightHand', new THREE.BoxGeometry(0.075, 0.02, 0.062), false, [0.125, -0.004, 0]);
  addHitbox('RightUpperArm', 0.082, [0.155, 0, 0]);
  addHitbox('RightForearm', 0.074, [0.13, 0, 0]);
  addHitbox('RightHand', 0.075, [0.075, 0, 0]);

  // Left Leg
  addPart('LeftThigh', new THREE.SphereGeometry(0.068, segs, segs), true, [0, 0, 0]);
  addPart('LeftThigh', createTaperedLimb(0.076, 0.055, 0.41, segs), false, [0, -0.41, 0]);
  addPart('LeftShin', new THREE.SphereGeometry(0.052, segs, segs), true, [0, 0, 0]);
  addPart('LeftShin', createTaperedLimb(0.055, 0.038, 0.4, segs), false, [0, -0.4, 0]);
  addPart('LeftFoot', new THREE.SphereGeometry(0.038, segs, segs), true, [0, 0, 0]);
  addPart('LeftFoot', new THREE.BoxGeometry(0.088, 0.055, 0.19), false, [0, -0.045, 0.045]);
  addHitbox('LeftThigh', 0.095, [0, -0.2, 0]);
  addHitbox('LeftShin', 0.085, [0, -0.2, 0]);
  addHitbox('LeftFoot', 0.085, [0, -0.03, 0.04]);

  // Right Leg
  addPart('RightThigh', new THREE.SphereGeometry(0.068, segs, segs), true, [0, 0, 0]);
  addPart('RightThigh', createTaperedLimb(0.076, 0.055, 0.41, segs), false, [0, -0.41, 0]);
  addPart('RightShin', new THREE.SphereGeometry(0.052, segs, segs), true, [0, 0, 0]);
  addPart('RightShin', createTaperedLimb(0.055, 0.038, 0.4, segs), false, [0, -0.4, 0]);
  addPart('RightFoot', new THREE.SphereGeometry(0.038, segs, segs), true, [0, 0, 0]);
  addPart('RightFoot', new THREE.BoxGeometry(0.088, 0.055, 0.19), false, [0, -0.045, 0.045]);
  addHitbox('RightThigh', 0.095, [0, -0.2, 0]);
  addHitbox('RightShin', 0.085, [0, -0.2, 0]);
  addHitbox('RightFoot', 0.085, [0, -0.03, 0.04]);

  // Prop anchors
  const propAnchorLeft = new THREE.Group();
  propAnchorLeft.position.set(-0.085, -0.012, 0.02);
  bones.LeftHand.add(propAnchorLeft);

  const propAnchorRight = new THREE.Group();
  propAnchorRight.position.set(0.085, -0.012, 0.02);
  bones.RightHand.add(propAnchorRight);

  // 3D Control Rings & Gizmos matching the screenshot!
  const rootRing = makeControlRing(0.46, 0xeab308, true, 0.008);
  rootRing.position.set(0, 0.015, 0);
  root.add(rootRing);
  controlGroups.Root = rootRing;

  const hipsRing = makeControlRing(0.28, 0xeab308, true, 0.006);
  hipsRing.position.set(0, 0.02, 0);
  bones.Hips.add(hipsRing);
  controlGroups.Hips = hipsRing;

  const spineRing = makeControlRing(0.2, 0xeab308, false, 0.005);
  spineRing.position.set(0, 0.08, 0);
  bones.Spine.add(spineRing);
  controlGroups.Spine = spineRing;

  const chestRing = makeControlRing(0.23, 0xeab308, false, 0.0055);
  chestRing.position.set(0, 0.12, 0);
  bones.Chest.add(chestRing);
  controlGroups.Chest = chestRing;

  const headRing = makeControlRing(0.14, 0xef4444, false, 0.0045);
  headRing.position.set(0, 0.11, 0);
  bones.Head.add(headRing);
  controlGroups.Head = headRing;

  // Limb rings (Blue for left, Blue/Cyan/Red accents matching screenshot)
  const addJointRing = (
    bone: BoneName,
    radius: number,
    color: number,
    pos: [number, number, number],
    rot: [number, number, number],
    withBox = false,
  ) => {
    const grp = makeControlRing(radius, color, false, 0.0042);
    grp.position.set(...pos);
    grp.rotation.set(...rot);
    if (withBox) {
      const box = makeControlBox(radius * 1.4, color);
      grp.add(box);
    }
    bones[bone].add(grp);
    controlGroups[bone] = grp;
  };

  addJointRing('LeftUpperArm', 0.085, 0x3b82f6, [-0.08, 0, 0], [0, 0, Math.PI / 2]);
  addJointRing('LeftForearm', 0.072, 0x3b82f6, [-0.07, 0, 0], [0, 0, Math.PI / 2]);
  addJointRing('LeftHand', 0.062, 0x3b82f6, [-0.055, 0, 0], [0, 0, Math.PI / 2], true);

  addJointRing('RightUpperArm', 0.085, 0x3b82f6, [0.08, 0, 0], [0, 0, Math.PI / 2]);
  addJointRing('RightForearm', 0.072, 0x3b82f6, [0.07, 0, 0], [0, 0, Math.PI / 2]);
  addJointRing('RightHand', 0.062, 0x3b82f6, [0.055, 0, 0], [0, 0, Math.PI / 2], true);

  addJointRing('LeftThigh', 0.105, 0xef4444, [0, -0.06, 0], [0, 0, 0]);
  addJointRing('LeftShin', 0.085, 0x3b82f6, [0, 0, 0], [0, 0, 0]);
  addJointRing('LeftFoot', 0.11, 0x3b82f6, [0, -0.03, 0.04], [0, 0, 0], true);

  addJointRing('RightThigh', 0.105, 0xef4444, [0, -0.06, 0], [0, 0, 0]);
  addJointRing('RightShin', 0.085, 0x3b82f6, [0, 0, 0], [0, 0, 0]);
  addJointRing('RightFoot', 0.11, 0x3b82f6, [0, -0.03, 0.04], [0, 0, 0], true);

  // Pole diamond cues
  const leftPole = makePoleDiamond(0.038, 0x00d8f6);
  leftPole.position.set(0, 0, 0.25);
  bones.LeftShin.add(leftPole);

  const rightPole = makePoleDiamond(0.038, 0x00d8f6);
  rightPole.position.set(0, 0, 0.25);
  bones.RightShin.add(rightPole);

  // Skeleton stick visualization
  const boneVisualLines = new THREE.Group();
  const boneLineMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    depthTest: false,
    transparent: true,
    opacity: 0.9,
  });
  const segments: [BoneName, BoneName][] = [
    ['Hips', 'Spine'],
    ['Spine', 'Chest'],
    ['Chest', 'Neck'],
    ['Neck', 'Head'],
    ['Chest', 'LeftShoulder'],
    ['LeftShoulder', 'LeftUpperArm'],
    ['LeftUpperArm', 'LeftForearm'],
    ['LeftForearm', 'LeftHand'],
    ['Chest', 'RightShoulder'],
    ['RightShoulder', 'RightUpperArm'],
    ['RightUpperArm', 'RightForearm'],
    ['RightForearm', 'RightHand'],
    ['Hips', 'LeftThigh'],
    ['LeftThigh', 'LeftShin'],
    ['LeftShin', 'LeftFoot'],
    ['Hips', 'RightThigh'],
    ['RightThigh', 'RightShin'],
    ['RightShin', 'RightFoot'],
  ];
  segments.forEach(([a, b]) => {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const l = new THREE.Line(geo, boneLineMat);
    l.userData.seg = [a, b];
    l.renderOrder = 10;
    boneVisualLines.add(l);
  });
  boneVisualLines.visible = false;
  root.add(boneVisualLines);

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(ALL_BONES.map((name) => bones[name]));
  skeleton.calculateInverses();

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (!m.userData.sharedGlbGeometry) {
          m.geometry?.dispose();
        }
        if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
        else m.material?.dispose();
      }
    });
  };

  return {
    root,
    bones,
    skeleton,
    bodyMeshes,
    jointMeshes,
    fallbackMeshes,
    outlineMeshes,
    controlGroups,
    boneVisualLines,
    hitboxMeshes,
    propAnchorLeft,
    propAnchorRight,
    hipsRestY: 0.96,
    dispose,
  };
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();

export function syncRigBoneVisualLines(rig: RiggedMannequin) {
  if (!rig.boneVisualLines.visible) return;
  rig.boneVisualLines.children.forEach((child) => {
    const line = child as THREE.Line;
    const seg = line.userData.seg as [BoneName, BoneName];
    if (!seg) return;
    rig.bones[seg[0]].getWorldPosition(_vA);
    rig.bones[seg[1]].getWorldPosition(_vB);
    rig.root.worldToLocal(_vA);
    rig.root.worldToLocal(_vB);
    const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.setXYZ(0, _vA.x, _vA.y, _vA.z);
    posAttr.setXYZ(1, _vB.x, _vB.y, _vB.z);
    posAttr.needsUpdate = true;
  });
}

export function applyPoseToRig(rig: RiggedMannequin, pose: PoseData, updateBoneLines = false) {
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

  if (updateBoneLines) {
    syncRigBoneVisualLines(rig);
  }
}

export function applyLookAndMaterials(
  rig: RiggedMannequin,
  character: CharacterAsset,
  look: LookSettings,
  silhouetteOn: boolean,
  wireframeOn: boolean,
  selectedBone: BoneName | null,
  showControls: boolean,
  controlVis: RigControlVisibility,
  fkSimple: boolean,
  hoveredBone: BoneName | null = null,
) {
  const matBodySpec = character.materials[0];
  const matJointSpec = character.materials[1] ?? character.materials[0];
  const heatmapBone: BoneName = selectedBone ?? 'Hips';
  const heatmapIdx = ALL_BONES.indexOf(heatmapBone);

  const ensureHeatmapColors = (mesh: THREE.Mesh, boneIdx: number) => {
    const geo = mesh.geometry;
    const si = geo.getAttribute('skinIndex');
    const sw = geo.getAttribute('skinWeight');
    if (!si || !sw) return false;
    if (mesh.userData.heatmapBoneIdx === boneIdx && geo.getAttribute('color')) return true;

    const count = si.count;
    let colorAttr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (
      !colorAttr ||
      colorAttr.count !== count ||
      colorAttr.itemSize !== 3 ||
      !(colorAttr.array instanceof Float32Array)
    ) {
      colorAttr = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
      geo.setAttribute('color', colorAttr);
    }
    const arr = colorAttr.array as Float32Array;
    for (let i = 0; i < count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) {
        if (si.getComponent(i, k) === boneIdx) w += sw.getComponent(i, k);
      }
      w = Math.max(0, Math.min(1, w));
      // Blue -> Cyan -> Green -> Yellow -> Red heatmap ramp
      const r = w < 0.5 ? 0.1 + w * 0.4 : Math.min(1, (w - 0.35) * 1.55);
      const g = w < 0.5 ? Math.min(1, w * 2) : Math.max(0.1, 1 - (w - 0.5) * 1.8);
      const b = w < 0.35 ? 0.85 - w * 1.8 : 0.08;
      arr[i * 3] = r;
      arr[i * 3 + 1] = g;
      arr[i * 3 + 2] = b;
    }
    colorAttr.needsUpdate = true;
    mesh.userData.heatmapBoneIdx = boneIdx;
    return true;
  };

  const applyToList = (meshes: THREE.Mesh[], spec: typeof matBodySpec, isJoint: boolean) => {
    meshes.forEach((mesh, idx) => {
      let newMat: THREE.Material;

      if (look.weightHeatmap && !silhouetteOn) {
        const hasVertWeights = ensureHeatmapColors(mesh, heatmapIdx);
        if (hasVertWeights) {
          newMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.55,
            metalness: 0.05,
            wireframe: wireframeOn,
          });
          newMat.needsUpdate = true;
        } else {
          const isMatch = mesh.userData.boneName === heatmapBone;
          newMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(isMatch ? '#ef4444' : isJoint ? '#f59e0b' : '#1d4ed8'),
            roughness: 0.55,
            metalness: 0.05,
            wireframe: wireframeOn,
          });
        }
      } else if (silhouetteOn) {
        newMat = new THREE.MeshBasicMaterial({
          color: look.groundType === 'paper' ? 0x0f172a : 0x020408,
          wireframe: wireframeOn,
        });
      } else if (look.drawMode === 'grey') {
        newMat = new THREE.MeshStandardMaterial({
          color: isJoint ? 0x64748b : 0x94a3b8,
          roughness: 0.55,
          metalness: 0.05,
          wireframe: wireframeOn,
        });
      } else if (look.drawMode === 'matcap') {
        newMat = new THREE.MeshMatcapMaterial({
          matcap: getMatcapTexture(look.matcap, look.matcapTurn),
          color: isJoint ? 0xd4d4d8 : 0xffffff,
          wireframe: wireframeOn,
        });
      } else if (look.drawMode === 'toon') {
        newMat = new THREE.MeshToonMaterial({
          color: new THREE.Color(spec?.color ?? (isJoint ? '#6d44b8' : '#f1f5f9')),
          gradientMap: getToonGradient(look.toonBands),
          wireframe: wireframeOn,
        });
      } else if (look.drawMode === 'unlit') {
        newMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(spec?.color ?? (isJoint ? '#6d44b8' : '#f1f5f9')),
          wireframe: wireframeOn,
        });
      } else {
        let baseHex = spec?.color ?? (isJoint ? '#6d44b8' : '#f1f5f9');
        if (look.colourMode === 'matte') baseHex = look.matteColor;
        if (look.colourMode === 'random') {
          const hues = ['#00d8f6', '#f59e0b', '#ec4899', '#22c55e', '#a855f7', '#3b82f6'];
          baseHex = hues[(idx + (isJoint ? 3 : 0)) % hues.length];
        }
        const isSelectedBone = mesh.userData.boneName === selectedBone;
        newMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(baseHex),
          roughness: spec?.roughness ?? 0.42,
          metalness: spec?.metalness ?? 0.08,
          emissive: isSelectedBone ? new THREE.Color(0x00d8f6) : new THREE.Color(spec?.emissionEnabled ? spec.emissionColor : '#000000'),
          emissiveIntensity: isSelectedBone ? 0.28 : spec?.emissionEnabled ? spec.emissionStrength : 0,
          transparent: spec?.surfaceType === 'transparent',
          opacity: spec?.surfaceType === 'transparent' ? spec.opacity : 1,
          side:
            spec?.renderFace === 'both'
              ? THREE.DoubleSide
              : spec?.renderFace === 'back'
                ? THREE.BackSide
                : THREE.FrontSide,
          wireframe: wireframeOn,
        });
      }

      const oldMat = mesh.material as THREE.Material;
      mesh.material = newMat;
      oldMat?.dispose();
    });
  };

  applyToList(rig.bodyMeshes, matBodySpec, false);
  applyToList(rig.jointMeshes, matJointSpec, true);

  rig.outlineMeshes.forEach((m) => {
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.visible = !silhouetteOn && look.inkOutline;
    m.scale.setScalar(1 + look.inkWidth * 0.015);
  });

  // Control rings visibility, proximity dimming & selection highlight
  const visibleMaster = showControls && !silhouetteOn && character.hasSkeleton;
  (Object.keys(rig.controlGroups) as (BoneName | 'Root')[]).forEach((key) => {
    const grp = rig.controlGroups[key];
    if (!grp) return;
    let vis = visibleMaster;
    if (key === 'Root') vis = vis && controlVis.root;
    else if (['Hips', 'Spine', 'Chest', 'Head'].includes(key)) vis = vis && controlVis.torso;
    else vis = vis && controlVis.fkRings;

    grp.visible = vis;
    const isSel = key === selectedBone;
    const isHover = key === hoveredBone;
    grp.scale.setScalar((fkSimple ? 0.65 : 1) * (isHover && !isSel ? 1.08 : 1));
    grp.traverse((c) => {
      if ((c as THREE.Mesh).isMesh || (c as THREE.LineSegments).isLineSegments) {
        const mat = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.opacity = isSel || isHover ? 0.96 : 0.28;
        if (isSel) mat.color.setHex(0x00ffff);
      }
    });
  });
}

export function createPropMesh(prop: PropAsset): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.22 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.4, roughness: 0.55 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x00d8f6, emissive: 0x0099b8, emissiveIntensity: 0.6 });

  if (prop.type === 'katana') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.72, 0.032), metal);
    blade.position.y = 0.42;
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 12), accent);
    guard.position.y = 0.06;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 10), dark);
    hilt.position.y = -0.05;
    g.add(blade, guard, hilt);
    g.rotation.x = Math.PI / 2;
  } else if (prop.type === 'shield') {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.03, 6), dark);
    plate.rotation.z = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.018, 8, 6), accent);
    rim.rotation.y = Math.PI / 2;
    g.add(plate, rim);
  } else if (prop.type === 'staff') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.65, 12), dark);
    const tip1 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 12), accent);
    tip1.position.y = 0.78;
    const tip2 = tip1.clone();
    tip2.position.y = -0.78;
    g.add(pole, tip1, tip2);
    g.rotation.x = Math.PI / 2;
  } else if (prop.type === 'mic') {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.01, 0.18, 12), dark);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 12), metal);
    head.position.y = 0.1;
    g.add(stick, head);
  } else if (prop.type === 'orb') {
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 1), accent);
    g.add(core);
  } else {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), dark);
    g.add(box);
  }

  g.position.set(...prop.offset);
  g.scale.setScalar(prop.scale);
  return g;
}

export function createScenePieceMesh(piece: ScenePropPiece): THREE.Group {
  const g = new THREE.Group();
  const matWall = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.75, metalness: 0.08 });
  const matWood = new THREE.MeshStandardMaterial({ color: 0x7c5c3e, roughness: 0.7, metalness: 0.05 });
  const matLeaf = new THREE.MeshStandardMaterial({ color: 0x2e6f40, roughness: 0.85, metalness: 0.02 });
  const matRoof = new THREE.MeshStandardMaterial({ color: 0x5c3a32, roughness: 0.7, metalness: 0.1 });

  if (piece.kind === 'wall') {
    const w = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 0.18), matWall);
    w.position.y = 0.5;
    w.castShadow = true;
    w.receiveShadow = true;
    g.add(w);
  } else if (piece.kind === 'table-chair') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.7), matWood);
    top.position.y = 0.75;
    const legGeo = new THREE.BoxGeometry(0.05, 0.75, 0.05);
    [
      [-0.55, 0.375, -0.3],
      [0.55, 0.375, -0.3],
      [-0.55, 0.375, 0.3],
      [0.55, 0.375, 0.3],
    ].forEach(([x, y, z]) => {
      const leg = new THREE.Mesh(legGeo, matWall);
      leg.position.set(x, y, z);
      g.add(leg);
    });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.42), matWood);
    seat.position.set(0, 0.45, 0.58);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.04), matWood);
    back.position.set(0, 0.68, 0.77);
    g.add(top, seat, back);
  } else if (piece.kind === 'house') {
    const floors = piece.floors ?? 2;
    const w = piece.width ?? 4.2;
    const d = piece.depth ?? 3.6;
    const h = floors * 2.4;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matWall);
    body.position.y = h / 2;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.76, 1.5, 4), matRoof);
    roof.position.y = h + 0.75;
    roof.rotation.y = Math.PI / 4;
    g.add(body, roof);
  } else if (piece.kind === 'tree') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.6, 8), matWood);
    trunk.position.y = 0.8;
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 1), matLeaf);
    crown.position.y = 2.3;
    g.add(trunk, crown);
  } else {
    const block = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.5, 3.2), matWall);
    block.position.y = 2.25;
    g.add(block);
  }

  g.position.set(...piece.position);
  g.rotation.y = THREE.MathUtils.degToRad(piece.rotationY);
  g.scale.setScalar(piece.scale);
  g.visible = piece.visible;
  g.userData.scenePieceId = piece.id;
  return g;
}
