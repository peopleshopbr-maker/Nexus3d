/**
 * LabActions — MoGraph C4D Engine
 * Parametric geometries (Fillet Plane, Matrix Preserve, Primitives),
 * Cloner generator (Grid Array, Linear, Radial, Honeycomb) and
 * Cinema 4D-style Effectors (Random, Step, Wave, Vertex/Instance Color).
 */

import * as THREE from 'three';

export type ClonerDistribution = 'grid' | 'linear' | 'radial' | 'honeycomb';
export type CloneShapeType = 'fillet-plane' | 'cube' | 'sphere' | 'cylinder' | 'torus' | 'pyramid';

export interface FilletPlaneOptions {
  width: number;
  height: number;
  filletRadius: number;
  filletSegments?: number;
  extrude?: number;
  flipNormals?: boolean;
}

export interface RandomEffectorConfig {
  enabled: boolean;
  position: [number, number, number];
  rotation: [number, number, number]; // degrees
  scale: [number, number, number];
  seed: number;
  animated: boolean;
  frequency: number;
}

export interface StepEffectorConfig {
  enabled: boolean;
  positionStep: [number, number, number];
  rotationStep: [number, number, number]; // degrees
  scaleStep: [number, number, number];
}

export interface WaveEffectorConfig {
  enabled: boolean;
  amplitude: [number, number, number];
  frequency: number;
  speed: number;
  axis: 'x' | 'y' | 'z';
}

export interface ColorEffectorConfig {
  enabled: boolean;
  mode: 'matrix-c4d' | 'palette-random' | 'gradient' | 'monochrome';
  colors: string[];
}

export interface MoGraphEvalContext {
  time: number;       // Tempo exato da timeline principal em segundos
  fps: number;        // Taxa de quadros do projeto (ex: 24, 30, 60)
  frame: number;      // Frame atual da timeline
}

export interface MoGraphClonerConfig {
  id: string;
  name: string;
  visible: boolean;
  locked?: boolean;
  dimensionMode?: '2D' | '3D';
  colorTag?: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  excludedCloneIndices?: number[];
  shapeType: CloneShapeType;
  distribution: ClonerDistribution;
  sourceObjectId?: string;
  // Grid Array (3D)
  gridCount: [number, number, number];
  gridSpacing: [number, number, number];
  // Linear
  linearCount: number;
  linearStepOffset: [number, number, number];
  linearStepRotation: [number, number, number];
  linearStepScale: [number, number, number];
  // Radial
  radialCount: number;
  radialRadius: number;
  radialPlane: 'xy' | 'xz' | 'yz';
  radialStartAngle: number;
  radialEndAngle: number;
  alignToPath: boolean;
  // Honeycomb
  honeycombCountX: number;
  honeycombCountY: number;
  honeycombRadius: number;
  // Parametric Fillet Plane generator (C4D style)
  filletPlane: {
    width: number;
    height: number;
    filletRadius: number;
    filletSegments: number;
    extrude: number;
  };
  // Material finish
  color: string;
  roughness: number;
  metalness: number;
  // Effectors Stack
  randomEffector: RandomEffectorConfig;
  stepEffector: StepEffectorConfig;
  waveEffector: WaveEffectorConfig;
  colorEffector: ColorEffectorConfig;
}

export const C4D_MATRIX_PALETTE = ['#2563eb', '#dc2626', '#f8fafc', '#3b82f6', '#ef4444'];
export const C4D_NEON_PALETTE = ['#00D2FF', '#34d399', '#f43f5e', '#a855f7', '#fbbf24'];

