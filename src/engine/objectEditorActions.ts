import type {
  KeyframeItem,
  MotionLightKind,
  MotionObjectNode,
  MotionObjectType,
  MotionShapeKind,
  PbrMaterialPresetId,
  TransformMode,
} from '../types/studio';
import type { MoGraphClonerConfig } from './mographEngine';
import { createDefaultMotionObject, wouldCreateParentCycle } from './motionSceneEngine';
import {
  applyRedoSnapshot,
  applyUndoSnapshot,
  cloneMotionObjectNode,
  pushHistorySnapshot,
  type StudioHistorySnapshot,
  type UndoRedoStackState,
} from './revisionHistory';

export interface ObjectEditorState {
  motionObjects: MotionObjectNode[];
  selectedMotionObjectId: string | null;
  mographConfig: MoGraphClonerConfig;
  selectedMographInOutliner: boolean;
  selectedCameraInOutliner: boolean;
  keyframes: KeyframeItem[];
}

export type KeyboardShortcutAction =
  | { type: 'none' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'duplicate' }
  | { type: 'delete' }
  | { type: 'toggle-play'; reverse: boolean }
  | { type: 'toggle-panels' }
  | { type: 'set-tool'; tool: 'select' | TransformMode }
  | { type: 'reset-position' }
  | { type: 'reset-rotation' }
  | { type: 'reset-scale' }
  | { type: 'focus-camera' }
  | { type: 'key-active' }
  | { type: 'frame-step'; delta: number }
  | { type: 'frame-home' }
  | { type: 'frame-end' }
  | { type: 'apply-bezier' }
  | { type: 'escape' };

export interface KeyboardEventDescriptor {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  targetTag?: string;
  targetInputType?: string;
  isContentEditable?: boolean;
}

const TEXT_ENTRY_INPUT_TYPES = new Set([
  'text',
  'number',
  'search',
  'email',
  'password',
  'url',
  'tel',
]);

/**
 * Determines whether keyboard shortcuts are blocked by an active text-editing element.
 * Range sliders, checkboxes, and buttons do NOT swallow Ctrl+Z, Space, Delete, or W/E/R.
 */
export function isTextEditingTarget(ev: KeyboardEventDescriptor): boolean {
  if (ev.isContentEditable) return true;
  const tag = (ev.targetTag ?? '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const inputType = (ev.targetInputType ?? 'text').toLowerCase();
    return TEXT_ENTRY_INPUT_TYPES.has(inputType);
  }
  return false;
}

export function resolveKeyboardShortcutAction(ev: KeyboardEventDescriptor): KeyboardShortcutAction {
  const lower = (ev.key ?? '').toLowerCase();
  const hasMod = Boolean(ev.ctrlKey || ev.metaKey);

  // Allow Ctrl/Cmd+Z and Ctrl/Cmd+Y inside non-text inputs, block only inside real text inputs
  if (isTextEditingTarget(ev)) {
    if (ev.key === 'Escape') return { type: 'escape' };
    return { type: 'none' };
  }

  if (hasMod && lower === 'z') {
    return ev.shiftKey ? { type: 'redo' } : { type: 'undo' };
  }
  if (hasMod && lower === 'y' && !ev.altKey) {
    return { type: 'redo' };
  }
  if (hasMod && lower === 'd') {
    return { type: 'duplicate' };
  }

  if (ev.key === 'Delete' || ev.key === 'Backspace') {
    return { type: 'delete' };
  }
  if (ev.key === 'Tab') {
    return { type: 'toggle-panels' };
  }
  if (ev.code === 'Space' || ev.key === ' ') {
    return { type: 'toggle-play', reverse: Boolean(ev.shiftKey && hasMod) };
  }
  if (ev.key === 'Escape') {
    return { type: 'escape' };
  }
  if (ev.key === 'F9') {
    return { type: 'apply-bezier' };
  }

  // Transform reset shortcuts (Alt+G/R/S)
  if (ev.altKey && !hasMod) {
    if (lower === 'g') return { type: 'reset-position' };
    if (lower === 'r') return { type: 'reset-rotation' };
    if (lower === 's') return { type: 'reset-scale' };
  }

  if (hasMod || ev.altKey) return { type: 'none' };

  if (lower === 'v' || lower === 'q') return { type: 'set-tool', tool: 'select' };
  if (lower === 'w' || lower === 'g') return { type: 'set-tool', tool: 'translate' };
  if (lower === 'e') return { type: 'set-tool', tool: 'rotate' };
  if (lower === 'r') return { type: 'set-tool', tool: 'scale' };
  if (lower === 'f') return { type: 'focus-camera' };
  if (lower === 'k') return { type: 'key-active' };
  if (ev.key === 'ArrowRight') return { type: 'frame-step', delta: ev.shiftKey ? 10 : 1 };
  if (ev.key === 'ArrowLeft') return { type: 'frame-step', delta: ev.shiftKey ? -10 : -1 };
  if (ev.key === 'Home') return { type: 'frame-home' };
  if (ev.key === 'End') return { type: 'frame-end' };

  return { type: 'none' };
}

export function addMotionObjectInState(
  state: ObjectEditorState,
  type: MotionObjectType,
  options?: {
    shapeKind?: MotionShapeKind;
    lightKind?: MotionLightKind;
    materialPreset?: PbrMaterialPresetId;
    text?: string;
  },
): { nextState: ObjectEditorState; created: MotionObjectNode } {
  const created = createDefaultMotionObject(type, state.motionObjects.length + 1, options);
  return {
    created,
    nextState: {
      ...state,
      motionObjects: [...state.motionObjects, created],
      selectedMotionObjectId: created.id,
      selectedMographInOutliner: false,
      selectedCameraInOutliner: false,
    },
  };
}

