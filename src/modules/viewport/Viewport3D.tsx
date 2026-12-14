import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  getCustomHdrEnvironmentBuffer,
  loadHdrEnvironmentTexture,
  subscribeCustomHdrEnvironment,
} from '../../three/al3dExternalAdapter';
import {
  MousePointer,
  Crosshair,
  Move,
  RotateCw,
  Maximize2,
  Plus,
  Undo2,
  Redo2,
  Grid as GridIcon,
  Compass,
  Camera,
  Pencil,
  Eraser,
  Trash2,
  Check,
  Focus,
  EyeOff,
  Eye,
  Bone,
} from 'lucide-react';
import { useProjectStore, getActiveScene, makeUuid } from '../../store/projectStore';
import { useChatStore } from '../../store/chatStore';
import type { ObjectTransform, SceneObject } from '../../store/types';
import {
  extractVertexClusters,
  updateClusterPosition,
  type PrimitiveKind,
  type VertexCluster,
} from '../../utils/meshEditor';
import { buildBufferGeometryFromSpec, buildStandardMaterialFromSpec } from '../../lib/threeMeshBuilder';
import { parse3DModelFileBundle } from '../../lib/gltfImporter';
import {
  buildSkinWeights,
  applySkinningToGeometry,
  evaluateBoneHierarchy,
  evaluateObjectAtFrame,
  computeWeightHeatmapColors,
  applyFootLockClamp,
  type SkinWeightCache,
} from '../animation/riggingEngine';
import { createMoGraphInstancedMesh, updateMoGraphInstancedMesh, type MoGraphClonerConfig, DEFAULT_MOGRAPH_CLONER, type MoGraphEvalContext } from '../../engine/mographEngine';
import { IconButton, Button } from '../../components/ui';
import { getActiveSpace } from '../../app/WorkspaceViewportHost';

import { useCinema4DShortcuts } from '../../hooks/useCinema4DShortcuts';
import { ViewportShortcutHUD } from '../../components/viewport/ViewportShortcutHUD';
import { makeObjectEditable, groupObjectsInNull, applyViewportShading } from '../../core/modeling/c4dSceneActions';
import { executeC4DMeshCommand, executeC4DSelectionCommand } from '../../core/modeling/c4dModelingTools';
type AxisConstraint = 'none' | 'x' | 'y' | 'z' | 'yz' | 'xz' | 'xy';

interface ModalTransformSession {
  tool: 'translate' | 'rotate' | 'scale';
  axis: AxisConstraint;
  numericStr: string;
  freeTrackball: boolean;
  startX: number;
  startY: number;
  snapshots: Record<string, ObjectTransform>;
}

export const Viewport3D: React.FC<{ isPt: boolean; compact?: boolean }> = ({ isPt, compact = false }) => (
  <Viewport3DView isPt={isPt} compact={compact} />
);

/**
 * Contexto de workspace para helpers 3D (fonte única: WorkspacesBar).
 * A Viewport permanece montada; só os overlays mudam por aba.
 */
type SpaceId = ReturnType<typeof getActiveSpace>;
const SPACE_HELPERS_HIDDEN: ReadonlySet<SpaceId> = new Set<SpaceId>(['pintura', 'textures']);
export function spaceShowsHelpers(): boolean {
  return !SPACE_HELPERS_HIDDEN.has(getActiveSpace());
}
/** `SkeletonHelper`/ossos: visíveis em Cena e Rigging (e onde helpers existem). */
export function spaceShowsRig(): boolean {
  const space = getActiveSpace();
  return space === 'cena' || space === 'rigging';
}
/** Frustum da câmera: visível em Cena, Câmera e Rigging. */
export function spaceShowsCameraGuide(): boolean {
  const space = getActiveSpace();
  return space === 'cena' || space === 'camera' || space === 'rigging';
}

/**
 * O canvas WebGL vive aqui. Este componente só deve montar UMA vez por
 * instância — `Viewport3DHost` (em App.tsx) o mantém montado e alterna
 * `display` por workspace, sem desmontar o renderer/scene/câmera.
 */