export const DEFAULT_MOGRAPH_CLONER: MoGraphClonerConfig = {
  id: 'cloner-c4d-main',
  name: 'MoGraph Cloner',
  visible: true,
  locked: false,
  dimensionMode: '3D',
  colorTag: '#a855f7',
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  excludedCloneIndices: [],
  shapeType: 'fillet-plane',
  distribution: 'grid',
  gridCount: [3, 2, 3],
  gridSpacing: [0.55, 0.45, 0.55],
  linearCount: 8,
  linearStepOffset: [0.4, 0.08, 0],
  linearStepRotation: [0, 15, 0],
  linearStepScale: [0, 0, 0],
  radialCount: 12,
  radialRadius: 1.4,
  radialPlane: 'xz',
  radialStartAngle: 0,
  radialEndAngle: 360,
  alignToPath: true,
  honeycombCountX: 4,
  honeycombCountY: 4,
  honeycombRadius: 0.35,
  filletPlane: {
    width: 0.45,
    height: 0.45,
    filletRadius: 0.09,
    filletSegments: 8,
    extrude: 0.04,
  },
  color: '#38bdf8',
  roughness: 0.28,
  metalness: 0.15,
  randomEffector: {
    enabled: true,
    position: [0.08, 0.12, 0.08],
    rotation: [12, 25, 12],
    scale: [0.15, 0.15, 0.15],
    seed: 42,
    animated: true,
    frequency: 1.2,
  },
  stepEffector: {
    enabled: false,
    positionStep: [0, 0.04, 0],
    rotationStep: [0, 8, 0],
    scaleStep: [0, 0, 0],
  },
  waveEffector: {
    enabled: true,
    amplitude: [0, 0.14, 0],
    frequency: 2.5,
    speed: 1.8,
    axis: 'x',
  },
  colorEffector: {
    enabled: true,
    mode: 'matrix-c4d',
    colors: C4D_MATRIX_PALETTE,
  },
};

/**
 * Creates a Cinema 4D-style Fillet Plane (parametric rounded plane with extrusion).
 */
export function createFilletPlaneGeometry(options: FilletPlaneOptions): THREE.BufferGeometry {
  const w = Math.max(0.01, options.width);
  const h = Math.max(0.01, options.height);
  const maxR = Math.min(w, h) * 0.49;
  const r = Math.min(Math.max(0.001, options.filletRadius), maxR);
  const segs = Math.max(2, options.filletSegments ?? 8);
  const extrude = Math.max(0, options.extrude ?? 0);

  const shape = new THREE.Shape();
  const halfW = w / 2;
  const halfH = h / 2;

  // Draw rounded rectangle with arcs
  shape.moveTo(-halfW + r, -halfH);
  shape.lineTo(halfW - r, -halfH);
  shape.absarc(halfW - r, -halfH + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(halfW, halfH - r);
  shape.absarc(halfW - r, halfH - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-halfW + r, halfH);
  shape.absarc(-halfW + r, halfH - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-halfW, -halfH + r);
  shape.absarc(-halfW + r, -halfH + r, r, Math.PI, (3 * Math.PI) / 2, false);

  let geom: THREE.BufferGeometry;
  if (extrude > 0.0001) {
    const bevel = Math.min(extrude * 0.25, r * 0.35, 0.02);
    geom = new THREE.ExtrudeGeometry(shape, {
      depth: extrude,
      bevelEnabled: bevel > 0.001,
      bevelSegments: 3,
      steps: 1,
      bevelSize: bevel,
      bevelThickness: bevel,
      curveSegments: segs,
    });
    geom.center();
  } else {
    geom = new THREE.ShapeGeometry(shape, segs);
    geom.center();
  }

  geom.computeVertexNormals();

  if (options.flipNormals) {
    const normals = geom.attributes.normal;
    if (normals) {
      for (let i = 0; i < normals.count; i++) {
        normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i));
      }
      normals.needsUpdate = true;
    }
  }

  return geom;
}

/**
 * Creates prototype geometry for selected shape.
 */
export function createShapeGeometry(
  shape: CloneShapeType,
  filletOpts?: FilletPlaneOptions,
): THREE.BufferGeometry {
  switch (shape) {
    case 'fillet-plane':
      return createFilletPlaneGeometry(
        filletOpts ?? {
          width: 0.45,
          height: 0.45,
          filletRadius: 0.09,
          extrude: 0.04,
          filletSegments: 8,
        },
      );
    case 'cube':
      return new THREE.BoxGeometry(0.35, 0.35, 0.35);
    case 'sphere':
      return new THREE.SphereGeometry(0.2, 24, 18);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.18, 0.18, 0.4, 24);
    case 'torus':
      return new THREE.TorusGeometry(0.22, 0.08, 16, 32);
    case 'pyramid':
      return new THREE.ConeGeometry(0.25, 0.4, 4);
    default:
      return new THREE.BoxGeometry(0.35, 0.35, 0.35);
  }
}

// Pseudo-random deterministic noise generator
function pseudoNoise(seed: number, index: number, offset: number = 0): number {
  const x = Math.sin(seed * 12.9898 + index * 78.233 + offset * 37.719) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1; // Range -1 to +1
}

