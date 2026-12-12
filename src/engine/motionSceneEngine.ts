import * as THREE from 'three';
import { createFilletPlaneGeometry } from './mographEngine';
import { applyEasing } from './animationEngine';
import { createDefaultSplineConfig, createSplineGeometry, createSplineGuideLine } from './vectorSplineEngine';
import { computeBooleanGeometry } from './booleanEngine';
import { buildLayeredPbrMaterial } from '../three/layeredMaterialBuilder';
import type {
  KeyframeItem,
  MotionLightKind,
  MotionMaterialSettings,
  MotionObjectNode,
  MotionObjectType,
  MotionShapeKind,
  PbrMaterialPresetId,
  ViewportVisualMode,
} from '../types/studio';

export interface PbrMaterialPresetDef extends MotionMaterialSettings {
  id: PbrMaterialPresetId;
  label: string;
  swatch: string;
}

export const PBR_MATERIAL_PRESETS: Record<PbrMaterialPresetId, PbrMaterialPresetDef> = {
  plastic: {
    id: 'plastic',
    label: 'Plástico',
    swatch: '#38bdf8',
    color: '#38bdf8',
    roughness: 0.28,
    metalness: 0.04,
    opacity: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    clearcoat: 0.65,
    ior: 1.48,
    transmission: 0,
  },
  gold: {
    id: 'gold',
    label: 'Ouro',
    swatch: '#f59e0b',
    color: '#fbbf24',
    roughness: 0.16,
    metalness: 0.96,
    opacity: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    clearcoat: 0.15,
    ior: 1.5,
    transmission: 0,
  },
  glass: {
    id: 'glass',
    label: 'Vidro',
    swatch: '#bae6fd',
    color: '#e0f2fe',
    roughness: 0.06,
    metalness: 0.02,
    opacity: 0.36,
    emissive: '#0c4a6e',
    emissiveIntensity: 0.08,
    clearcoat: 1.0,
    ior: 1.52,
    transmission: 0.82,
  },
  neon: {
    id: 'neon',
    label: 'Neon',
    swatch: '#00d8f6',
    color: '#00d8f6',
    roughness: 0.2,
    metalness: 0.1,
    opacity: 1,
    emissive: '#00d8f6',
    emissiveIntensity: 2.2,
    clearcoat: 0.4,
    ior: 1.45,
    transmission: 0,
  },
  metal: {
    id: 'metal',
    label: 'Metal',
    swatch: '#94a3b8',
    color: '#cbd5e1',
    roughness: 0.22,
    metalness: 0.92,
    opacity: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    clearcoat: 0.1,
    ior: 1.5,
    transmission: 0,
  },
};

