import type { Material, PaintBlendMode, PaintLayer, ProceduralPattern } from '../../store/types';

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2d(xi, yi);
  const b = hash2d(xi + 1, yi);
  const c = hash2d(xi, yi + 1);
  const d = hash2d(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return Math.min(1, Math.max(0, val));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const num = parseInt(full || '4B9860', 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function renderProceduralToCanvas(
  pattern: ProceduralPattern,
  baseColor: string,
  scale: number,
  size: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const [br, bg, bb] = hexToRgb(baseColor);
  const freq = Math.max(1, scale);

  for (let y = 0; y < size; y++) {
    const ny = (y / size) * freq;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * freq;
      const idx = (y * size + x) * 4;
      let t = 0.5;

      if (pattern === 'noise') {
        t = fbm(nx * 2, ny * 2, 4);
      } else if (pattern === 'brick') {
        const row = Math.floor(ny * 2);
        const bx = (nx * 2 + (row % 2 === 0 ? 0 : 0.5)) % 1;
        const by = (ny * 2) % 1;
        const mortar = bx < 0.06 || by < 0.1;
        t = mortar ? 0.18 : 0.72 + fbm(nx * 4, ny * 4, 2) * 0.25;
      } else if (pattern === 'wood') {
        const rings = Math.sin((nx * 3 + fbm(nx * 1.5, ny * 0.4, 3) * 2.5) * Math.PI * 2);
        t = 0.45 + 0.4 * (rings * 0.5 + 0.5);
      } else if (pattern === 'scratched-metal') {
        const streak = fbm(nx * 1.2, ny * 18, 3);
        const fine = fbm(nx * 10, ny * 10, 2);
        t = streak * 0.65 + fine * 0.35;
      } else if (pattern === 'rust') {
        const patch = fbm(nx * 2.2, ny * 2.2, 4);
        t = patch > 0.48 ? 0.85 : 0.22 + patch * 0.4;
      } else if (pattern === 'fabric') {
        const wx = Math.sin(nx * Math.PI * 16) * 0.5 + 0.5;
        const wy = Math.sin(ny * Math.PI * 16) * 0.5 + 0.5;
        t = (wx * 0.5 + wy * 0.5) * 0.7 + 0.2;
      } else if (pattern === 'marble') {
        const vein = Math.abs(Math.sin((nx + ny + fbm(nx * 2, ny * 2, 4) * 1.8) * Math.PI));
        t = 0.3 + 0.7 * Math.pow(vein, 0.4);
      }

      data[idx] = Math.min(255, Math.round(br * (0.35 + t * 0.9)));
      data[idx + 1] = Math.min(255, Math.round(bg * (0.35 + t * 0.9)));
      data[idx + 2] = Math.min(255, Math.round(bb * (0.35 + t * 0.9)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function mapBlendMode(mode: PaintBlendMode): GlobalCompositeOperation {
  switch (mode) {
    case 'multiply':
      return 'multiply';
    case 'screen':
      return 'screen';
    case 'overlay':
      return 'overlay';
    case 'add':
      return 'lighter';
    case 'soft-light':
      return 'soft-light';
    case 'normal':
    default:
      return 'source-over';
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao carregar imagem da camada.'));
    img.src = src;
  });
}

function applyLayerModifiers(canvas: HTMLCanvasElement, layer: PaintLayer): HTMLCanvasElement {
  const mods = layer.modifiers || {
    hue: 0,
    saturation: 1,
    value: 1,
    invert: false,
    blur: 0,
    levelsContrast: 1,
    sharpen: 0,
  };
  const { hue, saturation, value, invert, blur, levelsContrast } = mods;
  const needsFilter =
    hue !== 0 || saturation !== 1 || value !== 1 || invert || blur > 0 || levelsContrast !== 1;
  if (!needsFilter) return canvas;

  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext('2d')!;
  const filters: string[] = [];
  if (hue !== 0) filters.push(`hue-rotate(${hue}deg)`);
  if (saturation !== 1) filters.push(`saturate(${Math.round(saturation * 100)}%)`);
  if (value !== 1) filters.push(`brightness(${Math.round(value * 100)}%)`);
  if (levelsContrast !== 1) filters.push(`contrast(${Math.round(levelsContrast * 100)}%)`);
  if (invert) filters.push('invert(100%)');
  if (blur > 0) filters.push(`blur(${blur}px)`);
  ctx.filter = filters.join(' ') || 'none';
  ctx.drawImage(canvas, 0, 0);
  ctx.filter = 'none';
  return out;
}

export interface BakedMaps {
  albedo: string;
  roughness: string;
  metalness: string;
  normal: string;
  ao: string;
  height: string;
}

export async function bakeMaterialStack(material: Material, size = 1024): Promise<BakedMaps> {
  const albedoC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const metalC = document.createElement('canvas');
  const heightC = document.createElement('canvas');

  [albedoC, roughC, metalC, heightC].forEach(c => {
    c.width = size;
    c.height = size;
  });

  const aCtx = albedoC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const mCtx = metalC.getContext('2d')!;
  const hCtx = heightC.getContext('2d')!;

  // Base defaults
  aCtx.fillStyle = material.pbr.baseColor || '#4169E1';
  aCtx.fillRect(0, 0, size, size);

  const baseR = Math.round((material.pbr.roughness ?? 0.35) * 255);
  rCtx.fillStyle = `rgb(${baseR},${baseR},${baseR})`;
  rCtx.fillRect(0, 0, size, size);

  const baseM = Math.round((material.pbr.metalness ?? 0.4) * 255);
  mCtx.fillStyle = `rgb(${baseM},${baseM},${baseM})`;
  mCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = 'rgb(128,128,128)';
  hCtx.fillRect(0, 0, size, size);

  const stack = material.layerStack || [];
  for (const layer of stack) {
    if (!layer.visible) continue;

    let layerCanvas = document.createElement('canvas');
    layerCanvas.width = size;
    layerCanvas.height = size;
    const lCtx = layerCanvas.getContext('2d')!;

    if (layer.kind === 'solid') {
      lCtx.fillStyle = layer.color;
      lCtx.fillRect(0, 0, size, size);
    } else if (layer.kind === 'procedural') {
      const proc = renderProceduralToCanvas(
        layer.proceduralType || 'noise',
        layer.color,
        layer.proceduralScale ?? 6,
        size
      );
      lCtx.drawImage(proc, 0, 0);
    } else if (layer.imageDataUrl) {
      try {
        const img = await loadImageElement(layer.imageDataUrl);
        lCtx.drawImage(img, 0, 0, size, size);
      } catch {
        continue;
      }
    } else {
      continue;
    }

    layerCanvas = applyLayerModifiers(layerCanvas, layer);

    // Apply layer mask if present
    if (layer.maskEnabled && layer.maskDataUrl) {
      try {
        const maskImg = await loadImageElement(layer.maskDataUrl);
        const mTmp = document.createElement('canvas');
        mTmp.width = size;
        mTmp.height = size;
        const mtCtx = mTmp.getContext('2d')!;
        mtCtx.drawImage(layerCanvas, 0, 0);
        mtCtx.globalCompositeOperation = 'destination-in';
        mtCtx.drawImage(maskImg, 0, 0, size, size);
        layerCanvas = mTmp;
      } catch {
        // ignore bad mask
      }
    }

    const comp = mapBlendMode(layer.blendMode || 'normal');
    const channels = layer.channels || {
      color: true,
      roughness: false,
      metalness: false,
      normal: false,
      height: false,
      emissive: false,
    };

    if (channels.color) {
      aCtx.save();
      aCtx.globalAlpha = layer.opacity ?? 1;
      aCtx.globalCompositeOperation = comp;
      aCtx.drawImage(layerCanvas, 0, 0);
      aCtx.restore();
    }

    if (channels.roughness) {
      rCtx.save();
      rCtx.globalAlpha = layer.opacity ?? 1;
      rCtx.globalCompositeOperation = comp;
      if (layer.kind === 'solid' && layer.roughnessValue !== undefined) {
        const rv = Math.round(layer.roughnessValue * 255);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(0, 0, size, size);
      } else {
        rCtx.drawImage(layerCanvas, 0, 0);
      }
      rCtx.restore();
    }

    if (channels.metalness) {
      mCtx.save();
      mCtx.globalAlpha = layer.opacity ?? 1;
      mCtx.globalCompositeOperation = comp;
      if (layer.kind === 'solid' && layer.metalnessValue !== undefined) {
        const mv = Math.round(layer.metalnessValue * 255);
        mCtx.fillStyle = `rgb(${mv},${mv},${mv})`;
        mCtx.fillRect(0, 0, size, size);
      } else {
        mCtx.drawImage(layerCanvas, 0, 0);
      }
      mCtx.restore();
    }

    if (channels.height || channels.normal) {
      hCtx.save();
      hCtx.globalAlpha = layer.opacity ?? 1;
      hCtx.globalCompositeOperation = comp;
      hCtx.drawImage(layerCanvas, 0, 0);
      hCtx.restore();
    }
  }

  // Derive Normal + simple AO from Height canvas
  const hData = hCtx.getImageData(0, 0, size, size).data;
  const normalC = document.createElement('canvas');
  normalC.width = size;
  normalC.height = size;
  const nCtx = normalC.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);

  const aoC = document.createElement('canvas');
  aoC.width = size;
  aoC.height = size;
  const aoCtx = aoC.getContext('2d')!;
  const aoImg = aoCtx.createImageData(size, size);

  const lumAt = (x: number, y: number) => {
    const cx = Math.min(size - 1, Math.max(0, x));
    const cy = Math.min(size - 1, Math.max(0, y));
    return hData[(cy * size + cx) * 4] / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = (lumAt(x + 1, y) - lumAt(x - 1, y)) * 2.2;
      const dy = (lumAt(x, y + 1) - lumAt(x, y - 1)) * 2.2;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      nImg.data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      const h = lumAt(x, y);
      const aoVal = Math.round(Math.min(1, Math.max(0.25, 0.55 + h * 0.45)) * 255);
      aoImg.data[idx] = aoVal;
      aoImg.data[idx + 1] = aoVal;
      aoImg.data[idx + 2] = aoVal;
      aoImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  return {
    albedo: albedoC.toDataURL('image/png'),
    roughness: roughC.toDataURL('image/png'),
    metalness: metalC.toDataURL('image/png'),
    normal: normalC.toDataURL('image/png'),
    ao: aoC.toDataURL('image/png'),
    height: heightC.toDataURL('image/png'),
  };
}

// Lightweight store-only ZIP archive builder (CRC32 + local/central headers)
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function createZipBlob(files: { name: string; data: Uint8Array }[]): Blob {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  const enc = new TextEncoder();

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const crc = crc32(f.data);
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true); // store (no compression)
    lv.setUint32(14, crc, true);
    lv.setUint32(18, f.data.length, true);
    lv.setUint32(22, f.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, f.data);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, f.data.length, true);
    cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += localHeader.length + f.data.length;
  }

  const centralSize = centralParts.reduce((a, b) => a + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  return new Blob([...(localParts as BlobPart[]), ...(centralParts as BlobPart[]), eocd as BlobPart], {
    type: 'application/zip',
  });
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