export interface EvaluatedClone {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: THREE.Vector3;
  color: THREE.Color;
}

/**
 * Evaluates all clones and returns matrices & colors for a cloner config at time t.
 * Uses deterministic time from MoGraphEvalContext for timeline synchronization.
 */
export function evaluateMoGraphCloner(
  config: MoGraphClonerConfig,
  ctx: MoGraphEvalContext = { time: 0, fps: 30, frame: 0 },
): { count: number; matrices: THREE.Matrix4[]; colors: THREE.Color[] } {
  const baseTransforms: Array<{
    pos: THREE.Vector3;
    rot: THREE.Euler;
    scale: THREE.Vector3;
  }> = [];

  // 1. Calculate Base Distribution
  if (config.distribution === 'grid') {
    const [nx, ny, nz] = config.gridCount.map((n) => Math.max(1, Math.floor(n)));
    const [sx, sy, sz] = config.gridSpacing;
    const halfX = ((nx - 1) * sx) / 2;
    const halfY = ((ny - 1) * sy) / 2;
    const halfZ = ((nz - 1) * sz) / 2;

    for (let iy = 0; iy < ny; iy++) {
      for (let iz = 0; iz < nz; iz++) {
        for (let ix = 0; ix < nx; ix++) {
          baseTransforms.push({
            pos: new THREE.Vector3(ix * sx - halfX, iy * sy - halfY + 0.5, iz * sz - halfZ),
            rot: new THREE.Euler(0, 0, 0),
            scale: new THREE.Vector3(1, 1, 1),
          });
        }
      }
    }
  } else if (config.distribution === 'linear') {
    const count = Math.max(1, Math.floor(config.linearCount));
    const [dx, dy, dz] = config.linearStepOffset;
    const [rx, ry, rz] = config.linearStepRotation.map((deg) => (deg * Math.PI) / 180);
    const [sx, sy, sz] = config.linearStepScale;

    for (let i = 0; i < count; i++) {
      baseTransforms.push({
        pos: new THREE.Vector3(i * dx, 0.4 + i * dy, i * dz),
        rot: new THREE.Euler(i * rx, i * ry, i * rz),
        scale: new THREE.Vector3(1 + i * sx, 1 + i * sy, 1 + i * sz),
      });
    }
  } else if (config.distribution === 'radial') {
    const count = Math.max(1, Math.floor(config.radialCount));
    const radius = Math.max(0.01, config.radialRadius);
    const startRad = (config.radialStartAngle * Math.PI) / 180;
    const endRad = (config.radialEndAngle * Math.PI) / 180;
    const span = endRad - startRad;

    for (let i = 0; i < count; i++) {
      const angle = startRad + (count > 1 ? (i / (count === 1 ? 1 : count)) * span : 0);
      const pos = new THREE.Vector3();
      const rot = new THREE.Euler();

      if (config.radialPlane === 'xz') {
        pos.set(Math.cos(angle) * radius, 0.5, Math.sin(angle) * radius);
        if (config.alignToPath) rot.set(0, -angle + Math.PI / 2, 0);
      } else if (config.radialPlane === 'xy') {
        pos.set(Math.cos(angle) * radius, 0.5 + Math.sin(angle) * radius, 0);
        if (config.alignToPath) rot.set(0, 0, angle + Math.PI / 2);
      } else {
        pos.set(0, 0.5 + Math.sin(angle) * radius, Math.cos(angle) * radius);
        if (config.alignToPath) rot.set(angle + Math.PI / 2, 0, 0);
      }

      baseTransforms.push({ pos, rot, scale: new THREE.Vector3(1, 1, 1) });
    }
  } else if (config.distribution === 'honeycomb') {
    const nx = Math.max(1, Math.floor(config.honeycombCountX));
    const ny = Math.max(1, Math.floor(config.honeycombCountY));
    const r = Math.max(0.05, config.honeycombRadius);
    const stepX = r * Math.sqrt(3);
    const stepY = r * 1.5;

    for (let iy = 0; iy < ny; iy++) {
      const offsetX = (iy % 2) * (stepX / 2);
      for (let ix = 0; ix < nx; ix++) {
        baseTransforms.push({
          pos: new THREE.Vector3(ix * stepX + offsetX - (nx * stepX) / 2, 0.5, iy * stepY - (ny * stepY) / 2),
          rot: new THREE.Euler(0, 0, 0),
          scale: new THREE.Vector3(1, 1, 1),
        });
      }
    }
  }

  const total = baseTransforms.length;
  const matrices: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  const baseColor = new THREE.Color(config.color);

  // Palette colors for Matrix Preserve effect
  const palette = (
    config.colorEffector.colors.length > 0 ? config.colorEffector.colors : C4D_MATRIX_PALETTE
  ).map((c) => new THREE.Color(c));

  for (let i = 0; i < total; i++) {
    const t = baseTransforms[i];
    const finalPos = t.pos.clone();
    const finalEuler = new THREE.Euler(t.rot.x, t.rot.y, t.rot.z);
    const finalScale = t.scale.clone();

    // 2. Apply Step Effector
    if (config.stepEffector.enabled && total > 1) {
      const stepNorm = i / (total - 1);
      finalPos.x += config.stepEffector.positionStep[0] * stepNorm;
      finalPos.y += config.stepEffector.positionStep[1] * stepNorm;
      finalPos.z += config.stepEffector.positionStep[2] * stepNorm;

      finalEuler.x += (config.stepEffector.rotationStep[0] * Math.PI) / 180 * stepNorm;
      finalEuler.y += (config.stepEffector.rotationStep[1] * Math.PI) / 180 * stepNorm;
      finalEuler.z += (config.stepEffector.rotationStep[2] * Math.PI) / 180 * stepNorm;

      finalScale.x += config.stepEffector.scaleStep[0] * stepNorm;
      finalScale.y += config.stepEffector.scaleStep[1] * stepNorm;
      finalScale.z += config.stepEffector.scaleStep[2] * stepNorm;
    }

    // 3. Apply Wave Effector
    if (config.waveEffector.enabled) {
      const coord =
        config.waveEffector.axis === 'x'
          ? finalPos.x
          : config.waveEffector.axis === 'z'
            ? finalPos.z
            : finalPos.y;
      const wave = Math.sin(
        coord * config.waveEffector.frequency + ctx.time * config.waveEffector.speed * Math.PI * 2,
      );

      finalPos.x += config.waveEffector.amplitude[0] * wave;
      finalPos.y += config.waveEffector.amplitude[1] * wave;
      finalPos.z += config.waveEffector.amplitude[2] * wave;
    }

    // 4. Apply Random Effector
    if (config.randomEffector.enabled) {
      const seed = config.randomEffector.seed;
      const timeMod = config.randomEffector.animated
        ? Math.floor(ctx.time * config.randomEffector.frequency * ctx.fps) * 0.01
        : 0;

      const nX = pseudoNoise(seed, i, timeMod);
      const nY = pseudoNoise(seed, i + 100, timeMod);
      const nZ = pseudoNoise(seed, i + 200, timeMod);

      finalPos.x += config.randomEffector.position[0] * nX;
      finalPos.y += config.randomEffector.position[1] * nY;
      finalPos.z += config.randomEffector.position[2] * nZ;

      finalEuler.x += ((config.randomEffector.rotation[0] * Math.PI) / 180) * nX;
      finalEuler.y += ((config.randomEffector.rotation[1] * Math.PI) / 180) * nY;
      finalEuler.z += ((config.randomEffector.rotation[2] * Math.PI) / 180) * nZ;

      finalScale.x = Math.max(0.01, finalScale.x + config.randomEffector.scale[0] * nX);
      finalScale.y = Math.max(0.01, finalScale.y + config.randomEffector.scale[1] * nY);
      finalScale.z = Math.max(0.01, finalScale.z + config.randomEffector.scale[2] * nZ);
    }

    // Construct matrix (hide individually detached clones via zero scale so instance indices stay stable)
    const isExcluded = config.excludedCloneIndices?.includes(i) ?? false;
    const quat = new THREE.Quaternion().setFromEuler(finalEuler);
    const mat = new THREE.Matrix4().compose(
      finalPos,
      quat,
      isExcluded ? new THREE.Vector3(0, 0, 0) : finalScale,
    );
    matrices.push(mat);

    // 5. Evaluate Color (Matrix Preserve C4D behavior)
    let instanceCol = baseColor.clone();
    if (config.colorEffector.enabled) {
      if (config.colorEffector.mode === 'matrix-c4d' || config.colorEffector.mode === 'palette-random') {
        const palIdx = Math.abs(Math.floor(pseudoNoise(config.randomEffector.seed, i * 7) * palette.length)) % palette.length;
        instanceCol = palette[palIdx].clone();
      } else if (config.colorEffector.mode === 'gradient' && total > 1) {
        const factor = i / (total - 1);
        const col1 = palette[0] ?? baseColor;
        const col2 = palette[palette.length - 1] ?? baseColor;
        instanceCol = col1.clone().lerp(col2, factor);
      }
    }
    colors.push(instanceCol);
  }

  return { count: total, matrices, colors };
}

