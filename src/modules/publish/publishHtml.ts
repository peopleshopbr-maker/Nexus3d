import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { Scene } from '../../store/types';
import { buildBufferGeometryFromSpec, buildStandardMaterialFromSpec } from '../../lib/threeMeshBuilder';

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export async function publishSceneToStandaloneHtml(scene: Scene): Promise<void> {
  const threeScene = new THREE.Scene();
  const disposables: { geo?: THREE.BufferGeometry; mat?: THREE.Material }[] = [];

  Object.values(scene.objects).forEach(obj => {
    if (!obj.visible || obj.type !== 'MESH') return;
    const geo = buildBufferGeometryFromSpec(obj);
    const mat = buildStandardMaterialFromSpec(obj.materialId ? scene.materials[obj.materialId] : undefined);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = obj.name;
    mesh.position.set(...obj.transform.pos);
    mesh.rotation.set(...obj.transform.rot);
    mesh.scale.set(...obj.transform.scale);
    threeScene.add(mesh);
    disposables.push({ geo, mat });
  });

  const glbBuf = await new Promise<ArrayBuffer>((resolve, reject) => {
    new GLTFExporter().parse(
      threeScene,
      res => {
        if (res instanceof ArrayBuffer) resolve(res);
        else resolve(new TextEncoder().encode(JSON.stringify(res)).buffer);
      },
      reject,
      { binary: true }
    );
  });

  disposables.forEach(d => {
    d.geo?.dispose();
    d.mat?.dispose();
  });

  const b64 = arrayBufferToBase64(glbBuf);
  const safeTitle = scene.name.replace(/[<>&"]/g, '');

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Motion Studio Showcase</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #121212; color: #F2F2F2; font-family: system-ui, -apple-system, sans-serif; overflow: hidden; height: 100vh; }
    #hud { position: fixed; top: 16px; left: 16px; z-index: 10; background: rgba(22,22,23,0.88); backdrop-filter: blur(16px); border: 1px solid rgba(65,65,65,0.5); border-radius: 10px; padding: 10px 14px; }
    #hud h1 { font-size: 14px; font-weight: 600; color: #F2F2F2; }
    #hud p { font-size: 11px; color: #8A8A8A; margin-top: 2px; }
    #canvas-wrap { width: 100vw; height: 100vh; }
  </style>
  <script type="importmap">
  {
    "imports": {
      "three": "https://unpkg.com/three@0.172.0/build/three.module.js",
      "three/addons/": "https://unpkg.com/three@0.172.0/examples/jsm/"
    }
  }
  </script>
</head>
<body>
  <div id="hud">
    <h1>${safeTitle}</h1>
    <p>Publicado via Motion Studio • Arraste para orbitar • Scroll para zoom</p>
  </div>
  <div id="canvas-wrap"></div>
  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
    import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

    const wrap = document.getElementById('canvas-wrap');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('${scene.world.color || '#121212'}');

    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 500);
    camera.position.set(5, 3.8, 6);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    wrap.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x222226, 0.8));
    const dir = new THREE.DirectionalLight(0xffffff, 1.3);
    dir.position.set(5, 8, 6);
    scene.add(dir);
    scene.add(new THREE.GridHelper(20, 20, 0x4169e1, 0x252528));

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    const b64 = "${b64}";
    const binStr = atob(b64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
    new GLTFLoader().parse(bytes.buffer, '', gltf => {
      scene.add(gltf.scene);
    });

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    function animate() {
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    }
    animate();
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeTitle.replace(/\s+/g, '_') || 'mixar_scene'}_web_publish.html`;
  a.click();
  URL.revokeObjectURL(url);
}
