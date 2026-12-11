import * as THREE from 'three';

export interface UvIsland {
  id: number;
  faceIndices: number[];
  uvIndices: number[];
  bounds: { minU: number; minV: number; maxU: number; maxV: number };
  uvArea: number;
  worldArea: number;
}

export type UnwrapMethod = 'box' | 'planar' | 'cylindrical' | 'spherical' | 'angle';

function triangleArea3D(
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number
): number {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  return 0.5 * Math.hypot(nx, ny, nz);
}

function triangleArea2D(au: number, av: number, bu: number, bv: number, cu: number, cv: number): number {
  return 0.5 * Math.abs((bu - au) * (cv - av) - (cu - au) * (bv - av));
}

export function getTriangleList(vertexCount: number, indices?: number[]): number[] {
  if (indices && indices.length >= 3) return indices;
  return Array.from({ length: vertexCount }, (_, i) => i);
}

export function detectUvIslands(positions: number[], uvs: number[], indices?: number[]): UvIsland[] {
  const vertCount = Math.floor(positions.length / 3);
  const tri = getTriangleList(vertCount, indices);
  const faceCount = Math.floor(tri.length / 3);
  if (faceCount === 0) return [];

  // Map quantized UV coordinate to faces using it
  const uvKeyToFaces = new Map<string, number[]>();
  const faceUvVerts: number[][] = [];

  for (let f = 0; f < faceCount; f++) {
    const ia = tri[f * 3];
    const ib = tri[f * 3 + 1];
    const ic = tri[f * 3 + 2];
    faceUvVerts.push([ia, ib, ic]);
    for (const v of [ia, ib, ic]) {
      const u = Math.round((uvs[v * 2] ?? 0) * 1000);
      const vv = Math.round((uvs[v * 2 + 1] ?? 0) * 1000);
      const key = `${u}_${vv}`;
      const list = uvKeyToFaces.get(key) || [];
      list.push(f);
      uvKeyToFaces.set(key, list);
    }
  }

  const visited = new Uint8Array(faceCount);
  const islands: UvIsland[] = [];

  for (let f = 0; f < faceCount; f++) {
    if (visited[f]) continue;
    const queue = [f];
    visited[f] = 1;
    const faces: number[] = [];
    const uvVertSet = new Set<number>();

    while (queue.length > 0) {
      const cur = queue.shift()!;
      faces.push(cur);
      for (const v of faceUvVerts[cur]) {
        uvVertSet.add(v);
        const u = Math.round((uvs[v * 2] ?? 0) * 1000);
        const vv = Math.round((uvs[v * 2 + 1] ?? 0) * 1000);
        const neighbors = uvKeyToFaces.get(`${u}_${vv}`) || [];
        for (const nb of neighbors) {
          if (!visited[nb]) {
            visited[nb] = 1;
            queue.push(nb);
          }
        }
      }
    }

    let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
    uvVertSet.forEach(v => {
      const u = uvs[v * 2] ?? 0;
      const vv = uvs[v * 2 + 1] ?? 0;
      minU = Math.min(minU, u);
      minV = Math.min(minV, vv);
      maxU = Math.max(maxU, u);
      maxV = Math.max(maxV, vv);
    });

    let uvArea = 0;
    let worldArea = 0;
    for (const fi of faces) {
      const a = tri[fi * 3], b = tri[fi * 3 + 1], c = tri[fi * 3 + 2];
      uvArea += triangleArea2D(
        uvs[a * 2] ?? 0, uvs[a * 2 + 1] ?? 0,
        uvs[b * 2] ?? 0, uvs[b * 2 + 1] ?? 0,
        uvs[c * 2] ?? 0, uvs[c * 2 + 1] ?? 0
      );
      worldArea += triangleArea3D(
        positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2],
        positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2],
        positions[c * 3], positions[c * 3 + 1], positions[c * 3 + 2]
      );
    }

    islands.push({
      id: islands.length,
      faceIndices: faces,
      uvIndices: Array.from(uvVertSet),
      bounds: { minU, minV, maxU, maxV },
      uvArea: Math.max(1e-6, uvArea),
      worldArea: Math.max(1e-6, worldArea),
    });
  }

  return islands;
}

