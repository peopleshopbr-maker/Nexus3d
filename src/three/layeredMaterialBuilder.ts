import * as THREE from 'three';
import type { MaterialLayer, MotionMaterialSettings } from '../types/studio';

function createProceduralNoiseBumpTexture(scale = 4, strength = 0.5): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * scale * 6.283;
      const ny = (y / size) * scale * 6.283;
      const v =
        0.5 +
        0.5 *
          Math.sin(nx + Math.cos(ny * 1.3)) *
          Math.cos(ny - Math.sin(nx * 0.7)) *
          Math.min(1, Math.max(0.1, strength));
      const c = Math.max(0, Math.min(255, Math.round(v * 255)));
      const idx = (y * size + x) * 4;
      img.data[idx] = c;
      img.data[idx + 1] = c;
      img.data[idx + 2] = c;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a Three.js MeshPhysicalMaterial incorporating Spline-style layered material overrides:
 * Base PBR, Fresnel rim glow, Procedural Noise Bump, and Video Texture looping.
 */
export function buildLayeredPbrMaterial(
  base: MotionMaterialSettings,
  layers?: MaterialLayer[],
): THREE.MeshPhysicalMaterial {
  let colorHex = base.color || '#38bdf8';
  let roughness = base.roughness;
  let metalness = base.metalness;
  let opacity = base.opacity;
  let emissiveHex = base.emissive || '#000000';
  let emissiveIntensity = base.emissiveIntensity;
  let clearcoat = base.clearcoat;
  let transmission = base.transmission;

  let fresnelLayer: MaterialLayer | undefined;
  let noiseLayer: MaterialLayer | undefined;
  let videoLayer: MaterialLayer | undefined;

  for (const layer of layers ?? []) {
    if (!layer.enabled) continue;
    if (layer.kind === 'base') {
      if (layer.color) colorHex = layer.color;
      if (typeof layer.roughness === 'number') roughness = layer.roughness;
      if (typeof layer.metalness === 'number') metalness = layer.metalness;
      if (typeof layer.opacity === 'number') opacity = layer.opacity;
      if (layer.emissive) emissiveHex = layer.emissive;
      if (typeof layer.emissiveIntensity === 'number') emissiveIntensity = layer.emissiveIntensity;
      if (typeof layer.clearcoat === 'number') clearcoat = layer.clearcoat;
      if (typeof layer.transmission === 'number') transmission = layer.transmission;
    } else if (layer.kind === 'fresnel') {
      fresnelLayer = layer;
    } else if (layer.kind === 'noise') {
      noiseLayer = layer;
    } else if (layer.kind === 'video') {
      videoLayer = layer;
    }
  }

  const isTransparent = opacity < 0.99 || transmission > 0.05;
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    roughness: Math.max(0.02, Math.min(1, roughness)),
    metalness: Math.max(0, Math.min(1, metalness)),
    opacity: Math.max(0.05, Math.min(1, opacity)),
    transparent: isTransparent,
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity: Math.max(0, emissiveIntensity),
    clearcoat: Math.max(0, Math.min(1, clearcoat)),
    ior: Math.max(1, Math.min(2.5, base.ior)),
    transmission: Math.max(0, Math.min(0.95, transmission)),
  });

  if (noiseLayer) {
    const bump = createProceduralNoiseBumpTexture(
      noiseLayer.noiseScale ?? 4,
      noiseLayer.noiseStrength ?? 0.6,
    );
    if (bump) {
      mat.bumpMap = bump;
      mat.bumpScale = (noiseLayer.noiseDisplacement ?? 0.04) * 0.5;
    }
  }

  if (fresnelLayer) {
    // Emulate soft rim sheen with physical sheen + subtle emissive lift
    mat.sheen = 1;
    mat.sheenRoughness = 0.25;
    mat.sheenColor = new THREE.Color(fresnelLayer.fresnelColor || '#38bdf8');
    if (emissiveIntensity <= 0.01) {
      mat.emissive = new THREE.Color(fresnelLayer.fresnelColor || '#38bdf8');
      mat.emissiveIntensity = Math.min(0.85, (fresnelLayer.fresnelIntensity ?? 0.6) * 0.35);
    }
  }

  if (videoLayer?.videoUrl && typeof document !== 'undefined') {
    const video = document.createElement('video');
    video.src = videoLayer.videoUrl;
    video.loop = videoLayer.videoLoop ?? true;
    video.muted = videoLayer.videoMuted ?? true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.playbackRate = videoLayer.videoSpeed ?? 1;
    void video.play().catch(() => {
      // Ignore autoplay errors outside user gesture
    });
    const vTex = new THREE.VideoTexture(video);
    vTex.colorSpace = THREE.SRGBColorSpace;
    if (videoLayer.videoChannel === 'emissive') {
      mat.emissiveMap = vTex;
      mat.emissive = new THREE.Color('#ffffff');
      mat.emissiveIntensity = Math.max(1, mat.emissiveIntensity);
    } else {
      mat.map = vTex;
    }
  }

  return mat;
}
