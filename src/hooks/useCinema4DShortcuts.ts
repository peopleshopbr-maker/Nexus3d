import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type ShadingMode = 'shaded' | 'shaded-wireframe' | 'wireframe';
export type CameraPreset = 'perspective' | 'top' | 'right' | 'front';
export type TransformMode = 'select' | 'translate' | 'scale' | 'rotate';
export type ChordPrefix = 'n' | 'm' | 'u' | null;

interface CameraSnapshot {
  position: THREE.Vector3;
  target: THREE.Vector3;
  zoom: number;
}

export interface UseC4DShortcutsProps {
  cameraRef: React.MutableRefObject<THREE.Camera | null>;
  controlsRef: React.MutableRefObject<OrbitControls | null>;
  sceneRef: React.MutableRefObject<THREE.Scene | null>;
  selectedObjects: THREE.Object3D[];
  onChangeTransformMode: (mode: TransformMode) => void;
  onChangeShading: (mode: ShadingMode) => void;
  onChangeCameraPreset: (preset: CameraPreset) => void;
  onToggleQuadView: () => void;
  onMakeEditable: () => void;
  onGroupInNull: () => void;
  onUngroup: () => void;
  onResetPSR: () => void;
  onDuplicate: () => void;
  onInsertKeyframe: () => void;
  onEasyEase: () => void;
  onMeshCommand?: (subKey: string) => void;
  onSelectionCommand?: (subKey: string) => void;
}