export function unwrapGeometry(
  positions: number[],
  indices: number[] | undefined,
  method: UnwrapMethod
): number[] {
  const vertCount = Math.floor(positions.length / 3);
  const out = new Array<number>(vertCount * 2).fill(0);

  // Compute bounding box
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < vertCount; i++) {
    minX = Math.min(minX, positions[i * 3]);
    minY = Math.min(minY, positions[i * 3 + 1]);
    minZ = Math.min(minZ, positions[i * 3 + 2]);
    maxX = Math.max(maxX, positions[i * 3]);
    maxY = Math.max(maxY, positions[i * 3 + 1]);
    maxZ = Math.max(maxZ, positions[i * 3 + 2]);
  }
  const dx = Math.max(0.01, maxX - minX);
  const dy = Math.max(0.01, maxY - minY);
  const dz = Math.max(0.01, maxZ - minZ);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  const tri = getTriangleList(vertCount, indices);
  const normals = new Array<number>(vertCount * 3).fill(0);
  for (let f = 0; f + 2 < tri.length; f += 3) {
    const a = tri[f], b = tri[f + 1], c = tri[f + 2];
    const pA = new THREE.Vector3(positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]);
    const pB = new THREE.Vector3(positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2]);
    const pC = new THREE.Vector3(positions[c * 3], positions[c * 3 + 1], positions[c * 3 + 2]);
    const n = new THREE.Vector3().subVectors(pB, pA).cross(new THREE.Vector3().subVectors(pC, pA)).normalize();
    for (const v of [a, b, c]) {
      normals[v * 3] += n.x;
      normals[v * 3 + 1] += n.y;
      normals[v * 3 + 2] += n.z;
    }
  }

  for (let i = 0; i < vertCount; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const nx = (x - minX) / dx;
    const ny = (y - minY) / dy;
    const nz = (z - minZ) / dz;

    if (method === 'planar') {
      out[i * 2] = nx;
      out[i * 2 + 1] = nz;
    } else if (method === 'cylindrical') {
      const ang = Math.atan2(z - cz, x - cx);
      out[i * 2] = (ang + Math.PI) / (Math.PI * 2);
      out[i * 2 + 1] = ny;
    } else if (method === 'spherical') {
      const vx = x - cx, vy = y - cy, vz = z - cz;
      const r = Math.max(1e-5, Math.hypot(vx, vy, vz));
      out[i * 2] = 0.5 + Math.atan2(vz, vx) / (2 * Math.PI);
      out[i * 2 + 1] = 0.5 + Math.asin(Math.max(-1, Math.min(1, vy / r))) / Math.PI;
    } else {
      // 'box' or 'angle': use dominant normal direction for clean 6-direction projection
      const ax = Math.abs(normals[i * 3]);
      const ay = Math.abs(normals[i * 3 + 1]);
      const az = Math.abs(normals[i * 3 + 2]);
      if (ax >= ay && ax >= az) {
        out[i * 2] = nz;
        out[i * 2 + 1] = ny;
      } else if (ay >= ax && ay >= az) {
        out[i * 2] = nx;
        out[i * 2 + 1] = nz;
      } else {
        out[i * 2] = nx;
        out[i * 2 + 1] = ny;
      }
    }
  }

  return method === 'angle' ? packUvIslands(positions, out, indices, 0.03, true) : out;
}

export function packUvIslands(
  positions: number[],
  uvs: number[],
  indices: number[] | undefined,
  margin = 0.02,
  allowRotate = true
): number[] {
  const islands = detectUvIslands(positions, uvs, indices);
  if (islands.length === 0) return [...uvs];
  const out = [...uvs];

  const items = islands
    .map(isl => {
      let w = Math.max(0.02, isl.bounds.maxU - isl.bounds.minU);
      let h = Math.max(0.02, isl.bounds.maxV - isl.bounds.minV);
      let rotated = false;
      if (allowRotate && h > w) {
        [w, h] = [h, w];
        rotated = true;
      }
      return { isl, w, h, rotated };
    })
    .sort((a, b) => b.h - a.h);

  const totalArea = items.reduce((acc, it) => acc + (it.w + margin) * (it.h + margin), 0);
  const shelfWidth = Math.max(1, Math.sqrt(totalArea) * 1.15);

  let curX = margin;
  let curY = margin;
  let rowH = 0;
  let maxUsedW = 0;
  let maxUsedH = 0;

  const placements: { item: (typeof items)[number]; px: number; py: number }[] = [];

  for (const item of items) {
    if (curX + item.w + margin > shelfWidth) {
      curX = margin;
      curY += rowH + margin;
      rowH = 0;
    }
    placements.push({ item, px: curX, py: curY });
    curX += item.w + margin;
    rowH = Math.max(rowH, item.h);
    maxUsedW = Math.max(maxUsedW, curX);
    maxUsedH = Math.max(maxUsedH, curY + rowH + margin);
  }

  const norm = Math.max(1e-5, maxUsedW, maxUsedH);
  for (const { item, px, py } of placements) {
    const { minU, minV } = item.isl.bounds;
    for (const v of item.isl.uvIndices) {
      let u = (out[v * 2] ?? 0) - minU;
      let vv = (out[v * 2 + 1] ?? 0) - minV;
      if (item.rotated) {
        [u, vv] = [vv, item.isl.bounds.maxU - minU - u];
      }
      out[v * 2] = (px + u) / norm;
      out[v * 2 + 1] = (py + vv) / norm;
    }
  }

  return out;
}