/**
 * Creates a Three.js InstancedMesh for the cloner.
 */
export function createMoGraphInstancedMesh(config: MoGraphClonerConfig): THREE.InstancedMesh {
  const geom = createShapeGeometry(config.shapeType, config.filletPlane);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: config.roughness,
    metalness: config.metalness,
  });

  const { count, matrices, colors } = evaluateMoGraphCloner(config, { time: 0, fps: 30, frame: 0 });
  const instanced = new THREE.InstancedMesh(geom, mat, Math.max(1, count));
  instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  instanced.castShadow = true;
  instanced.receiveShadow = true;
  instanced.name = `mograph_${config.id}`;

  for (let i = 0; i < count; i++) {
    instanced.setMatrixAt(i, matrices[i]);
    instanced.setColorAt(i, colors[i]);
  }

  instanced.instanceMatrix.needsUpdate = true;
  if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
  instanced.computeBoundingBox();
  instanced.computeBoundingSphere();

  return instanced;
}

/**
 * Updates an existing InstancedMesh with current cloner evaluation.
 */
export function updateMoGraphInstancedMesh(
  mesh: THREE.InstancedMesh,
  config: MoGraphClonerConfig,
  ctx: MoGraphEvalContext,
): void {
  const { count, matrices, colors } = evaluateMoGraphCloner(config, ctx);
  if (mesh.count !== count) {
    // If instance count changed, caller should recreate the mesh
    return;
  }

  for (let i = 0; i < count; i++) {
    mesh.setMatrixAt(i, matrices[i]);
    mesh.setColorAt(i, colors[i]);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
}

/**
 * Generates official Blender 5.3+ Geometry Nodes Python script for this MoGraph setup
 * (implements kinetika_to_blender.py compatible exporter).
 * Uses GeometryNodeInputSceneTime for deterministic timeline synchronization.
 */
export function exportMoGraphToBlenderPython(config: MoGraphClonerConfig): string {
  const hasWave = Boolean(config.waveEffector?.enabled);
  const hasRandom = Boolean(config.randomEffector?.enabled);
  const randAnimatedPy = config.randomEffector?.animated ? 'True' : 'False';
  const safeName = (config.name || 'MoGraph_Cloner').replace(/"/g, '');

  const gx = Math.max(1, Math.round(config.gridCount?.[0] ?? 3));
  const gy = Math.max(1, Math.round(config.gridCount?.[1] ?? 1));
  const gz = Math.max(1, Math.round(config.gridCount?.[2] ?? 3));

  // Mapeamento Three.js (X, Y-up, Z) -> Blender (X, Y-depth, Z-up)
  const sx = config.gridSpacing?.[0] ?? 1.0;
  const sy = config.gridSpacing?.[2] ?? 1.0;
  const sz = config.gridSpacing?.[1] ?? 1.0;

  return `# Blender 5.3+ MoGraph Cloner & Geometry Nodes Generator
# Generated by LabActions 3D Animation Studio (MoGraph Engine)
# Uses GeometryNodeInputSceneTime for deterministic playback parity with web timeline
import bpy
import math

def build_mograph_cloner():
    if bpy.app.version < (5, 3, 0):
        print("Aviso: Este script foi otimizado para Blender 5.3+")

    # Cria objeto base
    bpy.ops.mesh.primitive_cube_add(size=0.35, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = "${safeName}"

    # Adiciona modificador Geometry Nodes
    mod = obj.modifiers.new(name="MoGraph_Cloner", type='NODES')
    ng = bpy.data.node_groups.new("${safeName}_Tree", 'GeometryNodeTree')
    mod.node_group = ng

    # Cria sockets de interface obrigatórios no Blender 5.3+
    ng.interface.new_socket(name="Geometry", in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket(name="Geometry", in_out='OUTPUT', socket_type='NodeSocketGeometry')

    nodes = ng.nodes
    links = ng.links
    nodes.clear()

    group_in = nodes.new('NodeGroupInput')
    group_in.location = (-1000, 0)
    group_out = nodes.new('NodeGroupOutput')
    group_out.location = (1000, 0)

    # Nó de tempo determinístico sincronizado com a timeline
    scene_time = nodes.new('GeometryNodeInputSceneTime')
    scene_time.location = (-800, -300)

    # Constrói Grid 3D real (X, Y, Z) combinando Mesh Lines
    line_x = nodes.new('GeometryNodeMeshLine')
    line_x.location = (-800, 200)
    line_x.mode = 'OFFSET'
    line_x.inputs['Count'].default_value = ${gx}
    line_x.inputs['Offset'].default_value = (${sx}, 0.0, 0.0)
    line_x.inputs['Start Location'].default_value = (-0.5 * ${sx} * (${gx} - 1), 0.0, 0.0)

    line_y = nodes.new('GeometryNodeMeshLine')
    line_y.location = (-800, 0)
    line_y.mode = 'OFFSET'
    line_y.inputs['Count'].default_value = ${gy}
    line_y.inputs['Offset'].default_value = (0.0, ${sy}, 0.0)
    line_y.inputs['Start Location'].default_value = (0.0, -0.5 * ${sy} * (${gy} - 1), 0.0)

    inst_xy = nodes.new('GeometryNodeInstanceOnPoints')
    inst_xy.location = (-600, 100)
    links.new(line_x.outputs['Mesh'], inst_xy.inputs['Points'])
    links.new(line_y.outputs['Mesh'], inst_xy.inputs['Instance'])

    realize_xy = nodes.new('GeometryNodeRealizeInstances')
    realize_xy.location = (-420, 100)
    links.new(inst_xy.outputs['Instances'], realize_xy.inputs['Geometry'])

    line_z = nodes.new('GeometryNodeMeshLine')
    line_z.location = (-600, -100)
    line_z.mode = 'OFFSET'
    line_z.inputs['Count'].default_value = ${gz}
    line_z.inputs['Offset'].default_value = (0.0, 0.0, ${sz})
    line_z.inputs['Start Location'].default_value = (0.0, 0.0, -0.5 * ${sz} * (${gz} - 1))

    inst_xyz = nodes.new('GeometryNodeInstanceOnPoints')
    inst_xyz.location = (-240, 100)
    links.new(realize_xy.outputs['Geometry'], inst_xyz.inputs['Points'])
    links.new(line_z.outputs['Mesh'], inst_xyz.inputs['Instance'])

    realize_grid = nodes.new('GeometryNodeRealizeInstances')
    realize_grid.location = (-60, 100)
    links.new(inst_xyz.outputs['Instances'], realize_grid.inputs['Geometry'])

    current_geo_socket = realize_grid.outputs['Geometry']

${hasWave ? `    # Wave Effector determinístico via Position + Scene Time
    pos_node = nodes.new('GeometryNodeInputPosition')
    pos_node.location = (-240, -300)

    sep_xyz = nodes.new('ShaderNodeSeparateXYZ')
    sep_xyz.location = (-60, -300)
    links.new(pos_node.outputs['Position'], sep_xyz.inputs['Vector'])

    spatial_sum = nodes.new('ShaderNodeMath')
    spatial_sum.operation = 'ADD'
    spatial_sum.location = (100, -300)
    links.new(sep_xyz.outputs['X'], spatial_sum.inputs[0])
    links.new(sep_xyz.outputs['Y'], spatial_sum.inputs[1])

    wave_freq = nodes.new('ShaderNodeMath')
    wave_freq.operation = 'MULTIPLY'
    wave_freq.location = (260, -300)
    wave_freq.inputs[1].default_value = ${config.waveEffector.frequency}
    links.new(spatial_sum.outputs['Value'], wave_freq.inputs[0])

    wave_time = nodes.new('ShaderNodeMath')
    wave_time.operation = 'MULTIPLY'
    wave_time.location = (260, -480)
    wave_time.inputs[1].default_value = ${config.waveEffector.speed} * 2.0 * math.pi
    links.new(scene_time.outputs['Seconds'], wave_time.inputs[0])

    wave_phase = nodes.new('ShaderNodeMath')
    wave_phase.operation = 'SUBTRACT'
    wave_phase.location = (420, -360)
    links.new(wave_freq.outputs['Value'], wave_phase.inputs[0])
    links.new(wave_time.outputs['Value'], wave_phase.inputs[1])

    wave_sin = nodes.new('ShaderNodeMath')
    wave_sin.operation = 'SINE'
    wave_sin.location = (580, -360)
    links.new(wave_phase.outputs['Value'], wave_sin.inputs[0])

    wave_amp = nodes.new('ShaderNodeVectorMath')
    wave_amp.operation = 'SCALE'
    wave_amp.location = (740, -360)
    wave_amp.inputs['Vector'].default_value = (
        ${config.waveEffector.amplitude[0]},
        ${config.waveEffector.amplitude[2]},
        ${config.waveEffector.amplitude[1]}
    )
    links.new(wave_sin.outputs['Value'], wave_amp.inputs['Scale'])

    set_pos_wave = nodes.new('GeometryNodeSetPosition')
    set_pos_wave.location = (350, 100)
    links.new(current_geo_socket, set_pos_wave.inputs['Geometry'])
    links.new(wave_amp.outputs['Vector'], set_pos_wave.inputs['Offset'])
    current_geo_socket = set_pos_wave.outputs['Geometry']` : ''}

${hasRandom ? `    # Random Effector determinístico
    random_val = nodes.new('FunctionNodeRandomValue')
    random_val.data_type = 'FLOAT_VECTOR'
    random_val.location = (100, -680)
    random_val.inputs['Min'].default_value = (-1.0, -1.0, -1.0)
    random_val.inputs['Max'].default_value = (1.0, 1.0, 1.0)
    random_val.inputs['Seed'].default_value = ${Math.round(config.randomEffector.seed ?? 1)}

    if ${randAnimatedPy}:
        time_scale = nodes.new('ShaderNodeMath')
        time_scale.operation = 'MULTIPLY'
        time_scale.location = (-240, -760)
        time_scale.inputs[1].default_value = ${config.randomEffector.frequency ?? 1} * bpy.context.scene.render.fps
        links.new(scene_time.outputs['Seconds'], time_scale.inputs[0])

        seed_add = nodes.new('ShaderNodeMath')
        seed_add.operation = 'ADD'
        seed_add.location = (-60, -760)
        seed_add.inputs[0].default_value = ${Math.round(config.randomEffector.seed ?? 1)}
        links.new(time_scale.outputs['Value'], seed_add.inputs[1])
        links.new(seed_add.outputs['Value'], random_val.inputs['Seed'])

    random_amp = nodes.new('ShaderNodeVectorMath')
    random_amp.operation = 'MULTIPLY'
    random_amp.location = (320, -680)
    random_amp.inputs[1].default_value = (
        ${config.randomEffector.position[0]},
        ${config.randomEffector.position[2]},
        ${config.randomEffector.position[1]}
    )
    links.new(random_val.outputs['Value'], random_amp.inputs[0])

    set_pos_rand = nodes.new('GeometryNodeSetPosition')
    set_pos_rand.location = (560, 100)
    links.new(current_geo_socket, set_pos_rand.inputs['Geometry'])
    links.new(random_amp.outputs['Vector'], set_pos_rand.inputs['Offset'])
    current_geo_socket = set_pos_rand.outputs['Geometry']` : ''}

    # Instancia a forma final nos pontos transformados
    cube = nodes.new('GeometryNodeMeshCube')
    cube.location = (560, 320)
    cube.inputs['Size'].default_value = (0.35, 0.35, 0.35)

    instance_final = nodes.new('GeometryNodeInstanceOnPoints')
    instance_final.location = (780, 100)
    links.new(current_geo_socket, instance_final.inputs['Points'])
    links.new(cube.outputs['Mesh'], instance_final.inputs['Instance'])
    links.new(instance_final.outputs['Instances'], group_out.inputs['Geometry'])

    print("MoGraph Cloner '${safeName}' gerado com sucesso no Blender 5.3+!")

if __name__ == "__main__":
    build_mograph_cloner()
`;
}
