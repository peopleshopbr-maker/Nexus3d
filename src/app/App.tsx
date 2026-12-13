import React, { useEffect, useState, useRef, useCallback, lazy, Suspense } from 'react';
import {
  Box,
  Layers,
  Grid,
  Image as ImageIcon,
  Video,
  Compass,
  Cpu,
  FileCode,
  Sparkles,
  Sliders,
  Disc,
  HelpCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Download,
  Upload,
  FilePlus2,
  Search,
  Wand2,
  Globe,
  FileText,
  FileBox,
  PackagePlus,
  Monitor,
  Bone,
  Film,
  Clapperboard,
  Archive,
} from 'lucide-react';
import { useProjectStore, getActiveScene } from '../store/projectStore';
import { useChatStore } from '../store/chatStore';
import { useSettingsStore } from '../store/settingsStore';
import type { SpaceTab } from '../store/types';
import { resolveCatalog } from '../i18n/translations';
const PreferencesModal = lazy(() => import('../components/PreferencesModal').then(m => ({ default: m.PreferencesModal })));
import { PieMenuOverlay, type PieMenuKind } from '../components/PieMenuOverlay';
import { NexusLogo } from '../components/NexusLogo';
import { Tabs, Button, IconButton, Modal, ToastStack, ErrorBoundary } from '../components/ui';
import {
  WORKSPACE_TABS,
  WorkspacesBar,
  isTypingTarget,
  workspaceContext,
  workspaceForDigit,
} from '../components/WorkspacesBar';
import { Viewport3D } from '../modules/viewport/Viewport3D';
import { WorkspaceViewportHost } from './WorkspaceViewportHost';
import { handleBlenderKeyDown } from '../modules/viewport/blenderShortcuts';
import { OutlinerPanel } from '../modules/viewport/OutlinerPanel';
import { PropertiesPanel } from '../modules/viewport/PropertiesPanel';
import { MixieChatPanel } from '../modules/chat/MixieChatPanel';
const RulesModal = lazy(() => import('../modules/chat/RulesModal').then(m => ({ default: m.RulesModal })));
const MoodboardSpace = lazy(() => import('../modules/moodboard/MoodboardSpace').then(m => ({ default: m.MoodboardSpace })));
const UvSpace = lazy(() => import('../modules/uv-editor/UvSpace').then(m => ({ default: m.UvSpace })));
const TextureSetsSpace = lazy(() => import('../modules/paint/TextureSetsSpace').then(m => ({ default: m.TextureSetsSpace })));
const PaintSpace = lazy(() => import('../modules/paint/PaintSpace').then(m => ({ default: m.PaintSpace })));
const RiggingSpace = lazy(() => import('../modules/animation/RiggingSpace').then(m => ({ default: m.RiggingSpace })));
const DirectorSpace = lazy(() => import('../modules/director/DirectorSpace').then(m => ({ default: m.DirectorSpace })));
const AssetsSpace = lazy(() => import('../modules/assets/AssetsSpace').then(m => ({ default: m.AssetsSpace })));
const LLMSettingsModal = lazy(() => import('../modules/llm/LLMSettingsModal').then(m => ({ default: m.LLMSettingsModal })));
const GenerationModal = lazy(() => import('../modules/generation/GenerationModal').then(m => ({ default: m.GenerationModal })));
import { TimelinePanel } from '../modules/animation/TimelinePanel';
import { applyStudioTheme, type StudioTheme } from '../components/ThemePicker';
import { CommandPaletteModal, type CommandItem } from '../modules/onboarding/CommandPaletteModal';
import { TourOverlay } from '../modules/onboarding/TourOverlay';
import { publishSceneToStandaloneHtml } from '../modules/publish/publishHtml';
import {
  exportSceneToGLTF,
  exportSceneToOBJ,
  exportSceneToSTL,
  exportSceneToBlender53Python,
  exportSceneToLabActionsZip,
} from '../lib/sceneExporter';
import { parse3DModelFileBundle } from '../lib/gltfImporter';
import { unwrapGeometry, packUvIslands } from '../modules/uv-editor/uvAlgorithms';
import { buildBufferGeometryFromSpec } from '../lib/threeMeshBuilder';
const StudioWorkspace = lazy(() => import('../theatre/components/StudioWorkspace').then(m => ({ default: m.StudioWorkspace })));
const LabActionsSpace = lazy(() => import('../modules/labactions/LabActionsSpace').then(m => ({ default: m.LabActionsSpace })));
import {
  inspectBlendFile,
  type BlendAuditReport,
  importAlex3dProject,
  inspectHdrBuffer,
  setCustomHdrEnvironmentBuffer,
} from '../three/al3dExternalAdapter';