const Viewport3DView: React.FC<{ isPt: boolean; compact?: boolean }> = ({ isPt, compact = false }) => {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const selectedId = useProjectStore(s => s.selectedId);
  const selectedIds = useProjectStore(s => s.selectedIds);
  const activeTool = useProjectStore(s => s.activeTool);
  const interactionMode = useProjectStore(s => s.interactionMode);
  const shadingMode = useProjectStore(s => s.shadingMode);
  const xrayMode = useProjectStore(s => s.xrayMode);
  const proportionalEdit = useProjectStore(s => s.proportionalEdit);
  const proportionalFalloff = useProjectStore(s => s.proportionalFalloff);
  const editElementMode = useProjectStore(s => s.editElementMode);
  const transformAxisLock = useProjectStore(s => s.transformAxisLock);
  const toolbarVisible = useProjectStore(s => s.toolbarVisible);
  const showGrid = useProjectStore(s => s.showGrid);
  const snapEnabled = useProjectStore(s => s.snapEnabled);
  const cursor3D = useProjectStore(s => s.cursor3D);
  const isolatedIds = useProjectStore(s => s.isolatedIds);
  const undoCount = useProjectStore(s => s.undoStack.length);
  const redoCount = useProjectStore(s => s.redoStack.length);

  const selectedBoneId = useProjectStore(s => s.selectedBoneId);
  const timelineFrame = useProjectStore(s => s.timelineFrame);
  const isPlayingTimeline = useProjectStore(s => s.isPlayingTimeline);
  const timelineLoop = useProjectStore(s => s.timelineLoop);
  const weightPaintMode = useProjectStore(s => s.weightPaintMode);
  const motionTrailsEnabled = useProjectStore(s => s.motionTrailsEnabled);
  const footLockEnabled = useProjectStore(s => s.footLockEnabled);

  const selectObject = useProjectStore(s => s.selectObject);
  const setSelectedBoneId = useProjectStore(s => s.setSelectedBoneId);
  const setAnimationFrame = useProjectStore(s => s.setAnimationFrame);
  const setTimelinePlaying = useProjectStore(s => s.setTimelinePlaying);
  const setActiveTool = useProjectStore(s => s.setActiveTool);
  const setInteractionMode = useProjectStore(s => s.setInteractionMode);
  const setShadingMode = useProjectStore(s => s.setShadingMode);
  const toggleXrayMode = useProjectStore(s => s.toggleXrayMode);
  const toggleRigVisibility = useProjectStore(s => s.toggleRigVisibility);
  const setShowGrid = useProjectStore(s => s.setShowGrid);
  const setSnapEnabled = useProjectStore(s => s.setSnapEnabled);
  const setCursor3D = useProjectStore(s => s.setCursor3D);
  const toggleIsolateSelected = useProjectStore(s => s.toggleIsolateSelected);
  const addPrimitiveObject = useProjectStore(s => s.addPrimitiveObject);
  const addLightObject = useProjectStore(s => s.addLightObject);
  const addEmptyObject = useProjectStore(s => s.addEmptyObject);
  const updateTransformById = useProjectStore(s => s.updateTransformById);
  const mutateActiveScene = useProjectStore(s => s.mutateActiveScene);
  const importModelBundleIntoScene = useProjectStore(s => s.importModelBundleIntoScene);
  const undo = useProjectStore(s => s.undo);
  const redo = useProjectStore(s => s.redo);
  const pushToast = useProjectStore(s => s.pushToast);
  const registerViewportActions = useProjectStore(s => s.registerViewportActions);
  const addAttachment = useChatStore(s => s.addAttachment);

  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [dragOverFile, setDragOverFile] = useState(false);
  const [isOrtho, setIsOrtho] = useState(false);
  const [walkMode, setWalkMode] = useState(false);
  const [selectMode, setSelectMode] = useState<'box' | 'circle' | null>(null);
  const [boxDrag, setBoxDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [circleHud, setCircleHud] = useState<{ x: number; y: number; r: number }>({ x: 200, y: 200, r: 46 });
  const [modalTx, setModalTx] = useState<ModalTransformSession | null>(null);

  // Edit mode vertices
  const [vertexClusters, setVertexClusters] = useState<VertexCluster[]>([]);
  const [selectedVertexId, setSelectedVertexId] = useState<number | null>(null);

  // Ink / Scribble overlay state
  const [inkActive, setInkActive] = useState(false);
  const [inkTool, setInkTool] = useState<'pen' | 'eraser'>('pen');
  const [inkColor, setInkColor] = useState('#4169E1');
  const inkCanvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingInkRef = useRef(false);

  // Three.js refs
  const containerRef = useRef<HTMLDivElement>(null);
  const threeSceneRef = useRef<THREE.Scene | null>(null);
  const perspCamRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orthoCamRef = useRef<THREE.OrthographicCamera | null>(null);
  const activeCamRef = useRef<THREE.Camera | null>(null);
  const isOrthoRef = useRef(false);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);
  const gizmoRef = useRef<TransformControls | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const cursorGroupRef = useRef<THREE.Group | null>(null);
  const vertexGroupRef = useRef<THREE.Group | null>(null);
  const vertexAnchorRef = useRef<THREE.Object3D | null>(null);
  const objectMapRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const boneOverlayMapRef = useRef<Map<string, THREE.Group>>(new Map());
  const guideOverlayMapRef = useRef<Map<string, THREE.Group>>(new Map());
  const motionTrailRef = useRef<THREE.Line | null>(null);

  // MoGraph Cloner
  const mographMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const mographConfigRef = useRef<MoGraphClonerConfig | null>(null);

  // Live refs inside listeners & RAF
  const activeToolRef = useRef(activeTool);
  activeToolRef.current = activeTool;
  const interactionModeRef = useRef(interactionMode);
  interactionModeRef.current = interactionMode;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const selectedBoneIdRef = useRef(selectedBoneId);
  selectedBoneIdRef.current = selectedBoneId;
  const weightPaintModeRef = useRef(weightPaintMode);
  weightPaintModeRef.current = weightPaintMode;
  const footLockEnabledRef = useRef(footLockEnabled);
  footLockEnabledRef.current = footLockEnabled;
  const selectedVertexIdRef = useRef(selectedVertexId);
  selectedVertexIdRef.current = selectedVertexId;
  const vertexClustersRef = useRef(vertexClusters);
  vertexClustersRef.current = vertexClusters;
  const proportionalEditRef = useRef(proportionalEdit);
  proportionalEditRef.current = proportionalEdit;
  const proportionalFalloffRef = useRef(proportionalFalloff);
  proportionalFalloffRef.current = proportionalFalloff;
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const timelineFrameRef = useRef(timelineFrame);
  timelineFrameRef.current = timelineFrame;
  const isPlayingRef = useRef(isPlayingTimeline);
  isPlayingRef.current = isPlayingTimeline;
  const timelineLoopRef = useRef(timelineLoop);
  timelineLoopRef.current = timelineLoop;
  const playCursorRef = useRef(timelineFrame);
  const walkModeRef = useRef(walkMode);
  walkModeRef.current = walkMode;
  const walkKeysRef = useRef<Set<string>>(new Set());
  const mousePosRef = useRef({ x: 320, y: 240 });
  const modalTxRef = useRef(modalTx);
  modalTxRef.current = modalTx;
  const selectModeRef = useRef(selectMode);
  selectModeRef.current = selectMode;
  const circleRadiusRef = useRef(circleHud.r);
  circleRadiusRef.current = circleHud.r;

  const syncOrthoFrustum = useCallback(() => {
    const persp = perspCamRef.current;
    const ortho = orthoCamRef.current;
    const orb = orbitRef.current;
    const container = containerRef.current;
    if (!persp || !ortho || !orb || !container) return;
    const aspect = Math.max(0.2, container.clientWidth / Math.max(1, container.clientHeight));
    const dist = Math.max(0.5, persp.position.distanceTo(orb.target));
    const halfH = dist * Math.tan(THREE.MathUtils.degToRad(persp.fov * 0.5));
    const halfW = halfH * aspect;
    ortho.left = -halfW;
    ortho.right = halfW;
    ortho.top = halfH;
    ortho.bottom = -halfH;
    ortho.near = 0.05;
    ortho.far = 1000;
    ortho.updateProjectionMatrix();
  }, []);

  const toggleOrtho = useCallback(() => {
    const persp = perspCamRef.current;
    const ortho = orthoCamRef.current;
    const orb = orbitRef.current;
    const giz = gizmoRef.current;
    if (!persp || !ortho || !orb) return;

    const nextOrtho = !isOrthoRef.current;
    if (nextOrtho) {
      ortho.position.copy(persp.position);
      ortho.quaternion.copy(persp.quaternion);
      syncOrthoFrustum();
      activeCamRef.current = ortho;
      orb.object = ortho;
      if (giz) giz.camera = ortho;
    } else {
      persp.position.copy(ortho.position);
      persp.quaternion.copy(ortho.quaternion);
      persp.updateProjectionMatrix();
      activeCamRef.current = persp;
      orb.object = persp;
      if (giz) giz.camera = persp;
    }
    isOrthoRef.current = nextOrtho;
    setIsOrtho(nextOrtho);
    orb.update();
  }, [syncOrthoFrustum]);

  const focusSelected = useCallback(() => {
    const cam = activeCamRef.current as THREE.PerspectiveCamera | THREE.OrthographicCamera | null;
    const orb = orbitRef.current;
    const sid = selectedIdRef.current;
    if (!cam || !orb) return;
    if (sid && objectMapRef.current.has(sid)) {
      const obj3d = objectMapRef.current.get(sid)!;
      obj3d.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(obj3d);
      const center = new THREE.Vector3();
      let radius = 1.5;
      if (!box.isEmpty()) {
        const sphere = new THREE.Sphere();
        box.getBoundingSphere(sphere);
        center.copy(sphere.center);
        radius = Math.max(0.25, sphere.radius);
      } else {
        obj3d.getWorldPosition(center);
      }
      const dir = cam.position.clone().sub(orb.target);
      if (dir.lengthSq() < 1e-4) dir.set(6, 4.5, 7);
      dir.normalize();
      const targetDist = Math.min(240, Math.max(1.8, radius * 2.4));
      orb.target.copy(center);
      cam.position.copy(center).addScaledVector(dir, targetDist);
      if (perspCamRef.current && cam !== perspCamRef.current) {
        perspCamRef.current.position.copy(cam.position);
      }
      syncOrthoFrustum();
      orb.update();
    } else {
      orb.target.set(0, 0.5, 0);
      cam.position.set(6, 4.5, 7);
      orb.update();
    }
  }, [syncOrthoFrustum]);

  const focusAll = useCallback(() => {
    const cam = activeCamRef.current as THREE.PerspectiveCamera | THREE.OrthographicCamera | null;
    const orb = orbitRef.current;
    if (!cam || !orb) return;
    const box = new THREE.Box3();
    objectMapRef.current.forEach(obj3d => {
      if (!obj3d.visible) return;
      obj3d.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(obj3d);
      if (!b.isEmpty()) box.union(b);
    });
    if (box.isEmpty()) {
      orb.target.set(0, 0.6, 0);
      cam.position.set(6.2, 4.4, 7.2);
      orb.update();
      return;
    }
    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);
    const dir = cam.position.clone().sub(orb.target);
    if (dir.lengthSq() < 1e-4) dir.set(6, 4.5, 7);
    dir.normalize();
    const dist = Math.min(280, Math.max(3.2, sphere.radius * 2.5));
    orb.target.copy(sphere.center);
    cam.position.copy(sphere.center).addScaledVector(dir, dist);
    if (perspCamRef.current && cam !== perspCamRef.current) {
      perspCamRef.current.position.copy(cam.position);
    }
    syncOrthoFrustum();
    orb.update();
  }, [syncOrthoFrustum]);

  const setCameraPreset = useCallback(
    (preset: 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom' | 'iso') => {
      const cam = activeCamRef.current;
      const orb = orbitRef.current;
      if (!cam || !orb) return;
      const dist = cam.position.distanceTo(orb.target) || 8;
      const t = orb.target.clone();
      if (preset === 'front') cam.position.set(t.x, t.y, t.z + dist);
      if (preset === 'back') cam.position.set(t.x, t.y, t.z - dist);
      if (preset === 'right') cam.position.set(t.x + dist, t.y, t.z);
      if (preset === 'left') cam.position.set(t.x - dist, t.y, t.z);
      if (preset === 'top') cam.position.set(t.x, t.y + dist, t.z + 0.01);
      if (preset === 'bottom') cam.position.set(t.x, t.y - dist, t.z + 0.01);
      if (preset === 'iso') cam.position.set(t.x + 6, t.y + 4.5, t.z + 7);
      cam.lookAt(t);
      if (perspCamRef.current && cam !== perspCamRef.current) perspCamRef.current.position.copy(cam.position);
      syncOrthoFrustum();
      orb.update();
    },
    [syncOrthoFrustum]
  );

  const invertView = useCallback(() => {
    const cam = activeCamRef.current;
    const orb = orbitRef.current;
    if (!cam || !orb) return;
    const offset = cam.position.clone().sub(orb.target);
    cam.position.copy(orb.target).sub(offset);
    cam.lookAt(orb.target);
    if (perspCamRef.current && cam !== perspCamRef.current) perspCamRef.current.position.copy(cam.position);
    orb.update();
  }, []);

  const activateCameraView = useCallback(() => {
    const cam = activeCamRef.current;
    const orb = orbitRef.current;
    if (!cam || !orb) return;
    const camObj = Object.values(sceneRef.current.objects).find(o => o.type === 'CAMERA');
    if (!camObj) {
      setCameraPreset('iso');
      return;
    }
    cam.position.set(...camObj.transform.pos);
    const forward = new THREE.Vector3(0, 0, -4).applyEuler(new THREE.Euler(...camObj.transform.rot));
    orb.target.copy(cam.position).add(forward);
    cam.lookAt(orb.target);
    if (perspCamRef.current && cam !== perspCamRef.current) perspCamRef.current.position.copy(cam.position);
    syncOrthoFrustum();
    orb.update();
  }, [setCameraPreset, syncOrthoFrustum]);

  const stepOrbit = useCallback(
    (dThetaDeg: number, dPhiDeg: number) => {
      const cam = activeCamRef.current;
      const orb = orbitRef.current;
      if (!cam || !orb) return;
      const offset = cam.position.clone().sub(orb.target);
      const sph = new THREE.Spherical().setFromVector3(offset);
      sph.theta += THREE.MathUtils.degToRad(dThetaDeg);
      sph.phi = THREE.MathUtils.clamp(sph.phi + THREE.MathUtils.degToRad(dPhiDeg), 0.08, Math.PI - 0.08);
      offset.setFromSpherical(sph);
      cam.position.copy(orb.target).add(offset);
      cam.lookAt(orb.target);
      if (perspCamRef.current && cam !== perspCamRef.current) perspCamRef.current.position.copy(cam.position);
      syncOrthoFrustum();
      orb.update();
    },
    [syncOrthoFrustum]
  );

  const stepZoom = useCallback(
    (factor: number) => {
      const cam = activeCamRef.current;
      const orb = orbitRef.current;
      if (!cam || !orb) return;
      const offset = cam.position.clone().sub(orb.target);
      const nextLen = Math.max(0.5, Math.min(400, offset.length() * factor));
      offset.setLength(nextLen);
      cam.position.copy(orb.target).add(offset);
      if (perspCamRef.current && cam !== perspCamRef.current) perspCamRef.current.position.copy(cam.position);
      syncOrthoFrustum();
      orb.update();
    },
    [syncOrthoFrustum]
  );

  const toggleWalkMode = useCallback(() => {
    setWalkMode(v => {
      const next = !v;
      pushToast('info', next ? 'Modo Walk / Fly (WASD / Q / E)' : 'Modo Orbit restaurado');
      return next;
    });
  }, [pushToast]);

  const startSelectMode = useCallback((mode: 'box' | 'circle' | null) => {
    setSelectMode(mode);
    setBoxDrag(null);
    if (mode === 'circle') {
      setCircleHud(h => ({ ...h, x: mousePosRef.current.x, y: mousePosRef.current.y }));
    }
  }, []);

  const startModalTransform = useCallback(
    (tool: 'translate' | 'rotate' | 'scale') => {
      setActiveTool(tool);
      const ids = selectedIdsRef.current;
      if (ids.length === 0) return;
      const snapshots: Record<string, ObjectTransform> = {};
      ids.forEach(id => {
        const obj = sceneRef.current.objects[id];
        if (obj) {
          snapshots[id] = {
            pos: [...obj.transform.pos],
            rot: [...obj.transform.rot],
            scale: [...obj.transform.scale],
          };
        }
      });
      setModalTx({
        tool,
        axis: 'none',
        numericStr: '',
        freeTrackball: false,
        startX: mousePosRef.current.x,
        startY: mousePosRef.current.y,
        snapshots,
      });
    },
    [setActiveTool]
  );

  const openAddMenu = useCallback(() => {
    setAddMenuOpen(true);
  }, []);

  const captureViewport = useCallback(
    (opts?: { mode?: 'solid' | 'material'; width?: number; height?: number }): string | null => {
      const renderer = rendererRef.current;
      const threeScene = threeSceneRef.current;
      const cam = activeCamRef.current;
      if (!renderer || !threeScene || !cam) return null;
      renderer.render(threeScene, cam);
      const sourceCanvas = renderer.domElement;
      const w = opts?.width || sourceCanvas.width;
      const h = opts?.height || sourceCanvas.height;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      if (!ctx) return sourceCanvas.toDataURL('image/png');
      ctx.drawImage(sourceCanvas, 0, 0, w, h);
      return out.toDataURL('image/png');
    },
    []
  );

  // Register viewport callbacks
  useEffect(() => {
    registerViewportActions({
      capture: captureViewport,
      focus: focusSelected,
      focusAll,
      preset: setCameraPreset,
      cameraView: activateCameraView,
      invertView,
      toggleOrtho,
      stepOrbit,
      stepZoom,
      toggleWalk: toggleWalkMode,
      startSelectMode,
      startModalTransform,
      openAddMenu,
    });
    return () =>
      registerViewportActions({
        capture: null,
        focus: null,
        focusAll: null,
        preset: null,
        cameraView: null,
        invertView: null,
        toggleOrtho: null,
        stepOrbit: null,
        stepZoom: null,
        toggleWalk: null,
        startSelectMode: null,
        startModalTransform: null,
        openAddMenu: null,
      });
  }, [
    registerViewportActions,
    captureViewport,
    focusSelected,
    focusAll,
    setCameraPreset,
    activateCameraView,
    invertView,
    toggleOrtho,
    stepOrbit,
    stepZoom,
    toggleWalkMode,
    startSelectMode,
    startModalTransform,
    openAddMenu,
  ]);

  // Modal Transform live keyboard & mouse tracking (G/R/S + X/Y/Z + numeric + Enter/Esc + Ctrl/Shift + R+R)
  const applyModalTransformDelta = useCallback(
    (session: ModalTransformSession, curX: number, curY: number, shiftHeld: boolean, ctrlHeld: boolean) => {
      const dx = (curX - session.startX) * (shiftHeld ? 0.003 : 0.015);
      const dy = (session.startY - curY) * (shiftHeld ? 0.003 : 0.015);
      const numVal =
        session.numericStr && session.numericStr !== '-' && session.numericStr !== '.'
          ? Number(session.numericStr)
          : null;
      const validNum = numVal !== null && Number.isFinite(numVal) ? numVal : null;

      Object.entries(session.snapshots).forEach(([id, base]) => {
        const next: ObjectTransform = {
          pos: [...base.pos],
          rot: [...base.rot],
          scale: [...base.scale],
        };

        if (session.tool === 'translate') {
          const val = validNum !== null ? validNum : dx + dy * 0.5;
          const snapStep = ctrlHeld ? 0.5 : 0;
          const applySnap = (v: number) => (snapStep > 0 ? Math.round(v / snapStep) * snapStep : v);
          if (session.axis === 'x') next.pos[0] = applySnap(base.pos[0] + val);
          else if (session.axis === 'y') next.pos[1] = applySnap(base.pos[1] + (validNum !== null ? validNum : dy));
          else if (session.axis === 'z') next.pos[2] = applySnap(base.pos[2] + (validNum !== null ? validNum : -dy));
          else if (session.axis === 'yz') {
            next.pos[1] = applySnap(base.pos[1] + dy);
            next.pos[2] = applySnap(base.pos[2] + dx);
          } else if (session.axis === 'xz') {
            next.pos[0] = applySnap(base.pos[0] + dx);
            next.pos[2] = applySnap(base.pos[2] - dy);
          } else if (session.axis === 'xy') {
            next.pos[0] = applySnap(base.pos[0] + dx);
            next.pos[1] = applySnap(base.pos[1] + dy);
          } else {
            next.pos[0] = applySnap(base.pos[0] + (validNum ?? dx));
            next.pos[1] = applySnap(base.pos[1] + (validNum !== null ? 0 : dy));
          }
        } else if (session.tool === 'rotate') {
          const angle = validNum !== null ? THREE.MathUtils.degToRad(validNum) : dx * 1.4;
          const step = ctrlHeld ? THREE.MathUtils.degToRad(15) : 0;
          const snapR = (v: number) => (step > 0 ? Math.round(v / step) * step : v);
          if (session.axis === 'x') next.rot[0] = snapR(base.rot[0] + angle);
          else if (session.axis === 'z') next.rot[2] = snapR(base.rot[2] + angle);
          else if (session.freeTrackball) {
            next.rot[0] = snapR(base.rot[0] + dy * 1.2);
            next.rot[1] = snapR(base.rot[1] + dx * 1.2);
          } else {
            next.rot[1] = snapR(base.rot[1] + angle);
          }
        } else {
          const factor = validNum !== null ? validNum : Math.max(0.05, 1 + (dx + dy) * 0.45);
          const snapS = (v: number) => (ctrlHeld ? Math.round(v * 10) / 10 : v);
          if (session.axis === 'x') next.scale[0] = snapS(base.scale[0] * factor);
          else if (session.axis === 'y') next.scale[1] = snapS(base.scale[1] * factor);
          else if (session.axis === 'z') next.scale[2] = snapS(base.scale[2] * factor);
          else if (session.axis === 'yz') {
            next.scale[1] = snapS(base.scale[1] * factor);
            next.scale[2] = snapS(base.scale[2] * factor);
          } else if (session.axis === 'xz') {
            next.scale[0] = snapS(base.scale[0] * factor);
            next.scale[2] = snapS(base.scale[2] * factor);
          } else if (session.axis === 'xy') {
            next.scale[0] = snapS(base.scale[0] * factor);
            next.scale[1] = snapS(base.scale[1] * factor);
          } else {
            next.scale = [
              snapS(base.scale[0] * factor),
              snapS(base.scale[1] * factor),
              snapS(base.scale[2] * factor),
            ];
          }
        }

        updateTransformById(id, next, false);
      });
    },
    [updateTransformById]
  );

  const commitModalTransform = useCallback(() => {
    const sess = modalTxRef.current;
    if (!sess) return;
    setModalTx(null);
    // Record single undo step for final state
    Object.entries(sess.snapshots).forEach(([id, base]) => {
      const cur = sceneRef.current.objects[id];
      if (!cur) return;
      const finalT = { ...cur.transform };
      updateTransformById(id, base, false);
      updateTransformById(id, finalT, true);
    });
  }, [updateTransformById]);

  const cancelModalTransform = useCallback(() => {
    const sess = modalTxRef.current;
    if (!sess) return;
    Object.entries(sess.snapshots).forEach(([id, base]) => {
      updateTransformById(id, base, false);
    });
    setModalTx(null);
  }, [updateTransformById]);

  useEffect(() => {
    if (!modalTx) return;
    const onMove = (e: MouseEvent) => {
      applyModalTransformDelta(modalTx, e.clientX, e.clientY, e.shiftKey, e.ctrlKey);
    };
    const onDown = (e: MouseEvent) => {
      if (e.button === 0) {
        e.preventDefault();
        commitModalTransform();
      } else if (e.button === 2) {
        e.preventDefault();
        cancelModalTransform();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      const low = e.key.toLowerCase();
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        commitModalTransform();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancelModalTransform();
      } else if (low === 'x' || low === 'y' || low === 'z') {
        e.preventDefault();
        e.stopPropagation();
        const nextAxis: AxisConstraint = e.shiftKey
          ? low === 'x'
            ? 'yz'
            : low === 'y'
              ? 'xz'
              : 'xy'
          : (low as AxisConstraint);
        const updated = { ...modalTx, axis: modalTx.axis === nextAxis ? 'none' : nextAxis };
        setModalTx(updated);
        applyModalTransformDelta(updated, mousePosRef.current.x, mousePosRef.current.y, e.shiftKey, e.ctrlKey);
      } else if (low === 'r' && modalTx.tool === 'rotate') {
        e.preventDefault();
        e.stopPropagation();
        setModalTx(m => (m ? { ...m, freeTrackball: !m.freeTrackball, axis: 'none' } : null));
      } else if (/^[0-9.-]$/.test(e.key) || e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        const nextNum =
          e.key === 'Backspace' ? modalTx.numericStr.slice(0, -1) : modalTx.numericStr + e.key;
        const updated = { ...modalTx, numericStr: nextNum };
        setModalTx(updated);
        applyModalTransformDelta(updated, mousePosRef.current.x, mousePosRef.current.y, e.shiftKey, e.ctrlKey);
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [modalTx, applyModalTransformDelta, commitModalTransform, cancelModalTransform]);

  // Walk/Fly WASD keyboard loop listeners
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      mousePosRef.current = { x: e.clientX, y: e.clientY };
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!walkModeRef.current) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        e.preventDefault();
        e.stopPropagation();
        setWalkMode(false);
        return;
      }
      if (['w', 'a', 's', 'd', 'q', 'e'].includes(k)) {
        e.preventDefault();
        e.stopPropagation();
        walkKeysRef.current.add(k);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      walkKeysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Initialize WebGL Scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color('#121212');
    threeSceneRef.current = threeScene;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 1000);
    camera.position.set(6.2, 4.4, 7.2);
    perspCamRef.current = camera;
    activeCamRef.current = camera;

    const ortho = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.05, 1000);
    ortho.position.copy(camera.position);
    orthoCamRef.current = ortho;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const gl = renderer.getContext();
    const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
    const glRendererName = dbg ? String(gl?.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(glRendererName);

    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    threeScene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    let activeCustomHdr: { dispose: () => void } | null = null;
    let hdrCancelled = false;
    const applyCustomHdr = () => {
      const pending = getCustomHdrEnvironmentBuffer();
      if (!pending) return;
      void loadHdrEnvironmentTexture(renderer, pending.buffer)
        .then(loaded => {
          if (hdrCancelled) {
            loaded.dispose();
            return;
          }
          if (activeCustomHdr) activeCustomHdr.dispose();
          activeCustomHdr = loaded;
          threeScene.environment = loaded.texture;
        })
        .catch(() => {
          /* ignore invalid hdr reload */
        });
    };
    applyCustomHdr();
    const unsubHdr = subscribeCustomHdrEnvironment(applyCustomHdr);

    const hemi = new THREE.HemisphereLight(0xdce8ff, 0x1b1b1d, 0.65);
    threeScene.add(hemi);
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rimLight.position.set(-5, 4, -6);
    threeScene.add(rimLight);

    const grid = new THREE.GridHelper(24, 24, 0x4169e1, 0x262629);
    threeScene.add(grid);
    gridRef.current = grid;

    // 3D Cursor marker
    const cursorGroup = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.18, 0.24, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    cursorGroup.add(ring);
    threeScene.add(cursorGroup);
    cursorGroupRef.current = cursorGroup;

    const vGroup = new THREE.Group();
    threeScene.add(vGroup);
    vertexGroupRef.current = vGroup;

    const vAnchor = new THREE.Object3D();
    threeScene.add(vAnchor);
    vertexAnchorRef.current = vAnchor;

    // Initialize MoGraph Cloner
    const initialConfig: MoGraphClonerConfig = sceneRef.current.mographConfig ?? DEFAULT_MOGRAPH_CLONER;
    mographConfigRef.current = initialConfig;
    const mographMesh = createMoGraphInstancedMesh(initialConfig);
    threeScene.add(mographMesh);
    mographMeshRef.current = mographMesh;

    // OrbitControls with Blender MMB Orbit + Shift+MMB Pan + Ctrl+MMB Zoom
    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.target.set(0, 0.6, 0);
    orbit.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.ROTATE,
      RIGHT: THREE.MOUSE.PAN,
    };
    orbit.update();
    orbitRef.current = orbit;

        const onGlobalKeyDown = (ev: KeyboardEvent) => { if (ev.key === 'Control') (window as any).__nexusCtrlDown = true; };
    const onGlobalKeyUp = (ev: KeyboardEvent) => { if (ev.key === 'Control') (window as any).__nexusCtrlDown = false; };
    window.addEventListener('keydown', onGlobalKeyDown);
    window.addEventListener('keyup', onGlobalKeyUp);
    const gizmo = new TransformControls(camera, renderer.domElement);
    gizmo.setSize(0.85);
    threeScene.add(gizmo.getHelper());
    gizmoRef.current = gizmo;

    let gizmoDragObjId: string | null = null;
    let gizmoStartTransform: ObjectTransform | null = null;

    gizmo.addEventListener('dragging-changed', evt => {
      if ((event as any)?.value && (window as any).__nexusCtrlDown && gizmo.object) {
        const srcObj = gizmo.object;
        const cloned = srcObj.clone(true);
        cloned.name = `${srcObj.name}_Clone`;
        srcObj.parent?.add(cloned);
        window.dispatchEvent(
          new CustomEvent('nexus3d:quick-clone', {
            detail: {
              sourceUuid: srcObj.uuid,
              sourceName: srcObj.name,
              position: [srcObj.position.x, srcObj.position.y, srcObj.position.z],
              rotation: [srcObj.rotation.x, srcObj.rotation.y, srcObj.rotation.z],
              scale: [srcObj.scale.x, srcObj.scale.y, srcObj.scale.z],
            },
          })
        );
      }
      orbit.enabled = !evt.value;
      if (evt.value) {
        const attached = gizmo.object;
        const objId = attached?.userData?.sceneObjectId as string | undefined;
        if (objId && sceneRef.current.objects[objId]) {
          gizmoDragObjId = objId;
          gizmoStartTransform = { ...sceneRef.current.objects[objId].transform };
        }
      } else {
        if (gizmoDragObjId && gizmoStartTransform) {
          const curObj = sceneRef.current.objects[gizmoDragObjId];
          if (curObj) {
            const finalT = { ...curObj.transform };
            updateTransformById(gizmoDragObjId, gizmoStartTransform, false);
            updateTransformById(gizmoDragObjId, finalT, true);
          }
          gizmoDragObjId = null;
          gizmoStartTransform = null;
        }
      }
    });

    gizmo.addEventListener('objectChange', () => {
      if (interactionModeRef.current === 'EDIT') {
        const sid = selectedIdRef.current;
        const vid = selectedVertexIdRef.current;
        if (!sid || vid === null) return;
        const obj3d = objectMapRef.current.get(sid);
        const cluster = vertexClustersRef.current.find(c => c.id === vid);
        if (obj3d && obj3d instanceof THREE.Mesh && cluster) {
          const localPos = obj3d.worldToLocal(vAnchor.position.clone());
          const nextArr: [number, number, number] = [localPos.x, localPos.y, localPos.z];
          const deltaX = nextArr[0] - cluster.position[0];
          const deltaY = nextArr[1] - cluster.position[1];
          const deltaZ = nextArr[2] - cluster.position[2];

          let flat = updateClusterPosition(obj3d.geometry, cluster.indices, nextArr);
          const vSphere = vGroup.children.find(c => c.userData.clusterId === vid);
          if (vSphere) vSphere.position.set(nextArr[0], nextArr[1], nextArr[2]);

          // Proportional Editing falloff (O)
          if (proportionalEditRef.current) {
            const radius = 0.85;
            const falloffMode = proportionalFalloffRef.current;
            vertexClustersRef.current.forEach(nb => {
              if (nb.id === vid) return;
              const d = Math.hypot(
                nb.position[0] - cluster.position[0],
                nb.position[1] - cluster.position[1],
                nb.position[2] - cluster.position[2]
              );
              if (d < radius) {
                const u = 1 - d / radius;
                const w = falloffMode === 'linear' ? u : falloffMode === 'sharp' ? u * u : u * u * (3 - 2 * u);
                const shifted: [number, number, number] = [
                  nb.position[0] + deltaX * w,
                  nb.position[1] + deltaY * w,
                  nb.position[2] + deltaZ * w,
                ];
                flat = updateClusterPosition(obj3d.geometry, nb.indices, shifted);
                const nbSphere = vGroup.children.find(c => c.userData.clusterId === nb.id);
                if (nbSphere) nbSphere.position.set(...shifted);
              }
            });
          }

          mutateActiveScene(
            sc => {
              const target = sc.objects[sid];
              if (target?.geometry) {
                target.geometry.customPositions = flat;
              }
            },
            { recordUndo: false }
          );
        }
        return;
      }

      const attached = gizmo.object;
      const objId = attached?.userData?.sceneObjectId as string | undefined;
      if (objId && attached) {
        updateTransformById(
          objId,
          {
            pos: [
              Number(attached.position.x.toFixed(3)),
              Number(attached.position.y.toFixed(3)),
              Number(attached.position.z.toFixed(3)),
            ],
            rot: [
              Number(attached.rotation.x.toFixed(3)),
              Number(attached.rotation.y.toFixed(3)),
              Number(attached.rotation.z.toFixed(3)),
            ],
            scale: [
              Number(attached.scale.x.toFixed(3)),
              Number(attached.scale.y.toFixed(3)),
              Number(attached.scale.z.toFixed(3)),
            ],
          },
          false
        );
      }
    });

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      // Dynamically match Blender MMB shortcuts
      if (e.button === 1 && e.shiftKey) {
        orbit.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
      } else if (e.button === 1 && e.ctrlKey) {
        orbit.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
      } else {
        orbit.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (selectModeRef.current) return;
      if (modalTxRef.current) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      if (gizmo.dragging) return;

      const curCam = activeCamRef.current || camera;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, curCam);

      if (activeToolRef.current === 'cursor') {
        const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const hitPt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(ground, hitPt)) {
          setCursor3D([
            Number(hitPt.x.toFixed(2)),
            Number(hitPt.y.toFixed(2)),
            Number(hitPt.z.toFixed(2)),
          ]);
        }
        return;
      }

      if (interactionModeRef.current === 'EDIT' && vGroup.children.length > 0) {
        const vHits = raycaster.intersectObjects(vGroup.children, false);
        if (vHits.length > 0) {
          const cid = vHits[0].object.userData.clusterId as number;
          setSelectedVertexId(cid);
          return;
        }
      }

      const boneGroups = Array.from(boneOverlayMapRef.current.values());
      if (boneGroups.length > 0) {
        const boneHits = raycaster.intersectObjects(boneGroups, true);
        const jointHit = boneHits.find(h => h.object.userData?.boneId);
        if (jointHit) {
          const hitObjId = jointHit.object.userData.sceneObjectId as string;
          const hitBoneId = jointHit.object.userData.boneId as string;
          selectObject(hitObjId, false);
          setSelectedBoneId(hitBoneId);
          return;
        }
      }

      const pickables = Array.from(objectMapRef.current.values());
      const hits = raycaster.intersectObjects(pickables, true);
      if (hits.length > 0) {
        let cur: THREE.Object3D | null = hits[0].object;
        while (cur && !cur.userData?.sceneObjectId) {
          cur = cur.parent;
        }
        if (cur?.userData?.sceneObjectId) {
          selectObject(cur.userData.sceneObjectId as string, e.shiftKey);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      // Workspace oculto (`display:none`) mede 0×0: NÃO redimensionamos para
      // não zerar o drawing buffer ao trocar de aba.
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      syncOrthoFrustum();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Ao reexibir um canvas que ficou oculto, o tamanho disponível varia: o
    // ResizeObserver dispara sozinho, mas forçamos uma sincronização de
    // layout no próximo frame para evitar viewport esticado no 1º quadro.
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      syncOrthoFrustum();
      renderer.setSize(w, h);
    };
    document.addEventListener('visibilitychange', onVisibility);

    let rafId = 0;
    let lastTimeMs = performance.now();
    let lastUiSyncMs = 0;
    const forwardVec = new THREE.Vector3();
    const rightVec = new THREE.Vector3();

    const renderLoop = () => {
      rafId = requestAnimationFrame(renderLoop);
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTimeMs) / 1000);
      lastTimeMs = now;

      const curCam = activeCamRef.current || camera;

      // Walk / Fly WASD navigation
      if (walkModeRef.current && walkKeysRef.current.size > 0) {
        const speed = 5.5 * dt;
        curCam.getWorldDirection(forwardVec);
        rightVec.crossVectors(forwardVec, curCam.up).normalize();
        const delta = new THREE.Vector3();
        if (walkKeysRef.current.has('w')) delta.addScaledVector(forwardVec, speed);
        if (walkKeysRef.current.has('s')) delta.addScaledVector(forwardVec, -speed);
        if (walkKeysRef.current.has('d')) delta.addScaledVector(rightVec, speed);
        if (walkKeysRef.current.has('a')) delta.addScaledVector(rightVec, -speed);
        if (walkKeysRef.current.has('e')) delta.y += speed;
        if (walkKeysRef.current.has('q')) delta.y -= speed;
        curCam.position.add(delta);
        orbit.target.add(delta);
      }

      if (isPlayingRef.current) {
        const curScene = sceneRef.current;
        const anim = curScene.animation || { fps: 24, startFrame: 1, endFrame: 120, currentFrame: 1, keyframes: [] };
        let nextF = playCursorRef.current + dt * (anim.fps || 24);
        if (nextF > anim.endFrame) {
          if (timelineLoopRef.current) {
            nextF = anim.startFrame;
          } else {
            nextF = anim.endFrame;
            setTimelinePlaying(false);
          }
        }
        playCursorRef.current = nextF;
        applyFrameTransformsAndRigRef.current(curScene, nextF);
        if (now - lastUiSyncMs > 40) {
          lastUiSyncMs = now;
          setAnimationFrame(Math.round(nextF), false);
        }
      } else {
        playCursorRef.current = timelineFrameRef.current;
      }

      // Update MoGraph Cloner with deterministic timeline time
      const mographMesh = mographMeshRef.current;
      const mographConfig = mographConfigRef.current;
      if (mographMesh && mographConfig && mographConfig.visible) {
        const currentFrame = timelineFrameRef.current;
        const fps = sceneRef.current.animation?.fps || 30;
        const currentTime = currentFrame / fps;
        const evalContext: MoGraphEvalContext = {
          time: currentTime,
          fps,
          frame: currentFrame,
        };
        updateMoGraphInstancedMesh(mographMesh, mographConfig, evalContext);
      }

      orbit.update();
      renderer.render(threeScene, curCam);
    };
    renderLoop();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      gizmo.dispose();
      orbit.dispose();

      // Dispose MoGraph Cloner
      if (mographMeshRef.current) {
        const mographMesh = mographMeshRef.current;
        threeScene.remove(mographMesh);
        mographMesh.geometry.dispose();
        if (mographMesh.material instanceof THREE.Material) {
          mographMesh.material.dispose();
        } else if (Array.isArray(mographMesh.material)) {
          mographMesh.material.forEach(m => m.dispose());
        }
        if (mographMesh.instanceMatrix) mographMesh.instanceMatrix.dispose();
        if (mographMesh.instanceColor) mographMesh.instanceColor.dispose();
        mographMeshRef.current = null;
      }

      if (motionTrailRef.current) {
        motionTrailRef.current.geometry.dispose();
        (motionTrailRef.current.material as THREE.Material).dispose();
        motionTrailRef.current = null;
      }
      hdrCancelled = true;
      unsubHdr();
      if (activeCustomHdr) {
        activeCustomHdr.dispose();
        activeCustomHdr = null;
      }
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [mutateActiveScene, selectObject, setSelectedBoneId, setCursor3D, updateTransformById, setAnimationFrame, setTimelinePlaying, syncOrthoFrustum]);

  const applyFrameTransformsAndRig = useCallback((curScene: typeof scene, frame: number) => {
    const selBoneId = selectedBoneIdRef.current;
    const selObjId = selectedIdRef.current;
    const isHeatmap = weightPaintModeRef.current;
    const isFootLock = footLockEnabledRef.current;
    const gizmo = gizmoRef.current;

    Object.values(curScene.objects).forEach(obj => {
      const obj3d = objectMapRef.current.get(obj.id);
      if (!obj3d) return;

      const evaluated = evaluateObjectAtFrame(obj, curScene, frame);
      if (!(gizmo?.dragging && gizmo.object === obj3d)) {
        obj3d.position.set(...evaluated.transform.pos);
        obj3d.rotation.set(...evaluated.transform.rot);
        obj3d.scale.set(...evaluated.transform.scale);
      }

      if (obj3d instanceof THREE.Mesh && evaluated.bones && evaluated.bones.length > 0) {
        const restPos = obj3d.userData.restPositions as Float32Array | undefined;
        const restNorm = obj3d.userData.restNormals as Float32Array | null | undefined;
        const skinCache = obj3d.userData.skinCache as SkinWeightCache | undefined;
        if (restPos && skinCache) {
          applySkinningToGeometry(obj3d.geometry, restPos, restNorm ?? null, skinCache, evaluated.bones);
          if (isFootLock) {
            applyFootLockClamp(obj3d.geometry, 0);
          }

          const mat = obj3d.material as THREE.MeshStandardMaterial | undefined;
          if (mat) {
            if (isHeatmap && obj.id === selObjId) {
              const foundIdx = evaluated.bones.findIndex(b => b.id === selBoneId);
              const boneIdx = foundIdx >= 0 ? foundIdx : 0;
              const heatColors = computeWeightHeatmapColors(skinCache, boneIdx);
              obj3d.geometry.setAttribute('color', new THREE.BufferAttribute(heatColors, 3));
              if (!mat.vertexColors) {
                mat.vertexColors = true;
                mat.needsUpdate = true;
              }
              obj3d.userData.heatmapActive = true;
            } else if (obj3d.userData.heatmapActive) {
              const origColors = obj3d.userData.origColors as Float32Array | null | undefined;
              if (origColors) {
                obj3d.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(origColors), 3));
              } else {
                obj3d.geometry.deleteAttribute('color');
              }
              mat.vertexColors = Boolean(obj3d.userData.hadVertexColors);
              mat.needsUpdate = true;
              obj3d.userData.heatmapActive = false;
            }
          }
        }

        const colVisible = new Map((obj.rig?.boneCollections || []).map(c => [c.id, c.visible]));
        const boneGrp = boneOverlayMapRef.current.get(obj.id);
        if (boneGrp) {
          boneGrp.visible = Boolean(obj.rig?.showBones);
          if (boneGrp.visible) {
            const evalBones = evaluateBoneHierarchy(evaluated.bones);
            const posAttr = boneGrp.userData.linePositions as THREE.BufferAttribute | undefined;
            const linePts = posAttr?.array as Float32Array | undefined;

            evalBones.forEach((eb, bi) => {
              const colId = eb.bone.collection || 'col_def';
              const isColVisible = colVisible.get(colId) !== false;
              const jointMesh = boneGrp.userData.jointMeshes?.[bi] as THREE.Mesh | undefined;
              if (jointMesh) {
                jointMesh.visible = isColVisible;
                jointMesh.position.copy(eb.headPos);
                const mat = jointMesh.material as THREE.MeshBasicMaterial;
                const isSel = eb.bone.id === selBoneId;
                mat.color.setHex(isSel ? 0x4169e1 : 0xe0a93b);
                jointMesh.scale.setScalar(isSel ? 1.4 : 1);
              }
              if (linePts) {
                if (isColVisible) {
                  linePts[bi * 6] = eb.headPos.x;
                  linePts[bi * 6 + 1] = eb.headPos.y;
                  linePts[bi * 6 + 2] = eb.headPos.z;
                  linePts[bi * 6 + 3] = eb.tailPos.x;
                  linePts[bi * 6 + 4] = eb.tailPos.y;
                  linePts[bi * 6 + 5] = eb.tailPos.z;
                } else {
                  linePts[bi * 6] = eb.headPos.x;
                  linePts[bi * 6 + 1] = eb.headPos.y;
                  linePts[bi * 6 + 2] = eb.headPos.z;
                  linePts[bi * 6 + 3] = eb.headPos.x;
                  linePts[bi * 6 + 4] = eb.headPos.y;
                  linePts[bi * 6 + 5] = eb.headPos.z;
                }
              }
            });
            if (posAttr) posAttr.needsUpdate = true;
          }
        }
      }
    });
  }, []);

  const applyFrameTransformsAndRigRef = useRef(applyFrameTransformsAndRig);
  applyFrameTransformsAndRigRef.current = applyFrameTransformsAndRig;

  // Sync Scene state -> Three.js Scene Graph
  useEffect(() => {
    const threeScene = threeSceneRef.current;
    if (!threeScene) return;

    threeScene.background = new THREE.Color(scene.world.color || '#121212');
    threeScene.environmentIntensity = scene.world.strength ?? 1.0;

    guideOverlayMapRef.current.forEach(grp => {
      if (grp.parent) grp.parent.remove(grp);
      grp.traverse(n => {
        if (n instanceof THREE.Mesh) {
          n.geometry?.dispose();
          const m = n.material;
          if (Array.isArray(m)) m.forEach(x => x.dispose());
          else m?.dispose();
        }
      });
    });
    guideOverlayMapRef.current.clear();

    boneOverlayMapRef.current.forEach(grp => {
      if (grp.parent) grp.parent.remove(grp);
      grp.traverse(n => {
        if (n instanceof THREE.Mesh || n instanceof THREE.LineSegments) {
          n.geometry?.dispose();
          const m = n.material;
          if (Array.isArray(m)) m.forEach(x => x.dispose());
          else m?.dispose();
        }
      });
    });
    boneOverlayMapRef.current.clear();

    objectMapRef.current.forEach(obj3d => {
      if (obj3d.parent) obj3d.parent.remove(obj3d);
      obj3d.traverse(node => {
        if (node instanceof THREE.Mesh) {
          node.geometry?.dispose();
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach(m => {
            if (m instanceof THREE.MeshStandardMaterial) {
              m.map?.dispose();
              m.roughnessMap?.dispose();
              m.metalnessMap?.dispose();
              m.normalMap?.dispose();
            }
            m?.dispose();
          });
        }
      });
    });
    objectMapRef.current.clear();

    const buildObject3D = (obj: SceneObject): THREE.Object3D => {
      const isIsolatedOut = isolatedIds !== null && !isolatedIds.includes(obj.id);
      const isVisible = obj.visible && !isIsolatedOut;

      let node: THREE.Object3D;

      if (obj.type === 'MESH') {
        const geo = buildBufferGeometryFromSpec(obj);

        const hasSubdiv = obj.modifiers.some(m => m.enabled && m.type === 'subdivision');
        if (hasSubdiv) {
          geo.computeVertexNormals();
        }

        const matSpec = obj.materialId ? scene.materials[obj.materialId] : undefined;
        const wire = shadingMode === 'WIREFRAME' || Boolean(obj.wireframe);
        const isSolid = shadingMode === 'SOLID';

        const mat = buildStandardMaterialFromSpec(matSpec, {
          isSolid,
          wireframe: wire,
          hasVertexColors: Boolean(obj.geometry?.colors?.length),
        });
        if (xrayMode) {
          mat.transparent = true;
          mat.opacity = 0.42;
          mat.depthWrite = false;
        }

        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
        const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
        const colorAttr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
        mesh.userData.hadVertexColors = Boolean(obj.geometry?.colors?.length);
        mesh.userData.origColors = colorAttr ? new Float32Array(colorAttr.array as Float32Array) : null;
        if (posAttr) {
          const restPos = new Float32Array(posAttr.array as Float32Array);
          const restNorm = normAttr ? new Float32Array(normAttr.array as Float32Array) : null;
          mesh.userData.restPositions = restPos;
          mesh.userData.restNormals = restNorm;

          if (obj.rig?.jointGuides && obj.rig.jointGuides.length > 0 && obj.rig.bones.length === 0) {
            const guideGrp = new THREE.Group();
            guideGrp.renderOrder = 998;
            geo.computeBoundingBox();
            const gSize = new THREE.Vector3();
            geo.boundingBox?.getSize(gSize);
            const gRadius = Math.max(0.012, Math.min(0.03, Math.max(gSize.x, gSize.y, gSize.z) * 0.016));
            const gGeo = new THREE.SphereGeometry(gRadius, 10, 10);
            obj.rig.jointGuides.forEach(g => {
              const gMat = new THREE.MeshBasicMaterial({
                color: 0x38bdf8,
                depthTest: false,
                transparent: true,
                opacity: 0.88,
              });
              const gMesh = new THREE.Mesh(gGeo, gMat);
              gMesh.position.set(...g.pos);
              gMesh.renderOrder = 999;
              guideGrp.add(gMesh);
            });
            mesh.add(guideGrp);
            guideOverlayMapRef.current.set(obj.id, guideGrp);
          }

          if (obj.rig && obj.rig.bones.length > 0) {
            mesh.userData.skinCache = buildSkinWeights(
              restPos,
              obj.rig.bones,
              obj.geometry?.skinIndices,
              obj.geometry?.skinWeights
            );

            // Clean, crisp Blender-style armature joint & stick bone overlay
            const boneGrp = new THREE.Group();
            boneGrp.visible = obj.rig.showBones && spaceShowsRig();
            boneGrp.renderOrder = 999;

            geo.computeBoundingBox();
            const bSize = new THREE.Vector3();
            geo.boundingBox?.getSize(bSize);
            const jointRadius = Math.max(0.008, Math.min(0.022, Math.max(bSize.x, bSize.y, bSize.z) * 0.011));
            const jointGeo = new THREE.SphereGeometry(jointRadius, 8, 8);
            const jointMeshes: THREE.Mesh[] = [];

            obj.rig.bones.forEach(b => {
              const jMat = new THREE.MeshBasicMaterial({
                color: 0xe0a93b,
                depthTest: false,
                transparent: true,
                opacity: 0.72,
              });
              const jMesh = new THREE.Mesh(jointGeo, jMat);
              jMesh.renderOrder = 1000;
              jMesh.userData.sceneObjectId = obj.id;
              jMesh.userData.boneId = b.id;
              boneGrp.add(jMesh);
              jointMeshes.push(jMesh);
            });

            const lineArr = new Float32Array(obj.rig.bones.length * 6);
            const lineGeo = new THREE.BufferGeometry();
            const lineAttr = new THREE.BufferAttribute(lineArr, 3);
            lineGeo.setAttribute('position', lineAttr);
            const lineMat = new THREE.LineBasicMaterial({
              color: 0xfef08a,
              depthTest: false,
              transparent: true,
              opacity: 0.78,
            });
            const lines = new THREE.LineSegments(lineGeo, lineMat);
            lines.renderOrder = 999;
            boneGrp.add(lines);

            boneGrp.userData.jointMeshes = jointMeshes;
            boneGrp.userData.linePositions = lineAttr;
            mesh.add(boneGrp);
            boneOverlayMapRef.current.set(obj.id, boneGrp);
          }
        }

        const mirrorMod = obj.modifiers.find(m => m.enabled && m.type === 'mirror');
        if (mirrorMod) {
          const offset = Number(mirrorMod.params.offset ?? 1.5);
          const mirrorGeo = geo.clone();
          const mirrorMesh = new THREE.Mesh(mirrorGeo, mat.clone());
          mirrorMesh.position.set(-offset, 0, 0);
          mirrorMesh.scale.set(-1, 1, 1);
          mesh.add(mirrorMesh);
        }
        const arrayMod = obj.modifiers.find(m => m.enabled && m.type === 'array');
        if (arrayMod) {
          const count = Math.min(8, Math.max(1, Number(arrayMod.params.count ?? 3)));
          const offsetX = Number(arrayMod.params.offsetX ?? 1.4);
          for (let i = 1; i < count; i++) {
            const arrMesh = new THREE.Mesh(geo.clone(), mat.clone());
            arrMesh.position.set(offsetX * i, 0, 0);
            mesh.add(arrMesh);
          }
        }

        node = mesh;
      } else if (obj.type === 'LIGHT') {
        const group = new THREE.Group();
        const lSpec = obj.light || { kind: 'point', color: '#ffffff', intensity: 2 };
        const light =
          lSpec.kind === 'sun'
            ? new THREE.DirectionalLight(lSpec.color, lSpec.intensity)
            : lSpec.kind === 'spot'
              ? new THREE.SpotLight(lSpec.color, lSpec.intensity)
              : new THREE.PointLight(lSpec.color, lSpec.intensity, lSpec.distance ?? 35);
        group.add(light);

        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 10, 10),
          new THREE.MeshBasicMaterial({ color: lSpec.color, wireframe: true, transparent: true })
        );
        // Helpers de luz são ocultados em Pintura/Texturas (conteúdo estático).
        bulb.visible = spaceShowsHelpers();
        group.add(bulb);
        node = group;
      } else if (obj.type === 'CAMERA') {
        const group = new THREE.Group();
        const camIcon = new THREE.Mesh(
          new THREE.ConeGeometry(0.28, 0.5, 4),
          new THREE.MeshBasicMaterial({ color: '#E0A93B', wireframe: true, transparent: true })
        );
        camIcon.rotation.x = Math.PI / 2;
        // Frustum/ícone da câmera é reforçado em Câmera e oculto quando o
        // workspace é de superfície (Pintura/Texturas).
        camIcon.visible = spaceShowsHelpers() || spaceShowsCameraGuide();
        group.add(camIcon);
        node = group;
      } else {
        const group = new THREE.Group();
        const axes = new THREE.AxesHelper(0.45);
        group.add(axes);
        node = group;
      }

      node.name = obj.name;
      node.visible = isVisible;
      node.position.set(...obj.transform.pos);
      node.rotation.set(...obj.transform.rot);
      node.scale.set(...obj.transform.scale);
      node.userData.sceneObjectId = obj.id;
      return node;
    };

    Object.values(scene.objects).forEach(obj => {
      objectMapRef.current.set(obj.id, buildObject3D(obj));
    });

    Object.values(scene.objects).forEach(obj => {
      const node = objectMapRef.current.get(obj.id);
      if (!node) return;
      if (obj.parentId && objectMapRef.current.has(obj.parentId)) {
        objectMapRef.current.get(obj.parentId)!.add(node);
      } else {
        threeScene.add(node);
      }
    });

    applyFrameTransformsAndRig(scene, timelineFrameRef.current);
  }, [scene, shadingMode, xrayMode, isolatedIds, applyFrameTransformsAndRig]);

  // MoGraph Cloner config sync effect
  useEffect(() => {
    const threeScene = threeSceneRef.current;
    if (!threeScene) return;

    const newConfig = scene.mographConfig ?? DEFAULT_MOGRAPH_CLONER;
    const mographMesh = mographMeshRef.current;
    const oldConfig = mographConfigRef.current;

    // Check if config changed significantly (count, shape, distribution)
    const needsRecreate = !mographMesh ||
      !oldConfig ||
      newConfig.shapeType !== oldConfig.shapeType ||
      newConfig.distribution !== oldConfig.distribution ||
      newConfig.gridCount[0] !== oldConfig.gridCount[0] ||
      newConfig.gridCount[1] !== oldConfig.gridCount[1] ||
      newConfig.gridCount[2] !== oldConfig.gridCount[2] ||
      newConfig.linearCount !== oldConfig.linearCount ||
      newConfig.radialCount !== oldConfig.radialCount ||
      newConfig.honeycombCountX !== oldConfig.honeycombCountX ||
      newConfig.honeycombCountY !== oldConfig.honeycombCountY ||
      JSON.stringify(newConfig.filletPlane) !== JSON.stringify(oldConfig.filletPlane);

    if (needsRecreate) {
      // Dispose old mesh
      if (mographMesh) {
        threeScene.remove(mographMesh);
        mographMesh.geometry.dispose();
        if (mographMesh.material instanceof THREE.Material) {
          mographMesh.material.dispose();
        } else if (Array.isArray(mographMesh.material)) {
          mographMesh.material.forEach(m => m.dispose());
        }
        if (mographMesh.instanceMatrix) mographMesh.instanceMatrix.dispose();
        if (mographMesh.instanceColor) mographMesh.instanceColor.dispose();
      }

      // Create new mesh
      const newMesh = createMoGraphInstancedMesh(newConfig);
      threeScene.add(newMesh);
      mographMeshRef.current = newMesh;
    } else {
      // Just update config reference for render loop
      if (oldConfig) {
        // Update visibility
        if (mographMesh) {
          mographMesh.visible = newConfig.visible;
        }
      }
    }

    mographConfigRef.current = newConfig;
  }, [scene.mographConfig, scene]);

  useEffect(() => {
    applyFrameTransformsAndRig(scene, timelineFrame);
  }, [scene, timelineFrame, selectedBoneId, selectedId, weightPaintMode, footLockEnabled, applyFrameTransformsAndRig]);

  // Motion Trails Overlay
  useEffect(() => {
    const threeScene = threeSceneRef.current;
    if (!threeScene) return;
    if (motionTrailRef.current) {
      threeScene.remove(motionTrailRef.current);
      motionTrailRef.current.geometry.dispose();
      (motionTrailRef.current.material as THREE.Material).dispose();
      motionTrailRef.current = null;
    }
    if (!motionTrailsEnabled || !selectedId) return;
    const obj = scene.objects[selectedId];
    if (!obj) return;

    const anim = scene.animation || { fps: 24, startFrame: 1, endFrame: 120, currentFrame: 1, keyframes: [] };
    const startF = anim.startFrame;
    const endF = Math.max(startF + 1, anim.endFrame);
    const step = Math.max(1, Math.floor((endF - startF) / 48));
    const points: THREE.Vector3[] = [];

    for (let f = startF; f <= endF; f += step) {
      const evaluated = evaluateObjectAtFrame(obj, scene, f);
      if (selectedBoneId && evaluated.bones && evaluated.bones.length > 0) {
        const evalBones = evaluateBoneHierarchy(evaluated.bones);
        const match = evalBones.find(eb => eb.bone.id === selectedBoneId);
        if (match) {
          const mat = new THREE.Matrix4().compose(
            new THREE.Vector3(...evaluated.transform.pos),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(...evaluated.transform.rot)),
            new THREE.Vector3(...evaluated.transform.scale)
          );
          points.push(match.headPos.clone().applyMatrix4(mat));
          continue;
        }
      }
      points.push(new THREE.Vector3(...evaluated.transform.pos));
    }

    if (points.length >= 2) {
      const trailGeo = new THREE.BufferGeometry().setFromPoints(points);
      const trailMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      trailLine.renderOrder = 995;
      threeScene.add(trailLine);
      motionTrailRef.current = trailLine;
    }

    return () => {
      if (motionTrailRef.current) {
        threeScene.remove(motionTrailRef.current);
        motionTrailRef.current.geometry.dispose();
        (motionTrailRef.current.material as THREE.Material).dispose();
        motionTrailRef.current = null;
      }
    };
  }, [motionTrailsEnabled, selectedId, selectedBoneId, scene]);

  // Sync Grid, 3D Cursor, TransformControls & Edit Mode Vertices
  useEffect(() => {
    if (gridRef.current) gridRef.current.visible = showGrid;
    if (cursorGroupRef.current) cursorGroupRef.current.position.set(...cursor3D);

    const gizmo = gizmoRef.current;
    const vGroup = vertexGroupRef.current;
    const vAnchor = vertexAnchorRef.current;
    if (!gizmo || !vGroup || !vAnchor) return;

    while (vGroup.children.length > 0) {
      const ch = vGroup.children[0];
      vGroup.remove(ch);
      if (ch instanceof THREE.Mesh) {
        ch.geometry.dispose();
        (ch.material as THREE.Material).dispose();
      }
    }

    const activeObj3d = selectedId ? objectMapRef.current.get(selectedId) : undefined;

    if (interactionMode === 'EDIT' && activeObj3d instanceof THREE.Mesh) {
      activeObj3d.add(vGroup);
      const clusters = extractVertexClusters(activeObj3d.geometry);
      setVertexClusters(clusters);

      const sphereGeo = new THREE.SphereGeometry(0.055, 10, 10);
      clusters.forEach(c => {
        const isSel = c.id === selectedVertexId;
        const sphereMat = new THREE.MeshBasicMaterial({ color: isSel ? 0x4169e1 : 0xe0a93b });
        const marker = new THREE.Mesh(sphereGeo.clone(), sphereMat);
        marker.position.set(...c.position);
        marker.userData.clusterId = c.id;
        vGroup.add(marker);
      });
      sphereGeo.dispose();

      if (selectedVertexId !== null) {
        const activeCluster = clusters.find(c => c.id === selectedVertexId);
        if (activeCluster) {
          const worldPt = activeObj3d.localToWorld(new THREE.Vector3(...activeCluster.position));
          vAnchor.position.copy(worldPt);
          gizmo.setMode('translate');
          gizmo.showX = transformAxisLock === 'none' || transformAxisLock === 'x';
          gizmo.showY = transformAxisLock === 'none' || transformAxisLock === 'y';
          gizmo.showZ = transformAxisLock === 'none' || transformAxisLock === 'z';
          gizmo.attach(vAnchor);
          return;
        }
      }
      gizmo.detach();
      return;
    }

    if (threeSceneRef.current) {
      threeSceneRef.current.add(vGroup);
    }

    if (!activeObj3d || activeTool === 'select' || activeTool === 'cursor' || modalTx) {
      gizmo.detach();
      return;
    }

    gizmo.setMode(activeTool === 'rotate' ? 'rotate' : activeTool === 'scale' ? 'scale' : 'translate');
    gizmo.showX = transformAxisLock === 'none' || transformAxisLock === 'x';
    gizmo.showY = transformAxisLock === 'none' || transformAxisLock === 'y';
    gizmo.showZ = transformAxisLock === 'none' || transformAxisLock === 'z';
    gizmo.setTranslationSnap(snapEnabled ? 0.5 : null);
    gizmo.setRotationSnap(snapEnabled ? THREE.MathUtils.degToRad(15) : null);
    gizmo.setScaleSnap(snapEnabled ? 0.1 : null);
    gizmo.attach(activeObj3d);
  }, [selectedId, activeTool, interactionMode, snapEnabled, showGrid, cursor3D, selectedVertexId, transformAxisLock, modalTx, scene]);

  // Select objects inside screen rectangle or circle
  const pickObjectsInScreenRegion = useCallback(
    (predicate: (sx: number, sy: number) => boolean) => {
      const container = containerRef.current;
      const cam = activeCamRef.current;
      if (!container || !cam) return;
      const rect = container.getBoundingClientRect();
      const proj = new THREE.Vector3();
      const matched: string[] = [];
      objectMapRef.current.forEach((obj3d, id) => {
        if (!obj3d.visible) return;
        obj3d.getWorldPosition(proj);
        proj.project(cam);
        if (proj.z > 1) return;
        const sx = ((proj.x + 1) * 0.5) * rect.width;
        const sy = ((-proj.y + 1) * 0.5) * rect.height;
        if (predicate(sx, sy)) matched.push(id);
      });
      if (matched.length > 0) {
        matched.forEach((id, idx) => selectObject(id, idx > 0));
      }
    },
    [selectObject]
  );

  // Ink Overlay Canvas
  useEffect(() => {
    const canvas = inkCanvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;
  }, [inkActive]);

  const drawInkPoint = (x: number, y: number, isStart: boolean) => {
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (inkTool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = 22;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 4;
    }
    if (isStart) {
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  };

  const clearInk = () => {
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const sendInkToMixie = () => {
    const renderer = rendererRef.current;
    const threeScene = threeSceneRef.current;
    const cam = activeCamRef.current;
    const inkCanvas = inkCanvasRef.current;
    if (!renderer || !threeScene || !cam || !inkCanvas) return;

    renderer.render(threeScene, cam);
    const merged = document.createElement('canvas');
    merged.width = inkCanvas.width;
    merged.height = inkCanvas.height;
    const ctx = merged.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(renderer.domElement, 0, 0, merged.width, merged.height);
    ctx.drawImage(inkCanvas, 0, 0);

    const dataUrl = merged.toDataURL('image/png');
    const b64 = dataUrl.split(',')[1];
    addAttachment({
      id: makeUuid(),
      kind: 'scribble',
      label: 'Rabisco no Viewport',
      mimeType: 'image/png',
      dataBase64: b64,
    });
    clearInk();
    setInkActive(false);
    pushToast('success', 'Rabisco anexado', 'Anotação enviada para o contexto do Assistente Motion.');
  };

  const importModelFile = async (file: File) => {
    try {
      const bundle = await parse3DModelFileBundle(file);
      if (bundle.parts.length === 0) {
        pushToast('warn', 'Arquivo vazio', 'Nenhuma malha encontrada no arquivo 3D.');
        return;
      }

      const baseModelName = file.name.replace(/\.[^.]+$/, '') || 'Modelo_3D';
      const summary = importModelBundleIntoScene(bundle, baseModelName);

      if (summary.rootSelectId) {
        setTimeout(() => {
          focusSelected();
        }, 60);
      }

      const animNote = summary.animFrames > 0 ? ` • ${summary.animFrames} frames de animação` : '';
      const rigNote =
        summary.autoRiggedCount > 0
          ? ' • Rigify Human + Idle aplicados'
          : summary.rigCount > 0
            ? ' • Armature detectada'
            : '';
      pushToast(
        'success',
        'Modelo 3D importado',
        `${summary.meshCount} malha(s) normalizada(s) com UVs, normais e materiais${rigNote}${animNote}.`
      );
    } catch (err) {
      pushToast('error', 'Erro ao importar 3D', err instanceof Error ? err.message : String(err));
    }
  };

  const renderPngCapture = () => {
    const [rw, rh] = scene.render.resolution;
    const url = captureViewport({ mode: 'material', width: rw, height: rh });
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${scene.name.replace(/\s+/g, '_')}_render.png`;
    a.click();
    pushToast('success', 'Render capturado', `${rw}×${rh} PNG salvo.`);
  };

  const selectedObj = selectedId ? scene.objects[selectedId] : undefined;
  const c4dSelectedObjects = React.useMemo(() => {
    if (!selectedId) return [];
    const obj = objectMapRef.current.get(selectedId);
    return obj ? [obj] : [];
  }, [selectedId]);

  const {
    activeChord,
    lastExecutedAction,
    isCtrlPressedRef,
    handleViewportPointerDown,
  } = useCinema4DShortcuts({
    cameraRef: activeCamRef,
    controlsRef: orbitRef,
    sceneRef: threeSceneRef,
    selectedObjects: c4dSelectedObjects,
    onChangeTransformMode: (mode) => {
      const gizmo = gizmoRef.current;
      if (!gizmo) return;
      if (mode === 'select') {
        gizmo.getHelper().visible = false;
        gizmo.enabled = false;
      } else {
        gizmo.getHelper().visible = Boolean(selectedId);
        gizmo.enabled = Boolean(selectedId);
        gizmo.setMode(mode);
      }
    },
    onChangeShading: (mode) => {
      if (threeSceneRef.current) applyViewportShading(threeSceneRef.current, mode);
    },
    onChangeCameraPreset: (preset) => {
      const cam = activeCamRef.current;
      const orbit = orbitRef.current;
      if (!cam || !orbit) return;
      const dist = cam.position.distanceTo(orbit.target) || 8;
      if (preset === 'perspective') cam.position.set(orbit.target.x + dist * 0.6, orbit.target.y + dist * 0.5, orbit.target.z + dist * 0.6);
      if (preset === 'top') cam.position.set(orbit.target.x, orbit.target.y + dist, orbit.target.z + 0.001);
      if (preset === 'right') cam.position.set(orbit.target.x + dist, orbit.target.y, orbit.target.z);
      if (preset === 'front') cam.position.set(orbit.target.x, orbit.target.y, orbit.target.z + dist);
      cam.lookAt(orbit.target);
      orbit.update();
    },
    onToggleQuadView: () => {
      window.dispatchEvent(new CustomEvent('nexus3d:toggle-quad-view'));
    },
    onMakeEditable: () => {
      c4dSelectedObjects.forEach(makeObjectEditable);
    },
    onGroupInNull: () => {
      if (threeSceneRef.current) groupObjectsInNull(threeSceneRef.current, c4dSelectedObjects);
    },
    onUngroup: () => {
      // Trigger ungroup via store action
      const store = useProjectStore.getState();
      store.ungroupSelected();
    },
    onResetPSR: () => {
      const store = useProjectStore.getState();
      if (store.selectedId) store.resetPSR(store.selectedId);
    },
    onDuplicate: () => {
      const store = useProjectStore.getState();
      store.duplicateSelected();
    },
    onInsertKeyframe: () => {
      const store = useProjectStore.getState();
      store.insertKeyframePSR();
    },
    onEasyEase: () => {
      const store = useProjectStore.getState();
      store.applyEasyEase();
    },
    onMeshCommand: (subKey) => {
      const activeObj = selectedId ? objectMapRef.current.get(selectedId) : undefined;
      if (activeObj instanceof THREE.Mesh) {
        executeC4DMeshCommand(subKey, activeObj);
      }
    },
    onSelectionCommand: (subKey) => {
      const activeObj = selectedId ? objectMapRef.current.get(selectedId) : undefined;
      if (activeObj instanceof THREE.Mesh) {
        const res = executeC4DSelectionCommand(subKey, activeObj, []);
        if (res) {
          window.dispatchEvent(new CustomEvent('nexus3d:vertex-selection-updated', { detail: res }));
        }
      }
    },
  });


  return (
    <div className="relative flex-1 flex flex-col bg-[#0C0C0D] overflow-hidden min-w-0 min-h-0" onPointerDownCapture={handleViewportPointerDown}>
      <ViewportShortcutHUD activeChord={activeChord} lastExecutedAction={lastExecutedAction} />
      {/* Slim Viewport Header */}
      <div className="h-9 px-2.5 bg-[#161617]/95 border-b border-[#414141]/45 flex items-center justify-between gap-2 text-xs z-20 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center bg-[#0C0C0D] rounded-[6px] p-0.5 border border-[#414141]/45">
            <button
              type="button"
              onClick={() => {
                setInteractionMode('OBJECT');
                setSelectedVertexId(null);
              }}
              className={`px-2 py-0.5 rounded-[4px] text-[11px] font-medium cursor-pointer ${
                interactionMode === 'OBJECT' ? 'bg-[#4169E1] text-white' : 'text-[#8A8A8A] hover:text-[#F2F2F2]'
              }`}
            >
              {isPt ? 'Objeto' : 'Object'}
            </button>
            <button
              type="button"
              disabled={!selectedObj || selectedObj.type !== 'MESH'}
              onClick={() => setInteractionMode(interactionMode === 'EDIT' ? 'OBJECT' : 'EDIT')}
              className={`px-2 py-0.5 rounded-[4px] text-[11px] font-medium cursor-pointer disabled:opacity-35 ${
                interactionMode === 'EDIT' ? 'bg-[#E0A93B] text-black' : 'text-[#8A8A8A] hover:text-[#F2F2F2]'
              }`}
            >
              {isPt ? 'Edição' : 'Edit'}
            </button>
          </div>

          {interactionMode === 'EDIT' && (
            <span className="px-1.5 py-0.5 rounded bg-[#4169E1]/20 text-[10px] font-mono text-[#93C5FD]">
              {editElementMode.toUpperCase()}
              {proportionalEdit ? ` • PROP:${proportionalFalloff}` : ''}
            </span>
          )}

          {/* Add Menu */}
          <div className="relative">
            <Button size="xs" variant="secondary" onClick={() => setAddMenuOpen(o => !o)}>
              <Plus className="w-3.5 h-3.5 text-[#4169E1]" />
              {!compact && <span>{isPt ? 'Adicionar' : 'Add'}</span>}
            </Button>
            {addMenuOpen && (
              <div
                onMouseLeave={() => setAddMenuOpen(false)}
                className="absolute left-0 top-8 w-44 mixar-glass rounded-[10px] p-1 z-40 space-y-0.5"
              >
                {(
                  [
                    ['cube', 'Cubo'],
                    ['sphere', 'Esfera'],
                    ['cylinder', 'Cilindro'],
                    ['cone', 'Cone'],
                    ['torus', 'Torus'],
                    ['plane', 'Plano'],
                    ['monkey', 'Poliedro'],
                  ] as [PrimitiveKind, string][]
                ).map(([kind, label]) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      addPrimitiveObject(kind);
                      setAddMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1 rounded-[6px] text-xs text-[#F2F2F2] hover:bg-[#4169E1]/25 cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
                <div className="border-t border-[#414141]/40 my-1" />
                <button
                  type="button"
                  onClick={() => {
                    addLightObject('point');
                    setAddMenuOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-1 rounded-[6px] text-xs text-[#BDBDBD] hover:bg-[#4169E1]/25 cursor-pointer"
                >
                  Luz Pontual
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addEmptyObject();
                    setAddMenuOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-1 rounded-[6px] text-xs text-[#BDBDBD] hover:bg-[#4169E1]/25 cursor-pointer"
                >
                  Grupo Empty
                </button>
              </div>
            )}
          </div>

          <IconButton onClick={undo} disabled={undoCount === 0} label="Desfazer (Ctrl+Z)">
            <Undo2 className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton onClick={redo} disabled={redoCount === 0} label="Refazer (Ctrl+Shift+Z)">
            <Redo2 className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton onClick={focusSelected} label="Focar seleção (F / Numpad .)">
            <Focus className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton active={isolatedIds !== null} onClick={toggleIsolateSelected} label="Vista Local / Isolar (/)">
            <EyeOff className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton active={xrayMode} onClick={toggleXrayMode} label="Modo X-Ray (Alt+Z)">
            <Eye className="w-3.5 h-3.5" />
          </IconButton>
          {selectedObj?.rig && (
            <IconButton
              active={selectedObj.rig.showBones}
              onClick={() => toggleRigVisibility(selectedObj.id)}
              label="Mostrar / Ocultar Ossos da Armature"
            >
              <Bone className="w-3.5 h-3.5" />
            </IconButton>
          )}
        </div>

        {/* Right viewport tools */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden lg:flex items-center bg-[#0C0C0D] rounded-[6px] p-0.5 border border-[#414141]/45 text-[10px]">
            {(['SOLID', 'WIREFRAME', 'MATERIAL', 'RENDERED'] as const).map(mode => (
              <button
                key={mode}
                type="button"
                onClick={() => setShadingMode(mode)}
                className={`px-1.5 py-0.5 rounded-[4px] cursor-pointer ${
                  shadingMode === mode ? 'bg-[#262629] text-[#4169E1] font-semibold' : 'text-[#8A8A8A] hover:text-[#F2F2F2]'
                }`}
              >
                {compact ? mode.slice(0, 3) : mode}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleOrtho}
            title="Alternar Ortográfica / Perspectiva (Numpad 5)"
            className={`px-1.5 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
              isOrtho
                ? 'bg-[#4169E1]/25 border-[#4169E1]/60 text-white'
                : 'bg-[#0C0C0D] border-[#414141]/45 text-[#8A8A8A] hover:text-white'
            }`}
          >
            {isOrtho ? 'ORT' : 'PER'}
          </button>

          <IconButton active={showGrid} onClick={() => setShowGrid(!showGrid)} label="Mostrar Grade">
            <GridIcon className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton active={snapEnabled} onClick={() => setSnapEnabled(!snapEnabled)} label="Snap na Grade">
            <Compass className="w-3.5 h-3.5" />
          </IconButton>
          <Button size="xs" variant="primary" onClick={renderPngCapture} title="Renderizar Imagem (F12)">
            <Camera className="w-3 h-3" />
            {!compact && <span>Render</span>}
          </Button>
        </div>
      </div>

      {/* Main Open 3D Canvas Area */}
      <div
        className={`relative flex-1 min-h-0 ${dragOverFile ? 'ring-2 ring-inset ring-[#4169E1]' : ''}`}
        onDragOver={e => {
          e.preventDefault();
          if (!dragOverFile) setDragOverFile(true);
        }}
        onDragLeave={() => setDragOverFile(false)}
        onDrop={async e => {
          e.preventDefault();
          setDragOverFile(false);
          const f = e.dataTransfer.files?.[0];
          if (f) await importModelFile(f);
        }}
      >
        <div ref={containerRef} className="w-full h-full" />

        {dragOverFile && (
          <div className="pointer-events-none absolute inset-3 rounded-[12px] border-2 border-dashed border-[#4169E1] bg-[#4169E1]/10 flex items-center justify-center z-30 text-xs font-medium text-[#F2F2F2]">
            Solte aqui o arquivo .GLB, .GLTF, .FBX ou .OBJ para importar na cena
          </div>
        )}

        {contextLost && (
          <div className="absolute inset-0 bg-[#0C0C0D]/90 flex items-center justify-center z-30 text-xs text-[#BDBDBD]">
            Contexto WebGL perdido. Restaurando visualização...
          </div>
        )}

        {/* Box Select Overlay (B) */}
        {selectMode === 'box' && (
          <div
            className="absolute inset-0 z-28 cursor-crosshair"
            onPointerDown={e => {
              if (e.button === 2) {
                setSelectMode(null);
                setBoxDrag(null);
                return;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const y = e.clientY - rect.top;
              setBoxDrag({ x0: x, y0: y, x1: x, y1: y });
            }}
            onPointerMove={e => {
              if (!boxDrag) return;
              const rect = e.currentTarget.getBoundingClientRect();
              setBoxDrag(d => (d ? { ...d, x1: e.clientX - rect.left, y1: e.clientY - rect.top } : null));
            }}
            onPointerUp={() => {
              if (boxDrag) {
                const minX = Math.min(boxDrag.x0, boxDrag.x1);
                const maxX = Math.max(boxDrag.x0, boxDrag.x1);
                const minY = Math.min(boxDrag.y0, boxDrag.y1);
                const maxY = Math.max(boxDrag.y0, boxDrag.y1);
                pickObjectsInScreenRegion((sx, sy) => sx >= minX && sx <= maxX && sy >= minY && sy <= maxY);
              }
              setBoxDrag(null);
              setSelectMode(null);
            }}
            onContextMenu={e => {
              e.preventDefault();
              setBoxDrag(null);
              setSelectMode(null);
            }}
          >
            {boxDrag && (
              <div
                style={{
                  left: Math.min(boxDrag.x0, boxDrag.x1),
                  top: Math.min(boxDrag.y0, boxDrag.y1),
                  width: Math.abs(boxDrag.x1 - boxDrag.x0),
                  height: Math.abs(boxDrag.y1 - boxDrag.y0),
                }}
                className="absolute border border-dashed border-[#4169E1] bg-[#4169E1]/15 pointer-events-none"
              />
            )}
            <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-[#0C0C0D]/90 border border-[#4169E1]/50 text-[11px] font-mono text-[#F2F2F2]">
              Seleção por Caixa (B) • Arraste ou Esc
            </div>
          </div>
        )}

        {/* Circle Brush Select Overlay (C) */}
        {selectMode === 'circle' && (
          <div
            className="absolute inset-0 z-28 cursor-none"
            onPointerMove={e => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const y = e.clientY - rect.top;
              setCircleHud(h => ({ ...h, x, y }));
              if (e.buttons === 1) {
                pickObjectsInScreenRegion((sx, sy) => Math.hypot(sx - x, sy - y) <= circleHud.r);
              }
            }}
            onPointerDown={e => {
              if (e.button === 2) {
                setSelectMode(null);
                return;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const y = e.clientY - rect.top;
              pickObjectsInScreenRegion((sx, sy) => Math.hypot(sx - x, sy - y) <= circleHud.r);
            }}
            onWheel={e => {
              e.stopPropagation();
              setCircleHud(h => ({ ...h, r: Math.max(16, Math.min(180, h.r - Math.sign(e.deltaY) * 8)) }));
            }}
            onContextMenu={e => {
              e.preventDefault();
              setSelectMode(null);
            }}
          >
            <div
              style={{
                left: circleHud.x - circleHud.r,
                top: circleHud.y - circleHud.r,
                width: circleHud.r * 2,
                height: circleHud.r * 2,
              }}
              className="absolute rounded-full border-2 border-dashed border-[#4169E1] bg-[#4169E1]/10 pointer-events-none"
            />
            <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-[#0C0C0D]/90 border border-[#4169E1]/50 text-[11px] font-mono text-[#F2F2F2]">
              Seleção Circular (C) • Raio {circleHud.r}px • Scroll redimensiona • Esc sai
            </div>
          </div>
        )}

        {/* Slim Left Tool Shelf (T to toggle) */}
        {toolbarVisible && (
          <div className="absolute left-2.5 top-2.5 flex flex-col gap-1 p-1 rounded-[10px] bg-[#161617]/92 border border-[#414141]/55 z-20">
            <IconButton active={activeTool === 'select'} onClick={() => setActiveTool('select')} label="Selecionar">
              <MousePointer className="w-4 h-4" />
            </IconButton>
            <IconButton active={activeTool === 'cursor'} onClick={() => setActiveTool('cursor')} label="Cursor 3D">
              <Crosshair className="w-4 h-4" />
            </IconButton>
            <div className="h-px bg-[#414141]/40 my-0.5" />
            <IconButton active={activeTool === 'translate'} onClick={() => setActiveTool('translate')} label="Mover (G)">
              <Move className="w-4 h-4" />
            </IconButton>
            <IconButton active={activeTool === 'rotate'} onClick={() => setActiveTool('rotate')} label="Rotacionar (R)">
              <RotateCw className="w-4 h-4" />
            </IconButton>
            <IconButton active={activeTool === 'scale'} onClick={() => setActiveTool('scale')} label="Escalar (S)">
              <Maximize2 className="w-4 h-4" />
            </IconButton>
            <div className="h-px bg-[#414141]/40 my-0.5" />
            <IconButton
              active={inkActive}
              onClick={() => setInkActive(v => !v)}
              label="Rabiscar sobre viewport para o Assistente Motion"
            >
              <Pencil className="w-4 h-4" />
            </IconButton>
          </div>
        )}

        {/* Camera View Preset Buttons */}
        <div className="absolute right-2.5 top-2.5 flex items-center gap-1 p-1 rounded-[8px] bg-[#161617]/88 border border-[#414141]/45 text-[10px] font-mono z-20">
          {(['front', 'right', 'top', 'iso'] as const).map(p => (
            <button
              key={p}
              type="button"
              data-testid={`viewport-camera-${p}`}
              aria-label={`Vista ${p}`}
              onClick={() => setCameraPreset(p)}
              className="px-1.5 py-0.5 rounded text-[#BDBDBD] hover:text-white hover:bg-white/10 uppercase cursor-pointer"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Active Modal Transform HUD Badge */}
        {modalTx && (
          <div className="absolute bottom-3 left-3 z-30 px-3 py-1.5 rounded-[8px] bg-[#0C0C0D]/95 border border-[#4169E1] text-[11px] font-mono text-white shadow-xl">
            {modalTx.tool === 'translate' ? 'Mover (G)' : modalTx.tool === 'rotate' ? (modalTx.freeTrackball ? 'Trackball (R+R)' : 'Girar (R)') : 'Escala (S)'}
            {modalTx.axis !== 'none' && <span className="text-[#4169E1]"> • Eixo: {modalTx.axis.toUpperCase()}</span>}
            {modalTx.numericStr && <span className="text-[#E0A93B]"> • {modalTx.numericStr}</span>}
            <span className="text-[#8A8A8A]"> • [X/Y/Z • Num • Enter/Esc]</span>
          </div>
        )}

        {/* Active Walk Mode HUD Badge */}
        {walkMode && (
          <div className="absolute bottom-3 right-3 z-30 px-3 py-1.5 rounded-[8px] bg-[#0C0C0D]/95 border border-[#4169E1] text-[11px] font-mono text-white">
            Walk / Fly Mode • WASD Mover • Q/E Subir/Descer • Esc Sair
          </div>
        )}

        {/* Ink / Scribble Overlay Canvas */}
        {inkActive && (
          <>
            <canvas
              ref={inkCanvasRef}
              onPointerDown={e => {
                isDrawingInkRef.current = true;
                const rect = e.currentTarget.getBoundingClientRect();
                drawInkPoint(e.clientX - rect.left, e.clientY - rect.top, true);
              }}
              onPointerMove={e => {
                if (!isDrawingInkRef.current) return;
                const rect = e.currentTarget.getBoundingClientRect();
                drawInkPoint(e.clientX - rect.left, e.clientY - rect.top, false);
              }}
              onPointerUp={() => {
                isDrawingInkRef.current = false;
              }}
              className="absolute inset-0 z-25 cursor-crosshair"
            />
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#161617]/95 border border-[#4169E1]/50 shadow-xl">
              <button
                type="button"
                onClick={() => setInkTool('pen')}
                className={`p-1 rounded-full cursor-pointer ${inkTool === 'pen' ? 'bg-[#4169E1] text-white' : 'text-[#BDBDBD]'}`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setInkTool('eraser')}
                className={`p-1 rounded-full cursor-pointer ${inkTool === 'eraser' ? 'bg-[#4169E1] text-white' : 'text-[#BDBDBD]'}`}
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
              {['#4169E1', '#E0A93B', '#E5484D', '#3B82F6', '#FFFFFF'].map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setInkColor(c);
                    setInkTool('pen');
                  }}
                  className={`w-4 h-4 rounded-full border cursor-pointer ${
                    inkColor === c ? 'border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <button type="button" onClick={clearInk} className="p-1 text-[#BDBDBD] hover:text-[#E5484D] cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <Button size="xs" variant="primary" onClick={sendInkToMixie}>
                <Check className="w-3 h-3" />
                <span>Enviar p/ Assistente</span>
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};





