import * as THREE from 'three';
import JSZip from 'jszip';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import type { Scene, SceneObject } from '../store/types';
import { buildBufferGeometryFromSpec, buildStandardMaterialFromSpec } from './threeMeshBuilder';

function buildThreeObject(obj: SceneObject, scene: Scene): THREE.Object3D | null {
  if (!obj.visible) return null;

  let node: THREE.Object3D;
  if (obj.type === 'MESH') {
    const geo = buildBufferGeometryFromSpec(obj);
    const matSpec = obj.materialId ? scene.materials[obj.materialId] : undefined;
    const hasVertexColors = Boolean(obj.geometry?.colors && obj.geometry.colors.length > 0);
    const mat = buildStandardMaterialFromSpec(matSpec, { hasVertexColors });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = obj.name;
    node = mesh;
  } else if (obj.type === 'LIGHT') {
    const color = new THREE.Color(obj.light?.color || '#ffffff');
    const intensity = obj.light?.intensity ?? 1.5;
    if (obj.light?.kind === 'sun') {
      node = new THREE.DirectionalLight(color, intensity);
    } else if (obj.light?.kind === 'spot') {
      node = new THREE.SpotLight(color, intensity, obj.light.distance || 35, obj.light.angle || Math.PI / 5);
    } else {
      node = new THREE.PointLight(color, intensity, obj.light?.distance || 35);
    }
    node.name = obj.name;
  } else {
    node = new THREE.Group();
    node.name = obj.name;
  }

  node.position.set(...obj.transform.pos);
  node.rotation.set(...obj.transform.rot);
  node.scale.set(...obj.transform.scale);
  return node;
}

export function buildExportGroupFromScene(scene: Scene): THREE.Group {
  const root = new THREE.Group();
  root.name = scene.name.replace(/\s+/g, '_') || 'Nexus3D_Scene';

  const nodeMap = new Map<string, THREE.Object3D>();
  Object.values(scene.objects).forEach(obj => {
    const built = buildThreeObject(obj, scene);
    if (built) nodeMap.set(obj.id, built);
  });

  Object.values(scene.objects).forEach(obj => {
    const node = nodeMap.get(obj.id);
    if (!node) return;
    const parentNode = obj.parentId ? nodeMap.get(obj.parentId) : undefined;
    if (parentNode) {
      parentNode.add(node);
    } else {
      root.add(node);
    }
  });

  return root;
}

