import { getGraph, sceneGraphSummary, getRootNames, getChildrenNames, getDescendantsNames, getAncestorsNames, describeObject } from '../../scene-graph';
import { findObjectByNameOrId } from '../../../store/projectStore';
import { errorResult, type ToolContext } from './context';
import type { ExecutedToolResult } from '../executorTypes';

export const READ_ONLY_TOOLS = new Set([
  'get_graph',
  'scene_graph_summary',
  'roots',
  'children',
  'descendants',
  'ancestors',
  'describe_object',
  '_workspace_status',
  'inspect_view',
  'ask_user',
]);

export function handleGetGraph(ctx: ToolContext): ExecutedToolResult {
  const g = getGraph(ctx.targetScene);
  return { response: g, summary: `${g.nodes.length} nós, ${g.edges.length} ligações` };
}

export function handleSceneGraphSummary(ctx: ToolContext): ExecutedToolResult {
  const sum = sceneGraphSummary(ctx.targetScene);
  return { response: sum, summary: `${sum.total_objects} objetos em ${sum.collections.length} coleções` };
}

export function handleRoots(ctx: ToolContext): ExecutedToolResult {
  const r = getRootNames(ctx.targetScene);
  return { response: { roots: r }, summary: `${r.length} raízes` };
}

function namesResult(names: string[], label: string): ExecutedToolResult {
  return { response: { [label]: names }, summary: `${names.length} ${label}` };
}

export function handleChildren(ctx: ToolContext): ExecutedToolResult {
  const res = getChildrenNames(ctx.targetScene, String(ctx.args.name || ''));
  if (!res.ok) return errorResult(res.error!);
  return namesResult(res.children, 'children');
}

export function handleDescendants(ctx: ToolContext): ExecutedToolResult {
  const res = getDescendantsNames(ctx.targetScene, String(ctx.args.name || ''));
  if (!res.ok) return errorResult(res.error!);
  return namesResult(res.descendants, 'descendants');
}

export function handleAncestors(ctx: ToolContext): ExecutedToolResult {
  const res = getAncestorsNames(ctx.targetScene, String(ctx.args.name || ''));
  if (!res.ok) return errorResult(res.error!);
  return namesResult(res.ancestors, 'ancestors');
}

export function handleDescribeObject(ctx: ToolContext): ExecutedToolResult {
  const desc = describeObject(ctx.targetScene, String(ctx.args.name || ''));
  if ('error' in desc && typeof desc.error === 'string') {
    return errorResult(desc.error);
  }
  return { response: desc, summary: `Inspecionado ${desc.name}` };
}

export function handleWorkspaceStatus(ctx: ToolContext): ExecutedToolResult {
  const { store, settings, targetScene } = ctx;
  const selObj = store.selectedId ? targetScene.objects[store.selectedId] : null;
  const status = {
    active_space: settings.layout.activeSpace,
    scene_name: targetScene.name,
    scene_session_id: targetScene.sessionId,
    selected_object: selObj?.name ?? null,
    interaction_mode: store.interactionMode,
    render_in_progress: store.renderInProgress,
    agent_build_mode: store.agentBuildMode,
  };
  return { response: status, summary: `Aba ${status.active_space} (${status.selected_object || 'sem seleção'})` };
}

export function handleInspectView(ctx: ToolContext): ExecutedToolResult {
  const { args, store, targetScene } = ctx;
  if (typeof args.focus === 'string' && args.focus.trim()) {
    const target = findObjectByNameOrId(targetScene, args.focus);
    if (target) {
      store.selectObject(target.id);
      store.focusSelectedFn?.();
    }
  }
  const mode = args.mode === 'solid' ? 'solid' : 'material';
  const dataUrl = store.captureViewportFn?.({ mode, width: 768, height: 480 }) ?? null;
  if (!dataUrl) {
    return {
      response: { ok: true, note: 'Viewport em atualização; gráfico da cena disponível via get_graph.' },
      summary: 'Captura indisponível fora da aba Cena',
    };
  }
  const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  return {
    response: { ok: true, mode, scene_name: targetScene.name, screenshotBase64: b64 },
    summary: `Viewport capturado (${mode})`,
  };
}

export function handleAskUser(ctx: ToolContext): Promise<ExecutedToolResult> {
  const question = String(ctx.args.question || 'Confirma a operação?');
  const options = Array.isArray(ctx.args.options)
    ? ctx.args.options.map(String).slice(0, 5)
    : ['Sim, continuar', 'Cancelar'];
  return ctx.callbacks.askUser(question, options).then<ExecutedToolResult>(answer => ({
    response: { ok: true, answer },
    summary: `Resposta do usuário: ${answer}`,
  }));
}
