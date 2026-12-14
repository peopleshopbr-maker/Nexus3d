import * as THREE from 'three';

export function makeObjectEditable(object: THREE.Object3D): THREE.Mesh | null {
  if (!(object instanceof THREE.Mesh)) return null;

  if (object.userData.isParametric) {
    object.userData.isParametric = false;
    object.userData.editableMesh = true;
    object.name = `${object.name}_Editable`;
    object.geometry.computeVertexNormals();
  }
  return object;
}

export function groupObjectsInNull(
  scene: THREE.Scene,
  selectedObjects: THREE.Object3D[]
): THREE.Group | null {
  if (selectedObjects.length === 0) return null;

  const nullGroup = new THREE.Group();
  nullGroup.name = 'Null';
  nullGroup.userData.isNull = true;

  const box = new THREE.Box3();
  selectedObjects.forEach((obj) => box.expandByObject(obj));
  const center = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getCenter(center);
  }
  nullGroup.position.copy(center);

  scene.add(nullGroup);

  selectedObjects.forEach((obj) => {
    nullGroup.attach(obj);
  });

  return nullGroup;
}

export function quickCloneObject(
  scene: THREE.Scene,
  source: THREE.Object3D
): THREE.Object3D {
  const clone = source.clone(true);
  clone.name = `${source.name}_Clone`;

  clone.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry = child.geometry.clone();
      if (Array.isArray(child.material)) {
        child.material = child.material.map((m) => m.clone());
      } else if (child.material) {
        child.material = child.material.clone();
      }
    }
  });

  if (source.parent) {
    source.parent.add(clone);
  } else {
    scene.add(clone);
  }

  return clone;
}

export function applyViewportShading(
  scene: THREE.Scene,
  mode: 'shaded' | 'shaded-wireframe' | 'wireframe'
) {
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj.userData.isHelper) return;

    const existingWire = obj.getObjectByName('__c4d_wire_overlay');
    if (existingWire) {
      obj.remove(existingWire);
    }

    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    materials.forEach((mat) => {
      if ('wireframe' in mat) {
        mat.wireframe = mode === 'wireframe';
        mat.needsUpdate = true;
      }
    });

    if (mode === 'shaded-wireframe' && obj.geometry) {
      const wireGeo = new THREE.WireframeGeometry(obj.geometry);
      const wireMat = new THREE.LineBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.35,
      });
      const wireSegments = new THREE.LineSegments(wireGeo, wireMat);
      wireSegments.name = '__c4d_wire_overlay';
      wireSegments.userData.isHelper = true;
      obj.add(wireSegments);
    }
  });
}