function disposeGroup(group: THREE.Object3D) {
  group.traverse(child => {
    if (child instanceof THREE.Mesh) {
      child.geometry?.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach(m => {
        if (m) {
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.roughnessMap?.dispose();
          std.metalnessMap?.dispose();
          std.normalMap?.dispose();
          m.dispose();
        }
      });
    }
  });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportSceneToGLTF(scene: Scene, binary = true): Promise<string> {
  return new Promise((resolve, reject) => {
    const group = buildExportGroupFromScene(scene);
    const exporter = new GLTFExporter();
    const safeName = scene.name.replace(/\s+/g, '_') || 'cena_nexus3d';
    const ext = binary ? 'glb' : 'gltf';
    exporter.parse(
      group,
      result => {
        const blob =
          result instanceof ArrayBuffer
            ? new Blob([result], { type: 'model/gltf-binary' })
            : new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
        const filename = `${safeName}.${ext}`;
        triggerDownload(blob, filename);
        disposeGroup(group);
        resolve(filename);
      },
      err => {
        disposeGroup(group);
        reject(err instanceof Error ? err : new Error(String(err)));
      },
      { binary }
    );
  });
}

export function exportSceneToOBJ(scene: Scene): string {
  const group = buildExportGroupFromScene(scene);
  const objStr = new OBJExporter().parse(group);
  const safeName = scene.name.replace(/\s+/g, '_') || 'cena_nexus3d';
  const filename = `${safeName}.obj`;
  triggerDownload(new Blob([objStr], { type: 'text/plain' }), filename);
  disposeGroup(group);
  return filename;
}

export function exportSceneToSTL(scene: Scene): string {
  const group = buildExportGroupFromScene(scene);
  const stlStr = new STLExporter().parse(group, { binary: false }) as string;
  const safeName = scene.name.replace(/\s+/g, '_') || 'cena_nexus3d';
  const filename = `${safeName}.stl`;
  triggerDownload(new Blob([stlStr], { type: 'model/stl' }), filename);
  disposeGroup(group);
  return filename;
}

function hexToRgba01(hex: string | undefined, alpha = 1): [number, number, number, number] {
  const c = new THREE.Color(hex || '#4169E1');
  return [Number(c.r.toFixed(4)), Number(c.g.toFixed(4)), Number(c.b.toFixed(4)), alpha];
}

export function buildBlender53PythonScript(scene: Scene): string {
  const activeShot = scene.shots?.find(s => s.id === scene.activeShotId) || scene.shots?.[0];
  const payload = {
    name: scene.name,
    collections: scene.collections,
    fps: scene.animation?.fps ?? scene.render.fps ?? 24,
    world: {
      hdri: scene.world.hdri || 'studio',
      color: hexToRgba01(scene.world.color || '#121212', 1),
      strength: scene.world.strength ?? 1.0,
    },
    cameraDof: activeShot?.dof || { enabled: false, aperture: 2.8, focusDistance: 6.5 },
    materials: Object.values(scene.materials).map(m => ({
      id: m.id,
      name: m.name,
      baseColor: hexToRgba01(m.pbr.baseColor, m.pbr.opacity ?? 1),
      metallic: m.pbr.metalness ?? 0.4,
      roughness: m.pbr.roughness ?? 0.35,
      emissive: hexToRgba01(m.pbr.emissive || '#000000', 1),
      emissiveStrength: m.pbr.emissiveIntensity ?? 0,
      alpha: m.pbr.opacity ?? 1,
    })),
    objects: Object.values(scene.objects).map(obj => {
      let verts: number[] = [];
      let indices: number[] | undefined;
      let uvs: number[] = [];
      if (obj.type === 'MESH') {
        const geo = buildBufferGeometryFromSpec(obj);
        const posAttr = geo.getAttribute('position');
        const uvAttr = geo.getAttribute('uv');
        const idxAttr = geo.getIndex();
        verts = posAttr ? Array.from(posAttr.array as Float32Array) : [];
        uvs = uvAttr ? Array.from(uvAttr.array as Float32Array) : [];
        indices = idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : undefined;
        geo.dispose();
      }
      return {
        id: obj.id,
        name: obj.name,
        type: obj.type,
        parentId: obj.parentId,
        collection: obj.collection,
        pos: obj.transform.pos,
        rot: obj.transform.rot,
        scale: obj.transform.scale,
        materialId: obj.materialId || null,
        materialSlots: obj.materialSlots && obj.materialSlots.length > 0
          ? obj.materialSlots
          : (obj.materialId ? [obj.materialId] : []),
        materialGroups: obj.geometry?.materialGroups || [],
        verts,
        indices: indices || null,
        uvs,
        uvSets: obj.uvSets || ['UVMap'],
        light: obj.light || null,
        camera: obj.camera || null,
        rig: obj.rig
          ? {
              preset: obj.rig.preset || 'guides',
              boneCollections: obj.rig.boneCollections || [],
              bones: obj.rig.bones.map(b => ({
                id: b.id,
                name: b.name,
                parentBoneId: b.parentBoneId,
                restPos: b.restPos,
                length: b.length,
                collection: b.collection || 'col_def',
              })),
            }
          : null,
      };
    }),
    keyframes: scene.animation?.keyframes || [],
  };

  const jsonEmbedded = JSON.stringify(payload);

  return `"""
Nexus3D -> Blender 5.3+ Scene Package
Compatible with Blender 5.3+ Action Slots, Bone Collections, Principled BSDF, World HDRI & Camera DOF.
Run inside Blender Scripting Workspace (Alt+P) or: blender --python this_file.py
"""
import json
import bpy

SCENE_DATA = json.loads(${JSON.stringify(jsonEmbedded)})

def hex_col(col_arr):
    return (col_arr[0], col_arr[1], col_arr[2], col_arr[3] if len(col_arr) > 3 else 1.0)

def to_blender_vec(v):
    return (float(v[0]), -float(v[2]), float(v[1]))

def get_or_create_collection(name):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col

def setup_world():
    w = SCENE_DATA.get("world")
    if not w:
        return
    world = bpy.context.scene.world or bpy.data.worlds.new("Nexus3D_World")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = next((n for n in world.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg:
        bg.inputs["Color"].default_value = hex_col(w["color"])
        bg.inputs["Strength"].default_value = float(w.get("strength", 1.0))

def build_materials():
    mat_map = {}
    for m in SCENE_DATA["materials"]:
        mat = bpy.data.materials.new(name=m["name"])
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        bsdf = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = hex_col(m["baseColor"])
            bsdf.inputs["Metallic"].default_value = float(m["metallic"])
            bsdf.inputs["Roughness"].default_value = float(m["roughness"])
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = hex_col(m["emissive"])
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = float(m["emissiveStrength"])
            if "Alpha" in bsdf.inputs:
                bsdf.inputs["Alpha"].default_value = float(m["alpha"])
        mat_map[m["id"]] = mat
    return mat_map

def build_armature(o, mesh_obj, col):
    rig = o.get("rig")
    if not rig or not rig.get("bones"):
        return None
    arm_data = bpy.data.armatures.new(o["name"] + "_Armature")
    arm_obj = bpy.data.objects.new(o["name"] + "_Rig", arm_data)
    arm_obj.location = mesh_obj.location
    col.objects.link(arm_obj)

    # Blender 5.3+ Bone Collections API
    bcol_map = {}
    for bc in rig.get("boneCollections", []):
        bcol = arm_data.collections.new(bc["name"])
        bcol.is_visible = bool(bc.get("visible", True))
        bcol_map[bc["id"]] = bcol

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')
    ebones = arm_data.edit_bones
    bone_by_id = {}
    bones_list = rig["bones"]
    children_lookup = {}
    for b in bones_list:
        if b.get("parentBoneId"):
            children_lookup.setdefault(b["parentBoneId"], []).append(b)

    for b in bones_list:
        eb = ebones.new(b["name"])
        head = to_blender_vec(b["restPos"])
        kids = children_lookup.get(b["id"], [])
        if kids:
            tail = to_blender_vec(kids[0]["restPos"])
            if sum((tail[i] - head[i]) ** 2 for i in range(3)) < 1e-5:
                tail = (head[0], head[1], head[2] + max(0.08, float(b.get("length", 0.15))))
        else:
            tail = (head[0], head[1], head[2] + max(0.08, float(b.get("length", 0.15))))
        eb.head = head
        eb.tail = tail
        bone_by_id[b["id"]] = eb

    for b in bones_list:
        pid = b.get("parentBoneId")
        if pid and pid in bone_by_id:
            bone_by_id[b["id"]].parent = bone_by_id[pid]

    bpy.ops.object.mode_set(mode='OBJECT')

    for b in bones_list:
        cid = b.get("collection")
        if cid and cid in bcol_map and b["name"] in arm_data.bones:
            bcol_map[cid].assign(arm_data.bones[b["name"]])

    mod = mesh_obj.modifiers.new(name="Armature", type='ARMATURE')
    mod.object = arm_obj
    mesh_obj.parent = arm_obj
    return arm_obj

def run_import():
    bpy.context.scene.render.fps = int(SCENE_DATA.get("fps", 24))
    setup_world()
    for cname in SCENE_DATA.get("collections", []):
        get_or_create_collection(cname)
    mat_map = build_materials()
    obj_map = {}
    arm_map = {}
    dof_cfg = SCENE_DATA.get("cameraDof") or {}

    for o in SCENE_DATA["objects"]:
        col = get_or_create_collection(o.get("collection") or "Collection")
        if o["type"] == "MESH":
            mesh = bpy.data.meshes.new(o["name"] + "_Mesh")
            v_flat = o["verts"]
            verts = [(v_flat[i], -v_flat[i+2], v_flat[i+1]) for i in range(0, len(v_flat), 3)]
            idx = o["indices"] if o["indices"] else list(range(len(verts)))
            faces = [(idx[i], idx[i+1], idx[i+2]) for i in range(0, len(idx) - 2, 3)]
            mesh.from_pydata(verts, [], faces)
            mesh.update()
            uv_flat = o.get("uvs") or []
            if uv_flat and mesh.uv_layers:
                uv_layer = mesh.uv_layers.new(name=(o.get("uvSets") or ["UVMap"])[0])
                for poly in mesh.polygons:
                    for loop_idx in poly.loop_indices:
                        v_idx = mesh.loops[loop_idx].vertex_index
                        if v_idx * 2 + 1 < len(uv_flat):
                            uv_layer.data[loop_idx].uv = (uv_flat[v_idx * 2], uv_flat[v_idx * 2 + 1])
            bobj = bpy.data.objects.new(o["name"], mesh)
            # Multi-material: materialSlots (ordem = material_index) + grupos por face
            materialSlots = o.get("materialSlots") or ([o["materialId"]] if o.get("materialId") else [])
            for slot_id in materialSlots:
                if slot_id in mat_map:
                    bobj.data.materials.append(mat_map[slot_id])
            materialGroups = o.get("materialGroups") or []
            if materialGroups and len(bobj.data.materials) > 1:
                for poly in mesh.polygons:
                    face_start = poly.index * 3
                    for grp in materialGroups:
                        if grp["start"] <= face_start < grp["start"] + grp["count"]:
                            poly.material_index = int(grp["materialIndex"])
                            break
        elif o["type"] == "LIGHT":
            ldata = bpy.data.lights.new(name=o["name"], type='POINT')
            if o.get("light"):
                ldata.energy = float(o["light"].get("intensity", 1.5)) * 100.0
            bobj = bpy.data.objects.new(o["name"], ldata)
        elif o["type"] == "CAMERA":
            cdata = bpy.data.cameras.new(name=o["name"])
            if o.get("camera"):
                cdata.lens = float(o["camera"].get("focalLengthMm", 50.0))
            if dof_cfg.get("enabled"):
                cdata.dof.use_dof = True
                cdata.dof.aperture_fstop = float(dof_cfg.get("aperture", 2.8))
                cdata.dof.focus_distance = float(dof_cfg.get("focusDistance", 6.5))
            bobj = bpy.data.objects.new(o["name"], cdata)
        else:
            bobj = bpy.data.objects.new(o["name"], None)

        p = o["pos"]
        bobj.location = (p[0], -p[2], p[1])
        bobj.rotation_euler = (o["rot"][0], o["rot"][2], o["rot"][1])
        bobj.scale = tuple(o["scale"])
        col.objects.link(bobj)
        obj_map[o["id"]] = bobj
        if o["type"] == "MESH" and o.get("rig"):
            arm = build_armature(o, bobj, col)
            if arm:
                arm_map[o["id"]] = (arm, {b["id"]: b["name"] for b in o["rig"].get("bones", [])})

    for o in SCENE_DATA["objects"]:
        if o["parentId"] and o["parentId"] in obj_map and o["id"] in obj_map and not o.get("rig"):
            obj_map[o["id"]].parent = obj_map[o["parentId"]]

    # Blender 5.3+ Slotted Action API
    keyframes = SCENE_DATA.get("keyframes", [])
    if keyframes:
        action = bpy.data.actions.new(name=SCENE_DATA["name"] + "_Action")
        layer = action.layers.new(name="MainLayer")
        strip = layer.strips.new(type='KEYFRAME')
        by_target = {}
        for kf in keyframes:
            by_target.setdefault(kf["targetId"], []).append(kf)
        for tid, klist in by_target.items():
            obj_kfs = [k for k in klist if not k.get("boneId")]
            bone_kfs = [k for k in klist if k.get("boneId")]
            bobj = obj_map.get(tid)
            if bobj and obj_kfs:
                bobj.animation_data_create()
                bobj.animation_data.action = action
                slot = action.slots.new(id_type='OBJECT', name=bobj.name)
                bobj.animation_data.action_slot = slot
                cb = strip.channelbag(slot, ensure=True)
                for idx_axis in range(3):
                    fcurve = cb.fcurves.new(data_path="location", index=idx_axis)
                    for kf in obj_kfs:
                        if kf.get("pos"):
                            val = kf["pos"][0] if idx_axis == 0 else (-kf["pos"][2] if idx_axis == 1 else kf["pos"][1])
                            fcurve.keyframe_points.insert(frame=float(kf["frame"]), value=float(val))
            if tid in arm_map and bone_kfs:
                arm_obj, bname_map = arm_map[tid]
                arm_obj.animation_data_create()
                arm_obj.animation_data.action = action
                aslot = action.slots.new(id_type='OBJECT', name=arm_obj.name)
                arm_obj.animation_data.action_slot = aslot
                acb = strip.channelbag(aslot, ensure=True)
                by_bone = {}
                for kf in bone_kfs:
                    by_bone.setdefault(kf["boneId"], []).append(kf)
                for bid, bklist in by_bone.items():
                    bname = bname_map.get(bid)
                    if not bname:
                        continue
                    if bname in arm_obj.pose.bones:
                        arm_obj.pose.bones[bname].rotation_mode = 'XYZ'
                    dpath = f'pose.bones["{bname}"].rotation_euler'
                    for idx_axis in range(3):
                        fc = acb.fcurves.new(data_path=dpath, index=idx_axis)
                        for kf in bklist:
                            if kf.get("rot"):
                                r = kf["rot"]
                                val = r[0] if idx_axis == 0 else (r[2] if idx_axis == 1 else r[1])
                                fc.keyframe_points.insert(frame=float(kf["frame"]), value=float(val))

run_import()
print("Nexus3D -> Blender 5.3+ import finished!")
`;
}

export function exportSceneToBlender53Python(scene: Scene): string {
  const script = buildBlender53PythonScript(scene);
  const safeName = scene.name.replace(/\s+/g, '_') || 'cena_nexus3d';
  const filename = `${safeName}_blender53.py`;
  triggerDownload(new Blob([script], { type: 'text/x-python' }), filename);
  return filename;
}

export async function exportSceneToLabActionsZip(scene: Scene): Promise<string> {
  const group = buildExportGroupFromScene(scene);
  const exporter = new GLTFExporter();
  const safeName = scene.name.replace(/[^a-zA-Z0-9._-]+/g, '_') || 'cena_nexus3d';

  try {
    const [glbBuffer, gltfJson] = await Promise.all([
      new Promise<ArrayBuffer>((resolve, reject) => {
        exporter.parse(
          group,
          res => {
            if (res instanceof ArrayBuffer) resolve(res);
            else reject(new Error('GLB export expected binary ArrayBuffer'));
          },
          err => reject(err instanceof Error ? err : new Error(String(err))),
          { binary: true }
        );
      }),
      new Promise<Record<string, unknown>>((resolve, reject) => {
        exporter.parse(
          group,
          res => {
            if (res instanceof ArrayBuffer) {
              reject(new Error('GLTF export expected JSON object'));
            } else {
              resolve(res as Record<string, unknown>);
            }
          },
          err => reject(err instanceof Error ? err : new Error(String(err))),
          { binary: false }
        );
      }),
    ]);

    const zip = new JSZip();
    zip.file('modelo.glb', glbBuffer);
    zip.file('scene.gltf', JSON.stringify(gltfJson, null, 2));
    zip.file('blender_5_3_plus/import_nexus_blender53.py', buildBlender53PythonScript(scene));
    zip.file(
      'manifest.json',
      JSON.stringify(
        {
          generator: 'Nexus3D Studio + LabActions / AL3D Engine',
          blenderCompatibility: '5.3+',
          exportedAt: new Date().toISOString(),
          sceneName: scene.name,
          fps: scene.animation?.fps ?? scene.render.fps ?? 24,
          collections: scene.collections,
          objectsCount: Object.keys(scene.objects).length,
          materialsCount: Object.keys(scene.materials).length,
          keyframesCount: scene.animation?.keyframes?.length ?? 0,
        },
        null,
        2
      )
    );

    const zipBlob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    const filename = `${safeName}_labactions_studio.zip`;
    triggerDownload(zipBlob, filename);
    return filename;
  } finally {
    disposeGroup(group);
  }
}
