import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ViewHelper } from 'three/addons/helpers/ViewHelper.js';
import { Box, Camera, Download, Lightbulb, Upload, Video, Bone, Plus, Sparkles, Image as ImageIcon } from 'lucide-react';
import { Button } from '../../components/ui';
import { useI18n } from '../../i18n/I18nContext';
import {
  TheatreProject,
  TheatreSheet,
  easingFromPreset,
  types,
  type ProjectState,
  type TheatreSheetObject,
} from '../core/AnimationEngine';
import { useTheatreRevision } from '../hooks/useTheatreObject';
import { PropertyInspector } from './PropertyInspector';
import { SequenceTimeline } from './SequenceTimeline';
import { useProjectStore, getActiveScene } from '../../store/projectStore';
import { registerActiveMotionStudio, syncSceneObjectsToMotionSheet } from '../motionStudioBridge';
import { buildBufferGeometryFromSpec, buildStandardMaterialFromSpec } from '../../lib/threeMeshBuilder';

const vec3Schema = (min: number, max: number, precision = 2) =>
  types.compound({
    x: types.number({ min, max, precision }),
    y: types.number({ min, max, precision }),
    z: types.number({ min, max, precision }),
  });

const CUBE_SCHEMA = {
  position: vec3Schema(-8, 8),
  rotation: vec3Schema(-Math.PI, Math.PI, 3),
  scale: vec3Schema(0.1, 4),
  color: types.rgba(),
};

const SPHERE_SCHEMA = {
  position: vec3Schema(-8, 8),
  scale: vec3Schema(0.1, 4),
  color: types.rgba(),
};

const LIGHT_SCHEMA = {
  intensity: types.number({ min: 0, max: 5, precision: 2 }),
  color: types.rgba(),
};

const CAMERA_SCHEMA = {
  position: vec3Schema(-10, 10),
  fov: types.number({ min: 20, max: 90, precision: 1 }),
};

