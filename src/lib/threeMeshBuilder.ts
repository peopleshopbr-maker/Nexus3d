import * as THREE from 'three';
import type { SceneObject, Material, MaterialGeometryGroup } from '../store/types';
import { createPrimitiveGeometry, applyFlatPositions } from '../utils/meshEditor';

/**
 * Funde grupos adjacentes do mesmo slot (contíguos em `start`) em um só.
 * Retorna `undefined` quando não há grupos.
 */
export function coalesceMaterialGroups(
  groups: readonly MaterialGeometryGroup[] | undefined | null,
): MaterialGeometryGroup[] | undefined {
  if (!groups || groups.length === 0) return undefined;
  const out: MaterialGeometryGroup[] = [];
  for (const g of groups) {
    const prev = out[out.length - 1];
    if (prev && prev.materialIndex === g.materialIndex && prev.start + prev.count === g.start) {
      prev.count += g.count;
    } else {
      out.push({ ...g });
    }
  }
  return out;
}

/** Recria os grupos de renderização Three.js (`geometry.groups`) a partir dos slots. */
export function applyMaterialGroups(
  geo: THREE.BufferGeometry,
  groups: readonly MaterialGeometryGroup[],
): void {
  geo.clearGroups();
  for (const g of groups) {
    geo.addGroup(g.start, g.count, g.materialIndex);
  }
}

const textureLoader = new THREE.TextureLoader();

export function buildBufferGeometryFromSpec(obj: SceneObject): THREE.BufferGeometry {
  const spec = obj.geometry;
  if (spec?.kind === 'custom' && Array.isArray(spec.customPositions) && spec.customPositions.length >= 9) {
    const geo = new THREE.BufferGeometry();
    const vertCount = Math.floor(spec.customPositions.length / 3);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(spec.customPositions, 3));
    if (Array.isArray(spec.indices) && spec.indices.length >= 3) {
      geo.setIndex(spec.indices);
    }
    if (Array.isArray(spec.uvs) && spec.uvs.length === vertCount * 2) {
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(spec.uvs, 2));
    } else {
      // Auto-box fallback UVs
      const uvs = new Float32Array(vertCount * 2);
      for (let i = 0; i < vertCount; i++) {
        uvs[i * 2] = (spec.customPositions[i * 3] + 1) * 0.5;
        uvs[i * 2 + 1] = (spec.customPositions[i * 3 + 1] + 1) * 0.5;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
    if (Array.isArray(spec.normals) && spec.normals.length === spec.customPositions.length) {
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(spec.normals, 3));
    } else {
      geo.computeVertexNormals();
    }
    if (Array.isArray(spec.colors) && spec.colors.length === vertCount * 3) {
      geo.setAttribute('color', new THREE.Float32BufferAttribute(spec.colors, 3));
    }
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }

  const prim = spec?.primitive || 'cube';
  const geo = createPrimitiveGeometry(prim);
  if (spec?.customPositions) {
    applyFlatPositions(geo, spec.customPositions);
  }
  if (Array.isArray(spec?.uvs) && spec.uvs.length > 0) {
    const posCount = geo.getAttribute('position')?.count || 0;
    if (spec.uvs.length === posCount * 2) {
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(spec.uvs, 2));
    }
  }
  return geo;
}

export function buildStandardMaterialFromSpec(
  matSpec: Material | undefined,
  opts?: { isSolid?: boolean; wireframe?: boolean; hasVertexColors?: boolean }
): THREE.MeshStandardMaterial {
  const pbr = matSpec?.pbr;
  const isSolid = Boolean(opts?.isSolid);

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(
      isSolid ? '#9AA0A6' : pbr?.bakedAlbedoDataUrl || opts?.hasVertexColors ? '#ffffff' : pbr?.baseColor || '#4169E1'
    ),
    roughness: isSolid ? 0.55 : pbr?.roughness ?? 0.35,
    metalness: isSolid ? 0.1 : pbr?.metalness ?? 0.4,
    emissive: new THREE.Color(pbr?.emissive || '#000000'),
    emissiveIntensity: pbr?.emissiveIntensity ?? 0,
    transparent: (pbr?.opacity ?? 1) < 1,
    opacity: pbr?.opacity ?? 1,
    side: pbr?.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    wireframe: Boolean(opts?.wireframe),
    vertexColors: Boolean(!isSolid && opts?.hasVertexColors),
  });

  if (!isSolid && pbr) {
    if (pbr.bakedAlbedoDataUrl) {
      const tex = textureLoader.load(pbr.bakedAlbedoDataUrl);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      mat.map = tex;
    }
    if (pbr.bakedRoughnessDataUrl) {
      const rTex = textureLoader.load(pbr.bakedRoughnessDataUrl);
      rTex.colorSpace = THREE.LinearSRGBColorSpace;
      mat.roughnessMap = rTex;
    }
    if (pbr.bakedMetalnessDataUrl) {
      const mTex = textureLoader.load(pbr.bakedMetalnessDataUrl);
      mTex.colorSpace = THREE.LinearSRGBColorSpace;
      mat.metalnessMap = mTex;
    }
    if (pbr.bakedNormalDataUrl) {
      const nTex = textureLoader.load(pbr.bakedNormalDataUrl);
      nTex.colorSpace = THREE.LinearSRGBColorSpace;
      mat.normalMap = nTex;
      mat.normalScale.set(pbr.normalScale ?? 1, pbr.normalScale ?? 1);
    }
  }

  return mat;
}
