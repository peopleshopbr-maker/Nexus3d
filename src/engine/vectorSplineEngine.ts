import * as THREE from 'three';
import type { SplinePathConfig, SplinePoint } from '../types/studio';

export function createDefaultSplineConfig(): SplinePathConfig {
  return {
    points: [
      { id: 'sp-0', x: -1.4, y: 0.6, z: 0.2 },
      { id: 'sp-1', x: -0.45, y: 1.45, z: -0.35 },
      { id: 'sp-2', x: 0.55, y: 0.9, z: 0.45 },
      { id: 'sp-3', x: 1.4, y: 1.55, z: -0.15 },
    ],
    closed: false,
    tension: 0.5,
    extrudeDepth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
    tubeRadius: 0.06,
    isTube: true,
  };
}

export function buildCatmullRomCurve(config: SplinePathConfig): THREE.CatmullRomCurve3 {
  const pts: SplinePoint[] =
    config.points.length >= 2
      ? config.points
      : [
          { id: 'sp-a', x: -0.8, y: 0.5, z: 0 },
          { id: 'sp-b', x: 0.8, y: 0.5, z: 0 },
        ];
  const vecs = pts.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  return new THREE.CatmullRomCurve3(vecs, config.closed, 'catmullrom', config.tension ?? 0.5);
}

export function createSplineGeometry(config: SplinePathConfig): THREE.BufferGeometry {
  const curve = buildCatmullRomCurve(config);
  if (config.isTube) {
    const geom = new THREE.TubeGeometry(
      curve,
      Math.max(24, config.points.length * 14),
      Math.max(0.01, config.tubeRadius || 0.05),
      14,
      config.closed,
    );
    geom.computeVertexNormals();
    return geom;
  }

  // Extruded ribbon/profile from projected XY spline points
  const samples = curve.getPoints(Math.max(24, config.points.length * 10));
  const shape = new THREE.Shape();
  shape.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) {
    shape.lineTo(samples[i].x, samples[i].y);
  }
  if (!config.closed) {
    // Give open path thickness so ExtrudeGeometry forms a clean 3D ribbon
    for (let i = samples.length - 1; i >= 0; i--) {
      shape.lineTo(samples[i].x, samples[i].y - Math.max(0.04, config.tubeRadius * 1.4));
    }
    shape.closePath();
  }

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, config.extrudeDepth || 0.1),
    bevelEnabled: Boolean(config.bevelEnabled),
    bevelThickness: Math.max(0.004, config.bevelThickness || 0.015),
    bevelSize: Math.max(0.004, config.bevelSize || 0.012),
    bevelSegments: Math.max(1, config.bevelSegments || 2),
    curveSegments: 12,
  });
  geom.computeVertexNormals();
  return geom;
}

export function createSplineGuideLine(
  config: SplinePathConfig,
  color = '#ec4899',
): THREE.Line {
  const curve = buildCatmullRomCurve(config);
  const pts = curve.getPoints(48);
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
  return new THREE.Line(geo, mat);
}