function seedDemoAnimation(sheet: TheatreSheet, targets: Map<string, unknown>): void {
  const easeInOut = easingFromPreset('easeInOut');
  const smooth = easingFromPreset('smooth');
  const linear = easingFromPreset('linear');

  const cube = sheet.getObject('Cube');
  cube?.upsertKeyframe('position.x', 0, -3, easeInOut);
  cube?.upsertKeyframe('position.x', 2, 3, easeInOut);
  cube?.upsertKeyframe('position.x', 4, -3, easeInOut);
  cube?.upsertKeyframe('position.x', 6, -3, linear);
  cube?.upsertKeyframe('position.y', 0, 1.4, easeInOut);
  cube?.upsertKeyframe('position.y', 1, 2.6, easeInOut);
  cube?.upsertKeyframe('position.y', 2, 1.4, easeInOut);
  cube?.upsertKeyframe('position.y', 3, 2.6, easeInOut);
  cube?.upsertKeyframe('position.y', 4, 1.4, easeInOut);
  cube?.upsertKeyframe('position.y', 5, 2.6, easeInOut);
  cube?.upsertKeyframe('position.y', 6, 1.4, linear);
  cube?.upsertKeyframe('rotation.y', 0, 0, linear);
  cube?.upsertKeyframe('rotation.y', 6, Math.PI * 2, linear);
  cube?.upsertKeyframe('color', 0, { r: 0.29, g: 0.55, b: 0.96, a: 1 }, smooth);
  cube?.upsertKeyframe('color', 3, { r: 0.93, g: 0.42, b: 0.22, a: 1 }, smooth);
  cube?.upsertKeyframe('color', 6, { r: 0.29, g: 0.55, b: 0.96, a: 1 }, linear);

  const sphere = sheet.getObject('Sphere');
  sphere?.upsertKeyframe('position.y', 0, 2.8, easeInOut);
  sphere?.upsertKeyframe('position.y', 1.5, 1.2, easeInOut);
  sphere?.upsertKeyframe('position.y', 3, 2.8, easeInOut);
  sphere?.upsertKeyframe('position.y', 4.5, 1.2, easeInOut);
  sphere?.upsertKeyframe('position.y', 6, 2.8, linear);
  sphere?.upsertKeyframe('scale.x', 0, 1, easeInOut);
  sphere?.upsertKeyframe('scale.x', 3, 1.4, easeInOut);
  sphere?.upsertKeyframe('scale.x', 6, 1, linear);
  sphere?.upsertKeyframe('scale.y', 0, 1, easeInOut);
  sphere?.upsertKeyframe('scale.y', 3, 1.4, easeInOut);
  sphere?.upsertKeyframe('scale.y', 6, 1, linear);
  sphere?.upsertKeyframe('scale.z', 0, 1, easeInOut);
  sphere?.upsertKeyframe('scale.z', 3, 1.4, easeInOut);
  sphere?.upsertKeyframe('scale.z', 6, 1, linear);
  sphere?.upsertKeyframe('color', 0, { r: 0.31, g: 0.79, b: 0.83, a: 1 }, smooth);
  sphere?.upsertKeyframe('color', 3, { r: 0.73, g: 0.61, b: 1, a: 1 }, smooth);
  sphere?.upsertKeyframe('color', 6, { r: 0.31, g: 0.79, b: 0.83, a: 1 }, linear);

  const light = sheet.getObject('KeyLight');
  light?.upsertKeyframe('intensity', 0, 1.4, smooth);
  light?.upsertKeyframe('intensity', 2, 2.8, smooth);
  light?.upsertKeyframe('intensity', 4, 1.4, smooth);
  light?.upsertKeyframe('intensity', 6, 1.4, linear);

  const camera = sheet.getObject('Camera');
  camera?.upsertKeyframe('position.x', 0, -5, easeInOut);
  camera?.upsertKeyframe('position.x', 3, 5, easeInOut);
  camera?.upsertKeyframe('position.x', 6, -5, linear);
  camera?.upsertKeyframe('fov', 0, 45, easeInOut);
  camera?.upsertKeyframe('fov', 2, 62, easeInOut);
  camera?.upsertKeyframe('fov', 4, 45, easeInOut);
  camera?.upsertKeyframe('fov', 6, 45, linear);

  void targets;
  sheet.seek(0);
}

interface DemoSceneRefs {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: TransformControls;
  meshes: Map<string, THREE.Object3D>;
  targets: Map<string, unknown>;
}

