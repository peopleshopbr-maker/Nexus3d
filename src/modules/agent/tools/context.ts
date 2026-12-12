import type { Scene } from '../../../store/types';
import { useProjectStore } from '../../../store/projectStore';
import { useSettingsStore } from '../../../store/settingsStore';
import { executionGateDelay } from '../executorTypes';
import type { ExecutedToolResult, AgentContextCallbacks } from '../executorTypes';

export type ProjectStoreState = ReturnType<typeof useProjectStore.getState>;
export type SettingsStoreState = ReturnType<typeof useSettingsStore.getState>;

export interface ToolContext {
  store: ProjectStoreState;
  settings: SettingsStoreState;
  targetScene: Scene;
  expectedSceneId: string;
  args: Record<string, unknown>;
  receiptId: string;
  callbacks: AgentContextCallbacks;
  availableNames: () => string[];
}

export { executionGateDelay };

export function isFiniteVec3(v: unknown): v is [number, number, number] {
  return Array.isArray(v) && v.length === 3 && v.every(n => typeof n === 'number' && Number.isFinite(n));
}

export function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

export function notFoundErr(ctx: ToolContext, name: string): ExecutedToolResult {
  const err = `Objeto '${name}' não encontrado.`;
  return {
    response: { error: err, available: ctx.availableNames() },
    summary: err,
    error: err,
  };
}

export function errorResult(err: string): ExecutedToolResult {
  return { response: { error: err }, summary: err, error: err };
}

export function receiptResult(
  ctx: ToolContext,
  changedIds: string[],
  response: Record<string, unknown>,
  summary: string
): ExecutedToolResult {
  return {
    receiptId: ctx.receiptId,
    changedIds,
    response: { receipt_id: ctx.receiptId, ok: true, ...response },
    summary,
  };
}