export function updateMotionObjectInState(
  state: ObjectEditorState,
  id: string,
  patch: Partial<MotionObjectNode>,
): { nextState: ObjectEditorState; blockedCycle: boolean } {
  if (patch.parentId !== undefined && wouldCreateParentCycle(state.motionObjects, id, patch.parentId)) {
    return { nextState: state, blockedCycle: true };
  }
  const idx = state.motionObjects.findIndex((m) => m.id === id);
  if (idx < 0) return { nextState: state, blockedCycle: false };
  const target = state.motionObjects[idx];
  // Only allow unlocking when locked; block spatial/material edits while locked
  const isUnlockingOnly =
    Object.keys(patch).length === 1 && patch.locked === false;
  const isVisibilityOrNameToggle = Object.keys(patch).every(
    (k) => k === 'visible' || k === 'locked' || k === 'colorTag',
  );
  if (target.locked && !isUnlockingOnly && !isVisibilityOrNameToggle) {
    return { nextState: state, blockedCycle: false };
  }

  const nextObjects = state.motionObjects.map((m) => (m.id === id ? { ...m, ...patch } : m));
  return {
    nextState: {
      ...state,
      motionObjects: nextObjects,
    },
    blockedCycle: false,
  };
}

export function duplicateMotionObjectInState(
  state: ObjectEditorState,
  id: string,
): { nextState: ObjectEditorState; clone: MotionObjectNode | null } {
  const src = state.motionObjects.find((m) => m.id === id);
  if (!src) return { nextState: state, clone: null };
  const clonedBase = cloneMotionObjectNode(src);
  const clone: MotionObjectNode = {
    ...clonedBase,
    id: `mobj-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    name: `${src.name} (Cópia)`,
    position: [
      Math.round((src.position[0] + 0.35) * 1000) / 1000,
      src.position[1],
      src.position[2],
    ],
  };
  return {
    clone,
    nextState: {
      ...state,
      motionObjects: [...state.motionObjects, clone],
      selectedMotionObjectId: clone.id,
      selectedMographInOutliner: false,
      selectedCameraInOutliner: false,
    },
  };
}

export function deleteMotionObjectInState(
  state: ObjectEditorState,
  id: string,
): { nextState: ObjectEditorState; removed: MotionObjectNode | null } {
  const target = state.motionObjects.find((m) => m.id === id) ?? null;
  if (!target) return { nextState: state, removed: null };
  return {
    removed: target,
    nextState: {
      ...state,
      motionObjects: state.motionObjects
        .filter((m) => m.id !== id)
        .map((m) => (m.parentId === id ? { ...m, parentId: null } : m)),
      keyframes: state.keyframes.filter(
        (k) => !(k.targetKind === 'object' && k.targetId === id),
      ),
      selectedMotionObjectId:
        state.selectedMotionObjectId === id ? null : state.selectedMotionObjectId,
    },
  };
}

export function detachMographCloneInState(
  state: ObjectEditorState,
  instanceId: number,
  transform: {
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
    color: string;
    shapeKind: MotionShapeKind;
  },
  materialPreset: PbrMaterialPresetId = 'plastic',
): { nextState: ObjectEditorState; detached: MotionObjectNode | null } {
  if (state.mographConfig.locked) return { nextState: state, detached: null };
  const base = createDefaultMotionObject('shape', state.motionObjects.length + 1, {
    shapeKind: transform.shapeKind,
    materialPreset,
  });
  const detached: MotionObjectNode = {
    ...base,
    name: `Clone #${instanceId + 1}`,
    colorTag: '#a855f7',
    position: [...transform.position] as [number, number, number],
    rotation: [...transform.rotation] as [number, number, number],
    scale: [...transform.scale] as [number, number, number],
    dimensionMode: state.mographConfig.dimensionMode ?? '3D',
    material: {
      ...base.material,
      color: transform.color,
      roughness: state.mographConfig.roughness,
      metalness: state.mographConfig.metalness,
    },
  };
  return {
    detached,
    nextState: {
      ...state,
      mographConfig: {
        ...state.mographConfig,
        excludedCloneIndices: Array.from(
          new Set([...(state.mographConfig.excludedCloneIndices ?? []), instanceId]),
        ),
      },
      motionObjects: [...state.motionObjects, detached],
      selectedMotionObjectId: detached.id,
      selectedMographInOutliner: false,
      selectedCameraInOutliner: false,
    },
  };
}

/**
 * Commits a pre-captured snapshot (e.g., taken at gizmo/slider pointerDown)
 * into the undo history stack WITHOUT pushing the post-drag state.
 */
export function commitPreInteractionSnapshot(
  stack: UndoRedoStackState,
  preDragSnapshot: StudioHistorySnapshot,
  maxEntries = 40,
): UndoRedoStackState {
  return pushHistorySnapshot(stack, preDragSnapshot, maxEntries);
}

export function performObjectUndo(
  stack: UndoRedoStackState,
  currentSnapshot: StudioHistorySnapshot,
) {
  return applyUndoSnapshot(stack, currentSnapshot);
}

export function performObjectRedo(
  stack: UndoRedoStackState,
  currentSnapshot: StudioHistorySnapshot,
) {
  return applyRedoSnapshot(stack, currentSnapshot);
}
