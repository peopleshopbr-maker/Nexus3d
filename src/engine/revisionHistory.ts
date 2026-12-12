import type {
  AdjustSettings,
  AnimationLayer,
  KeyframeItem,
  MotionObjectNode,
  PoseData,
  RigSettings,
  ScenePropPiece,
  StageCameraSettings,
  TimelineStrip,
} from '../types/studio';
import type { MoGraphClonerConfig } from './mographEngine';

/**
 * Semântica de Revisão vs Revisão Confirmada (FASE 2):
 *
 * - `revision`: Contador estritamente monotônico da versão atual da cena/estado.
 *   É incrementado (+1) a cada mutação confirmada (ajuste de sliders, alteração de
 *   keyframes, strips NLA, camadas, troca de clipe/personagem, cena) E TAMBÉM a
 *   cada operação de Undo ou Redo. Ele NUNCA retrocede.
 *
 * - `committedRevision`: Revisão de referência na qual os últimos testes de
 *   deformação (Etapa 3) ou validação de exportação (Etapa 4) foram executados.
 *   Quando `revision === committedRevision` e `lastDeformationRevision === revision`,
 *   os testes da Etapa 3 estão vigentes (`passou` ou `falhou`).
 *   Qualquer alteração posterior — incluindo Undo/Redo — eleva `revision` acima de
 *   `committedRevision`, fazendo com que testes antigos fiquem `desatualizada` e
 *   exportações antigas exijam re-exportação. Undo/Redo NUNCA revalida testes ou
 *   exportações passadas.
 */
export interface RevisionTrackerState {
  revision: number;
  committedRevision: number;
  lastDeformationRevision: number | null;
  lastValidatedExportRevision: number | null;
}

export interface StudioHistorySnapshot {
  keyframes: KeyframeItem[];
  strips: TimelineStrip[];
  scenePieces: ScenePropPiece[];
  motionObjects?: MotionObjectNode[];
  mographConfig?: MoGraphClonerConfig;
  stageCamera?: StageCameraSettings;
  selectedMotionObjectId?: string | null;
  selectedMographInOutliner?: boolean;
  selectedCameraInOutliner?: boolean;
  adjustSettings?: AdjustSettings;
  rigSettings?: RigSettings;
  layers?: AnimationLayer[];
  manualPoseOverride?: PoseData | null;
  activeClipId?: string;
}

export interface UndoRedoStackState {
  past: StudioHistorySnapshot[];
  future: StudioHistorySnapshot[];
  revisionState: RevisionTrackerState;
}

export function createInitialRevisionState(initialRevision = 1): RevisionTrackerState {
  return {
    revision: initialRevision,
    committedRevision: initialRevision,
    lastDeformationRevision: null,
    lastValidatedExportRevision: null,
  };
}

/**
 * Avança `revision` de forma estritamente monotônica em qualquer edição ou Undo/Redo.
 */
export function advanceRevision(state: RevisionTrackerState): RevisionTrackerState {
  return {
    ...state,
    revision: state.revision + 1,
  };
}

/**
 * Registra que os testes de deformação (Etapa 3) foram executados para a revisão atual.
 */
export function commitRevisionForDeformationTests(
  state: RevisionTrackerState,
): RevisionTrackerState {
  return {
    ...state,
    committedRevision: state.revision,
    lastDeformationRevision: state.revision,
  };
}

/**
 * Registra que uma exportação validada (Etapa 4) foi concluída na revisão atual.
 */
export function commitRevisionForExport(
  state: RevisionTrackerState,
): RevisionTrackerState {
  return {
    ...state,
    committedRevision: state.revision,
    lastValidatedExportRevision: state.revision,
  };
}

export function cloneMotionObjectNode(m: MotionObjectNode): MotionObjectNode {
  return {
    ...m,
    position: [...m.position] as [number, number, number],
    rotation: [...m.rotation] as [number, number, number],
    scale: [...m.scale] as [number, number, number],
    anchorPoint: [...m.anchorPoint] as [number, number, number],
    material: { ...m.material },
    effector: { ...m.effector },
    materialLayers: m.materialLayers ? m.materialLayers.map((ml) => ({ ...ml })) : undefined,
    splineConfig: m.splineConfig
      ? {
          ...m.splineConfig,
          points: m.splineConfig.points.map((pt) => ({
            ...pt,
            handleIn: pt.handleIn ? ([...pt.handleIn] as [number, number, number]) : undefined,
            handleOut: pt.handleOut ? ([...pt.handleOut] as [number, number, number]) : undefined,
          })),
        }
      : undefined,
    booleanConfig: m.booleanConfig ? { ...m.booleanConfig } : undefined,
    componentMeta: m.componentMeta ? { ...m.componentMeta } : undefined,
    states: m.states
      ? m.states.map((st) => ({
          ...st,
          position: [...st.position] as [number, number, number],
          rotation: [...st.rotation] as [number, number, number],
          scale: [...st.scale] as [number, number, number],
        }))
      : undefined,
    events: m.events
      ? m.events.map((ev) => ({
          ...ev,
          spinAxis: ev.spinAxis ? ([...ev.spinAxis] as [number, number, number]) : undefined,
        }))
      : undefined,
    physics: m.physics ? { ...m.physics } : undefined,
  };
}