export function App() {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const selectedId = useProjectStore(s => s.selectedId);
  const hydrateFromIdb = useProjectStore(s => s.hydrateFromIdb);
  const hydrateChat = useChatStore(s => s.hydrateChat);
  const hydrateLayout = useSettingsStore(s => s.hydrateLayout);
  const checkServerHealth = useSettingsStore(s => s.checkServerHealth);
  const createScene = useProjectStore(s => s.createScene);
  const setActiveScene = useProjectStore(s => s.setActiveScene);
  const loadProjectData = useProjectStore(s => s.loadProjectData);
  const addPrimitiveObject = useProjectStore(s => s.addPrimitiveObject);
  const importModelBundleIntoScene = useProjectStore(s => s.importModelBundleIntoScene);
  const duplicateSelected = useProjectStore(s => s.duplicateSelected);
  const deleteSelected = useProjectStore(s => s.deleteSelected);
  const undo = useProjectStore(s => s.undo);
  const redo = useProjectStore(s => s.redo);
  const pushToast = useProjectStore(s => s.pushToast);
  const initJointGuides = useProjectStore(s => s.initJointGuides);
  const generateRigFromGuides = useProjectStore(s => s.generateRigFromGuides);
  const toggleWeightPaintMode = useProjectStore(s => s.toggleWeightPaintMode);
  const applyRigifyAnimationPreset = useProjectStore(s => s.applyRigifyAnimationPreset);

  const layout = useSettingsStore(s => s.layout);
  const updateLayout = useSettingsStore(s => s.updateLayout);
  const interfacePrefs = useSettingsStore(s => s.interfacePrefs);
  const setInterfacePrefs = useSettingsStore(s => s.setInterfacePrefs);
  const saveInterfacePrefsToDisk = useSettingsStore(s => s.saveInterfacePrefsToDisk);
  const toasts = useProjectStore(s => s.toasts);
  const dismissToast = useProjectStore(s => s.dismissToast);
  const llm = useSettingsStore(s => s.llm);

  const [tourOpen, setTourOpen] = useState(false);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [pieMenu, setPieMenu] = useState<{ open: boolean; kind: PieMenuKind; x: number; y: number }>({
    open: false,
    kind: 'quick',
    x: 400,
    y: 300,
  });
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [llmModalOpen, setLlmModalOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [genModalOpen, setGenModalOpen] = useState(false);
  const [renderPreviewOpen, setRenderPreviewOpen] = useState(false);
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [diagnosticsModalOpen, setDiagnosticsModalOpen] = useState(false);
  const [diagnosticsJson, setDiagnosticsJson] = useState('');
  const [blendReportModal, setBlendReportModal] = useState<BlendAuditReport | null>(null);

  const projectFileRef = useRef<HTMLInputElement>(null);
  const modelImportRef = useRef<HTMLInputElement>(null);
  const projectMenuWrapRef = useRef<HTMLDivElement>(null);
  const resizingMixieRef = useRef<{ startX: number; startW: number } | null>(null);
  const resizingViewportSplitRef = useRef<{ startX: number; startW: number } | null>(null);
  const floatDragRef = useRef<{ id: string; startX: number; startY: number; origLeft: number; origTop: number } | null>(null);
  const mousePosRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    hydrateFromIdb();
    hydrateChat();
    hydrateLayout();
    checkServerHealth();
  }, [hydrateFromIdb, hydrateChat, hydrateLayout, checkServerHealth]);

  // Hidrata o tema salvo no `<html data-theme>` logo no mount.
  useEffect(() => {
    applyStudioTheme((interfacePrefs as { theme?: string }).theme as StudioTheme | undefined);
  }, [interfacePrefs]);

  const viewportHostNode = React.useMemo(
    () => (
      <WorkspaceViewportHost
        active={layout.activeSpace}
        compact={!layout.outlinerOpen || !layout.propertiesOpen}
        visible
        mount
      />
    ),
    [layout.activeSpace, layout.outlinerOpen, layout.propertiesOpen],
  );

  /**
   * Abas em que a Viewport 3D ocupa espaço visível. Regra única em
   * WorkspacesBar.WORKSPACE_CONTEXT — aqui só derivamos o set para o slot.
   */
  const VIEWPORT_VISIBLE_SPACES: ReadonlySet<string> = new Set<SpaceTab>(['uv', 'textures']);

  // --- Atalhos de workspace: Ctrl+1 … Ctrl+9 -------------------------------
  // Guarda de input obrigatória: digitar "1" no chat do Assistente Motion ou em campo
  // numérico nunca deve trocar de aba. Ignora também Alt/Ctrl+Shift e combos
  // já usados pelo app (Ctrl+Z, Ctrl+S, Ctrl+O, Ctrl+P, Ctrl+A, Ctrl+D, Ctrl+K).
  useEffect(() => {
    const onWorkspaceKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (isTypingTarget(e.target)) return;
      if (!/^[1-9]$/.test(e.key)) return;
      const target = workspaceForDigit(Number(e.key));
      if (!target) return;
      e.preventDefault();
      updateLayout({ activeSpace: target });
    };
    window.addEventListener('keydown', onWorkspaceKey);
    return () => window.removeEventListener('keydown', onWorkspaceKey);
  }, [updateLayout]);

  useEffect(() => {
    if (!projectMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (projectMenuWrapRef.current && !projectMenuWrapRef.current.contains(e.target as Node)) {
        setProjectMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [projectMenuOpen]);

  const exportProjectJson = useCallback(() => {
    const st = useProjectStore.getState();
    const safeCopy = { ...st.project };
    const blob = new Blob([JSON.stringify(safeCopy, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${st.project.name.replace(/\s+/g, '_')}.mixar.json`;
    a.click();
    URL.revokeObjectURL(url);
    st.pushToast('success', 'Projeto salvo', `${st.project.name}.mixar.json exportado.`);
  }, []);

  const importProjectJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed && Array.isArray(parsed.scenes)) {
        loadProjectData(parsed);
        pushToast('success', 'Projeto aberto', file.name);
      }
    } catch {
      pushToast('error', 'Arquivo inválido', 'Não foi possível ler o arquivo .mixar.json.');
    }
  };

  const handleImport3DModel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const lower = file.name.toLowerCase();
    try {
      if (lower.endsWith('.blend')) {
        const report = await inspectBlendFile(await file.arrayBuffer(), file.name);
        setBlendReportModal(report);
        pushToast(
          'success',
          `Arquivo .blend auditado (${report.blenderVersion})`,
          `${report.meshes.length} malha(s), ${report.armatures.length} armature(s), ${report.actions.length} action(s).`
        );
        return;
      }

      if (lower.endsWith('.alex3d.zip') || lower.endsWith('.alex3d.json')) {
        const alex = await importAlex3dProject(file);
        if (alex.embeddedGlbFile) {
          const bundle = await parse3DModelFileBundle(alex.embeddedGlbFile);
          if (bundle.parts.length > 0) {
            const summary = importModelBundleIntoScene(bundle, alex.projectName);
            if (summary.rootSelectId) {
              setTimeout(() => {
                useProjectStore.getState().focusSelectedFn?.();
              }, 80);
            }
          }
        }
        useProjectStore.getState().mutateActiveScene(
          sc => {
            sc.render.fps = alex.fps;
            if (!sc.animation) {
              sc.animation = {
                fps: alex.fps,
                currentFrame: 1,
                startFrame: 1,
                endFrame: 120,
                keyframes: [],
                markers: [],
              };
            } else {
              sc.animation.fps = alex.fps;
            }
          },
          { label: `Importar Alex3D (${alex.projectName})` }
        );
        pushToast(
          'success',
          'Projeto .alex3d importado',
          `${alex.projectName} (${alex.fps} fps)${alex.embeddedGlbFile ? ' com GLB embutido' : ''}.`
        );
        return;
      }

      if (lower.endsWith('.hdr')) {
        const buffer = await file.arrayBuffer();
        const hdrSummary = inspectHdrBuffer(buffer);
        setCustomHdrEnvironmentBuffer(file.name, buffer);
        useProjectStore.getState().mutateActiveScene(
          sc => {
            sc.world.hdri = 'studio';
            sc.world.color = hdrSummary.hexColor;
            sc.world.strength = Math.max(0.8, sc.world.strength || 1.2);
          },
          { label: `HDRI (${file.name})` }
        );
        pushToast(
          'success',
          'Ambiente HDRI aplicado',
          `${file.name} (${hdrSummary.width}×${hdrSummary.height}) carregado na cena.`
        );
        return;
      }

      const bundle = await parse3DModelFileBundle(file);
      if (bundle.parts.length === 0) {
        pushToast('warn', 'Arquivo vazio', 'Nenhuma malha encontrada no arquivo 3D.');
        return;
      }
      const baseModelName = file.name.replace(/\.[^.]+$/, '') || 'Modelo_3D';
      const summary = importModelBundleIntoScene(bundle, baseModelName);
      if (summary.rootSelectId) {
        setTimeout(() => {
          useProjectStore.getState().focusSelectedFn?.();
        }, 80);
      }
      const animNote = summary.animFrames > 0 ? ` • ${summary.animFrames} frames` : '';
      const rigNote =
        summary.autoRiggedCount > 0
          ? ' • Rigify + Idle aplicados'
          : summary.rigCount > 0
            ? ' • Armature detectada'
            : '';
      pushToast(
        'success',
        'Modelo 3D importado',
        `${summary.meshCount} malha(s) adicionada(s) à cena${rigNote}${animNote}.`
      );
    } catch (err) {
      pushToast('error', 'Erro ao importar 3D', err instanceof Error ? err.message : String(err));
    }
  };

  const handleExport3D = useCallback(async (format: 'glb' | 'gltf' | 'obj' | 'stl' | 'blender53' | 'studiozip') => {
    const st = useProjectStore.getState();
    const activeSc = getActiveScene(st.project);
    try {
      if (format === 'glb') {
        const filename = await exportSceneToGLTF(activeSc, true);
        st.pushToast('success', 'Exportado GLB', `${filename} baixado.`);
      } else if (format === 'gltf') {
        const filename = await exportSceneToGLTF(activeSc, false);
        st.pushToast('success', 'Exportado GLTF', `${filename} baixado.`);
      } else if (format === 'obj') {
        const filename = exportSceneToOBJ(activeSc);
        st.pushToast('success', 'Exportado OBJ', `${filename} baixado.`);
      } else if (format === 'stl') {
        const filename = exportSceneToSTL(activeSc);
        st.pushToast('success', 'Exportado STL', `${filename} baixado.`);
      } else if (format === 'studiozip') {
        const filename = await exportSceneToLabActionsZip(activeSc);
        st.pushToast('success', 'Pacote Studio (.zip) exportado', `${filename} com GLB, GLTF, Blender 5.3+ e manifest.`);
      } else {
        const filename = exportSceneToBlender53Python(activeSc);
        st.pushToast('success', 'Exportado Blender 5.3+ (.py)', `${filename} com Action Slots e Principled BSDF.`);
      }
    } catch (err) {
      st.pushToast('error', `Erro ao exportar ${format.toUpperCase()}`, err instanceof Error ? err.message : String(err));
    }
  }, []);

  const triggerRenderImage = useCallback(() => {
    const st = useProjectStore.getState();
    const activeSc = getActiveScene(st.project);
    const [rw, rh] = activeSc.render.resolution;
    const url = st.captureViewportFn?.({ mode: 'material', width: rw, height: rh });
    if (!url) {
      st.pushToast('warn', 'Viewport indisponível', 'Abra o Viewport 3D para renderizar a imagem.');
      return;
    }
    st.setLastRenderDataUrl(url);
    setRenderPreviewOpen(true);
    st.pushToast('success', 'Render concluído', `${rw}×${rh} pronto para visualização/download.`);
  }, []);

  const openRenameDialog = useCallback(() => {
    const st = useProjectStore.getState();
    if (!st.selectedId) {
      st.pushToast('info', 'Renomear (F2)', 'Selecione um objeto para renomear.');
      return;
    }
    const obj = getActiveScene(st.project).objects[st.selectedId];
    if (!obj) return;
    setRenameDraft(obj.name);
    setRenameModalOpen(true);
  }, []);

  const exportDiagnostics = useCallback(() => {
    const st = useProjectStore.getState();
    const diag = {
      app: 'Motion Studio • 3D & Animation Pipeline',
      timestamp: new Date().toISOString(),
      activeSpace: useSettingsStore.getState().layout.activeSpace,
      sceneSummary: {
        name: scene.name,
        objectsCount: Object.keys(scene.objects).length,
        materialsCount: Object.keys(scene.materials).length,
        activeSelection: st.selectedId,
      },
      client: {
        userAgent: navigator.userAgent,
        screen: `${window.innerWidth}x${window.innerHeight}`,
      },
    };
    setDiagnosticsJson(JSON.stringify(diag, null, 2));
    setDiagnosticsModalOpen(true);
  }, [scene]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      mousePosRef.current = { x: e.clientX, y: e.clientY };
      if (resizingMixieRef.current) {
        const dx = e.clientX - resizingMixieRef.current.startX;
        // Acoplado: largura da lateral. Flutuante: largura da janela.
        if (useSettingsStore.getState().layout.mixieFloating) {
          const nextW = Math.min(540, Math.max(280, resizingMixieRef.current.startW + dx));
          updateLayout({ mixieWidth: nextW });
        } else {
          const nextW = Math.min(420, Math.max(220, resizingMixieRef.current.startW + dx));
          updateLayout({ mixieDockWidth: nextW });
        }
      }
      if (resizingViewportSplitRef.current) {
        const dx = resizingViewportSplitRef.current.startX - e.clientX;
        const nextW = Math.min(760, Math.max(300, resizingViewportSplitRef.current.startW + dx));
        updateLayout({ viewportSplitWidth: nextW });
      }
      if (floatDragRef.current) {
        const dx = e.clientX - floatDragRef.current.startX;
        const dy = e.clientY - floatDragRef.current.startY;
        const nextL = Math.max(10, Math.min(window.innerWidth - 300, floatDragRef.current.origLeft + dx));
        const nextT = Math.max(60, Math.min(window.innerHeight - 300, floatDragRef.current.origTop + dy));
        updateLayout({ mixiePos: { x: nextL, y: nextT } });
      }
    };
    const onMouseUp = () => {
      resizingMixieRef.current = null;
      resizingViewportSplitRef.current = null;
      floatDragRef.current = null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      const isTextInput =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean((document.activeElement as HTMLElement | null)?.isContentEditable);

      const st = useProjectStore.getState();
      const lyt = useSettingsStore.getState().layout;
      const sc = getActiveScene(st.project);

      // Atalhos habilitados na viewport de LabActions

      handleBlenderKeyDown(
        {
          key: e.key,
          code: e.code,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
          isTextInput,
          preventDefault: () => e.preventDefault(),
        },
        {
          activeSpace: lyt.activeSpace,
          interactionMode: st.interactionMode,
          selectedId: st.selectedId,
          selectedIds: st.selectedIds,
          selectedBoneId: st.selectedBoneId,
          timelineFrame: st.timelineFrame,
          startFrame: sc.animation?.startFrame ?? 1,
          endFrame: sc.animation?.endFrame ?? 120,
          isPlayingTimeline: st.isPlayingTimeline,

          toggleCmdPalette: () => setCmdOpen(o => !o),
          openPrefs: () => setPrefsOpen(true),
          openRenameModal: openRenameDialog,
          renderImage: triggerRenderImage,
          showLastRender: () => {
            if (st.lastRenderDataUrl) {
              setRenderPreviewOpen(true);
            } else {
              triggerRenderImage();
            }
          },
          openCameraRenderSpace: () => updateLayout({ activeSpace: 'camera' }),
          openPie: kind =>
            setPieMenu({
              open: true,
              kind,
              x: mousePosRef.current.x,
              y: mousePosRef.current.y,
            }),
          closePie: () => setPieMenu(prev => ({ ...prev, open: false })),
          isPieOpen: pieMenu.open,

          saveProject: exportProjectJson,
          openProjectDialog: () => projectFileRef.current?.click(),
          requestNewProject: () => setConfirmNewOpen(true),
          undo: st.undo,
          redo: st.redo,

          toggleOutliner: () => updateLayout({ outlinerOpen: !lyt.outlinerOpen }),
          toggleToolbar: st.toggleToolbarVisible,
          setInteractionMode: st.setInteractionMode,
          setEditElementMode: st.setEditElementMode,

          selectAllObjects: st.selectAllObjects,
          deselectAll: () => st.selectObject(null),
          invertSelection: st.invertSelection,
          selectSimilarObjects: st.selectSimilarObjects,
          startSelectMode: mode => st.startSelectModeFn?.(mode),

          startModalTransform: tool => {
            if (st.startModalTransformFn) {
              st.startModalTransformFn(tool);
            } else {
              st.setActiveTool(tool);
            }
          },
          openAddMenu: () => {
            if (st.openAddMenuFn) {
              st.openAddMenuFn();
            } else {
              setCmdOpen(true);
            }
          },
          duplicateSelected: st.duplicateSelected,
          duplicateLinked: st.duplicateLinked,
          deleteSelected: st.deleteSelected,
          joinSelectedMeshes: st.joinSelectedMeshes,
          applyObjectTransform: id => st.applyObjectTransform(id),
          resetTransform: kind => {
            if (st.selectedId) st.resetObjectTransform(st.selectedId, kind);
          },
          mirrorSelectedAxis: axis => st.mirrorSelectedAxis(axis),
          setParent: () => {
            if (st.selectedId && st.selectedIds.length >= 2) {
              let count = 0;
              st.selectedIds.forEach(cid => {
                if (cid !== st.selectedId && st.setParentById(cid, st.selectedId)) count++;
              });
              if (count > 0) st.pushToast('success', 'Parent definido (Ctrl+P)', `${count} objeto(s) vinculados.`);
            } else {
              st.pushToast('info', 'Definir Parent (Ctrl+P)', 'Selecione 2+ objetos (Shift+clique) para vincular.');
            }
          },
          clearParent: () => {
            if (st.selectedId && st.setParentById(st.selectedId, null)) {
              st.pushToast('info', 'Parent removido (Alt+P)');
            }
          },
          cycleCollection: () => {
            const col = st.cycleSelectedCollection();
            if (col) st.pushToast('info', 'Movido para coleção', col);
          },
          hideSelected: st.hideSelected,
          unhideAllObjects: st.unhideAllObjects,
          hideUnselected: st.hideUnselected,
          addModifier: (id, mod) => st.addModifierByObjectId(id, mod),
          toggleProportionalEdit: st.toggleProportionalEdit,
          cycleProportionalFalloff: st.cycleProportionalFalloff,

          resetCursorAndFrameAll: () => {
            st.setCursor3D([0, 0, 0]);
            st.focusAllFn?.();
          },
          focusSelected: () => st.focusSelectedFn?.(),
          focusAll: () => st.focusAllFn?.(),
          setCameraPreset: preset => st.setCameraPresetFn?.(preset),
          activateCameraView: () => st.activateCameraViewFn?.(),
          invertView: () => st.invertViewFn?.(),
          toggleOrtho: () => st.toggleOrthoFn?.(),
          stepOrbit: (dT, dP) => st.stepOrbitFn?.(dT, dP),
          stepZoom: f => st.stepZoomFn?.(f),
          toggleIsolateSelected: st.toggleIsolateSelected,
          toggleWalkMode: () => st.toggleWalkModeFn?.(),
          toggleWireframeShading: () => st.setShadingMode(st.shadingMode === 'WIREFRAME' ? 'SOLID' : 'WIREFRAME'),
          toggleXrayMode: st.toggleXrayMode,
          toggleTimelinePlay: () => st.setTimelinePlaying(!st.isPlayingTimeline),
          setAnimationFrame: frame => st.setAnimationFrame(frame),
          insertKeyframe: () => {
            if (st.selectedId) {
              st.insertKeyframe({
                targetId: st.selectedId,
                boneId: st.selectedBoneId || undefined,
                frame: st.timelineFrame,
              });
              st.pushToast('info', 'Keyframe inserido');
            }
          },
          deleteKeyframeAtFrame: () => {
            if (st.selectedId) {
              st.deleteKeyframeAtFrame(st.selectedId, st.timelineFrame, st.selectedBoneId || undefined);
              st.pushToast('info', 'Keyframe removido');
            }
          },
        }
      );
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [updateLayout, openRenameDialog, triggerRenderImage, exportProjectJson, pieMenu.open]);

  const spaceTabs = WORKSPACE_TABS;
  /**
   * Contexto do workspace ativo — fonte única para Viewport, painéis e
   * timeline. (Ver WORKSPACE_CONTEXT em WorkspacesBar.)
   */
  const activeContext = workspaceContext(layout.activeSpace);
  /**
   * Timeline inferior: aberta por regra do workspace (Animação/LabActions) ou
   * porque o usuário fixou. Fixar/desafixar é feito pelo botão do status bar.
   */
  const timelineVisible = layout.timelinePinned || activeContext.wantsTimeline;
  /**
   * Timeline `UnifiedTimeline` do shell. Mostrada apenas onde a aba não traz a
   * sua própria timeline/viewport: Animação e LabActions têm as suas, portanto
   * o shell só a exibe quando o usuário a fixa manualmente na aba Cena.
   */
  const showShellTimeline =
    layout.timelinePinned &&
    (layout.activeSpace === 'cena' || layout.activeSpace === 'uv' || layout.activeSpace === 'textures');

  const activeHeaderTab = spaceTabs.some(t => t.id === layout.activeSpace) ? layout.activeSpace : 'cena';
  const activeTabLabel = spaceTabs.find(t => t.id === activeHeaderTab)?.label ?? 'Cena';
  const selectedObj = selectedId ? scene.objects[selectedId] : undefined;
  const interactionMode = useProjectStore(s => s.interactionMode);
  const activeJobsCount = 0;

  const contextCommands: CommandItem[] = [];
  if (layout.activeSpace === 'moodboard' || layout.activeSpace === 'assets') {
    contextCommands.push(
      { id: 'ctx_import3d', label: 'Importar Modelo 3D (.glb, .gltf, .fbx, .obj)', action: () => modelImportRef.current?.click() },
      { id: 'ctx_gen3d', label: 'Gerar Conceito / Modelo 3D com IA', action: () => setGenModalOpen(true) },
      { id: 'ctx_switch_assets', label: 'Abrir Biblioteca de Assets 3D', action: () => updateLayout({ activeSpace: 'assets' }) },
      { id: 'ctx_switch_mood', label: 'Abrir Referências do Moodboard', action: () => updateLayout({ activeSpace: 'moodboard' }) }
    );
  } else if (layout.activeSpace === 'uv') {
    contextCommands.push({
      id: 'ctx_uv_unwrap',
      label: 'Executar Smart UV Unwrap + Pack na Seleção',
      action: () => {
        const st = useProjectStore.getState();
        const activeSc = getActiveScene(st.project);
        const obj = st.selectedId ? activeSc.objects[st.selectedId] : undefined;
        if (!obj || obj.type !== 'MESH') {
          pushToast('warn', 'Selecione uma malha', 'Selecione um objeto MESH no Viewport 3D.');
          return;
        }
        const geo = buildBufferGeometryFromSpec(obj);
        const posAttr = geo.getAttribute('position');
        const idxAttr = geo.getIndex();
        const pos = posAttr ? Array.from(posAttr.array as Float32Array) : [];
        const idx = idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : undefined;
        geo.dispose();
        const unwrapped = unwrapGeometry(pos, idx, 'angle');
        const packed = packUvIslands(pos, unwrapped, idx, 0.02, true);
        useProjectStore.getState().mutateActiveScene(
          sc => {
            const target = sc.objects[obj.id];
            if (!target) return false;
            target.geometry = {
              ...(target.geometry || { kind: 'custom' }),
              kind: target.geometry?.kind || 'custom',
              customPositions: target.geometry?.customPositions || pos,
              indices: target.geometry?.indices || idx,
              uvs: packed,
            };
            target.uvSets = target.uvSets?.length ? target.uvSets : ['UVMap'];
            target.activeUvSet = target.uvSets[0];
          },
          { label: `Smart UV (${obj.name})` }
        );
        pushToast('success', 'Smart UV aplicado', `UVs de ${obj.name} geradas e empacotadas.`);
      },
    });
  } else if (layout.activeSpace === 'textures' || layout.activeSpace === 'pintura') {
    contextCommands.push(
      { id: 'ctx_go_paint', label: 'Ir para Pintura PBR (Texture Paint)', action: () => updateLayout({ activeSpace: 'pintura' }) },
      { id: 'ctx_go_textures', label: 'Ir para Conjuntos de Textura (BSDF)', action: () => updateLayout({ activeSpace: 'textures' }) }
    );
  } else if (layout.activeSpace === 'rigging') {
    contextCommands.push(
      {
        id: 'ctx_rig_guides',
        label: 'Rigging: Inicializar Guias de Auto-Rig (Mirror X)',
        action: () => {
          if (selectedId) {
            initJointGuides(selectedId);
            pushToast('info', 'Guias de Auto-Rig criadas');
          }
        },
      },
      {
        id: 'ctx_rig_generate',
        label: 'Rigging: Gerar Esqueleto das Guias',
        action: () => {
          if (selectedId && generateRigFromGuides(selectedId)) {
            pushToast('success', 'Esqueleto gerado a partir das guias');
          }
        },
      },
      {
        id: 'ctx_rig_weight',
        label: 'Rigging: Alternar Weight Paint (Mapa de Calor)',
        action: toggleWeightPaintMode,
      }
    );
  } else if (layout.activeSpace === 'camera') {
    contextCommands.push({
      id: 'ctx_rigify_walk',
      label: 'Rigify: Aplicar Caminhada (Walk) no Personagem',
      action: () => {
        if (selectedId && applyRigifyAnimationPreset(selectedId, 'walk')) {
          pushToast('success', 'Animação Walk aplicada');
        }
      },
    });
  }

  const commands: CommandItem[] = [
    ...contextCommands,
    { id: 'open_labactions', label: 'Abrir LabActions Studio (Motion & NLA)', action: () => updateLayout({ activeSpace: 'labactions' }) },
    { id: 'import_3d', label: 'Importar 3D / .blend / .alex3d / .hdr', action: () => modelImportRef.current?.click() },
    { id: 'export_studio_zip', label: 'Exportar Pacote Studio (.zip)', action: () => void handleExport3D('studiozip') },
    { id: 'export_glb', label: 'Exportar Cena 3D (.glb)', action: () => void handleExport3D('glb') },
    { id: 'export_gltf', label: 'Exportar Cena 3D (.gltf)', action: () => void handleExport3D('gltf') },
    { id: 'export_obj', label: 'Exportar Cena 3D (.obj)', action: () => void handleExport3D('obj') },
    { id: 'export_stl', label: 'Exportar Cena 3D (.stl)', action: () => void handleExport3D('stl') },
    { id: 'export_blender53', label: 'Exportar Script de Cena (.py)', action: () => void handleExport3D('blender53') },
    { id: 'add_cube', label: 'Adicionar Cubo', shortcut: 'Shift+A', action: () => addPrimitiveObject('cube') },
    { id: 'add_sphere', label: 'Adicionar Esfera', action: () => addPrimitiveObject('sphere') },
    { id: 'rename_obj', label: 'Renomear Objeto Ativo', shortcut: 'F2', action: openRenameDialog },
    { id: 'publish_web', label: 'Publicar Cena Web (HTML Standalone)', action: () => publishSceneToStandaloneHtml(scene) },
    { id: 'apply_tx', label: 'Aplicar Escala e Rotação na Malha', shortcut: 'Ctrl+A', action: () => { const s = useProjectStore.getState(); if (s.selectedId) s.applyObjectTransform(s.selectedId); } },
    { id: 'reset_rot', label: 'Resetar Rotação do Objeto', shortcut: 'Alt+R', action: () => { const s = useProjectStore.getState(); if (s.selectedId) s.resetObjectTransform(s.selectedId, 'rot'); } },
    { id: 'reset_scale', label: 'Resetar Escala do Objeto', shortcut: 'Alt+S', action: () => { const s = useProjectStore.getState(); if (s.selectedId) s.resetObjectTransform(s.selectedId, 'scale'); } },
    { id: 'dup', label: 'Duplicar Objeto Selecionado', shortcut: 'Shift+D', action: duplicateSelected },
    { id: 'del', label: 'Apagar Seleção', shortcut: 'X', action: deleteSelected },
    { id: 'undo', label: 'Desfazer', shortcut: 'Ctrl+Z', action: undo },
    { id: 'redo', label: 'Refazer', shortcut: 'Ctrl+Shift+Z', action: redo },
    { id: 'prefs', label: 'Preferências Globais do Motion Studio', shortcut: 'Ctrl+,', action: () => setPrefsOpen(true) },
    { id: 'llm', label: 'Provedores de IA & Modelos (BYOK)', action: () => setLlmModalOpen(true) },
    { id: 'rules', label: 'Editar Regras do Assistente Motion', action: () => setRulesOpen(true) },
    { id: 'diag', label: 'Exportar Log de Diagnóstico', action: exportDiagnostics },
    { id: 'tour', label: 'Iniciar Tour Guiado', action: () => setTourOpen(true) },
  ];

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#0C0F14] text-[#E7ECF3] font-sans select-none">
      {/* Top Header Contract */}
      <header className="h-12 px-4 bg-[#10151E] border-b border-[#263140] flex items-center justify-between gap-4 shrink-0 z-20">
        <div className="flex items-center gap-3 shrink-0" ref={projectMenuWrapRef}>
          <button
            type="button"
            onClick={() => setProjectMenuOpen(o => !o)}
            className="flex items-center gap-2.5 font-bold tracking-tight text-[#E7ECF3] hover:text-[#4EC9D3] transition-colors cursor-pointer"
          >
            <span className="w-7 h-7 rounded-[8px] bg-[#1C2D45] flex items-center justify-center shrink-0">
              <NexusLogo className="w-4 h-4 text-[#4EC9D3]" />
            </span>
            <span className="flex flex-col items-start leading-none">
              <span className="text-[13px] font-bold">Motion Studio</span>
              <span className="text-[8px] font-medium text-[#8793A4]">3D & Motion Pipeline</span>
            </span>
          </button>
          <span className="h-6 w-px bg-[#263140]" aria-hidden="true" />
          <div className="relative">
            <Button size="xs" variant="secondary" data-testid="project-menu" onClick={() => setProjectMenuOpen(o => !o)}>
              <span>{project.name}</span>
            </Button>
            {projectMenuOpen && (
              <div className="absolute left-0 top-9 w-64 mixar-glass rounded-[10px] p-2.5 z-50 space-y-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmNewOpen(true);
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer text-[#F2F2F2]"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-[#4169E1]" /> Novo Projeto
                </button>
                <button
                  type="button"
                  onClick={() => {
                    projectFileRef.current?.click();
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Upload className="w-3.5 h-3.5 text-[#BDBDBD]" /> Abrir .mixar.json
                  </span>
                  <span className="text-[10px] font-mono text-[#8A8A8A]">Ctrl+O</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportProjectJson();
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-[#BDBDBD]" /> Salvar .mixar.json
                  </span>
                  <span className="text-[10px] font-mono text-[#8A8A8A]">Ctrl+S</span>
                </button>

                <div className="border-t border-[#414141]/45 my-1" />

                <button
                  type="button"
                  onClick={() => {
                    modelImportRef.current?.click();
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <PackagePlus className="w-3.5 h-3.5 text-[#4EC9D3]" /> Importar 3D / .blend / .alex3d / .hdr
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleExport3D('studiozip');
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Archive className="w-3.5 h-3.5 text-[#4EC9D3]" /> Exportar Pacote Studio (.zip)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleExport3D('glb');
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <FileBox className="w-3.5 h-3.5 text-[#4169E1]" /> Exportar GLB (.glb)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleExport3D('gltf');
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-[#BDBDBD]" /> Exportar GLTF (.gltf)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleExport3D('obj');
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-[#BDBDBD]" /> Exportar OBJ (.obj)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleExport3D('stl');
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-[#BDBDBD]" /> Exportar STL (.stl)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleExport3D('blender53');
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <FileCode className="w-3.5 h-3.5 text-[#4169E1]" /> Exportar Script 3D (.py)
                  </span>
                </button>

                <div className="border-t border-[#414141]/45 my-1" />

                <button
                  type="button"
                  onClick={() => {
                    updateLayout({ activeSpace: 'labactions' });
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5 text-[#4EC9D3]" /> Abrir LabActions Studio
                </button>
                <button
                  type="button"
                  onClick={() => {
                    publishSceneToStandaloneHtml(scene);
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-[#4169E1]" /> Publicar Web (.html)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportDiagnostics();
                    setProjectMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] hover:bg-[#4169E1]/20 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#8A8A8A]" /> Exportar Diagnóstico
                </button>
              </div>
            )}
          </div>

          <input
            ref={projectFileRef}
            type="file"
            accept=".json,.mixar.json"
            onChange={importProjectJson}
            className="hidden"
          />
          <input
            ref={modelImportRef}
            type="file"
            accept=".glb,.gltf,.fbx,.obj,.blend,.hdr,.alex3d.zip,.alex3d.json"
            onChange={handleImport3DModel}
            className="hidden"
          />
        </div>

        <WorkspacesBar
          active={layout.activeSpace}
          onSelect={sp => updateLayout({ activeSpace: sp })}
          className="max-w-[58vw]"
        />

        {/*
         * Ações à direita: UM primário (Exportar Cena), o resto discreto.
         * O seletor/badge de modelo de IA foi REMOVIDO da Topbar: status e
         * escolha do modelo vivem só no cabeçalho do Assistente Motion.
         */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => { void handleExport3D('blender53'); }}
            title="Exportar pacote completo da cena (.py / .zip)"
            className="h-8 px-3 rounded-[8px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Exportar Cena</span>
          </button>

          <button
            type="button"
            onClick={() => setGenModalOpen(true)}
            title="Geração 3D, Retopologia e Fila de Jobs"
            className="h-8 px-2.5 rounded-[8px] bg-zinc-800/80 border border-zinc-700 hover:bg-zinc-700 text-zinc-100 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Gerar 3D</span>
            {activeJobsCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0 rounded-full bg-black/30 text-white font-mono text-[9px]">
                {activeJobsCount}
              </span>
            )}
          </button>

          <IconButton onClick={() => setCmdOpen(true)} label="Buscar comandos (Ctrl+K / F3)">
            <Search className="w-3.5 h-3.5" />
          </IconButton>


          <IconButton onClick={() => setPrefsOpen(true)} label="Preferências (Ctrl+,)">
            <Disc className="w-3.5 h-3.5" />
          </IconButton>

          <IconButton onClick={() => setTourOpen(true)} label="Tour Guiado">
            <HelpCircle className="w-3.5 h-3.5 text-[#E0A93B]" />
          </IconButton>
        </div>
      </header>

      {/*
       * Corpo do workspace — REGRA CRÍTICA (Zero Unmount).
       *
       * A Viewport é SEMPRE o mesmo filho do MESMO contêiner flex, com a
       * `key="viewport"` estável. Os demais painéis também são keyed, então o
       * React reconcilia por chave e reutiliza a instância de
       * `WorkspaceViewportHost` ao trocar de workspace — o <canvas>, o
       * WebGLRenderer, a THREE.Scene e a câmera nunca são recriados.
       *
       * A aba ativa só muda: largura/flex do slot, `display` dos painéis e a
       * visibilidade do próprio slot (workspaces 100% 2D o escondem, mas o
       * componente continua montado).
       */}
      {/*
       * Com a timeline visível, o corpo vira coluna: abas/editor + viewport
       * ocupam a faixa superior e a timeline ocupa a inferior. Sem a timeline,
       * o layout permanece em linha (colunas laterais).
       */}
      <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden relative">
        {/* --- Slot esquerdo / editor do workspace --------------------------- */}
        <div
          className="flex min-w-0 min-h-0 flex-col"
          style={{
            flex:
              layout.activeSpace === 'cena'
                ? (layout.outlinerOpen ? '0 0 auto' : '0 0 0px')
                : '1 1 0%',
            display:
              layout.activeSpace === 'moodboard' ||
              layout.activeSpace === 'assets' ||
              layout.activeSpace === 'pintura' ||
              layout.activeSpace === 'rigging' ||
              layout.activeSpace === 'camera' ||
              layout.activeSpace === 'theatre' ||
              layout.activeSpace === 'labactions' ||
              (layout.activeSpace === 'cena' && layout.outlinerOpen) ||
              layout.activeSpace === 'uv' ||
              layout.activeSpace === 'textures'
                ? 'flex'
                : 'none',
          }}
        >
          {layout.activeSpace === 'moodboard' && (
            <ErrorBoundary name="Moodboard Infinito">
              <MoodboardSpace />
            </ErrorBoundary>
          )}
          {false && (
            <ErrorBoundary name="Biblioteca de Assets">
              <AssetsSpace />
            </ErrorBoundary>
          )}
          {false && (
            <div
              className="shrink-0 bg-[#18181B] border-r border-[#27272A] flex flex-col min-h-0 h-full"
              style={{ width: layout.outlinerWidth }}
            >
              <OutlinerPanel />
            </div>
          )}
          {layout.activeSpace === 'uv' && (
            <div className="flex-1 flex min-w-0 min-h-0">
              <ErrorBoundary name="Editor UV 2D">
                <UvSpace />
              </ErrorBoundary>
            </div>
          )}
          {layout.activeSpace === 'textures' && (
            <div className="flex-1 flex min-w-0 min-h-0">
              <ErrorBoundary name="Conjuntos de Textura PBR">
                <TextureSetsSpace />
              </ErrorBoundary>
            </div>
          )}
          {layout.activeSpace === 'pintura' && (
            <ErrorBoundary name="Pintura Texture Paint">
              <PaintSpace />
            </ErrorBoundary>
          )}
          {false && (
            <ErrorBoundary name="Módulo de Rigging">
              <RiggingSpace />
            </ErrorBoundary>
          )}
          {layout.activeSpace === 'camera' && (
            <ErrorBoundary name="Câmera & Composição">
              <DirectorSpace />
            </ErrorBoundary>
          )}
          {(layout.activeSpace === 'theatre' || layout.activeSpace === 'cena' || layout.activeSpace === 'rigging' || layout.activeSpace === 'assets') && (
            <ErrorBoundary name="Motion Studio">
              <StudioWorkspace activeMode={layout.activeSpace} />
            </ErrorBoundary>
          )}
          {layout.activeSpace === 'labactions' && (
            <ErrorBoundary name="LabActions Studio">
              <LabActionsSpace />
            </ErrorBoundary>
          )}
        </div>

        {/* --- Slot da Viewport: SEMPRE montado, key estável ------------------ */}
        <div
          className="flex flex-col min-w-0 min-h-0"
          style={{
            // Cena: ocupa todo o resto. UV/Texturas: split fixo à direita.
            // Demais: permanece montado, porém invisível (contexto GPU vivo).
            flex:
              layout.activeSpace === 'uv' || layout.activeSpace === 'textures'
                ? `0 0 ${layout.viewportSplitWidth}px`
                : '1 1 0%',
            display: VIEWPORT_VISIBLE_SPACES.has(layout.activeSpace) ? 'flex' : 'none',
          }}
          aria-hidden={!VIEWPORT_VISIBLE_SPACES.has(layout.activeSpace)}
        >
          {viewportHostNode}
        </div>

        {/*
         * --- Timeline inferior `UnifiedTimeline` -----------------------------
         * Montada quando `timelinePinned` ou no workspace que a pede, exceto nas
         * abas que já trazem a própria timeline (Animação: `SequenceTimeline`) ou
         * a própria viewport (LabActions/Cena em shell completo). Isso evita
         * duplicar timelines e canvases.
         */}
        {showShellTimeline && <TimelinePanel sourceMode="strips" />}

        {/* --- Slot direito: Inspetor de Propriedades (Cena) ----------------- */}
        <div
          className="shrink-0 bg-[#18181B] border-l border-[#27272A] flex-col min-h-0"
          style={{
            width: layout.propertiesWidth,
            display:
              layout.activeSpace === 'cena' && layout.propertiesOpen ? 'flex' : 'none',
          }}
        >
          {layout.activeSpace === 'cena' && layout.propertiesOpen && <PropertiesPanel />}
        </div>

        {/*
         * Assistente Motion — ACOPLADO por padrão na coluna esquerda, abaixo do
         * Outliner (50/50), com divisor redimensionável. Em Flutuante vira
         * janela arrastável (`position:absolute`). A Viewport principal
         * continua recebendo 100% da área central quando acoplado.
         */}
        {layout.activeSpace === 'cena' && layout.mixieOpen && !layout.mixieFloating && layout.outlinerOpen && (
          <aside
            className="shrink-0 bg-[#18181B] border-r border-[#27272A] flex flex-col min-h-0"
            style={{ width: layout.mixieDockWidth, minWidth: 220, maxWidth: 420 }}
          >
            <MixieChatPanel
              onOpenRules={() => setRulesOpen(true)}
              onOpenLlmSettings={() => setLlmModalOpen(true)}
              draggable={false}
            />
            <div
              role="separator"
              aria-orientation="vertical"
              title="Arrastar para redimensionar o Assistente Motion"
              onPointerDown={e => {
                resizingMixieRef.current = { startX: e.clientX, startW: layout.mixieDockWidth };
              }}
              className="absolute top-0 bottom-0 w-1 cursor-col-resize hover:bg-[#2563EB]/60"
              style={{ right: -2 }}
            />
          </aside>
        )}

        {layout.mixieOpen && layout.mixieFloating && (
          <div
            className="absolute z-30 shadow-2xl rounded-[12px] overflow-hidden flex flex-col border border-[#27272A] bg-[#18181B]"
            style={{
              left: layout.mixiePos.x,
              top: layout.mixiePos.y,
              width: layout.mixieWidth,
              height: layout.mixieHeight,
            }}
          >
            <MixieChatPanel
              onOpenRules={() => setRulesOpen(true)}
              onOpenLlmSettings={() => setLlmModalOpen(true)}
              draggable
              onPointerDown={e => {
                floatDragRef.current = {
                  id: 'mixie',
                  startX: e.clientX,
                  startY: e.clientY,
                  origLeft: layout.mixiePos.x,
                  origTop: layout.mixiePos.y,
                };
              }}
              onMinimize={() => updateLayout({ mixieFloating: false })}
            />
          </div>
        )}

        {!layout.mixieOpen && (
          <button
            type="button"
            onClick={() => updateLayout({ mixieOpen: true })}
            title="Abrir Assistente Motion"
            className="absolute bottom-3 right-3 z-30 h-9 px-3 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold flex items-center gap-1.5 shadow-xl cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Assistente Motion
          </button>
        )}
      </div>

      {/* Modals & Overlays */}
      <CommandPaletteModal isOpen={cmdOpen} onClose={() => setCmdOpen(false)} commands={commands} />
      <PreferencesModal
        isOpen={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        prefs={interfacePrefs}
        onChange={setInterfacePrefs}
        onSave={saveInterfacePrefsToDisk}
        t={resolveCatalog(interfacePrefs).ui.prefsModal}
      />
      <LLMSettingsModal isOpen={llmModalOpen} onClose={() => setLlmModalOpen(false)} />
      <RulesModal isOpen={rulesOpen} onClose={() => setRulesOpen(false)} />
      <GenerationModal isOpen={genModalOpen} onClose={() => setGenModalOpen(false)} />
      <PieMenuOverlay
        isOpen={pieMenu.open}
        kind={pieMenu.kind}
        position={{ x: pieMenu.x, y: pieMenu.y }}
        radius={120}
        animationTimeout={0.3}
        isPt={true}
        onClose={() => setPieMenu(prev => ({ ...prev, open: false }))}
        onAction={() => setPieMenu(prev => ({ ...prev, open: false }))}
      />
      <TourOverlay isOpen={tourOpen} onClose={() => setTourOpen(false)} />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Render Preview Modal */}
      <Modal isOpen={renderPreviewOpen} onClose={() => setRenderPreviewOpen(false)} title="Render Final da Câmera" maxWidth="max-w-3xl">
        <div className="space-y-3">
          <div className="rounded-[10px] bg-[#0C0C0D] border border-[#414141]/50 overflow-hidden flex items-center justify-center max-h-[65vh]">
            {useProjectStore.getState().lastRenderDataUrl && (
              <img
                src={useProjectStore.getState().lastRenderDataUrl!}
                alt="Render"
                className="w-full h-auto object-contain"
              />
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const url = useProjectStore.getState().lastRenderDataUrl;
                if (!url) return;
                const a = document.createElement('a');
                a.href = url;
                a.download = `${scene.name.replace(/\s+/g, '_')}_render.png`;
                a.click();
              }}
            >
              Baixar PNG
            </Button>
            <Button size="sm" variant="primary" onClick={() => setRenderPreviewOpen(false)}>
              Fechar
            </Button>
          </div>
        </div>
      </Modal>

      {/* Rename Object Modal */}
      <Modal isOpen={renameModalOpen} onClose={() => setRenameModalOpen(false)} title="Renomear Objeto (F2)" maxWidth="max-w-sm">
        <div className="space-y-3">
          <input
            autoFocus
            type="text"
            value={renameDraft}
            onChange={e => setRenameDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && selectedId) {
                useProjectStore.getState().renameObjectById(selectedId, renameDraft);
                setRenameModalOpen(false);
              }
            }}
            className="w-full h-8 px-2.5 rounded-[6px] bg-[#0C0C0D] border border-[#414141]/60 text-xs text-[#F2F2F2] focus:outline-none focus:border-[#4169E1]"
          />
          <div className="flex items-center justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setRenameModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                if (selectedId) {
                  useProjectStore.getState().renameObjectById(selectedId, renameDraft);
                }
                setRenameModalOpen(false);
              }}
            >
              Salvar
            </Button>
          </div>
        </div>
      </Modal>

      {/* Confirm New Project Modal */}
      <Modal isOpen={confirmNewOpen} onClose={() => setConfirmNewOpen(false)} title="Criar Novo Projeto" maxWidth="max-w-sm">
        <div className="space-y-3 text-xs text-[#BDBDBD]">
          <p>Deseja criar um novo projeto limpo? Todos os dados não salvos nesta sessão serão substituídos.</p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button size="sm" variant="secondary" onClick={() => setConfirmNewOpen(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                useProjectStore.getState().newProject('Novo Projeto Motion Studio');
                setConfirmNewOpen(false);
                pushToast('success', 'Novo projeto criado');
              }}
            >
              Criar Projeto
            </Button>
          </div>
        </div>
      </Modal>

      {/* Diagnostics Modal */}
      <Modal isOpen={diagnosticsModalOpen} onClose={() => setDiagnosticsModalOpen(false)} title="Log de Diagnóstico Técnico" maxWidth="max-w-xl">
        <div className="space-y-3">
          <pre className="p-3 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 text-[11px] font-mono text-[#93C5FD] max-h-72 overflow-auto select-text">
            {diagnosticsJson}
          </pre>
          <div className="flex items-center justify-end gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                navigator.clipboard.writeText(diagnosticsJson);
                pushToast('success', 'Copiado para a área de transferência');
              }}
            >
              Copiar
            </Button>
            <Button size="sm" variant="primary" onClick={() => setDiagnosticsModalOpen(false)}>
              Fechar
            </Button>
          </div>
        </div>
      </Modal>

      {/* .blend Binary Audit Report Modal */}
      <Modal
        isOpen={Boolean(blendReportModal)}
        onClose={() => setBlendReportModal(null)}
        title={`Auditoria Binária .blend — ${blendReportModal?.fileName || ''}`}
        maxWidth="max-w-xl"
      >
        {blendReportModal && (
          <div className="space-y-3 text-xs text-[#E7ECF3]">
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2 rounded-[6px] bg-[#0C0F14] border border-[#263140]">
                <div className="text-[10px] text-[#8793A4]">Versão Blender</div>
                <div className="font-mono font-semibold text-[#4EC9D3]">{blendReportModal.blenderVersion}</div>
              </div>
              <div className="p-2 rounded-[6px] bg-[#0C0F14] border border-[#263140]">
                <div className="text-[10px] text-[#8793A4]">Compactação / Ponteiros</div>
                <div className="font-mono font-semibold">
                  {blendReportModal.compressed.toUpperCase()} • {blendReportModal.pointerSize * 8}-bit
                </div>
              </div>
              <div className="p-2 rounded-[6px] bg-[#0C0F14] border border-[#263140]">
                <div className="text-[10px] text-[#8793A4]">Tamanho Descompactado</div>
                <div className="font-mono font-semibold">
                  {(blendReportModal.decompressedBytes / 1024).toFixed(1)} KB
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px]">
              {[
                ['Malhas (ME)', blendReportModal.meshes],
                ['Objetos (OB)', blendReportModal.objects],
                ['Armatures (AR)', blendReportModal.armatures],
                ['Actions (AC)', blendReportModal.actions],
                ['Materiais (MA)', blendReportModal.materials],
                ['Shape Keys (KE)', blendReportModal.shapeKeys],
                ['Câmeras (CA)', blendReportModal.cameras],
                ['Luzes (LA)', blendReportModal.lights],
                ['Imagens (IM)', blendReportModal.images],
              ].map(([label, items]) => (
                <div key={String(label)} className="p-2 rounded-[6px] bg-[#151D28] border border-[#263140]">
                  <div className="flex items-center justify-between text-[#8793A4] text-[10px] mb-1">
                    <span>{label}</span>
                    <span className="font-mono text-[#4EC9D3]">{(items as string[]).length}</span>
                  </div>
                  <div className="truncate font-mono text-[10px] text-[#E7ECF3]">
                    {(items as string[]).slice(0, 3).join(', ') || '—'}
                  </div>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-[#8793A4]">
              Blocos DNA verificados com cabeçalho ENDB válido. Para editar a malha na viewport WebGL, exporte do Blender em GLB ou use o script Blender 5.3+ integrado.
            </p>
            <div className="flex items-center justify-end gap-2">
              <Button size="sm" variant="primary" onClick={() => setBlendReportModal(null)}>
                Fechar Auditoria
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Bottom Workspace Status Bar (Nexus3D — Cena) */}
      <footer className="h-7 px-4 bg-[#10151E] border-t border-[#263140] flex items-center justify-between text-[10px] text-[#8793A4] shrink-0 z-20">
        <div className="flex items-center gap-4 min-w-0">
          <span className="font-medium text-[#E7ECF3] truncate">{activeTabLabel}</span>
          <span className="truncate">Cena: {scene.name}</span>
          <span className="font-mono">{Object.keys(scene.objects).length} objetos</span>
          <span className="text-[#E7ECF3] truncate">
            Seleção: {selectedObj ? selectedObj.name : 'Nenhuma'}
          </span>
          <span className="font-semibold text-[#4EC9D3] uppercase tracking-wide">{interactionMode}</span>
          {activeContext.wantsTimeline && (
            <span className="text-[#5C6878]">Timeline: workspace</span>
          )}
          <button
            type="button"
            onClick={() => updateLayout({ timelinePinned: !layout.timelinePinned })}
            title="Fixar / desafixar a Timeline inferior (senão segue o workspace Animação/LabActions)"
            aria-pressed={layout.timelinePinned}
            className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-colors ${
              timelineVisible
                ? 'bg-[#1C2D45] text-[#4EC9D3]'
                : 'text-[#5C6878] hover:text-[#E7ECF3]'
            }`}
          >
            {layout.timelinePinned ? 'Timeline fixada' : timelineVisible ? 'Timeline ativa' : 'Timeline'}
          </button>
        </div>
        <div className="hidden md:flex items-center gap-3 text-[#5C6878] shrink-0">
          <span>Ctrl+K Buscar</span>
          <span>F2 Renomear</span>
          <span>X Apagar</span>
        </div>
      </footer>
    </div>
  );
}

export default App;