export function useCinema4DShortcuts({
  cameraRef,
  controlsRef,
  sceneRef,
  selectedObjects,
  onChangeTransformMode,
  onChangeShading,
  onChangeCameraPreset,
  onToggleQuadView,
  onMakeEditable,
  onGroupInNull,
  onUngroup,
  onResetPSR,
  onDuplicate,
  onInsertKeyframe,
  onEasyEase,
  onMeshCommand,
  onSelectionCommand,
}: UseC4DShortcutsProps) {
  const [activeChord, setActiveChord] = useState<ChordPrefix>(null);
  const [lastExecutedAction, setLastExecutedAction] = useState<string | null>(null);

  const heldNavKey = useRef<'1' | '2' | '3' | null>(null);
  const activeChordRef = useRef<ChordPrefix>(null);
  const chordTimeout = useRef<number | null>(null);
  const feedbackTimeout = useRef<number | null>(null);
  const cameraHistory = useRef<CameraSnapshot[]>([]);
  const lastTool = useRef<TransformMode>('translate');
  const currentTool = useRef<TransformMode>('translate');
  const isCtrlPressed = useRef<boolean>(false);

  const triggerFeedback = useCallback((label: string) => {
    setLastExecutedAction(label);
    if (feedbackTimeout.current) window.clearTimeout(feedbackTimeout.current);
    feedbackTimeout.current = window.setTimeout(() => {
      setLastExecutedAction(null);
    }, 1200);
  }, []);

  const pushCameraHistory = useCallback(() => {
    const camera = cameraRef.current as THREE.PerspectiveCamera | THREE.OrthographicCamera | null;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    const last = cameraHistory.current[cameraHistory.current.length - 1];
    if (
      last &&
      last.position.distanceToSquared(camera.position) < 1e-4 &&
      last.target.distanceToSquared(controls.target) < 1e-4
    ) {
      return;
    }
    cameraHistory.current.push({
      position: camera.position.clone(),
      target: controls.target.clone(),
      zoom: camera.zoom,
    });
    if (cameraHistory.current.length > 30) cameraHistory.current.shift();
  }, [cameraRef, controlsRef]);

  const undoCamera = useCallback(() => {
    const camera = cameraRef.current as THREE.PerspectiveCamera | THREE.OrthographicCamera | null;
    const controls = controlsRef.current;
    if (!camera || !controls || cameraHistory.current.length === 0) return;

    const prev = cameraHistory.current.pop();
    if (!prev) return;
    camera.position.copy(prev.position);
    controls.target.copy(prev.target);
    camera.zoom = prev.zoom;
    camera.updateProjectionMatrix();
    controls.update();
    triggerFeedback('Desfazer Câmera (Shift+Ctrl+Z)');
  }, [cameraRef, controlsRef, triggerFeedback]);

  const frameObjects = useCallback(
    (targets: THREE.Object3D[], label: string) => {
      const camera = cameraRef.current as THREE.PerspectiveCamera | THREE.OrthographicCamera | null;
      const controls = controlsRef.current;
      if (!camera || !controls || targets.length === 0) return;
      pushCameraHistory();

      const box = new THREE.Box3();
      targets.forEach((obj) => box.expandByObject(obj));
      if (box.isEmpty()) return;

      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.5);

      const direction = new THREE.Vector3()
        .subVectors(camera.position, controls.target)
        .normalize();

      const fov = camera instanceof THREE.PerspectiveCamera ? (camera.fov * Math.PI) / 180 : 0.8;
      const distance = Math.abs(maxDim / (2 * Math.tan(fov / 2))) * 1.6;

      controls.target.copy(center);
      camera.position.copy(center).addScaledVector(direction, distance);
      controls.update();
      triggerFeedback(label);
    },
    [cameraRef, controlsRef, pushCameraHistory, triggerFeedback]
  );

  const updateOrbitMouseMapping = useCallback(
    (navKey: '1' | '2' | '3' | null) => {
      const controls = controlsRef.current;
      if (!controls) return;
      if (navKey === '1') {
        controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
      } else if (navKey === '2') {
        controls.mouseButtons.LEFT = THREE.MOUSE.DOLLY;
      } else if (navKey === '3') {
        controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      } else {
        controls.mouseButtons.LEFT = -1 as unknown as THREE.MOUSE;
      }
    },
    [controlsRef]
  );

  const handleViewportPointerDown = useCallback(
    (e: React.PointerEvent) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const scene = sceneRef.current;
      if (!camera || !controls || !scene) return;

      if (selectedObjects.length === 0) {
        const rect = e.currentTarget.getBoundingClientRect();
        const mouse = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );

        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(mouse, camera);
        const hits = raycaster
          .intersectObjects(scene.children, true)
          .filter((hit) => hit.object instanceof THREE.Mesh && !hit.object.userData.isHelper);

        if (hits.length > 0) {
          controls.target.copy(hits[0].point);
          controls.update();
        }
      } else {
        const box = new THREE.Box3();
        selectedObjects.forEach((obj) => box.expandByObject(obj));
        if (!box.isEmpty()) {
          box.getCenter(controls.target);
          controls.update();
        }
      }
    },
    [cameraRef, controlsRef, sceneRef, selectedObjects]
  );

  useEffect(() => {
    const isInputFocused = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable;
    };

    const clearChord = () => {
      activeChordRef.current = null;
      setActiveChord(null);
      if (chordTimeout.current) window.clearTimeout(chordTimeout.current);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control') isCtrlPressed.current = true;
      if (isInputFocused(e)) return;

      const key = e.key.toLowerCase();

      if (e.ctrlKey && e.shiftKey && key === 'z') {
        e.preventDefault();
        undoCamera();
        return;
      }

      if (e.ctrlKey && ['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(key)) {
        return;
      }

      if (key === 'escape' && activeChordRef.current) {
        clearChord();
        return;
      }

      if (activeChordRef.current) {
        const prefix = activeChordRef.current;
        clearChord();
        e.preventDefault();

        if (prefix === 'n') {
          if (key === 'a') { onChangeShading('shaded'); triggerFeedback('Sombreamento: Gouraud (N~A)'); }
          if (key === 'b') { onChangeShading('shaded-wireframe'); triggerFeedback('Sombreamento: Gouraud + Linhas (N~B)'); }
          if (key === 'e') { onChangeShading('wireframe'); triggerFeedback('Sombreamento: Linhas (N~E)'); }
        } else if (prefix === 'm') {
          onMeshCommand?.(key);
          triggerFeedback(`Modelagem: M~${key.toUpperCase()}`);
        } else if (prefix === 'u') {
          onSelectionCommand?.(key);
          triggerFeedback(`Seleção: U~${key.toUpperCase()}`);
        }
        return;
      }

      if (!e.ctrlKey && !e.altKey && !e.metaKey && (key === 'n' || key === 'm' || key === 'u')) {
        activeChordRef.current = key;
        setActiveChord(key);
        chordTimeout.current = window.setTimeout(clearChord, 2000);
        return;
      }

      if (!e.ctrlKey && !e.altKey && (key === '1' || key === '2' || key === '3')) {
        if (heldNavKey.current !== key) {
          heldNavKey.current = key;
          pushCameraHistory();
          updateOrbitMouseMapping(key);
        }
        return;
      }

      if (e.key === 'F1') { e.preventDefault(); pushCameraHistory(); onChangeCameraPreset('perspective'); triggerFeedback('Câmera: Perspectiva (F1)'); return; }
      if (e.key === 'F2') { e.preventDefault(); pushCameraHistory(); onChangeCameraPreset('top'); triggerFeedback('Câmera: Topo (F2)'); return; }
      if (e.key === 'F3') { e.preventDefault(); pushCameraHistory(); onChangeCameraPreset('right'); triggerFeedback('Câmera: Direita (F3)'); return; }
      if (e.key === 'F4') { e.preventDefault(); pushCameraHistory(); onChangeCameraPreset('front'); triggerFeedback('Câmera: Frontal (F4)'); return; }
      if (e.key === 'F5') { e.preventDefault(); onToggleQuadView(); triggerFeedback('Alternar 4 Vistas (F5)'); return; }

      if (key === 's' && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        frameObjects(selectedObjects, 'Focar Seleção (S)');
        return;
      }
      if (key === 'h' && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        const scene = sceneRef.current;
        if (scene) {
          const visibleMeshes: THREE.Object3D[] = [];
          scene.traverse((obj) => {
            if (obj instanceof THREE.Mesh && obj.visible && !obj.userData.isHelper) {
              visibleMeshes.push(obj);
            }
          });
          frameObjects(visibleMeshes, 'Focar Tudo (H)');
        }
        return;
      }

      if (!e.ctrlKey && !e.altKey) {
        if (key === 'e') {
          lastTool.current = currentTool.current;
          currentTool.current = 'translate';
          onChangeTransformMode('translate');
          triggerFeedback('Mover (E)');
        } else if (key === 't') {
          lastTool.current = currentTool.current;
          currentTool.current = 'scale';
          onChangeTransformMode('scale');
          triggerFeedback('Escalar (T)');
        } else if (key === 'r') {
          lastTool.current = currentTool.current;
          currentTool.current = 'rotate';
          onChangeTransformMode('rotate');
          triggerFeedback('Rotacionar (R)');
        } else if (e.code === 'Space') {
          e.preventDefault();
          const next = currentTool.current === 'select' ? lastTool.current : 'select';
          lastTool.current = currentTool.current;
          currentTool.current = next;
          onChangeTransformMode(next);
          triggerFeedback(`Ferramenta: ${next === 'select' ? 'Seleção' : 'Transformação'}`);
        } else if (key === 'c') {
          e.preventDefault();
          onMakeEditable();
          triggerFeedback('Tornar Editável (C)');
        }
      }

      if (e.altKey && key === 'g') {
        e.preventDefault();
        onGroupInNull();
        triggerFeedback('Agrupar em Null (Alt+G)');
      }

      if (e.shiftKey && key === 'g') {
        e.preventDefault();
        onUngroup?.();
        triggerFeedback('Desagrupar (Shift+G)');
      }

      if (e.altKey && key === 'r') {
        e.preventDefault();
        onResetPSR?.();
        triggerFeedback('Resetar PSR (Alt+R)');
      }

      if (e.ctrlKey && key === 'd') {
        e.preventDefault();
        onDuplicate?.();
        triggerFeedback('Duplicar (Ctrl+D)');
      }

      if (e.key === 'F9') {
        e.preventDefault();
        onEasyEase?.();
        triggerFeedback('Easy Ease / Suavizar Curva (F9)');
      }

      if (key === 'k' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        onInsertKeyframe?.();
        triggerFeedback('Gravar Keyframe PSR (K)');
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control') isCtrlPressed.current = false;
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        heldNavKey.current = null;
        updateOrbitMouseMapping(null);
      }
    };

    const handleBlur = () => {
      isCtrlPressed.current = false;
      heldNavKey.current = null;
      updateOrbitMouseMapping(null);
      clearChord();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      clearChord();
    };
  }, [
    cameraRef,
    controlsRef,
    sceneRef,
    selectedObjects,
    undoCamera,
    frameObjects,
    pushCameraHistory,
    updateOrbitMouseMapping,
    triggerFeedback,
    onChangeTransformMode,
    onChangeShading,
    onChangeCameraPreset,
    onToggleQuadView,
    onMakeEditable,
    onGroupInNull,
    onUngroup,
    onResetPSR,
    onDuplicate,
    onInsertKeyframe,
    onEasyEase,
    onMeshCommand,
    onSelectionCommand,
  ]);

  return {
    activeChord,
    lastExecutedAction,
    isCtrlPressedRef: isCtrlPressed,
    handleViewportPointerDown,
  };
}