export function cloneHistorySnapshot(snapshot: StudioHistorySnapshot): StudioHistorySnapshot {
  return {
    keyframes: snapshot.keyframes.map((k) => ({ ...k })),
    strips: snapshot.strips.map((s) => ({ ...s })),
    scenePieces: snapshot.scenePieces.map((p) => ({
      ...p,
      position: [...p.position] as [number, number, number],
    })),
    motionObjects: snapshot.motionObjects
      ? snapshot.motionObjects.map((m) => cloneMotionObjectNode(m))
      : undefined,
    mographConfig: snapshot.mographConfig
      ? (JSON.parse(JSON.stringify(snapshot.mographConfig)) as MoGraphClonerConfig)
      : undefined,
    stageCamera: snapshot.stageCamera
      ? {
          ...snapshot.stageCamera,
          position: [...snapshot.stageCamera.position] as [number, number, number],
          target: [...snapshot.stageCamera.target] as [number, number, number],
          resolution: [...snapshot.stageCamera.resolution] as [number, number],
          guides: { ...snapshot.stageCamera.guides },
        }
      : undefined,
    selectedMotionObjectId: snapshot.selectedMotionObjectId,
    selectedMographInOutliner: snapshot.selectedMographInOutliner,
    selectedCameraInOutliner: snapshot.selectedCameraInOutliner,
    adjustSettings: snapshot.adjustSettings ? { ...snapshot.adjustSettings } : undefined,
    rigSettings: snapshot.rigSettings
      ? {
          ...snapshot.rigSettings,
          showControls: { ...snapshot.rigSettings.showControls },
          armPhysics: { ...snapshot.rigSettings.armPhysics },
        }
      : undefined,
    layers: snapshot.layers
      ? snapshot.layers.map((l) => ({ ...l, mask: l.mask ? { ...l.mask } : undefined }))
      : undefined,
    manualPoseOverride: snapshot.manualPoseOverride
      ? (JSON.parse(JSON.stringify(snapshot.manualPoseOverride)) as PoseData)
      : snapshot.manualPoseOverride,
    activeClipId: snapshot.activeClipId,
  };
}

export function pushHistorySnapshot(
  stack: UndoRedoStackState,
  currentSnapshot: StudioHistorySnapshot,
  maxEntries = 30,
): UndoRedoStackState {
  return {
    past: [...stack.past.slice(-(maxEntries - 1)), cloneHistorySnapshot(currentSnapshot)],
    future: [],
    revisionState: advanceRevision(stack.revisionState),
  };
}

export function applyUndoSnapshot(
  stack: UndoRedoStackState,
  currentSnapshot: StudioHistorySnapshot,
): {
  applied: StudioHistorySnapshot | null;
  nextStack: UndoRedoStackState;
} {
  if (stack.past.length === 0) {
    return { applied: null, nextStack: stack };
  }
  const previous = stack.past[stack.past.length - 1];
  return {
    applied: cloneHistorySnapshot(previous),
    nextStack: {
      past: stack.past.slice(0, -1),
      future: [cloneHistorySnapshot(currentSnapshot), ...stack.future],
      // Regra FASE 2: Undo avança `revision` monotonicamente e NUNCA restaura revisão antiga
      revisionState: advanceRevision(stack.revisionState),
    },
  };
}

export function applyRedoSnapshot(
  stack: UndoRedoStackState,
  currentSnapshot: StudioHistorySnapshot,
): {
  applied: StudioHistorySnapshot | null;
  nextStack: UndoRedoStackState;
} {
  if (stack.future.length === 0) {
    return { applied: null, nextStack: stack };
  }
  const next = stack.future[0];
  return {
    applied: cloneHistorySnapshot(next),
    nextStack: {
      past: [...stack.past, cloneHistorySnapshot(currentSnapshot)],
      future: stack.future.slice(1),
      // Regra FASE 2: Redo avança `revision` monotonicamente e NUNCA revalida testes antigos
      revisionState: advanceRevision(stack.revisionState),
    },
  };
}