export interface StudioWorkspaceProps { activeMode?: 'theatre' | 'cena' | 'rigging' | 'assets'; }
export const StudioWorkspace: React.FC<StudioWorkspaceProps> = ({ activeMode = 'theatre' }) => {
  const { t } = useI18n();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const refsRef = useRef<DemoSceneRefs | null>(null);
  const [selectedName, setSelectedName] = useState<string>('Cube');
  const [autoKey, setAutoKey] = useState(false);
  const [loop, setLoop] = useState(true);
  const [ready, setReady] = useState(false);

  const storeProject = useProjectStore(s => s.project);
  const activeScene = getActiveScene(storeProject);
  const project = useMemo(() => new TheatreProject('nexus-motion-studio'), []);
  const sheet = useMemo(() => project.sheet('Sequence', { length: 6, fps: 30 }), [project]);
  useTheatreRevision(sheet);

  useEffect(() => {
    registerActiveMotionStudio(project, sheet);
    syncSceneObjectsToMotionSheet(sheet, activeScene.objects);

    const refs = refsRef.current;
    if (!refs || !ready) return;

    const defaultDemoNames = new Set(['Mixar_Core_Cube', 'Cyber_Sphere', 'Mixie_Ico', 'Key_Light', 'Main_Camera']);
    Object.values(activeScene.objects).forEach(obj => {
      if (!obj || obj.type !== 'MESH' || !obj.visible) return;
      if (defaultDemoNames.has(obj.name) && !obj.rig) return;

      const label = obj.rig ? obj.name + ' [Rig]' : obj.name;
      let mesh = refs.meshes.get(label) as THREE.Mesh | undefined;
      if (!mesh) {
        const geo = buildBufferGeometryFromSpec(obj);
        const matSpec = obj.materialId ? activeScene.materials[obj.materialId] : undefined;
        const hasVC = Boolean(obj.geometry?.colors && obj.geometry.colors.length > 0);
        const mat = buildStandardMaterialFromSpec(matSpec, { hasVertexColors: hasVC });
        mesh = new THREE.Mesh(geo, mat);
        mesh.name = label;
        mesh.position.set(...obj.transform.pos);
        mesh.rotation.set(...obj.transform.rot);
        mesh.scale.set(...obj.transform.scale);
        refs.scene.add(mesh);
        refs.meshes.set(label, mesh);

        const target = { position: mesh.position, rotation: mesh.rotation, scale: mesh.scale };
        refs.targets.set(label, target);
        const handle = sheet.getObject(label);
        if (handle) {
          handle.bindTarget(target);
          handle.applyToTarget();
        }
        setSelectedName(label);
      }
    });
  }, [project, sheet, activeScene.objects, activeScene.materials, ready]);

  /* Cena Three.js + registro dos Sheet Objects */
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.autoClear = false;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a1119);

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(-5, 4, 8);
    camera.lookAt(0, 1.4, 0);

    const hemi = new THREE.HemisphereLight(0xbdd7ff, 0x1a2432, 0.7);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0x4ec9d3, 1.4);
    keyLight.position.set(4, 8, 5);
    scene.add(keyLight);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshStandardMaterial({ color: 0x0e1622, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.name = 'Ground';
    scene.add(ground);
    const grid = new THREE.GridHelper(30, 30, 0x263140, 0x1b2534);
    grid.position.y = 0.01;
    scene.add(grid);

    const cubeMat = new THREE.MeshStandardMaterial({ color: 0x4a8df2, roughness: 0.45, metalness: 0.1 });
    const cube = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), cubeMat);
    cube.name = 'Cube';
    cube.position.set(-3, 1.4, 0);
    scene.add(cube);

    const sphereMat = new THREE.MeshStandardMaterial({ color: 0x4ec9d3, roughness: 0.3, metalness: 0.05 });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.7, 40, 28), sphereMat);
    sphere.name = 'Sphere';
    sphere.position.set(2.6, 2.8, -1);
    scene.add(sphere);

    const targets = new Map<string, unknown>();
    const meshes = new Map<string, THREE.Object3D>();
    meshes.set('Cube', cube);
    meshes.set('Sphere', sphere);
    meshes.set('KeyLight', keyLight);
    meshes.set('Camera', camera);

    const cubeTarget = { position: cube.position, rotation: cube.rotation, scale: cube.scale, color: cubeMat.color };
    const sphereTarget = { position: sphere.position, scale: sphere.scale, color: sphereMat.color };
    const lightTarget = { intensity: keyLight.intensity, color: keyLight.color };
    const cameraTarget = { position: camera.position, fov: camera.fov };
    targets.set('Cube', cubeTarget);
    targets.set('Sphere', sphereTarget);
    targets.set('KeyLight', lightTarget);
    targets.set('Camera', cameraTarget);

    sheet.autoKey = false;
    sheet.object('Cube', CUBE_SCHEMA, {
      target: cubeTarget,
      props: { position: { x: -3, y: 1.4, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: { r: 0.29, g: 0.55, b: 0.96, a: 1 } },
    });
    sheet.object('Sphere', SPHERE_SCHEMA, {
      target: sphereTarget,
      props: { position: { x: 2.6, y: 2.8, z: -1 }, scale: { x: 1, y: 1, z: 1 }, color: { r: 0.31, g: 0.79, b: 0.83, a: 1 } },
    });
    sheet.object('KeyLight', LIGHT_SCHEMA, {
      target: lightTarget,
      props: { intensity: 1.4, color: { r: 0.31, g: 0.79, b: 0.83, a: 1 } },
    });
    sheet.object('Camera', CAMERA_SCHEMA, {
      target: cameraTarget,
      props: { position: { x: -5, y: 4, z: 8 }, fov: 45 },
    });
    seedDemoAnimation(sheet, targets);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.target.set(0, 1.4, 0);

    const viewHelper = new ViewHelper(camera, renderer.domElement);
    viewHelper.center = orbit.target;
    const handleGizmoClick = (ev: PointerEvent) => {
      if (viewHelper.handleClick(ev)) ev.stopPropagation();
    };
    renderer.domElement.addEventListener('pointerup', handleGizmoClick);

    const controls = new TransformControls(camera, renderer.domElement);
    controls.setSize(0.85);
    controls.addEventListener('dragging-changed', (e: { value: unknown }) => { orbit.enabled = !e.value; });
    scene.add(controls.getHelper());
    controls.addEventListener('objectChange', () => {
      const obj = controls.object;
      if (!obj) return;
      const handle = sheet.getObject(obj.name);
      if (!handle) return;
      const has = (p: string) => Object.prototype.hasOwnProperty.call(handle.snapshot() as object, p);
      if (has('position')) handle.set('position', { x: obj.position.x, y: obj.position.y, z: obj.position.z } as never);
      if (has('rotation')) handle.set('rotation', { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z } as never);
      if (has('scale')) handle.set('scale', { x: obj.scale.x, y: obj.scale.y, z: obj.scale.z } as never);
    });

    refsRef.current = { renderer, scene, camera, controls, meshes, targets };

    const resize = () => {
      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    let raf = 0;
    let last: number | null = null;
    const loopRender = (now: number) => {
      if (last !== null) sheet.advance((now - last) / 1000);
      last = now;
      /* Light intensity vive em objeto-proxy; sincroniza após avaliação. */
      const lt = targets.get('KeyLight') as { intensity?: number } | undefined;
      if (lt && typeof lt.intensity === 'number') keyLight.intensity = lt.intensity;
      const ct = targets.get('Camera') as { fov?: number } | undefined;
      if (ct && typeof ct.fov === 'number' && Math.abs(camera.fov - ct.fov) > 1e-4) {
        camera.fov = ct.fov;
        camera.updateProjectionMatrix();
      }
      const dt = last !== null ? Math.min((now - last) / 1000, 0.1) : 0.016;
      if (viewHelper.animating) viewHelper.update(dt);
      orbit.update();
      renderer.clear();
      renderer.render(scene, camera);
      viewHelper.render(renderer);
      raf = requestAnimationFrame(loopRender);
    };
    raf = requestAnimationFrame(loopRender);
    setReady(true);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerup', handleGizmoClick);
      viewHelper.dispose();
      orbit.dispose();
      controls.detach();
      controls.dispose();
      scene.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          const mat = node.material as THREE.Material | THREE.Material[];
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) mount.removeChild(renderer.domElement);
      refsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Seleção bidirecional: lista ↔ gizmo */
  useEffect(() => {
    const refs = refsRef.current;
    if (!refs || !ready) return;
    const mesh = refs.meshes.get(selectedName);
    if (mesh && selectedName !== 'KeyLight' && selectedName !== 'Camera') {
      refs.controls.attach(mesh);
    } else {
      refs.controls.detach();
    }
  }, [selectedName, ready]);

  const selectedObject: TheatreSheetObject | undefined = sheet.getObject(selectedName);

  const togglePlay = () => {
    if (sheet.playing) sheet.pause();
    else sheet.play();
  };

  const toggleLoop = () => {
    sheet.loop = !sheet.loop;
    setLoop(sheet.loop);
    sheet.seek(sheet.position);
  };

  const toggleAutoKey = () => {
    sheet.autoKey = !sheet.autoKey;
    setAutoKey(sheet.autoKey);
  };

  const exportJson = () => {
    const blob = new Blob([project.toJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexus-motion-sequence.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importJson = async (file: File) => {
    const text = await file.text();
    const state = JSON.parse(text) as ProjectState;
    const loaded = TheatreProject.deserialize(state);
    const loadedSheet = loaded.sheets()[0];
    if (!loadedSheet) return;
    sheet.length = loadedSheet.length;
    sheet.fps = loadedSheet.fps;
    sheet.rangeStart = loadedSheet.rangeStart;
    sheet.rangeEnd = loadedSheet.rangeEnd;
    for (const obj of loadedSheet.objects()) {
      const existing = sheet.getObject(obj.name);
      const target = refsRef.current?.targets.get(obj.name);
      if (existing) {
        existing.restoreTracks(obj.serialize().tracks);
        if (target !== undefined) existing.bindTarget(target);
      }
    }
    sheet.seek(0);
  };

  const onCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const refs = refsRef.current;
    if (!refs || refs.controls.dragging) return;
    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, refs.camera);
    const hits = ray.intersectObjects([refs.meshes.get('Cube') as THREE.Object3D, refs.meshes.get('Sphere') as THREE.Object3D], false);
    if (hits.length > 0) setSelectedName(hits[0].object.name);
  };

  const objectIcon = (name: string) => {
    if (name === 'Cube' || name === 'Sphere') return <Box className="w-3.5 h-3.5" />;
    if (name === 'KeyLight') return <Lightbulb className="w-3.5 h-3.5" />;
    if (name === 'Camera') return <Video className="w-3.5 h-3.5" />;
    return <Camera className="w-3.5 h-3.5" />;
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0C1017] text-[#E7ECF3]">
      <div className="flex items-center gap-3 px-3 h-11 shrink-0 bg-[#10151E] border-b border-[#263140]">
        <span className="text-[12px] font-semibold">{t('theatre.title')}</span>
        <span className="text-[10px] text-[#8793A4]">{sheet.name} · {sheet.length.toFixed(1)}s · {sheet.fps}fps</span>
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={exportJson}>
            <Download className="w-3.5 h-3.5" />
            {t('theatre.exportJson')}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
            <Upload className="w-3.5 h-3.5" />
            {t('theatre.importJson')}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importJson(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Outliner da sequência */}
        <aside className="w-52 shrink-0 bg-[#111722] border-r border-[#263140] flex flex-col min-h-0">
          <p className="px-3 h-9 flex items-center text-[10px] font-semibold text-[#8793A4] border-b border-[#263140]">
            {t('theatre.objects')}
          </p>
          <div className="p-2 flex flex-col gap-1">
            {sheet.objects().map((obj) => (
              <button
                key={obj.name}
                type="button"
                onClick={() => setSelectedName(obj.name)}
                className={`flex items-center gap-2 px-2 h-8 rounded text-left text-[11px] ${
                  obj.name === selectedName ? 'bg-[#1D314A] text-[#4EC9D3]' : 'text-[#C0C8D2] hover:bg-white/5'
                }`}
              >
                {objectIcon(obj.name)}
                <span className="truncate flex-1">{obj.name}</span>
                <span className="text-[9px] text-[#5C6878]">
                  {obj.tracks().reduce((n, tr) => n + tr.keyframes.length, 0)} ◆
                </span>
              </button>
            ))}
          </div>
        </aside>

        {/* Viewport demo */}
        <div className="relative flex-1 min-w-0 bg-[#0B1119]">
          <div ref={mountRef} className="absolute inset-0" onPointerUp={onCanvasPointerUp} />
          <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-[#1D314A]/90 border border-[#263140] text-[10px] text-[#4EC9D3] pointer-events-none">
            {selectedName}
          </div>
        </div>

        {/* Inspetor reativo */}
        <aside className="w-72 shrink-0 border-l border-[#263140] flex flex-col min-h-0">
          <PropertyInspector
            object={selectedObject}
            position={sheet.position}
            fps={sheet.fps}
            autoKey={autoKey}
            onToggleAutoKey={toggleAutoKey}
          />
        </aside>
      </div>

      <div className="h-64 shrink-0">
        <SequenceTimeline
          sheet={sheet}
          object={selectedObject}
          position={sheet.position}
          onSeek={(sec) => sheet.seek(sec)}
          playing={sheet.playing}
          onTogglePlay={togglePlay}
          loop={loop}
          onToggleLoop={toggleLoop}
        />
      </div>
    </div>
  );
};