export function createDefaultMotionObject(
  type: MotionObjectType,
  index: number,
  options?: {
    shapeKind?: MotionShapeKind;
    lightKind?: MotionLightKind;
    materialPreset?: PbrMaterialPresetId;
    text?: string;
  },
): MotionObjectNode {
  const presetId = options?.materialPreset ?? (type === 'text3d' ? 'gold' : 'plastic');
  const preset = PBR_MATERIAL_PRESETS[presetId];
  const baseMaterial: MotionMaterialSettings = {
    color: preset.color,
    roughness: preset.roughness,
    metalness: preset.metalness,
    opacity: preset.opacity,
    emissive: preset.emissive,
    emissiveIntensity: preset.emissiveIntensity,
    clearcoat: preset.clearcoat,
    ior: preset.ior,
    transmission: preset.transmission,
  };

  const labels: Record<MotionObjectType, string> = {
    text3d: 'Texto 3D',
    shape: 'Forma',
    light: 'Luz',
    null: 'Nulo',
    spline: 'Curva Spline',
  };

  const defaultPos: [number, number, number] =
    type === 'light'
      ? [1.8, 2.3, 1.8]
      : type === 'text3d'
        ? [0, 1.95, -0.45]
        : type === 'null'
          ? [0, 1.0, 0]
          : [((index % 4) - 1.5) * 0.55, 0.85, 0.45];

  const colorByType: Record<MotionObjectType, string> = {
    text3d: '#f97316',
    shape: '#10b981',
    light: '#eab308',
    null: '#a855f7',
    spline: '#ec4899',
  };

  return {
    id: `mobj-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    name: `${labels[type]} ${String(index + 1).padStart(2, '0')}`,
    type,
    visible: true,
    locked: false,
    dimensionMode: '3D',
    colorTag: colorByType[type],
    position: defaultPos,
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    anchorPoint: [0, 0, 0],
    parentId: null,
    text: options?.text ?? 'LAB ACTIONS',
    textDepth: 0.1,
    shapeKind: options?.shapeKind ?? 'cube',
    lightKind: options?.lightKind ?? 'point',
    lightColor: '#fff4dc',
    lightIntensity: 2.6,
    lightDistance: 12,
    lightAngle: 42,
    materialPreset: presetId,
    material: baseMaterial,
    splineConfig: type === 'spline' ? createDefaultSplineConfig() : undefined,
    effector: {
      floatAmplitude: 0,
      floatSpeed: 1.2,
      spinSpeed: 0,
      pulseAmplitude: 0,
      pulseSpeed: 1.5,
    },
  };
}

export function wouldCreateParentCycle(
  objects: MotionObjectNode[],
  childId: string,
  candidateParentId: string | null,
): boolean {
  if (!candidateParentId) return false;
  if (candidateParentId.startsWith('bone:')) return false;
  if (candidateParentId === childId) return true;
  const byId = new Map(objects.map((o) => [o.id, o]));
  const visited = new Set<string>([childId]);
  let cursor: string | null = candidateParentId;
  while (cursor) {
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    const parentNode = byId.get(cursor);
    if (!parentNode || !parentNode.parentId || parentNode.parentId.startsWith('bone:')) break;
    cursor = parentNode.parentId;
  }
  return false;
}

type GlyphSegment = [number, number, number, number];

// 5x7 normalized stroke glyph segments (x in [0..4], y in [0..6])
const GLYPH_SEGMENTS: Record<string, GlyphSegment[]> = {
  A: [[0, 0, 2, 6], [2, 6, 4, 0], [0.8, 2.3, 3.2, 2.3]],
  B: [[0, 0, 0, 6], [0, 6, 3.2, 6], [3.2, 6, 3.8, 5], [3.8, 5, 3.2, 3.2], [0, 3.2, 3.2, 3.2], [3.2, 3.2, 4, 2], [4, 2, 3.2, 0], [3.2, 0, 0, 0]],
  C: [[4, 5.2, 3, 6], [3, 6, 1, 6], [1, 6, 0, 4.8], [0, 4.8, 0, 1.2], [0, 1.2, 1, 0], [1, 0, 3, 0], [3, 0, 4, 0.8]],
  D: [[0, 0, 0, 6], [0, 6, 2.8, 6], [2.8, 6, 4, 4.5], [4, 4.5, 4, 1.5], [4, 1.5, 2.8, 0], [2.8, 0, 0, 0]],
  E: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0], [0, 3, 3.2, 3]],
  F: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 3, 3.2, 3]],
  G: [[4, 5.2, 3, 6], [3, 6, 1, 6], [1, 6, 0, 4.8], [0, 4.8, 0, 1.2], [0, 1.2, 1, 0], [1, 0, 4, 0], [4, 0, 4, 2.8], [4, 2.8, 2.2, 2.8]],
  H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]],
  I: [[0.8, 6, 3.2, 6], [2, 6, 2, 0], [0.8, 0, 3.2, 0]],
  J: [[1, 6, 4, 6], [3.2, 6, 3.2, 1], [3.2, 1, 2.2, 0], [2.2, 0, 0.8, 0], [0.8, 0, 0, 1.2]],
  K: [[0, 0, 0, 6], [3.8, 6, 0, 2.8], [1.2, 3.8, 4, 0]],
  L: [[0, 6, 0, 0], [0, 0, 3.8, 0]],
  M: [[0, 0, 0, 6], [0, 6, 2, 2.6], [2, 2.6, 4, 6], [4, 6, 4, 0]],
  N: [[0, 0, 0, 6], [0, 6, 4, 0], [4, 0, 4, 6]],
  O: [[1, 6, 3, 6], [3, 6, 4, 4.8], [4, 4.8, 4, 1.2], [4, 1.2, 3, 0], [3, 0, 1, 0], [1, 0, 0, 1.2], [0, 1.2, 0, 4.8], [0, 4.8, 1, 6]],
  P: [[0, 0, 0, 6], [0, 6, 3.2, 6], [3.2, 6, 4, 5], [4, 5, 4, 3.8], [4, 3.8, 3.2, 2.8], [3.2, 2.8, 0, 2.8]],
  Q: [[1, 6, 3, 6], [3, 6, 4, 4.8], [4, 4.8, 4, 1.2], [4, 1.2, 3, 0], [3, 0, 1, 0], [1, 0, 0, 1.2], [0, 1.2, 0, 4.8], [0, 4.8, 1, 6], [2.4, 1.6, 4.2, -0.4]],
  R: [[0, 0, 0, 6], [0, 6, 3.2, 6], [3.2, 6, 4, 5], [4, 5, 4, 3.8], [4, 3.8, 3.2, 2.8], [3.2, 2.8, 0, 2.8], [2, 2.8, 4, 0]],
  S: [[3.8, 5.2, 2.8, 6], [2.8, 6, 1, 6], [1, 6, 0, 5], [0, 5, 0.8, 3.4], [0.8, 3.4, 3.2, 2.6], [3.2, 2.6, 4, 1], [4, 1, 3, 0], [3, 0, 1, 0], [1, 0, 0, 0.8]],
  T: [[0, 6, 4, 6], [2, 6, 2, 0]],
  U: [[0, 6, 0, 1.2], [0, 1.2, 1, 0], [1, 0, 3, 0], [3, 0, 4, 1.2], [4, 1.2, 4, 6]],
  V: [[0, 6, 2, 0], [2, 0, 4, 6]],
  W: [[0, 6, 1, 0], [1, 0, 2, 3.2], [2, 3.2, 3, 0], [3, 0, 4, 6]],
  X: [[0, 6, 4, 0], [4, 6, 0, 0]],
  Y: [[0, 6, 2, 3], [4, 6, 2, 3], [2, 3, 2, 0]],
  Z: [[0, 6, 4, 6], [4, 6, 0, 0], [0, 0, 4, 0]],
  '0': [[1, 6, 3, 6], [3, 6, 4, 4.8], [4, 4.8, 4, 1.2], [4, 1.2, 3, 0], [3, 0, 1, 0], [1, 0, 0, 1.2], [0, 1.2, 0, 4.8], [0, 4.8, 1, 6], [0.6, 1.2, 3.4, 4.8]],
  '1': [[1, 4.8, 2.2, 6], [2.2, 6, 2.2, 0], [0.8, 0, 3.6, 0]],
  '2': [[0.2, 4.8, 1.2, 6], [1.2, 6, 3.2, 6], [3.2, 6, 4, 4.8], [4, 4.8, 3.6, 3.4], [3.6, 3.4, 0, 0], [0, 0, 4, 0]],
  '3': [[0.4, 5.4, 1.4, 6], [1.4, 6, 3.2, 6], [3.2, 6, 4, 4.6], [4, 4.6, 2.8, 3.2], [1.6, 3.2, 2.8, 3.2], [2.8, 3.2, 4, 1.6], [4, 1.6, 3, 0], [3, 0, 1, 0], [1, 0, 0, 0.8]],
  '4': [[3.2, 0, 3.2, 6], [3.2, 6, 0, 2], [0, 2, 4, 2]],
  '5': [[4, 6, 0.4, 6], [0.4, 6, 0.2, 3.4], [0.2, 3.4, 3, 3.4], [3, 3.4, 4, 2], [4, 2, 3, 0], [3, 0, 0.8, 0], [0.8, 0, 0, 0.8]],
  '6': [[3.6, 5.4, 2.6, 6], [2.6, 6, 1, 6], [1, 6, 0, 4.4], [0, 4.4, 0, 1], [0, 1, 1, 0], [1, 0, 3, 0], [3, 0, 4, 1.4], [4, 1.4, 3, 3], [3, 3, 0, 3]],
  '7': [[0, 6, 4, 6], [4, 6, 1.4, 0]],
  '8': [[1, 6, 3, 6], [3, 6, 3.8, 4.6], [3.8, 4.6, 3, 3.2], [3, 3.2, 1, 3.2], [1, 3.2, 0.2, 4.6], [0.2, 4.6, 1, 6], [1, 3.2, 0, 1.4], [0, 1.4, 1, 0], [1, 0, 3, 0], [3, 0, 4, 1.4], [4, 1.4, 3, 3.2]],
  '9': [[4, 2.8, 1, 2.8], [1, 2.8, 0, 4.4], [0, 4.4, 1, 6], [1, 6, 3, 6], [3, 6, 4, 4.4], [4, 4.4, 4, 1], [4, 1, 2.8, 0], [2.8, 0, 0.6, 0]],
  '-': [[0.6, 3, 3.4, 3]],
  '_': [[0, 0, 4, 0]],
  '+': [[2, 1, 2, 5], [0.4, 3, 3.6, 3]],
  '.': [[1.6, 0, 2.4, 0], [2.4, 0, 2.4, 0.8], [2.4, 0.8, 1.6, 0.8], [1.6, 0.8, 1.6, 0]],
  ':': [[1.6, 0.4, 2.4, 0.4], [1.6, 4.2, 2.4, 4.2]],
  ',': [[2.2, 0.8, 1.4, -0.6]],
  '!': [[2, 6, 2, 1.8], [1.8, 0, 2.2, 0.7]],
  '?': [[0.6, 4.8, 1.6, 6], [1.6, 6, 3.2, 6], [3.2, 6, 3.8, 4.6], [3.8, 4.6, 2, 3], [2, 3, 2, 1.8], [1.8, 0, 2.2, 0.7]],
  '(': [[2.8, 6, 1.4, 4.2], [1.4, 4.2, 1.4, 1.8], [1.4, 1.8, 2.8, 0]],
  ')': [[1.2, 6, 2.6, 4.2], [2.6, 4.2, 2.6, 1.8], [2.6, 1.8, 1.2, 0]],
  '/': [[0.4, 0, 3.6, 6]],
  '=': [[0.5, 4, 3.5, 4], [0.5, 2, 3.5, 2]],
  '&': [[3.8, 0, 0.4, 4.4], [0.4, 4.4, 1.4, 6], [1.4, 6, 2.8, 5], [2.8, 5, 0.4, 1.6], [0.4, 1.6, 1.6, 0], [1.6, 0, 3.8, 1.8]],
  "'": [[2, 6, 1.7, 4.2]],
  '"': [[1.2, 6, 1.2, 4.4], [2.8, 6, 2.8, 4.4]],
};

function createThickSegmentShape(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfWidth: number,
): THREE.Shape {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * halfWidth;
  const ny = ux * halfWidth;
  // Extend slightly past endpoints so stroke corners join seamlessly
  const ex = ux * halfWidth * 0.72;
  const ey = uy * halfWidth * 0.72;

  const shape = new THREE.Shape();
  shape.moveTo(x0 - ex + nx, y0 - ey + ny);
  shape.lineTo(x1 + ex + nx, y1 + ey + ny);
  shape.lineTo(x1 + ex - nx, y1 + ey - ny);
  shape.lineTo(x0 - ex - nx, y0 - ey - ny);
  shape.closePath();
  return shape;
}

/**
 * Gera geometria 3D extrudada offline para texto sem depender de arquivos de fonte externos.
 */
export function createVectorText3DGeometry(rawText: string, depth = 0.1): THREE.BufferGeometry {
  const normalized = (rawText || 'LAB')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .slice(0, 64);

  const lines = normalized.split('\n').filter((l) => l.length > 0);
  const effectiveLines = lines.length > 0 ? lines : ['LAB'];
  const glyphScale = 0.055;
  const charAdvance = 5.2 * glyphScale;
  const lineStep = 7.6 * glyphScale;
  const strokeHalfWidth = 0.48 * glyphScale;

  const shapes: THREE.Shape[] = [];

  effectiveLines.forEach((line, lineIdx) => {
    const lineWidth = Math.max(1, line.length) * charAdvance;
    const xOffset = -lineWidth / 2;
    const yOffset = ((effectiveLines.length - 1) * lineStep) / 2 - lineIdx * lineStep;

    for (let cIdx = 0; cIdx < line.length; cIdx++) {
      const ch = line[cIdx];
      if (ch === ' ') continue;
      const segs = GLYPH_SEGMENTS[ch] ?? GLYPH_SEGMENTS['-'];
      const gx = xOffset + cIdx * charAdvance;
      const gy = yOffset - 3 * glyphScale;

      for (const [ax, ay, bx, by] of segs) {
        shapes.push(
          createThickSegmentShape(
            gx + ax * glyphScale,
            gy + ay * glyphScale,
            gx + bx * glyphScale,
            gy + by * glyphScale,
            strokeHalfWidth,
          ),
        );
      }
    }
  });

  if (shapes.length === 0) {
    shapes.push(createThickSegmentShape(-0.15, 0, 0.15, 0, 0.04));
  }

  const clampedDepth = Math.max(0.02, Math.min(0.6, depth));
  const geom = new THREE.ExtrudeGeometry(shapes, {
    depth: clampedDepth,
    bevelEnabled: true,
    bevelThickness: Math.min(0.015, clampedDepth * 0.2),
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geom.center();
  geom.computeVertexNormals();
  return geom;
}

export function createShapeGeometry(kind: MotionShapeKind): THREE.BufferGeometry {
  switch (kind) {
    case 'sphere':
      return new THREE.SphereGeometry(0.24, 28, 20);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.2, 0.2, 0.48, 28);
    case 'torus':
      return new THREE.TorusGeometry(0.22, 0.075, 16, 36);
    case 'pyramid':
      return new THREE.ConeGeometry(0.25, 0.4, 4);
    case 'fillet-plane':
      return createFilletPlaneGeometry({
        width: 0.56,
        height: 0.36,
        filletRadius: 0.08,
        filletSegments: 6,
        extrude: 0.05,
      });
    case 'cube':
    default:
      return new THREE.BoxGeometry(0.38, 0.38, 0.38, 2, 2, 2);
  }
}

export function createPbrMaterial(settings: MotionMaterialSettings): THREE.MeshPhysicalMaterial {
  const isTransparent = settings.opacity < 0.99 || settings.transmission > 0.05;
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(settings.color || '#38bdf8'),
    roughness: Math.max(0.02, Math.min(1, settings.roughness)),
    metalness: Math.max(0, Math.min(1, settings.metalness)),
    opacity: Math.max(0.05, Math.min(1, settings.opacity)),
    transparent: isTransparent,
    emissive: new THREE.Color(settings.emissive || '#000000'),
    emissiveIntensity: Math.max(0, settings.emissiveIntensity),
    clearcoat: Math.max(0, Math.min(1, settings.clearcoat)),
    ior: Math.max(1, Math.min(2.5, settings.ior)),
    transmission: Math.max(0, Math.min(0.95, settings.transmission)),
  });
}

export function evaluateMotionKeyframeChannel(
  keyframes: KeyframeItem[],
  objectId: string,
  channel: KeyframeItem['channel'],
  frame: number,
): number | null {
  const list = keyframes
    .filter((k) => k.targetKind === 'object' && k.targetId === objectId && k.channel === channel)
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
      return k0.value + (k1.value - k0.value) * eased;
    }
  }
  return null;
}

export interface EvaluatedMotionTransform {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
}

export function evaluateMotionObjectTransform(
  obj: MotionObjectNode,
  keyframes: KeyframeItem[],
  frame: number,
  fps: number,
): EvaluatedMotionTransform {
  const px = evaluateMotionKeyframeChannel(keyframes, obj.id, 'posX', frame) ?? obj.position[0];
  const py = evaluateMotionKeyframeChannel(keyframes, obj.id, 'posY', frame) ?? obj.position[1];
  const pz = evaluateMotionKeyframeChannel(keyframes, obj.id, 'posZ', frame) ?? obj.position[2];

  const rx = evaluateMotionKeyframeChannel(keyframes, obj.id, 'rotX', frame) ?? obj.rotation[0];
  const ry = evaluateMotionKeyframeChannel(keyframes, obj.id, 'rotY', frame) ?? obj.rotation[1];
  const rz = evaluateMotionKeyframeChannel(keyframes, obj.id, 'rotZ', frame) ?? obj.rotation[2];

  const sx = evaluateMotionKeyframeChannel(keyframes, obj.id, 'scaleX', frame) ?? obj.scale[0];
  const sy = evaluateMotionKeyframeChannel(keyframes, obj.id, 'scaleY', frame) ?? obj.scale[1];
  const sz = evaluateMotionKeyframeChannel(keyframes, obj.id, 'scaleZ', frame) ?? obj.scale[2];

  const timeSec = frame / Math.max(1, fps);
  const eff = obj.effector;
  const floatOffsetY =
    eff.floatAmplitude !== 0 ? Math.sin(timeSec * eff.floatSpeed * Math.PI * 2) * eff.floatAmplitude : 0;
  const spinOffset = eff.spinSpeed !== 0 ? timeSec * eff.spinSpeed * 90 : 0;
  const pulseMul =
    eff.pulseAmplitude !== 0
      ? 1 + Math.sin(timeSec * eff.pulseSpeed * Math.PI * 2) * eff.pulseAmplitude
      : 1;

  if (obj.dimensionMode === '2D') {
    return {
      position: [px, py + floatOffsetY, pz],
      rotation: [0, 0, rz + spinOffset],
      scale: [Math.max(0.05, sx * pulseMul), Math.max(0.05, sy * pulseMul), 0.02],
    };
  }

  return {
    position: [px, py + floatOffsetY, pz],
    rotation: [rx, ry + spinOffset, rz],
    scale: [
      Math.max(0.02, sx * pulseMul),
      Math.max(0.02, sy * pulseMul),
      Math.max(0.02, sz * pulseMul),
    ],
  };
}

export function createMotionObjectThreeNode(
  obj: MotionObjectNode,
  options?: { selected?: boolean; allObjects?: MotionObjectNode[] },
): THREE.Group {
  const pivotGroup = new THREE.Group();
  pivotGroup.name = `motion_${obj.id}`;
  pivotGroup.visible = obj.visible;
  pivotGroup.userData.motionObjectId = obj.id;
  pivotGroup.userData.motionObjectType = obj.type;

  const anchorOffsetGroup = new THREE.Group();
  anchorOffsetGroup.name = `anchor_${obj.id}`;
  anchorOffsetGroup.position.set(-obj.anchorPoint[0], -obj.anchorPoint[1], -obj.anchorPoint[2]);
  pivotGroup.add(anchorOffsetGroup);

  if (obj.type === 'text3d' || obj.type === 'shape' || obj.type === 'spline') {
    let geom =
      obj.type === 'text3d'
        ? createVectorText3DGeometry(obj.text, obj.textDepth)
        : obj.type === 'spline'
          ? createSplineGeometry(obj.splineConfig ?? createDefaultSplineConfig())
          : createShapeGeometry(obj.shapeKind);

    // Optional Boolean CSG modifier against a target scene object
    if (obj.booleanConfig?.active && obj.booleanConfig.targetObjectId && options?.allObjects) {
      const cutterObj = options.allObjects.find((o) => o.id === obj.booleanConfig?.targetObjectId);
      if (cutterObj && cutterObj.id !== obj.id) {
        const cutterGeom =
          cutterObj.type === 'text3d'
            ? createVectorText3DGeometry(cutterObj.text, cutterObj.textDepth)
            : cutterObj.type === 'spline'
              ? createSplineGeometry(cutterObj.splineConfig ?? createDefaultSplineConfig())
              : createShapeGeometry(cutterObj.shapeKind);
        const relMatrix = new THREE.Matrix4().compose(
          new THREE.Vector3(
            cutterObj.position[0] - obj.position[0],
            cutterObj.position[1] - obj.position[1],
            cutterObj.position[2] - obj.position[2],
          ),
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(
              THREE.MathUtils.degToRad(cutterObj.rotation[0]),
              THREE.MathUtils.degToRad(cutterObj.rotation[1]),
              THREE.MathUtils.degToRad(cutterObj.rotation[2]),
            ),
          ),
          new THREE.Vector3(...cutterObj.scale),
        );
        const boolGeom = computeBooleanGeometry(geom, cutterGeom, obj.booleanConfig.operation, relMatrix);
        geom.dispose();
        cutterGeom.dispose();
        geom = boolGeom;
      }
    }

    geom.computeBoundingBox();
    geom.computeBoundingSphere();
    const mat = buildLayeredPbrMaterial(obj.material, obj.materialLayers);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = `${obj.name}_mesh`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.motionObjectId = obj.id;
    anchorOffsetGroup.add(mesh);

    if (obj.type === 'spline') {
      const guide = createSplineGuideLine(
        obj.splineConfig ?? createDefaultSplineConfig(),
        obj.colorTag || '#ec4899',
      );
      guide.name = `gizmo_spline_guide_${obj.id}`;
      guide.userData.isEditorHelper = true;
      guide.userData.motionObjectId = obj.id;
      anchorOffsetGroup.add(guide);
    }

    // Bounding-box raycast hit proxy for Text 3D (ensures clicks between letter strokes hit the text)
    if (obj.type === 'text3d' && geom.boundingBox) {
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      geom.boundingBox.getSize(size);
      geom.boundingBox.getCenter(center);
      const hitGeo = new THREE.BoxGeometry(
        Math.max(0.25, size.x + 0.08),
        Math.max(0.2, size.y + 0.08),
        Math.max(0.14, size.z + 0.08),
      );
      const hitMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const hitProxy = new THREE.Mesh(hitGeo, hitMat);
      hitProxy.position.copy(center);
      hitProxy.name = `gizmo_hitproxy_${obj.id}`;
      hitProxy.userData.isEditorHelper = true;
      hitProxy.userData.isHitProxy = true;
      hitProxy.userData.motionObjectId = obj.id;
      anchorOffsetGroup.add(hitProxy);
    }
  } else if (obj.type === 'light') {
    const color = new THREE.Color(obj.lightColor || '#fff4dc');
    if (obj.lightKind === 'spot') {
      const spot = new THREE.SpotLight(
        color,
        obj.lightIntensity,
        Math.max(2, obj.lightDistance),
        THREE.MathUtils.degToRad(Math.max(5, Math.min(85, obj.lightAngle))),
        0.35,
        1.5,
      );
      spot.name = `${obj.name}_spot`;
      anchorOffsetGroup.add(spot);
      anchorOffsetGroup.add(spot.target);
      spot.target.position.set(0, -1, 0);
    } else if (obj.lightKind === 'directional') {
      const dir = new THREE.DirectionalLight(color, obj.lightIntensity);
      dir.name = `${obj.name}_dir`;
      anchorOffsetGroup.add(dir);
      anchorOffsetGroup.add(dir.target);
      dir.target.position.set(0, -1, 0);
    } else {
      const pt = new THREE.PointLight(color, obj.lightIntensity, Math.max(2, obj.lightDistance), 1.6);
      pt.name = `${obj.name}_point`;
      anchorOffsetGroup.add(pt);
    }

    // Editor-only visible light locator (hidden automatically on export)
    const bulb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({
        color,
        wireframe: !options?.selected,
      }),
    );
    bulb.name = `gizmo_motion_light_${obj.id}`;
    bulb.userData.isEditorHelper = true;
    bulb.userData.motionObjectId = obj.id;
    anchorOffsetGroup.add(bulb);
  } else {
    // Null / Locator — editor-only crosshairs + bounding wireframe diamond
    const locator = new THREE.Group();
    locator.name = `gizmo_motion_null_${obj.id}`;
    locator.userData.isEditorHelper = true;
    locator.userData.motionObjectId = obj.id;

    const axesPoints = [
      new THREE.Vector3(-0.22, 0, 0),
      new THREE.Vector3(0.22, 0, 0),
      new THREE.Vector3(0, -0.22, 0),
      new THREE.Vector3(0, 0.22, 0),
      new THREE.Vector3(0, 0, -0.22),
      new THREE.Vector3(0, 0, 0.22),
    ];
    const lineGeom = new THREE.BufferGeometry().setFromPoints(axesPoints);
    const lineMat = new THREE.LineBasicMaterial({
      color: options?.selected ? '#00d8f6' : '#fbbf24',
    });
    const axesLines = new THREE.LineSegments(lineGeom, lineMat);
    axesLines.name = `gizmo_null_axes_${obj.id}`;
    axesLines.userData.isEditorHelper = true;
    axesLines.userData.motionObjectId = obj.id;
    locator.add(axesLines);

    const pickSphere = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({
        color: options?.selected ? '#00d8f6' : '#f59e0b',
        wireframe: true,
      }),
    );
    pickSphere.name = `gizmo_null_core_${obj.id}`;
    pickSphere.userData.isEditorHelper = true;
    pickSphere.userData.motionObjectId = obj.id;
    locator.add(pickSphere);

    anchorOffsetGroup.add(locator);
  }

  // Selection outline ring or anchor point marker (visibility toggled on selection without rebuilding)
  const anchorMarker = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 10, 10),
    new THREE.MeshBasicMaterial({ color: '#f43f5e', depthTest: false }),
  );
  anchorMarker.name = `gizmo_anchor_${obj.id}`;
  anchorMarker.visible = Boolean(options?.selected);
  anchorMarker.userData.isEditorHelper = true;
  anchorMarker.userData.motionObjectId = obj.id;
  pivotGroup.add(anchorMarker);

  return pivotGroup;
}

interface SavedVisualSnapshot {
  colorHex: number;
  roughness: number;
  metalness: number;
  opacity: number;
  transparent: boolean;
  wireframe: boolean;
  emissiveHex: number;
  emissiveIntensity: number;
  depthWrite: boolean;
}

export function applyVisualModeToObject(
  root: THREE.Object3D,
  visualMode: ViewportVisualMode,
  wireframeOverlay = false,
): void {
  root.traverse((node) => {
    if (node.userData?.isEditorHelper || node.name.startsWith('gizmo_')) return;
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    for (const mat of mats) {
      const stdMat = mat as THREE.MeshStandardMaterial;
      if (!stdMat || typeof stdMat !== 'object' || !('color' in stdMat)) continue;

      if (!stdMat.userData.__origVisual) {
        const snap: SavedVisualSnapshot = {
          colorHex: stdMat.color ? stdMat.color.getHex() : 0xffffff,
          roughness: typeof stdMat.roughness === 'number' ? stdMat.roughness : 0.6,
          metalness: typeof stdMat.metalness === 'number' ? stdMat.metalness : 0.1,
          opacity: typeof stdMat.opacity === 'number' ? stdMat.opacity : 1,
          transparent: Boolean(stdMat.transparent),
          wireframe: Boolean(stdMat.wireframe),
          emissiveHex: stdMat.emissive ? stdMat.emissive.getHex() : 0x000000,
          emissiveIntensity:
            typeof stdMat.emissiveIntensity === 'number' ? stdMat.emissiveIntensity : 0,
          depthWrite: stdMat.depthWrite !== undefined ? Boolean(stdMat.depthWrite) : true,
        };
        stdMat.userData.__origVisual = snap;
      }

      const orig = stdMat.userData.__origVisual as SavedVisualSnapshot;
      // Restore baseline first
      if (stdMat.color) stdMat.color.setHex(orig.colorHex);
      if (typeof stdMat.roughness === 'number') stdMat.roughness = orig.roughness;
      if (typeof stdMat.metalness === 'number') stdMat.metalness = orig.metalness;
      stdMat.opacity = orig.opacity;
      stdMat.transparent = orig.transparent;
      stdMat.wireframe = orig.wireframe || wireframeOverlay;
      stdMat.depthWrite = orig.depthWrite;
      if (stdMat.emissive) {
        stdMat.emissive.setHex(orig.emissiveHex);
        stdMat.emissiveIntensity = orig.emissiveIntensity;
      }

      if (visualMode === 'pbr') {
        if (typeof stdMat.roughness === 'number') stdMat.roughness = Math.max(0.08, orig.roughness * 0.72);
        if (typeof stdMat.metalness === 'number') stdMat.metalness = Math.min(1, Math.max(orig.metalness, 0.28));
      } else if (visualMode === 'clay') {
        if (stdMat.color) stdMat.color.setHex(0xd8d1c8);
        if (typeof stdMat.roughness === 'number') stdMat.roughness = 0.78;
        if (typeof stdMat.metalness === 'number') stdMat.metalness = 0.02;
        if (stdMat.emissive) stdMat.emissiveIntensity = 0;
        stdMat.wireframe = wireframeOverlay;
      } else if (visualMode === 'wire') {
        stdMat.wireframe = true;
        stdMat.opacity = 1;
        stdMat.transparent = false;
      } else if (visualMode === 'xray') {
        stdMat.transparent = true;
        stdMat.opacity = 0.34;
        stdMat.depthWrite = false;
        if (stdMat.emissive) {
          stdMat.emissive.setHex(0x00a8e8);
          stdMat.emissiveIntensity = 0.25;
        }
      }

      stdMat.needsUpdate = true;
    }
  });
}

export function buildMotionObjectAnimationTracks(
  objects: MotionObjectNode[],
  keyframes: KeyframeItem[],
  durationFrames: number,
  fps: number,
): THREE.KeyframeTrack[] {
  const safeFps = Math.max(12, Math.min(120, fps));
  const frameCount = Math.max(2, Math.min(240, Math.round(durationFrames)));
  const durationSec = frameCount / safeFps;
  const sampleCount = Math.min(frameCount, 60);
  const times: number[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    times.push((i / sampleCount) * durationSec);
  }

  const tracks: THREE.KeyframeTrack[] = [];
  const euler = new THREE.Euler(0, 0, 0, 'XYZ');
  const quat = new THREE.Quaternion();

  for (const obj of objects) {
    if (!obj.visible) continue;
    const hasKeys = keyframes.some((k) => k.targetKind === 'object' && k.targetId === obj.id);
    const hasEffector =
      obj.effector.floatAmplitude !== 0 ||
      obj.effector.spinSpeed !== 0 ||
      obj.effector.pulseAmplitude !== 0;
    if (!hasKeys && !hasEffector) continue;

    const posVals: number[] = [];
    const quatVals: number[] = [];
    const scaleVals: number[] = [];

    for (let i = 0; i <= sampleCount; i++) {
      const f = (i / sampleCount) * frameCount;
      const tr = evaluateMotionObjectTransform(obj, keyframes, f, safeFps);
      posVals.push(tr.position[0], tr.position[1], tr.position[2]);
      euler.set(
        THREE.MathUtils.degToRad(tr.rotation[0]),
        THREE.MathUtils.degToRad(tr.rotation[1]),
        THREE.MathUtils.degToRad(tr.rotation[2]),
        'XYZ',
      );
      quat.setFromEuler(euler);
      quatVals.push(quat.x, quat.y, quat.z, quat.w);
      scaleVals.push(tr.scale[0], tr.scale[1], tr.scale[2]);
    }

    const nodeName = `motion_${obj.id}`;
    tracks.push(new THREE.VectorKeyframeTrack(`${nodeName}.position`, times, posVals));
    tracks.push(new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, quatVals));
    tracks.push(new THREE.VectorKeyframeTrack(`${nodeName}.scale`, times, scaleVals));
  }

  return tracks;
}
