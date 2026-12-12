import type { MotionObjectNode, SceneGlobalSettings } from '../types/studio';
import type { MoGraphClonerConfig } from './mographEngine';

export function generateReactEmbedCode(options: {
  projectName: string;
  motionObjects: MotionObjectNode[];
  mographConfig: MoGraphClonerConfig;
  globalSettings: SceneGlobalSettings;
}): string {
  const { projectName, motionObjects, mographConfig, globalSettings } = options;
  const serializedObjects = JSON.stringify(
    motionObjects.map((o) => ({
      id: o.id,
      name: o.name,
      type: o.type,
      shapeKind: o.shapeKind,
      text: o.text,
      position: o.position,
      rotation: o.rotation,
      scale: o.scale,
      color: o.material.color,
      roughness: o.material.roughness,
      metalness: o.material.metalness,
    })),
    null,
    2,
  );

  return `import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

// Cena 3D exportada pelo LabActions Studio: ${projectName}
const SCENE_OBJECTS = ${serializedObjects};
const MOGRAPH_CONFIG = ${JSON.stringify(
    {
      distribution: mographConfig.distribution,
      shapeType: mographConfig.shapeType,
      visible: mographConfig.visible,
      color: mographConfig.color,
    },
    null,
    2,
  )};

export function LabActionsScene({ className = 'w-full h-[540px]' }: { className?: string }) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('${globalSettings.bgColor}');
    const camera = new THREE.PerspectiveCamera(45, mount.clientWidth / Math.max(1, mount.clientHeight), 0.1, 100);
    camera.position.set(2.8, 2.1, 3.8);
    camera.lookAt(0, 1, 0);

    const hemi = new THREE.HemisphereLight('#ffffff', '#1e293b', 1.1);
    const dir = new THREE.DirectionalLight('#ffffff', 1.8);
    dir.position.set(3, 5, 4);
    scene.add(hemi, dir);

    for (const item of SCENE_OBJECTS) {
      const geo = item.shapeKind === 'sphere'
        ? new THREE.SphereGeometry(0.24, 24, 18)
        : new THREE.BoxGeometry(0.38, 0.38, 0.38);
      const mat = new THREE.MeshStandardMaterial({
        color: item.color,
        roughness: item.roughness,
        metalness: item.metalness,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(item.position[0], item.position[1], item.position[2]);
      mesh.scale.set(item.scale[0], item.scale[1], item.scale[2]);
      scene.add(mesh);
    }

    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className={className} data-mograph={MOGRAPH_CONFIG.distribution} />;
}
`;
}

export function generateIframeEmbedCode(sceneUrl?: string): string {
  const url = sceneUrl || 'https://labactions.studio/embed/scene';
  return `<iframe
  src="${url}"
  title="LabActions Interactive 3D Scene"
  width="100%"
  height="540"
  frameborder="0"
  allow="autoplay; fullscreen; xr-spatial-tracking"
  style="border-radius: 12px; background: #262626;"
></iframe>`;
}

export function captureCanvasPng(canvas: HTMLCanvasElement | null, filename = 'labactions_render.png'): boolean {
  if (!canvas || typeof document === 'undefined') return false;
  try {
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    a.click();
    return true;
  } catch {
    return false;
  }
}

export class CanvasVideoRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];

  public start(canvas: HTMLCanvasElement, fps = 30): boolean {
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) return false;
    this.chunks = [];
    const stream = canvas.captureStream(fps);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    this.recorder = new MediaRecorder(stream, { mimeType });
    this.recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) this.chunks.push(ev.data);
    };
    this.recorder.start(100);
    return true;
  }

  public stop(filename = 'labactions_mograph.webm'): Promise<Blob | null> {
    return new Promise((resolve) => {
      if (!this.recorder) {
        resolve(null);
        return;
      }
      const rec = this.recorder;
      rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: 'video/webm' });
        if (typeof document !== 'undefined' && blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          a.click();
          URL.revokeObjectURL(url);
        }
        this.recorder = null;
        resolve(blob);
      };
      rec.stop();
    });
  }
}
