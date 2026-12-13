import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Video,
  Play,
  Square,
  Plus,
  Trash2,
  Camera,
  Film,
  Download,
  Repeat,
  CircleDot,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useProjectStore, getActiveScene, makeUuid, createDefaultShot } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import { exportSceneToGLTF, exportSceneToBlender53Python } from '../../lib/sceneExporter';
import type {
  CameraAspectRatio,
  CameraFocalMm,
  CameraInterpolation,
  CameraKeyframe,
  CameraShot,
} from '../../store/types';
import { buildBufferGeometryFromSpec, buildStandardMaterialFromSpec } from '../../lib/threeMeshBuilder';
import {
  buildSkinWeights,
  applySkinningToGeometry,
  evaluateObjectAtFrame,
  type SkinWeightCache,
} from '../animation/riggingEngine';
import { Button, CinemaRow, Slider, Select, Toggle, Card } from '../../components/ui';

function focalMmToFovDeg(mm: number): number {
  return (2 * Math.atan(24 / (2 * Math.max(8, mm))) * 180) / Math.PI;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function evaluateShotAtTime(shot: CameraShot, scaledTime: number): { pos: [number, number, number]; target: [number, number, number] } {
  const keys = [...shot.keys].sort((a, b) => a.timeSec - b.timeSec);
  if (keys.length === 0) return { pos: [6, 4, 7], target: [0, 0.5, 0] };
  if (keys.length === 1) return { pos: keys[0].pos, target: keys[0].target };

  const scale = Math.pow(2, -shot.speed);
  const times = keys.map(k => k.timeSec * scale);
  if (scaledTime <= times[0]) return { pos: keys[0].pos, target: keys[0].target };
  if (scaledTime >= times[times.length - 1]) {
    const last = keys[keys.length - 1];
    return { pos: last.pos, target: last.target };
  }

  let idx = 0;
  for (let i = 0; i < times.length - 1; i++) {
    if (scaledTime >= times[i] && scaledTime <= times[i + 1]) {
      idx = i;
      break;
    }
  }
  const t0 = times[idx];
  const t1 = times[idx + 1];
  const rawU = (scaledTime - t0) / Math.max(0.0001, t1 - t0);
  const u = shot.interpolation === 'linear' ? rawU : easeInOut(rawU);

  const a = keys[idx];
  const b = keys[idx + 1];

  if (shot.interpolation === 'bezier' && keys.length >= 3) {
    const posCurve = new THREE.CatmullRomCurve3(keys.map(k => new THREE.Vector3(...k.pos)));
    const tgtCurve = new THREE.CatmullRomCurve3(keys.map(k => new THREE.Vector3(...k.target)));
    const totalSpan = Math.max(0.001, times[times.length - 1] - times[0]);
    const globalU = Math.min(1, Math.max(0, (scaledTime - times[0]) / totalSpan));
    const p = posCurve.getPoint(globalU);
    const tg = tgtCurve.getPoint(globalU);
    return { pos: [p.x, p.y, p.z], target: [tg.x, tg.y, tg.z] };
  }

  return {
    pos: [
      a.pos[0] + (b.pos[0] - a.pos[0]) * u,
      a.pos[1] + (b.pos[1] - a.pos[1]) * u,
      a.pos[2] + (b.pos[2] - a.pos[2]) * u,
    ],
    target: [
      a.target[0] + (b.target[0] - a.target[0]) * u,
      a.target[1] + (b.target[1] - a.target[1]) * u,
      a.target[2] + (b.target[2] - a.target[2]) * u,
    ],
  };
}

export const DirectorSpace: React.FC = () => {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const addCameraShot = useProjectStore(s => s.addCameraShot);
  const updateCameraShot = useProjectStore(s => s.updateCameraShot);
  const setActiveCameraShot = useProjectStore(s => s.setActiveCameraShot);
  const deleteCameraShot = useProjectStore(s => s.deleteCameraShot);
  const addShotKeyframe = useProjectStore(s => s.addShotKeyframe);
  const updateShotKeyframe = useProjectStore(s => s.updateShotKeyframe);
  const deleteShotKeyframe = useProjectStore(s => s.deleteShotKeyframe);
  const applyRigifyAnimationPreset = useProjectStore(s => s.applyRigifyAnimationPreset);
  const createRigForObject = useProjectStore(s => s.createRigForObject);
  const mutateActiveScene = useProjectStore(s => s.mutateActiveScene);
  const selectedId = useProjectStore(s => s.selectedId);
  const pushToast = useProjectStore(s => s.pushToast);

  const shots = useMemo(() => (scene.shots && scene.shots.length > 0 ? scene.shots : [createDefaultShot('Motion Shot 1')]), [scene.shots]);
  const activeShot = useMemo(() => shots.find(s => s.id === scene.activeShotId) || shots[0], [shots, scene.activeShotId]);
  const timelineFrame = useProjectStore(s => s.timelineFrame);
  const riggedObjects = useMemo(
    () => Object.values(scene.objects).filter(o => o.type === 'MESH' && o.rig && o.rig.bones.length > 0),
    [scene.objects]
  );
  const activeAnimTarget =
    (selectedId && scene.objects[selectedId]?.type === 'MESH' ? scene.objects[selectedId] : riggedObjects[0]) || null;

  const [playTime, setPlayTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [isRecordingMotion, setIsRecordingMotion] = useState(false);
  const [isExportingWebm, setIsExportingWebm] = useState(false);
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);

  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const meshMapRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  const totalDuration = useMemo(() => {
    const keys = activeShot.keys;
    if (keys.length === 0) return 4;
    const maxRaw = Math.max(4, keys[keys.length - 1].timeSec);
    return Number((maxRaw * Math.pow(2, -activeShot.speed)).toFixed(2));
  }, [activeShot]);

  const applyScenePoseAtFrame = useCallback((frame: number) => {
    const curScene = sceneRef.current;
    Object.values(curScene.objects).forEach(obj => {
      const mesh = meshMapRef.current.get(obj.id);
      if (!mesh) return;
      const evaluated = evaluateObjectAtFrame(obj, curScene, frame);
      mesh.position.set(...evaluated.transform.pos);
      mesh.rotation.set(...evaluated.transform.rot);
      mesh.scale.set(...evaluated.transform.scale);
      if (evaluated.bones && evaluated.bones.length > 0) {
        const restPos = mesh.userData.restPositions as Float32Array | undefined;
        const restNorm = mesh.userData.restNormals as Float32Array | null | undefined;
        const skinCache = mesh.userData.skinCache as SkinWeightCache | undefined;
        if (restPos && skinCache) {
          applySkinningToGeometry(mesh.geometry, restPos, restNorm ?? null, skinCache, evaluated.bones);
        }
      }
    });
  }, []);

  // Build Three.js Scene Preview synced with active Scene objects
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color(scene.world.color || '#121212');
    threeScene.environmentIntensity = scene.world.hdri === 'none' ? 0.15 : (scene.world.strength ?? 1.0);

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 480;
    const camera = new THREE.PerspectiveCamera(focalMmToFovDeg(activeShot.focalLengthMm), w / h, 0.1, 500);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = new RoomEnvironment();
    const envRt = pmrem.fromScene(env, 0.04);
    threeScene.environment = envRt.texture;
    env.dispose();
    pmrem.dispose();

    threeScene.add(new THREE.HemisphereLight(0xffffff, 0x222226, 0.85));
    const dir = new THREE.DirectionalLight(0xffffff, 1.3);
    dir.position.set(5, 8, 6);
    threeScene.add(dir);

    const grid = new THREE.GridHelper(24, 24, 0x4169e1, 0x26262a);
    threeScene.add(grid);

    const disposables: { geo?: THREE.BufferGeometry; mat?: THREE.Material }[] = [];
    meshMapRef.current.clear();
    Object.values(scene.objects).forEach(obj => {
      if (!obj.visible || obj.type !== 'MESH') return;
      const geo = buildBufferGeometryFromSpec(obj);
      const mat = buildStandardMaterialFromSpec(obj.materialId ? scene.materials[obj.materialId] : undefined, {
        hasVertexColors: Boolean(obj.geometry?.colors?.length),
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...obj.transform.pos);
      mesh.rotation.set(...obj.transform.rot);
      mesh.scale.set(...obj.transform.scale);
      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
      const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
      if (posAttr) {
        const restPos = new Float32Array(posAttr.array as Float32Array);
        mesh.userData.restPositions = restPos;
        mesh.userData.restNormals = normAttr ? new Float32Array(normAttr.array as Float32Array) : null;
        if (obj.rig && obj.rig.bones.length > 0) {
          mesh.userData.skinCache = buildSkinWeights(
            restPos,
            obj.rig.bones,
            obj.geometry?.skinIndices,
            obj.geometry?.skinWeights
          );
        }
      }
      meshMapRef.current.set(obj.id, mesh);
      threeScene.add(mesh);
      disposables.push({ geo, mat });
    });
    applyScenePoseAtFrame(timelineFrame);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbitRef.current = orbit;

    const initialPose = evaluateShotAtTime(activeShot, 0);
    camera.position.set(...initialPose.pos);
    orbit.target.set(...initialPose.target);
    orbit.update();

    const ro = new ResizeObserver(() => {
      const nw = container.clientWidth;
      const nh = container.clientHeight;
      if (nw <= 0 || nh <= 0) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    const loopRender = () => {
      raf = requestAnimationFrame(loopRender);
      if (!isPlayingRef.current) orbit.update();
      renderer.render(threeScene, camera);
    };
    loopRender();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      orbit.dispose();
      disposables.forEach(d => {
        d.geo?.dispose();
        d.mat?.dispose();
      });
      envRt.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [scene.objects, scene.materials, scene.world.color, scene.world.hdri, scene.world.strength]);

  // Sync focal length changes live
  useEffect(() => {
    const cam = cameraRef.current;
    if (!cam) return;
    cam.fov = focalMmToFovDeg(activeShot.focalLengthMm);
    cam.updateProjectionMatrix();
  }, [activeShot.focalLengthMm]);

  useEffect(() => {
    if (!isPlaying) {
      applyScenePoseAtFrame(timelineFrame);
    }
  }, [timelineFrame, isPlaying, applyScenePoseAtFrame]);

  // Sync camera pose & animated rigged scene objects when playTime changes or during playback
  const applyTimeToCamera = useCallback(
    (t: number) => {
      const cam = cameraRef.current;
      const orbit = orbitRef.current;
      if (!cam || !orbit) return;
      const pose = evaluateShotAtTime(activeShot, t);
      cam.position.set(...pose.pos);
      orbit.target.set(...pose.target);
      cam.lookAt(...pose.target);

      const anim = sceneRef.current.animation;
      const fps = anim?.fps || 24;
      const startF = anim?.startFrame ?? 1;
      const endF = anim?.endFrame ?? 120;
      const span = Math.max(1, endF - startF + 1);
      const frame = startF + (Math.floor(t * fps) % span);
      applyScenePoseAtFrame(frame);
    },
    [activeShot, applyScenePoseAtFrame]
  );

  useEffect(() => {
    if (!isPlaying) return;
    let lastTs = performance.now();
    let curTime = playTime;
    let raf = 0;
    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      curTime += dt;
      if (curTime > totalDuration) {
        if (loop) curTime = 0;
        else {
          setPlayTime(totalDuration);
          setIsPlaying(false);
          return;
        }
      }
      setPlayTime(Number(curTime.toFixed(2)));
      applyTimeToCamera(curTime);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, loop, totalDuration, applyTimeToCamera]);

  // Free-motion keyframe recording
  useEffect(() => {
    if (!isRecordingMotion) return;
    const t0 = performance.now();
    const timer = setInterval(() => {
      const cam = cameraRef.current;
      const orbit = orbitRef.current;
      if (!cam || !orbit) return;
      const elapsed = Number(((performance.now() - t0) / 1000).toFixed(2));
      addShotKeyframe(activeShot.id, {
        id: `key_${makeUuid().slice(0, 5)}`,
        timeSec: elapsed,
        pos: [Number(cam.position.x.toFixed(2)), Number(cam.position.y.toFixed(2)), Number(cam.position.z.toFixed(2))],
        target: [Number(orbit.target.x.toFixed(2)), Number(orbit.target.y.toFixed(2)), Number(orbit.target.z.toFixed(2))],
      });
    }, 600);
    return () => clearInterval(timer);
  }, [isRecordingMotion, activeShot.id, addShotKeyframe]);

  const captureCurrentKeyframe = () => {
    const cam = cameraRef.current;
    const orbit = orbitRef.current;
    if (!cam || !orbit) return;
    const rawTime = Number((playTime / Math.pow(2, -activeShot.speed)).toFixed(2));
    const kf: CameraKeyframe = {
      id: `key_${makeUuid().slice(0, 5)}`,
      timeSec: rawTime,
      pos: [Number(cam.position.x.toFixed(2)), Number(cam.position.y.toFixed(2)), Number(cam.position.z.toFixed(2))],
      target: [Number(orbit.target.x.toFixed(2)), Number(orbit.target.y.toFixed(2)), Number(orbit.target.z.toFixed(2))],
    };
    addShotKeyframe(activeShot.id, kf);
    setSelectedKeyId(kf.id);
    pushToast('success', 'Keyframe capturado', `Posição salva em ${rawTime}s.`);
  };

  const applyPresetMove = (preset: 'dolly' | 'orbit' | 'crane' | 'push-in' | 'pan' | 'handheld') => {
    let keys: CameraKeyframe[] = [];
    if (preset === 'orbit') {
      keys = [0, 1.5, 3, 4.5].map((t, i) => {
        const ang = (i / 3) * Math.PI * 1.4;
        return {
          id: `key_${makeUuid().slice(0, 5)}`,
          timeSec: t,
          pos: [Number((Math.cos(ang) * 7).toFixed(2)), 3.2, Number((Math.sin(ang) * 7).toFixed(2))],
          target: [0, 0.7, 0],
          preset,
        };
      });
    } else if (preset === 'crane') {
      keys = [
        { id: `k1_${makeUuid().slice(0, 4)}`, timeSec: 0, pos: [4, 1.1, 6], target: [0, 0.5, 0], preset },
        { id: `k2_${makeUuid().slice(0, 4)}`, timeSec: 3.5, pos: [5, 7.2, 7.5], target: [0, 0.8, 0], preset },
      ];
    } else if (preset === 'push-in' || preset === 'dolly') {
      keys = [
        { id: `k1_${makeUuid().slice(0, 4)}`, timeSec: 0, pos: [0, 2.5, 10], target: [0, 0.6, 0], preset },
        { id: `k2_${makeUuid().slice(0, 4)}`, timeSec: 3.0, pos: [0, 1.6, 3.8], target: [0, 0.7, 0], preset },
      ];
    } else if (preset === 'pan') {
      keys = [
        { id: `k1_${makeUuid().slice(0, 4)}`, timeSec: 0, pos: [0, 2.8, 7], target: [-3.5, 0.7, 0], preset },
        { id: `k2_${makeUuid().slice(0, 4)}`, timeSec: 3.5, pos: [0, 2.8, 7], target: [3.5, 0.7, 0], preset },
      ];
    } else {
      keys = [0, 0.8, 1.6, 2.4, 3.2].map((t, i) => ({
        id: `k_${makeUuid().slice(0, 4)}`,
        timeSec: t,
        pos: [Number((Math.sin(i) * 0.4).toFixed(2)), Number((2.1 + Math.cos(i * 2) * 0.2).toFixed(2)), 6.2 - i * 0.3],
        target: [Number((Math.cos(i) * 0.15).toFixed(2)), 0.7, 0],
        preset,
      }));
    }
    updateCameraShot(activeShot.id, { keys });
    setPlayTime(0);
    applyTimeToCamera(0);
    pushToast('info', `Movimento ${preset}`, `${keys.length} keyframes gerados.`);
  };

  const exportPngFrame = () => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const url = renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeShot.name.replace(/\s+/g, '_')}_frame.png`;
    a.click();
    pushToast('success', 'Frame PNG salvo', `${activeShot.name}_frame.png`);
  };

  const exportWebmVideo = async () => {
    const renderer = rendererRef.current;
    if (!renderer || typeof MediaRecorder === 'undefined') {
      pushToast('error', 'WebM indisponível', 'Seu navegador não suporta MediaRecorder.');
      return;
    }
    setIsExportingWebm(true);
    setIsPlaying(false);

    const stream = renderer.domElement.captureStream(24);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    const chunks: Blob[] = [];
    recorder.ondataavailable = ev => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeShot.name.replace(/\s+/g, '_')}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setIsExportingWebm(false);
      pushToast('success', 'Vídeo WebM exportado', `${activeShot.name}.webm gerado.`);
    };

    recorder.start();
    const fps = 24;
    const totalFrames = Math.max(24, Math.round(totalDuration * fps));
    for (let f = 0; f <= totalFrames; f++) {
      const t = (f / totalFrames) * totalDuration;
      setPlayTime(Number(t.toFixed(2)));
      applyTimeToCamera(t);
      await new Promise(r => setTimeout(r, 1000 / fps));
    }
    recorder.stop();
  };

  const exportCameraManifest = () => {
    const blob = new Blob([JSON.stringify(shots, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${scene.name.replace(/\s+/g, '_')}_cameras.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Manifesto de Câmeras salvo', 'JSON com planos e keyframes exportado.');
  };

  const aspectGuideClass: Record<CameraAspectRatio, string> = {
    '16:9': 'aspect-video max-w-[82%] max-h-[84%]',
    '9:16': 'aspect-[9/16] max-h-[86%]',
    '1:1': 'aspect-square max-h-[84%]',
    '2.39:1': 'aspect-[239/100] max-w-[86%]',
  };

  return (
    <div className="flex-1 flex flex-col bg-[#121212] overflow-hidden min-h-0 text-xs">
      {/* Shot Tabs Header */}
      <div className="h-10 px-3 bg-[#161617] border-b border-[#414141]/45 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <Video className="w-4 h-4 text-[#4169E1] mr-1 shrink-0" />
          {shots.map(sh => (
            <button
              key={sh.id}
              type="button"
              onClick={() => {
                setActiveCameraShot(sh.id);
                setPlayTime(0);
              }}
              className={`px-2.5 py-1 rounded-[7px] text-[11px] font-medium cursor-pointer flex items-center gap-1.5 ${
                sh.id === activeShot.id
                  ? 'bg-[#4169E1] text-white'
                  : 'bg-[#0C0C0D] text-[#BDBDBD] hover:text-white border border-[#414141]/45'
              }`}
            >
              <span>{sh.name}</span>
              <span className="font-mono text-[10px] opacity-80">{sh.focalLengthMm}mm</span>
            </button>
          ))}
          <Button size="xs" variant="secondary" onClick={() => addCameraShot(`Shot ${shots.length + 1}`)}>
            <Plus className="w-3 h-3" /> Novo Shot
          </Button>
          {shots.length > 1 && (
            <Button size="xs" variant="ghost" onClick={() => deleteCameraShot(activeShot.id)}>
              <Trash2 className="w-3 h-3 text-[#E5484D]" />
            </Button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button size="xs" variant="secondary" onClick={exportPngFrame}>
            <Camera className="w-3 h-3" /> PNG Frame
          </Button>
          <Button size="xs" variant="secondary" onClick={exportCameraManifest}>
            <Download className="w-3 h-3" /> JSON
          </Button>
          <Button
            size="xs"
            variant="secondary"
            onClick={() => {
              void exportSceneToGLTF(scene, true).then(f => pushToast('success', 'GLB Exportado', f));
            }}
            title="Exportar Cena GLB"
          >
            <Download className="w-3 h-3 text-[#4169E1]" /> GLB
          </Button>
          <Button
            size="xs"
            variant="secondary"
            onClick={() => {
              const f = exportSceneToBlender53Python(scene);
              pushToast('success', 'Blender 5.3+ (.py)', `${f} exportado com Action Slots & Principled BSDF.`);
            }}
            title="Exportar pacote Python compatível com Blender 5.3+ (Action Slots, Principled BSDF e Coleções)"
          >
            <Download className="w-3 h-3 text-[#4169E1]" /> Blender 5.3 .py
          </Button>
          <Button size="xs" variant="primary" disabled={isExportingWebm} onClick={exportWebmVideo}>
            <Film className="w-3 h-3" /> {isExportingWebm ? 'Gravando WebM...' : 'Exportar WebM'}
          </Button>
          <Button
            size="xs"
            variant="accent"
            onClick={() => useSettingsStore.getState().updateLayout({ activeSpace: 'labactions' })}
            title="Abrir LabActions Studio (Clips, Strips, Onion Skin & MoGraph)"
          >
            <Sparkles className="w-3 h-3" /> LabActions Studio
          </Button>
        </div>
      </div>

      {/* Main Split: Live Camera Viewport + Director Controls */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Live Camera Preview */}
        <div className="flex-1 relative bg-[#0C0C0D] overflow-hidden">
          <div ref={mountRef} className="w-full h-full" />

          {/* Aspect Ratio Safe-Frame Guide Overlay */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
            <div
              className={`w-full border border-[#4169E1]/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)] relative ${
                aspectGuideClass[activeShot.aspect]
              }`}
            >
              <span className="absolute top-1.5 left-2 font-mono text-[10px] text-[#4169E1] bg-[#0C0C0D]/80 px-1.5 py-0.5 rounded">
                {activeShot.aspect} • {activeShot.focalLengthMm}mm {activeShot.panoramic360 ? '• 360°' : ''}
                {activeShot.dof.enabled ? ` • f/${activeShot.dof.aperture}` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Right Camera Properties */}
        <aside className="w-80 shrink-0 bg-[#161617] border-l border-[#414141]/45 p-3 space-y-3 overflow-y-auto">
          <CinemaRow<CameraFocalMm>
            label="Lente (mm)"
            value={activeShot.focalLengthMm}
            onChange={focalLengthMm => updateCameraShot(activeShot.id, { focalLengthMm })}
            options={[
              { label: '14', value: 14 },
              { label: '24', value: 24 },
              { label: '35', value: 35 },
              { label: '50', value: 50 },
              { label: '85', value: 85 },
              { label: '135', value: 135 },
            ]}
          />

          <CinemaRow<CameraAspectRatio>
            label="Proporção"
            value={activeShot.aspect}
            onChange={aspect => updateCameraShot(activeShot.id, { aspect })}
            options={[
              { label: '16:9', value: '16:9' },
              { label: '9:16', value: '9:16' },
              { label: '1:1', value: '1:1' },
              { label: '2.39', value: '2.39:1' },
            ]}
          />

          <Toggle
            checked={activeShot.panoramic360}
            onChange={panoramic360 => updateCameraShot(activeShot.id, { panoramic360 })}
            label="Modo Panorâmico 360°"
          />

          <div>
            <label className="text-[11px] text-[#8A8A8A] block mb-1">Interpolação da Curva</label>
            <Select
              className="w-full"
              value={activeShot.interpolation}
              onChange={v => updateCameraShot(activeShot.id, { interpolation: v as CameraInterpolation })}
              options={[
                { value: 'linear', label: 'Linear' },
                { value: 'ease', label: 'Ease In / Out' },
                { value: 'bezier', label: 'Bezier Catmull-Rom' },
              ]}
            />
          </div>

          <Slider
            label={`Velocidade (2⁻ˢ = ${Math.pow(2, -activeShot.speed).toFixed(2)}× duração)`}
            value={activeShot.speed}
            min={-1}
            max={1}
            step={0.1}
            onChange={speed => updateCameraShot(activeShot.id, { speed })}
          />

          <Card sunken className="p-2.5 space-y-2">
            <Toggle
              checked={activeShot.dof.enabled}
              onChange={enabled => updateCameraShot(activeShot.id, { dof: { ...activeShot.dof, enabled } })}
              label="Depth of Field (DOF)"
            />
            {activeShot.dof.enabled && (
              <>
                <Slider
                  label="Abertura (f-stop)"
                  value={activeShot.dof.aperture}
                  min={1.4}
                  max={16}
                  step={0.2}
                  precision={1}
                  onChange={aperture => updateCameraShot(activeShot.id, { dof: { ...activeShot.dof, aperture } })}
                />
                <Slider
                  label="Distância de Foco (m)"
                  value={activeShot.dof.focusDistance}
                  min={0.5}
                  max={30}
                  step={0.5}
                  onChange={focusDistance =>
                    updateCameraShot(activeShot.id, { dof: { ...activeShot.dof, focusDistance } })
                  }
                />
              </>
            )}
          </Card>

          <div className="space-y-1.5">
            <span className="text-[11px] text-[#8A8A8A] flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#4169E1]" /> Presets de Movimento
            </span>
            <div className="grid grid-cols-3 gap-1">
              {(['orbit', 'dolly', 'crane', 'push-in', 'pan', 'handheld'] as const).map(p => (
                <Button key={p} size="xs" variant="secondary" onClick={() => applyPresetMove(p)}>
                  {p}
                </Button>
              ))}
            </div>
          </div>

          <Card sunken className="p-2.5 space-y-2">
            <span className="text-[11px] text-[#8A8A8A] flex items-center gap-1">
              <Sun className="w-3 h-3 text-[#E0A93B]" /> Iluminação HDRI & Mundo
            </span>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ['studio', 'Studio', '#121214'],
                  ['night', 'Noite', '#080B14'],
                  ['sunset', 'Pôr Sol', '#1F1412'],
                  ['none', 'Neutra', '#121212'],
                ] as const
              ).map(([hdriId, lbl, bgHex]) => (
                <button
                  key={hdriId}
                  type="button"
                  onClick={() => {
                    mutateActiveScene(
                      sc => {
                        sc.world.hdri = hdriId;
                        sc.world.color = bgHex;
                      },
                      { label: `HDRI ${lbl}` }
                    );
                  }}
                  className={`h-6 px-1.5 rounded-[5px] text-[10px] border cursor-pointer ${
                    scene.world.hdri === hdriId
                      ? 'bg-[#4169E1] border-[#4169E1] text-white'
                      : 'bg-[#161617] border-[#414141]/45 text-[#BDBDBD] hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <Slider
              label="Força da Luz HDRI"
              value={scene.world.strength ?? 1}
              min={0.1}
              max={3}
              step={0.1}
              precision={1}
              onChange={val => {
                mutateActiveScene(
                  sc => {
                    sc.world.strength = val;
                  },
                  { recordUndo: false }
                );
              }}
            />
          </Card>

          {activeAnimTarget && (
            <Card sunken className="p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#F2F2F2]">Rigify • {activeAnimTarget.name}</span>
                <span className="text-[10px] font-mono text-[#4169E1]">
                  {activeAnimTarget.rig ? `${activeAnimTarget.rig.bones.length} ossos` : 'Sem rig'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['idle', 'walk', 'run', 'jump', 'wave'] as const).map(preset => (
                  <Button
                    key={preset}
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      if (!activeAnimTarget.rig) {
                        createRigForObject(activeAnimTarget.id, 'rigify-human');
                      }
                      const ok = applyRigifyAnimationPreset(activeAnimTarget.id, preset);
                      if (ok) {
                        setPlayTime(0);
                        setIsPlaying(true);
                        pushToast('success', `Rigify ${preset}`, `${activeAnimTarget.name} animado.`);
                      }
                    }}
                  >
                    {preset === 'idle'
                      ? 'Idle'
                      : preset === 'walk'
                        ? 'Walk'
                        : preset === 'run'
                          ? 'Run'
                          : preset === 'jump'
                            ? 'Jump'
                            : 'Acenar'}
                  </Button>
                ))}
              </div>
            </Card>
          )}
        </aside>
      </div>

      {/* Bottom Sparse Beat Strip Timeline */}
      <div className="h-28 bg-[#161617] border-t border-[#414141]/45 px-3 py-2 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button
              size="xs"
              variant={isPlaying ? 'danger' : 'primary'}
              onClick={() => {
                if (playTime >= totalDuration) setPlayTime(0);
                setIsPlaying(p => !p);
              }}
            >
              {isPlaying ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{isPlaying ? 'Pausar' : 'Play'}</span>
            </Button>
            <Button size="xs" variant={loop ? 'secondary' : 'ghost'} onClick={() => setLoop(l => !l)}>
              <Repeat className="w-3 h-3" /> Loop
            </Button>
            <span className="font-mono text-[11px] text-[#BDBDBD] ml-2">
              {playTime.toFixed(2)}s / {totalDuration.toFixed(2)}s
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Button size="xs" variant="secondary" onClick={captureCurrentKeyframe}>
              <Plus className="w-3 h-3 text-[#4169E1]" /> Capturar Key Atual
            </Button>
            <Button
              size="xs"
              variant={isRecordingMotion ? 'danger' : 'secondary'}
              onClick={() => setIsRecordingMotion(r => !r)}
            >
              <CircleDot className="w-3 h-3" /> {isRecordingMotion ? 'Parar Gravação' : 'Gravar Movimento Livre'}
            </Button>
          </div>
        </div>

        {/* Beat Strip Scrubber + Sparse Keyframes */}
        <div className="flex-1 bg-[#0C0C0D] rounded-[8px] border border-[#414141]/45 px-3 flex flex-col justify-center relative">
          <input
            type="range"
            min={0}
            max={totalDuration}
            step={0.05}
            value={playTime}
            onChange={e => {
              const t = Number(e.target.value);
              setIsPlaying(false);
              setPlayTime(t);
              applyTimeToCamera(t);
            }}
            className="w-full accent-[#4169E1] cursor-pointer"
          />
          <div className="relative h-5 mt-1">
            {activeShot.keys.map((k, idx) => {
              const scaled = k.timeSec * Math.pow(2, -activeShot.speed);
              const pct = Math.min(98, Math.max(0, (scaled / Math.max(0.1, totalDuration)) * 100));
              const isSel = selectedKeyId === k.id;
              return (
                <div
                  key={k.id}
                  style={{ left: `${pct}%` }}
                  className="absolute top-0 -translate-x-1/2 flex items-center gap-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedKeyId(k.id);
                      setPlayTime(Number(scaled.toFixed(2)));
                      applyTimeToCamera(scaled);
                    }}
                    onDoubleClick={() => {
                      if (activeShot.keys.length > 1) deleteShotKeyframe(activeShot.id, k.id);
                    }}
                    title={`Key #${idx + 1} (${scaled.toFixed(1)}s) — duplo clique para apagar`}
                    className={`w-3 h-3 rotate-45 border cursor-pointer ${
                      isSel
                        ? 'bg-[#E0A93B] border-white'
                        : 'bg-[#4169E1] border-[#161617] hover:scale-125'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