export function computeTexelDensity(positions: number[], uvs: number[], indices?: number[], texRes = 1024): number {
  const islands = detectUvIslands(positions, uvs, indices);
  if (islands.length === 0) return 0;
  let totalUv = 0;
  let totalWorld = 0;
  islands.forEach(isl => {
    totalUv += isl.uvArea;
    totalWorld += isl.worldArea;
  });
  return Math.round((Math.sqrt(totalUv) * texRes) / Math.max(1e-4, Math.sqrt(totalWorld)));
}

export function equalizeTexelDensity(
  positions: number[],
  uvs: number[],
  indices: number[] | undefined,
  texRes = 1024
): number[] {
  const islands = detectUvIslands(positions, uvs, indices);
  if (islands.length === 0) return [...uvs];
  const targetDensity = computeTexelDensity(positions, uvs, indices, texRes) || 256;
  const out = [...uvs];

  for (const isl of islands) {
    const curDensity = (Math.sqrt(isl.uvArea) * texRes) / Math.max(1e-4, Math.sqrt(isl.worldArea));
    const scale = Math.max(0.25, Math.min(4, targetDensity / Math.max(1, curDensity)));
    const cu = (isl.bounds.minU + isl.bounds.maxU) * 0.5;
    const cv = (isl.bounds.minV + isl.bounds.maxV) * 0.5;
    for (const v of isl.uvIndices) {
      out[v * 2] = cu + ((out[v * 2] ?? 0) - cu) * scale;
      out[v * 2 + 1] = cv + ((out[v * 2 + 1] ?? 0) - cv) * scale;
    }
  }
  return packUvIslands(positions, out, indices, 0.02, false);
}

export function sculptUv(
  uvs: number[],
  centerU: number,
  centerV: number,
  radius: number,
  mode: 'relax' | 'pinch'
): number[] {
  const out = [...uvs];
  const count = Math.floor(out.length / 2);
  let avgU = 0;
  let avgV = 0;
  let hits = 0;
  for (let i = 0; i < count; i++) {
    const d = Math.hypot(out[i * 2] - centerU, out[i * 2 + 1] - centerV);
    if (d < radius) {
      avgU += out[i * 2];
      avgV += out[i * 2 + 1];
      hits++;
    }
  }
  if (hits === 0) return out;
  avgU /= hits;
  avgV /= hits;

  const targetU = mode === 'relax' ? avgU : centerU;
  const targetV = mode === 'relax' ? avgV : centerV;

  for (let i = 0; i < count; i++) {
    const d = Math.hypot(out[i * 2] - centerU, out[i * 2 + 1] - centerV);
    if (d < radius) {
      const falloff = (1 - d / radius) * 0.25;
      out[i * 2] += (targetU - out[i * 2]) * falloff;
      out[i * 2 + 1] += (targetV - out[i * 2 + 1]) * falloff;
    }
  }
  return out;
}

export function transformUvIsland(
  uvs: number[],
  island: UvIsland,
  op: 'flipU' | 'flipV' | 'rot90' | 'align' | 'straighten'
): number[] {
  const out = [...uvs];
  const cu = (island.bounds.minU + island.bounds.maxU) * 0.5;
  const cv = (island.bounds.minV + island.bounds.maxV) * 0.5;

  for (const v of island.uvIndices) {
    const u = out[v * 2] ?? 0;
    const vv = out[v * 2 + 1] ?? 0;
    if (op === 'flipU') {
      out[v * 2] = cu - (u - cu);
    } else if (op === 'flipV') {
      out[v * 2 + 1] = cv - (vv - cv);
    } else if (op === 'rot90') {
      out[v * 2] = cu - (vv - cv);
      out[v * 2 + 1] = cv + (u - cu);
    } else if (op === 'align') {
      out[v * 2] = u - island.bounds.minU + 0.05;
      out[v * 2 + 1] = vv - island.bounds.minV + 0.05;
    } else if (op === 'straighten') {
      out[v * 2] = Math.round(u * 20) / 20;
      out[v * 2 + 1] = Math.round(vv * 20) / 20;
    }
  }
  return out;
}
