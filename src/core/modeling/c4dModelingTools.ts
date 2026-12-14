import * as THREE from 'three';

export function executeC4DMeshCommand(
  subKey: string,
  mesh: THREE.Mesh,
  selectedVertexIndices?: number[]
): string | null {
  const geo = mesh.geometry;
  if (!geo || !(geo instanceof THREE.BufferGeometry)) return null;

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const normAttr = geo.attributes.normal as THREE.BufferAttribute;
  if (!posAttr) return null;

  const targetIndices =
    selectedVertexIndices && selectedVertexIndices.length > 0
      ? selectedVertexIndices
      : Array.from({ length: posAttr.count }, (_, i) => i);

  if (subKey === 't') {
    if (!normAttr) geo.computeVertexNormals();
    const normals = geo.attributes.normal as THREE.BufferAttribute;
    const extrudeAmount = 0.25;
    targetIndices.forEach((idx) => {
      const nx = normals ? normals.getX(idx) : 0;
      const ny = normals ? normals.getY(idx) : 1;
      const nz = normals ? normals.getZ(idx) : 0;
      posAttr.setXYZ(
        idx,
        posAttr.getX(idx) + nx * extrudeAmount,
        posAttr.getY(idx) + ny * extrudeAmount,
        posAttr.getZ(idx) + nz * extrudeAmount
      );
    });
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return 'Extrude aplicado (M~T)';
  }

  if (subKey === 's') {
    const center = new THREE.Vector3();
    targetIndices.forEach((idx) => {
      center.x += posAttr.getX(idx);
      center.y += posAttr.getY(idx);
      center.z += posAttr.getZ(idx);
    });
    center.divideScalar(Math.max(targetIndices.length, 1));
    targetIndices.forEach((idx) => {
      posAttr.setXYZ(
        idx,
        center.x + (posAttr.getX(idx) - center.x) * 0.88,
        center.y + (posAttr.getY(idx) - center.y) * 0.88,
        center.z + (posAttr.getZ(idx) - center.z) * 0.88
      );
    });
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    return 'Bevel aplicado (M~S)';
  }

  if (subKey === 'i') {
    const center = new THREE.Vector3();
    targetIndices.forEach((idx) => {
      center.x += posAttr.getX(idx);
      center.y += posAttr.getY(idx);
      center.z += posAttr.getZ(idx);
    });
    center.divideScalar(Math.max(targetIndices.length, 1));
    targetIndices.forEach((idx) => {
      posAttr.setXYZ(
        idx,
        THREE.MathUtils.lerp(posAttr.getX(idx), center.x, 0.2),
        THREE.MathUtils.lerp(posAttr.getY(idx), center.y, 0.2),
        THREE.MathUtils.lerp(posAttr.getZ(idx), center.z, 0.2)
      );
    });
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    return 'Inner Extrude aplicado (M~I)';
  }

  if (subKey === 'q' && targetIndices.length > 1) {
    const avg = new THREE.Vector3();
    targetIndices.forEach((idx) => {
      avg.x += posAttr.getX(idx);
      avg.y += posAttr.getY(idx);
      avg.z += posAttr.getZ(idx);
    });
    avg.divideScalar(targetIndices.length);
    targetIndices.forEach((idx) => {
      posAttr.setXYZ(idx, avg.x, avg.y, avg.z);
    });
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    return 'Vertices soldados / Weld (M~Q)';
  }

  if (subKey === 'k') {
    window.dispatchEvent(new CustomEvent('nexus3d:activate-knife-tool'));
    return 'Ferramenta Knife ativa (M~K)';
  }

  return null;
}

export function executeC4DSelectionCommand(
  subKey: string,
  mesh: THREE.Mesh,
  currentSelectedIndices: number[]
): { indices: number[]; label: string } | null {
  const geo = mesh.geometry;
  if (!geo || !(geo instanceof THREE.BufferGeometry)) return null;

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  if (!posAttr) return null;

  const total = posAttr.count;
  const currentSet = new Set(currentSelectedIndices);

  if (subKey === 'i') {
    const inverted: number[] = [];
    for (let i = 0; i < total; i++) if (!currentSet.has(i)) inverted.push(i);
    return { indices: inverted, label: `Selecao Invertida (${inverted.length} vertices)` };
  }

  if (subKey === 'f') {
    return { indices: Array.from({ length: total }, (_, i) => i), label: `Fill Selection (${total} vertices)` };
  }

  if (subKey === 'l' && currentSelectedIndices.length > 0) {
    const refY = posAttr.getY(currentSelectedIndices[0]);
    const loopIndices: number[] = [];
    for (let i = 0; i < total; i++) if (Math.abs(posAttr.getY(i) - refY) < 0.05) loopIndices.push(i);
    return { indices: loopIndices, label: `Loop Selection (${loopIndices.length} vertices)` };
  }

  if (subKey === 'r' && currentSelectedIndices.length > 0) {
    const refX = posAttr.getX(currentSelectedIndices[0]);
    const ringIndices: number[] = [];
    for (let i = 0; i < total; i++) if (Math.abs(posAttr.getX(i) - refX) < 0.05) ringIndices.push(i);
    return { indices: ringIndices, label: `Ring Selection (${ringIndices.length} vertices)` };
  }

  if (subKey === 'y' && currentSelectedIndices.length > 0) {
    const grown = new Set(currentSelectedIndices);
    currentSelectedIndices.forEach((idx) => {
      const vx = posAttr.getX(idx), vy = posAttr.getY(idx), vz = posAttr.getZ(idx);
      for (let i = 0; i < total; i++) {
        if (grown.has(i)) continue;
        const dx = posAttr.getX(i) - vx, dy = posAttr.getY(i) - vy, dz = posAttr.getZ(i) - vz;
        if (dx * dx + dy * dy + dz * dz <= 0.4225) grown.add(i);
      }
    });
    const result = Array.from(grown);
    return { indices: result, label: `Selecao Expandida (${result.length} vertices)` };
  }

  return null;
}
