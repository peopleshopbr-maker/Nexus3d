import {
  C4D_MATRIX_PALETTE,
  C4D_NEON_PALETTE,
  DEFAULT_MOGRAPH_CLONER,
  type MoGraphClonerConfig,
} from '../engine/mographEngine';
import type { MographDynamicsSettings } from '../engine/wasmPhysicsBridge';
import type { StoryboardMarker, VfxSettings } from '../types/studio';
import { DEFAULT_VFX_SETTINGS } from '../vfx/MographVfxPass';
import { DEFAULT_MOGRAPH_DYNAMICS } from '../engine/wasmPhysicsBridge';

export interface MographAnimationPreset {
  id: string;
  name: string;
  category: 'Typography' | 'Sci-Fi' | 'Vortex' | 'Dynamics' | 'Spline' | 'Custom';
  description: string;
  isBuiltIn?: boolean;
  clonerPatch: Partial<MoGraphClonerConfig>;
  vfxPatch: Partial<VfxSettings>;
  dynamicsPatch: Partial<MographDynamicsSettings>;
  markers: StoryboardMarker[];
}

const STORAGE_KEY = 'labactions_custom_mograph_presets_v1';

export const BUILTIN_MOGRAPH_PRESETS: MographAnimationPreset[] = [
  {
    id: 'preset-kinetic-reveal',
    name: 'Kinetic Text / Logo Reveal',
    category: 'Typography',
    description: 'Cascata linear escalonada com Step Effector e Bloom cinematográfico.',
    isBuiltIn: true,
    clonerPatch: {
      shapeType: 'fillet-plane',
      distribution: 'linear',
      linearCount: 10,
      linearStepOffset: [0.38, 0.06, 0],
      linearStepRotation: [0, 12, 0],
      linearStepScale: [-0.03, -0.03, 0],
      stepEffector: {
        enabled: true,
        positionStep: [0, 0.35, 0],
        rotationStep: [0, 35, 0],
        scaleStep: [0.25, 0.25, 0],
      },
      waveEffector: {
        enabled: true,
        amplitude: [0, 0.1, 0],
        frequency: 2.2,
        speed: 2.0,
        axis: 'x',
      },
      randomEffector: { ...DEFAULT_MOGRAPH_CLONER.randomEffector, enabled: false },
      colorEffector: { enabled: true, mode: 'gradient', colors: ['#38bdf8', '#a855f7'] },
    },
    vfxPatch: {
      ...DEFAULT_VFX_SETTINGS,
      enabled: true,
      bloomEnabled: true,
      bloomStrength: 0.55,
      bloomThreshold: 0.78,
    },
    dynamicsPatch: { ...DEFAULT_MOGRAPH_DYNAMICS, enabled: false },
    markers: [
      { id: 'm-intro', frame: 0, label: 'Intro', color: '#38bdf8' },
      { id: 'm-buildup', frame: 20, label: 'Build-Up', color: '#a855f7' },
      { id: 'm-hero', frame: 40, label: 'Hero Reveal', color: '#34d399' },
      { id: 'm-outro', frame: 60, label: 'Outro', color: '#f59e0b' },
    ],
  },
  {
    id: 'preset-cyber-wave',
    name: 'Cyber Wave Matrix',
    category: 'Sci-Fi',
    description: 'Grade 3D com ondas senoidais sincronizadas e paleta neon emissiva.',
    isBuiltIn: true,
    clonerPatch: {
      shapeType: 'cube',
      distribution: 'grid',
      gridCount: [5, 1, 5],
      gridSpacing: [0.48, 0.45, 0.48],
      waveEffector: {
        enabled: true,
        amplitude: [0, 0.32, 0],
        frequency: 2.8,
        speed: 2.4,
        axis: 'x',
      },
      randomEffector: {
        enabled: true,
        position: [0.02, 0.04, 0.02],
        rotation: [6, 12, 6],
        scale: [0.1, 0.1, 0.1],
        seed: 77,
        animated: true,
        frequency: 1.4,
      },
      colorEffector: { enabled: true, mode: 'palette-random', colors: C4D_NEON_PALETTE },
    },
    vfxPatch: {
      ...DEFAULT_VFX_SETTINGS,
      enabled: true,
      bloomEnabled: true,
      bloomStrength: 0.72,
      chromaticAberration: 0.0022,
      vignetteStrength: 0.3,
    },
    dynamicsPatch: { ...DEFAULT_MOGRAPH_DYNAMICS, enabled: false },
    markers: [
      { id: 'm-intro', frame: 0, label: 'Intro', color: '#00d8f6' },
      { id: 'm-hero', frame: 30, label: 'Pulse Peak', color: '#f43f5e' },
    ],
  },
  {
    id: 'preset-vortex-swirl',
    name: 'Vortex Swirl & Attraction',
    category: 'Vortex',
    description: 'Órbita radial com alinhamento tangencial, turbulência e DOF cinematográfico.',
    isBuiltIn: true,
    clonerPatch: {
      shapeType: 'torus',
      distribution: 'radial',
      radialCount: 16,
      radialRadius: 1.55,
      radialPlane: 'xz',
      radialStartAngle: 0,
      radialEndAngle: 360,
      alignToPath: true,
      stepEffector: {
        enabled: true,
        positionStep: [0, 0.4, 0],
        rotationStep: [25, 90, 15],
        scaleStep: [0.15, 0.15, 0.15],
      },
      waveEffector: {
        enabled: true,
        amplitude: [0.08, 0.18, 0.08],
        frequency: 3.1,
        speed: 2.1,
        axis: 'z',
      },
      colorEffector: { enabled: true, mode: 'matrix-c4d', colors: C4D_MATRIX_PALETTE },
    },
    vfxPatch: {
      ...DEFAULT_VFX_SETTINGS,
      enabled: true,
      bloomEnabled: true,
      bloomStrength: 0.45,
      dofEnabled: true,
      dofFocus: 3.2,
      dofAperture: 0.00025,
    },
    dynamicsPatch: { ...DEFAULT_MOGRAPH_DYNAMICS, enabled: false },
    markers: [
      { id: 'm-intro', frame: 0, label: 'Spin Start', color: '#38bdf8' },
      { id: 'm-hero', frame: 45, label: 'Vortex Lock', color: '#fbbf24' },
    ],
  },
  {
    id: 'preset-rigid-drop',
    name: 'Rigid Body Drop & Stack',
    category: 'Dynamics',
    description: 'Simulação física Rust/WASM com colisão no piso, repulsão e quique elástico.',
    isBuiltIn: true,
    clonerPatch: {
      shapeType: 'sphere',
      distribution: 'grid',
      gridCount: [4, 3, 4],
      gridSpacing: [0.5, 0.52, 0.5],
      position: [0, 1.4, 0],
      waveEffector: { ...DEFAULT_MOGRAPH_CLONER.waveEffector, enabled: false },
      randomEffector: {
        enabled: true,
        position: [0.08, 0.05, 0.08],
        rotation: [15, 15, 15],
        scale: [0.08, 0.08, 0.08],
        seed: 19,
        animated: false,
        frequency: 1,
      },
      colorEffector: { enabled: true, mode: 'matrix-c4d', colors: C4D_MATRIX_PALETTE },
    },
    vfxPatch: { ...DEFAULT_VFX_SETTINGS, enabled: true, bloomEnabled: true, bloomStrength: 0.32 },
    dynamicsPatch: {
      ...DEFAULT_MOGRAPH_DYNAMICS,
      enabled: true,
      gravityY: -9.81,
      floorCollisionY: 0,
      restitution: 0.58,
      fieldEnabled: true,
      fieldRadius: 1.5,
      fieldStrength: 7.5,
    },
    markers: [
      { id: 'm-drop', frame: 0, label: 'Drop', color: '#f59e0b' },
      { id: 'm-impact', frame: 18, label: 'Floor Impact', color: '#ef4444' },
      { id: 'm-settle', frame: 50, label: 'Settle', color: '#22c55e' },
    ],
  },
  {
    id: 'preset-spline-stream',
    name: 'Spline Flow Stream',
    category: 'Spline',
    description: 'Fluxo colmeia orgânico com ondas contínuas e acabamento metálico suave.',
    isBuiltIn: true,
    clonerPatch: {
      shapeType: 'pyramid',
      distribution: 'honeycomb',
      honeycombCountX: 5,
      honeycombCountY: 5,
      honeycombRadius: 0.34,
      waveEffector: {
        enabled: true,
        amplitude: [0, 0.24, 0],
        frequency: 2.0,
        speed: 1.9,
        axis: 'z',
      },
      stepEffector: {
        enabled: true,
        positionStep: [0, 0, 0],
        rotationStep: [0, 180, 0],
        scaleStep: [0.2, 0.2, 0.2],
      },
      colorEffector: { enabled: true, mode: 'gradient', colors: ['#ec4899', '#38bdf8'] },
    },
    vfxPatch: {
      ...DEFAULT_VFX_SETTINGS,
      enabled: true,
      bloomEnabled: true,
      bloomStrength: 0.5,
      vignetteStrength: 0.25,
    },
    dynamicsPatch: { ...DEFAULT_MOGRAPH_DYNAMICS, enabled: false },
    markers: [
      { id: 'm-flow', frame: 0, label: 'Stream In', color: '#ec4899' },
      { id: 'm-out', frame: 55, label: 'Stream Out', color: '#38bdf8' },
    ],
  },
];

export function loadCustomPresets(): MographAnimationPreset[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomPreset(preset: MographAnimationPreset): MographAnimationPreset[] {
  const existing = loadCustomPresets().filter((p) => p.id !== preset.id);
  const next = [{ ...preset, isBuiltIn: false, category: 'Custom' as const }, ...existing];
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function deleteCustomPreset(id: string): MographAnimationPreset[] {
  const next = loadCustomPresets().filter((p) => p.id !== id);
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function exportPresetJson(preset: MographAnimationPreset): string {
  return JSON.stringify(preset, null, 2);
}
