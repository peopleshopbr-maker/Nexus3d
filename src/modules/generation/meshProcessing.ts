function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao decodificar imagem para relevo 3D.'));
    img.src = src;
  });
}

/**
 * Converts a 2D image into an approximate 2.5D double-sided stitched relief mesh
 * using background-corner chroma distance + luminance depth estimation.
 */
export async function imageToReliefGeometry(
  imageDataUrl: string,
  gridRes = 44,
  depthScale = 0.42
): Promise<{ positions: number[]; indices: number[]; uvs: number[] }> {
  const img = await loadImage(imageDataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = gridRes;
  canvas.height = gridRes;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, gridRes, gridRes);
  const px = ctx.getImageData(0, 0, gridRes, gridRes).data;

  // Estimate background color from top-left corner
  const bgR = px[0];
  const bgG = px[1];
  const bgB = px[2];

  const cols = gridRes;
  const rows = gridRes;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const mask: boolean[] = [];
  const depthVals: number[] = [];

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      const a = px[i + 3];
      const distBg = Math.hypot(r - bgR, g - bgG, b - bgB) / 441.67;
      const isForeground = a > 30 && (distBg > 0.09 || (x > 3 && x < cols - 4 && y > 3 && y < rows - 4 && distBg > 0.04));
      mask.push(isForeground);

      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const cx = (x / (cols - 1)) * 2 - 1;
      const cy = (y / (rows - 1)) * 2 - 1;
      const radial = Math.max(0, 1 - Math.hypot(cx, cy) * 0.75);
      const d = isForeground ? (lum * 0.55 + radial * 0.45) * depthScale : 0;
      depthVals.push(d);
    }
  }

  // Front face vertices (0 .. cols*rows-1) and Back mirrored vertices (cols*rows .. 2*cols*rows-1)
  const frontOffset = 0;
  const backOffset = cols * rows;

  for (const side of [1, -1] as const) {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        const wx = (x / (cols - 1) - 0.5) * 1.6;
        const wy = (0.5 - y / (rows - 1)) * 1.6 + 0.8;
        const wz = side * depthVals[idx];
        positions.push(wx, wy, wz);
        uvs.push(x / (cols - 1), 1 - y / (rows - 1));
      }
    }
  }

  for (let y = 0; y < rows - 1; y++) {
    for (let x = 0; x < cols - 1; x++) {
      const a = y * cols + x;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      if (!mask[a] && !mask[b] && !mask[c] && !mask[d]) continue;

      // Front triangles
      indices.push(frontOffset + a, frontOffset + c, frontOffset + b);
      indices.push(frontOffset + b, frontOffset + c, frontOffset + d);

      // Back triangles (reversed winding)
      indices.push(backOffset + a, backOffset + b, backOffset + c);
      indices.push(backOffset + b, backOffset + d, backOffset + c);
    }
  }

  // Fallback if image had uniform background
  if (indices.length === 0) {
    for (let y = 0; y < rows - 1; y++) {
      for (let x = 0; x < cols - 1; x++) {
        const a = y * cols + x;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  return { positions, indices, uvs };
}

/**
 * Pure-JS Vertex Clustering Decimation (Retopology)
 */
export function decimateMeshBuffers(
  positions: number[],
  indices: number[] | undefined,
  ratio = 0.5
): { positions: number[]; indices: number[]; uvs: number[] } {
  const clamped = Math.min(0.95, Math.max(0.15, ratio));
  const triIndices: number[] = indices
    ? [...indices]
    : Array.from({ length: Math.floor(positions.length / 3) }, (_, i) => i);

  // Bounding box
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    minX = Math.min(minX, positions[i]);
    minY = Math.min(minY, positions[i + 1]);
    minZ = Math.min(minZ, positions[i + 2]);
    maxX = Math.max(maxX, positions[i]);
    maxY = Math.max(maxY, positions[i + 1]);
    maxZ = Math.max(maxZ, positions[i + 2]);
  }

  const span = Math.max(0.01, maxX - minX, maxY - minY, maxZ - minZ);
  const gridCells = Math.max(4, Math.round(18 * clamped));
  const cellSize = span / gridCells;

  const cellMap = new Map<string, { newIdx: number; sum: [number, number, number]; count: number }>();
  const remap = new Map<number, number>();
  let nextIdx = 0;

  const vertCount = positions.length / 3;
  for (let v = 0; v < vertCount; v++) {
    const x = positions[v * 3];
    const y = positions[v * 3 + 1];
    const z = positions[v * 3 + 2];
    const gx = Math.floor((x - minX) / cellSize);
    const gy = Math.floor((y - minY) / cellSize);
    const gz = Math.floor((z - minZ) / cellSize);
    const key = `${gx}_${gy}_${gz}`;
    let bucket = cellMap.get(key);
    if (!bucket) {
      bucket = { newIdx: nextIdx++, sum: [x, y, z], count: 1 };
      cellMap.set(key, bucket);
    } else {
      bucket.sum[0] += x;
      bucket.sum[1] += y;
      bucket.sum[2] += z;
      bucket.count++;
    }
    remap.set(v, bucket.newIdx);
  }

  const outPos = new Array<number>(nextIdx * 3);
  cellMap.forEach(b => {
    outPos[b.newIdx * 3] = b.sum[0] / b.count;
    outPos[b.newIdx * 3 + 1] = b.sum[1] / b.count;
    outPos[b.newIdx * 3 + 2] = b.sum[2] / b.count;
  });

  const outIndices: number[] = [];
  for (let t = 0; t + 2 < triIndices.length; t += 3) {
    const a = remap.get(triIndices[t]) ?? 0;
    const b = remap.get(triIndices[t + 1]) ?? 0;
    const c = remap.get(triIndices[t + 2]) ?? 0;
    if (a !== b && b !== c && a !== c) {
      outIndices.push(a, b, c);
    }
  }

  const outUvs = autoBoxUv(outPos);
  return { positions: outPos, indices: outIndices, uvs: outUvs };
}

/**
 * Box-projection Auto-UV
 */
export function autoBoxUv(positions: number[]): number[] {
  const count = Math.floor(positions.length / 3);
  const uvs: number[] = [];
  for (let i = 0; i < count; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    const az = Math.abs(z);
    if (ax >= ay && ax >= az) {
      uvs.push((z + 1) * 0.5, (y + 1) * 0.5);
    } else if (ay >= ax && ay >= az) {
      uvs.push((x + 1) * 0.5, (z + 1) * 0.5);
    } else {
      uvs.push((x + 1) * 0.5, (y + 1) * 0.5);
    }
  }
  return uvs;
}

/**
 * Spatial/Connected-component Part Segmentation (Beta)
 */
export function segmentMeshIntoParts(
  positions: number[],
  indices?: number[]
): { positions: number[]; indices: number[] }[] {
  const tri = indices || Array.from({ length: Math.floor(positions.length / 3) }, (_, i) => i);
  const leftIdx: number[] = [];
  const rightIdx: number[] = [];

  for (let t = 0; t + 2 < tri.length; t += 3) {
    const ia = tri[t];
    const ib = tri[t + 1];
    const ic = tri[t + 2];
    const cx = (positions[ia * 3] + positions[ib * 3] + positions[ic * 3]) / 3;
    if (cx < 0) leftIdx.push(ia, ib, ic);
    else rightIdx.push(ia, ib, ic);
  }

  const parts: { positions: number[]; indices: number[] }[] = [];
  if (leftIdx.length > 0) parts.push({ positions: [...positions], indices: leftIdx });
  if (rightIdx.length > 0) parts.push({ positions: [...positions], indices: rightIdx });
  return parts;
}
